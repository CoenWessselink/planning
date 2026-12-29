import { planboardTransport } from "./_planboard_transport.js";
import { moduleStateView,restoreModuleState } from "./_module_state.js";
import { authorizeModuleState, hasModule,isModularPlan,moduleWriteStatements } from "./_module_scope.js";
import { verifyReleaseChanges } from "./_release_evidence.js";
import { materialStateAuthority } from "./_material_authority.js";
import { requireCompanyContext } from "./_tenancy.js";
import { stateDifferences } from './_state_diff.js';
import "../../js/core/project_lifecycle_model.js";
import "../../js/core/project-split-model.js";
import { authorizeDepartmentState } from "./_department_scope.js";
import { authorizeProjectState, canWriteProjectState, isProjectScoped, projectStateView, projectWriteAuthorizationStatements } from "./_project_scope.js";
import {
  STATE_KEY,
  assertSameOrigin,
  canWriteState,
  errorResponse,
  json,
  optionsResponse,
  rawStateResponse,
  stateResponseHeaders,
  writeAudit
} from "./_shared.js";
import { byteLength, httpError } from "./_validation.js";
import { readStateRequestText } from "./_state_request.js";
import {
  isDestructiveReplacement,
  parseStateManifest,
  readActiveState,
  readStateChunk,
  sha256Hex,
  stateMetrics,
  writeStateCAS
} from "./_state_storage.js";

const MARKER = "cws-state-api-v2-atomic-cas";

const lifecycle = globalThis.CWS_ProjectLifecycleModel;
const canManageTrash = user => !isProjectScoped(user) && canWriteState(user) &&
  hasModule(user,'projecten') && !user.supportReadOnly && !user.supportSession;

// Keep the original deadline authoritative across concurrent writes, old
// clients, browser clock changes and retries. Expiry is enforced on reads and
// before any restore. Compact expired copies at the next successful CAS save.
function reconcileTrash(current, incoming, user) {
  const now=Date.now();
  for(const [id,prior] of Object.entries(current?.projectTrash||{})){
    if(!prior?.project && !prior?.expired)continue;
    if(Object.hasOwn(current.projects?.byId||{},id))continue;
    if(Object.hasOwn(incoming.projects?.byId||{},id)){
      if(!canManageTrash(user))throw httpError('Geen rechten om een project te herstellen.',403,'PROJECT_TRASH_FORBIDDEN');
      if(!lifecycle.available(prior,id,now))throw httpError('De hersteltermijn van dit project is verstreken.',409,'PROJECT_TRASH_EXPIRED');
      if(Object.hasOwn(incoming.projectTrash||{},id))throw httpError('Deze projectidentiteit staat nog in de prullenbak.',409,'PROJECT_TRASH_CONFLICT');
    }else{
      // Older editors can omit a recovery copy on a save. Do not lose it.
      if(['__proto__','prototype','constructor'].includes(id))continue;
      incoming.projectTrash??={};
      incoming.projectTrash[id]=prior;
    }
  }
  for(const [id,record] of Object.entries(incoming.projectTrash||{})){
    if(Object.hasOwn(current?.projectTrash||{},id))continue;
    if(!canManageTrash(user))throw httpError('Geen rechten om projecten te verwijderen.',403,'PROJECT_TRASH_FORBIDDEN');
    if(Object.hasOwn(current?.projects?.byId||{},id)&&!Object.hasOwn(incoming.projects?.byId||{},id)){
      if(!record?.project||record.expired||record.id!==id)throw httpError('Ongeldige herstelkopie.',409,'PROJECT_TRASH_INVALID');
      record.deletedAt=new Date(now).toISOString();
      record.retentionDays=30;
      record.deletedBy=user.email;
      if(!lifecycle.available(record,id,now))throw httpError('Ongeldige herstelkopie.',409,'PROJECT_TRASH_INVALID');
    }
  }
  lifecycle.expireCopies(incoming,now);
}

function safeHeader(value) {
  return String(value ?? "").replace(/[\r\n]/g, " ");
}

