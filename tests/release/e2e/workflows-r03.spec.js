import {enableMobileEditing} from '../helpers/mobile-view.mjs';
import {openPlanboardMore} from '../helpers/planboard-more.mjs';
import {test,expect} from '@playwright/test';
import {DEFAULT_STATE_JSON} from '../../../functions/api/_shared.js';
import fs from 'node:fs/promises';

import { internalCompanyStorage } from '../helpers/internal-company.mjs';
test.use({storageState:internalCompanyStorage});

const auth=baseURL=>({'X-CWS-Local-User-Email':'local-admin@cws.test',Origin:new URL(baseURL).origin});
async function seed(request,baseURL){
  const headers=auth(baseURL),old=await request.get('/api/state?payload=raw-state',{headers}),version=Number(old.headers()['x-cws-version']);
  const st=JSON.parse(DEFAULT_STATE_JSON);st.ui.week={year:2026,week:49};st.ui.departmentPlanningDate='2026-12-01';
  const depts=[{id:'EN',name:'Engineering',color:'#f59e0b',active:true},{id:'PR',name:'Productie',color:'#16a34a',active:true}];
  st.settings.tables.departments=depts;st.departments={order:depts.map(d=>d.id),byId:Object.fromEntries(depts.map(d=>[d.id,d]))};
  const people=[{id:'E1',name:'Ada Planner',email:'local-admin@cws.test',dept:'EN',daily:8,ma:8,di:8,wo:8,do:8,vr:8,za:0,zo:0},{id:'E2',name:'Bas Maker',dept:'PR',daily:8,ma:8,di:8,wo:8,do:8,vr:8,za:0,zo:0}];
  st.resources={order:people.map(e=>e.id),byId:Object.fromEntries(people.map(e=>[e.id,e]))};st.settings.tables.employees=people;
  st.projects={order:['P1','P2','DONE'],byId:{P1:{id:'P1',nr:'R03-A',name:'Hal Alpha',client:'Klant Alpha',status:'Ingepland',start:'01-12-2026',needHours:16,deptHours:{EN:16}},P2:{id:'P2',nr:'R03-B',name:'Hal Beta',client:'Klant Beta',status:'In te plannen',start:'01-12-2026',needHours:8,deptHours:{PR:8}},DONE:{id:'DONE',nr:'R03-C',name:'Afgerond gamma',client:'Klant Gamma',status:'Gereed',deptHours:{EN:8}}},deptHours:[]};
  st.ganttV2={byProject:{P1:{rows:[{id:'F',type:'summary',name:'Engineering',department:'EN'},{id:'MISSING',type:'task',name:'Zonder resource',department:'EN',resource:'',duration:1,hours:8,manualHours:8,hoursMode:'manual',progress:0,colorKey:'c1'},{id:'UNPLANNED',type:'task',name:'Zonder datum',department:'PR',resource:'E2',duration:1,hours:8,manualHours:8,hoursMode:'manual',progress:0,colorKey:'c2'}],sched:{MISSING:{start:'2026-12-01',end:'2026-12-01',workdays:1}},revisions:[]},DONE:{rows:[{id:'OLD',type:'task',name:'Voltooid ontbreekt',department:'EN',progress:0}],sched:{}}},ui:{projectId:'P1'}};
  st.planningAssignments=Array.from({length:8},(_,i)=>({id:'A'+i,projectId:'P1',title:'Handtaak '+(i+1),date:i===7?'2026-12-02':'2026-12-01',startTime:'08:30',endTime:'16:30',hours:8,departmentId:i===7?'PR':'EN',employeeIds:[i===7?'E2':'E1'],source:'manual',hoursSource:'manual-assignment',status:'gepland'}));
  st.projectPlanning={byWeek:{'2026-W48':[{id:'PREV',projectId:'P2',owner:'Vorige eigenaar',priority:'Hoog',note:'Overnemen met notitie'}]}};
  st.settings.calendar={workweek:{1:true,2:true,3:true,4:true,5:true,6:false,7:false},overrides:{'2026-12-25':true}};
  st.settings.preferences={weekStart:1};
  const saved=await request.put('/api/state',{headers:{...headers,'X-CWS-Destructive-Intent':'import','X-CWS-Destructive-Confirm':String(version)},data:{state:st,baseVersion:version}});expect(saved.ok(),await saved.text()).toBe(true);
}
async function open(page,app){
  await page.goto('/index.html?app='+app,{waitUntil:'domcontentloaded'});await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');await expect(page.locator('#appFrame')).toHaveAttribute('data-loaded-app',app);
  // App-ready precedes the deferred integrity check; snapshot only after its
  // diagnostic metadata is complete so later navigation remains strictly read-only.
  await expect.poll(()=>page.evaluate(()=>CWS.storageStatus.liveReadiness?.lightweight===true)).toBe(true);
  return page.frameLocator('#appFrame');
}
async function module(page,app){await page.evaluate(app=>Router.loadApp(app),app);await expect(page.locator('#appFrame')).toHaveAttribute('data-loaded-app',app);return page.frameLocator('#appFrame');}
async function save(page){expect(await page.evaluate(()=>CWS.persistNow('workflow-r03-test'))).toBe(true);await expect(page.locator('#storagePill')).toHaveText('Alles opgeslagen');}
async function downloaded(page,button){const wait=page.waitForEvent('download');await button.click();return fs.readFile(await(await wait).path(),'utf8');}
async function printContent(frame,button,settings={}){
  const business=()=>frame.locator('body').evaluate(()=>JSON.stringify((({ui,...rest})=>rest)((window.CWS||window.parent.CWS).getState()))),before=await business();
  await button.click();await expect(frame.locator('#cwsPrintDialog')).toBeVisible();await expect(frame.locator('#cwsPrintOutput')).toHaveCount(0);
  for(const [key,value] of Object.entries(settings))await frame.locator('#cwsPrint-'+key).selectOption(value);
  await expect(frame.locator('#cwsPrintConfirm')).toBeEnabled();await expect(frame.frameLocator('#cwsPrintPreview').locator('h1').first()).toBeAttached();
  await expect.poll(()=>frame.locator('#cwsPrintPreview').evaluate(el=>el.contentDocument?.documentElement.outerHTML===new DOMParser().parseFromString(el.srcdoc,'text/html').documentElement.outerHTML)).toBe(true);
  const preview=await frame.locator('#cwsPrintPreview').evaluate(el=>el.contentDocument.documentElement.outerHTML);
  await frame.locator('#cwsPrintConfirm').click();await expect(frame.locator('#cwsPrintStatus')).toHaveText('Afdrukvenster geopend');
  const node=frame.locator('#cwsPrintOutput');await expect(node).toBeAttached();
  const output=await node.evaluate(el=>({html:el.contentDocument.documentElement.outerHTML,text:el.contentDocument.body.innerText,buttons:el.contentDocument.querySelectorAll('button,select,input').length,calendar:el.contentDocument.querySelectorAll('.cp-day').length,
    // A compact weekly axis includes adjacent days even for a single-day print.
    // Read only date headings above actual task bars or untimed day markers.
    plannedDates:[...el.contentDocument.querySelectorAll('.cp-time-print tbody .cp-axis')].map(cell=>cell.closest('table').tHead.rows[0].cells[cell.cellIndex].lastChild.textContent)
  }));
  expect(output.html).toBe(preview);await frame.getByRole('button',{name:'Afdrukvoorbeeld sluiten',exact:true}).click();await expect(frame.locator('#cwsPrintDialog')).toHaveCount(0);expect(await business()).toBe(before);
  return output;
}
test.beforeEach(async({request,baseURL,page})=>{await seed(request,baseURL);await page.clock.setFixedTime(new Date('2026-12-01T10:00:00Z'));});

