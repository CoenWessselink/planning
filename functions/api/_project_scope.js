/* Project guests receive an explicit, server-owned projection. A browser never
   supplies its own grants and a partial document never replaces the full state. */
import { httpError, assertDayPlanningShape, assertDayPlanningChanges, isDayPlanningRecord } from './_validation.js';
import { departmentIndex, authorizeDepartmentState } from './_department_scope.js';
import { availableProject } from './_project_members.js';
import { GANTT_PACKAGE_SQL,reconcileHiddenBookings } from './_module_scope.js';
import '../../js/core/capacity-r02-model.js';
import '../../js/core/gantt-hierarchy.js';
import { calculateProjectSources } from './_gantt_sources.js';

const clone = value => value === undefined ? undefined : structuredClone(value);
const object = value => Boolean(value) && typeof value === 'object' && !Array.isArray(value);
const norm = value => String(value || '').trim().toLowerCase();
const safeId = value => typeof value === 'string' && value.length > 0 && value.length <= 200 && !['__proto__', 'prototype', 'constructor'].includes(value);
const own = (value, key) => Object.prototype.hasOwnProperty.call(value || {}, key);
const list = value => Array.isArray(value) ? value : [];
const equal = (a, b) => {
  if (a === b) return true;
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object' || Array.isArray(a) !== Array.isArray(b)) return false;
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every(key => own(b, key) && equal(a[key], b[key]));
};
const deny = (message = 'Deze wijziging valt buiten uw projectrechten.') => { throw httpError(message, 403, 'PROJECT_SCOPE_FORBIDDEN'); };
const scalar = value => value === null || ['string', 'number', 'boolean'].includes(typeof value);
const pick = (row, fields) => Object.fromEntries(fields.filter(key => own(row, key) && scalar(row[key])).map(key => [key, row[key]]));
const dataset = rows => ({ order: rows.map(row => String(row.id)), byId: Object.fromEntries(rows.map(row => [String(row.id), row])) });
const round = value => Math.round((Number(value) || 0) * 1_000_000) / 1_000_000;
const number = value => { const n = parseFloat(String(value ?? '').replace(',', '.')); return Number.isFinite(n) ? n : 0; };
const validDate = value => /^\d{4}-\d{2}-\d{2}$/.test(String(value || '')) && Number.isFinite(Date.parse(value + 'T00:00:00Z')) && new Date(value + 'T00:00:00Z').toISOString().slice(0, 10) === value;
const rank = { viewer: 0, member: 1, planner: 2, manager: 3 };
const PROJECT_FIELDS = ['id', 'nr', 'number', 'code', 'name', 'status', 'start', 'startDate', 'end', 'endDate', 'color', 'colorKey'];
const ROW_FIELDS = ['id', 'name', 'title', 'type', 'level', 'parent', 'parentId', 'department', 'departmentId', 'dept', 'afdeling', 'resourceId', 'resource', 'progress', 'status', 'predecessor', 'predecessors', 'locked', 'colorKey', 'color', 'barShape', 'hoursMode', 'hoursSource', 'unscheduled', 'manualHours', 'hours', 'why', 'feedback', 'notes', 'note', 'milestone', 'duration', 'days', 'start', 'end', 'startTime', 'endTime', 'allocationWeight', 'weight', 'dailyHoursBaseWeight', 'priority', 'location', 'progressUpdatedAt', 'feedbackUpdatedAt'];
const SCHEDULE_FIELDS = ['start', 'end', 'workdays', 'explicitRange'];
const ASSIGNMENT_FIELDS = ['id', 'projectId', 'ganttTaskId', 'workItemId', 'title', 'departmentId', 'dept', 'date', 'startTime', 'endTime', 'hours', 'status', 'progress', 'location', 'notes', 'note', 'feedback', 'why', 'source', 'sourceAssignmentId', 'sourceDate', 'sourceDepartmentId', 'sourceTaskId', 'sourceProjectId', 'sourceHours', 'hoursSource', 'locked', 'dayPlanningVersion', 'requiredPeople', 'actualHours', 'remainingHours', 'releaseStatus', 'carriedFromId', 'rangeRootId', 'seriesId', 'seriesOccurrenceId', 'seriesIndex', 'seriesOriginalDate', 'seriesSourceId', 'seriesRevision', 'seriesException', 'bookingMode', 'breakOffsetMinutes', 'breakDurationMinutes', 'demandMode', 'transferOperationId', 'transferFromAssignmentId', 'transferFromProjectId', 'transferFromTaskId'];
const ASSIGNMENT_NESTED = ['resourceBookings', 'requirements', 'requiredSkills', 'teamSnapshots', 'resourceRequirements'];
const RESOURCE_LINKS = ['employeeIds', 'equipmentIds', 'toolIds', 'vehicleIds', 'workspaceIds', 'teamIds'];
const MEMBER_FIELDS = new Set(['progress', 'status', 'notes', 'note', 'feedback', 'why', 'progressUpdatedAt', 'feedbackUpdatedAt']);
const ROW_DEFAULTS = { locked: false, level: 0, parent: '', parentId: '', predecessor: '', predecessors: '', resourceId: '', resource: '', milestone: false, feedback: '', why: '', notes: '', note: '', progressUpdatedAt: '', feedbackUpdatedAt: '' };
const SUMMARY_FIELDS = ['id', 'name', 'title', 'type', 'level', 'parent', 'parentId', 'color', 'colorKey', 'barShape'];
const DEPARTMENT_FIELDS = ['id', 'name', 'code', 'active', 'color', 'colour', 'colorKey'];
const RESOURCE_FIELDS = ['id', 'name', 'type', 'dept', 'department', 'departmentId', 'active', 'color', 'colorKey', 'planningMode', 'quantity', 'unit', 'daily', 'ma', 'di', 'wo', 'do', 'vr', 'za', 'zo', 'workdays'];
const RESOURCE_SCHEDULE_FIELDS = ['workIntervals', 'breaks', 'workweek', 'overrides'];
const SOURCE_FIELDS = ['projectId', 'taskId', 'rowId', 'taskName', 'phaseId', 'resourceId', 'start', 'end', 'dept', 'hours', 'taskHours', 'baseTaskHours', 'dailyOverride', 'manualOverrideHours', 'workdays', 'allocationMode', 'hoursSource'];
const TRANSIENT = new Set(['ui', 'uiState', 'sessionState', 'user', 'meta', 'auditLog', 'tenantState', 'globalState', 'roles', 'schemaVersion']);

