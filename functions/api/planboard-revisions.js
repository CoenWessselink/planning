import {prepareWorkboard,assertWorkboardPublication} from './_workboard_publication.js';
import {publicPresentation,restricted,savedSelection,selectBoardV1} from './_board_selection.js';
import {selectionArchive,selectionPdf} from './_board_selection_pdf.js';
import { available, currentActor, enabledRecipient } from './_planboard_revision_mail.js';
import { assertSameOrigin, canWriteState, errorResponse, httpError, json, optionsResponse } from './_shared.js';
import { identityContext } from './_tenancy.js';
import { assertJsonComplexity, byteLength, normalizeEmail, readJsonBody } from './_validation.js';
import { sha256Hex } from './_state_storage.js';
import { storedFileResponse } from './files.js';
import { planboardScope } from './planboards.js';

const linkLifetime = 7 * 86400000;
const missing = () => httpError('Deze planbordrevisie is niet beschikbaar.', 404, 'BOARD_REVISION_NOT_FOUND');
const conflict = () => httpError('Dit aanvraagkenmerk is al gebruikt voor een andere actie.', 409, 'REQUEST_CONFLICT');
const invalid = () => httpError('Ongeldige aanvraag voor een planbordrevisie.', 400, 'BOARD_REVISION_INVALID');

function key(value) {
  if (typeof value !== 'string' || !/^[a-zA-Z0-9._:-]{1,120}$/.test(value)) throw invalid();
  return value;
}
function deliveryKey(value) {
  return typeof value==='string' && /^s~[0-9a-f-]{36}$/.test(value) ? value : key(value);
}
function positive(value) {
  if (!Number.isSafeInteger(value) || value < 1) throw invalid();
  return value;
}
function recipient(value) {
  if (typeof value !== 'string' || /[<>\u0000-\u001f]/.test(value)) throw invalid();
  return normalizeEmail(value);
}
const revisionNumber=sequence=>'R'+String(sequence).padStart(2,'0');
function revisionView(row) {
  return {boardId: row.board_id, version: row.board_version, sequence: row.sequence,
    hasPdf: Boolean(row.pdf_file_id), revNo: revisionNumber(row.sequence), createdAt: row.created_at, createdBy: row.created_by};
}
function deliveryView(row) {
  return {id: row.id, recipient: row.recipient, createdBy: row.actor, createdAt: row.created_at,
    expiresAt: row.expires_at, revokedAt: row.revoked_at, acknowledgedAt: row.acknowledged_at,
    mailStatus: row.mail_status, mailAttempts: row.mail_attempts, nextMailAttemptAt: row.mail_next_attempt_at,
    url: '/api/planboard-revisions?id=' + encodeURIComponent(row.id)};
}

async function manager(context, write) {
  const scope = await planboardScope(context, write);
  if (!canWriteState(scope.user) || scope.supportSession) throw httpError('Geen rechten om een planbord te delen.',403,'WRITE_FORBIDDEN');
  return scope;
}
async function reader(context) {
  const scope = await identityContext(context);
  if (scope.supportSession) throw missing();
  return scope;
}

