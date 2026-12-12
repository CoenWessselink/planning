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
  const requested = expect(await f.planning({ action: 'save', requestId: 'release-test', resourceType: 'material',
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
  state.planningAssignments = [row];
  const save = baseVersion => invoke(onRequestPut, '/api/state', { method: 'PUT', body: { state, baseVersion } });
  const preview = () => invoke(onRequestPost, '/api/planning/readiness', { method: 'POST', body: { ...row, requirement } });
  expect(await save(2));
  assert.equal(expect(await preview(), 409).code, 'RESERVATION_BLOCKED');
  row.releaseStatus = 'released';
  assert.equal(expect(await save(3), 409).code, 'RESERVATION_BLOCKED');
  const confirmed = expect(await f.planning({ action: 'confirm', id: requested.id, version: requested.version,
    requestId: 'release-confirm', decision: 'confirmed' }));
  assert.equal(expect(await save(3), 409).code, 'VERSION_CONFLICT');
  ref.version = confirmed.version;
  assert.equal(expect(await preview()).status, 'verified');
  assert.equal(expect(await invoke(onRequestGet, '/api/state?payload=raw-state')).planningAssignments[0].releaseStatus, 'concept');
  expect(await save(3));
  expect(await f.material('/api/planning/actions/cancel', { id: requested.id, version: confirmed.version, requestId: 'cancel-fixture' }));
  row.status = 'bezig';
  assert.equal(expect(await save(4), 409).code, 'VERSION_CONFLICT');
  const saved = expect(await invoke(onRequestGet, '/api/state?payload=raw-state')).planningAssignments[0];
  assert.equal(saved.releaseStatus, 'released');
  assert.notEqual(saved.status, 'bezig');
  assert.deepEqual(saved.resourceBookings, []);
  assert.equal(f.materialDb.sqlite.prepare("SELECT COUNT(*) n FROM resources WHERE type='reservations'").get().n, 1);
  assert.equal(f.materialDb.sqlite.prepare('SELECT COUNT(*) n FROM stock_movements').get().n, 1);
  console.log('PASS signed Planning-Material chain: request, pending, confirmation, stale version, explicit release, native cancellation, no duplicate booking.');
} finally { f.close(); }
