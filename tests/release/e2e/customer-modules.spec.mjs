import {test,expect} from '@playwright/test';

const OWNER='local-admin@cws.test';
const READY=['projecten','gantt','capaciteit','instellingen'];
async function customer(context,baseURL){
  const headers={Origin:new URL(baseURL).origin,'X-CWS-Local-User-Email':OWNER};
  const created=await context.request.post('/api/platform',{headers,data:{name:'Klantmodules '+crypto.randomUUID(),ownerEmail:OWNER,status:'active'}});
  expect(created.status(),await created.text()).toBe(201);
  const company=(await created.json()).company;
  const selected=await context.request.post('/api/companies',{headers,data:{action:'select',companyId:company.id}});
  expect(selected.ok()).toBe(true);
  return company;
}
async function ready(page){await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');await expect(page.locator('#appFrame')).toHaveAttribute('data-loaded-app','projecten');}

test('customer desktop menus show four modules and bookmarked unfinished modules return to Projects',async({page,context,baseURL})=>{
  await page.setViewportSize({width:1680,height:1000});
  await customer(context,baseURL);
  await page.goto('/index.html?app=transport');await ready(page);
  expect(await page.locator('[data-top-app]:visible').evaluateAll(nodes=>nodes.map(node=>node.dataset.topApp))).toEqual(READY);
  await page.locator('#openApps').click();
  expect(await page.locator('#appsBackdrop [data-app-id]:visible').evaluateAll(nodes=>nodes.map(node=>node.dataset.appId))).toEqual(READY);
  await expect(page.locator('#appsUtility')).not.toBeVisible();
  await page.locator('#closeApps').click();
  await page.goto('/layers/laag9_transport.html');await ready(page);
  await expect(page).toHaveURL(/\/index\.html\?app=transport/);
  await page.evaluate(()=>Router.loadApp('resources'));
  await expect(page.locator('#appFrame')).toHaveAttribute('data-loaded-app','projecten');
});

test('customer mobile navigation contains only released modules and no More menu',async({page,context,baseURL})=>{
  await page.setViewportSize({width:390,height:844});
  await customer(context,baseURL);await page.goto('/index.html');await ready(page);
  expect(await page.locator('#mobileBottomNav [data-mobile-app]:visible').evaluateAll(nodes=>nodes.map(node=>node.dataset.mobileApp))).toEqual(READY);
  await expect(page.locator('[data-mobile-app="dashboard"]')).toHaveCount(0);
  await expect(page.locator('[data-mobile-app="more"]')).toHaveCount(0);
  await page.locator('[data-mobile-app="instellingen"]').click();
  await expect(page.locator('#appFrame')).toHaveAttribute('data-loaded-app','instellingen');
});

test('internal workspace keeps its development modules',async({page,context,baseURL})=>{
  const selected=await context.request.post('/api/companies',{headers:{Origin:new URL(baseURL).origin,'X-CWS-Local-User-Email':OWNER},data:{action:'select',companyId:'internal'}});
  expect(selected.ok()).toBe(true);
  await page.goto('/index.html?app=transport');
  await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');
  await expect(page.locator('#appFrame')).toHaveAttribute('data-loaded-app','transport');
  await page.locator('#openApps').click();
  await expect(page.locator('[data-app-id="afdelingsplanning"]')).toBeVisible();
  await expect(page.locator('[data-app-id="resources"]')).toBeVisible();
});
