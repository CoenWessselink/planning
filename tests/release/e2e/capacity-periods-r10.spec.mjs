import { internalCompanyStorage } from '../helpers/internal-company.mjs';
import {test,expect} from '@playwright/test';
import { selectApp } from '../helpers/app-navigation.mjs';
import {DEFAULT_STATE_JSON} from '../../../functions/api/_shared.js';

const PID='period-r10',ANCHOR='2028-02-28';
const add=(date,days)=>new Date(Date.parse(date+'T00:00:00Z')+days*86400000).toISOString().slice(0,10);
const sum=values=>Math.round(values.reduce((total,value)=>total+value,0)*100)/100;
async function seed(request,baseURL,{large=false}={}){
  const headers={'X-CWS-Local-User-Email':'local-admin@cws.test',Origin:new URL(baseURL).origin},old=await request.get('/api/state?payload=raw-state',{headers});expect(old.ok()).toBe(true);
  const version=Number(old.headers()['x-cws-version']||0),state=JSON.parse(DEFAULT_STATE_JSON);
  state.settings.tables.departments=[{id:'PR',name:'Productie',active:true},{id:'MO',name:'Montage',active:true}];
  state.settings.tables.employees=[{id:'E',name:'Medewerker',dept:'PR',active:true,ma:8,di:8,wo:8,do:8,vr:8,za:0,zo:0}];state.settings.tables.calendar=[];
  state.settings.calendar={workweek:{1:true,2:true,3:true,4:true,5:true,6:false,7:false},overrides:{'2028-02-29':true}};
  state.projects={order:[],byId:{},deptHours:[]};state.ganttV2.byProject={};state.planningAssignments=[];state.capacity={availabilityOverrides:{}};
  if(large){
    for(let i=0;i<128;i++){
      const id='large-'+i,department=i%2?'MO':'PR';state.projects.order.push(id);state.projects.byId[id]={id,nr:String(1000+i),name:'Project '+i,status:'Ingepland',start:'30-11-2026'};
      state.projects.deptHours.push({id:'B'+i,projectId:id,deptId:department,hours:2000});
      state.ganttV2.byProject[id]={rows:[{id:'T',name:'Werk '+i,type:'task',department,hoursMode:'manual',manualHours:1040,hours:1040}],sched:{T:{start:'2026-11-30',end:'2027-05-30',explicitRange:true}},revisions:[]};
    }
  }else{
    state.projects.order=[PID,'done'];state.projects.byId={[PID]:{id:PID,nr:'R10',name:'Periode en grensuren',status:'Ingepland',start:'27-02-2028'},done:{id:'done',nr:'R10-GEREED',name:'Afgerond werk',status:'Gereed',start:'29-02-2028'}};
    state.projects.deptHours=[{id:'B-PR',projectId:PID,deptId:'PR',hours:50},{id:'B-MO',projectId:PID,deptId:'MO',hours:30},{id:'B-DONE',projectId:'done',deptId:'PR',hours:90}];
    const dailyHoursOverrides={'2028-02-27':10,'2028-02-28':1.11,'2028-02-29':2.22,'2028-03-01':3.33,'2028-03-02':4.44,'2028-03-03':20};
    state.ganttV2.byProject[PID]={rows:[{id:'T',name:'Productiewerk',type:'task',department:'PR',hoursMode:'manual',manualHours:41.1,hours:41.1,dailyHoursOverrides},{id:'M',name:'Montagewerk',type:'task',department:'MO',hoursMode:'manual',manualHours:18,hours:18,dailyHoursOverrides:Object.fromEntries(Object.keys(dailyHoursOverrides).map(day=>[day,3]))}],sched:{T:{start:'2028-02-27',end:'2028-03-03',explicitRange:true},M:{start:'2028-02-27',end:'2028-03-03',explicitRange:true}},revisions:[]};
    state.ganttV2.byProject.done={rows:[{id:'D',name:'Gereed werk',type:'task',department:'PR',hoursMode:'manual',manualHours:90,hours:90,dailyHoursOverrides:{'2028-02-29':90}}],sched:{D:{start:'2028-02-29',end:'2028-02-29',explicitRange:true}},revisions:[]};
  }
  const saved=await request.put('/api/state',{headers:{...headers,'X-CWS-Destructive-Intent':'import','X-CWS-Destructive-Confirm':String(version)},data:{baseVersion:version,state}});expect(saved.ok(),await saved.text()).toBe(true);
}
async function open(page,overrides={}){
  await page.clock.setFixedTime(new Date('2028-02-28T10:00:00Z'));
  await page.addInitScript(preferences=>{if(window.top!==window||sessionStorage.getItem('r10-capacity-initialized'))return;sessionStorage.setItem('cws.capacity.r02',JSON.stringify(preferences));sessionStorage.setItem('r10-capacity-initialized','1');},{mode:'day',anchor:ANCHOR,dayWeeks:2,weeks:8,months:6,range:'preset',dept:'PR',status:'Ingepland',open:{[PID]:true},showHeatmap:true,showProjects:true,showSummaries:true,compact:true,columnWidth:64,...overrides});
  await page.goto('/index.html?app=capaciteit',{waitUntil:'domcontentloaded'});await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');
  const f=page.frameLocator('#appFrame');await expect(f.locator('body')).toHaveAttribute('data-capacity-ready','true');await expect.poll(()=>page.evaluate(()=>CWS.storageStatus.liveReadiness?.lightweight===true)).toBe(true);return f;
}
const preferences=f=>f.locator('body').evaluate(()=>CWS_CapacityR02.getPreferences());
const model=f=>f.locator('body').evaluate(()=>{const m=CWS_CapacityR02.getModel();return {start:m.start,end:m.end,columns:m.columns.map(c=>({start:c.start,end:c.end})),plannedTotal:m.plannedTotal,projectTotals:m.projectTotals,availableTotal:m.availableTotal};});
const business=page=>page.evaluate(()=>JSON.stringify((({ui,...rest})=>rest)(CWS.getState())));
const taskDays=page=>page.evaluate(pid=>CWS.gantt.dailyEditSources(CWS.getState(),{projectId:pid,dept:'PR',start:'2028-02-27',end:'2028-03-03'}).filter(source=>source.taskId==='T').map(source=>({date:source.date,hours:source.hours})),PID);
const projectRow=f=>f.locator(`[data-row-id="project:${PID}"]`);
async function exactRange(f,start,end,count){
  await expect.poll(async()=>{const m=await model(f);return {start:m.start,end:m.end,count:m.columns.length};}).toEqual({start,end,count});
  const columns=(await model(f)).columns;await expect(f.locator('#headRow [data-period-start]')).toHaveCount(count);
  expect(await f.locator('#headRow [data-period-start]').evaluateAll(nodes=>nodes.map(node=>node.dataset.periodStart))).toEqual(columns.map(column=>column.start));
}
async function custom(f,start,end,{mobile=false}={}){
  await f.locator(mobile?'#capMobilePeriodPreset':'#periodPreset').selectOption('custom');await expect(f.locator('#customPeriod')).toBeVisible();
  await f.locator('#periodStart').fill(start);await f.locator('#periodEnd').fill(end);await f.locator('#applyPeriodBtn').click();await expect(f.locator('#periodError')).toBeHidden();
}
async function edit(target,value){await target.click();const input=target.locator('[data-cap-inline-hours]');await expect(input).toBeFocused();await input.fill(value);await input.press('Enter');}
async function persist(page){expect(await page.evaluate(()=>CWS.persistNow('r10-period-proof'))).toBe(true);await expect.poll(()=>page.evaluate(()=>CWS.storageStatus.unsynced)).toBe(false);}

