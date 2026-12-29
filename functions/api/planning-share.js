import {ASSIGNMENT_PACKAGE_SQL,boardAvailable,isModularPlan,requireModule} from './_module_scope.js';
import {customerMailUrl} from './_mail_layout.js';
import {assertSameOrigin,errorResponse,httpError,json,optionsResponse,writeAudit} from './_shared.js';
import {cleanString,normalizeEmail,readJsonBody} from './_validation.js';
import {readActiveState,sha256Hex} from './_state_storage.js';
import {departmentIndex} from './_department_scope.js';
import {identityContext,requireCompanyContext,scopedDatabase,trialView} from './_tenancy.js';
import {invitationMailConfigured,sendPlanningShareEmail} from './_mail.js';
import {requestLanguage} from './_navigation.js';

const DAY=86400000;
const deny=()=>{throw httpError('U mag dit werkpakket niet delen.',403,'PLANNING_SHARE_FORBIDDEN');};
const required=(value,field,max=160)=>cleanString(value,{field,max,allowEmpty:false});
const short=(value,max=500)=>String(value??'').slice(0,max);
const rows=value=>Array.isArray(value)?value:[];
const number=value=>Number.isFinite(Number(value))?Number(value):0;
const stable=value=>Array.isArray(value)?value.map(stable):value&&typeof value==='object'?Object.fromEntries(Object.keys(value).sort().map(k=>[k,stable(value[k])])):value;
const fingerprint=work=>sha256Hex(JSON.stringify(stable(work)));

