import {test,expect} from '@playwright/test';
import {enableMobileEditing} from '../helpers/mobile-view.mjs';

import fs from 'node:fs/promises';
import path from 'node:path';
import {DEFAULT_STATE_JSON} from '../../../functions/api/_shared.js';
import {internalCompanyStorage} from '../helpers/internal-company.mjs';

test.use({storageState:internalCompanyStorage});

const headers={'X-CWS-Local-User-Email':'local-admin@cws.test'};
const evidence=process.env.CWS_EMPLOYEE_SCREENSHOTS||'';
async function state(request){
  const response=await request.get('/api/state?payload=raw-state',{headers});expect(response.ok()).toBe(true);
  return{version:Number(response.headers()['x-cws-version']),state:await response.json()};
}
async function seed(request,baseURL){
  const before=await state(request),s=JSON.parse(DEFAULT_STATE_JSON);
  const departments=[{id:'P',name:'Productie',code:'PRO',active:true,color:'#176be8'},{id:'M',name:'Montage',code:'MON',active:true,color:'#35a26a'}];
  s.settings.tables.departments=departments;s.departments={order:['P','M'],byId:Object.fromEntries(departments.map(row=>[row.id,{...row}]))};
  s.settings.tables.employees=[
    {id:'E1',name:'Lisa ID',dept:'P',email:'lisa@example.test',ma:8,di:8,wo:8,do:8,vr:8,za:0,zo:0,active:true,overrides:{'2026-12-11':true}},
    {id:'E2',name:'Sven naam',dept:'Productie',ma:8,di:8,wo:8,do:8,vr:8,za:0,zo:0,active:true},
    {id:'E3',name:'Emma code',dept:'MON',ma:8,di:8,wo:8,do:8,vr:8,za:0,zo:0,active:true},
    {id:'E4',name:'Nog indelen',dept:'',ma:0,di:0,wo:0,do:0,vr:0,za:0,zo:0,active:true},
    {id:'E5',name:'Historisch behouden',dept:'VOORMALIG',ma:4,di:4,wo:4,do:4,vr:4,za:0,zo:0,active:false}
  ];
  s.settings.calendar={workweek:{1:true,2:true,3:true,4:true,5:true,6:false,7:false},overrides:{'2026-12-25':true}};
  const response=await request.put('/api/state',{headers:{...headers,Origin:new URL(baseURL).origin,'X-CWS-Destructive-Intent':'import','X-CWS-Destructive-Confirm':String(before.version)},data:{baseVersion:before.version,state:s}});
  expect(response.ok()).toBe(true);
}
async function open(page,language='nl',mobile=false){
  await page.goto(`/index.html?app=instellingen&lang=${language}`,{waitUntil:'domcontentloaded'});
  await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');
  await expect(page.locator('#appFrame')).toHaveAttribute('data-loaded-app','instellingen');
  const frame=page.frameLocator('#appFrame');
  if(mobile){
    await expect(frame.locator('#mobileSettingsOverview')).toBeVisible();
    await expect(frame.locator('[data-settings-view="tables"]')).toBeHidden();
    await enableMobileEditing(page);
  }
  await frame.locator('[data-settings-view="tables"]').click();
  const employees=frame.locator('#settingsCatalog [data-setting-id="werknemers"]');
  if(mobile){
    const group=frame.locator('#settingsCatalog details').filter({has:frame.locator('[data-setting-id="werknemers"]')});
    await expect(employees).toBeHidden();
    await group.locator('summary').click();
    await expect(employees).toBeVisible();
  }
  await employees.click();
  return{frame,table:frame.locator('.cws-modal').filter({has:frame.locator('.cws-table-filter-tabs')})};
}
async function screenshot(page,name){
  if(!evidence)return;await fs.mkdir(evidence,{recursive:true});await page.screenshot({path:path.join(evidence,name+'.png'),fullPage:true});
}
test.beforeEach(async({request,baseURL})=>seed(request,baseURL));

