import {test,expect} from '@playwright/test';
import {DEFAULT_STATE_JSON} from '../../../functions/api/_shared.js';
import {internalCompanyStorage} from '../helpers/internal-company.mjs';
test.use({storageState:internalCompanyStorage});
async function seed(request,baseURL,{linked=true}={}){
  const headers={'X-CWS-Local-User-Email':'local-admin@cws.test','X-CWS-Company':'internal',Origin:new URL(baseURL).origin},response=await request.get('/api/state?payload=raw-state',{headers}),version=Number(response.headers()['x-cws-version']),state=JSON.parse(DEFAULT_STATE_JSON);
  const people=[{id:'JAN',name:'Jan',email:linked?'local-admin@cws.test':'different@example.test',type:'employee',active:true,dept:'MO',ma:8,di:8,wo:8,do:8,vr:8,za:0,zo:0},{id:'PIET',name:'Piet',email:'piet@example.test',type:'employee',active:true,dept:'MO',ma:8,di:8,wo:8,do:8,vr:8,za:0,zo:0}];
  state.settings.tables.departments=[{id:'WVB',name:'Werkvoorbereiding'},{id:'PR',name:'Productie'},{id:'MO',name:'Montage'}];state.settings.tables.employees=people;state.resources={order:people.map(row=>row.id),byId:Object.fromEntries(people.map(row=>[row.id,row]))};
  state.projects={order:['P'],byId:{P:{id:'P',nr:'V-01',name:'Hal Noord',client:'Klant Noord',status:'Ingepland',needHours:100}},deptHours:[]};state.ganttV2.byProject={P:{projectId:'P',rows:[{id:'T',name:'Tekenen',type:'task',department:'WVB',hoursMode:'manual',manualHours:40,hours:40,unscheduled:true,status:'Niet gestart'}],sched:{},revisions:[]}};
  state.planningAssignments=['A','B'].map((id,i)=>({id,dayPlanningVersion:1,projectId:'P',ganttTaskId:'',title:i?'Niet voor mij':'Monteren',departmentId:'MO',date:'2026-12-14',startTime:'08:00',endTime:'10:00',hours:2,requiredPeople:1,employeeIds:[i?'PIET':'JAN'],resourceBookings:[],requirements:[],location:'Borne',source:'manual',hoursSource:'manual-assignment',releaseStatus:'concept',status:'gepland'}));
  const saved=await request.put('/api/state',{headers:{...headers,'X-CWS-Destructive-Intent':'import','X-CWS-Destructive-Confirm':String(version)},data:{state,baseVersion:version}});expect(saved.ok(),await saved.text()).toBe(true);
  const pref=await request.get('/api/preferences?screen=dayplanning',{headers}),current=await pref.json();const reset=await request.put('/api/preferences?screen=dayplanning',{headers,data:{version:current.version,settings:{}}});expect(reset.ok(),await reset.text()).toBe(true);
}
async function open(page){await page.goto('/index.html?app=capaciteit-dagplanning&lang=nl');await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');const f=page.frameLocator('#appFrame');await expect(f.getByTestId('dayplanning-board')).toBeVisible();return f;}
const facts=page=>page.evaluate(()=>JSON.stringify({projects:CWS.getState().projects,gantt:CWS.getState().ganttV2,assignments:CWS.getState().planningAssignments,resources:CWS.getState().resources}));
const view=page=>page.evaluate(()=>document.querySelector('#appFrame').contentWindow.CWS_DayPlanningBoard.getState());
test.beforeEach(async({request,baseURL})=>seed(request,baseURL));

test('three starter layouts use existing departments and source data without creating records',async({page})=>{
  const f=await open(page),before=await facts(page),select=f.locator('[data-dp=preset]');
  await select.selectOption('start:engineering');await expect(f.getByTestId('planboard-work')).toBeVisible();expect((await view(page)).departmentId).toBe('WVB');await expect(f.locator('.pw-table')).toContainText('Klant Noord');await expect(f.locator('.pw-table')).toContainText('Tekenen');
  await select.selectOption('start:workshop');expect((await view(page)).layout).toBe('work-sequence');expect((await view(page)).departmentId).toBe('PR');
  await select.selectOption('start:assembly');expect((await view(page)).layout).toBe('board');expect((await view(page)).departmentId).toBe('MO');expect((await view(page)).periodDays).toBe(7);expect((await view(page)).columns).toContain('location');expect(await facts(page)).toBe(before);
});
test('named views retain relative periods and axes through rename, draft cancellation, deletion and reload',async({page})=>{
  const f=await open(page),before=await facts(page);await f.locator('[data-dp=preset]').selectOption('start:assembly');await f.getByRole('button',{name:'Assen wisselen',exact:true}).click();
  await f.locator('[data-action=save-view]').click();await f.getByRole('textbox',{name:'Naam van deze weergave',exact:true}).fill('Montage deze week');await f.locator('[data-view-period]').selectOption('this-week');await f.getByRole('button',{name:'Opslaan',exact:true}).click();
  await f.locator('[data-dp=preset]').selectOption('start:engineering');await f.locator('[data-action=save-view]').click();await f.getByRole('textbox',{name:'Naam van deze weergave',exact:true}).fill('Tekenwerk');await f.getByRole('button',{name:'Opslaan',exact:true}).click();await expect(f.locator('[data-dp=preset] optgroup').last().locator('option')).toHaveCount(2);
  await f.locator('[data-dp=preset]').selectOption({label:'Montage deze week'});await expect(f.getByTestId('dayplanning-board')).toHaveAttribute('data-time-axis','left');
  await f.locator('[data-action=manage-views]').click();let manager=f.locator('.dp-preset-manager');await manager.locator('[data-view-remove]').first().click();await f.getByRole('button',{name:'Annuleren',exact:true}).click();await expect(f.locator('[data-dp=preset] optgroup').last().locator('option')).toHaveCount(2);
  await f.locator('[data-action=manage-views]').click();manager=f.locator('.dp-preset-manager');await manager.locator('[data-view-name]').first().fill('Montage actueel');await manager.locator('[data-view-remove]').nth(1).click();await f.getByRole('button',{name:'Opslaan',exact:true}).click();await expect(f.locator('[data-dp=preset] optgroup').last().locator('option')).toHaveCount(1);
  await page.reload();await expect(f.getByTestId('dayplanning-board')).toBeVisible();await f.locator('[data-dp=preset]').selectOption({label:'Montage actueel'});const actual=await view(page);expect(actual.periodDays).toBe(7);expect(actual.savedViews[0].period).toBe('this-week');expect(actual.savedViews[0].name).toBe('Montage actueel');await expect(f.getByTestId('dayplanning-board')).toHaveAttribute('data-time-axis','left');expect(await facts(page)).toBe(before);
});
test('My schedule follows the authenticated employee link and keeps other employees work out of the view',async({page})=>{
  const f=await open(page);await f.getByRole('button',{name:'Mijn planning',exact:true}).click();await expect(page.locator('#appFrame')).toHaveAttribute('data-active-app','mijnwerk');await f.locator('details').filter({has:f.locator('summary').filter({hasText:'Alle eigen werkzaamheden'})}).locator('summary').click();await expect(f.locator('#cpRoot')).toContainText('Monteren');await expect(f.locator('#cpRoot')).not.toContainText('Niet voor mij');
});
test('My schedule has a clear empty state when the account has no employee link',async({page,request,baseURL})=>{
  await seed(request,baseURL,{linked:false});const f=await open(page);await f.getByRole('button',{name:'Mijn planning',exact:true}).click();await expect(page.locator('#appFrame')).toHaveAttribute('data-active-app','mijnwerk');await expect(f.locator('.cp-alert')).toContainText('nog niet aan een medewerker gekoppeld');await expect(f.locator('#cpRoot')).not.toContainText('Niet voor mij');await expect(f.locator('#cpRoot')).not.toContainText('Monteren');
});
