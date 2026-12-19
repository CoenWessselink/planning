import {test, expect} from '@playwright/test';
import {startDemoGatewayHarness} from '../helpers/demo-server.mjs';

let harness;
test.beforeAll(async () => { harness = await startDemoGatewayHarness(); });
test.afterAll(async () => { await harness?.stop(); });

async function visitor(browser, viewport) {
  const context = await browser.newContext({viewport});
  const external = [];
  await context.route('**/*', route => {
    const url = new URL(route.request().url());
    if (['http:', 'https:'].includes(url.protocol) && ![harness.publicOrigin, harness.demoOrigin].includes(url.origin)) {
      external.push(url.origin + url.pathname);
      return route.abort('blockedbyclient');
    }
    return route.continue();
  });
  return {context, page: await context.newPage(), external};
}

for (const width of [390, 1440]) test('chosen branch survives the real request and signed handoff at ' + width + 'px', async ({browser}, testInfo) => {
  const {context, page, external} = await visitor(browser, {width, height: 900});
  const errors = []; page.on('pageerror', error => errors.push(String(error)));
  try {
    const requestStart=harness.requests.length;
    await page.goto(harness.publicOrigin + '/voor-wie/installateur/?lang=de');
    const entry = page.locator('main a[href*="/demo/aanvragen/"][href*="sector=installateur"]').first();
    await expect(entry).toHaveAttribute('href', '/de/demo/aanvragen/?sector=installateur');
    await entry.click();
    await expect(page).toHaveURL(harness.publicOrigin + '/de/demo/aanvragen/?sector=installateur');
    await expect(page.locator('html')).toHaveAttribute('lang', 'de');
    await expect(page.locator('[data-demo-selection=installateur]')).toBeVisible();
    expect(await page.evaluate(() => CWSLocale.missing())).toEqual([]);
    await page.getByRole('textbox', {name:'Name *', exact:true}).fill('Branchetest ' + width);
    await page.getByRole('textbox', {name:'Unternehmen *', exact:true}).fill('Fictieve installatiedemo');
    await page.getByRole('textbox', {name:'Geschäftliche E-Mail-Adresse *', exact:true}).fill('branche-' + width + '@example.test');
    await page.locator('[name=acceptPrivacy]').check();
    await page.getByRole('button', {name:'Demo anfordern und öffnen', exact:true}).click();
    await expect(page).toHaveURL(url => url.origin === harness.demoOrigin && url.pathname === '/keuze/');
    expect([...new URL(page.url()).searchParams].sort()).toEqual([['lang','de'],['sector','installateur']]);
    await expect(page.locator('html')).toHaveAttribute('lang', 'de');
    await expect(page.locator('[data-demo-sector]')).toHaveCount(11);
    expect(new URL(page.url()).hash).toBe('');
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
    // The branch hint never creates a selection, session or application access
    // on its own. The visitor still chooses after the real request/exchange.
    // Chromium treats loopback as trustworthy and sends the Secure cookie.
    // The test runner's separate HTTP client does not: check the real browser.
    const before = await page.evaluate(async () => {
      const response = await fetch('/api/demo/session', {credentials:'same-origin', cache:'no-store'});
      return {status:response.status, data:await response.json()};
    });
    expect(before.status).toBe(200);
    expect(before.data.session.selectedSector).toBeNull();
    await harness.settle();
    expect(harness.requests.slice(requestStart).filter(row=>row.activation)).toEqual([
      {surface:'website',method:'POST',path:'/api/demo/request',status:204,activation:true,hasDemoCookie:false}
    ]);
    const receipt=harness.mainDb.sqlite.prepare('SELECT a.* FROM cws_demo_activations a JOIN cws_enquiries e ON e.id=a.enquiry_id WHERE e.email=?')
      .get('branche-'+width+'@example.test');
    const started=harness.demoDb.sqlite.prepare('SELECT created_at,expires_at FROM demo_sessions WHERE enquiry_id=?').get(receipt.enquiry_id);
    expect(receipt).toMatchObject({activated_at:started.created_at,ends_at:started.expires_at,mail_status:'not_configured'});
    expect(receipt.ends_at-receipt.activated_at).toBe(7*24*60*60);
    await page.screenshot({path:testInfo.outputPath('branch-selection-' + width + '.png'), fullPage:true});
    await page.locator('[data-demo-sector=installateur]').click();
    await expect(page.locator('body')).toHaveAttribute('data-cws-ready', 'true');
    expect(new URL(page.url()).searchParams.get('lang')).toBe('de');
    expect(new URL(page.url()).searchParams.get('sector')).toBe('installateur');
    expect(await page.evaluate(() => CWSDemo.getSector())).toBe('installateur');
    expect(await page.evaluate(() => CWS.getStateMetrics().projectCount)).toBe(3);
    await page.reload();
    await expect(page.locator('body')).toHaveAttribute('data-cws-ready', 'true');
    expect(await page.evaluate(() => CWSDemo.getSector())).toBe('installateur');
    expect(harness.snapshotMain()).toBe(harness.mainBefore);
    expect(errors).toEqual([]); expect(external).toEqual([]); expect(harness.failures).toEqual([]);
  } finally { await context.close(); }
});

test('expired demo preserves only a known branch and language, never a return URL or personal query', async ({browser}) => {
  const {context, page, external} = await visitor(browser, {width:390, height:844});
  try {
    await page.goto(harness.demoOrigin + '/keuze/?sector=machinebouwer&lang=en&next=https%3A%2F%2Fexample.invalid%2F&email=private%40example.test');
    await expect(page).toHaveURL(harness.publicOrigin + '/en/demo/aanvragen/?reason=session&sector=machinebouwer');
    await expect(page.locator('[data-demo-selection=machinebouwer]')).toBeVisible();
    for (const sector of ['constructor', '__proto__', 'internal', '../../app', '<script>']) {
      const response = await context.request.get(harness.demoOrigin + '/keuze/?' + new URLSearchParams({sector, lang:'unknown', next:'https://example.invalid/'}), {maxRedirects:0});
      expect(response.status()).toBe(303);
      expect(response.headers().location).toBe(harness.publicOrigin + '/demo/aanvragen/?reason=session');
    }
    const direct = await context.request.post(harness.demoOrigin + '/api/demo/sector', {data:{sector:'machinebouwer'}, headers:{Origin:harness.demoOrigin}});
    expect(direct.status()).toBe(401);
    expect(external).toEqual([]);
  } finally { await context.close(); }
});
