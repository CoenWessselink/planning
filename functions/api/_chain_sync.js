// Plan projections for an already authorised chain agreement. The endpoint
// owns identities, entitlements, the accepted selection and the link ledger.
// No recipient identifiers or resource records come from a posted task.
import '../../js/core/gantt-r02-engine.js';
import '../../js/core/gantt-hierarchy.js';
import '../../js/core/gantt-edit-r17.js';
import { availableProject } from './_project_members.js';
import { refreshChangedProjects } from './_project_scope.js';
import { ganttWorkdays } from './_gantt_sources.js';
import { assertDayPlanningChanges, daySafeId, httpError, reconciledDaySource } from './_validation.js';
import { isVersionConflictError, prepareStateCAS } from './_state_storage.js';
import { scopedDatabase } from './_tenancy.js';

const engine = globalThis.CWS_GanttR02;
const hierarchy = globalThis.CWS_GanttHierarchy;
const list = value => Array.isArray(value) ? value : [];
const text = (value, max = 240) => String(value ?? '').trim().slice(0, max);
const summary = row => ['summary', 'phase'].includes(row?.type);
const title = row => text(row.name || row.title || row.id);
const day = value => !!value && engine.isoDate(value) === value;
const range = sc => day(sc?.start) && day(sc?.end) && sc.start <= sc.end;
const same = (a, b) => a?.start === b?.start && a?.end === b?.end;
const localConflict = () => { throw httpError('De gekoppelde taak is lokaal aangepast of verwijderd. Controleer de eigen planning.', 409, 'CHAIN_LOCAL_CONFLICT'); };
const invalid = () => { throw httpError('Controleer de gekozen taken en datums.', 400, 'CHAIN_TASK_INVALID'); };
const scheduleConflict = () => { throw httpError('Controleer de kalender, vergrendelde taken, afhankelijkheden en bestaande boekingen.', 409, 'CHAIN_SCHEDULE_CONFLICT'); };
const versionConflict = () => { throw httpError('De planning is intussen gewijzigd. Herlaad de nieuwste versie.', 409, 'STATE_VERSION_CONFLICT'); };

function activeProject(state, projectId) {
  const project = daySafeId(projectId) && availableProject(state.projects?.byId, projectId);
  if (!project) throw httpError('Dit project is niet meer beschikbaar.', 404, 'CHAIN_PROJECT_NOT_FOUND');
  return project;
}

// Normal reads never include predecessor references. On import restrict those
// references to BOTH ends of the accepted selection, then replace local IDs.
export function listChainTasks(state, projectId, taskIds) {
  activeProject(state, projectId);
  const model = state.ganttV2?.byProject?.[projectId];
  if (!model || model._previewOnly) return [];
  const selected = taskIds == null ? null : new Set(taskIds.map(String));
  const result = [], seen = new Set(), rows = new Map();
  for (const row of list(model.rows)) {
    const id = String(row?.id ?? '');
    if (!daySafeId(id) || seen.has(id)) scheduleConflict();
    seen.add(id);
    const sc = model.sched?.[id];
    if (selected && !selected.has(id) || summary(row) || row.unscheduled || row.deleted ||
        row.deletedAt || row.isDeleted || !range(sc)) continue;
    rows.set(id, row);
    result.push({ id, title: title(row), start: sc.start, end: sc.end, ...(row.milestone ? { milestone: true } : {}) });
  }
  if (selected) for (const task of result) {
    const refs = engine.parse(rows.get(task.id).predecessor).filter(ref => rows.has(ref.id));
    if (refs.length) task.predecessor = engine.encode(refs);
  }
  return result;
}

function checkTasks(tasks) {
  if (!Array.isArray(tasks) || !tasks.length) invalid();
  const ids = new Set();
  for (const task of tasks) {
    if (!daySafeId(task?.id) || ids.has(task.id) || !range(task) ||
        (Date.parse(task.end) - Date.parse(task.start)) / 86400000 >= 3660) invalid();
    ids.add(task.id);
  }
}

// Match the Gantt editor: a move carries daily corrections along. A resize
// cannot silently discard a positive correction. A reservation already
// explicitly placed by a planner keeps its actual execution date.
function moveOverrides(state, row, was, next) {
  const entries = Object.entries(row.dailyHoursOverrides || {});
  if (!entries.length) return;
  const moving = was.start !== next.start && was.end !== next.end &&
    ganttWorkdays(state, was.start, was.end).length === next.workdays;
  const delta = moving ? (Date.parse(next.start) - Date.parse(was.start)) / 86400000 : 0;
  row.dailyHoursOverrides = {};
  for (const [date, hours] of entries) {
    if (!day(date)) scheduleConflict();
    const moved = engine.add(date, delta);
    if (moved >= next.start && moved <= next.end) row.dailyHoursOverrides[moved] = hours;
    else if (hours > 0) scheduleConflict();
  }
}

