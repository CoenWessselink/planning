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