test('opening every workflow and report selection is read only and reports real capacity shortages',async({page})=>{
  const errors=[],writes=[];page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(r.method()==='PUT'&&r.url().includes('/api/state'))writes.push(r.url());});
  let f=await open(page,'dashboard');await expect(f.locator('.dashboard-kpi').filter({hasText:'Capaciteitsknelpunten'}).locator('b')).toHaveText('1');
  const start=await page.evaluate(()=>JSON.stringify((({ui,...business})=>business)(CWS.getState())));
  for(const app of ['afdelingsplanning-maand','afdelingsplanning-week','afdelingsplanning-dag','werkvoorraad','resources','conflicten','mijnwerk','rollenrechten','projectoverzicht','projectplanning','planbord','transport','rapporten','importexport','audit','preflight']){f=await module(page,app);await expect(f.locator('body')).not.toBeEmpty();}
  f=await module(page,'rapporten');await f.locator('#templates').getByText('Projecten per status',{exact:true}).click();await expect(f.locator('#previewRows')).toContainText('Ingepland');
  expect(await page.evaluate(()=>JSON.stringify((({ui,...business})=>business)(CWS.getState())))).toBe(start);expect(writes).toEqual([]);expect(errors).toEqual([]);
});

test('work queue includes missing resources, excludes completed projects and exports the visible selection',async({page})=>{
  const f=await open(page,'werkvoorraad');await expect(f.locator('[data-queue-table]')).toContainText('Zonder resource');await expect(f.locator('[data-queue-table]')).not.toContainText('Voltooid ontbreekt');
  await f.locator('[data-queue-filter="resource"]').click();await expect(f.locator('[data-queue-table]')).toContainText('Zonder resource');await expect(f.locator('[data-queue-table]')).not.toContainText('Zonder datum');
  const csv=await downloaded(page,f.locator('[data-queue-export]'));expect(csv).toContain('Zonder resource');expect(csv).not.toContain('Zonder datum');expect(csv).not.toContain('Afgerond gamma');
  await f.locator('[data-queue-filter="all"]').click();await f.locator('[data-queue-search]').fill('Zonder datum');await expect(f.locator('[data-queue-table] tbody tr[data-cws-row-key]')).toHaveCount(1);
  await f.locator('[data-queue-table] tbody input[type="checkbox"]').check();const selected=await downloaded(page,f.getByRole('button',{name:'Selectie exporteren',exact:true}));expect(selected).toContain('Zonder datum');expect(selected).not.toContain('Zonder resource');
});

