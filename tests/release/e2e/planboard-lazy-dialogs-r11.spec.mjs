import {test,expect} from '@playwright/test';
import {dayPlanningB0} from '../helpers/dayplanning-fixture.mjs';

const ADMIN='local-admin@cws.test';
const auth=(baseURL,id='')=>({Origin:new URL(baseURL).origin,'X-CWS-Local-User-Email':ADMIN,...(id?{'X-CWS-Company':id,Cookie:'cws_company='+id}:{})});
async function open({page,context,request,baseURL}){
  const created=await request.post('/api/platform',{headers:auth(baseURL),data:{name:'Lazy planning editor '+crypto.randomUUID(),ownerEmail:ADMIN,status:'active'}});
  expect(created.status(),await created.text()).toBe(201);const company=(await created.json()).company;
  const current=await request.get('/api/state?payload=raw-state',{headers:auth(baseURL,company.id)});
  const saved=await request.put('/api/state',{headers:auth(baseURL,company.id),data:{baseVersion:Number(current.headers()['x-cws-version']),state:dayPlanningB0()}});
  expect(saved.ok(),await saved.text()).toBe(true);
  expect((await context.request.post('/api/companies',{headers:auth(baseURL),data:{action:'select',companyId:company.id}})).ok()).toBe(true);
  await page.goto('/index.html?app=capaciteit-dagplanning');await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');
  const frame=page.frameLocator('#appFrame');await expect(frame.getByTestId('dayplanning-board')).toHaveAttribute('data-ready','true');
  await page.waitForFunction(()=>CWS.getState().meta.v78PostBootIntegrityReason==='after-app-ready');
  return{frame,company};
}
const dialogPaths=['/js/core/planning-settings-dialog.js','/js/core/activity-details-r02.js','/js/core/dayplanning_dialogs.js'];

test('planning copy and server-confirmed save work before editor UI is downloaded',async({page,context,request,baseURL})=>{
  const paths=[];page.on('request',req=>paths.push(new URL(req.url()).pathname));
  const{frame,company}=await open({page,context,request,baseURL});
  const initial=await request.get('/api/state?payload=raw-state',{headers:auth(baseURL,company.id)}),before=await initial.json();
  const copied=await frame.locator('body').evaluate(()=>{
    const source=parent.CWS.getState().planningAssignments.find(row=>row.id==='N03');
    const copy=CWS_DayPlanningDialogs.copyWork(source,source.date,'LAZY-PREVIEW');
    return{id:copy.id,date:copy.date,hours:copy.hours,async:Boolean(copy.then)};
  });
  expect(copied).toMatchObject({id:'LAZY-PREVIEW',async:false});
  await frame.locator('body').evaluate(async()=>{
    const source=CWS_DayPlanningModel.list(parent.CWS.getState()).find(row=>row.id==='N03');
    await CWS_DayPlanningDialogs.saveItems([{...source,notes:'Saved before editor download'}]);
  });
  const readback=await request.get('/api/state?payload=raw-state',{headers:auth(baseURL,company.id)}),after=await readback.json();
  expect(Number(readback.headers()['x-cws-version'])).toBe(Number(initial.headers()['x-cws-version'])+1);
  expect(after.planningAssignments).toHaveLength(before.planningAssignments.length);
  expect(after.planningAssignments.find(row=>row.id==='N03').notes).toBe('Saved before editor download');
  for(const path of dialogPaths)expect(paths).not.toContain(path);
});

test('first editor action opens the latest selected task once and retains notes through a confirmed save',async({page,context,request,baseURL})=>{
  const paths=[];page.on('request',req=>paths.push(new URL(req.url()).pathname));
  const{frame,company}=await open({page,context,request,baseURL});
  for(const path of dialogPaths)expect(paths).not.toContain(path);
  await frame.locator('body').evaluate(async()=>{
    await Promise.all([CWS_DayPlanningDialogs.openAssignment({assignmentId:'N01'}),CWS_DayPlanningDialogs.openAssignment({assignmentId:'N03'})]);
  });
  const dialog=frame.getByTestId('dp-assignment-dialog');await expect(dialog).toHaveCount(1);await expect(dialog.locator('[name=title]')).toHaveValue('Maatcontrole');
  await dialog.locator('[data-activity-tab=comments]').click();await dialog.locator('[name=notes]').fill('First deferred editor save');await dialog.getByTestId('dp-save').click();
  await expect(dialog).toHaveCount(0);
  const readback=await request.get('/api/state?payload=raw-state',{headers:auth(baseURL,company.id)});expect((await readback.json()).planningAssignments.find(row=>row.id==='N03').notes).toBe('First deferred editor save');
  for(const path of dialogPaths)expect(paths.filter(value=>value===path)).toHaveLength(1);
});

test('a failed editor download can be retried without opening a partial task dialog',async({page,context,request,baseURL})=>{
  const{frame}=await open({page,context,request,baseURL});
  await page.route('**/dayplanning_dialogs.js?*',route=>route.abort(),{times:1});
  await frame.locator('body').evaluate(async()=>{await CWS_DayPlanningDialogs.openAssignment({assignmentId:'N03'});});
  await expect(frame.getByTestId('dp-assignment-dialog')).toHaveCount(0);await expect(frame.locator('#toast')).toContainText('Dit venster kon niet worden geladen. Probeer het opnieuw.');
  await frame.locator('body').evaluate(async()=>{await CWS_DayPlanningDialogs.openAssignment({assignmentId:'N03'});});
  await expect(frame.getByTestId('dp-assignment-dialog')).toHaveCount(1);
});
