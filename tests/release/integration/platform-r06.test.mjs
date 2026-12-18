import assert from 'node:assert/strict';
import test from 'node:test';
import {createMigratedDb} from '../helpers/d1-sqlite.mjs';
import {makeContext,makeRequest,jsonBody} from '../helpers/context.mjs';
import {provisionCompany,scopedDatabase,identityContext,requireCompanyContext} from '../../../functions/api/_tenancy.js';
import * as platform from '../../../functions/api/platform.js';
import * as users from '../../../functions/api/platform-users.js';
import * as companyUsers from '../../../functions/api/users.js';
import * as company from '../../../functions/api/company.js';
import * as companies from '../../../functions/api/companies.js';
import * as invitations from '../../../functions/api/invitations.js';
import * as support from '../../../functions/api/support.js';
import * as sessions from '../../../functions/api/support-sessions.js';
import * as state from '../../../functions/api/state.js';
import * as identity from '../../../functions/api/identity.js';
import {DEFAULT_STATE_JSON} from '../../../functions/api/_shared.js';
import {writeStateCAS} from '../../../functions/api/_state_storage.js';
const ADMIN='platform@cws.test',A='owner-a@cws.test',B='owner-b@cws.test';
function ctx(db,path,{email=ADMIN,companyId='',method='GET',body,cookie='',headers={}}={}){return makeContext(db,makeRequest('http://127.0.0.1'+path,{email,method,body,headers:{...(companyId?{'X-CWS-Company':companyId}:{}),Cookie:[companyId?'cws_company='+companyId:'',cookie].filter(Boolean).join('; '),...headers}}),{CWS_PLATFORM_ADMIN_EMAILS:ADMIN,CWS_SIGNUP_ENABLED:'true'});}
async function fixture(t){const db=createMigratedDb();t.after(()=>db.close());await provisionCompany(db,{id:'a',name:'Werkplaats A',ownerEmail:A,status:'active'});await provisionCompany(db,{id:'b',name:'Montage B',ownerEmail:B,status:'active'});return db;}
const call=async(fn,db,path,options)=>{const r=await fn(ctx(db,path,options));return {response:r,status:r.status,...await jsonBody(r)};};

