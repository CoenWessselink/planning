import {selectPlanningLens} from '../helpers/planboard-perspective.mjs';
import {enableMobileEditing} from '../helpers/mobile-view.mjs';
import {test, expect} from '@playwright/test';
import {openPracticeBoard} from '../helpers/p32-planboard.mjs';

for (const language of ['nl','en','de']) test('R10 calendar periods, stock, sequence and axes use the same plan '+language,async({page,context,baseURL}, info)=>{
  await page.setViewportSize({width:1412,height:1212});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  const {frame:f,read}=await openPracticeBoard({page,context,baseURL},language);
  const control=selector=>f.locator('.dp-r10 '+selector);
  const before=(await read()).planningAssignments;
  await expect(control('[data-lens]')).toHaveCount(2);
  await expect(control('[data-lens="resources"]')).toHaveCount(0);
  await expect(control('[data-action=more-r05]')).toHaveAttribute('aria-expanded','false');
  await expect(control('[data-action=employee-manager]')).toBeHidden();
  for(const [lens,alt] of [['work','work-stock'],['people','work-sequence'],['resources','work-sequence']]){
    await selectPlanningLens(f,lens);
    for(const period of ['day','week','month']){
      await control('[data-period="'+period+'"]').click();
      await expect(control('[data-period="'+period+'"]')).toHaveAttribute('aria-pressed','true');
      if(period==='day')await expect(f.locator('[data-slot-date="2026-12-07"]').first()).toBeVisible();
      else await expect(f.locator('.dp-axis-cell[data-date]')).toHaveCount(period==='week'?7:31);
      if(period==='week'&&lens==='people') await info.attach('Inzetplanning-'+language,{body:await page.screenshot(),contentType:'image/png'});
      if(period==='month'){
        await control('[data-action=next]').click();
        await expect(f.locator('.dp-axis-cell[data-date]').first()).toHaveAttribute('data-date','2027-01-01');
        await control('[data-action=prev]').click();
        await control('[data-dp=date]').fill('2026-12-07');
      }
      for(const axis of ['left','top']){
        await control('[data-action=swap-axis]').click();
        await expect(f.locator('.dp-timeline')).toHaveAttribute('data-time-axis',axis);
        await expect(control('.dp-axis-direction')).toBeVisible();
      }
    }
    await control('[data-presentation="'+alt+'"]').click();
    await expect(f.locator('.dp-workspace')).toHaveAttribute('data-layout',alt);
    await control('[data-presentation=board]').click();
    await expect(f.locator('.dp-workspace')).toHaveAttribute('data-layout','board');
  }
  for(const [width,height] of [[1366,768],[744,1024],[390,844]]){
    await page.setViewportSize({width,height});
    if(width===744)await enableMobileEditing(page);
    await expect(control('[data-action=more-r05]')).toBeVisible();
    await control('[data-action=more-r05]').click();
    await expect(control('[data-action=manage-views]')).toBeVisible();
    await control('[data-action=more-r05]').press('Escape');
    await expect(control('[data-action=manage-views]')).toBeHidden();
    if(width===1366){
      await info.attach('Compact-'+language,{body:await page.screenshot(),contentType:'image/png'});
      expect(await f.locator('.dp-workspace').evaluate(node=>node.getBoundingClientRect().height)).toBeGreaterThanOrEqual(145);
    }
    expect(await f.locator('body').evaluate(n=>n.ownerDocument.documentElement.scrollWidth-n.clientWidth)).toBeLessThanOrEqual(2);
  }
  expect((await read()).planningAssignments).toEqual(before);
  expect(errors).toEqual([]);
});

for(const language of ['nl','en','de'])test('H04 compact mobile controls keep the first booking accessible '+language,async({page,context,baseURL})=>{
  await page.setViewportSize({width:390,height:844});
  const {frame:f}=await openPracticeBoard({page,context,baseURL},language);
  await expect(f.getByTestId('dayplanning-board')).toHaveAttribute('data-ready','true');
  await enableMobileEditing(page);
  const header=f.locator('.dp-header.dp-r10');
  for(const [width,height] of [[390,844],[320,640],[410,884]]){
    await page.setViewportSize({width,height});
    await expect(header).toBeVisible();
    await expect(header.locator('[data-action=swap-axis]')).toHaveAccessibleName(/.+/);
    const rect=await header.boundingBox();
    expect(rect.height).toBeLessThanOrEqual(260);
    expect(await header.evaluate(n=>n.scrollWidth-n.clientWidth)).toBeLessThanOrEqual(2);
    await expect(f.locator('.dp-mobile-card').first()).toBeInViewport();
  }
});
