import {enableMobileEditing} from '../helpers/mobile-view.mjs';
import {test, expect} from '@playwright/test';

import {DEFAULT_STATE_JSON} from '../../../functions/api/_shared.js';
import {internalCompanyStorage} from '../helpers/internal-company.mjs';

test.use({storageState:internalCompanyStorage});

const PROJECT='notepad-editing-project';
const auth={'X-CWS-Local-User-Email':'local-admin@cws.test'};
const longName='Engineering en werkvoorbereiding: controle van aansluitingen, maatvoering, materialen en definitieve uitgangspunten voor productie en montage';

async function snapshot(request){
  const response=await request.get('/api/state?payload=raw-state',{headers:auth});
  expect(response.ok()).toBe(true);
  return {version:Number(response.headers()['x-cws-version']),state:await response.json()};
}
async function seed(request,baseURL){
  const before=await snapshot(request),state=JSON.parse(DEFAULT_STATE_JSON);
  const department={id:'PR',name:'Productie',code:'PRO',active:true,color:'#548235'};
  state.settings.tables.departments=[department];
  state.departments={order:['PR'],byId:{PR:{...department}}};
  state.settings.calendar={workweek:{1:true,2:true,3:true,4:true,5:true,6:false,7:false},overrides:{}};
  state.projects={order:[PROJECT],byId:{[PROJECT]:{id:PROJECT,nr:'UI-013',name:'Balkvorm en taakbewerking',status:'Ingepland',start:'30-11-2026',needHours:80,deptHours:{PR:80}}},deptHours:[{id:'budget',projectId:PROJECT,deptId:'PR',hours:80}]};
  const task=(id,name,extra={})=>({id,name,type:'task',level:1,parent:'PH',department:'PR',hoursMode:'manual',hoursSource:'manual',manualHours:16,hours:16,colorKey:'c1',...extra});
  const rows=[{id:'PH',name:'Uitvoering',type:'summary',level:0,department:'PR'},task('A',longName),task('B','Productie',{barShape:'rectangle',predecessor:'AFS+1',colorKey:'c2'}),task('C','Controle',{barShape:'capsule',colorKey:'c3'}),task('M','Vrijgave',{milestone:true,manualHours:0,hours:0,barShape:'capsule'})];
  const sched={A:{start:'2026-11-30',end:'2026-12-01',workdays:2,explicitRange:true},B:{start:'2026-12-03',end:'2026-12-04',workdays:2,explicitRange:true},C:{start:'2026-12-07',end:'2026-12-08',workdays:2,explicitRange:true},M:{start:'2026-12-09',end:'2026-12-09',workdays:0,explicitRange:true}};
  state.ganttV2.byProject={[PROJECT]:{rows,sched,revisions:[{id:'REV',revNo:'R01',revisionDate:'2026-11-26',status:'Definitief',description:'Goedgekeurd',snapshot:{rows:structuredClone(rows),sched:structuredClone(sched),meta:{capacityExcludedFromRevision:true,capacityRevisionIsolation:'r02-revision-readonly-local-isolation'}}}]}};
  const response=await request.put('/api/state',{headers:{...auth,Origin:new URL(baseURL).origin,'X-CWS-Destructive-Intent':'import','X-CWS-Destructive-Confirm':String(before.version)},data:{baseVersion:before.version,state}});
  expect(response.ok(),await response.text()).toBe(true);
}
async function open(page){
  await page.goto('/index.html?app=gantt',{waitUntil:'domcontentloaded'});
  await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');
  await expect(page.locator('#appFrame')).toHaveAttribute('data-loaded-app','gantt');
  const frame=await (await page.locator('#appFrame').elementHandle()).contentFrame();
  await expect(frame.locator('#tableRows tr[data-id]')).toHaveCount(5);
  return frame;
}
async function edit(frame,id){
  if(await frame.locator('#mobileGanttList').isVisible())await frame.locator(`[data-mobile-open="${id}"]`).click();
  else if(await frame.locator(`#tableRows tr[data-id="${id}"] .mobile-gantt-timeline-name`).isVisible())await frame.locator(`#tableRows tr[data-id="${id}"] .mobile-gantt-timeline-name`).click();
  else{
    const name=frame.locator(`#tableRows tr[data-id="${id}"] .taskname`);
    if(await name.isDisabled())await frame.locator(`.bar[data-id="${id}"]`).dblclick();
    else await name.dblclick();
  }
  await expect(frame.locator('#modalBack')).toHaveClass(/show/);
}
async function model(frame){return frame.evaluate(()=>CWS_GanttFrameAPI.getModel());}
async function persist(page){expect(await page.evaluate(()=>CWS.persistNow('notepad-editing-proof'))).toBe(true);await expect(page.locator('#storagePill')).toHaveText('Alles opgeslagen');}

