import { test, expect } from '@playwright/test';

import { DEFAULT_STATE_JSON } from '../../../functions/api/_shared.js';
import {internalCompanyStorage} from '../helpers/internal-company.mjs';

test.use({storageState:internalCompanyStorage});

const PROJECT = 'notepad-shape-print';
const auth = { 'X-CWS-Local-User-Email': 'local-admin@cws.test' };

async function snapshot(request) {
  const response = await request.get('/api/state?payload=raw-state', { headers: auth });
  expect(response.ok()).toBe(true);
  return { version: Number(response.headers()['x-cws-version']), state: await response.json() };
}

test('saved task shapes reach the actual print preview and one-page PDF while phase and milestone symbols retain their meaning', async ({ page, request, baseURL }, testInfo) => {
  const before = await snapshot(request);
  const state = JSON.parse(DEFAULT_STATE_JSON);
  const department = { id: 'PR', name: 'Productie', code: 'PRO', active: true, color: '#548235' };
  state.settings.tables.departments = [department];
  state.departments = { order: ['PR'], byId: { PR: { ...department } } };
  state.settings.calendar = { workweek: { 1: true, 2: true, 3: true, 4: true, 5: true, 6: false, 7: false }, overrides: {} };
  state.projects = { order: [PROJECT], byId: { [PROJECT]: { id: PROJECT, nr: 'NB-03', name: 'Balkvormen controle', client: 'CWS test', status: 'Ingepland', start: '30-11-2026', needHours: 48, deptHours: { PR: 48 } } }, deptHours: [{ id: 'budget', projectId: PROJECT, deptId: 'PR', hours: 48 }] };
  const task = (id, name, extra = {}) => ({ id, name, type: 'task', level: 1, parent: 'F1', department: 'PR', hoursMode: 'manual', hoursSource: 'manual', manualHours: 16, hours: 16, colorKey: 'c1', predecessor: '', ...extra });
  const rows = [
    { id: 'F1', name: 'Fase productie', type: 'summary', level: 0, parent: '', department: 'PR', barShape: 'capsule', colorKey: 'c1' },
    task('T1', 'Afgeronde taak'),
    task('T2', 'Rechthoekige taak', { barShape: 'rectangle', colorKey: 'c2', predecessor: 'T1FS' }),
    task('T3', 'Capsule taak', { barShape: 'capsule', colorKey: 'c3', predecessor: 'T2FS', progress: 50 }),
    task('M1', 'Vrijgave mijlpaal', { milestone: true, barShape: 'rectangle', manualHours: 0, hours: 0, predecessor: 'T3FS' }),
  ];
  const sched = {
    F1: { start: '2026-11-30', end: '2026-12-10', workdays: 9, explicitRange: true },
    T1: { start: '2026-11-30', end: '2026-12-02', workdays: 3, explicitRange: true },
    T2: { start: '2026-12-03', end: '2026-12-08', workdays: 4, explicitRange: true },
    T3: { start: '2026-12-09', end: '2026-12-09', workdays: 1, explicitRange: true },
    M1: { start: '2026-12-10', end: '2026-12-10', workdays: 0, explicitRange: true },
  };
  state.ganttV2.byProject = { [PROJECT]: { rows, sched } };
  const seeded = await request.put('/api/state', {
    headers: { ...auth, Origin: new URL(baseURL).origin, 'X-CWS-Destructive-Intent': 'import', 'X-CWS-Destructive-Confirm': String(before.version) },
    data: { baseVersion: before.version, state },
  });
  expect(seeded.ok(), await seeded.text()).toBe(true);
  const original = (await snapshot(request)).state.ganttV2.byProject[PROJECT];

  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto('/index.html?app=gantt', { waitUntil: 'domcontentloaded' });
  await expect(page.locator('body')).toHaveAttribute('data-cws-ready', 'true');
  await expect(page.locator('#appFrame')).toHaveAttribute('data-loaded-app', 'gantt');
  const frame = page.frameLocator('#appFrame');
  await expect(frame.locator('#tableRows tr[data-id]')).toHaveCount(5);
  await frame.locator('#printBtn').click();
  await expect(frame.locator('#cwsPrintConfirm')).toBeEnabled();
  await frame.locator('#cwsPrint-paper').selectOption('A3');
  const preview = frame.frameLocator('#cwsPrintPreview');
  await expect(preview.locator('[data-task-bar]')).toHaveCount(3);
  await expect(preview.locator('[data-task-bar="T1"]')).toHaveAttribute('data-bar-shape', 'rounded');
  await expect(preview.locator('[data-task-bar="T2"]')).toHaveAttribute('data-bar-shape', 'rectangle');
  await expect(preview.locator('[data-task-bar="T3"]')).toHaveAttribute('data-bar-shape', 'capsule');
  await expect(preview.locator('[data-milestone="M1"]')).toHaveCount(1);
  await expect(preview.locator('[data-task-bar="F1"], [data-task-bar="M1"]')).toHaveCount(0);
  const radii = await preview.locator('[data-task-bar]').evaluateAll(nodes => nodes.map(node => ({
    shape: node.dataset.barShape,
    radius: Number(node.getAttribute('rx')),
    width: Number(node.getAttribute('width')),
    height: Number(node.getAttribute('height')),
  })));
  expect(radii.find(bar => bar.shape === 'rectangle').radius).toBe(0);
  const rounded = radii.find(bar => bar.shape === 'rounded');
  expect(rounded.radius).toBeGreaterThan(0);
  expect(rounded.radius).toBeLessThan(rounded.height / 2);
  const capsule = radii.find(bar => bar.shape === 'capsule');
  expect(capsule.radius).toBeCloseTo(Math.min(capsule.width, capsule.height) / 2, 5);

  await testInfo.attach('task-shapes-print-preview', { body: await page.screenshot(), contentType: 'image/png' });
  const html = await preview.locator('html').evaluate(node => '<!doctype html>' + node.outerHTML);
  const printed = await page.context().newPage();
  await printed.setContent(html);
  await printed.emulateMedia({ media: 'print' });
  await printed.evaluate(() => document.fonts.ready);
  const pdf = await printed.pdf({ path: testInfo.outputPath('task-shapes-A3.pdf'), preferCSSPageSize: true, printBackground: true });
  expect((pdf.toString('latin1').match(/\/Type\s*\/Page\b/g) || [])).toHaveLength(1);
  await testInfo.attach('task-shapes-A3.pdf', { body: pdf, contentType: 'application/pdf' });
  await printed.close();
  const after = (await snapshot(request)).state.ganttV2.byProject[PROJECT];
  expect(after.rows).toEqual(original.rows);
  expect(after.sched).toEqual(original.sched);
});
