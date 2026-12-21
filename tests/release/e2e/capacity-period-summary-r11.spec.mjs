import { internalCompanyStorage } from '../helpers/internal-company.mjs';
import {test,expect} from '@playwright/test';
import {readFile} from 'node:fs/promises';
import {DEFAULT_STATE_JSON} from '../../../functions/api/_shared.js';

const PID='summary-r11',START='2027-01-04',END='2027-01-10';
const values={'2027-01-04':150,'2027-01-05':160,'2027-01-06':140,'2027-01-07':170,'2027-01-08':157.57,'2027-01-11':222.43};
async function seed(request,baseURL,{calendar=false}={}){
  const headers={'X-CWS-Local-User-Email':'local-admin@cws.test',Origin:new URL(baseURL).origin},old=await request.get('/api/state?payload=raw-state',{headers});expect(old.ok()).toBe(true);
  const version=Number(old.headers()['x-cws-version']||0),s=JSON.parse(DEFAULT_STATE_JSON);
  s.settings.tables.departments=[{id:'PR',name:'Productie',active:true},{id:'MO',name:'Montage',active:true}];
  s.settings.tables.employees=[...Array.from({length:16},(_,i)=>({id:'E'+i,name:'Productie '+i,dept:'PR',active:true,ma:8,di:8,wo:8,do:8,vr:8,za:0,zo:0})),{id:'INACTIVE',name:'Niet actief',dept:'PR',active:false,ma:100,di:100,wo:100,do:100,vr:100},{id:'M',name:'Monteur',dept:'MO',active:true,ma:8,di:8,wo:8,do:8,vr:8,za:0,zo:0}];
  s.settings.tables.calendar=[];s.settings.calendar={workweek:{1:true,2:true,3:true,4:true,5:true,6:false,7:false},overrides:calendar?{'2027-01-08':true}:{}};
  s.capacity={availabilityOverrides:calendar?{PR:{'2027-01-06':{hours:64}}}:{}};
  s.projects.order=[PID,'done'];s.projects.byId={[PID]:{id:PID,nr:'R11',name:'Productie per periode',status:'Ingepland',start:'04-01-2027'},done:{id:'done',nr:'R11-GEREED',name:'Afgerond werk',status:'Gereed',start:'04-01-2027'}};
  s.projects.deptHours=[{id:'BP',projectId:PID,deptId:'PR',hours:2000},{id:'BM',projectId:PID,deptId:'MO',hours:40},{id:'BD',projectId:'done',deptId:'PR',hours:500}];
  s.ganttV2.byProject={[PID]:{rows:[{id:'T',name:'Productiewerk',type:'task',department:'PR',hoursMode:'manual',manualHours:1000,hours:1000,dailyHoursOverrides:values},{id:'M',name:'Montagewerk',type:'task',department:'MO',hoursMode:'manual',manualHours:12,hours:12}],sched:{T:{start:START,end:'2027-01-11',explicitRange:true},M:{start:START,end:START,explicitRange:true}},revisions:[]},done:{rows:[{id:'D',name:'Gereed werk',type:'task',department:'PR',hoursMode:'manual',manualHours:100,hours:100}],sched:{D:{start:START,end:START,explicitRange:true}},revisions:[]}};
  s.planningAssignments=[];
  const saved=await request.put('/api/state',{headers:{...headers,'X-CWS-Destructive-Intent':'import','X-CWS-Destructive-Confirm':String(version)},data:{baseVersion:version,state:s}});expect(saved.ok(),await saved.text()).toBe(true);
}
async function setAppearance(page,frame,theme){
  await page.locator('[data-account-menu]').click();
  await page.locator('[data-account-action=appearance]').click();
  await page.locator('[data-account-preference=theme]').selectOption(theme);
  await page.locator('.r02-account-preferences').locator('..').locator('..').getByRole('button',{name:'Opslaan',exact:true}).click();
  await expect(page.locator('.r02-account-preferences')).toHaveCount(0);
  await expect(frame.locator('html')).toHaveAttribute('data-theme',theme);
}
async function open(page,{custom=false,...overrides}={}){
  await page.clock.setFixedTime(new Date('2027-01-04T10:00:00Z'));
  await page.addInitScript(preferences=>{if(window.top!==window||sessionStorage.getItem('r11-initialized'))return;sessionStorage.setItem('cws.capacity.r02',JSON.stringify(preferences));sessionStorage.setItem('r11-initialized','1');},{mode:'week',anchor:'2026-11-30',weeks:8,dayWeeks:2,months:6,range:custom?'custom':'preset',...(custom?{start:START,end:END}:{}),dept:'PR',status:'Ingepland',open:{[PID]:true},showHeatmap:true,showProjects:true,showSummaries:true,compact:true,columnWidth:88,...overrides});
  await page.goto('/index.html?app=capaciteit',{waitUntil:'domcontentloaded'});await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');
  const f=page.frameLocator('#appFrame');await expect(f.locator('body')).toHaveAttribute('data-capacity-ready','true');await expect.poll(()=>page.evaluate(()=>CWS.storageStatus.liveReadiness?.lightweight===true)).toBe(true);
  // Account preferences survive state imports. Choose the theme explicitly so
  // this fixture still exercises the approved white totals after a dark test.
  await setAppearance(page,f,'light');
  return f;
}
const summary=(f,metric)=>f.locator(`#capacitySummaryRows [data-capacity-metric="${metric}"]`);
const summaryCell=(f,metric,date)=>summary(f,metric).locator(`[data-period-start="${date}"]`);
const row=f=>f.locator(`[data-row-id="project:${PID}"]`);
const business=page=>page.evaluate(()=>JSON.stringify((({ui,...rest})=>rest)(CWS.getState())));
const budget=page=>page.evaluate(()=>JSON.stringify(CWS.getState().projects.deptHours));
const taskDays=page=>page.evaluate(pid=>CWS.gantt.dailyEditSources(CWS.getState(),{projectId:pid,dept:'PR',start:'2027-01-04',end:'2027-01-11'}).filter(source=>source.taskId==='T').map(source=>({date:source.date,hours:source.hours})),PID);
async function metrics(f,capacity,needed,difference){await expect(f.locator('#availablePill')).toHaveText(capacity+' u');await expect(f.locator('#plannedPill')).toHaveText(needed+' u');await expect(f.locator('#remainingPill')).toHaveText(difference+' u');}
async function custom(f,start,end){await f.locator('#periodPreset').selectOption('custom');await f.locator('#periodStart').fill(start);await f.locator('#periodEnd').fill(end);await f.locator('#applyPeriodBtn').click();await expect(f.locator('#periodError')).toBeHidden();}
async function closePrint(f){await f.getByRole('button',{name:'Afdrukvoorbeeld sluiten',exact:true}).click();await expect(f.locator('#cwsPrintDialog')).toHaveCount(0);}

