import { test, expect } from '@playwright/test';

// Browser flow contracts on the local test server. API/provider responses are
// fixtures; signed identity, empty provisioning and live fulfillment are tested
// separately in customer-onboarding-access.test.mjs. No external payment runs.
const EMAIL = 'customer-onboarding@cws.test';
const COMPANY = 'co_customer_onboarding';
const ORDER = 'order_customer_onboarding';
const TERMS = 'cws-b2b-2026-12-03';
const plans = [
  { id: 'maand', name: 'CWS Planning maandelijks', interval: 'month', amountCents: 5900, totalCents: 7139 },
  { id: 'jaar', name: 'CWS Planning jaarlijks', interval: 'year', amountCents: 59900, totalCents: 72479 },
].map(plan => ({ ...plan, paymentType: 'recurring', currency: 'EUR', taxRateBps: 2100, seatLimit: 5, moduleIds: ['*'], enabled: true }));
const profile = { name: 'Klantreis Werkplaats', email: 'facturen@cws.test', addressLine: 'Werkstraat 12', postalCode: '7600 AA', city: 'Borne', country: 'NL', vatId: 'NL123456789B01', registrationId: '12345678' };
const company = (id = COMPANY, extra = {}) => ({ id, name: 'Klantreis Werkplaats', contactEmail: EMAIL, role: 'admin', status: 'pending', settings: {}, trial: { enabled: false }, accessUntil: null, ...extra });
const send = (route, body, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
const card = (page, name) => page.locator('.company-card').filter({ has: page.getByRole('heading', { name, exact: true }) });

test.beforeEach(async ({ context, baseURL }) => {
  const origin = new URL(baseURL).origin;
  expect(['127.0.0.1', 'localhost', '[::1]']).toContain(new URL(baseURL).hostname);
  await context.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort('blockedbyclient'));
});

async function fixture(page, options = {}) {
  const state = {
    companies: options.companies || [], selected: options.selected ?? options.companies?.[0]?.id ?? null,
    phase: options.phase || 'open', mode: options.mode || 'live', fulfillment: options.fulfillment || 'fulfilled',
    checkout: [], create: [], select: [], status: [], companyReads: [], methods: [], unexpected: [],
    afterPaid: options.afterPaid, failAccessRead: false,
  };
  await page.route('**/api/**', async route => {
    const request = route.request(), url = new URL(request.url());
    const body = request.method() === 'POST' ? request.postDataJSON() : null;
    const entry = { body, headers: request.headers(), url: url.pathname + url.search };
    if (url.pathname === '/api/companies') {
      if (body?.action === 'create') {
        state.create.push(entry);
        const created = company(COMPANY, { name: body.name, contactEmail: body.contactEmail });
        state.companies.push(created); state.selected = created.id;
        return send(route, { ok: true, company: created, selectedCompanyId: created.id }, 201);
      }
      if (body?.action === 'select') {
        state.select.push(entry);
        const selected = state.companies.find(item => item.id === body.companyId);
        if (!selected) return send(route, { ok: false, code: 'COMPANY_FORBIDDEN', error: 'Geen toegang.' }, 403);
        state.selected = selected.id;
        return send(route, { ok: true, company: selected, selectedCompanyId: selected.id });
      }
      state.companyReads.push(entry);
      if (state.failAccessRead) return send(route, { ok: false, error: 'Tijdelijk niet beschikbaar.' }, 503);
      return send(route, { ok: true, user: { email: EMAIL }, signupEnabled: true, isPlatformAdmin: options.platform === true, selectedCompanyId: state.selected, companies: state.companies });
    }
    if (url.pathname === '/api/company') return send(route, { ok: true, company: state.companies.find(item => item.id === state.selected), user: { email: EMAIL, role: 'admin' }, users: [] });
    if (url.pathname === '/api/billing/catalog') return send(route, { ok: true, mode: state.mode, checkoutAvailable: true, plans, termsVersion: TERMS });
    if (url.pathname === '/api/billing/profile') return send(route, { ok: true, billing: options.profile ?? profile });
    if (url.pathname === '/api/billing/methods') { state.methods.push(entry); return send(route, { ok: true, available: true, mode: state.mode, methods: [{ id: 'ideal', name: 'iDEAL' }] }); }
    if (url.pathname === '/api/billing/checkout') {
      state.checkout.push(entry);
      if (options.resume) state.phase = 'open';
      return send(route, { ok: true, orderId: ORDER, mode: state.mode });
    }
    if (url.pathname === '/api/billing/status') {
      state.status.push(entry);
      if (state.phase === 'paid' && state.afterPaid) state.afterPaid(state);
      const selectedPlan = plans.find(plan => plan.id === state.checkout.at(-1)?.body.planId) || plans[1];
      return send(route, { ok: true, canRetry: state.phase === 'canceled', order: {
        id: ORDER, companyId: state.selected, planId: selectedPlan.id, planName: selectedPlan.name, plan: selectedPlan,
        billing: options.resumeBilling || profile, method: 'ideal', mode: state.mode, status: state.phase,
        fulfillmentStatus: state.phase === 'paid' ? state.fulfillment : 'pending', resumable: state.phase === 'canceled',
        amountCents: selectedPlan.amountCents, totalCents: selectedPlan.totalCents, currency: 'EUR', termsVersion: TERMS,
      } });
    }
    if (url.pathname === '/api/billing/overview') return send(route, { ok: true, mode: state.mode, orders: [], invoices: [], subscription: null });
    state.unexpected.push(entry); return send(route, { ok: false, error: 'Unexpected local fixture request.' }, 501);
  });
  return state;
}

