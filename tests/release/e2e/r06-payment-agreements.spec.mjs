import {test,expect} from '@playwright/test';

// Rendering contracts backed by the checkout/webhook integration cases in
// billing-r05.test.mjs. These fixtures never contact a payment provider.
async function openAgreement(page,baseURL,agreement){
  const origin=new URL(baseURL).origin;
  await page.route('**/*',async route=>{
    const url=new URL(route.request().url());
    if(url.origin!==origin)return route.abort('blockedbyclient');
    const send=body=>route.fulfill({contentType:'application/json',body:JSON.stringify(body)});
    if(url.pathname==='/api/companies')return send({ok:true,selectedCompanyId:'agreement-company',user:{email:'owner@example.test'},isPlatformAdmin:false,signupEnabled:true,companies:[{id:'agreement-company',name:'QA Bedrijf',contactEmail:'owner@example.test',status:'active',role:'admin',planKey:'manual',billingStatus:'active',settings:{}}]});
    if(url.pathname==='/api/billing/overview')return send({ok:true,mode:'live',billingStatus:'active',paymentAgreement:agreement,subscription:agreement.type==='recurring'?{id:'current-month',status:agreement.status,plan:{name:agreement.planName},accessUntil:'2027-01-01',nextPaymentDate:agreement.nextPaymentDate}:{id:'old-month',status:'canceled',plan:{name:'Oud maandpakket'},nextPaymentDate:'2026-01-01'},invoices:[],orders:[]});
    if(url.pathname==='/api/billing/catalog')return send({ok:true,checkoutAvailable:false,plans:[]});
    if(url.pathname==='/api/billing/profile')return send({ok:true,billing:{}});
    return route.continue();
  });
  await page.goto('/beheer/?tab=abonnement');
  await expect(page.getByRole('heading',{name:'Abonnement en facturen',exact:true})).toBeVisible();
  return page.locator('.panel').filter({has:page.getByRole('heading',{name:'Betaalafspraken',exact:true})});
}
async function screenshot(page,testInfo,name){await page.evaluate(async()=>{await document.fonts.ready;await Promise.all(document.getAnimations().map(a=>a.finished.catch(()=>{})));});await page.screenshot({path:testInfo.outputPath(name),fullPage:true});}

test('R06 C09 annual upfront agreement shows its actual amount and no automatic renewal',async({page,baseURL},testInfo)=>{
  const panel=await openAgreement(page,baseURL,{type:'oneoff',mode:'live',planName:'Vastgelegd jaarpakket',interval:'year',method:'wero',amountCents:99000,taxCents:20790,totalCents:119790,nextPaymentDate:null,consent:null,mandateId:null,status:'paid'});
  await expect(panel).toContainText('Eenmalig jaar vooruit');await expect(panel).toContainText(/1\.197,90\s+incl\. btw/);await expect(panel).toContainText('990,00');await expect(panel).toContainText('207,90');await expect(panel).toContainText('Eenmalig · 12 maanden vooruit');await expect(panel).toContainText('Geen automatische verlenging');await expect(panel).not.toContainText('Toestemming en mandaat');
  const summary=page.locator('.panel').filter({has:page.getByRole('heading',{name:'Je abonnement',exact:true})});await expect(summary).toContainText('Vastgelegd jaarpakket');await expect(summary).not.toContainText('Oud maandpakket');await expect(summary.getByRole('button',{name:'Abonnement opzeggen'})).toHaveCount(0);
  await screenshot(page,testInfo,'annual-payment-agreement.png');
});

test('R06 C09 mobile monthly SEPA agreement shows stored consent and avoids mandate validity claims',async({page,baseURL},testInfo)=>{
  await page.setViewportSize({width:390,height:844});
  const panel=await openAgreement(page,baseURL,{type:'recurring',mode:'live',planName:'Vastgelegd maandpakket',interval:'month',method:'directdebit',amountCents:9900,taxCents:2079,totalCents:11979,nextPaymentDate:'2027-01-01',status:'active',consent:{acceptedAt:'2026-12-01T10:00:00.000Z',acceptedBy:'owner@example.test',termsVersion:'2026-12-test'},mandateId:'mdt_stored12345'});
  await expect(panel).toContainText('Maandelijkse SEPA-incasso');await expect(panel).toContainText(/119,79\s+incl\. btw/);await expect(panel).toContainText('Elke maand');await expect(panel).toContainText('1 jan 2027');await expect(panel).toContainText('Toestemming voor terugkerende betaling vastgelegd op');await expect(panel).toContainText('1 dec 2026');await expect(panel).toContainText('owner@example.test');await expect(panel).toContainText('2026-12-test');await expect(panel).toContainText('Mandaatkenmerk vastgelegd: mdt_stored12345');await expect(panel).toContainText('De actuele geldigheid van het mandaat is hier niet gecontroleerd.');
  await expect(panel.getByRole('button')).toHaveCount(0);await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);await screenshot(page,testInfo,'monthly-payment-agreement-mobile.png');
});
