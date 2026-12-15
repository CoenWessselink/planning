import {errorResponse, httpError, json, optionsResponse} from './_shared.js';
import {identityContext, scopedDatabase} from './_tenancy.js';
import {readActiveState} from './_state_storage.js';
import {effectiveMemberModules} from './_module_scope.js';
import {availableProject} from './_project_members.js';

// A previously accepted invitation is only a shortcut to an existing grant.
// Resolve it with the same checks as Shared with me, scoped to this exact pair.
export async function readSharedProjects(db,email,target=null) {
  const {results} = await db.prepare(`SELECT g.company_id, c.name AS company_name, c.module_ids_json,m.module_rights_json,m.role AS company_role, m.access_scope, g.project_id,
      g.role, g.scope_kind, g.expires_at
    FROM cws_project_members g
    JOIN cws_memberships m ON m.company_id=g.company_id AND m.email=g.email
    JOIN cws_companies c ON c.id=g.company_id
    WHERE g.email=? AND m.active=1 AND g.active=1 AND c.status='active'
      AND (g.expires_at IS NULL OR julianday(g.expires_at)>julianday('now'))
      AND (c.billing_access_until IS NULL OR julianday(c.billing_access_until)>julianday('now'))
      AND (c.trial_enabled=0 OR c.billing_access_until IS NOT NULL OR
        (julianday(c.trial_starts_at)<=julianday('now') AND julianday(c.trial_ends_at)>julianday('now')))
      AND (c.id<>'internal' OR NOT EXISTS (
        SELECT 1 FROM app_users u WHERE lower(u.email)=lower(g.email) AND u.active=0))
      ${target?'AND g.company_id=? AND g.project_id=?':''}
    ORDER BY c.name,c.id,g.project_id`).bind(email,...(target?[target.companyId,target.projectId]:[])).all();
  const projects=[];
  let company, byId;
  for (const grant of results) {
    const modules=effectiveMemberModules({id:grant.company_id,module_ids_json:grant.module_ids_json,module_rights_json:grant.module_rights_json,role:grant.company_role,access_scope:grant.access_scope});
    const app=modules.includes('*')||modules.includes('gantt')?'gantt':modules.includes('projecten')?'projecten':null;
    if (!app) continue;
    if (grant.company_id!==company) {
      company=grant.company_id;
      const current=await readActiveState(scopedDatabase(db,company),{recover:false});
      byId=current.state?.projects?.byId || {};
    }
    const project=availableProject(byId,grant.project_id);
    if (!project) continue;
    projects.push({app,companyId:company,companyName:grant.company_name,projectId:grant.project_id,
      name:String(project.name||project.nr||grant.project_id),number:String(project.nr||''),
      role:grant.role,scope:grant.scope_kind,expiresAt:grant.expires_at});
  }
  return projects;
}

export async function onRequestGet(context) {
  try {
    const {db, identity, supportSession} = await identityContext(context);
    if (supportSession) throw httpError('Open dit portaal met uw eigen account.',403,'PERSONAL_ACCOUNT_REQUIRED');
    const projects=await readSharedProjects(db,identity.email);
    return json({ok:true,projects});
  } catch (error) { return errorResponse(error); }
}

export function onRequestOptions(context) { return optionsResponse('GET,OPTIONS',context.request); }
export function onRequest() { return json({ok:false},405,{Allow:'GET,OPTIONS'}); }
