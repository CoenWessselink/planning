import assert from 'node:assert/strict';
import test from 'node:test';
import { DEFAULT_STATE_JSON } from '../../../functions/api/_shared.js';
import { provisionCompany, scopedDatabase } from '../../../functions/api/_tenancy.js';
import { projectStateView, authorizeProjectState, canWriteProjectState } from '../../../functions/api/_project_scope.js';
import { onRequestGet as getState, onRequestPut as putState } from '../../../functions/api/state.js';
import { writeStateCAS, readActiveState, sha256Hex } from '../../../functions/api/_state_storage.js';
import { createMigratedDb } from '../helpers/d1-sqlite.mjs';
import { makeContext, makeRequest, jsonBody } from '../helpers/context.mjs';
import { browserStoreHarness } from '../helpers/browser-store-vm.mjs';

const OWNER = 'owner@example.test', GUEST = 'guest@example.test', OTHER = 'other@example.test', COMPANY = 'scope-company';
const copy = value => structuredClone(value);
function fixture() {
  const state = JSON.parse(DEFAULT_STATE_JSON);
  state.settings.tables.departments = [{ id: 'D1', name: 'Montage', active: true, costRate: 123 }, { id: 'D2', name: 'Productie', active: true, costRate: 456 }];
  state.departments = { order: ['D1', 'D2'], byId: Object.fromEntries(state.settings.tables.departments.map(row => [row.id, copy(row)])) };
  state.settings.tables.mail = [{ secret: 'SECRET-MAIL-TOKEN' }];
  state.settings.tables.employees = [{ id: 'R1', name: 'Eigen medewerker', email: GUEST, dept: 'D1', ma: 8, salary: 9000 }, { id: 'R2', name: 'Andere medewerker', email: OTHER, dept: 'D2', salary: 9500 }];
  state.projects = { order: ['P1', 'P2'], byId: {
    P1: { id: 'P1', name: 'Gedeelde planning', nr: '101', status: 'Ingepland', invoiceEmail: 'SECRET-INVOICE', price: 9999 },
    P2: { id: 'P2', name: 'SECRET-PROJECT', nr: '102', status: 'Ingepland' }
  }, deptHours: [{ projectId: 'P1', dept: 'D1', hours: 40 }, { projectId: 'P1', dept: 'D2', hours: 80 }, { projectId: 'P2', dept: 'D2', hours: 60 }] };
  state.resources = { order: ['R1', 'R2', 'R3'], byId: {
    R1: { id: 'R1', name: 'Eigen medewerker', type: 'employee', email: GUEST, dept: 'D1', salary: 9000 },
    R2: { id: 'R2', name: 'Andere medewerker', type: 'employee', email: OTHER, phone: 'SECRET-PHONE', dept: 'D2' },
    R3: { id: 'R3', name: 'Collega Montage', type: 'employee', email: 'colleague@example.test', dept: 'D1' }
  } };
  const row = (id, name, department, resourceId) => ({ id, name, type: 'task', level: 1, parent: 'F1', department, resourceId, progress: 0, status: 'Niet gestart', predecessor: '', hoursMode: 'auto', hoursSource: 'project-dept-hours', manualHours: 0, hours: 0 });
  state.ganttV2.byProject = {
    P1: { rows: [{ id: 'F1', name: 'Gedeelde fase', type: 'summary', level: 0, hours: 999, privateNote: 'SECRET-PHASE' }, row('T1', 'Eigen taak', 'Montage', 'R1'), row('T2', 'SECRET-DEPARTMENT-TASK', 'D2', 'R2'), row('T3', 'Andere montagetaak', 'D1', 'R3')],
      sched: { F1: { start: '2026-01-01', end: '2026-12-31', workdays: 200 }, T1: { start: '2026-12-01', end: '2026-12-02', workdays: 2 }, T2: { start: '2026-12-01', end: '2026-12-10', workdays: 8 }, T3: { start: '2026-12-03', end: '2026-12-04', workdays: 2 } },
      revisions: [{ snapshot: { secret: 'SECRET-REVISION' } }] },
    P2: { rows: [{ ...row('H1', 'SECRET-HIDDEN-TASK', 'D2', 'R2'), parent: '', level: 0 }], sched: { H1: { start: '2026-12-01', end: '2026-12-02', workdays: 2 } } }
  };
  state.tasks.byProject = {
    P1: { phases: [{ id: 'F1', name: 'Gedeelde fase', tasks: state.ganttV2.byProject.P1.rows.filter(row => row.type === 'task').map(copy) }] },
    P2: { phases: [{ id: 'HF', name: 'SECRET-PHASE-HIDDEN', tasks: state.ganttV2.byProject.P2.rows.map(copy) }] }
  };
  state.planningAssignments = [{ id: 'A1', projectId: 'P1', ganttTaskId: 'T1', departmentId: 'D1', title: 'Eigen toewijzing', date: '2026-12-02', hours: 2, employeeIds: ['R1'], notes: '', status: 'gepland', hoursSource: 'manual-assignment' },
    { id: 'A2', projectId: 'P2', departmentId: 'D2', title: 'SECRET-ASSIGNMENT', date: '2026-12-02', hours: 2, employeeIds: ['R2'] }];
  state.gantt.sourcesByDay = { '2026-12-01': { D1: [{ projectId: 'P1', taskId: 'T1', taskName: 'Eigen taak', hours: 20 }], D2: [{ projectId: 'P1', taskId: 'T2', taskName: 'SECRET-DEPARTMENT-TASK', hours: 10 }, { projectId: 'P2', taskId: 'H1', taskName: 'SECRET-HIDDEN-TASK', hours: 30 }] } };
  state.gantt.hoursByDay = { '2026-12-01': { D1: 20, D2: 47 }, '2020-01-01': { D2: 12 } }; // 7 unlinked historical hours must survive.
  state.capacity = { availabilityOverrides: { D2: { '2026-12-01': { hours: 8, note: '', updatedAt: '2026-12-01T00:00:00Z' } } } };
  state.projectTrash = { deleted: { name: 'SECRET-TRASH' } };
  state.auditLog = [{ actor: 'SECRET-AUDIT' }];
  return state;
}
function user(role = 'planner', scopeKind = 'project', extra = {}) {
  return { email: GUEST, role: 'viewer', accessScope: 'projects', companyName: 'Scope company', projectGrants: [{ projectId: 'P1', role, scopeKind, departmentIds: scopeKind === 'departments' ? ['D1'] : [], expiresAt: null }], ...extra };
}
test('project-scoped calendars retain real closures and own resource hours without exposing other department capacity or notes',()=>{
  const state=fixture(),account=user('planner','departments');state.settings.departmentCalendars={D1:{workweek:{2:false},hours:{2:999},overrides:{'2026-12-02':{nonWorking:true,hours:999,note:'SECRET-CALENDAR'}}},D2:{workweek:{1:false},hours:{1:12345},note:'SECRET-DEPARTMENT-CALENDAR'}};state.settings.tables.employees[0].calendar={overrides:{'2026-12-03':{hours:3,nonWorking:false,note:'SECRET-PERSONAL-CALENDAR'}}};
  const view=projectStateView(state,account);assert.deepEqual(Object.keys(view.settings.departmentCalendars),['D1']);assert.equal(view.settings.departmentCalendars.D1.hours,undefined);assert.deepEqual(view.settings.departmentCalendars.D1.overrides['2026-12-02'],{nonWorking:true});assert.deepEqual(view.resources.byId.R1.calendar.overrides['2026-12-03'],{hours:3,nonWorking:false});assert.ok(!JSON.stringify(view).includes('SECRET-CALENDAR'));assert.ok(!JSON.stringify(view).includes('SECRET-PERSONAL-CALENDAR'));assert.equal(globalThis.CWS_DayPlanningModel.availability(view,'R1','2026-12-01').hours,0);assert.equal(globalThis.CWS_DayPlanningModel.availability(view,'R1','2026-12-03').hours,3);
  const changed=copy(view);changed.settings.departmentCalendars.D1.workweek[2]=true;assert.throws(()=>authorizeProjectState(state,changed,account),error=>error.code==='PROJECT_SCOPE_FORBIDDEN');const merged=authorizeProjectState(state,view,account);assert.deepEqual(merged.settings.departmentCalendars,state.settings.departmentCalendars);
});
function request(db, path, { email = GUEST, company = COMPANY, method = 'GET', body } = {}) {
  return makeContext(db, makeRequest('http://127.0.0.1' + path, { email, method, body, headers: { Cookie: 'cws_company=' + company, 'X-CWS-Company': company } }));
}
async function setup(t, role = 'planner', scopeKind = 'project', large = false) {
  const db = createMigratedDb(); t.after(() => db.close());
  await provisionCompany(db, { id: COMPANY, name: 'Scope company', ownerEmail: OWNER, status: 'active' });
  await provisionCompany(db, { id: 'other-company', name: 'Other company', ownerEmail: OTHER, status: 'active' });
  await db.prepare("INSERT INTO cws_memberships(company_id,email,display_name,role,active,access_scope) VALUES(?,?,?,'viewer',1,'projects')").bind(COMPANY, GUEST, 'Guest').run();
  await db.prepare('INSERT INTO cws_project_members(company_id,project_id,email,display_name,role,scope_kind,department_ids_json,created_by,updated_by) VALUES(?,?,?,?,?,?,?,?,?)').bind(COMPANY, 'P1', GUEST, 'Guest', role, scopeKind, JSON.stringify(scopeKind === 'departments' ? ['D1'] : []), OWNER, OWNER).run();
  const state = fixture(); if (large) state.settings.secretPadding = 'SECRET-PADDING'.repeat(70_000);
  const saved = await writeStateCAS(scopedDatabase(db, COMPANY), { state, baseVersion: 1, email: OWNER });
  assert.equal(saved.ok, true);
  return { db, state: saved.state, version: saved.version };
}
async function load(db, path = '/api/state?payload=raw-state', options) { const response = await getState(request(db, path, options)); return { response, body: await jsonBody(response) }; }
async function save(db, state, version = 2) { return putState(request(db, '/api/state', { method: 'PUT', body: { state, baseVersion: version } })); }

