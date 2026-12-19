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
const business=page=>page.evaluate(()=>JSON.stringify({projects:CWS.getState().projects,gantt:CWS.getState().ganttV2,bookings:CWS.getState().planningAssignments}));
const set=(f,value)=>f.locator('#cpRoot').evaluate((_,patch)=>CWS_DayPlanningBoard.setState(patch),value);
const view=f=>f.locator('#cpRoot').evaluate(()=>CWS_DayPlanningBoard.getState());
async function dragAxis(page,f,axis){
  const handle=f.locator('[data-time-axis-handle]').first();await handle.scrollIntoViewIfNeeded();const box=await handle.boundingBox();
  await page.mouse.move(box.x+10,box.y+10);await page.mouse.down();await page.mouse.move(box.x+65,box.y+60,{steps:6});
  const zone=f.locator('[data-time-axis-drop='+axis+']');await expect(zone).toBeVisible();const target=await zone.boundingBox();
  await page.mouse.move(target.x+target.width/2,target.y+target.height/2,{steps:6});await page.mouse.up();
}
test.use({viewport:{width:1680,height:1100}});
const saved=async(request,baseURL,company)=>{
  const response=await request.get('/api/state?payload=raw-state',{headers:auth(baseURL,company.id)});
  expect(response.ok(),await response.text()).toBe(true);
  return (await response.json()).planningAssignments;
};
async function begin(page,source,end){
  await source.hover();await page.mouse.down();
  await page.mouse.move(end.x,end.y,{steps:10});await page.mouse.move(end.x+1,end.y);
}

test('P22 unfilled work lists remaining demand, source phase and end, and drops directly on a single employee', async({page,context,request,baseURL})=>{
  const {f,company}=await open({page,context,request,baseURL});
  await set(f,{layout:'board',lens:'people',groups:['people'],resourceId:'PIET',resourceType:'employee',scale:'detail'});
  const toggle=f.getByRole('button',{name:'Nog in te plannen',exact:true}).first();
  await toggle.click();
  const palette=f.locator('.dp-palette'),card=palette.locator('.dp-pickcard');
  await expect(card).toHaveCount(1);
  for(const text of ['P-26041','Hal Noord','Lassen liggers','Productie','Resterend 3 mensuren','Gewenst einde 17 dec 2026'])await expect(card).toContainText(text);
  const target=f.locator('.dp-track[data-resource-id=PIET]'),box=await target.boundingBox();
  await begin(page,card.locator('[data-pick-grip]'),{x:box.x+box.width*.36,y:box.y+25});
  await expect(f.locator('.dp-drag-preview')).toContainText('Ingepland 6 mensuren');
  await page.mouse.up();
  await expect.poll(async()=>(await saved(request,baseURL,company)).find(row=>row.id==='N02')?.employeeIds).toEqual(['JAN','PIET']);
  await expect(card).toHaveCount(0);
  await palette.locator('[data-action=include-staffed]').check();
  await expect(card.filter({hasText:'Lassen liggers'})).toContainText('Resterend 0 mensuren');
  await toggle.click();await expect(palette).toBeHidden();
  await toggle.click();await expect(card).toHaveCount(0);
});

test('P27 a move previews people, productive hours and dependent activities before release and commits just the source', async({page,context,request,baseURL})=>{
  const {f,company}=await open({page,context,request,baseURL},state=>{
    state.planningAssignments.find(row=>row.id==='N03').details={dependencyIds:['N02']};
    const model=state.ganttV2.byProject['P-26041'];
    model.rows.push({id:'FINISH',name:'Eindinspectie',type:'milestone',milestone:true,predecessor:'T-N02FS',department:'PR'});
    model.sched.FINISH={start:'2026-12-18',end:'2026-12-18'};
    return state;
  });
  const before=await saved(request,baseURL,company);
  const bar=f.locator('.dp-block[data-assignment-id=N02]').first();
  await bar.scrollIntoViewIfNeeded();
  const box=await bar.boundingBox(),step=(await f.locator('.dp-axis-cell[data-slot-start]').first().boundingBox()).width;
  await begin(page,bar,{x:box.x+box.width/2+step*.5,y:box.y+box.height/2});
  const preview=f.locator('.dp-drag-preview');
  for(const text of ['09:30–12:30','Jan','3 mensuren → 2,5 mensuren','Vervolgwerk','Maatcontrole','Eindinspectie'])await expect(preview).toContainText(text);
  expect(await saved(request,baseURL,company)).toEqual(before);
  await page.mouse.up();await expect(preview).toBeHidden();
  await expect(f.getByTestId('dp-assignment-dialog')).toHaveCount(0);
  await expect.poll(async()=>(await saved(request,baseURL,company)).find(row=>row.id==='N02')?.startTime).toBe('09:30');
  const after=await saved(request,baseURL,company);
  expect(after.filter(row=>row.id!=='N02')).toEqual(before.filter(row=>row.id!=='N02'));
  expect(after.find(row=>row.id==='N02')).toMatchObject({endTime:'12:30',employeeIds:['JAN'],hours:6});
});

