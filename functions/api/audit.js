import { requireModule } from "./_module_scope.js";
import { requireCompanyContext } from "./_tenancy.js";
import {
  assertSameOrigin,
  canViewAudit,
  canWriteState,
  errorResponse,
  httpError,
  json,
  optionsResponse,
  writeAudit
} from "./_shared.js";
import { cleanString, readJsonBody, safeMetadata } from "./_validation.js";

async function guard(context, mode) {
  const { db, identity, user, tenantId } = await requireCompanyContext(context, { requireExpectedCompany: !["GET", "HEAD", "OPTIONS"].includes(context.request.method) });
  if (mode === "view") requireModule(user, "audit");
  if (mode === "view" && !canViewAudit(user)) throw httpError("Geen rechten voor audit.", 403, "AUDIT_FORBIDDEN");
  if (mode === "write" && !canWriteState(user)) throw httpError("Geen schrijfrechten.", 403, "WRITE_FORBIDDEN");
  return { db, identity, user, tenantId };
}

export async function onRequestGet(context) {
  try {
    const { db, tenantId } = await guard(context, "view");
    const url=new URL(context.request.url),q=String(url.searchParams.get('q')||'').trim().slice(0,200),action=String(url.searchParams.get('action')||'').slice(0,80);
    const clauses=['tenant_id = ?'],values=[tenantId];
    if(q){clauses.push('(actor_email LIKE ? OR action LIKE ? OR entity_id LIKE ? OR metadata_json LIKE ?)');const pattern='%'+q.replace(/[\\%_]/g,'\\$&')+'%';clauses[clauses.length-1]='(actor_email LIKE ? ESCAPE \'\\\' OR action LIKE ? ESCAPE \'\\\' OR entity_id LIKE ? ESCAPE \'\\\' OR metadata_json LIKE ? ESCAPE \'\\\')';values.push(pattern,pattern,pattern,pattern);}
    if(action){clauses.push("(action = ? OR (action='client_event' AND json_extract(metadata_json,'$.event') = ?))");values.push(action,action);}
    for(const [param,operator] of [['from','>='],['to','<=']]){
      const date=url.searchParams.get(param);if(!date)continue;
      if(!/^\d{4}-\d{2}-\d{2}T[\d:.]+Z$/.test(date)||!Number.isFinite(Date.parse(date)))throw httpError('Ongeldige datumfilter.',400,'AUDIT_DATE_INVALID');
      clauses.push('julianday(created_at) '+operator+' julianday(?)');values.push(date);
    }
    const cursor=url.searchParams.get('cursor');if(cursor){if(!/^\d+$/.test(cursor))throw httpError('Ongeldige vervolgsleutel.',400,'AUDIT_CURSOR_INVALID');clauses.push('id < ?');values.push(Number(cursor));}
    const limit=Math.trunc(Math.min(500,Math.max(1,Number(url.searchParams.get('limit'))||200)));values.push(limit+1);
    const result = await db.prepare(
      `SELECT id, actor_email, action, entity_type, entity_id, metadata_json, created_at
         FROM audit_log
        WHERE ${clauses.join(' AND ')}
        ORDER BY id DESC
        LIMIT ?`
    ).bind(...values).all();
    const hasMore=(result.results||[]).length>limit;
    const items = (result.results || []).slice(0,limit).map(row => {
      let metadata = {};
      try { metadata = row.metadata_json ? JSON.parse(row.metadata_json) : {}; } catch (_) { metadata = { parseError:true }; }
      const { metadata_json, ...rest } = row;
      return { ...rest, metadata };
    });
    return json({ ok:true, items, hasMore, nextCursor:hasMore?items.at(-1)?.id:null });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function onRequestPost(context) {
  try {
    assertSameOrigin(context.request, context.env || {});
    const { db, identity } = await guard(context, "write");
    const body = await readJsonBody(context.request, 32_000);
    const event = cleanString(body.action || body.event, {
      max:80,
      field:"Audit-event",
      allowEmpty:false,
      pattern:/^[a-zA-Z0-9_.:-]+$/
    });
    const metadata = safeMetadata(body.metadata || {});
    await writeAudit(db, identity.email, "client_event", { event, metadata }, "client", null);
    return json({ ok:true });
  } catch (error) {
    return errorResponse(error);
  }
}

export function onRequestOptions(context) {
  return optionsResponse("GET,POST,OPTIONS", context.request);
}

export function onRequest() {
  return json({ ok:false, error:"Method not allowed." }, 405, { Allow:"GET,POST,OPTIONS" });
}