test('month, day and own-week prints keep their real scope and non-working calendar dates',async({page})=>{
  let f=await open(page,'afdelingsplanning-maand');await expect(f.getByTestId('dayplanning-board')).toHaveAttribute('data-scale','month');await expect(f.locator('.dp-axis-cell[data-slot-date]')).toHaveCount(12);
  const month=await printContent(f,f.locator('[data-action="print"]'),{paper:'A4',orientation:'portrait'});expect(month.text).toContain('Handtaak 1');expect(month.text).toContain('Handtaak 8');expect(month.html).toContain('datetime="2026-12-01"');expect(month.html).toContain('datetime="2026-12-02"');expect(month.text).toContain('01-12-2026 t/m 30-11-2027');expect(new Set(month.plannedDates)).toEqual(new Set(['01-12','02-12']));expect(month.buttons).toBe(0);expect(month.html).toMatch(/size:\s*A4 portrait/);
  f=await module(page,'afdelingsplanning-dag');await expect(f.getByTestId('dayplanning-board')).toHaveAttribute('data-scale','detail');await f.locator('[data-action="filters"]').click();await f.locator('[data-dp="resourceId"]').selectOption('E1');
  const day=await printContent(f,f.locator('[data-action="print"]'));expect(day.text).toContain('Ada Planner');expect(day.text).toContain('Handtaak 1');expect(day.text).not.toContain('Handtaak 8');expect(day.html).toContain('datetime="2026-12-01"');expect(day.html).not.toContain('datetime="2026-12-02"');expect(day.text).toContain('01-12-2026 t/m 01-12-2026');expect(new Set(day.plannedDates)).toEqual(new Set(['01-12']));expect(day.buttons).toBe(0);
  await openPlanboardMore(f);
  await f.locator('[data-scale="day"]').click();await expect(f.locator('.dp-axis-cell[data-slot-date]')).toHaveCount(28);await expect(f.locator('.dp-nonworking[data-date="2026-12-25"]').first()).toBeVisible();
  f=await module(page,'mijnwerk');const own=await printContent(f,f.locator('[data-print-own="week"]'));expect(own.text).toContain('Handtaak 1');expect(own.text).not.toContain('Handtaak 8');expect(own.buttons).toBe(0);
});