function rawRequested(request, url) {
  return request.headers.get("X-CWS-State-Response") === "raw-state" || url.searchParams.get("payload") === "raw-state";
}

function parseBaseVersion(request, url, body = null) {
  const candidates = [
    request.headers.get("X-CWS-Base-Version"),
    url.searchParams.get("baseVersion"),
    body?.baseVersion
  ];
  const supplied = candidates.find(value => value !== null && value !== undefined && String(value).trim() !== "");
  const parsed = Number(supplied);
  if (!Number.isInteger(parsed) || parsed < 0) throw httpError("baseVersion ontbreekt of is ongeldig.", 428, "BASE_VERSION_REQUIRED");
  return parsed;
}

async function readIncomingState(context) {
  const url = new URL(context.request.url);
  const rawMode = context.request.headers.get("X-CWS-State-Payload") === "raw-state" || url.searchParams.get("payload") === "raw-state";
  const text = await readStateRequestText(context.request, {rawMode});
  if (rawMode) {
    let state;
    try { state = JSON.parse(text); }
    catch (_) { throw httpError("Inkomende state is geen geldige JSON.", 400, "STATE_JSON_INVALID"); }
    return { state, baseVersion: parseBaseVersion(context.request, url), rawMode: true, bytes: byteLength(text) };
  }
  let body;
  try { body = JSON.parse(text || "{}"); }
  catch (_) { throw httpError("Ongeldige JSON-body.", 400, "JSON_INVALID"); }
  if (!body?.state || typeof body.state !== "object" || Array.isArray(body.state)) throw httpError("Body moet een state-object bevatten.", 400, "STATE_BODY_REQUIRED");
  return { state: body.state, baseVersion: parseBaseVersion(context.request, url, body), rawMode: false, bytes: byteLength(JSON.stringify(body.state)) };
}

function destructiveIntentAllowed(request, user, baseVersion, assessment) {
  if (!assessment.destructive) return true;
  if (String(user?.role || "").toLowerCase() !== "admin") throw httpError("Grote gegevensverwijdering vereist een beheerder.", 403, "DESTRUCTIVE_ADMIN_REQUIRED", assessment);
  const intent = String(request.headers.get("X-CWS-Destructive-Intent") || "").trim().toLowerCase();
  const confirm = String(request.headers.get("X-CWS-Destructive-Confirm") || "").trim();
  const allowed = new Set(["import", "restore", "reset-demo", "recovery"]);
  if (!allowed.has(intent) || confirm !== String(baseVersion)) {
    throw httpError("Grote gegevensverwijdering is geblokkeerd zonder expliciete bevestiging.", 409, "DESTRUCTIVE_CONFIRM_REQUIRED", {
      ...assessment,
      requiredIntent: Array.from(allowed),
      requiredConfirm: String(baseVersion)
    });
  }
  return true;
}

async function authenticate(context, { write = false } = {}) {
  const scope = await requireCompanyContext(context, { requireExpectedCompany: !["GET", "HEAD", "OPTIONS"].includes(context.request.method) });
  const { user } = scope;
  if (write && (isProjectScoped(user) ? !canWriteProjectState(user) : !canWriteState(user) && !canWriteProjectState(user) && String(user.role).toLowerCase() !== "afdelingsplanner")) throw httpError("Gebruiker heeft alleen leesrechten.", 403, "STATE_WRITE_FORBIDDEN");
  return scope;
}

function responseMeta(resolved, user) {
  return stateResponseHeaders({
    exists: resolved.exists,
    version: resolved.activeVersion ?? resolved.version,
    updatedAt: resolved.row?.updated_at || "",
    updatedBy: resolved.row?.updated_by || "",
    user,
    bytes: resolved.bytes,
    chunked: resolved.chunked,
    chunkCount: resolved.chunkCount,
    checksum: resolved.checksum
  });
}

