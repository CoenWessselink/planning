import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import {createMigratedDb, D1Sqlite} from '../helpers/d1-sqlite.mjs';
import {makeContext, makeRequest, jsonBody} from '../helpers/context.mjs';
import * as requests from '../../../functions/api/demo/request.js';
import * as enquiries from '../../../functions/api/enquiries.js';
import * as exchange from '../../../demo/functions/api/demo/exchange.js';
import * as sessions from '../../../demo/functions/api/demo/session.js';
import * as sectors from '../../../demo/functions/api/demo/sector.js';
import * as middleware from '../../../demo/functions/_middleware.js';
import {DEMO_COOKIE, DEMO_SECTORS, DEMO_GRANT_SECONDS, DEMO_SESSION_SECONDS, demoDigest, newDemoToken, signDemoGrant, verifyDemoGrant} from '../../../demo/functions/_demo_core.js';

const PUBLIC = 'https://public.example.test';
const DEMO = 'https://demo.example.test';
const ENV = {CWS_PUBLIC_URL: PUBLIC, CWS_DEMO_URL: DEMO, CWS_DEMO_SIGNING_SECRET: 'test-only-demo-signing-key-never-a-real-deployment-secret'};
const INPUT = {name: 'Demo aanvrager', company: 'Fictief Voorbeeldbedrijf', email: 'demo@example.test', message: '', acceptPrivacy: true, website: ''};
function fixture(t) {
  const leads = createMigratedDb();
  const demo = new D1Sqlite();
  const migrations=new URL('../../../demo/migrations/', import.meta.url);
  for(const name of fs.readdirSync(migrations).filter(name=>name.endsWith('.sql')).sort())demo.sqlite.exec(fs.readFileSync(new URL(name,migrations),'utf8'));
  t.after(() => {leads.close(); demo.close();});
  return {leads, demo};
}
function input(overrides = {}) { return {...INPUT, requestId: crypto.randomUUID(), ...overrides}; }
function requestContext(db, body, env = {}, headers = {}) {
  return makeContext(db, new Request(PUBLIC + '/api/demo/request', {method: 'POST', headers: {Origin: PUBLIC, 'Content-Type': 'application/json', 'CF-Connecting-IP': '192.0.2.21', ...headers}, body: typeof body === 'string' ? body : JSON.stringify(body)}), {...ENV, ...env});
}
function gatewayContext(db, path, {method = 'GET', body, cookie = '', origin = DEMO, env = {}, next} = {}) {
  const request = new Request(DEMO + path, {method, headers: {...(cookie ? {Cookie: cookie} : {}), ...(!['GET', 'HEAD'].includes(method) ? {'Content-Type': 'application/json', Origin: origin} : {})}, ...(body === undefined ? {} : {body: typeof body === 'string' ? body : JSON.stringify(body)})});
  return {request, env: {...ENV, DEMO_DB: db, ...env}, next: next || (async () => new Response('protected asset', {headers: {'Cache-Control': 'public, max-age=31536000'}}))};
}
async function count(db, table) { return Number((await db.prepare('SELECT COUNT(*) AS n FROM ' + table).first()).n); }
function tokenFrom(body) { return new URL(body.handoffUrl).hash.slice(1); }
async function opened(t, body = input()) {
  const db = fixture(t);
  const response = await requests.onRequestPost(requestContext(db.leads, body));
  assert.equal(response.status, 201);
  const created = await jsonBody(response);
  const result = await exchange.onRequestPost(gatewayContext(db.demo, '/api/demo/exchange', {method: 'POST', body: {grant: tokenFrom(created)}}));
  assert.equal(result.status, 200);
  const cookie = result.headers.get('Set-Cookie').split(';')[0];
  return {...db, created, result, cookie, session: (await jsonBody(result)).session};
}