function updateDates(state, model, tasks) {
  const edited = [], impacts = [], changed = new Set();
  const working = d => !globalThis.CWS_CapacityModel.globalNonWorking(state, d);
  const index = hierarchy.tree(model);
  if (index.errors.length) scheduleConflict();
  function move({ id, start, end }, direct) {
    const row = index.byId.get(id)?.row, was = model.sched[id];
    if (!row || summary(row) || row.deleted || row.deletedAt || row.isDeleted || row.unscheduled) localConflict();
    if (same(was, {start, end})) return;
    if (row.locked || row.datesLocked || Number(row.progress) > 0 ||
        ['In uitvoering', 'Gereed', 'Geblokkeerd', 'N.v.t.'].includes(row.status)) scheduleConflict();
    if (!working(start) || !working(end) || (row.milestone && start !== end)) scheduleConflict();
    const days = ganttWorkdays(state, start, end);
    if (!days.length || list(model.meta?.constructionClosures).some(block =>
      block && days.some(d => d >= block.start && d <= block.end))) scheduleConflict();
    const next = { ...was, start, end, workdays: row.milestone ? 0 : days.length, explicitRange: true };
    if (was) moveOverrides(state, row, was, next);
    model.sched[id] = next;
    row.duration = next.workdays;
    if (Object.hasOwn(row, 'days')) row.days = next.workdays;
    if (Object.hasOwn(row, 'start')) row.start = start;
    if (Object.hasOwn(row, 'end')) row.end = end;
    changed.add(id);
    if (direct) edited.push(id);
    else impacts.push({ id, title: title(row), oldStart: was.start, oldEnd: was.end, start, end });
  }
  for (const task of tasks) move(task, true);
  if (edited.length && model.rows.some(row => row.predecessor)) {
    // The engine uses contiguous, levelled rows for summary dependencies.
    // Use a transient DFS order without rewriting existing hierarchy fields.
    const rows = [...index.byId.values()].map(({row, depth}) => {
      if (engine.parse(row.predecessor).some(ref => !Number.isSafeInteger(ref.lag) || Math.abs(ref.lag) > 3660) ||
          Number(model.sched[row.id]?.workdays || row.duration || row.days) > 3660) scheduleConflict();
      return { ...row, level: depth, type: summary(row) ? 'summary' : row.type };
    });
    let plan;
    try { plan = engine.rescheduleSuccessors({ rows, sched: model.sched }, edited, working); }
    catch { scheduleConflict(); }
    if (!plan.ok || plan.warnings.length) scheduleConflict();
    const fixed = new Set(tasks.map(task => task.id));
    const linked = new Set(list(model.meta?.chainLinks).map(link => link.targetId));
    for (const [id, sc] of plan.moved) {
      // A second expressly accepted range may not be shifted implicitly.
      if (fixed.has(id)) scheduleConflict();
      // Another link, or a previous agreement still awaiting reapproval,
      // must not be overwritten as a side effect of this approval.
      if (linked.has(id)) localConflict();
      move({ id, ...sc }, false);
    }
  }
  return { changed, impacts };
}

// Build a detached projection. A rejected operation must not leave the caller
// with a partly modified plan that might be saved along with another change.
function install(state, projectId, model, tasks, newProject = null) {
  const { changed, impacts } = updateDates(state, model, tasks);
  const next = { ...state, gantt: { ...state.gantt }, ganttV2: { ...state.ganttV2,
    byProject: { ...state.ganttV2?.byProject, [projectId]: hierarchy.summarize(model,
      d => !globalThis.CWS_CapacityModel.globalNonWorking(state, d)) } } };
  // Use exactly the R17 task, date and inherited phase locks on both ends.
  const before = state.ganttV2?.byProject?.[projectId];
  if (before && globalThis.CWSEdit17.validate(before, next.ganttV2.byProject[projectId], {t: nl => nl})) scheduleConflict();
  if (newProject) {
    next.projects = { ...state.projects, byId: { ...state.projects?.byId, [projectId]: newProject },
      order: [...list(state.projects?.order), projectId] };
  }
  try {
    refreshChangedProjects(next, new Set([projectId]));
    if (state.planningAssignments?.length) {
      const sources = new Map();
      next.planningAssignments = state.planningAssignments.map(item => {
        if (String(item.sourceProjectId || item.projectId) !== projectId ||
            !changed.has(String(item.sourceTaskId || item.ganttTaskId))) return item;
        return reconciledDaySource(state, next, item, sources) || item;
      });
      assertDayPlanningChanges(state, next);
    }
  } catch { scheduleConflict(); }
  Object.assign(state, next);
  return { projectId, impacts };
}

