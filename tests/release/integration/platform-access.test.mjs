import test from 'node:test';
import assert from 'node:assert/strict';
import {onRequestPost, onRequestGet} from '../../../functions/api/platform-access.js';
import {onRequestGet as identify} from '../../../functions/api/identity.js';
import {provisionCompany} from '../../../functions/api/_tenancy.js';
import {createMigratedDb} from '../helpers/d1-sqlite.mjs';
import {makeContext, makeRequest} from '../helpers/context.mjs';

const actor='operator@example.test', email='member@example.test', owner='owner@example.test';
const path='http://127.0.0.1/api/platform-access';
const inspect={action:'inspect',product:'planning',id:'customer',version:1,email};
const edit=(view,fields={})=>({...inspect,email:view.email,action:'set',active:!view.active,expectedVersion:view.version,
  requestId:crypto.randomUUID(),reason:'Wijziging op verzoek van de klant',...fields});
async function fixture(t) {
  const db=createMigratedDb();
  t.after(()=>db.close());
  const env={CWS_PLATFORM_ADMIN_EMAILS:actor, CWS_PLATFORM_MATERIAL_ORIGIN:'https://material.test',
    CWS_PLATFORM_WELD_ORIGIN:'https://weld.test', CWS_PLATFORM_MATERIAL_ACCESS_TOKEN:crypto.randomUUID(),
    CWS_PLATFORM_WELD_ACCESS_TOKEN:crypto.randomUUID(), CWS_PLATFORM_MATERIAL_TOKEN:crypto.randomUUID()};
  for(const id of ['p1','p2']){
    await provisionCompany(db,{id,name:id,ownerEmail:owner,status:'active'});
    await db.prepare("INSERT INTO cws_memberships(company_id,email,role,department_ids_json) VALUES(?,?,'afdelingsplanner','[\"Dept\"]')").bind(id,email).run();
  }
  db.sqlite.exec(`INSERT INTO cws_platform_customers VALUES('customer','test','p1','m1','w1',1,CURRENT_TIMESTAMP,'op','registration')`);
  const post=(body,who=actor,headers={})=>onRequestPost(makeContext(db,makeRequest(path,{method:'POST',body,email:who,headers,origin:!headers.Origin}),env));
  const history=(who=actor,suffix='')=>onRequestGet(makeContext(db,makeRequest(path+'?id=customer'+suffix,{email:who}),env));
  const access=async (input=inspect)=>{
    const response=await post(input);
    const data=await response.json();
    assert.equal(response.status,200,JSON.stringify(data));
    assert.equal(response.headers.get('cache-control'),'no-store');
    return data.access;
  };
  const tenant=(id)=>identify(makeContext(db,makeRequest('http://127.0.0.1/api/identity',
    {email,headers:{Cookie:'cws_company='+id}}),env));
  const first=sql=>db.sqlite.prepare(sql).get();
  return {db,env,post,history,access,tenant,first};
}

test('central access is platform-only, same-origin and bound to an existing dossier',async t=>{
  const {post,history,access,first}=await fixture(t);
  const set=edit(await access());
  assert.equal((await post(inspect,owner)).status,403);
  assert.equal((await post(set,owner)).status,403);
  assert.equal((await history(owner)).status,403);
  assert.equal((await post(set,actor,{Origin:'https://other.test'})).status,403);
  assert.equal((await post(set,actor,{Cookie:'cws_support=stale'})).status,403);
  assert.equal((await post(set,actor,{'X-CWS-Identity':email})).status,409);
  for(const patch of [{product:'x'},{actor:owner},{companyId:'p2'},{active:'true'},{reason:' '},{requestId:'bad'},{role:'admin'},{action:'create'}])
    assert.equal((await post({...set,...patch})).status,400);
  assert.equal((await post({...set,email:actor})).status,409);
  assert.equal((await post({...set,version:2})).status,409);
  assert.equal((await post({...set,id:'unknown'})).status,404);
  assert.equal((await post({...set,email:'absent@example.test'})).status,404);
  assert.equal(first('SELECT count(*) n FROM cws_platform_access_requests').n,0);
});

