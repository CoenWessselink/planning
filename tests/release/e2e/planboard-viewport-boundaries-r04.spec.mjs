import {test,expect} from '@playwright/test';
import {enableMobileEditing} from '../helpers/mobile-view.mjs';
import {dayPlanningB0} from '../helpers/dayplanning-fixture.mjs';
const ADMIN='local-admin@cws.test';
const auth=(baseURL,id='')=>({Origin:new URL(baseURL).origin,'X-CWS-Local-User-Email':ADMIN,...(id?{'X-CWS-Company':id,Cookie:'cws_company='+id}:{})});
test.use({hasTouch:true});
// Move through the real keyboard order, including shadow DOM in the sources.
// Never programmatically focus a target or skip an inaccessible control.
async function tabTo(page, target, key='Tab') {
 await expect(target).toBeVisible();
 for(let n=0;n<145;n++){
  if(await target.evaluate(node=>node.matches(':focus')))return;
  await page.keyboard.press(key);
 }
 await expect(target).toBeFocused({timeout:500});
}
for(const viewport of [{width:1366,height:768},{width:360,height:800}])test(`A23 ${viewport.width}x${viewport.height} keyboard and touch edit saves the same canonical booking and preserves unrelated work`,async({page,context,request,baseURL})=>{
 await page.setViewportSize(viewport);
 const created=await request.post('/api/platform',{headers:auth(baseURL),data:{name:'Viewport acceptance '+crypto.randomUUID(),ownerEmail:ADMIN,status:'active'}});
 expect(created.status(),await created.text()).toBe(201);const company=(await created.json()).company;
 const initial=await request.get('/api/state?payload=raw-state',{headers:auth(baseURL,company.id)}),fixture=dayPlanningB0();
 const seed=await request.put('/api/state',{headers:auth(baseURL,company.id),data:{baseVersion:Number(initial.headers()['x-cws-version']),state:fixture}});expect(seed.ok(),await seed.text()).toBe(true);
 await context.request.post('/api/companies',{headers:auth(baseURL),data:{action:'select',companyId:company.id}});
 await page.goto('/app/?app=capaciteit-dagplanning&lang=nl');await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');
 const f=page.frameLocator('#appFrame');await expect(f.getByTestId('dayplanning-board')).toHaveAttribute('data-ready','true');
 await page.waitForFunction(()=>CWS.getState().meta.v78PostBootIntegrityReason==='after-app-ready');
 const before=await page.evaluate(()=>structuredClone({projects:CWS.getState().projects,gantt:CWS.getState().ganttV2,assignments:CWS.getState().planningAssignments}));
 // Use visible controls throughout: no programmatic opening of the editor.
 const lists=f.locator('cws-resource-lists');
 const employees=lists.getByRole('tab',{name:'Werknemers',exact:true});
 if(viewport.width===360){
  await enableMobileEditing(page);
  await lists.getByRole('tab',{name:'Projecten',exact:true}).tap();
  await employees.tap();
  await lists.getByRole('searchbox').tap();
  await page.keyboard.type('Jan');
  await expect(lists.getByRole('listbox').getByRole('option')).toHaveCount(1);
  await f.locator('.dp-mobile-card[data-assignment-id="N03"] [data-action=details]').tap();
 }else{
  const menu=f.locator('.dp-block[data-assignment-id="N03"] [data-action=block-menu]').last();
  await tabTo(page,menu);
  await tabTo(page,lists.getByRole('tab',{name:'Alle',exact:true}));
  await page.keyboard.press('ArrowRight');await page.keyboard.press('ArrowRight');
  await expect(employees).toBeFocused();
  await page.keyboard.press('ArrowDown');await expect(lists.getByRole('searchbox')).toBeFocused();
  await page.keyboard.type('Jan');await expect(lists.getByRole('listbox').getByRole('option')).toHaveCount(1);
  await tabTo(page,menu,'Shift+Tab');
  await page.keyboard.press('Enter');
  const details=f.locator('[data-context-action=details]');await expect(details).toBeFocused();await page.keyboard.press('Enter');
 }
 const editor=f.getByTestId('dp-assignment-dialog');await expect(editor).toBeVisible();
 await expect(editor.locator('[name=title]')).toHaveValue('Maatcontrole');
 const bounds=await editor.boundingBox();expect(bounds.x).toBeGreaterThanOrEqual(0);expect(bounds.y).toBeGreaterThanOrEqual(0);expect(bounds.x+bounds.width).toBeLessThanOrEqual(viewport.width+1);expect(bounds.y+bounds.height).toBeLessThanOrEqual(viewport.height+1);
 if(viewport.width===360)await editor.locator('[name=title]').tap();
 else await tabTo(page,editor.locator('[name=title]'));
 await page.keyboard.press('ControlOrMeta+A');await page.keyboard.type('Viewport gecontroleerd '+viewport.width);
 const save=editor.getByTestId('dp-save');await save.scrollIntoViewIfNeeded();expect((await save.boundingBox()).height).toBeGreaterThanOrEqual(44);
 if(viewport.width===360)await save.tap();else{await tabTo(page,save);await page.keyboard.press('Enter');}
 await expect(editor).toHaveCount(0);
 await expect.poll(async()=>{
  const state=await request.get('/api/state?payload=raw-state',{headers:auth(baseURL,company.id)});return (await state.json()).planningAssignments.find(row=>row.id==='N03').title;
 }).toBe('Viewport gecontroleerd '+viewport.width);
 await page.reload();await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');await expect(f.getByTestId('dayplanning-board')).toHaveAttribute('data-ready','true');
 const after=await page.evaluate(()=>({projects:CWS.getState().projects,gantt:CWS.getState().ganttV2,assignments:CWS.getState().planningAssignments}));
 expect(after.projects).toEqual(before.projects);expect(after.gantt).toEqual(before.gantt);
 expect(after.assignments.filter(row=>row.id!=='N03')).toEqual(before.assignments.filter(row=>row.id!=='N03'));
 const old=before.assignments.find(row=>row.id==='N03'),saved=after.assignments.find(row=>row.id==='N03');
 for(const key of ['id','projectId','ganttTaskId','sourceTaskId','date','startTime','endTime','hours','employeeIds','resourceBookings'])expect(saved[key]).toEqual(old[key]);
 expect(saved.title).toBe('Viewport gecontroleerd '+viewport.width);
});
