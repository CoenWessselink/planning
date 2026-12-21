import {test,expect} from '@playwright/test';
import {enableMobileEditing} from '../helpers/mobile-view.mjs';
import {dayPlanningB0} from '../helpers/dayplanning-fixture.mjs';

const ADMIN='local-admin@cws.test';
const auth=(baseURL,id='')=>({Origin:new URL(baseURL).origin,'X-CWS-Local-User-Email':ADMIN,...(id?{'X-CWS-Company':id,Cookie:'cws_company='+id}:{})});
async function persisted(request,baseURL,id){const result=await request.get('/api/state?payload=raw-state',{headers:auth(baseURL,id)});expect(result.ok(),await result.text()).toBe(true);return result.json();}
async function open({page,context,request,baseURL},adjust=state=>state){
  const created=await request.post('/api/platform',{headers:auth(baseURL),data:{name:'Axes acceptance '+crypto.randomUUID(),ownerEmail:ADMIN,status:'active'}});
  expect(created.status(),await created.text()).toBe(201);const company=(await created.json()).company;
  const previous=await request.get('/api/state?payload=raw-state',{headers:auth(baseURL,company.id)});
  const seeded=await request.put('/api/state',{headers:auth(baseURL,company.id),data:{baseVersion:Number(previous.headers()['x-cws-version']),state:adjust(dayPlanningB0())}});
  expect(seeded.ok(),await seeded.text()).toBe(true);
  const chosen=await context.request.post('/api/companies',{headers:auth(baseURL),data:{action:'select',companyId:company.id}});expect(chosen.ok(),await chosen.text()).toBe(true);
  await page.goto('/index.html?app=capaciteit-dagplanning',{waitUntil:'domcontentloaded'});
  await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');
  const f=page.frameLocator('#appFrame');await expect(f.getByTestId('dayplanning-board')).toHaveAttribute('data-ready','true');
  await page.waitForFunction(()=>CWS.getState().meta.v78PostBootIntegrityReason==='after-app-ready');
  return {f,company};
}
const sourceState=page=>page.evaluate(()=>{const s=CWS.getState();return {projects:s.projects,gantt:s.ganttV2.byProject,assignments:s.planningAssignments};});
const bar=(f,id)=>f.locator('.dp-block[data-assignment-id="'+id+'"]').last();
async function boardState(f,patch){await f.locator('#cpRoot').evaluate((node,value)=>window.CWS_DayPlanningBoard.setState(value),patch);}
async function dragAxis(page,f,axis){
  const handle=f.locator('[data-time-axis-handle]').first();await handle.scrollIntoViewIfNeeded();const box=await handle.boundingBox();
  await page.mouse.move(box.x+10,box.y+10);await page.mouse.down();await page.mouse.move(box.x+65,box.y+60,{steps:6});
  const zone=f.locator('[data-time-axis-drop='+axis+']');await expect(zone).toBeVisible();const target=await zone.boundingBox();
  await page.mouse.move(target.x+target.width/2,target.y+target.height/2,{steps:6});await page.mouse.up();
}