test.use({storageState:internalCompanyStorage,viewport:{width:1440,height:960}});

test('weekly top rows show 640 capacity,777.57 needed and −137.57 while whole-range KPIs and project budgets have explicit separate scopes',async({page,request,baseURL},testInfo)=>{
  await seed(request,baseURL);const f=await open(page),before=await business(page);
  await expect(f.locator('#capacitySummaryRows tr')).toHaveCount(3);await expect(f.locator('#capacityKpiScope')).toContainText('Totaal gekozen periode');await metrics(f,'5.120','1.000','4.120');
  for(const [metric,value,text]of [['capacity',640,'640'],['needed',777.57,'777,57'],['difference',-137.57,'-137,57']]){const cell=summaryCell(f,metric,START);await expect(cell).toHaveAttribute('data-value',String(value));await expect(cell).toHaveText(text);await expect(cell.getByRole('button')).toHaveCount(0);}
  expect(await summaryCell(f,'capacity',START).evaluate(node=>getComputedStyle(node).color)).toBe(await summaryCell(f,'needed',START).evaluate(node=>getComputedStyle(node).color));
  await expect(summary(f,'difference').locator('strong')).toHaveText('Capaciteitsverschil');
  await expect(f.locator('#remainingPill').locator('..')).toContainText('Capaciteitsverschil');
  const totals=await f.locator('#bodyRows tr.total-row td,#bodyRows tr.department-title td').evaluateAll(nodes=>nodes.map(node=>{const style=getComputedStyle(node);return{background:style.backgroundColor,color:style.color,weight:style.fontWeight};}));
  expect(totals.length).toBeGreaterThan(5);for(const style of totals)expect(style).toEqual({background:'rgb(255, 255, 255)',color:'rgb(20, 43, 68)',weight:'700'});

  const rgb=await summaryCell(f,'difference',START).evaluate(node=>getComputedStyle(node).color.match(/[\d.]+/g).map(Number));expect(rgb[0]).toBeGreaterThan(rgb[1]+40);
  await expect(row(f).locator('[data-summary-available]')).toHaveText('2.000');await expect(row(f).locator('[data-summary-planned]')).toHaveText('1.000');
  expect(await f.locator('#matrix').evaluate(table=>[...table.tBodies].map(body=>body.id).indexOf('capacitySummaryRows')<[...table.tBodies].map(body=>body.id).indexOf('bodyRows'))).toBe(true);
  const downloadPromise=page.waitForEvent('download');await f.locator('#exportBtn').click();const download=await downloadPromise,text=await readFile(await download.path(),'utf8');expect(text.indexOf('Capaciteit')).toBeLessThan(text.indexOf('Project / afdeling'));expect(text).toContain('777.57');expect(text).toContain('-137.57');expect(text).toContain('Beschikbaar (projectbudget)');
  await f.locator('#printBtn').click();const preview=f.frameLocator('#cwsPrintPreview');
  for(const [metric,value]of [['capacity',640],['needed',777.57],['difference',-137.57]])await expect(preview.locator(`.summary tr[data-capacity-metric="${metric}"][data-summary-department="PRODUCTIE"] [data-period-start="${START}"]`)).toHaveAttribute('data-value',String(value));
  await expect(f.locator('#cwsPrintStatus')).toContainText('Capaciteit 5.120 u · Benodigd 1.000 u · Verschil 4.120 u');await expect(preview.locator('.details')).toContainText('2.000');await closePrint(f);
  await f.locator('#deptSel').selectOption('MO');await metrics(f,'320','12','308');await f.locator('#deptSel').selectOption('');await metrics(f,'5.440','1.012','4.428');await f.locator('#statusSel').selectOption('In te plannen');await metrics(f,'5.440','0','5.440');
  expect(await business(page)).toBe(before);await page.screenshot({path:testInfo.outputPath('capacity-period-summary-week.png')});
});

