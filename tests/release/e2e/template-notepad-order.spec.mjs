import {test,expect} from '@playwright/test';
import {DEFAULT_STATE_JSON} from '../../../functions/api/_shared.js';

import { internalCompanyStorage } from '../helpers/internal-company.mjs';
test.use({storageState:internalCompanyStorage});

const auth={'X-CWS-Local-User-Email':'local-admin@cws.test'};
async function snapshot(request){
  const response=await request.get('/api/state?payload=raw-state',{headers:auth});
  expect(response.ok()).toBe(true);
  return{version:Number(response.headers()['x-cws-version']),state:await response.json()};
}
async function seed(request,baseURL){
  expect(['localhost','127.0.0.1','[::1]']).toContain(new URL(baseURL).hostname);
  const before=await snapshot(request),state=JSON.parse(DEFAULT_STATE_JSON);
  const department={id:'PR',name:'Productie',active:true,color:'#548235'};
  state.settings.tables.departments=[department];state.departments={order:['PR'],byId:{PR:{...department}}};
  state.settings.calendar={workweek:{1:true,2:true,3:true,4:true,5:true,6:false,7:false},overrides:{}};
  state.projects={order:['KEEP','NEW'],byId:{
    KEEP:{id:'KEEP',nr:'T-01',name:'Bestaande planning behouden',status:'Ingepland',start:'01-12-2026',needHours:8,deptHours:{PR:8}},
    NEW:{id:'NEW',nr:'T-02',name:'Nieuw uit template',status:'In te plannen',start:'01-12-2026',templateId:'TPL',needHours:80,deptHours:{PR:80}}
  },deptHours:[]};
  state.ganttV2.byProject={KEEP:{rows:[{id:'K',name:'Bestaande taak',type:'task',level:0,parent:'',department:'PR',hoursMode:'manual',hoursSource:'manual',manualHours:8,hours:8}],sched:{K:{start:'2026-12-01',end:'2026-12-01',workdays:1,explicitRange:true}}}};
  state.templates={activeTaskSetId:'TPL',taskSets:[{id:'TPL',name:'Staalbouw',phases:[
    {id:'PH1',name:'Engineering',tasks:[{id:'A',name:'Tekenen',dept:'PR',days:2,hours:16,barShape:'capsule'},{id:'B',name:'Controle',dept:'PR',days:1,hours:8,pred:'1FS+1'},{id:'C',name:'Vrijgave',dept:'PR',days:1,hours:8,pred:'BSS+1'}]},
    {id:'PH2',name:'Uitvoering',tasks:[{id:'D',name:'Maken',dept:'PR',days:3,hours:24,pred:'3FS'},{id:'E',name:'Inspectie',dept:'PR',days:1,hours:8}]}
  ]},{id:'TWO',name:'Aannemer',phases:[]},{id:'THREE',name:'Projectontwikkelaar',phases:[]}]};
  const response=await request.put('/api/state',{headers:{...auth,Origin:new URL(baseURL).origin,'X-CWS-Destructive-Intent':'import','X-CWS-Destructive-Confirm':String(before.version)},data:{baseVersion:before.version,state}});
  expect(response.ok(),await response.text()).toBe(true);
}
async function open(page,count=5){
  await page.goto('/index.html?app=instellingen',{waitUntil:'domcontentloaded'});
  await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');
  await expect(page.locator('#appFrame')).toHaveAttribute('data-loaded-app','instellingen');
  const frame=page.frameLocator('#appFrame');
  if(page.viewportSize().width<768){
    await expect(frame.locator('html')).toHaveAttribute('data-mobile-mode','view');
    await page.locator('#mobileTop [data-mobile-action=currentMode]').click();
    await page.locator('#mobileSheet [data-mobile-action=mode]').click();
    await expect(frame.locator('html')).toHaveAttribute('data-mobile-mode','edit');
  }
  await frame.locator('[data-settings-view="tables"]').click();
  if(page.viewportSize().width<768)await frame.locator('#settingsCatalog details:has([data-setting-id=fasen]) > summary').click();
  await frame.locator('#settingsCatalog [data-setting-id="fasen"]').click();
  await expect(frame.locator('#tplRows .tpl-task-row')).toHaveCount(count);
  return frame;
}
async function persist(page){expect(await page.evaluate(()=>CWS.persistNow('template-notepad-order-proof'))).toBe(true);await expect(page.locator('#storagePill')).toHaveText('Alles opgeslagen');}
async function screenshot(page,testInfo,name){const file=testInfo.outputPath(name+'.png');await page.screenshot({path:file});await testInfo.attach(name,{path:file,contentType:'image/png'});}
const taskOrder=frame=>frame.locator('#tplRows .tpl-task-row').evaluateAll(rows=>rows.map(row=>row.dataset.taskId));
function workdayShift(iso,days){const date=new Date(iso+'T00:00:00Z');for(let i=0;i<days;i++){do{date.setUTCDate(date.getUTCDate()+1);}while([0,6].includes(date.getUTCDay()));}return date.toISOString().slice(0,10);}
async function replacePhases(request,baseURL,phases){
  const current=await snapshot(request);current.state.templates.taskSets[0].phases=phases;
  const response=await request.put('/api/state',{headers:{...auth,Origin:new URL(baseURL).origin,'X-CWS-Destructive-Intent':'import','X-CWS-Destructive-Confirm':String(current.version)},data:{baseVersion:current.version,state:current.state}});
  expect(response.ok(),await response.text()).toBe(true);
}
async function openNewGantt(page){
  await page.goto('/index.html?app=gantt',{waitUntil:'domcontentloaded'});
  await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');
  await expect(page.locator('#appFrame')).toHaveAttribute('data-loaded-app','gantt');
  const frame=page.frameLocator('#appFrame');await frame.locator('#projectSel').selectOption('NEW');return frame;
}

