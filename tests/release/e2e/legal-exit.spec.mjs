import {test,expect} from '@playwright/test';
import {legalPackage,LEGAL_PACKAGE_VERSION,publicLegalPackage} from '../../../functions/api/_legal.js';

const COMPANY='legal_ui_company',EMAIL='legal-owner@cws.test';
const plan={id:'standard-month',name:'CWS Planning maandelijks',interval:'month',paymentType:'recurring',amountCents:5900,taxRateBps:2100,totalCents:7139,currency:'EUR',seatLimit:5,moduleIds:['*'],enabled:true};
const billing={name:'Juridische test BV',email:EMAIL,addressLine:'Voorbeeldstraat 1',postalCode:'1000 AA',city:'Voorbeeldstad',country:'NL',vatId:'NL123456789B01',registrationId:'12345678'};
const send=(route,body,status=200)=>route.fulfill({status,contentType:'application/json',body:JSON.stringify(body)});

async function fixture(page,baseURL,{expired=false,missingLegal=false}={}) {
  const origin=new URL(baseURL).origin,legal=publicLegalPackage(await legalPackage(LEGAL_PACKAGE_VERSION));
  const calls={checkout:[],requests:[],unexpected:[]},requests=[];
  await page.context().route('**/*',route=>new URL(route.request().url()).origin===origin?route.continue():route.abort('blockedbyclient'));
  await page.route('**/api/**',async route=>{
    const request=route.request(),url=new URL(request.url()),body=request.method()==='POST'?request.postDataJSON():null;
    if(url.pathname==='/api/companies')return send(route,{ok:true,user:{email:EMAIL},selectedCompanyId:COMPANY,isPlatformAdmin:false,signupEnabled:true,companies:[{id:COMPANY,name:billing.name,role:'admin',status:expired?'paused':'pending',contactEmail:EMAIL,settings:{},accessUntil:expired?'2001-01-01':null}]});
    if(url.pathname==='/api/billing/catalog')return send(route,{ok:true,checkoutAvailable:true,mode:'test',plans:[plan],termsVersion:LEGAL_PACKAGE_VERSION,legal:missingLegal?null:legal});
    if(url.pathname==='/api/billing/profile')return send(route,{ok:true,billing});
    if(url.pathname==='/api/billing/methods')return send(route,{ok:true,available:true,mode:'test',methods:[{id:'ideal',name:'iDEAL'}]});
    if(url.pathname==='/api/billing/checkout'){calls.checkout.push({body,headers:request.headers()});return send(route,{ok:false,error:'Fixture stopt vóór een echte betaling.'},503);}
    if(url.pathname==='/api/files'&&url.searchParams.get('id'))return route.fulfill({status:200,contentType:'text/plain',headers:{'Content-Disposition':'attachment; filename="klantplanning.txt"'},body:'Oorspronkelijk klantbestand'});
    if(url.pathname==='/api/files')return send(route,{ok:true,files:[{id:'file_a',name:'Klantplanning.txt',sizeBytes:30,projectLabel:'Project A'}],total:1,hasMore:false});
    if(url.pathname==='/api/company'&&url.searchParams.get('action')==='export')return route.fulfill({status:200,contentType:'application/json',headers:{'Content-Disposition':'attachment; filename="cws-test-export.json"'},body:JSON.stringify({format:'cws-company-export-v2',exportComplete:true})});
    if(url.pathname==='/api/data-requests'){
      if(body){calls.requests.push(body);requests.push({id:'data-request-ui',companyId:COMPANY,type:body.type,description:body.description,status:'requested',createdAt:'2026-12-03T15:00:00Z',targetAt:'2027-01-02T15:00:00Z'});return send(route,{ok:true,request:requests.at(-1)},201);}
      return send(route,{ok:true,requests,offset:0,hasMore:false});
    }
    calls.unexpected.push(url.pathname);return send(route,{ok:false,error:'Onverwachte fixtureaanvraag.'},501);
  });
  return {calls,legal};
}

for(const width of [1440,390])test(`legal checkout at ${width}px exposes immutable documents before payment and requires separate business and recurring declarations`,async({page,baseURL},info)=>{
  await page.setViewportSize({width,height:1000});const {calls,legal}=await fixture(page,baseURL);
  await page.goto('/betalen/?plan=standard-month&company='+COMPANY);
  await page.locator('[name="billing-registrationId"]').fill('123');
  await page.getByRole('button',{name:'Verder naar controleren',exact:true}).click();
  await expect(page.locator('[name="billing-registrationId"]')).toBeFocused();
  expect(calls.checkout).toHaveLength(0);
  const expectedBilling = width===390 ? {...billing,email:'',registrationId:'',vatId:''} : billing;
  for (const key of ['email','registrationId','vatId']) {
    await page.locator('[name="billing-'+key+'"]').fill(expectedBilling[key]);
  }
  await page.getByRole('button',{name:'Verder naar controleren',exact:true}).click();
  await expect(page.locator('[data-checkout-review]')).toContainText(EMAIL);
  await expect(page.locator('[data-legal-documents] a')).toHaveCount(3);
  await expect(page.locator('[data-legal-downloads] a')).toHaveCount(3);
  const expected=legal.documents.filter(doc=>['terms','processing','exit'].includes(doc.id));
  for(let i=0;i<expected.length;i++){
    await expect(page.locator('[data-legal-documents] a').nth(i)).toHaveAttribute('href',new RegExp(expected[i].url.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'$'));
    await expect(page.locator('[data-legal-downloads] a').nth(i)).toHaveAttribute('href',new RegExp(expected[i].pdfUrl.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'$'));
  }
  await page.getByRole('button',{name:'Verder naar betalen',exact:true}).click();await expect(page.locator('[name=acceptBusiness]')).toBeFocused();
  await page.locator('[name=acceptBusiness]').check();await page.locator('[name=acceptTerms]').check();
  await page.getByRole('button',{name:'Verder naar betalen',exact:true}).click();await expect(page.locator('[name=acceptRecurring]')).toBeFocused();
  expect(calls.checkout).toHaveLength(0);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
  await page.evaluate(()=>{document.activeElement?.blur();window.scrollTo({top:0,behavior:'instant'});});
  await page.screenshot({path:info.outputPath(`legal-review-${width}.png`),fullPage:true});
  await page.locator('[name=acceptRecurring]').check();await page.getByRole('button',{name:'Verder naar betalen',exact:true}).click();
  await page.getByRole('button',{name:'Betaling bevestigen',exact:true}).click();
  await expect(page.locator('.form-status')).toContainText('Dit onderdeel is tijdelijk niet beschikbaar. Probeer het later opnieuw.');
  expect(calls.checkout).toHaveLength(1);expect(calls.checkout[0].body).toMatchObject({acceptBusiness:true,acceptTerms:true,acceptRecurring:true,termsVersion:LEGAL_PACKAGE_VERSION,legalDigest:legal.sha256,billing:expectedBilling});
  expect(calls.checkout[0].headers['x-cws-company']).toBe(COMPANY);expect(calls.checkout[0].headers['x-cws-identity']).toBe(EMAIL);expect(calls.unexpected).toEqual([]);
});