export function isProjectScoped(user) { return user?.accessScope === 'projects'; }
export function activeProjectGrants(user, now = Date.now()) {
  return list(user?.projectGrants).filter(grant => grant && grant.active !== false && rank[grant.role] !== undefined &&
    ['project', 'departments', 'own'].includes(grant.scopeKind) && safeId(grant.projectId) &&
    (!grant.expiresAt || (Number.isFinite(Date.parse(grant.expiresAt)) && Date.parse(grant.expiresAt) > now)));
}
export function canWriteProjectState(user) { return activeProjectGrants(user).some(grant => rank[grant.role] >= 1); }
export function projectWriteAuthorizationStatements(db, user) {
  // Keep the trusted authentication snapshot intact. Re-filtering by the later
  // JS clock would drop a grant that expired while this request was running and
  // could make an empty snapshot match the database's now-expired grant set.
  const grants = list(user?.projectGrants);
  if (!isProjectScoped(user) && (!grants.length || ['admin', 'planner'].includes(norm(user?.role)))) return [];
  const expected = grants.map(grant => ({ projectId: grant.projectId, role: grant.role, scopeKind: grant.scopeKind, departmentIds: list(grant.departmentIds), expiresAt: grant.expiresAt || null }));
  const serialized = JSON.stringify(expected), id = crypto.randomUUID();
  // This assertion runs inside the same D1 batch as the CAS commit. The named
  // CHECK aborts the complete transaction when access changed after request
  // authentication. The success marker is deleted before that batch commits.
  const assertion = db.prepare(`INSERT INTO cws_project_authority_checks(id,allowed)
    SELECT ?,CASE WHEN
      EXISTS(SELECT 1 FROM cws_memberships m JOIN cws_companies c ON c.id=m.company_id
        WHERE m.company_id=? AND lower(m.email)=lower(?) AND m.active=1
          AND m.role=? AND m.access_scope=? AND json(m.department_ids_json)=json(?)
          AND (m.access_scope='company' OR ${GANTT_PACKAGE_SQL})
          AND c.status='active' AND (c.billing_access_until IS NULL OR julianday(c.billing_access_until)>julianday('now'))
          AND (c.trial_enabled=0 OR c.billing_access_until IS NOT NULL OR (julianday(c.trial_starts_at)<=julianday('now') AND julianday(c.trial_ends_at)>julianday('now'))))
      AND (SELECT COUNT(*) FROM cws_project_members p WHERE p.company_id=? AND lower(p.email)=lower(?) AND p.active=1
        AND (p.expires_at IS NULL OR julianday(p.expires_at)>julianday('now')))=json_array_length(?)
      AND NOT EXISTS(SELECT 1 FROM json_each(?) expected WHERE NOT EXISTS(
        SELECT 1 FROM cws_project_members p WHERE p.company_id=? AND lower(p.email)=lower(?)
          AND p.project_id=json_extract(expected.value,'$.projectId') AND p.active=1
          AND p.role=json_extract(expected.value,'$.role') AND p.scope_kind=json_extract(expected.value,'$.scopeKind')
          AND json(p.department_ids_json)=json(json_extract(expected.value,'$.departmentIds'))
          AND COALESCE(p.expires_at,'')=COALESCE(json_extract(expected.value,'$.expiresAt'),'')
          AND (p.expires_at IS NULL OR julianday(p.expires_at)>julianday('now'))))
      THEN 1 ELSE 0 END`).bind(id, user.tenantId, user.email, user.role, user.accessScope || 'company', JSON.stringify(user.departmentIds || []),
      user.tenantId, user.email, serialized, serialized, user.tenantId, user.email);
  return [assertion, db.prepare('DELETE FROM cws_project_authority_checks WHERE id=?').bind(id)];
}

function resourcesFor(state) {
  const rows = new Map(Object.entries(state.resources?.byId || {}).map(([id, row]) => [String(id), { ...row, id: String(id) }]));
  for (const table of ['employees', 'equipment', 'tools']) for (const row of list(state.settings?.tables?.[table])) {
    const id = String(row?.id || row?.email || row?.name || '');
    if (id && table === 'employees') rows.set(id, { ...rows.get(id), ...row, id, type: 'employee', departmentId: row.dept ?? row.departmentId ?? row.department });
    else if (id && !rows.has(id)) rows.set(id, { ...row, id, type: row.type || (table === 'tools' ? 'tool' : 'equipment') });
  }
  return rows;
}
function policy(state, user) {
  const departments = departmentIndex(state), resources = resourcesFor(state);
  const grants = activeProjectGrants(user).filter(grant => availableProject(state.projects?.byId, grant.projectId));
  const ownResources = new Set([...resources].filter(([, row]) => norm(row.email) && norm(row.email) === norm(user.supportSubjectEmail||user.email)).map(([id]) => id));
  const assignments = list(state.planningAssignments);
  const modelRows = new Map(Object.entries(state.ganttV2?.byProject || {}).map(([id, model]) => [id, new Map(list(model.rows).map(row => [String(row.id), row]))]));
  const directlyOwned = row => [row?.resourceId, row?.resource, ...list(row?.employeeIds)].filter(Boolean).some(id => ownResources.has(String(id)));
  const ownTasks = new Set(assignments.filter(directlyOwned).filter(row => row.ganttTaskId).map(row => JSON.stringify([String(row.projectId), String(row.ganttTaskId)])));
  const isOwned = (projectId, row) => directlyOwned(row) || Boolean(row?.id && ownTasks.has(JSON.stringify([String(projectId), String(row.id)])));
  const rowDepartment = (projectId, row) => {
    // Match the day model. A draft can explicitly have no department even
    // when its Gantt source or an old department label still has one.
    if (isDayPlanningRecord(row) && (row.dayPlanningVersion || row.date)) return departments.canonical(row.departmentId || row.dept);
    const direct = row?.departmentId || row?.department || row?.dept || row?.afdeling;
    if (direct) return departments.canonical(direct);
    const linked = modelRows.get(String(projectId))?.get(String(row?.ganttTaskId || row?.id));
    return departments.canonical(linked?.departmentId || linked?.department || linked?.dept || linked?.afdeling);
  };
  const eligible = (projectId, row, minimum = 0) => grants.filter(grant => grant.projectId === String(projectId) && rank[grant.role] >= minimum &&
    (grant.scopeKind === 'project' || (grant.scopeKind === 'departments' && list(grant.departmentIds).includes(rowDepartment(projectId, row))) || (grant.scopeKind === 'own' && isOwned(projectId, row))));
  const projects = new Set(grants.map(grant => grant.projectId));
  const projectDepartments = new Map([...projects].map(id => [id, new Set()]));
  const addDepartment = (projectId, dept) => { const canonical = departments.canonical(dept); if (canonical) projectDepartments.get(String(projectId))?.add(canonical); };
  for (const projectId of projects) {
    for (const row of modelRows.get(projectId)?.values() || []) addDepartment(projectId, rowDepartment(projectId, row));
    for (const phase of list(state.tasks?.byProject?.[projectId]?.phases)) for (const row of list(phase.tasks)) addDepartment(projectId, rowDepartment(projectId, row));
    for (const field of ['deptHours', 'requiredDeptHours']) for (const dept of Object.keys(state.projects.byId[projectId]?.[field] || {})) addDepartment(projectId, dept);
  }
  for (const row of assignments) addDepartment(row.projectId, rowDepartment(row.projectId, row));
  for (const row of list(state.projects?.deptHours)) addDepartment(row.projectId || row.project, row.deptId || row.dept || row.department);
  const resourceAllowed = (projectId, row, resourceId) => {
    const resource = resources.get(String(resourceId)); if (!resource) return false;
    const dept = departments.canonical(resource.type === 'employee' && own(resource, 'dept') ? resource.dept : resource.departmentId || resource.dept || resource.department);
    const source = modelRows.get(String(projectId))?.get(String(row?.id || row?.ganttTaskId)) || assignments.find(item => String(item.id) === String(row?.id));
    const existing = new Set([source?.resourceId, source?.resource, ...RESOURCE_LINKS.flatMap(field => list(source?.[field])), ...list(source?.resourceBookings).map(booking => booking.resourceId)].filter(Boolean).map(String));
    return eligible(projectId, row, 2).some(grant => (grant.scopeKind === 'project' && (projectDepartments.get(String(projectId))?.has(dept) || existing.has(String(resourceId)))) || (grant.scopeKind === 'departments' && list(grant.departmentIds).includes(dept)) || (grant.scopeKind === 'own' && (ownResources.has(String(resourceId)) || existing.has(String(resourceId)))));
  };
  return { departments, resources, ownResources, modelRows, grants, projects, projectDepartments, isOwned, rowDepartment, eligible, resourceAllowed,
    full: (id, minimum = 0) => grants.some(grant => grant.projectId === String(id) && grant.scopeKind === 'project' && rank[grant.role] >= minimum) };
}
// Commands are computed by the server, then checked against both old and new
// project/resource scopes. A label or request-supplied role grants no authority.
export function assertPlanningCommandAccess(state,user,items){
  if(items.some(row=>!availableProject(state.projects?.byId,row.projectId)))deny('Dit project is niet beschikbaar om te plannen.');
  if(user?.supportReadOnly || !Number(user?.active)) deny('Deze planning kan niet worden gewijzigd.');
  if(!isProjectScoped(user) && ['admin','planner'].includes(norm(user.role))) return;
  const p=policy(state,user),departmental=!isProjectScoped(user)&&norm(user.role)==='afdelingsplanner',allowed=new Set(list(user.departmentIds).map(p.departments.canonical));
  for(const row of items){
    const ids=RESOURCE_LINKS.flatMap(field=>list(row[field])).concat(list(row.resourceBookings).map(b=>b.resourceId));
    const departmentAllowed=departmental&&allowed.has(p.rowDepartment(row.projectId,row))&&ids.every(id=>{const r=p.resources.get(String(id));return r&&allowed.has(p.departments.canonical(r.type==='employee'&&own(r,'dept')?r.dept:r.departmentId||r.dept||r.department));});
    if(!departmentAllowed && (!p.eligible(row.projectId,row,2).length || ids.some(id=>!p.resourceAllowed(row.projectId,row,id)))) deny('De bron, het doel of een gekoppelde resource valt buiten uw planningsrechten.');
  }
}