test.use({viewport:{width:1440,height:1000}});
test.beforeEach(async({request,baseURL})=>seed(request,baseURL));

test('ordinary task shapes survive save, reload and undo without changing planning or phase/milestone meaning',async({page,request},testInfo)=>{
  let frame=await open(page);
  const before=await model(frame),beforeState=(await snapshot(request)).state;
  await expect(frame.locator('.bar[data-id="A"]')).toHaveAttribute('data-bar-shape','rounded');
  await expect(frame.locator('.bar[data-id="B"]')).toHaveAttribute('data-bar-shape','rectangle');
  await expect(frame.locator('.bar[data-id="C"]')).toHaveAttribute('data-bar-shape','capsule');
  const shapes=await frame.locator('.bar-continuous-task').evaluateAll(nodes=>nodes.map(node=>({shape:node.dataset.barShape,radius:getComputedStyle(node).borderRadius,height:node.getBoundingClientRect().height})));
  expect(new Set(shapes.map(item=>item.radius)).size).toBe(3);
  expect(shapes.every(item=>item.height===24)).toBe(true);
  await edit(frame,'A');
  await frame.getByLabel('Balkvorm',{exact:true}).selectOption('capsule');
  await expect(frame.locator('#mBarShapePreview')).toHaveAttribute('data-bar-shape','capsule');
  await frame.locator('#modalSave').click();
  await expect(frame.locator('.bar[data-id="A"]')).toHaveAttribute('data-bar-shape','capsule');
  const after=await model(frame);
  expect(after.sched).toEqual(before.sched);
  for(const key of ['parent','level','department','hoursMode','hoursSource','manualHours','hours'])expect(after.rows.find(row=>row.id==='A')[key]).toEqual(before.rows.find(row=>row.id==='A')[key]);
  expect(after.rows.find(row=>row.id==='A').predecessor||'').toBe(before.rows.find(row=>row.id==='A').predecessor||'');
  expect(after.revisions).toEqual(before.revisions);
  expect(after.rows.find(row=>row.id==='B').predecessor).toBe('AFS+1');
  await frame.locator('#undoBtn').click();
  await expect(frame.locator('.bar[data-id="A"]')).toHaveAttribute('data-bar-shape','rounded');
  await frame.locator('#redoBtn').click();
  await expect(frame.locator('.bar[data-id="A"]')).toHaveAttribute('data-bar-shape','capsule');
  await persist(page);
  const saved=(await snapshot(request)).state;
  expect(saved.ganttV2.byProject[PROJECT].rows.find(row=>row.id==='A').barShape).toBe('capsule');
  expect(saved.projects).toEqual(beforeState.projects);
  frame=await open(page);
  await expect(frame.locator('.bar[data-id="A"]')).toHaveAttribute('data-bar-shape','capsule');
  await expect(frame.locator('.bar[data-id="PH"]')).toHaveClass(/summary/);
  await expect(frame.locator('.bar[data-id="M"] .milestone-diamond')).toHaveCount(1);
  await expect(frame.locator('.bar[data-id="M"]')).not.toHaveAttribute('data-bar-shape');
  await edit(frame,'M');await expect(frame.locator('#mBarShape')).toBeDisabled();await frame.locator('#modalClose').click();
  await edit(frame,'PH');await expect(frame.locator('#mBarShape')).toBeDisabled();await expect(frame.locator('#mPredSel')).toBeDisabled();
  for(const control of await frame.locator('[data-pred-for="mPredSel"] input,[data-pred-for="mPredSel"] select').all())await expect(control).toBeDisabled();
  await frame.locator('#modalClose').click();
  await frame.evaluate(()=>CWS_GanttFrameAPI.setRevisionId('REV'));
  await expect(frame.locator('.bar[data-id="A"]')).toHaveAttribute('data-bar-shape','rounded');
  const beforeReadOnly=await model(frame);
  await edit(frame,'A');await expect(frame.locator('#mBarShape')).toBeDisabled();await frame.locator('#modalClose').click();
  expect(await model(frame)).toEqual(beforeReadOnly);
  await testInfo.attach('task-shapes-and-preserved-revision',{body:await page.screenshot(),contentType:'image/png'});
});

