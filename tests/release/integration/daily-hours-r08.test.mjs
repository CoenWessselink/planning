import test from 'node:test';
import assert from 'node:assert/strict';
import {DEFAULT_STATE_JSON} from '../../../functions/api/_shared.js';
import {onRequestGet as getIdentity} from '../../../functions/api/identity.js';
import {onRequestGet as getState,onRequestPut as putState} from '../../../functions/api/state.js';
import {onRequestPost as saveGantt} from '../../../functions/api/gantt-save.js';
import {onRequestPut as putUser} from '../../../functions/api/users.js';
import {createMigratedDb} from '../helpers/d1-sqlite.mjs';
import {makeContext,makeRequest,jsonBody} from '../helpers/context.mjs';
import {browserStoreHarness} from '../helpers/browser-store-vm.mjs';

const copy=value=>JSON.parse(JSON.stringify(value));
function fixture(){
  const state=JSON.parse(DEFAULT_STATE_JSON);
  state.settings.tables.departments=[{id:'D1',name:'Productie',active:true}];
  state.projects={order:['P1'],byId:{P1:{id:'P1',nr:'R08',name:'Daguren',status:'Ingepland',deptHours:{D1:15}}},deptHours:[{id:'B1',projectId:'P1',deptId:'D1',hours:15}]};
  state.ganttV2.byProject={P1:{rows:[{id:'PH',name:'Fase',type:'summary',level:0,department:'D1'},{id:'T1',name:'Taak',type:'task',level:1,parent:'PH',department:'D1',hoursMode:'manual',manualHours:10.68,hours:10.68}],sched:{T1:{start:'2026-11-30',end:'2026-12-02',explicitRange:true}}}};
  state.planningAssignments=[{id:'A1',title:'Eigen planning',projectId:'P1',departmentId:'D1',date:'2026-12-03',hours:0,hoursSource:'manual-assignment',employeeIds:[]}];
  return state;
}
const read=db=>getState(makeContext(db,makeRequest('http://127.0.0.1/api/state?payload=raw-state'))).then(jsonBody);
const put=(db,state,baseVersion,email)=>putState(makeContext(db,makeRequest('http://127.0.0.1/api/state',{method:'PUT',email,body:{state,baseVersion}})));
async function setup(t){
  const db=createMigratedDb();t.after(()=>db.close());await getIdentity(makeContext(db,makeRequest('http://127.0.0.1/api/identity')));
  const {CWS,state}=await browserStoreHarness(fixture());assert.equal((await put(db,state,1)).status,200);
  return {db,CWS,state:await read(db)};
}

test('canonical day correction persists through state CAS, direct Gantt save and sanitized revision JSON',async t=>{
  const {db,CWS,state}=await setup(t),budget=copy(state.projects);
  const day=CWS.gantt.dailyEditSources(state,{projectId:'P1',start:'2026-11-30',end:'2026-11-30'}).find(row=>row.taskId==='T1');
  CWS.gantt.applyDailyEdits(state,[{source:day,hours:10}]);CWS.recalculateCapacityFromGantt(state);
  const saved=await put(db,state,2);assert.equal(saved.status,200,await saved.clone().text());
  const stored=await read(db),row=stored.ganttV2.byProject.P1.rows[1];
  assert.deepEqual(row.dailyHoursOverrides,{'2026-11-30':10});assert.equal(row.manualHours,10.68);assert.equal(row.hours,10.68);assert.deepEqual(stored.projects,budget);
  const reload=await browserStoreHarness(stored);assert.equal(reload.CWS.gantt.taskHoursTotals(reload.state,{projectId:'P1'}).PH,17.12);
  assert.deepEqual(copy(reload.CWS.gantt.dailyEditSources(reload.state,{projectId:'P1',start:'2026-11-30',end:'2026-12-02'}).filter(item=>item.type==='task').map(item=>item.hours)),[10,3.56,3.56]);
  const model=copy(stored.ganttV2.byProject.P1);
  model.revisions=[{id:'R1',revNo:'R01',snapshot:{rows:copy(model.rows),sched:copy(model.sched),project:copy(stored.projects.byId.P1),projectDeptHours:copy(stored.projects.deptHours),planningAssignments:copy(stored.planningAssignments),calendar:copy(stored.settings.calendar||{}),capacity:copy(stored.gantt)}}];
  const direct=await saveGantt(makeContext(db,makeRequest('http://127.0.0.1/api/gantt-save',{method:'POST',body:{projectId:'P1',model,baseVersion:3,gantt:stored.gantt}})));
  assert.equal(direct.status,200,await direct.clone().text());
  const durable=await read(db),snapshot=durable.ganttV2.byProject.P1.revisions[0].snapshot;
  assert.equal(snapshot.capacity,undefined,'derived capacity stays excluded from revision storage');assert.deepEqual(snapshot.rows[1].dailyHoursOverrides,{'2026-11-30':10});
  assert.deepEqual(snapshot.projectDeptHours,budget.deptHours);assert.deepEqual(snapshot.planningAssignments,stored.planningAssignments);
  assert.equal(CWS.gantt.taskHoursTotals(durable,{projectId:'P1',model:{rows:snapshot.rows,sched:snapshot.sched},snapshot}).PH,17.12);
  const stale=await put(db,state,2);assert.equal(stale.status,409);assert.equal((await jsonBody(stale)).code,'STATE_VERSION_CONFLICT');
  assert.deepEqual((await read(db)).ganttV2,durable.ganttV2);
});

