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