test('both axes retain the exact selection and source state in every dated scale and viewpoint, including every resource type',async({page,context,request,baseURL})=>{
  test.setTimeout(120000);await page.setViewportSize({width:1680,height:1100});
  const {f}=await open({page,context,request,baseURL},state=>{
    state.planningAssignments.find(row=>row.id==='Z01').resourceBookings.push({resourceId:'BUS',quantity:1},{resourceId:'KLEMMEN',quantity:1},{resourceId:'AFWERK',quantity:1});return state;
  }),before=await sourceState(page),writes=[];
  page.on('request',req=>{if(req.method()==='PUT'&&new URL(req.url()).pathname==='/api/state')writes.push(req.url());});
  await bar(f,'Z01').locator('[data-select-id]').check();
  for(const scale of ['detail','week','month'])for(const lens of ['work','resources'])for(const resourceType of ['machine','tool','vehicle','workspace']){
    await boardState(f,{scale,lens,groups:[lens==='work'?'activity':lens],resourceType,timeAxis:'top'});
    const ids=await f.locator('.dp-timeline .dp-block').evaluateAll(nodes=>nodes.map(node=>node.dataset.assignmentIds).sort());
    expect(ids.length).toBeGreaterThan(0);
    await f.locator('.dp-header [data-action=swap-axis]').click();await expect(f.locator('.dp-timeline')).toHaveAttribute('data-time-axis','left');
    expect(await f.locator('.dp-timeline .dp-block').evaluateAll(nodes=>nodes.map(node=>node.dataset.assignmentIds).sort())).toEqual(ids);
    expect(await f.locator('#cpRoot').evaluate(()=>window.CWS_DayPlanningBoard.getSelectedIds())).toEqual(['Z01']);
    await dragAxis(page,f,'top');await expect(f.locator('.dp-timeline')).toHaveAttribute('data-time-axis','top');
  }
  await boardState(f,{scale:'day',periodDays:7,lens:'people',groups:['people'],resourceType:'',timeAxis:'left'});
  await expect(f.locator('.dp-timeline')).toHaveAttribute('data-time-axis','left');
  for(const resourceType of ['machine','tool','vehicle','workspace']){
    await boardState(f,{scale:'detail',lens:'resources',groups:['resources'],resourceType,timeAxis:'left'});
    await expect(f.locator('.dp-timeline')).toHaveAttribute('data-time-axis','left');
    await expect(f.locator('.dp-resource-row')).not.toHaveCount(0);
    const rows=await f.locator('.dp-resource-row').evaluateAll(nodes=>nodes.map(node=>node.dataset.resourceId).sort());
    await f.locator('.dp-header [data-action=swap-axis]').click();
    expect(await f.locator('.dp-resource-row').evaluateAll(nodes=>nodes.map(node=>node.dataset.resourceId).sort())).toEqual(rows);
  }
  expect(await sourceState(page)).toEqual(before);expect(writes).toEqual([]);
});

test('dual timeline prints both frozen panes with dates on the chosen axis and the same permitted bookings',async({page,context,request,baseURL})=>{
  await page.setViewportSize({width:1680,height:1100});const {f}=await open({page,context,request,baseURL});
  await boardState(f,{layout:'split',timeAxis:'left'});await expect(f.locator('.dp-timeline[data-time-axis=left]')).toHaveCount(2);
  const before=await sourceState(page);await f.locator('[data-print-current]').click();await expect(f.locator('#cwsPrintConfirm')).toBeEnabled();const p=f.frameLocator('#cwsPrintPreview');
  await expect(p.locator('.r02-print-time-left')).not.toHaveCount(0);await expect(p.locator('.r02-split-print>section')).toHaveCount(2);
  for(const side of [0,1])expect(await p.locator('.r02-split-print>section').nth(side).locator('[data-print-row]').evaluateAll(nodes=>[...new Set(nodes.map(n=>n.dataset.printRow))].sort())).toEqual(['N01','N02','N03','Z01','Z02']);
  await expect(p.locator('body')).toContainText('5 Werkpakketten');await f.getByRole('button',{name:'Annuleren',exact:true}).click();expect(await sourceState(page)).toEqual(before);
});

