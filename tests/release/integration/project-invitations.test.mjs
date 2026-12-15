import assert from 'node:assert/strict';
import test from 'node:test';
import {createMigratedDb} from '../helpers/d1-sqlite.mjs';
import {makeContext,makeRequest,jsonBody} from '../helpers/context.mjs';
import {DEFAULT_STATE_JSON} from '../../../functions/api/_shared.js';
import {provisionCompany,scopedDatabase,syncInternalMembership} from '../../../functions/api/_tenancy.js';
import {writeStateCAS,readActiveState} from '../../../functions/api/_state_storage.js';
import * as invitations from '../../../functions/api/invitations.js';
import * as members from '../../../functions/api/project-members.js';
import * as identity from '../../../functions/api/identity.js';
import * as companies from '../../../functions/api/companies.js';
import * as users from '../../../functions/api/users.js';
import * as audit from '../../../functions/api/audit.js';
import * as ganttSave from '../../../functions/api/gantt-save.js';
import * as revisionSave from '../../../functions/api/revision-save.js';
import * as revisionDelete from '../../../functions/api/revision-delete.js';

const OWNER='owner@example.test',GUEST='guest@example.test',OTHER='other@example.test',COMPANY='project-company';
function ctx(db,path,{email=OWNER,companyId=COMPANY,method='GET',body,env={},headers={}}={}) {
  return makeContext(db,makeRequest('http://127.0.0.1'+path,{email,method,body,headers:{...(companyId?{Cookie:'cws_company='+companyId,'X-CWS-Company':companyId}:{}),...headers}}),{CWS_APP_URL:'https://app.example.test',...env});
}
async function call(fn,db,path,options={}) {const response=await fn(ctx(db,path,options));return {httpStatus:response.status,headers:response.headers,...await jsonBody(response)};}
async function fixture(t) {
  const db=createMigratedDb();t.after(()=>db.close());
  await provisionCompany(db,{id:COMPANY,name:'Projectbedrijf',ownerEmail:OWNER,status:'active'});
  await provisionCompany(db,{id:'other-company',name:'Ander bedrijf',ownerEmail:OTHER,status:'active'});
  const state=JSON.parse(DEFAULT_STATE_JSON);
  state.projects={order:['P1','P2'],byId:{P1:{id:'P1',nr:'001',name:'Gedeelde planning'},P2:{id:'P2',nr:'002',name:'Ander project'}},deptHours:[]};
  state.departments={order:['MONT','WERK'],byId:{MONT:{id:'MONT',name:'Montage'},WERK:{id:'WERK',name:'Werkplaats'}}};
  state.settings.tables.departments=Object.values(state.departments.byId);
  state.resources={order:['EMP'],byId:{EMP:{id:'EMP',name:'Projectmedewerker',email:GUEST,dept:'MONT',type:'employee'}}};
  state.ganttV2.byProject={P1:{rows:[{id:'T1',name:'Montage',department:'MONT',employeeIds:['EMP'],start:'2027-01-04',duration:1,progress:0}],sched:{}}};
  await writeStateCAS(scopedDatabase(db,COMPANY),{state,baseVersion:1,email:OWNER});
  return db;
}
async function invite(db,body={},options={}) {
  return call(invitations.onRequestPost,db,'/api/invitations',{method:'POST',...options,body:{email:GUEST,displayName:'Gast',projectId:'P1',projectRole:'viewer',scopeKind:'project',...body}});
}
const token=result=>new URL(result.inviteUrl).searchParams.get('token');
async function accept(db,result,email=GUEST,options={}) {
  return call(invitations.onRequestPost,db,'/api/invitations',{method:'POST',email,companyId:'',...options,body:{action:'accept',token:token(result)}});
}
async function grant(db,body={},options={}) {
  const created=await invite(db,body,options);assert.equal(created.httpStatus,201,JSON.stringify(created));
  const accepted=await accept(db,created,body.email||GUEST);assert.equal(accepted.httpStatus,200,JSON.stringify(accepted));
  return {created,accepted};
}

test('project invitation accepts only its verified address and opens that project with restricted membership',async t=>{
  const db=await fixture(t),created=await invite(db,{projectRole:'planner',scopeKind:'departments',departmentIds:['MONT'],externalCompany:'Onderaannemer'});
  assert.equal(created.httpStatus,201);assert.equal(created.emailSent,false);assert.equal(created.deliveryStatus,'not_configured');
  const stored=await db.prepare('SELECT * FROM cws_invitations WHERE id=?').bind(created.invitation.id).first();
  assert.notEqual(stored.token_hash,token(created));
  assert.equal((await db.prepare('SELECT COUNT(*) AS n FROM cws_memberships WHERE company_id=? AND email=?').bind(COMPANY,GUEST).first()).n,0);
  assert.equal((await accept(db,created,OTHER)).httpStatus,404);
  const viewed=await call(invitations.onRequestGet,db,'/api/invitations?token='+token(created),{email:GUEST,companyId:''});
  assert.equal(viewed.projectName,'Gedeelde planning');assert.equal(viewed.invitation.projectRole,'planner');
  assert.ok(!JSON.stringify(viewed).includes('token_hash'));
  const accepted=await accept(db,created);assert.equal(accepted.httpStatus,200,JSON.stringify(accepted));
  assert.equal(new URL(accepted.nextUrl,'https://app.example.test').searchParams.get('projectId'),'P1');
  assert.match(accepted.headers.get('Set-Cookie'),/^cws_company=project-company;/);assert.equal(accepted.hasCompanyAccess,false);
  assert.equal(accepted.company.settings,undefined);assert.equal(accepted.company.contactEmail,undefined);
  assert.deepEqual(accepted.company.moduleIds,['gantt']);
  const membership=await db.prepare('SELECT role,access_scope FROM cws_memberships WHERE company_id=? AND email=?').bind(COMPANY,GUEST).first();
  assert.equal(membership.role,'viewer');assert.equal(membership.access_scope,'projects');
  const current=await call(identity.onRequestGet,db,'/api/identity',{email:GUEST});
  assert.deepEqual(current.moduleIds,['gantt']);assert.deepEqual(current.company.moduleIds,['gantt']);
  assert.equal(current.accessScope,'projects');assert.deepEqual(current.projectGrants,[{projectId:'P1',role:'planner',scopeKind:'departments',departmentIds:['MONT'],expiresAt:null}]);
  assert.equal((await accept(db,created)).httpStatus,410);
  assert.equal((await call(audit.onRequestGet,db,'/api/audit',{email:GUEST})).httpStatus,403);
  assert.equal((await call(users.onRequestGet,db,'/api/users',{email:GUEST})).httpStatus,403);
  const list=await call(companies.onRequestGet,db,'/api/companies',{email:GUEST});
  assert.equal(list.companies.length,1);assert.equal(list.companies[0].contactEmail,undefined);assert.equal(list.companies[0].billingStatus,undefined);
  assert.deepEqual(list.companies[0].moduleIds,['gantt']);
  const selected=await call(companies.onRequestPost,db,'/api/companies',{email:GUEST,method:'POST',body:{action:'select',companyId:COMPANY}});
  assert.deepEqual(selected.company.moduleIds,['gantt']);
});

test('a guest can retry the same invitation when the company enables Gantt again',async t=>{
  const db=await fixture(t),created=await invite(db);
  const modules=db.sqlite.prepare('UPDATE cws_companies SET module_ids_json=? WHERE id=?');
  modules.run('["projecten","capaciteit"]',COMPANY);
  const denied=await accept(db,created);
  assert.equal(denied.httpStatus,403);assert.equal(denied.code,'MODULE_NOT_AVAILABLE');assert.match(denied.error,/Gantt/);
  assert.equal(db.sqlite.prepare('SELECT status FROM cws_invitations WHERE id=?').get(created.invitation.id).status,'pending');
  assert.equal(db.sqlite.prepare('SELECT COUNT(*) AS n FROM cws_memberships WHERE email=?').get(GUEST).n,0);
  modules.run('["gantt"]',COMPANY);
  const accepted=await accept(db,created);
  assert.equal(accepted.httpStatus,200);assert.deepEqual(accepted.company.moduleIds,['gantt']);
});

test('accepted project links resolve current grants only, preserving company boundaries and one-time acceptance',async t=>{
  const db=await fixture(t),{created,accepted}=await grant(db,{projectRole:'planner'});
  const target=new URL(accepted.nextUrl,'https://app.example.test');
  assert.equal(target.searchParams.get('app'),'gantt');
  assert.equal(target.searchParams.get('sharedCompany'),COMPANY);
  assert.equal(target.searchParams.has('token'),false);
  const read=(email=GUEST)=>call(invitations.onRequestGet,db,'/api/invitations?token='+token(created),{email,companyId:''});
  const reopened=await read();
  assert.equal(reopened.sharedProject.companyId,COMPANY);
  assert.equal(reopened.sharedProject.projectId,'P1');
  assert.equal(reopened.sharedProject.app,'gantt');
  assert.equal(reopened.sharedProject.role,'planner');
  assert.equal((await read(OTHER)).httpStatus,404);
  assert.equal((await accept(db,created)).httpStatus,410);
  await db.prepare("UPDATE cws_project_members SET role='viewer' WHERE company_id=? AND project_id='P1'").bind(COMPANY).run();
  assert.equal((await read()).sharedProject.role,'viewer');
  await db.prepare("UPDATE cws_project_members SET active=0 WHERE company_id=? AND project_id='P1'").bind(COMPANY).run();
  const revoked=await read();
  assert.equal(revoked.sharedProject,undefined);
  assert.equal(revoked.project,null);
  await db.prepare("UPDATE cws_project_members SET active=1 WHERE company_id=? AND project_id='P1'").bind(COMPANY).run();
  await db.prepare("UPDATE cws_invitations SET expires_at='2000-01-01T00:00:00.000Z' WHERE id=?").bind(created.invitation.id).run();
  const expired=await read();
  assert.equal(expired.expired,true);
  assert.equal(expired.sharedProject,undefined);
});

