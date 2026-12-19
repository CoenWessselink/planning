import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../../../workers/mail-relay/index.mjs';
import {provisionCompany} from '../../../functions/api/_tenancy.js';
import {onRequestGet} from '../../../functions/api/platform-mail.js';
import {createMigratedDb} from '../helpers/d1-sqlite.mjs';
import {makeContext,makeRequest} from '../helpers/context.mjs';

const owner='owner@example.test';
function fixture(t,appUrl='https://planning-cop.pages.dev') {
  const db=createMigratedDb(),out=[];
  t.after(()=>db.close());
  const run=sql=>db.sqlite.exec(sql);
  const enable=()=>run('INSERT INTO cws_service_mail_switch(id) VALUES(1)');
  const rows=()=>db.sqlite.prepare('SELECT * FROM cws_service_mail ORDER BY id').all();
  const send=async message=>{out.push(message);return {messageId:'native-'+out.length};};
  const tick=async(transport=send)=>(await worker.scheduled({},{
    DB:db,CWS_APP_URL:appUrl,EMAIL:{send:transport},
  })).service;
  const trial=async(id='trial')=>{
    await provisionCompany(db,{id,name:'A & B Team',ownerEmail:owner,contactEmail:'external@example.test',status:'active'});
    db.sqlite.prepare('UPDATE cws_memberships SET last_seen_at=CURRENT_TIMESTAMP WHERE company_id=?').run(id);
    db.sqlite.prepare("UPDATE cws_companies SET trial_enabled=1,trial_starts_at=strftime('%Y-%m-%dT%H:%M:%fZ','now'),trial_ends_at=strftime('%Y-%m-%dT%H:%M:%fZ','now','+14 days') WHERE id=? AND trial_enabled=0").run(id);
    return db.sqlite.prepare('SELECT * FROM cws_companies WHERE id=?').get(id);
  };
  const read=async companyId=>{
    const email='operator@example.test';
    const response=await onRequestGet(makeContext(db,
      makeRequest('http://127.0.0.1/api/platform-mail?source=service&companyId='+companyId,{email}),
      {CWS_PLATFORM_ADMIN_EMAILS:email}));
    assert.equal(response.status,200);
    return (await response.json()).streams.service.items;
  };
  return {db,run,rows,out,tick,trial,read,enable};
}

test('permission to queue is explicit, never backfills and turning it off cancels pending messages',async t=>{
  const f=fixture(t);
  await f.trial('old');
  f.enable();
  await f.trial('old');
  assert.equal((await f.tick()).checked,0);
  await f.trial();
  assert.equal(f.rows().length,2);
  f.run('DELETE FROM cws_service_mail_switch');
  f.enable();
  assert.ok(f.rows().every(r=>r.status==='cancelled'));
  assert.equal((await f.tick()).checked,0);
  assert.equal(f.out.length,0);
});

test('verified trial owner receives one English message and one reminder three days before expiry',async t=>{
  const f=fixture(t);
  f.enable();
  const company=await f.trial();
  await f.trial();
  const [signup,reminder]=f.rows();
  assert.equal(signup.kind,'trial');
  assert.equal(reminder.kind,'reminder');
  assert.equal(Date.parse(company.trial_ends_at)-Date.parse(reminder.due_at),3*86400000);
  await Promise.all([f.tick(),f.tick()]);
  assert.equal(f.out.length,1);
  assert.equal(f.out[0].to,owner);
  assert.match(f.out[0].subject,/Your trial/);
  assert.match(f.out[0].html,/A &amp; B Team/);
  assert.match(f.out[0].html,/href="https:\/\/www.cws-planning.com\/inloggen\/#cws-open\?next=%2Fbeheer%2F%3Ftab%3Dabonnement%26expectedCompany%3Dtrial"/);
  assert.doesNotMatch(f.out[0].html,/<img\b|\bsrc=|width="560"/i);
  assert.match(f.out[0].html,/>CWS<\/td>/);
  assert.doesNotMatch(f.out[0].html,/pages\.dev|external@/);
  const history=await f.read('trial');
  assert.equal(history[0].kind,'reminder');
  assert.equal(history[0].nextAttemptAt,reminder.due_at);
  assert.equal(history[1].providerAccepted,true);
  assert.equal(history[1].providerReportedDelivery,false);
  assert.doesNotMatch(JSON.stringify(history),/@|native-|A & B|claim_id/);
  assert.deepEqual(await f.read('internal'),[]);
  f.run("UPDATE cws_service_mail SET due_at='2000-01-01' WHERE kind='reminder'");
  await f.tick();
  await f.tick();
  assert.equal(f.out.length,2);
  assert.match(f.out[1].text,/Trial ends/);
  assert.match(f.out[1].subject,/reminder/);
});