export async function onRequestGet(context) {
  try {
    const { db, user, tenantId } = await authenticate(context);
    const url = new URL(context.request.url);
    // Keep passive co-editing checks scoped to the current membership.
    // Avoid reading, decompressing and filtering an entire model for each poll.
    if(url.searchParams.get("payload")==="planning-version" && !url.searchParams.has("chunkIndex")){
      const head = await db.prepare("SELECT version FROM app_state WHERE tenant_id = ? AND state_key = ?")
        .bind(tenantId, STATE_KEY).first();
      return json({ok:true,companyId:tenantId,version:Number(head?.version || 0)},200,{"Cache-Control":"private, no-store"});
    }
    let resolved = await readActiveState(db, { recover: true });
    const scoped = isProjectScoped(user);
    if (scoped) {
      // Manifest/chunk retrieval must never expose the complete company state.
      if (url.searchParams.has('chunkIndex')) throw httpError('Statechunks zijn niet beschikbaar voor projecttoegang.', 403, 'PROJECT_CHUNK_FORBIDDEN');
      const state = projectStateView(resolved.state || {}, user);
      const raw = JSON.stringify(state);
      resolved = { ...resolved, state, raw, bytes: byteLength(raw), checksum: await sha256Hex(raw), chunked: false, chunkCount: 0, manifest: null,
        row: resolved.row ? { ...resolved.row, updated_by: '' } : resolved.row };
    }
    if(!scoped && resolved.state?.projectTrash){
      const state=resolved.state;
      if(!canManageTrash(user)||lifecycle.expireCopies(state)){
        if(!canManageTrash(user))delete state.projectTrash;
        // Never allow a manifest/chunk request for a pre-filtered document.
        const raw=JSON.stringify(state);
        resolved={...resolved,state,raw,bytes:byteLength(raw),checksum:await sha256Hex(raw),chunked:false,chunkCount:0,manifest:null};
      }
    }
    if (resolved.exists && isModularPlan(user.planKey)) {
      const state=moduleStateView(resolved.state,user),raw=JSON.stringify(state);
      resolved={...resolved,state,raw,bytes:byteLength(raw),checksum:await sha256Hex(raw),chunked:false,chunkCount:0,manifest:null};
    }
    const headers = responseMeta(resolved, user);
    headers["X-CWS-Marker"] = MARKER;
    headers["X-CWS-Recovered-Truncated-State"] = resolved.recovered ? "1" : "0";
    headers["X-CWS-Unrecoverable-Invalid-Chunks"] = "0";
    headers["X-CWS-Access-Scope"] = scoped ? 'projects' : 'company';

    const chunkIndexValue = url.searchParams.get("chunkIndex");
    if (chunkIndexValue !== null) {
      if (!resolved.exists || !resolved.chunked || resolved.recovered) throw httpError("Statechunk is niet beschikbaar.", 404, "STATE_CHUNK_NOT_AVAILABLE");
      const index = Number(chunkIndexValue);
      const version = Number(url.searchParams.get("version") || resolved.version);
      if (!Number.isInteger(index) || index < 0 || index >= resolved.chunkCount || version !== resolved.version) throw httpError("Statechunkparameters zijn ongeldig.", 400, "STATE_CHUNK_PARAMETERS");
      const chunk = await readStateChunk(db, { version, index });
      return rawStateResponse(chunk, 200, {
        ...headers,
        "Content-Type": "text/plain; charset=utf-8",
        "X-CWS-Chunk-Index": String(index),
        "X-CWS-Chunk-Version": String(version)
      });
    }

    if (rawRequested(context.request, url)) {
      if (resolved.exists && resolved.chunked && !resolved.recovered && (url.searchParams.get("chunks") === "auto" || url.searchParams.get("manifest") === "1")) {
        return rawStateResponse(JSON.stringify(resolved.manifest), 200, {
          ...headers,
          "X-CWS-Chunked-Manifest": "1"
        });
      }
      // Never use a partial response for guests or for an ordinary state read.
      const packed = !scoped && !resolved.recovered
        ? await planboardTransport(context.request, resolved, user) : null;
      const payload = packed ? packed.body : resolved.raw;
      if (packed) {
        headers["X-CWS-Board-Encoding"] = packed.format;
        headers["Cache-Control"] = "private, no-store, no-transform";
      }
      // Project and department filtering has already run. Compress only the
      // exact body the requesting client may read. Keep old clients on JSON.
      if(context.request.headers.get("X-CWS-State-Stream")==="gzip"&&payload?.length>=131072&&typeof CompressionStream==="function"){
        const stream=new Response(payload).body.pipeThrough(new CompressionStream("gzip"));
        return rawStateResponse(stream,200,{
          ...headers,"X-CWS-Chunked-Manifest":"0","X-CWS-State-Stream":"gzip",
          "Content-Type":"application/gzip","Cache-Control":"private, no-store, no-transform"
        });
      }
      return rawStateResponse(payload || "", 200, {
        ...headers,
        "X-CWS-Chunked-Manifest": "0"
      });
    }

    return json({
      ok: true,
      exists: resolved.exists,
      tenantId,
      stateKey: STATE_KEY,
      version: Number(resolved.activeVersion ?? resolved.version ?? 0),
      stateJson: resolved.exists ? resolved.raw : null,
      stateEncoding: resolved.exists ? "json-string" : "empty",
      bytes: resolved.bytes,
      checksum: resolved.checksum || null,
      updatedAt: resolved.row?.updated_at || null,
      updatedBy: resolved.row?.updated_by || null,
      recovered: Boolean(resolved.recovered),
      recoveredFromVersion: resolved.recoveredFromVersion || null,
      user: { email: user.email, displayName: user.display_name, role: user.role, departmentIds: user.departmentIds || [], accessScope: user.accessScope || 'company', projectGrants: user.projectGrants || [], active: Boolean(Number(user.active)) },
      storage: { chunked: resolved.chunked, chunkCount: resolved.chunkCount, marker: MARKER }
    }, 200, headers);
  } catch (error) {
    return errorResponse(error, 500, { marker: MARKER });
  }
}

