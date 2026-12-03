import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {browserStoreHarness} from '../helpers/browser-store-vm.mjs';
import {sanitizeStateObject} from '../../../functions/api/_validation.js';
import {stateDifferences} from '../../../functions/api/_state_diff.js';
import '../../../js/core/gantt-hierarchy.js';

const H=globalThis.CWS_GanttHierarchy;
const plain=value=>JSON.parse(JSON.stringify(value));
function fixture(){return {
  schemaVersion:12,meta:{},user:{role:'admin',name:'Test'},
  settings:{tables:{departments:[{id:'D',name:'Productie'}]}},
  projects:{order:['P'],byId:{P:{id:'P',name:'Balkvormen',status:'Ingepland',start:'01-12-2026',deptHours:{D:24}}},deptHours:[{id:'B',projectId:'P',deptId:'D',hours:24}]},
  ganttV2:{byProject:{P:{rows:[
    {id:'A',name:'Productie',type:'task',level:0,parent:'',department:'D',hoursMode:'manual',manualHours:18,hours:18,duration:3,barShape:'rectangle'},
    {id:'B',name:'Montage',type:'task',level:0,parent:'',department:'D',hoursMode:'manual',manualHours:6,hours:6,duration:1,predecessor:'AFS'}
  ],sched:{A:{start:'2026-12-01',end:'2026-12-03',workdays:3,explicitRange:true},B:{start:'2026-12-04',end:'2026-12-04',workdays:1,explicitRange:true}},revisions:[{id:'R1',snapshot:{rows:[{id:'A',barShape:'rectangle'},{id:'OLD'}],sched:{}}}]}}},
  tasks:{byProject:{P:{phases:[{id:'PH',name:'Fase',department:'D',tasks:[{id:'T1',name:'Werk',barShape:'capsule'},{id:'T2',name:'Controle'}]}]}}},
  templates:{taskSets:[{id:'default',name:'Standaard',phases:[{id:'PH',name:'Fase',tasks:[{id:'T1',name:'Taak',barShape:'capsule'},{id:'T2',name:'Bestaand'}]}]}]},
  gantt:{hoursByDay:{},sourcesByDay:{}},planningAssignments:[]
};}

test('store and API normalize only explicitly stored shape without rewriting legacy rows or revision snapshots',async()=>{
  const source=fixture();source.ganttV2.byProject.P.rows[0].barShape='diamond';
  source.templates.taskSets[0].phases[0].tasks[0].barShape='capsule" onload="bad';
  source.ganttV2.byProject.P.revisions[0].snapshot.rows[0].barShape='historic-unknown';
  const before=JSON.stringify(source),{CWS}=await browserStoreHarness(source);
  const browser=plain(CWS.getState()),server=sanitizeStateObject(source);
  for(const state of [browser,server]){
    assert.equal(state.ganttV2.byProject.P.rows[0].barShape,'rounded');
    assert.equal(Object.hasOwn(state.ganttV2.byProject.P.rows[1],'barShape'),false);
    assert.equal(state.templates.taskSets[0].phases[0].tasks[0].barShape,'rounded');
    assert.equal(Object.hasOwn(state.templates.taskSets[0].phases[0].tasks[1],'barShape'),false);
    assert.equal(state.tasks.byProject.P.phases[0].tasks[0].barShape,'capsule');
    assert.deepEqual(state.ganttV2.byProject.P.revisions,source.ganttV2.byProject.P.revisions);
    assert.deepEqual(state.ganttV2.byProject.P.sched,source.ganttV2.byProject.P.sched);
  }
  assert.equal(JSON.stringify(source),before,'source input is unchanged');
});

test('shape save, duplicate, undo and reload preserve schedules, work, dependencies and historical appearance',async()=>{
  const {CWS}=await browserStoreHarness(fixture()),before=plain(CWS.gantt.getProjectGantt('P'));
  const dailyFacts=()=>plain(CWS.gantt.dailyFacts(CWS.getState(),{recalculate:true}));
  const beforeFacts=dailyFacts(),edited=plain(before);edited.rows[0].barShape='capsule';
  const saved=CWS.gantt.saveProjectGantt('P',edited,{action:'gantt_task_updated'});assert.equal(saved.ok,true,JSON.stringify(saved.errors));
  const current=plain(CWS.gantt.getProjectGantt('P'));assert.equal(current.rows[0].barShape,'capsule');
  assert.deepEqual(current.sched,before.sched);assert.deepEqual(current.revisions,before.revisions);
  assert.equal(current.rows[0].manualHours,18);assert.equal(current.rows[1].predecessor,'AFS');assert.deepEqual(dailyFacts(),beforeFacts);
  const duplicate=H.apply(current,'duplicate',['A']);assert.equal(duplicate.ok,true);
  assert.equal(duplicate.model.rows.find(row=>row.id===duplicate.idMap.A).barShape,'capsule');
  assert.equal(CWS.undo({projectId:'P',preserveProjectCompletion:true}),true);assert.equal(CWS.gantt.getProjectGantt('P').rows[0].barShape,'rectangle');
  assert.equal(CWS.redo({projectId:'P',preserveProjectCompletion:true}),true);assert.equal(CWS.gantt.getProjectGantt('P').rows[0].barShape,'capsule');
  const {CWS:reopened}=await browserStoreHarness(plain(CWS.getState()));assert.equal(reopened.gantt.getProjectGantt('P').rows[0].barShape,'capsule');
  const changes=stateDifferences({ganttV2:{byProject:{P:before}}},{ganttV2:{byProject:{P:current}}}).changes;
  assert.equal(changes.length,1);assert.equal(changes[0].field,'Balkvorm');assert.equal(changes[0].taskId,'A');
});

