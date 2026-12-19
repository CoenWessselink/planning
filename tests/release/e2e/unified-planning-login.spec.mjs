import {test, expect} from '@playwright/test';
import {handleRequest} from '../../../recovery/access-origin-20261204/worker.mjs';
import {onRequestGet} from '../../../functions/api/auth-methods.js';

const website='https://www.cws-planning.com';
const app='https://app.cws-planning.com';
const protectedOrigin='https://planning-cop.pages.dev';
const account='https://account.cws-planning.com';
const chooser=website+'/inloggen/';
const methods=['passkey','mail','google','code'];

// All hosts in this suite are fixtures. The test only loads files from the
// local Pages build, and exercises the real document Worker and login script.
async function install(context,baseURL,{missingMetadata=false,appOrigin=protectedOrigin}={}){
  expect(new URL(baseURL).hostname).toBe('127.0.0.1');
  const login=await context.request.get(baseURL+'/inloggen/');
  expect(login.ok()).toBe(true);
  const html=(await login.text())
    .replace(/(<script type="application\/json" id="cws-public-config">)([^<]+)/,(_,tag,data)=>
      tag+JSON.stringify({...JSON.parse(data),publicOrigin:website,appOrigin}))
    .replaceAll('href="/beheer/', 'href="'+protectedOrigin+'/beheer/');
  const visits=[];
  await context.route('**/*',async route=>{
    const req=route.request(), url=new URL(req.url());
    url.hash='';
    visits.push({url,referer:req.headers().referer});
    if(url.origin===app && req.isNavigationRequest()){
      const response=await handleRequest(new Request(url,{headers:req.headers()}),()=>{throw Error('Unexpected origin request');});
      if(response.status===302){
        // Keep the entire fixture offline. Mirror browser fragment inheritance
        // without letting Playwright automatically follow a redirect outside.
        const dest=new URL(response.headers.get('Location'));
        expect(dest.origin+dest.pathname).toBe(chooser);
        return route.fulfill({contentType:'text/html',body:'<script>location.replace('+JSON.stringify(dest.href)+'+location.hash)</script>'});
      }
      return route.fulfill({status:response.status,headers:Object.fromEntries(response.headers),body:await response.text()});
    }
    if([website,protectedOrigin].includes(url.origin) && /^\/(?:de\/|en\/)?inloggen\/$/.test(url.pathname))
      return route.fulfill({contentType:'text/html',body:html});
    if(url.origin===website && url.pathname==='/api/auth-methods'){
      if(missingMetadata)return route.fulfill({status:503,json:{ok:false}});
      const response=await onRequestGet({request:new Request(url),env:{
        CWS_APP_URL:protectedOrigin,CWS_SIGN_IN_CODE_ENABLED:'true',
        CWS_ACCESS_LOGIN_METHODS:[{type:'passkeys',enabled:true},{type:'google',enabled:true},{type:'oidc',purpose:'cws-password',enabled:true}]
      }});
      return route.fulfill({status:response.status,json:await response.json()});
    }
    if([website,protectedOrigin].includes(url.origin) && /^\/(assets|js|css)\//.test(url.pathname))
      return route.fulfill({response:await context.request.get(baseURL+url.pathname+url.search)});
    if(url.origin===account && url.pathname==='/account/start'){
      const state=url.searchParams.get('state');
      expect(state).toMatch(/^[a-f0-9]{32}$/);
      return route.fulfill({contentType:'text/html',body:'<script>location.replace("'+chooser+'?resume='+state+'")</script>'});
    }
    if(url.origin===protectedOrigin && url.pathname==='/materiaalplanning/' && url.searchParams.has('fixture'))
      return route.fulfill({response:await context.request.get(baseURL+'/materiaalplanning/')});
    if(url.origin===protectedOrigin && url.pathname==='/api/material-planning')
      return route.fulfill({status:401,json:{error:'Sign in again'}});
    if(url.origin===protectedOrigin)
      return route.fulfill({contentType:'text/html',body:'<main>Protected Planning fixture</main>'});
    return route.abort('blockedbyclient');
  });
  return visits;
}

test('legacy app entry, invitations and mobile bookmarks resume once at the protected document',async({page,context,baseURL})=>{
  const visits=await install(context,baseURL);
  await page.setViewportSize({width:360,height:800});
  const token='ac'.repeat(32);
  for(const [index,[entry,expected]] of [
    ['/', '/app/?lang=nl'],
    ['/app/#p-private', '/app/?lang=nl#p-private'],
    ['/beheer/#tab-private', '/beheer/?lang=nl#tab-private'],
    ['/revisie/?id=report-private&lang=de#v-private','/revisie/?id=report-private&lang=de#v-private'],
    ['/uitnodiging/?token='+token+'&lang=en','/uitnodiging/?token='+token+'&lang=en'],
    ['/inloggen/#cws-invite?token='+token+'&lang=de','/uitnodiging/?token='+token+'&lang=de'],
    ['/inloggen/?next='+encodeURIComponent('/beheer/?tab=abonnement&company=id-private')+'#action-private','/beheer/?tab=abonnement&company=id-private#action-private'],
    ['/planning-delen/?token=opaque%2Fvalue-private#project','/planning-delen/?token=opaque%2Fvalue-private#project']
  ].entries()){
    visits.length=0;
    await page.goto(app+entry,{waitUntil:'commit'});
    const choices=page.locator('[data-login-method]');
    await expect(choices).toHaveCount(4);
    await expect(page.locator('a[href^="'+protectedOrigin+'"]')).toHaveCount(0);
    await expect(page.locator('[data-login-primary]')).toBeHidden();
    expect(await page.locator('body').innerText()).not.toMatch(/Cloudflare|\bOIDC\b/);
    await choices.nth(index%4).click();
    await expect(page).toHaveURL(protectedOrigin+expected);
    const starts=visits.filter(v=>v.url.origin===account);
    expect(starts).toHaveLength(1);
    expect(starts[0].url.searchParams.get('method')).toBe(methods[index%4]);
    expect(starts[0].referer).toBeUndefined();
    expect(visits.filter(v=>v.url.origin===protectedOrigin)).toHaveLength(1);
    for(const {url,referer} of visits.filter(v=>[website,account].includes(v.url.origin))){
      expect(url.href+(referer||'')).not.toContain('-private');
      expect(url.href+(referer||'')).not.toContain(token);
    }
  }
});

test('opening a deep-link choice in a fresh tab keeps the method and private destination',async({page,context,baseURL})=>{
  const visits=await install(context,baseURL);
  const next='/betalen/status/?orderId=order-private&company=company-private#payment';
  await page.goto(chooser+'#cws-open?'+new URLSearchParams({next}));
  const control=page.locator('[data-login-method]').last();
  await expect(control).toBeVisible();
  const href=new URL(await control.getAttribute('href'));
  expect(href.origin+href.pathname+href.search).toBe(chooser);
  const tab=await context.newPage();
  await tab.goto(href.href,{waitUntil:'commit'});
  await expect(tab).toHaveURL(protectedOrigin+next);
  const starts=visits.filter(v=>v.url.origin===account);
  expect(starts).toHaveLength(1);
  expect(starts[0].url.searchParams.get('method')).toBe('code');
  expect(starts[0].url.href).not.toContain('-private');
  expect(starts[0].referer).toBeUndefined();
  await expect(page).toHaveURL(chooser+'#cws-open?'+new URLSearchParams({next}));
});

for(const mode of ['unavailable metadata','stale app alias']){
  test(mode+' never falls back to the old Access chooser or redirects in a loop',async({page,context,baseURL})=>{
    const visits=await install(context,baseURL,mode==='stale app alias'?{appOrigin:app}:{missingMetadata:true});
    await page.goto(chooser);
    await expect(page.getByRole('button',{name:'Try again'})).toBeVisible();
    await expect(page.locator('[data-login-primary]')).toBeHidden();
    await expect(page.locator('a[href^="'+protectedOrigin+'"]')).toHaveCount(0);
    expect(visits.some(v=>[app,account,protectedOrigin].includes(v.url.origin))).toBe(false);
  });
}

test('the legacy login copy inside a protected session no longer shows a second chooser',async({page,context,baseURL})=>{
  const visits=await install(context,baseURL);
  await page.goto(protectedOrigin+'/inloggen/?next='+encodeURIComponent('/beheer/?company=id-private')+'#detail',{waitUntil:'commit'});
  await expect(page.locator('[data-login-method]')).toHaveCount(4);
  expect(new URL(page.url()).origin).toBe(website);
  await page.locator('[data-login-method]').first().click();
  await expect(page).toHaveURL(protectedOrigin+'/beheer/?company=id-private#detail');
  expect(visits.filter(v=>v.url.origin===account)).toHaveLength(1);
  expect(visits.filter(v=>v.url.origin===website).some(v=>v.url.href.includes('id-private'))).toBe(false);
});

test('expired material sessions return to the selected project after sign-in',async({page,context,baseURL})=>{
  await install(context,baseURL);
  await page.goto(protectedOrigin+'/materiaalplanning/?fixture=1&planningProjectId=project-private&lang=de#item');
  const login=page.locator('a.mpl-button');
  await expect(login).toBeVisible();
  expect(new URL(await login.getAttribute('href')).search).toBe('');
  await login.click();
  await page.locator('[data-login-method]').first().click();
  await expect(page).toHaveURL(protectedOrigin+'/materiaalplanning/?lang=de&planningProjectId=project-private#item');
});

test('security settings open the public Planning sign-in methods in an isolated tab',async({page,context,baseURL})=>{
  await install(context,baseURL);
  await page.goto(protectedOrigin+'/app/');
  await page.evaluate(()=>{
    window.CWSCompany={get:()=>({companyId:'test',email:'local@example.test'}),
      fetch:async()=>new Response(JSON.stringify({version:1,settings:{}}))};
    window.UI={openModal:({contentEl})=>document.body.append(contentEl)};
  });
  await page.addScriptTag({url:'/js/core/account_preferences.js'});
  await page.evaluate(()=>window.CWSAccountPreferences.show('security'));
  const login=page.locator('.r02-account-preferences a');
  await expect(login).toHaveAttribute('href',chooser);
  await expect(login).toHaveAttribute('rel','noopener noreferrer');
  await expect(login).toHaveAttribute('target','_blank');
});

test('redirect rules keep private deep links out of the public URL and retain a validated destination',async({page,context,baseURL})=>{
  const visits=await install(context,baseURL);
  for(const [suffix,expected] of [
    ['?next=/','/app/?lang=nl'],
    ['?next=/beheer/#tab-private','/beheer/?lang=nl#tab-private'],
    ['#cws-alias/?project=test-private','/app/?project=test-private'],
    ['#cws-alias/inloggen/?next='+encodeURIComponent('/beheer/?company=company-private&lang=de'),'/beheer/?company=company-private&lang=de'],
    ['#cws-alias/revisie/index.html?lang=en&token=test%2Fpart-private','/revisie/?lang=en&token=test%2Fpart-private'],
    ['#cws-alias/betalen/status/?orderId=order-private&company=c-private','/betalen/status/?orderId=order-private&company=c-private']
  ]){
    visits.length=0;
    await page.goto(chooser+suffix,{waitUntil:'commit'});
    const choices=page.locator('[data-login-method]');
    await expect(choices).toHaveCount(4);
    await choices.nth(1).click();
    await expect(page).toHaveURL(protectedOrigin+expected);
    for(const {url,referer} of visits.filter(v=>[website,account].includes(v.url.origin)))expect(url.href+(referer||'')).not.toContain('-private');
  }
  for(const bad of ['//foreign.example','/api/state','/inloggen/?next=https%3A%2F%2Fforeign.example','/app/../beheer/']){
    await page.goto('about:blank');
    await page.goto(chooser+'#cws-alias'+bad);
    await expect(page.locator('[data-login-copy]')).toContainText('incomplete');
    await expect(page.locator('[data-login-method]')).toHaveCount(0);
  }
});