test('checkout cannot progress when current legal package failed to load',async({page,baseURL})=>{
  const {calls}=await fixture(page,baseURL,{missingLegal:true});await page.goto('/betalen/?plan=standard-month');
  await expect(page.locator('[data-checkout-message]')).toContainText('contractdocumenten zijn niet volledig geladen');
  await expect(page.locator('[data-checkout-content]')).toBeHidden();expect(calls.checkout).toEqual([]);
});

for(const language of ['de','en'])test(`legal checkout ${language} translates consent explanations and keeps the accepted Dutch package unchanged`,async({page,baseURL})=>{
  const {calls,legal}=await fixture(page,baseURL);
  await page.goto(`/betalen/?plan=standard-month&company=${COMPANY}&lang=${language}`);
  await page.locator('[data-checkout-next="0"]').click();
  await expect(page.locator('[data-business-text]')).toContainText(language==='de'?'Ich handle':'I act');
  await expect(page.locator('[data-legal-consent]')).toContainText(language==='de'?'Ich stimme':'I agree');
  await expect(page.locator('.legal-language-notice')).toContainText(language==='de'?'Niederländisch':'Dutch');
  for(const name of ['acceptBusiness','acceptTerms','acceptRecurring'])await page.locator(`[name="${name}"]`).check();
  const changed=language==='de'?'en':'de';await page.locator('[data-cws-language]').selectOption(changed);
  await expect(page.locator('[data-business-text]')).toContainText(changed==='de'?'Ich handle':'I act');
  for(const name of ['acceptBusiness','acceptTerms','acceptRecurring'])await expect(page.locator(`[name="${name}"]`)).toBeChecked();
  for(const doc of legal.documents.filter(doc=>['terms','processing','exit'].includes(doc.id)))await expect(page.locator(`[data-legal-downloads] a[href$="${doc.pdfUrl}"]`)).toHaveCount(1);
  await page.locator('[data-checkout-next="1"]').click();await page.locator('#checkout-form button[type=submit]').click();
  await expect.poll(()=>calls.checkout.length).toBe(1);
  expect(calls.checkout[0].body).toMatchObject({language:changed,acceptBusiness:true,acceptTerms:true,acceptRecurring:true,termsVersion:LEGAL_PACKAGE_VERSION,legalDigest:legal.sha256,billing});
});

test('expired company data page offers complete record and original downloads and records a separate departure request',async({page,baseURL},info)=>{
  await page.setViewportSize({width:390,height:900});const {calls}=await fixture(page,baseURL,{expired:true});
  await page.goto('/beheer/?tab=gegevens');await expect(page.getByRole('heading',{name:'Gegevens en vertrek',exact:true})).toBeVisible();
  const dataDownload=page.waitForEvent('download');await page.getByRole('link',{name:'Bedrijfsexport downloaden (JSON)',exact:true}).click();expect((await dataDownload).suggestedFilename()).toBe('cws-test-export.json');
  const fileDownload=page.waitForEvent('download');await page.getByRole('link',{name:'Download',exact:true}).click();expect((await fileDownload).suggestedFilename()).toBe('klantplanning.txt');
  await page.getByRole('button',{name:'Nieuw verzoek',exact:true}).click();await page.locator('#field-type').selectOption('switch');await page.locator('#data-request-description').fill('Graag hulp bij een gecontroleerde overstap.');
  await page.locator('#dialogSubmit').click();await expect(page.locator('[name=understood]')).toBeFocused();expect(calls.requests).toEqual([]);
  await page.locator('[name=understood]').check();await page.locator('#dialogSubmit').click();await expect(page.locator('#portalDialog')).toBeHidden();
  await expect(page.locator('#portalMain')).toContainText('Graag hulp bij een gecontroleerde overstap.');expect(calls.requests).toHaveLength(1);expect(calls.requests[0]).toMatchObject({action:'create',type:'switch',understood:true});
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);await page.screenshot({path:info.outputPath('expired-data-mobile.png'),fullPage:true});expect(calls.unexpected).toEqual([]);
});
