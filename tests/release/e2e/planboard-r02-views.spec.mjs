import {openPlanboardMore} from '../helpers/planboard-more.mjs';
import {enableMobileEditing} from '../helpers/mobile-view.mjs';
import {test,expect} from '@playwright/test';
import {dayPlanningB0,DAYPLANNING_DATE} from '../helpers/dayplanning-fixture.mjs';

import {nativeDragAcrossScroll} from '../helpers/native-drag.mjs';

const ADMIN='r02-views-owner@cws.test';
const headers=(baseURL,companyId='',email=ADMIN)=>({Origin:new URL(baseURL).origin,'X-CWS-Local-User-Email':email,...(companyId?{'X-CWS-Company':companyId,Cookie:'cws_company='+companyId}:{})});
async function serverState(request,baseURL,company){const response=await request.get('/api/state?payload=raw-state',{headers:headers(baseURL,company.id)});expect(response.ok(),await response.text()).toBe(true);return {state:await response.json(),version:Number(response.headers()['x-cws-version'])};}
async function saveState(request,baseURL,company,state,version){const response=await request.put('/api/state',{headers:headers(baseURL,company.id),data:{state,baseVersion:version}});expect(response.ok(),await response.text()).toBe(true);}
async function fixture(request,baseURL,state=dayPlanningB0()){
  const response=await request.post('/api/platform',{headers:headers(baseURL,'','local-admin@cws.test'),data:{name:'R02 Views '+crypto.randomUUID(),ownerEmail:ADMIN,status:'active'}});expect(response.status(),await response.text()).toBe(201);
  const company=(await response.json()).company,before=await serverState(request,baseURL,company);await saveState(request,baseURL,company,state,before.version);return company;
}
async function open(page,context,baseURL,company){
  await page.setViewportSize({width:1680,height:1100});await context.setExtraHTTPHeaders({'X-CWS-Local-User-Email':ADMIN});
  const selected=await context.request.post('/api/companies',{headers:headers(baseURL),data:{action:'select',companyId:company.id}});expect(selected.ok(),await selected.text()).toBe(true);
  await page.goto('/index.html?app=capaciteit-dagplanning',{waitUntil:'domcontentloaded'});await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');
  const f=page.frameLocator('#appFrame');await expect(f.getByTestId('dayplanning-board')).toHaveAttribute('data-ready','true');await expect(f.locator('[data-dp=date]')).toHaveValue(DAYPLANNING_DATE);return f;
}
async function printed(f,content){
  await f.locator('[data-print-current]').click();await expect(f.locator('#cwsPrintConfirm')).toBeEnabled();
  const preview=f.frameLocator('#cwsPrintPreview');await expect(preview.locator('body')).toContainText(content);
  await f.getByRole('button',{name:'Annuleren',exact:true}).click();
}

test('all dated and undated view options, Kanban status persistence and readiness checks keep the same five assignments',async({page,context,request,baseURL})=>{
  const company=await fixture(request,baseURL),f=await open(page,context,baseURL,company),layout=f.locator('[data-dp=layout]');
  await expect.poll(()=>layout.locator('option').evaluateAll(options=>options.map(o=>o.value))).toEqual(['board','table','classic','calendar','kanban','heatmap','map','split','monitor','work-stock','work-sequence']);await layout.selectOption('kanban');
  await expect(f.locator('.r02-kanban-column')).toHaveCount(4);await expect(f.locator('.r02-workcard')).toHaveCount(5);
  await f.locator('[data-r02-status=N03]').selectOption('bezig');
  await expect(f.locator('[data-r02-status-column=bezig] [data-assignment-id=N03]')).toBeVisible();
  await expect.poll(async()=>{const {state}=await serverState(request,baseURL,company);return state.planningAssignments.find(a=>a.id==='N03')?.status;}).toBe('bezig');
  const before=await serverState(request,baseURL,company);expect(before.state.planningAssignments).toHaveLength(5);
  await f.locator('[data-r02-status=Z02]').selectOption('bezig');
  await expect(f.locator('.dp-notice')).toContainText('Partij B2');
  await expect(f.locator('[data-r02-status=Z02]')).toHaveValue('gepland');
  const after=await serverState(request,baseURL,company);expect(after.state.planningAssignments).toHaveLength(5);expect(after.state.planningAssignments.find(a=>a.id==='N03').sourceAssignmentId).toBe(before.state.planningAssignments.find(a=>a.id==='N03').sourceAssignmentId);
  await printed(f,'In uitvoering');
  await page.reload({waitUntil:'domcontentloaded'});await expect(f.locator('[data-dp=layout]')).toHaveValue('kanban');await expect(f.locator('[data-r02-status=N03]')).toHaveValue('bezig');
});

