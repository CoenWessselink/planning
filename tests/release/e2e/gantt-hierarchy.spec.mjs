import {test, expect} from '@playwright/test';
import { selectApp } from '../helpers/app-navigation.mjs';
import {DEFAULT_STATE_JSON} from '../../../functions/api/_shared.js';
import { internalCompanyStorage } from '../helpers/internal-company.mjs';

test.use({storageState: internalCompanyStorage});

const PROJECT = 'hierarchy-e2e';
const REVISION = 'hierarchy-revision';
const ACTIONS = ['outdent', 'indent', 'up', 'down', 'duplicate', 'delete'];
const ORIGINAL_IDS = ['A', 'B', 'C', 'D'];
const ADMIN = 'local-admin@cws.test';

function fixture({locked = false, legacyParents = false} = {}) {
  const state = JSON.parse(DEFAULT_STATE_JSON);
  const department = {id: 'PR', name: 'Productie', code: 'PRO', active: true, color: '#548235'};
  state.settings.tables.departments = [department];
  state.settings.tables.employees = [];
  state.departments = {order: ['PR'], byId: {PR: {...department}}};
  state.settings.calendar = {workweek: {1: true, 2: true, 3: true, 4: true, 5: true, 6: false, 7: false}, overrides: {}};
  state.projects.order = [PROJECT];
  state.projects.byId = {[PROJECT]: {id: PROJECT, nr: 'HIER-001', name: 'Taakindeling proefproject', status: 'Ingepland', start: '30-11-2026', needHours: 640, deptHours: {PR: 640}}};
  state.projects.deptHours = [{id: 'hierarchy-budget', projectId: PROJECT, deptId: 'PR', hours: 640}];
  const task = (id, name, hours, predecessor = '') => ({id, name, type: 'task', level: 0, parent: '', department: 'PR', hoursMode: 'manual', manualHours: hours, hours, predecessor, colorKey: 'c1', locked: false});
  const rows = [
    {...task('A', 'Productie', 40, 'CFF'), locked, baselineStart: '2026-11-30', baselineEnd: '2026-12-04', feedback: 'Bestaande werkgegevens behouden', why: 'Goedgekeurde werkvoorbereiding'},
    task('B', 'Lassen', 8, 'AFS'),
    task('C', 'Controle', 5),
    task('D', 'Vrijgave', 3, 'BFS'),
  ];
  const sched = {
    A: {start: '2026-11-30', end: '2026-12-04', workdays: 5, explicitRange: true},
    B: {start: '2026-12-07', end: '2026-12-07', workdays: 1, explicitRange: true},
    C: {start: '2026-12-04', end: '2026-12-04', workdays: 1, explicitRange: true},
    D: {start: '2026-12-09', end: '2026-12-09', workdays: 1, explicitRange: true},
  };
  if(legacyParents){
    for(const entry of rows){entry.parent=['A','B'].includes(entry.id)?'PH1':'PH2';entry.level=1;}
    rows.splice(1,0,{id:'PH2',name:'Fase 2',type:'summary',level:0,parent:''});
    rows.unshift({id:'PH1',name:'Fase 1',type:'summary',level:0,parent:''});
  }
  // Match saved revision isolation metadata so hierarchy checks do not trigger
  // the existing unrelated legacy revision-marker migration during a save.
  state.ganttV2.byProject = {[PROJECT]: {rows, sched, revisions: [{id: REVISION, revNo: 'H01', revisionDate: '2026-11-27', status: 'Definitief', snapshot: {rows: structuredClone(rows), sched: structuredClone(sched), meta:{capacityExcludedFromRevision:true,capacityRevisionIsolation:'r02-revision-readonly-local-isolation'}}}]}};
  state.planningAssignments = [];
  return state;
}

function headers(baseURL, email = ADMIN) {
  return {'X-CWS-Local-User-Email': email, Origin: new URL(baseURL).origin};
}

async function seed(request, baseURL, options) {
  const auth = headers(baseURL);
  const existing = await request.get('/api/state?payload=raw-state', {headers: auth});
  expect(existing.ok()).toBe(true);
  const baseVersion = Number(existing.headers()['x-cws-version'] || 0);
  const saved = await request.put('/api/state', {
    headers: {...auth, 'X-CWS-Destructive-Intent': 'import', 'X-CWS-Destructive-Confirm': String(baseVersion)},
    data: {baseVersion, state: fixture(options)},
  });
  expect(saved.ok(), await saved.text()).toBe(true);
}

async function enableMobileEditing(page) {
  await expect(page.locator('html')).toHaveAttribute('data-mobile-mode', 'view');
  await page.locator('[data-mobile-action="currentMode"]').tap();
  await page.locator('#mobileSheet [data-mobile-action="mode"]').tap();
  await expect(page.frameLocator('#appFrame').locator('html')).toHaveAttribute('data-mobile-mode', 'edit');
}

