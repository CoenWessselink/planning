import test from 'node:test';
import assert from 'node:assert/strict';
import '../../../js/core/dayplanning_model.js';
const M=globalThis.CWS_DayPlanningModel;
test('spring and autumn clock changes keep explicitly local-clock planning effort separate from elapsed and actual hours',()=>{
 const st={settings:{tables:{departments:[]},calendar:{workweek:{0:true,1:true,2:true,3:true,4:true,5:true,6:true}}},resources:{order:['E'],byId:{E:{id:'E',name:'Night crew',type:'employee',active:true,workIntervals:[{start:'00:00',end:'06:00'}],calendar:{workweek:{0:true,1:true,2:true,3:true,4:true,5:true,6:true}}}}},planningAssignments:[]};
 for(const row of [{date:'2026-03-29',from:'2026-03-29T00:30:00+01:00',to:'2026-03-29T04:30:00+02:00',elapsed:3},{date:'2026-10-25',from:'2026-10-25T00:30:00+02:00',to:'2026-10-25T04:30:00+01:00',elapsed:5}]){
  const item=M.normalize({id:'shift',projectId:'P',date:row.date,startTime:'00:30',endTime:'04:30',employeeIds:['E'],requiredPeople:1,hours:4,actualHours:row.elapsed,bookingMode:'timed'});
  const local=new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/Amsterdam',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});assert.equal(local.format(new Date(row.from)),'00:30');assert.equal(local.format(new Date(row.to)),'04:30');assert.equal((Date.parse(row.to)-Date.parse(row.from))/3600000,row.elapsed);assert.equal(M.productiveHours(st,item,'E'),4);assert.equal(M.assignedHours(st,item),4);assert.equal(item.hours,4);assert.equal(item.actualHours,row.elapsed);assert.equal(M.normalize(JSON.parse(JSON.stringify(item))).date,row.date);assert.equal(M.addDays(row.date,1),row.date==='2026-03-29'?'2026-03-30':'2026-10-26');
  // Explicit untimed effort is a recorded amount, independent of DST elapsed
  // duration. An unscheduled unknown amount must remain unknown in metrics.
  for(const bookingMode of ['daily-hours','total-hours']){
   const explicit=M.normalize({id:bookingMode,projectId:'P',date:row.date,employeeIds:['E'],requiredPeople:1,hours:2.75,actualHours:row.elapsed,bookingMode});
   assert.equal(M.productiveHours(st,explicit,'E'),2.75);
   assert.equal(M.assignedHours(st,explicit),2.75);
   assert.equal(M.effortKnown(st,explicit),true);
   assert.equal(M.normalize(JSON.parse(JSON.stringify(explicit))).hours,2.75);
   assert.equal(explicit.actualHours,row.elapsed);
  }
  const unknown=M.normalize({id:'unknown',projectId:'P',date:row.date,employeeIds:['E'],hours:null});
  assert.equal(unknown.hours,null);
  assert.equal(M.effortKnown(st,unknown),false);
  assert.equal(M.metrics(st,[unknown],row.date).assignedHours,null);
 }
});
