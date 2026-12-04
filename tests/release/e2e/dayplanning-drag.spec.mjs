import {test, expect} from '@playwright/test';
import {dayPlanningB0, DAYPLANNING_DATE} from '../helpers/dayplanning-fixture.mjs';

const ADMIN = 'local-admin@cws.test';
const auth = (baseURL, companyId = '') => ({Origin: new URL(baseURL).origin, 'X-CWS-Local-User-Email': ADMIN, ...(companyId ? {'X-CWS-Company': companyId, Cookie: 'cws_company=' + companyId} : {})});
async function state(request, baseURL, companyId) {
  const response = await request.get('/api/state?payload=raw-state', {headers: auth(baseURL, companyId)});
  expect(response.ok(), await response.text()).toBe(true);
  return {value: await response.json(), version: Number(response.headers()['x-cws-version'])};
}
async function open({page, context, request, baseURL}, adjust = value => value) {
  const created = await request.post('/api/platform', {headers: auth(baseURL), data: {name: 'Day planning drag ' + crypto.randomUUID(), ownerEmail: ADMIN, status: 'active'}});
  expect(created.status(), await created.text()).toBe(201);
  const company = (await created.json()).company, before = await state(request, baseURL, company.id);
  const seeded = await request.put('/api/state', {headers: auth(baseURL, company.id), data: {baseVersion: before.version, state: adjust(dayPlanningB0())}});
  expect(seeded.ok(), await seeded.text()).toBe(true);
  const selected = await context.request.post('/api/companies', {headers: auth(baseURL), data: {action: 'select', companyId: company.id}});
  expect(selected.ok(), await selected.text()).toBe(true);
  await page.goto('/index.html?app=capaciteit-dagplanning', {waitUntil: 'domcontentloaded'});
  await expect(page.locator('body')).toHaveAttribute('data-cws-ready', 'true');
  const frame = page.frameLocator('#appFrame');
  await expect(frame.getByTestId('dayplanning-board')).toHaveAttribute('data-ready', 'true');
  return {frame, company};
}
async function drag(page, source, {dx = 0, target = null, dy = 0} = {}) {
  await source.scrollIntoViewIfNeeded();
  const box = await source.boundingBox(), to = target ? await target.boundingBox() : box;
  expect(box).toBeTruthy(); expect(to).toBeTruthy();
  await page.mouse.move(box.x + Math.min(box.width / 2, 35), box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move((target ? to.x + Math.min(to.width / 2, 35) : box.x + Math.min(box.width / 2, 35)) + dx, to.y + to.height / 2 + dy, {steps: 12});
  await page.mouse.up();
}
const packageAt = (frame, id) => frame.locator(`.dp-block[data-assignment-id="${id}"]`).last();
const physical = value => value.planningAssignments.map(a => ({id:a.id, project:a.projectId, task:a.ganttTaskId, source:a.sourceAssignmentId, hours:a.hours, employees:a.employeeIds, resources:a.resourceBookings}));

test('multi-selection pointer move preserves workload, source, people and every means booking together', async ({page,context,request,baseURL}, info) => {
  await page.setViewportSize({width:1680,height:1100});
  const {frame, company} = await open({page,context,request,baseURL});
  const before = (await state(request,baseURL,company.id)).value;
  // Loading applies the established project-budget cache normalization. Compare
  // the interaction with that visible source state, not the pre-load raw cache.
  const baseline = await page.evaluate(() => ({projects:CWS.getState().projects,gantt:CWS.getState().ganttV2.byProject}));
  await packageAt(frame,'Z01').locator('[data-select-id]').check();
  await packageAt(frame,'Z02').locator('[data-select-id]').check();
  await expect(frame.locator('.dp-selectionbar')).toContainText('2 dagboekingen geselecteerd');
  const hour = await frame.locator('.dp-axis-cell[data-slot-start]').first().boundingBox();
  await drag(page, packageAt(frame,'Z01'), {dx:hour.width/2});
  await expect.poll(async()=>{const {value}=await state(request,baseURL,company.id);return value.planningAssignments.filter(a=>['Z01','Z02'].includes(a.id)).map(a=>[a.id,a.startTime,a.endTime]);}).toEqual([['Z01','08:00','10:00'],['Z02','13:30','15:30']]);
  const after = (await state(request,baseURL,company.id)).value;
  expect(physical(after)).toEqual(physical(before));
  expect(after.projects).toEqual(baseline.projects);
  expect(after.projects.deptHours).toEqual(before.projects.deptHours);
  expect(after.ganttV2.byProject).toEqual(baseline.gantt);
  await info.attach('batch-drag-persisted',{body:await page.screenshot(),contentType:'image/png'});
  await frame.locator('[data-action="undo"]').click();
  await expect(packageAt(frame,'Z01')).toContainText('07:30');
  await expect(packageAt(frame,'Z02')).toContainText('13:00');
});

test('moving an employee occurrence changes only that employee; moving a machine occurrence keeps people and other means', async ({page,context,request,baseURL}) => {
  await page.setViewportSize({width:1680,height:1100});
  const {frame,company}=await open({page,context,request,baseURL});
  await frame.locator('button[data-lens="people"]').click();
  const from = frame.locator('.dp-resource-row[data-resource-id="JAN"] .dp-block[data-assignment-id="N02"]');
  const target = frame.locator('.dp-resource-row[data-resource-id="PIET"] .dp-track');
  await from.scrollIntoViewIfNeeded();
  const a=await from.boundingBox(),b=await target.boundingBox();
  await page.mouse.move(a.x+45,a.y+18);await page.mouse.down();await page.mouse.move(a.x+45,b.y+25,{steps:10});await page.mouse.up();
  await expect.poll(async()=>{const {value}=await state(request,baseURL,company.id);return value.planningAssignments.find(a=>a.id==='N02').employeeIds;}).toEqual(['PIET']);
  let saved=(await state(request,baseURL,company.id)).value.planningAssignments.find(a=>a.id==='N02');expect(saved.resourceBookings).toEqual([{resourceId:'LB1',quantity:1}]);expect(saved.hours).toBe(6);
  await frame.locator('button[data-lens="resources"]').click();
  await frame.locator('[data-action="clear-selection"]').click();
  const block=frame.locator('.dp-resource-row[data-resource-id="LB1"] .dp-block[data-assignment-id="N01"]');
  const machine=frame.locator('.dp-resource-row[data-resource-id="LB2"] .dp-track');
  await block.scrollIntoViewIfNeeded();const c=await block.boundingBox(),d=await machine.boundingBox();
  await page.mouse.move(c.x+40,c.y+18);await page.mouse.down();await page.mouse.move(c.x+40,d.y+25,{steps:10});await page.mouse.up();
  await expect.poll(async()=>{const {value}=await state(request,baseURL,company.id);return value.planningAssignments.find(a=>a.id==='N01').resourceBookings.map(b=>b.resourceId).sort();}).toEqual(['KLEMMEN','LB2']);
  saved=(await state(request,baseURL,company.id)).value.planningAssignments.find(a=>a.id==='N01');expect(saved.employeeIds).toEqual(['JAN','PIET']);expect(saved.hours).toBe(4);expect(saved.sourceTaskId).toBe('T-N01');
});

test('conflicting pointer resize is rejected without a partial save; Escape cancels a preview', async ({page,context,request,baseURL}) => {
  await page.setViewportSize({width:1680,height:1100});
  const {frame,company}=await open({page,context,request,baseURL});
  const before=(await state(request,baseURL,company.id)).value;
  const hour=await frame.locator('.dp-axis-cell[data-slot-start]').first().boundingBox();
  // Extending N01 until 09:30 would collide with N02 on both Jan and Lasbank 1.
  await drag(page,packageAt(frame,'N01').locator('[data-resize="end"]'),{dx:hour.width/2});
  await expect(frame.locator('.dp-notice.is-error')).toBeVisible();
  expect((await state(request,baseURL,company.id)).value.planningAssignments).toEqual(before.planningAssignments);
  const a=await packageAt(frame,'N03').boundingBox();await page.mouse.move(a.x+25,a.y+18);await page.mouse.down();await page.mouse.move(a.x+25+hour.width/2,a.y+18,{steps:10});
  await expect(frame.locator('.dp-drag-preview')).toBeVisible();await page.keyboard.press('Escape');await page.mouse.up();await expect(frame.locator('.dp-drag-preview')).toBeHidden();
  expect((await state(request,baseURL,company.id)).value.planningAssignments).toEqual(before.planningAssignments);
});

test('column and group drag changes presentation only; direct employee and means editors are reachable', async ({page,context,request,baseURL}) => {
  await page.setViewportSize({width:1680,height:1100});
  const {frame,company}=await open({page,context,request,baseURL}),before=(await state(request,baseURL,company.id)).value;
  await frame.locator('[data-action="toggle-layout"]').click();
  await frame.locator('th[data-column="people"]').dragTo(frame.locator('.dp-groupbar'));
  await expect(frame.locator('.dp-group-chip[data-group="people"]')).toBeVisible();
  await frame.locator('.dp-group-chip[data-group="people"]').dragTo(frame.locator('.dp-group-chip[data-group="project"]'));
  expect(await frame.locator('.dp-group-chip').evaluateAll(nodes=>nodes.map(n=>n.dataset.group))).toEqual(['people','project','phase','activity']);
  await frame.locator('th[data-column="date"]').dragTo(frame.locator('th[data-column="project"]'));
  expect((await frame.locator('th[data-column]').evaluateAll(nodes=>nodes.map(n=>n.dataset.column)))[0]).toBe('date');
  await frame.locator('button[data-lens="people"]').click();
  await frame.locator('[data-action="toggle-layout"]').click();
  await frame.locator('.dp-resource-row[data-resource-id="JAN"] .dp-row-label [data-action="resource-details"]').click();
  const person=frame.getByTestId('dp-employee-dialog');await expect(person).toBeVisible();await expect(person.locator('[name="name"]')).toHaveValue('Jan');await person.getByRole('button',{name:'Sluiten',exact:true}).click();
  await frame.locator('button[data-lens="resources"]').click();await frame.locator('.dp-resource-row[data-resource-id="BUS"] .dp-row-label [data-action="resource-details"]').click();
  const resource=frame.getByTestId('dp-resource-dialog');await expect(resource).toBeVisible();await expect(resource.locator('[name="type"]')).toHaveValue('vehicle');await resource.getByRole('button',{name:'Beschikbaarheid / onderhoud',exact:true}).click();await expect(frame.getByTestId('dp-availability-dialog')).toBeVisible();
  const after=(await state(request,baseURL,company.id)).value;expect(after.planningAssignments).toEqual(before.planningAssignments);expect(after.ganttV2.byProject).toEqual(before.ganttV2.byProject);
});

test('tablet touch drag uses the same canonical commit and day timeline', async ({browser,request,baseURL},info) => {
  const context=await browser.newContext({baseURL,viewport:{width:1366,height:1100},hasTouch:true,extraHTTPHeaders:{'X-CWS-Local-User-Email':ADMIN}});
  try{
    const page=await context.newPage(),{frame,company}=await open({page,context,request,baseURL}),source=packageAt(frame,'N03');
    await source.scrollIntoViewIfNeeded();const box=await source.boundingBox(),hour=await frame.locator('.dp-axis-cell[data-slot-start]').first().boundingBox(),cdp=await context.newCDPSession(page),x=box.x+25,y=box.y+18;
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y,id:1}]});
    for(let i=1;i<=12;i++)await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x+hour.width/2*i/12,y,id:1}]});
    await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    await expect.poll(async()=>{const {value}=await state(request,baseURL,company.id);return value.planningAssignments.find(a=>a.id==='N03').startTime;}).toBe('13:30');
    await info.attach('tablet-touch-move',{body:await page.screenshot(),contentType:'image/png'});
  }finally{await context.close();}
});

