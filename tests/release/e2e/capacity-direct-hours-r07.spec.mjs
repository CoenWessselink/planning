import { internalCompanyStorage } from '../helpers/internal-company.mjs';
import {test,expect} from '@playwright/test';
import {DEFAULT_STATE_JSON} from '../../../functions/api/_shared.js';

const ANCHOR='2026-11-30';
test.use({storageState:internalCompanyStorage,viewport:{width:1440,height:900}});
async function seed(request,baseURL){
  const headers={'X-CWS-Local-User-Email':'local-admin@cws.test',Origin:new URL(baseURL).origin},old=await request.get('/api/state?payload=raw-state',{headers}),version=Number(old.headers()['x-cws-version']||0),s=JSON.parse(DEFAULT_STATE_JSON);
  // This Saturday is explicitly open for an additional shift. A closed day cannot accept staffing.
  s.settings.calendar={...s.settings.calendar,overrides:{...s.settings.calendar?.overrides,'2026-12-05':false}};
  s.settings.tables.departments=['Productie','Montage','Engineering'].map(name=>({id:name,name,active:true}));
  s.settings.tables.employees=[{id:'prod',name:'Productiemedewerker',dept:'Productie',active:true,ma:8,di:8,wo:8,do:8,vr:8,za:0,zo:0},{id:'mont',name:'Monteur',dept:'Montage',active:true,ma:4,di:4,wo:4,do:4,vr:4,za:0,zo:0}];
  s.projects.order=['p1','p2'];s.projects.byId={p1:{id:'p1',nr:'R07-CLICK',name:'Directe uren',status:'Ingepland',start:'30-11-2026'},p2:{id:'p2',nr:'R07-DONE',name:'Ander afgerond project',status:'Gereed',start:'30-11-2026'}};s.projects.deptHours=[{projectId:'p1',deptId:'Productie',hours:250},{projectId:'p1',deptId:'Montage',hours:10}];
  s.ganttV2.byProject={p1:{rows:[{id:'t1',name:'Productie staal',type:'task',department:'Productie',hoursMode:'manual',manualHours:250,hours:250},{id:'t2',name:'Montage staal',type:'task',department:'Montage',hoursMode:'manual',manualHours:10,hours:10},{id:'t0',name:'Geplande nuluren',type:'task',department:'Productie',hoursMode:'manual',manualHours:0,hours:0},{id:'locked',name:'Vergrendelde nuluren',type:'task',department:'Productie',hoursMode:'manual',manualHours:0,hours:0,locked:true}],sched:{t1:{start:'2026-11-30',end:'2026-12-01',explicitRange:true},t2:{start:'2026-12-01',end:'2026-12-01',explicitRange:true},t0:{start:'2026-12-02',end:'2026-12-02',explicitRange:true},locked:{start:'2026-12-03',end:'2026-12-03',explicitRange:true}},revisions:[]},p2:{rows:[{id:'other',name:'Ander afgerond werk',type:'task',department:'Productie',hoursMode:'manual',manualHours:15,hours:15}],sched:{other:{start:'2026-12-01',end:'2026-12-01',explicitRange:true}},revisions:[]}};
  s.planningAssignments=[{id:'manual-zero',projectId:'p1',departmentId:'Productie',date:'2026-12-04',hours:0,title:'Handmatige nuluren',hoursSource:'manual-assignment',status:'gepland'}];
  const saved=await request.put('/api/state',{headers:{...headers,'X-CWS-Destructive-Intent':'import','X-CWS-Destructive-Confirm':String(version)},data:{baseVersion:version,state:s}});expect(saved.ok(),await saved.text()).toBe(true);
}
async function open(page){
  await page.addInitScript(anchor=>{if(window.top!==window)return;sessionStorage.setItem('cws.capacity.r02',JSON.stringify({mode:'week',anchor,weeks:6,status:'Ingepland',dept:'',open:{p1:true},departmentsOpen:{},showHeatmap:true,showProjects:true,showSummaries:true,compact:true,columnWidth:88}));},ANCHOR);
  await page.goto('/index.html?app=capaciteit',{waitUntil:'domcontentloaded'});await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');await expect(page.frameLocator('#appFrame').locator('body')).toHaveAttribute('data-capacity-ready','true');await expect.poll(()=>page.evaluate(()=>CWS.storageStatus.liveReadiness?.lightweight===true)).toBe(true);return page.frames().find(f=>f.url().includes('laag5_capaciteit.html'));
}
const business=page=>page.evaluate(()=>JSON.stringify((({ui,...rest})=>rest)(CWS.getState())));
const cell=(frame,row,col)=>frame.locator(`[data-row-id="${row}"] [data-col="${col}"]`);
async function cancel(frame){await frame.locator('#modalCancel').click();await expect(frame.locator('#modalBack')).toBeHidden();}
async function demandScope(frame,start,end,project='p1',dept='Productie'){
  await expect(frame.locator('#modalTitle')).toHaveText('Daguren wijzigen');
  for(const [key,value]of Object.entries({start,end,'project-id':project,department:dept}))await expect(frame.locator('[data-demand-scope]')).toHaveAttribute('data-'+key,value);
}
test.beforeEach(async({request,baseURL})=>seed(request,baseURL));