test('project planning copies the correct week, preserves all edited fields on reload and prints values',async({page})=>{
  let f=await open(page,'projectplanning');await f.locator('#copy').click();await expect(f.locator('#body')).toContainText('Overnemen met notitie');await expect(f.locator('[data-key="projectId"]')).toHaveValue('P2');
  await f.locator('[data-key="owner"]').fill('Nieuwe eigenaar');await f.locator('[data-key="owner"]').press('Tab');await save(page);
  await page.reload();await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');f=page.frameLocator('#appFrame');await expect(f.locator('[data-key="owner"]')).toHaveText('Nieuwe eigenaar');
  const csv=await downloaded(page,f.locator('#export'));expect(csv).toContain('Hal Beta');expect(csv).toContain('Nieuwe eigenaar');expect(csv).toContain('Overnemen met notitie');
  const print=await printContent(f,f.locator('#print'));expect(print.text).toContain('R03-B · Hal Beta');expect(print.text).toContain('Nieuwe eigenaar');expect(print.buttons).toBe(0);expect(print.text).not.toContain('Verwijder');
});

test('planboard resource headers and variable-height rows stay aligned with the task grid',async({page})=>{
  const f=await open(page,'planbord');await expect(f.locator('#deptFilter option')).toHaveText(['Alle afdelingen','Engineering','Productie']);
  await expect.poll(()=>f.locator('#resources').evaluate(left=>[...left.children].every(row=>{const right=document.querySelector(`#grid [data-row-id="${row.dataset.rowId}"]`);if(!right)return false;const a=row.getBoundingClientRect(),b=right.getBoundingClientRect();return Math.abs(a.top-b.top)<1.1&&Math.abs(a.bottom-b.bottom)<1.1;}))).toBe(true);
  const token=await f.locator('#wkPill').evaluate(el=>({text:el.textContent,color:getComputedStyle(el).color}));expect(token.text).toContain('49');expect(token.color).not.toBe('rgb(255, 255, 255)');
  await f.locator('#deptFilter').selectOption('PR');await expect(f.locator('#resources')).toContainText('Bas Maker');await expect(f.locator('#resources')).not.toContainText('Ada Planner');
});

test('task completion cannot complete a project automatically and project-overview print retains named values',async({page})=>{
  const f=await open(page,'projectoverzicht');await f.locator('#body tr[data-id="P1"] [data-progress]').click();for(const checkbox of await f.locator('[data-field="done"]').all())await checkbox.check();await f.getByRole('button',{name:'Opslaan',exact:true}).click();await save(page);expect(await page.evaluate(()=>CWS.getState().projects.byId.P1.status)).toBe('Ingepland');
  await f.locator('#search').fill('Hal Alpha');const csv=await downloaded(page,f.locator('#export'));expect(csv).toContain('Hal Alpha');expect(csv).not.toContain('Hal Beta');
  const print=await printContent(f,f.locator('#print'));expect(print.text).toContain('R03-A');expect(print.text).toContain('Hal Alpha');expect(print.text).toContain('100%');expect(print.html).toMatch(/size:\s*1189mm 841mm/);expect(print.text).not.toContain('Hal Beta');expect(print.buttons).toBe(0);
});

test('resource table uses real weekly availability, department colors, filtering and export',async({page})=>{
  const f=await open(page,'resources');await expect(f.locator('[data-resource-tab]')).toHaveText(['Alle','Medewerkers','Materieel','Gereedschap']);
  await expect(f.locator('[data-resource-id="E1"]')).toContainText('40 u / week');await expect(f.locator('[data-resource-id="E1"]')).toContainText('Engineering');
  expect(await f.locator('[data-resource-id="E1"] .cp-department-dot').evaluate(el=>getComputedStyle(el).backgroundColor)).toBe('rgb(245, 158, 11)');
  await f.locator('[data-list-department]').selectOption('EN');await expect(f.locator('[data-list-table] tbody tr[data-resource-id]')).toHaveCount(1);
  const csv=await downloaded(page,f.locator('[data-list-export]'));expect(csv).toContain('Ada Planner');expect(csv).not.toContain('Bas Maker');expect(csv).toContain('40 u / week');
  await f.locator('[data-resource-id="E1"] [data-list-open]').click();await expect(f.locator('.cp-modal,.cws-modal').last()).toContainText('Engineering');await expect(f.getByRole('button',{name:'Werkweek & kalender',exact:true})).toBeVisible();
});