test('project view is an explicit allowlist across primary, legacy, archive, revision and employee data', () => {
  const view = projectStateView(fixture(), user('viewer'));
  assert.equal(view.ui.lastApp, 'gantt');
  assert.deepEqual(view.projects.order, ['P1']);
  const json = JSON.stringify(view);
  for (const secret of ['SECRET-PROJECT', 'SECRET-HIDDEN-TASK', 'SECRET-REVISION', 'SECRET-MAIL-TOKEN', 'SECRET-INVOICE', 'SECRET-AUDIT', 'SECRET-TRASH', 'SECRET-PHONE', 'salary', 'costRate']) assert.ok(!json.includes(secret), secret);
  assert.equal(view.resources.byId.R1.email, GUEST);
  assert.equal(view.resources.byId.R2.email, undefined);
  assert.equal(view.gantt.hoursByDay['2026-12-01'].D2, 10);
  assert.equal(view.gantt.hoursByDay['2020-01-01'], undefined);
});
test('work stock projects only eligible items, source links and scalar custom values, while definitions remain read-only',()=>{
 const state=fixture();state.projects.planboardFields=[{id:'fNote',label:'Werkbon',kind:'free',binding:'work.action'}];
 state.projects.byId.P1.planWork={version:1,byId:{'T:P1:T1':{workStatus:'In behandeling',action:'Eigen actie',customFields:{fNote:'BON-100',private:'SECRET-UNDEFINED-FIELD'}},'W:OWN':{loose:true,title:'Eigen werk',departmentId:'D1',hours:4,ownerIds:['R1'],resourceIds:['R1'],customFields:{fNote:'BON-101'}},'W:HIDDEN':{loose:true,title:'SECRET-WORK',departmentId:'D2',hours:9,ownerIds:['R2'],resourceIds:['R2'],action:'SECRET-WORK-ACTION'},'T:P1:T2':{action:'SECRET-TASK-WORK'}}};
 state.projects.byId.P1.splitReceipt={secret:'SECRET-SPLIT-SNAPSHOT'};state.planningAssignments[0].workItemId='T:P1:T1';
 const account=user('planner','own'),view=projectStateView(state,account),json=JSON.stringify(view);
 assert.deepEqual(Object.keys(view.projects.byId.P1.planWork.byId),['T:P1:T1','W:OWN']);assert.equal(view.planningAssignments[0].workItemId,'T:P1:T1');assert.equal(view.projects.byId.P1.planWork.byId['T:P1:T1'].customFields.fNote,'BON-100');assert.deepEqual(view.projects.planboardFields,state.projects.planboardFields);
 for(const secret of ['SECRET-WORK','SECRET-TASK-WORK','SECRET-UNDEFINED-FIELD','SECRET-SPLIT-SNAPSHOT'])assert.ok(!json.includes(secret),secret);
 const changed=copy(view);changed.ganttV2.byProject.P1.rows.find(row=>row.id==='T1').name='Gewijzigd';const merged=authorizeProjectState(state,changed,account);assert.deepEqual(merged.projects.byId.P1.planWork,state.projects.byId.P1.planWork);assert.equal(merged.ganttV2.byProject.P1.rows.find(row=>row.id==='T1').name,'Gewijzigd');
 changed.projects.planboardFields[0].label='Onbevoegd';assert.throws(()=>authorizeProjectState(state,changed,account),error=>error.status===403);
});

