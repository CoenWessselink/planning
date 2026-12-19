import {openPlanboardMore} from '../helpers/planboard-more.mjs';
import {test, expect} from '@playwright/test';
import {DEFAULT_STATE_JSON} from '../../../functions/api/_shared.js';
import { internalCompanyStorage } from '../helpers/internal-company.mjs';

test.use({storageState:internalCompanyStorage});

const MODULES = new Map([
  ['/layers/laag3_projecten', '/layers/laag3_projecten.html'],
  ['/layers/laag4_gantt', '/layers/laag4_gantt.html'],
  ['/layers/laag14_afdelingsplanning', '/layers/laag14_afdelingsplanning.html'],
]);

async function seed(request, baseURL) {
  expect(['localhost','127.0.0.1','[::1]']).toContain(new URL(baseURL).hostname);
  const headers = {Origin: new URL(baseURL).origin, 'X-CWS-Local-User-Email': 'local-admin@cws.test'};
  const before = await request.get('/api/state?payload=raw-state', {headers});
  expect(before.ok()).toBe(true);
  const version = Number(before.headers()['x-cws-version']), state = JSON.parse(DEFAULT_STATE_JSON);
  state.settings.tables.departments = [{id:'ENG',name:'Engineering',active:true}];
  state.departments = {order:['ENG'],byId:{ENG:{id:'ENG',name:'Engineering',active:true}}};
  state.projects = {order:[],byId:{},deptHours:[]};
  for (let index = 0; index < 40; index++) {
    const id = 'CANON-' + index;
    state.projects.order.push(id);
    state.projects.byId[id] = {id,nr:'CANON-'+String(index).padStart(3,'0'),name:'Fictief project '+index,status:'Ingepland',start:'01-12-2026',needHours:0,deptHours:{ENG:0}};
  }
  state.ganttV2.byProject = {'CANON-0':{rows:[{id:'TASK',name:'Herkenbare taak',type:'task',level:0,department:'ENG',duration:1,hours:0,colorKey:'c1'}],sched:{TASK:{start:'2026-12-01',end:'2026-12-01',workdays:1,explicitRange:true}},revisions:[]}};
  state.ui.week = {year:2026,week:49};
  state.ui.departmentPlanningDate = '2026-12-01';
  const saved = await request.put('/api/state', {headers:{...headers,'X-CWS-Destructive-Intent':'import','X-CWS-Destructive-Confirm':String(version)},data:{state,baseVersion:version}});
  expect(saved.ok(), await saved.text()).toBe(true);
}

// Test-only Pages simulation: a real browser redirect, then the unmodified HTML
// from the local server. The URL changes; production endpoints and code do not.
async function canonicalPages(page, baseURL, status = 308) {
  await page.setExtraHTTPHeaders({'X-CWS-QA-Canonical-HTML':'true'});
  const origin = new URL(baseURL).origin, redirects = [], extraSources = new Map();
  let redirectChange = null;
  await page.route(url => url.origin === origin && url.pathname.startsWith('/layers/'), async route => {
    const url = new URL(route.request().url());
    if (url.pathname.endsWith('.html') && MODULES.has(url.pathname.slice(0,-5))) {
      const source = url.pathname;
      url.pathname = url.pathname.slice(0,-5);
      if (redirectChange) redirectChange(url);
      extraSources.set(url.pathname, source);
      redirects.push({status,from:source,to:url.pathname,view:url.searchParams.get('app')});
      return route.fulfill({status,headers:{Location:url.pathname+url.search,'Cache-Control':'no-store'},body:''});
    }
    const source = extraSources.get(url.pathname) || MODULES.get(url.pathname);
    if (!source) return route.continue();
    url.pathname = source;
    const response = await route.fetch({url:url.href});
    expect(response.status()).toBe(200);
    return route.fulfill({response});
  });
  return {redirects,change:fn=>{redirectChange=fn;}};
}
async function open(page, module) {
  await page.goto('/index.html?app='+module, {waitUntil:'domcontentloaded'});
  await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');
  await expect(page.locator('#appFrame')).toHaveAttribute('data-loaded-app',module);
  return page.frameLocator('#appFrame');
}
async function navigate(page, module) {
  await page.evaluate(value=>Router.loadApp(value),module);
  await expect(page.locator('#appFrame')).toHaveAttribute('data-loaded-app',module);
  return page.frameLocator('#appFrame');
}
async function frameUrl(page) { return page.locator('#appFrame').evaluate(frame=>frame.contentDocument.URL); }

test.use({viewport:{width:1440,height:1000}});
test.beforeEach(async({request,baseURL})=>seed(request,baseURL));

for (const status of [301,308]) test(`Pages ${status} clean module URLs mark Gantt ready and restore project scroll after switching modules`, async({page,baseURL})=>{
  const errors = [], writes = [];
  page.on('pageerror',error=>errors.push(String(error)));
  page.on('request',request=>{if(new URL(request.url()).pathname.startsWith('/api/')&&!['GET','HEAD','OPTIONS'].includes(request.method()))writes.push(request.method());});
  const simulation = await canonicalPages(page,baseURL,status);
  let frame = await open(page,'gantt');
  await expect(frame.locator('#tableRows tr[data-id="TASK"]')).toBeVisible();
  const loaded = new URL(await frameUrl(page));
  expect(loaded.pathname).toBe('/layers/laag4_gantt');
  expect(loaded.searchParams.get('app')).toBe('gantt');
  frame = await navigate(page,'projecten');
  await expect(frame.locator('#rows tr[data-cws-row-key]')).toHaveCount(40);
  const position = await frame.locator('.table-wrap').evaluate(element=>{element.scrollTop=420;return element.scrollTop;});
  expect(position).toBeGreaterThan(300);
  await navigate(page,'gantt');
  frame = await navigate(page,'projecten');
  await expect.poll(()=>frame.locator('.table-wrap').evaluate(element=>element.scrollTop)).toBe(position);
  expect(simulation.redirects.map(row=>row.view)).toEqual(['gantt','projecten','gantt','projecten']);
  expect(simulation.redirects.every(row=>row.status===status&&!row.to.endsWith('.html'))).toBe(true);
  expect(errors).toEqual([]);
  expect(writes).toEqual([]);
});

