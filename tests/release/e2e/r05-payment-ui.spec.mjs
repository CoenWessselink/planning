import { test as base, expect } from '@playwright/test';

// UI contract tests only: all billing API responses below are explicit fixtures.
// They do not contact Mollie, create provider payments or prove provider behavior.
const test = base.extend({
  localOnly: [async ({context,baseURL},use) => {
    const origin = new URL(baseURL).origin;
    expect(['127.0.0.1','localhost','[::1]']).toContain(new URL(baseURL).hostname);
    const external = [];
    await context.route('**/*',async route=>{
      const url = new URL(route.request().url());
      if (['http:','https:'].includes(url.protocol)&&url.origin!==origin) {
        external.push(url.origin+url.pathname);
        await route.abort('blockedbyclient');
      } else await route.continue();
    });
    await use();
    expect(external,'Payment UI contracts must never reach an external provider').toEqual([]);
  },{auto:true}]
});

const COMPANY='co_ui_contract';
const IDENTITY='owner@cws.test';
const TERMS='ui-contract-v1';
const plans=[
  {id:'month-recurring',name:'Maandabonnement',interval:'month',paymentType:'recurring',amountCents:10000,taxRateBps:2100,totalCents:12100,currency:'EUR',seatLimit:10,moduleIds:['*'],availableModuleIds:['projecten','gantt','capaciteit','instellingen'],enabled:true},
  {id:'year-oneoff',name:'Jaarperiode',interval:'year',paymentType:'oneoff',amountCents:120000,taxRateBps:2100,totalCents:145200,currency:'EUR',seatLimit:10,moduleIds:['*'],availableModuleIds:['projecten','gantt','capaciteit','instellingen'],enabled:true},
  {id:'month-oneoff',name:'Losse maand',interval:'month',paymentType:'oneoff',amountCents:17500,taxRateBps:2100,totalCents:21175,currency:'EUR',seatLimit:5,moduleIds:['gantt','capaciteit'],availableModuleIds:['gantt','capaciteit'],enabled:true}
];
const methodByPlan={
  'month-recurring':[{id:'ideal',name:'iDEAL'}],
  'year-oneoff':[{id:'wero',name:'Wero'}],
  'month-oneoff':[{id:'creditcard',name:'Creditcard'}]
};
const observedHeaders=entry=>({company:entry.headers['x-cws-company'],identity:entry.headers['x-cws-identity']});
const send=(route,body,status=200)=>route.fulfill({status,contentType:'application/json',body:JSON.stringify(body)});

async function fixture(page,baseURL,options={}) {
  const calls={companies:[],methods:[],checkout:[],status:[]};
  const origin=new URL(baseURL).origin;
  await page.route('**/api/**',async route=>{
    const req=route.request(),url=new URL(req.url());
    if(url.origin!==origin)return route.fallback();
    const entry={headers:req.headers(),url,body:req.method()==='POST'?req.postDataJSON():null};
    if(url.pathname==='/api/companies') {
      calls.companies.push(entry);
      if(options.companies)return options.companies(route,entry,calls);
      return send(route,{ok:true,selectedCompanyId:COMPANY,user:{email:IDENTITY},isPlatformAdmin:false,signupEnabled:true,companies:[{id:COMPANY,name:'Contract Werkplaats',contactEmail:'facturen@cws.test',status:'active',role:'admin',settings:{}}]});
    }
    if(url.pathname==='/api/billing/profile')return send(route,{ok:true,billing:{}});
    if(url.pathname==='/api/billing/catalog')return send(route,{ok:true,checkoutAvailable:true,mode:options.mode||'live',plans:options.plans||plans,termsVersion:TERMS});
    if(url.pathname==='/api/billing/overview'&&options.overview)return options.overview(route,entry,calls);
    if(url.pathname==='/api/billing/methods') {
      calls.methods.push(entry);
      if(options.methods)return options.methods(route,entry,calls);
      const methods=methodByPlan[url.searchParams.get('planId')]||[];
      return send(route,{ok:true,available:methods.length>0,mode:options.mode||'live',methods});
    }
    if(url.pathname==='/api/billing/checkout') {
      calls.checkout.push(entry);
      if(options.checkout)return options.checkout(route,entry,calls);
      return send(route,{ok:true,orderId:'order_'+entry.body.planId,status:'paid',mode:options.mode||'live'});
    }
    if(url.pathname==='/api/billing/status') {
      calls.status.push(entry);
      if(options.status)return options.status(route,entry,calls);
      const plan=plans.find(p=>p.id===calls.checkout.at(-1)?.body.planId)||plans[0];
      return send(route,{ok:true,canRetry:false,order:{id:url.searchParams.get('orderId'),planName:plan.name,status:'paid',fulfillmentStatus:'fulfilled',mode:'live',totalCents:plan.totalCents,currency:'EUR'}});
    }
    return route.fallback();
  });
  return calls;
}

