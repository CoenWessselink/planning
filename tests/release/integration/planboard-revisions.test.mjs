import assert from 'node:assert/strict';
import test from 'node:test';
import { createMigratedDb } from '../helpers/d1-sqlite.mjs';
import { makeContext, makeRequest } from '../helpers/context.mjs';
import { provisionCompany } from '../../../functions/api/_tenancy.js';
import * as boards from '../../../functions/api/planboards.js';
import * as publications from '../../../functions/api/planboard-revisions.js';

const admin = 'owner@example.test', guest = 'guest@example.test', partner = 'partner@example.test';
const name = 'Montage', boardId = 'assembly', company = 'assembly-tenant';
const document = {view:'list',columns:[{id:'m',name:'Montage'}],rows:[{id:'row',cells:{m:'Hal B'}}]};
const original = {action:'publish',boardId,version:1,requestId:'publish-1',presentation:{period:'week',filters:['B']},
  originalRecipients:[guest.toUpperCase(),guest,partner]};

async function fixture(t) {
  const db = createMigratedDb();
  t.after(()=>db.close());
  await provisionCompany(db,{id:company,name:'Constructie',ownerEmail:admin,status:'active'});
  const request = (path, method, body, email=admin, tenant=company) => makeContext(db,makeRequest(
    'http://127.0.0.1'+path,{method,body,email,headers:tenant?{Cookie:'cws_company='+tenant,'X-CWS-Company':tenant}:{}}));
  const board = (body,email,tenant) => boards.onRequestPost(request('/api/planboards','POST',body,email,tenant));
  const write = (body,email,tenant) => publications.onRequestPost(request('/api/planboard-revisions','POST',body,email,tenant));
  const read = (query,email,tenant) => publications.onRequestGet(request('/api/planboard-revisions?'+query,'GET',undefined,email,tenant));
  assert.equal((await board({action:'create',version:0,requestId:'create',boardId,name,document})).status,200);
  return {db,request,board,write,read};
}
async function ok(response,status=200) {
  const data = await response.json();
  assert.equal(response.status,status,JSON.stringify(data));
  return data;
}

test('published board, view settings and original recipients survive edits, retries and later deliveries',async t=>{
  const {db,board,write,read} = await fixture(t);
  const responses = await Promise.all([write(original),write(original)]);
  assert.deepEqual(responses.map(r=>r.status).sort(),[200,201]);
  const published = await responses[0].json(), retried = await responses[1].json();
  assert.equal(published.revision.revNo,'R01');
  assert.deepEqual(retried.deliveries,published.deliveries);
  assert.deepEqual(published.deliveries.map(d=>d.recipient),[guest,partner]);
  const link = published.deliveries[0].id;
  await ok(await board({action:'save',boardId,version:1,requestId:'save-2',name:'Veranderd',
    document:{...document,rows:[]}}));
  const shared = await ok(await read('id='+link,guest,null));
  assert.deepEqual(shared.revision.document,document);
  assert.deepEqual(shared.revision.presentation,original.presentation);
  assert.equal(shared.revision.name,name);
  assert.equal(shared.acknowledgedAt,null);
  assert.equal(shared.revision.originalRecipients,undefined);
  assert.equal((await read('id='+link,partner,null)).status,404);
  assert.equal((await write({...original,presentation:{}})).status,409);
  const second = await ok(await write({...original,requestId:'publish-2',version:2,originalRecipients:[]}),201);
  assert.equal(second.revision.revNo,'R02');
  const deliveries = {action:'share',boardId,sequence:1,requestId:'share-1',recipient:'later@example.test'};
  const extra = await ok(await write(deliveries),201);
  assert.equal((await ok(await write(deliveries))).delivery.id,extra.delivery.id);
  assert.equal((await write({...deliveries,sequence:2})).status,409);
  const history = await ok(await read('boardId=assembly&sequence=1'));
  assert.deepEqual(history.revision.originalRecipients,[guest,partner]);
  assert.equal(history.deliveries.length,3);
  assert.deepEqual((await ok(await read('boardId=assembly'))).revisions.map(r=>r.sequence),[2,1]);
  assert.deepEqual((await ok(await read('boardId=assembly&before=2'))).revisions.map(r=>r.sequence),[1]);
  assert.throws(()=>db.sqlite.exec("UPDATE cws_planboard_revisions SET board_version=2"),/IMMUTABLE/);
  assert.throws(()=>db.sqlite.exec("DELETE FROM cws_planboard_deliveries"),/IMMUTABLE/);
  assert.throws(()=>db.sqlite.exec("UPDATE cws_planboard_deliveries SET recipient='wrong@example.test'"),/IMMUTABLE/);
});

