import {test, expect} from '@playwright/test';

const cases = [
  ['nl', 1440, '14 dagen gratis proberen'],
  ['en', 390, 'Try free for 14 days'],
  ['de', 390, '14 Tage kostenlos testen'],
];

for(const mode of ['0','import','skip-import'])test('new trial start choice '+mode+' stays optional and creates only one empty company',async({page})=>{
  const suffix=crypto.randomUUID().slice(0,8),email='trial-start-'+suffix+'@example.test';await page.setExtraHTTPHeaders({'X-CWS-Local-User-Email':email});const payments=[];page.on('request',request=>{if(/^\/(betalen\/|api\/billing\/checkout)/.test(new URL(request.url()).pathname))payments.push(request.url());});
  await page.goto('/beheer/?trial=1&lang=nl');await page.locator('#field-name').fill('Start '+suffix);await page.locator('#field-displayName').fill('Nieuwe planner');await page.locator('#field-starterDemo').selectOption(mode==='skip-import'?'import':mode);const next=page.locator('#dialogSubmit');await next.click();await next.click();
  const response=page.waitForResponse(response=>response.request().method()==='POST'&&new URL(response.url()).pathname==='/api/companies');await next.click();const created=await(await response).json();expect(created.company.starterDemo).toBe(false);expect(created.company.trial.status).toBe('active');
  if(mode==='skip-import')await page.locator('[data-action=skip-starter-import]').click();else await next.click();await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');expect(await page.evaluate(()=>CWSCompany.get().companyId)).toBe(created.company.id);expect(await page.evaluate(()=>CWS.getStateMetrics().projectCount)).toBe(0);
  const wizard=page.locator('.cws-smart-import');if(mode==='import'){await expect(wizard).toBeVisible();await wizard.locator('[data-si-close]').last().click();}else await expect(wizard).toHaveCount(0);
  await page.reload();await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');await expect(wizard).toHaveCount(0);expect(await page.evaluate(()=>CWS.getStateMetrics().projectCount)).toBe(0);await page.locator('#workspaceImport').click();await expect(wizard).toBeVisible();await wizard.locator('[data-si-close]').last().click();expect(payments).toEqual([]);
  const companies=await page.evaluate(async()=>{const response=await CWSCompany.fetch('/api/companies');return response.json();});expect(companies.companies).toHaveLength(1);
});

for (const [lang, width, label] of cases) {
  test('opt-in trial opens the selected starter company without checkout in ' + lang, async ({page, baseURL}, info) => {
    expect(new URL(baseURL).hostname).toBe('127.0.0.1');
    const suffix = crypto.randomUUID().slice(0,8);
    await page.setExtraHTTPHeaders({'X-CWS-Local-User-Email': 'trial-' + suffix + '@example.test'});
    const payments = [], errors = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('request', r => {
      if (/^\/(betalen\/|api\/billing\/checkout)/.test(new URL(r.url()).pathname)) payments.push(r.method());
    });
    await page.setViewportSize({width, height: 900});
    await page.goto('/beheer/?trial=1&lang=' + lang);
    const next = page.locator('#dialogSubmit');
    await page.locator('#field-name').fill('Trial ' + suffix);
    await page.locator('#field-displayName').fill('Demo owner');
    await next.click();
    const trial = page.locator('#field-startTrial');
    await expect(trial).toHaveValue('1');
    await trial.selectOption('1');
    await expect(trial.locator('option:checked')).toHaveText(label);
    expect(await page.locator('#portalDialog').evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
    await page.screenshot({path: info.outputPath('trial-' + lang + '.png')});
    await next.click();
    await expect(page.locator('#dialogBody')).toContainText(label);
    await page.locator('[data-wizard-back]').click();
    await expect(trial).toHaveValue('1');
    await next.click();
    const request = page.waitForResponse(r => r.request().method()==='POST' && new URL(r.url()).pathname==='/api/companies');
    await next.click();
    const response = await request;
    expect(response.status()).toBe(201);
    const {company} = await response.json();
    expect(company.trial.status).toBe('active');
    expect(Date.parse(company.trial.endsAt) - Date.parse(company.trial.startsAt)).toBe(14 * 86400000);
    await expect(page.locator('[data-trial-ready] time')).toHaveAttribute('datetime',company.trial.endsAt);
    expect(await page.evaluate(() => CWSLocale.missing())).toEqual([]);
    await next.click();
    await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');
    await expect(page.locator('#appFrame')).toHaveAttribute('data-active-app','projecten');
    expect(await page.evaluate(() => CWS.getStateMetrics().projectCount)).toBe(1);
    expect(await page.evaluate(() => CWSCompany.get().companyId)).toBe(company.id);
    await page.goto('/beheer/?trial=1&lang=' + lang);
    await expect(page).toHaveURL(/\/app\//);
    await page.goto('/beheer/?tab=overzicht&lang=' + lang);
    await expect(page.locator('.stats .stat').last().locator('strong')).toHaveText('4');
    expect(payments).toEqual([]);
    expect(errors).toEqual([]);
  });
}