test('long predecessor names and relation controls remain separate on desktop and phone, with stable dependency IDs',async({page},testInfo)=>{
  const frame=await open(page),before=await model(frame);
  for(const viewport of [{width:1440,height:1000},{width:390,height:844}]){
    await page.setViewportSize(viewport);if(viewport.width===390)await enableMobileEditing(page);await edit(frame,'B');
    const host=frame.locator('[data-pred-for="mPredSel"]');
    await host.scrollIntoViewIfNeeded();
    const geometry=await host.evaluate(node=>{
      const box=element=>{const r=element.getBoundingClientRect();return {left:r.left,right:r.right,width:r.width};};
      return {table:box(node.querySelector('table')),section:box(node.closest('section')),editor:box(node.closest('.r02-editor')),viewport:innerWidth,controls:[...node.querySelectorAll('td input,td select,td label')].map(control=>({control:box(control),cell:box(control.closest('td'))})),overflow:node.scrollWidth-node.clientWidth};
    });
    expect(geometry.section.width).toBeGreaterThan(geometry.editor.width*.9);
    expect(geometry.overflow).toBeLessThanOrEqual(1);
    for(const {control,cell} of geometry.controls){expect(control.left).toBeGreaterThanOrEqual(cell.left);expect(control.right).toBeLessThanOrEqual(cell.right+1);}
    const predecessor=host.locator('tr[data-pred-id="A"]');
    await expect(predecessor.locator('label')).toContainText(longName);
    await expect(predecessor.locator('input[type="checkbox"]')).toBeChecked();
    await predecessor.locator('select').selectOption('SS');await predecessor.locator('input[type="number"]').fill('2');
    await testInfo.attach(`predecessor-editor-${viewport.width}`,{body:await page.screenshot(),contentType:'image/png'});
    await frame.locator('#modalSave').click();
    await expect.poll(async()=>(await model(frame)).rows.find(row=>row.id==='B').predecessor).toBe('ASS+2');
    expect((await model(frame)).sched).toEqual(before.sched);
  }
});

test('toolbar controls align without overlap across desktop, tablet and phone while every direct management action remains reachable',async({page},testInfo)=>{
  const frame=await open(page);
  for(const viewport of [{width:1440,height:1000},{width:1024,height:900},{width:390,height:844}]){
    await page.setViewportSize(viewport);
    if(viewport.width===390){await enableMobileEditing(page);await frame.locator('#mobileGanttMore').click();}
    const result=await frame.locator('#ganttToolbar').evaluate(toolbar=>{
      const box=element=>{const r=element.getBoundingClientRect();return {left:r.left,right:r.right,top:r.top,bottom:r.bottom,width:r.width,height:r.height};};
      const items=[...toolbar.querySelectorAll('button,summary,input,select')].filter(el=>!el.classList.contains('project-native-select')&&el.checkVisibility({checkOpacity:true,checkVisibilityCSS:true})&&el.getClientRects().length&&el.getBoundingClientRect().width>2).map(el=>({name:el.id||el.textContent.trim(),...box(el)}));
      const overlaps=[];
      for(let i=0;i<items.length;i++)for(let j=i+1;j<items.length;j++){
        const a=items[i],b=items[j];if(Math.min(a.right,b.right)-Math.max(a.left,b.left)>1&&Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>1)overlaps.push([a.name,b.name]);
      }
      return {bounds:box(toolbar),items,overlaps};
    });
    expect(result.overlaps).toEqual([]);
    for(const item of result.items){expect(item.left).toBeGreaterThanOrEqual(result.bounds.left-1);expect(item.right).toBeLessThanOrEqual(result.bounds.right+1);}
    for(const id of ['departmentsBtn','standardTasksBtn','revisionsBtn','nonWorkingDaysBtn','generateBtn','saveRevisionBtn','printBtn'])await expect(frame.locator('#'+id)).toBeVisible();
    await testInfo.attach(`aligned-toolbar-${viewport.width}`,{body:await page.screenshot(),contentType:'image/png'});
  }
});
