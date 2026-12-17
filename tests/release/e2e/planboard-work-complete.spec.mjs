import {test,expect} from '@playwright/test';
import {DEFAULT_STATE_JSON} from '../../../functions/api/_shared.js';
import {internalCompanyStorage} from '../helpers/internal-company.mjs';
import '../../../js/core/planboard-work-model.js';
const M=globalThis.CWSPlanboardWorkModel;
test.use({storageState:internalCompanyStorage});
async function seed(request,baseURL){
  const headers={'X-CWS-Local-User-Email':'local-admin@cws.test','X-CWS-Company':'internal',Origin:new URL(baseURL).origin},response=await request.get('/api/state?payload=raw-state',{headers}),baseVersion=Number(response.headers()['x-cws-version']);
  let state=JSON.parse(DEFAULT_STATE_JSON);state.projects={order:['P'],byId:{P:{id:'P',nr:'PW-01',name:'Hal Noord',status:'In te plannen',needHours:100}},deptHours:[]};state.ganttV2.byProject={};state.planningAssignments=[];
  const people=[{id:'JAN',name:'Jan',type:'employee',active:true,ma:8,di:8,wo:8,do:8,vr:8,za:0,zo:0}];state.settings.tables.employees=people;state.resources={order:['JAN','SAW'],byId:{JAN:people[0],SAW:{id:'SAW',name:'Zaagmachine',type:'machine',active:true,planningMode:'unique',quantity:1}}};
  state=M.add(state,{id:'W:ONE',projectId:'P',title:'Tekening Noord',hours:40});state=M.add(state,{id:'W:TWO',projectId:'P',title:'Tekening Zuid',hours:null});
  for(const id of ['W:ONE','W:TWO'])state=M.update(state,{id,projectId:'P',patch:{resourceIds:['JAN'],ownerIds:['JAN'],action:''}});
  const saved=await request.put('/api/state',{headers:{...headers,'X-CWS-Destructive-Intent':'import','X-CWS-Destructive-Confirm':String(baseVersion)},data:{baseVersion,state}});expect(saved.ok(),await saved.text()).toBe(true);
}
async function open(page){await page.goto('/index.html?app=capaciteit-dagplanning');await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');const frame=page.frameLocator('#appFrame');await expect(frame.locator('[data-testid=dayplanning-board]')).toBeVisible();return frame;}
const facts=page=>page.evaluate(()=>JSON.stringify({gantt:CWS.getState().ganttV2,assignments:CWS.getState().planningAssignments}));
test.beforeEach(async({request,baseURL})=>seed(request,baseURL));

test('work stock edits and a machine/person sequence persist without creating dates or booking hours',async({page})=>{
  let frame=await open(page);const before=await facts(page);
  await frame.locator('[data-dp=layout]').selectOption('work-stock');await expect(frame.getByTestId('planboard-work')).toContainText('Tekening Noord');await expect(frame.getByTestId('planboard-work')).toContainText('Uren niet ingesteld');
  const row=frame.locator('[data-work-row="W:ONE"]');await row.locator('[data-work-edit=action]').fill('Tekeningen controleren');await row.locator('[data-work-edit=action]').blur();
  await expect.poll(()=>page.evaluate(()=>CWS.getState().projects.byId.P.planWork.byId['W:ONE'].action)).toBe('Tekeningen controleren');
  await frame.locator('[data-dp=layout]').selectOption('work-sequence');const group=frame.locator('[data-work-resource=JAN]');await expect(group.locator('[data-work-row]')).toHaveCount(2);
  await group.locator('[data-work-row="W:TWO"] [data-work-act=previous]').click();await expect(group.locator('[data-work-row]').first()).toHaveAttribute('data-work-row','W:TWO');
  expect(await facts(page)).toBe(before);expect(await page.evaluate(()=>CWS.persistNow())).toBe(true);
  frame=await open(page);await frame.locator('[data-dp=layout]').selectOption('work-sequence');await expect(frame.locator('[data-work-resource=JAN] [data-work-row]').first()).toHaveAttribute('data-work-row','W:TWO');
  await frame.locator('[data-dp=layout]').selectOption('work-stock');await expect(frame.locator('[data-work-row="W:ONE"] [data-work-edit=action]')).toHaveValue('Tekeningen controleren');
});
test('a free column and a bound project column retain their identities and update from the canonical project',async({page})=>{
  const frame=await open(page);await frame.locator('[data-dp=layout]').selectOption('work-stock');
  await frame.locator('[data-work-act=field]').click();let d=frame.locator('dialog.dp-dialog');await d.locator('[name=label]').fill('Tekeningnummer');await d.locator('[data-save]').click();await expect(d).toHaveCount(0);
  await frame.locator('[data-work-row="W:ONE"] [data-work-act=edit]').click();d=frame.locator('dialog.dp-dialog');await d.locator('[name^=custom-]').fill('TN-100');await d.locator('[name=projectName]').fill('Hal Noord aangepast');await d.locator('[data-save]').click();await expect(d).toHaveCount(0);
  await expect(frame.locator('[data-work-row="W:ONE"]')).toContainText('TN-100');expect(await page.evaluate(()=>CWS.getState().projects.byId.P.name)).toBe('Hal Noord aangepast');
  await frame.locator('[data-work-act=field]').click();d=frame.locator('dialog.dp-dialog');await d.locator('[name=label]').fill('Naam uit project');await d.locator('[name=kind]').selectOption('data');await d.locator('[name=binding]').selectOption('project.name');await d.locator('[data-save]').click();await expect(d).toHaveCount(0);
  await expect(frame.locator('[data-work-row="W:TWO"]')).toContainText('Hal Noord aangepast');
  const defs=await page.evaluate(()=>CWS.getState().projects.planboardFields);expect(defs).toHaveLength(2);expect(new Set(defs.map(f=>f.id)).size).toBe(2);
  expect(await page.evaluate(()=>CWS.persistNow())).toBe(true);await page.reload();await expect(frame.locator('[data-testid=planboard-work]')).toBeVisible();await expect(frame.locator('[data-work-row="W:ONE"]')).toContainText('TN-100');
});
test('customer column labels stay unchanged in English and formula-like free text exports as literal CSV text',async({page})=>{
 let f=await open(page);await f.locator('[data-dp=layout]').selectOption('work-stock');await f.locator('[data-work-act=field]').click();let d=f.locator('dialog.dp-dialog');await d.locator('[name=label]').fill('Opslaan');await d.locator('[data-save]').click();await expect(d).toHaveCount(0);
 await f.locator('[data-work-row="W:ONE"] [data-work-act=edit]').click();d=f.locator('dialog.dp-dialog');await d.locator('[name^=custom-]').fill('=2+2');await d.locator('[data-save]').click();await expect(d).toHaveCount(0);expect(await page.evaluate(()=>CWS.persistNow())).toBe(true);
 await page.goto('/index.html?app=capaciteit-dagplanning&lang=en');await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');f=page.frameLocator('#appFrame');await f.locator('[data-dp=layout]').selectOption('work-stock');await expect(f.locator('.pw-table th').filter({hasText:/^Opslaan$/})).toHaveCount(1);
 const download=page.waitForEvent('download');await f.locator('[data-work-act=export]').click();const fs=await import('node:fs/promises'),csv=await fs.readFile(await(await download).path(),'utf8');expect(csv).toContain('"Opslaan"');expect(csv).toContain('"\'=2+2"');expect(await page.evaluate(()=>Object.values(CWS.getState().projects.byId.P.planWork.byId['W:ONE'].customFields)[0])).toBe('=2+2');
});