async function open(page, {mobile = false, legacyColumns = false, rowCount = 4} = {}) {
  if (legacyColumns) await page.addInitScript(() => {
    localStorage.setItem('cws.gantt.visibleColumns.v20', JSON.stringify(['rowno', 'name', 'start', 'end', 'hours', 'department']));
    localStorage.setItem('cws.gantt.columnOrder.v28', JSON.stringify(['name', 'rowno', 'department', 'start', 'end', 'hours']));
  });
  await page.goto('/index.html?app=gantt', {waitUntil: 'domcontentloaded'});
  await expect(page.locator('body')).toHaveAttribute('data-cws-ready', 'true');
  if (mobile) await enableMobileEditing(page);
  const iframe = page.frameLocator('#appFrame');
  await expect(iframe.locator(mobile ? '#mobileGanttList [data-mobile-row]' : '#tableRows tr[data-id]')).toHaveCount(rowCount);
  const frame = await (await page.locator('#appFrame').elementHandle()).contentFrame();
  await expect.poll(() => frame.evaluate(() => !!window.CWS_GanttFrameAPI)).toBe(true);
  return frame;
}

const model = frame => frame.evaluate(() => CWS_GanttFrameAPI.getModel());
const ui = frame => frame.evaluate(() => CWS_GanttFrameAPI.getUi());
const row = (frame, id) => frame.locator(`#tableRows tr[data-id="${id}"]`);
const action = (frame, id, operation) => row(frame, id).locator(`[data-action="${operation}"]`);
const mobileRow = (frame, id) => frame.locator(`#mobileGanttList [data-mobile-row="${id}"]`);
const mobileAction = (frame, id, operation) => mobileRow(frame, id).locator(`[data-action="${operation}"]`);
const ids = async frame => (await model(frame)).rows.map(item => item.id);
const budget = page => page.evaluate(() => JSON.stringify(CWS.getState().projects));
const phaseFor = (value, child = 'A') => value.rows.find(item => item.id === value.rows.find(item => item.id === child)?.parent);

function originalWork(value) {
  return ORIGINAL_IDS.map(id => {
    const item = value.rows.find(entry => entry.id === id);
    const {name, parent, level, _displayNo, ...work} = item;
    return {work, schedule: value.sched[id]};
  });
}

async function persist(page) {
  expect(await page.evaluate(() => CWS.persistNow('hierarchy-browser-proof'))).toBe(true);
  await expect.poll(() => page.evaluate(() => CWS.storageStatus.unsynced)).toBe(false);
}

async function remoteState(request, baseURL) {
  const response = await request.get('/api/state?payload=raw-state', {headers: headers(baseURL)});
  expect(response.ok()).toBe(true);
  return response.json();
}

async function phaseAfterIndent(frame) {
  await action(frame, 'B', 'indent').click();
  await expect.poll(async () => phaseFor(await model(frame))?.type).toBe('summary');
  return phaseFor(await model(frame)).id;
}

