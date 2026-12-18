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

test('certificate release checks every assigned employee against the job date and respects optional conditions',()=>{
  const st=fixture(),job=copy(st.planningAssignments.find(row=>row.id==='N01'));
  job.releaseStatus='released';
  job.requirements=[{id:'safe-access',type:'certificate',label:'Toegang',status:'ready'}];
  st.resources.byId.Jan.planningCertificates=[{name:'Toegang',validUntil:'2026-12-07'}];
  st.resources.byId.Piet.planningCertificates=[{name:'Toegang',validUntil:'2026-12-06'}];
  const errors=()=>M.validate(st,[job]).errors.filter(e=>e.code==='CERTIFICATE_EXPIRED');
  assert.deepEqual(errors().map(e=>e.resourceId),['Piet']);
  job.requirements[0].critical=false;
  assert.equal(errors().length,0);
  assert.ok(M.validate(st,[job]).warnings.some(e=>e.resourceId==='Piet'&&e.code==='CERTIFICATE_EXPIRED'));
  job.requirements[0].critical=true;st.resources.byId.Piet.planningCertificates[0].validUntil='2027-01-01';
  assert.equal(errors().length,0);
});

test('WeldInspectPro references require the native project and weld inspection route',()=>{
  const base='https://app.weldinspectpro.com';
  const route='/projecten/10101010-0000-4000-8000-000000000001/lassen/12121212-0000-4000-8000-000000000001/inspectie';
  assert.equal(M.weldInspectionUrl(base+route+'/?lang=en#details'),base+route);
  const staging='https://r05-staging.planning-cop.pages.dev', preview='https://qa-910-1312.nen-1090-app.pages.dev';
  assert.equal(M.weldInspectionTarget(base+route,staging),preview+route);
  assert.equal(M.weldInspectionTarget(preview+route+'?lang=nl#x',staging),preview+route);
  assert.equal(M.weldInspectionUrl(preview+route,staging),base+route);
  assert.equal(M.weldInspectionUrl(preview+route),'');
  assert.equal(M.weldInspectionTarget(preview+route,'https://app.cws-planning.com'),'');
  assert.equal(M.weldInspectionTarget(base+route,'https://app.cws-planning.com'),base+route);
  assert.equal(M.weldInspectionTarget(preview+'.example'+route,staging),'');
  assert.equal(M.weldInspectionTarget(preview+route,staging+'.example'),'');
  assert.equal(M.weldInspectionTarget(preview.replace('https://','https://qa@')+route,staging),'');
  for(const candidate of [base,base+route.replace('lassen','werk'),base+route.replace('12121212','123'),base+route+'/bewerken','https://other.example'+route,'https://u@app.weldinspectpro.com'+route]){
    assert.equal(M.weldInspectionUrl(candidate),'');
  }
  const state=fixture(),job=state.planningAssignments[2];
  const validate=(url,status)=>M.validate(state,[{...job,releaseStatus:'released',requirements:[{id:'W12',type:'weld-inspection',label:'Las 12',critical:true,url,status}]}]);
  assert.ok(validate('','ready').errors.some(e=>e.code==='WELD_INSPECTION_LINK'));
  assert.ok(validate(base+route,'pending').errors.some(e=>e.code==='REQUIREMENT_PENDING'));
  assert.equal(validate(base+route,'ready').ok,true);
});

test('night shift preserves source demand, charges consumables once and rejects the whole shift on second-day absence', () => {
  const st=fixture();
  const item=M.materialize(st,st.planningAssignments[0]);
  Object.assign(item,{startTime:'22:00',endTime:'06:00',hours:15,remainingHours:7.5,employeeIds:['Jan'],
    requiredPeople:1,sourceAssignmentId:'source-night',resourceBookings:[{resourceId:'Paint',quantity:1}]});
  Object.assign(st.resources.byId.Jan,{ma:2,di:6,workIntervals:{ma:[{start:'22:00',end:'24:00'}],di:[{start:'00:00',end:'06:00'}]},
    breaks:[{start:'03:00',end:'03:30'}],absences:[{date:'2026-12-08',startTime:'05:00',endTime:'06:00'}]});
  st.resources.byId.Paint={id:'Paint',name:'Verf',type:'consumable',planningMode:'consumable',quantity:10};
  const rows=M.splitNightShift(st,item);
  assert.deepEqual(rows.map(row=>[row.date,row.hours,row.remainingHours]),[['2026-12-07',4,2],['2026-12-08',11,5.5]]);
  assert.equal(rows[1].sourceAssignmentId,undefined);
  assert.equal(rows[0].sourceAssignmentId,'source-night');
  assert.deepEqual(rows[1].resourceBookings,[]);
  const before=JSON.stringify(st.planningAssignments);
  const result=M.applyToDraft(st,rows);
  assert.ok(result.errors.some(error=>error.code==='RESOURCE_BLOCKED'&&error.itemId===rows[1].id));
  assert.equal(JSON.stringify(st.planningAssignments),before);
  assert.throws(()=>M.splitNightShift(st,{...item,actualHours:2}));
});

