import { test as base, expect } from '@playwright/test';

// These journeys use the real local Pages/SQLite server configured by Playwright.
// Never send a contact request, checkout or navigation to an external environment.
const test = base.extend({
  localOnly: [async ({ context, baseURL }, use) => {
    const local = new URL(baseURL);
    expect(['127.0.0.1','localhost','[::1]']).toContain(local.hostname);
    const external = [];
    await context.route('**/*', async route => {
      const url = new URL(route.request().url());
      if (['http:','https:'].includes(url.protocol) && url.origin !== local.origin) {
        external.push(url.origin + url.pathname);
        await route.abort('blockedbyclient');
      } else await route.continue();
    });
    await use();
    expect(external, 'Website and portal must work without external requests').toEqual([]);
  }, { auto:true }]
});

const unique = label => label + '-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2,7);
const responseFor = (page, path, method='GET') => page.waitForResponse(response =>
  new URL(response.url()).pathname === path && response.request().method() === method);

async function noHorizontalOverflow(page) {
  await expect.poll(() => page.evaluate(() => ({
    document: document.documentElement.scrollWidth <= innerWidth + 1,
    body: document.body.scrollWidth <= innerWidth + 1
  })), { message:'The page must fit the viewport; tables and navigation may scroll inside their own containers' })
    .toEqual({document:true,body:true});
}

async function selectFreshCompany(context, baseURL, label) {
  const headers = {Origin:new URL(baseURL).origin,'X-CWS-Local-User-Email':'local-admin@cws.test'};
  const created = await context.request.post('/api/platform', {
    headers, data:{name:label,ownerEmail:'local-admin@cws.test',contactEmail:'local-admin@cws.test',status:'active'}
  });
  expect(created.status(),await created.text()).toBe(201);
  const company = (await created.json()).company;
  const selected = await context.request.post('/api/companies', {headers,data:{action:'select',companyId:company.id}});
  expect(selected.ok(),await selected.text()).toBe(true);
  return company;
}

test('R05 desktop visitor can move 40 hours, see both capacity consequences and restore the example', async ({page}) => {
  await page.setViewportSize({width:1440,height:1000});
  await page.goto('/website/');
  await expect(page.getByRole('heading',{level:1})).toHaveText('Iedereen zijn eigen planning. Samen één afgestemde bouwplanning.',{useInnerText:true});
  await expect(page.locator('main > .home-video-section')).toBeVisible();
  await expect(page.locator('.hero-copy .purchase-actions a[data-trial-link]')).toHaveText('14 dagen gratis proberen');
  await expect(page.locator('.hero-copy .purchase-actions a:not([data-trial-link])')).toHaveText(['Direct bestellen','Bekijk de bouwfilms','Demo aanvragen']);
  const hero = page.getByRole('img',{name:'Bouwkraan boven een gebouw in aanbouw',exact:true});
  await expect.poll(() => hero.evaluate(image=>image.complete&&image.naturalWidth>0)).toBe(true);
  await noHorizontalOverflow(page);
  const workflow = await page.locator('.workflow-art').boundingBox();
  expect(workflow.width / workflow.height).toBeCloseTo(1.28, 1);
  const example = page.locator('[data-planning-demo]');
  await expect(example).toContainText('24 uur te veel');
  await expect(example).toContainText('224 uur gepland');
  await expect(example).toContainText('184 uur · 92%');
  await expect(example.locator('[data-task="Afwerking"] time')).toHaveText(['11-12','11-12']);
  await page.getByRole('button',{name:'Verschuif 40 productie-uren',exact:true}).click();
  await expect(example).toContainText('16 uur ruimte');
  await expect(example).toContainText('184 uur gepland');
  await expect(example).toContainText('224 uur · 112%');
  await expect(example.locator('[data-task="Afwerking"] time')).toHaveText(['14-12','14-12']);
  await expect(example.locator('[data-task="Transport"] time')).toHaveText(['15-12','15-12']);
  await expect(example.locator('[data-task="Staal monteren"] time')).toHaveText(['16-12','21-12']);
  await expect(example.locator('[data-task="Fabricage staal"] time')).toHaveText(['07-12','10-12']);
  await expect(example.locator('.preview-heading')).toContainText('344 uur');
  await expect(example.locator('[data-demo-live][aria-live]')).toContainText('Het knelpunt is verplaatst naar week 51.');
  await page.getByRole('button',{name:'Zet de voorbeeldplanning terug',exact:true}).click();
  await expect(example).toContainText('224 uur gepland');
  await expect(example).toContainText('184 uur · 92%');
  await expect(example.locator('[data-task="Afwerking"] time')).toHaveText(['11-12','11-12']);
  await expect(example.locator('[data-task="Staal monteren"] time')).toHaveText(['15-12','18-12']);
  await expect(example.locator('[data-demo-live][aria-live]')).toContainText('Een verplaatsing verandert de verdeling, niet de totale hoeveelheid werk.');
});

