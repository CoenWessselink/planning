import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_STATE_JSON } from '../../../functions/api/_shared.js';
import { onRequestGet as identity } from '../../../functions/api/identity.js';
import { onRequestGet as getState, onRequestPut as putState } from '../../../functions/api/state.js';
import { onRequestPut as putUser } from '../../../functions/api/users.js';
import { assertDayPlanningChanges } from '../../../functions/api/_validation.js';
import { authorizeProjectState, projectStateView } from '../../../functions/api/_project_scope.js';
import { createMigratedDb } from '../helpers/d1-sqlite.mjs';
import { makeContext, makeRequest, jsonBody } from '../helpers/context.mjs';
import { browserStoreHarness } from '../helpers/browser-store-vm.mjs';
const M = globalThis.CWS_DayPlanningModel, copy = value => structuredClone(value);
const EMPLOYEE = 'day-department@example.test';
const workIntervals = [{ start: '07:00', end: '12:00' }, { start: '12:30', end: '15:30' }];
function fixture() {
  const st = JSON.parse(DEFAULT_STATE_JSON);
  st.settings.tables.departments = [{ id: 'D1', name: 'Production', active: true }, { id: 'D2', name: 'Assembly', active: true }];
  st.settings.tables.employees = [];
  st.departments = { order: ['D1', 'D2'], byId: Object.fromEntries(st.settings.tables.departments.map(row => [row.id, copy(row)])) };
  st.projects = { order: ['P1', 'P2'], byId: { P1: { id: 'P1', name: 'Shared project' }, P2: { id: 'P2', name: 'PRIVATE PROJECT' } }, deptHours: [] };
  const res = [{ id: 'Jan', type: 'employee', dept: 'D1', daily: 8 }, { id: 'Piet', type: 'employee', dept: 'D1', daily: 8 }, { id: 'Foreign', type: 'machine', dept: 'D2' }, { id: 'LB1', type: 'machine', dept: 'D1' }, { id: 'LB2', type: 'machine', dept: 'D1', maintenance: [{ date: '2026-12-07', startTime: '10:00', endTime: '12:00', label: 'PRIVATE REPAIR COMMENT' }] }, { id: 'Pool', type: 'tool', dept: 'D1', planningMode: 'pool', quantity: 6 }].map(row => ({ name: row.id, planningMode: 'unique', quantity: 1, workIntervals: copy(workIntervals), ...row }));
  st.resources = { order: res.map(row => row.id), byId: Object.fromEntries(res.map(row => [row.id, row])) };
  st.ganttV2.byProject = { P1: { rows: [{ id: 'T1', name: 'Weld', type: 'task', department: 'D1', hours: 6, manualHours: 6, hoursMode: 'manual' }], sched: { T1: { start: '2026-12-07', end: '2026-12-08' } } } };
  st.gantt.sourcesByDay = { '2026-12-07': { D1: [{ projectId: 'P1', taskId: 'T1', taskName: 'Weld', hours: 6 }] } };
  st.planningAssignments = [M.normalize({ id: 'A1', dayPlanningVersion: 1, projectId: 'P1', ganttTaskId: 'T1', title: 'Weld', departmentId: 'D1', date: '2026-12-07', startTime: '09:00', endTime: '12:00', hours: 6, requiredPeople: 2, employeeIds: ['Jan'], resourceBookings: [{ resourceId: 'LB1', quantity: 1 }], requirements: [{ id: 'Drawing', type: 'drawing', label: 'Drawing revision A', status: 'ready' }], source: 'manual', sourceAssignmentId: 'gantt_2026-12-07_D1_P1_T1', sourceDate: '2026-12-07', sourceDepartmentId: 'D1', sourceProjectId: 'P1', sourceTaskId: 'T1', sourceHours: 6, hoursSource: 'gantt-override' }), M.normalize({ id: 'A2', dayPlanningVersion: 1, projectId: 'P2', departmentId: 'D1', date: '2026-12-07', startTime: '13:00', endTime: '14:00', title: 'PRIVATE ASSIGNMENT', hours: 1, requiredPeople: 1, employeeIds: ['Jan'], resourceBookings: [{ resourceId: 'LB1', quantity: 1 }], hoursSource: 'manual-assignment' })];
  return st;
}
const request = (db, path, options = {}) => makeContext(db, makeRequest('http://127.0.0.1' + path, options));
const save = (db, state, version, email) => putState(request(db, '/api/state', { method: 'PUT', ...(email ? { email } : {}), body: { state, baseVersion: version } }));
const read = db => getState(request(db, '/api/state?payload=raw-state')).then(jsonBody);
async function setup(t) { const db = createMigratedDb(); t.after(() => db.close()); await identity(request(db, '/api/identity')); const response = await save(db, fixture(), 1); assert.equal(response.status, 200, await response.clone().text()); return { db, state: await read(db), version: 2 }; }

test('historic Gantt text survives availability edits and unlocking without accepting new unknown links', () => {
  const state = fixture(), old = state.planningAssignments[0];
  state.ganttV2.byProject.P1.rows[0].resourceId = 'Werkplaats ploeg';
  old.employeeIds.push('Werkplaats ploeg'); old.locked = true;
  const availability = copy(state); availability.resources.byId.Piet.daily = 7;
  assert.doesNotThrow(() => assertDayPlanningChanges(state, availability));
  const unlock = copy(state);
  unlock.planningAssignments[0] = { ...M.normalizeStored(state, old), locked: false };
  assert.doesNotThrow(() => assertDayPlanningChanges(state, unlock));
  const altered = copy(unlock); altered.planningAssignments[0].hours = 0.8;
  assert.throws(() => assertDayPlanningChanges(state, altered), e => e.code === 'DAY_PLANNING_LOCKED');
  const unknown = copy(unlock); unknown.planningAssignments[0].employeeIds.push('Andere ploeg');
  assert.throws(() => assertDayPlanningChanges(unlock, unknown), e => e.code === 'DAY_PLANNING_CONFLICT');
});

