import test from 'node:test';
import assert from 'node:assert/strict';
import {DEFAULT_STATE_JSON} from '../../../functions/api/_shared.js';
import {onRequestGet as getIdentity} from '../../../functions/api/identity.js';
import {onRequestPut as putState} from '../../../functions/api/state.js';
import {onRequestPost as saveGantt} from '../../../functions/api/gantt-save.js';
import {readActiveState} from '../../../functions/api/_state_storage.js';
import {createMigratedDb} from '../helpers/d1-sqlite.mjs';
import {makeContext,makeRequest} from '../helpers/context.mjs';

test('full-state and direct Gantt saves round-trip shapes through D1 without changing schedule or historical rows',async t=>{
  const db=createMigratedDb();t.after(()=>db.close());await getIdentity(makeContext(db,makeRequest('http://127.0.0.1/api/identity')));
  const state=JSON.parse(DEFAULT_STATE_JSON);
  state.projects={order:['P'],byId:{P:{id:'P',name:'Balkvormen',status:'Ingepland'}},deptHours:[]};
  const model={rows:[
    {id:'F',name:'Fase',type:'summary',level:0,barShape:'capsule'},
    {id:'T1',name:'Rechte balk',type:'task',level:1,parent:'F',barShape:'rectangle',hours:8},
    {id:'T2',name:'Capsule',type:'task',level:1,parent:'F',barShape:'capsule',predecessor:'T1FS'},
    {id:'T3',name:'Legacy',type:'task',level:1,parent:'F'},
    {id:'M',name:'Mijlpaal',type:'task',level:1,parent:'F',milestone:true,barShape:'rectangle'}
  ],sched:{T1:{start:'2026-12-01',end:'2026-12-03'},T2:{start:'2026-12-04',end:'2026-12-04'},T3:{start:'2026-12-07',end:'2026-12-08'},M:{start:'2026-12-08',end:'2026-12-08'}},revisions:[{id:'R1',snapshot:{rows:[{id:'T1',barShape:'rounded'},{id:'OLD'}]}}]};
  state.ganttV2.byProject={P:structuredClone(model)};
  state.templates={taskSets:[{id:'default',name:'Standaard',phases:[{id:'F',name:'Fase',tasks:[{id:'T1',name:'Taak',barShape:'capsule'},{id:'OLD',name:'Bestaand'}]}]}]};
  let response=await putState(makeContext(db,makeRequest('http://127.0.0.1/api/state',{method:'PUT',body:{state,baseVersion:1}})));
  assert.equal(response.status,200,await response.clone().text());
  let saved=await readActiveState(db);
  assert.deepEqual(saved.state.ganttV2.byProject.P.rows,model.rows);assert.deepEqual(saved.state.ganttV2.byProject.P.sched,model.sched);
  assert.deepEqual(saved.state.templates,state.templates);
  const edited=structuredClone(model);edited.rows[1].barShape='capsule';edited.rows[2].barShape='unknown';
  response=await saveGantt(makeContext(db,makeRequest('http://127.0.0.1/api/gantt-save',{method:'POST',body:{projectId:'P',model:edited,baseVersion:saved.activeVersion}})));
  assert.equal(response.status,200,await response.clone().text());saved=await readActiveState(db);
  const stored=saved.state.ganttV2.byProject.P;
  assert.equal(stored.rows[1].barShape,'capsule');assert.equal(stored.rows[2].barShape,'rounded');assert.equal(Object.hasOwn(stored.rows[3],'barShape'),false);
  assert.equal(stored.rows[0].type,'summary');assert.equal(stored.rows[4].milestone,true);
  assert.equal(stored.rows[1].hours,8);assert.equal(stored.rows[2].predecessor,'T1FS');
  assert.deepEqual(stored.sched,model.sched);assert.deepEqual(stored.revisions[0].snapshot.rows,model.revisions[0].snapshot.rows);
  assert.equal(edited.rows[2].barShape,'unknown','API normalization does not mutate caller');
  const previous=await db.prepare('SELECT state_json FROM app_state_commits WHERE version=2').first();
  assert.equal(JSON.parse(previous.state_json).ganttV2.byProject.P.rows[1].barShape,'rectangle','earlier committed version remains unchanged');
});
