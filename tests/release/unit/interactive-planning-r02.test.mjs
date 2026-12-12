import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

let live;
const context=vm.createContext({window:{CWS:{getState:()=>live,storageStatus:{mode:'api',unsynced:false},getCurrentUser:()=>live.user,hasPermission:()=>true,departments:{list:()=>[{id:'Steel',name:'Steel'}]}}},document:{addEventListener(){}},console,Date,Map,Set,Math,URL});
vm.runInContext(fs.readFileSync(new URL('../../../js/core/interactive_planning.js',import.meta.url),'utf8'),context);
const CP=context.window.CWS_InteractivePlanning;
const plain=x=>JSON.parse(JSON.stringify(x));
function fixture(){return live={user:{email:'a@example.test'},ui:{week:{year:2026,week:49}},projects:{order:['P1','P2'],byId:{P1:{name:'First',status:'Ingepland'},P2:{name:'Second',status:'Gereed'}}},resources:{order:['R1','R2'],byId:{R1:{id:'R1',name:'A',email:'a@example.test',dept:'Steel',daily:8,di:0},R2:{id:'R2',name:'B',email:'b@example.test',dept:'Steel',daily:4}}},gantt:{sourcesByDay:{}},ganttV2:{byProject:{}},planningAssignments:[]};}
function assignment(id,extra={}){return {id,projectId:'P1',ganttTaskId:'T1',title:id,date:'2026-12-01',departmentId:'Steel',startTime:'08:00',endTime:'10:00',hours:2,employeeIds:['R1'],equipmentIds:[],toolIds:[],source:'manual',...extra};}

