import {selectedTasksPdf} from './_selected_tasks_pdf.js';
import { requireModule } from "./_module_scope.js";
import { requireCompanyContext } from "./_tenancy.js";
import {
  assertSameOrigin,
  canWriteState,
  errorResponse,
  httpError,
  json,
  optionsResponse
} from "./_shared.js";
import { MAX_REVISION_BODY_BYTES, assertJsonComplexity, byteLength, cleanString, normalizeEmail, readJsonBody } from "./_validation.js";

import {readActiveState} from './_state_storage.js';

const MAX_PDF_BYTES=5*1024*1024;
const MAX_PDF_CHARS=4*Math.ceil(MAX_PDF_BYTES/3);
async function archiveFile(db,pdf,tenantId,projectId,revisionId,email){
  if(!Number.isSafeInteger(pdf?.sequence)||pdf.sequence<1||typeof pdf.base64!=='string'||
    pdf.base64.length>MAX_PDF_CHARS||pdf.base64.length%4!==0)
    throw httpError('Ongeldige revisie-PDF.',400,'REVISION_PDF_INVALID');
  let binary;
  try{binary=atob(pdf.base64);}catch{throw httpError('Ongeldige revisie-PDF.',400,'REVISION_PDF_INVALID');}
  if(!binary.startsWith('%PDF-')||!binary.trimEnd().endsWith('%%EOF')||binary.length>MAX_PDF_BYTES)
    throw httpError('Ongeldige revisie-PDF.',400,'REVISION_PDF_INVALID');
  const name=cleanString(pdf.name,{field:'PDF',max:200,allowEmpty:false});
  if(!/^[^\/\\\u0000-\u001f]+\.pdf$/i.test(name)||name.startsWith('.'))throw httpError('Ongeldige PDF-naam.',400,'REVISION_PDF_INVALID');
  const state=await readActiveState(db,{recover:false});
  const project=state.state?.projects?.byId?.[projectId];
  if(!project||project.deleted)throw httpError('Het gekozen project bestaat niet.',400,'FILE_PROJECT_INVALID');
  const bytes=Uint8Array.from(binary,c=>c.charCodeAt(0));
  const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
  const id=crypto.randomUUID(),key=[tenantId,projectId,revisionId];
  const statements=[db.prepare(`INSERT INTO cws_files(id,company_id,object_key,storage_provider,name,content_type,size_bytes,sha256,project_id,created_by,project_label,revision,category,audience,reader_emails_json)
    SELECT ?,?,?,'d1',?,'application/pdf',?,?,?,?,?,?,'planning','project',?
    WHERE NOT EXISTS(SELECT 1 FROM app_revisions WHERE tenant_id=? AND project_id=? AND revision_id=?)`)
    .bind(id,tenantId,'companies/'+tenantId+'/'+id,name,bytes.length,hash,projectId,email,project.name||projectId,'R'+String(pdf.sequence).padStart(2,'0'),JSON.stringify([email]),...key)];
  // 64 KiB of base64 represents complete groups of 3 bytes and stays below D1's row limit.
  const chunkChars=65536;
  for(let offset=0;offset<pdf.base64.length;offset+=chunkChars){
    statements.push(db.prepare(`INSERT INTO cws_file_chunks(company_id,file_id,chunk_index,chunk_base64)
      SELECT ?,?,?,? WHERE EXISTS(SELECT 1 FROM cws_files WHERE id=?)`)
      .bind(tenantId,id,offset/chunkChars,pdf.base64.slice(offset,offset+chunkChars),id));
  }
  return {id,hash,statements};
}
const MARKER = "cws-revision-save-v1";

