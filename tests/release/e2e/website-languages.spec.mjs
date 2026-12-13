import {test,expect} from '@playwright/test';
import {readFile} from 'node:fs/promises';

const pages=JSON.parse(await readFile(new URL('../../../website/pages.json',import.meta.url),'utf8'));
const plans=[
  {id:'maand',name:'CWS Planning maandelijks',interval:'month',amountCents:5900,totalCents:7139},
  {id:'jaar',name:'CWS Planning jaarlijks',interval:'year',amountCents:59900,totalCents:72479},
].map(plan=>({...plan,paymentType:'recurring',currency:'EUR',taxRateBps:2100,seatLimit:5,moduleIds:['*'],enabled:true}));
const translated={
  nl:{month:'Kies maandbetaling',year:'Kies jaarbetaling',methods:'passkeys google onetimepin'},
  de:{month:'Monatliche Zahlung wählen',year:'Jährliche Zahlung wählen',methods:'passkeys google onetimepin'},
  en:{month:'Choose monthly payment',year:'Choose annual payment',methods:'passkeys google onetimepin'},
};
async function publicFixtures(page,baseURL){
  const origin=new URL(baseURL).origin;
  expect(['127.0.0.1','localhost','[::1]']).toContain(new URL(baseURL).hostname);
  await page.context().route('**/*',route=>new URL(route.request().url()).origin===origin?route.continue():route.abort('blockedbyclient'));
  await page.route('**/api/billing/catalog',route=>route.fulfill({json:{ok:true,mode:'live',checkoutAvailable:true,testMode:false,appUrl:origin,plans}}));
  await page.route('**/api/auth-methods?**',route=>{
    const query=new URL(route.request().url()).searchParams,next=new URL(query.get('next')||'/app/',origin);
    next.searchParams.set('lang',query.get('lang')||'nl');
    return route.fulfill({json:{ok:true,available:true,provider:'cloudflare-access',selection:'cloudflare-access',loginUrl:next.href,methodsConfigured:true,methods:[
      {type:'onetimepin',label:'E-mailcode',icon:'mail'},
      {type:'passkeys',label:'Passkey',icon:'key'},
      {type:'google',label:'Google',icon:'google'},
    ]}});
  });
  return origin;
}
// Render the shipped HTML and scripts. External identity/payment providers are
// not involved in this presentation audit; customer checkout has its own tests.
for(const language of ['de','en'])test(`public website ${language}: authored page copy, language links and narrow layout`,async({page,baseURL},info)=>{
  test.setTimeout(180000);
  const origin=await publicFixtures(page,baseURL),errors=[],missing=new Set();
  page.on('pageerror',error=>errors.push(error.message));
  // Match the enabled production contracts so asynchronous tariff and identity
  // labels are audited as well as the authored static HTML. No provider is used.
  await page.setViewportSize({width:390,height:844});
  for(const entry of pages.filter(p=>!['/betalen/','/betalen/status/'].includes(p.path))){
    // The combined build keeps the Dutch homepage at /website/. Its generated
    // EN/DE homepages use the production paths; other entries also exercise
    // the supported legacy language-query redirect to their static document.
    await page.goto(entry.path==='/'?'/'+language+'/':entry.path+'?lang='+language,{waitUntil:'domcontentloaded'});
    await expect(page.locator('html')).toHaveAttribute('lang',language);
    await expect(page.locator('[data-cws-language]')).toBeVisible();
    if(entry.path==='/demo/aanvragen/')await expect(page.locator('textarea#message')).toHaveAttribute('placeholder',language==='de'?'Zum Beispiel: die Auslastung unserer Montageteams.':'For example: the utilisation of our installation teams.');
    if(entry.path==='/contact/')await expect(page.locator('textarea#message')).toHaveAttribute('placeholder',language==='de'?'Beschreiben Sie kurz, was Sie besprechen möchten.':'Briefly describe what you would like to discuss.');
    const poster='/assets/website/product-demo-poster.'+language+'.png?v=20261204-complete-languages';
    if(entry.path==='/'){
      await expect(page.locator('.video-teaser img')).toHaveAttribute('src',poster);
      await page.locator('.video-teaser img').scrollIntoViewIfNeeded();
      await expect.poll(()=>page.locator('.video-teaser img').evaluate(image=>image.complete&&image.naturalWidth>0)).toBe(true);
    }
    if(entry.path==='/demo/')await expect(page.locator('#product-video')).toHaveAttribute('poster',poster);
    if(await page.locator('[data-plan-grid]').count())for(const plan of plans){
      const action=page.locator(`[data-plan-interval="${plan.interval}"] [data-plan-action]`);
      await expect(action).toHaveText(translated[language][plan.interval]);
      const target=new URL(await action.getAttribute('href'),origin);
      expect(target.origin).toBe(origin);expect(target.pathname).toBe('/betalen/');
      expect(target.searchParams.get('plan')).toBe(plan.id);expect(target.searchParams.get('lang')).toBe(language);
    }
    if(entry.path==='/inloggen/'){
      await expect(page.locator('[data-login-method=access]')).toHaveAttribute('data-providers',translated[language].methods);
      await expect(page.locator('[data-login-email-help]')).toBeVisible();
      for(const link of await page.locator('[data-login-method]').all())await expect(link).toHaveAttribute('href',new RegExp(`lang=${language}`));
    }
    const audit=await page.evaluate(()=>({missing:CWSLocale.missing(),overflow:document.documentElement.scrollWidth>innerWidth+1,sourceMarkers:[...document.querySelectorAll('[data-cws-i18n-node]')].filter(n=>!n.closest('.legal-document')).length}));
    audit.missing.forEach(source=>missing.add(source));
    expect(audit.overflow,'page width '+entry.path).toBe(false);
    expect(audit.sourceMarkers).toBeGreaterThan(5);
    for(const link of await page.locator('a[href^="/beheer/"]').all())await expect(link).toHaveAttribute('href',new RegExp(`lang=${language}`));
  }
  await info.attach('missing-authored-catalogue-keys',{body:JSON.stringify([...missing].sort(),null,2),contentType:'application/json'});
  expect([...missing].sort()).toEqual([]);
  expect(errors).toEqual([]);
});

