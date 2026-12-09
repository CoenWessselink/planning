import {test, expect} from '@playwright/test';

test('recipient sees the frozen work and original PDF and confirms only by explicit action', async ({page})=>{
  const posts=[];
  await page.route('**/api/revision-deliveries*',async route=>{
    if(route.request().method()==='POST'){
      posts.push(route.request().postDataJSON());
      return route.fulfill({json:{ok:true,acknowledgedAt:'2026-12-09T15:00:00Z'}});
    }
    await route.fulfill({json:{ok:true,delivery:{projectId:'Hall',createdBy:'manager@example.test'},revision:{revNo:'R03',hasPdf:true,snapshot:{project:{name:'Hall North'},rows:[{id:'floor',name:'Floor beams'}],sched:{floor:{start:'2026-12-09',end:'2026-12-11'}}}}}});
  });
  await page.goto('/revisie/?id=demo-link&lang=en');
  await expect(page.getByText('Floor beams')).toBeVisible();
  await expect(page.getByRole('link',{name:'Download original PDF'})).toHaveAttribute('href',/id=demo-link&format=pdf/);
  expect(posts).toEqual([]);
  await page.getByRole('button',{name:'Acknowledge receipt'}).click();
  await expect(page.getByRole('status')).toHaveText('Receipt acknowledged');
  expect(posts).toEqual([{action:'acknowledge',id:'demo-link'}]);
});

test('access failure keeps the protected revision and its actions off screen',async({page})=>{
  await page.route('**/api/revision-deliveries*',r=>r.fulfill({status:404,json:{ok:false}}));
  await page.goto('/revisie/?id=unavailable&lang=de');
  await expect(page.getByRole('status')).toHaveText('Diese Revision ist für dieses Konto nicht verfügbar.');
  await expect(page.getByRole('button')).toHaveCount(0);
  await expect(page.getByRole('link')).toHaveCount(0);
});
