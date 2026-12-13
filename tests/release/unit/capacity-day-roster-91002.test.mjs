import test from 'node:test';
import assert from 'node:assert/strict';
import '../../../js/core/capacity-r02-model.js';
import '../../../js/core/dayplanning_model.js';
import {dayPlanningB0, DAYPLANNING_DATE as date} from '../helpers/dayplanning-fixture.mjs';

const cap=globalThis.CWS_CapacityModel, day=globalThis.CWS_DayPlanningModel;
test('B0 absence, partial leave and closure apply to both screens without losing saved overrides',()=>{
  const s=dayPlanningB0(), opts={start:date,end:date,dept:'PR',status:'Ingepland'};
  const matrix=()=>cap.build(s,opts).availableTotal;
  const roster=()=>day.metrics(s,day.list(s),date,{departmentId:'PR'}).rosterHours;
  assert.equal(matrix(),32);assert.equal(roster(),32);
  s.resourceAvailability=[{resourceId:'JAN',date,startTime:'11:00',endTime:'13:00',available:false}];
  assert.equal(matrix(),30.5);assert.equal(roster(),30.5);
  s.capacity={availabilityOverrides:{PR:{[date]:{hours:12}}}};
  s.settings.calendar.overrides[date]=true;
  const snapshot=JSON.stringify(s);
  for(const mode of ['day','week','month','year'])assert.equal(cap.build(s,{...opts,mode}).availableTotal,0);
  assert.equal(roster(),0);assert.equal(JSON.stringify(s),snapshot);
  s.settings.calendar.overrides[date]=false;
  assert.equal(matrix(),12);assert.equal(roster(),30.5); // a department limit never edits individual shifts
});

test('B0 resource totals exclude colleagues and count machines and pools by their own quantity',()=>{
  const s=dayPlanningB0(), rows=day.list(s), catalogue=day.resources(s);
  const load=id=>day.resourceLoad(s,catalogue.find(x=>x.id===id),rows,date,date);
  assert.deepEqual(load('JAN'),{available:8,planned:6,free:2,pooled:false});
  assert.equal(load('MARK').available,0);
  assert.deepEqual(load('LB1'),{available:8,planned:5,free:3,pooled:false});
  assert.equal(load('LB2').available,6);
  assert.deepEqual(load('KLEMMEN'),{available:48,planned:8,free:40,pooled:true});
  assert.equal(load('GAS'),null);
});

test('openings include partial pools, lunch, touching endpoints, maintenance and the edited work itself',()=>{
  const s=dayPlanningB0(),rows=day.list(s), resources=day.resources(s);
  const at=(id,startTime,endTime,excludeId)=>day.resourceOpenings(s,resources.find(r=>r.id===id),date,rows,{startTime,endTime,excludeId});
  assert.equal(at('JAN','08:00','09:00').quantity,0);
  assert.equal(at('JAN','08:00','09:00','N01').quantity,1);
  assert.equal(at('JAN','12:30','13:00').quantity,1);
  assert.equal(at('JAN','12:00','12:30').quantity,0);
  assert.equal(at('MARK','07:00','08:00').quantity,0);
  assert.equal(at('LB2','09:00','10:00').quantity,1);
  assert.equal(at('LB2','09:00','10:01').quantity,0);
  assert.equal(at('KLEMMEN','08:30','09:30').quantity,2);
  assert.equal(at('KLEMMEN','09:00','10:00').quantity,6);
  assert.equal(at('KLEMMEN','09:00','08:00').quantity,0);
  assert.deepEqual(at('JAN').slots.map(s=>s.start+'-'+s.end),['12:30-13:00','14:00-15:30']);
});
