import test from 'node:test';
import assert from 'node:assert/strict';
import {DEFAULT_STATE_JSON} from '../../../functions/api/_shared.js';
import {onRequestGet as getIdentity} from '../../../functions/api/identity.js';
import {onRequestPut as putState} from '../../../functions/api/state.js';
import {onRequestPost as saveGantt} from '../../../functions/api/gantt-save.js';
import {readActiveState} from '../../../functions/api/_state_storage.js';
import {createMigratedDb} from '../helpers/d1-sqlite.mjs';
import {makeContext,makeRequest} from '../helpers/context.mjs';

test('state saves and direct Gantt saves share project status normalization and preserve manual completion after reload',async t=>{
  const db=createMigratedDb();t.after(()=>db.close());await getIdentity(makeContext(db,makeRequest('http://127.0.0.1/api/identity')));
  const state=JSON.parse(DEFAULT_STATE_JSON);state.projects={order:['NEW','OLD','DONE'],byId:{NEW:{id:'NEW',status:'Te plannen'},OLD:{id:'OLD',status:'In uitvoering'},DONE:{id:'DONE',status:'Gereed'}},deptHours:[]};state.ganttV2.byProject={OLD:{rows:[],sched:{}},DONE:{rows:[],sched:{}}};
  let response=await putState(makeContext(db,makeRequest('http://127.0.0.1/api/state',{method:'PUT',body:{state,baseVersion:1}})));assert.equal(response.status,200,await response.clone().text());
  let saved=await readActiveState(db);assert.equal(saved.state.projects.byId.NEW.status,'In te plannen');assert.equal(saved.state.projects.byId.OLD.status,'In te plannen');assert.equal(saved.state.projects.byId.DONE.status,'Gereed');
  const model={rows:[{id:'F1',type:'summary',name:'Engineering'},{id:'T1',type:'task',name:'Tekenen',status:'In uitvoering',progress:30}],sched:{T1:{start:'2026-12-01',end:'2026-12-02'}}};
  for(const projectId of ['NEW','DONE']){
    response=await saveGantt(makeContext(db,makeRequest('http://127.0.0.1/api/gantt-save',{method:'POST',body:{projectId,model,baseVersion:saved.activeVersion}})));assert.equal(response.status,200,await response.clone().text());saved=await readActiveState(db);
  }
  assert.equal(saved.state.projects.byId.NEW.status,'Ingepland');assert.equal(saved.state.projects.byId.DONE.status,'Gereed');assert.equal(saved.state.ganttV2.byProject.DONE.rows[1].status,'In uitvoering');assert.equal(saved.state.ganttV2.byProject.DONE.rows[1].progress,30);
});

test('legacy saved preview flag is reconciled on full-state persistence, while an uncommitted preview stays pending',async t=>{
  const db=createMigratedDb();t.after(()=>db.close());await getIdentity(makeContext(db,makeRequest('http://127.0.0.1/api/identity')));
  const state=JSON.parse(DEFAULT_STATE_JSON);
  const rows=[{id:'F1',type:'summary',name:'Fase 1'},{id:'T1',type:'task',name:'Productie',parent:'F1',progress:30}];
  const live={rows,sched:{T1:{start:'2026-11-23',end:'2026-11-27',workdays:5,explicitRange:true}},_previewOnly:true,revisions:[]};
  state.projects={order:['LIVE','PREVIEW','DONE','EMPTY'],byId:Object.fromEntries(['LIVE','PREVIEW','DONE','EMPTY'].map(id=>[id,{id,status:id==='DONE'?'Gereed':'In te plannen'}])),deptHours:[]};
  state.ganttV2.byProject={LIVE:structuredClone(live),DONE:structuredClone(live),PREVIEW:{rows:structuredClone(rows),sched:{T1:{start:'2026-11-23',end:'2026-11-27'}},_previewOnly:true}};
  const before=JSON.stringify(state);
  const response=await putState(makeContext(db,makeRequest('http://127.0.0.1/api/state',{method:'PUT',body:{state,baseVersion:1}})));assert.equal(response.status,200,await response.clone().text());
  const saved=await readActiveState(db);
  assert.equal(saved.state.projects.byId.LIVE.status,'Ingepland');assert.equal(saved.state.projects.byId.DONE.status,'Gereed');
  assert.equal(saved.state.projects.byId.PREVIEW.status,'In te plannen');assert.equal(saved.state.projects.byId.EMPTY.status,'In te plannen');
  assert.deepEqual(saved.state.ganttV2.byProject,state.ganttV2.byProject,'status reconciliation does not rewrite models or dates');
  assert.equal(JSON.stringify(state),before,'request data remains detached');
});

test('an explicit direct Gantt save clears only its live preview flag and persists the project as planned',async t=>{
  const db=createMigratedDb();t.after(()=>db.close());await getIdentity(makeContext(db,makeRequest('http://127.0.0.1/api/identity')));
  const state=JSON.parse(DEFAULT_STATE_JSON);state.projects={order:['P'],byId:{P:{id:'P',status:'In te plannen'}},deptHours:[]};
  let response=await putState(makeContext(db,makeRequest('http://127.0.0.1/api/state',{method:'PUT',body:{state,baseVersion:1}})));assert.equal(response.status,200);
  let saved=await readActiveState(db);
  const model={_previewOnly:true,rows:[{id:'F1',type:'summary',name:'Engineering'},{id:'T1',type:'task',name:'Tekenen'}],sched:{T1:{start:'2026-12-01',end:'2026-12-02'}},revisions:[{id:'HISTORY',snapshot:{_previewOnly:true,rows:[{id:'OLD',type:'summary'}]}}]};
  response=await saveGantt(makeContext(db,makeRequest('http://127.0.0.1/api/gantt-save',{method:'POST',body:{projectId:'P',model,baseVersion:saved.activeVersion}})));assert.equal(response.status,200,await response.clone().text());
  saved=await readActiveState(db);assert.equal(saved.state.projects.byId.P.status,'Ingepland');
  assert.equal(Object.hasOwn(saved.state.ganttV2.byProject.P,'_previewOnly'),false);
  assert.equal(saved.state.ganttV2.byProject.P.revisions[0].snapshot._previewOnly,true,'historical snapshot is not promoted');
  assert.deepEqual(saved.state.ganttV2.byProject.P.rows,model.rows);assert.deepEqual(saved.state.ganttV2.byProject.P.sched,model.sched);
  assert.equal(model._previewOnly,true,'caller remains detached');

  // An older open client can resend the stale flag and stale pending status
  // with the latest CAS version. Explicit dates must keep the status stable.
  const stale=structuredClone(saved.state);stale.projects.byId.P.status='In te plannen';
  stale.ganttV2.byProject.P._previewOnly=true;stale.ganttV2.byProject.P.sched.T1.explicitRange=true;
  response=await putState(makeContext(db,makeRequest('http://127.0.0.1/api/state',{method:'PUT',body:{state:stale,baseVersion:saved.activeVersion}})));assert.equal(response.status,200,await response.clone().text());
  saved=await readActiveState(db);assert.equal(saved.state.projects.byId.P.status,'Ingepland');
  assert.deepEqual(saved.state.ganttV2.byProject.P.sched,stale.ganttV2.byProject.P.sched,'a stale flag never changes the schedule');
});
