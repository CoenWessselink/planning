import {test,expect} from '@playwright/test';
import {dayPlanningB0} from '../helpers/dayplanning-fixture.mjs';

const ADMIN='cards-owner@cws.test';
const unique=prefix=>`${prefix}-${crypto.randomUUID()}`;
const headers=(baseURL,companyId='',email=ADMIN)=>({Origin:new URL(baseURL).origin,'X-CWS-Local-User-Email':email,...(companyId?{'X-CWS-Company':companyId,Cookie:'cws_company='+companyId}:{})});
async function serverState(request,baseURL,company){const response=await request.get('/api/state?payload=raw-state',{headers:headers(baseURL,company.id)});expect(response.ok(),await response.text()).toBe(true);return{state:await response.json(),version:Number(response.headers()['x-cws-version'])};}
async function saveState(request,baseURL,company,state,version){const response=await request.put('/api/state',{headers:headers(baseURL,company.id),data:{state,baseVersion:version}});expect(response.ok(),await response.text()).toBe(true);return response;}
async function fixture(request,baseURL,state=dayPlanningB0()){
  const response=await request.post('/api/platform',{headers:headers(baseURL,'','local-admin@cws.test'),data:{name:unique('Dagplanning B0'),ownerEmail:ADMIN,status:'active'}});expect(response.status(),await response.text()).toBe(201);
  const company=(await response.json()).company,before=await serverState(request,baseURL,company);
  await saveState(request,baseURL,company,state,before.version);return company;
}
async function openBoard(page,context,baseURL,company,language){
  await context.setExtraHTTPHeaders({"X-CWS-Local-User-Email":ADMIN});
  const selected=await context.request.post('/api/companies',{headers:headers(baseURL),data:{action:'select',companyId:company.id}});expect(selected.ok(),await selected.text()).toBe(true);
  await page.goto('/index.html?app=capaciteit-dagplanning'+(language?'&lang='+language:''),{waitUntil:'domcontentloaded'});await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');await expect(page.locator('#appFrame')).toHaveAttribute('data-loaded-app','capaciteit-dagplanning');
  const frame=page.frameLocator('#appFrame');await expect(frame.locator('[data-testid="dayplanning-board"]')).toHaveAttribute('data-ready','true');return frame;
}

test('kaartinstellingen, tijdlijnzoom en gecontroleerd kopiëren van de zichtbare week', async ({page,context,request,baseURL}) => {
  await page.setViewportSize({width:1680,height:1100});
  const data=dayPlanningB0();
  data.planningAssignments=data.planningAssignments.filter(a=>a.id==='N03');
  const company=await fixture(request,baseURL,data);
  const frame=await openBoard(page,context,baseURL,company);
  const field=k=>frame.locator('[data-dp="'+k+'"]');
  await field('date').fill(data.planningAssignments[0].date);
  if(!await field('cardSize').isVisible())await frame.locator('[data-action=filters]').click();
  await field('cardSize').selectOption('large');
  await field('cardDetail').selectOption('time');
  await field('cardColour').selectOption('project');
  await field('zoom').selectOption('150');
  const block=frame.locator('.dp-block[data-assignment-id="N03"]').first();
  await expect(block).toHaveCSS('height','61px');
  await expect(block.locator('.dp-block-sub').first()).toHaveText('13:00–14:00');
  await expect(block.locator('.dp-card-extra')).toBeVisible();
  expect(await block.evaluate(el=>el.style.getPropertyValue('--dp-card-accent'))).toMatch(/^#[a-f0-9]{6}$/i);
  await expect(field('zoom')).toHaveValue('150');
  await field('cardSize').selectOption('small');
  await expect(block).toHaveCSS('height','30px');
  await field('layout').selectOption('classic');
  await frame.locator('[data-action=copy-week]').click();
  const dialog=frame.getByTestId('dp-series');
  await expect(dialog.locator('[name=interval]')).toHaveValue('7');
  await expect(dialog.locator('[name=count]')).toHaveValue('1');
  expect((await serverState(request,baseURL,company)).state.planningAssignments).toHaveLength(1);
});
