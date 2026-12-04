import assert from 'node:assert/strict';
import test from 'node:test';
import { createMigratedDb } from '../helpers/d1-sqlite.mjs';
import { makeContext, makeRequest } from '../helpers/context.mjs';
import * as enquiries from '../../../functions/api/enquiries.js';
import * as demo from '../../../functions/api/demo/request.js';
import * as support from '../../../functions/api/support.js';
import { deliverInboxNotification } from '../../../functions/api/_inbox.js';
import { provisionCompany } from '../../../functions/api/_tenancy.js';
import worker from '../../../workers/mail-relay/index.mjs';

const inbox = 'info@cws-planning.nl';
const PUBLIC = 'https://public.example.test';
const contact = {name:'Bezoeker <Noord>',company:'Werkplaats',email:'visitor@example.test',interest:'Contact',message:'Een vraag met <script>letterlijke tekst</script>.'};
function fixture(t, send=async()=>({messageId:'internal-mail-fixture'})) {
  const db=createMigratedDb(),messages=[],pending=[];t.after(()=>db.close());
  const previous=globalThis.fetch;globalThis.fetch=async()=>{throw new Error('Public provider calls forbidden in this fixture.');};t.after(()=>{globalThis.fetch=previous;});
  const env={CWS_INBOX_EMAIL:inbox,CWS_MAIL_PROVIDER:'cloudflare-worker',CWS_MAILER:{fetch:request=>worker.fetch(request,{EMAIL:{async send(message){messages.push(message);return send(message);}}})},
    CWS_PLATFORM_ADMIN_EMAILS:'platform@example.test',CWS_PUBLIC_URL:PUBLIC,CWS_DEMO_URL:'https://demo.example.test',CWS_DEMO_SIGNING_SECRET:'test-only-demo-signing-key-never-a-real-deployment-secret'};
  const context=(path,body,{method='POST',email='owner-a@example.test',companyId='',extraEnv={},headers={}}={})=>{
    const origin=path.startsWith('/api/support')?'http://127.0.0.1':PUBLIC;
    const ctx=makeContext(db,makeRequest(origin+path,{method,email,body,origin:!Object.hasOwn(headers,'Origin'),headers:{...(companyId?{'X-CWS-Company':companyId,Cookie:'cws_company='+companyId}:{}),...headers}}),{...env,...extraEnv});
    ctx.waitUntil=promise=>pending.push(promise);return ctx;
  };
  const flush=()=>Promise.all(pending.splice(0));
  return {db,env,messages,pending,context,flush};
}
const body=async response=>({status:response.status,...await response.json()});
const stored=(db,id)=>db.prepare('SELECT * FROM cws_inbox_notifications WHERE id=?').bind(id).first();
const count=(db,table)=>db.sqlite.prepare('SELECT COUNT(*) AS n FROM '+table).get().n;
async function createPending(f) {
  return body(await enquiries.onRequestPost(f.context('/api/enquiries',contact,{extraEnv:{CWS_MAIL_PROVIDER:'none'}})));
}

test('contact is stored atomically and notified only to the server inbox, keeping the public response unchanged',async t=>{
  const f=fixture(t),submitted={...contact,to:'attacker@example.test',recipient:'other@example.test',from:'forged@example.test'};
  const created=await body(await enquiries.onRequestPost(f.context('/api/enquiries',submitted)));await f.flush();
  assert.equal(created.status,201);assert.deepEqual(Object.keys(created).sort(),['id','ok','status']);assert.equal(f.messages.length,1);
  const message=f.messages[0];assert.equal(message.to,inbox);assert.deepEqual(message.from,{email:'noreply@cws-planning.com',name:'CWS Planning'});
  assert.match(message.subject,/Contactaanvraag/);assert.ok(message.text.includes(contact.email));assert.ok(message.text.includes(contact.message));
  assert.ok(!JSON.stringify(message).includes('attacker@example.test'));
  const row=await stored(f.db,'contact:'+created.id);assert.equal(row.status,'sent');assert.equal(row.recipient,inbox);assert.equal(row.message_id,'internal-mail-fixture');
  assert.equal(count(f.db,'cws_enquiries'),1);assert.equal(count(f.db,'cws_inbox_notifications'),1);
});

test('an enqueue failure rolls back the new contact and cannot send a notification',async t=>{
  const f=fixture(t),run=f.db._runBound.bind(f.db);
  f.db._runBound=statement=>{if(statement.sql.startsWith('INSERT INTO cws_inbox_notifications'))throw new Error('fixture enqueue interruption');return run(statement);};
  const response=await enquiries.onRequestPost(f.context('/api/enquiries',contact));await f.flush();
  assert.equal(response.status,500);assert.equal(count(f.db,'cws_enquiries'),0);assert.equal(count(f.db,'cws_inbox_notifications'),0);assert.equal(f.messages.length,0);
});

