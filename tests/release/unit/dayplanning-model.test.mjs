import test from 'node:test';
import assert from 'node:assert/strict';
import '../../../js/core/dayplanning_model.js';
import '../../../js/core/capacity-r02-model.js';
const M = globalThis.CWS_DayPlanningModel;
const copy = value => JSON.parse(JSON.stringify(value));
const schedule = [{ start: '07:00', end: '12:00' }, { start: '12:30', end: '15:30' }];
function fixture() {
  const employees = ['Jan', 'Piet', 'Ahmed', 'Lisa', 'Mark'].map(name => ({ id: name, name, type: 'employee', departmentId: 'Productie', dept: 'Productie', daily: 8, ma: 8, planningMode: 'unique', workIntervals: copy(schedule), ...(name === 'Mark' ? { absences: [{ date: '2026-12-07', label: 'Verlof' }] } : {}) }));
  const machines = ['LB1', 'LB2', 'Boorlijn'].map(id => ({ id, name: id, type: 'machine', departmentId: 'Productie', planningMode: 'unique', workIntervals: copy(schedule), ...(id === 'LB2' ? { maintenance: [{ date: '2026-12-07', startTime: '10:00', endTime: '12:00' }] } : {}) }));
  const extras = [{ id: 'Afwerkplek', name: 'Afwerkplek A', type: 'workspace', departmentId: 'Productie', planningMode: 'unique', workIntervals: copy(schedule) }, { id: 'Klemmen', name: 'Hijsklemmen', type: 'tool', planningMode: 'pool', departmentId: 'Productie', quantity: 6, workIntervals: copy(schedule) }];
  const all = employees.concat(machines, extras);
  const st = { schemaVersion: 12, settings: { tables: { departments: [{ id: 'Productie', name: 'Productie' }] } }, resources: { order: all.map(r => r.id), byId: Object.fromEntries(all.map(r => [r.id, r])) }, projects: { byId: { Noord: { name: 'Hal Noord' }, Zuid: { name: 'Hal Zuid' } }, order: ['Noord', 'Zuid'], deptHours: [{ projectId: 'Noord', dept: 'Productie', hours: 12 }, { projectId: 'Zuid', dept: 'Productie', hours: 4 }] }, gantt: { sourcesByDay: {} }, ganttV2: { byProject: {} }, planningAssignments: [] };
  const task = (id, projectId, startTime, endTime, requiredPeople, employeeIds, hours, resourceBookings = [], requirements = []) => M.normalize({ id, dayPlanningVersion: 1, projectId, ganttTaskId: id, title: id, departmentId: 'Productie', date: '2026-12-07', startTime, endTime, requiredPeople, employeeIds, hours, resourceBookings, requirements, source: 'manual', hoursSource: 'manual-assignment' });
  st.planningAssignments = [task('N01', 'Noord', '07:00', '09:00', 2, ['Jan', 'Piet'], 4, [{ resourceId: 'LB1', quantity: 1 }, { resourceId: 'Klemmen', quantity: 4 }]), task('N02', 'Noord', '09:00', '12:00', 2, ['Jan'], 6, [{ resourceId: 'LB1', quantity: 1 }]), task('N03', 'Noord', '13:00', '14:00', 1, ['Jan'], 1), task('Z01', 'Zuid', '07:30', '09:30', 1, ['Ahmed'], 2, [{ resourceId: 'Boorlijn', quantity: 1 }]), task('Z02', 'Zuid', '13:00', '15:00', 1, ['Lisa'], 2, [{ resourceId: 'Afwerkplek', quantity: 1 }], [{ id: 'B2', type: 'material', label: 'Partij B2', status: 'pending', expectedAt: '2026-12-07T12:30' }])];
  return st;
}
test('Gantt free text is a hint, while real people and machines become typed bookings', () => {
  const st = fixture(), date = '2026-12-07';
  st.planningAssignments = [];
  st.resources.byId.Jan.name = 'Jan Willem';
  st.gantt.sourcesByDay[date] = { Productie: ['Werkplaats ploeg', 'Jan Willem', 'LB1'].map((resourceId, i) => ({ projectId: 'Noord', taskId: 'T' + i, resourceId, hours: 0.8 })) };
  const [unassigned, assigned, machine] = M.list(st);
  assert.deepEqual(unassigned.employeeIds, []); assert.deepEqual(unassigned.resourceBookings, []);
  assert.deepEqual(assigned.employeeIds, ['Jan']); assert.deepEqual(machine.employeeIds, []);
  assert.deepEqual(machine.resourceBookings, [{ resourceId: 'LB1', quantity: 1 }]);
  const assignment = M.materialize(st, unassigned, { hours: 0.83, employeeIds: ['Jan'], requiredPeople: 1, startTime: '08:00', endTime: '09:00' });
  assert.equal(M.applyToDraft(st, [assignment]).ok, true);
  st.planningAssignments[0].employeeIds.push('Werkplaats ploeg');
  const repaired = M.list(st)[0];
  assert.deepEqual(repaired.employeeIds, ['Jan']); assert.equal(repaired.hours, 0.83);
  assert.equal(M.metrics(st, [repaired]).assignedHours, 1);
  assert.equal(M.validate(st, [repaired]).errors.length, 0);
});

