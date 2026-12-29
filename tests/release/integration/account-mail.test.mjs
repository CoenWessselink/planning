import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {D1Sqlite,createMigratedDb} from '../helpers/d1-sqlite.mjs';
import {makeContext,makeRequest} from '../helpers/context.mjs';
import worker from '../../../workers/mail-relay/index.mjs';
import {onRequestPost as companies} from '../../../functions/api/companies.js';
import {onRequestPut as users} from '../../../functions/api/users.js';
import {onRequestGet as identity} from '../../../functions/api/identity.js';
import {onRequestGet as status} from '../../../functions/api/platform-mail.js';
import {dispatchServiceMail} from '../../../functions/api/_service_mail.js';
import {provisionCompany} from '../../../functions/api/_tenancy.js';

const owner='registered@example.test', member='member@example.test';
const migration='0035_service_mail.sql';
const bindings='https://planning-cop.pages.dev';
const due="strftime('%Y-%m-%dT%H:%M:%fZ','now','-1 minute')";
const mailRows=db=>db.sqlite.prepare('SELECT * FROM cws_service_mail ORDER BY id').all();

test('mail upgrade and replay retain old rows with no backfill before or after independent UI migrations',async t=>{
  const dir=new URL('../../../migrations/',import.meta.url);
  const files=readdirSync(dir).filter(f=>f.endsWith('.sql')).sort();
  for(const order of ['incremental','fresh']){
    const db=new D1Sqlite();
    t.after(()=>db.close());
    const apply=file=>db.sqlite.exec(readFileSync(new URL(file,dir),'utf8'));
    for (const file of files) if (file<migration || (order==='incremental' && file!==migration)) apply(file);
    await provisionCompany(db,{id:'steel',name:'Steel',ownerEmail:owner,startTrial:true,status:'active',welcomeLanguage:'en'});
    const before=db.sqlite.prepare('SELECT * FROM cws_companies').all();
    apply(migration);
    if(order==='fresh') for (const file of files) if(file>migration) apply(file);
    apply(migration);
    // R20 appends nullable trial dates. They must be NULL on upgrade and
    // every existing field, including the original trial and rights, identical.
    for(const row of before)Object.assign(row,{capacity_trial_until:null,planboard_trial_until:null});
    assert.deepEqual(db.sqlite.prepare('SELECT * FROM cws_companies').all(),before);
    assert.deepEqual(mailRows(db),[]);
    db.sqlite.exec('INSERT INTO cws_service_mail_switch(id) VALUES(1)');
    db.sqlite.prepare("INSERT INTO cws_memberships(company_id,email,role,last_seen_at) VALUES('steel',?,'viewer',CURRENT_TIMESTAMP)").run(member);
    db.sqlite.prepare("UPDATE cws_memberships SET role='planner' WHERE email=?").run(member);
    apply(migration);
    assert.equal(mailRows(db).length,1);
    assert.deepEqual(db.sqlite.prepare('PRAGMA foreign_key_check').all(),[]);
    assert.equal(db.sqlite.prepare('PRAGMA integrity_check').get().integrity_check,'ok');
  }
});

function fixture(t) {
  const db=createMigratedDb(),messages=[];
  t.after(()=>db.close());
  db.sqlite.exec('INSERT INTO cws_service_mail_switch(id) VALUES(1)');
  t.mock.method(globalThis,'fetch',async()=>assert.fail('Remote request not allowed'));
  const env={DB:db,CWS_APP_URL:bindings,CWS_SIGNUP_ENABLED:'true',CWS_PLATFORM_ADMIN_EMAILS:'operator@example.test',
    CWS_MAIL_PROVIDER:'cloudflare-worker',EMAIL:{async send(message){
      messages.push(message);
      if(env.reject) throw Object.assign(new Error('private-provider'),{code:env.reject});
      return {messageId:'private-id-'+messages.length};
    }}
  };
  env.CWS_MAILER={fetch:req=>worker.fetch(req,env)};
  const cron=()=>worker.scheduled({},env);
  const ctx=(path,body,method,email=owner)=>makeContext(db,makeRequest('http://127.0.0.1/api/'+path,{
    email,method,body,headers:{'X-CWS-Company':'steel',Cookie:'cws_company=steel'}}),env);
  const update=async(role,active=true)=>{
    const response=await users(ctx('users',{role,active,email:member},'PUT'));
    assert.equal(response.status,200,await response.text());
  };
  const signIn=async()=>{
    assert.equal((await identity(ctx('identity',undefined,'GET',member))).status,200);
  };
  return {db,env,messages,cron,ctx,update,signIn};
}

