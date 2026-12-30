import { test, expect } from '@playwright/test';
import { dayPlanningB0, DAYPLANNING_DATE } from '../helpers/dayplanning-fixture.mjs';
import { enableMobileEditing } from '../helpers/mobile-view.mjs';

async function setup({page, context, baseURL}, language='nl') {
  const {origin, hostname}=new URL(baseURL);
  if(hostname!=='127.0.0.1')throw Error('Local test server only');
  const ownerEmail='local-admin@cws.test';
  const headers={Origin:origin,'X-CWS-Local-User-Email':ownerEmail};
  const created=await context.request.post('/api/platform',{headers,data:{name:'Planning '+crypto.randomUUID(),ownerEmail,status:'active'}});
  expect(created.status()).toBe(201);
  const {company:{id}}=await created.json();
  expect((await context.request.post('/api/companies',{headers,data:{action:'select',companyId:id}})).ok()).toBeTruthy();
  headers['X-CWS-Company']=id;
  const previous=await context.request.get('/api/state?payload=raw-state',{headers});
  const state=dayPlanningB0();
  for(const date of [DAYPLANNING_DATE,'2026-12-08']){
    for(let i=0;i<6;i++)state.planningAssignments.push({
      id:'OPEN-'+date+'-'+i,title:'Montage '+i,departmentId:'PR',projectId:'P-26041',
      date,employeeIds:[],requiredPeople:1,hours:2,startTime:'10:00',endTime:'12:00',dayPlanningVersion:1,
      resourceBookings:[],requirements:[],releaseStatus:'concept',hoursSource:'manual-assignment'
    });
  }
  const saved=await context.request.put('/api/state',{headers,data:{state,baseVersion:Number(previous.headers()['x-cws-version'])}});
  expect(saved.ok(),await saved.text()).toBeTruthy();
  await page.goto('/index.html?app=capaciteit-dagplanning&lang='+language);
  const f=page.frameLocator('#appFrame');
  await expect(f.getByTestId('dayplanning-board')).toHaveAttribute('data-ready','true');
  await page.waitForFunction(()=>CWS.getState().meta.v78PostBootIntegrityReason==='after-app-ready');
  return f;
}
const bookings=frame=>frame.locator('#cpRoot').evaluate(()=>CWS_DayPlanningBoard.getFilteredAssignments().map(a=>a.id));
const settings=frame=>frame.locator('[data-action=board-density]');
const openMonth=async frame=>{
  await frame.locator('[data-lens=people]').click();
  await frame.locator('[data-period=month]').click();
};
for(const lang of ['nl','en','de'])test('Planbord preserves toolbar, sources and full bookings · '+lang,async({page,context,baseURL})=>{
  await page.setViewportSize({width:1920,height:1050});
  const f=await setup({page,context,baseURL},lang);
  const compact={nl:'Compact',en:'Compact',de:'Kompakt'}[lang];
  const full={nl:'Uitgebreid',en:'Expanded',de:'Erweitert'}[lang];
  await expect(settings(f)).toContainText(compact);
  await openMonth(f);
  const before=await bookings(f);
  const unassigned=f.locator('.dp-track[data-resource-kind=people][data-resource-id=""]');
  const firstDay=unassigned.locator('[data-start-date="'+DAYPLANNING_DATE+'"]');
  const secondDay=unassigned.locator('[data-start-date="2026-12-08"]');
  const toggle=unassigned.locator('[data-action=unassigned-day]').first();
  await expect(firstDay).toHaveCount(2);
  await expect(secondDay).toHaveCount(2);
  await expect(toggle).toContainText('+4');
  await toggle.click();
  await expect(firstDay).toHaveCount(6);
  await expect(secondDay).toHaveCount(2);
  await toggle.click();
  await expect(firstDay).toHaveCount(2);
  expect(await bookings(f)).toEqual(before);
  const drawer=f.locator('cws-resource-lists');
  await expect(drawer.getByRole('tab')).toHaveCount(7);
  await expect(drawer.getByRole('listbox')).toHaveCount(0);
  await drawer.locator('[data-source="all"]').click();
  await expect(drawer.getByRole('listbox')).toHaveCount(4);
  const grip=drawer.locator('.resize-source');
  const deck=drawer.locator('.deck'), height=(await deck.boundingBox()).height;
  await grip.press('ArrowUp');
  await expect.poll(async()=>(await deck.boundingBox()).height).toBeGreaterThan(height);
  await drawer.locator('summary').first().click();
  await expect(drawer.getByRole('listbox')).toHaveCount(0);
  const previousTop=(await f.locator('.dp-workspace').boundingBox()).y;
  await settings(f).click();
  await expect(settings(f)).toContainText(full);
  await expect(f.locator('[data-action=manage-views]')).toBeVisible();
  expect((await f.locator('.dp-workspace').boundingBox()).y).toBeGreaterThan(previousTop);
  await page.reload();
  await expect(settings(f)).toContainText(full);
  await settings(f).click();
  await expect(settings(f)).toContainText(compact);
  await openMonth(f);
  expect(await bookings(f)).toEqual(before);
});
test('Planbord mobile edit mode preserves access to compact tools',async({page,context,baseURL})=>{
  await page.setViewportSize({width:390,height:844});
  const f=await setup({page,context,baseURL});
  await enableMobileEditing(page);
  await expect(settings(f)).toBeVisible();
  await settings(f).click();
  await expect(f.locator('[data-action=employee-manager]')).toBeVisible();
  await settings(f).click();
  await openMonth(f);
  const row=f.locator('.dp-track[data-resource-kind=people][data-resource-id=""]');
  await row.locator('[data-action=unassigned-day]').first().click();
  await expect(row.locator('[data-start-date="'+DAYPLANNING_DATE+'"]')).toHaveCount(6);
});
