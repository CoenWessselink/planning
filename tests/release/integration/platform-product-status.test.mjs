import assert from 'node:assert/strict';
import test from 'node:test';
import {onRequestGet, onRequestPost} from '../../../functions/api/platform-customers.js';
import {provisionCompany} from '../../../functions/api/_tenancy.js';
import {createMigratedDb} from '../helpers/d1-sqlite.mjs';
import {makeContext, makeRequest} from '../helpers/context.mjs';

test('customer records verify linked native tenants and isolate a failed adapter', async t => {
  const db = createMigratedDb();
  t.after(() => db.close());
  const operator = 'registry@example.test';
  await provisionCompany(db, {id:'p1',name:'Steel',ownerEmail:'owner@example.test',status:'active'});
  const env = {
    CWS_PLATFORM_ADMIN_EMAILS: operator,
    CWS_PLATFORM_MATERIAL_ORIGIN: 'https://material.test', CWS_PLATFORM_MATERIAL_TOKEN: 'material-only',
    CWS_PLATFORM_WELD_ORIGIN: 'https://weld.test', CWS_PLATFORM_WELD_TOKEN: 'weld-only'
  };
  const ctx = (path, body, email=operator) => makeContext(db,makeRequest('http://127.0.0.1/api/platform-customers'+path,
    {method:body?'POST':'GET',body,email}),env);
  const base = {id:'customer',version:0,name:'Registry steel',reason:'Test',products:{planning:'p1',material:'m1',weld:'w1'}};
  const calls = [];
  let materialResponse;
  t.mock.method(globalThis,'fetch',async (target,options) => {
    const url = new URL(target);
    const material = url.hostname === 'material.test';
    calls.push({url,options,material});
    if (material && materialResponse) return materialResponse();
    return Response.json({companyId:url.searchParams.get('companyId'),name:material?'Material company':'Weld company',
      status:'active',planKey:null,seatLimit:null,activeUsers:2,trialEndsAt:null,privateField:'must be dropped'});
  });
  assert.equal((await onRequestPost(ctx('',base,'owner@example.test'))).status,403);
  assert.equal(calls.length,0);
  assert.equal((await onRequestPost(ctx('',base))).status,201);
  assert.equal(calls.length,2);
  for(const {url,options,material} of calls) {
    assert.equal(url.pathname,material?'/api/platform/customer-summary':'/api/v1/platform/customer-summary');
    assert.equal(options.headers.Authorization,material?'Bearer material-only':'Bearer weld-only');
    assert.equal(options.redirect,'manual');
  }
  const query = '?id=customer&include=productStatus';
  const read = async () => (await onRequestGet(ctx(query))).json();
  assert.equal((await onRequestGet(ctx(query,undefined,'owner@example.test'))).status,403);
  const data = await read();
  assert.equal(data.productStatus.planning.summary.activeUsers,1);
  assert.equal(data.productStatus.material.summary.name,'Material company');
  assert.equal(data.productStatus.weld.summary.companyId,'w1');
  assert.equal(JSON.stringify(data).includes('must be dropped'),false);
  for(const reply of [()=>Response.redirect('https://elsewhere.test'),()=>Response.json({detail:'Not Found'},{status:404}),
    ()=>new Response('route missing',{status:404}),()=>Response.json({companyId:'other'})]) {
    materialResponse=reply;
    const {productStatus}=await read();
    assert.equal(productStatus.material.state,'unavailable');
    assert.equal(productStatus.weld.state,'verified');
    const changed={...base,version:1,products:{...base.products,material:'m2'}};
    assert.equal((await onRequestPost(ctx('',changed))).status,503);
  }
  materialResponse=()=>Response.json({code:'COMPANY_NOT_FOUND'},{status:404});
  assert.equal((await read()).productStatus.material.state,'missing');
  assert.equal((await onRequestPost(ctx('',{...base,version:1,products:{...base.products,material:'m2'}}))).status,409);
  assert.equal((await onRequestPost(ctx('',{...base,version:1,name:'Renamed'}))).status,200);
  delete env.CWS_PLATFORM_MATERIAL_ORIGIN;
  delete env.CWS_PLATFORM_MATERIAL_TOKEN;
  assert.equal((await read()).productStatus.material.state,'unconfigured');
  assert.equal((await onRequestPost(ctx('',{...base,version:2,products:{...base.products,material:null}}))).status,200);
  assert.equal((await read()).productStatus.material.state,'unlinked');
});
