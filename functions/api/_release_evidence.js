import { requireAssignmentAccess, ASSIGNMENT_PACKAGE_SQL } from './_module_scope.js';
import { canWriteState, httpError, prepareAudit } from './_shared.js';
import { assertDayPlanningShape } from './_validation.js';
import { materialRemote } from './material-planning.js';

const model = globalThis.CWS_DayPlanningModel;
const conflict = (message, code) => { throw httpError(message, 409, code); };
const unavailable = () => { throw httpError('De inspectiekoppeling is niet beschikbaar. Controleer de instellingen en probeer opnieuw.', 503, 'INSPECTION_UNAVAILABLE'); };
const uuid = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/;
const asList = rows => Array.isArray(rows) ? rows : [];
const active = item => item && !item.deleted && !item.deletedAt && !item.isDeleted && item.active !== false;
const executing = row => row.releaseStatus === 'released' || ['bezig', 'gereed'].includes(row.status);
const fresh = stamp => {
  const age = Date.now() - Date.parse(stamp);
  if (typeof stamp !== 'string' || !/(Z|[+-]\d\d:\d\d)$/.test(stamp) || !(age >= -5000 && age <= 60000))
    conflict('De broncontrole is verlopen of ongeldig. Controleer de bron opnieuw.', 'EVIDENCE_EXPIRED');
};

export function requireReleaseAccess(ctx) {
  if (!canWriteState(ctx.user) || ctx.user.supportReadOnly || ctx.user.accessScope !== 'company')
    throw httpError('Alleen een bedrijfsplanner of beheerder mag de bron controleren.', 403, 'EVIDENCE_FORBIDDEN');
  requireAssignmentAccess(ctx.user);
}

function inspectionLink(env, ctx, projectId) {
  let pairs;
  try { pairs = JSON.parse(env.CWS_PLANNING_INSPECTION_PROJECTS || '[]'); } catch { unavailable(); }
  if (!Array.isArray(pairs) || pairs.some(p => !p || typeof p.planningCompanyId !== 'string' ||
      typeof p.planningProjectId !== 'string' || !uuid.test(p.weldCompanyId) || !uuid.test(p.weldProjectId))) unavailable();
  const matches = pairs.filter(p => p.planningCompanyId === ctx.tenantId && p.planningProjectId === projectId);
  if (matches.length > 1) unavailable();
  return matches[0];
}

async function inspection(env, ctx, row, requirement) {
  const url = model.weldInspectionUrl(requirement.url);
  if (!url || url !== requirement.url) conflict('Vul de link naar de lasinspectie in.', 'INSPECTION_URL_INVALID');
  const pair = inspectionLink(env, ctx, row.projectId);
  if (!pair && !requirement.weldRevision) return { status: 'manual' };
  if (!pair) unavailable();
  const [, , weldProjectId, , weldId] = new URL(url).pathname.toLowerCase().split('/');
  if (weldProjectId !== pair.weldProjectId) conflict('De las hoort niet bij dit gekoppelde project.', 'INSPECTION_PROJECT_MISMATCH');
  const wanted = { planningCompanyId: ctx.tenantId, planningProjectId: row.projectId, weldCompanyId: pair.weldCompanyId, weldProjectId, weldId };
  const token = env.CWS_PLANNING_INSPECTION_TOKEN;
  if (typeof token !== 'string' || !/^[!-~]{32,512}$/.test(token) ||
      [env.CWS_PLATFORM_WELD_TOKEN, env.CWS_PLATFORM_WELD_ACCESS_TOKEN, env.CWS_PLANNING_LINK_SECRET].includes(token)) unavailable();
  let snapshot;
  try {
    const origin = new URL(env.CWS_PLATFORM_WELD_ORIGIN);
    if (origin.protocol !== 'https:' || origin.username || origin.password || origin.search ||
        origin.hash || origin.pathname !== '/') unavailable();
    const response = await fetch(origin.origin + '/api/v1/planning/inspection-readiness', {
      method: 'POST', redirect: 'manual', signal: AbortSignal.timeout(4500),
      headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ ...wanted, actorEmail: ctx.identity.email })
    });
    if (response.status !== 200 || !response.headers.get('content-type')?.includes('application/json')) unavailable();
    snapshot = await response.json();
  } catch { unavailable(); }
  if (Object.entries(wanted).some(([key, value]) => snapshot?.[key] !== value) ||
      snapshot.status !== 'verified' || typeof snapshot.revision !== 'string' || !/^[a-f0-9]{64}$/.test(snapshot.revision))
    conflict('WeldInspectPro bevestigt geen geldige, conforme inspectie voor deze las.', 'INSPECTION_BLOCKED');
  fresh(snapshot.assessedAt);
  return { status: 'verified', revision: snapshot.revision, assessedAt: snapshot.assessedAt };
}