async function publish(scope, body) {
  const {db, tenantId, identity} = scope;
  const boardId = key(body.boardId), version = positive(body.version), requestId = key(body.requestId);
  const presentation = body.presentation ?? {};
  if (!presentation || typeof presentation !== 'object' || Array.isArray(presentation)) throw invalid();
  const limited=restricted(presentation);
  if(body.action==='publish-selection'&&!limited||body.selection!==undefined||
     presentation.mask!==undefined&&presentation.scope!=='cells-v1')throw invalid();
  if(!limited && (presentation.scope&&presentation.scope!=='full-board'||typeof presentation.period==='object'||
      presentation.rows!==undefined||presentation.columns!==undefined))throw invalid();
  if(limited&&(body.pdfFileId!=null||presentation.note!=null&&(typeof presentation.note!=='string'||presentation.note.length>2000)))throw invalid();
  assertJsonComplexity(presentation,{maxDepth:16,maxNodes:12000,maxStringLength:4096,maxArrayLength:5000});
  const settings = JSON.stringify(presentation);
  if (byteLength(settings)>65536) throw invalid();
  const original = body.originalRecipients ?? [];
  if (!Array.isArray(original) || original.length>200) throw invalid();
  const emails = [...new Set(original.map(recipient))].sort();
  await assertWorkboardPublication(scope,boardId,version,emails,presentation);
  const recipients = JSON.stringify(emails);
  const initialLinks = JSON.stringify(emails.map(email => ({id:(limited?'s~':'')+crypto.randomUUID(),email})));
  const pdfId = body.pdfFileId == null ? null : key(body.pdfFileId);
  // Keep replay compatibility for saved publications created before optional email.
  const hash = await sha256Hex(JSON.stringify([boardId,version,settings,recipients,pdfId,...(body.sendEmail ? [true] : [])]));
  const now = Date.now(), createdAt = new Date(now).toISOString(), expiresAt = new Date(now+linkLifetime).toISOString();

  let archive=null, stored=settings;
  if(limited){
    const source=await db.prepare(`SELECT name,document_json,(SELECT COALESCE(MAX(sequence),0)+1 FROM cws_planboard_revisions
      WHERE company_id=v.company_id AND board_id=v.board_id) AS sequence
      FROM cws_planboard_versions v WHERE company_id=? AND board_id=? AND version=?`)
      .bind(tenantId,boardId,version).first();
    if(!source)throw missing();
    const doc=selectBoardV1(JSON.parse(source.document_json),presentation);
    const lang=['nl','de','en'].includes(presentation.lang)?presentation.lang:'nl';
    const projection={...publicPresentation(presentation),view:doc.view,lang,format:1,
      rows:presentation.rows,columns:presentation.columns,dateColumn:presentation.dateColumn||null,
      ...(presentation.scope==='cells-v1'?{mask:presentation.mask}:{}),
      digest:await sha256Hex(JSON.stringify(doc))};
    stored=JSON.stringify(projection);
    const sequence=source.sequence;
    const bytes=selectionPdf(doc,{name:source.name,sequence,version,createdAt,period:projection.period,lang});
    archive=await selectionArchive(db,bytes,{tenantId,actor:identity.email,boardId,version,sequence,requestId,recipients,createdAt});
  }
  const prep=archive?.statements||[];
  const results = await db.batch([
    ...prep,
    db.prepare(`${currentActor} INSERT INTO cws_planboard_revisions
      (company_id,board_id,sequence,board_version,request_id,request_hash,presentation_json,original_recipients_json,pdf_file_id,created_by,created_at)
      SELECT v.company_id,v.board_id,(SELECT COALESCE(MAX(r.sequence),0)+1 FROM cws_planboard_revisions r
        WHERE r.company_id=v.company_id AND r.board_id=v.board_id),v.version,?,?,?,?,?,?,?
      FROM cws_planboard_versions v JOIN actor ON actor.id=v.company_id WHERE v.board_id=? AND v.version=?
      AND NOT EXISTS (SELECT 1 FROM json_each(?) j WHERE NOT (${enabledRecipient('v.company_id','j.value')}))
      AND (? IS NULL OR EXISTS (SELECT 1 FROM cws_files WHERE id=? AND company_id=v.company_id))
      ON CONFLICT(company_id,created_by,request_id) DO NOTHING`)
      .bind(tenantId,identity.email,requestId,hash,stored,recipients,archive?.id||pdfId,identity.email,createdAt,boardId,version,recipients,archive?.id||null,archive?.id||null),
    db.prepare(`INSERT INTO cws_planboard_deliveries
      (id,company_id,board_id,sequence,actor,recipient,created_at,expires_at,notify,mail_status,mail_next_attempt_at,workboard_project_recipient)
      SELECT json_extract(j.value,'$.id'),r.company_id,r.board_id,r.sequence,r.created_by,json_extract(j.value,'$.email'),r.created_at,?,?,?,?,
        CASE WHEN EXISTS(SELECT 1 FROM cws_workboard_sources ws WHERE ws.company_id=r.company_id AND ws.board_id=r.board_id AND ws.version=r.board_version)
          AND EXISTS(SELECT 1 FROM cws_memberships m WHERE m.company_id=r.company_id AND m.email=json_extract(j.value,'$.email') COLLATE NOCASE AND m.access_scope='projects') THEN 1 ELSE 0 END
      FROM cws_planboard_revisions r,json_each(?) j
      WHERE changes()=1 AND r.company_id=? AND r.created_by=? AND r.request_id=?`)
      .bind(expiresAt,body.sendEmail?1:0,body.sendEmail?'queued':'not_requested',body.sendEmail?createdAt:null,initialLinks,tenantId,identity.email,requestId)
  ]);
  const row = await db.prepare('SELECT * FROM cws_planboard_revisions WHERE company_id=? AND created_by=? AND request_id=?')
    .bind(tenantId,identity.email,requestId).first();
  if (!row) throw httpError('Controleer de bordversie en de ontvangers.',409,'BOARD_REVISION_UNAVAILABLE');
  if (row.request_hash!==hash) throw conflict();
  const links = await db.prepare(`SELECT * FROM cws_planboard_deliveries WHERE company_id=? AND board_id=?
    AND sequence=? AND request_id IS NULL ORDER BY recipient`).bind(tenantId,boardId,row.sequence).all();
  return json({ok:true,revision:revisionView(row),deliveries:links.results.map(deliveryView),
    replayed:!results[prep.length].meta.changes},results[prep.length].meta.changes?201:200);
}

