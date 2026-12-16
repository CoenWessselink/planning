import assert from 'node:assert/strict';
import test from 'node:test';
import {createMigratedDb} from '../helpers/d1-sqlite.mjs';
import {makeContext, makeRequest} from '../helpers/context.mjs';
import {onRequestPost} from '../../../functions/api/companies.js';
import {onRequestPatch} from '../../../functions/api/company.js';
import {provisionCompany, companyView} from '../../../functions/api/_tenancy.js';
import worker from '../../../workers/mail-relay/index.mjs';

const owner='verified-owner@example.test';
const context=(db,body,env={},options={})=>makeContext(db,makeRequest('http://127.0.0.1/api/companies',{
  method:'POST',email:owner,body,...options,
}),{CWS_SIGNUP_ENABLED:'true',CWS_APP_URL:'https://planning-cop.pages.dev',...env});
const body=(overrides={})=>({action:'create',requestId:crypto.randomUUID(),name:'Werkplaats <Noord>',displayName:'Eigenaar',contactEmail:'billing@example.test',...overrides});
const stored=async(db,id)=>JSON.parse((await db.prepare('SELECT settings_json FROM cws_companies WHERE id=?').bind(id).first()).settings_json);
const create=async(db,input,env,options)=>{
  const response=await onRequestPost(context(db,input,env,options));return {status:response.status,...await response.json()};
};
function fixture(t,send=async()=>({messageId:'native-welcome-fixture'})){
  const db=createMigratedDb(),messages=[];t.after(()=>db.close());
  const previous=globalThis.fetch;globalThis.fetch=async()=>{throw new Error('Public mail calls forbidden in this fixture.');};t.after(()=>{globalThis.fetch=previous;});
  const env={CWS_MAIL_PROVIDER:'cloudflare-worker',CWS_MAILER:{fetch:request=>worker.fetch(request,{EMAIL:{async send(message){messages.push(message);return send(message);}}})}};
  return {db,env,messages};
}

test('new selfservice welcome uses only the verified owner, all three languages and creation-only wording',async t=>{
  for(const [language,subject,stage] of [
    ['nl',/^Welcome to CWS Planning/,'not a payment confirmation'],
    ['en',/^Welcome to CWS Planning/,'not a payment confirmation'],
    ['de',/^Welcome to CWS Planning/,'not a payment confirmation'],
  ]) await t.test(language,async t=>{
    const {db,env,messages}=fixture(t),input=body({language});const response=await create(db,input,env);
    assert.equal(response.status,201);assert.equal(messages.length,1);
    const mail=messages[0];assert.equal(mail.to,owner);assert.notEqual(mail.to,input.contactEmail);assert.deepEqual(mail.from,{email:'noreply@cws-planning.com',name:'CWS Planning'});
    assert.match(mail.subject,subject);assert.ok(mail.text.includes(stage));assert.ok(mail.text.includes(input.name));
    const chooser=new URL(mail.text.match(/https:\/\/\S+/)[0]);assert.equal(chooser.origin,'https://www.cws-planning.com');assert.equal(chooser.pathname,'/inloggen/');
    const link=new URL(new URLSearchParams(chooser.hash.slice('#cws-open?'.length)).get('next'),'https://app.cws-planning.com');assert.equal(link.pathname,'/beheer/');assert.equal(link.searchParams.get('lang'),language);
    assert.deepEqual(response.welcomeEmail,{status:'sent',accepted:true,deliveryConfirmed:false});
    assert.equal(response.company.status,'pending');assert.equal(response.company.billingStatus,'manual');assert.equal(response.company.accessUntil,null);
    assert.deepEqual(response.company.moduleIds,['projecten','gantt','capaciteit','instellingen']);
    assert.doesNotMatch(JSON.stringify(response),/_welcomeEmail|claimId|native-welcome-fixture/);
    const marker=(await stored(db,response.company.id))._welcomeEmail;assert.equal(marker.recipient,owner);assert.equal(marker.language,language);assert.equal(marker.status,'sent');assert.equal(marker.messageId,'native-welcome-fixture');
    const row=await db.prepare('SELECT module_ids_json,seat_limit,plan_key FROM cws_companies WHERE id=?').bind(response.company.id).first();
    assert.equal(row.module_ids_json,'["*"]');assert.equal(row.seat_limit,null);assert.equal(row.plan_key,'manual');
  });
});

test('concurrent creates and repeated signup never send a second welcome or overwrite customer data',async t=>{
  let release,notify;const entered=new Promise(resolve=>{notify=resolve;}),waiting=new Promise(resolve=>{release=resolve;});
  const {db,env,messages}=fixture(t,async()=>{notify();await waiting;return {messageId:'concurrent-fixture'};});
  const input=body({language:'de'}),first=create(db,input,env);await entered;
  const second=await create(db,{...input,language:'en'},env);assert.equal(second.status,201);assert.equal(second.welcomeEmail.status,'sending');assert.equal(messages.length,1);
  const id=second.company.id,claim=(await stored(db,id))._welcomeEmail;
  const updateContext=makeContext(db,makeRequest('http://127.0.0.1/api/company',{method:'PATCH',email:owner,
    headers:{'X-CWS-Company':id,Cookie:'cws_company='+id},body:{settings:{displayName:'Bewaar deze kop',phone:'12345',_welcomeEmail:{status:'pending',recipient:'attacker@example.test'}}}}),{});
  const updated=await onRequestPatch(updateContext);assert.equal(updated.status,200);assert.doesNotMatch(await updated.text(),/_welcomeEmail|claimId/);
  assert.deepEqual((await stored(db,id))._welcomeEmail,claim);
  release();const done=await first;assert.equal(done.welcomeEmail.status,'sent');
  const before=await stored(db,id),history=db.sqlite.prepare('SELECT * FROM audit_log WHERE tenant_id=? ORDER BY id').all(id);
  const repeated=await create(db,{...input,language:'nl'},env);assert.equal(repeated.welcomeEmail.status,'sent');assert.equal(messages.length,1);
  assert.deepEqual(await stored(db,id),before);assert.equal(before.displayName,'Bewaar deze kop');assert.equal(before.phone,'12345');assert.equal(before._welcomeEmail.language,'de');
  assert.deepEqual(db.sqlite.prepare('SELECT * FROM audit_log WHERE tenant_id=? ORDER BY id').all(id),history);
  assert.equal((await db.prepare('SELECT COUNT(*) AS n FROM cws_memberships WHERE company_id=?').bind(id).first()).n,1);
});

