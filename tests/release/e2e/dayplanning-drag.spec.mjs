import {selectPlanningLens} from '../helpers/planboard-perspective.mjs';
import {openPlanboardMore} from '../helpers/planboard-more.mjs';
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
  // A scale change or completed save can replace the bar before the pointer goes down.
  await expect(async () => {
    await source.scrollIntoViewIfNeeded({timeout:1500});
    await expect(source).toBeVisible({timeout:1500});
  }).toPass({timeout:6000,intervals:[100,250,500]});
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
  await selectPlanningLens(frame,"resources");
  await frame.locator('[data-action="clear-selection"]').click();
  const block=frame.locator('.dp-resource-row[data-resource-id="LB1"] .dp-block[data-assignment-id="N01"]');
  const machine=frame.locator('.dp-resource-row[data-resource-id="LB2"] .dp-track');
  // The bottom resource panels stay fixed. Bring both rows into the working
  // area and check the exact pointer coordinates before moving the machine.
  await block.scrollIntoViewIfNeeded();
  await machine.evaluate(el=>el.scrollIntoView({block:'nearest',inline:'nearest'}));
  const c=await block.boundingBox(),d=await machine.boundingBox();
  const hit = (el,[dx,dy]) => {
    const box=el.getBoundingClientRect();
    return el.contains(document.elementFromPoint(box.x+dx,box.y+dy));
  };
  expect(await block.evaluate(hit,[40,18])).toBe(true);
  expect(await machine.evaluate(hit,[c.x+40-d.x,25])).toBe(true);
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
  await packageAt(frame,'N03').scrollIntoViewIfNeeded();
  const a=await packageAt(frame,'N03').boundingBox();await page.mouse.move(a.x+25,a.y+18);await page.mouse.down();await page.mouse.move(a.x+25+hour.width/2,a.y+18,{steps:10});
  await expect(frame.locator('.dp-drag-preview')).toBeVisible();await page.keyboard.press('Escape');await page.mouse.up();await expect(frame.locator('.dp-drag-preview')).toBeHidden();
  expect((await state(request,baseURL,company.id)).value.planningAssignments).toEqual(before.planningAssignments);
});

test('column and group drag changes presentation only; direct employee and means editors are reachable', async ({page,context,request,baseURL}) => {
  await page.setViewportSize({width:1680,height:1100});
  const {frame,company}=await open({page,context,request,baseURL}),before=(await state(request,baseURL,company.id)).value;
  await frame.locator('[data-dp="layout"]').selectOption('table');
  await frame.locator('th[data-column="people"]').dragTo(frame.locator('.dp-groupbar'));
  await expect(frame.locator('.dp-group-chip[data-group="people"]')).toBeVisible();
  await frame.locator('.dp-group-chip[data-group="people"]').dragTo(frame.locator('.dp-group-chip[data-group="project"]'));
  expect(await frame.locator('.dp-group-chip').evaluateAll(nodes=>nodes.map(n=>n.dataset.group))).toEqual(['people','project','phase','activity']);
  await frame.locator('th[data-column="date"]').dragTo(frame.locator('th[data-column="project"]'));
  expect((await frame.locator('th[data-column]').evaluateAll(nodes=>nodes.map(n=>n.dataset.column)))[0]).toBe('date');
  await frame.locator('button[data-lens="people"]').click();
  await frame.locator('[data-dp="layout"]').selectOption('board');
  await frame.locator('.dp-resource-row[data-resource-id="JAN"] .dp-row-label [data-action="resource-details"]').click();
  const person=frame.getByTestId('dp-employee-dialog');await expect(person).toBeVisible();await expect(person.locator('[name="name"]')).toHaveValue('Jan');await person.getByRole('button',{name:'Sluiten',exact:true}).click();
  await selectPlanningLens(frame,"resources");await frame.locator('.dp-resource-row[data-resource-id="BUS"] .dp-row-label [data-action="resource-details"]').click();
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
    const actions = source.locator('[data-action="block-menu"]');
    await actions.tap();
    await expect(frame.locator('[data-context-action="edit"]')).toBeVisible();
    await page.keyboard.press('Escape');
    const menuBox = await actions.boundingBox(), menuX = menuBox.x + menuBox.width/2, menuY = menuBox.y + menuBox.height/2;
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:menuX,y:menuY,id:2}]});
    for(let i=1;i<=12;i++)await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:menuX+hour.width/2*i/12,y:menuY,id:2}]});
    await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    await expect.poll(async()=>{const {value}=await state(request,baseURL,company.id);return value.planningAssignments.find(a=>a.id==='N03').startTime;}).toBe('14:00');
    await expect(frame.locator('[data-context-action="edit"]')).toHaveCount(0);
    await info.attach('tablet-touch-move',{body:await page.screenshot(),contentType:'image/png'});
  }finally{await context.close();}
});