async function share(scope, body) {
  const {db, tenantId, identity} = scope;
  const boardId = key(body.boardId), sequence = positive(body.sequence), requestId = key(body.requestId);
  const email = recipient(body.recipient), now = Date.now();
  const revision=await db.prepare('SELECT board_version,presentation_json FROM cws_planboard_revisions WHERE company_id=? AND board_id=? AND sequence=?').bind(tenantId,boardId,sequence).first();
  if(!revision)throw missing();
  await assertWorkboardPublication(scope,boardId,revision.board_version,[email],JSON.parse(revision.presentation_json));
  const result = await db.prepare(`${currentActor}, target(email) AS (VALUES(?))
    INSERT INTO cws_planboard_deliveries (id,company_id,board_id,sequence,request_id,actor,recipient,created_at,expires_at,notify,mail_status,mail_next_attempt_at,workboard_project_recipient)
    SELECT (CASE WHEN json_extract(r.presentation_json,'$.scope') IN ('cells-v1','visible','period') THEN 's~' ELSE '' END)||?,
      r.company_id,r.board_id,r.sequence,?,?,target.email,?,?,?,?,?,
      CASE WHEN EXISTS(SELECT 1 FROM cws_workboard_sources ws WHERE ws.company_id=r.company_id AND ws.board_id=r.board_id AND ws.version=r.board_version)
        AND EXISTS(SELECT 1 FROM cws_memberships m WHERE m.company_id=r.company_id AND m.email=target.email COLLATE NOCASE AND m.access_scope='projects') THEN 1 ELSE 0 END
      FROM cws_planboard_revisions r
    JOIN actor ON actor.id=r.company_id CROSS JOIN target WHERE r.board_id=? AND r.sequence=?
      AND ${enabledRecipient('r.company_id','target.email')}
    ON CONFLICT(company_id,actor,request_id) DO NOTHING`)
    .bind(tenantId,identity.email,email,crypto.randomUUID(),requestId,identity.email,new Date(now).toISOString(),
      new Date(now+linkLifetime).toISOString(),body.sendEmail?1:0,body.sendEmail?'queued':'not_requested',body.sendEmail?new Date(now).toISOString():null,boardId,sequence).run();
  const row = await db.prepare('SELECT * FROM cws_planboard_deliveries WHERE company_id=? AND actor=? AND request_id=?')
    .bind(tenantId,identity.email,requestId).first();
  if (!row) throw missing();
  if (row.board_id!==boardId || row.sequence!==sequence || row.recipient!==email || Boolean(row.notify)!==Boolean(body.sendEmail)) throw conflict();
  return json({ok:true,delivery:deliveryView(row),replayed:!result.meta.changes},result.meta.changes?201:200);
}

