import {test, expect} from '@playwright/test';
import {expectPrintBounds} from '../helpers/gantt-print-bounds.mjs';

test('recipient prints the frozen work without a PDF download and confirms only by explicit action', async ({page})=>{
  const posts=[];
  await page.route('**/api/revision-deliveries*',async route=>{
    if(route.request().method()==='POST'){
      posts.push(route.request().postDataJSON());
      return route.fulfill({json:{ok:true,acknowledgedAt:'2026-12-09T15:00:00Z'}});
    }
    await route.fulfill({json:{ok:true,delivery:{projectId:'Hall',createdBy:'manager@example.test'},revision:{revNo:'R03',hasPdf:true,snapshot:{project:{name:'Hall North'},rows:[{id:'floor',name:'Floor beams'}],sched:{floor:{start:'2026-12-09',end:'2026-12-11'}}}}}});
  });
  await page.goto('/revisie/?id=demo-link&lang=en');
  await expect(page.locator('.revision-info strong').filter({hasText:'Floor beams'})).toBeVisible();
  await expect(page.getByRole('link',{name:'Download original PDF'})).toHaveCount(0);
  await page.getByRole('button',{name:'Print',exact:true}).click();
  await expect(page.locator('#cwsPrintDialog')).toBeVisible();
  await expect(page.locator('#cwsPrintDialog .print-primary')).toBeEnabled();
  expect(await page.evaluate(()=>window.__CWS_BWS_PRINT_LAST_MODEL__.rows.map(r=>r.name))).toEqual(['Floor beams']);
  await page.keyboard.press('Escape');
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
    await expect(list.locator('strong')).toContainText(['Assembly','Install beams','Handover']);
    await expect(page.locator('[data-phase-bar="phase"]')).toHaveCount(1);
    await expect(page.locator('[data-milestone]')).toBeVisible();
    const [bar,track]=await Promise.all([page.locator('[data-task-bar]').boundingBox(),page.locator('.reader-bars').boundingBox()]);
    expect(Math.abs((bar.x-track.x)/track.width-1/6)).toBeLessThan(.02);
    expect(Math.abs(bar.width/track.width-2/6)).toBeLessThan(.02);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    await expect(page.locator('.reader-print')).toBeEnabled();
    await expect(page.locator('#actions button, [contenteditable=true], [draggable=true]')).toHaveCount(0);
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
    const chart=page.locator('.revision-scroll'),bar=chart.locator('[data-task-bar]');
    await expect(page.locator('.revision-period')).toHaveText('14 dec 2026 – 12 feb 2027');
    await expect(chart.locator('li')).toHaveCount(3);
    await expect(chart).not.toContainText('Privé');
    await expect(bar).toHaveAttribute('fill','#f59e0b');
    await expect(bar).toHaveAttribute('data-bar-shape','capsule');
    await expect(chart.locator('[data-label-inside]')).toHaveText('5 d');
    const fitWidth=(await bar.boundingBox()).width;
    await page.getByRole('button',{name:'Volledig',exact:true}).click();
    await expect(page.locator('.revision-period')).toHaveText('16 nov 2026 – 15 nov 2027');
    expect((await bar.boundingBox()).width).toBeLessThan(fitWidth);
    const task=chart.locator('.revision-info strong').nth(1),x=(await task.boundingBox()).x;
    await page.getByRole('button',{name:'Weken',exact:true}).click();
    await expect(chart.locator('.revision-axis').first()).toContainText('53');
    await page.getByRole('button',{name:'Dagen',exact:true}).click();
    await expect(chart.locator('.revision-axis').first()).toContainText('W53');
    await expect(chart.locator('.revision-axis').first().locator('[data-print-calendar=day]')).toHaveCount(365);
    await chart.evaluate(el=>el.scrollLeft=el.scrollWidth);
    expect((await task.boundingBox()).x).toBeCloseTo(x,0);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    await page.emulateMedia({media:'print'});
    await expect(chart).toHaveCSS('max-height','none');
    await expect(page.locator('.reader-tools')).toBeHidden();
    expect(await chart.evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true);
    await page.emulateMedia({media:'screen'});
    await page.getByRole('button',{name:'Passend',exact:true}).click();
    expect((await bar.boundingBox()).width).toBeCloseTo(fitWidth,0);
  }
  expect(posts).toEqual([]);
});