test('vertical pointer move, conflict rejection, Escape and keyboard resize use the same validated booking commits',async({page,context,request,baseURL})=>{
  await page.setViewportSize({width:1680,height:1300});const {f,company}=await open({page,context,request,baseURL});
  await boardState(f,{groups:['activity'],timeAxis:'left'});
  const before=await persisted(request,baseURL,company.id),physical=row=>({id:row.id,hours:row.hours,source:row.sourceAssignmentId,people:row.employeeIds,resources:row.resourceBookings});
  const interval=await f.locator('.dp-axis-cell[data-slot-start]').first().boundingBox();
  await bar(f,'Z01').scrollIntoViewIfNeeded();let box=await bar(f,'Z01').boundingBox();
  await page.mouse.move(box.x+25,box.y+20);await page.mouse.down();await page.mouse.move(box.x+25,box.y+20+interval.height/2,{steps:10});await page.mouse.up();
  await expect.poll(async()=>(await persisted(request,baseURL,company.id)).planningAssignments.find(row=>row.id==='Z01').startTime).toBe('08:00');
  let saved=await persisted(request,baseURL,company.id);expect(saved.planningAssignments.map(physical)).toEqual(before.planningAssignments.map(physical));
  // A read from the database can finish before the first PUT reaches the browser.
  // Wait for the board to accept gestures again and use the newly rendered handles.
  const moved=f.locator('.dp-notice:not(.is-error)');
  await expect(moved).toBeVisible();
  await expect(moved).toContainText('Werk en gekoppelde inzet verplaatst');
  await bar(f,'N01').scrollIntoViewIfNeeded();const handle=bar(f,'N01').locator('[data-resize=end]');box=await handle.boundingBox();
  await page.mouse.move(box.x+box.width/2,box.y+box.height/2);await page.mouse.down();await page.mouse.move(box.x+box.width/2,box.y+box.height/2+interval.height/2,{steps:10});await page.mouse.up();
  await expect(f.locator('.dp-notice.is-error')).toBeVisible();expect((await persisted(request,baseURL,company.id)).planningAssignments).toEqual(saved.planningAssignments);
  await bar(f,'Z01').scrollIntoViewIfNeeded();box=await bar(f,'Z01').boundingBox();
  await page.mouse.move(box.x+25,box.y+20);await page.mouse.down();await page.mouse.move(box.x+25,box.y+20+interval.height/2,{steps:10});
  await expect(f.locator('.dp-bar-preview')).toBeVisible();await page.keyboard.press('Escape');await page.mouse.up();
  expect((await persisted(request,baseURL,company.id)).planningAssignments).toEqual(saved.planningAssignments);
  await bar(f,'Z01').locator('[data-resize=end]').focus();await page.keyboard.press('Alt+ArrowDown');
  await expect.poll(async()=>(await persisted(request,baseURL,company.id)).planningAssignments.find(row=>row.id==='Z01').endTime).toBe('10:15');
  saved=await persisted(request,baseURL,company.id);expect(saved.planningAssignments.map(physical)).toEqual(before.planningAssignments.map(physical));
});

test('dragging the date header changes only its axis; cancelling the drag does not change it',async({page,context,request,baseURL})=>{
  await page.setViewportSize({width:1680,height:1100});const {f}=await open({page,context,request,baseURL}),before=await sourceState(page);
  const header=f.locator('[data-time-axis-drag].dp-axis');await header.scrollIntoViewIfNeeded();let box=await header.boundingBox();
  await page.mouse.move(box.x+35,box.y+12);await page.mouse.down();await page.mouse.move(box.x+85,box.y+70,{steps:8});
  const zone=f.locator('[data-time-axis-drop=left]');await expect(zone).toBeVisible();box=await zone.boundingBox();await page.mouse.move(box.x+box.width/2,box.y+box.height/2,{steps:8});await page.mouse.up();
  await expect(f.locator('.dp-timeline')).toHaveAttribute('data-time-axis','left');expect(await sourceState(page)).toEqual(before);
  const grip=f.locator('[data-time-axis-handle]');box=await grip.boundingBox();await page.mouse.move(box.x+10,box.y+10);await page.mouse.down();await page.mouse.move(box.x+70,box.y+60,{steps:8});
  await expect(f.locator('.dp-axis-dropzones')).toBeVisible();await page.keyboard.press('Escape');await page.mouse.up();await expect(f.locator('.dp-axis-dropzones')).toBeHidden();
  await expect(f.locator('.dp-timeline')).toHaveAttribute('data-time-axis','left');expect(await sourceState(page)).toEqual(before);
});

