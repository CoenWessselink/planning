import test from 'node:test';
import assert from 'node:assert/strict';
import { onRequestPost as scenario } from '../../../functions/api/planning/scenarios.js';
import { onRequestPost as preview } from '../../../functions/api/planning/readiness.js';
import { onRequestPut as save } from '../../../functions/api/state.js';
import { provisionCompany, scopedDatabase } from '../../../functions/api/_tenancy.js';
import { readActiveState, writeStateCAS } from '../../../functions/api/_state_storage.js';
import { createMigratedDb } from '../helpers/d1-sqlite.mjs';
import { makeContext, makeRequest } from '../helpers/context.mjs';
import { dayPlanningB0 } from '../helpers/dayplanning-fixture.mjs';

const owner = 'planner@example.test';
const weldId = crypto.randomUUID();
const project = { planningCompanyId: 'one', planningProjectId: 'P-26041', weldCompanyId: crypto.randomUUID(), weldProjectId: crypto.randomUUID() };
const revision = 'd'.repeat(64);
const url = 'https://app.weldinspectpro.com/projecten/' + project.weldProjectId + '/lassen/' + weldId + '/inspectie';
const material = () => ({ id: 'm', type: 'material', label: 'Gas', quantity: 3, unit: 'liter', status: 'ready',
  materialReservation: { linkId: 'linked', id: 'reservation', version: 5, planningResourceId: 'GAS' } });
const inspection = () => ({ id: 'w', type: 'weld-inspection', label: 'Las', status: 'ready', url });

async function setup(t) {
  const db = createMigratedDb();
  t.after(() => db.close());
  for (const id of ['one', 'two']) await provisionCompany(db, { id, name: id, status: 'active', ownerEmail: owner });
  const scoped = scopedDatabase(db, 'one');
  const state = dayPlanningB0(), row = state.planningAssignments.find(a => a.id === 'N03');
  await writeStateCAS(scoped, { state, baseVersion: 1, email: owner });
  await db.prepare("INSERT INTO cws_material_links(company_id,link_id,material_company_name,created_by) VALUES ('one','linked','Fixture',?)").bind(owner).run();
  await db.prepare("INSERT INTO cws_material_resource_links(company_id,planning_resource_id,material_type,material_resource_id,status,request_id) VALUES ('one','GAS','material','canonical','active','operation')").run();
  const weld = {}, supply = {}, calls = [];
  const env = {
    CWS_PLANNING_INSPECTION_PROJECTS: JSON.stringify([project]),
    CWS_PLATFORM_WELD_ORIGIN: 'https://weld.example.test',
    CWS_PLANNING_INSPECTION_TOKEN: crypto.randomUUID(), CWS_PLANNING_LINK_SECRET: crypto.randomUUID(),
    CWS_MATERIAL_SERVICE: { fetch: async req => {
      const body = await req.json();
      calls.push(body.action);
      assert.equal(body.action, 'readiness');
      assert.deepEqual(body.input, { id: 'reservation', version: 5, planningProjectId: project.planningProjectId });
      return Response.json({ ok: true, canonicalSource: 'cws-material', id: 'reservation', version: 5, linkId: 'linked',
        planningCompanyId: 'one', planningProjectId: project.planningProjectId, planningResourceId: 'GAS',
        materialResourceId: 'canonical', resourceType: 'material', sourceTaskId: 'T-N03', quantity: 3, unit: 'liter',
        startDate: '2026-12-07T12:00:00Z', endDate: '2026-12-07T13:00:00Z', assessedAt: new Date().toISOString(),
        resourceStatus: 'verified', status: 'incomplete', executionStatus: 'ready', blockers: [], ...supply });
    } }
  };
  t.mock.method(globalThis, 'fetch', async (uri, init) => {
    calls.push('weld');
    assert.equal(uri, 'https://weld.example.test/api/v1/planning/inspection-readiness');
    assert.equal(init.redirect, 'manual');
    assert.equal(init.headers.Authorization, 'Bearer ' + env.CWS_PLANNING_INSPECTION_TOKEN);
    assert.deepEqual(JSON.parse(init.body), { ...project, weldId, actorEmail: owner });
    return Response.json({ ...project, weldId, status: 'verified', revision, assessedAt: new Date().toISOString(), ...weld });
  });
  const call = async (endpoint, body, email = owner, company = 'one') => {
    const [handler, method] = { 'planning/readiness': [preview, 'POST'], 'planning/scenarios': [scenario, 'POST'], state: [save, 'PUT'] }[endpoint];
    const headers = { 'X-CWS-Company': company, Cookie: 'cws_company=' + company };
    const request = makeRequest('http://127.0.0.1/api/' + endpoint, { method, headers, email, body });
    const res = await handler(makeContext(db, request, env));
    return { http: res.status, ...await res.json() };
  };
  return { db, row, weld, supply, env, calls, state, move: body => call('planning/scenarios', body),
    save: (baseVersion = 2) => call('state', { baseVersion, state }),
    check: (requirement, ...args) => call('planning/readiness', { ...row, requirement }, ...args),
    read: () => readActiveState(scoped, { recover: false }) };
}