test('A42 double-click a project in sources, the project group and the table for its compact current details', async({page,context,request,baseURL})=>{
  const {f}=await open({page,context,request,baseURL}),before=await business(page);
  const details=f.locator('.cws-modal');
  async function check(source,id,name) {
    await source.dblclick();
    await expect(details.locator('[data-project-details-id]')).toHaveAttribute('data-project-details-id',id);
    for(const text of [id,'Hal '+name,'Demo opdrachtgever '+name,'Ingepland'])await expect(details).toContainText(text);
    await expect(page.locator('#appFrame')).toHaveAttribute('data-loaded-app','capaciteit-dagplanning');
    await details.getByRole('button',{name:'Sluiten',exact:true}).last().click();
    await expect(details).toHaveCount(0);
  }
  await check(f.locator('cws-resource-lists [data-id="P-26041"]'),'P-26041','Noord');
  await set(f,{layout:'board',lens:'work',scale:'detail',groups:['project','phase','activity']});
  await check(f.locator('.dp-group-row [data-project-details="P-26042"]'),'P-26042','Zuid');
  await set(f,{groups:['project']});
  await check(f.locator('.dp-resource-row[data-row-key="/project:P-26041"] .dp-row-label strong'),'P-26041','Noord');
  await set(f,{layout:'table',columns:['project','activity','time']});
  await check(f.locator('tr[data-assignment-id=N02] [data-project-details]'),'P-26041','Noord');
  expect(await business(page)).toBe(before);
});

