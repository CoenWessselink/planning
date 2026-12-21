import {openPlanboardMore} from '../helpers/planboard-more.mjs';
import {readFile} from "node:fs/promises";
import {test, expect} from '@playwright/test';
import {enableMobileEditing} from '../helpers/mobile-view.mjs';
import {dayPlanningB0, DAYPLANNING_DATE} from '../helpers/dayplanning-fixture.mjs';

import {nativeDragAcrossScroll} from '../helpers/native-drag.mjs';

async function setup({page, context, request, baseURL}, data=dayPlanningB0()) {
  const admin='views-audit-'+crypto.randomUUID()+'@cws.test';
  const user={'X-CWS-Local-User-Email':admin};
  const origin={Origin:new URL(baseURL).origin};
  const created=await request.post('/api/platform',{
    headers:{...origin,'X-CWS-Local-User-Email':'local-admin@cws.test'},
    data:{name:'Planboard views audit '+crypto.randomUUID(),ownerEmail:admin,status:'active'}
  });
  expect(created.status(),await created.text()).toBe(201);
  const {company}=await created.json();
  const headers={...origin,...user,'X-CWS-Company':company.id,Cookie:'cws_company='+company.id};
  const read=async()=>request.get('/api/state?payload=raw-state',{headers});
  const baseVersion=Number((await read()).headers()['x-cws-version']);
  const saved=await request.put('/api/state',{headers,data:{state:data,baseVersion}});
  expect(saved.ok(),await saved.text()).toBe(true);
  await context.setExtraHTTPHeaders(user);
  const selected=await context.request.post('/api/companies',{headers:{...origin,...user},data:{action:'select',companyId:company.id}});
  expect(selected.ok(),await selected.text()).toBe(true);
  await page.goto('/index.html?app=capaciteit-dagplanning',{waitUntil:'domcontentloaded'});
  const f=page.frameLocator('#appFrame');
  await expect(f.getByTestId('dayplanning-board')).toHaveAttribute('data-ready','true');
  if(page.viewportSize().width<768)await enableMobileEditing(page);
  await expect(f.locator('[data-dp=date]')).toHaveValue(DAYPLANNING_DATE);
  return {f, read, headers, layout:f.locator('[data-dp=layout]'), assignments:async()=> (await (await read()).json()).planningAssignments};
}

test.use({viewport:{width:1680,height:1100}});

test('Kanban drag moves precisely the current multi-selection and respects clearing it without rerender',async({page, context, request, baseURL})=>{
  const {f,layout,assignments}=await setup({page,context,request,baseURL});
  await layout.selectOption('kanban');
  const card=id=>f.locator('[data-r02-kanban-id="'+id+'"]');
  const column=key=>f.locator('[data-r02-status-column="'+key+'"]');
  for(const id of ['N01','Z01'])await card(id).locator('[data-select-id]').check();
  await expect(f.locator('.r02-workcard.is-selected')).toHaveCount(2);
  await nativeDragAcrossScroll(page,card('N01'),column('bezig'));
  await expect(column('bezig').locator('.r02-workcard')).toHaveCount(2);
  await f.locator('[data-action=clear-selection]').click();
  await nativeDragAcrossScroll(page,card('N01'),column('gepland'));
  await expect(column('bezig').locator('[data-assignment-id=Z01]')).toHaveCount(1);
  await expect.poll(async()=> (await assignments()).filter(a=>a.status==='bezig').map(a=>a.id)).toEqual(['Z01']);
  await page.reload();
  await expect(column('gepland').locator('[data-assignment-id=N01]')).toHaveCount(1);
  await expect(column('bezig').locator('[data-assignment-id=Z01]')).toHaveCount(1);
  expect(await assignments()).toHaveLength(5);
});

