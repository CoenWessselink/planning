import {test, expect} from '@playwright/test';
import {DEFAULT_STATE_JSON} from '../../../functions/api/_shared.js';
import fs from 'node:fs/promises';
import {internalCompanyStorage} from '../helpers/internal-company.mjs';

test.use({storageState:internalCompanyStorage});

const headers = baseURL => ({Origin: new URL(baseURL).origin, 'X-CWS-Local-User-Email':'local-admin@cws.test'});
async function write(request, baseURL, state) {
  const h=headers(baseURL), current=await request.get('/api/state?payload=raw-state',{headers:h}), version=Number(current.headers()['x-cws-version']);
  const r=await request.put('/api/state',{headers:{...h,'X-CWS-Destructive-Intent':'import','X-CWS-Destructive-Confirm':String(version)},data:{baseVersion:version,state}});
  expect(r.ok(),await r.text()).toBe(true);return Number((await r.json()).version);
}
function fixture(){
  const s=JSON.parse(DEFAULT_STATE_JSON),employee={id:'R06-E',name:'R06 Medewerker',email:'local-admin@cws.test',dept:'R06-D',daily:8,ma:8,di:8,wo:8,do:8,vr:8,za:0,zo:0};
  s.ui.week={year:2026,week:49,weeks:1};s.ui.activeProjectId='R06-P';
  const department={id:'R06-D',name:'Productie',active:true};
  s.settings.tables.departments=[department];s.departments={order:[department.id],byId:{[department.id]:department}};
  s.settings.tables.employees=[employee];s.resources={order:[employee.id],byId:{[employee.id]:employee}};
  s.projects={order:['R06-P','R06-B','R06-Q','R06-DONE'],byId:{
    'R06-P':{id:'R06-P',nr:'R06-001',name:'R06 Ontwerp',status:'Ingepland',start:'01-12-2026',needHours:80,deptHours:{'R06-D':80}},
    'R06-B':{id:'R06-B',nr:'R06-002',name:'Budget zonder Gantt',status:'In te plannen',start:'02-12-2026',needHours:80,deptHours:{'R06-D':80}},
    'R06-Q':{id:'R06-Q',nr:'R06-003',name:'Toekomst 2027',status:'Ingepland',start:'05-01-2027',needHours:70,deptHours:{'R06-D':70}},
    'R06-DONE':{id:'R06-DONE',nr:'R06-004',name:'Afgerond project',status:'Gereed',needHours:4}
  },deptHours:[]};
  s.ganttV2={byProject:{'R06-P':{rows:[{id:'R06-T',type:'task',name:'Geblokkeerde taak december',department:'R06-D',resource:'',duration:1,hours:80,manualHours:80,hoursMode:'manual',progress:0,status:'geblokkeerd'}],sched:{'R06-T':{start:'2026-12-01',end:'2026-12-01',workdays:1}},revisions:[]},'R06-Q':{rows:[{id:'R06-U',type:'task',name:'Geblokkeerde taak januari',department:'R06-D',duration:1,hours:70,manualHours:70,hoursMode:'manual',status:'geblokkeerd'}],sched:{'R06-U':{start:'2027-01-05',end:'2027-01-05',workdays:1}},revisions:[]}},ui:{projectId:'R06-P'}};
  s.gantt={hoursByDay:{},sourcesByDay:{}};s.planningAssignments=[];
  s.allocations={byWeek:{'2026-W49@A':[{projectId:'R06-P',resId:'R06-E',hours:20}],'2026-W49@B':[{projectId:'R06-P',resId:'R06-E',hours:60}]}};
  s.settings.calendar={workweek:{1:true,2:true,3:true,4:true,5:true,6:false,7:false},overrides:{}};
  return s;
}
async function open(page,app){
  await page.goto('/index.html?app='+app,{waitUntil:'domcontentloaded'});
  await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');
  await expect(page.locator('#appFrame')).toHaveAttribute('data-loaded-app',app);
  return page.frameLocator('#appFrame');
}
async function download(page,button){const wait=page.waitForEvent('download');await button.click();return fs.readFile(await(await wait).path(),'utf8');}
test.beforeEach(async({request,baseURL,page})=>{await write(request,baseURL,fixture());await page.clock.setFixedTime(new Date('2026-12-01T10:00:00Z'));});

