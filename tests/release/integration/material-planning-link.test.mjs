import test from 'node:test';
import assert from 'node:assert/strict';
import {DEFAULT_STATE_JSON} from '../../../functions/api/_shared.js';
import {onRequestGet as identity} from '../../../functions/api/identity.js';
import {onRequestGet as getState,onRequestPut as putState} from '../../../functions/api/state.js';
import {onRequestPut as putUser} from '../../../functions/api/users.js';
import {onRequestGet as getMaterial,onRequestPost as postMaterial,materialRemote} from '../../../functions/api/material-planning.js';
import {materialStateAuthority,prepareMaterialResourceMapping} from '../../../functions/api/_material_authority.js';
import {createMigratedDb} from '../helpers/d1-sqlite.mjs';
import {makeContext,makeRequest,jsonBody} from '../helpers/context.mjs';

const KEY='fixture-only-planning-link-secret-20261204';
async function setup(t,{futureBooking=false}={}){
  const db=createMigratedDb();t.after(()=>db.close());const calls=[];
  let outage=false;
  const env={CWS_PLANNING_LINK_SECRET:KEY,CWS_MATERIAL_SERVICE:{fetch:async request=>{
    if(outage)throw new Error('simulated unavailable');
    const body=await request.json();calls.push(body);
    const link={id:'material-link',status:'active',version:body.action==='map-resource'?2:1,planningCompanyName:'Own company'};
    return new Response(JSON.stringify({ok:true,link,materialCompanyName:'Materials company',materialCompanyId:'materials-one',projects:[],resources:[],mappings:{projects:[],resources:[]},assets:[],materials:[],reservations:[],permissions:{canEdit:true}}),{headers:{'Content-Type':'application/json'}});
  }}};
  const ctx=(path,options={})=>makeContext(db,makeRequest('http://127.0.0.1'+path,options),env);
  assert.equal((await identity(ctx('/api/identity'))).status,200);
  const state=JSON.parse(DEFAULT_STATE_JSON);
  const future=new Date(Date.now()+10*86400000);
  while([0,6].includes(future.getUTCDay()))future.setUTCDate(future.getUTCDate()+1);
  const date=future.toISOString().slice(0,10);
  state.projects={order:['P1'],byId:{P1:{id:'P1',name:'Own project'}},deptHours:[]};state.settings.tables.departments=[{id:'D1',name:'Production'}];
  state.resources={order:['R1','R2'],byId:{R1:{id:'R1',name:'Lift',type:'machine',planningMode:'unique',quantity:1,dept:'D1'},R2:{id:'R2',name:'Local tool',type:'tool',planningMode:'unique',quantity:1,dept:'D1'}}};
  state.planningAssignments=futureBooking?[{id:'A1',projectId:'P1',date,startTime:'08:00',endTime:'12:00',departmentId:'D1',title:'Work',hours:4,employeeIds:[],resourceBookings:[{resourceId:'R1',quantity:1}],hoursSource:'manual-assignment',releaseStatus:'concept'}]:[];
  const saved=await putState(ctx('/api/state',{method:'PUT',body:{state,baseVersion:1}}));assert.equal(saved.status,200,await saved.clone().text());
  const post=body=>postMaterial(ctx('/api/material-planning',{method:'POST',body}));
  const paired=await post({action:'pair',code:'a'.repeat(48)});assert.equal(paired.status,200,await paired.clone().text());
  return {db,env,ctx,post,calls,date,setOutage:value=>outage=value,read:async()=>jsonBody(await getState(ctx('/api/state?payload=raw-state')))};
}
test('Planning pairs only through its authenticated company and runtime signing secret',async t=>{
  const f=await setup(t);assert.equal(f.calls[0].planningCompanyId,'internal');assert.equal(f.calls[0].actorEmail,'admin@example.test');
  assert.equal(f.calls[0].protocol,'cws-planning-link-v1');assert.equal(f.db.sqlite.prepare('SELECT link_id FROM cws_material_links').get().link_id,'material-link');
  assert.equal(JSON.stringify(f.db.sqlite.prepare('SELECT * FROM cws_material_links').get()).includes(KEY),false);
  const read=await getMaterial(f.ctx('/api/material-planning'));assert.equal(read.status,200);assert.match((await read.json()).materialUrl,/company=materials-one#planning$/);
  const wrongCompany=await postMaterial(f.ctx('/api/material-planning',{method:'POST',headers:{'X-CWS-Company':'other'},body:{action:'pair',code:'a'.repeat(48)}}));assert.equal(wrongCompany.status,409);
  delete f.env.CWS_PLANNING_LINK_SECRET;
  assert.equal((await jsonBody(await getMaterial(f.ctx('/api/material-planning')))).configured,false);
});
test('only current project tasks are selectable by authorised planners',async t=>{
  const f=await setup(t),state=await f.read();
  state.ganttV2={byProject:{P1:{rows:[
    {id:'T1',name:'Assembly',type:'task',notes:'private note'},
    {id:'S',name:'Summary',type:'summary'},{id:'M',type:'task',milestone:true},
    {id:'F',type:'phase'},{id:'gone',type:'task',deleted:true}
  ]}}};
  const saved=await putState(f.ctx('/api/state',{method:'PUT',body:{state,baseVersion:2}}));
  assert.equal(saved.status,200,await saved.clone().text());
  const catalogue=async options=>(await jsonBody(await getMaterial(f.ctx('/api/material-planning',options)))).planning.tasks;
  assert.deepEqual(await catalogue(),[{projectId:'P1',id:'T1',name:'Assembly'}]);
  await putUser(f.ctx('/api/users',{method:'PUT',body:{email:'viewer@example.test',displayName:'Viewer',role:'viewer'}}));
  assert.deepEqual(await catalogue({email:'viewer@example.test'}),[]);
  const before=f.calls.length;
  const booking={action:'save',planningProjectId:'P1',planningResourceId:'R1',resourceType:'asset'};
  for(const sourceTaskId of ['S','M','F','gone','other',null]){
    const response=await f.post({...booking,sourceTaskId});
    assert.equal(response.status,409);
    assert.equal((await response.json()).code,'SOURCE_TASK_INVALID');
  }
  assert.equal(f.calls.length,before);
  assert.equal((await f.post({...booking,sourceTaskId:'T1'})).status,200);
  assert.equal(f.calls.at(-1).input.sourceTaskId,'T1');
});
test('viewer cannot pair or mutate and a mapped resource cannot be booked independently in local state',async t=>{
  const f=await setup(t);
  await putUser(f.ctx('/api/users',{method:'PUT',body:{email:'viewer@example.test',displayName:'Viewer',role:'viewer'}}));
  const before=f.calls.length,denied=await postMaterial(f.ctx('/api/material-planning',{method:'POST',email:'viewer@example.test',body:{action:'pair',code:'a'.repeat(48)}}));assert.equal(denied.status,403);assert.equal(f.calls.length,before);
  const mapped=await f.post({action:'map-resource',planningResourceId:'R1',resourceType:'asset',materialResourceId:'a1',linkVersion:1});assert.equal(mapped.status,200,await mapped.clone().text());
  assert.equal(f.db.sqlite.prepare('SELECT status FROM cws_material_resource_links').get().status,'active');
  const state=await f.read(),next=structuredClone(state);next.planningAssignments.push({id:'A1',projectId:'P1',date:f.date,startTime:'08:00',endTime:'12:00',departmentId:'D1',title:'Work',hours:4,employeeIds:[],resourceBookings:[{resourceId:'R1',quantity:1}],hoursSource:'manual-assignment',releaseStatus:'concept'});
  const response=await putState(f.ctx('/api/state',{method:'PUT',body:{state:next,baseVersion:2}}));assert.equal(response.status,409,await response.clone().text());assert.equal((await response.json()).code,'MATERIAL_LINK_CANONICAL_REQUIRED');
  next.planningAssignments[0].resourceBookings[0].resourceId='R2';const allowed=await putState(f.ctx('/api/state',{method:'PUT',body:{state:next,baseVersion:2}}));assert.equal(allowed.status,200,await allowed.clone().text());
});
test('existing future local bookings block mapping before a remote request is made',async t=>{
  const f=await setup(t,{futureBooking:true}),before=f.calls.length;
  const response=await f.post({action:'map-resource',planningResourceId:'R1',resourceType:'asset',materialResourceId:'a1',linkVersion:1});assert.equal(response.status,409);assert.equal((await response.json()).code,'MATERIAL_LINK_LOCAL_BOOKINGS');assert.equal(f.calls.length,before);
  assert.equal(f.db.sqlite.prepare('SELECT COUNT(*) n FROM cws_material_resource_links').get().n,0);
});
test('uncertain remote mapping keeps the local resource blocked and a successful retry resolves it',async t=>{
  const f=await setup(t);f.setOutage(true);
  const request={action:'map-resource',planningResourceId:'R1',resourceType:'asset',materialResourceId:'a1',linkVersion:1};
  const failed=await f.post(request);assert.equal(failed.status,503);assert.equal(f.db.sqlite.prepare('SELECT status FROM cws_material_resource_links').get().status,'uncertain');
  f.setOutage(false);assert.equal((await f.post(request)).status,200);assert.equal(f.db.sqlite.prepare('SELECT status FROM cws_material_resource_links').get().status,'active');
});
test('state-save authority guard rejects a concurrently changed material mapping',async t=>{
  const f=await setup(t),state=await f.read(),scoped={prepare:f.db.prepare.bind(f.db),batch:f.db.batch.bind(f.db),cwsTenantId:'internal'};
  const guard=await materialStateAuthority(scoped,state,state);
  await prepareMaterialResourceMapping({db:scoped,tenantId:'internal'}, {planningResourceId:'R1',resourceType:'asset',materialResourceId:'a1'});
  await assert.rejects(()=>f.db.batch(guard()),/allowed=1/);
  assert.equal(f.db.sqlite.prepare('SELECT COUNT(*) n FROM cws_material_authority_checks').get().n,0);
});

test('preview targets only the paired Material preview, with no production fallback',async t=>{
  const f=await setup(t);
  const target='https://upgrade-910-integration-r01.cws-materiaal.pages.dev';
  const env={...f.env,CWS_APP_URL:'https://r05-staging.planning-cop.pages.dev',CWS_MATERIAL_ORIGIN:target};
  const calls=[];
  env.CWS_MATERIAL_SERVICE={fetch:async request=>{
    calls.push(request.url);
    assert.ok(request.headers.get('X-CWS-Link-Signature'));
    return Response.json({ok:true,materialCompanyId:'materials-one'});
  }};
  const ctx={tenantId:'internal',company:{name:'Example'},identity:{email:'admin@example.test'},user:{role:'admin'}};
  const send=()=>materialRemote({env},ctx,null,'pair',{code:'a'.repeat(48)});
  const status=await getMaterial(makeContext(f.db,makeRequest('http://127.0.0.1/api/material-planning?mode=status'),env));
  assert.equal((await jsonBody(status)).materialUrl,target+'/app/?company=materials-one#planning');
  assert.equal((await send()).ok,true);
  for(const other of [undefined,'https://www.cws-material.nl','https://cws-materiaal.pages.dev',
    'https://other.cws-materiaal.pages.dev',target+'/app',target+'.example.test']){
    env.CWS_MATERIAL_ORIGIN=other;
    await assert.rejects(send(),{code:'MATERIAL_LINK_ORIGIN_INVALID'});
  }
  env.CWS_APP_URL='https://planning-cop.pages.dev';
  env.CWS_MATERIAL_ORIGIN=target;
  await assert.rejects(send(),{code:'MATERIAL_LINK_ORIGIN_INVALID'});
  assert.deepEqual(calls,Array(2).fill(target+'/api/planning-link/remote'));
});