async function completeCheckout(page) {
  await page.getByRole('button', { name: 'Verder naar controleren', exact: true }).click();
  await expect(page.locator('[data-checkout-review]')).toContainText('Maximaal 5 accounts');
  await page.locator('[name=acceptTerms]').check();
  await page.locator('[name=acceptRecurring]').check();
  await page.getByRole('button', { name: 'Verder naar betalen', exact: true }).click();
  await page.getByRole('button', { name: 'Betaling bevestigen', exact: true }).click();
}
async function noOverflow(page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
}

for (const [planId, width] of [['jaar', 1440], ['maand', 390]]) {
  test(`customer journey ${planId} at ${width}px: price choice survives signup and explicit checkout through paid access`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width, height: 900 });
    const state = await fixture(page, { afterPaid: current => { Object.assign(current.companies[0], { status: 'active', accessUntil: new Date(Date.now() + 86400000).toISOString() }); } });
    await page.goto('/tarieven/');
    await page.locator(`[data-plan-interval="${planId === 'jaar' ? 'year' : 'month'}"] [data-plan-action]`).click();
    await expect(page.locator('#checkout-form')).toBeAttached();
    await page.getByRole('link', {name:'Naar bedrijfskeuze'}).click();
    await expect(page.locator('#dialogTitle')).toHaveText('Je bedrijfsomgeving aanmaken');
    await page.locator('#field-name').fill('Klantreis Werkplaats');
    await page.locator('#field-displayName').fill('Testbeheerder');
    await page.locator('#dialogSubmit').click();
    await expect(page.locator('#dialogBody')).toContainText('Je geverifieerde account wordt beheerder');
    await page.reload();
    await expect(page.locator('#dialogBody')).toContainText('Je geverifieerde account wordt beheerder');
    expect(new URL(page.url()).searchParams.get('purchasePlan')).toBe(planId);
    await page.locator('#dialogSubmit').click();
    await expect(page.locator('#dialogBody')).toContainText('Je gekozen pakket gaat mee');
    expect(state.create).toHaveLength(0);
    await page.locator('#dialogSubmit').click();
    await expect(page.locator('#dialogSubmit')).toHaveText('Verder naar factuurgegevens');
    expect(state.create).toHaveLength(1);
    expect(state.companies[0].status).toBe('pending');
    await page.locator('#dialogSubmit').click();
    await expect(page).toHaveURL(new RegExp(`/betalen/\\?plan=${planId}&company=${COMPANY}$`));
    await expect(page.locator('[name=planId]')).toHaveValue(planId);
    await expect(page.locator('[name="billing-registrationId"]')).toHaveValue(profile.registrationId);
    await noOverflow(page);
    await page.screenshot({ path: testInfo.outputPath(`checkout-${width}.png`), fullPage: true });
    await completeCheckout(page);
    await expect(page).toHaveURL(new RegExp(`/betalen/status/\\?orderId=${ORDER}&company=${COMPANY}$`));
    await expect(page.locator('[data-status-title]')).toHaveText('De betaling is nog in behandeling');
    expect(state.checkout).toHaveLength(1);
    expect(state.checkout[0]).toMatchObject({ body: { planId, acceptTerms: true, acceptRecurring: true, termsVersion: TERMS, billing: profile }, headers: { 'x-cws-company': COMPANY, 'x-cws-identity': EMAIL } });
    state.phase = 'paid';
    await page.getByRole('button', { name: 'Opnieuw controleren', exact: true }).click();
    await expect(page.getByRole('link', { name: 'Open mijn planning', exact: true })).toHaveAttribute('href', /\/app\/$/);
    expect(state.companyReads.length).toBeGreaterThan(3);
    await noOverflow(page);
    await page.screenshot({ path: testInfo.outputPath(`payment-complete-${width}.png`), fullPage: true });
    expect(state.unexpected).toEqual([]);
  });
}