test('demo request records an enquiry before issuing a five-minute grant without personal data', async t => {
  const {leads} = fixture(t);
  const planningBefore = (await leads.prepare('SELECT * FROM app_state').all()).results;
  const body = input({email: '  DEMO@EXAMPLE.TEST  '});
  const response = await requests.onRequestPost(requestContext(leads, body));
  assert.equal(response.status, 201);
  const result = await jsonBody(response);
  assert.deepEqual(Object.keys(result).sort(), ['handoffUrl', 'id', 'ok']);
  assert.equal(new URL(result.handoffUrl).origin, DEMO);
  assert.equal(new URL(result.handoffUrl).pathname, '/start/');
  assert.equal(new URL(result.handoffUrl).search, '');
  const grant = await verifyDemoGrant(tokenFrom(result), ENV);
  assert.equal(grant.id, result.id);
  assert.equal(grant.exp - grant.iat, 300);
  assert.deepEqual(Object.keys(grant).sort(), ['aud', 'exp', 'iat', 'id', 'iss', 'jti', 'v']);
  assert.ok(!JSON.stringify(grant).includes(INPUT.email));
  assert.ok(!JSON.stringify(grant).includes(INPUT.name));
  const saved = await leads.prepare('SELECT * FROM cws_enquiries WHERE id=?').bind(result.id).first();
  assert.equal(saved.email, 'demo@example.test');
  assert.equal(saved.interest, 'demo');
  assert.equal(saved.status, 'new');
  const metadata = await leads.prepare('SELECT * FROM cws_demo_requests WHERE enquiry_id=?').bind(result.id).first();
  assert.equal(metadata.privacy_version, 'cws-privacy-2026-12-03-v1');
  assert.ok(!JSON.stringify(metadata).includes(INPUT.email));
  assert.ok(!JSON.stringify(metadata).includes(INPUT.company));
  const list = await enquiries.onRequestGet(makeContext(leads, makeRequest('http://127.0.0.1/api/enquiries'), {CWS_PLATFORM_ADMIN_EMAILS: 'admin@example.test'}));
  assert.equal(list.status, 200);
  assert.equal((await jsonBody(list)).enquiries[0].id, result.id);
  assert.deepEqual((await leads.prepare('SELECT * FROM app_state').all()).results, planningBefore);
});

test('request idempotency is bound to the exact normalized enquiry and does not consume another quota slot', async t => {
  const {leads} = fixture(t);
  const body = input();
  const first = await jsonBody(await requests.onRequestPost(requestContext(leads, body)));
  const retryResponse = await requests.onRequestPost(requestContext(leads, {...body, email: ' DEMO@example.test '}));
  assert.equal(retryResponse.status, 200);
  assert.deepEqual(await jsonBody(retryResponse), first);
  const attack = await requests.onRequestPost(requestContext(leads, {...body, email: 'other@example.test'}));
  assert.equal(attack.status, 409);
  assert.equal((await jsonBody(attack)).code, 'DEMO_REQUEST_CONFLICT');
  assert.equal(await count(leads, 'cws_enquiries'), 1);
  assert.equal(await count(leads, 'cws_demo_requests'), 1);
  assert.equal((await leads.prepare('SELECT count FROM cws_enquiry_rate').first()).count, 1);
});

test('concurrent retries converge on one enquiry and one grant', async t => {
  const {leads} = fixture(t);
  const body = input();
  const responses = await Promise.all(Array.from({length: 4}, () => requests.onRequestPost(requestContext(leads, body))));
  assert.equal(responses.filter(response => response.status === 201).length, 1);
  assert.equal(responses.filter(response => response.status === 200).length, 3);
  const results = await Promise.all(responses.map(jsonBody));
  assert.equal(new Set(results.map(result => result.id)).size, 1);
  assert.equal(new Set(results.map(result => result.handoffUrl)).size, 1);
  assert.equal(await count(leads, 'cws_enquiries'), 1);
});

