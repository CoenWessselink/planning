import test from 'node:test';
import assert from 'node:assert/strict';
import {onRequestGet, onRequest, onRequestOptions} from '../../../functions/api/platform-mail.js';
import {provisionCompany} from '../../../functions/api/_tenancy.js';
import {dispatchPlanboardMail} from '../../../functions/api/_planboard_revision_mail.js';
import {createMigratedDb} from '../helpers/d1-sqlite.mjs';
import {makeContext, makeRequest} from '../helpers/context.mjs';

const admin = 'operator@example.test';
const owner = 'owner@example.test';
const later = '2099-01-01T00:00:00.000Z';
const stamp = '2026-03-01T12:15:00.000Z';

async function fixture(t) {
  const db = createMigratedDb();
  t.after(()=>db.close());
  await provisionCompany(db,{id:'steel',name:'Steel',ownerEmail:owner,status:'active',welcomeLanguage:'en'});
  await provisionCompany(db,{id:'other',name:'Other',ownerEmail:'other@example.test',status:'active'});
  const request = (query, email=admin, headers={}) => onRequestGet(makeContext(db,
    makeRequest('http://127.0.0.1/api/platform-mail?'+query,{email,headers}),{CWS_PLATFORM_ADMIN_EMAILS:admin}));
  async function read(query='companyId=steel') {
    const response = await request(query);
    assert.equal(response.status,200);
    assert.equal(response.headers.get('Cache-Control'),'no-store');
    const data = await response.json();
    assert.doesNotMatch(JSON.stringify(data),/@|private|token_hash|provider_id|claim_id|https?:|SECRET/i);
    return data.streams;
  }
  return {db,request,read};
}

test('operator only, no write route, no scope inference or ambiguous selectors',async t=>{
  const {db,request} = await fixture(t);
  for (const q of ['companyId=steel','companyId=unknown','source=inbox','']) {
    assert.equal((await request(q,owner)).status,403);
    assert.equal((await request(q,'admin@example.test')).status,403);
  }
  db.sqlite.exec(`
    INSERT INTO cws_support_consents(id,company_id,granted_by,reason,expires_at)
      VALUES('consent','steel','${owner}','Help','${later}');
    INSERT INTO cws_support_sessions(id,company_id,consent_id,actor_email,reason,expires_at)
      VALUES('support','steel','consent','${admin}','Help','${later}');`);
  for (const query of ['source=inbox','companyId=steel','companyId=other']) {
    assert.equal((await request(query,admin,{Cookie:'cws_support=support'})).status,403);
  }
  assert.equal((await request('companyId=absent')).status,404);
  assert.equal((await request('companyId=steel',admin,{'X-CWS-Identity':owner})).status,409);
  for (const q of ['','source=gantt','companyId=steel&companyId=other','companyId=steel&source=inbox',
    'companyId=steel&source=__proto__','companyId=steel&source=constructor','companyId=steel&before=2',
    'source=inbox&before=-1','source=inbox&before=2.1','source=inbox&before=999999999999999999999',
    'source=inbox&before=1&before=2','source=inbox&recipient=abc','companyId=bad!']) {
    assert.equal((await request(q)).status,400,q);
  }
  assert.equal(onRequest().status,405);
  assert.equal(onRequestOptions().headers.get('Allow'),'GET,OPTIONS');
});

function populateRevisions(db) {
  db.sqlite.exec(`
    INSERT INTO app_revisions(tenant_id,project_id,revision_id,snapshot_json,created_by,sequence_no)
      VALUES('steel','p','private-revision','{}','${owner}',1);
    INSERT INTO cws_memberships(company_id,email,role) VALUES('steel','reader@example.test','viewer');
    INSERT INTO cws_revision_dispatch(id,company_id,project_id,revision_id,request_id,actor,recipient,
      created_at,expires_at,notify,mail_status,mail_next_attempt_at,mail_attempted_at,mail_attempts,mail_error_code)
      VALUES('private-gantt','steel','p','private-revision','private-request','${owner}','reader@example.test',
        '${stamp}','${later}',1,'failed','${later}','${stamp}',3,'E_RECIPIENT_SUPPRESSED'),
      ('private-notify-off','steel','p','private-revision','private-no','${owner}','other@example.test',
        '${stamp}','${later}',0,'not_requested',NULL,NULL,0,NULL);
    INSERT INTO cws_planboard_versions VALUES('steel','private-board',1,'private-create','hash','create','Name',0,
      '{}','[]','[]','${stamp}','${owner}');
    INSERT INTO cws_planboard_revisions(company_id,board_id,sequence,board_version,request_id,request_hash,
      presentation_json,original_recipients_json,created_by,created_at)
      VALUES('steel','private-board',1,1,'private-publish','hash','{}','[]','${owner}','${stamp}');
    INSERT INTO cws_planboard_deliveries(id,company_id,board_id,sequence,actor,recipient,created_at,expires_at,
      notify,mail_status,mail_next_attempt_at)
      VALUES('private-link','steel','private-board',1,'${owner}','reader@example.test','${stamp}','${later}',1,'queued','${stamp}');`);
}

