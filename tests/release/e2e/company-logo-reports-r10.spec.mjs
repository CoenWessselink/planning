import {internalCompanyStorage} from '../helpers/internal-company.mjs';
import {test,expect} from '@playwright/test';
import fs from 'node:fs';
import {fileURLToPath} from 'node:url';
import {DEFAULT_STATE_JSON} from '../../../functions/api/_shared.js';
import {withLocalCompanyLogo} from '../helpers/company-logo-fixture.mjs';

const PROJECT='logo-r10',asset=fileURLToPath(new URL('../../../assets/tasche-logo.png',import.meta.url));
test.use({storageState:internalCompanyStorage,viewport:{width:1440,height:960}});
const headers=baseURL=>({'X-CWS-Local-User-Email':'local-admin@cws.test','X-CWS-Company':'internal',Origin:new URL(baseURL).origin});
async function open(page,app){
  await page.goto(`/index.html?app=${app}`,{waitUntil:'domcontentloaded'});
  await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');
  await expect(page.locator('#appFrame')).toHaveAttribute('data-loaded-app',app);
  await expect.poll(()=>page.evaluate(()=>CWS.storageStatus.liveReadiness?.lightweight===true)).toBe(true);
  return page.frameLocator('#appFrame');
}
async function logoSettings(page){const frame=await open(page,'instellingen');await frame.locator('[data-settings-view="tables"]').click();await frame.locator('[data-setting-id="logo"]').click();return frame;}