test('splitting a night shift again leaves independently booked hours and resources intact', () => {
  const st=fixture();
  const original=M.normalize({...st.planningAssignments[0],startTime:'22:00',endTime:'06:00',actualHours:null});
  const [first,second]=M.splitNightShift(st,original);
  second.actualHours=4.5;
  second.resourceBookings=[{resourceId:'LB2',quantity:1}];
  st.planningAssignments=[first,second];
  const snapshot=structuredClone(st.planningAssignments);
  assert.throws(()=>M.splitNightShift(st,{...first,endTime:'07:00'}),/boeking na middernacht/);
  assert.deepEqual(st.planningAssignments,snapshot);
});

test('unknown demand stays null while known zero and real timed reservations remain distinct',()=>{
 const st=fixture(),unknown={...st.planningAssignments[0],hours:null};
 assert.equal(M.normalize(unknown).hours,null);assert.equal(M.normalize({...unknown,hours:0}).hours,0);
 const check=M.validate(st,[unknown]);assert.equal(check.ok,true);assert.ok(check.warnings.some(x=>x.code==='HOURS_UNKNOWN'));
 assert.equal(M.validate(st,[{...unknown,releaseStatus:'released'}]).ok,false);
 const before=JSON.stringify(st.projects.deptHours);const metrics=M.metrics(st,[unknown,st.planningAssignments[1]]);
 assert.equal(metrics.requiredHours,null);assert.equal(metrics.knownRequiredHours,6);assert.equal(metrics.unknownHoursCount,1);assert.equal(metrics.requiredKnownCount,1);assert.equal(metrics.unassignedHours,null);assert.equal(metrics.overassignedHours,null);assert.equal(metrics.assignedHours,7);assert.equal(JSON.stringify(st.projects.deptHours),before);
 const noTimes={...unknown,startTime:'',endTime:'',employeeIds:[],resourceBookings:[]};assert.equal(M.validate(st,[noTimes]).ok,true);assert.equal(M.metrics(st,[noTimes]).assignedHours,0);
 assert.equal(M.applyToDraft(st,[unknown]).ok,true);const task=M.sourceTasks(st).find(x=>x.id===unknown.ganttTaskId);assert.equal(task.hours,null);assert.equal(task.unknownHoursCount,1);
});

