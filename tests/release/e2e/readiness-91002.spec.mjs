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
for(const [profile,count] of Object.entries({Bouw:5,Staalbouw:7,Montage:6,Installatie:5,Productie:6,Service:4})){
  test('release conditions '+profile, async({page,context,request,baseURL},info)=>{
    const company=await fixture(request,baseURL);
    const frame=await openBoard(page,context,baseURL,company);
    let dialog=await editWork(frame,'N02');
    const before=(await serverState(request,baseURL,company)).state;
    await dialog.locator('[data-check-profile]').selectOption(profile);
    await dialog.locator('[data-add-checks]').click();
    await dialog.locator('[data-add-checks]').click();
    const rows=dialog.locator('[data-requirement-index]');
    await expect(rows).toHaveCount(count);
    await dialog.locator('[data-release-review] summary').click();
    await expect(dialog.locator('[data-release-review]')).toContainText('Werkplek',{ignoreCase:true});
    await dialog.locator('[name=status]').selectOption('bezig');
    await dialog.getByTestId('dp-save').click();
    await expect(dialog.getByTestId('dp-dialog-errors')).toBeVisible();
    await dialog.locator('[name=status]').selectOption('gepland');
    await saveDialog(dialog);
    const after=(await serverState(request,baseURL,company)).state;
    const saved=after.planningAssignments.find(a=>a.id==='N02');
    expect(saved.requirements).toHaveLength(count);
    expect(saved.requirements.every(r=>r.status==='pending'&&r.critical)).toBeTruthy();
    expect(before.projects.deptHours).toEqual(after.projects.deptHours);
    dialog=await editWork(frame,'N02');
    await expect(dialog.locator('[data-requirement-index]')).toHaveCount(count);
    if(profile==='Staalbouw')await page.screenshot({path:info.outputPath('staalbouw.png')});
  });
}
