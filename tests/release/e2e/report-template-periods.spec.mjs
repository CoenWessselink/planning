import {test, expect} from '@playwright/test';
import {readFile} from 'node:fs/promises';
import {DEFAULT_STATE_JSON} from '../../../functions/api/_shared.js';
import { internalCompanyStorage } from '../helpers/internal-company.mjs';

test.use({storageState:internalCompanyStorage});

const headers = baseURL => ({Origin: new URL(baseURL).origin, 'X-CWS-Local-User-Email': 'local-admin@cws.test'});

function fixture(template = 'cap_week') {
  const state = JSON.parse(DEFAULT_STATE_JSON);
  const department = {id: 'REP-D', name: 'Report productie', active: true};
  const employee = {id: 'REP-E', name: 'Fictieve reportmedewerker', email: 'report@example.invalid', type: 'employee', dept: department.id, daily: 8, ma: 8, di: 8, wo: 8, do: 8, vr: 8, za: 0, zo: 0};
  state.ui.week = {year: 2026, week: 49};
  state.ui.reportTemplate = template;
  state.reports = {active: 'cap_week', templates: []};
  state.settings.tables.departments = [department];
  state.departments = {order: [department.id], byId: {[department.id]: department}};
  state.settings.tables.employees = [employee];
  state.resources = {order: [employee.id], byId: {[employee.id]: employee}};
  state.settings.calendar = {workweek: {1: true, 2: true, 3: true, 4: true, 5: true, 6: false, 0: false}, overrides: {}};
  state.projects = {order: [], byId: {}, deptHours: []};
  state.ganttV2 = {byProject: {}, ui: {}};
  for (const [id, nr, name, date, hours] of [
    ['REP-NOW', 'REP-01', 'Periode Nu', '2026-12-01', 3],
    ['REP-LATER', 'REP-02', 'Periode Later', '2027-01-05', 5],
  ]) {
    state.projects.order.push(id);
    state.projects.byId[id] = {id, nr, name, status: 'Ingepland', start: date.split('-').reverse().join('-'), needHours: hours, deptHours: {[department.id]: hours}};
    const task = id + '-TASK';
    state.ganttV2.byProject[id] = {
      rows: [{id: task, type: 'task', name: name + ' taak', department: department.id, resourceId: employee.id, duration: 1, hoursMode: 'manual', manualHours: hours, hours, progress: 0}],
      sched: {[task]: {start: date, end: date, workdays: 1}}, revisions: [],
    };
  }
  state.gantt = {hoursByDay: {}, sourcesByDay: {}};
  // Reports currently read the scenario allocation table. Mirror the two
  // scheduled tasks there so this regression isolates period selection.
  state.allocations = {byWeek: {
    '2026-W49': [{projectId: 'REP-NOW', resId: employee.id, hours: 3}],
    '2027-W01': [{projectId: 'REP-LATER', resId: employee.id, hours: 5}],
  }};
  state.planningAssignments = [];
  return state;
}

async function seed(request, baseURL, template) {
  expect(['localhost', '127.0.0.1', '[::1]']).toContain(new URL(baseURL).hostname);
  const h = headers(baseURL);
  const before = await request.get('/api/state?payload=raw-state', {headers: h});
  expect(before.ok()).toBe(true);
  const version = Number(before.headers()['x-cws-version']);
  const saved = await request.put('/api/state', {
    headers: {...h, 'X-CWS-Destructive-Intent': 'import', 'X-CWS-Destructive-Confirm': String(version)},
    data: {state: typeof template === 'object' ? template : fixture(template), baseVersion: version},
  });
  expect(saved.ok(), await saved.text()).toBe(true);
  const current = await request.get('/api/state?payload=raw-state', {headers: h});
  return {version: current.headers()['x-cws-version'], state: await current.json()};
}

