/* PDF pages stay local. Extract table candidates from positioned text and keep
   a raster preview in the same source viewer as photos. Never activate links,
   scripts, form fields, attachments or embedded document actions. */
(function(root){
  'use strict';
  const base='/assets/import-pdf/5.6.205/';
  const limits=Object.freeze({bytes:10*1024*1024,pages:10,maxSide:2600,pagePixels:3200000,totalPixels:24000000,
    pngBytes:32*1024*1024,pageWords:6000,totalWords:24000,cells:120000});
  const t=(nl,en,de)=>({en,de})[String(root.CWSLocale?.get?.()||'nl').slice(0,2)]||nl;
  class ReadError extends Error {}
  const check=ok=>{if(!ok)throw new ReadError(t(
    'Gebruik een PDF van maximaal 10 MB en 10 pagina’s. Splits grote, complexe of zeer gedetailleerde pagina’s op.',
    'Use a PDF of up to 10 MB and 10 pages. Split large, complex or very detailed pages into smaller files.',
    'PDF mit maximal 10 MB und 10 Seiten verwenden. Große, komplexe oder sehr detaillierte Seiten aufteilen.'));};
  async function bounded(promise,ms){
    let timer;
    try{return await Promise.race([promise,new Promise((_,reject)=>{
      timer=setTimeout(()=>reject(new ReadError(t('Het lezen van de PDF duurt te lang. Splits het bestand op.',
        'Reading the PDF took too long. Split the file.','Das Lesen der PDF dauerte zu lange. Datei aufteilen.'))),ms);
    })]);}finally{clearTimeout(timer);}
  }
  function viewportFor(page,count){
    const original=page.getViewport({scale:1}),{width,height}=original;
    check(width>0&&height>0&&Number.isFinite(width*height));
    const area=Math.min(limits.pagePixels,limits.totalPixels/count);
    const scale=Math.min(3,limits.maxSide/Math.max(width,height),Math.sqrt(area/(width*height)));
    const viewport=page.getViewport({scale});
    check(Math.min(viewport.width,viewport.height)>=30);
    return viewport;
  }
  // Text positions and the preview use exactly the same rotated viewport.
  // Extraction has no OCR score. 100 means native text, not proven semantics.
  function positionedText(pdf,content,viewport,width,height,timeline=false){
    const words=[];
    const scale=Math.hypot(viewport.transform[0],viewport.transform[1]);
    let length=0;
    for(const item of content.items){
      if(!item.str?.trim())continue;
      length+=item.str.length;
      check(length<=400000);
      if(item.str.includes('\uFFFD')||item.str.length>1000||item.dir==='ttb')return null;
      const [a,b,c,d,x,y]=pdf.Util.transform(viewport.transform,item.transform);
      if(!(a>0)||Math.abs(b)>Math.abs(a)*.1){
        if(timeline){
          // Rotated calendar dates are common on crowded third-party sheets.
          if(Math.abs(b)>.001&&Math.abs(a)<Math.abs(b)*.05&&/\d/.test(item.str)){
            const end=y+Math.sign(b)*item.width*scale;
            const bbox={x0:Math.max(0,x+Math.min(-c*.2,c*.8)),x1:Math.min(width,x+Math.max(-c*.2,c*.8)),
              y0:Math.max(0,Math.min(y,end)),y1:Math.min(height,Math.max(y,end))};
            if(bbox.x0<bbox.x1&&bbox.y0<bbox.y1)words.push({text:item.str,confidence:100,bbox});
            check(words.length<=limits.pageWords);
          }
          continue;
        }
        return null;
      }
      const size=Math.hypot(c,d),ascent=content.styles[item.fontName]?.ascent;
      const top=y-size*(Number.isFinite(ascent)?ascent:.8);
      const bbox={x0:Math.max(0,x),x1:Math.min(width,x+item.width*scale),y0:Math.max(0,top),y1:Math.min(height,top+size)};
      if(!(bbox.x0<bbox.x1&&bbox.y0<bbox.y1))return null;
      words.push({text:item.str,confidence:100,bbox});
      check(words.length<=limits.pageWords);
    }
    return words;
  }
  function candidate(words,pixels,meta){
    const image=root.CWSSmartImportImageModel,model=root.CWSSmartImportModel;
    if(!words||words.length<4)return null;
    const sheet=image.fromWords(words,meta),recognition=model.recognize(sheet);
    const rows=sheet.rows.filter(r=>r.rowNo>recognition.headerRow);
    const header=sheet.rows.find(r=>r.rowNo===recognition.headerRow);
    const dated=header?.values.filter(label=>model.date(label,{year:2000,yearConfirmed:true}).value).length||0;
    const fields=recognition.proposals.filter(p=>p.field).length;
    // A printed timeline has no implicit meaning for bar length or colours.
    // Reuse the conservative left-table mode, unless dates are explicit.
    if(dated<2){
      const grid=image.timelineGrid(pixels,meta.width,meta.height);
      if(grid){
        const left=words.filter(w=>w.bbox.x0>=grid.cols[0]-1&&w.bbox.x1<=grid.cols.at(-1)+1);
        if(!left.length)return null;
        const table=image.fromWords(left,{...meta,grid});
        return model.recognize(table).proposals.some(p=>p.field==='task')?table:null;
      }
    }
    if(!rows.length||fields<1||fields<2&&dated<2||!rows.some(r=>r.values.filter(Boolean).length>=2||dated>=2&&r.values.some(Boolean)))return null;
    check(rows.length*header.values.length<=limits.cells);
    // A long label can straddle the inferred divider. The text may be exact
    // even though its column is uncertain. Require a decision for such cells.
    let uncertain=false;
    for(const row of rows){
      const review=new Set(row.ocrReviewRequired);
      for(const [index,box] of Object.entries(row.sourceBoxes)){
        const column=sheet.imageLayout.columns[index];
        if(box.x0<column.x0-1||box.x1>column.x1+1){
          review.add(Number(index));
          uncertain=true;
        }
      }
      row.ocrReviewRequired=Array.from(review);
    }
    if(uncertain)sheet.warnings.push('OCR_UNCERTAIN');
    return image.rasterColors(sheet,pixels,meta.width,meta.height);
  }
  async function pageData(pdf,page,viewport,meta,readText){
    const canvas=document.createElement('canvas'),width=canvas.width=Math.ceil(viewport.width),height=canvas.height=Math.ceil(viewport.height);
    const context=canvas.getContext('2d',{alpha:false,willReadFrequently:true});
    const render=page.render({canvasContext:context,viewport,background:'#ffffff',annotationMode:pdf.AnnotationMode.DISABLE});
    try{
      await bounded(render.promise,20000);
      const blob=await bounded(new Promise(resolve=>canvas.toBlob(resolve,'image/png')),8000);
      check(blob&&blob.size>0&&blob.size<=root.CWSSmartImportImageModel.limits.fileBytes);
      let sheet=null,words=null;
      if(readText){
        try{
          const content=await bounded(page.getTextContent(),12000);
          const gantt=root.CWSImportPDFGantt;
          if(gantt){
            // Narrow day labels in CWS may be rotated. The range, day rules
            // and horizontal task labels still establish an exact calendar.
            words=positionedText(pdf,content,viewport,width,height,true);
            if(words?.length&&gantt.hasHeading(words)){
              const ops=await bounded(page.getOperatorList({annotationMode:pdf.AnnotationMode.DISABLE}),12000);
              // An unsupported drawing must not disable the ordinary text import.
              try{sheet=gantt.detect(pdf,viewport,ops,words,{...meta,width,height});}
              catch(cause){if(cause.message==='IMAGE_LIMIT')throw cause;}
            }
          }
          if(sheet)return {blob,sheet,wordCount:words.length,width,height};
          words=positionedText(pdf,content,viewport,width,height);
          if(words?.length)sheet=candidate(words,context.getImageData(0,0,width,height).data,{...meta,width,height});
        }catch(error){
          if(error instanceof ReadError)throw error;
          if(error.message==='IMAGE_LIMIT')check(false);
          // A rendered page with unusable mapping tables can still go to OCR.
        }
      }
      return {blob,sheet,wordCount:words?.length||0,width,height};
    }finally{
      render.cancel();
      canvas.width=canvas.height=0;
      page.cleanup();
    }
  }
  async function read(file){
    check(file.size>0&&file.size<=limits.bytes);
    const data=new Uint8Array(await file.arrayBuffer());
    check(data.length<=limits.bytes);
    let loading;
    try{
      if(!new TextDecoder().decode(data.subarray(0,1024)).includes('%PDF-'))throw Error('PDF_HEADER');
      const pdf=await bounded(import('/assets/import-pdf/5.6.205/pdf.min.mjs'),15000);
      pdf.GlobalWorkerOptions.workerSrc=base+'pdf.worker.min.mjs';
      const fingerprint=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',data)),b=>b.toString(16).padStart(2,'0')).join('');
      loading=pdf.getDocument({data,standardFontDataUrl:base+'standard_fonts/',isEvalSupported:false,enableXfa:false,
        useWorkerFetch:false,useWasm:false,disableAutoFetch:true,disableStream:true,disableRange:true,
        maxImageSize:20000000,canvasMaxAreaInBytes:16*1024*1024,stopAtErrors:true,verbosity:0});
      const doc=await bounded(loading.promise,20000);
      check(doc.numPages>0&&doc.numPages<=limits.pages);
      const sheets=[],photos=[];
      let bytes=0,words=0,cells=0,ocr=false;
      for(let n=1;n<=doc.numPages;n++){
        const page=await bounded(doc.getPage(n),12000),viewport=viewportFor(page,doc.numPages);
        const label=file.name+' · '+t('pagina','page','Seite')+' '+n;
        const meta={fileName:label,imageId:'pdf-'+fingerprint+'-'+n};
        const item=await pageData(pdf,page,viewport,meta,!ocr);
        bytes+=item.blob.size;words+=item.wordCount;
        check(bytes<=limits.pngBytes&&words<=limits.totalWords);
        photos.push(new File([item.blob],label+'.png',{type:'image/png'}));
        if(!item.sheet){ocr=true;continue;}
        cells+=item.sheet.rows.reduce((total,row)=>total+row.values.length,0);
        check(cells<=limits.cells);
        sheets.push({...item.sheet,pdfPage:n,sourceFile:file.name,originalWidth:item.width,originalHeight:item.height});
      }
      if(ocr)return {fileName:file.name,sheets:[],photos,notices:[t(
        'Minstens één PDF-pagina heeft geen herkenbare teksttabel. Controleer alle pagina’s via beeldherkenning. Verwijder lege pagina’s of voorbladen uit de selectie.',
        'At least one PDF page has no recognizable text table. Review all pages using image recognition. Remove blank pages or cover sheets from the selection.',
        'Mindestens eine PDF-Seite enthält keine erkennbare Texttabelle. Alle Seiten mit Bilderkennung prüfen. Leere Seiten oder Deckblätter aus der Auswahl entfernen.')]};
      // Avoid building an unbounded cross-product of references to repeated rows.
      const duplicateCounts=new Map();
      for(const sheet of sheets)for(const row of sheet.rows){
        if(row.rowNo<=sheet.headerRow||row.values.filter(Boolean).length<2)continue;
        const key=row.values.map(x=>String(x).normalize('NFKC').trim().toLocaleLowerCase()).join('\u001f');
        duplicateCounts.set(key,(duplicateCounts.get(key)||0)+1);check(duplicateCounts.get(key)<=64);
      }
      const reviewed=root.CWSSmartImportImageModel.overlaps(sheets),images=root.CWSSmartImportImages.images;
      for(const [index,sheet]of reviewed.entries()){
        const id=sheet.imageId;
        if(!images.has(id))images.set(id,{id,fileName:sheet.name,url:URL.createObjectURL(photos[index]),
          width:sheet.width,height:sheet.height,recognized:true});
      }
      const graphic=reviewed.filter(s=>s.pdfTimeline);
      const notices=graphic.map(s=>{
        const {start,end,inferred,unresolved,conflicts}=s.pdfTimeline;
        return t(
          `Pagina ${s.pdfPage} · Tijdlijn ${start} – ${end}. CWS heeft voor ${inferred} taken de datums uit de balken gelezen. ${unresolved?'Bij '+unresolved+' taken ontbreken datums. ':''}${conflicts?'Bij '+conflicts+' taken wijkt de balk af van de gedrukte datums. De gedrukte datums zijn behouden. ':''}Controleer de datums bij Brongegevens aanpassen.`,
          `Page ${s.pdfPage} · Timeline ${start} – ${end}. Dates read from bars for ${inferred} tasks. ${unresolved?'Incomplete dates for '+unresolved+' tasks. ':''}${conflicts?'Conflicting printed dates retained for '+conflicts+' tasks. ':''}Review dates in the source data.`,
          `Seite ${s.pdfPage} · Zeitachse ${start} – ${end}. Termine aus Balken für ${inferred} Aufgaben. ${unresolved?'Unvollständige Termine bei '+unresolved+' Aufgaben. ':''}${conflicts?'Abweichende gedruckte Termine bei '+conflicts+' Aufgaben beibehalten. ':''}Termine in den Quelldaten prüfen.`);
      });
      if(graphic.length<reviewed.length)notices.push(t(
        'De PDF is per pagina gelezen. Controleer de kolommen, afgebroken regels en terugkerende kop- en voetteksten in de bron. Balken en kleuren zijn geen bevestigde datums of uren.',
        'The PDF was read page by page. Check columns, wrapped lines and repeated headers and footers against the source. Bars and colours do not confirm dates or hours.',
        'Die PDF wurde seitenweise gelesen. Spalten, Zeilenumbrüche sowie wiederholte Kopf- und Fußzeilen am Original prüfen. Balken und Farben bestätigen keine Termine oder Stunden.'));
      return {fileName:file.name,sheets:reviewed,notices};
    }catch(error){
      if(error instanceof ReadError)throw error;
      if(error?.name==='PasswordException')throw new ReadError(t('Gebruik een PDF zonder wachtwoord.','Use a PDF without a password.','Eine PDF ohne Passwort verwenden.'));
      throw new ReadError(t('De PDF kon niet worden gelezen. Exporteer opnieuw of gebruik een afbeelding van de tabel.',
        'The PDF could not be read. Export it again or use an image of the table.',
        'Die PDF konnte nicht gelesen werden. Erneut exportieren oder ein Bild der Tabelle verwenden.'));
    }finally{if(loading)await loading.destroy().catch(()=>{});}
  }
  root.CWSImportPDF=Object.freeze({read,limits});
})(window);
