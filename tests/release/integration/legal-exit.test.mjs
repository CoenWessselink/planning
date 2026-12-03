import assert from 'node:assert/strict';
import test from 'node:test';
import { createHash } from 'node:crypto';
import { createMigratedDb } from '../helpers/d1-sqlite.mjs';
import { makeContext,makeRequest } from '../helpers/context.mjs';
import { provisionCompany } from '../../../functions/api/_tenancy.js';
import * as companyApi from '../../../functions/api/company.js';
import * as filesApi from '../../../functions/api/files.js';
import * as requestsApi from '../../../functions/api/data-requests.js';

async function fixture(t) {
  const db=createMigratedDb();t.after(()=>db.close());
  await provisionCompany(db,{id:'exit_a',name:'Bedrijf A',ownerEmail:'a@example.test',status:'active'});
  await provisionCompany(db,{id:'exit_b',name:'Bedrijf B',ownerEmail:'b@example.test',status:'active'});
  await db.prepare("INSERT INTO cws_memberships(company_id,email,display_name,role,active) VALUES('exit_a','reader@example.test','Lezer','viewer',1)").run();
  const ctx=(path,{company='exit_a',email=company==='exit_a'?'a@example.test':'b@example.test',method='GET',body,headers={}}={})=>makeContext(db,makeRequest('http://127.0.0.1'+path,{email,method,body,headers:{Cookie:'cws_company='+company,'X-CWS-Company':company,...headers}}),{CWS_PLATFORM_ADMIN_EMAILS:'admin@example.test'});
  async function file(id,tenant,body) {
    const bytes=Buffer.from(body),sha=createHash('sha256').update(bytes).digest('hex');
    await db.prepare('INSERT INTO cws_files(id,company_id,object_key,name,content_type,size_bytes,sha256,created_by) VALUES(?,?,?,?,?,?,?,?)').bind(id,tenant,'companies/'+tenant+'/'+id,id+'.txt','text/plain',bytes.length,sha,tenant==='exit_a'?'a@example.test':'b@example.test').run();
    await db.prepare('INSERT INTO cws_file_chunks(company_id,file_id,chunk_index,chunk_base64) VALUES(?,?,0,?)').bind(tenant,id,bytes.toString('base64')).run();
    return sha;
  }
  return {db,ctx,file};
}

