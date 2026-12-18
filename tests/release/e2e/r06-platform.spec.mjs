import {test,expect} from '@playwright/test';
const ADMIN='local-admin@cws.test';
const unique=s=>`${s}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2,6)}`;
const apiResponse=(p,path,method)=>p.waitForResponse(r=>new URL(r.url()).pathname===path&&r.request().method()===method);
async function create(request,baseURL,name,ownerEmail=ADMIN){const r=await request.post('/api/platform',{headers:{Origin:baseURL},data:{name,contactEmail:ownerEmail,ownerEmail,status:'active'}});expect(r.status(),await r.text()).toBe(201);return (await r.json()).company;}
async function select(context,baseURL,id){const r=await context.request.post('/api/companies',{headers:{Origin:baseURL},data:{action:'select',companyId:id}});expect(r.status()).toBe(200);}
async function portal(page,tab){await page.goto('/beheer/?tab='+tab);await expect(page.locator('#portalMain .loading-panel')).toHaveCount(0);await expect(page.locator('#accountLabel')).not.toHaveText('Account laden…');}
async function evidence(page,testInfo,name){await page.evaluate(async()=>{await document.fonts.ready;await Promise.all(document.getAnimations().map(a=>a.finished.catch(()=>{})));});await page.screenshot({path:testInfo.outputPath(name),fullPage:true});}
async function submitDialog(page,path,method){const response=apiResponse(page,path,method);await page.locator('#dialogSubmit').click();const r=await response;expect(r.ok(),await r.text()).toBe(true);return r.json();}

