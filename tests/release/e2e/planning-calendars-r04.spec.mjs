import {selectPlanningLens} from '../helpers/planboard-perspective.mjs';
import {visualArea,hitVisible} from '../helpers/visual-viewport.mjs';
import {openPlanboardMore} from '../helpers/planboard-more.mjs';
import {test,expect} from '@playwright/test';
import {enableMobileEditing} from '../helpers/mobile-view.mjs';
import {dayPlanningB0,DAYPLANNING_DATE} from '../helpers/dayplanning-fixture.mjs';
const owner='calendar-owner@cws.test',CALENDAR_DATE='2026-12-08';
const headers=(baseURL,id='',email=owner)=>({Origin:new URL(baseURL).origin,'X-CWS-Local-User-Email':email,...(id?{'X-CWS-Company':id,Cookie:'cws_company='+id}:{})});
async function setup({page,context,request,baseURL}){
 const created=await request.post('/api/platform',{headers:headers(baseURL,'','local-admin@cws.test'),data:{name:'Calendar proof '+crypto.randomUUID(),ownerEmail:owner,status:'active'}});expect(created.status(),await created.text()).toBe(201);const company=(await created.json()).company,before=await request.get('/api/state?payload=raw-state',{headers:headers(baseURL,company.id)});
 const saved=await request.put('/api/state',{headers:headers(baseURL,company.id),data:{state:dayPlanningB0(),baseVersion:Number(before.headers()['x-cws-version'])}});expect(saved.ok(),await saved.text()).toBe(true);await context.setExtraHTTPHeaders({'X-CWS-Local-User-Email':owner});const selected=await context.request.post('/api/companies',{headers:headers(baseURL),data:{action:'select',companyId:company.id}});expect(selected.ok()).toBe(true);await page.setViewportSize({width:1680,height:1100});await page.goto('/index.html?app=instellingen');await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');return page.frameLocator('#appFrame');
}
const protectedState=page=>page.evaluate(()=>{const s=CWS.getState();return JSON.stringify({projects:s.projects,gantt:s.ganttV2.byProject,assignments:s.planningAssignments,resources:s.resources,employees:s.settings.tables.employees});});
const available=(page,id)=>page.frames().find(frame=>frame.parentFrame()===page.mainFrame()).evaluate(([id,date])=>CWS_DayPlanningModel.availability(CWS.getState(),id,date),[id,CALENDAR_DATE]);
async function save(page){const dialog=page.getByTestId('planning-calendar-dialog'),responsePromise=page.waitForResponse(response=>response.request().method()==='PUT'&&new URL(response.url()).pathname==='/api/state');await dialog.locator('[data-calendar-save]').click();const response=await responsePromise;expect(response.ok(),response.ok()?'':await response.text()).toBe(true);await expect(dialog).toHaveCount(0);}
async function propertyCalendar(page,frame,id,lens){await selectPlanningLens(frame,lens);await frame.locator('.dp-resource-row[data-resource-id="'+id+'"] .dp-row-label strong').dblclick();const properties=frame.getByTestId(id==='JAN'?'dp-employee-dialog':'dp-resource-dialog');await expect(properties).toBeVisible();await properties.getByRole('button',{name:'Kalender',exact:true}).click();await expect(page.getByTestId('planning-calendar-dialog')).toBeVisible();return properties;}
async function exception(page,{start=CALENDAR_DATE,end=CALENDAR_DATE,mode='closed',hours='',from='',to='',label=''}){const dialog=page.getByTestId('planning-calendar-dialog');await dialog.locator('[data-calendar-add]').click();const rule=dialog.locator('[data-calendar-rule]').last();for(const [field,value]of Object.entries({start,end,mode,hours,from,to,label})){const input=rule.locator('[data-rule-field="'+field+'"]');if(field==='mode')await input.selectOption(value);else await input.fill(String(value));}return rule;}

