import {test,expect} from '@playwright/test';
import {createHash} from 'node:crypto';
test('owner records dated provider usage and account-scoped actual costs without uploading raw evidence',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('/beheer/?tab=platform&lang=nl');await expect(page.getByRole('heading',{name:'Providergebruik en kosten',exact:true})).toBeVisible();
 await page.getByRole('button',{name:'Providergegevens vastleggen',exact:true}).click();await page.locator('#field-resource').fill('cws-planning-intern');await page.locator('#field-checkedAt').fill('2026-12-17T10:00:00Z');await page.locator('#field-storageBytes').fill('287342592');await page.locator('#field-reason').fill('Gecontroleerde D1-metadataproef.');
 const raw=JSON.stringify({privateSource:'RAW_PROVIDER_SOURCE_MUST_STAY_LOCAL',storageBytes:287342592}),hash=createHash('sha256').update(raw).digest('hex');await page.locator('#providerReportFile').setInputFiles({name:'provider-fixture.json',mimeType:'application/json',buffer:Buffer.from(raw)});await page.locator('input[name=confirmed]').check();const saving=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/platform-provider'&&r.request().method()==='POST');await page.locator('#dialogSubmit').click();const saved=await saving;expect(saved.status(),await saved.text()).toBe(201);expect(saved.request().postData()).not.toContain('RAW_PROVIDER_SOURCE');expect(saved.request().postDataJSON().reportSha256).toBe(hash);await expect(page.locator('#portalDialog')).not.toBeVisible();await expect(page.locator('#portalMain')).toContainText('cws-planning-intern');await expect(page.locator('#portalMain')).toContainText(hash);
 await page.getByRole('button',{name:'Providergegevens vastleggen',exact:true}).click();await page.locator('#field-service').selectOption('Workers');await page.locator('#field-resource').fill('Fixture provideraccount');await page.locator('#field-sourceKind').selectOption('provider-invoice');await page.locator('#field-checkedAt').fill('2026-12-17T10:00:00Z');await page.locator('#field-minorUnits').fill('500');await page.locator('#field-currency').selectOption('USD');await page.locator('#field-periodStart').fill('2026-11-01T00:00:00Z');await page.locator('#field-periodEnd').fill('2026-12-01T00:00:00Z');await page.locator('#field-reason').fill('Geïsoleerde fictieve factuur voor bedieningstest.');await page.locator('#providerReportFile').setInputFiles({name:'provider-fixture-invoice.json',mimeType:'application/json',buffer:Buffer.from('{"fixture":true}')});await page.locator('input[name=confirmed]').check();await page.locator('#dialogSubmit').click();await expect(page.locator('#portalDialog')).not.toBeVisible();await page.reload();await expect(page.locator('#portalMain')).toContainText('Volledig provideraccount; geen bedrag per CWS-product');await expect(page.locator('#portalMain')).toContainText('cws-planning-intern');expect(errors).toEqual([]);
});
for(const lang of ['nl','en','de'])test(`desktop navigation and language actions do not overlap in ${lang}`,async({page,baseURL})=>{
 const headers={Origin:baseURL};
 const created=await page.request.post('/api/platform',{headers,data:{
   name:'Navigation '+lang+' '+crypto.randomUUID(),ownerEmail:'local-admin@cws.test',status:'active'
 }});
 expect(created.status(),await created.text()).toBe(201);
 const {company}=await created.json();
 const selected=await page.request.post('/api/companies',{headers,data:{action:'select',companyId:company.id}});
 expect(selected.status(),await selected.text()).toBe(200);
 await page.goto('/app/?app=projecten&lang='+lang);
 await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');await expect(page.locator('#appLanguage select')).toBeVisible();
 for(const width of [1280,1550,1680,1920]){await page.setViewportSize({width,height:900});const button=page.locator('[data-top-app="capaciteit-dagplanning"]');await expect(button).toBeVisible();await button.click({trial:true});const geometry=await page.evaluate(()=>{const a=document.querySelector('[data-top-app="capaciteit-dagplanning"]').getBoundingClientRect(),b=document.querySelector('#appLanguage').getBoundingClientRect();return {overlap:Math.min(a.right,b.right)>Math.max(a.left,b.left)&&Math.min(a.bottom,b.bottom)>Math.max(a.top,b.top),right:b.right,viewport:innerWidth};});expect(geometry.overlap,`${width}px ${lang}`).toBe(false);expect(geometry.right).toBeLessThanOrEqual(geometry.viewport);}
 await page.locator('[data-top-app="capaciteit-dagplanning"]').click();await expect(page.locator('#appFrame')).toHaveAttribute('data-loaded-app','capaciteit-dagplanning');
});