test('a deleted planning disappears from the projected state and rejects edits even with a remaining grant', () => {
  for (const flag of ['deleted', 'deletedAt', 'isDeleted']) {
    const state = fixture(), oldView = projectStateView(state, user());
    state.projects.byId.P1[flag] = flag === 'deletedAt' ? '2026-03-01T00:00:00Z' : true;
    const view = projectStateView(state, user());
    assert.deepEqual(view.projects.order, []);
    assert.deepEqual(view.ganttV2.byProject, {});
    assert.deepEqual(view.tasks.byProject, {});
    assert.deepEqual(view.planningAssignments, []);
    assert.deepEqual(view.resources.order, []);
    assert.throws(() => authorizeProjectState(state, { ganttV2: oldView.ganttV2 }, user()), error => error.code === 'PROJECT_SCOPE_FORBIDDEN');
  }
});

test('disabling Gantt blocks direct project state reads and saves while company rights remain active', async t => {
  const { db, version } = await setup(t);
  const payload = (await load(db)).body;
  db.sqlite.prepare('UPDATE cws_companies SET module_ids_json=? WHERE id=?').run('["projecten","capaciteit"]', COMPANY);
  const denied = await load(db);
  assert.equal(denied.response.status, 403);
  assert.equal(denied.body.code, 'MODULE_NOT_AVAILABLE');
  assert.equal((await save(db, payload, version)).status, 403);
  assert.equal((await load(db, '/api/state', { email: OWNER })).response.status, 200);
});

test('Gantt guests cannot modify a capacity assignment through a direct state save', async t => {
  const { db, version } = await setup(t);
  const payload = (await load(db)).body;
  payload.planningAssignments[0].title = 'Aangepast via Capaciteit';
  const response = await save(db, payload, version);
  assert.equal(response.status, 403, await response.clone().text());
  assert.equal((await jsonBody(response)).code, 'MODULE_WRITE_FORBIDDEN');
  assert.equal((await readActiveState(scopedDatabase(db, COMPANY))).version, version);
});

