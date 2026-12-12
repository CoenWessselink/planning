import {test, expect} from '@playwright/test';

test('customer overview counts Mijn werk only when enabled explicitly and never adds internal modules', async ({page, baseURL}) => {
  expect(new URL(baseURL).hostname).toBe('127.0.0.1');
  const ownerEmail = 'local-admin@cws.test';
  const headers = {Origin:baseURL, 'X-CWS-Local-User-Email':ownerEmail};
  const created = await page.request.post('/api/platform', {headers, data:{
    ownerEmail, status:'active', name:'Module test ' + crypto.randomUUID().slice(0,8),
  }});
  expect(created.status()).toBe(201);
  const companyId = (await created.json()).company.id;
  const selected = await page.request.post('/api/companies',{headers,data:{action:'select',companyId}});
  expect(selected.ok()).toBe(true);
  for (const [moduleIds,expected] of [
    [['*'],4], [['*','mijnwerk'],5], [['projecten','mijnwerk','planbord'],2], [['*'],4]
  ]) {
    const changed = await page.request.patch('/api/platform', {headers, data:{companyId,moduleIds}});
    expect(changed.ok()).toBe(true);
    await page.goto('/beheer/?lang=nl&tab=overzicht');
    await expect(page.locator('.stats .stat').last().locator('strong')).toHaveText(String(expected));
    await page.goto('/app/?lang=nl&app=projecten');
    await expect(page.locator('#appFrame')).toHaveAttribute('data-loaded-app','projecten');
    expect(await page.evaluate(() => CWSCompany.get().company.moduleIds.includes('mijnwerk')))
      .toBe(moduleIds.includes('mijnwerk'));
  }
});
