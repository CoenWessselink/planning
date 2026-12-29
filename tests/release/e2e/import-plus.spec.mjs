import {test,expect} from '@playwright/test';
import {readFileSync} from 'node:fs';
const dialog=page=>page.locator('.cws-smart-import:not(.si-image-dialog)');
const next=d=>d.locator('[data-si-next]').click();
async function start(page){
  const id=crypto.randomUUID().slice(-10);
  await page.setExtraHTTPHeaders({'X-CWS-Local-User-Email':'plus-'+id+'@example.test'});
  await page.goto('/beheer/?trial=1&lang=nl');
  await page.locator('#field-name').fill('Plus '+id);
  await page.locator('#field-displayName').fill('Projectleider');
  await page.locator('#field-starterDemo').selectOption('import');
  const go=page.locator('#dialogSubmit');
  await go.click();await go.click();
  const created=page.waitForResponse(r=>r.request().method()==='POST'&&new URL(r.url()).pathname==='/api/companies');
  await go.click();expect((await created).status()).toBe(201);
  await go.click();
  const d=dialog(page);await expect(d).toBeVisible();
  expect(await page.evaluate(()=>CWS.getStateMetrics().projectCount)).toBe(0);
  return d;
}
async function again(page){
  await page.reload();await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');
  await page.locator('#workspaceImport').click();
  const d=dialog(page);await expect(d).toBeVisible();return d;
}
async function upload(d,name,content){
  await d.locator('[data-si-file]').setInputFiles({name,mimeType:'application/octet-stream',buffer:Buffer.from(content)});
  await expect(d.locator('[data-si-sheets] [data-si-sheet]').first()).toBeChecked();
  await next(d);
}
const saved=page=>page.evaluate(()=>CWS.getState().settings.smartImportLearningV1||[]);
async function commit(d){
  await next(d);await expect(d.locator('[data-si-next]')).toBeEnabled();await next(d);
  await expect(d).toContainText('Import centraal opgeslagen.');
}
test('local suggestions and opt-in learning survive reload, reordered columns, clearing and undo',async({page})=>{
  let d=await start(page);
  await upload(d,'Takenlijst.csv','Projectnummer;Werktitel ERP;Startdatm\n004;Hal West;2027-01-04');
  const startProposal=d.locator('[data-si-suggestion="start"]');
  await expect(startProposal).toHaveAttribute('data-origin','similar');
  await startProposal.click();
  await d.locator('[data-si-map][data-column="1"]').selectOption('name');
  await d.locator('[data-si-learning=rememberColumns]').check();
  await next(d);await next(d);
  expect(await saved(page)).toEqual([]);
  await commit(d);
  d=await again(page);
  const rules=await saved(page);
  expect(rules).toHaveLength(2);expect(JSON.stringify(rules)).not.toContain('Hal West');
  await upload(d,'Extra.csv','Werktitel ERP;Projectnummer\nHal Oost;005');
  const earlier=d.locator('[data-si-suggestion="name"]');
  await expect(earlier).toHaveAttribute('data-origin','company');
  await expect(d.locator('[data-si-map][data-column="0"]')).toHaveValue('');
  await earlier.click();
  await expect(d.locator('[data-si-map][data-column="0"]')).toHaveValue('name');
  await d.locator('[data-si-learning=clearColumns]').check();
  await next(d);await next(d);await commit(d);
  expect(await saved(page)).toEqual([]);
  await d.locator('[data-si-undo]').click();await expect(d.locator('[data-si-error]')).toContainText('teruggedraaid');
  expect(await saved(page)).toEqual(rules);
});
test('revisions detect earlier local changes, protect missing projects and require a final choice',async({page})=>{
  let d=await start(page);
  const cols='Projectnummer;Projectnaam;Startdatum\n';
  await upload(d,'Bouw_R01.csv',cols+'123;Hal A;2027-01-04\n456;Hal B;2027-01-06');
  await next(d);await next(d);await commit(d);
  await page.evaluate(async()=>{
    CWS.mutate('edit_project',{},s=>{Object.values(s.projects.byId).find(p=>p.nr==='123').start='2027-01-05';return s;});
    await CWS.persistNow('local-project-update');
  });
  d=await again(page);
  await upload(d,'Bouw_R02.csv',cols+'123;Hal A;2027-01-07\n789;Hal C;2027-01-08');
  await next(d);await next(d);
  const summary=d.locator('[data-si-revision]');
  await expect(summary).toContainText('1 nieuw · 1 gewijzigd · 0 ongewijzigd · 1 ontbrekend');
  await expect(summary).toContainText('2027-01-05 → 2027-01-07');
  await next(d);await expect(d.locator('[data-si-next]')).toBeDisabled();
  await d.locator('[data-si-conflicts]').check();await next(d);
  await expect(d).toContainText('Import centraal opgeslagen.');
  const projects=await page.evaluate(()=>Object.values(CWS.getState().projects.byId));
  expect(projects).toHaveLength(3);expect(projects.find(p=>p.name==='Hal A').start).toBe('2027-01-07');
  expect(projects.some(p=>p.name==='Hal B')).toBe(true);
});
test('a new trial opens a P6 XER, compares PMXML updates across reloads, and offers only changed tasks to partners',async({page})=>{
  let d=await start(page);
  for(const ext of ['xer','pmxml']){
    const source=readFileSync(new URL('../fixtures/primavera/bouw.'+ext,import.meta.url),'utf8');
    await upload(d,'Test.'+ext,ext==='xer'?source:source.replace('Kolommen','Kolommen hal B'));
    await expect(d.locator('[data-si-option=mode]')).toHaveValue('add');
    await d.locator('[data-si-option=hierarchyConfirmed]').check();
    await next(d);await next(d);
    expect(await d.locator('.si-badge.error').allTextContents()).toEqual([]);
    if(ext==='pmxml'){
      await expect(d.locator('[data-si-revision]')).toContainText('Kolommen → Kolommen hal B');
      await d.locator('[data-si-review-changes]').click();
      await expect(d.locator('[data-si-review-changes]')).toHaveCount(0);
    }
    await commit(d);
    if(ext==='xer')d=await again(page);
  }
  const state=await page.evaluate(()=>CWS.getState().ganttV2.byProject);
  expect(Object.keys(state)).toHaveLength(1);
  expect(Object.values(state)[0].rows.map(r=>r.name)).toEqual(['Staalbouw','Kolommen hal B','Keuring']);
  const panel=d.locator('[data-si-partners]');
  await expect(panel).toBeVisible();
  const project=panel.locator('[data-si-partner-project]');
  if(await project.isVisible())await project.selectOption(Object.keys(state)[0]);
  await expect(panel.locator('[data-si-partner-task]')).toHaveCount(1);
  await expect(panel).toContainText('Kolommen hal B');
});
test('a rotated table is offered on mobile and requires review before saving',async({page})=>{
  await page.setViewportSize({width:390,height:844});
  const d=await start(page);
  await d.locator('[data-si-paste]').fill('Projectnummer\t008\t009\nProjectnaam\tHal\tLoods\nStartdatm\t2027-01-04\t2027-01-06');
  await d.locator('[data-si-use-paste]').click();
  await d.locator('[data-si-layout-hint]').click();
  const panel=d.locator('[data-si-region-sheet]').first();
  await expect(panel.locator('[data-si-region-transpose]')).toBeChecked();
  await expect(panel.locator('[data-si-region-confirm]')).not.toBeChecked();
  await panel.locator('[data-si-region-confirm]').check();await panel.locator('[data-si-region-apply]').click();
  await next(d);await d.locator('[data-si-suggestion="start"]').click();
  await next(d);await next(d);
  expect(await page.evaluate(()=>CWS.getStateMetrics().projectCount)).toBe(0);
  await commit(d);
  expect(await page.evaluate(()=>Object.values(CWS.getState().projects.byId).map(p=>[p.nr,p.name,p.start]))).toEqual([['008','Hal','2027-01-04'],['009','Loods','2027-01-06']]);
  expect(await saved(page)).toEqual([]);
});
