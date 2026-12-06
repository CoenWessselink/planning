import assert from 'node:assert/strict';
import test from 'node:test';
import { createMigratedDb } from '../helpers/d1-sqlite.mjs';
import { ENVIRONMENTS } from '../../../scripts/build-release.mjs';
import { DEFAULT_STATE_JSON } from '../../../functions/api/_shared.js';
import { provisionCompany, scopedDatabase } from '../../../functions/api/_tenancy.js';
import { writeStateCAS } from '../../../functions/api/_state_storage.js';
import { saveSettings, webhookToken } from '../../../functions/api/_billing.js';
import * as companiesApi from '../../../functions/api/companies.js';
import * as companyApi from '../../../functions/api/company.js';
import * as stateApi from '../../../functions/api/state.js';
import * as filesApi from '../../../functions/api/files.js';
import * as platformApi from '../../../functions/api/platform.js';
import { onRequestGet as billingProfile } from '../../../functions/api/billing/profile.js';
import { onRequestPost as checkout } from '../../../functions/api/billing/checkout.js';
import { onRequestPost as webhook } from '../../../functions/api/billing/webhook.js';

// Every application request below crosses the real production JWT verifier.
// Only the trusted certificate endpoint and an optional payment fixture are
// replaced; no local-auth bypass, real login, mail or payment is used.
const issuer='https://customer-onboarding-test.cloudflareaccess.com';
const origin='https://app.example.test';
const customer='new-customer@example.test';
const platformAdmin='platform-owner@example.test';
const otherOwner='other-owner@example.test';
const legacyOwner='legacy-owner@example.test';
const foreignId='existing_other_company';
const keyPair=await crypto.subtle.generateKey({name:'RSASSA-PKCS1-v1_5',modulusLength:2048,publicExponent:new Uint8Array([1,0,1]),hash:'SHA-256'},true,['sign','verify']);
const publicKey={...await crypto.subtle.exportKey('jwk',keyPair.publicKey),kid:'customer-onboarding-fixture',alg:'RS256',use:'sig'};
const encode=value=>Buffer.from(JSON.stringify(value)).toString('base64url');

async function signedToken(email=customer,claims={}){
  const now=Math.floor(Date.now()/1000);
  const payload={type:'app',iss:issuer,aud:[ENVIRONMENTS.production.accessAudience],email,sub:'fixture-'+email,iat:now-5,nbf:now-5,exp:now+300,...claims};
  const input=encode({alg:'RS256',kid:publicKey.kid})+'.'+encode(payload);
  const signature=await crypto.subtle.sign('RSASSA-PKCS1-v1_5',keyPair.privateKey,new TextEncoder().encode(input));
  return input+'.'+Buffer.from(signature).toString('base64url');
}

function snapshot(db){
  const tables=db.sqlite.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name").all();
  return Object.fromEntries(tables.map(({name})=>[name,db.sqlite.prepare(`SELECT * FROM "${name}"`).all().map(row=>JSON.stringify(row)).sort()]));
}
function assertExistingRowsUnchanged(before,db){
  const after=snapshot(db);
  for(const [table,rows]of Object.entries(before)){
    const remaining=new Set(after[table]);
    for(const row of rows)assert.ok(remaining.has(row),'existing row changed in '+table);
  }
}
function companyId(requestId){return 'co_'+requestId.replace(/-/g,'');}
function createBody(extra={}){return{action:'create',name:'Nieuw klantbedrijf',displayName:'Nieuwe klant',requestId:crypto.randomUUID(),...extra};}