test('department tabs resolve canonical IDs and legacy names/codes, filter export and keep all source records',async({page,request})=>{
  const before=await state(request),{table}=await open(page);
  await expect(table.getByRole('tab',{name:'Alle 5',exact:true})).toHaveAttribute('aria-selected','true');
  await expect(table.getByRole('tab',{name:'Productie 2',exact:true})).toBeVisible();
  await table.getByRole('tab',{name:'Productie 2',exact:true}).click();
  await expect(table.locator('tbody tr')).toHaveCount(2);await expect(table.locator('tbody')).toContainText('Lisa ID');await expect(table.locator('tbody')).toContainText('Sven naam');
  await table.getByRole('button',{name:'Zichtbare selecteren',exact:true}).click();await expect(table.locator('.cws-selection-count')).toHaveText('2 geselecteerd');
  await table.getByRole('tab',{name:'Montage 1',exact:true}).click();await expect(table.locator('tbody tr')).toHaveCount(1);await expect(table.locator('.cws-selection-count')).toHaveText('0 geselecteerd');
  const download=page.waitForEvent('download');await table.getByRole('button',{name:'Export CSV',exact:true}).click();
  const file=await download,csv=await fs.readFile(await file.path(),'utf8');expect(csv).toContain('Emma code');expect(csv).not.toContain('Lisa ID');expect(csv).not.toContain('Historisch behouden');
  await table.locator('[data-el="q"]').fill('Geen overeenkomst');await expect(table.locator('tbody tr')).toHaveCount(0);
  await table.getByRole('button',{name:'Leeg',exact:true}).click();await expect(table.locator('tbody tr')).toHaveCount(1);
  await table.getByRole('tab',{name:'Zonder afdeling 1',exact:true}).click();await expect(table.locator('tbody')).toContainText('Nog indelen');
  await table.getByRole('tab',{name:'Niet-actieve afdelingen 1',exact:true}).click();await expect(table.locator('tbody')).toContainText('Historisch behouden');
  await table.getByRole('tab',{name:'Alle 5',exact:true}).click();await screenshot(page,'werknemers-afdelingstabs');
  expect(await state(request)).toEqual(before);
});

test('plus employee validates a draft and saves once with selected department, hours and calendar after reload',async({page,request})=>{
  const before=await state(request);let{frame,table}=await open(page);
  await table.getByRole('tab',{name:'Productie 2',exact:true}).click();await table.getByRole('button',{name:'+ Werknemer',exact:true}).click();
  const dialog=frame.getByRole('dialog',{name:'Werknemer toevoegen',exact:true});
  await expect(dialog.getByLabel('Naam',{exact:true})).toBeFocused();await expect(dialog.getByLabel('Afdeling',{exact:true})).toHaveValue('P');
  await expect(dialog.getByLabel('Maandag (uren)',{exact:true})).toHaveValue('8');await expect(dialog.getByLabel('Zaterdag (uren)',{exact:true})).toHaveValue('0');
  await dialog.getByRole('button',{name:'Opslaan',exact:true}).click();expect((await state(request)).state.settings.tables.employees).toEqual(before.state.settings.tables.employees);
  await dialog.getByLabel('Naam',{exact:true}).fill('  Robin Nieuw  ');await dialog.getByLabel('E-mail (optioneel)',{exact:true}).fill('robin@example.test');
  await dialog.getByLabel('Vrijdag (uren)',{exact:true}).fill('6.5');await expect(dialog.locator('#employeeWeekTotal')).toHaveText('38,5 uur');
  await screenshot(page,'werknemer-toevoegen');await dialog.getByRole('button',{name:'Opslaan',exact:true}).click();await expect(dialog).toHaveCount(0);
  await expect(table.locator('tbody tr')).toHaveCount(3);await expect(table.getByRole('tab',{name:'Productie 3',exact:true})).toHaveAttribute('aria-selected','true');
  const saved=await state(request),rows=saved.state.settings.tables.employees;
  expect(rows).toHaveLength(6);expect(rows.slice(0,5)).toEqual(before.state.settings.tables.employees);
  expect(rows[5]).toMatchObject({name:'Robin Nieuw',dept:'P',email:'robin@example.test',ma:8,vr:6.5,za:0,zo:0,totalWeek:38.5,active:true,workweek:{1:true,5:true,6:false,7:false},workdays:'Ma,Di,Wo,Do,Vr'});
  expect(rows[5].id).toMatch(/^EMP-/);expect(saved.state.settings.calendar).toEqual(before.state.settings.calendar);
  ({frame,table}=await open(page));await table.getByRole('tab',{name:'Productie 3',exact:true}).click();await expect(table.locator('tbody')).toContainText('Robin Nieuw');
  await table.getByRole('button',{name:'Sluiten',exact:true}).last().click();
  await expect(table).toBeHidden();
  await frame.locator('#settingsCatalog [data-setting-id="afdelingen"]').click();
  const departmentRow=frame.locator('.cws-modal tbody tr').filter({has:frame.locator('td[data-key="name"]').getByText('Productie',{exact:true})});
  await expect(departmentRow.locator('td[data-key="emp_count"]')).toHaveText('3');await expect(departmentRow.locator('td[data-key="cap_week"]')).toHaveText('118.5');
});