function safeRow(row) {
  const result = pick(row || {}, ROW_FIELDS);
  for (const field of RESOURCE_LINKS) if (Array.isArray(row?.[field])) result[field] = row[field].filter(value => typeof value === 'string');
  if (object(row?.dailyHoursOverrides)) result.dailyHoursOverrides = Object.fromEntries(Object.entries(row.dailyHoursOverrides).filter(([date, value]) => validDate(date) && Number.isFinite(value) && value >= 0));
  // Match existing browser normalization without exposing other source fields.
  if (result.type !== 'summary' && result.type !== 'phase') {
    const manual = ['manual', 'handmatig', 'manual-override', 'task-hours'].includes(norm(result.hoursMode || result.hoursSource));
    const hours = Math.max(0, number(result.manualHours ?? result.hours));
    result.hoursMode = manual ? 'manual' : 'auto'; result.hoursSource = manual ? 'manual' : 'project-dept-hours';
    const unknown=manual&&row.manualHours===null&&row.hours===null;
    result.manualHours = unknown?null:manual ? hours : Math.max(0, number(result.manualHours)); result.hours = unknown?null:manual ? hours : 0;
  }
  return result;
}
function safeAssignment(row) {
  const result = pick(row, ASSIGNMENT_FIELDS);
  if(object(row?.overbooking))result.overbooking=clone(row.overbooking);
  for (const field of RESOURCE_LINKS) if (Array.isArray(row?.[field])) result[field] = row[field].filter(value => typeof value === 'string');
  for (const field of ASSIGNMENT_NESTED) if (Array.isArray(row?.[field])) result[field] = clone(row[field]);
  return result;
}
function relations(value) {
  return String(value || '').split(/[;,]+/).map(part => part.trim()).filter(Boolean).map(part => {
    const match = part.match(/^(.+?)(FS|SS|FF|SF)([+-]\d+)?$/i);
    return { id: match ? match[1].trim() : part, raw: part };
  });
}
function filterRelations(row, visible) {
  for (const field of ['predecessor', 'predecessors']) if (own(row, field)) row[field] = relations(row[field]).filter(relation => visible.has(relation.id)).map(relation => relation.raw).join(';');
  for (const field of ['parent', 'parentId']) if (row[field] && !visible.has(String(row[field]))) row[field] = '';
}
const summary = row => ['summary', 'phase'].includes(row?.type);
function modelView(model, projectId, p) {
  const rows = list(model?.rows), all = new Map(rows.map(row => [String(row.id), row]));
  const allowed = new Set(rows.filter(row => p.eligible(projectId, row).length && (!summary(row) || p.full(projectId))).map(row => String(row.id)));
  const contexts = new Set();
  for (const id of [...allowed]) {
    let parent = String(all.get(id)?.parent || all.get(id)?.parentId || '');
    const visited = new Set();
    while (parent && all.has(parent) && !visited.has(parent)) {
      visited.add(parent);
      if (!allowed.has(parent) && summary(all.get(parent))) contexts.add(parent);
      parent = String(all.get(parent)?.parent || all.get(parent)?.parentId || '');
    }
  }
  const visible = new Set([...allowed, ...contexts]);
  const projected = rows.filter(row => visible.has(String(row.id))).map(row => {
    const output = contexts.has(String(row.id)) ? { ...pick(row, SUMMARY_FIELDS), scopeContext: true } : safeRow(row);
    filterRelations(output, visible); return output;
  });
  const sched = {};
  for (const id of allowed) if (object(model?.sched?.[id])) sched[id] = pick(model.sched[id], SCHEDULE_FIELDS);
  for (const id of contexts) {
    const descendants = [...allowed].filter(child => {
      const visited = new Set(); let parent = String(all.get(child)?.parent || all.get(child)?.parentId || '');
      while (parent && !visited.has(parent)) { if (parent === id) return true; visited.add(parent); parent = String(all.get(parent)?.parent || all.get(parent)?.parentId || ''); }
      return false;
    }).map(child => sched[child]).filter(Boolean);
    const starts = descendants.map(row => row.start).filter(validDate).sort(), ends = descendants.map(row => row.end).filter(validDate).sort();
    if (starts.length && ends.length) sched[id] = { start: starts[0], end: ends.at(-1) };
  }
  return { rows: projected, sched };
}
// Keep only the bounds used by dayplanning_model.onDate / interval. Legacy
// from/to and start/end must never pass through as arbitrary guest-visible text.
function scopedCalendarBlock(block) {
  const result = { label: 'Niet beschikbaar' };
  if (!object(block)) return result;
  const first = block.date || block.startDate || block.from;
  const last = block.endDate || block.to;
  if (typeof first !== 'string' || !validDate(first)) return result;
  result[block.date ? 'date' : 'startDate'] = first;
  if (typeof last === 'string' && validDate(last)) result.endDate = last;
  const start = block.startTime ?? block.start, end = block.endTime ?? block.end;
  const clock = value => typeof value === 'string' && value.length === 5 && globalThis.CWS_DayPlanningModel.timeMinutes(value) !== null;
  if (clock(start) && clock(end) && start < end) {
    result.startTime = start;
    result.endTime = end;
  }
  return result;
}
function calendarView(settings) {
  const result = {};
  for (const key of ['calendar', 'nonWorking']) if (object(settings?.[key])) {
    result[key] = {};
    for (const field of ['workweek', 'overrides', 'weekPattern']) if (object(settings[key][field])) result[key][field] = Object.fromEntries(Object.entries(settings[key][field]).filter(([, value]) => typeof value === 'boolean'));
  }
  return result;
}
function emptyView(user) {
  const empty = () => ({ order: [], byId: {} });
  return {
    schemaVersion: 12, meta: { dirty: false }, user: { name: user.display_name || user.email, email: user.email, role: 'viewer' },
    ui: { role: 'Viewer', lastApp: 'gantt', lastTab: 'Alle', planView: 'week', scroll: {} }, globalState: {}, auditLog: [],
    projects: { ...empty(), deptHours: [] }, resources: empty(), departments: empty(), tasks: { byProject: {} },
    allocations: { byWeek: {} }, planbord: { byDeptWeek: {} }, planningAssignments: [], resourceAvailability: [], portalInvites: [],
    projectOverview: { notesByProject: {}, statusByProject: {}, progressByProject: {}, feedbackByProject: {}, updatedAtByProject: {}, taskProgressHistory: [] },
    projectPlanning: { byWeek: {}, columns: [] }, transport: { vehicles: [], drivers: [], locations: [], trips: [] },
    capacity: { availabilityOverrides: {}, updatedAt: null }, reports: { active: 'cap_week', templates: [] },
    gantt: { hoursByDay: {}, sourcesByDay: {} }, ganttV2: { expanded: {}, byProject: {}, ui: { showCritical: false, showDeps: true, viewMode: 'both', zoom: 'week' } },
    templates: { taskSets: [{ id: 'default', name: 'Standaard', phases: [] }], activeTaskSetId: 'default' },
    company: { name: user.companyName || '', logo: null },
    print: { gantt: { paper: 'A3 landscape', rangeRule: 'two-weeks-before-first-task-two-weeks-after-last-task' }, capacity: { paper: 'A3 landscape', mode: 'matrix' } },
    settings: { activeSection: 'Accountinformatie', departmentAuthorityVersion: 1, deletedDepartments: [], tables: { departments: [], afdelingen: [] }, datasets: {
      users: empty(), teams: empty(), categories: empty(), statuses: empty(), labels: empty(), integrations: empty(), portalInvites: empty(),
      notifications: { email: true, push: false }, locale: { timezone: 'Europe/Amsterdam', weekStart: 1, dateFormat: 'DD-MM-YYYY' }
    } }
  };
}