test('read-only PDF sheet filters and prints from the published selection only',async({page})=>{
  const rows=[
    {id:'ph',name:'Montage',type:'summary',no:'2'},
    {id:'a',name:'Controle',department:'Engineering',resource:'Tekenbureau',workdays:5,start:'2026-11-30',end:'2026-12-04',parent:'ph',no:'2.1',color:'#f59e0b'},
    {id:'b',name:'Gevelplaten',department:'Afwerking',resource:'Ploeg A',workdays:5,start:'2026-12-07',end:'2026-12-11',parent:'ph',no:'2.2',color:'#2277bb'},
    {id:'private',name:'Niet gedeeld',department:'Privé'}
  ];
  const requests=[];
  await page.route('**/api/**',route=>{
    requests.push(route.request().method()+' '+new URL(route.request().url()).pathname);
    return route.fulfill({json:{delivery:{createdBy:'afdeling@example.test',acknowledgedAt:'2026-12-01T10:00:00Z'},
      revision:{revNo:'R09',hasPdf:true,snapshot:{project:{name:'Woongebouw',client:'Voorbeeld Bouw'},companyName:'Voorbeeld Staal',rows,
        printRows:rows.slice(0,3).map(({id,start,end})=>({id,start,end})),dependencies:[{from:'a',to:'b',type:'FS',lag:0}],nonWorkingDates:['2026-12-05']}}}});
  });
  await page.goto('/revisie/?id=reader&lang=nl');
  const sheet=page.locator('#schedule');
  await expect(sheet.locator('.reader-heading')).toContainText('Voorbeeld Bouw');
  await expect(sheet.locator('.reader-brand')).toHaveText('Voorbeeld Staal');
  await expect(sheet.locator('.revision-activities .reader-col-no')).toHaveText(['2','2.1','2.2']);
  await expect(sheet.locator('[data-nonworking=true]')).toHaveCount(1);
  await expect(sheet.locator('.reader-legend span')).toHaveText(['Engineering','Afwerking']);
  await expect(sheet.locator('.reader-bars [data-label-before]')).toHaveText(['Tekenbureau','Ploeg A']);
  await expect(sheet.locator('.reader-bars [data-task-bar]')).toHaveCount(2);
  await sheet.locator('.reader-fold').click();
  await expect(sheet.locator('.reader-bars [data-task-bar]')).toHaveCount(0);
  await sheet.locator('.reader-fold').click();
  await sheet.locator('summary').click();
  await sheet.getByLabel('Afhankelijkheden').check();
  await expect(sheet.locator('path[data-dependency]')).toHaveCount(1);
  await sheet.getByLabel('Na de balk').uncheck();
  await expect(sheet.locator('[data-label-after]')).toHaveCount(0);
  await sheet.getByLabel('Start',{exact:true}).check();
  await expect(sheet.locator('li .reader-col-start').last()).toHaveText('07-12-2026');
  await sheet.getByLabel('Weergave',{exact:true}).selectOption('table');
  await expect(sheet.locator('.reader-bars')).toBeHidden();
  await sheet.getByLabel('Weergave',{exact:true}).selectOption('diagram');
  await expect(sheet.locator('.revision-activities')).toBeHidden();
  await sheet.getByLabel('Weergave',{exact:true}).selectOption('both');
  await sheet.locator('summary').click();
  await sheet.getByLabel('Resource',{exact:true}).filter({visible:true}).selectOption('Ploeg A');
  await expect(sheet.locator('li strong')).toContainText(['Montage','Gevelplaten']);
  await page.keyboard.press('Control+p');
  const preview=page.locator('#cwsPrintDialog');
  await expect(preview).toBeVisible();
  await expect(preview.locator('.print-primary')).toBeEnabled();
  await expect(preview.locator('#cwsPrint-paper option')).toHaveText(['A4','A3','A2','A1','A0']);
  await expect(preview.locator('#cwsPrint-scale option')).toHaveText(['Dag','Week','Maand']);
  const read=()=>page.evaluate(()=>({ids:window.__CWS_BWS_PRINT_LAST_MODEL__.rows.map(row=>row.id),html:window.__CWS_BWS_PRINT_LAST_HTML__}));
  const current=await read();
  expect(current.ids).toEqual(['ph','b']);
  expect(current.html).toContain('data-cws-print-kind="gantt"');
  const output=page.frameLocator('#cwsPrintPreview');
  await expectPrintBounds(output,'2026-12-07','2026-12-11');
  expect(current.html).toContain('Revisie R09');
  expect(current.html).toContain('Voorbeeld Staal');
  expect(current.html).toContain('Voorbeeld Bouw');
  await preview.locator('#cwsPrint-scope').selectOption('all');
  await expect.poll(async()=>(await read()).ids).toEqual(['ph','a','b']);
  await expectPrintBounds(output,'2026-11-30','2026-12-11');
  expect((await read()).html).not.toContain('Niet gedeeld');
  await preview.locator('#cwsPrint-department').selectOption('Engineering');
  await expect.poll(async()=>(await read()).ids).toEqual(['ph','a']);
  await expectPrintBounds(output,'2026-11-30','2026-12-04');
  expect(requests).toEqual(['GET /api/revision-deliveries']);
});
