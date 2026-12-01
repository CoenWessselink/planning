import {
  assertSameOrigin,
  canManageUsers,
  errorResponse,
  getAuthorizedUser,
  httpError,
  json,
  optionsResponse,
  requireIdentity,
  requireRuntimeSchema,
  writeAudit
} from "./_shared.js";
import { cleanString, normalizeEmail, readJsonBody } from "./_validation.js";
import { readActiveState } from "./_state_storage.js";
import { departmentIndex } from "./_department_scope.js";

async function requireAdmin(context) {
  const db = context.env?.DB;
  if (!db) throw httpError("D1-binding DB ontbreekt.", 500, "D1_BINDING_MISSING");
  await requireRuntimeSchema(db);
  const identity = await requireIdentity(context);
  const user = await getAuthorizedUser(db, identity.email, context.env || {});
  if (!canManageUsers(user)) throw httpError("Alleen een actieve admin mag gebruikers beheren.", 403, "ADMIN_REQUIRED");
  return { db, identity, user };
}

export async function onRequestGet(context) {
  try {
    const { db } = await requireAdmin(context);
    const result = await db.prepare(
      "SELECT email, display_name, role, active, created_at FROM app_users ORDER BY created_at ASC, email ASC"
    ).all();
    const scopes=await db.prepare("SELECT user_email, department_id FROM app_user_departments ORDER BY department_id").all();
    const users=(result.results||[]).map(user=>({...user,departmentIds:(scopes.results||[]).filter(row=>String(row.user_email).toLowerCase()===String(user.email).toLowerCase()).map(row=>row.department_id)}));
    return json({ ok:true, users });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function onRequestPut(context) {
  try {
    assertSameOrigin(context.request, context.env || {});
    const { db, identity } = await requireAdmin(context);
    const body = await readJsonBody(context.request, 16_000);
    const email = normalizeEmail(body.email);
    const role = cleanString(body.role || "viewer", { max:20, field:"Rol", allowEmpty:false }).toLowerCase();
    if (!["admin", "planner", "viewer", "afdelingsplanner"].includes(role)) throw httpError("Ongeldige rol.", 400, "ROLE_INVALID");
    const active = body.active === false ? 0 : 1;
    const displayName = cleanString(body.displayName || email.split("@")[0], { max:100, field:"Weergavenaam", allowEmpty:false });

    const existing = await db.prepare("SELECT email, role, active FROM app_users WHERE lower(email)=lower(?)").bind(email).first();
    let departmentIds=[];
    if(role === "afdelingsplanner"){
      let requested=body.departmentIds;
      if(requested===undefined && existing){const rows=await db.prepare("SELECT department_id FROM app_user_departments WHERE lower(user_email)=lower(?)").bind(email).all();requested=(rows.results||[]).map(row=>row.department_id);}
      if(!Array.isArray(requested)||!requested.length||requested.length>100)throw httpError("Wijs minimaal één bestaande afdeling toe.",400,"DEPARTMENT_SCOPE_REQUIRED");
      departmentIds=[...new Set(requested.map(value=>cleanString(value,{max:160,field:"Afdeling",allowEmpty:false})))];
      const current=await readActiveState(db,{recover:false}), known=departmentIndex(current.state||{}).ids;
      if(departmentIds.some(id=>!known.has(id)))throw httpError("Een toegewezen afdeling bestaat niet of is niet actief.",400,"DEPARTMENT_SCOPE_INVALID");
    }
    if (existing && String(existing.role) === "admin" && Number(existing.active) === 1 && (role !== "admin" || active !== 1)) {
      const count = await db.prepare("SELECT COUNT(*) AS count FROM app_users WHERE role='admin' AND active=1").first();
      if (Number(count?.count || 0) <= 1) throw httpError("De laatste actieve admin kan niet worden gedeactiveerd of gedegradeerd.", 409, "LAST_ADMIN_REQUIRED");
    }

    try {
      const statements=[];
      if (existing) {
        statements.push(db.prepare(
          `UPDATE app_users
              SET display_name = ?, role = ?, active = ?
            WHERE lower(email) = lower(?)`
        ).bind(displayName, role, active, email));
      } else {
        statements.push(db.prepare(
          `INSERT INTO app_users (email, display_name, role, active)
           VALUES (?, ?, ?, ?)`
        ).bind(email, displayName, role, active));
      }
      statements.push(db.prepare("DELETE FROM app_user_departments WHERE lower(user_email)=lower(?)").bind(email));
      departmentIds.forEach(dept=>statements.push(db.prepare("INSERT INTO app_user_departments (user_email,department_id) VALUES (?,?)").bind(existing?.email || email,dept)));
      await db.batch(statements);
    } catch (error) {
      if (/(?:CWS_LAST_ADMIN_REQUIRED|last_active_admin)/i.test(String(error?.message || error))) {
        throw httpError("De laatste actieve admin kan niet worden gedeactiveerd of gedegradeerd.", 409, "LAST_ADMIN_REQUIRED");
      }
      throw error;
    }
    await writeAudit(db, identity.email, existing ? "user_updated" : "user_created", { targetEmail:email, role, departmentIds, active:Boolean(active) }, "app_user", email);
    return json({ ok:true, user:{ email, displayName, role, departmentIds, active:Boolean(active) } });
  } catch (error) {
    return errorResponse(error);
  }
}

export function onRequestOptions(context) {
  return optionsResponse("GET,PUT,OPTIONS", context.request);
}

export function onRequest() {
  return json({ ok:false, error:"Method not allowed." }, 405, { Allow:"GET,PUT,OPTIONS" });
}
