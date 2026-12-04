import { test, expect } from '@playwright/test';

// UI contracts only: all billing responses below are local fixtures. Provider,
// consent persistence and renewal scheduling are covered by integration tests.
const plans = [
  { id: 'maand', name: 'CWS Planning maandelijks', interval: 'month', paymentType: 'recurring', amountCents: 5900, totalCents: 7139 },
  { id: 'jaar', name: 'CWS Planning jaarlijks', interval: 'year', paymentType: 'recurring', amountCents: 59900, totalCents: 72479 },
].map(plan => ({ ...plan, currency: 'EUR', taxRateBps: 2100, seatLimit: 5, moduleIds: ['*'], availableModuleIds: ['projecten','gantt','capaciteit','instellingen'], enabled: true }));
const billing = { name: 'Werkplaats', email: 'facturen@example.test', addressLine: 'Werkstraat 42', postalCode: '7600 AA', city: 'Borne', country: 'NL', vatId: '' };

test.beforeEach(async ({ context, baseURL }) => {
  const origin = new URL(baseURL).origin;
  expect(['127.0.0.1', 'localhost', '[::1]']).toContain(new URL(baseURL).hostname);
  await context.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort('blockedbyclient'));
});

async function fixture(page, options = {}) {
  const calls = { checkout: [], methods: [], settings: [] };
  const catalogPlans = options.unpriced ? plans.map(plan => ({ ...plan, amountCents: null, totalCents: null })) : plans;
  let settings = { approved: true, enabled: false, taxRateBps: 2100, termsVersion: 'reviewed-2026', seller: { legalName: 'CWS', email: 'info@example.test', addressLine: 'Werkstraat 1', postalCode: '7600 AA', city: 'Borne', country: 'NL' }, plans };
  await page.route('**/api/**', route => {
    const request = route.request(), url = new URL(request.url());
    const send = body => route.fulfill({ contentType: 'application/json', body: JSON.stringify(body) });
    if (url.pathname === '/api/companies') return send({ ok: true, selectedCompanyId: 'annual-company', user: { email: 'owner@example.test' }, isPlatformAdmin: options.admin === true, signupEnabled: true, companies: [{ id: 'annual-company', name: 'Werkplaats', contactEmail: 'owner@example.test', role: 'admin', status: 'active', settings: {} }] });
    if (url.pathname === '/api/billing/catalog') return send({ ok: true, checkoutAvailable: options.closed !== true, mode: options.closed ? 'disabled' : 'test', plans: catalogPlans, termsVersion: 'reviewed-2026' });
    if (url.pathname === '/api/billing/profile') return send({ ok: true, billing: { ...billing, country: options.country || 'NL' } });
    if (url.pathname === '/api/billing/methods') { calls.methods.push(url.searchParams.get('country')); return send({ ok: true, available: true, mode: 'test', methods: options.methods || [{ id: 'creditcard', name: 'Betaalkaart' }] }); }
    if (url.pathname === '/api/billing/checkout') { calls.checkout.push(request.postDataJSON()); return send({ ok: true, orderId: 'annual-order', mode: 'test' }); }
    if (url.pathname === '/api/billing/status') return send({ ok: true, order: { id: 'annual-order', status: 'paid', mode: 'test', fulfillmentStatus: 'test_paid', planName: 'CWS Planning', totalCents: 72479, currency: 'EUR' } });
    if (url.pathname === '/api/billing/settings') {
      if (request.method() === 'PUT') { settings = request.postDataJSON(); calls.settings.push(settings); }
      return send({ ok: true, config: settings, runtime: { mode: 'disabled', ready: false } });
    }
    return route.fallback();
  });
  return calls;
}

test('approved monthly and annual prices remain visible while checkout is closed', async ({ page }) => {
  const calls = await fixture(page, { closed: true });
  await page.goto('/tarieven/');
  await expect(page.locator('[data-catalog-notice]')).toContainText('Online bestellen is nog niet beschikbaar');
  for (const [interval, amount, period] of [['month', '59,00', 'maand'], ['year', '599,00', 'jaar']]) {
    const card = page.locator(`[data-plan-interval="${interval}"]`);
    await expect(card.locator('[data-plan-price]')).toHaveText('€ ' + amount);
    await expect(card.locator('[data-plan-tax]')).toHaveText('Exclusief btw · per ' + period);
    await expect(card.locator('[data-plan-limits]')).toContainText('5 accounts per bedrijfsomgeving');
    await expect(card.locator('.plan-description')).toContainText(interval === 'month' ? 'Maandelijks gefactureerd.' : 'Jaarlijks gefactureerd.');
    await expect(card.locator('.plan-description')).toContainText('Automatische verlenging vraagt uw afzonderlijke toestemming.');
    await expect(card.locator('[data-plan-action]')).toHaveText('Vraag informatie aan');
    await expect(card.locator('[data-plan-action]')).toHaveAttribute('href', '/contact/?interest=tarieven');
  }
  expect(calls.checkout).toHaveLength(0);
  expect(calls.methods).toHaveLength(0);
});

