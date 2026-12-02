import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {browserStoreHarness} from '../helpers/browser-store-vm.mjs';

const plain=value=>JSON.parse(JSON.stringify(value));
function fixture(){return {
  meta:{},user:{role:'admin',name:'Test'},
  settings:{tables:{departments:[{id:'PR',name:'Productie'}],calendar:[]}},
  projects:{order:['P'],byId:{P:{id:'P',name:'Hiërarchie',status:'Ingepland',deptHours:{PR:100}}},deptHours:[{id:'B',projectId:'P',deptId:'PR',hours:100}]},
  ganttV2:{byProject:{P:{rows:[
    {id:'A',name:'Productie',type:'task',level:0,parent:'',department:'PR',hoursMode:'manual',manualHours:40,hours:40,duration:4,dailyHoursOverrides:{'2026-12-01':12},resourceId:'R',feedback:'Bewaren'},
    {id:'B',name:'Zagen',type:'task',level:0,parent:'',department:'PR',hoursMode:'manual',manualHours:8,hours:8,predecessor:'AFS+1'},
    {id:'C',name:'Lassen',type:'task',level:0,parent:'',department:'PR',hoursMode:'manual',manualHours:20,hours:20}
  ],sched:{A:{start:'2026-12-01',end:'2026-12-05',workdays:4,explicitRange:true},B:{start:'2026-12-08',end:'2026-12-08',workdays:1,explicitRange:true},C:{start:'2026-12-09',end:'2026-12-10',workdays:2,explicitRange:true}},revisions:[{id:'R1',snapshot:{rows:[{id:'historic'}]}}]}}},
  gantt:{hoursByDay:{},sourcesByDay:{}},planningAssignments:[
    {id:'MOVED',projectId:'P',ganttTaskId:'A',departmentId:'PR',date:'2026-12-07',hours:12,sourceAssignmentId:'gantt_2026-12-01_PR_P_A',sourceDate:'2026-12-01',sourceDepartmentId:'PR',sourceProjectId:'P',sourceTaskId:'A',sourceHours:12,hoursSource:'gantt-override'},
    {id:'MANUAL',projectId:'P',departmentId:'PR',date:'2026-12-07',hours:3,hoursSource:'manual-assignment'}
  ]
};}
function engine(){const context=vm.createContext({});vm.runInContext(fs.readFileSync('js/core/gantt-hierarchy.js','utf8'),context);return context.CWS_GanttHierarchy;}
const facts=CWS=>plain(CWS.gantt.dailyFacts(CWS.getState(),{recalculate:true})).map(({date,dept,projectId,taskId,hours})=>({date,dept,projectId,taskId,hours})).sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b)));
function change(CWS,H,action,ids){
  const result=H.apply(CWS.gantt.getProjectGantt('P'),action,ids);
  assert.equal(result.ok,true,JSON.stringify(result.errors));
  const saved=CWS.gantt.saveProjectGantt('P',plain(result.model),{action:'gantt_hierarchy_'+action,idMap:plain(result.idMap||{})});
  assert.equal(saved.ok,true,JSON.stringify(saved.errors));
  return result;
}

test('phase conversion and row order preserve exact task schedules, day hours, budget, identity and revisions through store save',async()=>{
  const {CWS}=await browserStoreHarness(fixture()),H=engine(),before=plain(CWS.getState()),beforeFacts=facts(CWS);
  change(CWS,H,'indent',['B']);
  const grouped=CWS.gantt.getProjectGantt('P'),phase=grouped.rows.find(row=>row.type==='summary');assert.ok(phase);
  for(const id of ['A','B','C'])assert.deepEqual(plain(grouped.sched[id]),before.ganttV2.byProject.P.sched[id]);
  assert.equal(grouped.rows.find(row=>row.id==='A').manualHours,40);
  assert.equal(grouped.rows.find(row=>row.id==='A').feedback,'Bewaren');
  assert.equal(grouped.rows.find(row=>row.id==='B').predecessor,'AFS+1');
  assert.deepEqual(facts(CWS),beforeFacts);
  assert.deepEqual(plain(CWS.getState().projects.deptHours),before.projects.deptHours);
  assert.deepEqual(plain(CWS.getState().planningAssignments),before.planningAssignments);
  assert.deepEqual(plain(grouped.revisions),before.ganttV2.byProject.P.revisions);
  const totals=CWS.gantt.taskHoursTotals(CWS.getState(),{projectId:'P'});
  assert.equal(totals[phase.id],totals.A+totals.B);
  change(CWS,H,'down',[phase.id]);assert.deepEqual(facts(CWS),beforeFacts);
  change(CWS,H,'outdent',['B']);
  assert.equal(CWS.gantt.getProjectGantt('P').rows.filter(row=>row.type==='summary').length,0);
  assert.deepEqual(facts(CWS),beforeFacts);
});

