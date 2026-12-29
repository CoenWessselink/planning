import { authenticateRequest, isLocalRequest } from "./_auth.js";
import { byteLength, httpError, normalizeEmail, safeMetadata } from "./_validation.js";

export const TENANT_ID = "internal";
export const STATE_KEY = "main";
export function tenantIdForDb(db) { return db?.cwsTenantId || TENANT_ID; }
export const MAX_STATE_BYTES = 4_500_000;

export const DEFAULT_STATE_JSON = JSON.stringify({
  schemaVersion: 12,
  meta: { dirty: false, updatedAt: null, lastAction: null },
  ui: { role: "Admin", lastApp: "projecten", lastTab: "Alle", week: { year: 2026, week: 15 }, planView: "week", scroll: {} },
  user: { name: "Gebruiker", role: "admin", dept: "" },
  roles: {
    admin: { name: "Admin", permissions: ["*"] },
    planner: { name: "Planner", permissions: ["view_projects", "edit_projects", "view_planning", "edit_planning", "auto_plan", "view_reports", "audit_view", "import_data"] },
    viewer: { name: "Viewer", permissions: ["view_projects", "view_planning", "view_reports"] }
  },
  auditLog: [],
  projects: { order: [], byId: {}, deptHours: [] },
  resources: { order: [], byId: {} },
  departments: { order: [], byId: {} },
  tasks: { byProject: {} },
  allocations: { byWeek: {} },
  planbord: { byDeptWeek: {} },
  settings: { tables: {}, datasets: {}, logo: null },
  gantt: { hoursByDay: {}, sourcesByDay: {} },
  ganttV2: { expanded: {}, byProject: {}, ui: { showCritical: false, showDeps: true, viewMode: "both", zoom: "week" } },
  projectOverview: { notesByProject: {}, statusByProject: {} },
  projectPlanning: { byWeek: {}, columns: [] },
  transport: { vehicles: [], drivers: [], locations: [], trips: [] },
  reports: { active: "cap_week", templates: [] }
});

const REQUIRED_SCHEMA = {
  cws_activity_notification_rules: ["id", "company_id", "assignment_id", "field", "recipients_json", "channel", "active", "min_audit_id", "version", "created_by", "created_at", "updated_at"],
  cws_activity_notification_reads: ["company_id", "recipient_email", "source_key", "read_at"],
  cws_provider_observations: ["id","checked_at","recorded_at","actor_email","source_kind","report_name","report_sha256","services_json","reason","request_fingerprint"],
  cws_inbox_notifications: ["id", "source_kind", "source_id", "recipient", "status", "claim_id", "message_id", "created_at", "attempted_at", "completed_at"],
  cws_companies: ["id", "name", "status", "seat_limit", "module_ids_json", "capacity_trial_until", "planboard_trial_until", "trial_enabled", "trial_starts_at", "trial_ends_at"],
  cws_memberships: ["company_id", "email", "role", "active", "department_ids_json", "last_seen_at", "access_scope"],
  cws_invitations: ["id", "company_id", "token_hash", "status", "expires_at", "personal_message", "initial_owner", "project_id", "project_role", "scope_kind", "access_expires_at", "external_company"],
  cws_project_members: ["company_id", "project_id", "email", "role", "scope_kind", "department_ids_json", "expires_at", "active", "created_by", "updated_by"],
  cws_project_authority_checks: ["id", "allowed"],
  cws_files: ["id", "company_id", "object_key", "sha256", "storage_provider", "audience", "reader_emails_json", "metadata_version", "revision", "category"],
  cws_company_admin: ["company_id", "contacts_json", "notes", "updated_at", "updated_by"],
  cws_support_tickets: ["id", "company_id", "subject", "description", "status", "priority", "assignee_email", "created_by", "created_at", "updated_at"],
  cws_support_notes: ["id", "ticket_id", "body", "internal", "created_by", "created_at"],
  cws_support_consents: ["id", "company_id", "granted_by", "reason", "expires_at", "revoked_at", "created_at", "target_email", "project_id"],
  cws_support_sessions: ["id", "company_id", "consent_id", "actor_email", "reason", "expires_at", "ended_at", "created_at", "target_email", "project_id"],
  cws_board_invitations: ["id", "company_id", "board_id", "first_version", "email", "display_name", "role", "scope_json", "token_hash", "expires_at", "access_expires_at", "status", "delivery_status", "personal_message", "language", "created_by", "created_at", "accepted_at", "revoked_at", "request_id", "request_hash"],
  cws_board_participants: ["company_id", "board_id", "email", "role", "invitation_id", "scope_json", "expires_at", "active", "membership_required", "granted_by", "created_at", "updated_at"],
  cws_planboard_deliveries: ["id", "company_id", "workboard_project_recipient"],
  cws_workboard_sources: ["company_id", "board_id", "version", "actor", "state_version", "kind", "source_json", "request_id", "request_hash", "created_at"],
  cws_platform_evidence: ["id", "kind", "outcome", "checked_at", "recorded_at", "actor_email", "report_name", "report_sha256", "source_commit", "summary_json", "reason", "request_fingerprint"],
  cws_billing_orders: ["id", "company_id", "attempt_no", "resume_key", "legal_acceptance_id"],
  cws_legal_acceptances: ["id", "company_id", "order_id", "attempt_no", "package_version", "package_sha256", "snapshot_json", "accepted_by", "accepted_at"],
  cws_data_requests: ["id", "company_id", "request_type", "status", "created_by", "created_at", "target_at", "retrieval_until"],
  cws_billing_attempts: ["order_id", "attempt_no", "company_id", "payment_id", "status"],
  cws_billing_profiles: ["company_id", "billing_json", "updated_by"],
  cws_recovery_exports: ["id", "company_id", "actor_email", "state_version", "checksum", "expires_at", "used_at"],
  cws_file_chunks: ["company_id", "file_id", "chunk_index", "chunk_base64"],
  app_state: ["tenant_id", "state_key", "state_json", "version", "updated_at", "updated_by"],
  app_state_chunks: ["tenant_id", "state_key", "version", "chunk_index", "chunk_text", "created_at"],
  app_state_commits: ["tenant_id", "state_key", "version", "parent_version", "state_json", "checksum", "bytes", "chunk_count", "created_at", "created_by"],
  audit_log: ["id", "tenant_id", "actor_email", "action", "entity_type", "entity_id", "metadata_json", "created_at"],
  app_users: ["email", "display_name", "role", "active", "created_at"],
  app_user_departments: ["user_email", "department_id", "created_at"],
  app_revisions: ["tenant_id", "project_id", "revision_id", "rev_no", "revision_date", "status", "description", "note", "snapshot_json", "created_at", "created_by"]
};