test('R06 platform filtering, selected CSV export and full dossier save real company metadata',async({page,context,request,baseURL},testInfo)=>{
  const name=unique('R06 Werkplaats'),company=await create(request,baseURL,name);await select(context,baseURL,company.id);
  await portal(page,'platform');await page.locator('#field-companySearch').fill(name);await expect(page.locator('#platformTable tbody tr:visible')).toHaveCount(1);
  const searched=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/platform'&&new URL(r.url()).searchParams.get('q')===name);await page.locator('#companyFilters').getByRole('button',{name:'Zoeken',exact:true}).click();expect((await searched).ok()).toBe(true);await expect(page.locator('#platformTable tbody tr[data-search]')).toHaveCount(1);
  await page.locator('#selectCompanies').check();await expect(page.locator('#companySelection')).toContainText('1 geselecteerd');await expect(page.locator('#platformTable tbody tr.is-selected')).toHaveCount(1);await evidence(page,testInfo,'platform-overview.png');
  const downloading=page.waitForEvent('download');await page.getByRole('button',{name:'Selectie exporteren',exact:true}).click();const download=await downloading;expect(download.suggestedFilename()).toBe('CWS-bedrijven.csv');const parts=[];for await(const chunk of await download.createReadStream())parts.push(chunk);expect(Buffer.concat(parts).toString('utf8')).toContain(name);
  await page.getByRole('button',{name:'Dossier',exact:true}).click();await expect(page.getByRole('heading',{name,exact:true})).toBeVisible();await expect(page.locator('.detail-tabs button')).toHaveCount(6);
  await page.locator('#admin-notes').fill('Afspraak: plannen vanaf vrijgegeven revisie.');const save=apiResponse(page,'/api/platform','PATCH');await page.getByRole('button',{name:'Notities opslaan',exact:true}).click();expect((await save).ok()).toBe(true);
  await page.getByRole('button',{name:'Contactpersoon toevoegen',exact:true}).click();await page.locator('[data-contact-key="name"]').fill('Werkvoorbereider');await page.locator('[data-contact-key="email"]').fill('werkvoorbereiding@example.test');const contacts=apiResponse(page,'/api/platform','PATCH');await page.getByRole('button',{name:'Contactpersonen opslaan',exact:true}).click();expect((await contacts).ok()).toBe(true);
  await page.reload();await expect(page.locator('#admin-notes')).toHaveValue('Afspraak: plannen vanaf vrijgegeven revisie.');await expect(page.locator('[data-contact-key="name"]')).toHaveValue('Werkvoorbereider');
  await page.getByRole('button',{name:'Modules en abonnement',exact:true}).click();
  const groups=page.locator('.module-chips');
  await expect(groups).toHaveCount(2);
  await expect(groups.locator('span')).toHaveCount(18);
  await expect(groups.first().locator('span')).toHaveCount(4);
  await expect(groups.last().locator('span')).toHaveCount(14);
  await expect(groups.getByText('Mijn werk',{exact:true})).toHaveCount(0);
  await expect(groups.first()).not.toContainText('Planbord');
  await expect(groups.last()).toContainText('Planbord');
  await page.getByRole('button',{name:'Gebruik',exact:true}).click();await expect(page.getByRole('heading',{name:'Opslaggebruik',exact:true})).toBeVisible();await page.getByRole('button',{name:'Historie',exact:true}).click();await page.locator('#field-historySearch').fill('platform_company_updated');await expect(page.locator('#historyTable tbody tr:visible')).toHaveCount(2);
  await evidence(page,testInfo,'platform-dossier.png');
  await page.getByRole('button',{name:'Modules en abonnement',exact:true}).click();
  await page.getByRole('button',{name:'Toegang en pakket beheren',exact:true}).click();
  const work=page.locator('input[name=moduleIds][value=mijnwerk]');
  await expect(work).not.toBeChecked();
  await work.check();
  await submitDialog(page,'/api/platform','PATCH');
  await expect(groups.first()).toContainText('Mijn werk');
  await expect(groups.last()).not.toContainText('Mijn werk');
  const detail=await request.get('/api/platform?companyId='+company.id);
  expect((await detail.json()).company.moduleIds).toEqual(['*','mijnwerk']);
});
test('R06 platform onboarding resumes its draft and invites an owner before assigning membership',async({page,request,browser,baseURL},testInfo)=>{
  const name=unique('R06 Nieuwe klant'),email=unique('owner')+'@example.test';
  await portal(page,'platform');await page.getByRole('button',{name:'Bedrijf toevoegen',exact:true}).click();await page.locator('#field-name').fill(name);await page.locator('#field-contactEmail').fill(email);await page.locator('#dialogSubmit').click();await expect(page.locator('#field-ownerEmail')).toBeVisible();await page.locator('#field-ownerEmail').fill(email);await page.locator('#field-ownerName').fill('Eerste eigenaar');await page.locator('#field-personalMessage').fill('Welkom. Je eigen planning staat klaar.');await page.locator('#closeDialog').click();
  await page.reload();await page.getByRole('button',{name:'Bedrijf toevoegen',exact:true}).click();await expect(page.locator('#field-ownerEmail')).toHaveValue(email);await page.locator('#dialogSubmit').click();await expect(page.locator('#dialogBody')).toContainText('Controleer je gegevens');
  const created=await submitDialog(page,'/api/platform','POST');expect(created.initialOwnerPending).toBe(true);await expect(page.locator('#field-inviteUrl')).toHaveValue(created.inviteUrl);
  await expect(page.locator('#dialogBody')).toContainText('Er is geen uitnodigingsmail verstuurd.');
  expect(await page.evaluate(token=>Object.values(sessionStorage).some(value=>value.includes(token)),new URL(created.inviteUrl).searchParams.get('token'))).toBe(false);
  await page.reload();await page.getByRole('button',{name:'Bedrijf toevoegen',exact:true}).click();await expect(page.locator('#dialogBody')).toContainText(name+' staat klaar');await expect(page.locator('#field-inviteUrl')).toHaveCount(0);const reissue=apiResponse(page,'/api/platform','POST');await page.getByRole('button',{name:'Uitnodigingslink vernieuwen',exact:true}).click();const replacement=await(await reissue).json();created.inviteUrl=replacement.inviteUrl;await expect(page.locator('#field-inviteUrl')).toHaveValue(created.inviteUrl);await page.locator('#dialogSubmit').click();
  const detail=await request.get('/api/platform?companyId='+created.company.id);expect((await detail.json()).users).toEqual([]);
  const owner=await browser.newContext({baseURL,viewport:{width:390,height:844},extraHTTPHeaders:{'X-CWS-Local-User-Email':email}});
  try{const p=await owner.newPage();await p.goto(created.inviteUrl);await expect(p.locator('#portalMain')).toContainText('Welkom. Je eigen planning staat klaar.');await p.getByRole('button',{name:'Uitnodiging accepteren',exact:true}).click();await expect(p).toHaveURL(/tab=bedrijven/);await expect(p.locator('.company-card').filter({hasText:name})).toContainText('Beheerder');await evidence(p,testInfo,'onboarding-mobile.png');}finally{await owner.close();}
});
for(const delivery of [
  {status:'sent',text:'De uitnodigingsmail is verstuurd. Controleer of de eerste beheerder deze heeft ontvangen.'},
  {status:'failed',text:'De uitnodigingsmail kon niet worden verstuurd. Deel de link met de bedoelde persoon.'},
])test('owner onboarding shows the returned mail outcome: '+delivery.status,async({page})=>{
  // The integration tests exercise real handlers/provider contracts. This UI
  // probe varies only the delivery response; it never sends external mail.
  await page.route('**/api/platform',async route=>{
    const request=route.request();
    if(request.method()!=='POST'||!request.postDataJSON()?.inviteOwner)return route.continue();
    const response=await route.fetch(),body=await response.json();
    expect(response.status()).toBe(201);
    return route.fulfill({response,json:{...body,emailSent:delivery.status==='sent',deliveryStatus:delivery.status}});
  });
  await portal(page,'platform');await page.getByRole('button',{name:'Bedrijf toevoegen',exact:true}).click();
  await page.locator('#field-name').fill(unique('Mailuitkomst '+delivery.status));
  await page.locator('#field-contactEmail').fill('owner@example.test');await page.locator('#dialogSubmit').click();
  await page.locator('#field-ownerEmail').fill('owner@example.test');await page.locator('#field-ownerName').fill('Eerste eigenaar');await page.locator('#dialogSubmit').click();
  await submitDialog(page,'/api/platform','POST');
  await expect(page.locator('#dialogBody')).toContainText(delivery.text);
  await expect(page.locator('#dialogBody')).not.toContainText('Er is geen uitnodigingsmail verstuurd.');
  await expect(page.locator('#field-inviteUrl')).toBeVisible();
  // A restored draft must retain the recorded delivery outcome, but not its token.
  await page.reload();await page.getByRole('button',{name:'Bedrijf toevoegen',exact:true}).click();
  await expect(page.locator('#dialogBody')).toContainText(delivery.text);
  await expect(page.locator('#field-inviteUrl')).toHaveCount(0);
});
test('R06 central account role edits stay within one selected membership',async({page,context,request,baseURL})=>{
  const tag=unique('R06 Lidmaatschap'),email=unique('member')+'@example.test',a=await create(request,baseURL,tag+' A'),b=await create(request,baseURL,tag+' B');
  for(const c of [a,b]){await select(context,baseURL,c.id);const r=await context.request.put('/api/users',{headers:{Origin:baseURL,'X-CWS-Company':c.id},data:{email,displayName:tag,role:'planner',active:true}});expect(r.ok(),await r.text()).toBe(true);}
  await portal(page,'centralegebruikers');await page.locator('#field-centralSearch').fill(email);await expect(page.locator('#usersTable tbody tr:visible')).toHaveCount(2);const row=page.locator('#usersTable tbody tr').filter({hasText:a.name});await row.getByRole('button',{name:'Lidmaatschap',exact:true}).click();await expect(page.locator('#dialogBody')).toContainText('2 bedrijfslidmaatschap');await expect(page.locator('.membership-list li')).toHaveCount(2);await page.locator('#field-role').selectOption('viewer');await submitDialog(page,'/api/platform-users','PUT');
  const r=await request.get('/api/platform-users?email='+encodeURIComponent(email)),data=await r.json();expect(data.users.find(u=>u.companyId===a.id).role).toBe('viewer');expect(data.users.find(u=>u.companyId===b.id).role).toBe('planner');
});
test('R06 support consent starts a visibly read-only session, blocks writes and ends cleanly',async({page,context,request,baseURL},testInfo)=>{
  const name=unique('R06 Ondersteuning'),company=await create(request,baseURL,name);await select(context,baseURL,company.id);await portal(page,'support');
  await page.getByRole('button',{name:'Tijdelijk toestemming geven',exact:true}).click();await page.locator('#field-reason').fill('Controle van planning');await page.locator('#field-confirmation').fill('TOESTEMMING '+name);await page.locator('input[name=confirmed]').check();await submitDialog(page,'/api/support-sessions','POST');
  await portal(page,'dossier&companyId='+company.id+'&section=support');await page.getByRole('button',{name:'Supportsessie starten',exact:true}).click();await page.locator('#field-reason').fill('Onderzoeken van gemeld planningprobleem');const starting=apiResponse(page,'/api/support-sessions','POST');await page.locator('#dialogSubmit').click();expect((await starting).status()).toBe(201);await expect(page.locator('#supportSessionBanner')).toContainText('alleen lezen');await expect(page.locator('#portalNav [data-tab=platform]')).toHaveCount(0);
  const denied=await page.evaluate(async()=>{const r=await fetch('/api/state',{method:'PUT',headers:{'Content-Type':'application/json'},body:'{}'});return {status:r.status,...await r.json()};});expect(denied.status).toBe(403);expect(denied.code).toBe('SUPPORT_READ_ONLY');
  const boardPage=await context.newPage();
  try{await boardPage.goto('/index.html?app=capaciteit-dagplanning');await expect(boardPage.locator('#cwsSupportBanner')).toBeVisible();const board=boardPage.frameLocator('#appFrame');await expect(board.getByTestId('dayplanning-board')).toHaveAttribute('data-ready','true');await expect(board.getByRole('link',{name:'CWS Materiaal ↗',exact:true})).toHaveCount(0);}finally{await boardPage.close();}
  await evidence(page,testInfo,'support-read-only.png');await page.locator('#supportSessionBanner button').click();await expect(page).toHaveURL(/tab=platform/);await expect(page.locator('#supportSessionBanner')).toHaveCount(0);await expect(page.getByRole('heading',{name:'Platformbeheer',exact:true})).toBeVisible();
});
test('company administrator sees who has support access and can stop it immediately',async({page,context,browser,request,baseURL},testInfo)=>{
  const name=unique('Support zichtbaar'),company=await create(request,baseURL,name);await select(context,baseURL,company.id);await portal(page,'support');
  await expect(page.locator('#supportAccess')).toContainText('geen live beeld van je scherm');await expect(page.locator('#supportSessions')).toContainText('Er zijn nog geen supportsessies.');
  await page.getByRole('button',{name:'Tijdelijk toestemming geven',exact:true}).click();await page.locator('#field-reason').fill('Samen planning controleren');await page.locator('#field-confirmation').fill('TOESTEMMING '+name);await page.locator('input[name=confirmed]').check();const granted=await submitDialog(page,'/api/support-sessions','POST');
  const started=await context.request.post('/api/support-sessions',{headers:{Origin:baseURL},data:{action:'start',companyId:company.id,consentId:granted.consent.id,reason:'Open werk nakijken',confirm:'READ_ONLY'}});expect(started.status(),await started.text()).toBe(201);
  const owner=await browser.newContext({baseURL,viewport:{width:390,height:844},extraHTTPHeaders:{'X-CWS-Local-User-Email':ADMIN}});
  try{
    await select(owner,baseURL,company.id);const p=await owner.newPage();await portal(p,'support');const session=p.locator('#supportSessions [data-support-status="active"]');await expect(session).toHaveCount(1);await expect(session).toContainText(ADMIN);await expect(session).toContainText(name);await expect(session).toContainText('Open werk nakijken');await expect(session).toContainText('Gestart');await expect(session).toContainText('Geldig tot');await expect.poll(()=>p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);await evidence(p,testInfo,'support-wie-kijkt-mee-mobiel.png');
    const stopped=apiResponse(p,'/api/support-sessions','POST');await session.getByRole('button',{name:'Meekijken stoppen',exact:true}).click();expect((await stopped).ok()).toBe(true);await expect(p.locator('#supportSessions [data-support-status="revoked"]')).toContainText('Toestemming ingetrokken');await expect(p.getByRole('button',{name:'Meekijken stoppen',exact:true})).toHaveCount(0);
    const denied=await context.request.get('/api/state');expect(denied.status()).toBe(403);expect((await denied.json()).code).toBe('SUPPORT_SESSION_EXPIRED');
  }finally{await owner.close();await context.request.post('/api/support-sessions',{headers:{Origin:baseURL},data:{action:'end'}});}
});

