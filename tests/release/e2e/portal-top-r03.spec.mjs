import {test, expect} from '@playwright/test';

const admin = 'local-admin@cws.test';
const tabs = [
  'overzicht','bedrijven','bestanden','gebruikers','abonnement','gegevens','instellingen','support',
  'platform','centralegebruikers','betalingen','aanvragen','dataverzoeken','betaalinstellingen'
];

async function submit(request, baseURL, endpoint, data, headers={}) {
  expect(['localhost','127.0.0.1']).toContain(new URL(baseURL).hostname);
  const response = await request.post('/api/'+endpoint, {data, headers:{Origin:baseURL,...headers}});
  expect(response.ok(), await response.text()).toBe(true);
  return response.json();
}

async function setup(context, baseURL) {
  const {company} = await submit(context.request, baseURL, 'platform', {
    name:'CWS · Projecten en werkvoorbereiding', ownerEmail:admin, contactEmail:admin, status:'active'
  });
  await submit(context.request, baseURL, 'companies', {action:'select',companyId:company.id});
  return company;
}

async function checkBar(page, selected, expected) {
  const nav = page.locator('#portalNav');
  const current = nav.locator('[aria-current=page]');
  await expect(current).toHaveAttribute('data-tab', selected);
  await expect(page.locator('#portalMain h1')).toBeVisible();
  await expect(page.locator('#portalMain [data-action=retry]')).toHaveCount(0);
  await expect(page.locator('aside.portal-aside')).toHaveCount(0);
  expect(await nav.locator('a').evaluateAll(links => links.map(link => link.dataset.tab))).toEqual(expected);
  await expect.poll(() => nav.evaluate(nav => {
    const rect = element => element.getBoundingClientRect();
    const strip = rect(nav);
    const item = rect(nav.querySelector('[aria-current=page]'));
    return {
      above: strip.bottom <= rect(document.querySelector('main')).top,
      horizontal: [...nav.children].every(link=>rect(link).top===item.top),
      selectedVisible: item.left >= strip.left-1 && item.right <= strip.right+1,
      fits: document.documentElement.scrollWidth <= document.documentElement.clientWidth+1,
      white: getComputedStyle(document.documentElement).backgroundColor === 'rgb(255, 255, 255)'
    };
  })).toEqual({above:true, horizontal:true, selectedVisible:true, fits:true, white:true});
}

for (const [lang, prev, next] of [
  ['nl','Vorige menu-items','Volgende menu-items'],
  ['en','Previous menu items','Next menu items'],
  ['de','Vorherige Menüpunkte','Nächste Menüpunkte']
]) test('91003 management top navigation and company dialog in '+lang, async ({page,context,baseURL}, info) => {
  const company = await setup(context,baseURL);
  await page.goto('/beheer/?lang='+lang+'&tab=bedrijven');
  await expect(page.locator('#companyLabel')).toHaveText(company.name);
  await page.evaluate(() => document.fonts.ready);
  await expect(page.locator('#navPrevious')).toHaveAttribute('aria-label',prev);
  await expect(page.locator('#navNext')).toHaveAttribute('aria-label',next);
  for (const width of [1440, 768, 390, 320]) {
    await page.setViewportSize({width,height:844});
    await checkBar(page,'bedrijven',tabs);
    await page.screenshot({path:info.outputPath('portal-'+lang+'-'+width+'.png')});
  }
  await page.locator('[data-action=new-company]').first().click();
  await expect(page.locator('#portalDialog')).toBeVisible();
  expect(await page.locator('#portalDialog').evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1);
  await page.locator('#closeDialog').click();
  const nextButton=page.locator('#navNext');
  const prevButton=page.locator('#navPrevious');
  await expect(nextButton).toBeEnabled();
  await nextButton.click();
  await expect(prevButton).toBeEnabled();
  await prevButton.click();
  await expect(prevButton).toBeDisabled();
  await page.locator('#portalNav [data-tab=betaalinstellingen]').click();
  await checkBar(page,'betaalinstellingen',tabs);
  await expect(nextButton).toBeDisabled();
  await page.goBack();
  await checkBar(page,'bedrijven',tabs);
  await page.locator('#portalNav [data-tab=bestanden]').focus();
  await page.keyboard.press('Enter');
  await checkBar(page,'bestanden',tabs);
  await expect(page.locator('#portalNav [aria-current=page]')).toBeFocused();
  await page.goto('/beheer/?lang='+lang+'&tab=dossier&companyId='+company.id);
  await checkBar(page,'platform',tabs);
});

test('91003 management menu follows the selected membership, including an invited viewer', async ({page,context,baseURL,browser},info) => {
  const company=await setup(context,baseURL);
  const email='viewer-'+crypto.randomUUID()+'@example.test';
  const {inviteUrl}=await submit(page.request,baseURL,'invitations', {
    action:'create',email,displayName:'Viewer',role:'viewer'
  }, {'X-CWS-Company':company.id});
  const viewer=await browser.newContext({baseURL,extraHTTPHeaders:{'X-CWS-Local-User-Email':email}});
  try {
    const p=await viewer.newPage();
    await p.goto('/beheer/?lang=nl&tab=bedrijven');
    await checkBar(p,'bedrijven',tabs.slice(0,2));
    await expect(p.locator('.nav-scroll:visible')).toHaveCount(0);
    await submit(viewer.request,baseURL,'invitations',{action:'accept',token:new URL(inviteUrl).searchParams.get('token')});
    await submit(viewer.request,baseURL,'companies',{action:'select',companyId:company.id});
    await p.setViewportSize({width:390,height:844});
    await p.goto('/beheer/?lang=nl&tab=overzicht');
    const viewerTabs=[...tabs.slice(0,3),'support'];
    await checkBar(p,'overzicht',viewerTabs);
    await p.screenshot({path:info.outputPath('portal-viewer.png')});
    await p.locator('#portalNav [data-tab=support]').click();
    await checkBar(p,'support',viewerTabs);
    await expect(p.locator('#supportTable,[data-action=new-ticket],[data-action=start-support]')).toHaveCount(0);
    await p.locator('[data-action=grant-support]').click();
    await expect(p.locator('#field-targetEmail option')).toHaveCount(1);
    await expect(p.locator('#field-targetEmail')).toHaveValue(email);
    await expect(p.locator('input[name=confirmed]')).not.toBeChecked();
    await p.locator('#closeDialog').click();
    const headers={'X-CWS-Company':company.id,Origin:baseURL};
    expect((await viewer.request.get('/api/support',{headers})).status()).toBe(403);
    const denied=await viewer.request.post('/api/support-sessions',{headers,data:{
      action:'grant',targetEmail:admin,minutes:30,reason:'Wrong target',
      confirmation:'TOESTEMMING '+company.name,confirmed:true
    }});
    expect(denied.status()).toBe(403);
    expect((await denied.json()).code).toBe('SUPPORT_TARGET_FORBIDDEN');
    const consent=await viewer.request.get('/api/support-sessions?options=1',{headers});
    expect(await consent.json()).toMatchObject({targets:[{email}],consents:[],sessions:[]});
    await p.goto('/beheer/?tab=platform');
    await expect(p.locator('#portalMain .loading-panel')).toHaveCount(0);
    await expect(p.locator('#portalNav [data-tab=platform],#platformTable,[data-action=platform-create]')).toHaveCount(0);
  } finally { await viewer.close(); }
});
