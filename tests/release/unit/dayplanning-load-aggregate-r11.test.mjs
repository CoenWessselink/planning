import test from 'node:test';
import assert from 'node:assert/strict';
import '../../../js/core/dayplanning_model.js';
import '../../../js/core/planning-calendar-model.js';
const M = globalThis.CWS_DayPlanningModel;
const start='2026-12-07', end='2026-12-13';
function fixture(extra={}) {
  const resource={id:'R',type:'employee',daily:8,...extra};
  const st={settings:{calendar:{workweek:{6:true}}},resources:{byId:{R:resource}}};
  const context=M.calculationContext(st);
  return {st,context,r:context.resources[0]};
}
const work=hours=>({date:start,employeeIds:['R'],hours,bookingMode:'daily-hours',projectId:'P'});
test('supply totals survive daily cache eviction and do not cache filtered demand',()=>{
  const {st,r,context}=fixture();
  const load=(items,opts={})=>M.resourceLoad(st,r,items,start,end,{context,...opts});
  assert.deepEqual(load([work(2)]),{available:48,planned:2,free:46,pooled:false});
  context.supply.clear();
  assert.deepEqual(load([work(6)]),{available:48,planned:6,free:42,pooled:false});
  assert.equal(context.supply.size,0);
  assert.equal(load([],{skipWeekend:true}).available,40);
  assert.equal(context.supply.size,5);
  assert.equal(M.resourceLoad(st,r,[],end,end,{context}).available,0);
  assert.equal(context.supply.size,6);
});
test('unknown days stay unknown even after a warm lookup, including zero and unknown pool quantities',()=>{
  for (const [extra, expected] of [[{daily:null},null],[{type:'machine',planningMode:'pool',quantity:null},null],[{type:'machine',planningMode:'pool',quantity:0},0],[{daily:0},0]]) {
    const {st,r,context}=fixture(extra);
    for(let i=0;i<2;i++)assert.equal(M.resourceLoad(st,r,[],start,end,{context}).available,expected);
  }
  for(const planningMode of ['consumable','requirement']){
    const {st,r}=fixture({planningMode});
    assert.equal(M.resourceLoad(st,r,[],start,end),null);
  }
});
test('pool quantity hours and free balance use the raw range sum before rounding',()=>{
  const {st,r,context}=fixture({type:'machine',planningMode:'pool',quantity:1.123456,daily:1.234567});
  const booking={date:start,startTime:'08:00',endTime:'09:00',resourceBookings:[{resourceId:'R',quantity:0.1234565}]};
  const raw=Array(6).fill(1.123456*1.234567).reduce((a,b)=>a+b), round=n=>Math.round(n*1e6)/1e6;
  for(let i=0;i<2;i++)assert.deepEqual(M.resourceLoad(st,r,[booking],start,end,{context}),{pooled:true,planned:round(.1234565),available:round(raw),free:round(raw-.1234565)});
});
test('filtered loads can skip range supply but still account for exact daily breaks and unknown effort',()=>{
  const {st,r,context}=fixture({breaks:[{start:'12:00',end:'13:00'}]});
  const items=[{...work(4),startTime:'10:00',endTime:'14:00'}];
  const load=()=>M.resourceLoad(st,r,items,start,end,{context,includeAvailability:false});
  assert.deepEqual(load(),{pooled:false,planned:3,available:null,free:null});
  assert.equal(context.supply.size,1);
  assert.equal(context.supplyRanges,undefined);
  items.push(work(null));
  assert.deepEqual(load(),{pooled:false,planned:null,available:null,free:null,knownPlanned:3,plannedKnown:false});
});
test('the demand-only metrics path skips roster work, keeping all demand counters exact',()=>{
  const {st,context}=fixture();
  for(const rows of [[work(2)],[work(null)],[work(3),{...work(2),demandMode:'reservation'}]]) {
    const full=M.metrics(st,rows,'',{start,end}), demand=M.metrics(st,rows,'',{start,end,roster:false,context});
    for(const field of ['requiredHours','assignedHours','unassignedHours','overassignedHours','knownRequiredHours','knownAssignedHours'])assert.equal(demand[field],full[field]);
    assert.equal(demand.rosterHours,null);
    assert.equal(demand.freeRosterHours,null);
  }
  assert.equal(context.supply.size,0);
  assert.equal(context.rosterAggregates,undefined);
});
test('six multi-day ranges share exact calendar and access scope only',()=>{
  const {st}=fixture(),scope={companyId:'A'},render=M.renderContext(st,scope),{context}=render;
  for(let i=0;i<40;i++)M.resourceLoad(st,render.resources[0],[],start,M.addDays(end,i),{context});
  assert.equal(context.supplyRanges.get(render.resources[0]).size,6);
  assert.equal(context.supplyDays.size,32);
  assert.equal(M.renderContext({...st,ui:{query:'next'}},scope,render),render);
  assert.equal(M.renderContext(st,{companyId:'B'},render).context.supplyRanges,undefined);
  st.settings.calendar.overrides={[start]:true};
  const updated=M.renderContext(st,scope,render);
  assert.equal(updated.context.supplyRanges,undefined);
  assert.equal(M.resourceLoad(st,updated.resources[0],[],start,end,{context:updated.context}).available,40);
});
test('FIFO rotates individual day entries at 50,000, preserving recent days',()=>{
  const {st,r,context}=fixture();
  for(let i=0;i<50000;i++)context.supply.set('key'+i,{});
  for(let i=0;i<3;i++){
    const date=M.addDays(start,i);
    assert.equal(M.resourceLoad(st,r,[],date,date,{context}).available,8);
    assert.equal(context.supply.size,50000);
    assert.equal(context.supply.has('key'+i),false);
    assert.equal(context.supply.has('key'+(i+1)),true);
    assert.equal(context.supply.has(JSON.stringify(['R',start])),true);
  }
});
