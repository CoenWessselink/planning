import test from 'node:test';
import assert from 'node:assert/strict';
import {onRequestGet as identity} from '../../../functions/api/identity.js';
import {onRequestPost as createCompany} from '../../../functions/api/companies.js';
import {onRequestGet as enquiries} from '../../../functions/api/enquiries.js';
import {createMigratedDb} from '../helpers/d1-sqlite.mjs';
import {makeContext,makeRequest,jsonBody} from '../helpers/context.mjs';
const ctx=(db,path,options={},env={})=>makeContext(db,makeRequest('http://127.0.0.1'+path,options),{CWS_PLATFORM_ADMIN_EMAILS:'admin@example.test',...env});
test('platform registry shows verified trial owner, exact start/end and status without pretending a short demo grant is activation',async t=>{
 const db=createMigratedDb();t.after(()=>db.close());await identity(ctx(db,'/api/identity'));
 const created=await createCompany(ctx(db,'/api/companies',{method:'POST',email:'trial-owner@example.test',body:{action:'create',requestId:crypto.randomUUID(),name:'Proefbedrijf',displayName:'Proefeigenaar',startTrial:true,starterDemo:false}},{CWS_SIGNUP_ENABLED:'true'}));assert.equal(created.status,201,await created.clone().text());const company=(await jsonBody(created)).company;
 await db.prepare("INSERT INTO cws_enquiries(id,name,company,email,interest,message) VALUES('lead','Bezoeker','Demo bedrijf','demo@example.test','demo','Vraag')").run();await db.prepare("INSERT INTO cws_demo_requests(request_key,enquiry_id,payload_hash,grant_jti,grant_issued_at,grant_expires_at,privacy_version,created_at) VALUES('request','lead','hash','grant',1000,1300,'v1',1000)").run();
 const response=await enquiries(ctx(db,'/api/enquiries'));assert.equal(response.status,200,await response.clone().text());const data=await jsonBody(response),trial=data.trialRegistrations.find(row=>row.companyId===company.id);assert.equal(trial.company,'Proefbedrijf');assert.equal(trial.contactName,'Proefeigenaar');assert.equal(trial.contactEmail,'trial-owner@example.test');assert.equal(trial.trial.status,'active');assert.equal(trial.trial.startsAt,company.trial.startsAt);assert.equal(trial.trial.endsAt,company.trial.endsAt);assert.ok(trial.createdAt);
 const lead=data.enquiries.find(row=>row.id==='lead');assert.equal(lead.demoAccess.status,'grant_issued');assert.equal(Date.parse(lead.demoAccess.grantExpiresAt)-Date.parse(lead.demoAccess.grantIssuedAt),300000);assert.equal(data.trialRegistrations.some(row=>row.contactEmail==='demo@example.test'),false);
 assert.equal((await enquiries(ctx(db,'/api/enquiries',{email:'trial-owner@example.test'}))).status,403);
});
