import assert from 'node:assert/strict';
import test from 'node:test';
import {readFile, mkdtemp, writeFile, rm, mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import os from 'node:os';
import {pathToFileURL} from 'node:url';
import path from 'node:path';
import worker from '../../../workers/mail-relay/index.mjs';
import {invitationMailConfigured, sendInvitationEmail, sendBillingInvoiceEmail, sendRevisionEmail} from '../../../functions/api/_mail.js';
import {ROOT, parseReleaseToml, sourceSnapshot, validateConfig, validateMailConfig} from '../../../scripts/build-release.mjs';
import {assertMailPackage, deployMailRelay, MAIL_PACKAGE_FILES} from '../../../scripts/deploy-mail-relay.mjs';

const message = {recipient:'owner@example.test', subject:'Welkom bij CWS Planning', text:'Een geïsoleerde contracttest.'};
const request = (body=message, options={}) => new Request('https://private.invalid/send', {
  method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(body), ...options,
});

test('private native worker pins its sender and recognises only the Workers API messageId contract', async()=>{
  let calls=0;
  const response=await worker.fetch(request(), {EMAIL:{async send(body){
    calls++;const {html,...envelope}=body;assert.match(html,/<html lang="en">/);assert.deepEqual(envelope,{from:{email:'noreply@cws-planning.com',name:'CWS Planning'},to:message.recipient,replyTo:'info@cws-planning.nl',subject:message.subject,text:message.text});
    return {messageId:'native-fixture-id'};
  }}});
  assert.equal(response.status,202);assert.deepEqual(await response.json(),{accepted:true,messageId:'native-fixture-id',deliveryConfirmed:false});assert.equal(calls,1);
  for(const nativeResult of [{},{id:'resend-id'},{success:true,result:{message_id:'rest-id'}},{messageId:'bad\nheader'}]){
    const r=await worker.fetch(request(),{EMAIL:{async send(){return nativeResult;}}});
    assert.equal(r.status,502);assert.equal((await r.json()).status,'sending');
  }
});

test('private mail rejects header/recipient injection, extra fields and oversized streamed bodies before sending',async()=>{
  let calls=0;const env={EMAIL:{async send(){calls++;return {messageId:'never'};}}};
  for(const body of [
    {...message,from:'attacker@example.test'}, {...message,bcc:'other@example.test'}, {...message,html:'<b>bad</b>'},
    {...message,recipient:'one@example.test,two@example.test'}, {...message,recipient:'Name <owner@example.test>'},
    {...message,recipient:'owner@example.test\r\nBcc: other@example.test'}, {...message,recipient:'a..b@example.test'},
    {...message,subject:'Test\nBcc: other@example.test'}, {...message,subject:'x'.repeat(201)},
    {...message,text:'x'.repeat(30001)}, {...message,text:'bad\0text'}, [], null,
  ]) assert.equal((await worker.fetch(request(body),env)).status,400);
  assert.equal((await worker.fetch(new Request('https://private.invalid/send'),env)).status,405);
  assert.equal((await worker.fetch(new Request('https://private.invalid/other'),env)).status,404);
  assert.equal((await worker.fetch(request(message,{headers:{'Content-Type':'text/plain'}}),env)).status,415);
  const stream=new ReadableStream({start(controller){controller.enqueue(new Uint8Array(2*1024*1024+1));controller.close();}});
  assert.equal((await worker.fetch(request(message,{body:stream,duplex:'half'}),env)).status,413);
  assert.equal(calls,0);
});

test('native rejection and uncertain acceptance are distinct and never automatically retried',async()=>{
  const missing=await worker.fetch(request(),{});assert.equal(missing.status,409);assert.equal((await missing.json()).status,'not_configured');
  for(const [code,status,mailStatus] of [
    ['E_EMAIL_SENDING_NOT_READY',409,'not_configured'], ['E_SENDER_NOT_VERIFIED',409,'not_configured'],
    ['E_RECIPIENT_SUPPRESSED',422,'failed'], ['E_RATE_LIMIT_EXCEEDED',429,'failed'],
    ['E_INTERNAL_SERVER_ERROR',502,'sending'], ['unknown-private-error',502,'sending'],
  ]){
    let calls=0;
    const r=await worker.fetch(request(),{EMAIL:{async send(){calls++;throw Object.assign(new Error('private provider response'),{code});}}});
    const data=await r.json();assert.equal(r.status,status);assert.equal(data.status,mailStatus);assert.equal(data.accepted,false);assert.equal(data.deliveryConfirmed,false);assert.equal(calls,1);
    assert.doesNotMatch(JSON.stringify(data),/private provider response|unknown-private-error/);
  }
});

test('Pages native invitation adapter uses only its private binding and preserves uncertainty without credential fallback',async t=>{
  const previous=globalThis.fetch;globalThis.fetch=async()=>{throw new Error('Public provider must not be used.');};t.after(()=>{globalThis.fetch=previous;});
  const legacy={RESEND_API_KEY:'fixture-only',CWS_MAIL_FROM:'Wrong <wrong@example.test>'};
  assert.equal(invitationMailConfigured({...legacy,CWS_MAIL_PROVIDER:'cloudflare-worker'}),false);
  assert.equal(invitationMailConfigured({CWS_MAIL_PROVIDER:'none',CWS_MAILER:{fetch(){}}}),false);
  let calls=0;
  const env={...legacy,CWS_MAIL_PROVIDER:'cloudflare-worker',CWS_MAILER:{async fetch(req){
    calls++;assert.equal(new URL(req.url).hostname,'cws-planning-mail.internal');assert.equal(req.headers.has('Authorization'),false);assert.equal(req.redirect,'manual');
    const body=await req.clone().json();assert.deepEqual(Object.keys(body).sort(),['recipient','subject','text']);
    assert.equal(body.recipient,message.recipient);assert.match(body.text,/uitnodiging.*token%3Dfixture-only/);
    return worker.fetch(req,{EMAIL:{async send(){return {messageId:'private-invite-fixture'};}}});
  }}};
  const invite={id:'fixture-invitation',email:message.recipient};
  const company={name:'Werkplaats'};const url='https://planning-cop.pages.dev/uitnodiging/?token=fixture-only&lang=nl';
  assert.equal(invitationMailConfigured(env),true);
  assert.deepEqual(await sendInvitationEmail(env,invite,company,url),{status:'sent',id:'private-invite-fixture'});assert.equal(calls,1);
  env.CWS_MAILER.fetch=async()=>{calls++;throw new Error('timeout after possible acceptance');};
  assert.deepEqual(await sendInvitationEmail(env,invite,company,url),{status:'sending',id:null});assert.equal(calls,2);
});

test('mail release contract permits only private production app/website bindings and the fixed internal inbox',async()=>{
  const filename=path.join(ROOT,'workers/mail-relay/wrangler.toml'),config=await readFile(filename,'utf8');validateMailConfig(config);
  for(const changed of [config.replace('workers_dev = false','workers_dev = true'),config.replace('preview_urls = false','preview_urls = true'),
    config.replace('noreply@cws-planning.com','other@example.test'),config+'\nroutes = ["*/*"]\n',config+'\n[vars]\nAPI_TOKEN = "fixture"\n']) assert.throws(()=>validateMailConfig(changed));
  for(const [target,filename] of [['app','wrangler.toml'],['website','wrangler.website.toml']]){
    const text=await readFile(path.join(ROOT,filename),'utf8'),parsed=parseReleaseToml(text);validateConfig(text,target);
    assert.deepEqual(parsed.arrays.services,[{binding:'CWS_MAILER',service:'cws-planning-mail'}]);
    assert.deepEqual(parsed.sections['env.preview'],{services:[]});assert.equal(parsed.sections['env.preview.vars'].CWS_MAIL_PROVIDER,'none');
    assert.equal(parsed.sections.vars.CWS_INBOX_EMAIL,'info@cws-planning.nl');
    for(const altered of [text.replace('services = []','services = ["cws-planning-mail"]'),
      text.replace('CWS_MAIL_PROVIDER = "none"','CWS_MAIL_PROVIDER = "cloudflare-worker"'),
      text.replace('info@cws-planning.nl','other@example.test'),text.replace('service = "cws-planning-mail"','service = "other-mail"')]) assert.throws(()=>validateConfig(altered,target));
  }
  assert.doesNotMatch(await readFile(path.join(ROOT,'wrangler.demo.toml'),'utf8'),/CWS_MAILER|cloudflare-worker|CWS_INBOX_EMAIL/);
  const snapshot=await sourceSnapshot();
  for(const name of ['index.mjs','wrangler.toml','README.md']) assert.equal(snapshot.files['workers/mail-relay/'+name],createHash('sha256').update(await readFile(path.join(ROOT,'workers/mail-relay',name))).digest('hex'));
  await assert.rejects(deployMailRelay({environment:'preview'}),/uitsluitend voor productie/);
});

test('valid long project and company names fit the native subject limit while remaining complete in the message',async()=>{
  for(const projectName of ['P'.repeat(100), '😀'.repeat(50)]){
    const company={name:'B'.repeat(140)};let sent;
    const env={CWS_MAIL_PROVIDER:'cloudflare-worker',CWS_MAILER:{fetch:req=>worker.fetch(req,{EMAIL:{async send(message){sent=message;return {messageId:'long-name-fixture'};}}})}};
    const delivered=await sendInvitationEmail(env,{id:'long-project-fixture',email:message.recipient,projectName,projectRole:'viewer',scopeKind:'project'},company,'https://planning-cop.pages.dev/uitnodiging/?token=fixture-only&lang=nl');
    assert.equal(delivered.status,'sent');assert.ok(sent.subject.length<=200);assert.doesNotMatch(sent.subject,/[\uD800-\uDBFF]$/);
    assert.ok(sent.text.includes(projectName));assert.ok(sent.text.includes(company.name));
  }
});

test('mail deployment refuses altered or unverified mail bytes',async t=>{
  const dir=await mkdtemp(path.join(os.tmpdir(),'cws-mail-contract-'));t.after(()=>rm(dir,{recursive:true,force:true}));
  const source={files:{}};
  for(const name of MAIL_PACKAGE_FILES){
    const bytes=await readFile(path.join(ROOT,name));await mkdir(path.dirname(path.join(dir,name)),{recursive:true});await writeFile(path.join(dir,name),bytes);
    source.files[name]=createHash('sha256').update(bytes).digest('hex');
  }
  await assertMailPackage(dir,source);
  const packaged = await import(pathToFileURL(path.join(dir,'workers/mail-relay/index.mjs')));
  let message;
  const env = {CWS_MAIL_PROVIDER:'cloudflare-worker',CWS_MAILER:{fetch:req=>packaged.default.fetch(req,{
    EMAIL:{async send(body){message=body;return {messageId:'packaged-revision'};}},
  })}};
  const dispatch={id:'fixture',recipient:'reader@example.test',expires_at:'2027-01-05'};
  const offered=await sendRevisionEmail(env,dispatch,'https://planning-cop.pages.dev/revisie/?id=fixture');
  assert.equal(offered.status,'sent');
  assert.match(message.html,/href="https:\/\/www\.cws-planning\.com\/inloggen\/#cws-open\?next=%2Frevisie%2F%3Fid%3Dfixture"/);
  assert.match(message.text,/www\.cws-planning\.com/);

  await writeFile(path.join(dir,'functions/api/_billing_email.js'),'changed unverified bytes');await assert.rejects(assertMailPackage(dir,source),/geverifieerde bron/);
});


test('private relay passes exact PDF bytes to native EMAIL.send and rejects arbitrary attachment/header overrides',async()=>{
  const pdf=Uint8Array.from([...new TextEncoder().encode('%PDF-1.7\n'),0x00,0x80,0xff,...new TextEncoder().encode('\n%%EOF')]);
  const content=Buffer.from(pdf).toString('base64');let sent;
  const env={EMAIL:{async send(body){sent=body;return {messageId:'invoice-contract-fixture'};}}};
  const invoice={filename:'CWS-2026-000001.pdf',content};
  const response=await worker.fetch(request({...message,invoice}),env);
  assert.equal(response.status,202);assert.equal(sent.attachments.length,1);
  const attachment=sent.attachments[0];
  assert.ok(attachment.content instanceof ArrayBuffer,'native attachment content must be binary, not base64 or UTF-8 text');
  assert.deepEqual(new Uint8Array(attachment.content),pdf,'binary PDF bytes, including NUL and non-ASCII values, must survive unchanged');
  assert.deepEqual(attachment,{filename:invoice.filename,content:pdf.buffer,type:'application/pdf',disposition:'attachment'});
  assert.equal(sent.replyTo,'info@cws-planning.nl');
  for(const body of [
    {...message,attachments:[invoice]}, {...message,replyTo:'attacker@example.test'},
    {...message,invoice:{...invoice,filename:'../customer.pdf'}},
    {...message,invoice:{...invoice,content:btoa('<html>not a PDF</html>')}},
    {...message,invoice:{...invoice,content:'x'.repeat(1500004)}},
    {...message,invoice:{...invoice,url:'https://attacker.invalid/invoice'}},
  ]) assert.equal((await worker.fetch(request(body),env)).status,400);
});


test('billing legacy transports retain the PDF and reply address and never retry ambiguous responses',async t=>{
  const previous=globalThis.fetch;t.after(()=>{globalThis.fetch=previous;});
  const invoice={filename:'CWS-2026-000001.pdf',content:btoa('%PDF-1.7\nfixture\n%%EOF')};
  const input={recipient:'billing@example.test',invoiceId:1,deliveryKey:'cws-invoice-live-order-fixture-1',subject:'Invoice',text:'Invoice fixture',invoice};
  for(const provider of ['cloudflare','resend']){
    const env={CWS_MAIL_PROVIDER:provider,CWS_MAIL_FROM:'CWS Planning <noreply@cws-planning.com>',RESEND_API_KEY:'fixture-resend',CWS_CLOUDFLARE_EMAIL_API_TOKEN:'fixture-token',CWS_CLOUDFLARE_EMAIL_ACCOUNT_ID:'a'.repeat(32)};
    globalThis.fetch=async(_url,options)=>{
      const message=JSON.parse(options.body);assert.equal(message.reply_to,'info@cws-planning.nl');assert.equal(message.attachments[0].content,invoice.content);assert.equal(message.attachments[0].filename,invoice.filename);
      assert.equal(options.redirect,'manual');if(provider==='resend')assert.equal(options.headers['Idempotency-Key'],input.deliveryKey);
      return new Response(JSON.stringify(provider==='resend'?{id:'fixture-legacy-id'}:{success:true,result:{message_id:'fixture-legacy-id',queued:[input.recipient]}}),{status:200});
    };
    assert.deepEqual(await sendBillingInvoiceEmail(env,input),{status:'sent',id:'fixture-legacy-id'});
    for(const result of ['timeout','request-timeout','server-error','malformed-success']){
      globalThis.fetch=async()=>{if(result==='timeout')throw new Error('fixture timeout');return new Response('{}',{status:result==='server-error'?503:result==='request-timeout'?408:200});};
      assert.deepEqual(await sendBillingInvoiceEmail(env,input),{status:'sending',id:null});
    }
    globalThis.fetch=async()=>new Response('{}',{status:422});assert.deepEqual(await sendBillingInvoiceEmail(env,input),{status:'failed',id:null});
  }
});