test.use({storageState:internalCompanyStorage,viewport:{width:1440,height:960}});
test.beforeEach(async({request,baseURL})=>seed(request,baseURL));

test('all day and month presets keep exact headers and independent preferences through scale changes and reload',async({page})=>{
  const f=await open(page,{anchor:'2026-12-30'}),before=await business(page),writes=[];page.on('request',request=>{if(request.method()==='PUT'&&new URL(request.url()).pathname==='/api/state')writes.push(request.url());});
  expect(await f.locator('#periodPreset option').evaluateAll(nodes=>nodes.map(node=>node.value))).toEqual(['2','4','8','16','26','custom']);
  for(const weeks of [2,4,8,16,26]){
    await f.locator('#periodPreset').selectOption(String(weeks));await exactRange(f,'2026-12-30',add('2026-12-30',weeks*7-1),weeks*7);
    await expect(f.locator('#weekGroupRow [data-iso-week="2026-W53"]')).toHaveAttribute('colspan','5');
    expect(await f.locator('#weekGroupRow [data-iso-week]').evaluateAll(nodes=>nodes.reduce((total,node)=>total+node.colSpan,0))).toBe(weeks*7);
  }
  await f.locator('[data-cap-view="month"]').click();expect(await f.locator('#periodPreset option').evaluateAll(nodes=>nodes.map(node=>node.value))).toEqual(['2','4','6','12','custom']);
  for(const [months,end] of [[2,'2027-01-31'],[4,'2027-03-31'],[6,'2027-05-31'],[12,'2027-11-30']]){await f.locator('#periodPreset').selectOption(String(months));await exactRange(f,'2026-12-01',end,months);}
  await f.locator('[data-cap-view="week"]').click();await expect(f.locator('#periodPreset')).toHaveValue('8');
  await f.locator('[data-cap-view="day"]').click();await expect(f.locator('#periodPreset')).toHaveValue('26');
  await page.reload();await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');await exactRange(f,'2026-12-30','2027-06-29',182);await expect(f.locator('#periodPreset')).toHaveValue('26');
  await f.locator('[data-cap-view="month"]').click();await expect(f.locator('#periodPreset')).toHaveValue('12');expect((await preferences(f)).dayWeeks).toBe(26);
  expect(await business(page)).toBe(before);expect(writes).toEqual([]);
});