test('split timeline separator supports repeated key presses, and split filters survive printing',async({page, context, request, baseURL})=>{
  const data=dayPlanningB0(); data.planningAssignments.find(a=>a.id==='N03').notes='Speciale opmerking';
  const {f,layout}=await setup({page,context,request,baseURL},data);
  await layout.selectOption('split');
  const handle=f.locator('[data-r02-split-resize]');
  await handle.focus();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await expect(handle).toHaveAttribute('aria-valuenow','60');
  await page.keyboard.press('Home');
  await expect(handle).toHaveAttribute('aria-valuenow','25');
  await page.keyboard.press('End');
  await expect(handle).toHaveAttribute('aria-valuenow','75');
  const query=f.locator('[data-r02="split.right.query"]');
  await query.fill('Speciale opmerking');
  await query.press('Tab');
  await expect(f.locator('[data-r02-pane=right] .dp-block')).toHaveCount(1);
  await f.locator('[data-print-current]').click();
  const preview=f.frameLocator('#cwsPrintPreview');
  await expect(preview.locator('.r02-split-print section').nth(1)).toContainText('Maatcontrole');
});

test('monitor refresh retains the active Gantt phase search and only matching rows',async({page,context,request,baseURL})=>{
  const data=dayPlanningB0();
  data.ganttV2.byProject['P-26041'].rows[0].name='Speciale voorbewerking';
  const {f,layout}=await setup({page,context,request,baseURL},data);
  await layout.selectOption('monitor');
  await f.locator('[data-dp=query]').fill('Speciale voorbewerking');
  await expect(f.locator('[data-r02-kpi=total]')).toHaveText('3');
  await f.locator('[data-r02-action=monitor-refresh]').click();
  await expect(f.locator('.r02-monitor-status')).toContainText('Opgeslagen bedrijfsplanning');
  await expect(f.locator('[data-r02-kpi=total]')).toHaveText('3');
});

test.describe('mobile views',()=>{
  test.use({viewport:{width:390,height:844},hasTouch:true,isMobile:true});
  test('navigate nine views, tap actions, inspect saved Kanban progress, heatmap drilldown and read-only monitor',async({page,context,request,baseURL})=>{
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    const {f,layout,assignments}=await setup({page,context,request,baseURL});
    for(const mode of ['classic','calendar','table','board','split','kanban','heatmap','map','monitor']){
      await layout.selectOption(mode);
      await expect(f.locator('.dp-workspace')).toHaveAttribute('data-layout',mode);
      expect(await f.locator('body').evaluate(body=>body.scrollWidth-body.clientWidth),mode).toBeLessThanOrEqual(1);
    }
    await expect(f.locator('[data-action=add-assignment]')).toHaveCount(0);
    await f.locator('[data-r02-action=monitor-refresh]').tap();
    await expect(f.locator('.r02-monitor-status')).toContainText('Opgeslagen bedrijfsplanning');
    for (const mode of ['kanban','map']) {
      await layout.selectOption(mode);
      await f.locator('.r02-workcard[data-assignment-id=N03] [data-action=block-menu]').tap();
      await expect(f.locator('[data-context-action=remove]')).toBeVisible();
      await f.locator('[data-context-action=edit]').tap();
      const editor=f.getByTestId('dp-assignment-dialog');
      await expect(editor.locator('[name=title]')).toHaveValue('Maatcontrole');
      await editor.getByRole('button',{name:'Venster sluiten',exact:true}).tap();
    }
    await f.locator('[data-r02-action=open][data-id=N03]').tap();
    const dialog=f.getByTestId('dp-assignment-dialog');
    await expect(dialog.locator('[name=title]')).toHaveValue('Maatcontrole');
    await dialog.getByRole('button',{name:'Venster sluiten',exact:true}).tap();
    await layout.selectOption('kanban');
    await f.locator('[data-r02-status=N03]').selectOption('bezig');
    await expect(f.locator('[data-r02-status-column=bezig] [data-assignment-id=N03]')).toHaveCount(1);
    await layout.selectOption('heatmap');
    await f.locator('[data-r02-action=heatmap-open][data-id=JAN]').tap();
    await expect(layout).toHaveValue('board');
    await expect(f.locator('[data-dp=resourceId]')).toHaveValue('JAN');
    expect((await assignments()).find(a=>a.id==='N03').status).toBe('bezig');
    expect(errors).toEqual([]);
  });
});