test.use({viewport:{width:1600,height:1100}});
test.beforeEach(async({request,baseURL})=>seed(request,baseURL));

test('opening the order editor is read-only and keyboard controls persist order with stable dependencies',async({page,request},testInfo)=>{
  const before=await snapshot(request);let frame=await open(page);
  expect(await snapshot(request)).toEqual(before);
  await frame.getByRole('button',{name:'Taak Controle omhoog',exact:true}).focus();
  await frame.getByRole('button',{name:'Taak Controle omhoog',exact:true}).press('Enter');
  await expect.poll(()=>taskOrder(frame)).toEqual(['B','A','C','D','E']);
  await frame.getByRole('button',{name:'Fase Uitvoering omhoog',exact:true}).click();
  await frame.getByRole('button',{name:'Template Projectontwikkelaar omhoog',exact:true}).click();
  await persist(page);
  const saved=(await snapshot(request)).state,tpl=saved.templates.taskSets.find(t=>t.id==='TPL');
  expect(tpl.phases.map(p=>p.id)).toEqual(['PH2','PH1']);
  expect(tpl.phases[1].tasks.map(t=>t.id)).toEqual(['B','A','C']);
  expect(tpl.phases[1].tasks[0].pred).toBe('AFS+1');
  expect(tpl.phases[1].tasks[1]).toMatchObject({pred:'',predecessorExplicit:true,barShape:'capsule'});
  expect(tpl.phases[0].tasks[0].pred).toBe('CFS');
  expect(tpl.phases[0].tasks[1].pred).toBe('DFS');
  expect(saved.templates.taskSets.map(t=>t.id)).toEqual(['TPL','THREE','TWO']);
  expect(saved.templates.activeTaskSetId).toBe('TPL');
  expect(saved.ganttV2.byProject.KEEP).toEqual(before.state.ganttV2.byProject.KEEP);
  frame=await open(page);expect(await taskOrder(frame)).toEqual(['D','E','B','A','C']);
  await screenshot(page,testInfo,'template-order-keyboard');
});

test('real drag handles reorder tasks, phase groups and templates and survive reload',async({page,request},testInfo)=>{
  let frame=await open(page);
  await frame.locator('.tpl-task-row[data-task-id="C"] [data-order-drag]').dragTo(frame.locator('.tpl-task-row[data-task-id="A"]'),{targetPosition:{x:35,y:3}});
  await expect.poll(()=>taskOrder(frame)).toEqual(['C','A','B','D','E']);
  await frame.locator('.tpl-phase-row[data-phase-id="PH2"] [data-order-drag]').dragTo(frame.locator('.tpl-phase-row[data-phase-id="PH1"]'),{targetPosition:{x:35,y:3}});
  await expect.poll(()=>taskOrder(frame)).toEqual(['D','E','C','A','B']);
  await frame.locator('#tplList [data-template-id="THREE"] [data-order-drag]').dragTo(frame.locator('#tplList [data-template-id="TPL"]'),{targetPosition:{x:30,y:3}});
  await persist(page);
  const saved=(await snapshot(request)).state;
  expect(saved.templates.taskSets.map(t=>t.id)).toEqual(['THREE','TPL','TWO']);expect(saved.templates.activeTaskSetId).toBe('TPL');
  frame=await open(page);expect(await taskOrder(frame)).toEqual(['D','E','C','A','B']);
  await screenshot(page,testInfo,'template-order-drag');
  await page.setViewportSize({width:390,height:844});
  frame=await open(page);
  expect(await taskOrder(frame)).toEqual(['D','E','C','A','B']);
  const controls=frame.locator('#tplRows .tpl-task-row .tpl-order-controls').first();await controls.scrollIntoViewIfNeeded();
  const table=frame.locator('#tplBackdrop .template-table-wrap');await table.evaluate(node=>{node.scrollLeft=0;});
  const box=await controls.boundingBox();expect(box.x).toBeGreaterThanOrEqual(0);expect(box.x+box.width).toBeLessThanOrEqual(391);
  const taskName=await frame.locator('#tplRows .tpl-task-row input[data-k="tname"]').first().boundingBox(),tableBox=await table.boundingBox();
  expect(Math.min(taskName.x+taskName.width,tableBox.x+tableBox.width)-Math.max(taskName.x,tableBox.x)).toBeGreaterThan(80);
  await expect(frame.locator('#tplRows .tpl-mobile-phase-name').first()).toBeVisible();
  await screenshot(page,testInfo,'template-order-mobile');
});