test('a partial leap-month range keeps hours and print dates exact across scales and inline edits cannot change out-of-range days',async({page},testInfo)=>{
  const f=await open(page),beforeDays=await taskDays(page),beforeBudget=await page.evaluate(()=>JSON.stringify(CWS.getState().projects.deptHours));
  await custom(f,'2028-02-28','2028-03-02');
  for(const [mode,count] of [['day',4],['week',1],['month',2]]){
    await f.locator(`[data-cap-view="${mode}"]`).click();await exactRange(f,'2028-02-28','2028-03-02',count);expect((await model(f)).plannedTotal).toBe(11.1);
    expect(sum(await projectRow(f).locator('[data-col]').evaluateAll(nodes=>nodes.map(node=>Number(node.dataset.value))))).toBe(11.1);
  }
  expect((await model(f)).columns).toEqual([{start:'2028-02-28',end:'2028-02-29'},{start:'2028-03-01',end:'2028-03-02'}]);
  await edit(projectRow(f).locator('[data-col="0"]'),'10');await expect(projectRow(f).locator('[data-col="0"]')).toHaveText('10');
  const afterDays=await taskDays(page);expect(sum(afterDays.filter(day=>day.date==='2028-02-28'||day.date==='2028-02-29').map(day=>day.hours))).toBe(10);
  expect(afterDays.filter(day=>day.date<'2028-02-28'||day.date>'2028-02-29')).toEqual(beforeDays.filter(day=>day.date<'2028-02-28'||day.date>'2028-02-29'));
  expect((await model(f)).plannedTotal).toBe(17.77);expect(await page.evaluate(()=>JSON.stringify(CWS.getState().projects.deptHours))).toBe(beforeBudget);
  const output=await f.locator('body').evaluate(()=>CWS_CapacityR02.getOutputRows());expect(output[0].slice(5)).toEqual(['februari (2028-02-28 t/m 2028-02-29)','maart (2028-03-01 t/m 2028-03-02)']);
  await f.locator('#printBtn').click();await expect(f.locator('#cwsPrint-range')).toHaveValue('current');const preview=f.frameLocator('#cwsPrintPreview');
  for(const [mode,starts] of [['day',['2028-02-28','2028-02-29','2028-03-01','2028-03-02']],['week',['2028-02-28']],['month',['2028-02-28','2028-03-01']]]){
    await f.locator('#cwsPrint-mode').selectOption(mode);await expect(f.locator('#cwsPrintConfirm')).toBeEnabled();await expect(preview.locator('.meta').first()).toContainText('28-02-2028 t/m 02-03-2028');
    expect(await preview.locator('.summary th[data-period-start]').evaluateAll(nodes=>[...new Set(nodes.map(node=>node.dataset.periodStart))])).toEqual(starts);
  }
  await page.screenshot({path:testInfo.outputPath('custom-leap-period-and-print.png')});await f.getByRole('button',{name:'Afdrukvoorbeeld sluiten',exact:true}).click();
  await persist(page);await page.reload();await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');await exactRange(f,'2028-02-28','2028-03-02',2);expect(await taskDays(page)).toEqual(afterDays);expect((await preferences(f)).range).toBe('custom');
});

