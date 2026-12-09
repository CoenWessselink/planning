import {test, expect} from '@playwright/test';

import {DEFAULT_STATE_JSON} from '../../../functions/api/_shared.js';
import {internalCompanyStorage} from '../helpers/internal-company.mjs';

test.use({storageState:internalCompanyStorage});

test.use({viewport:{width:1440,height:960}});

function fixture(){
  const state=JSON.parse(DEFAULT_STATE_JSON),departments=[{id:'EN',name:'Engineering',active:true},{id:'PR',name:'Productie',active:true}];
  state.settings.tables.departments=departments;state.departments={order:['EN','PR'],byId:Object.fromEntries(departments.map(row=>[row.id,row]))};
  state.settings.deletedDepartments=[{id:'OLD',name:'Oude montage',deletedAt:'2026-11-01T10:00:00Z'}];
  state.settings.calendar={workweek:{1:true,2:true,3:true,4:true,5:true,6:false,7:false},overrides:{'2026-12-25':true}};
  const employees=[{id:'E1',name:'Ada Planner',email:'local-admin@cws.test',dept:'EN',active:true,ma:8,di:8,wo:8,do:8,vr:8,za:0,zo:0},{id:'E2',name:'Bas Maker',email:'maker@cws.test',dept:'PR',active:true,ma:8,di:8,wo:8,do:8,vr:8,za:0,zo:0}];
  state.settings.tables.employees=employees;state.resources={order:['E1','E2'],byId:Object.fromEntries(employees.map(row=>[row.id,row]))};
  state.projects={order:['P1','P2'],byId:{P1:{id:'P1',nr:'R08-A',name:'Hal Alpha',client:'Klant Alpha',status:'Ingepland',start:'01-12-2026',needHours:16,deptHours:{EN:16}},P2:{id:'P2',nr:'R08-B',name:'Hal Beta',client:'Klant Beta',status:'In te plannen',start:'01-12-2026',needHours:8,deptHours:{PR:8}}},deptHours:[{projectId:'P1',deptId:'EN',hours:16},{projectId:'P2',deptId:'PR',hours:8}]};
  state.ganttV2={byProject:{P1:{rows:[{id:'F',type:'summary',name:'Fase Alpha',department:'EN'},{id:'UNPLANNED',type:'task',name:'Ongeplande Engineering taak',department:'EN',hours:8,manualHours:8,hoursMode:'manual'},{id:'TASK',type:'task',name:'Geplande Engineering taak',department:'EN',hours:8,manualHours:8,hoursMode:'manual'}],sched:{TASK:{start:'2026-12-01',end:'2026-12-01',explicitRange:true,workdays:1}},revisions:[]}},ui:{projectId:'P1'}};
  state.planningAssignments=Array.from({length:8},(_,index)=>({id:`OWN-${index+1}`,projectId:'P1',title:`Eigen handtaak ${index+1}`,date:'2026-12-01',startTime:'08:00',endTime:'09:00',hours:1,departmentId:'EN',employeeIds:['E1'],source:'manual',hoursSource:'manual-assignment',status:'gepland'}));
  state.planningAssignments.push({id:'OTHER',projectId:'P2',title:'Andermans handtaak',date:'2026-12-02',startTime:'08:00',endTime:'10:00',hours:2,departmentId:'PR',employeeIds:['E2'],source:'manual',hoursSource:'manual-assignment',status:'gepland'});
  state.planningAssignments.push({id:'HISTORY',projectId:'P1',title:'Historische handtaak',date:'2026-12-03',hours:3,departmentId:'OLD',employeeIds:[],source:'manual',hoursSource:'manual-assignment',status:'gepland'});
  state.projectPlanning={byWeek:{'2026-W49':[{id:'W1',projectId:'P1',owner:'Eigenaar Alpha',priority:'Hoog',note:'Notitie Alpha'}],'2026-W50':[{id:'W2',projectId:'P2',owner:'Eigenaar Beta',priority:'Normaal',note:'Notitie Beta'}]}};
  state.transport={vehicles:[{id:'V1',name:'Vrachtwagen'}],drivers:[{id:'D1',name:'Chauffeur'}],locations:[{id:'L1',name:'Werkplaats'},{id:'L2',name:'Bouwplaats'}],trips:[{id:'TR1',date:'2026-12-01',start:'08:00',end:'10:00',projectId:'P1',vehicleId:'V1',driverId:'D1',fromId:'L1',toId:'L2',minutes:90,status:'Gepland'},{id:'TR2',date:'2026-12-02',start:'08:00',end:'10:00',projectId:'P2',vehicleId:'V1',driverId:'D1',fromId:'L1',toId:'L2',minutes:60,status:'Gepland'}]};
  state.allocations={byWeek:{'2026-W49':[{id:'AL1',projectId:'P1',resId:'E1',hours:8},{id:'AL2',projectId:'P2',resId:'E2',hours:2}],'2026-W49@A':[{id:'AA1',projectId:'P1',resId:'E1',hours:3},{id:'AA2',projectId:'P2',resId:'E2',hours:7}]}};
  state.ui.week={year:2026,week:49};state.ui.departmentPlanningDate='2026-12-01';state.ui.globalDepartment='';state.ui.lastTab='Alle';
  state.portalInvites=[{email:'invited@cws.test',role:'viewer',departmentId:'EN',invitedAt:'2026-12-01',expiresAt:'2026-12-08'}];
  return state;
}
async function seed(request,baseURL){
  const headers={'X-CWS-Local-User-Email':'local-admin@cws.test',Origin:new URL(baseURL).origin},old=await request.get('/api/state?payload=raw-state',{headers});
  expect(old.ok()).toBe(true);const baseVersion=Number(old.headers()['x-cws-version']||0);
  const result=await request.put('/api/state',{headers:{...headers,'X-CWS-Destructive-Intent':'import','X-CWS-Destructive-Confirm':String(baseVersion)},data:{baseVersion,state:fixture()}});expect(result.ok(),await result.text()).toBe(true);
}
async function open(page,app){
  await page.goto('/index.html?app='+app,{waitUntil:'domcontentloaded'});await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');await expect(page.locator('#appFrame')).toHaveAttribute('data-loaded-app',app);
  await expect.poll(()=>page.evaluate(()=>CWS.storageStatus.liveReadiness?.lightweight===true)).toBe(true);return page.frameLocator('#appFrame');
}
async function preview(frame,button){
  await button.click();await expect(frame.locator('#cwsPrintDialog')).toBeVisible();await expect(frame.locator('#cwsPrintConfirm')).toBeEnabled();
  await expect(frame.locator('#cwsPrint-paper option')).toHaveText(['A4','A3','A2','A1','A0']);
  return frame.frameLocator('#cwsPrintPreview');
}
test.beforeEach(async({request,baseURL,page})=>{await seed(request,baseURL);await page.clock.setFixedTime(new Date('2026-12-01T10:00:00Z'));});