for (const width of [360,390]) {
  test('R05 mobile '+width+'px has usable menu, feature search and demo CTA without page overflow', async ({page}) => {
    await page.setViewportSize({width,height:844});
    await page.goto('/website/');
    const menu = page.getByRole('button',{name:'Menu openen',exact:true});
    const nav = page.getByRole('navigation',{name:'Hoofdnavigatie',exact:true});
    await expect(menu).toBeVisible();
    await expect(nav).toBeHidden();
    await noHorizontalOverflow(page);
    const workflow = await page.locator('.workflow-art').boundingBox();
    expect(workflow.width / workflow.height).toBeCloseTo(1.45, 1);
    const teaser = await page.locator('.video-teaser img').boundingBox();
    expect(teaser.width / teaser.height).toBeCloseTo(16 / 9, 1);
    await menu.click();
    await expect(nav).toBeVisible();
    await noHorizontalOverflow(page);
    await page.keyboard.press('Escape');
    await expect(nav).toBeHidden();
    await expect(menu).toBeFocused();
    await menu.click();
    await nav.getByRole('link',{name:'Functies',exact:true}).click();
    await expect(page).toHaveURL(/\/functies\/$/);
    await expect(page.getByRole('navigation',{name:'Hoofdnavigatie',exact:true})).toBeHidden();
    await expect(page.locator('.module-card')).toHaveCount(5);
    await page.getByRole('searchbox',{name:'Zoek een module',exact:true}).fill('instellingen');
    const settings = page.getByRole('article').filter({has:page.getByRole('heading',{name:'Instellingen',exact:true})});
    await expect(settings).toBeVisible();
    await expect(page.locator('[data-module-count]')).toHaveText('1 module');
    await noHorizontalOverflow(page);
    await page.getByRole('searchbox',{name:'Zoek een module',exact:true}).fill('transport');
    await expect(page.locator('.module-card:visible')).toHaveCount(0);
    await expect(page.locator('[data-module-count]')).toHaveText('0 modules');
    await page.getByRole('searchbox',{name:'Zoek een module',exact:true}).fill('onvindbaar-voorbeeld');
    await expect(page.getByText('Geen module gevonden.',{exact:false})).toBeVisible();
    await page.goto('/website/');
    await page.getByRole('link',{name:'Bekijk de bouwfilms',exact:true}).first().click();
    await expect(page).toHaveURL(/\/demo\/#video$/);
    await expect(page.getByRole('heading',{level:1})).toHaveText('Van eerste klik naar overzicht.',{useInnerText:true});
    await noHorizontalOverflow(page);
    const video = await page.locator('#product-video').boundingBox();
    expect(video.width / video.height).toBeCloseTo(16 / 9, 1);
    await page.getByRole('button',{name:'Menu openen',exact:true}).click();
    await page.getByRole('navigation',{name:'Hoofdnavigatie',exact:true}).getByRole('link',{name:'Contact',exact:true}).click();
    await expect(page.getByRole('textbox',{name:'Bedrijf *',exact:true})).toBeVisible();
    await noHorizontalOverflow(page);
  });

  test('R05 portal '+width+'px supports company navigation, settings and billing without page overflow', async ({page,context,baseURL}) => {
    await page.setViewportSize({width,height:844});
    const company = await selectFreshCompany(context,baseURL,unique('Werkplaats '+width));
    await page.goto('/beheer/?tab=overzicht');
    await expect(page.getByRole('heading',{level:1,name:'Welkom bij '+company.name,exact:true})).toBeVisible();
    await noHorizontalOverflow(page);
    const nav = page.locator('#portalNav');
    await nav.getByRole('link',{name:'Bedrijfsgegevens',exact:true}).click();
    await expect(page.getByRole('heading',{level:1,name:'Bedrijfsgegevens',exact:true})).toBeVisible();
    await expect(page.getByRole('button',{name:'Wijzigingen opslaan',exact:true})).toBeVisible();
    await noHorizontalOverflow(page);
    await nav.getByRole('link',{name:'Bedrijven',exact:true}).click();
    await expect(page.getByRole('heading',{level:1,name:'Jouw bedrijven',exact:true})).toBeVisible();
    await page.getByRole('button',{name:'Bedrijf toevoegen',exact:true}).click();
    const dialog = page.locator('#portalDialog');
    await expect(dialog).toBeVisible();
    const bounds = await dialog.boundingBox();
    expect(bounds.x).toBeGreaterThanOrEqual(0);
    expect(bounds.x+bounds.width).toBeLessThanOrEqual(width+1);
    await dialog.getByRole('button',{name:'Annuleren',exact:true}).click();
    await nav.getByRole('link',{name:'Abonnement',exact:true}).click();
    await expect(page.getByRole('heading',{level:1,name:'Abonnement en facturen',exact:true})).toBeVisible();
    await expect(page.getByText('Online afrekenen wordt beschikbaar zodra de tarieven en betaalinstellingen zijn vastgesteld.',{exact:false})).toBeVisible();
    await noHorizontalOverflow(page);
  });
}

test('R05 video is a real 96-second local asset with controls, Dutch captions and working chapter navigation', async ({page,request}) => {
  await page.goto('/demo/');
  await expect(page.locator('main > section').nth(1)).toHaveAttribute('id','video');
  const video = page.locator('#product-video');
  await expect(page.locator('#sharing-video')).toBeVisible();
  await expect.poll(() => page.locator('#sharing-video').evaluate(v=>v.duration)).toBeCloseTo(41,0);
  await expect(video).toHaveAttribute('controls','');
  await expect(video).toHaveAttribute('aria-label','CWS Planning productintroductie met geluid');
  await expect(video).not.toHaveAttribute('autoplay','');
  await expect(video).toHaveAttribute('poster',/product-demo-poster\.webp\?v=20261229-bouw-r03$/);
  await expect(page.getByText('Twee praktijkvoorbeelden met fictieve gegevens. Kijk zonder in te loggen.',{exact:true})).toBeVisible();
  await expect.poll(() => video.evaluate(element=>element.readyState>=1&&Number.isFinite(element.duration))).toBe(true);
  expect(await video.evaluate(element=>element.duration)).toBeCloseTo(96,0);
  expect(await video.evaluate(element=>element.playbackRate)).toBe(1);
  const bounds = await video.boundingBox();
  expect(bounds.width / bounds.height).toBeCloseTo(16 / 9, 1);
  const track = video.locator('track[kind="captions"][srclang="nl"]');
  await expect(track).toHaveCount(1);
  const vtt = await request.get(await track.getAttribute('src'));
  expect(vtt.ok()).toBe(true);
  const captions = await vtt.text();
  expect(captions).toMatch(/^WEBVTT[\s\S]+-->/);
  expect(captions).toContain('01:32.020 --> 01:35.700');
  await expect(page.locator('[data-seek]')).toHaveCount(6);
  expect(await page.locator('[data-seek]').evaluateAll(chapters=>chapters.map(chapter=>Number(chapter.dataset.seek)))).toEqual([0,8,16,24,40,48]);
  const videoSource = await video.locator('source').getAttribute('src');
  const range = await request.get(videoSource,{headers:{Range:'bytes=0-63'}});
  expect(range.status()).toBe(206);
  expect(range.headers()['accept-ranges']).toBe('bytes');
  expect(range.headers()['content-range']).toMatch(/^bytes 0-63\/\d+$/);
  expect((await range.body()).length).toBe(64);
  expect(await video.evaluate(element=>element.paused)).toBe(true);
  await page.getByRole('button',{name:'CWS Planning-video afspelen met geluid',exact:true}).click();
  await expect.poll(() => video.evaluate(element=>!element.paused&&element.currentTime>0)).toBe(true);
  expect(await video.evaluate(element=>({muted:element.muted,volume:element.volume}))).toEqual({muted:false,volume:0.9});
  await page.getByRole('button',{name:'CWS Planning-video pauzeren',exact:true}).click();
  expect(await video.evaluate(element=>element.paused)).toBe(true);
  await page.getByRole('button',{name:'0:40 De hoogwerker inplannen',exact:true}).click();
  await expect.poll(() => video.evaluate(element=>element.currentTime>=40&&element.currentTime<48)).toBe(true);
  expect(await video.evaluate(element=>element.error?.code||null)).toBeNull();
  await page.getByText('Lees de uitleg uit de video',{exact:true}).click();
  await expect(page.getByText('De programmaschermen tonen fictieve demogegevens, geen klantomgeving.',{exact:true})).toBeVisible();
});

test('R05 contact validation prevents empty/invalid submissions and confirms only an enquiry saved in D1', async ({page,request}) => {
  const tag = unique('r05-website-contact');
  const sent = [];
  page.on('request',req=>{if(new URL(req.url()).pathname==='/api/enquiries'&&req.method()==='POST')sent.push(req);});
  await page.goto('/contact/?interest=tarieven');
  await expect(page.getByRole('combobox',{name:'Waar gaat uw vraag over?',exact:true})).toHaveValue('tarieven');
  const submit = page.getByRole('button',{name:'Verstuur uw aanvraag',exact:true});
  await submit.click();
  await expect(page.getByRole('textbox',{name:'Naam *',exact:true})).toBeFocused();
  expect(sent).toHaveLength(0);
  await page.getByRole('textbox',{name:'Naam *',exact:true}).fill('Website test');
  await page.getByRole('textbox',{name:'Bedrijf *',exact:true}).fill(tag);
  await page.getByRole('textbox',{name:'E-mailadres *',exact:true}).fill('ongeldig');
  await page.getByRole('textbox',{name:'Uw vraag *',exact:true}).fill('Ik wil projectplanning en capaciteit voor onze werkplaats bespreken. '+tag);
  await submit.click();
  await expect(page.getByRole('textbox',{name:'E-mailadres *',exact:true})).toBeFocused();
  expect(sent).toHaveLength(0);
  await page.getByRole('textbox',{name:'E-mailadres *',exact:true}).fill(tag+'@cws.test');
  await submit.click();
  await expect(page.locator('input[name=contactConsent]')).toBeFocused();
  expect(sent).toHaveLength(0);
  await page.locator('input[name=contactConsent]').check();
  const received = responseFor(page,'/api/enquiries','POST');
  await submit.click();
  const response = await received;
  expect(response.status(),await response.text()).toBe(201);
  const saved = await response.json();
  expect(saved.ok).toBe(true);
  await expect(page.getByRole('status')).toContainText('Uw aanvraag is ontvangen.');
  await expect(page.getByRole('status')).toContainText(saved.id);
  await expect(page.getByRole('textbox',{name:'Naam *',exact:true})).toHaveValue('');
  const stored = await request.get('/api/enquiries');
  expect(stored.ok(),await stored.text()).toBe(true);
  const enquiry = (await stored.json()).enquiries.find(item=>item.id===saved.id);
  expect(enquiry).toMatchObject({name:'Website test',company:tag,email:tag+'@cws.test',interest:'tarieven',status:'new'});
  expect(enquiry.message).toContain(tag);
});

test('Published tariffs stay visible while an unconfigured checkout remains closed', async ({page}) => {
  const loaded = responseFor(page,'/api/billing/catalog');
  await page.goto('/tarieven/');
  const catalog = await (await loaded).json();
  expect(catalog.checkoutAvailable).toBe(false);
  const publicPrices={
    'gantt-month':'€ 39,00','gantt-year':'€ 399,00',
    'gantt-capacity-month':'€ 54,00','gantt-planboard-month':'€ 54,00',
    'complete-month':'€ 59,00','complete-year':'€ 599,00'
  };
  await expect(page.locator('[data-plan-price]')).toHaveCount(Object.keys(publicPrices).length);
  for(const [id,price] of Object.entries(publicPrices)){
    const card=page.locator('[data-plan-id="'+id+'"]');
    await expect(card.locator('[data-plan-price]')).toHaveText(price);
    await expect(card.locator('[data-plan-action]')).toHaveAttribute('href','/contact/?interest=tarieven');
  }
  await expect(page.getByText('Online bestellen is nog niet beschikbaar',{exact:false})).toBeVisible();
  const projectRow = page.getByRole('row').filter({hasText:'Projecten en planning'});
  await expect(projectRow.getByRole('cell')).toHaveText(['Projecten en planning','Werkvoorraad, fasen, taken en afhankelijkheden samenbrengen.']);
  await page.getByRole('link',{name:'Vraag informatie aan',exact:true}).first().click();
  await expect(page).toHaveURL(/\/contact\/\?interest=tarieven$/);
  await expect(page.getByRole('combobox',{name:'Waar gaat uw vraag over?',exact:true})).toHaveValue('tarieven');
  await page.goto('/betalen/');
  await expect(page.getByRole('button',{name:'Verder naar controleren',exact:true})).toBeHidden();
  await expect(page.locator('[data-checkout-message]')).toContainText(/nog niet beschikbaar|Kies of maak eerst de bedrijfsomgeving/);
  await page.goto('/betalen/status/');
  await expect(page.getByRole('heading',{level:1})).toHaveText('Geen bestelling geselecteerd');
  await expect(page.getByRole('link',{name:'Naar bedrijfsbeheer',exact:true})).toBeVisible();
});

test('R05 all 15 public routes have distinct readable page heads and safe preview indexing', async ({page,request}) => {
  test.setTimeout(90_000);
  const routes = [
    ['/website/','/',false],['/functies/','/functies/',false],
    ['/functies/projectplanning/','/functies/projectplanning/',false],
    ['/functies/capaciteitsplanning/','/functies/capaciteitsplanning/',false],
    ['/voor-wie/productie-montage/','/voor-wie/productie-montage/',false],
    ['/demo/','/demo/',false],['/tarieven/','/tarieven/',false],
    ['/contact/','/contact/',false],['/veelgestelde-vragen/','/veelgestelde-vragen/',false],
    ['/aanmelden/','/aanmelden/',true],['/betalen/','/betalen/',true],
    ['/betalen/status/','/betalen/status/',true],['/privacy/','/privacy/',true],
    ['/voorwaarden/','/voorwaarden/',true],['/niet-gevonden/','/niet-gevonden/',true]
  ];
  const titles = new Set(), descriptions = new Set();
  for (const [path,canonicalPath,isPrivate] of routes) {
    await test.step(path,async()=>{
      const response = await page.goto(path,{waitUntil:'domcontentloaded'});
      expect(response.status(),path).toBe(200);
      await expect(page.getByRole('heading',{level:1})).toHaveCount(1);
      await expect(page.getByRole('heading',{level:1})).toBeVisible();
      await expect(page.locator('html')).toHaveAttribute('lang','nl');
      await expect(page.locator('meta[name="viewport"]')).toHaveAttribute('content',/width=device-width/);
      await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content','noindex,follow');
      const title = await page.title(), description = await page.locator('meta[name="description"]').getAttribute('content');
      expect(title.length).toBeGreaterThan(15);
      expect(description.length).toBeGreaterThan(70);
      expect(titles.has(title),'Unique page title for '+path).toBe(false);
      expect(descriptions.has(description),'Unique description for '+path).toBe(false);
      titles.add(title); descriptions.add(description);
      if(path.includes('projectplanning'))expect(title).toMatch(/Projectplanning/);
      if(path.includes('capaciteitsplanning'))expect(title).toMatch(/Capaciteitsplanning/);
      const config = JSON.parse(await page.locator('#cws-public-config').textContent());
      expect(config.indexing).toBe(false);
      if(config.publicOrigin&&!isPrivate)await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href',config.publicOrigin+canonicalPath);
      else await expect(page.locator('link[rel="canonical"]')).toHaveCount(0);
      await expect(page.locator('head')).not.toContainText('__CWS_');
    });
  }
  expect(titles.size).toBe(15);
  const robots = await request.get('/robots.txt');
  expect(robots.ok()).toBe(true);
  expect(await robots.text()).not.toMatch(/Disallow:\s*\/(?:aanmelden|betalen)(?:\/|\s)/);
});

test('R03 real planning capture opens in the page language and restores focus',async ({page})=>{
  for (const [language,route,width] of [['nl','/website/',1440],['en','/en/',390],['de','/de/',768]]) {
    await page.setViewportSize({width,height:900});
    await page.goto(route);
    await page.evaluate(()=>document.fonts.ready);
    await noHorizontalOverflow(page);
    const open=page.locator('[data-screen-link]');
    const fullImage='/assets/website/planning-gantt-'+language+'.png?v=20261220-r11';
    await expect(open).toHaveAttribute('href',fullImage);
    await open.focus();
    await page.keyboard.press('Enter');
    const dialog=page.locator('.screen-dialog');
    await expect(dialog).toBeVisible();
    await expect(dialog.locator('img')).toHaveAttribute('src',fullImage);
    await expect.poll(()=>dialog.locator('img').evaluate(image=>image.naturalWidth)).toBe(1680);
    if (width===390) await dialog.getByRole('button').click();
    else await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(open).toBeFocused();
  }
});

for(const [lang,prefix,width,title] of [
  ['nl','',1440,'Twee projecten op één planbord'],
  ['en','/en',320,'Two projects on one planning board'],
  ['de','/de',390,'Zwei Projekte auf einer Plantafel']
])test('P30 multi-project board and mobile Gantt open their actual images with focus return · '+lang,async({page})=>{
  await page.setViewportSize({width,height:844});
  await page.goto(prefix ? prefix+'/' : '/website/');
  const section=page.locator('.release-planboard-section');
  await expect(section.getByRole('heading',{name:title})).toBeVisible();
  const example=section.locator('[data-example-schedule]'),zoom=example.locator('.case-zoom'),panel=example.locator('dialog');
  await expect(zoom.locator('[data-example-project]')).toHaveCount(2);
  await expect(zoom.locator('.case-track i')).toHaveCount(5);
  await zoom.focus();
  await page.keyboard.press('Enter');
  await expect(panel).toBeVisible();
  await expect(panel.locator('.case-grid')).toHaveText(await zoom.locator('.case-grid').innerText(),{useInnerText:true});
  // The guided trial normalizes links to absolute URLs after hydration. Check
  // the complete intended route, including the new guidance flag, rather than
  // requiring the older unhydrated string representation.
  const origin=new URL(page.url()).origin;
  await expect.poll(async()=>{
    const link=new URL(await panel.locator('a').first().getAttribute('href'),page.url());
    const next=new URL(link.searchParams.get('next')||'/',link.origin);
    return {origin:link.origin,path:link.pathname,nextOrigin:next.origin,nextPath:next.pathname,nextQuery:Object.fromEntries(next.searchParams)};
  }).toEqual({origin,path:prefix+'/inloggen/',nextOrigin:origin,nextPath:'/beheer/',nextQuery:{trial:'1',lang,guided:'1'}});
  await noHorizontalOverflow(page);
  await page.keyboard.press('Escape');
  await expect(panel).toBeHidden();
  await expect(zoom).toBeFocused();
  for(const path of ['/demo/','/functies/modules/planbord/','/functies/modules/gantt/'])
    await expect(section.locator('a[href="'+prefix+path+'"]')).toBeVisible();
  // The board image is the actual timeline region; the mobile image is the full viewport.
  for(const [kind,asset,w,h] of [['board','planbord',1390,512],['mobile','gantt-mobile',390,844]]){
    const link=section.locator('[data-product-view="'+kind+'"]');
    const src='/assets/website/planning-'+asset+'-'+lang+'.png?v=20261220-r11';
    await expect(link).toHaveAttribute('href',src);
    await link.scrollIntoViewIfNeeded();
    expect((await link.boundingBox()).width).toBeGreaterThan(width===1440&&kind==='board'?650:200);
    await link.click();
    const dialog=page.locator('.screen-dialog');
    await expect(dialog).toBeVisible();
    await expect(dialog.locator('img')).toHaveAttribute('src',src);
    await expect.poll(()=>dialog.locator('img').evaluate(i=>[i.naturalWidth,i.naturalHeight])).toEqual([w,h]);
    await expect(dialog.getByRole('button')).toBeInViewport({ratio:.95});
    await noHorizontalOverflow(page);
    if(kind==='board')await page.keyboard.press('Escape');
    else await dialog.getByRole('button').click();
    await expect(dialog).toBeHidden();
    await expect(link).toBeFocused();
  }
  await noHorizontalOverflow(page);
});
