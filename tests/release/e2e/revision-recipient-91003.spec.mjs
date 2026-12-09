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

test('a shared Gantt places its frozen phases, tasks and milestones on the selected calendar days',async({page},testInfo)=>{
  const rows=[
    {id:'phase',type:'summary',name:'Assembly'},
    {id:'task',parent:'phase',name:'Install beams'},
    {id:'signoff',milestone:true,name:'Handover'},
    {id:'hidden',name:'Unshared task'}
  ];
  await page.route('**/api/revision-deliveries*',route=>route.fulfill({json:{
    delivery:{projectId:'Hall',createdBy:'planning@example.test',acknowledgedAt:'2026-03-30T12:00:00Z'},
    revision:{revNo:'R04',snapshot:{project:{name:'Montage hal Noord'},rows,printRows:[
      {id:'phase',start:'2026-03-27',end:'2026-04-04'},
      {id:'task',start:'2026-03-29',end:'2026-03-30'},
      {id:'signoff',start:'2026-04-02',end:'2026-04-02'}
    ]},presentation:{periodSelected:true,period:{start:'2026-03-28',end:'2026-04-02'}}}
  }}));
  for(const [lang,width,label] of [['nl',1440,'Tijdlijn'],['de',820,'Zeitachse'],['en',320,'Timeline']]){
    await page.setViewportSize({width,height:800});
    await page.goto('/revisie/?id=demo-link&lang='+lang);
    const list=page.getByRole('list',{name:label});
    await expect(list.getByRole('listitem')).toHaveCount(3);
    await expect(list.locator('strong')).toHaveText(['Assembly','Install beams','Handover']);
    await expect(list.locator('.revision-phase')).toBeVisible();
    await expect(list.locator('.revision-milestone')).toBeVisible();
    const [bar,track]=await Promise.all([list.locator('.revision-task').boundingBox(),list.locator('.revision-track').nth(1).boundingBox()]);
    expect(Math.abs((bar.x-track.x)/track.width-1/6)).toBeLessThan(.02);
    expect(Math.abs(bar.width/track.width-2/6)).toBeLessThan(.02);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    await expect(page.getByRole('button')).toHaveCount(0);
    await page.screenshot({path:testInfo.outputPath('recipient-'+lang+'.png'),fullPage:true});
  }
});