test('pasted tabs in contact company and support subject do not prevent internal delivery',async t=>{
  const f=fixture(t),message='Eerste regel\nTweede\tregel';
  const contactResult=await body(await enquiries.onRequestPost(f.context('/api/enquiries',{...contact,company:'Werkplaats\tNoord',message})));await f.flush();
  await provisionCompany(f.db,{id:'tab-company',name:'Werkplaats Noord',ownerEmail:'owner-a@example.test',status:'active'});
  const ticket=await body(await support.onRequestPost(f.context('/api/support',{subject:'Vraag\tmet tab',description:message},{companyId:'tab-company'})));await f.flush();
  assert.equal(contactResult.status,201);assert.equal(ticket.status,201);assert.equal(f.messages.length,2);
  assert.match(f.messages[0].subject,/Werkplaats Noord/);assert.match(f.messages[1].subject,/Vraag met tab/);
  for(const sent of f.messages){assert.doesNotMatch(sent.subject,/[\x00-\x1f\x7f]/);assert.ok(sent.text.includes(message));}
  assert.equal((await stored(f.db,'contact:'+contactResult.id)).status,'sent');assert.equal((await stored(f.db,'support:'+ticket.ticket.id)).status,'sent');
});

test('six concurrent claims and all subsequent calls produce one provider attempt for a stored event',async t=>{
  let release,entered;const started=new Promise(resolve=>{entered=resolve;}),waiting=new Promise(resolve=>{release=resolve;});
  const f=fixture(t,async()=>{entered();await waiting;return {messageId:'one-attempt'};}),created=await createPending(f),id='contact:'+created.id;
  const first=deliverInboxNotification(f.db,f.env,id);await started;
  const concurrent=await Promise.all(Array.from({length:6},()=>deliverInboxNotification(f.db,f.env,id)));
  assert.ok(concurrent.every(x=>x.status==='sending'));assert.equal(f.messages.length,1);
  release();assert.equal((await first).status,'sent');assert.equal((await deliverInboxNotification(f.db,f.env,id)).status,'sent');assert.equal(f.messages.length,1);
});

test('rejections and uncertain provider outcomes keep a durable claim and preserve the contact response',async t=>{
  for(const [code,status] of [['E_RECIPIENT_SUPPRESSED','failed'],['E_EMAIL_SENDING_NOT_READY','not_configured'],['E_INTERNAL_SERVER_ERROR','sending'],['unknown-timeout','sending']])await t.test(code,async t=>{
    const f=fixture(t,async()=>{throw Object.assign(new Error('private provider details'),{code});});
    const created=await body(await enquiries.onRequestPost(f.context('/api/enquiries',contact)));await f.flush();
    assert.equal(created.status,201);assert.equal(count(f.db,'cws_enquiries'),1);assert.equal(f.messages.length,1);
    const id='contact:'+created.id;assert.equal((await stored(f.db,id)).status,status);
    assert.equal((await deliverInboxNotification(f.db,f.env,id)).status,status);assert.equal(f.messages.length,1);
    assert.doesNotMatch(JSON.stringify(created),/private provider|messageId|recipient|delivery/);
  });
});

test('bookkeeping failure after provider acceptance never releases or repeats the claim',async t=>{
  const f=fixture(t),created=await createPending(f),id='contact:'+created.id,run=f.db._runBound.bind(f.db);
  f.db._runBound=statement=>{if(statement.sql.startsWith('UPDATE cws_inbox_notifications SET status=?'))throw new Error('fixture bookkeeping interruption');return run(statement);};
  assert.equal((await deliverInboxNotification(f.db,f.env,id)).status,'sending');assert.equal(f.messages.length,1);
  f.db._runBound=run;assert.equal((await stored(f.db,id)).status,'sending');
  assert.equal((await deliverInboxNotification(f.db,f.env,id)).status,'sending');assert.equal(f.messages.length,1);
});

test('missing configuration and preview none keep the event unsent without losing its fixed recipient',async t=>{
  const f=fixture(t),created=await createPending(f),id='contact:'+created.id;
  assert.equal(created.status,201);assert.equal(f.messages.length,0);assert.equal((await stored(f.db,id)).status,'pending');
  assert.equal((await deliverInboxNotification(f.db,{...f.env,CWS_MAIL_PROVIDER:'none'},id)).status,'not_configured');
  assert.equal((await deliverInboxNotification(f.db,{...f.env,CWS_INBOX_EMAIL:'other@example.test'},id)).status,'sent');
  assert.equal(f.messages[0].to,inbox);assert.equal(f.messages.length,1);
  const invalid=await body(await enquiries.onRequestPost(f.context('/api/enquiries',contact,{extraEnv:{CWS_INBOX_EMAIL:'bad\nrecipient'}})));await f.flush();
  assert.equal(invalid.status,201);assert.equal(f.messages.length,1);assert.equal((await stored(f.db,'contact:'+invalid.id)).status,'pending');
});