test('known rejection, missing sender configuration and uncertain native outcomes remain claimed across retries',async t=>{
  for(const [code,status] of [['E_RECIPIENT_SUPPRESSED','failed'],['E_EMAIL_SENDING_NOT_READY','not_configured'],['E_INTERNAL_SERVER_ERROR','sending'],['unknown-timeout','sending']]) await t.test(code,async t=>{
    const {db,env,messages}=fixture(t,async()=>{throw Object.assign(new Error('private provider text'),{code});});const input=body();
    const first=await create(db,input,env),second=await create(db,input,env);
    assert.equal(first.status,201);assert.equal(second.status,201);assert.equal(first.welcomeEmail.status,status);assert.equal(second.welcomeEmail.status,status);
    assert.equal(first.welcomeEmail.accepted,false);assert.equal(first.welcomeEmail.deliveryConfirmed,false);assert.equal(messages.length,1);
    assert.equal((await stored(db,first.company.id))._welcomeEmail.status,status);assert.doesNotMatch(JSON.stringify(first),/private provider text/);
    assert.equal((await db.prepare('SELECT status FROM cws_companies WHERE id=?').bind(first.company.id).first()).status,'pending');
  });
});

test('interrupted bookkeeping after provider acceptance never releases the claim or repeats the email',async t=>{
  const {db,env,messages}=fixture(t),run=db._runBound.bind(db);let interrupted=false;
  db._runBound=statement=>{if(!interrupted&&statement.sql.includes('$._welcomeEmail.completedAt')){interrupted=true;throw new Error('fixture write interrupted after send');}return run(statement);};
  const input=body(),first=await create(db,input,env);assert.equal(interrupted,true);assert.equal(first.status,201);assert.equal(first.welcomeEmail.status,'sending');assert.equal(messages.length,1);
  db._runBound=run;
  assert.equal((await stored(db,first.company.id))._welcomeEmail.status,'sending');
  const retry=await create(db,input,env);assert.equal(retry.welcomeEmail.status,'sending');assert.equal(messages.length,1);
});

test('pending unsent welcome keeps the original language and can be claimed once when a provider becomes available',async t=>{
  const {db,env,messages}=fixture(t),input=body({language:'en'});
  const first=await create(db,input,{CWS_MAIL_PROVIDER:'none',CWS_MAILER:env.CWS_MAILER});assert.equal(first.welcomeEmail.status,'not_configured');assert.equal(messages.length,0);
  const retry=await create(db,{...input,language:'de'},env);assert.equal(retry.welcomeEmail.status,'sent');assert.equal(messages.length,1);assert.match(messages[0].subject,/^Welcome/);
  assert.equal((await stored(db,retry.company.id))._welcomeEmail.language,'en');
});

test('old companies are never backfilled and a different identity cannot trigger the owner welcome',async t=>{
  const {db,env,messages}=fixture(t),input=body(),id='co_'+input.requestId.replace(/-/g,'');
  await provisionCompany(db,{id,name:input.name,ownerEmail:owner,contactEmail:input.contactEmail,status:'active'});
  const before=db.sqlite.prepare('SELECT * FROM cws_companies WHERE id=?').get(id);
  const retry=await create(db,input,env);assert.equal(retry.welcomeEmail.status,'not_sent');assert.equal(messages.length,0);
  assert.deepEqual(db.sqlite.prepare('SELECT * FROM cws_companies WHERE id=?').get(id),before);
  const refused=await create(db,input,env,{email:'other@example.test'});assert.equal(refused.status,409);assert.equal(messages.length,0);
  const view=companyView({...before,settings_json:JSON.stringify({displayName:'Bestaand',_welcomeEmail:{status:'sent',recipient:owner}})});
  assert.deepEqual(view.settings,{displayName:'Bestaand'});
});

test('request language fallback and provider transport failure leave a successful, unpaid signup',async t=>{
  const {db,env,messages}=fixture(t),input=body({language:'unsupported'});
  env.CWS_MAILER.fetch=async()=>{throw new Error('private service unavailable');};
  const created=await create(db,input,env,{headers:{Cookie:'cws_language=de'}});assert.equal(created.status,201);assert.equal(created.welcomeEmail.status,'sending');assert.equal(messages.length,0);
  assert.equal((await stored(db,created.company.id))._welcomeEmail.language,'de');assert.equal(created.company.status,'pending');assert.equal(created.company.accessUntil,null);
  const disabled=await create(db,body(),{...env,CWS_SIGNUP_ENABLED:'false'});assert.equal(disabled.status,403);
});