test('revision mail respects current authority and separates transport acceptance from manual receipt',async t=>{
  const {db,read} = await fixture(t);
  populateRevisions(db);
  let result = await read();
  assert.equal(result.gantt.items.length,1);
  assert.deepEqual(result.gantt.items[0],{status:'failed',attempts:3,errorCode:'E_RECIPIENT_SUPPRESSED',
    createdAt:stamp,attemptedAt:stamp,nextAttemptAt:later,providerAccepted:false,providerReportedDelivery:false,acknowledgedAt:null});
  assert.equal(result.planboard.items[0].nextAttemptAt,stamp);
  let sends=0;
  await dispatchPlanboardMail(db,{CWS_APP_URL:'https://test.example',CWS_MAIL_PROVIDER:'cloudflare-worker',
    CWS_MAILER:{fetch:async()=>{sends++;return Response.json({accepted:true,deliveryConfirmed:false,
      messageId:'private-id'},{status:202});}}});
  result = await read();
  assert.equal(result.planboard.items[0].attempts,1);
  assert.equal(result.planboard.items[0].providerAccepted,true);
  assert.equal(result.planboard.items[0].providerReportedDelivery,false);
  assert.equal(result.planboard.items[0].acknowledgedAt,null);
  assert.equal(result.planboard.items[0].nextAttemptAt,null);
  db.sqlite.exec(`UPDATE cws_planboard_deliveries SET acknowledged_at='${stamp}';
    UPDATE cws_memberships SET active=0 WHERE email='reader@example.test';`);
  result = await read();
  assert.equal(result.gantt.items[0].nextAttemptAt,null);
  assert.equal(result.planboard.items[0].acknowledgedAt,stamp);
  assert.equal(sends,1);
  db.sqlite.exec("UPDATE cws_revision_dispatch SET mail_status='sending', mail_error_code='ACCEPTANCE_UNCERTAIN', mail_next_attempt_at=NULL WHERE notify=1");
  const uncertain = (await read()).gantt.items[0];
  assert.equal(uncertain.providerAccepted,false);
  assert.equal(uncertain.nextAttemptAt,null);
  assert.equal(uncertain.errorCode,'ACCEPTANCE_UNCERTAIN');
});

test('TEST billing, blocked and accepted invoice rows never advertise a scheduled retry',async t=>{
  const {db,read} = await fixture(t);
  db.sqlite.exec(`INSERT INTO cws_billing_orders(id,company_id,created_by,plan_id,plan_snapshot_json,seller_snapshot_json,
    billing_json,currency,amount_cents,tax_cents,total_cents,tax_rate_bps,mode,request_key,request_fingerprint,
    method,sequence_type,terms_version,consent_at)
    VALUES('private-order','steel','${owner}','plan','{}','{}','{}','EUR',100,21,121,2100,'test','key','hash','ideal','oneoff','v1','${stamp}');
    INSERT INTO cws_billing_invoices(company_id,order_id,kind,mode,source_key,amount_cents,tax_cents,total_cents,snapshot_json)
    VALUES('steel','private-order','invoice','test','private-key',100,21,121,'{}');
    UPDATE cws_billing_invoice_mail SET status='failed',last_error_code='SECRET',attempts=2,claim_id='private-claim',
      provider_message_id='private-provider',next_attempt_at='${later}';`);
  const item = async()=> (await read('companyId=steel&source=invoice')).invoice.items[0];
  assert.equal((await item()).mode,'test');
  assert.equal((await item()).errorCode,'OTHER');
  assert.equal((await item()).attempts,2);
  assert.equal((await item()).nextAttemptAt,null);
  db.sqlite.exec("UPDATE cws_billing_invoice_mail SET mode='live',last_error_code='BILLING_MAIL_FAILED'");
  assert.equal((await item()).nextAttemptAt,later);
  for (const status of ['sending','sent','test_blocked']) {
    db.sqlite.prepare('UPDATE cws_billing_invoice_mail SET status=?').run(status);
    assert.equal((await item()).nextAttemptAt,null);
  }
  assert.equal((await read('companyId=other')).invoice.items.length,0);
});