test('R06 platform dossiers filter, preserve contacts and notes, expose usage and remain platform-only',async t=>{
  const db=await fixture(t);
  assert.equal((await platform.onRequestGet(ctx(db,'/api/platform',{email:A,companyId:'a'}))).status,403);
  let r=await call(platform.onRequestPatch,db,'/api/platform',{method:'PATCH',body:{companyId:'a',planKey:'workspace',administration:{contacts:[{name:'Ada',email:'ada@cws.test',phone:'123',role:'Werkvoorbereiding'}],notes:'Bel afspraak voor revisie R06.'}}});assert.equal(r.status,200);
  r=await call(platform.onRequestGet,db,'/api/platform?q=werkplaats&plan=workspace&status=active');assert.deepEqual(r.companies.map(c=>c.id),['a']);assert.equal(r.summary.total,3);
  r=await call(platform.onRequestGet,db,'/api/platform?companyId=a');assert.equal(r.administration.contacts[0].name,'Ada');assert.equal(r.administration.notes,'Bel afspraak voor revisie R06.');assert.equal(r.usage.usedBytes,0);assert.ok(r.history.some(x=>x.action==='platform_company_updated'));
  const other=await call(platform.onRequestGet,db,'/api/platform?companyId=b');assert.deepEqual(other.administration.contacts,[]);assert.equal(other.administration.notes,'');
  assert.equal((await platform.onRequestPatch(ctx(db,'/api/platform',{method:'PATCH',body:{companyId:'a',moduleIds:{bad:1}}}))).status,400);
  assert.equal((await platform.onRequestPatch(ctx(db,'/api/platform',{method:'PATCH',body:{companyId:'a',fileQuotaBytes:-1}}))).status,400);
});
test('R06 first owner invitation grants nothing before verified acceptance and retains pending status',async t=>{
  const db=await fixture(t),owner='new-owner@cws.test';
  const r=await call(platform.onRequestPost,db,'/api/platform',{method:'POST',body:{name:'Nieuw bedrijf',contactEmail:owner,ownerEmail:owner,ownerName:'Nieuwe eigenaar',inviteOwner:true,status:'pending',personalMessage:'Welkom bij je nieuwe omgeving.'}});assert.equal(r.status,201);assert.equal(r.initialOwnerPending,true);assert.equal(r.emailSent,false);
  assert.equal((await db.prepare('SELECT COUNT(*) AS n FROM cws_memberships WHERE company_id=?').bind(r.company.id).first()).n,0);
  const token=new URL(r.inviteUrl).searchParams.get('token');
  const denied=await invitations.onRequestPost(ctx(db,'/api/invitations',{email:B,method:'POST',body:{action:'accept',token}}));assert.equal(denied.status,404);
  const preview=await call(invitations.onRequestGet,db,'/api/invitations?token='+token,{email:owner});assert.equal(preview.invitation.personalMessage,'Welkom bij je nieuwe omgeving.');
  const accepted=await call(invitations.onRequestPost,db,'/api/invitations',{email:owner,method:'POST',body:{action:'accept',token}});assert.equal(accepted.status,200);assert.equal(accepted.company.status,'pending');
  assert.equal((await company.onRequestGet(ctx(db,'/api/company',{email:owner,companyId:r.company.id}))).status,200);
  assert.equal((await state.onRequestGet(ctx(db,'/api/state',{email:owner,companyId:r.company.id}))).status,403);
  assert.equal((await invitations.onRequestPost(ctx(db,'/api/invitations',{email:owner,method:'POST',body:{action:'accept',token}}))).status,410);
});
test('R06 central account edits affect only selected membership and retain final admin and seat checks',async t=>{
  const db=await fixture(t),shared='shared@cws.test';
  for(const id of ['a','b'])await db.prepare("INSERT INTO cws_memberships(company_id,email,display_name,role,active) VALUES(?,?,?,'planner',1)").bind(id,shared,'Gedeelde gebruiker').run();
  const query=await call(users.onRequestGet,db,'/api/platform-users?email='+shared);assert.equal(query.users.length,2);
  assert.equal((await users.onRequestPut(ctx(db,'/api/platform-users',{method:'PUT',body:{companyId:'a',email:shared,displayName:'Gedeelde gebruiker',role:'viewer',active:true}}))).status,200);
  assert.equal((await db.prepare('SELECT role FROM cws_memberships WHERE company_id=? AND email=?').bind('a',shared).first()).role,'viewer');assert.equal((await db.prepare('SELECT role FROM cws_memberships WHERE company_id=? AND email=?').bind('b',shared).first()).role,'planner');
  const deny=await call(users.onRequestPut,db,'/api/platform-users',{method:'PUT',body:{companyId:'a',email:A,role:'viewer',active:true}});assert.equal(deny.status,409);assert.equal(deny.code,'LAST_ADMIN_REQUIRED');
  const absent=await users.onRequestPut(ctx(db,'/api/platform-users',{method:'PUT',body:{companyId:'a',email:'absent@cws.test',role:'planner'}}));assert.equal(absent.status,404);
  assert.equal((await users.onRequestGet(ctx(db,'/api/platform-users',{email:A,companyId:'a'}))).status,403);
});
test('R06 trial dates are distinct from paid access and enforced without changing legacy access',async t=>{
  const db=await fixture(t),patch=body=>call(platform.onRequestPatch,db,'/api/platform',{method:'PATCH',body:{companyId:'a',...body}});
  assert.equal((await patch({trial:{enabled:true}})).status,400);
  let r=await patch({trial:{enabled:true,startsAt:'2090-01-01T00:00:00Z',endsAt:'2090-02-01T00:00:00Z'}});assert.equal(r.company.trial.status,'scheduled');assert.equal(r.company.accessUntil,null);
  assert.equal((await call(state.onRequestGet,db,'/api/state',{email:A,companyId:'a'})).code,'TRIAL_NOT_ACTIVE');
  r=await patch({trial:{enabled:true,startsAt:'2020-01-01T00:00:00Z',endsAt:'2020-02-01T00:00:00Z'}});assert.equal(r.company.trial.status,'expired');
  await db.prepare("UPDATE cws_companies SET billing_access_until='2099-01-01T00:00:00Z' WHERE id='a'").run();assert.equal((await state.onRequestGet(ctx(db,'/api/state',{email:A,companyId:'a'}))).status,200);
  assert.equal((await state.onRequestGet(ctx(db,'/api/state',{email:B,companyId:'b'}))).status,200);
});
test('R06 support tickets enforce company scope and hide internal notes from company administrators',async t=>{
  const db=await fixture(t);const r=await call(support.onRequestPost,db,'/api/support',{email:A,companyId:'a',method:'POST',body:{subject:'Project ontbreekt',description:'Controleer project A.',companyId:'b'}});assert.equal(r.status,201);assert.equal(r.ticket.companyId,'a');
  const id=r.ticket.id;assert.equal((await support.onRequestGet(ctx(db,'/api/support?id='+id,{email:B,companyId:'b'}))).status,404);
  const note=await call(support.onRequestPatch,db,'/api/support',{method:'PATCH',body:{id,status:'in_progress',assigneeEmail:ADMIN,note:'Interne diagnose',internal:true}});assert.equal(note.status,200);
  const owner=await call(support.onRequestGet,db,'/api/support?id='+id,{email:A,companyId:'a'});assert.equal(owner.notes.length,0);assert.equal(owner.ticket.status,'in_progress');
  const admin=await call(support.onRequestGet,db,'/api/support?id='+id);assert.equal(admin.notes[0].body,'Interne diagnose');
  assert.equal((await support.onRequestPatch(ctx(db,'/api/support',{email:A,companyId:'a',method:'PATCH',body:{id,status:'resolved'}}))).status,403);
  assert.equal((await support.onRequestPatch(ctx(db,'/api/support',{email:A,companyId:'a',method:'PATCH',body:{id,note:'Het is nog niet opgelost.'}}))).status,200);
  assert.equal((await call(support.onRequestGet,db,'/api/support?id='+id,{email:A,companyId:'a'})).notes.length,1);
});
async function startSupport(db){
  const consent=await call(sessions.onRequestPost,db,'/api/support-sessions',{email:A,companyId:'a',method:'POST',body:{action:'grant',reason:'Onderzoek planning',minutes:60,confirmed:true,confirmation:'TOESTEMMING Werkplaats A'}});assert.equal(consent.status,201);
  const r=await call(sessions.onRequestPost,db,'/api/support-sessions',{method:'POST',body:{action:'start',companyId:'a',consentId:consent.consent.id,reason:'Ticket R06 onderzoeken',confirm:'READ_ONLY'}});assert.equal(r.status,201);assert.match(r.response.headers.get('Set-Cookie'),/HttpOnly; SameSite=Lax/);return {cookie:r.response.headers.get('Set-Cookie').split(';')[0],id:r.session.id,consentId:consent.consent.id};
}
test('R06 support sessions require consent, expose a viewer and reject every protected mutation',async t=>{
  const db=await fixture(t);
  assert.equal((await sessions.onRequestPost(ctx(db,'/api/support-sessions',{method:'POST',body:{action:'start',companyId:'a',consentId:'fake',reason:'x',confirm:'READ_ONLY'}}))).status,403);
  assert.equal((await sessions.onRequestPost(ctx(db,'/api/support-sessions',{email:A,companyId:'a',method:'POST',body:{action:'grant',reason:'x',minutes:60,confirmed:false,confirmation:'TOESTEMMING Werkplaats A'}}))).status,400);
  const started=await startSupport(db),cookie=started.cookie;
  const list=await call(companies.onRequestGet,db,'/api/companies',{cookie});assert.equal(list.selectedCompanyId,'a');assert.equal(list.companies.length,1);assert.equal(list.companies[0].role,'viewer');assert.equal(list.isPlatformAdmin,false);assert.equal(list.supportSession.readOnly,true);
  const id=await call(identity.onRequestGet,db,'/api/identity',{companyId:'a',cookie});assert.equal(id.role,'viewer');assert.equal(id.supportSession.companyName,'Werkplaats A');
  assert.equal((await state.onRequestGet(ctx(db,'/api/state',{companyId:'a',cookie}))).status,200);
  assert.equal((await state.onRequestGet(ctx(db,'/api/state',{companyId:'b',cookie}))).status,409);
  for(const [path,fn,body,method] of [['/api/state',state.onRequestPut,{},'PUT'],['/api/users',companyUsers.onRequestPut,{email:'x@cws.test'},'PUT'],['/api/platform',platform.onRequestPatch,{companyId:'b',status:'paused'},'PATCH'],['/api/companies',companies.onRequestPost,{action:'select',companyId:'b'},'POST'],['/api/company',company.onRequestPatch,{name:'MUTATION'},'PATCH'],['/api/support',support.onRequestPost,{subject:'bad'},'POST']]){
    const r=await call(fn,db,path,{companyId:'a',cookie,body,method});assert.equal(r.status,403,path);assert.equal(r.code,'SUPPORT_READ_ONLY',path);
  }
  assert.equal((await state.onRequestGet(ctx(db,'/api/state',{email:B,companyId:'a',cookie}))).status,403);
  assert.equal((await platform.onRequestGet(ctx(db,'/api/platform',{cookie}))).status,403);
  assert.equal((await sessions.onRequestPost(ctx(db,'/api/support-sessions',{cookie,method:'POST',body:{action:'grant',reason:'bad'}}))).status,403);
  const end=await call(sessions.onRequestPost,db,'/api/support-sessions',{cookie,method:'POST',body:{action:'end'}});assert.equal(end.status,200);assert.match(end.response.headers.get('Set-Cookie'),/Max-Age=0/);
  assert.equal((await state.onRequestGet(ctx(db,'/api/state',{companyId:'a',cookie}))).status,403);
  const events=await db.prepare("SELECT action FROM audit_log WHERE tenant_id='a' AND action LIKE 'support_%' ORDER BY id").all();assert.deepEqual(events.results.map(x=>x.action),['support_consent_granted','support_session_started','support_session_ended']);
});
test('R06 revoking consent immediately ends access and expired sessions can still be closed',async t=>{
  const db=await fixture(t),s=await startSupport(db);
  const revoke=await sessions.onRequestPost(ctx(db,'/api/support-sessions',{email:A,companyId:'a',method:'POST',body:{action:'revoke',id:s.consentId}}));assert.equal(revoke.status,200);
  const r=await call(state.onRequestGet,db,'/api/state',{companyId:'a',cookie:s.cookie});assert.equal(r.code,'SUPPORT_SESSION_EXPIRED');
  const sessionStatus=await call(sessions.onRequestGet,db,'/api/support-sessions',{cookie:s.cookie});assert.equal(sessionStatus.expired,true);assert.equal(sessionStatus.session.companyName,'Werkplaats A');
  assert.equal((await sessions.onRequestPost(ctx(db,'/api/support-sessions',{cookie:s.cookie,method:'POST',body:{action:'end'}}))).status,200);
  assert.equal((await state.onRequestGet(ctx(db,'/api/state',{companyId:'a',cookie:'cws_support=forged'}))).status,403);
});
test('R06 display name, region and invitation text persist without changing the legal company name',async t=>{
  const db=await fixture(t);
  let r=await call(company.onRequestPatch,db,'/api/company',{email:A,companyId:'a',method:'PATCH',body:{settings:{displayName:'A Productie',locale:'en-GB'}}});assert.equal(r.status,200);assert.equal(r.company.name,'Werkplaats A');assert.equal(r.company.settings.displayName,'A Productie');
  assert.equal((await company.onRequestPatch(ctx(db,'/api/company',{email:A,companyId:'a',method:'PATCH',body:{settings:{locale:'made-up'}}}))).status,400);
  r=await call(invitations.onRequestPost,db,'/api/invitations',{email:A,companyId:'a',method:'POST',body:{email:'planner@cws.test',displayName:'Planner',role:'planner',personalMessage:'Welkom!\nJouw afdeling is productie.'}});assert.equal(r.status,201);assert.equal(r.invitation.personalMessage,'Welkom!\nJouw afdeling is productie.');
  await identity.onRequestGet(ctx(db,'/api/identity',{email:A,companyId:'a'}));const people=await call(companyUsers.onRequestGet,db,'/api/users',{email:A,companyId:'a'});assert.ok(people.users[0].lastSeenAt);
});