test('project acceptance preserves an existing broader company account and independent other-company account',async t=>{
  const db=await fixture(t);
  const before=await db.prepare('SELECT * FROM cws_memberships WHERE company_id=? AND email=?').bind(COMPANY,OWNER).first();
  const owner=await grant(db,{email:OWNER,projectRole:'viewer'});assert.equal(owner.accepted.hasCompanyAccess,true);
  assert.deepEqual(owner.accepted.company.moduleIds,['projecten','gantt','capaciteit','instellingen']);
  const after=await db.prepare('SELECT * FROM cws_memberships WHERE company_id=? AND email=?').bind(COMPANY,OWNER).first();assert.deepEqual(after,before);
  await grant(db,{email:OTHER});
  const list=await call(companies.onRequestGet,db,'/api/companies',{email:OTHER,companyId:''});
  assert.deepEqual(list.companies.find(row=>row.id===COMPANY).moduleIds,['gantt']);
  assert.deepEqual(list.companies.find(row=>row.id==='other-company').moduleIds,['projecten','gantt','capaciteit','instellingen']);
  const rows=await db.prepare('SELECT company_id,role,access_scope FROM cws_memberships WHERE email=? ORDER BY company_id').bind(OTHER).all();
  assert.deepEqual(rows.results.map(row=>({...row})),[{company_id:'other-company',role:'admin',access_scope:'company'},{company_id:COMPANY,role:'viewer',access_scope:'projects'}]);
});

test('inactive account cannot be invited or reactivated by accepting a project invitation',async t=>{
  const db=await fixture(t);
  const created=await invite(db);
  await db.prepare("INSERT INTO cws_memberships(company_id,email,display_name,role,active) VALUES(?,?,?,'viewer',0)").bind(COMPANY,GUEST,'Uitgeschakeld').run();
  assert.equal((await invite(db)).code,'MEMBER_INACTIVE');
  assert.equal((await accept(db,created)).code,'MEMBER_INACTIVE');
  assert.equal((await db.prepare('SELECT active FROM cws_memberships WHERE company_id=? AND email=?').bind(COMPANY,GUEST).first()).active,0);
  assert.equal((await db.prepare('SELECT COUNT(*) AS n FROM cws_project_members').first()).n,0);
});

test('multiple project invitations coexist; resend and revoke affect only the selected project',async t=>{
  const db=await fixture(t),one=await invite(db),two=await invite(db,{projectId:'P2'});
  assert.equal(two.httpStatus,201);
  const resent=await call(invitations.onRequestPost,db,'/api/invitations',{method:'POST',body:{action:'resend',id:one.invitation.id,projectId:'P1'}});
  assert.equal(resent.httpStatus,201);assert.notEqual(token(resent),token(one));
  assert.equal((await accept(db,one)).httpStatus,410);
  const revoke=await call(invitations.onRequestPost,db,'/api/invitations',{method:'POST',body:{action:'revoke',id:resent.invitation.id,projectId:'P1'}});
  assert.equal(revoke.httpStatus,200);assert.equal((await accept(db,resent)).httpStatus,410);
  assert.equal((await accept(db,two)).httpStatus,200);
  assert.deepEqual((await call(identity.onRequestGet,db,'/api/identity',{email:GUEST})).projectGrants.map(row=>row.projectId),['P2']);
});

test('project manager can invite only within their project and validity, without company management',async t=>{
  const db=await fixture(t),until=new Date(Date.now()+4*86400000).toISOString();
  await grant(db,{projectRole:'manager',accessExpiresAt:until});
  const invited=await invite(db,{email:'colleague@example.test',projectRole:'planner'},{email:GUEST});
  assert.equal(invited.httpStatus,201,JSON.stringify(invited));assert.equal(invited.invitation.accessExpiresAt,until);
  assert.equal((await invite(db,{email:'else@example.test',projectId:'P2'},{email:GUEST})).code,'PROJECT_MANAGE_FORBIDDEN');
  assert.equal((await invite(db,{email:'else@example.test',projectRole:'manager',scopeKind:'departments',departmentIds:['MONT']},{email:GUEST})).code,'PROJECT_MANAGER_SCOPE_INVALID');
  assert.equal((await invite(db,{email:'else@example.test',accessExpiresAt:new Date(Date.now()+10*86400000).toISOString()},{email:GUEST})).code,'PROJECT_GRANT_EXCEEDS_AUTHORITY');
  assert.equal((await call(invitations.onRequestPost,db,'/api/invitations',{method:'POST',email:GUEST,body:{email:'else@example.test',role:'admin'}})).code,'ADMIN_REQUIRED');
  const listing=await call(members.onRequestGet,db,'/api/project-members?projectId=P1',{email:GUEST});assert.equal(listing.canManage,true);assert.deepEqual(listing.candidates,[]);
  assert.equal((await invite(db,{email:'else@example.test'},{email:GUEST,companyId:'other-company'})).httpStatus,403);
});

test('project-only invitations and memberships are free; upgrading to company access requires a place',async t=>{
  const db=await fixture(t);await db.prepare('UPDATE cws_companies SET seat_limit=2 WHERE id=?').bind(COMPANY).run();
  const first=await invite(db);assert.equal(first.httpStatus,201);
  assert.equal((await invite(db,{projectId:'P2'})).httpStatus,201);
  assert.equal((await accept(db,first)).httpStatus,200);
  const companyInvite=await invite(db,{projectId:'',email:'full@example.test'});
  assert.equal(companyInvite.httpStatus,201,JSON.stringify(companyInvite));
  assert.equal((await invite(db,{email:'third@example.test'})).httpStatus,201);
  const listing=await call(members.onRequestGet,db,'/api/project-members?projectId=P1');
  assert.deepEqual(listing.seats,{limit:2,active:1,pending:1,available:0});
  assert.equal((await invite(db,{projectId:'',email:GUEST})).code,'SEAT_LIMIT_REACHED');
  assert.throws(()=>db.sqlite.prepare("UPDATE cws_memberships SET access_scope='company' WHERE company_id=? AND email=?").run(COMPANY,GUEST),/CWS_SEAT_LIMIT/);
});

test('changing or revoking project rights invalidates earlier pending upgrades and applies on next request',async t=>{
  const db=await fixture(t);await grant(db,{projectRole:'planner'});
  const staleUpgrade=await invite(db,{projectRole:'manager'});
  const updated=await call(members.onRequestPost,db,'/api/project-members',{method:'POST',body:{action:'update',projectId:'P1',email:GUEST,projectRole:'viewer',scopeKind:'own'}});
  assert.equal(updated.httpStatus,200,JSON.stringify(updated));
  assert.equal((await accept(db,staleUpgrade)).httpStatus,410);
  assert.equal((await call(identity.onRequestGet,db,'/api/identity',{email:GUEST})).projectGrants[0].scopeKind,'own');
  const revoked=await call(members.onRequestPost,db,'/api/project-members',{method:'POST',body:{action:'revoke',projectId:'P1',email:GUEST}});assert.equal(revoked.httpStatus,200);
  assert.deepEqual((await call(identity.onRequestGet,db,'/api/identity',{email:GUEST})).projectGrants,[]);
  assert.equal((await call(members.onRequestGet,db,'/api/project-members?projectId=P1',{email:GUEST})).code,'PROJECT_ACCESS_REVOKED');
});

test('viewers see only their own grant and expired access is removed from trusted identity',async t=>{
  const db=await fixture(t);await grant(db);await grant(db,{email:'another@example.test'});
  const listing=await call(members.onRequestGet,db,'/api/project-members?projectId=P1',{email:GUEST});
  assert.equal(listing.canManage,false);assert.deepEqual(listing.members.map(row=>row.email),[GUEST]);assert.deepEqual(listing.invitations,[]);assert.deepEqual(listing.candidates,[]);
  assert.equal((await call(members.onRequestGet,db,'/api/project-members?projectId=P2',{email:GUEST})).httpStatus,403);
  await db.prepare("UPDATE cws_project_members SET expires_at='2001-01-01T00:00:00.000Z' WHERE company_id=? AND email=?").bind(COMPANY,GUEST).run();
  assert.deepEqual((await call(identity.onRequestGet,db,'/api/identity',{email:GUEST})).projectGrants,[]);
});

test('concurrent manager revocation prevents invitation insertion and direct access update',async t=>{
  const db=await fixture(t);await grant(db,{projectRole:'manager'});await grant(db,{email:'colleague@example.test'});
  const batch=db.batch.bind(db);let intercept=true;
  db.batch=async statements=>{if(intercept){intercept=false;await db.prepare('UPDATE cws_project_members SET active=0 WHERE company_id=? AND email=?').bind(COMPANY,GUEST).run();}return batch(statements);};
  const result=await invite(db,{email:'new@example.test'},{email:GUEST});assert.equal(result.code,'PROJECT_MANAGE_FORBIDDEN');
  assert.equal((await db.prepare('SELECT COUNT(*) AS n FROM cws_invitations WHERE email=?').bind('new@example.test').first()).n,0);
  await db.prepare('UPDATE cws_project_members SET active=1 WHERE company_id=? AND email=?').bind(COMPANY,GUEST).run();intercept=true;
  const update=await call(members.onRequestPost,db,'/api/project-members',{email:GUEST,method:'POST',body:{action:'update',projectId:'P1',email:'colleague@example.test',projectRole:'manager',scopeKind:'project'}});
  assert.equal(update.code,'PROJECT_MANAGE_FORBIDDEN');
  assert.equal((await db.prepare('SELECT role FROM cws_project_members WHERE company_id=? AND email=?').bind(COMPANY,'colleague@example.test').first()).role,'viewer');
});

test('concurrent invitation revocation leaves no partial membership or grant on acceptance',async t=>{
  const db=await fixture(t),created=await invite(db),batch=db.batch.bind(db);let intercept=true;
  db.batch=async statements=>{if(intercept){intercept=false;await db.prepare("UPDATE cws_invitations SET status='revoked' WHERE id=?").bind(created.invitation.id).run();}return batch(statements);};
  const result=await accept(db,created);assert.equal(result.httpStatus,409,JSON.stringify(result));
  assert.equal((await db.prepare('SELECT COUNT(*) AS n FROM cws_memberships WHERE company_id=? AND email=?').bind(COMPANY,GUEST).first()).n,0);
  assert.equal((await db.prepare('SELECT COUNT(*) AS n FROM cws_project_members').first()).n,0);
});

