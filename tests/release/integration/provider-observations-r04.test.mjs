import assert from 'node:assert/strict';
import test from 'node:test';
import {createMigratedDb} from '../helpers/d1-sqlite.mjs';
import {makeContext,makeRequest,jsonBody} from '../helpers/context.mjs';
import * as provider from '../../../functions/api/platform-provider.js';
const ADMIN='platform@example.test';
function body(){return {id:crypto.randomUUID(),checkedAt:'2026-12-17T10:00:00Z',sourceKind:'provider-api',reportName:'provider.json',reportSha256:'a'.repeat(64),services:[{service:'D1',resource:'planning',metrics:{storageBytes:287342592},cost:null}],reason:'Read-only provider export reviewed.',confirmed:true};}
async function call(db,{value,email=ADMIN,origin}={}){const request=makeRequest('http://127.0.0.1/api/platform-provider',{email,method:value?'POST':'GET',body:value,headers:origin?{Origin:origin}:{},origin:!origin}),response=await (value?provider.onRequestPost:provider.onRequestGet)(makeContext(db,request,{CWS_PLATFORM_ADMIN_EMAILS:ADMIN}));return {status:response.status,...await jsonBody(response)};}
test('only platform operators record immutable source-linked actual provider observations; missing costs remain unknown',async t=>{
 const db=createMigratedDb();t.after(()=>db.close());assert.equal((await call(db,{email:'owner@example.test'})).status,403);assert.equal((await call(db)).observation,null);
 const value=body(),r=await call(db,{value});assert.equal(r.status,201);assert.equal(r.observation.assurance,'operator-confirmed-provider-report');assert.equal(r.observation.services[0].cost,null);assert.equal(r.observation.services[0].metrics.storageBytes,287342592);assert.equal((await call(db,{value})).resumed,true);assert.equal((await call(db,{value:{...value,reason:'Changed'}})).status,409);
 const cost=body();cost.sourceKind='provider-invoice';cost.reportName='invoice.pdf';cost.services=[{service:'Workers',resource:'provider-account',metrics:{},cost:{minorUnits:500,currency:'USD',periodStart:'2026-11-01T00:00:00Z',periodEnd:'2026-12-01T00:00:00Z',scope:'account'}}];assert.equal((await call(db,{value:cost})).status,201);
 const latest=(await call(db)).observation;assert.equal(latest.services.length,2);assert.ok(latest.services.every(s=>s.reportSha256&&s.actorEmail&&s.checkedAt));assert.equal(latest.services.find(s=>s.service==='Workers').cost.scope,'account');assert.equal(latest.services.find(s=>s.service==='D1').cost,null);
 assert.equal((await db.prepare("SELECT COUNT(*) AS n FROM audit_log WHERE action='provider_observation_recorded'").first()).n,2);await assert.rejects(db.prepare('DELETE FROM cws_provider_observations').run(),/immutable/);await assert.rejects(db.prepare("UPDATE cws_provider_observations SET reason='new'").run(),/immutable/);
});
test('provider writes reject secrets, unknown fields, scope-free costs, unbounded numbers and counters without their measured period',async t=>{
 const db=createMigratedDb();t.after(()=>db.close());for(const override of [{confirmed:false},{reportName:'../key.json'},{sourceKind:'estimated'},{token:'secret'},{checkedAt:'2999-01-01T00:00:00Z'},{services:[{service:'D1',resource:'planning',metrics:{storageBytes:-1}}]},{services:[{service:'D1',resource:'planning',metrics:{storageBytes:Infinity}}]},{services:[{service:'D1',resource:'planning',metrics:{requests:8}}]},{services:[{service:'D1',resource:'planning',metrics:{password:1}}]},{services:[{service:'Workers',resource:'account',metrics:{},cost:{minorUnits:500,currency:'USD'}}]}])assert.equal((await call(db,{value:{...body(),...override}})).status,400,JSON.stringify(override));
 assert.equal((await call(db,{value:body(),origin:'https://other.example.test'})).status,403);
 db.failBatchAt=1;assert.equal((await call(db,{value:body()})).status,500);assert.equal((await db.prepare('SELECT COUNT(*) AS n FROM cws_provider_observations').first()).n,0);db.failBatchAt=null;
 const valid=body();valid.services[0].metrics={rowsRead:200,rowsWritten:2};valid.services[0].measurementPeriod={start:'2026-12-01T00:00:00Z',end:'2026-12-17T00:00:00Z'};assert.equal((await call(db,{value:valid})).status,201);
});


test('operator records the actual prepaid invoice period while future measurements and unconfirmed costs remain blocked',async t=>{
 const db=createMigratedDb();t.after(()=>db.close());
 const invoice=body();invoice.sourceKind='provider-invoice';invoice.reportName='invoice.pdf';invoice.services=[{service:'Workers',resource:'provider-account',metrics:{},cost:{minorUnits:500,currency:'USD',periodStart:'2026-12-11T00:00:00Z',periodEnd:'2027-01-11T00:00:00Z',scope:'account'}}];
 const created=await call(db,{value:invoice});assert.equal(created.status,201,JSON.stringify(created));assert.equal(created.observation.services[0].cost.periodEnd,'2027-01-11T00:00:00.000Z');assert.equal(created.observation.services[0].cost.minorUnits,500);
 const advance=structuredClone(invoice);advance.id=crypto.randomUUID();advance.services[0].cost.periodStart='2027-01-01T00:00:00Z';advance.services[0].cost.periodEnd='2027-02-01T00:00:00Z';assert.equal((await call(db,{value:advance})).status,201);
 const before=(await db.prepare('SELECT COUNT(*) n FROM cws_provider_observations').first()).n;
 for(const patch of [{sourceKind:'provider-api'},{confirmed:false},{checkedAt:'2999-01-01T00:00:00Z'}]){const bad={...structuredClone(invoice),...patch,id:crypto.randomUUID()};assert.equal((await call(db,{value:bad})).status,400);}
 const futureUsage=structuredClone(invoice);futureUsage.id=crypto.randomUUID();futureUsage.services[0].metrics={requests:10};futureUsage.services[0].measurementPeriod={start:'2026-12-01T00:00:00Z',end:'2027-01-01T00:00:00Z'};assert.equal((await call(db,{value:futureUsage})).status,400);
 assert.equal((await db.prepare('SELECT COUNT(*) n FROM cws_provider_observations').first()).n,before);
 const unknown=body();assert.equal((await call(db,{value:unknown})).status,201);const loaded=(await call(db)).observation;assert.equal(loaded.services.find(s=>s.service==='D1').cost,null);assert.ok(loaded.services.some(s=>s.cost?.periodEnd==='2027-01-11T00:00:00.000Z'));
});