test('capacity cells retain hidden occupancy; map uses saved coordinates and every view can be printed',async({page,context,request,baseURL})=>{
  const data=dayPlanningB0();Object.assign(data.planningAssignments.find(a=>a.id==='N03'),{location:'Weststraat 2, Utrecht',details:{latitude:52.0907,longitude:5.1214}});data.planningAssignments.find(a=>a.id==='Z01').location='Werkplaats Zuid';
  const company=await fixture(request,baseURL,data),f=await open(page,context,baseURL,company),layout=f.locator('[data-dp=layout]');
  await layout.selectOption('heatmap');
  await expect(f.locator('[data-r02-action=heatmap-open][data-id=JAN]')).toHaveText('6 / 8');
  await f.locator('[data-dp=query]').fill('Maatcontrole');
  await expect(f.locator('[data-r02-action=heatmap-open][data-id=LISA]')).toHaveText('2 / 8');
  await f.locator('[data-r02=heatmapMode]').selectOption('department');
  await expect(f.locator('[data-r02-action=heatmap-open][data-id=PR]')).toHaveText('15 / 32');
  await printed(f,'Bezet / beschikbaar');
  await f.locator('[data-r02=heatmapMode]').selectOption('people');await f.locator('[data-r02-action=heatmap-open][data-id=JAN]').click();
  await expect(layout).toHaveValue('board');await expect(f.locator('[data-dp=query]')).toHaveValue('');
  await f.locator('[data-action=filters]').click();await f.locator('[data-action=clear-filters]').click();await layout.selectOption('map');
  await expect(f.locator('.r02-map-pin')).toHaveCount(1);await expect(f.locator('.r02-location-list')).toContainText('Weststraat 2, Utrecht');await expect(f.locator('.r02-location-list')).toContainText('Coördinaten ontbreken');
  await expect(f.locator('a[href*="destination=52.0907%2C5.1214"]')).toBeVisible();
  await printed(f,'Weststraat 2, Utrecht');
  await page.setViewportSize({width:390,height:844});
  await enableMobileEditing(page);
  await expect(f.locator('.r02-location-map')).toBeVisible();await expect(f.locator('.r02-location-list')).toBeVisible();
  await layout.selectOption('kanban');await expect(f.locator('.r02-kanban')).toBeVisible();
  expect((await serverState(request,baseURL,company)).state.planningAssignments).toHaveLength(5);
});

test('dual timelines have independent filters, keyboard resize, synchronized scrolling and one shared editable booking',async({page,context,request,baseURL})=>{
  const company=await fixture(request,baseURL),f=await open(page,context,baseURL,company),layout=f.locator('[data-dp=layout]');await layout.selectOption('split');
  await expect(f.locator('[data-r02-pane]')).toHaveCount(2);
  await f.locator('[data-r02="split.right.departmentId"]').selectOption('ENG');await expect(f.locator('[data-r02-pane=right] .dp-block')).toHaveCount(0);
  expect(await f.locator('[data-r02-pane=left] .dp-block').count()).toBeGreaterThan(0);
  await f.locator('[data-r02="split.right.departmentId"]').selectOption('PR');
  await f.locator('[data-r02="split.right.query"]').fill('Maatcontrole');await f.locator('[data-r02="split.right.query"]').press('Tab');
  await expect(f.locator('[data-r02-pane=right] .dp-block')).toHaveCount(1);
  const separator=f.getByRole('separator',{name:'Breedte tijdlijnen'});await separator.focus();await separator.press('ArrowRight');await expect(separator).toHaveAttribute('aria-valuenow','55');
  await f.locator('[data-r02-pane=left] [data-dp-scroll]').evaluate(node=>{node.scrollLeft=150;node.dispatchEvent(new Event('scroll'));});
  await expect.poll(()=>f.locator('[data-r02-pane=right] [data-dp-scroll]').evaluate(node=>node.scrollLeft)).toBeGreaterThan(0);
  const work=f.locator('[data-r02-pane=right] .dp-block[data-assignment-id=N03]');await work.focus();await work.press('Alt+ArrowRight');
  await expect.poll(async()=>{const {state}=await serverState(request,baseURL,company);return state.planningAssignments.find(a=>a.id==='N03').startTime;}).toBe('13:15');
  expect((await serverState(request,baseURL,company)).state.planningAssignments).toHaveLength(5);
  await expect(f.locator('[data-r02-pane=left] .dp-block[data-assignment-id=N03] .dp-block-sub')).toContainText('13:15');
  await f.locator('[data-action=clear-selection]').click();await printed(f,'Linker tijdlijn');
});

