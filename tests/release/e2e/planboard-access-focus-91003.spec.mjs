import {openPlanboardMore} from '../helpers/planboard-more.mjs';
import { test, expect } from '@playwright/test';
import { dayPlanningB0 } from '../helpers/dayplanning-fixture.mjs';
import { internalCompanyStorage } from '../helpers/internal-company.mjs';

test.use({ storageState: internalCompanyStorage, viewport: { width: 1560, height: 1080 } });

test('vrij bord houdt de toetsfocus na Escape, lokale undo en redo', async ({ page }) => {
  await page.goto('/index.html?app=planbord');
  const frame = page.frameLocator('#appFrame');
  await frame.getByRole('button', { name: 'Bedrijfsplanborden' }).click();
  const editor = frame.getByRole('dialog', { name: 'Bedrijfsplanborden' });
  await editor.locator('[data-act=new]').click();
  await editor.locator('[name=name]').fill('Focus ' + crypto.randomUUID());
  await editor.locator('[name=template]').selectOption('Montage');
  await editor.getByRole('button', { name: 'Aanmaken', exact: true }).click();
  await editor.locator('[data-act=row]').click();
  const cell = editor.locator('td[data-r="0"][data-c="1"]');
  await cell.click();
  const key = value => page.keyboard.press(value);
  await key('F2');
  await cell.locator('textarea').fill('Annuleren');
  await key('Escape');
  await expect(cell).toHaveText('');
  await expect(cell).toBeFocused();
  await key('F2');
  await cell.locator('textarea').fill('Ploeg Noord');
  await key('Enter');
  await expect(cell).toHaveText('Ploeg Noord');
  await expect(cell).toBeFocused();
  await key('Control+z');
  await expect(cell).toHaveText('');
  await expect(cell).toBeFocused();
  await key('Control+y');
  await expect(cell).toHaveText('Ploeg Noord');
  await expect(cell).toBeFocused();
  await key('Control+d');
  await expect(editor.locator('tbody tr')).toHaveCount(2);
  await key('Control+z');
  await expect(editor.locator('tbody tr')).toHaveCount(1);
  await expect(cell).toBeFocused();
  await key('Control+f');
  const search = editor.getByRole('searchbox', { name: 'Planbord doorzoeken' });
  await search.fill('Ploeg');
  await expect(search).toBeFocused();
  await expect(cell).toBeVisible();
});

test('alleen-lezen behoudt details en afdrukken zonder bewerkacties', async ({ browser, request, baseURL }, testInfo) => {
  const admin = 'local-admin@cws.test';
  const email = 'reader-' + crypto.randomUUID() + '@cws.test';
  const headers = { Origin: new URL(baseURL).origin, 'X-CWS-Local-User-Email': admin };
  const creation = await request.post('/api/platform', { headers, data: {
    name: 'Leesweergave ' + crypto.randomUUID(), ownerEmail: admin, status: 'active'
  } });
  expect(creation.status(), await creation.text()).toBe(201);
  const { company: { id } } = await creation.json();
  const scoped = { ...headers, 'X-CWS-Company': id, Cookie: 'cws_company=' + id };
  const initial = await request.get('/api/state?payload=raw-state', { headers: scoped });
  expect(initial.ok()).toBe(true);
  const state = dayPlanningB0();
  // Regenerating the project cache includes zero days from the task's explicit window.
  state.gantt.sourcesByDay['2026-12-08'] = { PR: [
    { projectId: 'P-26041', taskId: 'T-N03', taskName: 'Maatcontrole', hours: 0, hoursSource: 'task-day-override' }
  ] };
  const saved = await request.put('/api/state', { headers: scoped, data: {
    state, baseVersion: Number(initial.headers()['x-cws-version'])
  } });
  expect(saved.ok(), await saved.text()).toBe(true);
  const viewer = await request.put('/api/users', { headers: scoped, data: { email, role: 'viewer', active: true, displayName: 'Lezer' } });
  expect(viewer.ok(), await viewer.text()).toBe(true);
  for (const user of [admin, email]) {
    const editable = user === admin;
    const context = await browser.newContext({ baseURL, viewport: { width: 1560, height: 1080 }, extraHTTPHeaders: { 'X-CWS-Local-User-Email': user } });
    try {
      const company = await context.request.post('/api/companies', { headers: { Origin: headers.Origin }, data: { action: 'select', companyId: id } });
      expect(company.ok(), await company.text()).toBe(true);
      const page = await context.newPage();
      await page.goto('/index.html?app=capaciteit-dagplanning');
      const frame = page.frameLocator('#appFrame');
      await frame.locator('[data-dp=layout]').selectOption('table');
      const rows = frame.locator('.dp-table tbody tr[data-assignment-id]');
      await expect(rows).toHaveCount(5);
      await openPlanboardMore(frame);
      await frame.locator('button[data-scale="day"]').click();
      await expect(frame.locator('[data-testid=dayplanning-board]')).toHaveAttribute('data-scale', 'day');
      await expect(rows).toHaveCount(5);
      await expect(rows.filter({ hasText: 'Maatcontrole' })).toHaveCount(1);
      await expect(frame.locator('[data-action=edit-assignment]')).toHaveCount(editable ? 5 : 0);
      await rows.first().click({ button: 'right' });
      await expect(frame.locator('[data-context-action=details]')).toBeVisible();
      await expect(frame.locator('[data-context-action=edit]')).toHaveCount(editable ? 1 : 0);
      await expect(frame.locator('[data-action=batch]')).toHaveCount(editable ? 1 : 0);
      await expect(frame.locator('[data-action=print-selection]')).toBeEnabled();
      if (!editable) {
        await expect(frame.locator('[data-context-action]:not([data-context-action=details]):not([data-context-action=share])')).toHaveCount(0);
        await expect(frame.locator('[data-action=undo],[data-action=redo],[data-action=add-assignment]')).toHaveCount(0);
        await page.screenshot({path:testInfo.outputPath('daglijst-leesweergave.png')});
      }
      await page.keyboard.press('Escape');
      for (const panel of ['backlog', 'people-picker', 'resources-picker']) {
        await frame.locator('[data-action="'+panel+'"]').first().click();
        await expect(frame.locator('.dp-palette .dp-pickcard').first()).toBeVisible();
        const actions = frame.locator('.dp-palette [data-action=pick-assign],.dp-palette [data-pick-grip]');
        if (editable) await expect(actions.first()).toBeVisible();
        else await expect(actions).toHaveCount(0);
      }
    } finally { await context.close(); }
  }
});
