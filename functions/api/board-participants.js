import {PLANBOARD_PACKAGE_SQL} from './_module_scope.js';
import {assertSameOrigin,errorResponse,httpError,json,optionsResponse} from './_shared.js';
import {cleanString,normalizeEmail,readJsonBody} from './_validation.js';
import {identityContext,requireCompanyContext,scopedDatabase,companyCookie} from './_tenancy.js';
import {sha256Hex} from './_state_storage.js';
import {selectBoardV1} from './_board_selection.js';
import {assertWorkboardPublication} from './_workboard_publication.js';
import {sendBoardInvitationEmail} from './_mail.js';
import {customerMailUrl} from './_mail_layout.js';
const now=()=>new Date().toISOString(),missing=()=>httpError('De borduitnodiging of toegang is niet beschikbaar.',404,'BOARD_PARTICIPANT_NOT_FOUND');
const key=value=>cleanString(value,{max:120,field:'Bord',allowEmpty:false,pattern:/^[a-zA-Z0-9._:-]+$/});
const invalid=()=>httpError('Controleer de deelnemer, rol, kolommen en einddatum.',400,'BOARD_PARTICIPANT_INVALID');
const adminGate=(company,actor)=>({sql:`EXISTS(SELECT 1 FROM cws_memberships a JOIN cws_companies c ON c.id=a.company_id WHERE c.id=? AND a.email=? COLLATE NOCASE AND a.active=1 AND a.access_scope='company' AND a.role='admin' AND c.status='active'
 AND (c.billing_access_until IS NULL OR julianday(c.billing_access_until)>julianday('now')) AND (c.trial_enabled=0 OR c.billing_access_until IS NOT NULL OR (julianday(c.trial_starts_at)<=julianday('now') AND julianday(c.trial_ends_at)>julianday('now')))
 AND ${PLANBOARD_PACKAGE_SQL})`,values:[company,actor]});
function recipientGate(company,email,role){return {sql:`NOT EXISTS(SELECT 1 FROM cws_memberships m WHERE m.company_id=? AND m.email=? COLLATE NOCASE AND m.active=0)
 AND (?<>'internal' OR NOT EXISTS(SELECT 1 FROM app_users u WHERE u.email=? COLLATE NOCASE AND u.active=0))
 AND (?='viewer' OR EXISTS(SELECT 1 FROM cws_memberships m WHERE m.company_id=? AND m.email=? COLLATE NOCASE AND m.active=1 AND m.access_scope='company' AND (m.role='admin' OR (?='planner' AND m.role='planner'))))`,values:[company,email,company,email,role,company,email,role]};}
