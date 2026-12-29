import {test, expect} from '@playwright/test';
import {startModuleTrial} from '../helpers/module-trial.mjs';

test('new project without a task template keeps department names and hours in Gantt and Capacity', async ({page, baseURL}) => {
  expect(new URL(baseURL).hostname).toBe('127.0.0.1');
  const id = 'PROJECT-910';
  const email = 'planner-' + crypto.randomUUID().slice(0,8) + '@example.test';
  const headers = {'X-CWS-Local-User-Email':email, Origin:baseURL};
  const created = await page.request.post('/api/companies', {headers, data:{
    action:'create', requestId:crypto.randomUUID(), name:'Montage 910',
    startTrial:true, starterDemo:true, language:'nl'
  }});
  expect(created.status()).toBe(201);
  await startModuleTrial(page.request, headers, (await created.json()).company, 'capaciteit');
  await page.setExtraHTTPHeaders({'X-CWS-Local-User-Email':email});
  await page.clock.setFixedTime(new Date('2026-12-14T10:00:00Z'));
  const f = page.frameLocator('#appFrame');
  const open = async app => {
    await page.goto('/app/?lang=nl&app=' + app);
    await expect(page.locator('#appFrame')).toHaveAttribute('data-loaded-app', app);
  };
  const save = async () => {
    expect(await page.evaluate(() => CWS.persistNow('department-budget'))).toBe(true);
    await expect(page.locator('#storagePill')).toHaveText('Alles opgeslagen');
  };
  const departments = [
    ['CWS-DEMO-D1','Voorbereiding',4],
    ['CWS-DEMO-D2','Productie',6],
    ['CWS-DEMO-D3','Montage',8],
  ];
  await open('projecten');
  await f.locator('#newProject').click();
  await f.locator('#npNr').fill(id);
  await f.locator('#npName').fill('Montagecontrole');
  await f.locator('#npStart').fill('14-12-2026');
  for (const [dept,,hours] of departments) {
    await f.locator('#npDeptHours input[data-dept-id="' + dept + '"]').fill(String(hours));
  }
  await f.locator('#npSave').click();
  await save();
  await open('gantt');
  await f.locator('#projectSearch').fill(id);
  await f.locator('[data-project-id="' + id + '"]').first().click();
  await f.locator('.r02-menu>summary').filter({hasText:'Taken & fasen'}).click();
  await f.locator('#generateBtn').click();
  await save();
  await open('capaciteit');
  const rows = await page.evaluate(pid => CWS.getState().ganttV2.byProject[pid].rows
    .map(r => [r.department,r.name,r.type]), id);
  expect(rows.filter(row => row[2]==='summary').map(([dept,name]) => [dept,name]))
    .toEqual(departments.map(([dept,name]) => [dept,name]));
  expect(rows.filter(row => row[2]==='task').map(([dept,name]) => [dept,name]))
    .toEqual(departments.map(([dept,name]) => [dept,name]));
  await f.locator('#periodPreset').selectOption('custom');
  await f.locator('#periodStart').fill('2026-12-14');
  await f.locator('#periodEnd').fill('2027-01-15');
  await f.locator('#applyPeriodBtn').click();
  const project = f.locator('[data-row-id="project:' + id + '"]');
  for (const [dept,,hours] of departments) {
    await f.locator('#deptSel').selectOption(dept);
    await expect(project.locator('[data-summary-planned]')).toHaveText(String(hours));
  }
});
