import {test as base, expect} from '@playwright/test';
import {DEFAULT_STATE_JSON} from '../../../functions/api/_shared.js';

const ADMIN = 'local-admin@cws.test';
const unique = label => `${label}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
const auth = (baseURL, companyId) => ({Origin: new URL(baseURL).origin, 'X-CWS-Local-User-Email': ADMIN, ...(companyId ? {'X-CWS-Company': companyId} : {})});
const test = base.extend({localOnly: [async ({context, baseURL}, use) => {
  const origin = new URL(baseURL).origin;
  expect(['localhost', '127.0.0.1', '[::1]']).toContain(new URL(baseURL).hostname);
  const external = [];
  await context.route('**/*', route => {
    const url = new URL(route.request().url());
    if (['http:', 'https:'].includes(url.protocol) && url.origin !== origin) { external.push(url.origin + url.pathname); return route.abort('blockedbyclient'); }
    return route.continue();
  });
  await use();
  expect(external).toEqual([]);
}, {auto: true}]});

async function company(request, baseURL, label, status = 'active') {
  const response = await request.post('/api/platform', {headers: auth(baseURL), data: {name: unique(label), ownerEmail: ADMIN, contactEmail: ADMIN, status}});
  expect(response.status(), await response.text()).toBe(201);
  return (await response.json()).company;
}
async function internalCompany(context, baseURL) {
  const response = await context.request.get('/api/companies', {headers: auth(baseURL)});
  expect(response.ok(), await response.text()).toBe(true);
  const company = (await response.json()).companies.find(item => item.id === 'internal');
  expect(company, 'Resources en rollenrechten worden getest in de interne ontwikkelomgeving.').toBeTruthy();
  return company;
}
async function select(context, baseURL, id) {
  const response = await context.request.post('/api/companies', {headers: auth(baseURL), data: {action: 'select', companyId: id}});
  expect(response.ok(), await response.text()).toBe(true);
}
async function portal(page, query) {
  await page.goto('/beheer/?' + query, {waitUntil: 'domcontentloaded'});
  await expect(page.locator('#accountLabel')).not.toHaveText('Account laden…');
  await expect(page.locator('#portalMain .loading-panel')).toHaveCount(0);
}
async function seedPlanning(context, baseURL, id) {
  const before = await context.request.get('/api/state?payload=raw-state', {headers: auth(baseURL, id)});
  expect(before.ok()).toBe(true);
  const state = JSON.parse(DEFAULT_STATE_JSON);
  state.projects = {order: ['KEEP'], byId: {KEEP: {id: 'KEEP', nr: 'INV-01', name: 'Planning vóór uitnodiging', status: 'In te plannen', client: 'Fictieve klant', needHours: 0}}, deptHours: []};
  state.settings.tables.departments = [{id: 'ENG', name: 'Engineering', active: true}];
  state.departments = {order: ['ENG'], byId: {ENG: {id: 'ENG', name: 'Engineering', active: true}}};
  state.resources = {order: ['EMP'], byId: {EMP: {id: 'EMP', name: 'Fictieve medewerker', email: 'resource@example.test', type: 'employee', dept: 'ENG', daily: 8}}};
  const version = Number(before.headers()['x-cws-version']);
  const saved = await context.request.put('/api/state', {headers: {...auth(baseURL, id), 'X-CWS-Destructive-Intent': 'import', 'X-CWS-Destructive-Confirm': String(version)}, data: {baseVersion: version, state}});
  expect(saved.ok(), await saved.text()).toBe(true);
}
async function openApp(page, module) {
  await page.goto('/index.html?app=' + module, {waitUntil: 'domcontentloaded'});
  await expect(page.locator('body')).toHaveAttribute('data-cws-ready', 'true');
  await expect(page.locator('#appFrame')).toHaveAttribute('data-loaded-app', module);
  return page.frameLocator('#appFrame');
}

test('stale order return displays only the selected company subscription and removes the unusable order link', async ({page, context, request, baseURL}) => {
  const selected = await company(request, baseURL, 'Ordercontext');
  await select(context, baseURL, selected.id);
  const orderId = crypto.randomUUID();
  const result = page.waitForResponse(response => new URL(response.url()).pathname === '/api/billing/status');
  await portal(page, 'tab=abonnement&orderId=' + orderId);
  const response = await result;
  expect(response.status()).toBe(404);
  expect((await response.json()).code).toBe('ORDER_NOT_FOUND');
  expect(response.request().headers()['x-cws-company']).toBe(selected.id);
  await expect(page.getByRole('heading', {name: 'Abonnement en facturen', exact: true})).toBeVisible();
  await expect(page.locator('#companyLabel')).toHaveText(selected.name);
  await expect(page.locator('#billingProfileForm')).toBeVisible();
  await expect(page.locator('#portalMain')).toContainText('Deze betaalverwijzing is niet beschikbaar voor het gekozen bedrijf.');
  await expect(page.locator('#portalMain')).not.toContainText('Dit onderdeel is niet beschikbaar');
  await expect(page.locator('#portalMain')).not.toContainText(orderId);
  expect(new URL(page.url()).searchParams.has('orderId')).toBe(false);
});

test('a valid same-company payment return still retains and renders its status', async ({page, context, request, baseURL}) => {
  const selected = await company(request, baseURL, 'Geldige betaalcontext');
  await select(context, baseURL, selected.id);
  const id = crypto.randomUUID();
  // UI contract only; this deliberately does not create a provider payment.
  await page.route('**/api/billing/status?orderId=' + id, route => route.fulfill({status: 200, contentType: 'application/json', body: JSON.stringify({ok: true, order: {id, companyId: selected.id, mode: 'test', status: 'paid', fulfillmentStatus: 'test_completed'}})}));
  await portal(page, 'tab=abonnement&orderId=' + id);
  await expect(page.locator('#portalMain')).toContainText('TEST · Betaalstatus: Betaald');
  await expect(page.locator('#billingProfileForm')).toBeVisible();
  expect(new URL(page.url()).searchParams.get('orderId')).toBe(id);
  await page.locator('#portalNav [data-tab="overzicht"]').click();
  await expect(page.getByRole('heading', {name: 'Welkom bij ' + selected.name, exact: true})).toBeVisible();
  expect(new URL(page.url()).searchParams.has('orderId')).toBe(false);
});

test('switching to a pending company clears old order and dossier parameters before opening its subscription', async ({page, context, request, baseURL}) => {
  const first = await company(request, baseURL, 'Oorspronkelijk bedrijf');
  const second = await company(request, baseURL, 'Nieuw wachtend bedrijf', 'pending');
  await select(context, baseURL, first.id);
  const statusCalls = [];
  page.on('request', r => {if (new URL(r.url()).pathname === '/api/billing/status') statusCalls.push(r.url());});
  await portal(page, 'tab=bedrijven&orderId=old-order&companyId=' + first.id + '&section=betalingen');
  await page.locator('.company-card').filter({has: page.getByRole('heading', {name: second.name, exact: true})}).getByRole('button', {name: 'Inrichting bekijken', exact: true}).click();
  await expect(page.getByRole('heading', {name: 'Abonnement en facturen', exact: true})).toBeVisible();
  await expect(page.locator('#companyLabel')).toHaveText(second.name);
  await expect(page.locator('#billingProfileForm')).toBeVisible();
  for (const key of ['orderId', 'companyId', 'section', 'invite', 'expectedCompany']) expect(new URL(page.url()).searchParams.has(key)).toBe(false);
  expect(statusCalls).toEqual([]);
});

test('creating a company from an old return URL cannot carry that order into the new company', async ({page, context, request, baseURL}) => {
  const first = await company(request, baseURL, 'Oude aanmaakcontext');
  await select(context, baseURL, first.id);
  const statusCalls = [];
  page.on('request', r => {if (new URL(r.url()).pathname === '/api/billing/status') statusCalls.push(r.url());});
  await portal(page, 'tab=bedrijven&orderId=old-order&companyId=' + first.id + '&section=betalingen');
  await page.getByRole('button', {name: 'Bedrijf toevoegen', exact: true}).click();
  const name = unique('Nieuw zelfstandig bedrijf');
  await page.locator('#field-name').fill(name);
  await page.locator('#field-displayName').fill('Testbeheerder');
  await page.locator('#dialogSubmit').click();
  await expect(page.locator('#dialogBody')).toContainText('Je geverifieerde account wordt beheerder');
  await page.locator('#dialogSubmit').click();
  await expect(page.locator('#dialogBody')).toContainText('Controleer je gegevens');
  const created = page.waitForResponse(response => new URL(response.url()).pathname === '/api/companies' && response.request().method() === 'POST');
  await page.locator('#dialogSubmit').click();
  expect((await created).status()).toBe(201);
  await expect(page.locator('#dialogSubmit')).toHaveText('Afronden');
  for (const key of ['orderId', 'companyId', 'section']) expect(new URL(page.url()).searchParams.has(key)).toBe(false);
  await page.locator('#dialogSubmit').click();
  await expect(page.locator('#companyLabel')).toHaveText(name);
  await page.locator('#portalNav [data-tab="abonnement"]').click();
  await expect(page.getByRole('heading', {name: 'Abonnement en facturen', exact: true})).toBeVisible();
  await expect(page.locator('#billingProfileForm')).toBeVisible();
  expect(statusCalls).toEqual([]);
});

test('an invite link for another company stops at explicit company choice without opening an invitation', async ({page, context, request, baseURL}) => {
  const first = await company(request, baseURL, 'Verwachte uitnodigingscontext');
  const selected = await company(request, baseURL, 'Actuele uitnodigingscontext');
  await select(context, baseURL, selected.id);
  const reads = [];
  page.on('request', r => {const path = new URL(r.url()).pathname;if (['/api/users', '/api/invitations', '/api/state'].includes(path)) reads.push(path);});
  await portal(page, 'tab=gebruikers&invite=1&expectedCompany=' + first.id);
  await expect(page.getByRole('heading', {name: 'Jouw bedrijven', exact: true})).toBeVisible();
  await expect(page.locator('#portalDialog')).not.toBeVisible();
  await expect(page.locator('#portalToast')).toContainText('Je bedrijfskeuze is gewijzigd');
  expect(new URL(page.url()).searchParams.get('tab')).toBe('bedrijven');
  expect(new URL(page.url()).searchParams.has('invite')).toBe(false);
  expect(new URL(page.url()).searchParams.has('expectedCompany')).toBe(false);
  expect(reads).toEqual([]);
  await page.reload();
  await expect(page.getByRole('heading', {name: 'Jouw bedrijven', exact: true})).toBeVisible();
});

for (const module of ['rollenrechten', 'resources']) test('primary invitation from ' + module + ' opens real company invitation and preserves pending planning edits', async ({page, context, baseURL}) => {
  const selected = await internalCompany(context, baseURL);
  await select(context, baseURL, selected.id);
  await seedPlanning(context, baseURL, selected.id);
  const navigation = [];
  page.on('request', r => {if (r.isNavigationRequest() && new URL(r.url()).pathname === '/beheer/') navigation.push(new URL(r.url()));});
  const frame = await openApp(page, module);
  const changed = await page.evaluate(() => CWS.mutate('project_updated', {projectId: 'KEEP'}, draft => {draft.projects.byId.KEEP.name = 'Wijziging vóór gebruikersbeheer';}));
  expect(changed.ok).toBe(true);
  await frame.getByRole('button', {name: 'Medewerker uitnodigen', exact: true}).click();
  await expect(page).toHaveURL(/\/beheer\//);
  await expect(page.locator('#dialogTitle')).toHaveText('Medewerker uitnodigen');
  await expect(page.locator('#companyLabel')).toHaveText(selected.name);
  expect(navigation.at(-1).searchParams.get('expectedCompany')).toBe(selected.id);
  expect(navigation.at(-1).searchParams.get('invite')).toBe('1');
  expect(new URL(page.url()).searchParams.has('invite')).toBe(false);
  const state = await context.request.get('/api/state?payload=raw-state', {headers: auth(baseURL, selected.id)});
  expect((await state.json()).projects.byId.KEEP.name).toBe('Wijziging vóór gebruikersbeheer');
  const email = unique('collega') + '@example.test';
  await page.locator('#field-displayName').fill('Nieuwe fictieve collega');
  await page.locator('#field-email').fill(email);
  await page.locator('#field-role').selectOption('planner');
  const saved = page.waitForResponse(response => new URL(response.url()).pathname === '/api/invitations' && response.request().method() === 'POST');
  await page.locator('#dialogSubmit').click();
  const response = await saved;
  expect(response.status()).toBe(201);
  const invitation = await response.json();
  expect(invitation.emailSent).toBe(false);
  expect(invitation.deliveryStatus).toBe('not_configured');
  await expect(page.locator('#dialogTitle')).toHaveText('Persoonlijke uitnodigingslink');
  await expect(page.locator('#field-inviteUrl')).toHaveValue(invitation.inviteUrl);
  const invitations = await context.request.get('/api/invitations', {headers: auth(baseURL, selected.id)});
  expect((await invitations.json()).invitations.some(row => row.email === email && row.status === 'pending')).toBe(true);
  const users = await context.request.get('/api/users', {headers: auth(baseURL, selected.id)});
  expect((await users.json()).users.some(user => user.email === email)).toBe(false);
});

test('an unsaved planning error keeps the invitation action in the app rather than losing edits', async ({page, context, baseURL}) => {
  const selected = await internalCompany(context, baseURL);
  await select(context, baseURL, selected.id);
  await seedPlanning(context, baseURL, selected.id);
  const frame = await openApp(page, 'rollenrechten');
  await page.route(url => url.pathname === '/api/state', route => route.request().method() === 'PUT' ? route.fulfill({status: 503, contentType: 'application/json', body: JSON.stringify({ok: false, code: 'TEST_STORAGE_UNAVAILABLE', error: 'Test: opslag niet bereikbaar.'})}) : route.continue());
  await page.evaluate(() => CWS.mutate('project_updated', {projectId: 'KEEP'}, draft => {draft.projects.byId.KEEP.name = 'Nog niet opgeslagen';}));
  await frame.getByRole('button', {name: 'Medewerker uitnodigen', exact: true}).click();
  await expect.poll(() => page.evaluate(() => CWS.storageStatus.lastError)).toBe('Test: opslag niet bereikbaar.');
  expect(new URL(page.url()).pathname).toBe('/index.html');
  expect(await page.evaluate(() => CWS.getState().projects.byId.KEEP.name)).toBe('Nog niet opgeslagen');
  expect(await page.evaluate(() => CWS.storageStatus.unsynced)).toBe(true);
  const saved = await context.request.get('/api/state?payload=raw-state', {headers: auth(baseURL, selected.id)});
  expect((await saved.json()).projects.byId.KEEP.name).toBe('Planning vóór uitnodiging');
});

test('R04 company access review separates billed seats and guests, flags expiries and previews shared boards',async({page,context,request,baseURL})=>{
  const selected=await company(request,baseURL,'Access R04');
  await select(context,baseURL,selected.id);
  const mutations=[];
  const data={ok:true,companyId:selected.id,users:[
    {email:'admin@example.test',displayName:'Admin',role:'admin',active:true,accessScope:'company'},
    {email:'guest@example.test',displayName:'Partner',role:'viewer',active:true,accessScope:'projects'},
    {email:'empty@example.test',displayName:'Zonder project',role:'viewer',active:true,accessScope:'projects'}],
    access:{projects:[{id:'P1',nr:'001',name:'Montage'},{id:'P2',nr:'002',name:'Nieuwe planning'},{id:'P3',nr:'003',name:'Derde planning'}],departments:[{id:'D',name:'Montage'}],
      grants:[{email:'guest@example.test',projectId:'P1',role:'viewer',scopeKind:'project',departmentIds:[],expiresAt:new Date(Date.now()+7*86400000).toISOString()}],
      boards:[{email:'guest@example.test',boardId:'B',name:'Weekbord'}],occupied:[{email:'guest@example.test',projectId:'P1'}],seats:{active:1,pending:1,limit:5,available:3},
      companyModules:['projecten','gantt','capaciteit','instellingen'],projectModules:['gantt']}};
  await page.route(url=>url.pathname==='/api/users',async route=>{
    if(route.request().method()!=='GET')mutations.push(route.request().postDataJSON());
    await route.fulfill({json:data});
  });
  await portal(page,'tab=gebruikers');
  await expect(page.locator('#portalMain')).toContainText('Bedrijfsaccounts (betaald)');
  await expect(page.locator('#portalMain')).toContainText('1 / 5');
  await expect(page.locator('#portalMain')).toContainText('Actieve projectgasten');
  await page.selectOption('#field-accessHealth','expiring');
  await expect(page.locator('#companyUsersTable tbody tr:visible')).toHaveCount(1);
  await page.locator('#companyUsersTable tbody tr:visible [data-action=preview-user]').click();
  await expect(page.locator('#dialogBody')).toContainText('Weekbord');
  await expect(page.locator('#dialogBody')).toContainText('Alleen bekijken');
  await page.locator('#dialogSubmit').click();
  await page.selectOption('#field-accessHealth','unassigned');
  await expect(page.locator('#companyUsersTable tbody tr:visible')).toContainText('Zonder project');
  expect(mutations).toEqual([]);
  await page.locator('#companyUsersTable tbody tr:visible [data-action=assign-projects]').click();
  await page.locator('[name=projectIds][value=P2]').check();
  await page.locator('[name=projectIds][value=P3]').check();
  await page.selectOption('#field-batchRole','member');
  await page.selectOption('#field-batchScope','own');
  await page.locator('#dialogSubmit').click();
  await expect(page.locator('#dialogBody')).toContainText('Nieuwe planning');
  expect(mutations).toEqual([]);
  await page.locator('#dialogSubmit').click();
  await expect.poll(()=>mutations.length).toBe(1);
  expect(mutations[0]).toMatchObject({action:'assignProjects',email:'empty@example.test',projectIds:['P2','P3'],projectRole:'member',scopeKind:'own'});
});

test('R05 access settings controls send explicit module, group and project policy changes',async({page,context,request,baseURL})=>{
  const selected=await company(request,baseURL,'Access R05');await select(context,baseURL,selected.id);
  const mutations=[];const data={ok:true,companyId:selected.id,users:[
    {email:'admin@example.test',displayName:'Admin',role:'admin',active:true,accessScope:'company'},
    {email:'guest@example.test',displayName:'Partner',role:'viewer',active:true,accessScope:'projects',moduleRights:{}}],
    access:{projects:[{id:'P1',nr:'001',name:'Montage'}],departments:[],grants:[],boards:[],occupied:[],groups:[],policies:[],
      seats:{active:1,pending:0,limit:5,available:4},companyModules:['projecten','gantt','capaciteit','instellingen'],projectModules:['gantt'],moduleCatalog:['gantt']}};
  await page.route(url=>url.pathname==='/api/users',async route=>{
    if(route.request().method()!=='GET')mutations.push(route.request().postDataJSON());
    await route.fulfill({json:data});
  });
  await portal(page,'tab=gebruikers');
  await expect(page.locator('[data-action=module-rights]')).toHaveCount(1);
  await page.locator('[data-action=module-rights]').click();
  await page.locator('#field-module-gantt').selectOption('view');
  await page.locator('#dialogSubmit').click();await expect(page.locator('#portalDialog')).not.toBeVisible();
  expect(mutations[0]).toMatchObject({action:'saveModuleRights',email:'guest@example.test',moduleRights:{gantt:'view'},expectedRights:{}});
  await page.locator('[data-action=new-group]').click();
  await page.locator('#field-groupName').fill('Montagepartners');
  await page.locator('[name=groupEmails][value="guest@example.test"]').check();
  await page.locator('#dialogSubmit').click();await expect(page.locator('#portalDialog')).not.toBeVisible();
  expect(mutations[1]).toMatchObject({action:'saveUserGroup',name:'Montagepartners',emails:['guest@example.test']});
  await page.locator('[data-action=project-policy]').click();
  await expect(page.locator('[name=autoRevoke]')).not.toBeChecked();
  await page.locator('[name=autoRevoke]').check();
  await page.locator('#dialogSubmit').click();await expect(page.locator('#portalDialog')).not.toBeVisible();
  expect(mutations[2]).toMatchObject({action:'saveProjectPolicy',projectId:'P1',autoRevoke:true,expectedUpdatedAt:null});
});
