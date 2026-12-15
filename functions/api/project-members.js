import { hasModule } from './_module_scope.js';
import { canWriteState,assertSameOrigin,errorResponse,httpError,json,optionsResponse,writeAudit } from './_shared.js';
import { readJsonBody,normalizeEmail } from './_validation.js';
import { requireCompanyContext,memberError } from './_tenancy.js';
import {listUserGroups} from './_access_settings.js';
import { departmentIndex } from './_department_scope.js';
import { readProject,projectSummary,projectMemberView,invitationView,canManageProject,canSeeProject,requireProjectManager,validateProjectGrant,seatAvailability,isProjectGuest,projectManagementGate } from './_project_members.js';

export async function onRequestGet(context) {
  try {
    const {db,user,tenantId,company}=await requireCompanyContext(context);
    const projectId=String(new URL(context.request.url).searchParams.get('projectId')||'');
    if(!canSeeProject(user,projectId))throw httpError('Geen toegang tot deze planning.',403,'PROJECT_SCOPE_FORBIDDEN');
    const {id,project,state}=await readProject(db,projectId),canManage=canManageProject(user,id);
    const staff=canManage&&!isProjectGuest(user)&&canWriteState(user)&&!user.supportReadOnly;
    const canReadHistory=staff&&hasModule(user,'gantt');
    const query=new URL(context.request.url).searchParams;
    if(query.has('historyFor')){
      if(!canReadHistory)throw httpError('Geen toegang tot revisies.',403,'WRITE_FORBIDDEN');
      const target=normalizeEmail(query.get('historyFor'));
      const history=await db.prepare(`SELECT d.revision_id,r.rev_no,d.created_at,d.mail_status,d.mail_next_attempt_at,d.acknowledged_at,d.revoked_at,d.forwarded_by,d.automatic
        FROM cws_revision_dispatch d JOIN app_revisions r ON r.tenant_id=d.company_id
        AND r.project_id=d.project_id AND r.revision_id=d.revision_id
        WHERE d.company_id=? AND d.project_id=? AND lower(d.recipient)=lower(?)
        AND EXISTS(SELECT 1 FROM cws_project_members p WHERE p.company_id=d.company_id
          AND p.project_id=d.project_id AND lower(p.email)=lower(d.recipient))
        ORDER BY d.created_at DESC,d.id DESC LIMIT 50`).bind(tenantId,id,target).all();
      return json({ok:true,history:history.results||[]});
    }
    const rows=await db.prepare(`SELECT p.*,m.access_scope,m.last_seen_at,m.active AS membership_active FROM cws_project_members p
      JOIN cws_memberships m ON m.company_id=p.company_id AND lower(m.email)=lower(p.email)
      WHERE p.company_id=? AND p.project_id=? ORDER BY p.display_name,p.email`).bind(tenantId,id).all();
    // Readers can inspect only their own grant; project people administration is not an address directory.
    const members=(rows.results||[]).filter(row=>canManage||row.email.toLowerCase()===user.email.toLowerCase()).map(row=>({
      ...projectMemberView(row),revisionUpdates:!!row.revision_updates,revisionForward:!!row.revision_forward,companyAccount:row.access_scope==='company',accountActive:Boolean(Number(row.membership_active)),
      ...(staff?{lastSeenAt:row.last_seen_at||null}:{})
    }));
    const inviteRows=canManage?await db.prepare('SELECT * FROM cws_invitations WHERE company_id=? AND project_id=? ORDER BY created_at DESC LIMIT 200').bind(tenantId,id).all():{results:[]};
    const index=departmentIndex(state);
    const source=Array.isArray(state.settings?.tables?.departments)?state.settings.tables.departments:Object.entries(state.departments?.byId||{}).map(([key,row])=>({id:key,...row}));
    const departments=canManage?source.filter(row=>index.ids.has(String(row.id||row.name||''))).map(row=>({id:String(row.id||row.name),name:String(row.name||row.id)})):[];
    let candidates=[],groups=[];
    if(canManage&&!isProjectGuest(user)&&['admin','planner'].includes(user.role)) {
      groups=await listUserGroups(db,tenantId);
      const users=await db.prepare('SELECT email,display_name,department_ids_json,access_scope FROM cws_memberships WHERE company_id=? AND active=1 ORDER BY display_name,email').bind(tenantId).all();
      const partnerRows=await db.prepare(`SELECT email,external_company,department_ids_json FROM cws_project_members WHERE company_id=? AND active=1
        AND (expires_at IS NULL OR expires_at>?) ORDER BY CASE WHEN project_id=? THEN 0 ELSE 1 END,updated_at DESC`).bind(tenantId,new Date().toISOString(),id).all();
      const resources=Object.values(state.resources?.byId||{}).concat(Array.isArray(state.settings?.tables?.employees)?state.settings.tables.employees:[]);
      candidates=(users.results||[]).map(row=>{
        let scopes=[];try{scopes=JSON.parse(row.department_ids_json||'[]');}catch{}
        const ownResources=resources.filter(resource=>String(resource.email||'').trim().toLowerCase()===row.email.toLowerCase());
        const resourceScopes=ownResources.map(resource=>index.canonical(resource.departmentId||resource.dept||resource.department)).filter(Boolean);
        const ownPartners=(partnerRows.results||[]).filter(partner=>partner.email.toLowerCase()===row.email.toLowerCase());
        const partner=ownPartners.find(value=>value.external_company);
        const resourceCompany=ownResources.map(resource=>resource.externalCompany||resource.employer||resource.companyName||resource.company).find(value=>typeof value==='string'&&value.trim());
        const grantScopes=ownPartners.flatMap(value=>{try{return JSON.parse(value.department_ids_json||'[]');}catch{return [];}}).filter(value=>index.ids.has(String(value)));
        return {email:row.email,displayName:row.display_name||row.email,departmentIds:[...new Set(scopes.concat(resourceScopes,grantScopes))],externalCompany:partner?.external_company||resourceCompany||company.name,hasCompanyAccess:row.access_scope==='company'};
      });
    }
    const seats=canManage?await seatAvailability(db,tenantId,company.seat_limit):null;
    return json({ok:true,companyId:tenantId,project:projectSummary(id,project),members,invitations:(inviteRows.results||[]).map(invitationView),
      candidates,departments,groups,canManage,canReadHistory,showActivity:staff,seats,seatLimit:seats?.limit??null,activeUsers:seats?.active??null,pendingInvites:seats?.pending??null});
  }catch(error){return errorResponse(error);}
}
export async function onRequestPost(context) {
  try {
    assertSameOrigin(context.request,context.env||{});
    const body=await readJsonBody(context.request,16000);
    if(!body||typeof body!=='object'||Array.isArray(body))throw httpError('Vul geldige projectrechten in.',400,'BODY_INVALID');
    const {db,user,identity,tenantId}=await requireCompanyContext(context,{requireExpectedCompany:true});
    const projectId=String(body.projectId||'');requireProjectManager(user,projectId);
    const {id,state}=await readProject(db,projectId),email=normalizeEmail(body.email);
    const existing=await db.prepare('SELECT * FROM cws_project_members WHERE company_id=? AND project_id=? AND lower(email)=lower(?)').bind(tenantId,id,email).first();
    if(!existing)throw httpError('Deze persoon heeft geen projecttoegang. Gebruik Mensen uitnodigen.',404,'PROJECT_MEMBER_NOT_FOUND');
    if(body.action==='revoke') {
      const authority=projectManagementGate(tenantId,identity.email,id);
      const result=await db.batch([
        db.prepare(`UPDATE cws_invitations SET status='revoked' WHERE company_id=? AND project_id=? AND lower(email)=lower(?) AND status='pending' AND ${authority.sql}`).bind(tenantId,id,email,...authority.values),
        db.prepare(`UPDATE cws_project_members SET active=0,revision_updates=0,revision_forward=0,updated_by=?,updated_at=? WHERE company_id=? AND project_id=? AND lower(email)=lower(?) AND ${authority.sql}`).bind(identity.email,new Date().toISOString(),tenantId,id,email,...authority.values)
      ]);
      if(!Number(result.at(-1)?.meta?.changes||0))throw httpError('Uw beheerrechten zijn gewijzigd. Herlaad de planning.',403,'PROJECT_MANAGE_FORBIDDEN');
      await writeAudit(db,identity.email,'project_access_revoked',{projectId:id,targetEmail:email},'project_member',id);
      const membership=await db.prepare('SELECT access_scope,active FROM cws_memberships WHERE company_id=? AND lower(email)=lower(?)').bind(tenantId,email).first();
      return json({ok:true,projectId:id,email,hasCompanyAccess:membership?.access_scope==='company'&&Boolean(Number(membership.active))});
    }
    if(body.action!=='update')throw httpError('Onbekende handeling voor projecttoegang.',400,'ACTION_INVALID');
    // Omitting a restriction in a partial edit must never turn it into
    // project-wide, unrestricted or permanent access.
    if(Object.hasOwn(body,'expectedUpdatedAt')&&body.expectedUpdatedAt!==existing.updated_at)
      throw httpError('De projectrechten zijn intussen gewijzigd. Herlaad het project.',409,'PROJECT_GRANT_CHANGED');
    const proposed={...body,displayName:body.displayName??existing.display_name,externalCompany:body.externalCompany??existing.external_company};
    if(!Object.hasOwn(body,'role')&&!Object.hasOwn(body,'projectRole'))proposed.projectRole=existing.role;
    if(!Object.hasOwn(body,'scopeKind'))proposed.scopeKind=existing.scope_kind;
    if(proposed.scopeKind==='departments'&&existing.scope_kind==='departments'&&!Object.hasOwn(body,'departmentIds'))
      proposed.departmentIds=projectMemberView(existing).departmentIds;
    if(!Object.hasOwn(body,'expiresAt')&&!Object.hasOwn(body,'accessExpiresAt'))proposed.expiresAt=existing.expires_at;
    const grant=validateProjectGrant(state,proposed,user,id);
    if(body.roleOnly===true&&(!body.expectedUpdatedAt||!Number(existing.active)||
        grant.scopeKind!==existing.scope_kind||JSON.stringify(grant.departmentIds)!==JSON.stringify(projectMemberView(existing).departmentIds)||
        grant.expiresAt!==(existing.expires_at||null)))
      throw httpError('De bestaande toegang kan niet ongewijzigd blijven. Controleer dit lid afzonderlijk.',409,'PROJECT_GRANT_CHANGED');
    const configure=Object.hasOwn(body,'revisionUpdates')||Object.hasOwn(body,'revisionForward');
    if(configure&&(isProjectGuest(user)||!canWriteState(user)||!hasModule(user,'gantt')||user.supportReadOnly))
      throw httpError('Geen rechten voor revisie-instellingen.',403,'WRITE_FORBIDDEN');
    if(configure&&(body.roleOnly||!body.expectedUpdatedAt||typeof body.revisionUpdates!=='boolean'||typeof body.revisionForward!=='boolean'||
        (grant.scopeKind!=='project'&&(body.revisionUpdates||body.revisionForward))))
      throw httpError('Revisies vereisen toegang tot de volledige planning.',400,'REVISION_PREFERENCES_INVALID');
    const keep=grant.scopeKind==='project'&&Number(existing.active)&&(!existing.expires_at||Date.parse(existing.expires_at)>Date.now());
    const updates=configure?Number(body.revisionUpdates):keep?existing.revision_updates:0;
    const forward=configure?Number(body.revisionForward):keep?existing.revision_forward:0;
    const membership=await db.prepare('SELECT active,access_scope FROM cws_memberships WHERE company_id=? AND lower(email)=lower(?)').bind(tenantId,email).first();
    if(!membership||!Number(membership.active))throw httpError('Dit account is uitgeschakeld. Een bedrijfsbeheerder moet het eerst activeren.',403,'MEMBER_INACTIVE');
    const authority=projectManagementGate(tenantId,identity.email,id,grant.expiresAt);
    if(configure){
      authority.sql+=` AND EXISTS(SELECT 1 FROM cws_memberships a JOIN cws_companies c ON a.company_id=c.id
        WHERE a.company_id=? AND a.email=? AND a.active=1 AND a.access_scope='company' AND a.role IN ('planner','admin')
        AND EXISTS(SELECT 1 FROM json_each(c.module_ids_json) WHERE value IN ('*','gantt')))`;
      authority.values.push(tenantId,identity.email);
    }
    const targetActive=`EXISTS(SELECT 1 FROM cws_memberships target JOIN cws_project_members previous
      ON previous.company_id=target.company_id AND lower(previous.email)=lower(target.email)
      WHERE target.company_id=? AND lower(target.email)=lower(?) AND target.active=1
        AND previous.project_id=? AND previous.updated_at=? AND previous.active=? AND previous.role=?
        AND previous.scope_kind=? AND previous.department_ids_json=? AND previous.expires_at IS ? AND previous.revision_updates=? AND previous.revision_forward=?)`;
    const targetArgs=[tenantId,email,id,existing.updated_at,existing.active,existing.role,existing.scope_kind,existing.department_ids_json,existing.expires_at,existing.revision_updates,existing.revision_forward];
    const result=await db.batch([
      db.prepare(`UPDATE cws_invitations SET status='revoked' WHERE company_id=? AND project_id=? AND lower(email)=lower(?) AND status='pending' AND ${authority.sql} AND ${targetActive}`).bind(tenantId,id,email,...authority.values,...targetArgs),
      db.prepare(`UPDATE cws_project_members SET display_name=?,role=?,scope_kind=?,department_ids_json=?,expires_at=?,external_company=?,revision_updates=?,revision_forward=?,active=1,updated_by=?,updated_at=?
        WHERE company_id=? AND project_id=? AND lower(email)=lower(?) AND ${authority.sql} AND ${targetActive}`)
        .bind(grant.displayName,grant.role,grant.scopeKind,JSON.stringify(grant.departmentIds),grant.expiresAt,grant.externalCompany,updates,forward,identity.email,new Date().toISOString(),tenantId,id,email,...authority.values,...targetArgs)
    ]);
    if(!Number(result.at(-1)?.meta?.changes||0))throw httpError('De account- of beheerrechten zijn gewijzigd. Herlaad de planning.',403,'PROJECT_MANAGE_FORBIDDEN');
    await writeAudit(db,identity.email,'project_access_updated',{projectId:id,targetEmail:email,role:grant.role,scopeKind:grant.scopeKind,departmentIds:grant.departmentIds,expiresAt:grant.expiresAt,revisionUpdates:updates,revisionForward:forward},'project_member',id);
    const row=await db.prepare('SELECT * FROM cws_project_members WHERE company_id=? AND project_id=? AND lower(email)=lower(?)').bind(tenantId,id,email).first();
    return json({ok:true,member:projectMemberView({...row,...membership,membership_active:membership.active})});
  }catch(error){return errorResponse(memberError(error));}
}
export function onRequestOptions(){return optionsResponse('GET,POST,OPTIONS');}
export function onRequest(){return json({ok:false,error:'Method not allowed.'},405,{Allow:'GET,POST,OPTIONS'});}