// Compare the reservation in Amsterdam civil time, independent of the worker timezone.
// Reject missing or ambiguous clock times at both daylight-saving transitions.
const amsterdam = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Amsterdam',
  year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
function instant(date, time) {
  const minutes = model.timeMinutes(time);
  if (minutes === null || !model.validDate(date)) return NaN;
  const wall = Date.parse(date + 'T00:00:00Z') + minutes * 60000;
  const label = new Date(wall).toISOString().slice(0, 16).replace('T', ' ');
  const matches = [wall - 3600000, wall - 7200000].filter(ms => amsterdam.format(ms) === label);
  return matches.length === 1 ? matches[0] : NaN;
}

// Only known, public reason codes can cross the product boundary. Never relay
// internal notes, child reservations, names or unrecognised values.
const materialReasons = new Map([
  ['ASSET_TRANSPORT', 'Controleer de transportperiode van het middel in CWS Materiaal.'],
  ['ASSET_MAINTENANCE', 'Controleer de onderhoudsperiode van het middel in CWS Materiaal.'],
  ['CONTROL_REQUIRED', 'In CWS Materiaal ontbreekt een verplichte uitvoeringscontrole. Beoordeel de activiteit opnieuw.'],
  ['CONTROL_REJECTED', 'CWS Materiaal heeft een uitvoeringsvoorwaarde afgekeurd. Controleer de activiteit.'],
  ['CONFIRMATION_REQUIRED', 'Bevestig de actuele reservering in CWS Materiaal.'],
  ['CREW_UNASSIGNED', 'Wijs personeel toe aan de activiteit in CWS Materiaal.'],
  ['CREW_UNAVAILABLE', 'Controleer de beschikbaarheid van het toegewezen personeel in CWS Materiaal.'],
  ['MATERIAL_SHORTAGE', 'De voorraad in CWS Materiaal is ontoereikend. Controleer de gereserveerde hoeveelheid.'],
  ['RESERVATION_EXPIRED', 'De reservering in CWS Materiaal is verlopen. Kies een actuele reservering.'],
  ['RESERVATION_NOT_ACTIVE', 'De reservering in CWS Materiaal is niet actief. Controleer de status.']
]);

export function materialAdvisory(reason) {
  if (reason === 'INCOMPLETE') return 'De uitvoeringscontrole in CWS Materiaal is onvolledig. Beoordeel personeel, tekeningen, werkplek en transport.';
  if (reason === 'COVERAGE') return 'Controleer de periode, het aantal en de eenheid van de reservering in CWS Materiaal.';
  if (reason === 'RESOURCE_ONLY') return 'CWS Materiaal bevestigt alleen de reservering. Controleer de uitvoering handmatig.';
  return materialReasons.get(reason) || 'CWS Materiaal heeft de uitvoering niet bevestigd. Controleer de koppeling en de activiteit.';
}

