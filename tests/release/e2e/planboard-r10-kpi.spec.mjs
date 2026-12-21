import {test, expect} from '@playwright/test';
import {enableMobileEditing} from '../helpers/mobile-view.mjs';
import {openPracticeBoard} from '../helpers/p32-planboard.mjs';
import {dayPlanningB0} from "../helpers/dayplanning-fixture.mjs";

test.use({viewport: {width: 1440, height: 1000}});

test('R10 KPI: a positive four-week total retains the daily overload and the filtered share', async ({page,context,baseURL}, info) => {
  const {frame:f} = await openPracticeBoard({page,context,baseURL});
  const metric = key => f.getByTestId('dp-metric-' + key);
  const alert = f.getByTestId('dp-day-conflicts');
  const workload = f.locator('#dp-workload');
  await f.locator('[data-action=more-r05]').click();
  await f.locator('[data-scale="day"]').click();
  await f.locator('[data-action=more-r05]').click();
  await expect(metric('roster')).toHaveText('160');
  await expect(metric('planned')).toHaveText('100');
  await expect(metric('free')).toHaveText('60');
  await expect(alert).toBeInViewport();
  await expect(alert).toContainText(/Dagconflict.*ma 7 dec.*Sam.*12 \/ 8 mensuren/);
  await f.getByTestId('dp-search').fill('Maatcontrole');
  await expect(metric('selection')).toHaveText('4 mensuren in deze selectie');
  await expect(metric('planned')).toHaveText('100');
  await expect(metric('free')).toHaveText('60');
  await expect(alert).toBeInViewport();
  await info.attach('four-week-overload',{body:await page.screenshot(),contentType:'image/png'});
  await alert.click();
  await expect(workload).toBeVisible();
  await expect(workload.locator('.dp-workload-row')).toContainText(/Sam.*100 \/ 160 mensuren.*4 mensuren in deze selectie.*60/);
  await workload.getByRole('button',{name:/Dagconflict/}).click();
  await expect(workload).toBeHidden();
  await expect(metric('planned')).toHaveText('12');
  await expect(metric('free')).toHaveText('-4');
  await expect(metric('selection')).toHaveText('4 mensuren in deze selectie');
  await f.getByRole('button',{name:'Werkdruk',exact:true}).click();
  await expect(workload).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(workload).toBeHidden();
});

for (const [lang,alert,workload] of [['de','Tageskonflikt','Auslastung'],['en','Daily conflict','Workload']]) {
  test('R10 KPI: visible mobile warning and workload in '+lang,async ({page,context,baseURL})=>{
    await page.setViewportSize({width:390,height:844});
    const {frame:f}=await openPracticeBoard({page,context,baseURL},lang);
    await enableMobileEditing(page);
    const warning=f.getByTestId('dp-day-conflicts');
    await expect(warning).toContainText(alert);
    await warning.scrollIntoViewIfNeeded();
    await expect(warning).toBeInViewport();
    const bar=f.locator('.dp-metrics');
    expect(await bar.evaluate(node=>node.scrollWidth<=node.clientWidth)).toBe(true);
    await bar.getByRole('button',{name:workload,exact:true}).click();
    await expect(f.locator('#dp-workload')).toBeVisible();
    await expect(f.locator('#dp-workload')).toContainText(/Sam.*12 \/ 8/);
  });
}

test('R10 KPI: crew members count once and machine, pool and consumable units stay separate', async ({page,context,baseURL})=>{
  const {origin, hostname}=new URL(baseURL);
  if(hostname!=='127.0.0.1')throw new Error('Local test server only');
  const state=dayPlanningB0();
  const crew={name:'Ploeg Noord',employeeIds:['JAN','PIET'],resourceBookings:[{resourceId:'LB1',quantity:1}]};
  state.settings.datasets.teams={order:['CREW'],byId:{CREW:{id:'CREW',active:true,...crew}}};
  Object.assign(state.planningAssignments.find(a=>a.id==='N01'),{
    teamIds:['CREW'],teamSnapshots:[{version:1,teamId:'CREW',...structuredClone(crew)}]
  });
  const headers={Origin:origin,'X-CWS-Local-User-Email':'local-admin@cws.test'};
  const created=await context.request.post('/api/platform',{headers,data:{
    name:'R10 KPI '+crypto.randomUUID(),ownerEmail:headers['X-CWS-Local-User-Email'],status:'active'
  }});
  expect(created.status()).toBe(201);
  const {company}=await created.json();
  const selected=await context.request.post('/api/companies',{headers,data:{action:'select',companyId:company.id}});
  expect(selected.ok()).toBe(true);
  headers['X-CWS-Company']=company.id;
  const before=await context.request.get('/api/state?payload=raw-state',{headers});
  const seeded=await context.request.put('/api/state',{headers,data:{state,baseVersion:Number(before.headers()['x-cws-version'])}});
  expect(seeded.ok(),await seeded.text()).toBe(true);
  await page.goto('/index.html?app=capaciteit-dagplanning&lang=nl');
  const f=page.frameLocator('#appFrame'), metric=key=>f.getByTestId('dp-metric-'+key);
  await f.locator('[data-action="filters"]').click();
  const type=f.locator('[data-dp="resourceType"]');
  await type.selectOption('team');
  await f.locator('[data-dp="resourceId"]').selectOption('CREW');
  await expect(metric('roster')).toHaveText('16');
  await expect(metric('planned')).toHaveText('8');
  await expect(metric('free')).toHaveText('8');
  await expect(metric('selection')).toHaveText('4 mensuren in deze selectie');
  await f.getByRole('button',{name:'Werkdruk',exact:true}).click();
  const rows=f.locator('.dp-workload-row');
  await expect(rows).toHaveCount(2);
  await expect(rows.filter({hasText:'Jan'})).toContainText('6 / 8 mensuren');
  await expect(rows.filter({hasText:'Piet'})).toContainText('2 / 8 mensuren');
  await page.keyboard.press('Escape');
  await type.selectOption('machine');
  await expect(metric('roster')).toHaveText('22');
  await expect(metric('planned')).toHaveText('7');
  await type.selectOption('tool');
  await expect(metric('roster')).toHaveText('48');
  await expect(metric('planned')).toHaveText('8');
  await expect(f.locator('.dp-load-values')).toContainText('stukuren');
  await type.selectOption('consumable');
  await expect(f.locator('.dp-metrics')).toContainText('Geen urenrooster');
  await expect(metric('roster')).toHaveCount(0);
});