async function fixture(t,{provider}={}){
  const db=createMigratedDb();
  t.after(()=>db.close());
  t.mock.method(globalThis,'fetch',async(input,init={})=>{
    const url=new URL(input);
    if(url.href===issuer+'/cdn-cgi/access/certs'){
      assert.equal(init.redirect,'manual');
      return Response.json({keys:[publicKey]});
    }
    if(provider&&url.origin==='https://api.mollie.com')return provider(url,init);
    throw new Error('Unmocked network request is forbidden: '+url.origin+url.pathname);
  });
  await db.prepare("INSERT INTO app_users(email,display_name,role,active) VALUES(?,?,'admin',1)").bind(legacyOwner,'Bestaande interne beheerder').run();
  await db.prepare("INSERT INTO cws_memberships(company_id,email,display_name,role,active) VALUES('internal',?,?,'admin',1)").bind(legacyOwner,'Bestaande interne beheerder').run();
  await provisionCompany(db,{id:foreignId,name:'Bestaand ander bedrijf',ownerEmail:otherOwner,status:'active'});
  for(const id of ['internal',foreignId]){
    const state=JSON.parse(DEFAULT_STATE_JSON);
    state.meta.label='Private fixture for '+id;
    await writeStateCAS(scopedDatabase(db,id),{state,baseVersion:1,email:id==='internal'?legacyOwner:otherOwner});
  }
  const env={DB:db,ACCESS_TEAM_DOMAIN:issuer,ACCESS_AUD:ENVIRONMENTS.production.accessAudience,CWS_LOCAL_AUTH_BYPASS:'false',CWS_SIGNUP_ENABLED:'true',CWS_PLATFORM_ADMIN_EMAILS:platformAdmin,CWS_BOOTSTRAP_ADMIN_EMAIL:legacyOwner};
  async function ctx(path,{email=customer,claims={},token,company=null,method='GET',body,headers={},environment={}}={}){
    const auth=token===undefined?await signedToken(email,claims):token;
    return{env:{...env,...environment},request:new Request(origin+path,{method,headers:{
      ...(auth?{'Cf-Access-Jwt-Assertion':auth}:{}),
      ...(company?{Cookie:'cws_company='+company,'X-CWS-Company':company}:{}),
      ...(!['GET','HEAD'].includes(method)?{Origin:origin}:{}),
      ...(body===undefined?{}:{'Content-Type':'application/json'}),...headers
    },...(body===undefined?{}:{body:JSON.stringify(body)})})};
  }
  async function create(body=createBody(),options={}){
    const response=await companiesApi.onRequestPost(await ctx('/api/companies',{...options,method:'POST',body}));
    return{response,data:await response.json()};
  }
  return{db,env,ctx,create};
}

async function seedOwned(db,email,count){
  for(let n=0;n<count;n++)await provisionCompany(db,{id:'owned_'+n,name:'Bestaand eigen bedrijf '+n,ownerEmail:email});
}
function concurrentBatchBarrier(t,db,parties){
  // Hold all create transactions until every request has completed its
  // separate preflight reads. This deterministically reproduces the race.
  const execute=db.batch.bind(db);
  let arrived=0,release;
  const ready=new Promise(resolve=>{release=resolve;});
  t.after(()=>release());
  t.mock.method(db,'batch',async statements=>{
    arrived++;
    if(arrived===parties)release();
    await ready;
    return execute(statements);
  });
  return()=>arrived;
}

test('signed new identities get an empty company list and no legacy or platform privileges',async t=>{
  const f=await fixture(t),before=snapshot(f.db);
  for(const idp of ['onetimepin','google','passkeys']){
    const response=await companiesApi.onRequestGet(await f.ctx('/api/companies',{claims:{idp}}));
    assert.equal(response.status,200);
    const result=await response.json();
    assert.deepEqual(result.companies,[]);
    assert.equal(result.selectedCompanyId,null);
    assert.equal(result.user.email,customer);
    assert.equal(result.isPlatformAdmin,false);
    assert.equal(result.signupEnabled,true);
  }
  const denied=await platformApi.onRequestGet(await f.ctx('/api/platform'));
  assert.equal(denied.status,403);
  assert.equal((await denied.json()).code,'PLATFORM_ADMIN_REQUIRED');
  assert.deepEqual(snapshot(f.db),before,'authenticated onboarding reads must not create membership or change existing data');
});