test('existing memberships require a deliberate company choice and never automatically create a second company', async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const state = await fixture(page, { companies: [company('co_old', { name: 'Bestaand bedrijf', status: 'active' }), company('co_next', { name: 'Nieuw wachtend bedrijf' }), company('co_reader', { name: 'Alleen lezen', role: 'viewer', status: 'active' })], platform: true });
  await page.goto('/beheer/?start=1&plan=jaar');
  await expect(page.getByRole('heading', { name: 'Jouw bedrijven', exact: true })).toBeVisible();
  await expect(page.locator('#portalDialog')).not.toBeVisible();
  await expect(card(page, 'Alleen lezen').getByRole('button', { name: 'Verder met dit bedrijf', exact: true })).toHaveCount(0);
  expect(state.create).toHaveLength(0); expect(state.select).toHaveLength(0);
  await noOverflow(page);
  await page.screenshot({ path: testInfo.outputPath('company-choice-mobile.png'), fullPage: true });
  await page.getByRole('button', { name: 'Nieuw bedrijf aanmaken', exact: true }).click();
  await expect(page.locator('#dialogTitle')).toHaveText('Je bedrijfsomgeving aanmaken');
  await page.getByRole('button', { name: 'Annuleren', exact: true }).click();
  await card(page, 'Nieuw wachtend bedrijf').getByRole('button', { name: 'Verder met dit bedrijf', exact: true }).click();
  await expect(page).toHaveURL(/\/betalen\/\?plan=jaar&company=co_next$/);
  await expect(page.locator('[data-checkout-company]')).toHaveText('Nieuw wachtend bedrijf');
  expect(state.create).toHaveLength(0); expect(state.select).toHaveLength(1);
  expect(state.select[0].body).toEqual({ action: 'select', companyId: 'co_next' });
});

test('a verified purchase with one current company continues directly to checkout without selecting or creating another company', async ({ page }) => {
  const state = await fixture(page, { companies: [company()] });
  await page.goto('/beheer/?start=1&plan=jaar');
  await expect(page).toHaveURL(new RegExp(`/betalen/\\?plan=jaar&company=${COMPANY}$`));
  await expect(page.locator('[name=planId]')).toHaveValue('jaar');
  await expect(page.locator('[data-checkout-company]')).toHaveText('Klantreis Werkplaats');
  expect(state.create).toHaveLength(0);
  expect(state.select).toHaveLength(0);
  expect(state.checkout).toHaveLength(0);
});

