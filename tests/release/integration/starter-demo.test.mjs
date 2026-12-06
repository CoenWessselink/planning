import assert from 'node:assert/strict';
import test from 'node:test';
import { createMigratedDb } from '../helpers/d1-sqlite.mjs';
import { makeContext,makeRequest } from '../helpers/context.mjs';
import { createStarterDemo } from '../../../functions/api/_starter_demo.js';
import { DEFAULT_STATE_JSON } from '../../../functions/api/_shared.js';
import { scopedDatabase } from '../../../functions/api/_tenancy.js';
import { writeStateCAS } from '../../../functions/api/_state_storage.js';
import * as companies from '../../../functions/api/companies.js';
import * as platform from '../../../functions/api/platform.js';
import * as invitations from '../../../functions/api/invitations.js';
import * as stateApi from '../../../functions/api/state.js';

const owner='starter-owner@example.test',admin='starter-platform@example.test';
function fixture(t) {
  const db=createMigratedDb();t.after(()=>db.close());
  t.mock.method(globalThis,'fetch',()=>{throw new Error('No external network in starter demo tests');});
  return db;
}
function context(db,path,{email=owner,companyId='',method='GET',body}={}) {
  return makeContext(db,makeRequest('http://127.0.0.1'+path,{email,method,body,headers:companyId?{Cookie:'cws_company='+companyId,'X-CWS-Company':companyId}:{}}),{CWS_SIGNUP_ENABLED:'true',CWS_PLATFORM_ADMIN_EMAILS:admin,CWS_BOOTSTRAP_ADMIN_EMAIL:'legacy@example.test'});
}
async function post(handler,db,path,body,opts={}) {const response=await handler(context(db,path,{...opts,method:'POST',body}));return {status:response.status,...await response.json()};}
function stored(db,id) {return db.sqlite.prepare("SELECT state_json FROM app_state WHERE tenant_id=? AND state_key='main'").get(id)?.state_json;}
function noFinancialRecords(db) {for(const table of ['cws_billing_orders','cws_billing_invoices','cws_billing_subscriptions'])assert.equal(db.sqlite.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get().n,0,table);}

test('starter examples have coherent references, no contact addresses and dates in the local current week',()=>{
  // Sunday UTC is already Monday in the Netherlands, including an ISO year boundary.
  for(const [locale,projectName] of [['nl','Voorbeeldproject · bedrijfshal'],['en','Example project · workshop'],['de','Beispielprojekt · Werkhalle']]) {
    const {state,metadata}=createStarterDemo({locale,now:new Date('2027-01-03T23:30:00Z')});
    assert.equal(metadata.anchor,'2027-01-04');assert.deepEqual(state.ui.week,{year:2027,week:1});
    assert.equal(state.projects.order.length,1);const id=state.projects.order[0];
    assert.equal(state.projects.byId[id].name,projectName);assert.equal(state.projects.byId[id].isDemo,true);
    const gantt=state.ganttV2.byProject[id],tasks=gantt.rows.filter(r=>r.type==='task'&&!r.milestone);
    assert.equal(tasks.length,3);assert.equal(tasks.reduce((sum,t)=>sum+t.hours,0),56);
    for(const task of tasks) {
      assert.ok(state.departments.byId[task.department]);assert.ok(state.resources.byId[task.resourceId]);
      assert.ok(gantt.rows.some(r=>r.id===task.parentId&&r.type==='summary'));
      assert.ok(gantt.sched[task.id].start>=metadata.anchor);assert.ok(gantt.sched[task.id].end>=gantt.sched[task.id].start);
    }
    assert.equal(state.resources.order.length,5);
    assert.ok(Object.values(state.resources.byId).every(r=>r.isDemo&&!r.email));
    assert.equal(state.transport.trips.length,0);assert.equal(state.company,undefined,'never replace the actual company brand');
  }
});

