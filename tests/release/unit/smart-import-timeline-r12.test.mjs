import test from 'node:test';
import assert from 'node:assert/strict';
import '../../../js/core/smart-import-model.js';
import '../../../js/core/smart-import-image-model.js';
const I=globalThis.CWSSmartImportImageModel, M=globalThis.CWSSmartImportModel;
const width=1000,height=500,cols=[20,60,250,350,400];
function pixels(xs){
  const data=new Uint8ClampedArray(width*height*4).fill(255);
  function ink(x,y){const i=4*(width*y+x);data.fill(0,i,i+3);}
  for(const x of xs)for(let y=10;y<490;y++)ink(x,y);
  for(let y=100;y<490;y+=20)for(let x=20;x<990;x++)ink(x,y);
  return data;
}
const grid=I.timelineGrid(pixels([...cols,420,440,460,480,500,520]),width,height);
function scan(header){
  const rows=[['','Planning'],header,['1','Tekening controleren','Extern','20'],['','Vloer plaatsen','','4']];
  const words=rows.flatMap((row,r)=>row.flatMap((text,c)=>{
    const x=cols[c]+4,y=r*35+15;
    return text?[{text,confidence:98,bbox:{x0:x,y0:y,x1:cols[c+1]-5,y1:y+16}}]:[];
  }));
  return I.fromWords(words,{width,height,imageId:'scan',grid,sourceMap:(x,y)=>({x:x*2+10,y:y*2+30})});
}
test('P38 a ruled timeline requires a repeating time axis and a wide label column',()=>{
  assert.deepEqual(grid.cols,cols);
  assert.equal(I.timelineGrid(pixels(cols),width,height),null);
  assert.equal(I.timelineGrid(pixels([20,40,60,80,100,120,140,160,180,200,220,240,260,280,300]),width,height),null);
  assert.equal(I.timelineGrid(new Uint8ClampedArray(width*height*4),width,height),null);
});
test('P38 map only task text, keep missing cells, original crop coordinates and mandatory review',()=>{
  for(const header of [['Nr.','Omschrijving','Resource','Dagen'],['Regel','Naam','Bedrijf','Duur'],['','Werkzaamheden','Bedrijf',''],['No.','Description','Resource','Days'],['Nr.','Aufgabe','Firma','Tage']]){
    const sheet=scan(header),a=M.recognize(sheet);
    assert.equal(a.headerRow,2);
    assert.deepEqual(a.mapping,{0:'',1:'task',2:'',3:''});
    assert.deepEqual(sheet.rows[3].values,['','Vloer plaatsen','','4']);
    assert.deepEqual(sheet.rows[3].sourceBoxes[1],{x0:138,x1:500,y0:270,y1:302});
    const result=M.records(sheet,a,{target:'tasks'}).records;
    assert.equal(result.length,2);
    assert.ok(result.every(row=>row.issues.some(i=>i.code==='OCR_REVIEW_REQUIRED')));
    assert.ok(result.every(row=>row.values.hours==null&&row.values.nr==null));
  }
});
test('P38 weak or competing task headings require manual mapping, alternatives preserve the source',()=>{
  for(const header of [['N','Sach','',''],['','Naam','',''],['Regel','Naam','Taak','Dagen']]){
    const sheet=scan(header),a=M.recognize(sheet);
    assert.equal(Object.values(a.mapping).some(Boolean),false);
    assert.equal(sheet.rows[1].values[1],header[1]);
  }
  const sheet=scan(['Regel','Naam','Bedrijf','Dagen']);
  assert.ok(!M.recognize({...sheet,rows:sheet.rows.slice(0,3)}).mapping[1]);
  assert.equal(M.recognize({...sheet,timelineTable:false}).mapping[1],'name');
  assert.equal(M.recognize({...sheet,sourceType:'xlsx'}).mapping[1],'name');
});
test('P38 invalid mappings and days mapped as numeric hours stay blocked even after review',()=>{
  const sheet=scan(['Regel','Naam','Bedrijf','Dagen']),a=M.recognize(sheet);
  for(const row of sheet.rows)row.ocrReviewed=[0,1,2,3];
  for(const bad of [{3:'hours'},{2:null},{2:'unknown'},{9:'hours'}]){
    const result=M.records(sheet,a,{target:'tasks',mapping:{1:'task',...bad}}).records;
    assert.ok(result.every(row=>row.issues.some(i=>i.code==='INVALID_MAPPING')));
    assert.ok(result.every(row=>row.values.hours==null));
  }
});
test('P38 manual header selection also works below the first 40 OCR rows',()=>{
  const sheet=scan(['Nr','Omschrijving','Team','Dagen']);
  sheet.rows.forEach(row=>row.rowNo+=45);
  sheet.rows.unshift(...Array.from({length:45},(_,i)=>({rowNo:i+1,values:['','','','']})));
  assert.equal(M.recognize(sheet,{headerRow:47}).mapping[1],'task');
});
