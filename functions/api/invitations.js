import { readSharedProjects } from './shared-projects.js';
import { effectiveCompanyModules, GANTT_PACKAGE_SQL } from './_module_scope.js';
import { requestLanguage } from './_navigation.js';
import { assertSameOrigin,errorResponse,httpError,json,optionsResponse,writeAudit } from './_shared.js';
import { readJsonBody,cleanString } from './_validation.js';
import { sha256Hex } from './_state_storage.js';
import { identityContext,requireCompanyContext,scopedDatabase,companyCookie,memberError,companyView,syncInternalMembership,trialView } from './_tenancy.js';
import { validateMember } from './users.js';
import { invitationMailConfigured,sendInvitationEmail } from './_mail.js';
import { invitationView,readProject,projectSummary,validateProjectGrant,requireProjectManager,assertInviterStillAuthorized,seatAvailability,projectManagementGate } from './_project_members.js';
const DAYS=7;
function requireCompanyAdmin(user){if(user.accessScope==='projects'||user.role!=='admin')throw httpError('Alleen een bedrijfsbeheerder mag bedrijfsuitnodigingen beheren.',403,'ADMIN_REQUIRED');}

export async function onRequestGet(context){
  try {
    const url=new URL(context.request.url),token=url.searchParams.get('token');
    if(token){
      const {db,identity,supportSession}=await identityContext(context);
      const row=await db.prepare('SELECT i.*,c.name AS company_name FROM cws_invitations i JOIN cws_companies c ON c.id=i.company_id WHERE i.token_hash=? AND lower(i.email)=lower(?)').bind(await sha256Hex(token),identity.email).first();
      if(!row)throw httpError('Uitnodiging niet gevonden voor dit e-mailadres.',404,'INVITATION_NOT_FOUND');
      const view=invitationView(row);
      let project=null,sharedProject=null;
      if(row.project_id && view.status==='accepted'){
        if(!supportSession && !view.expired){
          const [current]=await readSharedProjects(db,identity.email,{companyId:row.company_id,projectId:row.project_id});
          if(current){
            sharedProject=current;
            project={id:current.projectId,name:current.name,nr:current.number};
          }
        }
      } else if(row.project_id){
        const found=await readProject(scopedDatabase(db,row.company_id),row.project_id);
        project=projectSummary(found.id,found.project);
      }
      const member=await db.prepare('SELECT access_scope,active FROM cws_memberships WHERE company_id=? AND lower(email)=lower(?)').bind(row.company_id,identity.email).first();
      return json({ok:true,invitation:view,companyName:row.company_name,project,...(sharedProject?{sharedProject}:{}),projectName:project?.name||'',hasCompanyAccess:member?.access_scope==='company'&&Boolean(Number(member.active)),expired:view.expired});
    }
    const {db,user,tenantId}=await requireCompanyContext(context,{allowInactive:true});
    const projectId=url.searchParams.get('projectId')||'';
    if(projectId)requireProjectManager(user,projectId);else requireCompanyAdmin(user);
    const rows=projectId
      ? await db.prepare('SELECT * FROM cws_invitations WHERE company_id=? AND project_id=? ORDER BY created_at DESC LIMIT 200').bind(tenantId,projectId).all()
      : await db.prepare('SELECT * FROM cws_invitations WHERE company_id=? ORDER BY created_at DESC LIMIT 200').bind(tenantId).all();
    return json({ok:true,invitations:(rows.results||[]).map(invitationView),emailConfigured:invitationMailConfigured(context.env)});
  }catch(e){return errorResponse(e);}
}

