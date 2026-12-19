import {openPlanboardMore} from '../helpers/planboard-more.mjs';
import {test,expect} from '@playwright/test';
import {dayPlanningB0,DAYPLANNING_DATE} from '../helpers/dayplanning-fixture.mjs';

const ADMIN='local-admin@cws.test';
const headers=(baseURL,companyId='')=>({Origin:new URL(baseURL).origin,'X-CWS-Local-User-Email':ADMIN,...(companyId?{'X-CWS-Company':companyId,Cookie:'cws_company='+companyId}:{})});
async function openReportBoard({page,context,request,baseURL},state){
  await page.setViewportSize({width:1600,height:1000});
  const created=await request.post('/api/platform',{headers:headers(baseURL),data:{name:'Print snapshot '+crypto.randomUUID(),ownerEmail:ADMIN,status:'active'}});expect(created.ok(),await created.text()).toBe(true);
  const company=(await created.json()).company,previous=await request.get('/api/state?payload=raw-state',{headers:headers(baseURL,company.id)});
  const saved=await request.put('/api/state',{headers:headers(baseURL,company.id),data:{state,baseVersion:Number(previous.headers()['x-cws-version'])}});expect(saved.ok(),await saved.text()).toBe(true);
  const selected=await context.request.post('/api/companies',{headers:headers(baseURL),data:{action:'select',companyId:company.id}});expect(selected.ok(),await selected.text()).toBe(true);
  await page.goto('/index.html?app=capaciteit-dagplanning',{waitUntil:'domcontentloaded'});await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');
  const f=page.frameLocator('#appFrame');await expect(f.getByTestId('dayplanning-board')).toHaveAttribute('data-ready','true');await expect(f.locator('[data-dp="date"]')).toHaveValue(state.ui.departmentPlanningDate);
  return f;
}

test('day print retains every booking detail and warnings, only an explicitly extended period introduces work outside the board, and month scale defaults to its full board year',async({page,context,request,baseURL})=>{
  const state=dayPlanningB0();
  state.planningAssignments.push({...structuredClone(state.planningAssignments.find(row=>row.id==='N03')),id:'FUTURE',title:'Niet zichtbaar bij openen',date:'2026-12-08',sourceAssignmentId:undefined,sourceDate:undefined,sourceDepartmentId:undefined,sourceProjectId:undefined,sourceTaskId:undefined,sourceHours:undefined,hoursSource:'manual-assignment',actualHours:null,remainingHours:null});
  const f=await openReportBoard({page,context,request,baseURL},state);
  // Wait for the app's deferred integrity report before comparing the full, unmodified snapshot.
  await page.waitForFunction(()=>window.CWS.getState().meta.v78PostBootIntegrityReason==='after-app-ready');
  const before=await page.evaluate(()=>JSON.stringify(CWS.getState())),writes=[];page.on('request',req=>{if(req.method()==='PUT'&&new URL(req.url()).pathname==='/api/state')writes.push(req.url());});
  await f.locator('[data-print-current]').click();await expect(f.locator('#cwsPrintConfirm')).toBeEnabled();const p=f.frameLocator('#cwsPrintPreview');
  await expect(f.locator('#cwsPrint-period')).toHaveValue('current');await expect(f.locator('#cwsPrint-layout')).toHaveValue('timeline');await expect(p.locator('[data-print-row]')).toHaveCount(5);
  await f.locator('#cwsPrint-layout').selectOption('list');
  for(const text of ['Mensuren','Lasbank 1 × 1','Hijsklemmen × 4','Partij B2','Nog niet bevestigd','Waarschuwingen','7 machineuren','15 uur (benodigde mensuren)','12 ingeplande mensuren','× 20 stuks','Nog 1 medewerker(s) nodig.','Partij B2: nog niet bevestigd.'])await expect(p.locator('body')).toContainText(text);
  await expect(p.locator('body')).not.toContainText('Niet zichtbaar bij openen');
  await f.locator('#cwsPrint-period').selectOption('month');await f.locator('#cwsPrint-layout').selectOption('calendar');await expect(p.locator('.cp-day')).toHaveCount(35);await expect(p.locator('[data-print-row]')).toHaveCount(5);await expect(p.locator('.nonwork')).not.toHaveCount(0);
  await expect(p.locator('body')).toContainText('Hijsklemmen × 4');await expect(p.locator('body')).toContainText('Partij B2');await expect(p.locator('body')).not.toContainText('Niet zichtbaar bij openen');
  for(const layout of ['week','timeline']){
    await f.locator('#cwsPrint-layout').selectOption(layout);
    await expect(p.locator('[data-print-row]')).toHaveCount(5);
    if(layout==='week'){
      await expect(p.locator('.cp-week-print thead th[scope=col]').first()).toHaveText('Project / werk');
      await expect(p.locator('.cp-week-print .cp-week-day').first()).toContainText('W50');
    }
    await expect(p.locator('body')).toContainText('Hijsklemmen × 4');
    await f.locator('#cwsPrint-show_resources').uncheck();
    await expect(p.locator('body')).not.toContainText('Hijsklemmen × 4');
    await f.locator('#cwsPrint-show_resources').check();
    await expect(p.locator('body')).not.toContainText('Niet zichtbaar bij openen');
  }
  await f.locator('#cwsPrint-layout').selectOption('calendar');
  await f.locator('#cwsPrint-period').selectOption('custom');
  await f.locator('#cwsPrint-end').fill(DAYPLANNING_DATE);
  await expect(p.locator('[data-print-row]')).toHaveCount(5);
  await f.locator('#cwsPrint-end').fill('2026-12-08');
  await expect(p.locator('[data-print-row]')).toHaveCount(6);
  await expect(p.locator('body')).toContainText('Niet zichtbaar bij openen');
  await f.locator('#cwsPrint-period').selectOption('day');await f.locator('#cwsPrint-anchor').fill('2026-12-08');await expect(p.locator('[data-print-row]')).toHaveCount(0);await expect(p.locator('body')).not.toContainText('Niet zichtbaar bij openen');
  await f.locator('#cwsPrint-extend').check();
  await expect(p.locator('[data-print-row]')).toHaveCount(1);
  await expect(p.locator('body')).toContainText('Niet zichtbaar bij openen');
  await f.getByRole('button',{name:'Annuleren',exact:true}).click();expect(await page.evaluate(()=>JSON.stringify(CWS.getState()))).toBe(before);
  await openPlanboardMore(f);
  await f.locator('[data-scale="month"]').click();const monthBefore=await page.evaluate(()=>JSON.stringify(CWS.getState()));await f.locator('[data-print-current]').click();await expect(f.locator('#cwsPrintConfirm')).toBeEnabled();
  await expect(f.locator('#cwsPrint-period')).toHaveValue('current');await expect(f.locator('#cwsPrint-layout')).toHaveValue('timeline');await expect(p.locator('body')).toContainText('01-12-2026 t/m 30-11-2027');await expect(p.locator('body')).toContainText('Niet zichtbaar bij openen');
  await f.getByRole('button',{name:'Annuleren',exact:true}).click();expect(await page.evaluate(()=>JSON.stringify(CWS.getState()))).toBe(monthBefore);expect(writes).toEqual([]);
});

