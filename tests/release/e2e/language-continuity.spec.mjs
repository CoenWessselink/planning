import {test,expect} from '@playwright/test';

// Real local company/profile API and actual browser storage events. No identity
// provider, remote database, live payment or email is used by these checks.
const email='local-admin@cws.test';
const billing={name:'Opslaan & Projecten <klant>',email,addressLine:'Werkstraat 3',postalCode:'7600 AA',city:'Borne',country:'DE',vatId:'',registrationId:''};
test.beforeEach(async({context,baseURL})=>{
  const origin=new URL(baseURL).origin;
  expect(['127.0.0.1','localhost','[::1]']).toContain(new URL(baseURL).hostname);
  await context.route('**/*',route=>new URL(route.request().url()).origin===origin?route.continue():route.abort('blockedbyclient'));
});
async function companyContext(context,baseURL){
  const headers={Origin:new URL(baseURL).origin,'X-CWS-Local-User-Email':email};
  const response=await context.request.post('/api/platform',{headers,data:{name:'Opslaan',contactEmail:email,ownerEmail:email,status:'active'}});
  expect(response.status(),await response.text()).toBe(201);
  const company=(await response.json()).company;
  const selected=await context.request.post('/api/companies',{headers,data:{action:'select',companyId:company.id}});
  expect(selected.ok(),await selected.text()).toBe(true);
  return {company,headers:{...headers,'X-CWS-Identity':email,'X-CWS-Company':company.id}};
}
async function openPortal(page,company,language='de',tab='abonnement'){
  await page.goto(`/beheer/?tab=${tab}&companyId=${company.id}&lang=${language}`);
  await expect(page.locator('#portalMain .loading-panel')).toHaveCount(0);
  await expect(page.locator('#portalMain h1')).toBeVisible();
  await expect(page.locator('#portalMain [data-action=retry]')).toHaveCount(0);
}
async function sourceTab(context,language){
  const source=await context.newPage();
  await source.goto(`/website/?lang=${language}`);
  await expect(source.locator('[data-cws-language]')).toHaveValue(language);
  return source;
}
async function fillBilling(page,name=billing.name){
  const fields={billingName:name,billingEmail:billing.email,billingAddress:billing.addressLine,billingPostalCode:billing.postalCode,billingCity:billing.city};
  for(const [key,value]of Object.entries(fields))await page.locator(`[name="${key}"]`).fill(value);
  await page.locator('[name=billingCountry]').selectOption(billing.country);
}
async function saveBilling(page){
  const saved=page.waitForResponse(response=>new URL(response.url()).pathname==='/api/billing/profile'&&response.request().method()==='PUT');
  await page.locator('#billingProfileForm button[type=submit]').click();
  expect((await saved).ok()).toBe(true);
  await expect(page.locator('#billingProfileForm')).not.toHaveAttribute('aria-busy','true');
}

test('a clean portal follows another tab by reloading all dynamic labels together',async({page,context,baseURL})=>{
  const {company}=await companyContext(context,baseURL);
  await openPortal(page,company);
  await expect(page.locator('#portalMain h1')).toHaveText('Abonnement und Rechnungen');
  const marker=await page.evaluate(()=>(window.__languageDocumentMarker=crypto.randomUUID()));
  const source=await sourceTab(context,'de');
  await source.locator('[data-cws-language]').selectOption('en');
  await expect(page.locator('#portalMain h1')).toHaveText('Subscription and invoices');
  await expect(page.locator('[for=field-billingName]')).toHaveText('Billing name');
  await expect(page.locator('html')).toHaveAttribute('lang','en');
  await expect(page.locator('[data-cws-language]')).toHaveValue('en');
  await expect(page).toHaveURL(/lang=en/);
  expect(await page.evaluate(()=>window.__languageDocumentMarker)).not.toBe(marker);
  await expect(page.locator('#companyLabel')).toHaveText('Opslaan');
});

