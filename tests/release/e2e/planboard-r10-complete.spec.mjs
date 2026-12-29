import {openPlanboardMore} from '../helpers/planboard-more.mjs';
import {cwsPdfText} from '../helpers/pdf-text.mjs';
import {test,expect} from '@playwright/test';
import {dayPlanningB0,DAYPLANNING_DATE} from '../helpers/dayplanning-fixture.mjs';
const ADMIN='local-admin@cws.test';
const auth=(baseURL,id='')=>({Origin:new URL(baseURL).origin,'X-CWS-Local-User-Email':ADMIN,...(id?{'X-CWS-Company':id,Cookie:'cws_company='+id}:{})});
async function open({page,context,request,baseURL},adjust=state=>state){
  const created=await request.post('/api/platform',{headers:auth(baseURL),data:{name:'R10 acceptance '+crypto.randomUUID(),ownerEmail:ADMIN,status:'active'}});
  expect(created.status(),await created.text()).toBe(201);const company=(await created.json()).company;
  const previous=await request.get('/api/state?payload=raw-state',{headers:auth(baseURL,company.id)});
  const seed=await request.put('/api/state',{headers:auth(baseURL,company.id),data:{baseVersion:Number(previous.headers()['x-cws-version']),state:adjust(dayPlanningB0())}});
  expect(seed.ok(),await seed.text()).toBe(true);
  expect((await context.request.post('/api/companies',{headers:auth(baseURL),data:{action:'select',companyId:company.id}})).ok()).toBe(true);
  await page.goto('/index.html?app=capaciteit-dagplanning');await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');
  const f=page.frameLocator('#appFrame');await expect(f.getByTestId('dayplanning-board')).toHaveAttribute('data-ready','true');
  await page.waitForFunction(()=>CWS.getState().meta.v78PostBootIntegrityReason==='after-app-ready');
  return {f,company};
}
// A successful transfer reloads the main document via CWS.reconnect(), even
// when the URL is unchanged. Read selection and assignments in the new board.
async function transferAndReopen(page,f,action){
  const [response]=await Promise.all([
    page.waitForResponse(r=>r.request().method()==='POST'&&new URL(r.url()).pathname==='/api/dayplanning-command'),
    page.waitForEvent('domcontentloaded'),
    action()
  ]);
  expect(response.ok()).toBe(true);
  await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');
  await expect(f.getByTestId('dayplanning-board')).toHaveAttribute('data-ready','true');
}
const business=page=>page.evaluate(()=>JSON.stringify({projects:CWS.getState().projects,gantt:CWS.getState().ganttV2,bookings:CWS.getState().planningAssignments}));
const set=(f,value)=>f.locator('#cpRoot').evaluate((_,patch)=>CWS_DayPlanningBoard.setState(patch),value);
const view=f=>f.locator('#cpRoot').evaluate(()=>CWS_DayPlanningBoard.getState());
async function enableBoardEditing(page,f){
  await expect(page.locator('html')).toHaveAttribute('data-mobile-mode','view');
  await expect(f.locator('.dp-reader')).toBeVisible();
  await expect(f.locator('[data-dp=layout]')).toHaveCount(0);
  await page.locator('[data-mobile-action=currentMode]').click();
  await page.getByRole('button',{name:'Bewerken inschakelen',exact:true}).click();
  await expect(page.locator('html')).toHaveAttribute('data-mobile-mode','edit');
  await expect(f.locator('.dp-reader')).toHaveCount(0);
  await expect(f.locator('[data-dp=layout]')).toBeVisible();
}
async function saveView(f,name,dateMode){
  await openPlanboardMore(f);
  await f.locator('[data-action=save-view]').click();await f.getByRole('textbox',{name:'Naam van deze weergave'}).fill(name);
  await f.locator('[name=viewDateMode]').selectOption(dateMode);await f.getByRole('button',{name:'Opslaan',exact:true}).click();
  await expect(f.locator('.cws-modal')).toHaveCount(0);
}
async function manage(f,action,name,page){
  await openPlanboardMore(f);
  await f.locator('[data-action=manage-views]').click();if(name)await f.locator('[name=viewName]').fill(name);
  const button=f.getByRole('button',{name:action,exact:true});
  await button.click();
  if(action==='Weergave verwijderen'){
    const popup=page.getByRole('alertdialog',{name:action,exact:true});
    await expect(popup.locator('#cws-delete-name')).toHaveText(name);
    await popup.locator('[data-delete-cancel]').click();
    await expect(button).toBeVisible();
    await expect(f.locator('[data-dp=preset] option')).toContainText([name]);
    await button.click();
    await expect(popup.locator('#cws-delete-name')).toHaveText(name);
    await popup.locator('[data-delete-confirm]').click();
  }
  await expect(f.locator('.cws-modal')).toHaveCount(0);
}
test('A36 personal starting layouts and named relative or fixed views can be renamed, updated and removed without changing planning',async({page,context,request,baseURL})=>{
  await page.clock.setFixedTime(new Date('2027-01-05T12:00:00Z'));const {f}=await open({page,context,request,baseURL}),before=await business(page);
  for(const [key,layout,lens] of [['engineering','work-stock','work'],['workshop','work-sequence','people'],['installation','board','work']]){
    await openPlanboardMore(f);
    await f.locator('[data-dp=start-view]').selectOption(key);expect(await view(f)).toMatchObject({layout,lens});
    if(key==='engineering')expect((await view(f)).workColumnOrder).toEqual(expect.arrayContaining(['client','order']));
    if(key==='installation')expect((await view(f)).columns).toEqual(expect.arrayContaining(['location','teams','people']));
  }
  await set(f,{date:DAYPLANNING_DATE,timeAxis:'left',projectId:'P-26041',query:'Samenstellen',contentZoom:125});
  await saveView(f,'Montage deze week','week');await saveView(f,'Vaste controledatum','fixed');
  await page.clock.setFixedTime(new Date('2027-01-12T12:00:00Z'));
  await openPlanboardMore(f);
  await f.locator('[data-dp=preset]').selectOption({label:'Montage deze week'});
  expect(await view(f)).toMatchObject({date:'2027-01-11',periodDays:7,projectId:'P-26041',query:'Samenstellen',timeAxis:'left',contentZoom:125});
  await openPlanboardMore(f);
  await f.locator('[data-dp=preset]').selectOption({label:'Vaste controledatum'});expect((await view(f)).date).toBe(DAYPLANNING_DATE);
  await manage(f,'Naam wijzigen','Montage januari');
  await expect(f.locator('[data-dp=preset] option')).toHaveText(['Opgeslagen weergaven','Montage januari','Vaste controledatum']);
  await set(f,{contentZoom:150});await manage(f,'Huidige indeling bewaren');
  await page.reload();await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');
  await openPlanboardMore(f);
  await f.locator('[data-dp=preset]').selectOption({label:'Montage januari'});expect((await view(f)).contentZoom).toBe(150);
  await manage(f,'Weergave verwijderen','Montage januari',page);await expect(f.locator('[data-dp=preset] option')).toHaveText(['Opgeslagen weergaven','Vaste controledatum']);
  expect(await business(page)).toBe(before);
});
test('A38 My planning uses the authenticated employee email and shows an explicit empty state for an unlinked account',async({page,context,request,baseURL})=>{
  const {f}=await open({page,context,request,baseURL},state=>{state.settings.tables.employees.find(row=>row.id==='JAN').email=ADMIN;state.resources.byId.JAN.email=ADMIN;state.resources.byId.AHMED.name='local-admin';return state;});
  const before=await business(page);await openPlanboardMore(f);
  await f.locator('[data-action=my-planning]').click();expect((await view(f)).myPlanning).toBe(true);
  expect(await f.locator('#cpRoot').evaluate(()=>CWS_DayPlanningBoard.getFilteredAssignments().map(row=>row.id).sort())).toEqual(['N01','N02','N03']);
  await openPlanboardMore(f);
  await f.locator('[data-action=my-planning]').click();expect(await f.locator('#cpRoot').evaluate(()=>CWS_DayPlanningBoard.getFilteredAssignments().length)).toBe(5);expect(await business(page)).toBe(before);
  const other=await open({page,context,request,baseURL});await openPlanboardMore(other.f);
  await other.f.locator('[data-action=my-planning]').click();
  await expect(other.f.locator('.dp-notice')).toContainText('Je account is nog niet gekoppeld');
  expect(await other.f.locator('#cpRoot').evaluate(()=>CWS_DayPlanningBoard.getFilteredAssignments())).toEqual([]);
});
test('A45 six core Planbord presentations support fullscreen fallback and Escape without losing a detail draft',async({page,context,request,baseURL})=>{
  await page.setViewportSize({width:390,height:844});
  await page.addInitScript(()=>{Element.prototype.requestFullscreen=undefined;});
  const {f}=await open({page,context,request,baseURL}),before=await business(page);
  await enableBoardEditing(page,f);
  for(const layout of ['board','table','classic','calendar','work-stock','work-sequence']){
    await set(f,{layout,projectId:'P-26041',date:DAYPLANNING_DATE,contentZoom:125});await f.locator('.dp-presentation-controls [data-action=view-fullscreen]').click();
    await expect(f.locator('.cws-fullscreen-strip')).toBeVisible();if(['table','work-stock'].includes(layout))await page.keyboard.press('Escape');else await f.locator('.cws-fullscreen-strip button').click();
    await expect(f.locator('.cws-fullscreen-strip')).toBeHidden();expect(await view(f)).toMatchObject({layout,projectId:'P-26041',date:DAYPLANNING_DATE,contentZoom:125});
  }
  await set(f,{layout:'board'});await f.locator('#cpRoot').evaluate(()=>CWS_DayPlanningDialogs.openAssignment({assignmentId:'N03'}));
  const d=f.getByTestId('dp-assignment-dialog');await d.locator('[name=title]').fill('Concept behouden');
  await d.locator('[data-cws-dialog-expand]').click();await page.keyboard.press('Escape');
  await expect(d).toBeVisible();await expect(d.locator('[name=title]')).toHaveValue('Concept behouden');await expect(d).not.toHaveClass(/cws-expanded-dialog/);
  await d.locator('.dp-dialog-close').click();expect(await business(page)).toBe(before);
});
test('A45 phone fullscreen and both exit paths preserve booking and filters in all five advanced Planbord layouts',async({page,context,request,baseURL})=>{
  const phone={width:390,height:844};
  await page.setViewportSize(phone);
  await page.addInitScript(()=>{Element.prototype.requestFullscreen=undefined;});
  const {f,company}=await open({page,context,request,baseURL},state=>{
    Object.assign(state.planningAssignments.find(row=>row.id==='N03'),{location:'Montage A45',details:{latitude:52.0907,longitude:5.1214}});
    return state;
  });
  await enableBoardEditing(page,f);
  const persisted=async()=>{
    const response=await request.get('/api/state?payload=raw-state',{headers:auth(baseURL,company.id)});
    expect(response.ok()).toBe(true);
    return {version:Number(response.headers()['x-cws-version']),state:await response.json()};
  };
  const writes=[],initial=await persisted(),before=await business(page);
  page.on('request',req=>{
    const {pathname}=new URL(req.url());
    // Saving a personal display preference must not write company data.
    if(pathname.startsWith('/api/') && pathname!=='/api/preferences' && !['GET','HEAD','OPTIONS'].includes(req.method())) writes.push([req.method(),pathname]);
  });
  const filters={projectId:'P-26041',departmentId:'PR',date:DAYPLANNING_DATE,contentZoom:125};
  await set(f,filters);
  const frame=page.locator('#appFrame'),selector=f.locator('[data-dp=layout]');
  const strip=f.locator('.cws-fullscreen-strip'),toggle=f.locator('.dp-presentation-controls [data-action=view-fullscreen]');
  const selected=()=>f.locator('#cpRoot').evaluate(()=>CWS_DayPlanningBoard.getSelectedIds());
  for(const layout of ['kanban','heatmap','map','split','monitor'])await test.step(layout,async()=>{
    await selector.selectOption(layout);
    const panel=f.locator('[data-r02-view="'+layout+'"]');
    await expect(panel).toBeVisible();
    if(layout==='kanban')await panel.locator('[data-select-id=N03]').check();
    if(layout==='heatmap')await expect(panel.locator('[data-r02-action=heatmap-open][data-id=JAN]')).toHaveText('6 / 8');
    if(layout==='map')await expect(panel.locator('.r02-map-pin')).toHaveCount(1);
    if(layout==='split')await expect(panel.locator('[data-r02-pane]')).toHaveCount(2);
    if(layout==='monitor'){
      await expect(panel.locator('[data-r02-item=N03]')).toContainText('Maatcontrole');
      await expect(panel.locator('[data-select-id],[data-r02-status]')).toHaveCount(0);
    }
    expect(await selected()).toEqual(['N03']);
    const normal=await frame.boundingBox();
    for(const exit of ['Escape','button']){
      const enter=layout==='monitor' && exit==='button'?panel.locator('[data-action=view-fullscreen]'):toggle;
      await enter.click();
      await expect(strip).toBeVisible();
      await expect(toggle).toHaveAttribute('aria-pressed','true');
      await expect.poll(()=>frame.boundingBox()).toEqual({x:0,y:0,...phone});
      await expect(panel).toBeVisible();
      expect(await selected()).toEqual(['N03']);
      if(exit==='Escape')await page.keyboard.press('Escape');
      else await strip.getByRole('button',{name:'Terug naar normaal'}).click();
      await expect(strip).toBeHidden();
      await expect(toggle).toHaveAttribute('aria-pressed','false');
      await expect.poll(()=>frame.boundingBox()).toEqual(normal);
      expect(await view(f)).toMatchObject({layout,...filters});
      expect(await selected()).toEqual(['N03']);
      expect(await business(page)).toBe(before);
    }
  });
  await selector.selectOption('kanban');
  await expect(f.locator('.r02-kanban [data-select-id=N03]')).toBeChecked();
  expect(await persisted()).toEqual(initial);
  expect(writes).toEqual([]);
});
for(const portrait of [{width:390,height:844},{width:768,height:1024}])test('A47 '+portrait.width+'px zoom, fit and rotation retain the selected booking and source hours on dated and undated boards',async({page,context,request,baseURL})=>{
  await page.setViewportSize(portrait);const {f}=await open({page,context,request,baseURL}),before=await business(page);
  if(portrait.width<768)await enableBoardEditing(page,f);
  await f.locator('#cpRoot').evaluate(()=>CWS_DayPlanningBoard.setSelectedIds(['N03']));
  for(const layout of ['board','calendar','table','work-stock','work-sequence']){
    await set(f,{layout,mobilePresentation:'planning',contentZoom:100});
    for(const action of ['content-zoom-in','content-fit','content-normal']){
      await f.locator('[data-action='+action+']').click();
      if(action!=='content-fit')expect((await view(f)).contentZoom).toBe(action==='content-normal'?100:125);
      expect((await view(f)).date).toBe(DAYPLANNING_DATE);
      expect(await f.locator('#cpRoot').evaluate(()=>CWS_DayPlanningBoard.getSelectedIds())).toEqual(['N03']);
    }
    await page.setViewportSize({width:portrait.height,height:portrait.width});
    // Wait for the shell to apply landscape before rotating back. Chromium may
    // otherwise coalesce the two resize events into a single portrait update.
    await expect.poll(()=>page.evaluate(()=>document.documentElement.hasAttribute('data-mobile-landscape')||
      !document.documentElement.hasAttribute('data-mobile-mode'))).toBe(true);
    await expect(f.locator('[data-action=content-normal]')).toBeVisible();
    expect(await f.locator('meta[name=viewport]').getAttribute('content')).not.toMatch(/user-scalable\s*=\s*no|maximum-scale\s*=\s*1/);
    await page.setViewportSize(portrait);
    if(portrait.width<768)await enableBoardEditing(page,f);
  }
  expect(await business(page)).toBe(before);
});
test('A21 board rename, archive, restore and layout duplication preserve future canonical assignments',async({page,context,request,baseURL})=>{
  const {f,company}=await open({page,context,request,baseURL}),before=await business(page);
  await openPlanboardMore(f);
  await f.locator('[data-action=company-boards]').click();const board=f.getByRole('dialog',{name:'Bedrijfsplanborden'}),act=id=>board.locator('[data-act="'+id+'"]');
  await act('new').click();await board.locator('[name=name]').fill('Montage origineel');await board.locator('[name=template]').selectOption('Montage');await board.getByRole('button',{name:'Aanmaken',exact:true}).click();
  await act('row').click();let cell=board.getByRole('gridcell').first();await cell.dblclick();await cell.locator('textarea').fill('Bewaren bij bron');await cell.locator('textarea').press('Enter');await act('save').click();await expect(board.getByRole('status')).toContainText('v2');
  await act('rename-board').click();await board.locator('.pb-new [name=name]').fill('Montage hernoemd');await board.locator('.pb-new').getByRole('button',{name:'Bordnaam wijzigen',exact:true}).click();await expect(board.locator('[data-board] option:checked')).toHaveText('Montage hernoemd');
  await act('archive-board').click();await expect(board.locator('.pb-new')).toContainText('Bestaande inzet, bezetting en gepubliceerde revisies blijven behouden');await board.locator('.pb-new').getByRole('button',{name:'Bord archiveren',exact:true}).click();
  await expect(act('restore-board')).toBeVisible();await expect(act('save')).toHaveCount(0);await expect(board.getByRole('gridcell').first()).toContainText('Bewaren bij bron');
  await act('restore-board').click();await board.locator('.pb-new').getByRole('button',{name:'Bord herstellen',exact:true}).click();await expect(act('save')).toBeVisible();
  await act('duplicate-board').click();await expect(board.locator('.pb-new')).toContainText('Boekingen, celwaarden, deelnemers, uitnodigingen en verzendopdrachten blijven');await board.locator('.pb-new [name=name]').fill('Montage lege kopie');await board.locator('.pb-new').getByRole('button',{name:'Indeling dupliceren',exact:true}).click();
  await expect(board.locator('[data-board] option:checked')).toHaveText('Montage lege kopie');const id=await board.locator('[data-board]').inputValue();
  const response=await request.get('/api/planboards?id='+id,{headers:auth(baseURL,company.id)});expect(response.ok(),await response.text()).toBe(true);const copied=(await response.json()).board;expect(copied.document.rows).toEqual([]);expect(copied.document.boardLifecycle.originBoardId).not.toBe(id);expect(await business(page)).toBe(before);
});
test('A01–A03 direct resource/project drops use the visible one-hour default or keep unknown weekly hours without a dialog',async({page,context,request,baseURL})=>{
  await page.setViewportSize({width:1680,height:1200});const {f}=await open({page,context,request,baseURL},state=>{for(const person of [state.settings.tables.employees.find(row=>row.id==='AHMED'),state.resources.byId.AHMED])for(const field of ['daily','ma','di','wo','do','vr','za','zo','workIntervals','breaks'])delete person[field];return state;});
  const requiredBefore=await page.evaluate(()=>CWS.gantt.dailyFacts(CWS.getState()).reduce((sum,row)=>sum+row.hours,0));
  await set(f,{date:'2026-12-08',lens:'people',groups:['people'],scale:'detail',layout:'board'});
  await expect(f.locator('[data-dp=defaultDuration]')).toHaveValue('60');
  const jan=f.locator('.dp-track[data-resource-id=JAN]').first();await f.locator('cws-resource-lists [data-id="P-26041"]').dragTo(jan,{targetPosition:{x:200,y:20}});
  await expect.poll(()=>page.evaluate(()=>CWS.getState().planningAssignments.length)).toBe(6);await expect(f.getByTestId('dp-assignment-dialog')).toHaveCount(0);
  const first=await page.evaluate(()=>CWS.getState().planningAssignments.find(row=>!['N01','N02','N03','Z01','Z02'].includes(row.id)));expect(first).toMatchObject({projectId:'P-26041',employeeIds:['JAN'],date:'2026-12-08',hours:1,demandMode:'reservation'});expect(Date.parse('2000-01-01T'+first.endTime+'Z')-Date.parse('2000-01-01T'+first.startTime+'Z')).toBe(3600000);
  await set(f,{date:DAYPLANNING_DATE,lens:'work',groups:['project','activity'],scale:'day',periodDays:7,layout:'board'});
  const north=f.locator('.dp-track[data-row-key*="/project:P-26041"]').first(),width=(await north.boundingBox()).width;
  await f.locator('cws-resource-lists [data-id="AHMED"]').dragTo(north,{targetPosition:{x:width*.62,y:20}});
  await expect.poll(()=>page.evaluate(()=>CWS.getState().planningAssignments.length)).toBe(7);await expect(f.getByTestId('dp-assignment-dialog')).toHaveCount(0);
  const unknown=await page.evaluate(id=>CWS.getState().planningAssignments.find(row=>!['N01','N02','N03','Z01','Z02',id].includes(row.id)),first.id);expect(unknown).toMatchObject({hours:null,startTime:'',endTime:'',employeeIds:['AHMED']});
  await f.locator('#cpRoot').evaluate((_,id)=>CWS_DayPlanningBoard.setSelectedIds([id]),unknown.id);
  for(const [lens,groups]of [['people',['people']],['work',['project','activity']]]){
    await set(f,{lens,groups});const card=f.locator('.dp-block[data-assignment-ids*="'+unknown.id+'"],.dp-dated [data-assignment-ids*="'+unknown.id+'"]').first();await expect(card).toBeVisible();expect(JSON.parse(await card.getAttribute('data-assignment-ids'))).toContain(unknown.id);
    expect(await f.locator('#cpRoot').evaluate(()=>CWS_DayPlanningBoard.getSelectedIds())).toEqual([unknown.id]);expect(await page.evaluate(id=>CWS.getState().planningAssignments.filter(row=>row.id===id),unknown.id)).toEqual([unknown]);
  }
  await set(f,{layout:'table',columns:['activity','date','hours']});const row=f.locator('tr[data-assignment-id="'+unknown.id+'"]');await expect(row).toContainText('Uren niet ingesteld');await row.locator('[data-action=edit-assignment]').click();const d=f.getByTestId('dp-assignment-dialog');await expect(d.locator('[name=hours]')).toHaveValue('');await d.locator('[name=title]').fill('Onbekende uren blijven leeg');await d.getByTestId('dp-save').click();await expect(d).toHaveCount(0);
  await page.reload();await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');expect(await page.evaluate(id=>CWS.getState().planningAssignments.find(row=>row.id===id).hours,unknown.id)).toBeNull();
  expect(await page.evaluate(()=>CWS.gantt.dailyFacts(CWS.getState()).reduce((sum,row)=>sum+row.hours,0))).toBe(requiredBefore);
});
test('A02 a project drop across the roster lunch keeps its visible one-hour clock interval and only reserves the productive half-hour',async({page,context,request,baseURL})=>{
  await page.setViewportSize({width:1680,height:1200});const {f}=await open({page,context,request,baseURL}),before=await page.evaluate(()=>({rows:CWS.getState().planningAssignments,required:CWS.gantt.dailyFacts(CWS.getState()).reduce((sum,row)=>sum+row.hours,0)}));
  await set(f,{date:'2026-12-08',lens:'people',groups:['people'],scale:'detail',layout:'board',timeAxis:'top',defaultDuration:60,departmentId:'PR'});await expect(f.locator('[data-dp=defaultDuration]')).toHaveValue('60');
  const track=f.locator('.dp-track[data-resource-id=JAN]').first();await track.scrollIntoViewIfNeeded();const width=(await track.boundingBox()).width;
  // This detail view spans06:00–18:00.11:30–12:30 crosses the fixed12:00–12:30 lunch.
  const project=f.locator('cws-resource-lists [data-id="P-26041"]'),preview=f.locator('.dp-drag-preview');
  await project.hover();
  const box=await track.boundingBox(),x=box.x+width*330/720,y=box.y+20;
  await page.mouse.down();await page.mouse.move(x,y,{steps:16});await page.mouse.move(x+1,y);
  await expect(preview).toBeVisible();
  for(const label of ['Hal Noord','Jan','11:30–12:30','Ingepland 0,5 mensuren','Pauze 0,5 mensuren'])await expect(preview).toContainText(label);
  expect(await page.evaluate(()=>CWS.getState().planningAssignments)).toEqual(before.rows);
  await page.mouse.up();await expect(preview).toBeHidden();
  await expect.poll(()=>page.evaluate(()=>CWS.getState().planningAssignments.length)).toBe(6);await expect(f.getByTestId('dp-assignment-dialog')).toHaveCount(0);
  const booking=await page.evaluate(()=>CWS.getState().planningAssignments.find(row=>!['N01','N02','N03','Z01','Z02'].includes(row.id)));expect(booking).toMatchObject({projectId:'P-26041',date:'2026-12-08',startTime:'11:30',endTime:'12:30',hours:0.5,employeeIds:['JAN'],demandMode:'reservation'});
  for(const original of before.rows)expect(await page.evaluate(id=>CWS.getState().planningAssignments.find(row=>row.id===id),original.id)).toEqual(original);
  expect(await page.evaluate(()=>CWS.gantt.dailyFacts(CWS.getState()).reduce((sum,row)=>sum+row.hours,0))).toBe(before.required);expect(await page.evaluate(()=>CWS.persistNow('A02-clock-lunch-proof'))).toBe(true);
  await page.reload();await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');expect(await page.evaluate(id=>CWS.getState().planningAssignments.find(row=>row.id===id),booking.id)).toEqual(booking);
});
test('A07 explicit project transfer previews the detached task and preserves the original need and unrelated bookings',async({page,context,request,baseURL})=>{
  const {f}=await open({page,context,request,baseURL});const before=await page.evaluate(()=>CWS.getState().planningAssignments);
  await f.locator('#cpRoot').evaluate(()=>CWS_DayPlanningDialogs.openTransfer(['N03'],'P-26042'));const d=f.getByTestId('dp-transfer');
  await expect(d).toContainText('De oorspronkelijke behoefte blijft behouden');await expect(d.locator('[data-transfer-preview]')).toContainText('Hal Zuid');
  await transferAndReopen(page,f,()=>d.getByTestId('dp-transfer-save').click());await expect(d).toHaveCount(0);
  const after=await page.evaluate(()=>CWS.getState().planningAssignments),moved=after.find(row=>row.id==='N03');expect(moved).toMatchObject({projectId:'P-26042',ganttTaskId:'',demandMode:'reservation',hours:1,employeeIds:['JAN'],startTime:'13:00'});
  for(const record of before.filter(row=>row.id!=='N03'))expect(after.find(row=>row.id===record.id)).toEqual(record);
  const kept=after.find(row=>row.id!=='N03'&&row.sourceAssignmentId===before.find(row=>row.id==='N03').sourceAssignmentId);expect(kept).toMatchObject({projectId:'P-26041',hours:1,employeeIds:[],startTime:'',endTime:''});
});
test('A08 one unauthorized department booking prevents a selected three-booking copy in the UI and rejects the whole canonical API batch',async({page,context,request,browser,baseURL})=>{
  const {company}=await open({page,context,request,baseURL},state=>{const protectedRow=state.planningAssignments.find(row=>row.id==='Z02');protectedRow.departmentId='ENG';protectedRow.ganttTaskId='';protectedRow.hoursSource='manual-assignment';for(const key of ['sourceAssignmentId','sourceDate','sourceDepartmentId','sourceProjectId','sourceTaskId','sourceHours'])delete protectedRow[key];return state;});
  const email='copy-scope-'+crypto.randomUUID()+'@example.test',member=await request.put('/api/users',{headers:auth(baseURL,company.id),data:{email,displayName:'PR planner',role:'afdelingsplanner',departmentIds:['PR'],active:true}});expect(member.ok(),await member.text()).toBe(true);
  const planner=await browser.newContext({baseURL,viewport:{width:1680,height:1400},extraHTTPHeaders:{'X-CWS-Local-User-Email':email}});const scoped={...auth(baseURL,company.id),'X-CWS-Local-User-Email':email};
  try{
    const selected=await planner.request.post('/api/companies',{headers:{...auth(baseURL),'X-CWS-Local-User-Email':email},data:{action:'select',companyId:company.id}});expect(selected.ok(),await selected.text()).toBe(true);const p=await planner.newPage();await p.goto('/index.html?app=capaciteit-dagplanning');await expect(p.locator('body')).toHaveAttribute('data-cws-ready','true');const f=p.frameLocator('#appFrame');await expect(f.getByTestId('dayplanning-board')).toHaveAttribute('data-ready','true');
    await set(f,{layout:'table',date:DAYPLANNING_DATE,lens:'work',departmentId:'',projectId:'',query:'',columns:['activity','department','time']});for(const id of ['N03','Z01','Z02'])await f.locator('tr[data-assignment-id="'+id+'"] [data-select-id]').check();expect((await f.locator('#cpRoot').evaluate(()=>CWS_DayPlanningBoard.getSelectedIds())).sort()).toEqual(['N03','Z01','Z02']);
    await set(f,{layout:'board',scale:'detail',groups:['project','activity'],timeAxis:'top'});expect(await p.evaluate(()=>CWS.persistNow('copy-scope-preflight'))).toBe(true);
    const read=await request.get('/api/state?payload=raw-state',{headers:auth(baseURL,company.id)}),before=await read.json(),version=Number(read.headers()['x-cws-version']);let puts=0;p.on('request',r=>{if(r.method()==='PUT'&&new URL(r.url()).pathname==='/api/state')puts++;});
    const block=f.locator('.dp-block[data-assignment-id=N03]').first();await block.scrollIntoViewIfNeeded();const box=await block.boundingBox(),step=await block.evaluate(node=>node.closest('.dp-track').getBoundingClientRect().width/12);await p.keyboard.down('Control');try{await p.mouse.move(box.x+box.width/2,box.y+box.height/2);await p.mouse.down();await p.mouse.move(box.x+box.width/2+step,box.y+box.height/2,{steps:12});await p.mouse.up();}finally{await p.keyboard.up('Control');}
    await expect(f.locator('.dp-notice.is-error')).toContainText('Geen bewerkrechten voor alle geselecteerde inzetten. Pas de selectie aan.');
    await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));expect(puts).toBe(0);expect(await p.evaluate(()=>CWS.getState().planningAssignments)).toEqual(before.planningAssignments);
    const copies=await f.locator('#cpRoot').evaluate(()=>['N03','Z01','Z02'].map(id=>CWS_DayPlanningDialogs.copyWork(parent.CWS.getState().planningAssignments.find(row=>row.id===id),'2026-12-08','A08-COPY-'+id)));const next=structuredClone(before);next.planningAssignments.push(...copies);
    const denied=await planner.request.put('/api/state',{headers:scoped,data:{state:next,baseVersion:version}});expect(denied.status(),await denied.text()).toBe(403);expect((await denied.json()).code).toBe('DEPARTMENT_SCOPE_FORBIDDEN');const after=await request.get('/api/state?payload=raw-state',{headers:auth(baseURL,company.id)});expect(Number(after.headers()['x-cws-version'])).toBe(version);expect((await after.json()).planningAssignments).toEqual(before.planningAssignments);
  }finally{await planner.close();}
});
test('A32 work stock sharing freezes the filtered work item and its public columns into a named recipient revision',async({page,context,request,browser,baseURL})=>{
  const {f}=await open({page,context,request,baseURL},state=>{state.projects.byId['P-26041'].planWork={version:1,byId:{'W:R10':{loose:true,title:'R10 werkitem',hours:null,workStatus:'Open',action:'Afdrukken na akkoord',ownerIds:['JAN'],resourceIds:['JAN']}}};return state;});
  await set(f,{layout:'work-stock',departmentId:'',query:'R10 werkitem',workColumnOrder:['title','action','hours'],workHiddenColumns:['owners','workStatus','assignedHours','remainingHours','planningStatus']});const before=await business(page);
  await f.locator('[data-action=publish-board]').click();const manager=f.locator('dialog.pb-revisions'),publish=manager.locator('form').first();await expect(manager).toBeVisible();await expect(publish.locator('[name=scope]')).toHaveValue('visible');
  await publish.getByRole('textbox',{name:/Ontvangers/}).fill('r10-recipient@example.test');await publish.getByRole('button',{name:'Delen en revisie maken',exact:true}).click();await expect(manager.getByRole('status')).toContainText('R01');const link=await manager.getByRole('link',{name:'Persoonlijke link',exact:true}).getAttribute('href');
  const guest=await browser.newContext({baseURL,extraHTTPHeaders:{'X-CWS-Local-User-Email':'r10-recipient@example.test'}});try{const recipient=await guest.newPage();await recipient.goto(link);await expect(recipient.getByRole('table')).toContainText('R10 werkitem');await expect(recipient.getByRole('table')).toContainText('Afdrukken na akkoord');await expect(recipient.getByRole('table')).not.toContainText('Hal Zuid');await expect(recipient.getByRole('table')).not.toContainText('Behandelaar');expect(await business(page)).toBe(before);}finally{await guest.close();}
});
test('A32/A46 stock and filtered sequence publish separate named selections and ordered PDFs with recipient isolation and independent revocation',async({page,context,request,browser,baseURL})=>{
  const {f}=await open({page,context,request,baseURL},state=>{
    state.projects.byId['P-26041'].planWork={version:1,byId:{'W:ALPHA':{loose:true,title:'Engineering beoordeling A46',hours:null,workStatus:'Open',action:'Openbare actie A46',ownerIds:['PIET'],resourceIds:['JAN']}}};
    state.projects.byId['P-26042'].planWork={version:1,byId:{
      'W:BETA1':{loose:true,title:'Montage later A46',hours:12,workStatus:'Open',action:'Interne actie A46',ownerIds:['PIET'],resourceIds:['JAN'],rankByResource:{JAN:20}},
      'W:BETA2':{loose:true,title:'Montage eerst A46',hours:null,workStatus:'Open',action:'Interne actie A46',ownerIds:['PIET'],resourceIds:['JAN'],rankByResource:{JAN:10}},
      'W:HIDDEN':{loose:true,title:'Montage verborgen ploegwerk A46',hours:99,ownerIds:['PIET'],resourceIds:['PIET']}
    }};return state;
  });const before=await business(page);
  const publishSelection=async email=>{
    await f.locator('[data-action=publish-board]').click();const manager=f.locator('dialog.pb-revisions'),form=manager.locator('form').first();
    await expect(form.locator('[name=scope]')).toHaveValue('visible');await expect(form.getByLabel('Persoonlijke link per e-mail versturen',{exact:true})).not.toBeChecked();
    await form.getByRole('textbox',{name:/Ontvangers/}).fill(email);await form.getByRole('button',{name:'Delen en revisie maken',exact:true}).click();await expect(manager.getByRole('status')).toContainText('R01');
    return {manager,link:await manager.getByRole('link',{name:'Persoonlijke link',exact:true}).getAttribute('href')};
  };
  await set(f,{layout:'work-stock',projectId:'P-26041',departmentId:'',query:'Engineering beoordeling A46',resourceId:'',resourceType:'',workColumnOrder:['title','action','hours'],workHiddenColumns:['owners','workStatus','assignedHours','remainingHours','planningStatus']});
  const alpha=await publishSelection('alpha-a46@example.test');await alpha.manager.getByRole('button',{name:'Sluiten',exact:true}).first().click();
  await set(f,{layout:'work-sequence',projectId:'P-26042',query:'Montage',resourceId:'JAN',resourceType:'employee',workColumnOrder:['title','hours'],workHiddenColumns:['owners','workStatus','action','assignedHours','remainingHours','planningStatus']});
  await expect(f.locator('[data-work-resource=JAN] [data-work-row]')).toHaveCount(2);
  expect(await f.locator('#cpRoot').evaluate(()=>CWSPlanboardWork.exportRows().items.map(row=>row.id).sort())).toEqual(['W:BETA1','W:BETA2']);
  const beta=await publishSelection('beta-a46@example.test');expect(beta.link).not.toBe(alpha.link);
  const a=await browser.newContext({baseURL,extraHTTPHeaders:{'X-CWS-Local-User-Email':'alpha-a46@example.test'}}),b=await browser.newContext({baseURL,extraHTTPHeaders:{'X-CWS-Local-User-Email':'beta-a46@example.test'}});
  try{
    const pa=await a.newPage(),pb=await b.newPage();await pa.goto(alpha.link);await pb.goto(beta.link);
    await expect(pa.getByRole('table')).toHaveAttribute('aria-label',/^Werkvoorraad/);await expect(pa.getByRole('table')).toContainText('Engineering beoordeling A46');await expect(pa.getByRole('table')).toContainText('Openbare actie A46');await expect(pa.getByRole('table')).not.toContainText('Montage');
    await expect(pb.getByRole('table')).toHaveAttribute('aria-label',/^Volgorde/);await expect(pb.getByRole('table')).toContainText('Jan');const rows=pb.getByRole('table').locator('tbody tr');await expect(rows).toHaveCount(2);await expect(rows.nth(0)).toContainText('Montage eerst A46');await expect(rows.nth(1)).toContainText('Montage later A46');
    for(const privateValue of ['Montage verborgen ploegwerk A46','Interne actie A46','Piet','Engineering beoordeling A46'])await expect(pb.getByRole('table')).not.toContainText(privateValue);
    const pdfA=await pa.getByRole('link',{name:/PDF/i}).getAttribute('href'),pdfB=await pb.getByRole('link',{name:/PDF/i}).getAttribute('href');
    const bytesA=await (await a.request.get(pdfA)).body(),bytesB=await (await b.request.get(pdfB)).body();const textA=cwsPdfText(bytesA),textB=cwsPdfText(bytesB);
    expect(textA).toContain('Engineering beoordeling A46');expect(textA).not.toContain('Montage');expect(textB).toContain('Jan');expect(textB.indexOf('Montage eerst A46')).toBeGreaterThanOrEqual(0);expect(textB.indexOf('Montage later A46')).toBeGreaterThan(textB.indexOf('Montage eerst A46'));for(const privateValue of ['Montage verborgen ploegwerk A46','Interne actie A46','Piet','Engineering beoordeling A46'])expect(textB).not.toContain(privateValue);
    expect((await a.request.get(pdfB)).status()).toBe(404);expect((await b.request.get(pdfA)).status()).toBe(404);
    const wrong=new URL(beta.link,baseURL);await pa.goto(wrong.href);await expect(pa.getByRole('table')).toHaveCount(0);
    page.once('dialog',dialog=>dialog.accept());await beta.manager.getByRole('button',{name:'Link intrekken',exact:true}).click();await expect(beta.manager).toContainText('Ingetrokken');
    expect((await b.request.get(pdfB)).status()).toBe(404);const retained=await a.request.get(pdfA);expect(retained.ok()).toBe(true);expect(Buffer.compare(await retained.body(),bytesA)).toBe(0);expect(await business(page)).toBe(before);
  }finally{await a.close();await b.close();}
});
test('A12 a series edits one occurrence or only its future scope and removes that scope without changing the source or its exception',async({page,context,request,baseURL})=>{
  const {f}=await open({page,context,request,baseURL},state=>{const job=state.planningAssignments.find(row=>row.id==='N03');for(const key of ['sourceAssignmentId','sourceDate','sourceProjectId','sourceTaskId','sourceDepartmentId','sourceHours'])delete job[key];job.ganttTaskId='';job.date='2027-01-04';job.hoursSource='manual-assignment';state.ui.departmentPlanningDate=job.date;state.ui.dayPlanningBoard.date=job.date;return state;});
  const source=await page.evaluate(()=>CWS.getState().planningAssignments.find(row=>row.id==='N03'));
  await f.locator('#cpRoot').evaluate(()=>CWS_DayPlanningDialogs.openSeries(['N03']));let d=f.getByTestId('dp-series');await d.locator('[name=count]').fill('3');await expect(d.locator('[data-series-preview]')).toContainText('2027-01-25');await d.getByTestId('dp-series-save').click();await expect(d).toHaveCount(0);
  const series=await page.evaluate(()=>CWS.getState().planningAssignments.filter(row=>row.seriesId).sort((a,b)=>a.seriesIndex-b.seriesIndex));expect(series).toHaveLength(3);
  await f.locator('#cpRoot').evaluate((_,id)=>CWS_DayPlanningDialogs.openAssignment({assignmentId:id}),series[0].id);d=f.getByTestId('dp-assignment-dialog');await d.locator('[name=title]').fill('Eigen uitzondering');await d.getByTestId('dp-save').click();await expect(d).toHaveCount(0);
  await set(f,{layout:'board',lens:'work',groups:['project','activity'],scale:'day',periodDays:7,date:series[0].date,timeAxis:'top',query:'Eigen uitzondering'});
  const occurrence=f.locator('.dp-block[data-assignment-id="'+series[0].id+'"]').first();await occurrence.scrollIntoViewIfNeeded();const box=await occurrence.boundingBox(),step=await occurrence.evaluate(node=>node.closest('.dp-track').getBoundingClientRect().width/7),x=box.x+box.width/2,y=box.y+box.height/2;
  await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x+step,y,{steps:12});await page.mouse.up();
  const movedDate=new Date(Date.parse(series[0].date+'T12:00:00Z')+86400000).toISOString().slice(0,10);
  await expect.poll(()=>page.evaluate(id=>CWS.getState().planningAssignments.find(row=>row.id===id).date,series[0].id)).toBe(movedDate);
  const exception=await page.evaluate(id=>CWS.getState().planningAssignments.find(row=>row.id===id),series[0].id);expect(exception.seriesException).toBe(true);await set(f,{query:''});
  await f.locator('#cpRoot').evaluate((_,id)=>CWS_DayPlanningDialogs.openAssignment({assignmentId:id}),series[1].id);d=f.getByTestId('dp-assignment-dialog');await d.locator('[name=seriesScope]').selectOption('future');await d.locator('[name=title]').fill('Nieuwe toekomst');await expect(d.locator('[data-series-scope-preview]')).toContainText('2027-01-25');await d.getByTestId('dp-save').click();await expect(d).toHaveCount(0);
  let after=await page.evaluate(()=>CWS.getState().planningAssignments.filter(row=>row.seriesId).sort((a,b)=>a.seriesIndex-b.seriesIndex));expect(after.map(row=>row.title)).toEqual(['Eigen uitzondering','Nieuwe toekomst','Nieuwe toekomst']);expect(after[0]).toEqual(exception);
  await f.locator('#cpRoot').evaluate((_,id)=>CWS_DayPlanningDialogs.openAssignment({assignmentId:id}),series[1].id);d=f.getByTestId('dp-assignment-dialog');await d.locator('[name=seriesScope]').selectOption('future');await d.locator('[name=seriesAction]').selectOption('remove');await d.getByTestId('dp-save').click();
  const popup=page.getByRole('alertdialog',{name:'Uit dagplanning halen',exact:true});
  await expect(popup.locator('#cws-delete-name')).toHaveText(/Nieuwe toekomst.*2027-01-18.*Nieuwe toekomst.*2027-01-25/s);
  await popup.locator('[data-delete-cancel]').click();
  await expect(d).toBeVisible();
  expect(await page.evaluate(()=>CWS.getState().planningAssignments.filter(row=>row.seriesId).sort((a,b)=>a.seriesIndex-b.seriesIndex))).toEqual(after);
  await d.getByTestId('dp-save').click();
  await popup.locator('[data-delete-confirm]').click();
  await expect(d).toHaveCount(0);
  after=await page.evaluate(()=>CWS.getState().planningAssignments.filter(row=>row.seriesId));expect(after).toHaveLength(1);expect(after[0].id).toBe(series[0].id);expect(await page.evaluate(()=>CWS.getState().planningAssignments.find(row=>row.id==='N03'))).toEqual(source);
});
async function physicalMove(page,source,target){
  await source.scrollIntoViewIfNeeded();const a=await source.boundingBox(),b=await target.boundingBox();const x=a.x+Math.min(25,a.width/2),y=a.y+a.height/2;
  await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x,b.y+Math.min(b.height/2,30),{steps:16});await page.mouse.up();
}
test('A06 project-axis drag moves only the chosen employee occurrence and preserves the other employee and machine',async({page,context,request,baseURL})=>{
  await page.setViewportSize({width:1680,height:1400});const {f}=await open({page,context,request,baseURL}),before=await page.evaluate(()=>CWS.getState().planningAssignments);
  await set(f,{groups:['project','people','activity'],layout:'board',lens:'work'});
  const source=f.locator('.dp-block[data-assignment-id=N01][data-source-resource=JAN]').last(),target=f.locator('.dp-track[data-project-id="P-26042"]').first();
  await transferAndReopen(page,f,()=>physicalMove(page,source,target));await expect.poll(()=>page.evaluate(()=>CWS.getState().planningAssignments.filter(row=>row.projectId==='P-26042'&&row.employeeIds.includes('JAN')).length)).toBe(1);
  const after=await page.evaluate(()=>CWS.getState().planningAssignments),original=after.find(row=>row.id==='N01'),moved=after.find(row=>row.projectId==='P-26042'&&row.employeeIds.includes('JAN'));
  expect(original).toMatchObject({projectId:'P-26041',employeeIds:['PIET'],hours:4});expect(original.resourceBookings).toEqual(before.find(row=>row.id==='N01').resourceBookings);
  expect(moved).toMatchObject({employeeIds:['JAN'],resourceBookings:[],hours:2,demandMode:'reservation',ganttTaskId:''});expect(moved.id).not.toBe('N01');await expect.poll(()=>f.locator('#cpRoot').evaluate(()=>CWS_DayPlanningBoard.getSelectedIds())).toEqual([moved.id]);
  for(const record of before.filter(row=>row.id!=='N01'))expect(after.find(row=>row.id===record.id)).toEqual(record);await expect(f.getByTestId('dp-assignment-dialog')).toHaveCount(0);
});
test('A28 a machine occurrence cannot silently change into a vehicle during a resource-axis drag',async({page,context,request,baseURL})=>{
  await page.setViewportSize({width:1680,height:1400});const {f}=await open({page,context,request,baseURL}),before=await business(page);
  await set(f,{lens:'resources',groups:['resources'],layout:'board'});await physicalMove(page,f.locator('.dp-block[data-assignment-id=N01][data-source-resource=LB1]').last(),f.locator('.dp-track[data-resource-id=BUS]').first());
  await expect(f.locator('.dp-notice.is-error')).toContainText('hetzelfde type');expect(await business(page)).toBe(before);
});
test('A05 deliberate overbooking requires an explicit reason, persists its actor warning and never overrides a calendar absence',async({page,context,request,baseURL})=>{
  const {f}=await open({page,context,request,baseURL}),before=await business(page);
  await f.locator('#cpRoot').evaluate(()=>CWS_DayPlanningDialogs.openAssignment({assignmentId:'N03'}));let d=f.getByTestId('dp-assignment-dialog');
  await d.locator('[name=startTime]').fill('09:30');await d.locator('[name=endTime]').fill('10:30');await d.locator('[name=endTime]').dispatchEvent('input');
  await d.getByTestId('dp-save').click();await expect(d.getByTestId('dp-dialog-errors')).toContainText('gelijktijdige inzet 2 overschrijdt beschikbaar 1');expect(await business(page)).toBe(before);
  await expect(d.getByTestId('dp-acknowledge-overbooking')).toBeVisible();await d.getByTestId('dp-acknowledge-overbooking').click();await expect(d.getByTestId('dp-dialog-errors')).toContainText('Vul de reden');expect(await business(page)).toBe(before);
  await d.locator('[name=overbookingReason]').fill('Twee korte controles bewust gecombineerd');await d.getByTestId('dp-acknowledge-overbooking').click();
  await expect.poll(()=>page.evaluate(()=>window.CWS?.getState?.().planningAssignments?.find(row=>row.id==='N03')?.overbooking?.reason).catch(()=>null)).toBe('Twee korte controles bewust gecombineerd');
  const saved=await page.evaluate(()=>CWS.getState().planningAssignments.find(row=>row.id==='N03'));expect(saved.overbooking.actor).toBe(ADMIN);expect(saved.startTime).toBe('09:30');
  await f.locator('#cpRoot').evaluate(()=>CWS_DayPlanningDialogs.openAssignment({assignmentId:'N03'}));d=f.getByTestId('dp-assignment-dialog');await expect(d.locator('[data-overbooking-warning]')).toContainText(ADMIN);await expect(d.locator('[data-overbooking-warning]')).toContainText('Twee korte controles');
  await d.locator('[data-employee-id=JAN]').uncheck();await d.locator('[data-employee-id=MARK]').check();await expect(d.getByTestId('dp-assignment-preview')).toContainText('niet beschikbaar');await expect(d.getByTestId('dp-acknowledge-overbooking')).toBeHidden();
  await d.getByTestId('dp-save').click();await expect(d).toBeVisible();expect(await page.evaluate(()=>CWS.getState().planningAssignments.find(row=>row.id==='N03').employeeIds)).toEqual(['JAN']);
});
test('A04 A22 A34 team bookings capture their identity, count people and machine separately, survive team archive and show the exact 48 lens/type/period/axis variants',async({page,context,request,baseURL})=>{
  test.setTimeout(120000);await page.setViewportSize({width:1680,height:1100});
  const {f}=await open({page,context,request,baseURL},state=>{
    state.settings.datasets.teams={order:['CREW'],byId:{CREW:{id:'CREW',name:'Ploeg Noord',active:true,employeeIds:['JAN','PIET'],resourceBookings:[{resourceId:'LB1',quantity:1}]}}};
    const equipment={...state.resources.byId.LB1,id:'LIFT',name:'Montagelift',type:'equipment'};state.resources.order.push('LIFT');state.resources.byId.LIFT=equipment;
    state.settings.planningCalendars={resources:Object.fromEntries(['JAN','PIET','LB1','LIFT'].map(id=>[id,{weekly:{},intervals:[],rules:[{id:'FRIDAY',start:'2026-12-11',end:'2026-12-11',mode:'interval',intervals:[{start:'07:00',end:'15:00'}],label:'Acht klokuren'}]}])),departments:{}};
    const row=state.planningAssignments.find(row=>row.id==='N03');Object.assign(row,{date:'2026-12-11',startTime:'07:00',endTime:'15:00',hours:40,requiredPeople:2,employeeIds:[],resourceBookings:[{resourceId:'LIFT',quantity:1}],sourceDate:'2026-12-11',sourceHours:40,sourceAssignmentId:'gantt_2026-12-11_PR_P-26041_T-N03'});
    const model=state.ganttV2.byProject['P-26041'],task=model.rows.find(row=>row.id==='T-N03');Object.assign(task,{hours:40,manualHours:40,dailyHoursOverrides:{'2026-12-11':40}});model.sched['T-N03']={start:'2026-12-11',end:'2026-12-11',explicitRange:true};return state;
  });
  const masterNeed=await page.evaluate(()=>CWS.getState().ganttV2.byProject['P-26041'].rows.find(row=>row.id==='T-N03').hours);
  await f.locator('#cpRoot').evaluate(()=>CWS_DayPlanningDialogs.openAssignment({assignmentId:'N03'}));let d=f.getByTestId('dp-assignment-dialog');await d.locator('[name=crew]').selectOption('CREW');await expect(d.locator('[data-team-snapshot=CREW]')).toContainText('Ploeg Noord');await d.getByTestId('dp-save').click();await expect(d).toHaveCount(0);
  const capture=await page.evaluate(()=>{const row=CWS.getState().planningAssignments.find(row=>row.id==='N03'),frame=document.getElementById('appFrame').contentWindow;return {row,metrics:frame.CWS_DayPlanningModel.metrics(CWS.getState(),[row])};});expect(capture.row.teamIds).toEqual(['CREW']);expect(capture.row.teamSnapshots[0]).toMatchObject({version:1,teamId:'CREW',name:'Ploeg Noord',employeeIds:['JAN','PIET'],resourceBookings:[{resourceId:'LB1',quantity:1}]});expect(capture.metrics).toMatchObject({requiredHours:40,assignedHours:16,unassignedHours:24,machineHours:8});expect(masterNeed).toBe(40);
  const before=await business(page);await f.locator('#cpRoot').evaluate(()=>CWS_DayPlanningBoard.setSelectedIds(['N03']));let variants=0;
  for(const lens of ['work','resources'])for(const scale of ['detail','week','month'])for(const resourceType of ['employee','team','machine','equipment'])for(const timeAxis of ['top','left']){
    const groups=lens==='work'?['project','activity']:resourceType==='team'?['teams']:resourceType==='employee'?['people']:['resources'];
    await set(f,{date:'2026-12-11',layout:'board',lens,scale,groups,resourceType,resourceId:'',timeAxis,departmentId:'PR',mobilePresentation:'planning'});await expect(f.locator('.dp-timeline')).toHaveAttribute('data-time-axis',timeAxis);
    const ids=await f.locator('.dp-timeline .dp-block').evaluateAll(nodes=>nodes.flatMap(node=>JSON.parse(node.dataset.assignmentIds)));expect(ids).toContain('N03');
    if(lens==='resources')await expect(f.locator('.dp-row-label svg[data-planboard-icon="'+resourceType+'"]').first()).toBeVisible();
    expect(await f.locator('#cpRoot').evaluate(()=>CWS_DayPlanningBoard.getSelectedIds())).toEqual(['N03']);variants++;
  }
  expect(variants).toBe(48);expect(await business(page)).toBe(before);
  await page.evaluate(async()=>{CWS.mutate('test_team_archive',{},state=>{const team=state.settings.datasets.teams.byId.CREW;team.name='Andere actuele naam';team.employeeIds=['AHMED'];team.active=false;return state;});if(!await CWS.persistNow('test_team_archive'))throw Error('archive not saved');});
  await page.reload();await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');await set(f,{date:'2026-12-11',layout:'board',lens:'resources',groups:['teams'],resourceType:'team',timeAxis:'top'});await expect(f.locator('.dp-row-label')).toContainText('Ploeg Noord');await expect(f.locator('.dp-row-label')).not.toContainText('Andere actuele naam');
  const archived=await page.evaluate(()=>CWS.getState().planningAssignments.find(row=>row.id==='N03'));expect(archived).toEqual(capture.row);expect(await page.evaluate(()=>CWS.getState().ganttV2.byProject['P-26041'].rows.find(row=>row.id==='T-N03').hours)).toBe(40);
  await set(f,{timeAxis:'left',columns:['project','activity','people','teams','resources','hours']});await f.locator('[data-print-current]').click();const print=f.frameLocator('#cwsPrintPreview');await expect(print.locator('body')).toContainText('Ploeg Noord');await expect(print.locator('body')).not.toContainText('Andere actuele naam');await expect(print.locator('[data-print-row=N03]')).not.toHaveCount(0);
});
test('A33 semantic resource and new action SVG icons retain accessible translated labels and customer names in three languages',async({page,context,request,baseURL})=>{
  test.setTimeout(90000);const {f}=await open({page,context,request,baseURL},state=>{state.settings.datasets.teams={order:['CREW'],byId:{CREW:{id:'CREW',name:'Opslaan',active:true,employeeIds:['JAN','PIET'],resourceBookings:[{resourceId:'LB1',quantity:1}]}}};const row=state.planningAssignments.find(row=>row.id==='N03');row.teamIds=['CREW'];row.teamSnapshots=[{version:1,teamId:'CREW',name:'Opslaan',employeeIds:['JAN','PIET'],resourceBookings:[{resourceId:'LB1',quantity:1}]}];row.employeeIds=['JAN','PIET'];row.resourceBookings=[{resourceId:'LB1',quantity:1},{resourceId:'LIFT',quantity:1}];state.resources.order.push('LIFT');state.resources.byId.LIFT={...state.resources.byId.LB1,id:'LIFT',name:'Materieel Noord',type:'equipment'};return state;});
  const before=await business(page),shapes={};
  for(const language of ['nl','en','de']){
    await page.goto('/index.html?app=capaciteit-dagplanning&lang='+language);await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');await expect(f.locator('html')).toHaveAttribute('lang',language);
    for(const [type,groups]of [['employee',['people']],['team',['teams']],['machine',['resources']],['equipment',['resources']]]){
      await set(f,{layout:'board',date:DAYPLANNING_DATE,lens:'resources',resourceType:type,groups,mobilePresentation:'planning'});const symbol=f.locator('.dp-row-label [data-planboard-icon="'+type+'"]').first();await expect(symbol).toBeVisible();await expect(symbol).toHaveAttribute('aria-hidden','true');const markup=await symbol.innerHTML();if(shapes[type])expect(markup).toBe(shapes[type]);else shapes[type]=markup;
      if(type==='team')await expect(f.locator('.dp-row-label')).toContainText('Opslaan');
    }
    await openPlanboardMore(f);
    for(const action of ['manage-views','save-view','publish-board','my-planning','smart-import','print']){const button=f.locator('.dp-header [data-action="'+action+'"]').first();await expect(button).toBeVisible();await expect(button.locator('svg')).toHaveAttribute('aria-hidden','true');expect((await button.getAttribute('aria-label'))||await button.innerText()).toMatch(/[A-Za-zÀ-ž]{2}/);}
    for(const layout of ['table','classic','calendar','work-stock','work-sequence']){await set(f,{layout,lens:'work',resourceType:'',groups:['project','activity']});await expect(f.locator('[data-planboard-icon=print]').first()).toBeVisible();}
    expect(await f.locator('body').evaluate(()=>CWSLocale.missing())).toEqual([]);
  }
  expect(shapes.employee).not.toBe(shapes.team);expect(shapes.machine).not.toBe(shapes.team);expect(await business(page)).toBe(before);
});
test('A35 the editor persists a typed crane need and shows the exact unstaffed half-day without double-counting the third employee',async({page,context,request,baseURL})=>{
  const {f}=await open({page,context,request,baseURL},state=>{
    state.settings.planningCalendars={resources:Object.fromEntries(['JAN','PIET','AHMED','LB1'].map(id=>[id,{weekly:{},intervals:[],rules:[{id:'FRIDAY',start:'2026-12-11',end:'2026-12-11',mode:'interval',intervals:[{start:'07:00',end:'15:00'}]}]}])),departments:{}};
    const need=state.planningAssignments.find(row=>row.id==='N03');Object.assign(need,{date:'2026-12-11',startTime:'07:00',endTime:'15:00',hours:40,requiredPeople:3,employeeIds:['JAN','PIET'],sourceDate:'2026-12-11',sourceHours:40,sourceAssignmentId:'gantt_2026-12-11_PR_P-26041_T-N03'});
    const model=state.ganttV2.byProject['P-26041'];Object.assign(model.rows.find(row=>row.id==='T-N03'),{hours:40,manualHours:40,dailyHoursOverrides:{'2026-12-11':40}});model.sched['T-N03']={start:'2026-12-11',end:'2026-12-11',explicitRange:true};
    state.planningAssignments.push({id:'PARTIAL',projectId:'P-26041',ganttTaskId:'T-N03',title:'Derde medewerker ochtend',departmentId:'PR',date:'2026-12-11',startTime:'07:00',endTime:'11:00',hours:4,requiredPeople:1,employeeIds:['AHMED'],resourceBookings:[],source:'manual',hoursSource:'manual-assignment',demandMode:'reservation',dayPlanningVersion:1,releaseStatus:'concept'});return state;
  });
  await f.locator('#cpRoot').evaluate(()=>CWS_DayPlanningDialogs.openAssignment({assignmentId:'N03'}));let d=f.getByTestId('dp-assignment-dialog');await d.locator('[data-add-resource-need]').click();await d.locator('[name=needResource]').selectOption('LB1');
  let coverage=d.locator('[data-staffing-coverage]');await expect(coverage).toContainText('07:00–11:00 · 3 / 3 / 0');await expect(coverage).toContainText('11:00–15:00 · 3 / 2 / 1');await expect(coverage).toContainText('Lasbank 1');await expect(coverage).toContainText('07:00–15:00 · 1 / 0 / 1');
  await d.getByTestId('dp-save').click();await expect(d).toHaveCount(0);await page.reload();await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');
  await f.locator('#cpRoot').evaluate(()=>CWS_DayPlanningDialogs.openAssignment({assignmentId:'N03'}));d=f.getByTestId('dp-assignment-dialog');await expect(d.locator('[name=needResource]')).toHaveValue('LB1');await expect(d.locator('[data-staffing-coverage]')).toContainText('11:00–15:00 · 3 / 2 / 1');await d.locator('[data-resource-id=LB1]').check();await expect(d.locator('[data-staffing-coverage]')).toContainText('07:00–15:00 · 1 / 1 / 0');await d.getByTestId('dp-save').click();await expect(d).toHaveCount(0);
  expect(await page.evaluate(()=>CWS.getState().ganttV2.byProject['P-26041'].rows.find(row=>row.id==='T-N03').hours)).toBe(40);expect(await page.evaluate(()=>CWS.getState().planningAssignments.find(row=>row.id==='PARTIAL').hours)).toBe(4);
});
test('A37 one work item keeps its identity through stock, resource sequence, a dated booking, actual capacity and a restricted immutable recipient PDF',async({page,context,request,browser,baseURL},testInfo)=>{
  const {f,company}=await open({page,context,request,baseURL},state=>{state.projects.byId['P-26041'].planWork={version:1,byId:{'W:CHAIN':{loose:true,title:'Ketentest R10',hours:40,workStatus:'Open',action:'Controle na akkoord',ownerIds:['JAN'],resourceIds:['JAN']}}};return state;});
  await set(f,{layout:'work-stock',departmentId:'',query:'Ketentest R10',resourceType:'',resourceId:'',date:'2026-12-14'});await expect(f.locator('[data-work-row="W:CHAIN"]')).toContainText('Ketentest R10');
  await f.locator('[data-dp=layout]').selectOption('work-sequence');const queued=f.locator('[data-work-resource=JAN] [data-work-row="W:CHAIN"]');await expect(queued).toHaveCount(1);expect(await page.evaluate(()=>CWS.getState().planningAssignments.some(row=>row.workItemId==='W:CHAIN'))).toBe(false);
  await queued.locator('[data-work-act=schedule]').click();const d=f.getByTestId('dp-assignment-dialog');await d.locator('[name=startTime]').fill('08:00');await d.locator('[name=endTime]').fill('12:00');await d.locator('[name=hours]').fill('4');await d.locator('[name=departmentId]').selectOption('PR');await d.getByTestId('dp-save').click();await expect(d).toHaveCount(0);const booking=await page.evaluate(()=>CWS.getState().planningAssignments.find(row=>row.workItemId==='W:CHAIN'));expect(booking).toMatchObject({projectId:'P-26041',workItemId:'W:CHAIN',date:'2026-12-14',hours:4,employeeIds:['JAN']});expect(await page.evaluate(()=>CWS.getState().projects.byId['P-26041'].planWork.byId['W:CHAIN'].hours)).toBe(40);
  await page.evaluate(()=>{sessionStorage.setItem('cws.capacity.r02',JSON.stringify({mode:'day',anchor:'2026-12-14',range:'custom',rangeStart:'2026-12-14',rangeEnd:'2026-12-14',customStart:'2026-12-14',customEnd:'2026-12-14',dept:'PR',status:'Ingepland',open:{'P-26041':true},showProjects:true,showHeatmap:true}));Router.loadApp('capaciteit');});await expect(page.locator('#appFrame')).toHaveAttribute('data-loaded-app','capaciteit');const cap=page.frameLocator('#appFrame');await expect(cap.locator('body')).toHaveAttribute('data-capacity-ready','true');await cap.locator('#periodPreset').selectOption('custom');await cap.locator('#periodStart').fill('2026-12-14');await cap.locator('#periodEnd').fill('2026-12-14');await cap.locator('#applyPeriodBtn').click();await expect(cap.locator('[data-row-id="project:P-26041"] [data-col="0"]')).toHaveText('4');expect(await cap.locator('body').evaluate(()=>CWS_CapacityR02.getModel().plannedTotal)).toBe(4);
  await page.evaluate(()=>Router.loadApp('capaciteit-dagplanning'));await expect(page.locator('#appFrame')).toHaveAttribute('data-loaded-app','capaciteit-dagplanning');await set(f,{layout:'board',scale:'detail',date:'2026-12-14',query:'Ketentest R10',departmentId:'PR',lens:'work',groups:['project','activity'],columns:['project','activity','date','time','hours']});await expect(f.locator('.dp-block[data-assignment-id="'+booking.id+'"]').first()).toBeVisible();
  await f.locator('[data-action=publish-board]').click();const manager=f.locator('dialog.pb-revisions'),publish=manager.locator('form').first();await publish.getByRole('textbox',{name:/Ontvangers/}).fill('chain-r10@example.test');await publish.getByRole('button',{name:'Delen en revisie maken',exact:true}).click();await expect(manager.getByRole('status')).toContainText('R01');const link=await manager.getByRole('link',{name:'Persoonlijke link',exact:true}).getAttribute('href');
  const guest=await browser.newContext({baseURL,extraHTTPHeaders:{'X-CWS-Local-User-Email':'chain-r10@example.test'}});try{const recipient=await guest.newPage();await recipient.goto(link);await expect(recipient.getByRole('table')).toContainText('Ketentest R10');await expect(recipient.getByRole('table')).not.toContainText('Hal Zuid');await expect(recipient.getByRole('table')).not.toContainText('Controle na akkoord');const pdfLink=await recipient.getByRole('link',{name:/PDF/i}).getAttribute('href'),pdf=await guest.request.get(pdfLink);expect(pdf.ok(),await pdf.text()).toBe(true);const bytes=await pdf.body();expect(bytes.subarray(0,5).toString()).toBe('%PDF-');const fs=await import('node:fs/promises'),path=testInfo.outputPath('chain-recipient.pdf');await fs.writeFile(path,bytes);const stdout=cwsPdfText(bytes);expect(stdout).toContain('Ketentest R10');expect(stdout).not.toContain('Hal Zuid');expect(stdout).not.toContain('Controle na akkoord');
    const denied=await request.get(pdfLink,{headers:{'X-CWS-Local-User-Email':'other-r10@example.test'}});expect(denied.status()).toBe(404);
    await page.evaluate(async()=>{CWS.mutate('chain-source-edit',{},state=>{state.projects.byId['P-26041'].planWork.byId['W:CHAIN'].title='Andere actuele naam';state.planningAssignments.find(row=>row.workItemId==='W:CHAIN').title='Andere actuele naam';return state;});await CWS.persistNow('chain-source-edit');});const oldPdf=await guest.request.get(pdfLink);expect(Buffer.compare(await oldPdf.body(),bytes)).toBe(0);
  }finally{await guest.close().catch(()=>{});}
  const response=await request.get('/api/state?payload=raw-state',{headers:auth(baseURL,company.id)}),saved=await response.json();expect(saved.planningAssignments.filter(row=>row.workItemId==='W:CHAIN')).toHaveLength(1);expect(saved.planningAssignments.find(row=>row.workItemId==='W:CHAIN').id).toBe(booking.id);expect(saved.projects.byId['P-26041'].planWork.byId['W:CHAIN'].hours).toBe(40);
});
test('A06 a project-axis team occurrence moves its captured people and machine together while independent equipment and source demand stay behind',async({page,context,request,baseURL})=>{
  await page.setViewportSize({width:1680,height:1200});const {f}=await open({page,context,request,baseURL},state=>{state.settings.datasets.teams={order:['CREW'],byId:{CREW:{id:'CREW',name:'Ploeg Noord',active:true,employeeIds:['JAN','PIET'],resourceBookings:[{resourceId:'LB1',quantity:1}]}}};const row=state.planningAssignments.find(row=>row.id==='N01');row.teamIds=['CREW'];row.teamSnapshots=[{version:1,teamId:'CREW',name:'Ploeg Noord',employeeIds:['JAN','PIET'],resourceBookings:[{resourceId:'LB1',quantity:1}]}];return state;}),before=await page.evaluate(()=>CWS.getState().planningAssignments);
  await set(f,{groups:['project','teams'],layout:'board',lens:'work',resourceType:'',resourceId:''});const source=f.locator('.dp-block[data-assignment-id=N01][data-source-kind=teams]').last(),target=f.locator('.dp-track[data-project-id="P-26042"]').first();await transferAndReopen(page,f,()=>physicalMove(page,source,target));
  await expect.poll(()=>page.evaluate(()=>CWS.getState().planningAssignments.filter(row=>row.projectId==='P-26042'&&row.teamIds?.includes('CREW')).length)).toBe(1);
  const after=await page.evaluate(()=>CWS.getState().planningAssignments),original=after.find(row=>row.id==='N01'),moved=after.find(row=>row.projectId==='P-26042'&&row.teamIds?.includes('CREW'));expect(original.employeeIds).toEqual([]);expect(original.teamIds).toEqual([]);expect(original.resourceBookings).toEqual([{resourceId:'KLEMMEN',quantity:4}]);expect(original.hours).toBe(4);expect(original.teamSnapshots).toEqual(before.find(row=>row.id==='N01').teamSnapshots);
  expect(moved).toMatchObject({employeeIds:['JAN','PIET'],resourceBookings:[{resourceId:'LB1',quantity:1}],hours:4,demandMode:'reservation',ganttTaskId:'',teamIds:['CREW']});expect(moved.teamSnapshots).toEqual(original.teamSnapshots);await expect.poll(()=>f.locator('#cpRoot').evaluate(()=>CWS_DayPlanningBoard.getSelectedIds())).toEqual([moved.id]);for(const record of before.filter(row=>row.id!=='N01'))expect(after.find(row=>row.id===record.id)).toEqual(record);
});
test('A03 mobile resource totals and advanced unassigned views retain unknown effort or demand instead of showing a fabricated zero',async({page,context,request,baseURL})=>{
  await page.setViewportSize({width:390,height:844});const {f}=await open({page,context,request,baseURL},state=>{const unknown=state.planningAssignments.find(row=>row.id==='N03');unknown.hours=null;unknown.startTime='';unknown.endTime='';unknown.ganttTaskId='';unknown.hoursSource='manual-assignment';for(const key of ['sourceAssignmentId','sourceDate','sourceDepartmentId','sourceProjectId','sourceTaskId','sourceHours'])delete unknown[key];const model=state.ganttV2.byProject['P-26041'];model.rows=model.rows.filter(row=>row.id!=='T-N03');delete model.sched['T-N03'];return state;});
  await enableBoardEditing(page,f);
  await set(f,{date:DAYPLANNING_DATE,layout:'board',lens:'people',groups:['people'],resourceId:'JAN',resourceType:'employee',mobilePresentation:'list',status:'all'});const header=f.locator('[data-mobile-resource-id=JAN] .dp-mobile-resource-head');await expect(header).toContainText('Uren niet ingesteld');await expect(header).not.toContainText('0 uur ingepland');
  await page.setViewportSize({width:1440,height:960});await f.locator('#cpRoot').evaluate(()=>CWS_DayPlanningDialogs.openAssignment({assignmentId:'N03'}));const d=f.getByTestId('dp-assignment-dialog');await d.locator('[name=startTime]').fill('13:00');await d.locator('[name=endTime]').fill('14:00');await expect(d.locator('[name=hours]')).toHaveValue('');await d.getByTestId('dp-save').click();await expect(d).toHaveCount(0);
  for(const layout of ['board','kanban','map','monitor']){await set(f,{layout,lens:'work',groups:['project','activity'],resourceId:'',resourceType:'',status:'unassigned',query:'Maatcontrole',mobilePresentation:'planning'});const nodes=layout==='monitor'?'[data-r02-item=N03]':'[data-assignment-id=N03]';await expect(f.locator(nodes).first()).toBeVisible();if(layout==='monitor'){await f.locator('[data-r02-action=monitor-refresh]').click();await expect(f.locator('.r02-monitor-status')).toContainText('Opgeslagen bedrijfsplanning');await expect(f.locator(nodes).first()).toBeVisible();}}
  expect(await page.evaluate(()=>CWS.getState().planningAssignments.find(row=>row.id==='N03').hours)).toBeNull();
});
test('A21 preview a linked assignment and save a separate unshared copy with no source cells',async({page,context,request,baseURL})=>{
 const {f,company}=await open({page,context,request,baseURL});
 const headers=auth(baseURL,company.id),source='source-copy';
 const created=await request.post('/api/planboards',{headers,data:{action:'create',boardId:source,version:0,requestId:crypto.randomUUID(),name:'Dagplan',document:{view:'list',columns:[{id:'p',name:'Project'}],rows:[{id:'R',assignmentId:'N02',cells:{p:'Alleen origineel'}}],merges:[]}}});
 expect(created.ok(),await created.text()).toBe(true);
 await f.locator('body').evaluate((_,boardId)=>CWSBoardGrid.open({boardId}),source);
 const board=f.getByRole('dialog',{name:'Bedrijfsplanborden'}),act=id=>board.locator('[data-act="'+id+'"]');
 await act('duplicate-board').click();const form=board.locator('.pb-new');
 const choose=form.locator('[name=withBookings]');await expect(choose).not.toBeChecked();
 await choose.check();await form.locator('[name=targetStart]').fill('2026-12-21');
 await expect(form.locator('ol')).toContainText('2026-12-07 → 2026-12-21');
 const all=()=>page.evaluate(()=>CWS.getState().planningAssignments);const before=await all();
 await form.getByRole('button',{name:'Indeling en boekingen kopiëren'}).click();
 await expect.poll(async()=> (await all()).length).toBe(before.length+1);
 const copy=(await all()).find(row=>!before.some(old=>old.id===row.id));expect(copy.date).toBe('2026-12-21');expect(copy.releaseStatus).toBe('concept');
 await expect(board.locator('[data-board] option:checked')).toHaveText('Dagplan · 2');
 const id=await board.locator('[data-board]').inputValue();expect(id).not.toBe(source);
 const read=async id=>(await (await request.get('/api/planboards?id='+id,{headers})).json()).board.document;
 await expect.poll(async()=> (await read(id)).rows[0]?.assignmentId).toBe(copy.id);
 expect((await read(id)).rows[0].cells).toEqual({});expect((await read(source)).rows[0].assignmentId).toBe('N02');
});