async function open(page) {
  await page.clock.setFixedTime(new Date('2026-12-01T10:00:00Z'));
  await page.goto('/index.html?app=rapporten');
  await expect(page.locator('body')).toHaveAttribute('data-cws-ready', 'true');
  await expect(page.locator('#appFrame')).toHaveAttribute('data-loaded-app', 'rapporten');
  await expect.poll(() => page.evaluate(() => CWS.storageStatus.liveReadiness?.lightweight === true)).toBe(true);
  return page.frameLocator('#appFrame');
}

function observeWrites(page) {
  const writes = [];
  page.on('request', request => {
    if (new URL(request.url()).pathname.startsWith('/api/') && !['GET', 'HEAD', 'OPTIONS'].includes(request.method())) writes.push(request.method() + ' ' + new URL(request.url()).pathname);
  });
  return writes;
}

async function assertUnchanged(request, baseURL, before, writes) {
  const after = await request.get('/api/state?payload=raw-state', {headers: headers(baseURL)});
  expect(after.headers()['x-cws-version']).toBe(before.version);
  expect(await after.json()).toEqual(before.state);
  expect(writes).toEqual([]);
}

test('fixed report templates select their initial period; manual overrides and other templates keep the actual range', async ({page, request, baseURL}) => {
  const before = await seed(request, baseURL, 'cap_week'), writes = observeWrites(page);
  const frame = await open(page), scope = frame.locator('#scope');
  const later = () => frame.locator('#previewRows tr').filter({hasText: 'Periode Later'}).locator('td').last();
  await expect(scope).toHaveValue('week');
  await expect(later()).toHaveText('0');

  await frame.locator('#templates').getByText('Capaciteit per project (alle data)', {exact: true}).click();
  await expect(scope).toHaveValue('all');
  await expect(later()).toHaveText('5');
  await expect(frame.locator('#meta')).toContainText('8 uur');
  await expect(frame.locator('#meta')).toContainText('Alle weken');
  const download = page.waitForEvent('download');
  await frame.locator('#exportBtn').click();
  const file = await download;
  expect(file.suggestedFilename()).toContain('_all_');
  expect(await readFile(await file.path(), 'utf8')).toMatch(/"?REP-02\s+Periode Later"?,—,Ingepland,5(?:\r?\n|$)/);

  for (const title of ['Capaciteit per project (week)', 'Resource belasting (week)', 'Afdeling belasting (week)']) {
    await scope.selectOption('all');
    await frame.locator('#templates').getByText(title, {exact: true}).click();
    await expect(scope).toHaveValue('week');
    await expect(frame.locator('#title')).toHaveText(title);
    await expect(frame.locator('#meta')).toContainText('3 uur');
    await scope.selectOption('all');
    await frame.locator('#runBtn').click();
    await expect(scope).toHaveValue('all');
    await expect(frame.locator('#title')).toHaveText(title.replace('(week)', '(alle data)'));
    await expect(frame.locator('#meta')).toContainText('8 uur');
  }
  await frame.locator('#templates').getByText('Project KPI overzicht', {exact: true}).click();
  await expect(scope).toHaveValue('all');
  await expect(later()).toHaveText('5.0');
  await scope.selectOption('week');
  await frame.locator('#templates').getByText('Projecten per status', {exact: true}).click();
  await expect(scope).toHaveValue('week');
  await assertUnchanged(request, baseURL, before, writes);
});

test('the first report render honors a previously selected all-data template without writing business data', async ({page, request, baseURL}) => {
  const before = await seed(request, baseURL, 'cap_all'), writes = observeWrites(page);
  const frame = await open(page);
  await expect(frame.locator('#scope')).toHaveValue('all');
  await expect(frame.locator('#title')).toHaveText('Capaciteit per project (alle data)');
  await expect(frame.locator('#previewRows tr').filter({hasText: 'Periode Later'}).locator('td').last()).toHaveText('5');
  await frame.locator('#scope').selectOption('week');
  await expect(frame.locator('#title')).toHaveText('Capaciteit per project (week)');
  await expect(frame.locator('#meta')).toContainText('3 uur');
  await frame.locator('#runBtn').click();
  await expect(frame.locator('#scope')).toHaveValue('week');
  await assertUnchanged(request, baseURL, before, writes);
});