test('internal project guest is centrally listed without a legacy app_users record or broader access',async t=>{
  const db=await fixture(t);
  await db.prepare("INSERT INTO app_users(email,display_name,role,active) VALUES(?,?,'admin',1)").bind(OWNER,'Eigenaar').run();
  await syncInternalMembership(db,OWNER);
  const source=await db.prepare('SELECT state_json FROM app_state WHERE tenant_id=?').bind(COMPANY).first();
  const internal=await readActiveState(scopedDatabase(db,'internal'));
  const saved=await writeStateCAS(scopedDatabase(db,'internal'),{state:JSON.parse(source.state_json),baseVersion:Number(internal.activeVersion??internal.version??0),email:OWNER});assert.notEqual(saved.conflict,true);
  const created=await invite(db,{}, {companyId:'internal'});assert.equal(created.httpStatus,201,JSON.stringify(created));
  assert.equal((await accept(db,created)).httpStatus,200);
  assert.equal((await db.prepare('SELECT COUNT(*) AS n FROM app_users WHERE lower(email)=lower(?)').bind(GUEST).first()).n,0);
  const first=await call(identity.onRequestGet,db,'/api/identity',{email:GUEST,companyId:'internal'});
  assert.equal(first.accessScope,'projects');assert.equal(first.role,'viewer');assert.deepEqual(first.projectGrants.map(row=>row.projectId),['P1']);
  const listing=await call(users.onRequestGet,db,'/api/users',{companyId:'internal'});
  assert.equal(listing.httpStatus,200);assert.equal(listing.users.find(row=>row.email===GUEST).accessScope,'projects');
  const updated=await call(users.onRequestPut,db,'/api/users',{companyId:'internal',method:'PUT',body:{email:GUEST,displayName:'Aangepaste gast',role:'viewer',accessScope:'projects'}});
  assert.equal(updated.httpStatus,200);assert.equal((await db.prepare('SELECT COUNT(*) AS n FROM app_users WHERE lower(email)=lower(?)').bind(GUEST).first()).n,0);
  const second=await call(identity.onRequestGet,db,'/api/identity',{email:GUEST,companyId:'internal'});assert.equal(second.accessScope,'projects');
});

test('internal active legacy roles are retained while disabled legacy users cannot accept project access',async t=>{
  const db=await fixture(t);
  await db.prepare("INSERT INTO app_users(email,display_name,role,active) VALUES(?,?,'admin',1),(?,?,'planner',1)").bind(OWNER,'Eigenaar',GUEST,'Planner').run();
  await syncInternalMembership(db,OWNER);await syncInternalMembership(db,GUEST);
  const source=await db.prepare('SELECT state_json FROM app_state WHERE tenant_id=?').bind(COMPANY).first();
  const internal=await readActiveState(scopedDatabase(db,'internal'));
  const saved=await writeStateCAS(scopedDatabase(db,'internal'),{state:JSON.parse(source.state_json),baseVersion:Number(internal.activeVersion??internal.version??0),email:OWNER});assert.notEqual(saved.conflict,true);
  const created=await invite(db,{}, {companyId:'internal'});assert.equal(created.httpStatus,201);
  const accepted=await accept(db,created);assert.equal(accepted.httpStatus,200);assert.equal(accepted.hasCompanyAccess,true);
  const current=await call(identity.onRequestGet,db,'/api/identity',{email:GUEST,companyId:'internal'});assert.equal(current.role,'planner');assert.equal(current.accessScope,'company');
  const another=await invite(db,{projectId:'P2'},{companyId:'internal'});
  await db.prepare('UPDATE app_users SET active=0 WHERE email=?').bind(GUEST).run();
  assert.equal((await accept(db,another)).code,'MEMBER_INACTIVE');
  assert.equal((await invite(db,{projectId:'P2'},{companyId:'internal'})).code,'MEMBER_INACTIVE');
});

test('company viewer with bounded project-manager grant cannot issue longer grants or enumerate company candidates',async t=>{
  const db=await fixture(t);
  await db.prepare("INSERT INTO cws_memberships(company_id,email,display_name,role) VALUES(?,?,?,'viewer')").bind(COMPANY,GUEST,'Bedrijfskijker').run();
  const until=new Date(Date.now()+4*86400000).toISOString();await grant(db,{projectRole:'manager',accessExpiresAt:until});
  const invited=await invite(db,{email:'colleague@example.test'},{email:GUEST});assert.equal(invited.invitation.accessExpiresAt,until);
  assert.equal((await invite(db,{email:'later@example.test',accessExpiresAt:new Date(Date.now()+8*86400000).toISOString()},{email:GUEST})).code,'PROJECT_GRANT_EXCEEDS_AUTHORITY');
  assert.deepEqual((await call(members.onRequestGet,db,'/api/project-members?projectId=P1',{email:GUEST})).candidates,[]);
});

test('company and department selection uses known same-company partner metadata only',async t=>{
  const db=await fixture(t);await grant(db,{externalCompany:'Montagebedrijf',scopeKind:'departments',departmentIds:['MONT']});
  await db.prepare("INSERT INTO cws_memberships(company_id,email,display_name,role) VALUES('other-company','hidden@example.test','Verborgen collega','viewer')").run();
  const listing=await call(members.onRequestGet,db,'/api/project-members?projectId=P1');
  const candidate=listing.candidates.find(row=>row.email===GUEST);assert.equal(candidate.externalCompany,'Montagebedrijf');assert.deepEqual(candidate.departmentIds,['MONT']);
  assert.ok(!JSON.stringify(listing).includes('hidden@example.test'));
});

test('concurrently shortened manager expiry cannot issue or accept access beyond its new end',async t=>{
  const db=await fixture(t),long=new Date(Date.now()+8*86400000).toISOString(),short=new Date(Date.now()+2*86400000).toISOString();
  await grant(db,{projectRole:'manager',accessExpiresAt:long});
  const created=await invite(db,{email:'colleague@example.test'},{email:GUEST});assert.equal(created.httpStatus,201);
  const batch=db.batch.bind(db);let intercept=true;
  db.batch=async statements=>{if(intercept){intercept=false;await db.prepare('UPDATE cws_project_members SET expires_at=? WHERE company_id=? AND email=?').bind(short,COMPANY,GUEST).run();}return batch(statements);};
  const accepted=await accept(db,created,'colleague@example.test');assert.equal(accepted.httpStatus,409);
  assert.equal((await db.prepare('SELECT COUNT(*) AS n FROM cws_memberships WHERE company_id=? AND email=?').bind(COMPANY,'colleague@example.test').first()).n,0);
});

test('loss of access immediately before acceptance leaves no membership, grant or marker',async t=>{
  for(const scope of ['invitation','subscription','trial','gantt']) {
    const db=await fixture(t),created=await invite(db),batch=db.batch.bind(db);let intercept=true;
    db.batch=async statements=>{
      if(intercept){intercept=false;
        if(scope==='invitation')await db.prepare("UPDATE cws_invitations SET access_expires_at='2001-01-01T00:00:00.000Z' WHERE id=?").bind(created.invitation.id).run();
        if(scope==='subscription')await db.prepare("UPDATE cws_companies SET billing_access_until='2001-01-01T00:00:00.000Z' WHERE id=?").bind(COMPANY).run();
        if(scope==='trial')await db.prepare("UPDATE cws_companies SET trial_enabled=1,trial_starts_at='2000-01-01T00:00:00.000Z',trial_ends_at='2001-01-01T00:00:00.000Z' WHERE id=?").bind(COMPANY).run();
        if(scope==='gantt')await db.prepare('UPDATE cws_companies SET module_ids_json=? WHERE id=?').bind('["projecten"]',COMPANY).run();
      }
      return batch(statements);
    };
    const accepted=await accept(db,created);assert.equal(accepted.httpStatus,409,scope+': '+JSON.stringify(accepted));
    assert.equal((await db.prepare('SELECT COUNT(*) AS n FROM cws_memberships WHERE company_id=? AND email=?').bind(COMPANY,GUEST).first()).n,0,scope);
    assert.equal((await db.prepare('SELECT COUNT(*) AS n FROM cws_project_members WHERE company_id=? AND email=?').bind(COMPANY,GUEST).first()).n,0,scope);
    assert.equal((await db.prepare('SELECT COUNT(*) AS n FROM cws_project_authority_checks').first()).n,0,scope);
    assert.equal((await db.prepare('SELECT status FROM cws_invitations WHERE id=?').bind(created.invitation.id).first()).status,'pending',scope);
  }
});

test('a project manager can accept an intentional self-downgrade atomically',async t=>{
  const db=await fixture(t);await grant(db,{projectRole:'manager'});
  const created=await invite(db,{projectRole:'viewer'},{email:GUEST});assert.equal(created.httpStatus,201);
  const accepted=await accept(db,created);assert.equal(accepted.httpStatus,200,JSON.stringify(accepted));
  assert.equal((await db.prepare('SELECT role FROM cws_project_members WHERE company_id=? AND project_id=? AND email=?').bind(COMPANY,'P1',GUEST).first()).role,'viewer');
  assert.equal((await db.prepare('SELECT status FROM cws_invitations WHERE id=?').bind(created.invitation.id).first()).status,'accepted');
  assert.equal((await db.prepare('SELECT COUNT(*) AS n FROM cws_project_authority_checks').first()).n,0);
});

test('invalid project identities, impossible dates and malformed invitation bodies fail before insertion',async t=>{
  const db=await fixture(t);
  assert.equal((await invite(db,{projectId:'__proto__'})).code,'PROJECT_NOT_FOUND');
  assert.equal((await invite(db,{accessExpiresAt:'2099-02-31'})).code,'PROJECT_EXPIRY_INVALID');
  assert.equal((await invite(db,{scopeKind:'departments',departmentIds:['UNKNOWN']})).code,'DEPARTMENT_SCOPE_INVALID');
  assert.equal((await call(invitations.onRequestPost,db,'/api/invitations',{method:'POST',body:null})).code,'BODY_INVALID');
  assert.equal((await db.prepare('SELECT COUNT(*) AS n FROM cws_invitations').first()).n,0);
});