test('named guest can find and acknowledge one revision without a seat, board access or access to another tenant',async t=>{
  const {db,request,board,write,read} = await fixture(t);
  const other = 'other-tenant', outsider = 'other-owner@example.test';
  await provisionCompany(db,{id:other,name:'Andere firma',ownerEmail:outsider,status:'active'});
  await ok(await board({action:'create',version:0,requestId:'create',boardId,name:'Ander bedrijf',document},outsider,other));
  const ours = await ok(await write(original),201), id=ours.deliveries[0].id;
  const theirs = await ok(await write({...original,originalRecipients:[partner]},outsider,other),201);
  assert.equal((await read('id='+theirs.deliveries[0].id,guest,null)).status,404);
  assert.equal((await read('id='+id,outsider,other)).status,404);
  assert.equal((await write({action:'revoke',id},outsider,other)).status,404);
  assert.equal((await ok(await read('mine=1',guest,null))).shared.length,1);
  assert.equal((await boards.onRequestGet(request('/api/planboards?id=assembly','GET',undefined,guest,company))).status,403);
  assert.equal((await write({action:'publish',boardId,version:1,requestId:'guest'},guest,company)).status,403);
  assert.equal((await read('boardId=assembly&sequence=1',guest,company)).status,403);
  const ack = {action:'acknowledge',id};
  assert.equal((await write(ack,partner,null)).status,404);
  const receipt = await ok(await write(ack,guest,null));
  assert.ok(receipt.acknowledgedAt);
  assert.equal((await ok(await write(ack,guest,null))).acknowledgedAt,receipt.acknowledgedAt);
  assert.equal(db.sqlite.prepare('SELECT count(*) n FROM cws_memberships WHERE email=?').get(guest).n,0);
  assert.ok((await ok(await write({action:'revoke',id}))).delivery.revokedAt);
  assert.equal((await read('id='+id,guest,null)).status,404);
  assert.equal((await write(ack,guest,null)).status,404);
  assert.deepEqual((await ok(await read('mine=1',guest,null))).shared,[]);
  assert.equal((await read('id='+ours.deliveries[1].id,partner,null)).status,200);
});

test('entitlement, sender and recipient access are rechecked and expired links cannot be used',async t=>{
  const {db,write,read} = await fixture(t);
  db.sqlite.prepare("INSERT INTO cws_memberships(company_id,email,role) VALUES(?,?,'viewer')").run(company,guest);
  const planner='planner@example.test';
  db.sqlite.prepare("INSERT INTO cws_memberships(company_id,email,role) VALUES(?,?,'planner')").run(company,planner);
  const published = await ok(await write(original,planner),201);
  const [memberLink,guestLink]=published.deliveries.map(row=>row.id);
  db.sqlite.prepare("UPDATE cws_companies SET module_ids_json='[\"gantt\"]' WHERE id=?").run(company);
  assert.equal((await read('id='+memberLink,guest,null)).status,404);
  db.sqlite.prepare("UPDATE cws_companies SET module_ids_json='[\"*\"]',status='paused' WHERE id=?").run(company);
  assert.equal((await read('id='+memberLink,guest,null)).status,404);
  db.sqlite.prepare("UPDATE cws_companies SET status='active' WHERE id=?").run(company);
  assert.equal((await read('id='+memberLink,guest,null)).status,200);
  db.sqlite.prepare("UPDATE cws_memberships SET active=0 WHERE company_id=? AND email=?").run(company,guest);
  assert.equal((await read('id='+memberLink,guest,null)).status,404);
  assert.equal((await write({...original,requestId:'disabled'})).status,409);
  db.sqlite.prepare("DELETE FROM cws_memberships WHERE company_id=? AND email=?").run(company,guest);
  assert.equal((await read('id='+memberLink,guest,null)).status,404);
  db.sqlite.prepare("UPDATE cws_memberships SET role='viewer' WHERE company_id=? AND email=?").run(company,planner);
  assert.equal((await read('id='+guestLink,partner,null)).status,404);
  db.sqlite.prepare(`INSERT INTO cws_planboard_deliveries(id,company_id,board_id,sequence,request_id,actor,recipient,created_at,expires_at)
    VALUES('expired',?,?,1,'expired',?,?,datetime('now','-8 days'),datetime('now','-1 day'))`).run(company,boardId,admin,guest);
  assert.equal((await read('id=expired',guest,null)).status,404);
  assert.equal((await write({action:'acknowledge',id:'expired'},guest,null)).status,404);
});

