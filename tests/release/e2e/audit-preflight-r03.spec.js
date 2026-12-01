import {test,expect} from '@playwright/test';
import {DEFAULT_STATE_JSON} from '../../../functions/api/_shared.js';

const malicious='<img src=x onerror="window.__auditExecuted=true">';
async function seed(request,baseURL){
  const headers={'X-CWS-Local-User-Email':'local-admin@cws.test',Origin:new URL(baseURL).origin};
  const current=await request.get('/api/state?payload=raw-state',{headers}),version=Number(current.headers()['x-cws-version']);
  const st=JSON.parse(DEFAULT_STATE_JSON),employee={id:'AUDIT-E1',name:'Medewerker audit',email:'local-admin@cws.test',type:'employee',dept:'QA',daily:8,ma:8,di:8,wo:8,do:8,vr:8,za:0,zo:0};
  st.ui.week={year:2026,week:49,weeks:1};
  st.settings.tables.departments=[{id:'QA',name:'Engineering',active:true}];st.departments={order:['QA'],byId:{QA:{id:'QA',name:'Engineering',active:true}}};
  st.resources={order:['AUDIT-E1','AUDIT-EQ'],byId:{'AUDIT-E1':employee,'AUDIT-EQ':{id:'AUDIT-EQ',type:'equipment',dept:'QA',daily:8,availableHours:40}}};st.settings.tables.employees=[employee];
  st.projects={order:['AUDIT-P'],byId:{'AUDIT-P':{id:'AUDIT-P',nr:'AUDIT-QA',name:'Controleproject',status:'Ingepland',start:'02-12-2026',needHours:8,deptHours:{QA:8}}},deptHours:[]};
  st.ganttV2={byProject:{'AUDIT-P':{rows:[{id:'AUDIT-T',name:'Controletaak',type:'task',department:'QA',resourceId:'AUDIT-E1',duration:1,hours:8,manualHours:8,hoursMode:'manual',progress:0,colorKey:'c1'}],sched:{'AUDIT-T':{start:'2026-12-02',end:'2026-12-02',workdays:1}},revisions:[]}}};
  st.gantt={hoursByDay:{},sourcesByDay:{}};st.planningAssignments=[];st.allocations={byWeek:{}};
  st.settings.calendar={workweek:{1:true,2:true,3:true,4:true,5:true,6:false,7:false},overrides:{'2026-12-01':true}};
  st.auditLog=[{ts:'2026-12-01T08:30:00Z',user:'lokale-planner@example.test',role:'Planner',action:'project_updated',meta:{projectId:'AUDIT-P',note:'Lokale wijziging '+malicious}}];
  const response=await request.put('/api/state',{headers:{...headers,'X-CWS-Destructive-Intent':'import','X-CWS-Destructive-Confirm':String(version)},data:{baseVersion:version,state:st}});
  expect(response.ok(),await response.text()).toBe(true);
}
async function open(page,app){
  await page.goto('/index.html?app='+app,{waitUntil:'domcontentloaded'});await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');await expect(page.locator('#appFrame')).toHaveAttribute('data-loaded-app',app);return page.frameLocator('#appFrame');
}
test.beforeEach(async({request,baseURL,page})=>{await seed(request,baseURL);await page.clock.setFixedTime(new Date('2026-12-01T10:00:00Z'));});