export async function onRequestPut(context) {
  try {
    assertSameOrigin(context.request, context.env || {});
    const ctx = await authenticate(context, { write: true });
    const { db, identity, user } = ctx;
    const incoming = await readIncomingState(context);
    const current = await readActiveState(db, { recover: true });
    const activeVersion=Number(current.activeVersion ?? current.version ?? 0);
    // A stale document cannot be compared against a newer authority snapshot
    // as if it were an attempted settings edit. This also applies to restricted
    // module packages: return the normal CAS conflict so permitted planning
    // fields can be merged while newer protected configuration is retained.
    if(incoming.baseVersion!==activeVersion){
      return json({ok:false,error:"State is gewijzigd door een andere gebruiker. Herlaad eerst de actuele versie.",code:"STATE_VERSION_CONFLICT",currentVersion:activeVersion,baseVersion:incoming.baseVersion,marker:MARKER},409);
    }
    if (isModularPlan(user.planKey)) {
      // A project editor must only merge back their own original projection.
      incoming.state=restoreModuleState(projectStateView(current.state||{},user),incoming.state,user);
    }
    if(!isProjectScoped(user)&&!canManageTrash(user)&&current.state?.projectTrash&&!Object.hasOwn(incoming.state||{},'projectTrash')){
      // Company users without project-edit access did not receive these copies.
      incoming.state.projectTrash=structuredClone(current.state.projectTrash);
    }
    incoming.state = authorizeProjectState(current.state || {}, incoming.state, user);
    if (!isProjectScoped(user) && !canWriteProjectState(user)) incoming.state = authorizeDepartmentState(current.state || {}, incoming.state, user);
    incoming.state = authorizeModuleState(current.state || {}, incoming.state, user);
    reconcileTrash(current.state || {},incoming.state,user);
    if(JSON.stringify(current.state?.projects?.planboardFields)!==JSON.stringify(incoming.state?.projects?.planboardFields)&&user.role!=='admin')throw httpError('Alleen een beheerder kan gedeelde werkvoorraadkolommen definiëren.',403,'WORK_FIELD_FORBIDDEN');
    try{globalThis.CWSProjectSplitModel.assertProtectedRecords(current.state||{},incoming.state);}catch(error){throw httpError(error.message,403,error.code||"PROJECT_SPLIT_FORBIDDEN");}
    const materialAuthority=await materialStateAuthority(db,current.state||{},incoming.state);
    const assessment = isDestructiveReplacement(current.state || {}, incoming.state);
    const recoverableRemoval=globalThis.CWS_ProjectLifecycleModel.isRecoverableRemoval(current.state || {},incoming.state);
    if(!recoverableRemoval) destructiveIntentAllowed(context.request, user, incoming.baseVersion, assessment);

    const evidence = await verifyReleaseChanges(context.env, ctx, current.state || {}, incoming.state);
    const result = await writeStateCAS(db, {
      state: incoming.state,
      baseVersion: incoming.baseVersion,
      email: identity.email,
      atomicStatements:({version})=>[...moduleWriteStatements(db,user),...evidence(version),...materialAuthority(),...((isProjectScoped(user)||(user.projectGrants?.length&&!['admin','planner'].includes(user.role)))?projectWriteAuthorizationStatements(db,user):[])]
    });
    if (result.conflict) {
      return json({
        ok: false,
        error: "State is gewijzigd door een andere gebruiker. Herlaad eerst de actuele versie.",
        code: "STATE_VERSION_CONFLICT",
        currentVersion: result.currentVersion,
        baseVersion: result.baseVersion,
        marker: MARKER
      }, 409);
    }

    try {
      await writeAudit(db, identity.email, "state_saved", {
        version: result.version,
        baseVersion: result.baseVersion,
        bytes: result.bytes,
        checksum: result.checksum,
        chunked: result.chunked,
        chunkCount: result.chunkCount,
        rawMode: incoming.rawMode,
        metrics: stateMetrics(result.state),
        destructiveAssessment: assessment,
        role:user.role,
        ...stateDifferences(current.state||{},result.state),
        marker: MARKER
      }, "app_state", STATE_KEY);
    } catch (_) {}

    const responseProjection = isProjectScoped(user)||isModularPlan(user.planKey)
      ? JSON.stringify(moduleStateView(projectStateView(result.state,user),user)) : null;
    const responseChecksum = responseProjection === null ? result.checksum : await sha256Hex(responseProjection);
    const responseBytes = responseProjection === null ? result.bytes : byteLength(responseProjection);
    return json({
      ok: true,
      version: result.version,
      updatedBy: identity.email,
      bytes: responseBytes,
      checksum: responseChecksum,
      storage: { chunked: responseProjection === null && result.chunked, chunkCount: responseProjection === null ? result.chunkCount : 0, marker: MARKER },
      v82: { marker: MARKER, chunked: responseProjection === null && result.chunked, chunkCount: responseProjection === null ? result.chunkCount : 0 }
    }, 200, {
      "X-CWS-Version": String(result.version),
      "X-CWS-Checksum": safeHeader(responseChecksum)
    });
  } catch (error) {
    if (/CHECK constraint failed: allowed=1/.test(String(error?.message||error))) return errorResponse(httpError('De Materiaal-koppeling is intussen gewijzigd. Vernieuw de planning voordat u verdergaat.',409,'MATERIAL_LINK_AUTHORITY_CHANGED'));
    if (/CWS_PROJECT_AUTHORITY_CHANGED/.test(String(error?.message || error))) return errorResponse(httpError('Uw project- of bedrijfsrechten zijn gewijzigd. Herlaad de planning voordat u verdergaat.', 403, 'PROJECT_AUTHORITY_CHANGED'), 403, { marker: MARKER });
    return errorResponse(error, 500, { marker: MARKER });
  }
}

export function onRequestOptions(context) {
  return optionsResponse("GET,PUT,OPTIONS", context.request);
}

export function onRequest() {
  return json({ ok: false, error: "Method not allowed.", code: "METHOD_NOT_ALLOWED", marker: MARKER }, 405, { Allow: "GET,PUT,OPTIONS" });
}