test('populated phase and task deletion remove dangling references after explicit confirmation',async({page,request})=>{
  const before=(await snapshot(request)).state;
  let frame=await open(page);
  async function remove(kind,name){
    const button=frame.getByRole('button',{name:kind+' '+name+' verwijderen',exact:true});
    const question=page.getByRole('alertdialog',{name:kind+' verwijderen?'});
    const previous=await page.evaluate(()=>CWS.getState().templates.taskSets);
    await button.click();
    await expect(question.locator('#cws-delete-detail')).toContainText(name);
    await question.getByRole('button',{name:'Annuleren'}).click();
    await expect(question).toHaveCount(0);
    expect(await page.evaluate(()=>CWS.getState().templates.taskSets)).toEqual(previous);
    await button.click();
    await question.getByRole('button',{name:'Verwijderen'}).click();
    await expect(question).toHaveCount(0);
  }
  await remove('Fase','Engineering');
  await expect(frame.locator('.tpl-phase-row')).toHaveCount(1);await expect(frame.locator('.tpl-task-row')).toHaveCount(2);
  await persist(page);let tpl=(await snapshot(request)).state.templates.taskSets.find(t=>t.id==='TPL');
  expect(tpl.phases[0].tasks[0]).toMatchObject({id:'D',pred:'',predecessorExplicit:true});expect(tpl.phases[0].tasks[1].pred).toBe('DFS');
  await remove('Taak','Maken');await persist(page);
  const saved=(await snapshot(request)).state;tpl=saved.templates.taskSets.find(t=>t.id==='TPL');
  expect(tpl.phases[0].tasks).toHaveLength(1);expect(tpl.phases[0].tasks[0]).toMatchObject({id:'E',pred:'',predecessorExplicit:true});
  expect(saved.ganttV2.byProject.KEEP).toEqual(before.ganttV2.byProject.KEEP);expect(saved.projects).toEqual(before.projects);
});

test('reordered template generation keeps later-row dependencies and selected shapes without touching existing projects',async({page,request},testInfo)=>{
  page.on('dialog',dialog=>dialog.accept());const before=(await snapshot(request)).state;
  let frame=await open(page);
  await frame.getByRole('button',{name:'Taak Controle omhoog',exact:true}).click();
  await frame.getByRole('button',{name:'Fase Uitvoering omhoog',exact:true}).click();
  await frame.locator('.tpl-task-row[data-task-id="D"] [data-k="barShape"]').selectOption('rectangle');
  await persist(page);
  await page.goto('/index.html?app=gantt',{waitUntil:'domcontentloaded'});
  await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');
  await expect(page.locator('#appFrame')).toHaveAttribute('data-loaded-app','gantt');
  frame=page.frameLocator('#appFrame');await frame.locator('#projectSel').selectOption('NEW');await frame.locator('#generateBtn').click();
  await expect(frame.locator('#tableRows tr[data-id]')).toHaveCount(7);await persist(page);
  const saved=(await snapshot(request)).state,model=saved.ganttV2.byProject.NEW,row=id=>model.rows.find(r=>r.id===id);
  expect(model.rows.map(r=>r.id)).toEqual(['NEW-PH2','NEW-D','NEW-E','NEW-PH1','NEW-B','NEW-A','NEW-C']);
  expect(row('NEW-D')).toMatchObject({predecessor:'NEW-CFS',barShape:'rectangle'});
  expect(row('NEW-E').predecessor).toBe('NEW-DFS');
  expect(row('NEW-B').predecessor).toBe('NEW-AFS+1');
  expect(row('NEW-A')).toMatchObject({predecessor:'',predecessorExplicit:true,barShape:'capsule'});
  expect(row('NEW-C').predecessor).toBe('NEW-BSS+1');
  for(const [target,source,boundary,lag]of [['NEW-B','NEW-A','end',2],['NEW-C','NEW-B','start',1],['NEW-D','NEW-C','end',1],['NEW-E','NEW-D','end',1]]){
    expect(Date.parse(model.sched[target].start),`${target} must obey ${source} after template reorder`).toBeGreaterThanOrEqual(Date.parse(workdayShift(model.sched[source][boundary],lag)));
  }
  expect(saved.ganttV2.byProject.KEEP).toEqual(before.ganttV2.byProject.KEEP);
  await screenshot(page,testInfo,'generated-reordered-template');
});