export async function onRequestGet(context) {
  try {
    const query = new URL(context.request.url).searchParams;
    if (query.has('id')) {
      const {db,identity} = await reader(context);
      const row = await db.prepare(`SELECT r.*,v.name,v.document_json,d.acknowledged_at,d.expires_at
        FROM cws_planboard_deliveries d JOIN cws_planboard_revisions r USING(company_id,board_id,sequence)
        JOIN cws_planboard_versions v ON v.company_id=r.company_id AND v.board_id=r.board_id AND v.version=r.board_version
        WHERE d.id=? AND d.recipient=? AND ${available}`).bind(deliveryKey(query.get('id')),identity.email).first();
      if (!row) throw missing();
      if (query.get('format')==='pdf') {
        if (!row.pdf_file_id) throw missing();
        const file = await db.prepare('SELECT * FROM cws_files WHERE company_id=? AND id=?')
          .bind(row.company_id,row.pdf_file_id).first();
        if (!file) throw missing();
        return await storedFileResponse(context,db,file,{verifyObject:true});
      }
      const settings=JSON.parse(row.presentation_json);
      const document=await savedSelection(JSON.parse(row.document_json),settings);
      return json({ok:true,revision:{...revisionView(row),name:row.name,document,
        presentation:publicPresentation(settings)},acknowledgedAt:row.acknowledged_at,expiresAt:row.expires_at});
    }
    const before = query.has('before') ? positive(Number(query.get('before'))) : Number.MAX_SAFE_INTEGER;
    if (query.get('mine')==='1') {
      const {db,identity} = await reader(context);
      const list = await db.prepare(`SELECT d.rowid AS cursor,d.id,d.company_id,d.board_id,d.sequence,d.acknowledged_at,
        d.expires_at,v.name,c.name AS company_name FROM cws_planboard_deliveries d
        JOIN cws_planboard_revisions r USING(company_id,board_id,sequence)
        JOIN cws_planboard_versions v ON v.company_id=r.company_id AND v.board_id=r.board_id AND v.version=r.board_version
        JOIN cws_companies c ON c.id=d.company_id WHERE d.recipient=? AND d.rowid<? AND ${available}
        ORDER BY d.rowid DESC LIMIT 100`).bind(identity.email,before).all();
      return json({ok:true,shared:list.results.map(row=>({id:row.id,companyId:row.company_id,companyName:row.company_name,
        boardId:row.board_id,name:row.name,sequence:row.sequence,acknowledgedAt:row.acknowledged_at,expiresAt:row.expires_at})),
        before:list.results.at(-1)?.cursor ?? null});
    }
    const {db,tenantId,identity} = await manager(context,false), boardId = key(query.get('boardId'));
    if(query.get('recipients')==='1'){
      // Existing company accounts only. External addresses are always entered
      // explicitly. Never infer a board publication from a project grant.
      const list=await db.prepare(`${currentActor}
        SELECT candidate.email,candidate.display_name,candidate.department_ids_json
        FROM cws_memberships candidate JOIN actor ON actor.id=candidate.company_id
        WHERE candidate.active=1 AND candidate.access_scope='company'
          AND EXISTS(SELECT 1 FROM cws_planboard_versions v WHERE v.company_id=candidate.company_id AND v.board_id=?)
          AND ${enabledRecipient('actor.id','candidate.email')}
        ORDER BY candidate.display_name,candidate.email`).bind(tenantId,identity.email,boardId).all();
      const candidates=list.results.map(row=>{
        let ids=[];
        try{ids=JSON.parse(row.department_ids_json);}catch{}
        return {email:row.email,displayName:row.display_name||row.email,hasCompanyAccess:true,
          departmentIds:Array.isArray(ids)?ids.filter(id=>typeof id==='string'):[]};
      });
      return json({ok:true,companyId:tenantId,candidates});
    }
    if(query.has('review')){
      if(query.get('review')!=='full-board'||query.has('sequence'))throw invalid();
      // Review every usable full-board grant, including later shares and pre-selection
      // publications. A missing scope on an older revision means the entire board.
      const list=await db.prepare(`${currentActor}
        SELECT d.rowid AS cursor,d.id,d.recipient,d.sequence,d.created_at,d.expires_at,
          r.board_version,r.pdf_file_id
        FROM cws_planboard_deliveries d JOIN actor ON actor.id=d.company_id
        JOIN cws_planboard_revisions r USING(company_id,board_id,sequence)
        WHERE d.board_id=? AND d.rowid<?
          AND COALESCE(json_extract(r.presentation_json,'$.scope'),'full-board')='full-board'
          AND ${available}
        ORDER BY d.rowid DESC LIMIT 101`).bind(tenantId,identity.email,boardId,before).all();
      const page=list.results.slice(0,100);
      return json({ok:true,fullLinks:page.map(row=>({
        id:row.id,recipient:row.recipient,revNo:revisionNumber(row.sequence),version:row.board_version,
        hasPdf:Boolean(row.pdf_file_id),createdAt:row.created_at,expiresAt:row.expires_at
      })),before:list.results.length>page.length?page.at(-1).cursor:null});
    }
    if (!query.has('sequence')) {
      const list = await db.prepare(`SELECT board_id,board_version,sequence,pdf_file_id,created_at,created_by FROM cws_planboard_revisions
        WHERE company_id=? AND board_id=? AND sequence<? ORDER BY sequence DESC LIMIT 100`).bind(tenantId,boardId,before).all();
      return json({ok:true,revisions:list.results.map(revisionView),before:list.results.at(-1)?.sequence ?? null});
    }
    const sequence = positive(Number(query.get('sequence')));
    const row = await db.prepare('SELECT * FROM cws_planboard_revisions WHERE company_id=? AND board_id=? AND sequence=?')
      .bind(tenantId,boardId,sequence).first();
    if (!row) throw missing();
    const list = await db.prepare(`SELECT rowid AS cursor,* FROM cws_planboard_deliveries WHERE company_id=? AND board_id=?
      AND sequence=? AND rowid<? ORDER BY rowid DESC LIMIT 100`).bind(tenantId,boardId,sequence,before).all();
    return json({ok:true,revision:{...revisionView(row),presentation:JSON.parse(row.presentation_json),
      originalRecipients:JSON.parse(row.original_recipients_json)},deliveries:list.results.map(deliveryView),
      before:list.results.at(-1)?.cursor ?? null});
  } catch (error) { return errorResponse(error); }
}

