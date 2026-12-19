import {test, expect} from '@playwright/test';

for (const width of [390,1440]) test(`Branch discovery remains usable at ${width}px and opens the matching demo request`, async ({page, baseURL}, info) => {
  expect(['localhost','127.0.0.1','[::1]']).toContain(new URL(baseURL).hostname);
  await page.setViewportSize({width,height:1000});
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.goto('/voor-wie/');
  const cards=page.locator('[data-sector-card]');
  const visible=page.locator('[data-sector-card]:visible');
  const search=page.getByRole('searchbox',{name:'Zoek uw branche'});
  await expect(cards).toHaveCount(11);await expect(visible).toHaveCount(11);
  await expect(page.locator('[data-sector-count]')).toHaveText('11 van 11 branches');
  await page.locator('[data-sector-group="techniek"]').click();
  await expect(visible).toHaveCount(2);
  await expect(page.locator('[data-sector-group="techniek"]')).toHaveAttribute('aria-pressed','true');
  await search.fill('installatie');
  await expect(visible).toHaveCount(1);
  await expect(visible).toHaveAttribute('data-sector-card','installateur');
  await search.fill('bestaat nergens');
  await expect(visible).toHaveCount(0);await expect(page.locator('[data-sector-empty]')).toBeVisible();
  await page.getByRole('button',{name:'Toon alle branches',exact:true}).click();
  await expect(visible).toHaveCount(11);await expect(search).toBeFocused();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth+1)).toBe(true);
  await page.screenshot({path:info.outputPath(`branches-${width}.png`),fullPage:true});
  await search.fill('interieur');
  await page.locator('[data-sector-card="interieurbouwer"] h3 a').click();
  await expect(page).toHaveURL(/\/voor-wie\/interieurbouwer\/$/);
  const photo=page.locator('.branch-hero-image img');
  await expect.poll(()=>photo.evaluate(image=>image.complete&&image.naturalWidth>0)).toBe(true);
  await expect(photo).toHaveAttribute('alt',/Interieurbouwer/);
  await expect(page.locator('.branch-project')).toHaveCount(3);
  await expect(page.locator('.branch-workflow-step')).toHaveCount(4);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth+1)).toBe(true);
  await page.screenshot({path:info.outputPath(`interieurbouw-${width}.png`),fullPage:true});
  await page.locator('.branch-hero a.button').filter({hasText:'Probeer deze demo'}).click();
  await expect(page).toHaveURL(/\/demo\/aanvragen\/\?sector=interieurbouwer/);
  await expect(page.locator('[data-demo-selection="interieurbouwer"]')).toBeVisible();
});

test('Branch links and examples remain available without JavaScript', async ({browser,baseURL}) => {
  const context=await browser.newContext({javaScriptEnabled:false,baseURL});
  try {
    const page=await context.newPage();await page.goto('/voor-wie/');
    await expect(page.locator('[data-sector-card]:visible')).toHaveCount(11);
    await expect(page.locator('[data-branch-tools]')).toBeHidden();
    await page.locator('[data-sector-card="infra"] h3 a').click();
    await expect(page).toHaveURL(/\/voor-wie\/infra\/$/);
    await expect(page.locator('h1')).toHaveText('Infra- en GWW-planning met overzicht over ploegen');
    await expect(page.locator('.branch-project')).toHaveCount(3);
    await expect(page.locator('.branch-hero a[href="/demo/aanvragen/?sector=infra"]')).toBeVisible();
  } finally {await context.close();}
});
