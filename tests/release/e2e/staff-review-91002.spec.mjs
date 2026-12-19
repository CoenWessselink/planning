import {openPlanboardMore} from '../helpers/planboard-more.mjs';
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
test('a planner submits a staff request, an administrator reviews it and the plan remains unchanged',async({browser,page,context,request,baseURL},info)=>{
  const data=dayPlanningB0();
  data.planningAssignments.find(row=>row.id==='N02').staffPlan={staffSource:'hire',jobRole:'Monteur'};
  const company=await fixture(request,baseURL,data);
  const adminFrame=await openBoard(page,context,baseURL,company);
  const before=await serverState(request,baseURL,company);
  const planner='planner-'+crypto.randomUUID()+'@example.test';
  const create=await request.put('/api/users',{headers:headers(baseURL,company.id),data:{email:planner,role:'planner',active:true,displayName:'Planning'}});
  expect(create.ok(),await create.text()).toBe(true);
  const other=await browser.newContext({baseURL,extraHTTPHeaders:{'X-CWS-Local-User-Email':planner}});
  try{
    const selected=await other.request.post('/api/companies',{headers:{Origin:new URL(baseURL).origin},data:{action:'select',companyId:company.id}});
    expect(selected.ok(),await selected.text()).toBe(true);
    const otherPage=await other.newPage();
    await otherPage.goto('/index.html?app=capaciteit-dagplanning');
    const plannerFrame=otherPage.frameLocator('#appFrame');
    const open=async frame=>{
      await openPlanboardMore(frame);
      await frame.locator('[data-action=staff-requests]').click();
      const dlg=frame.getByTestId('dp-staff-requests');
      await dlg.locator('[data-staff-query]').fill('No such job');
      await expect(dlg.locator('[data-staff-item]')).toBeHidden();
      await dlg.locator('[data-staff-query]').fill('Mont');
      await dlg.locator('[data-staff-item="N02"]').click();
      await expect(dlg).toContainText('Monteur');
      return dlg;
    };
    const intake=await open(plannerFrame);
    await intake.locator('[data-staff-note]').fill('Twee monteurs');
    await intake.locator('[data-staff-action=submit]').click();
    await expect(intake.locator('[data-staff-action=withdraw]')).toBeVisible();
    await expect(intake.locator('[data-staff-action=approve]')).toHaveCount(0);
    const review=await open(adminFrame);
    await expect(review).toContainText('Twee monteurs');
    await review.locator('[data-staff-action=reject]').click();
    await expect(review.getByRole('alert')).toContainText('reden');
    await review.locator('[data-staff-note]').fill('Afgestemd met teamleider');
    await review.locator('[data-staff-action=approve]').click();
    await expect(review.locator('h3').first()).toContainText('Goedgekeurd');
    await review.screenshot({path:info.outputPath('staff-review.png')});
    await intake.getByRole('button',{name:'Vernieuwen',exact:true}).click();
    await expect(intake).toContainText('Afgestemd met teamleider');
    await expect(intake.locator('[data-staff-action]')).toHaveCount(0);
    const after=await serverState(request,baseURL,company);
    expect(after.state.planningAssignments).toEqual(before.state.planningAssignments);
    after.state.planningAssignments.find(row=>row.id==='N02').staffPlan.jobRole='Lasser';
    await saveState(request,baseURL,company,after.state,after.version);
    await intake.getByRole('button',{name:'Vernieuwen',exact:true}).click();
    await expect(intake.getByRole('alert')).toContainText('gewijzigd');
    await Promise.all([otherPage.waitForEvent('domcontentloaded'),intake.getByRole('button',{name:'Planning opnieuw laden'}).click()]);
    await openPlanboardMore(plannerFrame);
    await plannerFrame.locator('[data-action=staff-requests]').click();
    await intake.locator('[data-staff-item="N02"]').click();
    await expect(intake.locator('h3').first()).toContainText('Opnieuw indienen');
    await expect(intake.locator('[data-staff-action=submit]')).toBeVisible();
    await expect(intake).toContainText('Lasser');
  }finally{await other.close();}
});