test('missing, forged or preview identities cannot create production companies',async t=>{
  const f=await fixture(t),before=snapshot(f.db);
  assert.notEqual(ENVIRONMENTS.production.accessAudience,ENVIRONMENTS.preview.accessAudience);
  const valid=await signedToken(),[header,payload,signature]=valid.split('.');
  const forged=header+'.'+encode({...JSON.parse(Buffer.from(payload,'base64url')),email:platformAdmin})+'.'+signature;
  const cases=[
    [{token:null,headers:{'CF-Access-Authenticated-User-Email':platformAdmin,'X-CWS-Local-User-Email':platformAdmin}},401,'ACCESS_JWT_MISSING'],
    [{token:forged},401,'ACCESS_JWT_SIGNATURE'],
    [{headers:{'CF-Access-Authenticated-User-Email':platformAdmin}},401,'ACCESS_IDENTITY_MISMATCH'],
    [{claims:{aud:[ENVIRONMENTS.preview.accessAudience]}},401,'ACCESS_AUDIENCE_INVALID'],
    [{environment:{ACCESS_AUD:ENVIRONMENTS.preview.accessAudience}},401,'ACCESS_AUDIENCE_INVALID'],
    [{headers:{'X-CWS-Identity':platformAdmin}},409,'IDENTITY_CONTEXT_CHANGED']
  ];
  for(const [options,status,code]of cases){
    const result=await f.create(createBody(),options);
    assert.equal(result.response.status,status,code);
    assert.equal(result.data.code,code);
    assert.equal(result.response.headers.get('Set-Cookie'),null);
    assert.deepEqual(snapshot(f.db),before,code+' must not write data');
  }
});

test('signed signup uses the verified owner and starts with a private pending company',async t=>{
  const f=await fixture(t),before=snapshot(f.db),body=createBody({ownerEmail:otherOwner,status:'active',role:'platform_admin',maxAdminCompanies:null});
  const created=await f.create(body,{claims:{idp:'google'}});
  assert.equal(created.response.status,201);
  const id=companyId(body.requestId);
  assert.equal(created.data.company.id,id);
  assert.equal(created.data.company.status,'pending');
  assert.match(created.response.headers.get('Set-Cookie'),/HttpOnly; SameSite=Lax; Max-Age=\d+; Secure/);
  const members=f.db.sqlite.prepare('SELECT email,role,active FROM cws_memberships WHERE company_id=?').all(id);
  assert.deepEqual(members.map(row=>({...row})),[{email:customer,role:'admin',active:1}]);
  const startingState=JSON.parse(f.db.sqlite.prepare('SELECT state_json FROM app_state WHERE tenant_id=?').get(id).state_json);
  assert.equal(startingState.meta.starterDemo.version,1);
  assert.equal(startingState.projects.order.length,1);
  assert.equal(startingState.projects.byId[startingState.projects.order[0]].isDemo,true);
  assert.equal(f.db.sqlite.prepare('SELECT COUNT(*) AS n FROM app_users WHERE email=?').get(customer).n,0);
  const listed=await (await companiesApi.onRequestGet(await f.ctx('/api/companies',{company:id}))).json();
  assert.deepEqual(listed.companies.map(x=>x.id),[id]);
  for(const [path,handler]of [['/api/state',stateApi.onRequestGet],['/api/files',filesApi.onRequestGet]]){
    const response=await handler(await f.ctx(path,{company:id}));
    assert.equal(response.status,403,path);
    assert.equal((await response.json()).code,'COMPANY_NOT_ACTIVE');
  }
  assert.equal((await companyApi.onRequestGet(await f.ctx('/api/company',{company:id}))).status,200);
  assert.equal((await billingProfile(await f.ctx('/api/billing/profile',{company:id}))).status,200);
  assert.equal((await platformApi.onRequestGet(await f.ctx('/api/platform',{company:id}))).status,403);
  assertExistingRowsUnchanged(before,f.db);
});

