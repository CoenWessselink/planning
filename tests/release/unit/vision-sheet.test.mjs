import test from 'node:test';
import assert from 'node:assert/strict';
import '../../../js/core/gantt-r02-engine.js';
import '../../../js/core/smart-import-derived.js';
import '../../../js/core/smart-import-model.js';
import '../../../js/core/smart-import-vision-sheet.js';

const M=globalThis.CWSSmartImportModel;
const make=globalThis.CWSVisionSheet.make;
const empty=()=>({
  projects:{order:[],byId:{},deptHours:[]},ganttV2:{byProject:{}},
  settings:{tables:{employees:[]},calendar:{workweek:{1:true,2:true,3:true,4:true,5:true,6:false,7:false}}}
});
const sample=()=>({
  name:'schedule.png',project:'Hal Δ',unit:'week',imageData:'PRIVATE-IMAGE',
  rows:[
    {name:'Bouw',group:true,level:0,start:'2027-01-04',end:'2027-01-18',actualStart:'2027-01-05',progress:50},
    {name:'Ruwbouw',group:true,level:1},
    {name:'Montage',level:2,start:'2027-01-08',end:'2027-01-11',actualStart:'2027-01-07',actualEnd:'2027-01-12',progress:100,bitmap:'PRIVATE-IMAGE',projectId:'PRIVATE-ID'},
    {name:'Controle',level:1,progress:1,actualStart:'2027-01-10'},
    {name:'Montage',level:0,progress:0}
  ]
});
const rows=(sheet,mode='hierarchy')=>M.records(sheet,M.recognize(sheet),{target:mode,mapping:sheet.visionMapping}).records;
const plan=(state,source,options={})=>M.buildPlan(state,source,{target:'hierarchy',hierarchyConfirmed:true,...options});
function apply(state,source,options={}){
  const preview=plan(state,source,options);
  assert.equal(preview.ok,true,JSON.stringify(preview.errors));
  return M.apply(state,preview);
}

test('approved image cells go through hierarchy review, preserve nested phases and keep actual dates out of the planned schedule',()=>{
  const sheet=make(sample()),state=empty();
  assert.equal(sheet.visionHierarchy,true);
  assert.equal(sheet.sourceType,'image');
  assert.equal(sheet.sourceFile,'schedule.png');
  assert.deepEqual(M.recognize(sheet).mapping,sheet.visionMapping);
  assert.ok(sheet.notices.length);
  assert.doesNotMatch(JSON.stringify(sheet),/PRIVATE-|bitmap|data:image/);
  const input=rows(sheet);
  assert.deepEqual(input.map(r=>r.values.hierarchyCode),['1','1.1','1.1.1','1.1.1.1','1.1.2','1.2']);
  const denied=plan(state,input,{hierarchyConfirmed:false});
  assert.equal(denied.ok,false);
  assert.ok(denied.errors.some(e=>e.code==='HIERARCHY_CONFIRM_REQUIRED'));
  assert.throws(()=>M.apply(state,denied),/PLAN_INVALID/);
  assert.equal(M.buildPlan(state,rows(sheet,'tasks'),{target:'tasks'}).ok,false);
  const preview=plan(state,input);
  assert.equal(preview.ok,true,JSON.stringify(preview.errors));
  assert.deepEqual(state,empty());
  const after=M.apply(state,preview);
  const [project]=Object.values(after.projects.byId);
  assert.equal(project.name,'Hal Δ');
  const g=after.ganttV2.byProject[project.id];
  const [phase,nested,task,partial,standalone]=g.rows;
  assert.deepEqual(g.rows.map(r=>r.level),[0,1,2,1,0]);
  assert.equal(phase.type,'summary');
  assert.equal(phase.actualStart,'2027-01-05');
  assert.equal(phase.progress,50);
  assert.match(phase.notes,/2027-01-18/);
  assert.equal(g.sched[phase.id],undefined);
  assert.equal(nested.parentId,phase.id);
  assert.equal(task.parentId,nested.id);
  assert.equal(partial.parentId,phase.id);
  assert.equal(standalone.parentId,undefined);
  assert.equal(task.actualStart,'2027-01-07');
  assert.equal(task.actualEnd,'2027-01-12');
  assert.match(task.notes,/Werkelijke start · 2027-01-07/);
  assert.match(task.notes,/Werkelijk gereed · 2027-01-12/);
  assert.equal(g.sched[task.id].start,'2027-01-08');
  assert.equal(g.sched[task.id].end,'2027-01-11');
  assert.equal(g.sched[task.id].workdays,2);
  assert.equal(task.duration,2);
  assert.equal(task.progress,100);
  assert.equal(task.status,'Gereed');
  assert.equal(partial.progress,1);
  assert.equal(partial.unscheduled,true);
  assert.equal(g.sched[partial.id],undefined);
  assert.equal(standalone.progress,0);
  assert.doesNotMatch(JSON.stringify(after),/PRIVATE-|bitmap|data:image/);
  assert.deepEqual(M.apply(after,preview,{undo:true}),state);
});

