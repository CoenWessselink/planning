import assert from 'node:assert/strict';
import test from 'node:test';
import {createMigratedDb} from '../helpers/d1-sqlite.mjs';
import {makeContext,makeRequest,jsonBody} from '../helpers/context.mjs';
import {provisionCompany} from '../../../functions/api/_tenancy.js';
import * as operations from '../../../functions/api/platform-operations.js';
const ADMIN='platform@cws.test',OWNER='owner@cws.test';
function ctx(db,{email=ADMIN,body,method=body?'POST':'GET',headers={},query=''}={}){return makeContext(db,makeRequest('http://127.0.0.1/api/platform-operations'+query,{email,method,body,headers,origin:!headers.Origin}),{CWS_PLATFORM_ADMIN_EMAILS:ADMIN});}
async function call(db,options){const response=await (options?.body?operations.onRequestPost:operations.onRequestGet)(ctx(db,options));return {status:response.status,...await jsonBody(response)};}
async function fixture(t){const db=createMigratedDb();t.after(()=>db.close());await provisionCompany(db,{id:'ops',name:'Operations fixture',ownerEmail:OWNER,status:'active'});return db;}
function report(overrides={}){return {id:crypto.randomUUID(),kind:'restore',outcome:'pass',checkedAt:'2026-01-01T10:00:00Z',reportName:'verification.json',reportSha256:'a'.repeat(64),summary:{checks:90,failed:0,productionWrites:0,externalRequests:0,restoreScope:'isolated-full-database'},reason:'Geïsoleerd herstelrapport gecontroleerd.',confirmed:true,...overrides};}
test('operations reads real attention causes without business writes or invented provider health',async t=>{
 const db=await fixture(t);await db.prepare("INSERT INTO cws_enquiries(id,name,company,email,interest,message) VALUES('e','Contact','Aanvraag BV','contact@cws.test','Demo','Graag een demo')").run();
 await db.prepare("UPDATE cws_companies SET trial_enabled=1,trial_starts_at='2020-01-01T00:00:00Z',trial_ends_at='2020-02-01T00:00:00Z' WHERE id='ops'").run();
 await db.prepare("INSERT INTO cws_support_tickets(id,company_id,subject,description,created_by) VALUES('t','ops','Vraag','Toelichting',?)").bind(OWNER).run();
 const before=(await db.prepare('SELECT COUNT(*) AS n FROM audit_log').first()).n;
 const r=await call(db);assert.equal(r.status,200);assert.equal(r.health.databaseSchema.status,'pass');assert.equal(r.provider.costs,null);assert.equal(r.provider.usage,null);assert.equal(r.provider.status,'unknown');assert.equal(r.evidence.latest.backup.latest,null);
 for(const kind of ['enquiry','trial','support'])assert.ok(r.attention.some(x=>x.kind===kind),kind);
 assert.ok(r.attention.every(x=>(x.at||x.state==='not-recorded')&&x.meaning&&x.action&&x.href));assert.equal(r.evidence.latest.backup.reviewStatus,'not-recorded');assert.equal((await db.prepare('SELECT COUNT(*) AS n FROM audit_log').first()).n,before);
 assert.equal((await call(db,{email:OWNER})).status,403);
 assert.equal((await call(db,{email:OWNER,body:report()})).status,403);
});
test('operational evidence has provenance, is immutable, audited and idempotent',async t=>{
 const db=await fixture(t),body=report();let r=await call(db,{body});assert.equal(r.status,201);assert.equal(r.evidence.assurance,'operator-confirmed-external-report');assert.equal(r.evidence.actorEmail,ADMIN);
 r=await call(db,{body});assert.equal(r.status,200);assert.equal(r.resumed,true);
 assert.equal((await call(db,{body:{...body,reason:'Andere uitleg'}})).status,409);
 assert.equal((await db.prepare("SELECT COUNT(*) AS n FROM audit_log WHERE action='platform_evidence_recorded'").first()).n,1);
 await assert.rejects(db.prepare("UPDATE cws_platform_evidence SET outcome='fail'").run(),/immutable/);await assert.rejects(db.prepare('DELETE FROM cws_platform_evidence').run(),/immutable/);
 const failed=report({checkedAt:'2026-02-01T10:00:00Z',outcome:'fail',summary:{checks:1,failed:1}});assert.equal((await call(db,{body:failed})).status,201);
 r=await call(db);assert.equal(r.evidence.latest.restore.latest.outcome,'fail');assert.equal(r.evidence.latest.restore.lastSuccessful.id,body.id);assert.ok(r.attention.some(x=>x.kind==='evidence-restore'));
});
test('reports reject invalid success, future checks, raw payloads and cross-origin changes',async t=>{
 const db=await fixture(t);
 const invalid=[{confirmed:false},{summary:{checks:0,failed:0,restoreScope:'isolated-full-database',productionWrites:0,externalRequests:0}},{summary:{checks:1,failed:1}},{summary:{checks:1,failed:0,productionWrites:1,externalRequests:0,restoreScope:'selected-company'}},{checkedAt:'2999-01-01T10:00:00Z'},{reportName:'C:\\private\\verification.json'},{summary:{checks:1,failed:0,token:'secret'}},{kind:'release',sourceCommit:'a'.repeat(40),summary:{checks:1,failed:0}}];
 for(const change of invalid)assert.equal((await call(db,{body:report(change)})).status,400,JSON.stringify(change));
 assert.equal((await call(db,{body:{...report(),rawReport:{token:'secret'}}})).status,400);
 assert.equal((await call(db,{body:report(),headers:{Origin:'https://other.invalid'}})).status,403);
 assert.equal((await db.prepare('SELECT COUNT(*) AS n FROM cws_platform_evidence').first()).n,0);
});
test('evidence and audit commit atomically; history cursors do not drop equal timestamps',async t=>{
 const db=await fixture(t);db.failBatchAt=1;assert.equal((await call(db,{body:report()})).status,500);assert.equal((await db.prepare('SELECT COUNT(*) AS n FROM cws_platform_evidence').first()).n,0);db.failBatchAt=null;
 for(let i=0;i<53;i++)assert.equal((await call(db,{body:report()})).status,201);
 let r=await call(db);assert.equal(r.evidence.items.length,50);assert.ok(r.evidence.before);const ids=new Set(r.evidence.items.map(x=>x.id));r=await call(db,{query:'?before='+r.evidence.before});assert.equal(r.evidence.items.length,3);for(const row of r.evidence.items){assert.equal(ids.has(row.id),false);ids.add(row.id);}assert.equal(ids.size,53);
 assert.equal((await call(db,{query:'?before=bad'})).status,400);assert.equal((await call(db,{query:'?unexpected=1'})).status,400);
});