test('revocation survives invitations and repeated sign-in, restoration retains the original role and tenant',async t=>{
  const {db,first,post,access,tenant,history}=await fixture(t);
  const before=await access({...inspect,email:email.toUpperCase()});
  assert.equal((await tenant('p1')).status,200);
  db.sqlite.exec(`INSERT INTO cws_invitations(id,company_id,email,display_name,role,token_hash,expires_at,created_by)
     VALUES('i','p1','member@example.test','test','viewer','hash','2099-01-01','owner');
     INSERT INTO cws_planning_shares(id,company_id,assignment_id,project_id,department_id,email,status,token_hash,
       snapshot_json,fingerprint,state_version,created_by,created_at,expires_at)
     VALUES('share','p1','a','p','d','member@example.test','pending','old','{}','f',1,'admin',CURRENT_TIMESTAMP,'2099-01-01')`);
  const operation=edit(before);
  const [a,b]=await Promise.all([access(operation),access(operation)]);
  assert.deepEqual(a,b);
  assert.equal(a.active,false);
  assert.notEqual(before.version,a.version);
  assert.equal(first('SELECT status FROM cws_invitations').status,'revoked');
  assert.equal(first('SELECT status FROM cws_planning_shares').status,'revoked');
  assert.equal((await tenant('p1')).status,403);
  assert.equal((await tenant('p2')).status,200);
  assert.throws(()=>db.sqlite.exec("UPDATE cws_memberships SET active=1 WHERE company_id='p1' AND email='member@example.test'"),/CWS_PLATFORM_SUSPENDED/);
  assert.throws(()=>db.sqlite.exec("UPDATE cws_memberships SET role='admin' WHERE company_id='p1' AND email='member@example.test'"),/CWS_PLATFORM_SUSPENDED/);
  assert.equal((await post({...operation,reason:'gewijzigd'})).status,409);
  const restored=await access(edit(a));
  assert.equal(restored.active,true);
  assert.equal(restored.role,'afdelingsplanner');
  assert.deepEqual((await (await tenant('p1')).json()).departmentIds,['Dept']);
  assert.deepEqual(await access(operation),a);
  assert.equal((await access()).active,true);
  assert.equal(first('SELECT status FROM cws_planning_shares').status,'revoked');
  const log=(await (await history()).json()).history;
  assert.equal(log.length,2);
  assert.equal(log[0].actor,actor);
  assert.equal(log[0].outcome,'applied');
  assert.equal((await (await history(actor,'&before='+log[0].seq)).json()).history.length,1);
  assert.equal(first("SELECT count(*) n FROM audit_log WHERE action='platform_user_access'").n,2);
  assert.ok(!first("SELECT metadata_json FROM audit_log WHERE action='platform_user_access'").metadata_json.includes(operation.reason));
  assert.throws(()=>db.sqlite.exec('DELETE FROM cws_platform_access_receipts'),/ACCESS_RECORD_IMMUTABLE/);
  assert.throws(()=>db.sqlite.exec("UPDATE cws_platform_access_requests SET reason='rewritten'"),/ACCESS_RECORD_IMMUTABLE/);
});

test('native last administrator, stale version and seat checks roll back the whole request',async t=>{
  const {db,first,post,access}=await fixture(t);
  const disable=edit(await access());
  assert.equal((await (await post(edit(await access({...inspect,email:owner})))).json()).code,'LAST_ADMIN_REQUIRED');
  db.sqlite.exec("UPDATE cws_memberships SET role='viewer' WHERE email='member@example.test'");
  assert.equal((await post(disable)).status,409);
  const disabled=await access(edit(await access()));
  db.sqlite.exec("UPDATE cws_companies SET seat_limit=1 WHERE id='p1'");
  assert.equal((await (await post(edit(disabled))).json()).code,'SEAT_LIMIT_REACHED');
  assert.equal(first('SELECT count(*) n FROM cws_platform_access_requests').n,1);
  assert.equal((await access()).active,false);
});