async function ensureShareSchema(db){
  try{await db.prepare('SELECT id FROM cws_planning_shares LIMIT 0').all();await db.prepare('SELECT id FROM cws_planning_share_checks LIMIT 0').all();}
  catch(error){if(/no such table|does not exist/i.test(String(error?.message)))throw httpError('De migratie voor werkpakketten delen ontbreekt.',503,'PLANNING_SHARE_MIGRATION_REQUIRED');throw error;}
}
function authorize(user,state,item){
  if(user?.supportReadOnly||user?.accessScope==='projects')deny();
  if(['admin','planner'].includes(user?.role))return;
  const index=departmentIndex(state),department=index.canonical(item?.departmentId||item?.department_id);
  if(user?.role==='afdelingsplanner'&&department&&(user.departmentIds||[]).includes(department))return;
  deny();
}
function findAssignment(state,id){
  const found=rows(state.planningAssignments).filter(item=>String(item?.id)===id&&!item.deleted&&!item.deletedAt);
  if(found.length!==1)throw httpError('Werkpakket niet beschikbaar. Sla de daginplanning eerst op.',404,'PLANNING_ASSIGNMENT_NOT_FOUND');
  const item=found[0],project=state.projects?.byId?.[item.projectId];
  if(!project||project.deleted||project.deletedAt||project.isDeleted)throw httpError('Het project van dit werkpakket is niet beschikbaar.',410,'PLANNING_ASSIGNMENT_UNAVAILABLE');
  return item;
}
export function safeWork(state,item,resources=Object.fromEntries(globalThis.CWS_DayPlanningModel.resources(state).map(row=>[row.id,row]))){
  const project=state.projects?.byId?.[item.projectId]||{},index=departmentIndex(state),departmentId=index.canonical(item.departmentId)||String(item.departmentId||'');
  const department=rows(state.settings?.tables?.departments).find(row=>String(row.id||row.name)===departmentId);
  return {
    id:String(item.id),projectId:String(item.projectId||''),project:{id:String(item.projectId||''),nr:short(project.nr,160),name:short(project.name||project.nr,240)},
    ganttTaskId:short(item.ganttTaskId||item.sourceTaskId,160),title:short(item.title,500),departmentId,departmentName:short(department?.name||departmentId,160),
    date:short(item.date,10),startTime:short(item.startTime,5),endTime:short(item.endTime,5),hours:number(item.hours),requiredPeople:number(item.requiredPeople),
    location:short(item.location,500),notes:short(item.notes,2000),releaseStatus:item.releaseStatus==='released'?'released':'concept',
    people:[...new Set(rows(item.employeeIds).map(String))].sort().map(id=>({id,name:short(resources[id]?.name||resources[id]?.displayName||id,160)})),
    resources:rows(item.resourceBookings).map(row=>{const id=String(row.resourceId||''),resource=resources[id]||{};return {id,name:short(resource.name||id,160),type:short(resource.type||'resource',100),customType:short(resource.customType,100),planningMode:short(resource.planningMode||'unique',30),quantity:number(row.quantity??1),unit:short(resource.unit||'stuks',50)};}).sort((a,b)=>a.id.localeCompare(b.id)),
    requirements:rows(item.requirements).map((row,i)=>({id:short(row.id||String(i),160),type:short(row.type,100),label:short(row.label,500),status:short(row.status||'pending',40),quantity:number(row.quantity),unit:short(row.unit,50),expectedAt:short(row.expectedAt,80)})).sort((a,b)=>a.id.localeCompare(b.id)),
  };
}
function companyAvailable(company){
  if(!company)throw httpError('Deze bedrijfsomgeving is niet beschikbaar.',403,'PLANNING_SHARE_COMPANY_UNAVAILABLE');
  if(isModularPlan(company.plan_key)&&!boardAvailable(company))deny();
  const trial=trialView(company);
  if(!company||company.status!=='active'||(company.billing_access_until&&Date.parse(company.billing_access_until)<=Date.now())||(trial.enabled&&trial.status!=='active'&&!company.billing_access_until))throw httpError('Deze gedeelde planning is niet beschikbaar. Neem contact op met de afzender.',403,'PLANNING_SHARE_COMPANY_UNAVAILABLE');
}
async function issuer(db,row,state,item){
  const member=await db.prepare('SELECT * FROM cws_memberships WHERE company_id=? AND lower(email)=lower(?) AND active=1').bind(row.company_id,row.created_by).first();
  if(!member)deny();
  if(row.company_id==='internal'){
    const legacy=await db.prepare('SELECT active,role FROM app_users WHERE lower(email)=lower(?)').bind(row.created_by).first();
    if(!legacy||!Number(legacy.active)||legacy.role!==member.role)deny();
  }
  let departmentIds=[];try{departmentIds=JSON.parse(member.department_ids_json||'[]');}catch{}
  authorize({role:member.role,accessScope:member.access_scope,departmentIds},state,item);
}
async function recipientAllowed(db,row){
  const blocked=await db.prepare('SELECT 1 AS blocked FROM cws_memberships WHERE company_id=? AND lower(email)=lower(?) AND active=0').bind(row.company_id,row.email).first();
  const legacy=row.company_id==='internal'?await db.prepare('SELECT active FROM app_users WHERE lower(email)=lower(?)').bind(row.email).first():null;
  if(blocked||(legacy&&!Number(legacy.active)))throw httpError('Deze gedeelde planning is niet beschikbaar voor dit account.',403,'PLANNING_SHARE_RECIPIENT_DISABLED');
}
function authorityGate(companyId,email,departmentId,stateVersion){
  return {sql:`EXISTS(SELECT 1 FROM app_state s WHERE s.tenant_id=? AND s.state_key='main' AND s.version=?)
    AND EXISTS(SELECT 1 FROM cws_memberships m JOIN cws_companies c ON c.id=m.company_id
      WHERE m.company_id=? AND lower(m.email)=lower(?) AND m.active=1 AND m.access_scope='company'
      AND ${ASSIGNMENT_PACKAGE_SQL} AND c.status='active' AND (c.billing_access_until IS NULL OR julianday(c.billing_access_until)>julianday('now'))
      AND (c.trial_enabled=0 OR c.billing_access_until IS NOT NULL OR (julianday(c.trial_starts_at)<=julianday('now') AND julianday(c.trial_ends_at)>julianday('now')))
      AND (m.role IN ('admin','planner') OR (m.role='afdelingsplanner' AND EXISTS(SELECT 1 FROM json_each(m.department_ids_json) d WHERE d.value=?)))
      AND (m.company_id<>'internal' OR EXISTS(SELECT 1 FROM app_users u WHERE lower(u.email)=lower(m.email) AND u.active=1 AND u.role=m.role)))`,
    values:[companyId,stateVersion,companyId,email,departmentId]};
}
async function atomic(db,gate,statements){
  const check=crypto.randomUUID();
  try{return await db.batch([db.prepare(`INSERT INTO cws_planning_share_checks(id,allowed) SELECT ?,CASE WHEN ${gate.sql} THEN 1 ELSE 0 END`).bind(check,...gate.values),...statements,db.prepare('DELETE FROM cws_planning_share_checks WHERE id=?').bind(check)]);}
  catch(error){if(/CWS_PLANNING_SHARE_CHANGED/.test(String(error?.message)))throw httpError('Planning of rechten zijn intussen gewijzigd. Herlaad het werkpakket.',409,'PLANNING_SHARE_CHANGED');throw error;}
}
function view(row,currentFingerprint=null){
  const expired=Date.parse(row.expires_at)<=Date.now(),stale=Boolean(currentFingerprint&&currentFingerprint!==row.fingerprint);
  const status=row.status==='revoked'?'revoked':expired?'expired':stale?'stale':row.status;
  return {id:row.id,assignmentId:row.assignment_id,projectId:row.project_id,departmentId:row.department_id,email:row.email,displayName:row.display_name,
    requireConfirmation:Boolean(row.require_confirmation),status,responseStatus:row.status,createdBy:row.created_by,createdAt:row.created_at,expiresAt:row.expires_at,
    version:Number(row.revision),stateVersion:Number(row.state_version),fingerprint:row.fingerprint,currentFingerprint,stale,expired,
    respondedAt:row.responded_at,comment:row.response_comment||'',responseFingerprint:row.response_fingerprint||null,
    confirmationValid:row.status==='accepted'&&!expired&&!stale,deliveryStatus:row.delivery_status,emailSent:row.delivery_status==='sent'};
}
async function tokenContext(context,token){
  const {db,identity}=await identityContext(context);await ensureShareSchema(db);
  const value=required(token,'Deellink',200),hash=await sha256Hex(value);
  const row=await db.prepare('SELECT * FROM cws_planning_shares WHERE token_hash=? AND lower(email)=lower(?)').bind(hash,identity.email).first();
  if(!row)throw httpError('Gedeeld werkpakket niet gevonden voor dit e-mailadres.',404,'PLANNING_SHARE_NOT_FOUND');
  if(row.status==='revoked'||Date.parse(row.expires_at)<=Date.now())throw httpError('Deze deellink is ingetrokken of verlopen.',410,'PLANNING_SHARE_EXPIRED');
  const company=await db.prepare('SELECT * FROM cws_companies WHERE id=?').bind(row.company_id).first();companyAvailable(company);await recipientAllowed(db,row);
  const membership=await db.prepare('SELECT active,access_scope FROM cws_memberships WHERE company_id=? AND lower(email)=lower(?)').bind(row.company_id,identity.email).first();
  const scoped=scopedDatabase(db,row.company_id),current=await readActiveState(scoped,{recover:false}),state=current.state||{},item=findAssignment(state,row.assignment_id);
  await issuer(db,row,state,item);
  const work=safeWork(state,item),currentFingerprint=await fingerprint(work);
  return {db,scoped,identity,row,company,current,item,work,currentFingerprint,hasCompanyAccess:Boolean(Number(membership?.active)&&membership?.access_scope==='company')};
}
export async function onRequestGet(context){
  try{
    const url=new URL(context.request.url),token=url.searchParams.get('token');
    if(token){const found=await tokenContext(context,token);return json({ok:true,share:view(found.row,found.currentFingerprint),work:found.work,companyName:short(found.company.name,240),currentFingerprint:found.currentFingerprint,hasCompanyAccess:found.hasCompanyAccess,grantsCompanyAccess:false});}
    const {db,user,tenantId}=await requireCompanyContext(context);await ensureShareSchema(db);
    if(isModularPlan(user.planKey))requireModule(user,'planbord');
    const assignmentId=required(url.searchParams.get('assignmentId'),'Werkpakket'),current=await readActiveState(db,{recover:false}),state=current.state||{},item=findAssignment(state,assignmentId);authorize(user,state,item);
    const currentFingerprint=await fingerprint(safeWork(state,item));
    const result=await db.prepare('SELECT * FROM cws_planning_shares WHERE company_id=? AND assignment_id=? ORDER BY created_at DESC LIMIT 200').bind(tenantId,assignmentId).all();
    return json({ok:true,shares:(result.results||[]).map(row=>view(row,currentFingerprint)),currentFingerprint,emailConfigured:invitationMailConfigured(context.env)});
  }catch(error){return errorResponse(error);}
}
async function respond(context,body){
  const found=await tokenContext(context,body.token),{db,scoped,identity,row,work,current,currentFingerprint}=found;
  if(!Number(row.require_confirmation))throw httpError('Voor dit werkpakket is geen bevestiging gevraagd.',400,'PLANNING_CONFIRMATION_NOT_REQUESTED');
  if(!['accepted','declined'].includes(body.response))throw httpError('Kies bevestigen of afwijzen.',400,'PLANNING_RESPONSE_INVALID');
  if(body.expectedFingerprint!==currentFingerprint)throw httpError('Het werkpakket is gewijzigd. Bekijk de actuele gegevens voordat u bevestigt.',409,'PLANNING_SHARE_RECONFIRM_REQUIRED',{currentFingerprint});
  const comment=cleanString(body.comment||'',{max:2000,field:'Reactie'}),now=new Date().toISOString();
  const authority=authorityGate(row.company_id,row.created_by,work.departmentId,current.version);
  const gate={sql:authority.sql+` AND EXISTS(SELECT 1 FROM cws_planning_shares p WHERE p.id=? AND p.revision=? AND p.status<>'revoked' AND p.token_hash=? AND lower(p.email)=lower(?) AND julianday(p.expires_at)>julianday('now'))
    AND NOT EXISTS(SELECT 1 FROM cws_memberships blocked WHERE blocked.company_id=? AND lower(blocked.email)=lower(?) AND blocked.active=0)
    AND (?<>'internal' OR NOT EXISTS(SELECT 1 FROM app_users blocked WHERE lower(blocked.email)=lower(?) AND blocked.active=0))`,
    values:[...authority.values,row.id,row.revision,row.token_hash,identity.email,row.company_id,identity.email,row.company_id,identity.email]};
  await atomic(db,gate,[db.prepare(`UPDATE cws_planning_shares SET status=?,responded_at=?,response_comment=?,response_fingerprint=?,fingerprint=?,snapshot_json=?,state_version=?,project_id=?,department_id=?,revision=revision+1 WHERE id=?`)
    .bind(body.response,now,comment,currentFingerprint,currentFingerprint,JSON.stringify(work),current.version,work.projectId,work.departmentId,row.id)]);
  await writeAudit(scoped,identity.email,'planning_share_responded',{shareId:row.id,assignmentId:row.assignment_id,response:body.response,fingerprint:currentFingerprint},'planning_share',row.id);
  const updated=await db.prepare('SELECT * FROM cws_planning_shares WHERE id=?').bind(row.id).first();
  return json({ok:true,share:view(updated,currentFingerprint),work,currentFingerprint,hasCompanyAccess:found.hasCompanyAccess,grantsCompanyAccess:false});
}
async function create(context,body){
  const {db,rawDb,identity,user,tenantId,company}=await requireCompanyContext(context,{requireExpectedCompany:true});await ensureShareSchema(db);
  if(isModularPlan(user.planKey))requireModule(user,'planbord');
  const current=await readActiveState(db,{recover:false}),state=current.state||{},assignmentId=required(body.assignmentId,'Werkpakket'),item=findAssignment(state,assignmentId);authorize(user,state,item);
  const email=normalizeEmail(body.email);if(/[<>\u0000-\u001f]/.test(email))throw httpError('Het e-mailadres is ongeldig.',400,'EMAIL_INVALID');
  const displayName=cleanString(body.displayName||email.split('@')[0],{max:100,field:'Naam',allowEmpty:false});
  if(body.requireConfirmation!==undefined&&typeof body.requireConfirmation!=='boolean')throw httpError('Kies of een bevestiging nodig is.',400,'CONFIRMATION_INVALID');
  if(body.sendEmail!==undefined&&typeof body.sendEmail!=='boolean')throw httpError('Kies expliciet of u een e-mail wilt versturen.',400,'DELIVERY_INVALID');
  const now=new Date().toISOString(),expiry=body.expiresAt===undefined?Date.now()+7*DAY:Date.parse(String(body.expiresAt));
  if(!Number.isFinite(expiry)||expiry<=Date.now()||expiry>Date.now()+30*DAY)throw httpError('Kies een vervaldatum binnen de komende dertig dagen.',400,'PLANNING_SHARE_EXPIRY_INVALID');
  const expiresAt=new Date(expiry).toISOString(),work=safeWork(state,item),hash=await fingerprint(work),id=crypto.randomUUID(),token=crypto.randomUUID().replace(/-/g,'')+crypto.randomUUID().replace(/-/g,''),tokenHash=await sha256Hex(token);
  await recipientAllowed(rawDb||db,{company_id:tenantId,email});
  const origin=String(context.env?.CWS_APP_ORIGIN||context.env?.CWS_APP_URL||new URL(context.request.url).origin);let shareUrl;
  try{shareUrl=new URL('/planning-delen/',origin);}catch{throw httpError('De app-origin voor de deellink is onjuist ingesteld.',503,'PLANNING_SHARE_ORIGIN_INVALID');}
  if(shareUrl.protocol!=='https:'&&!(shareUrl.protocol==='http:'&&['127.0.0.1','localhost'].includes(shareUrl.hostname)))throw httpError('De app-origin voor de deellink is onjuist ingesteld.',503,'PLANNING_SHARE_ORIGIN_INVALID');
  shareUrl.searchParams.set('token',token);shareUrl.searchParams.set('lang',requestLanguage(context.request));
  const status=body.requireConfirmation?'pending':'shared',gate=authorityGate(tenantId,identity.email,work.departmentId,current.version);
  await atomic(db,gate,[
    db.prepare("UPDATE cws_planning_shares SET status='revoked',revoked_at=?,revision=revision+1 WHERE company_id=? AND assignment_id=? AND lower(email)=lower(?) AND status<>'revoked'").bind(now,tenantId,assignmentId,email),
    // Claim the explicit send before provider I/O. If the response is interrupted,
    // the durable outcome remains uncertain rather than falsely "not requested".
    db.prepare(`INSERT INTO cws_planning_shares(id,company_id,assignment_id,project_id,department_id,email,display_name,require_confirmation,status,token_hash,snapshot_json,fingerprint,state_version,created_by,created_at,expires_at,delivery_status)
      VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).bind(id,tenantId,assignmentId,work.projectId,work.departmentId,email,displayName,body.requireConfirmation?1:0,status,tokenHash,JSON.stringify(work),hash,current.version,identity.email,now,expiresAt,body.sendEmail?'sending':'not_requested')
  ]);
  if(body.sendEmail){
    try{
      const delivery=await sendPlanningShareEmail(context.env,{id,email,displayName,requireConfirmation:Boolean(body.requireConfirmation),expiresAt,work},company,shareUrl.href);
      await db.prepare('UPDATE cws_planning_shares SET delivery_status=?,provider_message_id=? WHERE id=? AND company_id=?').bind(delivery.status,delivery.id,id,tenantId).run();
    }catch{
      // The share and send claim are already committed. Keep the link usable and
      // the outcome uncertain after interrupted delivery/bookkeeping; never retry.
    }
  }
  const row=await db.prepare('SELECT * FROM cws_planning_shares WHERE id=? AND company_id=?').bind(id,tenantId).first();
  await writeAudit(db,identity.email,'planning_share_created',{shareId:id,assignmentId,email,requireConfirmation:Boolean(body.requireConfirmation),deliveryStatus:row.delivery_status},'planning_share',id);
  return json({ok:true,share:view(row,hash),shareUrl:customerMailUrl(shareUrl.href),emailSent:row.delivery_status==='sent',deliveryStatus:row.delivery_status,emailConfigured:invitationMailConfigured(context.env)},201);
}
async function revoke(context,body){
  const {db,identity,user,tenantId}=await requireCompanyContext(context,{requireExpectedCompany:true});await ensureShareSchema(db);
  if(isModularPlan(user.planKey))requireModule(user,'planbord');
  const id=required(body.id,'Gedeeld werkpakket'),row=await db.prepare('SELECT * FROM cws_planning_shares WHERE id=? AND company_id=?').bind(id,tenantId).first();
  if(!row)throw httpError('Gedeeld werkpakket niet gevonden.',404,'PLANNING_SHARE_NOT_FOUND');
  const current=await readActiveState(db,{recover:false}),state=current.state||{};authorize(user,state,row);
  const gate=authorityGate(tenantId,identity.email,departmentIndex(state).canonical(row.department_id),current.version);
  await atomic(db,gate,[db.prepare("UPDATE cws_planning_shares SET status='revoked',revoked_at=?,revision=revision+1 WHERE id=? AND company_id=?").bind(new Date().toISOString(),id,tenantId)]);
  await writeAudit(db,identity.email,'planning_share_revoked',{shareId:id,assignmentId:row.assignment_id},'planning_share',id);
  return json({ok:true,id,status:'revoked'});
}
export async function onRequestPost(context){
  try{
    assertSameOrigin(context.request,context.env||{});const body=await readJsonBody(context.request,12000);
    if(!body||typeof body!=='object'||Array.isArray(body))throw httpError('Ongeldige aanvraag.',400,'BODY_INVALID');
    if(body.action==='respond')return await respond(context,body);
    if(body.action==='revoke')return await revoke(context,body);
    if(body.action&&body.action!=='create')throw httpError('Onbekende handeling.',400,'ACTION_INVALID');
    return await create(context,body);
  }catch(error){return errorResponse(error);}
}
export function onRequestOptions(){return optionsResponse('GET,POST,OPTIONS');}
export function onRequest(){return json({ok:false,error:'Method not allowed.'},405,{Allow:'GET,POST,OPTIONS'});}
