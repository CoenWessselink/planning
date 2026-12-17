import {test,expect} from '@playwright/test';
import {DEFAULT_STATE_JSON} from '../../../functions/api/_shared.js';
import {internalCompanyStorage} from '../helpers/internal-company.mjs';

test.use({storageState:internalCompanyStorage});
async function seed(request,baseURL){
  const headers={'X-CWS-Local-User-Email':'local-admin@cws.test','X-CWS-Company':'internal',Origin:new URL(baseURL).origin};
  const response=await request.get('/api/state?payload=raw-state',{headers});
  const baseVersion=Number(response.headers()['x-cws-version']),state=JSON.parse(DEFAULT_STATE_JSON);
  state.projects={order:['KEEP','OTHER'],byId:{KEEP:{id:'KEEP',nr:'12',name:'Bestaande hal',needHours:80,status:'Gereed'},OTHER:{id:'OTHER',nr:'13',name:'Ander werk',status:'In te plannen'}},deptHours:[]};
  state.ganttV2.byProject={};state.ui.selectedProjectId='KEEP';
  const saved=await request.put('/api/state',{headers:{...headers,'X-CWS-Destructive-Intent':'import','X-CWS-Destructive-Confirm':String(baseVersion)},data:{baseVersion,state}});expect(saved.ok(),await saved.text()).toBe(true);
}
async function open(page){
  await page.goto('/index.html?app=projecten');await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');await page.locator('#workspaceImport').click();return page.locator('.cws-smart-import');
}
const next=dialog=>dialog.locator('[data-si-next]').click();
const projects=page=>page.evaluate(()=>CWS.getState().projects);
async function paste(dialog,source){await dialog.locator('[data-si-paste]').fill(source);await dialog.locator('[data-si-use-paste]').click();}
async function preview(dialog){await next(dialog);await next(dialog);await next(dialog);}

