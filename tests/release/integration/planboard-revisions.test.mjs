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
