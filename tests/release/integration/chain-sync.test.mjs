import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_STATE_JSON } from '../../../functions/api/_shared.js';
import { readActiveState, writeStateCAS } from '../../../functions/api/_state_storage.js';
import { scopedDatabase } from '../../../functions/api/_tenancy.js';
import { applyChainDates, importChainTasks, listChainTasks, saveChainStates } from '../../../functions/api/_chain_sync.js';
import { createMigratedDb } from '../helpers/d1-sqlite.mjs';
import { browserStoreHarness } from '../helpers/browser-store-vm.mjs';

const fresh = () => JSON.parse(DEFAULT_STATE_JSON);
const first = '2027-01-04', second = '2027-01-05', third = '2027-01-06', friday = '2027-01-08', monday = '2027-01-11';
const sc = (start, end = start) => ({ start, end });
const shift = [{ id: 'a', ...sc(friday) }];
const options = tasks => ({ tasks, linkId: 'inv-1', create: true, projectName: 'Bouw' });
function sender() {
  const state = fresh();
  state.projects.order.push('P');
  state.projects.byId.P = { id: 'P', name: 'Bouw', client: 'Private client' };
  state.settings.tables.departments = [{ id: 'D', name: 'Montage', active: true }];
  state.ganttV2.byProject.P = {
    rows: [
      { id: 'S', name: 'Fase', level: 0, type: 'summary' },
      { id: 'a', level: 1, parent: 'S', name: 'Kozijnen', type: 'task', hoursMode: 'manual', manualHours: 8, department: 'D', notes: 'Private note' },
      { id: 'b', level: 1, parent: 'S', name: 'Deuren', type: 'task', hoursMode: 'manual', manualHours: 4, department: 'D', predecessor: 'aFS' },
      { id: 'private', level: 0, name: 'Intern', type: 'task', predecessor: 'bFS', employeeIds: ['employee-secret'] },
      { id: 'later', level: 0, name: 'Voorraad', type: 'task', unscheduled: true }
    ],
    sched: { a: sc(first), b: sc(second), private: sc(third) },
    revisions: [{ snapshot: { sched: { a: sc(first) } } }]
  };
  return state;
}

test('sharing and partial import expose only dated tasks and internal dependencies of that selection', () => {
  const source = sender();
  assert.deepEqual(listChainTasks(source, 'P'), [
    { id: 'a', title: 'Kozijnen', ...sc(first) }, { id: 'b', title: 'Deuren', ...sc(second) },
    { id: 'private', title: 'Intern', ...sc(third) }
  ]);
  assert.deepEqual(listChainTasks(source, 'P', ['b']), [{ id: 'b', title: 'Deuren', ...sc(second) }]);
  assert.equal(listChainTasks(source, 'P', ['a', 'b'])[1].predecessor, 'aFS');
  source.projects.byId.P.deleted = true;
  assert.throws(() => listChainTasks(source, 'P'), {code: 'CHAIN_PROJECT_NOT_FOUND'});
});

test('approved date shifts successors around weekends and closures, recalculates capacity, board and phase, keeps history', () => {
  const state = sender();
  state.settings.calendar = { overrides: { [monday]: true } };
  state.gantt.hoursByDay = { [first]: {D: 10} };
  state.gantt.sourcesByDay = { [first]: {D: [{projectId:'P', taskId:'a', hours:8}, {projectId:'Other', hours:2}]} };
  const { impacts } = applyChainDates(state, 'P', shift);
  assert.deepEqual(impacts.map(t => [t.id,t.start,t.oldStart]), [['b','2027-01-12',second],['private','2027-01-13',third]]);
  const model = state.ganttV2.byProject.P;
  assert.equal(model.sched.S.end, '2027-01-12');
  assert.equal(model.sched.S.start, friday);
  assert.equal(model.revisions[0].snapshot.sched.a.start, first);
  assert.deepEqual(state.gantt.hoursByDay, { [first]: {D:2}, [friday]: {D:8}, '2027-01-12': {D:4} });
  assert.equal(globalThis.CWS_DayPlanningModel.list(state).find(row => row.ganttTaskId === 'b').date, '2027-01-12');
  assert.equal(globalThis.CWSPlanboardWorkModel.list(state).find(row => row.ganttTaskId === 'a').start, friday);
});

