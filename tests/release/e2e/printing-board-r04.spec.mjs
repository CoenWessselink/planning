import {test, expect} from '@playwright/test';
import {dayPlanningB0} from '../helpers/dayplanning-fixture.mjs';

test('free board prints a real A2 page in either direction and waits for the company logo', async ({page,context,browserName})=>{
  await page.goto('/api/health');
  await page.setContent('<!doctype html><html lang="nl"><body></body></html>');
  await page.addScriptTag({url:'/js/core/planboard-fields.js'});
  await page.addScriptTag({url:'/js/core/free-board-print.js'});
  await page.evaluate(()=>{
    let complete;
    const pending=new Promise(resolve=>{complete=resolve;});
    window.UI={companyPrintInfo:()=>({resolveLogo:()=>pending})};
    window.loadPrintLogo=()=>complete(document.createElement('canvas').toDataURL());
    window.CWSFreeBoardPrint({
      board:{name:'Montage A2',document:{columns:[{id:'date',name:'Datum'}],rows:[{id:'r1',cells:{date:'14-12-2026'}}]}},
      filtered:new Set(['r1']),selection:[0,0,0,0],company:'Demo',display:(r,c)=>r.cells[c]
    });
  });
  const button=page.locator('[data-print]');
  await expect(button).toBeDisabled();
  await page.evaluate(()=>window.loadPrintLogo());
  await expect(button).toBeEnabled();
  await expect(page.frameLocator('dialog iframe').locator('thead img')).toHaveAttribute('src',/^data:image\/png/);
  const copy=await context.newPage();
  await copy.goto('/api/health');
  await page.locator('[name=paper]').selectOption('A2');
  for(const direction of ['landscape','portrait']){
    await page.locator('[name=direction]').selectOption(direction);
    await expect(button).toBeEnabled();
    const html=await page.locator('dialog iframe').getAttribute('srcdoc');
    const [w,h]=direction==='landscape'?[594,420]:[420,594];
    expect(html).toContain('size:'+w+'mm '+h+'mm');
    if(browserName==='chromium'){
      await copy.setContent(html);
      await copy.evaluate(()=>document.fonts.ready);
      const bytes=await copy.pdf({preferCSSPageSize:true,printBackground:true});
      const box=bytes.toString('latin1').match(/\/MediaBox\s*\[\s*0\s+0\s+([\d.]+)\s+([\d.]+)\s*\]/);
      expect(box).toBeTruthy();
      expect(Math.abs(Number(box[1])*25.4/72-w)).toBeLessThan(0.6);
      expect(Math.abs(Number(box[2])*25.4/72-h)).toBeLessThan(0.6);
    }
  }
  await copy.close();
});

test('narrow planning reports keep selected data and localise the department caption',async({page,context,request,baseURL})=>{
  const origin={Origin:new URL(baseURL).origin,'X-CWS-Local-User-Email':'local-admin@cws.test'};
  const created=await request.post('/api/platform',{headers:origin,data:{name:'Print '+crypto.randomUUID(),ownerEmail:origin['X-CWS-Local-User-Email'],status:'active'}});
  expect(created.status(),await created.text()).toBe(201);
  const {company}=await created.json();
  const headers={...origin,'X-CWS-Company':company.id,Cookie:'cws_company='+company.id};
  const previous=await request.get('/api/state?payload=raw-state',{headers});
  const state=dayPlanningB0();
  state.planningAssignments[0].notes='Werkplan 57';
  const saved=await request.put('/api/state',{headers,data:{state,baseVersion:Number(previous.headers()['x-cws-version'])}});
  expect(saved.ok(),await saved.text()).toBeTruthy();
  const chosen=await context.request.post('/api/companies',{headers:origin,data:{action:'select',companyId:company.id}});
  expect(chosen.ok(),await chosen.text()).toBeTruthy();
  await page.goto('/index.html?app=capaciteit-dagplanning&lang=en',{waitUntil:'domcontentloaded'});
  const f=page.frameLocator('#appFrame');
  await expect(f.getByTestId('dayplanning-board')).toHaveAttribute('data-ready','true');
  await f.locator('[data-print-current]').click();
  await expect(f.locator('#cwsPrintConfirm')).toBeEnabled();
  const preview=f.frameLocator('#cwsPrintPreview');
  await f.locator('#cwsPrint-paper').selectOption('A4');
  await f.locator('#cwsPrint-orientation').selectOption('portrait');
  for(const layout of ['list','week']){
    await f.locator('#cwsPrint-layout').selectOption(layout);
    await expect(preview.locator('thead th[scope=col]')).toHaveCount(layout==='week'?28:4);
    await expect(preview.locator('.cp-week-day')).toHaveCount(layout==='week'?7:0);
    await expect(preview.locator('body')).toContainText('All departments within selection');
    await expect(preview.locator('[data-print-row]')).toHaveCount(5);
    await expect(preview.locator('body')).toContainText('Werkplan 57');
    await expect(preview.locator('body')).toContainText('Hijsklemmen × 4');
    await f.locator('#cwsPrint-show_notes').uncheck();
    await expect(preview.locator('body')).not.toContainText('Werkplan 57');
    await f.locator('#cwsPrint-show_notes').check();
    await f.locator('#cwsPrint-show_hours').uncheck();
    await expect(preview.locator('body')).toContainText('Staffing and status');
    await expect(preview.locator('body')).not.toContainText('Staffing and hours');
    await f.locator('#cwsPrint-show_hours').check();
  }
});
