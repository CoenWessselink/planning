import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
import vm from 'node:vm';
import { D1Sqlite,createMigratedDb } from '../helpers/d1-sqlite.mjs';
import { makeContext,makeRequest,jsonBody } from '../helpers/context.mjs';
import { provisionCompany,scopedDatabase,requireCompanyContext } from '../../../functions/api/_tenancy.js';
import { DEFAULT_STATE_JSON } from '../../../functions/api/_shared.js';
import { writeStateCAS,readActiveState } from '../../../functions/api/_state_storage.js';
import * as stateApi from '../../../functions/api/state.js';
import * as companyApi from '../../../functions/api/company.js';
import * as companiesApi from '../../../functions/api/companies.js';
import * as platformApi from '../../../functions/api/platform.js';
import * as usersApi from '../../../functions/api/users.js';
import * as identityApi from '../../../functions/api/identity.js';
import * as invitationsApi from '../../../functions/api/invitations.js';
import * as filesApi from '../../../functions/api/files.js';
import * as revisionsApi from '../../../functions/api/revisions.js';
import * as revisionSave from '../../../functions/api/revision-save.js';
import * as revisionDelete from '../../../functions/api/revision-delete.js';
import * as auditApi from '../../../functions/api/audit.js';
import * as ganttApi from '../../../functions/api/gantt-save.js';
import * as resetApi from '../../../functions/api/state-reset.js';
import * as cleanupApi from '../../../functions/api/d1-cleanup.js';

const A='company_a',B='company_b',OWNER_A='alice@example.test',OWNER_B='bob@example.test';
function ctx(db,path,{email=OWNER_A,companyId=A,method='GET',body,headers={},env={}}={}){
  return makeContext(db,makeRequest('http://127.0.0.1'+path,{email,method,body,headers:{...(companyId?{Cookie:`cws_company=${companyId}`,'X-CWS-Company':companyId}:{}),...headers}}),env);
}
async function fixture(t){const db=createMigratedDb();t.after(()=>db.close());await provisionCompany(db,{id:A,name:'Bedrijf A',ownerEmail:OWNER_A,status:'active'});await provisionCompany(db,{id:B,name:'Bedrijf B',ownerEmail:OWNER_B,status:'active'});return db;}
function blank(label){const value=JSON.parse(DEFAULT_STATE_JSON);value.meta.label=label;return value;}
function normalizedBrowserState(state,companyName='Bedrijf A'){
  const storage={getItem(){return null;},setItem(){},removeItem(){}};
  const location={href:'http://127.0.0.1/app/',origin:'http://127.0.0.1',hostname:'127.0.0.1',protocol:'http:',search:''};
  const window={location,addEventListener(){},CWS:{},CWSCompany:{get:()=>({company:{name:companyName,role:'admin',moduleIds:['projecten']}})}};
  const scope=vm.createContext({window,location,document:{addEventListener(){}},localStorage:storage,sessionStorage:storage,console,URL,URLSearchParams,Date,Map,Set,Math,structuredClone,TextEncoder,TextDecoder,performance,setTimeout(){return 1;},clearTimeout(){}});
  for(const name of ['project_status_model.js','project_lifecycle_model.js'])vm.runInContext(fs.readFileSync('js/core/'+name,'utf8'),scope);
  window.CWS_ProjectStatusModel=scope.CWS_ProjectStatusModel;
  window.CWS_ProjectLifecycleModel=scope.CWS_ProjectLifecycleModel;
  vm.runInContext(fs.readFileSync('js/core/store.js','utf8'),scope);
  const normalized=window.CWS.normalizeState(structuredClone(state));
  window.CWS.recalculateCapacityFromGantt(normalized);
  return JSON.parse(JSON.stringify(normalized));
}
async function upload(db,name,data,opts={}){
  const request=new Request('http://127.0.0.1/api/files?name='+encodeURIComponent(name),{method:'POST',headers:{Origin:'http://127.0.0.1','X-CWS-Local-User-Email':opts.email||OWNER_A,Cookie:`cws_company=${opts.companyId||A}`,'X-CWS-Company':opts.companyId||A,...opts.headers},body:data});
  return filesApi.onRequestPost(makeContext(db,request,opts.env||{}));
}