test('a stale employee counts no effort and causes precisely one error, independently of actual equipment', () => {
  const st = fixture(), item = { ...st.planningAssignments[0], employeeIds: ['Unknown'] };
  const errors = M.validate(st, [item]).errors.filter(e => e.resourceId === 'Unknown');
  assert.deepEqual(errors.map(e => e.code), ['EMPLOYEE_UNKNOWN']);
  assert.equal(M.metrics(st, [item]).assignedHours, 0);
});

test('approved B0 arithmetic keeps project budget, person effort, roster and machines separate', () => {
  const st = fixture(), before = JSON.stringify(st), result = M.metrics(st, M.list(st), '2026-12-07');
  assert.equal(result.requiredHours, 15); assert.equal(result.assignedHours, 12); assert.equal(result.unassignedHours, 3); assert.equal(result.rosterHours, 32); assert.equal(result.freeRosterHours, 20); assert.equal(result.machineHours, 7); assert.equal(result.byResource.Afwerkplek.hours, 2); assert.equal(result.byResource.Klemmen.quantityHours, 8);
  assert.equal(st.projects.deptHours.reduce((sum, row) => sum + row.hours, 0), 16);
  assert.equal(JSON.stringify(st), before); assert.equal(M.validate(st, st.planningAssignments).ok, true);
});
test('adding Piet changes assigned hours, not demand or shared machine hours', () => {
  const st = fixture(), item = { ...st.planningAssignments[1], employeeIds: ['Jan', 'Piet'] };
  const result = M.applyToDraft(st, [item]); assert.equal(result.ok, true);
  const total = M.metrics(st, M.list(st), '2026-12-07'); assert.equal(total.requiredHours, 15); assert.equal(total.assignedHours, 15); assert.equal(total.unassignedHours, 0); assert.equal(total.machineHours, 7); assert.equal(total.freeRosterHours, 17);
});
test('maintenance conflict rejects the complete batch without partial mutation', () => {
  const st = fixture(), before = JSON.stringify(st), shifted = M.shift(st.planningAssignments[3], { minutes: 30 }), invalid = { ...st.planningAssignments[1], resourceBookings: [{ resourceId: 'LB2', quantity: 1 }] };
  const result = M.applyToDraft(st, [shifted, invalid]); assert.equal(result.ok, false); assert.ok(result.errors.some(row => row.code === 'RESOURCE_BLOCKED')); assert.equal(JSON.stringify(st), before);
});
test('batch shifts people, machine and workplace through one canonical work package', () => {
  const st = fixture(), changes = st.planningAssignments.filter(row => row.projectId === 'Zuid').map(row => M.shift(row, { minutes: 30 }));
  assert.equal(M.applyToDraft(st, changes).ok, true); const z = st.planningAssignments.find(row => row.id === 'Z02'); assert.equal(z.startTime, '13:30'); assert.equal(z.endTime, '15:30'); assert.deepEqual(z.resourceBookings, [{ resourceId: 'Afwerkplek', quantity: 1 }]); assert.equal(z.requirements[0].status, 'pending'); assert.equal(M.metrics(st, M.list(st), '2026-12-07').assignedHours, 12);
});
test('pool capacity uses concurrent quantities rather than all reservations in a day', () => {
  const st = fixture(), item = copy(st.planningAssignments[3]); item.resourceBookings.push({ resourceId: 'Klemmen', quantity: 3 });
  assert.ok(M.validate(st, [item]).errors.some(row => row.code === 'RESOURCE_CONFLICT' && row.resourceId === 'Klemmen'));
  item.resourceBookings.at(-1).quantity = 2; assert.equal(M.validate(st, [item]).ok, true);
  item.startTime = '09:00'; item.endTime = '11:00'; item.resourceBookings.at(-1).quantity = 6; assert.equal(M.validate(st, [item]).ok, true);
});
test('release blocks incomplete crew, pending requirements and unknown roster', () => {
  const st = fixture(); assert.ok(M.validate(st, [{ ...st.planningAssignments[1], releaseStatus: 'released' }]).errors.some(row => row.code === 'MISSING_PEOPLE'));
  assert.ok(M.validate(st, [{ ...st.planningAssignments[4], releaseStatus: 'released' }]).errors.some(row => row.code === 'REQUIREMENT_PENDING'));
  const item = { ...st.planningAssignments[1], employeeIds: ['Jan', 'Piet'], releaseStatus: 'released' }; assert.equal(M.validate(st, [item]).ok, true);
  delete st.resources.byId.Piet.workIntervals; assert.ok(M.validate(st, [item]).errors.some(row => row.code === 'ROSTER_TIMES_UNKNOWN')); assert.equal(M.availability(st, 'Piet', '2026-12-07').hours, 8); assert.equal(M.availability(st, 'Piet', '2026-12-07').known, false);
});
test('breaks reduce people effort while a machine reservation stays continuous', () => {
  const st = fixture(), item = { ...st.planningAssignments[0], startTime: '11:00', endTime: '13:30' }; const result = M.metrics(st, [item], '2026-12-07'); assert.equal(result.assignedHours, 4); assert.equal(result.machineHours, 2.5);
  const unset = { ...st.resources.byId.Piet }; delete unset.daily; delete unset.ma; delete unset.workIntervals; st.resources.byId.Piet = unset;
  assert.equal(M.availability(st, 'Piet', '2026-12-07').hours, null); assert.equal(M.metrics(st, [item], '2026-12-07').rosterHours, null);
});
test('empty department and whole-period roster use the explicit context', () => {
  const st = fixture(); st.resources.byId.Site = { id: 'Site', name: 'Site', type: 'employee', departmentId: 'Montage', daily: 8, workIntervals: copy(schedule) };
  assert.equal(M.metrics(st, [], '2026-12-07', { departmentId: 'Montage' }).rosterHours, 8);
  assert.equal(M.metrics(st, [], '', { departmentId: 'Productie', start: '2026-12-07', end: '2026-12-08' }).rosterHours, 72);
});
test('source materialization and repeat moves replace exactly the original Gantt day', () => {
  const st = fixture(); st.planningAssignments = []; st.gantt.sourcesByDay = { '2026-12-07': { Productie: [{ projectId: 'Noord', taskId: 'T1', taskName: 'Lassen', hours: 6 }] }, '2026-12-08': { Productie: [{ projectId: 'Noord', taskId: 'T1', taskName: 'Lassen', hours: 4 }] } };
  const source = M.list(st)[0], item = M.materialize(st, source, { startTime: '09:00', endTime: '12:00', employeeIds: ['Jan', 'Piet'], requiredPeople: 2 });
  assert.equal(M.applyToDraft(st, [item]).ok, true); assert.equal(M.list(st).length, 2); assert.equal(M.list(st).reduce((sum, row) => sum + row.hours, 0), 10);
  assert.equal(M.applyToDraft(st, [M.shift(st.planningAssignments[0], { days: 2 })]).ok, true); assert.equal(M.list(st).length, 2); assert.equal(st.planningAssignments[0].sourceDate, '2026-12-07'); assert.equal(st.planningAssignments[0].sourceHours, 6);
});
test('remaining work preserves demand and origin without copying actual hours', () => {
  const st = fixture(), old = st.planningAssignments[1]; Object.assign(old, { actualHours: 2, remainingHours: 4 });
  const split = M.splitRemaining(st, old, { date: '2026-12-08', startTime: '07:00', endTime: '09:00', employeeIds: ['Jan', 'Piet'] });
  assert.equal(split.completed.hours, 2); assert.equal(split.completed.actualHours, 2); assert.equal(split.completed.remainingHours, 0); assert.equal(split.newItem.hours, 4); assert.equal(split.newItem.actualHours, null); assert.equal(split.newItem.carriedFromId, 'N02'); assert.equal(split.newItem.sourceAssignmentId, undefined);
  assert.equal(M.applyToDraft(st, [split.completed, split.newItem]).ok, true); assert.equal(M.list(st).reduce((sum, row) => sum + row.hours, 0), 15);
  assert.equal(M.metrics(st, [split.newItem], '2026-12-08').assignedHours, 4); assert.equal(M.metrics(st, [split.newItem], '2026-12-08').machineHours, 2);
});
test('locked schedule and invalid day crossing fail atomically', () => {
  const st = fixture(); st.planningAssignments[0].locked = true;
  assert.ok(M.applyToDraft(st, [M.shift(st.planningAssignments[0], { minutes: 30 })]).errors.some(row => row.code === 'LOCKED'));
  assert.equal(M.applyToDraft(st, [], { removeIds: ['N01'] }).ok, false);
  assert.ok(M.validate(st, [M.shift(st.planningAssignments[1], { minutes: 900 })]).errors.some(row => row.code === 'OUTSIDE_DAY'));
  assert.equal(M.isoWeekStart(2027, 1), '2027-01-04'); assert.deepEqual(M.isoWeekMeta('2027-01-01'), { year: 2026, week: 53 });
});
test('consumable quantities share one stock amount and legacy equipment remains compatible', () => {
  const st = fixture(); st.resources.byId.Wire = { id: 'Wire', name: 'Draad', type: 'material', planningMode: 'consumable', quantity: 10, unit: 'kg', departmentId: 'Productie' };
  const first = { ...st.planningAssignments[0], resourceBookings: [{ resourceId: 'Wire', quantity: 7 }] }, second = { ...st.planningAssignments[1], resourceBookings: [{ resourceId: 'Wire', quantity: 4 }] };
  assert.ok(M.validate(st, [first, second]).errors.some(row => row.code === 'STOCK_EXCEEDED'));
  assert.deepEqual(M.normalize({ equipmentIds: ['LB1'] }).resourceBookings, [{ resourceId: 'LB1', quantity: 1 }]);
  assert.deepEqual(M.normalize({ equipmentIds: ['LB1'], resourceBookings: [] }).resourceBookings, []);
});
test('remaining work never consumes the original stock reservation a second time', () => {
  const st = fixture(); st.resources.byId.Wire = { id: 'Wire', type: 'material', planningMode: 'consumable', quantity: 10, departmentId: 'Productie' };
  const old = st.planningAssignments[1]; old.resourceBookings.push({ resourceId: 'Wire', quantity: 7 }); old.actualHours = 2; old.remainingHours = 4;
  const split = M.splitRemaining(st, old, { date: '2026-12-08', startTime: '07:00', endTime: '09:00', employeeIds: ['Jan', 'Piet'] });
  assert.ok(split.completed.resourceBookings.some(row => row.resourceId === 'Wire')); assert.ok(!split.newItem.resourceBookings.some(row => row.resourceId === 'Wire'));
  assert.equal(M.applyToDraft(st, [split.completed, split.newItem]).ok, true);
});
test('settings employee master stays authoritative while day-only availability survives', () => {
  const st = fixture(); st.settings.tables.employees = [{ id: 'Piet', name: 'Peter', dept: 'Productie', ma: 0, daily: 6, active: true }];
  const piet = M.resources(st).find(row => row.id === 'Piet'); assert.equal(piet.name, 'Peter'); assert.equal(piet.ma, 0); assert.deepEqual(piet.workIntervals, schedule); assert.equal(M.availability(st, 'Piet', '2026-12-07').hours, 0);
});
test('native employee department edits override a previously projected department alias', () => {
  const st = fixture(); st.settings.tables.departments.push({ id: 'Montage', name: 'Assembly' });
  st.settings.tables.employees = [{ id: 'Piet', name: 'Peter', dept: 'Montage', departmentId: 'Productie' }];
  assert.equal(M.resources(st).find(row => row.id === 'Piet').departmentId, 'Montage');
  st.settings.tables.employees[0].dept = '';
  assert.equal(M.resources(st).find(row => row.id === 'Piet').departmentId, '');
});
test('invalid staffing input survives normalization as an error instead of becoming zero', () => {
  const st = fixture(), invalid = M.normalize({ ...st.planningAssignments[0], requiredPeople: 'not-a-number' });
  assert.ok(M.validate(st, [invalid]).errors.some(row => row.code === 'PEOPLE_INVALID'));
  assert.ok(M.validate(st, [M.normalize({ ...st.planningAssignments[0], actualHours: 'unknown' })]).errors.some(row => row.code === 'HOURS_INVALID'));
});
test('cancelling an assignment releases active capacity instead of failing its previous conflict', () => {
  const st = fixture(); st.planningAssignments[1].resourceBookings = [{ resourceId: 'LB2', quantity: 1 }];
  const result = M.applyToDraft(st, [{ ...st.planningAssignments[1], status: 'geannuleerd' }]); assert.equal(result.ok, true); assert.ok(!M.list(st).some(row => row.id === 'N02'));
});
test('alternate source strings cannot reserve the same source occurrence twice', () => {
  const st = fixture(); st.gantt.sourcesByDay = { '2026-12-07': { Productie: [{ projectId: 'Noord', taskId: 'Task', hours: 2 }] } }; st.planningAssignments = [];
  const first = M.materialize(st, M.list(st)[0], { startTime: '07:00', endTime: '09:00', employeeIds: ['Jan'], requiredPeople: 1 });
  const duplicate = { ...first, id: 'Other', sourceAssignmentId: 'alternate-string', employeeIds: ['Piet'] };
  assert.ok(M.validate(st, [first, duplicate]).errors.some(row => row.code === 'DUPLICATE_SOURCE'));
});
test('custom equipment and quantity pools are not reclassified as machines', () => {
  const st = fixture(); st.resources.byId.Custom = { id: 'Custom', type: 'equipment', customType: 'Magazijnkar', departmentId: 'Productie', planningMode: 'pool', quantity: 3 };
  const item = { ...st.planningAssignments[0], resourceBookings: [{ resourceId: 'Custom', quantity: 2 }, { resourceId: 'Klemmen', quantity: 4 }] };
  const result = M.metrics(st, [item], item.date); assert.equal(result.machineHours, 0); assert.equal(result.resourceHours, 4); assert.equal(result.byResource.Custom.quantityHours, 4);
});