test('signed customer cannot select, export, read or write another company',async t=>{
  const f=await fixture(t),before=snapshot(f.db);
  for(const company of ['internal',foreignId]){
    const select=await companiesApi.onRequestPost(await f.ctx('/api/companies',{method:'POST',body:{action:'select',companyId:company}}));
    assert.equal(select.status,403);
    assert.equal(select.headers.get('Set-Cookie'),null);
    for(const [path,handler]of [['/api/state',stateApi.onRequestGet],['/api/company?action=export',companyApi.onRequestGet],['/api/files',filesApi.onRequestGet],['/api/billing/profile',billingProfile]]){
      const response=await handler(await f.ctx(path,{company}));
      assert.equal(response.status,403,path);
      assert.equal((await response.json()).code,'COMPANY_FORBIDDEN');
    }
    const write=await stateApi.onRequestPut(await f.ctx('/api/state',{company,method:'PUT',body:{state:JSON.parse(DEFAULT_STATE_JSON),baseVersion:1}}));
    assert.equal(write.status,403);
  }
  assert.deepEqual(snapshot(f.db),before);
});

test('signup disabled and exhausted limits reject without partial records; retries remain idempotent',async t=>{
  const f=await fixture(t);
  let before=snapshot(f.db);
  const disabled=await f.create(createBody(),{environment:{CWS_SIGNUP_ENABLED:'false'}});
  assert.equal(disabled.response.status,403);
  assert.equal(disabled.data.code,'SIGNUP_DISABLED');
  assert.deepEqual(snapshot(f.db),before);
  await seedOwned(f.db,customer,4);
  const body=createBody(),created=await f.create(body);
  assert.equal(created.response.status,201);
  // An inactive admin membership still counts, preserving the existing limit.
  await f.db.prepare("INSERT INTO cws_memberships(company_id,email,role,active) VALUES('owned_0',?,'admin',1)").bind(otherOwner).run();
  await f.db.prepare("UPDATE cws_memberships SET active=0 WHERE company_id='owned_0' AND email=?").bind(customer).run();
  before=snapshot(f.db);
  const limited=await f.create(createBody({isPlatformAdmin:true,maxAdminCompanies:null}));
  assert.equal(limited.response.status,429);
  assert.equal(limited.data.code,'COMPANY_LIMIT_REACHED');
  assert.equal(limited.response.headers.get('Set-Cookie'),null);
  const retried=await f.create(body);
  assert.equal(retried.response.status,201);
  assert.equal(retried.data.company.id,created.data.company.id);
  for(const changes of [{name:'Andere naam'},{contactEmail:'other-contact@example.test'}]){
    const conflict=await f.create({...body,...changes});
    assert.equal(conflict.response.status,409);
    assert.equal(conflict.data.code,'COMPANY_REQUEST_CONFLICT');
  }
  assert.deepEqual(snapshot(f.db),before);
});

test('parallel distinct signup requests can claim only one remaining company place',{timeout:5000},async t=>{
  const f=await fixture(t);
  await seedOwned(f.db,customer,4);
  const before=snapshot(f.db),arrivals=concurrentBatchBarrier(t,f.db,3);
  const bodies=Array.from({length:3},(_,n)=>createBody({name:'Gelijktijdige klant '+n}));
  const results=await Promise.all(bodies.map(body=>f.create(body)));
  assert.equal(arrivals(),3,'all preflight checks completed before the first transaction');
  assert.deepEqual(results.map(r=>r.response.status).sort(),[201,429,429]);
  assert.equal(f.db.sqlite.prepare("SELECT COUNT(*) AS n FROM cws_memberships WHERE email=? AND role='admin'").get(customer).n,5);
  for(let i=0;i<results.length;i++){
    const id=companyId(bodies[i].requestId),expected=results[i].response.status===201?1:0;
    for(const [table,column]of [['cws_companies','id'],['cws_memberships','company_id'],['app_state','tenant_id'],['audit_log','tenant_id']]){
      assert.equal(f.db.sqlite.prepare(`SELECT COUNT(*) AS n FROM ${table} WHERE ${column}=?`).get(id).n,expected,table+' must follow the accepted request');
    }
    if(!expected){assert.equal(results[i].data.code,'COMPANY_LIMIT_REACHED');assert.equal(results[i].response.headers.get('Set-Cookie'),null);}
  }
  assertExistingRowsUnchanged(before,f.db);
});