test('R06 company display name, region and future invoice data persist in the management UI',async({page,context,request,baseURL},testInfo)=>{
  const name=unique('R06 Profiel'),company=await create(request,baseURL,name);await select(context,baseURL,company.id);await portal(page,'instellingen');await page.locator('#field-displayName').fill('Werkplaats Noord');await page.locator('#field-locale').selectOption('en-GB');await page.locator('#field-address').fill('Werkplaats 12');await expect(page.locator('#reportHeaderPreview')).toContainText('Werkplaats Noord');await expect(page.locator('#reportHeaderPreview')).toContainText('Werkplaats 12');const saved=apiResponse(page,'/api/company','PATCH');await page.getByRole('button',{name:'Wijzigingen opslaan',exact:true}).click();expect((await saved).ok()).toBe(true);await page.reload();await expect(page.locator('#field-displayName')).toHaveValue('Werkplaats Noord');await expect(page.locator('#field-name')).toHaveValue(name);
  await evidence(page,testInfo,'company-report-preview.png');
  await expect(page.locator('#field-locale')).toHaveValue('en-GB');await expect(page.locator('html')).toHaveAttribute('lang','en');
  await portal(page,'abonnement');await expect(page.locator('#billingProfileForm')).toBeVisible();await expect(page.locator('html')).toHaveAttribute('lang','en');await expect(page.locator('#portalMain')).toContainText('Managed manually');await expect(page.locator('.plan-card')).toHaveCount(0);await page.locator('#field-billingAddress').fill('Nieuweweg 15');await page.locator('#field-billingPostalCode').fill('7500 AA');await page.locator('#field-billingCity').fill('Enschede');const profile=apiResponse(page,'/api/billing/profile','PUT');await page.getByRole('button',{name:'Save billing details',exact:true}).click();expect((await profile).ok()).toBe(true);await page.reload();await expect(page.locator('#field-billingAddress')).toHaveValue('Nieuweweg 15');
  await page.setViewportSize({width:390,height:844});await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBe(true);await evidence(page,testInfo,'company-profile-mobile.png');
});

test('operator can inspect internal mail separately without a company filter',async({page})=>{
  await portal(page,'platform');
  const response=apiResponse(page,'/api/platform-mail','GET');
  await page.locator('#operator-mail-status summary').click();
  const r=await response;
  expect(r.status()).toBe(200);
  expect(new URL(r.url()).search).toBe('?source=inbox');
  await expect(page.locator('#operator-mail-status [data-mail-status]')).not.toBeEmpty();
});