test('verified sources do not release work; explicit release rechecks both and audits once', async t => {
  const f = await setup(t), weld = inspection(), supply = material();
  f.row.requirements = [supply, weld];
  const answer = await f.check(weld);
  assert.equal(answer.revision, revision, JSON.stringify(answer));
  assert.deepEqual(Object.keys(answer).sort(), ['assessedAt', 'http', 'ok', 'revision', 'status']);
  weld.weldRevision = answer.revision;
  assert.equal((await f.check(supply)).status, 'verified');
  assert.equal((await f.save()).http, 200);
  assert.deepEqual(f.calls, ['weld', 'readiness']);
  f.row.status = 'bezig';
  assert.equal((await f.save(3)).code, 'RELEASE_REQUIRED');
  f.row.releaseStatus = 'released';
  supply.status = 'pending';
  assert.equal((await f.save(3)).code, 'DAY_PLANNING_CONFLICT');
  supply.status = 'ready';
  const released = await f.save(3);
  assert.equal(released.http, 200, JSON.stringify(released));
  assert.deepEqual(f.calls, ['weld', 'readiness', 'readiness', 'weld']);
  assert.equal(f.db.sqlite.prepare("SELECT COUNT(*) n FROM audit_log WHERE action='planning_release_checked'").get().n, 1);
  f.row.requirements = [weld];
  assert.equal((await f.save(4)).code, 'EVIDENCE_REMOVED');
  assert.equal((await f.read()).version, 4);
});

test('wrong weld identity, expired, changed, absent and nonconforming inspections fail closed', async t => {
  const f = await setup(t), r = inspection();
  f.row.requirements = [r];
  f.row.releaseStatus = 'released';
  assert.equal((await f.save()).code, 'INSPECTION_REVISION_CHANGED');
  r.weldRevision = revision;
  for (const [field, value, code] of [
    ['weldCompanyId', crypto.randomUUID(), 'INSPECTION_BLOCKED'], ['weldId', crypto.randomUUID(), 'INSPECTION_BLOCKED'],
    ['planningProjectId', 'P-26042', 'INSPECTION_BLOCKED'], ['planningCompanyId', 'two', 'INSPECTION_BLOCKED'],
    ['status', 'blocked', 'INSPECTION_BLOCKED'], ['revision', 'e'.repeat(64), 'INSPECTION_REVISION_CHANGED'],
    ['assessedAt', '2000-01-01T00:00:00Z', 'EVIDENCE_EXPIRED'], ['assessedAt', 'not-a-date', 'EVIDENCE_EXPIRED']
  ]) {
    f.weld[field] = value;
    assert.equal((await f.save()).code, code, field);
    delete f.weld[field];
  }
  r.url = url.replace(project.weldProjectId, crypto.randomUUID());
  assert.equal((await f.save()).code, 'INSPECTION_PROJECT_MISMATCH');
  r.url = url;
  delete f.env.CWS_PLANNING_INSPECTION_TOKEN;
  assert.equal((await f.save()).code, 'INSPECTION_UNAVAILABLE');
  delete f.env.CWS_PLANNING_INSPECTION_PROJECTS;
  assert.equal((await f.save()).code, 'INSPECTION_UNAVAILABLE');
  assert.equal((await f.read()).version, 2);
});