test('access end date expires an invitation before its link and an expired organiser cannot grant guest access',async t=>{
  const db=await fixture(t),created=await invite(db);
  await db.prepare("UPDATE cws_invitations SET access_expires_at='2001-01-01T00:00:00.000Z' WHERE id=?").bind(created.invitation.id).run();
  const info=await call(invitations.onRequestGet,db,'/api/invitations?token='+token(created),{email:GUEST,companyId:''});assert.equal(info.expired,true);
  assert.equal((await accept(db,created)).code,'INVITATION_EXPIRED');
  const fresh=await invite(db);
  await db.prepare("UPDATE cws_companies SET billing_access_until='2001-01-01T00:00:00.000Z' WHERE id=?").bind(COMPANY).run();
  assert.equal((await accept(db,fresh)).code,'PROJECT_COMPANY_UNAVAILABLE');
  assert.equal((await db.prepare('SELECT COUNT(*) AS n FROM cws_memberships WHERE company_id=? AND email=?').bind(COMPANY,GUEST).first()).n,0);
});

test('expired access releases its pending seat even when the invitation link has not expired',async t=>{
  const db=await fixture(t);await db.prepare('UPDATE cws_companies SET seat_limit=2 WHERE id=?').bind(COMPANY).run();
  const created=await invite(db);assert.equal(created.httpStatus,201);
  await db.prepare("UPDATE cws_invitations SET access_expires_at='2001-01-01T00:00:00.000Z' WHERE id=?").bind(created.invitation.id).run();
  const listing=await call(members.onRequestGet,db,'/api/project-members?projectId=P1');assert.equal(listing.seats.pending,0);assert.equal(listing.seats.available,1);
  assert.equal((await invite(db,{email:'replacement@example.test'})).httpStatus,201);
});

test('extra project grant cannot bypass legacy whole-project write and revision handlers',async t=>{
  const db=await fixture(t);
  await db.prepare("INSERT INTO cws_memberships(company_id,email,display_name,role) VALUES(?,?,?,'viewer')").bind(COMPANY,GUEST,'Bedrijfskijker').run();
  await grant(db,{projectRole:'manager'});
  await grant(db,{email:'scoped@example.test',projectRole:'manager'});
  const before=await readActiveState(scopedDatabase(db,COMPANY));
  for(const email of [GUEST,'scoped@example.test']) {
    const gantt=await call(ganttSave.onRequestPost,db,'/api/gantt-save',{email,method:'POST',body:{projectId:'P2',baseVersion:before.version,model:{rows:[{id:'HACK',name:'Forbidden'}],sched:{}}}});assert.equal(gantt.httpStatus,403);
    const revision=await call(revisionSave.onRequestPost,db,'/api/revision-save',{email,method:'POST',body:{projectId:'P2',revision:{id:'FORBIDDEN',snapshot:{rows:[]}}}});assert.equal(revision.httpStatus,403);
    const removed=await call(revisionDelete.onRequestDelete,db,'/api/revision-delete?projectId=P2&revisionId=FORBIDDEN',{email,method:'DELETE'});assert.equal(removed.httpStatus,403);
  }
  const after=await readActiveState(scopedDatabase(db,COMPANY));assert.equal(after.version,before.version);assert.equal(after.raw,before.raw);
  assert.equal((await db.prepare('SELECT COUNT(*) AS n FROM app_revisions WHERE tenant_id=?').bind(COMPANY).first()).n,0);
});

for(const lang of ['nl','en','de'])test('project invitation mail communicates role and project in '+lang,async t=>{
  const db=await fixture(t),previous=globalThis.fetch;let message;
  t.after(()=>{globalThis.fetch=previous;});globalThis.fetch=async(_url,options)=>{message=JSON.parse(options.body);return Response.json({id:'test-message'});};
  const result=await invite(db,{projectRole:'member',scopeKind:'own'},{headers:{Cookie:'cws_company='+COMPANY+'; cws_language='+lang},env:{RESEND_API_KEY:'test-only-key',CWS_MAIL_FROM:'info@example.test'}});
  assert.equal(result.httpStatus,201);assert.equal(result.deliveryStatus,'sent');assert.match(message.subject,/Gedeelde planning/);
  assert.ok(message.text.includes('Update own tasks'),message.text);
  assert.ok(message.html.includes('lang="en"'));
});

test('shared projects portal follows the authenticated recipient and current revocation',async t=>{
  const {onRequestGet}=await import('../../../functions/api/shared-projects.js');
  const db=await fixture(t); await grant(db,{projectRole:'viewer'});
  const list=email=>call(onRequestGet,db,'/api/shared-projects',{email,companyId:''});
  const result=await list(GUEST);
  assert.equal(result.httpStatus,200);
  assert.deepEqual(result.projects.map(p=>[p.companyId,p.projectId]),[[COMPANY,'P1']]);
  assert.deepEqual((await list(OTHER)).projects,[]);
  await db.prepare('UPDATE cws_project_members SET active=0 WHERE company_id=? AND email=?').bind(COMPANY,GUEST).run();
  assert.deepEqual((await list(GUEST)).projects,[]);
});

test('resharing one frozen revision preserves original recipients, records each dispatch and verifies receipts',async t=>{
  const db=await fixture(t),dispatch=await import('../../../functions/api/revision-deliveries.js');
  const save=await call(revisionSave.onRequestPost,db,'/api/revision-save',{method:'POST',
    body:{projectId:'P1',revision:{id:'r-1',originalRecipients:[OWNER],snapshot:{rows:[{id:'one'}]}}}});
  assert.equal(save.httpStatus,200);
  const post=(body,email=OWNER)=>call(dispatch.onRequestPost,db,'/api/revision-deliveries',{method:'POST',body,email});
  const data={action:'share',projectId:'P1',revisionId:'r-1',recipient:GUEST,sendEmail:false,requestId:crypto.randomUUID()};
  assert.equal((await post(data)).httpStatus,409);
  await grant(db,{scopeKind:'project',projectRole:'viewer'});
  const first=await post(data);
  assert.equal(first.httpStatus,201,JSON.stringify(first));
  assert.equal(first.url,'https://app.example.test/revisie/?id='+first.delivery.id);
  assert.equal((await post(data)).delivery.id,first.delivery.id);
  const another=await post({...data,requestId:crypto.randomUUID()});
  assert.notEqual(another.delivery.id,first.delivery.id);
  const read=email=>call(dispatch.onRequestGet,db,'/api/revision-deliveries?id='+first.delivery.id,{email});
  assert.equal((await read(OTHER)).httpStatus,404);
  assert.equal((await read(GUEST)).delivery.acknowledgedAt,null);
  assert.deepEqual((await read(GUEST)).revision.snapshot.rows,[{id:'one'}]);
  const receipt=await post({action:'acknowledge',id:first.delivery.id},GUEST);
  assert.equal(receipt.httpStatus,200,JSON.stringify(receipt));assert.ok(receipt.acknowledgedAt);
  assert.equal((await post({action:'acknowledge',id:first.delivery.id},GUEST)).acknowledgedAt,receipt.acknowledgedAt);
  assert.equal((await post({action:'revoke',id:first.delivery.id})).httpStatus,200);
  assert.equal((await read(GUEST)).httpStatus,404);
  assert.equal((await db.prepare('SELECT count(*) n FROM app_revisions').first()).n,1);
  assert.deepEqual(JSON.parse((await db.prepare('SELECT original_recipients_json FROM app_revisions').first()).original_recipients_json),[OWNER]);
});

test('recipient sees the saved print selection while the project archive retains the full frozen model',async t=>{
  const db=await fixture(t),dispatch=await import('../../../functions/api/revision-deliveries.js');
  const revisions=await import('../../../functions/api/revisions.js');
  await grant(db,{scopeKind:'project',projectRole:'viewer'});
  const period={start:'2026-12-01',end:'2026-12-02'};
  const snapshot={
    project:{name:'North hall',internalNote:'internal-project-note'},
    projectDeptHours:[{hours:1000}],planningAssignments:[{name:'internal-assignment'}],
    rows:[
      {id:'phase',type:'summary',name:'Phase 1'},
      {id:'work',parent:'phase',title:'Lift',milestone:true,department:'STEEL',resourceId:'CREW',note:'internal-work-note'},
      {id:'next',name:'Next week',department:'STEEL',resourceId:'CREW'},
      {id:'other',name:'Other crew',department:'STEEL',resourceId:'OTHER'},
      {id:'heading',name:'Undated print heading'}
    ],
    sched:{work:{start:'2026-12-02',end:'2026-12-04',cost:1200},next:{start:'2026-12-08'},other:{start:'2026-12-01'}}
  };
  const printRows=[{id:'heading'},{id:'phase'},{id:'work',start:'2026-12-01',end:'2026-12-02',note:'internal-print-note'}];
  async function share(id,model,presentation){
    const saved=await call(revisionSave.onRequestPost,db,'/api/revision-save',{method:'POST',
      body:{projectId:'P1',revision:{id,snapshot:model,presentation}}});
    assert.equal(saved.httpStatus,200);
    const sent=await call(dispatch.onRequestPost,db,'/api/revision-deliveries',{method:'POST',
      body:{action:'share',projectId:'P1',revisionId:id,requestId:crypto.randomUUID(),recipient:GUEST,sendEmail:false}});
    assert.equal(sent.httpStatus,201);
    const read=await call(dispatch.onRequestGet,db,'/api/revision-deliveries?id='+sent.delivery.id,{email:GUEST});
    assert.equal(read.httpStatus,200);
    assert.deepEqual(Object.keys(read.delivery).sort(),['acknowledgedAt','createdBy','expiresAt','id','projectId']);
    return read.revision;
  }

  const presentation={period:{...period,note:'internal-period-note'},periodSelected:true,
    selection:['other'],filters:{department:'STEEL',resource:'CREW'},layout:{collapsed:['next']}};
  const printed=await share('printed',{...snapshot,printRows},presentation);
  const phase={id:'phase',name:'Phase 1',type:'summary'};
  const printedWork={id:'work',parent:'phase',title:'Lift',milestone:true,...period};
  assert.deepEqual(printed.snapshot,{project:{name:'North hall'},
    rows:[{id:'heading',name:'Undated print heading'},phase,printedWork],
    printRows:[{id:'heading'},{id:'phase'},{id:'work',...period}]});
  assert.deepEqual(printed.presentation,{period,periodSelected:true});
  const empty=await share('empty',{...snapshot,printRows:[]},presentation);
  assert.deepEqual(empty.snapshot.rows,[]);
  const legacy=await share('legacy',snapshot,presentation);
  assert.deepEqual(legacy.snapshot,{project:{name:'North hall'},rows:[phase,{...printedWork,start:'2026-12-02',end:'2026-12-04'}]});
  const historic=await share('historic',snapshot,{period});
  assert.deepEqual(historic.snapshot.rows.map(item=>item.id),['phase','work','next','other','heading']);
  const invalid=await share('invalid',snapshot,{periodSelected:true,period:{start:'invalid',end:period.end}});
  assert.deepEqual(invalid.snapshot.rows,[]);
  const styled=await share('styled',{...snapshot,rows:[
    {id:'phase',type:'summary',name:'Phase 1'},
    {id:'work',parent:'phase',name:'Lift',colorKey:'c3',barShape:'capsule',resourceId:'CREW',note:'internal'},
    {id:'legacy',name:'Paint',colorKey:'#abc',barShape:'rectangle'},
    {id:'invalid',name:'Test',colorKey:'url(/no)',barShape:'private'},
    {id:'other',name:'Unshared',colorKey:'c4'}
  ],sched:{work:{...period,workdays:2,cost:1200},legacy:{...period,workdays:3}},
  printRows:[{id:'phase'},{id:'work',...period},{id:'legacy',...period},{id:'invalid',...period}]},presentation);
  assert.deepEqual(styled.snapshot.rows,[phase,
    {id:'work',parent:'phase',name:'Lift',color:'#f59e0b',barShape:'capsule',workdays:2,...period},
    {id:'legacy',name:'Paint',color:'#abc',barShape:'rectangle',...period},
    {id:'invalid',name:'Test',...period}
  ]);
  const archive=await call(revisions.onRequestGet,db,'/api/revisions?projectId=P1');
  const original=archive.revisions.find(item=>item.id==='printed');
  assert.deepEqual(original.snapshot.rows,snapshot.rows);
  assert.deepEqual(original.snapshot.printRows,printRows);
  assert.deepEqual(original.snapshot.sched,snapshot.sched);
  assert.deepEqual(original.presentation,presentation);
});

