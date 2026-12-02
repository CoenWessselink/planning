import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const context=vm.createContext({});
for(const file of ['project_status_model.js','project_lifecycle_model.js'])vm.runInContext(fs.readFileSync(new URL(`../../../js/core/${file}`,import.meta.url),'utf8'),context);
const M=context.CWS_ProjectStatusModel,L=context.CWS_ProjectLifecycleModel;
const clone=value=>JSON.parse(JSON.stringify(value));
const phase={id:'F1',name:'Productie',type:'summary'};
const task={id:'T1',name:'Laswerk',type:'task',progress:40,status:'In uitvoering'};
function fixture(){return {projects:{order:['P'],byId:{P:{id:'P',nr:'101',name:'Hal',status:'Te plannen',deptHours:{Steel:8}}},deptHours:[]},ganttV2:{byProject:{P:{rows:[],sched:{}}}},tasks:{byProject:{}},ui:{}};}

test('legacy project labels migrate by saved phases without altering task progress or records',()=>{
  for(const rows of [[],[phase,task]]){
    const state=fixture();state.projects.byId.P.status='In uitvoering';state.ganttV2.byProject.P.rows=clone(rows);const before=clone(state);
    assert.deepEqual([...M.normalize(state)],['P']);
    assert.equal(state.projects.byId.P.status,rows.length?'Ingepland':'In te plannen');
    before.projects.byId.P.status=state.projects.byId.P.status;assert.deepEqual(state,before);
    assert.deepEqual([...M.normalize(state)],[]);
  }
});
test('only a real live phase promotes a new project; task rows, previews and revisions do not',()=>{
  const invalidModels=[{rows:[task],sched:{}},{rows:[{type:'summary',name:'Missing identity'}],sched:{}},{rows:[phase],_previewOnly:true},{rows:[],revisions:[{snapshot:{rows:[phase]}}]}];
  for(const model of invalidModels){const state=fixture();state.ganttV2.byProject.P=clone(model);assert.equal(M.statusFor(state,'P'),'In te plannen');}
  const state=fixture();state.ganttV2.byProject.P.rows=[clone(phase)];M.normalize(state);assert.equal(state.projects.byId.P.status,'Ingepland');
});
test('a stale preview flag cannot hide saved phases with an explicit live task schedule',()=>{
  // Regression shape from a persisted legacy model: the old preview flag
  // survived real date edits, including an explicitRange on each task.
  const state=fixture();state.projects.byId.P.status='In te plannen';
  state.ganttV2.byProject.P={rows:[clone(phase),clone(task)],sched:{T1:{start:'2026-11-23',end:'2026-11-27',workdays:5,explicitRange:true}},_previewOnly:true,revisions:[{id:'OLD',snapshot:{rows:[clone(phase)],_previewOnly:true}}]};
  const before=JSON.stringify(state);
  assert.equal(M.statusFor(state,'P'),'Ingepland');
  assert.equal(M.matchesTab(state,'P','Ingepland'),true);assert.equal(M.matchesTab(state,'P','In te plannen'),false);
  assert.deepEqual([...M.manualOptions(state,'P')],['Ingepland','Gereed']);
  assert.equal(JSON.stringify(state),before,'status/filter reads must not materialize or save a model');
  assert.deepEqual([...M.normalize(state)],['P']);
  const expected=JSON.parse(before);expected.projects.byId.P.status='Ingepland';assert.deepEqual(state,expected,'normalization changes only project status');
  state.projects.byId.P.status='Gereed';M.normalize(state);assert.equal(state.projects.byId.P.status,'Gereed');
});
test('preview dates without an explicit live task range, malformed ranges and orphan schedule keys stay pending',()=>{
  const ranges=[undefined,{start:'2026-11-23',end:'2026-11-27'},
    {start:'2026-11-23',end:'2026-11-27',explicitRange:'true'},
    {start:'2026-11-27',end:'2026-11-23',explicitRange:true},
    {start:'2026-02-30',end:'2026-03-02',explicitRange:true},
    {start:'2026-11-23',explicitRange:true}];
  for(const range of ranges){
    const state=fixture();state.ganttV2.byProject.P={rows:[clone(phase),clone(task)],_previewOnly:true,sched:{T1:range}};
    assert.equal(M.statusFor(state,'P'),'In te plannen');
  }
  const state=fixture();state.ganttV2.byProject.P={rows:[clone(phase)],_previewOnly:true,sched:{T1:{start:'2026-11-23',end:'2026-11-27',explicitRange:true}}};
  assert.equal(M.statusFor(state,'P'),'In te plannen');
  state.ganttV2.byProject.P.rows=[clone(task)];assert.equal(M.statusFor(state,'P'),'In te plannen','a scheduled preview task does not replace a real phase');
});
test('legacy actual phases count, but an Excel task template and an explicit empty live model do not',()=>{
  const state=fixture();delete state.ganttV2.byProject.P;state.tasks.byProject.P={phases:[{id:'Legacy',tasks:[task]}]};
  assert.equal(M.statusFor(state,'P'),'Ingepland');state.tasks.byProject.P.source='excel-import';assert.equal(M.statusFor(state,'P'),'In te plannen');
  delete state.tasks.byProject.P.source;state.ganttV2.byProject.P={rows:[],sched:{}};assert.equal(M.statusFor(state,'P'),'In te plannen');
});
test('Gereed is explicit and terminal during normalization; 100 percent tasks cannot complete a project',()=>{
  const state=fixture();state.ganttV2.byProject.P.rows=[clone(phase),{...task,progress:100,status:'Gereed'}];M.normalize(state);assert.equal(state.projects.byId.P.status,'Ingepland');
  state.projects.byId.P.status='Gereed';state.ganttV2.byProject.P.rows=[];M.normalize(state);assert.equal(state.projects.byId.P.status,'Gereed');
  state.projects.byId.P.status='Ingepland';M.normalize(state);assert.equal(state.projects.byId.P.status,'Ingepland','existing explicit planning is retained');
});
test('Alle contains only active statuses and Gereed is isolated, without changing source state',()=>{
  const state=fixture();state.projects.byId.P.status='Gereed';const before=JSON.stringify(state);
  assert.equal(M.matchesTab(state,'P','Alle'),false);assert.equal(M.matchesTab(state,'P','Gereed'),true);assert.equal(M.matchesTab(state,'missing','Alle'),false);assert.equal(JSON.stringify(state),before);
  for(const status of ['In te plannen','Ingepland']){state.projects.byId.P.status=status;assert.equal(M.matchesTab(state,'P','Alle'),true);assert.equal(M.matchesTab(state,'P','Gereed'),false);}
});
test('manual completion and explicit reopening obey actual phases and reject unsupported transitions',()=>{
  const state=fixture();assert.throws(()=>M.setManualStatus(state,'P','Ingepland'),/Gantt/);
  M.setManualStatus(state,'P','Gereed');assert.equal(state.projects.byId.P.status,'Gereed');
  M.setManualStatus(state,'P','In te plannen');assert.equal(state.projects.byId.P.status,'In te plannen');
  state.ganttV2.byProject.P.rows=[clone(phase)];M.normalize(state);M.setManualStatus(state,'P','Gereed');
  assert.throws(()=>M.setManualStatus(state,'P','In te plannen'),/Gantt/);M.setManualStatus(state,'P','Ingepland');assert.equal(state.projects.byId.P.status,'Ingepland');
  assert.throws(()=>M.setManualStatus(state,'P','In uitvoering'),/Gantt/);
});
test('completed project survives deletion/restoration, while recovery and revision history keep their original labels',()=>{
  const state=fixture();state.projects.byId.P.status='Gereed';state.ganttV2.byProject.P.rows=[clone(phase),clone(task)];state.ganttV2.byProject.P.revisions=[{id:'REV',snapshot:{project:{status:'In uitvoering'},rows:[clone(task)]}}];
  L.remove(state,'P');const saved=clone(state.projectTrash.P);M.normalize(state);assert.deepEqual(clone(state.projectTrash.P),saved);
  L.restore(state,'P');M.normalize(state);assert.equal(state.projects.byId.P.status,'Gereed');assert.equal(M.matchesTab(state,'P','Alle'),false);assert.equal(state.ganttV2.byProject.P.revisions[0].snapshot.project.status,'In uitvoering');
});
test('planning history cannot silently reopen a completed project and each project status has its own palette',()=>{
  const current=fixture(),older=fixture();current.projects.byId.P.status='Gereed';M.preserveCompletion(current,older);M.normalize(older);assert.equal(older.projects.byId.P.status,'Gereed');
  assert.deepEqual([...M.values],['In te plannen','Ingepland','Gereed']);assert.equal(new Set(M.values.map(status=>M.colors[status].background)).size,3);
});
test('CSV updates preserve completed projects for blank or legacy status and default a new project to pending',()=>{
  const state=fixture();state.projects.byId.P.status='Gereed';
  const html=fs.readFileSync(new URL('../../../layers/laag11_io.html',import.meta.url),'utf8');
  const importContext=vm.createContext({CWS:{getState:()=>state,setState:mutator=>{mutator(state);M.normalize(state);},projectStatus:M}});
  vm.runInContext(html.slice(html.indexOf('  function upsertProject(rec){'),html.indexOf('  function upsertResource(rec){')),importContext);
  for(const status of ['', 'Te plannen','In uitvoering','Ingepland']){importContext.upsertProject({Projectnummer:'101',Projectnaam:'Naam uit CSV',Status:status});assert.equal(state.projects.byId.P.status,'Gereed');assert.equal(state.projects.byId.P.name,'Naam uit CSV');}
  const id=importContext.upsertProject({Projectnummer:'102',Projectnaam:'Nieuw uit CSV'});assert.equal(state.projects.byId[id].status,'In te plannen');
});
