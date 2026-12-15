import { assertSameOrigin,errorResponse,httpError,json,optionsResponse,writeAudit } from './_shared.js';
import { cleanString,normalizeEmail,readJsonBody } from './_validation.js';
import { readActiveState } from './_state_storage.js';
import { availableProject,projectSummary,projectMemberView,isLiveGrant,seatAvailability,validateProjectGrant,projectManagementGate } from './_project_members.js';
import { configuredCompanyModules,effectiveCompanyModules,COMPANY_MODULES } from './_module_scope.js';
import {listUserGroups,listProjectPolicies,saveModuleRights,saveUserGroup,deleteUserGroup,saveProjectPolicy} from './_access_settings.js';
import { departmentIndex } from './_department_scope.js';
import { requireCompanyContext,memberView,memberError,COMPANY_ROLES,parseJson } from './_tenancy.js';

export async function listCompanyUsers(db,tenantId) {
  if(tenantId==='internal') {
    const users=await db.prepare("SELECT u.email,u.display_name,u.role,u.active,u.created_at,m.last_seen_at,m.access_scope,m.module_rights_json FROM app_users u LEFT JOIN cws_memberships m ON m.company_id='internal' AND lower(m.email)=lower(u.email) ORDER BY u.created_at,u.email").all();
    const scopes=await db.prepare('SELECT user_email,department_id FROM app_user_departments ORDER BY department_id').all();
    const guests=await db.prepare("SELECT * FROM cws_memberships m WHERE company_id='internal' AND NOT EXISTS(SELECT 1 FROM app_users u WHERE lower(u.email)=lower(m.email)) ORDER BY created_at,email").all();
    return (users.results||[]).map(u=>({...u,displayName:u.display_name,accessScope:u.access_scope||'company',active:Boolean(Number(u.active)),lastSeenAt:u.last_seen_at||null,moduleRights:parseJson(u.module_rights_json,{}),departmentIds:(scopes.results||[]).filter(s=>s.user_email.toLowerCase()===u.email.toLowerCase()).map(s=>s.department_id)})).concat((guests.results||[]).map(memberView));
  }
  const rows=await db.prepare('SELECT * FROM cws_memberships WHERE company_id=? ORDER BY created_at,email').bind(tenantId).all();
  return (rows.results||[]).map(memberView);
}
export async function validateMember(db,body,existing=null) {
  const email=normalizeEmail(body.email);
  const role=cleanString(body.role||'viewer',{max:20,field:'Rol',allowEmpty:false}).toLowerCase();
  if(!COMPANY_ROLES.includes(role)) throw httpError('Ongeldige rol.',400,'ROLE_INVALID');
  const active=body.active===false?0:1;
  const displayName=cleanString(body.displayName||email.split('@')[0],{max:100,field:'Weergavenaam',allowEmpty:false});
  let departmentIds=[];
  if(role==='afdelingsplanner') {
    const requested=body.departmentIds===undefined&&existing?parseJson(existing.department_ids_json,[]):body.departmentIds;
    if(!Array.isArray(requested)||!requested.length||requested.length>100) throw httpError('Wijs minimaal één bestaande afdeling toe.',400,'DEPARTMENT_SCOPE_REQUIRED');
    departmentIds=[...new Set(requested.map(v=>cleanString(v,{max:160,field:'Afdeling',allowEmpty:false})))];
    const current=await readActiveState(db,{recover:false}),known=departmentIndex(current.state||{}).ids;
    if(departmentIds.some(id=>!known.has(id))) throw httpError('Een toegewezen afdeling bestaat niet of is niet actief.',400,'DEPARTMENT_SCOPE_INVALID');
  }
  return {email,role,active,displayName,departmentIds};
}
async function planningAccess(db,tenantId,company) {
  const {state} = await readActiveState(db,{recover:false});
  const byId=state?.projects?.byId||{};
  const projects=Object.keys(byId).filter(id=>availableProject(byId,id)).map(id=>({...projectSummary(id,byId[id]),completed:globalThis.CWS_ProjectStatusModel.isComplete(byId[id].status)}));
  const source=state?.settings?.tables?.departments;
  const rows=Array.isArray(source)?source:Object.entries(state?.departments?.byId||{}).map(([id,row])=>({id,...row}));
  const departments=rows.filter(row=>row && row.active!==false && (row.id||row.name))
    .map(row=>({id:String(row.id||row.name).trim(),name:String(row.name||row.id)}));
  const result=await db.prepare(`SELECT project_id,email,role,scope_kind,department_ids_json,expires_at,active
    FROM cws_project_members WHERE company_id=? AND active=1 AND (expires_at IS NULL OR expires_at>?)
    ORDER BY project_id`).bind(tenantId,new Date().toISOString()).all();
  const grants=result.results.map(projectMemberView).filter(g=>isLiveGrant(g)&&availableProject(byId,g.projectId))
    .map(({email,projectId,role,scopeKind,departmentIds,expiresAt})=>({email,projectId,role,scopeKind,departmentIds,expiresAt}));
  // Package availability, billed seats and separately shared boards are
  // server-owned. A project guest never receives a company seat or board edit.
  const packageModules=configuredCompanyModules(company);
  const boardsEnabled=packageModules.includes('*')||packageModules.includes('planbord');
  const boardRows=boardsEnabled?await db.prepare(`SELECT s.email,v.board_id AS boardId,v.name
    FROM cws_planboard_guest_views s JOIN cws_eligible_planboard_guests g
      ON g.company_id=s.company_id AND g.email=s.email
    JOIN cws_planboard_versions v ON v.company_id=s.company_id AND v.board_id=s.board_id
    WHERE s.company_id=? AND v.version=(SELECT max(last.version) FROM cws_planboard_versions last
      WHERE last.company_id=v.company_id AND last.board_id=v.board_id)
    ORDER BY v.name,s.email`).bind(tenantId).all():{results:[]};
  const occupied=await db.prepare(`SELECT project_id AS projectId,email FROM cws_project_members WHERE company_id=?
    UNION SELECT project_id AS projectId,email FROM cws_invitations WHERE company_id=? AND project_id<>''
      AND status='pending' AND julianday(expires_at)>julianday('now')
      AND (access_expires_at IS NULL OR julianday(access_expires_at)>julianday('now'))`).bind(tenantId,tenantId).all();
  const seats=await seatAvailability(db,tenantId,company.seat_limit);
  const groups=await listUserGroups(db,tenantId),policies=await listProjectPolicies(db,tenantId);
  return {projects,departments,grants,groups,policies,moduleCatalog:COMPANY_MODULES,boardModuleAvailable:boardsEnabled,boards:boardRows.results||[],occupied:(occupied.results||[]).filter(row=>availableProject(byId,row.projectId)),seats,
    companyModules:effectiveCompanyModules({...company,access_scope:'company'}),
    projectModules:effectiveCompanyModules({...company,access_scope:'projects'})};
}

