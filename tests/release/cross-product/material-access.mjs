import test from 'node:test';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {resolve,sep} from 'node:path';
import {onRequestPost, onRequestGet} from '../../../functions/api/platform-access.js';
import {createMigratedDb} from '../helpers/d1-sqlite.mjs';
import {makeContext, makeRequest} from '../helpers/context.mjs';
const actor='operator@example.test', email='member@example.test', target='http://127.0.0.1/api/platform-access';
const inspect={action:'inspect',product:'material',id:'customer',version:1,email};
const edit=(view)=>({...inspect,action:'set',active:!view.active,expectedVersion:view.version,
  requestId:crypto.randomUUID(),reason:'Wijziging op verzoek van de klant'});
test('Planning central admin invokes actual Material endpoint for isolated access management',async t=>{
  assert.ok(process.env.CWS_MATERIAL_CHECKOUT,'Set CWS_MATERIAL_CHECKOUT to the trusted Material checkout.');
  const root=pathToFileURL(resolve(process.env.CWS_MATERIAL_CHECKOUT)+sep);
  const {handleRequest}=await import(new URL('server/api.mjs',root));
  const {LocalD1,migrate}=await import(new URL('scripts/d1-local.mjs',root));
  const planning=createMigratedDb(), db=new LocalD1();
  t.after(()=>{db.close();planning.close()});
  await migrate(db,new URL('migrations',root));
  const penv={CWS_PLATFORM_ADMIN_EMAILS:actor, CWS_PLATFORM_MATERIAL_ORIGIN:'https://material.test',
    CWS_PLATFORM_MATERIAL_ACCESS_TOKEN:crypto.randomUUID(),CWS_PLATFORM_MATERIAL_TOKEN:crypto.randomUUID()};
  const menv={DB:db,CWS_LOCAL_AUTH_BYPASS:'true',CWS_PLATFORM_READ_TOKEN:penv.CWS_PLATFORM_MATERIAL_TOKEN,
    CWS_PLATFORM_ACCESS_TOKEN:penv.CWS_PLATFORM_MATERIAL_ACCESS_TOKEN};
  for (const id of ['m1','m2']) {
    db.sqlite.prepare(`INSERT INTO companies(id,name,status,contact_email,created_at,updated_at)
      VALUES(?,?,'active','office@example.test',datetime('now'),datetime('now'))`).run(id,id);
    for(const [address,role] of [[email,'operator'],['owner@example.test','admin']])
      db.sqlite.prepare(`INSERT INTO memberships(company_id,email,name,role,created_at,updated_at)
      VALUES(?,?,'Private name',?,datetime('now'),datetime('now'))`).run(id,address,role);
  }
  planning.sqlite.exec(`INSERT INTO cws_platform_customers VALUES('customer','test',NULL,'m1',NULL,1,CURRENT_TIMESTAMP,'op','registration')`);
  let drop=false, calls=0;
  t.mock.method(globalThis,'fetch',async (url,options)=>{
    assert.equal(url,'https://material.test/api/platform/customer-access');
    calls++;
    const response=await handleRequest({request:new Request(url,options),env:menv});
    if(drop){drop=false;throw new Error('dropped response');}
    return response;
  });
  const post=body=>onRequestPost(makeContext(planning,makeRequest(target,{method:'POST',body,email:actor}),penv));
  const check=async (body,status=200)=>{
    const res=await post(body),data=await res.json();
    assert.equal(res.status,status,JSON.stringify(data));
    return data.access;
  };
  const tenant=id=>handleRequest({env:menv,request:makeRequest('http://127.0.0.1/api/dashboard',{email,headers:{'X-CWS-Company':id}})});
  const profile=await check(inspect);
  assert.equal(profile.role,'operator');
  const op=edit(profile);
  drop=true;await check(op,503);
  assert.equal((await tenant('m1')).status,403);
  assert.equal((await tenant('m2')).status,200);
  const revoked=await check(op);
  assert.equal(revoked.active,false);
  assert.deepEqual(await check(op),revoked);
  assert.equal(calls,3);
  assert.equal((await check(edit(revoked))).active,true);
  assert.equal((await tenant('m1')).status,200);
  await check(edit(profile),409);
  await check({...inspect,email:'missing@example.test'},404);
  const log=(await (await onRequestGet(makeContext(planning,makeRequest(target+'?id=customer',{email:actor}),penv))).json()).history;
  assert.deepEqual(log.map(r=>r.outcome),['rejected','applied','applied']);
  assert.equal(db.sqlite.prepare("SELECT COUNT(*) n FROM audit_log WHERE action='platform_membership_access'").get().n,2);
});