test('copy and delete include moved task-day hours, undo/redo restore them while independent planning remains',async()=>{
  const {CWS}=await browserStoreHarness(fixture()),H=engine();change(CWS,H,'indent',['B']);
  const phase=CWS.gantt.getProjectGantt('P').rows.find(row=>row.type==='summary'),beforeFacts=facts(CWS);
  const copied=change(CWS,H,'duplicate',[phase.id]),idMap=plain(copied.idMap),copyA=idMap.A;
  assert.ok(copyA);
  const linked=plain(CWS.getState().planningAssignments).find(assignment=>assignment.sourceTaskId===copyA);
  assert.ok(linked);assert.equal(linked.ganttTaskId,copyA);assert.equal(linked.date,'2026-12-07');assert.equal(linked.hours,12);
  const copiedFacts=facts(CWS).filter(fact=>fact.taskId===copyA).map(fact=>({...fact,taskId:'A'}));
  assert.deepEqual(copiedFacts,beforeFacts.filter(fact=>fact.taskId==='A'));
  const copyPhase=idMap[phase.id];change(CWS,H,'delete',[copyPhase]);
  assert.equal(CWS.getState().planningAssignments.find(a=>a.id===linked.id).status,'geannuleerd');
  assert.deepEqual(facts(CWS),beforeFacts);
  CWS.setState(s=>{s.planningAssignments.find(a=>a.id==='MANUAL').hours=9;return s;},{reason:'independent-manual-edit'});
  assert.equal(CWS.undo({projectId:'P',preserveProjectCompletion:true}),true);
  assert.equal(CWS.getState().planningAssignments.find(a=>a.id===linked.id).status,undefined);
  assert.equal(CWS.getState().planningAssignments.find(a=>a.id==='MANUAL').hours,9);
  assert.equal(CWS.redo({projectId:'P',preserveProjectCompletion:true}),true);
  assert.equal(CWS.getState().planningAssignments.find(a=>a.id===linked.id).status,'geannuleerd');
  assert.equal(CWS.getState().planningAssignments.find(a=>a.id==='MANUAL').hours,9);
});

test('locked moved hours reject phase deletion atomically',async()=>{
  const initial=fixture();initial.planningAssignments[0].locked=true;
  const {CWS}=await browserStoreHarness(initial),H=engine(),before=plain(CWS.getState());
  const removed=H.apply(CWS.gantt.getProjectGantt('P'),'delete',['A']);assert.equal(removed.ok,true);
  const result=CWS.gantt.saveProjectGantt('P',plain(removed.model),{action:'gantt_hierarchy_delete'});
  assert.equal(result.ok,false);assert.match(result.errors.join(' '),/vergrendelde/);
  assert.deepEqual(plain(CWS.getState()),before);
});

test('structure-only persistence keeps automatic allocation and exact original zero-hour/milestone metadata',async()=>{
  const initial=fixture();initial.planningAssignments=[];
  initial.ganttV2.byProject.P.rows.forEach(row=>{row.hoursMode='auto';row.hours=0;row.manualHours=0;delete row.dailyHoursOverrides;});
  initial.ganttV2.byProject.P.rows[2].milestone=true;
  initial.ganttV2.byProject.P.rows[2].duration=0;
  initial.ganttV2.byProject.P.sched.C={start:'2026-12-12',end:'2026-12-12',workdays:0,explicitRange:true};
  const {CWS}=await browserStoreHarness(initial),H=engine(),beforeFacts=facts(CWS),before=plain(CWS.gantt.getProjectGantt('P'));
  change(CWS,H,'indent',['B']);change(CWS,H,'outdent',['B']);
  assert.deepEqual(facts(CWS),beforeFacts);
  const after=plain(CWS.gantt.getProjectGantt('P'));
  assert.deepEqual(after.sched,before.sched);
  for(const id of ['A','B','C'])assert.equal(after.rows.find(row=>row.id===id).hoursMode,'auto');
});

test('phase hour rollups respect explicit roots even when legacy indentation is inconsistent',async()=>{
  const initial=fixture();initial.planningAssignments=[];
  initial.ganttV2.byProject.P.rows=[
    {id:'PH',name:'Fase',type:'summary',level:0,parent:''},
    {...initial.ganttV2.byProject.P.rows[1],parent:'PH',level:1},
    {...initial.ganttV2.byProject.P.rows[2],parent:'',level:1}
  ];delete initial.ganttV2.byProject.P.sched.A;
  const {CWS}=await browserStoreHarness(initial);
  const totals=CWS.gantt.taskHoursTotals(CWS.getState(),{projectId:'P'});
  assert.equal(totals.PH,8);assert.equal(totals.C,20);
});

test('noncontiguous legacy children roll up to their recorded parent without rewriting the read model',async()=>{
  const initial=fixture();initial.planningAssignments=[];
  const [a,b,c]=initial.ganttV2.byProject.P.rows;
  initial.ganttV2.byProject.P.rows=[
    {id:'PH1',name:'Fase 1',type:'summary',level:0,parent:''},
    {...a,parent:'PH1',level:1},
    {id:'PH2',name:'Fase 2',type:'summary',level:0,parent:''},
    {...b,parent:'PH1',level:1},
    {...c,parent:'PH2',level:1}
  ];
  const {CWS}=await browserStoreHarness(initial),H=engine(),before=plain(CWS.gantt.getProjectGantt('P')),beforeFacts=facts(CWS);
  const totals=CWS.gantt.taskHoursTotals(CWS.getState(),{projectId:'P'});
  assert.equal(totals.A,42);assert.equal(totals.PH1,50);assert.equal(totals.PH2,20);
  assert.deepEqual(plain(CWS.gantt.getProjectGantt('P')),before);
  change(CWS,H,'up',['B']);
  assert.deepEqual(plain(CWS.gantt.getProjectGantt('P').rows.map(row=>row.id)),['PH1','B','A','PH2','C']);
  assert.deepEqual(facts(CWS),beforeFacts);
  assert.deepEqual(plain(CWS.gantt.getProjectGantt('P').revisions),before.revisions);
  assert.equal(CWS.undo({projectId:'P',preserveProjectCompletion:true}),true);
  assert.deepEqual(plain(CWS.gantt.getProjectGantt('P')),before);
});