test('reservation effort never becomes a second need and cannot conceal another project or day shortage',()=>{
 const st=fixture();st.planningAssignments=[];st.ganttV2.byProject.Noord={rows:[{id:'Task',name:'Forty hours',hours:40,manualHours:40}]};st.gantt.sourcesByDay={'2026-12-07':{Productie:[{projectId:'Noord',taskId:'Task',hours:40}]}};
 const booking=M.reservation(st,{id:'booking',projectId:'Noord',ganttTaskId:'Task',departmentId:'Productie',date:'2026-12-07',startTime:'07:00',endTime:'15:30',employeeIds:['Jan','Piet'],requiredPeople:2,hours:16});st.planningAssignments=[booking];let metrics=M.metrics(st);assert.equal(metrics.requiredHours,40);assert.equal(metrics.assignedHours,16);assert.equal(metrics.unassignedHours,24);assert.equal(M.sourceTasks(st).find(x=>x.id==='Task').hours,40);assert.equal(globalThis.CWS_CapacityModel.sourceRows(st).reduce((sum,row)=>sum+row.hours,0),40);
 const a={...booking,id:'needA',demandMode:'demand',hours:8,employeeIds:[],startTime:'',endTime:''},b={...a,id:'needB',projectId:'Zuid'};metrics=M.metrics(st,[a,b,booking]);assert.equal(metrics.unassignedHours,8);assert.equal(metrics.overassignedHours,8);
 metrics=M.metrics(st,[a,{...a,id:'next-day',date:'2026-12-08'},booking]);assert.equal(metrics.unassignedHours,8);
});
test('untimed daily-hours reservations consume known daily effort without inventing timestamps',()=>{
 const st=fixture();st.planningAssignments=[];delete st.resources.byId.Jan.workIntervals;
 const day=M.reservation(st,{id:'day',projectId:'Noord',departmentId:'Productie',date:'2026-12-07',employeeIds:['Jan'],requiredPeople:1,hours:8,bookingMode:'daily-hours'});
 assert.equal(day.startTime,'');assert.equal(day.endTime,'');assert.equal(M.assignedHours(st,day),8);assert.equal(M.validate(st,[day]).ok,true,JSON.stringify(M.validate(st,[day]).errors));assert.equal(M.resourceOpenings(st,M.resources(st).find(x=>x.id==='Jan'),day.date,[day]).free,0);
 const extra=M.reservation(st,{...day,id:'extra',hours:1});assert.ok(M.validate(st,[day,extra]).errors.some(x=>x.code==='DAILY_HOURS_EXCEEDED'));
});
test('explicit project transfer retains other bookings and original source demand with one moved reservation',()=>{
 const st=fixture(),before=copy(st.planningAssignments),result=M.transfer(st,['N01'],'Zuid',{operationId:'12345678-1234-1234-1234-123456789abc'});
 assert.equal(result.items.length,2);const moved=result.items.find(x=>x.id==='N01'),need=result.items.find(x=>x.id!==moved.id);assert.equal(moved.projectId,'Zuid');assert.equal(moved.ganttTaskId,'');assert.equal(moved.demandMode,'reservation');assert.equal(need.projectId,'Noord');assert.equal(need.hours,4);assert.deepEqual(need.employeeIds,[]);assert.equal(need.startTime,'');assert.equal(moved.transferFromTaskId,'N01');
 assert.equal(M.applyToDraft(st,result.items,{replacingIds:result.replacingIds,authorizedTransfers:['N01']}).ok,true);for(const row of before.slice(1))assert.deepEqual(st.planningAssignments.find(x=>x.id===row.id),row);assert.equal(M.metrics(st).requiredHours,15);assert.equal(M.metrics(st).assignedHours,12);
});

test('stable series identities preserve moved exceptions, earlier history and protected work in future edits',()=>{
 const st=fixture();st.planningAssignments=[st.planningAssignments[0]];const operationId='12345678-1234-1234-1234-123456789abc',created=M.createSeries(st,['N01'],{operationId,interval:'7',count:5});
 assert.equal(new Set(created.items.map(x=>x.id)).size,5);assert.equal(created.items[0].seriesId,created.items[4].seriesId);assert.deepEqual(M.createSeries(st,['N01'],{operationId,interval:'7',count:5}).items,created.items);assert.equal(M.applyToDraft(st,created.items).ok,true);
 const ids=created.items.map(x=>x.id),exception=M.shift(st.planningAssignments.find(x=>x.id===ids[2]),{days:1});assert.equal(M.applyToDraft(st,[exception]).ok,true);const historical=JSON.stringify(st.planningAssignments.find(x=>x.id===ids[0])),exceptionBefore=JSON.stringify(st.planningAssignments.find(x=>x.id===ids[2]));st.planningAssignments.find(x=>x.id===ids[3]).locked=true;
 const future=M.editSeries(st,ids[0],{scope:'future',today:'2026-12-15',patch:{title:'Future title'}});assert.deepEqual(future.skipped.map(x=>x.reason).sort(),['exception','history','protected']);assert.equal(future.items.length,2);assert.equal(M.applyToDraft(st,future.items).ok,true);assert.equal(JSON.stringify(st.planningAssignments.find(x=>x.id===ids[0])),historical);assert.equal(JSON.stringify(st.planningAssignments.find(x=>x.id===ids[2])),exceptionBefore);assert.equal(st.planningAssignments.find(x=>x.id===ids[1]).title,'Future title');
 const removal=M.editSeries(st,ids[1],{scope:'future',today:'2026-12-15',remove:true});assert.equal(M.applyToDraft(st,[],{removeIds:removal.removeIds}).ok,true);assert.ok(st.planningAssignments.some(x=>x.id===ids[0]));assert.ok(st.planningAssignments.some(x=>x.id===ids[2]));assert.ok(st.planningAssignments.some(x=>x.id===ids[3]));
});
test('series month boundaries clamp consistently and a conflict rejects the whole repeated batch',()=>{
 const st=fixture();st.planningAssignments=[{...st.planningAssignments[0],date:'2026-01-31',employeeIds:[],resourceBookings:[],startTime:'',endTime:''}];let rows=M.createSeries(st,['N01'],{operationId:'12345678-1234-1234-1234-123456789abc',interval:'month',count:2}).items;assert.deepEqual(rows.map(x=>x.date),['2026-02-28','2026-03-31']);
 const before=JSON.stringify(st);rows[1].employeeIds=['Unknown'];assert.equal(M.applyToDraft(st,rows).ok,false);assert.equal(JSON.stringify(st),before);
});

