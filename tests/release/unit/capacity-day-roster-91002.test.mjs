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
