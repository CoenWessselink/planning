import {test,expect} from '@playwright/test';
import {readFile} from 'node:fs/promises';
import {dayPlanningB0} from '../helpers/dayplanning-fixture.mjs';
import {openPlanboardMore} from '../helpers/planboard-more.mjs';

async function open({page,context,request,baseURL},seed=dayPlanningB0()){
  await page.setViewportSize({width:1680,height:1100});
  const email='shift-'+crypto.randomUUID()+'@cws.test';
  const headers={Origin:new URL(baseURL).origin,'X-CWS-Local-User-Email':email};
  const created=await request.post('/api/platform',{headers:{...headers,'X-CWS-Local-User-Email':'local-admin@cws.test'},data:{name:'R08 '+crypto.randomUUID(),ownerEmail:email,status:'active'}});
  expect(created.status(),await created.text()).toBe(201);
  const {id}=(await created.json()).company;
  const scoped={...headers,'X-CWS-Company':id,Cookie:'cws_company='+id};
  const read=()=>request.get('/api/state?payload=raw-state',{headers:scoped});
  const stored=async()=> (await (await read()).json()).planningAssignments;
  const seeded=await request.put('/api/state',{headers:scoped,data:{state:seed,baseVersion:Number((await read()).headers()['x-cws-version'])}});
  expect(seeded.ok(),await seeded.text()).toBe(true);
  await context.setExtraHTTPHeaders({'X-CWS-Local-User-Email':email});
  expect((await context.request.post('/api/companies',{headers,data:{action:'select',companyId:id}})).ok()).toBe(true);
  await page.goto('/index.html?app=capaciteit-dagplanning&lang=nl');
  const frame=page.frameLocator('#appFrame'),drawer=frame.getByTestId('dp-assignment-dialog');
  await expect(frame.getByTestId('dayplanning-board')).toHaveAttribute('data-ready','true');
  const edit=async id=>{
    await frame.locator('.dp-block[data-assignment-id="'+id+'"]').last().dblclick();
    await expect(drawer).toBeVisible();
  };
  return {frame,drawer,edit,stored};
}

test('A20 explicit overnight interval can be edited from day two, with one combined demand and no silently shifted dates',async({page,context,request,baseURL})=>{
  const {frame:f,drawer:d,edit,stored}=await open({page,context,request,baseURL});
  await f.locator('.dp-toolbar [data-action=add-assignment]').click();
  await d.locator('[name=projectId]').selectOption('P-26041');
  await d.locator('[name=title]').fill('Nachtwerk');
  await d.locator('[name=startTime]').fill('22:00');
  await d.locator('[name=endTime]').fill('04:00');
  await d.locator('[name=overnight]').check();
  await expect(d.locator('[name=endDate]')).toHaveValue('2026-12-08');
  await d.locator('[name=hours]').fill('6');
  await d.locator('[name=endDate]').fill('2026-12-09');
  await d.getByTestId('dp-save').click();
  await expect(d.getByTestId('dp-dialog-errors')).toContainText('nachtdienst');
  expect(await stored()).toHaveLength(5);
  await d.locator('[name=endDate]').fill('2026-12-08');
  await d.getByTestId('dp-save').click();
  await expect(d).toHaveCount(0);
  const rows=async()=> (await stored()).filter(r=>r.title==='Nachtwerk').sort((a,b)=>a.date.localeCompare(b.date));
  const [first,second]=await rows();
  expect(first.nightShift).toEqual({id:first.id,startDate:'2026-12-07',endDate:'2026-12-08',startTime:'22:00',endTime:'04:00'});
  expect(second.nightShift).toEqual(first.nightShift);expect([first.hours,second.hours]).toEqual([2,4]);
  const date=f.locator('[data-dp=date]');
  await date.fill(second.date);await date.press('Enter');
  await edit(second.id);
  await expect(d.locator('[data-night-shift]')).toContainText('22:00');
  await d.locator('[name=hours]').fill('3');
  await d.getByTestId('dp-edit-night').click();
  await expect(d.getByTestId('dp-dialog-errors')).toContainText('eerst op');
  await expect(d.locator('[name=hours]')).toHaveValue('3');
  await d.locator('[name=hours]').fill('4');
  await d.getByTestId('dp-edit-night').click();
  const whole=f.getByTestId('dp-night-shift');
  await whole.locator('[name=startDate]').fill('2026-12-09');
  await expect(whole.locator('[name=endDate]')).toHaveValue('2026-12-10');
  await whole.locator('[name=startTime]').fill('21:00');
  await whole.locator('[name=endTime]').fill('03:00');
  await expect(whole.locator('[data-night-preview]')).toContainText('Totaal · 6');
  await whole.getByTestId('dp-save').click();await expect(whole).toHaveCount(0);
  await page.reload();await expect(f.getByTestId('dayplanning-board')).toHaveAttribute('data-ready','true');
  const changed=await rows();
  expect(changed.map(r=>[r.id,r.date,r.hours])).toEqual([[first.id,'2026-12-09',3],[second.id,'2026-12-10',3]]);
  expect(changed[0].nightShift).toEqual(changed[1].nightShift);
});