const routes=[
  {app:'projecten',button:'#printBtn',text:'Hal Alpha'},
  {app:'projectoverzicht',button:'#print',text:'Hal Alpha'},
  {app:'projectplanning',button:'#print',text:'Notitie Alpha'},
  {app:'transport',button:'#print',text:'Vrachtwagen'},
  {app:'rapporten',button:'#printBtn',text:'Hal Alpha'},
  {app:'afdelingsplanning-maand',button:'[data-print-current]',text:'Eigen handtaak 8'},
  {app:'werkvoorraad',button:'[data-print-current]',text:'Ongeplande Engineering taak'},
  {app:'resources',button:'[data-print-current]',text:'Ada Planner'},
  {app:'conflicten',button:'[data-print-current]',text:'Conflicten'},
  {app:'mijnwerk',button:'[data-print-own="week"]',text:'Eigen handtaak 8'},
  {app:'rollenrechten',button:'[data-print-current]',text:'Projecten bekijken',before:async f=>f.locator('[data-roles-tab="rights"]').click()}
];
for(const route of routes)test(`${route.app}: real print action uses the common preview and all paper sizes without writes`,async({page})=>{
  const errors=[],writes=[];page.on('pageerror',error=>errors.push(error.message));
  const f=await open(page,route.app);await route.before?.(f);
  const before=await page.evaluate(()=>JSON.stringify(CWS.getState()));page.on('request',request=>{if(request.method()==='PUT'&&new URL(request.url()).pathname==='/api/state')writes.push(request.url());});
  const p=await preview(f,f.locator(route.button));await expect(p.locator('body')).toContainText(route.text);await expect(p.locator('body')).not.toContainText('Oude montage');
  for(const [paper,size] of [['A2','594mm 420mm'],['A1','841mm 594mm'],['A0','1189mm 841mm']]){
    await f.locator('#cwsPrint-paper').selectOption(paper);await f.locator('#cwsPrint-orientation').selectOption('landscape');await expect(f.locator('#cwsPrintConfirm')).toBeEnabled();
    await expect.poll(()=>f.locator('#cwsPrintPreview').getAttribute('srcdoc')).toContain(size);await expect(p.locator('body')).toContainText(route.text);
  }
  await f.getByRole('button',{name:'Annuleren',exact:true}).click();expect(await page.evaluate(()=>JSON.stringify(CWS.getState()))).toBe(before);expect(writes).toEqual([]);expect(errors).toEqual([]);
});

