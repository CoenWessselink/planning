import '../../js/core/dayplanning_model.js';
import {assertSameOrigin,canWriteState,errorResponse,httpError,json,optionsResponse} from './_shared.js';
import {cleanString,normalizeEmail,readJsonBody} from './_validation.js';
import {identityContext,requireCompanyContext} from './_tenancy.js';
import {requireModule} from './_module_scope.js';
import {storedFileResponse} from './files.js';
import {sendDueRevision, revisionAvailable, revisionReaderUrl} from './_revision_mail.js';

const key=(value,field)=>cleanString(value,{field,max:120,allowEmpty:false,pattern:/^[a-zA-Z0-9._:-]+$/});
const missing=()=>httpError('Deze gedeelde revisie is niet beschikbaar.',404,'DISPATCH_NOT_FOUND');
const view=row=>({id:row.id,projectId:row.project_id,revisionId:row.revision_id,recipient:row.recipient,
  createdBy:row.actor,createdAt:row.created_at,expiresAt:row.expires_at,mailStatus:row.mail_status,
  mailAttempts:row.mail_attempts,nextMailAttemptAt:row.mail_next_attempt_at,
  acknowledgedAt:row.acknowledged_at,revokedAt:row.revoked_at});

// Plain display values only. Keep the archived row, assignments and calendar private.
// The c1…c20 keys follow the fixed CWS_COLOR_MAP in js/core/store.js.
const barColors=['#2f6fbd','#16a34a','#f59e0b','#dc2626','#8b5cf6','#14b8a6','#f97316','#22c55e','#1e3a8a','#38bdf8',
  '#06b6d4','#ec4899','#db2777','#4f46e5','#92400e','#84cc16','#166534','#991b1b','#6b7280','#111827'];
