import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const context=vm.createContext({window:{},console,Date,Map,Set,Math,structuredClone});
vm.runInContext(fs.readFileSync(new URL('../../../js/core/capacity-r02-model.js',import.meta.url),'utf8'),context);
const M=context.window.CWS_CapacityModel,plain=value=>JSON.parse(JSON.stringify(value));
function fixture(){return{
  settings:{tables:{departments:[{id:'D1',name:'Productie'},{id:'D2',name:'Montage'}],employees:[{id:'E1',dept:'D1',active:true,ma:8,di:8,wo:8,do:8,vr:8},{id:'E2',dept:'D2',active:true,ma:4,di:4,wo:4,do:4,vr:4}]}},
  projects:{order:['P1','P2'],byId:{P1:{id:'P1',nr:'R07-1',name:'Nieuw werk',status:'Ingepland'},P2:{id:'P2',nr:'R07-2',name:'Gereed werk',status:'Gereed'}},deptHours:[{projectId:'P1',deptId:'Productie',hours:100}]},
  ganttV2:{byProject:{P1:{rows:[{id:'T1',name:'Productietaak',type:'task',department:'Productie',hoursMode:'auto',hours:0},{id:'T2',name:'Nultaak',type:'task',department:'Montage',hoursMode:'manual',manualHours:0,hours:0}],sched:{T1:{start:'2026-11-30',end:'2026-12-01'},T2:{start:'2026-12-02',end:'2026-12-02'}}}}},
  gantt:{sourcesByDay:{'2026-11-30':{Productie:[{projectId:'P1',taskId:'T1',taskHours:100,hours:50}]},'2026-12-01':{Productie:[{projectId:'P1',taskId:'T1',taskHours:100,hours:50},{projectId:'P2',taskId:'DONE',hours:10}]}},hoursByDay:{}},planningAssignments:[]
};}
test('department summary totals are exactly the selected demand and available capacity; project status does not duplicate supply',()=>{
  const state=fixture(),before=JSON.stringify(state),week=M.build(state,{mode:'week',anchor:'2026-11-30',weeks:2,status:'Ingepland'}),day=M.build(state,{mode:'day',anchor:'2026-11-30',status:'Ingepland'});
  assert.deepEqual(plain(week.departmentTotals),[{id:'Productie',label:'Productie',available:80,planned:100,remaining:-20},{id:'Montage',label:'Montage',available:40,planned:0,remaining:40}]);
  assert.deepEqual(plain(day.departmentTotals),plain(week.departmentTotals));assert.equal(week.availableTotal-week.plannedTotal,week.remainingTotal);
  const filtered=M.build(state,{mode:'week',anchor:'2026-11-30',weeks:2,status:'Gereed',dept:'D1'});
  assert.equal(filtered.availableTotal,80);assert.equal(filtered.plannedTotal,10);assert.equal(filtered.remainingTotal,70);assert.equal(JSON.stringify(state),before);
});
test('source hours editor includes zero-hour canonical tasks and distinguishes whole task from selection',()=>{
  const state=fixture(),before=JSON.stringify(state),sources=M.demandEditSources(state,{start:'2026-12-01',end:'2026-12-02',status:'Ingepland'});
  assert.deepEqual(plain(sources.map(({taskId,totalHours,scopeHours})=>({taskId,totalHours,scopeHours}))),[{taskId:'T1',totalHours:100,scopeHours:50},{taskId:'T2',totalHours:0,scopeHours:0}]);assert.equal(JSON.stringify(state),before);
  M.applyDemandEdits(state,[{source:sources[0],hours:'12,5'},{source:sources[1],hours:'0'}]);
  const [task,zero]=state.ganttV2.byProject.P1.rows;assert.equal(task.manualHours,12.5);assert.equal(task.hoursMode,'manual');assert.equal(task.hoursSource,'manual');assert.equal(zero.manualHours,0);
  assert.equal(state.projects.deptHours[0].hours,100,'editing task hours must not silently overwrite the project budget');
});
test('source hour edits reject invalid or stale batches before changing any source',()=>{
  const state=fixture(),sources=M.demandEditSources(state,{start:'2026-11-30',end:'2026-12-02'}),before=JSON.stringify(state);
  for(const hours of ['',-1,'abc','Infinity','1,2,3'])assert.throws(()=>M.applyDemandEdits(state,[{source:sources[0],hours:25},{source:sources[1],hours}]));
  assert.equal(JSON.stringify(state),before);
  state.ganttV2.byProject.P1.rows[1].locked=true;const changed=JSON.stringify(state);
  assert.throws(()=>M.applyDemandEdits(state,[{source:sources[0],hours:25},{source:sources[1],hours:5}]),/ondertussen/);assert.equal(JSON.stringify(state),changed);
  const locked=M.demandEditSources(state,{start:'2026-11-30',end:'2026-12-02'}).find(item=>item.taskId==='T2');assert.throws(()=>M.applyDemandEdits(state,[{source:locked,hours:5}]),/vergrendelde/);
});
test('zero-hour moved assignments retain source replacement and never resurrect original hours',()=>{
  const state=fixture();state.planningAssignments=[{id:'A1',sourceAssignmentId:'gantt_2026-11-30_Productie_P1_T1',sourceDate:'2026-11-30',sourceDepartmentId:'Productie',sourceProjectId:'P1',sourceTaskId:'T1',sourceHours:50,projectId:'P1',ganttTaskId:'T1',departmentId:'Productie',date:'2026-12-02',hours:50,hoursSource:'gantt-override'}];
  const source=M.demandEditSources(state,{start:'2026-12-02',end:'2026-12-02'}).find(item=>item.assignmentId==='A1');M.applyDemandEdits(state,[{source,hours:0}]);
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