test('welcome, work packages, invitation and internal inbox remain separate and contain no mail secrets',async t=>{
  const {db,read}=await fixture(t);
  db.sqlite.exec(`
    INSERT INTO cws_inbox_notifications(id,source_kind,source_id,recipient,status,claim_id,message_id)
      VALUES('private-inbox','support','private-case','private@example.test','sent','private-claim','private-provider');
    INSERT INTO cws_planning_shares(id,company_id,assignment_id,project_id,department_id,email,status,token_hash,
      snapshot_json,fingerprint,state_version,created_by,created_at,expires_at,delivery_status)
      VALUES('private-share','steel','a','p','d','reader@example.test','shared','private-hash','{}','hash',1,
        '${owner}','${stamp}','${later}','sent'),
      ('private-off','steel','a','p','d','reader@example.test','shared','private-unused','{}','hash',1,
        '${owner}','${stamp}','${later}','not_requested');
    INSERT INTO cws_invitations(id,company_id,email,display_name,role,token_hash,delivery_status,created_by,expires_at)
      VALUES('private-invite','steel','person@example.test','private-name','viewer','private-token','SECRET','${owner}','${later}');`);
  db.sqlite.exec("UPDATE cws_companies SET settings_json='malformed' WHERE id='other'");
  const previous = db.sqlite.prepare('SELECT total_changes()').get();
  const result=await read();
  assert.equal(result.welcome.items[0].status,'pending');
  assert.equal(result.workPackage.items.length,1);
  assert.equal(result.workPackage.items[0].providerAccepted,true);
  assert.equal(result.workPackage.items[0].attempts,null);
  assert.equal(result.invitation.items[0].status,'unknown');
  assert.equal(result.inbox,undefined);
  assert.deepEqual(Object.keys(await read('source=inbox')),['inbox']);
  assert.equal((await read('source=inbox')).inbox.items[0].kind,'support');
  assert.equal(Object.values(await read('companyId=other')).every(group=>group.items.length===0),true);
  assert.deepEqual(db.sqlite.prepare('SELECT total_changes()').get(),previous);
});

test('index-backed pages stay inside one company across interleaved rows and concurrent inserts',async t=>{
  const {db,read}=await fixture(t);
  const insert=db.sqlite.prepare(`INSERT INTO cws_invitations(id,company_id,email,display_name,role,token_hash,
    delivery_status,created_by,expires_at,created_at) VALUES(?,?,'person@example.test','private','viewer',?,?,'${owner}','${later}','${stamp}')`);
  for(let i=0;i<42;i++) {
    insert.run('private-'+i,i%2?'steel':'other','private-token-'+i,i===1?'not_configured':i%2?'sent':'failed');
  }
  const plans=[];
  const prepare=db.prepare.bind(db);
  t.mock.method(db,'prepare',sql=>{
    if(sql.includes('d.rowid AS position') && sql.includes('company_id=?')) {
      const cursor=sql.includes('d.rowid<?');
      const rows=db.sqlite.prepare('EXPLAIN QUERY PLAN '+sql).all('steel',...(cursor?[4]:[]),21);
      plans.push(rows.map(row=>row.detail).join(' '));
    }
    return prepare(sql);
  });
  const first=(await read()).invitation;
  assert.equal(first.items.length,20);
  assert.ok(first.before>0);
  assert.ok(first.items.every(item=>item.status==='sent'));
  insert.run('new','steel','private-new','failed');
  const next=await read('companyId=steel&source=invitation&before='+first.before);
  assert.equal(next.invitation.before,null);
  assert.deepEqual(next.invitation.items.map(item=>item.status),['not_configured']);
  assert.equal(plans.length,8);
  for(const plan of plans) {
    assert.match(plan,/SEARCH d USING INDEX cws_mail_/);
    assert.doesNotMatch(plan,/USE TEMP B-TREE FOR ORDER BY/);
  }
});