export function projectStateView(state, user) {
  if (!isProjectScoped(user)) return state;
  const p = policy(state, user), view = emptyView(user), usedDepartments = new Set(), usedResources = new Set(p.ownResources);
  if (!p.projects.size) return view;
  const eligibleWorkAssignments=list(state.planningAssignments).filter(row=>p.projects.has(String(row.projectId))&&p.eligible(row.projectId,row).length);
  const workFields=list(state.projects?.planboardFields).map(field=>({...pick(field,['id','label','kind','binding','valueType','scope','archived']),...(Array.isArray(field.options)?{options:field.options.filter(value=>typeof value==='string')}:{} )}));
  if(workFields.length)view.projects.planboardFields=workFields;
  for (const id of p.projects) {
    view.projects.byId[id] = { ...pick(state.projects.byId[id], PROJECT_FIELDS), id };
    view.ganttV2.byProject[id] = modelView(state.ganttV2?.byProject?.[id], id, p);
    for (const row of view.ganttV2.byProject[id].rows) {
      const dept = p.rowDepartment(id, row); if (dept) usedDepartments.add(dept);
      for (const resource of [row.resourceId, row.resource, ...RESOURCE_LINKS.flatMap(field => list(row[field]))].filter(Boolean)) usedResources.add(String(resource));
    }
    const metadata=state.projects.byId[id].planWork?.byId,work={};
    for(const [key,item]of Object.entries(metadata||{})){
      const task=key.startsWith('T:'+id+':')?p.modelRows.get(id)?.get(key.slice(('T:'+id+':').length)):null;
      const linked=eligibleWorkAssignments.some(row=>row.projectId===id&&row.workItemId===key);
      const allowed=task?p.eligible(id,task).length:item.loose===true?p.eligible(id,{id:key,departmentId:item.departmentId,employeeIds:item.ownerIds,resourceId:item.resourceIds?.[0]}).length:key==='P:'+id&&p.full(id);
      if(!allowed&&!linked)continue;
      const row=pick(item,['loose','title','hours','departmentId','workStatus','action','priority']);
      for(const field of ['ownerIds','resourceIds'])row[field]=list(item[field]).filter(resource=>p.resources.has(String(resource)));
      row.rankByResource=Object.fromEntries(Object.entries(item.rankByResource||{}).filter(([resource,value])=>(resource==='all'||row.resourceIds.includes(resource))&&Number.isFinite(value)));
      const fields=new Set(workFields.filter(field=>field.kind==='free'&&(!field.scope||field.scope==='work')).map(field=>field.id));
      row.customFields=Object.fromEntries(Object.entries(item.customFields||{}).filter(([field,value])=>fields.has(field)&&scalar(value)));
      work[key]=row;
      for(const resource of [...row.ownerIds,...row.resourceIds])usedResources.add(String(resource));
      const dept=p.departments.canonical(row.departmentId);if(dept)usedDepartments.add(dept);
    }
    const projectValues=p.full(id)?Object.fromEntries(Object.entries(state.projects.byId[id].planWork?.projectValues||{}).filter(([key,value])=>scalar(value)&&workFields.some(field=>field.id===key&&field.kind==='free'&&field.scope==='project'))):{};
    const scoped={};
    if(p.full(id)){
      const permittedBookings=eligibleWorkAssignments.filter(row=>row.projectId===id);
      const permittedResources=new Set([...Object.values(work).flatMap(row=>[...row.ownerIds,...row.resourceIds]),...permittedBookings.flatMap(row=>[...RESOURCE_LINKS.flatMap(key=>list(row[key])),...list(row.resourceBookings).map(r=>r.resourceId)])].filter(r=>p.resources.has(String(r))));
      const allowed={booking:new Set(permittedBookings.map(a=>String(a.id))),resource:permittedResources};
      for(const scope of ['booking','resource']){
        const key=scope+'Values',values=state.projects.byId[id].planWork?.[key],records={};
        const fields=new Set(workFields.filter(field=>field.kind==='free'&&!field.archived&&field.scope===scope).map(field=>field.id));
        for(const [target,record]of Object.entries(values||{})){
          if(!allowed[scope].has(target))continue;
          const cells=Object.fromEntries(Object.entries(record).filter(([field,value])=>fields.has(field)&&scalar(value)));
          if(Object.keys(cells).length)records[target]=cells;
        }
        if(Object.keys(records).length)scoped[key]=records;
      }
    }
    if(Object.keys(work).length||Object.keys(projectValues).length||Object.keys(scoped).length)view.projects.byId[id].planWork={version:1,byId:work,...(Object.keys(projectValues).length?{projectValues}:{}),...scoped};
    const pack = state.tasks?.byProject?.[id];
    if (object(pack)) {
      const phases = list(pack.phases).map(phase => {
        const tasks = list(phase.tasks).filter(task => p.eligible(id, task).length).map(safeRow);
        return tasks.length ? { ...pick(phase, SUMMARY_FIELDS), tasks } : null;
      }).filter(Boolean);
      const ids = new Set(phases.flatMap(phase => [String(phase.id), ...phase.tasks.map(task => String(task.id))]));
      phases.forEach(phase => phase.tasks.forEach(task => filterRelations(task, ids)));
      view.tasks.byProject[id] = { phases };
    }
  }
  view.projects.order = [...new Set([...list(state.projects?.order).filter(id => p.projects.has(String(id))), ...p.projects])];
  for (const grant of p.grants) if (grant.scopeKind === 'departments' && p.projects.has(grant.projectId)) for (const id of list(grant.departmentIds)) if (p.departments.ids.has(id)) usedDepartments.add(id);
  // Capacity hours belong to the shared project/department; own-task guests do
  // not receive the department's total project budget.
  const budgetAllowed = row => p.projects.has(String(row.projectId || row.project)) && p.grants.some(grant => grant.projectId === String(row.projectId || row.project) &&
    (grant.scopeKind === 'project' || (grant.scopeKind === 'departments' && list(grant.departmentIds).includes(p.departments.canonical(row.deptId || row.dept || row.department)))));
  view.projects.deptHours = list(state.projects?.deptHours).filter(budgetAllowed).map(row => pick(row, ['id', 'rowId', 'projectId', 'project', 'dept', 'deptId', 'department', 'hours', 'uren']));
  for (const row of view.projects.deptHours) { const dept = p.departments.canonical(row.deptId || row.dept || row.department); if (dept) usedDepartments.add(dept); }
  for (const id of p.projects) {
    const original = state.projects.byId[id], project = view.projects.byId[id];
    for (const field of ['deptHours', 'requiredDeptHours']) if (object(original[field])) project[field] = Object.fromEntries(Object.entries(original[field]).filter(([dept]) => budgetAllowed({ projectId: id, dept })).map(([dept, hours]) => [dept, Math.max(0, number(hours))]));
    const budget = view.projects.deptHours.filter(row => String(row.projectId || row.project) === id);
    if (budget.length) {
      project.needHours = budget.reduce((sum, row) => sum + Math.max(0, number(row.hours ?? row.uren)), 0);
      project.deptHours = Object.fromEntries([...usedDepartments].map(dept => [dept, 0]));
      for (const row of budget) { const dept = p.departments.canonical(row.deptId || row.dept || row.department); if (dept) project.deptHours[dept] = (project.deptHours[dept] || 0) + Math.max(0, number(row.hours ?? row.uren)); }
    }
  }
  view.planningAssignments = eligibleWorkAssignments.map(safeAssignment);
  for (const row of view.planningAssignments) {
    const dept = p.rowDepartment(row.projectId, row); if (dept) usedDepartments.add(dept);
    for (const resource of RESOURCE_LINKS.flatMap(field => list(row[field])).concat(list(row.resourceBookings).map(booking => booking.resourceId))) usedResources.add(String(resource));
  }
  for (const [id, resource] of p.resources) if (p.grants.some(grant => rank[grant.role] >= 2 && p.projects.has(grant.projectId) && grant.scopeKind !== 'own' &&
    (grant.scopeKind === 'project' ? p.projectDepartments.get(grant.projectId)?.has(p.departments.canonical(resource.departmentId || resource.dept || resource.department)) : list(grant.departmentIds).includes(p.departments.canonical(resource.departmentId || resource.dept || resource.department))))) usedResources.add(id);
  view.resources = dataset([...usedResources].filter(id => p.resources.has(id)).map(id => {
    const source = p.resources.get(id), row = { ...pick(source, RESOURCE_FIELDS), id };
    for (const field of RESOURCE_SCHEDULE_FIELDS) if (source[field] !== undefined) row[field] = clone(source[field]);
    if (Array.isArray(source.skills)) row.skills = source.skills.filter(value => typeof value === 'string');
    else if (typeof source.skills === 'string') row.skills = source.skills;
    for (const field of ['maintenance', 'absences']) if (Array.isArray(source[field])) row[field] = source[field].map(scopedCalendarBlock);
    if (norm(source.email) === norm(user.supportSubjectEmail||user.email)) row.email = user.supportSubjectEmail||user.email;
    return row;
  }));
  // Availability of a shared resource includes reservations outside the guest's
  // project view, without disclosing the other project, notes or colleagues.
  const visibleAssignments = new Set(view.planningAssignments.map(row => String(row.id)));
  for (const assignment of list(state.planningAssignments)) {
    if (visibleAssignments.has(String(assignment.id)) || assignment.status === 'geannuleerd' || !validDate(assignment.date) || !assignment.startTime || !assignment.endTime) continue;
    const ids = new Set(RESOURCE_LINKS.flatMap(field => list(assignment[field])).concat(list(assignment.resourceBookings).map(booking => booking.resourceId)));
    for (const id of ids) if (usedResources.has(String(id)) && ['employee', 'machine', 'equipment', 'workspace', 'vehicle'].includes(p.resources.get(String(id))?.type || 'employee') && (!p.resources.get(String(id))?.planningMode || p.resources.get(String(id)).planningMode === 'unique')) view.resourceAvailability.push({ resourceId: String(id), date: assignment.date, startTime: assignment.startTime, endTime: assignment.endTime, available: false, label: 'Bezet' });
  }
  const master = list(state.settings?.tables?.departments).length ? state.settings.tables.departments : Object.entries(state.departments?.byId || {}).map(([id, row]) => ({ ...row, id }));
  const departments = master.filter(row => usedDepartments.has(p.departments.canonical(row.id || row.name))).map(row => ({ ...pick(row, DEPARTMENT_FIELDS), id: p.departments.canonical(row.id || row.name) }));
  view.departments = dataset(departments); view.settings.tables.departments = clone(departments); view.settings.tables.afdelingen = clone(departments);
  Object.assign(view.settings, calendarView(state.settings));
  if(state.settings?.planningCalendars){const calendarDepartments=new Set(usedDepartments);for(const resource of Object.values(view.resources.byId)) {const dept=p.departments.canonical(resource.type==='employee'&&own(resource,'dept')?resource.dept:resource.departmentId||resource.dept||resource.department);if(dept)calendarDepartments.add(dept);}view.settings.planningCalendars=globalThis.CWSPlanningCalendarModel.project(state.settings.planningCalendars,{departmentIds:[...calendarDepartments],resourceIds:[...usedResources]});}
  if (Array.isArray(state.settings?.tables?.calendar)) view.settings.tables.calendar = state.settings.tables.calendar.map(row => pick(row, ['date', 'isWorking']));
  // Derived demand is selected from authoritative source rows, never by copying
  // whole date/department totals which can contain other projects.
  for (const [day, byDept] of Object.entries(state.gantt?.sourcesByDay || {})) for (const [dept, sources] of Object.entries(byDept || {})) {
    const rows = list(sources).filter(source => {
      const projectId = String(source.projectId || ''); if (!p.projects.has(projectId)) return false;
      const task = p.modelRows.get(projectId)?.get(String(source.taskId || source.rowId));
      return p.eligible(projectId, task || { ...source, department: dept }).length > 0;
    }).map(source => pick(source, SOURCE_FIELDS));
    if (rows.length) {
      (view.gantt.sourcesByDay[day] ||= {})[dept] = rows;
      (view.gantt.hoursByDay[day] ||= {})[dept] = round(rows.reduce((sum, row) => sum + number(row.hours), 0));
    }
  }
  for (const [week, rows] of Object.entries(state.allocations?.byWeek || {})) {
    const selected = list(rows).filter(row => p.projects.has(String(row.projectId)) && p.eligible(row.projectId, { ...row, resourceId: row.resId, dept: row.dept || row.departmentId || p.resources.get(String(row.resId))?.dept }).length).map(row => pick(row, ['id', 'projectId', 'resId', 'departmentId', 'dept', 'hours', 'status']));
    if (selected.length) view.allocations.byWeek[week] = selected;
  }
  return view;
}