test('expired short grants can be renewed without duplicate enquiries; old requests cannot be renewed forever', async t => {
  const {leads} = fixture(t);
  const body = input();
  const first = await jsonBody(await requests.onRequestPost(requestContext(leads, body)));
  const now = Math.floor(Date.now() / 1000);
  await leads.prepare('UPDATE cws_demo_requests SET grant_issued_at=?,grant_expires_at=?').bind(now - 310, now - 10).run();
  const renewed = await jsonBody(await requests.onRequestPost(requestContext(leads, body)));
  assert.equal(renewed.id, first.id);
  assert.notEqual(renewed.handoffUrl, first.handoffUrl);
  await verifyDemoGrant(tokenFrom(renewed), ENV);
  await leads.prepare('UPDATE cws_demo_requests SET created_at=?').bind(now - DEMO_SESSION_SECONDS - 1).run();
  const expired = await requests.onRequestPost(requestContext(leads, body));
  assert.equal(expired.status, 409);
  assert.equal((await jsonBody(expired)).code, 'DEMO_REQUEST_EXPIRED');
  assert.equal(await count(leads, 'cws_enquiries'), 1);
});

test('unconfigured gateway, invalid input and cross-origin requests never create leads', async t => {
  const {leads} = fixture(t);
  for (const env of [{CWS_DEMO_URL: ''}, {CWS_DEMO_SIGNING_SECRET: ''}, {CWS_DEMO_SIGNING_SECRET: 'short'}, {CWS_DEMO_URL: PUBLIC}, {CWS_DEMO_URL: 'https://demo.example.test/path'}, {CWS_PUBLIC_URL: 'https://user:pass@public.example.test'}]) {
    const response = await requests.onRequestPost(requestContext(leads, input(), env));
    assert.equal(response.status, 503);
    assert.equal((await jsonBody(response)).handoffUrl, undefined);
  }
  for (const body of [input({name: ''}), input({name: {invalid: true}}), input({company: ''}), input({company: 'x'.repeat(141)}), input({email: 'invalid'}), input({acceptPrivacy: false}), input({acceptPrivacy: 'true'}), input({requestId: 'guessable'}), input({message: 'x'.repeat(2001)}), [], null]) {
    assert.equal((await requests.onRequestPost(requestContext(leads, body))).status, 400);
  }
  assert.equal((await requests.onRequestPost(requestContext(leads, input(), {}, {Origin: 'https://other.example.test'}))).status, 403);
  assert.equal((await requests.onRequestPost(requestContext(leads, '{broken'))).status, 400);
  assert.equal(await count(leads, 'cws_enquiries'), 0);
  assert.equal(await count(leads, 'cws_demo_requests'), 0);
  assert.equal(await count(leads, 'cws_enquiry_rate'), 0);
});

test('honeypot acknowledgement is deliberately not a demo grant', async t => {
  const {leads} = fixture(t);
  const response = await requests.onRequestPost(requestContext(leads, input({website: 'https://spam.example.test'})));
  assert.equal(response.status, 202);
  assert.deepEqual(await jsonBody(response), {ok: true, id: 'received'});
  assert.equal(await count(leads, 'cws_enquiries'), 0);
  assert.equal(await count(leads, 'cws_demo_requests'), 0);
});

test('lead and metadata transaction failure cannot issue access or leave a partial enquiry', async t => {
  const {leads, demo} = fixture(t);
  leads.failBatchAt = 1;
  const response = await requests.onRequestPost(requestContext(leads, input()));
  assert.equal(response.status, 503);
  assert.equal((await jsonBody(response)).handoffUrl, undefined);
  assert.equal(await count(leads, 'cws_enquiries'), 0);
  assert.equal(await count(leads, 'cws_demo_requests'), 0);
  assert.equal(await count(demo, 'demo_sessions'), 0);
});

