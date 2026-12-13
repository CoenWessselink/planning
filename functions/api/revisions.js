import {revisionChanges} from './_revision_changes.js';
import { requireModule } from "./_module_scope.js";
import { requireCompanyContext } from "./_tenancy.js";
import {
  canWriteState,
  errorResponse,
  httpError,
  json,
  optionsResponse,
} from "./_shared.js";
import { cleanString } from "./_validation.js";

const MARKER = "cws-revisions-v1";

function cleanSnapshot(snapshot) {
  const clean = snapshot && typeof snapshot === "object" ? JSON.parse(JSON.stringify(snapshot)) : {};
  delete clean.capacity;
  delete clean.gantt;
  delete clean.hoursByDay;
  delete clean.sourcesByDay;
  delete clean.projectDeptHoursValidation;
  clean.meta = { ...(clean.meta || {}), capacityExcludedFromRevision:true, capacityRevisionIsolation:MARKER };
  return clean;
}

export async function onRequestGet(context) {
  try {
    const { db, identity, user, tenantId } = await requireCompanyContext(context, { requireExpectedCompany: !["GET", "HEAD", "OPTIONS"].includes(context.request.method) });
    requireModule(user,'gantt');
    const url = new URL(context.request.url);
    const projectId = cleanString(url.searchParams.get("projectId"), { max:120, field:"projectId", allowEmpty:false, pattern:/^[a-zA-Z0-9_.:-]+$/ });
    if (user.accessScope === 'projects' && !user.projectGrants.some(
      grant => grant.projectId === projectId && grant.scopeKind === 'project'
    )) throw httpError('Geen toegang tot deze volledige projectrevisie.',403,'PROJECT_SCOPE_FORBIDDEN');
    if(url.searchParams.has('changesFor')){
      const id=cleanString(url.searchParams.get('changesFor'),{field:'Revisie',max:120,allowEmpty:false,pattern:/^[a-zA-Z0-9_.:-]+$/});
      const current=await db.prepare(`SELECT revision_id,sequence_no,snapshot_json,presentation_json FROM app_revisions
        WHERE tenant_id=? AND project_id=? AND revision_id=?`).bind(tenantId,projectId,id).first();
      if(!current)throw httpError('Revisie niet gevonden.',404,'REVISION_NOT_FOUND');
      const previous=await db.prepare(`SELECT revision_id,sequence_no,snapshot_json,presentation_json FROM app_revisions
        WHERE tenant_id=? AND project_id=? AND sequence_no<? ORDER BY sequence_no DESC LIMIT 1`).bind(tenantId,projectId,current.sequence_no).first();
      return json({ok:true,projectId,changes:revisionChanges(previous,current)});
    }
    // The unique immutable (tenant_id, project_id, sequence_no) index remains
    // stable when a new revision arrives between two history requests.
    function pageNumber(key, fallback, max = Number.MAX_SAFE_INTEGER) {
      const values = url.searchParams.getAll(key);
      if (!values.length) return fallback;
      if (values.length !== 1 || !/^[1-9][0-9]{0,15}$/.test(values[0]) || Number(values[0]) > max) {
        throw httpError('Ongeldige revisiepagina.',400,'INVALID_REVISION_PAGE');
      }
      return Number(values[0]);
    }
    const before = pageNumber('before', null);
    const limit = pageNumber('limit', 250, 250);
    const args = before === null ? [tenantId, projectId] : [tenantId, projectId, before];
    const result = await db.prepare(
      `SELECT revision_id, pdf_file_id, sequence_no, presentation_json, original_recipients_json, rev_no, revision_date, status, description, note, snapshot_json, created_at, created_by
         FROM app_revisions
        WHERE tenant_id = ? AND project_id = ?
          ${before === null ? '' : 'AND sequence_no < ?'}
        ORDER BY sequence_no DESC
        LIMIT ?`
    ).bind(...args, limit + 1).all();
    const rows = result.results || [];
    const nextBefore = rows.length > limit ? rows[limit - 1].sequence_no : null;
    const revisions = rows.slice(0, limit).map(row => {
      let snapshot = {};
      try { snapshot = cleanSnapshot(JSON.parse(row.snapshot_json || "{}")); } catch (_) { snapshot = cleanSnapshot({}); }
      return {
        id:row.revision_id,
        sequence:row.sequence_no,
        hasPdf:Boolean(row.pdf_file_id),
        presentation:JSON.parse(row.presentation_json),
        ...(canWriteState(user) ? {originalRecipients:JSON.parse(row.original_recipients_json)} : {}),
        revNo:row.rev_no || "",
        revisionDate:row.revision_date || "",
        status:row.status || "",
        description:row.description || "",
        note:row.note || "",
        createdAt:row.created_at,
        createdBy:row.created_by,
        snapshot,
        _durableRevision:true
      };
    });
    return json({ ok:true, projectId, revisions, nextBefore, marker:MARKER });
  } catch (error) {
    return errorResponse(error, 500, { marker:MARKER });
  }
}

export function onRequestOptions(context) {
  return optionsResponse("GET,OPTIONS", context.request);
}

export function onRequest() {
  return json({ ok:false, error:"Method not allowed.", marker:MARKER }, 405, { Allow:"GET,OPTIONS" });
}