test('signup without a prior package still reaches checkout for the known current company', async ({ page }) => {
  const state = await fixture(page, { companies: [company()] });
  await page.goto('/beheer/?start=1');
  await expect(page).toHaveURL(new RegExp(`/betalen/\\?company=${COMPANY}$`));
  await expect(page.locator('#checkout-form')).toBeVisible();
  expect(state.create).toHaveLength(0);
  expect(state.select).toHaveLength(0);
  expect(state.checkout).toHaveLength(0);
});

test('return company is verified before reading an order and selection occurs only after an explicit click', async ({ page }) => {
  const state = await fixture(page, { companies: [company('co_old', { name: 'Huidig bedrijf' }), company('co_next', { name: 'Betaald bedrijf' })] });
  await page.goto(`/betalen/status/?orderId=${ORDER}&company=co_next`);
  await expect(page.getByRole('link', { name: 'Verder met Betaald bedrijf', exact: true })).toBeVisible();
  expect(state.status).toHaveLength(0); expect(state.select).toHaveLength(0);
  await page.getByRole('link', { name: 'Verder met Betaald bedrijf', exact: true }).click();
  await expect(page.locator('[data-status-title]')).toHaveText('De betaling is nog in behandeling');
  expect(state.select).toHaveLength(1);
  expect(state.status[0].headers).toMatchObject({ 'x-cws-company': 'co_next', 'x-cws-identity': EMAIL });
});

test('foreign and nonadmin return companies cannot be selected, even by a platform admin', async ({ page }) => {
  const state = await fixture(page, { companies: [company(), company('co_reader', { role: 'viewer' })], platform: true });
  for (const id of ['co_foreign', 'co_reader']) {
    await page.goto(`/betalen/status/?orderId=${ORDER}&company=${id}`);
    await expect(page.locator('[data-status-copy]')).toContainText('niet bij een bedrijfsomgeving die u als beheerder mag gebruiken');
    await expect(page.getByRole('link', { name: 'Bedrijfsomgevingen bekijken', exact: true })).toHaveAttribute('href', /\/beheer\/\?tab=bedrijven$/);
  }
  expect(state.select).toHaveLength(0); expect(state.status).toHaveLength(0);
});

test('missing company preserves the plan and an unavailable plan never silently becomes another package', async ({ page }) => {
  const state = await fixture(page);
  await page.goto('/betalen/?plan=jaar');
  await expect(page.getByRole('link', { name: 'Naar bedrijfskeuze', exact: true })).toHaveAttribute('href', /\/beheer\/\?start=1&plan=jaar$/);
  state.companies.push(company()); state.selected = COMPANY;
  await page.goto(`/betalen/?plan=retired-plan&company=${COMPANY}`);
  await expect(page.locator('[data-resume-notice]')).toContainText('Het eerder gekozen pakket is niet beschikbaar');
  await expect(page.locator('[name=planId]')).toHaveValue('');
  await expect(page.locator('#checkout-form button[type=submit]')).toBeDisabled();
  expect(state.methods).toHaveLength(0); expect(state.checkout).toHaveLength(0);
  await page.locator('[name=planId]').selectOption('jaar');
  await expect(page.locator('[data-summary-plan]')).toHaveText('CWS Planning jaarlijks');
  expect(state.methods).toHaveLength(1);
});

test('billing aliases and saved profile precedence retain invoice email, VAT and registration number', async ({ page }) => {
  const own = company(COMPANY, { settings: { invoiceEmail: 'invoice@cws.test', billingEmail: 'old@cws.test', vatNumber: 'NL123456789B02', vatId: 'OLD', registrationNumber: '87654321', registrationId: 'OLD' } });
  await fixture(page, { companies: [own], profile: {} });
  await page.goto('/betalen/?plan=jaar');
  await expect(page.locator('[name="billing-email"]')).toHaveValue('invoice@cws.test');
  await expect(page.locator('[name="billing-vatId"]')).toHaveValue('NL123456789B02');
  await expect(page.locator('[name="billing-registrationId"]')).toHaveValue('87654321');
});