test('A33 a fresh board opens the named calendar week with readable bookings above the source drawer',async({page,context,request,baseURL},info)=>{
  await page.setViewportSize({width:1366,height:768});
  const {f}=await open({page,context,request,baseURL},s=>{
    delete s.ui.dayPlanningBoard;
    delete s.ui.departmentPlanningTab;
    return s;
  });
  await expect(f.locator('[data-period=week]')).toHaveAttribute('aria-pressed','true');
  await expect(f.locator('.dp-axis-cell[data-date]')).toHaveCount(7);
  await expect(f.locator('.dp-axis-cell[data-date]').first()).toContainText(/maandag 7/i);
  const card=f.locator('.dp-block[data-assignment-id=N01]').first();
  await expect(card.locator('.dp-block-label')).toContainText('Jan, Piet');
  const projects=f.locator('.dp-project-week .dp-resource-row');
  await expect(projects).toHaveCount(2);
  await expect(projects.locator('.dp-project-hours')).toHaveText(['Ingepland 8 / 11 u','Ingepland 4 / 4 u']);
  await expect(projects.first().locator('.dp-block-sub')).toHaveText(['4 u · Samenstellen','3 u · Lassen liggers','1 u · Maatcontrole']);
  const colours=await projects.locator('.dp-project-label').evaluateAll(nodes=>nodes.map(el=>getComputedStyle(el,'::before').backgroundColor));
  expect(colours[0]).not.toBe(colours[1]);
  const cards=await projects.first().locator('.dp-block').evaluateAll(nodes=>nodes.map(el=>el.getBoundingClientRect()));
  expect(cards[0].bottom).toBeLessThan(cards[1].top);
  expect(cards[1].bottom).toBeLessThan(cards[2].top);
  const drawer=f.locator('cws-resource-lists');
  const first=await card.boundingBox(),edge=await drawer.boundingBox();
  expect(first.height).toBeGreaterThanOrEqual(40);
  expect(first.y+first.height).toBeLessThanOrEqual(edge.y);
  await expect(card).toBeInViewport({ratio:.98});
  await info.attach('week-1366',{body:await page.screenshot(),contentType:'image/png'});
  await page.setViewportSize({width:360,height:800});
  await enableBoardEditing(page,f);
  await expect(f.locator('.dp-mobile-card').first()).toBeInViewport({ratio:.5});
  await expect(f.locator('[data-dp=layout]')).toBeVisible();
  await info.attach('week-360',{body:await page.screenshot(),contentType:'image/png'});
});

