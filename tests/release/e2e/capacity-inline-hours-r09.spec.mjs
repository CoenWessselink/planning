import {internalCompanyStorage} from '../helpers/internal-company.mjs';
import {test,expect} from '@playwright/test';
test.use({storageState:internalCompanyStorage});
import { selectApp } from '../helpers/app-navigation.mjs';
import {DEFAULT_STATE_JSON} from '../../../functions/api/_shared.js';

const PID='inline-r09',ANCHOR='2026-11-30';
test.use({viewport:{width:1440,height:960}});
async function seed(request,baseURL,{locked=false,secondZero=false,roleSources=false}={}){
  const headers={'X-CWS-Local-User-Email':'local-admin@cws.test',Origin:new URL(baseURL).origin},old=await request.get('/api/state?payload=raw-state',{headers}),version=Number(old.headers()['x-cws-version']||0),s=JSON.parse(DEFAULT_STATE_JSON);
  s.settings.tables.departments=[{id:'PR',name:'Productie',active:true},{id:'MO',name:'Montage',active:true}];s.settings.tables.employees=[];
  s.projects.order=[PID];s.projects.byId={[PID]:{id:PID,nr:'INLINE-R09',name:'Direct in de capaciteitstabel',status:'Ingepland',start:'30-11-2026'}};
  s.projects.deptHours=[{id:'B-PR',projectId:PID,deptId:'PR',hours:20.68},{id:'B-MO',projectId:PID,deptId:'MO',hours:10}];
  const rows=[
    {id:'T',name:'Laswerk',type:'task',department:'PR',hoursMode:'manual',manualHours:10.68,hours:10.68},
    {id:'LATER',name:'Volgende week',type:'task',department:'PR',hoursMode:'manual',manualHours:6,hours:6},
    {id:'ZERO',name:'Aanvullend werk',type:'task',department:'PR',hoursMode:'manual',manualHours:0,hours:0},
    {id:'MO-T',name:'Montagewerk',type:'task',department:'MO',hoursMode:'manual',manualHours:10,hours:10}
  ],sched={T:{start:ANCHOR,end:'2026-12-02',explicitRange:true},LATER:{start:'2026-12-07',end:'2026-12-07',explicitRange:true},ZERO:{start:'2026-12-03',end:'2026-12-03',explicitRange:true},'MO-T':{start:ANCHOR,end:ANCHOR,explicitRange:true}};
  if(locked){rows.push({id:'LOCK',name:'Vrijgegeven uren',type:'task',department:'PR',hoursMode:'manual',manualHours:5,hours:5,locked:true});sched.LOCK={start:ANCHOR,end:ANCHOR,explicitRange:true};}
  if(secondZero){rows.push({id:'ZERO2',name:'Tweede aanvulling',type:'task',department:'PR',hoursMode:'manual',manualHours:0,hours:0});sched.ZERO2={start:'2026-12-03',end:'2026-12-03',explicitRange:true};}
  s.ganttV2.byProject={[PID]:{rows,sched,revisions:[]}};
  s.planningAssignments=roleSources?[
    {id:'OWN',projectId:PID,departmentId:'PR',date:'2026-12-03',hours:4,title:'Eigen handmatige uren',hoursSource:'manual-assignment'},
    {id:'OTHER',projectId:PID,departmentId:'MO',date:'2026-12-03',hours:6,title:'Andere afdeling',hoursSource:'manual-assignment'},
    {id:'LINKED',projectId:PID,ganttTaskId:'T',departmentId:'PR',date:'2026-12-03',hours:3.56,title:'Verplaatste bronuren',hoursSource:'gantt-override',sourceAssignmentId:`gantt_${ANCHOR}_PR_${PID}_T`,sourceDate:ANCHOR,sourceDepartmentId:'PR',sourceProjectId:PID,sourceTaskId:'T',sourceHours:3.56}
  ]:[];
  const saved=await request.put('/api/state',{headers:{...headers,'X-CWS-Destructive-Intent':'import','X-CWS-Destructive-Confirm':String(version)},data:{baseVersion:version,state:s}});expect(saved.ok(),await saved.text()).toBe(true);
}
async function open(page,{mode='week',dept='PR'}={}){
  await page.addInitScript(({anchor,pid,mode,dept})=>{if(window.top!==window)return;sessionStorage.setItem('cws.capacity.r02',JSON.stringify({mode,anchor,weeks:6,status:'Ingepland',dept,open:{[pid]:true},showHeatmap:true,showProjects:true,showSummaries:true,compact:true,columnWidth:88}));},{anchor:ANCHOR,pid:PID,mode,dept});
  await page.goto('/index.html?app=capaciteit',{waitUntil:'domcontentloaded'});await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');const f=page.frameLocator('#appFrame');await expect(f.locator('body')).toHaveAttribute('data-capacity-ready','true');return f;
}
const row=(f,id=`project:${PID}`)=>f.locator(`[data-row-id="${id}"]`);
const cell=(f,col,id=`project:${PID}`)=>row(f,id).locator(`[data-col="${col}"]`);
const input=target=>target.locator('[data-cap-inline-hours]');
const budgets=page=>page.evaluate(()=>JSON.stringify(CWS.getState().projects.deptHours));
const days=page=>page.evaluate(pid=>CWS.gantt.dailyEditSources(CWS.getState(),{projectId:pid,start:'2026-11-30',end:'2026-12-11'}).map(s=>({task:s.taskId||s.assignmentId,date:s.date,hours:s.hours,type:s.type})),PID);
const taskDays=async(page,id)=>(await days(page)).filter(d=>d.task===id);
const sum=values=>Math.round(values.reduce((s,v)=>s+v,0)*100)/100;
async function edit(f,target,value,key='Enter'){await target.click();await expect(f.locator('#modalBack')).toBeHidden();await expect(input(target)).toBeFocused();await input(target).fill(value);await input(target).press(key);}
async function persist(page){expect(await page.evaluate(()=>CWS.persistNow('capacity-inline-r09-proof'))).toBe(true);await expect.poll(()=>page.evaluate(()=>CWS.storageStatus.unsynced)).toBe(false);}
test.beforeEach(async({request,baseURL})=>seed(request,baseURL));