test.describe('Gantt task hierarchy — desktop and persisted data', () => {
  test.use({viewport: {width: 1440, height: 1000}});
  test.beforeEach(async ({request, baseURL}) => seed(request, baseURL));

  test('legacy rows with noncontiguous recorded parents render as complete phases without saving until an explicit edit',async({page,request,baseURL})=>{
    await seed(request,baseURL,{legacyParents:true});
    const rawBefore=(await remoteState(request,baseURL)).ganttV2.byProject[PROJECT];
    expect(rawBefore.rows.map(entry=>entry.id)).toEqual(['PH1','A','PH2','B','C','D']);
    const frame=await open(page,{rowCount:6}),before=await model(frame),work=originalWork(before);
    expect(await frame.locator('#tableRows tr[data-id]').evaluateAll(nodes=>nodes.map(node=>node.dataset.id))).toEqual(['PH1','A','B','PH2','C','D']);
    await expect(row(frame,'PH1').locator('.r02-hours-total')).toHaveText('48');
    await expect(row(frame,'PH2').locator('.r02-hours-total')).toHaveText('8');
    await frame.locator('[data-collapse="PH1"]').click();
    expect(await frame.locator('#tableRows tr[data-id]').evaluateAll(nodes=>nodes.map(node=>node.dataset.id))).toEqual(['PH1','PH2','C','D']);
    await frame.locator('[data-collapse="PH1"]').click();
    const printed=await frame.evaluate(()=>CWS_GANTT_PRINT_SOURCE.getBwsPrintModel({scope:'all'}));
    expect(printed.rows.map(entry=>entry.id)).toEqual(['PH1','A','B','PH2','C','D']);
    expect(printed.rows.find(entry=>entry.id==='PH1')).toMatchObject({hours:48,start:'2026-11-30',end:'2026-12-07'});
    expect(await model(frame)).toEqual(before);
    expect((await remoteState(request,baseURL)).ganttV2.byProject[PROJECT]).toEqual(rawBefore);
    await action(frame,'B','up').click();
    await expect.poll(()=>ids(frame)).toEqual(['PH1','B','A','PH2','C','D']);
    expect(originalWork(await model(frame))).toEqual(work);
    await persist(page);
    const saved=(await remoteState(request,baseURL)).ganttV2.byProject[PROJECT];
    expect(saved.rows.map(entry=>entry.id)).toEqual(['PH1','B','A','PH2','C','D']);
    expect(saved.rows.filter(entry=>['A','B'].includes(entry.id)).every(entry=>entry.parent==='PH1')).toBe(true);
    expect(saved.revisions).toEqual(rawBefore.revisions);
    expect(originalWork(saved)).toEqual(work);
  });

  test('legacy column preferences keep six real row actions and indentation is reversible without changing leaf work or the project budget', async ({page, request, baseURL}, testInfo) => {
    const frame = await open(page, {legacyColumns: true});
    const before = await model(frame), beforeBudget = await budget(page), work = originalWork(before);
    expect(await frame.locator('#ganttHead th').evaluateAll(nodes => nodes.map(node => node.dataset.col))).toEqual(['actions', 'name', 'rowno', 'department', 'start', 'end', 'hours']);
    expect(await row(frame, 'B').locator('[data-hierarchy-row] [data-action]').evaluateAll(nodes => nodes.map(node => node.dataset.action))).toEqual(ACTIONS);
    for (const operation of ACTIONS) await expect(action(frame, 'B', operation)).toBeVisible();
    await expect(action(frame, 'A', 'indent')).toBeDisabled();
    await expect(action(frame, 'A', 'outdent')).toBeDisabled();
    await expect(action(frame, 'A', 'up')).toBeDisabled();
    await expect(action(frame, 'D', 'down')).toBeDisabled();

    const phase = await phaseAfterIndent(frame), indented = await model(frame);
    expect(indented.rows).toHaveLength(5);
    expect(indented.rows.filter(item => item.type === 'summary').map(item => item.id)).toEqual([phase]);
    expect(indented.rows.filter(item => item.parent === phase).map(item => item.id)).toEqual(['A', 'B']);
    expect(indented.rows.find(item => item.id === 'A').name).toContain('eigen werk');
    expect(originalWork(indented)).toEqual(work);
    expect(await budget(page)).toBe(beforeBudget);
    await expect(row(frame, phase).locator('.r02-hours-total')).toHaveText('48');
    expect(indented.sched[phase]).toMatchObject({start: '2026-11-30', end: '2026-12-07'});
    expect((await ui(frame)).selectedRows).toEqual(['B']);
    await expect(row(frame, 'B')).toHaveClass(/selected/);
    await testInfo.attach('hierarchy-desktop-40-plus-8', {body: await page.screenshot(), contentType: 'image/png'});

    await frame.locator('#undoBtn').click();
    await expect.poll(() => ids(frame)).toEqual(ORIGINAL_IDS);
    expect(originalWork(await model(frame))).toEqual(work);
    expect((await ui(frame)).selectedRows).toEqual(['B']);
    await frame.locator('#redoBtn').click();
    await expect.poll(async () => phaseFor(await model(frame))?.id).toBe(phase);
    expect((await ui(frame)).selectedRows).toEqual(['B']);

    await persist(page);
    const stored = (await remoteState(request, baseURL)).ganttV2.byProject[PROJECT];
    expect(stored.rows.map(item => item.id)).toEqual([phase, 'A', 'B', 'C', 'D']);
    expect(originalWork(stored)).toEqual(work);
    await page.reload({waitUntil: 'domcontentloaded'});
    await expect(page.locator('body')).toHaveAttribute('data-cws-ready', 'true');
    const reloaded = await (await page.locator('#appFrame').elementHandle()).contentFrame();
    await expect(row(reloaded, phase).locator('.r02-hours-total')).toHaveText('48');
    await action(reloaded, 'B', 'outdent').click();
    await expect.poll(() => ids(reloaded)).toEqual(ORIGINAL_IDS);
    const restored = await model(reloaded);
    expect(restored.rows.find(item => item.id === 'A').name).toBe('Productie');
    expect(restored.rows.every(item => item.type === 'task' && item.parent === '' && item.level === 0)).toBe(true);
    expect(originalWork(restored)).toEqual(work);
    expect(await budget(page)).toBe(beforeBudget);
    await persist(page);
    expect((await remoteState(request, baseURL)).ganttV2.byProject[PROJECT].rows.map(item => item.id)).toEqual(ORIGINAL_IDS);
  });

  test('up and down move a collapsed phase with its whole subtree while keeping dates, hours, selection and collapse state', async ({page}, testInfo) => {
    const frame = await open(page), work = originalWork(await model(frame));
    await frame.evaluate(() => document.fonts.ready);
    const layout = await frame.evaluate(() => {
      const bounds = selector => {
        const box = document.querySelector(selector).getBoundingClientRect();
        return {left: box.left, right: box.right, width: box.width, height: box.height};
      };
      return {
        viewport: innerWidth,
        head: bounds('#ganttHead th[data-col="actions"]'),
        actions: bounds('#tableRows tr[data-id="B"] td[data-col="actions"]'),
        hours: bounds('#tableRows tr[data-id="B"] td[data-col="hours"]'),
        end: bounds('#tableRows tr[data-id="B"] td[data-col="end"]'),
        buttons: Array.from(document.querySelectorAll('#tableRows tr[data-id="B"] [data-action]'), button => {
          const box = button.getBoundingClientRect();
          return {left: box.left, right: box.right};
        }),
      };
    });
    expect(Math.abs(layout.head.left - layout.actions.left)).toBeLessThan(1);
    expect(Math.abs(layout.head.right - layout.actions.right)).toBeLessThan(1);
    expect(layout.head.left).toBeGreaterThanOrEqual(0);
    expect(layout.head.right).toBeLessThanOrEqual(layout.viewport + 1);
    expect(layout.hours.left).toBeGreaterThanOrEqual(layout.actions.right - 1);
    expect(layout.end.left).toBeGreaterThanOrEqual(layout.actions.right - 1);
    for (const button of layout.buttons) {
      expect(button.left).toBeGreaterThanOrEqual(layout.actions.left);
      expect(button.right).toBeLessThanOrEqual(layout.actions.right + 1);
    }
    await testInfo.attach('hierarchy-actions-aligned-with-header', {body: await page.screenshot(), contentType: 'image/png'});
    const phase = await phaseAfterIndent(frame);
    await frame.locator(`[data-collapse="${phase}"]`).click();
    await expect(frame.locator('#tableRows tr[data-id]')).toHaveCount(3);
    await action(frame, phase, 'down').click();
    await expect.poll(() => ids(frame)).toEqual(['C', phase, 'A', 'B', 'D']);
    expect(await frame.locator('#tableRows tr[data-id]').evaluateAll(nodes => nodes.map(node => node.dataset.id))).toEqual(['C', phase, 'D']);
    await expect(frame.locator(`[data-collapse="${phase}"]`)).toHaveAttribute('aria-expanded', 'false');
    expect((await ui(frame)).selectedRows).toEqual([phase]);
    expect(originalWork(await model(frame))).toEqual(work);
    await action(frame, phase, 'up').click();
    await expect.poll(() => ids(frame)).toEqual([phase, 'A', 'B', 'C', 'D']);
    await expect(frame.locator('#tableRows tr[data-id]')).toHaveCount(3);
    expect(originalWork(await model(frame))).toEqual(work);
    await frame.locator(`[data-collapse="${phase}"]`).click();
    await expect(frame.locator('#tableRows tr[data-id]')).toHaveCount(5);
    expect((await ui(frame)).selectedRows).toEqual([phase]);
  });

  test('bulk selection indents two tasks together and toolbar and context actions use the same hierarchy behavior', async ({page}) => {
    const frame = await open(page), work = originalWork(await model(frame)), beforeBudget = await budget(page);
    await row(frame, 'B').locator('.r02-row-select').click();
    await row(frame, 'C').locator('.r02-row-select').click();
    await expect(frame.locator('#bulkCount')).toHaveText('2 geselecteerd');
    await frame.locator('#r02Bulk [data-hierarchy-selection="indent"]').click();
    const value = await model(frame), phase = phaseFor(value).id;
    expect(value.rows.filter(item => item.parent === phase).map(item => item.id)).toEqual(['A', 'B', 'C']);
    expect((await ui(frame)).selectedRows).toEqual(['B', 'C']);
    await expect(row(frame, phase).locator('.r02-hours-total')).toHaveText('53');
    expect(originalWork(value)).toEqual(work);
    await frame.locator('#r02Bulk [data-hierarchy-selection="outdent"]').click();
    await expect.poll(() => ids(frame)).toEqual(ORIGINAL_IDS);
    expect((await ui(frame)).selectedRows).toEqual(['B', 'C']);
    expect(originalWork(await model(frame))).toEqual(work);
    expect(await budget(page)).toBe(beforeBudget);

    await frame.locator('#bulkClearBtn').click();
    await row(frame, 'B').locator('.r02-row-select').click();
    for (const [id, operation] of [['outdentBtn', 'outdent'], ['indentBtn', 'indent'], ['moveUpBtn', 'up'], ['moveDownBtn', 'down'], ['copySelectionBtn', 'duplicate']]) {
      await expect(frame.locator('#' + id)).toHaveAttribute('data-hierarchy-selection', operation);
    }
    await frame.locator('.r02-menu>summary').filter({hasText: 'Taken & fasen'}).click();
    await frame.locator('#indentBtn').click();
    await expect.poll(async () => phaseFor(await model(frame))?.type).toBe('summary');
    await frame.locator('.r02-menu>summary').filter({hasText: 'Taken & fasen'}).click();
    await row(frame, 'B').locator('.r02-row-menu').click();
    await frame.locator('[data-ctx-action="outdent"]').click();
    await expect.poll(() => ids(frame)).toEqual(ORIGINAL_IDS);
    expect(originalWork(await model(frame))).toEqual(work);
  });

  test('copying a phase remaps internal dependencies, keeps external links and deleting requires the actual subtree count with cancel and undo', async ({page, request, baseURL}) => {
    const frame = await open(page), beforeBudget = await budget(page);
    const phase = await phaseAfterIndent(frame), original = await model(frame);
    await action(frame, phase, 'duplicate').click();
    await expect.poll(async () => (await model(frame)).rows.length).toBe(8);
    const copied = await model(frame), copyPhase = copied.rows.find(item => item.type === 'summary' && item.id !== phase);
    const children = copied.rows.filter(item => item.parent === copyPhase.id);
    expect(children).toHaveLength(2);
    const copyA = children.find(item => item.manualHours === 40), copyB = children.find(item => item.manualHours === 8);
    expect(copyA.id).not.toBe('A');
    expect(copyB.id).not.toBe('B');
    expect(copyA.predecessor).toBe('CFF');
    expect(copyB.predecessor).toBe(copyA.id + 'FS');
    expect(copied.rows.find(item => item.id === 'D').predecessor).toBe('BFS');
    expect(copied.sched[copyA.id]).toEqual(original.sched.A);
    expect(copied.sched[copyB.id]).toEqual(original.sched.B);
    expect((await ui(frame)).selectedRows).toEqual([copyPhase.id]);
    await expect(row(frame, copyPhase.id).locator('.r02-hours-total')).toHaveText('48');
    expect(await budget(page)).toBe(beforeBudget);

    let cancelledMessage = '';
    await action(frame, phase, 'delete').click();
    const confirmation = page.getByRole('alertdialog', {name:'Fase verwijderen?'});
    cancelledMessage = await confirmation.innerText();
    expect(cancelledMessage).toMatch(/3 regels.*1 fase/);
    await confirmation.locator('[data-delete-cancel]').click();
    await expect(confirmation).toBeHidden();
    expect(await model(frame)).toEqual(copied);
    await action(frame, phase, 'delete').click();
    const acceptedMessage = await confirmation.innerText();
    await confirmation.locator('[data-delete-confirm]').click();
    expect(acceptedMessage).toMatch(/3 regels.*1 fase/);
    const deleted = await model(frame);
    expect(deleted.rows.map(item => item.id)).toEqual([copyPhase.id, copyA.id, copyB.id, 'C', 'D']);
    expect(deleted.rows.find(item => item.id === 'D').predecessor).toBe('');
    expect(deleted.rows.find(item => item.id === copyB.id).predecessor).toBe(copyA.id + 'FS');
    for (const removed of [phase, 'A', 'B']) expect(deleted.sched[removed]).toBeUndefined();
    await frame.locator('#undoBtn').click();
    await expect.poll(() => ids(frame)).toEqual(copied.rows.map(item => item.id));
    expect((await model(frame)).rows.find(item => item.id === 'D').predecessor).toBe('BFS');
    await persist(page);
    const saved = (await remoteState(request, baseURL)).ganttV2.byProject[PROJECT];
    expect(saved.rows.find(item => item.id === copyB.id).predecessor).toBe(copyA.id + 'FS');
    expect(saved.rows.find(item => item.id === 'D').predecessor).toBe('BFS');
  });

  test('print distinguishes the summary from four work tasks and capacity counts each work hour once after save and navigation', async ({page}) => {
    const frame = await open(page), beforeBudget = await budget(page);
    const phase = await phaseAfterIndent(frame);
    await frame.locator(`[data-collapse="${phase}"]`).click();
    const printModel = await frame.evaluate(() => CWS_GANTT_PRINT_SOURCE.getBwsPrintModel({scope: 'all'}));
    expect(printModel.rows.map(item => item.id)).toEqual([phase, 'A', 'B', 'C', 'D']);
    expect(printModel.rows.find(item => item.id === phase)).toMatchObject({type: 'summary', hours: 48, start: '2026-11-30', end: '2026-12-07'});
    expect(printModel.rows.filter(item => item.type === 'task').reduce((total, item) => total + item.hours, 0)).toBe(56);
    await frame.locator('#printBtn').click();
    await expect(frame.locator('#cwsPrintDialog')).toBeVisible();
    await expect(frame.locator('#cwsPrintConfirm')).toBeEnabled();
    const preview = frame.frameLocator('#cwsPrintPreview');
    await expect(preview.locator('[data-print-cell="name"]')).toHaveCount(5);
    await expect(preview.locator('[data-task-bar]')).toHaveCount(4);
    await expect(preview.locator(`[data-task-bar="${phase}"]`)).toHaveCount(0);
    await expect(preview.locator('[data-task-bar="A"]')).toHaveCount(1);
    await expect(preview.locator('[data-task-bar="B"]')).toHaveCount(1);
    await expect(preview.locator('[data-print-cell="name"][data-full-text="Productie"]')).toHaveCount(1);
    await frame.getByRole('button', {name: 'Afdrukvoorbeeld sluiten'}).click();
    await persist(page);
    await page.evaluate(pid => sessionStorage.setItem('cws.capacity.r02', JSON.stringify({mode: 'week', anchor: '2026-11-30', weeks: 6, status: 'Ingepland', dept: 'PR', open: {[pid]: true}, showHeatmap: true, showProjects: true, showSummaries: true, compact: true, columnWidth: 88})), PROJECT);
    await selectApp(page, 'capaciteit');
    await expect(page.locator('#appFrame')).toHaveAttribute('data-loaded-app', 'capaciteit');
    const capacity = page.frameLocator('#appFrame');
    await expect(capacity.locator('body')).toHaveAttribute('data-capacity-ready', 'true');
    const project = capacity.locator(`[data-row-id="project:${PROJECT}"]`);
    await expect(project.locator('[data-summary-available]')).toHaveText('640');
    await expect(project.locator('[data-summary-planned]')).toHaveText('56');
    await expect(project.locator('[data-summary-remaining]')).toHaveText('584');
    await expect(project.locator('[data-col="0"]')).toHaveText('45');
    await expect(project.locator('[data-col="1"]')).toHaveText('11');
    expect(await budget(page)).toBe(beforeBudget);
    expect(await page.evaluate(pid => CWS.gantt.dailyEditSources(CWS.getState(), {projectId: pid, start: '2026-11-30', end: '2026-12-11'}).reduce((total, entry) => total + entry.hours, 0), PROJECT)).toBe(56);
  });

  test('a saved narrow task pane keeps the action header aligned while data columns scroll beside it', async ({page},testInfo) => {
    await page.addInitScript(()=>localStorage.setItem('cws.gantt.r02.preferences',JSON.stringify({panelWidth:520})));
    const frame=await open(page),before=await model(frame),pane=frame.locator('.table-pane');
    const geometry=()=>frame.evaluate(()=>{
      const box=selector=>{const r=document.querySelector(selector).getBoundingClientRect();return {left:r.left,right:r.right,width:r.width};};
      return {head:box('#ganttHead [data-col="actions"]'),actions:box('#tableRows tr[data-id="B"] [data-col="actions"]'),hours:box('#tableRows tr[data-id="B"] [data-col="hours"]'),pane:box('.table-pane'),overflow:document.querySelector('.table-pane').scrollWidth-document.querySelector('.table-pane').clientWidth};
    });
    let g=await geometry();expect(g.overflow).toBeGreaterThan(0);expect(Math.abs(g.head.left-g.actions.left)).toBeLessThan(1);expect(g.head.left).toBeCloseTo(g.pane.left,0);
    await pane.evaluate(el=>{el.scrollLeft=el.scrollWidth-el.clientWidth;});
    g=await geometry();expect(Math.abs(g.head.left-g.actions.left)).toBeLessThan(1);expect(g.actions.left).toBeCloseTo(g.pane.left,0);expect(g.hours.left).toBeGreaterThanOrEqual(g.actions.right-1);expect(g.hours.right).toBeLessThanOrEqual(g.pane.right+1);
    await expect(action(frame,'B','indent')).toBeVisible();await action(frame,'B','indent').click();
    expect(phaseFor(await model(frame))?.type).toBe('summary');expect(originalWork(await model(frame))).toEqual(originalWork(before));
    await page.screenshot({path:testInfo.outputPath('hierarchy-narrow-pane.png')});
  });

  test('locked source work blocks direct buttons and the command API atomically', async ({page, request, baseURL}) => {
    await seed(request, baseURL, {locked: true});
    const remoteBefore = (await remoteState(request, baseURL)).ganttV2.byProject[PROJECT];
    const frame = await open(page), before = await model(frame), beforeBudget = await budget(page);
    for (const operation of ACTIONS) await expect(action(frame, 'A', operation)).toBeDisabled();
    await expect(action(frame, 'B', 'indent')).toBeDisabled();
    await expect(action(frame, 'B', 'indent')).toHaveAttribute('title', /vergrendeld/i);
    for (const [operation, selected] of [['indent', ['B']], ['down', ['A']], ['duplicate', ['A']], ['delete', ['A']]]) {
      const result = await frame.evaluate(({operation, selected}) => CWS_GanttFrameAPI.hierarchy(operation, selected), {operation, selected});
      expect(result.ok).toBe(false);
    }
    expect(await model(frame)).toEqual(before);
    expect(await budget(page)).toBe(beforeBudget);
    expect((await remoteState(request, baseURL)).ganttV2.byProject[PROJECT]).toEqual(remoteBefore);
  });

  test('a revision disables row, toolbar, context and command edits, and returning to live restores the controls', async ({page}) => {
    const frame = await open(page), before = await model(frame);
    await frame.evaluate(revision => CWS_GanttFrameAPI.setRevisionId(revision), REVISION);
    for (const operation of ACTIONS) await expect(action(frame, 'B', operation)).toBeDisabled();
    for (const id of ['outdentBtn', 'indentBtn', 'moveUpBtn', 'moveDownBtn', 'copySelectionBtn']) await expect(frame.locator('#' + id)).toBeDisabled();
    await row(frame, 'B').locator('.r02-row-menu').click();
    for (const operation of ACTIONS) await expect(frame.locator(`[data-ctx-action="${operation}"]`)).toBeDisabled();
    await frame.locator('body').press('Escape');
    for (const operation of ACTIONS) {
      expect((await frame.evaluate(operation => CWS_GanttFrameAPI.hierarchy(operation, ['B']), operation)).ok).toBe(false);
    }
    expect(await model(frame)).toEqual(before);
    await frame.locator('#liveBtn').click();
    await expect(action(frame, 'B', 'indent')).toBeEnabled();
    await expect(action(frame, 'B', 'duplicate')).toBeEnabled();
  });

  test('a real viewer account cannot change hierarchy through controls, the command API or a forged state request', async ({page, request, baseURL}) => {
    const remoteBefore = (await remoteState(request, baseURL)).ganttV2.byProject[PROJECT];
    const email = 'hierarchy-viewer@cws.test';
    const created = await request.put('/api/users', {headers: headers(baseURL), data: {email, displayName: 'Hiërarchie alleen-lezen', role: 'viewer', active: true}});
    expect(created.ok(), await created.text()).toBe(true);
    await page.setExtraHTTPHeaders({'X-CWS-Local-User-Email': email});
    const frame = await open(page), before = await model(frame);
    expect(await page.evaluate(() => CWS.getCurrentUser().role)).toBe('viewer');
    for (const operation of ACTIONS) await expect(action(frame, 'B', operation)).toBeDisabled();
    expect((await frame.evaluate(() => CWS_GanttFrameAPI.hierarchy('indent', ['B']))).ok).toBe(false);
    await action(frame, 'B', 'indent').evaluate(button => {button.disabled = false;});
    await action(frame, 'B', 'indent').click();
    expect(await model(frame)).toEqual(before);
    const existing = await request.get('/api/state?payload=raw-state', {headers: headers(baseURL, email)});
    expect(existing.ok()).toBe(true);
    const state = await existing.json(), baseVersion = Number(existing.headers()['x-cws-version'] || 0);
    state.ganttV2.byProject[PROJECT].rows[1].parent = 'A';
    state.ganttV2.byProject[PROJECT].rows[1].level = 1;
    const forged = await request.put('/api/state', {headers: headers(baseURL, email), data: {baseVersion, state}});
    expect(forged.status()).toBe(403);
    expect((await remoteState(request, baseURL)).ganttV2.byProject[PROJECT]).toEqual(remoteBefore);
  });
});

