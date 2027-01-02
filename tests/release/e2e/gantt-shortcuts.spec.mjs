import {enableMobileEditing} from '../helpers/mobile-view.mjs';
import {showCalendarYear} from '../helpers/calendar-year.mjs';
import {test, expect} from '@playwright/test';

import {DEFAULT_STATE_JSON} from '../../../functions/api/_shared.js';
import {internalCompanyStorage} from '../helpers/internal-company.mjs';

test.use({storageState:internalCompanyStorage});

const PROJECT='shortcut-project';
const auth={'X-CWS-Local-User-Email':'local-admin@cws.test'};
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
  state.settings.calendar={workweek:{1:true,2:true,3:true,4:true,5:true,6:false,7:false},overrides:{'2026-12-25':true}};
  state.projects={order:[PROJECT],byId:{[PROJECT]:{id:PROJECT,nr:'UI-012',name:'Planning behouden',status:'Ingepland',start:'30-11-2026',needHours:80,deptHours:{PR:80}}},deptHours:[{id:'budget',projectId:PROJECT,deptId:'PR',hours:80}]};
  const rows=[{id:'A',name:'Productie',type:'task',level:0,parent:'',department:'PR',hoursMode:'manual',hoursSource:'manual',manualHours:40,hours:40,colorKey:'c1'},{id:'B',name:'Controle',type:'task',level:0,parent:'',department:'PR',hoursMode:'manual',hoursSource:'manual',manualHours:8,hours:8,colorKey:'c2',predecessor:'AFS'}];
  const sched={A:{start:'2026-11-30',end:'2026-12-04',workdays:5,explicitRange:true},B:{start:'2026-12-07',end:'2026-12-07',workdays:1,explicitRange:true}};
  state.ganttV2.byProject={[PROJECT]:{rows,sched,revisions:[{id:'REV',revNo:'R01',revisionDate:'2026-11-26',status:'Definitief',description:'Goedgekeurd',snapshot:{rows:structuredClone(rows),sched:structuredClone(sched),meta:{capacityExcludedFromRevision:true,capacityRevisionIsolation:'r02-revision-readonly-local-isolation'}}}]}};
  state.templates={activeTaskSetId:'TPL',taskSets:[{id:'TPL',name:'Standaard staalbouw',phases:[{id:'F1',name:'Werkvoorbereiding',tasks:[{id:'T1',name:'Tekenwerk',days:2,hours:16,dept:'PR',colorKey:'c1'}]}]}]};
  const response=await request.put('/api/state',{headers:{...auth,Origin:new URL(baseURL).origin,'X-CWS-Destructive-Intent':'import','X-CWS-Destructive-Confirm':String(before.version)},data:{baseVersion:before.version,state}});
  expect(response.ok(),await response.text()).toBe(true);
}
async function open(page){
  await page.goto('/index.html?app=gantt',{waitUntil:'domcontentloaded'});
  await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');
  await expect(page.locator('#appFrame')).toHaveAttribute('data-loaded-app','gantt');
  const frame=await (await page.locator('#appFrame').elementHandle()).contentFrame();
  await expect(frame.locator('#tableRows tr[data-id]')).toHaveCount(2);
  return frame;
}
async function popup(page,gantt,button,key){
  await gantt.locator(`#${button}`).click();
  const modal=page.locator('.cws-planning-settings-dialog');
  await expect(modal).toBeVisible();
  const editor=page.frameLocator(`iframe[data-planning-settings="${key}"]`);
  if(key!=='kalender')await expect(editor.locator('.cws-settings-popup-primary')).toBeVisible();
  else await expect(editor.locator('#calendarGrid .r02-calendar-month')).toHaveCount(12);
  return {modal,editor};
}
async function closePopup(page){await page.locator('.cws-planning-settings-dialog').getByRole('button',{name:'Sluiten',exact:true}).last().click();await expect(page.locator('.cws-planning-settings-dialog')).toHaveCount(0);}
async function persist(page){expect(await page.evaluate(()=>CWS.persistNow('gantt-shortcuts-proof'))).toBe(true);await expect(page.locator('#storagePill')).toHaveText('Alles opgeslagen');}

test.use({viewport:{width:1440,height:1000}});
test.beforeEach(async({request,baseURL})=>seed(request,baseURL));