test('external company identity never gains legacy internal membership',async t=>{
  const db=await fixture(t);
  const list=await jsonBody(await companiesApi.onRequestGet(ctx(db,'/api/companies')));
  assert.deepEqual(list.companies.map(x=>x.id),[A]);
  assert.equal((await db.prepare('SELECT COUNT(*) AS n FROM app_users').first()).n,0);
  const denied=await stateApi.onRequestGet(ctx(db,'/api/state',{companyId:'internal'}));assert.equal(denied.status,403);
});
test('company choice cookie is HttpOnly and validates membership',async t=>{
  const db=await fixture(t);
  const select=await companiesApi.onRequestPost(ctx(db,'/api/companies',{method:'POST',body:{action:'select',companyId:A}}));
  assert.equal(select.status,200);assert.match(select.headers.get('Set-Cookie'),/HttpOnly; SameSite=Lax/);
  const denied=await companiesApi.onRequestPost(ctx(db,'/api/companies',{method:'POST',body:{action:'select',companyId:B}}));assert.equal(denied.status,403);
});
test('stale tab headers and missing non-legacy write context cannot corrupt another company',async t=>{
  const db=await fixture(t);
  await db.prepare("INSERT INTO cws_memberships(company_id,email,display_name,role) VALUES(?,?,?,'admin')").bind(B,OWNER_A,'Alice').run();
  const stale=await stateApi.onRequestPut(ctx(db,'/api/state',{companyId:B,headers:{'X-CWS-Company':A},method:'PUT',body:{state:blank('wrong'),baseVersion:1}}));
  assert.equal(stale.status,409);assert.equal((await jsonBody(stale)).code,'COMPANY_CONTEXT_CHANGED');
  const missing=await stateApi.onRequestPut(ctx(db,'/api/state',{headers:{'X-CWS-Company':''},method:'PUT',body:{state:blank('wrong'),baseVersion:1}}));assert.equal(missing.status,428);
  assert.equal((await readActiveState(scopedDatabase(db,B))).activeVersion,1);
});
test('pinned identity rejects a different verified member of the same selected company before reads or writes',async t=>{
  const db=await fixture(t),other='other-member@example.test';
  await db.prepare("INSERT INTO cws_memberships(company_id,email,display_name,role) VALUES(?,?,?,'admin')").bind(A,other,'Other').run();
  const stale={email:other,headers:{'X-CWS-Identity':OWNER_A}};
  for(const [path,handler]of [['/api/state',stateApi.onRequestGet],['/api/company?action=export',companyApi.onRequestGet],['/api/users',usersApi.onRequestGet],['/api/files',filesApi.onRequestGet],['/api/companies',companiesApi.onRequestGet]]){
    const response=await handler(ctx(db,path,stale));assert.equal(response.status,409,path);assert.equal((await jsonBody(response)).code,'IDENTITY_CONTEXT_CHANGED');
  }
  const write=await stateApi.onRequestPut(ctx(db,'/api/state',{...stale,method:'PUT',body:{state:blank('wrong identity'),baseVersion:1}}));assert.equal(write.status,409);
  assert.equal((await readActiveState(scopedDatabase(db,A))).activeVersion,1);
  assert.equal((await stateApi.onRequestGet(ctx(db,'/api/state',{email:other,headers:{'X-CWS-Identity':other.toUpperCase()}}))).status,200);
  assert.equal((await stateApi.onRequestGet(ctx(db,'/api/state',{email:other}))).status,200,'legacy callers without a pin remain compatible');
});
test('stale identity cannot change the company cookie, provision a company or use platform privileges',async t=>{
  const db=await fixture(t),env={CWS_PLATFORM_ADMIN_EMAILS:OWNER_A,CWS_SIGNUP_ENABLED:'true'},headers={'X-CWS-Identity':'previous-account@example.test'};
  const before=await db.prepare('SELECT COUNT(*) AS n FROM cws_companies').first();
  for(const body of [{action:'select',companyId:A},{action:'create',name:'Unintended company'}]){
    const response=await companiesApi.onRequestPost(ctx(db,'/api/companies',{method:'POST',headers,env,body}));
    assert.equal(response.status,409);assert.equal(response.headers.get('Set-Cookie'),null);assert.equal((await jsonBody(response)).code,'IDENTITY_CONTEXT_CHANGED');
  }
  const list=await platformApi.onRequestGet(ctx(db,'/api/platform',{headers,env}));assert.equal(list.status,409);
  const create=await platformApi.onRequestPost(ctx(db,'/api/platform',{method:'POST',headers,env,body:{name:'Unintended platform company'}}));assert.equal(create.status,409);
  assert.equal((await db.prepare('SELECT COUNT(*) AS n FROM cws_companies').first()).n,before.n);
  const forged=await platformApi.onRequestGet(ctx(db,'/api/platform',{email:OWNER_B,headers:{'X-CWS-Identity':OWNER_A},env}));assert.equal(forged.status,409,'claiming a privileged email never grants authentication');
});
test('state and CAS versions are independent across companies',async t=>{
  const db=await fixture(t);
  const [a,b]=await Promise.all([
    stateApi.onRequestPut(ctx(db,'/api/state',{method:'PUT',body:{state:blank('A secret'),baseVersion:1}})),
    stateApi.onRequestPut(ctx(db,'/api/state',{email:OWNER_B,companyId:B,method:'PUT',body:{state:blank('B secret'),baseVersion:1}}))]);
  assert.equal(a.status,200);assert.equal(b.status,200);
  const res=await stateApi.onRequestGet(ctx(db,'/api/state'));assert.equal(res.headers.get('X-CWS-Company'),A);
  const data=await jsonBody(res);assert.equal(data.tenantId,A);assert.equal(JSON.parse(data.stateJson).meta.label,'A secret');assert.doesNotMatch(data.stateJson,/B secret/);
  assert.equal((await readActiveState(db)).activeVersion,1);
});
test('large chunk manifests and recovery stay within company',async t=>{
  const db=await fixture(t),a=blank('A'),b=blank('B');a.meta.payload='a'.repeat(780000);b.meta.payload='b'.repeat(780000);
  await writeStateCAS(scopedDatabase(db,A),{state:a,baseVersion:1,email:OWNER_A});await writeStateCAS(scopedDatabase(db,B),{state:b,baseVersion:1,email:OWNER_B});
  const ar=await readActiveState(scopedDatabase(db,A));assert.equal(ar.manifest.tenantId,A);assert.equal(ar.state.meta.payload[10000],'a');
  const chunk=await stateApi.onRequestGet(ctx(db,'/api/state?chunkIndex=0&version=2'));assert.equal(chunk.status,200);assert.match(await chunk.text(),/aaaaa/);
  const denied=await stateApi.onRequestGet(ctx(db,'/api/state?chunkIndex=0&version=2',{companyId:B}));assert.equal(denied.status,403);
});
test('all legacy routes reject forged cross-company selection before touching data',async t=>{
  const db=await fixture(t);
  const routes=[
    ['GET','/api/state',stateApi.onRequestGet],['PUT','/api/state',stateApi.onRequestPut],
    ['GET','/api/revisions?projectId=p1',revisionsApi.onRequestGet],['POST','/api/revision-save',revisionSave.onRequestPost],['DELETE','/api/revision-delete?projectId=p1&revisionId=r1',revisionDelete.onRequestDelete],
    ['GET','/api/audit',auditApi.onRequestGet],['POST','/api/audit',auditApi.onRequestPost],['POST','/api/gantt-save',ganttApi.onRequestPost],['POST','/api/state-reset',resetApi.onRequestPost],['POST','/api/d1-cleanup',cleanupApi.onRequestPost],['GET','/api/users',usersApi.onRequestGet],['PUT','/api/users',usersApi.onRequestPut]
  ];
  for(const [method,path,handler]of routes){const response=await handler(ctx(db,path,{companyId:B,method,...(!['GET','DELETE'].includes(method)?{body:{}}:{})}));assert.equal(response.status,403,method+' '+path);}
});
test('identical revision IDs and audits do not leak across companies',async t=>{
  const db=await fixture(t);
  for(const [companyId,email,label]of [[A,OWNER_A,'secret A'],[B,OWNER_B,'secret B']]){
    const response=await revisionSave.onRequestPost(ctx(db,'/api/revision-save',{companyId,email,method:'POST',body:{projectId:'same',revision:{id:'r1',description:label,snapshot:{label}}}}));assert.equal(response.status,200);
  }
  const revisions=await jsonBody(await revisionsApi.onRequestGet(ctx(db,'/api/revisions?projectId=same')));assert.equal(revisions.revisions.length,1);assert.equal(revisions.revisions[0].description,'secret A');
  await revisionDelete.onRequestDelete(ctx(db,'/api/revision-delete?projectId=same&revisionId=r1',{method:'DELETE'}));
  const rb=await jsonBody(await revisionsApi.onRequestGet(ctx(db,'/api/revisions?projectId=same',{companyId:B,email:OWNER_B})));assert.equal(rb.revisions.length,1);
  // The audit module is still internal. Customer API access is gated while
  // persisted audit rows must retain their company boundary.
  const audit=await auditApi.onRequestGet(ctx(db,'/api/audit'));assert.equal(audit.status,403);assert.equal((await jsonBody(audit)).code,'MODULE_NOT_AVAILABLE');
  const storedAudit=(await db.prepare('SELECT * FROM audit_log WHERE tenant_id=?').bind(A).all()).results;assert.ok(storedAudit.length);assert.ok(storedAudit.every(x=>x.actor_email===OWNER_A));
});
test('company-local roles, admin protection and seat limits cannot cross boundaries',async t=>{
  const db=await fixture(t);
  const deny=await usersApi.onRequestPut(ctx(db,'/api/users',{method:'PUT',body:{email:OWNER_A,role:'viewer'}}));assert.equal(deny.status,409);
  await db.prepare('UPDATE cws_companies SET seat_limit=2 WHERE id=?').bind(A).run();
  const add=await usersApi.onRequestPut(ctx(db,'/api/users',{method:'PUT',body:{email:'shared@example.test',role:'viewer'}}));assert.equal(add.status,200);
  const full=await usersApi.onRequestPut(ctx(db,'/api/users',{method:'PUT',body:{email:'extra@example.test',role:'planner'}}));assert.equal(full.status,409);assert.equal((await jsonBody(full)).code,'SEAT_LIMIT_REACHED');
  const read=await stateApi.onRequestGet(ctx(db,'/api/state',{email:'shared@example.test'}));assert.equal(read.status,200);
  const write=await stateApi.onRequestPut(ctx(db,'/api/state',{email:'shared@example.test',method:'PUT',body:{state:blank('no'),baseVersion:1}}));assert.equal(write.status,403);
  assert.equal((await stateApi.onRequestGet(ctx(db,'/api/state',{companyId:B,email:'shared@example.test'}))).status,403);
});
test('pending paused and expired subscriptions deny app access but retain billing/admin metadata',async t=>{
  const db=await fixture(t);
  for(const status of ['pending','paused','archived']){await db.prepare('UPDATE cws_companies SET status=? WHERE id=?').bind(status,A).run();assert.equal((await stateApi.onRequestGet(ctx(db,'/api/state'))).status,403);assert.equal((await companyApi.onRequestGet(ctx(db,'/api/company'))).status,200);}
  await db.prepare("UPDATE cws_companies SET status='active',billing_access_until='2000-01-01T00:00:00Z' WHERE id=?").bind(A).run();
  const expired=await stateApi.onRequestGet(ctx(db,'/api/state'));assert.equal((await jsonBody(expired)).code,'SUBSCRIPTION_EXPIRED');
  assert.equal((await requireCompanyContext(ctx(db,'/api/billing'),{admin:true,allowInactive:true})).tenantId,A);
});
test('platform management requires explicit platform identity not a company admin',async t=>{
  const db=await fixture(t);
  const forbidden=await platformApi.onRequestGet(ctx(db,'/api/platform'));assert.equal(forbidden.status,403);
  const allowed=await platformApi.onRequestGet(ctx(db,'/api/platform',{env:{CWS_PLATFORM_ADMIN_EMAILS:OWNER_A}}));assert.equal(allowed.status,200);assert.equal((await jsonBody(allowed)).companies.length,3);
  const list=await companiesApi.onRequestGet(ctx(db,'/api/companies'));assert.equal((await jsonBody(list)).isPlatformAdmin,false);
});
test('legacy bootstrap administration does not grant platform authority',async t=>{
  const db=await fixture(t);
  for(const env of [
    {CWS_BOOTSTRAP_ADMIN_EMAIL:OWNER_A},
    {CWS_BOOTSTRAP_ADMIN_EMAIL:'',CWS_BOOTSTRAP_ADMIN_EMAILS:OWNER_A},
    {CWS_BOOTSTRAP_ADMIN_EMAIL:OWNER_A,CWS_PLATFORM_ADMIN_EMAILS:''}
  ]){
    const denied=await platformApi.onRequestGet(ctx(db,'/api/platform',{env}));
    assert.equal(denied.status,403);
    assert.equal((await jsonBody(denied)).code,'PLATFORM_ADMIN_REQUIRED');
    const companyList=await jsonBody(await companiesApi.onRequestGet(ctx(db,'/api/companies',{env})));
    assert.equal(companyList.isPlatformAdmin,false);
  }
  const explicit=await platformApi.onRequestGet(ctx(db,'/api/platform',{env:{CWS_PLATFORM_ADMIN_EMAILS:`other@example.test; ${OWNER_A.toUpperCase()}`}}));
  assert.equal(explicit.status,200);
});
test('signup creates only own pending company and requires enabled signup',async t=>{
  const db=await fixture(t);
  const req={email:'new@example.test',companyId:null,method:'POST',body:{action:'create',name:'Nieuw bedrijf',ownerEmail:OWNER_A,status:'active'}};
  assert.equal((await companiesApi.onRequestPost(ctx(db,'/api/companies',req))).status,403);
  const response=await companiesApi.onRequestPost(ctx(db,'/api/companies',{...req,env:{CWS_SIGNUP_ENABLED:'true'}}));assert.equal(response.status,201);const payload=await jsonBody(response);assert.equal(payload.company.status,'pending');
  const owner=await db.prepare('SELECT email FROM cws_memberships WHERE company_id=?').bind(payload.company.id).first();assert.equal(owner.email,'new@example.test');
});
test('company export contains only selected company state and users',async t=>{
  const db=await fixture(t);
  await writeStateCAS(scopedDatabase(db,A),{state:blank('A only'),baseVersion:1,email:OWNER_A});await writeStateCAS(scopedDatabase(db,B),{state:blank('B only'),baseVersion:1,email:OWNER_B});
  const response=await companyApi.onRequestGet(ctx(db,'/api/company?action=export'));assert.equal(response.status,200);assert.match(response.headers.get('Content-Disposition'),/attachment/);
  const text=await response.text();assert.match(text,/A only/);assert.doesNotMatch(text,/B only|bob@example/);
});
test('company export URL pins the intended company even when opened without custom headers in a new tab',async t=>{
  const db=await fixture(t);
  await db.prepare("INSERT INTO cws_memberships(company_id,email,display_name,role) VALUES(?,?,?,'admin')").bind(B,OWNER_A,'Alice').run();
  const url='/api/company?action=export&companyId='+A;
  const stale=await companyApi.onRequestGet(ctx(db,url,{companyId:B,headers:{'X-CWS-Company':''}}));
  assert.equal(stale.status,409);assert.equal((await jsonBody(stale)).code,'COMPANY_CONTEXT_CHANGED');
  const correct=await companyApi.onRequestGet(ctx(db,url,{headers:{'X-CWS-Company':''}}));
  assert.equal(correct.status,200);assert.equal((await jsonBody(correct)).company.id,A);
});
test('invitations store only hash, bind verified email and consume once',async t=>{
  const db=await fixture(t),inviteEmail='invite@example.test';
  const response=await invitationsApi.onRequestPost(ctx(db,'/api/invitations',{method:'POST',body:{action:'create',email:inviteEmail,displayName:'Invited',role:'planner'}}));assert.equal(response.status,201);
  const issued=await jsonBody(response);assert.equal(issued.emailSent,false);assert.equal(issued.deliveryStatus,'not_configured');const token=new URL(issued.inviteUrl).searchParams.get('token');
  const stored=await db.prepare('SELECT * FROM cws_invitations WHERE id=?').bind(issued.invitation.id).first();assert.notEqual(stored.token_hash,token);
  const wrong=await invitationsApi.onRequestPost(ctx(db,'/api/invitations',{email:'wrong@example.test',companyId:null,method:'POST',body:{action:'accept',token}}));assert.equal(wrong.status,404);
  const accepted=await invitationsApi.onRequestPost(ctx(db,'/api/invitations',{email:inviteEmail,companyId:null,method:'POST',body:{action:'accept',token}}));assert.equal(accepted.status,200);assert.match(accepted.headers.get('Set-Cookie'),new RegExp(A));
  const twice=await invitationsApi.onRequestPost(ctx(db,'/api/invitations',{email:inviteEmail,companyId:null,method:'POST',body:{action:'accept',token}}));assert.equal(twice.status,410);
  assert.equal((await stateApi.onRequestGet(ctx(db,'/api/state',{email:inviteEmail}))).status,200);
});
test('revoked expired and resent invitation tokens cannot be accepted',async t=>{
  const db=await fixture(t),email='invite2@example.test';
  const create=()=>invitationsApi.onRequestPost(ctx(db,'/api/invitations',{method:'POST',body:{email,role:'viewer'}}));
  const first=await jsonBody(await create()),token=new URL(first.inviteUrl).searchParams.get('token');
  const resent=await jsonBody(await invitationsApi.onRequestPost(ctx(db,'/api/invitations',{method:'POST',body:{action:'resend',id:first.invitation.id}})));
  assert.equal((await invitationsApi.onRequestPost(ctx(db,'/api/invitations',{email,companyId:null,method:'POST',body:{action:'accept',token}}))).status,410);
  await db.prepare("UPDATE cws_invitations SET expires_at='2000-01-01T00:00:00Z' WHERE id=?").bind(resent.invitation.id).run();
  assert.equal((await invitationsApi.onRequestPost(ctx(db,'/api/invitations',{email,companyId:null,method:'POST',body:{action:'accept',token:new URL(resent.inviteUrl).searchParams.get('token')}}))).status,410);
});
test('mail delivery is reported sent only after provider accepts',async t=>{
  const db=await fixture(t),original=globalThis.fetch;t.after(()=>{globalThis.fetch=original;});
  const opts={method:'POST',body:{email:'mail@example.test',role:'viewer'},env:{RESEND_API_KEY:'test-placeholder',CWS_MAIL_FROM:'CWS <noreply@example.test>'}};
  globalThis.fetch=async()=>new Response(JSON.stringify({message:'rejected'}),{status:422});
  const rejected=await jsonBody(await invitationsApi.onRequestPost(ctx(db,'/api/invitations',opts)));assert.equal(rejected.emailSent,false);assert.equal(rejected.deliveryStatus,'failed');
  globalThis.fetch=async(url,init)=>{assert.equal(url,'https://api.resend.com/emails');assert.match(init.headers['Idempotency-Key'],/^cws-invitation-/);return new Response(JSON.stringify({id:'accepted-message'}),{status:200});};
  const sent=await jsonBody(await invitationsApi.onRequestPost(ctx(db,'/api/invitations',opts)));assert.equal(sent.emailSent,true);assert.equal(sent.deliveryStatus,'sent');
});
test('private D1 files roundtrip with integrity and reject cross-company read/delete',async t=>{
  const db=await fixture(t),bytes=new TextEncoder().encode('%PDF-1.7\nCompany A private content');
  const response=await upload(db,'document.pdf',bytes);assert.equal(response.status,201);const file=(await jsonBody(response)).file;
  const downloaded=await filesApi.onRequestGet(ctx(db,'/api/files?id='+file.id));assert.equal(downloaded.status,200);assert.deepEqual(new Uint8Array(await downloaded.arrayBuffer()),bytes);assert.match(downloaded.headers.get('Content-Disposition'),/attachment/);
  const other=await filesApi.onRequestGet(ctx(db,'/api/files?id='+file.id,{companyId:B,email:OWNER_B}));assert.equal(other.status,404);
  const deletion=await filesApi.onRequestDelete(ctx(db,'/api/files?id='+file.id,{companyId:B,email:OWNER_B,method:'DELETE'}));assert.equal(deletion.status,404);
  const listed=await jsonBody(await filesApi.onRequestGet(ctx(db,'/api/files',{companyId:B,email:OWNER_B})));assert.equal(listed.files.length,0);
  const ownDelete=await filesApi.onRequestDelete(ctx(db,'/api/files?id='+file.id,{method:'DELETE'}));assert.equal(ownDelete.status,200);assert.equal((await db.prepare('SELECT COUNT(*) AS n FROM cws_file_chunks').first()).n,0);
});
test('D1 upload rollback, quota, signatures and limits prevent partial or dangerous files',async t=>{
  const db=await fixture(t);
  assert.equal((await upload(db,'payload.html','<script>alert(1)</script>')).status,415);
  assert.equal((await upload(db,'fake.png','not a PNG')).status,415);
  assert.equal((await upload(db,'large.txt','x',{headers:{'Content-Length':String(6*1024*1024)}})).status,413);
  db.failBatchAt=1;const failure=await upload(db,'hello.txt','hello');assert.equal(failure.status,500);db.failBatchAt=null;
  assert.equal((await db.prepare('SELECT COUNT(*) AS n FROM cws_files').first()).n,0);assert.equal((await db.prepare('SELECT COUNT(*) AS n FROM cws_file_chunks').first()).n,0);
  await db.prepare('UPDATE cws_companies SET file_quota_bytes=4 WHERE id=?').bind(A).run();assert.equal((await upload(db,'hello.txt','hello')).status,409);
});
test('company logos enforce their own size limit and retain file ownership and stale-tab guards',async t=>{
  const db=await fixture(t);
  const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=','base64');
  const own=(await jsonBody(await upload(db,'logo-a.png',png))).file;
  const foreign=(await jsonBody(await upload(db,'logo-b.png',png,{companyId:B,email:OWNER_B}))).file;
  const changeLogo=id=>companyApi.onRequestPatch(ctx(db,'/api/company',{method:'PATCH',body:{settings:{logoFileId:id}}}));
  const wrong=await changeLogo(foreign.id);
  assert.equal(wrong.status,400);
  assert.equal((await jsonBody(wrong)).code,'LOGO_INVALID');
  assert.equal((await changeLogo(own.id)).status,200);
  const protectedFile=await filesApi.onRequestDelete(ctx(db,'/api/files?id='+own.id,{method:'DELETE'}));
  assert.equal(protectedFile.status,409);
  assert.equal((await jsonBody(protectedFile)).code,'FILE_IN_USE');
  const other='other-member@example.test';
  await db.prepare("INSERT INTO cws_memberships(company_id,email,display_name,role) VALUES(?,?,?,'admin')").bind(A,other,'Other').run();
  for(const path of ['/api/files?id='+own.id,'/api/files?id='+own.id+'&preview=1']){
    const stale=await filesApi.onRequestGet(ctx(db,path,{email:other,headers:{'X-CWS-Identity':OWNER_A}}));
    assert.equal(stale.status,409);
    assert.equal((await jsonBody(stale)).code,'IDENTITY_CONTEXT_CHANGED');
    const preview=await filesApi.onRequestGet(ctx(db,path));
    assert.equal(preview.status,200);
    assert.deepEqual(new Uint8Array(await preview.arrayBuffer()),new Uint8Array(png));
  }
  const large=new Uint8Array(2*1024*1024+1);large.set(png);
  const storedLarge=await upload(db,'large-logo.png',large);
  assert.equal(storedLarge.status,201,'general company files keep their larger upload allowance');
  const excessive=await changeLogo((await jsonBody(storedLarge)).file.id);
  assert.equal(excessive.status,400);
  assert.equal((await jsonBody(excessive)).code,'LOGO_TOO_LARGE');
  const current=await jsonBody(await companyApi.onRequestGet(ctx(db,'/api/company')));
  assert.equal(current.company.settings.logoFileId,own.id,'a rejected replacement keeps the current logo');
  assert.equal((await changeLogo('')).status,200);
  assert.equal((await filesApi.onRequestDelete(ctx(db,'/api/files?id='+own.id,{method:'DELETE'}))).status,200);
});
test('D1 chunk tampering is refused and R2 requests use private company keys',async t=>{
  const db=await fixture(t),response=await upload(db,'hello.txt','hello world'),file=(await jsonBody(response)).file;
  await db.prepare('UPDATE cws_file_chunks SET chunk_base64=? WHERE file_id=?').bind(btoa('changed'),file.id).run();assert.equal((await filesApi.onRequestGet(ctx(db,'/api/files?id='+file.id))).status,500);
  const objects=new Map(),storage={async put(key,bytes){objects.set(key,new Uint8Array(bytes));},async get(key){const bytes=objects.get(key);return bytes?{body:new Blob([bytes]).stream()}:null;},async delete(key){objects.delete(key);}};
  const uploaded=await upload(db,'secure.txt','secret',{env:{FILES:storage}});assert.equal(uploaded.status,201);const r2file=(await jsonBody(uploaded)).file;assert.ok([...objects.keys()][0].startsWith('companies/'+A+'/'));
  const read=await filesApi.onRequestGet(ctx(db,'/api/files?id='+r2file.id,{env:{FILES:storage}}));assert.equal(await read.text(),'secret');
  const other=await filesApi.onRequestGet(ctx(db,'/api/files?id='+r2file.id,{companyId:B,email:OWNER_B,env:{FILES:storage}}));assert.equal(other.status,404);
});