test('R06 report preview and CSV use canonical budget hours without a Gantt plan',async({page})=>{
  const f=await open(page,'rapporten');await f.locator('#templates').getByText('Project KPI overzicht',{exact:true}).click();
  await f.locator('#q').fill('Budget zonder Gantt');
  await expect(f.locator('#previewRows tr')).toHaveCount(1);
  await expect(f.locator('#previewRows tr td')).toHaveText(['R06-002 · Budget zonder Gantt','In te plannen','80.0','0.0']);
  const csv=await download(page,f.locator('#exportBtn'));expect(csv).toContain('80.0');expect(csv).not.toContain('Toekomst 2027');
  await f.locator('#printBtn').click();await expect(f.locator('#cwsPrintDialog')).toBeVisible();await expect(f.locator('#cwsPrintConfirm')).toBeEnabled();await f.locator('#cwsPrintConfirm').click();const print=f.locator('iframe[aria-hidden="true"]').last();await expect(print).toBeAttached();
  expect(await print.evaluate(el=>el.contentDocument.body.innerText)).toContain('80.0');
});

test('R06 attention filters exact week, project, completed status and A/B demand',async({page})=>{
  const f=await open(page,'rapporten');await f.locator('#templates').getByText('Aandachtspuntenrapport',{exact:true}).click();
  await expect(f.locator('#previewRows')).not.toContainText('Toekomst 2027');
  await expect(f.locator('#previewRows')).toContainText('R06 Ontwerp');
  await f.locator('#status').selectOption('Gereed');await expect(f.locator('#previewRows')).not.toContainText('R06 Ontwerp');
  await f.locator('#status').selectOption('Alle');await f.locator('#q').fill('R06 Ontwerp');
  await f.locator('#scenarioSel').selectOption('A');await expect(f.locator('#previewRows')).not.toContainText('benodigd 60 u');
  await f.locator('#scenarioSel').selectOption('B');await expect(f.locator('#previewRows')).toContainText('benodigd 60 u');
  const csv=await download(page,f.locator('#exportBtn'));expect(csv).toContain('benodigd 60 u');expect(csv).not.toContain('Toekomst 2027');
  await f.locator('#q').fill('Toekomst 2027');await expect(f.locator('#previewRows')).not.toContainText('Geblokkeerde taak januari');
  await f.locator('#scenarioSel').selectOption('');await f.locator('#scope').selectOption('all');await expect(f.locator('#previewRows')).toContainText('Toekomst 2027');
});

test('R06 full company recovery requires reviewed differences, actual export and exact company confirmation',async({page,request,baseURL},testInfo)=>{
  const old=await request.get('/api/state?payload=raw-state',{headers:headers(baseURL)}),chosen=Number(old.headers()['x-cws-version']),state=await old.json();
  state.projects.byId['R06-P'].name='R06 Revisie';state.ganttV2.byProject['R06-P'].rows[0].name='Taak na wijziging';await write(request,baseURL,state);
  const f=await open(page,'importexport');await f.locator('[data-io-tab="recovery"]').click();
  const preparationWrites=[];
  page.on('request',r=>{if(r.method()==='PUT'&&new URL(r.url()).pathname==='/api/state')preparationWrites.push(r.headers());});
  await page.evaluate(()=>CWS.mutate('pending-contact-edit',{deferPersistence:true},s=>{s.projects.byId['R06-P'].client='Bewaarde actuele opdrachtgever';}));
  await f.locator('[data-recovery-preview="'+chosen+'"]').click();await expect(f.locator('[data-recovery-preview-panel]')).toContainText('R06 Revisie');await expect(f.locator('[data-recovery-preview-panel]')).toContainText('R06 Ontwerp');
  expect(preparationWrites.length).toBeGreaterThan(0);
  expect(preparationWrites.every(h=>!h['x-cws-destructive-intent']&&!h['x-cws-destructive-confirm'])).toBe(true);
  await expect(f.locator('[data-recovery-restore]')).toBeDisabled();
  const diff=JSON.parse(await download(page,f.locator('[data-recovery-diff]')));expect(diff.chosenVersion).toBe(chosen);expect(diff.changes.some(c=>c.oldValue==='R06 Revisie'&&c.newValue==='R06 Ontwerp')).toBe(true);
  const exported=JSON.parse(await download(page,f.locator('[data-recovery-export]')));expect(JSON.stringify(exported)).toContain('R06 Revisie');
  await f.locator('[data-recovery-reviewed]').check();await f.locator('[data-recovery-downloaded]').check();
  await f.locator('[data-recovery-confirm]').fill('HERSTEL');await expect(f.locator('[data-recovery-restore]')).toBeDisabled();
  await f.locator('[data-recovery-confirm]').fill(diff.confirmation);await expect(f.locator('[data-recovery-restore]')).toBeEnabled();
  // A deferred edit after reviewing the export must be saved and invalidate it.
  await page.evaluate(()=>CWS.mutate('late-contact-edit',{deferPersistence:true},s=>{s.projects.byId['R06-P'].client='Laatste wijziging blijft bewaard';}));
  const stale=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/recovery'&&r.request().method()==='POST');
  await f.locator('[data-recovery-restore]').click();expect((await stale).status()).toBe(409);
  await expect(f.locator('[data-recovery-message]')).toContainText('planning is gewijzigd');
  const retained=await request.get('/api/state?payload=raw-state',{headers:headers(baseURL)}),retainedState=await retained.json();
  expect(retainedState.projects.byId['R06-P'].client).toBe('Laatste wijziging blijft bewaard');expect(retainedState.projects.byId['R06-P'].name).toBe('R06 Revisie');
  await f.locator('[data-recovery-preview="'+chosen+'"]').click();
  await download(page,f.locator('[data-recovery-export]'));
  await f.locator('[data-recovery-reviewed]').check();await f.locator('[data-recovery-downloaded]').check();
  await f.locator('[data-recovery-confirm]').fill(diff.confirmation);
  await page.screenshot({path:testInfo.outputPath('recovery-reviewed.png'),fullPage:true});
  const saved=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/recovery'&&r.request().method()==='POST');await f.locator('[data-recovery-restore]').click();expect((await saved).ok()).toBe(true);
  await expect.poll(async()=>{const r=await request.get('/api/state?payload=raw-state',{headers:headers(baseURL)});return (await r.json()).projects.byId['R06-P'].name;}).toBe('R06 Ontwerp');
  await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');
});