test('working calendars, overrides, exact date boundaries, grouping and mobile use the same period capacity without mutating project hours',async({page,request,baseURL},testInfo)=>{
  await seed(request,baseURL,{calendar:true});const f=await open(page,{custom:true}),before=await business(page);await metrics(f,'448','777,57','-329,57');
  await f.locator('[data-cap-view="day"]').click();
  const closedTotals=f.locator('#bodyRows :is(tr.total-row,tr.department-title) td.nonworking');
  await expect(closedTotals.first()).toBeVisible();
  expect(await closedTotals.evaluateAll(cells=>cells.every(c=>getComputedStyle(c).backgroundColor==='rgb(255, 255, 255)'))).toBe(true);
  await expect(f.locator('#headRow .nonworking').first()).not.toHaveCSS('background-color','rgb(255, 255, 255)');
  await custom(f,'2027-01-05','2027-01-07');
  for(const mode of ['day','week','month']){
    await f.locator(`[data-cap-view="${mode}"]`).click();await metrics(f,'320','470','-150');
    const data=await f.locator('body').evaluate(()=>{const m=CWS_CapacityR02.getModel();return{start:m.start,end:m.end,columns:m.columns.length};});expect(data).toEqual({start:'2027-01-05',end:'2027-01-07',columns:mode==='day'?3:1});
    await f.locator('#printBtn').click();await expect(f.locator('#cwsPrintStatus')).toContainText('Capaciteit 320 u · Benodigd 470 u · Verschil -150 u');await expect(f.frameLocator('#cwsPrintPreview').locator('.meta').first()).toContainText('05-01-2027 t/m 07-01-2027');await closePrint(f);
  }
  await f.locator('[data-cap-view="day"]').click();await custom(f,'2027-01-08','2027-01-10');await metrics(f,'0','157,57','-157,57');
  await expect(summaryCell(f,'capacity','2027-01-08')).toHaveAttribute('data-value','0');await expect(summaryCell(f,'needed','2027-01-08')).toHaveAttribute('data-value','157.57');await expect(summaryCell(f,'capacity','2027-01-08')).toHaveClass(/nonworking/);
  await expect(summaryCell(f,'difference','2027-01-09')).toHaveAttribute('data-value','0');
  await page.setViewportSize({width:390,height:844});
  await expect(page.locator('html')).toHaveAttribute('data-mobile-mode','view');
  await expect(f.locator('#matrixWrap')).toBeVisible();
  await expect(f.locator('.cap-mobile-cards')).toBeHidden();
  await page.locator('[data-mobile-action=currentMode]').click();
  await page.locator('#mobileSheet [data-mobile-action=mode]').click();
  await expect(page.locator('html')).toHaveAttribute('data-mobile-mode','edit');
  await expect(f.locator('.capacity-kpis')).toBeVisible();await metrics(f,'0','157,57','-157,57');
  await expect(f.locator('[data-mobile-edit-available="PR"]')).toHaveText('0 u');await expect(f.locator('[data-mobile-edit-planned="PR"]')).toHaveText('157,57 u');
  await f.locator('[data-mobile-edit-planned="PR"]').click();await expect(f.locator('#modalTitle')).toHaveText('Daguren wijzigen');await expect(f.locator('[data-demand-scope]')).toHaveAttribute('data-start','2027-01-08');await expect(f.locator('[data-demand-scope]')).toHaveAttribute('data-end','2027-01-10');await expect(f.locator('[data-demand-source]')).toHaveCount(3);await expect(f.getByLabel('Uren Productiewerk op 2027-01-08',{exact:true})).toHaveValue('157,57');for(const day of ['2027-01-09','2027-01-10'])await expect(f.getByLabel('Uren Productiewerk op '+day,{exact:true})).toHaveValue('0');await expect(f.getByLabel('Uren Productiewerk op 2027-01-11',{exact:true})).toHaveCount(0);await f.locator('#modalCancel').click();
  expect(await business(page)).toBe(before);await page.screenshot({path:testInfo.outputPath('capacity-period-summary-mobile.png')});
});