test('restricted packages enforce real module writes and dedicated API access',async t=>{
  const db=await fixture(t);
  await db.prepare('UPDATE cws_companies SET module_ids_json=? WHERE id=?').bind(JSON.stringify(['projecten']),A).run();
  const current=(await readActiveState(scopedDatabase(db,A))).state;
  const permitted=structuredClone(current);permitted.projects.order.push('p1');permitted.projects.byId.p1={id:'p1',name:'Allowed'};
  const yes=await stateApi.onRequestPut(ctx(db,'/api/state',{method:'PUT',body:{state:permitted,baseVersion:1}}));assert.equal(yes.status,200);
  const updated=(await readActiveState(scopedDatabase(db,A))).state;updated.transport.trips.push({id:'not-entitled'});
  const no=await stateApi.onRequestPut(ctx(db,'/api/state',{method:'PUT',body:{state:updated,baseVersion:2}}));assert.equal(no.status,403);assert.equal((await jsonBody(no)).code,'MODULE_WRITE_FORBIDDEN');
  const gantt=await ganttApi.onRequestPost(ctx(db,'/api/gantt-save',{method:'POST',body:{}}));assert.equal(gantt.status,403);assert.equal((await jsonBody(gantt)).code,'MODULE_NOT_AVAILABLE');
  assert.equal((await auditApi.onRequestGet(ctx(db,'/api/audit'))).status,403);
  assert.equal((await usersApi.onRequestGet(ctx(db,'/api/users'))).status,200,'account administration stays available');
});