async function expectLoginDestinations(page,origin,{language,pathname='/beheer/',plan,start='1'}){
  await expect(page.locator('[data-login-method=access]')).toHaveAttribute('data-providers',translated[language].methods);
  for(const link of await page.locator('[data-login-primary],[data-login-method]').all()){
    const target=new URL(await link.getAttribute('href'),origin);
    expect(target.origin).toBe(origin);expect(target.pathname).toBe(pathname);
    expect(target.searchParams.get('plan')).toBe(plan);expect(target.searchParams.get('start')).toBe(start);
    expect(target.searchParams.get('lang')).toBe(language);
    expect([...target.searchParams.keys()].sort()).toEqual(['lang',...(plan?['plan']:[]),...(start?['start']:[])].sort());
  }
  expect(await page.evaluate(()=>CWSLocale.missing())).toEqual([]);
}

test('ordering stays on the localized public site and each login method opens the protected app',async({page,baseURL})=>{
  const origin=await publicFixtures(page,baseURL),appOrigin='https://planning-cop.pages.dev';
  await page.route(/\/(?:aanmelden|inloggen)\//,async route=>{
    if(route.request().resourceType()!=='document')return route.fallback();
    const response=await route.fetch(),body=await response.text();
    await route.fulfill({response,body:body.replace(/(<script type="application\/json" id="cws-public-config">)([^<]+)(<\/script>)/,(_,open,json,close)=>open+JSON.stringify({...JSON.parse(json),appOrigin})+close).replaceAll(origin+'/beheer/',appOrigin+'/beheer/')});
  });
  const languages=[];
  await page.route('**/api/auth-methods?**',route=>{
    const query=new URL(route.request().url()).searchParams,next=new URL(query.get('next')||'/app/',appOrigin);
    languages.push(query.get('lang'));
    // The UI must carry language even if an old metadata response omits it.
    return route.fulfill({json:{ok:true,available:true,loginUrl:next.href,methods:[{type:'onetimepin',label:'E-mailcode'},{type:'google',label:'Google'}]}});
  });
  await page.goto('/aanmelden/?plan=jaar');
  expect(await page.evaluate(()=>CWSLocale.hasPreference())).toBe(false);
  const order=new URL(await page.locator('.nav-actions [data-order-link]').getAttribute('href'));
  expect(order.origin).toBe(origin);
  expect(order.pathname).toBe('/betalen/');
  expect(Object.fromEntries(order.searchParams)).toEqual({plan:'jaar'});
  await page.goto('/inloggen/?plan=jaar');
  await expect(page.locator('[data-login-method]')).toHaveCount(1);
  await expect(page.locator('[data-login-method=access]')).toHaveAttribute('data-providers','google onetimepin');
  for(const link of await page.locator('[data-login-primary],[data-login-method]').all()){
    const target=new URL(await link.getAttribute('href'));
    expect(target.origin).toBe(appOrigin);
    expect(Object.fromEntries(target.searchParams)).toEqual({start:'1',plan:'jaar',lang:'nl'});
  }
  expect(languages).toEqual(['nl']);
  for (const language of ['en','de']) {
    await page.goto('/'+language+'/aanmelden/?plan=jaar&unexpected=discard');
    const href=await page.locator('.nav-actions [data-order-link]').getAttribute('href');
    expect(new URL(href,origin).href).toBe(origin+'/'+language+'/betalen/?plan=jaar');
  }
});