test('chosen day advances one calendar day, week seven days, month clamps valid day',()=>{
  assert.equal(CP.shiftPlanningDate('2026-12-01','dag',1),'2026-12-02');
  assert.equal(CP.shiftPlanningDate('2026-12-01','dag',-1),'2026-11-30');
  assert.equal(CP.shiftPlanningDate('2026-12-29','week',1),'2027-01-05');
  assert.equal(CP.shiftPlanningDate('2026-01-31','maand',1),'2026-02-28');
  assert.equal(CP.shiftPlanningDate('2028-01-31','maand',1),'2028-02-29');
  assert.equal(CP.shiftPlanningDate('invalid','week',1),'');
});
test('ISO weeks remain correct around Sunday and year boundaries',()=>{
  assert.equal(CP.isoWeekStart(2017,1).toISOString().slice(0,10),'2017-01-02');
  assert.equal(CP.isoWeekStart(2027,1).toISOString().slice(0,10),'2027-01-04');
  assert.deepEqual(plain(CP.isoWeekMeta('2027-01-01')),{year:2026,week:53});
  assert.deepEqual(plain(CP.isoWeekMeta('2026-12-28')),{year:2026,week:53});
});
test('identity never falls back to first employee, and includes every own record',()=>{
  const st=fixture();
  st.planningAssignments=Array.from({length:85},(_,i)=>assignment('a'+i));
  st.planningAssignments.push(assignment('other',{employeeIds:['R2']}));
  assert.equal(CP.ownAssignments(st,{email:'unknown@example.test'}).length,0);
  assert.equal(CP.ownAssignments(st,{}).length,0);
  assert.equal(CP.ownAssignments(st,{email:' A@EXAMPLE.TEST '}).length,85);
  assert.equal(CP.ownAssignments(st,{resourceId:'R2'}).length,1);
  assert.equal(CP.ownAssignments(st,{email:'a@example.test',resourceId:'R2'}).length,85);
  assert.equal(CP.ownAssignments(st,{email:'unknown@example.test',resourceId:'R1'}).length,0);
  st.resources.byId.R1.active=false;
  assert.equal(CP.ownAssignments(st,{email:'a@example.test'}).length,0);
  assert.equal(CP.ownAssignments(st,{resourceId:'R1'}).length,0);
});
test('all-data aggregates exactly one scenario and preserves project filters',()=>{
  const st=fixture();st.allocations={byWeek:{'2026-W49':[{projectId:'P1',hours:2}],'2026-W50':[{projectId:'P2',hours:3}],'2026-W49@A':[{projectId:'P1',hours:5}],'2026-W50@A':[{projectId:'P2',hours:7}],'2026-W49@B':[{projectId:'P1',hours:11}]}};
  const total=options=>CP.scenarioAllocations(st,options).reduce((s,a)=>s+a.hours,0);
  assert.equal(total({scope:'all'}),5);
  assert.equal(total({scope:'all',scenario:'A'}),12);
  assert.equal(total({scope:'all',scenario:'B'}),11);
  assert.equal(total({scope:'week',weekKey:'2026-W49',scenario:'A'}),5);
  assert.equal(total({scope:'all',scenario:'A',projectIds:['P2']}),7);
});
test('transport partial overlaps are detected, touching times and blank assignments are not',()=>{
  const t={id:'a',date:'2026-12-01',start:'08:00',end:'10:00',vehicleId:'V1',driverId:'D1'};
  assert.equal(CP.transportConflict(t,[{...t,id:'b',start:'09:30',end:'11:00'}]),true);
  assert.equal(CP.transportConflict(t,[{...t,id:'b',start:'10:00',end:'11:00'}]),false);
  assert.equal(CP.transportConflict({...t,vehicleId:'',driverId:''},[{...t,id:'b',vehicleId:'',driverId:''}]),false);
  assert.equal(CP.transportConflict(t,[{...t,id:'b',date:'2026-12-02'}]),false);
  assert.equal(CP.transportConflict(t,[{...t,id:'b',vehicleId:'V2',driverId:'D2'}]),false);
});
test('conflict check detects real interval overlaps for employees, tools and equipment',()=>{
  const st=fixture();st.planningAssignments=[assignment('a',{equipmentIds:['E'],toolIds:['T']}),assignment('b',{startTime:'09:00',endTime:'11:00',equipmentIds:['E'],toolIds:['T']})];
  const types=CP.conflicts(st).map(c=>c.type);
  ['DOUBLE_BOOKED_EMPLOYEE','DOUBLE_BOOKED_EQUIPMENT','DOUBLE_BOOKED_TOOL'].forEach(t=>assert.ok(types.includes(t)));
  st.planningAssignments[1].startTime='10:00';
  assert.ok(!CP.conflicts(st).some(c=>c.type.startsWith('DOUBLE_BOOKED_')));
});
test('manual move updates same assignment, preserves linked equipment, tool and metadata',()=>{
  const st=fixture();st.planningAssignments=[assignment('a',{equipmentIds:['E'],toolIds:['T'],notes:'Keep',hoursSource:'manual-assignment'})];
  const result=CP.movePlanningAssignment(st,'a',{date:'2026-12-03',departmentId:'Steel',resourceId:'R2',startTime:'09:00'});
  assert.equal(result.ok,true);assert.equal(st.planningAssignments.length,1);
  assert.equal(st.planningAssignments[0].id,'a');assert.equal(st.planningAssignments[0].endTime,'11:00');
  assert.deepEqual(plain(st.planningAssignments[0].equipmentIds),['E']);
  assert.deepEqual(plain(st.planningAssignments[0].toolIds),['T']);assert.equal(st.planningAssignments[0].notes,'Keep');
});
test('Gantt override replaces exactly one source occurrence and keeps original source across repeat move',()=>{
  const st=fixture();st.gantt.sourcesByDay={'2026-12-01':{Steel:[{projectId:'P1',taskId:'T1',taskName:'Beam',hours:8}]},'2026-12-02':{Steel:[{projectId:'P1',taskId:'T1',taskName:'Beam',hours:8}]}};
  const source=CP.assignmentsFromGantt(st)[0];
  assert.deepEqual(plain(source.employeeIds),[]);assert.equal(source.startTime,'');
  let result=CP.movePlanningAssignment(st,source.id,{date:'2026-12-04',departmentId:'Steel',resourceId:'R1',startTime:'08:00'});
  assert.equal(result.ok,true);
  assert.equal(result.assignment.hoursSource,'gantt-override');assert.equal(result.assignment.sourceDate,'2026-12-01');
  assert.equal(CP.assignmentsFromGantt(st).length,2);assert.equal(CP.assignmentsFromGantt(st).reduce((n,a)=>n+a.hours,0),16);
  assert.ok(!CP.assignmentsFromGantt(st).some(a=>a.date==='2026-12-01'));
  const movedId=result.assignment.id;
  result=CP.movePlanningAssignment(st,movedId,{date:'2026-12-07',departmentId:'Steel',resourceId:'R2'});
  assert.equal(result.assignment.id,movedId);assert.equal(result.assignment.sourceAssignmentId,source.id);assert.equal(result.assignment.sourceDate,'2026-12-01');assert.equal(st.planningAssignments.length,1);
});
test('invalid dates and crossing a day for a single employee do not mutate',()=>{
  const st=fixture();st.planningAssignments=[assignment('a')];const before=JSON.stringify(st);
  assert.equal(CP.movePlanningAssignment(st,'a',{date:'2026-02-30',departmentId:'Steel',resourceId:'R1'}).ok,false);
  assert.equal(JSON.stringify(st),before);
  assert.equal(CP.movePlanningAssignment(st,'a',{date:'2026-12-01',departmentId:'Steel',resourceId:'R1',startTime:'23:00'}).ok,false);
  assert.equal(JSON.stringify(st),before);
});
test('zero availability is zero and settings employees retain daily differences',()=>{
  const st=fixture();assert.equal(CP.availableByDeptDay(st,'Steel','2026-12-01'),4);
  st.resources={order:[],byId:{}};st.settings={tables:{employees:[{id:'X',name:'X',dept:'Steel',daily:8,di:0}]}};
  assert.equal(CP.availableByDeptDay(st,'Steel','2026-12-01'),0);
});
test('long Gantt task has no silent forty-day cutoff or fabricated employees/times',()=>{
  const st=fixture();st.ganttV2.byProject.P1={rows:[{id:'T1',name:'Long',department:'Steel',hours:80}],sched:{T1:{start:'2026-01-01',end:'2026-03-31'}}};
  const rows=CP.assignmentsFromGantt(st);
  assert.equal(rows.length,64);assert.ok(Math.abs(rows.reduce((sum,a)=>sum+a.hours,0)-80)<0.001);assert.ok(rows.some(a=>a.date==='2026-03-31'));
  assert.ok(rows.every(a=>a.employeeIds.length===0 && a.startTime===''));
  const queue=CP.workQueue(st);assert.equal(queue.length,1);assert.equal(queue[0].reason,'Geen resource');assert.equal(queue[0].ganttTaskId,'T1');
  st.ganttV2.byProject.P1.rows[0].resource='R1';
  assert.equal(CP.workQueue(st).length,0);
});
