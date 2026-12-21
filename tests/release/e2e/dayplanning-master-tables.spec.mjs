import {selectPlanningLens} from '../helpers/planboard-perspective.mjs';
import {openPlanboardMore} from '../helpers/planboard-more.mjs';
import { test, expect } from '@playwright/test';
import { dayPlanningB0 } from '../helpers/dayplanning-fixture.mjs';

const admin = 'local-admin@cws.test';
const auth = (baseURL, companyId, email = admin) => ({
  Origin: new URL(baseURL).origin,
  'X-CWS-Local-User-Email': email,
  ...(companyId ? { 'X-CWS-Company': companyId, Cookie: 'cws_company=' + companyId } : {})
});

async function companyFixture(request, baseURL) {
  const create = await request.post('/api/platform', { headers: auth(baseURL), data: {
    name: 'Stamtabellen ' + crypto.randomUUID(), ownerEmail: admin, status: 'active'
  } });
  expect(create.status(), await create.text()).toBe(201);
  const {company} = await create.json(), headers = auth(baseURL, company.id);
  const before = await request.get('/api/state?payload=raw-state', {headers});
  const save = await request.put('/api/state', {headers, data: {
    state: dayPlanningB0(), baseVersion: Number(before.headers()['x-cws-version'])
  }});
  expect(save.ok(), await save.text()).toBe(true);
  return company.id;
}

async function openBoard(page, baseURL, id, email = admin) {
  const selected = await page.context().request.post('/api/companies', { headers: auth(baseURL, '', email), data: {action:'select', companyId:id} });
  expect(selected.ok(), await selected.text()).toBe(true);
  await page.goto('/index.html?app=capaciteit-dagplanning', {waitUntil:'domcontentloaded'});
  const frame = page.frameLocator('#appFrame');
  await expect(frame.getByTestId('dayplanning-board')).toBeVisible();
  return frame;
}

async function enableBoardEditing(page,frame) {
  await expect(page.locator('html')).toHaveAttribute('data-mobile-mode','view');
  await expect(frame.locator('.dp-reader-bar')).toBeVisible();
  await expect(frame.locator('.dp-mobile-list')).toBeHidden();
  await page.locator('[data-mobile-action=currentMode]').click();
  await page.locator('#mobileSheet [data-mobile-action=mode]').click();
  await expect(page.locator('html')).toHaveAttribute('data-mobile-mode','edit');
}

test('planning master tables create, edit, refresh and retain both kinds of record', async ({page, request, baseURL}) => {
  const id = await companyFixture(request, baseURL);
  await page.setViewportSize({width:1550,height:1000});
  const frame = await openBoard(page, baseURL, id);
  for (const [kind, button, add, lens, original, changed] of [
    ['employee','employee-manager','+ Werknemer','people','Monteur test','Monteur gewijzigd'],
    ['resource','resource-manager','+ Middel','resources','Werkbus test','Werkbus gewijzigd']
  ]) {
    await openPlanboardMore(frame);
    await frame.locator('[data-action="'+button+'"]').first().click();
    const manager = frame.getByTestId('dp-'+kind+'-manager'), editor = frame.getByTestId('dp-'+kind+'-dialog');
    await expect(manager.getByRole('columnheader',{name:'Afdeling'})).toBeVisible();
    await manager.getByRole('searchbox').fill('onbekende zoektekst');
    await manager.getByRole('button',{name:add,exact:true}).click();
    await editor.getByLabel('Naam',{exact:true}).fill(original);
    await expect(editor.getByLabel('Afdeling',{exact:true})).toHaveValue('PR');
    await editor.getByTestId('dp-save').click();
    const row = manager.locator('tbody tr').filter({hasText:original});
    await expect(row).toHaveCount(1);
    await row.getByRole('button').click();
    await editor.getByLabel('Naam',{exact:true}).fill(changed);
    await editor.getByTestId('dp-save').click();
    await expect(manager.locator('tbody tr').filter({hasText:changed})).toHaveCount(1);
    await expect(row).toHaveCount(0);
    await manager.getByRole('button',{name:'Sluiten',exact:true}).click();
    await selectPlanningLens(frame,lens);
    await expect(frame.locator('.dp-resource-row .dp-row-label').filter({hasText:changed})).toHaveCount(1);
  }
  await page.reload({waitUntil:'domcontentloaded'});
  await page.setViewportSize({width:360,height:800});
  await enableBoardEditing(page,frame);
  await frame.locator('[data-action="more-r05"]').click();
  await frame.locator('[data-action="resource-manager"]').first().click();
  const manager = frame.getByTestId('dp-resource-manager');
  await expect(manager.getByText('Werkbus gewijzigd',{exact:true})).toBeVisible();
  const bounds = await manager.boundingBox();
  expect(bounds.x).toBeGreaterThanOrEqual(0);
  expect(bounds.x+bounds.width).toBeLessThanOrEqual(360);
  const stored = await request.get('/api/state?payload=raw-state', {headers:auth(baseURL,id)});
  const state = await stored.json();
  expect(state.settings.tables.employees.filter(e=>e.name==='Monteur gewijzigd')).toHaveLength(1);
  expect(Object.values(state.resources.byId).filter(r=>r.name==='Werkbus gewijzigd')).toHaveLength(1);
});