test('audit preserves full server metadata safely and makes each selected record readable',async({page})=>{
  const writes=[],errors=[],longValue='Volledige metadata '.repeat(350)+malicious;
  page.on('request',r=>{if(r.method()==='PUT'&&r.url().includes('/api/state'))writes.push(r.url());});page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/api/audit',route=>route.fulfill({json:{ok:true,items:[{created_at:'2026-12-01 09:00:00',actor_email:malicious,action:malicious,metadata:{message:longValue,nested:{original:true}}},{created_at:'2026-12-01 08:00:00',actor_email:'planner@example.test',role:'Planner',action:'project_updated',metadata:{projectId:'AUDIT-P',change:'Naam bijgewerkt'}},...Array.from({length:8},(_,i)=>({created_at:'2026-12-01 07:00:00',actor_email:'planner@example.test',action:'state_saved',metadata:{index:i}}))]}}));
  const f=await open(page,'audit');await expect(f.locator('#auditSource')).toContainText('Bron: serveraudit');await expect(f.locator('#rows tr')).toHaveCount(10);
  await expect(f.locator('#rows tr').first().locator('td').nth(2)).toHaveText('—');await expect(f.locator('#rows tr').first()).toContainText(malicious);
  await expect(f.locator('#auditMetadata')).toHaveText(JSON.stringify({message:longValue,nested:{original:true}},null,2));
  await expect(f.locator('#rows img,#auditDetail img')).toHaveCount(0);expect(await f.locator('body').evaluate(()=>window.__auditExecuted)).toBeUndefined();
  await f.locator('#rows tr').nth(1).getByRole('button').click();await expect(f.locator('#rows tr').nth(1)).toHaveClass('selected');await expect(f.locator('#auditDetailFields')).toContainText('Planner');await expect(f.locator('#auditMetadata')).toContainText('Naam bijgewerkt');await expect(f.locator('#auditMetadata')).toBeInViewport();
  const geometry=await f.locator('#auditDetail').evaluate(el=>({width:el.getBoundingClientRect().width,viewport:innerWidth,metadata:document.querySelector('#auditMetadata').getBoundingClientRect().width}));expect(geometry.width).toBeLessThanOrEqual(geometry.viewport);expect(geometry.metadata).toBeLessThan(geometry.width);
  expect(writes).toEqual([]);expect(errors).toEqual([]);
});

test('audit labels its local fallback and retains the actual local role and full metadata',async({page})=>{
  const writes=[];page.on('request',r=>{if(r.method()==='PUT'&&r.url().includes('/api/state'))writes.push(r.url());});
  await page.route('**/api/audit',route=>route.fulfill({status:503,json:{ok:false,error:'Niet beschikbaar'}}));
  const f=await open(page,'audit');await expect(f.locator('#auditSource')).toContainText('Bron: lokale auditlog');await expect(f.locator('#auditSource')).toContainText('serveraudit kon niet');
  await expect(f.locator('#rows')).toContainText('lokale-planner@example.test');await expect(f.locator('#auditDetailFields')).toContainText('Planner');expect(JSON.parse(await f.locator('#auditMetadata').textContent()).note).toBe('Lokale wijziging '+malicious);
  await f.locator('#refresh').click();await expect(f.locator('#refresh')).toBeEnabled();expect(JSON.parse(await f.locator('#auditMetadata').textContent()).note).toBe('Lokale wijziging '+malicious);await expect(f.locator('#auditDetail img')).toHaveCount(0);expect(writes).toEqual([]);
});

test('preflight executes the shared calendar capacity calculation and reports genuine calculation failures',async({page})=>{
  const writes=[],errors=[];page.on('request',r=>{if(r.method()==='PUT'&&r.url().includes('/api/state'))writes.push(r.url());});page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(()=>sessionStorage.setItem('cws.capacity.r02',JSON.stringify({mode:'week',anchor:'2026-11-30',weeks:1})));
  const f=await open(page,'preflight');await expect(f.locator('#run')).toBeEnabled();const result=f.locator('#results li').filter({hasText:'Capaciteit kan berekenen'});
  await expect(result).toHaveClass('ok');await expect(result).toContainText('2026-11-30 t/m 2026-12-06');await expect(result).toContainText('8 u gepland / 32 u beschikbaar');
  await expect(f.locator('#details')).toContainText('"plannedHours": 8');await expect(f.locator('#details')).toContainText('"availableHours": 32');
  await page.evaluate(message=>{window.__originalCapacityBuild=CWS_CapacityModel.build;CWS_CapacityModel.build=()=>{throw new Error(message);};},'Berekening geweigerd '+malicious);
  await f.locator('#run').click();await expect(f.locator('#run')).toBeEnabled();await expect(result).toHaveClass('fail');await expect(result).toContainText('Berekening geweigerd '+malicious);await expect(f.locator('#results img')).toHaveCount(0);await expect(f.locator('#summary')).toHaveClass('fail');
  await page.evaluate(()=>{CWS_CapacityModel.build=()=>({columns:[{}],plannedTotal:NaN,availableTotal:40});});await f.locator('#run').click();await expect(f.locator('#run')).toBeEnabled();await expect(result).toHaveClass('fail');await expect(result).toContainText('geen geldige capaciteitsuitkomst');
  expect(writes).toEqual([]);expect(errors).toEqual([]);
});
