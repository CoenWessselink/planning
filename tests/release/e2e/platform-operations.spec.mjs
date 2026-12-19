import {test,expect} from '@playwright/test';
import {createHash} from 'node:crypto';

test('owner can review actual operations, read handbook and record a bounded report without uploading raw evidence',async({page},info)=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/beheer/?tab=platform&lang=nl');await expect(page.getByRole('heading',{name:'Aandacht vandaag',exact:true})).toBeVisible();
 await expect(page.getByRole('heading',{name:'Technische controles',exact:true})).toBeVisible();
 await expect(page.locator('#portalMain')).toContainText('Cloudflare-gebruik en kosten: onbekend');
 await page.getByRole('button',{name:'Beheerhandleiding',exact:true}).click();await expect(page.locator('#portalDialog')).toContainText('herstel van gegevens vereist een aparte gecontroleerde herstelprocedure');await page.locator('#closeDialog').click();
 await page.getByRole('button',{name:'Controlerapport vastleggen',exact:true}).click();
 const raw=JSON.stringify({result:'PASS',privateDatabase:'RAW_CUSTOMER_DATA_MUST_STAY_LOCAL',checks:4,failed:0}),hash=createHash('sha256').update(raw).digest('hex');
 await page.locator('#field-kind').selectOption('restore');await page.locator('#field-outcome').selectOption('pass');await page.locator('#field-checkedAt').fill('2026-03-01T10:00:00Z');
 await page.locator('#operationsFile').setInputFiles({name:'operations-fixture.json',mimeType:'application/json',buffer:Buffer.from(raw)});
 await page.locator('#field-checks').fill('4');await page.locator('#field-failed').fill('0');await page.locator('#field-restoreScope').selectOption('isolated-full-database');await page.locator('#field-productionWrites').fill('0');await page.locator('#field-externalRequests').fill('0');await page.locator('#field-reason').fill('Eigenaar controleert het geïsoleerde fixture-rapport.');await page.locator('input[name=confirmed]').check();
 const saving=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/platform-operations'&&r.request().method()==='POST');await page.locator('#dialogSubmit').click();const saved=await saving;expect(saved.status(),await saved.text()).toBe(201);expect(saved.request().postData()).not.toContain('RAW_CUSTOMER_DATA');expect(saved.request().postDataJSON().reportSha256).toBe(hash);
 await expect(page.locator('#portalDialog')).not.toBeVisible();await page.locator('#operations-evidence summary').first().click();await expect(page.locator('[data-operations-history]')).toContainText(hash);await expect(page.locator('[data-operations-history]')).toContainText('operations-fixture.json');
 await page.reload();await page.locator('#operations-evidence summary').first().click();await expect(page.locator('[data-operations-history]')).toContainText(hash);expect(errors).toEqual([]);await page.screenshot({path:info.outputPath('platform-operations.png'),fullPage:true});
});
for(const lang of ['en','de'])test(`operations and owner guide have authored ${lang} labels`,async({page})=>{
 await page.goto('/beheer/?tab=platform&lang='+lang);await expect(page.getByRole('heading',{name:lang==='en'?'Technical checks':'Technische Prüfungen',exact:true})).toBeVisible();await page.getByRole('button',{name:lang==='en'?'Owner handbook':'Betreiberhandbuch',exact:true}).click();await expect(page.locator('#portalDialog')).toContainText(lang==='en'?'Quarterly':'Vierteljährlich');
});

test('owner sees full and selective restore evidence separately across reload',async({page,baseURL})=>{
 const response=await page.request.post('/api/platform-operations',{headers:{Origin:baseURL},data:{
   id:crypto.randomUUID(),kind:'restore',outcome:'fail',checkedAt:new Date().toISOString(),reportName:'selective.json',reportSha256:'e'.repeat(64),reason:'Isolated company test',confirmed:true,
   summary:{checks:1,failed:1,restoreScope:'selected-company',productionWrites:0,externalRequests:0}
 }});
 expect(response.status(),await response.text()).toBe(201);
 await page.goto('/beheer/?tab=platform&lang=nl');await page.reload();
 await expect(page.locator('[data-operation-check=companyRestore]')).toContainText('Mislukt');
 await expect(page.locator('[data-operation-check=restore]')).toContainText('Herstelproef volledige database');
 await expect(page.locator('[data-operation-check=restore]')).not.toContainText('Mislukt');
 await page.getByRole('button',{name:'Beheerhandleiding',exact:true}).click();
 await expect(page.locator('#portalDialog')).toContainText('90 dagen');
});