test('splitting a backlog booking conserves demand and leaves reservations and actual work on its first part', () => {
  const st = fixture(), old = st.planningAssignments[0];
  Object.assign(old, { hours: 10.29, actualHours: 2, remainingHours: 8.29, requiredSkills: ['Lassen'], requirements: [{ id: 'draw', type: 'drawing', label: 'Tekening', status: 'pending' }] });
  const [first, second] = M.splitWork(st, old, { id: 'part-2', hours: 0.8 });
  assert.equal(first.hours, 9.49);
  assert.equal(second.hours, 0.8);
  assert.equal(second.ganttTaskId, old.ganttTaskId);
  assert.equal(second.carriedFromId, first.id);
  assert.equal(second.startTime, '');
  assert.deepEqual(first.employeeIds, old.employeeIds);
  assert.deepEqual(first.resourceBookings, old.resourceBookings);
  assert.deepEqual(second.employeeIds, []);
  assert.deepEqual(second.resourceBookings, []);
  assert.deepEqual(second.requiredSkills, old.requiredSkills);
  assert.deepEqual(second.requirements, old.requirements);
  assert.equal(first.actualHours, 2);
  assert.equal(second.actualHours, null);
  assert.equal(first.remainingHours, 7.49);
  assert.equal(second.remainingHours, 0.8);
  assert.ok(M.applyToDraft(st, [first, second]).ok);
  const items = M.list(copy(st)).filter(item => item.ganttTaskId === old.ganttTaskId);
  assert.equal(M.metrics(st, items).requiredHours, 10.29);
  assert.throws(() => M.splitWork(st, first, { id: second.id, hours: 1 }));
  for (const hours of [0, -1, first.hours, 99]) assert.throws(() => M.splitWork(st, first, { id: 'invalid', hours }));
});

