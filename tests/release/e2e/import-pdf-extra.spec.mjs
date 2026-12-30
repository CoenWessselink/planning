import {test,expect} from '@playwright/test';
import {fileURLToPath} from 'node:url';

// Chromium prints a small, independent source file. Use the actual same-origin
// PDF.js module and worker, plus the same layout model as the import wizard.
test.beforeEach(async({page})=>{
  await page.route('**/pdf-fixture',route=>route.fulfill({contentType:'text/html',body:'<!DOCTYPE html><body></body>',
    headers:{'Content-Security-Policy':"default-src 'self'; script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self'; worker-src 'self' blob:"}}));
  await page.goto('/pdf-fixture');
  for(const name of ['smart-import-derived','smart-import-model','smart-import-image-model','smart-import-images','smart-import-pdf-gantt','smart-import-pdf']){
    await page.addScriptTag({path:fileURLToPath(new URL('../../../js/core/'+name+'.js',import.meta.url))});
  }
});
const table=(id='0012')=>'<table><tr><th>Projectnummer</th><th>Projectnaam</th><th>Uren</th></tr><tr><td>'+id+'</td><td>Hal Noord</td><td>17,5</td></tr></table>';
async function fixture(page,parts){
  await page.evaluate(rows=>{
    document.body.innerHTML='<style>@page{size:850px 430px;margin:0}body{margin:0}section{break-before:page;height:400px;padding:12px}section:first-of-type{break-before:auto}table{width:780px;table-layout:fixed;text-align:left;font:20px Arial}td,th{height:45px}</style>'+rows.map(part=>'<section>'+part+'</section>').join('');
    for(const canvas of document.querySelectorAll('canvas')){
      canvas.width=720;canvas.height=270;
      const ctx=canvas.getContext('2d');ctx.font='24px Arial';
      ctx.fillText('Projectnummer                  Projectnaam                Uren',25,55);
      ctx.fillText('0015                                     Hal Zuid                       38',25,120);
      const img=document.createElement('img');img.src=canvas.toDataURL();canvas.replaceWith(img);
    }
    return Promise.all(Array.from(document.images,img=>img.decode()));
  },parts);
  return (await page.pdf({preferCSSPageSize:true,printBackground:true})).toString('base64');
}

test('Native PDF tables retain page order, labels, source boxes and local previews',async({page})=>{
  const requests=[];
  page.on('request',req=>requests.push(req.url()));
  const bytes=await fixture(page,[table(),table('0013')]);
  const result=await page.evaluate(async data=>{
    window.CWSLocale={get:()=> 'en'};
    const file=new File([Uint8Array.from(atob(data),c=>c.charCodeAt(0))],'hall.pdf',{type:'application/pdf'});
    const book=await CWSImportPDF.read(file);
    const rows=book.sheets.map(sheet=>sheet.rows[1].values),sheet=book.sheets[0];
    const out={rows,notices:book.notices,names:book.sheets.map(s=>s.name),pages:book.sheets.map(s=>s.pdfPage)};
    if(!sheet)return out;
    const host=document.createElement('div');document.body.append(host);
    CWSSmartImportImages.source(host,sheet.imageId,sheet.rows[1].sourceBoxes[1]);
    await host.querySelector('img').decode();
    out.width=host.querySelector('img').naturalWidth;
    out.mark=Number(host.querySelector('rect').getAttribute('width'));
    out.mapping=CWSSmartImportModel.recognize(sheet).mapping;
    await CWSSmartImportImages.release();
    out.remaining=CWSSmartImportImages.images.size;
    return out;
  },bytes);
  expect(result.pages).toEqual([1,2]);
  expect(result.names).toEqual(['hall.pdf · page 1','hall.pdf · page 2']);
  expect(result.rows).toEqual([['0012','Hal Noord','17,5'],['0013','Hal Noord','17,5']]);
  expect(result.mapping).toMatchObject({0:'nr',1:'name',2:'hours'});
  expect(result.width).toBeGreaterThan(500);expect(result.mark).toBeGreaterThan(5);
  expect(result.remaining).toBe(0);
  expect(requests.some(url=>url.includes('/assets/import-pdf/5.6.205/pdf.min.mjs'))).toBe(true);
  const origin=new URL(page.url()).origin;
  expect(requests.filter(url=>/^https?:/.test(url)&&new URL(url).origin!==origin)).toEqual([]);
});

test('Mixed PDFs go to OCR as a complete ordered queue, without partial imports',async({page})=>{
  const result=await page.evaluate(async data=>{
    window.CWSLocale={get:()=> 'de'};
    const file=new File([Uint8Array.from(atob(data),c=>c.charCodeAt(0))],'Mix.pdf');
    const book=await CWSImportPDF.read(file);
    return {notice:book.notices.join(' '),sheets:book.sheets.length,queue:await Promise.all(book.photos.map(async photo=>[photo.name,photo.type,CWSSmartImportImageModel.imageFormat(await photo.arrayBuffer()).width])),remaining:CWSSmartImportImages.images.size};
  },await fixture(page,[table(),'<canvas></canvas>']));
  expect(result.sheets).toBe(0);
  expect(result.remaining).toBe(0);
  expect(result.notice).toContain('Bilderkennung');
  expect(result.queue.map(([name,type])=>[name,type])).toEqual([['Mix.pdf · Seite 1.png','image/png'],['Mix.pdf · Seite 2.png','image/png']]);
  expect(result.queue.every(([, ,width])=>width>500)).toBe(true);
});

test('Malformed and oversized PDFs, including over ten pages, do not produce partial results',async({page})=>{
  const result=await page.evaluate(async data=>{
    const messages=[];
    const large={size:10*1024*1024+1,arrayBuffer:()=>{throw Error('must not read');}};
    for(const file of [large,new File(['bad file'],'bad.pdf'),new File([Uint8Array.from(atob(data),c=>c.charCodeAt(0))],'long.pdf')]){
      try{await CWSImportPDF.read(file);messages.push('accepted');}catch(error){messages.push(error.message);}
    }
    return {messages,remaining:CWSSmartImportImages.images.size};
  },await fixture(page,Array.from({length:11},()=>table())));
  expect(result.messages[0]).toContain('10 MB');
  expect(result.messages[1]).toContain('PDF kon niet');
  expect(result.messages[2]).toContain('10 pagina');
  expect(result.remaining).toBe(0);
});

test('Rows repeated across PDF pages need explicit review',async({page})=>{
  const result=await page.evaluate(async data=>{
    const file=new File([Uint8Array.from(atob(data),c=>c.charCodeAt(0))],'repeat.pdf');
    const book=await CWSImportPDF.read(file);
    const review=book.sheets.map(s=>({fields:s.rows[1].ocrReviewRequired,duplicates:s.rows[1].overlapSources?.length}));
    await CWSSmartImportImages.release();
    return review;
  },await fixture(page,[table(),table()]));
  expect(result).toHaveLength(2);
  for(const row of result){
    expect(row.duplicates).toBe(1);
    expect(row.fields).toEqual(expect.arrayContaining([0,1,2]));
  }
});
