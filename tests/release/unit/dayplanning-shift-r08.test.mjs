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

for(const date of ['2026-12-07','2026-12-31','2028-02-28','2027-03-27','2027-10-30']){
  test('A20 ending exactly at midnight and extending again keeps one budget, '+date,()=>{
    const state=dayPlanningB0();
    const job=night(date,{hours:6,remainingHours:7.25,endTime:'04:00',employeeIds:['JAN'],requiredPeople:1,
      resourceBookings:[{resourceId:'LB1',quantity:1},{resourceId:'GAS',quantity:4}],
      staffPlan:{jobRole:'Lasser',travelHours:0.25,setupHours:1,overtimeHours:3}});
    const input=M.splitNightShift(state,job),[first,second]=input;
    state.planningAssignments=input;
    const original=structuredClone(state);
    const short=M.changeNightShift(state,second.id,{endTime:'00:00'});
    assert.deepEqual(state,original);
    assert.deepEqual(short.map(row=>[row.id,row.date,row.startTime,row.endTime,row.nightShift.endTime,row.hours,row.remainingHours]),
      [[first.id,date,'22:00','24:00','00:00',6,7.25]]);
    assert.equal(short[0].nightShift.endDate,M.addDays(date,1));
    assert.deepEqual(short[0].staffPlan,job.staffPlan);
    assert.equal(M.nightProblem(input,short),'');
    state.planningAssignments=short;
    const long=M.changeNightShift(state,first.id,{endTime:'04:00'});
    assert.equal(M.nightProblem(short,long),'');
    assert.deepEqual(long,input);
    assert.deepEqual(long[1].resourceBookings,[{resourceId:'LB1',quantity:1}]);
  });
}

test('A20 midnight cannot remove a protected segment or claim an unrelated row and does not invent unknown hours',()=>{
  const state=dayPlanningB0(),input=M.splitNightShift(state,night('2026-12-07',{hours:null,remainingHours:null}));
  state.planningAssignments=input;
  const short=M.changeNightShift(state,'night',{endTime:'00:00'});
  assert.equal(short[0].hours,null);
  assert.equal(short[0].remainingHours,null);
  for(const part of input)for(const patch of [{actualHours:2},{locked:true},{status:'gereed'},{status:'bezig'}]){
    state.planningAssignments=input.map(row=>row===part?{...row,...patch}:row);
    assert.throws(()=>M.changeNightShift(state,'night',{endTime:'00:00'}));
    assert.ok(M.nightProblem(state.planningAssignments,short));
  }
  state.planningAssignments=short;
  const reopened=M.changeNightShift(state,'night',{endTime:'00:30'});
  assert.deepEqual(reopened.map(row=>[row.hours,row.remainingHours]),[[null,null],[null,null]]);
  const unrelated={...input[1],nightShift:undefined};
  state.planningAssignments=[...short,unrelated];
  assert.throws(()=>M.changeNightShift(state,'night',{endTime:'04:00'}),/boeking na middernacht/);
  assert.ok(M.nightProblem(state.planningAssignments,reopened));
  state.planningAssignments=input;
  assert.throws(()=>M.changeNightShift(state,'night',{endTime:'00:00',endDate:'2026-12-09'}));
  assert.ok(M.nightProblem(input,[{...short[0],hours:0}]));
});

test('H08 booking break and roster lunch overlap once, move together, reserve machines and retain demand',()=>{
  const state=dayPlanningB0(),job=state.planningAssignments.find(row=>row.id==='N02');
  Object.assign(job,{endTime:'13:00',bookingMode:'fixed-times',breakOffsetMinutes:165,breakDurationMinutes:30});
  const metrics=M.metrics(state,[job]);
  assert.equal(metrics.requiredHours,6);assert.equal(metrics.assignedHours,3.25);assert.equal(metrics.machineHours,4);
  assert.equal(M.resourceOpenings(state,M.resources(state).find(r=>r.id==='JAN'),job.date,[job]).free,4.75);
  const moved=M.shift(job,{minutes:-30});
  assert.deepEqual(M.bookingBreak(moved),{start:675,end:705});
  assert.equal(M.assignedHours(state,moved),3);
  assert.equal(M.validate(state,[job]).ok,true);
  const repeated=M.createSeries(state,[job.id],{operationId:'12345678-1234-1234-1234-123456789012',count:1}).items[0];
  assert.deepEqual(M.bookingBreak(repeated),M.bookingBreak(job));
  const [kept,other]=M.splitWork(state,job,{id:'split',hours:2});
  assert.deepEqual(M.bookingBreak(kept),M.bookingBreak(job));assert.equal(M.bookingBreak(other),null);
  assert.equal(kept.hours+other.hours,job.hours);
  const pending=M.splitRemaining(state,{...job,remainingHours:1},{date:'2026-12-08',startTime:'08:00',endTime:'09:00'});
  assert.equal(M.bookingBreak(pending.newItem),null);
  assert.deepEqual(M.bookingBreak(pending.completed),M.bookingBreak(job));
});

test('H08 midnight splits a single break over both dates without copying it to the next day',()=>{
  const state=dayPlanningB0(),item=night('2026-12-07',{employeeIds:['JAN'],requiredPeople:1,
    breakOffsetMinutes:105,breakDurationMinutes:30,endTime:'04:00',hours:5.5});
  const rows=M.splitNightShift(state,item);
  assert.deepEqual(rows.map(row=>[row.breakOffsetMinutes,row.breakDurationMinutes,row.hours]),[[105,15,1.75],[0,15,3.75]]);
  assert.equal(M.metrics(state,rows).assignedHours,5.5);
  state.planningAssignments=rows;
  state.planningAssignments=M.changeNightShift(state,'night_nacht',{endTime:'00:00'});
  const more=M.changeNightShift(state,'night',{endTime:'05:00'});
  assert.equal(more[1].breakDurationMinutes,0);
  assert.equal(M.metrics(state,more).assignedHours,6.75);
  assert.throws(()=>M.splitNightShift({...state,planningAssignments:[]},{...item,breakDurationMinutes:600}),/pauze/);
});