test('invalid free periods and invalid inline drafts leave the last valid matrix and data intact; invalid stored dates recover safely',async({page})=>{
  const f=await open(page);await custom(f,'2028-02-28','2028-03-02');const before=await business(page),saved=await preferences(f);
  for(const [start,end] of [['2028-03-03','2028-03-02'],['2028-02-28',''],['2028-01-01',add('2028-01-01',1100)]]){
    await f.locator('#periodPreset').selectOption('custom');await f.locator('#periodStart').fill(start);await f.locator('#periodEnd').fill(end);await f.locator('#applyPeriodBtn').click();await expect(f.locator('#periodError')).toBeVisible();
    await exactRange(f,'2028-02-28','2028-03-02',4);expect(await preferences(f)).toEqual(saved);expect(await business(page)).toBe(before);
  }
  await f.locator('#cancelPeriodBtn').click();await exactRange(f,'2028-02-28','2028-03-02',4);
  const first=projectRow(f).locator('[data-col="0"]');await first.click();await first.locator('[data-cap-inline-hours]').fill('ongeldig');await f.locator('#nextBtn').click();
  await expect(f.locator('[data-cap-inline-error]')).toBeVisible();await expect(first.locator('[data-cap-inline-hours]')).toHaveValue('ongeldig');await exactRange(f,'2028-02-28','2028-03-02',4);expect(await business(page)).toBe(before);await first.locator('[data-cap-inline-hours]').press('Escape');
  await f.locator('body').evaluate(()=>{const value=CWS_CapacityR02.getPreferences();sessionStorage.setItem('cws.capacity.r02',JSON.stringify({...value,range:'custom',start:'2027-02-29',end:'2027-03-02',dayWeeks:26}));});
  await page.reload();await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');await expect(f.locator('body')).toHaveAttribute('data-capacity-ready','true');
  expect((await preferences(f)).range).toBe('preset');expect((await model(f)).columns).toHaveLength(182);await expect(f.locator('#notice')).not.toContainText('Capaciteit kon niet laden');expect(await business(page)).toBe(before);
});

