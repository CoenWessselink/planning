import {test, expect} from '@playwright/test';
import {dayPlanningB0, DAYPLANNING_DATE} from '../helpers/dayplanning-fixture.mjs';

test.use({viewport:{width:1680,height:1200}});
const admin = 'local-admin@cws.test';
const tomorrow = '2026-12-08';

async function open({page,context,baseURL,request}, layout, seed = dayPlanningB0()) {
  const headers = {Origin:new URL(baseURL).origin,'X-CWS-Local-User-Email':admin};
  const created = await request.post('/api/platform', {headers,data:{name:'Planbord ' + crypto.randomUUID(),ownerEmail:admin,status:'active'}});
  expect(created.status(),await created.text()).toBe(201);
  const companyId = (await created.json()).company.id;
  const scoped = {...headers,'X-CWS-Company':companyId,Cookie:'cws_company=' + companyId};
  async function current() {
    const response = await request.get('/api/state?payload=raw-state',{headers:scoped});
    expect(response.ok(),await response.text()).toBe(true);
    return response;
  }
  const baseVersion = Number((await current()).headers()['x-cws-version']);
  const seeded = await request.put('/api/state',{headers:scoped,data:{baseVersion,state:seed}});
  expect(seeded.ok(),await seeded.text()).toBe(true);
  const selected = await context.request.post('/api/companies',{headers,data:{action:'select',companyId}});
  expect(selected.ok(),await selected.text()).toBe(true);
  await page.goto('/index.html?app=capaciteit-dagplanning');
  const f = page.frameLocator('#appFrame');
  await expect(f.getByTestId('dayplanning-board')).toHaveAttribute('data-ready','true');
  await f.locator('[data-dp=layout]').selectOption(layout);
  const state = async () => (await current()).json();
  const booking = async id => (await state()).planningAssignments.find(a=>a.id===id);
  const card = id => f.locator('.dp-main [data-assignment-id="'+id+'"]:visible').last();
  const day = date => f.locator('[data-board-day="'+date+'"]');
  return {f,state,booking,card,day};
}

for (const layout of ['board','table','classic','calendar']) {
  test(layout + ' | create, edit, cancel removal, delete, undo, redo and reload', async ({page,context,baseURL,request})=>{
    const {f,state,booking,card} = await open({page,context,baseURL,request}, layout);
    const dialog = f.getByTestId('dp-assignment-dialog');
    await f.locator('.dp-toolbar [data-action=add-assignment]').click();
    await dialog.locator('[name=projectId]').selectOption('P-26041');
    await dialog.locator('[name=title]').fill('Inmeten');
    await dialog.locator('[name=hours]').fill('1,5');
    await dialog.locator('[name=startTime]').fill('13:00');
    await dialog.locator('[name=endTime]').fill('14:30');
    await dialog.locator('[data-employee-id=PIET]').check();
    await dialog.getByTestId('dp-save').click();
    await expect(dialog).toHaveCount(0);
    const added = (await state()).planningAssignments.find(a=>a.title==='Inmeten');
    expect(added).toMatchObject({employeeIds:['PIET'],date:DAYPLANNING_DATE,hours:1.5});
    const id = added.id, entry = card(id);
    await entry.click({button:'right'});
    await f.locator('[data-context-action=edit]').click();
    await dialog.locator('[name=title]').fill('Nameten');
    await dialog.locator('[name=endTime]').fill('14:45');
    await dialog.getByTestId('dp-save').click();
    await expect(dialog).toHaveCount(0);
    await expect.poll(()=>booking(id)).toMatchObject({title:'Nameten',endTime:'14:45',hours:1.5});
    const remove = async () => {
      await entry.click({button:'right'});
      await f.locator('[data-context-action=remove]').click();
    };
    await remove();
    await f.getByRole('button',{name:'Annuleren',exact:true}).click();
    expect((await booking(id)).title).toBe('Nameten');
    await remove();
    await f.getByRole('button',{name:'Verwijderen',exact:true}).click();
    await expect.poll(()=>booking(id)).toBeUndefined();
    await f.locator('[data-action=undo]').click();
    await expect(entry).toBeVisible();
    await expect.poll(()=>booking(id)).toMatchObject({title:'Nameten',endTime:'14:45',employeeIds:['PIET']});
    await f.locator('[data-action=redo]').click();
    await expect.poll(()=>booking(id)).toBeUndefined();
    await page.reload();
    await expect(card('N03')).toBeVisible();
    await expect(entry).toHaveCount(0);
    expect((await state()).planningAssignments.map(a=>a.id).sort()).toEqual(['N01','N02','N03','Z01','Z02']);
  });

  test(layout + ' | editing and removing Gantt-linked work retains the same source once', async ({page,context,baseURL,request})=>{
    const {f,state,booking,card} = await open({page,context,baseURL,request}, layout);
    const before = await booking('N03'), entry = card('N03');
    const dialog = f.getByTestId('dp-assignment-dialog');
    await entry.click({button:'right'});
    await f.locator('[data-context-action=edit]').click();
    await dialog.locator('[name=startTime]').fill('13:15');
    await dialog.getByTestId('dp-save').click();
    await expect(dialog).toHaveCount(0);
    await expect.poll(()=>booking('N03')).toMatchObject({sourceAssignmentId:before.sourceAssignmentId,startTime:'13:15',employeeIds:['JAN']});
    await entry.click({button:'right'});
    await f.locator('[data-context-action=remove]').click();
    await f.getByRole('button',{name:'Terugzetten',exact:true}).click();
    await expect.poll(()=>booking('N03')).toMatchObject({startTime:'',endTime:'',hours:1,employeeIds:[],resourceBookings:[]});
    await page.reload();
    await expect(f.getByTestId('dayplanning-board')).toHaveAttribute('data-ready','true');
    const saved = await state();
    expect(saved.planningAssignments.filter(a=>a.ganttTaskId==='T-N03')).toMatchObject([
      {id:'N03',sourceAssignmentId:before.sourceAssignmentId,startTime:'',hours:1}
    ]);
    expect(saved.ganttV2.byProject['P-26041'].rows.some(a=>a.id==='T-N03')).toBe(true);
  });
}