test('calendar batch movement and sideways resource reassignment preserve exact source hours and other assignments',async({page,context,request,baseURL})=>{
  await page.setViewportSize({width:1680,height:1300});const {f,company}=await open({page,context,request,baseURL});
  const before=await persisted(request,baseURL,company.id);
  await boardState(f,{scale:'day',periodDays:7,weekend:true,groups:['activity'],timeAxis:'left'});
  await bar(f,'Z01').locator('[data-select-id]').check();await bar(f,'Z02').locator('[data-select-id]').check();
  await bar(f,'Z01').scrollIntoViewIfNeeded();const box=await bar(f,'Z01').boundingBox(),day=await f.locator('.dp-axis-lower .dp-axis-cell').first().boundingBox();
  await page.mouse.move(box.x+25,box.y+20);await page.mouse.down();await page.mouse.move(box.x+25,box.y+20+day.height,{steps:10});await page.mouse.up();
  await expect.poll(async()=>(await persisted(request,baseURL,company.id)).planningAssignments.filter(row=>['Z01','Z02'].includes(row.id)).map(row=>row.date)).toEqual(['2026-12-08','2026-12-08']);
  let saved=await persisted(request,baseURL,company.id);expect(saved.planningAssignments.map(({date,...row})=>row)).toEqual(before.planningAssignments.map(({date,...row})=>row));
  await boardState(f,{scale:'detail',periodDays:0,lens:'people',groups:['people'],timeAxis:'left'});
  const from=f.locator('.dp-resource-row[data-resource-id=JAN] .dp-block[data-assignment-id=N02]'),target=f.locator('.dp-resource-row[data-resource-id=PIET] .dp-track');
  await from.scrollIntoViewIfNeeded();const a=await from.boundingBox(),b=await target.boundingBox();
  await page.mouse.move(a.x+25,a.y+20);await page.mouse.down();await page.mouse.move(b.x+25,a.y+20,{steps:10});await page.mouse.up();
  await expect.poll(async()=>(await persisted(request,baseURL,company.id)).planningAssignments.find(row=>row.id==='N02').employeeIds).toEqual(['PIET']);
  saved=await persisted(request,baseURL,company.id);const booked=saved.planningAssignments.find(row=>row.id==='N02'),original=before.planningAssignments.find(row=>row.id==='N02');
  expect({...booked,employeeIds:original.employeeIds}).toEqual(original);
});

test('time-left print keeps every dated booking and selected field, repeats quiet days, and snapshots the board before preview',async({page,context,request,baseURL},info)=>{
  await page.setViewportSize({width:1680,height:1100});const {f}=await open({page,context,request,baseURL});
  await boardState(f,{scale:'day',periodDays:7,weekend:true,timeAxis:'left'});const before=await sourceState(page);
  await f.locator('[data-print-current]').click();await expect(f.locator('#cwsPrintConfirm')).toBeEnabled();const p=f.frameLocator('#cwsPrintPreview');
  await expect(p.locator('.cp-time-left-print')).toHaveCount(1);await expect(p.locator('[data-print-date]')).toHaveCount(7);await expect(p.locator('[data-print-row]')).toHaveCount(5);
  for(const text of ['Hal Noord','Hal Zuid','Hijsklemmen × 4','15 uur (benodigde mensuren)','12 ingeplande mensuren','Partij B2'])await expect(p.locator('body')).toContainText(text);
  await f.locator('#cwsPrint-show_resources').uncheck();await expect(p.locator('body')).not.toContainText('Hijsklemmen × 4');
  const copy=await context.newPage();await copy.goto('/api/health');await copy.setContent(await f.locator('#cwsPrintPreview').getAttribute('srcdoc'));await copy.pdf({path:info.outputPath('time-left-a3.pdf'),printBackground:true,preferCSSPageSize:true});await copy.close();
  await f.getByRole('button',{name:'Annuleren',exact:true}).click();expect(await sourceState(page)).toEqual(before);
});

