import { httpError, cleanString, normalizeEmail } from './_validation.js';
import { readActiveState } from './_state_storage.js';
import { departmentIndex } from './_department_scope.js';

export const PROJECT_ROLES = ['viewer','member','planner','manager'];
export const PROJECT_SCOPES = ['project','departments','own'];
const parseArray = value => { try { const result=JSON.parse(value||'[]'); return Array.isArray(result)?result:[]; } catch { return []; } };
export const isProjectGuest = user => user?.accessScope === 'projects';
export const isLiveGrant = grant => grant?.active !== false && grant?.active !== 0 && (!grant?.expiresAt || Date.parse(grant.expiresAt)>Date.now());

export function projectMemberView(row) {
  return {projectId:row.project_id,email:row.email,displayName:row.display_name||row.email,
    role:row.role,scopeKind:row.scope_kind,departmentIds:parseArray(row.department_ids_json),
    expiresAt:row.expires_at||null,externalCompany:row.external_company||'',active:Boolean(Number(row.active)),
    hasCompanyAccess:row.access_scope==='company'&&Boolean(Number(row.membership_active)),
    createdAt:row.created_at,updatedAt:row.updated_at};
}
export async function readUserProjectGrants(db,companyId,email) {
  const rows=await db.prepare(`SELECT * FROM cws_project_members WHERE company_id=? AND lower(email)=lower(?) AND active=1
    AND (expires_at IS NULL OR expires_at>?) ORDER BY project_id`).bind(companyId,email,new Date().toISOString()).all();
  return (rows.results||[]).map(row=>({projectId:row.project_id,role:row.role,scopeKind:row.scope_kind,
    departmentIds:parseArray(row.department_ids_json),expiresAt:row.expires_at||null}));
}
export function canManageProject(user,projectId) {
  if(user?.supportReadOnly)return false;
  if(!isProjectGuest(user)&&['admin','planner'].includes(user?.role))return true;
  return (user?.projectGrants||[]).some(grant=>grant.projectId===projectId&&grant.role==='manager'&&grant.scopeKind==='project'&&isLiveGrant(grant));
}
export function canSeeProject(user,projectId) {
  return !isProjectGuest(user)||(user?.projectGrants||[]).some(grant=>grant.projectId===projectId&&isLiveGrant(grant));
}
export function requireProjectManager(user,projectId) {
  if(!canManageProject(user,projectId))throw httpError('U mag de toegang tot deze planning niet beheren.',403,'PROJECT_MANAGE_FORBIDDEN');
}
// Recheck management authority in the mutating SQL statement. The initial
// request check alone does not cover a concurrent revocation or shortened grant.
export function projectManagementGate(companyId,email,projectId,expiresAt=undefined) {
  const boundExpiry=expiresAt!==undefined;
  return {sql:`EXISTS(SELECT 1 FROM cws_memberships authority JOIN cws_companies company ON company.id=authority.company_id
    WHERE authority.company_id=? AND lower(authority.email)=lower(?) AND authority.active=1
    AND company.status='active' AND (company.billing_access_until IS NULL OR julianday(company.billing_access_until)>julianday('now'))
    AND (company.trial_enabled=0 OR company.billing_access_until IS NOT NULL OR (julianday(company.trial_starts_at)<=julianday('now') AND julianday(company.trial_ends_at)>julianday('now')))
    ${boundExpiry?"AND (? IS NULL OR julianday(?)>julianday('now'))":''}
    AND ((authority.access_scope='company' AND authority.role IN ('admin','planner')) OR EXISTS(
      SELECT 1 FROM cws_project_members manager WHERE manager.company_id=authority.company_id AND lower(manager.email)=lower(authority.email)
      AND manager.project_id=? AND manager.active=1 AND manager.role='manager' AND manager.scope_kind='project'
      AND (manager.expires_at IS NULL OR julianday(manager.expires_at)>julianday('now'))${boundExpiry?' AND (manager.expires_at IS NULL OR (? IS NOT NULL AND ?<=manager.expires_at))':''})))`,
    values:[companyId,email,...(boundExpiry?[expiresAt,expiresAt]:[]),projectId,...(boundExpiry?[expiresAt,expiresAt]:[])]};
}
export function availableProject(byId,id) {
  const project=Object.hasOwn(byId||{},id)?byId[id]:null;
  return project && typeof project==='object' && !Array.isArray(project) && !project.deleted && !project.deletedAt && !project.isDeleted ? project : null;
}
export async function readProject(db,projectId) {
  const id=cleanString(projectId,{max:160,field:'Project',allowEmpty:false});
  const current=await readActiveState(db,{recover:false}),state=current.state||{};
  const project=availableProject(state.projects?.byId,id);
  if(!project)throw httpError('Project niet gevonden.',404,'PROJECT_NOT_FOUND');
  return {id,project,state};
}
export function projectSummary(id,project) {
  return {id,name:String(project.name||project.nr||id),nr:String(project.nr||'')};
}
export function validateProjectGrant(state,body,user,projectId) {
  requireProjectManager(user,projectId);
  // Reject unsupported restrictions instead of silently inviting somebody
  // to the entire project or allowing more edits than the sender intended.
  if(['phaseId','phaseIds','taskId','taskIds','commentOnly','commentsOnly','canShare','canForward'].some(key=>Object.hasOwn(body,key)))
    throw httpError('Deze combinatie van projectrechten wordt niet ondersteund.',400,'PROJECT_GRANT_UNSUPPORTED');
  if(Object.hasOwn(body,'scopeKind')&&!body.scopeKind)
    throw httpError('Ongeldig toegangsbereik.',400,'PROJECT_SCOPE_INVALID');
  const role=cleanString(body.projectRole||body.role||'viewer',{max:20,field:'Rechten',allowEmpty:false});
  const scopeKind=cleanString(body.scopeKind||'project',{max:20,field:'Toegang',allowEmpty:false});
  if(!PROJECT_ROLES.includes(role))throw httpError('Ongeldige projectrechten.',400,'PROJECT_ROLE_INVALID');
  if(!PROJECT_SCOPES.includes(scopeKind))throw httpError('Ongeldig toegangsbereik.',400,'PROJECT_SCOPE_INVALID');
  if(role==='manager'&&scopeKind!=='project')throw httpError('Een projectbeheerder beheert het hele project. Kies een andere rol voor beperkte toegang.',400,'PROJECT_MANAGER_SCOPE_INVALID');
  let departmentIds=[];
  if(scopeKind==='departments') {
    if(!Array.isArray(body.departmentIds)||!body.departmentIds.length||body.departmentIds.length>100)throw httpError('Kies minimaal één bestaande afdeling.',400,'DEPARTMENT_SCOPE_REQUIRED');
    const index=departmentIndex(state);
    departmentIds=[...new Set(body.departmentIds.map(value=>cleanString(value,{max:160,field:'Afdeling',allowEmpty:false})))];
    if(departmentIds.some(id=>!index.ids.has(id)))throw httpError('Een geselecteerde afdeling bestaat niet of is niet actief.',400,'DEPARTMENT_SCOPE_INVALID');
  }
  let expiresAt=null;
  const requested=body.accessExpiresAt??body.expiresAt;
  if(requested!==undefined&&requested!==null&&requested!=='') {
    if(typeof requested!=='string'||!/^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?Z)?$/.test(requested)||!Number.isFinite(Date.parse(requested)))throw httpError('Kies een geldige einddatum voor de toegang.',400,'PROJECT_EXPIRY_INVALID');
    // A date-only end date includes that day, in UTC, and is disclosed as an ISO timestamp.
    expiresAt=new Date(/^\d{4}-\d{2}-\d{2}$/.test(requested)?requested+'T23:59:59.999Z':requested).toISOString();
    if(expiresAt.slice(0,10)!==requested.slice(0,10))throw httpError('Kies een bestaande kalenderdatum.',400,'PROJECT_EXPIRY_INVALID');
    if(expiresAt<=new Date().toISOString())throw httpError('De einddatum voor de toegang moet in de toekomst liggen.',400,'PROJECT_EXPIRY_INVALID');
  }
  if(isProjectGuest(user)||!['admin','planner'].includes(user.role)) {
    const grant=user.projectGrants.find(row=>row.projectId===projectId&&row.role==='manager'&&row.scopeKind==='project'&&isLiveGrant(row));
    if(grant.expiresAt) {
      if(expiresAt&&expiresAt>grant.expiresAt)throw httpError('U kunt geen toegang verlenen na het einde van uw eigen projecttoegang.',403,'PROJECT_GRANT_EXCEEDS_AUTHORITY');
      if(!expiresAt)expiresAt=grant.expiresAt;
    }
  }
  const email=normalizeEmail(body.email);
  if(/[<>\u0000-\u001f]/.test(email))throw httpError('Het e-mailadres is ongeldig.',400,'EMAIL_INVALID');
  return {role,scopeKind,departmentIds,expiresAt,
    email,
    displayName:cleanString(body.displayName||String(body.email||'').split('@')[0],{max:100,field:'Naam',allowEmpty:false}),
    externalCompany:cleanString(body.externalCompany||'',{max:140,field:'Bedrijf'})};
}
export async function seatAvailability(db,companyId,limit) {
  const counts=await db.prepare(`SELECT
    (SELECT COUNT(*) FROM cws_memberships WHERE company_id=? AND active=1 AND access_scope='company') AS active,
    (SELECT COUNT(*) FROM cws_reserved_company_seats WHERE company_id=?) AS total`).bind(companyId,companyId).first();
  const maximum=limit===null||limit===undefined?null:Number(limit),used=Number(counts.active),reserved=Number(counts.total)-used;
  return {limit:maximum,active:used,pending:reserved,available:maximum===null?null:Math.max(0,maximum-used-reserved)};
}
export function invitationView(row) {
  return {id:row.id,email:row.email,displayName:row.display_name,role:row.role,departmentIds:parseArray(row.department_ids_json),
    status:row.status,deliveryStatus:row.delivery_status,expiresAt:row.expires_at,createdAt:row.created_at,acceptedAt:row.accepted_at,
    expired:Date.parse(row.expires_at)<=Date.now()||Boolean(row.access_expires_at&&Date.parse(row.access_expires_at)<=Date.now()),
    personalMessage:row.personal_message||'',initialOwner:Boolean(Number(row.initial_owner)),
    projectId:row.project_id||'',projectRole:row.project_role||'viewer',scopeKind:row.scope_kind||'project',
    accessExpiresAt:row.access_expires_at||null,externalCompany:row.external_company||''};
}
// Restricted to company/project managers. Never add actor details to the
// personal token response or expose a platform operator to a new customer.
export function managedInvitationView(row) {
  const view=invitationView(row);
  return {...view,createdBy:view.initialOwner?'':row.created_by,createdAt:invitationTimestamp(row.created_at)};
}
// SQLite CURRENT_TIMESTAMP is UTC without an explicit offset.
export function invitationTimestamp(value) {
  return /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(value)?value.replace(' ','T')+'Z':value;
}
export async function assertInviterStillAuthorized(db,companyId,invitation) {
  const row=await db.prepare('SELECT * FROM cws_memberships WHERE company_id=? AND lower(email)=lower(?) AND active=1').bind(companyId,invitation.created_by).first();
  if(!row)throw httpError('De uitnodiger heeft geen toegang meer tot dit project. Vraag een nieuwe uitnodiging.',403,'INVITER_ACCESS_CHANGED');
  const actor={email:row.email,role:row.role,accessScope:row.access_scope,projectGrants:await readUserProjectGrants(db,companyId,row.email)};
  if(!canManageProject(actor,invitation.project_id))throw httpError('De uitnodiger mag dit project niet meer beheren. Vraag een nieuwe uitnodiging.',403,'INVITER_ACCESS_CHANGED');
  return actor;
}