test('drag across timelines uses the time under the pointer on the destination axis',async({page,context,request,baseURL})=>{
  await page.setViewportSize({width:2750,height:1550});
  const {f,layout,assignments}=await setup({page,context,request,baseURL});
  await layout.selectOption('split');
  await f.locator('[data-r02="split.right.lens"]').selectOption('people');
  const bar=side=>f.locator('[data-r02-pane='+side+'] .dp-block[data-assignment-id=N03]');
  const source=await bar('left').boundingBox(), destination=await bar('right').boundingBox();
  const slot=await f.locator('[data-r02-pane=right] [data-slot-start="13:00"]').boundingBox();
  await page.mouse.move(source.x+source.width/2,source.y+source.height/2);
  await page.mouse.down();
  await page.mouse.move(destination.x+destination.width/2+slot.width/2,destination.y+destination.height/2,{steps:10});
  await page.mouse.up();
  await expect.poll(async()=> (await assignments()).find(a=>a.id==='N03')?.startTime).toBe('13:30');
  await expect(bar('left').locator('.dp-block-sub')).toContainText('13:30');
  await expect(bar('right').locator('.dp-block-sub')).toContainText('13:30');
  expect(await assignments()).toHaveLength(5);
});

test('monitor CSV uses the refreshed state and ignores the invisible selection from Kanban',async({page,context,request,baseURL})=>{
  const {f,layout,read,headers}=await setup({page,context,request,baseURL});
  await layout.selectOption('kanban');
  await f.locator('[data-select-id=N01]').check();
  await layout.selectOption('monitor');
  const response=await read(),state=await response.json(),baseVersion=Number(response.headers()['x-cws-version']);
  state.planningAssignments.find(a=>a.id==='N03').title='Nieuwe maattest';
  state.projects.byId['P-26041'].name='Gewijzigde projectnaam';
  const saved=await request.put('/api/state',{headers,data:{state,baseVersion}});
  expect(saved.ok(),await saved.text()).toBe(true);
  await f.locator('[data-r02-action=monitor-refresh]').click();
  await expect(f.locator('.r02-monitor-work')).toContainText('Nieuwe maattest');
  const download=page.waitForEvent('download');
  await openPlanboardMore(f);
  await f.locator('[data-action=export-csv]').click();
  const csv=await readFile(await (await download).path(),'utf8');
  expect(csv).toContain('Nieuwe maattest');
  expect(csv).toContain('Gewijzigde projectnaam');
  expect(csv.trim().split(/\r?\n/)).toHaveLength(6);
  expect(await page.evaluate(()=>CWS.getState().planningAssignments.find(a=>a.id==='N03').title)).toBe('Maatcontrole');
});

test('heatmap pages, toggles weekends, and opens the exact workweek on the timeline',async({page,context,request,baseURL})=>{
  const {f,layout,assignments}=await setup({page,context,request,baseURL});
  await layout.selectOption('heatmap');
  await openPlanboardMore(f);
  await f.locator('button[data-scale=week]').click();
  const cells=f.locator('[data-r02-action=heatmap-open][data-id=JAN]');
  await expect(cells).toHaveCount(16);
  await f.locator('[data-r02=heatmapScale]').selectOption('day');
  await expect(cells).toHaveCount(31);
  await f.locator('[data-r02-action=heatmap-next]').click();
  await expect(cells.first()).toHaveAttribute('data-start','2027-01-07');
  await f.locator('[data-r02-action=heatmap-prev]').click();
  await openPlanboardMore(f);
  await f.locator('[data-action=weekend]').click();
  await f.locator('[data-r02=heatmapScale]').selectOption('week');
  await expect(cells.first()).toHaveAttribute('data-start','2026-12-07');
  await expect(cells.first()).toHaveAttribute('data-end','2026-12-11');
  await cells.first().click();
  await expect(layout).toHaveValue('board');
  await expect(f.locator('.dp-axis button[data-slot-date]')).toHaveCount(5);
  expect(await assignments()).toHaveLength(5);
});

