import { internalCompanyStorage } from '../helpers/internal-company.mjs';
import { test, expect } from '@playwright/test';
import { selectApp } from '../helpers/app-navigation.mjs';
import { DEFAULT_STATE_JSON } from '../../../functions/api/_shared.js';
const ANCHOR='2026-11-30';
test.use({storageState:internalCompanyStorage,viewport:{width:1440,height:900}});
async function seed(request,baseURL){
  const headers={'X-CWS-Local-User-Email':'local-admin@cws.test',Origin:new URL(baseURL).origin},old=await request.get('/api/state?payload=raw-state',{headers}),version=Number(old.headers()['x-cws-version']||0),s=JSON.parse(DEFAULT_STATE_JSON);
  s.settings.tables.departments=['Productie','Montage','Engineering'].map(name=>({id:name,name,active:true}));
  s.settings.tables.employees=[{id:'prod',name:'Productiemedewerker',dept:'Productie',active:true,ma:8,di:8,wo:8,do:8,vr:8,za:0,zo:0},{id:'mont',name:'Monteur',dept:'Montage',active:true,ma:4,di:4,wo:4,do:4,vr:4,za:0,zo:0}];
  s.projects.order=['p1'];s.projects.byId={p1:{id:'p1',nr:'R07-CAP',name:'Capaciteit broncontrole',status:'Ingepland',start:'30-11-2026'}};s.projects.deptHours=[{projectId:'p1',deptId:'Productie',hours:240},{projectId:'p1',deptId:'Montage',hours:20}];
  s.ganttV2.byProject={p1:{rows:[{id:'t1',name:'Productie staal',type:'task',department:'Productie',hoursMode:'manual',manualHours:250,hours:250},{id:'t2',name:'Montage staal',type:'task',department:'Montage',hoursMode:'manual',manualHours:10,hours:10},{id:'t0',name:'Nog geen uren',type:'task',department:'Productie',hoursMode:'manual',manualHours:0,hours:0}],sched:{t1:{start:'2026-11-30',end:'2026-12-01',explicitRange:true},t2:{start:'2026-12-01',end:'2026-12-01',explicitRange:true},t0:{start:'2026-12-02',end:'2026-12-02',explicitRange:true}},revisions:[]}};
  const saved=await request.put('/api/state',{headers:{...headers,'X-CWS-Destructive-Intent':'import','X-CWS-Destructive-Confirm':String(version)},data:{baseVersion:version,state:s}});expect(saved.ok(),await saved.text()).toBe(true);
}
async function open(page){
  await page.addInitScript(anchor=>{if(window.top!==window)return;sessionStorage.setItem('cws.capacity.r02',JSON.stringify({mode:'week',anchor,weeks:6,status:'Alle',dept:'',open:{p1:true},departmentsOpen:{},showHeatmap:true,showProjects:true,showSummaries:true,compact:true,columnWidth:88}));},ANCHOR);
  await page.goto('/index.html?app=capaciteit',{waitUntil:'domcontentloaded'});await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');await expect(page.frameLocator('#appFrame').locator('body')).toHaveAttribute('data-capacity-ready','true');return page.frames().find(f=>f.url().includes('laag5_capaciteit.html'));
}
async function bulk(frame,selector,action='Daguren wijzigen'){await frame.locator(selector).click({button:'right'});await frame.locator('#contextMenu').getByRole('menuitem',{name:action,exact:true}).click();}
async function persist(page){const result=await page.evaluate(async()=>({ok:await CWS.persistNow('capacity-r07-check'),error:CWS.storageStatus.lastError,code:CWS.storageStatus.lastErrorCode,version:CWS.storageStatus.remoteVersion}));expect(result.ok,JSON.stringify(result)).toBe(true);await expect.poll(()=>page.evaluate(()=>CWS.storageStatus.unsynced)).toBe(false);}
async function clippedSummaryHeaderText(frame){
  return frame.locator('#headRow :is(.available-column,.total-column,.remaining-column)').evaluateAll(headers=>headers.flatMap(header=>{
    const clipped=[],walker=document.createTreeWalker(header,NodeFilter.SHOW_TEXT);
    for(let text=walker.nextNode();text;text=walker.nextNode()){
      if(!text.textContent.trim())continue;
      const range=document.createRange();range.selectNodeContents(text);
      for(const rect of range.getClientRects()){
        // Text ranges expose glyphs hidden by ellipsis; the cell's scrollWidth
        // alone misses clipping inside a nested label or subtitle.
        for(let parent=text.parentElement;parent;parent=parent.parentElement){
          const box=parent.getBoundingClientRect(),style=getComputedStyle(parent),isHeader=parent===header;
          const left=box.left+parseFloat(style.borderLeftWidth)+(isHeader?parseFloat(style.paddingLeft):0),right=box.right-parseFloat(style.borderRightWidth)-(isHeader?parseFloat(style.paddingRight):0);
          if((isHeader||style.overflowX!=='visible')&&(rect.left<left-1||rect.right>right+1))clipped.push({text:text.textContent.trim(),column:header.className,available:right-left,textWidth:rect.width});
          if(isHeader)break;
        }
      }
    }
    return clipped;
  }));
}
test.beforeEach(async({request,baseURL})=>seed(request,baseURL));
test('all capacity summaries precede projects and stay neutral while the difference row keeps signed colours and totals',async({page},testInfo)=>{
  const errors=[];page.on('pageerror',e=>errors.push(String(e)));const f=await open(page);
  const order=await f.locator('#bodyRows tr').evaluateAll(rows=>rows.map(r=>r.dataset.rowId)),firstProject=order.indexOf('project:p1');expect(firstProject).toBeGreaterThan(0);expect(order.slice(firstProject).every(id=>id.startsWith('project'))).toBe(true);
  const prod=f.locator('[data-row-id="department:Productie"]');await expect(prod.locator('[data-summary-available]')).toHaveAttribute('data-summary-available','240');await expect(prod.locator('[data-summary-planned]')).toHaveAttribute('data-summary-planned','250');await expect(prod.locator('[data-summary-remaining]')).toHaveText('-10');await expect(prod.locator('[data-summary-remaining]')).not.toHaveClass(/bad|positive/);
  for(const id of ['total','department:Productie','department:Montage','department:Engineering']){
    const row=f.locator('[data-row-id="'+id+'"]');await expect(row.locator('[data-summary-remaining]')).not.toHaveClass(/bad|positive/);
    const styles=await row.locator('td').evaluateAll(cells=>cells.map(cell=>{const s=getComputedStyle(cell);return {background:s.backgroundColor,color:s.color,bold:Number(s.fontWeight)>=700};}));expect(styles.every(s=>s.background==='rgb(255, 255, 255)'&&s.color==='rgb(20, 43, 68)'&&s.bold),id+' stays neutral').toBe(true);
  }
  const difference=f.locator('[data-capacity-metric=difference]');await expect(difference.locator('.capacity-negative').first()).toBeVisible();await expect(difference.locator('.capacity-positive').first()).toBeVisible();expect(await difference.locator('.capacity-negative').first().evaluate(el=>getComputedStyle(el).color)).not.toBe(await difference.locator('.capacity-positive').first().evaluate(el=>getComputedStyle(el).color));
  await expect(f.locator('[data-row-id="project:p1"] [data-summary-available]')).toHaveText('260');
  for(const width of [1440,1280,1024]){
    await page.setViewportSize({width,height:900});await f.evaluate(()=>document.fonts.ready);
    expect(await clippedSummaryHeaderText(f),`Complete summary headings at ${width}px`).toEqual([]);
    const visibleGrid=await f.locator('#matrixWrap').evaluate(wrap=>wrap.clientWidth-(document.querySelector('#headRow .remaining-column').getBoundingClientRect().right-wrap.getBoundingClientRect().left));
    const visiblePeriods=width>=1280?4:3;expect(visibleGrid,`At least ${visiblePeriods} full period columns beside frozen totals at ${width}px`).toBeGreaterThanOrEqual(visiblePeriods*88);
    await page.screenshot({path:testInfo.outputPath(`capacity-r07-headings-${width}.png`)});
  }
  await page.setViewportSize({width:1440,height:900});
  const before=await f.evaluate(()=>({planned:CWS_CapacityR02.getModel().requiredTotal(),available:CWS_CapacityR02.getModel().budgetTotal()}));await f.locator('#viewMenuBtn').click();await f.locator('#columnWidth').selectOption('144');expect(await f.evaluate(()=>({planned:CWS_CapacityR02.getModel().requiredTotal(),available:CWS_CapacityR02.getModel().budgetTotal()}))).toEqual(before);
  const left=await prod.locator('[data-summary-remaining]').evaluate(el=>el.getBoundingClientRect().left);await f.locator('#matrixWrap').evaluate(el=>{el.scrollLeft=450;});expect(Math.abs(await prod.locator('[data-summary-remaining]').evaluate(el=>el.getBoundingClientRect().left)-left)).toBeLessThan(1);
  await page.screenshot({path:testInfo.outputPath('capacity-r07-summaries.png')});expect(errors).toEqual([]);
});
test('daily source hours accept Dutch decimals and zero, preserve other days and budget, and persist into Gantt',async({page})=>{
  const f=await open(page),budgetBefore=await page.evaluate(()=>JSON.stringify(CWS.getState().projects.deptHours));
  await bulk(f,'[data-row-id="projectDept:p1|Productie"] [data-summary-planned]');await expect(f.locator('#modalTitle')).toHaveText('Daguren wijzigen');await expect(f.locator('#modalBody')).toContainText('uren op andere dagen blijven gelijk');
  await f.getByLabel('Uren Productie staal op 2026-11-30',{exact:true}).fill('12,5');await f.getByLabel('Uren Nog geen uren op 2026-12-02',{exact:true}).fill('0');await f.locator('#modalOk').click();await expect(f.locator('#modalBack')).toBeHidden();await expect(f.locator('#plannedPill')).toHaveText('147,5 u');
  const inspect=()=>page.evaluate(()=>{const state=CWS.getState();return {days:CWS.gantt.dailyEditSources(state,{projectId:'p1',start:'2026-11-30',end:'2026-12-02'}).filter(s=>s.taskId==='t1').map(s=>({date:s.date,hours:s.hours})),effective:CWS.gantt.taskHoursTotals(state,{projectId:'p1'}).t1,base:state.ganttV2.byProject.p1.rows.find(r=>r.id==='t1').manualHours,overrides:state.ganttV2.byProject.p1.rows.find(r=>r.id==='t1').dailyHoursOverrides};});
  expect(await inspect()).toMatchObject({days:[{date:'2026-11-30',hours:12.5},{date:'2026-12-01',hours:125}],effective:137.5,base:250,overrides:{'2026-11-30':12.5}});
  expect(await page.evaluate(()=>{const state=CWS.getState();CWS_StateConflict.project(state);return state.auditLog.findLast(row=>row.action==='capacity_planned_day_hours_edit').meta.sources;})).toEqual([{type:'task',projectId:'p1',date:'2026-11-30',taskId:'t1',hours:12.5}]);
  expect(await page.evaluate(()=>JSON.stringify(CWS.getState().projects.deptHours))).toBe(budgetBefore);await persist(page);await page.reload();await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');const next=page.frameLocator('#appFrame');await expect(next.locator('#plannedPill')).toHaveText('147,5 u');expect((await inspect()).days).toEqual([{date:'2026-11-30',hours:12.5},{date:'2026-12-01',hours:125}]);
  await bulk(next,'[data-row-id="projectDept:p1|Productie"] [data-summary-planned]');await next.getByLabel('Uren Productie staal op 2026-11-30',{exact:true}).fill('0');await next.locator('#modalOk').click();await expect(next.locator('#plannedPill')).toHaveText('135 u');
  await selectApp(page, 'gantt');await expect(page.locator('#appFrame')).toHaveAttribute('data-loaded-app','gantt');const gantt=page.frameLocator('#appFrame');await expect(gantt.locator('#tableRows tr[data-id="t1"] [data-k="hours"]')).toHaveValue('125');
  expect(await page.evaluate(()=>CWS.getState().ganttV2.byProject.p1.rows.find(r=>r.id==='t1').manualHours)).toBe(250);expect(await page.evaluate(()=>JSON.stringify(CWS.getState().projects.deptHours))).toBe(budgetBefore);
});
test('project budget edits cancel or save canonically; concurrent task changes reject the entire daily batch',async({page})=>{
  const f=await open(page),before=await page.evaluate(()=>JSON.stringify(CWS.getState().projects.deptHours));
  await bulk(f,'[data-row-id="department:Productie"] [data-edit-available]','Projectbudget wijzigen');await expect(f.locator('#modalTitle')).toHaveText('Projectbudget wijzigen');await f.locator('[data-budget-hours]').fill('244,5');await f.locator('#modalCancel').click();expect(await page.evaluate(()=>JSON.stringify(CWS.getState().projects.deptHours))).toBe(before);
  await bulk(f,'[data-row-id="department:Productie"] [data-edit-available]','Projectbudget wijzigen');await f.locator('[data-budget-hours]').fill('244,5');await f.locator('#modalOk').click();await expect(f.locator('[data-row-id="department:Productie"] [data-summary-available]')).toHaveAttribute('data-summary-available','244.5');await expect(f.locator('#plannedPill')).toHaveText('260 u');await persist(page);
  expect(await page.evaluate(()=>CWS.getState().projects.deptHours.find(r=>r.projectId==='p1'&&r.deptId==='Productie').hours)).toBe(244.5);
  await bulk(f,'[data-row-id="projectDept:p1|Productie"] [data-edit-planned]');await f.getByLabel('Uren Productie staal op 2026-11-30',{exact:true}).fill('50');await f.getByLabel('Uren Nog geen uren op 2026-12-02',{exact:true}).fill('5');
  await page.evaluate(()=>CWS.setState(s=>{s.ganttV2.byProject.p1.rows.find(r=>r.id==='t1').name='Gewijzigd door collega';},{reason:'concurrent-capacity-check'}));await f.locator('#modalOk').click();await expect(f.locator('#demandEditError')).toContainText('ondertussen gewijzigd');
  expect(await page.evaluate(()=>CWS.gantt.dailyEditSources(CWS.getState(),{projectId:'p1',start:'2026-12-02',end:'2026-12-02'}).find(s=>s.taskId==='t0').hours)).toBe(0);expect(await page.evaluate(()=>CWS.getState().ganttV2.byProject.p1.rows.find(r=>r.id==='t1').dailyHoursOverrides||{})).toEqual({});await f.locator('#modalCancel').click();
});
test('department planner can change own manual assignment hours while Gantt, moved sources and other departments stay read only',async({page,request,baseURL})=>{
  await open(page);
  await page.evaluate(()=>CWS.setState(s=>{s.planningAssignments=[
    {id:'manual-own',projectId:'p1',departmentId:'Productie',date:'2026-12-03',hours:4,title:'Handmatige productie',hoursSource:'manual-assignment'},
    {id:'manual-other',projectId:'p1',departmentId:'Montage',date:'2026-12-03',hours:6,title:'Handmatige montage',hoursSource:'manual-assignment'},
    {id:'moved-source',projectId:'p1',ganttTaskId:'t1',departmentId:'Productie',date:'2026-12-03',hours:125,title:'Verplaatste productie',hoursSource:'gantt-override',sourceAssignmentId:'gantt_2026-11-30_Productie_p1_t1',sourceDate:'2026-11-30',sourceDepartmentId:'Productie',sourceProjectId:'p1',sourceTaskId:'t1',sourceHours:125}
  ];},{reason:'capacity-role-fixture'}));await persist(page);
  const headers={'X-CWS-Local-User-Email':'local-admin@cws.test',Origin:new URL(baseURL).origin},account=await request.put('/api/users',{headers,data:{email:'capacity-department@cws.test',displayName:'Capaciteit afdelingsplanner',role:'afdelingsplanner',departmentIds:['Productie'],active:true}});expect(account.ok(),await account.text()).toBe(true);
  await page.setExtraHTTPHeaders({'X-CWS-Local-User-Email':'capacity-department@cws.test'});await page.reload();await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');expect(await page.evaluate(()=>CWS.getCurrentUser().role)).toBe('afdelingsplanner');
  const f=page.frameLocator('#appFrame');await expect(f.locator('body')).toHaveAttribute('data-capacity-ready','true');await bulk(f,'[data-row-id="total"] [data-summary-planned]');await expect(f.locator('[data-demand-role-policy]')).toContainText('Gantt-taken en gekoppelde bronuren zijn alleen leesbaar');
  await expect(f.getByLabel('Uren Productie staal op 2026-12-01',{exact:true})).toBeDisabled();await expect(f.getByLabel('Uren Verplaatste productie op 2026-12-03',{exact:true})).toBeDisabled();await expect(f.getByLabel('Uren Handmatige montage op 2026-12-03',{exact:true})).toBeDisabled();await expect(f.getByLabel('Uren Handmatige productie op 2026-12-03',{exact:true})).toBeEnabled();
  await f.getByLabel('Uren Handmatige productie op 2026-12-03',{exact:true}).fill('6,5');await f.locator('#modalOk').click();const saved=await page.evaluate(async()=>({ok:await CWS.persistNow('capacity-scoped-hours'),error:CWS.storageStatus.lastError}));expect(saved.ok,JSON.stringify(saved)).toBe(true);
  const remote=await(await request.get('/api/state?payload=raw-state',{headers})).json();expect(remote.planningAssignments.find(a=>a.id==='manual-own').hours).toBe(6.5);expect(remote.planningAssignments.find(a=>a.id==='moved-source').hours).toBe(125);expect(remote.ganttV2.byProject.p1.rows.find(r=>r.id==='t1').manualHours).toBe(250);
  await bulk(f,'[data-row-id="total"] [data-summary-planned]');const protectedHours=f.getByLabel('Uren Productie staal op 2026-12-01',{exact:true});await protectedHours.evaluate(el=>{el.disabled=false;el.value='999';});await f.locator('#modalOk').click();await expect(f.locator('#demandEditError')).toContainText('Uw rol mag deze bronuren niet wijzigen');expect(await page.evaluate(()=>CWS.getState().ganttV2.byProject.p1.rows.find(r=>r.id==='t1').manualHours)).toBe(250);await f.locator('#modalCancel').click();
});
