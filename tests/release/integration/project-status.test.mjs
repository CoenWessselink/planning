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