test('a decimal-hour draft without times or resources saves and reloads on a non-working day', async t => {
  const { db, state, version } = await setup(t), next = copy(state);
  next.planningAssignments.push(M.normalize({ id: 'DRAFT', dayPlanningVersion: 1, projectId: 'P1', departmentId: 'D1', title: 'Resterende vraag', date: '2026-12-12', hours: 0.8, requiredPeople: 1, actualHours: 0.13, remainingHours: 0.67 }));
  const result = await save(db, next, version);
  assert.equal(result.status, 200, await result.clone().text());
  const stored = (await read(db)).planningAssignments.find(row => row.id === 'DRAFT');
  assert.equal(stored.hours, 0.8); assert.equal(stored.actualHours, 0.13); assert.equal(stored.remainingHours, 0.67);
  assert.equal(stored.releaseStatus, 'concept'); assert.deepEqual(stored.employeeIds, []); assert.equal(stored.startTime, '');
});

test('real state API persists day packages and quantity resources; reload preserves release and actuals', async t => {
  const { db, state, version } = await setup(t), next = copy(state);
  Object.assign(next.planningAssignments[0], { employeeIds: ['Jan', 'Piet'], releaseStatus: 'released', actualHours: 2, remainingHours: 4 });
  const response = await save(db, next, version); assert.equal(response.status, 200, await response.clone().text());
  const stored = await read(db), row = stored.planningAssignments[0]; assert.equal(row.requiredPeople, 2); assert.equal(row.releaseStatus, 'released'); assert.equal(row.actualHours, 2); assert.equal(row.remainingHours, 4); assert.deepEqual(row.resourceBookings, [{ resourceId: 'LB1', quantity: 1 }]); assert.equal(stored.resources.byId.Pool.quantity, 6);
  assert.equal(M.list(stored).reduce((sum, item) => sum + item.hours, 0), 7);
});
test('server rejects hidden overlapping reservations, maintenance and incomplete release atomically', async t => {
  const { db, state, version } = await setup(t);
  const changes = [next => { next.planningAssignments[0].startTime = '11:00'; next.planningAssignments[0].endTime = '14:00'; }, next => { next.planningAssignments[0].resourceBookings = [{ resourceId: 'LB2', quantity: 1 }]; }, next => { next.planningAssignments[0].releaseStatus = 'released'; }];
  for (const change of changes) { const next = copy(state); change(next); const response = await save(db, next, version); assert.equal(response.status, 409, await response.clone().text()); assert.equal((await jsonBody(response)).code, 'DAY_PLANNING_CONFLICT'); }
  assert.deepEqual(await read(db), state);
});
test('department hours bound a daily-only draft, without granting release or changing existing days', async t => {
  const {db, state, version} = await setup(t), date='2026-12-08';
  const next=globalThis.CWSPlanningCalendarModel.apply(state, {
    kind:'department', id:'D1',
    config:{rules:[{start:date,end:date,mode:'interval',intervals:[{start:'10:00',end:'12:00'}]}]}
  });
  delete next.resources.byId.Piet.workIntervals;
  const row=M.normalize({id:'B',dayPlanningVersion:1,projectId:'P1',departmentId:'D1',title:'Assembly',
    employeeIds:['Piet'],requiredPeople:1,date,hours:1,startTime:'13:00',endTime:'14:00'});
  next.planningAssignments.push(row);
  const rejected=async (input,base,code)=>{
    const response=await save(db,input,base),body=await jsonBody(response);
    assert.equal(response.status,409,JSON.stringify(body));
    assert.equal(body.code,'DAY_PLANNING_CONFLICT');
    assert.ok(body.details.errors.some(issue=>issue.code===code),JSON.stringify(body));
  };
  await rejected(next,version,'OUTSIDE_ROSTER');
  assert.deepEqual(await read(db),state);
  Object.assign(row,{startTime:'10:00',endTime:'11:00',releaseStatus:'released'});
  await rejected(next,version,'ROSTER_TIMES_UNKNOWN');
  row.releaseStatus='concept';
  const accepted=await save(db,next,version);
  assert.equal(accepted.status,200,await accepted.clone().text());
  const stored=await read(db);
  assert.equal(stored.planningAssignments.find(item=>item.id==='B').startTime,'10:00');
  const unavailable=copy(stored);
  unavailable.resources.byId.Piet.absences=[{date,startTime:'10:00',endTime:'12:00'}];
  await rejected(unavailable,version+1,'RESOURCE_BLOCKED');
  assert.deepEqual(await read(db),stored);
});
test('invalid resource quantities and embedded requirements fail before persistence', async t => {
  const { db, state, version } = await setup(t);
  for (const mutate of [s => s.planningAssignments[0].resourceBookings[0].quantity = -1, s => s.planningAssignments[0].resourceBookings.push(copy(s.planningAssignments[0].resourceBookings[0])), s => s.planningAssignments[0].requirements[0].url = 'javascript:alert(1)', s => s.resources.byId.Pool.quantity = -3]) {
    const next = copy(state); mutate(next); const response = await save(db, next, version); assert.equal(response.status, 400, await response.clone().text());
  }
  assert.deepEqual(await read(db), state);
});
test('department scope checks new resourceBookings as strictly as legacy resource links', async t => {
  const { db, state, version } = await setup(t);
  const provision = await putUser(request(db, '/api/users', { method: 'PUT', body: { email: EMPLOYEE, displayName: 'Department planner', role: 'afdelingsplanner', departmentIds: ['D1'] } })); assert.equal(provision.status, 200);
  const next = copy(state); next.planningAssignments[0].resourceBookings = [{ resourceId: 'Foreign', quantity: 1 }];
  const denied = await save(db, next, version, EMPLOYEE); assert.equal(denied.status, 403, await denied.clone().text());
  const allowed = copy(state); allowed.planningAssignments[0].employeeIds.push('Piet');
  const response = await save(db, allowed, version, EMPLOYEE); assert.equal(response.status, 200, await response.clone().text());
  assert.deepEqual((await read(db)).planningAssignments[0].employeeIds, ['Jan', 'Piet']);
});
test('locked canonical package cannot be moved, deleted, or have its source rewritten through API', async t => {
  const { db, state, version } = await setup(t), locked = copy(state); locked.planningAssignments[0].locked = true;
  assert.equal((await save(db, locked, version)).status, 200);
  for (const change of [s => s.planningAssignments[0].date = '2026-12-08', s => s.planningAssignments.splice(0, 1), s => s.planningAssignments[0].sourceHours = 2]) { const next = copy(locked); change(next); const response = await save(db, next, 3); assert.equal(response.status, 409, await response.clone().text()); }
});
test('server preserves project and source activity identity of unlocked existing work', async t => {
  const { db, state, version } = await setup(t);
  for (const change of [s => s.planningAssignments[0].projectId = 'P2', s => s.planningAssignments[0].ganttTaskId = 'OtherActivity']) {
    const next = copy(state); change(next); const response = await save(db, next, version);
    assert.equal(response.status, 409, await response.clone().text());
    assert.equal((await jsonBody(response)).code, 'DAY_PLANNING_SOURCE_CHANGED');
  }
  assert.deepEqual(await read(db), state);
});
test('real Gantt store reconciliation persists a coherent source move and rejects forged or stale provenance', async t => {
  const initial = fixture(); initial.ganttV2.byProject.P1.sched.T1.end = '2026-12-07';
  Object.assign(initial.planningAssignments[0], { actualHours: 2, remainingHours: 4 });
  initial.planningAssignments = initial.planningAssignments.map(row => M.materialize(initial, row));
  const { CWS } = await browserStoreHarness(initial), plain = value => JSON.parse(JSON.stringify(value));
  const db = createMigratedDb(); t.after(() => db.close()); await identity(request(db, '/api/identity'));
  const before = plain(CWS.getState()); let response = await save(db, before, 1);
  assert.equal(response.status, 200, await response.clone().text());
  const model = CWS.gantt.getProjectGantt('P1'); model.sched.T1 = { start: '2026-12-08', end: '2026-12-08', workdays: 1, explicitRange: true };
  const result = CWS.gantt.saveProjectGantt('P1', model, { action: 'gantt_task_moved', rowId: 'T1' });
  assert.equal(result.ok, true, JSON.stringify(result.errors));
  const moved = plain(CWS.getState()), original = before.planningAssignments[0], item = moved.planningAssignments[0];
  assert.equal(item.sourceDate, '2026-12-08'); assert.equal(item.sourceHours, 6);
  assert.equal(item.sourceAssignmentId, 'gantt_2026-12-08_D1_P1_T1');
  for (const field of [...M.PLAN_FIELDS, 'actualHours', 'remainingHours', 'requirements', 'releaseStatus']) assert.deepEqual(item[field], original[field], `source move preserves execution ${field}`);
  for (const tamper of [
    state => { state.planningAssignments[0].sourceDate = '2026-12-09'; state.planningAssignments[0].sourceAssignmentId = 'gantt_2026-12-09_D1_P1_T1'; },
    state => { state.planningAssignments[0].sourceHours = 999; state.gantt.sourcesByDay['2026-12-08'].D1[0].hours = 999; },
    state => { for (const field of M.ORIGIN_FIELDS) state.planningAssignments[0][field] = original[field]; }
  ]) {
    const invalid = copy(moved); tamper(invalid); response = await save(db, invalid, 2);
    assert.equal(response.status, 409, await response.clone().text()); assert.equal((await jsonBody(response)).code, 'DAY_PLANNING_SOURCE_CHANGED');
  }
  assert.equal((await read(db)).planningAssignments[0].sourceDate, '2026-12-07');
  response = await save(db, moved, 2); assert.equal(response.status, 200, await response.clone().text());
  let stored = await read(db); assert.deepEqual(stored.planningAssignments[0], item);
  assert.equal(M.list(stored).reduce((sum, row) => sum + row.hours, 0), 7);
  assert.equal(CWS.gantt.dailyFacts(stored).reduce((sum, row) => sum + row.hours, 0), 7);
  const changedDepartment = CWS.gantt.getProjectGantt('P1'); changedDepartment.rows.find(row => row.id === 'T1').department = 'D2';
  assert.equal(CWS.gantt.saveProjectGantt('P1', changedDepartment).ok, true);
  response = await save(db, plain(CWS.getState()), 3); assert.equal(response.status, 200, await response.clone().text());
  stored = await read(db); assert.equal(stored.planningAssignments[0].sourceDepartmentId, 'D2'); assert.equal(stored.planningAssignments[0].departmentId, 'D1');
  const resized = CWS.gantt.getProjectGantt('P1'); resized.sched.T1.end = '2026-12-09'; resized.sched.T1.workdays = 2;
  assert.equal(CWS.gantt.saveProjectGantt('P1', resized, { action: 'gantt_task_resized' }).ok, true);
  response = await save(db, plain(CWS.getState()), 4); assert.equal(response.status, 200, await response.clone().text());
  stored = await read(db); assert.equal(stored.planningAssignments[0].sourceHours, 3); assert.equal(stored.planningAssignments[0].hours, 6);
  assert.equal(M.list(stored).reduce((sum, row) => sum + row.hours, 0), 10);
  assert.equal(CWS.gantt.dailyFacts(stored).reduce((sum, row) => sum + row.hours, 0), 10);
});
test('server scopes honor a native employee department edit over a stale department alias', async t => {
  const { db, state, version } = await setup(t), updated = copy(state);
  updated.settings.tables.employees = [{ id: 'Piet', name: 'Piet', dept: 'D2', departmentId: 'D1', active: true }];
  assert.equal((await save(db, updated, version)).status, 200);
  const provision = await putUser(request(db, '/api/users', { method: 'PUT', body: { email: EMPLOYEE, displayName: 'Department planner', role: 'afdelingsplanner', departmentIds: ['D1'] } })); assert.equal(provision.status, 200);
  const next = copy(updated); next.planningAssignments[0].employeeIds.push('Piet');
  assert.equal((await save(db, next, 3, EMPLOYEE)).status, 403);
  const user = { email: 'guest@example.test', role: 'viewer', accessScope: 'projects', projectGrants: [{ projectId: 'P1', role: 'planner', scopeKind: 'project', departmentIds: [], active: true }] };
  assert.equal(projectStateView(updated, user).resources.byId.Piet, undefined);
});
test('project guest gets day details and safe availability but cannot reserve foreign resources', () => {
  const state = fixture(), user = { email: 'guest@example.test', role: 'viewer', accessScope: 'projects', projectGrants: [{ projectId: 'P1', role: 'planner', scopeKind: 'project', departmentIds: [], active: true }] }, view = projectStateView(state, user);
  assert.equal(view.planningAssignments.length, 1); assert.equal(view.planningAssignments[0].requiredPeople, 2); assert.equal(view.planningAssignments[0].resourceBookings[0].resourceId, 'LB1'); assert.equal(view.resources.byId.Pool.quantity, 6);
  assert.ok(view.resourceAvailability.some(row => row.resourceId === 'Jan' && row.startTime === '13:00' && row.endTime === '14:00'));
  assert.ok(!JSON.stringify(view).includes('PRIVATE')); assert.ok(!view.resources.byId.Foreign);
  const next = copy(view); next.planningAssignments[0].employeeIds.push('Piet'); const merged = authorizeProjectState(state, next, user); assert.deepEqual(merged.planningAssignments[0].employeeIds, ['Jan', 'Piet']); assert.equal(merged.planningAssignments[1].title, 'PRIVATE ASSIGNMENT');
  const attack = copy(view); attack.planningAssignments[0].resourceBookings = [{ resourceId: 'Foreign', quantity: 1 }]; assert.throws(() => authorizeProjectState(state, attack, user), error => error.code === 'PROJECT_SCOPE_FORBIDDEN');
});

