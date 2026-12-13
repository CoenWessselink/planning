import {test,expect} from '@playwright/test';
import {dayPlanningB0,DAYPLANNING_DATE} from '../helpers/dayplanning-fixture.mjs';

const ADMIN='local-admin@cws.test';
const headers=(baseURL,companyId='')=>({Origin:new URL(baseURL).origin,'X-CWS-Local-User-Email':ADMIN,...(companyId?{'X-CWS-Company':companyId,Cookie:'cws_company='+companyId}:{})});
test('day print retains every booking detail and warnings, only an explicitly extended period introduces work outside the board, and month scale defaults to its full board year',async({page,context,request,baseURL})=>{
  await page.setViewportSize({width:1600,height:1000});
  const created=await request.post('/api/platform',{headers:headers(baseURL),data:{name:'Print snapshot '+crypto.randomUUID(),ownerEmail:ADMIN,status:'active'}});expect(created.ok(),await created.text()).toBe(true);
  const company=(await created.json()).company,previous=await request.get('/api/state?payload=raw-state',{headers:headers(baseURL,company.id)}),state=dayPlanningB0();
  state.planningAssignments.push({...structuredClone(state.planningAssignments.find(row=>row.id==='N03')),id:'FUTURE',title:'Niet zichtbaar bij openen',date:'2026-12-08',sourceAssignmentId:undefined,sourceDate:undefined,sourceDepartmentId:undefined,sourceProjectId:undefined,sourceTaskId:undefined,sourceHours:undefined,hoursSource:'manual-assignment',actualHours:null,remainingHours:null});
  const saved=await request.put('/api/state',{headers:headers(baseURL,company.id),data:{state,baseVersion:Number(previous.headers()['x-cws-version'])}});expect(saved.ok(),await saved.text()).toBe(true);
  const selected=await context.request.post('/api/companies',{headers:headers(baseURL),data:{action:'select',companyId:company.id}});expect(selected.ok(),await selected.text()).toBe(true);
  await page.goto('/index.html?app=capaciteit-dagplanning',{waitUntil:'domcontentloaded'});await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');
  const f=page.frameLocator('#appFrame');await expect(f.getByTestId('dayplanning-board')).toHaveAttribute('data-ready','true');await expect(f.locator('[data-dp="date"]')).toHaveValue(DAYPLANNING_DATE);
  // Wait for the app's deferred integrity report before comparing the full, unmodified snapshot.
  await page.waitForFunction(()=>window.CWS.getState().meta.v78PostBootIntegrityReason==='after-app-ready');
  const before=await page.evaluate(()=>JSON.stringify(CWS.getState())),writes=[];page.on('request',req=>{if(req.method()==='PUT'&&new URL(req.url()).pathname==='/api/state')writes.push(req.url());});
  await f.locator('[data-print-current]').click();await expect(f.locator('#cwsPrintConfirm')).toBeEnabled();const p=f.frameLocator('#cwsPrintPreview');
  await expect(f.locator('#cwsPrint-period')).toHaveValue('current');await expect(f.locator('#cwsPrint-layout')).toHaveValue('timeline');await expect(p.locator('[data-print-row]')).toHaveCount(5);
  await f.locator('#cwsPrint-layout').selectOption('list');
  for(const text of ['Mensuren','Lasbank 1 × 1','Hijsklemmen × 4','Partij B2','Nog niet bevestigd','Waarschuwingen','7 machineuren','15 uur (benodigde mensuren)','12 ingeplande mensuren','× 20 stuks','Nog 1 medewerker(s) nodig.','Partij B2: nog niet bevestigd.'])await expect(p.locator('body')).toContainText(text);
  await expect(p.locator('body')).not.toContainText('Niet zichtbaar bij openen');
  await f.locator('#cwsPrint-period').selectOption('month');await f.locator('#cwsPrint-layout').selectOption('calendar');await expect(p.locator('.cp-day')).toHaveCount(35);await expect(p.locator('[data-print-row]')).toHaveCount(5);await expect(p.locator('.nonwork')).not.toHaveCount(0);
  await expect(p.locator('body')).toContainText('Hijsklemmen × 4');await expect(p.locator('body')).toContainText('Partij B2');await expect(p.locator('body')).not.toContainText('Niet zichtbaar bij openen');
  for(const layout of ['week','timeline']){
    await f.locator('#cwsPrint-layout').selectOption(layout);
    await expect(p.locator('[data-print-row]')).toHaveCount(5);
    if(layout==='week'){
      await expect(p.locator('.cp-week-print thead th[scope=col]').first()).toHaveText('Project / werk');
      await expect(p.locator('.cp-week-print .cp-week-day').first()).toContainText('W50');
    }
    await expect(p.locator('body')).toContainText('Hijsklemmen × 4');
    await f.locator('#cwsPrint-show_resources').uncheck();
    await expect(p.locator('body')).not.toContainText('Hijsklemmen × 4');
    await f.locator('#cwsPrint-show_resources').check();
    await expect(p.locator('body')).not.toContainText('Niet zichtbaar bij openen');
  }
  await f.locator('#cwsPrint-layout').selectOption('calendar');
  await f.locator('#cwsPrint-period').selectOption('custom');
  await f.locator('#cwsPrint-end').fill(DAYPLANNING_DATE);
  await expect(p.locator('[data-print-row]')).toHaveCount(5);
  await f.locator('#cwsPrint-end').fill('2026-12-08');
  await expect(p.locator('[data-print-row]')).toHaveCount(6);
  await expect(p.locator('body')).toContainText('Niet zichtbaar bij openen');
  await f.locator('#cwsPrint-period').selectOption('day');await f.locator('#cwsPrint-anchor').fill('2026-12-08');await expect(p.locator('[data-print-row]')).toHaveCount(0);await expect(p.locator('body')).not.toContainText('Niet zichtbaar bij openen');
  await f.locator('#cwsPrint-extend').check();
  await expect(p.locator('[data-print-row]')).toHaveCount(1);
  await expect(p.locator('body')).toContainText('Niet zichtbaar bij openen');
  await f.getByRole('button',{name:'Annuleren',exact:true}).click();expect(await page.evaluate(()=>JSON.stringify(CWS.getState()))).toBe(before);
  await f.locator('[data-scale="month"]').click();const monthBefore=await page.evaluate(()=>JSON.stringify(CWS.getState()));await f.locator('[data-print-current]').click();await expect(f.locator('#cwsPrintConfirm')).toBeEnabled();
  await expect(f.locator('#cwsPrint-period')).toHaveValue('current');await expect(f.locator('#cwsPrint-layout')).toHaveValue('timeline');await expect(p.locator('body')).toContainText('01-12-2026 t/m 30-11-2027');await expect(p.locator('body')).toContainText('Niet zichtbaar bij openen');
  await f.getByRole('button',{name:'Annuleren',exact:true}).click();expect(await page.evaluate(()=>JSON.stringify(CWS.getState()))).toBe(monthBefore);expect(writes).toEqual([]);
});
