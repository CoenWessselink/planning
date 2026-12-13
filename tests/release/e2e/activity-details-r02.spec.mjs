import {test,expect} from '@playwright/test';
import {dayPlanningB0} from '../helpers/dayplanning-fixture.mjs';
const email='activity-details-owner@cws.test';
const headers=(baseURL,id='')=>({Origin:new URL(baseURL).origin,'X-CWS-Local-User-Email':email,...(id?{'X-CWS-Company':id,Cookie:'cws_company='+id}:{})});
async function open({page,context,request,baseURL}){
  const created=await request.post('/api/platform',{headers:{...headers(baseURL),'X-CWS-Local-User-Email':'local-admin@cws.test'},data:{name:'R02 details '+crypto.randomUUID(),ownerEmail:email,status:'active'}});expect(created.status(),await created.text()).toBe(201);
  const id=(await created.json()).company.id;
  const initial=await request.get('/api/state?payload=raw-state',{headers:headers(baseURL,id)});
  const seeded=await request.put('/api/state',{headers:headers(baseURL,id),data:{state:dayPlanningB0(),baseVersion:Number(initial.headers()['x-cws-version'])}});expect(seeded.ok(),await seeded.text()).toBe(true);
  await context.setExtraHTTPHeaders({'X-CWS-Local-User-Email':email});
  const selected=await context.request.post('/api/companies',{headers:headers(baseURL),data:{action:'select',companyId:id}});expect(selected.ok()).toBe(true);
  await page.goto('/index.html?app=capaciteit-dagplanning',{waitUntil:'domcontentloaded'});await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');
  const frame=page.frameLocator('#appFrame');await expect(frame.getByTestId('dayplanning-board')).toHaveAttribute('data-ready','true');
  const read=async()=>{const r=await request.get('/api/state?payload=raw-state',{headers:headers(baseURL,id)});expect(r.ok()).toBe(true);return r.json();};
  return {frame,id,read};
}
test('nine activity panels save documents, checklist, predecessor, coordinates and costs to the canonical record and reopen after reload',async({page,context,request,baseURL},info)=>{
  await page.setViewportSize({width:1550,height:1100});const {frame,read}=await open({page,context,request,baseURL});
  await frame.locator('.dp-block[data-assignment-id="N03"]').last().dblclick();const drawer=frame.getByTestId('dp-assignment-dialog');
  await expect(drawer).toHaveClass(/dp-activity-drawer/);await expect(drawer.locator('[role=tab]')).toHaveCount(9);
  await drawer.locator('[data-activity-tab=documents]').click();await drawer.locator('[data-add-detail=documents]').click();
  await drawer.locator('[data-detail-label]').fill('Montageplan');await drawer.locator('[data-detail-url]').fill('https://example.test/montage.pdf');
  await drawer.locator('[data-activity-tab=checklist]').click();await drawer.locator('[data-add-detail=checklist]').click();await drawer.locator('[data-detail-row=checklist] [data-detail-label]').fill('Maatvoering gecontroleerd');await drawer.locator('[data-detail-done]').check();
  await drawer.locator('[data-activity-tab=dependencies]').click();await drawer.locator('[data-dependency-id=N01]').check();
  await drawer.locator('[data-activity-tab=costs]').click();await drawer.locator('[name=detailHourlyRate]').fill('75');await drawer.locator('[name=detailMaterialCost]').fill('125');await expect(drawer.locator('[data-detail-costs]')).toContainText('200');
  await drawer.locator('[data-activity-tab=general]').click();await drawer.locator('[name=detailLatitude]').fill('52.3');await drawer.locator('[name=detailLongitude]').fill('6.7');await drawer.locator('[name=detailDeadline]').fill('2026-12-14');await drawer.locator('[name=detail_notifyDeadline]').check();
  await info.attach('activity-drawer-nine-panels',{body:await page.screenshot({path:info.outputPath('activity-drawer-r02.png')}),contentType:'image/png'});
  await drawer.getByTestId('dp-save').click();await expect(drawer).toHaveCount(0);
  await expect.poll(async()=>{const row=(await read()).planningAssignments.find(a=>a.id==='N03');return row.details?.documents[0]?.label;}).toBe('Montageplan');
  const saved=(await read()).planningAssignments.find(a=>a.id==='N03');expect(saved.details.dependencyIds).toEqual(['N01']);expect(saved.details.checklist[0].done).toBe(true);expect(saved.details.latitude).toBe(52.3);expect(saved.details.hourlyRate).toBe(75);expect(saved.hours).toBe(1);expect(saved.employeeIds).toEqual(['JAN']);
  await page.reload({waitUntil:'domcontentloaded'});await expect(frame.getByTestId('dayplanning-board')).toHaveAttribute('data-ready','true');await frame.locator('.dp-block[data-assignment-id="N03"]').last().dblclick();
  await drawer.locator('[data-activity-tab=documents]').click();await expect(drawer.locator('[data-detail-label]').first()).toHaveValue('Montageplan');
  await drawer.locator('[data-activity-tab=history]').click();await expect(drawer.locator('[data-activity-history]')).toContainText('Montageplan');
});
test('comments are stored with authenticated author and monitor detail snapshots have no mutation actions',async({page,context,request,baseURL})=>{
  const {frame}=await open({page,context,request,baseURL});await frame.locator('.dp-block[data-assignment-id="N03"]').last().dblclick();const drawer=frame.getByTestId('dp-assignment-dialog');
  await drawer.locator('[data-activity-tab=comments]').click();await drawer.locator('[data-activity-comment-input]').fill('Maatcontrole afgerond');await drawer.locator('[data-activity-comment-post]').click();await expect(drawer.locator('[data-activity-comments]')).toContainText('Maatcontrole afgerond');await expect(drawer.locator('[data-activity-comments]')).toContainText(email);
  await drawer.getByRole('button',{name:'Sluiten',exact:true}).click();
  await frame.locator('body').evaluate(()=>{const snapshot=structuredClone(window.CWS.getState());snapshot.planningAssignments.find(a=>a.id==='N03').title='Nieuwe monitorstand';window.CWS_DayPlanningDialogs.openDetails('N03',{readOnly:true,snapshot});});
  await expect(drawer.locator('[name=title]')).toHaveValue('Nieuwe monitorstand');await expect(drawer.getByTestId('dp-save')).toHaveCount(0);await expect(drawer.locator('[data-activity-comment-post]')).toHaveCount(0);await expect(drawer.locator('[name=detailLatitude]')).toBeDisabled();
});