test('phone lenses show people and means first without changing canonical totals; machine filter excludes other means', async ({page,context,request,baseURL},info) => {
  await page.setViewportSize({width:390,height:844});
  const {frame}=await open({page,context,request,baseURL});
  await frame.locator('.dp-mobile-card[data-assignment-id="N02"] [data-select-id]').check();
  await frame.locator('button[data-lens="people"]').click();
  const jan=frame.locator('[data-mobile-resource-id="JAN"]'),piet=frame.locator('[data-mobile-resource-id="PIET"]');
  await expect(jan.locator('.dp-mobile-resource-head')).toContainText('6 uur ingepland');
  await expect(piet.locator('.dp-mobile-resource-head')).toContainText('2 uur ingepland');
  await expect(jan.locator('.dp-mobile-card[data-assignment-id="N02"]')).toHaveClass(/is-selected/);
  await expect(frame.getByTestId('dp-metric-required')).toHaveText('15');await expect(frame.getByTestId('dp-metric-planned')).toHaveText('12');
  await jan.locator('.dp-mobile-resource-head [data-action="resource-details"]').first().click();await expect(frame.getByTestId('dp-employee-dialog').locator('[name="name"]')).toHaveValue('Jan');await frame.getByTestId('dp-employee-dialog').getByRole('button',{name:'Sluiten',exact:true}).click();
  await frame.locator('button[data-lens="resources"]').click();
  await expect(frame.locator('[data-mobile-resource-id="GAS"] .dp-mobile-resource-head')).toContainText('Verbruiksmiddel');
  await expect(frame.locator('[data-mobile-resource-id="LB1"] .dp-mobile-card')).toHaveCount(2);
  await expect(frame.getByTestId('dp-metric-required')).toHaveText('15');await expect(frame.getByTestId('dp-metric-planned')).toHaveText('12');
  await frame.locator('[data-action="filters"]').click();await frame.locator('[data-dp="resourceType"]').selectOption('machine');
  const resourceIds=await frame.locator('[data-mobile-resource-id]').evaluateAll(nodes=>nodes.map(node=>node.dataset.mobileResourceId));expect(resourceIds.sort()).toEqual(['BOOR','LB1','LB2']);
  await expect(frame.locator('[data-mobile-resource-id="LB1"] .dp-mobile-card[data-assignment-id="N02"]')).toHaveClass(/is-selected/);
  await info.attach('phone-resources-filter',{body:await page.screenshot(),contentType:'image/png'});
});