test('filtered project cells use the department colour in week and day views, including after a direct edit and after clearing to zero',async({page},testInfo)=>{
  const f=await open(page),project=cell(f,0),department=cell(f,0,`projectDept:${PID}|PR`);
  await expect(project).toHaveText('10,68');expect(await project.evaluate(el=>getComputedStyle(el).backgroundColor)).toBe('rgb(223, 240, 216)');expect(await project.evaluate(el=>getComputedStyle(el).backgroundColor)).toBe(await department.evaluate(el=>getComputedStyle(el).backgroundColor));
  await f.locator('#deptSel').selectOption('MO');await expect(project).toHaveText('10');expect(await project.evaluate(el=>getComputedStyle(el).backgroundColor)).toBe('rgb(219, 234, 254)');
  await edit(f,project,'12');await expect(project).toHaveText('12');await expect(project).toHaveClass(/over-budget/);expect(await project.evaluate(el=>getComputedStyle(el).backgroundColor)).toBe('rgb(219, 234, 254)');
  await f.locator('[data-cap-view="day"]').click();await expect(project).toHaveText('12');await expect(cell(f,5)).toHaveClass(/nonworking/);expect(await cell(f,5).evaluate(el=>getComputedStyle(el).backgroundColor)).toBe('rgb(229, 232, 236)');await page.screenshot({path:testInfo.outputPath('project-row-department-colour.png')});
  await edit(f,project,'0');await expect(project).toHaveText('');await expect(project).not.toHaveClass(/has-hours/);expect(await project.evaluate(el=>el.style.getPropertyValue('--department-color'))).toBe('');await expect(row(f).locator('[data-summary-remaining]')).toHaveText('10');
});