test('Gantt invitation freezes printable cells, calendar and logo while keeping private records and task-only revisions isolated',async t=>{
  const db=await fixture(t),dispatch=await import('../../../functions/api/revision-deliveries.js');
  await grant(db);
  const start='2026-12-01',end='2026-12-03',period={start,end};
  const presentation={period,periodSelected:true,layout:{showDependencies:true,zoom:'week',collapsed:['private-task']}};
  const logo='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M/wHwAF/gL+3fGN9QAAAABJRU5ErkJggg==';
  const printView={version:1,companyName:'Published company',logo,internalLogo:true,
    nonWorkingDates:['2026-01-01',end,'invalid'],privateNote:'private-branding'};
  const snapshot={
    project:{name:'North hall',client:'Published client',contact:'private-contact'},
    calendar:{overrides:{[end]:true},reason:'private-holiday'},visibleColumns:['hours','why'],
    barLabels:{before:['resource'],inside:['duration'],after:['name']},
    printView,
    rows:[{id:'P',type:'summary',name:'Phase 1'},
      {id:'A',name:'Lift',level:1,department:'STEEL',resourceId:'EMP',resourceName:'Previous name',why:'private-reason'},
      {id:'B',name:'Finish',milestone:true,parent:'P',predecessor:'AFS+2;private-taskSS',employeeIds:['private-member']},
      {id:'private-task',name:'private-task-name',department:'private-dept',resourceId:'private-person'}],
    printRows:[{id:'P',...period,no:'1',level:0},
      {id:'A',...period,no:'1.1',level:1,parent:'P',department:'Published department',resource:'Published name',
        workdays:2,color:'#abcdef',critical:true,baselineStart:start,baselineEnd:end,labels:{after:'private-note'}},
      {id:'B',start:end,end,no:'1.2',level:1,parent:'P',department:'private@example.test',resource:'private@example.test'}]
  };
  async function publish(id,model,settings=presentation,pdf=false){
    const archive=pdf?{archivePdf:{sequence:1,name:'Gantt.pdf',base64:btoa('%PDF-1.7\n%%EOF')}}:{};
    const save=await call(revisionSave.onRequestPost,db,'/api/revision-save',{method:'POST',
      headers:pdf?{'X-CWS-Revision-Pdf':'1'}:{},body:{projectId:'P1',revision:{id,snapshot:model,presentation:settings},...archive}});
    assert.equal(save.httpStatus,200,JSON.stringify(save));
    const sent=await call(dispatch.onRequestPost,db,'/api/revision-deliveries',{method:'POST',
      body:{action:'share',projectId:'P1',revisionId:id,requestId:crypto.randomUUID(),recipient:GUEST,sendEmail:false}});
    assert.equal(sent.httpStatus,201);
    const url='/api/revision-deliveries?id='+sent.delivery.id;
    assert.equal((await call(dispatch.onRequestGet,db,url,{email:OTHER})).httpStatus,404);
    const read=await call(dispatch.onRequestGet,db,url,{email:GUEST});
    assert.equal(read.httpStatus,200);
    assert.doesNotMatch(JSON.stringify(read.revision),/private-|private@|EMP|Projectmedewerker/);
    return read.revision;
  }
  const previous=await publish('previous',{...snapshot,printView:undefined,
    printRows:snapshot.printRows.map(({id,start,end})=>({id,start,end}))},presentation,true);
  assert.equal(previous.snapshot.rows[1].resource,'Previous name');
  assert.equal(previous.snapshot.rows[1].department,'STEEL');
  assert.equal(previous.snapshot.logo,undefined);
  assert.ok(previous.snapshot.nonWorkingDates.includes(end));
  const current=await publish('saved-first',snapshot);
  assert.equal(current.hasPdf,false);
  assert.deepEqual(current.presentation,{period,periodSelected:true,layout:{showDependencies:true,zoom:'week'}});
  const data=current.snapshot;
  assert.deepEqual(data.project,{name:'North hall',client:'Published client'});
  assert.equal(data.companyName,'Published company');assert.equal(data.logo,logo);assert.equal(data.internalLogo,false);
  assert.deepEqual(data.nonWorkingDates,[end]);
  assert.deepEqual(data.dependencies,[{from:'A',to:'B',type:'FS',lag:2}]);
  assert.deepEqual(data.rows.map(row=>row.id),['P','A','B']);
  assert.deepEqual(data.rows[1],{id:'A',name:'Lift',...period,no:'1.1',level:1,parent:'P',department:'Published department',
    resource:'Published name',workdays:2,critical:true,baselineStart:start,baselineEnd:end,color:'#abcdef',
    labels:{before:'Published name',inside:'2 d',after:'Lift'}});
  assert.equal(data.rows[2].milestone,true);assert.equal(data.rows[2].resource,undefined);
  const stripped=await publish('sanitized',{...snapshot,barLabels:{before:['why'],inside:['hours'],after:['feedback']},
    printView:{version:1,logo:'https://private-url.test/logo.svg'}});
  assert.equal(stripped.snapshot.logo,undefined);
  assert.deepEqual(stripped.snapshot.rows[1].labels,data.rows[1].labels);
  const only=await publish('selected',{...snapshot,printRows:[snapshot.printRows[1]]},
    {...presentation,shareScope:'selected-tasks-v1',selection:['A']});
  assert.deepEqual(only.snapshot,{project:{name:'North hall'},rows:[{id:'A',name:'Lift',...period}],printRows:[{id:'A',...period}]});
});

test('revision PDF keeps original bytes and requires current recipient access',async t=>{
  const db=await fixture(t);
  const files=await import('../../../functions/api/files.js');
  const dispatch=await import('../../../functions/api/revision-deliveries.js');
  const pdf='%PDF-1.7\n1 0 obj\n<< /Type /Catalog >>\nendobj\n%%EOF';
  const file=await call(files.onRequestPost,db,'/api/files?name=plan.pdf&category=planning&projectId=P1',{method:'POST',headers:{'Content-Type':'application/pdf'},body:pdf});
  assert.equal(file.httpStatus,201,JSON.stringify(file));
  const pdfFileId=file.file.id;
  const save=(projectId,id)=>call(revisionSave.onRequestPost,db,'/api/revision-save',{method:'POST',body:{projectId,revision:{id,pdfFileId,snapshot:{rows:[]}}}});
  assert.equal((await save('P2','wrong-project')).httpStatus,409);
  assert.equal((await save('P1','original')).httpStatus,200);
  assert.equal((await save('P1','original')).replayed,true);
  const removed=await call(files.onRequestDelete,db,'/api/files?id='+pdfFileId,{method:'DELETE'});
  assert.equal(removed.httpStatus,409);
  await assert.rejects(db.prepare('DELETE FROM cws_file_chunks WHERE file_id=?').bind(pdfFileId).run(),/REVISION_PDF_IMMUTABLE/);
  await grant(db,{scopeKind:'project',projectRole:'viewer'});
  const send=await call(dispatch.onRequestPost,db,'/api/revision-deliveries',{method:'POST',body:{action:'share',projectId:'P1',revisionId:'original',recipient:GUEST,sendEmail:false,requestId:crypto.randomUUID()}});
  assert.equal(send.httpStatus,201,JSON.stringify(send));
  const url='/api/revision-deliveries?id='+send.delivery.id+'&format=pdf';
  const response=await dispatch.onRequestGet(ctx(db,url,{email:GUEST}));
  assert.equal(response.status,200);assert.equal(response.headers.get('Content-Type'),'application/pdf');
  assert.deepEqual(new Uint8Array(await response.arrayBuffer()),new TextEncoder().encode(pdf));
  assert.equal((await dispatch.onRequestGet(ctx(db,url,{email:OTHER}))).status,404);
  await db.prepare('UPDATE cws_project_members SET active=0 WHERE company_id=? AND email=?').bind(COMPANY,GUEST).run();
  assert.equal((await dispatch.onRequestGet(ctx(db,url,{email:GUEST}))).status,404);
});

