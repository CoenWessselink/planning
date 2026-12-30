import { test, expect } from "@playwright/test";
import { DEFAULT_STATE_JSON } from "../../../functions/api/_shared.js";
import {internalCompanyStorage} from '../helpers/internal-company.mjs';

test.use({storageState:internalCompanyStorage});

const PROJECT="gantt-r02-project";
function fixture(){
  const state=JSON.parse(DEFAULT_STATE_JSON);
  state.settings.tables.departments=[{id:"Engineering",name:"Engineering",code:"ENG",active:true}];
  state.departments={order:["Engineering"],byId:{Engineering:{...state.settings.tables.departments[0]}}};
  state.settings.calendar={workweek:{1:true,2:true,3:true,4:true,5:true,6:false,7:false},overrides:{}};
  state.projects.order=[PROJECT];state.projects.byId={[PROJECT]:{id:PROJECT,nr:"R02-001",name:"Referentieplanning",status:"Ingepland",start:"01-12-2026",needHours:80,deptHours:{Engineering:80}}};
  state.projects.deptHours=[{projectId:PROJECT,deptId:"Engineering",hours:80}];
  const rows=[{id:"PH",name:"Engineering",type:"summary",level:0,department:"Engineering"},{...task("A",2),name:"Voorbereiding",level:1,parent:"PH",department:"Engineering",baselineStart:"2026-12-01",baselineEnd:"2026-12-02",colorKey:"c1"},{...task("B",2,"AFS"),name:"Uitwerking",level:1,parent:"PH",department:"Engineering",colorKey:"c3"},{...task("C",1),name:"Parallel werk",level:1,parent:"PH",department:"Engineering",colorKey:"c2"},{...task("M",0,"BFS"),name:"Ontwerp gereed",level:1,parent:"PH",department:"Engineering",milestone:true,colorKey:"c5"},{id:"PH2",name:"Realisatie",type:"summary",level:0,department:"Engineering"},{...task("E",1),name:"Overdracht",level:1,parent:"PH2",department:"Engineering",colorKey:"c1"}];
  const sched={A:{start:"2026-12-01",end:"2026-12-02",workdays:2,explicitRange:true},B:{start:"2026-12-03",end:"2026-12-04",workdays:2,explicitRange:true},C:{start:"2026-12-01",end:"2026-12-01",workdays:1,explicitRange:true},M:{start:"2026-12-07",end:"2026-12-07",workdays:0,explicitRange:true},E:{start:"2026-12-04",end:"2026-12-04",workdays:1,explicitRange:true}};
  const revision={id:"REV-R02",revNo:"R02",revisionDate:"2026-11-30",status:"Definitief",snapshot:{rows:structuredClone(rows),sched:structuredClone(sched)}};
  state.ganttV2.byProject={[PROJECT]:{rows,sched,revisions:[revision]}};
  return state;
}
async function seed(request,baseURL,state=fixture()){
  const headers={"X-CWS-Local-User-Email":"local-admin@cws.test",Origin:new URL(baseURL).origin};
  const existing=await request.get("/api/state?payload=raw-state",{headers});expect(existing.ok(),await existing.text()).toBe(true);
  const baseVersion=Number(existing.headers()["x-cws-version"]||0);
  const saved=await request.put("/api/state",{headers:{...headers,"X-CWS-Destructive-Intent":"import","X-CWS-Destructive-Confirm":String(baseVersion)},data:{baseVersion,state}});expect(saved.ok()).toBe(true);
}
async function open(page){
  await page.goto("/index.html?app=gantt",{waitUntil:"domcontentloaded"});
  return readyGantt(page);
}
async function readyGantt(page){
  await expect(page.locator("body")).toHaveAttribute("data-cws-ready","true");
  const host=page.locator("#appFrame");
  await expect(host).toHaveAttribute("data-loaded-app","gantt");
  await expect(host.contentFrame().locator("#tableRows tr[data-id]")).toHaveCount(7);
  const frame=await (await host.elementHandle()).contentFrame();
  expect(frame?.url()).toContain("laag4_gantt.html");
  return frame;
}
async function menu(frame,label){await frame.locator(".r02-menu>summary").filter({hasText:label}).click();}
async function model(frame){return frame.evaluate(()=>window.CWS_GanttFrameAPI.getModel());}