test('actual hour fields and keyboard edit directly in the cell, including zero, while Escape and protected fields write nothing',async({page},testInfo)=>{
  const f=await open(page),writes=[];page.on('request',r=>{if(['POST','PUT','PATCH','DELETE'].includes(r.method())&&new URL(r.url()).pathname==='/api/state')writes.push(r.url());});const before=await business(page);
  await f.locator('[data-cap-view="day"]').click();
  const day=cell(f,'projectDept:p1|Productie',1);await expect(day).toHaveText('125');await day.click({position:{x:2,y:2}});
  await expect(f.locator('#modalBack')).toBeHidden();await expect(day.locator('[data-cap-inline-hours]')).toHaveValue('125');await expect(f.locator('[data-cap-inline-editor]')).toHaveCount(1);
  await day.locator('[data-cap-inline-hours]').fill('300');await page.screenshot({path:testInfo.outputPath('capacity-direct-day-hours.png')});await day.locator('[data-cap-inline-hours]').press('Escape');
  await expect(f.locator('[data-cap-inline-editor]')).toHaveCount(0);await expect(day).toHaveText('125');
  await day.getByRole('button').press('Enter');await day.locator('[data-cap-inline-hours]').fill('275');await day.dispatchEvent('dblclick',{button:0,detail:2});await expect(day.locator('[data-cap-inline-hours]')).toHaveValue('275');await expect(f.locator('[data-cap-inline-editor]')).toHaveCount(1);await day.locator('[data-cap-inline-hours]').press('Escape');
  const zero=cell(f,'projectDept:p1|Productie',2);await zero.click({position:{x:2,y:2}});await expect(zero.locator('[data-cap-inline-hours]')).toBeEnabled();await expect(zero.locator('[data-cap-inline-hours]')).toHaveValue('0');await zero.locator('[data-cap-inline-hours]').fill('5');await zero.locator('[data-cap-inline-hours]').press('Escape');
  const locked=cell(f,'projectDept:p1|Productie',3);await locked.getByRole('button').click();await expect(locked.locator('[data-cap-inline-hours]')).toBeDisabled();await expect(f.locator('[data-cap-inline-details]')).toContainText(/Vergrendeld/i);await f.locator('body').press('Escape');
  const manual=cell(f,'projectDept:p1|Productie',4);await manual.getByRole('button').press('Space');await expect(manual.locator('[data-cap-inline-hours]')).toBeEnabled();await expect(manual.locator('[data-cap-inline-hours]')).toHaveValue('0');await manual.locator('[data-cap-inline-hours]').press('Escape');
  const difference=f.locator('[data-row-id="department:Productie"] [data-summary-remaining]');await expect(difference.getByRole('button')).toHaveCount(0);await difference.click();await expect(f.locator('[data-cap-inline-editor]')).toHaveCount(0);await expect(f.locator('#modalBack')).toBeHidden();
  const departmentTotal=f.locator('[data-row-id="department:Productie"] [data-summary-planned]');await departmentTotal.click({position:{x:2,y:2}});await expect(departmentTotal.locator('[data-cap-inline-hours]')).toHaveValue('250');await departmentTotal.locator('[data-cap-inline-hours]').press('Escape');
  const projectTotal=f.locator('[data-row-id="project:p1"] [data-summary-planned]');await projectTotal.click({position:{x:2,y:2}});await expect(projectTotal.locator('[data-cap-inline-hours]')).toHaveValue('260');await projectTotal.locator('[data-cap-inline-hours]').press('Escape');
  await day.getByRole('button').click({modifiers:['Control']});await expect(f.locator('[data-cap-inline-editor]')).toHaveCount(0);await expect(f.locator('#modalBack')).toBeHidden();await expect(f.locator('#selectionCount')).toHaveText('2 rijen geselecteerd');
  await f.locator('#clearSelection').click();
  await f.locator('[data-row-id="project:p1"] [data-select-row]').check();
  await expect(f.locator('#selectionCount')).toHaveText('1 rij geselecteerd');
  expect(await business(page)).toBe(before);expect(writes).toEqual([]);
});

