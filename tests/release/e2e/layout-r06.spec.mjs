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
test("R06 layouts",async({page,context,request,baseURL})=>{
test.setTimeout(100000);
await open({page,context,request,baseURL});
for(const app of ['gantt','capaciteit','projecten','instellingen','capaciteit-dagplanning']){
await page.goto('/index.html?app='+app);
await expect(page.locator("body")).toHaveAttribute("data-cws-ready","true");
for(let width of [1440,1024,390,320]){
await page.setViewportSize({width,height:900});await page.waitForTimeout(500);
const f=page.frames().find(x=>x.url().includes('/layers/'));
let geom=await f.evaluate(()=>{
let list=[...document.querySelectorAll('button,summary.btn')].filter(n=>n.getClientRects().length&&!n.closest('tbody,.dp-timeline,.dp-underlists,.mobile-task,.dp-workspace')&&n.innerText.trim().length>2&&n.getBoundingClientRect().top<570)
return {clip:list.filter(n=>n.scrollWidth>n.clientWidth+4||n.getBoundingClientRect().right>innerWidth+2).slice(0,6).map(n=>n.innerText.slice(0,22)),page:document.documentElement.scrollWidth-innerWidth}
});
expect.soft(geom.page, app+' '+width).toBe(0);
expect.soft(geom.clip, app+' '+width).toEqual([]);
}
}
})