test('conflict review persists and resolved items are archived only after the actual planning cause disappears',async({page,request,baseURL})=>{
  let f=await open(page,'conflicten');await f.locator('[data-conflict-type="OVER_CAPACITY"] [data-list-open]').first().click();await f.getByRole('button',{name:'Markeer in behandeling',exact:true}).click();await save(page);
  await f.locator('[data-conflict-tab="in_progress"]').click();await expect(f.locator('[data-list-table] tbody [data-conflict-type="OVER_CAPACITY"]')).toHaveCount(1);
  await page.reload();await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');f=page.frameLocator('#appFrame');await f.locator('[data-conflict-tab="in_progress"]').click();await expect(f.locator('[data-list-table] tbody [data-conflict-type="OVER_CAPACITY"]')).toHaveCount(1);
  const headers=auth(baseURL),old=await request.get('/api/state?payload=raw-state',{headers}),st=await old.json();st.planningAssignments=st.planningAssignments.filter(a=>a.departmentId!=='EN');
  const write=await request.put('/api/state',{headers,data:{baseVersion:Number(old.headers()['x-cws-version']),state:st}});expect(write.ok(),await write.text()).toBe(true);
  await page.reload();await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');f=page.frameLocator('#appFrame');await f.locator('[data-conflict-tab="resolved"]').click();await expect(f.locator('[data-list-table] tbody [data-conflict-type="OVER_CAPACITY"]')).toHaveCount(1);await expect(f.locator('[data-list-table]')).toContainText('Opgelost');
});

test('department reports use employee calendars and availability overrides in preview, CSV and print',async({page,request,baseURL})=>{
  const headers=auth(baseURL),old=await request.get('/api/state?payload=raw-state',{headers}),st=await old.json();
  st.resources.order.push('TOOL','MACHINE');st.resources.byId.TOOL={id:'TOOL',name:'Lasapparaat',type:'tool',dept:'PR',daily:8};st.resources.byId.MACHINE={id:'MACHINE',name:'Kraan',type:'equipment',dept:'EN',daily:8};
  st.settings.calendar.overrides['2026-12-01']=true;st.settings.tables.employees.find(e=>e.id==='E1').overrides={'2026-12-02':true};
  st.capacity={...(st.capacity||{}),availabilityOverrides:{EN:{'2026-12-03':{hours:4,note:'Middag gesloten'}}}};
  st.allocations={byWeek:{'2026-W49':[{projectId:'P1',resId:'E1',hours:10},{projectId:'P2',resId:'E2',hours:8}],'2026-W50':[{projectId:'P1',resId:'E1',hours:6}]}};
  const result=await request.put('/api/state',{headers,data:{baseVersion:Number(old.headers()['x-cws-version']),state:st}});expect(result.ok(),await result.text()).toBe(true);
  const f=await open(page,'rapporten');await f.locator('#templates').getByText('Afdeling belasting (week)',{exact:true}).click();
  await expect(f.locator('#previewRows tr').filter({hasText:'Engineering'}).locator('td')).toHaveText(['Engineering','20.0','10.0','50%']);
  await expect(f.locator('#previewRows tr').filter({hasText:'Productie'}).locator('td')).toHaveText(['Productie','32.0','8.0','25%']);
  const csv=await downloaded(page,f.locator('#exportBtn'));expect(csv).toContain('Engineering,20.0,10.0,50%');expect(csv).toContain('Productie,32.0,8.0,25%');
  const printed=await printContent(f,f.locator('#printBtn'));expect(printed.text).toContain('20.0');expect(printed.text).toContain('32.0');
  await f.locator('#scope').selectOption('all');await expect(f.locator('#previewRows tr').filter({hasText:'Engineering'}).locator('td')).toHaveText(['Engineering','60.0','16.0','27%']);
});