test('expired tenant admin can export own records and original files, with no tokens or other company data',async t=>{
  const {db,ctx,file}=await fixture(t);const sha=await file('a_document','exit_a','origineel A');await file('b_document','exit_b','geheim B');
  await db.prepare("INSERT INTO cws_invitations(id,company_id,email,display_name,role,token_hash,expires_at,created_by) VALUES('invite_a','exit_a','invitee@example.test','Invitee','viewer','NEVER_EXPORT_INVITATION_SECRET','2099-01-01','a@example.test')").run();
  await db.prepare("UPDATE cws_invitations SET project_id='project_a',project_role='planner',scope_kind='departments',department_ids_json='[\"montage\"]',access_expires_at='2098-01-01',external_company='Partner A' WHERE id='invite_a'").run();
  await db.prepare("UPDATE cws_memberships SET access_scope='projects' WHERE company_id='exit_a' AND email='reader@example.test'").run();
  await db.prepare("INSERT INTO cws_project_members(company_id,project_id,email,display_name,role,scope_kind,department_ids_json,created_by,updated_by) VALUES('exit_a','project_a','reader@example.test','Projectgast','viewer','departments','[\"montage\"]','a@example.test','a@example.test'),('exit_b','NEVER_EXPORT_PROJECT','b@example.test','Andere beheerder','manager','project','[]','b@example.test','b@example.test')").run();
  await db.prepare("INSERT INTO cws_support_tickets(id,company_id,subject,description,created_by) VALUES('ticket_a','exit_a','Vraag','Eigen vraag','a@example.test')").run();
  await db.prepare("INSERT INTO cws_support_notes(id,ticket_id,body,internal,created_by) VALUES('note_public','ticket_a','Klantzichtbaar antwoord',0,'admin@example.test'),('note_private','ticket_a','NEVER_EXPORT_INTERNAL_NOTE',1,'admin@example.test')").run();
  await db.prepare("UPDATE cws_companies SET status='paused',billing_access_until='2001-01-01',billing_status='expired' WHERE id='exit_a'").run();
  const exported=await companyApi.onRequestGet(ctx('/api/company?action=export&companyId=exit_a'));assert.equal(exported.status,200);
  const text=await exported.text(),data=JSON.parse(text);
  assert.equal(data.format,'cws-company-export-v2');assert.equal(data.exportComplete,true);assert.equal(data.filesEmbedded,false);assert.equal(data.stateVersion,1);
  assert.equal(data.files.length,1);assert.equal(data.files[0].sha256,sha);assert.equal(data.supportReplies.length,1);
  assert.equal(data.users.find(user=>user.email==='reader@example.test').access_scope,'projects');
  assert.equal(data.projectMembers.length,1);assert.equal(data.projectMembers[0].project_id,'project_a');assert.equal(data.projectMembers[0].scope_kind,'departments');
  assert.equal(data.invitations[0].project_role,'planner');assert.equal(data.invitations[0].access_expires_at,'2098-01-01');assert.equal(data.invitations[0].external_company,'Partner A');
  assert.doesNotMatch(text,/NEVER_EXPORT|geheim B|b_document|token_hash|provider_key_hash/);
  const original=await filesApi.onRequestGet(ctx(data.files[0].downloadUrl));assert.equal(original.status,200);assert.equal(await original.text(),'origineel A');
  assert.equal((await filesApi.onRequestGet(ctx('/api/files?id=a_document'))).status,403,'ordinary planning document access remains inactive');
  assert.equal((await filesApi.onRequestGet(ctx('/api/files?id=b_document&exit=1&companyId=exit_a'))).status,404);
  assert.equal((await filesApi.onRequestGet(ctx('/api/files?id=a_document&exit=1&companyId=exit_b'))).status,409);
  assert.equal((await filesApi.onRequestGet(ctx('/api/files?id=a_document&exit=1&companyId=exit_a',{email:'reader@example.test'}))).status,403);
  assert.equal((await companyApi.onRequestGet(ctx('/api/company?action=export&companyId=exit_a',{email:'reader@example.test'}))).status,403);
});

test('internal export includes project guests without duplicating legacy company users',async t=>{
  const {db,ctx}=await fixture(t);
  await db.prepare("INSERT INTO app_users(email,display_name,role,active) VALUES('internal-admin@example.test','Interne beheerder','admin',1)").run();
  await db.prepare("INSERT INTO cws_memberships(company_id,email,display_name,role,active,access_scope) VALUES('internal','internal-guest@example.test','Projectgast','viewer',1,'projects')").run();
  const response=await companyApi.onRequestGet(ctx('/api/company?action=export&companyId=internal',{company:'internal',email:'internal-admin@example.test'}));
  assert.equal(response.status,200);const payload=await response.json();
  assert.equal(payload.users.filter(user=>user.email==='internal-admin@example.test').length,1);
  assert.equal(payload.users.find(user=>user.email==='internal-guest@example.test').access_scope,'projects');
  assert.equal(await db.prepare("SELECT email FROM app_users WHERE email='internal-guest@example.test'").first(),null);
});

