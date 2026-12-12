import {test,expect} from '@playwright/test';
import {readFile} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {dayPlanningB0,DAYPLANNING_B0 as B0,DAYPLANNING_DATE} from '../helpers/dayplanning-fixture.mjs';

const ADMIN='local-admin@cws.test';
const unique=prefix=>`${prefix}-${crypto.randomUUID()}`;
const headers=(baseURL,companyId='',email=ADMIN)=>({Origin:new URL(baseURL).origin,'X-CWS-Local-User-Email':email,...(companyId?{'X-CWS-Company':companyId,Cookie:'cws_company='+companyId}:{})});
async function serverState(request,baseURL,company){const response=await request.get('/api/state?payload=raw-state',{headers:headers(baseURL,company.id)});expect(response.ok(),await response.text()).toBe(true);return{state:await response.json(),version:Number(response.headers()['x-cws-version'])};}
async function saveState(request,baseURL,company,state,version){const response=await request.put('/api/state',{headers:headers(baseURL,company.id),data:{state,baseVersion:version}});expect(response.ok(),await response.text()).toBe(true);return response;}
async function fixture(request,baseURL,state=dayPlanningB0()){
  const response=await request.post('/api/platform',{headers:headers(baseURL),data:{name:unique('Dagplanning B0'),ownerEmail:ADMIN,status:'active'}});expect(response.status(),await response.text()).toBe(201);
  const company=(await response.json()).company,before=await serverState(request,baseURL,company);
  await saveState(request,baseURL,company,state,before.version);return company;
}
async function openBoard(page,context,baseURL,company,language){
  const selected=await context.request.post('/api/companies',{headers:headers(baseURL),data:{action:'select',companyId:company.id}});expect(selected.ok(),await selected.text()).toBe(true);
  await page.goto('/index.html?app=capaciteit-dagplanning'+(language?'&lang='+language:''),{waitUntil:'domcontentloaded'});await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');await expect(page.locator('#appFrame')).toHaveAttribute('data-loaded-app','capaciteit-dagplanning');
  const frame=page.frameLocator('#appFrame');await expect(frame.locator('[data-testid="dayplanning-board"]')).toHaveAttribute('data-ready','true');return frame;
}
async function expectTotals(frame,{required=B0.required,planned=B0.planned,unassigned=B0.unassigned,roster=B0.roster}={}){for(const [key,value]of Object.entries({required,planned,unassigned,roster}))await expect(frame.getByTestId('dp-metric-'+key)).toHaveText(String(value));}
async function editWork(frame,id){await frame.locator(`.dp-block[data-assignment-id="${id}"]`).last().dblclick({position:{x:35,y:18}});const dialog=frame.getByTestId('dp-assignment-dialog');await expect(dialog).toBeVisible();return dialog;}
async function saveDialog(dialog){await dialog.getByTestId('dp-save').click();await expect(dialog).not.toBeVisible();}
test('staff request and production details preserve real bookings and hours',async({page,context,request,baseURL},info)=>{
  const company=await fixture(request,baseURL);
  const frame=await openBoard(page,context,baseURL,company);
  const before=(await serverState(request,baseURL,company)).state.planningAssignments.find(a=>a.id==='N02');
  const dialog=await editWork(frame,'N02');
  await dialog.locator('[data-staff-plan] summary').click();
  const field=name=>dialog.locator('[name="'+name+'"]');
  await field('jobRole').fill('Monteur');
  await field('staffSource').selectOption('hire');
  await field('preferred').selectOption('PIET');
  for(const [name,value] of Object.entries({percent:'50',sequence:'2',travelHours:'0,5',setupHours:'1',overtimeHours:'0,25',transportNote:'Bus 1'}))
    await field(name).fill(value);
  await saveDialog(dialog);
  const result=(await serverState(request,baseURL,company)).state.planningAssignments.find(a=>a.id==='N02');
  expect(result.staffPlan).toEqual({jobRole:'Monteur',staffSource:'hire',preferred:'PIET',percent:50,sequence:2,travelHours:0.5,setupHours:1,overtimeHours:0.25,transportNote:'Bus 1'});
  expect(result.employeeIds).toEqual(before.employeeIds);
  expect(result.hours).toBe(before.hours);
  await page.reload({waitUntil:'domcontentloaded'});
  await expect(frame.getByTestId('dayplanning-board')).toHaveAttribute('data-ready','true');
  await editWork(frame,'N02');
  await dialog.locator('[data-staff-plan] summary').click();
  await expect(field('preferred')).toHaveValue('PIET');
  await expect(field('transportNote')).toHaveValue('Bus 1');
  await field('setupHours').scrollIntoViewIfNeeded();
  await page.screenshot({path:info.outputPath('staff.png')});
  await field('setupHours').fill('8');
  await dialog.getByTestId('dp-save').click();
  await expect(dialog.getByTestId('dp-dialog-errors')).toContainText('omstellen');
});
