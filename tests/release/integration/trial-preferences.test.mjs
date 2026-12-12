import test from 'node:test';
import assert from 'node:assert/strict';
import {onRequest} from '../../../functions/api/preferences.js';
import {onRequestPost} from '../../../functions/api/companies.js';
import {createMigratedDb} from '../helpers/d1-sqlite.mjs';
import {makeContext,makeRequest} from '../helpers/context.mjs';

async function fixture(t) {
  const db=createMigratedDb(); t.after(()=>db.close());
  async function request(path,method,body,company,email='trial-owner@example.test') {
    const req=makeRequest('http://127.0.0.1'+path,{method,body,email,headers:company?{'X-CWS-Company':company,Cookie:'cws_company='+company}:{}});
    const context=makeContext(db,req,{CWS_SIGNUP_ENABLED:'true'});
    const response=await (path==='/api/companies'?onRequestPost:onRequest)(context);
    return {status:response.status,data:await response.json()};
  }
  return {request,db};
}

test('14-day trial, replay, expiry, personal settings and concurrent edits', async t => {
  const {request, db} = await fixture(t);
  const input = {action:'create', requestId:crypto.randomUUID(), name:'Example Steel', startTrial:true};
  const first = await request('/api/companies', 'POST', input);
  assert.ok([200,201].includes(first.status), JSON.stringify(first.data));
  const company = first.data.selectedCompanyId;
  const trial = first.data.company;
  assert.equal(trial.status, 'active');
  assert.equal(Date.parse(trial.trial.endsAt) - Date.parse(trial.trial.startsAt), 14*86400000);
  const replay = await request('/api/companies', 'POST', input);
  assert.equal(replay.data.selectedCompanyId, company);
  assert.equal(replay.data.company.trial.endsAt, trial.trial.endsAt);
  assert.equal((await request('/api/companies','POST',{...input,startTrial:false})).status,409);
  assert.equal(db.sqlite.prepare('SELECT count(*) AS n FROM cws_billing_orders').get().n,0);
  const endpoint = '/api/preferences?screen=gantt';
  const get = () => request(endpoint, 'GET', undefined, company);
  const put = (version, settings) => request(endpoint, 'PUT', {version,settings}, company);
  assert.deepEqual((await get()).data.settings, {});
  const edits = await Promise.all([put(0,{zoom:2}),put(0,{zoom:3})]);
  assert.deepEqual(edits.map(e=>e.status).sort(),[200,409]);
  const saved = (await get()).data;
  assert.ok([2,3].includes(saved.settings.zoom));
  assert.equal(saved.version,1);
  assert.equal((await put(1,{role:'admin'})).status,400);
  assert.equal((await request(endpoint,'GET',undefined,company,'stranger@example.test')).status,403);
  assert.equal((await request(endpoint,'GET')).status,200);
  const second = await request('/api/companies','POST',{...input,requestId:crypto.randomUUID(),name:'Second Company'});
  assert.equal((await request(endpoint,'GET')).status,409);
  assert.equal((await request(endpoint,'GET',undefined,second.data.selectedCompanyId)).data.version,0);
  assert.equal((await put(1,{})).status,200);
  assert.equal((await put(1,{zoom:1})).status,409);
  assert.deepEqual((await get()).data.settings,{});
  db.sqlite.prepare("UPDATE cws_companies SET trial_ends_at='2000-01-01T00:00:00.000Z' WHERE id=?").run(company);
  assert.ok([402,403].includes((await get()).status));
  const expired = await request('/api/companies','POST',input);
  assert.equal(expired.data.company.trial.endsAt,'2000-01-01T00:00:00.000Z');
  assert.ok([402,403].includes((await get()).status));
});