test('manual daily corrections follow task moves while explicit execution bookings retain their date', () => {
  const state = sender();
  state.ganttV2.byProject.P.rows[1].dailyHoursOverrides = { [first]: 6 };
  state.planningAssignments = [{ id: 'A', title: 'Geboekt', projectId:'P', ganttTaskId:'a', date: third, departmentId:'D',
    sourceDate:first, sourceAssignmentId:'gantt_'+first+'_D_P_a', sourceProjectId:'P', sourceTaskId:'a', sourceHours:6,
    sourceDepartmentId:'D', hours:6, hoursSource:'gantt-override', dayPlanningVersion:1, employeeIds:[] }];
  applyChainDates(state, 'P', shift);
  assert.deepEqual(state.ganttV2.byProject.P.rows[1].dailyHoursOverrides, { [friday]: 6 });
  const [booked] = state.planningAssignments;
  assert.equal(booked.date, third);
  assert.equal(booked.sourceDate, friday);
  assert.equal(booked.sourceAssignmentId, 'gantt_'+friday+'_D_P_a');
  assert.equal(globalThis.CWS_DayPlanningModel.list(state).filter(row => row.ganttTaskId === 'a').length, 1);
});

test('invalid, locked, closed and conflicting schedules never mutate the supplied plan', () => {
  for (const [configure, tasks] of [
    [model => { model.rows[1].progress = 5; }, shift],
    [model => { model.rows[1].datesLocked = true; }, shift],
    [model => { model.rows[0].datesLocked = true; }, shift],
    [model => { model.rows[0].locked = true; }, shift],
    [model => { model.rows[2].datesLocked = true; }, shift],
    [model => { model.rows[2].locked = true; }, shift],
    [model => { model.meta = {constructionClosures: [sc(monday)]}; }, shift],
    [model => { model.rows[1].predecessor = 'bFS'; }, shift],
    [() => {}, [{id: 'b',...sc(first)}]],
    [() => {}, [{id: 'a',...sc('2027-02-31')}]],
    [() => {}, [{id: '__proto__',...sc(first)}]],
    [() => {}, [{id: 'a',...sc('2027-01-09')}]],
    [() => {}, [...shift, ...shift]]
  ]) {
    const state = sender();
    configure(state.ganttV2.byProject.P);
    const before = structuredClone(state);
    assert.throws(() => applyChainDates(state, 'P', tasks), error => error.status === 409 || error.status === 400);
    assert.deepEqual(state, before);
  }
});

test('repeating paid adoption reuses one project, remaps dependencies, retains own resources and computes recipient hours', () => {
  const source = sender(), target = fresh();
  const tasks = listChainTasks(source,'P',['a','b']);
  const {projectId, added} = importChainTasks(target, options(tasks.map(t => ({...t, employeeIds:['secret'], notes:'private', hours:88}))));
  assert.equal(added, 2);
  assert.equal(target.projects.byId[projectId].name, 'Bouw');
  const [a,b] = target.ganttV2.byProject[projectId].rows;
  assert.notEqual(a.id, 'a');
  assert.equal(b.predecessor, a.id + 'FS');
  assert.equal(a.manualHours, null);
  assert.doesNotMatch(JSON.stringify(target), /secret|private|Private client|Intern/);
  assert.equal(globalThis.CWSPlanboardWorkModel.list(target).find(r=>r.ganttTaskId===a.id).start, first);
  Object.assign(a,{department:'Eigen', manualHours:3, name:'Lokale naam', notes:'eigen', hours:3});
  const repeat = importChainTasks(target, options(tasks));
  assert.equal(repeat.added, 0);
  assert.equal(repeat.updated, 0);
  assert.deepEqual(target.projects.order,[projectId]);
  applyChainDates(source,'P',shift);
  const updated = importChainTasks(target, {projectId, linkId:'inv-1', tasks:listChainTasks(source,'P',['a','b'])});
  assert.equal(updated.updated, 2);
  const model = target.ganttV2.byProject[projectId];
  assert.equal(model.rows[0].name, 'Lokale naam');
  assert.equal(model.rows[0].notes, 'eigen');
  assert.equal(model.sched[a.id].start, friday);
  assert.equal(model.sched[b.id].start, monday);
  assert.equal(target.gantt.hoursByDay[friday].Eigen, 3);
});

test('existing project local date conflicts and deletions require review, never a silent overwrite', () => {
  for (const conflict of ['move','remove']) {
    const target = sender(), source = sender(), tasks = listChainTasks(source,'P',['a']);
    const request = { ...options(tasks), projectId: 'P', create: false };
    importChainTasks(target, request);
    const m = target.ganttV2.byProject.P;
    assert.equal(m.rows.length, 6);
    if (conflict==='remove') m.rows.pop();
    else m.sched[m.rows.at(-1).id] = sc(third);
    const before = structuredClone(target);
    assert.throws(() => importChainTasks(target, {...request, tasks: shift}), { code: 'CHAIN_LOCAL_CONFLICT' });
    assert.deepEqual(target, before);
  }
});