test('release requires current staff certificates and a rejected change preserves the saved job', async t => {
  const { db, state, version } = await setup(t);
  const next = copy(state);
  const job = next.planningAssignments[0];
  job.employeeIds = ['Jan', 'Piet'];
  job.releaseStatus = 'released';
  job.requirements.push({ id: 'Cert', type: 'certificate', label: 'Toegang', critical: true, status: 'pending' });
  next.resources.byId.Jan.planningCertificates = [{ name: 'Toegang', validUntil: job.date }];
  next.resources.byId.Piet.planningCertificates = [{ name: 'Toegang', validUntil: '2026-12-06' }];
  const rejected = await save(db, next, version);
  assert.equal(rejected.status, 409, await rejected.clone().text());
  assert.deepEqual(await read(db), state);
  next.resources.byId.Piet.planningCertificates[0].validUntil = '2027-01-01';
  const accepted = await save(db, next, version);
  assert.equal(accepted.status, 200, await accepted.clone().text());
  assert.equal((await read(db)).planningAssignments[0].releaseStatus, 'released');
});

test('unassigned concept survives a reload, honours department access and counts once before and after assignment', async t => {
  const { db, state, version } = await setup(t);
  const draft = copy(state);
  Object.assign(draft.planningAssignments[0], {title:'', departmentId:'', employeeIds:['Jan','Piet']});
  const result = await save(db, draft, version);
  assert.equal(result.status, 200, await result.clone().text());
  const stored = await read(db);
  const item = M.list(stored).find(row=>row.id === 'A1');
  assert.equal(item.departmentId, '');
  assert.equal(item.title, '');
  assert.equal(item.releaseStatus, 'concept');
  const { CWS } = await browserStoreHarness(stored);
  const demand = source => CWS.gantt.dailyFacts(source).filter(row => row.projectId === 'P1').map(row => [row.dept, row.hours]);
  assert.deepEqual(Array.from(demand(stored)), [['',6]]);
  const provision = await putUser(request(db, '/api/users', { method:'PUT', body:{ email:EMPLOYEE, displayName:'Department planner', role:'afdelingsplanner', departmentIds:['D1'] } }));
  assert.equal(provision.status, 200);
  const release = copy(stored);
  release.planningAssignments[0].releaseStatus = 'released';
  const refused = await save(db, release, version+1);
  assert.equal(refused.status, 409);
  assert.match(await refused.text(), /DEPARTMENT_REQUIRED/);
  Object.assign(release.planningAssignments[0], {title:'Uitwerking',departmentId:'D1'});
  assert.equal((await save(db,release,version+1,EMPLOYEE)).status,403);
  assert.deepEqual(await read(db), stored);
  const released = await save(db,release,version+1);
  assert.equal(released.status, 200, await released.clone().text());
  assert.deepEqual(Array.from(demand(await read(db))), [['D1',6]]);
});