test('pinned board PDF retains original bytes and uses the same recipient grant as the document',async t=>{
  const {db,request,write,read} = await fixture(t);
  const files = await import('../../../functions/api/files.js');
  const bytes = '%PDF-1.7\n1 0 obj\n<< /Type /Catalog >>\nendobj\n%%EOF';
  const fileRequest = request('/api/files?name=planbord.pdf&category=planning','POST',bytes);
  fileRequest.request.headers.set('Content-Type','application/pdf');
  const {file} = await ok(await files.onRequestPost(fileRequest),201);
  const planner='other-planner@example.test';
  db.sqlite.prepare("INSERT INTO cws_memberships(company_id,email,role) VALUES(?,?,'planner')").run(company,planner);
  const body = {...original,pdfFileId:file.id};
  assert.equal((await write(body,planner)).status,409);
  assert.equal((await write({...body,pdfFileId:'absent'})).status,409);
  const published = await ok(await write(body),201), id=published.deliveries[0].id;
  assert.equal(published.revision.hasPdf,true);
  assert.equal((await files.onRequestDelete(request('/api/files?id='+file.id,'DELETE'))).status,409);
  assert.throws(()=>db.sqlite.prepare('DELETE FROM cws_file_chunks WHERE file_id=?').run(file.id),/REVISION_PDF_IMMUTABLE/);
  const query = 'id='+id+'&format=pdf';
  assert.equal((await read(query,partner,null)).status,404);
  const download=await read(query,guest,null);
  assert.equal(download.status,200);
  assert.equal(download.headers.get('Content-Type'),'application/pdf');
  assert.equal(await download.text(),bytes);
  await ok(await write({action:'revoke',id}));
  assert.equal((await read(query,guest,null)).status,404);
});

async function mailHarness(t) {
  const {db,board,write,read} = await fixture(t);
  const {default: relay} = await import('../../../workers/mail-relay/index.mjs');
  const sent = [];
  let outcome = 'accept';
  const env = {DB:db,CWS_APP_URL:'https://planning-cop.pages.dev',EMAIL:{async send(message) {
    sent.push(message);
    if (outcome === 'reject') throw Object.assign(new Error(),{code:'E_RATE_LIMIT_EXCEEDED'});
    if (outcome === 'ambiguous') throw new Error('test interrupted transport');
    return {messageId:'synthetic-'+sent.length};
  }}};
  const history = () => read('boardId='+boardId+'&sequence=1').then(ok);
  return {db,board,write,read,sent,env,history,cron:()=>relay.scheduled({},env),setOutcome:next=>{outcome=next;}};
}

test('planboard notification opt-in, replay, deduplication and private link from the scheduled relay',async t=>{
  const {write,sent,cron,history,read} = await mailHarness(t);
  const input = {...original,sendEmail:true};
  const [a,b] = await Promise.all([write(input),write(input)]);
  assert.deepEqual([a.status,b.status].sort(),[200,201]);
  const published = await a.json();
  assert.ok(published.deliveries.every(d=>d.mailStatus==='queued' && d.mailAttempts===0));
  assert.equal(sent.length,0);
  assert.equal((await write(original)).status,409);
  assert.equal((await write({...original,requestId:'malformed',sendEmail:'false'})).status,400);
  const create = {action:'share',boardId,sequence:1,requestId:'manual',recipient:'manual@example.test'};
  const manual = (await ok(await write(create),201)).delivery;
  assert.equal(manual.mailStatus,'not_requested');
  assert.equal((await write({...create,sendEmail:true})).status,409);
  await Promise.all([cron(),cron()]);
  await cron();
  assert.equal(sent.length,2);
  assert.deepEqual(sent.map(row=>row.to).sort(),[guest,partner]);
  for (const delivery of published.deliveries) {
    const message = sent.find(x=>(x.to)===delivery.recipient);
    assert.match(message.subject,/Planning revision R01 — Montage — CWS Planning/);
    assert.match(message.text,/Constructie shared a saved board revision/);
    assert.match(message.text,/Shared by: owner \(owner@example\.test\)/);
    const link = new URL(message.text.match(/https:\/\/[^\s]+/)[0]);
    assert.equal(link.origin,'https://www.cws-planning.com');
    assert.equal(link.pathname,'/inloggen/');
    const reader=new URL(new URLSearchParams(link.hash.slice('#cws-open?'.length)).get('next'),'https://app.cws-planning.com');
    assert.equal(reader.pathname,'/revisie/');
    assert.equal(reader.searchParams.get('kind'),'planboard');
    assert.equal(reader.searchParams.get('id'),delivery.id);
    assert.ok(!message.text.includes(delivery.recipient===guest?partner:guest));
    assert.ok(!message.text.includes('Hal B'));
    assert.equal((await read('id='+delivery.id,delivery.recipient,null)).status,200);
    assert.equal((await read('id='+delivery.id,'someone-else@example.test',null)).status,404);
  }
  const delivered = (await history()).deliveries.filter(d=>d.id!==manual.id);
  assert.ok(delivered.every(d=>d.mailStatus==='sent' && d.mailAttempts===1 && d.nextMailAttemptAt===null));
  assert.equal((await write({...create,requestId:'mail-share',sendEmail:true})).status,201);
  await cron();
  assert.equal(sent.length,3);
});