test('direct daily edits recalculate period summary and sign colours while budgets and out-of-period hours remain intact through print and reload',async({page,request,baseURL},testInfo)=>{
  await seed(request,baseURL);const f=await open(page,{custom:true,mode:'day'}),beforeBudget=await budget(page),beforeDays=await taskDays(page),capacity=f.locator('#availablePill'),needed=f.locator('#plannedPill');await metrics(f,'640','777,57','-137,57');
  const neutral=await capacity.evaluate(node=>getComputedStyle(node).color);await expect(needed).toHaveCSS('color',neutral);
  for(const [hours,required,delta,kind]of [['12,43','640','0','zero'],['10','637,57','2,43','positive'],['160','787,57','-147,57','negative']]){
    const cell=row(f).locator('[data-col="0"]');await cell.click();const input=cell.locator('[data-cap-inline-hours]');await input.fill(hours);await input.press('Enter');await expect(f.locator('[data-cap-inline-editor]')).toHaveCount(0);await metrics(f,'640',required,delta);
    await expect(capacity).toHaveCSS('color',neutral);await expect(needed).toHaveCSS('color',neutral);const difference=f.locator('#remainingPill'),rgb=await difference.evaluate(node=>getComputedStyle(node).color.match(/[\d.]+/g).map(Number));
    if(kind==='negative'){await expect(difference).toHaveClass(/negative/);expect(rgb[0]).toBeGreaterThan(rgb[1]+40);}else if(kind==='positive')expect(rgb[1]).toBeGreaterThan(rgb[0]+40);else await expect(difference).toHaveClass(/zero/);
    expect(await budget(page)).toBe(beforeBudget);expect((await taskDays(page)).filter(day=>day.date!==START)).toEqual(beforeDays.filter(day=>day.date!==START));
  }
  await expect(summaryCell(f,'capacity',START)).toHaveText('128');await expect(summaryCell(f,'needed',START)).toHaveText('160');await expect(summaryCell(f,'difference',START)).toHaveText('-32');
  await expect(row(f).locator('[data-summary-available]')).toHaveText('2.000');await expect(row(f).locator('[data-summary-planned]')).toHaveText('1.010');
  await f.locator('#availablePill').click();await expect(f.locator('#modalTitle')).toHaveText('Personeelscapaciteit · Productie');await expect(f.locator('[data-capacity-scope]')).toHaveAttribute('data-start',START);await expect(f.locator('[data-capacity-scope]')).toHaveAttribute('data-end',END);await f.locator('#modalCancel').click();
  await f.locator('#plannedPill').click();await expect(f.locator('#modalTitle')).toHaveText('Daguren wijzigen');await expect(f.getByLabel('Uren Productiewerk op 2027-01-11',{exact:true})).toHaveCount(0);await f.locator('#modalCancel').click();
  await f.locator('#printBtn').click();await expect(f.locator('#cwsPrintStatus')).toContainText('Capaciteit 640 u · Benodigd 787,57 u · Verschil -147,57 u');await closePrint(f);
  expect(await page.evaluate(()=>CWS.persistNow('r11-period-summary'))).toBe(true);await page.reload();await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');await metrics(f,'640','787,57','-147,57');expect(await budget(page)).toBe(beforeBudget);await page.screenshot({path:testInfo.outputPath('capacity-period-summary-inline-saved.png')});
});