test('P28 overrun warning and rescheduling keep actuals on the original and make only the remainder future work',async({page,context,request,baseURL})=>{
  const seed=dayPlanningB0();
  Object.assign(seed.planningAssignments[2],{actualHours:0.5,remainingHours:2.5});
  const {frame:f,drawer:d,edit,stored}=await open({page,context,request,baseURL},seed);
  await edit('N03');
  const title=d.locator('[name=title]'),initialTitle=await title.inputValue();
  await title.fill('Nog niet opgeslagen');
  await d.getByRole('button',{name:'Restwerk opnieuw plannen'}).click();
  await expect(d.getByTestId('dp-dialog-errors')).toContainText('eerst op');
  await expect(title).toHaveValue('Nog niet opgeslagen');
  await title.fill(initialTitle);
  await d.getByRole('button',{name:'Restwerk opnieuw plannen'}).click();
  const remaining=f.getByTestId('dp-remaining-dialog');
  await expect(remaining.locator('[data-remaining-original]')).toContainText('0,5');
  await expect(remaining.locator('[data-remaining-overrun]')).toContainText('+2');
  await remaining.locator('[name=endTime]').fill('15:30');
  await remaining.getByTestId('dp-save').click();await expect(remaining).toHaveCount(0);
  await expect(d.locator('[name=hours]')).toHaveValue('2,5');
  const rows=await stored();
  expect(rows.find(r=>r.id==='N03')).toMatchObject({actualHours:0.5,remainingHours:0,hours:0.5,sourceHours:1});
  expect(rows.filter(r=>r.carriedFromId==='N03')).toHaveLength(1);
  expect(rows.find(r=>r.carriedFromId==='N03')).toMatchObject({date:'2026-12-08',hours:2.5,remainingHours:2.5,actualHours:null,releaseStatus:'concept'});
});

test('H03 personal day range survives a reload, expands for existing work and applies the chosen keyboard step',async({page,context,request,baseURL})=>{
  const {frame:f,stored}=await open({page,context,request,baseURL});
  const before=await stored();
  await openPlanboardMore(f);
  await f.locator('[data-action=day-window]').click();
  const window=f.getByTestId('dp-day-window');
  await expect(window.locator('[name=timeStep]')).toHaveValue('15');
  await window.locator('[name=dayStart]').selectOption('8');
  await window.locator('[name=dayEnd]').selectOption('7');
  await window.getByTestId('dp-save').click();
  await expect(window.getByTestId('dp-dialog-errors')).toContainText('einde');
  await window.locator('[name=dayEnd]').selectOption('20');
  await window.locator('[name=timeStep]').selectOption('30');
  const saved=page.waitForResponse(r=>r.url().includes('/api/preferences?screen=dayplanning')&&r.request().method()==='PUT'&&r.ok());
  await window.getByTestId('dp-save').click();await saved;
  await page.reload();await expect(f.getByTestId('dayplanning-board')).toHaveAttribute('data-ready','true');
  await expect.poll(()=>f.locator('#cpRoot').evaluate(()=>CWS_DayPlanningBoard.getState().timeStep)).toBe(30);
  const range=await f.locator('#cpRoot').evaluate(()=>CWS_DayPlanningBoard.getRange());
  expect([range.startMinute,range.endMinute]).toEqual([420,1200]);
  expect(await stored()).toEqual(before);
  const card=f.locator('.dp-block[data-assignment-id=N03]').last();
  await card.focus();await card.press('Alt+ArrowRight');
  await expect.poll(async()=> (await stored()).find(r=>r.id==='N03').startTime).toBe('13:30');
});