test('planboard retry requires a known failure, matching attempt and original sender; ambiguous mail stays held',async t=>{
  const {db,write,sent,cron,history,setOutcome} = await mailHarness(t);
  const selected = {...original,sendEmail:true,originalRecipients:[guest]};
  const delivery = (await ok(await write(selected),201)).deliveries[0];
  setOutcome('reject');
  await cron();
  let current = (await history()).deliveries[0];
  assert.equal(current.mailStatus,'failed');
  assert.equal(current.mailAttempts,1);
  assert.ok(current.nextMailAttemptAt);
  await cron();
  assert.equal(sent.length,1);
  const retry = {action:'retry-mail',id:delivery.id,mailAttempts:1};
  db.sqlite.prepare("INSERT INTO cws_memberships(company_id,email,role) VALUES(?,?,'planner')").run(company,partner);
  assert.equal((await write(retry,partner)).status,409);
  assert.equal((await write({...retry,mailAttempts:0})).status,400);
  assert.equal((await ok(await write(retry))).delivery.mailStatus,'queued');
  assert.equal((await write(retry)).status,409);
  setOutcome('ambiguous');
  await Promise.all([cron(),cron()]);
  current = (await history()).deliveries[0];
  assert.equal(current.mailStatus,'uncertain');
  assert.equal(current.mailAttempts,2);
  assert.equal(current.nextMailAttemptAt,null);
  assert.equal((await write({...retry,mailAttempts:2})).status,409);
  await cron();
  assert.equal(sent.length,2);
});

test('scheduled planboard mail skips permission changes, revoked links and expired recipients',async t=>{
  const {db,write,sent,cron,history} = await mailHarness(t);
  await ok(await write({...original,originalRecipients:[]}),201);
  const create = async recipient => (await ok(await write({action:'share',boardId,sequence:1,requestId:crypto.randomUUID(),
    recipient,sendEmail:true}),201)).delivery;
  const revoked = await create(guest);
  assert.equal((await ok(await write({action:'revoke',id:revoked.id}))).delivery.mailStatus,'cancelled');
  db.sqlite.prepare("INSERT INTO cws_memberships(company_id,email,role) VALUES(?,?,'viewer')").run(company,partner);
  await create(partner);
  db.sqlite.prepare('UPDATE cws_memberships SET active=0 WHERE company_id=? AND email=?').run(company,partner);
  await create('licence@example.test');
  db.sqlite.prepare("UPDATE cws_companies SET module_ids_json='[\"gantt\"]' WHERE id=?").run(company);
  await cron();
  db.sqlite.prepare("UPDATE cws_companies SET module_ids_json='[\"*\"]' WHERE id=?").run(company);
  db.sqlite.prepare(`INSERT INTO cws_planboard_deliveries(id,company_id,board_id,sequence,actor,recipient,created_at,
    expires_at,notify,mail_status,mail_next_attempt_at) VALUES('expired-mail',?,?,1,?,'old@example.test',
    '2000-01-01','2000-01-07',1,'queued','2000-01-01')`).run(company,boardId,admin);
  await cron();
  assert.equal(sent.length,0);
  assert.ok((await history()).deliveries.every(d=>d.mailStatus==='cancelled' && !d.nextMailAttemptAt));
});