export function applyChainDates(state, projectId, tasks) {
  checkTasks(tasks);
  const project = activeProject(state, projectId);
  const model = state.ganttV2?.byProject?.[projectId];
  if (!model || model._previewOnly || !model.sched || project.status === 'Gereed') scheduleConflict();
  for (const task of tasks) if (!range(model.sched[task.id])) localConflict();
  return install(state, projectId, structuredClone(model), tasks);
}

// Only the recipient's own project carries the local ID mapping. The server
// ledger still determines which tenant/project a link is allowed to update.
// Private department budgets, resources, descriptions, hours and revisions
// cannot be copied from an invitation into the recipient state.
export function importChainTasks(state, { linkId, projectId, projectName, tasks, create = false, importedIds = [] }) {
  checkTasks(tasks);
  if (!daySafeId(linkId)) invalid();
  const previous = Object.entries(state.ganttV2?.byProject || {}).filter(([,m]) =>
    list(m?.meta?.chainLinks).some(link => link.linkId === linkId));
  if (previous.length > 1 || previous.length && projectId && previous[0][0] !== projectId) localConflict();
  if (previous.length) { projectId = previous[0][0]; create = false; }
  let newProject;
  if (create) {
    projectId = 'KET-' + crypto.randomUUID();
    newProject = { id: projectId, name: text(projectName) || 'Ketenplanning', nr: '', status: 'Ingepland' };
  } else if (activeProject(state, projectId).status === 'Gereed') localConflict();
  const model = structuredClone(state.ganttV2?.byProject?.[projectId] || { rows: [], sched: {}, revisions: [] });
  if (model._previewOnly || !Array.isArray(model.rows)) localConflict();
  model.sched ||= {};
  model.meta ||= {};
  model.meta.chainLinks ||= [];
  const links = model.meta.chainLinks;
  if (!Array.isArray(links)) localConflict();
  const entries = links.filter(link => link.linkId === linkId);
  const mapping = new Map(entries.map(link => [link.sourceId, link]));
  // The ledger outlives Gantt replacement and revision restore. Losing the
  // mapping locally must never re-create an already imported task.
  if (mapping.size !== entries.length || new Set(entries.map(link => link.targetId)).size !== entries.length ||
      importedIds.some(id => !mapping.has(String(id)))) localConflict();
  const rows = new Map(model.rows.map(row => [String(row.id), row]));
  let added = 0, updated = 0;
  for (const task of tasks) {
    const link = mapping.get(task.id);
    if (!link) {
      const targetId = 'KET-' + crypto.randomUUID();
      const entry = { linkId, sourceId: task.id, targetId };
      mapping.set(task.id, entry);
      links.push(entry);
      const row = { id: targetId, type: 'task', level: 0, parent: '', name: text(task.title) || 'Taak',
        milestone: !!task.milestone, status: 'Niet gestart', progress: 0, department: '(Geen)',
        hoursMode: 'manual', manualHours: null, hours: null, predecessor: '' };
      model.rows.push(row);
      rows.set(targetId, row);
      added++;
      continue;
    }
    const row = rows.get(link.targetId), sc = model.sched[link.targetId];
    if (!row || !range(sc) || !same(sc, link) && !same(sc, task)) localConflict();
    if (!same(sc, task)) updated++;
    if (row.name === link.title && text(task.title)) row.name = text(task.title);
  }
  const localTasks = tasks.map(task => {
    const link = mapping.get(task.id), row = rows.get(link.targetId);
    if (task.predecessor !== undefined || !link.start) {
      const refs = engine.parse(task.predecessor).filter(ref => mapping.has(ref.id))
        .map(ref => ({ ...ref, id: mapping.get(ref.id).targetId }));
      if (row.predecessor === (link.predecessor || '')) row.predecessor = engine.encode(refs);
      link.predecessor = engine.encode(refs);
    }
    link.title = text(task.title) || link.title || row.name;
    link.start = task.start;
    link.end = task.end;
    return { id: link.targetId, start: task.start, end: task.end };
  });
  const result = install(state, projectId, model, localTasks, newProject);
  return { ...result, added, updated };
}

// Workflow preconditions and writes run first, against the original versions.
// Strict parent-version triggers abort the entire batch if either company was
// edited after preparation, including previously staged agreement statements.
export async function saveChainStates(db, { writes = [], statements = [] }) {
  const versions = new Map(), batch = [...statements];
  for (const { tenantId, state, email, baseVersion } of writes) {
    if (!daySafeId(tenantId) || versions.has(tenantId) || !Number.isSafeInteger(baseVersion) || baseVersion < 1) versionConflict();
    const prepared = await prepareStateCAS(scopedDatabase(db, tenantId), { state, email, baseVersion });
    if (prepared.conflict) versionConflict();
    versions.set(tenantId, prepared.version);
    batch.push(...prepared.statements);
  }
  try { if (batch.length) await db.batch(batch); }
  catch (error) {
    if (isVersionConflictError(error)) versionConflict();
    throw error;
  }
  return { versions: Object.fromEntries(versions) };
}