test.describe('Gantt task hierarchy — real touch controls', () => {
  test.use({viewport: {width: 390, height: 844}, isMobile: true, hasTouch: true});

  test('the mobile timeline exposes all six menu actions and keeps every row aligned with its Gantt lane',async({page,request,baseURL},testInfo)=>{
    await seed(request,baseURL);const frame=await open(page,{mobile:true}),work=originalWork(await model(frame));
    await frame.locator('[data-mobile-view="timeline"]').tap();
    const taskMenu=async id=>{await row(frame,id).locator('.r02-row-menu').tap();await expect(frame.locator('#ganttContextMenu.show')).toBeVisible();};
    await taskMenu('B');
    for(const action of ACTIONS){
      const target=frame.locator('#ganttContextMenu [data-ctx-action="'+action+'"]');await expect(target).toBeVisible();await target.scrollIntoViewIfNeeded();
      const box=await target.boundingBox();expect(box.width).toBeGreaterThanOrEqual(32);expect(box.height).toBeGreaterThanOrEqual(32);expect(box.x).toBeGreaterThanOrEqual(0);expect(box.x+box.width).toBeLessThanOrEqual(390);
    }
    await page.keyboard.press('Escape');
    const check=async()=>{
      const boxes=await frame.evaluate(()=>Array.from(document.querySelectorAll('#tableRows tr[data-id]')).map(row=>{
        const lane=document.querySelector(`#lanes .lane[data-id="${CSS.escape(row.dataset.id)}"]`),a=row.getBoundingClientRect(),b=lane.getBoundingClientRect(),cell=row.querySelector('[data-col="name"]').getBoundingClientRect(),trigger=row.querySelector('.r02-row-menu').getBoundingClientRect();
        return {top:Math.abs(a.top-b.top),height:Math.abs(a.height-b.height),cell:{left:cell.left,right:cell.right},trigger:{left:trigger.left,right:trigger.right,width:trigger.width,height:trigger.height}};
      }));
      for(const row of boxes){expect(row.top).toBeLessThan(1);expect(row.height).toBeLessThan(1);expect(row.trigger.width).toBeGreaterThan(0);expect(row.trigger.height).toBeGreaterThan(0);expect(row.trigger.left).toBeGreaterThanOrEqual(row.cell.left-1);expect(row.trigger.right).toBeLessThanOrEqual(row.cell.right+1);}
    };
    await check();await taskMenu('B');await frame.locator('#ganttContextMenu [data-ctx-action="indent"]').tap();
    expect(phaseFor(await model(frame))?.type).toBe('summary');expect(originalWork(await model(frame))).toEqual(work);await check();
    await taskMenu('B');await frame.locator('#ganttContextMenu [data-ctx-action="outdent"]').tap();await expect.poll(()=>ids(frame)).toEqual(ORIGINAL_IDS);await check();
    await page.screenshot({path:testInfo.outputPath('hierarchy-mobile-timeline.png')});
    expect(await frame.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth)).toBeLessThanOrEqual(1);
  });

  test('all six mobile actions can be tapped, keep work intact and fit the phone without horizontal overflow', async ({page, request, baseURL}, testInfo) => {
    await seed(request, baseURL);
    const frame = await open(page, {mobile: true}), work = originalWork(await model(frame)), beforeBudget = await budget(page);
    await frame.locator('[data-mobile-view="list"]').tap();await expect(frame.locator('#mobileGanttList')).toBeVisible();
    expect(await mobileRow(frame, 'B').locator('[data-action]').evaluateAll(nodes => nodes.map(node => node.dataset.action))).toEqual(ACTIONS);
    const geometry = await mobileRow(frame, 'B').locator('[data-action]').evaluateAll(nodes => nodes.map(node => {const box = node.getBoundingClientRect(); return {left: box.left, right: box.right, width: box.width, height: box.height, viewport: innerWidth};}));
    for (const box of geometry) {
      expect(box.width).toBeGreaterThanOrEqual(32);
      expect(box.height).toBeGreaterThanOrEqual(32);
      expect(box.left).toBeGreaterThanOrEqual(0);
      expect(box.right).toBeLessThanOrEqual(box.viewport + 1);
    }
    await mobileAction(frame, 'B', 'down').tap();
    await expect.poll(() => ids(frame)).toEqual(['A', 'C', 'B', 'D']);
    await mobileAction(frame, 'B', 'up').tap();
    await expect.poll(() => ids(frame)).toEqual(ORIGINAL_IDS);
    await mobileAction(frame, 'B', 'indent').tap();
    const phase = phaseFor(await model(frame)).id;
    await expect(mobileRow(frame, phase)).toContainText('48 u');
    expect((await ui(frame)).selectedRows).toEqual(['B']);
    expect(originalWork(await model(frame))).toEqual(work);
    await mobileAction(frame, 'B', 'outdent').tap();
    await expect.poll(() => ids(frame)).toEqual(ORIGINAL_IDS);
    await mobileAction(frame, 'B', 'duplicate').tap();
    const copied = (await model(frame)).rows.find(item => !ORIGINAL_IDS.includes(item.id));
    expect(copied).toMatchObject({manualHours: 8, predecessor: 'AFS'});
    let confirmation = '';
    await mobileAction(frame, copied.id, 'delete').tap();
    const question = page.getByRole('alertdialog', {name:'Taak verwijderen?'});
    confirmation = await question.innerText();
    expect(confirmation).toMatch(/1 regel verwijderen/);
    await question.locator('[data-delete-confirm]').tap();
    await expect.poll(() => ids(frame)).toEqual(ORIGINAL_IDS);
    expect(originalWork(await model(frame))).toEqual(work);
    expect(await budget(page)).toBe(beforeBudget);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1);
    expect(await frame.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1);
    await testInfo.attach('hierarchy-mobile-touch-controls', {body: await page.screenshot(), contentType: 'image/png'});
    await persist(page);
    await page.reload({waitUntil: 'domcontentloaded'});
    await expect(page.locator('body')).toHaveAttribute('data-cws-ready', 'true');
    await enableMobileEditing(page);
    await expect(page.frameLocator('#appFrame').locator('#mobileGanttList [data-mobile-row]')).toHaveCount(4);
    expect((await remoteState(request, baseURL)).ganttV2.byProject[PROJECT].rows.map(item => item.id)).toEqual(ORIGINAL_IDS);
  });
});