test('workshop monitor is read-only and refreshes saved progress without overwriting the editor or creating bookings',async({page,context,request,baseURL})=>{
  const company=await fixture(request,baseURL),f=await open(page,context,baseURL,company),layout=f.locator('[data-dp=layout]');
  await layout.selectOption('kanban');await f.locator('[data-r02-status=N03]').selectOption('bezig');
  await expect.poll(async()=>{const {state}=await serverState(request,baseURL,company);return state.planningAssignments.find(a=>a.id==='N03').status;}).toBe('bezig');
  await layout.selectOption('monitor');
  await expect(f.locator('[data-r02-kpi=total]')).toHaveText('5');await expect(f.locator('[data-r02-kpi=actual]')).toHaveText('—');
  await expect(f.locator('[data-r02-status],.r02-monitor [data-select-id]')).toHaveCount(0);await expect(f.locator('[data-action=add-assignment]')).toHaveCount(0);
  const server=await serverState(request,baseURL,company),row=server.state.planningAssignments.find(a=>a.id==='N03');row.status='gereed';row.actualHours=1;row.title='Controle afgerond op server';server.state.planningAssignments.find(a=>a.id==='N02').title='Nieuwe lastitel op server';
  await saveState(request,baseURL,company,server.state,server.version);
  const writes=[];page.on('request',req=>{if(req.method()==='PUT'&&new URL(req.url()).pathname==='/api/state')writes.push(req.url());});
  await f.locator('[data-r02-action=monitor-refresh]').click();
  await expect(f.locator('[data-r02-kpi=done]')).toHaveText('1');await expect(f.locator('[data-r02-kpi=actual]')).toHaveText('1');await expect(f.locator('.r02-monitor-status')).toContainText('Opgeslagen bedrijfsplanning');
  await f.locator('[data-r02-action=monitor-refresh]').press('Control+z');
  expect(await page.evaluate(()=>CWS.getState().planningAssignments.find(a=>a.id==='N03').status)).toBe('bezig','monitor shortcut cannot undo an edit');
  await f.locator('.r02-monitor [data-r02-action=open][data-id=N02]').click();const dialog=f.getByTestId('dp-assignment-dialog');await expect(dialog).toContainText('Werkpakket bekijken');await expect(dialog.locator('[name=title]')).toHaveValue('Nieuwe lastitel op server');await expect(dialog.getByRole('button',{name:'Opslaan',exact:true})).toHaveCount(0);await dialog.getByRole('button',{name:'Venster sluiten',exact:true}).click();
  await printed(f,'Werkplaatsmonitor');await expect(f.locator('[data-r02-kpi=done]')).toHaveText('1');
  expect(writes).toEqual([]);expect((await serverState(request,baseURL,company)).state.planningAssignments).toHaveLength(5);
});

test('Kanban reorders columns and cards without changing status, including reload and print',async({page,context,request,baseURL})=>{
  const company=await fixture(request,baseURL),f=await open(page,context,baseURL,company);
  const old=await serverState(request,baseURL,company);
  await f.locator('[data-dp=layout]').selectOption('kanban');
  const stages=f.locator('[data-r02-order=stages]'),cards=f.locator('[data-r02-order=kanbanRows]');
  await stages.first().locator('[data-r02-move=right]').click();
  await expect(stages.first()).toHaveAttribute('data-order-id','gepland');
  await stages.nth(1).dragTo(stages.nth(2));
  await expect(stages.nth(2)).toHaveAttribute('data-order-id','concept');
  const ids=await cards.evaluateAll(nodes=>nodes.map(node=>node.dataset.orderId));
  await nativeDragAcrossScroll(page,cards.first(),cards.nth(1));
  await expect(cards.first()).toHaveAttribute('data-order-id',ids[1]);
  await cards.nth(2).press('Alt+Shift+ArrowUp');
  await expect(cards.nth(1)).toHaveAttribute('data-order-id',ids[2]);
  const titles=await cards.locator('header strong').allTextContents();
  await page.reload({waitUntil:'domcontentloaded'});
  await expect(stages.first()).toHaveAttribute('data-order-id','gepland');
  await expect(cards.locator('header strong')).toHaveText(titles);
  await f.locator('[data-print-current]').click();
  const preview=f.frameLocator('#cwsPrintPreview');
  await expect(preview.locator('.r02-workcard header strong')).toHaveText(titles);
  await expect(preview.locator('[data-r02-move]')).toHaveCount(0);
  await f.getByRole('button',{name:'Annuleren',exact:true}).click();
  await f.locator('[data-r02-action=reset-order]').click();
  await expect(stages.first()).toHaveAttribute('data-order-id','concept');
  await expect(cards.first()).toHaveAttribute('data-order-id',ids[0]);
  expect((await serverState(request,baseURL,company)).state.planningAssignments).toEqual(old.state.planningAssignments);
});