test('phone lenses show people and means first without changing canonical totals; machine filter excludes other means', async ({page,context,request,baseURL},info) => {
  await page.setViewportSize({width:390,height:844});
  const {frame}=await open({page,context,request,baseURL});
  await expect(page.locator('html')).toHaveAttribute('data-mobile-mode','view');
  await expect(frame.locator('.dp-reader-bar')).toBeVisible();
  await expect(frame.locator('.dp-mobile-list')).toBeHidden();
  await page.locator('[data-mobile-action=currentMode]').click();
  await page.locator('#mobileSheet [data-mobile-action=mode]').click();
  await expect(page.locator('html')).toHaveAttribute('data-mobile-mode','edit');
  await frame.locator('.dp-mobile-card[data-assignment-id="N02"] [data-select-id]').check();
  await frame.locator('button[data-lens="people"]').click();
  const jan=frame.locator('[data-mobile-resource-id="JAN"]'),piet=frame.locator('[data-mobile-resource-id="PIET"]');
  await expect(jan.locator('.dp-mobile-resource-head')).toContainText('6 uur ingepland');
  await expect(piet.locator('.dp-mobile-resource-head')).toContainText('2 uur ingepland');
  await expect(jan.locator('.dp-mobile-card[data-assignment-id="N02"]')).toHaveClass(/is-selected/);
  await expect(frame.getByTestId('dp-metric-required')).toHaveText('15');await expect(frame.getByTestId('dp-metric-planned')).toHaveText('12');
  await jan.locator('.dp-mobile-resource-head [data-action="resource-details"]').first().click();await expect(frame.getByTestId('dp-employee-dialog').locator('[name="name"]')).toHaveValue('Jan');await frame.getByTestId('dp-employee-dialog').getByRole('button',{name:'Sluiten',exact:true}).click();
  await selectPlanningLens(frame,"resources");
  await expect(frame.locator('[data-mobile-resource-id="GAS"] .dp-mobile-resource-head')).toContainText('Verbruiksmiddel');
  await expect(frame.locator('[data-mobile-resource-id="LB1"] .dp-mobile-card')).toHaveCount(2);
  await expect(frame.getByTestId('dp-metric-required')).toHaveText('15');await expect(frame.getByTestId('dp-metric-planned')).toHaveText('12');
  await frame.locator('[data-action="filters"]').click();await frame.locator('[data-dp="resourceType"]').selectOption('machine');
  const resourceIds=await frame.locator('[data-mobile-resource-id]').evaluateAll(nodes=>nodes.map(node=>node.dataset.mobileResourceId));expect(resourceIds.sort()).toEqual(['BOOR','LB1','LB2']);
  await expect(frame.locator('[data-mobile-resource-id="LB1"] .dp-mobile-card[data-assignment-id="N02"]')).toHaveClass(/is-selected/);
  await info.attach('phone-resources-filter',{body:await page.screenshot(),contentType:'image/png'});
});

