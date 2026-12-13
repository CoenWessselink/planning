import {test,expect} from '@playwright/test';

import {DEFAULT_STATE_JSON} from '../../../functions/api/_shared.js';
import {internalCompanyStorage} from '../helpers/internal-company.mjs';

test.use({storageState:internalCompanyStorage});

function fixture(){const st=JSON.parse(DEFAULT_STATE_JSON);st.settings.tables.departments=[{id:'D',name:'Engineering',active:true}];st.departments={order:['D'],byId:{D:{id:'D',name:'Engineering',active:true}}};st.projects={order:['A','B'],byId:{A:{id:'A',nr:'Z-101',name:'Hal Atlas',client:'Klant Atlas',status:'Ingepland',needHours:0,deptHours:{D:0}},B:{id:'B',nr:'Z-202',name:'Hal Orion',client:'Klant Orion',status:'Gereed',needHours:0,deptHours:{D:0}}},deptHours:[]};st.ganttV2.byProject={A:{rows:[{id:'PH-A',type:'summary',name:'Engineering',department:'D',level:0},{id:'A-1',type:'task',name:'Voorbereiding Atlas',department:'D',level:1,parent:'PH-A',hours:0}],sched:{'A-1':{start:'2026-12-01',end:'2026-12-02',workdays:2,explicitRange:true}}},B:{rows:[{id:'PH-B',type:'summary',name:'Engineering',department:'D',level:0},{id:'B-1',type:'task',name:'Voorbereiding Orion',department:'D',level:1,parent:'PH-B',hours:0},{id:'B-2',type:'task',name:'Lasnaden controleren',department:'D',level:1,parent:'PH-B',hours:0}],sched:{'B-1':{start:'2026-12-03',end:'2026-12-04',workdays:2,explicitRange:true},'B-2':{start:'2026-12-07',end:'2026-12-08',workdays:2,explicitRange:true}}}};st.resources={order:['LEGACY'],byId:{LEGACY:{id:'LEGACY',name:'Jan Historisch',dept:'D',daily:8}}};st.settings.tables.employees=[{id:'MIRA',name:'Mira Meijer',email:'mira@example.test',dept:'D',ma:8,di:8,wo:8,do:8,vr:8,active:true}];st.settings.tables.equipment=[{id:'KRAAN',name:'Mobiele kraan',dept:'D',active:true}];st.settings.tables.tools=[{id:'LASER',name:'Precisielaser',dept:'D',active:true}];return st;}
async function seed(request,baseURL){const headers={'X-CWS-Local-User-Email':'local-admin@cws.test',Origin:new URL(baseURL).origin},before=await request.get('/api/state?payload=raw-state',{headers}),version=Number(before.headers()['x-cws-version']);const r=await request.put('/api/state',{headers:{...headers,'X-CWS-Destructive-Intent':'import','X-CWS-Destructive-Confirm':String(version)},data:{state:fixture(),baseVersion:version}});expect(r.ok(),await r.text()).toBe(true);}
async function open(page,app='projecten'){await page.goto(`/index.html?app=${app}`,{waitUntil:'domcontentloaded'});await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');await expect(page.locator('#appFrame')).toHaveAttribute('data-loaded-app',app);return page.frameLocator('#appFrame');}
async function search(page,query){await page.locator('[aria-label="Zoeken"]').click();await page.locator('#globalSearchInput').fill(query);}
async function capture(page,testInfo,name){await testInfo.attach(name,{body:await page.screenshot(),contentType:'image/png'});}
test.use({viewport:{width:1440,height:1000}});
test.beforeEach(async({request,baseURL})=>seed(request,baseURL));
const browserWrites=new WeakMap(),explicitZoom=new WeakSet();
test.beforeEach(async({page})=>{const writes=[];browserWrites.set(page,writes);page.on('request',req=>{
  const url = new URL(req.url());
  if(explicitZoom.has(page) && req.method()==='PUT' && url.pathname==='/api/preferences' && url.search==='?screen=gantt-appearance'){
    const {settings,version}=req.postDataJSON();
    const layout=settings?.boardLayout;
    if(Number.isSafeInteger(version)&&Object.keys(settings||{}).length===1&&layout?.zoom==='day'&&
       ['focus','standard','expert'].includes(layout.toolbarMode)&&
       Object.keys(layout).every(k=>['zoom','view','toolbarMode','showDeps','showCritical','showBaseline','panelWidth','columns','order','labels'].includes(k))){
      explicitZoom.delete(page);
      return;
    }
  }
  if(!['GET','HEAD','OPTIONS'].includes(req.method())&&new URL(req.url()).pathname.startsWith('/api/'))writes.push(req.method()+' '+new URL(req.url()).pathname);});});
test.afterEach(async({page})=>expect(browserWrites.get(page)).toEqual([]));

test('global project search opens completed project in the right tab and Project360 without saving',async({page},testInfo)=>{
  const writes=[];page.on('request',req=>{if(req.method()==='PUT'&&new URL(req.url()).pathname==='/api/state')writes.push(req.url());});await open(page);await search(page,'Hal Orion');await expect(page.locator('#globalSearchResults .global-search-result').first()).toContainText('Z-202 - Hal Orion');await expect(page.locator('#globalSearchResults')).toContainText('Lasnaden controleren');await capture(page,testInfo,'p79-globaal-zoeken-projectcontext');await page.locator('#globalSearchInput').press('Enter');
  const frame=page.frameLocator('#appFrame');await expect(frame.locator('#tabs .active')).toHaveText('Gereed');await expect(frame.locator('#rows tr[data-cws-row-key="B"]')).toBeVisible();await expect(frame.locator('#rows tr[data-cws-row-key="A"]')).toHaveCount(0);
  await search(page,'Hal Orion');await page.locator('#globalSearchResults .global-search-result').first().getByRole('button',{name:'Project 360',exact:true}).click();await expect(page.locator('#appFrame')).toHaveAttribute('data-loaded-app','projectoverzicht');await expect(frame.locator('.cws-modal')).toContainText('Z-202 - Hal Orion');expect(writes).toEqual([]);
});

test('Ctrl K from module content, arrow keys, empty results and Escape work without navigation or writes',async({page},testInfo)=>{
  const frame=await open(page);await frame.locator('#search').focus();await page.keyboard.press('Control+k');await expect(page.locator('#globalSearchBackdrop')).toHaveClass(/show/);await expect(page.locator('#globalSearchInput')).toBeFocused();await page.locator('#globalSearchInput').fill('Orion');await expect(page.locator('.global-search-result.active')).toHaveCount(1);const first=await page.locator('.global-search-result.active .global-search-label').textContent();await page.locator('#globalSearchInput').press('ArrowDown');expect(await page.locator('.global-search-result.active .global-search-label').textContent()).not.toBe(first);await page.locator('#globalSearchInput').press('ArrowUp');await expect(page.locator('.global-search-result.active .global-search-label')).toHaveText(first);
  await page.locator('#globalSearchInput').fill('niets-gevonden-987654');await expect(page.locator('.global-search-empty')).toContainText('Geen resultaten');await page.locator('#globalSearchInput').press('Enter');await expect(page.locator('#appFrame')).toHaveAttribute('data-loaded-app','projecten');await capture(page,testInfo,'p79-globaal-zoeken-geen-resultaat');await page.locator('#globalSearchInput').press('Escape');await expect(page.locator('#globalSearchBackdrop')).not.toHaveClass(/show/);await expect(frame.locator('#search')).toBeFocused();
});

test('task result opens the matching project and selects a task hidden by previous filters or collapsed phase',async({page},testInfo)=>{
  await page.addInitScript(()=>{if(window!==window.top)return;localStorage.setItem('cws.gantt.r02.preferences',JSON.stringify({collapsed:['PH-B'],zoom:'week'}));sessionStorage.setItem('cws.gantt.r02.context',JSON.stringify({projectId:'A',dept:'UNKNOWN',resource:'LEGACY'}));});
  await open(page,'gantt');await search(page,'Lasnaden controleren');await expect(page.locator('.global-search-result')).toHaveCount(1);await expect(page.locator('.global-search-meta')).toContainText('Z-202 - Hal Orion');await page.locator('#globalSearchInput').press('Enter');const frame=page.frameLocator('#appFrame');await expect(frame.locator('#projectSearch')).toHaveValue('Z-202 - Hal Orion');await expect(frame.locator('#tableRows tr[data-id="B-2"]')).toHaveClass(/selected/);await expect(frame.locator('#tableRows tr[data-id="B-2"] .r02-row-select')).toBeChecked();await expect(frame.locator('#r02RevisionState')).toHaveText('Live planning');
  await capture(page,testInfo,'p79-taak-deeplink');await frame.locator('#bulkClearBtn').click();
  // Search and opening the result must still produce no writes. Only the subsequent
  // deliberate zoom may persist a single, isolated display setting.
  expect(browserWrites.get(page)).toEqual([]);
  explicitZoom.add(page);
  const saved=page.waitForResponse(r=>r.request().method()==='PUT' && r.url().endsWith('/api/preferences?screen=gantt-appearance'));
  await frame.locator('[data-zoom="day"]').click();
  expect((await saved).ok()).toBe(true);
  expect(explicitZoom.has(page)).toBe(false);
  await expect(frame.locator('#tableRows tr[data-id="B-2"]')).not.toHaveClass(/selected/);
});

test('all resource sources are searchable and open the exact employee, equipment or tool detail',async({page},testInfo)=>{
  await open(page);for(const [query,id,title] of [['Mira Meijer','MIRA','Mira Meijer'],['Mobiele kraan','KRAAN','Mobiele kraan'],['Precisielaser','LASER','Precisielaser'],['Jan Historisch','LEGACY','Jan Historisch']]){
    await search(page,query);await expect(page.locator('.global-search-result')).toHaveCount(1);await page.locator('#globalSearchInput').press('Enter');await expect(page.locator('#appFrame')).toHaveAttribute('data-loaded-app','resources');const frame=page.frameLocator('#appFrame');await expect(frame.locator(`tr[data-resource-id="${id}"]`)).toBeVisible();await expect(frame.locator('.cws-modal .cws-modal-title')).toHaveText(title);if(id==='MIRA')await capture(page,testInfo,'p79-resource-deeplink');await frame.locator('.cws-modal').getByRole('button',{name:'Sluiten',exact:true}).last().click();
    await frame.locator('[data-resource-tab="equipment"]').click();await expect(frame.locator('.cws-modal')).toHaveCount(0);
  }
  await page.evaluate(()=>{const openedAt=new Date(Date.now()-121000).toISOString();CWS.setUi(ui=>{ui.globalSearchTarget={module:'resources',resourceId:'MIRA',openedAt,expiresAt:new Date(Date.now()+60000).toISOString()};});Router.loadApp('resources');});
  await expect(page.frameLocator('#appFrame').locator('tr[data-resource-id="MIRA"]')).toBeVisible();await expect(page.frameLocator('#appFrame').locator('.cws-modal')).toHaveCount(0);
});
