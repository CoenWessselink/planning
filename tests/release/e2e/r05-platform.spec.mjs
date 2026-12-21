import { test, expect } from '@playwright/test';

const ADMIN = 'local-admin@cws.test';
const unique = label => `${label}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
const headers = (baseURL, email = ADMIN, companyId) => ({
  Origin: new URL(baseURL).origin,
  'X-CWS-Local-User-Email': email,
  ...(companyId ? { 'X-CWS-Company': companyId } : {})
});
const apiResponse = (page, path, method) => page.waitForResponse(response =>
  new URL(response.url()).pathname === path && response.request().method() === method);
const companyCard = (page, name) => page.locator('.company-card').filter({ has: page.getByRole('heading', { name, exact: true }) });
const cacheKey = (email, companyId) => `cws.r05:${encodeURIComponent(email)}:${encodeURIComponent(companyId)}:state`;

async function activeCompany(request, baseURL, name, ownerEmail = ADMIN) {
  const response = await request.post('/api/platform', {
    headers: headers(baseURL), data: { name, ownerEmail, contactEmail: ownerEmail, status: 'active' }
  });
  expect(response.status(), await response.text()).toBe(201);
  return (await response.json()).company;
}

async function selectCompany(context, baseURL, companyId, email = ADMIN) {
  const response = await context.request.post('/api/companies', {
    headers: headers(baseURL, email), data: { action: 'select', companyId }
  });
  expect(response.ok(), await response.text()).toBe(true);
}

async function openPortal(page, tab = 'bedrijven') {
  await page.goto(`/beheer/?tab=${tab}`, { waitUntil: 'domcontentloaded' });
  await expect(page.locator('#accountLabel')).not.toHaveText('Account laden…');
  await expect(page.locator('#portalMain .loading-panel')).toHaveCount(0);
}

async function signup(page, name, displayName, { another = false, starterDemo = true } = {}) {
  await page.goto(another ? '/beheer/?start=1&tab=bedrijven' : '/beheer/?start=1', { waitUntil: 'domcontentloaded' });
  // A returning owner must deliberately choose to create another company.
  const createAnother = page.getByRole('button', { name: 'Nieuw bedrijf aanmaken', exact: true });
  await expect.poll(async () => await page.locator('#portalDialog').isVisible() || await createAnother.isVisible()).toBe(true);
  if (!await page.locator('#portalDialog').isVisible()) await createAnother.click();
  await expect(page.locator('#dialogTitle')).toHaveText('Je bedrijfsomgeving aanmaken');
  await page.locator('#field-name').fill(name);
  await page.locator('#field-displayName').fill(displayName);
  await page.locator('#field-starterDemo').selectOption(starterDemo ? '1' : '0');
  await page.locator('#dialogSubmit').click();
  await expect(page.locator('#dialogBody')).toContainText('Je geverifieerde account wordt beheerder');
  await page.locator('#dialogSubmit').click();
  await expect(page.locator('#dialogBody')).toContainText('Controleer je gegevens');
  const created = apiResponse(page, '/api/companies', 'POST');
  await page.locator('#dialogSubmit').click();
  const response = await created;
  expect(response.status(), await response.text()).toBe(201);
  const company = (await response.json()).company;
  await expect(page.locator('#dialogSubmit')).toHaveText('Verder naar factuurgegevens');
  await page.locator('#dialogSubmit').click();
  await expect(page).toHaveURL(/\/betalen\/\?/);
  expect(new URL(page.url()).searchParams.get('company')).toBe(company.id);
  expect(company.status).toBe('pending');
  return company;
}

async function activate(platformPage, name) {
  await openPortal(platformPage, 'platform');
  const row = platformPage.locator('#portalMain tbody tr').filter({ hasText: name });
  await row.getByRole('button', { name: 'Beheren', exact: true }).click();
  await platformPage.locator('#field-status').selectOption('active');
  const updated = apiResponse(platformPage, '/api/platform', 'PATCH');
  await platformPage.locator('#dialogSubmit').click();
  expect((await updated).ok()).toBe(true);
  await expect(platformPage.locator('#portalDialog')).not.toBeVisible();
  await expect(row.locator('.status')).toHaveText('Actief');
}

async function openPlanning(page, name) {
  await openPortal(page);
  await companyCard(page, name).getByRole('button', { name: 'Open planning', exact: true }).click();
  await expect(page).toHaveURL(/\/app\/$/);
  await expect(page.locator('body')).toHaveAttribute('data-cws-ready', 'true');
  await expect(page.locator('.company-switch')).toHaveText(name);
}

async function addProject(page, id, name) {
  await page.evaluate(() => Router.loadApp('projecten'));
  await expect(page.locator('#appFrame')).toHaveAttribute('data-loaded-app', 'projecten');
  const frame = page.frameLocator('#appFrame');
  await frame.locator('#newProject').click();
  await frame.locator('#npNr').fill(id);
  await frame.locator('#npName').fill(name);
  await frame.locator('#npSave').click();
  expect(await page.evaluate(() => CWS.persistNow('r05-browser-project'))).toBe(true);
  await expect(page.locator('#storagePill')).toHaveText('Alles opgeslagen');
  await expect.poll(() => page.evaluate(projectId => CWS.getState().projects.byId[projectId]?.name, id)).toBe(name);
}

async function readState(context, companyId) {
  const response = await context.request.get('/api/state?payload=raw-state', { headers: { 'X-CWS-Company': companyId } });
  expect(response.ok(), await response.text()).toBe(true);
  return { state: await response.json(), version: Number(response.headers()['x-cws-version']) };
}

async function invite(page, email, displayName) {
  await page.getByRole('button', { name: 'Medewerker uitnodigen', exact: true }).click();
  await expect(page.locator('#dialogTitle')).toHaveText('Medewerker uitnodigen');
  await page.locator('#field-displayName').fill(displayName);
  await page.locator('#field-email').fill(email);
  await page.locator('#field-role').selectOption('planner');
  const created = apiResponse(page, '/api/invitations', 'POST');
  await page.locator('#dialogSubmit').click();
  const response = await created;
  expect(response.status(), await response.text()).toBe(201);
  const result = await response.json();
  expect(result.emailSent).toBe(false);
  expect(result.deliveryStatus).toBe('not_configured');
  await expect(page.locator('#dialogTitle')).toHaveText('Persoonlijke uitnodigingslink');
  await expect(page.locator('#field-inviteUrl')).toHaveValue(result.inviteUrl);
  await page.locator('#closeDialog').click();
  return result;
}

test('R05 self-service company, platform activation and saved project remain isolated across company tabs', async ({ browser, page: platformPage, baseURL }) => {
  test.setTimeout(120_000);
  const tag = unique('r05-tabs');
  const email = `${tag}@cws.test`;
  const owner = await browser.newContext({ baseURL, extraHTTPHeaders: { 'X-CWS-Local-User-Email': email } });
  try {
    const planning = await owner.newPage();
    const a = await signup(planning, `${tag} Werkplaats`, 'Test eigenaar', { starterDemo: false });
    const unavailable = await owner.request.get('/api/state', { headers: { 'X-CWS-Company': a.id } });
    expect(unavailable.status()).toBe(403);
    expect((await unavailable.json()).code).toBe('COMPANY_NOT_ACTIVE');
    await activate(platformPage, a.name);
    await openPlanning(planning, a.name);
    const projectId = `${tag}-A`;
    await addProject(planning, projectId, 'Alleen zichtbaar bij de werkplaats');
    await planning.reload();
    await expect(planning.locator('body')).toHaveAttribute('data-cws-ready', 'true');
    expect(await planning.evaluate(id => CWS.getState().projects.byId[id].name, projectId)).toBe('Alleen zichtbaar bij de werkplaats');
    const original = await readState(owner, a.id);

    const otherTab = await owner.newPage();
    const b = await signup(otherTab, `${tag} Montage`, 'Test eigenaar', { another: true, starterDemo: false });
    await expect(planning.locator('body')).toHaveAttribute('data-company-blocked', 'true');
    await expect(planning.getByRole('alertdialog')).toContainText('Controleer je bedrijfsomgeving');
    await expect(planning.locator('#appFrame')).toBeHidden();
    await activate(platformPage, b.name);
    await openPlanning(otherTab, b.name);
    expect(await otherTab.evaluate(() => Object.keys(CWS.getState().projects.byId))).toEqual([]);

    // Both the pinned tab and the server reject a write after the shared cookie changes.
    const stale = await planning.evaluate(async ({ state, version }) => {
      state.meta.r05Attempt = 'must-not-reach-another-company';
      const response = await fetch('/api/state', {
        method: 'PUT', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ state, baseVersion: version })
      });
      return { status: response.status, body: await response.json() };
    }, original);
    expect(stale.status).toBe(409);
    expect(stale.body.code).toBe('COMPANY_CONTEXT_CHANGED');
    const bypass = await owner.request.put('/api/state', {
      headers: headers(baseURL, email, a.id), data: { state: original.state, baseVersion: original.version }
    });
    expect(bypass.status()).toBe(409);
    expect((await bypass.json()).code).toBe('COMPANY_CONTEXT_CHANGED');
    const untouched = await readState(owner, b.id);
    expect(untouched.state.projects.byId).toEqual({});
    expect(untouched.state.meta.r05Attempt).toBeUndefined();

    const aKey = cacheKey(email, a.id), bKey = cacheKey(email, b.id);
    await expect.poll(() => otherTab.evaluate(key => Boolean(localStorage.getItem(key)), bKey)).toBe(true);
    const caches = await otherTab.evaluate(([ka, kb]) => [JSON.parse(localStorage.getItem(ka)), JSON.parse(localStorage.getItem(kb))], [aKey, bKey]);
    expect(caches[0].projects.byId[projectId].name).toBe('Alleen zichtbaar bij de werkplaats');
    expect(caches[1].projects.byId).toEqual({});
    await openPlanning(otherTab, a.name);
    expect(await otherTab.evaluate(id => CWS.getState().projects.byId[id].name, projectId)).toBe('Alleen zichtbaar bij de werkplaats');
    const preserved = await readState(owner, a.id);
    expect(preserved.state.meta.r05Attempt).toBeUndefined();
    expect(preserved.state.projects.byId[projectId].name).toBe(original.state.projects.byId[projectId].name);
  } finally { await owner.close(); }
});

test('R05 mobile company with only Projecten saves normally, denies Gantt and returns to management when no modules remain', async ({ browser, request, baseURL }) => {
  test.setTimeout(90_000);
  const tag = unique('r05-mobile-package');
  const email = `${tag}@owner.test`;
  const company = await activeCompany(request, baseURL, `${tag} Projectbureau`, email);
  const setModules = async moduleIds => {
    const response = await request.patch('/api/platform', {
      headers: headers(baseURL), data: { companyId: company.id, moduleIds }
    });
    expect(response.status(), await response.text()).toBe(200);
    expect((await response.json()).company.moduleIds).toEqual(moduleIds);
  };
  await setModules(['projecten']);
  const owner = await browser.newContext({
    baseURL, viewport: { width: 390, height: 844 },
    extraHTTPHeaders: { 'X-CWS-Local-User-Email': email }
  });
  try {
    await selectCompany(owner, baseURL, company.id, email);
    const page = await owner.newPage();
    const moduleRequests = [];
    page.on('request', request => {
      const path = new URL(request.url()).pathname;
      if (/\/layers\/laag(?:3_projecten|4_gantt|9_dashboard)\.html$/.test(path)) moduleRequests.push(path);
    });
    // No explicit app query: mobile boot must choose the allowed module itself.
    await page.goto('/app/', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('body')).toHaveAttribute('data-cws-ready', 'true');
    await expect(page.locator('#appFrame')).toHaveAttribute('data-loaded-app', 'projecten');
    await expect(page.locator('#moduleTitle')).toHaveText('Projecten');
    await expect(page.locator('.company-switch')).toHaveText(company.name);
    await expect(page.locator('#appsGrid [data-app-id="gantt"]')).toHaveCount(0);

    const frame = page.frameLocator('#appFrame');
    const projectId = `${tag}-P1`, projectName = 'Op mobiel opgeslagen met alleen Projecten';
    await expect(frame.locator('html')).toHaveAttribute('data-mobile-mode', 'view');
    await expect(frame.locator('#mobileNewProject')).toBeHidden();
    await page.locator('#mobileTop [data-mobile-action=currentMode]').click();
    await page.locator('#mobileSheet [data-mobile-action=mode]').click();
    await expect(frame.locator('html')).toHaveAttribute('data-mobile-mode', 'edit');
    await frame.locator('#mobileNewProject').click();
    await frame.locator('#npNr').fill(projectId);
    await frame.locator('#npName').fill(projectName);
    const saved = page.waitForResponse(response => {
      if (new URL(response.url()).pathname !== '/api/state' || response.request().method() !== 'PUT') return false;
      const body = response.request().postDataJSON();
      return (body?.state || body)?.projects?.byId?.[projectId]?.name === projectName;
    });
    // Use the real UI/autosave path, including frontend normalization and module guards.
    await frame.locator('#npSave').click();
    const saveResponse = await saved;
    expect(saveResponse.status(), await saveResponse.text()).toBe(200);
    await expect(page.locator('#storagePill')).toHaveText('Alles opgeslagen');
    expect((await readState(owner, company.id)).state.projects.byId[projectId].name).toBe(projectName);
    await page.reload();
    await expect(page.locator('body')).toHaveAttribute('data-cws-ready', 'true');
    await expect(page.locator('#appFrame')).toHaveAttribute('data-loaded-app', 'projecten');
    const card = frame.locator('.mobile-project-card').filter({ hasText: projectId });
    await expect(card).toContainText(projectName);

    await expect(frame.locator('html')).toHaveAttribute('data-mobile-mode', 'view');
    await expect(card.getByRole('button', { name: 'Gantt', exact: true })).toHaveCount(0);
    // A direct route must be refused even though the card omits the unavailable action.
    await page.evaluate(() => window.Router.loadApp('gantt'));
    await expect(page.locator('#toast')).toHaveText('Deze module is niet beschikbaar in je pakket.');
    await expect(page.locator('#appFrame')).toHaveAttribute('data-loaded-app', 'projecten');
    await page.goto('/app/?app=gantt', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('body')).toHaveAttribute('data-cws-ready', 'true');
    await expect(page.locator('#appFrame')).toHaveAttribute('data-loaded-app', 'projecten');
    expect(moduleRequests.length).toBeGreaterThan(0);
    expect(moduleRequests.every(path => path.endsWith('/laag3_projecten.html'))).toBe(true);

    const loadedBeforeRemoval = moduleRequests.length;
    await setModules([]);
    await page.reload();
    await expect(page).toHaveURL(new URL('/beheer/?tab=overzicht&lang=nl', baseURL).href);
    await expect(page.locator('#companyLabel')).toHaveText(company.name);
    await expect(page.getByRole('heading', { name: `Welkom bij ${company.name}`, exact: true })).toBeVisible();
    await expect(page.locator('#appFrame')).toHaveCount(0);
    expect(moduleRequests).toHaveLength(loadedBeforeRemoval);
  } finally { await owner.close(); }
});

test('R05 company settings and private file lifecycle persist without exposing another company file', async ({ page, context, request, baseURL }) => {
  test.setTimeout(90_000);
  const tag = unique('r05-files');
  const a = await activeCompany(request, baseURL, `${tag} Administratie`);
  const b = await activeCompany(request, baseURL, `${tag} Zonder bestanden`);
  await selectCompany(context, baseURL, a.id);
  await openPortal(page, 'instellingen');
  await page.locator('#field-phone').fill('+31 53 123 4567');
  await page.locator('#field-address').fill('Werkplaats 12');
  await page.locator('#field-postalCode').fill('7500 AA');
  await page.locator('#field-city').fill('Enschede');
  await page.locator('#field-invoiceEmail').fill(`${tag}@factuur.test`);
  await page.locator('#field-accentColor').fill('#126fab');
  const updated = apiResponse(page, '/api/company', 'PATCH');
  await page.getByRole('button', { name: 'Wijzigingen opslaan', exact: true }).click();
  expect((await updated).ok()).toBe(true);
  await expect(page.locator('#portalToast')).toHaveText('Bedrijfsgegevens opgeslagen.');
  await page.reload();
  await expect(page.locator('#field-city')).toHaveValue('Enschede');
  await expect(page.locator('#field-invoiceEmail')).toHaveValue(`${tag}@factuur.test`);

  await page.locator('#portalNav [data-tab="bestanden"]').click();
  await expect(page.locator('#fileInput')).toBeAttached();
  const name = `${tag}-werkvoorraad.csv`;
  // More than one D1 chunk, while comfortably below the upload limit.
  const contents = Buffer.from('project,omschrijving\n' + `${tag},Vertrouwelijke werkvoorraad\n`.repeat(1900), 'utf8');
  const uploaded = apiResponse(page, '/api/files', 'POST');
  await page.locator('#fileInput').setInputFiles({ name, mimeType: 'text/csv', buffer: contents });
  const uploadResponse = await uploaded;
  expect(uploadResponse.status(), await uploadResponse.text()).toBe(201);
  const file = (await uploadResponse.json()).file;
  expect(file.sizeBytes).toBe(contents.length);
  const row = page.locator('#portalMain tbody tr').filter({ hasText: name });
  await expect(row).toBeVisible();
  const downloading = page.waitForEvent('download');
  await row.getByRole('link', { name: 'Downloaden', exact: true }).click();
  const download = await downloading;
  expect(download.suggestedFilename()).toBe(name);
  const chunks = [];
  for await (const chunk of await download.createReadStream()) chunks.push(chunk);
  expect(Buffer.concat(chunks).equals(contents)).toBe(true);

  await openPortal(page);
  await companyCard(page, b.name).getByRole('button', { name: 'Beheren', exact: true }).click();
  await page.locator('#portalNav [data-tab="bestanden"]').click();
  await expect(page.getByRole('heading', { name: 'Je documenten op één plek', exact: true })).toBeVisible();
  const foreign = await context.request.get(`/api/files?id=${encodeURIComponent(file.id)}`, { headers: { 'X-CWS-Company': b.id } });
  expect(foreign.status()).toBe(404);
  expect((await foreign.json()).code).toBe('FILE_NOT_FOUND');
  const emptySettings = await context.request.get('/api/company', { headers: { 'X-CWS-Company': b.id } });
  expect((await emptySettings.json()).company.settings.city).toBeUndefined();

  await openPortal(page);
  await companyCard(page, a.name).getByRole('button', { name: 'Beheren', exact: true }).click();
  await page.locator('#portalNav [data-tab="bestanden"]').click();
  await expect(row).toBeVisible();
  const deleteFile = row.getByRole('button', { name: 'Verwijderen', exact: true });
  const question = page.getByRole('alertdialog', { name: 'Bestand verwijderen?' });
  await deleteFile.click();
  await expect(question.locator('#cws-delete-name')).toHaveText(name);
  await question.getByRole('button', { name: 'Annuleren' }).click();
  await expect(question).toHaveCount(0);
  await expect(row).toBeVisible();
  expect((await context.request.get('/api/files?id=' + encodeURIComponent(file.id), {
    headers: { 'X-CWS-Company': a.id }
  })).ok()).toBe(true);
  await deleteFile.click();
  const removed = apiResponse(page, '/api/files', 'DELETE');
  await question.getByRole('button', { name: 'Verwijderen' }).click();
  expect((await removed).ok()).toBe(true);
  await expect(row).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Je documenten op één plek', exact: true })).toBeVisible();
});

test('R05 invitation links, role management and browser recovery data remain bound to the verified user', async ({ browser, page, context, request, baseURL }) => {
  test.setTimeout(120_000);
  const tag = unique('r05-users');
  const company = await activeCompany(request, baseURL, `${tag} Samenwerken`);
  const memberEmail = `${tag}@member.test`;
  await selectCompany(context, baseURL, company.id);
  await openPortal(page, 'gebruikers');
  const first = await invite(page, memberEmail, 'Nieuwe planner');
  const firstToken = new URL(first.inviteUrl).searchParams.get('token');
  const wrongUser = await context.request.get(`/api/invitations?token=${firstToken}`);
  expect(wrongUser.status()).toBe(404);
  const originalRow = page.locator('#portalMain tbody tr').filter({ has: page.locator(`[data-action="resend-invite"][data-id="${first.invitation.id}"]`) });
  const renewed = apiResponse(page, '/api/invitations', 'POST');
  await originalRow.getByRole('button', { name: 'Opnieuw uitnodigen', exact: true }).click();
  const renewal = await renewed;
  expect(renewal.status()).toBe(201);
  const fresh = await renewal.json();
  expect(fresh.inviteUrl).not.toBe(first.inviteUrl);
  await expect(page.locator('#field-inviteUrl')).toHaveValue(fresh.inviteUrl);
  await page.locator('#closeDialog').click();

  const member = await browser.newContext({ baseURL, extraHTTPHeaders: { 'X-CWS-Local-User-Email': memberEmail } });
  try {
    const stale = await member.request.post('/api/invitations', { headers: headers(baseURL, memberEmail), data: { action: 'accept', token: firstToken } });
    expect(stale.status()).toBe(410);
    const memberPage = await member.newPage();
    await memberPage.goto(fresh.inviteUrl);
    await expect(memberPage.getByRole('heading', { name: 'Je bent uitgenodigd', exact: true })).toBeVisible();
    await expect(memberPage.locator('#portalMain')).toContainText(company.name);
    await memberPage.getByRole('button', { name: 'Uitnodiging accepteren', exact: true }).click();
    await expect(memberPage).toHaveURL(/\/beheer\/\?tab=bedrijven&lang=nl$/);
    await expect(companyCard(memberPage, company.name)).toContainText('Planner');
    const acceptedAgain = await member.request.post('/api/invitations', { headers: headers(baseURL, memberEmail), data: { action: 'accept', token: new URL(fresh.inviteUrl).searchParams.get('token') } });
    expect(acceptedAgain.status()).toBe(410);
    const members = await member.request.get('/api/users', { headers: { 'X-CWS-Company': company.id } });
    expect(members.status()).toBe(403);
    const platform = await member.request.get('/api/platform');
    expect(platform.status()).toBe(403);
  } finally { await member.close(); }

  await page.reload();
  const userRow = page.locator('#portalMain tbody tr').filter({ has: page.locator('[data-action="edit-user"]') }).filter({ hasText: memberEmail });
  await userRow.getByRole('button', { name: 'Aanpassen', exact: true }).click();
  await page.locator('#field-role').selectOption('viewer');
  const changed = apiResponse(page, '/api/users', 'PUT');
  await page.locator('#dialogSubmit').click();
  expect((await changed).ok()).toBe(true);
  await expect(userRow).toContainText('Lezer');

  const cancelledEmail = `${tag}-cancelled@member.test`;
  const cancel = await invite(page, cancelledEmail, 'Ingetrokken medewerker');
  page.once('dialog', dialog => dialog.accept());
  const revoked = apiResponse(page, '/api/invitations', 'POST');
  await page.locator(`[data-action="revoke-invite"][data-id="${cancel.invitation.id}"]`).click();
  expect((await revoked).ok()).toBe(true);
  const cancelledToken = new URL(cancel.inviteUrl).searchParams.get('token');
  const cancelled = await request.post('/api/invitations', { headers: headers(baseURL, cancelledEmail), data: { action: 'accept', token: cancelledToken } });
  expect(cancelled.status()).toBe(410);

  // Use one physical browser profile for both identities so this verifies the key namespace,
  // rather than merely relying on separate browser profiles to isolate storage.
  const ownerApp = await context.newPage();
  await openPlanning(ownerApp, company.name);
  const projectId = `${tag}-shared`;
  await addProject(ownerApp, projectId, 'Gedeelde definitieve planning');
  const ownerKey = cacheKey(ADMIN, company.id);
  const secretId = `${tag}-owner-draft`;
  await ownerApp.evaluate(({ key, id }) => {
    const state = JSON.parse(localStorage.getItem(key));
    state.projects.byId[id] = { id, nr: id, name: 'Privé herstelconcept van eigenaar' };
    state.projects.order.push(id);
    localStorage.setItem(key, JSON.stringify(state));
  }, { key: ownerKey, id: secretId });
  await ownerApp.close();
  await context.setExtraHTTPHeaders({ 'X-CWS-Local-User-Email': memberEmail });
  await page.goto('/app/');
  await expect(page.locator('body')).toHaveAttribute('data-cws-ready', 'true');
  expect(await page.evaluate(() => CWS.getCurrentUser().email)).toBe(memberEmail);
  expect(await page.evaluate(() => CWS.getCurrentUser().role)).toBe('viewer');
  expect(await page.evaluate(id => Boolean(CWS.getState().projects.byId[id]), secretId)).toBe(false);
  expect(await page.evaluate(id => CWS.getState().projects.byId[id].name, projectId)).toBe('Gedeelde definitieve planning');
  const memberKey = cacheKey(memberEmail, company.id);
  await expect.poll(() => page.evaluate(key => Boolean(localStorage.getItem(key)), memberKey)).toBe(true);
  const storage = await page.evaluate(([owner, member, secret]) => ({
    ownerHasDraft: Boolean(JSON.parse(localStorage.getItem(owner)).projects.byId[secret]),
    memberHasDraft: Boolean(JSON.parse(localStorage.getItem(member)).projects.byId[secret])
  }), [ownerKey, memberKey, secretId]);
  expect(storage).toEqual({ ownerHasDraft: true, memberHasDraft: false });
  const forbidden = await page.evaluate(async () => {
    const current = await fetch('/api/state?payload=raw-state');
    const response = await fetch('/api/state', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ state: await current.json(), baseVersion: Number(current.headers.get('X-CWS-Version')) }) });
    return response.status;
  });
  expect(forbidden).toBe(403);
});

test('R05 public website enquiry is received, visible only to the platform owner and updated through the portal', async ({ browser, page, request, baseURL }) => {
  const tag = unique('r05-contact');
  const visitor = await browser.newContext({ baseURL });
  let enquiryId;
  try {
    const contact = await visitor.newPage();
    await contact.goto('/contact/');
    await contact.getByLabel('Naam *', { exact: true }).fill(`Aanvrager ${tag}`);
    await contact.getByLabel('Bedrijf *', { exact: true }).fill(`Werkplaats ${tag}`);
    await contact.getByLabel('E-mailadres *', { exact: true }).fill(`${tag}@prospect.test`);
    await contact.getByLabel('Waar gaat uw vraag over?', { exact: true }).selectOption('demo');
    await contact.getByLabel('Uw vraag *', { exact: true }).fill(`Graag een demonstratie voor onze productieplanning. Referentie ${tag}.`);
    await contact.locator('input[name=contactConsent]').check();
    const submitted = apiResponse(contact, '/api/enquiries', 'POST');
    await contact.getByRole('button', { name: 'Verstuur uw aanvraag', exact: true }).click();
    const response = await submitted;
    expect(response.status(), await response.text()).toBe(201);
    enquiryId = (await response.json()).id;
    await expect(contact.locator('#contact-form .form-status')).toContainText(enquiryId);
    await expect(contact.locator('#contact-form .form-status')).toContainText('Uw aanvraag is ontvangen');
  } finally { await visitor.close(); }

  const denied = await request.get('/api/enquiries', { headers: { 'X-CWS-Local-User-Email': `${tag}@prospect.test` } });
  expect(denied.status()).toBe(403);
  await openPortal(page, 'aanvragen');
  const row = page.locator('#portalMain tbody tr').filter({ hasText: `Aanvrager ${tag}` });
  await expect(row).toContainText('Nieuw');
  await row.getByRole('button', { name: 'Bekijken', exact: true }).click();
  await expect(page.locator('#dialogBody')).toContainText(`Referentie ${tag}.`);
  await page.locator('#field-status').selectOption('contacted');
  const updated = apiResponse(page, '/api/enquiries', 'PATCH');
  await page.locator('#dialogSubmit').click();
  expect((await updated).ok()).toBe(true);
  await expect(row).toContainText('In behandeling');
  await page.reload();
  await expect(row).toContainText('In behandeling');
  const persisted = await request.get('/api/enquiries');
  const enquiry = (await persisted.json()).enquiries.find(item => item.id === enquiryId);
  expect(enquiry).toMatchObject({ name: `Aanvrager ${tag}`, email: `${tag}@prospect.test`, interest: 'demo', status: 'contacted' });
});
