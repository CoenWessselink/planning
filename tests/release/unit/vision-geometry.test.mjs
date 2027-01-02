import test from 'node:test';
import assert from 'node:assert/strict';
import '../../../js/core/smart-import-vision-geometry.js';

const {detect}=globalThis.CWSVisionGeometry;

// All raster data is generated in memory. There are no OCR fixtures or
// screen-specific dimensions in these tests.
function sheet(kind,step=12,dy=18){
  const w=780,h=400,x0=200,y0=50;
  const rgba=new Uint8ClampedArray(w*h*4).fill(255);
  function rect(x,y,width,height,r,g=r,b=r){
    for(let j=y;j<y+height;j++)for(let i=x;i<x+width;i++){
      const p=(j*w+i)*4;
      rgba[p]=r;rgba[p+1]=g;rgba[p+2]=b;
    }
  }
  rect(0,0,w,25,30);
  rect(0,h-50,w,50,30);
  for(let x=x0;x<w-10;x+=step)rect(x,40,1,300,222);
  for(let row=0;row<12;row++){
    const y=y0+dy*row;
    if(kind!=='borderless')rect(10,y,w-20,1,222);
    rect(18,y+4,18,3,102);
    if(kind==='empty')continue;
    if(kind==='stages'){
      if(row%6===0){
        rect(15,y+6,44,5,80);
        continue;
      }
      for(let x=22;x<68;x+=5)rect(x,y+5,2,7,70);
      for(let x=162;x<194;x+=5)rect(x,y+5,2,7,70);
      if(row>=10)continue;
      if(row===1)rect(x0,y+1,2*step,dy-1,185);
    }
    if(kind==='status'){
      rect(245+row%4*80,y+4,25,10,36,95,186);
      continue;
    }
    if(kind==='progress'||kind==='bars')rect(100,y+3,30+row%4*9,dy-6,36,95,186);
    if(kind==='progress')continue;
    const from=row*2,to=from+1+row%4;
    if(kind==='weekends'){
      for(let i=from;i<=to;i++)if(i%7<5)rect(x0+i*step,y+1,step,dy-1,36,95,186);
      for(let i=5;i<28;i+=7)rect(x0+i*step,y+1,step*2,dy-1,185);
    }else if(kind==='insets'){
      rect(x0+from*step,y,step*(to-from+1),dy,36,95,186);
      for(let i=from;i<=to;i++)rect(x0+i*step+3,y+4,step-6,dy-8,255);
    }else rect(x0+from*step,y+3,step*(to-from+1),dy-6,36,95,186);
  }
  if(kind!=='borderless')rect(10,y0+12*dy,w-20,1,222);
  return detect(rgba,w,h);
}

test('Projects inclusive column spans on a regular grid, ignoring a percentage column',()=>{
  for(const [kind,step,dy] of [['bars',6,13],['bars',20,24],['bars',9,9],['borderless',12,18],['insets',12,18]]){
    const chart=sheet(kind,step,dy);
    assert.ok(chart,kind);
    assert.ok(chart.crop.y>=25&&chart.crop.y+chart.crop.h<=350);
    assert.ok(Math.abs(chart.axis.x-200)<1);
    assert.ok(Math.abs(chart.axis.step-step)<.1);
    assert.equal(chart.axis.unit,'');
    assert.equal(chart.rows.length,12);
    for(const [i,row] of chart.rows.entries()){
      assert.equal(row.group,false);
      assert.equal(row.from,i*2);
      assert.equal(row.to,i*2+1+i%4);
      assert.deepEqual(row.segments,[{from:row.from,to:row.to}]);
      assert.match(row.color,/^#[a-f0-9]{6}$/);
    }
  }
});

test('Keeps interrupted tasks on one line and retains both visible pieces',()=>{
  const chart=sheet('weekends');
  assert.equal(chart.axis.unit,'day');
  assert.equal(chart.rows.length,12);
  assert.deepEqual(chart.rows[2].segments,[{from:4,to:4},{from:7,to:7}]);
  assert.equal(chart.rows[2].from,4);
  assert.equal(chart.rows[2].to,7);
});

test('Ordinary tables, status badges, single progress columns and invalid rasters are declined',()=>{
  for(const kind of ['empty','status','progress'])assert.equal(sheet(kind),null,kind);
  assert.equal(detect(new Uint8ClampedArray(14),300,200),null);
  assert.equal(detect(null,300,200),null);
  assert.equal(detect(new Uint8ClampedArray(300*200*4),300,200),null);
});

test('Phase separators and numbered trailing tasks stay distinct from visible bars',()=>{
  const chart=sheet('stages');
  assert.equal(chart.rows.length,12);
  assert.deepEqual(chart.rows.filter(r=>r.group).map(r=>r.level),[0,0]);
  assert.equal(chart.rows[1].level,1);
  assert.equal(chart.rows[1].from,0);
  assert.equal(chart.rows[1].to,4);
  for(const row of chart.rows.slice(-2)){
    assert.equal(row.group,false);
    assert.equal(row.uncertain,true);
    assert.equal(row.from,null);
    assert.equal(row.to,null);
    assert.deepEqual(row.segments,[]);
  }
});

test('Ruled PDF scan uses one row per task and keeps interrupted bars out of the automatic dates',()=>{
  const w=1040,h=500,data=new Uint8ClampedArray(w*h*4).fill(255);
  const fill=(x,y,width,height,color=[90,90,90])=>{
    for(let i=y;i<y+height;i++)for(let j=x;j<x+width;j++)data.set(color,4*(i*w+j));
  };
  for(let y=20;y<=440;y+=84)fill(20,y,1000,1);
  for(const x of [20,80,220,320,420,520,620,720,820,920,1020])fill(x,20,1,421);
  const spans=[[[0,1]],[[1,4]],[[2,3],[5,7]],[[7,8]]];
  for(const [i,pieces] of spans.entries()){
    fill(100,136+84*i,68,16);
    for(const [a,b] of pieces)fill(220+a*100,129+84*i,(b-a)*100,34,[30,60,195]);
  }
  const chart=globalThis.CWSVisionGeometry.detectPrint(data,w,h);
  assert.equal(chart.printed.columns,8);
  assert.deepEqual(chart.rows.map(r=>[r.from,r.to]),[[0,0],[1,3],[null,null],[7,7]]);
  assert.equal(chart.rows[2].uncertain,true);
  assert.deepEqual(chart.rows[2].segments,[{from:2,to:2},{from:5,to:6}]);
  // A full-height blue line inside the gap is not another task.
  fill(620,274,10,81,[23,107,232]);
  assert.deepEqual(globalThis.CWSVisionGeometry.detectPrint(data,w,h).rows[2].segments,chart.rows[2].segments);
  fill(220,20,800,420,[255,255,255]);
  assert.equal(globalThis.CWSVisionGeometry.detectPrint(data,w,h),null);
});
