import {test,expect} from '@playwright/test';
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {DEFAULT_STATE_JSON} from '../../../functions/api/_shared.js';
import {withLocalCompanyLogo} from '../helpers/company-logo-fixture.mjs';
import {internalCompanyStorage} from '../helpers/internal-company.mjs';

test.use({storageState:internalCompanyStorage});

const origin=process.env.CWS_TEST_BASE_URL||'http://127.0.0.1:8788';
const headers={'X-CWS-Local-User-Email':'local-admin@cws.test',Origin:origin};
const artifacts=process.env.CWS_SETTINGS_SCREENSHOTS||'';
const tables=[
  ['bedrijf','company','name',61],['afdelingen','departments','name',63],['werknemers','employees','name',65],['kalender','calendar','date',68],
  ['capaciteit','hourTypes','name',75],['rollen','roles','role',74],['statussen','statuses','name',75],['kolommen','columns','module',70],
  ['io','ioProfiles','name',73],['integraties','integrations','name',73],['profiel','profile','name',61],['beveiliging','security','notes',73],
  ['opdrachtgevers','clients','name',76],['contactpersonen','contacts','name',76],['adressen','addresses','label',76],['projecteig','projectProps','key',75]
];
async function state(request){const response=await request.get('/api/state?payload=raw-state',{headers});expect(response.ok()).toBe(true);return{version:Number(response.headers()['x-cws-version']),state:await response.json()};}
async function seed(request){
  const before=await state(request),s=JSON.parse(DEFAULT_STATE_JSON);
  s.company={name:'QA bedrijf',logo:null};s.settings.tables.company=[{name:'QA bedrijf'}];
  s.projects={order:['KEEP'],byId:{KEEP:{id:'KEEP',nr:'KEEP',name:'Bestaand project',status:'In te plannen',deptHours:{D:0},needHours:0}},deptHours:[]};
  s.settings.tables.departments=[{id:'D',name:'Afdeling behouden',code:'QA',color:'#123456',active:true}];s.departments={order:['D'],byId:{D:{id:'D',name:'Afdeling behouden',code:'QA',color:'#123456',active:true}}};
  s.settings.tables.employees=[{id:'E',name:'Medewerker behouden',dept:'D',email:'qa@example.test',ma:8,di:8,wo:8,do:8,vr:8,za:4,zo:4,active:true,overrides:{'2026-12-14':true}}];
  s.settings.calendar={workweek:{1:true,2:true,3:true,4:true,5:true,6:true,7:true},overrides:{'2026-12-25':true,'2027-01-01':true}};
  s.templates={activeTaskSetId:'TPL',taskSets:[{id:'TPL',name:'Template behouden',phases:[{id:'PH',name:'Fase behouden',color:'#123456',colorKey:'#123456',tasks:[{id:'TK',name:'Taak behouden',dept:'D',department:'D',afdeling:'D',hours:8,days:1,color:'#123456',colorKey:'#123456'}]}]}]};
  s.settings.tables.statuses=[{name:'Te plannen',scope:'project',color:'#123456',extra:'Historische metadata'},{name:'In uitvoering',scope:'taak',color:'#456789',extra:'Taak behouden'}];
  s.settings.datasets={locale:{language:'Nederlands',timezone:'Europe/Amsterdam',dateFormat:'DD-MM-YYYY',weekStart:1},labels:{order:['LABEL'],byId:{LABEL:{id:'LABEL',name:'Eigen kleur',color:'#123456'}}}};
  const response=await request.put('/api/state',{headers:{...headers,'X-CWS-Destructive-Intent':'import','X-CWS-Destructive-Confirm':String(before.version)},data:{baseVersion:before.version,state:s}});expect(response.ok()).toBe(true);
}
async function open(page,app='instellingen'){await page.goto(`/index.html?app=${app}`,{waitUntil:'domcontentloaded'});await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');await expect(page.locator('#appFrame')).toHaveAttribute('data-loaded-app',app);return page.frameLocator('#appFrame');}
async function catalog(page){const frame=await open(page);await frame.locator('[data-settings-view="tables"]').click();await frame.locator('#settingsLegacy > summary').click();return frame;}
async function table(page,id){const frame=await catalog(page);await frame.locator(`#settingsLegacyCatalog [data-setting-id="${id}"]`).click();return{frame,dialog:frame.locator('.cws-modal').last()};}
async function persist(page){expect(await page.evaluate(()=>CWS.persistNow('settings-complete-r02'))).toBe(true);await expect(page.locator('#storagePill')).toHaveText('Alles opgeslagen');}
async function screenshot(page,name){if(artifacts){await fs.mkdir(artifacts,{recursive:true});await page.screenshot({path:path.join(artifacts,name+'.png'),fullPage:true});}}
test.beforeEach(async({request})=>seed(request));
test.beforeEach(async({page})=>{
  if(process.env.CWS_TEST_SOURCE_OVERLAY!=='1')return;
  const root=fileURLToPath(new URL('../../../',import.meta.url));
  await page.route(/\/(?:index\.html|(?:js|css|layers)\/[^?]+\.(?:js|css|html))(?:\?|$)/,async route=>{
    const url=new URL(route.request().url()),file=path.resolve(root,'.'+decodeURIComponent(url.pathname));
    if(url.origin!==origin||!file.startsWith(root))return route.continue();
    await route.fulfill({path:file,contentType:file.endsWith('.js')?'application/javascript':file.endsWith('.css')?'text/css':'text/html'});
  });
});

test('daily settings have one grouped overview with calendars, contacts and advanced records kept behind explicit details',async({page,request})=>{
  const before=await state(request),frame=await open(page);await expect(frame.getByRole('button',{name:'Tabellen',exact:true})).toHaveCount(0);await frame.getByRole('button',{name:'Meer instellingen',exact:true}).click();const cards=frame.locator('#settingsCatalog [data-setting-id]');await expect(cards).toHaveCount(19);const ids=await cards.evaluateAll(nodes=>nodes.map(node=>node.dataset.settingId));expect(new Set(ids).size).toBe(ids.length);for(const alias of ['logo','profiel','beveiliging','rollen','rechten','contactpersonen','adressen','werkweek','bedrijfskalender'])expect(ids).not.toContain(alias);await expect(frame.locator('#settingsLegacy')).not.toHaveAttribute('open','');await expect(frame.locator('#side')).toBeHidden();
  await frame.locator('#settingsCatalog [data-setting-id=opdrachtgevers]').click();const clients=frame.locator('.cws-modal').last();await expect(clients.getByRole('button',{name:'Contactpersonen',exact:true})).toBeVisible();await expect(clients.getByRole('button',{name:'Adressen',exact:true})).toBeVisible();await clients.locator('.cws-modal-ftr').getByRole('button',{name:'Sluiten',exact:true}).click();await frame.locator('[data-settings-view=kalender]').click();const picker=page.getByTestId('calendar-picker');await expect(picker).toBeVisible();const select=picker.getByRole('combobox');await expect(select.locator('option[value="department:D"]')).toHaveCount(1);await expect(select.locator('option[value="resource:E"]')).toHaveCount(1);await expect(select).toHaveValue('');await picker.locator('..').locator('..').locator('.cws-modal-ftr').getByRole('button',{name:'Sluiten',exact:true}).click();expect((await state(request)).version).toBe(before.version);expect((await state(request)).state).toEqual(before.state);
});

test('all thirty settings destinations and the item dialog open without changing records or saving',async({page,request})=>{
  await page.setViewportSize({width:1600,height:1000});const before=await state(request);
  let frame=await open(page);await screenshot(page,'p60-settings-home');await frame.locator('[data-settings-view="tables"]').click();await frame.locator('#settingsLegacy > summary').click();await expect(frame.locator('#settingsLegacyCatalog [data-setting-id]')).toHaveCount(30);await screenshot(page,'p69-settings-catalog');
  const routes=[...tables.map(([id,,,p])=>[id,p]),['algemeen',62],['weergave',62],['portaal',72],['gebruikers',72],['teams',72],['categorieen',72],['labels',72],['fasen',64],['logo',61],['bedrijfskalender',67],['werkweek',66],['rechten',74],['audit',58],['databeheer',58]];
  const errors=[];page.on('pageerror',error=>errors.push(error.message));
  for(const [id,p]of routes){frame=await catalog(page);await frame.locator(`#settingsLegacyCatalog [data-setting-id="${id}"]`).click();await page.waitForTimeout(80);await screenshot(page,`p${p}-${id}`);}
  frame=await catalog(page);await frame.locator('#addBtn').click();await expect(frame.locator('#crudBackdrop')).toBeVisible();await screenshot(page,'p69-new-item-dialog');await frame.locator('#cancelBtn').click();
  expect(errors).toEqual([]);const after=await state(request);expect(after.version).toBe(before.version);expect(after.state).toEqual(before.state);
});

for(const [id,key,field,pdfPage]of tables)test(`settings ${id}: create, edit, CSV, reload and delete preserve other records`,async({page,request})=>{
  page.on('dialog',dialog=>dialog.accept());let {dialog}=await table(page,id);
  const before=await state(request),existing=before.state.settings.tables[key]||[];
  if(id==='werknemers'){
    await dialog.getByRole('button',{name:'+ Werknemer',exact:true}).click();
    const form=page.frameLocator('#appFrame').locator('.employee-create-dialog');
    await form.getByLabel('Naam',{exact:true}).fill('QA werknemers');
    await form.getByRole('button',{name:'Opslaan',exact:true}).click();
    await expect(form).toHaveCount(0);
  }else await dialog.getByRole('button',{name:'Nieuw',exact:true}).click();
  let row=dialog.locator('tbody tr').last();
  if(id==='statussen'){await row.locator('td[data-key="scope"]').fill('taak');await row.locator('td[data-key="scope"]').press('Tab');row=dialog.locator('tbody tr').last();}
  const value=id==='kalender'?'2026-12-24':`QA ${id}`;
  await row.locator(`td[data-key="${field}"]`).fill(value);await row.locator(`td[data-key="${field}"]`).press('Tab');
  if(id==='kalender'){row=dialog.locator('tbody tr').last();await row.locator('td[data-key="isWorking"]').fill('ja');await row.locator('td[data-key="isWorking"]').press('Tab');}
  await persist(page);let saved=await state(request);expect(saved.state.settings.tables[key].length).toBe(existing.length+1);expect(saved.state.settings.tables[key].at(-1)[field]).toBe(value);
  if(id==='kalender'){expect(saved.state.settings.tables[key].at(-1).isWorking).toBe(true);expect(await page.evaluate(()=>CWS.calendar.isNonWorkingDate(CWS.getState(),'2026-12-24'))).toBe(false);}
  const download=page.waitForEvent('download');await dialog.getByRole('button',{name:'Export CSV',exact:true}).click();expect((await download).suggestedFilename()).toContain('.csv');
  ({dialog}=await table(page,id));await expect(dialog.locator(`tbody td[data-key="${field}"]`).last()).toHaveText(value);await screenshot(page,`p${pdfPage}-${id}-saved`);
  await dialog.locator('tbody tr').last().getByRole('button',{name:'Verwijder',exact:true}).click();await persist(page);
  saved=await state(request);expect(saved.state.settings.tables[key].length).toBe(existing.length);
  if(id==='afdelingen')expect(saved.state.projects.byId.KEEP).toMatchObject(before.state.projects.byId.KEEP);else expect(saved.state.projects.byId.KEEP).toEqual(before.state.projects.byId.KEEP);expect(saved.state.settings.calendar.overrides).toEqual(before.state.settings.calendar.overrides);
});

test('weekend controls preserve date overrides, show mixed days, reload and agree across company/personal/capacity views',async({page,request})=>{
  let frame=await open(page);await expect(frame.locator('#r02BlockWeekends')).not.toBeChecked();await expect(frame.locator('#r02HighlightWeekends')).toBeChecked();
  await frame.locator('#r02BlockWeekends').check();await frame.locator('#r02HighlightWeekends').uncheck();await frame.locator('#r02SettingsSave').click();await persist(page);
  let saved=(await state(request)).state;expect(saved.settings.calendar.workweek[6]).toBe(false);expect(saved.settings.calendar.workweek[7]).toBe(false);expect(saved.settings.calendar.overrides).toEqual({'2026-12-25':true,'2027-01-01':true});expect(saved.settings.preferences.ganttHighlightWeekends).toBe(false);
  frame=await open(page,'nietwerkbaredagen');await frame.getByLabel('Zaterdag werkdag',{exact:true}).check();await persist(page);expect(await frame.locator('#calendarBlockWeekends').evaluate(el=>el.indeterminate)).toBe(true);
  expect(await page.evaluate(()=>[CWS.calendar.isNonWorkingDate(CWS.getState(),'2026-12-12'),CWS_CapacityModel.globalNonWorking(CWS.getState(),'2026-12-12')])).toEqual([false,false]);
  frame=await open(page);expect(await frame.locator('#r02BlockWeekends').evaluate(el=>el.indeterminate)).toBe(true);await expect(frame.locator('#r02HighlightWeekends')).not.toBeChecked();
  frame=await open(page,'werknemerswerkweek');await expect(frame.locator('[data-date="2026-12-25"]')).toBeDisabled();await screenshot(page,'p66-personal-company-closure');
});

test('real color choices keep custom values on open and store the selected named color after reload',async({page,request})=>{
  const before=await state(request);let {dialog}=await table(page,'afdelingen');
  const picker=dialog.locator('tbody tr').first().locator('.cws-color-trigger');await expect(picker).toContainText('Eigen kleur (#123456)');await picker.click();
  const frame=page.frameLocator('#appFrame');await expect(frame.locator('.cws-color-menu [role="option"]')).toHaveCount(21);await screenshot(page,'p63-department-color-list');
  await frame.locator('.cws-color-menu').getByRole('option',{name:'Rood',exact:true}).click();await persist(page);expect((await state(request)).state.settings.tables.departments[0].color).toBe('#dc2626');
  ({dialog}=await table(page,'afdelingen'));await expect(dialog.locator('tbody tr').first().locator('.cws-color-trigger')).toContainText('Rood');
  expect((await state(request)).state.templates).toEqual(before.state.templates);
});

test('employee calendar opens the resource selection rather than the first employee',async({page})=>{
  await open(page);await page.evaluate(()=>{
    CWS.mutate('local_fixture_employee',{},s=>s.settings.tables.employees.push({id:'SECOND',name:'Tweede medewerker',dept:'D',ma:8,di:8,wo:0,do:8,vr:8,za:0,zo:0,workweek:{3:false},active:true}));
    CWS.setUi(ui=>{ui.selectedEmployeeId='SECOND';});Router.loadApp('werknemerswerkweek');
  });
  await expect(page.locator('#appFrame')).toHaveAttribute('data-loaded-app','werknemerswerkweek');const frame=page.frameLocator('#appFrame');
  await expect(frame.locator('#calendarEmployee')).toHaveValue('SECOND');await expect(frame.getByLabel('Woensdag werkdag',{exact:true})).not.toBeChecked();
  await expect(frame.locator('[data-date="2026-12-25"]')).toBeDisabled();
});

test('settings search, clear and column dialog keep their choices after reload',async({page,request})=>{
  const before=(await state(request)).state.settings.tables.employees;let {frame,dialog}=await table(page,'werknemers');
  await dialog.locator('[data-el="q"]').fill('Geen overeenkomst');await expect(dialog.locator('tbody tr')).toHaveCount(0);await dialog.getByRole('button',{name:'Leeg',exact:true}).click();await expect(dialog.locator('tbody tr')).toHaveCount(1);
  await dialog.getByRole('button',{name:'Kolommen',exact:true}).click();const wizard=frame.locator('.cws-modal').last();
  const email=wizard.locator('.cws-colwiz-row').filter({has:frame.locator('.cws-colwiz-key').getByText('email',{exact:true})});
  await email.locator('input[type="checkbox"]').uncheck();
  const name=wizard.locator('.cws-colwiz-row').filter({has:frame.locator('.cws-colwiz-key').getByText('name',{exact:true})});await name.locator('input.input').fill('Naam medewerker');await screenshot(page,'p71-column-dialog');
  await wizard.getByRole('button',{name:'Toepassen',exact:true}).click();({dialog}=await table(page,'werknemers'));
  await expect(dialog.locator('thead th').filter({hasText:'Naam medewerker'})).toHaveCount(1);await expect(dialog.locator('thead th').filter({hasText:'E-mail'})).toHaveCount(0);expect((await state(request)).state.settings.tables.employees).toEqual(before);
});

test('explicit project status metadata update preserves task rows and the historical project descriptions',async({page,request})=>{
  const {dialog}=await table(page,'statussen');await dialog.getByRole('button',{name:'Standaard projectstatussen',exact:true}).click();await persist(page);
  const saved=(await state(request)).state.settings;expect(saved.tables.statuses.filter(r=>r.scope==='project').map(r=>r.name)).toEqual(['In te plannen','Ingepland','Gereed']);expect(saved.tables.statuses.find(r=>r.scope==='taak')).toMatchObject({name:'In uitvoering',extra:'Taak behouden'});expect(saved.projectStatusMetadataHistory.at(-1).rows[0]).toMatchObject({name:'Te plannen',extra:'Historische metadata'});
});

for(const [id,key,field]of [['algemeen','locale','language'],['weergave','display','notes'],['portaal','portalInvites','name'],['teams','teams','name'],['categorieen','categories','code'],['labels','labels','name']])test(`additional settings ${id}: complete record CRUD roundtrip`,async({page,request})=>{
  let frame=await catalog(page);await frame.locator(`#settingsLegacyCatalog [data-setting-id="${id}"]`).click();
  if(['algemeen','weergave'].includes(id))await frame.locator('.cws-modal').last().getByRole('button',{name:'Alle records',exact:true}).click();
  await expect(frame.locator('#dsBackdrop')).toBeVisible();await frame.locator('#dsAdd').click();
  const keyIndex=await frame.locator('#dsRows tr').first().evaluate((el,field)=>{const columns=window.DS?.[window.dsCtx?.moduleId]?.cols;return columns?.findIndex(c=>c[0]===field)??-1;},field).catch(()=>-1);
  const column=id==='weergave'?3:0;const cell=frame.locator('#dsRows tr').first().locator('td').nth(keyIndex>=0?keyIndex:column);
  await cell.fill(`QA ${id}`);await cell.press('Tab');await persist(page);
  let data=(await state(request)).state.settings.datasets[key];const addedId=data.order[0];expect(data.byId[addedId][field]).toBe(`QA ${id}`);
  const download=page.waitForEvent('download');await frame.locator('#dsExport').click();expect((await download).suggestedFilename()).toContain('.csv');
  frame=await catalog(page);await frame.locator(`#settingsLegacyCatalog [data-setting-id="${id}"]`).click();if(['algemeen','weergave'].includes(id))await frame.locator('.cws-modal').last().getByRole('button',{name:'Alle records',exact:true}).click();
  await expect(frame.locator('#dsRows tr').first()).toContainText(`QA ${id}`);await frame.locator('#dsRows tr').first().getByRole('button',{name:'Verwijder',exact:true}).click();await persist(page);
  data=(await state(request)).state.settings.datasets[key];expect(data.order).not.toContain(addedId);expect(data.byId[addedId]).toBeUndefined();
});

test('preference forms update canonical display preferences and the calendar week start, preserving legacy fields',async({page,request})=>{
  let frame=await catalog(page);await frame.locator('#settingsLegacyCatalog [data-setting-id="weergave"]').click();let dialog=frame.locator('.cws-modal').last();
  await dialog.getByLabel('Thema',{exact:true}).selectOption('dark');await dialog.getByLabel('Dichtheid',{exact:true}).selectOption('comfortable');await dialog.getByLabel('Raster',{exact:true}).selectOption('false');await screenshot(page,'p62-weergave-preview');await dialog.getByRole('button',{name:'Opslaan',exact:true}).click();await persist(page);
  let prefs=(await state(request)).state.settings.preferences;expect(prefs).toMatchObject({theme:'dark',tableDensity:'comfortable',showGrid:false});
  frame=await catalog(page);await frame.locator('#settingsLegacyCatalog [data-setting-id="algemeen"]').click();dialog=frame.locator('.cws-modal').last();await dialog.getByLabel('Week start',{exact:true}).selectOption('0');await dialog.getByRole('button',{name:'Opslaan',exact:true}).click();await persist(page);
  const saved=(await state(request)).state;expect(saved.settings.datasets.locale.timezone).toBe('Europe/Amsterdam');expect(saved.settings.preferences.weekStart).toBe(0);
  frame=await open(page,'nietwerkbaredagen');await expect(frame.locator('.r02-calendar-month').first().locator('.r02-calendar-dow').first()).toHaveText('Zo');
});

test('legacy role records and audit export controls bind after their dialog markup exists',async({page,request})=>{
  page.on('dialog',dialog=>dialog.accept());let frame=await catalog(page);await frame.locator('#settingsLegacyCatalog [data-setting-id="rechten"]').click();
  await frame.locator('#roleNew').click();await frame.locator('#roleName').fill('QA rollenbeschrijving');await frame.locator('#roleSaveName').click();await persist(page);
  const saved=(await state(request)).state,roleId=Object.keys(saved.roles).find(id=>saved.roles[id].name==='QA rollenbeschrijving');expect(roleId).toBeTruthy();
  frame=await catalog(page);await frame.locator('#settingsLegacyCatalog [data-setting-id="rechten"]').click();await frame.locator('#roleList .pitem').filter({hasText:'QA rollenbeschrijving'}).click();await frame.locator('#roleDelete').click();await persist(page);expect((await state(request)).state.roles[roleId]).toBeUndefined();
  frame=await catalog(page);await frame.locator('#settingsLegacyCatalog [data-setting-id="audit"]').click();const download=page.waitForEvent('download');await frame.locator('#auditExport').click();expect((await download).suggestedFilename()).toBe('audit_log.csv');await frame.locator('#auditClose').click();await expect(frame.locator('#auditBackdrop')).toBeHidden();
});

test('custom settings item can be created, renamed and removed after reload',async({page,request})=>{
  let frame=await catalog(page);await frame.locator('#addBtn').click();await frame.locator('#fTitle').fill('QA eigen instelling');await frame.locator('#fDesc').fill('Bewaarde beschrijving');await frame.locator('#saveBtn').click();await persist(page);
  frame=await catalog(page);await frame.locator('#tilegrid .tile').filter({hasText:'QA eigen instelling'}).click();await frame.locator('#fTitle').fill('QA eigen instelling gewijzigd');await frame.locator('#saveBtn').click();await persist(page);
  frame=await catalog(page);await frame.locator('#tilegrid .tile').filter({hasText:'QA eigen instelling gewijzigd'}).click();await frame.locator('#deleteBtn').click();await persist(page);
  expect((await state(request)).state.settings.sections.flatMap(section=>section.items).some(item=>item.title?.startsWith('QA eigen instelling'))).toBe(false);
});

test('template name, phases, tasks and predecessor picker persist while another template keeps its custom colors',async({page,request})=>{
  page.on('dialog',dialog=>dialog.accept());let frame=await catalog(page);await frame.locator('#settingsLegacyCatalog [data-setting-id="fasen"]').click();await frame.locator('#tplNew').click();await frame.locator('#tplName').fill('QA template');await frame.locator('#tplSaveName').click();await frame.locator('#phAdd').click();await frame.locator('#taskAdd').click();
  await frame.locator('#tplRows [data-act="predpick"]').nth(1).click();await frame.locator('.tpl-pred-select').selectOption(['1']);await screenshot(page,'p64-template-predecessor-dialog');await frame.locator('.modal-backdrop.show').last().getByRole('button',{name:'Opslaan',exact:true}).click();await persist(page);
  const saved=(await state(request)).state,created=saved.templates.taskSets.find(item=>item.name==='QA template');expect(created.phases).toHaveLength(2);expect(created.phases[0].tasks).toHaveLength(2);expect(created.phases[0].tasks[1].pred).toBeTruthy();expect(saved.templates.taskSets.find(item=>item.id==='TPL').phases[0].color).toBe('#123456');
  frame=await catalog(page);await frame.locator('#settingsLegacyCatalog [data-setting-id="fasen"]').click();await frame.locator('#tplList .pitem').filter({hasText:'QA template'}).click();await frame.locator('#tplDelete').click();await persist(page);expect((await state(request)).state.templates.taskSets.some(item=>item.id===created.id)).toBe(false);
});

test('company logo upload, reload and removal preserve the company record',async({page,request,baseURL})=>{
  await withLocalCompanyLogo(baseURL,'internal',async()=>{
    let frame=await catalog(page);await frame.locator('#settingsLegacyCatalog [data-setting-id="logo"]').click();const before=(await state(request)).state.company.name;
    await frame.locator('#logoInput').setInputFiles({name:'qa-logo.png',mimeType:'image/png',buffer:await fs.readFile(new URL('../../../assets/tasche-logo.png',import.meta.url))});
    await expect.poll(()=>page.evaluate(()=>CWS.getState().company.logo?.name)).toBe('qa-logo.png');await persist(page);
    frame=await catalog(page);await frame.locator('#settingsLegacyCatalog [data-setting-id="logo"]').click();await expect(frame.locator('#logoPreview img')).toBeVisible();await screenshot(page,'p61-logo-uploaded');await frame.locator('#logoDelete').click();await expect.poll(()=>page.evaluate(()=>CWS.getState().company.logo)).toBeNull();await expect(frame.locator('#logoDelete')).toBeEnabled();await persist(page);const saved=(await state(request)).state;expect(saved.company.logo).toBeNull();expect(saved.company.name).toBe(before);
  });
});