test('unpaired projects retain manual review, never receive remote confirmation', async t => {
  const f = await setup(t), r = inspection();
  delete f.env.CWS_PLANNING_INSPECTION_PROJECTS;
  assert.equal((await f.check(r)).status, 'manual');
  f.row.requirements = [r];
  f.row.releaseStatus = 'released';
  assert.equal((await f.save()).http, 200);
  assert.deepEqual(f.calls, []);
});

test('material identity, coverage, confirmation and freshness are not client-controlled', async t => {
  const f = await setup(t), r = material();
  f.row.requirements = [r];
  f.row.releaseStatus = 'released';
  for (const [field, value, code] of [
    ['version', 6, 'RESERVATION_MISMATCH'], ['materialResourceId', 'other', 'RESERVATION_MISMATCH'],
    ['planningCompanyId', 'two', 'RESERVATION_MISMATCH'], ['planningProjectId', 'other', 'RESERVATION_MISMATCH'],
    ['sourceTaskId', 'T-N01', 'RESERVATION_MISMATCH'], ['resourceStatus', 'blocked', 'RESERVATION_BLOCKED'],
    ['blockers', ['CONFIRMATION_REQUIRED'], 'RESERVATION_BLOCKED'], ['quantity', 2, 'RESERVATION_COVERAGE'],
    ['unit', 'st', 'RESERVATION_COVERAGE'], ['endDate', '2026-12-07T12:59:59Z', 'RESERVATION_COVERAGE'],
    ['assessedAt', new Date(Date.now() + 120000).toISOString(), 'EVIDENCE_EXPIRED']
  ]) {
    f.supply[field] = value;
    assert.equal((await f.save()).code, code, field);
    delete f.supply[field];
  }
  r.materialReservation.status = 'verified';
  assert.equal((await f.save()).code, 'DAY_PLANNING_INVALID');
  delete r.materialReservation.status;
  r.materialReservation.linkId = 'wrong';
  assert.equal((await f.save()).code, 'RESERVATION_LINK_INVALID');
  assert.equal((await f.read()).version, 2);
});

test('both move preview and confirmation recheck reservation and the inspection revision', async t => {
  const f = await setup(t);
  f.row.requirements = [material(), { ...inspection(), weldRevision: revision }];
  f.row.releaseStatus = 'released';
  assert.equal((await f.save()).http, 200);
  const input = { action: 'preview', assignmentIds: [f.row.id], baseVersion: 3, days: 1 };
  assert.equal((await f.move(input)).code, 'RESERVATION_COVERAGE');
  f.supply.endDate = '2026-12-08T13:00:00Z';
  const proposal = await f.move(input);
  assert.equal(proposal.http, 200, JSON.stringify(proposal));
  const command = { action: 'confirm', id: proposal.id, confirmed: true };
  f.weld.status = 'blocked';
  assert.equal((await f.move(command)).code, 'INSPECTION_BLOCKED');
  assert.equal((await f.read()).version, 3);
  f.weld.status = 'verified';
  assert.equal((await f.move(command)).http, 200);
  assert.equal((await f.read()).version, 4);
});