test('saved billing details release the language guard and remain persisted after reload',async({page,context,baseURL})=>{
  const {company,headers}=await companyContext(context,baseURL);
  await openPortal(page,company);
  await fillBilling(page);
  await page.locator('[name=billingEmail]').fill('');
  await saveBilling(page);
  await page.locator('[data-cws-language]').selectOption('en');
  await expect(page.locator('[name=billingEmail]')).toHaveValue(email);
  await expect(page.locator('#portalMain h1')).toHaveText('Subscription and invoices');
  await expect(page.locator('[name=billingName]')).toHaveValue(billing.name);
  await expect(page.locator('[name=billingCountry]')).toHaveValue('DE');
  const saved=await context.request.get('/api/billing/profile',{headers});
  expect(saved.ok()).toBe(true);
  expect((await saved.json()).billing).toMatchObject(billing);
});

test('saved company settings release the same language guard without losing customer text',async({page,context,baseURL})=>{
  const {company,headers}=await companyContext(context,baseURL);
  await openPortal(page,company,'de','instellingen');
  await page.locator('#settingsForm [name=displayName]').fill(billing.name);
  await page.locator('#settingsForm button[type=submit]').click();
  await expect(page.locator('#portalToast')).toHaveText('Unternehmensdaten gespeichert.');
  await page.locator('[data-cws-language]').selectOption('en');
  await expect(page.locator('html')).toHaveAttribute('lang','en');
  await expect(page.locator('#settingsForm [name=displayName]')).toHaveValue(billing.name);
  const saved=await context.request.get('/api/company',{headers});
  expect(saved.ok()).toBe(true);
  expect((await saved.json()).company.settings.displayName).toBe(billing.name);
});

test('an unsaved country changed to the first option blocks cross-tab changes without partial translation',async({page,context,baseURL})=>{
  const {company,headers}=await companyContext(context,baseURL);
  const saved=await context.request.put('/api/billing/profile',{headers,data:{billing}});
  expect(saved.ok(),await saved.text()).toBe(true);
  await openPortal(page,company);
  const marker=await page.evaluate(()=>(window.__languageDocumentMarker=crypto.randomUUID()));
  await page.locator('[name=billingCountry]').selectOption('NL');
  const source=await sourceTab(context,'de');
  await source.locator('[data-cws-language]').selectOption('en');
  await expect(page.locator('#portalToast')).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('lang','de');
  await expect(page.locator('[data-cws-language]')).toHaveValue('de');
  await expect(page.locator('#portalMain h1')).toHaveText('Abonnement und Rechnungen');
  await expect(page.locator('[for=field-billingName]')).toHaveText('Rechnungsname');
  await expect(page.locator('[name=billingCountry]')).toHaveValue('NL');
  expect(await page.evaluate(()=>window.__languageDocumentMarker)).toBe(marker);
  await expect(page).toHaveURL(/lang=de/);
  // Reverting the unsaved selection makes a later shared language safe.
  await page.locator('[name=billingCountry]').selectOption('DE');
  await source.locator('[data-cws-language]').selectOption('nl');
  await expect(page.locator('#portalMain h1')).toHaveText('Abonnement en facturen');
  await expect(page.locator('[name=billingCountry]')).toHaveValue('DE');
});