test('a project-only package saves real browser normalization while preserving protected D1 configuration',async t=>{
  const db=await fixture(t);
  await db.prepare('UPDATE cws_companies SET module_ids_json=? WHERE id=?').bind(JSON.stringify(['projecten']),A).run();
  const initial=(await readActiveState(scopedDatabase(db,A))).state;
  const raw=structuredClone(initial);raw.projects.order.push('P-NORMALIZED');raw.projects.byId['P-NORMALIZED']={id:'P-NORMALIZED',nr:'P-NORMALIZED',name:'Echt browserproject',status:'In te plannen',deptHours:{},needHours:0};
  const normalized=normalizedBrowserState(raw);
  assert.ok(normalized.roles.afdelingsplanner,'real browser fills the additional role defaults');
  assert.equal(normalized.settings.datasets.locale.timezone,'Europe/Amsterdam');
  assert.equal(normalized.gantt.autoRecalculated,true,'real project save recalculates derived Gantt data');
  const saved=await stateApi.onRequestPut(ctx(db,'/api/state',{method:'PUT',body:{state:normalized,baseVersion:1}}));
  assert.equal(saved.status,200,await saved.clone().text());
  const persisted=(await readActiveState(scopedDatabase(db,A))).state;
  assert.equal(persisted.projects.byId['P-NORMALIZED'].name,'Echt browserproject');
  for(const key of ['roles','settings','gantt','transport','projectOverview'])assert.deepEqual(persisted[key],initial[key],`protected ${key} is retained from D1`);
  for(const key of ['company','templates','print','capacity'])assert.equal(persisted[key],undefined,`default-only ${key} is not granted a configuration write`);
  const second=normalizedBrowserState(persisted);second.projects.byId['P-NORMALIZED'].name='Tweede wijziging';
  assert.equal((await stateApi.onRequestPut(ctx(db,'/api/state',{method:'PUT',body:{state:second,baseVersion:2}}))).status,200);
  const after=(await readActiveState(scopedDatabase(db,A))).state;
  for(const change of [
    value=>{value.settings.datasets.locale.timezone='UTC';},
    value=>{value.settings.tables.departments.push({id:'secret-dept',name:'Verboden afdeling'});},
    value=>{value.roles.viewer.permissions=['*'];},
    value=>{value.templates.taskSets[0].name='Verboden sjabloon';},
    value=>{value.ganttV2.byProject['P-NORMALIZED']={rows:[{id:'forbidden-phase',name:'Verboden fase',type:'summary'}],sched:{}};},
    value=>{value.transport.trips.push({id:'forbidden-trip'});}
  ]){
    const attempt=normalizedBrowserState(after);change(attempt);
    const response=await stateApi.onRequestPut(ctx(db,'/api/state',{method:'PUT',body:{state:attempt,baseVersion:3}}));
    assert.equal(response.status,403,await response.clone().text());assert.equal((await jsonBody(response)).code,'MODULE_WRITE_FORBIDDEN');
  }
  assert.equal((await readActiveState(scopedDatabase(db,A))).activeVersion,3);
});

