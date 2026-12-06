import test from 'node:test';
import assert from 'node:assert/strict';
import {browserStoreHarness} from '../helpers/browser-store-vm.mjs';

const plain=value=>JSON.parse(JSON.stringify(value));
function fixture(){return {
  meta:{},user:{role:'admin',name:'Test'},
  settings:{tables:{departments:[{id:'D1',name:'Productie'},{id:'D2',name:'Engineering'}],calendar:[]}},
  projects:{order:['P1'],byId:{P1:{id:'P1',name:'Dagplanning',status:'Ingepland',deptHours:{D1:100,D2:0}}},deptHours:[{id:'B1',projectId:'P1',deptId:'D1',hours:100}]},
  ganttV2:{byProject:{P1:{rows:[
    {id:'PH',name:'Fase',type:'summary',level:0,department:'D1'},
    {id:'T1',name:'Taak één',type:'task',level:1,parent:'PH',department:'D1',hoursMode:'manual',manualHours:10.68,hours:10.68},
    {id:'T2',name:'Nultaak',type:'task',level:1,parent:'PH',department:'D2',hoursMode:'manual',manualHours:0,hours:0}
  ],sched:{T1:{start:'2026-11-30',end:'2026-12-02'},T2:{start:'2026-11-30',end:'2026-12-02'}}}}},
  gantt:{hoursByDay:{},sourcesByDay:{}},planningAssignments:[]
};}
const harness=(initial=fixture())=>browserStoreHarness(initial);

function source(CWS,state,taskId,date,options={}){
  return CWS.gantt.dailyEditSources(state,{projectId:'P1',start:date,end:date,...options}).find(row=>row.taskId===taskId&&row.type==='task');
}
function days(CWS,state,taskId){return Object.fromEntries(CWS.gantt.dailyFacts(state,{recalculate:true,includeZero:true}).filter(row=>row.taskId===taskId&&!row.assignmentId).map(row=>[row.date,row.hours]));}

test('one exact day changes 3.56 to 10; other days, task base and project budget survive JSON reload',async()=>{
  const {CWS,state,M}=await harness(),before=days(CWS,state,'T1'),budget=JSON.stringify(state.projects);
  CWS.gantt.applyDailyEdits(state,[{source:source(CWS,state,'T1','2026-11-30'),hours:'10'}]);
  CWS.recalculateCapacityFromGantt(state);
  assert.deepEqual(days(CWS,state,'T1'),{...before,'2026-11-30':10});
  assert.equal(state.ganttV2.byProject.P1.rows[1].manualHours,10.68);
  assert.equal(state.ganttV2.byProject.P1.rows[1].hours,10.68);
  assert.equal(JSON.stringify(state.projects),budget);
  assert.deepEqual(plain(CWS.gantt.taskHoursTotals(state,{projectId:'P1'})),{T1:17.12,T2:0,PH:17.12});
  const reloaded=CWS.normalizeState(plain(state));CWS.recalculateCapacityFromGantt(reloaded);
  assert.deepEqual(days(CWS,reloaded,'T1'),days(CWS,state,'T1'));
  assert.equal(CWS.gantt.taskHoursTotals(reloaded,{projectId:'P1'}).PH,17.12);
  assert.deepEqual(plain(CWS.gantt.dailyFacts(reloaded)),plain(M.sourceRows(reloaded,v=>CWS.departments.resolve(v,reloaded)||v)));
});

test('zero tasks, explicit zero and nonworking days are real editable sources without automatic weekend distribution',async()=>{
  const value=fixture();value.ganttV2.byProject.P1.sched.T1.end='2026-12-06';value.ganttV2.byProject.P1.rows[1].manualHours=17.8;
  const {CWS,state}=await harness(value);
  const weekend=source(CWS,state,'T1','2026-12-05');assert.equal(weekend.hours,0);assert.equal(weekend.outsideSchedule,false);
  CWS.gantt.applyDailyEdits(state,[{source:weekend,hours:5},{source:source(CWS,state,'T2','2026-12-01'),hours:4},{source:source(CWS,state,'T1','2026-11-30'),hours:0}]);
  CWS.recalculateCapacityFromGantt(state);
  assert.equal(state.gantt.hoursByDay['2026-12-05'].D1,5);
  assert.equal(source(CWS,state,'T1','2026-11-30').hours,0);
  assert.equal(source(CWS,state,'T2','2026-11-30').hours,0);
  assert.equal(source(CWS,state,'T2','2026-12-01').hours,4);
  assert.equal(CWS.validateState(state).valid,true,JSON.stringify(CWS.validateState(state).errors));
  const invalid=plain(state);invalid.gantt.hoursByDay['2026-12-05'].D1=6;
  assert.equal(CWS.validateState(invalid).valid,false,'automatic/unexplained weekend hours remain forbidden');
  assert.equal(CWS.recovery.buildLiveReadinessReport(state).ok,true);
});