for (const layout of ['classic','calendar']) {
  test(layout + ' | add on selected day, move between days, copy, undo and reload', async ({page,context,baseURL,request})=>{
    const {f,day,state,booking,card} = await open({page,context,baseURL,request},layout);
    const dialog = f.getByTestId('dp-assignment-dialog');
    const destination = day(tomorrow);
    await destination.locator('[data-action=add-day]').click();
    await expect(dialog.locator('[name=date]')).toHaveValue(tomorrow);
    await dialog.getByRole('button',{name:'Sluiten',exact:true}).click();
    await f.getByTestId('dp-search').fill('Maatcontrole');
    const before = await booking('N03');
    const grip = card('N03').locator('.dp-dated-grip');
    await grip.dragTo(destination.locator('header'));
    await expect.poll(()=>booking('N03')).toMatchObject({date:tomorrow,hours:1,startTime:'13:00',endTime:'14:00',employeeIds:['JAN'],sourceAssignmentId:before.sourceAssignmentId});
    await expect(dialog).toHaveCount(0);
    await expect(destination.locator('[data-assignment-id=N03]')).toHaveCount(1);
    const copies = async () => (await state()).planningAssignments.filter(a=>a.ganttTaskId==='T-N03');
    await page.keyboard.down('Control');
    try { await grip.dragTo(day(DAYPLANNING_DATE).locator('header')); } finally { await page.keyboard.up('Control'); }
    await expect.poll(copies).toHaveLength(2);
    expect((await copies()).find(a=>a.id!=='N03').sourceAssignmentId).toBeFalsy();
    await f.locator('[data-action=undo]').click();
    await expect.poll(copies).toHaveLength(1);
    await page.reload();
    await expect(destination.locator('[data-assignment-id=N03]')).toHaveCount(1);
    expect((await booking('N03')).date).toBe(tomorrow);
  });
}

test('timeline | filtered-out selection never moves with visible work', async ({page,context,baseURL,request})=>{
  const {f,booking,card} = await open({page,context,baseURL,request}, 'board');
  for(const id of ['Z01','Z02']) await card(id).locator('[data-select-id]').check();
  await f.getByTestId('dp-search').fill('Nabewerken');
  await expect(card('Z01')).toHaveCount(0);
  const source = card('Z02');
  const box = await source.boundingBox(), hour = await f.locator('.dp-axis-cell[data-slot-start]').first().boundingBox();
  await page.mouse.move(box.x+34,box.y+18);
  await page.mouse.down();
  await page.mouse.move(box.x+34+hour.width/2,box.y+18,{steps:10});
  await page.mouse.up();
  await expect.poll(()=>booking('Z02')).toMatchObject({startTime:'13:30'});
  expect((await booking('Z01')).startTime).toBe('07:30');
});

for (const layout of ['classic','calendar']) {
  test(layout + ' | tablet drag, action menu, F2 and Delete with cancellation', async ({browser,request,baseURL})=>{
    const context = await browser.newContext({
      baseURL,viewport:{width:1366,height:1100},hasTouch:true,extraHTTPHeaders:{'X-CWS-Local-User-Email':admin}
    });
    try {
      const page = await context.newPage();
      const {f,day,booking,card} = await open({page,context,baseURL,request},layout);
      await f.getByTestId('dp-search').fill('Maatcontrole');
      const entry = card('N03');
      const grip = entry.locator('.dp-dated-grip');
      await grip.scrollIntoViewIfNeeded();
      const source = await grip.boundingBox(), target = await day(tomorrow).locator('header').boundingBox();
      const session = await context.newCDPSession(page);
      const touch = (type,t) => session.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{
        x:(source.x+source.width/2)*(1-t)+(target.x+target.width/2)*t,
        y:(source.y+source.height/2)*(1-t)+(target.y+target.height/2)*t,id:1
      }]});
      await touch('touchStart',0);
      for(let i=1;i<=12;i++) await touch('touchMove',i/12);
      await touch('touchEnd',1);
      await expect.poll(()=>booking('N03')).toMatchObject({date:tomorrow});
      await expect(day(tomorrow).locator('[data-assignment-id=N03]')).toBeVisible();
      await entry.locator('[data-action=block-menu]').tap();
      await expect(f.locator('[data-context-action=remove]')).toBeVisible();
      await page.keyboard.press('Escape');
      await entry.press('F2');
      const dialog = f.getByTestId('dp-assignment-dialog');
      await expect(dialog.locator('[name=date]')).toHaveValue(tomorrow);
      await dialog.getByRole('button',{name:'Sluiten',exact:true}).click();
      await entry.press('Delete');
      await f.getByRole('button',{name:'Annuleren',exact:true}).click();
      expect(await booking('N03')).toMatchObject({startTime:'13:00',date:tomorrow,employeeIds:['JAN']});
    } finally { await context.close(); }
  });
}

