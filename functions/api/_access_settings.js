import {httpError,prepareAudit} from './_shared.js';
import {cleanString,normalizeEmail} from './_validation.js';
import {COMPANY_MODULES,moduleRights} from './_module_scope.js';
import {availableProject} from './_project_members.js';
import {readActiveState} from './_state_storage.js';

const conflict=()=>httpError('De gebruikersinstellingen zijn intussen gewijzigd. Vernieuw het overzicht.',409,'ACCESS_SETTINGS_CHANGED');
const invalid=()=>httpError('Controleer de gebruikersinstellingen.',400,'ACCESS_SETTINGS_INVALID');
const now=()=>new Date().toISOString();
const idValue=v=>cleanString(v,{field:'Groep',max:100,allowEmpty:false,pattern:/^[a-zA-Z0-9_-]+$/});
const adminSQL=`EXISTS(SELECT 1 FROM cws_memberships a JOIN cws_companies c ON c.id=a.company_id
 WHERE a.company_id=? AND lower(a.email)=lower(?) AND a.active=1 AND a.role='admin' AND a.access_scope='company'
 AND c.status='active' AND (c.billing_access_until IS NULL OR julianday(c.billing_access_until)>julianday('now'))
 AND (c.trial_enabled=0 OR c.billing_access_until IS NOT NULL OR (julianday(c.trial_starts_at)<=julianday('now') AND julianday(c.trial_ends_at)>julianday('now'))))`;