test('untimed work moves by date and both calendar edges resize without opening properties or multiplying demand', async ({page,context,request,baseURL}) => {
  await page.setViewportSize({width:1680,height:1100});
  const {frame,company} = await open({page,context,request,baseURL}, value => {
    Object.assign(value.planningAssignments.find(a => a.id === 'N03'), {startTime:'', endTime:'', hours:16.666667});
    return value;
  });
  const task = () => frame.locator(`.dp-block[data-assignment-ids*='"N03"']`).last();
  const day = '2026-12-08';
  const bookings = async () => (await state(request,baseURL,company.id)).value.planningAssignments.filter(a => a.ganttTaskId === 'T-N03');
  await openPlanboardMore(frame);
  await frame.locator('button[data-scale="day"]').click();
  const firstDay=frame.locator('.dp-axis-lower .dp-axis-cell').first();
  await expect(firstDay).toBeVisible();
  const dayWidth=await firstDay.evaluate(cell=>cell.getBoundingClientRect().width);
  await drag(page,task(),{dx:dayWidth});
  await expect.poll(async () => (await bookings())[0].date).toBe(day);
  await expect(frame.locator('dialog[open]')).toHaveCount(0);
  await drag(page,task().locator('[data-resize="end"]'),{dx:dayWidth*2});
  await expect.poll(async () => (await bookings()).map(a => a.date).sort()).toEqual([day,'2026-12-09','2026-12-10']);
  expect((await bookings()).reduce((sum,a) => sum + a.hours,0)).toBeCloseTo(16.666667,8);
  expect((await bookings()).filter(a => a.sourceAssignmentId)).toHaveLength(1);
  await drag(page,task().locator('[data-resize="start"]'),{dx:dayWidth});
  await expect.poll(async () => (await bookings()).map(a => a.date).sort()).toEqual(['2026-12-09','2026-12-10']);
  await drag(page,task().locator('[data-resize="end"]'),{dx:-dayWidth});
  await expect.poll(async () => (await bookings()).map(a => [a.id,a.date,a.hours,a.startTime,a.endTime])).toEqual([['N03','2026-12-09',16.666667,'','']]);
  await page.reload({waitUntil:'domcontentloaded'});
  await expect(task()).toBeVisible();
  await expect(frame.locator('dialog[open]')).toHaveCount(0);
  await task().dblclick();
  await expect(frame.getByTestId('dp-assignment-dialog')).toBeVisible();
});

test('hour-detail drag sets times for an unscheduled package in place and retains decimal workload', async ({page,context,request,baseURL}) => {
  await page.setViewportSize({width:1680,height:1100});
  const {frame,company} = await open({page,context,request,baseURL}, value => {
    Object.assign(value.planningAssignments.find(a => a.id === 'N03'), {startTime:'', endTime:'', employeeIds:[], hours:0.8});
    return value;
  });
  const hour = (await frame.locator('.dp-axis-cell[data-slot-start]').first().boundingBox()).width;
  const block = packageAt(frame,'N03');
  await drag(page,block,{dx:hour});
  const times = async () => { const item = (await state(request,baseURL,company.id)).value.planningAssignments.find(row => row.id==='N03'); return [item.startTime,item.endTime,item.hours]; };
  await expect.poll(times).toEqual(['09:00','09:45',0.8]);
  await drag(page,block.locator('[data-resize="start"]'),{dx:-hour/2});
  await expect.poll(times).toEqual(['08:30','09:45',0.8]);
  await drag(page,block.locator('[data-resize="end"]'),{dx:hour/2});
  await expect.poll(times).toEqual(['08:30','10:15',0.8]);
  await expect(frame.locator('dialog[open]')).toHaveCount(0);
});

for (const [scale, daysPerCell] of [['week',7], ['month',31]]) {
  test(`one-day moves and both edges remain reachable on a compact ${scale} bar`, async ({page,context,request,baseURL}) => {
    await page.setViewportSize({width:1680,height:1100});
    const {frame,company} = await open({page,context,request,baseURL});
    const task = () => frame.locator(`.dp-block[data-assignment-ids*='"N03"']`).last();
    const dates = async () => (await state(request,baseURL,company.id)).value.planningAssignments.filter(a => a.ganttTaskId==='T-N03').map(a=>a.date).sort();
    await openPlanboardMore(frame);
    await frame.locator(`button[data-scale="${scale}"]`).click();
    const day = (await frame.locator('.dp-axis-lower .dp-axis-cell').first().boundingBox()).width / daysPerCell;
    await drag(page,task(),{dx:day});
    await expect.poll(dates).toEqual(['2026-12-08']);
    await drag(page,task().locator('[data-resize="start"]'),{dx:-day});
    await expect.poll(dates).toEqual(['2026-12-07','2026-12-08']);
    await drag(page,task().locator('[data-resize="end"]'),{dx:-day});
    await expect.poll(dates).toEqual(['2026-12-07']);
    await expect(frame.locator('dialog[open]')).toHaveCount(0);
  });
}