test('moving one crew or machine occurrence retains the other linked bookings and demand',()=>{
 for(const occurrence of [{kind:'employee',resourceId:'Jan'},{kind:'resource',resourceId:'LB1'}]){
  const st=fixture(),before=copy(st.planningAssignments),result=M.transfer(st,['N01'],'Zuid',{operationId:'12345678-1234-1234-1234-123456789abc',occurrence});assert.equal(result.transferredIds.length,1);const moved=result.items.find(x=>x.id===result.transferredIds[0]),remainder=result.items.find(x=>x.id==='N01');assert.notEqual(moved.id,'N01');assert.equal(remainder.projectId,'Noord');assert.equal(remainder.hours,4);assert.equal(moved.projectId,'Zuid');assert.equal(moved.ganttTaskId,'');assert.equal(moved.transferFromAssignmentId,'N01');
  if(occurrence.kind==='employee'){assert.deepEqual(remainder.employeeIds,['Piet']);assert.deepEqual(moved.employeeIds,['Jan']);assert.deepEqual(moved.resourceBookings,[]);assert.equal(remainder.resourceBookings.some(x=>x.resourceId==='LB1'),true);}else{assert.deepEqual(remainder.employeeIds,['Jan','Piet']);assert.equal(remainder.resourceBookings.some(x=>x.resourceId==='LB1'),false);assert.deepEqual(moved.employeeIds,[]);assert.deepEqual(moved.resourceBookings,[{resourceId:'LB1',quantity:1}]);}
  assert.equal(M.applyToDraft(st,result.items,{replacingIds:result.replacingIds,authorizedTransfers:['N01']}).ok,true);assert.equal(M.metrics(st).requiredHours,15);assert.equal(M.metrics(st).assignedHours,12);for(const row of before.slice(1))assert.deepEqual(st.planningAssignments.find(x=>x.id===row.id),row);
 }
});

test('unknown timed effort never appears as zero assigned or spare resource capacity',()=>{
 const st=fixture();st.planningAssignments=[];const item=M.reservation(st,{id:'unknown',projectId:'Noord',date:'2026-12-07',departmentId:'Productie',employeeIds:['Jan'],requiredPeople:1,hours:null});st.planningAssignments=[item];const metrics=M.metrics(st),person=M.resources(st).find(x=>x.id==='Jan');assert.equal(metrics.assignedHours,null);assert.equal(metrics.knownAssignedHours,0);assert.equal(metrics.unknownAssignedCount,1);assert.equal(metrics.unassignedHours,null);assert.equal(metrics.freeRosterHours,null);const load=M.resourceLoad(st,person,[item],item.date,item.date);assert.equal(load.planned,null);assert.equal(load.free,null);assert.equal(load.knownPlanned,0);assert.deepEqual(M.resourceOpenings(st,person,item.date,[item]),{known:false,slots:[],free:null,quantity:null});
});


test('daily effort limits separate employee and day, retain breaks, and exclude cancelled work',()=>{
 const st=fixture();st.planningAssignments=[];
 const row=(id,fields={})=>M.reservation(st,{id,projectId:'Noord',departmentId:'Productie',date:'2026-12-07',employeeIds:['Jan'],requiredPeople:1,hours:4,bookingMode:'daily-hours',...fields});
 const first=row('first'),second=row('second',{hours:8,employeeIds:['Piet']}),tomorrow=row('tomorrow',{hours:8,date:'2026-12-08'}),cancelled=row('cancelled',{hours:100,status:'geannuleerd'}),shared=row('shared',{hours:8,requiredPeople:2,employeeIds:['Jan','Ahmed']});
 let result=M.validate(st,[first,second,tomorrow,cancelled,shared]);assert.equal(result.ok,true,JSON.stringify(result.errors));
 const extra=row('extra',{hours:1});result=M.validate(st,[first,second,tomorrow,cancelled,shared,extra]);assert.deepEqual([...new Set(result.errors.filter(x=>x.code==='DAILY_HOURS_EXCEEDED').map(x=>x.resourceId))],['Jan']);
 const timed=row('timed',{startTime:'07:00',endTime:'15:30',hours:8,bookingMode:'fixed-times'});result=M.validate(st,[timed]);assert.equal(result.ok,true,JSON.stringify(result.errors));
 result=M.validate(st,[timed,extra]);assert.ok(result.errors.some(x=>x.code==='DAILY_HOURS_EXCEEDED'&&x.resourceId==='Jan'));
});