test('department aliases and own assignments filter tasks; context summaries contain only visible dates', () => {
  const dept = projectStateView(fixture(), user('planner', 'departments'));
  assert.deepEqual(dept.ganttV2.byProject.P1.rows.map(row => row.id), ['F1', 'T1', 'T3']);
  assert.deepEqual(dept.ganttV2.byProject.P1.sched.F1, { start: '2026-12-01', end: '2026-12-04' });
  assert.equal(dept.ganttV2.byProject.P1.rows[0].hours, undefined);
  assert.ok(!JSON.stringify(dept).includes('SECRET-DEPARTMENT-TASK'));
  const ownView = projectStateView(fixture(), user('member', 'own'));
  assert.deepEqual(ownView.ganttV2.byProject.P1.rows.map(row => row.id), ['F1', 'T1']);
  assert.deepEqual(ownView.projects.deptHours, []);
  assert.equal(ownView.projects.byId.P1.needHours, undefined);
});

test('expired, malformed and absent grants never become company access', () => {
  for (const grants of [[], [{ projectId: 'P1', role: 'planner', scopeKind: 'project', expiresAt: '2020-01-01' }], [{ projectId: 'P1', role: 'admin', scopeKind: 'project' }], [{ projectId: 'P1', role: 'planner', scopeKind: '*' }]]) {
    const identity = user('planner', 'project', { projectGrants: grants });
    assert.deepEqual(projectStateView(fixture(), identity).projects.order, []);
    assert.equal(canWriteProjectState(identity), false);
  }
});

test('real HTTP GET projects large chunked source inline and denies direct chunk and cross-company retrieval', async t => {
  const { db } = await setup(t, 'viewer', 'departments', true);
  for (const path of ['/api/state?payload=raw-state&chunks=auto', '/api/state?payload=raw-state&manifest=1', '/api/state']) {
    const { response, body } = await load(db, path);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('x-cws-chunked'), '0');
    assert.equal(response.headers.get('x-cws-chunk-count'), '0');
    assert.equal(response.headers.get('x-cws-access-scope'), 'projects');
    assert.equal(response.headers.get('x-cws-version'), '2');
    const raw = path.includes('payload') ? JSON.stringify(body) : body.stateJson;
    assert.ok(!raw.includes('SECRET-PADDING'));
    assert.ok(!raw.includes('SECRET-PROJECT'));
    assert.equal(response.headers.get('x-cws-checksum'), await sha256Hex(raw));
    assert.equal(Number(response.headers.get('x-cws-bytes')), new TextEncoder().encode(raw).byteLength);
  }
  assert.equal((await load(db, '/api/state?chunkIndex=0&version=2')).response.status, 403);
  assert.equal((await load(db, '/api/state?payload=raw-state', { company: 'other-company' })).response.status, 403);
});

test('planner saves only its project and preserves all hidden canonical data, revisions and cache sources', async t => {
  const { db, state } = await setup(t);
  const { body: view } = await load(db);
  view.ganttV2.byProject.P1.sched.T1 = { start: '2026-12-02', end: '2026-12-03', workdays: 2 };
  const result = await save(db, view); assert.equal(result.status, 200, await result.clone().text());
  const stored = (await readActiveState(scopedDatabase(db, COMPANY))).state;
  assert.deepEqual(stored.projects.byId.P2, state.projects.byId.P2);
  assert.deepEqual(stored.ganttV2.byProject.P2, state.ganttV2.byProject.P2);
  assert.deepEqual(stored.tasks.byProject.P2, state.tasks.byProject.P2);
  assert.deepEqual(stored.ganttV2.byProject.P1.revisions, state.ganttV2.byProject.P1.revisions);
  assert.deepEqual(stored.settings, state.settings);
  assert.deepEqual(stored.gantt.sourcesByDay['2026-12-01'].D2.find(row => row.projectId === 'P2'), state.gantt.sourcesByDay['2026-12-01'].D2.find(row => row.projectId === 'P2'));
  assert.equal(stored.gantt.hoursByDay['2020-01-01'].D2, 12);
  assert.equal(stored.gantt.hoursByDay['2026-12-01'].D2 - stored.gantt.sourcesByDay['2026-12-01'].D2.reduce((sum, row) => sum + row.hours, 0), 7);
  assert.equal(stored.ganttV2.byProject.P1.sched.T1.start, '2026-12-02');
});

test('department planner cannot add hidden projects, change other department rows, settings or resource access', async t => {
  const { db, state } = await setup(t, 'planner', 'departments');
  const { body: view } = await load(db);
  const attacks = [
    next => next.projects.byId.P2 = { id: 'P2', name: 'Spoof' },
    next => next.ganttV2.byProject.P2 = { rows: [], sched: {} },
    next => next.ganttV2.byProject.P1.rows.push(copy(state.ganttV2.byProject.P1.rows.find(row => row.id === 'T2'))),
    next => next.ganttV2.byProject.P1.rows.find(row => row.id === 'T1').department = 'D2',
    next => next.ganttV2.byProject.P1.rows.find(row => row.id === 'T1').resourceId = 'R2',
    next => next.settings.tables.departments[0].name = 'Spoof',
    next => next.ganttV2.byProject.P1.revisions = [{ secret: 'new revision' }],
    next => next.ganttV2.byProject.P1.rows.find(row => row.id === 'T1').predecessor = 'T2FS'
  ];
  for (const attack of attacks) { const next = copy(view); attack(next); const response = await save(db, next); assert.equal(response.status, 403, await response.clone().text()); }
  assert.deepEqual((await readActiveState(scopedDatabase(db, COMPANY))).state, state);
  const valid = copy(view); valid.ganttV2.byProject.P1.sched.T1.start = '2026-12-02';
  assert.equal((await save(db, valid)).status, 200);
});