test('A45 free line and project edit have separate working expand and close buttons and retain unsaved input',async({page,context,request,baseURL},info)=>{
  await page.setViewportSize({width:1600,height:1100});
  const {f}=await open({page,context,request,baseURL}),before=await business(page);
  async function dialogCheck(key,modal,close,field){
    const expand=modal.locator('[data-cws-dialog-expand]');
    const check=async()=>{
      await expect(expand).toBeVisible();await expect(close).toBeVisible();
      const a=await expand.boundingBox(),b=await close.boundingBox();
      expect(a.x+a.width<=b.x||b.x+b.width<=a.x||a.y+a.height<=b.y||b.y+b.height<=a.y).toBe(true);
      for(const button of [expand,close])expect(await button.evaluate(el=>{
        const r=el.getBoundingClientRect();
        return el.contains(el.ownerDocument.elementFromPoint(r.left+r.width/2,r.top+r.height/2));
      })).toBe(true);
    };
    await check();
    const initial=await field.inputValue();
    await field.fill('Concept zonder opslag');
    await info.attach(key,{body:await page.screenshot(),contentType:'image/png'});
    await expand.click();await expect(expand).toHaveAttribute('aria-pressed','true');await check();
    await page.keyboard.press('Escape');
    await expect(expand).toHaveAttribute('aria-pressed','false');
    await expect(field).toHaveValue('Concept zonder opslag');
    await field.fill(initial);await close.click();await expect(modal).toBeHidden();
  }
  await f.locator('[data-dp=layout]').selectOption('classic');
  const first=f.locator('[data-board-day]').first();
  await first.locator('header [data-action=classic-line]').click();
  await first.locator('[data-classic-line]').last().locator('[data-action=classic-line]').click();
  await dialogCheck('free-line',f.locator('.cws-modal'),f.locator('.cws-modal-hdr .btn'),f.locator('[data-line-column=project]'));
  await page.locator('[data-top-app=projecten]').click();
  await expect(page.locator('#appFrame')).toHaveAttribute('data-loaded-app','projecten');
  await f.locator('#rows tr[data-cws-row-key="P-26041"] td[data-key=nr]').dblclick({position:{x:3,y:5}});
  await dialogCheck('project',f.locator('#npBackdrop .modal'),f.locator('#npClose'),f.locator('#npName'));
  expect(await business(page)).toBe(before);
});

