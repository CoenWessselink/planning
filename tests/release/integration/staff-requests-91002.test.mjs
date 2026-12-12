import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_STATE_JSON } from '../../../functions/api/_shared.js';
import { onRequestGet as identity } from '../../../functions/api/identity.js';
import { onRequestPut as putState, onRequestGet as getState } from '../../../functions/api/state.js';
import { onRequestPut as putUser } from '../../../functions/api/users.js';
import { onRequestPost as staff } from '../../../functions/api/staff-requests.js';
import { createMigratedDb } from '../helpers/d1-sqlite.mjs';
import { makeContext, makeRequest } from '../helpers/context.mjs';

const admin='admin@example.test',planner='planner@example.test',viewer='viewer@example.test';
async function setup(t) {
  const db=createMigratedDb();t.after(()=>db.close());
  function req(path,options={}){return makeContext(db,makeRequest('http://127.0.0.1/api/'+path,options));}
  await identity(req('identity'));
  const state=JSON.parse(DEFAULT_STATE_JSON);
  state.projects={order:['P'],byId:{P:{id:'P',name:'Project'}},deptHours:[]};
  const departments=['A','B'].map(id=>({id,name:id,active:true}));
  state.settings.tables.departments=departments;
  state.departments={order:['A','B'],byId:Object.fromEntries(departments.map(d=>[d.id,d]))};
  state.planningAssignments=['A','B'].map(departmentId=>globalThis.CWS_DayPlanningModel.normalize({
    dayPlanningVersion:1,id:'werk '+departmentId,departmentId,title:'Montage',date:'2026-12-07',
    projectId:'P',requiredPeople:2,hours:4,staffPlan:{staffSource:'hire',jobRole:'Monteur'}
  }));
  async function save(version) {
    const response=await putState(req('state',{method:'PUT',body:{state,baseVersion:version}}));
    assert.equal(response.status,200,await response.text());
  }
  await save(1);
  for(const [role,email] of [['afdelingsplanner',planner],['viewer',viewer]]){
    const res=await putUser(req('users',{method:'PUT',body:{email,role,displayName:role,departmentIds:role==='viewer'?[]:['A']}}));
    assert.equal(res.status,200,await res.text());
  }
  const act=async(email,action,options={},status=200)=>{
    const res=await staff(req('staff-requests',{method:'POST',email,headers:{'X-CWS-Company':'internal'},
      body:{action,assignmentId:'werk A',baseVersion:2,revision:0,...options}}));
    const data=await res.json();
    assert.equal(res.status,status,JSON.stringify(data));return data;
  };
  return {db,state,save,act,read:async()=>(await getState(req('state?payload=raw-state'))).json()};
}
test('only an independent admin reviews. A decision does not book capacity or change plan state',async t=>{
  const {act,read}=await setup(t);
  const before=await read();
  assert.equal((await act(planner,'list')).requests.length,1);
  assert.equal((await act(admin,'list')).requests.length,2);
  await act(viewer,'list',{},403);
  await act(planner,'submit',{assignmentId:'werk B'},404);
  const start=await act(planner,'submit',{note:'Twee mensen nodig'});
  assert.equal(start.status,'submitted');
  assert.deepEqual(start.actions,['withdraw']);
  await act(planner,'approve',{revision:1},403);
  await act(admin,'reject',{revision:1},400);
  const reviewed=await act(admin,'approve',{revision:1,note:'Akkoord'});
  assert.equal(reviewed.status,'approved');
  assert.equal(reviewed.history[1].actor,planner);
  assert.equal(reviewed.history[0].note,'Akkoord');
  assert.deepEqual(await read(),before);
  await act(admin,'submit',{assignmentId:'werk B'});
  await act(admin,'approve',{assignmentId:'werk B',revision:1},403);
});
test('a concurrent review commits once, a moved assignment needs a fresh review',async t=>{
  const {act,db,state,save}=await setup(t);
  await act(planner,'submit');
  const results=await Promise.allSettled([act(admin,'approve',{revision:1}),act(admin,'reject',{revision:1,note:'Ontbreekt'})]);
  assert.equal(results.filter(r=>r.status==='fulfilled').length,1);
  assert.match(String(results.find(r=>r.status==='rejected').reason),/STAFF_CONFLICT/);
  assert.equal(db.sqlite.prepare("SELECT COUNT(*) AS n FROM cws_staff_requests").get().n,2);
  state.planningAssignments[0].date='2026-12-08';
  await save(2);
  await act(planner,'read',{},409);
  const fresh=await act(planner,'read',{baseVersion:3});
  assert.equal(fresh.status,'changed');
  assert.deepEqual(fresh.actions,['submit']);
  await act(planner,'submit',{baseVersion:3,revision:2});
  const withdrawn=await act(planner,'withdraw',{baseVersion:3,revision:3});
  assert.equal(withdrawn.status,'withdrawn');
});
test('revoking membership between authorization and storage prevents a decision',async t=>{
  const {act,db}=await setup(t);
  await act(planner,'read');
  const run=db._runBound.bind(db);
  db._runBound=stmt=>{
    if(stmt.sql.includes('INSERT INTO cws_staff_requests'))db.sqlite.prepare(
      "UPDATE cws_memberships SET active=0 WHERE company_id='internal' AND email=?").run(planner);
    return run(stmt);
  };
  await act(planner,'submit',{},409);
  assert.equal(db.sqlite.prepare('SELECT COUNT(*) AS n FROM cws_staff_requests').get().n,0);
});