export const SECURITY_HEADERS = Object.freeze({
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "SAMEORIGIN",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
  "Cross-Origin-Opener-Policy": "same-origin",
  "Cross-Origin-Resource-Policy": "same-origin",
  "Strict-Transport-Security": "max-age=31536000; includeSubDomains",
  "Content-Security-Policy": "default-src 'self'; base-uri 'self'; object-src 'none'; frame-ancestors 'self'; form-action 'self'; script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self'; frame-src 'self'; worker-src 'self' blob:; manifest-src 'self'"
});

export function responseHeaders(extra = {}) {
  return {
    "Cache-Control": "no-store",
    ...SECURITY_HEADERS,
    ...extra
  };
}

export function applySecurityHeaders(response) {
  const headers = new Headers(response.headers);
  for (const [key, value] of Object.entries(SECURITY_HEADERS)) headers.set(key, value);
  if (!headers.has("Cache-Control") && headers.get("Content-Type")?.includes("application/json")) headers.set("Cache-Control", "no-store");
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}

export function json(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: responseHeaders({ "Content-Type": "application/json; charset=utf-8", ...extraHeaders })
  });
}

export function rawStateResponse(body, status = 200, extraHeaders = {}) {
  return new Response(body || "", {
    status,
    headers: responseHeaders({ "Content-Type": "application/json; charset=utf-8", ...extraHeaders })
  });
}

export function optionsResponse(methods = "GET,OPTIONS") {
  return new Response(null, {
    status: 204,
    headers: responseHeaders({ Allow: methods })
  });
}

export function errorResponse(error, fallbackStatus = 500, extra = {}) {
  const status = Number(error?.status || fallbackStatus) || fallbackStatus;
  const publicError = status >= 500 && !error?.status
    ? "Onverwachte serverfout."
    : (error?.message || String(error || "Onbekende fout"));
  const code = status >= 500 && !error?.code ? "INTERNAL_ERROR" : (error?.code || "REQUEST_FAILED");
  if (status >= 500) console.error("CWS API error", { code, message:error?.message || String(error), stack:error?.stack });
  return json({
    ok: false,
    error: publicError,
    code,
    ...(status < 500 && error?.details ? { details: error.details } : {}),
    ...extra
  }, status);
}

