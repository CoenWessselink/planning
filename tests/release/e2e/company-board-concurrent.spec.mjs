import { test, expect } from '@playwright/test';
import { internalCompanyStorage } from '../helpers/internal-company.mjs';
test.use({ storageState: internalCompanyStorage });

const action = (dialog, name) => dialog.locator(`[data-act="${name}"]`);
const firstCell = dialog => dialog.locator('.pb-grid-scroll [data-r="0"][data-c="0"]');

async function openBoards(page) {
  await page.goto('/index.html?app=planbord');
  const app = page.frameLocator('#appFrame');
  await app.getByRole('button', { name: 'Bedrijfsplanborden' }).click();
  const dialog = app.getByRole('dialog', { name: 'Bedrijfsplanborden' });
  await expect(action(dialog, 'new')).toBeEnabled();
  return dialog;
}

async function editFirstCell(dialog, value) {
  const cell = firstCell(dialog);
  await cell.dblclick();
  await cell.locator('textarea').fill(value);
  await cell.locator('textarea').press('Enter');
}

test('een tweede browser leest het vrije bord en behoudt een lopende celbewerking bij een gelijktijdige wijziging', async ({ browser, page, baseURL, request, storageState }, testInfo) => {
  const api = await request.get('/api/planboards');
  test.skip(api.status() === 404, 'Requires the integrated 91001 planboards endpoint.');
  expect(api.ok()).toBe(true);
  const planner = await openBoards(page);
  await action(planner, 'new').click();
  const boardName = 'Montage – overdracht ploegen';
  await planner.locator('[name=name]').fill(boardName);
  await planner.locator('[name=template]').selectOption('Montage');
  await planner.getByRole('button', { name: 'Aanmaken', exact: true }).click();
  await action(planner, 'row').click();
  await editFirstCell(planner, 'Hal A');
  await action(planner, 'save').click();
  await expect(planner.getByRole('status')).toContainText('v2');
  const id = await planner.locator('[data-board]').inputValue();

  const context = await browser.newContext({
    baseURL, storageState, extraHTTPHeaders: { 'X-CWS-Local-User-Email': 'local-admin@cws.test' }
  });
  let releaseRefresh;
  try {
    const secondPage = await context.newPage();
    await secondPage.clock.install();
    const second = await openBoards(secondPage);
    await second.locator('[data-board]').selectOption(id);
    await expect(firstCell(second)).toHaveText('Hal A');
    await expect(action(second, 'reload')).toBeEnabled();

    await editFirstCell(planner, 'Hal B');
    await action(planner, 'save').click();
    await expect(planner.getByRole('status')).toContainText('v3');

    // Delay the next genuine poll response until the user is typing in the cell.
    const holding = new Promise(resolve => { releaseRefresh = resolve; });
    let notifyPoll;
    const polled = new Promise(resolve => { notifyPoll = resolve; });
    await secondPage.route(url => url.pathname === '/api/planboards' && url.searchParams.get('id') === id, async route => {
      const response = await route.fetch();
      notifyPoll((await response.json()).board.version);
      await holding;
      await route.fulfill({ response });
    }, { times: 1 });
    await secondPage.clock.fastForward(16000);
    expect(await polled).toBe(3);
    const cell = firstCell(second);
    await cell.dblclick();
    await cell.locator('textarea').fill('Eigen concept');
    const refreshed = secondPage.waitForResponse(r => r.url().endsWith('?id=' + id));
    releaseRefresh();
    await (await refreshed).finished();
    await cell.locator('textarea').press('Enter', { timeout: 5000 });
    await expect(cell).toHaveText('Eigen concept');

    const conflict = secondPage.waitForResponse(r => r.url().endsWith('/api/planboards') && r.request().method() === 'POST');
    await action(second, 'save').click();
    expect((await conflict).status()).toBe(409);
    await expect(cell).toHaveText('Eigen concept');
    await expect(action(second, 'resolve-local')).toBeVisible();
    await expect(action(second, 'resolve-remote')).toBeVisible();
    await expect(second.getByRole('status')).toContainText('Kies per cel');
    await expect(action(second, 'save')).toBeDisabled();

    secondPage.once('dialog', prompt => prompt.dismiss());
    await action(second, 'reload').click();
    await expect(cell).toHaveText('Eigen concept');
    secondPage.once('dialog', prompt => prompt.accept());
    await action(second, 'reload').click();
    await expect(cell).toHaveText('Hal B');
    await expect(second.getByRole('status')).toContainText('v3');
    await action(second, 'history').click();
    await expect(second.getByRole('status')).toContainText('v3');
    await expect(second.getByRole('status')).toContainText('v1');
    await expect(second.getByRole('status')).not.toContainText('v4');
    await secondPage.screenshot({path:testInfo.outputPath('bedrijf-planbord-tweede-browser.png')});
  } finally {
    releaseRefresh?.();
    await context.close();
  }
});
