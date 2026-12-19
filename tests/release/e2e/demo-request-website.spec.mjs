import {test as base,expect} from '@playwright/test';

// Website contracts use local responses only; a signed provider grant is tested
// separately by the demo API integration tests.
const test=base.extend({localOnly:[async({context,baseURL},use)=>{
  const origin=new URL(baseURL).origin,external=[];
  expect(['localhost','127.0.0.1','[::1]']).toContain(new URL(baseURL).hostname);
  await context.route('**/*',route=>{
    const url=new URL(route.request().url());
    if(['http:','https:'].includes(url.protocol)&&url.origin!==origin){external.push(url.origin+url.pathname);return route.abort('blockedbyclient');}
    return route.continue();
  });
  await use();expect(external).toEqual([]);
},{auto:true}]});
const json=(route,body,status=200)=>route.fulfill({status,contentType:'application/json',body:JSON.stringify(body)});
const grant='local-fixture-grant-that-is-not-a-real-access-token';
async function configureDemo(page,origin){
  await page.route('**/demo/aanvragen/',async route=>{
    const response=await route.fetch();
    const html=(await response.text()).replace(/(<script type="application\/json" id="cws-public-config">)([^<]*)(<\/script>)/,(_,open,config,close)=>open+JSON.stringify({...JSON.parse(config),demoOrigin:origin})+close);
    return route.fulfill({response,body:html});
  });
}
async function fillRequest(page){
  await page.getByRole('textbox',{name:'Naam *',exact:true}).fill('Demo bezoeker');
  await page.getByRole('textbox',{name:'Bedrijf *',exact:true}).fill('Fictieve Werkplaats');
  await page.getByRole('textbox',{name:'Zakelijk e-mailadres *',exact:true}).fill('demo@example.test');
  await page.locator('[name=acceptPrivacy]').check();
}

test('Demo request validates identity and privacy before giving access to sector choice',async({page,baseURL})=>{
  await configureDemo(page,baseURL);const posts=[];
  await page.route('**/api/demo/request',route=>{posts.push(route.request().postDataJSON());return json(route,{ok:true,id:'request-local',handoffUrl:baseURL+'/start/#'+grant},201);});
  await page.route('**/start/',route=>route.fulfill({contentType:'text/html',body:'<h1>Kies uw voorbeeldbedrijf</h1>'}));
  await page.goto('/demo/aanvragen/');
  const submit=page.getByRole('button',{name:'Demo aanvragen en openen',exact:true});
  await submit.click();await expect(page.locator('[name=name]')).toBeFocused();expect(posts).toHaveLength(0);
  await page.locator('[name=name]').fill('   ');await submit.click();expect(posts).toHaveLength(0);
  await fillRequest(page);await page.locator('[name=acceptPrivacy]').uncheck();
  await submit.click();await expect(page.locator('[name=acceptPrivacy]')).toBeFocused();expect(posts).toHaveLength(0);
  await page.locator('[name=email]').fill('geen-email');await submit.click();await expect(page.locator('[name=email]')).toBeFocused();
  await page.locator('[name=email]').fill('demo@example.test');await page.locator('[name=acceptPrivacy]').check();
  // Language is available before access; sector selection is not part of this form.
  await expect(page.locator('[data-cws-language]')).toHaveValue('nl');
  await expect(page.locator('select:not([data-cws-language])')).toHaveCount(0);
  await expect(page.locator('#demo-request-form select')).toHaveCount(0);
  await expect(page.locator('[data-demo-sector]')).toHaveCount(0);
  await submit.click();
  await expect(page).toHaveURL(baseURL+'/start/#'+grant);
  expect(posts).toHaveLength(1);
  expect(posts[0]).toMatchObject({name:'Demo bezoeker',company:'Fictieve Werkplaats',email:'demo@example.test',message:'',acceptPrivacy:true,website:''});
  expect(posts[0].requestId).toMatch(/^[a-f0-9-]{36}$/i);
  expect(posts[0]).not.toHaveProperty('sector');
  expect(new URL(page.url()).search).toBe('');
});