async function fillBilling(page) {
  await page.getByRole('textbox',{name:'Straat en huisnummer *',exact:true}).fill('Werkplaats 12');
  await page.getByRole('textbox',{name:'Postcode *',exact:true}).fill('7500 AA');
  await page.getByRole('textbox',{name:'Plaats *',exact:true}).fill('Enschede');
}
const submit=page=>page.locator('#checkout-form button[type=submit]');
const toReview=page=>page.getByRole('button',{name:'Verder naar controleren',exact:true}).click();
const toPayment=page=>page.getByRole('button',{name:'Verder naar betalen',exact:true}).click();
const terms=page=>page.locator('input[name="acceptTerms"]');
const recurring=page=>page.locator('input[name="acceptRecurring"]');
async function expectCheckoutBlocked(page) {
  const form=page.locator('#checkout-form');
  // Blocking deliberately removes the form from the accessibility tree. Inspect
  // its retained DOM controls as well as the visible recovery action.
  await expect(form).toBeHidden();
  await expect(form).toHaveAttribute('aria-disabled','true');
  await expect(form.locator('button[type="submit"]')).toBeDisabled();
  await expect(form.locator('input:enabled,select:enabled,textarea:enabled,button:enabled')).toHaveCount(0);
  await expect(page.getByRole('button',{name:'Betaling bevestigen',exact:true})).toHaveCount(0);
  await expect(page.getByRole('link',{name:'Controleer uw bedrijfsomgeving',exact:true})).toBeVisible();
}
async function contextNotice(context,baseURL,value) {
  const other=await context.newPage();
  await other.goto(baseURL+'/privacy/');
  await other.evaluate(notice=>localStorage.setItem('cws.company.changed.r05',JSON.stringify({...notice,at:Date.now()})),value);
  return other;
}

