import {test, expect} from '@playwright/test';
import {dayPlanningB0} from '../helpers/dayplanning-fixture.mjs';

const admin = 'local-admin@cws.test';
const headers = (baseURL, companyId = '') => ({Origin: baseURL, 'X-CWS-Local-User-Email': admin,
  ...(companyId ? {'X-CWS-Company': companyId, Cookie: 'cws_company=' + companyId} : {})});

async function fixture({page, context, request, baseURL}, change = value => value) {
  const created = await request.post('/api/platform', {headers: headers(baseURL), data: {
    name: 'Planning workflow ' + crypto.randomUUID(), ownerEmail: admin, status: 'active'
  }});
  expect(created.status(), await created.text()).toBe(201);
  const {company} = await created.json();
  const before = await request.get('/api/state?payload=raw-state', {headers: headers(baseURL, company.id)});
  const saved = await request.put('/api/state', {headers: headers(baseURL, company.id), data: {
    state: change(dayPlanningB0()), baseVersion: Number(before.headers()['x-cws-version'])
  }});
  expect(saved.ok(), await saved.text()).toBe(true);
  const selected = await context.request.post('/api/companies', {headers: headers(baseURL), data: {action: 'select', companyId: company.id}});
  expect(selected.ok(), await selected.text()).toBe(true);
  await page.setViewportSize({width: 1600, height: 1100});
  await page.goto('/index.html?app=capaciteit-dagplanning', {waitUntil: 'domcontentloaded'});
  const frame = page.frameLocator('#appFrame');
  await expect(frame.getByTestId('dayplanning-board')).toHaveAttribute('data-ready', 'true');
  const state = async () => {
    const response = await request.get('/api/state?payload=raw-state', {headers: headers(baseURL, company.id)});
    expect(response.ok(), await response.text()).toBe(true);
    return response.json();
  };
  return {frame, state};
}

for (const [lens, id, selector] of [['people', 'AHMED', 'employee'], ['resources', 'BUS', 'resource']]) {
  test(`${lens}-first planning keeps the chosen row when a Gantt activity is selected and saved`, async ({page, context, request, baseURL}, info) => {
    const args = {page, context, request, baseURL};
    const {frame, state} = await fixture(args, value => {
      value.planningAssignments = value.planningAssignments.filter(row => row.id !== 'N03');
      return value;
    });
    await frame.locator(`[data-lens="${lens}"]`).click();
    const track = frame.locator(`.dp-resource-row[data-resource-id="${id}"] .dp-track`);
    const bounds = await track.boundingBox();
    await track.dblclick({position: {x: bounds.width * 7 / 12, y: 25}});
    const editor = frame.getByTestId('dp-assignment-dialog');
    await expect(editor.locator(`[data-${selector}-id="${id}"]`)).toBeChecked();
    await editor.locator('[name="projectId"]').selectOption('P-26041');
    await editor.locator('[name="ganttTaskId"]').selectOption('T-N03');
    await expect(editor.locator(`[data-${selector}-id="${id}"]`)).toBeChecked();
    await expect(editor.locator('[name="startTime"]')).toHaveValue('13:00');
    await expect(editor.locator('[name="endTime"]')).toHaveValue('14:00');
    await editor.getByTestId('dp-save').click();
    await expect(editor).toHaveCount(0);
    const assigned = (await state()).planningAssignments.filter(row => row.ganttTaskId === 'T-N03');
    expect(assigned).toHaveLength(1);
    expect(assigned[0]).toMatchObject({projectId: 'P-26041', date: '2026-12-07', hours: 1});
    expect(selector === 'employee' ? assigned[0].employeeIds : assigned[0].resourceBookings.map(row => row.resourceId)).toContain(id);
    await page.reload({waitUntil: 'domcontentloaded'});
    await expect(frame.locator(`.dp-resource-row[data-resource-id="${id}"] .dp-block`).filter({hasText: 'Maatcontrole'})).toHaveCount(1);
    await info.attach('chosen-row-retained', {body: await page.screenshot(), contentType: 'image/png'});
  });
}