test('a due known rejection retries automatically once and keeps the same personal link', async t=>{
  const {db,write,sent,cron,history,setOutcome} = await mailHarness(t);
  const input = {...original,originalRecipients:[guest],sendEmail:true};
  const link = (await ok(await write(input),201)).deliveries[0];
  setOutcome('reject');
  await cron();
  const rejected = (await history()).deliveries[0];
  assert.equal(rejected.mailStatus,'failed');
  assert.ok(rejected.nextMailAttemptAt);
  db.sqlite.prepare("UPDATE cws_planboard_deliveries SET mail_next_attempt_at='2000-01-01' WHERE id=?").run(link.id);
  setOutcome('accept');
  await Promise.all([cron(),cron()]);
  const replay = (await ok(await write(input))).deliveries[0];
  assert.equal(replay.id,link.id);
  assert.equal(replay.mailStatus,'sent');
  assert.equal(replay.mailAttempts,2);
  assert.equal(replay.nextMailAttemptAt,null);
  assert.equal(sent.length,2);
  assert.equal(sent[0].text,sent[1].text);
});

test('restricted board links and PDFs are archived from the server selection and retain only permitted data',async t=>{
  const {db,board,write,read}=await fixture(t);
  const columns=[{id:'date',name:'Datum'},{id:'job',name:'Taak'},{id:'price',name:'Privé',hidden:true},
    {id:'calc',name:'Bedrag',formula:{source:'=C*2',refs:{C:'price'}}},{id:'cost',name:'Kosten'}];
  const rows=['2026-12-13','2026-12-14','15.12.2026','16-12-2026','2026-12-17','2026-12-18','2026-12-19','31/02/2026',''].map((day,i)=>({
    id:'secret-'+i,hidden:i===2,metadata:'secret',cells:{date:day,job:{text:'Taak '+i,comment:'secret',href:'https://example.test/secret',style:{color:'#ffffff',hiddenData:'secret'}},price:'123456',cost:'secret'}
  }));
  await ok(await board({action:'save',version:1,requestId:'save',boardId,name,document:{view:'list',columns,rows}}));
  const options={scope:'period',dateColumn:'date',period:{start:'2026-12-14',end:'2026-12-18'},columns:[0,1,2,3],rows:[0,1,2,3,5,6,7,8],lang:'nl',note:'Voor ontvangst'};
  const data={...original,version:2,presentation:options};
  // Either concurrent request may finish the PDF and commit first.
  const [created,retry]=(await Promise.all([write(data),write(data)])).sort((a,b)=>b.status-a.status);
  const result=await ok(created,201), replay=await ok(retry,200);
  assert.equal(result.replayed,false);
  assert.equal(replay.replayed,true);
  assert.deepEqual(replay.revision,result.revision);
  assert.deepEqual(replay.deliveries.map(d=>d.id).sort(),result.deliveries.map(d=>d.id).sort());
  assert.equal(result.revision.hasPdf,true);
  const id=result.deliveries[0].id;
  const response=await ok(await read('id='+id,guest,null));
  const doc=response.revision.document;
  assert.deepEqual(doc.rows.map(row=>row.cells.c1.text),['Taak 1','Taak 3','Taak 5']);
  assert.deepEqual(doc.columns.map(c=>c.name),['Datum','Taak','Bedrag']);
  assert.doesNotMatch(JSON.stringify(response),/secret|123456|246912|Privé|Kosten|Taak [024678]|dateColumn|digest/);
  const pdf=()=>read('id='+id+'&format=pdf',guest,null);
  const bytes=Buffer.from(await (await pdf()).arrayBuffer());
  assert.equal(bytes.subarray(0,5).toString(),'%PDF-');
  assert.equal((await db.prepare('SELECT count(*) AS n FROM cws_files').first()).n,1);
  await ok(await board({action:'save',version:2,requestId:'edit',boardId,name,document}));
  assert.deepEqual(await ok(await read('id='+id,guest,null)),response);
  assert.deepEqual(Buffer.from(await (await pdf()).arrayBuffer()),bytes);
  const secondary=await ok(await write({action:'share',boardId,sequence:1,requestId:'followup',recipient:'second@example.test'}),201);
  assert.deepEqual((await ok(await read('id='+secondary.delivery.id,'second@example.test',null))).revision,response.revision);
  await ok(await write({action:'revoke',id}));
  assert.equal((await pdf()).status,404);
  assert.equal((await read('id='+id,guest,null)).status,404);
});