test('A26 drag dates to the top, persist, scroll and print through ISO week 53 and the new calendar year', async({page,context,request,baseURL})=>{
  const {f,company}=await open({page,context,request,baseURL},state=>{
    state.ui.departmentPlanningDate=state.ui.dayPlanningBoard.date='2026-12-28';
    state.ui.dayPlanningBoard.scale='day';
    state.ganttV2.byProject={};state.gantt.sourcesByDay={};state.gantt.hoursByDay={};
    state.planningAssignments=['2026-12-31','2027-01-04'].map((date,index)=>({
      id:'turn-'+index,projectId:'P-26041',departmentId:'PR',title:'Jaarwisseling '+index,date,
      startTime:'09:00',endTime:'10:00',hours:1,employeeIds:['JAN'],requiredPeople:1,
      resourceBookings:[],dayPlanningVersion:1,releaseStatus:'concept',status:'gepland'
    }));
    return state;
  });
  const before=await saved(request,baseURL,company),identity=await page.evaluate(()=>CWS.getCurrentUser().role);
  await set(f,{date:'2026-12-28',scale:'day',layout:'board',timeAxis:'left',weekend:true,datedPeriod:'',periodDays:0});
  await dragAxis(page,f,'top');const timeline=f.locator('.dp-timeline');
  await expect(timeline).toHaveAttribute('data-time-axis','top');
  await page.reload();await expect(f.getByTestId('dayplanning-board')).toHaveAttribute('data-ready','true');
  await expect(timeline).toHaveAttribute('data-time-axis','top');
  await page.setViewportSize({width:980,height:980});
  const scroller=f.locator('.dp-scroll').first();
  await scroller.evaluate(el=>el.scrollLeft=el.scrollWidth);
  await expect.poll(()=>scroller.evaluate(el=>el.scrollLeft)).toBeGreaterThan(0);
  await scroller.evaluate(el=>el.scrollLeft=0);
  for(const [date,number,day] of [['2026-12-31','31','do'],['2027-01-01','1','vr'],['2027-01-04','4','ma']]){
    const cell=timeline.locator('.dp-axis-cell[data-date="'+date+'"]');
    await expect(cell).toContainText(number);await expect(cell).toContainText(day);
  }
  await expect(timeline.locator('.dp-axis-band').filter({hasText:/2026.*53/})).toBeVisible();
  await expect(timeline.locator('.dp-axis-band').filter({hasText:/2027.*Week 1$/})).toBeVisible();
  await f.locator('[data-print-current]').click();await expect(f.locator('#cwsPrintConfirm')).toBeEnabled();
  const print=f.frameLocator('#cwsPrintPreview'),tables=print.locator('.cp-time-print');
  await expect(tables).toHaveCount(2);
  await expect(tables.nth(0).locator('caption')).toContainText('W53');
  await expect(tables.nth(1).locator('caption')).toContainText('W1');
  for(const [date,day] of [['31-12','do'],['01-01','vr'],['04-01','ma']])await expect(tables.locator('th').filter({hasText:date}).first()).toContainText(day);
  for(const row of before) await expect(print.locator('[data-print-row="'+row.id+'"] time')).toHaveAttribute('datetime',row.date);
  expect(await saved(request,baseURL,company)).toEqual(before);
  expect(await page.evaluate(()=>CWS.getCurrentUser().role)).toBe(identity);
});
function largeBoard(state){
  for(let i=0;i<60;i++){
    const id='EMP'+String(i).padStart(2,'0');
    const person={...state.resources.byId.JAN,id,name:'Test '+id,email:id.toLowerCase()+'@example.test'};
    state.settings.tables.employees.push(person);
    state.resources.byId[id]=person;state.resources.order.push(id);
    state.planningAssignments.push({id:'extra-'+id,title:'Werk '+id,projectId:'P-26041',departmentId:'PR',date:DAYPLANNING_DATE,
      startTime:'09:00',endTime:'10:00',hours:1,employeeIds:[id],requiredPeople:1,
      resourceBookings:[],dayPlanningVersion:1,releaseStatus:'concept',status:'gepland'});
  }
  return state;
}
async function escapeDrag(page,f){
  await page.keyboard.press('Escape');
  await page.mouse.up();
  await expect(f.locator('.dp-drag-preview')).toBeHidden();
  await expect(f.locator('.dp-drop-target,.dp-drag-ghost,.dp-bar-preview')).toHaveCount(0);
  await expect(f.locator('.cws-modal:visible')).toHaveCount(0);
}
test('A28 edge scroll a virtual timeline row without losing the handle and cancel a held drag without writes',async({page,context,request,baseURL})=>{
  const {f,company}=await open({page,context,request,baseURL},largeBoard);
  await set(f,{layout:'board',groups:['people'],lens:'people',scale:'detail',timeAxis:'top'});
  const before=await saved(request,baseURL,company),preferences=await view(f);
  const marker=f.locator('template[data-virtual-window]'),from=Number(await marker.getAttribute('data-window-to'));
  expect(from).toBeLessThan(before.length-1);
  const scroll=f.locator('.dp-scroll'),handle=f.locator('.dp-row-label [data-row-drag]').first();
  const box=await scroll.boundingBox();
  await begin(page,handle,{x:box.x+105,y:box.y+box.height-17});
  await expect(f.locator('.dp-drag-preview')).toContainText('Rijvolgorde veranderen');
  await expect.poll(()=>scroll.evaluate(el=>el.scrollTop)).toBeGreaterThan(150);
  await expect.poll(async()=>Number(await marker.getAttribute('data-window-to')),{timeout:8500}).toBeGreaterThan(from);
  await escapeDrag(page,f);
  const position=await scroll.evaluate(el=>el.scrollTop);
  expect(position).toBe(0);
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  expect(await scroll.evaluate(el=>el.scrollTop)).toBe(position);
  expect((await view(f)).rowOrder).toEqual(preferences.rowOrder);
  expect(await saved(request,baseURL,company)).toEqual(before);
});
test('A28 cancel edge drags of a sticky column, a list row and a grouping, then persist an explicit column move',async({page,context,request,baseURL})=>{
  await page.setViewportSize({width:1060,height:940});
  const {f,company}=await open({page,context,request,baseURL},largeBoard);
  const columns=['project','activity','department','time','hours','status','people','phase','date','resources','notes','teams','vehicles','supplies'];
  await set(f,{layout:'table',columns,groups:['project','phase','activity']});
  const scroll=f.locator('.dp-table-scroll'),before=await saved(request,baseURL,company),initial=await view(f);
  const box=await scroll.boundingBox(),header=f.locator('th[data-column=project]'),last=f.locator('th[data-column=activity]');
  const y=(await header.boundingBox()).y+15;
  await begin(page,header,{x:box.x+box.width-22,y});
  await expect(f.locator('.dp-drag-preview')).toContainText('Kolomvolgorde veranderen');
  await expect.poll(()=>scroll.evaluate(el=>el.scrollLeft)).toBeGreaterThan(90);
  await escapeDrag(page,f);
  expect((await view(f)).columns).toEqual(columns);
  await scroll.evaluate(el=>el.scrollLeft=0);
  const grip=f.locator('[data-sort-handle]').first();
  await begin(page,grip,{x:box.x+95,y:box.y+box.height-18});
  await expect(f.locator('.dp-drag-preview')).toContainText('Rijvolgorde veranderen');
  await expect.poll(()=>scroll.evaluate(el=>el.scrollTop)).toBeGreaterThan(100);
  await escapeDrag(page,f);
  expect((await view(f)).orders).toEqual(initial.orders);
  const destination=await f.locator('[data-group=activity]').boundingBox();
  await begin(page,f.locator('[data-group=project]'),{x:destination.x+15,y:destination.y+9});
  await expect(f.locator('.dp-drag-preview')).toContainText('Groepering aanpassen');
  await escapeDrag(page,f);
  expect((await view(f)).groups).toEqual(initial.groups);
  await header.dragTo(last);
  const expected=['activity','project',...columns.slice(2)];
  await expect.poll(async()=>(await view(f)).columns).toEqual(expected);
  await page.reload();await expect(f.getByTestId('dayplanning-board')).toHaveAttribute('data-ready','true');
  await expect.poll(async()=>(await view(f)).columns).toEqual(expected);
  expect(await saved(request,baseURL,company)).toEqual(before);
});
test('P22/A42 unscheduled loose work keeps the same project and source identity, named owner, fields and hours',async({page,context,request,baseURL})=>{
  const {f,company}=await open({page,context,request,baseURL},state=>{
    state.projects.byId['P-26041'].planWork={version:1,projectValues:{area:'Vak Noord'},byId:{
      'W:CUT':{loose:true,title:'Profielen zagen',hours:1,departmentId:'PR',action:'Volgens tekening',workStatus:'Open',
        ownerIds:['PIET'],resourceIds:['PIET'],customFields:{drawing:'D-07'}}
    }};
    state.projects.planboardFields=[
      {id:'area',label:'Montagevak',kind:'free',scope:'project',valueType:'text',binding:'project.name'},
      {id:'drawing',label:'Tekening',kind:'free',scope:'work',valueType:'text',binding:'work.action'}
    ];
    return state;
  });
  await f.locator('cws-resource-lists [data-id="P-26041"]').dblclick();
  const dialog=f.locator('.cws-modal');
  for(const label of ['Vak Noord','Jan','Piet','Ingepland · 8 mensuren'])await expect(dialog).toContainText(label);
  const related=dialog.locator('[data-project-work="W:CUT"]');
  await related.locator('summary').click();
  for(const label of ['Profielen zagen','Volgens tekening','D-07','Piet','Benodigd · 1 mensuur'])await expect(related).toContainText(label);
  await dialog.getByRole('button',{name:'Sluiten',exact:true}).last().click();
  await set(f,{layout:'board',lens:'people',groups:['people'],scale:'detail',resourceId:'PIET'});
  await f.locator('.dp-groupbar [data-action=backlog]').click();
  const card=f.locator('.dp-pickcard').filter({hasText:'Profielen zagen'}),track=f.locator('.dp-track[data-resource-id=PIET]');
  await expect(card).toContainText('Resterend 1 mensuur');
  const box=await track.boundingBox();
  await begin(page,card.locator('[data-pick-grip]'),{x:box.x+box.width/3,y:box.y+20});
  await expect(f.locator('.dp-drag-preview')).toContainText('10:00–11:00');
  await page.mouse.up();
  await expect.poll(async()=>(await saved(request,baseURL,company)).filter(row=>row.workItemId==='W:CUT')).toHaveLength(1);
  expect((await saved(request,baseURL,company)).find(row=>row.workItemId==='W:CUT')).toMatchObject({
    projectId:'P-26041',hours:1,title:'Profielen zagen',employeeIds:['PIET'],startTime:'10:00',endTime:'11:00'
  });
  await expect(card).toHaveCount(0);
});