function cleanSnapshot(snapshot) {
  const clean = snapshot && typeof snapshot === "object" && !Array.isArray(snapshot) ? JSON.parse(JSON.stringify(snapshot)) : {};
  delete clean.capacity;
  delete clean.gantt;
  delete clean.hoursByDay;
  delete clean.sourcesByDay;
  delete clean.projectDeptHoursValidation;
  clean.meta = { ...(clean.meta || {}), capacityExcludedFromRevision:true, capacityRevisionIsolation:MARKER };
  assertJsonComplexity(clean, { maxDepth:30, maxNodes:100_000, maxStringLength:300_000, maxArrayLength:50_000 });
  const raw = JSON.stringify(clean);
  if (byteLength(raw) > 1_500_000) throw httpError("Revisiesnapshot is te groot.", 413, "REVISION_TOO_LARGE");
  return raw;
}

export async function onRequestPost(context) {
  try {
    assertSameOrigin(context.request, context.env || {});
    const { db, identity, user, tenantId } = await requireCompanyContext(context, { requireExpectedCompany: !["GET", "HEAD", "OPTIONS"].includes(context.request.method) });
    requireModule(user,'gantt');
    if (!canWriteState(user)) throw httpError("Geen schrijfrechten.", 403, "WRITE_FORBIDDEN");
    const withPdf=context.request.headers.get('X-CWS-Revision-Pdf')==='1';
    const body = await readJsonBody(context.request,MAX_REVISION_BODY_BYTES+(withPdf?MAX_PDF_CHARS+1024:0));
    if(withPdf && (byteLength(JSON.stringify(body.revision||{}))>MAX_REVISION_BODY_BYTES || !body.archivePdf))
      throw httpError('Ongeldige of te grote revisie.',413,'REVISION_TOO_LARGE');
    if(body.archivePdf && (!withPdf || user.accessScope==='projects' || body.revision?.pdfFileId))
      throw httpError('Geen toegang tot deze PDF-archivering.',403,'REVISION_PDF_FORBIDDEN');
    const revision = body.revision && typeof body.revision === "object" ? body.revision : {};
    const projectId = cleanString(body.projectId, { max:120, field:"projectId", allowEmpty:false, pattern:/^[a-zA-Z0-9_.:-]+$/ });
    const revisionId = cleanString(revision.id, { max:120, field:"revisionId", allowEmpty:false, pattern:/^[a-zA-Z0-9_.:-]+$/ });
    const revisionDate = cleanString(revision.revisionDate, { max:40, field:"Revisiedatum" });
    const status = cleanString(revision.status, { max:60, field:"Status" });
    const description = cleanString(revision.description, { max:2_000, field:"Omschrijving" });
    const note = cleanString(revision.note, { max:8_000, field:"Notitie" });
    const snapshotJson = cleanSnapshot(revision.snapshot || {});

    const presentation = revision.presentation ?? {};
    if (!presentation || typeof presentation !== 'object' || Array.isArray(presentation))
      throw httpError('Ongeldige revisieweergave.', 400, 'REVISION_PRESENTATION_INVALID');
    assertJsonComplexity(presentation, {maxDepth:16,maxNodes:12000,maxStringLength:4096,maxArrayLength:4000});
    const presentationJson = JSON.stringify(presentation);
    if (byteLength(presentationJson) > 65536) throw httpError('De revisieweergave is te groot.',413,'REVISION_PRESENTATION_INVALID');
    const pdfId = revision.pdfFileId == null ? null : cleanString(revision.pdfFileId,{max:120,field:"PDF",allowEmpty:false,pattern:/^[a-zA-Z0-9_-]+$/});
    const recipients = revision.originalRecipients ?? [];
    if (!Array.isArray(recipients) || recipients.length > 200)
      throw httpError('Ongeldige ontvangerslijst.',400,'REVISION_RECIPIENTS_INVALID');
    const recipientsJson = JSON.stringify([...new Set(recipients.map(email => normalizeEmail(email)))].sort());
    const key = [tenantId, projectId, revisionId];
    // Number allocation and insertion are one SQLite write. Reusing the request ID
    // returns the original record only when it represents the same revision.
    let pdf=withPdf?body.archivePdf:null;
    if(presentation.shareScope!==undefined){
      if(presentation.shareScope!=='selected-tasks-v1')
        throw httpError('Onbekend deelbereik voor deze revisie.',400,'REVISION_SCOPE_INVALID');
      if(user.accessScope==='projects'||user.supportReadOnly||pdf||pdfId)
        throw httpError('Bij een taakselectie maakt de server zelf de PDF.',403,'REVISION_PDF_FORBIDDEN');
      pdf=await selectedTasksPdf(db,key,JSON.parse(snapshotJson),presentation,revisionDate);
    }
    const archive=pdf?await archiveFile(db,pdf,tenantId,projectId,revisionId,identity.email):null;
    const insert = db.prepare(`INSERT INTO app_revisions
      (tenant_id,project_id,revision_id,sequence_no,rev_no,revision_date,status,description,note,
       snapshot_json,presentation_json,original_recipients_json,created_by,pdf_file_id)
      SELECT ?,?,?,CASE WHEN ? IS NULL OR next_no=? THEN next_no ELSE -1 END,printf('R%02d',next_no),?,?,?,?,?,?,?,?,?
      FROM (SELECT COALESCE(MAX(sequence_no),0)+1 AS next_no FROM app_revisions
            WHERE tenant_id=? AND project_id=?)
      WHERE NOT EXISTS(SELECT 1 FROM app_revisions WHERE tenant_id=? AND project_id=? AND revision_id=?) ON CONFLICT(tenant_id, project_id, revision_id) DO NOTHING`)
      .bind(...key,pdf?.sequence??null,pdf?.sequence??null,revisionDate,status,description,note,snapshotJson,presentationJson,recipientsJson,identity.email,archive?.id||pdfId,tenantId,projectId,...key);
    let result;
    try{
      result=archive?(await db.batch([...archive.statements,insert])).at(-1):await insert.run();
    }catch(error){
      if(archive && String(error.message).includes('REVISION_SEQUENCE_REQUIRED')){
        const next=await db.prepare('SELECT COALESCE(MAX(sequence_no),0)+1 AS n FROM app_revisions WHERE tenant_id=? AND project_id=?').bind(tenantId,projectId).first();
        throw httpError('Het revisienummer is gewijzigd.',409,'REVISION_SEQUENCE_CHANGED',{sequence:next.n});
      }
      if(String(error.message).includes('CWS_FILE_QUOTA'))throw httpError('De bestandsruimte van dit bedrijf is vol.',409,'FILE_QUOTA_REACHED');
      throw error;
    }
    const row = await db.prepare(`SELECT * FROM app_revisions
      WHERE tenant_id=? AND project_id=? AND revision_id=?`).bind(...key).first();
    const samePdf=archive?row.pdf_file_id===archive.id || archive.hash===(await db.prepare('SELECT sha256 FROM cws_files WHERE id=? AND company_id=?').bind(row.pdf_file_id,tenantId).first())?.sha256:row.pdf_file_id===pdfId;
    if (row.created_by !== identity.email || row.revision_date !== revisionDate ||
        row.status !== status || row.description !== description || row.note !== note ||
        row.snapshot_json !== snapshotJson || row.presentation_json !== presentationJson ||
        !samePdf || row.original_recipients_json !== recipientsJson)
      throw httpError('Deze revisie is al vastgelegd met andere gegevens.',409,'REVISION_IMMUTABLE');
    return json({ok:true,projectId,revisionId,sequence:row.sequence_no,revNo:row.rev_no,
      replayed:result.meta.changes===0,createdAt:row.created_at,createdBy:row.created_by,marker:MARKER});
  } catch (error) {
    if(String(error?.message).includes('REVISION_PDF_INVALID'))
      return errorResponse(httpError('Kies een eigen planning-PDF van dit project.',409,'REVISION_PDF_INVALID'));
    return errorResponse(error, 500, { marker:MARKER });
  }
}

export function onRequestOptions(context) {
  return optionsResponse("POST,OPTIONS", context.request);
}

export function onRequest() {
  return json({ ok:false, error:"Method not allowed.", marker:MARKER }, 405, { Allow:"POST,OPTIONS" });
}