for(const [lang,record,inclusive]of [['nl','Providergegevens vastleggen','Inclusieve providerdatums; geen exact tijdstip'],['en','Record provider data','Inclusive provider dates; no exact time'],['de','Providerdaten erfassen','Inklusive Providerdaten; keine genaue Uhrzeit']])test(`inclusive invoice dates preserve the exact source days without false time precision in ${lang}`,async({page})=>{
 const errors=[];page.on('pageerror',error=>errors.push(error.message));await page.goto('/beheer/?tab=platform&lang='+lang);await page.getByRole('button',{name:record,exact:true}).click();
 const precision=page.locator('#field-periodPrecision');await expect(precision).toHaveValue('instant');await expect(precision.locator('option[value=date]')).toBeDisabled();await page.locator('#field-sourceKind').selectOption('provider-invoice');await precision.selectOption('date');await expect(page.locator('#field-periodStart')).toHaveAttribute('type','date');await expect(page.locator('#field-periodEnd')).toHaveAttribute('type','date');
 await page.locator('#field-service').selectOption('Workers');await page.locator('#field-resource').fill('Invoice dates '+lang);await page.locator('#field-checkedAt').fill('2026-12-17T10:00:00Z');await page.locator('#field-minorUnits').fill('500');await page.locator('#field-currency').selectOption('USD');await page.locator('#field-periodStart').fill('2026-12-11');await page.locator('#field-periodEnd').fill('2027-01-10');await page.locator('#field-reason').fill('Fictional date-only invoice fixture; no real account data.');
 const raw='PRIVATE_INVOICE_FIXTURE_NOT_UPLOADED';await page.locator('#providerReportFile').setInputFiles({name:'date-fixture.pdf',mimeType:'application/pdf',buffer:Buffer.from(raw)});await page.locator('input[name=confirmed]').check();const saving=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/platform-provider'&&r.request().method()==='POST');await page.locator('#dialogSubmit').click();const response=await saving;expect(response.status(),await response.text()).toBe(201);const sent=response.request().postDataJSON();expect(sent.services[0].cost).toEqual({minorUnits:500,currency:'USD',scope:'account',periodStart:'2026-12-11',periodEnd:'2027-01-10',periodPrecision:'date'});expect(response.request().postData()).not.toContain(raw);
 await expect(page.locator('#portalDialog')).not.toBeVisible();await page.reload();const row=page.locator('#portalMain tr').filter({hasText:'Invoice dates '+lang});await expect(row).toContainText(inclusive);await expect(row).not.toContainText('00:00:00');expect(errors).toEqual([]);
});

test('owner can reconcile a zero-cost resource and an account invoice without exporting private report details',async({page,baseURL})=>{
 const resource='billing-fixture-'+crypto.randomUUID();
 for(const [scope,minorUnits] of [['resource',0],['account',500]]){
  const res=await page.request.post('/api/platform-provider',{headers:{Origin:baseURL},data:{
   id:crypto.randomUUID(),sourceKind:'provider-invoice',checkedAt:'2026-12-17T10:00:00Z',reportName:'internal-name.pdf',reportSha256:'c'.repeat(64),reason:'PRIVATE NOTE',confirmed:true,
   services:[{service:'Workers',resource,metrics:{},cost:{minorUnits,currency:'USD',scope,periodPrecision:'date',periodStart:'2026-12-11',periodEnd:'2027-01-10'}}]
  }});
  expect(res.status(),await res.text()).toBe(201);
 }
 await page.goto('/beheer/?tab=platform&lang=nl');
 await expect(page.getByRole('row').filter({hasText:resource})).toHaveCount(2);
 const download=page.waitForEvent('download');
 await page.getByRole('button',{name:'Provideroverzicht downloaden',exact:true}).click();
 const {readFile}=await import('node:fs/promises');
 const raw=await readFile(await (await download).path(),'utf8');
 expect(raw).not.toMatch(/PRIVATE NOTE|internal-name|actorEmail|reportName/);
 const exported=JSON.parse(raw).services.filter(s=>s.resource===resource);
 expect(exported).toHaveLength(2);
 expect(exported.find(x=>x.cost.scope==='resource').cost.minorUnits).toBe(0);
 expect(exported.find(x=>x.cost.scope==='account').cost).toMatchObject({currency:'USD',minorUnits:500,periodPrecision:'date',periodEnd:'2027-01-10'});
 expect(exported.every(x=>x.reportSha256==='c'.repeat(64))).toBe(true);
});