test('a readonly second project cannot expand another project resource directory or assignment rights', async t => {
  const { db, state } = await setup(t, 'planner', 'departments');
  await db.prepare('INSERT INTO cws_project_members(company_id,project_id,email,display_name,role,scope_kind,department_ids_json,created_by,updated_by) VALUES(?,?,?,?,?,?,?,?,?)').bind(COMPANY, 'P2', GUEST, 'Guest', 'viewer', 'project', '[]', OWNER, OWNER).run();
  const view = (await load(db)).body;
  assert.ok(view.resources.byId.R2, 'resource assigned to a visible readonly task stays visible');
  for (const change of [
    next => next.ganttV2.byProject.P1.rows.find(row => row.id === 'T1').resourceId = 'R2',
    next => next.tasks.byProject.P1.phases[0].tasks.find(row => row.id === 'T1').resourceId = 'R2',
    next => next.planningAssignments.find(row => row.id === 'A1').employeeIds = ['R2']
  ]) {
    const next = copy(view); change(next);
    const response = await save(db, next); assert.equal(response.status, 403);
    assert.equal((await jsonBody(response)).code, 'PROJECT_SCOPE_FORBIDDEN');
  }
  assert.deepEqual((await readActiveState(scopedDatabase(db, COMPANY))).state, state);
  const source = fixture();
  source.ganttV2.byProject.P1.rows = source.ganttV2.byProject.P1.rows.filter(row => row.id !== 'T2');
  source.tasks.byProject.P1.phases[0].tasks = source.tasks.byProject.P1.phases[0].tasks.filter(row => row.id !== 'T2');
  source.projects.deptHours = source.projects.deptHours.filter(row => row.projectId !== 'P1' || row.dept !== 'D2');
  source.resources.byId.R4 = { id: 'R4', name: 'Unassigned private employee', type: 'employee', dept: 'D2' };
  const identity = user('planner', 'project');
  identity.projectGrants.push({ projectId: 'P2', role: 'viewer', scopeKind: 'project', departmentIds: [], expiresAt: null });
  const projected = projectStateView(source, identity);
  assert.ok(projected.resources.byId.R2);
  assert.equal(projected.resources.byId.R4, undefined, 'full grant for P1 must not enumerate the readonly P2 department');
  projected.ganttV2.byProject.P1.rows.find(row => row.id === 'T1').resourceId = 'R2';
  assert.throws(() => authorizeProjectState(source, projected, identity), error => error.code === 'PROJECT_SCOPE_FORBIDDEN');
});

for (const accessScope of ['projects', 'company']) test('native Gantt modal fields save without treating readonly defaults as edits: ' + accessScope, async t => {
  const { db, state } = await setup(t);
  if (accessScope === 'company') await db.prepare("UPDATE cws_memberships SET access_scope='company' WHERE company_id=? AND email=?").bind(COMPANY, GUEST).run();
  await db.prepare('INSERT INTO cws_project_members(company_id,project_id,email,display_name,role,scope_kind,department_ids_json,created_by,updated_by) VALUES(?,?,?,?,?,?,?,?,?)').bind(COMPANY, 'P2', GUEST, 'Guest', 'viewer', 'project', '[]', OWNER, OWNER).run();
  const source = copy(state);
  source.ganttV2.byProject.P1.rows = source.ganttV2.byProject.P1.rows.filter(row => row.type === 'task');
  delete source.ganttV2.byProject.P1.sched.F1;
  for (const model of Object.values(source.ganttV2.byProject)) for (const row of model.rows) { delete row.parent; delete row.level; }
  assert.equal((await writeStateCAS(scopedDatabase(db, COMPANY), { state: source, baseVersion: 2, email: OWNER })).ok, true);
  const payload = (await load(db)).body;
  for (const model of Object.values(payload.ganttV2.byProject)) {
    model.revisions ||= [];
    for (const row of model.rows) { row.locked = false; row.level = 0; }
  }
  const edited = payload.ganttV2.byProject.P1.rows.findIndex(row => row.id === 'T1');
  payload.ganttV2.byProject.P1.rows[edited] = {
    id: 'T1', name: 'Bewerkt via native modal', type: 'task', department: 'Montage', resourceId: 'R1', progress: 0,
    status: 'Niet gestart', manualHours: 16, hours: 0, duration: 2, start: '2026-12-01', end: '2026-12-02',
    employeeIds: ['R1'], hoursMode: 'auto', hoursSource: 'project-dept-hours', locked: false, level: 0, milestone: false,
    predecessor: '', colorKey: 'c1', barShape: 'rounded', feedback: '', why: '', progressUpdatedAt: '2026-12-03T20:57:38.809Z', feedbackUpdatedAt: ''
  };
  const response = await save(db, payload, 3); assert.equal(response.status, 200, await response.clone().text());
  const stored = (await readActiveState(scopedDatabase(db, COMPANY))).state;
  assert.equal(stored.ganttV2.byProject.P1.rows.find(row => row.id === 'T1').name, 'Bewerkt via native modal');
  assert.equal(stored.ganttV2.byProject.P1.rows.find(row => row.id === 'T1').progressUpdatedAt, '2026-12-03T20:57:38.809Z');
  assert.deepEqual(stored.ganttV2.byProject.P2, source.ganttV2.byProject.P2);
  assert.deepEqual(stored.settings, source.settings);
});