test('R06 interrupted onboarding retries retain one company and can reissue a lost initial-owner link',async t=>{
  const db=await fixture(t),requestId=crypto.randomUUID(),body={name:'Eenmalige aanvraag',ownerEmail:'new@cws.test',contactEmail:'new@cws.test',ownerName:'Nieuwe eigenaar',inviteOwner:true,status:'pending',requestId};
  const first=await call(platform.onRequestPost,db,'/api/platform',{method:'POST',body});assert.equal(first.status,201);
  const retry=await call(platform.onRequestPost,db,'/api/platform',{method:'POST',body});assert.equal(retry.status,200);assert.equal(retry.company.id,first.company.id);assert.equal(retry.resumed,true);assert.equal(retry.inviteUrl,null);
  const replacement=await call(platform.onRequestPost,db,'/api/platform',{method:'POST',body:{action:'reissue-owner',companyId:first.company.id}});assert.equal(replacement.status,201);assert.notEqual(replacement.inviteUrl,first.inviteUrl);
  const token=new URL(first.inviteUrl).searchParams.get('token');assert.equal((await invitations.onRequestPost(ctx(db,'/api/invitations',{email:'new@cws.test',method:'POST',body:{action:'accept',token}}))).status,410);
  const selfId=crypto.randomUUID(),selfBody={action:'create',name:'Eigen bedrijf',displayName:'Eigenaar',requestId:selfId};
  const self=await call(companies.onRequestPost,db,'/api/companies',{email:'self@cws.test',method:'POST',body:selfBody});assert.equal(self.status,201);
  const selfRetry=await call(companies.onRequestPost,db,'/api/companies',{email:'self@cws.test',method:'POST',body:selfBody});assert.equal(selfRetry.company.id,self.company.id);
  assert.equal((await db.prepare('SELECT COUNT(*) AS n FROM cws_memberships WHERE email=?').bind('self@cws.test').first()).n,1);
});


