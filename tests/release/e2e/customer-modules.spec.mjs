import {enableMobileEditing} from '../helpers/mobile-view.mjs';
import {openPlanboardMore} from '../helpers/planboard-more.mjs';
import {test,expect} from '@playwright/test';
import {dayPlanningB0} from '../helpers/dayplanning-fixture.mjs';

const OWNER='local-admin@cws.test';
const MOBILE_PRIMARY=['projecten','gantt','capaciteit','instellingen','capaciteit-dagplanning'];
const DESKTOP_PRIMARY=[...MOBILE_PRIMARY];
const APP_CHOICES=['projecten','gantt','capaciteit','capaciteit-dagplanning','instellingen'];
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
async function capture(page,info,name){const path=info.outputPath(name+'.png');await page.screenshot({path});await info.attach(name,{path,contentType:'image/png'});}

test('customer desktop exposes Planbord in its approved main position and Apps search',async({page,context,baseURL},info)=>{
  await page.setViewportSize({width:1680,height:1000});
  await customer(context,baseURL);
  await page.goto('/index.html?app=transport');await ready(page);
  expect(await page.locator('[data-top-app]:visible').evaluateAll(nodes=>nodes.map(node=>node.dataset.topApp))).toEqual(DESKTOP_PRIMARY);
  await page.locator('#openApps').click();
  expect(await page.locator('#appsBackdrop [data-app-id]:visible').evaluateAll(nodes=>nodes.map(node=>node.dataset.appId))).toEqual(APP_CHOICES);
  await expect(page.locator('#appsUtility')).not.toBeVisible();
  await capture(page,info,'customer-daily-planning-menu');
  await page.locator('#appsSearch').fill('Planbord');
  const shortcut=page.locator('#appsBackdrop [data-app-id="capaciteit-dagplanning"]');
  await expect(shortcut).toBeVisible();
  await shortcut.click();
  await expect(page.locator('#appFrame')).toHaveAttribute('data-loaded-app','capaciteit-dagplanning');
  await expect(page.frameLocator('#appFrame').getByTestId('dayplanning-board')).toHaveAttribute('data-ready','true');
  await expect(page.locator('[data-top-app="capaciteit-dagplanning"]')).toHaveAttribute('aria-current','page');
  await expect(page.locator('#moduleTitle')).toHaveText('Planbord');
  expect(await page.locator('[data-top-app]:visible').evaluateAll(nodes=>nodes.map(node=>node.dataset.topApp))).toEqual(DESKTOP_PRIMARY);
  await page.locator('#openApps').click();
  await page.locator('#appsSearch').fill('');
  expect(await page.locator('#appsBackdrop [data-app-id][aria-current="page"]').evaluateAll(nodes=>nodes.map(node=>node.dataset.appId))).toEqual(['capaciteit-dagplanning']);
  await page.locator('#closeApps').click();
  await page.goto('/layers/laag9_transport.html');await ready(page);
  await expect(page).toHaveURL(/\/index\.html\?app=transport/);
  await page.evaluate(()=>Router.loadApp('resources'));
  await expect(page.locator('#appFrame')).toHaveAttribute('data-loaded-app','projecten');
});

test('customer mobile navigation highlights Planbord via Capacity and via its own permitted entry',async({page,context,baseURL},info)=>{
  await page.setViewportSize({width:390,height:844});
  await customer(context,baseURL);await page.goto('/index.html');await ready(page);
  const nav=async()=>{
    await page.locator('[data-mobile-action=navigation]').click();
    const sheet=page.locator('#mobileSheet');
    await expect(sheet).toBeVisible();
    expect(await sheet.locator('[data-destination]:visible').evaluateAll(nodes=>nodes.map(node=>node.dataset.destination))).toEqual(MOBILE_PRIMARY);
    await expect(sheet.locator('[data-destination="dashboard"],[data-destination="more"]')).toHaveCount(0);
    return sheet;
  };
  await (await nav()).locator('[data-destination=capaciteit]').click();
  await expect(page.locator('#appFrame')).toHaveAttribute('data-loaded-app','capaciteit');
  const frame=page.frameLocator('#appFrame');
  await enableMobileEditing(page);
  await expect(frame.getByTestId('open-dayplanning')).toBeVisible();
  await frame.getByTestId('open-dayplanning').click();
  await expect(page.locator('#appFrame')).toHaveAttribute('data-loaded-app','capaciteit-dagplanning');
  await expect(frame.getByTestId('dayplanning-board')).toHaveAttribute('data-ready','true');
  await capture(page,info,'customer-daily-planning-mobile');
  const menu=await nav();
  await expect(menu.locator('[data-destination=capaciteit]')).not.toHaveAttribute('aria-current','page');
  await expect(menu.locator('[data-destination=capaciteit-dagplanning]')).toHaveAttribute('aria-current','page');
  await menu.locator('[data-destination=capaciteit]').click();
  await expect(page.locator('#appFrame')).toHaveAttribute('data-loaded-app','capaciteit');
  await (await nav()).locator('[data-destination=capaciteit-dagplanning]').click();
  await expect(page.locator('#appFrame')).toHaveAttribute('data-loaded-app','capaciteit-dagplanning');
  await expect((await nav()).locator('[aria-current=page]')).toHaveCount(1);
  await menu.locator('[data-destination=instellingen]').click();
  await expect(page.locator('#appFrame')).toHaveAttribute('data-loaded-app','instellingen');
});

