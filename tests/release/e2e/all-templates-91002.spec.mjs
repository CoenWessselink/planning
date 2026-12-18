import {test,expect} from '@playwright/test';
import {dayPlanningB0} from '../helpers/dayplanning-fixture.mjs';

const ADMIN='template-owner@cws.test';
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
test('alle sectorsjablonen doorlopen sjabloonkeuze, genereren en herladen met dezelfde afhankelijkheden', async ({page,context,request,baseURL}) => {
  test.setTimeout(300000);
  await page.setViewportSize({width:1680,height:1100});
  page.on('dialog', d=>d.accept());
  const company=await fixture(request,baseURL);
  await openBoard(page,context,baseURL,company);
  const routes = async app => {
    await page.goto('/index.html?app='+app);
    await expect(page.locator('#appFrame')).toHaveAttribute('data-loaded-app',app);
    return page.frameLocator('#appFrame');
  };
  let frame=await routes('instellingen');
  const scenarios=await frame.locator('body').evaluate(() => window.CWSSectorTemplates.entries.map(({sector,name,phases})=>[sector,name,phases.length]));
  expect(scenarios).toHaveLength(73);
  expect(new Set(scenarios.map(row=>row[0])).size).toBe(12);
  await frame.locator('[data-settings-view="tables"]').click();
  await frame.locator('#settingsCatalog [data-setting-id="fasen"]').click();
  await frame.locator('#tplCatalog').click();
  for (const [sector,name,phaseCount] of scenarios) {
    await frame.getByRole('combobox',{name:'Bedrijfstak'}).selectOption(sector);
    const heading=frame.getByText(name+' · '+sector,{exact:true});
    await heading.click();
    const detail=heading.locator('..');
    await expect(detail.locator('p')).toHaveCount(phaseCount);
    await detail.getByRole('button',{name:'Activeren',exact:true}).click();
    await expect(frame.getByText(name+' · '+sector,{exact:true})).toBeVisible();
  }
  expect(await page.evaluate(()=>CWS.persistNow('sector-templates'))).toBe(true);
  frame=await routes('projecten');
  for(const [index,[,name]] of scenarios.entries()){
    await frame.locator('#newProject').click();
    await frame.locator('#npNr').fill('PROEF-'+index);
    await frame.locator('#npName').fill(name+' praktijkproef');
    await frame.locator('#npStart').fill('07-12-2026');
    await frame.locator('#npTemplate').selectOption({label:name});
    await frame.locator('#npSave').click();
    await expect(frame.locator('#npBackdrop')).not.toBeVisible();
  }
  frame=await routes('gantt');
  for(const [index] of scenarios.entries()){
    await frame.locator('#projectSel').selectOption('PROEF-'+index);
    const generate=frame.locator('#generateBtn');
    if(!await generate.isVisible())await frame.locator('.r02-menu>summary').filter({hasText:'Taken & fasen'}).click();
    await generate.click();
    const expected=await page.evaluate(name=>{const t=CWS.getState().templates.taskSets.find(t=>t.name===name);return t.phases.reduce((n,p)=>n+1+p.tasks.length,0);},scenarios[index][1]);
    await expect(frame.locator('#tableRows tr[data-id]')).toHaveCount(expected);
    expect(await page.evaluate(()=>CWS.persistNow('sector-project'))).toBe(true);
  }
  await page.reload();
  const saved=(await serverState(request,baseURL,company)).state;
  for(const [index,[,name]] of scenarios.entries()){
    const id='PROEF-'+index, project=saved.projects.byId[id], model=saved.ganttV2.byProject[id];
    const template=saved.templates.taskSets.find(t=>t.id===project.templateId);
    expect(template.name).toBe(name);
    const tasks=model.rows.filter(row=>row.type!=='summary');
    expect(tasks.map(t=>t.name)).toEqual(template.phases.flatMap(p=>p.tasks.map(t=>t.name)));
    for(let i=1;i<tasks.length;i++)expect(tasks[i].predecessor).toBe(tasks[i-1].id+'FS');
    expect(saved.planningAssignments.filter(a=>a.projectId===id)).toHaveLength(0);
  }
});

test('sector defaults only apply to new phase tasks and preserve hours after reopening',async({page,context,request,baseURL})=>{
  const company=await fixture(request,baseURL);
  await openBoard(page,context,baseURL,company);
  await page.goto('/index.html?app=instellingen');
  const frame=page.frameLocator('#appFrame');
  await frame.locator('[data-settings-view="tables"]').click();
  await frame.locator('#settingsCatalog [data-setting-id="fasen"]').click();
  await frame.locator('#tplCatalog').click();
  const detail=frame.locator('details').filter({has:frame.getByText('Activeren',{exact:true})}).first();
  await detail.locator('summary').click();
  const box=detail.locator('fieldset').first();
  await box.locator('input').first().fill('6.25');
  await box.locator('input').last().fill('2');
  await box.locator('select').selectOption({index:1});
  const dept=await box.locator('select').inputValue();
  expect(dept).toBeTruthy();
  await detail.getByRole('button',{name:'Activeren',exact:true}).click();
  expect(await page.evaluate(()=>CWS.persistNow('sector-defaults'))).toBe(true);
  const {state}=await serverState(request,baseURL,company);
  const template=state.templates.taskSets.find(x=>x.catalogId&&x.phases[0].tasks[0].hours===6.25);
  expect(template.phases[0].tasks[1]).toMatchObject({dept,days:2,hours:6.25});
  expect(template.phases[1].tasks[0]).toMatchObject({dept:'',days:1,hours:0});
});