test('R05 payment contract: monthly totals, available method, both consents and pinned identity reach checkout',async({page,baseURL})=>{
  const calls=await fixture(page,baseURL);
  await page.goto('/betalen/');
  await expect(submit(page)).toBeEnabled();
  await expect(page.getByRole('textbox',{name:'Bedrijfsnaam *',exact:true})).toHaveValue('Contract Werkplaats');
  await expect(page.getByRole('textbox',{name:'E-mailadres voor facturatie (optioneel)',exact:true})).toHaveValue('facturen@cws.test');
  await expect(page.locator('[data-summary-period]')).toHaveText('Per maand');
  await expect(page.locator('[data-summary-net]')).toHaveText(/€\s*100,00/);
  await expect(page.locator('[data-summary-tax]')).toHaveText(/€\s*21,00/);
  await expect(page.locator('[data-summary-total]')).toHaveText(/€\s*121,00/);
  await expect(page.locator('[data-recurring-text]')).toHaveText(/^Ik geef toestemming om €\s*121,00 inclusief btw \(€\s*100,00 exclusief btw\) per maand automatisch te betalen voor dit abonnement\.$/);
  await expect(page.locator('input[name=method][value=ideal]')).toBeChecked();
  await fillBilling(page);
  await toReview(page);
  await expect(page.getByRole('heading',{name:'Controleer uw bestelling',exact:true})).toBeVisible();
  await expect(page.locator('[data-checkout-review]')).toContainText('Werkplaats 12');
  expect(calls.checkout).toHaveLength(0);
  await toPayment(page);
  await expect(terms(page)).toBeFocused();
  expect(calls.checkout).toHaveLength(0);
  await terms(page).check();
  await toPayment(page);
  await expect(recurring(page)).toBeFocused();
  expect(calls.checkout).toHaveLength(0);
  await recurring(page).check();
  await toPayment(page);
  await expect(page.getByRole('heading',{name:'Kies hoe u betaalt',exact:true})).toBeVisible();
  await submit(page).click();
  await expect(page.getByRole('heading',{level:1})).toHaveText('Betaling ontvangen');
  expect(calls.checkout).toHaveLength(1);
  expect(calls.checkout[0].body).toMatchObject({
    planId:'month-recurring',method:'ideal',acceptTerms:true,acceptRecurring:true,termsVersion:TERMS,
    billing:{name:'Contract Werkplaats',email:'facturen@cws.test',addressLine:'Werkplaats 12',postalCode:'7500 AA',city:'Enschede',country:'NL',vatId:''}
  });
  expect(calls.checkout[0].body.idempotencyKey).toMatch(/^[a-f0-9-]{36}$/);
  for(const entry of [...calls.methods,...calls.checkout,...calls.status])expect(observedHeaders(entry)).toEqual({company:COMPANY,identity:IDENTITY});
});

test('R05 payment contract: annual and monthly one-off choices show their actual period and need no recurring consent',async({page,baseURL})=>{
  const calls=await fixture(page,baseURL);
  await page.goto('/betalen/?plan=year-oneoff');
  await expect(submit(page)).toBeEnabled();
  await expect(page.locator('[data-summary-period]')).toHaveText('Eén jaar');
  await expect(page.locator('[data-summary-total]')).toHaveText(/€\s*1\.452,00/);
  await expect(page.locator('[data-summary-note]')).toHaveText('U betaalt eenmalig voor één jaar. Er volgt geen automatische verlenging.');
  await expect(recurring(page)).toBeHidden();
  await expect(page.locator('input[name=method][value=wero]')).toBeChecked();
  await page.locator('[name=planChoice][value=month-oneoff]').check();
  await expect(page.locator('input[name=method][value=creditcard]')).toBeChecked();
  await expect(page.locator('input[name=method][value=wero]')).toHaveCount(0);
  await expect(page.locator('[data-summary-period]')).toHaveText('Eén maand');
  await expect(page.locator('[data-summary-total]')).toHaveText(/€\s*211,75/);
  await expect(page.locator('[data-summary-note]')).toHaveText('U betaalt eenmalig voor één maand. Er volgt geen automatische verlenging.');
  await expect(recurring(page)).toBeHidden();
  await fillBilling(page);await toReview(page);await terms(page).check();await toPayment(page);await submit(page).click();
  await expect(page).toHaveURL(/\/betalen\/status\/\?orderId=order_month-oneoff&company=co_ui_contract$/);
  expect(calls.checkout[0].body).toMatchObject({planId:'month-oneoff',method:'creditcard',acceptTerms:true,acceptRecurring:false,termsVersion:TERMS});
});