test('planning calendar includes every task, narrows department and period, and preserves historical hours without deleted names',async({page})=>{
  const f=await open(page,'afdelingsplanning-maand'),writes=[],before=await page.evaluate(()=>JSON.stringify(CWS.getState()));page.on('request',request=>{if(request.method()==='PUT'&&new URL(request.url()).pathname==='/api/state')writes.push(request.url());});
  const p=await preview(f,f.locator('[data-print-current]'));await expect(f.locator('#cwsPrint-period')).toHaveValue('current');await expect(f.locator('#cwsPrint-layout')).toHaveValue('timeline');
  await f.locator('#cwsPrint-period').selectOption('month');await f.locator('#cwsPrint-layout').selectOption('calendar');
  await expect(p.locator('.cp-calendar-task').filter({hasText:'Eigen handtaak'})).toHaveCount(8);await expect(p.locator('.cp-day')).toHaveCount(35);
  await expect(p.locator('body')).toContainText('Historische handtaak');await expect(p.locator('body')).toContainText('Zonder afdeling');await expect(p.locator('body')).not.toContainText('Oude montage');await expect(p.locator('.cp-calendar-task').filter({hasText:'Historische handtaak'})).toContainText('Mensuren: 3');
  await expect(f.locator('#cwsPrint-department option')).toHaveText(['Alle afdelingen binnen selectie','Engineering','Productie','Zonder afdeling']);
  await f.locator('#cwsPrint-department').selectOption('PR');await expect(p.locator('body')).toContainText('Andermans handtaak');await expect(p.locator('body')).not.toContainText('Eigen handtaak');await expect(f.locator('#cwsPrintStatus')).toContainText('2 uur');
  await f.locator('#cwsPrint-layout').selectOption('list');await f.locator('#cwsPrint-period').selectOption('day');await f.locator('#cwsPrint-anchor').fill('2026-12-02');
  await expect(p.locator('[data-print-row]')).toHaveCount(1);await expect(f.locator('#cwsPrintStatus')).toContainText('02-12-2026 t/m 02-12-2026');
  await f.getByRole('button',{name:'Annuleren',exact:true}).click();await f.locator('[data-print-current]').click();await expect(f.locator('#cwsPrint-period')).toHaveValue('current');await expect(f.locator('#cwsPrint-layout')).toHaveValue('timeline');await expect(f.locator('#cwsPrint-department')).toHaveValue('');
  await f.getByRole('button',{name:'Annuleren',exact:true}).click();expect(await page.evaluate(()=>JSON.stringify(CWS.getState()))).toBe(before);expect(writes).toEqual([]);
});

test('project selection and department controls intersect actual filtered rows, while projectplanning keeps selected week',async({page})=>{
  let f=await open(page,'projecten');await f.locator('#rows tr[data-cws-row-key="P1"] input[type="checkbox"]').check();let p=await preview(f,f.locator('#printBtn'));
  await expect(f.locator('#cwsPrint-selection')).toHaveValue('selected');await expect(p.locator('body')).toContainText('Hal Alpha');await expect(p.locator('body')).not.toContainText('Hal Beta');
  await f.locator('#cwsPrint-selection').selectOption('current');await f.locator('#cwsPrint-department').selectOption('PR');await expect(p.locator('body')).toContainText('Hal Beta');await expect(p.locator('body')).not.toContainText('Hal Alpha');await expect(f.locator('#cwsPrintStatus')).toContainText('8 uur');
  await f.getByRole('button',{name:'Annuleren',exact:true}).click();
  await page.evaluate(()=>Router.loadApp('projectplanning'));await expect(page.locator('#appFrame')).toHaveAttribute('data-loaded-app','projectplanning');f=page.frameLocator('#appFrame');p=await preview(f,f.locator('#print'));
  await expect(f.locator('#cwsPrint-week')).toHaveValue('2026-W49');await expect(p.locator('body')).toContainText('Notitie Alpha');await expect(p.locator('body')).not.toContainText('Notitie Beta');
  await f.locator('#cwsPrint-week').selectOption('2026-W50');await expect(p.locator('body')).toContainText('Notitie Beta');await expect(p.locator('body')).not.toContainText('Notitie Alpha');
});

