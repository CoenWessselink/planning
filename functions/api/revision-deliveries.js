import {assertSameOrigin,canWriteState,errorResponse,httpError,json,optionsResponse} from './_shared.js';
import {cleanString,normalizeEmail,readJsonBody} from './_validation.js';
import {identityContext,requireCompanyContext} from './_tenancy.js';
import {requireModule} from './_module_scope.js';
import {storedFileResponse} from './files.js';
import {sendRevisionEmail} from './_mail.js';

const key=(value,field)=>cleanString(value,{field,max:120,allowEmpty:false,pattern:/^[a-zA-Z0-9._:-]+$/});
const missing=()=>httpError('Deze gedeelde revisie is niet beschikbaar.',404,'DISPATCH_NOT_FOUND');
const view=row=>({id:row.id,projectId:row.project_id,revisionId:row.revision_id,recipient:row.recipient,
  createdBy:row.actor,createdAt:row.created_at,expiresAt:row.expires_at,mailStatus:row.mail_status,
  acknowledgedAt:row.acknowledged_at,revokedAt:row.revoked_at});

// A link is restricted to this frozen revision. Both the sender's current
// authority and the recipient's current full-project access must still hold.
const available=`revoked_at IS NULL AND julianday(expires_at)>julianday('now')
  AND EXISTS(SELECT 1 FROM cws_companies c JOIN cws_memberships sender ON sender.company_id=c.id
    WHERE c.id=d.company_id AND c.status='active' AND sender.email=d.actor AND sender.active=1
      AND sender.role IN ('planner','admin') AND sender.access_scope='company'
      AND (c.billing_access_until IS NULL OR julianday(c.billing_access_until)>julianday('now'))
      AND (c.trial_enabled=0 OR c.billing_access_until IS NOT NULL OR
        (julianday(c.trial_starts_at)<=julianday('now') AND julianday(c.trial_ends_at)>julianday('now')))
      AND EXISTS(SELECT 1 FROM json_each(c.module_ids_json) WHERE value IN ('*','gantt')))
  AND EXISTS(SELECT 1 FROM cws_memberships reader WHERE reader.company_id=d.company_id
    AND reader.email=d.recipient AND reader.active=1 AND (reader.access_scope='company' OR EXISTS(
      SELECT 1 FROM cws_project_members g WHERE g.company_id=d.company_id AND g.email=d.recipient
      AND g.project_id=d.project_id AND g.scope_kind='project' AND g.active=1
      AND (g.expires_at IS NULL OR julianday(g.expires_at)>julianday('now')))))
  AND (d.company_id<>'internal' OR NOT EXISTS(SELECT 1 FROM app_users u
    WHERE lower(u.email) IN (lower(d.recipient),lower(d.actor)) AND u.active=0))`;

async function manager(context,write){
  const scope=await requireCompanyContext(context,{requireExpectedCompany:write});
  requireModule(scope.user,'gantt');
  if(!canWriteState(scope.user) || scope.user.accessScope==='projects')throw httpError('Geen rechten om deze revisie te delen.',403,'WRITE_FORBIDDEN');
  return scope;
}
async function reader(context){
  const scope=await identityContext(context);
  if(scope.supportSession)throw missing();
  return scope;
}
export async function onRequestGet(context){
  try{
    const q=new URL(context.request.url).searchParams;
    if(q.has('id')){
      const {db,identity}=await reader(context);
      const row=await db.prepare(`SELECT d.*,r.pdf_file_id,r.sequence_no,r.rev_no,r.snapshot_json,r.presentation_json
        FROM cws_revision_dispatch d JOIN app_revisions r ON r.tenant_id=d.company_id
          AND r.project_id=d.project_id AND r.revision_id=d.revision_id
        WHERE d.id=? AND d.recipient=? AND ${available}`).bind(key(q.get('id'),'Deellink'),identity.email).first();
      if(!row)throw missing();
      if(q.get('format')==='pdf'){
        if(!row.pdf_file_id)throw missing();
        const file=await db.prepare('SELECT * FROM cws_files WHERE id=? AND company_id=? AND project_id=?')
          .bind(row.pdf_file_id,row.company_id,row.project_id).first();
        if(!file)throw missing();
        return await storedFileResponse(context,db,file,{verifyObject:true});
      }
      return json({ok:true,delivery:view(row),revision:{id:row.revision_id,sequence:row.sequence_no,revNo:row.rev_no,
        hasPdf:Boolean(row.pdf_file_id),snapshot:JSON.parse(row.snapshot_json),presentation:JSON.parse(row.presentation_json)}});
    }
    const {db,tenantId}=await manager(context,false);
    const list=await db.prepare(`SELECT * FROM cws_revision_dispatch WHERE company_id=? AND project_id=? AND revision_id=?
      ORDER BY created_at DESC,id DESC`).bind(tenantId,key(q.get('projectId'),'Project'),key(q.get('revisionId'),'Revisie')).all();
    return json({ok:true,deliveries:list.results.map(view)});
  }catch(error){return errorResponse(error);}
}

