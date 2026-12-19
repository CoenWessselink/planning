import {test,expect} from '@playwright/test';
import {dayPlanningB0} from '../helpers/dayplanning-fixture.mjs';
import {internalCompanyStorage} from '../helpers/internal-company.mjs';

test.use({storageState:internalCompanyStorage});
test.beforeEach(async({request,baseURL})=>{
  const headers={'X-CWS-Local-User-Email':'local-admin@cws.test','X-CWS-Company':'internal',Origin:new URL(baseURL).origin};
  const before=await request.get('/api/state?payload=raw-state',{headers});
  const baseVersion=Number(before.headers()['x-cws-version']),state=dayPlanningB0();
  state.settings.datasets||={};
  state.settings.datasets.teams={order:['WEST','SOUTH'],byId:{
    WEST:{name:'Montage West',employeeIds:['JAN','PIET'],resourceBookings:[{resourceId:'BUS',quantity:1}]},
    SOUTH:{name:'Lasploeg Zuid',employeeIds:['PIET','AHMED'],resourceBookings:[{resourceId:'LB2',quantity:1}]}
  }};
  const saved=await request.put('/api/state',{headers:{...headers,'X-CWS-Destructive-Intent':'import','X-CWS-Destructive-Confirm':String(baseVersion)},data:{baseVersion,state}});
  expect(saved.ok(),await saved.text()).toBe(true);
});
const next=d=>d.locator('[data-si-next]').click();
async function projectFile(page,team,language='nl'){
  await page.goto('/index.html?app=projecten&lang='+language);
  await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');
  await page.locator('#workspaceImport').click();
  const d=page.locator('.cws-smart-import');
  const headers={
    nl:'Projectnummer;Taak-ID;Taak;Ploegen;Medewerker;Machine;Middelen;Uren;Start;Einde',
    en:'Project number;Task ID;Task;Crew;Employee;Machine;Equipment;Hours;Start;End date',
    de:'Projektnummer;Vorgangsnummer;Aufgabe;Kolonne;Mitarbeiter;Maschine;Betriebsmittel;Stunden;Beginn;Ende'
  };
  const csv=headers[language]+'\r\nP-26041;NE1;"Bordes, hal 1";"'+team+'";Lisa;Lasbank 2;Bedrijfsbus 1;12;2027-01-11;2027-01-12';
  await d.locator('[data-si-file]').setInputFiles({name:'staalbouw.csv',mimeType:'text/csv',buffer:Buffer.from(csv)});
  await expect(d.locator('[data-si-sheet]:checked')).toHaveCount(1);
  await next(d);
  await d.locator('[data-si-option=target]').selectOption('tasks');
  await next(d);await next(d);
  return d;
}
const state=page=>page.evaluate(()=>{
  const s=CWS.getState();
  return {assignments:s.planningAssignments,teams:s.settings.datasets.teams,users:s.users,invites:s.invites,rows:s.ganttV2.byProject['P-26041'].rows};
});
for(const language of ['nl','en','de'])test('P38 two crews and duplicate equipment remain one Gantt task with no new account or manual booking · '+language,async({page})=>{
  const d=await projectFile(page,'Montage West; Lasploeg Zuid',language),before=await state(page);
  const review=d.locator('[data-si-allocation]');
  for(const name of ['Montage West, Lasploeg Zuid','Lisa, Jan, Piet, Ahmed','Lasbank 2 × 1, Bedrijfsbus 1 × 1'])await expect(review).toContainText(name);
  await d.locator('[data-si-gantt-show]').click();
  await expect(d.locator('[data-si-reader] .reader-bars [data-task-bar]')).not.toHaveCount(0);
  expect(await state(page)).toEqual(before);
  await next(d);
  await expect(review).toContainText('Lisa, Jan, Piet, Ahmed');
  await next(d);await expect(d.locator('[data-si-undo]')).toBeVisible();
  const after=await state(page);
  expect(after.rows).toHaveLength(before.rows.length+1);
  expect(after.rows.find(row=>row.importSource?.taskId==='NE1')).toMatchObject({
    name:'Bordes, hal 1',manualHours:12,teamIds:['WEST','SOUTH'],employeeIds:['LISA','JAN','PIET','AHMED'],
    resourceBookings:[{resourceId:'LB2',quantity:1},{resourceId:'BUS',quantity:1}]
  });
  for(const key of ['assignments','teams','users','invites'])expect(after[key]).toEqual(before[key]);
  if(language==='nl'){
    await d.locator('[data-si-undo]').click();
    await expect(d.locator('[data-si-error]')).toHaveText('Import teruggedraaid en centraal opgeslagen.');
  }
  await page.reload();await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');
  const saved=await state(page);
  expect(saved.rows.map(r=>r.id)).toEqual((language==='nl'?before:after).rows.map(r=>r.id));
  if(language!=='nl')expect(saved.rows.find(r=>r.importSource?.taskId==='NE1').teamIds).toEqual(['WEST','SOUTH']);
});
test('P38 an unknown crew is a visible blocking error until a human corrects or excludes the source row',async({page})=>{
  const d=await projectFile(page,'Montage West; Onbekende ploeg'),before=await state(page);
  await expect(d.locator('.si-badge.error').first()).toHaveText('Koppel de ploeg aan één bestaande ploeg uit dit bedrijf.');
  await next(d);await expect(d.locator('[data-si-next]')).toBeDisabled();
  await d.locator('[data-si-close]').last().click();expect(await state(page)).toEqual(before);
});
