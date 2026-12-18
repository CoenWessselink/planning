import {errorResponse, httpError, json, optionsResponse} from './_shared.js';
import {requirePlatformContext} from './_tenancy.js';
import {revisionAvailable} from './_revision_mail.js';
import {available as planboardAvailable} from './_planboard_revision_mail.js';

import {invitationMailConfigured} from './_mail.js';

const pageSize = 20;
const invalid = () => httpError('Ongeldige selectie voor mailstatus.',400,'MAIL_QUERY_INVALID');
const revisionFields = available => `mail_status AS status, mail_attempts AS attempts,
  mail_attempted_at AS attemptedAt, mail_error_code AS errorCode,
  acknowledged_at AS acknowledgedAt,
  CASE WHEN mail_next_attempt_at IS NOT NULL AND (${available}) THEN mail_next_attempt_at END AS nextAttemptAt`;

// Only fixed SQL fragments. Tokens, delivery/provider IDs, responses and document
// contents never leave this endpoint. A deliberate operator-only correspondence
// view adds recorded recipient/context; current configuration is not mail history.
const streams = {
  welcome: {
    table:'cws_companies',
    scope:"id=? AND CASE WHEN json_valid(settings_json) THEN json_extract(settings_json,'$._welcomeEmail.version')=1 END",
    fields:`json_extract(settings_json,'$._welcomeEmail.status') AS status,
      json_extract(settings_json,'$._welcomeEmail.attemptedAt') AS attemptedAt`
  },
  invitation: {table:'cws_invitations', fields:'delivery_status AS status'},
  boardInvitation: {table:'cws_board_invitations',scope:"company_id=? AND delivery_status<>'not_requested'",fields:'delivery_status AS status'},
  workPackage: {
    table:'cws_planning_shares', scope:"company_id=? AND delivery_status <> 'not_requested'",
    fields:'delivery_status AS status'
  },
  service: {table:'cws_service_mail', fields:`kind,status,attempts,attempted_at AS attemptedAt,error_code AS errorCode,
    CASE WHEN status IN('pending','failed','not_configured') THEN due_at END AS nextAttemptAt`},
  invoice: {
    table:'cws_billing_invoice_mail',
    fields:`status, mode, attempts, attempted_at AS attemptedAt, last_error_code AS errorCode,
      CASE WHEN mode='live' AND status IN ('pending','failed','not_configured')
        THEN next_attempt_at END AS nextAttemptAt`
  },
  gantt: {table:'cws_revision_dispatch', scope:'company_id=? AND notify=1', fields:revisionFields(revisionAvailable)},
  planboard: {table:'cws_planboard_deliveries', scope:'company_id=? AND notify=1', fields:revisionFields(planboardAvailable)}
};
// Website intake and support notifications belong to the operator inbox.
// They are never joined into an individual customer's activity.
const inbox = {
  table:'cws_inbox_notifications', scope:'1=1',
  fields:'status, source_kind AS kind, attempted_at AS attemptedAt, CASE WHEN length(trim(recipient))>0 THEN 1 ELSE 0 END AS addressed'
};

const statuses = new Set(['not_sent','pending','queued','sending','sent','delivered',
  'failed','not_configured','uncertain','cancelled','test_blocked']);
const knownErrors = new Set([
  'APP_URL_INVALID','ACCEPTANCE_UNCERTAIN','BILLING_MAIL_ACCEPTANCE_UNCERTAIN',
  'BILLING_TEST_MAIL_BLOCKED','BILLING_MAIL_RECIPIENT_INVALID','BILLING_MAIL_URL_NOT_CONFIGURED',
  'BILLING_MAIL_BUILD_FAILED','BILLING_MAIL_FAILED','BILLING_MAIL_NOT_CONFIGURED',
  'E_SENDER_NOT_VERIFIED','E_SENDER_DOMAIN_NOT_AVAILABLE','E_SENDER_DOMAIN_NOT_CONFIGURED',
  'E_EMAIL_SENDING_NOT_READY','E_RECIPIENT_PLAN_RESTRICTED','E_ACCOUNT_SUSPENDED',
  'E_RECIPIENT_NOT_ALLOWED','E_RECIPIENT_SUPPRESSED','E_CONTENT_TOO_LARGE','E_DELIVERY_FAILED',
  'E_RATE_LIMIT_EXCEEDED','E_DAILY_LIMIT_EXCEEDED','E_VALIDATION_ERROR'
]);

function timestamp(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d\d-\d\d[ T]\d\d:\d\d:\d\d(?:\.\d+)?Z?$/.test(value)) return null;
  const time = Date.parse(value.replace(' ','T').replace(/Z$/,'')+'Z');
  return Number.isFinite(time) ? new Date(time).toISOString() : null;
}

function view(row, source, configured) {
  const status = statuses.has(row.status) ? row.status : 'unknown';
  const attemptedAt = timestamp(row.attemptedAt);
  const nextAttemptAt = timestamp(row.nextAttemptAt);
  const errorCode = row.errorCode ? (knownErrors.has(row.errorCode) ? row.errorCode : 'OTHER') : null;
  return {
    createdAt:timestamp(row.createdAt), status,
    ...(source==='inbox' && status==='pending' ? {waitingForSettings:!configured || !row.addressed} : {}), attemptedAt, nextAttemptAt, errorCode,
    attempts:Number.isSafeInteger(row.attempts) && row.attempts>=0 ? row.attempts : null,
    providerAccepted:status==='sent'||status==='delivered',
    providerReportedDelivery:status==='delivered',
    acknowledgedAt:timestamp(row.acknowledgedAt),
    ...(source==='invoice' ? {mode:row.mode} : {}),
    ...(source==='inbox'||source==='service' ? {kind:row.kind} : {})
  };
}