test('new work opened in a project row inherits that project and department with all departments visible', async ({page, context, request, baseURL}) => {
  const {frame, state} = await fixture({page, context, request, baseURL});
  const before = await state();
  await frame.locator('button[data-department=""]').click();
  const track = frame.locator('.dp-track[data-row-key*="/activity:P-26041/T-N02"]');
  const bounds = await track.boundingBox();
  await track.dblclick({position: {x: bounds.width * 8 / 12, y: 25}});
  const editor = frame.getByTestId('dp-assignment-dialog');
  await expect(editor.locator('[name="projectId"]')).toHaveValue('P-26041');
  await expect(editor.locator('[name="departmentId"]')).toHaveValue('PR');
  await expect(editor.locator('[name="ganttTaskId"]')).toHaveValue('');
  await editor.locator('[name="title"]').fill('Extra werk vanaf projectrij');
  await editor.getByTestId('dp-save').click();
  await expect(editor).toHaveCount(0);
  const after = await state();
  expect(after.planningAssignments.find(row => row.title === 'Extra werk vanaf projectrij')).toMatchObject({projectId: 'P-26041', departmentId: 'PR', ganttTaskId: ''});
  expect(after.planningAssignments.find(row => row.id === 'N02')).toEqual(before.planningAssignments.find(row => row.id === 'N02'));
});

test('changing the activity retains people, means and times explicitly edited after the first choice', async ({page, context, request, baseURL}) => {
  const {frame, state} = await fixture({page, context, request, baseURL}, value => {
    value.planningAssignments = value.planningAssignments.filter(row => row.id !== 'N03');
    return value;
  });
  await frame.locator('.dp-toolbar [data-action="add-assignment"]').click();
  const editor = frame.getByTestId('dp-assignment-dialog');
  await editor.locator('[name="projectId"]').selectOption('P-26041');
  await editor.locator('[name="ganttTaskId"]').selectOption('T-N02');
  await editor.locator('[data-employee-id="AHMED"]').check();
  await editor.locator('[data-resource-id="BUS"]').check();
  await editor.locator('[name="startTime"]').fill('13:15');
  await editor.locator('[name="endTime"]').fill('14:15');
  await editor.locator('[name="ganttTaskId"]').selectOption('T-N03');
  await expect(editor.locator('[data-employee-id="AHMED"]')).toBeChecked();
  await expect(editor.locator('[data-resource-id="BUS"]')).toBeChecked();
  await expect(editor.locator('[name="startTime"]')).toHaveValue('13:15');
  await expect(editor.locator('[name="endTime"]')).toHaveValue('14:15');
  await editor.getByTestId('dp-save').click();
  await expect(editor).toHaveCount(0);
  const stored = await state();
  expect(stored.planningAssignments.find(row => row.ganttTaskId === 'T-N03')).toMatchObject({employeeIds: ['AHMED'], resourceBookings: [{resourceId: 'BUS', quantity: 1}], startTime: '13:15', endTime: '14:15'});
  expect(stored.planningAssignments.find(row => row.id === 'N02')).toMatchObject({employeeIds: ['JAN'], startTime: '09:00', endTime: '12:00'});
});