test('compact row actions stay on the left and higher task bars remain centered in aligned rows',async({page},testInfo)=>{
  await page.addInitScript(()=>{
    localStorage.setItem('cws.gantt.r02.preferences',JSON.stringify({panelWidth:520}));
    localStorage.setItem('cws.gantt.columnOrder.v28',JSON.stringify(['name','start','rowno','end','hours','actions']));
  });
  const frame=await open(page);
  expect(await frame.locator('#ganttHead th').evaluateAll(nodes=>nodes.map(node=>node.dataset.col))).toEqual(['actions','name','start','rowno','end','hours']);
  const geometry=()=>frame.evaluate(()=>{
    const box=node=>{const r=node.getBoundingClientRect();return {left:r.left,right:r.right,top:r.top,height:r.height,width:r.width};};
    return {pane:box(document.querySelector('.table-pane')),actions:box(document.querySelector('#tableRows tr[data-id="B"] [data-col="actions"]')),buttons:[...document.querySelectorAll('#tableRows tr[data-id="B"] [data-action]')].map(box),rows:[...document.querySelectorAll('#tableRows tr[data-id]')].map(box),lanes:[...document.querySelectorAll('#lanes .lane')].slice(0,2).map(box),bars:[...document.querySelectorAll('#lanes .bar-continuous-task')].map(box)};
  });
  let g=await geometry();expect(g.buttons).toHaveLength(6);expect(g.actions.left).toBeCloseTo(g.pane.left,0);
  for(const button of g.buttons){expect(button.width).toBe(22);expect(button.height).toBe(24);expect(button.left).toBeGreaterThanOrEqual(g.pane.left);expect(button.right).toBeLessThanOrEqual(g.pane.right);}
  for(let i=0;i<2;i++){expect(g.bars[i].height).toBe(24);expect(g.rows[i].top).toBeCloseTo(g.lanes[i].top,0);expect(g.rows[i].height).toBeCloseTo(g.lanes[i].height,0);expect(g.bars[i].top+12).toBeCloseTo(g.lanes[i].top+g.lanes[i].height/2,0);}
  await frame.locator('.table-pane').evaluate(el=>{el.scrollLeft=el.scrollWidth-el.clientWidth;});
  g=await geometry();expect(g.actions.left).toBeCloseTo(g.pane.left,0);
  const primary=await frame.locator('#addTaskBtn').boundingBox(),shortcut=await frame.locator('.r12-shortcut-row').boundingBox();
  const board=await frame.locator('#boardWrap').boundingBox();
  expect(primary.y).toBeGreaterThanOrEqual(shortcut.y+shortcut.height);
  expect(board.y-(primary.y+primary.height)).toBeGreaterThanOrEqual(0);
  expect(board.y-(primary.y+primary.height)).toBeLessThan(20);
  await testInfo.attach('gantt-compact-left-controls',{body:await page.screenshot(),contentType:'image/png'});
});

test('all four management shortcuts open directly and closing preserves the active Gantt, selection and saved data',async({page,request},testInfo)=>{
  const frame=await open(page),before=await snapshot(request);
  await frame.locator('#tableRows tr[data-id="B"] .r02-row-select').check();
  await frame.evaluate(()=>window.__shortcutIdentity='same-gantt');
  const selection=await frame.evaluate(()=>CWS_GanttFrameAPI.getUi());
  for(const [button,key,expected]of [['departmentsBtn','afdelingen','Productie'],['standardTasksBtn','taken','Standaard staalbouw'],['nonWorkingDaysBtn','kalender','Maandag']]){
    const {editor}=await popup(page,frame,button,key);await expect(editor.locator('body')).toContainText(expected);
    await expect(page.locator('#appFrame')).toHaveAttribute('data-loaded-app','gantt');
    await testInfo.attach(`gantt-popup-${key}`,{body:await page.screenshot(),contentType:'image/png'});
    await closePopup(page);expect(await frame.evaluate(()=>window.__shortcutIdentity)).toBe('same-gantt');
    expect(await frame.evaluate(()=>CWS_GanttFrameAPI.getUi())).toEqual(selection);await expect(frame.locator('#'+button)).toBeFocused();
  }
  await frame.locator('#revisionsBtn').click();await expect(frame.locator('#modalTitle')).toHaveText('Planningrevisies');await expect(frame.locator('.revision-table')).toContainText('R01');await frame.locator('#modalClose').click();
  const after=await snapshot(request);expect(after.version).toBe(before.version);expect(after.state).toEqual(before.state);
});

test('department and standard task edits use the existing settings store and survive reload without changing the project',async({page,request})=>{
  let frame=await open(page);const before=(await snapshot(request)).state;
  let {editor}=await popup(page,frame,'departmentsBtn','afdelingen');
  const name=editor.locator('tbody td[data-key="name"]').first();await name.fill('Productie en lassen');await name.press('Tab');await persist(page);await closePopup(page);
  await expect(frame.locator('#deptSel option[value="PR"]')).toHaveText('Productie en lassen');
  ({editor}=await popup(page,frame,'standardTasksBtn','taken'));
  await editor.getByLabel('Templatenaam',{exact:true}).fill('Staalbouw compleet');await editor.locator('#tplSaveName').click();await persist(page);await closePopup(page);
  await expect(frame.locator('#templateSel option[value="TPL"]')).toHaveText('Template: Staalbouw compleet');
  const saved=(await snapshot(request)).state;expect(saved.settings.tables.departments[0].name).toBe('Productie en lassen');expect(saved.templates.taskSets[0].name).toBe('Staalbouw compleet');expect(saved.projects).toEqual(before.projects);expect(saved.ganttV2.byProject[PROJECT]).toEqual(before.ganttV2.byProject[PROJECT]);
  frame=await open(page);({editor}=await popup(page,frame,'standardTasksBtn','taken'));await expect(editor.getByLabel('Templatenaam',{exact:true})).toHaveValue('Staalbouw compleet');
});