const correspondenceFields={
 welcome:"CASE WHEN json_valid(settings_json) THEN json_extract(settings_json,'$._welcomeEmail.recipient') END AS recipient",
 invitation:'email AS recipient,created_by AS recordedActor,project_id AS projectId',
 boardInvitation:"email AS recipient,created_by AS recordedActor,board_id AS boardId,(SELECT json_extract(ws.source_json,'$.projectIds') FROM cws_workboard_sources ws WHERE ws.company_id=d.company_id AND ws.board_id=d.board_id AND ws.version=d.first_version) AS projectIdsJson",
 workPackage:'email AS recipient,created_by AS recordedActor,project_id AS projectId',
 service:'recipient,project_id AS projectId',
 invoice:"(SELECT CASE WHEN json_valid(i.snapshot_json) THEN json_extract(i.snapshot_json,'$.billing.email') END FROM cws_billing_invoices i WHERE i.id=d.invoice_id AND i.company_id=d.company_id) AS recipient",
 gantt:'recipient,actor AS recordedActor,project_id AS projectId',
 planboard:"recipient,actor AS recordedActor,board_id AS boardId,(SELECT json_extract(ws.source_json,'$.projectIds') FROM cws_workboard_sources ws JOIN cws_planboard_revisions r ON r.company_id=ws.company_id AND r.board_id=ws.board_id AND r.board_version=ws.version WHERE r.company_id=d.company_id AND r.board_id=d.board_id AND r.sequence=d.sequence) AS projectIdsJson",
 inbox:'recipient'
};
function email(value){return typeof value==='string'&&value.length<=254&&/^[^\s<>@]+@[^\s<>@]+\.[^\s<>@]+$/.test(value)?value.toLowerCase():null;}
function reference(value){return typeof value==='string'&&value.length>0&&value.length<=500&&!/[\u0000-\u001f]/.test(value)?value:null;}
function correspondence(row,source,env){
 const projectId=reference(row.projectId),boardId=reference(row.boardId);let projectIds=[];try{const ids=JSON.parse(row.projectIdsJson||'[]');if(Array.isArray(ids))projectIds=[...new Set(ids.map(reference).filter(Boolean))].slice(0,500);}catch{}
 const configured=String(env.CWS_MAIL_FROM||'').trim(),match=/^[^<>]*<([^<>]+)>$/.exec(configured),currentSenderAddress=/[\r\n\0]/.test(configured)?null:email(match?match[1].trim():configured);
 return {recordNumber:Number(row.position),recipient:email(row.recipient),recordedActor:email(row.recordedActor),projectId,projectIds:projectId?[projectId]:projectIds,boardId,scope:projectId?'project':boardId?'board':source==='inbox'?'operator-inbox':'company',senderAddress:null,senderAssurance:'not-recorded',currentSenderAddress,currentSenderAssurance:currentSenderAddress?'current-configuration-only':'not-configured-here'};
}

async function page(db, source, companyId, before, env, details=false) {
  const {table, fields, scope='company_id=?'} = source==='inbox' ? inbox : streams[source];
  const values = companyId ? [companyId] : [];
  if (before) values.push(before);
  const {results} = await db.prepare(`SELECT d.rowid AS position, d.created_at AS createdAt, ${fields}${details?", "+correspondenceFields[source]:""}
    FROM ${table} AS d WHERE ${scope}${before ? ' AND d.rowid<?' : ''}
    ORDER BY d.rowid DESC LIMIT ?`).bind(...values,pageSize+1).all();
  const rows = results.slice(0,pageSize);
  const configured = source==='inbox' && invitationMailConfigured(env);
  return {items:rows.map(row=>({...view(row,source,configured),...(details?{correspondence:correspondence(row,source,env)}:{})})), before:results.length>pageSize ? rows.at(-1).position : null};
}

export async function onRequestGet(context) {
  try {
    const {db} = await requirePlatformContext(context);
    const q = new URL(context.request.url).searchParams;
    for (const key of q.keys()) {
      if (!['companyId','source','before','details'].includes(key) || q.getAll(key).length!==1) throw invalid();
    }
    const source = q.get('source'), companyId = q.get('companyId'), details=q.get('details');
    if(details!==null&&details!=='correspondence')throw invalid();
    if (source!==null && source!=='inbox' && !Object.hasOwn(streams,source)) throw invalid();
    const before = Number(q.get('before'));
    if (q.has('before') && (!source || !/^[1-9]\d*$/.test(q.get('before')) || !Number.isSafeInteger(before))) throw invalid();
    if (source==='inbox') {
      if (companyId!==null) throw invalid();
    } else {
      if (!companyId || !/^[a-zA-Z0-9_-]{1,80}$/.test(companyId)) throw invalid();
      if (!await db.prepare('SELECT 1 FROM cws_companies WHERE id=?').bind(companyId).first())
        throw httpError('Bedrijfsomgeving niet gevonden.',404,'COMPANY_NOT_FOUND');
    }
    const sources = source ? [source] : Object.keys(streams);
    const pages = await Promise.all(sources.map(async key=>[key, await page(db,key,companyId,before,context.env,details==='correspondence')]));
    return json({ok:true,companyId,streams:Object.fromEntries(pages)});
  } catch (error) { return errorResponse(error); }
}

export function onRequestOptions() { return optionsResponse('GET,OPTIONS'); }
export function onRequest() { return json({ok:false},405,{Allow:'GET,OPTIONS'}); }