test('R06 audit shows real old/new values, filters and exports them, and opens the actual task',async({page,request,baseURL})=>{
  const r=await request.get('/api/state?payload=raw-state',{headers:headers(baseURL)}),s=await r.json();s.ganttV2.byProject['R06-P'].rows[0].name='R06 Veldwijziging';await write(request,baseURL,s);
  const f=await open(page,'audit');await f.locator('#auditQuery').fill('R06 Veldwijziging');await f.locator('#auditFilter').click();
  await expect(f.locator('#rows')).toContainText('Planning opgeslagen');await expect(f.locator('#auditChanges')).toContainText('Geblokkeerde taak december');await expect(f.locator('#auditChanges')).toContainText('R06 Veldwijziging');
  const csv=await download(page,f.locator('#auditExport'));expect(csv).toContain('Geblokkeerde taak december');expect(csv).toContain('R06 Veldwijziging');
  await expect(f.locator('#auditOpenTarget')).toHaveText('Open taak');await f.locator('#auditOpenTarget').click();
  await expect(page.locator('#appFrame')).toHaveAttribute('data-loaded-app','gantt');
  expect(await page.evaluate(()=>CWS.getState().ui.activeProjectId)).toBe('R06-P');
  await expect(page.frameLocator('#appFrame').locator('body')).toContainText('R06 Veldwijziging');
});

test('R06 a late failed audit request cannot overwrite the latest filter result',async({page})=>{
  let firstRoute;let signalFirst;const firstStarted=new Promise(resolve=>{signalFirst=resolve;});
  await page.route('**/api/audit*',route=>{
    if(route.request().method()!=='GET')return route.continue();
    const url=new URL(route.request().url());
    if(!url.searchParams.get('q')){firstRoute=route;signalFirst();return;}
    return route.fulfill({json:{ok:true,items:[{id:999,created_at:'2026-12-01 10:00:00',actor_email:'planner@example.test',action:'project_updated',metadata:{note:'Nieuwste resultaat'}}],nextCursor:null}});
  });
  const f=await open(page,'audit');await firstStarted;
  await f.locator('#auditQuery').fill('Nieuwste');await f.locator('#auditFilter').click();
  await expect(f.locator('#rows')).toContainText('Nieuwste resultaat');
  const failed=page.waitForEvent('requestfailed',r=>new URL(r.url()).pathname==='/api/audit');
  await firstRoute.abort();await failed;
  await expect(f.locator('#auditSource')).toContainText('Bron: serveraudit');
  await expect(f.locator('#rows')).toContainText('Nieuwste resultaat');
});
