import { test, expect } from '@playwright/test';

const plans = [
  {id:'standard-month', name:'CWS Planning maandelijks', interval:'month', amountCents:5900, totalCents:7139},
  {id:'standard-year', name:'CWS Planning jaarlijks', interval:'year', amountCents:59900, totalCents:72479},
].map(plan => ({...plan, enabled:true, paymentType:'recurring', currency:'EUR', seatLimit:5}));
const billing = {name:'Testwerk B.V.', email:'invoice@example.test', addressLine:'Teststraat 4', postalCode:'7600 AA', city:'Borne', country:'NL', vatId:'', registrationId:'12345678'};
const accountEmail = 'beheer@example.test';
const draftId = 'c'.repeat(64);

for(const method of ['code','mail','passkey','google']) test('checkout clears prior session and resumes after '+method,async({page,baseURL})=>{
  const origin=new URL(baseURL).origin;
  const paths=[];
  await page.route('**/cdn-cgi/access/logout**',route=>{
    const url=new URL(route.request().url());
    expect(url.searchParams.get('returnTo')).toBe('https://account.cws-planning.com/account/signed-out?product=planning');
    paths.push('logout');
    return route.fulfill({status:302,headers:{location:origin+'/inloggen/'}});
  });
  await page.route('https://account.cws-planning.com/account/start**',route=>{
    const u=new URL(route.request().url());
    expect(u.searchParams.get('method')).toBe(method);
    expect(u.searchParams.get('lang')).toBe('nl');
    expect([...u.searchParams.keys()].sort()).toEqual(['lang','method','site','state']);
    expect(u.href).not.toContain(draftId);
    paths.push(method);
    return route.fulfill({status:302,headers:{location:origin+'/inloggen/?resume='+u.searchParams.get('state')}});
  });
  await page.route('**/beheer/**',route=>route.fulfill({body:'Verified'}));
  await page.goto('/inloggen/#cws-order?draft='+draftId+'&plan=standard-year&lang=nl');
  await expect(page.locator('[data-login-method]')).toHaveText(['Inloggen met passkey','Inloggen met wachtwoord','Inloggen met Google','Inloggen met e-mailcode']);
  await page.locator('[data-login-method="'+method+'"]').click();
  await expect(page).toHaveURL(origin+'/beheer/?start=1&plan=standard-year&draft='+draftId+'&lang=nl');
  expect(paths).toEqual(['logout',method]);
});