test('revision comparison follows the preceding project sequence and reports edits, moves and filters',async t=>{
  const db=await fixture(t),{onRequestGet}=await import('../../../functions/api/revisions.js');
  const save=(id,rows,presentation,projectId='P1')=>call(revisionSave.onRequestPost,db,'/api/revision-save',{method:'POST',
    body:{projectId,revision:{id,snapshot:{rows},presentation}}});
  await save('a',[{id:'one',hours:2},{id:'two'},{id:'old'}],{filter:'old'});
  await save('other',[{id:'private'}],{},'P2');
  await save('b',[{id:'two'},{hours:3,id:'one'},{id:'new'}],{filter:'new'});
  const path='/api/revisions?projectId=P1&changesFor=b';
  const read=await call(onRequestGet,db,path);
  assert.equal(read.httpStatus,200);
  assert.equal(read.changes.previousId,'a');
  assert.deepEqual(read.changes.rows,{added:['new'],removed:['old'],edited:[{id:'one',fields:['hours']}],reordered:true});
  assert.deepEqual(read.changes.presentationFields,['filter']);
  await grant(db,{scopeKind:'own',projectRole:'viewer'});
  assert.equal((await call(onRequestGet,db,path,{email:GUEST})).httpStatus,403);
});

async function revisionMailFixture(t) {
  const db=await fixture(t);
  await grant(db,{scopeKind:'project',projectRole:'viewer'});
  const saved=await call(revisionSave.onRequestPost,db,'/api/revision-save',{method:'POST',
    body:{projectId:'P1',revision:{id:'outbox-test',snapshot:{rows:[{id:'one'}]}}}});
  assert.equal(saved.httpStatus,200);
  const api=await import('../../../functions/api/revision-deliveries.js');
  const {default:worker}=await import('../../../workers/mail-relay/index.mjs');
  const sent=[];
  let response='reject';
  const native={async send(message){
    sent.push(message);
    if(response==='uncertain')throw new Error('test transport interruption');
    if(response==='reject')throw Object.assign(new Error('temporary rejection'),{code:'E_RATE_LIMIT_EXCEEDED'});
    return {messageId:'mail-'+sent.length};
  }};
  const env={CWS_MAIL_PROVIDER:'cloudflare-worker',CWS_MAILER:{fetch:req=>worker.fetch(req,{EMAIL:native})}};
  const post=(body,options={})=>call(api.onRequestPost,db,'/api/revision-deliveries',{method:'POST',env,...options,body});
  const data={action:'share',projectId:'P1',revisionId:'outbox-test',recipient:GUEST,sendEmail:true,requestId:crypto.randomUUID()};
  const cron=()=>worker.scheduled({},{DB:db,CWS_APP_URL:'https://app.example.test',EMAIL:native});
  const advance=id=>db.prepare("UPDATE cws_revision_dispatch SET mail_next_attempt_at='2020-01-01T00:00:00.000Z' WHERE id=? AND mail_next_attempt_at IS NOT NULL").bind(id).run();
  const status=id=>db.prepare('SELECT * FROM cws_revision_dispatch WHERE id=?').bind(id).first();
  return {db,sent,post,data,cron,advance,status,respond(value){response=value;}};
}

test('rejected revision mail respects backoff and concurrent cron, sender retry and share replays send once',async t=>{
  const f=await revisionMailFixture(t), first=await f.post(f.data);
  assert.equal(first.httpStatus,201,JSON.stringify(first));
  assert.equal(first.delivery.mailStatus,'failed');
  assert.equal(first.delivery.mailAttempts,1);
  assert.ok(first.delivery.nextMailAttemptAt);
  assert.equal(f.sent.length,1);
  assert.equal((await f.post(f.data)).delivery.id,first.delivery.id);
  await f.cron();
  assert.equal(f.sent.length,1);
  const id=first.delivery.id, retry={action:'retryEmail',id,mailAttempts:1,recipient:OTHER};
  assert.equal((await f.post(retry,{email:OTHER,companyId:'other-company'})).httpStatus,404);
  assert.equal((await f.post(retry,{email:GUEST})).httpStatus,403);
  f.respond('accept');
  await f.advance(id);
  await Promise.all([f.cron(),f.post(retry),f.cron(),f.post(f.data)]);
  assert.equal(f.sent.length,2);
  assert.ok(f.sent.every(message=>message.to===GUEST&&message.text.includes(first.url)));
  const row=await f.status(id);
  assert.equal(row.mail_status,'sent');
  assert.equal(row.mail_attempts,2);
  assert.equal(row.mail_next_attempt_at,null);
  assert.equal(row.provider_id,'mail-2');
  assert.equal(row.acknowledged_at,null);
  assert.equal((await f.post(retry)).httpStatus,409);
  await f.cron();
  assert.equal(f.sent.length,2);
});

test('retry claims cannot deliver to a revoked reader, expired link or disabled sender',async t=>{
  const f=await revisionMailFixture(t);
  await f.db.prepare("INSERT INTO cws_memberships(company_id,email,display_name,role,active) VALUES(?,?,?,'admin',1)")
    .bind(COMPANY,'second-admin@example.test','Second admin').run();
  for(const reason of ['reader','expired','sender','revoked']){
    const first=await f.post({...f.data,requestId:crypto.randomUUID()});
    const id=first.delivery.id;
    await f.advance(id);
    const count=f.sent.length;
    if(reason==='reader')await f.db.prepare('UPDATE cws_project_members SET active=0 WHERE email=?').bind(GUEST).run();
    if(reason==='expired')await f.db.prepare("UPDATE cws_revision_dispatch SET expires_at='2020-01-01' WHERE id=?").bind(id).run();
    if(reason==='sender')await f.db.prepare('UPDATE cws_memberships SET active=0 WHERE company_id=? AND email=?').bind(COMPANY,OWNER).run();
    if(reason==='revoked')assert.equal((await f.post({action:'revoke',id})).httpStatus,200);
    await f.cron();
    assert.equal(f.sent.length,count);
    assert.ok([403,404].includes((await f.post({action:'retryEmail',id,mailAttempts:1})).httpStatus));
    if(reason==='reader')await f.db.prepare('UPDATE cws_project_members SET active=1 WHERE email=?').bind(GUEST).run();
    if(reason==='sender')await f.db.prepare('UPDATE cws_memberships SET active=1 WHERE company_id=? AND email=?').bind(COMPANY,OWNER).run();
    await f.post({action:'revoke',id});
  }
});

test('cron recovers unclaimed revision mail, preserves uncertainty and leaves pre-migration sends untouched',async t=>{
  const f=await revisionMailFixture(t);
  f.respond('uncertain');
  const first=await f.post(f.data),id=first.delivery.id;
  assert.equal(first.delivery.mailStatus,'sending');
  assert.equal(first.delivery.nextMailAttemptAt,null);
  assert.equal((await f.status(id)).mail_error_code,'ACCEPTANCE_UNCERTAIN');
  await f.post(f.data);
  assert.equal((await f.post({action:'retryEmail',id,mailAttempts:1})).httpStatus,409);
  f.respond('accept');
  // Simulate process loss immediately after a dispatch row committed and a
  // legacy sending row restored from before the outbox migration.
  for(const [newId,due] of [['pending-record','2020-01-01'],['legacy-record',null],['copy-link-only',null]]){
    const notify=newId==='copy-link-only'?0:1;
    await f.db.prepare(`INSERT INTO cws_revision_dispatch
      (id,company_id,project_id,revision_id,request_id,actor,recipient,created_at,expires_at,notify,mail_status,mail_next_attempt_at)
      SELECT ?,company_id,project_id,revision_id,?,actor,recipient,created_at,expires_at,?,?,?
      FROM cws_revision_dispatch WHERE id=?`).bind(newId,newId,notify,notify?'sending':'not_requested',due,id).run();
  }
  await Promise.all([f.cron(),f.cron()]);
  assert.equal(f.sent.length,2);
  assert.equal((await f.status('pending-record')).mail_status,'sent');
  assert.equal((await f.status('legacy-record')).mail_attempts,0);
  assert.equal((await f.status('copy-link-only')).mail_attempts,0);
  assert.equal((await f.status(id)).mail_attempts,1);
});

test('revision retry uses the last visible attempt and stops scheduling after five automatic retries',async t=>{
  const f=await revisionMailFixture(t);
  const first=await f.post(f.data),id=first.delivery.id;
  const manual={action:'retryEmail',id,mailAttempts:1};
  assert.equal((await f.post(manual)).delivery.mailAttempts,2);
  assert.equal((await f.post(manual)).httpStatus,409);
  for(let attempts=2;attempts<6;attempts++){
    await f.advance(id);
    await f.cron();
  }
  assert.equal(f.sent.length,6);
  assert.equal((await f.status(id)).mail_next_attempt_at,null);
  await f.cron();
  assert.equal(f.sent.length,6);
  f.respond('accept');
  assert.equal((await f.post({...manual,mailAttempts:6})).delivery.mailStatus,'sent');
});

test('revision history offers retry to the original authorized sender only and removes stale actions',async t=>{
  const f=await revisionMailFixture(t);
  const api=await import('../../../functions/api/revision-deliveries.js');
  const first=await f.post(f.data),id=first.delivery.id;
  const list=async(email=OWNER)=>{
    const response=await call(api.onRequestGet,f.db,'/api/revision-deliveries?projectId=P1&revisionId=outbox-test',{email});
    assert.equal(response.httpStatus,200);
    return response.deliveries.find(delivery=>delivery.id===id);
  };
  assert.equal((await list()).url,first.url);
  assert.equal((await list()).canRetryEmail,true);
  assert.equal((await list()).canRevoke,true);
  await f.db.prepare("INSERT INTO cws_memberships(company_id,email,display_name,role,active) VALUES(?,?,?,'planner',1)")
    .bind(COMPANY,OTHER,'Andere planner').run();
  assert.equal((await list(OTHER)).canRetryEmail,false);
  assert.equal((await list(OTHER)).canRevoke,true);
  await f.db.prepare('UPDATE cws_project_members SET active=0 WHERE email=?').bind(GUEST).run();
  assert.equal((await list()).canRetryEmail,false);
  assert.equal((await list()).url,null);
  assert.equal((await list()).nextMailAttemptAt,null);
  assert.equal((await f.post({action:'revoke',id})).httpStatus,200);
  assert.equal((await list()).canRevoke,false);
});

