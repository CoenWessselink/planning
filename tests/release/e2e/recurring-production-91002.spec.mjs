import {test,expect} from '@playwright/test';
import {dayPlanningB0} from '../helpers/dayplanning-fixture.mjs';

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
test('weekly series previews, saves once, resets approvals and retains the original',async({page,context,request,baseURL},info)=>{
  const data=dayPlanningB0();
  const original=data.planningAssignments.find(a=>a.id==='N03');
  original.actualHours=0.5;
  original.requirements=[{id:'condition',label:'Tekening',type:'drawing',critical:true,status:'ready'}];
  const company=await fixture(request,baseURL,data),frame=await openBoard(page,context,baseURL,company);
  const select=()=>frame.locator('.dp-block[data-assignment-id="N03"]').last().click({position:{x:30,y:12}});
  await select();
  await frame.locator('[data-action=repeat-series]').click();
  const dialog=frame.getByTestId('dp-series');
  await expect(dialog.locator('tbody tr')).toHaveCount(2);
  await expect(dialog.locator('tbody')).toContainText('2026-12-14');
  expect((await serverState(request,baseURL,company)).state.planningAssignments).toHaveLength(5);
  await dialog.locator('[name=interval]').selectOption('month');
  await expect(dialog.locator('tbody')).toContainText('2027-01-07');
  await dialog.locator('[name=interval]').selectOption('7');
  await expect(dialog.locator('.dp-warning-text').filter({hasText:'Tekening'})).toHaveCount(1);
  await dialog.screenshot({path:info.outputPath('series.png')});
  await dialog.getByTestId('dp-series-save').click();
  await expect(dialog).toHaveCount(0);
  const result=(await serverState(request,baseURL,company)).state;
  expect(result.planningAssignments).toHaveLength(7);
  const copies=result.planningAssignments.filter(a=>a.id.startsWith('repeat_'));
  expect(copies.map(a=>a.date).sort()).toEqual(['2026-12-14','2026-12-21']);
  for(const copy of copies){
    expect(copy.actualHours).toBeNull();
    expect(copy.employeeIds).toEqual(['JAN']);
    expect(copy.requirements[0].status).toBe('pending');
    expect(copy.releaseStatus).toBe('concept');
    expect(copy.sourceAssignmentId).toBeFalsy();
  }
  expect(result.planningAssignments.find(a=>a.id==='N03').actualHours).toBe(0.5);
  await frame.locator('[data-action=repeat-series]').click();
  await expect(dialog.getByTestId('dp-series-save')).toBeDisabled();
});
test('production order uses duration, start time and gap and rejects overflow',async({page,context,request,baseURL},info)=>{
  const company=await fixture(request,baseURL),frame=await openBoard(page,context,baseURL,company);
  for(const id of ['N01','N02'])await frame.locator('.dp-block[data-assignment-id="'+id+'"]').last().click({position:{x:30,y:12},modifiers:id==='N02'?['Control']:[]});
  await frame.locator('[data-action=sequence]').click();
  const dialog=frame.getByTestId('dp-series'),save=dialog.getByTestId('dp-series-save');
  await dialog.locator('[name=start]').fill('22:00');
  await expect(save).toBeDisabled();
  await dialog.locator('[name=start]').fill('07:00');
  await dialog.locator('[name=gap]').fill('15');
  await expect(dialog.locator('tbody')).toContainText('09:15');
  await page.screenshot({path:info.outputPath('production-order.png')});
  await save.click();
  await expect(dialog).toHaveCount(0);
  const result=(await serverState(request,baseURL,company)).state;
  const second=result.planningAssignments.find(a=>a.id==='N02');
  expect([second.startTime,second.endTime,second.staffPlan.sequence,second.hours]).toEqual(['09:15','12:15',2,6]);
});