test('incremental acceptances retain links through app hydration and never shift a pending imported task', async () => {
  const source = sender(), target = fresh();
  const { projectId } = importChainTasks(target, options(listChainTasks(source, 'P', ['b'])));
  const state = structuredClone((await browserStoreHarness(target)).state);
  const request = { linkId:'inv-1', projectId, importedIds:['b'] };
  const step = importChainTasks(state, { ...request, tasks: listChainTasks(source, 'P', ['a','b']) });
  assert.equal(step.added, 1);
  const [b, a] = state.ganttV2.byProject[projectId].rows;
  assert.equal(b.predecessor, a.id + 'FS');
  request.importedIds.push('a');
  applyChainDates(source, 'P', shift);
  const before = structuredClone(state);
  assert.throws(() => importChainTasks(state, { ...request, tasks: listChainTasks(source, 'P', ['a']) }), {code:'CHAIN_LOCAL_CONFLICT'});
  assert.deepEqual(state, before);
  const approved = importChainTasks(state, { ...request, tasks:listChainTasks(source, 'P', ['a','b']) });
  assert.equal(approved.updated, 2);
  assert.equal(state.ganttV2.byProject[projectId].sched[b.id].start, monday);
  delete state.ganttV2.byProject[projectId].meta;
  assert.throws(() => importChainTasks(state, { ...request, tasks:listChainTasks(source, 'P', ['a','b']) }), {code:'CHAIN_LOCAL_CONFLICT'});
});

async function twoCompanies(t) {
  const db = createMigratedDb();
  t.after(() => db.close());
  const other = scopedDatabase(db,'other');
  await writeStateCAS(other, { state:fresh(), baseVersion:0, email:'other@example.test' });
  const writes = ['internal','other'].map(tenantId => ({tenantId, state:sender(), baseVersion:1, email:tenantId+'@example.test'}));
  const statements = [db.prepare('INSERT INTO cws_chain_checks(id,allowed) VALUES(?,1)').bind('preflight')];
  return {db, other, writes, statements};
}

test('chain CAS applies both states and workflow once, including chunked state, and rejects stale versions', async t => {
  const {db,other,writes,statements} = await twoCompanies(t);
  writes[1].state.settings.long = 'x'.repeat(800000);
  const result = await saveChainStates(db,{writes,statements});
  assert.deepEqual(result.versions, {internal:2,other:2});
  assert.equal((await readActiveState(other)).state.settings.long.length, 800000);
  assert.equal((await readActiveState(db)).activeVersion, 2);
  await assert.rejects(saveChainStates(db,{writes,statements}), {code:'STATE_VERSION_CONFLICT'});
  assert.equal((await db.prepare('SELECT count(*) n FROM cws_chain_checks').first()).n, 1);
});

test('a concurrent recipient save after preparation rolls back workflow and sender change atomically', async t => {
  const {db,other,writes,statements} = await twoCompanies(t);
  const original = db.batch.bind(db);
  db.batch = async batch => {
    db.batch = original;
    await writeStateCAS(other,{state:{...fresh(),metadata:'winning-edit'},baseVersion:1,email:'planner@example.test'});
    return original(batch);
  };
  await assert.rejects(saveChainStates(db,{writes,statements}), {code:'STATE_VERSION_CONFLICT'});
  assert.equal((await readActiveState(db)).activeVersion,1);
  assert.equal((await readActiveState(other)).state.metadata,'winning-edit');
  assert.equal((await db.prepare('SELECT count(*) n FROM cws_chain_checks').first()).n,0);
});

test('failed authorisation precondition or batch error rolls back all agreement/state writes', async t => {
  const {db,other,writes,statements} = await twoCompanies(t);
  await assert.rejects(saveChainStates(db,{writes,statements:[...statements,db.prepare("INSERT INTO cws_chain_checks(id,allowed) VALUES('deny',0)")]}),/CWS_CHAIN_CHANGED/);
  db.failBatchAt = 8;
  await assert.rejects(saveChainStates(db,{writes,statements}),/INJECTED_BATCH_FAILURE/);
  assert.equal((await readActiveState(db)).activeVersion,1);
  assert.equal((await readActiveState(other)).activeVersion,1);
  assert.equal((await db.prepare('SELECT count(*) n FROM cws_chain_checks').first()).n,0);
});