test('R06 provisioning retries preserve actual planning, committed history and existing profile data',async t=>{
  const db=await fixture(t),email='reliable-owner@cws.test',requestId=crypto.randomUUID(),body={action:'create',name:'Veilige herhaling',contactEmail:email,requestId};
  const responses=await Promise.all([call(companies.onRequestPost,db,'/api/companies',{email,method:'POST',body}),call(companies.onRequestPost,db,'/api/companies',{email,method:'POST',body})]);
  assert.ok(responses.every(r=>r.status===201));assert.equal(responses[0].company.id,responses[1].company.id);const id=responses[0].company.id;
  const model=JSON.parse(DEFAULT_STATE_JSON);model.projects={order:['P-old'],byId:{'P-old':{id:'P-old',name:'Bewaar bestaande planning'}},deptHours:[]};
  await writeStateCAS(scopedDatabase(db,id),{state:model,baseVersion:1,email});
  const numbered=db.sqlite.prepare("SELECT name FROM pragma_table_info('app_revisions') WHERE name='sequence_no'").get();
  const columns='tenant_id,project_id,revision_id,snapshot_json,created_by';
  const sql=numbered
    ? 'INSERT INTO app_revisions('+columns+',sequence_no) VALUES(?,?,?,?,?,1)'
    : 'INSERT INTO app_revisions('+columns+') VALUES(?,?,?,?,?)';
  await db.prepare(sql).bind(id,'P-old','R01',JSON.stringify({name:'Historische revisie'}),email).run();
  await db.prepare('UPDATE cws_companies SET settings_json=? WHERE id=?').bind(JSON.stringify({customExistingField:{revision:'keep'},displayName:'Bestaande kop'}),id).run();
  const history=()=>Object.fromEntries(['app_state','app_state_commits','app_state_chunks','app_revisions','audit_log'].map(table=>[table,JSON.stringify(db.sqlite.prepare('SELECT * FROM '+table+' WHERE tenant_id=? ORDER BY rowid').all(id))]));
  const before=history(),profile=(await db.prepare('SELECT settings_json FROM cws_companies WHERE id=?').bind(id).first()).settings_json;
  const retried=await call(companies.onRequestPost,db,'/api/companies',{email,method:'POST',body});assert.equal(retried.company.id,id);assert.deepEqual(history(),before);assert.equal((await db.prepare('SELECT settings_json FROM cws_companies WHERE id=?').bind(id).first()).settings_json,profile);
  const conflicted=await call(companies.onRequestPost,db,'/api/companies',{email,method:'POST',body:{...body,contactEmail:'changed@example.test'}});assert.equal(conflicted.status,409);assert.equal(conflicted.code,'COMPANY_REQUEST_CONFLICT');assert.deepEqual(history(),before);
  const wrongOwner=await call(companies.onRequestPost,db,'/api/companies',{email:'another@example.test',method:'POST',body});assert.equal(wrongOwner.status,409);
  assert.equal((await db.prepare('SELECT COUNT(*) AS n FROM cws_companies WHERE id=?').bind(id).first()).n,1);
});

