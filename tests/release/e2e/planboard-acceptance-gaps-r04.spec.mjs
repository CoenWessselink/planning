import {test,expect} from '@playwright/test';
import {DEFAULT_STATE_JSON} from '../../../functions/api/_shared.js';
import '../../../js/core/planboard-work-model.js';
const ADMIN='local-admin@cws.test',DAY='2027-01-04';
const headers=(baseURL,id='',email=ADMIN)=>({Origin:baseURL,'X-CWS-Local-User-Email':email,...(id?{'X-CWS-Company':id,Cookie:'cws_company='+id}:{})});
async function read(request,baseURL,id,email=ADMIN){const response=await request.get('/api/state?payload=raw-state',{headers:headers(baseURL,id,email)});expect(response.ok(),await response.text()).toBe(true);return {state:await response.json(),version:Number(response.headers()['x-cws-version'])};}
async function member(request,baseURL,id,email,role){const response=await request.put('/api/users',{headers:headers(baseURL,id),data:{email,displayName:email.split('@')[0],role,active:true}});expect(response.ok(),await response.text()).toBe(true);}
function seed(){
 let state=JSON.parse(DEFAULT_STATE_JSON);const people=['JAN','PIET'].map(id=>({id,name:id==='JAN'?'Jan Gap':'Piet Gap',type:'employee',dept:'D',departmentId:'D',active:true,daily:8,ma:8,di:8,wo:8,do:8,vr:8,za:0,zo:0,planningMode:'unique',workIntervals:[{start:'08:00',end:'16:00'}]}));
 state.settings.tables.departments=[{id:'D',name:'Montage',active:true}];state.settings.tables.employees=people;state.settings.calendar={workweek:{1:true,2:true,3:true,4:true,5:true,6:false,7:false},overrides:{}};state.departments={order:['D'],byId:{D:state.settings.tables.departments[0]}};state.resources={order:people.map(p=>p.id),byId:Object.fromEntries(people.map(p=>[p.id,p]))};
 state.projects={order:['P'],byId:{P:{id:'P',nr:'GAP-100',name:'Bronproject Gap',needHours:100,status:'Ingepland',deptHours:{D:100},planWork:{version:1,byId:{
  'W:ONE':{loose:true,title:'Zichtbaar werk één',hours:20,departmentId:'D',ownerIds:['JAN'],resourceIds:['JAN'],workStatus:'Open',action:'Eerste actie',rankByResource:{JAN:0},customFields:{shared:'REF-ONE'}},
  'W:TWO':{loose:true,title:'Zichtbaar werk twee',hours:30,departmentId:'D',ownerIds:['JAN'],resourceIds:['JAN'],workStatus:'Open',action:'Tweede actie',rankByResource:{JAN:1},customFields:{shared:'REF-TWO'}},
  'W:HIDDEN':{loose:true,title:'Verborgen ander werk',hours:10,departmentId:'D',ownerIds:['PIET'],resourceIds:['PIET'],workStatus:'Geblokkeerd',action:'VERBORGEN-ACTIE-BEHOUDEN',rankByResource:{PIET:5},customFields:{shared:'VERBORGEN-REF'}}
 }}}},deptHours:[{id:'budget-P',projectId:'P',deptId:'D',hours:100}]};state.ganttV2.byProject={P:{rows:[],sched:{}}};state.gantt.sourcesByDay={};state.gantt.hoursByDay={};
 state.planningAssignments=[{id:'BOOK',dayPlanningVersion:1,projectId:'P',title:'Boeking met oorspronkelijk recht',departmentId:'D',date:DAY,startTime:'08:00',endTime:'09:00',hours:1,requiredPeople:1,employeeIds:['JAN'],resourceBookings:[],requirements:[],releaseStatus:'concept',status:'gepland',source:'manual',hoursSource:'manual-assignment'}];
 state.ui={...state.ui,lastApp:'capaciteit-dagplanning',departmentPlanningDate:DAY,dayPlanningBoard:{date:DAY,layout:'board',scale:'detail',lens:'work',groups:['project','activity'],departmentId:'D'}};
 return globalThis.CWSPlanboardWorkModel.defineField(state,{id:'shared',label:'Bedrijfsreferentie',kind:'free',binding:'work.action',valueType:'text',scope:'work',options:[],archived:false});
}
async function company(request,baseURL,adjust=value=>value){const created=await request.post('/api/platform',{headers:headers(baseURL),data:{name:'R04 acceptance '+crypto.randomUUID(),ownerEmail:ADMIN,status:'active'}});expect(created.status(),await created.text()).toBe(201);const c=(await created.json()).company,initial=await read(request,baseURL,c.id),state=adjust(seed());const response=await request.put('/api/state',{headers:headers(baseURL,c.id),data:{state,baseVersion:initial.version}});expect(response.ok(),await response.text()).toBe(true);return c;}
async function open(page,context,baseURL,c,email=ADMIN,app='capaciteit-dagplanning'){const selected=await context.request.post('/api/companies',{headers:headers(baseURL,'',email),data:{action:'select',companyId:c.id}});expect(selected.ok(),await selected.text()).toBe(true);await page.setViewportSize({width:1560,height:1080});await page.goto('/index.html?app='+app+'&lang=nl',{waitUntil:'domcontentloaded'});await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');const f=page.frameLocator('#appFrame');await expect(page.locator('#appFrame')).toHaveAttribute('data-loaded-app',app);if(app==='capaciteit-dagplanning')await expect(f.getByTestId('dayplanning-board')).toHaveAttribute('data-ready','true');await page.waitForFunction(()=>CWS.getState().meta.v78PostBootIntegrityReason==='after-app-ready');return f;}
async function switchApp(page,app){await page.evaluate(app=>Router.loadApp(app),app);await expect(page.locator('#appFrame')).toHaveAttribute('data-loaded-app',app);return page.frameLocator('#appFrame');}
async function settle(page){await expect.poll(()=>page.evaluate(()=>CWS.hasPendingChanges())).toBe(false);}
const columns=f=>f.locator('.pw-table th[data-work-column]').evaluateAll(nodes=>nodes.map(node=>node.dataset.workColumn));
async function prefs(context,baseURL,id,email){const response=await context.request.get('/api/preferences?screen=dayplanning',{headers:headers(baseURL,id,email)});expect(response.ok(),await response.text()).toBe(true);return response.json();}

test('A11 an editor opened with planner rights cannot save after a real membership downgrade and keeps the unsaved draft without automatic reload',async({browser,request,baseURL},info)=>{
 const c=await company(request,baseURL),email='revoked-'+crypto.randomUUID()+'@example.test';await member(request,baseURL,c.id,email,'planner');const context=await browser.newContext({baseURL,extraHTTPHeaders:{'X-CWS-Local-User-Email':email}});
 try{const page=await context.newPage(),f=await open(page,context,baseURL,c,email);await f.locator('.dp-block[data-assignment-id=BOOK]').last().dblclick();const d=f.getByTestId('dp-assignment-dialog');await d.locator('[name=title]').fill('Concept na ingetrokken recht');const before=await read(request,baseURL,c.id),url=page.url(),navigations=[],writes=[];page.on('framenavigated',frame=>{if(frame===page.mainFrame())navigations.push(frame.url());});page.on('response',r=>{if(new URL(r.url()).pathname==='/api/state'&&r.request().method()==='PUT')writes.push(r.status());});await member(request,baseURL,c.id,email,'viewer');
  await d.getByTestId('dp-save').click();await expect(d.getByTestId('dp-dialog-errors')).toContainText(/rechten|bevoegd/);await expect(d.locator('[name=title]')).toHaveValue('Concept na ingetrokken recht');expect(page.url()).toBe(url);expect(navigations).toEqual([]);expect(writes.every(status=>status===403)).toBe(true);const after=await read(request,baseURL,c.id);expect(after.version).toBe(before.version);expect(after.state.planningAssignments).toEqual(before.state.planningAssignments);
  const attack=structuredClone(before.state);attack.planningAssignments[0].title='Onbevoegd direct verzoek';const denied=await context.request.put('/api/state',{headers:headers(baseURL,c.id,email),data:{state:attack,baseVersion:before.version}});expect(denied.status()).toBe(403);expect((await denied.json()).code).toBe('STATE_WRITE_FORBIDDEN');expect((await read(request,baseURL,c.id)).version).toBe(before.version);await info.attach('A11-open-draft-role-revocation',{body:JSON.stringify({companyId:c.id,editorOpenBeforeDowngrade:true,actualRoleAfter:'viewer',uiWriteResponses:writes,forgedWrite:403,serverVersion:before.version,noMainNavigation:true}),contentType:'application/json'});
 }finally{await context.close();}
});

test('A13 two colleagues retain different personal work column orders while a planner cannot change the shared field definition',async({page,context,browser,request,baseURL})=>{
 const c=await company(request,baseURL),email='colleague-'+crypto.randomUUID()+'@example.test';await member(request,baseURL,c.id,email,'planner');const other=await browser.newContext({baseURL,extraHTTPHeaders:{'X-CWS-Local-User-Email':email}});
 try{const f=await open(page,context,baseURL,c);await f.locator('[data-dp=layout]').selectOption('work-stock');const otherPage=await other.newPage(),g=await open(otherPage,other,baseURL,c,email);await g.locator('[data-dp=layout]').selectOption('work-stock');await expect.poll(async()=>(await prefs(other,baseURL,c.id,email)).settings.boardLayout?.layout).toBe('work-stock');const baseline=await columns(g),otherPreferences=await prefs(other,baseURL,c.id,email),dataBefore=(await read(request,baseURL,c.id)).state;expect(await columns(f)).toEqual(baseline);
  await f.locator('[data-work-column="field:shared"] [data-work-column-menu]').click();await f.getByRole('menuitem',{name:'Kolom naar links',exact:true}).click();const expected=['title','owners','workStatus','action','hours','assignedHours','remainingHours','field:shared','planningStatus'];expect(await columns(f)).toEqual(expected);await expect.poll(async()=>(await prefs(context,baseURL,c.id,ADMIN)).settings.boardLayout?.workColumnOrder).toEqual(expected);expect(await prefs(other,baseURL,c.id,email)).toEqual(otherPreferences);expect(await columns(g)).toEqual(baseline);
  await page.reload();await expect(f.getByTestId('dayplanning-board')).toHaveAttribute('data-ready','true');await expect.poll(()=>columns(f)).toEqual(expected);await otherPage.reload();await expect(g.getByTestId('dayplanning-board')).toHaveAttribute('data-ready','true');expect(await columns(g)).toEqual(baseline);const afterLayouts=(await read(request,baseURL,c.id)).state;expect(afterLayouts.projects).toEqual(dataBefore.projects);expect(afterLayouts.planningAssignments).toEqual(dataBefore.planningAssignments);
  await g.locator('[data-work-act=field]').click();const dialog=g.locator('dialog.dp-dialog');await expect(dialog).toContainText('Alleen een beheerder kan kolommen definiëren');await expect(dialog.locator('[data-save]')).toBeHidden();await expect(dialog.locator('[name=label]')).toBeDisabled();await dialog.locator('[data-close]').click();const before=await read(request,baseURL,c.id),forged=structuredClone(before.state);forged.projects.planboardFields[0].label='Onbevoegde gedeelde definitie';const denied=await other.request.put('/api/state',{headers:headers(baseURL,c.id,email),data:{state:forged,baseVersion:before.version}});expect(denied.status()).toBe(403);expect((await denied.json()).code).toBe('WORK_FIELD_FORBIDDEN');const unchanged=await read(request,baseURL,c.id);expect(unchanged.version).toBe(before.version);expect(unchanged.state.projects.planboardFields).toEqual(before.state.projects.planboardFields);
 }finally{await other.close();}
});

test('A30 an owner/status-filtered action edit and visible queue reorder preserve hidden work, other resources and all dated capacity',async({page,context,request,baseURL})=>{
 const c=await company(request,baseURL),f=await open(page,context,baseURL,c);await f.locator('[data-dp=layout]').selectOption('work-stock');await f.locator('[data-work-filter=workOwner]').selectOption('JAN');await f.locator('[data-work-filter=workStatus]').selectOption('Open');expect(await f.locator('tbody [data-work-row]').evaluateAll(nodes=>nodes.map(node=>node.dataset.workRow))).toEqual(['W:ONE','W:TWO']);await expect(f.locator('[data-work-row="W:HIDDEN"]')).toHaveCount(0);const before=(await read(request,baseURL,c.id)).state,hidden=before.projects.byId.P.planWork.byId['W:HIDDEN'];
 const input=f.locator('[data-work-row="W:ONE"] [data-work-edit=action]');await input.fill('Alleen deze gefilterde actie wijzigen');await input.blur();await expect.poll(async()=>(await read(request,baseURL,c.id)).state.projects.byId.P.planWork.byId['W:ONE'].action).toBe('Alleen deze gefilterde actie wijzigen');await f.locator('[data-dp=layout]').selectOption('work-sequence');const jan=f.locator('[data-work-resource=JAN]');await jan.locator('[data-work-row="W:TWO"] [data-work-act=previous]').click();await expect(jan.locator('[data-work-row]').first()).toHaveAttribute('data-work-row','W:TWO');await settle(page);
 const after=(await read(request,baseURL,c.id)).state;expect(after.projects.byId.P.planWork.byId['W:HIDDEN']).toEqual(hidden);expect(after.planningAssignments).toEqual(before.planningAssignments);expect(after.ganttV2).toEqual(before.ganttV2);expect(after.projects.byId.P.needHours).toBe(100);expect(after.projects.byId.P.planWork.byId['W:TWO'].rankByResource.JAN).toBeLessThan(after.projects.byId.P.planWork.byId['W:ONE'].rankByResource.JAN);await page.reload();await expect(f.getByTestId('dayplanning-board')).toHaveAttribute('data-ready','true');await expect(jan.locator('[data-work-row]').first()).toHaveAttribute('data-work-row','W:TWO');await f.locator('[data-work-filter=workOwner]').selectOption('');await f.locator('[data-work-filter=workStatus]').selectOption('');const piet=f.locator('[data-work-resource=PIET] [data-work-row="W:HIDDEN"]');await expect(piet).toContainText('VERBORGEN-ACTIE-BEHOUDEN');expect((await read(request,baseURL,c.id)).state.projects.byId.P.planWork.byId['W:HIDDEN']).toEqual(hidden);
});

test('A41 split impact protects started and historical bookings, keeps the new part unplanned, and enters official Capacity only after saved planning',async({page,context,request,baseURL},info)=>{
 const c=await company(request,baseURL,state=>{
  delete state.projects.byId.P.planWork;delete state.projects.planboardFields;state.projects.byId.P.start='14-12-2026';state.ganttV2.byProject.P={rows:[{id:'PH',name:'Bronfase',type:'summary',level:0,department:'D'},{id:'LIVE',name:'Begonnen bronwerk',type:'task',parent:'PH',level:1,department:'D',hoursMode:'manual',manualHours:32,hours:32,status:'In uitvoering',progress:25},{id:'HISTORY',name:'Historisch afgerond werk',type:'task',parent:'PH',level:1,department:'D',hoursMode:'manual',manualHours:8,hours:8,status:'Gereed',progress:100},{id:'OPEN',name:'Open overdraagbaar werk',type:'task',parent:'PH',level:1,department:'D',hoursMode:'manual',manualHours:60,hours:60,status:'Niet gestart',progress:0,unscheduled:true}],sched:{LIVE:{start:'2026-12-14',end:'2026-12-14',explicitRange:true},HISTORY:{start:'2026-01-05',end:'2026-01-05',explicitRange:true}},revisions:[]};const make=(id,task,date,start,end,hours,status,actual)=>({id,dayPlanningVersion:1,projectId:'P',ganttTaskId:task,title:id,departmentId:'D',date,startTime:start,endTime:end,hours,requiredPeople:1,employeeIds:['JAN'],resourceBookings:[],requirements:[],source:'manual',hoursSource:'manual-assignment',releaseStatus:'concept',status,actualHours:actual});state.planningAssignments=[make('STARTED','LIVE','2026-12-14','08:00','09:00',1,'bezig',1),make('PAST','HISTORY','2026-01-05','08:00','16:00',8,'gereed',8)];return state;
 });
 let f=await open(page,context,baseURL,c,ADMIN,'projecten');const before=await read(request,baseURL,c.id),bookings=before.state.planningAssignments;await f.locator('#rows tr[data-cws-row-key=P]').click({button:'right'});await f.getByRole('menuitem',{name:'Project splitsen',exact:true}).click();const d=page.getByRole('dialog',{name:'Project splitsen',exact:true});await expect(d).toContainText('2 bestaande boekingen');await expect(d.locator('[data-transfer="task:LIVE"]')).toBeDisabled();await expect(d.locator('[data-transfer="task:HISTORY"]')).toBeDisabled();await expect(d).toContainText('Bestaande datum, inzet, voortgang of vergrendeling blijft bij het bronproject');await d.locator('[name=newName]').fill('Nieuw open deel zonder historie');await d.locator('[data-transfer="task:OPEN"]').fill('40');await expect(d.locator('[data-summary]')).toHaveText('100 uur = 60 origineel + 40 nieuw deel');expect((await read(request,baseURL,c.id)).version).toBe(before.version);
 await d.locator('[data-save]').click();await expect(d).toHaveCount(0);await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');await expect.poll(async()=>Object.keys((await read(request,baseURL,c.id)).state.projects.byId).length).toBe(2);let result=await read(request,baseURL,c.id),child=Object.values(result.state.projects.byId).find(p=>p.id!=='P');expect(child).toMatchObject({name:'Nieuw open deel zonder historie',needHours:40,status:'In te plannen'});expect(result.state.projects.byId.P.needHours).toBe(60);expect(result.state.planningAssignments).toEqual(bookings);expect(result.state.ganttV2.byProject.P.rows.find(row=>row.id==='LIVE')).toEqual(before.state.ganttV2.byProject.P.rows.find(row=>row.id==='LIVE'));expect(result.state.ganttV2.byProject.P.rows.find(row=>row.id==='HISTORY')).toEqual(before.state.ganttV2.byProject.P.rows.find(row=>row.id==='HISTORY'));expect(result.state.ganttV2.byProject[child.id].sched).toEqual({});expect(result.state.ganttV2.byProject[child.id].rows).toEqual([expect.objectContaining({hours:40,progress:0,status:'Niet gestart',unscheduled:true})]);
 f=await switchApp(page,'capaciteit');await expect(f.locator('body')).toHaveAttribute('data-capacity-ready','true');await f.locator('#statusSel').selectOption('Ingepland');await expect(f.locator('[data-row-id="project:'+child.id+'"]')).toHaveCount(0);await f.locator('#statusSel').selectOption('In te plannen');await expect(f.locator('[data-row-id="project:'+child.id+'"]')).toBeVisible();await expect(f.locator('[data-row-id="project:'+child.id+'"] [data-summary-available]')).toHaveText('40');expect((await read(request,baseURL,c.id)).state.planningAssignments).toEqual(bookings);
 f=await switchApp(page,'gantt');await f.locator('#projectSearch').fill(child.nr);await f.locator('#projectResults [data-project-id="'+child.id+'"]').click();await expect(f.locator('#tableRows')).toContainText('Open overdraagbaar werk');expect((await read(request,baseURL,c.id)).state.projects.byId[child.id].status).toBe('In te plannen');await f.locator('.r02-menu>summary').filter({hasText:'Taken & fasen'}).click();await f.locator('[data-trigger=addPhaseBtn]').click();await expect.poll(async()=>(await read(request,baseURL,c.id)).state.projects.byId[child.id].status).toBe('Ingepland');await settle(page);f=await switchApp(page,'capaciteit');await expect(f.locator('body')).toHaveAttribute('data-capacity-ready','true');await f.locator('#statusSel').selectOption('Ingepland');await expect(f.locator('[data-row-id="project:'+child.id+'"]')).toBeVisible();result=await read(request,baseURL,c.id);expect(result.state.planningAssignments).toEqual(bookings);expect(result.state.projects.byId.P.needHours+result.state.projects.byId[child.id].needHours).toBe(100);await info.attach('A41-protected-split-capacity-status',{body:JSON.stringify({source:'P',child:child.id,originalBookingIds:bookings.map(row=>row.id),before:100,sourceHours:60,childHours:40,childInitialStatus:'In te plannen',officialOnlyAfterSavedPhase:true}),contentType:'application/json'});
});

const set=(f,layout,options={})=>f.locator('#cpRoot').evaluate((_,patch)=>CWS_DayPlanningBoard.setState(patch),{layout,date:DAY,scale:'detail',lens:'work',groups:['project','activity'],departmentId:'D',...options});

async function session({browser,request,baseURL},role,exercise){
 const c=await company(request,baseURL,state=>{
   state.projects.byId.Q={id:'Q',nr:'Z-200',name:'Doelproject',needHours:20,status:'In te plannen',deptHours:{D:20}};
   state.projects.order.push('Q');state.projects.deptHours.push({id:'budget-Q',projectId:'Q',deptId:'D',hours:20});
   state.ganttV2.byProject.Q={rows:[],sched:{}};
   state.planningAssignments[0].endTime='11:00';state.planningAssignments[0].hours=3;
   state.planningAssignments.push({...state.planningAssignments[0],id:'OTHER',title:'Ander werkpakket',employeeIds:['PIET'],startTime:'11:00',endTime:'14:00'});
   return state;
 });
 const email=role==='admin'?ADMIN:role+'-'+crypto.randomUUID()+'@example.test';
 if(role!=='admin')await member(request,baseURL,c.id,email,role);
 const context=await browser.newContext({baseURL,hasTouch:true,extraHTTPHeaders:{'X-CWS-Local-User-Email':email}});
 try{
   const page=await context.newPage(),errors=[],writes=[];
   page.on('pageerror',e=>errors.push(e.message));
   const f=await open(page,context,baseURL,c,email);
   const before=await read(request,baseURL,c.id);
   page.on('request',req=>{if(!['GET','HEAD','OPTIONS'].includes(req.method())&&/^\/api\/(state|planboard-revisions|project-split|dayplanning|work-packages|assignments)/.test(new URL(req.url()).pathname))writes.push(req.url());});
   await exercise({page,f,editable:role==='admin'});
   const after=await read(request,baseURL,c.id);
   expect(after.version).toBe(before.version);
   expect(after.state.projects).toEqual(before.state.projects);
   expect(after.state.planningAssignments).toEqual(before.state.planningAssignments);
   expect(writes).toEqual([]);expect(errors).toEqual([]);
 }finally{await context.close();}
}

for(const role of ['admin','viewer']){
 test('A42/A43 '+role+' — booking menu, keyboard, touch and details keep the selected work and permissions across layouts',async({browser,request,baseURL})=>{
  await session({browser,request,baseURL},role,async({page,f,editable})=>{
   for(const layout of ['board','table','classic','calendar','split'])await test.step(layout,async()=>{
    await set(f,layout);
    const row=f.locator('[data-assignment-id="BOOK"]:visible').last(),dialog=f.getByTestId('dp-assignment-dialog'),menu=f.locator('.dp-context-menu');
    const action=key=>menu.locator('[data-context-action='+key+']');
    const check=async()=>{
      await expect(action('details')).toBeVisible();
      for(const key of ['edit','transfer','share','remove','split','people','resources','release'])await expect(action(key)).toHaveCount(editable?1:0);
      if(!editable)await expect(menu.getByRole('menuitem')).toHaveCount(1);
      expect(await row.evaluate(()=>CWS_DayPlanningBoard.getSelectedIds())).toEqual(['BOOK']);
    };
    const details=async()=>{
      await expect(dialog.locator('[name=projectId]')).toHaveValue('P');
      await expect(dialog.locator('[name=title]')).toHaveValue('Boeking met oorspronkelijk recht');
      await expect(dialog.locator('[name=title]')).toBeEditable({editable});
      await expect(dialog.getByTestId('dp-save')).toHaveCount(editable?1:0);
      await page.keyboard.press('Escape');await expect(dialog).toHaveCount(0);
    };
    const target=layout==='table'?row.locator('td').nth(1):layout==='calendar'?row.locator('small'):layout==='classic'?row.locator('td').nth(1):row;
    await target.click({button:'right'});await check();await action('details').click();await details();
    await row.press('Shift+F10');await check();
    if(editable){
      await action('transfer').click();
      const transfer=f.getByTestId('dp-transfer');
      await expect(transfer.locator('[name=targetProjectId]')).toHaveValue('Q');
      await page.keyboard.press('Escape');await expect(transfer).toHaveCount(0);
    }else await page.keyboard.press('Escape');
    await row.locator('[data-action=block-menu]').tap();await check();
    if(editable){
      await action('share').click();
      const share=f.getByTestId('dp-share-dialog');
      await expect(share.locator('.dp-share-work strong')).toHaveText(['Boeking met oorspronkelijk recht']);
      await page.keyboard.press('Escape');await expect(share).toHaveCount(0);
    }else await page.keyboard.press('Escape');
    if(layout==='table'){
      // The project and the booking now have separate double-click targets.
      // Resolve both by identity, independent of the personal column order.
      await row.locator('[data-project-details="P"]').dblclick();
      const project=f.locator('.cws-modal').filter({has:f.locator('[data-project-details-id="P"]')});
      await expect(project).toContainText('GAP-100');
      await expect(project).toContainText('Bronproject Gap');
      await expect(project.locator('input,textarea,select,[contenteditable=true]')).toHaveCount(0);
      await expect(dialog).toHaveCount(0);
      await project.getByRole('button',{name:'Sluiten',exact:true}).last().click();
      await expect(project).toHaveCount(0);
      await row.getByRole('cell',{name:'Boeking met oorspronkelijk recht',exact:true}).dblclick();
    }else await target.dblclick();
    await details();
   });
  });
 });
 for(const layout of ['work-stock','work-sequence'])test('A42/A43 '+role+' — '+layout+' context menu, project identity, work label and custom value',async({browser,request,baseURL})=>{
   await session({browser,request,baseURL},role,async({page,f,editable})=>{
    await set(f,layout);
    const row=f.locator('[data-work-row="W:ONE"]'),menu=f.locator('.pw-menu'),dialog=f.locator('dialog.dp-dialog');
    const check=async()=>{
      await expect(menu.getByRole('menuitem',{name:'Gegevens',exact:true})).toBeVisible();
      await expect(menu.getByRole('menuitem',{name:'Project openen',exact:true})).toBeVisible();
      for(const label of ['Naam wijzigen','Inplannen','Project splitsen'])await expect(menu.getByRole('menuitem',{name:label,exact:true})).toHaveCount(editable?1:0);
    };
    const details=async()=>{
      for(const [key,value] of [['projectName','Bronproject Gap'],['title','Zichtbaar werk één'],['custom-shared','REF-ONE']]){
        await expect(dialog.locator('[name='+key+']')).toHaveValue(value);
        await expect(dialog.locator('[name='+key+']')).toBeEditable({editable});
      }
      await expect(dialog.locator('[data-save]')).toBeVisible({visible:editable});
      await page.keyboard.press('Escape');await expect(dialog).toHaveCount(0);
    };
    await row.locator('strong').dblclick();await details();
    await row.click({button:'right'});await check();await menu.getByRole('menuitem',{name:'Gegevens',exact:true}).click();await details();
    await row.focus();await expect(row).toBeFocused({timeout:1500});await page.keyboard.press('Shift+F10');await check();await page.keyboard.press('Escape');
    await expect(row).toBeFocused();await row.locator('[data-work-act=menu]').tap();await check();await page.keyboard.press('Escape');
    if(layout==='work-stock'){
      const column=f.locator('th[data-work-column="field:shared"]');
      await column.press('Shift+F10');await expect(menu.getByRole('menuitem',{name:'Kolom verbergen',exact:true})).toBeVisible();
      await expect(menu.getByRole('menuitem',{name:'Kolom links invoegen',exact:true})).toHaveCount(editable?1:0);
      await page.keyboard.press('Escape');
    }
   });
 });
}
for(const role of ['admin','viewer'])test('A42/A43 extra '+role+' — Kanban, map, monitor and capacity drill-down respect details and action permissions',async({browser,request,baseURL})=>{
 await session({browser,request,baseURL},role,async({page,f,editable})=>{
  const details=async edit=>{
   const dialog=f.getByTestId('dp-assignment-dialog');
   await expect(dialog.locator('[name=projectId]')).toHaveValue('P');
   await expect(dialog.locator('[name=title]')).toHaveValue('Boeking met oorspronkelijk recht');
   await expect(dialog.locator('[name=title]')).toBeEditable({editable:edit});
   await expect(dialog.getByTestId('dp-save')).toHaveCount(edit?1:0);
   await page.keyboard.press('Escape');await expect(dialog).toHaveCount(0);
  };
  for(const layout of ['kanban','map'])await test.step(layout,async()=>{
   await set(f,layout);
   const item=f.locator('.r02-workcard[data-assignment-id="BOOK"]'),menu=f.locator('.dp-context-menu');
   const check=async()=>{
    await expect(menu.locator('[data-context-action=details]')).toBeVisible();
    for(const action of ['transfer','share','edit','remove'])await expect(menu.locator('[data-context-action='+action+']')).toHaveCount(editable?1:0);
    if(!editable)await expect(menu.getByRole('menuitem')).toHaveCount(1);
    expect(await item.evaluate(()=>CWS_DayPlanningBoard.getSelectedIds())).toEqual(['BOOK']);
    await page.keyboard.press('Escape');await expect(menu).toHaveCount(0);
   };
   await item.locator('header strong').click({button:'right'});await check();await item.press('Shift+F10');await check();
   if(editable){await item.locator('[data-action=block-menu]').tap();await check();}
   else await expect(item.locator('[data-action=block-menu],[data-r02-status]')).toHaveCount(0);
   await item.locator('[data-r02-action=open]').tap();await details(editable);
   await item.locator('header strong').dblclick();await details(editable);
  });
  await set(f,'monitor');
  const monitor=f.locator('.r02-monitor-work [data-r02-item="BOOK"]');
  await expect(monitor.locator('[data-action=block-menu],[data-select-id]')).toHaveCount(0);
  await monitor.locator('[data-r02-action=open]').tap();await details(false);
  await set(f,'heatmap');
  await f.locator('[data-r02-action=heatmap-open][data-id=JAN]').first().tap();
  await expect(f.locator('[data-dp=layout]')).toHaveValue('board');
  const linked=f.locator('.dp-block[data-assignment-id="BOOK"]:visible').last();
  await linked.press('Enter');await details(editable);
 });
});
for(const role of ['admin','viewer'])test('A42/A43 project route '+role+' — sequence opens the canonical project and applies project rights by right click and double click',async({browser,request,baseURL})=>{
 await session({browser,request,baseURL},role,async({page,f,editable})=>{
  await set(f,'work-sequence');
  await f.locator('[data-work-row="W:ONE"] [data-work-act=menu]').tap();
  await f.getByRole('menuitem',{name:'Project openen',exact:true}).click();
  await expect(page.locator('#appFrame')).toHaveAttribute('data-loaded-app','projecten');
  const row=f.locator('#rows tr[data-cws-row-key=P]');
  const check=async()=>{
   await expect(f.locator('#npName')).toHaveValue('Bronproject Gap');
   await expect(f.locator('#npNr')).toHaveValue('GAP-100');
   await expect(f.locator('#npName')).toBeEditable({editable});
   await expect(f.locator('#npSave')).toBeVisible({visible:editable});
   await expect(f.locator('#npDestinations').getByRole('button',{name:'Project splitsen',exact:true})).toHaveCount(editable?1:0);
   await f.locator('#npClose').click();
  };
  await expect(row).toBeVisible();
  await row.click({button:'right'});
  await expect(f.getByRole('menuitem',{name:'Project splitsen',exact:true})).toHaveCount(editable?1:0);
  await f.getByRole('menuitem',{name:editable?'Project openen / bewerken':'Projectgegevens',exact:true}).click();
  await check();
  await row.locator('td[data-key=nr]').dblclick({position:{x:3,y:5}});
  await check();
 });
});