test('partial membership edits preserve existing scope and expiry and cannot replay a stale form',async t=>{
  const db=await fixture(t);
  const end='2099-01-02T10:00:00.000Z';
  await grant(db,{projectRole:'member',scopeKind:'departments',departmentIds:['MONT'],accessExpiresAt:end});
  const edit=body=>call(members.onRequestPost,db,'/api/project-members',{method:'POST',
    body:{action:'update',projectId:'P1',email:GUEST,...body}});
  const result=await edit({displayName:'Montage medewerker'});
  assert.equal(result.httpStatus,200);
  assert.equal(result.member.role,'member');
  assert.equal(result.member.scopeKind,'departments');
  assert.deepEqual(result.member.departmentIds,['MONT']);
  assert.equal(result.member.expiresAt,end);
  const stale=await edit({expectedUpdatedAt:'2026-01-01T00:00:00.000Z',scopeKind:'project',role:'manager'});
  assert.equal(stale.httpStatus,409);
  assert.equal(stale.code,'PROJECT_GRANT_CHANGED');
  for(const field of [{scopeKind:''},{scopeKind:null},{taskIds:['T1']},{phaseIds:['phase']},{commentsOnly:true},{canForward:true}]){
    assert.equal((await edit(field)).httpStatus,400);
  }
  const fresh=await edit({expectedUpdatedAt:result.member.updatedAt,role:'viewer'});
  assert.equal(fresh.httpStatus,200);
  assert.equal(fresh.member.scopeKind,'departments');
  assert.equal(fresh.member.expiresAt,end);
  assert.deepEqual(fresh.member.departmentIds,['MONT']);
  const denied=await invite(db,{email:'new@example.test',phaseIds:['phase-1']});
  assert.equal(denied.httpStatus,400);
  assert.equal(db.sqlite.prepare("SELECT COUNT(*) n FROM cws_invitations WHERE email='new@example.test'").get().n,0);
});

test('shared projects require an enabled destination and cannot be opened through a support session',async t=>{
  const {onRequestGet}=await import('../../../functions/api/shared-projects.js');
  const db=await fixture(t),{created}=await grant(db);
  await grant(db,{email:OWNER});
  const list=()=>call(onRequestGet,db,'/api/shared-projects',{email:GUEST,companyId:''});
  assert.equal((await list()).projects[0].app,'gantt');
  const modules=db.sqlite.prepare('UPDATE cws_companies SET module_ids_json=? WHERE id=?');
  modules.run('["projecten"]',COMPANY);
  assert.deepEqual((await list()).projects,[]);
  assert.deepEqual((await call(identity.onRequestGet,db,'/api/identity',{email:GUEST})).moduleIds,[]);
  const reopened=await call(invitations.onRequestGet,db,'/api/invitations?token='+token(created),{email:GUEST,companyId:''});
  assert.equal(reopened.sharedProject,undefined);assert.equal(reopened.project,null);
  assert.equal((await call(onRequestGet,db,'/api/shared-projects',{email:OWNER})).projects[0].app,'projecten');
  modules.run('["capaciteit"]',COMPANY);
  assert.deepEqual((await list()).projects,[]);
  modules.run('["*"]',COMPANY);
  db.sqlite.exec(`INSERT INTO cws_support_consents(id,company_id,granted_by,reason,expires_at)
    VALUES('consent','${COMPANY}','${OWNER}','Support','2099-01-01');
    INSERT INTO cws_support_sessions(id,company_id,consent_id,actor_email,reason,expires_at)
    VALUES('support','${COMPANY}','consent','${GUEST}','Support','2099-01-01');`);
  const result=await call(onRequestGet,db,'/api/shared-projects',{email:GUEST,companyId:'',
    headers:{Cookie:'cws_support=support'},env:{CWS_PLATFORM_ADMIN_EMAILS:GUEST}});
  assert.equal(result.httpStatus,403);
  assert.equal(result.projects,undefined);
});

test('revision preferences are explicit, scoped and idempotent and forwarding grants no new access',async t=>{
  const f=await revisionMailFixture(t),{db}=f;
  f.respond('ok');
  const target='second@example.test';
  await grant(db,{email:target});
  await grant(db,{email:'limited@example.test',scopeKind:'own'});
  const api=await import('../../../functions/api/revision-deliveries.js');
  const read=(id,email)=>call(api.onRequestGet,db,'/api/revision-deliveries?id='+id,{email});
  const update=async(email,options,actor=OWNER)=>{
    const row=await db.prepare("SELECT updated_at FROM cws_project_members WHERE email=? AND project_id='P1'").bind(email).first();
    return call(members.onRequestPost,db,'/api/project-members',{email:actor,method:'POST',
      body:{action:'update',email,projectId:'P1',expectedUpdatedAt:row.updated_at,...options}});
  };
  const enabled={revisionForward:true,revisionUpdates:true};
  const save=(id,extra={})=>call(revisionSave.onRequestPost,db,'/api/revision-save',{method:'POST',
    body:{projectId:'P1',revision:{id,snapshot:{rows:[]},...extra}}});
  const rows=async()=> (await db.prepare('SELECT * FROM cws_revision_dispatch WHERE automatic=1').all()).results;
  assert.equal((await rows()).length,0);
  assert.equal((await update(GUEST,enabled,GUEST)).httpStatus,403);
  assert.equal((await update('limited@example.test',enabled)).httpStatus,400);
  const configured=await update(GUEST,enabled);
  assert.equal(configured.httpStatus,200,JSON.stringify(configured));
  assert.equal((await save('draft',{status:'Concept'})).httpStatus,200);
  assert.equal((await save('published')).httpStatus,200);
  assert.equal((await save('published')).replayed,true);
  assert.equal((await rows()).length,1);
  const [original]=await rows();
  assert.equal(original.recipient,GUEST);
  // The SQL trigger and Node sample separate clocks. Check that the job is due
  // on creation, then run the test worker no earlier than the scheduled instant.
  assert.equal(original.mail_next_attempt_at,original.created_at);
  const untilDue=Date.parse(original.mail_next_attempt_at)-Date.now();
  assert.ok(Number.isFinite(untilDue) && untilDue<=100,'automatic revision should be due immediately');
  if(untilDue>=0)await new Promise(resolve=>setTimeout(resolve,untilDue+1));
  await f.cron();await f.cron();assert.equal(f.sent.length,1);
  assert.equal((await read(original.id,GUEST)).delivery.canForward,true);
  const forward=(recipient,id=original.id,email=GUEST)=>f.post({action:'forward',id,recipient,sendEmail:true},{email});
  for(const recipient of [OTHER,GUEST,'limited@example.test','unknown@example.test'])
    assert.equal((await forward(recipient)).httpStatus,404);
  assert.equal((await forward(target,original.id,target)).httpStatus,404);
  const sent=await forward(target);
  assert.equal(sent.httpStatus,201,JSON.stringify(sent));
  assert.equal((await forward(target)).httpStatus,404);
  assert.equal(f.sent.length,2);
  const child=await db.prepare('SELECT * FROM cws_revision_dispatch WHERE source_dispatch=?').bind(original.id).first();
  assert.equal(child.forwarded_by,GUEST);
  assert.ok(child.expires_at<=original.expires_at);
  assert.equal((await read(child.id,target)).delivery.canForward,undefined);
  assert.equal((await read(child.id,GUEST)).httpStatus,404);
  assert.equal((await forward(GUEST,child.id,target)).httpStatus,404);
  assert.equal((await update(GUEST,{revisionUpdates:false,revisionForward:false})).httpStatus,200);
  assert.equal((await read(child.id,target)).httpStatus,404);
  assert.equal((await read(original.id,GUEST)).delivery.canForward,undefined);
  await save('after-opt-out');await f.cron();assert.equal(f.sent.length,2);
  await update(GUEST,enabled);await save('before-revoke');
  await update(GUEST,{scopeKind:'own'});await f.cron();assert.equal(f.sent.length,2);
  const member=await db.prepare('SELECT * FROM cws_project_members WHERE email=?').bind(GUEST).first();
  assert.equal(member.revision_forward+member.revision_updates,0);
});

test('planning access directory is administrator-only, tenant-scoped and excludes revoked and expired grants',async t=>{
  const db=await fixture(t);
  await grant(db,{scopeKind:'departments',departmentIds:['MONT']});
  const read=options=>call(users.onRequestGet,db,'/api/users?access=planning',options);
  const {access}=await read();
  assert.deepEqual(access.projects.map(p=>p.id),['P1','P2']);
  assert.deepEqual(access.grants,[{email:GUEST,projectId:'P1',role:'viewer',scopeKind:'departments',departmentIds:['MONT'],expiresAt:null}]);
  assert.equal((await read({email:GUEST})).httpStatus,403);
  const other=await read({email:OTHER,companyId:'other-company'});
  assert.deepEqual(other.access.grants,[]);
  assert.deepEqual(other.access.projects,[]);
  for(const sql of ["expires_at='2020-01-01T00:00:00Z'","expires_at=NULL,active=0"]){
    await db.exec('UPDATE cws_project_members SET '+sql);
    assert.deepEqual((await read()).access.grants,[]);
  }
});