test('R06 profile writes reject concurrent settings or logo access changes without losing the newer data',async t=>{
  const db=await fixture(t),run=db._runBound.bind(db);
  await db.prepare('UPDATE cws_companies SET settings_json=? WHERE id=?').bind(JSON.stringify({retained:{old:true}}),'a').run();
  let injected=false;
  db._runBound=bound=>{if(!injected&&bound.sql.startsWith('UPDATE cws_companies SET name=')){injected=true;db.sqlite.prepare('UPDATE cws_companies SET settings_json=? WHERE id=?').run(JSON.stringify({retained:{old:true},concurrent:'newer edit'}),'a');}return run(bound);};
  let r=await call(company.onRequestPatch,db,'/api/company',{email:A,companyId:'a',method:'PATCH',body:{settings:{displayName:'Stale overwrite'}}});db._runBound=run;
  assert.equal(injected,true);assert.equal(r.status,409);assert.equal(JSON.parse((await db.prepare('SELECT settings_json FROM cws_companies WHERE id=?').bind('a').first()).settings_json).concurrent,'newer edit');
  await db.prepare('INSERT INTO cws_files(id,company_id,object_key,name,content_type,size_bytes,sha256,created_by) VALUES(?,?,?,?,?,?,?,?)').bind('logo-race','a','companies/a/logo-race','logo.png','image/png',100,'sha',A).run();
  injected=false;
  db._runBound=bound=>{if(!injected&&bound.sql.startsWith('UPDATE cws_companies SET name=')){injected=true;db.sqlite.prepare("UPDATE cws_files SET audience='admins',metadata_version=metadata_version+1 WHERE id='logo-race'").run();}return run(bound);};
  r=await call(company.onRequestPatch,db,'/api/company',{email:A,companyId:'a',method:'PATCH',body:{settings:{logoFileId:'logo-race'}}});db._runBound=run;
  assert.equal(injected,true);assert.equal(r.status,409);assert.equal(r.code,'COMPANY_SETTINGS_CHANGED');assert.equal(JSON.parse((await db.prepare('SELECT settings_json FROM cws_companies WHERE id=?').bind('a').first()).settings_json).logoFileId,undefined);
  const normal=await call(company.onRequestPatch,db,'/api/company',{email:A,companyId:'a',method:'PATCH',body:{settings:{displayName:'Nieuw'}}});assert.equal(normal.status,200);assert.deepEqual(normal.company.settings.retained,{old:true});assert.equal(normal.company.settings.concurrent,'newer edit');
});