test('a project department grant does not inherit an unassigned draft from its Gantt source', () => {
  const state = fixture();
  const user = { email:'guest@example.test', role:'viewer', accessScope:'projects', projectGrants:[
    { projectId:'P1', role:'planner', scopeKind:'departments', departmentIds:['D1'], active:true }
  ] };
  const proposal = projectStateView(state,user);
  assert.equal(proposal.planningAssignments.length, 1);
  proposal.planningAssignments[0].departmentId = '';
  assert.throws(() => authorizeProjectState(state, proposal, user), error => error.code === 'PROJECT_SCOPE_FORBIDDEN');
  state.planningAssignments[0].departmentId = '';
  assert.equal(projectStateView(state,user).planningAssignments.length, 0);
  state.planningAssignments[0].department = 'Production';
  assert.equal(projectStateView(state,user).planningAssignments.length, 0);
  user.projectGrants[0].scopeKind = 'project';
  assert.equal(projectStateView(state,user).planningAssignments[0].id, 'A1');
});

test('state API preserves unknown demand through save and reload and requires estimate for release',async t=>{
 const {db,state,version}=await setup(t),next=copy(state);next.planningAssignments[0].hours=null;
 const saved=await save(db,next,version);assert.equal(saved.status,200,await saved.clone().text());const loaded=await read(db);assert.equal(loaded.planningAssignments[0].hours,null);assert.equal(loaded.projects.byId.P1.name,state.projects.byId.P1.name);assert.equal(loaded.ganttV2.byProject.P1.rows[0].manualHours,6);
 const metrics=M.metrics(loaded,M.list(loaded));assert.equal(metrics.requiredHours,null);assert.equal(metrics.unknownHoursCount,1);assert.equal(metrics.knownRequiredHours,1);
 const release=copy(loaded);release.planningAssignments[0].releaseStatus='released';const blocked=await save(db,release,version+1);assert.equal(blocked.status,409);assert.ok((await jsonBody(blocked)).details.errors.some(x=>x.code==='HOURS_UNKNOWN'));assert.equal((await read(db)).planningAssignments[0].releaseStatus,'concept');
});