test('R05 payment contract: stale or unavailable payment methods cannot enable the wrong plan',async({page,baseURL})=>{
  let releaseYear,unavailable=false;
  const calls=await fixture(page,baseURL,{methods:async(route,entry)=>{
    const planId=entry.url.searchParams.get('planId');
    if(unavailable)return send(route,{ok:true,available:false,mode:'live',methods:[]});
    if(planId==='year-oneoff')await new Promise(resolve=>{releaseYear=resolve;});
    return send(route,{ok:true,available:true,mode:'live',methods:methodByPlan[planId]});
  }});
  await page.goto('/betalen/');
  await expect(submit(page)).toBeEnabled();
  const choosePlan=value=>page.locator(`[name=planChoice][value="${value}"]`).check();
  await choosePlan('year-oneoff');
  await expect.poll(()=>Boolean(releaseYear)).toBe(true);
  await expect(submit(page)).toBeDisabled();
  await choosePlan('month-oneoff');
  await expect(page.locator('input[name=method][value=creditcard]')).toBeChecked();
  const staleResponse=page.waitForResponse(response=>new URL(response.url()).pathname==='/api/billing/methods'&&new URL(response.url()).searchParams.get('planId')==='year-oneoff');
  releaseYear();
  await (await staleResponse).finished();
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(resolve)));
  await expect(page.locator('input[name=method][value=wero]')).toHaveCount(0);
  await expect(page.locator('[data-summary-plan]')).toHaveText('Losse maand');
  unavailable=true;
  await choosePlan('month-recurring');
  await expect(page.getByRole('combobox',{name:'Land *',exact:true})).toHaveValue('NL');
  await expect(page.locator('[name="billing-country"] option:not(:disabled)')).toHaveText(['Nederland']);
  await expect(page.locator('[data-payment-help]')).toHaveText('Er is voor deze keuze momenteel geen betaalmethode beschikbaar.');
  await expect(submit(page)).toBeDisabled();
  await expect(page.locator('input[name=method]')).toHaveCount(0);
  expect(calls.checkout).toHaveLength(0);
});

test('R05 payment contract: wildcard entitlement presents only released customer modules',async({page,baseURL})=>{
  const calls=await fixture(page,baseURL);
  await page.goto('/tarieven/');
  await expect(page.locator('[data-plan-limits]')).toHaveText(['Tot 10 accounts per bedrijfsomgeving · 4 modules','Tot 10 accounts per bedrijfsomgeving · 4 modules']);
  await page.goto('/betalen/?plan=month-recurring');
  await expect(page.locator('[data-summary-includes]')).toHaveText('Tot 10 accounts per bedrijfsomgeving · 4 modules');
  await fillBilling(page);await toReview(page);
  await expect(page.locator('[data-checkout-review]')).toContainText('4 modules');
  await expect(page.locator('[data-checkout-review]')).not.toContainText('19 modules');
  expect(calls.checkout).toHaveLength(0);
  await page.goto('/betalen/?plan=month-oneoff');
  await expect(page.locator('[data-summary-includes]')).toHaveText('Tot 5 accounts per bedrijfsomgeving · 2 modules');
});

for(const entry of [
  {fulfillment:'revoked',title:'Toegang ingetrokken',copy:/ingetrokken na een terugbetaling of terugboeking/},
  {fulfillment:'review_required',title:'Betaling ontvangen, controle nodig',copy:/controle door de platformbeheerder/}
])test('R05 payment contract: paid + '+entry.fulfillment+' is terminal and never displayed as activation in progress',async({page,baseURL})=>{
  await page.clock.install();
  const calls=await fixture(page,baseURL,{status:(route,request)=>send(route,{ok:true,canRetry:false,order:{id:request.url.searchParams.get('orderId'),planName:'Werkplaats',status:'paid',fulfillmentStatus:entry.fulfillment,mode:'live',totalCents:12100,currency:'EUR'}})});
  await page.goto('/betalen/status/?orderId=order_terminal');
  await expect(page.getByRole('heading',{level:1})).toHaveText(entry.title);
  await expect(page.locator('[data-status-copy]')).toHaveText(entry.copy);
  await expect(page.locator('[data-payment-status]')).toHaveClass(/error/);
  await expect(page.locator('[data-payment-status]')).not.toHaveClass(/success/);
  await expect(page.locator('[data-payment-status]')).not.toContainText('activering loopt');
  await page.clock.fastForward(20_000);
  expect(calls.status).toHaveLength(1);
  expect(observedHeaders(calls.status[0])).toEqual({company:COMPANY,identity:IDENTITY});
});