test('demo rate limiting bounds distinct anonymous requests and keeps other visitors available', async t => {
  const {leads} = fixture(t);
  const responses = await Promise.all(Array.from({length: 10}, () => requests.onRequestPost(requestContext(leads, input()))));
  assert.equal(responses.filter(response => response.status === 201).length, 8);
  assert.equal(responses.filter(response => response.status === 429).length, 2);
  assert.equal(await count(leads, 'cws_enquiries'), 8);
  assert.equal((await requests.onRequestPost(requestContext(leads, input(), {}, {'CF-Connecting-IP': '192.0.2.22'}))).status, 201);
});

test('exchange consumes a nonce once and creates a separate seven-day HttpOnly Secure session', async t => {
  const {created, demo, result, cookie, session} = await opened(t);
  assert.match(result.headers.get('Set-Cookie'), /^__Host-cws-demo=[A-Za-z0-9_-]{43}; Path=\/; Max-Age=604800; HttpOnly; Secure; SameSite=Lax$/);
  assert.equal(session.selectedSector, null);
  assert.equal(Date.parse(session.expiresAt) / 1000, (await demo.prepare('SELECT expires_at FROM demo_sessions').first()).expires_at);
  assert.equal(await count(demo, 'demo_sessions'), 1);
  const replay = await exchange.onRequestPost(gatewayContext(demo, '/api/demo/exchange', {method: 'POST', body: {grant: tokenFrom(created)}}));
  assert.equal(replay.status, 409);
  assert.equal((await jsonBody(replay)).code, 'DEMO_GRANT_USED');
  assert.equal(await count(demo, 'demo_sessions'), 1);
  const view = await jsonBody(await sessions.onRequestGet(gatewayContext(demo, '/api/demo/session', {cookie})));
  assert.deepEqual(view.session, session);
  assert.deepEqual(view.sectors, DEMO_SECTORS);assert.equal(view.sectors.length,11);
  assert.ok(!JSON.stringify(view).includes(INPUT.email));
  assert.ok(!JSON.stringify(view).includes(created.id));
});

test('concurrent exchanges of one grant create exactly one session', async t => {
  const {leads, demo} = fixture(t);
  const created = await jsonBody(await requests.onRequestPost(requestContext(leads, input())));
  const responses = await Promise.all(Array.from({length: 4}, () => exchange.onRequestPost(gatewayContext(demo, '/api/demo/exchange', {method: 'POST', body: {grant: tokenFrom(created)}}))));
  assert.equal(responses.filter(response => response.status === 200).length, 1);
  assert.equal(responses.filter(response => response.status === 409).length, 3);
  assert.equal(await count(demo, 'demo_sessions'), 1);
});

test('failed exchange transaction leaves nonce unused so a network retry can succeed', async t => {
  const {leads, demo} = fixture(t);
  const created = await jsonBody(await requests.onRequestPost(requestContext(leads, input())));
  demo.failBatchAt = 1;
  const failed = await exchange.onRequestPost(gatewayContext(demo, '/api/demo/exchange', {method: 'POST', body: {grant: tokenFrom(created)}}));
  assert.equal(failed.status, 503);
  assert.equal(failed.headers.get('Set-Cookie'), null);
  assert.equal(await count(demo, 'demo_used_grants'), 0);
  assert.equal(await count(demo, 'demo_sessions'), 0);
  demo.failBatchAt = null;
  assert.equal((await exchange.onRequestPost(gatewayContext(demo, '/api/demo/exchange', {method: 'POST', body: {grant: tokenFrom(created)}}))).status, 200);
});