async function permitted(db,company,actor,email,role){const a=adminGate(company,actor),r=recipientGate(company,email,role);return Boolean(await db.prepare(`SELECT 1 WHERE ${a.sql} AND ${r.sql}`).bind(...a.values,...r.values).first());}
async function manager(context){const scope=await requireCompanyContext(context,{admin:true,requireExpectedCompany:context.request.method!=='GET'});if(scope.supportSession)throw httpError('De supportsessie heeft alleen leesrechten.',403,'SUPPORT_READ_ONLY');const a=adminGate(scope.tenantId,scope.identity.email);if(!await scope.db.prepare('SELECT 1 WHERE '+a.sql).bind(...a.values).first())throw httpError('Geen rechten voor borddeelnemers.',403,'BOARD_PARTICIPANT_FORBIDDEN');return scope;}
async function board(db,company,id){const row=await db.prepare('SELECT * FROM cws_planboard_versions WHERE company_id=? AND board_id=? ORDER BY version DESC LIMIT 1').bind(company,id).first();if(!row)throw missing();return {...row,document:JSON.parse(row.document_json),frozen:Boolean(await db.prepare('SELECT 1 FROM cws_workboard_sources WHERE company_id=? AND board_id=?').bind(company,id).first())};}
function invitationView(row){const expired=row.status==='pending'&&row.expires_at<=now();return {id:row.id,email:row.email,displayName:row.display_name,role:row.role,columns:JSON.parse(row.scope_json).columns,status:expired?'expired':row.status,deliveryStatus:row.delivery_status,expiresAt:row.expires_at,accessExpiresAt:row.access_expires_at,createdAt:row.created_at,createdBy:row.created_by,acceptedAt:row.accepted_at,personalMessage:row.personal_message,language:row.language};}
function participantView(row){return {email:row.email,role:row.role,expiresAt:row.expires_at,active:Boolean(row.active)&&row.expires_at>now(),grantedBy:row.granted_by,createdAt:row.created_at,updatedAt:row.updated_at};}
function publicDocument(doc,scope){const ids=new Set(scope.columns),columns=doc.columns.map((c,i)=>ids.has(c.id)&&!c.hidden?i:null).filter(i=>i!==null),rows=doc.rows.map((r,i)=>!r.hidden?i:null).filter(i=>i!==null);if(!columns.length||!rows.length)return {view:doc.view,columns:columns.map(i=>({id:'c'+i,name:doc.columns[i].name})),rows:[]};return selectBoardV1(doc,{scope:'visible',rows,columns});}
async function tokenContext(context,token,{accepted=false}={}){
 const base=await identityContext(context);if(base.supportSessionId)throw missing();const hash=await sha256Hex(cleanString(token,{max:200,field:'Link',allowEmpty:false}));
 const invite=await base.db.prepare('SELECT * FROM cws_board_invitations WHERE token_hash=? AND email=? COLLATE NOCASE').bind(hash,base.identity.email).first();if(!invite||invite.status==='revoked'||(invite.status==='pending'&&invite.expires_at<=now()))throw missing();
 if(invite.status==='pending'&&!await permitted(base.db,invite.company_id,invite.created_by,invite.email,invite.role))throw missing();
 const current=await board(base.db,invite.company_id,invite.board_id);const sourceScope={db:scopedDatabase(base.db,invite.company_id),tenantId:invite.company_id,user:{role:'admin'}};await assertWorkboardPublication(sourceScope,current.board_id,current.version,[invite.email],{scope:'visible'});
 let participant=null;
 if(accepted||invite.status==='accepted'){
  participant=await base.db.prepare('SELECT * FROM cws_board_participants WHERE company_id=? AND board_id=? AND email=? COLLATE NOCASE AND active=1 AND expires_at>? AND invitation_id=?').bind(invite.company_id,invite.board_id,invite.email,now(),invite.id).first();
  if(!participant||!await permitted(base.db,invite.company_id,participant.granted_by,invite.email,participant.role))throw missing();
  if(participant.membership_required&&!await base.db.prepare('SELECT 1 FROM cws_memberships WHERE company_id=? AND email=? COLLATE NOCASE AND active=1').bind(invite.company_id,invite.email).first())throw missing();
 }
 return {...base,invite,participant,current,hash};
}
export async function onRequestGet(context){try{
 const query=new URL(context.request.url).searchParams;if(query.has('token')){const a=await tokenContext(context,query.get('token'));const member=await a.db.prepare("SELECT 1 FROM cws_memberships WHERE company_id=? AND email=? COLLATE NOCASE AND active=1 AND access_scope='company'").bind(a.invite.company_id,a.identity.email).first();return json({ok:true,canOpenCompanyBoard:Boolean(a.participant&&member),invitation:{...invitationView(a.invite),boardId:a.current.board_id,boardName:a.current.name},...(a.participant?{board:{boardId:a.current.board_id,name:a.current.name,version:a.current.version,frozen:a.current.frozen,document:publicDocument(a.current.document,JSON.parse(a.participant.scope_json)),readOnly:true},participant:participantView(a.participant)}:{})});}
 const scope=await manager(context),id=key(query.get('boardId')),current=await board(scope.db,scope.tenantId,id),q=String(query.get('q')||'').trim().toLowerCase().slice(0,200);
 const members=await scope.db.prepare("SELECT email,display_name,role,access_scope FROM cws_memberships WHERE company_id=? AND active=1 AND access_scope='company' AND (?='' OR instr(lower(email),?)>0 OR instr(lower(display_name),?)>0) ORDER BY display_name,email LIMIT 500").bind(scope.tenantId,q,q,q).all();
 // The management list is separate from the personal link response. The
 // accepted invitation supplies the participant name even beyond the history
 // limit. A participant record alone is not proof of current company rights.
 const invitations=await scope.db.prepare(`SELECT i.*,v.name AS board_name FROM cws_board_invitations i
   LEFT JOIN cws_planboard_versions v ON v.company_id=i.company_id AND v.board_id=i.board_id AND v.version=i.first_version
   WHERE i.company_id=? AND i.board_id=? AND (?='' OR instr(lower(i.email),?)>0 OR instr(lower(i.display_name),?)>0)
   ORDER BY i.created_at DESC LIMIT 200`).bind(scope.tenantId,id,q,q,q).all();
 const participants=await scope.db.prepare(`SELECT p.*,i.display_name,m.role AS company_role,m.active AS membership_active,
     m.access_scope,g.email AS authorizing_admin
   FROM cws_board_participants p
   LEFT JOIN cws_board_invitations i ON i.company_id=p.company_id AND i.board_id=p.board_id AND i.id=p.invitation_id AND i.email=p.email
   LEFT JOIN cws_memberships m ON m.company_id=p.company_id AND m.email=p.email COLLATE NOCASE
   LEFT JOIN cws_memberships g ON g.company_id=p.company_id AND g.email=p.granted_by COLLATE NOCASE AND g.active=1 AND g.role='admin' AND g.access_scope='company'
   WHERE p.company_id=? AND p.board_id=? AND (?='' OR instr(lower(p.email),?)>0 OR instr(lower(i.display_name),?)>0)
   ORDER BY p.email`).bind(scope.tenantId,id,q,q,q).all();
 return json({ok:true,companyId:scope.tenantId,companyName:scope.company.name,board:{boardId:id,name:current.name,version:current.version,frozen:current.frozen,columns:current.document.columns.filter(c=>!c.hidden).map(c=>({id:c.id,name:c.name}))},
   inherited:members.results.map(m=>({email:m.email,displayName:m.display_name,role:m.role,source:'company'})),
   invitations:invitations.results.map(i=>({...invitationView(i),boardName:i.board_name||current.name})),
   participants:participants.results.map(p=>{
     const companyRole=p.membership_active&&p.access_scope==='company'?p.company_role:null;
     const accountBlocked=p.membership_active===0||Boolean(p.membership_required&&!p.membership_active);
     return {...participantView(p),displayName:p.display_name||p.email,companyRole,accountBlocked,grantorInactive:!p.authorizing_admin};
   })});
 }catch(error){return errorResponse(error);}}
