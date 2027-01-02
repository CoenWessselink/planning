import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { DEFAULT_STATE_JSON } from '../../../functions/api/_shared.js';
import {internalCompanyStorage} from '../helpers/internal-company.mjs';
import {setupWork} from '../helpers/mobile-work.mjs';

test.use({storageState:internalCompanyStorage});

const HEADERS = { 'X-CWS-Local-User-Email':'local-admin@cws.test', Origin:(process.env.CWS_TEST_BASE_URL || 'http://127.0.0.1:8788') };

async function serverState(request) {
  const response = await request.get('/api/state?payload=raw-state', { headers:{ ...HEADERS, 'X-CWS-State-Response':'raw-state' } });
  expect(response.ok()).toBe(true);
  return { version:Number(response.headers()['x-cws-version']), state:await response.json() };
}

async function seed(request) {
  const before = await serverState(request);
  const state = JSON.parse(DEFAULT_STATE_JSON);
  state.settings.tables.departments = [{ id:'Engineering', name:'Engineering', code:'ENG', active:true }];
  state.departments = { order:['Engineering'], byId:{ Engineering:{ id:'Engineering', name:'Engineering', active:true } } };
  state.settings.tables.clients = ['Alpha klant', 'Beta klant', 'Gamma klant', 'Delta klant', '=SOM(A1:A2)'].map((name, index) => ({ name, code:`K${index + 1}`, phone:'', email:'' }));
  state.projects.order = [];
  state.projects.byId = {};
  state.projects.deptHours = [];
  ['Alpha', 'Beta', 'Gamma', 'Delta', 'Epsilon', 'Zeta'].forEach((name, index) => {
    const id = `table-project-${index + 1}`;
    state.projects.order.push(id);
    state.projects.byId[id] = { id, nr:`TBL00${index + 1}`, name:`${name} project`, client:index < 3 ? 'Noord' : 'Zuid', status:'Te plannen', needHours:0, deptHours:{}, start:'07-12-2026' };
  });
  const response = await request.put('/api/state', {
    headers:{ ...HEADERS, 'X-CWS-Destructive-Intent':'import', 'X-CWS-Destructive-Confirm':String(before.version) },
    data:{ baseVersion:before.version, state }
  });
  expect(response.ok()).toBe(true);
}

async function openProjects(page) {
  await page.setViewportSize({ width:1440, height:1000 });
  await page.goto('/index.html?app=projecten', { waitUntil:'domcontentloaded' });
  await expect(page.locator('body')).toHaveAttribute('data-cws-ready', 'true');
  const frame = page.frameLocator('#appFrame');
  await expect(frame.locator('#rows .cws-row-selector')).toHaveCount(6);
  await persist(page);
  return frame;
}

async function persist(page) {
  expect(await page.evaluate(() => CWS.persistNow('table-interaction-test'))).toBe(true);
  await expect.poll(() => page.evaluate(() => CWS.storageStatus.remoteSaveInFlight || CWS.storageStatus.remoteSaveQueued || CWS.storageStatus.unsynced)).toBe(false);
}

function projectRow(frame, n) { return frame.locator(`#rows tr[data-cws-row-key="table-project-${n}"]`); }
function selected(frame) { return frame.locator('#rows tr[aria-selected="true"]'); }

async function clients(page, frame) {
  await frame.locator('#openBron').click();
  await frame.getByRole('button', { name:'Opdrachtgevers', exact:true }).click();
  const dialog = frame.locator('.cws-modal').last();
  await expect(dialog.locator('tbody .cws-row-selector')).toHaveCount(5);
  await persist(page);
  return dialog;
}

test.beforeEach(async ({ request }) => { await seed(request); });

test('Projecturen: laatste bronregel verwijderen wist afgeleide uren en blijft na herladen leeg', async ({page,request}) => {
  const frame=await openProjects(page);
  const input=projectRow(frame,1).locator('td[data-key="dept:Engineering"] input');
  await input.fill('8'); await input.press('Tab'); await persist(page);
  expect((await serverState(request)).state.projects.byId['table-project-1'].needHours).toBe(8);
  const before=await serverState(request); await frame.locator('#openDeptHours').click();
  const dialog=frame.locator('.cws-modal').last(); await expect(dialog.locator('tbody tr')).toHaveCount(1);
  expect((await serverState(request)).version).toBe(before.version);
  await dialog.getByRole('button',{name:'Verwijder',exact:true}).click();
  await page.getByRole('alertdialog',{name:'Rij verwijderen?'}).locator('[data-delete-confirm]').click();
  await persist(page);
  const saved=(await serverState(request)).state;
  expect(saved.projects.deptHours).toEqual([]);
  expect(saved.projects.byId['table-project-1'].needHours).toBe(0);
  expect(saved.projects.byId['table-project-1'].deptHours.Engineering).toBe(0);
  await page.reload(); await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');
  await expect(page.frameLocator('#appFrame').locator('#rows tr[data-cws-row-key="table-project-1"] td[data-key="needHours"]')).toHaveText('0 u');
});