for (const width of [1600, 390]) {
  test(`cancelled source work stays cancelled after reload and can be reopened without duplicate work at ${width}px`, async ({page, context, request, baseURL}, info) => {
    const {frame, state} = await fixture({page, context, request, baseURL});
    await page.setViewportSize({width, height: 1100});
    const before = (await state()).planningAssignments.find(row => row.id === 'N02');
    const open = async () => {
      if (width < 700) await frame.locator('.dp-mobile-card[data-assignment-id="N02"] [data-action="details"]').click();
      else await frame.locator('.dp-block[data-assignment-id="N02"]').last().dblclick({position: {x: 40, y: 18}});
      const editor = frame.getByTestId('dp-assignment-dialog');
      await expect(editor).toBeVisible();
      return editor;
    };
    let editor = await open();
    await editor.locator('[name="remainingHours"]').fill('2');
    await editor.locator('[name="status"]').selectOption('geannuleerd');
    await editor.getByTestId('dp-save').click();
    await expect(editor).toHaveCount(0);
    await expect(frame.getByTestId('dp-metric-required')).toHaveText('9');
    await expect(frame.getByTestId('dp-metric-planned')).toHaveText('9');
    await expect(frame.locator('[data-assignment-id="N02"]')).toHaveCount(0);
    expect((await state()).planningAssignments.find(row => row.id === 'N02')).toMatchObject({status: 'geannuleerd', sourceAssignmentId: before.sourceAssignmentId});
    await page.reload({waitUntil: 'domcontentloaded'});
    await expect(frame.getByTestId('dp-metric-required')).toHaveText('9');
    await expect(frame.getByTestId('dayplanning-board')).not.toContainText('Lassen liggers');
    if (width < 700) await frame.locator('.dp-mobile-card[data-assignment-id="N03"] [data-select-id]').check();
    else await frame.locator('.dp-block[data-assignment-id="N03"]').last().click({position: {x: 40, y: 18}});
    await frame.locator('[data-action="filters"]').click();
    await frame.locator('[data-dp="status"]').selectOption('cancelled');
    await expect(frame.locator('.dp-selectionbar')).toHaveCount(0);
    await frame.locator('[data-action="filters"]').click();
    await expect(frame.locator('.dp-filter-summary')).toContainText('Geannuleerd');
    await expect(frame.getByTestId('dp-metric-required')).toHaveText('0');
    await expect(frame.getByTestId('dp-metric-planned')).toHaveText('0');
    if (width < 700) await expect(frame.locator('.dp-mobile-card[data-assignment-id="N02"]')).toContainText('Geannuleerd');
    else {
      const block = frame.locator('.dp-block[data-assignment-id="N02"]').last();
      await expect(block).toHaveClass(/is-cancelled/);
      await expect(block.locator('[data-resize]')).toHaveCount(0);
      await block.click({button: 'right'});
      await expect(frame.locator('[data-context-action="edit"]')).toBeEnabled();
      await expect(frame.locator('[data-context-action="split"], [data-context-action="share"], [data-context-action="move"]')).toHaveCount(0);
      await page.keyboard.press('Escape');
    }
    await frame.locator('[data-action="backlog"]').click();
    await expect(frame.locator('.dp-pickcard').filter({hasText: 'Lassen liggers'})).toHaveCount(0);
    await frame.locator('[data-action="close-panel"]').click();
    editor = await open();
    await expect(editor.getByRole('button', {name: 'Restwerk opnieuw plannen', exact: true})).toHaveCount(0);
    await expect(editor.locator('[name="ganttTaskId"]')).toHaveValue('T-N02');
    await expect(editor.locator('[data-employee-id="JAN"]')).toBeChecked();
    await expect(editor.locator('[data-resource-id="LB1"]')).toBeChecked();
    await expect(editor.getByRole('button', {name: 'Delen / uitnodigen', exact: true})).toHaveCount(0);
    await editor.locator('[name="status"]').selectOption('gepland');
    await editor.getByTestId('dp-save').click();
    await expect(editor).toHaveCount(0);
    await frame.locator('[data-action="filters"]').click();
    await frame.locator('[data-dp="status"]').selectOption('all');
    await expect(frame.getByTestId('dp-metric-required')).toHaveText('15');
    await expect(frame.getByTestId('dp-metric-planned')).toHaveText('12');
    const restored = (await state()).planningAssignments;
    expect(restored).toHaveLength(5);
    expect(restored.find(row => row.id === 'N02')).toMatchObject({ganttTaskId: before.ganttTaskId, sourceAssignmentId: before.sourceAssignmentId, hours: 6, employeeIds: ['JAN'], resourceBookings: [{resourceId: 'LB1', quantity: 1}], status: 'gepland'});
    await info.attach('cancel-reopen-' + width, {body: await page.screenshot(), contentType: 'image/png'});
  });
}