test('invalid, modified, expired, wrong-audience or wrong-issuer grants never create a session', async t => {
  const {demo} = fixture(t);
  const now = Math.floor(Date.now() / 1000);
  const claims = {id: crypto.randomUUID(), jti: crypto.randomUUID(), issuedAt: now, expiresAt: now + DEMO_GRANT_SECONDS};
  const valid = await signDemoGrant(claims, ENV);
  const invalid = [undefined, '', 'not-a-token', valid + '.extra', valid.slice(0, -2) + 'XX', await signDemoGrant({...claims, issuedAt: now - 400, expiresAt: now - 100}, ENV), await signDemoGrant(claims, {...ENV, CWS_DEMO_URL: 'https://different.example.test'}), await signDemoGrant(claims, {...ENV, CWS_PUBLIC_URL: 'https://different.example.test'}), await signDemoGrant(claims, {...ENV, CWS_DEMO_SIGNING_SECRET: 'different-test-only-key-with-more-than-32-characters'})];
  for (const grant of invalid) {
    const response = await exchange.onRequestPost(gatewayContext(demo, '/api/demo/exchange', {method: 'POST', body: {grant}}));
    assert.equal(response.status, 401);
    assert.equal(response.headers.get('Set-Cookie'), null);
  }
  assert.equal(await count(demo, 'demo_sessions'), 0);
  assert.equal(await count(demo, 'demo_used_grants'), 0);
});

test('exchange rejects cross-origin requests and cannot fall back to a production DB binding', async t => {
  const {demo} = fixture(t);
  const now = Math.floor(Date.now() / 1000);
  const grant = await signDemoGrant({id: crypto.randomUUID(), jti: crypto.randomUUID(), issuedAt: now, expiresAt: now + DEMO_GRANT_SECONDS}, ENV);
  const cross = await exchange.onRequestPost(gatewayContext(demo, '/api/demo/exchange', {method: 'POST', body: {grant}, origin: PUBLIC}));
  assert.equal(cross.status, 403);
  const missing = await exchange.onRequestPost(gatewayContext(undefined, '/api/demo/exchange', {method: 'POST', body: {grant}, env: {DB: demo}}));
  assert.equal(missing.status, 503);
  assert.equal(await count(demo, 'demo_sessions'), 0);
});

test('sector selection validates all eleven registered sectors, persists independently and rejects CSRF', async t => {
  const {demo, cookie, session} = await opened(t);
  for (const {id:sector} of DEMO_SECTORS) {
    const response = await sectors.onRequestPost(gatewayContext(demo, '/api/demo/sector', {method: 'POST', cookie, body: {sector}}));
    assert.equal(response.status, 200);
    assert.equal((await jsonBody(response)).session.selectedSector, sector);
  }
  for (const sector of ['internal', '../../app', 'STAALBOUWER', 'constructor', '__proto__', 'toString', null, {id: 'staalbouwer'}]) {
    assert.equal((await sectors.onRequestPost(gatewayContext(demo, '/api/demo/sector', {method: 'POST', cookie, body: {sector}}))).status, 400);
  }
  assert.equal((await sectors.onRequestPost(gatewayContext(demo, '/api/demo/sector', {method: 'POST', cookie, body: {sector: 'aannemer'}, origin: PUBLIC}))).status, 403);
  assert.equal((await demo.prepare('SELECT selected_sector FROM demo_sessions WHERE id=?').bind(session.id).first()).selected_sector, 'onderhoud');
});

test('normal app cookies, fake IDs, duplicate cookies and expired demo sessions cannot authenticate', async t => {
  const {demo, cookie, session} = await opened(t);
  for (const candidate of ['', 'cws_company=internal', 'CF_Authorization=not-demo', DEMO_COOKIE + '=' + session.id, DEMO_COOKIE + '=' + newDemoToken(), cookie + '; ' + cookie]) {
    assert.equal((await sessions.onRequestGet(gatewayContext(demo, '/api/demo/session', {cookie: candidate}))).status, 401);
  }
  await demo.prepare('UPDATE demo_sessions SET expires_at=? WHERE id=?').bind(Math.floor(Date.now() / 1000) - 1, session.id).run();
  assert.equal((await sessions.onRequestGet(gatewayContext(demo, '/api/demo/session', {cookie}))).status, 401);
});