function validateRecord(row, fields, extras = []) {
  if (!object(row) || Object.keys(row).some(key => !fields.includes(key) && !extras.includes(key))) deny('De planning bevat niet-toegestane velden.');
  for (const [field, value] of Object.entries(row)) {
    if (RESOURCE_LINKS.includes(field)) { if (!Array.isArray(value) || value.length > 500 || value.some(id => typeof id !== 'string' || id.length > 200)) deny('Ongeldige resourcekoppeling.'); continue; }
    if (ASSIGNMENT_NESTED.includes(field) && extras.includes(field)) { if (!Array.isArray(value) || value.length > 500) deny('Ongeldige dagplanninggegevens.'); continue; }
    if (field === 'dailyHoursOverrides') { if (!object(value) || Object.entries(value).some(([date, hours]) => !validDate(date) || !Number.isFinite(hours) || hours < 0)) deny('Ongeldige daguren.'); continue; }
    if (!scalar(value) || (typeof value === 'string' && value.length > 10_000) || (typeof value === 'number' && !Number.isFinite(value))) deny('Ongeldige taakgegevens.');
    if (field === 'progress' && (typeof value !== 'number' || value < 0 || value > 100)) deny('Voortgang moet tussen 0 en 100 liggen.');
    if (['progressUpdatedAt', 'feedbackUpdatedAt'].includes(field) && value !== '' && (typeof value !== 'string' || value.length > 35 || !Number.isFinite(Date.parse(value)))) deny('Ongeldige voortgangsdatum.');
    if (['hours', 'manualHours', 'duration', 'days', 'workdays'].includes(field) && !(['hours','manualHours'].includes(field) && value === null) && (typeof value !== 'number' || value < 0)) deny('Ongeldige uren of duur.');
  }
}
function rowMap(rows) {
  if (!Array.isArray(rows)) deny('Ongeldige taaklijst.');
  const result = new Map();
  for (const row of rows) { const id = String(row?.id || ''); if (!safeId(id) || result.has(id)) deny('Ontbrekende of dubbele taakidentiteit.'); result.set(id, row); }
  return result;
}
function changedKeys(a, b) { return [...new Set([...Object.keys(a || {}), ...Object.keys(b || {})])].filter(key => !equal(a?.[key], b?.[key])); }
function changedRowKeys(a, b) { return changedKeys(a, b).filter(key => !(a && b && a[key] === undefined && own(ROW_DEFAULTS, key) && equal(b[key], ROW_DEFAULTS[key]))); }
function patched(source, before, after, keys = changedKeys(before, after)) {
  const result = clone(source || {});
  for (const key of keys) { if (own(after, key)) result[key] = clone(after[key]); else delete result[key]; }
  return result;
}
function editable(p, projectId, before, after, keys, structural = false) {
  const source = before || after;
  if (!source || !p.eligible(projectId, source).length) deny();
  const planners = p.eligible(projectId, source, 2);
  if (planners.length && (!after || p.eligible(projectId, after, 2).length)) return;
  if (structural || !before || !after || !p.isOwned(projectId, before) || !p.eligible(projectId, before, 1).length || keys.some(key => !MEMBER_FIELDS.has(key))) deny();
}
function mergeModel(current, before, incoming, projectId, p, publicResources) {
  if (!object(incoming) || !Array.isArray(incoming.rows) || !object(incoming.sched)) deny('Ongeldige projectplanning.');
  const extra = Object.keys(incoming).filter(key => !['rows', 'sched', 'revisions', 'updatedAt', 'meta'].includes(key));
  if (extra.length || (incoming.revisions !== undefined && !equal(incoming.revisions, []))) deny('Revisies en andere projectgegevens zijn niet wijzigbaar met deze toegang.');
  const source = current || { rows: [], sched: {} }, sourceRows = rowMap(list(source.rows)), oldRows = rowMap(before.rows), nextRows = rowMap(incoming.rows);
  const allowedIds = new Set(nextRows.keys()), updated = new Map(), removed = new Set(), context = new Set(before.rows.filter(row => row.scopeContext).map(row => String(row.id)));
  let scheduleOrStructureChanged = false;
  for (const id of new Set([...oldRows.keys(), ...nextRows.keys()])) {
    const old = oldRows.get(id), next = nextRows.get(id), original = sourceRows.get(id);
    if (!old && original) deny('Deze taak valt buiten de gedeelde planning.');
    if (context.has(id)) {
      if (!next || changedRowKeys(pick(old, SUMMARY_FIELDS), pick(next, SUMMARY_FIELDS)).length) deny('Deze fase toont alleen de context van gedeelde taken.');
      continue;
    }
    if (next) {
      validateRecord(next, ROW_FIELDS, [...RESOURCE_LINKS, 'dailyHoursOverrides']);
      if (String(next.id) !== id) deny();
      for (const field of ['predecessor', 'predecessors']) if (relations(next[field]).some(relation => !allowedIds.has(relation.id))) deny('Kies een voorganger binnen de gedeelde planning.');
      for (const field of ['parent', 'parentId']) if (next[field] && !allowedIds.has(String(next[field]))) deny('Kies een fase binnen de gedeelde planning.');
      const links = [next.resourceId, next.resource, ...RESOURCE_LINKS.flatMap(field => list(next[field]))].filter(Boolean);
      if (links.some(resource => !publicResources.has(String(resource)))) deny('Deze resource is niet beschikbaar binnen uw projectrechten.');
    }
    const keys = changedRowKeys(old, next);
    const oldSchedule = before.sched?.[id], nextSchedule = incoming.sched?.[id];
    const scheduleChanged = !equal(oldSchedule, nextSchedule);
    if (!keys.length && !scheduleChanged) continue;
    editable(p, projectId, original, next, keys, !old || !next || scheduleChanged);
    if (next && p.eligible(projectId, original || next, 2).length && [next.resourceId, next.resource, ...RESOURCE_LINKS.flatMap(field => list(next[field]))].filter(Boolean).some(resource => !p.resourceAllowed(projectId, original || next, resource))) deny('Deze resource valt buiten de afdelingen waarvoor u mag plannen.');
    if (next && !p.full(projectId, 2) && ![next.departmentId, next.department, next.dept, next.afdeling].some(Boolean) && keys.some(key => ['departmentId', 'department', 'dept', 'afdeling'].includes(key))) deny('Een taak moet binnen de toegewezen afdeling blijven.');
    scheduleOrStructureChanged ||= scheduleChanged || !old || !next || keys.some(key => ['type', 'parent', 'parentId', 'level'].includes(key));
    if (!p.full(projectId, 2) && old && next && keys.some(key => ['type', 'parent', 'parentId', 'level'].includes(key))) deny('De fase-indeling kan alleen met toegang tot de gehele projectplanning worden gewijzigd.');
    if (nextSchedule !== undefined) { validateRecord(nextSchedule, SCHEDULE_FIELDS); if ((nextSchedule.start && !validDate(nextSchedule.start)) || (nextSchedule.end && !validDate(nextSchedule.end)) || (nextSchedule.start && nextSchedule.end && nextSchedule.end < nextSchedule.start)) deny('Kies geldige planningsdatums.'); }
    const externalRelations = ['predecessor', 'predecessors'].some(field => relations(original?.[field]).some(relation => !oldRows.has(relation.id)));
    if (externalRelations && (scheduleChanged || keys.some(key => ['predecessor', 'predecessors'].includes(key)))) deny('Deze taak heeft afhankelijkheden buiten de gedeelde planning. Laat de projectbeheerder de datums wijzigen.');
    if (!next) {
      if ([...sourceRows].some(([otherId, row]) => !oldRows.has(otherId) && (String(row.parent || row.parentId) === id || ['predecessor', 'predecessors'].some(field => relations(row[field]).some(relation => relation.id === id))))) deny('Deze taak is gekoppeld aan niet-gedeelde werkzaamheden.');
      removed.add(id); continue;
    }
    updated.set(id, patched(original, old, next, keys));
  }
  for (const id of Object.keys(incoming.sched)) if (!nextRows.has(id)) deny('Een planningregel verwijst naar een onbekende taak.');
  const oldOrder = [...oldRows.keys()], nextOrder = [...nextRows.keys()];
  if (!equal(oldOrder, nextOrder) && !p.full(projectId, 2)) {
    const retainedOld = oldOrder.filter(id => nextRows.has(id)), retainedNew = nextOrder.filter(id => oldRows.has(id));
    if (!equal(retainedOld, retainedNew)) deny('Taakvolgorde wijzigen vereist toegang tot de gehele projectplanning.');
  }
  let rows;
  if (p.full(projectId, 2)) rows = nextOrder.map(id => updated.get(id) || sourceRows.get(id) || clone(nextRows.get(id)));
  else rows = list(source.rows).filter(row => !removed.has(String(row.id))).map(row => updated.get(String(row.id)) || clone(row)).concat(nextOrder.filter(id => !sourceRows.has(id)).map(id => updated.get(id) || clone(nextRows.get(id))));
  const result = { ...clone(source), rows, sched: clone(source.sched || {}) };
  for (const id of removed) delete result.sched[id];
  for (const [id, next] of nextRows) {
    if (context.has(id)) continue;
    if (!equal(before.sched?.[id], incoming.sched?.[id])) {
      if (incoming.sched[id] === undefined) delete result.sched[id];
      else result.sched[id] = patched(source.sched?.[id], before.sched?.[id], incoming.sched[id]);
    }
  }
  if (scheduleOrStructureChanged) return globalThis.CWS_GanttHierarchy.summarize(result);
  return result;
}