test('clean module URL matching rejects lookalike paths and wrong shared view queries while the latest route wins',async({page,request,baseURL})=>{
  const preferences='/api/preferences?screen=dayplanning';
  const current=await request.get(preferences);
  expect(current.ok(),await current.text()).toBe(true);
  const {version}=await current.json();
  const reset=await request.put(preferences,{headers:{Origin:baseURL},data:{version,settings:{}}});
  expect(reset.ok(),await reset.text()).toBe(true);
  const writes=[];
  page.on('request',request=>{
    const url=new URL(request.url());
    if(url.pathname.startsWith('/api/')&&!['GET','HEAD','OPTIONS'].includes(request.method())){
      writes.push(request.method()+' '+url.pathname+url.search);
    }
  });
  const simulation = await canonicalPages(page,baseURL);
  await open(page,'gantt');
  simulation.change(url=>{url.pathname += '-unexpected';});
  const wrongPath = page.waitForEvent('framenavigated',frame=>frame.parentFrame()===page.mainFrame()&&new URL(frame.url()).pathname==='/layers/laag4_gantt-unexpected');
  await page.evaluate(()=>Router.loadApp('gantt'));
  const pathFrame = await wrongPath;
  await pathFrame.waitForLoadState('load');
  await expect(page.locator('#appFrame')).not.toHaveAttribute('data-loaded-app',/.+/);

  simulation.change(url=>{url.searchParams.set('app','afdelingsplanning-dag');});
  const wrongView = page.waitForEvent('framenavigated',frame=>frame.parentFrame()===page.mainFrame()&&new URL(frame.url()).searchParams.get('app')==='afdelingsplanning-dag');
  await page.evaluate(()=>Router.loadApp('afdelingsplanning-week'));
  const viewFrame = await wrongView;
  await viewFrame.waitForLoadState('load');
  await expect(page.locator('#appFrame')).not.toHaveAttribute('data-loaded-app',/.+/);

  simulation.change(null);
  let frame = await navigate(page,'afdelingsplanning-week');
  await expect(frame.locator('[data-testid="dayplanning-board"][data-scale="week"]')).toBeVisible();
  await expect(frame.locator('.dp-axis-lower [data-slot-date]')).toHaveCount(16);
  await expect(frame.locator('.dp-axis-lower [data-slot-date]').first()).toHaveAttribute('data-slot-date','2026-11-30');
  await expect(frame.locator('.dp-axis-lower [data-slot-date]').last()).toHaveAttribute('data-slot-date','2027-03-15');
  frame = await navigate(page,'afdelingsplanning-dag');
  await expect(frame.locator('[data-testid="dayplanning-board"][data-scale="detail"]')).toBeVisible();
  await expect(frame.locator('[data-dp="date"]')).toHaveValue('2026-12-01');
  expect(writes).toEqual([]);
  const savedPreference=page.waitForResponse(response=>{
    const url=new URL(response.url());
    return response.request().method()==='PUT'&&url.pathname==='/api/preferences'&&url.searchParams.get('screen')==='dayplanning';
  });
  await openPlanboardMore(frame);
  await frame.locator('button[data-scale="day"]').click();
  expect((await savedPreference).ok()).toBe(true);
  await expect(frame.locator('[data-testid="dayplanning-board"][data-scale="day"]')).toBeVisible();
  await expect(frame.locator('.dp-axis-lower [data-slot-date]')).toHaveCount(28);
  await expect(frame.locator('.dp-axis-lower [data-slot-date]').first()).toHaveAttribute('data-slot-date','2026-11-30');
  await expect(frame.locator('.dp-axis-lower [data-slot-date]').last()).toHaveAttribute('data-slot-date','2026-12-27');
  await page.evaluate(()=>{Router.loadApp('afdelingsplanning-week');Router.loadApp('afdelingsplanning-maand');});
  await expect(page.locator('#appFrame')).toHaveAttribute('data-loaded-app','afdelingsplanning-maand');
  const finalUrl = new URL(await frameUrl(page));
  expect(finalUrl.pathname).toBe('/layers/laag14_afdelingsplanning');
  expect(finalUrl.searchParams.get('app')).toBe('afdelingsplanning-maand');
  const month=page.frameLocator('#appFrame');
  await expect(month.locator('[data-testid="dayplanning-board"][data-scale="month"]')).toBeVisible();
  await expect(month.locator('[data-dp="date"]')).toHaveValue('2026-12-01');
  await expect(month.locator('.dp-axis-lower [data-slot-date]')).toHaveCount(12);
  await expect(month.locator('.dp-axis-lower [data-slot-date]').first()).toHaveAttribute('data-slot-date','2026-12-01');
  await expect(month.locator('.dp-axis-lower [data-slot-date]').last()).toHaveAttribute('data-slot-date','2027-11-01');
  expect(writes).toEqual(['PUT /api/preferences?screen=dayplanning']);
});
