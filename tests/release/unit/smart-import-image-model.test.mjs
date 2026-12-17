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