test('gateway guards every application route and asset against direct entry, but allows only bootstrap resources', async t => {
  const {demo} = fixture(t);
  let served = 0;
  const next = async () => {served += 1; return new Response('asset');};
  for (const path of ['/app/', '/keuze/', '/index.html', '/js/core/store.js', '/js/demo/fixtures.js', '/layers/laag01_projecten.html', '/assets/private.json']) {
    const response = await middleware.onRequest(gatewayContext(demo, path, {next}));
    assert.equal(response.status, 303, path);
    assert.equal(response.headers.get('Location'), PUBLIC + '/demo/aanvragen/?reason=session');
    assert.equal(response.headers.get('Cache-Control'), 'private, no-store');
  }
  assert.equal(served, 0);
  for (const path of ['/start/', '/js/demo/start.js', '/js/demo/config.js', '/js/core/locale.js', '/js/demo/locale.js', '/css/demo.css', '/assets/cws-mark.svg']) {
    assert.equal((await middleware.onRequest(gatewayContext(demo, path, {next}))).status, 200);
  }
  assert.equal(served, 7);
  assert.equal((await middleware.onRequest(gatewayContext(demo, '/start'))).status, 308);
});

test('gateway redirects preserve validated branch and language hints, including the language cookie, without copying arbitrary query values',async t=>{
  const {demo}=fixture(t);
  const cases=[
    ['/app/?sector=installateur&lang=en&next=https%3A%2F%2Fforeign.example&email=private%40example.test','','/demo/aanvragen/?reason=session&sector=installateur&lang=en',303],
    ['/keuze/?sector=engineering','cws_language=de','/demo/aanvragen/?reason=session&sector=engineering&lang=de',303],
    ['/app/?sector=constructor&lang=unsupported','cws_language=de','/demo/aanvragen/?reason=session',303],
    ['/start?sector=infra&lang=nl&token=discard','','/start/?sector=infra&lang=nl',308],
    ['/start?sector=__proto__','cws_language=en','/start/?lang=en',308]
  ];
  for(const [path,cookie,target,status] of cases){
    const response=await middleware.onRequest(gatewayContext(demo,path,{cookie}));
    assert.equal(response.status,status);
    assert.equal(response.headers.get('Location'),(status===308?DEMO:PUBLIC)+target);
    assert.match(response.headers.get('X-Robots-Tag'),/noindex/);
  }
});

test('authenticated demo assets are private/noindex and all production endpoints remain unavailable', async t => {
  const {demo, cookie} = await opened(t);
  const allowed = await middleware.onRequest(gatewayContext(demo, '/app/', {cookie}));
  assert.equal(allowed.status, 200);
  assert.equal(allowed.headers.get('Cache-Control'), 'private, no-store');
  assert.equal(allowed.headers.get('X-Robots-Tag'), 'noindex, nofollow, noarchive');
  assert.equal(allowed.headers.get('Referrer-Policy'), 'no-referrer');
  assert.match(allowed.headers.get('Content-Security-Policy'), /connect-src 'self'/);
  let leaked = false;
  for (const path of ['/api/state', '/api/companies', '/api/billing/checkout', '/api/enquiries', '/api/demo/request', '/api/platform', '/api/documents', '/api/demo/session/extra']) {
    const response = await middleware.onRequest(gatewayContext(demo, path, {cookie, next: async () => {leaked = true; return new Response('bad');}}));
    assert.equal(response.status, 404, path);
  }
  assert.equal(leaked, false);
});

