import { requireCompanyContext } from '../_tenancy.js';
import { requireModule } from '../_module_scope.js';
import { assertSameOrigin, canWriteState, errorResponse, httpError, json, optionsResponse, prepareAudit } from '../_shared.js';
import { assertDayPlanningChanges, readJsonBody } from '../_validation.js';
import { materialStateAuthority } from '../_material_authority.js';
import { readActiveState, writeStateCAS } from '../_state_storage.js';

const model = globalThis.CWS_DayPlanningModel;
const stale = () => httpError('De planning is gewijzigd. Maak een nieuw scenariovoorbeeld.', 409, 'STATE_VERSION_CONFLICT');

function moveCommand(body) {
  const { assignmentIds, days = 0, minutes = 0 } = body;
  if (Array.isArray(assignmentIds) && assignmentIds.length > 100) {
    throw httpError('Selecteer maximaal 100 werkpakketten voor één simulatie.', 400,
      'MOVE_SELECTION_LIMIT', { maximum: 100, selected: assignmentIds.length });
  }
  if (!Array.isArray(assignmentIds) || !assignmentIds.length ||
      assignmentIds.some(id => typeof id !== 'string' || !id.trim() || id.length > 500) ||
      new Set(assignmentIds).size !== assignmentIds.length ||
      !Number.isSafeInteger(days) || !Number.isSafeInteger(minutes) || (!days && !minutes)) {
    throw httpError('Kies werkpakketten en een geldige verplaatsing in dagen of minuten.', 400, 'MOVE_INVALID');
  }
  return { assignmentIds: [...assignmentIds].sort(), days, minutes };
}

function slot(row) {
  return { id: row.id, date: row.date, startTime: row.startTime, endTime: row.endTime };
}

async function simulate(db, baseVersion, command) {
  const current = await readActiveState(db, { recover: false });
  if (current.version !== baseVersion) throw stale();
  const before = current.state;
  if (!before) throw httpError('De bedrijfsplanning ontbreekt.', 404, 'STATE_NOT_FOUND');
  const existing = new Map(model.list(before).map(item => [item.id, item]));
  const selected = command.assignmentIds.map(id => {
    const row = existing.get(id);
    if (!row) throw httpError('Werkpakket niet gevonden in de actuele planning.', 404, 'ASSIGNMENT_NOT_FOUND');
    return row;
  });
  const shifted = selected.map(row => model.shift(row, command));
  const next = { ...before, planningAssignments: [...(before.planningAssignments || [])] };
  const proposal = model.applyToDraft(next, shifted, { replacingIds: command.assignmentIds });
  if (!proposal.ok) throw httpError(proposal.errors[0].message, 409, 'DAY_PLANNING_CONFLICT', { errors: proposal.errors });
  for (let i = 0; i < selected.length; i++) {
    const newId = proposal.items[i].id;
    if (newId !== selected[i].id && (before.planningAssignments || []).some(row => row.id === newId)) {
      throw httpError('Er bestaat al een ander werkpakket met deze identiteit.', 409, 'ASSIGNMENT_ID_CONFLICT');
    }
  }
  assertDayPlanningChanges(before, next);
  const materialAuthority = await materialStateAuthority(db, before, next);
  return {
    next, materialAuthority, warnings: proposal.warnings,
    changes: selected.map((row, i) => ({ before: slot(row), after: slot(proposal.items[i]) }))
  };
}

function authorityStatements(ctx) {
  // A grant, company plan or subscription may change while a large state is validated.
  const key = crypto.randomUUID();
  return [
    ctx.db.prepare(`INSERT INTO cws_project_authority_checks(id,allowed)
      SELECT ?, EXISTS(SELECT 1 FROM cws_memberships m JOIN cws_companies c ON c.id=m.company_id
        WHERE m.company_id=? AND m.email=? COLLATE NOCASE AND m.active=1 AND m.access_scope='company'
        AND m.role IN ('admin','planner') AND c.status='active' AND c.module_ids_json=?
        AND (c.billing_access_until IS NULL OR julianday(c.billing_access_until)>julianday('now'))
        AND (c.trial_enabled=0 OR c.billing_access_until IS NOT NULL OR
          (julianday(c.trial_starts_at)<=julianday('now') AND julianday(c.trial_ends_at)>julianday('now'))))`)
      .bind(key, ctx.tenantId, ctx.identity.email, ctx.company.module_ids_json),
    ctx.db.prepare('DELETE FROM cws_project_authority_checks WHERE id=?').bind(key)
  ];
}

