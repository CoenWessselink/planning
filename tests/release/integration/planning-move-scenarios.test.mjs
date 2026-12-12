import test from 'node:test';
import assert from 'node:assert/strict';
import { onRequestPost } from '../../../functions/api/planning/scenarios.js';
import { provisionCompany, scopedDatabase } from '../../../functions/api/_tenancy.js';
import { readActiveState, writeStateCAS } from '../../../functions/api/_state_storage.js';
import { createMigratedDb } from '../helpers/d1-sqlite.mjs';
import { makeContext, makeRequest } from '../helpers/context.mjs';
import { dayPlanningB0 } from '../helpers/dayplanning-fixture.mjs';

const owner = 'planner@example.test';
async function setup(t, configure = () => {}) {
  const db = createMigratedDb();
  t.after(() => db.close());
  for (const id of ['one', 'two']) {
    await provisionCompany(db, { id, name: id, status: 'active', ownerEmail: owner });
  }
  const scoped = scopedDatabase(db, 'one');
  const state = dayPlanningB0();
  configure(state);
  await writeStateCAS(scoped, { state, baseVersion: 1, email: owner });
  const call = async (input, { email = owner, company = 'one' } = {}) => {
    const headers = { 'X-CWS-Company': company, Cookie: 'cws_company=' + company };
    const request = makeRequest('http://127.0.0.1/api/planning/scenarios', { method: 'POST', headers, email, body: input });
    const res = await onRequestPost(makeContext(db, request));
    return { status: res.status, ...await res.json() };
  };
  return { db, scoped, call, read: () => readActiveState(scoped, { recover: false }) };
}
const preview = { action: 'preview', baseVersion: 2, assignmentIds: ['N01', 'N02'], days: 1 };
const confirm = id => ({ action: 'confirm', id, confirmed: true });

test('a selection over 100 is rejected as a whole with a specific limit before simulation', async t => {
  const { call, read } = await setup(t);
  const assignmentIds = Array.from({ length: 101 }, (_, i) => 'assignment-' + i);
  const before = await read();
  const result = await call({ ...preview, assignmentIds });
  assert.equal(result.status, 400);
  assert.equal(result.code, 'MOVE_SELECTION_LIMIT');
  assert.deepEqual(result.details, { maximum: 100, selected: 101 });
  assert.match(result.error, /100/);
  const boundary = await call({ ...preview, assignmentIds: assignmentIds.slice(0, 100) });
  assert.equal(boundary.code, 'ASSIGNMENT_NOT_FOUND');
  assert.deepEqual(await read(), before);
});

test('preview group shows times without reserving hours; simultaneous confirmations write once', async t => {
  const { db, call, read } = await setup(t);
  const old = await read();
  const proposal = await call(preview);
  assert.equal(proposal.status, 200, JSON.stringify(proposal));
  assert.equal(proposal.changes.length, 2);
  assert.equal(proposal.changes[0].before.date, '2026-12-07');
  assert.equal(proposal.changes[0].after.date, '2026-12-08');
  assert.equal((await call({ ...preview, assignmentIds: [...preview.assignmentIds].reverse() })).id, proposal.id);
  assert.deepEqual((await read()).state, old.state);
  assert.equal((await call({ action: 'confirm', id: proposal.id })).status, 400);
  assert.equal((await call(confirm(proposal.id), { company: 'two' })).status, 404);
  await db.prepare("INSERT INTO cws_memberships(company_id,email,role,active) VALUES('one',?,'planner',1)").bind('other@example.test').run();
  assert.equal((await call(confirm(proposal.id), { email: 'other@example.test' })).status, 404);
  const [a, b] = await Promise.all([call(confirm(proposal.id)), call(confirm(proposal.id))]);
  assert.equal(a.status, 200, JSON.stringify(a));
  assert.deepEqual(a, b);
  assert.equal(a.version, 3);
  assert.deepEqual(await call(confirm(proposal.id)), a);
  const saved = await read();
  assert.equal(saved.version, 3);
  assert.deepEqual(saved.state.gantt, old.state.gantt);
  for (const id of preview.assignmentIds) {
    const before = old.state.planningAssignments.find(row => row.id === id);
    const after = saved.state.planningAssignments.find(row => row.id === id);
    assert.equal(after.date, '2026-12-08');
    for (const key of ['projectId', 'ganttTaskId', 'hours', 'actualHours', 'remainingHours', 'employeeIds', 'resourceBookings', 'sourceAssignmentId', 'sourceDate']) {
      assert.deepEqual(after[key], before[key], key);
    }
  }
  assert.equal(db.sqlite.prepare("SELECT COUNT(*) AS n FROM audit_log WHERE action='planning_scenario_confirmed'").get().n, 1);
});