test('starter demos survive real project-only browser normalization without granting protected writes',async t=>{
  for(const locale of ['nl','en','de']){
    const db=createMigratedDb();t.after(()=>db.close());
    await provisionCompany(db,{id:A,name:'Bedrijf A',ownerEmail:OWNER_A,status:'active',starterDemo:true,starterLanguage:locale});
    await db.prepare('UPDATE cws_companies SET module_ids_json=? WHERE id=?').bind(JSON.stringify(['projecten']),A).run();
    const initial=(await readActiveState(scopedDatabase(db,A))).state;
    const raw=structuredClone(initial);raw.projects.order.push('P-STARTER-SAVE');raw.projects.byId['P-STARTER-SAVE']={id:'P-STARTER-SAVE',nr:'P-STARTER-SAVE',name:'Eigen project naast de basisdemo',status:'In te plannen',deptHours:{},needHours:0};
    const normalized=normalizedBrowserState(raw);
    assert.deepEqual(normalized.departments,initial.departments,locale+': starter departments are already canonical');
    assert.deepEqual(normalized.resources,initial.resources,locale+': resource normalization does not change the seed');
    const saved=await stateApi.onRequestPut(ctx(db,'/api/state',{method:'PUT',body:{state:normalized,baseVersion:1}}));
    assert.equal(saved.status,200,locale+': '+await saved.clone().text());
    const persisted=(await readActiveState(scopedDatabase(db,A))).state;
    assert.equal(persisted.projects.byId['P-STARTER-SAVE'].name,'Eigen project naast de basisdemo');
    assert.equal(persisted.projects.byId['CWS-DEMO-P1'].name,initial.projects.byId['CWS-DEMO-P1'].name);
    for(const key of ['departments','resources','settings','ganttV2','roles','gantt','transport'])assert.deepEqual(persisted[key],initial[key],locale+': protected '+key+' is retained from D1');
    const edits=[
      ['departments',value=>{value.departments.byId['CWS-DEMO-D1'].code='FORBIDDEN';}],
      ['settings',value=>{value.settings.tables.employees[0].name='Verboden medewerkerwijziging';}],
      ['resources',value=>{value.resources.byId['CWS-DEMO-M1'].quantity=99;}],
      ['ganttV2',value=>{value.ganttV2.byProject['CWS-DEMO-P1'].rows[0].name='Verboden fasewijziging';}]
    ];
    for(const [section,change]of edits){
      const attempt=normalizedBrowserState(persisted);change(attempt);
      const response=await stateApi.onRequestPut(ctx(db,'/api/state',{method:'PUT',body:{state:attempt,baseVersion:2}}));
      assert.equal(response.status,403,locale+': '+section);const rejected=await jsonBody(response);
      assert.equal(rejected.code,'MODULE_WRITE_FORBIDDEN');assert.equal(rejected.details.section,section);
    }
    assert.equal((await readActiveState(scopedDatabase(db,A))).activeVersion,2);
  }
});

