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
    const id='img-'+sha,item={id,fileName:file.name,bitmap,width:bitmap.width,height:bitmap.height,url:previous?.url||URL.createObjectURL(file),rotation:previous?.rotation||0,crop:previous?.crop||{left:0,top:0,right:100,bottom:100},corners:[],format};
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
  async function recognize(item,token,progress){
    const prepared=await prepare(item,token),ocr=await engine(progress);if(token.cancelled)throw Error('OCR_CANCELLED');
    let result;try{result=await bounded(ocr.recognize(prepared.canvas,{},{text:true,blocks:true,tsv:true}));}catch(error){worker=null;await ocr.terminate().catch(()=>{});throw error;}if(token.cancelled)throw Error('OCR_CANCELLED');
    const sheet=I().fromWords(words(result.data),{width:prepared.canvas.width,height:prepared.canvas.height,imageId:item.id,fileName:item.fileName,sourceMap:prepared.map});
    sheet.originalWidth=item.width;sheet.originalHeight=item.height;item.bitmap.close();item.bitmap=null;return sheet;
  }
  function source(container,imageId,box){
    const item=images.get(imageId);if(!container||!item)return;
    container.innerHTML='<strong>'+esc(item.fileName)+'</strong><div class="si-image-canvas"><img alt="'+esc(t('Originele bronafbeelding'))+'" src="'+esc(item.url)+'"><svg aria-hidden="true" viewBox="0 0 '+item.width+' '+item.height+'" preserveAspectRatio="none">'+(box?'<rect x="'+box.x0+'" y="'+box.y0+'" width="'+Math.max(1,box.x1-box.x0)+'" height="'+Math.max(1,box.y1-box.y0)+'"></rect>':'')+'</svg></div><p>'+esc(t('Controleer de gemarkeerde tekst in de bron. Onduidelijke waarden kun je in de tabel aanpassen.'))+'</p>';
  }
  async function open(files,{onRecognized}={}){
    if(active)throw Error('OCR_BUSY');
    const selected=Array.from(files||[]);if(!selected.length||selected.length>I().limits.images)throw Error('IMAGE_LIMIT');
    const initialIds=new Set(images.keys());
    const token=active={cancelled:false};let item,index=0,busy=false,preparedSheets=[];
    const previous=document.activeElement,dialog=document.createElement('dialog');dialog.className='cws-smart-import si-image-dialog';
    dialog.setAttribute('aria-label',t('Afbeelding / foto herkennen'));
    dialog.innerHTML='<header class="dialog-header"><h2>'+esc(t('Afbeelding / foto herkennen'))+'</h2><button type="button" data-image-close aria-label="'+esc(t('Sluiten'))+'">×</button></header><main><p>'+esc(t('Herkenning gebeurt op dit apparaat. Je controleert de tekst en de planning vóór het importeren.'))+'</p><p>'+esc(t('Gebruik scherpe beelden met complete kolomkoppen. Handschrift, kleine tekst en reflecties kunnen extra correctie vereisen.'))+'</p><div class="si-image-tools"><button type="button" data-image-rotate>'+esc(t('90° draaien'))+'</button><button type="button" data-image-perspective>'+esc(t('Vier hoeken aanwijzen'))+'</button><button type="button" data-image-reset>'+esc(t('Uitsnede herstellen'))+'</button></div><div class="si-image-crop-grid"><div data-image-preview></div><section><p data-image-title></p><fieldset><legend>'+esc(t('Uitsnede in procenten'))+'</legend>'+[['left','Links',0],['top','Boven',0],['right','Rechts',100],['bottom','Onder',100]].map(([key,label,v])=>'<label>'+esc(t(label))+'<input type="number" data-image-crop="'+key+'" min="0" max="100" value="'+v+'"></label>').join('')+'</fieldset><p data-image-hint></p><p role="status" aria-live="polite" data-image-progress></p><p class="si-error" data-image-error role="alert"></p></section></div></main><footer><button type="button" data-image-close>'+esc(t('Annuleren'))+'</button><button type="button" class="primary" data-image-recognize>'+esc(t('Deze afbeelding herkennen'))+'</button></footer>';
    document.body.append(dialog);dialog.showModal();const output=dialog.querySelector('[data-image-progress]'),failure=dialog.querySelector('[data-image-error]');
    const close=async(cancel=true)=>{if(cancel){token.cancelled=true;if(worker){const current=worker;worker=null;await current.terminate().catch(()=>{});}for(const [id,image]of images)if(!initialIds.has(id)){URL.revokeObjectURL(image.url);image.bitmap?.close?.();images.delete(id);}}dialog.close();dialog.remove();active=null;previous?.isConnected&&previous.focus({preventScroll:true});};
    dialog.querySelectorAll('[data-image-close]').forEach(b=>b.onclick=()=>close());dialog.addEventListener('cancel',e=>{e.preventDefault();void close();});
    function preview(){
      const canvas=rotated(item),host=dialog.querySelector('[data-image-preview]');host.replaceChildren(canvas);canvas.style.width='auto';canvas.style.maxWidth='100%';canvas.style.height='auto';canvas.style.maxHeight='60dvh';canvas.style.objectFit='contain';
      const ctx=canvas.getContext('2d');ctx.strokeStyle='#176be8';ctx.lineWidth=Math.max(2,canvas.width/350);ctx.strokeRect(canvas.width*item.crop.left/100,canvas.height*item.crop.top/100,canvas.width*(item.crop.right-item.crop.left)/100,canvas.height*(item.crop.bottom-item.crop.top)/100);
      dialog.querySelector('[data-image-title]').textContent=(index+1)+' / '+selected.length+' · '+item.fileName;
      dialog.querySelectorAll('[data-image-crop]').forEach(input=>input.value=item.crop[input.dataset.imageCrop]);
      canvas.onclick=e=>{if(busy||!item.markCorners)return;const r=canvas.getBoundingClientRect();item.corners.push({x:(e.clientX-r.left)/r.width,y:(e.clientY-r.top)/r.height});const ctx=canvas.getContext('2d');ctx.fillStyle='#176be8';const p=item.corners.at(-1);ctx.beginPath();ctx.arc(p.x*canvas.width,p.y*canvas.height,Math.max(6,canvas.width/150),0,Math.PI*2);ctx.fill();dialog.querySelector('[data-image-hint]').textContent=t('Hoeken gekozen')+': '+item.corners.length+'/4';if(item.corners.length===4)item.markCorners=false;};
    }
    async function current(){try{failure.textContent='';item=await decode(selected[index]);if(token.cancelled)return;preview();}catch(error){failure.textContent=t(error.message==='IMAGE_FORMAT'?'Gebruik PNG, JPEG of WebP. Exporteer HEIC/HEIF eerst naar JPEG of PNG.':error.message==='IMAGE_LIMIT'?'Gebruik maximaal 10 afbeeldingen, elk 12 MB en 20 megapixels.':'Deze afbeelding kan niet worden geopend.');}}
    dialog.querySelector('[data-image-rotate]').onclick=()=>{if(busy||!item)return;item.rotation=(item.rotation+90)%360;item.corners=[];preview();};
    dialog.querySelector('[data-image-reset]').onclick=()=>{if(busy||!item)return;item.crop={left:0,top:0,right:100,bottom:100};item.corners=[];item.markCorners=false;preview();};
    dialog.querySelector('[data-image-perspective]').onclick=()=>{if(busy||!item)return;item.corners=[];item.markCorners=true;dialog.querySelector('[data-image-hint]').textContent=t('Klik linksboven, rechtsboven, rechtsonder en linksonder op het document.');preview();};
    dialog.querySelectorAll('[data-image-crop]').forEach(input=>input.onchange=()=>{if(item){item.crop[input.dataset.imageCrop]=Number(input.value);preview();}});
    dialog.querySelector('[data-image-recognize]').onclick=async()=>{
      if(busy||!item)return;busy=true;failure.textContent='';const button=dialog.querySelector('[data-image-recognize]');button.disabled=true;
      try{
        if(item.markCorners&&item.corners.length!==4)throw Error('IMAGE_GEOMETRY');
        const sheet=await recognize(item,token,(progress,status)=>{if(!token.cancelled)output.textContent=t('Afbeelding herkennen…')+' '+Math.round((Number(progress)||0)*100)+'%';});
        preparedSheets.push(sheet);index++;
        if(index<selected.length){output.textContent=t('Volgende afbeelding controleren');await current();}
        else{await onRecognized?.(preparedSheets);await close(false);}
      }catch(error){if(!token.cancelled)failure.textContent=t(error.message==='IMAGE_CROP_INVALID'?'Kies een geldige uitsnede.':error.message==='IMAGE_GEOMETRY'?'Controleer de vier hoeken en de uitsnede.':error.message==='IMAGE_NO_TEXT'?'Geen leesbare tekst gevonden. Kies een scherpere foto of plak de tekst.':'Herkenning is niet gelukt. Probeer een kleinere uitsnede of plak de tekst.');}
      finally{busy=false;if(button.isConnected)button.disabled=false;}
    };
    await current();return dialog;
  }
  window.CWSSmartImportImages=Object.freeze({open,source,release,images});
})();