test('phone touch axis switch and reload retain the personal layout and all booking hours',async({browser,request,baseURL},info)=>{
  const context=await browser.newContext({baseURL,viewport:{width:390,height:844},hasTouch:true,extraHTTPHeaders:{'X-CWS-Local-User-Email':ADMIN}});
  try{
    const page=await context.newPage(),{f}=await open({page,context,request,baseURL}),before=await sourceState(page);
    await enableMobileEditing(page);
    await f.locator('.dp-header [data-action=swap-axis]').tap();await expect(f.locator('.dp-timeline')).toHaveAttribute('data-time-axis','left');await expect(f.locator('.dp-mobile-list')).toBeHidden();await expect(f.locator('.dp-desktop-content')).toBeVisible();
    const overflowing=await f.locator('.dp-scroll').evaluate(node=>node.scrollWidth>node.clientWidth);expect(overflowing).toBe(true);
    const planningBox=await f.locator('.dp-scroll').boundingBox();expect(Math.min(844,planningBox.y+planningBox.height)-Math.max(0,planningBox.y)).toBeGreaterThan(180);
    await expect(f.locator('.dp-scales')).toBeHidden();await f.locator('[data-action=more-r05]').tap();await expect(f.locator('.dp-scales')).toBeVisible();await expect(f.locator('[data-dp=query]')).toBeVisible();await f.locator('[data-action=more-r05]').tap();await expect(f.locator('[data-dp=query]')).toBeHidden();
    await info.attach('phone-time-left',{body:await page.screenshot({path:info.outputPath('phone-time-left.png')}),contentType:'image/png'});
    await expect.poll(async()=>{const r=await context.request.get('/api/preferences?screen=dayplanning',{headers:auth(baseURL,(await page.evaluate(()=>CWSCompany.get())).companyId)});return (await r.json()).settings?.boardLayout?.timeAxis;}).toBe('left');
    await page.reload({waitUntil:'domcontentloaded'});await enableMobileEditing(page);
    await expect(f.locator('.dp-timeline')).toHaveAttribute('data-time-axis','left');expect(await sourceState(page)).toEqual(before);
    await f.locator('[data-time-axis-handle]').tap({timeout:8000});await expect(f.getByTestId('dayplanning-board')).toHaveAttribute('data-time-axis','top');await expect(f.getByTestId('dp-assignment-dialog')).toHaveCount(0);
    await f.locator('.dp-header [data-action=swap-axis]').tap();await expect(f.locator('.dp-timeline')).toHaveAttribute('data-time-axis','left');
    await boardState(f,{lens:'people',groups:['people']});await expect(f.locator('.dp-timeline')).toHaveAttribute('data-time-axis','top');
    await boardState(f,{lens:'work',groups:['project','phase','activity']});await expect(f.locator('.dp-timeline')).toHaveAttribute('data-time-axis','left');
  }finally{await context.close().catch(()=>{});}
});

test('vertical print identity columns respect employee, resource category and frozen availability filters in both panes',async({page,context,request,baseURL})=>{
  await page.setViewportSize({width:1680,height:1100});const {f}=await open({page,context,request,baseURL}),before=await sourceState(page);
  const preview=f.frameLocator('#cwsPrintPreview'),close=()=>f.getByRole('button',{name:'Annuleren',exact:true}).click();
  const headings=()=>preview.locator('thead th[scope=col]').allTextContents();
  await boardState(f,{layout:'board',lens:'people',groups:['people'],resourceId:'JAN',timeAxis:'left'});
  await f.locator('[data-print-current]').click();await expect(f.locator('#cwsPrintConfirm')).toBeEnabled();expect(await headings()).toEqual(['Datum / tijd','Jan']);await close();
  await boardState(f,{lens:'resources',groups:['resources'],resourceId:'',resourceType:'machine',timeAxis:'left'});
  await f.locator('[data-print-current]').click();await expect(f.locator('#cwsPrintConfirm')).toBeEnabled();expect(await headings()).toEqual(['Datum / tijd','Lasbank 1','Boorlijn']);await close();
  await boardState(f,{lens:'people',groups:['people'],resourceType:'',freeOnly:true,freeFrom:'09:00',freeTo:'10:00',timeAxis:'left'});
  await f.locator('[data-print-current]').click();await expect(f.locator('#cwsPrintConfirm')).toBeEnabled();expect(await headings()).toContain('Piet');expect(await headings()).not.toContain('Jan');await close();
  await f.locator('#cpRoot').evaluate(()=>{const b=window.CWS_DayPlanningBoard,v=b.getState();b.setState({layout:'split',resourceId:'JAN',resourceType:'machine',freeOnly:false,timeAxis:'left',r02:{...v.r02,split:{...v.r02.split,left:{...v.r02.split.left,lens:'people'},right:{...v.r02.split.right,lens:'resources'}}}});});
  await f.locator('[data-print-current]').click();await expect(f.locator('#cwsPrintConfirm')).toBeEnabled();const panes=preview.locator('.r02-split-print>section');
  expect(await panes.nth(0).locator('thead th[scope=col]').allTextContents()).toEqual(['Datum / tijd','Jan']);expect(await panes.nth(1).locator('thead th[scope=col]').allTextContents()).toEqual(['Datum / tijd','Lasbank 1']);await close();
  await f.locator('#cpRoot').evaluate(()=>{const b=window.CWS_DayPlanningBoard,v=b.getState();b.setState({resourceId:'',resourceType:'',freeOnly:true,r02:{...v.r02,split:{...v.r02.split,left:{...v.r02.split.left,lens:'people'},right:{...v.r02.split.right,lens:'people'}}}});});
  await f.locator('[data-print-current]').click();await expect(f.locator('#cwsPrintConfirm')).toBeEnabled();expect(await headings()).not.toContain('Jan');expect(await headings()).toContain('Piet');await close();expect(await sourceState(page)).toEqual(before);
});