test('member can update progress and remarks only on own tasks, viewer writes are denied', async t => {
  const { db } = await setup(t, 'member', 'project');
  const { body: view } = await load(db);
  const attacks = [next => next.ganttV2.byProject.P1.rows.find(row => row.id === 'T2').progress = 20,
    next => next.ganttV2.byProject.P1.sched.T1.start = '2026-12-02',
    next => next.ganttV2.byProject.P1.rows.find(row => row.id === 'T1').hours = 50,
    next => next.ganttV2.byProject.P1.rows.find(row => row.id === 'T1').progress = 101,
    next => next.ganttV2.byProject.P1.rows.find(row => row.id === 'T1').resourceId = 'R2'];
  for (const attack of attacks) { const next = copy(view); attack(next); const response = await save(db, next); assert.equal(response.status, 403, await response.clone().text()); }
  const next = copy(view), task = next.ganttV2.byProject.P1.rows.find(row => row.id === 'T1');
  task.progress = 50; task.status = 'In uitvoering'; task.notes = 'Voortgang eigen taak';
  assert.equal((await save(db, next)).status, 200);
  const stored = (await readActiveState(scopedDatabase(db, COMPANY))).state;
  assert.equal(stored.ganttV2.byProject.P1.rows.find(row => row.id === 'T1').progress, 50);
  await db.prepare("UPDATE cws_project_members SET role='viewer' WHERE company_id=? AND email=?").bind(COMPANY, GUEST).run();
  const current = (await load(db)).body;
  assert.equal((await save(db, current, 3)).status, 403);
});

test('stale base returns conflict before protected comparisons; revoked access applies to an open session', async t => {
  const { db, state } = await setup(t);
  const view = (await load(db)).body;
  const newer = copy(state); newer.projects.byId.P2.name = 'New hidden project name';
  assert.equal((await writeStateCAS(scopedDatabase(db, COMPANY), { state: newer, baseVersion: 2, email: OWNER })).ok, true);
  view.ganttV2.byProject.P1.sched.T1.start = '2026-12-02';
  const stale = await save(db, view); assert.equal(stale.status, 409); assert.equal((await jsonBody(stale)).code, 'STATE_VERSION_CONFLICT');
  await db.prepare('UPDATE cws_project_members SET active=0 WHERE company_id=? AND email=?').bind(COMPANY, GUEST).run();
  assert.equal((await load(db)).response.status, 403);
  assert.equal((await save(db, view, 3)).status, 403);
});

test('company viewer keeps broad reading while additional planner grant authorizes only the selected project', async t => {
  const { db, state } = await setup(t, 'planner', 'project');
  await db.prepare("UPDATE cws_memberships SET access_scope='company' WHERE company_id=? AND email=?").bind(COMPANY, GUEST).run();
  const { body: full, response } = await load(db);
  assert.equal(response.headers.get('x-cws-access-scope'), 'company');
  assert.deepEqual(full.projects.order, ['P1', 'P2']);
  const denied = [next => next.ganttV2.byProject.P2.sched.H1.start = '2026-12-02',
    next => next.projects.byId.P2.name = 'Unauthorized name',
    next => next.settings.tables.mail[0].secret = 'replaced',
    next => next.resources.byId.R2.email = GUEST,
    next => next.ganttV2.byProject.P1.rows.find(row => row.id === 'T1').privateNote = 'Unauthorized field'];
  for (const change of denied) {
    const next = copy(full); next.ganttV2.byProject.P1.sched.T1.start = '2026-12-02'; change(next);
    const response = await save(db, next); assert.equal(response.status, 403, await response.clone().text());
  }
  const allowed = copy(full); allowed.ganttV2.byProject.P1.sched.T1.start = '2026-12-02';
  const written = await save(db, allowed); assert.equal(written.status, 200, await written.clone().text());
  const stored = (await readActiveState(scopedDatabase(db, COMPANY))).state;
  assert.deepEqual(stored.ganttV2.byProject.P2, state.ganttV2.byProject.P2);
  assert.deepEqual(stored.settings, state.settings);
  assert.equal(stored.ganttV2.byProject.P1.sched.T1.start, '2026-12-02');
  assert.equal((await db.prepare('SELECT role FROM cws_memberships WHERE company_id=? AND email=?').bind(COMPANY, GUEST).first()).role, 'viewer');
});

test('company department planner keeps own-department capacity and can separately use an explicit project grant', async t => {
  const { db } = await setup(t, 'planner', 'departments');
  await db.prepare("UPDATE cws_memberships SET access_scope='company',role='afdelingsplanner',department_ids_json='[\"D2\"]' WHERE company_id=? AND email=?").bind(COMPANY, GUEST).run();
  const full = (await load(db)).body;
  full.capacity.availabilityOverrides.D2['2026-12-01'].hours = 6;
  const departmentSave = await save(db, full); assert.equal(departmentSave.status, 200, await departmentSave.clone().text());
  const next = (await load(db)).body;
  next.ganttV2.byProject.P1.sched.T1.start = '2026-12-02';
  const projectSave = await save(db, next, 3); assert.equal(projectSave.status, 200, await projectSave.clone().text());
  const invalid = (await load(db)).body;
  invalid.ganttV2.byProject.P2.sched.H1.start = '2026-12-02';
  assert.equal((await save(db, invalid, 4)).status, 403);
});