function barAppearance(item,dates,stored){
  const key=item.colorKey||item.color;
  const appearance={};
  if(typeof key==='string'){
    if(/^c(?:[1-9]|1\d|20)$/.test(key))appearance.color=barColors[Number(key.slice(1))-1];
    else if(/^#(?:[\da-f]{3,4}|[\da-f]{6}|[\da-f]{8})$/i.test(key))appearance.color=key;
  }
  if(['rectangle','rounded','capsule'].includes(item.barShape))appearance.barShape=item.barShape;
  // A print selection can have different dates. Never infer working days from the elapsed period.
  if(dates.start && dates.end && dates.start===stored.start && dates.end===stored.end &&
    Number.isSafeInteger(stored.workdays) && stored.workdays>0 &&
    stored.workdays<=(Date.parse(dates.end)-Date.parse(dates.start))/86400000+1)appearance.workdays=stored.workdays;
  return appearance;
}

function revisionForRecipient(row){
  const snapshot=JSON.parse(row.snapshot_json)||{}, presentation=JSON.parse(row.presentation_json)||{};
  const date=value=>typeof value==='string' && globalThis.CWS_DayPlanningModel.validDate(value) ? value : undefined;
  const periodStart=date(presentation.period?.start),periodEnd=date(presentation.period?.end);
  const period=periodStart && periodEnd && periodStart<=periodEnd ? {start:periodStart,end:periodEnd} : undefined;
  const periodSelected=presentation.periodSelected===true;
  const sourceRows=Array.isArray(snapshot.rows)?snapshot.rows:[];
  const byId=new Map(sourceRows.filter(item=>item && (typeof item.id==='string' || Number.isFinite(item.id))).map(item=>[item.id,item]));
  const schedule=item=>Object.hasOwn(snapshot.sched||{},item.id)?snapshot.sched[item.id]||item:item;
  const project={name:typeof snapshot.project?.name==='string'?snapshot.project.name:undefined};
  const rows=[];
  function append(item,dates){
    rows.push({
      id:item.id,name:typeof item.name==='string'?item.name:undefined,title:typeof item.title==='string'?item.title:undefined,
      type:typeof item.type==='string'?item.type:undefined,milestone:typeof item.milestone==='boolean'?item.milestone:undefined,
      parent:byId.has(item.parent)?item.parent:undefined,start:date(dates.start),end:date(dates.end),
      ...barAppearance(item,dates,schedule(item))
    });
  }

  // The list captured by the print renderer is authoritative, including its order
  // and any undated headings. Older revisions kept only the period and filters.
  const hasPrintRows=Array.isArray(snapshot.printRows);
  if(hasPrintRows){
    for(const entry of snapshot.printRows){
      const item=byId.get(entry?.id);
      if(item)append(item,entry);
    }
  }else{
    const {department,resource}=presentation.filters||{};
    const included=new Set();
    for(const item of byId.values()){
      if((department && item.department!==department) || (resource && item.resourceId!==resource))continue;
      if(periodSelected){
        const dates=schedule(item),start=date(dates.start)||date(dates.end),end=date(dates.end)||start;
        if(!period || !start || start>period.end || end<period.start)continue;
      }
      let ancestor=item;
      while(ancestor && !included.has(ancestor.id)){
        included.add(ancestor.id);
        ancestor=byId.get(ancestor.parent);
      }
    }
    for(const item of byId.values())if(included.has(item.id))append(item,schedule(item));
  }
  const visible=new Set(rows.map(item=>item.id));
  for(const item of rows)if(!visible.has(item.parent))delete item.parent;
  return {
    id:row.revision_id,sequence:row.sequence_no,revNo:row.rev_no,hasPdf:Boolean(row.pdf_file_id),
    presentation:{period,periodSelected},
    snapshot:{project,rows,...(hasPrintRows?{printRows:rows.map(({id,start,end})=>({id,start,end}))}:{})}
  };
}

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
// Forward a single grant to another current, full-scope project member. Keep the
// authorized publisher as actor and record the actual forwarder separately.
const fullMember=alias=>`${alias}.active=1 AND ${alias}.scope_kind='project'
 AND (${alias}.expires_at IS NULL OR julianday(${alias}.expires_at)>julianday('now'))
 AND EXISTS(SELECT 1 FROM cws_memberships m WHERE m.company_id=${alias}.company_id
   AND m.email=${alias}.email AND m.active=1)
 AND (${alias}.company_id<>'internal' OR NOT EXISTS(SELECT 1 FROM app_users u
   WHERE lower(u.email)=lower(${alias}.email) AND u.active=0))`;
const forwardAllowed=`d.source_dispatch IS NULL AND EXISTS(SELECT 1 FROM cws_project_members f
 WHERE f.company_id=d.company_id AND f.project_id=d.project_id AND f.email=d.recipient
 AND f.revision_forward=1 AND ${fullMember('f')})`;
async function forwardRevision(context,body){
  const {db,identity}=await reader(context);
  const target=normalizeEmail(body.recipient),source=key(body.id,'Deellink');
  if(target===identity.email||body.sendEmail!==true||/[<>\u0000-\u001f]/.test(target))throw missing();
  const id=crypto.randomUUID(),now=new Date().toISOString();
  const result=await db.prepare(`INSERT INTO cws_revision_dispatch
    (id,company_id,project_id,revision_id,request_id,actor,recipient,created_at,expires_at,
     notify,mail_status,mail_next_attempt_at,forwarded_by,source_dispatch)
    SELECT ?,d.company_id,d.project_id,d.revision_id,?,d.actor,p.email,?,
      min(d.expires_at,coalesce(p.expires_at,'9999'),coalesce(g.expires_at,'9999')),
      1,'sending',?,d.recipient,d.id FROM cws_revision_dispatch d
    JOIN cws_project_members p ON p.company_id=d.company_id AND p.project_id=d.project_id AND p.email=?
    JOIN cws_project_members g ON g.company_id=d.company_id AND g.project_id=d.project_id AND g.email=d.recipient
    WHERE d.id=? AND d.recipient=? AND ${fullMember('p')} AND ${forwardAllowed}
      AND ${revisionAvailable.replace('julianday(expires_at)','julianday(d.expires_at)')}
    ON CONFLICT DO NOTHING`).bind(id,'forward/'+id,now,now,target,source,identity.email).run();
  if(!result.meta.changes)throw missing();
  await sendDueRevision(db,context.env,id);
  const row=await db.prepare('SELECT mail_status FROM cws_revision_dispatch WHERE id=?').bind(id).first();
  return json({ok:true,mailStatus:row.mail_status},201);
}

export async function onRequestGet(context){
  try{
    const q=new URL(context.request.url).searchParams;
    if(q.has('id')){
      const {db,identity}=await reader(context);
      const row=await db.prepare(`SELECT d.*,(${forwardAllowed}) AS may_forward,r.pdf_file_id,r.sequence_no,r.rev_no,r.snapshot_json,r.presentation_json
        FROM cws_revision_dispatch d JOIN app_revisions r ON r.tenant_id=d.company_id
          AND r.project_id=d.project_id AND r.revision_id=d.revision_id
        WHERE d.id=? AND d.recipient=? AND ${revisionAvailable}`).bind(key(q.get('id'),'Deellink'),identity.email).first();
      if(!row)throw missing();
      if(q.get('format')==='pdf'){
        if(!row.pdf_file_id)throw missing();
        const file=await db.prepare('SELECT * FROM cws_files WHERE id=? AND company_id=? AND project_id=?')
          .bind(row.pdf_file_id,row.company_id,row.project_id).first();
        if(!file)throw missing();
        return await storedFileResponse(context,db,file,{verifyObject:true});
      }
      return json({ok:true,delivery:{id:row.id,projectId:row.project_id,createdBy:row.forwarded_by||row.actor,...(row.may_forward?{canForward:true}:{}),
        expiresAt:row.expires_at,acknowledgedAt:row.acknowledged_at},revision:revisionForRecipient(row)});
    }
    const {db,tenantId,identity}=await manager(context,false);
    const list=await db.prepare(`SELECT d.*,(${revisionAvailable}) AS available
      FROM cws_revision_dispatch d WHERE company_id=? AND project_id=? AND revision_id=?
      ORDER BY created_at DESC,id DESC`).bind(tenantId,key(q.get('projectId'),'Project'),key(q.get('revisionId'),'Revisie')).all();
    const origin=new URL(context.env.CWS_APP_URL||context.request.url).origin;
    const deliveries=list.results.map(row=>({
      ...view(row),
      url:row.available?revisionReaderUrl(origin,row.id):null,
      nextMailAttemptAt:row.available?row.mail_next_attempt_at:null,
      canRetryEmail:Boolean(row.available && row.notify && row.actor===identity.email &&
        ['failed','not_configured'].includes(row.mail_status)),
      canRevoke:!row.revoked_at && Date.parse(row.expires_at)>Date.now(),
    }));
    return json({ok:true,deliveries});
  }catch(error){return errorResponse(error);}
}

export async function onRequestPost(context){
  try{
    assertSameOrigin(context.request,context.env);
    const body=await readJsonBody(context.request,8192);
    if(body.action==='forward')return await forwardRevision(context,body);
    if(body.action==='acknowledge'){
      const {db,identity}=await reader(context);
      const row=await db.prepare(`UPDATE cws_revision_dispatch AS d SET acknowledged_at=COALESCE(acknowledged_at,?)
        WHERE id=? AND recipient=? AND ${revisionAvailable} RETURNING acknowledged_at`)
        .bind(new Date().toISOString(),key(body.id,'Deellink'),identity.email).first();
      if(!row)throw missing();
      return json({ok:true,acknowledgedAt:row.acknowledged_at});
    }
    const {db,tenantId,identity}=await manager(context,true);
    if(body.action==='retryEmail'){
      const id=key(body.id,'Deellink');
      const attempts=body.mailAttempts;
      if(!Number.isSafeInteger(attempts)||attempts<0)throw httpError('Controleer de actuele verzendstatus.',400,'MAIL_ATTEMPTS_REQUIRED');
      const row=await db.prepare(`SELECT d.* FROM cws_revision_dispatch d
        WHERE id=? AND company_id=? AND actor=? AND ${revisionAvailable}`).bind(id,tenantId,identity.email).first();
      if(!row)throw missing();
      if(!row.notify||!['failed','not_configured'].includes(row.mail_status)||row.mail_attempts!==attempts)
        throw httpError('Deze verzendpoging is niet meer beschikbaar.',409,'MAIL_RETRY_UNAVAILABLE');
      await sendDueRevision(db,context.env,id,attempts);
      const current=await db.prepare('SELECT * FROM cws_revision_dispatch WHERE id=? AND company_id=?').bind(id,tenantId).first();
      return json({ok:true,delivery:view(current)});
    }
    if(body.action==='revoke'){
      const row=await db.prepare(`UPDATE cws_revision_dispatch SET revoked_at=COALESCE(revoked_at,?),mail_next_attempt_at=NULL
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
    const link=id=>revisionReaderUrl(origin.origin,id);
    const id=crypto.randomUUID(),now=Date.now();
    const result=await db.prepare(`WITH candidate
        (id,company_id,project_id,revision_id,request_id,actor,recipient,created_at,expires_at,notify,mail_status,mail_next_attempt_at,revoked_at)
        AS (VALUES (?,?,?,?,?,?,?,?,?,?,?,?,NULL))
      INSERT INTO cws_revision_dispatch
        (id,company_id,project_id,revision_id,request_id,actor,recipient,created_at,expires_at,notify,mail_status,mail_next_attempt_at,revoked_at)
      SELECT d.* FROM candidate d
      WHERE EXISTS(SELECT 1 FROM app_revisions r WHERE r.tenant_id=d.company_id
        AND r.project_id=d.project_id AND r.revision_id=d.revision_id) AND ${revisionAvailable}
      ON CONFLICT(company_id,actor,request_id) DO NOTHING`)
      .bind(id,tenantId,project,revision,requestId,identity.email,recipient,new Date(now).toISOString(),
        new Date(now+7*86400000).toISOString(),body.sendEmail?1:0,body.sendEmail?'sending':'not_requested',
        body.sendEmail?new Date(now).toISOString():null).run();
    const lookup=()=>db.prepare('SELECT * FROM cws_revision_dispatch WHERE company_id=? AND actor=? AND request_id=?')
      .bind(tenantId,identity.email,requestId).first();
    let row=await lookup();
    if(!row)throw httpError('Controleer de revisie en de projecttoegang van de ontvanger.',409,'PROJECT_ACCESS_REQUIRED');
    if(row.recipient!==recipient||row.project_id!==project||row.revision_id!==revision||Boolean(row.notify)!==body.sendEmail)
      throw httpError('Het aanvraagkenmerk hoort bij een andere verzending.',409,'REQUEST_CONFLICT');
    if(result.meta.changes && body.sendEmail){
      await sendDueRevision(db,context.env,id);
      row=await lookup();
    }
    return json({ok:true,delivery:view(row),url:link(row.id),replayed:!result.meta.changes},result.meta.changes?201:200);
  }catch(error){return errorResponse(error);}
}
export function onRequestOptions(context){return optionsResponse('GET,POST,OPTIONS',context.request);}
export function onRequest(){return json({ok:false},405,{Allow:'GET,POST,OPTIONS'});}
