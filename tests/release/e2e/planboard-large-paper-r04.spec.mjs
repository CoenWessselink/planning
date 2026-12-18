import {test,expect} from '@playwright/test';
import {dayPlanningB0} from '../helpers/dayplanning-fixture.mjs';
const ADMIN='local-admin@cws.test';
const auth=(baseURL,id='')=>({Origin:new URL(baseURL).origin,'X-CWS-Local-User-Email':ADMIN,...(id?{'X-CWS-Company':id,Cookie:'cws_company='+id}:{})});
test('A18 real A0 and A1 PDFs retain the same frozen board, dates, people, equipment and full-size paper geometry',async({page,context,request,baseURL},info)=>{
 await page.setViewportSize({width:1680,height:1100});const created=await request.post('/api/platform',{headers:auth(baseURL),data:{name:'Large paper fixture '+crypto.randomUUID(),ownerEmail:ADMIN,status:'active'}});expect(created.status(),await created.text()).toBe(201);const company=(await created.json()).company;
 const previous=await request.get('/api/state?payload=raw-state',{headers:auth(baseURL,company.id)});const seeded=await request.put('/api/state',{headers:auth(baseURL,company.id),data:{baseVersion:Number(previous.headers()['x-cws-version']),state:dayPlanningB0()}});expect(seeded.ok(),await seeded.text()).toBe(true);await context.request.post('/api/companies',{headers:auth(baseURL),data:{action:'select',companyId:company.id}});
 await page.goto('/app/?app=capaciteit-dagplanning&lang=nl');await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');const f=page.frameLocator('#appFrame');await expect(f.getByTestId('dayplanning-board')).toHaveAttribute('data-ready','true');await page.waitForFunction(()=>CWS.getState().meta.v78PostBootIntegrityReason==='after-app-ready');
 await f.locator('#cpRoot').evaluate(()=>CWS_DayPlanningBoard.setState({scale:'day',periodDays:7,weekend:true,timeAxis:'left',layout:'board',date:'2026-12-07'}));const before=await page.evaluate(()=>JSON.stringify({p:CWS.getState().projects,a:CWS.getState().planningAssignments,g:CWS.getState().ganttV2.byProject}));
 await f.locator('[data-print-current]').click();await expect(f.locator('#cwsPrintConfirm')).toBeEnabled();const preview=f.frameLocator('#cwsPrintPreview');
 for(const [paper,width,height]of [['A1',841,594],['A0',1189,841]]){
  await f.locator('#cwsPrint-paper').selectOption(paper);await f.locator('#cwsPrint-orientation').selectOption('landscape');await expect.poll(()=>f.locator('#cwsPrintPreview').getAttribute('srcdoc')).toContain(`${width}mm ${height}mm`);await expect(preview.locator('[data-print-row]')).toHaveCount(5);
  for(const text of ['Hal Noord','Hal Zuid','Jan','Piet','Hijsklemmen','Partij B2'])await expect(preview.locator('body')).toContainText(text);
  const printed=await context.newPage();await printed.goto('/api/health');await printed.setContent(await f.locator('#cwsPrintPreview').getAttribute('srcdoc'));const filename=info.outputPath('planbord-'+paper+'.pdf'),pdf=await printed.pdf({path:filename,printBackground:true,preferCSSPageSize:true});await printed.close();
  const media=/\/MediaBox\s*\[\s*0\s+0\s+([\d.]+)\s+([\d.]+)\s*\]/.exec(pdf.toString('latin1'));expect(media).not.toBeNull();expect(Math.abs(Number(media[1])-width*72/25.4)).toBeLessThan(2);expect(Math.abs(Number(media[2])-height*72/25.4)).toBeLessThan(2);
 }
 await f.getByRole('button',{name:'Annuleren',exact:true}).click();expect(await page.evaluate(()=>JSON.stringify({p:CWS.getState().projects,a:CWS.getState().planningAssignments,g:CWS.getState().ganttV2.byProject}))).toBe(before);
});