function expiry(value){const time=Date.parse(value);if(!Number.isFinite(time)||time<=Date.now()||time>Date.now()+366*86400000)throw invalid();return new Date(time).toISOString();}
async function auditStatement(db,company,actor,action,id,metadata){return db.prepare(`INSERT INTO audit_log(tenant_id,actor_email,action,entity_type,entity_id,metadata_json) SELECT ?,?,?,'planboard',?,? WHERE changes()>0`).bind(company,actor,action,id,JSON.stringify(metadata));}
async function accept(context,body){
 const a=await tokenContext(context,body.token);if(a.invite.status==='accepted')return json({ok:true,accepted:true});
 const i=a.invite,ag=adminGate(i.company_id,i.created_by),rg=recipientGate(i.company_id,i.email,i.role),createdAt=now();
 const results=await a.db.batch([
  a.db.prepare(`UPDATE cws_board_invitations SET status='accepted',accepted_at=? WHERE id=? AND token_hash=? AND status='pending' AND expires_at>? AND access_expires_at>? AND ${ag.sql} AND ${rg.sql}`).bind(createdAt,i.id,a.hash,createdAt,createdAt,...ag.values,...rg.values),
  a.db.prepare(`INSERT INTO cws_board_participants(company_id,board_id,email,role,invitation_id,scope_json,expires_at,active,membership_required,granted_by,created_at,updated_at)
   SELECT ?,?,?,?,?,?,?,1,EXISTS(SELECT 1 FROM cws_memberships WHERE company_id=? AND email=? COLLATE NOCASE),?,?,? WHERE changes()=1
   ON CONFLICT(company_id,board_id,email) DO UPDATE SET role=excluded.role,invitation_id=excluded.invitation_id,scope_json=excluded.scope_json,expires_at=excluded.expires_at,active=1,membership_required=excluded.membership_required,granted_by=excluded.granted_by,updated_at=excluded.updated_at`).bind(i.company_id,i.board_id,i.email,i.role,i.id,i.scope_json,i.access_expires_at,i.company_id,i.email,i.created_by,createdAt,createdAt),
  await auditStatement(a.db,i.company_id,a.identity.email,'board_invitation_accepted',i.board_id,{invitationId:i.id,role:i.role})
 ]);if(!results[0].meta.changes)throw httpError('De uitnodiging is gewijzigd of verlopen.',409,'BOARD_INVITATION_CHANGED');return json({ok:true,accepted:true});
}
export async function onRequestPost(context){try{
 assertSameOrigin(context.request,context.env||{});const body=await readJsonBody(context.request,24000);if(!body||typeof body!=='object'||Array.isArray(body))throw invalid();if(body.action==='accept')return await accept(context,body);
 if(body.action==='open-company'){
  const a=await tokenContext(context,body.token,{accepted:true});
  if(!await a.db.prepare("SELECT 1 FROM cws_memberships WHERE company_id=? AND email=? COLLATE NOCASE AND active=1 AND access_scope='company'").bind(a.invite.company_id,a.identity.email).first())throw missing();
  const target='/app/?'+new URLSearchParams({app:'capaciteit-dagplanning',boardId:a.invite.board_id,expectedCompany:a.invite.company_id,lang:a.invite.language});
  return json({ok:true,openUrl:target},200,{'Set-Cookie':companyCookie(a.invite.company_id,context.request),'X-CWS-Company':a.invite.company_id});
 }
 const scope=await manager(context),{db,tenantId,identity,company}=scope,id=key(body.boardId),current=await board(db,tenantId,id),ag=adminGate(tenantId,identity.email);
 if(body.action==='remove'){
  const email=normalizeEmail(body.email);const results=await db.batch([db.prepare(`UPDATE cws_board_participants SET active=0,updated_at=? WHERE company_id=? AND board_id=? AND email=? COLLATE NOCASE AND ${ag.sql}`).bind(now(),tenantId,id,email,...ag.values),db.prepare(`UPDATE cws_board_invitations SET status='revoked',revoked_at=? WHERE company_id=? AND board_id=? AND email=? COLLATE NOCASE AND ${ag.sql}`).bind(now(),tenantId,id,email,...ag.values),await auditStatement(db,tenantId,identity.email,'board_participant_removed',id,{targetEmail:email})]);if(!results[0].meta.changes&&!results[1].meta.changes)throw missing();return json({ok:true,inheritedCompanyAccessUnchanged:true});
 }
 if(body.action==='set'){
  const email=normalizeEmail(body.email),role=body.role;if(!['viewer','planner','admin'].includes(role)||current.frozen&&role!=='viewer')throw invalid();const expiresAt=expiry(body.accessExpiresAt),rg=recipientGate(tenantId,email,role);if(!await permitted(db,tenantId,identity.email,email,role))throw httpError('De gekozen bordrol vereist bestaande passende bedrijfsrechten. Pas eerst de bedrijfstoegang aan.',403,'BOARD_ROLE_PREREQUISITE');
  const results=await db.batch([db.prepare(`UPDATE cws_board_participants SET role=?,expires_at=?,updated_at=?,granted_by=? WHERE company_id=? AND board_id=? AND email=? COLLATE NOCASE AND active=1 AND ${ag.sql} AND ${rg.sql}`).bind(role,expiresAt,now(),identity.email,tenantId,id,email,...ag.values,...rg.values),await auditStatement(db,tenantId,identity.email,'board_participant_updated',id,{targetEmail:email,role,expiresAt})]);if(!results[0].meta.changes)throw missing();return json({ok:true});
 }
 if(body.action==='revoke'){
  const results=await db.batch([db.prepare(`UPDATE cws_board_invitations SET status='revoked',revoked_at=? WHERE id=? AND company_id=? AND board_id=? AND status='pending' AND ${ag.sql}`).bind(now(),String(body.id||''),tenantId,id,...ag.values),await auditStatement(db,tenantId,identity.email,'board_invitation_revoked',id,{invitationId:body.id})]);if(!results[0].meta.changes)throw missing();return json({ok:true});
 }
 if(!['invite','resend'].includes(body.action)||typeof body.requestId!=='string'||!/^[a-zA-Z0-9._:-]{1,120}$/.test(body.requestId)||body.sendEmail!==undefined&&typeof body.sendEmail!=='boolean')throw invalid();
 let input=body,old=null;if(body.action==='resend'){old=await db.prepare("SELECT * FROM cws_board_invitations WHERE id=? AND company_id=? AND board_id=?").bind(String(body.id||''),tenantId,id).first();if(!old)throw missing();input={...body,email:old.email,displayName:old.display_name,role:old.role,columns:JSON.parse(old.scope_json).columns,accessExpiresAt:body.accessExpiresAt||old.access_expires_at,personalMessage:old.personal_message,language:old.language};}
 const email=normalizeEmail(input.email),displayName=cleanString(input.displayName||email,{max:100,field:'Naam',allowEmpty:false}),role=input.role||'viewer';if(/[<>\u0000-\u001f]/.test(email)||!['viewer','planner','admin'].includes(role)||current.frozen&&role!=='viewer')throw invalid();
 const accessExpiresAt=expiry(input.accessExpiresAt),personalMessage=cleanString(input.personalMessage||'',{max:2000,field:'Bericht'}),language=['nl','en','de'].includes(input.language)?input.language:'nl';
 if(!Array.isArray(input.columns)||!input.columns.length||new Set(input.columns).size!==input.columns.length||input.columns.some(k=>!current.document.columns.some(c=>c.id===k&&!c.hidden)))throw invalid();const selection=JSON.stringify({columns:input.columns});
 if(!await permitted(db,tenantId,identity.email,email,role))throw httpError('De gekozen bordrol vereist bestaande passende bedrijfsrechten. De uitnodiging wijzigt geen bedrijfsrechten.',403,'BOARD_ROLE_PREREQUISITE');await assertWorkboardPublication(scope,id,current.version,[email],{scope:'visible'});
 const activeParticipant=await db.prepare('SELECT 1 FROM cws_board_participants WHERE company_id=? AND board_id=? AND email=? COLLATE NOCASE AND active=1 AND expires_at>?').bind(tenantId,id,email,now()).first();
 const requestHash=await sha256Hex(JSON.stringify([id,email,role,selection,accessExpiresAt,personalMessage,language,Boolean(body.sendEmail),old?.id||null])),existing=await db.prepare('SELECT * FROM cws_board_invitations WHERE company_id=? AND created_by=? AND request_id=?').bind(tenantId,identity.email,body.requestId).first();
 if(existing){if(existing.request_hash!==requestHash)throw httpError('Dit aanvraagkenmerk is al gebruikt.',409,'REQUEST_CONFLICT');return json({ok:true,invitation:invitationView(existing),replayed:true});}
 if(old&&old.status!=='pending')throw missing();
 if(activeParticipant)throw httpError('Deze persoon is al deelnemer. Pas de bestaande bordrol aan.',409,'BOARD_ALREADY_PARTICIPANT');
 const inviteId=crypto.randomUUID(),token=crypto.randomUUID().replaceAll('-','')+crypto.randomUUID().replaceAll('-',''),tokenHash=await sha256Hex(token),createdAt=now(),expiresAt=new Date(Math.min(Date.now()+7*86400000,Date.parse(accessExpiresAt))).toISOString(),rg=recipientGate(tenantId,email,role);
 const url=new URL('/revisie/',String(context.env?.CWS_APP_ORIGIN||context.env?.CWS_APP_URL||new URL(context.request.url).origin));if(url.username||url.password)throw invalid();if(url.protocol!=='https:'&&!(url.protocol==='http:'&&['127.0.0.1','localhost'].includes(url.hostname)))throw invalid();url.searchParams.set('kind','board-invitation');url.searchParams.set('token',token);url.searchParams.set('lang',language);
 const commands=[];
 commands.push(db.prepare(`INSERT INTO cws_board_invitations(id,company_id,board_id,first_version,email,display_name,role,scope_json,token_hash,expires_at,access_expires_at,personal_message,language,created_by,created_at,request_id,request_hash,delivery_status)
 SELECT ?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,'not_requested' WHERE ${ag.sql} AND ${rg.sql} ${old?"AND EXISTS(SELECT 1 FROM cws_board_invitations previous WHERE previous.id=? AND previous.company_id=? AND previous.status='pending')":''} AND NOT EXISTS(SELECT 1 FROM cws_board_participants WHERE company_id=? AND board_id=? AND email=? COLLATE NOCASE AND active=1 AND expires_at>?) AND NOT EXISTS(SELECT 1 FROM cws_board_invitations WHERE company_id=? AND board_id=? AND email=? COLLATE NOCASE AND status='pending' AND expires_at>? AND id<>?)`).bind(inviteId,tenantId,id,current.version,email,displayName,role,selection,tokenHash,expiresAt,accessExpiresAt,personalMessage,language,identity.email,createdAt,body.requestId,requestHash,...ag.values,...rg.values,...(old?[old.id,tenantId]:[]),tenantId,id,email,createdAt,tenantId,id,email,createdAt,old?.id||''));if(old)commands.push(db.prepare(`UPDATE cws_board_invitations SET status='revoked',revoked_at=? WHERE id=? AND company_id=? AND status='pending' AND changes()=1`).bind(createdAt,old.id,tenantId));commands.push(await auditStatement(db,tenantId,identity.email,'board_invitation_created',id,{invitationId:inviteId,targetEmail:email,role,expiresAt,accessExpiresAt,sendEmail:Boolean(body.sendEmail),replacedInvitationId:old?.id||null}));
 const results=await db.batch(commands);if(!results[0].meta.changes)throw httpError('Er bestaat al een openstaande uitnodiging of de toegang is gewijzigd.',409,'BOARD_INVITATION_EXISTS');
 if(body.sendEmail){
  const claimed=await db.prepare(`UPDATE cws_board_invitations SET delivery_status='sending' WHERE id=? AND status='pending' AND delivery_status='not_requested' AND ${ag.sql} AND ${rg.sql}`).bind(inviteId,...ag.values,...rg.values).run();if(claimed.meta.changes){const sent=await sendBoardInvitationEmail(context.env||{},{id:inviteId,email,role,language,inviter:identity.email,boardName:current.name,personalMessage,expiresAt,accessExpiresAt},company,url.href);await db.prepare("UPDATE cws_board_invitations SET delivery_status=? WHERE id=? AND delivery_status='sending'").bind(sent.status==='sending'?'uncertain':sent.status,inviteId).run();}
 }
 const saved=await db.prepare('SELECT * FROM cws_board_invitations WHERE id=?').bind(inviteId).first();return json({ok:true,invitation:invitationView(saved),inviteUrl:customerMailUrl(url.href),replayed:false},201);
 }catch(error){return errorResponse(error);}}
export function onRequestOptions(context){return optionsResponse('GET,POST,OPTIONS',context.request);}
export function onRequest(){return json({ok:false},405,{Allow:'GET,POST,OPTIONS'});}