async function acceptProject(context,{db,identity,invitation,company,hash,now}) {
  const scoped=scopedDatabase(db,company.id);
  const {id,state,project}=await readProject(scoped,invitation.project_id);
  const actor=await assertInviterStillAuthorized(db,company.id,invitation);
  const grant=validateProjectGrant(state,{email:identity.email,displayName:invitation.display_name,projectRole:invitation.project_role,scopeKind:invitation.scope_kind,
    departmentIds:JSON.parse(invitation.department_ids_json),accessExpiresAt:invitation.access_expires_at,externalCompany:invitation.external_company},actor,id);
  const legacy=company.id==='internal'?await db.prepare('SELECT active FROM app_users WHERE lower(email)=lower(?)').bind(identity.email).first():null;
  if(legacy&&!Number(legacy.active))throw httpError('Dit account is uitgeschakeld. Neem contact op met de bedrijfsbeheerder.',403,'MEMBER_INACTIVE');
  if(legacy)await syncInternalMembership(db,identity.email,context.env||{});
  const existing=await db.prepare('SELECT * FROM cws_memberships WHERE company_id=? AND lower(email)=lower(?)').bind(company.id,identity.email).first();
  if(existing&&!Number(existing.active))throw httpError('Dit account is uitgeschakeld. Neem contact op met de bedrijfsbeheerder.',403,'MEMBER_INACTIVE');
  if(existing?.access_scope!=='company'&&!effectiveCompanyModules({...company,access_scope:'projects'}).includes('gantt'))
    throw httpError('Gantt is niet beschikbaar bij dit bedrijf. Vraag de afzender om Gantt te activeren en open de uitnodiging daarna opnieuw.',403,'MODULE_NOT_AVAILABLE');
  // Assert current authority once, inside the mutation transaction. Repeating
  // the gate after updating a manager's own grant would incorrectly partially
  // accept an intentional downgrade of that grant.
  const gate=`EXISTS(SELECT 1 FROM cws_invitations i JOIN cws_companies c ON c.id=i.company_id
    JOIN cws_memberships issuer ON issuer.company_id=i.company_id AND lower(issuer.email)=lower(i.created_by)
    WHERE i.id=? AND i.token_hash=? AND i.status='pending' AND julianday(i.expires_at)>julianday('now')
    AND (i.access_expires_at IS NULL OR julianday(i.access_expires_at)>julianday('now'))
    AND c.status='active' AND (c.billing_access_until IS NULL OR julianday(c.billing_access_until)>julianday('now'))
    AND (${GANTT_PACKAGE_SQL} OR EXISTS(SELECT 1 FROM cws_memberships recipient
      WHERE recipient.company_id=i.company_id AND lower(recipient.email)=lower(i.email) AND recipient.access_scope='company' AND recipient.active=1))
    AND (c.trial_enabled=0 OR c.billing_access_until IS NOT NULL OR (julianday(c.trial_starts_at)<=julianday('now') AND julianday(c.trial_ends_at)>julianday('now')))
    AND issuer.active=1
    AND (issuer.role='admin' OR COALESCE(json_extract(issuer.module_rights_json,'$.gantt'),'edit')='edit')
    AND NOT EXISTS(SELECT 1 FROM cws_project_access_policy policy WHERE policy.company_id=i.company_id AND policy.project_id=i.project_id AND policy.closed_at IS NOT NULL)
    AND ((issuer.access_scope='company' AND issuer.role IN ('admin','planner')) OR EXISTS(SELECT 1 FROM cws_project_members manager
      WHERE manager.company_id=i.company_id AND manager.project_id=i.project_id AND lower(manager.email)=lower(i.created_by)
      AND manager.active=1 AND manager.role='manager' AND manager.scope_kind='project' AND (manager.expires_at IS NULL OR julianday(manager.expires_at)>julianday('now'))
      AND (manager.expires_at IS NULL OR (i.access_expires_at IS NOT NULL AND i.access_expires_at<=manager.expires_at))))
    AND NOT EXISTS(SELECT 1 FROM cws_memberships blocked WHERE blocked.company_id=i.company_id AND lower(blocked.email)=lower(i.email) AND blocked.active=0)
    AND (i.company_id<>'internal' OR NOT EXISTS(SELECT 1 FROM app_users blocked WHERE lower(blocked.email)=lower(i.email) AND blocked.active=0)))`;
  const assertionId=crypto.randomUUID();
  try { await db.batch([
    db.prepare(`INSERT INTO cws_project_authority_checks(id,allowed) SELECT ?,CASE WHEN ${gate} THEN 1 ELSE 0 END`).bind(assertionId,invitation.id,hash),
    db.prepare(`INSERT INTO cws_memberships(company_id,email,display_name,role,active,department_ids_json,access_scope)
      VALUES(?,?,?,'viewer',1,'[]','projects') ON CONFLICT(company_id,email) DO NOTHING`).bind(company.id,identity.email,grant.displayName),
    db.prepare(`INSERT INTO cws_project_members(company_id,project_id,email,display_name,role,scope_kind,department_ids_json,expires_at,external_company,active,created_by,updated_by)
      VALUES(?,?,?,?,?,?,?,?,?,1,?,?)
      ON CONFLICT(company_id,project_id,email) DO UPDATE SET display_name=excluded.display_name,role=excluded.role,scope_kind=excluded.scope_kind,
        department_ids_json=excluded.department_ids_json,expires_at=excluded.expires_at,external_company=excluded.external_company,revision_updates=0,revision_forward=0,active=1,updated_by=excluded.updated_by,updated_at=CURRENT_TIMESTAMP`)
      .bind(company.id,id,identity.email,grant.displayName,grant.role,grant.scopeKind,JSON.stringify(grant.departmentIds),grant.expiresAt,grant.externalCompany,invitation.created_by,invitation.created_by),
    db.prepare("UPDATE cws_invitations SET status='accepted',accepted_at=? WHERE id=?").bind(now,invitation.id),
    db.prepare('DELETE FROM cws_project_authority_checks WHERE id=?').bind(assertionId)
  ]); } catch(error) {
    if(/CWS_PROJECT_AUTHORITY_CHANGED/.test(String(error?.message||error)))throw httpError('De uitnodiging is gewijzigd of de toegang is ingetrokken. Vraag een nieuwe uitnodiging.',409,'INVITATION_ALREADY_USED');
    throw error;
  }
  const member=await db.prepare('SELECT access_scope FROM cws_memberships WHERE company_id=? AND lower(email)=lower(?)').bind(company.id,identity.email).first();
  await writeAudit(scoped,identity.email,'project_invitation_accepted',{invitationId:invitation.id,projectId:id,role:grant.role,scopeKind:grant.scopeKind},'invitation',invitation.id);
  const nextUrl='/index.html?app=gantt&projectId='+encodeURIComponent(id)+'&sharedCompany='+encodeURIComponent(company.id)+'&lang='+encodeURIComponent(requestLanguage(context.request));
  return json({ok:true,company:companyView({...company,access_scope:member.access_scope}),selectedCompanyId:company.id,projectId:id,project:projectSummary(id,project),nextUrl,
    hasCompanyAccess:member.access_scope==='company'},200,{'Set-Cookie':companyCookie(company.id,context.request),'X-CWS-Company':company.id});
}