test('reject ambiguous dates, empty projections, arbitrary attachments and ignored scope without storing files',async t=>{
  const {db,write}=await fixture(t);
  const period={start:'2026-02-01',end:'2026-02-28'};
  const p={scope:'period',period,dateColumn:'m',columns:[0],rows:[0]};
  for(const [changes,code] of [[{},422],[{scope:'full-board'},400],[{scope:'other'},400],
    [{period:{...period,end:'2026-02-30'}},400],[{dateColumn:'absent'},400],[{columns:[1]},400],[{rows:[0,0]},400]]){
    assert.equal((await write({...original,presentation:{...p,...changes}})).status,code);
  }
  assert.equal((await write({...original,presentation:p,pdfFileId:'another-file'})).status,400);
  const visible={scope:'visible',rows:[0],columns:[0]};
  assert.equal((await write({...original,presentation:visible,originalRecipients:['bad']})).status,400);
  db.failBatchAt=2;
  assert.equal((await write({...original,presentation:visible})).status,500);
  assert.equal((await db.prepare('SELECT count(*) AS n FROM cws_files').first()).n,0);
  assert.equal((await db.prepare('SELECT count(*) AS n FROM cws_planboard_revisions').first()).n,0);
  db.failBatchAt=-1;
  await ok(await write({...original,presentation:visible}),201);
});

test('sparse cell selection stays sparse and keeps formula dependencies and old readers within scope',async t=>{
  const {db,board,write,read}=await fixture(t);
  const doc={view:'list',private:'SECRET',
    columns:[{id:'one',name:'Ploeg'},{id:'cost',name:'Aantal'},{id:'hours',name:'Uren',formula:{source:'=B*2',refs:{B:'cost'}}}],
    rows:[{id:'SECRET-0',cells:{one:{text:'A',href:'https://example.test/SECRET',comment:'SECRET'},cost:'9876',hours:'SECRET'}},
      {id:'SECRET-1',hidden:true,cells:{one:'SECRET'}},{id:'SECRET-2',cells:{one:'SECRET',cost:'5'}}]};
  await ok(await board({action:'save',boardId,version:1,requestId:'save-s',name,document:doc}));
  const presentation={scope:'cells-v1',note:'Voor maandag',filters:['SECRET'],rows:[0,2],columns:[0,1,2],mask:['0,2','1,2']};
  const action={...original,action:'publish-selection',requestId:'sparse-1',version:2,
    presentation,originalRecipients:[guest],sendEmail:true};
  for(const override of [{scope:'full-board'},{scope:'visible'},{mask:[]},{mask:['0,2','0,0']},{mask:['0,2','1,3']},
    {rows:[0,1]},{mask:['0,2','1,']},{mask:['2','1,2']},{mask:['0,2','-1']},{mask:['0,2']}])
    assert.equal((await write({...action,presentation:{...presentation,...override}})).status,400);
  assert.equal((await write({...action,pdfFileId:'full'})).status,400);
  const pub=await ok(await write(action),201), id=pub.deliveries[0].id;
  assert.equal(pub.revision.sequence,1);
  assert.match(id,/^s~/);
  assert.equal(pub.deliveries[0].mailStatus,'queued');
  assert.equal((await ok(await write(action))).deliveries[0].id,id);
  assert.equal((await write({...action,presentation:{...presentation,mask:['0,1','1,2']}})).status,409);
  await ok(await board({action:'save',boardId,version:2,requestId:'clear-s',name,document}));
  const data=await ok(await read('id='+id,guest,null));
  assert.doesNotMatch(JSON.stringify(data),/SECRET|9876|19752|mask|digest/);
  assert.deepEqual(data.revision.document.rows,[{id:'r0',cells:{c0:{text:'A'}}},{id:'r1',cells:{c1:{text:'5'},c2:{text:'10'}}}]);
  assert.deepEqual(data.revision.presentation,{scope:'cells-v1',view:'list',note:presentation.note});
  assert.equal((await read('id='+id+'&format=pdf',guest,null)).status,200);
  assert.equal((await read('id='+id,partner,null)).status,404);
  await ok(await write({action:'acknowledge',id},guest,null));
  const later=await ok(await write({action:'share',boardId,sequence:1,requestId:'share-s',recipient:partner}),201);
  assert.match(later.delivery.id,/^s~/);
  assert.deepEqual((await ok(await read('id='+later.delivery.id,partner,null))).revision,data.revision);
  await ok(await write({action:'revoke',id}));
  assert.equal((await read('id='+id,guest,null)).status,404);
  await assert.rejects(async()=>db.prepare(`INSERT INTO cws_planboard_deliveries
    (id,company_id,board_id,sequence,actor,recipient,created_at,expires_at)
    SELECT 'legacy',company_id,board_id,sequence,actor,'old@example.test',created_at,expires_at
    FROM cws_planboard_deliveries WHERE id=?`).bind(id).run(),/SCOPE_MISMATCH/);
});

