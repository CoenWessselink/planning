import assert from 'node:assert/strict';
import test from 'node:test';
import {createMigratedDb} from '../helpers/d1-sqlite.mjs';
import {makeContext,makeRequest,jsonBody} from '../helpers/context.mjs';
import {provisionCompany,scopedDatabase} from '../../../functions/api/_tenancy.js';
import {writeStateCAS} from '../../../functions/api/_state_storage.js';
import {DEFAULT_STATE_JSON} from '../../../functions/api/_shared.js';
import * as sessions from '../../../functions/api/support-sessions.js';
import * as state from '../../../functions/api/state.js';
import * as identity from '../../../functions/api/identity.js';
import * as companies from '../../../functions/api/companies.js';
const OP='support@cws.test',OWNER='owner@cws.test',GUEST='guest@cws.test',OTHER='other@cws.test';
function context(db,path,{email=OP,companyId='',method='GET',body,cookie='',headers={}}={}){
  return makeContext(db,makeRequest('http://127.0.0.1'+path,{email,method,body,headers:{...(companyId?{'X-CWS-Company':companyId}:{}),Cookie:[companyId?'cws_company='+companyId:'',cookie].filter(Boolean).join('; '),...headers}}),{CWS_PLATFORM_ADMIN_EMAILS:OP});
}
async function call(fn,db,path,options){const response=await fn(context(db,path,options));return {status:response.status,response,...await jsonBody(response)};}
async function fixture(t){
  const db=createMigratedDb();t.after(()=>db.close());await provisionCompany(db,{id:'support-a',name:'Support A',ownerEmail:OWNER,status:'active'});await provisionCompany(db,{id:'support-b',name:'Support B',ownerEmail:OTHER,status:'active'});
  for(const [email,scope]of [[GUEST,'projects'],[OTHER,'company']])await db.prepare("INSERT INTO cws_memberships(company_id,email,display_name,role,active,access_scope) VALUES('support-a',?,?,'viewer',1,?)").bind(email,email,scope).run();
  const model=JSON.parse(DEFAULT_STATE_JSON);model.projects={order:['P1','P2'],byId:{P1:{id:'P1',name:'Toegestaan'},P2:{id:'P2',name:'SECRET-HIDDEN'}},deptHours:[]};model.ganttV2.byProject={P1:{rows:[],sched:{}},P2:{rows:[],sched:{}}};
  await writeStateCAS(scopedDatabase(db,'support-a'),{state:model,baseVersion:1,email:OWNER});
  await db.prepare("INSERT INTO cws_project_members(company_id,project_id,email,display_name,role,scope_kind,active,created_by,updated_by) VALUES('support-a','P1',?,?,'viewer','project',1,'owner@cws.test','owner@cws.test')").bind(GUEST,GUEST).run();return db;
}
async function grant(db,{email=GUEST,targetEmail=email,projectId='P1'}={}){return call(sessions.onRequestPost,db,'/api/support-sessions',{email,companyId:'support-a',method:'POST',body:{action:'grant',targetEmail,projectId,reason:'Hulp bij mijn planning',minutes:60,confirmed:true,confirmation:'TOESTEMMING Support A'}});}
async function start(db,consentId,extra={}){const r=await call(sessions.onRequestPost,db,'/api/support-sessions',{method:'POST',body:{action:'start',companyId:'support-a',consentId,reason:'Gevraagde diagnose',confirm:'READ_ONLY',...extra}});return {...r,cookie:r.response.headers.get('Set-Cookie')?.split(';')[0]};}