async function accept(context,body){
  const {db,identity}=await identityContext(context),token=cleanString(body.token,{max:200,field:'Uitnodiging',allowEmpty:false});
  const hash=await sha256Hex(token),now=new Date().toISOString();
  const invitation=await db.prepare('SELECT * FROM cws_invitations WHERE token_hash=? AND lower(email)=lower(?)').bind(hash,identity.email).first();
  if(!invitation)throw httpError('Uitnodiging niet gevonden voor dit e-mailadres.',404,'INVITATION_NOT_FOUND');
  if(invitation.status!=='pending'||invitation.expires_at<=now||(invitation.access_expires_at&&invitation.access_expires_at<=now))throw httpError('Deze uitnodiging is gebruikt, ingetrokken of verlopen.',410,'INVITATION_EXPIRED');
  const company=await db.prepare('SELECT * FROM cws_companies WHERE id=?').bind(invitation.company_id).first();
  if(company.status!=='active'&&!(Number(invitation.initial_owner)&&company.status==='pending'))throw httpError('Deze bedrijfsomgeving is nog niet actief.',403,'COMPANY_NOT_ACTIVE');
  if(invitation.project_id) {
    const trial=trialView(company);
    if((company.billing_access_until&&Date.parse(company.billing_access_until)<=Date.now())||(trial.enabled&&trial.status!=='active'&&!company.billing_access_until))throw httpError('Deze planning is tijdelijk niet beschikbaar. Neem contact op met het uitnodigende bedrijf.',403,'PROJECT_COMPANY_UNAVAILABLE');
    return acceptProject(context,{db,identity,invitation,company,hash,now});
  }
  const scoped=scopedDatabase(db,company.id);
  const u=await validateMember(scoped,{email:identity.email,displayName:invitation.display_name,role:invitation.role,departmentIds:JSON.parse(invitation.department_ids_json),active:true});
  const gate="EXISTS(SELECT 1 FROM cws_invitations WHERE id=? AND token_hash=? AND status='pending' AND expires_at>?)";
  const statements=[];
  if(company.id==='internal'){
    statements.push(db.prepare(`INSERT INTO app_users(email,display_name,role,active) SELECT ?,?,?,1 WHERE ${gate} ON CONFLICT(email) DO UPDATE SET display_name=excluded.display_name,role=excluded.role,active=1`).bind(u.email,u.displayName,u.role,invitation.id,hash,now));
    statements.push(db.prepare(`DELETE FROM app_user_departments WHERE lower(user_email)=lower(?) AND ${gate}`).bind(u.email,invitation.id,hash,now));
    for(const dept of u.departmentIds)statements.push(db.prepare(`INSERT INTO app_user_departments(user_email,department_id) SELECT ?,? WHERE ${gate}`).bind(u.email,dept,invitation.id,hash,now));
  }
  statements.push(db.prepare(`INSERT INTO cws_memberships(company_id,email,display_name,role,active,department_ids_json,access_scope)
    SELECT ?,?,?,?,1,?,'company' WHERE ${gate} ON CONFLICT(company_id,email) DO UPDATE SET display_name=excluded.display_name,role=excluded.role,active=1,department_ids_json=excluded.department_ids_json,access_scope='company',updated_at=CURRENT_TIMESTAMP`).bind(company.id,u.email,u.displayName,u.role,JSON.stringify(u.departmentIds),invitation.id,hash,now));
  statements.push(db.prepare("UPDATE cws_invitations SET status='accepted',accepted_at=? WHERE id=? AND token_hash=? AND status='pending' AND expires_at>?").bind(now,invitation.id,hash,now));
  const results=await db.batch(statements);
  if(!Number(results.at(-1)?.meta?.changes||0))throw httpError('Deze uitnodiging is al verwerkt.',409,'INVITATION_ALREADY_USED');
  await writeAudit(scoped,identity.email,'invitation_accepted',{invitationId:invitation.id},'invitation',invitation.id);
  return json({ok:true,company:companyView(company),selectedCompanyId:company.id},200,{'Set-Cookie':companyCookie(company.id,context.request),'X-CWS-Company':company.id});
}