test('parallel retries share the final company place and never duplicate membership or state',{timeout:5000},async t=>{
  const f=await fixture(t);
  await seedOwned(f.db,customer,4);
  const before=snapshot(f.db),body=createBody(),id=companyId(body.requestId),arrivals=concurrentBatchBarrier(t,f.db,2);
  const results=await Promise.all([f.create(body),f.create(body)]);
  assert.equal(arrivals(),2);
  assert.deepEqual(results.map(r=>r.response.status),[201,201]);
  assert.ok(results.every(r=>r.data.company.id===id));
  for(const [table,column]of [['cws_companies','id'],['cws_memberships','company_id'],['app_state','tenant_id'],['audit_log','tenant_id']])assert.equal(f.db.sqlite.prepare(`SELECT COUNT(*) AS n FROM ${table} WHERE ${column}=?`).get(id).n,1);
  assert.equal(f.db.sqlite.prepare("SELECT COUNT(*) AS n FROM cws_memberships WHERE email=? AND role='admin'").get(customer).n,5);
  assertExistingRowsUnchanged(before,f.db);
});

test('company ID collisions and failed transactions preserve every existing record',async t=>{
  const f=await fixture(t),body=createBody(),id=companyId(body.requestId);
  await provisionCompany(f.db,{id,name:body.name,ownerEmail:otherOwner});
  let before=snapshot(f.db);
  const collision=await f.create(body);
  assert.equal(collision.response.status,409);
  assert.equal(collision.data.code,'COMPANY_EXISTS');
  assert.deepEqual(snapshot(f.db),before);
  for(const failBatchAt of [1,2]){
    before=snapshot(f.db);
    f.db.failBatchAt=failBatchAt;
    const failed=await f.create(createBody());
    f.db.failBatchAt=null;
    assert.equal(failed.response.status,500);
    assert.equal(failed.response.headers.get('Set-Cookie'),null);
    assert.deepEqual(snapshot(f.db),before,'company, membership and default state must roll back together');
  }
});

test('only the configured signed platform identity keeps the existing limit exemption',async t=>{
  const f=await fixture(t);
  await seedOwned(f.db,platformAdmin,5);
  const result=await f.create(createBody(),{email:platformAdmin,environment:{CWS_SIGNUP_ENABLED:'false'}});
  assert.equal(result.response.status,201);
  assert.equal(f.db.sqlite.prepare("SELECT COUNT(*) AS n FROM cws_memberships WHERE email=? AND role='admin'").get(platformAdmin).n,6);
  assert.equal(result.data.company.status,'pending');
});