function mergeAssignments(source, view, incoming, p, resources) {
  const model = globalThis.CWS_DayPlanningModel;
  let visibleSources;
  const old = rowMap(view.planningAssignments), next = rowMap(incoming), full = rowMap(list(source)), updates = new Map(), removed = new Set();
  for (const id of new Set([...old.keys(), ...next.keys()])) {
    const a = old.get(id), b = next.get(id), original = full.get(id);
    if (equal(a, b)) continue;
    if (!a && original) deny();
    if (b) {
      validateRecord(b, ASSIGNMENT_FIELDS, [...RESOURCE_LINKS, ...ASSIGNMENT_NESTED]);
      assertDayPlanningShape(b);
      if (!p.projects.has(String(b.projectId))) deny();
      if (a && a.projectId !== b.projectId) deny('Een taak kan niet naar een ander project worden verplaatst.');
      if (b.date && !validDate(b.date)) deny('Kies een geldige planningsdatum.');
      if (RESOURCE_LINKS.flatMap(field => list(b[field])).concat(list(b.resourceBookings).map(booking => booking.resourceId)).some(id => !resources.has(String(id)))) deny('Resource valt buiten uw projectrechten.');
    }
    const projectId = String(original?.projectId || b?.projectId || '');
    editable(p, projectId, original, b, changedKeys(a, b), !a || !b);
    if (b && p.eligible(projectId, original || b, 2).length && RESOURCE_LINKS.flatMap(field => list(b[field])).concat(list(b.resourceBookings).map(booking => booking.resourceId)).some(resource => !p.resourceAllowed(projectId, original || b, resource))) deny('Deze resource valt buiten de afdelingen waarvoor u mag plannen.');
    if (!a && b?.sourceAssignmentId) {
      // Only a server-projected, visible Gantt source may become a new work package.
      visibleSources ||= new Map(model.list(view).filter(row => row.source === 'gantt').map(row => [row.id, row]));
      const origin = visibleSources.get(b.sourceAssignmentId);
      if (!origin || origin.locked || !p.eligible(origin.projectId, origin, 2).length) deny();
      const expected = model.materialize(view, origin);
      for (const key of [...model.ORIGIN_FIELDS, 'id', 'projectId', 'ganttTaskId', 'hoursSource']) if (!equal(expected[key], b[key])) deny();
    } else {
      for (const key of model.ORIGIN_FIELDS) if (!equal(a?.[key], b?.[key])) deny('Wijzigen van bronkoppelingen vereist de volledige bedrijfsplanning.');
    }
    if (b) updates.set(id, patched(original, a, b)); else removed.add(id);
  }
  return list(source).filter(row => !removed.has(String(row.id))).map(row => updates.get(String(row.id)) || clone(row)).concat([...next].filter(([id]) => !full.has(id)).map(([id, row]) => updates.get(id) || clone(row)));
}