test('all Project 360 columns and progress feedback are visible and notes survive reload',async({page})=>{
  await page.setViewportSize({width:1440,height:1000});let f=await open(page,'projectoverzicht');await f.locator('#body tr[data-id="P1"] [data-360]').first().click();
  for(const [tab,headers] of [['Planning',['Taak','Afdeling','Resource','Start','Einde','Voortgang']],['Capaciteit',['Afdeling','Projectbudget (u)','Gepland project in periode (u)','Personeelscapaciteit afdeling (u)']]]){
    await f.locator('.tab360').getByText(tab,{exact:true}).click();await expect(f.locator('.section360 th')).toHaveText(headers);
    expect(await f.locator('.section360 table').evaluate(el=>{const a=el.getBoundingClientRect(),b=el.closest('.cws-modal-body').getBoundingClientRect();return a.left>=b.left&&a.right<=b.right;})).toBe(true);
  }
  await f.locator('.tab360').getByText('Notities',{exact:true}).click();await f.locator('#notes360').fill('Levering afgestemd met uitvoering.');await f.locator('#saveNotes').click();await save(page);
  await page.reload();await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');f=page.frameLocator('#appFrame');await f.locator('#body tr[data-id="P1"] [data-360]').first().click();await f.locator('.tab360').getByText('Notities',{exact:true}).click();await expect(f.locator('#notes360')).toHaveValue('Levering afgestemd met uitvoering.');
  await f.locator('.cws-modal-ftr').getByRole('button',{name:'Sluiten',exact:true}).click();await f.locator('#body tr[data-id="P1"] [data-progress]').click();
  expect(await f.locator('[data-field="feedback"]').first().evaluate(el=>{const a=el.getBoundingClientRect(),b=el.closest('.cws-modal-body').getBoundingClientRect();return a.right<=b.right&&a.width>120;})).toBe(true);
});

test('task details retain the same date and project across week and day scales',async({page})=>{
  let f=await open(page,'afdelingsplanning-week');await expect(f.getByTestId('dayplanning-board')).toHaveAttribute('data-scale','week');
  await f.locator('.dp-block[data-assignment-id="A0"]').last().locator('[data-action="block-menu"]').click();await f.locator('[data-context-action="edit"]').click();let dialog=f.getByTestId('dp-assignment-dialog');await expect(dialog).toBeVisible();await expect(dialog.locator('[name="projectId"]')).toHaveValue('P1');await expect(dialog.locator('[name="departmentId"]')).toHaveValue('EN');await expect(dialog.locator('[name="departmentId"] option:checked')).toHaveText('Engineering');await expect(dialog.locator('[name="date"]')).toHaveValue('2026-12-01');await expect(dialog.locator('[name="title"]')).toHaveValue('Handtaak 1');await dialog.getByRole('button',{name:'Sluiten',exact:true}).click();
  f=await module(page,'afdelingsplanning-dag');await expect(f.getByTestId('dayplanning-board')).toHaveAttribute('data-scale','detail');expect(await page.evaluate(()=>CWS.getState().ui.departmentPlanningDate)).toBe('2026-12-01');await expect(f.locator('[data-dp="date"]')).toHaveValue('2026-12-01');
  await f.locator('.dp-block[data-assignment-id="A0"]').last().dblclick({position:{x:35,y:18}});dialog=f.getByTestId('dp-assignment-dialog');await expect(dialog.locator('[name="projectId"]')).toHaveValue('P1');await expect(dialog.locator('[name="date"]')).toHaveValue('2026-12-01');
});

test('project editor keeps save actions visible on desktop and mobile while department totals update',async({page})=>{
  await page.setViewportSize({width:1440,height:720});const f=await open(page,'projecten');await f.locator('#newProject').click();
  await f.locator('#npDeptHours input[data-dept-id="EN"]').fill('12');await f.locator('#npDeptHours input[data-dept-id="PR"]').fill('7');await expect(f.locator('#npTotal')).toHaveText('Totaal benodigd: 19 uur');
  expect(await f.locator('#npSave').evaluate(el=>{const r=el.getBoundingClientRect();return r.top>=0&&r.bottom<=innerHeight;})).toBe(true);await f.locator('#npCancel').click();
  await page.setViewportSize({width:390,height:844});await enableMobileEditing(page);await f.locator('#mobileNewProject').click();await expect(f.locator('#npTotal')).toHaveText('Totaal benodigd: 0 uur');
  expect(await f.locator('#npSave').evaluate(el=>{const r=el.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight;})).toBe(true);await f.locator('#npCancel').click();
});
