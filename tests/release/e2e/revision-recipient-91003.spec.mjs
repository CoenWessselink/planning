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

test('a long shared revision fits the active work and keeps the full period and pinned names available',async({page})=>{
  const posts=[];
  const rows=[
    {id:'phase',type:'summary',name:'Montage'},
    {id:'work',parent:'phase',name:'Werkplaatstekeningen',color:'#f59e0b',barShape:'capsule',workdays:5},
    {id:'end',name:'Oplevering',milestone:true},
    {id:'other',name:'Privé'}
  ];
  const printRows=[
    {id:'phase',start:'2026-12-28',end:'2027-01-29'},
    {id:'work',start:'2026-12-28',end:'2027-01-01'},
    {id:'end',start:'2027-01-29',end:'2027-01-29'}
  ];
  await page.route('**/api/revision-deliveries*',route=>{
    if(route.request().method()==='POST')posts.push(route.request().postDataJSON());
    return route.fulfill({json:{
      delivery:{projectId:'P1',createdBy:'planning@example.test',acknowledgedAt:'2026-12-01T10:00:00Z'},
      revision:{revNo:'R02',hasPdf:true,snapshot:{project:{name:'Woongebouw'},rows,printRows},
        presentation:{periodSelected:true,period:{start:'2026-11-16',end:'2027-11-15'}}}
    }});
  });
  for(const width of [1250,320]){
    await page.setViewportSize({width,height:800});
    await page.goto('/revisie/?id=frozen&lang=nl');
    const chart=page.locator('.revision-scroll'),bar=chart.locator('.revision-task');
    await expect(page.locator('.revision-period')).toHaveText('21 dec 2026 – 5 feb 2027');
    await expect(chart.locator('li')).toHaveCount(3);
    await expect(chart).not.toContainText('Privé');
    await expect(bar).toHaveCSS('background-color','rgb(245, 158, 11)');
    await expect(bar).toHaveAttribute('data-shape','capsule');
    await expect(bar.locator('b')).toHaveText('5 d');
    const fitWidth=(await bar.boundingBox()).width;
    await page.getByText('Volledig',{exact:true}).click();
    await expect(page.locator('.revision-period')).toHaveText('16 nov 2026 – 15 nov 2027');
    expect((await bar.boundingBox()).width).toBeLessThan(fitWidth);
    const task=chart.locator('strong').nth(1),x=(await task.boundingBox()).x;
    await page.getByText('Weken',{exact:true}).click();
    await expect(chart.locator('.revision-minor')).toContainText('53');
    await page.getByText('Dagen',{exact:true}).click();
    await expect(chart.locator('.revision-major')).toContainText('Week 53');
    await expect(chart.locator('.revision-minor span')).toHaveCount(365);
    await chart.evaluate(el=>el.scrollLeft=el.scrollWidth);
    expect((await task.boundingBox()).x).toBeCloseTo(x,0);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    await page.emulateMedia({media:'print'});
    await expect(chart).toHaveCSS('max-height','none');
    await expect(page.locator('.revision-scales')).toBeHidden();
    expect(await chart.evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true);
    await page.emulateMedia({media:'screen'});
    await page.getByText('Passend',{exact:true}).click();
    expect((await bar.boundingBox()).width).toBeCloseTo(fitWidth,0);
  }
  expect(posts).toEqual([]);
});