test('transport custom date controls validate range and filter actual trip project departments',async({page})=>{
  const f=await open(page,'transport');await f.locator('#dateFilter').fill('2026-12-01');await f.locator('#dateFilter').dispatchEvent('change');const p=await preview(f,f.locator('#print'));
  await expect(p.locator('tbody [data-print-row]')).toHaveCount(1);await expect(p.locator('body')).toContainText('R08-A');await expect(f.locator('#cwsPrint-start')).toBeHidden();
  await f.locator('#cwsPrint-period').selectOption('custom');await expect(f.locator('#cwsPrint-start')).toBeVisible();await f.locator('#cwsPrint-start').fill('2026-12-02');await f.locator('#cwsPrint-end').fill('2026-12-01');await expect(f.locator('#cwsPrintConfirm')).toBeDisabled();await expect(f.locator('#cwsPrintStatus')).toContainText('einddatum ligt vóór');
  await f.locator('#cwsPrint-end').fill('2026-12-02');await f.locator('#cwsPrint-department').selectOption('PR');await expect(f.locator('#cwsPrintConfirm')).toBeEnabled();await expect(p.locator('body')).toContainText('R08-B');await expect(p.locator('body')).not.toContainText('R08-A');await expect(f.locator('#cwsPrintStatus')).toContainText('60 minuten');
});

test('department report print retains the chosen scenario and staffing meaning while recomputing the narrowed summary',async({page})=>{
  const f=await open(page,'rapporten');await f.locator('#templates').getByText('Afdeling belasting (week)',{exact:true}).click();await f.locator('#scenarioSel').selectOption('A');
  await expect(f.locator('#previewRows tr').filter({hasText:'Productie'}).locator('td')).toHaveText(['Productie','40.0','7.0','18%']);
  const p=await preview(f,f.locator('#printBtn'));await f.locator('#cwsPrint-department').selectOption('PR');
  await expect(p.locator('body')).toContainText('Scenario A');await expect(p.locator('thead')).toContainText('Personeelscapaciteit (h)');await expect(p.locator('[data-print-row]')).toHaveCount(1);
  await expect(p.locator('[data-print-row] td')).toHaveText(['Productie','40.0','7.0','18%']);await expect(f.locator('#cwsPrintStatus')).toContainText('40 uur personeelscapaciteit · 7 uur ingepland · 33 uur verschil');
  await f.locator('#cwsPrint-paper').selectOption('A1');await expect(p.locator('[data-print-row] td')).toHaveText(['Productie','40.0','7.0','18%']);await expect(p.locator('body')).not.toContainText('Engineering');
});

test('resource filtering, own-work identity and role descriptions remain meaningful inside the common dialog',async({page})=>{
  let f=await open(page,'resources'),p=await preview(f,f.locator('[data-print-current]'));
  await f.locator('#cwsPrint-department').selectOption('PR');await expect(p.locator('body')).toContainText('Bas Maker');await expect(p.locator('body')).not.toContainText('Ada Planner');await f.getByRole('button',{name:'Annuleren',exact:true}).click();
  await page.evaluate(()=>Router.loadApp('mijnwerk'));await expect(page.locator('#appFrame')).toHaveAttribute('data-loaded-app','mijnwerk');f=page.frameLocator('#appFrame');p=await preview(f,f.locator('[data-print-own="week"]'));
  await f.locator('#cwsPrint-period').selectOption('month');await expect(p.locator('body')).toContainText('Eigen handtaak 8');await expect(p.locator('body')).not.toContainText('Andermans handtaak');await expect(f.locator('#cwsPrint-department option')).toHaveText(['Alle afdelingen binnen selectie','Engineering']);await f.getByRole('button',{name:'Annuleren',exact:true}).click();
  await page.evaluate(()=>Router.loadApp('rollenrechten'));await expect(page.locator('#appFrame')).toHaveAttribute('data-loaded-app','rollenrechten');f=page.frameLocator('#appFrame');await f.locator('[data-roles-tab="rights"]').click();p=await preview(f,f.locator('[data-print-current]'));
  await expect(f.locator('#cwsPrint-department')).toHaveCount(0);await expect(f.locator('#cwsPrint-descriptions')).not.toBeChecked();await expect(p.locator('details')).toHaveCount(0);
  await f.locator('#cwsPrint-descriptions').check();await expect(p.locator('details[open]')).toHaveCount(1);await expect(p.locator('body')).toContainText('Rolbeschrijvingen en werkafspraken');
});
