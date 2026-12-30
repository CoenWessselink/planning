import test from 'node:test';
import assert from 'node:assert/strict';
import '../../../js/core/smart-import-vision-ocr.js';

const {scaleFromHeaders,fields,values,read,weeklyBands}=globalThis.CWSVisionOCR;
const axis={x:100,step:60};
const token=(text,i,y=0)=>({text,x:120+i*60,y,w:20,h:10,confidence:92});
const scale=labels=>scaleFromHeaders(labels.map((label,i)=>token(label,i)),axis);

test('Calendar labels establish day, week and month scales across boundaries',()=>{
  assert.equal(scale(['30-12-2028','31-12-2028','01-01-2029']).unit,'day');
  const weeks=scale(['2028-07-07','2028-07-14','2028-07-21']);
  assert.equal(weeks.unit,'week');
  assert.equal(weeks.first,'2028-07-07');
  assert.equal(weeks.year,2028);
  assert.equal(scale(['01/01/2028','01/02/2028','01/03/2028']).unit,'month');
});

test('Week spacing does not invent a year or anchor',()=>{
  const a=scale(['05-08','12-08','19-08']);
  assert.equal(a.unit,'week');
  assert.equal(a.first,'');
  assert.equal(a.year,'');
  assert.equal(a.anchorLabel,'05-08');
  assert.equal(scale(['31/02/2028','?','-']).first,'');
  assert.equal(scale(['1','2','3','4','5','6','7','8','9','10']).unit,'');
});

test('A blurred separator requires multiple readings spanning two months',()=>{
  const a=scale(['?','147','217','287','48','118','188','258']);
  assert.equal(a.unit,'week');
  assert.equal(a.inferredAnchor,true);
  assert.equal(a.anchorLabel,'07-07');
  assert.equal(a.year,'');
  assert.equal(a.first,'');
  assert.equal(scale(['147','217','287']).unit,'');
});

test('Multiple header layouts preserve the planned and actual column owners',()=>{
  const combined=(first,last)=>[
    {...token(first,0),x:115,w:90},{...token(last,2),x:235,w:90},
    ...['Start','Duration','Start','Duration','Progress'].map((label,i)=>token(label,i,16))
  ];
  assert.deepEqual(fields(combined('Actual','Planned')).map(t=>t.field),
    ['actualStart','actualDuration','plannedStart','plannedDuration','progress']);
  const cols=fields(combined('Planning','Realisatie'));
  assert.deepEqual(cols.map(t=>t.field),['plannedStart','plannedDuration','actualStart','actualDuration','progress']);
  const data=['4','8','7','2','0%'].map((v,i)=>({...token(v,i),x:127+i*60,w:i===4?12:6}));
  assert.deepEqual(values(data,cols),{plannedStart:4,plannedDuration:8,actualStart:7,actualDuration:2,progress:0});
  assert.deepEqual(values([{...data[0],w:20},{...data[1],confidence:2},{...data[4],text:'120%'}],cols),{});
  assert.deepEqual(fields([token('Start',0),token('Start',1)]),[]);
});

test('The calendar detector requires both weekly groups and daily labels',()=>{
  const width=400,height=48;
  const mock=pattern=>({width,height,getContext:()=>({getImageData:(x,y,w,h)=>{
    const data=new Uint8ClampedArray(w*h*4);
    for(let j=0;j<h;j++)for(let i=0;i<w;i++){
      data[4*(j*w+i)+1]=pattern(i,j)?200:40;
    }
    return {data};
  }})});
  const probe=p=>weeklyBands(mock(p),{x:0,step:8},32,16);
  assert.equal(probe((i,j)=>j<8?i%56<10:i%8<3),true);
  assert.equal(probe((i,j)=>j<8&&i%56<10),false);
  assert.equal(probe(i=>i%8<3),false);
});

test('Cancellation prevents any recognition work',async()=>{
  await assert.rejects(read(null,null,null,{cancelled:true}),/OCR_CANCELLED/);
});

test('A damaged first calendar cell can be recovered only from consistent dated positions',()=>{
  const leap=scale(['?','29-02-2028','01-03-2028','02-03-2028']);
  assert.equal(leap.unit,'day');
  assert.equal(leap.first,'2028-02-28');
  assert.equal(scale(['?','04-01-2027','11-01-2027','18-01-2027']).first,'2026-12-28');
  assert.equal(scale(['?','01-01-2027','01-02-2027','01-03-2027']).first,'2026-12-01');
  assert.equal(scale(['?','01-01-2027']).first,'');
  const inconsistent=scaleFromHeaders([token('26-12-2026',0),token('28-12-2026',1)],{...axis,unit:'day'});
  assert.equal(inconsistent.first,'');
});

test('A printed range has to agree with the inclusive day grid, including the blank margins',()=>{
  const dates=[token('24-11-2026',0),token('t/m',1),token('27-07-2027',2)];
  const {printedPeriod}=globalThis.CWSVisionOCR;
  assert.deepEqual(printedPeriod(dates,246),{first:'2026-11-24',unit:'day',year:2026});
  assert.equal(printedPeriod(dates,245),null);
  assert.equal(printedPeriod(dates.slice().reverse(),246),null);
  assert.equal(printedPeriod([dates[0],{...dates[2],confidence:14}],246),null);
  assert.equal(printedPeriod([token('29-02-2027',0),dates[2]],149),null);
});