test('zoom fits both timelines without writes and repeated keyboard changes retain the same booking focus',async({page,context,request,baseURL})=>{
  await page.setViewportSize({width:1680,height:1100});const {f}=await open({page,context,request,baseURL}),before=await sourceState(page);
  await boardState(f,{layout:'split',timeAxis:'left'});await f.locator('[data-action=content-zoom-in]').click();await expect(f.getByTestId('dayplanning-board')).toHaveAttribute('data-content-zoom','125');
  expect(await f.locator('[data-presentation-zoom]').evaluateAll(nodes=>nodes.map(node=>node.style.zoom))).toEqual(['1.25','1.25']);await f.locator('[data-action=content-fit]').click();await f.locator('[data-action=content-normal]').click();expect(await sourceState(page)).toEqual(before);
  await boardState(f,{layout:'board',timeAxis:'left',groups:['activity']});await bar(f,'Z01').focus();await page.keyboard.press('Alt+ArrowDown');await expect(bar(f,'Z01')).toBeFocused();await page.keyboard.press('Alt+ArrowDown');await expect(bar(f,'Z01')).toBeFocused();await expect(bar(f,'Z01')).toContainText('08:00');
  await f.locator('[data-action=content-zoom-out]').click();await expect(f.locator('[data-action=content-zoom-out]')).toBeFocused();
});

test('two quick keyboard moves wait for confirmation and persist both steps in order',async({page,context,request,baseURL})=>{
  const {f,company}=await open({page,context,request,baseURL});
  await boardState(f,{layout:'board',timeAxis:'left',groups:['activity']});
  const board=f.locator('#cpRoot');
  await board.evaluate(()=>{
    const dialogs=window.CWS_DayPlanningDialogs, save=dialogs.saveItems;
    const gate=new Promise(resolve=>{window.releaseFirstStep=resolve;});
    window.clockSteps=[];
    dialogs.saveItems=async function(items,options){
      window.clockSteps.push(items.find(item=>item.id==='Z01').startTime);
      if(window.clockSteps.length===1)await gate;
      return save.call(this,items,options);
    };
  });
  await bar(f,'Z01').focus();
  await page.keyboard.press('Alt+ArrowDown');
  await page.keyboard.press('Alt+ArrowDown');
  expect(await board.evaluate(()=>window.clockSteps)).toEqual(['07:45']);
  await board.evaluate(()=>window.releaseFirstStep());
  await expect(bar(f,'Z01')).toContainText('08:00',{timeout:5000});
  await expect(bar(f,'Z01')).toBeFocused();
  expect(await board.evaluate(()=>window.clockSteps)).toEqual(['07:45','08:00']);
  expect((await persisted(request,baseURL,company.id)).planningAssignments.find(row=>row.id==='Z01')).toMatchObject({startTime:'08:00',endTime:'10:00'});
});

test('vertical ancestor grip reorders its project group rather than the enclosing task',async({page,context,request,baseURL})=>{
  await page.setViewportSize({width:1680,height:1100});const {f}=await open({page,context,request,baseURL}),before=await sourceState(page);
  await boardState(f,{timeAxis:'left'});const north=f.locator('.dp-axis-parents [data-row-drag]').filter({hasText:'P-26041'}).first(),south=f.locator('.dp-axis-parents [data-row-drag]').filter({hasText:'P-26042'}).first();
  await north.dragTo(south);expect((await f.locator('.dp-axis-parents [data-row-drag]').first().textContent())).toContain('P-26042');expect(await sourceState(page)).toEqual(before);
});

