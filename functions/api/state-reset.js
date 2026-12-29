import { restoreModuleState } from "./_module_state.js";
import { requireModule,isModularPlan,moduleWriteStatements } from "./_module_scope.js";
import { requireCompanyContext } from "./_tenancy.js";
import {
  DEFAULT_STATE_JSON,
  STATE_KEY,
  assertSameOrigin,
  canManageUsers,
  errorResponse,
  httpError,
  json,
  optionsResponse,
  writeAudit
} from "./_shared.js";
import { readJsonBody } from "./_validation.js";
import { readActiveState,writeStateCAS } from "./_state_storage.js";

const MARKER = "cws-state-reset-v1";

export async function onRequestPost(context) {
  try {
    assertSameOrigin(context.request, context.env || {});
    const { db, identity, user, tenantId } = await requireCompanyContext(context, { requireExpectedCompany: !["GET", "HEAD", "OPTIONS"].includes(context.request.method) });
    requireModule(user,'instellingen','importexport');
    if (!canManageUsers(user)) throw httpError("Alleen een actieve admin mag de planning leegmaken.", 403, "ADMIN_REQUIRED");

    const body = await readJsonBody(context.request, 8_000);
    if (String(body.confirm || "") !== "RESET_PLANNING") throw httpError("Bevestiging ontbreekt. Gebruik confirm: RESET_PLANNING.", 400, "RESET_CONFIRM_REQUIRED");
    const baseVersion = Number(body.baseVersion ?? context.request.headers.get("X-CWS-Base-Version"));
    if (!Number.isInteger(baseVersion) || baseVersion < 0) throw httpError("baseVersion ontbreekt of is ongeldig.", 428, "BASE_VERSION_REQUIRED");

    let state = JSON.parse(DEFAULT_STATE_JSON);
    if(isModularPlan(user.planKey)){
      const current=await readActiveState(db,{recover:false});
      state=restoreModuleState(current.state||{},state,user);
      // A reset must not delete recovery records for disabled modules.
      if(current.state?.projectTrash)state.projectTrash=current.state.projectTrash;
    }
    state.meta = { ...(state.meta || {}), resetAt: new Date().toISOString(), resetBy: identity.email, resetMarker: MARKER };
    const result = await writeStateCAS(db, { state, baseVersion, email: identity.email, atomicStatements:()=>moduleWriteStatements(db,user) });
    if (result.conflict) {
      return json({
        ok: false,
        error: "De planning is intussen gewijzigd. Herlaad de nieuwste versie voordat u wist.",
        code: "STATE_VERSION_CONFLICT",
        currentVersion: result.currentVersion,
        baseVersion,
        marker: MARKER
      }, 409);
    }
    await writeAudit(db, identity.email, "state_reset", { version: result.version, baseVersion, marker: MARKER }, "app_state", STATE_KEY);
    return json({ ok: true, version: result.version, marker: MARKER }, 200, { "X-CWS-Version": String(result.version) });
  } catch (error) {
    if (/CWS_PROJECT_AUTHORITY_CHANGED/.test(String(error?.message))) return errorResponse(httpError('De actieve modules zijn gewijzigd. Herlaad de planning.',409,'MODULE_SCOPE_CHANGED'));
    return errorResponse(error, 500, { marker: MARKER });
  }
}

export function onRequestOptions(context) {
  return optionsResponse("POST,OPTIONS", context.request);
}

export function onRequest() {
  return json({ ok: false, error: "Method not allowed.", marker: MARKER }, 405, { Allow: "POST,OPTIONS" });
}