export function assertSameOrigin(request, env = {}) {
  const method = String(request.method || "GET").toUpperCase();
  if (["GET", "HEAD", "OPTIONS"].includes(method)) return true;
  const url = new URL(request.url);
  const origin = String(request.headers.get("Origin") || "").trim();
  if (origin) {
    if (origin !== url.origin) throw httpError("Cross-origin wijzigingsverzoek geweigerd.", 403, "ORIGIN_FORBIDDEN");
    return true;
  }
  const fetchSite = String(request.headers.get("Sec-Fetch-Site") || "").toLowerCase();
  if (fetchSite === "same-origin") return true;
  if (isLocalRequest(request) && String(env.CWS_LOCAL_AUTH_BYPASS || "").toLowerCase() === "true") return true;
  if (!fetchSite) throw httpError("Origin-header ontbreekt bij wijzigingsverzoek.", 403, "ORIGIN_REQUIRED");
  throw httpError("Onbetrouwbare request-origin geweigerd.", 403, "ORIGIN_FORBIDDEN");
}

async function tableInfo(db, tableName) {
  const safeName = String(tableName).replace(/[^a-zA-Z0-9_]/g, "");
  const result = await db.prepare(`PRAGMA table_info(${safeName})`).all();
  return result.results || [];
}

function hasCompositePrimaryKey(info, cols) {
  const pk = info.filter(row => Number(row.pk) > 0).sort((a, b) => Number(a.pk) - Number(b.pk)).map(row => row.name);
  return pk.length === cols.length && cols.every((col, index) => pk[index] === col);
}

export async function verifyRequiredSchema(db) {
  const errors = [];
  for (const [tableName, columns] of Object.entries(REQUIRED_SCHEMA)) {
    let info = [];
    try { info = await tableInfo(db, tableName); } catch (_) {}
    const existing = info.map(row => row.name);
    if (!existing.length) {
      errors.push(`Tabel ${tableName} ontbreekt.`);
      continue;
    }
    const missing = columns.filter(column => !existing.includes(column));
    if (missing.length) errors.push(`Tabel ${tableName} mist kolom(men): ${missing.join(", ")}.`);
    if (["app_state", "app_state_chunks", "app_state_commits", "app_revisions", "cws_project_members"].includes(tableName)) {
      const expected = {
        app_state: ["tenant_id", "state_key"],
        app_state_chunks: ["tenant_id", "state_key", "version", "chunk_index"],
        app_state_commits: ["tenant_id", "state_key", "version"],
        app_revisions: ["tenant_id", "project_id", "revision_id"],
        cws_project_members: ["company_id", "project_id", "email"]
      }[tableName];
      if (!hasCompositePrimaryKey(info, expected)) errors.push(`Tabel ${tableName} heeft niet de vereiste primary key.`);
    }
  }
  return { ok: errors.length === 0, errors };
}

export async function requireRuntimeSchema(db) {
  const schema = await verifyRequiredSchema(db);
  if (!schema.ok) {
    throw httpError("D1-schema is niet gemigreerd. Voer de meegeleverde migraties uit.", 503, "D1_MIGRATION_REQUIRED", schema.errors);
  }
  return schema;
}

// Compatibiliteitsnaam voor oudere imports; voert bewust geen DDL of datamigratie uit.
export const ensureSchema = requireRuntimeSchema;

export async function getUser(db, email) {
  const user = await db.prepare("SELECT email, display_name, role, active, created_at FROM app_users WHERE lower(email) = lower(?) LIMIT 1")
    .bind(email).first();
  if(!user)return null;
  const scopes=await db.prepare("SELECT department_id FROM app_user_departments WHERE lower(user_email)=lower(?) ORDER BY department_id").bind(email).all();
  return {...user,departmentIds:(scopes.results||[]).map(row=>row.department_id)};
}