async function preview(ctx, input) {
  const baseVersion = input.baseVersion;
  if (!Number.isSafeInteger(baseVersion) || baseVersion < 0) throw httpError('De basisversie ontbreekt of is ongeldig.', 428, 'BASE_VERSION_REQUIRED');
  const command = moveCommand(input);
  const { changes, warnings } = await simulate(ctx.db, baseVersion, command);
  const args = [ctx.tenantId, ctx.identity.email, baseVersion, JSON.stringify(command)];
  const scenario = await ctx.db.prepare(`INSERT INTO cws_planning_move_scenarios(id,company_id,owner_email,base_version,change_json)
    VALUES(?,?,?,?,?) ON CONFLICT(company_id,owner_email,base_version,change_json)
    DO UPDATE SET change_json=excluded.change_json RETURNING id`).bind(crypto.randomUUID(), ...args).first();
  // A different base version always requires a fresh preview. Keep confirmation receipts.
  await ctx.db.prepare('DELETE FROM cws_planning_move_scenarios WHERE company_id=? AND owner_email=? AND base_version<? AND confirmed_version IS NULL')
    .bind(ctx.tenantId, ctx.identity.email, baseVersion).run();
  return json({ ok: true, id: scenario.id, baseVersion, changes, warnings });
}

async function confirm(ctx, input) {
  if (input.confirmed !== true || typeof input.id !== 'string' || !input.id) {
    throw httpError('Bevestig het gekozen scenario uitdrukkelijk.', 400, 'CONFIRMATION_REQUIRED');
  }
  const lookup = ctx.db.prepare('SELECT * FROM cws_planning_move_scenarios WHERE company_id=? AND owner_email=? AND id=?')
    .bind(ctx.tenantId, ctx.identity.email, input.id);
  const scenario = await lookup.first();
  if (!scenario) throw httpError('Scenario niet gevonden.', 404, 'SCENARIO_NOT_FOUND');
  const receipt = version => json({ ok: true, id: scenario.id, confirmed: true, version });
  if (scenario.confirmed_version != null) return receipt(scenario.confirmed_version);
  try {
    const command = JSON.parse(scenario.change_json);
    const { next, materialAuthority } = await simulate(ctx.db, scenario.base_version, command);
    const result = await writeStateCAS(ctx.db, {
      state: next, baseVersion: scenario.base_version, email: ctx.identity.email,
      atomicStatements: ({ version }) => [
        ...authorityStatements(ctx), ...materialAuthority(),
        ctx.db.prepare('UPDATE cws_planning_move_scenarios SET confirmed_version=? WHERE id=?').bind(version, scenario.id),
        prepareAudit(ctx.db, ctx.identity.email, 'planning_scenario_confirmed', { baseVersion: scenario.base_version, version, assignmentCount: command.assignmentIds.length, days: command.days, minutes: command.minutes }, 'scenario', scenario.id)
      ]
    });
    if (result.conflict) throw stale();
    return receipt(result.version);
  } catch (error) {
    if (error.code === 'STATE_VERSION_CONFLICT') {
      const completed = await lookup.first();
      if (completed?.confirmed_version != null) return receipt(completed.confirmed_version);
    }
    throw error;
  }
}

export async function onRequestPost(context) {
  try {
    assertSameOrigin(context.request, context.env);
    const ctx = await requireCompanyContext(context, { requireExpectedCompany: true });
    if (!canWriteState(ctx.user)) throw httpError('Scenarioplanning vereist een planner of beheerder.', 403, 'WRITE_FORBIDDEN');
    requireModule(ctx.user, 'afdelingsplanning', 'planbord', 'capaciteit', 'werkvoorraad');
    const input = await readJsonBody(context.request, 64_000);
    if (input?.action === 'preview') return await preview(ctx, input);
    if (input?.action === 'confirm') return await confirm(ctx, input);
    throw httpError('Kies een scenariovoorbeeld of bevestig het scenario.', 400, 'ACTION_INVALID');
  } catch (error) {
    if (String(error.message).includes('CWS_PROJECT_AUTHORITY_CHANGED')) return errorResponse(httpError('De planningsrechten zijn gewijzigd.', 403, 'PLANNING_AUTHORITY_CHANGED'));
    if (String(error.message).includes('CHECK constraint failed: allowed=1')) return errorResponse(httpError('De Materiaalkoppeling is gewijzigd.', 409, 'MATERIAL_LINK_AUTHORITY_CHANGED'));
    return errorResponse(error);
  }
}
export function onRequestOptions(context) { return optionsResponse('POST,OPTIONS', context.request); }
export function onRequest() { return json({ ok: false }, 405, { Allow: 'POST,OPTIONS' }); }