// Exercise the actual Week/Maand buttons, independent of the legacy
// 16-week/12-month scales covered by planboard-crud-matrix-r10.
function adjacentBookings(state, linked=false) {
  const template = state.planningAssignments.find(row=>row.id==='N02');
  const booking = {
    projectId:template.projectId, departmentId:'PR', title:'Losse liggers', dayPlanningVersion:1,
    startTime:'14:00', endTime:'15:00', employeeIds:['JAN'], requiredPeople:1, hours:1,
    source:'manual', hoursSource:'manual-assignment', releaseStatus:'concept', status:'gepland',
    resourceBookings:[], requirements:[], ...(linked ? {rangeRootId:'MON'} : {})
  };
  for (const [id,date] of [['MON','2026-12-07'],['TUE','2026-12-08'],['THU','2026-12-10']]) {
    state.planningAssignments.push({...booking, date, id, notes:id, ...(linked && id!=='MON' ? {carriedFromId:'MON'} : {})});
  }
  return state;
}
async function periodBoard(f,period,axis) {
  await boardState(f,{layout:'board',lens:axis==='top'?'work':'people',groups:axis==='top'?['project','activity']:['people'],query:'Losse liggers',timeAxis:axis,weekend:true});
  await f.locator('.dp-r10 [data-period='+period+']').click();
  await expect(f.locator('.dp-timeline')).toHaveAttribute('data-time-axis',axis);
}
for (const period of ['week','month']) for (const axis of ['top','left']) {
  test('A34 A42 adjacent bookings keep separate edit and menu targets in '+period+' with time '+axis,async({page,context,baseURL,request})=>{
    await page.setViewportSize({width:1680,height:1200});
    const {f,company} = await open({page,context,request,baseURL},state=>adjacentBookings(state));
    await periodBoard(f,period,axis);
    for(const id of ['MON','TUE','THU']) await expect(bar(f,id)).toHaveAttribute('data-assignment-ids',JSON.stringify([id]));
    const editor=f.getByTestId('dp-assignment-dialog');
    const before=(await persisted(request,baseURL,company.id)).planningAssignments;
    await bar(f,'TUE').dblclick();
    await expect(editor.locator('[name=date]')).toHaveValue('2026-12-08');
    await editor.locator('[name=notes]').fill('Aanpassing dinsdag');
    await editor.getByTestId('dp-save').click();
    await expect(editor).toHaveCount(0);
    await expect.poll(()=>page.evaluate(()=>CWS.hasPendingChanges())).toBe(false);
    const after=(await persisted(request,baseURL,company.id)).planningAssignments;
    expect(after.filter(row=>row.id!=='TUE')).toEqual(before.filter(row=>row.id!=='TUE'));
    expect(after.find(row=>row.id==='TUE')).toMatchObject({date:'2026-12-08',notes:'Aanpassing dinsdag'});
    await bar(f,'THU').press('ContextMenu');
    await f.locator('[data-context-action=edit]').click();
    await expect(editor.locator('[name=date]')).toHaveValue('2026-12-10');
    await editor.getByRole('button',{name:'Sluiten',exact:true}).click();
    await page.reload({waitUntil:'domcontentloaded'});
    await expect(f.getByTestId('dayplanning-board')).toHaveAttribute('data-ready','true');
    await periodBoard(f,period,axis);
    await bar(f,'TUE').press('Enter');
    await expect(editor.locator('[name=notes]')).toHaveValue('Aanpassing dinsdag');
  });
}
for (const axis of ['top','left']) {
  test('A42 linked range resolves the hit date and asks on gaps, keyboard and actions with time '+axis,async({page,context,baseURL,request})=>{
    await page.setViewportSize({width:1680,height:1200});
    const {f,company}=await open({page,context,request,baseURL},state=>adjacentBookings(state,true));
    await periodBoard(f,'week',axis);
    const linked=bar(f,'MON'), editor=f.getByTestId('dp-assignment-dialog'), choice=f.getByTestId('dp-day-choice');
    await expect(linked).toHaveAttribute('data-assignment-ids','["MON","TUE","THU"]');
    const before=(await persisted(request,baseURL,company.id)).planningAssignments;
    const rect=await linked.boundingBox();
    const at=i=>({x:rect.width*(axis==='top'?(i+.5)/4:.5),y:rect.height*(axis==='left'?(i+.5)/4:.5)});
    await linked.dblclick({position:at(1)});
    await expect(editor.locator('[name=date]')).toHaveValue('2026-12-08');
    await editor.getByRole('button',{name:'Sluiten',exact:true}).click();
    await linked.dblclick({position:at(2)});
    await expect(choice.locator('button')).toHaveCount(3);
    await expect(editor).toHaveCount(0);
    await page.keyboard.press('Escape');
    await linked.press('F2');
    await choice.locator('[data-day-choice="2026-12-10"]').click();
    await expect(editor.locator('[name=date]')).toHaveValue('2026-12-10');
    await editor.getByRole('button',{name:'Sluiten',exact:true}).click();
    await linked.click({button:'right',position:at(1)});
    await f.locator('[data-context-action=edit]').click();
    await expect(editor.locator('[name=date]')).toHaveValue('2026-12-08');
    await editor.getByRole('button',{name:'Sluiten',exact:true}).click();
    await linked.press('ContextMenu');
    // On Windows a native contextmenu can follow the key event on the same
    // block before focus leaves it. It must not open another chooser.
    const gap=await linked.evaluate((node,pos)=>{const box=node.getBoundingClientRect();return {clientX:box.left+pos.x,clientY:box.top+pos.y};},at(2));
    await linked.dispatchEvent('contextmenu',{...gap,button:2});
    await linked.dispatchEvent('contextmenu',{clientX:0,clientY:0,button:2});
    await expect(choice).toHaveCount(1,{timeout:1500});
    await expect(choice.locator('button')).toHaveCount(3);
    await expect(f.locator('.dp-context-menu')).toHaveCount(0);
    await choice.locator('[data-day-choice="2026-12-10"]').click();
    await expect(f.locator('[data-context-action=details]')).toBeFocused();
    await page.keyboard.press('ArrowDown');
    await expect(f.locator('[data-context-action=edit]')).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(editor.locator('[name=date]')).toHaveValue('2026-12-10');
    expect((await persisted(request,baseURL,company.id)).planningAssignments).toEqual(before);
  });
}
test('H07 H21 filtered bookings stay identifiable and cannot be changed through the selection toolbar',async({page,context,baseURL,request})=>{
  await page.setViewportSize({width:1680,height:1200});
  const {f,company}=await open({page,context,request,baseURL},state=>adjacentBookings(state));
  await periodBoard(f,'week','top');
  const before=(await persisted(request,baseURL,company.id)).planningAssignments;
  const selection=f.locator('.dp-selectionbar'), search=f.getByTestId('dp-search');
  await bar(f,'MON').click();
  await bar(f,'THU').click({modifiers:['Control']});
  await expect(selection.locator('strong')).toHaveText('2 dagboekingen geselecteerd');
  await expect(selection.locator('.dp-selection-range')).toHaveText(/7 dec.*2026.*10 dec.*2026/);
  await search.fill('Platen boren');
  await expect(selection.locator('.dp-selection-hidden')).toHaveText('2 verborgen · 0 zichtbaar');
  await expect(selection.locator('[data-action]:not([data-action=clear-selection])')).toHaveCount(0);
  await search.fill('');
  await expect(selection.locator('[data-action=batch]')).toBeEnabled();
  await bar(f,'Z01').click({modifiers:['Control']});
  await search.fill('Platen boren');
  await expect(selection.locator('.dp-selection-hidden')).toHaveText('2 verborgen · 1 zichtbaar');
  await expect(selection.locator('[data-action=batch]')).toHaveCount(0);
  await selection.locator('[data-action=keep-visible]').click();
  expect(await f.locator('#cpRoot').evaluate(()=>CWS_DayPlanningBoard.getSelectedIds())).toEqual(['Z01']);
  await selection.locator('[data-action=batch]').click();
  const dialog=f.getByTestId('dp-batch-dialog');
  await expect(dialog).toContainText('Platen boren');
  await expect(dialog).not.toContainText('Losse liggers');
  await dialog.getByTestId('dp-save').click();
  await expect(dialog).toHaveCount(0);
  const after=(await persisted(request,baseURL,company.id)).planningAssignments;
  expect(after.filter(row=>row.id!=='Z01')).toEqual(before.filter(row=>row.id!=='Z01'));
  expect(after.find(row=>row.id==='Z01').startTime).toBe('08:00');
});