function mergeLegacyTasks(source, before, incoming, projectId, p, resources) {
  if (equal(before, incoming)) return clone(source);
  if (!object(incoming) || Object.keys(incoming).some(key => key !== 'phases') || !Array.isArray(incoming.phases)) deny('Ongeldige fasegegevens.');
  const originalPhases = rowMap(list(source?.phases)), oldPhases = rowMap(list(before?.phases)), nextPhases = rowMap(incoming.phases);
  if (!equal([...oldPhases.keys()], [...nextPhases.keys()])) deny('Wijzig de fase-indeling via de projectplanning.');
  const output = clone(source || { phases: [] });
  for (const [id, phase] of nextPhases) {
    const old = oldPhases.get(id), original = originalPhases.get(id);
    if (!equal(pick(old, SUMMARY_FIELDS), pick(phase, SUMMARY_FIELDS)) || Object.keys(phase).some(key => !SUMMARY_FIELDS.includes(key) && key !== 'tasks')) deny();
    const oldTasks = rowMap(old.tasks), nextTasks = rowMap(phase.tasks), allTasks = rowMap(list(original?.tasks)), updates = new Map();
    if (!equal([...oldTasks.keys()], [...nextTasks.keys()])) deny('Voeg taken toe of verwijder ze via de projectplanning.');
    for (const [taskId, next] of nextTasks) {
      const previous = oldTasks.get(taskId), full = allTasks.get(taskId);
      if (equal(previous, next)) continue;
      validateRecord(next, ROW_FIELDS, [...RESOURCE_LINKS, 'dailyHoursOverrides']);
      const links = [next.resourceId, next.resource, ...RESOURCE_LINKS.flatMap(field => list(next[field]))].filter(Boolean);
      if (links.some(resource => !resources.has(String(resource)))) deny('Deze resource is niet beschikbaar binnen uw projectrechten.');
      const visibleIds = new Set([...oldPhases.keys(), ...oldTasks.keys()]);
      for (const field of ['predecessor', 'predecessors']) if (relations(next[field]).some(relation => !visibleIds.has(relation.id))) deny('Kies een voorganger binnen de gedeelde planning.');
      const fields = changedRowKeys(previous, next);
      editable(p, projectId, full, next, fields);
      if (p.eligible(projectId, full, 2).length && links.some(resource => !p.resourceAllowed(projectId, full, resource))) deny('Deze resource valt buiten de afdelingen waarvoor u mag plannen.');
      updates.set(taskId, patched(full, previous, next, fields));
    }
    const target = output.phases.find(row => String(row.id) === id);
    if (target) target.tasks = target.tasks.map(task => updates.get(String(task.id)) || task);
  }
  return output;
}

export function refreshChangedProjects(state, changed) {
  if (!changed.size) return;
  state.gantt ||= { hoursByDay: {}, sourcesByDay: {} };
  const old = clone(state.gantt.sourcesByDay || {}), sources = clone(old), hours = clone(state.gantt.hoursByDay || {}), validation = [];
  for (const [day, byDept] of Object.entries(sources)) for (const [dept, rows] of Object.entries(byDept)) {
    const removed = list(rows).filter(row => changed.has(String(row.projectId)));
    const retained = list(rows).filter(row => !changed.has(String(row.projectId)));
    if (!removed.length) continue;
    const total = own(hours[day], dept) ? number(hours[day][dept]) : list(rows).reduce((sum, row) => sum + number(row.hours), 0);
    (hours[day] ||= {})[dept] = round(total - removed.reduce((sum, row) => sum + number(row.hours), 0));
    if (retained.length) sources[day][dept] = retained; else delete sources[day][dept];
  }
  for (const id of changed) {
    const computed = calculateProjectSources(state, id, { onInvalid: deny }); validation.push(...computed.validation);
    for (const [day, byDept] of Object.entries(computed.sources)) for (const [dept, rows] of Object.entries(byDept)) {
      ((sources[day] ||= {})[dept] ||= []).push(...rows);
      (hours[day] ||= {})[dept] = round(number(hours[day]?.[dept]) + rows.reduce((sum, row) => sum + number(row.hours), 0));
    }
  }
  for (const day of Object.keys(sources)) if (!Object.keys(sources[day]).length) delete sources[day];
  for (const day of Object.keys(hours)) { for (const dept of Object.keys(hours[day])) if (!hours[day][dept] && !sources[day]?.[dept]) delete hours[day][dept]; if (!Object.keys(hours[day]).length) delete hours[day]; }
  state.gantt.sourcesByDay = sources; state.gantt.hoursByDay = hours;
  state.gantt.projectDeptHoursValidation = list(state.gantt.projectDeptHoursValidation).filter(row => !changed.has(String(row.projectId))).concat(validation);
  state.gantt.recalculatedAt = new Date().toISOString(); state.gantt.autoRecalculated = true;
}
function affectsPlanningCache(before, after) {
  if (!equal(before?.sched, after?.sched)) return true;
  const fields = ROW_FIELDS.filter(field => !MEMBER_FIELDS.has(field));
  const cacheRows = model => list(model?.rows).map(row => ({ ...pick(row, fields), dailyHoursOverrides: row.dailyHoursOverrides, employeeIds: row.employeeIds }));
  return !equal(cacheRows(before), cacheRows(after));
}
function defaultsEquivalent(actual, expected) {
  if (equal(actual, expected)) return true;
  if (actual === undefined) return true;
  if (!object(actual) || !object(expected)) return false;
  return Object.keys(actual).every(key => own(expected, key) && defaultsEquivalent(actual[key], expected[key]));
}

