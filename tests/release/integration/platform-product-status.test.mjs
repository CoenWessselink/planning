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

test('operator comparison reads only the linked invoice summaries, with no private fields or support access',async t=>{
  const db=createMigratedDb();
  t.after(()=>db.close());
  const admin='operator@example.test',owner='owner@example.test';
  const env={CWS_PLATFORM_ADMIN_EMAILS:admin,CWS_PLATFORM_MATERIAL_ORIGIN:'https://material.test',CWS_PLATFORM_MATERIAL_TOKEN:'read-only'};
  for(const id of ['one','two']){
    await provisionCompany(db,{id,name:'Same name',ownerEmail:owner,status:'active'});
    db.sqlite.prepare(`INSERT INTO cws_billing_orders(id,company_id,created_by,plan_id,plan_snapshot_json,seller_snapshot_json,
      billing_json,currency,amount_cents,tax_cents,total_cents,tax_rate_bps,mode,request_key,request_fingerprint,
      method,sequence_type,terms_version,consent_at)
      VALUES(?,?,?,'plan','{}','{}','{}','EUR',100,21,121,2100,'test',?,'hash','ideal','oneoff','v1','2026-01-01')`).run(id,id,owner,id);
    db.sqlite.prepare(`INSERT INTO cws_billing_invoices(company_id,order_id,kind,mode,source_key,amount_cents,tax_cents,total_cents,snapshot_json,issued_at)
      VALUES(?,?,'invoice','test',?,100,21,121,'{"private":"secret"}','2026-12-13 00:00:00')`).run(id,id,id);
  }
  let invoice={number:'MAT-1',totalCents:-100,currency:'EUR',status:'credit',issuedAt:'2026-12-01',mode:'live',secret:'private',url:'https://private.test'};
  t.mock.method(globalThis,'fetch',async target=>{
    const url=new URL(target);
    assert.equal(url.searchParams.get('companyId'),'m1');
    return Response.json({companyId:'m1',name:'Material',status:'active',planKey:'m',seatLimit:5,activeUsers:2,trialEndsAt:null,
      ...(url.searchParams.get('include')==='invoices'?{invoices:[invoice]}:{})});
  });
  const url='http://127.0.0.1/api/platform-customers';
  const created=await onRequestPost(makeContext(db,makeRequest(url,{method:'POST',email:admin,body:{
    id:'one',name:'Same name',version:0,reason:'private',products:{planning:'one',material:'m1',weld:null}
  }}),env));
  assert.equal(created.status,201);
  const read=(headers={},email=admin,extra='&invoices=1')=>onRequestGet(makeContext(db,makeRequest(
    url+'?id=one&include=productStatus&overview=1'+extra,{headers,email}),env));
  assert.equal((await read({},owner)).status,403);
  db.sqlite.exec(`INSERT INTO cws_support_consents(id,company_id,granted_by,reason,expires_at)
      VALUES('consent','one','owner@example.test','Help','2099-01-01');
    INSERT INTO cws_support_sessions(id,company_id,consent_id,actor_email,reason,expires_at)
      VALUES('support','one','consent','operator@example.test','Help','2099-01-01');`);
  assert.equal((await read({Cookie:'cws_support=support'})).status,403);
  const overview=await (await read()).json();
  assert.doesNotMatch(JSON.stringify(overview),/secret|private|history|owner@/);
  const {planning,material}=overview.productStatus;
  assert.deepEqual(planning.summary.invoices.map(i=>i.number),['TEST-CWS-2026-000001']);
  assert.deepEqual(material.summary.invoices,[{number:'MAT-1',issuedAt:'2026-12-01',status:'credit',totalCents:-100,currency:'EUR',mode:'live'}]);
  assert.equal((await (await read({},admin,'')).json()).productStatus.planning.summary.invoices,undefined);
  invoice={...invoice,totalCents:'100'};
  const invalid=await (await read()).json();
  assert.equal(invalid.productStatus.material.state,'verified');
  assert.equal(invalid.productStatus.material.summary.invoices,null);
});