const task=(id,duration,predecessor="")=>({id,name:id,type:"task",duration,predecessor});
const btn=(f,action)=>f.locator('.r17-tools [data-r17="'+action+'"]');
const choose=async(f,action)=>{await btn(f,'tools').click();await f.locator('[data-tool="'+action+'"]').click();};
const check=(f,id)=>f.locator('#tableRows tr[data-id="'+id+'"] .r02-row-select').click();
const dialog=f=>f.locator('#r17-dialog');
const apply=f=>f.locator('[data-apply="full"]').click();
const errors=[];
test.beforeEach(async({request,baseURL,page})=>{
  errors.length=0;page.on('pageerror',err=>errors.push(err.message));
  await page.setViewportSize({width:1550,height:975});
  const data=fixture();
  const staff=['Noor','Ari','Daan','Isa'].map(id=>({id,name:id,dept:'Engineering',type:'employee',active:true,daily:8}));
  data.settings.tables.employees=staff;
  data.resources={order:staff.map(p=>p.id),byId:Object.fromEntries(staff.map(p=>[p.id,p]))};
  for(const row of data.ganttV2.byProject[PROJECT].rows)if(row.type==='task'&&!row.milestone)Object.assign(row,{hoursMode:'manual',manualHours:4,hours:4});
  await seed(request,baseURL,data);
});
test.afterEach(()=>expect(errors).toEqual([]));
test('R17 • date drag preview, Escape, cancellation, cascade and history',async({page})=>{
  const f=await open(page),before=await model(f);
  await f.locator('[data-zoom=day]').first().click();
  async function drag(){
    const bar=f.locator('.bar[data-id=A]');
    await bar.scrollIntoViewIfNeeded();const r=await bar.boundingBox();
    await page.mouse.move(r.x+r.width/2,r.y+r.height/2);
    await page.mouse.down();await page.mouse.move(r.x+r.width*2,r.y+r.height/2,{steps:10});
    await expect(f.locator('#dragInfoR03')).toContainText('→');
    await expect(f.locator('#r17-guide')).toBeVisible();
    expect((await model(f)).sched).toEqual(before.sched);
  }
  await drag();await page.keyboard.press('Escape');await page.mouse.up();
  await expect(f.locator('#r17-guide')).toHaveCount(0);
  expect((await model(f)).sched).toEqual(before.sched);
  await page.waitForTimeout(500);await drag();await page.mouse.up();
  await expect(dialog(f)).toContainText('Uitwerking');
  await dialog(f).locator('footer [data-close]').click();
  expect((await model(f)).sched).toEqual(before.sched);
  await page.waitForTimeout(500);await drag();await page.mouse.up();
  await apply(f);await expect(dialog(f)).toHaveCount(0);
  const updated=await model(f);
  expect(updated.sched.B.start>before.sched.B.start).toBe(true);
  await f.locator('#tableRows tr[data-id=A]').focus();
  await page.keyboard.press('Control+z');
  await expect.poll(async()=>(await model(f)).sched.A.start).toEqual(before.sched.A.start);
  await page.keyboard.press('Control+y');
  await expect.poll(async()=>(await model(f)).sched.A.start).toEqual(updated.sched.A.start);
});
test('R17 • partial template, delivery date, undo, whole project, account and company storage',async({page})=>{
  const f=await open(page);
  await check(f,'A');await check(f,'B');
  await btn(f,'saveTemplate').click();
  await f.locator('#r17TplName').fill('Pakket 17');
  await f.locator('#r17TplScope').selectOption('local');
  await f.locator('#r17TplPart').selectOption('selection');
  await f.locator('#r17TplSubmit').click();await expect(dialog(f)).toHaveCount(0);
  await btn(f,'insertTemplate').click();await f.locator('#r17TplPick').selectOption({label:'Pakket 17'});
  await f.locator('#r17TplDirection').selectOption('backward');
  await f.locator('#r17TplAnchor').fill('2027-01-15');await f.locator('#r17TplAnchor').blur();
  await f.locator('#r17TplSubmit').click();
  const m=await model(f),added=m.rows.slice(7).filter(r=>r.type==='task');
  expect(added).toHaveLength(2);expect(m.sched[added[1].id].end).toBe('2027-01-15');
  expect(added[1].predecessor).toContain(added[0].id);
  await f.locator('#undoBtn').click();
  await expect.poll(async()=>(await model(f)).rows.length).toBe(7);
  for(const scope of ['personal','company']){
    await btn(f,'saveTemplate').click();
    await f.locator('#r17TplScope').selectOption(scope);
    await f.locator('#r17TplName').fill(scope+' test');
    await f.locator('#r17TplSubmit').click();await expect(dialog(f)).toHaveCount(0);
  }
  await expect.poll(()=>f.evaluate(()=>CWS.hasPendingChanges())).toBe(false);
  await page.reload();const after=await readyGantt(page);
  await btn(after,'insertTemplate').click();
  for(const scope of ['personal','company'])await expect(after.locator('#r17TplPick')).toContainText(scope+' test');
});
test('R17 • independent alternative, review, comparison and favorite filters',async({page})=>{
  const f=await open(page),before=await model(f);
  await choose(f,'scenario');await f.locator('[data-task]').selectOption('A');
  await f.locator('[data-date]').fill('2026-12-10');await f.locator('[data-try]').click();
  await expect(f.locator('[data-result]')).toContainText('Uitwerking');
  await f.locator('[data-title]').fill('Later starten');await f.locator('[data-store]').click();
  expect((await model(f)).sched).toEqual(before.sched);
  await choose(f,'scenario');await f.locator('[data-load]').click();
  await f.locator('[data-adopt]').click();await apply(f);
  expect((await model(f)).sched.A.start).toBe('2026-12-10');
  await choose(f,'compare');await expect(f.locator('[data-compare]')).toContainText('Uitwerking');await page.keyboard.press('Escape');
  await f.locator('#deptSel').selectOption('Engineering');await choose(f,'views');
  await f.locator('[data-title]').fill('Per afdeling');await f.locator('[data-store]').click();
  await f.locator('#deptSel').selectOption('');await choose(f,'views');await f.locator('[data-load]').click();
  await expect(f.locator('#deptSel')).toHaveValue('Engineering');
});
test('R17 • selection, progress, date lock, buffer, split and Excel paste',async({page})=>{
  const f=await open(page);await check(f,'A');await check(f,'B');
  await choose(f,'batch');await f.locator('[name=progress]').fill('30');await f.locator('[name=lock]').selectOption('dates');await f.locator('[data-edit-save]').click();
  for(const id of ['A','B']){
    expect((await model(f)).rows.find(r=>r.id===id).progress).toBe(30);
    await expect(f.locator('tr[data-id='+id+'] input[data-k=start]')).toBeDisabled();
  }
  await f.locator('#undoBtn').click();await f.locator('#tableRows tr[data-id=B] .rowno-cell').click();
  await choose(f,'buffer');await f.locator('[name=lag]').fill('1');await f.locator('[data-edit-save]').click();
  if(await f.locator('[data-apply=full]').count())await apply(f);
  expect((await model(f)).rows.find(r=>r.id==='B').predecessor).toBe('AFS+1');
  await f.locator('#tableRows tr[data-id=A] .rowno-cell').click();await choose(f,'split');
  await f.locator('[data-edit-save]').click();await apply(f);
  expect((await model(f)).rows).toHaveLength(8);
  await choose(f,'paste');
  await f.locator('[name=tsv]').fill('Naam\tStart\tEinde\nTest 1\t05-01-2027\t06-01-2027\nTest 2\t07-01-2027\t08-01-2027');
  await f.locator('[data-edit-save]').click();await apply(f);
  expect((await model(f)).rows.map(r=>r.name)).toEqual(expect.arrayContaining(['Test 1','Test 2']));
});
test('R17 • employee recommendations, personal calendar and assistant',async({page})=>{
  const f=await open(page);await choose(f,'people');
  await f.locator('[data-job]').selectOption('A');
  await f.locator('[data-assign]').first().click();
  const employee=(await model(f)).rows.find(r=>r.id==='A').resourceId;
  expect(employee).toBeTruthy();
  await choose(f,'personal');await f.locator('[data-person]').selectOption(employee);
  await expect(f.locator('[data-agenda]')).toContainText('Voorbereiding');
  await page.keyboard.press('Escape');await btn(f,'check').click();
  await expect(f.locator('[data-results]')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(f.locator('#r17-sync')).toContainText('Opgeslagen');
  await page.reload();const after=await readyGantt(page);
  expect((await model(after)).rows.find(r=>r.id==='A').resourceId).toBe(employee);
});


test('R17 • alternate dates, selection-only decision and stale draft rejection',async({page})=>{
  const f=await open(page),before=await model(f);
  async function edit(date){
    const input=f.locator('tr[data-id=A] input[data-k=start]');
    await input.fill(date);await input.press('Tab');await expect(dialog(f)).toBeVisible();
  }
  await edit('07-12-2026');
  await f.locator('[data-next]').click();
  await expect(dialog(f).locator('.r17-highlight')).toContainText('Alternatieve datum');
  expect((await model(f)).sched).toEqual(before.sched);
  await f.locator('[data-preview=primary]').click();await f.locator('[data-apply=primary]').click();
  expect((await model(f)).sched.B).toEqual(before.sched.B);
  expect((await model(f)).sched.A.start>'2026-12-07').toBe(true);
  await edit('10-12-2026');
  await f.evaluate(()=>{
    const p=CWS_GanttFrameAPI.getProjectId(),m=CWS_GanttFrameAPI.getModel();
    m.rows.find(r=>r.id==='C').name='Gewijzigd';CWS.gantt.saveProjectGantt(p,m);
  });
  await apply(f);await expect(f.locator('[data-r17-failure]')).toBeVisible();
  expect((await model(f)).rows.find(r=>r.id==='C').name).toBe('Gewijzigd');
});
test('R17 • no new edit actions inside historical revision',async({page})=>{
  const f=await open(page);await f.evaluate(()=>CWS_GanttFrameAPI.setRevisionId('REV-R02'));
  await expect(btn(f,'tools')).toBeHidden();
  await expect(f.locator('tr[data-id=B] input[data-k=start]')).toBeDisabled();
});
test('R17 • compact mobile controls in editing mode',async({page})=>{
  const {enableMobileEditing}=await import('../helpers/mobile-view.mjs');
  await page.setViewportSize({width:390,height:844});await page.goto('/index.html?app=gantt');
  await enableMobileEditing(page);
  const f=page.frameLocator('#appFrame');
  await expect(f.locator('.r17-mobile')).toBeVisible({timeout:4000});
  await f.locator('.r17-mobile').click();await f.locator('[data-tool=saveTemplate]').click();
  await expect(f.locator('#r17TplSubmit')).toBeVisible();
  expect(await dialog(f).evaluate(d=>d.scrollWidth<=d.clientWidth+1&&d.getBoundingClientRect().right<=innerWidth)).toBe(true);
});


test('R24 • combine saved and standard phases without replacing existing rows',async({page,request,baseURL})=>{
  const data=fixture();
  (data.templates??={}).taskSets=[{id:'base',name:'Standaard bouw',phases:[
    {id:'phase1',name:'Montage',dept:'Engineering',tasks:[{id:'t1',name:'Kolommen plaatsen',days:2}]},
    {id:'phase2',name:'Nazorg',dept:'Engineering',tasks:[{id:'t2',name:'Nacontrole',days:1}]}]}];
  await seed(request,baseURL,data);
  const f=await open(page);
  await expect(btn(f,'saveTemplate')).toHaveText('Template opslaan');
  await btn(f,'saveTemplate').click();
  await f.locator('#r17TplName').fill('Volledige bouw');
  await f.locator('#r17TplScope').selectOption('local');
  await f.locator('#r17TplSubmit').click();
  await f.locator('#chooseTemplateBtn').click();
  await page.getByRole('button',{name:'Template invoegen',exact:true}).click();
  await f.locator('#r17TplPick').selectOption({label:'Volledige bouw'});
  await f.locator('#r17TplPhases').getByLabel('Realisatie').uncheck();
  await f.locator('#r17TplStandard').selectOption({label:'Standaard bouw'});
  await f.locator('#r17TplAdditional').getByLabel('Nazorg').uncheck();
  await expect(f.locator('#r17TplPreview')).toContainText('Dubbele fasen bij invoegen');
  await expect(f.locator('#r17TplPreview')).toContainText('Kolommen plaatsen');
  await expect(f.locator('#r17TplPreview')).not.toContainText('Nacontrole');
  await f.locator('#r17TplSubmit').click();
  const rows=(await model(f)).rows;
  expect(rows.slice(0,7).map(r=>r.id)).toEqual(['PH','A','B','C','M','PH2','E']);
  expect(rows.slice(7).map(r=>r.name)).toEqual(['Engineering','Voorbereiding','Uitwerking','Parallel werk','Ontwerp gereed','Montage','Kolommen plaatsen']);
  expect(rows[9].predecessor).toContain(rows[8].id);
});