test('indexed openings and period loads retain all hidden bookings, stock, unknown effort and excluded IDs',()=>{
 const st=fixture();st.resources.byId.Stock={id:'Stock',type:'tool',planningMode:'consumable',quantity:20,name:'Stock'};
 st.planningAssignments.push(M.normalize({id:'stock-other-day',projectId:'Zuid',date:'2026-12-08',resourceBookings:[{resourceId:'Stock',quantity:7}],hours:null}),M.normalize({id:'unknown',projectId:'Zuid',date:'2026-12-07',employeeIds:['Mark'],hours:null}),M.normalize({id:'cancelled',projectId:'Zuid',date:'2026-12-07',employeeIds:['Jan'],startTime:'07:00',endTime:'16:00',hours:9,status:'geannuleerd'}));
 const all=M.list(st),catalogue=M.resources(st),context=M.calculationContext(st,catalogue,all);
 assert.deepEqual(M.metrics(st,all,'',{start:'2026-12-01',end:'2026-12-31',context}),M.metrics(st,all,'',{start:'2026-12-01',end:'2026-12-31'}));
 for(const resource of catalogue)for(const date of ['2026-12-07','2026-12-08']){
  for(const excludeId of [undefined,'N01'])assert.deepEqual(M.resourceOpenings(st,resource,date,all,{context,excludeId,startTime:'09:00',endTime:'12:00'}),M.resourceOpenings(st,resource,date,all,{excludeId,startTime:'09:00',endTime:'12:00'}));
  assert.deepEqual(M.resourceLoad(st,resource,all,'2026-12-07',date,{context}),M.resourceLoad(st,resource,all,'2026-12-07',date));
 }
 assert.equal(M.resourceOpenings(st,catalogue.find(r=>r.id==='Stock'),'2026-12-07',all,{context}).quantity,13);
 const different=all.filter(row=>row.id!=='N01');assert.deepEqual(M.resourceOpenings(st,catalogue[0],'2026-12-07',different,{context}),M.resourceOpenings(st,catalogue[0],'2026-12-07',different));
});
test('render reuse is limited to identical business data and full access scope',()=>{
 const st=fixture(),scope={companyId:'A',email:'admin@example.test',role:'admin',projectGrants:[]};let cached=M.renderContext(st,scope);
 const ui=copy(st);ui.ui={date:'2027-01-01',filters:{query:'hide other projects'}};assert.equal(M.renderContext(ui,scope,cached),cached);
 for(const mutate of [state=>state.planningAssignments[0].hours=5,state=>state.planningAssignments[0].employeeIds=['Ahmed'],state=>state.resources.byId.Jan.daily=2,state=>state.settings.calendar={overrides:{'2026-12-07':true}},state=>state.settings.planningCalendars={resources:{Jan:{weekly:{1:false}}}},state=>state.settings.employeeWork={Jan:{overrides:{'2026-12-07':false}}},state=>state.settings.tables.employees=[{id:'Jan',dept:'Other'}]]){const next=copy(st);mutate(next);assert.notEqual(M.renderContext(next,scope,cached),cached);}
 for(const changed of [{...scope,companyId:'B'},{...scope,email:'reader@example.test'},{...scope,role:'viewer'},{...scope,projectGrants:[{projectId:'Noord',role:'viewer'}]},{...scope,supportSession:{id:'support'}}])assert.notEqual(M.renderContext(st,changed,cached),cached);
 const changed=copy(st);changed.planningAssignments[0].employeeIds=['Ahmed'];const updated=M.renderContext(changed,scope,cached);assert.deepEqual(updated.all.find(row=>row.id==='N01').employeeIds,['Ahmed']);assert.notEqual(updated.context,cached.context);
});