test('hour detail shows complete early and late shifts and restores its usual hours on the next day', async ({page,context,request,baseURL}) => {
  const {frame} = await open({page,context,request,baseURL}, value => {
    for (const [id, startTime, endTime] of [['N01','04:30','06:15'], ['N03','19:00','20:15']]) {
      Object.assign(value.planningAssignments.find(row => row.id === id), {startTime, endTime, employeeIds:[], resourceBookings:[]});
    }
    return value;
  });
  const hourCells = frame.locator('.dp-axis-cell[data-slot-start]');
  await expect(hourCells.first()).toHaveAttribute('data-slot-start','04:00');
  await expect(hourCells.last()).toHaveAttribute('data-slot-start','20:00');
  for (const [id, start] of [['N01','04:30'], ['N03','19:00']]) {
    const bar = packageAt(frame,id);
    await bar.scrollIntoViewIfNeeded();
    await expect(bar).toBeVisible();
    await bar.dblclick();
    const editor = frame.getByTestId('dp-assignment-dialog');
    await expect(editor.locator('[name="startTime"]')).toHaveValue(start);
    await editor.getByRole('button',{name:'Sluiten',exact:true}).click();
  }
  await frame.locator('[data-lens="people"]').click();
  await frame.locator('[data-action="next"]').click();
  await expect(hourCells.first()).toHaveAttribute('data-slot-start','06:00');
  await expect(hourCells.last()).toHaveAttribute('data-slot-start','17:00');
});

test('shift range follows grouped rows and list action menus keep native keyboard behavior', async ({page,context,request,baseURL}) => {
  await page.setViewportSize({width:1680,height:1100});
  const {frame}=await open({page,context,request,baseURL});
  await packageAt(frame,'N01').click({position:{x:18,y:15}});
  await packageAt(frame,'N03').click({position:{x:18,y:15},modifiers:['Shift']});
  const selected = () => frame.locator('.dp-block.is-selected').evaluateAll(nodes=>nodes.map(el=>el.dataset.assignmentId));
  expect(await selected()).toEqual(['N01','N02','N03']);
  await packageAt(frame,'N02').click({position:{x:18,y:15},modifiers:['Shift']});
  expect(await selected()).toEqual(['N01','N02']);
  await packageAt(frame,'N01').click({button:'right'});
  await expect(frame.getByRole('menu')).toContainText('2 dagboekingen');
  await page.keyboard.press('Escape');
  await expect(packageAt(frame,'N01')).toBeFocused();
  await frame.locator('[data-action="clear-selection"]').click();
  await frame.locator('[data-dp="layout"]').selectOption('table');
  const rows = frame.locator('tr[data-assignment-id]');
  await rows.first().locator('[data-select-id]').click();
  await rows.nth(2).locator('[data-select-id]').click({modifiers:['Shift']});
  await expect(frame.locator('tr.is-selected')).toHaveCount(3);
  await frame.locator('[data-action="clear-selection"]').click();
  const button = frame.locator('tr[data-assignment-id="N01"] [data-action="block-menu"]');
  await button.focus(); await page.keyboard.press('Enter');
  await expect(frame.locator('[data-context-action="details"]')).toBeFocused();
  await page.keyboard.press('ArrowDown'); await expect(frame.locator('[data-context-action="edit"]')).toBeFocused();
  await page.keyboard.press('End'); await expect(frame.locator('[data-context-action="remove"]')).toBeFocused();
  await page.keyboard.press('Escape'); await expect(button).toBeFocused(); await expect(frame.locator('dialog[open]')).toHaveCount(0);
});

