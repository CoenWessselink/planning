import {test,expect} from '@playwright/test';
import {dayPlanningB0} from '../helpers/dayplanning-fixture.mjs';
import {internalCompanyStorage} from '../helpers/internal-company.mjs';

test.use({storageState:internalCompanyStorage,viewport:{width:1700,height:1250}});
const frame=page=>page.frameLocator('#appFrame');
const rows=(f,id)=>f.locator('#resources [data-row-id="'+id+'"]');
const cell=(f,id,day)=>f.locator('.pb-cell[data-row-id="'+id+'"][data-col-id=d'+day+']');
const assignments=page=>page.evaluate(()=>CWS.getState().planningAssignments);
const action=async(f,node,name)=>{
  await node.click({button:'right'});
  await f.getByRole('menu').getByRole('button',{name,exact:true}).click();
};
async function reload(page){
  expect(await page.evaluate(()=>CWS.persistNow('weekboard-order-test'))).toBe(true);
  await page.reload();
  await expect(frame(page).locator('#viewSel')).toBeVisible();
}

test.beforeEach(async({page,request,baseURL})=>{
  expect(new URL(baseURL).hostname).toBe('127.0.0.1');
  const headers={'X-CWS-Local-User-Email':'local-admin@cws.test','X-CWS-Company':'internal',Cookie:'cws_company=internal',Origin:baseURL};
  const version=Number((await request.get('/api/state?payload=raw-state',{headers})).headers()['x-cws-version']);
  const state=dayPlanningB0();
  state.ui.week={year:2026,week:50};state.ui.planView='week';
  state.planningAssignments.push(
    {id:'friday',date:'2026-12-11',title:'Vrijdag meten',departmentId:'PR',projectId:'P-26041',employeeIds:['PIET'],hours:2,source:'manual',startTime:'08:00',endTime:'10:00',releaseStatus:'concept'},
    {id:'draft',date:'2026-12-08',title:'',departmentId:'',projectId:'P-26041',employeeIds:[],hours:2,source:'manual',startTime:'08:00',endTime:'10:00',releaseStatus:'concept'}
  );
  const response=await request.put('/api/state',{headers:{...headers,'X-CWS-Destructive-Intent':'import','X-CWS-Destructive-Confirm':String(version)},data:{baseVersion:version,state}});
  expect(response.ok(),await response.text()).toBe(true);
  await page.goto('/index.html?app=planbord');
  await expect(cell(frame(page),'JAN',1)).toContainText('Maatcontrole');
});

test('Weekbord verplaatst dagen en resources met inhoud, drukt de hele week af en behoudt boekingen',async({page})=>{
  const f=frame(page), before=await assignments(page);
  const day=n=>f.locator('#days [data-col-id=d'+n+']');
  const note=cell(f,'PIET',5).locator('.pb-note');
  await note.fill('Steiger controleren');await note.blur();
  await action(f,day(1),'Kolom naar rechts');
  await expect(f.locator('#days').locator('div').nth(1)).toHaveAttribute('data-col-id','d1');
  await day(5).dragTo(day(2));
  await expect(f.locator('#days div').first()).toHaveAttribute('data-col-id','d5');
  await expect(f.locator('.pb-gridrow[data-row-id=PIET] .pb-cell').first()).toContainText('Vrijdag meten');
  const ordered=f.locator('#resources .res-row');
  const firstFree=await rows(f,'dept:').evaluate(el=>[...el.parentElement.children].indexOf(el));
  await action(f,rows(f,'dept:'),'Rij omlaag');
  await expect(ordered.nth(firstFree+1)).toHaveAttribute('data-row-id','dept:');
  await rows(f,'PIET').dragTo(ordered.first());
  await expect(f.locator('#resources .res-row').first()).toHaveAttribute('data-row-id','PIET');
  await expect(f.locator('#grid .pb-gridrow').first()).toHaveAttribute('data-row-id','PIET');
  await reload(page);
  await expect(f.locator('#resources .res-row').first()).toHaveAttribute('data-row-id','PIET');
  await expect(ordered.nth(firstFree+2)).toHaveAttribute('data-row-id','dept:');
  await expect(f.locator('#days div').first()).toHaveAttribute('data-col-id','d5');
  await expect(note).toHaveText('Steiger controleren');
  expect(await assignments(page)).toEqual(before);
  await f.locator('#printWeekBoard').click();
  const preview=f.frameLocator('#cwsPrintPreview');
  await expect(preview.locator('thead th')).toHaveCount(6);
  await expect(preview.locator('thead th').nth(1)).toContainText('11-12-2026');
  await expect(preview.locator('tbody tr').first().locator('td').nth(1)).toContainText('Vrijdag meten');
  await expect(preview.locator('body')).toContainText('Steiger controleren');
  await expect(preview.locator('body')).toContainText('Maatcontrole');
  await expect(preview.locator('body')).toContainText('Los werkpakket');
  await page.keyboard.press('Escape');
  await cell(f,'dept:',2).locator('[data-assignment-id=draft]').dragTo(cell(f,'dept:',5));
  await expect(cell(f,'dept:',5)).toContainText('Los werkpakket');
  await reload(page);
  expect((await assignments(page)).find(item=>item.id==='draft')).toMatchObject({departmentId:'',date:'2026-12-11'});
});