export async function getAuthorizedUser(db, email, env = {}) {
  const normalized = normalizeEmail(email);
  let user = await getUser(db, normalized);
  if (!user) {
    const bootstrapEmails = new Set(
      [env.CWS_BOOTSTRAP_ADMIN_EMAIL, env.CWS_BOOTSTRAP_ADMIN_EMAILS]
        .flatMap(value => String(value || "").split(/[\s,;]+/))
        .map(value => value.trim().toLowerCase())
        .filter(Boolean)
    );
    const countRow = await db.prepare("SELECT COUNT(*) AS count FROM app_users").first();
    if (Number(countRow?.count || 0) === 0 && bootstrapEmails.has(normalized)) {
      const displayName = normalized.split("@")[0].slice(0, 100);
      await db.prepare("INSERT OR IGNORE INTO app_users (email, display_name, role, active) VALUES (?, ?, 'admin', 1)")
        .bind(normalized, displayName).run();
      user = await getUser(db, normalized);
    }
  }
  if (!user) throw httpError("Gebruiker is niet geautoriseerd voor CWS Planning.", 403, "USER_NOT_PROVISIONED");
  if (!Number(user.active)) throw httpError("Gebruiker is inactief.", 403, "USER_INACTIVE");
  return user;
}

// Compatibiliteitsnaam; onbekende gebruikers worden niet meer automatisch aangemaakt.
export async function getOrCreateUser(db, email, env = {}) {
  return getAuthorizedUser(db, email, env);
}

export async function requireIdentity(context) {
  const identity = await authenticateRequest(context.request, context.env || {});
  return identity;
}

export function canWriteState(user) {
  return Boolean(Number(user?.active)) && ["admin", "planner"].includes(String(user?.role || "").toLowerCase());
}

export function canViewAudit(user) {
  return Boolean(Number(user?.active)) && ["admin", "planner"].includes(String(user?.role || "").toLowerCase());
}

export function canManageUsers(user) {
  return Boolean(Number(user?.active)) && String(user?.role || "").toLowerCase() === "admin";
}

export function prepareAudit(db, email, action, metadata = {}, entityType = null, entityId = null) {
  const safeAction = String(action || "unknown").trim().slice(0, 100).replace(/[^a-zA-Z0-9_.:-]/g, "_") || "unknown";
  const safeEntityType = entityType == null ? null : String(entityType).slice(0, 80);
  const safeEntityId = entityId == null ? null : String(entityId).slice(0, 200);
  const cleanMetadata = safeMetadata(metadata);
  return db.prepare(
    `INSERT INTO audit_log
      (tenant_id, actor_email, action, entity_type, entity_id, metadata_json)
     VALUES (?, ?, ?, ?, ?, ?)`
  ).bind(tenantIdForDb(db), normalizeEmail(email), safeAction, safeEntityType, safeEntityId, JSON.stringify(cleanMetadata));
}

export async function writeAudit(db, email, action, metadata = {}, entityType = null, entityId = null) {
  await prepareAudit(db, email, action, metadata, entityType, entityId).run();
}

export function stateResponseHeaders({ exists, version, updatedAt, updatedBy, user, bytes, chunked, chunkCount, checksum = "" }) {
  const clean = value => String(value ?? "").replace(/[\r\n]/g, " ");
  return {
    "X-CWS-OK": "true",
    "X-CWS-Company": clean(user?.tenantId || TENANT_ID),
    "X-CWS-State-Exists": exists ? "1" : "0",
    "X-CWS-Version": String(Number(version || 0)),
    "X-CWS-Updated-At": clean(updatedAt),
    "X-CWS-Updated-By": clean(updatedBy),
    "X-CWS-User-Email": clean(user?.email),
    "X-CWS-User-Role": clean(user?.role || "viewer"),
    "X-CWS-User-Departments": JSON.stringify(user?.departmentIds || []),
    "X-CWS-User-Display-Name": clean(user?.display_name || user?.email),
    "X-CWS-Bytes": String(Number(bytes || 0)),
    "X-CWS-Chunked": chunked ? "1" : "0",
    "X-CWS-Chunk-Count": String(Number(chunkCount || 0)),
    "X-CWS-Checksum": clean(checksum),
    "Access-Control-Expose-Headers": "X-CWS-Company,X-CWS-OK,X-CWS-State-Exists,X-CWS-Version,X-CWS-Updated-At,X-CWS-Updated-By,X-CWS-User-Email,X-CWS-User-Role,X-CWS-User-Departments,X-CWS-User-Display-Name,X-CWS-Bytes,X-CWS-Chunked,X-CWS-Chunk-Count,X-CWS-Checksum"
  };
}

export { authenticateRequest, isLocalRequest, byteLength, httpError };
