import { assertSameOrigin,errorResponse,httpError,json,optionsResponse,writeAudit } from './_shared.js';
import { cleanString,normalizeEmail,readJsonBody } from './_validation.js';
import { readActiveState } from './_state_storage.js';
import { availableProject,projectSummary,projectMemberView,isLiveGrant } from './_project_members.js';
import { departmentIndex } from './_department_scope.js';
import { requireCompanyContext,memberView,memberError,COMPANY_ROLES,parseJson } from './_tenancy.js';

export async function listCompanyUsers(db,tenantId) {
  if(tenantId==='internal') {
    const users=await db.prepare("SELECT u.email,u.display_name,u.role,u.active,u.created_at,m.last_seen_at,m.access_scope FROM app_users u LEFT JOIN cws_memberships m ON m.company_id='internal' AND lower(m.email)=lower(u.email) ORDER BY u.created_at,u.email").all();
    const scopes=await db.prepare('SELECT user_email,department_id FROM app_user_departments ORDER BY department_id').all();
    const guests=await db.prepare("SELECT * FROM cws_memberships m WHERE company_id='internal' AND NOT EXISTS(SELECT 1 FROM app_users u WHERE lower(u.email)=lower(m.email)) ORDER BY created_at,email").all();
    return (users.results||[]).map(u=>({...u,displayName:u.display_name,accessScope:u.access_scope||'company',active:Boolean(Number(u.active)),lastSeenAt:u.last_seen_at||null,departmentIds:(scopes.results||[]).filter(s=>s.user_email.toLowerCase()===u.email.toLowerCase()).map(s=>s.department_id)})).concat((guests.results||[]).map(memberView));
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
async function planningAccess(db,tenantId) {
  const {state} = await readActiveState(db,{recover:false});
  const byId=state?.projects?.byId||{};
  const projects=Object.keys(byId).filter(id=>availableProject(byId,id)).map(id=>projectSummary(id,byId[id]));
  const source=state?.settings?.tables?.departments;
  const rows=Array.isArray(source)?source:Object.entries(state?.departments?.byId||{}).map(([id,row])=>({id,...row}));
  const departments=rows.filter(row=>row && row.active!==false && (row.id||row.name))
    .map(row=>({id:String(row.id||row.name).trim(),name:String(row.name||row.id)}));
  const result=await db.prepare(`SELECT project_id,email,role,scope_kind,department_ids_json,expires_at,active
    FROM cws_project_members WHERE company_id=? AND active=1 AND (expires_at IS NULL OR expires_at>?)
    ORDER BY project_id`).bind(tenantId,new Date().toISOString()).all();
  const grants=result.results.map(projectMemberView).filter(g=>isLiveGrant(g)&&availableProject(byId,g.projectId))
    .map(({email,projectId,role,scopeKind,departmentIds,expiresAt})=>({email,projectId,role,scopeKind,departmentIds,expiresAt}));
  return {projects,departments,grants};
}

export async function onRequestGet(context) {
  try {
    const {db,tenantId}=await requireCompanyContext(context,{admin:true,allowInactive:true});
    const users=await listCompanyUsers(db,tenantId);
    const access=new URL(context.request.url).searchParams.get('access')==='planning'?await planningAccess(db,tenantId):undefined;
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
export function onRequestOptions(){return optionsResponse('GET,PUT,OPTIONS');}
export function onRequest(){return json({ok:false,error:'Method not allowed.'},405,{Allow:'GET,PUT,OPTIONS'});}