test('project planner preserves unknown demand without gaining another project',()=>{
 const state=fixture(),user={email:'guest@example.test',role:'viewer',accessScope:'projects',projectGrants:[{projectId:'P1',role:'planner',scopeKind:'project',departmentIds:[],active:true}]},view=projectStateView(state,user);view.planningAssignments[0].hours=null;const next=authorizeProjectState(state,view,user);assert.equal(next.planningAssignments[0].hours,null);assert.deepEqual(next.planningAssignments[1],state.planningAssignments[1]);
});

test('server stores series scope atomically and rejects relabelled occurrence identity',async t=>{
 const {db,state,version}=await setup(t),sourceId=state.planningAssignments[0].id,created=M.createSeries(state,[sourceId],{operationId:'12345678-1234-1234-1234-123456789abc',interval:'7',count:3}),next=copy(state);assert.equal(M.applyToDraft(next,created.items).ok,true);let response=await save(db,next,version);assert.equal(response.status,200,await response.clone().text());let loaded=await read(db);const first=created.items[0].id,exception=M.shift(loaded.planningAssignments.find(x=>x.id===created.items[1].id),{days:1});assert.equal(M.applyToDraft(loaded,[exception]).ok,true);response=await save(db,loaded,version+1);assert.equal(response.status,200,await response.clone().text());loaded=await read(db);const future=M.editSeries(loaded,first,{scope:'future',today:'2026-12-01',patch:{notes:'Future only'}});assert.equal(future.skipped[0].reason,'exception');assert.equal(M.applyToDraft(loaded,future.items).ok,true);response=await save(db,loaded,version+2);assert.equal(response.status,200,await response.clone().text());const forged=await read(db);forged.planningAssignments.find(x=>x.id===first).seriesOriginalDate='2026-12-30';response=await save(db,forged,version+3);assert.equal(response.status,409);assert.equal((await jsonBody(response)).code,'DAY_PLANNING_SOURCE_CHANGED');
});

test('archiving a used resource keeps unchanged reservations and effort but rejects new or moved inactive bookings',async t=>{
 const {db,state,version}=await setup(t),archived=copy(state);archived.resources.byId.Jan.active=false;let response=await save(db,archived,version);assert.equal(response.status,200,await response.clone().text());const loaded=await read(db);assert.deepEqual(loaded.planningAssignments,state.planningAssignments);assert.equal(M.metrics(loaded).assignedHours,M.metrics(state).assignedHours);
 for(const mutation of [s=>s.planningAssignments.push({...s.planningAssignments[1],id:'new-inactive',date:'2026-12-08'}),s=>{s.planningAssignments[1].date='2026-12-08';}]){const next=copy(loaded);mutation(next);response=await save(db,next,version+1);assert.equal(response.status,409,await response.clone().text());assert.equal((await read(db)).planningAssignments.length,2);}
});