test('a stale restricted-package project edit receives a recoverable conflict before module authorization',async t=>{
  const db=await fixture(t),scoped=scopedDatabase(db,A);
  await db.prepare('UPDATE cws_companies SET module_ids_json=? WHERE id=?').bind(JSON.stringify(['projecten']),A).run();
  const initial=(await readActiveState(scoped)).state;
  const editor=normalizedBrowserState(initial);
  editor.projects.order.push('P-CONCURRENT');
  editor.projects.byId['P-CONCURRENT']={id:'P-CONCURRENT',nr:'P-CONCURRENT',name:'Bewaar mijn werk',status:'In te plannen',deptHours:{},needHours:0};
  const concurrent=structuredClone(initial);
  concurrent.settings.datasets.locale={timezone:'UTC',weekStart:1,dateFormat:'DD-MM-YYYY'};
  await writeStateCAS(scoped,{state:concurrent,baseVersion:1,email:OWNER_A});
  const stale=await stateApi.onRequestPut(ctx(db,'/api/state',{method:'PUT',body:{state:editor,baseVersion:1}}));
  assert.equal(stale.status,409,await stale.clone().text());
  const conflict=await jsonBody(stale);
  assert.equal(conflict.code,'STATE_VERSION_CONFLICT');
  assert.equal(conflict.currentVersion,2);
  const stored=(await readActiveState(scoped)).state;
  assert.equal(stored.projects.byId['P-CONCURRENT'],undefined);
  assert.equal(stored.settings.datasets.locale.timezone,'UTC');
  const merged=normalizedBrowserState(stored);
  merged.projects=editor.projects;
  const retry=await stateApi.onRequestPut(ctx(db,'/api/state',{method:'PUT',body:{state:merged,baseVersion:2}}));
  assert.equal(retry.status,200,await retry.clone().text());
  const after=(await readActiveState(scoped)).state;
  assert.equal(after.projects.byId['P-CONCURRENT'].name,'Bewaar mijn werk');
  assert.equal(after.settings.datasets.locale.timezone,'UTC');
  const attemptedOverride=normalizedBrowserState(after);
  attemptedOverride.settings.datasets.locale.timezone='Europe/Amsterdam';
  const denied=await stateApi.onRequestPut(ctx(db,'/api/state',{method:'PUT',body:{state:attemptedOverride,baseVersion:3}}));
  assert.equal(denied.status,403);
  assert.equal((await jsonBody(denied)).code,'MODULE_WRITE_FORBIDDEN');
});


test('additive company migration preserves existing chunked planning and legacy users exactly',async t=>{
  const db=new D1Sqlite();t.after(()=>db.close());
  for(const name of fs.readdirSync('migrations').filter(x=>/^000[1-4]_/.test(x)).sort())db.sqlite.exec(fs.readFileSync('migrations/'+name,'utf8'));
  db.sqlite.exec("INSERT INTO app_users(email,display_name,role,active) VALUES('legacy-owner@example.test','Eigenaar','admin',1),('legacy-planner@example.test','Planner','planner',1)");
  const state=blank('historical source');state.settings.datasets.historical='original'.repeat(120000);
  await writeStateCAS(db,{state,baseVersion:1,email:'legacy-owner@example.test'});
  const tables=['app_state','app_state_chunks','app_state_commits','app_users','app_revisions','audit_log'];
  const snapshot=()=>Object.fromEntries(tables.map(name=>[name,JSON.stringify(db.sqlite.prepare('SELECT * FROM '+name).all())]));
  const before=snapshot();
  for(const name of fs.readdirSync('migrations').filter(x=>/^\d+.*\.sql$/.test(x)&&Number(x.slice(0,4))>=5).sort())db.sqlite.exec(fs.readFileSync('migrations/'+name,'utf8'));
  assert.deepEqual(snapshot(),before);
  const response=await stateApi.onRequestGet(ctx(db,'/api/state',{companyId:'internal',email:'legacy-planner@example.test'}));assert.equal(response.status,200);
  const payload=await jsonBody(response);assert.equal(payload.tenantId,'internal');assert.equal(payload.version,2);assert.equal(JSON.parse(payload.stateJson).settings.datasets.historical.length,960000);
  assert.equal((await db.prepare("SELECT COUNT(*) AS n FROM cws_memberships WHERE company_id='internal'").first()).n,2);
});

test('revision numbers, original recipients and snapshots survive concurrent writes and retries', async t=>{
  const db=await fixture(t);
  const revision={id:'round-one',snapshot:{rows:[{id:'one'}]},originalRecipients:['Person@example.test'],presentation:{zoom:'week'}};
  const save=r=>revisionSave.onRequestPost(ctx(db,'/api/revision-save',{method:'POST',body:{projectId:'same',revision:r}}));
  const results=await Promise.all([save(revision),save(revision),save({...revision,id:'round-two'})]);
  const records=await Promise.all(results.map(jsonBody));
  assert.deepEqual(records.map(x=>x.sequence).sort(),[1,1,2]);
  assert.equal(records.filter(x=>x.replayed).length,1);
  assert.equal((await save({...revision,snapshot:{rows:[]}})).status,409);
  assert.equal((await save({...revision,originalRecipients:[]})).status,409);
  assert.equal((await revisionDelete.onRequestDelete(ctx(db,'/api/revision-delete?projectId=same&revisionId=round-one',{method:'DELETE'}))).status,409);
  const saved=await jsonBody(await revisionsApi.onRequestGet(ctx(db,'/api/revisions?projectId=same')));
  assert.deepEqual(saved.revisions[1].originalRecipients,['person@example.test']);
  assert.deepEqual(saved.revisions[1].presentation,{zoom:'week'});
  assert.deepEqual(saved.revisions[1].snapshot.rows,[{id:'one'}]);
  assert.throws(()=>db.sqlite.exec("UPDATE app_revisions SET note='changed'"),/REVISION_IMMUTABLE/);
  assert.equal(db.sqlite.prepare("SELECT count(*) n FROM audit_log WHERE action='revision_saved'").get().n,2);
});