test('attention filter retains locked work after the monitor refreshes',async({page,context,request,baseURL})=>{
  const data=dayPlanningB0();
  data.planningAssignments.find(a=>a.id==='N03').locked=true;
  const {f,layout}=await setup({page,context,request,baseURL},data);
  await layout.selectOption('monitor');
  await f.locator('[data-action=filters]').click();
  await f.locator('[data-dp=status]').selectOption('attention');
  const locked=f.locator('.r02-monitor [data-r02-item=N03]');
  await expect(locked).toHaveCount(1);
  await f.locator('[data-r02-action=monitor-refresh]').click();
  await expect(f.locator('.r02-monitor-status')).toContainText('Opgeslagen bedrijfsplanning');
  await expect(locked).toHaveCount(1);
});

for(const mode of ['kanban','heatmap','map','split']){
  test(mode+' — add, edit, reload, cancel removal, remove and reload a standalone booking',async({page,context,request,baseURL})=>{
    const {f,layout,assignments}=await setup({page,context,request,baseURL});
    const original=await assignments();
    await layout.selectOption(mode);
    await f.locator('.dp-toolbar [data-action=add-assignment]').click();
    const dialog=f.getByTestId('dp-assignment-dialog'),field=name=>dialog.locator('[name="'+name+'"]');
    const title='Proefboeking '+mode,edited=title+' gewijzigd';
    await field('projectId').selectOption('P-26041');
    await field('title').fill(title);
    await field('departmentId').selectOption('PR');
    await field('startTime').fill('14:00');
    await field('endTime').fill('15:00');
    await field('hours').fill('1');
    await dialog.locator('[data-employee-id=JAN]').check();
    await dialog.getByTestId('dp-save').click();
    await expect(dialog).toHaveCount(0);
    await expect.poll(async()=> (await assignments()).find(a=>a.title===title)).toMatchObject({
      projectId:'P-26041',departmentId:'PR',startTime:'14:00',endTime:'15:00',employeeIds:['JAN'],hours:1
    });
    const id=(await assignments()).find(a=>a.title===title).id;
    const container=mode==='split'?'[data-r02-pane=left] .dp-block':mode==='heatmap'?'.dp-desktop-content .dp-block':'.r02-workcard';
    const item=f.locator(container+'[data-assignment-id="'+id+'"]');
    const jan=f.locator('[data-r02-action=heatmap-open][data-id=JAN]');
    if(mode==='heatmap'){
      await expect(jan).toHaveText('7 / 8');
      await jan.click();
      await expect(layout).toHaveValue('board');
    }
    await expect(item).toHaveCount(1);
    const menu=action=>f.locator('[data-context-action='+action+']');
    await item.click({button:'right'});
    await menu('edit').click();
    await expect(field('title')).toHaveValue(title);
    await field('title').fill(edited);
    await field('endTime').fill('14:30');
    await field('hours').fill('0,5');
    await dialog.getByTestId('dp-save').click();
    await expect(dialog).toHaveCount(0);
    await expect.poll(async()=> (await assignments()).find(a=>a.id===id)).toMatchObject({title:edited,hours:0.5,endTime:'14:30'});
    await page.reload({waitUntil:'domcontentloaded'});
    await expect(item).toHaveCount(1);
    await expect(item).toContainText(edited);
    const remove=async()=>{
      await item.locator('[data-action=block-menu]').click();
      await menu('remove').click();
      const popup=page.getByRole('alertdialog',{name:'Uit dagplanning halen',exact:true});
      await expect(popup.locator('#cws-delete-name')).toContainText(edited);
      await expect(popup).toContainText('De projectactiviteiten blijven behouden.');
    };
    await remove();
    await page.getByRole('alertdialog').locator('[data-delete-cancel]').click();
    expect((await assignments()).find(a=>a.id===id)).toMatchObject({title:edited});
    await remove();
    await page.getByRole('alertdialog').locator('[data-delete-confirm]').click();
    await expect(item).toHaveCount(0);
    await expect.poll(async()=> (await assignments()).map(a=>a.id).sort()).toEqual(original.map(a=>a.id).sort());
    await page.reload({waitUntil:'domcontentloaded'});
    await expect(f.getByTestId('dayplanning-board')).toHaveAttribute('data-ready','true');
    await expect(item).toHaveCount(0);
    if(mode==='heatmap'){
      await layout.selectOption(mode);
      await expect(jan).toHaveText('6 / 8');
    }
    expect(await assignments()).toHaveLength(5);
  });
}