test('91002 grouped pointer move preserves task links and durations in one undo step',async({page,request,baseURL})=>{
  await page.setViewportSize({width:1600,height:950});
  await seed(request,baseURL);
  const frame=await open(page),before=await model(frame);
  await row(frame,'A').locator('.r02-row-select').click();
  await row(frame,'B').locator('.r02-row-select').click();
  const bar=frame.locator('.bar[data-id="B"]').first();await bar.scrollIntoViewIfNeeded();
  const box=await bar.boundingBox(),x=box.x+box.width/2,y=box.y+box.height/2;
  await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x+55,y,{steps:10});await page.mouse.up();
  const review=frame.locator('#r17-dialog[data-mode="review"]');
  await expect(review).toBeVisible();
  expect((await model(frame)).sched).toEqual(before.sched);
  await review.locator('[data-apply="full"]').click();
  for(const id of ['A','B'])await expect.poll(async()=>(await model(frame)).sched[id].start).not.toBe(before.sched[id].start);
  const after=await model(frame);
  for(const id of ['A','B']){
    expect(after.sched[id].workdays).toBe(before.sched[id].workdays);
    expect(after.rows.find(r=>r.id===id).predecessor).toBe(before.rows.find(r=>r.id===id).predecessor);
  }
  await frame.locator('#undoBtn').click();
  for(const id of ['A','B'])await expect.poll(async()=>(await model(frame)).sched[id].start).toBe(before.sched[id].start);
});