test('overlap, locked work, invalid input and stale preview preserve the current assignments', async t => {
  const { db, scoped, call, read } = await setup(t, state => { state.planningAssignments.find(row => row.id === 'Z01').locked = true; });
  const overlapping = await call({ ...preview, assignmentIds:['N01'], days:0, minutes:120 });
  assert.equal(overlapping.status, 409, JSON.stringify(overlapping));
  assert.ok(overlapping.details.errors.some(error => ['EMPLOYEE_CONFLICT','RESOURCE_CONFLICT'].includes(error.code)));
  const locked = await call({ ...preview, assignmentIds: ['Z01'] });
  assert.equal(locked.status, 409);
  assert.ok(locked.details.errors.some(error => error.code === 'LOCKED'));
  assert.equal((await call({ ...preview, assignmentIds: ['missing'] })).status, 404);
  assert.equal((await call({ ...preview, assignmentIds: ['N01', 'N01'] })).status, 400);
  assert.equal(db.sqlite.prepare('SELECT COUNT(*) AS n FROM cws_planning_move_scenarios').get().n, 0);
  const proposal = await call(preview);
  const old = await read();
  await writeStateCAS(scoped, { state: old.state, baseVersion: 2, email: owner });
  assert.equal((await call(confirm(proposal.id))).code, 'STATE_VERSION_CONFLICT');
  assert.equal((await read()).version, 3);
  assert.equal(db.sqlite.prepare('SELECT confirmed_version FROM cws_planning_move_scenarios').get().confirmed_version, null);
});

test('company rights and native Material authority are rechecked on confirmation', async t => {
  const { db, call, read } = await setup(t);
  const proposal = await call(preview);
  db.sqlite.prepare("INSERT INTO cws_memberships(company_id,email,role,active) VALUES('one','owner2@example.test','admin',1)").run();
  db.sqlite.prepare("UPDATE cws_memberships SET role='viewer' WHERE company_id='one' AND email=?").run(owner);
  assert.equal((await call(confirm(proposal.id))).status, 403);
  db.sqlite.prepare("UPDATE cws_memberships SET role='admin' WHERE company_id='one' AND email=?").run(owner);
  db.sqlite.prepare("UPDATE cws_companies SET module_ids_json='[\"projecten\"]' WHERE id='one'").run();
  assert.equal((await call(confirm(proposal.id))).status, 403);
  db.sqlite.prepare("UPDATE cws_companies SET module_ids_json='[\"*\"]' WHERE id='one'").run();
  db.sqlite.prepare("INSERT INTO cws_material_links(company_id,link_id,material_company_name,status,created_by) VALUES('one','link','mat','active',?)").run(owner);
  db.sqlite.prepare("INSERT INTO cws_material_resource_links(company_id,planning_resource_id,material_type,material_resource_id,status,request_id) VALUES('one','LB1','machine','machine-1','active','mapping')").run();
  assert.equal((await call(confirm(proposal.id))).code, 'MATERIAL_LINK_CANONICAL_REQUIRED');
  assert.equal((await read()).version, 2);
});

test('moving an unmaterialized Gantt source produces one linked override', async t => {
  const { call, read } = await setup(t, state => {
    state.planningAssignments = state.planningAssignments.filter(row => row.id !== 'N03');
  });
  const model = globalThis.CWS_DayPlanningModel;
  const before = model.list((await read()).state);
  const source = before.find(row => row.ganttTaskId === 'T-N03');
  const proposal = await call({ ...preview, assignmentIds: [source.id] });
  assert.equal(proposal.status, 200, JSON.stringify(proposal));
  const result = await call(confirm(proposal.id));
  assert.equal(result.status, 200, JSON.stringify(result));
  const items = model.list((await read()).state);
  assert.equal(items.length, before.length);
  const moved = items.find(row => row.ganttTaskId === 'T-N03');
  assert.equal(moved.sourceAssignmentId, source.id);
  assert.equal(moved.sourceDate, source.date);
  assert.equal(moved.id, proposal.changes[0].after.id);
  assert.equal(moved.date, '2026-12-08');
});

test('a change of membership during the final transaction rolls back schedule, receipt and audit', async t => {
  const { call, db, read } = await setup(t);
  const proposal = await call(preview);
  db.sqlite.prepare("INSERT INTO cws_memberships(company_id,email,role,active) VALUES('one','owner2@example.test','admin',1)").run();
  const batch = db.batch.bind(db);
  db.batch = async statements => {
    if (statements.some(statement => statement.sql.includes('SET confirmed_version='))) {
      db.sqlite.prepare("UPDATE cws_memberships SET role='viewer' WHERE company_id='one' AND email=?").run(owner);
    }
    return batch(statements);
  };
  assert.equal((await call(confirm(proposal.id))).code, 'PLANNING_AUTHORITY_CHANGED');
  assert.equal((await read()).version, 2);
  assert.equal(db.sqlite.prepare('SELECT confirmed_version FROM cws_planning_move_scenarios').get().confirmed_version, null);
  assert.equal(db.sqlite.prepare("SELECT COUNT(*) AS n FROM audit_log WHERE action='planning_scenario_confirmed'").get().n, 0);
});