async function checkoutFixture(page,baseURL) {
  const origin = new URL(baseURL).origin;
  const app = 'https://test-checkout.invalid';
  const calls = [];
  await page.context().route('**/*',route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
  await page.route('https://pay.ideal.nl/fixture',r=>r.fulfill({body:'iDEAL'}));
  await page.route('https://www.mollie.com/checkout/fixture',r=>r.fulfill({body:'Mollie'}));
  await page.route(app + '/beheer/**',route => route.fulfill({contentType:'text/html',body:'<p>Identiteit bevestigen</p>'}));
  await page.route('**/betalen/**',async route => {
    const url = new URL(route.request().url());
    if (url.searchParams.has('company') || url.pathname.endsWith('/status/')) return route.fallback();
    const response = await route.fetch();
    await route.fulfill({response,body:(await response.text()).replace(/(<script type="application\/json" id="cws-public-config">)([^<]+)/, (_,start,value)=>start+JSON.stringify({...JSON.parse(value),appOrigin:app,publicOrigin:origin}))});
  });
  await page.route('**/api/**',route => {
    const req = route.request(), path = new URL(req.url()).pathname;
    calls.push({path,body:req.postDataJSON()});
    const send = data => route.fulfill({json:{ok:true,...data}});
    if (path === '/api/billing/catalog') return send({plans,mode:'live',termsVersion:'test-terms',orderIntakeAvailable:true,checkoutAvailable:true});
    if (path === '/api/billing/draft') return send(req.postDataJSON().action==='receipt'?{status:'paid',companyId:'co_pay_1'}:{checkoutUrl:req.postDataJSON().method==='ideal'?'https://pay.ideal.nl/fixture':'https://www.mollie.com/checkout/fixture'});
    if (path === '/api/companies') return send({user:{email:accountEmail},selectedCompanyId:'company-1',companies:[{id:'company-1',name:billing.name,role:'admin',status:'pending'}]});
    if (path === '/api/billing/draft-details') return send({planId:'standard-year',billing,method:'creditcard'});
    if (path === '/api/billing/methods') return send({available:true,methods:[{id:'ideal'},{id:'creditcard'}]});
    if (path === '/api/billing/checkout') return send({orderId:'test-order'});
    return route.fallback();
  });
  return {calls,app};
}

test('public order reaches Mollie before sign-in and offers setup only after payment',async({page,baseURL})=>{
  const {calls,app} = await checkoutFixture(page,baseURL);
  await page.goto('/betalen/?plan=standard-month');
  await expect(page.getByRole('radio',{name:/Per maand/})).toBeChecked();
  await page.getByRole('radio',{name:/Per jaar/}).check();
  await page.locator('[data-checkout-next="0"]').click();
  await expect(page.locator('[data-checkout-stage="0"]')).toBeVisible();
  await page.locator('[name=accountEmail]').fill(accountEmail);
  for(const [key,value] of Object.entries(billing)) if(key!=='country' && value) await page.locator('[name=billing-'+key+']').fill(value);
  await page.locator('[data-checkout-next="0"]').click();
  await expect(page.locator('[data-checkout-review]')).toContainText('724,79');
  await expect(page.locator('[data-checkout-review]')).toContainText(billing.email);
  await expect(page.locator('[data-checkout-review]')).toContainText(accountEmail);
  await expect(page.locator('[name=acceptTerms]')).not.toBeChecked();
  await expect(page.getByRole('link',{name:'Voorwaarden',exact:true})).toHaveAttribute('target','_blank');
  await page.locator('[data-checkout-next="1"]').click();
  await expect(page.locator('[name=acceptTerms]')).toBeFocused();
  await page.locator('[name=acceptTerms]').check();
  await page.locator('[name=acceptRecurring]').check();
  expect(calls.map(call=>call.path)).toEqual(['/api/billing/catalog']);
  await page.getByRole('button',{name:'Verder naar betaalkeuze'}).click();
  await expect(page).toHaveURL(/\/betalen\//);
  await page.locator('[name=method][value=creditcard]').check();
  expect(calls.some(c=>c.path.endsWith('/draft'))).toBe(false);
  await page.getByRole('button',{name:'Bestellen en betalen'}).click();
  await expect(page).toHaveURL('https://www.mollie.com/checkout/fixture');
  const submitted=calls.find(c=>c.path.endsWith('/draft')).body;
  expect(submitted).toMatchObject({action:'pay',planId:'standard-year',accountEmail,billing,method:'creditcard',acceptTerms:true,acceptRecurring:true,totalCents:72479});
  expect(calls.some(c=>c.path==='/api/companies')).toBe(false);
  await page.goto('/betalen/#receipt='+submitted.receipt);
  await expect(page.getByRole('link',{name:'Inloggen en bedrijf instellen'})).toHaveAttribute('href',/instellingen/);

  // Continue in the authorized app with the result of identity and company selection.
  await page.goto('/betalen/?'+new URLSearchParams({plan:'standard-year',company:'company-1',draft:draftId}));
  await expect(page.locator('[data-checkout-stage="1"]')).toBeVisible();
  await expect(page.locator('[data-checkout-review]')).toContainText(billing.addressLine);
  await page.locator('[data-checkout-next="1"]').click();
  await expect(page.locator('[data-checkout-stage="1"]')).toBeVisible();
  expect(calls.filter(call=>call.path==='/api/billing/checkout')).toHaveLength(0);
  await page.locator('[name=acceptTerms]').check();
  await page.locator('[name=acceptRecurring]').check();
  await page.locator('[data-checkout-next="1"]').click();
  await page.getByRole('button',{name:'Betaling bevestigen'}).click();
  await expect(page).toHaveURL(/\/betalen\/status\/\?orderId=test-order/);
  expect(calls.filter(call=>call.path==='/api/billing/checkout').map(call=>call.body)).toEqual([expect.objectContaining({planId:'standard-year',billing,draftId,method:'creditcard',acceptRecurring:true,acceptTerms:true})]);
});

test('generic checkout asks for an explicit period and handles a closed catalog on the public site',async({page,baseURL})=>{
  const {calls} = await checkoutFixture(page,baseURL);
  await page.goto('/betalen/');
  await expect(page.getByRole('radio',{name:/Per maand/})).not.toBeChecked();
  await expect(page.getByRole('radio',{name:/Per jaar/})).not.toBeChecked();
  await page.route('**/api/billing/catalog',route=>route.fulfill({json:{ok:true,plans,termsVersion:'test',checkoutAvailable:false,orderIntakeAvailable:false}}));
  await page.reload();
  await expect(page.locator('[data-checkout-message] a')).toHaveText('Vraag informatie aan');
  await expect(page.locator('[data-checkout-content]')).toBeHidden();
  expect(calls.some(call=>call.path==='/api/companies')).toBe(false);
});

test('lost company selection preserves the draft and completed orders reopen their status',async({page,baseURL})=>{
  const {calls} = await checkoutFixture(page,baseURL);
  await page.route('**/api/companies',route=>route.fulfill({json:{ok:true,user:{email:accountEmail},selectedCompanyId:null,companies:[]}}));
  await page.goto('/betalen/?'+new URLSearchParams({plan:'standard-year',company:'company-1',draft:draftId}));
  const choice = new URL(await page.locator('[data-checkout-message] a').getAttribute('href'),baseURL);
  expect(choice.pathname).toBe('/beheer/');
  expect(choice.searchParams.get('draft')).toBe(draftId);
  expect(choice.searchParams.get('plan')).toBe('standard-year');
  await page.unroute('**/api/companies');
  await page.route('**/api/billing/draft-details',route=>route.fulfill({json:{ok:true,companyId:'company-1',orderId:'existing-order'}}));
  await page.reload();
  await expect(page).toHaveURL(/\/betalen\/status\/\?orderId=existing-order&company=company-1/);
  expect(calls.some(call=>call.path==='/api/billing/checkout')).toBe(false);
});

for (const [lang,label] of [['nl','E-mailadres voor facturatie (optioneel)'], ['en','Billing email address (optional)'], ['de','E-Mail-Adresse für Rechnungen (optional)']]) {
  test('public checkout ' + lang + ' requires access email but allows blank invoice email, VAT and company number',async({page,baseURL})=>{
    const {calls,app}=await checkoutFixture(page,baseURL);
    await page.goto('/betalen/?plan=standard-month&lang='+lang);
    const invoice=page.locator('[name="billing-email"]');
    await expect(invoice).toHaveAccessibleName(label);
    const data={...billing,registrationId:'',vatId:'',email:''};
    for (const [key,value] of Object.entries(data)) {
      if(key!=='country' && value) await page.locator('[name="billing-'+key+'"]').fill(value);
    }
    const next=page.locator('[data-checkout-next="0"]');
    const account=page.locator('[name=accountEmail]');
    await next.click();
    await expect(account).toBeFocused();
    await account.fill(accountEmail);
    await invoice.fill('wrong-address');
    await next.click();
    await expect(invoice).toBeFocused();
    await invoice.fill('');
    await next.click();
    await expect(page.locator('[data-checkout-review] .review-block').nth(1)).toContainText(accountEmail);
    await page.locator('[name=acceptTerms]').check();
    await page.locator('[name=acceptRecurring]').check();
    await page.locator('[data-checkout-next="1"]').click();
    await expect(page.locator('[name=method][value=ideal]')).toBeChecked();
    await page.locator('button[type=submit]').last().click();
    await expect(page).toHaveURL('https://pay.ideal.nl/fixture');
    expect(calls.filter(call=>call.path==='/api/billing/draft').map(call=>call.body)).toMatchObject([{action:'pay',planId:'standard-month',accountEmail,billing:data,method:'ideal',acceptTerms:true,termsVersion:'test-terms'}]);
    expect(calls.some(call=>call.path==='/api/billing/checkout')).toBe(false);
  });
}