test('viewers open each table and read records with editing disabled', async ({browser,request,baseURL}) => {
  const id = await companyFixture(request, baseURL), email = 'reader-'+crypto.randomUUID()+'@cws.test';
  const create = await request.put('/api/users',{headers:auth(baseURL,id),data:{email,role:'viewer',active:true,displayName:'Lezer'}});
  expect(create.ok(),await create.text()).toBe(true);
  const context = await browser.newContext({baseURL,extraHTTPHeaders:{'X-CWS-Local-User-Email':email}});
  try {
    const frame = await openBoard(await context.newPage(),baseURL,id,email);
    for(const [kind,id,add] of [['employee','JAN','+ Werknemer'],['resource','BUS','+ Middel']]) {
      await openPlanboardMore(frame);
      await frame.locator('[data-action="'+kind+'-manager"]').first().click();
      const manager = frame.getByTestId('dp-'+kind+'-manager');
      await expect(manager.getByRole('button',{name:add,exact:true})).toHaveCount(0);
      await manager.locator('[data-open-resource="'+id+'"] button').click();
      const editor = frame.getByTestId('dp-'+kind+'-dialog');
      await expect(editor.getByLabel('Naam',{exact:true})).toBeDisabled();
      await expect(editor.getByTestId('dp-save')).toHaveCount(0);
      await editor.getByRole('button',{name:'Sluiten',exact:true}).click();
      await manager.getByRole('button',{name:'Sluiten',exact:true}).click();
    }
  } finally { await context.close(); }
});

test('phone list shows chosen columns and keeps filtered work separate from employee availability', async ({page,request,baseURL}) => {
  await page.setViewportSize({width:390,height:844});
  const company = await companyFixture(request,baseURL);
  const frame = await openBoard(page,baseURL,company);
  await enableBoardEditing(page,frame);
  const cards = frame.locator('.dp-mobile-list'), table = frame.locator('.dp-main .dp-table');
  await expect(cards).toBeVisible();
  await frame.locator('[data-dp=layout]').selectOption('table');
  await expect(table).toBeVisible();
  await expect(cards).toBeHidden();
  await expect(table.locator('tbody tr')).toHaveCount(5);
  const scroll = frame.locator('.dp-table-scroll');
  expect(await scroll.evaluate(el => el.scrollWidth > el.clientWidth)).toBe(true);
  expect(await frame.locator('body').evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  await frame.locator('[data-dp=layout]').selectOption('board');
  await expect(cards).toBeVisible();
  await frame.getByRole('button',{name:'Kolommen',exact:true}).click();
  const columns = frame.getByTestId('dp-columns-dialog');
  await columns.locator('[data-column-key="time"] input').uncheck();
  await columns.getByRole('button',{name:'Toepassen',exact:true}).click();
  await expect(table).toBeVisible();
  await expect(table.locator('th[data-column="time"]')).toHaveCount(0);
  await frame.locator('[data-dp=layout]').selectOption('board');
  await frame.locator('[data-lens="people"]').click();
  await frame.locator('[data-action="filters"]').click();
  await frame.locator('[data-dp="projectId"]').selectOption('P-26042');
  const jan = frame.locator('[data-mobile-resource-id="JAN"]');
  await expect(jan).toContainText('Geen werk binnen deze selectie.');
  await expect(jan).not.toContainText('Geen werk ingepland');
  await frame.locator('[data-action="clear-filters"]').click();
  await expect(jan).toContainText('Samenstellen');
  await expect(jan).toContainText('Lassen liggers');
});
