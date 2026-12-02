import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {browserStoreHarness} from '../helpers/browser-store-vm.mjs';
const context=vm.createContext({window:{},console,Date,Map,Set,Math,structuredClone});
vm.runInContext(fs.readFileSync(new URL('../../../js/core/capacity-r02-model.js',import.meta.url),'utf8'),context);
const M=context.window.CWS_CapacityModel,plain=value=>JSON.parse(JSON.stringify(value));
function fixture(){return{
  settings:{tables:{departments:[{id:'D1',name:'Productie'},{id:'D2',name:'Montage'}],employees:[{id:'E1',dept:'D1',active:true,ma:8,di:8,wo:8,do:8,vr:8},{id:'E2',dept:'D2',active:true,ma:4,di:4,wo:4,do:4,vr:4}]}},
  projects:{order:['P1','P2'],byId:{P1:{id:'P1',nr:'R07-1',name:'Nieuw werk',status:'Ingepland'},P2:{id:'P2',nr:'R07-2',name:'Gereed werk',status:'Gereed'}},deptHours:[{projectId:'P1',deptId:'Productie',hours:100}]},
  ganttV2:{byProject:{P1:{rows:[{id:'T1',name:'Productietaak',type:'task',department:'Productie',hoursMode:'auto',hours:0},{id:'T2',name:'Nultaak',type:'task',department:'Montage',hoursMode:'manual',manualHours:0,hours:0}],sched:{T1:{start:'2026-11-30',end:'2026-12-01'},T2:{start:'2026-12-02',end:'2026-12-02'}}}}},
  gantt:{sourcesByDay:{'2026-11-30':{Productie:[{projectId:'P1',taskId:'T1',taskHours:100,hours:50}]},'2026-12-01':{Productie:[{projectId:'P1',taskId:'T1',taskHours:100,hours:50},{projectId:'P2',taskId:'DONE',hours:10}]}},hoursByDay:{}},planningAssignments:[]
};}
test('project budget summaries stay distinct from personnel supply and both preserve selected department/status scope',()=>{
  const state=fixture(),before=JSON.stringify(state),week=M.build(state,{mode:'week',anchor:'2026-11-30',weeks:2,status:'Ingepland'}),day=M.build(state,{mode:'day',anchor:'2026-11-30',status:'Ingepland'});
  assert.deepEqual(plain(week.departmentTotals),[{id:'D1',label:'Productie',available:80,planned:100,remaining:-20},{id:'D2',label:'Montage',available:40,planned:0,remaining:40}]);
  assert.deepEqual(plain(day.departmentTotals),plain(week.departmentTotals));assert.equal(week.availableTotal-week.plannedTotal,week.remainingTotal);
  assert.deepEqual(plain(week.projectTotals),{available:100,needed:100,remaining:0});assert.deepEqual(plain(day.projectTotals),plain(week.projectTotals));
  assert.equal(week.budgetTotal('P1','D1'),100);assert.equal(week.requiredTotal('P1','D1'),100);assert.equal(week.budgetTotal(null,'D2'),0);
  const filtered=M.build(state,{mode:'week',anchor:'2026-11-30',weeks:2,status:'Gereed',dept:'D1'});
  assert.equal(filtered.availableTotal,80);assert.equal(filtered.plannedTotal,10);assert.equal(filtered.remainingTotal,70);
  assert.deepEqual(plain(filtered.projectTotals),{available:0,needed:10,remaining:-10});assert.equal(JSON.stringify(state),before);
});
test('daily source editor includes zero tasks and changes only the chosen day while preserving task base and project budget',async()=>{
  const {CWS,state,M}=await browserStoreHarness(fixture()),before=JSON.stringify(state),sources=M.demandEditSources(state,{start:'2026-12-01',end:'2026-12-02',status:'Ingepland'});
  assert.deepEqual(plain(sources.map(({taskId,date,hours,totalHours})=>({taskId,date,hours,totalHours}))),[{taskId:'T1',date:'2026-12-01',hours:50,totalHours:100},{taskId:'T2',date:'2026-12-02',hours:0,totalHours:0}]);assert.equal(JSON.stringify(state),before);
  const budget=JSON.stringify(state.projects),base=plain(state.ganttV2.byProject.P1.rows[0]);
  M.applyDemandEdits(state,[{source:sources[0],hours:'12,5'},{source:sources[1],hours:'0'}]);
  CWS.recalculateCapacityFromGantt(state);
  const [task,zero]=state.ganttV2.byProject.P1.rows;assert.deepEqual(plain(task.dailyHoursOverrides),{'2026-12-01':12.5});assert.equal(task.hoursMode,base.hoursMode);assert.equal(task.hours,base.hours);assert.equal(task.manualHours,base.manualHours);assert.deepEqual(plain(zero.dailyHoursOverrides),{'2026-12-02':0});
  assert.deepEqual(plain(M.sourceRows(state).filter(row=>row.projectId==='P1').map(({date,hours})=>({date,hours}))),[{date:'2026-11-30',hours:50},{date:'2026-12-01',hours:12.5}]);
  assert.equal(CWS.gantt.taskHoursTotals(state,{projectId:'P1'}).T1,62.5);assert.equal(JSON.stringify(state.projects),budget,'editing day hours must not silently overwrite the project budget');
  const restored=CWS.normalizeState(plain(state));CWS.recalculateCapacityFromGantt(restored);assert.deepEqual(plain(M.sourceRows(restored).filter(row=>row.projectId==='P1').map(({date,hours})=>({date,hours}))),[{date:'2026-11-30',hours:50},{date:'2026-12-01',hours:12.5}]);
});
test('daily source edits reject invalid, duplicate, stale and locked batches before changing any source',async()=>{
  const {state,M}=await browserStoreHarness(fixture()),sources=M.demandEditSources(state,{start:'2026-11-30',end:'2026-12-02'}),a=sources.find(row=>row.taskId==='T1'&&row.date==='2026-11-30'),b=sources.find(row=>row.taskId==='T2'),before=JSON.stringify(state);
  for(const hours of ['',-1,'abc','Infinity','1,2,3'])assert.throws(()=>M.applyDemandEdits(state,[{source:a,hours:25},{source:b,hours}]));
  assert.equal(JSON.stringify(state),before);
  assert.throws(()=>M.applyDemandEdits(state,[{source:a,hours:25},{source:a,hours:26}]),/meer dan/);assert.equal(JSON.stringify(state),before);
  state.ganttV2.byProject.P1.rows[1].locked=true;const changed=JSON.stringify(state);
  assert.throws(()=>M.applyDemandEdits(state,[{source:a,hours:25},{source:b,hours:5}]),/ondertussen/);assert.equal(JSON.stringify(state),changed);
  const locked=M.demandEditSources(state,{start:'2026-11-30',end:'2026-12-02'}).find(item=>item.taskId==='T2');assert.throws(()=>M.applyDemandEdits(state,[{source:locked,hours:5}]),/vergrendelde/);
});
test('zero-hour moved assignments retain source replacement and never resurrect original hours',async()=>{
  const initial=fixture();initial.planningAssignments=[{id:'A1',sourceAssignmentId:'gantt_2026-11-30_Productie_P1_T1',sourceDate:'2026-11-30',sourceDepartmentId:'Productie',sourceProjectId:'P1',sourceTaskId:'T1',sourceHours:50,projectId:'P1',ganttTaskId:'T1',departmentId:'Productie',date:'2026-12-02',hours:50,hoursSource:'gantt-override'}];
  const {CWS,state,M}=await browserStoreHarness(initial);
  const origin=M.demandEditSources(state,{start:'2026-11-30',end:'2026-11-30'}).find(item=>item.taskId==='T1');assert.equal(origin.locked,true);assert.equal(origin.replacementAssignmentId,'A1');
  const source=M.demandEditSources(state,{start:'2026-12-02',end:'2026-12-02'}).find(item=>item.assignmentId==='A1');M.applyDemandEdits(state,[{source,hours:0}]);
  CWS.recalculateCapacityFromGantt(state);
  const facts=M.sourceRows(state);assert.equal(facts.filter(f=>f.projectId==='P1').reduce((n,f)=>n+f.hours,0),50);assert.equal(facts.some(f=>f.date==='2026-11-30'),false);assert.equal(facts.some(f=>f.assignmentId==='A1'),false);
});

test('an explicit inclusive period keeps identical totals across day, week and month, including partial boundary periods',()=>{
  const state=fixture(),options={start:'2026-11-01',end:'2026-12-31',status:'Alle'},models=['day','week','month'].map(mode=>M.build(state,{...options,mode}));
  for(const model of models){
    assert.equal(model.start,options.start);assert.equal(model.end,options.end);
    assert.equal(model.plannedTotal,110);assert.equal(model.availableTotal,models[0].availableTotal);assert.equal(model.remainingTotal,models[0].remainingTotal);
    const days=model.columns.flatMap(column=>plain(M.rangeDays(column.start,column.end)));
    assert.equal(days.length,61);assert.equal(new Set(days).size,61);assert.equal(days[0],options.start);assert.equal(days.at(-1),options.end);
  }
  assert.equal(models[1].columns[0].start,'2026-11-01');assert.equal(models[1].columns[0].end,'2026-11-01');assert.equal(models[1].columns.at(-1).end,'2026-12-31');
  assert.throws(()=>M.periods({mode:'week',start:'2026-02-30',end:'2026-12-31'}),/geldige/);
  assert.throws(()=>M.periods({mode:'day',start:'2026-12-31',end:'2026-11-01'}),/geldige/);
});