test('an ordinary company planner can discover daily planning and retains existing editing rights',async({browser,context,baseURL},info)=>{
  const company=await customer(context,baseURL),email='daily-planner-'+crypto.randomUUID()+'@example.test';
  const adminHeaders={Origin:new URL(baseURL).origin,'X-CWS-Local-User-Email':OWNER,'X-CWS-Company':company.id};
  const before=await context.request.get('/api/state?payload=raw-state',{headers:adminHeaders});expect(before.ok(),await before.text()).toBe(true);
  const seeded=await context.request.put('/api/state',{headers:adminHeaders,data:{baseVersion:Number(before.headers()['x-cws-version']),state:dayPlanningB0()}});expect(seeded.ok(),await seeded.text()).toBe(true);
  const member=await context.request.put('/api/users',{headers:adminHeaders,data:{email,displayName:'Bedrijfsplanner dagplanning',role:'planner',active:true}});expect(member.ok(),await member.text()).toBe(true);
  const planner=await browser.newContext({baseURL,viewport:{width:1600,height:1000},extraHTTPHeaders:{'X-CWS-Local-User-Email':email}});
  try{
    const selected=await planner.request.post('/api/companies',{headers:{Origin:new URL(baseURL).origin},data:{action:'select',companyId:company.id}});expect(selected.ok(),await selected.text()).toBe(true);
    const page=await planner.newPage();await page.goto('/index.html?app=projecten&lang=nl');await ready(page);
    expect(await page.evaluate(()=>({role:CWS.getCurrentUser().role,accessScope:CWS.getCurrentUser().accessScope,isPlatformAdmin:CWSCompany.get().isPlatformAdmin}))).toEqual({role:'planner',accessScope:'company',isPlatformAdmin:false});
    await page.locator('#openApps').click();await expect(page.locator('#appsBackdrop [data-app-id="capaciteit-dagplanning"]')).toBeVisible();
    await capture(page,info,'company-planner-daily-planning-menu');
    await page.locator('#appsBackdrop [data-app-id="capaciteit-dagplanning"]').click();
    await expect(page.locator('#appFrame')).toHaveAttribute('data-loaded-app','capaciteit-dagplanning');
    const frame=page.frameLocator('#appFrame');await expect(frame.getByTestId('dayplanning-board')).toHaveAttribute('data-ready','true');
    const more=await openPlanboardMore(frame);
    await expect(frame.getByRole('link',{name:'CWS Materiaal ↗',exact:true})).toBeVisible();
    await more.click();
    await expect(more).toHaveAttribute('aria-expanded','false');
    await expect(frame.locator('[data-action="add-assignment"]')).toBeEnabled();
    await capture(page,info,'company-planner-daily-planning-board');
    await frame.locator('.dp-block[data-assignment-id="N03"]').dblclick({position:{x:35,y:18}});
    const dialog=frame.getByTestId('dp-assignment-dialog');await expect(dialog).toBeVisible();
    await dialog.locator('[name="notes"]').fill('Gepland door een gewone bedrijfsplanner.');
    await expect(dialog.getByTestId('dp-save')).toBeEnabled();await dialog.getByTestId('dp-save').click();await expect(dialog).not.toBeVisible();
    await expect.poll(async()=>{const result=await context.request.get('/api/state?payload=raw-state',{headers:adminHeaders});expect(result.ok()).toBe(true);return(await result.json()).planningAssignments.find(item=>item.id==='N03').notes;}).toBe('Gepland door een gewone bedrijfsplanner.');
  }finally{await planner.close();}
});

test('internal workspace keeps its development modules',async({page,context,baseURL})=>{
  const selected=await context.request.post('/api/companies',{headers:{Origin:new URL(baseURL).origin,'X-CWS-Local-User-Email':OWNER},data:{action:'select',companyId:'internal'}});
  expect(selected.ok()).toBe(true);
  await page.goto('/index.html?app=transport');
  await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');
  await expect(page.locator('#appFrame')).toHaveAttribute('data-loaded-app','transport');
  await page.locator('#openApps').click();
  await expect(page.locator('[data-app-id="afdelingsplanning"]')).toHaveCount(0);
  await expect(page.locator('[data-app-id="resources"]')).toBeVisible();
  const board=page.locator('#appsBackdrop [data-app-id="capaciteit-dagplanning"]');await expect(board).toHaveAccessibleName('Planbord openen');await board.click();
  await expect(page.locator('#appFrame')).toHaveAttribute('data-loaded-app','capaciteit-dagplanning');await expect(page.frameLocator('#appFrame').getByTestId('dayplanning-board')).toHaveAttribute('data-ready','true');
  // The retired menu entry stays absent while authorized internal bookmarks
  // retain the same board and their explicit dated route.
  await page.evaluate(()=>Router.loadApp('afdelingsplanning-week'));await expect(page.locator('#appFrame')).toHaveAttribute('data-loaded-app','afdelingsplanning-week');await expect(page.frameLocator('#appFrame').getByTestId('dayplanning-board')).toHaveAttribute('data-scale','week');
  await page.setViewportSize({width:390,height:844});await expect(page.locator('[data-mobile-app="more"]')).toHaveAttribute('aria-current','page');
});