test('self-service creation seeds once; retry and another member never recreate or overwrite data',async t=>{
  const db=fixture(t),body={action:'create',name:'Eigen startbedrijf',requestId:crypto.randomUUID(),language:'de'};
  const first=await post(companies.onRequestPost,db,'/api/companies',body);
  assert.equal(first.status,201);assert.equal(first.company.status,'pending');
  assert.equal(first.company.starterDemo.language,'de');assert.equal(first.company.settings._starterDemo,undefined);
  const id=first.company.id,initial=stored(db,id),seed=JSON.parse(initial);
  assert.equal(seed.projects.byId['CWS-DEMO-P1'].name,'Beispielprojekt · Werkhalle');
  seed.projects.byId['CWS-DEMO-P1'].name='Eigen wijziging behouden';
  await writeStateCAS(scopedDatabase(db,id),{state:seed,baseVersion:1,email:owner});const changed=stored(db,id);
  const retry=await post(companies.onRequestPost,db,'/api/companies',body);
  assert.equal(retry.company.id,id);assert.equal(stored(db,id),changed);
  db.sqlite.prepare("UPDATE cws_companies SET status='active' WHERE id=?").run(id);
  db.sqlite.prepare("INSERT INTO cws_memberships(company_id,email,display_name,role) VALUES(?,?,?,'viewer')").run(id,'colleague@example.test','Collega');
  const read=await stateApi.onRequestGet(context(db,'/api/state',{companyId:id,email:'colleague@example.test'}));
  assert.equal(read.status,200);assert.equal(JSON.parse((await read.json()).stateJson).projects.byId['CWS-DEMO-P1'].name,'Eigen wijziging behouden');
  assert.equal(stored(db,id),changed);assert.equal(db.sqlite.prepare('SELECT COUNT(*) AS n FROM cws_invitations').get().n,0);
  assert.equal(db.sqlite.prepare('SELECT COUNT(*) AS n FROM cws_memberships WHERE company_id=?').get(id).n,2);
  noFinancialRecords(db);
});

test('explicit empty start stays empty and invalid choices create no workspace',async t=>{
  const db=fixture(t);
  const empty=await post(companies.onRequestPost,db,'/api/companies',{action:'create',name:'Bewust leeg',starterDemo:false});
  assert.equal(empty.status,201);assert.equal(empty.company.starterDemo,null);assert.equal(stored(db,empty.company.id),DEFAULT_STATE_JSON);
  const count=db.sqlite.prepare('SELECT COUNT(*) AS n FROM cws_companies').get().n;
  const invalid=await post(companies.onRequestPost,db,'/api/companies',{action:'create',name:'Ongeldig',starterDemo:'yes'});
  assert.equal(invalid.status,400);assert.equal(invalid.code,'STARTER_DEMO_INVALID');
  assert.equal(db.sqlite.prepare('SELECT COUNT(*) AS n FROM cws_companies').get().n,count);
});

test('platform grants manual access only after the intended owner accepts, with demo and no payment',async t=>{
  const db=fixture(t),body={name:'Handmatig startbedrijf',ownerEmail:owner,ownerName:'Eerste beheerder',inviteOwner:true,status:'active',requestId:crypto.randomUUID(),language:'en'};
  const denied=await post(platform.onRequestPost,db,'/api/platform',body);
  assert.equal(denied.status,403);assert.equal(denied.code,'PLATFORM_ADMIN_REQUIRED');
  const first=await post(platform.onRequestPost,db,'/api/platform',body,{email:admin});
  assert.equal(first.status,201);assert.equal(first.emailSent,false);const id=first.company.id,before=stored(db,id);
  assert.equal(first.company.status,'active');assert.notEqual(first.company.billingStatus,'paid');assert.equal(first.company.accessUntil,null);
  assert.equal((await stateApi.onRequestGet(context(db,'/api/state',{companyId:id}))).status,403);
  const token=new URL(first.inviteUrl).searchParams.get('token');
  const wrong=await post(invitations.onRequestPost,db,'/api/invitations',{action:'accept',token},{email:'someone-else@example.test'});
  assert.equal(wrong.status,404,'a different identity cannot discover or accept the invitation');
  const accepted=await post(invitations.onRequestPost,db,'/api/invitations',{action:'accept',token});
  assert.equal(accepted.status,200);
  const read=await stateApi.onRequestGet(context(db,'/api/state',{companyId:id}));assert.equal(read.status,200);
  assert.equal(JSON.parse((await read.json()).stateJson).projects.byId['CWS-DEMO-P1'].name,'Example project · workshop');
  const repeated=await post(platform.onRequestPost,db,'/api/platform',body,{email:admin});assert.equal(repeated.status,200);assert.equal(stored(db,id),before);
  noFinancialRecords(db);
});

test('company and starter data roll back together when provisioning fails',async t=>{
  const db=fixture(t),requestId=crypto.randomUUID(),id='co_'+requestId.replace(/-/g,'');db.failBatchAt=2;
  const result=await post(companies.onRequestPost,db,'/api/companies',{action:'create',name:'Mislukte aanleg',requestId});
  assert.equal(result.status,500);
  assert.equal(db.sqlite.prepare('SELECT COUNT(*) AS n FROM cws_companies WHERE id=?').get(id).n,0);
  assert.equal(db.sqlite.prepare('SELECT COUNT(*) AS n FROM cws_memberships WHERE company_id=?').get(id).n,0);
  assert.equal(stored(db,id),undefined);
});
