import assert from 'node:assert/strict';
import test from 'node:test';
import { createMigratedDb } from '../helpers/d1-sqlite.mjs';
import { makeContext, makeRequest, jsonBody } from '../helpers/context.mjs';
import * as enquiries from '../../../functions/api/enquiries.js';

const ORIGIN = 'http://127.0.0.1';
const OWNER = 'platform@example.test';
const valid = { name: 'Nieuwe klant', company: 'Werkplaats Noord', email: 'aanvraag@example.test', interest: 'demo', message: 'Graag informatie over de inrichting van onze productieplanning.' };

function fixture(t) {
  const db = createMigratedDb();
  t.after(() => db.close());
  return db;
}
function publicContext(db, body = valid, options = {}) {
  const request = new Request(`${ORIGIN}/api/enquiries`, {
    method: 'POST', headers: { Origin: ORIGIN, 'Content-Type': 'application/json', 'CF-Connecting-IP': '192.0.2.1', ...options.headers },
    body: typeof body === 'string' ? body : JSON.stringify(body)
  });
  return makeContext(db, request, { CWS_PLATFORM_ADMIN_EMAILS: OWNER });
}
function managementContext(db, { email = OWNER, method = 'GET', body } = {}) {
  return makeContext(db, makeRequest(`${ORIGIN}/api/enquiries`, { email, method, body }), { CWS_PLATFORM_ADMIN_EMAILS: OWNER });
}
async function count(db, table = 'cws_enquiries') {
  return (await db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).first()).n;
}

test('public enquiries persist without an account and are normalized without inventing delivery status', async t => {
  const db = fixture(t);
  const response = await enquiries.onRequestPost(publicContext(db, { ...valid, email: '  CONTACT@Example.Test  ', message: 'Een vraag met <script>alert(1)</script> als letterlijke tekst.' }));
  assert.equal(response.status, 201);
  const body = await jsonBody(response);
  assert.equal(body.ok, true);
  assert.match(body.id, /^[a-f0-9-]{36}$/);
  assert.equal(body.emailSent, undefined);
  const stored = await db.prepare('SELECT * FROM cws_enquiries WHERE id=?').bind(body.id).first();
  assert.equal(stored.email, 'contact@example.test');
  assert.equal(stored.status, 'new');
  assert.equal(stored.message, 'Een vraag met <script>alert(1)</script> als letterlijke tekst.');
  assert.ok(stored.created_at);
  const list = await jsonBody(await enquiries.onRequestGet(managementContext(db)));
  assert.equal(list.enquiries.length, 1);
  assert.equal(list.enquiries[0].id, body.id);
  assert.equal(list.enquiries[0].company, valid.company);
  assert.equal(list.enquiries[0].interest, 'demo');
});

test('enquiries and status changes are available only to the explicitly configured platform identity', async t => {
  const db = fixture(t);
  const created = await jsonBody(await enquiries.onRequestPost(publicContext(db)));
  for (const email of ['admin@example.test', valid.email]) {
    const list = await enquiries.onRequestGet(managementContext(db, { email }));
    assert.equal(list.status, 403);
    assert.equal((await jsonBody(list)).code, 'PLATFORM_ADMIN_REQUIRED');
    const edit = await enquiries.onRequestPatch(managementContext(db, { email, method: 'PATCH', body: { id: created.id, status: 'closed' } }));
    assert.equal(edit.status, 403);
  }
  const anonymous = makeContext(db, new Request(`${ORIGIN}/api/enquiries`), { CWS_LOCAL_AUTH_BYPASS: 'false', CWS_PLATFORM_ADMIN_EMAILS: OWNER });
  assert.equal((await enquiries.onRequestGet(anonymous)).status, 401);
  assert.equal((await db.prepare('SELECT status FROM cws_enquiries WHERE id=?').bind(created.id).first()).status, 'new');
});