test('custom navigation moves contiguous complete periods and Today preserves duration; mobile choices and module return retain the same preferences',async({page})=>{
  const f=await open(page),before=await business(page);await custom(f,'2026-12-30','2027-01-05');await exactRange(f,'2026-12-30','2027-01-05',7);
  await f.locator('#nextBtn').click();await exactRange(f,'2027-01-06','2027-01-12',7);await f.locator('#prevBtn').click();await exactRange(f,'2026-12-30','2027-01-05',7);
  await f.locator('#todayBtn').click();await exactRange(f,'2028-02-28','2028-03-05',7);
  await f.locator('[data-cap-view="week"]').click();await exactRange(f,'2028-02-28','2028-03-05',1);await f.locator('[data-cap-view="month"]').click();await exactRange(f,'2028-02-28','2028-03-05',2);
  await page.setViewportSize({width:390,height:844});await expect(f.locator('#capMobilePeriodPreset')).toHaveValue('custom');
  await f.locator('#capMobilePeriodPreset').selectOption('4');await exactRange(f,'2028-02-01','2028-05-31',4);
  await f.locator('[data-cap-mobile-view="day"]').click();await f.locator('#capMobilePeriodPreset').selectOption('16');await exactRange(f,'2028-02-28','2028-06-18',112);
  await custom(f,'2028-02-29','2028-02-29',{mobile:true});await exactRange(f,'2028-02-29','2028-02-29',1);await f.locator('#capMobileNext').click();await exactRange(f,'2028-03-01','2028-03-01',1);
  await page.setViewportSize({width:1440,height:960});const saved=await preferences(f);await selectApp(page, 'projecten');await expect(page.locator('#appFrame')).toHaveAttribute('data-loaded-app','projecten');await selectApp(page, 'capaciteit');await expect(page.locator('#appFrame')).toHaveAttribute('data-loaded-app','capaciteit');
  await exactRange(f,'2028-03-01','2028-03-01',1);expect(await preferences(f)).toEqual(saved);expect(saved.dayWeeks).toBe(16);expect(saved.months).toBe(4);expect(await business(page)).toBe(before);
});

test('top period capacity and need remain neutral and independent of whole-project budget edits',async({page},testInfo)=>{
  const f=await open(page),capacity=f.locator('#availablePill'),needed=f.locator('#plannedPill'),difference=f.locator('#remainingPill');
  await expect(capacity.locator('..').locator('span')).toHaveText('Capaciteit');await expect(needed.locator('..').locator('span')).toHaveText('Benodigd');
  await expect(capacity).toHaveText('72 u');await expect(needed).toHaveText('31,1 u');await expect(difference).toHaveText('40,9 u');
  await expect(projectRow(f).locator('[data-summary-available]')).toHaveText('50');await expect(projectRow(f).locator('[data-summary-planned]')).toHaveText('41,1');
  const neutral=await capacity.evaluate(node=>getComputedStyle(node).color);expect(neutral).not.toBe('rgb(23, 107, 232)');await expect(needed).toHaveCSS('color',neutral);
  for(const [budget,delta,kind] of [['41,1','0','zero'],['35','-6,1','negative'],['50','8,9','positive']]){
    await edit(projectRow(f).locator('[data-summary-available]'),budget);const projectDifference=projectRow(f).locator('[data-summary-remaining]');await expect(projectDifference).toHaveText(delta);
    await expect(capacity).toHaveText('72 u');await expect(needed).toHaveText('31,1 u');await expect(difference).toHaveText('40,9 u');await expect(capacity).toHaveCSS('color',neutral);await expect(needed).toHaveCSS('color',neutral);
    if(kind==='negative')await expect(projectDifference).toHaveClass(/bad/);else await expect(projectDifference).toHaveClass(/positive/);
    const [red,green]=await difference.evaluate(node=>getComputedStyle(node).color.match(/[\d.]+/g).map(Number));expect(green).toBeGreaterThan(red+40);
  }
  await page.screenshot({path:testInfo.outputPath('neutral-capacity-kpis-positive-difference.png')});await f.locator('#printBtn').click();await expect(f.locator('#cwsPrintStatus')).toContainText('Capaciteit 72 u · Benodigd 31,1 u · Verschil 40,9 u');
  const preview=f.frameLocator('#cwsPrintPreview');await expect(preview.locator('.summary')).toContainText(/Capaciteit/i);await expect(preview.locator('.details')).toContainText('Beschikbaar');
});