function companyComparable(state) {
  const clean = clone(state);
  for (const key of TRANSIENT) delete clean[key];
  // Only caches/UI are omitted. The merge retains or recomputes these from
  // trusted source data; a changed resource, task, setting or project remains
  // visible in this comparison and therefore cannot be laundered by projection.
  delete clean.gantt;
  if (clean.ganttV2) { delete clean.ganttV2.expanded; delete clean.ganttV2.ui; }
  // The existing browser converts historical hour aliases on load. Compare
  // that exact representation while retaining every other (including private)
  // source field, and never persist the conversion as a guest edit.
  const normalizeHours = row => {
    if (!object(row) || summary(row)) return;
    const normalized = safeRow(row);
    for (const field of ['hoursMode', 'hoursSource', 'unscheduled', 'manualHours', 'hours']) row[field] = normalized[field];
    for (const [field, value] of Object.entries(ROW_DEFAULTS)) if (row[field] === undefined) row[field] = value;
  };
  for (const model of Object.values(clean.ganttV2?.byProject || {})) {
    list(model.rows).forEach(normalizeHours);
    if (!own(model, 'revisions')) model.revisions = [];
  }
  for (const pack of Object.values(clean.tasks?.byProject || {})) for (const phase of list(pack.phases)) list(phase.tasks).forEach(normalizeHours);
  return clean;
}
function authorizeCompanyProjectGrant(current, incoming, user) {
  if (!object(incoming)) deny('Ongeldige projectplanning.');
  const scopedUser = { ...user, accessScope: 'projects' };
  const partial = projectStateView(incoming, scopedUser);
  const merged = authorizeProjectState(current, partial, scopedUser);
  const proposed = clone(incoming);
  // Summary dates are derived from the complete accepted child set, including
  // children outside a department grant. Do not copy the sender's phase dates.
  for (const [id, model] of Object.entries(merged.ganttV2?.byProject || {})) {
    if (equal(model, current.ganttV2?.byProject?.[id])) continue;
    for (const row of list(model.rows)) if (summary(row) && proposed.ganttV2?.byProject?.[id]?.sched) {
      if (own(model.sched, row.id)) proposed.ganttV2.byProject[id].sched[row.id] = clone(model.sched[row.id]);
      else delete proposed.ganttV2.byProject[id].sched[row.id];
    }
  }
  if (!equal(companyComparable(proposed), companyComparable(merged))) deny('Uw bedrijfsrol geeft hier alleen leesrechten. Wijzig uitsluitend het project waarvoor u extra rechten heeft.');
  return merged;
}
function authorizeDepartmentAndProjectGrant(current, incoming, user) {
  // Autosave can combine an ordinary department-capacity edit with a Gantt
  // change granted for a particular project. Authorize the department branches
  // independently, then authorize the remaining project delta, and only merge
  // the two results after both policies succeed.
  const departmental = clone(current), remainder = clone(incoming);
  for (const key of ['planningAssignments', 'allocations', 'capacity']) {
    if (own(incoming, key)) departmental[key] = clone(incoming[key]);
    if (own(current, key)) remainder[key] = clone(current[key]); else delete remainder[key];
  }
  const authorizedDepartment = authorizeDepartmentState(current, departmental, user);
  const authorizedProject = authorizeCompanyProjectGrant(current, remainder, user);
  for (const key of ['planningAssignments', 'allocations', 'capacity']) {
    if (own(authorizedDepartment, key)) authorizedProject[key] = clone(authorizedDepartment[key]); else delete authorizedProject[key];
  }
  return authorizedProject;
}

export function authorizeProjectState(current, incoming, user) {
  if (!isProjectScoped(user)) {
    if (!canWriteProjectState(user) || ['admin', 'planner'].includes(norm(user?.role))) {
      if (['admin', 'planner'].includes(norm(user?.role))) {
        reconcileHiddenBookings(current,incoming,user);
        assertDayPlanningChanges(current, incoming);
      }
      return incoming;
    }
    if (norm(user?.role) === 'afdelingsplanner') {
      try { return authorizeDepartmentState(current, incoming, user); }
      catch (error) { if (error?.code !== 'DEPARTMENT_SCOPE_FORBIDDEN') throw error; }
      try { return authorizeDepartmentAndProjectGrant(current, incoming, user); }
      catch (error) { if (error?.code !== 'DEPARTMENT_SCOPE_FORBIDDEN') throw error; }
    }
    return authorizeCompanyProjectGrant(current, incoming, user);
  }
  if (!canWriteProjectState(user)) deny('U heeft alleen leesrechten voor de gedeelde planning.');
  if (!object(incoming)) deny('Ongeldige projectplanning.');
  const before = projectStateView(current, user), p = policy(current, user), result = clone(current), changed = new Set();
  const writable = new Set(['projects', 'ganttV2', 'tasks', 'planningAssignments']);
  for (const key of Object.keys(incoming)) {
    if (TRANSIENT.has(key) || writable.has(key) || key === 'gantt') continue;
    if (!own(before, key) || !defaultsEquivalent(incoming[key], before[key])) deny('Bedrijfsinstellingen en overige gegevens zijn alleen leesbaar.');
  }
  if (incoming.projects !== undefined) {
    if (!object(incoming.projects) || Object.keys(incoming.projects).some(key => !['byId', 'order', 'deptHours','planboardFields'].includes(key)) || !object(incoming.projects.byId) || Object.keys(incoming.projects.byId).length !== p.projects.size || Object.keys(incoming.projects.byId).some(id => !p.projects.has(id))) deny('Projecten toevoegen of verwijderen vereist bedrijfsrechten.');
    if(!equal(incoming.projects.planboardFields,before.projects.planboardFields))deny('Gedeelde velddefinities vereisen bedrijfsbeheerrechten.');
    if (incoming.projects.order !== undefined && !equal(incoming.projects.order, before.projects.order)) deny('Projecten herschikken vereist bedrijfsrechten.');
    if (incoming.projects.deptHours !== undefined && !equal(incoming.projects.deptHours, before.projects.deptHours)) deny('Projecturen wijzigen vereist bedrijfsrechten.');
    for (const [id, project] of Object.entries(incoming.projects.byId)) {
      const old = before.projects.byId[id], fields = changedKeys(old, project);
      if (!fields.length) continue;
      if (!p.full(id, 3) || fields.some(field => !['name', 'nr', 'number', 'code', 'color', 'colorKey'].includes(field))) deny('Projectgegevens kunnen alleen door de projectbeheerder worden gewijzigd.');
      validateRecord(pick(project, PROJECT_FIELDS), PROJECT_FIELDS);
      result.projects.byId[id] = patched(current.projects.byId[id], old, project, fields);
    }
  }
  const resources = new Set(Object.keys(before.resources.byId));
  if (incoming.ganttV2 !== undefined) {
    if (!object(incoming.ganttV2) || !object(incoming.ganttV2.byProject) || Object.keys(incoming.ganttV2.byProject).some(id => !p.projects.has(id))) deny('Deze projectplanning is niet gedeeld.');
    for (const [id, model] of Object.entries(incoming.ganttV2.byProject)) {
      if (equal(model, before.ganttV2.byProject[id])) continue;
      const merged = mergeModel(current.ganttV2?.byProject?.[id], before.ganttV2.byProject[id], model, id, p, resources);
      if (!equal(merged, current.ganttV2?.byProject?.[id])) { result.ganttV2 ||= { byProject: {} }; result.ganttV2.byProject ||= {}; result.ganttV2.byProject[id] = merged; if (affectsPlanningCache(current.ganttV2?.byProject?.[id], merged)) changed.add(id); }
    }
  }
  if (incoming.tasks !== undefined) {
    if (!object(incoming.tasks) || !object(incoming.tasks.byProject) || Object.keys(incoming.tasks).some(key => key !== 'byProject') || Object.keys(incoming.tasks.byProject).some(id => !p.projects.has(id))) deny();
    for (const [id, pack] of Object.entries(incoming.tasks.byProject)) {
      if (equal(pack, before.tasks.byProject[id])) continue;
      result.tasks ||= { byProject: {} }; result.tasks.byProject ||= {};
      result.tasks.byProject[id] = mergeLegacyTasks(current.tasks?.byProject?.[id], before.tasks.byProject[id], pack, id, p, resources);
    }
  }
  if (incoming.planningAssignments !== undefined) result.planningAssignments = mergeAssignments(current.planningAssignments, before, incoming.planningAssignments, p, resources);
  refreshChangedProjects(result, changed);
  reconcileHiddenBookings(current,result,user);
  assertDayPlanningChanges(current, result);
  return result;
}