test('week and month totals distribute exact cent-hours within the edited period, preserve zero days and other weeks, and survive server reload',async({page})=>{
  const f=await open(page),beforeBudget=await budgets(page),later=await taskDays(page,'LATER');
  await edit(f,cell(f,0),'15,01');await expect(cell(f,0)).toHaveText('15,01');await expect(cell(f,1)).toHaveText('6');
  const changed=await taskDays(page,'T');expect(sum(changed.map(d=>d.hours))).toBe(15.01);expect(Math.max(...changed.map(d=>d.hours))-Math.min(...changed.map(d=>d.hours))).toBeLessThanOrEqual(0.010001);expect(await taskDays(page,'LATER')).toEqual(later);expect((await taskDays(page,'ZERO')).map(d=>d.hours)).toEqual([0]);expect(await budgets(page)).toBe(beforeBudget);
  await expect(row(f).locator('[data-summary-planned]')).toHaveText('21,01');await expect(row(f).locator('[data-summary-remaining]')).toHaveText('-0,33');
  await f.locator('[data-cap-view="month"]').click();await expect(f.locator('#headRow [data-period-start="2026-11-01"]')).toBeVisible();const decemberBefore=(await days(page)).filter(d=>d.date.startsWith('2026-12'));
  await edit(f,cell(f,0),'4,01');await expect(cell(f,0)).toHaveText('4,01');expect((await taskDays(page,'T')).find(d=>d.date===ANCHOR).hours).toBe(4.01);expect((await days(page)).filter(d=>d.date.startsWith('2026-12'))).toEqual(decemberBefore);
  await f.locator('[data-cap-view="year"]').click();await edit(f,cell(f,11),'12');await expect(cell(f,11)).toHaveText('12');expect(sum((await days(page)).filter(d=>d.date.startsWith('2026-12')&&['T','LATER','ZERO'].includes(d.task)).map(d=>d.hours))).toBe(12);expect((await taskDays(page,'T')).find(d=>d.date===ANCHOR).hours).toBe(4.01);expect((await taskDays(page,'ZERO')).map(d=>d.hours)).toEqual([0]);
  await persist(page);const saved=await days(page);await page.reload();await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');expect(await days(page)).toEqual(saved);expect(await budgets(page)).toBe(beforeBudget);expect(await page.evaluate(pid=>CWS.getState().ganttV2.byProject[pid].rows.find(r=>r.id==='T').manualHours,PID)).toBe(10.68);
});

test('Enter, Tab, Shift-Tab, blur and Escape behave like a spreadsheet and invalid input keeps its draft without a popup',async({page})=>{
  const f=await open(page,{mode:'day'}),before=await days(page),beforeBudget=await budgets(page),first=cell(f,0),second=cell(f,1),third=cell(f,2);
  await edit(f,first,'99','Escape');await expect(first).toHaveText('3,56');expect(await days(page)).toEqual(before);
  await first.click();await input(first).fill('ongeldig');await input(first).press('Enter');await expect(f.locator('[data-cap-inline-error]')).toBeVisible();await expect(input(first)).toHaveValue('ongeldig');expect(await days(page)).toEqual(before);
  await input(first).fill('10');await input(first).press('Tab');await expect(first).toHaveText('10');await expect(input(second)).toBeFocused();await expect(input(second)).toHaveValue('3,56');
  await input(second).fill('11');await input(second).press('Shift+Tab');await expect(second).toHaveText('11');await expect(input(first)).toBeFocused();await input(first).press('Escape');
  await third.click();await input(third).fill('12,5');await f.locator('#scopeExplanation').click();await expect(third).toHaveText('12,5');await expect(f.locator('[data-cap-inline-editor]')).toHaveCount(0);await expect(f.locator('#modalBack')).toBeHidden();
  expect((await taskDays(page,'T')).map(d=>d.hours)).toEqual([10,11,12.5]);expect(await budgets(page)).toBe(beforeBudget);await persist(page);
});

test('switching directly to a total uses the newly committed total and navigating to Gantt preserves the last typed cell',async({page})=>{
  const f=await open(page,{mode:'day'}),first=cell(f,0),second=cell(f,1),needed=row(f).locator('[data-summary-planned]');await first.click();await input(first).fill('10');await needed.click();await expect(first).toHaveText('10');await expect(input(needed)).toHaveValue('23,12');await input(needed).press('Escape');
  await second.click();await input(second).fill('11');await selectApp(page, 'gantt');await expect(page.locator('#appFrame')).toHaveAttribute('data-loaded-app','gantt');const gantt=page.frameLocator('#appFrame');await gantt.locator('#projectSel').selectOption(PID);await expect(gantt.locator('#tableRows tr[data-id="T"] [data-k="hours"]')).toHaveValue('24,56');expect((await taskDays(page,'T')).map(d=>d.hours)).toEqual([10,11,3.56]);await persist(page);
});

test('invalid inline hours block module navigation and keep the draft until corrected or cancelled',async({page})=>{
  const f=await open(page,{mode:'day'}),target=cell(f,0),before=await days(page);await target.click();await input(target).fill('ongeldig');await selectApp(page, 'gantt');
  await expect(page.locator('#appFrame')).toHaveAttribute('data-loaded-app','capaciteit');await expect(input(target)).toHaveValue('ongeldig');await expect(f.locator('[data-cap-inline-error]')).toBeVisible();expect(await days(page)).toEqual(before);await expect(f.locator('#modalBack')).toBeHidden();
  await input(target).press('Escape');await selectApp(page, 'gantt');await expect(page.locator('#appFrame')).toHaveAttribute('data-loaded-app','gantt');expect(await days(page)).toEqual(before);
});

