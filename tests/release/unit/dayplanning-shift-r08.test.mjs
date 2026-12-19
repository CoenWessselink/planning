import test from 'node:test';
import assert from 'node:assert/strict';
import '../../../js/core/dayplanning_model.js';
import {dayPlanningB0} from '../helpers/dayplanning-fixture.mjs';

const M=globalThis.CWS_DayPlanningModel;
const night=(date,extra={})=>M.normalize({id:'night',projectId:'P-26041',departmentId:'PR',date,
  startTime:'22:00',endTime:'06:00',hours:8,remainingHours:7.25,dayPlanningVersion:1,...extra});

for(const [start,end] of [
  ['2027-02-28','2027-03-01'],['2028-02-28','2028-02-29'],['2028-02-29','2028-03-01'],
  ['2026-12-31','2027-01-01'],['2027-03-27','2027-03-28'],['2027-10-30','2027-10-31']
])test('A20 local clock and calendar days '+start+' to '+end+' preserve exact demand and daily budgets',()=>{
  const state=dayPlanningB0(),job=night(start,{employeeIds:['JAN'],requiredPeople:1,
    resourceBookings:[{resourceId:'LB1',quantity:1},{resourceId:'GAS',quantity:4}],
    staffPlan:{travelHours:0.25,setupHours:1,overtimeHours:3}});
  const parts=M.splitNightShift(state,job,null,{endDate:end});
  const totals=M.metrics(state,parts);
  assert.equal(totals.count,1);assert.equal(totals.assignedHours,8);assert.equal(totals.machineHours,8);
  assert.deepEqual(parts.map(row=>[row.date,row.hours,row.nightShift.endDate]),[[start,2,end],[end,6,end]]);
  assert.equal(parts[1].resourceBookings.length,1);assert.equal(parts[1].resourceBookings[0].resourceId,'LB1');
  for(const field of ['hours','remainingHours'])assert.equal(parts[0][field]+parts[1][field],job[field]);
  for(const key of ['travelHours','setupHours','overtimeHours'])assert.equal(parts[0].staffPlan[key]+parts[1].staffPlan[key],job.staffPlan[key]);
  assert.throws(()=>M.splitNightShift(state,job,null,{endDate:start}));
  state.planningAssignments=parts;
  const before=structuredClone(parts);
  const updated=M.changeNightShift(state,parts[1].id,{startTime:'21:00',endTime:'05:00'});
  assert.equal(updated.reduce((sum,row)=>sum+row.remainingHours,0),7.25);
  assert.equal(updated.reduce((sum,row)=>sum+row.hours,0),8);
  assert.deepEqual(parts,before);
});

test('A20 ending exactly at midnight creates no empty second reservation or guessed legacy link',()=>{
  const state=dayPlanningB0(),job=night('2026-12-31',{endTime:'00:00',hours:2});
  const rows=M.splitNightShift(state,job);
  assert.equal(rows.length,1);assert.equal(rows[0].endTime,'24:00');assert.equal(rows[0].nightShift.endDate,'2027-01-01');
  assert.equal(M.nightProblem([],rows),'');
  const legacy=M.splitNightShift(state,night('2026-12-07'));
  for(const row of legacy)delete row.nightShift;
  state.planningAssignments=legacy;
  assert.deepEqual(M.nightParts(state,legacy[0].id),[]);
  assert.equal(M.nightProblem(legacy,[{...legacy[0],hours:1}]),'');
  assert.equal(M.metrics(state,legacy).count,2);
});

test('A20 changing the whole interval respects partial unknowns, recorded hours and second-day locks',()=>{
  const state=dayPlanningB0(),rows=M.splitNightShift(state,night('2026-12-07',{hours:null}));
  state.planningAssignments=rows;
  assert.deepEqual(M.changeNightShift(state,'night',{endTime:'04:00'}).map(r=>r.hours),[null,null]);
  for(const patch of [{actualHours:2},{locked:true},{status:'gereed'},{remainingHours:null}]){
    state.planningAssignments=[rows[0],{...rows[1],...patch}];
    assert.throws(()=>M.changeNightShift(state,'night',{endTime:'04:00'}));
  }
});

test('P28 remaining execution work can exceed the budget while unknown actuals, zero and source demand stay distinct',()=>{
  const state=dayPlanningB0(),job=state.planningAssignments[2],target={date:'2026-12-08',startTime:'07:00',endTime:'10:00'};
  for(const [hours,actualHours,remainingHours,retained,overrun] of [[6,2,8,2,4],[1,0.5,2.5,0.5,2],[6,5,3,5,2],[1,null,3,0,2],[1,0,3,0,2],[null,null,3,null,null],[6,2,4,2,0]]){
    const source={...job,hours,actualHours,remainingHours,staffPlan:{travelHours:1,setupHours:2,overtimeHours:3}};
    const result=M.splitRemaining(state,source,target);
    assert.deepEqual(result.completed.staffPlan,source.staffPlan);
    assert.deepEqual(result.newItem.staffPlan,{});
    assert.equal(result.completed.actualHours,actualHours);assert.equal(result.completed.hours,retained);
    assert.equal(result.overrunHours,overrun);assert.equal(result.newItem.hours,remainingHours);
    assert.equal(result.newItem.actualHours,null);assert.equal(result.newItem.sourceAssignmentId,undefined);
    assert.equal(result.completed.sourceHours,job.sourceHours);assert.equal(result.newItem.releaseStatus,'concept');
  }
  for(const remainingHours of [null,0,-1])assert.throws(()=>M.splitRemaining(state,{...job,remainingHours},target));
  assert.throws(()=>M.splitRemaining(state,{...job,remainingHours:3},{...target,date:'2026-12-05'}));
});