test('linked work needs a current full decision, including start and scenario confirmation', async t => {
  const f = await setup(t), r = material();
  f.row.requirements = [r];
  f.row.releaseStatus = 'released';
  for (const decision of ['incomplete', 'blocked', undefined, 'invalid', null]) {
    f.supply.executionStatus = decision;
    assert.equal((await f.check(r)).code, 'RESERVATION_BLOCKED');
    assert.equal((await f.save()).code, 'RESERVATION_BLOCKED');
  }
  f.supply.executionStatus = 'ready';
  f.supply.blockers = ['CONTROL_REQUIRED', 'Internal fixture only'];
  const denied = await f.save();
  assert.deepEqual(denied.details, { source: 'cws-material', reason: 'CONTROL_REQUIRED' });
  assert.match(denied.error, /CWS Materiaal/);
  assert.ok(!JSON.stringify(denied).includes('Internal fixture only'));
  f.supply.blockers = [];
  assert.equal((await f.save()).http, 200);
  f.supply.endDate = '2026-12-08T13:00:00Z';
  const proposal = await f.move({ action: 'preview', assignmentIds: [f.row.id], baseVersion: 3, days: 1 });
  assert.equal(proposal.http, 200);
  f.supply.executionStatus = 'incomplete';
  assert.equal((await f.move({ action: 'confirm', id: proposal.id, confirmed: true })).details.reason, 'INCOMPLETE');
  f.row.status = 'bezig';
  assert.equal((await f.save(3)).details.reason, 'INCOMPLETE');
  assert.equal((await f.read()).version, 3);
  f.supply.executionStatus = 'ready';
  assert.equal((await f.save(3)).http, 200);
});

test('standalone reservations preserve narrow verification and never waive a required check', async t => {
  const f = await setup(t), r = material();
  f.row.requirements = [r];
  f.supply.sourceTaskId = '';
  for (const decision of [undefined, 'incomplete']) {
    f.supply.executionStatus = decision;
    assert.equal((await f.check(r)).executionStatus, 'resource-only');
  }
  f.supply.blockers = ['CONTROL_REQUIRED'];
  assert.equal((await f.check(r)).details.reason, 'CONTROL_REQUIRED');
  f.supply.blockers = [];
  f.row.releaseStatus = 'released';
  assert.equal((await f.save()).http, 200);
  f.supply.executionStatus = 'blocked';
  f.row.status = 'bezig';
  assert.equal((await f.save(3)).code, 'RESERVATION_BLOCKED');
});

test('draft move reports coverage and source blockers before confirmation without booking', async t => {
  const f = await setup(t);
  f.row.requirements = [material()];
  assert.equal((await f.save()).http, 200);
  const input = { action: 'preview', assignmentIds: [f.row.id], baseVersion: 3, days: 1 };
  const proposal = await f.move(input);
  assert.equal(proposal.http, 200, JSON.stringify(proposal));
  assert.ok(proposal.warnings.some(w => w.code === 'RESERVATION_COVERAGE' && w.itemId === f.row.id));
  f.supply.blockers = ['ASSET_TRANSPORT'];
  const other = await f.move(input);
  assert.ok(other.warnings.some(w => w.code === 'RESERVATION_BLOCKED' && w.message.includes('transportperiode')));
  assert.equal((await f.read()).version, 3);
  assert.deepEqual(f.calls, ['readiness', 'readiness']);
  assert.equal((await f.move({ action: 'confirm', id: other.id, confirmed: true })).http, 200);
  assert.deepEqual(f.calls, ['readiness', 'readiness']);
});

test('no access across companies, viewer requests and revoked planning roles', async t => {
  const f = await setup(t);
  await f.db.prepare("INSERT INTO cws_memberships(company_id,email,role,active) VALUES('one','view@example.test','viewer',1)").run();
  assert.equal((await f.check(inspection(), 'view@example.test')).http, 403);
  assert.equal((await f.check(material(), 'view@example.test')).http, 403);
  assert.equal((await f.check(inspection(), owner, 'two')).code, 'EVIDENCE_PROJECT_INVALID');
  assert.deepEqual(f.calls, []);
  f.row.releaseStatus = 'released';
  f.row.requirements = [material()];
  await f.db.prepare("INSERT INTO cws_memberships(company_id,email,role,active) VALUES('one','second@example.test','admin',1)").run();
  const signedFetch = f.env.CWS_MATERIAL_SERVICE.fetch;
  f.env.CWS_MATERIAL_SERVICE.fetch = async request => {
    await f.db.prepare("UPDATE cws_memberships SET role='viewer' WHERE company_id='one' AND email=?").bind(owner).run();
    return signedFetch(request);
  };
  assert.notEqual((await f.save()).http, 200);
  assert.equal((await f.read()).version, 2);
});