test('company board links accept canonical day assignment IDs and keep strict board keys and tenant isolation',async t=>{
  const db=await fixture(t),boards=await import('../../../functions/api/planboards.js');
  const {dayPlanningB0}=await import('../helpers/dayplanning-fixture.mjs');
  const {assertDayPlanningShape}=await import('../../../functions/api/_validation.js');
  const state=dayPlanningB0(),other=dayPlanningB0();
  const ids=['dp_gantt_2026-12-07_Werkplaats Oost_P1_T1','dp_gantt_2026-12-07_Dépot_P1_T1','x'.repeat(500)];
  ids.forEach((id,index)=>{
    state.planningAssignments[index].id=id;
    assertDayPlanningShape(state.planningAssignments[index]);
  });
  const foreign='dp_gantt_2026-12-07_Bedrijf B_P1_T1';
  other.planningAssignments[0].id=foreign;
  await writeStateCAS(scopedDatabase(db,A),{state,baseVersion:1,email:OWNER_A});
  await writeStateCAS(scopedDatabase(db,B),{state:other,baseVersion:1,email:OWNER_B});
  const create=(links,boardId='assembly')=>boards.onRequestPost(ctx(db,'/api/planboards',{method:'POST',
    body:{action:'create',boardId,version:0,requestId:crypto.randomUUID(),name:'Dagplanning',
      document:{view:'list',columns:[{id:'slot',name:'Ploeg'}],
        rows:links.map((assignmentId,i)=>({id:'r'+i,cells:{slot:'Montage'},assignmentId}))}}}));
  for(const id of ['','constructor','prototype','__proto__','x'.repeat(501),123]){
    assert.equal((await create([id])).status,400);
  }
  assert.equal((await create(ids,'Bord met spaties')).status,400);
  assert.equal((await create([foreign])).status,409);
  const saved=await create(ids);
  assert.equal(saved.status,200,JSON.stringify(await saved.clone().json()));
  const loaded=await jsonBody(await boards.onRequestGet(ctx(db,'/api/planboards?id=assembly')));
  assert.deepEqual(loaded.board.document.rows.map(row=>row.assignmentId),ids);
  assert.equal(loaded.board.version,1);
});

test('planboard versions, undo, redo, locks and free text preserve canonical planning',async t=>{
  const db=await fixture(t),boards=await import('../../../functions/api/planboards.js');
  const doc={view:'vertical-week',columns:[{id:'slot',name:''}],rows:[{id:'row',cells:{slot:'Bus 7, acht uur'}}]};
  const write=(action,version,fields={})=>boards.onRequestPost(ctx(db,'/api/planboards',{method:'POST',
    body:{action,version,boardId:'assembly',requestId:crypto.randomUUID(),...fields}}));
  const read=(query='',options={})=>boards.onRequestGet(ctx(db,'/api/planboards?id=assembly'+query,options));
  const first=await write('create',0,{name:'Montage',document:doc});assert.equal(first.status,200,JSON.stringify(await first.clone().json()));
  assert.equal((await read('',{companyId:B,email:OWNER_B})).status,404);
  const updated={...doc,view:'calendar'};
  const race=await Promise.all([write('save',1,{name:'Montage',document:updated}),write('save',1,{name:'Montage',document:updated})]);
  assert.deepEqual(race.map(r=>r.status).sort(),[200,409]);
  assert.equal((await jsonBody(await write('undo',2))).board.document.view,'vertical-week');
  assert.equal((await jsonBody(await write('redo',3))).board.document.view,'calendar');
  assert.equal((await jsonBody(await write('lock',4))).board.locked,true);
  assert.equal((await write('save',5,{name:'Montage',document:doc})).status,423);
  assert.equal((await jsonBody(await write('unlock',5))).board.locked,false);
  const invalid=await write('save',6,{name:'Montage',document:{...doc,rows:[{...doc.rows[0],assignmentId:'missing'}]}});
  assert.equal(invalid.status,409);
  assert.equal((await jsonBody(await read('&history=1'))).history.length,6);
  assert.deepEqual((await jsonBody(await read('&version=1'))).board.document,doc);
  assert.deepEqual(JSON.parse(db.sqlite.prepare("SELECT state_json FROM app_state WHERE tenant_id=?").get(A).state_json).planningAssignments||[],[]);
});

test('only platform operators can link native product tenants; every change preserves the previous mapping',async t=>{
  const {onRequestGet,onRequestPost}=await import('../../../functions/api/platform-customers.js');
  const db=await fixture(t),env={CWS_PLATFORM_ADMIN_EMAILS:OWNER_A};
  const base={id:'steel',version:0,name:'Steel',products:{planning:A,material:'m1',weld:null},reason:'Accountcontrole'};
  const write=(body,email=OWNER_A)=>onRequestPost(ctx(db,'/api/platform-customers',{env,email,method:'POST',body}));
  const read=(query='',email=OWNER_A)=>onRequestGet(ctx(db,'/api/platform-customers'+query,{env,email}));
  assert.equal((await write(base,OWNER_B)).status,403);
  assert.equal((await write({...base,products:{...base.products,planning:'unknown'}})).status,409);
  assert.equal((await write(base)).status,201);
  const updated={...base,version:1,products:{...base.products,weld:'w1'}};
  assert.equal((await write(updated)).status,200);
  assert.equal((await write(updated)).status,409);
  assert.equal((await write({...base,id:'second',products:{...base.products,planning:B}})).status,409);
  assert.equal((await read('?id=steel',OWNER_B)).status,403);
  const detail=await (await read('?id=steel')).json();
  assert.deepEqual(detail.history.map(h=>h.products.weld),['w1',null]);
  assert.equal(detail.history[0].updatedBy,OWNER_A);
  assert.equal((await (await read('?q=Steel')).json()).customers.length,1);
  assert.equal((await (await read('?q=missing')).json()).customers.length,0);
  assert.throws(()=>db.sqlite.exec("DELETE FROM cws_platform_customer_history"),/IMMUTABLE/);
});