test('automatic tasks preserve every other source and all budgets when one task day is corrected',async()=>{
  const value=fixture(),model=value.ganttV2.byProject.P1;
  for(const row of model.rows.slice(1)){row.department='D1';row.hoursMode='auto';row.hours=0;row.manualHours=0;}
  model.sched.T2.end='2026-12-01';
  const {CWS,state}=await harness(value),a=days(CWS,state,'T1'),b=days(CWS,state,'T2');
  assert.deepEqual(a,{'2026-11-30':20,'2026-12-01':20,'2026-12-02':20});
  CWS.gantt.applyDailyEdits(state,[{source:source(CWS,state,'T1','2026-12-01'),hours:10}]);
  assert.deepEqual(days(CWS,state,'T1'),{...a,'2026-12-01':10});assert.deepEqual(days(CWS,state,'T2'),b);
  assert.equal(state.projects.deptHours[0].hours,100);assert.equal(CWS.gantt.taskHoursTotals(state,{projectId:'P1'}).PH,90);
});

test('batch edits reject invalid, duplicate, stale and locked sources atomically',async()=>{
  const {CWS,state}=await harness(),a=source(CWS,state,'T1','2026-11-30'),b=source(CWS,state,'T2','2026-12-01'),before=JSON.stringify(state);
  for(const hours of ['',-1,'Infinity','1,2,3','3.1234567']){
    assert.throws(()=>CWS.gantt.applyDailyEdits(state,[{source:a,hours:10},{source:b,hours}]));assert.equal(JSON.stringify(state),before);
  }
  assert.throws(()=>CWS.gantt.applyDailyEdits(state,[{source:a,hours:10},{source:a,hours:11}]),/meer dan/);assert.equal(JSON.stringify(state),before);
  state.ganttV2.byProject.P1.rows[2].locked=true;const changed=JSON.stringify(state);
  assert.throws(()=>CWS.gantt.applyDailyEdits(state,[{source:a,hours:10},{source:b,hours:2}]),/ondertussen/);assert.equal(JSON.stringify(state),changed);
  const locked=source(CWS,state,'T2','2026-12-01');locked.locked=false;
  assert.throws(()=>CWS.gantt.applyDailyEdits(state,[{source:locked,hours:2}]),/vergrendelde/);assert.equal(JSON.stringify(state),changed);
  assert.throws(()=>CWS.gantt.dailyEditSources(state,{start:'2026-02-30',end:'2026-03-01'}),/geldige/);
});

test('outside-day allocation requires explicit extension and preserves all old days including other auto tasks',async()=>{
  const value=fixture(),model=value.ganttV2.byProject.P1;
  model.rows.slice(1).forEach(row=>{row.department='D1';row.hoursMode='auto';row.manualHours=0;row.hours=0;});
  const {CWS,state}=await harness(value),a=days(CWS,state,'T1'),b=days(CWS,state,'T2'),before=JSON.stringify(state);
  assert.equal(source(CWS,state,'T1','2026-12-06'),undefined);
  const item=source(CWS,state,'T1','2026-12-06',{includeUnscheduled:true});assert.equal(item.outsideSchedule,true);
  assert.deepEqual(plain(item.requiredExtension),{start:'2026-11-30',end:'2026-12-06'});
  assert.throws(()=>CWS.gantt.applyDailyEdits(state,[{source:item,hours:10}]),/Bevestig/);assert.equal(JSON.stringify(state),before);
  CWS.gantt.applyDailyEdits(state,[{source:item,hours:10,allowExtend:true}]);CWS.recalculateCapacityFromGantt(state);
  assert.deepEqual(days(CWS,state,'T1'),{...a,'2026-12-03':0,'2026-12-04':0,'2026-12-05':0,'2026-12-06':10});
  assert.deepEqual(days(CWS,state,'T2'),b);assert.equal(state.projects.deptHours[0].hours,100);
  assert.equal(state.ganttV2.byProject.P1.sched.T1.end,'2026-12-06');assert.equal(CWS.validateState(state).valid,true);
});

