import {test,expect} from '@playwright/test';
import {DEFAULT_STATE_JSON} from '../../../functions/api/_shared.js';
import {internalCompanyStorage} from '../helpers/internal-company.mjs';

test.use({storageState:internalCompanyStorage});

const headers={'X-CWS-Local-User-Email':'local-admin@cws.test',Origin:(process.env.CWS_TEST_BASE_URL || 'http://127.0.0.1:8788')};
async function snapshot(request){const r=await request.get('/api/state?payload=raw-state',{headers});return{version:Number(r.headers()['x-cws-version']),state:await r.json()};}
async function seed(request){
  const before=await snapshot(request),state=JSON.parse(DEFAULT_STATE_JSON);
  state.projects={order:['S1','S2'],byId:{S1:{id:'S1',nr:'R02-101',name:'Project één',client:'Klant A',status:'Ingepland',deptHours:{},needHours:0},S2:{id:'S2',nr:'R02-102',name:'Project twee',client:'Klant B',status:'Te plannen',deptHours:{},needHours:0}},deptHours:[]};
  state.settings.tables.departments=[{id:'QA',name:'QA',active:true}];state.departments={order:['QA'],byId:{QA:{id:'QA',name:'QA',active:true}}};
  state.settings.tables.employees=[];state.settings.tables.contacts=[{id:'CONTACT1',name:'Contact',client:'Projectbronwaarde',company:'Stamgegevenswaarde',email:'contact@example.test'}];
  state.templates={activeTaskSetId:'original',taskSets:[{id:'original',name:'Bestaand',phases:[]},{id:'r02-template',name:'Nieuwe template',phases:[{id:'F1',name:'Voorbereiding',tasks:[]}]}]};
  const r=await request.put('/api/state',{headers:{...headers,'X-CWS-Destructive-Intent':'import','X-CWS-Destructive-Confirm':String(before.version)},data:{baseVersion:before.version,state}});expect(r.ok()).toBe(true);
}
async function open(page,app='projecten'){await page.goto(`/index.html?app=${app}`,{waitUntil:'domcontentloaded'});await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');await expect(page.locator('#appFrame')).toHaveAttribute('data-loaded-app',app);return page.frameLocator('#appFrame');}
async function module(page,app){await page.evaluate(app=>Router.loadApp(app),app);await expect(page.locator('#appFrame')).toHaveAttribute('data-loaded-app',app);return page.frameLocator('#appFrame');}
async function save(page){expect(await page.evaluate(()=>CWS.persistNow('r02-test'))).toBe(true);await expect(page.locator('#storagePill')).toHaveText('Alles opgeslagen');}
test.beforeEach(async({request})=>seed(request));

test('R02 shell provides 18 apps including the unified Planbord, useful help and truthful ordinary-language storage',async({page,request})=>{
  await open(page);const before=await snapshot(request);
  await expect(page.locator('#storagePill')).toHaveText('Alles opgeslagen');await expect(page.locator('body')).not.toContainText(/\bD1\b/);
  await page.locator('#helpButton').click();await expect(page.locator('.cws-modal')).toContainText('Bediening en sneltoetsen');
  await page.keyboard.press('Escape');await expect(page.locator('.cws-modal')).toHaveCount(0);
  await page.locator('#notificationsButton').click();await expect(page.locator('.cws-modal')).toContainText('bevestigd');await page.keyboard.press('Escape');
  await page.locator('#openApps').click();await expect(page.locator('#appsGrid .app-card')).toHaveCount(18);await expect(page.locator('#appsGrid [data-app-id="capaciteit-dagplanning"]')).toBeVisible();await page.locator('#appsSearch').fill('transport');await expect(page.locator('#appsGrid .app-card')).toHaveCount(1);await page.keyboard.press('Escape');
  expect((await snapshot(request)).version).toBe(before.version);
});
test('R02 settings home saves actual company/calendar preferences without creating demonstration employees',async({page,request})=>{
  const frame=await open(page,'instellingen'),before=await snapshot(request);
  await expect(frame.locator('#settingsHome')).toBeVisible();await expect(frame.locator('#settingsTables')).toBeHidden();
  expect((await snapshot(request)).version).toBe(before.version);
  await frame.locator('#r02CompanyName').fill('CWS Testbedrijf');await frame.locator('#r02Workweek').selectOption('six');await frame.locator('#r02PlanningView').selectOption('month');await frame.locator('#r02Density').selectOption('comfortable');await frame.locator('#r02SettingsSave').click();await save(page);
  const after=await snapshot(request);expect(after.state.company.name).toBe('CWS Testbedrijf');expect(after.state.settings.calendar.workweek[6]).toBe(true);expect(after.state.settings.calendar.workweek[7]).toBe(false);expect(after.state.settings.preferences).toMatchObject({defaultPlanningView:'month',tableDensity:'comfortable'});expect(after.state.settings.tables.employees).toEqual([]);
  await page.reload();await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');await expect(page.frameLocator('#appFrame').locator('#r02CompanyName')).toHaveValue('CWS Testbedrijf');
});
test('R02 personal calendar opens empty without inventing employees; company calendar affects availability',async({page,request})=>{
  let frame=await open(page,'werknemerswerkweek');await expect(frame.locator('#calendarEmpty')).toBeVisible();expect((await snapshot(request)).state.settings.tables.employees).toEqual([]);
  frame=await module(page,'nietwerkbaredagen');const date=`${new Date().getFullYear()}-12-01`;await frame.locator(`[data-date="${date}"]`).click();await save(page);
  expect((await snapshot(request)).state.settings.calendar.overrides[date]).toBe(true);
  expect(await page.evaluate(date=>CWS_CapacityModel.globalNonWorking(CWS.getState(),date),date)).toBe(true);
});
test('R02 template application reviews project scope and preserves the other project',async({page,request})=>{
  const frame=await open(page,'instellingen');await frame.locator('[data-settings-view="tables"]').click();
  await frame.locator('#settingsCatalog [data-setting-id="fasen"]').click();
  await frame.locator('#tplList').getByText('Nieuwe template',{exact:true}).click();await frame.locator('#tplApply').click();
  const dialog=frame.locator('.cws-modal').last();await expect(dialog).toContainText('0 van 2 projecten geselecteerd');
  await dialog.locator('input[value="S1"]').check();await dialog.getByRole('button',{name:'Toepassen',exact:true}).click();await save(page);
  const st=(await snapshot(request)).state;expect(st.projects.byId.S1.templateId).toBe('r02-template');expect(st.projects.byId.S2.templateId).toBeUndefined();expect(st.templates.activeTaskSetId).toBe('original');
});
test('R02 pending same-size edit survives a failed save and reload then merges from its saved basis',async({page,request})=>{
  await open(page);await page.route('**/api/state?*',async route=>{if(route.request().method()==='PUT')return route.fulfill({status:503,contentType:'application/json',body:JSON.stringify({error:'Test connection interruption'})});return route.continue();});
  await page.evaluate(()=>CWS.mutate('project_updated',s=>{s.projects.byId.S1.name='Nog niet gedeelde naam';}));
  expect(await page.evaluate(()=>CWS.persistNow('r02-offline-test'))).toBe(false);
  expect((await snapshot(request)).state.projects.byId.S1.name).toBe('Project één');
  await page.unroute('**/api/state?*');await page.reload();await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');
  expect(await page.evaluate(()=>CWS.getState().projects.byId.S1.name)).toBe('Nog niet gedeelde naam');await expect(page.locator('#storagePill')).toHaveText('Verschil beoordelen');
  expect((await snapshot(request)).state.projects.byId.S1.name).toBe('Project één');
  await page.getByRole('button',{name:'Opnieuw vergelijken',exact:true}).click();await expect(page.locator('#storagePill')).toHaveText('Alles opgeslagen');expect((await snapshot(request)).state.projects.byId.S1.name).toBe('Nog niet gedeelde naam');
});
test('R02 shell and settings remain reachable at 390px and 200 percent-equivalent viewport',async({page})=>{
  await page.setViewportSize({width:390,height:844});await open(page,'instellingen');
  const frame=page.frameLocator('#appFrame');
  await expect(page.locator('html')).toHaveAttribute('data-mobile-mode','view');
  await expect(frame.locator('#mobileSettingsOverview')).toBeVisible();
  await expect(frame.locator('#r02SettingsSave')).toBeHidden();
  await page.locator('#mobileTop [data-mobile-action=navigation]').click();
  await expect(page.locator('#mobileSheet [data-mobile-action=apps]')).toBeVisible();
  await page.keyboard.press('Escape');
  await page.locator('#mobileTop [data-mobile-action=currentMode]').click();
  await page.locator('#mobileSheet [data-mobile-action=mode]').click();
  await expect(page.locator('html')).toHaveAttribute('data-mobile-mode','edit');
  await expect(frame.locator('#r02SettingsSave')).toBeVisible();
  expect(await page.locator('body').evaluate(el=>el.scrollWidth)).toBeLessThanOrEqual(391);
  await page.setViewportSize({width:640,height:360});await expect(frame.locator('[data-settings-view="tables"]')).toBeVisible();await frame.locator('[data-settings-view="tables"]').click();await expect(frame.locator('#settingsCatalog')).toBeVisible();await expect(frame.locator('#side')).toBeHidden();
});
test('P14 browser only asks to stay while company data awaits a save',async({page})=>{
 await open(page);
 const warns=()=>page.evaluate(()=>!window.dispatchEvent(new Event('beforeunload',{cancelable:true})));
 await expect.poll(warns).toBe(false);
 expect(await page.evaluate(()=>{CWS.mutate('project_updated',s=>{s.projects.byId.S1.name='Te bewaren';});return !window.dispatchEvent(new Event('beforeunload',{cancelable:true}));})).toBe(true);
 expect(await page.evaluate(()=>CWS.persistNow('r08-unload'))).toBe(true);
 await expect.poll(warns).toBe(false);
});
