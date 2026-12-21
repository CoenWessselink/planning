import assert from 'node:assert/strict';
import test from 'node:test';
import {DEFAULT_STATE_JSON} from '../../../functions/api/_shared.js';
import {onRequestGet as identity} from '../../../functions/api/identity.js';
import {onRequestGet as get,onRequestPut as put} from '../../../functions/api/state.js';
import {writeStateCAS,readActiveState} from '../../../functions/api/_state_storage.js';
import {createMigratedDb} from '../helpers/d1-sqlite.mjs';
import {makeContext,makeRequest,jsonBody} from '../helpers/context.mjs';

const origin='http://127.0.0.1/api/',email='admin@example.test',viewer='read@example.test';
const context=(db,path,options)=>makeContext(db,makeRequest(origin+path,options));
const read=(db,user=email)=>get(context(db,'state?payload=raw-state',{email:user})).then(jsonBody);
const save=(db,state,baseVersion)=>put(context(db,'state',{method:'PUT',body:{state,baseVersion}}));
const model=globalThis.CWS_ProjectLifecycleModel;

async function setup(t){
  const db=createMigratedDb();t.after(()=>db.close());
  await identity(context(db,'identity'));
  const state=JSON.parse(DEFAULT_STATE_JSON);
  state.projects={order:['A','B'],byId:{A:{id:'A',name:'Private archive',nr:'34'},B:{id:'B',name:'Keep',nr:'35'}},deptHours:[]};
  state.ganttV2.byProject.A={rows:[{id:'Task',type:'task',name:'Archived task',department:'Shop'}],sched:{}};
  state.transport={trips:[{id:'trip',projectId:'A',date:'2026-10-12'}]};
  assert.equal((await save(db,state,1)).status,200);
  return db;
}

test('R15 server assigns deletion time, protects archived data, and accepts a valid full restore',async t=>{
  const db=await setup(t),state=await read(db);
  model.remove(state,'A','untrusted');
  state.projectTrash.A.deletedAt='2099-12-01T00:00:00Z';
  const start=Date.now();
  assert.equal((await save(db,state,2)).status,200);
  const first=(await read(db)).projectTrash.A;
  assert.equal(first.deletedBy,email);
  assert.ok(Date.parse(first.deletedAt)>=start&&Date.parse(first.deletedAt)<=Date.now());
  assert.equal(model.deadline(first)-Date.parse(first.deletedAt),30*86400000);
  state.projectTrash.A.project.name='Attempted replacement';
  assert.equal((await save(db,state,3)).status,200);
  assert.deepEqual((await read(db)).projectTrash.A,first);
  delete state.projectTrash;
  assert.equal((await save(db,state,4)).status,200);
  await db.prepare("INSERT INTO cws_memberships(company_id,email,display_name,role,active,access_scope) VALUES('internal',?,'Read only','viewer',1,'company')").bind(viewer).run();
  const projection=await read(db,viewer);
  assert.equal(projection.projectTrash,undefined);
  assert.equal(projection.projects.byId.B.name,'Keep');
  assert.equal(JSON.stringify(projection).includes('Private archive'),false);
  const copy=await read(db);
  model.restore(copy,'A');
  assert.equal((await save(db,copy,5)).status,200);
  const saved=await read(db);
  assert.equal(saved.projects.byId.A.name,'Private archive');
  assert.equal(saved.ganttV2.byProject.A.rows[0].name,'Archived task');
  assert.equal(saved.transport.trips[0].id,'trip');
  assert.equal(saved.projectTrash.A,undefined);
});

test('R15 expired trash is withheld from full and chunk reads and a stale restore is rejected atomically',async t=>{
  const db=await setup(t),before=await read(db),expired=structuredClone(before);
  model.remove(expired,'A',email);
  expired.projectTrash.A.deletedAt=new Date(Date.now()-31*86400000).toISOString();
  expired.projectTrash.A.project.notes='private'.repeat(110000);
  const write=await writeStateCAS(db,{state:expired,email,baseVersion:2});
  assert.equal(write.chunked,true);
  const filtered=await read(db);
  assert.equal(filtered.projectTrash.A.expired,true);
  assert.equal(filtered.projectTrash.A.project,undefined);
  assert.equal((await get(context(db,'state?payload=raw-state&chunkIndex=0&version=3'))).status,404);
  const late=await save(db,before,3);
  assert.equal(late.status,409);
  assert.equal((await jsonBody(late)).code,'PROJECT_TRASH_EXPIRED');
  assert.equal((await readActiveState(db)).version,3);
  filtered.projects.byId.B.name='Unrelated edit';
  assert.equal((await save(db,filtered,3)).status,200);
  const next=await readActiveState(db);
  assert.equal(next.state.projectTrash.A.expired,true);
  assert.equal(next.raw.includes('Private archive'),false);
  assert.equal(next.state.projects.byId.B.name,'Unrelated edit');
});