test('platform enquiry workflow accepts only supported states and persists each transition', async t => {
  const db = fixture(t);
  const created = await jsonBody(await enquiries.onRequestPost(publicContext(db)));
  for (const status of ['contacted', 'closed']) {
    const response = await enquiries.onRequestPatch(managementContext(db, { method: 'PATCH', body: { id: created.id, status } }));
    assert.equal(response.status, 200);
    assert.deepEqual(await jsonBody(response), { ok: true, id: created.id, status });
    assert.equal((await db.prepare('SELECT status FROM cws_enquiries WHERE id=?').bind(created.id).first()).status, status);
  }
  const invalid = await enquiries.onRequestPatch(managementContext(db, { method: 'PATCH', body: { id: created.id, status: 'deleted' } }));
  assert.equal(invalid.status, 400);
  assert.equal((await jsonBody(invalid)).code, 'CONTACT_STATUS_INVALID');
  const missing = await enquiries.onRequestPatch(managementContext(db, { method: 'PATCH', body: { id: 'missing-enquiry', status: 'closed' } }));
  assert.equal(missing.status, 404);
  assert.equal((await jsonBody(missing)).code, 'CONTACT_NOT_FOUND');
  assert.equal(await count(db), 1);
});

test('enquiry origin and input validation reject changes before consuming the public rate budget', async t => {
  const db = fixture(t);
  const crossOrigin = await enquiries.onRequestPost(publicContext(db, valid, { headers: { Origin: 'https://other.example.test' } }));
  assert.equal(crossOrigin.status, 403);
  assert.equal((await jsonBody(crossOrigin)).code, 'ORIGIN_FORBIDDEN');
  for (const body of [
    { ...valid, email: 'invalid' },
    { ...valid, name: '' },
    { ...valid, company: 'x'.repeat(141) },
    { ...valid, message: '' },
    { ...valid, interest: 'x'.repeat(101) }
  ]) assert.equal((await enquiries.onRequestPost(publicContext(db, body))).status, 400);
  const tooLarge = await enquiries.onRequestPost(publicContext(db, JSON.stringify({ ...valid, message: 'x'.repeat(17000) })));
  assert.equal(tooLarge.status, 413);
  assert.equal(await count(db), 0);
  assert.equal(await count(db, 'cws_enquiry_rate'), 0);
});

test('honeypot submissions never create an enquiry or consume normal visitor capacity', async t => {
  const db = fixture(t);
  const response = await enquiries.onRequestPost(publicContext(db, { ...valid, website: 'https://spam.example.test' }));
  assert.equal(response.status, 202);
  assert.deepEqual(await jsonBody(response), { ok: true, id: 'received' });
  assert.equal(await count(db), 0);
  assert.equal(await count(db, 'cws_enquiry_rate'), 0);
});

test('the public rate limiter atomically bounds concurrent submissions while keeping visitor buckets separate', async t => {
  const db = fixture(t);
  await db.prepare('INSERT INTO cws_enquiry_rate(bucket,count,expires_at) VALUES(?,?,?)').bind('expired-bucket', 8, 1).run();
  const responses = await Promise.all(Array.from({ length: 10 }, (_, index) => enquiries.onRequestPost(publicContext(db, { ...valid, name: `Aanvraag ${index}` }))));
  assert.equal(responses.filter(response => response.status === 201).length, 8);
  assert.equal(responses.filter(response => response.status === 429).length, 2);
  for (const response of responses.filter(item => item.status === 429)) assert.equal((await jsonBody(response)).code, 'CONTACT_RATE_LIMIT');
  assert.equal(await count(db), 8);
  assert.equal((await db.prepare('SELECT count FROM cws_enquiry_rate').first()).count, 8);
  assert.equal(await count(db, 'cws_enquiry_rate'), 1);
  const otherVisitor = await enquiries.onRequestPost(publicContext(db, valid, { headers: { 'CF-Connecting-IP': '192.0.2.2' } }));
  assert.equal(otherVisitor.status, 201);
  assert.equal(await count(db), 9);
  assert.equal(await count(db, 'cws_enquiry_rate'), 2);
});