for (const [lens,toId] of [['people','JAN'],['resources','BOOR']]) {
  test(`drop multiple unassigned packages onto a named ${lens} row`, async ({page,context,request,baseURL}) => {
    await page.setViewportSize({width:1680,height:1500});
    const {frame,company}=await open({page,context,request,baseURL}, value=>{
      for (const [id,startTime,endTime] of [['Z01','10:00','11:00'],['Z02','11:00','12:00']]) {
        Object.assign(value.planningAssignments.find(a=>a.id===id),{startTime,endTime,employeeIds:[],resourceBookings:[]});
      }
      // The drop target is free in the two chosen intervals.
      value.planningAssignments.find(a=>a.id==='N02').employeeIds=[];
      return value;
    });
    await selectPlanningLens(frame,lens);
    const from = id => frame.locator(`.dp-resource-row[data-resource-id=""] .dp-block[data-assignment-id="${id}"]`);
    await from('Z01').click({position:{x:18,y:15}});
    await from('Z02').click({position:{x:18,y:15},modifiers:['Control']});
    const to = frame.locator(`.dp-resource-row[data-resource-id="${toId}"] .dp-track`);
    await from('Z01').scrollIntoViewIfNeeded();
    const a=await from('Z01').boundingBox(),b=await to.boundingBox();
    await page.mouse.move(a.x+18,a.y+18);await page.mouse.down();await page.mouse.move(a.x+18,b.y+24,{steps:10});await page.mouse.up();
    await expect.poll(async()=> (await state(request,baseURL,company.id)).value.planningAssignments.filter(r=>['Z01','Z02'].includes(r.id)).map(r=>lens==='people'?r.employeeIds:r.resourceBookings.map(q=>q.resourceId))).toEqual([[toId],[toId]]);
    await expect(frame.locator('dialog[open]')).toHaveCount(0);
  });
}

test('a calendar drag over the year boundary moves the single package exactly four days', async ({page,context,request,baseURL}) => {
  await page.setViewportSize({width:1680,height:1100});
  const {frame,company}=await open({page,context,request,baseURL}, value=>{
    value.planningAssignments.push({id:'year-end',projectId:'P-26041',departmentId:'PR',title:'Jaarwisseling',date:'2026-12-31',hours:0.8,startTime:'',endTime:'',employeeIds:[],resourceBookings:[],requiredPeople:1,source:'manual',hoursSource:'manual-assignment',releaseStatus:'concept'});
    return value;
  });
  await openPlanboardMore(frame);
  await frame.locator('button[data-scale="month"]').click();
  const cell=await frame.locator('.dp-axis-lower .dp-axis-cell').first().boundingBox();
  await drag(page,packageAt(frame,'year-end'),{dx:cell.width * 4 / 31});
  await expect.poll(async()=> (await state(request,baseURL,company.id)).value.planningAssignments.find(r=>r.id==='year-end').date).toBe('2027-01-04');
  await expect(frame.locator('dialog[open]')).toHaveCount(0);
});

test('unassigned filter includes a staffed task with outstanding hours', async ({page,context,request,baseURL}) => {
  const {frame} = await open({page,context,request,baseURL}, value => {
    value.planningAssignments.find(row => row.id === 'N03').hours = 1.8;
    return value;
  });
  await frame.locator('[data-dp="layout"]').selectOption('table');
  await frame.locator('[data-action="filters"]').click();
  await frame.locator('[data-dp="status"]').selectOption('unassigned');
  const rows = frame.locator('tbody tr[data-assignment-id]');
  await expect(rows).toHaveCount(2);
  await expect(rows.filter({hasText:'Maatcontrole'})).toHaveCount(1);
  await expect(frame.getByTestId('dp-metric-unassigned')).toHaveText('3,8');
});