export async function onRequestGet(context) {
  try {
    const {db,tenantId,company}=await requireCompanyContext(context,{admin:true,allowInactive:true});
    const users=await listCompanyUsers(db,tenantId);
    const access=new URL(context.request.url).searchParams.get('access')==='planning'?await planningAccess(db,tenantId,company):undefined;
    return json({ok:true,companyId:tenantId,users,access});
  }
  catch(e){return errorResponse(e);}
}
export async function updateCompanyMember(db,tenantId,actorEmail,body) {
    const email=normalizeEmail(body.email);
    let existing=await db.prepare('SELECT * FROM cws_memberships WHERE company_id=? AND lower(email)=lower(?)').bind(tenantId,email).first(),hasLegacy=false;
    if(tenantId==='internal') {
      const legacy=await db.prepare('SELECT * FROM app_users WHERE lower(email)=lower(?)').bind(email).first();
      if(legacy){hasLegacy=true;const scopes=await db.prepare('SELECT department_id FROM app_user_departments WHERE lower(user_email)=lower(?)').bind(email).all();existing={...existing,...legacy,department_ids_json:JSON.stringify((scopes.results||[]).map(x=>x.department_id))};}
    }
    const u=await validateMember(db,body,existing);
    const accessScope=body.accessScope===undefined?(existing?.access_scope||'company'):body.accessScope;
    if(!['company','projects'].includes(accessScope))throw httpError('Ongeldig toegangsbereik.',400,'ACCESS_SCOPE_INVALID');
    if(accessScope==='projects'&&u.role!=='viewer')throw httpError('Een projectgast krijgt rechten per project. Gebruik de bedrijfsrol Kijker.',400,'PROJECT_MEMBERSHIP_ROLE_INVALID');
    u.accessScope=accessScope;
    const statements=[];
    if(tenantId==='internal'&&(accessScope==='company'||hasLegacy)) {
      statements.push(db.prepare(`INSERT INTO app_users(email,display_name,role,active) VALUES(?,?,?,?) ON CONFLICT(email) DO UPDATE SET display_name=excluded.display_name,role=excluded.role,active=excluded.active`).bind(u.email,u.displayName,u.role,u.active));
      statements.push(db.prepare('DELETE FROM app_user_departments WHERE lower(user_email)=lower(?)').bind(u.email));
      for(const dept of u.departmentIds)statements.push(db.prepare('INSERT INTO app_user_departments(user_email,department_id) VALUES(?,?)').bind(existing?.email||u.email,dept));
    }
    statements.push(db.prepare(`INSERT INTO cws_memberships(company_id,email,display_name,role,active,department_ids_json,access_scope) VALUES(?,?,?,?,?,?,?)
      ON CONFLICT(company_id,email) DO UPDATE SET display_name=excluded.display_name,role=excluded.role,active=excluded.active,department_ids_json=excluded.department_ids_json,access_scope=excluded.access_scope,updated_at=CURRENT_TIMESTAMP`)
      .bind(tenantId,u.email,u.displayName,u.role,u.active,JSON.stringify(u.departmentIds),accessScope));
    try{await db.batch(statements);}catch(e){throw memberError(e);}
    await writeAudit(db,actorEmail,existing?'user_updated':'user_created',{targetEmail:u.email,role:u.role,departmentIds:u.departmentIds,active:Boolean(u.active),changes:{role:{old:existing?.role||null,new:u.role},active:{old:existing?Boolean(Number(existing.active)):null,new:Boolean(u.active)}}},'app_user',u.email);
    return u;
}
export async function onRequestPut(context) {
  try {
    assertSameOrigin(context.request,context.env||{});
    const {db,identity,tenantId}=await requireCompanyContext(context,{admin:true,requireExpectedCompany:true});
    const body=await readJsonBody(context.request,16000);
    const u=await updateCompanyMember(db,tenantId,identity.email,body);
    return json({ok:true,user:{...u,active:Boolean(u.active)}});
  }catch(e){return errorResponse(e);}
}
// Explicitly assign already-active identities; never create or resurrect an
// account, replace an existing grant, or revoke/send invitations.
export async function onRequestPost(context) {
  try {
    assertSameOrigin(context.request,context.env||{});
    const {db,user,identity,tenantId,company}=await requireCompanyContext(context,{admin:true,requireExpectedCompany:true});
    const body=await readJsonBody(context.request,16000);
    const scope={db,user,identity,tenantId,company};
    const settingsActions={saveModuleRights,saveUserGroup,deleteUserGroup,saveProjectPolicy};
    if(Object.hasOwn(settingsActions,body?.action))return json({ok:true,result:await settingsActions[body.action](scope,body)});
    if(body?.action!=='assignProjects'||!Array.isArray(body.projectIds)||!body.projectIds.length||body.projectIds.length>15)
      throw httpError('Kies één tot vijftien projecten.',400,'PROJECT_BATCH_INVALID');
    if(!effectiveCompanyModules({...company,access_scope:'projects'}).includes('gantt'))
      throw httpError('Gantt is niet beschikbaar binnen het bedrijfspakket.',403,'MODULE_NOT_AVAILABLE');
    const email=normalizeEmail(body.email);
    const target=await db.prepare('SELECT * FROM cws_memberships WHERE company_id=? AND lower(email)=lower(?) AND active=1').bind(tenantId,email).first();
    if(!target)throw httpError('Kies een bestaand actief account.',403,'MEMBER_INACTIVE');
    const ids=[...new Set(body.projectIds.map(id=>cleanString(id,{max:160,field:'Project',allowEmpty:false})))];
    const {state}=await readActiveState(db,{recover:false}),byId=state?.projects?.byId||{};
    const statements=[],checks=[];
    for(const projectId of ids){
      if(!availableProject(byId,projectId))throw httpError('Project niet gevonden.',404,'PROJECT_NOT_FOUND');
      const grant=validateProjectGrant(state,{email,displayName:target.display_name,projectRole:body.projectRole,
        scopeKind:body.scopeKind,departmentIds:body.departmentIds,accessExpiresAt:body.accessExpiresAt},user,projectId);
      const authority=projectManagementGate(tenantId,identity.email,projectId,grant.expiresAt);
      const gate=`${authority.sql} AND EXISTS(SELECT 1 FROM cws_memberships a WHERE a.company_id=? AND lower(a.email)=lower(?)
          AND a.active=1 AND a.access_scope='company' AND a.role='admin')
        AND EXISTS(SELECT 1 FROM cws_memberships t JOIN cws_companies c ON c.id=t.company_id
          WHERE t.company_id=? AND lower(t.email)=lower(?) AND t.active=1
          AND EXISTS(SELECT 1 FROM json_each(c.module_ids_json) WHERE value IN ('*','gantt')))
        AND NOT EXISTS(SELECT 1 FROM cws_project_members p WHERE p.company_id=? AND p.project_id=? AND lower(p.email)=lower(?))
        AND NOT EXISTS(SELECT 1 FROM cws_invitations i WHERE i.company_id=? AND i.project_id=? AND lower(i.email)=lower(?)
          AND i.status='pending' AND julianday(i.expires_at)>julianday('now')
          AND (i.access_expires_at IS NULL OR julianday(i.access_expires_at)>julianday('now')) )`;
      const check=crypto.randomUUID();checks.push(check);
      statements.push(db.prepare(`INSERT INTO cws_project_authority_checks(id,allowed) SELECT ?,CASE WHEN ${gate} THEN 1 ELSE 0 END`)
        .bind(check,...authority.values,tenantId,identity.email,tenantId,email,tenantId,projectId,email,tenantId,projectId,email));
      statements.push(db.prepare(`INSERT INTO cws_project_members(company_id,project_id,email,display_name,role,scope_kind,department_ids_json,expires_at,active,created_by,updated_by)
        VALUES(?,?,?,?,?,?,?,?,1,?,?)`).bind(tenantId,projectId,target.email,grant.displayName,grant.role,grant.scopeKind,JSON.stringify(grant.departmentIds),grant.expiresAt,identity.email,identity.email));
      statements.push(db.prepare(`INSERT INTO audit_log(tenant_id,actor_email,action,entity_type,entity_id,metadata_json) VALUES(?,?,'project_access_assigned','project_member',?,?)`)
        .bind(tenantId,identity.email,projectId,JSON.stringify({projectId,targetEmail:email,role:grant.role,scopeKind:grant.scopeKind,departmentIds:grant.departmentIds,expiresAt:grant.expiresAt})));
    }
    for(const id of checks)statements.push(db.prepare('DELETE FROM cws_project_authority_checks WHERE id=?').bind(id));
    try{await db.batch(statements);}catch(e){
      if(/CWS_PROJECT_AUTHORITY_CHANGED|UNIQUE constraint failed: cws_project_members/i.test(String(e?.message||e)))
        throw httpError('Toegang, account of uitnodiging is gewijzigd. Er zijn geen projectrechten toegevoegd. Vernieuw het overzicht.',409,'PROJECT_BATCH_CONFLICT');
      throw e;
    }
    return json({ok:true,email,projectIds:ids},201);
  }catch(e){return errorResponse(e);}
}
export function onRequestOptions(){return optionsResponse('GET,PUT,POST,OPTIONS');}
export function onRequest(){return json({ok:false,error:'Method not allowed.'},405,{Allow:'GET,PUT,POST,OPTIONS'});}