test('inclusive invoice dates persist literally and replay without converting to UTC instants',async t=>{
 const db=createMigratedDb();t.after(()=>db.close());const value=body();value.sourceKind='provider-invoice';value.reportName='invoice.pdf';value.services=[{service:'Workers',resource:'invoice-dates',metrics:{},cost:{minorUnits:500,currency:'USD',scope:'account',periodStart:'2026-12-11',periodEnd:'2027-01-10',periodPrecision:'date'}}];
 const first=await call(db,{value});assert.equal(first.status,201,JSON.stringify(first));assert.deepEqual(first.observation.services[0].cost,value.services[0].cost);assert.equal((await call(db,{value})).resumed,true);const latest=(await call(db)).observation;assert.deepEqual(latest.services[0].cost,value.services[0].cost);assert.equal((await db.prepare("SELECT COUNT(*) n FROM audit_log WHERE action='provider_observation_recorded'").first()).n,1);
});
test('inclusive date precision rejects non-invoice sources, invalid dates, excess periods and forged precision atomically',async t=>{
 const db=createMigratedDb();t.after(()=>db.close());const value=body();value.sourceKind='provider-invoice';value.services=[{service:'Workers',resource:'invalid-dates',metrics:{},cost:{minorUnits:500,currency:'USD',scope:'account',periodStart:'2026-12-11',periodEnd:'2027-01-10',periodPrecision:'date'}}];
 for(const patch of [{sourceKind:'provider-api'},{confirmed:false},{checkedAt:'2999-01-01T00:00:00Z'}])assert.equal((await call(db,{value:{...structuredClone(value),...patch,id:crypto.randomUUID()}})).status,400);
 for(const patch of [{periodStart:'2026-12-11T00:00:00Z'},{periodEnd:'2027-02-29'},{periodStart:'2027-02-01'},{periodPrecision:'month'},{periodStart:'2024-01-01',periodEnd:'2025-01-01'},{periodStart:'2027-12-17',periodEnd:'2028-01-01'}]){const bad=structuredClone(value);bad.id=crypto.randomUUID();Object.assign(bad.services[0].cost,patch);assert.equal((await call(db,{value:bad})).status,400,JSON.stringify(patch));}
 assert.equal((await db.prepare('SELECT COUNT(*) n FROM cws_provider_observations').first()).n,0);assert.equal((await db.prepare("SELECT COUNT(*) n FROM audit_log WHERE action='provider_observation_recorded'").first()).n,0);
});
test('date precision leaves timestamp history and unknown costs unchanged',async t=>{
 const db=createMigratedDb();t.after(()=>db.close());const exact=body();exact.sourceKind='provider-invoice';exact.services=[{service:'Workers',resource:'timestamp-history',metrics:{},cost:{minorUnits:500,currency:'USD',scope:'account',periodStart:'2026-11-01T00:00:00Z',periodEnd:'2026-12-01T00:00:00Z'}}];const saved=await call(db,{value:exact});assert.equal(saved.status,201);assert.equal(Object.hasOwn(saved.observation.services[0].cost,'periodPrecision'),false);assert.equal(saved.observation.services[0].cost.periodStart,'2026-11-01T00:00:00.000Z');
 assert.equal((await call(db,{value:body()})).status,201);assert.equal((await call(db)).observation.services.find(s=>s.service==='D1').cost,null);
});

test('same provider resource retains limits, usage and distinct invoiced scopes and sources',async t=>{
 const db=createMigratedDb();t.after(()=>db.close());
 const providerRow=async(metrics,cost=null,hash='a')=>{
   const value=body();value.services[0].metrics=metrics;value.services[0].cost=cost;
   value.reportSha256=hash.repeat(64);if(cost)value.sourceKind='provider-invoice';
   assert.equal((await call(db,{value})).status,201);
 };
 const invoice={minorUnits:500,currency:'USD',scope:'account',periodStart:'2026-12-11',periodEnd:'2027-01-10',periodPrecision:'date'};
 await providerRow({storageBytes:42});await providerRow({storageLimitBytes:1000});
 await providerRow({},invoice);await providerRow({},invoice);
 await providerRow({},{...invoice,scope:'resource',minorUnits:0});
 await providerRow({},{...invoice,currency:'EUR'});
 await providerRow({},{...invoice,minorUnits:99},'b');
 const services=(await call(db)).observation.services;
 assert.equal(services.length,6);assert.ok(services.some(s=>s.metrics.storageLimitBytes===1000));
 assert.ok(services.some(s=>s.metrics.storageBytes===42));
 assert.equal(services.filter(s=>s.cost?.scope==='account').length,3);
 assert.ok(services.some(s=>s.cost?.scope==='resource'&&s.cost.minorUnits===0));
});