for(const language of ['nl','de','en'])test(`public saved order handoff ${language}: complete labels and a readable mobile heading`,async({page,baseURL},info)=>{
  await publicFixtures(page,baseURL);
  // The combined local app normally hosts checkout itself. Render the same
  // shipped document with production's separate protected app origin to cover
  // the public handoff branch without contacting an identity provider.
  const appOrigin='https://app.cws-planning.nl';
  await page.route('**/betalen/?*',async route=>{
    const response=await route.fetch(),body=await response.text();
    await route.fulfill({response,body:body.replace(/(<script type="application\/json" id="cws-public-config">)([^<]+)(<\/script>)/,(_,open,json,close)=>open+JSON.stringify({...JSON.parse(json),appOrigin})+close)});
  });
  await page.setViewportSize({width:390,height:844});
  await page.goto(`/betalen/?orderId=order_existing&lang=${language}`);
  await expect(page.locator('[data-checkout-handoff]')).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('lang',language);
  await expect(page.locator('.breadcrumb [aria-current="page"]')).toHaveText({nl:'Uw pakket en betaling',de:'Ihr Paket und Ihre Zahlung',en:'Your plan and payment'}[language]);
  const target=new URL(await page.locator('[data-checkout-handoff] a.button').getAttribute('href'));
  expect(target.origin).toBe(appOrigin);expect(target.pathname).toBe('/betalen/');
  expect(Object.fromEntries(target.searchParams)).toEqual({orderId:'order_existing',lang:language});
  await page.evaluate(()=>document.fonts.ready);
  const audit=await page.evaluate(()=>{
    const heading=document.querySelector('[data-checkout-handoff] h2'),range=document.createRange();range.selectNodeContents(heading);
    return{missing:CWSLocale.missing(),width:innerWidth,scrollWidth:document.documentElement.scrollWidth,textRight:range.getBoundingClientRect().right};
  });
  expect(audit.missing).toEqual([]);expect(audit.scrollWidth).toBeLessThanOrEqual(audit.width+1);expect(audit.textRight).toBeLessThanOrEqual(audit.width+1);
  const screenshot=info.outputPath('public-checkout-mobile.png');
  await page.screenshot({path:screenshot,fullPage:true});
  await info.attach('public-checkout-mobile',{path:screenshot,contentType:'image/png'});
});

