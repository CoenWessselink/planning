import {test, expect} from '@playwright/test';

const languages = [
  {prefix:'', home:'/website/', start:'Maandag · 4 uur te veel', full:'Dinsdag · Precies vol', free:'Woensdag · 4 uur vrij', preview:'Planbord en dagplanning'},
  {prefix:'/en', home:'/en/', start:'Monday · 4 hours over capacity', full:'Tuesday · Fully booked', free:'Wednesday · 4 hours available', preview:'Planning board and daily schedule'},
  {prefix:'/de', home:'/de/', start:'Montag · 4 Stunden zu viel', full:'Dienstag · Voll ausgelastet', free:'Mittwoch · 4 Stunden frei', preview:'Plantafel und Tagesplanung'}
];

for (const {prefix,home,start,full,free,preview} of languages) {
  test('Workweek is local and keeps the last revision stable on '+home, async ({page,baseURL}) => {
    test.setTimeout(120000);
    const origin = new URL(baseURL).origin;
    expect(['localhost','127.0.0.1','[::1]']).toContain(new URL(baseURL).hostname);
    const unexpected = [], errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.route('**/*', route => {
      const request = route.request(), url = new URL(request.url());
      if (url.origin !== origin || request.method() !== 'GET' || url.pathname.startsWith('/api/')) {
        unexpected.push(request.method() + ' ' + url.pathname);
        return route.abort();
      }
      return route.continue();
    });
    await page.emulateMedia({reducedMotion:'reduce'});
    await page.setViewportSize({width:1440,height:960});
    await page.goto(home);
    await page.locator('.ww-jump').click();
    await expect(page).toHaveURL(/#werkweek$/);
    const week = page.locator('#werkweek'), output = week.locator('output');
    const days = week.locator('.ww-day'), saved = week.locator('.ww-receipt strong');
    await expect(week.getByText(preview,{exact:true})).toBeVisible();
    await expect(output).toHaveText(start);
    await expect(days).toHaveCount(5);
    await expect(week.locator('.ww-save')).toBeDisabled();
    const total = () => days.locator('strong').evaluateAll(labels => labels.reduce((sum,node)=>sum+parseInt(node.textContent,10),0));
    const original = await total();
    const originalVersion = await saved.textContent();
    await days.nth(1).press('Space');
    await expect(output).toHaveText(full);
    await expect(days.nth(1)).toHaveAttribute('aria-pressed','true');
    await expect(saved).toHaveText(originalVersion);
    await week.locator('.ww-save').click();
    await expect(saved).toContainText('R02');
    const revision = await saved.textContent();
    await days.nth(2).click();
    await expect(output).toHaveText(free);
    await expect(saved).toHaveText(revision);
    expect(await total()).toBe(original);
    await week.locator('.ww-reset').click();
    await expect(saved).toHaveText(originalVersion);
    await expect(output).toHaveText(start);
    for (const [width,route] of [[320,'/functies/'],[390,'/demo/']]) {
      await page.setViewportSize({width,height:844});
      if (route === '/demo/') {
        await page.goto(prefix+'/voor-wie/infra/');
        await page.locator('.branch-hero a[href$="sector=infra#werkweek"]').click();
        await expect(page).toHaveURL(/\/demo\/\?sector=infra#werkweek$/);
      } else {
        await page.goto(prefix+route+'?sector=infra');
      }
      await expect(week.locator('select')).toHaveValue('infra');
      const sectors = await week.locator('option').evaluateAll(options=>options.map(o=>o.value));
      expect(sectors).toHaveLength(11);
      for (const sector of sectors) {
        await week.locator('select').selectOption(sector);
        await expect(saved).toContainText('R01');
        const href = new URL(await week.locator('.ww-more a').getAttribute('href'),baseURL);
        expect(href.origin).toBe(origin);
        expect(href.pathname).toBe(prefix+'/demo/aanvragen/');
        expect(href.searchParams.get('sector')).toBe(sector);
        expect(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth+1)).toBe(true);
        await days.nth(3).click();
        await week.locator('.ww-save').click();
        await expect(saved).toContainText('R02');
      }
      expect(await page.evaluate(()=>CWSLocale.missing())).toEqual([]);
    }
    expect(unexpected).toEqual([]);
    expect(errors).toEqual([]);
  });
}

test('Website falls back to the full request link without scripts',async({browser,baseURL})=>{
  const context = await browser.newContext({javaScriptEnabled:false,baseURL});
  try {
    const page = await context.newPage();
    await page.goto('/demo/');
    await expect(page.locator('.ww-board')).toBeHidden();
    await expect(page.locator('.ww-more a')).toBeVisible();
    await page.locator('.ww-more a').click();
    await expect(page.locator('#demo-request-form')).toBeVisible();
  } finally {await context.close();}
});