test('R04 overview counts only paid company identities and lists current read-only board shares without crossing tenants',async t=>{
  const db=await fixture(t);
  await db.prepare('UPDATE cws_companies SET seat_limit=5 WHERE id=?').bind(COMPANY).run();
  await grant(db,{scopeKind:'project'});
  const pending=await call(invitations.onRequestPost,db,'/api/invitations',{method:'POST',body:{email:'paid@example.test',displayName:'Paid',role:'viewer'}});
  assert.equal(pending.httpStatus,201);
  for(const [id,version,name] of [['B',1,'Oud bord'],['B',2,'Actueel bord']]){
    await db.prepare(`INSERT INTO cws_planboard_versions(company_id,board_id,version,request_id,request_hash,operation,name,locked,document_json,undo_json,redo_json,created_at,created_by)
      VALUES(?,?,?,?,?,'save',?,0,'{}','[]','[]',CURRENT_TIMESTAMP,?)`).bind(COMPANY,id,version,'test'+version,'hash',name,OWNER).run();
  }
  await db.prepare('INSERT INTO cws_planboard_guest_views(company_id,board_id,email,granted_by) VALUES(?,?,?,?)').bind(COMPANY,'B',GUEST,OWNER).run();
  const read=opts=>call(users.onRequestGet,db,'/api/users?access=planning',opts);
  const own=await read();assert.equal(own.httpStatus,200,JSON.stringify(own));
  assert.deepEqual(own.access.seats,{limit:5,active:1,pending:1,available:3});
  assert.deepEqual(own.access.boards,[{email:GUEST,boardId:'B',name:'Actueel bord'}]);
  assert.deepEqual(own.access.projectModules,['gantt']);
  assert.equal((await read({email:GUEST})).httpStatus,403);
  const other=await read({email:OTHER,companyId:'other-company'});
  assert.deepEqual(other.access.boards,[]);
  await db.prepare("UPDATE cws_companies SET module_ids_json='[\"gantt\"]' WHERE id=?").bind(COMPANY).run();
  assert.deepEqual((await read()).access.boards,[]);
  await db.prepare("UPDATE cws_companies SET module_ids_json='[\"*\"]' WHERE id=?").bind(COMPANY).run();
  await db.prepare("UPDATE cws_project_members SET active=0 WHERE company_id=? AND email=?").bind(COMPANY,GUEST).run();
  assert.deepEqual((await read()).access.boards,[]);
});

test('R04 multi-project assignment adds only new grants for existing active users, atomically and without invitations',async t=>{
  const db=await fixture(t);
  const target='existing@example.test';
  await db.prepare("INSERT INTO cws_memberships(company_id,email,display_name,role,active,access_scope) VALUES(?,?,?,'viewer',1,'projects')").bind(COMPANY,target,'Existing partner').run();
  const post=(body,options={})=>call(users.onRequestPost,db,'/api/users',{method:'POST',...options,body:{action:'assignProjects',email:target,projectRole:'member',scopeKind:'own',projectIds:['P1','P2'],...body}});
  assert.equal((await post({email:OTHER})).httpStatus,403);
  assert.equal((await post({}, {email:OTHER,companyId:'other-company'})).httpStatus,403);
  const created=await post({});assert.equal(created.httpStatus,201,JSON.stringify(created));
  assert.deepEqual(created.projectIds,['P1','P2']);
  const rows=db.sqlite.prepare('SELECT project_id,role,scope_kind FROM cws_project_members WHERE email=? ORDER BY project_id').all(target);
  assert.deepEqual(rows.map(row=>({...row})),[{project_id:'P1',role:'member',scope_kind:'own'},{project_id:'P2',role:'member',scope_kind:'own'}]);
  assert.equal(db.sqlite.prepare("SELECT COUNT(*) AS n FROM cws_invitations WHERE email=?").get(target).n,0);
  assert.equal(db.sqlite.prepare("SELECT COUNT(*) AS n FROM audit_log WHERE tenant_id=? AND action='project_access_assigned'").get(COMPANY).n,2);
  assert.equal((await post({projectRole:'manager',scopeKind:'project'})).httpStatus,409);
  const target2='partially-assigned@example.test';
  await grant(db,{email:target2,projectId:'P2'});
  const conflict=await post({email:target2});assert.equal(conflict.httpStatus,409);
  assert.equal(db.sqlite.prepare('SELECT COUNT(*) AS n FROM cws_project_members WHERE email=? AND project_id=?').get(target2,'P1').n,0);
  assert.equal((await post({email:target2},{email:target2})).httpStatus,403);
  const target3='pending-grant@example.test';
  await db.prepare("INSERT INTO cws_memberships(company_id,email,display_name,role,active,access_scope) VALUES(?,?,?,'viewer',1,'projects')").bind(COMPANY,target3,'Pending partner').run();
  const waiting=await invite(db,{email:target3,projectId:'P2'});assert.equal(waiting.httpStatus,201);
  assert.equal((await post({email:target3})).httpStatus,409);
  assert.equal(db.sqlite.prepare("SELECT status FROM cws_invitations WHERE id=?").get(waiting.invitation.id).status,'pending');
  assert.equal(db.sqlite.prepare('SELECT COUNT(*) AS n FROM cws_project_members WHERE email=?').get(target3).n,0);
  const target4='concurrent-disabled@example.test';
  await db.prepare("INSERT INTO cws_memberships(company_id,email,display_name,role,active,access_scope) VALUES(?,?,?,'viewer',1,'projects')").bind(COMPANY,target4,'Disabled during assignment').run();
  const batch=db.batch.bind(db);let intercept=true;
  db.batch=async stmts=>{if(intercept){intercept=false;await db.prepare("UPDATE cws_memberships SET active=0 WHERE company_id=? AND email=?").bind(COMPANY,target4).run();}return batch(stmts);};
  assert.equal((await post({email:target4})).httpStatus,409);
  assert.equal(db.sqlite.prepare('SELECT COUNT(*) AS n FROM cws_project_members WHERE email=?').get(target4).n,0);
  const listed=await call(users.onRequestGet,db,'/api/users?access=planning');
  assert.ok(listed.access.occupied.some(row=>row.email===target2&&row.projectId==='P2'));
});

test('R05 module restrictions limit existing company/project roles without changing company membership',async t=>{
  const db=await fixture(t); await grant(db,{projectRole:'planner'});
  const send=(body,options={})=>call(users.onRequestPost,db,'/api/users',{method:'POST',...options,body:{action:'saveModuleRights',email:GUEST,expectedRights:{},...body}});
  const denied=await send({moduleRights:{gantt:'none'}},{email:GUEST});assert.equal(denied.httpStatus,403);
  const admin=await send({email:OWNER,moduleRights:{gantt:'none'}});assert.equal(admin.httpStatus,403);
  const saved=await send({moduleRights:{gantt:'none'}});assert.ok(saved.httpStatus<300,JSON.stringify(saved));
  const current=await call(identity.onRequestGet,db,'/api/identity',{email:GUEST});assert.ok(!current.moduleIds.includes('gantt'));assert.equal(current.moduleRights.gantt,'none');
  assert.equal((await call(ganttSave.onRequestPost,db,'/api/gantt-save',{email:GUEST,method:'POST',body:{}})).httpStatus,403);
  assert.equal((await send({moduleRights:{gantt:'edit'}})).httpStatus,409);
  const view=await send({expectedRights:{gantt:'none'},moduleRights:{gantt:'view'}});assert.ok(view.httpStatus<300,JSON.stringify(view));
  assert.equal((await call(ganttSave.onRequestPost,db,'/api/gantt-save',{email:GUEST,method:'POST',body:{}})).httpStatus,403);
  assert.equal(db.sqlite.prepare("SELECT role FROM cws_project_members WHERE email=?").get(GUEST).role,'planner');
});
test('R05 groups are tenant-scoped selections, not access grants',async t=>{
 const db=await fixture(t);await grant(db);
 const send=(body,options={})=>call(users.onRequestPost,db,'/api/users',{method:'POST',...options,body});
 assert.equal((await send({action:'saveUserGroup',name:'Other',emails:[OTHER]})).httpStatus,409);
 const created=await send({action:'saveUserGroup',name:'Montage',emails:[GUEST]});assert.ok(created.httpStatus<300,JSON.stringify(created));
 const {access}=await call(users.onRequestGet,db,'/api/users?access=planning');assert.equal(access.groups.length,1);const group=access.groups[0];assert.deepEqual(group.emails,[GUEST]);
 const other=await call(users.onRequestGet,db,'/api/users?access=planning',{email:OTHER,companyId:'other-company'});assert.deepEqual(other.access.groups,[]);
 assert.equal((await send({action:'deleteUserGroup',id:group.id,expectedUpdatedAt:group.updatedAt},{email:GUEST})).httpStatus,403);
 assert.ok((await send({action:'saveUserGroup',id:group.id,name:'Montage 2',emails:[],expectedUpdatedAt:group.updatedAt})).httpStatus<300);
 const updated=(await call(users.onRequestGet,db,'/api/users?access=planning')).access.groups[0];
 assert.deepEqual(updated.emails,[]);assert.ok((await send({action:'deleteUserGroup',id:updated.id,expectedUpdatedAt:updated.updatedAt})).httpStatus<300);
 assert.equal(db.sqlite.prepare("SELECT COUNT(*) AS n FROM cws_project_members WHERE email=? AND active=1").get(GUEST).n,1);
});
test('R05 opt-in completion revokes only the completed project and never resurrects old grants',async t=>{
 const db=await fixture(t);await grant(db);await grant(db,{projectId:'P2'});const pending=await invite(db,{email:'pending@example.test'});
 const send=body=>call(users.onRequestPost,db,'/api/users',{method:'POST',body:{action:'saveProjectPolicy',projectId:'P1',...body}});
 const enabled=await send({autoRevoke:true});assert.ok(enabled.httpStatus<300,JSON.stringify(enabled));
 const writeStatus=async(status,id='P1')=>{const current=await readActiveState(scopedDatabase(db,COMPANY),{recover:false});current.state.projects.byId[id].status=status;return writeStateCAS(scopedDatabase(db,COMPANY),{state:current.state,baseVersion:current.activeVersion??current.version,email:OWNER});};
 await writeStatus('Gereed');
 const project=()=>db.sqlite.prepare("SELECT active FROM cws_project_members WHERE email=? AND project_id='P1'").get(GUEST);
 assert.equal(project().active,0);
 assert.equal(db.sqlite.prepare("SELECT active FROM cws_project_members WHERE email=? AND project_id='P2'").get(GUEST).active,1);
 assert.equal(db.sqlite.prepare("SELECT status FROM cws_invitations WHERE id=?").get(pending.invitation.id).status,'revoked');
 assert.ok((await invite(db,{email:'new@example.test'})).httpStatus>=400);
 await writeStatus('Ingepland');assert.equal(project().active,0);
 const policy=(await call(users.onRequestGet,db,'/api/users?access=planning')).access.policies.find(p=>p.projectId==='P1');
 const reopened=await send({autoRevoke:true,expectedUpdatedAt:policy.updatedAt});assert.ok(reopened.httpStatus<300,JSON.stringify(reopened));
 assert.equal(project().active,0);
 await writeStatus('Gereed','P2');assert.equal(db.sqlite.prepare("SELECT active FROM cws_project_members WHERE email=? AND project_id='P2'").get(GUEST).active,1);
});