test('P28 labels staffing warnings separately for the original booking and the rescheduled work',async({page,context,request,baseURL})=>{
  const seed=dayPlanningB0();
  const task=seed.planningAssignments.find(a=>a.id==='N02');
  Object.assign(task,{actualHours:2,remainingHours:8});
  const {frame:f,drawer:d,edit,stored}=await open({page,context,request,baseURL},seed);
  const before=await stored();
  await edit('N02');
  await d.getByRole('button',{name:'Restwerk opnieuw plannen'}).click();
  const preview=f.getByTestId('dp-remaining-dialog');
  await expect(preview.locator('[data-remaining-overrun]')).toContainText('+4');
  const source=preview.locator('[data-remaining-package=original]').filter({hasText:'medewerker'});
  const next=preview.locator('[data-remaining-package=new]').filter({hasText:'medewerker'});
  await expect(source).toContainText(/Oorspronkelijk werkpakket · 7 dec/);
  await expect(next).toContainText(/Nieuw werkpakket · 8 dec/);
  await preview.locator('[name=date]').fill('2026-12-09');
  await expect(next).toContainText(/Nieuw werkpakket · 9 dec/);
  await expect(source).toContainText(/Oorspronkelijk werkpakket · 7 dec/);
  await preview.getByRole('button',{name:'Annuleren'}).click();
  expect(await stored()).toEqual(before);
});

test('A20 whole shift preview and save from the second day support midnight in both directions across a year boundary',async({page,context,request,baseURL})=>{
  const seed=dayPlanningB0(),model=globalThis.CWS_DayPlanningModel;
  seed.planningAssignments.push(...model.splitNightShift(seed,model.normalize({id:'MID',dayPlanningVersion:1,
    projectId:'P-26041',departmentId:'PR',title:'Nachtwerk',date:'2026-12-07',startTime:'22:00',endTime:'04:00',
    hours:6,remainingHours:7.5,source:'manual',hoursSource:'manual-assignment'})));
  const {frame:f,drawer:d,edit,stored}=await open({page,context,request,baseURL},seed);
  const rows=async()=> (await stored()).filter(r=>r.nightShift?.id==='MID').sort((a,b)=>a.date.localeCompare(b.date))
    .map(r=>[r.id,r.date,r.startTime,r.endTime,r.hours,r.remainingHours]);
  const date=f.locator('[data-dp=date]'),whole=f.getByTestId('dp-night-shift');
  await date.fill('2026-12-08');await date.press('Enter');
  await edit('MID_nacht');
  await d.getByTestId('dp-edit-night').click();
  await whole.locator('[name=startDate]').fill('2026-12-31');
  await whole.locator('[name=endTime]').fill('00:00');
  await expect(whole.locator('[name=endDate]')).toHaveValue('2027-01-01');
  await expect(whole.locator('[data-night-removed]')).toContainText('2026-12-08');
  await expect(whole.locator('[data-night-preview]')).toContainText('Totaal · 6');
  expect(await rows()).toHaveLength(2);
  await whole.getByTestId('dp-save').click();
  await expect(whole).toHaveCount(0);
  await expect(date).toHaveValue('2026-12-31');
  await page.reload();await expect(f.getByTestId('dayplanning-board')).toHaveAttribute('data-ready','true');
  expect(await rows()).toEqual([['MID','2026-12-31','22:00','24:00',6,7.5]]);
  await date.fill('2026-12-31');await date.press('Enter');
  await edit('MID');
  await d.getByTestId('dp-edit-night').click();
  await whole.locator('[name=endTime]').fill('04:00');
  await expect(whole.locator('[data-night-removed]')).toHaveCount(0);
  await expect(whole.locator('[data-night-preview]')).toContainText('2027-01-01');
  await whole.getByTestId('dp-save').click();
  await expect(whole).toHaveCount(0);
  await page.reload();await expect(f.getByTestId('dayplanning-board')).toHaveAttribute('data-ready','true');
  expect(await rows()).toEqual([['MID','2026-12-31','22:00','24:00',2,2.5],['MID_nacht','2027-01-01','00:00','04:00',4,5]]);
});