export async function onRequestPost(context) {
  try {
    assertSameOrigin(context.request,context.env);
    const body = await readJsonBody(context.request,512000);
    if (!body || typeof body!=='object' || Array.isArray(body)) throw invalid();
    if (body.action==='acknowledge') {
      const {db,identity} = await reader(context);
      const row = await db.prepare(`UPDATE cws_planboard_deliveries AS d SET acknowledged_at=COALESCE(acknowledged_at,?)
        WHERE id=? AND recipient=? AND ${available} RETURNING acknowledged_at`)
        .bind(new Date().toISOString(),deliveryKey(body.id),identity.email).first();
      if (!row) throw missing();
      return json({ok:true,acknowledgedAt:row.acknowledged_at});
    }
    const scope = await manager(context,true);
    if(body.action==='prepare-workboard')return await prepareWorkboard(scope,body);
    if (body.sendEmail !== undefined && typeof body.sendEmail !== 'boolean') throw invalid();
    if (body.action==='retry-mail') {
      if (!Number.isSafeInteger(body.mailAttempts) || body.mailAttempts<1) throw invalid();
      const row = await scope.db.prepare(`UPDATE cws_planboard_deliveries AS d
        SET mail_status='queued',mail_next_attempt_at=?,mail_error_code=NULL
        WHERE id=? AND company_id=? AND actor=? AND notify=1 AND mail_attempts=?
          AND mail_status IN ('failed','not_configured') AND ${available} RETURNING *`)
        .bind(new Date().toISOString(),deliveryKey(body.id),scope.tenantId,scope.identity.email,body.mailAttempts).first();
      if (!row) throw httpError('Deze verzendpoging is niet meer beschikbaar.',409,'MAIL_RETRY_UNAVAILABLE');
      return json({ok:true,delivery:deliveryView(row)});
    }
    if (body.action==='publish'||body.action==='publish-selection') return await publish(scope,body);
    if (body.action==='share') return await share(scope,body);
    if (body.action==='revoke') {
      const row = await scope.db.prepare(`${currentActor}
        UPDATE cws_planboard_deliveries SET revoked_at=COALESCE(revoked_at,?),
          mail_status=CASE WHEN mail_next_attempt_at IS NOT NULL THEN 'cancelled' ELSE mail_status END,mail_next_attempt_at=NULL
        WHERE company_id IN (SELECT id FROM actor) AND id=? RETURNING *`)
        .bind(scope.tenantId,scope.identity.email,new Date().toISOString(),deliveryKey(body.id)).first();
      if (!row) throw missing();
      return json({ok:true,delivery:deliveryView(row)});
    }
    throw invalid();
  } catch (error) {
    if(String(error?.message).includes('CWS_FILE_QUOTA'))return errorResponse(httpError('Er is onvoldoende bestandsruimte voor de revisie-PDF.',409,'FILE_QUOTA_REACHED'));
    if (String(error?.message).includes('REVISION_PDF_INVALID')) {
      return errorResponse(httpError('Kies een eigen planbord-PDF van dit bedrijf.',409,'REVISION_PDF_INVALID'));
    }
    return errorResponse(error);
  }
}
export function onRequestOptions(context) { return optionsResponse('GET,POST,OPTIONS',context.request); }
export function onRequest() { return json({ok:false},405,{Allow:'GET,POST,OPTIONS'}); }
