import { internalCompanyStorage } from '../helpers/internal-company.mjs';
import {test,expect} from '@playwright/test';
import { selectApp } from '../helpers/app-navigation.mjs';
import {DEFAULT_STATE_JSON} from '../../../functions/api/_shared.js';

const PID='daily-r08',ANCHOR='2026-11-30';
test.use({storageState:internalCompanyStorage,viewport:{width:1440,height:960}});
async function seed(request,baseURL){
  const headers={'X-CWS-Local-User-Email':'local-admin@cws.test',Origin:new URL(baseURL).origin},old=await request.get('/api/state?payload=raw-state',{headers}),version=Number(old.headers()['x-cws-version']||0),state=JSON.parse(DEFAULT_STATE_JSON);
  state.settings.tables.departments=[{id:'PR',name:'Productie',active:true}];state.settings.tables.employees=[];
  state.projects.order=[PID];state.projects.byId={[PID]:{id:PID,nr:'DAG-R08',name:'Daguren controleren',status:'Ingepland',start:'30-11-2026'}};state.projects.deptHours=[{id:'B',projectId:PID,deptId:'PR',hours:10.68}];state.ui.selectedProjectId=PID;
  state.ganttV2.byProject={[PID]:{rows:[{id:'PH',name:'Productiefase',type:'summary',level:0,department:'PR'},{id:'T',name:'Laswerk',type:'task',level:1,parent:'PH',department:'PR',hoursMode:'manual',manualHours:10.68,hours:10.68},{id:'ZERO',name:'Aanvullend werk',type:'task',level:1,parent:'PH',department:'PR',hoursMode:'manual',manualHours:0,hours:0}],sched:{T:{start:ANCHOR,end:'2026-12-02',explicitRange:true,workdays:3},ZERO:{start:'2026-12-03',end:'2026-12-03',explicitRange:true,workdays:1}},revisions:[]}};
  state.planningAssignments=[];
  const saved=await request.put('/api/state',{headers:{...headers,'X-CWS-Destructive-Intent':'import','X-CWS-Destructive-Confirm':String(version)},data:{baseVersion:version,state}});expect(saved.ok(),await saved.text()).toBe(true);
}
async function open(page){
  await page.addInitScript(({anchor,pid})=>{if(window.top!==window)return;sessionStorage.setItem('cws.capacity.r02',JSON.stringify({mode:'day',anchor,weeks:6,status:'Alle',dept:'PR',open:{[pid]:true},showHeatmap:true,showProjects:true,showSummaries:true,compact:true,columnWidth:88}));localStorage.setItem('cws.gantt.barLabels.v25',JSON.stringify({before:[],inside:['name'],after:['hours']}));},{anchor:ANCHOR,pid:PID});
  await page.goto('/index.html?app=capaciteit',{waitUntil:'domcontentloaded'});await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');const frame=page.frameLocator('#appFrame');await expect(frame.locator('body')).toHaveAttribute('data-capacity-ready','true');return frame;
}
const cell=(frame,index)=>frame.locator(`[data-row-id="projectDept:${PID}|PR"] [data-col="${index}"]`);
const budget=page=>page.evaluate(()=>JSON.stringify(CWS.getState().projects.deptHours));
const sources=page=>page.evaluate(pid=>CWS.gantt.dailyEditSources(CWS.getState(),{projectId:pid,start:'2026-11-30',end:'2026-12-06'}).filter(s=>s.taskId==='T').map(s=>({date:s.date,hours:s.hours})),PID);
async function persist(page){expect(await page.evaluate(()=>CWS.persistNow('r08-exact-daily-check'))).toBe(true);await expect.poll(()=>page.evaluate(()=>CWS.storageStatus.unsynced)).toBe(false);}
test.beforeEach(async({request,baseURL})=>seed(request,baseURL));