export async function onRequestPost(context){
  try{
    assertSameOrigin(context.request,context.env);
    const body=await readJsonBody(context.request,8192);
    if(body.action==='acknowledge'){
      const {db,identity}=await reader(context);
      const row=await db.prepare(`UPDATE cws_revision_dispatch AS d SET acknowledged_at=COALESCE(acknowledged_at,?)
        WHERE id=? AND recipient=? AND ${available} RETURNING acknowledged_at`)
        .bind(new Date().toISOString(),key(body.id,'Deellink'),identity.email).first();
      if(!row)throw missing();
      return json({ok:true,acknowledgedAt:row.acknowledged_at});
    }
    const {db,tenantId,identity}=await manager(context,true);
    if(body.action==='revoke'){
      const row=await db.prepare(`UPDATE cws_revision_dispatch SET revoked_at=COALESCE(revoked_at,?)
        WHERE id=? AND company_id=? RETURNING *`).bind(new Date().toISOString(),key(body.id,'Deellink'),tenantId).first();
      if(!row)throw missing();
      return json({ok:true,delivery:view(row)});
    }
    if(body.action!=='share'||typeof body.sendEmail!=='boolean')throw httpError('Kies een geldige verzendactie.',400,'DISPATCH_INVALID');
    const project=key(body.projectId,'Project'),revision=key(body.revisionId,'Revisie');
    const requestId=key(body.requestId,'Aanvraag'),recipient=normalizeEmail(body.recipient);
    if(/[<>\u0000-\u001f]/.test(recipient))throw httpError('Ongeldig e-mailadres.',400,'EMAIL_INVALID');
    const origin=new URL(context.env.CWS_APP_URL||context.request.url);
    if(origin.protocol!=='https:' && !['localhost','127.0.0.1'].includes(origin.hostname))throw httpError('App-adres ontbreekt.',503,'APP_URL_INVALID');
    const link=id=>new URL('/api/revision-deliveries?id='+encodeURIComponent(id),origin.origin).href;
    const id=crypto.randomUUID(),now=Date.now();
    const result=await db.prepare(`INSERT INTO cws_revision_dispatch
      (id,company_id,project_id,revision_id,request_id,actor,recipient,created_at,expires_at,notify,mail_status)
      SELECT ?,?,?,?,?,?,?,?,?,?,? FROM app_revisions r WHERE r.tenant_id=? AND r.project_id=? AND r.revision_id=?
      AND EXISTS(SELECT 1 FROM cws_memberships m WHERE m.company_id=r.tenant_id AND m.email=? AND m.active=1
        AND (m.access_scope='company' OR EXISTS(SELECT 1 FROM cws_project_members g WHERE g.company_id=r.tenant_id
          AND g.email=m.email AND g.project_id=r.project_id AND g.scope_kind='project' AND g.active=1
          AND (g.expires_at IS NULL OR julianday(g.expires_at)>julianday('now')))))
      ON CONFLICT(company_id,actor,request_id) DO NOTHING`)
      .bind(id,tenantId,project,revision,requestId,identity.email,recipient,new Date(now).toISOString(),
        new Date(now+7*86400000).toISOString(),body.sendEmail?1:0,body.sendEmail?'sending':'not_requested',
        tenantId,project,revision,recipient).run();
    const lookup=()=>db.prepare('SELECT * FROM cws_revision_dispatch WHERE company_id=? AND actor=? AND request_id=?')
      .bind(tenantId,identity.email,requestId).first();
    let row=await lookup();
    if(!row)throw httpError('Controleer de revisie en de projecttoegang van de ontvanger.',409,'PROJECT_ACCESS_REQUIRED');
    if(row.recipient!==recipient||row.project_id!==project||row.revision_id!==revision||Boolean(row.notify)!==body.sendEmail)
      throw httpError('Het aanvraagkenmerk hoort bij een andere verzending.',409,'REQUEST_CONFLICT');
    if(result.meta.changes && body.sendEmail){
      const live=await db.prepare(`SELECT 1 AS allowed FROM cws_revision_dispatch d WHERE id=? AND ${available}`).bind(id).first();
      if(!live)throw missing();
      const sent=await sendRevisionEmail(context.env,row,link(id));
      await db.prepare('UPDATE cws_revision_dispatch SET mail_status=?,provider_id=? WHERE id=?')
        .bind(sent.status,sent.id,id).run();
      row=await lookup();
    }
    return json({ok:true,delivery:view(row),url:link(row.id),replayed:!result.meta.changes},result.meta.changes?201:200);
  }catch(error){return errorResponse(error);}
}
export function onRequestOptions(context){return optionsResponse('GET,POST,OPTIONS',context.request);}
export function onRequest(){return json({ok:false},405,{Allow:'GET,POST,OPTIONS'});}
