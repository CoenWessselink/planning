import { requireCompanyContext } from './_tenancy.js';
import { requireAssignmentAccess, ASSIGNMENT_PACKAGE_SQL } from './_module_scope.js';
import { departmentIndex } from './_department_scope.js';
import { STATE_KEY, assertSameOrigin, errorResponse, httpError, json, optionsResponse } from './_shared.js';
import { readJsonBody } from './_validation.js';
import { readActiveState, sha256Hex } from './_state_storage.js';

const conflict = () => httpError('De planning of de aanvraag is gewijzigd. Vernieuw de gegevens.',409,'STAFF_CONFLICT');
const forbidden = () => httpError('Geen bevoegdheid voor deze personeelsaanvraag.',403,'STAFF_FORBIDDEN');
const outcomes = {submit:'submitted',approve:'approved',reject:'rejected',withdraw:'withdrawn'};
const applicable = row => row.staffPlan?.staffSource && !['gereed','geannuleerd'].includes(row.status);
const inScope = (row, event) => row.departmentId === event.department_id && row.projectId === event.project_id;
const identity = item => String(item.id);

function digest(item) {
  // A move, a different crew or a change to the requested work invalidates the decision.
  // Time registration and unrelated plan updates do not consume the approval.
  const plan = Object.entries(item.staffPlan || {}).sort(([a],[b]) => a < b ? -1 : a > b ? 1 : 0);
  return sha256Hex(JSON.stringify([item.id,item.projectId,item.ganttTaskId,item.departmentId,item.title,
    item.date,item.startTime,item.endTime,item.hours,item.requiredPeople,item.requiredSkills,item.employeeIds,plan]));
}

async function current(ctx, input) {
  const snapshot = await readActiveState(ctx.db,{recover:false});
  if (!snapshot.state || input.baseVersion !== snapshot.version) throw httpError('De planning is gewijzigd.',409,'STAFF_VERSION');
  const index = departmentIndex(snapshot.state);
  const scope = new Set(ctx.user.departmentIds || []);
  const rows = new Map();
  for (const raw of snapshot.state.planningAssignments || []) {
    if (!raw?.id || !applicable(raw)) continue;
    const item = globalThis.CWS_DayPlanningModel.normalize(raw);
    if (ctx.user.role === 'afdelingsplanner' && !scope.has(index.canonical(item.departmentId))) continue;
    rows.set(identity(item),item);
  }
  return rows;
}

function allowed(ctx, item, last, status) {
  if (item.locked) return [];
  if (status === 'submitted') {
    if (last.actor === ctx.identity.email) return ['withdraw'];
    return ctx.user.role === 'admin' ? ['approve','reject'] : [];
  }
  if (status === 'approved') return ctx.user.role === 'admin' ? ['withdraw'] : [];
  return ['submit'];
}

async function describe(ctx,item,last) {
  const hash = await digest(item);
  const status = !last || !inScope(item,last) ? 'draft' : last.request_digest === hash ? last.outcome : 'changed';
  return {assignmentId:item.id,status,revision:last?.revision || 0,actions:allowed(ctx,item,last,status)};
}

async function list(ctx,rows) {
  const {results} = await ctx.db.prepare(`SELECT s.* FROM cws_staff_requests s
      JOIN (SELECT assignment_id,MAX(revision) AS revision FROM cws_staff_requests
        WHERE company_id=? GROUP BY assignment_id) v
      ON v.assignment_id=s.assignment_id AND v.revision=s.revision WHERE s.company_id=?`)
    .bind(ctx.tenantId,ctx.tenantId).all();
  const events = new Map(results.map(event=>[event.assignment_id,event]));
  const requests = [];
  for (const [id,row] of rows) {
    const event=events.get(id);
    requests.push(event ? await describe(ctx,row,event) : {assignmentId:id,status:'draft'});
  }
  return json({ok:true,requests});
}