test('named day planning view survives reload and stays within the selected company', async ({page,context,request,baseURL}) => {
  const {frame} = await open({page,context,request,baseURL});
  await openPlanboardMore(frame);
  await frame.locator('[data-scale="week"]').click();
  await frame.locator('[data-lens="people"]').click();
  await openPlanboardMore(frame);
  await frame.locator('[data-action="save-view"]').click();
  await frame.getByRole('textbox',{name:'Naam van deze weergave'}).fill('Productie per persoon');
  await frame.getByRole('button',{name:'Opslaan',exact:true}).click();
  const presets = frame.locator('[data-dp="preset"]');
  await expect(presets.locator('option')).toHaveCount(2);
  await page.reload({waitUntil:'domcontentloaded'});
  await openPlanboardMore(frame);
  await presets.selectOption({label:'Productie per persoon'});
  await expect(frame.getByTestId('dayplanning-board')).toHaveAttribute('data-scale','week');
  await expect(frame.getByTestId('dayplanning-board')).toHaveAttribute('data-view','people');

  const other = await open({page,context,request,baseURL});
  await expect(other.frame.locator('[data-dp="preset"] option')).toHaveCount(1);
});

test('mouse drags from a narrow bar action and from its painted outer borders on the customer board', async ({page,context,request,baseURL}) => {
  await page.setViewportSize({width:1366,height:900});
  const {frame,company} = await open({page,context,request,baseURL}, value => {
    // A package still coming directly from the project schedule, as in a fresh board.
    value.planningAssignments = value.planningAssignments.filter(item => item.id !== 'N03');
    return value;
  });
  await openPlanboardMore(frame);
  await frame.locator('button[data-scale="day"]').click();
  await frame.locator('[data-action="backlog"]').click();
  const bar = () => frame.locator('.dp-block').filter({has:frame.locator('.dp-block-label',{hasText:'Maatcontrole'})}).first();
  const dates = async () => (await state(request,baseURL,company.id)).value.planningAssignments.filter(row => row.ganttTaskId === 'T-N03').map(row => row.date).sort();
  const firstDay=frame.locator('.dp-axis-lower .dp-axis-cell').first();
  await expect(firstDay).toBeVisible();
  const dayWidth=await firstDay.evaluate(cell=>cell.getBoundingClientRect().width);
  async function pointerDrag(zone, distance, dy = 0) {
    await bar().evaluate(el => el.scrollIntoView({block:"center",inline:"nearest"}));
    const box = await bar().boundingBox();
    const menu = await bar().locator('[data-action="block-menu"]').boundingBox();
    const x = zone === 'menu' ? menu.x + menu.width / 2 : zone === 'left' ? box.x + 1 : box.x + box.width - 1;
    const y = zone === 'menu' ? menu.y + menu.height / 2 : box.y + box.height / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + distance, y + dy, {steps:7});
    const outline = frame.locator('.dp-bar-preview');
    await expect(outline).toBeVisible();
    const projection = await outline.boundingBox();
    if (zone === 'menu') expect(projection.x - box.x).toBeCloseTo(distance, 0);
    if (zone === 'left') expect(projection.x - box.x).toBeCloseTo(distance, 0);
    if (zone === 'right') expect(projection.width - box.width).toBeCloseTo(distance, 0);
    await page.mouse.up();
    await expect(frame.locator('dialog[open],[role="menu"]')).toHaveCount(0);
  }
  await pointerDrag('menu', dayWidth);
  await expect.poll(dates).toEqual(['2026-12-08']);
  await pointerDrag('left', -dayWidth, -40);
  await expect.poll(dates).toEqual(['2026-12-07','2026-12-08']);
  await pointerDrag('right', dayWidth);
  await expect.poll(dates).toEqual(['2026-12-07','2026-12-08','2026-12-09']);
  await pointerDrag('left', dayWidth);
  await expect.poll(dates).toEqual(['2026-12-08','2026-12-09']);
  await pointerDrag('right', -dayWidth);
  await expect.poll(dates).toEqual(['2026-12-08']);
  await page.reload({waitUntil:'domcontentloaded'});
  await expect(bar()).toHaveAttribute('data-start-date','2026-12-08');
  await bar().locator('[data-action="block-menu"]').click();
  await expect(frame.getByRole('menu')).toBeVisible();
});