for (const layout of ['table','classic','calendar']) {
  test(layout + ' | drag people and equipment from picker to scheduled work and reload', async ({page,context,baseURL,request})=>{
    const {f,booking,card} = await open({page,context,baseURL,request},layout);
    await f.getByTestId('dp-search').fill('Maatcontrole');
    await f.locator('[data-action=people-picker]').click();
    await f.locator('.dp-pickcard[data-payload*="PIET"] [data-pick-grip]').dragTo(card('N03'));
    await expect.poll(()=>booking('N03')).toMatchObject({employeeIds:['JAN','PIET']});
    await f.locator('[data-action=resources-picker]').click();
    await f.locator('.dp-pickcard[data-payload*="BUS"] [data-pick-grip]').dragTo(card('N03'));
    await expect.poll(()=>booking('N03')).toMatchObject({employeeIds:['JAN','PIET'],resourceBookings:[{resourceId:'BUS',quantity:1}]});
    await page.reload();
    await expect(card('N03')).toBeVisible();
    expect(await booking('N03')).toMatchObject({hours:1,employeeIds:['JAN','PIET'],resourceBookings:[{resourceId:'BUS',quantity:1}]});
  });
}

test('table | drag within same header keeps order, changing column width survives reload',async ({page,context,baseURL,request})=>{
  const {f} = await open({page,context,baseURL,request}, 'table');
  for (const [selector,key] of [['th[data-column]','column'],['.dp-group-chip[data-group]','group']]) {
    const headers = f.locator(selector), first = headers.first();
    const order = () => headers.evaluateAll((nodes,key)=>nodes.map(el=>el.dataset[key]),key);
    const before = await order();
    await first.dragTo(first,{sourcePosition:{x:10,y:12},targetPosition:{x:38,y:12}});
    expect(await order()).toEqual(before);
  }
  const header = f.locator('th[data-column=project]'), grip = header.locator('[data-column-resize]');
  const initial = await header.boundingBox(), box = await grip.boundingBox();
  await page.mouse.move(box.x+2,box.y+10);
  await page.mouse.down();
  await page.mouse.move(box.x+82,box.y+10,{steps:10});
  await page.mouse.up();
  await expect.poll(async()=> (await header.boundingBox()).width).toBeGreaterThan(initial.width+50);
  await page.reload();
  await expect(header).toBeVisible();
  expect((await header.boundingBox()).width).toBeGreaterThan(initial.width+50);
});

test('calendar | edit a new Gantt source, then return it to backlog, reload exactly once', async ({page,context,baseURL,request})=>{
  const seed = dayPlanningB0();
  const source = seed.planningAssignments.find(a=>a.id==='N03').sourceAssignmentId;
  seed.planningAssignments = seed.planningAssignments.filter(a=>a.id!=='N03');
  const {f,card,state,booking} = await open({page,context,baseURL,request},'calendar',seed);
  await card(source).locator('[data-action=details]').click();
  const dialog = f.getByTestId('dp-assignment-dialog');
  await dialog.locator('[name=startTime]').fill('13:00');
  await dialog.locator('[name=endTime]').fill('14:00');
  await dialog.locator('[data-employee-id=PIET]').check();
  await dialog.getByTestId('dp-save').click();
  await expect(dialog).toHaveCount(0);
  const addedId = 'dp_'+source;
  await expect.poll(()=>booking(addedId)).toMatchObject({sourceAssignmentId:source,hours:1,employeeIds:['PIET']});
  await card(addedId).locator('[data-action=block-menu]').click();
  await f.locator('[data-context-action=remove]').click();
  await f.getByRole('button',{name:'Terugzetten',exact:true}).click();
  await expect.poll(()=>booking(addedId)).toMatchObject({startTime:'',endTime:'',hours:1,employeeIds:[],resourceBookings:[]});
  await page.reload();
  await expect(f.getByTestId('dayplanning-board')).toHaveAttribute('data-ready','true');
  await expect(card(addedId)).toBeVisible();
  await expect(card(source)).toHaveCount(0);
  expect((await state()).planningAssignments.filter(a=>a.ganttTaskId==='T-N03')).toHaveLength(1);
});