export async function onRequestPost(context){
  try {
    assertSameOrigin(context.request,context.env||{});
    const body=await readJsonBody(context.request,16000);
    if(!body||typeof body!=='object'||Array.isArray(body))throw httpError('Vul een geldige uitnodiging in.',400,'BODY_INVALID');
    if(body.action==='accept')return await accept(context,body);
    const {db,identity,user,tenantId,company}=await requireCompanyContext(context,{requireExpectedCompany:true});
    let input=body,previous=null;
    if(['resend','revoke'].includes(body.action)) {
      previous=await db.prepare("SELECT * FROM cws_invitations WHERE id=? AND company_id=? AND status='pending'").bind(String(body.id||''),tenantId).first();
      if(!previous||(body.projectId!==undefined&&String(body.projectId)!==(previous.project_id||'')))throw httpError('Openstaande uitnodiging niet gevonden.',404,'INVITATION_NOT_FOUND');
      if(previous.project_id)requireProjectManager(user,previous.project_id);else requireCompanyAdmin(user);
      if(body.action==='revoke') {
        const authority=previous.project_id?projectManagementGate(tenantId,identity.email,previous.project_id):null;
        const result=await db.prepare(`UPDATE cws_invitations SET status='revoked' WHERE id=? AND company_id=? AND status='pending'${authority?' AND '+authority.sql:''}`).bind(previous.id,tenantId,...(authority?.values||[])).run();
        if(!Number(result.meta?.changes||0))throw httpError('Openstaande uitnodiging niet gevonden.',404,'INVITATION_NOT_FOUND');
        await writeAudit(db,identity.email,'invitation_revoked',{invitationId:previous.id,projectId:previous.project_id||''},'invitation',previous.id);
        return json({ok:true});
      }
      input={email:previous.email,displayName:previous.display_name,role:previous.role,departmentIds:JSON.parse(previous.department_ids_json),personalMessage:previous.personal_message||'',
        projectId:previous.project_id||'',projectRole:previous.project_role,scopeKind:previous.scope_kind,accessExpiresAt:previous.access_expires_at,externalCompany:previous.external_company};
    }else if(body.action&&body.action!=='create')throw httpError('Onbekende uitnodigingshandeling.',400,'ACTION_INVALID');
    const projectId=String(input.projectId||'');
    let project=null,grant=null,u;
    if(projectId) {
      requireProjectManager(user,projectId);
      const found=await readProject(db,projectId);project=projectSummary(found.id,found.project);
      grant=validateProjectGrant(found.state,input,user,projectId);
      u={email:grant.email,displayName:grant.displayName,role:'viewer',departmentIds:grant.departmentIds};
      const inactive=await db.prepare('SELECT active FROM cws_memberships WHERE company_id=? AND lower(email)=lower(?)').bind(tenantId,u.email).first();
      const legacy=tenantId==='internal'?await db.prepare('SELECT active FROM app_users WHERE lower(email)=lower(?)').bind(u.email).first():null;
      if((inactive&&!Number(inactive.active))||(legacy&&!Number(legacy.active)))throw httpError('Dit account is uitgeschakeld. Een bedrijfsbeheerder moet het eerst activeren.',403,'MEMBER_INACTIVE');
    }else {requireCompanyAdmin(user);u=await validateMember(db,input);}
    const personalMessage=cleanString(input.personalMessage||'',{max:2000,field:'Persoonlijk bericht'});
    const existing=await db.prepare('SELECT active,access_scope FROM cws_memberships WHERE company_id=? AND lower(email)=lower(?)').bind(tenantId,u.email).first();
    if(!projectId && company.seat_limit!==null && !(Number(existing?.active) && existing.access_scope==='company')) {
      const reserved=await db.prepare("SELECT 1 AS ok FROM cws_invitations WHERE company_id=? AND lower(email)=lower(?) AND project_id='' AND status='pending' AND expires_at>? AND (access_expires_at IS NULL OR access_expires_at>?) LIMIT 1").bind(tenantId,u.email,new Date().toISOString(),new Date().toISOString()).first();
      const seats=await seatAvailability(db,tenantId,company.seat_limit);
      if(!reserved&&seats.available===0)throw httpError('Het maximum aantal gebruikers is bereikt, inclusief openstaande uitnodigingen.',409,'SEAT_LIMIT_REACHED');
    }
    const id=crypto.randomUUID(),token=crypto.randomUUID().replace(/-/g,'')+crypto.randomUUID().replace(/-/g,''),hash=await sha256Hex(token);
    const expires=new Date(Date.now()+DAYS*86400000).toISOString();
    const authority=projectId?projectManagementGate(tenantId,identity.email,projectId,grant.expiresAt):null;
    const created=await db.batch([
      db.prepare(`UPDATE cws_invitations SET status='revoked' WHERE company_id=? AND lower(email)=lower(?) AND project_id=? AND status='pending'${authority?' AND '+authority.sql:''}`).bind(tenantId,u.email,projectId,...(authority?.values||[])),
      db.prepare(`INSERT INTO cws_invitations(id,company_id,email,display_name,role,department_ids_json,token_hash,expires_at,created_by,personal_message,project_id,project_role,scope_kind,access_expires_at,external_company)
        SELECT ?,?,?,?,?,?,?,?,?,?,?,?,?,?,?${authority?' WHERE '+authority.sql:''}`).bind(id,tenantId,u.email,u.displayName,u.role,JSON.stringify(u.departmentIds),hash,expires,identity.email,personalMessage,
          projectId,grant?.role||'viewer',grant?.scopeKind||'project',grant?.expiresAt||null,grant?.externalCompany||'',...(authority?.values||[]))
    ]);
    if(!Number(created.at(-1)?.meta?.changes||0))throw httpError('Uw beheerrechten zijn gewijzigd. Herlaad de planning.',403,'PROJECT_MANAGE_FORBIDDEN');
    const configuredOrigin=String(context.env?.CWS_APP_ORIGIN||context.env?.CWS_APP_URL||new URL(context.request.url).origin).replace(/\/$/,'');
    const url=new URL('/uitnodiging/',configuredOrigin);url.searchParams.set('token',token);url.searchParams.set('lang',requestLanguage(context.request));
    const delivery=await sendInvitationEmail(context.env,{id,email:u.email,inviter:user.displayName||identity.email,expiresAt:expires,accessExpiresAt:grant?.expiresAt,companyRole:u.role,personalMessage,projectName:project?.name,projectRole:grant?.role,scopeKind:grant?.scopeKind,departmentIds:grant?.departmentIds},company,url.href);
    await db.prepare('UPDATE cws_invitations SET delivery_status=?,provider_message_id=? WHERE id=? AND company_id=?').bind(delivery.status,delivery.id,id,tenantId).run();
    await writeAudit(db,identity.email,'invitation_created',{targetEmail:u.email,role:u.role,projectId,projectRole:grant?.role||null,deliveryStatus:delivery.status},'invitation',id);
    const row=await db.prepare('SELECT * FROM cws_invitations WHERE id=? AND company_id=?').bind(id,tenantId).first();
    return json({ok:true,invitation:invitationView(row),project,inviteUrl:url.href,emailSent:delivery.status==='sent',deliveryStatus:delivery.status,hasCompanyAccess:existing?.access_scope==='company'&&Boolean(Number(existing.active))},201);
  }catch(e){return errorResponse(memberError(e));}
}
export function onRequestOptions(){return optionsResponse('GET,POST,OPTIONS');}
export function onRequest(){return json({ok:false,error:'Method not allowed.'},405,{Allow:'GET,POST,OPTIONS'});}