test('verified payment activates only the signed new customer company; a return or wrong identity does not',async t=>{
  const payments=new Map(),providerCalls=[];
  const provider=async(url,init)=>{
    const method=init.method||'GET',body=init.body?JSON.parse(init.body):null;
    providerCalls.push(method+' '+url.pathname);
    if(url.pathname==='/v2/methods')return Response.json({_embedded:{methods:[{id:'ideal',description:'iDEAL'}]}});
    if(url.pathname==='/v2/customers'&&method==='POST')return Response.json({id:'cst_onboarding0001',...body});
    if(url.pathname==='/v2/payments'&&method==='POST'){
      const payment={id:'tr_onboarding0001',...body,mode:'live',status:'open',createdAt:new Date().toISOString(),_links:{checkout:{href:'https://www.mollie.com/checkout/fixture'}}};
      payments.set(payment.id,payment);
      return Response.json(payment);
    }
    const match=/^\/v2\/payments\/(tr_\w+)$/.exec(url.pathname);
    if(method==='GET'&&match&&payments.has(match[1]))return Response.json(payments.get(match[1]));
    throw new Error('Unexpected mocked payment operation '+method+' '+url.pathname);
  };
  const f=await fixture(t,{provider});
  const commercial={enabled:true,approved:true,currency:'EUR',taxRateBps:2100,termsVersion:'onboarding-fixture',seller:{legalName:'Fixtureverkoper BV',addressLine:'Voorbeeldstraat 1',postalCode:'1000 AA',city:'Voorbeeldstad',country:'NL',email:'billing@example.test',vatId:'NL123456789B01',registrationId:'12345678'},plans:[{id:'fixture-year',name:'Jaarpakket fixture',interval:'year',paymentType:'oneoff',amountCents:59900,seatLimit:5,moduleIds:['*'],enabled:true}]};
  await saveSettings(f.db,{email:platformAdmin},commercial);
  const before=snapshot(f.db),created=await f.create(),id=created.data.company.id;
  assert.equal(created.response.status,201);
  const environment={MOLLIE_API_KEY:'live_123456789012345678901234567890',CWS_BILLING_WEBHOOK_SECRET:'fixture-secret-at-least-thirty-two-characters',CWS_PUBLIC_URL:'https://public.example.test',CWS_APP_URL:origin,CWS_BILLING_LIVE_ENABLED:'true'};
  const orderBody={planId:'fixture-year',method:'ideal',billing:{name:'Nieuw klantbedrijf',email:customer,addressLine:'Klantstraat 2',postalCode:'2000 BB',city:'Klantstad',country:'NL'},acceptTerms:true,termsVersion:commercial.termsVersion,idempotencyKey:'onboarding-checkout-fixture'};
  const denied=await checkout(await f.ctx('/api/billing/checkout',{company:foreignId,method:'POST',body:orderBody,environment}));
  assert.equal(denied.status,403);
  assert.deepEqual(providerCalls,[],'foreign company checkout fails before reaching the provider');
  const response=await checkout(await f.ctx('/api/billing/checkout',{company:id,method:'POST',body:orderBody,environment}));
  assert.equal(response.status,200);
  const order=await response.json();
  assert.match(order.checkoutUrl,/^https:\/\/www\.mollie\.com\/checkout\//);
  assert.equal(f.db.sqlite.prepare('SELECT status FROM cws_companies WHERE id=?').get(id).status,'pending');
  const returned=await stateApi.onRequestGet(await f.ctx('/api/state?paid=true&orderId='+order.orderId,{company:id}));
  assert.equal(returned.status,403,'browser return parameters cannot grant access');
  const payment=[...payments.values()][0];
  payment.status='paid';payment.paidAt=new Date().toISOString();
  const callbackEnv={...f.env,...environment},token=await webhookToken(callbackEnv);
  const callback=()=>webhook({env:callbackEnv,request:new Request('https://public.example.test/api/billing/webhook?token='+token,{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({id:payment.id})})});
  assert.equal((await callback()).status,200);
  const active=f.db.sqlite.prepare('SELECT * FROM cws_companies WHERE id=?').get(id);
  assert.equal(active.status,'active');assert.equal(active.seat_limit,5);assert.ok(Date.parse(active.billing_access_until)>Date.now());
  const ownState=await stateApi.onRequestGet(await f.ctx('/api/state',{company:id,claims:{idp:'google'}}));
  assert.equal(ownState.status,200);
  const data=await ownState.json();
  assert.equal(data.tenantId,id);
  assert.doesNotMatch(data.stateJson,/Private fixture/);
  for(const company of ['internal',foreignId])assert.equal((await stateApi.onRequestGet(await f.ctx('/api/state',{company}))).status,403);
  assert.equal((await stateApi.onRequestGet(await f.ctx('/api/state',{company:id,email:otherOwner}))).status,403);
  assert.equal((await platformApi.onRequestGet(await f.ctx('/api/platform',{company:id}))).status,403);
  assert.equal((await callback()).status,200);
  assert.equal(f.db.sqlite.prepare('SELECT billing_access_until FROM cws_companies WHERE id=?').get(id).billing_access_until,active.billing_access_until,'duplicate verified callback cannot extend the paid period');
  assert.equal(f.db.sqlite.prepare('SELECT COUNT(*) AS n FROM cws_billing_invoices WHERE company_id=?').get(id).n,1);
  assert.equal(f.db.sqlite.prepare('SELECT COUNT(*) AS n FROM app_users WHERE email=?').get(customer).n,0);
  assertExistingRowsUnchanged(before,f.db);
});