for (const layout of ['classic','calendar']) test('A28 '+layout+' ordering grip is independent of booking, edge scroll cancels and drop changes only row order',async({page,context,request,baseURL})=>{
  const {f,company}=await open({page,context,request,baseURL},largeBoard);
  await set(f,{layout,datedPeriod:'week',scale:'day',weekend:true,columns:['activity','project','time','hours']});
  const scroll=f.locator('.dp-dated'),day=f.locator('[data-board-day="'+DAYPLANNING_DATE+'"]'),rows=day.locator('[data-order-row]');
  const original=await saved(request,baseURL,company),ids=async()=>rows.evaluateAll(nodes=>nodes.map(el=>el.dataset.orderRow)),before=await ids();
  const handle=rows.first().locator('[data-sort-handle]');
  await expect(handle).toBeVisible();const box=await scroll.boundingBox();
  await begin(page,handle,{x:box.x+70,y:box.y+box.height-17});
  await expect(f.locator('.dp-drag-preview')).toContainText('Rijvolgorde veranderen');
  await expect.poll(()=>scroll.evaluate(el=>el.scrollTop)).toBeGreaterThan(95);
  await escapeDrag(page,f);
  expect(await ids()).toEqual(before);
  await handle.dragTo(rows.nth(1));
  await expect.poll(ids).toEqual([before[1],before[0],...before.slice(2)]);
  expect(await saved(request,baseURL,company)).toEqual(original);
});