test('R06 internal notes and customer replies preserve concurrent commercial and support changes',async t=>{
  const db=await fixture(t),run=db._runBound.bind(db);let injected=false;
  db._runBound=bound=>{if(!injected&&bound.sql.startsWith('UPDATE cws_companies SET')){injected=true;db.sqlite.prepare("UPDATE cws_companies SET plan_key='paid-concurrent',seat_limit=12,module_ids_json='[\"dashboard\"]' WHERE id='a'").run();}return run(bound);};
  let r=await call(platform.onRequestPatch,db,'/api/platform',{method:'PATCH',body:{companyId:'a',administration:{notes:'Nieuwe interne notitie'}}});db._runBound=run;
  assert.equal(r.status,200);assert.equal(r.company.planKey,'paid-concurrent');assert.equal(r.company.seatLimit,12);assert.deepEqual(r.company.moduleIds,['dashboard']);
  assert.equal((await db.prepare("SELECT module_ids_json FROM cws_companies WHERE id='a'").first()).module_ids_json,'["dashboard"]','stored commercial changes remain intact even when the module is not released');
  const ticket=await call(support.onRequestPost,db,'/api/support',{email:A,companyId:'a',method:'POST',body:{subject:'Vraag',description:'Nieuwe vraag'}});injected=false;
  db._runBound=bound=>{if(!injected&&bound.sql.startsWith('UPDATE cws_support_tickets SET')){injected=true;db.sqlite.prepare("UPDATE cws_support_tickets SET status='in_progress',assignee_email=? WHERE id=?").run(ADMIN,ticket.ticket.id);}return run(bound);};
  r=await call(support.onRequestPatch,db,'/api/support',{email:A,companyId:'a',method:'PATCH',body:{id:ticket.ticket.id,note:'Aanvullende informatie'}});db._runBound=run;
  assert.equal(r.status,200);const saved=await call(support.onRequestGet,db,'/api/support?id='+ticket.ticket.id,{email:A,companyId:'a'});assert.equal(saved.ticket.status,'in_progress');assert.equal(saved.ticket.assigneeEmail,ADMIN);assert.equal(saved.notes[0].body,'Aanvullende informatie');
});