test('H08 a booking break overlaps lunch once, preserves Gantt demand and survives save and reload',async({page,context,request,baseURL})=>{
  const {frame:f,drawer:d,edit,stored}=await open({page,context,request,baseURL});
  const field=name=>d.locator('[name='+name+']');
  const original=await stored();
  await edit('N02');
  await d.locator('[data-activity-tab=general]').click();
  await expect(field('bookingMode')).toHaveValue('fixed-times');
  await field('endTime').fill('13:00');
  await field('breakStart').fill('11:45');
  await field('breakEnd').fill('13:01');
  await d.getByTestId('dp-save').click();
  await expect(d.getByTestId('dp-dialog-errors')).toContainText('pauze binnen de boeking');
  expect(await stored()).toEqual(original);
  await field('breakEnd').fill('12:15');
  await expect(d.getByTestId('dp-assignment-preview')).toContainText('3,25 ingeplande mensuren');
  await expect(field('hours')).toHaveValue('6');
  await d.locator('[data-action=calculate-hours]').click();
  await expect(field('hours')).toHaveValue('6.5');
  await d.getByTestId('dp-save').click();
  await expect(d).toHaveCount(0);
  await page.reload();await expect(f.getByTestId('dayplanning-board')).toHaveAttribute('data-ready','true');
  expect((await stored()).find(r=>r.id==='N02')).toMatchObject({bookingMode:'fixed-times',hours:6.5,sourceHours:6,
    startTime:'09:00',endTime:'13:00',breakOffsetMinutes:165,breakDurationMinutes:30,actualHours:null});
  await f.locator('.dp-block[data-assignment-id="N02"]').last().click();
  await f.locator('[data-action="print-selection"]').click();
  await expect(f.locator('#cwsPrintConfirm')).toBeEnabled();
  await expect(f.frameLocator('#cwsPrintPreview').locator('body')).toContainText('Pauze 11:45–12:15');
  await f.getByRole('button',{name:'Annuleren',exact:true}).click();
  await openPlanboardMore(f);
  const download=page.waitForEvent('download');
  await f.locator('[data-action=export-csv]').click();
  const csv=await readFile(await (await download).path(),'utf8');
  expect(csv).toContain('Pauze 11:45–12:15');
  expect(csv).not.toContain('Maatcontrole');
  await edit('N02');
  await expect(field('breakStart')).toHaveValue('11:45');
  await expect(field('breakEnd')).toHaveValue('12:15');
  await field('breakStart').fill('');await field('breakEnd').fill('');
  await expect(d.getByTestId('dp-assignment-preview')).toContainText('3,5 ingeplande mensuren');
  await d.getByTestId('dp-save').click();await expect(d).toHaveCount(0);
  expect((await stored()).find(r=>r.id==='N02')).toMatchObject({breakOffsetMinutes:0,breakDurationMinutes:0,sourceHours:6});
});

test('H08 daily and total hour modes keep explicit effort without fictitious times',async({page,context,request,baseURL})=>{
  const {frame:f,drawer:d,edit,stored}=await open({page,context,request,baseURL});
  for(const mode of ['daily-hours','total-hours']){
    await edit('N03');
    const select=d.locator('[name=bookingMode]');
    if(mode==='total-hours')await expect(select).toHaveValue('daily-hours');
    await select.selectOption(mode);
    await expect(d.locator('[name=startTime]')).toBeHidden();
    await expect(d.locator('[name=breakStart]')).toBeHidden();
    await d.locator('[name=hours]').fill('2');
    await expect(d.getByTestId('dp-assignment-preview')).toContainText('2 ingeplande mensuren');
    await d.getByTestId('dp-save').click();await expect(d).toHaveCount(0);
    await page.reload();await expect(f.getByTestId('dayplanning-board')).toHaveAttribute('data-ready','true');
    expect((await stored()).find(r=>r.id==='N03')).toMatchObject({bookingMode:mode,startTime:'',endTime:'',hours:2,sourceHours:1});
  }
});
