import {enableMobileEditing} from '../helpers/mobile-view.mjs';
import {openPlanboardMore} from '../helpers/planboard-more.mjs';
import {test,expect} from '@playwright/test';
import {dayPlanningB0,DAYPLANNING_DATE} from '../helpers/dayplanning-fixture.mjs';

const ADMIN='local-admin@cws.test';
const headers=(baseURL,companyId='')=>({Origin:new URL(baseURL).origin,'X-CWS-Local-User-Email':ADMIN,...(companyId?{'X-CWS-Company':companyId,Cookie:'cws_company='+companyId}:{})});
test('four board layouts retain searchable source lists and keyboard, pointer and touch actions',async({page,context,request,baseURL},testInfo)=>{
  await page.setViewportSize({width:1600,height:1000});
  const created=await request.post('/api/platform',{headers:headers(baseURL),data:{name:'CWS Werkplaats '+crypto.randomUUID().slice(0,4),ownerEmail:ADMIN,status:'active'}});expect(created.ok(),await created.text()).toBe(true);
  const company=(await created.json()).company,previous=await request.get('/api/state?payload=raw-state',{headers:headers(baseURL,company.id)}),state=dayPlanningB0();
  for(const [day,title] of [['08','Profielen controleren'],['09','Ankerplaten aftekenen'],['10','Verbindingen controleren'],['11','Vrijgave voor transport']]){
    state.planningAssignments.push({
      id:'T-'+day,title,departmentId:'PR',projectId:day==='09'?'P-26042':'P-26041',dayPlanningVersion:1,
      date:'2026-12-'+day,employeeIds:['JAN'],requiredPeople:1,hours:2,startTime:'10:00',endTime:'12:00',
      resourceBookings:[],requirements:[],releaseStatus:'concept',hoursSource:'manual-assignment'
    });
  }
  const saved=await request.put('/api/state',{headers:headers(baseURL,company.id),data:{state,baseVersion:Number(previous.headers()['x-cws-version'])}});expect(saved.ok(),await saved.text()).toBe(true);
  const selected=await context.request.post('/api/companies',{headers:headers(baseURL),data:{action:'select',companyId:company.id}});expect(selected.ok(),await selected.text()).toBe(true);
  await page.goto('/index.html?app=capaciteit-dagplanning',{waitUntil:'domcontentloaded'});await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');
  const f=page.frameLocator('#appFrame');await expect(f.getByTestId('dayplanning-board')).toHaveAttribute('data-ready','true');await expect(f.locator('[data-dp="date"]')).toHaveValue(DAYPLANNING_DATE);
  const lists=f.locator('cws-resource-lists'),jan=lists.locator('[data-id="JAN"]');
  const snapshot=async name=>page.screenshot({path:testInfo.outputPath(name+'.png')});
  await snapshot('day');
  const dayMenu=await openPlanboardMore(f);
  await f.locator('[data-scale="day"]').click();
  await dayMenu.click();
  await expect(dayMenu).toHaveAttribute('aria-expanded','false');
  for(const name of ['board','classic','table','calendar']){
    await f.locator('[data-dp="layout"]').selectOption(name);
    await expect(lists.locator('[role="listbox"]')).toHaveCount(4);
    expect(await lists.locator('[role=listbox]').evaluateAll(nodes=>nodes.map(n=>n.getAttribute('aria-label')))).toEqual(['Mensen','Middelen','Machines','Projecten']);
    await expect(jan).toBeVisible();
    await snapshot(name);
  }
  await f.locator('[data-dp="layout"]').selectOption('board');
  await f.locator('[data-print-current]').click();
  const preview=f.frameLocator('#cwsPrintPreview');
  await expect(preview.locator('[data-print-row]')).toHaveCount(9);
  await f.locator('#cwsPrint-reportScale').selectOption('120');
  await expect(preview.locator('table').first()).toHaveCSS('font-size','12.6px');
  await f.locator('#cwsPrint-projectGroup').selectOption({index:1});
  await expect.poll(()=>preview.locator('[data-print-row]').count()).toBeLessThan(9);
  await f.locator('#cwsPrint-projectGroup').selectOption({index:0});
  await f.locator('#cwsPrint-reportScale').selectOption('100');
  await f.locator('#cwsPrint-period').selectOption('week');
  await f.locator('#cwsPrint-layout').selectOption('week');
  await expect(preview.locator('.cp-week-print [data-print-row]')).toHaveCount(9);
  await snapshot('print');
  if(page.context().browser()?.browserType().name()==='chromium'){
    const copy=await page.context().newPage();
    await copy.goto('/api/health');
    for(const layout of ['week','list','timeline','calendar']){
      await f.locator('#cwsPrint-layout').selectOption(layout);
      const selector={week:'.cp-week-print',list:'tbody tr[data-print-row]',timeline:'.cp-calendar-print .cp-calendar-task',calendar:'.cp-calendar-print .cp-day'}[layout];
      await expect(preview.locator(selector).first()).toBeVisible();
      const html=await preview.locator('html').evaluate(el=>el.outerHTML);
      await copy.setContent('<!doctype html>'+html);
      await copy.evaluate(()=>document.fonts.ready);
      await copy.pdf({path:testInfo.outputPath(layout+'.pdf'),printBackground:true,preferCSSPageSize:true});
    }
    await copy.close();
  }
  await f.getByRole('button',{name:'Annuleren',exact:true}).click();
  const detailMenu=await openPlanboardMore(f);
  await f.locator('[data-scale="detail"]').click();
  await detailMenu.click();
  await expect(detailMenu).toHaveAttribute('aria-expanded','false');
  await lists.getByRole('searchbox').first().fill('Jan');
  await expect(lists.locator('[role=listbox]').first().getByRole('option')).toHaveCount(1);
  await jan.press('Shift+F10');await expect(lists.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('End');
  await expect(lists.getByRole('button',{name:'Inplannen'})).toBeFocused();
  await snapshot('actions');
  await page.keyboard.press('Escape');
  await expect(jan).toBeFocused();
  await jan.click({button:'right'});
  await lists.getByRole('button',{name:'Beschikbaarheid / onderhoud'}).click();
  await expect(f.locator('.dp-availability-form')).toContainText('Jan');
  await snapshot('availability');
  await f.getByRole('button',{name:'Sluiten',exact:true}).last().click();
  await jan.locator('[data-actions]').click();
  await lists.getByRole('button',{name:'Inplannen'}).click();
  await expect(f.locator('[data-employee-id=JAN]')).toBeChecked();
  await snapshot('assign');
  await f.getByRole('button',{name:'Sluiten',exact:true}).last().click();
  await jan.click({button:'right'});await lists.getByRole('button',{name:'Toewijzingen tonen'}).click();
  await expect(f.locator('[data-dp=resourceId]')).toHaveValue('JAN');
  await expect(f.getByTestId('dayplanning-board')).toHaveAttribute('data-view','people');
  for(const width of [1366,1024,390]){
    await page.setViewportSize({width,height:width===1366?768:900});
    if(width===390)await enableMobileEditing(page);
    await expect(lists.locator('section').first()).toBeVisible();
    if(width>=1024)await expect(page.locator('.r02-topnav [data-top-app=capaciteit]')).toBeInViewport();
    if(width===1366)await expect(lists.locator('section').last()).toBeInViewport({ratio:.99});
    await snapshot('width-'+width);
  }
});

test('free board print respects group filters, styles and hidden merge anchors',async({page})=>{
  await page.goto('/api/health');
  await page.setContent('<html lang="nl"><body></body></html>');
  await page.addScriptTag({url:'/js/core/planboard-fields.js'});
  await page.addScriptTag({url:'/js/core/free-board-print.js'});
  await page.evaluate(()=>{
    const cell=(value,comment)=>({value,comment,style:{align:'right',font:'Georgia',color:'#aabbcc'}});
    const rows=[['a','Verborgen','Interne notitie'],['b','Montage','Sleutel'],['c','Productie','Controle']];
    window.CWSFreeBoardPrint({
      board:{name:'A4 test',document:{
        groupColumns:['groep'],merges:[{rows:['a','b'],columns:['werk']}],
        rows:rows.map(([id,g,v])=>({id,cells:{groep:cell(g),werk:cell(v,id==='a'?'Privé':'Afspraak')}})),
        columns:[{id:'groep',name:'Groep'},{id:'werk',name:'Werk'}]}},
      filtered:new Set(['b','c']),selection:[1,1,1,1],company:'Demo',display:(r,c)=>r.cells[c].value
    });
  });
  const doc=page.frameLocator('dialog iframe'),body=doc.locator('body');
  await expect(body).toContainText('Sleutel');
  await expect(body).not.toContainText('Interne notitie');await expect(body).not.toContainText('Privé');
  await expect(page.locator('[name=group] option')).toHaveCount(3);
  await page.locator('[name=group]').selectOption('Productie');
  await expect(doc.locator('tbody tr')).toHaveCount(1);await expect(body).toContainText('Controle');
  await expect(doc.locator('tbody td').last()).toHaveCSS('text-align','right');
  await expect(doc.locator('tbody td').last()).toHaveCSS('background-color','rgb(170, 187, 204)');
  await page.locator('[name=colours]').uncheck();await page.locator('[name=notes]').uncheck();
  await expect(body).not.toContainText('Afspraak');
  await expect(doc.locator('tbody td').last()).toHaveCSS('background-color','rgba(0, 0, 0, 0)');
  await page.locator('[name=scope]').selectOption('selection');
  await expect(doc.locator('tbody td')).toHaveText('Sleutel');await expect(page.locator('[name=group]')).toBeHidden();
});