test('R05 payment contract: subscription_pending already grants its paid period while renewal is still being set up',async({page,baseURL})=>{
  await page.clock.install();
  const calls=await fixture(page,baseURL,{status:(route,request,seen)=>send(route,{ok:true,canRetry:false,order:{id:request.url.searchParams.get('orderId'),status:'paid',fulfillmentStatus:seen.status.length===1?'subscription_pending':'fulfilled',mode:'live',planName:'Maandabonnement',totalCents:12100,currency:'EUR'}})});
  await page.goto('/betalen/status/?orderId=order_renewal');
  await expect(page.getByRole('heading',{level:1})).toHaveText('Betaling ontvangen, verlenging in behandeling');
  await expect(page.locator('[data-status-copy]')).toHaveText('Uw betaalde periode is actief. De automatische verlenging wordt nog ingesteld.');
  await page.clock.fastForward(5000);
  await expect(page.getByRole('heading',{level:1})).toHaveText('Betaling ontvangen');
  expect(calls.status.length).toBe(2);
});

test('R05 payment contract: provider refresh failure exposes the saved-state limitation and supports manual recovery',async({page,baseURL})=>{
  await page.clock.install();
  const calls=await fixture(page,baseURL,{status:(route,request,seen)=>send(route,{
    ok:true,canRetry:false,
    refreshError:seen.status.length===1?{code:'PAYMENT_PROVIDER_UNAVAILABLE',message:'Provider tijdelijk niet bereikbaar.'}:null,
    order:{id:request.url.searchParams.get('orderId'),status:'paid',fulfillmentStatus:'fulfilled',mode:'live',planName:'Werkplaats',totalCents:12100,currency:'EUR'}
  })});
  await page.goto('/betalen/status/?orderId=order_refresh');
  await expect(page.getByRole('heading',{level:1})).toHaveText('Betaling ontvangen');
  await expect(page.getByRole('alert')).toContainText('Hieronder staat de laatst opgeslagen status.');
  await expect(page.getByRole('alert')).toContainText('Provider tijdelijk niet bereikbaar.');
  await expect(page.getByRole('alert')).not.toContainText('[object Object]');
  await page.clock.fastForward(20_000);
  expect(calls.status).toHaveLength(1);
  const refreshed=page.waitForResponse(response=>new URL(response.url()).pathname==='/api/billing/status');
  await page.getByRole('button',{name:'Opnieuw controleren',exact:true}).click();
  await (await refreshed).finished();
  await expect(page.getByRole('alert')).toBeHidden();
  expect(calls.status).toHaveLength(2);
});

test('R05 payment contract: test payment and pending test renewal never claim a live subscription',async({page,baseURL})=>{
  await page.clock.install();
  const calls=await fixture(page,baseURL,{mode:'test',status:(route,request)=>send(route,{ok:true,canRetry:false,order:{id:request.url.searchParams.get('orderId'),status:'paid',fulfillmentStatus:'test_subscription_pending',mode:'test',planName:'Testpakket',totalCents:12100,currency:'EUR'}})});
  await page.goto('/betalen/status/?orderId=order_test');
  await expect(page.getByRole('heading',{level:1})).toHaveText('Testbetaling ontvangen');
  await expect(page.locator('[data-status-copy]')).toContainText('Hiermee is geen live abonnement geactiveerd.');
  await expect(page.locator('[data-status-copy]')).not.toContainText('Uw betaalde periode is actief.');
  await page.clock.fastForward(20_000);
  expect(calls.status).toHaveLength(1);
});

