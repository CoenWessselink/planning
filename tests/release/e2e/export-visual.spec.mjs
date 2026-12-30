import {test,expect} from '@playwright/test';
import {fileURLToPath} from 'node:url';

const plan=lang=>({lang,warnings:[],project:{name:'Nieuwbouw staalconstructie',nr:'0071'},tasks:[
  {id:'1',name:'Staalbouw',type:'phase'},
  {id:'2',sourceId:'0010',name:'Montage kolommen Noord',phase:'Staalbouw',parentId:'1',start:'2027-01-04',end:'2027-01-05',hours:18.5,progress:25},
  {id:'3',name:'Überprüfung Müller & Co.',phase:'Staalbouw',parentId:'1',start:'2027-01-11',end:'2027-01-12',hours:0,progress:100},
  {id:'4',name:'Ingebruikname',phase:'Staalbouw',parentId:'1',start:'2027-02-01',end:'2027-02-01',milestone:true},
  {id:'5',name:'Nog te plannen'}
]});

test.beforeEach(async({page})=>{
  await page.route('**/cws-visual-fixture',route=>route.fulfill({contentType:'text/html',body:'<!DOCTYPE html><body></body>',
    headers:{'Content-Security-Policy':"default-src 'self'; script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self'; worker-src 'self' blob:"}}));
  await page.goto('/cws-visual-fixture');
  for(const name of ['smart-import-derived','smart-import-model','smart-import-image-model','smart-import-images','smart-import-pdf-gantt','smart-import-pdf','planning-export-visual']){
    await page.addScriptTag({path:fileURLToPath(new URL('../../../js/core/'+name+'.js',import.meta.url))});
  }
});

for(const lang of ['nl','en','de'])test('visual export preserves dates, task labels, milestone, hours and codes as native PDF text in '+lang,async({page})=>{
  const external=[];
  page.on('request',req=>{if(/^https?:/.test(req.url())&&new URL(req.url()).origin!==new URL(page.url()).origin)external.push(req.url());});
  await page.setViewportSize({width:lang==='nl'?1440:390,height:844});
  const out=await page.evaluate(async data=>{
    window.CWSLocale={get:()=>data.lang};
    const blob=await CWSExportVisual.write('pdf',data),file=new File([blob],'test.pdf',{type:blob.type});
    const result=await CWSImportPDF.read(file);
    const sheet=result.sheets[0],a=CWSSmartImportModel.recognize(sheet);
    const values=sheet.rows.filter(r=>r.rowNo>a.headerRow).map(r=>r.values);
    await CWSSmartImportImages.release();
    return {mime:blob.type,values,mapping:a.mapping,warnings:data.warnings,pages:result.sheets.length};
  },plan(lang));
  expect(out.pages).toBe(1);expect(out.mime).toBe('application/pdf');expect(out.warnings).toEqual([]);
  expect(out.mapping).toMatchObject({0:'nr',1:'taskId',2:'task',3:'phase',4:'start',5:'end',6:'hours',7:'milestone'});
  expect(out.values).toHaveLength(5);
  expect(out.values[1]).toEqual(['0071','0010','Montage kolommen Noord','Staalbouw','2027-01-04','2027-01-05',lang==='en'?'18.5':'18,5','']);
  expect(out.values[2][2]).toBe('Überprüfung Müller & Co.');expect(out.values[2][6]).toBe('0');
  expect(out.values[3][7]).toBe(lang==='en'?'Yes':'Ja');expect(out.values[4][4]).toBe('');
  expect(external).toEqual([]);
});

test('one shared timeline spans every PDF page and the final record remains readable',async({page})=>{
  const out=await page.evaluate(async data=>{
    data.tasks=Array.from({length:63},(_,i)=>({...data.tasks[2],id:String(i+1),name:'Bouwdeel '+(i+1)}));
    const blob=await CWSExportVisual.write('pdf',data);
    const result=await CWSImportPDF.read(new File([blob],'long.pdf',{type:blob.type}));
    const tasks=result.sheets.map(s=>s.rows.filter(r=>r.rowNo>CWSSmartImportModel.recognize(s).headerRow).map(r=>r.values[2]));
    await CWSSmartImportImages.release();return tasks;
  },plan('nl'));
  expect(out.map(arr=>arr.length)).toEqual([31,31,1]);
  expect(out.flat()).toEqual(Array.from({length:63},(_,i)=>'Bouwdeel '+(i+1)));
});