test('one autosave safely combines department capacity and a separately granted project edit', async t => {
  const { db } = await setup(t, 'planner', 'departments');
  await db.prepare("UPDATE cws_memberships SET access_scope='company',role='afdelingsplanner',department_ids_json='[\"D2\"]' WHERE company_id=? AND email=?").bind(COMPANY, GUEST).run();
  const full = (await load(db)).body;
  full.capacity.availabilityOverrides.D2['2026-12-01'].hours = 6;
  full.ganttV2.byProject.P1.sched.T1.start = '2026-12-02';
  const response = await save(db, full); assert.equal(response.status, 200, await response.clone().text());
  const actual = (await readActiveState(scopedDatabase(db, COMPANY))).state;
  assert.equal(actual.capacity.availabilityOverrides.D2['2026-12-01'].hours, 6);
  assert.equal(actual.ganttV2.byProject.P1.sched.T1.start, '2026-12-02');
  const forbidden = copy(actual); forbidden.ganttV2.byProject.P1.sched.T1.start = '2026-12-01';
  forbidden.capacity.availabilityOverrides.D1 = { '2026-12-01': { hours: 2, note: '', updatedAt: '2026-12-01T00:00:00Z' } };
  assert.equal((await save(db, forbidden, 3)).status, 403);
});

for (const [label, sql] of [
  ['grant revoked', "UPDATE cws_project_members SET active=0 WHERE company_id=? AND email=?"],
  ['grant downgraded', "UPDATE cws_project_members SET role='viewer' WHERE company_id=? AND email=?"],
  ['department scope narrowed', "UPDATE cws_project_members SET scope_kind='departments',department_ids_json='[\"D2\"]' WHERE company_id=? AND email=?"],
  ['account disabled', "UPDATE cws_memberships SET active=0 WHERE company_id=? AND email=?"],
  ['Gantt disabled', "UPDATE cws_companies SET module_ids_json='[\"projecten\"]' WHERE id=? AND EXISTS (SELECT 1 FROM cws_memberships WHERE company_id=cws_companies.id AND email=?)"],
  ['grant expires', "UPDATE cws_project_members SET expires_at='2020-01-01T00:00:00Z' WHERE company_id=? AND email=?"]
]) test('atomic state guard rolls back a concurrent authorization change: ' + label, async t => {
  const { db, state, version } = await setup(t);
  const view = (await load(db)).body;
  view.ganttV2.byProject.P1.rows.find(row => row.id === 'T1').name = 'Must not be committed';
  const originalBatch = db.batch.bind(db); let injected = false;
  db.batch = async statements => {
    if (!injected && statements.some(statement => /INSERT INTO app_state_commits/.test(statement.sql))) {
      injected = true; await db.prepare(sql).bind(COMPANY, GUEST).run();
    }
    return originalBatch(statements);
  };
  const response = await save(db, view, version);
  assert.equal(injected, true);
  assert.equal(response.status, 403, await response.clone().text());
  assert.equal((await jsonBody(response)).code, 'PROJECT_AUTHORITY_CHANGED');
  const stored = await readActiveState(scopedDatabase(db, COMPANY));
  assert.equal(stored.version, version); assert.deepEqual(stored.state, state);
  assert.equal((await db.prepare('SELECT COUNT(*) AS n FROM cws_project_authority_checks').first()).n, 0);
  assert.equal((await db.prepare('SELECT COUNT(*) AS n FROM app_state_commits WHERE tenant_id=? AND version>?').bind(COMPANY, version).first()).n, 0);
  assert.equal((await db.prepare('SELECT COUNT(*) AS n FROM app_state_chunks WHERE tenant_id=? AND version>?').bind(COMPANY, version).first()).n, 0);
});

for (const accessScope of ['projects', 'company']) test('natural grant expiry after authorization keeps the original transaction guard: ' + accessScope, async t => {
  const { db, state, version } = await setup(t);
  if (accessScope === 'company') await db.prepare("UPDATE cws_memberships SET access_scope='company' WHERE company_id=? AND email=?").bind(COMPANY, GUEST).run();
  let clock = Date.now();
  const expiry = new Date(clock + 60_000).toISOString();
  await db.prepare('UPDATE cws_project_members SET expires_at=? WHERE company_id=? AND email=?').bind(expiry, COMPANY, GUEST).run();
  const view = (await load(db)).body;
  view.ganttV2.byProject.P1.rows.find(row => row.id === 'T1').name = 'Expired during save';
  // Move both clocks after state authorization but before the guard is selected
  // or built. No grant row is modified during the request.
  const realNow = Date.now, lifecycle = globalThis.CWS_ProjectLifecycleModel, originalRecoverable = lifecycle.isRecoverableRemoval;
  let advanced = false;
  db.sqlite.function('julianday', { varargs: true }, value => {
    if (value === null) return null;
    const time = value === 'now' ? clock : Date.parse(String(value));
    return Number.isFinite(time) ? time / 86_400_000 + 2_440_587.5 : null;
  });
  Date.now = () => clock;
  lifecycle.isRecoverableRemoval = (...args) => {
    const result = originalRecoverable(...args);
    clock = Date.parse(expiry) + 1_000; advanced = true;
    return result;
  };
  let response;
  try { response = await save(db, view, version); }
  finally { Date.now = realNow; lifecycle.isRecoverableRemoval = originalRecoverable; }
  assert.equal(advanced, true);
  assert.equal(response.status, 403, await response.clone().text());
  assert.equal((await jsonBody(response)).code, 'PROJECT_AUTHORITY_CHANGED');
  const stored = await readActiveState(scopedDatabase(db, COMPANY));
  assert.equal(stored.version, version); assert.deepEqual(stored.state, state);
  const grant = await db.prepare('SELECT expires_at,active FROM cws_project_members WHERE company_id=? AND email=?').bind(COMPANY, GUEST).first();
  assert.equal(grant.expires_at, expiry); assert.equal(grant.active, 1);
  assert.equal((await db.prepare('SELECT COUNT(*) AS n FROM cws_project_authority_checks').first()).n, 0);
  assert.equal((await db.prepare('SELECT COUNT(*) AS n FROM app_state_commits WHERE tenant_id=? AND version>?').bind(COMPANY, version).first()).n, 0);
  assert.equal((await db.prepare('SELECT COUNT(*) AS n FROM app_state_chunks WHERE tenant_id=? AND version>?').bind(COMPANY, version).first()).n, 0);
});