function executionDecision(result) {
  const { resourceStatus, status, executionStatus, blockers } = result;
  const reason = asList(blockers).find(code => materialReasons.has(code));
  const reject = code => {
    throw httpError(materialAdvisory(code), 409, 'RESERVATION_BLOCKED', { source: 'cws-material', reason: code });
  };
  if (reason) reject(reason);
  if (resourceStatus !== 'verified' || status !== 'incomplete' ||
      !Array.isArray(blockers) || blockers.length || executionStatus === 'blocked')
    reject('BLOCKED');
  if (executionStatus === 'ready') return 'ready';
  // A standalone reservation may have unassessed optional controls. Material
  // always flags missing mandatory checks in blockers, including after a change.
  if (result.sourceTaskId === '' && (executionStatus === undefined || executionStatus === 'incomplete'))
    return 'resource-only';
  if (executionStatus === 'incomplete') reject('INCOMPLETE');
  reject('UNVERIFIED');
}

async function reservation(env, ctx, state, row, requirement) {
  const ref = requirement.materialReservation;
  const link = await ctx.db.prepare("SELECT * FROM cws_material_links WHERE company_id=? AND status='active' AND link_id=?")
    .bind(ctx.tenantId, ref.linkId).first();
  const target = await ctx.db.prepare("SELECT * FROM cws_material_resource_links WHERE company_id=? AND status='active' AND planning_resource_id=?")
    .bind(ctx.tenantId, ref.planningResourceId).first();
  if (!link || !target || !model.resources(state).some(r => active(r) && r.id === ref.planningResourceId))
    conflict('Het middel is niet meer gekoppeld. Kies de actuele reservering.', 'RESERVATION_LINK_INVALID');
  const result = await materialRemote({ env }, ctx, link, 'readiness', { id: ref.id, version: ref.version, planningProjectId: row.projectId });
  if (result.canonicalSource !== 'cws-material' || result.linkId !== ref.linkId ||
      result.planningCompanyId !== ctx.tenantId || result.planningProjectId !== row.projectId ||
      result.id !== ref.id || result.version !== ref.version || result.planningResourceId !== ref.planningResourceId ||
      result.materialResourceId !== target.material_resource_id || result.resourceType !== target.material_type ||
      result.sourceTaskId && result.sourceTaskId !== (row.ganttTaskId || row.sourceTaskId))
    conflict('Reservering, project of middel komt niet meer overeen.', 'RESERVATION_MISMATCH');
  fresh(result.assessedAt);
  const executionStatus = executionDecision(result);
  const start = instant(row.date, row.startTime), end = instant(row.date, row.endTime);
  if (!(start < end && Date.parse(result.startDate) <= start && end <= Date.parse(result.endDate)) ||
      !(requirement.quantity > 0 && Number.isFinite(result.quantity) && requirement.quantity <= result.quantity) ||
      !requirement.unit || requirement.unit !== result.unit)
    conflict(materialAdvisory('COVERAGE'), 'RESERVATION_COVERAGE');
  return { status: 'verified', source: 'cws-material', executionStatus,
    version: result.version, assessedAt: result.assessedAt };
}

export async function checkSource(env, ctx, state, row, requirement) {
  requireReleaseAccess(ctx);
  if (!active(state.projects?.byId?.[row.projectId])) conflict('Het project ontbreekt in de bedrijfsplanning.', 'EVIDENCE_PROJECT_INVALID');
  if (requirement.materialReservation) return reservation(env, ctx, state, row, requirement);
  if (requirement.type === 'weld-inspection') return inspection(env, ctx, row, requirement);
  return { status: 'manual' };
}

function linked(env, ctx, row) {
  return asList(row?.requirements).filter(r => r?.critical !== false &&
    (r?.materialReservation || r?.weldRevision || r?.type === 'weld-inspection' && inspectionLink(env, ctx, row.projectId)));
}

