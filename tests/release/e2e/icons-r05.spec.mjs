import {openPlanboardMore} from '../helpers/planboard-more.mjs';
import {test, expect} from '@playwright/test';
import {dayPlanningB0, DAYPLANNING_DATE} from '../helpers/dayplanning-fixture.mjs';

const ADMIN = 'local-admin@cws.test';
const auth = (baseURL, companyId = '') => ({Origin: new URL(baseURL).origin, 'X-CWS-Local-User-Email': ADMIN, ...(companyId ? {'X-CWS-Company': companyId, Cookie: 'cws_company=' + companyId} : {})});
async function state(request, baseURL, companyId) {
  const response = await request.get('/api/state?payload=raw-state', {headers: auth(baseURL, companyId)});
  expect(response.ok(), await response.text()).toBe(true);
  return {value: await response.json(), version: Number(response.headers()['x-cws-version'])};
}
async function open({page, context, request, baseURL}, adjust = value => value) {
  const created = await request.post('/api/platform', {headers: auth(baseURL), data: {name: 'Day planning drag ' + crypto.randomUUID(), ownerEmail: ADMIN, status: 'active'}});
  expect(created.status(), await created.text()).toBe(201);
  const company = (await created.json()).company, before = await state(request, baseURL, company.id);
  const seeded = await request.put('/api/state', {headers: auth(baseURL, company.id), data: {baseVersion: before.version, state: adjust(dayPlanningB0())}});
  expect(seeded.ok(), await seeded.text()).toBe(true);
  const selected = await context.request.post('/api/companies', {headers: auth(baseURL), data: {action: 'select', companyId: company.id}});
  expect(selected.ok(), await selected.text()).toBe(true);
  await page.goto('/index.html?app=capaciteit-dagplanning', {waitUntil: 'domcontentloaded'});
  await expect(page.locator('body')).toHaveAttribute('data-cws-ready', 'true');
  const frame = page.frameLocator('#appFrame');
  await expect(frame.getByTestId('dayplanning-board')).toHaveAttribute('data-ready', 'true');
  return {frame, company};
}
test('R05 desktop icons, original revision actions and mobile access',async ({page,context,request,baseURL})=>{
  const errors=[];
  page.on('pageerror',err=>errors.push(err.message));
  const {frame:f}=await open({page,context,request,baseURL});
  const more=f.locator('[data-action=more-r05]');
  const secondary=f.locator('.dp-header [data-action=save-view]');
  await expect(more).toBeVisible();
  await expect(more).toHaveAttribute('aria-expanded','false');
  await expect(secondary).toBeHidden();
  await expect(f.locator('.dp-header [data-action=print]')).toBeVisible();
  await openPlanboardMore(f);
  await expect(secondary).toBeVisible();
  await more.press('Escape');
  await expect(more).toHaveAttribute('aria-expanded','false');
  await expect(secondary).toBeHidden();
  await page.setViewportSize({width:390,height:844});
  await expect(page.locator('html')).toHaveAttribute('data-mobile-mode','view');
  await expect(f.locator('[data-action=add-assignment]').first()).toBeHidden();
  await page.locator('#mobileTop [data-mobile-action=currentMode]').click();
  await page.locator('#mobileSheet [data-mobile-action=mode]').click();
  await expect(page.locator('html')).toHaveAttribute('data-mobile-mode','edit');
  await expect(more).toBeVisible();
  await expect(f.locator('[data-action=add-assignment]').first()).toBeVisible();
  const toolbar=f.locator('.dp-header');
  await expect(toolbar.locator('[data-action=print]')).toBeHidden();
  await more.click({timeout:3000});
  for(const name of ['print','export-csv','resource-manager','employee-manager','save-view']){
    await expect(toolbar.locator('[data-action="'+name+'"]')).toBeVisible({timeout:2000});
  }
  await more.click();
  await expect(toolbar.locator('[data-action=print]')).toBeHidden();
  await page.setViewportSize({width:1440,height:900});
  for(const app of ['gantt','projecten','capaciteit','instellingen']){
    await page.goto('/index.html?app='+app);
    await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');
    await expect(f.locator('[data-cws-icon]:visible').first()).toBeVisible({timeout:4000});
    await page.waitForTimeout(350);
    const count=await f.locator('[data-cws-icon]:visible').count();
    expect(count).toBeGreaterThan(5);
    expect(await f.locator('body').evaluate(n=>n.ownerDocument.documentElement.scrollWidth<=n.ownerDocument.documentElement.clientWidth+2)).toBe(true);
    if(app==='gantt'){
      await expect(f.locator('[data-hour-r04]:visible').first()).toHaveAttribute('data-cws-icon','Clock3');
      await f.locator('[data-hour-r04]:visible').first().click();
      await expect(f.locator('dialog[open] header [data-cws-icon=Printer]')).toBeVisible({timeout:2000});
      await page.keyboard.press('Escape');
      await expect(f.locator('#revisionsBtn')).toBeVisible();
      await expect(f.locator('#undoBtn')).toHaveAttribute('title',/project/);
      expect(await f.locator('.r05-revision-menu summary').evaluate(b=>getComputedStyle(b).fontSize)).toBe('0px');
      await f.locator('.r05-revision-menu summary').click({timeout:2500});
      await expect(f.locator('.r05-revision-menu [data-trigger]:visible')).toHaveCount(4,{timeout:2500});
      await f.locator('.r05-revision-menu summary').click();
      await expect(f.locator('[data-zoom=week]')).toHaveAttribute('data-cws-icon','CalendarRange');
      expect(await f.locator('[data-zoom=week]').evaluate(b=>getComputedStyle(b,'::before').maskImage)).toContain('svg');
    }
  }
  expect(errors).toEqual([]);
});
test('R05 mobile Gantt keeps all four scales on one row',async({page,context,request,baseURL})=>{
  const {frame:f}=await open({page,context,request,baseURL});
  await page.goto('/index.html?app=gantt');
  for(const width of [320,360,390,412]){
    await page.setViewportSize({width,height:844});
    if(width===320){
      await expect(page.locator('html')).toHaveAttribute('data-mobile-mode','view');
      await page.locator('#mobileTop [data-mobile-action=currentMode]').click();
      for(const scale of ['day','week','month'])await expect(page.locator('#mobileSheet [data-mobile-action='+scale+']')).toBeVisible();
      await page.locator('#mobileSheet [data-mobile-action=mode]').click();
    }
    await expect(page.locator('html')).toHaveAttribute('data-mobile-mode','edit');
    const scales=f.locator('.mobile-gantt-segments:has([data-hour-r04]) button');
    await expect(scales.first()).toBeVisible();
    await expect(scales).toHaveCount(4);
    await expect.poll(()=>scales.evaluateAll(nodes=>{
      const boxes=nodes.map(n=>n.getBoundingClientRect());
      return boxes.every(b=>b.height>=44&&b.left>=0&&b.right<=innerWidth+1&&Math.abs(b.top-boxes[0].top)<1);
    }),{timeout:3000}).toBe(true);
  }
});