test('self-service trial has one dated welcome and one reminder at the end, never after paid conversion',async t=>{
  const {db,messages,cron,ctx}=fixture(t);
  // A reminder is processed after the trial has started. SQLite and the JS clock on
  // Windows may be a few milliseconds apart immediately after inserting the company.
  const registeredAt=Date.now()-60000;
  const signupClock=t.mock.method(Date,'now',()=>registeredAt);
  const start={action:'create',requestId:crypto.randomUUID(),startTrial:true,starterDemo:false,
    name:'Trial',contactEmail:'external@example.test'};
  for(let i=0;i<2;i++)assert.equal((await companies(ctx('companies',start,'POST'))).status,201);
  assert.equal(messages.length,1);
  signupClock.mock.restore();
  assert.match(messages[0].text,/Your free trial ends:/);
  const chooser=new URL(messages[0].text.match(/https:\/\/\S+/)[0]);
  assert.equal(chooser.origin+chooser.pathname+chooser.search,'https://www.cws-planning.com/inloggen/');
  assert.ok(messages[0].html.includes('href="'+chooser.href+'"'));
  const next=new URL(new URLSearchParams(chooser.hash.slice('#cws-open?'.length)).get('next'),bindings);
  assert.equal(next.pathname,'/beheer/');
  assert.equal(next.searchParams.has('start'),false,'a trial welcome is not a purchase request');
  assert.equal(next.searchParams.get('tab'),'overzicht');
  assert.equal(next.searchParams.get('expectedCompany'),mailRows(db)[0].company_id);
  assert.doesNotMatch(messages[0].text,/becomes available once/);
  const [notice]=mailRows(db);
  assert.equal(notice.recipient,owner);
  assert.equal(Date.parse(notice.source_key)-Date.parse(notice.due_at),3*86400000);
  await cron();
  assert.equal(messages.length,1);
  assert.equal(notice.kind,'reminder');
  db.sqlite.exec("UPDATE cws_service_mail SET due_at='2000-01-01'");
  await Promise.all([cron(),cron()]);
  assert.equal(messages.length,2);
  assert.equal(messages[1].to,owner);
  assert.match(messages[1].text,/Trial ends:/);
  assert.match(messages[1].html,/href="https:\/\/www.cws-planning.com\/inloggen\/#cws-open\?next=%2Fbeheer%2F%3Ftab%3Dabonnement%26expectedCompany%3D/);
  assert.equal(mailRows(db)[0].status,'sent');
  await provisionCompany(db,{id:'paid',name:'Paid',ownerEmail:owner,startTrial:true,status:'active',welcomeLanguage:'en'});
  db.sqlite.exec("UPDATE cws_companies SET billing_access_until='2099-01-01' WHERE id='paid'; UPDATE cws_service_mail SET due_at='2000-01-01' WHERE company_id='paid'");
  await cron();
  assert.equal(mailRows(db)[1].status,'cancelled');
  assert.equal(messages.length,2);
});

test('real member updates coalesce, retry known refusals once per claim, and never retry uncertain delivery',async t=>{
  const {db,env,messages,cron,ctx,update,signIn}=fixture(t);
  await provisionCompany(db,{id:'steel',name:'Steel',ownerEmail:owner,status:'active'});
  await update('viewer');
  await signIn();
  await update('viewer');
  assert.deepEqual(mailRows(db),[]);
  await update('planner');
  await update('viewer');
  assert.deepEqual(mailRows(db).map(x=>x.status),['cancelled','pending']);
  env.reject='E_RATE_LIMIT_EXCEEDED';
  await Promise.all([cron(),cron()]);
  await cron();
  assert.equal(messages.length,1);
  assert.match(messages[0].text,/permissions/);
  assert.equal(messages[0].to,member);
  const stream=await status(ctx('platform-mail?companyId=steel&source=service',undefined,'GET','operator@example.test'));
  const result=await stream.json();
  assert.doesNotMatch(JSON.stringify(result),/@|private|recipient|source_id/);
  const last=result.streams.service.items[0];
  assert.equal(last.kind,'permissions');
  assert.equal(last.attempts,1);
  assert.equal(last.errorCode,'E_RATE_LIMIT_EXCEEDED');
  const delay=Date.parse(last.nextAttemptAt)-Date.parse(last.attemptedAt);
  assert.ok(delay>=300000 && delay<310000);
  db.sqlite.exec(`UPDATE cws_service_mail SET due_at=${due} WHERE status='failed'`);
  env.reject=null;
  await Promise.all([cron(),cron()]);
  assert.equal(mailRows(db)[1].status,'sent');
  assert.equal(messages.length,2);
  await update('planner',true);
  env.reject='E_INTERNAL_SERVER_ERROR';
  await cron();
  await cron();
  assert.equal(messages.length,3);
  assert.equal(mailRows(db)[2].status,'sending');
  assert.equal(mailRows(db)[2].error_code,'ACCEPTANCE_UNCERTAIN');
  assert.equal(mailRows(db)[2].due_at,null);
});

test('project access changes are transactional and do not leak the project or disclose an obsolete grant',async t=>{
  const {db,messages,cron,update,signIn}=fixture(t);
  await provisionCompany(db,{id:'steel',name:'Steel',ownerEmail:owner,status:'active'});
  await update('viewer');
  await signIn();
  db.sqlite.prepare(`INSERT INTO cws_project_members(company_id,project_id,email,role,scope_kind,created_by,updated_by)
    VALUES('steel','secret-project',?,'viewer','project',?,?)`).run(member,owner,owner);
  db.sqlite.exec("BEGIN; UPDATE cws_project_members SET role='planner'; ROLLBACK;");
  assert.deepEqual(mailRows(db),[]);
  db.sqlite.exec("UPDATE cws_project_members SET role='planner'");
  await cron();
  assert.equal(messages.length,1);
  assert.doesNotMatch(messages[0].html,/secret-project|registered@example/);
  db.sqlite.exec("UPDATE cws_project_members SET role='viewer'");
  await update('viewer',false);
  await cron();
  assert.equal(messages.length,1);
  assert.equal(mailRows(db)[1].status,'cancelled');
});

test('superseding a permission change while sending also prevents a later retry of that obsolete notice',async t=>{
  const {db,env,cron,update,signIn}=fixture(t);
  await provisionCompany(db,{id:'steel',name:'Steel',ownerEmail:owner,status:'active'});
  await update('viewer');
  await signIn();
  await update('planner');
  let calls=0;
  env.EMAIL.send=async()=>{
    if(++calls===1){
      await update('viewer');
      throw Object.assign(new Error('known refusal'),{code:'E_RATE_LIMIT_EXCEEDED'});
    }
    return {messageId:'newer'};
  };
  await cron();
  assert.deepEqual(mailRows(db).map(x=>x.status),['failed','pending']);
  db.sqlite.exec(`UPDATE cws_service_mail SET due_at=${due} WHERE status='failed'`);
  await cron();
  assert.equal(calls,2);
  assert.deepEqual(mailRows(db).map(x=>x.status),['cancelled','sent']);
});

test('missing service mail configuration has bounded retries',async t=>{
  const {db,messages,update,signIn}=fixture(t);
  await provisionCompany(db,{id:'steel',name:'Steel',ownerEmail:owner,status:'active'});
  await update('viewer');
  await signIn();
  await update('planner');
  const cron=()=>dispatchServiceMail(db,{});
  for(let i=0;i<4;i++) {
    await cron();
    if(i<3)db.sqlite.exec(`UPDATE cws_service_mail SET due_at=${due} WHERE due_at IS NOT NULL`);
  }
  await cron();
  const [row]=mailRows(db);
  assert.equal(row.status,'not_configured');
  assert.equal(row.attempts,4);
  assert.equal(row.due_at,null);
  assert.equal(messages.length,0);
});

test('directly entered, unverified company members do not receive permission mail on withdrawal',async t=>{
  const {db,messages,cron,update}=fixture(t);
  await provisionCompany(db,{id:'steel',name:'Steel',ownerEmail:owner,status:'active'});
  await update('viewer');
  await update('viewer',false);
  await cron();
  assert.equal(messages.length,0);
  assert.deepEqual(mailRows(db),[]);
});