test('Projecten: checkbox, Ctrl en Shift selecteren echte rijen zonder opgeslagen planning te wijzigen', async ({ page, request }) => {
  const frame = await openProjects(page);
  const before = await serverState(request);
  await projectRow(frame, 2).locator('.cws-row-selector').click();
  await projectRow(frame, 4).locator('.cws-row-selector').click({ modifiers:['Shift'] });
  await expect(selected(frame)).toHaveCount(3);
  await expect(projectRow(frame, 3)).toHaveAttribute('aria-selected', 'true');
  await expect(frame.locator('.cws-selection-count')).toHaveText('3 geselecteerd');
  await projectRow(frame, 6).locator('td[data-key="nr"]').click({ modifiers:['Control'] });
  await expect(selected(frame)).toHaveCount(4);
  await projectRow(frame, 3).locator('td[data-key="nr"]').click({ modifiers:['Control'] });
  await expect(selected(frame)).toHaveCount(3);
  await projectRow(frame, 1).locator('td[data-key="nr"]').click();
  await expect(selected(frame)).toHaveCount(1);
  await expect(projectRow(frame, 1)).toHaveClass(/cws-row-selected/);
  const checkbox = projectRow(frame, 1).locator('.cws-row-selector');
  await expect(checkbox).toBeFocused();
  expect(await checkbox.evaluate(node => ({ width:node.getBoundingClientRect().width, height:node.getBoundingClientRect().height }))).toEqual({ width:18, height:18 });
  expect(await page.evaluate(() => CWS.storageStatus.unsynced)).toBe(false);
  expect((await serverState(request)).version).toBe(before.version);
  expect((await serverState(request)).state.projects).toEqual(before.state.projects);
});

test('Projecten: selectie volgt IDs bij sorteren en beide filters, zichtbare selectie laat verborgen rijen intact', async ({ page }) => {
  const frame = await openProjects(page);
  await projectRow(frame, 1).locator('.cws-row-selector').click();
  await projectRow(frame, 5).locator('.cws-row-selector').click();
  await frame.locator('th[data-key="nr"]').click();
  await expect(projectRow(frame, 1).locator('.cws-row-selector')).toBeChecked();
  await expect(projectRow(frame, 5).locator('.cws-row-selector')).toBeChecked();
  await frame.locator('#search').fill('Noord');
  await expect(frame.locator('#rows tr')).toHaveCount(3);
  await expect(frame.locator('.cws-selection-count')).toHaveText('2 geselecteerd · 1 buiten filter');
  await frame.locator('#filtersBtn').click();
  await frame.locator('#fuzzyQ').fill('Beta');
  await expect(frame.locator('#rows tr:visible')).toHaveCount(1);
  await expect(frame.locator('.cws-selection-count')).toHaveText('2 geselecteerd · 2 buiten filter');
  await frame.locator('.cws-select-visible').check();
  await expect(frame.locator('.cws-selection-count')).toHaveText('3 geselecteerd · 2 buiten filter');
  await frame.locator('.cws-select-visible').uncheck();
  await expect(frame.locator('.cws-selection-count')).toHaveText('2 geselecteerd · 2 buiten filter');
  await frame.locator('#clearQ').click();
  await frame.locator('#search').fill('');
  await expect(projectRow(frame, 1).locator('.cws-row-selector')).toBeChecked();
  await expect(projectRow(frame, 5).locator('.cws-row-selector')).toBeChecked();
  await expect(frame.locator('.cws-select-visible')).toHaveJSProperty('indeterminate', true);
  await frame.getByRole('button', { name:'Selectie wissen', exact:true }).click();
  await expect(selected(frame)).toHaveCount(0);
  await expect(frame.locator('.cws-selection-count')).toHaveText('0 geselecteerd');
});