test('department, employee, machine and equipment properties expose real calendars with combined day/period exceptions and source preservation',async({page,context,request,baseURL})=>{
 const frame=await setup({page,context,request,baseURL});await frame.locator('[data-settings-view=tables]').click();await frame.locator('[data-setting-id=afdelingen]').click();await frame.locator('.cws-modal tbody tr').filter({hasText:'Productie'}).dblclick();const properties=page.getByTestId('planning-calendar-properties');await expect(properties).toContainText('Productie');await properties.getByRole('button',{name:'Kalender',exact:true}).click();const department=page.getByTestId('planning-calendar-dialog');await department.locator('[data-calendar-interval-add]').click();await department.locator('[data-calendar-start]').fill('07:00');await department.locator('[data-calendar-end]').fill('12:00');const beforeBlocked=await protectedState(page);await department.locator('[data-calendar-save]').click();await expect(department.locator('[data-calendar-error]')).toContainText(/dagrooster|vastgelegde rooster/);expect(await protectedState(page)).toBe(beforeBlocked);expect(await page.evaluate(()=>CWS.getState().settings.planningCalendars?.departments?.PR)).toBeUndefined();await department.locator('[data-calendar-interval-remove]').click();await exception(page,{end:'2026-12-10',mode:'interval',from:'07:00',to:'12:00',label:'Aangepast afdelingsrooster'});await save(page);await properties.locator('[data-calendar-close]').click();
 await frame.locator('.cws-modal-ftr').getByRole('button',{name:'Sluiten',exact:true}).click();await page.goto('/index.html?app=capaciteit-dagplanning');await expect(frame.getByTestId('dayplanning-board')).toHaveAttribute('data-ready','true');await frame.locator('[data-dp=date]').fill(CALENDAR_DATE);await frame.locator('[data-dp=date]').press('Tab');const before=await protectedState(page);expect((await available(page,'JAN')).hours).toBe(5);
 const employee=await propertyCalendar(page,frame,'JAN','people');await exception(page,{mode:'interval',from:'10:00',to:'11:00',label:'Afwijkende werkdag'});await save(page);await employee.getByRole('button',{name:'Sluiten',exact:true}).click();expect((await available(page,'JAN')).hours).toBe(1);expect((await available(page,'JAN')).intervals).toEqual([{start:'10:00',end:'11:00'}]);
 const machine=await propertyCalendar(page,frame,'LB1','resources');await exception(page,{end:'2026-12-10',mode:'hours',hours:2,label:'Onderhoudsweek'});await save(page);await machine.getByRole('button',{name:'Sluiten',exact:true}).click();expect((await available(page,'LB1')).hours).toBe(2);
 const equipment=await propertyCalendar(page,frame,'KLEMMEN','resources');await exception(page,{mode:'closed',label:'Keuring hijsmiddelen'});await save(page);await equipment.getByRole('button',{name:'Sluiten',exact:true}).click();expect((await available(page,'KLEMMEN')).hours).toBe(0);
 expect(await protectedState(page)).toBe(before);await page.reload();await expect(frame.getByTestId('dayplanning-board')).toHaveAttribute('data-ready','true');expect((await available(page,'JAN')).hours).toBe(1);expect((await available(page,'LB1')).hours).toBe(2);expect((await available(page,'KLEMMEN')).hours).toBe(0);expect(await protectedState(page)).toBe(before);
 const calendarsBefore=await page.evaluate(()=>structuredClone(CWS.getState().settings.planningCalendars));await openPlanboardMore(frame);
 await frame.locator('[data-action=smart-import]').click();const importer=page.locator('.cws-smart-import:not(.si-image-dialog)');await importer.locator('[data-si-paste]').fill('Datum\tNiet werkbaar\n2026-12-24\tja');await importer.locator('[data-si-use-paste]').click();await importer.locator('[data-si-next]').click();await importer.locator('[data-si-option=target]').selectOption('calendar');await importer.locator('[data-si-option=calendarConfirmed]').check();await importer.locator('[data-si-next]').click();await importer.locator('[data-si-next]').click();await expect(importer).toContainText('1 toevoegen');await importer.locator('[data-si-next]').click();await importer.locator('[data-si-next]').click();await expect(importer).toContainText('Import centraal opgeslagen.');await importer.locator('[data-si-undo]').click();await expect(importer.locator('[data-si-error]')).toHaveText('Import teruggedraaid en centraal opgeslagen.');await importer.locator('[data-si-close]').first().click();expect(await page.evaluate(()=>CWS.getState().settings.planningCalendars)).toEqual(calendarsBefore);expect(await protectedState(page)).toBe(before);
 const stored=await request.get('/api/state?payload=raw-state',{headers:headers(baseURL,(await page.evaluate(()=>CWSCompany.get())).company.id)});expect(stored.ok()).toBe(true);const state=await stored.json();expect(state.settings.planningCalendars.departments.PR.rules[0].intervals).toEqual([{start:'07:00',end:'12:00'}]);expect(state.settings.planningCalendars.resources.JAN.rules[0]).toMatchObject({start:CALENDAR_DATE,end:CALENDAR_DATE,mode:'interval'});
});