test('resource report company search keeps project selection, status and Live/A/B consistent in UI, CSV and print', async ({page, request, baseURL}) => {
  const state = fixture('cap_all');
  state.projects.byId['REP-NOW'].company = 'Voorbeeld Groep';
  state.projects.byId['REP-NOW'].client = 'Opdrachtgever Eén';
  state.projects.byId['REP-LATER'].company = 'Voorbeeld Groep';
  state.projects.byId['REP-LATER'].status = 'Gereed';
  state.projects.order.push('REP-OTHER');
  state.projects.byId['REP-OTHER'] = {id: 'REP-OTHER', nr: 'REP-03', name: 'Ander Project', company: 'Andere Groep', status: 'Ingepland'};
  state.ui.activeProjectId = 'REP-OTHER';
  // These legacy reports intentionally use resource allocations. Give each
  // scenario distinct totals so a filter or scenario leak changes the result.
  state.allocations = {byWeek: Object.fromEntries([
    ['', [3, 5, 7]], ['@A', [11, 13, 17]], ['@B', [21, 23, 27]],
  ].map(([suffix, hours]) => ['2026-W49' + suffix, state.projects.order.map((projectId, index) => ({projectId, resId: 'REP-E', hours: hours[index]}))]))};
  const before = await seed(request, baseURL, state), writes = observeWrites(page);
  const frame = await open(page), query = frame.locator('#q'), status = frame.locator('#status'), scenario = frame.locator('#scenarioSel');
  const rows = frame.locator('#previewRows tr'), meta = frame.locator('#meta');
  await expect(meta).toContainText('15 uur');
  await query.fill('  voorbeeld groep  ');
  await expect(rows).toHaveCount(2);
  await expect(rows).toContainText(['Periode Nu', 'Periode Later']);
  await expect(meta).toContainText('2 geselecteerde projecten');
  await expect(meta).toContainText('8 uur');
  await status.selectOption('Ingepland');
  await expect(rows).toHaveCount(1);
  await expect(rows).toContainText('Periode Nu');
  await expect(rows.locator('td').last()).toHaveText('3');

  for (const [value, hours] of [['A', '11'], ['B', '21'], ['', '3']]) {
    await scenario.selectOption(value);
    await expect(rows.locator('td').last()).toHaveText(hours);
    await expect(meta).toContainText('1 geselecteerde projecten');
    await expect(meta).toContainText(hours + ' uur');
    await expect(meta).toContainText('Scenario ' + (value || 'Live'));
  }
  await scenario.selectOption('A');
  for (const term of ['REP-01', 'Periode Nu', 'Opdrachtgever Eén', 'Voorbeeld Groep']) {
    await query.fill(term);
    await expect(rows).toHaveCount(1);
    await expect(rows).toContainText('Periode Nu');
    await expect(rows.locator('td').last()).toHaveText('11');
  }

  const download = page.waitForEvent('download');
  await frame.locator('#exportBtn').click();
  const file = await download, csv = await readFile(await file.path(), 'utf8');
  expect(file.suggestedFilename()).toBe('rapport_cap_all_all_A.csv');
  expect(csv).toMatch(/"?REP-01\s+Periode Nu"?,Opdrachtgever Eén,Ingepland,11(?:\r?\n|$)/);
  expect(csv).not.toContain('Periode Later');
  expect(csv).not.toContain('Ander Project');
  await frame.locator('#printBtn').click();
  await expect(frame.locator('#cwsPrintDialog')).toBeVisible();
  const print = frame.frameLocator('#cwsPrintPreview');
  await expect(print.locator('[data-print-row]')).toHaveCount(1);
  await expect(print.locator('[data-print-row]')).toContainText('Periode Nu');
  await expect(print.locator('[data-print-row] td').last()).toHaveText('11');
  await expect(print.locator('body')).toContainText('Scenario A');
  await expect(print.locator('body')).toContainText('Projectfilter: Voorbeeld Groep');
  await expect(print.locator('body')).not.toContainText('Periode Later');
  await expect(print.locator('body')).not.toContainText('Ander Project');
  await frame.getByRole('button', {name: 'Annuleren', exact: true}).click();

  await status.selectOption('Gereed');
  await expect(rows).toHaveCount(1);
  await expect(rows).toContainText('Periode Later');
  await expect(rows.locator('td').last()).toHaveText('13');
  await status.selectOption('Alle');
  await expect(rows).toHaveCount(2);
  await expect(meta).toContainText('24 uur');
  await query.fill('');
  await expect(rows).toHaveCount(3);
  await expect(meta).toContainText('41 uur');
  await assertUnchanged(request, baseURL, before, writes);
});

