import { companyStorage, storageSource } from './_file_usage.js';
import {invitationTimestamp} from './_project_members.js';
import {customerMailUrl} from './_mail_layout.js';
import { language,requestLanguage } from './_navigation.js';
import { COMPANY_MODULES } from './_module_scope.js';
import { DEFAULT_STATE_JSON,assertSameOrigin,errorResponse,httpError,json,optionsResponse,writeAudit,prepareAudit } from './_shared.js';
import { cleanString,normalizeEmail,readJsonBody } from './_validation.js';
import { requirePlatformContext,companyView as customerCompanyView,provisionCompany,scopedDatabase,COMPANY_STATUSES,parseJson } from './_tenancy.js';
import { configuredCompanyModules } from './_module_scope.js';

// Platform administration edits commercial entitlements, including modules still
// in development. Customer identity and navigation use the released subset.
function companyView(row){return row?{...customerCompanyView(row),moduleIds:configuredCompanyModules(row)}:null;}
import { listCompanyUsers } from './users.js';
import {sha256Hex} from './_state_storage.js';
import {sendInvitationEmail} from './_mail.js';
import { createStarterDemo } from './_starter_demo.js';

export async function companyUsage(db,id){
  const source=await storageSource(db);
  const summary=await db.prepare(`SELECT COUNT(*) AS file_count,COALESCE(SUM(size_bytes),0) AS bytes,MAX(created_at) AS latest_upload FROM ${source} WHERE company_id=?`).bind(id).first();
  const categories=await db.prepare(`SELECT CASE WHEN content_type='cws/reservation' THEN 'Gereserveerd voor 4D' WHEN content_type='cws/model4d' THEN '4D-modellen' WHEN content_type LIKE 'image/%' THEN 'Afbeeldingen' WHEN content_type='application/pdf' THEN 'PDF' WHEN lower(name) LIKE '%.ifc' OR lower(name) LIKE '%.stp' OR lower(name) LIKE '%.step' THEN 'Modellen' ELSE 'Overige documenten' END AS category,COUNT(*) AS file_count,SUM(size_bytes) AS bytes FROM ${source} WHERE company_id=? GROUP BY category ORDER BY bytes DESC`).bind(id).all();
  return {fileCount:Number(summary?.file_count||0),usedBytes:Number(summary?.bytes||0),lastUploadAt:summary?.latest_upload||null,categories:(categories.results||[]).map(r=>({name:r.category,fileCount:Number(r.file_count),usedBytes:Number(r.bytes)}))};
}
function companyListView(r){return {...companyView(r),activeUsers:Number(r.active_users||0),pendingInvites:Number(r.pending_invites||0),usedBytes:Number(r.used_bytes||0),openTickets:Number(r.open_tickets||0),lastActivityAt:r.last_activity||null};}
export async function onRequestGet(context) {
  try {
    const {db,identity}=await requirePlatformContext(context),url=new URL(context.request.url);
    const q=String(url.searchParams.get('q')||'').trim().toLowerCase().slice(0,200),status=url.searchParams.get('status')||'',plan=url.searchParams.get('plan')||'';
    if(status&&!COMPANY_STATUSES.includes(status))throw httpError('Ongeldige bedrijfsstatus.',400,'COMPANY_STATUS_INVALID');
    const where=[],args=[];
    if(q){where.push('(instr(lower(c.name),?)>0 OR instr(lower(c.contact_email),?)>0 OR instr(lower(c.id),?)>0)');args.push(q,q,q);}
    if(status){where.push('c.status=?');args.push(status);}if(plan){where.push('c.plan_key=?');args.push(plan);}
    const source=await storageSource(db);
    const rows=await db.prepare(`SELECT c.*,(SELECT COUNT(*) FROM cws_memberships m WHERE m.company_id=c.id AND m.active=1) AS active_users,
      (SELECT COUNT(*) FROM cws_invitations i WHERE i.company_id=c.id AND i.status='pending' AND i.expires_at>strftime('%Y-%m-%dT%H:%M:%fZ','now')) AS pending_invites,
      (SELECT COALESCE(SUM(size_bytes),0) FROM ${source} f WHERE f.company_id=c.id) AS used_bytes,
      (SELECT COUNT(*) FROM cws_support_tickets t WHERE t.company_id=c.id AND t.status<>'resolved') AS open_tickets,
      (SELECT MAX(last_seen_at) FROM cws_memberships m WHERE m.company_id=c.id) AS last_activity
      FROM cws_companies c ${where.length?'WHERE '+where.join(' AND '):''} ORDER BY c.created_at DESC,c.id LIMIT 1001`).bind(...args).all();
    const companies=(rows.results||[]).slice(0,1000).map(companyListView);
    const counts=await db.prepare("SELECT COUNT(*) AS total,SUM(status='active') AS active,SUM(status='pending') AS pending,SUM(status='paused') AS paused FROM cws_companies").first();
    const tickets=await db.prepare("SELECT COUNT(*) AS n FROM cws_support_tickets WHERE status<>'resolved'").first();
    const usage=await db.prepare(`SELECT COALESCE(SUM(size_bytes),0) AS bytes FROM ${source}`).first();
    const plans=await db.prepare('SELECT DISTINCT plan_key FROM cws_companies ORDER BY plan_key').all();
    const companyId=url.searchParams.get('companyId');
    let detail={};
    if(companyId){
      const raw=await db.prepare('SELECT * FROM cws_companies WHERE id=?').bind(companyId).first();
      if(!raw)throw httpError('Bedrijf niet gevonden.',404,'COMPANY_NOT_FOUND');
      const administration=await db.prepare('SELECT * FROM cws_company_admin WHERE company_id=?').bind(companyId).first();
      const history=await db.prepare('SELECT id,actor_email,action,entity_type,entity_id,metadata_json,created_at FROM audit_log WHERE tenant_id=? ORDER BY id DESC LIMIT 100').bind(companyId).all();
      const invitations=await db.prepare('SELECT id,email,display_name,role,status,expires_at,created_at,initial_owner,created_by,project_id,project_role,delivery_status FROM cws_invitations WHERE company_id=? ORDER BY created_at DESC LIMIT 100').bind(companyId).all();
      const state=await db.prepare('SELECT version,updated_at,updated_by FROM app_state WHERE tenant_id=? AND state_key=?').bind(companyId,'main').first();
      detail={company:companyView(raw),users:await listCompanyUsers(scopedDatabase(db,companyId),companyId),usage:await companyUsage(db,companyId),administration:{contacts:parseJson(administration?.contacts_json,[]),notes:administration?.notes||'',updatedAt:administration?.updated_at||null,updatedBy:administration?.updated_by||null},history:(history.results||[]).map(r=>({...r,metadata:parseJson(r.metadata_json)})),invitations:(invitations.results||[]).map(i=>({...i,created_at:invitationTimestamp(i.created_at)})),state:state||null};
    }
    return json({ok:true,companies,hasMore:(rows.results||[]).length>1000,summary:{total:Number(counts.total),active:Number(counts.active||0),pending:Number(counts.pending||0),paused:Number(counts.paused||0),openTickets:Number(tickets.n),usedBytes:Number(usage.bytes)},plans:(plans.results||[]).map(r=>r.plan_key),user:{email:identity.email},...detail});
  }catch(e){return errorResponse(e);}
}
export async function onRequestPost(context) {
  try {
    assertSameOrigin(context.request,context.env||{});
    const {db,identity}=await requirePlatformContext(context),body=await readJsonBody(context.request,16000);
    if(body.action==='reissue-owner') {
      const companyId=cleanString(body.companyId,{max:80,field:'Bedrijf',allowEmpty:false});
      const old=await db.prepare("SELECT * FROM cws_invitations WHERE company_id=? AND initial_owner=1 AND status='pending' ORDER BY created_at DESC LIMIT 1").bind(companyId).first();
      const active=await db.prepare("SELECT COUNT(*) AS n FROM cws_memberships WHERE company_id=? AND role='admin' AND active=1").bind(companyId).first();
      if(!old||Number(active.n))throw httpError('De eerste beheerder heeft al toegang of er is geen openstaande uitnodiging.',409,'OWNER_INVITATION_NOT_PENDING');
      const id=crypto.randomUUID(),token=crypto.randomUUID().replace(/-/g,'')+crypto.randomUUID().replace(/-/g,''),hash=await sha256Hex(token),expiresAt=new Date(Date.now()+7*86400000).toISOString();
      await db.batch([db.prepare("UPDATE cws_invitations SET status='revoked' WHERE company_id=? AND initial_owner=1 AND status='pending'").bind(companyId),db.prepare("INSERT INTO cws_invitations(id,company_id,email,display_name,role,token_hash,expires_at,created_by,personal_message,initial_owner,delivery_status) VALUES(?,?,?,?,'admin',?,?,?,?,1,'not_configured')").bind(id,companyId,old.email,old.display_name,hash,expiresAt,identity.email,old.personal_message||'')]);
      const url=new URL('/uitnodiging/',context.env?.CWS_APP_ORIGIN||context.env?.CWS_APP_URL||new URL(context.request.url).origin);url.searchParams.set('token',token);url.searchParams.set('lang',requestLanguage(context.request));
      const company=await db.prepare('SELECT * FROM cws_companies WHERE id=?').bind(companyId).first();
      const delivery=await sendInvitationEmail(context.env,{id,email:old.email,inviter:'CWS Planning',expiresAt,companyRole:'admin',personalMessage:old.personal_message||''},company,url.href);
      await db.prepare('UPDATE cws_invitations SET delivery_status=?,provider_message_id=? WHERE id=? AND company_id=?').bind(delivery.status,delivery.id,id,companyId).run();
      await writeAudit(scopedDatabase(db,companyId),identity.email,'owner_invitation_reissued',{invitationId:id,previousInvitationId:old.id,deliveryStatus:delivery.status},'invitation',id);
      return json({ok:true,inviteUrl:customerMailUrl(url.href),emailSent:delivery.status==='sent',deliveryStatus:delivery.status},201);
    }
    if(body.action)throw httpError('Onbekende platformhandeling.',400,'ACTION_INVALID');
    const starterDemo=body.starterDemo===undefined?true:body.starterDemo;
    if(typeof starterDemo!=='boolean')throw httpError('Kies geldige startgegevens.',400,'STARTER_DEMO_INVALID');
    const starterLanguage=language(body.language,requestLanguage(context.request));
    if(body.inviteOwner===true){
      const name=cleanString(body.name,{max:140,field:'Bedrijfsnaam',allowEmpty:false}),ownerEmail=normalizeEmail(body.ownerEmail),ownerName=cleanString(body.ownerName||ownerEmail.split('@')[0],{max:100,field:'Naam',allowEmpty:false});
      const contact=body.contactEmail?normalizeEmail(body.contactEmail):ownerEmail,status=body.status||'pending';
      if(!['pending','active'].includes(status))throw httpError('Kies een geldige startstatus.',400,'COMPANY_STATUS_INVALID');
      const requestId=body.requestId===undefined?crypto.randomUUID():cleanString(body.requestId,{max:36,field:'Aanvraag',allowEmpty:false,pattern:/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i});
      const companyId=`co_${requestId.replace(/-/g,'')}`;
      const existing=await db.prepare('SELECT * FROM cws_companies WHERE id=?').bind(companyId).first();
      if(existing){const owned=await db.prepare('SELECT id,delivery_status FROM cws_invitations WHERE company_id=? AND initial_owner=1 AND lower(created_by)=lower(?) AND lower(email)=lower(?) ORDER BY created_at DESC,rowid DESC LIMIT 1').bind(companyId,identity.email,ownerEmail).first();if(!owned||existing.name!==name||existing.contact_email!==contact)throw httpError('Deze aanvraag is al voor andere bedrijfsgegevens gebruikt.',409,'COMPANY_REQUEST_CONFLICT');return json({ok:true,company:companyView(existing),initialOwnerPending:true,emailSent:owned.delivery_status==='sent',deliveryStatus:owned.delivery_status,resumed:true,inviteUrl:null},200);}
      const slug=name.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,45)+'-'+companyId.slice(-8);
      const inviteId=crypto.randomUUID(),token=crypto.randomUUID().replace(/-/g,'')+crypto.randomUUID().replace(/-/g,''),hash=await sha256Hex(token),expiresAt=new Date(Date.now()+7*86400000).toISOString();
      const personalMessage=cleanString(body.personalMessage||'',{max:2000,field:'Persoonlijk bericht'});
      const demo=starterDemo?createStarterDemo({locale:starterLanguage}):null;
      try { await db.batch([
        db.prepare('INSERT INTO cws_companies(id,slug,name,status,contact_email,settings_json) VALUES(?,?,?,?,?,?)').bind(companyId,slug,name,status,contact,JSON.stringify(demo?{_starterDemo:demo.metadata}:{})),
        db.prepare('INSERT INTO app_state(tenant_id,state_key,state_json,version,updated_by) VALUES(?,?,?,?,?)').bind(companyId,'main',demo?JSON.stringify(demo.state):DEFAULT_STATE_JSON,1,identity.email),
        db.prepare("INSERT INTO cws_invitations(id,company_id,email,display_name,role,token_hash,expires_at,created_by,personal_message,initial_owner,delivery_status) VALUES(?,?,?,?,'admin',?,?,?,?,1,'not_configured')").bind(inviteId,companyId,ownerEmail,ownerName,hash,expiresAt,identity.email,personalMessage)
      ]); } catch(error) {
        const retry=await db.prepare('SELECT c.*,i.delivery_status AS owner_delivery_status FROM cws_companies c JOIN cws_invitations i ON i.company_id=c.id WHERE c.id=? AND i.initial_owner=1 AND lower(i.created_by)=lower(?) AND lower(i.email)=lower(?) ORDER BY i.created_at DESC,i.rowid DESC LIMIT 1').bind(companyId,identity.email,ownerEmail).first();
        if(retry&&retry.name===name&&retry.contact_email===contact)return json({ok:true,company:companyView(retry),initialOwnerPending:true,emailSent:retry.owner_delivery_status==='sent',deliveryStatus:retry.owner_delivery_status,resumed:true,inviteUrl:null},200);
        throw error;
      }
      const url=new URL('/uitnodiging/',context.env?.CWS_APP_ORIGIN||context.env?.CWS_APP_URL||new URL(context.request.url).origin);url.searchParams.set('token',token);url.searchParams.set('lang',requestLanguage(context.request));
      const company=await db.prepare('SELECT * FROM cws_companies WHERE id=?').bind(companyId).first();
      const delivery=await sendInvitationEmail(context.env,{id:inviteId,email:ownerEmail,inviter:'CWS Planning',expiresAt,companyRole:'admin',personalMessage},company,url.href);
      await db.prepare('UPDATE cws_invitations SET delivery_status=?,provider_message_id=? WHERE id=? AND company_id=?').bind(delivery.status,delivery.id,inviteId,companyId).run();
      await writeAudit(scopedDatabase(db,companyId),identity.email,'platform_company_created',{ownerEmail,status,ownerInvitationRequired:true,deliveryStatus:delivery.status},'company',companyId);
      return json({ok:true,company:companyView(company),inviteUrl:customerMailUrl(url.href),emailSent:delivery.status==='sent',deliveryStatus:delivery.status,initialOwnerPending:true},201);
    }
    const company=await provisionCompany(db,{name:body.name,ownerEmail:body.ownerEmail||identity.email,ownerName:body.ownerName,contactEmail:body.contactEmail,status:body.status||'pending',starterDemo,starterLanguage});
    await writeAudit(scopedDatabase(db,company.id),identity.email,'platform_company_created',{ownerEmail:body.ownerEmail||identity.email,status:company.status},'company',company.id);
    return json({ok:true,company:companyView(company)},201);
  }catch(e){return errorResponse(e);}
}
function cleanContacts(value){
  if(!Array.isArray(value)||value.length>20)throw httpError('Gebruik maximaal twintig contactpersonen.',400,'CONTACTS_INVALID');
  if(value.some(c=>!c||typeof c!=='object'||Array.isArray(c)))throw httpError('Ongeldige contactpersoon.',400,'CONTACTS_INVALID');
  return value.map(c=>({name:cleanString(c.name,{max:140,field:'Contactnaam',allowEmpty:false}),email:c.email?normalizeEmail(c.email):'',phone:cleanString(c.phone||'',{max:80,field:'Telefoon'}),role:cleanString(c.role||'',{max:100,field:'Functie'})}));
}
function trialDate(value){
  if(value===null||value==='')return null;
  const date=String(value).slice(0,10),t=Date.parse(value),day=Date.parse(date+'T00:00:00Z');
  if(typeof value!=='string'||!Number.isFinite(t)||!/^\d{4}-\d{2}-\d{2}(T|$)/.test(value)||!Number.isFinite(day)||new Date(day).toISOString().slice(0,10)!==date)throw httpError('Ongeldige proefdatum.',400,'TRIAL_DATE_INVALID');
  return new Date(t).toISOString();
}
export async function onRequestPatch(context) {
  try {
    assertSameOrigin(context.request,context.env||{});
    const {db,identity}=await requirePlatformContext(context),body=await readJsonBody(context.request,32000);
    const id=cleanString(body.companyId,{max:80,field:'Bedrijf',allowEmpty:false});
    const company=await db.prepare('SELECT * FROM cws_companies WHERE id=?').bind(id).first();
    if(!company)throw httpError('Bedrijf niet gevonden.',404,'COMPANY_NOT_FOUND');
    const status=body.status===undefined?company.status:body.status;
    if(!COMPANY_STATUSES.includes(status))throw httpError('Ongeldige bedrijfsstatus.',400,'COMPANY_STATUS_INVALID');
    const name=body.name===undefined?company.name:cleanString(body.name,{max:140,field:'Bedrijfsnaam',allowEmpty:false});
    const contact=body.contactEmail===undefined?company.contact_email:normalizeEmail(body.contactEmail);
    const seats=body.seatLimit===undefined?company.seat_limit:body.seatLimit===null?null:Number(body.seatLimit);
    if(seats!==null&&(!Number.isInteger(seats)||seats<1||seats>100000))throw httpError('Ongeldige gebruikerslimiet.',400,'SEAT_LIMIT_INVALID');
    const active=await db.prepare('SELECT COUNT(*) AS n FROM cws_reserved_company_seats WHERE company_id=?').bind(id).first();
    if(seats!==null&&seats<Number(active.n))throw httpError('De limiet is lager dan het aantal actieve gebruikers.',409,'SEAT_LIMIT_BELOW_USAGE');
    if(body.moduleIds!==undefined&&(!Array.isArray(body.moduleIds)||body.moduleIds.length>30||body.moduleIds.some(x=>typeof x!=='string'||(x!=='*'&&!COMPANY_MODULES.includes(x)))))throw httpError('Ongeldige modulekeuze.',400,'MODULES_INVALID');
    const modules=body.moduleIds===undefined?company.module_ids_json:JSON.stringify([...new Set(body.moduleIds)]);
    const plan=body.planKey===undefined?company.plan_key:cleanString(body.planKey,{max:80,field:'Pakket',allowEmpty:false});
    const quota=body.fileQuotaBytes===undefined?Number(company.file_quota_bytes):Number(body.fileQuotaBytes);
    if(!Number.isSafeInteger(quota)||quota<0||quota>10737418240)throw httpError('Ongeldig opslagquotum.',400,'FILE_QUOTA_INVALID');
    const used=await companyStorage(db,id);
    if(quota<Number(used.bytes))throw httpError('Het quotum is lager dan de gebruikte opslag.',409,'FILE_QUOTA_BELOW_USAGE');
    if(body.trial!==undefined&&(!body.trial||typeof body.trial!=='object'||Array.isArray(body.trial)))throw httpError('Ongeldige proefperiode.',400,'TRIAL_INVALID');
    const trial=body.trial||{};
    if(trial.enabled!==undefined&&typeof trial.enabled!=='boolean')throw httpError('Kies of de proefperiode is ingeschakeld.',400,'TRIAL_INVALID');
    const trialEnabled=trial.enabled===undefined?Number(company.trial_enabled):trial.enabled===true?1:0;
    const start=trial.startsAt===undefined?company.trial_starts_at:trialDate(trial.startsAt),end=trial.endsAt===undefined?company.trial_ends_at:trialDate(trial.endsAt);
    if(trialEnabled&&(!start||!end||Date.parse(end)<=Date.parse(start)))throw httpError('Een proefperiode vereist een begin- en einddatum, met de einddatum na het begin.',400,'TRIAL_RANGE_INVALID');
    const trialReason=cleanString(trial.reason||'',{max:500,field:'Reden voor proefverlenging'}),sameDate=(a,b)=>a==null&&b==null||Date.parse(a)===Date.parse(b);
    const extending=Boolean(trialEnabled && company.trial_ends_at && (Date.parse(end)>Date.parse(company.trial_ends_at)||!Number(company.trial_enabled)));
    if(extending&&!trialReason.trim())throw httpError('Leg een reden vast voor het verlengen of opnieuw activeren van deze proefperiode.',400,'TRIAL_REASON_REQUIRED');
    if(trial.expected!==undefined){const expected=trial.expected;if(!expected||typeof expected!=='object'||Array.isArray(expected)||typeof expected.enabled!=='boolean')throw httpError('Ongeldige proefperiodevergelijking.',400,'TRIAL_EXPECTED_INVALID');if(expected.enabled!==Boolean(company.trial_enabled)||!sameDate(expected.startsAt??null,company.trial_starts_at)||!sameDate(expected.endsAt??null,company.trial_ends_at))throw httpError('De proefperiode is elders gewijzigd. Open de actuele bedrijfsgegevens opnieuw.',409,'TRIAL_VERSION_CONFLICT');}

    // Update only the values this request changes. Saving an internal note must
    // never restore stale package/seat data after a concurrent payment callback.
    const setters=[],values=[];
    for(const [key,column,value] of [['name','name',name],['status','status',status],['contactEmail','contact_email',contact],['seatLimit','seat_limit',seats],['moduleIds','module_ids_json',modules],['planKey','plan_key',plan],['fileQuotaBytes','file_quota_bytes',quota]]){
      if(body[key]!==undefined){setters.push(column+'=?');values.push(value);}
    }
    if(body.trial!==undefined){setters.push('trial_enabled=?','trial_starts_at=?','trial_ends_at=?');values.push(trialEnabled,start??null,end??null);}
    setters.push('updated_at=CURRENT_TIMESTAMP');
    const statements=[db.prepare('UPDATE cws_companies SET '+setters.join(',')+' WHERE id=?').bind(...values,id)];
    if(body.administration!==undefined){
      const prev=await db.prepare('SELECT * FROM cws_company_admin WHERE company_id=?').bind(id).first(),input=body.administration;
      if(!input||typeof input!=='object'||Array.isArray(input))throw httpError('Ongeldige beheergegevens.',400,'ADMINISTRATION_INVALID');
      const contacts=input.contacts===undefined?parseJson(prev?.contacts_json,[]):cleanContacts(input.contacts),notes=input.notes===undefined?prev?.notes||'':cleanString(input.notes,{max:10000,field:'Beheernotities'});
      statements.push(db.prepare('INSERT INTO cws_company_admin(company_id,contacts_json,notes,updated_by) VALUES(?,?,?,?) ON CONFLICT(company_id) DO UPDATE SET contacts_json=excluded.contacts_json,notes=excluded.notes,updated_by=excluded.updated_by,updated_at=CURRENT_TIMESTAMP').bind(id,JSON.stringify(contacts),notes,identity.email));
    }
    let trialGuardId=null;
    if(body.trial!==undefined){trialGuardId=crypto.randomUUID();statements.unshift(db.prepare('INSERT INTO cws_project_authority_checks(id,allowed) SELECT ?,CASE WHEN EXISTS(SELECT 1 FROM cws_companies WHERE id=? AND trial_enabled=? AND trial_starts_at IS ? AND trial_ends_at IS ?) THEN 1 ELSE 0 END').bind(trialGuardId,id,company.trial_enabled,company.trial_starts_at,company.trial_ends_at));statements.push(db.prepare('DELETE FROM cws_project_authority_checks WHERE id=?').bind(trialGuardId));}
    statements.push(prepareAudit(scopedDatabase(db,id),identity.email,'platform_company_updated',{fields:Object.keys(body),oldStatus:company.status,newStatus:status,...(trialReason?{trialReason}:{}),changes:{name:{old:company.name,new:name},planKey:{old:company.plan_key,new:plan},seatLimit:{old:company.seat_limit,new:seats},trial:{old:companyView(company).trial,new:{enabled:Boolean(trialEnabled),startsAt:start,endsAt:end}}}},'company',id));
    await db.batch(statements);
    return json({ok:true,company:companyView(await db.prepare('SELECT * FROM cws_companies WHERE id=?').bind(id).first())});
  }catch(e){
    if(/CWS_FILE_QUOTA_BELOW_USAGE/.test(String(e?.message||e)))return errorResponse(httpError('Het quotum is lager dan de gebruikte opslag.',409,'FILE_QUOTA_BELOW_USAGE'));
    if(/CWS_PROJECT_AUTHORITY_CHANGED/.test(String(e?.message||e)))return errorResponse(httpError('De proefperiode is elders gewijzigd. Open de actuele bedrijfsgegevens opnieuw.',409,'TRIAL_VERSION_CONFLICT'));return errorResponse(e);}
}
export const onRequestPut=onRequestPatch;
export function onRequestOptions(){return optionsResponse('GET,POST,PATCH,PUT,OPTIONS');}
export function onRequest(){return json({ok:false,error:'Method not allowed.'},405,{Allow:'GET,POST,PATCH,PUT,OPTIONS'});}
