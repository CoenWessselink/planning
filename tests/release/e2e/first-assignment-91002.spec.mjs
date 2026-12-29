import {enableMobileEditing} from '../helpers/mobile-view.mjs';
import {test, expect} from '@playwright/test';
import {startModuleTrial} from '../helpers/module-trial.mjs';

const translations = [
  ['nl', 'Afdelingen beheren', 'Nieuw', 'Sluiten', 'Vul de naam van de medewerker in.', 1440],
  ['en', 'Manage departments', 'New', 'Close', "Enter the employee's name.", 1024],
  ['de', 'Abteilungen verwalten', 'Neu', 'Schließen', 'Geben Sie den Namen der Person ein.', 390],
];

for (const [lang, manage, add, close, nameError, width] of translations) {
  test('first assignment creates its department, person and machine without losing the draft – ' + lang, async ({page, baseURL}) => {
    expect(new URL(baseURL).hostname).toBe('127.0.0.1');
    const email = 'first-job-' + crypto.randomUUID().slice(0, 8) + '@example.test';
    const headers = {'X-CWS-Local-User-Email':email, Origin:baseURL};
    const created = await page.request.post('/api/companies', {headers, data:{
      action:'create', requestId:crypto.randomUUID(), name:'Montage 13', language:lang,
      startTrial:true, starterDemo:false
    }});
    expect(created.status()).toBe(201);
    await startModuleTrial(page.request, headers, (await created.json()).company, 'planbord');
    await page.setExtraHTTPHeaders({'X-CWS-Local-User-Email':email});
    await page.clock.setFixedTime(new Date('2026-12-14T10:00:00Z'));
    const f = page.frameLocator('#appFrame');
    const open = async app => {
      await page.goto('/app/?app=' + app + '&lang=' + lang);
      await expect(page.locator('#appFrame')).toHaveAttribute('data-loaded-app', app);
    };
    await open('projecten');
    await f.locator('#newProject').click();
    await f.locator('#npNr').fill('BLANK-13');
    await f.locator('#npName').fill('Hal 2');
    await f.locator('#npStart').fill('14-12-2026');
    await f.locator('#npSave').click();
    await expect(f.locator('#npSave')).toBeHidden();

    await page.setViewportSize({width, height:940});
    await open('capaciteit-dagplanning');
    if(width<768){
      await expect(f.locator('.dp-reader-bar')).toBeVisible();
      await expect(f.locator('[data-action=add-assignment]:visible')).toHaveCount(0);
      await enableMobileEditing(page);
    }
    await f.locator('[data-action=add-assignment]:visible').first().click();
    const draft = f.getByTestId('dp-assignment-dialog');
    await draft.locator('[name=projectId]').selectOption('BLANK-13');
    await draft.locator('[name=title]').fill('Montage 01');
    const setup = draft.getByRole('button', {name:manage, exact:true});
    const popup = page.locator('.cws-planning-settings-dialog');
    const editor = page.frameLocator('iframe[data-planning-settings="afdelingen"]');
    const dismiss = async () => {
      await popup.getByRole('button', {name:close, exact:true}).last().click();
      await expect(popup).toBeHidden();
    };
    await setup.click();
    await dismiss();
    await expect(setup).toBeFocused();
    await setup.click();
    await editor.getByRole('button', {name:add, exact:true}).click();
    const cell = editor.locator('tbody tr').last().locator('td[data-key=name]');
    await cell.fill('Machinebank');
    await cell.press('Tab');
    await dismiss();
    await expect(draft.locator('[name=departmentId] option:checked')).toHaveText('Machinebank');
    await expect(draft.locator('[name=title]')).toHaveValue('Montage 01');
    await expect(setup).toHaveCount(0);
    const dept = await draft.locator('[name=departmentId]').inputValue();

    await draft.locator('[data-add-employee]').click();
    const employee = f.getByTestId('dp-employee-dialog');
    await expect(employee.locator('[name=dept]')).toHaveValue(dept);
    await employee.locator('[name=name]').fill('   ');
    await employee.getByTestId('dp-save').click();
    await expect(employee.getByTestId('dp-dialog-errors')).toContainText(nameError);
    await employee.locator('[name=name]').fill('Monteur 01');
    await employee.getByTestId('dp-save').click();
    await expect(employee).toBeHidden();
    await expect(draft.locator('[name=preferred]')).toContainText('Monteur 01');
    await draft.locator('[data-employee-id]').check();
    await draft.locator('[data-search=resources]').fill('other');
    await draft.locator('[data-action=new-resource]').click();
    const equipment = f.getByTestId('dp-resource-dialog');
    await expect(equipment.locator('[name=dept]')).toHaveValue(dept);
    await equipment.locator('[name=name]').fill('Kraan 01');
    await equipment.locator('[name=type]').selectOption('machine');
    await equipment.getByTestId('dp-save').click();
    await expect(equipment).toBeHidden();
    await draft.locator('[data-resource-filter]').selectOption('machine');
    await draft.locator('input[data-resource-id]').check();
    await draft.getByTestId('dp-save').click();
    await expect(draft).toBeHidden();
    await page.reload();
    await expect(f.getByTestId('dayplanning-board')).toHaveAttribute('data-ready','true');
    const state = await page.evaluate(() => CWS.getState());
    expect(state.settings.tables.employees).toHaveLength(1);
    expect(state.planningAssignments).toHaveLength(1);
    const [work] = state.planningAssignments;
    expect(work).toMatchObject({projectId:'BLANK-13', title:'Montage 01', departmentId:dept, hours:1});
    expect(work.employeeIds).toEqual([state.settings.tables.employees[0].id]);
    expect(work.resourceBookings).toHaveLength(1);
    expect(state.resources.byId[work.resourceBookings[0].resourceId]).toMatchObject({type:'machine', name:'Kraan 01', dept});
  });
}

test('planners can schedule but cannot manage departments or add employees', async ({page, baseURL}) => {
  expect(new URL(baseURL).hostname).toBe('127.0.0.1');
  const admin='owner-'+crypto.randomUUID().slice(0,8)+'@example.test', planner='planner-'+crypto.randomUUID().slice(0,8)+'@example.test';
  const headers={'X-CWS-Local-User-Email':admin, Origin:baseURL};
  const created=await page.request.post('/api/companies', {headers, data:{
    action:'create', requestId:crypto.randomUUID(), name:'Empty company '+crypto.randomUUID(), startTrial:true, starterDemo:false, language:'en'
  }});
  expect(created.status()).toBe(201);
  const {company}=await created.json();
  await startModuleTrial(page.request, headers, company, 'planbord');
  const added=await page.request.put('/api/users', {headers:{...headers,'X-CWS-Company':company.id, Cookie:'cws_company='+company.id},
    data:{email:planner,role:'planner',displayName:'Planner',active:true}});
  expect(added.ok(), await added.text()).toBe(true);
  await page.setExtraHTTPHeaders({'X-CWS-Local-User-Email':planner});
  await page.goto('/app/?app=capaciteit-dagplanning&lang=en');
  const f=page.frameLocator('#appFrame');
  await f.locator('[data-action=add-assignment]:visible').first().click();
  const draft=f.getByTestId('dp-assignment-dialog');
  await expect(draft.locator('[name=departmentId] option:checked')).toHaveText('No department');
  await expect(draft).not.toContainText('Ask your administrator to set up a department.');
  await expect(draft.locator('[data-setup-departments],[data-add-employee]')).toHaveCount(0);
});
