import { DEFAULT_STATE_JSON, getAuthorizedUser, getUser, httpError, requireIdentity, requireRuntimeSchema, writeAudit } from './_shared.js';
import { cleanString, normalizeEmail } from './_validation.js';
import { language } from './_navigation.js';
import { readProject, readUserProjectGrants } from './_project_members.js';
import { effectiveCompanyModules, isModularPlan, requireModule } from './_module_scope.js';
import { createStarterDemo } from './_starter_demo.js';
import { trialSector } from './_trial_sectors.js';

export const COMPANY_COOKIE = 'cws_company';
export const COMPANY_ROLES = ['admin','planner','viewer','afdelingsplanner'];
export const COMPANY_STATUSES = ['pending','active','paused','archived'];
export const SUPPORT_COOKIE = 'cws_support';

export function trialView(row) {
  if (!Number(row?.trial_enabled)) return { enabled:false, status:'none', startsAt:row?.trial_starts_at || null, endsAt:row?.trial_ends_at || null };
  const now=Date.now(), start=Date.parse(row.trial_starts_at), end=Date.parse(row.trial_ends_at);
  return {enabled:true,status:!Number.isFinite(start)||!Number.isFinite(end)?'invalid':now<start?'scheduled':now>=end?'expired':'active',startsAt:row.trial_starts_at,endsAt:row.trial_ends_at};
}
export function supportSessionView(row) {
  return row ? {id:row.id,companyId:row.company_id,companyName:row.company_name||null,actorEmail:row.actor_email,targetEmail:row.target_email||row.granted_by||'',projectId:row.project_id||'',reason:row.reason,createdAt:row.created_at||null,endedAt:row.ended_at||null,expiresAt:row.expires_at,readOnly:true,viewKind:'same-cws-data'} : null;
}
// A support view uses the subject's current data permissions, while authentication
// and audit identity always remain the real operator. No grant can enable writes.
export async function supportTarget(db,companyId,email,projectId='') {
  const member=await db.prepare('SELECT * FROM cws_memberships WHERE company_id=? AND lower(email)=lower(?) AND active=1').bind(companyId,email).first();
  if(!member)throw httpError('De gebruiker heeft geen actieve toegang meer.',403,'SUPPORT_TARGET_UNAVAILABLE');
  let projectGrants=await readUserProjectGrants(db,companyId,member.email),accessScope=member.access_scope||'company';
  if(projectId){
    await readProject(scopedDatabase(db,companyId),projectId);
    if(accessScope==='projects'){
      projectGrants=projectGrants.filter(grant=>grant.projectId===projectId);
      if(!projectGrants.length)throw httpError('De gebruiker heeft geen toegang tot deze planning.',403,'SUPPORT_PROJECT_FORBIDDEN');
    }else projectGrants=[{projectId,role:'viewer',scopeKind:'project',departmentIds:[],expiresAt:null}];
    accessScope='projects';
  }
  return {member,accessScope,projectGrants};
}
export async function readSupportSession(db,id,actorEmail) {
  const row=await db.prepare(`SELECT s.*,co.name AS company_name,c.granted_by,c.target_email AS consent_target,c.project_id AS consent_project
    FROM cws_support_sessions s JOIN cws_companies co ON co.id=s.company_id JOIN cws_support_consents c ON c.id=s.consent_id
    JOIN cws_memberships m ON m.company_id=c.company_id AND lower(m.email)=lower(c.granted_by)
    WHERE s.id=? AND lower(s.actor_email)=lower(?) AND s.ended_at IS NULL AND s.expires_at>? AND c.revoked_at IS NULL AND c.expires_at>?
    AND m.active=1 AND ((m.role='admin' AND m.access_scope='company') OR lower(c.granted_by)=lower(c.target_email))
    AND lower(s.target_email)=lower(c.target_email) AND s.project_id=c.project_id`).bind(id,actorEmail,new Date().toISOString(),new Date().toISOString()).first();
  if(!row)return null;
  try { row.target=await supportTarget(db,row.company_id,row.target_email,row.project_id); }
  catch(error){if(error.status>=400&&error.status<500)return null;throw error;}
  return row;
}
export async function visibleSupportSessions(db,companyId,email,admin=false) {
  const rows=await db.prepare(`SELECT * FROM cws_support_sessions WHERE company_id=? AND ended_at IS NULL AND expires_at>?
    AND (?=1 OR lower(target_email)=lower(?)) ORDER BY created_at DESC LIMIT 100`).bind(companyId,new Date().toISOString(),admin?1:0,email).all();
  const active=[];
  for(const row of rows.results||[])if(await readSupportSession(db,row.id,row.actor_email))active.push(supportSessionView(row));
  return active;
}
export function supportCookie(id, request) {
  return `${SUPPORT_COOKIE}=${encodeURIComponent(id)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${id?1800:0}${new URL(request.url).protocol==='https:'?'; Secure':''}`;
}
function cookieValue(request,name) {
  const raw=String(request.headers.get('Cookie')||'').split(';').map(x=>x.trim()).find(x=>x.startsWith(name+'='));
  if(!raw)return '';
  try{return decodeURIComponent(raw.slice(name.length+1));}catch{return '__invalid__';}
}
export function assertWritePermission(request,support) {
  if(support && !['GET','HEAD','OPTIONS'].includes(request.method.toUpperCase()) && new URL(request.url).pathname!=='/api/support-sessions') {
    throw httpError('Deze supportsessie heeft uitsluitend leesrechten. Beëindig de supportsessie voordat je gegevens wijzigt.',403,'SUPPORT_READ_ONLY');
  }
}