test('release evidence exposes the matching fixed deployment histories without implying a database rollback',async t=>{
 const db=await fixture(t),value=report({kind:'release',sourceCommit:'a'.repeat(40),summary:{checks:4,failed:0,appDeploymentId:'61304e94-095c-44ae-a869-ba2c9513da23',websiteDeploymentId:'09d3633a-5dc7-4e34-93a5-0bde2a0ea2b8',demoDeploymentId:'5b39419c-f8b2-4c6c-a96f-c92826ea4424'}}),r=await call(db,{body:value});assert.equal(r.status,201);assert.deepEqual(r.evidence.deploymentLinks.map(x=>new URL(x.href).pathname.split('/').at(-1)),['planning','cws-planning','cws-planning-demo']);assert.ok(r.evidence.deploymentLinks.every(x=>new URL(x.href).origin==='https://dash.cloudflare.com'&&x.deploymentId));
});

test('a later selective drill cannot hide a missing, stale or failed full database restore',async t=>{
 const db=await fixture(t),now=Date.now()-10000,stamp=days=>new Date(now-days*86400000).toISOString();
 const base=report(),company=report({checkedAt:stamp(0),summary:{...base.summary,restoreScope:'selected-company'}});
 assert.equal((await call(db,{body:company})).status,201);
 let x=await call(db);
 assert.equal(x.evidence.latest.companyRestore.latest.id,company.id);
 assert.equal(x.evidence.latest.restore.reviewStatus,'not-recorded');
 assert.ok(x.attention.some(a=>a.kind==='evidence-restore'));
 const old=report({checkedAt:stamp(91)});
 assert.equal((await call(db,{body:old})).status,201);
 x=await call(db);assert.equal(x.evidence.latest.restore.reviewStatus,'overdue');
 assert.equal(x.evidence.latest.restore.reviewDueAt,stamp(1));
 const failed=report({checkedAt:stamp(1),outcome:'fail',summary:{...base.summary,failed:1}});
 assert.equal((await call(db,{body:failed})).status,201);
 x=await call(db);assert.equal(x.evidence.latest.restore.reviewStatus,'failed');
 assert.equal(x.evidence.latest.restore.lastSuccessful.id,old.id);
 assert.equal(x.evidence.latest.companyRestore.reviewStatus,'recorded');
 assert.equal(x.evidence.latest.companyRestore.reviewDueAt,null);
});