test('published tariffs remain visible when the closed backend catalog has no prices', async ({ page }) => {
  const calls = await fixture(page, { closed: true, unpriced: true });
  await page.goto('/tarieven/');
  await expect(page.locator('[data-catalog-notice]')).toContainText('Online bestellen is nog niet beschikbaar');
  await expect(page.locator('[data-plan-price]')).toHaveText(['€ 59,00', '€ 599,00']);
  await expect(page.locator('[data-plan-tax]')).toHaveText(['Exclusief btw · per maand', 'Exclusief btw · per jaar']);
  await expect(page.locator('[data-plan-limits]')).toHaveText(['Tot 5 accounts per bedrijfsomgeving · 4 modules', 'Tot 5 accounts per bedrijfsomgeving · 4 modules']);
  await expect(page.locator('[data-plan-action]')).toHaveText(['Vraag informatie aan', 'Vraag informatie aan']);
  for (const interval of ['month', 'year']) {
    await expect(page.locator(`[data-plan-interval="${interval}"] [data-plan-action]`)).toHaveAttribute('href', '/contact/?interest=tarieven');
  }
  expect(calls.checkout).toHaveLength(0);
  expect(calls.methods).toHaveLength(0);
});

for (const [planId, period, net, total] of [['maand', 'maand', '59,00', '71,39'], ['jaar', 'jaar', '599,00', '724,79']]) {
  test(`checkout requires explicit ${period} consent for its amount and five accounts`, async ({ page }) => {
    const calls = await fixture(page);
    await page.goto('/betalen/?plan=' + planId);
    await expect(page.locator('[data-summary-net]')).toContainText(net);
    await expect(page.locator('[data-summary-total]')).toContainText(total);
    await expect(page.locator('[data-summary-period]')).toHaveText('Per ' + period);
    await page.getByRole('button', { name: 'Verder naar controleren', exact: true }).click();
    await expect(page.locator('[data-checkout-review]')).toContainText('Maximaal 5 accounts per bedrijfsomgeving');
    await expect(page.locator('[data-checkout-review]')).toContainText('per ' + period);
    await expect(page.locator('[data-checkout-review]')).toContainText('tot het einde van de betaalde periode');
    await expect(page.locator('[data-recurring-text]')).toContainText(total + ' inclusief btw');
    await expect(page.locator('[data-recurring-text]')).toContainText(net + ' exclusief btw) per ' + period);
    await page.locator('[name=acceptTerms]').check();
    await page.getByRole('button', { name: 'Verder naar betalen', exact: true }).click();
    await expect(page.locator('[name=acceptRecurring]')).toBeFocused();
    expect(calls.checkout).toHaveLength(0);
    await page.locator('[name=acceptRecurring]').check();
    await page.getByRole('button', { name: 'Verder naar betalen', exact: true }).click();
    await page.getByRole('button', { name: 'Betaling bevestigen', exact: true }).click();
    await expect(page).toHaveURL(/\/betalen\/status\/\?orderId=annual-order&company=annual-company$/);
    expect(calls.checkout).toHaveLength(1);
    expect(calls.checkout[0]).toMatchObject({ planId, acceptTerms: true, acceptRecurring: true, termsVersion: 'reviewed-2026', billing });
    expect(calls.methods).toEqual(['NL']);
  });
}

test('changing from monthly to annual clears the prior recurring consent', async ({ page }) => {
  const calls = await fixture(page);
  await page.goto('/betalen/?plan=maand');
  await page.getByRole('button', { name: 'Verder naar controleren', exact: true }).click();
  await page.locator('[name=acceptTerms]').check();
  await page.locator('[name=acceptRecurring]').check();
  await page.getByRole('button', { name: 'Gegevens wijzigen', exact: true }).click();
  await page.locator('[name=planId]').selectOption('jaar');
  await page.getByRole('button', { name: 'Verder naar controleren', exact: true }).click();
  await expect(page.locator('[name=acceptTerms]')).not.toBeChecked();
  await expect(page.locator('[name=acceptRecurring]')).not.toBeChecked();
  await expect(page.locator('[data-recurring-text]')).toContainText('724,79 inclusief btw');
  await expect(page.locator('[data-recurring-text]')).toContainText('per jaar');
  expect(calls.checkout).toHaveLength(0);
});