test('same-image revisions use project and hierarchy identity and preserve manual edits on unselected fields',()=>{
  const source=sample(),after=apply(empty(),rows(make(source)));
  assert.equal(plan(after,rows(make(source))).operations.length,0);
  const pid=after.projects.order[0],g=after.ganttV2.byProject[pid],task=g.rows[2];
  task.actualStart='2027-01-06';
  source.rows[2].actualStart='2027-01-04';
  source.rows[2].actualEnd='2027-01-13';
  source.name='revised.png';
  const next=rows(make(source));
  const preview=plan(after,next,{mode:'both'});
  assert.equal(preview.ok,true);
  assert.equal(preview.counts.update,1);
  assert.ok(preview.items.find(i=>i.id===task.id).revision.conflicts.includes('actualStart'));
  assert.equal(plan(after,next,{mode:'add'}).operations.length,0);
  const restricted=apply(after,next,{mode:'both',updateFields:['actualEnd']});
  const updated=restricted.ganttV2.byProject[pid].rows[2];
  assert.equal(updated.actualStart,'2027-01-06');
  assert.equal(updated.actualEnd,'2027-01-13');
  assert.deepEqual(restricted.ganttV2.byProject[pid].sched,g.sched);
  const changed=structuredClone(after);
  changed.ganttV2.byProject[pid].rows[2].name='Lokaal';
  assert.throws(()=>M.apply(changed,preview),/IMPORT_CONFLICT/);
});

test('an image cannot silently reuse the current project or attach children to an unselected ancestor',()=>{
  const state=empty(),source=sample(),input=rows(make(source));
  state.projects.order.push('other');
  state.projects.byId.other={id:'other',nr:'Z',name:'Andere hal'};
  const after=apply(state,input,{projectId:'other'});
  assert.equal(after.projects.order.length,2);
  assert.equal(after.ganttV2.byProject.other,undefined);
  input[2].selected=false;
  assert.ok(plan(state,input).errors.some(e=>e.code==='HIERARCHY_PARENT_REQUIRED'));
  const rootSkipped=rows(make(source));
  rootSkipped[0].selected=false;
  assert.equal(plan(state,rootSkipped).ok,false);
  state.projects.byId.other.name=source.project;
  state.projects.byId.second={id:'second',nr:'Y',name:source.project};
  assert.ok(plan(state,rows(make(source))).errors.some(e=>e.code==='PROJECT_AMBIGUOUS'));
  const matched=apply(state,rows(make({...source,projectNr:'Y'})));
  assert.ok(matched.ganttV2.byProject.second);
  assert.equal(matched.ganttV2.byProject.other,undefined);
});

test('image sheet rejects malformed dates, reversed actual dates, invalid levels, blank titles and out-of-range completion',()=>{
  const one=change=>make({...sample(),rows:[{name:'T',level:0,...change}]});
  assert.throws(()=>one({start:'2027-02-29'}),/DATE_INVALID/);
  assert.throws(()=>one({actualStart:'2027-05-02',actualEnd:'2027-05-01'}),/END_BEFORE_START/);
  assert.throws(()=>one({level:2}),/HIERARCHY_PARENT_REQUIRED/);
  assert.throws(()=>one({name:'  '}),/TASK_REQUIRED/);
  assert.throws(()=>make({...sample(),project:' '}),/PROJECT_REQUIRED/);
  assert.throws(()=>make({...sample(),rows:[]}),/SOURCE_LIMIT/);
  for(const progress of [NaN,Infinity,-1,101])assert.throws(()=>one({progress}),/DERIVED_NUMBER_INVALID/);
  const image=one({start:'2027-03-01',actualEnd:'2027-03-08',progress:null});
  const after=apply(empty(),rows(image));
  const g=Object.values(after.ganttV2.byProject)[0],r=g.rows[0];
  assert.equal(r.actualEnd,'2027-03-08');
  assert.equal(g.sched[r.id].start,'2027-03-01');
  assert.equal(g.sched[r.id].end,undefined);
  assert.equal(r.progress,undefined);
});

test('new children on an image revision stay inside the correct phase without moving local work',()=>{
  const source=sample(),state=apply(empty(),rows(make(source)));
  source.rows.splice(3,0,{name:'Afwerken',level:2,start:'2027-01-13',end:'2027-01-14'});
  const next=apply(state,rows(make(source)),{mode:'add'});
  const g=next.ganttV2.byProject[next.projects.order[0]];
  assert.deepEqual(g.rows.map(r=>r.name),['Bouw','Ruwbouw','Montage','Afwerken','Controle','Montage']);
  assert.equal(g.rows[3].parentId,g.rows[1].id);
  assert.equal(plan(next,rows(make(source))).operations.length,0);
});

test('English and German headers and visible actual date labels retain the same mappings',()=>{
  const old=globalThis.CWSLocale;
  try{
    for(const [lang,label] of [['en','Actual start'],['de','Tatsächlicher Anfang']]){
      globalThis.CWSLocale={get:()=>lang};
      const sheet=make(sample());
      assert.deepEqual(M.recognize(sheet).mapping,sheet.visionMapping);
      const state=apply(empty(),rows(sheet));
      assert.ok(state.ganttV2.byProject[state.projects.order[0]].rows[2].notes.includes(label));
    }
  }finally{if(old)globalThis.CWSLocale=old;else delete globalThis.CWSLocale;}
});
