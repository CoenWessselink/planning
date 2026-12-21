import {test, expect} from '@playwright/test';
import {customerReview} from '../../../website/customer-review.mjs';
import {practicePath, specialSlugs} from '../../../scripts/growth/practice.mjs';

for (const [language, width] of [['nl',1440], ['de',390], ['en',390]]) {
  test('opening customer proof and selected industry continue to the trial account step · ' + language, async ({page, baseURL}) => {
    const errors = []; page.on('pageerror', e => errors.push(e.message));
    await page.route('**/*', route => new URL(route.request().url()).origin === baseURL ? route.continue() : route.abort());
    const prefix = language === 'nl' ? '/' : '/' + language + '/';
    await page.setViewportSize({width, height:900}); await page.goto(prefix);
    const proof = page.locator('[data-customer-proof="tasche-staalbouw"]');
    await expect(proof.locator('blockquote p')).toHaveText(customerReview[language].short);
    if (language !== 'nl') await expect(proof).toContainText(customerReview[language].note);
    expect(await proof.evaluate(el => Boolean(el.compareDocumentPosition(document.querySelector('[data-home-actions]')) & Node.DOCUMENT_POSITION_FOLLOWING))).toBe(true);
    const customerLink = new URL(await proof.locator('a').getAttribute('href'),baseURL);
    expect(customerLink.pathname).toBe(practicePath(language,specialSlugs[language][0]));
    if(customerLink.searchParams.has('lang')) expect(customerLink.searchParams.get('lang')).toBe(language);
    await proof.locator('a').click();
    await expect(page.locator('[data-customer-statement] blockquote p')).toHaveText(customerReview[language].quote);
    await expect(page.locator('main h1')).toContainText('Tasche Staalbouw');
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
    await page.goto(prefix);
    const chooser = page.locator('[data-hx-chooser]');
    await chooser.locator('select[name="branch"]').selectOption('afbouw');
    await chooser.locator('button[type="submit"]').click();
    for(const field of ['example','demo','feature']) {
      const href = await page.locator('[data-hx-'+field+']').getAttribute('href');
      expect(new URL(href,baseURL).searchParams.get('sector')).toBe('afbouw');
    }
    await page.reload();
    await expect(chooser.locator('select[name="branch"]')).toHaveValue('afbouw');
    const action = page.locator('[data-home-actions] [data-trial-link]');
    const link = new URL(await action.getAttribute('href'),baseURL);
    const next = new URL(link.searchParams.get('next'),baseURL);
    expect(next.pathname).toBe('/beheer/');
    expect(Object.fromEntries(next.searchParams)).toMatchObject({trial:'1',guided:'1',lang:language,sector:'afbouw'});
    await action.click();
    await expect(page.locator('[data-guided-trial="account"] [aria-current="step"]')).toBeVisible();
    await expect(page.locator('[data-guided-trial="account"] .trial-sector')).toContainText({nl:'Afbouw',de:'Ausbau',en:'Fit-out'}[language]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
    expect(errors).toEqual([]);
  });
}

for (const [language, width] of [['nl',1440], ['de',390], ['en',390]]) {
  test('Demo choices preserve all 24 trial industries from the homepage to access — ' + language, async ({page, baseURL}) => {
    test.setTimeout(180_000);
    page.setDefaultTimeout(10_000);
    const prefix = language === 'nl' ? '/' : '/' + language + '/';
    const grant = 'test-only-fake-grant-for-the-local-request';
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.setViewportSize({width, height:900});
    await page.emulateMedia({reducedMotion:'reduce'});
    await page.route('**/*', async route => {
      const url = new URL(route.request().url());
      if (url.origin !== baseURL) return route.abort();
      if (url.pathname === '/start/') return route.fulfill({contentType:'text/html',body:'<p>Local demo</p>'});
      if (url.pathname === '/api/demo/request') {
        return route.fulfill({status:201, json:{ok:true,id:'request-local',handoffUrl:baseURL+'/start/#'+grant}});
      }
      if (url.pathname === prefix+'demo/aanvragen/') {
        const response = await route.fetch();
        const body = (await response.text()).replace(/(<script type="application\/json" id="cws-public-config">)([^<]+)/,
          (_,open,json) => open+JSON.stringify({...JSON.parse(json), demoOrigin:baseURL}));
        return route.fulfill({response,body});
      }
      return route.continue();
    });

    const chooser = page.locator('[data-hx-chooser]');
    const industry = chooser.locator('select[name="branch"]');
    const exercise = page.locator('#werkweek select');
    const request = page.locator('#werkweek .ww-more a');
    const address = async locator => new URL(await locator.getAttribute('href'),baseURL);
    const verifyTrial = async id => {
      const account = await address(page.locator('[data-trial-link]').first());
      const company = new URL(account.searchParams.get('next'),baseURL);
      expect(company.searchParams.get('sector')).toBe(id);
    };
    const submit = async (example, original) => {
      const form = page.locator('#demo-request-form');
      await form.locator('[name=name]').fill('Demo bezoeker');
      await form.locator('[name=company]').fill('Fictieve Werkplaats');
      await form.locator('[name=email]').fill('visitor@example.test');
      await form.locator('[name=acceptPrivacy]').check();
      await form.locator('[type=submit]').click();
      await page.waitForURL(url => url.pathname === '/start/');
      const access = new URL(page.url());
      expect(access.hash).toBe('#'+grant);
      expect(access.searchParams.get('sector')).toBe(example);
      expect(access.searchParams.get('trialSector')).toBe(original);
      expect(access.searchParams.get('lang') || 'nl').toBe(language);
    };

    await page.goto(prefix);
    const industries = await industry.locator('option').evaluateAll(options => options.map(o => o.value).filter(Boolean));
    const examples = await exercise.locator('option').evaluateAll(options => options.map(o => o.value));
    expect(new Set(industries).size).toBe(24);
    expect(industries.filter(id => examples.includes(id))).toHaveLength(11);
    for (const id of industries) {
      await test.step(id, async () => {
        await page.goto(prefix);
        const specific = examples.includes(id);
        await industry.selectOption(id);
        await chooser.locator('button[type="submit"]').click();
        await expect(exercise).toHaveValue(specific ? id : '');
        const demo = page.locator('[data-hx-demo]');
        const destination = await address(demo);
        expect(destination.searchParams.get('sector')).toBe(id);
        expect(destination.hash).toBe('#werkweek');
        await demo.click();
        await expect(page).toHaveURL(url => url.pathname === prefix+'demo/' && url.searchParams.get('sector') === id);
        await expect(exercise).toHaveValue(specific ? id : '');
        await expect(exercise.locator('option:enabled')).toHaveCount(11);
        expect((await address(request)).searchParams.get('sector')).toBe(id);
        await verifyTrial(id);
        if (!specific) {
          await expect(page.locator('#ww-demo-prompt')).toBeVisible();
          expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth+1)).toBe(true);
          await expect(page.locator('#werkweek .ww-task')).toBeHidden();
          const card = await address(page.locator('.branch-demo-link').first());
          expect(card.searchParams.get('trialSector')).toBe(id);
          expect(card.searchParams.get('sector')).toBe(examples[0]);
          await exercise.selectOption('aannemer');
          await expect(page.locator('#ww-demo-prompt')).toBeHidden();
          await verifyTrial(id);
        }
        await expect(page.locator('#werkweek .ww-task')).toBeVisible();
        const selected = specific ? id : 'aannemer';
        await request.click();
        await expect(page).toHaveURL(url => url.pathname === prefix+'demo/aanvragen/' && url.searchParams.get('sector') === selected);
        await expect(page.locator('[data-demo-selection]')).toHaveAttribute('data-demo-selection',selected);
        expect(await page.evaluate(() => JSON.parse(sessionStorage.getItem('cws.trial-sector.v1')).sector)).toBe(id);
        await submit(selected,specific ? null : id);
      });
    }
    // A visitor can also pick a card explicitly or skip the exercise.
    await page.goto(prefix+'demo/?sector=afbouw');
    await page.locator('details.branch-disclosure > summary').click();
    await page.locator('.branch-demo-link').first().click();
    await expect(page.locator('[data-demo-selection]')).toHaveAttribute('data-demo-selection',examples[0]);
    await submit(examples[0],'afbouw');
    await page.goto(prefix+'demo/aanvragen/?sector=afbouw');
    await expect(page.locator('[data-trial-industry="afbouw"]')).toBeVisible();
    await expect(page.locator('[data-demo-selection]')).toHaveCount(0);
    await submit(null,'afbouw');
    await page.goto(prefix+'demo/aanvragen/?sector=aannemer&trialSector=invalid');
    await submit('aannemer',null);
    expect(errors).toEqual([]);
  });
}
