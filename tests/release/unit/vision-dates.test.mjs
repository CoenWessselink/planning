import test from 'node:test';
import assert from 'node:assert/strict';
import '../../../js/core/smart-import-vision-dates.js';

const {valid,shift,range,position,projection,normalize,collect}=globalThis.CWSVisionDates;
const first='2027-01-04';
const task=(overrides={})=>({include:true,name:'Montage',level:0,group:false,from:0,to:1,progress:null,...overrides});
const phase=(name,level=0)=>({include:true,name,level,group:true});
const review=rows=>collect(first,'day',rows);

test('the time axis requires a real ISO date, explicit year and supported scale',()=>{
  for(const date of ['1900-01-01','2000-02-29','2028-02-29','2199-12-31'])assert.equal(valid(date),true,date);
  for(const date of [null,undefined,'','01-03','2027','2027-2-03','03/02/2027','2027-01-01T00:00:00Z',
    '1899-12-31','2200-01-01','1900-02-29','2100-02-29','2027-02-29','2027-04-31','2027-00-01']){
    assert.equal(valid(date),false,String(date));
    assert.deepEqual(collect(date,'day',[task()]),{error:'axis'});
  }
  for(const unit of ['',null,'weeks','year'])assert.deepEqual(collect(first,unit,[task()]),{error:'axis'});
  assert.deepEqual(collect(first,'month',[task()]),{error:'axis'});
  assert.equal(position(first,'month',first),null);
  assert.equal(position(first,'week','2027-02-29'),null);
});

test('calendar columns are inclusive through weekdays, DST changes and year boundaries',()=>{
  for(const [anchor,unit,from,to,start,end] of [
    ['2027-03-27','day',0,2,'2027-03-27','2027-03-29'],
    ['2027-10-30','day',1,2,'2027-10-31','2027-11-01'],
    ['2026-12-28','week',0,0,'2026-12-28','2027-01-03'],
    ['2026-12-28','week',1,2,'2027-01-04','2027-01-17'],
    ['2027-11-01','month',2,3,'2028-01-01','2028-02-29'],
    ['2027-02-01','month',0,0,'2027-02-01','2027-02-28'],
    ['2199-12-01','month',0,0,'2199-12-01','2199-12-31']
  ]){
    assert.deepEqual(range(anchor,unit,from,to),[start,end]);
    assert.equal(shift(anchor,unit,from),start);
    assert.equal(position(anchor,unit,start),from);
    assert.equal(position(anchor,unit,end),to);
  }
  assert.equal(position(first,'week','2027-01-03'),-1);
  assert.equal(position('2027-01-01','month','2026-12-31'),-1);
  for(const [from,to] of [[-1,2],[2,1],[0.5,2],[1,1.5],[1,5000],[null,1],['0',1]])assert.deepEqual(range(first,'day',from,to),['','']);
  assert.deepEqual(range('2199-12-31','day',0,1),['','']);
  assert.equal(shift(first,'week',5001),'');
});

test('normalization compares one-based source columns with zero-based bars and flags conflicting evidence',()=>{
  const source={name:'  Staalbouw  ',plannedStart:'2',plannedDuration:'3',from:1,to:3,progress:'0',level:1};
  const normal=normalize(source);
  assert.deepEqual([normal.name,normal.progress,normal.conflict,normal.uncertain,normal.include],['Staalbouw',0,false,false,true]);
  assert.equal(source.name,'  Staalbouw  ');
  const mismatch=normalize({...source,from:0,to:2});
  assert.deepEqual([mismatch.from,mismatch.to,mismatch.conflict,mismatch.uncertain],[0,2,true,true]);
  const numeric=normalize({name:'Ruimte',plannedStart:'2',plannedDuration:'3'});
  assert.deepEqual([numeric.from,numeric.to,numeric.uncertain],[1,3,true]);
  assert.equal(normalize({...source,segments:[{},{}]}).uncertain,true);
  assert.equal(normalize({...source,level:99}).level,20);
  assert.equal(normalize({...source,level:-2}).level,0);
  assert.equal(normalize({...source,progress:'125'}).progress,null);
  assert.equal(normalize({...source,progress:''}).progress,null);
});