test('native double-clicks open one inline editor, preserve draft, and never invent hours for a source-less cell',async({page})=>{
  const f=await open(page),before=await business(page);await f.evaluate(()=>{window.__capacityModalOpens=0;new MutationObserver(records=>{window.__capacityModalOpens+=records.length;}).observe(document.querySelector('#modalTitle'),{childList:true});});
  const empty=cell(f,'projectDept:p1|Productie',5);await expect(empty).toHaveText('');await empty.scrollIntoViewIfNeeded();const box=await empty.boundingBox();await empty.dblclick({position:{x:Math.min(box.width-3,100),y:8}});
  await expect(f.locator('#modalBack')).toBeHidden();await expect(f.locator('[data-cap-inline-editor]')).toHaveCount(1);await expect(f.locator('[data-cap-inline-source]')).toBeVisible();await expect(f.locator('[data-cap-inline-date]')).toBeVisible();expect(await business(page)).toBe(before);await f.locator('body').press('Escape');
  await f.locator('[data-cap-view="day"]').click();const zero=cell(f,'projectDept:p1|Productie',2);await zero.dblclick();await expect(f.locator('[data-cap-inline-editor]')).toHaveCount(1);await expect(zero.locator('[data-cap-inline-hours]')).toBeEnabled();await zero.locator('[data-cap-inline-hours]').fill('8');await zero.locator('[data-cap-inline-hours]').press('Escape');
  const available=f.locator('[data-row-id="department:Productie"] [data-summary-available]');await available.dblclick();await expect(f.locator('[data-cap-inline-editor]')).toHaveCount(1);await expect(available.locator('[data-cap-inline-hours]')).toHaveValue('250');await available.locator('[data-cap-inline-hours]').press('Escape');
  expect(await f.evaluate(()=>window.__capacityModalOpens)).toBe(0);expect(await business(page)).toBe(before);
});