test('legacy internal membership cannot silently reactivate after sync',async t=>{
  const {db,access,tenant}=await fixture(t);
  db.sqlite.exec(`UPDATE cws_platform_customers SET planning_id='internal',version=2;
    INSERT INTO app_users(email,display_name,role) VALUES('member@example.test','Test','viewer')`);
  assert.equal((await tenant('internal')).status,200);
  const before=await access({...inspect,version:2});
  const after=await access(edit(before,{version:2}));
  assert.equal((await tenant('internal')).status,403);
  assert.equal((await access({...inspect,version:2})).active,false);
  await access(edit(after,{version:2}));
  assert.equal((await tenant('internal')).status,200);
});

for (const product of ['material','weld']) test(product+' uses only the linked tenant, dedicated key and whitelisted response',async t=>{
  const {env,access,history,post}=await fixture(t);
  const companyId=product==='material'?'m1':'w1';
  const calls=[];
  t.mock.method(globalThis,'fetch',async (url,options)=>{
    const body=JSON.parse(options.body);
    calls.push(body);
    assert.equal(url,product==='material'?'https://material.test/api/platform/customer-access':'https://weld.test/api/v1/platform/customer-access');
    assert.equal(options.headers.Authorization,'Bearer '+env['CWS_PLATFORM_'+product.toUpperCase()+'_ACCESS_TOKEN']);
    assert.equal(options.redirect,'manual');
    assert.equal(body.companyId,companyId);
    assert.equal(body.email,email);
    assert.equal(body.actor,body.action==='set'?actor:undefined);
    return Response.json({companyId,email,role:'viewer',version:'v'+calls.length,active:body.active??true,requestId:body.requestId,private:'hidden'});
  });
  const first=await access({...inspect,product});
  assert.equal(first.private,undefined);
  const request=edit(first,{product});
  const result=await access(request);
  assert.equal(result.active,false);
  assert.deepEqual(await access(request),result);
  assert.equal((await post({...request,active:true})).status,409);
  assert.equal(calls.length,2);
  assert.equal((await (await history()).json()).history[0].companyId,companyId);
});

test('uncertain delivery never reports success and can be reconciled with the original operation',async t=>{
  const {post,history,access,env}=await fixture(t);
  const command=edit({email,version:'v1',active:true},{product:'material'});
  t.mock.method(console,'error',()=>{});
  const calls=[];
  t.mock.method(globalThis,'fetch',async (url,options)=>{
    const body=JSON.parse(options.body);
    calls.push(body);
    const reply={companyId:'m1',email,active:false,role:'viewer',requestId:command.requestId,version:'v2'};
    if(calls.length===1)throw new Error('timeout');
    if(calls.length===2)return Response.redirect('https://invalid.test');
    if(calls.length===3)return Response.json({...reply,companyId:'m2'});
    if(calls.length===4)return Response.json({...reply,requestId:'other'});
    return Response.json(reply);
  });
  for(let n=0;n<4;n++)assert.equal((await post(command)).status,503);
  assert.equal((await (await history()).json()).history[0].outcome,'unconfirmed');
  const resume={action:'resume',id:'customer',version:1,requestId:command.requestId};
  assert.equal((await post({...resume,active:true})).status,400);
  assert.equal((await post({...resume,id:'other'})).status,404);
  env.CWS_PLATFORM_ADMIN_EMAILS='operator@example.test,other@example.test';
  assert.equal((await post(resume,'other@example.test')).status,404);
  assert.equal((await access(resume)).active,false);
  assert.deepEqual(await access(resume),await access(command));
  assert.equal((await (await history()).json()).history[0].outcome,'applied');
  assert.ok(calls.every(call=>call.requestId===command.requestId));
  env.CWS_PLATFORM_MATERIAL_ACCESS_TOKEN=env.CWS_PLATFORM_MATERIAL_TOKEN;
  assert.equal((await post({...inspect,product:'material'})).status,503);
  assert.equal(calls.length,5);
});

test('a remote refusal is final for this request and never retried as a fresh grant',async t=>{
  const {post,history}=await fixture(t);
  const send=t.mock.method(globalThis,'fetch',async ()=>Response.json({detail:'VERSION_CONFLICT'},{status:409}));
  const request=edit({email,version:'v1',active:true},{product:'weld'});
  for(let n=0;n<2;n++)assert.equal((await post(request)).status,409);
  assert.equal(send.mock.calls.length,1);
  assert.equal((await (await history()).json()).history[0].outcome,'rejected');
});