test('sparse board fits 5000 rows by 256 columns and rejects both larger dimensions before storage',async t=>{
  const {board,write,read}=await fixture(t);
  const columns=Array.from({length:256},(_,i)=>({id:'c'+i,name:'Column '+i}));
  const rows=Array.from({length:5000},(_,i)=>({id:'r'+i,cells:{c255:'Day '+i}}));
  const save=(cols,records)=>board({action:'save',boardId,version:1,requestId:'limit',name,document:{view:'list',columns:cols,rows:records}});
  assert.equal((await save([...columns,{id:'max',name:'extra'}],rows)).status,400);
  assert.equal((await save(columns,[...rows,{id:'extra',cells:{}}])).status,400);
  await ok(await save(columns,rows));
  const presentation={scope:'cells-v1',rows:[0,4999],columns:[255],mask:['255','255']};
  const pub=await ok(await write({...original,action:'publish-selection',version:2,presentation}),201);
  const result=await ok(await read('id='+pub.deliveries[0].id,guest,null));
  assert.deepEqual(result.revision.document.rows.map(row=>row.cells.c0.text),['Day 0','Day 4999']);
});

test('board recipient picker only returns active accounts in this company to the current board publisher',async t=>{
  const {db,read}=await fixture(t);
  await provisionCompany(db,{id:'separate',name:'Separate',ownerEmail:'other@example.test',status:'active'});
  const add=db.sqlite.prepare(`INSERT INTO cws_memberships(company_id,email,display_name,role,active,access_scope,department_ids_json)
    VALUES(?,?,'Employee',?,?,?,'["dep"]')`);
  add.run(company,'active@example.test','viewer',1,'company');
  add.run(company,'planner@example.test','planner',1,'company');
  add.run(company,'disabled@example.test','viewer',0,'company');
  add.run(company,'project@example.test','viewer',1,'projects');
  const query='boardId=assembly&recipients=1';
  const emailList=data=>data.candidates.map(item=>item.email).sort();
  const result=await ok(await read(query));
  assert.equal(result.companyId,company);
  assert.deepEqual(emailList(result),['active@example.test',admin,'planner@example.test']);
  assert.deepEqual(emailList(await ok(await read(query,'planner@example.test'))),emailList(result));
  assert.equal((await read(query,'active@example.test')).status,403);
  assert.equal((await read(query,'project@example.test')).status,403);
  assert.deepEqual((await ok(await read('boardId=absent&recipients=1'))).candidates,[]);
  assert.deepEqual(result.candidates.find(row=>row.email==='active@example.test').departmentIds,['dep']);
});