test('a project guest sees only explicitly shared boards in the selected company until access expires or is revoked',async t=>{
  const db=await fixture(t),boards=await import('../../../functions/api/planboards.js');
  const guest='guest@example.test',other='other@example.test';
  const get=(query='',options={})=>boards.onRequestGet(ctx(db,'/api/planboards'+query,options));
  const post=(body,options={})=>boards.onRequestPost(ctx(db,'/api/planboards',{...options,method:'POST',body}));
  const asGuest={email:guest},inB={email:OWNER_B,companyId:B};
  async function addGuest(company,email) {
    await db.prepare("INSERT INTO cws_memberships(company_id,email,display_name,role,access_scope) VALUES(?,?,'Test','viewer','projects')").bind(company,email).run();
    await db.prepare("INSERT INTO cws_project_members(company_id,email,project_id,role,created_by,updated_by) VALUES(?,?,'project-one','viewer',?,?)").bind(company,email,OWNER_A,OWNER_A).run();
  }
  async function create(boardId,name,options) {
    const body={action:'create',boardId,version:0,name,requestId:crypto.randomUUID(),document:{view:'list',columns:[],rows:[]}};
    assert.equal((await post(body,options)).status,200);
  }
  await addGuest(A,guest);await addGuest(A,other);await addGuest(B,guest);
  await create('open','Company A');await create('hidden','Private');await create('open','Company B',inB);
  const grant={action:'grant-view',boardId:'open',email:guest},revoke={...grant,action:'revoke-view'};
  assert.deepEqual((await jsonBody(await get('',asGuest))).boards,[]);
  assert.equal((await post({...grant,email:OWNER_A})).status,409);
  assert.equal((await post({...grant,boardId:'missing'})).status,409);
  assert.equal((await post(grant,asGuest)).status,403);
  assert.equal((await post(grant)).status,200);
  assert.equal((await post(grant)).status,200);
  const members=await jsonBody(await get('?id=open&members=1'));
  assert.deepEqual(members.members,[{email:guest}]);assert.deepEqual(members.eligible,[{email:guest},{email:other}]);
  assert.deepEqual((await jsonBody(await get('',asGuest))).boards.map(b=>b.boardId),['open']);
  assert.deepEqual((await jsonBody(await get('',{email:other}))).boards,[]);
  assert.deepEqual((await jsonBody(await get('',{...asGuest,companyId:B}))).boards,[]);
  const board=(await jsonBody(await get('?id=open',asGuest))).board;
  assert.equal(board.name,'Company A');assert.deepEqual(board.document.rows,[]);assert.equal(board.updatedBy,undefined);
  const modules=db.sqlite.prepare('UPDATE cws_companies SET module_ids_json=? WHERE id=?');
  modules.run('["planbord"]',A);
  assert.equal((await jsonBody(await get('?id=open',asGuest))).board.name,'Company A');
  assert.equal((await get('?id=hidden',asGuest)).status,404);
  modules.run('["*"]',A);
  assert.equal((await get('?id=hidden',asGuest)).status,404);
  assert.equal((await get('?id=open&history=1',asGuest)).status,403);
  assert.equal((await get('?id=open&version=1',asGuest)).status,403);
  assert.equal((await get('?id=open&members=1',asGuest)).status,403);
  assert.equal((await post({action:'lock',boardId:'open',version:1,requestId:crypto.randomUUID()},asGuest)).status,403);
  assert.equal((await post(revoke)).status,200);
  assert.equal((await get('?id=open',asGuest)).status,404);
  assert.equal((await post(grant)).status,200);
  await db.prepare("UPDATE cws_project_members SET expires_at='2001-01-01' WHERE company_id=? AND email=?").bind(A,guest).run();
  assert.equal((await get('?id=open',asGuest)).status,403);
  assert.equal((await post(grant)).status,409);
  await db.prepare("INSERT INTO cws_project_members(company_id,email,project_id,role,created_by,updated_by) VALUES(?,?,'later-project','viewer',?,?)").bind(A,guest,OWNER_A,OWNER_A).run();
  assert.equal((await get('?id=open',asGuest)).status,404,'a later invitation cannot restore the board');
  assert.equal((await post(grant)).status,200);
  await db.prepare("UPDATE cws_project_members SET active=0 WHERE company_id=? AND email=?").bind(A,guest).run();
  await db.prepare("UPDATE cws_project_members SET active=1 WHERE company_id=? AND email=? AND project_id='later-project'").bind(A,guest).run();
  assert.equal((await get('?id=open',asGuest)).status,404,'restoring a revoked project requires fresh board authorization');
  assert.equal((await post(grant)).status,200);
  await db.prepare("UPDATE cws_memberships SET active=0 WHERE company_id=? AND email=?").bind(A,guest).run();
  await db.prepare("UPDATE cws_memberships SET active=1 WHERE company_id=? AND email=?").bind(A,guest).run();
  assert.equal((await get('?id=open',asGuest)).status,404);
  assert.equal((await post(revoke)).status,200); // retry with no current grant
  assert.deepEqual((await jsonBody(await get('?id=open&members=1'))).members,[]);
  const events=db.sqlite.prepare("SELECT actor_email,action,metadata_json FROM audit_log WHERE tenant_id=? AND entity_type='planboard' AND entity_id='open' ORDER BY id").all(A);
  assert.deepEqual(events.map(item=>item.action),['planboard_guest_granted','planboard_guest_revoked','planboard_guest_granted','planboard_guest_granted','planboard_guest_granted']);
  assert.ok(events.every(item=>item.actor_email===OWNER_A&&JSON.parse(item.metadata_json).targetEmail===guest));
});

test('generated revision PDFs and their chunks commit atomically, replay once and respect the company quota',async t=>{
  const db=await fixture(t),state=blank('Werkplaats');
  state.projects.byId={voorbeeld:{id:'voorbeeld',name:'Werkplaats'}};state.projects.order=['voorbeeld'];
  await writeStateCAS(scopedDatabase(db,A),{state,baseVersion:1,email:OWNER_A});
  const data=Buffer.from('%PDF-1.4\n'+'a'.repeat(80000)+'\n%%EOF').toString('base64');
  const save=(id,sequence,base64=data)=>revisionSave.onRequestPost(ctx(db,'/api/revision-save',{method:'POST',
    headers:{'X-CWS-Revision-Pdf':'1'},body:{projectId:'voorbeeld',revision:{id,snapshot:{rows:[]}},archivePdf:{sequence,name:'Overzicht.pdf',base64}}}));
  const count=table=>db.sqlite.prepare('SELECT count(*) AS n FROM '+table).get().n;
  const conflict=await save('one',2);assert.equal(conflict.status,409);
  assert.equal((await jsonBody(conflict)).details.sequence,1);
  assert.equal(count('cws_files'),0);assert.equal(count('cws_file_chunks'),0);
  const responses=await Promise.all([save('one',1),save('one',1)]);
  assert.deepEqual(responses.map(r=>r.status),[200,200]);
  assert.equal((await Promise.all(responses.map(jsonBody))).filter(r=>r.replayed).length,1);
  assert.equal(count('cws_files'),1);assert.equal(count('cws_file_chunks'),2);
  assert.equal((await save('one',1,Buffer.from('%PDF-1.4\nother\n%%EOF').toString('base64'))).status,409);
  db.sqlite.prepare('UPDATE cws_companies SET file_quota_bytes=? WHERE id=?').run(110000,A);
  const full=await save('two',2);assert.equal((await jsonBody(full)).code,'FILE_QUOTA_REACHED');
  assert.equal(count('cws_files'),1);assert.equal(count('cws_file_chunks'),2);assert.equal(count('app_revisions'),1);
});

test('Gantt history cursor reaches the first revision despite new writes and isolates companies and projects',async t=>{
  const db=await fixture(t);
  const add=db.sqlite.prepare(`INSERT INTO app_revisions(tenant_id,project_id,revision_id,sequence_no,rev_no,snapshot_json,created_by)
     VALUES(?,?,?,?,?,?,?)`);
  for(let n=1;n<=251;n++)add.run(A,'same','r'+n,n,'R'+n,JSON.stringify({name:'saved '+n,capacity:{}}),OWNER_A);
  add.run(A,'other','other',1,'R1','{}',OWNER_A);
  add.run(B,'same','secret',1,'R1','{}',OWNER_B);
  const request=(args='',opts={})=>revisionsApi.onRequestGet(ctx(db,'/api/revisions?projectId=same'+args,opts));
  const recent=await jsonBody(await request());
  assert.equal(recent.revisions.length,250);
  assert.equal(recent.nextBefore,2);
  assert.equal(recent.revisions[0].sequence,251);
  add.run(A,'same','new',252,'R252','{}',OWNER_A);
  const last=await jsonBody(await request('&before='+recent.nextBefore));
  assert.equal(last.nextBefore,null);
  assert.deepEqual(last.revisions.map(x=>[x.id,x.revNo,x.snapshot.name,x.snapshot.capacity]),[['r1','R1','saved 1',undefined]]);
  const page=await jsonBody(await request('&limit=2&before=4'));
  assert.deepEqual(page.revisions.map(x=>x.sequence),[3,2]);
  assert.equal(page.nextBefore,2);
  assert.equal((await request('&before=2',{companyId:B,email:OWNER_A})).status,403);
  for(const arg of ['before=0','before=-5','before=1.5','before=9007199254740992','before=2&before=4','limit=0','limit=251','limit=x']){
    assert.equal((await request('&'+arg)).status,400,arg);
  }
});