test('mobile image downloads have correct encoding, legible dimensions and a visible Gantt',async({page})=>{
  await page.setViewportSize({width:390,height:844});
  const result=await page.evaluate(async data=>{
    const out=[];
    for(const format of ['png','jpeg','webp']){
      const blob=await CWSExportVisual.write(format,data);
      const {type,width,height}=CWSSmartImportImageModel.imageFormat(await blob.arrayBuffer());
      const image=await createImageBitmap(blob),canvas=document.createElement('canvas');
      canvas.width=width;canvas.height=height;
      const ctx=canvas.getContext('2d');ctx.drawImage(image,0,0);image.close();
      const colors=ctx.getImageData(Math.ceil(width*.65),Math.floor(height*.5),Math.floor(width*.34),Math.floor(height*.49)).data;
      let bars=0,milestone=0;
      for(let i=0;i<colors.length;i+=4){
        if(colors[i]<70&&colors[i+2]>130)bars++;
        if(colors[i]>155&&colors[i+1]<155&&colors[i+2]<65)milestone++;
      }
      out.push({type,mime:blob.type,width,height,bars,milestone});
      canvas.width=canvas.height=0;
    }
    return out;
  },plan('nl'));
  expect(result.map(r=>r.type)).toEqual(['image/png','image/jpeg','image/webp']);
  for(const r of result){
    expect(r.mime).toBe(r.type);expect(r.width).toBeGreaterThan(2400);expect(r.height).toBeGreaterThan(500);
    expect(r.bars).toBeGreaterThan(200);expect(r.milestone).toBeGreaterThan(50);
  }
});
test('a visual export reports shortened labels and refuses oversized images instead of truncating rows',async({page})=>{
  const out=await page.evaluate(async data=>{
    data.tasks[0].name='Lang '.repeat(180);
    await CWSExportVisual.write('png',data);
    data.tasks=Array.from({length:5000},()=>data.tasks[1]);
    let message='';
    try{await CWSExportVisual.write('png',data);}catch(error){message=error.message;}
    return {warnings:data.warnings,message};
  },plan('de'));
  expect(out.warnings.join(' ')).toContain('gekürzt');expect(out.message).toContain('PDF');
});

test('Safari-style PNG fallback becomes a lossless, independently decodable WebP with identical pixels',async({page})=>{
  await page.setViewportSize({width:390,height:844});
  const result=await page.evaluate(async data=>{
    const native=HTMLCanvasElement.prototype.toBlob;
    const copies=[];
    HTMLCanvasElement.prototype.toBlob=function(cb,type,quality){
      if(type==='image/webp'){
        const {width,height}=this;
        copies.push(this.getContext('2d').getImageData(0,0,width,height).data);
        return native.call(this,cb,'image/png');
      }
      return native.call(this,cb,type,quality);
    };
    let blob;
    try{blob=await CWSExportVisual.write('webp',data);}
    finally{HTMLCanvasElement.prototype.toBlob=native;}
    const bytes=await blob.arrayBuffer(),header=new DataView(bytes);
    const signature=new TextDecoder().decode(new Uint8Array(bytes,8,8));
    const decoded=await createImageBitmap(blob),canvas=document.createElement('canvas');
    const w=canvas.width=decoded.width,h=canvas.height=decoded.height;
    const ctx=canvas.getContext('2d',{willReadFrequently:true});ctx.drawImage(decoded,0,0);decoded.close();
    const original=copies.at(-1),rgba=ctx.getImageData(0,0,w,h).data;
    const same=rgba.length===original.length&&rgba.every((channel,i)=>channel===original[i]);
    return {mime:blob.type,w,h,same,signature,size:bytes.byteLength,riff:header.getUint32(4,true)+8};
  },plan('nl'));
  expect(result.mime).toBe('image/webp');expect(result.signature).toBe('WEBPVP8L');
  expect(result.riff).toBe(result.size);expect(result.size).toBeLessThan(1024*1024);
  expect(result.w).toBeGreaterThan(2400);expect(result.h).toBeGreaterThan(500);expect(result.same).toBe(true);
});

test('WebP remains downloadable when the native browser encoder returns null on a large schedule',async({page})=>{
  const result=await page.evaluate(async data=>{
    data.tasks=Array.from({length:135},(_,i)=>({...data.tasks[i%5],id:String(i+1)}));
    const native=HTMLCanvasElement.prototype.toBlob;
    HTMLCanvasElement.prototype.toBlob=function(cb){cb(null);};
    let blob;
    try{blob=await CWSExportVisual.write('webp',data);}
    finally{HTMLCanvasElement.prototype.toBlob=native;}
    const img=await createImageBitmap(blob),{width,height}=img;img.close();
    return {width,height,mime:blob.type,size:blob.size};
  },plan('de'));
  expect(result.mime).toBe('image/webp');expect(result.height).toBeGreaterThan(5000);
  expect(result.width*result.height).toBeLessThan(15000000);
  expect(result.size).toBeLessThan(12*1024*1024);
});