test('waitUntil keeps the successful receipt independent of provider latency',async t=>{
  let release,entered;const started=new Promise(resolve=>{entered=resolve;}),waiting=new Promise(resolve=>{release=resolve;});
  const f=fixture(t,async()=>{entered();await waiting;return {messageId:'background-fixture'};});
  const created=await body(await enquiries.onRequestPost(f.context('/api/enquiries',contact)));assert.equal(created.status,201);
  await started;assert.equal((await stored(f.db,'contact:'+created.id)).status,'sending');release();await f.flush();assert.equal(f.messages.length,1);
});

test('demo retries retain one enquiry, one notification and the existing signed handoff',async t=>{
  const f=fixture(t),input={...contact,requestId:crypto.randomUUID(),acceptPrivacy:true};
  const results=await Promise.all(Array.from({length:4},async()=>body(await demo.onRequestPost(f.context('/api/demo/request',input)))));await f.flush();
  assert.equal(results.filter(x=>x.status===201).length,1);assert.equal(new Set(results.map(x=>x.id)).size,1);assert.equal(new Set(results.map(x=>x.handoffUrl)).size,1);
  assert.deepEqual(Object.keys(results[0]).sort(),['handoffUrl','id','ok','status']);assert.equal(count(f.db,'cws_enquiries'),1);assert.equal(count(f.db,'cws_inbox_notifications'),1);
  assert.equal(f.messages.length,1);assert.equal(f.messages[0].to,inbox);assert.match(f.messages[0].subject,/Demoaanvraag/);
  assert.doesNotMatch(f.messages[0].text,/\/start\/#|grant_jti|test-only-demo-signing/);
  const conflict=await demo.onRequestPost(f.context('/api/demo/request',{...input,email:'other@example.test'}));await f.flush();assert.equal(conflict.status,409);assert.equal(f.messages.length,1);
});

test('new support tickets and customer replies notify centrally without exposing private notes or weakening tenancy',async t=>{
  const f=fixture(t);await provisionCompany(f.db,{id:'company-a',name:'Werkplaats A',ownerEmail:'owner-a@example.test',status:'active'});
  await provisionCompany(f.db,{id:'company-b',name:'Werkplaats B',ownerEmail:'owner-b@example.test',status:'active'});
  const ticket=await body(await support.onRequestPost(f.context('/api/support',{subject:'Vraag',description:'Nieuwe vraag',recipient:'forged@example.test'},{companyId:'company-a'})));await f.flush();
  assert.equal(ticket.status,201);assert.equal(f.messages.length,1);assert.equal(f.messages[0].to,inbox);assert.ok(f.messages[0].text.includes('owner-a@example.test'));
  const denied=await support.onRequestPatch(f.context('/api/support',{id:ticket.ticket.id,note:'Niet toegestaan'},{method:'PATCH',companyId:'company-b',email:'owner-b@example.test'}));await f.flush();
  assert.equal(denied.status,404);assert.equal(f.messages.length,1);
  const internal=await support.onRequestPatch(f.context('/api/support',{id:ticket.ticket.id,note:'PRIVATE_INTERNAL_NOTE',internal:true},{method:'PATCH',email:'platform@example.test'}));await f.flush();
  assert.equal(internal.status,200);assert.equal(f.messages.length,1);
  const reply=await support.onRequestPatch(f.context('/api/support',{id:ticket.ticket.id,note:'Aanvullende informatie'},{method:'PATCH',companyId:'company-a'}));await f.flush();
  assert.equal(reply.status,200);assert.equal(f.messages.length,2);assert.ok(f.messages[1].text.includes('Aanvullende informatie'));assert.match(f.messages[1].subject,/Reactie op support/);
  assert.doesNotMatch(JSON.stringify(f.messages),/PRIVATE_INTERNAL_NOTE|forged@example.test|Niet toegestaan/);assert.equal(count(f.db,'cws_inbox_notifications'),2);
});

test('honeypot, cross-origin rejection and quota refusal cannot enqueue or send mail',async t=>{
  const f=fixture(t);
  assert.equal((await enquiries.onRequestPost(f.context('/api/enquiries',{...contact,website:'spam'}))).status,202);
  assert.equal((await enquiries.onRequestPost(f.context('/api/enquiries',contact,{headers:{Origin:'https://other.example.test'}}))).status,403);
  for(let i=0;i<8;i++)assert.equal((await enquiries.onRequestPost(f.context('/api/enquiries',contact))).status,201);
  assert.equal((await enquiries.onRequestPost(f.context('/api/enquiries',contact))).status,429);await f.flush();
  assert.equal(count(f.db,'cws_enquiries'),8);assert.equal(count(f.db,'cws_inbox_notifications'),8);assert.equal(f.messages.length,8);
});