test('two visitors receive independent sector state and gateway database contains no enquiry PII', async t => {
  const {leads, demo, cookie, session} = await opened(t);
  const other = await jsonBody(await requests.onRequestPost(requestContext(leads, input({email: 'other@example.test'}))));
  const exchanged = await exchange.onRequestPost(gatewayContext(demo, '/api/demo/exchange', {method: 'POST', body: {grant: tokenFrom(other)}}));
  const otherCookie = exchanged.headers.get('Set-Cookie').split(';')[0];
  await sectors.onRequestPost(gatewayContext(demo, '/api/demo/sector', {method: 'POST', cookie, body: {sector: 'staalbouwer'}}));
  await sectors.onRequestPost(gatewayContext(demo, '/api/demo/sector', {method: 'POST', cookie: otherCookie, body: {sector: 'aannemer'}}));
  const first = await jsonBody(await sessions.onRequestGet(gatewayContext(demo, '/api/demo/session', {cookie})));
  const second = await jsonBody(await sessions.onRequestGet(gatewayContext(demo, '/api/demo/session', {cookie: otherCookie})));
  assert.equal(first.session.id, session.id);
  assert.notEqual(second.session.id, first.session.id);
  assert.equal(first.session.selectedSector, 'staalbouwer');
  assert.equal(second.session.selectedSector, 'aannemer');
  const stored = JSON.stringify((await demo.prepare('SELECT * FROM demo_sessions').all()).results);
  assert.ok(!stored.includes(INPUT.email));
  assert.ok(!stored.includes(INPUT.name));
  assert.ok(!stored.includes(INPUT.company));
  assert.ok(!stored.includes(cookie.split('=')[1]));
  assert.equal((await demo.prepare("SELECT COUNT(*) AS n FROM sqlite_master WHERE type='table' AND name IN ('app_state','cws_companies','cws_enquiries','cws_billing_orders')").first()).n, 0);
  assert.equal((await demo.prepare('SELECT token_hash FROM demo_sessions WHERE id=?').bind(first.session.id).first()).token_hash, await demoDigest(cookie.split('=')[1]));
});