test('128 projects remain complete and editable at a 26-week day horizon, including the final week and horizontal header alignment',async({page,request,baseURL},testInfo)=>{
  // End-to-end budget includes 23,296 cells, an edit, redraw and screenshot.
  test.setTimeout(120_000);
  await seed(request,baseURL,{large:true});const errors=[];page.on('pageerror',error=>errors.push(error.message));const f=await open(page,{anchor:'2026-11-30',dept:'',open:{}});
  const started=Date.now();await f.locator('#periodPreset').selectOption('26');await exactRange(f,'2026-11-30','2027-05-30',182);const renderMs=Date.now()-started;
  const wrap=f.locator('#matrixWrap'),table=f.locator('#matrix');
  await expect(table).toHaveAttribute('data-windowed','');
  expect(await table.evaluate(()=>{
    const projects=CWS_CapacityR02.getRows().filter(row=>row.kind==='project');
    const csv=CWS_CapacityR02.getOutputRows();
    return [projects.length,projects.reduce((n,row)=>n+row.values.length,0),csv.at(-1).length,csv.at(-1)[0]];
  })).toEqual([128,128*182,187,'1127 · Project 127']);
  expect(await f.locator('#bodyRows tr.project-row').count()).toBeLessThan(64);
  expect(await f.locator('#bodyRows tr.project-row [data-col]').count()).toBeLessThan(2500);
  await expect(f.locator('[data-row-id="project:large-0"] [data-col="0"]')).toBeVisible();
  await wrap.evaluate(el=>{el.scrollLeft=el.scrollWidth;});
  expect(await f.locator('#weekGroupRow [data-iso-week]').evaluateAll(nodes=>nodes.reduce((total,node)=>total+node.colSpan,0))).toBe(182);
  const target=f.locator('[data-row-id="project:large-0"] [data-col="179"]'),old=Number(await target.getAttribute('data-value'));
  await target.scrollIntoViewIfNeeded();const aligned=await target.evaluate(node=>{const cell=node.getBoundingClientRect(),header=document.querySelectorAll('#headRow [data-period-start]')[179].getBoundingClientRect();return Math.abs(cell.left-header.left);});expect(aligned).toBeLessThan(1);
  await edit(target,String(old+1));await expect(target).toHaveAttribute('data-value',String(old+1));await expect(f.locator('#modalBack')).toBeHidden();
  await expect(f.locator('#headRow [data-period-start]').last()).toHaveAttribute('data-period-start','2027-05-30');
  await wrap.evaluate(el=>{el.scrollTop=el.scrollHeight;});
  const last=f.locator('[data-row-id="project:large-127"] [data-col="181"]');
  await expect(last).toHaveAttribute('data-value','0');await expect(last).toBeInViewport();
  await wrap.evaluate(el=>{el.scrollLeft=0;el.scrollTop=0;});
  await expect(f.locator('[data-row-id="project:large-0"] [data-col="0"]')).toBeInViewport();
  await wrap.evaluate(el=>{el.scrollLeft=el.scrollWidth;});
  await expect(target).toHaveAttribute('data-value',String(old+1));
  await target.click();const editor=target.locator('[data-cap-inline-hours]');
  await editor.fill('7,5');
  await wrap.evaluate(el=>{el.scrollTop=el.scrollHeight;el.scrollLeft=0;});
  await expect(f.locator('[data-row-id="project:large-127"] [data-col="0"]')).toBeVisible();
  await expect(editor).toHaveValue('7,5');await expect(editor).toBeFocused();
  await wrap.evaluate(el=>{el.scrollTop=0;el.scrollLeft=el.scrollWidth;});
  await expect(target).toBeInViewport();await editor.press('Escape');
  await expect(target).toHaveAttribute('data-value',String(old+1));
  await page.setViewportSize({width:390,height:844});
  await expect(f.locator('body')).toHaveAttribute('data-cws-viewport','mobile-small');
  await wrap.evaluate(el=>{el.scrollLeft=el.scrollWidth;el.scrollTop=el.scrollHeight;});
  await expect(last).toBeInViewport();
  await testInfo.attach('capacity-128-projects-182-days.json',{body:JSON.stringify({projects:128,days:182,projectDateCells:128*182,renderMs,editedDate:'2027-05-28',old,new:old+1}),contentType:'application/json'});
  await page.screenshot({path:testInfo.outputPath('capacity-128-projects-final-week.png')});expect(errors).toEqual([]);
});
