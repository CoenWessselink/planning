import {openPlanboardMore} from '../helpers/planboard-more.mjs';
import {test,expect} from '@playwright/test';
import {DEFAULT_STATE_JSON} from '../../../functions/api/_shared.js';

const ADMIN='local-admin@cws.test';
const unique=prefix=>`${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2,7)}`;
const headers=(baseURL,email=ADMIN,id='')=>({'X-CWS-Local-User-Email':email,Origin:new URL(baseURL).origin,...(id?{'X-CWS-Company':id,Cookie:'cws_company='+id}:{})});
async function fixture(request,baseURL,email='own@example.test') {
  const created=await request.post('/api/platform',{headers:headers(baseURL),data:{name:unique('Uitnodigingen'),ownerEmail:ADMIN,status:'active'}});
  expect(created.status(),await created.text()).toBe(201);const company=(await created.json()).company;
  const before=await request.get('/api/state?payload=raw-state',{headers:headers(baseURL,ADMIN,company.id)});expect(before.ok(),await before.text()).toBe(true);
  const state=JSON.parse(DEFAULT_STATE_JSON);
  state.projects={order:['P-A','P-B'],byId:{'P-A':{id:'P-A',nr:'A-01',name:'Project Alfa',status:'In te plannen',start:'2026-12-07'},'P-B':{id:'P-B',nr:'B-01',name:'Project Beta',status:'In te plannen',start:'2026-12-07'}},deptHours:[]};
  state.departments={order:['ENG','MONT'],byId:{ENG:{id:'ENG',name:'Engineering',active:true,color:'c1'},MONT:{id:'MONT',name:'Montage',active:true,color:'c2'}}};
  state.settings.tables.departments=Object.values(state.departments.byId);
  state.resources={order:['OWN','OTHER'],byId:{OWN:{id:'OWN',type:'employee',name:'Eigen medewerker',email,dept:'MONT',active:true},OTHER:{id:'OTHER',type:'employee',name:'Andere medewerker',email:'other@example.test',dept:'ENG',active:true}}};
  for(const pid of state.projects.order)state.ganttV2.byProject[pid]={rows:[{id:pid+'-OWN',name:'Eigen montagetaak',type:'task',department:'MONT',employeeIds:['OWN'],resourceId:'OWN',duration:2,manualHours:16,hours:16,start:'2026-12-07',end:'2026-12-08',progress:0,status:'gepland'},{id:pid+'-OTHER',name:'Andere engineeringtaak',type:'task',department:'ENG',employeeIds:['OTHER'],resourceId:'OTHER',duration:2,manualHours:16,hours:16,start:'2026-12-09',end:'2026-12-10',progress:0,status:'gepland'}],sched:{[pid+'-OWN']:{start:'2026-12-07',end:'2026-12-08',workdays:2},[pid+'-OTHER']:{start:'2026-12-09',end:'2026-12-10',workdays:2}}};
  const saved=await request.put('/api/state',{headers:headers(baseURL,ADMIN,company.id),data:{baseVersion:Number(before.headers()['x-cws-version']),state}});expect(saved.ok(),await saved.text()).toBe(true);
  return company;
}
async function select(context,baseURL,id,email=ADMIN) {const r=await context.request.post('/api/companies',{headers:headers(baseURL,email),data:{action:'select',companyId:id}});expect(r.ok(),await r.text()).toBe(true);}
async function app(page,id='projecten',extra='') {await page.goto('/index.html?app='+id+extra,{waitUntil:'domcontentloaded'});await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');await expect(page.locator('#appFrame')).toHaveAttribute('data-loaded-app',id);return page.frameLocator('#appFrame');}
async function invite(request,baseURL,company,email,projectId,projectRole='viewer',scopeKind='project',departmentIds=[]) {const r=await request.post('/api/invitations',{headers:headers(baseURL,ADMIN,company.id),data:{email,displayName:'Testgebruiker',projectId,projectRole,scopeKind,departmentIds}});expect(r.status(),await r.text()).toBe(201);return r.json();}
async function guestContext(browser,baseURL,email) {return browser.newContext({baseURL,extraHTTPHeaders:{'X-CWS-Local-User-Email':email}});}
async function accept(context,baseURL,email,inv) {const token=new URL(inv.inviteUrl).searchParams.get('token'),r=await context.request.post('/api/invitations',{headers:headers(baseURL,email),data:{action:'accept',token}});expect(r.ok(),await r.text()).toBe(true);return r.json();}

async function expectPlanningOnly(page) {
  await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');
  await expect(page.locator('#appFrame')).toHaveAttribute('data-loaded-app','gantt');
  const navigation=['#openApps','button.company-switch','.r02-topnav','#mobileBottomNav',
    '.r02-search','#deptToggle','#notificationsButton','#helpButton','#appsBackdrop',
    '#mobileMoreSheet','#globalSearchBackdrop'];
  await expect(page.locator(navigation.map(selector=>selector+':visible').join(','))).toHaveCount(0);
  if(page.viewportSize().width<768){
    await expect(page.locator('html')).toHaveAttribute('data-mobile-mode','view');
    await page.locator('#mobileTop [data-mobile-action=navigation]').click();
    const nav=page.locator('#mobileSheet');
    await expect(nav.locator('[data-destination], [data-mobile-action=apps], [data-mobile-action=company], [data-mobile-action=account]')).toHaveCount(0);
    await expect(nav.locator('[data-mobile-action=logout]')).toBeVisible();
    await nav.locator('[data-mobile-action=close]').click();
    await expect(page.locator('#mobileDock [data-mobile-action=search]')).toHaveCount(0);
  }else await expect(page.locator('#logoutButton')).toBeVisible();
  await expect(page.frameLocator('#appFrame').getByRole('link',{name:'CWS Materiaal ↗',exact:true})).toHaveCount(0);
  expect(await page.evaluate(()=>({
    scope:CWS.getCurrentUser().accessScope,
    menu:Permissions.can(null,'open_apps_menu'),
    active:Router.getActiveApp(),
    enabled:Object.keys(Router.appFrames).filter(id=>CWSCompany.moduleAllowed(id)),
    switchable:Object.keys(Router.appFrames).filter(appId=>Permissions.can(null,'switch_app',{appId}))
  }))).toEqual({scope:'projects',menu:false,active:'gantt',enabled:['gantt'],switchable:['gantt']});
}

test('project invitation selection and honest mail result work on desktop and phone, without changing planning',async({page,context,request,baseURL},info)=>{
  const company=await fixture(request,baseURL);
  for(const [email,displayName,departmentId] of [['montage@example.test','Montage collega','MONT'],['engineering@example.test','Engineering collega','ENG']]){
    const member=await request.put('/api/users',{headers:headers(baseURL,ADMIN,company.id),data:{email,displayName,role:'afdelingsplanner',departmentIds:[departmentId],active:true}});expect(member.ok(),await member.text()).toBe(true);
  }
  await select(context,baseURL,company.id);const f=await app(page);
  await f.locator('#pa-project-select').selectOption('P-B');await f.locator('[data-pa-open=invite]').click();
  const dlg=page.locator('#projectAccessDialog');await expect(dlg.locator('#pa-subtitle')).toHaveText('Project Beta');
  for(const width of [1440,390]){await page.setViewportSize({width,height:900});const box=await dlg.boundingBox();expect(box.x).toBeGreaterThanOrEqual(0);expect(box.x+box.width).toBeLessThanOrEqual(width);await info.attach('uitnodigen-'+width,{body:await page.screenshot(),contentType:'image/png'});}
  await dlg.locator('#pa-group summary').click();await dlg.locator('#pa-company-filter').selectOption(company.name);await dlg.locator('#pa-dept-filter').selectOption('MONT');
  await expect(dlg.locator('#pa-matches button')).toHaveCount(1);await expect(dlg.locator('#pa-matches button')).toBeDisabled();
  await dlg.locator('#pa-group summary').click();
  await dlg.locator('#pa-search').fill('first@example.test; second@example.test; second@example.test');await dlg.locator('#pa-search').press('Enter');
  await expect(dlg.locator('#pa-picked .pa-choice')).toHaveCount(2);
  await dlg.getByRole('combobox',{name:'Rechten first@example.test',exact:true}).selectOption('member');await expect(dlg.locator('#pa-picked')).toContainText('eigen toegewezen taken');
  for(const email of ['first@example.test','second@example.test'])await dlg.getByRole('combobox',{name:'Rechten '+email,exact:true}).selectOption('planner');
  await dlg.locator('#pa-options summary').click();await dlg.locator('#pa-scope').selectOption('departments');await dlg.locator('[name=departmentIds][value=MONT]').check();
  await dlg.locator('#pa-message').locator('..').locator('summary').click();await dlg.locator('#pa-message').fill('Graag de montageplanning controleren.');
  await dlg.locator('[data-pa-action=send-invites]').click();await expect(dlg.getByRole('heading',{name:'Resultaat per persoon'})).toBeVisible();await expect(dlg.locator('.pa-person')).toHaveCount(2);await expect(dlg).toContainText('Niet verstuurd · link beschikbaar');
  const result=await request.get('/api/project-members?projectId=P-B',{headers:headers(baseURL,ADMIN,company.id)});const data=await result.json();expect(data.invitations.map(i=>i.email).sort()).toEqual(['first@example.test','second@example.test']);expect(data.invitations.every(i=>i.projectRole==='planner'&&i.scopeKind==='departments'&&i.departmentIds.join()==='MONT')).toBe(true);
  const state=await request.get('/api/state?payload=raw-state',{headers:headers(baseURL,ADMIN,company.id)});expect(Object.keys((await state.json()).projects.byId)).toEqual(['P-A','P-B']);
});

test('acceptance preserves language and opens only the invited Gantt without company navigation on desktop and phone',async({browser,request,baseURL},info)=>{
  const email=unique('guest')+'@example.test',company=await fixture(request,baseURL,email),inv=await invite(request,baseURL,company,email,'P-B');const context=await guestContext(browser,baseURL,email);try{
    const page=await context.newPage();const token=new URL(inv.inviteUrl).searchParams.get('token');await page.goto('/uitnodiging/?token='+token+'&lang=en');await expect(page.getByRole('button',{name:'Accept invitation',exact:true})).toBeVisible();await expect(page.locator('#portalMain')).toContainText('Project Beta');await expect(page.locator('#portalMain')).toContainText('View only');
    await expect(page.locator('.portal-navigation')).toBeHidden();
    await expect(page.locator('.portal-header .brand')).not.toHaveAttribute('href','/beheer/');
    await expect(page.locator('.portal-header .header-link')).toBeHidden();
    await page.getByRole('button',{name:'Accept invitation',exact:true}).click();await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');await expect(page.locator('#appFrame')).toHaveAttribute('data-loaded-app','gantt');expect(new URL(page.url()).searchParams.get('lang')).toBe('en');
    const actual=await page.evaluate(()=>({user:CWS.getCurrentUser(),ids:Object.keys(CWS.getState().projects.byId),pid:document.getElementById('appFrame').contentWindow.CWS_GanttFrameAPI.getProjectId()}));expect(actual.ids).toEqual(['P-B']);expect(actual.pid).toBe('P-B');expect(actual.user.accessScope).toBe('projects');expect(actual.user.projectGrants[0].role).toBe('viewer');await expect(page.frameLocator('#appFrame').locator('#addTaskBtn')).toBeDisabled();expect(page.url()).not.toContain('betalen');
    expect(await page.evaluate(()=>CWSCompany.get().isPlatformAdmin)).toBe(false);
    expect(await page.evaluate(()=>CWS_ProjectAccess.allowed('view_planning',{projectId:'P-A'}))).toBe(false);
    expect(await page.evaluate(()=>CWS_ProjectAccess.allowed('view_planning',{projectId:'P-B'}))).toBe(true);
    expect(await page.evaluate(()=>CWS_RevisionBridge.canPublish())).toBe(false);
    await expect(page.frameLocator('#appFrame').locator('[data-pa-open=invite]')).toHaveCount(0);
    const frame=page.frameLocator('#appFrame');
    for(const width of [1440,390]){
      await page.setViewportSize({width,height:900});
      if(width===390)await page.reload();
      await expectPlanningOnly(page);
      if(width===390){
        await page.locator('#mobileDock [data-mobile-action=more]').click();
        await expect(page.locator('#mobileSheet [data-mobile-action=mode]')).toHaveCount(0);
      }
      const print=width===390?page.locator('#mobileSheet [data-mobile-action=print]'):frame.locator('#projectGanttReader .reader-print');
      await expect(print).toBeVisible();
      await expect(frame.locator('#projectSel')).toHaveValue('P-B');
      await expect(frame.locator('[data-pa-open=people]')).toBeHidden();
      await page.keyboard.press('Control+k');
      await expect(page.locator('#globalSearchBackdrop')).toBeHidden();
      await print.press('Control+k');
      if(width===390){
        await page.locator('#mobileSheet [data-mobile-action=close]').click();
        await frame.locator('#mobileProjectSel').press('Control+k');
      }
      await expect(page.locator('#globalSearchBackdrop')).toBeHidden();
      await info.attach('invited-viewer-'+width,{body:await page.screenshot(),contentType:'image/png'});
    }
    const projection=await context.request.get('/api/state?payload=raw-state',{headers:headers(baseURL,email,company.id)});expect(projection.ok()).toBe(true);const projected=await projection.json();expect(Object.keys(projected.projects.byId)).toEqual(['P-B']);
    const fullBefore=await request.get('/api/state?payload=raw-state',{headers:headers(baseURL,ADMIN,company.id)});expect(fullBefore.ok()).toBe(true);const baseline=await fullBefore.json();
    projected.planningAssignments.push({id:'DENIED-DAYPLANNING',projectId:'P-B',departmentId:'MONT',title:'Forbidden viewer booking',date:'2026-12-07',startTime:'13:00',endTime:'13:30',hours:0.5,employeeIds:[],resourceBookings:[],source:'manual',hoursSource:'manual-assignment'});
    const denied=await context.request.put('/api/state',{headers:headers(baseURL,email,company.id),data:{baseVersion:Number(projection.headers()['x-cws-version']),state:projected}});expect(denied.status(),await denied.text()).toBe(403);
    const fullAfter=await request.get('/api/state?payload=raw-state',{headers:headers(baseURL,ADMIN,company.id)});expect(fullAfter.ok()).toBe(true);const unchanged=await fullAfter.json();
    expect({projects:unchanged.projects,gantt:unchanged.ganttV2,assignments:unchanged.planningAssignments}).toEqual({projects:baseline.projects,gantt:baseline.ganttV2,assignments:baseline.planningAssignments});
  }finally{await context.close();}
});

test('a project guest stays in Gantt on direct module links and scripted navigation',async({browser,request,baseURL})=>{
  const email=unique('guest-routes')+'@example.test',company=await fixture(request,baseURL,email);
  const guest=await guestContext(browser,baseURL,email);
  try{
    await accept(guest,baseURL,email,await invite(request,baseURL,company,email,'P-B','planner'));
    const page=await guest.newPage(),blockedFrames=[];
    page.on('request',req=>{
      const path=new URL(req.url()).pathname;
      if(req.isNavigationRequest() && path.startsWith('/layers/') && !/^\/layers\/laag4_gantt(?:\.html)?$/.test(path))blockedFrames.push(path);
    });
    const forbidden=['projecten','capaciteit','capaciteit-dagplanning','instellingen'];
    for(const [index,url] of ['/app/',...forbidden.map(id=>'/index.html?app='+id),'/index.html#/projecten','/beheer/?tab=bestanden'].entries()){
      await page.setViewportSize({width:index%2===0?390:1440,height:900});
      await page.goto(url);
      await expectPlanningOnly(page);
      await expect(page.frameLocator('#appFrame').locator('#projectSel')).toHaveValue('P-B');
      expect(await page.evaluate(()=>Object.keys(CWS.getState().projects.byId))).toEqual(['P-B']);
    }
    await page.evaluate(ids=>{
      for(const id of ids)Router.loadApp(id);
      AppsMenu.show();
    },forbidden);
    await expectPlanningOnly(page);
    expect(blockedFrames).toEqual([]);
    await page.goto('/layers/laag5_capaciteit.html?lang=de');
    await expectPlanningOnly(page);
    expect(new URL(page.url()).searchParams.get('app')).toBe('gantt');
    expect(new URL(page.url()).searchParams.get('lang')).toBe('de');
  }finally{await guest.close();}
});

test('a full company viewer retains normal navigation and read-only daily planning',async({browser,request,baseURL},info)=>{
  const email=unique('company-viewer')+'@example.test',company=await fixture(request,baseURL,email);
  const member=await request.put('/api/users',{headers:headers(baseURL,ADMIN,company.id),data:{email,displayName:'Lezer',role:'viewer',active:true}});
  expect(member.ok(),await member.text()).toBe(true);
  const context=await guestContext(browser,baseURL,email);
  try{
    await select(context,baseURL,company.id,email);
    const page=await context.newPage();
    await page.setViewportSize({width:1440,height:900});
    await app(page,'gantt','&lang=en');
    expect(await page.evaluate(()=>CWS.getCurrentUser().accessScope)).toBe('company');
    await expect(page.locator('[data-top-app=projecten]')).toBeVisible();
    await expect(page.locator('[data-top-app=capaciteit]')).toBeVisible();
    await page.locator('#openApps').click();
    await page.locator('#appsSearch').fill('Daily planning');
    const shortcut=page.locator('#appsBackdrop [data-app-id="capaciteit-dagplanning"]');
    await expect(shortcut).toBeVisible();await expect(shortcut).toContainText('Daily planning');
    const menuPath=info.outputPath('company-viewer-daily-planning-menu-en.png');await page.screenshot({path:menuPath});await info.attach('company-viewer-daily-planning-menu-en',{path:menuPath,contentType:'image/png'});
    await shortcut.click();await expect(page.locator('#appFrame')).toHaveAttribute('data-loaded-app','capaciteit-dagplanning');
    const frame=page.frameLocator('#appFrame');await expect(frame.getByTestId('dayplanning-board')).toHaveAttribute('data-ready','true');await expect(frame.locator('html')).toHaveAttribute('lang','en');
    const selectedDay=()=>frame.locator('[data-dp="date"]').evaluate(node=>node.ownerDocument.defaultView.CWS_DayPlanningBoard.getState().date);
    // Reproduce WebKit's input-only native date selection in all browsers.
    await frame.locator('[data-dp="date"]').evaluate(node=>{
      node.value='2026-12-09';
      node.dispatchEvent(new Event('input',{bubbles:true}));
    });
    await expect.poll(selectedDay).toBe('2026-12-09');
    await frame.locator('[data-dp="date"]').fill('2026-12-07');
    await expect.poll(selectedDay).toBe('2026-12-07');
    await expect(frame.locator('.dp-desktop-content')).toContainText('Project Beta');await expect(frame.locator('.dp-desktop-content')).toContainText('Project Alfa');
    expect(await page.evaluate(()=>Object.keys(CWS.getState().projects.byId))).toEqual(['P-A','P-B']);
    await frame.locator('[data-action="filters"]').click();
    expect(await frame.locator('[data-dp="projectId"] option').evaluateAll(nodes=>nodes.map(node=>node.value))).toEqual(['','P-A','P-B']);
    const more=await openPlanboardMore(frame);
    await expect(frame.getByRole('link',{name:'CWS Materiaal ↗',exact:true})).toBeVisible();
    await more.click();
    await expect(more).toHaveAttribute('aria-expanded','false');
    await expect(frame.locator('[data-action="add-assignment"]')).toBeHidden();
    const boardPath=info.outputPath('company-viewer-daily-planning-board-en.png');await page.screenshot({path:boardPath});await info.attach('company-viewer-daily-planning-board-en',{path:boardPath,contentType:'image/png'});
    await frame.locator('.dp-block').first().dblclick({position:{x:35,y:18}});
    const detail=frame.getByTestId('dp-assignment-dialog');await expect(detail).toBeVisible();await expect(detail.locator('[name="title"]')).toHaveAttribute('readonly','');await expect(detail.getByTestId('dp-save')).toHaveCount(0);await detail.locator('.dp-dialog-close').click();
    await openPlanboardMore(frame);
    await frame.locator('button[data-scale="detail"]').click();
    await frame.locator('[data-dp="date"]').fill('2026-12-11');
    await frame.locator('button[data-lens="people"]').click();
    const emptyTrack=frame.locator('.dp-track').filter({hasNot:frame.locator('.dp-block')}).first();
    await expect(frame.getByTestId('dayplanning-board')).toHaveAttribute('data-scale','detail');
    await expect(frame.locator('[data-dp="date"]')).toHaveValue('2026-12-11');
    await expect(emptyTrack).toBeVisible();
    await emptyTrack.dblclick({position:{x:120,y:20}});
    await expect(frame.getByTestId('dp-assignment-dialog')).toHaveCount(0);
  }finally{await context.close();}
});

test('a planner invitation opens live Gantt, saves normal edits and reopens without stale filters or re-acceptance',async({browser,request,baseURL})=>{
  const email=unique('open-planner')+'@example.test',company=await fixture(request,baseURL,email);
  const guest=await guestContext(browser,baseURL,email);
  try{
    await accept(guest,baseURL,email,await invite(request,baseURL,company,email,'P-A'));
    const edit=await invite(request,baseURL,company,email,'P-B','planner');
    const link='/uitnodiging/'+new URL(edit.inviteUrl).search;
    const page=await guest.newPage(),f=page.frameLocator('#appFrame');
    const accepts=[];
    page.on('request',req=>{if(req.method()==='POST'&&new URL(req.url()).pathname==='/api/invitations')accepts.push(req.postDataJSON().action);});
    await page.goto(link);
    await expect(page.locator('#portalMain')).toContainText('Planning bewerken');
    await page.locator('[data-action="accept-invite"]').click();
    const checkLive=async()=>{
      await expectPlanningOnly(page);
      await expect(f.locator('[data-pa-open=people]')).toBeHidden();
      await expect(f.locator('#projectSel')).toHaveValue('P-B');
      await expect(f.locator('#addTaskBtn')).toBeEnabled();
      await expect(f.locator('#addPhaseBtn')).toBeEnabled();
      await expect(f.locator('#tableRows tr[data-id="P-B-OWN"]')).toHaveAttribute('draggable','true');
      await expect(f.locator('.bar[data-id="P-B-OTHER"]')).toBeVisible();
      await expect(f.locator('#saveRevisionBtn')).toBeDisabled();
      await expect(f.locator('[data-pa-open=invite]')).toHaveCount(0);
      await expect(page.locator('#rolePill')).toHaveText('Planning bewerken');
      expect(new URL(page.url()).searchParams.has('token')).toBe(false);
    };
    await checkLive();
    await f.locator('.bar[data-id="P-B-OWN"]').dblclick();
    await f.locator('#mName').fill('Gewijzigd door uitgenodigde planner');
    await f.locator('#modalSave').click();
    const scope=headers(baseURL,ADMIN,company.id);
    await expect.poll(async()=>{
      const saved=await request.get('/api/state?payload=raw-state',{headers:scope});
      return (await saved.json()).ganttV2.byProject['P-B'].rows[0].name;
    }).toBe('Gewijzigd door uitgenodigde planner');
    await expect(page.locator('#storagePill')).toHaveText('Alles opgeslagen');
    await f.locator('#addTaskBtn').click();
    await f.locator('#mName').fill('Extra taak via bewerken');
    await f.locator('#mDur').fill('4');
    await f.locator('#modalSave').click();
    await expect.poll(async()=>{
      const saved=await request.get('/api/state?payload=raw-state',{headers:scope});
      const models=(await saved.json()).ganttV2.byProject;
      return [models['P-B'].rows.find(row=>row.name==='Extra taak via bewerken')?.duration,models['P-A'].rows.length];
    }).toEqual([4,2]);
    await expect(page.locator('#storagePill')).toHaveText('Alles opgeslagen');
    await f.locator('#deptSel').selectOption('MONT');
    await expect(f.locator('.bar[data-id="P-B-OTHER"]')).toHaveCount(0);
    await page.goto(link);
    await checkLive();
    expect(accepts).toEqual(['accept']);
    const revoke=await request.post('/api/project-members',{headers:scope,data:{action:'revoke',email,projectId:'P-B'}});
    expect(revoke.ok(),await revoke.text()).toBe(true);
    await page.goto(link);
    await expect(page.locator('#portalMain')).toContainText('Dit gedeelde project is niet meer beschikbaar.');
    await expect(page.locator('#appFrame')).toHaveCount(0);
  }finally{await guest.close();}
});

test('an accepted invitation to another company only switches to the intended project after selecting Open',async({browser,request,baseURL})=>{
  const email=unique('reopen-planner')+'@example.test',first=await fixture(request,baseURL,email),second=await fixture(request,baseURL,email);
  const guest=await guestContext(browser,baseURL,email);
  try{
    const edit=await invite(request,baseURL,first,email,'P-B','manager');
    await accept(guest,baseURL,email,edit);
    await accept(guest,baseURL,email,await invite(request,baseURL,second,email,'P-B'));
    const page=await guest.newPage(),f=page.frameLocator('#appFrame');
    const link=new URL(edit.inviteUrl);link.searchParams.set('lang','en');
    await page.goto(link.pathname+link.search);
    await expect(page.locator('#companyLabel')).toHaveText(second.name);
    await expect(page.locator('#portalMain')).toContainText(first.name);
    await page.getByRole('button',{name:'Open project',exact:true}).click();
    await expect(page.locator('#appFrame')).toHaveAttribute('data-loaded-app','gantt');
    await expect(f.locator('#projectSel')).toHaveValue('P-B');
    await expect(f.locator('#addTaskBtn')).toBeEnabled();
    await expectPlanningOnly(page);
    await expect(f.locator('[data-pa-open=people]')).toBeVisible();
    await expect(f.locator('[data-pa-open=invite]')).toBeVisible();
    await expect(page.locator('#rolePill')).toHaveText('Manage project');
    expect(await page.evaluate(()=>window.CWSCompany.get().companyId)).toBe(first.id);
  }finally{await guest.close();}
});

test('a planner with a department invitation can edit the assigned rows without revealing other work',async({browser,request,baseURL})=>{
  const email=unique('open-dept')+'@example.test',company=await fixture(request,baseURL,email);
  const guest=await guestContext(browser,baseURL,email);
  try{
    const edit=await invite(request,baseURL,company,email,'P-B','planner','departments',['MONT']);
    const page=await guest.newPage(),f=page.frameLocator('#appFrame');
    await page.goto('/uitnodiging/'+new URL(edit.inviteUrl).search);
    await page.locator('[data-action="accept-invite"]').click();
    await expect(page.locator('#appFrame')).toHaveAttribute('data-loaded-app','gantt');
    await expect(f.locator('#projectSel')).toHaveValue('P-B');
    await expect(f.locator('#addTaskBtn')).toBeEnabled();
    await expect(f.locator('.bar[data-id="P-B-OTHER"]')).toHaveCount(0);
    await f.locator('.bar[data-id="P-B-OWN"]').dblclick();
    await f.locator('#mName').fill('Gewijzigde montagetaak');
    await f.locator('#modalSave').click();
    const scope=headers(baseURL,ADMIN,company.id);
    await expect.poll(async()=>{
      const saved=await request.get('/api/state?payload=raw-state',{headers:scope});
      return (await saved.json()).ganttV2.byProject['P-B'].rows.map(row=>row.name);
    }).toEqual(['Gewijzigde montagetaak','Andere engineeringtaak']);
    await expect(page.locator('#storagePill')).toHaveText('Alles opgeslagen');
  }finally{await guest.close();}
});

test('mixed project grants enable planning only for the selected permitted project',async({browser,request,baseURL})=>{
  const email=unique('planner')+'@example.test',company=await fixture(request,baseURL,email),view=await invite(request,baseURL,company,email,'P-A'),edit=await invite(request,baseURL,company,email,'P-B','planner');const context=await guestContext(browser,baseURL,email);try{await accept(context,baseURL,email,view);await accept(context,baseURL,email,edit);const page=await context.newPage(),f=await app(page,'gantt','&projectId=P-A');await expect(f.locator('#addTaskBtn')).toBeDisabled();await f.locator('#projectSearch').fill('Project Beta');await f.locator('.project-result[data-project-id="P-B"]').click();await expect(f.locator('#addTaskBtn')).toBeEnabled();
    await f.locator('.bar[data-id="P-B-OWN"]').dblclick();await f.locator('#mName').fill('Planning door projectplanner');await f.locator('#modalSave').click();
    await expect.poll(async()=>{const r=await request.get('/api/state?payload=raw-state',{headers:headers(baseURL,ADMIN,company.id)});return (await r.json()).ganttV2.byProject['P-B'].rows[0].name;}).toBe('Planning door projectplanner');
    await expect(page.locator('#storagePill')).toHaveText('Alles opgeslagen');await expect(f.getByRole('button',{name:'Mensen uitnodigen',exact:true})).toHaveCount(0);await f.locator('#projectSearch').fill('Project Alfa');await f.locator('.project-result[data-project-id="P-A"]').click();await expect(f.locator('#addTaskBtn')).toBeDisabled();
  }finally{await context.close();}
});

test('own-task member updates progress in the project dialog and hidden work remains unchanged',async({browser,request,baseURL})=>{
  const email=unique('member')+'@example.test',company=await fixture(request,baseURL,email),inv=await invite(request,baseURL,company,email,'P-B','member','own');const context=await guestContext(browser,baseURL,email);try{await accept(context,baseURL,email,inv);const page=await context.newPage(),f=await app(page,'gantt','&projectId=P-B');
    await expectPlanningOnly(page);
    await expect(f.locator('[data-pa-open=people]')).toBeHidden();
    await f.getByRole('button',{name:'Mijn taken bijwerken',exact:true}).click();const dlg=page.locator('#projectAccessDialog');
    await expect(dlg.locator('[data-pa-action=overview]')).toBeHidden();
    await expect(dlg.locator('.pa-task')).toHaveCount(1);await expect(dlg).not.toContainText('Andere engineeringtaak');await dlg.locator('[name=progress]').fill('65');await dlg.locator('[name=status]').selectOption('bezig');await dlg.locator('[name=notes]').fill('Montage gestart.');await dlg.getByRole('button',{name:'Opslaan',exact:true}).click();await expect(dlg.locator('.pa-task-result')).toHaveText('Opgeslagen');
    const result=await request.get('/api/state?payload=raw-state',{headers:headers(baseURL,ADMIN,company.id)}),state=await result.json();expect(state.ganttV2.byProject['P-B'].rows[0].progress).toBe(65);expect(state.ganttV2.byProject['P-B'].rows[0].notes).toBe('Montage gestart.');expect(state.ganttV2.byProject['P-B'].rows[1].progress).toBe(0);expect(state.ganttV2.byProject['P-A'].rows[0].progress).toBe(0);
  }finally{await context.close();}
});

test('project access can be changed and revoked in the overview and revocation reaches an already open guest',async({page,context,browser,request,baseURL})=>{
  const email=unique('revoke')+'@example.test',company=await fixture(request,baseURL,email),inv=await invite(request,baseURL,company,email,'P-A');const guest=await guestContext(browser,baseURL,email);try{await accept(guest,baseURL,email,inv);const guestPage=await guest.newPage();await app(guestPage,'gantt','&projectId=P-A');await select(context,baseURL,company.id);const f=await app(page);await f.locator('#pa-project-select').selectOption('P-A');await f.locator('[data-pa-open=people]').click();const dlg=page.locator('#projectAccessDialog');await dlg.locator('.pa-directory-table tr').filter({hasText:email}).locator('summary').click();await dlg.locator('.pa-directory-table tr').filter({hasText:email}).locator('[data-pa-action=edit-member]').click();await dlg.locator('#pa-role').selectOption('planner');await dlg.getByRole('button',{name:'Opslaan',exact:true}).click();const row=page.locator('#projectAccessDialog .pa-directory-table tr').filter({hasText:email});await expect(row).toContainText('Planning bewerken');await row.locator('summary').click();await row.locator('[data-pa-action=revoke-member]').click();await page.locator('#projectAccessDialog [data-pa-action=confirm-action]').click();await expect(row).toContainText('Ingetrokken');const check=await guest.request.get('/api/state?payload=raw-state',{headers:headers(baseURL,email,company.id)});expect(check.status()).toBe(403);expect(await guestPage.evaluate(()=>fetch('/api/state?payload=raw-state').then(response=>response.status))).toBe(403);await expect(guestPage.locator('body')).toHaveAttribute('data-company-blocked','true');await expect(guestPage.getByRole('button',{name:'Opnieuw openen',exact:true})).toBeVisible();
  }finally{await guest.close();}
});

for(const [locale,heading,review] of [['en','Invite participants','Send invitations'],['de','Teilnehmer einladen','Einladungen senden']])test('project invitation form uses '+locale+' consistently',async({page,context,request,baseURL})=>{const company=await fixture(request,baseURL);await select(context,baseURL,company.id);const f=await app(page,'projecten','&lang='+locale);await f.locator('[data-pa-open=invite]').click();await expect(page.locator('#pa-title')).toHaveText(heading);await expect(page.locator('#projectAccessDialog').getByRole('button',{name:review,exact:true})).toBeVisible();await expect(page.locator('#projectAccessDialog')).not.toContainText('Mensen uitnodigen');});


test('existing company viewer receives additive editing in one project and stays viewer elsewhere',async({browser,request,baseURL})=>{
  const email=unique('existing-viewer')+'@example.test',company=await fixture(request,baseURL,email);
  const member=await request.put('/api/users',{headers:headers(baseURL,ADMIN,company.id),data:{email,displayName:'Bestaande kijker',role:'viewer',active:true}});expect(member.ok(),await member.text()).toBe(true);
  const invitation=await invite(request,baseURL,company,email,'P-B','planner');const context=await guestContext(browser,baseURL,email);
  try{await accept(context,baseURL,email,invitation);const page=await context.newPage(),f=await app(page,'gantt','&projectId=P-B');
    await expect.poll(()=>page.evaluate(()=>document.getElementById('appFrame').contentWindow.CWS_GanttFrameAPI.getProjectId())).toBe('P-B');
    expect(await page.evaluate(()=>({role:CWS.getCurrentUser().role,accessScope:CWS.getCurrentUser().accessScope,projects:Object.keys(CWS.getState().projects.byId)}))).toEqual({role:'viewer',accessScope:'company',projects:['P-A','P-B']});
    await f.locator('#projectSearch').fill('Project Alfa');await f.locator('.project-result[data-project-id="P-A"]').click();await expect(f.locator('#addTaskBtn')).toBeDisabled();
    await f.locator('#projectSearch').fill('Project Beta');await f.locator('.project-result[data-project-id="P-B"]').click();await expect(f.locator('#addTaskBtn')).toBeEnabled();
    await f.locator('.bar[data-id="P-B-OWN"]').dblclick();await f.locator('#mName').fill('Bestaande kijker met projectrecht');await f.locator('#modalSave').click();
    await expect.poll(async()=>{const r=await request.get('/api/state?payload=raw-state',{headers:headers(baseURL,ADMIN,company.id)});return (await r.json()).ganttV2.byProject['P-B'].rows[0].name;}).toBe('Bestaande kijker met projectrecht');await expect(page.locator('#storagePill')).toHaveText('Alles opgeslagen');
    await f.locator('#projectSearch').fill('Project Alfa');await f.locator('.project-result[data-project-id="P-A"]').click();await expect(f.locator('#addTaskBtn')).toBeDisabled();
  }finally{await context.close();}
});

test('board and Gantt share period presets and deduplicate active crew members, departments and typed addresses',async({page,context,request,baseURL})=>{
  const address='crew-member@example.test',company=await fixture(request,baseURL,address);
  const scope=headers(baseURL,ADMIN,company.id);
  const member=await request.put('/api/users',{headers:scope,data:{email:address,displayName:'Crew member',role:'afdelingsplanner',departmentIds:['MONT'],active:true}});
  expect(member.ok(),await member.text()).toBe(true);
  const boardId='crew-publish';
  const create=await request.post('/api/planboards',{headers:scope,data:{action:'create',boardId,version:0,
    requestId:boardId,name:'Weekplan',document:{view:'list',columns:[{id:'date',name:'Datum'},{id:'a',name:'Naam'}],
      rows:[{id:'r1',cells:{date:'2026-12-10',a:'Montage A'}},{id:'r2',cells:{date:'2026-12-28',a:'Montage B'}}]}}});
  expect(create.ok(),await create.text()).toBe(true);
  await select(context,baseURL,company.id);
  const gantt=await app(page,'gantt','&projectId=P-A');
  await gantt.locator('.r02-menu>summary').filter({hasText:'Revisies'}).click();
  await gantt.locator('#saveRevisionBtn').click();
  await gantt.locator('#revStart').fill('2028-02-14');
  await gantt.locator('[data-period-preset]').selectOption('month');
  await expect(gantt.locator('#revStart')).toHaveValue('2028-02-01');
  await expect(gantt.locator('#revEnd')).toHaveValue('2028-02-29');
  await gantt.locator('[data-period-preset]').selectOption('day');
  await expect(gantt.locator('#revEnd')).toHaveValue('2028-02-01');
  await gantt.locator('#modalClose').click();
  const b=await app(page,'capaciteit-dagplanning');
  await openPlanboardMore(b);
  await b.getByRole('button',{name:'Bedrijfsplanborden'}).click();
  const board=b.getByRole('dialog',{name:'Bedrijfsplanborden'});
  await board.getByRole('combobox',{name:'Planbord',exact:true}).selectOption(boardId);
  await board.locator('[data-act=revisions]').click();
  const manager=b.locator('dialog.pb-revisions'),form=manager.locator('form').first();
  await form.locator('[name=start]').fill('2026-12-10');
  await form.locator('[data-period-preset]').selectOption('week');
  await expect(form.locator('[name=start]')).toHaveValue('2026-12-07');
  await expect(form.locator('[name=end]')).toHaveValue('2026-12-13');
  await form.getByText('Medewerkers, afdelingen en ploegen kiezen').click();
  const group=form.getByRole('combobox',{name:'Selecteer groep'});
  await group.selectOption({label:'Afdeling · Montage (1)'});
  await form.getByRole('button',{name:'Ontvangers toevoegen'}).click();
  await form.locator('[name=recipients]').fill(address.toUpperCase());
  const publication=page.waitForRequest(r=>r.method()==='POST'&&r.url().includes('/api/planboard-revisions'));
  await form.getByRole('button',{name:'Delen en revisie maken'}).click();
  const payload=(await publication).postDataJSON();
  expect(payload.originalRecipients).toEqual([address]);
  expect(payload.presentation.period).toEqual({start:'2026-12-07',end:'2026-12-13'});
  expect(payload.sendEmail).toBe(false);
  await expect(manager.getByRole('status')).toContainText('R01');
  await expect(manager.locator('.pb-delivery')).toHaveCount(1);
  const link=await manager.getByRole('link',{name:'Persoonlijke link'}).getAttribute('href');
  const data=await request.get('/api/planboard-revisions?id='+new URL(link).searchParams.get('id'),{headers:headers(baseURL,address,company.id)});
  expect(data.ok(),await data.text()).toBe(true);
  expect(await data.text()).toContain('Montage A');
  expect(await data.text()).not.toContain('Montage B');
});

test('guest moves between two companies with the same project ID and loses only the revoked project and original PDF',async({browser,request,baseURL})=>{
  const email=unique('shared')+'@example.test';
  const first=await fixture(request,baseURL,email),second=await fixture(request,baseURL,email);
  const scope=headers(baseURL,ADMIN,first.id),projectId='P-B';
  const guest=await guestContext(browser,baseURL,email);
  try{
    for(const company of [first,second]){
      const invitation=await invite(request,baseURL,company,email,projectId);
      await accept(guest,baseURL,email,invitation);
    }
    await select(guest,baseURL,second.id,email);
    const page=await guest.newPage();
    await page.setViewportSize({width:390,height:844});
    const frame=await app(page,'gantt','&projectId=P-B');
    await expectPlanningOnly(page);
    await page.locator('#mobileDock [data-mobile-action=more]').click();
    await page.locator('#mobileSheet [data-mobile-action=shared]').click();
    const modal=page.locator('#projectAccessDialog');
    await expect(modal.locator('[data-pa-action=overview]')).toBeHidden();
    const cards=modal.locator('[data-shared-company]');
    await expect(cards).toHaveCount(2);
    await expect(modal).not.toContainText('Project Alfa');
    await expect(modal).toContainText(first.name);
    await expect(modal).toContainText(second.name);
    await modal.locator('[data-shared-company="'+first.id+'"]').getByRole('button',{name:'Project openen'}).click();
    await expect.poll(()=>page.evaluate(()=>window.CWSCompany?.get?.()?.companyId).catch(()=>null)).toBe(first.id);
    await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');
    await expect(page.locator('#appFrame')).toHaveAttribute('data-loaded-app','gantt');
    expect(await page.evaluate(()=>Object.keys(CWS.getState().projects.byId))).toEqual([projectId]);
    const pdf='%PDF-1.7\n1 0 obj\n<< /Type /Catalog >>\nendobj\n%%EOF';
    const uploaded=await request.post('/api/files?name=plan.pdf&category=planning&projectId='+projectId,{
      headers:{...scope,'Content-Type':'application/pdf'},data:pdf});
    expect(uploaded.status(),await uploaded.text()).toBe(201);
    const id=crypto.randomUUID();
    const saved=await request.post('/api/revision-save',{headers:scope,data:{projectId,revision:{
      id,pdfFileId:(await uploaded.json()).file.id,originalRecipients:[email],
      snapshot:{rows:[{id:'work',name:'Frozen task'},{id:'private',name:'Not shared'}],
        printRows:[{id:'work',start:'2026-12-10',end:'2026-12-11'}]}}}});
    expect(saved.ok(),await saved.text()).toBe(true);
    const share=await request.post('/api/revision-deliveries',{headers:scope,data:{
      action:'share',recipient:email,sendEmail:false,projectId,revisionId:id,requestId:crypto.randomUUID()}});
    expect(share.status(),await share.text()).toBe(201);
    const delivery=(await share.json()).delivery;
    const endpoint='/api/revision-deliveries?id='+delivery.id;
    const reader=await guest.newPage();
    await reader.goto('/revisie/?id='+delivery.id+'&lang=en');
    await expect(reader.locator('body')).toContainText('Frozen task');
    await expect(reader.locator('body')).not.toContainText('Not shared');
    expect((await request.get(endpoint)).status()).toBe(404);
    expect((await request.get(endpoint+'&format=pdf')).status()).toBe(404);
    const original=await guest.request.get(endpoint+'&format=pdf');
    expect(await original.text()).toBe(pdf);
    await reader.getByRole('button',{name:'Acknowledge receipt'}).click();
    await expect(reader.getByRole('status')).toHaveText('Receipt acknowledged');
    const revoke=await request.post('/api/project-members',{headers:scope,data:{action:'revoke',email,projectId}});
    expect(revoke.ok(),await revoke.text()).toBe(true);
    const list=await guest.request.get('/api/shared-projects');
    expect((await list.json()).projects.map(p=>[p.companyId,p.projectId])).toEqual([[second.id,projectId]]);
    expect((await guest.request.get(endpoint)).status()).toBe(404);
    expect((await guest.request.get(endpoint+'&format=pdf')).status()).toBe(404);
    await reader.reload();
    await expect(reader.getByRole('status')).toContainText('unavailable');
    await expect(reader.getByRole('link')).toHaveCount(0);
    const denied=await guest.request.get('/api/state?payload=raw-state',{headers:headers(baseURL,email,first.id)});
    expect(denied.status()).toBe(403);
    expect((await denied.json()).code).toBe('PROJECT_ACCESS_REVOKED');
    expect(await page.evaluate(()=>fetch('/api/state?payload=raw-state').then(r=>r.status))).toBe(403);
    await expect(page.locator('body')).toHaveAttribute('data-company-blocked','true');
    const retry=await page.evaluate(async()=>{
      const response=await fetch('/api/state?payload=raw-state');
      return {status:response.status,code:(await response.json()).code};
    });
    expect(retry).toEqual({status:403,code:'PROJECT_ACCESS_REVOKED'});
    expect((await guest.request.get('/api/state?payload=raw-state',{headers:headers(baseURL,email,second.id)})).ok()).toBe(true);
  }finally{await guest.close();}
});

test('live viewer sees and prints only the invited department and can switch to a different editable project',async({browser,request,baseURL},info)=>{
  const email=unique('sheet')+'@example.test',company=await fixture(request,baseURL,email);
  const guest=await guestContext(browser,baseURL,email);
  try{
    await accept(guest,baseURL,email,await invite(request,baseURL,company,email,'P-A','viewer','departments',['MONT']));
    await accept(guest,baseURL,email,await invite(request,baseURL,company,email,'P-B','planner'));
    const page=await guest.newPage(),mutations=[];
    page.on('request',req=>{
      if(new URL(req.url()).pathname==='/api/state'&&['POST','PATCH','PUT'].includes(req.method()))mutations.push(req.method());
    });
    const f=await app(page,'gantt','&projectId=P-A'),reader=f.locator('#projectGanttReader');
    await expect(reader).toBeVisible();
    await expect(reader.locator('.revision-info strong')).toHaveText(['Eigen montagetaak']);
    await expect(reader).not.toContainText('Andere engineeringtaak');
    await expect(f.locator('[data-pa-open=people]')).toBeHidden();
    await expect(f.locator('[data-pa-open=shared]')).toBeVisible();
    await expect(f.locator('#addTaskBtn')).toBeHidden();
    await expect(f.locator('#boardWrap')).toBeHidden();
    await expect(f.locator('#printBtn')).toBeHidden();
    await expect(f.locator('#projectSearch')).toBeVisible();
    await expect(reader.locator('.reader-bars [data-task-bar]')).toHaveCount(1);
    await reader.locator('.reader-filters input[type=search]').fill('verborgen');
    await expect(reader.locator('.revision-info strong')).toHaveCount(0);
    await reader.locator('.reader-print').click();
    await expect(f.locator('#cwsPrintDialog')).toBeVisible();
    await expect(f.locator('#cwsPrint-paper')).toHaveValue('A3');
    await expect(f.locator('#cwsPrintConfirm')).toBeDisabled();
    await f.locator('#cwsPrint-scope').selectOption('all');
    await expect(f.locator('#cwsPrintConfirm')).toBeEnabled();
    const sheet=f.frameLocator('#cwsPrintPreview').locator('.gantt-print-page');
    await expect(sheet.locator('[data-task-bar]')).toHaveCount(1);
    await expect(sheet.locator('[data-print-cell="name"]')).toHaveText('Eigen montagetaak');
    await expect(sheet).not.toContainText('Andere engineeringtaak');
    await f.locator('#cwsPrintDialog header button').click();
    await reader.locator('.reader-reset').click();
    await page.setViewportSize({width:390,height:844});
    await expect(f.locator('#mobileProjectSel')).toBeVisible();
    await expect(f.locator('#mobileProjectSel')).toHaveValue('P-A');
    await expect(f.locator('#tableRows .mobile-gantt-timeline-name')).toHaveText(['Eigen montagetaak']);
    await expect(f.locator('#boardWrap')).not.toContainText('Andere engineeringtaak');
    await page.locator('#mobileDock [data-mobile-action=more]').click();
    await expect(page.locator('#mobileSheet [data-mobile-action=mode]')).toHaveCount(0);
    await page.locator('#mobileSheet [data-mobile-action=print]').click();
    await expect(f.locator('#cwsPrintDialog')).toBeVisible();
    await expect(sheet.locator('[data-print-cell="name"]')).toHaveText('Eigen montagetaak');
    await expect(sheet).not.toContainText('Andere engineeringtaak');
    await f.locator('#cwsPrintDialog header button').click();
    await expect(f.locator('#mobileGanttList')).toBeHidden();
    await expect(f.locator('#mobileGanttMore')).toBeHidden();
    await expect.poll(()=>f.locator('#boardWrap').evaluate(node=>node.getBoundingClientRect().right<=node.ownerDocument.documentElement.clientWidth+1)).toBe(true);
    await info.attach('viewer-mobile',{body:await page.screenshot(),contentType:'image/png'});
    await page.setViewportSize({width:1440,height:900});
    await expect(f.locator('#projectSearch')).toBeVisible();
    await f.locator('#projectSearch').click();
    await f.locator('.project-result[data-project-id="P-B"]').click();
    await expect(reader).toBeHidden();
    await expect(reader.locator('.reader-print')).toHaveCount(0);
    await expect(f.locator('#addTaskBtn')).toBeEnabled();
    await expect(f.locator('[data-id="P-B-OTHER"].bar')).toBeVisible();
    await f.locator('#projectSearch').click();
    await f.locator('.project-result[data-project-id="P-A"]').click();
    await expect(reader.locator('.revision-info strong')).toHaveText(['Eigen montagetaak']);
    await expect(f.locator('#boardWrap')).toBeHidden();
    await info.attach('viewer-desktop',{body:await page.screenshot(),contentType:'image/png'});
    expect(mutations).toEqual([]);
  }finally{await guest.close();}
});

test('planning access table differentiates company, project, department and pending invitations',async({request,baseURL,page,context,browser})=>{
  const email=unique('directory')+'@example.test', company=await fixture(request,baseURL,email);
  await select(context,baseURL,company.id);
  const inv=await invite(request,baseURL,company,email,'P-A','viewer','departments',['MONT']);
  const guest=await guestContext(browser,baseURL,email);
  try{await accept(guest,baseURL,email,inv);}finally{await guest.close();}
  await invite(request,baseURL,company,email,'P-B');
  await page.goto('/beheer/?tab=gebruikers&lang=nl');
  const table=page.locator('#companyUsersTable'),row=table.locator('tbody tr').filter({hasText:email});
  await expect(row).toContainText('Project Alfa');
  await expect(row).toContainText('Montage');
  await expect(row).not.toContainText('Project Beta');
  await page.selectOption('#field-accessProject','P-B');
  await expect(row).toBeHidden();
  await expect(table.locator('tbody tr:visible')).toHaveCount(1);
  await page.selectOption('#field-accessProject','P-A');
  await page.selectOption('#field-accessDepartment','ENG');
  await expect(row).toBeHidden();
  await page.selectOption('#field-accessDepartment','MONT');
  await expect(row).toBeVisible();
  await page.selectOption('#field-userRole','projects');
  await expect(table.locator('tbody tr:visible')).toHaveCount(1);
  await app(page);
  await page.evaluate(()=>window.CWS_ProjectAccess.open('P-B','invite'));
  await page.locator('#pa-search').fill(email);
  const candidate=page.locator('#pa-matches button').filter({hasText:email});
  await expect(candidate).toContainText('Al uitgenodigd');
  await expect(candidate).toBeDisabled();
});

test('Gantt invitation roster follows the current project and separates pending guests from participants',async({request,baseURL,page,context,browser})=>{
  const email=unique('roster')+'@example.test',company=await fixture(request,baseURL,email);
  await select(context,baseURL,company.id);
  const inv=await invite(request,baseURL,company,email,'P-A','viewer','departments',['MONT']);
  const guest=await guestContext(browser,baseURL,email);
  try{await accept(guest,baseURL,email,inv);}finally{await guest.close();}
  await invite(request,baseURL,company,email,'P-B');
  const f=await app(page,'gantt','&projectId=P-A');
  const dialog=page.locator('#projectAccessDialog'), roster=dialog.locator('.pa-directory-table');
  await f.locator('[data-pa-open=people]').click();
  await expect(roster).toContainText(email);
  await expect(roster).toContainText('Montage');
  await expect(roster).toContainText(ADMIN);
  await expect(roster.locator('tbody tr')).toHaveCount(2);
  await dialog.locator('.pa-close').click();
  await page.evaluate(()=>document.getElementById('appFrame').contentWindow.CWS_GanttFrameAPI.selectProject('P-B'));
  await f.locator('[data-pa-open=people]').click();
  await expect(dialog.locator('#pa-subtitle')).toHaveText('Project Beta');
  await expect(roster.locator('tbody tr')).toHaveCount(1);
  await expect(roster).not.toContainText(email);
  await expect(dialog.locator('.pa-invite-list')).toContainText(email);
  await dialog.locator('.pa-close').click();
  await f.locator('[data-pa-open=people]').click();
  await expect(roster).toContainText(ADMIN);
  await expect(roster).not.toContainText(email);
});

test('P13 authorized project and company invitation lists show who, which project, time, expiry and mail status',async({request,baseURL,page,context})=>{
  const email=unique('directory')+'@example.test',company=await fixture(request,baseURL);
  await select(context,baseURL,company.id);
  const invited=await invite(request,baseURL,company,email,'P-A');
  const log=(await (await request.get('/api/project-members?projectId=P-A',{headers:headers(baseURL,ADMIN,company.id)})).json()).invitations[0];
  expect(log.createdBy).toBe(ADMIN);
  expect(log.createdAt).toMatch(/Z$/);
  expect(Date.parse(log.createdAt)).toBeLessThan(Date.parse(log.expiresAt));
  const recipient=await request.get('/api/invitations?token='+new URL(invited.inviteUrl).searchParams.get('token'),{headers:headers(baseURL,email)});
  expect(recipient.ok()).toBe(true);
  expect((await recipient.json()).invitation.createdBy).toBeUndefined();
  for(const [lang,who,when,until] of [['nl','Uitgenodigd door','Aangevraagd op','Link geldig tot'],['en','Invited by','Requested on','Link valid until'],['de','Eingeladen von','Angefragt am','Link gültig bis']]){
    await app(page,'projecten','&lang='+lang);
    await page.evaluate(()=>window.CWS_ProjectAccess.open('P-A','people'));
    const row=page.locator('.pa-invite-list article');
    for(const field of [company.name,'Project Alfa',email,who,ADMIN,when,until])await expect(row).toContainText(field);
    await expect(row.locator('time').first()).toHaveAttribute('datetime',log.createdAt);
    await expect(row.locator('time').nth(1)).toHaveAttribute('datetime',log.expiresAt);
    await page.goto('/beheer/?tab=gebruikers&lang='+lang);
    const list=page.locator('#companyInvitationsTable');
    for(const field of ['Project Alfa',email,who,ADMIN,when,until])await expect(list).toContainText(field);
    await expect(list.locator('time').first()).toHaveAttribute('datetime',log.createdAt);
    await page.goto('/beheer/?tab=dossier&section=gebruikers&companyId='+company.id+'&lang='+lang);
    const dossier=page.locator('#portalMain');
    for(const field of ['P-A',email,who,ADMIN,when,until])await expect(dossier).toContainText(field);
  }
});