test('team snapshots persist with original crew and machine names despite later team master changes',async t=>{
 const {db,state,version}=await setup(t);state.settings.datasets.teams={order:['crew'],byId:{crew:{name:'Montage A',employeeIds:['Jan'],resourceBookings:[{resourceId:'LB1',quantity:1}]}}};state.planningAssignments[0]=globalThis.CWSPlanboardTeams.attach(state,state.planningAssignments[0],'crew');let response=await save(db,state,version);assert.equal(response.status,200,await response.clone().text());const loaded=await read(db),changed=copy(loaded);changed.settings.datasets.teams.byId.crew.name='Andere ploeg';changed.settings.datasets.teams.byId.crew.employeeIds=['Piet'];response=await save(db,changed,version+1);assert.equal(response.status,200,await response.clone().text());const reread=await read(db);assert.equal(reread.planningAssignments[0].teamSnapshots[0].name,'Montage A');assert.deepEqual(reread.planningAssignments[0].employeeIds,['Jan']);const forged=copy(reread);forged.planningAssignments[0].teamSnapshots[0].name='Forged';response=await save(db,forged,version+2);assert.equal(response.status,409);assert.equal((await jsonBody(response)).code,'TEAM_SNAPSHOT_INVALID');
});

test('night relief saves both days atomically and rejects a forged active night binding on the morning crew',async t=>{
  const {db,state,version}=await setup(t),night=['A','B'],morning=['C','D'];
  for(const id of night.concat(morning)){
    state.resources.byId[id]={id,name:id,dept:'D1',type:'employee',active:true,ma:2,di:6,
      workIntervals:{ma:[{start:'22:00',end:'24:00'}],di:[{start:'00:00',end:'06:00'}]}};
    state.resources.order.push(id);
  }
  state.settings.datasets.teams={order:['NIGHT','MORNING'],byId:{
    NIGHT:{name:'Montage nacht',employeeIds:night},MORNING:{name:'Montage ochtend',employeeIds:morning}
  }};
  const item=globalThis.CWSPlanboardTeams.attach(state,M.normalize({
    id:'SHIFT',dayPlanningVersion:1,projectId:'P1',departmentId:'D1',title:'Montage',
    date:'2026-12-07',startTime:'22:00',endTime:'06:00',hours:16,requiredPeople:2,
    source:'manual',hoursSource:'manual-assignment',releaseStatus:'released'
  }),'NIGHT');
  state.planningAssignments.push(...M.splitNightShift(state,item,morning,{reliefTeamId:'MORNING'}));
  const forged=copy(state);
  forged.planningAssignments.at(-1).teamIds=['NIGHT'];
  const refused=await save(db,forged,version);
  assert.equal(refused.status,409,await refused.clone().text());
  assert.equal((await jsonBody(refused)).code,'TEAM_SNAPSHOT_INVALID');
  assert.equal((await read(db)).planningAssignments.length,2);
  const saved=await save(db,state,version);
  assert.equal(saved.status,200,await saved.clone().text());
  const loaded=await read(db),[first,second]=loaded.planningAssignments.slice(-2);
  assert.deepEqual([first.teamIds,second.teamIds],[['NIGHT'],['MORNING']]);
  assert.deepEqual([first.employeeIds,second.employeeIds],[night,morning]);
  assert.deepEqual([first.hours,second.hours],[4,12]);
  assert.equal(second.carriedFromId,first.id);
  assert.deepEqual(second.teamSnapshots,[...first.teamSnapshots,globalThis.CWSPlanboardTeams.capture(loaded,'MORNING')]);
});

test('typed resource staffing needs persist and invalid type or unit cannot change a saved booking',async t=>{
 const {db,state,version}=await setup(t);state.resources.byId.LB1.unit='stuk';state.planningAssignments[0].resourceRequirements=[{id:'crane-needed',type:'machine',resourceId:'LB1',quantity:1,unit:'stuk',startTime:'09:00',endTime:'12:00'}];let response=await save(db,state,version);assert.equal(response.status,200,await response.clone().text());const loaded=await read(db);assert.deepEqual(loaded.planningAssignments[0].resourceRequirements,state.planningAssignments[0].resourceRequirements);
 for(const patch of [{type:'tool'},{unit:'kg'},{resourceId:'UNKNOWN'}]){const bad=copy(loaded);Object.assign(bad.planningAssignments[0].resourceRequirements[0],patch);response=await save(db,bad,version+1);assert.equal(response.status,409,await response.clone().text());assert.equal((await read(db)).planningAssignments[0].resourceRequirements[0].type,'machine');}
});

test('A20 rejects orphan days, forged intervals and partial moves, and preserves both records after a failed night edit',async t=>{
  const {db,state,version}=await setup(t);
  const item=M.normalize({id:'NIGHT8',projectId:'P1',departmentId:'D1',title:'Night shift',dayPlanningVersion:1,
    date:'2026-12-07',startTime:'22:00',endTime:'04:00',hours:6,employeeIds:[],resourceBookings:[]});
  state.planningAssignments.push(...M.splitNightShift(state,item));
  const created=await save(db,state,version);assert.equal(created.status,200,await created.text());
  const stored=await read(db);
  for(const change of [
    rows=>rows.pop(),
    rows=>delete rows.at(-1).nightShift,
    rows=>rows.at(-1).date='2026-12-09',
    rows=>rows.at(-2).endTime='23:30',
    rows=>rows.at(-1).nightShift.startDate='2026-12-06',
    rows=>rows.at(-1).status='geannuleerd',
    rows=>rows.at(-1).nightShift.extra=true,
    rows=>rows.at(-1).departmentId='D2',
    rows=>rows.at(-1).projectId='P2'
  ]){
    const draft=copy(stored);change(draft.planningAssignments);
    const rejected=await save(db,draft,version+1);
    assert.equal(rejected.status,409,await rejected.clone().text());
    assert.equal((await jsonBody(rejected)).code,'NIGHT_SHIFT_INVALID');
    assert.deepEqual(await read(db),stored);
  }
  const changed=M.changeNightShift(stored,'NIGHT8_nacht',{startDate:'2026-12-08',endDate:'2026-12-09',startTime:'21:00',endTime:'03:00'});
  assert.equal(M.applyToDraft(stored,changed).ok,true);
  const saved=await save(db,stored,version+1);assert.equal(saved.status,200,await saved.text());
  const actual=await read(db);
  assert.deepEqual(M.nightParts(actual,'NIGHT8').map(row=>[row.date,row.hours]),[['2026-12-08',3],['2026-12-09',3]]);
});