test('operator inbox shows pending messages blocked on settings without mutating or claiming delivery', async t=>{
  const {db,read}=await fixture(t);
  await db.prepare("INSERT INTO cws_inbox_notifications(id,source_kind,source_id,recipient,status) VALUES('private-inbox','demo','private-id','private@example.test','pending')").run();
  const {inbox}=await read('source=inbox');
  assert.equal(inbox.items[0].status,'pending');
  assert.equal(inbox.items[0].waitingForSettings,true);
  assert.equal(inbox.items[0].providerAccepted,false);
  assert.equal(inbox.items[0].providerReportedDelivery,false);
  assert.equal(inbox.items[0].attemptedAt,null);
  assert.equal((await db.prepare("SELECT status FROM cws_inbox_notifications WHERE id='private-inbox'").first()).status,'pending');
});

test('explicit operator correspondence gives recorded recipient and project scope without exposing transport secrets or inventing historical sender',async t=>{
 const {db,request}=await fixture(t);populateRevisions(db);const before=db.sqlite.prepare('SELECT total_changes() AS n').get().n;
 const result=await onRequestGet(makeContext(db,makeRequest('http://127.0.0.1/api/platform-mail?companyId=steel&details=correspondence',{email:admin}),{CWS_PLATFORM_ADMIN_EMAILS:admin,CWS_MAIL_FROM:'CWS Planning <sender@example.test>',RESEND_API_KEY:'SECRET-CREDENTIAL'}));assert.equal(result.status,200,await result.clone().text());const data=await result.json(),gantt=data.streams.gantt.items[0].correspondence;assert.equal(gantt.recipient,'reader@example.test');assert.equal(gantt.recordedActor,owner);assert.equal(gantt.projectId,'p');assert.deepEqual(gantt.projectIds,['p']);assert.equal(gantt.senderAddress,null);assert.equal(gantt.senderAssurance,'not-recorded');assert.equal(gantt.currentSenderAddress,'sender@example.test');assert.equal(gantt.currentSenderAssurance,'current-configuration-only');assert.ok(Number.isSafeInteger(gantt.recordNumber));assert.equal(data.streams.planboard.items[0].correspondence.boardId,'private-board');assert.doesNotMatch(JSON.stringify(data),/token_hash|provider_id|claim_id|SECRET-CREDENTIAL|private-provider|private-request|https?:/);assert.equal(db.sqlite.prepare('SELECT total_changes() AS n').get().n,before);
 assert.equal((await request('companyId=steel&details=correspondence',owner)).status,403);for(const query of ['companyId=steel&details=raw','companyId=steel&details=correspondence&details=correspondence'])assert.equal((await request(query)).status,400);
});
test('recipient metadata uses the original welcome and invoice record rather than current contact addresses',async t=>{
 const {db,request}=await fixture(t);db.sqlite.exec("UPDATE cws_companies SET contact_email='changed@example.test' WHERE id='steel'");const response=await request('companyId=steel&source=welcome&details=correspondence');const data=await response.json();assert.equal(data.streams.welcome.items[0].correspondence.recipient,owner);assert.equal(data.streams.welcome.items[0].correspondence.scope,'company');assert.equal(data.streams.welcome.items[0].correspondence.projectId,null);assert.equal(data.streams.welcome.items[0].correspondence.currentSenderAddress,null);
});

test('operator mail history includes deliberately requested board invitation mail and omits copy-only invitations',async t=>{
 const {db,request,read}=await fixture(t);populateRevisions(db);await db.prepare(`INSERT INTO cws_board_invitations(id,company_id,board_id,first_version,email,display_name,role,scope_json,token_hash,expires_at,access_expires_at,status,delivery_status,created_by,created_at,request_id,request_hash) VALUES('board-invite','steel','private-board',1,'board-reader@example.test','Board reader','viewer','{}','SECRET-TOKEN',?,?,'pending','failed',?,?,'request-board','SECRET-HASH')`).bind(later,later,owner,stamp).run();let response=await request('companyId=steel&source=boardInvitation&details=correspondence');assert.equal(response.status,200);let item=(await response.json()).streams.boardInvitation.items[0];assert.equal(item.status,'failed');assert.equal(item.correspondence.recipient,'board-reader@example.test');assert.equal(item.correspondence.boardId,'private-board');assert.equal(item.correspondence.recordedActor,owner);assert.equal(item.providerAccepted,false);assert.doesNotMatch(JSON.stringify(item),/SECRET|TOKEN|request_hash|token_hash/);await db.prepare("UPDATE cws_board_invitations SET delivery_status='not_requested'").run();assert.equal((await read()).boardInvitation.items.length,0);
});