test('separate personnel capacity preserves exact day week and month bounds without changing project budgets or Gantt sources',async({page})=>{
  const f=await open(page),before=await business(page),sourcesBefore=await page.evaluate(()=>JSON.stringify({gantt:CWS.getState().ganttV2,assignments:CWS.getState().planningAssignments,budgets:CWS.getState().projects.deptHours}));
  const personnel=async col=>{await cell(f,'projectDept:p1|Productie',col).click({button:'right'});await f.getByRole('menuitem',{name:'Personeelscapaciteit wijzigen',exact:true}).click();};
  await f.locator('#staffingBtn').click();await expect(f.locator('#modalTitle')).toHaveText('Personeelscapaciteit');await f.locator('[data-capacity-department="Engineering"]').click();await expect(f.locator('#modalTitle')).toHaveText('Personeelscapaciteit · Engineering');await expect(f.locator('[data-capacity-scope]')).toHaveAttribute('data-start','2026-11-30');await expect(f.locator('[data-capacity-scope]')).toHaveAttribute('data-end','2027-01-10');await expect(f.locator('[data-cap-hours="2026-11-30"]')).toBeEnabled();await cancel(f);
  await personnel(0);await expect(f.locator('[data-capacity-scope]')).toHaveAttribute('data-start','2026-11-30');await expect(f.locator('[data-capacity-scope]')).toHaveAttribute('data-end','2026-12-06');await expect(f.locator('[data-cap-hours]')).toHaveCount(7);await expect(f.locator('#capPrev')).toBeDisabled();await expect(f.locator('#capNext')).toBeDisabled();await cancel(f);
  await f.locator('[data-cap-view="month"]').click();await personnel(1);await expect(f.locator('[data-capacity-scope]')).toHaveAttribute('data-start','2026-12-01');await expect(f.locator('[data-capacity-scope]')).toHaveAttribute('data-end','2026-12-31');for(let i=0;i<4;i++)await f.locator('#capNext').click();await expect(f.locator('[data-cap-hours]')).toHaveCount(3);await expect(f.locator('[data-cap-hours="2026-12-31"]')).toBeVisible();await expect(f.locator('#capNext')).toBeDisabled();await cancel(f);expect(await business(page)).toBe(before);
  await f.locator('[data-cap-view="day"]').click();const zero=cell(f,'projectDept:p1|Productie',5);await expect(zero).toHaveText('');await personnel(5);await expect(f.locator('[data-capacity-scope]')).toHaveAttribute('data-start','2026-12-05');await expect(f.locator('[data-capacity-scope]')).toHaveAttribute('data-end','2026-12-05');await expect(f.locator('[data-cap-hours]')).toHaveCount(1);await f.locator('[data-cap-hours="2026-12-05"]').fill('6,5');await f.locator('#modalOk').click();await expect(zero).toHaveText('');await expect(f.locator('#availablePill')).toHaveText('126,5 u');await expect(f.locator('[data-row-id="project:p1"] [data-summary-available]')).toHaveText('260');
  expect(await page.evaluate(()=>JSON.stringify({gantt:CWS.getState().ganttV2,assignments:CWS.getState().planningAssignments,budgets:CWS.getState().projects.deptHours}))).toBe(sourcesBefore);expect(await page.evaluate(()=>CWS.persistNow('capacity-direct-zero-day'))).toBe(true);await page.reload();await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');expect(await page.evaluate(()=>CWS.getState().capacity.availabilityOverrides.Productie['2026-12-05'].hours)).toBe(6.5);
});

test('mobile hour values open the same editors and retain a separate source explanation',async({page})=>{
  await page.setViewportSize({width:390,height:844});const f=await open(page),before=await business(page);
  await expect(page.locator('html')).toHaveAttribute('data-mobile-mode','view');
  await expect(f.locator('#matrixWrap')).toBeVisible();
  await expect(f.locator('.cap-mobile-cards')).toBeHidden();
  await page.locator('[data-mobile-action=currentMode]').click();
  await page.locator('#mobileSheet [data-mobile-action=mode]').click();
  await expect(page.locator('html')).toHaveAttribute('data-mobile-mode','edit');
  await f.locator('[data-mobile-edit-planned="Productie"]').click();await demandScope(f,'2026-11-30','2027-01-10','','Productie');await expect(f.getByLabel('Uren Productie staal op 2026-12-01',{exact:true})).toBeEnabled();await cancel(f);
  await f.locator('[data-mobile-edit-available="Productie"]').click();await expect(f.locator('#modalTitle')).toHaveText('Personeelscapaciteit · Productie');await expect(f.locator('[data-capacity-scope]')).toHaveAttribute('data-start','2026-11-30');await expect(f.locator('[data-capacity-scope]')).toHaveAttribute('data-end','2027-01-10');await cancel(f);
  await f.locator('[data-mobile-why="Productie"]').click();await expect(f.locator('#modalTitle')).toContainText('WHY');await expect(f.locator('#whyTotal')).toHaveText('250 u');await f.locator('#modalClose').click();expect(await business(page)).toBe(before);
});