test('a task entirely on a closed day can receive explicit hours and extend without taking another automatic task budget',async()=>{
  const value=fixture(),model=value.ganttV2.byProject.P1;
  model.rows.slice(1).forEach(row=>{row.department='D1';row.hoursMode='auto';row.manualHours=0;row.hours=0;});
  model.sched.T2={start:'2026-12-05',end:'2026-12-06',workdays:0};
  const {CWS,state}=await harness(value),other=days(CWS,state,'T1');
  CWS.gantt.applyDailyEdits(state,[{source:source(CWS,state,'T2','2026-12-05'),hours:6}]);
  CWS.gantt.applyDailyEdits(state,[{source:source(CWS,state,'T2','2026-12-07',{includeUnscheduled:true}),hours:4,allowExtend:true}]);
  assert.deepEqual(days(CWS,state,'T1'),other);assert.equal(CWS.gantt.taskHoursTotals(state,{projectId:'P1'}).T2,10);
  assert.equal(state.ganttV2.byProject.P1.rows[2].dailyHoursBaseWeight,0);
  CWS.recalculateCapacityFromGantt(state);assert.equal(CWS.validateState(state).valid,true);
});

test('moved assignments replace exactly once, keep true zero and expose attribution instead of editing the original source',async()=>{
  const value=fixture();value.planningAssignments=[{id:'A1',projectId:'P1',ganttTaskId:'T1',departmentId:'D1',date:'2026-12-04',hours:3.56,sourceAssignmentId:'ganttv2_P1_T1_2026-11-30',sourceDate:'2026-11-30',sourceDepartmentId:'D1',sourceProjectId:'P1',sourceTaskId:'T1',sourceHours:3.56,hoursSource:'gantt-override'}];
  const {CWS,state,M}=await harness(value),original=source(CWS,state,'T1','2026-11-30');
  assert.equal(original.locked,true);assert.equal(original.replacementAssignmentId,'A1');assert.equal(original.hours,0);
  assert.throws(()=>CWS.gantt.applyDailyEdits(state,[{source:original,hours:10}]),/verplaatst/);
  const moved=CWS.gantt.dailyEditSources(state,{start:'2026-12-04',end:'2026-12-04'}).find(row=>row.assignmentId==='A1');
  CWS.gantt.applyDailyEdits(state,[{source:moved,hours:0}]);CWS.recalculateCapacityFromGantt(state);
  assert.equal(CWS.gantt.taskHoursTotals(state,{projectId:'P1'}).T1,7.12);
  assert.equal(CWS.gantt.dailyFacts(state).some(row=>row.date==='2026-11-30'),false);
  assert.equal(CWS.gantt.dailyEditSources(state,{start:'2026-12-04',end:'2026-12-04'}).find(row=>row.assignmentId==='A1').hours,0);
  assert.deepEqual(plain(CWS.gantt.dailyFacts(state)),plain(M.sourceRows(state,v=>CWS.departments.resolve(v,state)||v)));
});

test('cancelled source work stays cancelled across capacity, task totals, day edits and JSON reload',async()=>{
  const value=fixture();
  value.planningAssignments=[{id:'A1',projectId:'P1',ganttTaskId:'T1',departmentId:'D1',date:'2026-12-04',hours:3.56,status:'geannuleerd',sourceAssignmentId:'gantt_2026-11-30_D1_P1_T1',sourceDate:'2026-11-30',sourceDepartmentId:'D1',sourceProjectId:'P1',sourceTaskId:'T1',sourceHours:3.56,hoursSource:'gantt-override'}];
  const {CWS,state,M}=await harness(value);
  for(const current of [state,CWS.normalizeState(plain(state))]){
    CWS.recalculateCapacityFromGantt(current);
    assert.equal(CWS.gantt.dailyFacts(current).some(row=>row.date==='2026-11-30'||row.assignmentId==='A1'),false);
    assert.equal(CWS.gantt.taskHoursTotals(current,{projectId:'P1'}).T1,7.12);
    assert.equal(current.ganttV2.byProject.P1.rows[1].hours,10.68,'cancelling execution does not overwrite the project task');
    assert.equal(current.projects.deptHours[0].hours,100,'the contract budget is preserved');
    const original=source(CWS,current,'T1','2026-11-30');
    assert.equal(original.locked,true);
    assert.equal(original.hours,0);
    assert.equal(original.replacementAssignmentId,'A1');
    assert.throws(()=>CWS.gantt.applyDailyEdits(current,[{source:original,hours:10}]));
    assert.deepEqual(plain(CWS.gantt.dailyFacts(current)),plain(M.sourceRows(current,v=>CWS.departments.resolve(v,current)||v)));
  }
  state.planningAssignments[0].status='gepland';
  assert.equal(CWS.gantt.taskHoursTotals(state,{projectId:'P1'}).T1,10.68);
  assert.equal(CWS.gantt.dailyFacts(state).find(row=>row.assignmentId==='A1').hours,3.56);
});

