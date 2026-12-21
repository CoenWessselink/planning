import {test,expect} from '@playwright/test';

for(const [lang,width,sector]of [['nl',1440,'staalbouwer'],['en',390,'afbouw'],['de',390,'projectontwikkelaar']]){
 test('guided trial keeps industry, resumes company setup and opens first project from Gantt in '+lang,async({page,baseURL})=>{
  expect(new URL(baseURL).hostname).toBe('127.0.0.1');
  const suffix=crypto.randomUUID().slice(0,8),payments=[],errors=[];
  await page.setExtraHTTPHeaders({'X-CWS-Local-User-Email':'guided-'+suffix+'@example.test'});
  await page.setViewportSize({width,height:900});page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(/^\/(betalen\/|api\/billing\/checkout)/.test(new URL(r.url()).pathname))payments.push(r.url());});
  const path='/beheer/?'+new URLSearchParams({trial:'1',guided:'1',lang,sector});
  await page.goto(path);
  await expect(page.locator('[data-trial-journey]')).toHaveAttribute('data-trial-journey','1');
  await expect(page.locator('#field-starterSector')).toHaveValue(sector);
  await expect(page.locator('#field-starterSector option')).toHaveCount(25);
  await page.locator('#field-name').fill('Guided '+suffix);await page.locator('#field-displayName').fill('Example owner');
  await page.locator('#dialogSubmit').click();
  await page.reload();
  await expect(page.locator('#field-startTrial')).toHaveValue('1');
  await page.locator('[data-wizard-back]').click();await expect(page.locator('#field-name')).toHaveValue('Guided '+suffix);await expect(page.locator('#field-starterSector')).toHaveValue(sector);
  await page.locator('#dialogSubmit').click();await page.locator('#dialogSubmit').click();
  const request=page.waitForResponse(r=>r.request().method()==='POST'&&new URL(r.url()).pathname==='/api/companies');await page.locator('#dialogSubmit').click();
  const response=await request;expect(response.status()).toBe(201);const {company}=await response.json();
  expect(company.trialStart.sector).toBe(sector);expect(company.starterDemo.sector).toBe(sector);
  await expect(page.locator('[data-trial-journey]')).toHaveAttribute('data-trial-journey','2');
  await page.locator('#dialogSubmit').click();
  await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');await expect(page.locator('#trialStartGuide')).toBeVisible();
  expect(await page.evaluate(()=>CWSCompany.get().company.trialStart.sector)).toBe(sector);
  expect(await page.evaluate(()=>CWS.getState().ganttV2.byProject['CWS-DEMO-P1'].rows.filter(r=>r.type==='task'&&!r.milestone).length)).toBe(4);
  await page.locator('[data-trial-open-gantt]').click();await expect(page.locator('#appFrame')).toHaveAttribute('data-active-app','gantt');
  await page.locator('[data-trial-first-project]').click();
  const project=page.frameLocator('#appFrame');await expect(project.locator('#npBackdrop')).toHaveAttribute('aria-hidden','false');
  if(width<768)await expect(page.locator('html')).toHaveAttribute('data-mobile-mode','edit');
  await expect(project.locator('#npName')).toHaveValue('');await project.locator('#npClose').click();
  if(width<768){
    await page.locator('[data-mobile-action=currentMode]').click();
    await page.locator('#mobileSheet [data-mobile-action=mode]').click();
    await expect(page.locator('html')).toHaveAttribute('data-mobile-mode','view');
    await page.locator('[data-trial-first-project]').click();
    await expect(page.locator('html')).toHaveAttribute('data-mobile-mode','edit');
    await expect(project.locator('#npBackdrop')).toHaveAttribute('aria-hidden','false');
    await expect(project.locator('#npName')).toHaveValue('');
    await project.locator('#npClose').click();
  }
  await page.reload();await expect(page.locator('#trialStartGuide')).toBeVisible();
  await page.locator('[data-trial-finish]').click();await expect(page.locator('#trialStartGuide')).toHaveCount(0);
  await page.reload();await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');await expect(page.locator('#trialStartGuide')).toHaveCount(0);
  expect(payments).toEqual([]);expect(errors).toEqual([]);
 });
}