async function history(ctx,item) {
  const {results} = await ctx.db.prepare(`SELECT * FROM cws_staff_requests
    WHERE company_id=? AND assignment_id=? ORDER BY revision DESC LIMIT 25`)
    .bind(ctx.tenantId,item.id).all();
  const detail = await describe(ctx,item,results[0]);
  detail.history = results.filter(event=>inScope(item,event)).map(event=>({
    revision:event.revision,status:event.outcome,actor:event.actor,note:event.reason,at:event.created_at
  }));
  return detail;
}

async function record(ctx,input,item,previous) {
  if (input.revision !== previous.revision) throw conflict();
  if (!previous.actions.includes(input.action)) throw forbidden();
  const note = typeof input.note === 'string' ? input.note.trim() : '';
  if (note.length > 500 || (!note && input.action === 'reject')) {
    throw httpError('Vul bij afwijzen de reden in. Gebruik maximaal 500 tekens.',400,'STAFF_REASON');
  }
  // One conditional insert is both the decision and the permanent history entry.
  // Recheck the plan, actor, scope, subscription and latest revision *during* the write.
  const result = await ctx.db.prepare(`INSERT INTO cws_staff_requests
    (company_id,assignment_id,revision,project_id,department_id,request_digest,
      planning_version,outcome,actor,reason)
    SELECT ?,?,?,?,?,?,?,?,?,?
    WHERE EXISTS (SELECT 1 FROM app_state WHERE tenant_id=? AND state_key=? AND version=?)
      AND EXISTS (SELECT 1 FROM cws_memberships m JOIN cws_companies c ON c.id=m.company_id
        WHERE m.company_id=? AND m.email=? COLLATE NOCASE AND m.active=1 AND m.role=?
        AND m.access_scope='company' AND m.department_ids_json IS ? AND c.module_ids_json IS ?
        AND ${ASSIGNMENT_PACKAGE_SQL} AND c.status='active'
        AND (c.billing_access_until IS NULL OR julianday(c.billing_access_until)>julianday('now'))
        AND (c.trial_enabled=0 OR c.billing_access_until IS NOT NULL OR
          (julianday(c.trial_starts_at)<=julianday('now') AND julianday(c.trial_ends_at)>julianday('now'))))
      AND COALESCE((SELECT MAX(revision) FROM cws_staff_requests
        WHERE company_id=? AND assignment_id=?),0)=?`)
    .bind(ctx.tenantId,item.id,previous.revision+1,item.projectId,item.departmentId,await digest(item),
      input.baseVersion,outcomes[input.action],ctx.identity.email,note,
      ctx.tenantId,STATE_KEY,input.baseVersion,ctx.tenantId,ctx.identity.email,ctx.user.role,
      ctx.company.department_ids_json,ctx.company.module_ids_json,ctx.tenantId,item.id,previous.revision).run();
  if (result.meta?.changes !== 1) throw conflict();
}

export async function onRequestPost(context) {
  try {
    assertSameOrigin(context.request,context.env);
    const ctx = await requireCompanyContext(context,{requireExpectedCompany:true});
    if (ctx.user.accessScope!=='company' || !['admin','planner','afdelingsplanner'].includes(ctx.user.role)) throw forbidden();
    requireAssignmentAccess(ctx.user);
    const input = await readJsonBody(context.request,8000);
    if (!Number.isSafeInteger(input?.baseVersion)) throw conflict();
    if (!['list','read'].includes(input.action) && !Object.hasOwn(outcomes,input.action)) {
      throw httpError('Onbekende aanvraagactie.',400,'STAFF_INVALID');
    }
    const rows = await current(ctx,input);
    if (input.action==='list') return await list(ctx,rows);
    if (typeof input.assignmentId!=='string' || input.assignmentId.length>500 || !rows.has(input.assignmentId)) {
      throw httpError('Personeelsaanvraag niet gevonden.',404,'STAFF_UNKNOWN');
    }
    const item = rows.get(input.assignmentId), before = await history(ctx,item);
    if (input.action==='read') return json({ok:true,...before});
    await record(ctx,input,item,before);
    return json({ok:true,...await history(ctx,item)});
  } catch (error) { return errorResponse(error); }
}
export function onRequestOptions(context) { return optionsResponse('POST,OPTIONS',context.request); }
export function onRequest() { return json({ok:false},405,{Allow:'POST,OPTIONS'}); }