test('moving an uncached Gantt day onto its next day keeps both source bookings and all project hours', t => {
  const st = fixture();
  st.planningAssignments = [];
  const first = '2026-12-07', second = '2026-12-08';
  const fallback = [first, second].map(date => ({
    id: 'gantt_' + date, projectId: 'Noord', ganttTaskId: 'N01', title: 'Samenstellen',
    departmentId: 'Productie', date, hours: 2, source: 'ganttV2'
  }));
  const previous = globalThis.CWS_InteractivePlanning;
  globalThis.CWS_InteractivePlanning = { assignmentsFromGantt: () => fallback };
  t.after(() => {
    if (previous === undefined) delete globalThis.CWS_InteractivePlanning;
    else globalThis.CWS_InteractivePlanning = previous;
  });
  const shifted = M.shift(M.list(st)[0], { days: 1 });
  assert.equal(M.applyToDraft(st, [shifted]).ok, true);
  assert.equal(st.planningAssignments[0].sourceDate, first);
  const items = M.list(st);
  assert.deepEqual(items.map(row => row.date), [second, second]);
  assert.equal(items.reduce((sum, item) => sum + item.hours, 0), 4);
});

test('cancelling linked work suppresses its original Gantt occurrence and releases all reservations until reopened', () => {
  const st = fixture();
  st.planningAssignments = [];
  st.ganttV2.byProject.Noord = { rows: [{ id: 'Task', name: 'Lassen', type: 'task', hours: 2 }], sched: {} };
  st.gantt.sourcesByDay = { '2026-12-07': { Productie: [{ projectId: 'Noord', taskId: 'Task', hours: 2, startTime: '09:00', endTime: '11:00', employeeIds: ['Jan'], resourceBookings: [{ resourceId: 'LB1', quantity: 1 }] }] } };
  const item = M.materialize(st, M.list(st)[0]);
  assert.equal(M.applyToDraft(st, [item]).ok, true);
  const cancelled = { ...item, status: 'geannuleerd' };
  assert.equal(M.applyToDraft(st, [cancelled]).ok, true);
  assert.deepEqual(M.list(copy(st)), []);
  assert.equal(M.list(st, { includeCancelled: true })[0].status, 'geannuleerd');
  assert.equal(M.metrics(st).assignedHours, 0);
  assert.equal(M.metrics(st).requiredHours, 0);
  assert.equal(M.metrics(st, M.list(st, { includeCancelled: true })).requiredHours, 0);
  assert.deepEqual(globalThis.CWS_CapacityModel.sourceRows(st), []);
  assert.equal(M.sourceTasks(st).find(row => row.id === 'Task').requiredHours, 0);
  assert.deepEqual(st.planningAssignments[0].employeeIds, ['Jan']);
  assert.deepEqual(st.planningAssignments[0].resourceBookings, [{ resourceId: 'LB1', quantity: 1 }]);
  assert.equal(M.materialize(st, cancelled.id).status, 'geannuleerd');
  assert.ok(M.validate(st, [{ ...item, id: 'OtherSourceOwner' }]).errors.some(row => row.code === 'DUPLICATE_SOURCE'));
  const other = M.normalize({ id: 'Replacement', projectId: 'Zuid', departmentId: 'Productie', date: item.date, startTime: item.startTime, endTime: item.endTime, hours: 2, employeeIds: ['Jan'], resourceBookings: [{ resourceId: 'LB1', quantity: 1 }] });
  assert.equal(M.applyToDraft(st, [other]).ok, true);
  assert.ok(M.validate(st, [{ ...cancelled, status: 'gepland' }]).errors.some(row => row.code === 'EMPLOYEE_CONFLICT'));
  assert.equal(M.applyToDraft(st, [{ ...cancelled, status: 'gepland' }], { removeIds: [other.id] }).ok, true);
  assert.equal(M.list(st).length, 1);
  assert.equal(M.metrics(st).requiredHours, 2);
  assert.equal(M.list(st)[0].sourceAssignmentId, item.sourceAssignmentId);
});

