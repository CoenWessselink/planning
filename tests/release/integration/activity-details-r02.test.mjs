import test from 'node:test';
import assert from 'node:assert/strict';
import {onRequestGet as identity} from '../../../functions/api/identity.js';
import {onRequestGet as readState,onRequestPut as saveState} from '../../../functions/api/state.js';
import {onRequestGet as getLog,onRequestPost as postLog} from '../../../functions/api/planning/activity-log.js';
import {onRequestPut as putUser} from '../../../functions/api/users.js';
import {createMigratedDb} from '../helpers/d1-sqlite.mjs';
import {makeContext,makeRequest,jsonBody} from '../helpers/context.mjs';
import {dayPlanningB0} from '../helpers/dayplanning-fixture.mjs';
const ctx=(db,path,options={})=>makeContext(db,makeRequest('http://127.0.0.1'+path,options));
const read=db=>readState(ctx(db,'/api/state?payload=raw-state')).then(jsonBody);
const save=(db,state,version)=>saveState(ctx(db,'/api/state',{method:'PUT',body:{state,baseVersion:version}}));
async function setup(t){const db=createMigratedDb();t.after(()=>db.close());await identity(ctx(db,'/api/identity'));const response=await save(db,dayPlanningB0(),1);assert.equal(response.status,200,await response.text());return {db,state:await read(db)};}
test('activity metadata survives actual API save and reload while malicious inputs and foreign dependencies are rejected atomically',async t=>{
  const {db,state}=await setup(t);const row=state.planningAssignments.find(a=>a.id==='N03');
  row.details={documents:[{id:'PDF',label:'Montageplan',url:'https://example.test/montage.pdf'}],checklist:[{id:'CHK',label:'Maatvoering',done:false}],dependencyIds:['N01'],latitude:52.3,longitude:6.7,hourlyRate:75,materialCost:12.5,deadline:'2026-12-14',workflow:{notifyDeadline:true,nextDepartmentId:'PR'}};
  let response=await save(db,state,2);assert.equal(response.status,200,await response.text());const stored=await read(db);assert.deepEqual(stored.planningAssignments.find(a=>a.id==='N03').details,row.details);
  for(const mutation of [d=>d.documents[0].url='javascript:alert(1)',d=>d.hourlyRate=-1,d=>d.latitude=100,d=>d.dependencyIds=['Z01']]){
    const changed=structuredClone(stored);mutation(changed.planningAssignments.find(a=>a.id==='N03').details);response=await save(db,changed,3);assert.ok([400,409].includes(response.status),await response.text());assert.deepEqual(await read(db),stored);
  }
});
test('activity comments use server identity, are idempotent and reject viewers or unknown work packages',async t=>{
  const {db}=await setup(t);const body={id:'N01',text:'Controle op maatvoering',requestId:'test-comment-20261213',actor:'forged@example.test'};
  for(let i=0;i<2;i++){const response=await postLog(ctx(db,'/api/planning/activity-log',{method:'POST',body}));assert.equal(response.status,200,await response.text());}
  const result=await jsonBody(await getLog(ctx(db,'/api/planning/activity-log?id=N01')));assert.equal(result.comments.length,1);assert.equal(result.comments[0].actor,'admin@example.test');assert.equal(result.comments[0].text,body.text);assert.ok(result.comments[0].at);assert.equal(result.historyAllowed,true);
  const created=await putUser(ctx(db,'/api/users',{method:'PUT',body:{email:'reader@example.test',displayName:'Reader',role:'viewer'}}));assert.equal(created.status,200,await created.text());
  assert.equal((await postLog(ctx(db,'/api/planning/activity-log',{email:'reader@example.test',method:'POST',body:{...body,requestId:'test-comment-viewer'}}))).status,403);
  assert.equal((await getLog(ctx(db,'/api/planning/activity-log?id=foreign'))).status,404);
  const visible=await jsonBody(await getLog(ctx(db,'/api/planning/activity-log?id=N01',{email:'reader@example.test'})));assert.equal(visible.historyAllowed,false);assert.deepEqual(visible.history,[]);
});
