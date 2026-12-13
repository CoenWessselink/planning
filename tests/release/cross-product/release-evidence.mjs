/* node tests/release/cross-product/release-evidence.mjs <CWS-Material source>
 * Real handlers on independent in-memory databases, no outbound calls. */
import assert from 'node:assert/strict';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { onRequestGet, onRequestPut } from '../../../functions/api/state.js';
import { onRequestPost } from '../../../functions/api/planning/readiness.js';
import { dayPlanningB0 } from '../helpers/dayplanning-fixture.mjs';

const root = process.argv[2] || process.env.CWS_MATERIAL_SOURCE;
if (!root) throw new Error('Provide the CWS Material repository root.');
const { createPlanningLinkFixture } = await import(pathToFileURL(path.resolve(root, 'audit/planning-link-fixture.mjs')));
const f = await createPlanningLinkFixture(process.cwd());
// Optional synthetic local FastAPI fixture. The test only forwards a generated
// test credential to the loopback process. All other fetch calls are refused.
const withWeld = process.argv.includes('--with-weld');
const realFetch = globalThis.fetch;
function localInspections() {
  const { CWS_TEST_WELD_PORT: port, CWS_TEST_WELD_ID: conform, CWS_TEST_WELD_BLOCKED_ID: blocked,
    CWS_PLANNING_INSPECTION_PROJECTS: pairs, CWS_PLANNING_INSPECTION_TOKEN: token } = process.env;
  assert.match(port || '', /^[1-9][0-9]{3,4}$/);
  assert.ok(Number(port) <= 65535 && Number(port) >= 1024);
  const links = JSON.parse(pairs);
  assert.equal(links.length, 1);
  const pair = links[0];
  assert.equal(pair.planningCompanyId, 'internal');
  assert.equal(pair.planningProjectId, 'P1');
  assert.ok(conform && blocked && conform !== blocked);
  const route = '/api/v1/planning/inspection-readiness';
  const origin = 'https://weld.example.test';
  Object.assign(f.planningEnv, { CWS_PLATFORM_WELD_ORIGIN: origin, CWS_PLANNING_INSPECTION_PROJECTS: pairs,
    CWS_PLANNING_INSPECTION_TOKEN: token });
  globalThis.fetch = async (uri, init) => {
    assert.equal(uri, origin + route);
    assert.equal(init.redirect, 'manual');
    return realFetch('http://127.0.0.1:' + port + route, init);
  };
  return [conform, blocked].map(id => ({ id: 'W', type: 'weld-inspection', label: 'Test VT', status: 'ready',
    url: 'https://app.weldinspectpro.com/projecten/' + pair.weldProjectId + '/lassen/' + id + '/inspectie' }));
}
const expect = (result, code = 200) => {
  assert.equal(result.status, code, JSON.stringify(result.body));
  return result.body;
};
const invoke = async (handler, apiPath, options) => {
  const res = await handler(f.planningContext(apiPath, options));
  return { status: res.status, body: await res.json() };
};
try {
  const { code } = expect(await f.material('/api/planning-link', { action: 'create-code' }));
  const pair = expect(await f.planning({ action: 'pair', code }));
  const project = expect(await f.planning({ action: 'map-project', planningProjectId: 'P1',
    materialProjectId: f.projects[0].id, linkVersion: pair.link.version }));
  const { link } = expect(await f.planning({ action: 'map-resource', planningResourceId: 'PROP',
    resourceType: 'material', materialResourceId: f.article.id, linkVersion: project.link.version }));
  const day = new Date(Date.now() + 10 * 86400000);
  while (day.getUTCDay() !== 1) day.setUTCDate(day.getUTCDate() + 1);
  const date = day.toISOString().slice(0, 10);
  const sourceTaskId = process.argv.includes('--standalone') ? '' : 'T-assembly';
  if (sourceTaskId) {
    const initial = expect(await invoke(onRequestGet, '/api/state?payload=raw-state'));
    initial.ganttV2 = { byProject: { P1: { rows: [{ id: sourceTaskId, name: 'Assembly', type: 'task' }] } } };
    expect(await invoke(onRequestPut, '/api/state', { method: 'PUT', body: { state: initial, baseVersion: 2 } }));
    const catalogue = expect(await f.planning()).planning;
    assert.deepEqual(catalogue.tasks, [{ id: sourceTaskId, projectId: 'P1', name: 'Assembly' }]);
    const wrong = await f.planning({ action: 'save', planningProjectId: 'P2', planningResourceId: 'PROP', sourceTaskId });
    assert.equal(expect(wrong, 409).code, 'SOURCE_TASK_INVALID');
  }
  const requested = expect(await f.planning({ action: 'save', requestId: 'release-test', resourceType: 'material', sourceTaskId,
    planningProjectId: 'P1', planningResourceId: 'PROP', quantity: 5, unit: 'st', name: 'Isolated release',
    startDate: date + 'T04:00:00Z', endDate: date + 'T16:00:00Z', status: 'active', requireConfirmation: true }));
  const state = expect(await invoke(onRequestGet, '/api/state?payload=raw-state'));
  const base = dayPlanningB0();
  const jan = { ...base.resources.byId.JAN, dept: 'D1' };
  state.resources.order.push(jan.id);
  state.resources.byId[jan.id] = jan;
  state.settings.tables.employees = [jan];
  state.settings.calendar = base.settings.calendar;
  const ref = { linkId: link.id, id: requested.id, version: requested.version, planningResourceId: 'PROP' };
  const requirement = { id: 'rail', type: 'material', label: 'Schoren', critical: true, status: 'ready',
    quantity: 5, unit: 'st', materialReservation: ref };
  const row = { id: 'release', dayPlanningVersion: 1, title: 'Montage', projectId: 'P1', date, departmentId: 'D1',
    startTime: '08:00', endTime: '09:00', hours: 1, requiredPeople: 1, employeeIds: [jan.id], resourceBookings: [],
    source: 'manual', hoursSource: 'manual-assignment', requirements: [requirement], releaseStatus: 'concept' };
  if (sourceTaskId) row.ganttTaskId = sourceTaskId;
  state.planningAssignments = [row];
  const save = baseVersion => invoke(onRequestPut, '/api/state', { method: 'PUT', body: { state, baseVersion: baseVersion + (sourceTaskId ? 1 : 0) } });
  const preview = () => invoke(onRequestPost, '/api/planning/readiness', { method: 'POST', body: { ...row, requirement } });
  expect(await save(2));
  assert.equal(expect(await preview(), 409).code, 'RESERVATION_BLOCKED');
  row.releaseStatus = 'released';
  assert.equal(expect(await save(3), 409).code, 'RESERVATION_BLOCKED');
  const confirmed = expect(await f.planning({ action: 'confirm', id: requested.id, version: requested.version,
    requestId: 'release-confirm', decision: 'confirmed' }));
  assert.equal(expect(await save(3), 409).code, 'VERSION_CONFLICT');
  ref.version = confirmed.version;
  const review = async (decision, requestId) => {
    const { review } = expect(await f.material('/api/planning/readiness?id=' + requested.id));
    const controls = review.controls.map(({ category }) => ({ category, required: true,
      decision: category === 'drawings' ? decision : 'verified', source: 'Internal fixture only' }));
    expect(await f.material('/api/actions/warehouse', { operation: 'review', requestId, controls,
      id: requested.id, version: confirmed.version, basis: review.basis, revision: review.revision }));
  };
  if (sourceTaskId) {
    assert.equal(expect(await preview(), 409).details.reason, 'INCOMPLETE');
    assert.equal(expect(await save(3), 409).details.reason, 'INCOMPLETE');
    await review('unknown', 'review-open');
    const denied = expect(await save(3), 409);
    assert.deepEqual(denied.details, { source: 'cws-material', reason: 'CONTROL_REQUIRED' });
    assert.ok(!JSON.stringify(denied).includes('Internal fixture only'));
    await review('verified', 'review-release');
  }
  const decision = expect(await preview());
  assert.equal(decision.status, 'verified');
  assert.equal(decision.executionStatus, sourceTaskId ? 'ready' : 'resource-only');
  assert.ok(!JSON.stringify(decision).includes('Internal fixture only'));
  assert.equal(expect(await invoke(onRequestGet, '/api/state?payload=raw-state')).planningAssignments[0].releaseStatus, 'concept');
  if (withWeld) {
    const [conform, blocked] = localInspections();
    const inspect = requirement => invoke(onRequestPost, '/api/planning/readiness', { method: 'POST', body: { ...row, requirement } });
    assert.equal(expect(await inspect(blocked), 409).code, 'INSPECTION_BLOCKED');
    const verified = expect(await inspect(conform));
    assert.equal(verified.status, 'verified');
    assert.match(verified.revision, /^[a-f0-9]{64}$/);
    row.requirements.push({ ...blocked, weldRevision: verified.revision });
    assert.equal(expect(await save(3), 409).code, 'INSPECTION_BLOCKED');
    row.requirements[1] = { ...conform, weldRevision: verified.revision };
  }
  expect(await save(3));
  if (sourceTaskId) {
    row.status = 'bezig';
    await review('blocked', 'review-stop');
    assert.equal(expect(await save(4), 409).details.reason, 'CONTROL_REJECTED');
    assert.notEqual(expect(await invoke(onRequestGet, '/api/state?payload=raw-state')).planningAssignments[0].status, 'bezig');
    console.log('PASS activity: incomplete, mandatory drawing missing, verified, approval withdrawn before start without changing the reservation version.');
  }
  expect(await f.material('/api/planning/actions/cancel', { id: requested.id, version: confirmed.version, requestId: 'cancel-fixture' }));
  row.status = 'bezig';
  assert.equal(expect(await save(4), 409).code, 'VERSION_CONFLICT');
  const saved = expect(await invoke(onRequestGet, '/api/state?payload=raw-state')).planningAssignments[0];
  assert.equal(saved.releaseStatus, 'released');
  assert.notEqual(saved.status, 'bezig');
  if (withWeld) assert.equal(saved.requirements[1].weldRevision, row.requirements[1].weldRevision);
  assert.deepEqual(saved.resourceBookings, []);
  assert.equal(f.materialDb.sqlite.prepare("SELECT COUNT(*) n FROM resources WHERE type='reservations'").get().n, 1);
  assert.equal(f.materialDb.sqlite.prepare('SELECT COUNT(*) n FROM stock_movements').get().n, 1);
  console.log('PASS signed Planning-Material chain: request, pending, confirmation, stale version, explicit release, native cancellation, no duplicate booking.');
  if (withWeld) console.log('PASS three products: blocked inspection denied, conform revision rechecked on explicit release.');
} finally { globalThis.fetch = realFetch; f.close(); }