test('cancelled work cannot create active split or remaining work, including from a stale open form', () => {
  const st = fixture(), old = st.planningAssignments[1];
  old.remainingHours = 4;
  const stale = copy(old);
  old.status = 'geannuleerd';
  const before = JSON.stringify(st), options = { id: 'NEXT', hours: 2, date: '2026-12-08', startTime: '09:00', endTime: '11:00' };
  for (const source of [old, stale, old.id]) {
    assert.throws(() => M.splitWork(st, source, options), /Geannuleerd werk/);
    assert.throws(() => M.splitRemaining(st, source, options), /Geannuleerd werk/);
    assert.equal(JSON.stringify(st), before);
  }
  old.status = 'gepland';
  assert.equal(M.splitWork(st, old, options)[1].hours, 2);
  assert.equal(M.splitRemaining(st, old, options).newItem.hours, 4);
});

test('an explicit working-day override wins over the employee weekly pattern, in browser and server models', t => {
  const previous = globalThis.CWS_CapacityModel;
  t.after(() => { globalThis.CWS_CapacityModel = previous; });
  for (const capacityModel of [previous, undefined]) {
    globalThis.CWS_CapacityModel = capacityModel;
    const st = fixture(), person = st.resources.byId.Piet, day = '2026-12-07';
    person.workweek = { 1: false };
    person.overrides = { [day]: false };
    st.settings.employeeWork = { Piet: { overrides: { [day]: false } } };
    assert.equal(M.availability(st, 'Piet', day).hours, 8, 'canonical day override takes precedence over personal and weekly settings');
    delete person.overrides;
    st.settings.employeeWork.Piet.overrides[day] = true;
    assert.equal(M.availability(st, 'Piet', day).hours, 8, 'legacy explicit working day overrides the weekly pattern');
    delete st.settings.employeeWork.Piet.overrides;
    assert.equal(M.availability(st, 'Piet', day).hours, 0, 'without a day override the weekly pattern applies');
    delete person.workweek;
    st.settings.employeeWork.Piet.weekPattern = { mon: false };
    assert.equal(M.availability(st, 'Piet', day).hours, 0, 'legacy personal pattern is respected by the server');
    delete st.settings.employeeWork.Piet.weekPattern;
    person.workdays = 'Di,Wo,Do,Vr';
    assert.equal(M.availability(st, 'Piet', day).hours, 0, 'legacy workday names are respected by the server');
  }
});

test('server fallback respects the legacy company workweek and explicit extra working day', t => {
  const previous = globalThis.CWS_CapacityModel;
  delete globalThis.CWS_CapacityModel;
  t.after(() => { globalThis.CWS_CapacityModel = previous; });
  const st = fixture(), day = '2026-12-07';
  st.settings.nonWorking = { weekPattern: { mon: false }, overrides: {} };
  assert.equal(M.globalNonWorking(st, day), true);
  st.settings.nonWorking.overrides[day] = true;
  assert.equal(M.globalNonWorking(st, day), false);
});