test('calendar popup saves working-week and date changes, updates Gantt shading and reopens at the same project',async({page,request})=>{
  const frame=await open(page),before=(await snapshot(request)).state;
  const {editor}=await popup(page,frame,'nonWorkingDaysBtn','kalender');await expect(editor.locator('#calendarBack')).toBeHidden();
  await editor.getByLabel('Zaterdag werkdag',{exact:true}).check();
  await showCalendarYear(editor,2026);
  const date='2026-12-02';
  await editor.locator(`[data-date="${date}"]`).click();await persist(page);await closePopup(page);
  const after=(await snapshot(request)).state;expect(after.settings.calendar.workweek[6]).toBe(true);expect(after.settings.calendar.overrides[date]).toBe(true);expect(after.settings.calendar.overrides['2026-12-25']).toBe(true);expect(after.projects).toEqual(before.projects);expect(after.ganttV2.byProject[PROJECT]).toEqual(before.ganttV2.byProject[PROJECT]);
  expect(await frame.evaluate(()=>CWS_GanttFrameAPI.getUi().projectId)).toBe(PROJECT);
  await expect(frame.locator(`.nonwork-shade[data-iso="${date}"]`).first()).toBeVisible();
  const reopened=await popup(page,frame,'nonWorkingDaysBtn','kalender');await expect(reopened.editor.getByLabel('Zaterdag werkdag',{exact:true})).toBeChecked();
  await showCalendarYear(reopened.editor,2026);
  await expect(reopened.editor.locator(`[data-date="${date}"]`)).toHaveClass(/exception/);
});

test('mobile shortcuts use the same popup editors and Escape returns to the planning',async({page},testInfo)=>{
  await page.setViewportSize({width:390,height:844});const frame=await open(page);await enableMobileEditing(page);await frame.locator('#mobileGanttMore').click();
  const {modal,editor}=await popup(page,frame,'departmentsBtn','afdelingen');
  const box=await modal.boundingBox();expect(box.x).toBeGreaterThanOrEqual(0);expect(box.x+box.width).toBeLessThanOrEqual(391);
  await expect(editor.locator('tbody td[data-key="name"]').first()).toHaveText('Productie');
  await testInfo.attach('gantt-mobile-settings-popup',{body:await page.screenshot(),contentType:'image/png'});
  await editor.locator('body').press('Escape');await expect(modal).toHaveCount(0);await expect(page.locator('#appFrame')).toHaveAttribute('data-loaded-app','gantt');
});


test('Escape closes only the active nested settings editor before returning to Gantt',async({page,request})=>{
  const gantt=await open(page),before=await snapshot(request);
  let {editor}=await popup(page,gantt,'departmentsBtn','afdelingen');
  await editor.getByRole('button',{name:'Kolommen',exact:true}).click();
  await expect(editor.locator('.cws-modal-overlay')).toHaveCount(2);
  await expect(editor.locator('.cws-modal-overlay').last()).toContainText('Kolommen beheren');
  await editor.locator('body').press('Escape');
  await expect(editor.locator('.cws-modal-overlay')).toHaveCount(1);
  await expect(page.locator('.cws-planning-settings-dialog')).toBeVisible();
  await expect(editor.locator('tbody td[data-key="name"]').first()).toHaveText('Productie');
  await closePopup(page);
  ({editor}=await popup(page,gantt,'standardTasksBtn','taken'));
  await editor.locator('#tplRows .tpl-pred-pick').first().click();
  await expect(editor.locator('.modal-backdrop.show')).toHaveCount(2);
  await editor.locator('.tpl-pred-select').press('Escape');
  await expect(editor.locator('.modal-backdrop.show')).toHaveCount(1);
  await expect(page.locator('.cws-planning-settings-dialog')).toBeVisible();
  await expect(editor.getByLabel('Templatenaam',{exact:true})).toHaveValue('Standaard staalbouw');
  await editor.locator('body').press('Escape');
  await expect(page.locator('.cws-planning-settings-dialog')).toHaveCount(0);
  await expect(gantt.locator('#standardTasksBtn')).toBeFocused();
  expect(await snapshot(request)).toEqual(before);
});