test('explicit outside-day extension persists its range, frozen base weight and unchanged previous days',async t=>{
  const {db,CWS,state}=await setup(t),task=state.ganttV2.byProject.P1.rows[1];task.hoursMode='auto';task.manualHours=0;task.hours=0;CWS.recalculateCapacityFromGantt(state);
  const source=CWS.gantt.dailyEditSources(state,{projectId:'P1',start:'2026-12-06',end:'2026-12-06',includeUnscheduled:true}).find(row=>row.taskId==='T1');
  CWS.gantt.applyDailyEdits(state,[{source,hours:10,allowExtend:true}]);CWS.recalculateCapacityFromGantt(state);
  const saved=await put(db,state,2);assert.equal(saved.status,200,await saved.clone().text());
  const stored=await read(db),reloaded=await browserStoreHarness(stored),model=stored.ganttV2.byProject.P1;
  assert.equal(model.sched.T1.end,'2026-12-06');assert.equal(model.rows[1].dailyHoursBaseWeight,3);assert.equal(stored.projects.deptHours[0].hours,15);
  assert.deepEqual(copy(reloaded.CWS.gantt.dailyEditSources(reloaded.state,{projectId:'P1',start:'2026-11-30',end:'2026-12-06'}).filter(row=>row.type==='task').map(row=>row.hours)),[5,5,5,0,0,0,10]);
  assert.equal(reloaded.CWS.gantt.taskHoursTotals(reloaded.state,{projectId:'P1'}).PH,25);
});

test('department planner retains manual-day rights but cannot write canonical Gantt overrides',async t=>{
  const {db,CWS,state}=await setup(t),email='daily-dept@example.test';
  assert.equal((await putUser(makeContext(db,makeRequest('http://127.0.0.1/api/users',{method:'PUT',body:{email,role:'afdelingsplanner',departmentIds:['D1']}})))).status,200);
  const taskDraft=copy(state),source=CWS.gantt.dailyEditSources(taskDraft,{projectId:'P1',start:'2026-11-30',end:'2026-11-30'}).find(row=>row.type==='task');
  CWS.gantt.applyDailyEdits(taskDraft,[{source,hours:10}]);assert.equal((await put(db,taskDraft,2,email)).status,403);assert.deepEqual((await read(db)).ganttV2,state.ganttV2);
  const assignmentDraft=copy(state),assignment=CWS.gantt.dailyEditSources(assignmentDraft,{projectId:'P1',start:'2026-12-03',end:'2026-12-03'}).find(row=>row.assignmentId==='A1');
  CWS.gantt.applyDailyEdits(assignmentDraft,[{source:assignment,hours:4}]);const allowed=await put(db,assignmentDraft,2,email);assert.equal(allowed.status,200,await allowed.clone().text());
  const after=await read(db);assert.equal(after.planningAssignments[0].hours,4);assert.deepEqual(after.ganttV2,state.ganttV2);assert.deepEqual(after.projects,state.projects);
});