test('A22 team changes, resource rename and archive retain the original deployment and exact access and invitation records',async t=>{
  const {db,state,version}=await setup(t);
  const viewer=await putUser(request(db,'/api/users',{method:'PUT',body:{email:EMPLOYEE,role:'viewer',displayName:'Jan',active:true}}));
  assert.equal(viewer.status,200,await viewer.text());
  await db.prepare(`INSERT INTO cws_invitations(id,company_id,email,display_name,role,token_hash,expires_at,created_by)
     VALUES('test-invite-a22','internal','unregistered@example.test','Piet','viewer','fixture-a22','2099-12-30','admin@example.test')`).run();
  const access=async()=>{
    const result={};
    for(const table of ['app_users','app_user_departments','cws_memberships','cws_project_members','cws_board_participants',
      'cws_invitations','cws_board_invitations','cws_planning_shares','cws_planboard_deliveries','cws_service_mail']){
      const rows=(await db.prepare('SELECT * FROM '+table).all()).results;
      result[table]=rows.map(({last_seen_at,...authorization})=>authorization);
    }
    return result;
  };
  state.resources.byId.Jan.email=EMPLOYEE;
  state.resources.byId.Piet.email='unregistered@example.test';
  state.settings.datasets.teams={order:['INSTALL'],byId:{INSTALL:{name:'Montage A',employeeIds:['Jan'],resourceBookings:[{resourceId:'LB1',quantity:1}]}}};
  state.planningAssignments[0]=globalThis.CWSPlanboardTeams.attach(state,state.planningAssignments[0],'INSTALL');
  const before=await access();
  assert.ok(before.cws_invitations.some(row=>row.id==='test-invite-a22'&&row.status==='pending'));
  assert.ok(before.cws_memberships.some(row=>row.email===EMPLOYEE&&row.role==='viewer'));
  let v=version;
  const persist=async next=>{
    const response=await save(db,next,v++);assert.equal(response.status,200,await response.text());
    assert.deepEqual(await access(),before);
    return read(db);
  };
  const initial=await persist(state),bookings=copy(initial.planningAssignments),totals=M.metrics(initial);
  const replacement=copy(initial),crew=replacement.settings.datasets.teams.byId.INSTALL;
  Object.assign(crew,{name:'Montage B',employeeIds:['Piet'],resourceBookings:[{resourceId:'LB2',quantity:1}]});
  replacement.resources.byId.LB1.name='Lasbank vernieuwd';
  const afterChange=await persist(replacement);
  assert.deepEqual(afterChange.planningAssignments,bookings);
  afterChange.settings.datasets.teams.byId.INSTALL.active=false;
  afterChange.resources.byId.LB1.active=false;
  const archived=await persist(afterChange);
  assert.deepEqual(archived.planningAssignments,bookings);
  assert.equal(archived.planningAssignments[0].teamSnapshots[0].name,'Montage A');
  assert.deepEqual(archived.planningAssignments[0].employeeIds,['Jan']);
  assert.deepEqual(archived.planningAssignments[0].resourceBookings,[{resourceId:'LB1',quantity:1}]);
  assert.equal(M.metrics(archived).assignedHours,totals.assignedHours);
  assert.equal(M.metrics(archived).machineHours,totals.machineHours);
  assert.deepEqual(M.crews(archived),[]);
  assert.equal((await getState(request(db,'/api/state?payload=raw-state',{email:'unregistered@example.test'}))).status,403);
  assert.deepEqual(await access(),before);
});

test('A20 state API atomically shortens and re-extends a shift at midnight and refuses an orphan or a lost budget',async t=>{
  const {db,state,version}=await setup(t);
  const item=M.normalize({id:'MID',projectId:'P1',departmentId:'D1',title:'Night shift',dayPlanningVersion:1,
    date:'2026-12-31',startTime:'22:00',endTime:'04:00',hours:6,remainingHours:7.5,
    staffPlan:{travelHours:0.25,setupHours:0.5,overtimeHours:3}});
  state.planningAssignments.push(...M.splitNightShift(state,item));
  const created=await save(db,state,version);assert.equal(created.status,200,await created.text());
  const original=await read(db),next=copy(original);
  const rows=M.changeNightShift(next,'MID_nacht',{endTime:'00:00'});
  assert.equal(M.applyToDraft(next,rows,{removeIds:['MID_nacht']}).ok,true);
  for(const patch of [{hours:2},{remainingHours:2.5},{staffPlan:{travelHours:0.5}},{nightShift:{...rows[0].nightShift,endTime:'04:00'}}]){
    const bad=copy(next);Object.assign(bad.planningAssignments.at(-1),patch);
    const rejected=await save(db,bad,version+1);
    assert.equal(rejected.status,409,await rejected.clone().text());
    assert.equal((await jsonBody(rejected)).code,'NIGHT_SHIFT_INVALID');
    assert.deepEqual(await read(db),original);
  }
  const viewer=await putUser(request(db,'/api/users',{method:'PUT',body:{email:EMPLOYEE,role:'viewer',displayName:'Viewer',active:true}}));
  assert.equal(viewer.status,200);
  assert.equal((await save(db,next,version+1,EMPLOYEE)).status,403);
  const saved=await save(db,next,version+1);
  assert.equal(saved.status,200,await saved.clone().text());
  const short=await read(db);
  assert.deepEqual(short.planningAssignments.filter(row=>row.nightShift).map(row=>[row.id,row.hours,row.remainingHours,row.staffPlan]),[['MID',6,7.5,item.staffPlan]]);
  const long=M.changeNightShift(short,'MID',{endTime:'04:00'});
  assert.equal(M.applyToDraft(short,long).ok,true);
  const reopened=await save(db,short,version+2);
  assert.equal(reopened.status,200,await reopened.clone().text());
  const after=await read(db);
  assert.deepEqual(M.nightParts(after,'MID_nacht').map(row=>[row.id,row.date,row.hours,row.remainingHours]),[
    ['MID','2026-12-31',2,2.5],['MID_nacht','2027-01-01',4,5]]);
  assert.deepEqual(after.planningAssignments.slice(0,-2),original.planningAssignments.slice(0,-2));
});

