import {test,expect} from '@playwright/test';

const importer=page=>page.locator('.cws-smart-import:not(.si-image-dialog)');
async function createTrial(page,{choice,lang='nl',skip=false,resume=false}={}){
  const email='import-start-'+crypto.randomUUID().slice(0,8)+'@example.test',creations=[];
  await page.setExtraHTTPHeaders({'X-CWS-Local-User-Email':email});
  page.on('request',request=>{if(request.method()==='POST'&&new URL(request.url()).pathname==='/api/companies'){const body=request.postDataJSON();if(body.action==='create')creations.push(body);}});
  await page.goto('/beheer/?trial=1&lang='+lang);
  await page.locator('#field-name').fill('Importstart '+crypto.randomUUID().slice(0,8));await page.locator('#field-displayName').fill('Import owner');
  await expect(page.locator('#field-starterDemo option')).toHaveCount(3);
  if(skip)await page.locator('[data-start-later]').click();else await page.locator('#field-starterDemo').selectOption(choice);
  await expect(page.locator('#field-starterDemo')).toHaveValue(skip?'0':choice);
  if(resume){
    await page.locator('#dialogSubmit').click();await page.locator('[data-wizard-back]').click();await expect(page.locator('#field-starterDemo')).toHaveValue(choice);
    await page.locator('#cancelDialog').click();expect(creations).toHaveLength(0);await page.reload();await expect(page.locator('#field-starterDemo')).toHaveValue(choice);
  }
  await page.locator('#dialogSubmit').click();await expect(page.locator('#field-startTrial')).toHaveValue('1');await page.locator('#dialogSubmit').click();
  const created=page.waitForResponse(response=>response.request().method()==='POST'&&new URL(response.url()).pathname==='/api/companies');await page.locator('#dialogSubmit').click();const response=await created;expect(response.status(),await response.text()).toBe(201);const {company}=await response.json();
  expect(company.trial.status).toBe('active');expect(creations).toHaveLength(1);expect(creations[0].starterDemo).toBe(choice==='1'&&!skip);
  await page.locator('#dialogSubmit').click();await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');expect(await page.evaluate(()=>CWSCompany.get().companyId)).toBe(company.id);
  return {company,creations,email};
}
async function paste(dialog,text){await dialog.locator('[data-si-paste]').fill(text);await dialog.locator('[data-si-use-paste]').click();}
async function preview(dialog){for(let i=0;i<3;i++)await dialog.locator('[data-si-next]').click();}
async function confirm(dialog){await dialog.locator('[data-si-next]').click();await dialog.locator('[data-si-next]').click();await expect(dialog).toContainText('Import centraal opgeslagen.');}

test('Excel onboarding resumes its draft once, supports Later, and imports into the real Gantt without duplicate company or tasks',async({page})=>{
  const {company,creations}=await createTrial(page,{choice:'import',resume:true});let dialog=importer(page);
  await expect(dialog).toBeVisible();expect(await page.evaluate(()=>CWS.getStateMetrics().projectCount)).toBe(0);
  await dialog.locator('[data-import-start-later]').click();await expect(dialog).toHaveCount(0);await page.reload();await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');await expect(importer(page)).toHaveCount(0);expect(await page.evaluate(()=>CWS.getStateMetrics().projectCount)).toBe(0);
  await page.locator('#workspaceImport').click();dialog=importer(page);await paste(dialog,'Projectnummer\tProjectnaam\n771\tEigen importproject');await preview(dialog);await confirm(dialog);
  await dialog.locator('[data-si-close]').first().click();await page.locator('#workspaceImport').click();dialog=importer(page);
  const source='Projectnummer\tTaak-ID\tTaak\tStart\tEinde\tUren\n771\tONBOARD\tEerste eigen taak\t2026-12-07\t2026-12-08\t16';
  await paste(dialog,source);await dialog.locator('[data-si-next]').click();await dialog.locator('[data-si-option=target]').selectOption('tasks');await dialog.locator('[data-si-next]').click();await dialog.locator('[data-si-next]').click();
  await dialog.locator('[data-si-gantt-show]').click();await expect(dialog.locator('[data-si-reader] .reader-bars [data-task-bar]')).toHaveCount(1);await confirm(dialog);await dialog.locator('[data-si-open]').click();
  await expect(page.locator('#appFrame')).toHaveAttribute('data-loaded-app','gantt');const pid=await page.evaluate(()=>Object.values(CWS.getState().projects.byId).find(project=>project.nr==='771').id);
  const task=await page.evaluate(pid=>CWS.getState().ganttV2.byProject[pid].rows.find(row=>row.type==='task'),pid);expect(task.manualHours).toBe(16);
  await page.reload();await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');expect(await page.evaluate(()=>CWSCompany.get().companyId)).toBe(company.id);
  await page.locator('#workspaceImport').click();dialog=importer(page);await paste(dialog,source);await dialog.locator('[data-si-next]').click();await dialog.locator('[data-si-option=target]').selectOption('tasks');await dialog.locator('[data-si-next]').click();await dialog.locator('[data-si-next]').click();
  expect(await page.evaluate(pid=>CWS.getState().ganttV2.byProject[pid].rows.filter(row=>row.type==='task').length,pid)).toBe(1);expect(await page.evaluate(()=>CWS.getStateMetrics().projectCount)).toBe(1);expect(creations).toHaveLength(1);
});
for(const [choice,lang,count]of [['1','de',1],['0','en',0]])test('optional onboarding choice '+choice+' in '+lang+' opens only the intended starter data',async({page})=>{
  const {company,creations}=await createTrial(page,{choice,lang});await expect(importer(page)).toHaveCount(0);expect(await page.evaluate(()=>CWS.getStateMetrics().projectCount)).toBe(count);expect(await page.evaluate(()=>CWSLocale.missing())).toEqual([]);
  await page.goto('/beheer/?trial=1&lang='+lang);await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');expect(await page.evaluate(()=>CWSCompany.get().companyId)).toBe(company.id);expect(creations).toHaveLength(1);expect(await page.evaluate(()=>CWS.getStateMetrics().projectCount)).toBe(count);
});
test('the optional start choice can be skipped without creating demo data or opening import',async({page})=>{
  const {creations}=await createTrial(page,{choice:'0',skip:true});await expect(importer(page)).toHaveCount(0);expect(await page.evaluate(()=>CWS.getStateMetrics().projectCount)).toBe(0);expect(creations).toHaveLength(1);
});