test('P01 P02 committed gateway activation links the exact session dates and sends one credential-free confirmation, even after a lost response', async t=>{
  const {leads,demo}=fixture(t), notifications=[], work=[], calls=[];
  const site='https://www.cws-planning.com';
  const env={...ENV,CWS_PUBLIC_URL:site,CWS_MAIL_PROVIDER:'cloudflare-worker',CWS_MAILER:{
    async fetch(request) {
      const relay=(await import('../../../workers/mail-relay/index.mjs')).default;
      return relay.fetch(request,{EMAIL:{async send(message){notifications.push(message);return {messageId:'demo-fixture'};}}});
    }
  }};
  const call=async(body,headers={})=>requests.onRequestPost({
    request:new Request(site+'/api/demo/request',{method:'POST',headers:{'Content-Type':'application/json','X-CWS-Demo-Activation':'1',...headers},body}),
    env:{...env,DB:leads},waitUntil:promise=>work.push(promise)
  });
  t.mock.method(globalThis,'fetch',async(url,options)=>{
    calls.push({url,options});
    const result=await call(options.body);
    if(calls.length===1)throw new Error('Simulate lost acknowledgement');
    return result;
  });
  async function activate({historic=false}={}){
    const first=requestContext(leads,input(),{...env,CWS_MAIL_PROVIDER:'none'});
    first.request=new Request(site+'/api/demo/request',{method:'POST',headers:{Origin:site,'Content-Type':'application/json'},body:await first.request.text()});
    const saved=await requests.onRequestPost(first);
    assert.equal(saved.status,201);
    const request=await saved.json(),grant=tokenFrom(request);
    if(historic)leads.sqlite.prepare('DELETE FROM cws_demo_activations WHERE enquiry_id=?').run(request.id);
    assert.equal(leads.sqlite.prepare('SELECT activated_at FROM cws_demo_activations WHERE enquiry_id=?').get(request.id)?.activated_at??null,null);
    const gateway=gatewayContext(demo,'/api/demo/exchange',{method:'POST',env:{CWS_PUBLIC_URL:site},body:{grant}});
    const background=[];
    gateway.waitUntil=p=>background.push(p);
    const opened=await exchange.onRequestPost(gateway);
    assert.equal(opened.status,200);
    await Promise.all(background);await Promise.all(work);
    return {request,grant,session:(await opened.json()).session};
  }
  const {request,grant,session}=await activate();
  assert.equal(calls.length,2);
  assert.equal(calls[0].url,site+'/api/demo/request');
  assert.equal(calls[0].options.redirect,'manual');
  const body=calls[0].options.body;
  assert.equal(body,calls[1].options.body);
  assert.deepEqual(Object.keys(JSON.parse(body)).sort(),['id','jti','proof','started']);
  for(const secret of [grant,session.id,INPUT.email,INPUT.name,INPUT.company])assert.ok(!body.includes(secret));
  assert.equal(notifications.length,1);
  const mail=notifications[0];
  assert.equal(mail.to,INPUT.email);assert.ok(mail.text.includes(session.expiresAt.slice(0,19).replace('T',' ')+' UTC'));
  assert.ok(mail.html.includes('href="'+site+'/demo/aanvragen/?resume=1"'));
  assert.match(mail.html,/>Open demo<\/a>/);assert.doesNotMatch(mail.html,/<img/i);
  for(const secret of [grant,session.id,request.id,JSON.parse(body).proof])assert.ok(!(mail.text+mail.html).includes(secret));
  const leadList=await enquiries.onRequestGet(makeContext(leads,makeRequest('http://127.0.0.1/api/enquiries'),{CWS_PLATFORM_ADMIN_EMAILS:'admin@example.test'}));
  const linked=(await leadList.json()).enquiries.find(row=>row.id===request.id);
  assert.equal(linked.demoAccess.status,'active');assert.equal(linked.demoAccess.mailStatus,'sent');
  assert.equal(linked.demoAccess.endsAt,session.expiresAt);
  assert.equal(Date.parse(linked.demoAccess.endsAt)-Date.parse(linked.demoAccess.startsAt),DEMO_SESSION_SECONDS*1000);
  assert.equal((await call(body,{Origin:site})).status,403);
  for(const invalid of [{id:crypto.randomUUID()},{proof:grant},{started:1},{email:'other@example.test'}])
    assert.equal((await call(JSON.stringify({...JSON.parse(body),...invalid}))).status,403);
  const replays=await Promise.all([call(body),call(body)]);
  assert.deepEqual(replays.map(r=>r.status),[204,204]);
  await activate({historic:true});
  assert.equal((await call(calls.at(-1).options.body)).status,409);
  const repeated=await activate();
  assert.equal(leads.sqlite.prepare('SELECT mail_status FROM cws_demo_activations WHERE enquiry_id=?').get(repeated.request.id).mail_status,'suppressed');
  assert.equal(notifications.length,1);
  assert.equal(leads.sqlite.prepare('SELECT count(*) n FROM cws_demo_activations').get().n,2);
  assert.deepEqual(leads.sqlite.prepare('PRAGMA foreign_key_check').all(),[]);
});

test('P02 the registry keeps every request accessible even across a thousand identical registration timestamps',async t=>{
  const {leads}=fixture(t);
  const seed=leads.sqlite.prepare("INSERT INTO cws_enquiries(id,name,company,email,interest,message,created_at) VALUES(?, 'Contact','Werkplaats','contact@example.test','demo','Demo','2026-12-01 09:00:00')");
  for(let i=0;i<1005;i++)seed.run('request-'+i);
  const get=cursor=>enquiries.onRequestGet(makeContext(leads,makeRequest('http://127.0.0.1/api/enquiries'+cursor),{CWS_PLATFORM_ADMIN_EMAILS:'admin@example.test'}));
  let cursor='';const ids=[];
  do{
    const response=await get(cursor);assert.equal(response.status,200);
    const result=await response.json();
    ids.push(...result.enquiries.map(row=>row.id));
    assert.ok(result.enquiries.length<=100);
    cursor=result.next.after?'?after='+result.next.after:'';
    assert.ok(ids.length<=1005);
  }while(cursor);
  assert.equal(new Set(ids).size,1005);
  assert.equal((await get('?after=bad%2Fcursor')).status,400);
  assert.equal((await get('?trialAfter=trial&trialAfter=again')).status,400);
});