test('week print uses every filtered day of the ISO week even from hourly detail or a selected work package',async({page,context,request,baseURL,browserName},info)=>{
  const state=dayPlanningB0();
  state.ui.dayPlanningBoard.date=state.ui.departmentPlanningDate='2027-01-01'; // Friday in ISO week 53 of 2026
  Object.assign(state.settings.calendar.workweek,{6:true,7:true});
  Object.assign(state.resources.byId.JAN,{za:8,zo:8});
  for(const [id,date,title] of [
    ['previous','2026-12-27','Buiten de week'],['mo','2026-12-28','Montage maandag'],
    ['we','2026-12-30','Controle woensdag'],['fr','2027-01-01','Oplevering vrijdag'],
    ['sa','2027-01-02','Onderhoud zaterdag'],['next','2027-01-04','']
  ])state.planningAssignments.push({
    id,date,title,projectId:id==='we'?'P-26042':'P-26041',departmentId:'PR',source:'manual',
    startTime:'08:00',endTime:'09:00',hours:1,requiredPeople:1,employeeIds:['JAN']
  });
  const f=await openReportBoard({page,context,request,baseURL},state);
  const layout=f.locator('[data-dp=layout]'),preview=f.frameLocator('#cwsPrintPreview');
  const current=f.locator('[data-print-current]'),onlySelected=f.locator('[data-action=print-selection]');
  const close=()=>f.locator('#cwsPrintDialog header button').click();
  const expectIds=async(...ids)=>expect.poll(()=>preview.locator('[data-print-row]').evaluateAll(nodes=>nodes.map(n=>n.dataset.printRow).sort())).toEqual(ids.sort());
  await f.locator('.dp-block[data-assignment-id=fr]').last().click({position:{x:30,y:15}});
  await expect(onlySelected).toHaveText('Selectie afdrukken');
  await current.click();
  await expectIds('fr');
  await f.locator('#cwsPrint-layout').selectOption('week');
  await expectIds('mo','we','fr','sa');
  await expect(preview.locator('.cp-week-day')).toHaveCount(7);
  await f.locator('#cwsPrint-period').selectOption('week');
  await expect(f.locator('#cwsPrint-extend')).toBeHidden();
  await expect(preview.locator('.cp-week-day')).toHaveCount(7);
  await expect(preview.locator('.cp-week-day').last()).toContainText('03-01-2027 · W53');
  for(const format of ['calendar','timeline','list','week']){
    await f.locator('#cwsPrint-layout').selectOption(format);
    await expect(f.locator('#cwsPrintConfirm')).toBeEnabled();
    await expectIds('mo','we','fr','sa');
  }
  await f.locator('#cwsPrint-projectGroup').selectOption('P-26042');
  await expectIds('we');
  await f.locator('#cwsPrint-projectGroup').selectOption('');
  await f.locator('#cwsPrint-anchor').fill('2027-01-04');
  await expectIds('next');
  await expect(preview.locator('[data-print-row=next]')).toContainText('Los werkpakket');
  await f.locator('#cwsPrint-anchor').fill('2027-01-11');
  await expect(preview.locator('.cp-week-day').last()).toContainText('17-01-2027 · W2');
  await expect(preview.locator('.cp-week-day')).toHaveCount(7);
  await expectIds();
  await close();

  // An explicit selection remains a strict boundary, even when changing dates.
  await onlySelected.click();
  await f.locator('#cwsPrint-period').selectOption('week');
  await expectIds('fr');
  await expect(f.locator('#cwsPrint-selection')).toHaveCount(0);
  await f.locator('#cwsPrint-anchor').fill('2027-01-04');
  await expectIds();
  await close();

  // The actual vertical board defaults to five visible weekdays. The Friday
  // selection is still active, but the main action prints the entire board.
  await layout.selectOption('classic');
  await expect(onlySelected).toBeVisible();
  await current.click();
  await expectIds('mo','we','fr');
  await expect(preview.locator('.cp-week-day')).toHaveCount(5);
  await expect(preview.locator('h1')).toHaveText('Weekplanning');
  expect(await preview.locator('title').textContent()).toMatch(/^Weekplanning – [0-9]{2}-[0-9]{2}-[0-9]{4}$/);
  await expect(preview.locator('.cp-week-day').last()).toContainText('01-01-2027 · W53');
  if(browserName==='chromium'){
    const copy=await context.newPage();
    await copy.goto('/api/health');
    await copy.setContent(await f.locator('#cwsPrintPreview').getAttribute('srcdoc'));
    await copy.evaluate(()=>document.fonts.ready);
    await copy.pdf({path:info.outputPath('week-53.pdf'),printBackground:true,preferCSSPageSize:true});
    await copy.close();
  }
  await f.locator('#cwsPrint-privateWeek').check();
  await f.locator('#cwsPrint-period').selectOption('week');
  await expect(preview.locator('body')).toContainText('Persoonlijke afdruk');
  await expectIds('mo','we','fr');
  await f.locator('#cwsPrint-anchor').fill('2027-01-04');
  await expect(f.locator('#cwsPrint-privateWeek')).toBeHidden();
  await expect(preview.locator('body')).not.toContainText('Persoonlijke afdruk');
  await expectIds('next');
  await close();
  // The standard report follows the moved columns, without private labels.
  await f.locator('[data-action=columns]').click();
  const columns=f.getByTestId('dp-columns-dialog');
  await columns.locator('[data-heading=people]').fill('Persoonlijk opschrift');
  for(let n=0;n<4;n++)await columns.locator('[data-column-key=people] [data-column-up]').click();
  await columns.getByRole('button',{name:'Toepassen',exact:true}).click();
  await openPlanboardMore(f);
  await f.locator('[data-action=weekend]').click();
  await current.click();
  await expectIds('mo','we','fr','sa');
  await expect(preview.locator('thead th[scope=col]').first()).toHaveText('Mensen');
  await expect(preview.locator('body')).not.toContainText('Persoonlijk opschrift');
  await close();

  // From a calendar month the selected week can start in the previous month.
  await layout.selectOption('calendar');
  await f.locator('[data-weekday="1"]').first().press('Alt+ArrowRight');
  await current.click();
  await f.locator('#cwsPrint-period').selectOption('week');
  await expectIds('mo','we','fr','sa');
  await expect(preview.locator('thead th').nth(1)).toHaveText('Maandag');
  await expect(preview.locator('.cp-day').nth(1)).toContainText('Montage maandag');
  await close();
  await openPlanboardMore(f);
  await f.locator('[data-scale=day]').click();
  await layout.selectOption('kanban');
  await current.click();
  await expect(preview.locator('body')).toContainText('Montage maandag');
  await expect(preview.locator('body')).toContainText('Oplevering vrijdag');
  await close();
  await onlySelected.click();
  await expect(preview.locator('body')).toContainText('Oplevering vrijdag');
  await expect(preview.locator('body')).not.toContainText('Montage maandag');
});
