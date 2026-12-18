import test from 'node:test';
import assert from 'node:assert/strict';
import '../../../js/core/smart-import-model.js';
import '../../../js/core/smart-import-image-model.js';
const M=globalThis.CWSSmartImportImageModel;
const word=(text,x,y,width=80,confidence=95)=>({text,bbox:{x0:x,y0:y,x1:x+width,y1:y+20},confidence});
test('OCR rows retain empty columns, leading zeroes and source regions instead of shifting hours into a name',()=>{
  const words=[word('Projectnummer',10,10,140),word('Projectnaam',220,10,130),word('Uren',500,10,50),word('0012',10,60,50),word('Hal',220,60,30),word('Noord',260,60,60),word('80',500,60,30),word('0013',10,100,50),word('40',500,100,30,60)];
  const sheet=M.fromWords(words,{width:700,height:160,imageId:'img-one',fileName:'planning.png'});
  assert.deepEqual(sheet.rows[1].values,['0012','Hal Noord','80']);assert.deepEqual(sheet.rows[2].values,['0013','','40']);assert.equal(sheet.rows[2].ocrConfidence[2],60);assert.deepEqual(sheet.rows[1].sourceBoxes[1],{x0:220,y0:60,x1:320,y1:80});assert.equal(sheet.sourceType,'image');assert.ok(sheet.warnings.includes('OCR_UNCERTAIN'));
});
test('a perspective correction and its inverse retain every source corner and the middle point',()=>{
  const corners=[{x:20,y:10},{x:450,y:40},{x:400,y:310},{x:40,y:280}],matrix=M.quadrilateral(corners),inverse=M.invert(matrix);
  for(const [x,y]of [[0,0],[1,0],[1,1],[0,1],[.5,.5]]){const actual=M.point(matrix,x,y),back=M.point(inverse,actual.x,actual.y);assert.ok(Math.abs(back.x-x)<1e-8);assert.ok(Math.abs(back.y-y)<1e-8);}
  const upperLeft=M.point(matrix,0,0);assert.deepEqual(upperLeft,corners[0]);assert.throws(()=>M.quadrilateral([corners[0],corners[2],corners[1],corners[3]]),/IMAGE_GEOMETRY/);
});
test('image magic bytes and dimensions are checked before the browser decodes pixels',()=>{
  const bytes=new Uint8Array(32);bytes.set([137,80,78,71,13,10,26,10]);const view=new DataView(bytes.buffer);view.setUint32(16,1600);view.setUint32(20,900);assert.deepEqual(M.imageFormat(bytes),{type:'image/png',width:1600,height:900});view.setUint32(16,100000);assert.throws(()=>M.imageFormat(bytes),/IMAGE_LIMIT/);assert.throws(()=>M.imageFormat(new TextEncoder().encode('<svg onload="run()"></svg>')),/IMAGE_FORMAT/);
});
test('empty or invalid OCR output yields an explicit failure and never invented work',()=>{
  assert.throws(()=>M.fromWords([],{width:500,height:300}),/IMAGE_NO_TEXT/);
  assert.throws(()=>M.fromWords([word('Wrong',499,10)],{width:500,height:300}),/IMAGE_GEOMETRY/);
});
test('supervised handwriting keeps engine confidence honest and requires every nonempty field to be reviewed',()=>{
  const sheet=M.fromWords([word('Projectnummer',10,10,140),word('Projectnaam',220,10,130),word('Uren',500,10,50),word('0012',10,60,50),word('Hal Noord',220,60,100),word('80',500,60,30)],{width:700,height:160,imageId:'handwritten',handwriting:true});
  assert.equal(sheet.handwriting,true);assert.deepEqual(sheet.rows[1].ocrReviewRequired,[0,1,2]);assert.equal(sheet.rows[1].ocrConfidence[0],95);assert.deepEqual(sheet.rows[1].ocrReviewed,[]);
});
test('ambiguous numeric glyphs, tiny text and clipped cells need review without changing the source text',()=>{
  const input=[word('Projectnummer',10,10,140),word('Projectnaam',220,10,130),word('Uren',500,10,50),word('OO12',10,60,50),word('Hal Noord',220,60,100),word('80',500,60,30)];
  const sheet=M.fromWords(input,{width:700,height:160});assert.deepEqual(sheet.rows[1].ocrReviewRequired,[0]);assert.equal(sheet.rows[1].values[0],'OO12');
  input[3].bbox.y1=68;input[5].bbox.x1=700;const uncertain=M.fromWords(input,{width:700,height:160});assert.ok(uncertain.rows[1].ocrReviewRequired.includes(0));assert.ok(uncertain.rows[1].ocrReviewRequired.includes(2));assert.ok(uncertain.warnings.includes('OCR_CROPPED_TEXT'));
});
test('image quality warnings distinguish flat low-information pictures from sharp dark grids',()=>{
  const pixels=new Uint8ClampedArray(32*32*4).fill(255),flat=M.quality(pixels,32,32);assert.ok(flat.warnings.includes('IMAGE_LOW_CONTRAST'));assert.ok(flat.warnings.includes('IMAGE_BLUR'));assert.ok(flat.warnings.includes('IMAGE_MOSTLY_BLANK'));
  for(let y=0;y<32;y++)for(let x=0;x<32;x++){const at=(y*32+x)*4,value=(x+y)%2?20:235;pixels[at]=pixels[at+1]=pixels[at+2]=value;}
  const grid=M.quality(pixels,32,32);assert.deepEqual(grid.warnings,[]);assert.ok(grid.sharpness>flat.sharpness);assert.throws(()=>M.quality(pixels,33,32),/IMAGE_INVALID/);
});
test('overlapping photos flag both matching data rows and keep the original sheets unchanged',()=>{
  const first={name:'page-one',imageId:'img-one',headerRow:1,warnings:[],rows:[{rowNo:1,values:['Project','Naam']},{rowNo:2,values:['0012','Hal Noord'],ocrConfidence:{0:99,1:99}}]};
  const second={name:'page-two',imageId:'img-two',headerRow:1,warnings:[],rows:[{rowNo:1,values:['Project','Naam']},{rowNo:2,values:['0012','  HAL  NOORD '],ocrConfidence:{0:99,1:99}},{rowNo:3,values:['0013','Zuid']}]};
  const result=M.overlaps([first,second]);assert.deepEqual(result[0].rows[1].ocrReviewRequired,[0,1]);assert.deepEqual(result[1].rows[1].ocrReviewRequired,[0,1]);assert.deepEqual(result[0].rows[1].overlapSources,[{sheet:'page-two',row:2,imageId:'img-two'}]);assert.ok(result[0].warnings.includes('OCR_OVERLAP_REVIEW'));assert.deepEqual(result[1].rows[2].ocrReviewRequired,[]);assert.deepEqual(first.warnings,[]);assert.equal(first.rows[1].overlapSources,undefined);assert.equal(result[0].rows[0].overlapSources,undefined);
});
function rasterFixture(){
  const map=(x,y)=>({x:x*2+10,y:y*2+20}),sheet=M.fromWords([word('Projectnummer',10,10,100),word('Taak',140,10,50),word('2026-12-07',270,10,90),word('2026-12-08',390,10,90),word('0012',10,60,50),word('Werk',140,60,60)],{width:500,height:140,imageId:'grid-photo',sourceMap:map}),pixels=new Uint8ClampedArray(500*140*4).fill(255);
  const paint=(x0,x1,color)=>{for(let y=52;y<88;y++)for(let x=x0;x<x1;x++){const at=(y*500+x)*4;pixels.set([...color,255],at);}};
  return {sheet,pixels,map,paint};
}
test('image raster colors are proposals with original regions, including empty OCR cells, and never invent hours',()=>{
  const {sheet,pixels,map,paint}=rasterFixture();paint(235,375,[200,40,40]);paint(375,500,[200,40,40]);
  const result=M.rasterColors(sheet,pixels,500,140,{sourceMap:map});assert.deepEqual(result.styleCells.map(cell=>[cell.row,cell.column,cell.fill]),[[2,2,'#d03030'],[2,3,'#d03030']]);assert.ok(result.warnings.includes('OCR_RASTER_REVIEW'));assert.deepEqual(result.rows[1].values,['0012','Werk','','']);assert.deepEqual(result.rows[1].sourceBoxes[2],{x0:470,y0:128,x1:760,y1:192});assert.deepEqual(result.rows[1].sourceBoxes[1],sheet.rows[1].sourceBoxes[1]);assert.equal(sheet.rows[1].sourceBoxes[2],undefined);
  const model=globalThis.CWSSmartImportModel,recognition=model.recognize(result),options={target:'tasks',mapping:{0:'nr',1:'task'},grid:{from:2,to:3,unit:'day',meanings:{'#d03030':{role:'planning'}}}};
  const unconfirmed=model.gridRecords(result,recognition,options);assert.ok(unconfirmed.records[0].issues.some(issue=>issue.code==='GRID_CONFIRM_REQUIRED'));
  const confirmed=model.gridRecords(result,recognition,{...options,grid:{...options.grid,confirmed:true}}).records[0];assert.equal(confirmed.values.start,'2026-12-07');assert.equal(confirmed.values.end,'2026-12-08');assert.equal(confirmed.values.hours??null,null);assert.equal(confirmed.issues.length,0);
});
test('white or mixed-color image cells produce uncertainty instead of a guessed planning bar',()=>{
  const {sheet,pixels,paint}=rasterFixture();const blank=M.rasterColors(sheet,pixels,500,140);assert.equal(blank.styleCells.length,0);assert.ok(blank.warnings.includes('OCR_RASTER_UNCERTAIN'));
  paint(235,300,[200,40,40]);paint(300,375,[40,40,200]);const mixed=M.rasterColors(sheet,pixels,500,140);assert.equal(mixed.styleCells.length,0);assert.ok(mixed.warnings.includes('OCR_RASTER_UNCERTAIN'));assert.throws(()=>M.rasterColors(sheet,pixels,499,140),/IMAGE_GEOMETRY/);
});
test('dark raster backgrounds remain a separate confirmable color instead of extending a task through an empty day',()=>{
  const {sheet,pixels}=rasterFixture();for(let at=0;at<pixels.length;at+=4){pixels[at]=pixels[at+1]=pixels[at+2]=32;pixels[at+3]=255;}
  for(let y=52;y<88;y++)for(let x=235;x<375;x++){const at=(y*500+x)*4;pixels[at]=48;pixels[at+1]=112;pixels[at+2]=208;}
  const result=M.rasterColors(sheet,pixels,500,140),colors=Object.fromEntries(result.styleCells.filter(cell=>cell.column>=2).map(cell=>[cell.column,cell.fill]));assert.notEqual(colors[2],colors[3]);
  const model=globalThis.CWSSmartImportModel,records=model.gridRecords(result,model.recognize(result),{target:'tasks',mapping:{0:'nr',1:'task'},grid:{from:2,to:3,unit:'day',confirmed:true,meanings:{[colors[2]]:{role:'planning'},[colors[3]]:{role:'ignore'}}}}).records;
  assert.equal(records.length,1);assert.equal(records[0].values.start,'2026-12-07');assert.equal(records[0].values.end,'2026-12-07');assert.equal(records[0].values.hours??null,null);
});