test('H08 booking breaks persist only within a valid slot, honour project boundaries and protected work',async t=>{
  const {db,state,version}=await setup(t);
  const next=copy(state),first=next.planningAssignments[0];
  Object.assign(first,{bookingMode:'fixed-times',breakOffsetMinutes:60,breakDurationMinutes:30});
  for(const patch of [{breakOffsetMinutes:-1},{breakDurationMinutes:121},{breakDurationMinutes:'10'},
    {breakDurationMinutes:0},{breakOffsetMinutes:0.5},{startTime:'',endTime:''}]){
    const bad=copy(next);Object.assign(bad.planningAssignments[0],patch);
    const refusal=await save(db,bad,version);
    assert.equal(refusal.status,400,await refusal.clone().text());
    assert.deepEqual(await read(db),state);
  }
  const saved=await save(db,next,version);assert.equal(saved.status,200,await saved.clone().text());
  const loaded=await read(db),user={email:'guest@example.test',role:'viewer',accessScope:'projects',
    projectGrants:[{projectId:'P1',role:'planner',scopeKind:'project',departmentIds:[],active:true}]};
  const limited=projectStateView(loaded,user);
  assert.equal(limited.planningAssignments.length,1);assert.equal(M.assignedHours(limited,limited.planningAssignments[0]),2.5);
  limited.planningAssignments[0].breakDurationMinutes=15;
  const changed=authorizeProjectState(loaded,limited,user);
  assert.equal(M.assignedHours(changed,changed.planningAssignments[0]),2.75);
  assert.deepEqual(changed.planningAssignments[1],loaded.planningAssignments[1]);
  loaded.planningAssignments[0].locked=true;
  const denied=copy(loaded);denied.planningAssignments[0].breakDurationMinutes=15;
  assert.throws(()=>assertDayPlanningChanges(loaded,denied),error=>error.code==='DAY_PLANNING_LOCKED');
});

test('scoped calendars keep legacy leave and maintenance bounds without exposing private fields', () => {
  const state = fixture(), user = { email:'guest@example.test', accessScope:'projects', role:'viewer',
    projectGrants:[{ projectId:'P1', scopeKind:'project', role:'planner', active:true }] };
  const date = '2026-12-08', endDate = '2026-12-09', hidden = 'Niet beschikbaar';
  state.settings.planningCalendars = { departments:{ D1:{ intervals:[{ start:'10:00', end:'12:00' }] } } };
  const {Piet,LB1,Foreign} = state.resources.byId;
  delete Piet.workIntervals;
  Piet.absences = [{ from:date, to:endDate, start:'10:00', end:'11:00', label:'PRIVATE leave', reason:'PRIVATE reason' }];
  LB1.maintenance = [{ date, start:'10:00', end:'12:00', label:'PRIVATE repair' },
    { date:endDate, startTime:'11:00', endTime:'24:00', start:'07:00', end:'08:00' }];
  Foreign.maintenance = [{ from:date, to:endDate, start:'01:00', end:'12:00' }];
  const before = copy(state), view = projectStateView(state, user);
  assert.deepEqual(view.resources.byId.Piet.absences, [{startDate:date, endDate, startTime:'10:00', endTime:'11:00', label:hidden}]);
  assert.deepEqual(view.resources.byId.LB1.maintenance, [{date,startTime:'10:00',endTime:'12:00',label:hidden},
    {date:endDate,startTime:'11:00',endTime:'24:00',label:hidden}]);
  for (const [id,day,hours] of [['Piet',date,1],['Piet',endDate,1],['LB1',date,0],['LB1',endDate,1]]) {
    assert.equal(M.availability(state,id,day).hours, hours);
    assert.equal(M.availability(view,id,day).hours, hours);
  }
  assert.equal(view.resources.byId.Foreign,undefined);
  assert.equal(JSON.stringify(view).includes('PRIVATE'),false);
  assert.deepEqual(state,before);
  Piet.absences = [{from:'2026-02-31',to:'PRIVATE date',start:'25:00',end:'24:01'},
    {date,start:['10:00'],end:'11:00'}, {date,start:'09:00',end:'PRIVATE'}, {from:[date],start:'10:00',end:'11:00'}];
  const invalid = projectStateView(state,user).resources.byId.Piet.absences;
  assert.deepEqual(invalid, [{label:hidden},{date,label:hidden},{date,label:hidden},{label:hidden}]);
});