test('canceled payment resumes the same order, company, plan and full billing snapshot', async ({ page }) => {
  const saved = { ...profile, registrationId: '99887766', email: 'saved-invoice@cws.test' };
  const state = await fixture(page, { companies: [company()], phase: 'canceled', resume: true, resumeBilling: saved });
  await page.goto(`/betalen/status/?orderId=${ORDER}&company=${COMPANY}`);
  await page.getByRole('link', { name: 'Bestelling hervatten', exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`/betalen/\\?orderId=${ORDER}&company=${COMPANY}$`));
  await expect(page.locator('[name=planId]')).toHaveValue('jaar');
  await expect(page.locator('[name=planId]')).toBeDisabled();
  await expect(page.locator('[name="billing-registrationId"]')).toHaveValue(saved.registrationId);
  await expect(page.locator('[name="billing-email"]')).toHaveValue(saved.email);
  await completeCheckout(page);
  await expect(page.locator('[data-status-title]')).toHaveText('De betaling is nog in behandeling');
  expect(state.checkout).toHaveLength(1);
  expect(state.checkout[0].body).toMatchObject({ resumeOrderId: ORDER, planId: 'jaar', billing: saved });
});

for (const [name, overrides] of [
  ['paused', { status: 'paused', accessUntil: '2099-12-31T23:59:59Z' }],
  ['expired', { status: 'active', accessUntil: '2000-01-01T00:00:00Z' }],
  ['expired-trial', { status: 'active', trial: { enabled: true, status: 'expired' } }],
]) test(`historical paid order with ${name} access never offers active planning in status or portal`, async ({ page }) => {
  const state = await fixture(page, { companies: [company(COMPANY, overrides)], phase: 'paid' });
  await page.goto(`/betalen/status/?orderId=${ORDER}&company=${COMPANY}`);
  await expect(page.locator('[data-status-title]')).toHaveText('Betaling ontvangen');
  await expect(page.locator('[data-status-copy]')).toContainText('geen actieve toegang');
  await expect(page.getByRole('link', { name: 'Open mijn planning', exact: true })).toHaveCount(0);
  expect(state.companyReads).toHaveLength(2);
  await page.goto(`/beheer/?tab=abonnement&orderId=${ORDER}`);
  await expect(page.getByRole('heading', { name: 'Abonnement en facturen', exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Open mijn planning', exact: true })).toHaveCount(0);
  await expect(page.locator('.portal-header .header-link')).toHaveText('Abonnement');
  await expect(page.getByRole('link', { name: 'Betaalstatus bekijken', exact: true })).toHaveAttribute('href', `/betalen/status/?orderId=${ORDER}&company=${COMPANY}`);
});

test('payment stays confirmed when current access lookup fails and manual refresh recovers it', async ({ page }) => {
  const state = await fixture(page, { companies: [company(COMPANY, { status: 'active' })], phase: 'paid', afterPaid: current => { current.failAccessRead = true; } });
  await page.goto(`/betalen/status/?orderId=${ORDER}&company=${COMPANY}`);
  await expect(page.locator('[data-status-title]')).toHaveText('Betaling ontvangen');
  await expect(page.locator('[data-status-copy]')).toContainText('actuele toegang tot uw planning kon nog niet worden gecontroleerd');
  await expect(page.getByRole('link', { name: 'Open mijn planning', exact: true })).toHaveCount(0);
  state.afterPaid = null; state.failAccessRead = false;
  await page.getByRole('button', { name: 'Opnieuw controleren', exact: true }).click();
  await expect(page.getByRole('link', { name: 'Open mijn planning', exact: true })).toBeVisible();
});

test('TEST fulfillment never claims or opens live access', async ({ page }) => {
  const state = await fixture(page, { companies: [company()], phase: 'paid', mode: 'test', fulfillment: 'test_completed' });
  await page.goto(`/betalen/status/?orderId=${ORDER}&company=${COMPANY}`);
  await expect(page.locator('[data-status-title]')).toHaveText('Testbetaling ontvangen');
  await expect(page.locator('[data-status-copy]')).toContainText('geen live abonnement geactiveerd');
  await expect(page.getByRole('link', { name: 'Open mijn planning', exact: true })).toHaveCount(0);
  expect(state.companyReads).toHaveLength(1); expect(state.checkout).toHaveLength(0);
});

for (const language of ['de','en']) test(`checkout ${language}: language change preserves input, consent and complete cancelled/paid return routes`,async({page})=>{
  const errors=[];page.on('pageerror',error=>errors.push(error.message));
  await page.setViewportSize({width:language==='de'?390:1440,height:900});
  const state=await fixture(page,{companies:[company(COMPANY,{name:'Opslaan'})],profile:{...profile,name:'Overzicht'},resume:true,afterPaid:s=>{s.companies[0].status='active';}});
  await page.goto(`/betalen/?plan=jaar&company=${COMPANY}&lang=${language}`);
  await expect(page.locator('html')).toHaveAttribute('lang',language);
  await expect(page.locator('[data-checkout-company]')).toHaveText('Opslaan');
  await expect(page.locator('#billing-name')).toHaveValue('Overzicht');
  await expect(page.locator('[data-summary-plan]')).toContainText(language==='de'?'jährlich':'annually');
  await noOverflow(page);
  await page.locator('#billing-city').fill('Amsterdam & Köln');
  await page.locator('[data-checkout-next="0"]').click();
  await page.locator('[name=acceptTerms]').check();await page.locator('[name=acceptRecurring]').check();
  await page.locator('[data-checkout-next="1"]').click();
  const changed=language==='de'?'en':'de';
  await page.locator('[data-cws-language]').selectOption(changed);
  await expect(page.locator('html')).toHaveAttribute('lang',changed);
  await expect(page.locator('[data-summary-plan]')).toContainText(changed==='de'?'jährlich':'annually');
  await expect(page.locator('#billing-name')).toHaveValue('Overzicht');
  await expect(page.locator('#billing-city')).toHaveValue('Amsterdam & Köln');
  await expect(page.locator('[name=acceptTerms]')).toBeChecked();await expect(page.locator('[name=acceptRecurring]')).toBeChecked();
  await expect(page.locator('[data-checkout-stage="2"]')).toBeVisible();
  await page.locator('#checkout-form button[type=submit]').click();
  await expect(page).toHaveURL(new RegExp(`/betalen/status/\\?orderId=${ORDER}&company=${COMPANY}&lang=${changed}`));
  expect(state.checkout).toHaveLength(1);expect(state.checkout[0].body.language).toBe(changed);
  expect(state.checkout[0].body.billing.name).toBe('Overzicht');expect(state.checkout[0].body.billing.city).toBe('Amsterdam & Köln');
  state.phase='canceled';await page.reload();
  await expect(page.locator('[data-status-title]')).toContainText(changed==='de'?'abgebrochen':'cancelled');
  await expect(page.locator('[data-status-primary]')).toHaveAttribute('href',new RegExp(`orderId=${ORDER}&company=${COMPANY}&lang=${changed}`));
  await page.locator('[data-status-primary]').click();
  await expect(page.locator('#checkout-form')).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('lang',changed);
  await expect(page.locator('#planId')).toHaveValue('jaar');
  await expect(page.locator('[data-resume-notice]')).toHaveText(changed==='de'
    ? `Gespeicherte Bestellung ${ORDER}. Paket und Rechnungsdaten wurden wiederhergestellt. Ein neuer Zahlungsversuch bleibt mit dieser Bestellung verknüpft.`
    : `Saved order ${ORDER}. Plan and billing details have been restored. A new payment attempt stays linked to this order.`);
  state.phase='paid';await page.goto(`/betalen/status/?orderId=${ORDER}&company=${COMPANY}&lang=${changed}`);
  await expect(page.locator('[data-status-title]')).toContainText(changed==='de'?'eingegangen':'received');
  await expect(page.locator('[data-status-primary]')).toHaveAttribute('href',new RegExp(`/app/\\?lang=${changed}$`));
  expect(errors).toEqual([]);
});

for(const language of ['de','en'])test(`portal ${language} keeps customer names unchanged and translates dynamic billing and navigation`,async({page})=>{
  const errors=[];page.on('pageerror',error=>errors.push(error.message));
  await fixture(page,{companies:[company(COMPANY,{name:'Opslaan',status:'active'})]});
  await page.goto(`/beheer/?tab=abonnement&lang=${language}`);
  await expect(page.locator('#companyLabel')).toHaveText('Opslaan');
  await expect(page.locator('#portalMain h1')).toHaveText(language==='de'?'Abonnement und Rechnungen':'Subscription and invoices');
  await expect(page.locator('#portalNav')).toContainText(language==='de'?'Benutzer':'Users');
  await expect(page.locator('#portalMain')).toContainText(language==='de'?'Rechnungsdaten':'Billing details');
  await expect(page.locator('#portalMain')).not.toContainText('Factuurgegevens opslaan');
  await expect(page.locator('a[href*="/betalen/"]').first()).toHaveAttribute('href',new RegExp(`lang=${language}`));
  expect(await page.evaluate(()=>window.CWSLocale.get())).toBe(language);
  expect(errors).toEqual([]);
});

test('checkout follows another tab in place with entered billing and accepted consents intact',async({page,context})=>{
  const state=await fixture(page,{companies:[company(COMPANY,{name:'Opslaan'})],profile:{...profile,name:'Overzicht'}});
  await page.goto(`/betalen/?plan=jaar&company=${COMPANY}&lang=nl`);
  await expect(page.locator('#billing-name')).toHaveValue('Overzicht');
  await page.locator('#billing-city').fill('Amsterdam & Köln');
  await page.locator('[data-checkout-next="0"]').click();
  await page.locator('[name=acceptTerms]').check();await page.locator('[name=acceptRecurring]').check();
  await page.locator('[data-checkout-next="1"]').click();
  const marker=await page.evaluate(()=>(window.__languageDocumentMarker=crypto.randomUUID()));
  const source=await context.newPage();await source.goto('/website/?lang=nl');
  await source.locator('[data-cws-language]').selectOption('de');
  await expect(page.locator('html')).toHaveAttribute('lang','de');
  await expect(page.locator('[data-summary-plan]')).toContainText('jährlich');
  await expect(page.locator('#billing-name')).toHaveValue('Overzicht');
  await expect(page.locator('#billing-city')).toHaveValue('Amsterdam & Köln');
  await expect(page.locator('[name=acceptTerms]')).toBeChecked();await expect(page.locator('[name=acceptRecurring]')).toBeChecked();
  await expect(page.locator('[data-checkout-stage="2"]')).toBeVisible();
  expect(await page.evaluate(()=>window.__languageDocumentMarker)).toBe(marker);
  expect(state.checkout).toHaveLength(0);
});

const draftId = 'ab'.repeat(32);
const draftEntry = `/beheer/?start=1&plan=maand&draft=${draftId}`;

async function mockDraft(page, billing = profile) {
  await page.route('**/api/billing/draft-details', route => {
    const request = route.request();
    expect(request.method()).toBe('POST');
    expect(request.postDataJSON()).toEqual({draftId});
    expect(request.headers()['x-cws-identity']).toBe(EMAIL);
    return billing ? send(route, {ok:true, planId:'jaar', billing}) : send(route, {ok:false, code:'CHECKOUT_DRAFT_UNAVAILABLE'}, 404);
  });
}

test('verified order draft prefills the new company and preserves edits when reloaded', async ({page}) => {
  const state = await fixture(page);
  await mockDraft(page);
  await page.goto(draftEntry);
  await expect(page.locator('#field-name')).toHaveValue(profile.name);
  await expect(page.locator('#field-contactEmail')).toHaveValue(profile.email);
  await page.locator('#field-name').fill('Mijn bedrijfsomgeving');
  await page.locator('#field-displayName').fill('Testbeheerder');
  await page.reload();
  await expect(page.locator('#field-name')).toHaveValue('Mijn bedrijfsomgeving');
  expect(state.create).toHaveLength(0);
  for (let step=0; step<4; step++) await page.locator('#dialogSubmit').click();
  await expect(page).toHaveURL(new RegExp(`/betalen/\\?plan=jaar&company=${COMPANY}&draft=${draftId}$`));
  expect(page.url()).not.toContain(profile.email);
  expect(state.create.map(entry => entry.body.name)).toEqual(['Mijn bedrijfsomgeving']);
  expect(state.checkout).toHaveLength(0);
});

test('verified order draft for a different business requires a company choice and can be canceled', async ({page}) => {
  const state = await fixture(page, {companies:[company(COMPANY, {name:'Ander bedrijf'})]});
  await mockDraft(page);
  await page.goto(draftEntry);
  await expect(page.getByRole('heading', {name:'Jouw bedrijven'})).toBeVisible();
  await expect(page.locator('[data-action="continue-company"]')).toBeVisible();
  await page.locator('[data-action="cancel-purchase"]').click();
  expect(new URL(page.url()).searchParams.has('draft')).toBe(false);
  await page.reload();
  await expect(page.locator('[data-action="continue-company"]')).toHaveCount(0);
  expect(state.select).toHaveLength(0);
});

test('unavailable order draft explains how to recover and does not create a company', async ({page}) => {
  const state = await fixture(page);
  await mockDraft(page, null);
  await page.goto(draftEntry);
  await expect(page.getByRole('heading', {name:'Bestelgegevens ophalen'})).toBeVisible();
  await expect(page.locator('#portalDialog')).not.toBeVisible();
  await expect(page.getByRole('button',{name:'Ander e-mailadres gebruiken'})).toBeVisible();
  await page.getByRole('button', {name:'Gegevens opnieuw invullen'}).click();
  await expect(page.locator('#field-name')).toHaveValue('');
  expect(new URL(page.url()).searchParams.has('draft')).toBe(false);
  expect(state.create).toHaveLength(0);
});

test('completed order draft reopens the existing payment status in its company', async ({page}) => {
  const state = await fixture(page, {companies:[company()]});
  await page.route('**/api/billing/draft-details', route => send(route, {ok:true, companyId:COMPANY, orderId:ORDER}));
  await page.goto(draftEntry);
  await expect(page).toHaveURL(new RegExp(`/betalen/status/\\?orderId=${ORDER}&company=${COMPANY}$`));
  expect(state.create).toHaveLength(0);
  expect(state.checkout).toHaveLength(0);
});

test('trial entry bypasses pending company checkout and stale purchase intent', async ({page}) => {
  const state = await fixture(page, {companies:[company()]});
  await page.addInitScript(email => sessionStorage.setItem('cws.purchase-intent.r07:'+email,JSON.stringify({planId:'jaar',savedAt:Date.now()})),EMAIL);
  await page.goto('/beheer/?trial=1&lang=nl');
  await page.locator('#field-name').fill('Trial');
  await page.locator('#field-displayName').fill('Test owner');
  await page.locator('#dialogSubmit').click();
  await expect(page.locator('#field-startTrial')).toHaveValue('1');
  await expect(page.locator('#field-startTrial option')).toHaveCount(1);
  await expect(page).toHaveURL(/trial=1/);
  expect(state.checkout).toHaveLength(0);
  expect(state.create).toHaveLength(0);
});