export function parseJson(value, fallback = {}) { try { return JSON.parse(value || ''); } catch { return fallback; } }
export function companyView(row) {
  if (!row) return null;
  if(row.access_scope==='projects')return {id:row.id,slug:row.slug,name:row.name,status:row.status,accessScope:'projects',moduleIds:effectiveCompanyModules(row)};
  const settings=parseJson(row.settings_json);
  const starterDemo=settings?._starterDemo||null,trialStart=settings?._trialStart||null;
  const moduleIds=effectiveCompanyModules(row);
  const modular=isModularPlan(row.plan_key);
  const paid=modular?effectiveCompanyModules({...row,capacity_trial_until:null,planboard_trial_until:null}):[];
  const expires=(id,date)=>moduleIds.includes(id)&&!paid.includes(id)?date||null:null;
  if(settings&&typeof settings==='object')delete settings._welcomeEmail;
  if(settings&&typeof settings==='object')delete settings._starterDemo;
  if(settings&&typeof settings==='object')delete settings._trialStart;
  if(settings&&typeof settings==='object')delete settings._starterSector;
  return { id:row.id, slug:row.slug, name:row.name, status:row.status, contactEmail:row.contact_email,
    settings, starterDemo, trialStart, planKey:row.plan_key, seatLimit:row.seat_limit == null ? null : Number(row.seat_limit),
    accessScope:row.access_scope||'company',moduleIds,
    ...(modular?{moduleTrialUntil:{capaciteit:expires('capaciteit',row.capacity_trial_until),planbord:expires('planbord',row.planboard_trial_until)}}:{}),
    fileQuotaBytes:Number(row.file_quota_bytes), billingStatus:row.billing_status, accessUntil:row.billing_access_until, trial:trialView(row), createdAt:row.created_at, updatedAt:row.updated_at };
}
export function memberView(row) {
  return { email:row.email, displayName:row.display_name || row.email, display_name:row.display_name || row.email,
    role:row.role, accessScope:row.access_scope||'company',active:Boolean(Number(row.active)), departmentIds:parseJson(row.department_ids_json,[]), created_at:row.created_at,lastSeenAt:row.last_seen_at||null };
}
export function isPlatformAdmin(email, env = {}) {
  // Bootstrapping the legacy company's first admin must never grant authority
  // over other companies or their commercial settings.
  const configured = String(env.CWS_PLATFORM_ADMIN_EMAILS || '').split(/[\s,;]+/).filter(Boolean).map(x=>x.toLowerCase());
  const account = String(email || '').trim().toLowerCase();
  return Boolean(account) && configured.includes(account);
}
export function selectedCompanyId(request) {
  const cookies = String(request.headers.get('Cookie') || '').split(';');
  const raw = cookies.map(x=>x.trim()).find(x=>x.startsWith(COMPANY_COOKIE+'='));
  if (!raw) return '';
  try { const id=decodeURIComponent(raw.slice(COMPANY_COOKIE.length+1)); return /^[a-zA-Z0-9_-]{1,80}$/.test(id) ? id : '__invalid__'; } catch { return '__invalid__'; }
}
export function companyCookie(id, request) {
  return `${COMPANY_COOKIE}=${encodeURIComponent(id)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=2592000${new URL(request.url).protocol==='https:' ? '; Secure' : ''}`;
}
export function scopedDatabase(db, tenantId) {
  return { prepare:db.prepare.bind(db), batch:db.batch.bind(db), exec:db.exec?.bind(db), cwsTenantId:tenantId };
}
export async function identityContext(context) {
  const db=context.env?.DB;
  if (!db) throw httpError('D1-binding DB ontbreekt.',500,'D1_BINDING_MISSING');
  await requireRuntimeSchema(db);
  const identity=await requireIdentity(context);
  // This is a stale-tab guard, never a source of authentication. Access/local
  // test authentication above remains authoritative for every operation.
  if(context.request.headers.has('X-CWS-Identity') &&
    String(context.request.headers.get('X-CWS-Identity')||'').trim().toLowerCase()!==identity.email){
    throw httpError('Het ingelogde account is gewijzigd. Open de bedrijfsomgeving opnieuw.',409,'IDENTITY_CONTEXT_CHANGED');
  }
  const platform=isPlatformAdmin(identity.email,context.env);
  const supportId=cookieValue(context.request,SUPPORT_COOKIE);
  let supportSession=null;
  if(supportId && new URL(context.request.url).pathname!=='/api/support-sessions') {
    if(!platform)throw httpError('De supportsessie hoort bij een ander account.',403,'SUPPORT_SESSION_INVALID');
    supportSession=await readSupportSession(db,supportId,identity.email);
    if(!supportSession)throw httpError('De supportsessie is verlopen of de toestemming is ingetrokken. Beëindig de supportsessie.',403,'SUPPORT_SESSION_EXPIRED');
    assertWritePermission(context.request,supportSession);
  }
  return {db,identity,isPlatformAdmin:platform&&!supportSession,supportSession,supportSessionId:supportId};
}
export async function syncInternalMembership(db, email, env = {}) {
  // Only legacy app_users belong to the legacy company. New external-company
  // identities are deliberately NOT inserted into app_users.
  const projectMember=await db.prepare("SELECT access_scope FROM cws_memberships WHERE company_id='internal' AND lower(email)=lower(?)").bind(email).first();
  if(projectMember?.access_scope==='projects')return null;
  let user=await getUser(db,email);
  if (!user) {
    try { user=await getAuthorizedUser(db,email,env); }
    catch(error) { if (!['USER_NOT_PROVISIONED','USER_INACTIVE'].includes(error.code)) throw error; }
  }
  if (!user) return null;
  const existing=await db.prepare("SELECT display_name,role,active,department_ids_json FROM cws_memberships WHERE company_id='internal' AND lower(email)=lower(?)").bind(email).first();
  const departments=JSON.stringify(user.departmentIds||[]);
  if(existing && existing.display_name===user.display_name && existing.role===user.role && Number(existing.active)===Number(user.active) && existing.department_ids_json===departments) return user;
  await db.prepare(`INSERT INTO cws_memberships(company_id,email,display_name,role,active,department_ids_json)
    VALUES('internal',?,?,?,?,?) ON CONFLICT(company_id,email) DO UPDATE SET
    display_name=excluded.display_name,role=excluded.role,active=excluded.active,department_ids_json=excluded.department_ids_json,updated_at=CURRENT_TIMESTAMP`)
    .bind(user.email,user.display_name,user.role,Number(user.active),JSON.stringify(user.departmentIds||[])).run();
  return user;
}
export async function listMemberships(db,email,env={}) {
  await syncInternalMembership(db,email,env);
  const rows=await db.prepare(`SELECT c.*,m.role,m.department_ids_json,m.display_name,m.access_scope,m.active AS membership_active
    FROM cws_memberships m JOIN cws_companies c ON c.id=m.company_id
    WHERE lower(m.email)=lower(?) AND m.active=1 ORDER BY CASE c.id WHEN 'internal' THEN 0 ELSE 1 END,c.name,c.id`).bind(email).all();
  return rows.results||[];
}
export async function requireCompanyContext(context,{admin=false,allowInactive=false,requireExpectedCompany=false}={}) {
  const base=await identityContext(context);
  if(base.supportSession) {
    const company=await base.db.prepare('SELECT * FROM cws_companies WHERE id=?').bind(base.supportSession.company_id).first();
    if(!company)throw httpError('Bedrijfsomgeving niet gevonden.',404,'COMPANY_NOT_FOUND');
    const expected=String(context.request.headers.get('X-CWS-Company')||'');
    if(expected&&expected!==company.id)throw httpError('De supportsessie hoort bij een andere bedrijfsomgeving.',409,'COMPANY_CONTEXT_CHANGED');
    if(admin)throw httpError('De supportsessie heeft uitsluitend leesrechten.',403,'SUPPORT_READ_ONLY');
    const {member,accessScope,projectGrants}=base.supportSession.target;
    company.access_scope=accessScope;
    const user={email:base.identity.email,display_name:base.identity.email,supportSubjectEmail:member.email,role:'viewer',active:1,departmentIds:parseJson(member.department_ids_json,[]),accessScope,projectGrants,planKey:company.plan_key,moduleIds:effectiveCompanyModules(company),tenantId:company.id,companyName:company.name,supportReadOnly:true};
    if(accessScope==='projects'){
      const path=new URL(context.request.url).pathname;
      if(!new Set(['/api/state','/api/identity','/api/project-members','/api/preferences','/api/revisions','/api/planboards']).has(path))throw httpError('Deze functie valt buiten de afgesproken planningtoegang.',403,'PROJECT_SCOPE_FORBIDDEN');
      if(base.supportSession.project_id&&path==='/api/planboards')throw httpError('Deze supportsessie is beperkt tot de afgesproken Gantt-planning.',403,'PROJECT_SCOPE_FORBIDDEN');
      if(!projectGrants.length&&path!=='/api/identity'&&path!=='/api/planboards'&&path!=='/api/preferences')throw httpError('De projecttoegang is ingetrokken.',403,'PROJECT_ACCESS_REVOKED');
      if(!['/api/identity','/api/planboards','/api/preferences'].includes(path))requireModule(user,'gantt');
    }
    return {...base,db:scopedDatabase(base.db,company.id),rawDb:base.db,user,tenantId:company.id,company};
  }
  const memberships=await listMemberships(base.db,base.identity.email,context.env||{});
  const selected=selectedCompanyId(context.request);
  if (!selected && memberships.length>1) throw httpError('Kies een bedrijfsomgeving.',409,'COMPANY_SELECTION_REQUIRED');
  const requested=selected || memberships[0]?.id || '';
  const company=memberships.find(row=>row.id===requested);
  if (!company) {
    const legacy=await getUser(base.db,base.identity.email);
    if (!selected && legacy && !Number(legacy.active)) throw httpError('Gebruiker is inactief.',403,'USER_INACTIVE');
    throw httpError('Geen toegang tot deze bedrijfsomgeving.',403,selected?'COMPANY_FORBIDDEN':'USER_NOT_PROVISIONED');
  }
  const expected=String(context.request.headers.get('X-CWS-Company')||'');
  if (expected && expected!==requested) throw httpError('De bedrijfsomgeving is gewijzigd. Herlaad voordat u verdergaat.',409,'COMPANY_CONTEXT_CHANGED');
  if (requireExpectedCompany && requested!=='internal' && !expected) throw httpError('Bevestig de actieve bedrijfsomgeving.',428,'COMPANY_CONTEXT_REQUIRED');
  if (!allowInactive && company.status!=='active') throw httpError(company.status==='pending'?'De bedrijfsomgeving wacht op activering.':'Deze bedrijfsomgeving is gepauzeerd.',403,'COMPANY_NOT_ACTIVE',{status:company.status});
  if (!allowInactive && company.billing_access_until && new Date(company.billing_access_until).getTime()<=Date.now()) throw httpError('Het abonnement moet worden vernieuwd.',403,'SUBSCRIPTION_EXPIRED');
  const trial=trialView(company);
  if(!allowInactive&&trial.enabled&&trial.status!=='active'&&!company.billing_access_until)throw httpError(trial.status==='scheduled'?'De proefperiode is nog niet begonnen.':'De proefperiode is afgelopen.',403,'TRIAL_NOT_ACTIVE',{trial});
  const accessScope=company.access_scope||'company';
  const projectGrants=await readUserProjectGrants(base.db,requested,base.identity.email);
  const user={email:base.identity.email,display_name:company.display_name||base.identity.email,role:company.role,active:1,departmentIds:parseJson(company.department_ids_json,[]),accessScope,projectGrants,planKey:company.plan_key,moduleIds:effectiveCompanyModules(company),tenantId:requested,companyName:company.name};
  if(accessScope==='projects') {
    const path=new URL(context.request.url).pathname;
    const permitted=new Set(['/api/state','/api/identity','/api/project-members','/api/invitations','/api/chain-planning','/api/project-task-update','/api/dayplanning-command','/api/preferences','/api/revisions','/api/planboards','/api/support-sessions']);
    if(!permitted.has(path))throw httpError('Deze functie valt buiten uw projecttoegang.',403,'PROJECT_SCOPE_FORBIDDEN');
    if(!projectGrants.length&&!['/api/identity','/api/support-sessions'].includes(path))throw httpError('Uw projecttoegang is verlopen of ingetrokken.',403,'PROJECT_ACCESS_REVOKED');
    // Board sharing is checked per board. Personal preferences and identity
    // contain no planning and remain available for those separate links.
    if(!['/api/identity','/api/planboards','/api/preferences','/api/support-sessions'].includes(path))requireModule(user,'gantt');
  }
  if (admin && (user.role!=='admin'||accessScope==='projects')) throw httpError('Alleen een bedrijfsbeheerder mag deze handeling uitvoeren.',403,'ADMIN_REQUIRED');
  return {...base,db:scopedDatabase(base.db,requested),rawDb:base.db,user,tenantId:requested,company};
}
export async function requirePlatformContext(context) {
  const base=await identityContext(context);
  if (!base.isPlatformAdmin) throw httpError('Alleen de platformbeheerder heeft toegang.',403,'PLATFORM_ADMIN_REQUIRED');
  return base;
}
export function memberError(error) {
  const text=String(error?.message||error);
  if (/CWS_LAST_ADMIN_REQUIRED|last_active_admin/i.test(text)) return httpError('De laatste actieve beheerder moet behouden blijven.',409,'LAST_ADMIN_REQUIRED');
  if (/CWS_PLATFORM_SUSPENDED/i.test(text)) return httpError('De platformbeheerder heeft deze toegang ingetrokken.',409,'PLATFORM_SUSPENDED');
  if (/CWS_SEAT_LIMIT/i.test(text)) return httpError('Het maximum aantal actieve gebruikers is bereikt.',409,'SEAT_LIMIT_REACHED');
  return error;
}
export async function provisionCompany(db,{id,name,ownerEmail,ownerName,contactEmail,status='pending',startTrial=false,maxAdminCompanies=null,welcomeLanguage=null,starterDemo=false,starterLanguage='nl',starterSector=null}={}) {
  const companyId=id ? cleanString(id,{max:80,field:'Bedrijfs-ID',allowEmpty:false,pattern:/^[a-zA-Z0-9_-]+$/}) : `co_${crypto.randomUUID().replace(/-/g,'')}`;
  const companyName=cleanString(name,{max:140,field:'Bedrijfsnaam',allowEmpty:false});
  const email=normalizeEmail(ownerEmail);
  const displayName=cleanString(ownerName||email.split('@')[0],{max:100,field:'Naam',allowEmpty:false});
  const contact=contactEmail ? normalizeEmail(contactEmail) : email;
  if(typeof starterDemo!=='boolean')throw httpError('Kies geldige startgegevens.',400,'STARTER_DEMO_INVALID');
  if(starterSector!==null&&!trialSector(starterSector))throw httpError('Kies een geldige branche.',400,'STARTER_SECTOR_INVALID');
  const demo=starterDemo?createStarterDemo({locale:starterLanguage,sector:starterSector}):null;
  const settings={...(starterSector?{_starterSector:starterSector}:{}),...(startTrial?{_signupTrial:true,_trialStart:{version:1,sector:starterSector}}:{}),...(welcomeLanguage===null?{}:{_welcomeEmail:{version:1,status:'pending',language:language(welcomeLanguage),recipient:email}}),...(demo?{_starterDemo:demo.metadata}:{})};
  if (!COMPANY_STATUSES.includes(status)) throw httpError('Ongeldige bedrijfsstatus.',400,'COMPANY_STATUS_INVALID');
  if(maxAdminCompanies!==null&&(!Number.isSafeInteger(maxAdminCompanies)||maxAdminCompanies<1))throw new TypeError('maxAdminCompanies moet een positief geheel getal zijn.');
  const existing=await db.prepare('SELECT * FROM cws_companies WHERE id=?').bind(companyId).first();
  if (existing) {
    const owner=await db.prepare("SELECT email FROM cws_memberships WHERE company_id=? AND lower(email)=lower(?) AND role='admin' AND active=1").bind(companyId,email).first();
    if (!owner) throw httpError('Deze bedrijfs-ID is al in gebruik.',409,'COMPANY_EXISTS');
    if(existing.name!==companyName||existing.contact_email!==contact||Boolean(parseJson(existing.settings_json,{})._signupTrial)!==startTrial||((parseJson(existing.settings_json,{})._starterSector||parseJson(existing.settings_json,{})._trialStart?.sector||null)!==starterSector))throw httpError('Deze aanvraag is al voor andere bedrijfsgegevens gebruikt.',409,'COMPANY_REQUEST_CONFLICT');
    return existing;
  }
  const slug=companyName.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,45)+'-'+companyId.slice(-8);
  try {
    // D1 executes this batch in one transaction. Recheck the signup limit at
    // the insert, so concurrent requests cannot each claim the last place.
    // changes() ties each child insert to the preceding successful insert;
    // a skipped parent must never attach a membership to an existing company.
    const started=Date.now();
    const results=await db.batch([
      db.prepare(`INSERT INTO cws_companies(id,slug,name,status,contact_email,settings_json,trial_enabled,trial_starts_at,trial_ends_at,plan_key,module_ids_json,seat_limit)
        SELECT ?,?,?,?,?,?,?,?,?,?,?,? WHERE ? IS NULL OR
        (SELECT COUNT(*) FROM cws_memberships WHERE lower(email)=lower(?) AND role='admin')<?`)
        .bind(companyId,slug,companyName,status,contact,JSON.stringify(settings),startTrial?1:0,startTrial?new Date(started).toISOString():null,startTrial?new Date(started+14*86400000).toISOString():null,
          startTrial?'gantt-trial':'manual',startTrial?'["projecten","gantt","instellingen"]':'["*"]',startTrial?5:null,maxAdminCompanies,email,maxAdminCompanies),
      db.prepare("INSERT INTO cws_memberships(company_id,email,display_name,role,active) SELECT ?,?,?,'admin',1 WHERE changes()=1").bind(companyId,email,displayName),
      db.prepare('INSERT INTO app_state(tenant_id,state_key,state_json,version,updated_by) SELECT ?,?,?,?,? WHERE changes()=1').bind(companyId,'main',demo?JSON.stringify(demo.state):DEFAULT_STATE_JSON,1,email)
    ]);
    if(!Number(results[0]?.meta?.changes??results[0]?.changes))throw httpError('Neem contact op om meer bedrijfsomgevingen toe te voegen.',429,'COMPANY_LIMIT_REACHED');
  } catch(error) {
    const retry=await db.prepare("SELECT c.* FROM cws_companies c JOIN cws_memberships m ON m.company_id=c.id WHERE c.id=? AND lower(m.email)=lower(?) AND m.role='admin' AND m.active=1").bind(companyId,email).first();
    if(retry) {
      if(retry.name===companyName && retry.contact_email===contact && Boolean(parseJson(retry.settings_json,{})._signupTrial)===startTrial&&((parseJson(retry.settings_json,{})._starterSector||parseJson(retry.settings_json,{})._trialStart?.sector||null)===starterSector))return retry;
      throw httpError('Deze aanvraag is al voor andere bedrijfsgegevens gebruikt.',409,'COMPANY_REQUEST_CONFLICT');
    }
    throw error;
  }
  await writeAudit(scopedDatabase(db,companyId),email,'company_created',{name:companyName,status},'company',companyId);
  return db.prepare('SELECT * FROM cws_companies WHERE id=?').bind(companyId).first();
}
