import { assertSameOrigin,errorResponse,httpError,json,optionsResponse,writeAudit } from './_shared.js';
import { normalizeEmail,readJsonBody,cleanString } from './_validation.js';
import { sha256Hex } from './_state_storage.js';
import { identityContext,requireCompanyContext,scopedDatabase,companyCookie,memberError,companyView } from './_tenancy.js';
import { validateMember } from './users.js';
const DAYS=7;
function invitationView(row){return {id:row.id,email:row.email,displayName:row.display_name,role:row.role,departmentIds:JSON.parse(row.department_ids_json||'[]'),status:row.status,deliveryStatus:row.delivery_status,expiresAt:row.expires_at,createdAt:row.created_at,acceptedAt:row.accepted_at,personalMessage:row.personal_message||'',initialOwner:Boolean(Number(row.initial_owner))};}
function escapeHtml(text){return String(text).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
async function sendInvitation(context,invite,company,url){
  const key=String(context.env?.RESEND_API_KEY||''),from=String(context.env?.CWS_MAIL_FROM||'');
  if(!key||!from)return {status:'not_configured',id:null};
  try {
    const response=await fetch('https://api.resend.com/emails',{method:'POST',headers:{Authorization:`Bearer ${key}`,'Content-Type':'application/json','Idempotency-Key':`cws-invitation-${invite.id}`},body:JSON.stringify({from,to:[invite.email],subject:`Uitnodiging voor ${company.name} in CWS Planning`,text:`${invite.personalMessage?invite.personalMessage+'\n\n':''}U bent uitgenodigd voor ${company.name}. Open ${url} en log in met ${invite.email}. De uitnodiging is zeven dagen geldig.`,html:`${invite.personalMessage?'<p>'+escapeHtml(invite.personalMessage).replace(/\n/g,'<br>')+'</p>':''}<p>U bent uitgenodigd voor <strong>${escapeHtml(company.name)}</strong>.</p><p><a href="${escapeHtml(url)}">Uitnodiging openen</a></p><p>Log in met ${escapeHtml(invite.email)}. De uitnodiging is zeven dagen geldig.</p>`}),signal:AbortSignal.timeout(15000)});
    const result=await response.json().catch(()=>({}));
    return response.ok&&result.id?{status:'sent',id:String(result.id).slice(0,200)}:{status:'failed',id:null};
  }catch{return {status:'failed',id:null};}
}
export async function onRequestGet(context){
  try {
    const token=new URL(context.request.url).searchParams.get('token');
    if(token){
      const {db,identity}=await identityContext(context);
      const row=await db.prepare('SELECT i.*,c.name AS company_name FROM cws_invitations i JOIN cws_companies c ON c.id=i.company_id WHERE i.token_hash=? AND lower(i.email)=lower(?)').bind(await sha256Hex(token),identity.email).first();
      if(!row)throw httpError('Uitnodiging niet gevonden voor dit e-mailadres.',404,'INVITATION_NOT_FOUND');
      return json({ok:true,invitation:invitationView(row),companyName:row.company_name,expired:new Date(row.expires_at).getTime()<=Date.now()});
    }
    const {db,tenantId}=await requireCompanyContext(context,{admin:true,allowInactive:true});
    const rows=await db.prepare('SELECT * FROM cws_invitations WHERE company_id=? ORDER BY created_at DESC LIMIT 200').bind(tenantId).all();
    return json({ok:true,invitations:(rows.results||[]).map(invitationView),emailConfigured:Boolean(context.env?.RESEND_API_KEY&&context.env?.CWS_MAIL_FROM)});
  }catch(e){return errorResponse(e);}
}
async function accept(context,body){
  const {db,identity}=await identityContext(context),token=cleanString(body.token,{max:200,field:'Uitnodiging',allowEmpty:false});
  const hash=await sha256Hex(token),now=new Date().toISOString();
  const invitation=await db.prepare('SELECT * FROM cws_invitations WHERE token_hash=? AND lower(email)=lower(?)').bind(hash,identity.email).first();
  if(!invitation)throw httpError('Uitnodiging niet gevonden voor dit e-mailadres.',404,'INVITATION_NOT_FOUND');
  if(invitation.status!=='pending'||invitation.expires_at<=now)throw httpError('Deze uitnodiging is gebruikt, ingetrokken of verlopen.',410,'INVITATION_EXPIRED');
  const company=await db.prepare('SELECT * FROM cws_companies WHERE id=?').bind(invitation.company_id).first();
  if(company.status!=='active'&&!(Number(invitation.initial_owner)&&company.status==='pending'))throw httpError('Deze bedrijfsomgeving is nog niet actief.',403,'COMPANY_NOT_ACTIVE');
  const scoped=scopedDatabase(db,company.id);
  const u=await validateMember(scoped,{email:identity.email,displayName:invitation.display_name,role:invitation.role,departmentIds:JSON.parse(invitation.department_ids_json),active:true});
  const gate="EXISTS(SELECT 1 FROM cws_invitations WHERE id=? AND token_hash=? AND status='pending' AND expires_at>?)";
  const statements=[];
  if(company.id==='internal'){
    statements.push(db.prepare(`INSERT INTO app_users(email,display_name,role,active) SELECT ?,?,?,1 WHERE ${gate} ON CONFLICT(email) DO UPDATE SET display_name=excluded.display_name,role=excluded.role,active=1`).bind(u.email,u.displayName,u.role,invitation.id,hash,now));
    statements.push(db.prepare(`DELETE FROM app_user_departments WHERE lower(user_email)=lower(?) AND ${gate}`).bind(u.email,invitation.id,hash,now));
    for(const dept of u.departmentIds)statements.push(db.prepare(`INSERT INTO app_user_departments(user_email,department_id) SELECT ?,? WHERE ${gate}`).bind(u.email,dept,invitation.id,hash,now));
  }
  statements.push(db.prepare(`INSERT INTO cws_memberships(company_id,email,display_name,role,active,department_ids_json)
    SELECT ?,?,?,?,1,? WHERE ${gate} ON CONFLICT(company_id,email) DO UPDATE SET display_name=excluded.display_name,role=excluded.role,active=1,department_ids_json=excluded.department_ids_json,updated_at=CURRENT_TIMESTAMP`).bind(company.id,u.email,u.displayName,u.role,JSON.stringify(u.departmentIds),invitation.id,hash,now));
  statements.push(db.prepare("UPDATE cws_invitations SET status='accepted',accepted_at=? WHERE id=? AND token_hash=? AND status='pending' AND expires_at>?").bind(now,invitation.id,hash,now));
  let results;try{results=await db.batch(statements);}catch(e){throw memberError(e);}
  if(!Number(results.at(-1)?.meta?.changes||0))throw httpError('Deze uitnodiging is al verwerkt.',409,'INVITATION_ALREADY_USED');
  await writeAudit(scoped,identity.email,'invitation_accepted',{invitationId:invitation.id},'invitation',invitation.id);
  return json({ok:true,company:companyView(company),selectedCompanyId:company.id},200,{'Set-Cookie':companyCookie(company.id,context.request),'X-CWS-Company':company.id});
}
export async function onRequestPost(context){
  try {
    assertSameOrigin(context.request,context.env||{});
    const body=await readJsonBody(context.request,16000);
    if(body.action==='accept')return await accept(context,body);
    const {db,identity,tenantId,company}=await requireCompanyContext(context,{admin:true,requireExpectedCompany:true});
    if(body.action==='revoke'){
      const result=await db.prepare("UPDATE cws_invitations SET status='revoked' WHERE id=? AND company_id=? AND status='pending'").bind(String(body.id||''),tenantId).run();
      if(!Number(result.meta?.changes||0))throw httpError('Openstaande uitnodiging niet gevonden.',404,'INVITATION_NOT_FOUND');
      await writeAudit(db,identity.email,'invitation_revoked',{invitationId:body.id},'invitation',body.id);
      return json({ok:true});
    }
    let input=body;
    if(body.action==='resend'){
      const previous=await db.prepare("SELECT * FROM cws_invitations WHERE id=? AND company_id=? AND status='pending'").bind(String(body.id||''),tenantId).first();
      if(!previous)throw httpError('Openstaande uitnodiging niet gevonden.',404,'INVITATION_NOT_FOUND');
      input={email:previous.email,displayName:previous.display_name,role:previous.role,departmentIds:JSON.parse(previous.department_ids_json),personalMessage:previous.personal_message||''};
    }else if(body.action&&body.action!=='create')throw httpError('Onbekende uitnodigingshandeling.',400,'ACTION_INVALID');
    const u=await validateMember(db,input);
    const personalMessage=cleanString(input.personalMessage||'',{max:2000,field:'Persoonlijk bericht'});
    const existing=await db.prepare('SELECT active FROM cws_memberships WHERE company_id=? AND lower(email)=lower(?)').bind(tenantId,u.email).first();
    if(company.seat_limit!==null&&!Number(existing?.active)){
      const count=await db.prepare('SELECT COUNT(*) AS n FROM cws_memberships WHERE company_id=? AND active=1').bind(tenantId).first();
      if(Number(count.n)>=Number(company.seat_limit))throw httpError('Het maximum aantal actieve gebruikers is bereikt.',409,'SEAT_LIMIT_REACHED');
    }
    const id=crypto.randomUUID(),token=crypto.randomUUID().replace(/-/g,'')+crypto.randomUUID().replace(/-/g,''),hash=await sha256Hex(token);
    const expires=new Date(Date.now()+DAYS*86400000).toISOString();
    await db.batch([
      db.prepare("UPDATE cws_invitations SET status='revoked' WHERE company_id=? AND lower(email)=lower(?) AND status='pending'").bind(tenantId,u.email),
      db.prepare('INSERT INTO cws_invitations(id,company_id,email,display_name,role,department_ids_json,token_hash,expires_at,created_by,personal_message) VALUES(?,?,?,?,?,?,?,?,?,?)').bind(id,tenantId,u.email,u.displayName,u.role,JSON.stringify(u.departmentIds),hash,expires,identity.email,personalMessage)
    ]);
    const configuredOrigin=String(context.env?.CWS_APP_ORIGIN||context.env?.CWS_APP_URL||new URL(context.request.url).origin).replace(/\/$/,'');
    const url=new URL('/uitnodiging/',configuredOrigin);url.searchParams.set('token',token);
    const delivery=await sendInvitation(context,{id,email:u.email,personalMessage},company,url.href);
    await db.prepare('UPDATE cws_invitations SET delivery_status=?,provider_message_id=? WHERE id=? AND company_id=?').bind(delivery.status,delivery.id,id,tenantId).run();
    await writeAudit(db,identity.email,'invitation_created',{targetEmail:u.email,role:u.role,deliveryStatus:delivery.status},'invitation',id);
    const row=await db.prepare('SELECT * FROM cws_invitations WHERE id=? AND company_id=?').bind(id,tenantId).first();
    return json({ok:true,invitation:invitationView(row),inviteUrl:url.href,emailSent:delivery.status==='sent',deliveryStatus:delivery.status},201);
  }catch(e){return errorResponse(e);}
}
export function onRequestOptions(){return optionsResponse('GET,POST,OPTIONS');}
export function onRequest(){return json({ok:false,error:'Method not allowed.'},405,{Allow:'GET,POST,OPTIONS'});}