test('heatmap moves whole rows and dates with matching loads, map groups and split panes keep their own data',async({page,context,request,baseURL})=>{
  const data=dayPlanningB0();
  for(const entry of data.planningAssignments)entry.location=entry.projectId==='P-26041'?'Noord':'Zuid';
  const company=await fixture(request,baseURL,data),f=await open(page,context,baseURL,company);
  const old=await serverState(request,baseURL,company),layout=f.locator('[data-dp=layout]');
  await layout.selectOption('heatmap');
  await openPlanboardMore(f);
  await f.locator('button[data-scale=day]').click();
  const dates=f.locator('[data-r02-order=periods]'),people=f.locator('[data-r02-order=people]');
  const first=await dates.first().getAttribute('data-order-id');
  await dates.first().dragTo(dates.nth(1));
  await expect(dates.nth(1)).toHaveAttribute('data-order-id',first);
  await people.first().locator('[data-r02-move=down]').click();
  await expect(people.nth(1)).toHaveAttribute('data-order-id','JAN');
  const loads=f.locator('.r02-heatmap tbody tr').nth(1).locator('td button');
  await expect(loads.nth(1)).toHaveAttribute('data-start',first);
  await expect(loads.nth(1)).toHaveAttribute('data-id','JAN');
  await expect(f.locator('[data-r02-action=heatmap-open][data-id=JAN][data-start="'+DAYPLANNING_DATE+'"]')).toHaveText('6 / 8');
  await openPlanboardMore(f);
  await f.locator('button[data-scale=detail]').click();
  await layout.selectOption('map');
  const groups=f.locator('.r02-location-group'),cards=groups.first().locator('.r02-workcard');
  await groups.first().locator('[data-r02-move=right]').click();
  await expect(groups.first().locator('h4')).toContainText('Zuid');
  await cards.first().locator('[data-r02-move=down]').click();
  await expect(cards.first()).toHaveAttribute('data-assignment-id','Z02');
  await layout.selectOption('split');
  const left=f.locator('[data-r02="split.left.lens"]'),right=f.locator('[data-r02="split.right.lens"]');
  await expect(left).toHaveValue('people');
  await f.locator('[data-r02-pane=left] [data-r02-move=right]').click();
  await expect(left).toHaveValue('resources');
  await expect(right).toHaveValue('people');
  await layout.selectOption('monitor');
  await expect(f.locator('[data-r02-move]')).toHaveCount(0);
  expect((await serverState(request,baseURL,company)).state.planningAssignments).toEqual(old.state.planningAssignments);
});

test('both timelines retain their own row order through drag, keyboard, swapping panes and reload',async({page,context,request,baseURL})=>{
  const company=await fixture(request,baseURL),f=await open(page,context,baseURL,company);
  const old=await serverState(request,baseURL,company);
  await f.locator('[data-dp=layout]').selectOption('split');
  await f.locator('[data-r02="split.right.lens"]').selectOption('people');
  const left=f.locator('[data-r02-pane=left] [data-row-drag]'),right=f.locator('[data-r02-pane=right] [data-row-drag]');
  const ids=await left.evaluateAll(rows=>rows.map(r=>r.dataset.rowDrag));
  await nativeDragAcrossScroll(page,left.first(),left.nth(1));
  await expect(left.first()).toHaveAttribute('data-row-drag',ids[1]);
  await expect(right.first()).toHaveAttribute('data-row-drag',ids[0]);
  await right.nth(2).press('Alt+ArrowUp');
  await expect(right.nth(1)).toHaveAttribute('data-row-drag',ids[2]);
  await f.locator('[data-r02-pane=right] [data-r02-move=left]').click();
  await page.reload({waitUntil:'domcontentloaded'});
  await expect(right.first()).toHaveAttribute('data-row-drag',ids[1]);
  await expect(left.first()).toHaveAttribute('data-row-drag',ids[0]);
  await expect(left.nth(1)).toHaveAttribute('data-row-drag',ids[2]);
  expect((await serverState(request,baseURL,company)).state.planningAssignments).toEqual(old.state.planningAssignments);
});

test('smaller desktop screens can scroll the view above the permanent resource lists',async({page,context,request,baseURL})=>{
  const company=await fixture(request,baseURL),f=await open(page,context,baseURL,company);
  await page.setViewportSize({width:1176,height:825});
  for(const key of ['kanban','heatmap','map','split']){
    await f.locator('[data-dp=layout]').selectOption(key);
    const panel=f.locator('[data-r02-view="'+key+'"]');
    const box=await panel.boundingBox();
    await page.mouse.move(box.x+10,box.y+10);
    await page.mouse.wheel(0,600);
    await expect.poll(()=>panel.evaluate(node=>node.scrollHeight<=node.clientHeight||node.scrollTop>0)).toBe(true);
    await expect(f.locator('.dp-lists-slot')).toBeInViewport();
  }
});