test('cosmetic shape does not create fictitious work during phase conversion and survives outdent',()=>{
  const source={rows:[{id:'PH',name:'Groep',type:'task',level:0,parent:'',department:'D',barShape:'capsule'},{id:'T',name:'Werk',type:'task',level:0,parent:'',department:'D',hours:8,barShape:'rectangle'}],sched:{}};
  const grouped=H.apply(source,'indent',['T']);assert.equal(grouped.ok,true);
  assert.deepEqual(grouped.model.rows.map(row=>row.id),['PH','T']);
  assert.equal(grouped.model.rows[0].type,'summary');assert.equal(grouped.model.rows[0].barShape,'capsule');
  const restored=H.apply(grouped.model,'outdent',['T']);assert.equal(restored.ok,true);
  assert.equal(restored.model.rows[0].type,'task');assert.equal(restored.model.rows[0].barShape,'capsule');
  assert.equal(restored.model.rows[1].barShape,'rectangle');assert.equal(source.rows[0].type,'task');
});

test('generating project phases keeps explicit template task appearance and absent legacy defaults',async()=>{
  const initial=fixture();initial.ganttV2.byProject={};
  const {CWS}=await browserStoreHarness(initial),result=CWS.gantt.generatePhases('P');
  assert.equal(result.ok,true,JSON.stringify(result.errors));
  const rows=CWS.gantt.getProjectGantt('P').rows;
  assert.equal(rows.find(row=>row.id==='P-T1').barShape,'capsule');
  assert.equal(Object.hasOwn(rows.find(row=>row.id==='P-T2'),'barShape'),false);
});

function printFixture(){return {project:{id:'P',name:'Balkvormen',client:'Klant'},rows:[
  {id:'PH',name:'Fase',type:'summary',level:0,barShape:'capsule'},
  ...['rounded','rectangle','capsule','invalid',undefined].map((barShape,index)=>({id:'T'+index,name:'Werk '+index,type:'task',level:1,parent:'PH',department:'D',start:'2026-12-01',end:'2026-12-03',barShape})),
  {id:'M',name:'Mijlpaal',type:'task',level:1,parent:'PH',department:'D',milestone:true,barShape:'rectangle',start:'2026-12-03',end:'2026-12-03'}
],meta:{showDeps:false}};}
function printHtml(source){
  const document={readyState:'complete',addEventListener(){},getElementById:id=>['boardWrap','chartPane','tableRows'].includes(id)?{}:null};
  const window={location:{origin:'https://planning.example.test'},CWS:{getState:()=>({settings:{calendar:{}}})},CWSCompany:{get:()=>({companyId:'co_test',company:{name:'Bedrijf'}})},CWS_GANTT_PRINT_SOURCE:{getBwsPrintModel:()=>plain(source)}};window.parent=window;
  vm.runInContext(fs.readFileSync('js/core/gantt-r02-print.js','utf8'),vm.createContext({window,document,Date,Map,Set,Math,URL,console}));
  const api=window.CWS_BWS_A3_PRINT;return api.buildPrintHtml(api.buildPrintModel());
}
function taskBar(html,id){
  const tag=html.match(new RegExp(`<rect data-task-bar="${id}"[^>]+>`))?.[0];assert.ok(tag,`missing ${id}`);
  return Object.fromEntries([...tag.matchAll(/([\w-]+)="([^"]*)"/g)].map(([,name,value])=>[name,value]));
}

test('print SVG renders all ordinary bar shapes and preserves milestone and summary symbols',()=>{
  const source=printFixture(),before=JSON.stringify(source),html=printHtml(source);
  const round=taskBar(html,'T0'),square=taskBar(html,'T1'),capsule=taskBar(html,'T2');
  assert.equal(round['data-bar-shape'],'rounded');assert.equal(Number(round.rx),.45);
  assert.equal(square['data-bar-shape'],'rectangle');assert.equal(Number(square.rx),0);
  assert.equal(capsule['data-bar-shape'],'capsule');assert.equal(Number(capsule.rx),Math.min(Number(capsule.width),Number(capsule.height))/2);
  for(const id of ['T3','T4'])assert.equal(taskBar(html,id)['data-bar-shape'],'rounded');
  for(const attribute of ['x','width','height'])assert.equal(round[attribute],capsule[attribute],'shape must not change calendar or row geometry');
  assert.doesNotMatch(html,/data-task-bar="(?:PH|M)"/);assert.match(html,/<polygon data-milestone="M"/);
  assert.equal((html.match(/data-bar-shape=/g)||[]).length,5);assert.equal(JSON.stringify(source),before);
});

test('narrow one-day capsule in a long print range has a radius bounded by its actual width',()=>{
  const source=printFixture();source.rows.find(row=>row.id==='T2').end='2026-12-01';
  source.rows.push({id:'FAR',name:'Einde',type:'task',level:1,parent:'PH',start:'2028-12-01',end:'2028-12-01'});
  const capsule=taskBar(printHtml(source),'T2');
  assert.ok(Number(capsule.width)<Number(capsule.height));assert.equal(Number(capsule.rx),Number(capsule.width)/2);
});