for(const changed of [
  {label:'company',notice:{companyId:'co_other',email:IDENTITY}},
  {label:'identity',notice:{companyId:COMPANY,email:'another-owner@cws.test'}}
])test('R05 payment contract: a cross-tab '+changed.label+' change blocks new checkout requests',async({page,context,baseURL})=>{
  const calls=await fixture(page,baseURL);
  await page.goto('/betalen/');
  await expect(submit(page)).toBeEnabled();
  const unchanged=await contextNotice(context,baseURL,{companyId:COMPANY,email:IDENTITY});
  await expect(submit(page)).toBeEnabled();
  await unchanged.close();
  const other=await contextNotice(context,baseURL,changed.notice);
  await expect(page.getByRole('alert')).toContainText('andere bedrijfsomgeving of gebruiker');
  await expect(page.getByRole('link',{name:'Controleer uw bedrijfsomgeving',exact:true})).toBeVisible();
  await expectCheckoutBlocked(page);
  expect(calls.checkout).toHaveLength(0);
  await other.close();
});

test('R05 payment contract: a late checkout response cannot navigate after the selected company changes',async({page,context,baseURL})=>{
  let release;
  const calls=await fixture(page,baseURL,{checkout:async route=>{
    await new Promise(resolve=>{release=resolve;});
    return send(route,{ok:true,orderId:'order_stale',mode:'live',status:'paid'});
  }});
  await page.goto('/betalen/');
  await expect(submit(page)).toBeEnabled();
  await fillBilling(page);await toReview(page);await terms(page).check();await recurring(page).check();await toPayment(page);await submit(page).click();
  await expect.poll(()=>Boolean(release)).toBe(true);
  const other=await contextNotice(context,baseURL,{companyId:'co_other',email:IDENTITY});
  await expect(page.getByRole('alert')).toBeVisible();
  const lateResponse=page.waitForResponse(response=>new URL(response.url()).pathname==='/api/billing/checkout');
  release();
  await (await lateResponse).finished();
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(resolve)));
  await expect(page).toHaveURL(/\/betalen\/$/);
  await expectCheckoutBlocked(page);
  expect(calls.checkout).toHaveLength(1);
  expect(calls.status).toHaveLength(0);
  await other.close();
});

test('R05 payment contract: server identity mismatch permanently blocks stale checkout and status controls',async({page,baseURL})=>{
  const calls=await fixture(page,baseURL,{
    checkout:route=>send(route,{ok:false,code:'IDENTITY_CONTEXT_CHANGED',error:'Het ingelogde account is gewijzigd.'},409),
    status:route=>send(route,{ok:false,code:'IDENTITY_CONTEXT_CHANGED',error:'Het ingelogde account is gewijzigd.'},409)
  });
  await page.goto('/betalen/');
  await expect(submit(page)).toBeEnabled();
  await fillBilling(page);await toReview(page);await terms(page).check();await recurring(page).check();await toPayment(page);await submit(page).click();
  await expect(page.getByRole('alert')).toContainText('Het ingelogde account is gewijzigd.');
  await expectCheckoutBlocked(page);
  expect(calls.checkout).toHaveLength(1);
  await page.goto('/betalen/status/?orderId=order_changed');
  await expect(page.getByRole('heading',{level:1})).toHaveText('Controleer uw bedrijfsomgeving');
  await expect(page.getByRole('button',{name:'Opnieuw controleren',exact:true})).toBeHidden();
  expect(observedHeaders(calls.status[0])).toEqual({company:COMPANY,identity:IDENTITY});
});