test('cancel and Escape discard the unsaved employee and leave the department overview open',async({page,request})=>{
  const before=await state(request),{frame,table}=await open(page);
  await table.getByRole('tab',{name:'Montage 1',exact:true}).click();
  for(const escape of [false,true]){
    await table.getByRole('button',{name:'+ Werknemer',exact:true}).click();const dialog=frame.getByRole('dialog',{name:'Werknemer toevoegen',exact:true});
    await dialog.getByLabel('Naam',{exact:true}).fill('Niet opslaan');
    if(escape)await dialog.getByLabel('Naam',{exact:true}).press('Escape');else await dialog.getByRole('button',{name:'Annuleren',exact:true}).click();
    await expect(dialog).toHaveCount(0);await expect(table).toBeVisible();await expect(table.getByRole('tab',{name:'Montage 1',exact:true})).toHaveAttribute('aria-selected','true');
    await expect(table.getByRole('button',{name:'+ Werknemer',exact:true})).toBeFocused();
  }
  expect(await state(request)).toEqual(before);
});

test('employee form works on a narrow phone and department tabs support keyboard navigation',async({page})=>{
  await page.setViewportSize({width:390,height:844});const{frame,table}=await open(page,'nl',true);
  await table.getByRole('tab',{name:'Alle 5',exact:true}).focus();await table.getByRole('tab',{name:'Alle 5',exact:true}).press('ArrowRight');
  await expect(table.getByRole('tab',{name:'Productie 2',exact:true})).toHaveAttribute('aria-selected','true');
  await table.getByRole('button',{name:'+ Werknemer',exact:true}).click();const dialog=frame.getByRole('dialog',{name:'Werknemer toevoegen',exact:true});
  expect(await dialog.locator('form').evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
  await expect(dialog.getByRole('button',{name:'Opslaan',exact:true})).toBeVisible();await screenshot(page,'werknemer-toevoegen-mobiel');
});

for(const language of ['en','de'])test(`new employee controls follow ${language} without translating department data`,async({page})=>{
  const{frame,table}=await open(page,language);
  await table.getByRole('tab',{name:'Productie 2',exact:true}).click();
  await table.getByRole('button',{name:language==='en'?'+ Employee':'+ Mitarbeiter',exact:true}).click();
  const dialog=frame.getByRole('dialog',{name:language==='en'?'Add employee':'Mitarbeiter hinzufügen',exact:true});
  await expect(dialog.getByLabel(language==='en'?'Department':'Abteilung',{exact:true})).toHaveValue('P');
  await expect(dialog.getByRole('button',{name:language==='en'?'Save':'Speichern',exact:true})).toBeVisible();
  expect(await frame.locator('#employeeCreateForm').evaluate(()=>window.CWSLocale.missing().filter(text=>/Werknemer|werknemer|Uren per werkdag|Totaal per week|\(uren\)/.test(text)))).toEqual([]);
});