test('Gantt-only task hours use the shared capacity source in all-data, week, CSV and print without business writes', async ({page, request, baseURL}) => {
  const state = fixture('gantt_plan');
  state.allocations = {byWeek: {}};
  state.ui.activeProjectId = 'REP-NOW';
  // An existing catalogue gets the new built-in report in the view only.
  state.reports.templates = [{id: 'cap_all', title: 'Capaciteit per project (alle data)', tag: 'Capaciteit', desc: 'Bestaand rapport'}];
  const before = await seed(request, baseURL, state), writes = observeWrites(page);
  const frame = await open(page), scope = frame.locator('#scope');
  const hours = name => frame.locator('#previewRows tr').filter({hasText: name}).locator('td').last();
  await expect(frame.locator('#templates').getByText('Geplande taakuren (Gantt)', {exact: true})).toHaveCount(1);
  await expect(frame.locator('#title')).toHaveText('Geplande taakuren (Gantt) (alle data)');
  await expect(scope).toHaveValue('all');
  await expect(hours('Periode Nu')).toHaveText('3');
  await expect(hours('Periode Later')).toHaveText('5');
  await expect(frame.locator('#meta')).toContainText('8 uur');
  await expect(frame.locator('#kpis')).toContainText('Taakuren geselecteerde projecten');
  await expect(frame.locator('#reportSource')).toHaveText('Taakuren uit Gantt en Afdelingsplanning, gelijk aan Capaciteit');
  await expect(frame.locator('#h4')).toHaveText('Geplande taakuren');
  await expect(frame.locator('#scenarioSel')).toBeDisabled();
  await expect(frame.locator('#scenarioSel')).toHaveValue('');
  expect(await page.evaluate(() => CWS.getState().allocations.byWeek)).toEqual({});
  expect(await page.evaluate(() => CWS.getState().reports.templates)).toEqual(before.state.reports.templates);

  const download = page.waitForEvent('download');
  await frame.locator('#exportBtn').click();
  const file = await download, csv = await readFile(await file.path(), 'utf8');
  expect(file.suggestedFilename()).toBe('rapport_gantt_plan_all_Live.csv');
  expect(csv).toContain('Project,Opdrachtgever,Status,Geplande taakuren');
  expect(csv).toMatch(/"?REP-01\s+Periode Nu"?,—,Ingepland,3(?:\r?\n|$)/);
  expect(csv).toMatch(/"?REP-02\s+Periode Later"?,—,Ingepland,5(?:\r?\n|$)/);
  await frame.locator('#printBtn').click();
  await expect(frame.locator('#cwsPrintDialog')).toBeVisible();
  const print = frame.frameLocator('#cwsPrintPreview');
  await expect(print.locator('body')).toContainText('Taakuren uit Gantt en Afdelingsplanning, gelijk aan Capaciteit');
  await expect(print.locator('body')).toContainText('Geplande taakuren');
  await expect(print.locator('body')).toContainText('Periode Later');
  await frame.getByRole('button', {name: 'Annuleren', exact: true}).click();

  await scope.selectOption('week');
  await expect(frame.locator('#title')).toHaveText('Geplande taakuren (Gantt) (week)');
  await expect(hours('Periode Nu')).toHaveText('3');
  await expect(hours('Periode Later')).toHaveText('0');
  await expect(frame.locator('#meta')).toContainText('3 uur');
  await scope.selectOption('all');
  await frame.locator('#q').fill('Periode Later');
  await expect(frame.locator('#previewRows tr')).toHaveCount(1);
  await expect(frame.locator('#meta')).toContainText('5 uur');
  await frame.locator('#status').selectOption('Gereed');
  await expect(frame.locator('#meta')).toContainText('0 geselecteerde projecten');
  await assertUnchanged(request, baseURL, before, writes);
});