test('Projecten: rechtsklik behoudt selectie; toetsenbordmenu opent alleen het gekozen project', async ({ page }) => {
  const frame = await openProjects(page);
  await projectRow(frame, 2).locator('.cws-row-selector').click();
  await projectRow(frame, 4).locator('.cws-row-selector').click();
  await projectRow(frame, 2).locator('td[data-key="nr"]').click({ button:'right' });
  const menu = frame.getByRole('menu', { name:/Rijacties/ });
  await expect(menu).toBeVisible();
  await expect(selected(frame)).toHaveCount(2);
  await expect(menu.getByRole('menuitem', { name:'Selectie exporteren (2)', exact:true })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(menu).toHaveCount(0);
  const checkbox = projectRow(frame, 4).locator('.cws-row-selector');
  await checkbox.focus();
  await checkbox.press('Shift+F10');
  await expect(menu).toBeVisible();
  await expect(menu.getByRole('menuitem').first()).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(menu.getByRole('menuitem', { name:'Gantt', exact:true })).toBeFocused();
  await page.keyboard.press('Home');
  await page.keyboard.press('Enter');
  await expect(frame.locator('#npBackdrop')).toBeVisible();
  await expect(frame.locator('#npName')).toHaveValue('Delta project');
  await expect(selected(frame)).toHaveCount(2);
  await frame.locator('#npCancel').click();
  await projectRow(frame, 6).locator('td[data-key="nr"]').click({ button:'right' });
  await expect(selected(frame)).toHaveCount(1);
  await expect(projectRow(frame, 6)).toHaveAttribute('aria-selected', 'true');
});

test('Projecten: rechtsklik op alle veldtypen, ook direct na een bewerking, richt zich op het aangeklikte project', async ({ page }) => {
  const frame = await openProjects(page);
  const row = projectRow(frame, 2);
  const menu = frame.getByRole('menu', { name:/Rijacties: TBL002 · Beta project/ });
  await projectRow(frame, 1).locator('[data-key=name]').fill('Alpha gewijzigd');
  for (const selector of ['[data-key=name]', '[data-key=client]', '[data-key=nr] button.smallbtn', '[data-key=status] select', '[data-key=needHours] button', '[data-key="dept:Engineering"] input', '[data-key=start]']) {
    await row.locator(selector).click({ button:'right' });
    await expect(menu.getByRole('menuitem', { name:'Gantt', exact:true })).toBeVisible();
    await expect(menu.getByRole('menuitem', { name:'Project verwijderen…' })).toHaveCount(1);
    await page.keyboard.press('Escape');
    await expect(menu).toHaveCount(0);
  }
  await expect(projectRow(frame, 1).locator('[data-key=name]')).toHaveText('Alpha gewijzigd');
  await row.locator('[data-key=name]').press('Shift+F10');
  await menu.getByRole('menuitem', { name:'Project openen / bewerken' }).click();
  await expect(frame.locator('#npName')).toHaveValue('Beta project');
  await frame.locator('#npCancel').click();
  await row.locator('[data-key=client]').click({ button:'right' });
  await menu.getByRole('menuitem', { name:'Gantt', exact:true }).click();
  await expect(page.locator('#appFrame')).toHaveAttribute('data-active-app', 'gantt');
  await expect(frame.locator('#projectSel')).toHaveValue('table-project-2');
});

test('Projecten: rechtsklik en de actieknop op een smalle projectkaart gebruiken hetzelfde menu', async ({page}) => {
  const f=await openProjects(page);
  await page.setViewportSize({width:390,height:844});
  await expect(page.locator('html')).toHaveAttribute('data-mobile-mode','view');
  await page.locator('[data-mobile-action="currentMode"]').click();
  await page.locator('#mobileSheet [data-mobile-action="mode"]').click();
  await expect(f.locator('html')).toHaveAttribute('data-mobile-mode','edit');
  const card=f.locator('.mobile-project-card[data-project-id="table-project-2"]');
  const menu=f.getByRole('menu',{name:/Beta project/});
  await card.locator('.mobile-project-name').click({button:'right'});
  await expect(menu).toBeVisible();
  await page.keyboard.press('Escape');
  await card.locator('[data-project-menu]').click();
  await menu.getByRole('menuitem',{name:'Project openen / bewerken'}).click();
  await expect(f.locator('#npName')).toHaveValue('Beta project');
});

test('Projecten: laatste kleine scroll van de mobiele lijst sluit het menu niet, doorbladeren wel', async ({page}) => {
  const f=await openProjects(page);
  await page.setViewportSize({width:390,height:844});
  await expect(page.locator('html')).toHaveAttribute('data-mobile-mode','view');
  await page.locator('[data-mobile-action="currentMode"]').click();
  await page.locator('#mobileSheet [data-mobile-action="mode"]').click();
  await expect(f.locator('html')).toHaveAttribute('data-mobile-mode','edit');
  const card=f.locator('.mobile-project-card[data-project-id="table-project-2"]');
  const menu=f.getByRole('menu',{name:/Beta project/});
  await card.locator('[data-project-menu]').scrollIntoViewIfNeeded();
  // Let the mobile resize and web fonts settle before measuring scroll.
  // The menu and the final 3px scroll still happen in the same frame.
  await f.locator('html').evaluate(async()=>{
    await document.fonts.ready;
    await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
  });
  await card.evaluate(node => {
    const panel=node.closest('.projects-infinite-panel');
    panel.scrollTo({top:Math.max(0, panel.scrollTop-10),behavior:'instant'});
    node.querySelector('.mobile-project-name').dispatchEvent(new MouseEvent('contextmenu',
      {bubbles:true,cancelable:true,clientX:70,clientY:360,button:2}));
    panel.scrollBy({top:3,behavior:'instant'});
    panel.dispatchEvent(new Event('scroll'));
  });
  await expect(menu).toBeVisible();
  await card.evaluate(node=>node.closest('.projects-infinite-panel').scrollBy({top:50,behavior:'instant'}));
  await expect(menu).toHaveCount(0);
});

test('Projecten: rechtsklik van een lezer geeft inzage zonder verwijderacties', async ({page,context,request,baseURL}) => {
  const {headers}=await setupWork({page,context,request,baseURL});
  const email='viewer-'+crypto.randomUUID()+'@example.test';
  const user=await request.put('/api/users',{headers,data:{email,role:'viewer',active:true,displayName:'Lezer'}});
  expect(user.ok(),await user.text()).toBe(true);
  await context.setExtraHTTPHeaders({'X-CWS-Local-User-Email':email});
  const company=await context.request.post('/api/companies',{headers:{Origin:headers.Origin},data:{action:'select',companyId:headers['X-CWS-Company']}});
  expect(company.ok(),await company.text()).toBe(true);
  await page.goto('/index.html?app=projecten');
  const f=page.frameLocator('#appFrame');
  await f.locator('#rows [data-cws-row-key=P1] [data-key=name]').click({button:'right'});
  const menu=f.getByRole('menu',{name:/Rijacties/});
  await expect(menu.getByRole('menuitem',{name:'Gantt'})).toBeVisible();
  await expect(menu.getByRole('menuitem',{name:/verwijderen|bewerken/i})).toHaveCount(0);
  await expect(f.locator('[data-selection-action=delete]')).toHaveCount(0);
  await menu.getByRole('menuitem',{name:'Projectgegevens'}).click();
  await expect(f.locator('#npName')).toBeDisabled();
  await expect(f.locator('#npDelete')).toBeHidden();
  await expect(f.locator('#npSave')).toBeHidden();
});

test('Projecten: celbewerking en ureninput wijzigen geen rijselectie en selectiekolom blijft apart van datakolommen', async ({ page, request }) => {
  const frame = await openProjects(page);
  await projectRow(frame, 1).locator('.cws-row-selector').click();
  const name = projectRow(frame, 3).locator('td[data-key="name"]');
  await name.dblclick();
  await expect(frame.locator('#npBackdrop')).not.toBeVisible();
  await expect(selected(frame)).toHaveCount(1);
  await name.fill('Gamma gewijzigd');
  await name.press('Enter');
  await expect(projectRow(frame, 1).locator('.cws-row-selector')).toBeChecked();
  await expect(projectRow(frame, 3)).toHaveAttribute('aria-selected', 'false');
  const hours = projectRow(frame, 3).locator('td[data-key="dept:Engineering"] input');
  await hours.fill('8');
  await hours.press('Tab');
  await expect(projectRow(frame, 1).locator('.cws-row-selector')).toBeChecked();
  await expect(selected(frame)).toHaveCount(1);
  await persist(page);
  const saved = (await serverState(request)).state.projects.byId['table-project-3'];
  expect(saved.name).toBe('Gamma gewijzigd');
  expect(saved.deptHours.Engineering).toBe(8);
  await frame.locator('#colsBtn').click();
  const wizard = frame.locator('.cws-modal').last();
  const clientSetting = wizard.locator('.cws-colwiz-row').filter({ hasText:'client' });
  await clientSetting.locator('input[type="checkbox"]').uncheck();
  await wizard.getByRole('button', { name:'Toepassen', exact:true }).click();
  await expect(projectRow(frame, 1).locator('td[data-key="client"]')).toBeHidden();
  await expect(projectRow(frame, 1).locator('.cws-selection-cell')).toBeVisible();
  await expect(projectRow(frame, 1).locator('td[data-key="nr"]')).toBeVisible();
  await expect(projectRow(frame, 1).locator('td[data-key="dept:Engineering"]')).toBeVisible();
});

test('TableManager: anonieme rijen houden hun selectie bij bewerken en verwijderen van een andere rij', async ({ page, request }) => {
  const frame = await openProjects(page);
  const dialog = await clients(page, frame);
  const byName = name => dialog.locator('tbody tr').filter({ hasText:name });
  await byName('Beta klant').locator('.cws-row-selector').click();
  await byName('Delta klant').locator('.cws-row-selector').click();
  const keysBefore = await dialog.locator('tr[aria-selected="true"]').evaluateAll(rows => rows.map(row => row.dataset.cwsRowKey));
  const name = byName('Delta klant').locator('td[data-key="name"]');
  await name.fill('Delta gewijzigd');
  await page.keyboard.press('Tab');
  await expect(dialog.locator('tr[aria-selected="true"]')).toHaveCount(2);
  await expect(byName('Delta gewijzigd').locator('.cws-row-selector')).toBeChecked();
  await byName('Alpha klant').getByRole('button', { name:'Verwijder', exact:true }).click();
  const confirm = page.getByRole('alertdialog', { name:'Rij verwijderen?' });
  await expect(confirm).toContainText('Alpha klant');
  await confirm.locator('[data-delete-confirm]').click();
  await expect(dialog.locator('tbody tr')).toHaveCount(4);
  expect(await dialog.locator('tr[aria-selected="true"]').evaluateAll(rows => rows.map(row => row.dataset.cwsRowKey))).toEqual(keysBefore);
  await byName('Beta klant').locator('.cws-row-menu').click();
  await expect(frame.getByRole('menu')).toBeVisible();
  await expect(dialog.locator('.cws-selection-count')).toHaveText('2 geselecteerd');
  await page.keyboard.press('Escape');
  await expect(dialog).toBeVisible();
  await persist(page);
  const saved = (await serverState(request)).state.settings.tables.clients;
  expect(saved.map(row => row.name)).toEqual(['Beta klant', 'Gamma klant', 'Delta gewijzigd', '=SOM(A1:A2)']);
  expect(saved.every(row => !Object.keys(row).some(key => /cwsRowKey|selected/.test(key)))).toBe(true);
});

test('Projecten: toetsenbordbereik en Ctrl+A blijven binnen de zichtbare rijen en laten tekstbewerking vrij', async ({ page }) => {
  const frame = await openProjects(page);
  const second = projectRow(frame, 2).locator('.cws-row-selector');
  await second.focus();
  await second.press('Space');
  await second.press('Shift+ArrowDown');
  await expect(selected(frame)).toHaveCount(2);
  await expect(projectRow(frame, 3).locator('.cws-row-selector')).toBeFocused();
  await frame.locator('#search').fill('Zuid');
  await projectRow(frame, 4).locator('.cws-row-selector').focus();
  await page.keyboard.press('Control+a');
  await expect(frame.locator('.cws-selection-count')).toHaveText('5 geselecteerd · 2 buiten filter');
  await frame.locator('#search').fill('');
  await expect(projectRow(frame, 1).locator('.cws-row-selector')).not.toBeChecked();
  const name = projectRow(frame, 1).locator('td[data-key="name"]');
  await name.focus();
  await page.keyboard.press('Control+a');
  await expect(frame.locator('.cws-selection-count')).toHaveText('5 geselecteerd');
});

test('TableManager: gefilterde bulkselectie, CSV en kopiëren gebruiken expliciet de selectie inclusief verborgen rijen', async ({ page, request, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  const frame = await openProjects(page);
  const dialog = await clients(page, frame);
  const before = await serverState(request);
  const rows = dialog.locator('tbody tr');
  await rows.filter({ hasText:'Beta klant' }).locator('.cws-row-selector').click();
  await dialog.locator('[data-el="q"]').fill('SOM');
  await expect(rows).toHaveCount(1);
  await dialog.locator('.cws-select-visible').check();
  await expect(dialog.locator('.cws-selection-count')).toHaveText('2 geselecteerd · 1 buiten filter');
  const pending = page.waitForEvent('download');
  await dialog.getByRole('button', { name:'Selectie exporteren', exact:true }).click();
  const download = await pending;
  expect(download.suggestedFilename()).toBe('settings.clients-selectie.csv');
  const csv = await readFile(await download.path(), 'utf8');
  expect(csv).toContain('Beta klant');
  expect(csv).toContain("'=SOM(A1:A2)");
  expect(csv).not.toContain('Alpha klant');
  expect(csv).not.toContain('Gamma klant');
  await dialog.getByRole('button', { name:'Selectie kopiëren', exact:true }).click();
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toContain('Beta klant');
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  expect(copied).toContain("'=SOM(A1:A2)");
  expect(copied).not.toContain('Gamma klant');
  expect(await page.evaluate(() => CWS.storageStatus.unsynced)).toBe(false);
  expect((await serverState(request)).version).toBe(before.version);
});

test('TableManager: rijmenu verwijdert alleen de doelrij en gebruikt de bestaande bevestiging', async ({ page, request }) => {
  const frame = await openProjects(page);
  const dialog = await clients(page, frame);
  const rows = dialog.locator('tbody tr');
  await rows.filter({ hasText:'Beta klant' }).locator('.cws-row-selector').click();
  await rows.filter({ hasText:'Gamma klant' }).locator('.cws-row-selector').click();
  await rows.filter({ hasText:'Gamma klant' }).locator('.cws-row-menu').click();
  const menu = frame.getByRole('menu');
  await expect(dialog.locator('.cws-selection-count')).toHaveText('2 geselecteerd');
  const removeRow = menu.getByRole('menuitem', { name:'Alleen deze rij verwijderen…', exact:true });
  await removeRow.click();
  const question = page.getByRole('alertdialog', { name:'Rij verwijderen?', exact:true });
  await expect(question).toContainText('Gamma klant');
  await question.locator('[data-delete-cancel]').click();
  await expect(question).toBeHidden();
  await expect(rows).toHaveCount(5);
  await rows.filter({ hasText:'Gamma klant' }).locator('.cws-row-menu').click();
  await removeRow.click();
  await expect(question).toContainText('Gamma klant');
  await question.locator('[data-delete-confirm]').click();
  await expect(rows).toHaveCount(4);
  await expect(rows.filter({ hasText:'Beta klant' }).locator('.cws-row-selector')).toBeChecked();
  await expect(dialog.locator('.cws-selection-count')).toHaveText('1 geselecteerd');
  await persist(page);
  expect((await serverState(request)).state.settings.tables.clients.map(row => row.name)).toEqual(['Alpha klant', 'Beta klant', 'Delta klant', '=SOM(A1:A2)']);
});

test('TableManager: tussentijdse state-herordening exporteert de geselecteerde record en geen vervanger op dezelfde index', async ({ page }) => {
  const frame = await openProjects(page);
  const dialog = await clients(page, frame);
  await dialog.locator('tbody tr').filter({ hasText:'Beta klant' }).locator('.cws-row-selector').click();
  await page.evaluate(() => CWS.setState(state => {
    state.settings.tables.clients.reverse();
    return state;
  }));
  const pending = page.waitForEvent('download');
  await dialog.getByRole('button', { name:'Selectie exporteren', exact:true }).click();
  const csv = await readFile(await (await pending).path(), 'utf8');
  expect(csv).toContain('Beta klant');
  expect(csv).not.toContain('Delta klant');
  expect(csv).not.toContain('Alpha klant');
  await dialog.locator('[data-el="q"]').fill('Beta');
  await expect(dialog.locator('tbody tr .cws-row-selector')).toBeChecked();
  await expect(dialog.locator('.cws-selection-count')).toHaveText('1 geselecteerd');
});
