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
    const body = await readJsonBody(context.request, MAX_REVISION_BODY_BYTES);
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
    const result = await db.prepare(`INSERT INTO app_revisions
      (tenant_id,project_id,revision_id,sequence_no,rev_no,revision_date,status,description,note,
       snapshot_json,presentation_json,original_recipients_json,created_by,pdf_file_id)
      SELECT ?,?,?,next_no,printf('R%02d',next_no),?,?,?,?,?,?,?,?,?
      FROM (SELECT COALESCE(MAX(sequence_no),0)+1 AS next_no FROM app_revisions
            WHERE tenant_id=? AND project_id=?)
      WHERE true ON CONFLICT(tenant_id, project_id, revision_id) DO NOTHING`)
      .bind(...key,revisionDate,status,description,note,snapshotJson,presentationJson,recipientsJson,identity.email,pdfId,tenantId,projectId).run();
    const row = await db.prepare(`SELECT * FROM app_revisions
      WHERE tenant_id=? AND project_id=? AND revision_id=?`).bind(...key).first();
    if (row.created_by !== identity.email || row.revision_date !== revisionDate ||
        row.status !== status || row.description !== description || row.note !== note ||
        row.snapshot_json !== snapshotJson || row.presentation_json !== presentationJson ||
        row.pdf_file_id !== pdfId || row.original_recipients_json !== recipientsJson)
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