test('Overzicht verplaatst met menu en toetsenbord, houdt verborgen rijen op hun plaats en drukt de zichtbare cellen af',async({page})=>{
  const f=frame(page);
  await f.locator('#viewSel').selectOption('overview');
  const headers=f.locator('#ovHead th'),body=f.locator('#ovBody tr');
  const material=body.nth(1).locator('[data-col-id=d1]');
  await material.fill('Filtertest 1');await material.blur();
  const last=body.nth(3).locator('[data-col-id=d1]');
  await last.fill('Filtertest 2');await last.blur();
  await action(f,headers.nth(2),'Kolom naar links');
  await expect(headers.nth(1)).toHaveAttribute('data-col-id','d1');
  await headers.nth(1).press('Alt+Shift+ArrowLeft');
  await expect(headers.first()).toHaveAttribute('data-col-id','act');
  await headers.nth(1).press('Alt+Shift+ArrowRight');
  await expect(headers.nth(2)).toHaveAttribute('data-col-id','d1');
  await f.locator('#search').fill('Filtertest');
  await expect(body).toHaveCount(2);
  await action(f,body.last().locator('[data-col-id=act]'),'Rij omhoog');
  await expect(body.first()).toContainText('Filtertest 2');
  await f.locator('#printWeekBoard').click();
  const preview=f.frameLocator('#cwsPrintPreview');
  await expect(preview.locator('tbody tr')).toHaveCount(2);
  await expect(preview.locator('tbody tr').first()).toContainText('Filtertest 2');
  await page.keyboard.press('Escape');
  await f.locator('#search').fill('');
  await expect(body.nth(2)).toHaveAttribute('data-row-id','AHMED');
  await f.locator('#undoBtn').click();await expect(body.nth(1)).toContainText('Filtertest 1');
  await f.locator('#redoBtn').click();await expect(body.nth(1)).toContainText('Filtertest 2');
  await reload(page);
  await f.locator('#viewSel').selectOption('overview');
  await expect(body.nth(1)).toContainText('Filtertest 2');
  await expect(body.nth(2)).toHaveAttribute('data-row-id','AHMED');
  await expect(body.nth(3)).toContainText('Filtertest 1');
});

test('Weekbord toont optioneel het weekend met de juiste notities en weekafdruk',async({page})=>{
  const f=frame(page), days=f.locator('#days .pb-dayhead');
  await expect(days).toHaveCount(5);
  await f.locator('#weekend').check();
  await expect(days).toHaveCount(7);
  const note=cell(f,'JAN',7).locator('.pb-note');
  await note.fill('Zondag inspectie');await note.blur();
  await action(f,days.last(),'Kolom naar links');
  await f.locator('#weekend').uncheck();
  await expect(days).toHaveCount(5);
  await expect(note).toHaveCount(0);
  await action(f,days.first(),'Kolom naar rechts');
  await f.locator('#weekend').check();
  await expect(days.nth(5)).toHaveAttribute('data-col-id','d7');
  await expect(note).toHaveText('Zondag inspectie');
  await expect(f.locator('.pb-assignment')).not.toContainText([/ · 0u · /]);
  await f.locator('#printWeekBoard').click();
  const preview=f.frameLocator('#cwsPrintPreview');
  await expect(preview.locator('thead th')).toHaveCount(8);
  await expect(preview.locator('thead th').nth(6)).toContainText('13-12-2026');
  await expect(preview.locator('body')).toContainText('Zondag inspectie');
  await expect(preview.locator('body')).not.toContainText(' · 0u');
});

test('Een nog actieve cel blijft behouden bij een rijverplaatsing met het toetsenbord',async({page})=>{
  const f=frame(page);
  await f.locator('#viewSel').selectOption('overview');
  const td=f.locator('#ovBody tr[data-row-id=PIET] [data-col-id=d4]');
  await td.fill('Invoer direct verplaatsen');
  await td.press('Alt+Shift+ArrowUp');
  await expect(f.locator('#ovBody tr').first()).toHaveAttribute('data-row-id','PIET');
  await expect(td).toHaveText('Invoer direct verplaatsen');
  await f.locator('#viewSel').selectOption('week');
  await f.locator('#days [data-col-id=d1]').click();
  await f.getByRole('menu').getByRole('button',{name:'Kolom naar rechts'}).click();
  await expect(f.locator('#days div').nth(1)).toHaveAttribute('data-col-id','d1');
  await reload(page);
  await expect(cell(f,'PIET',4).locator('.pb-note')).toHaveText('Invoer direct verplaatsen');
});

test('Weekbord gebruikt dezelfde taal in het verplaatsmenu en op de afdruk',async({page})=>{
  for(const [lang,actionName,title] of [['de','Spalte nach rechts','Wochenplanung'],['en','Move column right','Weekly schedule']]){
    await page.goto('/index.html?app=planbord&lang='+lang);
    const f=frame(page);
    await f.locator('#days .pb-dayhead').first().click({button:'right'});
    await expect(f.getByRole('menu').getByRole('button',{name:actionName})).toBeEnabled();
    await page.keyboard.press('Escape');
    await f.locator('#printWeekBoard').click();
    const preview=f.frameLocator('#cwsPrintPreview');
    await expect(preview.locator('h1')).toHaveText(title);
    await expect(preview.locator('body')).toContainText('Vrijdag meten');
    expect(await preview.locator('title').textContent()).toMatch(new RegExp('^'+title+' – '));
  }
});