test('full-board review is tenant and board scoped, read-only and excludes selections and withdrawn grants',async t=>{
  const {db,read,write,board}=await fixture(t);
  const review='boardId=assembly&review=full-board';
  const first=await ok(await write(original),201); // Legacy full board without a scope
  const another=await ok(await write({...original,requestId:'new',presentation:{scope:'full-board'},originalRecipients:[guest]}),201);
  const extra=await ok(await write({action:'share',boardId,sequence:1,requestId:'later',recipient:'later@example.test'}),201);
  await ok(await write({...original,requestId:'selection',action:'publish-selection',
    presentation:{scope:'visible',columns:[0],rows:[0],lang:'nl'}}),201);
  await ok(await board({action:'create',version:0,requestId:'new-board',boardId:'b',name,document}));
  await ok(await write({...original,requestId:'new-board',boardId:'b'}),201);
  assert.deepEqual((await ok(await read(review))).fullLinks.map(x=>x.revNo),['R01','R02','R01','R01']);
  const [one,two]=first.deliveries;
  assert.equal((await read('id='+one.id,guest,null)).status,200);
  await ok(await write({action:'revoke',id:two.id}));
  db.sqlite.prepare(`INSERT INTO cws_planboard_deliveries(id,company_id,board_id,sequence,request_id,actor,recipient,created_at,expires_at)
    VALUES('expired',?,?,1,'expired',?,?,datetime('now','-8 days'),datetime('now','-1 day'))`).run(company,boardId,admin,guest);
  const result=await ok(await read(review));
  assert.deepEqual(result.fullLinks.map(x=>x.id),[extra.delivery.id,another.deliveries[0].id,one.id]);
  assert.equal(result.before,null);
  assert.doesNotMatch(JSON.stringify(result),/document|presentation|originalRecipients|pdf_file_id/);
  const viewer='viewer@example.test';
  db.sqlite.prepare("INSERT INTO cws_memberships(company_id,email,display_name,role,active,access_scope) VALUES(?,?,'Viewer','viewer',1,'company')").run(company,viewer);
  assert.equal((await read(review,viewer)).status,403);
  assert.equal((await read(review+'&sequence=1')).status,400);
  const other='other@example.test';
  await provisionCompany(db,{id:'separate',name:'Separate',ownerEmail:other,status:'active'});
  assert.deepEqual((await ok(await read(review,other,'separate'))).fullLinks,[]);
});

test('full-board review continues past 250 grants without omissions or repeats',async t=>{
  const {db,read,write}=await fixture(t);
  await ok(await write({...original,originalRecipients:[]}),201);
  const add=db.sqlite.prepare(`INSERT INTO cws_planboard_deliveries(id,company_id,board_id,sequence,request_id,actor,recipient,created_at,expires_at)
    VALUES(?,?,?,1,?,?,?,datetime('now'),datetime('now','+1 day'))`);
  for(let n=1;n<=251;n++)add.run('link'+n,company,boardId,'grant'+n,admin,guest);
  const path='boardId=assembly&review=full-board';
  const pages=[];
  let before=null;
  do{
    const page=await ok(await read(path+(before?'&before='+before:'')));
    pages.push(page.fullLinks.map(item=>item.id));
    before=page.before;
    assert.ok(pages.length<=3);
  }while(before);
  assert.deepEqual(pages.map(page=>page.length),[100,100,51]);
  assert.deepEqual(pages.flat(),Array.from({length:251},(_,i)=>'link'+(251-i)));
});
test('queued board mail names its frozen board version after the current board has been renamed',async t=>{
 const {board,write,sent,cron}=await mailHarness(t);await ok(await write({...original,sendEmail:true,originalRecipients:[guest]}),201);
 await ok(await board({action:'save',boardId,version:1,requestId:'rename-after-publish',name:'Private new board name',document}));await cron();
 assert.equal(sent.length,1);assert.match(sent[0].subject,/R01 — Montage/);assert.doesNotMatch(sent[0].subject+sent[0].text,/Private new board name|Hal B/);
});
test('failed mail context lookup records a known pre-provider failure and retries without duplicate delivery',async t=>{
 const {db,write,sent,cron,history}=await mailHarness(t);await ok(await write({...original,sendEmail:true,originalRecipients:[guest]}),201);
 const prepare=db.prepare.bind(db);let fail=true;db.prepare=sql=>{if(fail&&String(sql).includes('v.name AS title,c.name AS company_name')){fail=false;throw Error('INJECTED_CONTEXT_READ_FAILURE');}return prepare(sql);};await cron();db.prepare=prepare;
 assert.equal(sent.length,0);const failed=(await history()).deliveries[0];assert.equal(failed.mailStatus,'failed');assert.equal(failed.mailAttempts,1);assert.ok(failed.nextMailAttemptAt);
 assert.equal(db.sqlite.prepare('SELECT mail_error_code FROM cws_planboard_deliveries WHERE id=?').get(failed.id).mail_error_code,'MAIL_CONTEXT_UNAVAILABLE');
 await cron();assert.equal(sent.length,0);db.sqlite.prepare("UPDATE cws_planboard_deliveries SET mail_next_attempt_at='2020-01-01' WHERE id=?").run(failed.id);await cron();await cron();assert.equal(sent.length,1);assert.match(sent[0].subject,/R01 — Montage/);
});