async function atomic(scope,condition,args,stmts){
 const {db,tenantId,identity}=scope,check=crypto.randomUUID();
 try{await db.batch([db.prepare(`INSERT INTO cws_project_authority_checks(id,allowed) SELECT ?,CASE WHEN ${adminSQL} AND (${condition}) THEN 1 ELSE 0 END`).bind(check,tenantId,identity.email,...args),
  ...stmts,db.prepare('DELETE FROM cws_project_authority_checks WHERE id=?').bind(check)]);
 }catch(e){if(/CWS_PROJECT_AUTHORITY_CHANGED|UNIQUE constraint failed: cws_user_groups/i.test(String(e?.message||e)))throw conflict();throw e;}
}
export async function listUserGroups(db,tenantId){
 const rows=await db.prepare('SELECT id,name,updated_at AS updatedAt FROM cws_user_groups WHERE company_id=? ORDER BY name,id').bind(tenantId).all();
 const members=await db.prepare(`SELECT gm.group_id,gm.email FROM cws_user_group_members gm JOIN cws_memberships m
   ON m.company_id=gm.company_id AND m.email=gm.email WHERE gm.company_id=? AND m.active=1 ORDER BY gm.email`).bind(tenantId).all();
 return (rows.results||[]).map(row=>({...row,emails:(members.results||[]).filter(m=>m.group_id===row.id).map(m=>m.email)}));
}
export async function listProjectPolicies(db,tenantId){
 const rows=await db.prepare('SELECT project_id AS projectId,auto_revoke AS autoRevoke,closed_at AS closedAt,updated_at AS updatedAt FROM cws_project_access_policy WHERE company_id=?').bind(tenantId).all();
 return (rows.results||[]).map(p=>({...p,autoRevoke:Boolean(p.autoRevoke)}));
}
function checkedRights(value){
 if(!value||typeof value!=='object'||Array.isArray(value)||Object.entries(value).some(([id,mode])=>!COMPANY_MODULES.includes(id)||!['none','view','edit'].includes(mode)))throw invalid();
 return Object.fromEntries(Object.entries(value).sort(([a],[b])=>a.localeCompare(b)));
}
export async function saveModuleRights(scope,body){
 const {db,tenantId,identity}=scope,email=normalizeEmail(body.email),rights=checkedRights(body.moduleRights);
 const existing=await db.prepare('SELECT role,module_rights_json FROM cws_memberships WHERE company_id=? AND lower(email)=lower(?)').bind(tenantId,email).first();
 if(!existing||existing.role==='admin')throw httpError('Rechten van bedrijfsbeheerders blijven volledig.',403,'ADMIN_RIGHTS_PROTECTED');
 if(JSON.stringify(checkedRights(body.expectedRights||{}))!==JSON.stringify(checkedRights(moduleRights(existing.module_rights_json))))throw conflict();
 const guard='EXISTS(SELECT 1 FROM cws_memberships WHERE company_id=? AND lower(email)=lower(?) AND role<>\'admin\' AND module_rights_json=?)';
 await atomic(scope,guard,[tenantId,email,existing.module_rights_json],[
  db.prepare('UPDATE cws_memberships SET module_rights_json=?,updated_at=? WHERE company_id=? AND lower(email)=lower(?)').bind(JSON.stringify(rights),now(),tenantId,email),
  prepareAudit(db,identity.email,'user_module_rights',{targetEmail:email,rights},'app_user',email)]);
 return {email,moduleRights:rights};
}
export async function saveUserGroup(scope,body){
 const {db,tenantId,identity}=scope,id=body.id?idValue(body.id):crypto.randomUUID(),name=cleanString(body.name,{field:'Groepsnaam',max:100,allowEmpty:false});
 if(!Array.isArray(body.emails)||body.emails.length>100)throw invalid();
 const emails=[...new Set(body.emails.map(normalizeEmail))].sort(),stamp=now();
 const existing=body.id?await db.prepare('SELECT updated_at FROM cws_user_groups WHERE company_id=? AND id=?').bind(tenantId,id).first():null;
 if(body.id&&(!existing||body.expectedUpdatedAt!==existing.updated_at))throw conflict();
 const guard=(existing?'EXISTS(SELECT 1 FROM cws_user_groups WHERE company_id=? AND id=? AND updated_at=?)':'NOT EXISTS(SELECT 1 FROM cws_user_groups WHERE company_id=? AND id=?)')
   +' AND NOT EXISTS(SELECT 1 FROM json_each(?) e WHERE NOT EXISTS(SELECT 1 FROM cws_memberships m WHERE m.company_id=? AND lower(m.email)=lower(e.value) AND m.active=1))';
 const args=[tenantId,id,...(existing?[existing.updated_at]:[]),JSON.stringify(emails),tenantId];
 const write=existing?db.prepare('UPDATE cws_user_groups SET name=?,updated_by=?,updated_at=? WHERE company_id=? AND id=?').bind(name,identity.email,stamp,tenantId,id):
 db.prepare('INSERT INTO cws_user_groups(company_id,id,name,updated_by,updated_at) VALUES(?,?,?,?,?)').bind(tenantId,id,name,identity.email,stamp);
 await atomic(scope,guard,args,[write,db.prepare('DELETE FROM cws_user_group_members WHERE company_id=? AND group_id=?').bind(tenantId,id),
  db.prepare(`INSERT INTO cws_user_group_members(company_id,group_id,email)
    SELECT ?,?,m.email FROM cws_memberships m JOIN json_each(?) e ON lower(m.email)=lower(e.value) WHERE m.company_id=? AND m.active=1`).bind(tenantId,id,JSON.stringify(emails),tenantId),
  prepareAudit(db,identity.email,'user_group_saved',{groupId:id,name,members:emails.length},'user_group',id)]);
 return {id,name,emails,updatedAt:stamp};
}
export async function deleteUserGroup(scope,body){
 const {db,tenantId,identity}=scope,id=idValue(body.id);
 await atomic(scope,'EXISTS(SELECT 1 FROM cws_user_groups WHERE company_id=? AND id=? AND updated_at=?)',[tenantId,id,String(body.expectedUpdatedAt||'')],[
  db.prepare('DELETE FROM cws_user_groups WHERE company_id=? AND id=?').bind(tenantId,id),prepareAudit(db,identity.email,'user_group_deleted',{groupId:id},'user_group',id)]);
 return {id};
}
export async function saveProjectPolicy(scope,body){
 const {db,tenantId,identity}=scope,projectId=cleanString(body.projectId,{field:'Project',max:160,allowEmpty:false});
 if(typeof body.autoRevoke!=='boolean')throw invalid();
 const current=await readActiveState(db,{recover:false}),project=availableProject(current.state?.projects?.byId,projectId);
 if(!project)throw httpError('Project niet gevonden.',404,'PROJECT_NOT_FOUND');
 // Explicitly reopen the project before unlocking its closed access policy.
 if(globalThis.CWS_ProjectStatusModel.isComplete(project.status))throw httpError('Heropen het afgeronde project voordat u het toegangsbeleid wijzigt.',409,'PROJECT_ALREADY_COMPLETE');
 const previous=await db.prepare('SELECT updated_at FROM cws_project_access_policy WHERE company_id=? AND project_id=?').bind(tenantId,projectId).first();
 if((previous?.updated_at||null)!==(body.expectedUpdatedAt||null))throw conflict();
 const stamp=now(),guard='EXISTS(SELECT 1 FROM app_state WHERE tenant_id=? AND state_key=\'main\' AND version=?) AND '+
 (previous?'EXISTS(SELECT 1 FROM cws_project_access_policy WHERE company_id=? AND project_id=? AND updated_at=?)':'NOT EXISTS(SELECT 1 FROM cws_project_access_policy WHERE company_id=? AND project_id=?)');
 await atomic(scope,guard,[tenantId,Number(current.activeVersion??current.version),tenantId,projectId,...(previous?[previous.updated_at]:[])],[
  db.prepare(`INSERT INTO cws_project_access_policy(company_id,project_id,auto_revoke,closed_at,updated_by,updated_at) VALUES(?,?,?,NULL,?,?)
   ON CONFLICT(company_id,project_id) DO UPDATE SET auto_revoke=excluded.auto_revoke,closed_at=NULL,updated_by=excluded.updated_by,updated_at=excluded.updated_at`)
    .bind(tenantId,projectId,Number(body.autoRevoke),identity.email,stamp),
  prepareAudit(db,identity.email,'project_access_policy',{projectId,autoRevoke:body.autoRevoke},'project',projectId)]);
 return {projectId,autoRevoke:body.autoRevoke,closedAt:null,updatedAt:stamp};
}
