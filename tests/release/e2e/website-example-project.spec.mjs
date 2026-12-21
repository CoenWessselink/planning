import {test,expect} from '@playwright/test';
import {exampleProject,EXAMPLE_ASSET_VERSION} from '../../../website/example-project.mjs';

for(const [language,route,width] of [['nl','/',1440],['en','/en/',390],['de','/de/',768]])test('four product steps keep the same fictional case and keyboard navigation · '+language,async({page})=>{
 const errors=[];page.on('pageerror',error=>errors.push(error.message));
 await page.route('**/*',request=>new URL(request.request().url()).origin===new URL(test.info().project.use.baseURL).origin?request.continue():request.abort());
 await page.setViewportSize({width,height:900});await page.goto(route);
 const example=exampleProject(language),gallery=page.locator('[data-hx-gallery]');
 await expect(gallery).toHaveAttribute('data-example-case',example.id);
 await expect(gallery.locator('.hx-case-title')).toContainText(example.name);
 await expect(gallery.locator('.hx-case-title')).toContainText(example.dateLabel);
 const tabs=gallery.getByRole('tab');await expect(tabs).toHaveCount(4);
 const ids=['projects','gantt','capacity','board'];
 for(const [index,id] of ids.entries()){
  const tab=gallery.locator('[data-hx-tab="'+id+'"]');await tab.click();
  await expect(tab).toHaveAttribute('aria-selected','true');
  await expect(gallery.locator('[data-hx-panel="'+id+'"]')).toBeVisible();
  if(id==='capacity'){
   await expect(gallery.locator('.hx-metrics dd')).toHaveText(['32 h','16 h','13 h']);
   await expect(gallery.locator('meter')).toHaveAttribute('max','32');
   await expect(gallery.locator('meter')).toHaveAttribute('value','16');
  }else{
   const link=gallery.locator('[data-hx-panel="'+id+'"] [data-product-view="'+id+'"]');
   const asset={projects:'projecten',gantt:'gantt',board:'planbord'}[id],src='/assets/website/planning-'+asset+'-'+language+'.png'+EXAMPLE_ASSET_VERSION;
   await expect(link).toHaveAttribute('href',src);
   const image=link.locator('img');await expect.poll(()=>image.evaluate(i=>i.complete&&i.naturalWidth>0)).toBe(true);
  }
  await tab.focus();await page.keyboard.press('ArrowRight');
  await expect(tabs.nth((index+1)%4)).toBeFocused();
 }
 await tabs.first().focus();await page.keyboard.press('End');await expect(tabs.last()).toBeFocused();
 await page.keyboard.press('Home');await expect(tabs.first()).toBeFocused();
 const mobile=gallery.locator('.hx-mobile-example');await mobile.locator('summary').click();
 await expect(mobile.locator('[data-product-view="mobile"]')).toBeVisible();
 await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
 for(const path of ['functies/modules/projecten/','functies/projectplanning/','functies/modules/gantt/','functies/capaciteitsplanning/','functies/modules/capaciteit/','functies/modules/planbord/']){
  await page.goto(route+path);
  await expect(page.locator('main')).toContainText(example.name);
  await expect(page.locator('main')).not.toContainText('344');
  await expect(page.locator('[data-gantt-preview],[data-capacity-matrix]')).toHaveCount(0);
  const schedule=page.locator('[data-example-schedule]').first();
  if(await schedule.count()){
   await schedule.locator('.case-zoom').click();await expect(schedule.locator('dialog')).toBeVisible();
   await expect(schedule.locator('.case-scroll')).toContainText(example.name.split(' ')[0]);
   await page.keyboard.press('Escape');await expect(schedule.locator('dialog')).not.toBeVisible();
  }
  await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
 }
 expect(errors).toEqual([]);
});

for (const [locale,route,width] of [['nl','/',1380],['nl','/',390],['de','/de/',360],['en','/en/',768]]) {
 test('R16 homepage shows the day list and week from a single mobile project · '+locale+' '+width, async({page,baseURL})=>{
  const errors=[];page.on('pageerror',error=>errors.push(error.message));
  await page.route('**/*',r=>new URL(r.request().url()).origin===new URL(baseURL).origin?r.continue():r.abort());
  await page.setViewportSize({width,height:844});await page.goto(route);
  expect(await page.locator('.site-header .nav-links > a:not(.trial-menu)').count()).toBe(5);
  await expect(page.locator('.site-footer .cws-seo-nav')).toHaveCount(2);
  await expect(page.locator('.hx-project-overview .case-plan > .case-actions')).toBeHidden();
  await page.locator('.hx-project-overview .case-zoom').click();
  await expect(page.locator('.case-plan dialog .case-actions a')).toHaveCount(2);
  await page.keyboard.press('Escape');
  for(const kind of ['agenda','wide']){
   if(width<=640 && kind==='wide'){
    await page.locator('label[for="hx-week"]').click();
    await expect(page.locator('.hx-phone-agenda')).toBeHidden();
   }
   const link=page.locator('.hx-phone-'+kind);
   const asset='/assets/website/mobile-r15-'+kind+'-'+locale+'.png';
   await link.scrollIntoViewIfNeeded();
   await expect(link).toBeVisible();
   await expect(link).toHaveAttribute('href',asset);
   await expect.poll(()=>link.locator('img').evaluate(i=>i.naturalWidth)).toBe(kind==='agenda'?780:1748);
   await link.click();
   await expect(page.locator('.screen-dialog')).toBeVisible();
   await expect(page.locator('.screen-dialog img')).toHaveAttribute('src',asset);
   await page.keyboard.press('Escape');
   await expect(link).toBeFocused();
  }
  await page.locator('.hx-steps summary').click();
  await expect(page.locator('.hx-steps .cws-wf-step a:visible')).toHaveCount(4);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
  expect(errors).toEqual([]);
 });
}