test('wat-als vergelijkt een halve bezetting met de officiële uren zonder te boeken',async({page,request,baseURL})=>{
  await seed(request,baseURL);const f=await open(page),before=await business(page);
  await f.locator('#capacityScenario').click();
  const totals=f.locator('[data-scenario-total] td');
  await expect(totals.nth(1)).toHaveAttribute('data-value','1000');
  await f.locator('#scenarioSupply').fill('50');
  await expect(totals.first()).toHaveAttribute('data-value','2560');
  await expect(totals.last()).toHaveAttribute('data-value','1560');
  await f.locator('#modalOk').click();await metrics(f,'5.120','1.000','4.120');expect(await business(page)).toBe(before);
});

test('R03 capacity overload list',async({page,request,baseURL})=>{
  await seed(request,baseURL);const f=await open(page);
  await f.locator('#r03Weeks').click();
  await expect(f.locator('#modalBody')).toContainText('-137,57');
  await expect(summaryCell(f,'capacity',START)).toHaveAttribute('data-usage',/121,5/);
  await f.locator('#modalBody [data-r03-task=T]').first().click();
  await expect(f.locator('#tableRows tr[data-id=T]')).toHaveClass(/selected/);
});

test('dark capacity totals and sign colours stay readable across real period filters without changing hours',async({page,request,baseURL},testInfo)=>{
  await seed(request,baseURL);
  const f=await open(page,{custom:true}),before=await business(page);
  await setAppearance(page,f,'dark');
  await f.locator('[data-cap-view="day"]').click();
  const totalCells=f.locator('#bodyRows :is(.total-row,.department-title) td');
  await expect(totalCells.first()).toBeVisible();
  const totalStyles=await totalCells.evaluateAll(cells=>cells.map(cell=>{
    const css=getComputedStyle(cell);
    return {background:css.backgroundColor,color:css.color,weight:css.fontWeight,
      labels:[...cell.querySelectorAll('span,strong,button')].map(label=>getComputedStyle(label).color)};
  }));
  expect(totalStyles.length).toBeGreaterThan(5);
  for(const style of totalStyles){
    expect(style.background).toBe('rgb(255, 255, 255)');
    expect(style.color).toBe('rgb(20, 43, 68)');
    expect(style.weight).toBe('700');
    expect(style.labels.every(color=>color==='rgb(20, 43, 68)')).toBe(true);
  }
  await expect(f.locator('#headRow .nonworking').first()).not.toHaveCSS('background-color','rgb(255, 255, 255)');
  const results=[];
  for(const [sign,dept,from,to,available,needed,delta] of [
    ['negative','PR',START,END,'640','777,57','-137,57'],
    ['positive','MO',START,END,'40','12','28'],
    ['zero','PR','2027-01-09','2027-01-10','0','0','0']
  ]){
    await f.locator('#deptSel').selectOption(dept);
    if(from!==START)await custom(f,from,to);
    await metrics(f,available,needed,delta);
    const checks=await f.locator('.capacity-kpis>div>span,.capacity-kpis strong,.capacity-kpi-scope,.cap-scope-explanation').evaluateAll(nodes=>{
      const channels=value=>value.match(/[\d.]+/g).map(Number);
      function luminance(rgb){
        const [r,g,b]=rgb.map(channel=>channel/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);
        return .2126*r+.7152*g+.0722*b;
      }
      return nodes.map(node=>{
        let bg=node;
        while(bg&&getComputedStyle(bg).backgroundColor==='rgba(0, 0, 0, 0)')bg=bg.parentElement;
        const color=channels(getComputedStyle(node).color),background=channels(getComputedStyle(bg).backgroundColor);
        const a=luminance(color),b=luminance(background);
        return {id:node.id||node.textContent,color,background,contrast:(Math.max(a,b)+.05)/(Math.min(a,b)+.05)};
      });
    });
    expect(checks).toHaveLength(9);
    for(const check of checks)expect(check.contrast,JSON.stringify(check)).toBeGreaterThanOrEqual(4.5);
    const [red,green]=checks.find(item=>item.id==='remainingPill').color;
    if(sign==='negative')expect(red-green).toBeGreaterThan(40);
    if(sign==='positive')expect(green-red).toBeGreaterThan(40);
    if(sign==='zero')await expect(f.locator('#remainingPill')).toHaveClass(/zero/);
    results.push({sign,checks});
  }
  await testInfo.attach('dark-period-contrast',{body:JSON.stringify(results),contentType:'application/json'});
  await setAppearance(page,f,'light');
  expect(await business(page)).toBe(before);
});