test('paid, expired or changed trial, deactivated admin and disabled company suppress stale notices',async t=>{
  const f=fixture(t);
  f.enable();
  for(const id of ['paid','expired','paused','changed']) await f.trial(id);
  f.run(`UPDATE cws_companies SET billing_access_until='2099-01-01' WHERE id='paid';
    UPDATE cws_companies SET trial_ends_at='2000-01-01' WHERE id='expired';
    UPDATE cws_companies SET status='paused' WHERE id='paused';
    INSERT INTO cws_memberships(company_id,email,role) VALUES('changed','second@example.test','admin');
    UPDATE cws_memberships SET active=0 WHERE company_id='changed' AND email='owner@example.test';
    UPDATE cws_service_mail SET due_at='2000-01-01';`);
  await f.tick();
  await f.tick();
  assert.ok(f.rows().every(row=>row.status==='cancelled'));
  assert.equal(f.out.length,0);
});

test('membership and project changes use only current authenticated users and coalesce repeated edits',async t=>{
  const f=fixture(t);
  f.enable();
  f.run(`INSERT INTO cws_memberships(company_id,email,role) VALUES ('internal','reader@example.test','viewer');
    UPDATE cws_memberships SET role='planner' WHERE email='reader@example.test';
    UPDATE cws_memberships SET last_seen_at=CURRENT_TIMESTAMP WHERE email='reader@example.test';`);
  assert.equal(f.rows().length,0);
  f.run(`UPDATE cws_memberships SET role='viewer' WHERE email='reader@example.test';
    INSERT INTO cws_project_members(company_id,email,project_id,role,created_by,updated_by)
      VALUES('internal','reader@example.test','private-P1','viewer','a','a');
    UPDATE cws_project_members SET role='member' WHERE project_id='private-P1';`);
  assert.equal(f.rows().length,2);
  await f.tick();
  assert.equal(f.out.length,1);
  assert.equal(f.out[0].to,'reader@example.test');
  assert.doesNotMatch(f.out[0].text,/private-P1/);
  assert.match(f.out[0].html,/href="https:\/\/www.cws-planning.com\/inloggen\/#cws-open\?next=%2Fapp%2F"/);
  f.run(`UPDATE cws_project_members SET role='planner' WHERE project_id='private-P1';
    UPDATE cws_project_members SET active=0 WHERE project_id='private-P1';`);
  await f.tick();
  assert.equal(f.out.length,1);
  assert.equal(f.rows().at(-1).status,'cancelled');
});

test('uncertain provider outcomes are kept claimed, explicit throttling retries once due',async t=>{
  const f=fixture(t);
  f.enable();await f.trial();
  let requests=0;
  await f.tick(async()=>{requests++;throw new Error('timeout');});
  await f.tick();
  assert.equal(f.rows()[0].status,'sending');
  assert.equal(f.rows()[0].error_code,'ACCEPTANCE_UNCERTAIN');
  assert.equal(f.out.length,0);
  await f.trial('rate');
  await f.tick(async()=>{requests++;throw Object.assign(new Error('throttled'),{code:'E_RATE_LIMIT_EXCEEDED'});});
  assert.equal(f.rows()[2].status,'failed');
  assert.ok(Date.parse(f.rows()[2].due_at)>Date.now());
  await f.tick();assert.equal(f.out.length,0);
  f.run("UPDATE cws_service_mail SET due_at='2000-01-01' WHERE status IN('failed','sending')");
  await f.tick();assert.equal(f.out.length,1);
  assert.equal(f.rows()[2].attempts,2);
  assert.equal(f.rows()[0].attempts,1);
  assert.equal(requests,2);
});

test('preview service notices stay on the test workspace, including permission changes',async t=>{
  const origin='https://r05-staging.planning-cop.pages.dev';
  const f=fixture(t,origin);
  f.enable();
  await f.trial();
  f.run("INSERT INTO cws_memberships(company_id,email,role,last_seen_at) VALUES('internal','preview@example.test','viewer',CURRENT_TIMESTAMP); UPDATE cws_memberships SET role='planner' WHERE email='preview@example.test';");
  await f.tick();
  assert.equal(f.out.length,2);
  assert.ok(f.out.find(m=>m.to===owner).text.endsWith(origin+'/beheer/?tab=abonnement&expectedCompany=trial'));
  assert.ok(f.out.find(m=>m.to==='preview@example.test').text.endsWith(origin+'/app/'));
  for(const mail of f.out) {
    assert.ok(mail.html.includes(origin));
    assert.doesNotMatch(mail.text+mail.html,/app\.cws-planning\.com/);
  }
  assert.equal((await f.tick()).checked,0);
});

test('missing or unexpected service mail origins never send a fallback production link',async t=>{
  for(const origin of ['', 'http://app.cws-planning.com', 'https://app.cws-planning.com.example.test',
    'https://app.cws-planning.com/?lang=en', 'https://user@app.cws-planning.com', 'https://random.planning-cop.pages.dev']) {
    const f=fixture(t,origin);
    f.enable();
    await f.trial();
    assert.deepEqual((await f.tick()).statuses,['not_configured']);
    assert.equal(f.out.length,0);
    assert.ok(Date.parse(f.rows()[0].due_at)>Date.now());
  }
});
