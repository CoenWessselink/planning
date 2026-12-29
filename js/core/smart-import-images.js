/* Local image preparation + OCR. Only pinned same-origin worker assets load. */
(() => {
  'use strict';
  const I=()=>window.CWSSmartImportImageModel,L=window.CWSLocale||{t:s=>s},t=s=>L.t(s);
  const base='/assets/ocr/v7.0.0-data1.0.0',images=new Map();
  const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  let worker=null,loading=null,active=null,currentProgress=null;
  async function bounded(job,ms=120000){let timer;try{return await Promise.race([job,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('OCR_TIMEOUT')),ms);})]);}finally{clearTimeout(timer);}}
  async function engine(progress){
    currentProgress=progress;
    if(!window.Tesseract){loading||=new Promise((resolve,reject)=>{const script=document.createElement('script');script.src=base+'/tesseract.min.js';script.onload=resolve;script.onerror=()=>{loading=null;script.remove();reject(Error('OCR_ENGINE_UNAVAILABLE'));};document.head.append(script);});await bounded(loading,30000);}
    if(!worker)worker=await bounded(window.Tesseract.createWorker(['nld','eng','deu'],1,{workerPath:base+'/worker.min.js',corePath:base+'/core',langPath:base+'/lang',cachePath:'cws-ocr-v7-data1',cacheMethod:'write',logger:m=>currentProgress?.(m.progress,m.status),errorHandler:()=>{}}));
    return worker;
  }
  async function release(){if(worker){const current=worker;worker=null;await current.terminate().catch(()=>{});}for(const item of images.values()){URL.revokeObjectURL(item.url);item.bitmap?.close?.();}images.clear();}
  async function decode(file){
    if(file.size>I().limits.fileBytes)throw Error('IMAGE_LIMIT');
    const buffer=await file.arrayBuffer(),format=I().imageFormat(buffer),sha=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',buffer)),b=>b.toString(16).padStart(2,'0')).join('');
    const previous=images.get('img-'+sha);if(previous?.bitmap)return previous;
    const bitmap=await createImageBitmap(new Blob([buffer],{type:format.type}),{imageOrientation:'from-image'});
    const id='img-'+sha,item={id,fileName:file.name,bitmap,width:bitmap.width,height:bitmap.height,url:previous?.url||URL.createObjectURL(file),rotation:previous?.rotation||0,crop:previous?.crop||{left:0,top:0,right:100,bottom:100},corners:[],handwriting:previous?.handwriting||false,fullImage:previous?.fullImage||false,format};
    images.set(id,item);return item;
  }
  function rotationMap(item,x,y){const w=item.width,h=item.height;return item.rotation===90?{x:y,y:h-x}:item.rotation===180?{x:w-x,y:h-y}:item.rotation===270?{x:w-y,y:x}:{x,y};}
  function rotated(item){
    const canvas=document.createElement('canvas'),turn=item.rotation;canvas.width=turn%180?item.height:item.width;canvas.height=turn%180?item.width:item.height;
    const ctx=canvas.getContext('2d',{willReadFrequently:true});ctx.save();if(turn===90){ctx.translate(canvas.width,0);ctx.rotate(Math.PI/2);}else if(turn===180){ctx.translate(canvas.width,canvas.height);ctx.rotate(Math.PI);}else if(turn===270){ctx.translate(0,canvas.height);ctx.rotate(-Math.PI/2);}ctx.drawImage(item.bitmap,0,0);ctx.restore();return canvas;
  }
  async function prepare(item,token){
    const source=rotated(item),crop=item.crop,x=Math.round(source.width*crop.left/100),y=Math.round(source.height*crop.top/100),width=Math.round(source.width*(crop.right-crop.left)/100),height=Math.round(source.height*(crop.bottom-crop.top)/100);
    if(width<30||height<20||crop.left>=crop.right||crop.top>=crop.bottom)throw Error('IMAGE_CROP_INVALID');
    const canvas=document.createElement('canvas');
    if(item.corners.length===4){
      const points=item.corners.map(p=>({x:p.x*source.width,y:p.y*source.height})),matrix=I().quadrilateral(points),distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y),naturalWidth=Math.max(distance(points[0],points[1]),distance(points[3],points[2])),naturalHeight=Math.max(distance(points[0],points[3]),distance(points[1],points[2]));
      const scale=Math.min(1,2200/Math.max(naturalWidth,naturalHeight));canvas.width=Math.max(30,Math.round(naturalWidth*scale));canvas.height=Math.max(20,Math.round(naturalHeight*scale));
      const input=source.getContext('2d').getImageData(0,0,source.width,source.height),ctx=canvas.getContext('2d'),output=ctx.createImageData(canvas.width,canvas.height);
      for(let row=0;row<canvas.height;row++){
        if(token.cancelled)throw Error('OCR_CANCELLED');
        for(let col=0;col<canvas.width;col++){
          const mapped=I().point(matrix,col/Math.max(1,canvas.width-1),row/Math.max(1,canvas.height-1)),sx=Math.round(mapped.x),sy=Math.round(mapped.y),to=(row*canvas.width+col)*4,from=(sy*source.width+sx)*4;
          for(let c=0;c<3;c++)output.data[to+c]=sx>=0&&sy>=0&&sx<source.width&&sy<source.height?input.data[from+c]:255;output.data[to+3]=255;
        }
        if(row%60===0)await new Promise(requestAnimationFrame);
      }
      ctx.putImageData(output,0,0);return {canvas,map:(cx,cy)=>{const p=I().point(matrix,cx/Math.max(1,canvas.width-1),cy/Math.max(1,canvas.height-1));return rotationMap(item,p.x,p.y);}};
    }
    const scale=Math.min(1,2200/Math.max(width,height));canvas.width=Math.max(1,Math.round(width*scale));canvas.height=Math.max(1,Math.round(height*scale));canvas.getContext('2d').drawImage(source,x,y,width,height,0,0,canvas.width,canvas.height);
    return {canvas,map:(cx,cy)=>rotationMap(item,x+cx/scale,y+cy/scale)};
  }
  const words=data=>(data.blocks||[]).flatMap(block=>(block.paragraphs||[]).flatMap(paragraph=>(paragraph.lines||[]).flatMap(line=>line.words||[])));
  // Give small printed text more pixels without feeding the time bars to OCR.
  function tableCanvas(data,width,height,grid){
    const left=grid.cols[0],right=grid.cols.at(-1),canvas=document.createElement('canvas'),out=document.createElement('canvas');
    canvas.width=right-left;canvas.height=height;
    const ctx=canvas.getContext('2d'),image=ctx.createImageData(canvas.width,height);image.data.fill(255);
    for(let y=0;y<height;y++)for(let x=left;x<right;x++){
      const i=(y*width+x)*4,j=(y*(right-left)+(x-left))*4,tone=(data[i]+data[i+1]+data[i+2])/3;
      if(data[i+3]>128&&tone<170)image.data[j]=image.data[j+1]=image.data[j+2]=Math.max(0,2*tone-140);
    }
    ctx.putImageData(image,0,0);ctx.fillStyle='white';
    for(const x of grid.cols)ctx.fillRect(x-left-1,0,3,height);
    for(const y of grid.rules)ctx.fillRect(0,y-1,right-left,3);
    out.width=2*canvas.width;out.height=2*height;
    out.getContext('2d').drawImage(canvas,0,0,out.width,out.height);
    return out;
  }
  async function recognize(item,token,progress){
    const prepared=await prepare(item,token),ocr=await engine(progress);if(token.cancelled)throw Error('OCR_CANCELLED');
    const {canvas}=prepared,{width,height}=canvas,pixels=canvas.getContext('2d',{willReadFrequently:true}).getImageData(0,0,width,height).data;
    const grid=!item.handwriting&&!item.fullImage?I().timelineGrid(pixels,width,height):null;
    const input=grid?tableCanvas(pixels,width,height,grid):canvas;
    let result;try{result=await bounded(ocr.recognize(input,grid?{tessedit_pageseg_mode:'11'}:{},{text:true,blocks:true,tsv:true}));}catch(error){worker=null;await ocr.terminate().catch(()=>{});throw error;}if(token.cancelled)throw Error('OCR_CANCELLED');
    const tokens=words(result.data);
    // Convert back before applying the user's rotation, crop and perspective.
    const sourceWords=grid?tokens.map(({text,confidence,bbox})=>({text,confidence,bbox:I().mapBox(bbox,(x,y)=>({x:grid.cols[0]+x/2,y:y/2}))})):tokens;
    let sheet=I().fromWords(sourceWords,{width,height,imageId:item.id,fileName:item.fileName,sourceMap:prepared.map,handwriting:item.handwriting,reviewAll:!!item.quality?.warnings?.length,grid});
    if(!grid)sheet=I().rasterColors(sheet,pixels,width,height,{sourceMap:prepared.map});
    sheet.originalWidth=item.width;sheet.originalHeight=item.height;sheet.warnings=[...new Set([...sheet.warnings,...(item.quality?.warnings||[])])];item.recognized=true;item.bitmap.close();item.bitmap=null;return sheet;
  }
  function source(container,imageId,box){
    const item=images.get(imageId);if(!container||!item)return;
    container.innerHTML='<strong>'+esc(item.fileName)+'</strong><div class="si-image-canvas"><img alt="'+esc(t('Originele bronafbeelding'))+'" src="'+esc(item.url)+'"><svg aria-hidden="true" viewBox="0 0 '+item.width+' '+item.height+'" preserveAspectRatio="none">'+(box?'<rect x="'+box.x0+'" y="'+box.y0+'" width="'+Math.max(1,box.x1-box.x0)+'" height="'+Math.max(1,box.y1-box.y0)+'"></rect>':'')+'</svg></div><p>'+esc(t('Controleer de gemarkeerde tekst in de bron. Onduidelijke waarden kun je in de tabel aanpassen.'))+'</p>';
  }
  const qualityText={IMAGE_LOW_CONTRAST:'Weinig contrast: controleer lichte tekst, donkere rasters en mogelijke reflecties.',IMAGE_BLUR:'Mogelijk onscherp: maak zo nodig een scherpere foto.',IMAGE_MOSTLY_BLANK:'Bijna geen beeldinformatie: controleer de uitsnede en de leesbaarheid.',IMAGE_SMALL:'Klein beeld: tekst kan te klein zijn om betrouwbaar te herkennen.',OCR_SMALL_TEXT:'Kleine herkende tekst: controleer de waarden naast de bron.',OCR_CROPPED_TEXT:'Tekst raakt de beeldrand: controleer of kolomkoppen en waarden compleet zijn.'};
  async function open(files,{onRecognized}={}){
    if(active)throw Error('OCR_BUSY');
    const selected=Array.from(files||[]);if(!selected.length||selected.length>I().limits.images)throw Error('IMAGE_LIMIT');
    const initialIds=new Set(images.keys()),token=active={cancelled:false},queue=[],duplicates=[];
    let item,index=0,busy=false,loadingCurrent=0;
    const previous=document.activeElement,dialog=document.createElement('dialog');dialog.className='cws-smart-import si-image-dialog';
    dialog.setAttribute('aria-label',t('Afbeelding / foto herkennen'));
    dialog.innerHTML='<header class="dialog-header"><h2>'+esc(t('Afbeelding / foto herkennen'))+'</h2><button type="button" data-image-close aria-label="'+esc(t('Sluiten'))+'">×</button></header><main><p>'+esc(t('Herkenning gebeurt op dit apparaat. Je controleert de tekst en de planning vóór het importeren.'))+'</p><p>'+esc(t('Gebruik scherpe beelden met complete kolomkoppen. Handschrift, kleine tekst en reflecties kunnen extra correctie vereisen.'))+'</p><section aria-label="'+esc(t('Afbeeldingen en volgorde'))+'"><div data-image-queue></div><p role="status" data-image-duplicates></p></section><div class="si-image-tools"><button type="button" data-image-rotate>'+esc(t('90° draaien'))+'</button><button type="button" data-image-perspective>'+esc(t('Vier hoeken aanwijzen'))+'</button><button type="button" data-image-reset>'+esc(t('Uitsnede herstellen'))+'</button></div><div class="si-image-crop-grid"><div data-image-preview></div><section><p data-image-title></p><label><input type="checkbox" data-image-handwriting> '+esc(t('Handschrift of whiteboard: alle herkende velden begeleiden en controleren'))+'</label><label><input type="checkbox" data-image-full> '+esc(t('Hele afbeelding lezen, inclusief de tijdlijn'))+'</label><fieldset><legend>'+esc(t('Uitsnede in procenten'))+'</legend>'+[['left','Links',0],['top','Boven',0],['right','Rechts',100],['bottom','Onder',100]].map(([key,label,v])=>'<label>'+esc(t(label))+'<input type="number" data-image-crop="'+key+'" min="0" max="100" value="'+v+'"></label>').join('')+'</fieldset><p data-image-hint></p><ul data-image-warnings></ul><p role="status" aria-live="polite" data-image-progress></p><p class="si-error" data-image-error role="alert"></p></section></div></main><footer><button type="button" data-image-close>'+esc(t('Annuleren'))+'</button><button type="button" class="primary" data-image-recognize disabled>'+esc(t('Deze afbeelding herkennen'))+'</button></footer>';
    document.body.append(dialog);dialog.showModal();const output=dialog.querySelector('[data-image-progress]'),failure=dialog.querySelector('[data-image-error]'),recognizeButton=dialog.querySelector('[data-image-recognize]');
    const vision=document.createElement('section');vision.className='sv-suggest';vision.hidden=true;
    dialog.querySelector('.si-image-tools').before(vision);
    const close=async(cancel=true)=>{if(cancel){token.cancelled=true;token.dismiss?.();if(worker){const current=worker;worker=null;await current.terminate().catch(()=>{});}for(const [id,image]of images)if(!initialIds.has(id)){URL.revokeObjectURL(image.url);image.bitmap?.close?.();images.delete(id);}}dialog.close();dialog.remove();active=null;previous?.isConnected&&previous.focus({preventScroll:true});};
    dialog.querySelectorAll('[data-image-close]').forEach(button=>button.onclick=()=>close());dialog.addEventListener('cancel',event=>{event.preventDefault();void close();});
    function controls(){
      const available=!!item?.bitmap&&!queue[index]?.sheet;
      for(const node of dialog.querySelectorAll('[data-image-rotate],[data-image-perspective],[data-image-reset],[data-image-handwriting],[data-image-full],[data-image-crop]'))node.disabled=busy||!available;
      const choice=vision.querySelector('input');if(choice)choice.disabled=busy||!available;
      recognizeButton.disabled=busy||(!available&&(queue.some(entry=>!entry.sheet)||!queue.some(entry=>entry.sheet)));
      recognizeButton.textContent=t(available?'Deze afbeelding herkennen':'Afbeeldingen overnemen');
    }
    function renderQueue(){
      const pending=queue.filter(entry=>!entry.sheet);
      dialog.querySelector('[data-image-queue]').innerHTML=queue.length?'<table class="si-image-queue"><thead><tr><th>'+esc(t('Volgorde'))+'</th><th>'+esc(t('Afbeelding'))+'</th><th>'+esc(t('Acties'))+'</th></tr></thead><tbody>'+queue.map((entry,i)=>'<tr data-image-queue-id="'+esc(entry.id)+'" '+(i===index?'aria-current="true"':'')+'><td>'+(i+1)+'</td><td><button type="button" data-image-show="'+esc(entry.id)+'" '+(busy||entry.sheet?'disabled':'')+'>'+esc(entry.file.name)+'</button>'+(entry.sheet?' · '+esc(t('Herkend')):'')+'</td><td>'+[['up','Eerder'],['down','Later'],['remove','Verwijderen']].map(([action,label])=>'<button type="button" data-image-move="'+action+'" data-image-id="'+esc(entry.id)+'" aria-label="'+esc(t(label)+' · '+entry.file.name)+'" '+(busy||entry.sheet||action==='up'&&pending.indexOf(entry)===0||action==='down'&&pending.indexOf(entry)===pending.length-1?'disabled':'')+'>'+esc(t(label))+'</button>').join(' ')+'</td></tr>').join('')+'</tbody></table>':'<p>'+esc(t('Geen nieuwe afbeeldingen om te herkennen.'))+'</p>';
      dialog.querySelector('[data-image-duplicates]').textContent=duplicates.length?t('Identieke afbeeldingen overgeslagen')+': '+duplicates.join(', '):'';
      for(const button of dialog.querySelectorAll('[data-image-show]'))button.onclick=async()=>{if(busy)return;index=queue.findIndex(entry=>entry.id===button.dataset.imageShow);await current();};
      for(const button of dialog.querySelectorAll('[data-image-move]'))button.onclick=async()=>{
        if(busy)return;const from=queue.findIndex(entry=>entry.id===button.dataset.imageId),entry=queue[from];if(!entry||entry.sheet)return;
        const currentId=queue[index]?.id,action=button.dataset.imageMove;
        if(action==='remove'){
          queue.splice(from,1);const image=images.get(entry.id);if(image&&!initialIds.has(entry.id)){URL.revokeObjectURL(image.url);image.bitmap?.close?.();images.delete(entry.id);}
        }else{
          const to=pending[pending.indexOf(entry)+(action==='up'?-1:1)];if(!to)return;const at=queue.indexOf(to);[queue[from],queue[at]]=[queue[at],queue[from]];
        }
        index=queue.findIndex(entry=>entry.id===currentId&&!entry.sheet);if(index<0)index=queue.findIndex(entry=>!entry.sheet);await current();
      };
      controls();
    }
    function preview(){
      const canvas=rotated(item),host=dialog.querySelector('[data-image-preview]');host.replaceChildren(canvas);canvas.style.width='auto';canvas.style.maxWidth='100%';canvas.style.height='auto';canvas.style.maxHeight='60dvh';canvas.style.objectFit='contain';
      const sample=document.createElement('canvas'),scale=Math.min(1,512/Math.max(canvas.width,canvas.height));sample.width=Math.max(1,Math.round(canvas.width*scale));sample.height=Math.max(1,Math.round(canvas.height*scale));const sampleContext=sample.getContext('2d',{willReadFrequently:true});sampleContext.drawImage(canvas,0,0,sample.width,sample.height);item.quality=I().quality(sampleContext.getImageData(0,0,sample.width,sample.height).data,sample.width,sample.height);if(item.width<480||item.height<160)item.quality.warnings.push('IMAGE_SMALL');
      dialog.querySelector('[data-image-warnings]').innerHTML=item.quality.warnings.map(code=>'<li>'+esc(t(qualityText[code]||code))+'</li>').join('');
      // Detect the chart before drawing the manual selection frame. A failed
      // suggestion must never prevent an ordinary photo from being read.
      try{window.CWSVision?.suggest(vision,item,canvas);}
      catch{item.vision=null;vision.hidden=true;}
      const ctx=canvas.getContext('2d');ctx.strokeStyle='#176be8';ctx.lineWidth=Math.max(2,canvas.width/350);ctx.strokeRect(canvas.width*item.crop.left/100,canvas.height*item.crop.top/100,canvas.width*(item.crop.right-item.crop.left)/100,canvas.height*(item.crop.bottom-item.crop.top)/100);
      dialog.querySelector('[data-image-title]').textContent=(index+1)+' / '+queue.length+' · '+item.fileName;
      dialog.querySelector('[data-image-full]').checked=!!item.fullImage;
      dialog.querySelector('[data-image-handwriting]').checked=!!item.handwriting;
      dialog.querySelectorAll('[data-image-crop]').forEach(input=>input.value=item.crop[input.dataset.imageCrop]);
      canvas.onclick=event=>{if(busy||!item.markCorners)return;const rect=canvas.getBoundingClientRect();item.corners.push({x:(event.clientX-rect.left)/rect.width,y:(event.clientY-rect.top)/rect.height});const ctx=canvas.getContext('2d');ctx.fillStyle='#176be8';const point=item.corners.at(-1);ctx.beginPath();ctx.arc(point.x*canvas.width,point.y*canvas.height,Math.max(6,canvas.width/150),0,Math.PI*2);ctx.fill();dialog.querySelector('[data-image-hint]').textContent=t('Hoeken gekozen')+': '+item.corners.length+'/4';if(item.corners.length===4)item.markCorners=false;};
    }
    async function current(){
      const attempt=++loadingCurrent;if(item)item.vision=null;item=null;vision.hidden=true;failure.textContent='';dialog.querySelector('[data-image-preview]').replaceChildren();dialog.querySelector('[data-image-warnings]').replaceChildren();renderQueue();
      const entry=queue[index];if(!entry||entry.sheet){controls();return;}
      try{const decoded=await decode(entry.file);if(token.cancelled||attempt!==loadingCurrent)return;item=decoded;preview();}
      catch(error){failure.textContent=t(error.message==='IMAGE_FORMAT'?'Gebruik PNG, JPEG of WebP. Exporteer HEIC/HEIF eerst naar JPEG of PNG.':error.message==='IMAGE_LIMIT'?'Gebruik maximaal 10 afbeeldingen, elk 12 MB en 20 megapixels.':'Deze afbeelding kan niet worden geopend.');}
      controls();
    }
    dialog.querySelector('[data-image-rotate]').onclick=()=>{if(busy||!item)return;item.rotation=(item.rotation+90)%360;item.corners=[];preview();};
    dialog.querySelector('[data-image-reset]').onclick=()=>{if(busy||!item)return;item.crop={left:0,top:0,right:100,bottom:100};item.corners=[];item.markCorners=false;preview();};
    dialog.querySelector('[data-image-perspective]').onclick=()=>{if(busy||!item)return;item.corners=[];item.markCorners=true;dialog.querySelector('[data-image-hint]').textContent=t('Klik linksboven, rechtsboven, rechtsonder en linksonder op het document.');preview();};
    dialog.querySelector('[data-image-full]').onchange=event=>{if(!busy&&item){item.fullImage=event.target.checked;preview();}};
    dialog.querySelector('[data-image-handwriting]').onchange=event=>{if(!busy&&item){item.handwriting=event.target.checked;preview();}};
    dialog.querySelectorAll('[data-image-crop]').forEach(input=>input.onchange=()=>{if(!busy&&item){item.crop[input.dataset.imageCrop]=Number(input.value);preview();}});
    async function finish(){
      const approved=queue.filter(entry=>entry.sheet).map(entry=>entry.sheet);
      const plain=I().overlaps(approved.filter(sheet=>!sheet.visionHierarchy));
      const sheets=approved.map(sheet=>sheet.visionHierarchy?sheet:plain.shift());if(!sheets.length)return;await onRecognized?.(sheets);await close(false);}
    recognizeButton.onclick=async()=>{
      if(busy)return;if(!item){try{if(!queue.some(entry=>!entry.sheet))await finish();}catch(error){failure.textContent=t('Herkenning is niet gelukt. Probeer een kleinere uitsnede of plak de tekst.');}return;}busy=true;failure.textContent='';renderQueue();
      try{
        if(item.markCorners&&item.corners.length!==4)throw Error('IMAGE_GEOMETRY');
        const entry=queue[index],progress=value=>{
          if(!token.cancelled)output.textContent=t('Afbeelding herkennen…')+' '+Math.round((Number(value)||0)*100)+'%';
        };
        if(item.vision&&item.bars!==false){
          const reader=await engine(progress).catch(()=>null);if(token.cancelled)return;
          const sheet=await window.CWSVision.read(item,reader,token,progress);
          if(!sheet||token.cancelled){output.textContent='';return;}
          item.vision=null;item.recognized=true;item.bitmap.close();item.bitmap=null;
          entry.sheet=sheet;
        }else{
          entry.sheet=await recognize(item,token,progress);
          item.vision=null;
        }
        item=null;
        index=queue.findIndex(entry=>!entry.sheet);
        if(index>=0){output.textContent=t('Volgende afbeelding controleren');await current();}else await finish();
      }catch(error){if(!token.cancelled)failure.textContent=t(error.message==='IMAGE_CROP_INVALID'?'Kies een geldige uitsnede.':error.message==='IMAGE_GEOMETRY'?'Controleer de vier hoeken en de uitsnede.':error.message==='IMAGE_NO_TEXT'?'Geen leesbare tekst gevonden. Kies een scherpere foto of plak de tekst.':'Herkenning is niet gelukt. Probeer een kleinere uitsnede of plak de tekst.');}
      finally{busy=false;if(dialog.isConnected)renderQueue();}
    };
    output.textContent=t('Afbeeldingen op dubbelen controleren…');
    try{
      const seen=new Set([...images.values()].filter(image=>image.recognized).map(image=>image.id));
      for(const file of selected){
        if(token.cancelled)return dialog;if(file.size>I().limits.fileBytes)throw Error('IMAGE_LIMIT');
        const sha=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await file.arrayBuffer())),byte=>byte.toString(16).padStart(2,'0')).join(''),id='img-'+sha;
        if(seen.has(id)){duplicates.push(file.name);continue;}seen.add(id);queue.push({id,file});
      }
      output.textContent='';await current();
    }catch(error){failure.textContent=t(error.message==='IMAGE_LIMIT'?'Gebruik maximaal 10 afbeeldingen, elk 12 MB en 20 megapixels.':'Deze afbeelding kan niet worden geopend.');}
    return dialog;
  }
  window.CWSSmartImportImages=Object.freeze({open,source,release,images});
})();