for(const language of ['nl','de','en'])for(const plan of ['maand','jaar'])test(`direct signup ${language}/${plan} keeps its package through primary and all sign-in methods`,async({page,baseURL})=>{
  const origin=await publicFixtures(page,baseURL);
  await page.goto(`/aanmelden/?plan=${plan}&lang=${language}&unexpected=discard`);
  const signup=page.locator('main a.button[href*="/beheer/"]');
  const target=new URL(await signup.getAttribute('href'),origin);
  expect(target.origin).toBe(origin);expect(target.pathname).toBe('/beheer/');
  expect(Object.fromEntries(target.searchParams)).toEqual({start:'1',plan,lang:language});
  await page.locator('.nav-actions .login-link').click();
  await expectLoginDestinations(page,origin,{language,plan});
  await page.goto(`/inloggen/?plan=${plan}&lang=${language}`);
  await expectLoginDestinations(page,origin,{language,plan});
});

test('signup rejects an invalid package and never copies arbitrary destination queries',async({page,baseURL})=>{
  const origin=await publicFixtures(page,baseURL);
  await page.goto('/aanmelden/?plan=%2F%2Fforeign.example&lang=de&next=https%3A%2F%2Fforeign.example%2F&unexpected=discard');
  const target=new URL(await page.locator('main a.button[href*="/beheer/"]').getAttribute('href'),origin);
  expect(target.origin).toBe(origin);expect(target.pathname).toBe('/beheer/');
  expect(Object.fromEntries(target.searchParams)).toEqual({start:'1',lang:'de'});
  await page.locator('.nav-actions .login-link').click();
  await expectLoginDestinations(page,origin,{language:'de',plan:null});
  await page.goto('/inloggen/?plan=%2F%2Fforeign.example&lang=de');
  await expectLoginDestinations(page,origin,{language:'de',pathname:'/app/',plan:null,start:null});
});

test('an explicit trusted login destination takes precedence over a separate package query',async({page,baseURL})=>{
  const origin=await publicFixtures(page,baseURL);
  await page.goto('/inloggen/?'+new URLSearchParams({next:'/betalen/?plan=jaar',plan:'maand',lang:'en',unexpected:'discard'}));
  await expectLoginDestinations(page,origin,{language:'en',pathname:'/betalen/',plan:'jaar',start:null});
  await page.goto('/inloggen/?'+new URLSearchParams({next:'https://foreign.example/',plan:'jaar',lang:'en'}));
  await expectLoginDestinations(page,origin,{language:'en',pathname:'/app/',plan:null,start:null});
});

for (const language of ['en','de']) test(`static ${language} entry routes retain language, filter translated modules and preserve signup choices`,async({page,baseURL})=>{
  const origin=await publicFixtures(page,baseURL);
  await page.goto('/'+language+'/functies/');
  await expect(page.locator('html')).toHaveAttribute('lang',language);
  await expect(page.locator('.module-card')).toHaveCount(4);
  await page.locator('[data-module-filter]').fill(language==='en'?'settings':'einstellungen');
  await expect(page.locator('.module-card:visible')).toHaveCount(1);
  await expect(page.locator('.module-card:visible')).toHaveAttribute('id','instellingen');
  await page.locator('.module-card:visible .module-detail-link').click();
  await expect(page).toHaveURL(new RegExp('/'+language+'/functies/modules/instellingen/$'));
  await page.goto('/'+language+'/aanmelden/?plan=jaar');
  const target=new URL(await page.locator('main a.button[href*="/beheer/"]').getAttribute('href'),origin);
  expect(Object.fromEntries(target.searchParams)).toEqual({start:'1',plan:'jaar',lang:language});
  await page.locator('.nav-actions .login-link').click();
  await expectLoginDestinations(page,origin,{language,plan:'jaar'});
});