test('planned and actual dates are projected separately and explicit edits override only their corresponding dates',()=>{
  const row=task({from:0,to:1,actualStart:'2',actualDuration:'2'});
  assert.deepEqual(projection(first,'week',row),{
    start:'2027-01-04',end:'2027-01-17',actualStart:'2027-01-11',actualEnd:'2027-01-24'
  });
  const absolute=normalize({...row,plannedStart:'2026-12-30',plannedEnd:'2027-01-08',actualStart:'2027-01-01',actualEnd:'2027-01-12'});
  assert.deepEqual(projection(first,'week',absolute),{
    start:'2026-12-30',end:'2027-01-08',actualStart:'2027-01-01',actualEnd:'2027-01-12'
  });
  assert.deepEqual(projection(first,'week',{...absolute,end:'2027-01-09',realStart:'2027-01-02',realEnd:''}),{
    start:'2026-12-30',end:'2027-01-09',actualStart:'2027-01-02',actualEnd:''
  });
  assert.deepEqual(projection('2028-01-01','month',task({from:0,to:0,actualStart:2,actualDuration:1})),{
    start:'2028-01-01',end:'2028-01-31',actualStart:'2028-02-01',actualEnd:'2028-02-29'
  });
});

test('collection validates selected ancestors and returns only approved values, with original error indices',()=>{
  const input=[phase('Bouw'),phase('Staal',1),task({level:2,progress:62.5,bitmap:'private',segments:[{}]}),
    task({include:false,level:9,name:'',progress:300}),task({level:1,name:'  Afwerking '})];
  assert.deepEqual(review(input),{rows:[
    {name:'Bouw',group:true,level:0},{name:'Staal',group:true,level:1},
    {name:'Montage',group:false,level:2,start:first,end:'2027-01-05',actualStart:'',actualEnd:'',progress:62.5},
    {name:'Afwerking',group:false,level:1,start:first,end:'2027-01-05',actualStart:'',actualEnd:'',progress:null}
  ]});
  assert.deepEqual(review([{...input[0],include:false},input[1],input[2]]),{error:'level',index:1});
  assert.deepEqual(review([phase('A'),task({level:2})]),{error:'level',index:1});
  assert.deepEqual(review([task(),task({level:1})]),{error:'level',index:1});
  assert.deepEqual(review([phase('A'),task({level:1,include:false}),phase('B')]),{error:'empty',index:0});
  assert.deepEqual(review([task(),phase('A')]),{error:'empty',index:1});
  assert.deepEqual(review([task({include:false})]),{error:'none'});
  for(const name of ['  ','X'.repeat(241)])assert.deepEqual(review([task({name})]),{error:'name',index:0});
});

test('review reports invalid planned and actual ranges separately without inferring completion from dates',()=>{
  for(const delta of [{from:2,to:1},{start:''},{end:'2027-02-29'},{start:'2027-01-06'}]){
    assert.deepEqual(review([task(),task(delta)]),{error:'planned',index:1});
  }
  for(const delta of [{realEnd:'2027-01-03'},{realStart:'2027-02-29'},{realStart:'2027-01-09',realEnd:'2027-01-08'}]){
    assert.deepEqual(review([task(),task(delta)]),{error:'actual',index:1});
  }
  for(const progress of [NaN,Infinity,-1,100.1,'42'])assert.deepEqual(review([task({progress})]),{error:'progress',index:0});
  for(const progress of [null,0,1,25.5,100]){
    const [row]=review([task({progress,realStart:'2027-01-06'})]).rows;
    assert.equal(row.progress,progress);
    assert.equal(row.actualStart,'2027-01-06');
    assert.equal(row.actualEnd,'');
    assert.equal(row.end,'2027-01-05');
  }
});

test('visual review uses company working days and both calendar overrides',()=>{
  const weekend=task({from:5,to:6});
  assert.deepEqual(collect(first,'day',[weekend],{}),{error:'closed',index:0});
  assert.equal(collect(first,'day',[weekend],{workweek:{6:true}}).rows[0].end,'2027-01-10');
  assert.equal(collect(first,'day',[weekend],{overrides:{'2027-01-10':false}}).rows.length,1);
  assert.equal(collect(first,'day',[task({to:0})],{overrides:{[first]:true}}).error,'closed');
});