test('server cache refresh agrees with established browser allocator for working days, manual hours and day overrides', async () => {
  const source = fixture();
  source.ganttV2.byProject.P1.rows.find(row => row.id === 'T1').hoursMode = 'manual';
  source.ganttV2.byProject.P1.rows.find(row => row.id === 'T1').manualHours = 16;
  source.ganttV2.byProject.P1.rows.find(row => row.id === 'T3').dailyHoursOverrides = { '2026-12-05': 3 };
  source.ganttV2.byProject.P1.sched.T3.end = '2026-12-05';
  source.settings.calendar = { overrides: { '2026-12-02': true } };
  const { CWS, state } = await browserStoreHarness(source);
  const identity = user(), view = projectStateView(state, identity);
  view.ganttV2.byProject.P1.sched.T1 = { start: '2026-12-01', end: '2026-12-04', workdays: 3 };
  const merged = authorizeProjectState(state, view, identity);
  const expected = copy(state); expected.ganttV2.byProject.P1.sched.T1 = copy(view.ganttV2.byProject.P1.sched.T1); CWS.recalculateCapacityFromGantt(expected);
  const sourcesFor = input => Object.fromEntries(Object.entries(input.gantt.sourcesByDay).map(([day, departments]) => [day, Object.fromEntries(Object.entries(departments).map(([dept, rows]) => [dept, rows.filter(row => row.projectId === 'P1')]).filter(([, rows]) => rows.length))]).filter(([, rows]) => Object.keys(rows).length));
  assert.deepEqual(JSON.parse(JSON.stringify(sourcesFor(merged))), JSON.parse(JSON.stringify(sourcesFor(expected))));
  assert.deepEqual(merged.ganttV2.byProject.P2, state.ganttV2.byProject.P2);
});

test('real browser normalization does not turn a task edit into protected company changes', async () => {
  const source = fixture();
  for (const model of Object.values(source.ganttV2.byProject)) for (const row of model.rows) if (row.type === 'task') { delete row.hoursMode; delete row.hoursSource; row.hours = 16; row.manualHours = 16; }
  for (const accessScope of ['projects', 'company']) {
    const identity = user('planner', 'project', { accessScope });
    const raw = accessScope === 'projects' ? projectStateView(source, identity) : copy(source);
    const { state: normalized } = await browserStoreHarness(raw);
    const payload = copy(raw);
    for (const key of ['ganttV2', 'tasks', 'planningAssignments']) payload[key] = copy(normalized[key]);
    payload.ganttV2.byProject.P1.rows.find(row => row.id === 'T1').name = 'Bewerkt in de browser';
    const result = authorizeProjectState(source, payload, identity);
    assert.equal(result.ganttV2.byProject.P1.rows.find(row => row.id === 'T1').name, 'Bewerkt in de browser');
    assert.deepEqual(result.ganttV2.byProject.P2, source.ganttV2.byProject.P2);
    assert.deepEqual(result.settings, source.settings);
  }
});

test('a project planner can divide an authorized Gantt source while its authoritative identity remains fixed', () => {
  const current = fixture(), identity = user('planner', 'departments'), view = projectStateView(current, identity);
  const M = globalThis.CWS_DayPlanningModel;
  const source = M.list(view).find(row => row.source === 'gantt' && row.ganttTaskId === 'T1');
  const changes = M.splitWork(view, source, { id: 'part', hours: 0.8 });
  const next = copy(view);
  assert.ok(M.applyToDraft(next, changes).ok);
  const saved = authorizeProjectState(current, next, identity);
  const first = saved.planningAssignments.find(row => row.sourceAssignmentId === source.id);
  assert.equal(first.hours, 19.2);
  assert.equal(first.sourceHours, 20);
  assert.equal(saved.planningAssignments.find(row => row.id === 'part').hours, 0.8);
  for (const changed of [{ sourceHours: 10 }, { sourceAssignmentId: 'made-up' }, { sourceTaskId: 'T2' }, { ganttTaskId: 'T3' }]) {
    const bad = copy(next);
    Object.assign(bad.planningAssignments.find(row => row.sourceAssignmentId), changed);
    assert.throws(() => authorizeProjectState(current, bad, identity));
  }
});