test('locked hours remain fixed within an aggregate and stale source edits are rejected atomically without losing the inline draft',async({page,request,baseURL})=>{
  await seed(request,baseURL,{locked:true});const f=await open(page),target=cell(f,0),before=await days(page);await expect(target).toHaveText('15,68');
  await edit(f,target,'4');await expect(f.locator('[data-cap-inline-error]')).toBeVisible();await expect(input(target)).toHaveValue('4');expect(await days(page)).toEqual(before);
  await input(target).fill('20,01');await input(target).press('Enter');await expect(target).toHaveText('20,01');expect((await taskDays(page,'LOCK')).map(d=>d.hours)).toEqual([5]);expect(sum((await taskDays(page,'T')).map(d=>d.hours))).toBe(15.01);expect((await taskDays(page,'LATER')).map(d=>d.hours)).toEqual([6]);
  await target.click();await input(target).fill('35');const beforeConflict=await days(page);await page.evaluate(pid=>CWS.setState(s=>{s.ganttV2.byProject[pid].rows.find(r=>r.id==='T').name='Gewijzigd door collega';},{reason:'inline-concurrent-proof'}),PID);await input(target).press('Enter');
  await expect(f.locator('[data-cap-inline-error]')).toContainText('ondertussen gewijzigd');await expect(input(target)).toHaveValue('35');expect(await days(page)).toEqual(beforeConflict);await expect(f.locator('#modalBack')).toBeHidden();await input(target).press('Escape');
  await edit(f,target,'21,01');await expect(target).toHaveText('21,01');expect((await taskDays(page,'LOCK')).map(d=>d.hours)).toEqual([5]);
});

test('available project hours and needed whole-planning totals can be edited in place with their canonical scope preserved',async({page})=>{
  const f=await open(page),available=row(f).locator('[data-summary-available]'),needed=row(f).locator('[data-summary-planned]'),beforeBudget=await budgets(page),beforeDays=await days(page);
  await edit(f,available,'30,5','Escape');expect(await budgets(page)).toBe(beforeBudget);
  await edit(f,available,'30,5');await expect(available).toHaveText('30,5');expect(await page.evaluate(()=>CWS.getState().projects.deptHours.find(r=>r.id==='B-PR').hours)).toBe(30.5);expect(await days(page)).toEqual(beforeDays);await expect(row(f).locator('[data-summary-remaining]')).toHaveText('13,82');
  await edit(f,needed,'20,01');await expect(needed).toHaveText('20,01');const sourceDays=(await days(page)).filter(d=>['T','LATER','ZERO'].includes(d.task));expect(sum(sourceDays.map(d=>d.hours))).toBe(20.01);expect((await taskDays(page,'ZERO')).map(d=>d.hours)).toEqual([0]);expect((await taskDays(page,'MO-T')).map(d=>d.hours)).toEqual([10]);await expect(available).toHaveText('30,5');
  await persist(page);await page.reload();await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');const after=page.frameLocator('#appFrame');await expect(row(after).locator('[data-summary-planned]')).toHaveText('20,01');await expect(row(after).locator('[data-summary-available]')).toHaveText('30,5');
});

test('new and changed fixed assignments in an open aggregate reject a stale edit even when every editable assignment itself is unchanged',async({page})=>{
  const f=await open(page,{mode:'day'});await page.evaluate(pid=>CWS.setState(s=>{s.planningAssignments=[
    {id:'EDIT',projectId:pid,departmentId:'PR',date:'2026-12-04',hours:4,title:'Bewerkbare regel',hoursSource:'manual-assignment'},
    {id:'FIXED',projectId:pid,departmentId:'PR',date:'2026-12-04',hours:2,title:'Vergrendelde regel',hoursSource:'manual-assignment',locked:true}
  ];},{reason:'inline-roster-fixture'}),PID);
  const target=cell(f,4);await expect(target).toHaveText('6');await target.click();await input(target).fill('10');
  await page.evaluate(pid=>CWS.setState(s=>{s.planningAssignments.push({id:'NEW',projectId:pid,departmentId:'PR',date:'2026-12-04',hours:3,title:'Nieuw van collega',hoursSource:'manual-assignment'});},{reason:'inline-concurrent-new-source'}),PID);await input(target).press('Enter');
  await expect(f.locator('[data-cap-inline-error]')).toContainText('gewijzigd');await expect(input(target)).toHaveValue('10');expect(await page.evaluate(()=>CWS.getState().planningAssignments.map(a=>[a.id,a.hours]))).toEqual([['EDIT',4],['FIXED',2],['NEW',3]]);await input(target).press('Escape');
  await expect(target).toHaveText('9');await target.click();await input(target).fill('12');await page.evaluate(()=>CWS.setState(s=>{s.planningAssignments.find(a=>a.id==='FIXED').hours=5;},{reason:'inline-concurrent-fixed-source'}));await input(target).press('Enter');
  await expect(f.locator('[data-cap-inline-error]')).toContainText('gewijzigd');await expect(input(target)).toHaveValue('12');expect(await page.evaluate(()=>CWS.getState().planningAssignments.map(a=>[a.id,a.hours]))).toEqual([['EDIT',4],['FIXED',5],['NEW',3]]);await expect(f.locator('#modalBack')).toBeHidden();await input(target).press('Escape');await expect(target).toHaveText('12');
});