test('predecessor picker repairs an explicitly chosen ambiguous task reference without dropping other data',async({page,request,baseURL})=>{
  await replacePhases(request,baseURL,[{id:'P',name:'Herstel',tasks:[{id:'A',name:'Tekenen',dept:'PR',days:1,hours:8},{id:'A',name:'Controle',dept:'PR',days:1,hours:8},{id:'B',name:'Herstellen',dept:'PR',days:1,hours:8,pred:'AFS',predecessors:'unknownFS',barShape:'capsule'}]}]);
  const frame=await open(page,3);
  await frame.locator('.tpl-task-row[data-task-id="B"] [data-act="predpick"]').click();
  await expect(frame.locator('.modal-backdrop.show').last().getByRole('alert')).toContainText('Kies de juiste taken opnieuw');
  await frame.locator('.tpl-pred-select').selectOption(['2']);
  await frame.locator('.modal-backdrop.show').last().getByRole('button',{name:'Opslaan',exact:true}).click();await persist(page);
  const tasks=(await snapshot(request)).state.templates.taskSets[0].phases[0].tasks;
  expect(new Set(tasks.map(t=>t.id)).size).toBe(3);
  expect(tasks[2]).toMatchObject({pred:tasks[1].id+'FS',predecessor:tasks[1].id+'FS',predecessors:tasks[1].id+'FS',barShape:'capsule',hours:8});
});

test('template IDs that sanitize to the same text generate distinct tasks, dates and correct dependencies',async({page,request,baseURL})=>{
  await replacePhases(request,baseURL,[{id:'P',name:'IDs behouden',tasks:[{id:'A B',name:'Eerste taak',dept:'PR',days:2,hours:16,predecessorExplicit:true},{id:'A/B',name:'Tweede taak',dept:'PR',days:1,hours:8,pred:'A BFS'}]}]);
  const frame=await openNewGantt(page);await frame.locator('#generateBtn').click();await persist(page);
  const model=(await snapshot(request)).state.ganttV2.byProject.NEW;
  const first=model.rows.find(row=>row.name==='Eerste taak'),second=model.rows.find(row=>row.name==='Tweede taak');
  expect(first).toBeTruthy();expect(second).toBeTruthy();expect(first.id).not.toBe(second.id);
  expect(second.predecessor).toBe(first.id+'FS');
  expect(model.sched[first.id].workdays).toBe(2);expect(model.sched[second.id].workdays).toBe(1);
  expect(Date.parse(model.sched[second.id].start)).toBeGreaterThan(Date.parse(model.sched[first.id].end));
});

test('incompatible explicit template dates block generation and leave the existing state untouched',async({page,request,baseURL})=>{
  await replacePhases(request,baseURL,[{id:'P',name:'Vaste datums',tasks:[{id:'A',name:'Vaste voorganger',dept:'PR',start:'2026-12-10',end:'2026-12-11',days:2,hours:16,predecessorExplicit:true},{id:'B',name:'Vaste opvolger',dept:'PR',start:'2026-12-01',end:'2026-12-01',days:1,hours:8,pred:'AFS'}]}]);
  const before=await snapshot(request),frame=await openNewGantt(page);await frame.locator('#generateBtn').click();
  await expect(frame.locator('body')).toContainText(/(?:vaste|expliciete|opgegeven|vastgelegde).*(?:datum|datums)|(?:datum|datums).*(?:afhankelijk|voorganger)/i);
  expect(await snapshot(request)).toEqual(before);
  expect(await page.evaluate(()=>CWS.getState().ganttV2.byProject.NEW?.rows||[])).toEqual([]);
});