test('R05 payment contract: status polling stops when another tab selects a different account',async({page,context,baseURL})=>{
  await page.clock.install();
  const calls=await fixture(page,baseURL,{status:(route,request)=>send(route,{ok:true,canRetry:false,order:{id:request.url.searchParams.get('orderId'),status:'pending',fulfillmentStatus:'pending',mode:'live',planName:'Werkplaats',totalCents:12100,currency:'EUR'}})});
  await page.goto('/betalen/status/?orderId=order_waiting');
  await expect(page.getByRole('heading',{level:1})).toHaveText('De betaling is nog in behandeling');
  const other=await contextNotice(context,baseURL,{companyId:COMPANY,email:'another-owner@cws.test'});
  await expect(page.getByRole('heading',{level:1})).toHaveText('Controleer uw bedrijfsomgeving');
  await expect(page.locator('[data-status-details]')).toBeHidden();
  await page.clock.fastForward(20_000);
  expect(calls.status).toHaveLength(1);
  await other.close();
});

test('R05 payment contract: reversing a test payment does not claim that live access was revoked',async({page,baseURL})=>{
  await page.clock.install();
  const calls=await fixture(page,baseURL,{mode:'test',status:(route,request)=>send(route,{ok:true,canRetry:false,order:{id:request.url.searchParams.get('orderId'),status:'paid',fulfillmentStatus:'revoked',mode:'test',planName:'Testpakket',totalCents:12100,currency:'EUR'}})});
  await page.goto('/betalen/status/?orderId=order_test_reversed');
  await expect(page.getByRole('heading',{level:1})).toHaveText('Testbetaling teruggedraaid');
  await expect(page.locator('[data-status-copy]')).toContainText('Dit heeft uw live abonnement en toegang niet gewijzigd.');
  await expect(page.locator('[data-status-copy]')).not.toContainText('De toegang die bij deze betaling hoort is ingetrokken');
  await page.clock.fastForward(20_000);
  expect(calls.status).toHaveLength(1);
});


test('R05 payment contract: portal refreshes paid company state and only offers enabled checkout plans',async({page,baseURL})=>{
  const legacy={...plans[1],id:'legacy-year',name:'Bestaand jaarpakket',enabled:false};
  const calls=await fixture(page,baseURL,{
    plans:[...plans,legacy],
    companies:(route,entry,seen)=>send(route,{ok:true,selectedCompanyId:COMPANY,user:{email:IDENTITY},isPlatformAdmin:false,signupEnabled:true,
      companies:[{id:COMPANY,name:'Contract Werkplaats',contactEmail:'facturen@cws.test',status:seen.status.length?'active':'pending',role:'admin',planKey:'old-plan',billingStatus:'manual',accessUntil:null,settings:{}}]}),
    overview:route=>send(route,{ok:true,companyId:COMPANY,mode:'live',subscription:null,orders:[],invoices:[],billingStatus:'active',accessUntil:'2027-12-01T10:00:00Z',planKey:legacy.id})
  });
  await page.goto('/beheer/?tab=abonnement&orderId=order_fresh');
  await expect(page.getByRole('heading',{name:'Abonnement en facturen',exact:true})).toBeVisible();
  await expect(page.locator('#roleLabel')).toHaveText('Beheerder · Actief');
  const summary=page.locator('.panel').filter({has:page.getByRole('heading',{name:'Je abonnement',exact:true})});
  await expect(summary.locator('dd')).toHaveText(['Bestaand jaarpakket','Actief','1 dec 2027']);
  // Existing access remains readable even when its plan is no longer for sale.
  const retired=page.locator('.plan-card').filter({has:page.getByRole('heading',{name:'Bestaand jaarpakket',exact:true})});
  await expect(retired.getByRole('link',{name:'Pakket kiezen',exact:true})).toHaveCount(0);
  await expect(retired).toContainText('Momenteel niet beschikbaar om af te sluiten.');
  await expect(page.getByRole('link',{name:'Pakket kiezen',exact:true})).toHaveCount(3);
  const oneoff=page.locator('.plan-card').filter({has:page.getByRole('heading',{name:'Losse maand',exact:true})});
  await expect(oneoff).toContainText('Eenmalig vooruitbetalen');
  expect(calls.companies).toHaveLength(2);
});