test('an all-zero day with multiple tasks requires a visible inline source choice and updates only the selected task',async({page,request,baseURL})=>{
  await seed(request,baseURL,{secondZero:true});const f=await open(page,{mode:'day'}),target=cell(f,3),before=await days(page);await expect(target).toHaveText('');await target.click();await input(target).fill('5');await input(target).press('Enter');await expect(f.locator('[data-cap-inline-error]')).toBeVisible();expect(await days(page)).toEqual(before);
  await f.locator('[data-cap-inline-source]').selectOption({label:'Tweede aanvulling · Productie'});await input(target).fill('5');await input(target).press('Enter');await expect(target).toHaveText('5');expect((await taskDays(page,'ZERO2')).map(d=>d.hours)).toEqual([5]);expect((await taskDays(page,'ZERO')).map(d=>d.hours)).toEqual([0]);await expect(f.locator('#modalBack')).toBeHidden();
});

test('department planner inline edits change only their manual hours; Gantt, linked sources and other department hours remain protected on the server',async({page,request,baseURL})=>{
  await seed(request,baseURL,{roleSources:true});const headers={'X-CWS-Local-User-Email':'local-admin@cws.test',Origin:new URL(baseURL).origin};
  const account=await request.put('/api/users',{headers,data:{email:'inline-department@cws.test',displayName:'Inline afdelingsplanner',role:'afdelingsplanner',departmentIds:['PR'],active:true}});expect(account.ok(),await account.text()).toBe(true);
  await page.setExtraHTTPHeaders({'X-CWS-Local-User-Email':'inline-department@cws.test'});const f=await open(page,{mode:'day'});expect(await page.evaluate(()=>CWS.getCurrentUser().role)).toBe('afdelingsplanner');
  const protectedCell=cell(f,1);await protectedCell.click();await expect(input(protectedCell)).toBeDisabled();
  await test.step('a confirmed save redraws the read-only editor without closing it or losing Cancel focus',async()=>{
    const previousInput=await input(protectedCell).elementHandle(),cancel=f.locator('[data-cap-inline-cancel]');
    await expect(cancel).toBeFocused();await persist(page);
    await expect.poll(()=>previousInput.evaluate(el=>el.isConnected)).toBe(false);
    await expect(input(protectedCell)).toBeDisabled();await expect(cancel).toBeFocused();
    await previousInput.dispose();
  });
  await input(protectedCell).evaluate(el=>{el.disabled=false;el.value='999';});await input(protectedCell).press('Enter');expect((await taskDays(page,'T')).find(d=>d.date==='2026-12-01').hours).toBe(3.56);await f.locator('body').press('Escape');
  const mixed=cell(f,3);await expect(mixed).toHaveText('7,56');await edit(f,mixed,'9,56');await expect(mixed).toHaveText('9,56');expect(await page.evaluate(()=>CWS.getState().planningAssignments.find(a=>a.id==='OWN').hours)).toBe(6);expect(await page.evaluate(()=>CWS.getState().planningAssignments.find(a=>a.id==='LINKED').hours)).toBe(3.56);
  await f.locator('#deptSel').selectOption('MO');const other=cell(f,3);await other.click();await expect(input(other)).toBeDisabled();await f.locator('body').press('Escape');await persist(page);
  const remote=await(await request.get('/api/state?payload=raw-state',{headers})).json();expect(remote.planningAssignments.find(a=>a.id==='OWN').hours).toBe(6);expect(remote.planningAssignments.find(a=>a.id==='OTHER').hours).toBe(6);expect(remote.planningAssignments.find(a=>a.id==='LINKED').hours).toBe(3.56);expect(remote.ganttV2.byProject[PID].rows.find(r=>r.id==='T').manualHours).toBe(10.68);expect(remote.ganttV2.byProject[PID].rows.find(r=>r.id==='T').dailyHoursOverrides||{}).toEqual({});
});