test('support scope: self consent binds target and existing planning, authenticates the real operator and never broadens reads',async t=>{
  const db=await fixture(t);
  assert.equal((await grant(db,{targetEmail:OWNER})).code,'SUPPORT_TARGET_FORBIDDEN');
  assert.equal((await grant(db,{projectId:'P2'})).code,'SUPPORT_PROJECT_FORBIDDEN');
  assert.equal((await grant(db,{projectId:'missing'})).code,'PROJECT_NOT_FOUND');
  const consent=await grant(db);assert.equal(consent.status,201);
  assert.equal((await start(db,consent.consent.id,{projectId:'P2'})).code,'SUPPORT_SCOPE_MISMATCH');
  const active=await start(db,consent.consent.id);assert.equal(active.status,201);assert.equal(active.session.targetEmail,GUEST);assert.equal(active.session.projectId,'P1');assert.equal(active.session.viewKind,'same-cws-data');assert.ok(active.session.createdAt);assert.equal(active.session.endedAt,null);
  const who=await call(identity.onRequestGet,db,'/api/identity',{companyId:'support-a',cookie:active.cookie,headers:{'X-CWS-Identity':OP}});assert.equal(who.status,200);assert.equal(who.email,OP);assert.equal(who.role,'viewer');assert.equal(who.accessScope,'projects');
  const read=await call(state.onRequestGet,db,'/api/state',{companyId:'support-a',cookie:active.cookie,headers:{'X-CWS-Identity':OP}});assert.equal(read.status,200);assert.equal(read.response.headers.get('X-CWS-User-Email'),OP);assert.deepEqual(Object.keys(JSON.parse(read.stateJson).projects.byId),['P1']);assert.doesNotMatch(read.stateJson,/SECRET-HIDDEN/);
  assert.equal((await call(state.onRequestPut,db,'/api/state',{companyId:'support-a',cookie:active.cookie,method:'PUT',body:{}})).code,'SUPPORT_READ_ONLY');
  assert.equal((await call(identity.onRequestGet,db,'/api/identity',{companyId:'support-a',cookie:active.cookie,headers:{'X-CWS-Identity':GUEST}})).code,'IDENTITY_CONTEXT_CHANGED');
  const account=await call(companies.onRequestGet,db,'/api/companies',{companyId:'support-a',cookie:active.cookie});assert.equal(account.user.email,OP);assert.equal(account.companies[0].accessScope,'projects');assert.equal(account.companies[0].contactEmail,undefined);
});
test('support scope: target sees operator/context/history, stops only its own session in the selected company and audits stop',async t=>{
  const db=await fixture(t),consent=await grant(db),active=await start(db,consent.consent.id);
  let list=await call(sessions.onRequestGet,db,'/api/support-sessions?options=1',{email:GUEST,companyId:'support-a'});assert.equal(list.status,200);assert.equal(list.sessions[0].actorEmail,OP);assert.equal(list.sessions[0].active,true);assert.deepEqual(list.targets[0].projects.map(x=>x.id),['P1']);
  assert.equal((await call(sessions.onRequestGet,db,'/api/support-sessions',{email:OTHER,companyId:'support-a'})).sessions.length,0);
  const bootstrap=await call(companies.onRequestGet,db,'/api/companies',{email:GUEST,companyId:'support-a'});assert.equal(bootstrap.activeSupportSessions[0].id,active.session.id);
  assert.equal((await call(sessions.onRequestPost,db,'/api/support-sessions',{email:OTHER,companyId:'support-a',method:'POST',body:{action:'stop',id:active.session.id}})).status,404);
  assert.equal((await call(sessions.onRequestPost,db,'/api/support-sessions',{email:OTHER,companyId:'support-b',method:'POST',body:{action:'stop',id:active.session.id}})).status,404);
  assert.equal((await call(sessions.onRequestPost,db,'/api/support-sessions',{email:GUEST,companyId:'support-a',method:'POST',body:{action:'stop',id:active.session.id}})).status,200);
  assert.equal((await call(state.onRequestGet,db,'/api/state',{companyId:'support-a',cookie:active.cookie})).code,'SUPPORT_SESSION_EXPIRED');
  list=await call(sessions.onRequestGet,db,'/api/support-sessions',{email:OWNER,companyId:'support-a'});assert.equal(list.sessions[0].active,false);assert.ok(list.sessions[0].endedAt);assert.ok(list.sessions[0].createdAt);assert.equal(list.sessions[0].reason,'Gevraagde diagnose');
  const event=await db.prepare("SELECT actor_email,metadata_json FROM audit_log WHERE tenant_id='support-a' AND action='support_session_stopped'").first();assert.equal(event.actor_email,GUEST);assert.equal(JSON.parse(event.metadata_json).sessionId,active.session.id);
});
test('support scope: revoking membership or project grant blocks an already open operator immediately',async t=>{
  const db=await fixture(t),consent=await grant(db),active=await start(db,consent.consent.id);
  await db.prepare("UPDATE cws_project_members SET active=0 WHERE company_id='support-a' AND email=?").bind(GUEST).run();
  assert.equal((await call(state.onRequestGet,db,'/api/state',{companyId:'support-a',cookie:active.cookie})).code,'SUPPORT_SESSION_EXPIRED');
  assert.equal((await start(db,consent.consent.id)).code,'SUPPORT_PROJECT_FORBIDDEN');
  await db.prepare("UPDATE cws_project_members SET active=1 WHERE company_id='support-a' AND email=?").bind(GUEST).run();
  await db.prepare("UPDATE cws_memberships SET active=0 WHERE company_id='support-a' AND email=?").bind(GUEST).run();
  assert.equal((await call(identity.onRequestGet,db,'/api/identity',{companyId:'support-a',cookie:active.cookie})).code,'SUPPORT_SESSION_EXPIRED');
});
test('support scope: admin may approve a named member; consent cannot outlive lost grantor authority',async t=>{
  const db=await fixture(t),consent=await grant(db,{email:OWNER,targetEmail:GUEST}),active=await start(db,consent.consent.id);assert.equal(active.status,201);
  await db.prepare("INSERT INTO cws_memberships(company_id,email,display_name,role,active) VALUES('support-a','other-admin@cws.test','Second','admin',1)").run();
  await db.prepare("UPDATE cws_memberships SET role='viewer' WHERE company_id='support-a' AND email=?").bind(OWNER).run();
  assert.equal((await call(identity.onRequestGet,db,'/api/identity',{companyId:'support-a',cookie:active.cookie})).code,'SUPPORT_SESSION_EXPIRED');
});