test('one click changes 3.56 to 10 on one day, turns the deficit red and updates Gantt phase/table/print after server reload',async({page},testInfo)=>{
  const errors=[];page.on('pageerror',error=>errors.push(error.message));const f=await open(page),beforeBudget=await budget(page);
  await expect(cell(f,0)).toHaveText('3,56');await expect(cell(f,0)).toHaveClass(/within-budget/);await expect(f.locator('#availablePill')).toHaveText('0 u');await expect(f.locator('[data-row-id="project:daily-r08"] [data-summary-available]')).toHaveText('10,68');
  await cell(f,0).click();await expect(f.locator('#modalBack')).toBeHidden();await cell(f,0).locator('[data-cap-inline-hours]').fill('10');await cell(f,0).locator('[data-cap-inline-hours]').press('Enter');await expect(f.locator('[data-cap-inline-editor]')).toHaveCount(0);
  await expect(cell(f,0)).toHaveText('10');await expect(cell(f,0)).toHaveClass(/over-budget/);await expect(cell(f,1)).toHaveText('3,56');await expect(cell(f,2)).toHaveText('3,56');await expect(f.locator('#plannedPill')).toHaveText('17,12 u');await expect(f.locator('[data-row-id="department:PR"] [data-summary-remaining]')).toHaveText('-6,44');expect(await budget(page)).toBe(beforeBudget);
  expect(await sources(page)).toEqual([{date:ANCHOR,hours:10},{date:'2026-12-01',hours:3.56},{date:'2026-12-02',hours:3.56}]);
  await page.screenshot({path:testInfo.outputPath('daguren-3-56-naar-10.png')});await persist(page);await page.reload();await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');await expect(page.frameLocator('#appFrame').locator('#plannedPill')).toHaveText('17,12 u');expect(await budget(page)).toBe(beforeBudget);
  await selectApp(page, 'gantt');const g=page.frameLocator('#appFrame');await expect(page.locator('#appFrame')).toHaveAttribute('data-loaded-app','gantt');await g.locator('#projectSel').selectOption(PID);
  await expect(g.locator('#tableRows tr[data-id="T"] [data-k="hours"]')).toHaveValue('17,12');await expect(g.locator('#tableRows tr[data-id="PH"] .r02-hours-total')).toHaveText('17,12');
  await g.locator('#printBtn').click();await expect(g.locator('#cwsPrintConfirm')).toBeEnabled();const preview=g.frameLocator('#cwsPrintPreview');await expect(preview.locator('[data-row-id="T"][data-label-after]')).toHaveAttribute('data-full-label',/17[,.]12 u/);await expect(preview.locator('.gantt-print-page')).toHaveCount(1);
  expect(await page.evaluate(pid=>CWS.getState().ganttV2.byProject[pid].rows.find(r=>r.id==='T').manualHours,PID)).toBe(10.68);expect(await budget(page)).toBe(beforeBudget);expect(errors).toEqual([]);
});

test('a blank weekend can be filled through an explicitly chosen existing task while grey calendar and all old days remain',async({page})=>{
  const f=await open(page),before=await sources(page),beforeBudget=await budget(page);await expect(cell(f,5)).toHaveText('');await expect(cell(f,5)).toHaveClass(/nonworking/);
  await cell(f,5).dblclick();await expect(f.locator('#modalBack')).toBeHidden();await f.locator('[data-cap-inline-source]').selectOption({label:'Laswerk · Productie'});await cell(f,5).locator('[data-cap-inline-hours]').fill('10');await cell(f,5).locator('[data-cap-inline-hours]').press('Enter');await expect(f.locator('[data-cap-inline-error]')).toContainText('Bevestig');expect(await sources(page)).toEqual(before);
  await f.locator('[data-cap-inline-extend]').check();await cell(f,5).locator('[data-cap-inline-hours]').press('Enter');await expect(f.locator('[data-cap-inline-editor]')).toHaveCount(0);await expect(f.locator('#modalBack')).toBeHidden();await expect(cell(f,5)).toHaveText('10');await expect(cell(f,5)).toHaveClass(/nonworking/);await expect(cell(f,5)).toHaveClass(/over-budget/);await expect(f.locator('#plannedPill')).toHaveText('20,68 u');
  expect(await sources(page)).toEqual([...before,{date:'2026-12-03',hours:0},{date:'2026-12-04',hours:0},{date:'2026-12-05',hours:10}]);expect(await budget(page)).toBe(beforeBudget);await persist(page);
  await selectApp(page, 'gantt');const g=page.frameLocator('#appFrame');await expect(page.locator('#appFrame')).toHaveAttribute('data-loaded-app','gantt');await g.locator('#projectSel').selectOption(PID);await expect(g.locator('#tableRows tr[data-id="T"] [data-k="hours"]')).toHaveValue('20,68');await g.locator('#printBtn').click();await expect(g.locator('#cwsPrintConfirm')).toBeEnabled();await expect(g.frameLocator('#cwsPrintPreview').locator('svg')).toHaveAttribute('data-range-end','2026-12-19');
});

test('an existing zero-hour day is editable and an explicit zero clears the cell while department totals remain neutral',async({page})=>{
  const f=await open(page),beforeBudget=await budget(page);await expect(cell(f,3)).toHaveText('');await cell(f,3).getByRole('button').press('Enter');await expect(f.locator('#modalBack')).toBeHidden();await cell(f,3).locator('[data-cap-inline-hours]').fill('5,5');await cell(f,3).locator('[data-cap-inline-hours]').press('Enter');await expect(cell(f,3)).toHaveText('5,5');await expect(cell(f,3)).toHaveClass(/over-budget/);
  await cell(f,3).click();await cell(f,3).locator('[data-cap-inline-hours]').fill('0');await cell(f,3).locator('[data-cap-inline-hours]').press('Enter');await expect(cell(f,3)).toHaveText('');await expect(cell(f,3)).not.toHaveClass(/has-hours/);await expect(f.locator('[data-row-id="department:PR"] [data-summary-remaining]')).not.toHaveClass(/\b(?:positive|bad)\b/);await expect(f.locator('[data-row-id="department:PR"] [data-summary-remaining]')).toHaveText('0');await expect(f.locator('#plannedPill')).toHaveText('10,68 u');expect(await budget(page)).toBe(beforeBudget);await persist(page);
  await page.reload();await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');const next=page.frameLocator('#appFrame');await expect(cell(next,3)).toHaveText('');expect(await page.evaluate(pid=>CWS.getState().ganttV2.byProject[pid].rows.find(row=>row.id==='ZERO').dailyHoursOverrides['2026-12-03'],PID)).toBe(0);
});