test('a real uploaded company logo survives reload, replaces the portal logo and appears in project, Gantt and capacity PDF output',async({page,request,baseURL},testInfo)=>{
  test.setTimeout(120000);
  expect(new URL(baseURL).hostname).toMatch(/^(?:127\.0\.0\.1|localhost)$/);
  const hs=headers(baseURL),old=await request.get('/api/state?payload=raw-state',{headers:hs}),version=Number(old.headers()['x-cws-version']),state=JSON.parse(DEFAULT_STATE_JSON);
  state.company={name:'Logo rapportcontrole',logo:null};state.settings.tables.company=[{name:'Logo rapportcontrole'}];
  state.settings.tables.departments=[{id:'PR',name:'Productie',active:true}];state.settings.tables.employees=[];
  state.projects.order=[PROJECT];state.projects.byId={[PROJECT]:{id:PROJECT,nr:'LOGO-R10',name:'Bedrijfslogo op rapport',client:'Controleklant',status:'Ingepland',start:'01-12-2026'}};
  state.projects.deptHours=[{id:'B',projectId:PROJECT,deptId:'PR',hours:16}];state.ui.selectedProjectId=PROJECT;
  state.ganttV2.byProject={[PROJECT]:{rows:[{id:'T',name:'Productie staal',type:'task',department:'PR',hoursMode:'manual',manualHours:16,hours:16}],sched:{T:{start:'2026-12-01',end:'2026-12-02',explicitRange:true}},revisions:[]}};
  const seeded=await request.put('/api/state',{headers:{...hs,'X-CWS-Destructive-Intent':'import','X-CWS-Destructive-Confirm':String(version)},data:{baseVersion:version,state}});expect(seeded.ok(),await seeded.text()).toBe(true);
  await withLocalCompanyLogo(baseURL,'internal',async()=>{
    const initialFile=await request.post('/api/files?name=previous-logo.png',{headers:{...hs,'Content-Type':'image/png'},data:fs.readFileSync(asset)});expect(initialFile.ok(),await initialFile.text()).toBe(true);
    const previousId=(await initialFile.json()).file.id;
    const selected=await request.patch('/api/company',{headers:hs,data:{settings:{logoFileId:previousId}}});expect(selected.ok(),await selected.text()).toBe(true);
    const errors=[];page.on('pageerror',error=>errors.push(error.message));
    let frame=await logoSettings(page);await frame.locator('#logoInput').setInputFiles(asset);
    await expect.poll(()=>page.evaluate(()=>CWS.getState().company.logo?.name)).toBe('tasche-logo.png');
    await expect(frame.locator('#logoInput')).toBeEnabled();await expect(frame.locator('#logoPreview img')).toBeVisible();
    const uploaded=await page.evaluate(()=>({data:CWS.getState().company.logo.dataUrl,id:CWSCompany.get().company.settings.logoFileId}));expect(uploaded.id).toBeTruthy();expect(uploaded.id).not.toBe(previousId);
    expect(await frame.locator('#logoPreview img').evaluate(img=>img.complete&&img.naturalWidth>100)).toBe(true);
    await page.screenshot({path:testInfo.outputPath('logo-upload-settings.png')});
    await page.goto('/beheer/?tab=instellingen',{waitUntil:'domcontentloaded'});
    for(const selector of ['.logo-preview img','#reportHeaderPreview img']){
      await expect(page.locator(selector)).toBeVisible();
      await expect.poll(()=>page.locator(selector).evaluate(img=>img.complete&&img.naturalWidth>100)).toBe(true);
      expect(await page.locator(selector).getAttribute('src')).toContain(encodeURIComponent(uploaded.id));
    }
    await page.screenshot({path:testInfo.outputPath('logo-company-portal.png')});
    frame=await logoSettings(page);await expect(frame.locator('#logoPreview img')).toHaveAttribute('src',uploaded.data);
    const persisted=await (await request.get('/api/company',{headers:hs})).json();expect(persisted.company.settings.logoFileId).toBe(uploaded.id);
    for(const [app,outputId] of [['projecten','cwsPrintOutput'],['gantt','cwsGanttPrintFrame'],['capaciteit','cwsCapacityPrintFrame']]){
      frame=await open(page,app);await frame.locator('#printBtn').click();await expect(frame.locator('#cwsPrintConfirm')).toBeEnabled();
      const preview=frame.frameLocator('#cwsPrintPreview'),logo=preview.locator('img.print-logo,svg image,.logo-box img').first();await expect(logo).toBeVisible();
      expect(await logo.evaluate(node=>node.getAttribute('src')||node.getAttribute('href'))).toBe(uploaded.data);
      await page.screenshot({path:testInfo.outputPath(`logo-${app}-preview.png`)});
      await frame.locator('#cwsPrintConfirm').click();await expect(frame.locator('#cwsPrintStatus')).toHaveText('Afdrukvenster geopend');
      const html=await frame.locator('#'+outputId).evaluate(node=>node.contentDocument.documentElement.outerHTML);expect(html).toContain(uploaded.data);expect(html).not.toContain('/api/files?');
      const printed=await page.context().newPage();await printed.setContent(html);await printed.emulateMedia({media:'print'});
      await printed.evaluate(async()=>{await document.fonts.ready;await Promise.all([...document.querySelectorAll('img,svg image')].map(async node=>{const img=new Image();img.src=node.getAttribute('src')||node.getAttribute('href');await img.decode();if(img.naturalWidth<100)throw new Error('Logo ontbreekt in afdruk');}));});
      const pdf=await printed.pdf({preferCSSPageSize:true,printBackground:true});expect(pdf.subarray(0,5).toString()).toBe('%PDF-');
      fs.writeFileSync(testInfo.outputPath(`logo-${app}.pdf`),pdf);await testInfo.attach(`logo-${app}.pdf`,{body:pdf,contentType:'application/pdf'});await printed.close();
    }
    frame=await logoSettings(page);
    const removeLogo=frame.locator('#logoDelete');
    const confirmation=page.getByRole('alertdialog',{name:'Logo verwijderen?'});
    await removeLogo.click();
    await expect(confirmation.locator('#cws-delete-name')).toHaveText(await page.evaluate(()=>CWS.getState().company.name));
    await confirmation.getByRole('button',{name:'Annuleren'}).click();
    await expect(confirmation).toHaveCount(0);
    await expect(frame.locator('#logoPreview img')).toHaveAttribute('src',uploaded.data);
    expect(await page.evaluate(()=>CWSCompany.get().company.settings.logoFileId)).toBe(uploaded.id);
    await removeLogo.click();
    await confirmation.getByRole('button',{name:'Verwijderen'}).click();
    await expect(confirmation).toHaveCount(0);
    await expect.poll(()=>page.evaluate(()=>CWS.getState().company.logo)).toBeNull();await expect(frame.locator('#logoDelete')).toBeEnabled();
    frame=await open(page,'projecten');await frame.locator('#printBtn').click();await expect(frame.locator('#cwsPrintConfirm')).toBeEnabled();await expect(frame.frameLocator('#cwsPrintPreview').locator('img.print-logo')).toHaveCount(0);
    expect(errors).toEqual([]);
  });
});