test.beforeEach(async({request,baseURL})=>seed(request,baseURL));
test('paste, preview, confirm, reload and scoped undo preserve blank hours and another project changed later',async({page})=>{
  let dialog=await open(page);const before=await projects(page);
  await paste(dialog,'Projectnummer\tProjectnaam\tUren\tNotitie\n12\tHal aangepast\t\tControle\n0014\tNieuw project\t40 uur\tLevering');
  await preview(dialog);await expect(dialog).toContainText('1 toevoegen · 1 bijwerken');await expect(dialog).toContainText('Bestaande hal');await expect(dialog).toContainText('Hal aangepast');
  expect(await projects(page)).toEqual(before);
  await next(dialog);await next(dialog);await expect(dialog).toContainText('Import centraal opgeslagen.');
  await expect.poll(async()=>Object.values((await projects(page)).byId).length).toBe(3);
  const saved=await projects(page);expect(saved.byId.KEEP.needHours).toBe(80);expect(saved.byId.KEEP.status).toBe('Gereed');expect(saved.byId.KEEP.name).toBe('Hal aangepast');
  expect(Object.values(saved.byId).find(p=>p.nr==='0014').needHours).toBe(40);
  expect(await page.evaluate(async()=>{const result=CWS.mutate('other-project-edited',{},draft=>{draft.projects.byId.OTHER.name='Later gewijzigd';});return result.ok&&await CWS.persistNow();})).toBe(true);
  await dialog.locator('[data-si-undo]').click();await expect(dialog.locator('[data-si-error]')).toHaveText('Import teruggedraaid en centraal opgeslagen.');
  await page.reload();await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');const restored=await projects(page);
  expect(restored.byId.KEEP).toEqual(before.byId.KEEP);expect(restored.byId.OTHER.name).toBe('Later gewijzigd');expect(restored.order).toEqual(before.order);
});
test('weeks require an explicit year, duplicate rows can be deselected, and cancelling leaves all records untouched',async({page})=>{
  const dialog=await open(page),before=await projects(page);
  await paste(dialog,'Projectnummer\tProjectnaam\tStart\n15\tWeekproject\tW12\n15\tWeekproject\tW12');
  await preview(dialog);await expect(dialog).toContainText('Bevestig het jaar');await next(dialog);await expect(dialog.locator('[data-si-next]')).toBeDisabled();
  await dialog.locator('[data-si-back]').click();await dialog.locator('[data-si-back]').click();
  await dialog.locator('[data-si-option=year]').fill('2026');await dialog.locator('[data-si-option=yearConfirmed]').check();await next(dialog);
  await dialog.locator('[data-si-select]').last().uncheck();await next(dialog);await expect(dialog.locator('[data-si-next]')).toBeEnabled();
  await dialog.locator('[data-si-close]').last().click();expect(await projects(page)).toEqual(before);
});
test('a later change to an imported record prevents undo from overwriting that work',async({page})=>{
  const dialog=await open(page);await paste(dialog,'Projectnummer\tProjectnaam\n12\tGeïmporteerde naam');await preview(dialog);await next(dialog);await next(dialog);await expect(dialog).toContainText('Import centraal opgeslagen.');
  expect(await page.evaluate(async()=>{const result=CWS.mutate('later-record-edit',{},draft=>{draft.projects.byId.KEEP.name='Belangrijke latere wijziging';});return result.ok&&await CWS.persistNow();})).toBe(true);
  await dialog.locator('[data-si-undo]').click();await expect(dialog.locator('[data-si-error]')).toContainText('gewijzigd');expect((await projects(page)).byId.KEEP.name).toBe('Belangrijke latere wijziging');
});
test('CSV files can be reviewed together and pages beyond the first hundred remain selectable',async({page})=>{
  const dialog=await open(page),lines=Array.from({length:105},(_,i)=>`${1000+i};Project ${i};8`);
  await dialog.locator('[data-si-file]').setInputFiles([{name:'Projecten.csv',mimeType:'text/csv',buffer:Buffer.from('Projectnummer;Projectnaam;Uren\n'+lines.join('\n'))},{name:'Extra.csv',mimeType:'text/csv',buffer:Buffer.from('Projectnummer;Projectnaam;Uren\n2000;Extra project;16')}]);
  await expect(dialog.locator('[data-si-sheet]:checked')).toHaveCount(2);await preview(dialog);
  await expect(dialog).toContainText('106 toevoegen');await expect(dialog.locator('[data-si-select]')).toHaveCount(100);
  await dialog.locator('[data-si-result-page="1"]').click();await expect(dialog.locator('[data-si-select]')).toHaveCount(6);
  await dialog.locator('[data-si-page-select="false"]').click();await expect(dialog).toContainText('100 toevoegen');
  await next(dialog);await next(dialog);await expect(dialog).toContainText('Import centraal opgeslagen.');
  const data=await projects(page);expect(Object.values(data.byId).filter(p=>Number(p.nr)>=1000)).toHaveLength(100);expect(Object.values(data.byId).find(p=>p.nr==='2000')).toBeUndefined();
});
test('undated task imports use the real Gantt preview and keep dates empty through editing and reload',async({page})=>{
  const dialog=await open(page);await paste(dialog,'Projectnummer\tTaak-ID\tTaak\tUren\n12\tUNDATED\tNog uitwerken\t40');
  await next(dialog);await dialog.locator('[data-si-option=target]').selectOption('tasks');await next(dialog);await next(dialog);
  await dialog.locator('[data-si-gantt-show]').click();await expect(dialog.locator('[data-si-reader] .revision-activities')).toContainText('Nog uitwerken');
  await expect(dialog.locator('[data-si-reader] .reader-bars [data-gantt-task]')).toHaveCount(0);
  expect(await page.evaluate(()=>CWS.getState().ganttV2.byProject.KEEP)).toBeUndefined();
  await next(dialog);await next(dialog);await expect(dialog).toContainText('Import centraal opgeslagen.');await dialog.locator('[data-si-open]').click();
  let f=page.frameLocator('#appFrame');await expect(f.locator('#tableRows tr[data-id]')).toHaveCount(1);await expect(f.locator('#lanes')).toContainText('Nog in te plannen');
  await f.locator('#tableRows tr[data-id] input.taskname').dblclick();await expect(f.locator('#mStart')).toHaveValue('');await expect(f.locator('#mEnd')).toHaveValue('');await f.locator('#mNotes').fill('Datum volgt later');await f.locator('#modalSave').click();
  expect(await page.evaluate(()=>CWS.persistNow())).toBe(true);await page.reload();await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');
  const model=await page.evaluate(()=>CWS.getState().ganttV2.byProject.KEEP);expect(model.sched).toEqual({});expect(model.rows[0]).toMatchObject({unscheduled:true,manualHours:40,notes:'Datum volgt later'});
});
test('a real local OCR worker reads a photo, keeps the source visible and saves only reviewed values',async({page},testInfo)=>{
  test.setTimeout(180000);const dialog=await open(page),external=[];
  page.on('request',r=>{if(/^https?:/.test(r.url())&&new URL(r.url()).origin!==new URL(page.url()).origin)external.push(r.url());});
  const png=await page.evaluate(()=>{const canvas=document.createElement('canvas');canvas.width=1100;canvas.height=300;const ctx=canvas.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,1100,300);ctx.fillStyle='black';ctx.font='bold 30px Arial';for(const [x,text]of [[30,'Projectnummer'],[365,'Projectnaam'],[905,'Uren']])ctx.fillText(text,x,65);ctx.font='32px Arial';for(const [x,text]of [[30,'0014'],[365,'Hal Noord'],[905,'80']])ctx.fillText(text,x,155);return canvas.toDataURL('image/png').split(',')[1];});
  await dialog.locator('[data-si-file]').setInputFiles({name:'bron-planning.png',mimeType:'image/png',buffer:Buffer.from(png,'base64')});
  const image=page.locator('.si-image-dialog');await expect(image).toBeVisible();await image.locator('[data-image-rotate]').click();await image.locator('[data-image-rotate]').click();await image.locator('[data-image-rotate]').click();await image.locator('[data-image-rotate]').click();
  await image.locator('[data-image-recognize]').click();
  await expect.poll(async()=>await image.count()===0?'closed':await image.locator('[data-image-error]').textContent()||'recognizing',{timeout:150000}).toBe('closed');
  await expect(dialog.locator('[data-si-sheet]:checked')).toHaveCount(1);
  await next(dialog);await expect(dialog.locator('[data-si-map][data-column="0"]')).toHaveValue('nr');await expect(dialog.locator('[data-si-map][data-column="1"]')).toHaveValue('name');await expect(dialog.locator('[data-si-map][data-column="2"]')).toHaveValue('hours');
  const source=dialog.locator('[data-source-sheet]');await source.locator('summary').click();await expect(source.locator('[data-si-image-source] img')).toBeVisible();
  const cells=source.locator('[data-si-cell][data-row="2"]');await expect(cells).toHaveCount(3);await expect(cells.nth(1)).toHaveValue(/Hal\s+Noord/i);
  // A correction is an explicit review of that field, never an OCR certainty claim.
  for(const [index,value]of ['0014','Hal Noord','80'].entries()){await cells.nth(index).fill(value);await cells.nth(index).blur();}
  await cells.nth(2).fill('81');await cells.nth(2).blur();await cells.nth(2).fill('80');await cells.nth(2).blur();
  for(const checkbox of await source.locator('[data-si-reviewed]').all())await checkbox.check();await source.locator('[data-si-image-layout]').check();
  await testInfo.attach('local-image-review',{body:await page.screenshot(),contentType:'image/png'});
  await next(dialog);await next(dialog);await expect(dialog).toContainText('1 toevoegen');await next(dialog);await next(dialog);await expect(dialog).toContainText('Import centraal opgeslagen.');
  expect(external).toEqual([]);const imported=Object.values((await projects(page)).byId).find(p=>p.nr==='0014');expect(imported).toMatchObject({name:'Hal Noord',needHours:80});expect(imported.importSource.regions.hours).toMatchObject({reviewed:true});
  expect(await page.evaluate(()=>JSON.stringify(CWS.getState()).includes('data:image/png;base64'))).toBe(false);
});