test('a saved foreign billing address remains unchanged and is directed to an offer', async ({ page }) => {
  const calls = await fixture(page, { country: 'BE' });
  await page.goto('/betalen/?plan=jaar');
  const country = page.locator('[name="billing-country"]');
  await expect(country).toHaveValue('BE');
  await expect(country.locator('option:not(:disabled)')).toHaveText(['Nederland']);
  await expect(page.getByRole('link', { name: 'Vraag een offerte aan', exact: true })).toHaveAttribute('href', '/contact/?interest=tarieven');
  await page.getByRole('button', { name: 'Verder naar controleren', exact: true }).click();
  await expect(country).toBeFocused();
  await expect(page.locator('[data-checkout-stage="0"]')).toBeVisible();
  await expect(page.locator('[data-checkout-stage="1"]')).toBeHidden();
  expect(await country.evaluate(element => element.validationMessage)).toContain('buitenlandse factuuradres');
  expect(calls.methods).toHaveLength(0);
  expect(calls.checkout).toHaveLength(0);
});

test('platform settings preserve annual recurring and five account plans when saved', async ({ page }) => {
  const calls = await fixture(page, { admin: true });
  await page.goto('/beheer/?tab=betaalinstellingen');
  await expect(page.getByRole('heading', { name: 'Betaalinstellingen', exact: true })).toBeVisible();
  const annual = page.locator('[data-plan-id="jaar"]');
  await expect(annual.locator('[name=planType1]')).toHaveValue('recurring');
  await expect(annual.locator('option[value=recurring]')).toBeEnabled();
  await expect(annual.locator('option[value=recurring]')).toHaveText('Automatisch jaarlijks');
  await expect(annual.locator('[name=planSeats1]')).toHaveValue('5');
  await annual.locator('[name=planInterval1]').selectOption('month');
  await expect(annual.locator('option[value=recurring]')).toHaveText('Automatisch maandelijks');
  await annual.locator('[name=planInterval1]').selectOption('year');
  await page.getByRole('button', { name: 'Betaalinstellingen opslaan', exact: true }).click();
  await expect.poll(() => calls.settings.length).toBe(1);
  expect(calls.settings[0].plans).toMatchObject(plans.map(({ id, amountCents, interval, paymentType, seatLimit }) => ({ id, amountCents, interval, paymentType, seatLimit })));
  expect(calls.settings[0]).toMatchObject({ approved: true, enabled: false });
});


for (const viewport of [{ width: 1440, height: 1100 }, { width: 390, height: 844 }]) {
  test(`radio plan cards show authoritative totals and distinguish first payment from SEPA at ${viewport.width}px`, async ({ page }) => {
    await page.setViewportSize(viewport);
    const calls = await fixture(page, { methods: [{ id: 'ideal', name: 'iDEAL', recurringMethod: 'directdebit' }] });
    await page.goto('/betalen/?plan=maand');
    await expect(page.locator('[name=planChoice][value=maand]')).toBeChecked();
    await page.locator('[name=planChoice][value=jaar]').check();
    await expect(page.locator('[data-summary-net]')).toContainText('599,00');
    await expect(page.locator('[data-summary-tax]')).toContainText('125,79');
    await expect(page.locator('[data-summary-total]')).toContainText('724,79');
    await expect(page.locator('.plan-saving')).toContainText('109,00');
    await page.getByRole('button', { name: 'Verder naar controleren', exact: true }).click();
    await expect(page.locator('[data-checkout-review]')).toContainText('724,79 inclusief btw');
    await page.locator('[name=acceptTerms]').check();
    await page.locator('[name=acceptRecurring]').check();
    await page.getByRole('button', { name: 'Verder naar betalen', exact: true }).click();
    await expect(page.locator('.payment-option')).toContainText('iDEAL | Wero');
    await expect(page.locator('.payment-option img')).toHaveAttribute('src', '/assets/website/payments/ideal.svg');
    await expect(page.locator('[data-payment-explainer]')).toBeVisible();
    await expect(page.locator('[data-renewal-explanation]')).toContainText('724,79');
    await expect(page.locator('[data-renewal-explanation]')).toContainText('per jaar');
    await expect(page.locator('[data-payment-total]')).toContainText('724,79');
    await expect(page.locator('[name=method][value=wero]')).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
    expect(calls.checkout).toHaveLength(0);
  });
}
