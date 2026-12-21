import {test,expect} from '@playwright/test';

import {DEFAULT_STATE_JSON} from '../../../functions/api/_shared.js';
import {internalCompanyStorage} from '../helpers/internal-company.mjs';

test.use({storageState:internalCompanyStorage});

const PROJECT='STATUS-NEW';
const auth=baseURL=>({'X-CWS-Local-User-Email':'local-admin@cws.test',Origin:new URL(baseURL).origin});
async function seed(request,baseURL){
  const headers=auth(baseURL),before=await request.get('/api/state?payload=raw-state',{headers});const version=Number(before.headers()['x-cws-version']);
  const state=JSON.parse(DEFAULT_STATE_JSON);state.projects={order:['KEEP','DONE'],byId:{KEEP:{id:'KEEP',nr:'KEEP',name:'Bestaand actief',status:'In te plannen',deptHours:{},needHours:0},DONE:{id:'DONE',nr:'DONE',name:'Bestaand gereed',status:'Gereed',deptHours:{},needHours:0}},deptHours:[]};
  state.settings.tables.departments=[{id:'D',name:'Engineering',active:true}];state.departments={order:['D'],byId:{D:{id:'D',name:'Engineering',active:true}}};
  state.templates={activeTaskSetId:'TEMPLATE',taskSets:[{id:'TEMPLATE',name:'Statuscontrole',phases:[{id:'F1',name:'Engineering',dept:'D',tasks:[{id:'T1',name:'Tekenen',days:2,dept:'D'}]}]}]};
  const saved=await request.put('/api/state',{headers:{...headers,'X-CWS-Destructive-Intent':'import','X-CWS-Destructive-Confirm':String(version)},data:{state,baseVersion:version}});expect(saved.ok()).toBe(true);
}
async function open(page,app='projecten'){await page.goto(`/index.html?app=${app}`,{waitUntil:'domcontentloaded'});await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');await expect(page.locator('#appFrame')).toHaveAttribute('data-loaded-app',app);return page.frameLocator('#appFrame');}
async function module(page,app){await page.evaluate(app=>Router.loadApp(app),app);await expect(page.locator('#appFrame')).toHaveAttribute('data-loaded-app',app);return page.frameLocator('#appFrame');}
async function saved(page){expect(await page.evaluate(()=>CWS.persistNow('status-test'))).toBe(true);await expect(page.locator('#storagePill')).toHaveText('Alles opgeslagen');}
const status=page=>page.evaluate(id=>CWS.getState().projects.byId[id]?.status,PROJECT);
const row=f=>f.locator(`#rows tr[data-cws-row-key="${PROJECT}"]`);
async function gantt(page){const f=await module(page,'gantt');await f.locator('#projectSearch').fill(PROJECT);await f.locator(`#projectResults [data-project-id="${PROJECT}"]`).click();return f;}
test.beforeEach(async({request,baseURL})=>seed(request,baseURL));

test('new project becomes planned only after saved Gantt phases; completion, undo, recovery and reopening survive reload',async({page})=>{
  const errors=[];page.on('pageerror',error=>errors.push(error.message));let f=await open(page);
  await expect(f.locator('#tabs .tab')).toHaveText(['Alle','In te plannen','Ingepland','Gereed']);await expect(f.locator('#rows tr')).toHaveCount(1);
  await f.locator('#newProject').click();await expect(f.locator('#npStatus')).toBeDisabled();await expect(f.locator('#npStatus')).toHaveValue('In te plannen');
  await f.locator('#npNr').fill(PROJECT);await f.locator('#npName').fill('Status levenscyclus');await f.locator('#npStart').fill('01-12-2026');await f.locator('#npSave').click();await saved(page);expect(await status(page)).toBe('In te plannen');
  await page.reload();await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');expect(await status(page)).toBe('In te plannen');
  f=await gantt(page);expect(await status(page)).toBe('In te plannen');expect(await page.evaluate(id=>CWS.getState().ganttV2.byProject[id]?.rows?.length||0,PROJECT)).toBe(0);
  const preview=f.locator('#tableRows tr').filter({hasText:'Tekenen'}).first();await preview.locator('.r02-row-select').check();expect(await status(page)).toBe('In te plannen');
  // Target the static row number: the row centre can be an input with its native context menu.
  await preview.locator('td[data-col="rowno"] .rowno-cell').click({button:'right'});await f.locator('#ganttContextMenu [data-ctx-action="open"]').click();await expect(f.locator('#mName')).toHaveValue('Tekenen');await f.locator('#mName').fill('Niet bewaren');await f.locator('#modalClose').click();
  expect(await status(page)).toBe('In te plannen');expect(await page.evaluate(id=>CWS.getState().ganttV2.byProject[id]?.rows?.length||0,PROJECT)).toBe(0);
  await f.locator('.r02-menu>summary').filter({hasText:'Taken & fasen'}).click();await f.locator('#generateBtn').click();await saved(page);expect(await status(page)).toBe('Ingepland');
  await page.reload();await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');expect(await status(page)).toBe('Ingepland');f=await gantt(page);
  await f.locator('#addPhaseBtn').click();await saved(page);expect(await page.evaluate(id=>CWS.getState().ganttV2.byProject[id].rows.filter(r=>r.type==='summary').length,PROJECT)).toBe(2);
  f=await module(page,'projecten');await row(f).locator('select.select-badge').selectOption('Gereed');await saved(page);await expect(row(f)).toHaveCount(0);expect(await status(page)).toBe('Gereed');
  f=await gantt(page);await f.locator('#undoBtn').click();await saved(page);expect(await status(page)).toBe('Gereed');expect(await page.evaluate(id=>CWS.getState().ganttV2.byProject[id].rows.filter(r=>r.type==='summary').length,PROJECT)).toBe(1);
  f=await module(page,'projecten');await f.locator('#tabs .tab').filter({hasText:/^Gereed$/}).click();await expect(row(f)).toHaveCount(1);
  await row(f).locator('[data-key="nr"]').dblclick();await f.locator('#npDelete').click();
  const popup=page.getByRole('alertdialog',{name:'Project verwijderen?',exact:true});
  await expect(popup.locator('#cws-delete-name')).toContainText('Status levenscyclus');
  await expect(popup.locator('#cws-delete-detail')).toContainText('Taken · 1');
  await expect(popup.locator('#cws-delete-detail')).toContainText('Gekoppelde resources · 0');
  await expect(popup.locator('#cws-delete-detail')).toContainText('Ingeplande uren');
  await expect(popup.locator('#cws-delete-detail')).toContainText('30 dagen');
  await popup.locator('[data-delete-confirm]').click();await saved(page);
  await f.locator('#deletedProjects').click();const recovery=f.locator('.r02-trash-item').filter({hasText:PROJECT});await recovery.getByRole('button',{name:'Herstellen',exact:true}).click();await saved(page);await f.locator('.cws-modal').getByRole('button',{name:'Sluiten',exact:true}).last().click();expect(await status(page)).toBe('Gereed');
  await page.reload();await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');f=page.frameLocator('#appFrame');await expect(row(f)).toHaveCount(1);await f.locator('#tabs .tab').filter({hasText:/^Alle$/}).click();await expect(row(f)).toHaveCount(0);
  await f.locator('#tabs .tab').filter({hasText:/^Gereed$/}).click();await row(f).locator('select.select-badge').selectOption('Ingepland');await saved(page);await expect(row(f)).toHaveCount(0);
  await f.locator('#tabs .tab').filter({hasText:/^Alle$/}).click();await expect(row(f)).toHaveCount(1);await page.reload();await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');expect(await status(page)).toBe('Ingepland');
  expect(await page.evaluate(()=>CWS.getState().projects.byId.KEEP.name)).toBe('Bestaand actief');expect(await page.evaluate(()=>CWS.getState().projects.byId.DONE.status)).toBe('Gereed');expect(errors).toEqual([]);
});

test('R15 mobile trash is an explicit editing action with a dated project restore',async({page})=>{
  await page.setViewportSize({width:390,height:844});
  const f=await open(page);
  expect(await page.evaluate(()=>CWS.projects.remove('KEEP').ok)).toBe(true);
  await saved(page);
  await page.reload();await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');
  await expect(f.locator('#mobileProjectMore')).toBeHidden();
  await page.locator('[data-mobile-action="more"]').click();
  await page.locator('[data-mobile-action="mode"]').click();
  await f.locator('#mobileProjectMore').click();
  await f.locator('[data-mobile-project-act="trash"]').click();
  const record=f.locator('.r02-trash-item').filter({hasText:'KEEP'});
  await expect(record.locator('time')).toContainText('Herstellen tot');
  const deletedAt=await page.evaluate(()=>Date.parse(CWS.getState().projectTrash.KEEP.deletedAt));
  expect(Date.parse(await record.locator('time').getAttribute('datetime'))-deletedAt).toBe(30*86400000);
  await record.getByRole('button',{name:'Herstellen',exact:true}).click();
  await saved(page);await expect(record).toHaveCount(0);
  await page.reload();await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');
  await expect(f.locator('#mobileProjectCards')).toContainText('Bestaand actief');
});

test('explicit store saves materialize a detached preview and retain its planned status after reload',async({page})=>{
  let f=await open(page);
  const outcome=await page.evaluate(()=>{
    const model={_previewOnly:true,rows:[{id:'KEEP-F1',name:'Engineering',type:'summary',level:0,department:'D'},{id:'KEEP-T1',name:'Werkelijk opgeslagen taak',type:'task',level:1,parent:'KEEP-F1',department:'D'}],sched:{'KEEP-T1':{start:'2026-12-01',end:'2026-12-02'}},revisions:[]};
    const before=JSON.stringify(model),result=CWS.gantt.saveProjectGantt('KEEP',model,{action:'gantt_save'});
    return {ok:result.ok,callerUnchanged:before===JSON.stringify(model),preview:CWS.getState().ganttV2.byProject.KEEP._previewOnly,status:CWS.getState().projects.byId.KEEP.status};
  });
  expect(outcome).toEqual({ok:true,callerUnchanged:true,preview:undefined,status:'Ingepland'});
  await saved(page);
  await f.locator('#tabs .tab').filter({hasText:/^Ingepland$/}).click();
  await expect(f.locator('#rows tr[data-cws-row-key="KEEP"] select.select-badge')).toHaveValue('Ingepland');
  await f.locator('#tabs .tab').filter({hasText:/^In te plannen$/}).click();await expect(f.locator('#rows tr[data-cws-row-key="KEEP"]')).toHaveCount(0);
  await page.reload();await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');
  expect(await page.evaluate(()=>({status:CWS.getState().projects.byId.KEEP.status,hasPreview:Object.hasOwn(CWS.getState().ganttV2.byProject.KEEP,'_previewOnly'),done:CWS.getState().projects.byId.DONE.status}))).toEqual({status:'Ingepland',hasPreview:false,done:'Gereed'});
});