// No writes or automatic approval. The caller includes the returned guards and
// audit in the same versioned transaction as the release or schedule change.
export async function verifyReleaseChanges(env, ctx, before, after, { guard = true, warnings } = {}) {
  const previous = new Map(asList(before.planningAssignments).map(row => [row?.id, row]));
  const checked = [], reservations = new Set();
  for (const row of asList(after.planningAssignments)) {
    if (!row || row.status === 'geannuleerd' || !executing(row)) continue;
    const old = previous.get(row.id);
    for (const r of asList(row.requirements)) {
      if (!r?.materialReservation || r.critical === false) continue;
      const key = JSON.stringify([r.materialReservation.linkId, r.materialReservation.id]);
      if (reservations.has(key)) conflict('Deze reservering is al gebruikt voor een vrijgave.', 'RESERVATION_REUSED');
      reservations.add(key);
    }
    if (old && JSON.stringify(old) === JSON.stringify(row)) continue;
    const sources = linked(env, ctx, row);
    if (linked(env, ctx, old).some(was => !sources.some(r => r.id === was.id && r.type === was.type &&
        (!was.materialReservation || r.materialReservation) && (!was.weldRevision || r.weldRevision))))
      conflict('Zet het werkpakket eerst terug naar concept voordat u een bron loskoppelt.', 'EVIDENCE_REMOVED');
    if (!sources.length) continue;
    assertDayPlanningShape(row);
    for (const r of sources) {
      if (row.releaseStatus !== 'released' || r.status !== 'ready')
        conflict('Bevestig de voorwaarde en geef het werkpakket uitdrukkelijk vrij.', 'RELEASE_REQUIRED');
      const result = await checkSource(env, ctx, after, row, r);
      if (result.status !== 'verified' || result.revision && result.revision !== r.weldRevision)
        conflict('Controleer de actuele inspectierevisie en bevestig opnieuw.', 'INSPECTION_REVISION_CHANGED');
      if (result.executionStatus === 'resource-only' && warnings &&
          !warnings.some(w => w.itemId === row.id && w.code === 'MATERIAL_RESOURCE_ONLY'))
        warnings.push({ code: 'MATERIAL_RESOURCE_ONLY', itemId: row.id,
          message: materialAdvisory('RESOURCE_ONLY') });
      checked.push({ assignmentId: row.id, projectId: row.projectId, requirementId: r.id,
        reservationId: r.materialReservation?.id, ...result });
    }
  }
  return version => {
    if (!checked.length) return [];
    for (const decision of checked) fresh(decision.assessedAt);
    return [...(guard ? authorityStatements(ctx) : []),
      prepareAudit(ctx.db, ctx.identity.email, 'planning_release_checked', { version, checked }, 'planning', String(version))];
  };
}

export function authorityStatements(ctx) {
  // A grant, company plan or subscription may change while a large state is validated.
  const key = crypto.randomUUID();
  return [
    ctx.db.prepare(`INSERT INTO cws_project_authority_checks(id,allowed)
      SELECT ?, EXISTS(SELECT 1 FROM cws_memberships m JOIN cws_companies c ON c.id=m.company_id
        WHERE m.company_id=? AND m.email=? COLLATE NOCASE AND m.active=1 AND m.access_scope='company'
        AND m.role IN ('admin','planner') AND ${ASSIGNMENT_PACKAGE_SQL} AND c.status='active' AND c.module_ids_json=?
        AND (c.billing_access_until IS NULL OR julianday(c.billing_access_until)>julianday('now'))
        AND (c.trial_enabled=0 OR c.billing_access_until IS NOT NULL OR
          (julianday(c.trial_starts_at)<=julianday('now') AND julianday(c.trial_ends_at)>julianday('now'))))`)
      .bind(key, ctx.tenantId, ctx.identity.email, ctx.company.module_ids_json),
    ctx.db.prepare('DELETE FROM cws_project_authority_checks WHERE id=?').bind(key)
  ];
}