test('Project week keeps separate dates, unknown effort and the user’s own grouping',async({page,context,request,baseURL})=>{
  await page.setViewportSize({width:1366,height:768});
  const {f}=await open({page,context,request,baseURL},state=>{
    delete state.ui.dayPlanningBoard;
    delete state.ui.departmentPlanningTab;
    const job=state.planningAssignments.find(row=>row.id==='N03');
    const notes={...job,hoursSource:'manual-assignment',ganttTaskId:'',sourceAssignmentId:'',id:'D1',date:'2026-12-08'};
    state.planningAssignments.push(notes,{...notes,id:'D2',date:'2026-12-09',startTime:'',endTime:'',hours:null,demandMode:'reservation'});
    return state;
  });
  const before=await business(page);
  await expect(f.locator('.dp-project-week .dp-block')).toHaveCount(7);
  const known=f.locator('.dp-block[data-assignment-id=D1]'),unknown=f.locator('.dp-block[data-assignment-id=D2]');
  await expect(known.locator('.dp-block-sub')).toContainText('1 u');
  await expect(unknown.locator('.dp-block-sub')).toContainText('Onbekend');
  await expect(f.locator('.dp-project-hours').first()).toContainText('Onbekend');
  const prior=await known.boundingBox(),next=await unknown.boundingBox();
  expect(next.x).toBeGreaterThan(prior.x+prior.width);
  expect(next.y).toBe(prior.y);
  await known.dblclick({position:{x:30,y:20}});
  const dialog=f.getByTestId('dp-assignment-dialog');await expect(dialog).toBeVisible();
  await expect(dialog.locator('[name=date]')).toHaveValue('2026-12-08');
  await dialog.getByRole('button',{name:'Venster sluiten',exact:true}).click();
  await f.locator('[data-dp=addGroup]').selectOption('phase');
  await expect(f.locator('.dp-groupbar [data-group]')).toHaveCount(2);
  await f.locator('[data-period=day]').click();await f.locator('[data-period=week]').click();
  await expect(f.locator('.dp-groupbar [data-group]')).toHaveCount(2);
  expect((await view(f)).groups).toEqual(['project','phase']);
  expect(await business(page)).toBe(before);
});