test('data request is durable and idempotent, does not cancel or delete, and only platform can record completion with 30 retrieval days',async t=>{
  const {db,ctx,file}=await fixture(t);await file('stay','exit_a','blijft behouden');
  const input={action:'create',type:'switch',description:'Verzoek om overstap naar eigen opslag.',understood:true,requestId:'request-unique-1234567'};
  let response=await requestsApi.onRequestPost(ctx('/api/data-requests',{method:'POST',body:input}));assert.equal(response.status,201);const first=(await response.json()).request;
  assert.equal(first.status,'requested');assert.equal(Date.parse(first.targetAt)-Date.parse(first.createdAt),30*86400000);
  response=await requestsApi.onRequestPost(ctx('/api/data-requests',{method:'POST',body:input}));assert.equal(response.status,200);assert.equal((await response.json()).request.id,first.id);
  response=await requestsApi.onRequestPost(ctx('/api/data-requests',{method:'POST',body:{...input,type:'delete'}}));assert.equal(response.status,409);
  assert.equal((await db.prepare("SELECT status FROM cws_companies WHERE id='exit_a'").first()).status,'active');assert.equal((await db.prepare("SELECT COUNT(*) AS n FROM cws_files WHERE company_id='exit_a'").first()).n,1);
  assert.equal((await requestsApi.onRequestPatch(ctx('/api/data-requests',{method:'PATCH',body:{id:first.id,status:'completed',confirmed:true,outcome:'Uitvoer overgedragen en op volledigheid gecontroleerd.'}}))).status,403);
  const platformBody={id:first.id,status:'completed',confirmed:true,billingReviewed:true,outcome:'Uitvoer overgedragen en op volledigheid gecontroleerd.'};
  response=await requestsApi.onRequestPatch(ctx('/api/data-requests',{email:'admin@example.test',method:'PATCH',body:{...platformBody,confirmed:false}}));assert.equal(response.status,400);
  response=await requestsApi.onRequestPatch(ctx('/api/data-requests',{email:'admin@example.test',method:'PATCH',body:platformBody}));assert.equal(response.status,200);const completed=(await response.json()).request;
  assert.equal(Date.parse(completed.retrievalUntil)-Date.parse(completed.completedAt),30*86400000);
  assert.equal((await db.prepare("SELECT COUNT(*) AS n FROM cws_files WHERE company_id='exit_a'").first()).n,1,'status does not physically delete customer data');
  response=await requestsApi.onRequestGet(ctx('/api/data-requests',{company:'exit_b'}));assert.deepEqual((await response.json()).requests,[]);
  assert.equal((await requestsApi.onRequestGet(ctx('/api/data-requests?scope=platform'))).status,403);
  response=await requestsApi.onRequestGet(ctx('/api/data-requests?scope=platform',{email:'admin@example.test'}));assert.equal((await response.json()).requests.length,1);
  assert.equal((await requestsApi.onRequestPatch(ctx('/api/data-requests',{email:'admin@example.test',method:'PATCH',body:platformBody}))).status,409,'completed evidence cannot be silently rewritten');
});

test('expired admin may request deletion but a reader, other company or stale tab cannot act for them',async t=>{
  const {db,ctx}=await fixture(t);await db.prepare("UPDATE cws_companies SET status='archived' WHERE id='exit_a'").run();
  const input={action:'create',type:'delete',description:'Verwijder na controle van mijn bewaarplichten.',understood:true,requestId:'delete-request-12345678'};
  assert.equal((await requestsApi.onRequestPost(ctx('/api/data-requests',{method:'POST',body:input,email:'reader@example.test'}))).status,403);
  assert.equal((await requestsApi.onRequestPost(ctx('/api/data-requests',{method:'POST',body:input,headers:{'X-CWS-Company':'exit_b'}}))).status,409);
  let response=await requestsApi.onRequestPost(ctx('/api/data-requests',{method:'POST',body:input}));assert.equal(response.status,201);const request=(await response.json()).request;
  assert.equal(Date.parse(request.targetAt)-Date.parse(request.createdAt),28*86400000);
  response=await requestsApi.onRequestPost(ctx('/api/data-requests',{company:'exit_b',method:'POST',body:{action:'withdraw',id:request.id}}));assert.equal(response.status,409);
  response=await requestsApi.onRequestPost(ctx('/api/data-requests',{method:'POST',body:{action:'withdraw',id:request.id}}));assert.equal(response.status,200);assert.equal((await response.json()).request.status,'withdrawn');
});