for(const language of ['en','de'])test('calendar controls remain readable and usable on a phone in '+language,async({page,context,request,baseURL})=>{
 const frame=await setup({page,context,request,baseURL});await page.locator('#appLanguage select').selectOption(language);
 await expect(frame.locator('html')).toHaveAttribute('lang',language);
 await page.setViewportSize({width:390,height:844});
 await expect(frame.locator('#mobileSettingsOverview')).toBeVisible();
 await enableMobileEditing(page);
 await frame.locator('[data-settings-view=tables]').click();
 const departments=frame.locator('#settingsCatalog [data-setting-id=afdelingen]');
 await expect(departments).toBeHidden();
 await frame.locator('#settingsCatalog details').filter({has:frame.locator('[data-setting-id=afdelingen]')}).locator('summary').click();
 await departments.click();
 await frame.locator('.cws-modal tbody tr').filter({hasText:'Productie'}).dblclick();const properties=page.getByTestId('planning-calendar-properties');await expect(properties).toContainText('Productie');await properties.locator('[data-calendar-open]').click();const calendar=page.getByTestId('planning-calendar-dialog');await expect(calendar.locator('h2')).toContainText(language==='en'?'Own calendar':'Eigener Kalender');await exception(page,{mode:'closed',label:'Ongewijzigde bronnaam'});const rect=await calendar.boundingBox();expect(rect.x).toBeGreaterThanOrEqual(0);expect(rect.y).toBeGreaterThanOrEqual(0);expect(rect.x+rect.width).toBeLessThanOrEqual(391);expect(rect.y+rect.height).toBeLessThanOrEqual(845);expect((await calendar.locator('[data-calendar-save]').boundingBox()).height).toBeGreaterThanOrEqual(44);await save(page);await properties.locator('[data-calendar-close]').click();
});

for(const shape of [{width:844,height:390,visible:195},{width:820,height:1180,visible:480},{width:1180,height:820,visible:346}]){
  test('shifted and partially obscured calendar '+shape.width+'x'+shape.height,async({page,context,request,baseURL})=>{
    const f=await setup({page,context,request,baseURL});
    const {width,height,visible}=shape;
    await page.setViewportSize({width,height});
    await f.locator('[data-settings-view=tables]').click();
    await f.locator('[data-setting-id=afdelingen]').click();
    await f.getByRole('cell',{name:'Productie',exact:true}).dblclick();
    const props=page.getByTestId('planning-calendar-properties');await props.locator('[data-calendar-open]').click({timeout:4000});
    const d=page.getByTestId('planning-calendar-dialog');
    const before=await protectedState(page);
    const rule=await exception(page,{mode:'closed',label:'Fictieve roosterdag'});
    const label=rule.locator('[data-rule-field=label]');await label.focus();
    await visualArea(page,visible,17);
    await hitVisible(label,17,visible);
    await hitVisible(d.locator('[data-calendar-close]'),17,visible,44);
    await hitVisible(d.locator('[data-calendar-save]'),17,visible,44);
    await save(page);await visualArea(page,null);
    await props.locator('[data-calendar-open]').click({timeout:4000});
    await expect(d.locator('[data-rule-field=label]').last()).toHaveValue('Fictieve roosterdag');
    await d.locator('[data-calendar-close]').click();
    expect(await protectedState(page)).toBe(before);
  });
}