test('An interrupted demo request keeps its details and request ID on retry, edits get a new ID',async({page,baseURL})=>{
  await configureDemo(page,baseURL);const posts=[];
  await page.route('**/api/demo/request',route=>{posts.push(route.request().postDataJSON());return route.abort('failed');});
  await page.goto('/demo/aanvragen/');await fillRequest(page);
  const submit=page.getByRole('button',{name:'Demo aanvragen en openen',exact:true}),status=page.locator('#demo-request-form .form-status');
  await submit.click();await expect(status).toContainText('Uw ingevulde gegevens zijn behouden.');await expect(status).toBeFocused();
  await expect(page.locator('[name=email]')).toHaveValue('demo@example.test');
  await submit.click();await expect(submit).toBeEnabled();await expect.poll(()=>posts.length).toBe(2);
  expect(posts[0].requestId).toBe(posts[1].requestId);
  await page.locator('[name=company]').fill('Ander fictief bedrijf');
  await submit.click();await expect(submit).toBeEnabled();await expect.poll(()=>posts.length).toBe(3);
  expect(posts[2].requestId).not.toBe(posts[1].requestId);
  expect(posts[2].company).toBe('Ander fictief bedrijf');
});

test('A pending demo request cannot be submitted twice or edited mid-flight',async({page,baseURL})=>{
  await configureDemo(page,baseURL);let release;const gate=new Promise(resolve=>{release=resolve;});const posts=[];
  await page.route('**/api/demo/request',async route=>{posts.push(route.request().postDataJSON());await gate;return json(route,{ok:false,error:'Probeer opnieuw.',code:'DEMO_UNAVAILABLE'},503);});
  await page.goto('/demo/aanvragen/');await fillRequest(page);
  const submit=page.getByRole('button',{name:'Demo aanvragen en openen',exact:true});
  await submit.click();await expect.poll(()=>posts.length).toBe(1);
  await expect(submit).toBeDisabled();await expect(page.locator('[name=email]')).toBeDisabled();
  await page.locator('#demo-request-form').evaluate(form=>form.dispatchEvent(new Event('submit',{bubbles:true,cancelable:true})));
  expect(posts).toHaveLength(1);release();await expect(submit).toBeEnabled();
  await expect(page.locator('[name=email]')).toHaveValue('demo@example.test');
});

for(const bad of ['https://untrusted-demo.invalid/start/#'+grant,'/start/#'+grant,'/beheer/#'+grant,'/start/?email=demo@example.test#'+grant,'/start/#short'])test('Demo request refuses an invalid handoff '+bad,async({page,baseURL})=>{
  await configureDemo(page,baseURL);
  const handoff=bad.startsWith('/beheer')||bad.startsWith('/start/?')||bad.endsWith('#short')?baseURL+bad:bad;
  await page.route('**/api/demo/request',route=>json(route,{ok:true,id:'request-local',handoffUrl:handoff},201));
  await page.goto('/demo/aanvragen/');await fillRequest(page);await page.getByRole('button',{name:'Demo aanvragen en openen',exact:true}).click();
  await expect(page.locator('#demo-request-form .form-status')).toContainText('niet veilig worden geopend');
  await expect(page).toHaveURL(/\/demo\/aanvragen\/$/);await expect(page.locator('[name=email]')).toHaveValue('demo@example.test');
  await expect(page.locator('[data-demo-continue]')).toBeHidden();
});

test('No handoff is offered for an unavailable origin or a honeypot acknowledgement',async({page,baseURL})=>{
  await configureDemo(page,'');await page.goto('/demo/aanvragen/');
  await expect(page.getByRole('button',{name:'Demo aanvragen en openen',exact:true})).toBeDisabled();
  await expect(page.locator('#demo-request-form .form-status')).toContainText('momenteel niet worden geopend');
  await page.unroute('**/demo/aanvragen/');await configureDemo(page,baseURL);
  await page.route('**/api/demo/request',route=>json(route,{ok:true,id:'received'},202));
  await page.reload();await fillRequest(page);await page.getByRole('button',{name:'Demo aanvragen en openen',exact:true}).click();
  await expect(page.locator('#demo-request-form .form-status')).toHaveText('Uw aanvraag is ontvangen.');
  await expect(page.locator('[data-demo-continue]')).toBeHidden();await expect(page).toHaveURL(/\/demo\/aanvragen\/$/);
  await expect(page.locator('#demo-request-form')).not.toContainText('e-mail verzonden');
});