test('task-hour reports keep canonical moves, zero replacements, ISO years and manual planning while restoring resource scenarios', async ({page, request, baseURL}) => {
  const state = fixture('cap_all');
  state.allocations = {byWeek: {}};
  state.projects.byId['REP-NOW'].company = 'Fictieve moedermaatschappij';
  state.planningAssignments = [
    {id: 'REP-MOVE', sourceAssignmentId: 'gantt_2026-12-01_REP-D_REP-NOW_REP-NOW-TASK', sourceDate: '2026-12-01', sourceDepartmentId: 'REP-D', sourceProjectId: 'REP-NOW', sourceTaskId: 'REP-NOW-TASK', sourceHours: 3, projectId: 'REP-NOW', ganttTaskId: 'REP-NOW-TASK', departmentId: 'REP-D', date: '2026-12-08', hours: 3, hoursSource: 'gantt-override'},
    {id: 'REP-ZERO', sourceAssignmentId: 'gantt_2027-01-05_REP-D_REP-LATER_REP-LATER-TASK', sourceDate: '2027-01-05', sourceDepartmentId: 'REP-D', sourceProjectId: 'REP-LATER', sourceTaskId: 'REP-LATER-TASK', sourceHours: 5, projectId: 'REP-LATER', ganttTaskId: 'REP-LATER-TASK', departmentId: 'REP-D', date: '2027-01-05', hours: 0, hoursSource: 'gantt-override'},
    {id: 'REP-MANUAL', projectId: 'REP-NOW', departmentId: 'REP-D', date: '2026-12-01', hours: 2},
    {id: 'REP-OTHER-YEAR', projectId: 'REP-NOW', departmentId: 'REP-D', date: '2027-12-07', hours: 1},
    {id: 'REP-DELETED', projectId: 'DELETED-PROJECT', departmentId: 'REP-D', date: '2026-12-01', hours: 50},
  ];
  const before = await seed(request, baseURL, state), writes = observeWrites(page);
  const frame = await open(page), scenario = frame.locator('#scenarioSel');
  await scenario.selectOption('B');
  await frame.locator('#templates').getByText('Geplande taakuren (Gantt)', {exact: true}).click();
  await expect(scenario).toBeDisabled();
  await expect(scenario).toHaveValue('');
  await expect(frame.locator('#meta')).toContainText('6 uur');
  await expect(frame.locator('#previewRows tr').filter({hasText: 'Periode Later'}).locator('td').last()).toHaveText('0');
  await frame.locator('#scope').selectOption('week');
  await expect(frame.locator('#meta')).toContainText('2 uur');
  await frame.locator('#q').fill('moedermaatschappij');
  await expect(frame.locator('#previewRows tr')).toHaveCount(1);
  await expect(frame.locator('#previewRows tr')).toContainText('Periode Nu');
  await expect(frame.locator('#meta')).toContainText('2 uur');
  await page.evaluate(() => CWS.setUi(ui => { ui.week = {year: 2026, week: 50}; }));
  await frame.locator('#runBtn').click();
  await expect(frame.locator('#meta')).toContainText('3 uur');
  await frame.locator('#q').fill('');
  await frame.locator('#templates').getByText('Capaciteit per project (alle data)', {exact: true}).click();
  await expect(scenario).toBeEnabled();
  await expect(scenario).toHaveValue('B');
  await expect(frame.locator('#reportSource')).toHaveText('Resource-uren uit Planbord; taakuren staan in Geplande taakuren (Gantt)');
  await expect(frame.locator('#meta')).toContainText('0 uur');
  await assertUnchanged(request, baseURL, before, writes);
});