test('R06 company export retains the new document metadata and invalid trials never change access',async t=>{
  const db=await fixture(t);
  await db.prepare('INSERT INTO cws_files(id,company_id,object_key,name,content_type,size_bytes,sha256,created_by,project_id,project_label,revision,category,audience,reader_emails_json,metadata_version) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)').bind('export-file','a','companies/a/export-file','Revisie.pdf','application/pdf',8,'sha',A,'project-a','Project A','R03','tekening','project',JSON.stringify([A]),7).run();
  const exported=await company.onRequestGet(ctx(db,'/api/company?action=export&companyId=a',{email:A,companyId:'a'}));assert.equal(exported.status,200);const payload=await exported.json();assert.equal(payload.exportComplete,true);assert.equal(payload.files[0].revision,'R03');assert.equal(payload.files[0].metadata_version,7);assert.equal(payload.files[0].audience,'project');assert.equal(payload.files[0].reader_emails_json,JSON.stringify([A]));
  for(const trial of [null,[],{enabled:'false'},{enabled:true,startsAt:'2026-02-31T00:00:00Z',endsAt:'2027-01-01'},{enabled:true,startsAt:'2027-02-29',endsAt:'2028-01-01'}]){const r=await call(platform.onRequestPatch,db,'/api/platform',{method:'PATCH',body:{companyId:'a',trial}});assert.equal(r.status,400,JSON.stringify(trial));}
  const original=await db.prepare("SELECT status,trial_enabled,billing_access_until FROM cws_companies WHERE id='a'").first();assert.equal(original.status,'active');assert.equal(original.trial_enabled,0);assert.equal(original.billing_access_until,null);
});

test('trial extension requires a recorded reason, preserves billing, and commits its audit atomically',async t=>{
 const db=await fixture(t);await db.prepare("UPDATE cws_companies SET trial_enabled=1,trial_starts_at='2026-01-01T00:00:00.000Z',trial_ends_at='2026-01-15T00:00:00.000Z',billing_access_until='2099-01-01T00:00:00.000Z' WHERE id='a'").run();
 const expected={enabled:true,startsAt:'2026-01-01T00:00:00.000Z',endsAt:'2026-01-15T00:00:00.000Z'},body={companyId:'a',trial:{endsAt:'2026-01-22T00:00:00.000Z',expected}};
 let response=await call(platform.onRequestPatch,db,'/api/platform',{method:'PATCH',body});assert.equal(response.status,400);assert.equal(response.code,'TRIAL_REASON_REQUIRED');body.trial.reason='Klant heeft uitstel voor de praktijktest gevraagd.';response=await call(platform.onRequestPatch,db,'/api/platform',{method:'PATCH',body});assert.equal(response.status,200);assert.equal(response.company.trial.endsAt,body.trial.endsAt);assert.equal(response.company.accessUntil,'2099-01-01T00:00:00.000Z');const audit=await db.prepare("SELECT metadata_json FROM audit_log WHERE tenant_id='a' AND action='platform_company_updated' ORDER BY id DESC LIMIT 1").first();assert.equal(JSON.parse(audit.metadata_json).trialReason,body.trial.reason);
 response=await call(platform.onRequestPatch,db,'/api/platform',{method:'PATCH',body:{...body,trial:{...body.trial,endsAt:'2026-02-01T00:00:00Z'}}});assert.equal(response.status,409);assert.equal(response.code,'TRIAL_VERSION_CONFLICT');
 const current=await db.prepare("SELECT trial_ends_at FROM cws_companies WHERE id='a'").first(),before=await db.prepare("SELECT COUNT(*) AS n FROM audit_log WHERE tenant_id='a'").first();db.failBatchAt=3;response=await call(platform.onRequestPatch,db,'/api/platform',{method:'PATCH',body:{companyId:'a',trial:{endsAt:'2026-02-01T00:00:00Z',reason:'Beoordeeld verlengverzoek'}}});assert.equal(response.status,500);db.failBatchAt=null;assert.deepEqual(await db.prepare("SELECT trial_ends_at FROM cws_companies WHERE id='a'").first(),current);assert.equal((await db.prepare("SELECT COUNT(*) AS n FROM audit_log WHERE tenant_id='a'").first()).n,before.n);
});