test('task moves shift corrections and source identities, while resizing cannot silently drop hours and total edits deliberately reset corrections',async()=>{
  const value=fixture();value.ganttV2.byProject.P1.rows[1].dailyHoursOverrides={'2026-12-01':10};
  value.planningAssignments=[{id:'A1',projectId:'P1',ganttTaskId:'T1',departmentId:'D1',date:'2026-12-04',hours:3.56,sourceAssignmentId:'gantt_2026-11-30_D1_P1_T1',sourceDate:'2026-11-30',sourceDepartmentId:'D1',sourceProjectId:'P1',sourceTaskId:'T1',sourceHours:3.56,hoursSource:'gantt-override'}];
  const {CWS}=await harness(value),model=CWS.gantt.getProjectGantt('P1');
  model.sched.T1={start:'2026-12-07',end:'2026-12-09',workdays:3,explicitRange:true};
  const moved=CWS.gantt.saveProjectGantt('P1',model,{action:'gantt_task_moved',rowId:'T1',start:'2026-12-07',end:'2026-12-09',workdays:3});
  assert.equal(moved.ok,true,JSON.stringify(moved.errors));
  const current=CWS.getState();assert.deepEqual(plain(current.ganttV2.byProject.P1.rows[1].dailyHoursOverrides),{'2026-12-08':10});
  assert.equal(current.planningAssignments[0].sourceDate,'2026-12-07');assert.equal(current.planningAssignments[0].date,'2026-12-04');
  assert.equal(CWS.gantt.taskHoursTotals(current,{projectId:'P1'}).T1,17.12);
  const shortened=CWS.gantt.getProjectGantt('P1');shortened.sched.T1.end='2026-12-07';shortened.sched.T1.workdays=1;
  const before=JSON.stringify(CWS.getState()),rejected=CWS.gantt.saveProjectGantt('P1',shortened,{action:'gantt_task_resized'});
  assert.equal(rejected.ok,false);assert.match(rejected.errors[0],/daguren.*buiten/);assert.equal(JSON.stringify(CWS.getState()),before);
  const total=CWS.gantt.getProjectGantt('P1');total.rows[1].manualHours=30;total.rows[1].hours=30;
  assert.equal(CWS.gantt.saveProjectGantt('P1',total).ok,true);
  assert.equal(CWS.getState().ganttV2.byProject.P1.rows[1].dailyHoursOverrides,undefined);
  assert.deepEqual(days(CWS,CWS.getState(),'T1'),{'2026-12-07':0,'2026-12-08':10,'2026-12-09':10});
});

test('active aliases and neutral deleted departments filter sources without exposing removed names',async()=>{
  const value=fixture();value.settings.deletedDepartments=[{id:'OLD',name:'Vervallen'}];value.ganttV2.byProject.P1.rows[2].department='OLD';
  const {CWS,state}=await harness(value);
  assert.equal(CWS.gantt.dailyEditSources(state,{dept:'Productie',start:'2026-11-30',end:'2026-11-30'}).length,1);
  const neutral=CWS.gantt.dailyEditSources(state,{dept:'__cws_capacity_unassigned__',start:'2026-11-30',end:'2026-11-30'});
  assert.equal(neutral.length,1);assert.equal(neutral[0].dept,'__cws_capacity_unassigned__');assert.equal(state.ganttV2.byProject.P1.rows[2].department,'OLD');
});

test('historical unlinked totals and repeated resource references keep the capacity source contract',async()=>{
  const {CWS,state,M}=await harness();
  const first=state.gantt.sourcesByDay['2026-11-30'].D1[0];state.gantt.sourcesByDay['2026-11-30'].D1.push({...first,resourceId:'OTHER'});
  state.gantt.hoursByDay['2026-12-10']={D1:7};
  assert.deepEqual(plain(CWS.gantt.dailyFacts(state)),plain(M.sourceRows(state,v=>CWS.departments.resolve(v,state)||v)));
  assert.equal(CWS.gantt.dailyFacts(state).filter(row=>row.unlinked).reduce((sum,row)=>sum+row.hours,0),7);
});

test('saved revisions compute their own daily corrections, budget and assignments, independently of live values',async()=>{
  const {CWS,state}=await harness();state.ganttV2.byProject.P1.rows[1].dailyHoursOverrides={'2026-11-30':10};
  const model=plain(state.ganttV2.byProject.P1),snapshot={project:plain(state.projects.byId.P1),projectDeptHours:plain(state.projects.deptHours),calendar:{},planningAssignments:[]};
  state.ganttV2.byProject.P1.rows[1].dailyHoursOverrides['2026-11-30']=30;
  assert.equal(CWS.gantt.taskHoursTotals(state,{projectId:'P1',model,snapshot}).T1,17.12);
  assert.equal(CWS.gantt.taskHoursTotals(state,{projectId:'P1'}).T1,37.12);
});