test('Published prices remain visible with checkout closed and are never replaced by test amounts',async({page})=>{
  await page.route('**/api/billing/catalog',route=>json(route,{ok:true,mode:'test',checkoutAvailable:false,plans:[{id:'test-year',interval:'year',enabled:true,amountCents:100,currency:'EUR',seatLimit:1,moduleIds:['*'],availableModuleIds:['projecten','gantt','capaciteit','instellingen'],paymentType:'recurring'}]}));
  await page.goto('/tarieven/');
  await expect(page.locator('[data-plan-price]')).toHaveText(['€ 59,00','€ 599,00']);
  await expect(page.locator('[data-plan-limits]')).toHaveText(['Tot 5 accounts per bedrijfsomgeving · 4 modules','Tot 5 accounts per bedrijfsomgeving · 4 modules']);
  await expect(page.locator('[data-catalog-notice]')).toContainText('Online bestellen is nog niet beschikbaar');
  await expect(page.locator('[data-plan-action]')).toHaveText(['Vraag informatie aan','Vraag informatie aan']);
});

test('Approved order intake shows the selected tariff when the public host has no payment credentials',async({page})=>{
  await page.route('**/api/billing/catalog',route=>json(route,{ok:true,mode:'disabled',checkoutAvailable:false,orderIntakeAvailable:true,plans:[{id:'updated-year',interval:'year',enabled:true,amountCents:65000,currency:'EUR',seatLimit:6,moduleIds:['*'],availableModuleIds:['projecten','gantt','capaciteit','instellingen'],paymentType:'recurring'}]}));
  await page.goto('/tarieven/');
  const year=page.locator('[data-plan-interval=year]');
  await expect(year.locator('[data-plan-price]')).toHaveText(/650,00/);
  await expect(year.locator('[data-plan-limits]')).toContainText('Tot 6 accounts');
  await expect(year.locator('[data-plan-action]')).toHaveAttribute('href',/\/betalen\/\?plan=updated-year$/);
  await expect(page.locator('[data-plan-interval=month] [data-plan-action]')).toHaveAttribute('href','/contact/?interest=tarieven');
});

for(const width of [390,1440])test('Demo request and sector information fit '+width+'px and the form stays non-indexable',async({page,baseURL})=>{
  await configureDemo(page,baseURL);await page.setViewportSize({width,height:1000});await page.emulateMedia({reducedMotion:'reduce'});
  for(const path of ['/demo/','/demo/aanvragen/','/voor-wie/','/voor-wie/staalbouwer/','/voor-wie/aannemer/','/voor-wie/projectontwikkelaar/','/voor-wie/installateur/','/voor-wie/machinebouwer/','/voor-wie/interieurbouwer/','/voor-wie/prefab/','/voor-wie/dak-gevel/','/voor-wie/infra/','/voor-wie/engineering/','/voor-wie/onderhoud/']){
    await page.goto(path);await expect(page.getByRole('heading',{level:1})).toHaveCount(1);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),path).toBe(true);
    if(path==='/demo/aanvragen/')await expect(page.locator('meta[name=robots]')).toHaveAttribute('content','noindex,follow');
    if(path==='/demo/'){
      await expect(page.locator('main a[href="/demo/"]')).toHaveCount(0);
      await expect(page.locator('.demo-entry .sector-card')).toHaveCount(11);
      await expect(page.locator('.demo-entry [data-demo-sector]')).toHaveCount(0);
    }
  }
});

test('P01 the demo confirmation resumes the isolated browser session without a token or a second form submission',async({page,baseURL})=>{
  const writes=[];
  page.on('request',req=>{if(req.method()!=='GET')writes.push(req.url());});
  await page.route('**/demo/aanvragen/?resume=1',async route=>{
    const response=await route.fetch();
    const html=(await response.text()).replace(/(<script type="application\/json" id="cws-public-config">)([^<]*)(<\/script>)/,(_,open,config,close)=>open+JSON.stringify({...JSON.parse(config),demoOrigin:baseURL})+close);
    await route.fulfill({response,body:html});
  });
  await page.route('**/start/',route=>route.fulfill({contentType:'text/html',body:'<h1>Existing session</h1>'}));
  await page.goto('/demo/aanvragen/?resume=1',{waitUntil:'commit'});
  await expect(page).toHaveURL(baseURL+'/start/');
  expect(writes).toEqual([]);
});