test('edits made during billing save remain dirty after the submitted snapshot succeeds',async({page,context,baseURL})=>{
  const {company}=await companyContext(context,baseURL);
  await openPortal(page,company,'nl');
  await fillBilling(page,'Submitted company');
  let release,received;
  const held=new Promise(resolve=>{release=resolve;}),seen=new Promise(resolve=>{received=resolve;});
  await page.route('**/api/billing/profile',async route=>{
    if(route.request().method()!=='PUT')return route.continue();
    const response=await route.fetch();received();await held;await route.fulfill({response});
  });
  await page.locator('#billingProfileForm button[type=submit]').click();
  await seen;
  await page.locator('[name=billingName]').fill('Still unsaved after request');
  const source=await sourceTab(context,'nl');
  await source.locator('[data-cws-language]').selectOption('en');
  await expect(page.locator('#portalToast')).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('lang','nl');
  release();
  await expect(page.locator('#billingProfileForm')).not.toHaveAttribute('aria-busy','true');
  await page.locator('[data-cws-language]').selectOption('de');
  await expect(page.locator('[data-cws-language]')).toHaveValue('nl');
  await expect(page.locator('[name=billingName]')).toHaveValue('Still unsaved after request');
  await page.unroute('**/api/billing/profile');
  await saveBilling(page);
  await page.locator('[data-cws-language]').selectOption('de');
  await expect(page.locator('#portalMain h1')).toHaveText('Abonnement und Rechnungen');
  await expect(page.locator('[name=billingName]')).toHaveValue('Still unsaved after request');
});

test('a rejected profile save does not clear unsaved input or allow a language reload',async({page,context,baseURL})=>{
  const {company}=await companyContext(context,baseURL);
  await openPortal(page,company,'nl');
  await fillBilling(page,'Unconfirmed company');
  await page.route('**/api/billing/profile',route=>route.request().method()==='PUT'?route.fulfill({status:503,contentType:'application/json',body:JSON.stringify({error:'Local save unavailable'})}):route.continue());
  await page.locator('#billingProfileForm button[type=submit]').click();
  await expect(page.locator('#portalToast')).toHaveText('Local save unavailable');
  await page.locator('[data-cws-language]').selectOption('de');
  await expect(page.locator('[data-cws-language]')).toHaveValue('nl');
  await expect(page.locator('[name=billingName]')).toHaveValue('Unconfirmed company');
  await expect(page.locator('html')).toHaveAttribute('lang','nl');
});

test('an open app project form and its iframe stay intact when another tab changes language',async({page,context,baseURL})=>{
  await companyContext(context,baseURL);
  await page.goto('/index.html?app=projecten&lang=nl');
  await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');
  await expect(page.locator('#appFrame')).toHaveAttribute('data-loaded-app','projecten');
  const frame=page.frameLocator('#appFrame');
  await frame.locator('#newProject').click();
  await frame.locator('#npName').fill('Opslaan & Projecten <klant>');
  const source=await sourceTab(context,'nl');
  await source.locator('[data-cws-language]').selectOption('de');
  await expect(page.getByText('Sla het geopende formulier op of sluit het voordat u de taal wijzigt.',{exact:true})).toBeVisible();
  await expect(page.locator('[data-cws-language]')).toHaveValue('nl');
  await expect(page.locator('html')).toHaveAttribute('lang','nl');
  await expect(frame.locator('html')).toHaveAttribute('lang','nl');
  await expect(frame.locator('#npName')).toHaveValue('Opslaan & Projecten <klant>');
  await expect(frame.locator('#npBackdrop')).toBeVisible();
  await expect(page.locator('#moduleTitle')).toHaveText('Projecten');
  await frame.locator('#npCancel').click();
  await source.locator('[data-cws-language]').selectOption('en');
  await expect(page.locator('#moduleTitle')).toHaveText('Projects');
  await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');
  await expect(page.frameLocator('#appFrame').locator('html')).toHaveAttribute('lang','en');
});

test('a changed public contact select is preserved when a different tab chooses another language',async({page,context})=>{
  await page.goto('/contact/?lang=nl');
  await page.locator('#interest').selectOption('ondersteuning');
  const source=await sourceTab(context,'nl');
  await source.locator('[data-cws-language]').selectOption('de');
  await expect(page.locator('#contact-form .form-status')).toBeVisible();
  await expect(page.locator('#contact-form .form-status')).toContainText('Sla uw wijzigingen op');
  await expect(page.locator('html')).toHaveAttribute('lang','nl');
  await expect(page.locator('[data-cws-language]')).toHaveValue('nl');
  await expect(page.locator('#interest')).toHaveValue('ondersteuning');
});
