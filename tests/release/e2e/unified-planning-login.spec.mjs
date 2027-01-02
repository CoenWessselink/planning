import {test, expect} from '@playwright/test';
import {handleRequest} from '../../../recovery/access-origin-20261204/worker.mjs';
import {onRequestGet} from '../../../functions/api/auth-methods.js';

import {createMigratedDb} from '../helpers/d1-sqlite.mjs';
import {makeContext,makeRequest} from '../helpers/context.mjs';
import {onRequestPost as createCompany} from '../../../functions/api/companies.js';
import * as invitations from '../../../functions/api/invitations.js';
import {onRequest as withHeaders} from '../../../functions/_middleware.js';
import * as boardApi from '../../../functions/api/planboards.js';
import * as participants from '../../../functions/api/board-participants.js';
import {provisionCompany,scopedDatabase} from '../../../functions/api/_tenancy.js';
import {readActiveState} from '../../../functions/api/_state_storage.js';
import relay from '../../../workers/mail-relay/index.mjs';

const website='https://www.cws-planning.com';
const app='https://app.cws-planning.com';
const protectedOrigin='https://planning-cop.pages.dev';
const account='https://account.cws-planning.com';
const chooser=website+'/inloggen/';
const methods=['passkey','mail','google','code'];

// All hosts in this suite are fixtures. The test only loads files from the
// local Pages build, and exercises the real document Worker and login script.
async function install(context,baseURL,{missingMetadata=false,appOrigin=protectedOrigin,sessionCheck=false,protectedReturn=false}={}){
  expect(new URL(baseURL).hostname).toBe('127.0.0.1');
  const login=await context.request.get(baseURL+'/inloggen/');
  expect(login.ok()).toBe(true);
  const html=(await login.text())
    .replace(/(<script type="application\/json" id="cws-public-config">)([^<]+)/,(_,tag,data)=>
      tag+JSON.stringify({...JSON.parse(data),publicOrigin:website,appOrigin,protectedReturn}))
    .replaceAll('href="/beheer/', 'href="'+protectedOrigin+'/beheer/');
  const visits=[];
  await context.route('**/*',async route=>{
    const req=route.request(), url=new URL(req.url());
    url.hash='';
    visits.push({url,referer:req.headers().referer});
    if(url.origin===website && url.pathname.startsWith('/inloggen/oud/')){
      const response=await withHeaders({request:new Request(url),env:{CWS_PUBLIC_URL:website},next:()=>{throw Error('Missing document bridge')}});
      return route.fulfill({status:response.status,headers:Object.fromEntries(response.headers),body:await response.text()});
    }
    if(protectedReturn && url.origin===protectedOrigin && url.pathname.startsWith('/cws-hervat/')){
      const result=new URL(url); result.pathname=result.pathname.slice('/cws-hervat'.length);
      return route.fulfill({contentType:'text/html',body:'<script>location.replace('+JSON.stringify(result.href)+'+location.hash)</script>'});
    }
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
    {
      if(sessionCheck){
        const result=await withHeaders({request:new Request(url),env:{CWS_PUBLIC_URL:website},next:()=>new Response(html,{headers:{'Content-Type':'text/html;charset=UTF-8'}})});
        return route.fulfill({status:result.status,headers:Object.fromEntries(result.headers),body:await result.text()});
      }
      return route.fulfill({contentType:'text/html',body:html});
    }
    if(url.origin===website && url.pathname==='/api/auth-methods'){
      if(missingMetadata)return route.fulfill({status:503,json:{ok:false}});
      const response=await onRequestGet({request:new Request(url),env:{
        CWS_APP_URL:protectedOrigin,CWS_SIGN_IN_CODE_ENABLED:'true',...(sessionCheck?{CWS_PUBLIC_URL:website}:{}),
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

test('Gantt login starts with the four CWS choices and restores Gantt after each method',async({page,context,baseURL})=>{
  const visits=await install(context,baseURL,{sessionCheck:true});
  const link=chooser+'?next='+encodeURIComponent('/app/?app=gantt');
  for(const [index,method] of methods.entries()){
    visits.length=0;
    await page.setViewportSize(index%2?{width:390,height:844}:{width:1440,height:900});
    await page.goto(link);
    const choices=page.locator('[data-login-method]');
    await expect(choices).toHaveCount(4);
    await expect(page.locator('a[href^="'+protectedOrigin+'"]')).toHaveCount(0);
    expect(visits.some(v=>v.url.origin===protectedOrigin)).toBe(false);
    await choices.nth(index).click();
    await expect(page).toHaveURL(protectedOrigin+'/app/?app=gantt&lang=nl');
    expect(visits.filter(v=>v.url.origin===account).map(v=>v.url.searchParams.get('method'))).toEqual([method]);
  }
});

test('production QR opens CWS login and privately restores the selected Gantt project',async({page,context,baseURL})=>{
  const visits=await install(context,baseURL,{sessionCheck:true});
  await page.goto(protectedOrigin+'/app/');
  await page.evaluate(()=>{
    const project='P-1 + á/project-private',company={companyId:'co-private'};
    const projects={order:[project],byId:{[project]:{id:project,name:'Test'}}};
    window.CWS={storageStatus:{stateSource:'remote-d1'},getState:()=>({projects}),hasPermission:p=>p==='view_planning'};
    window.CWSCompany={get:()=>company,moduleAllowed:app=>app==='gantt',planningOnly:()=>false};
    window.CWS_ProjectAccess={selectedProject:()=>project,canManage:()=>true};
    const frame=document.createElement('div');frame.id='appFrame';frame.dataset.loadedApp='gantt';document.body.append(frame);
  });
  await page.addScriptTag({url:'/js/core/project-qr.js'});
  await page.evaluate(()=>window.CWSProjectQR.open());
  const next='/app/?'+new URLSearchParams({app:'gantt',projectId:'P-1 + á/project-private',qrCompany:'co-private'});
  const link=await page.locator('#cws-project-qr a').getAttribute('href');
  expect(link).toBe(chooser+'#cws-open?'+new URLSearchParams({next}));
  visits.length=0;
  await page.goto(link);
  await expect(page.locator('[data-login-method]')).toHaveCount(4);
  await page.locator('[data-login-method="onetimepin"]').click();
  await expect(page).toHaveURL(protectedOrigin+next);
  for(const {url,referer} of visits.filter(v=>[website,account].includes(v.url.origin)))
    expect(url.href+(referer||'')).not.toContain('-private');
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
    await expect(page.getByRole('button',{name:'Opnieuw proberen'})).toBeVisible();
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
    ['?app=gantt&projectId=projectA&qrCompany=coA#task-7','/app/?app=gantt&projectId=projectA&qrCompany=coA#task-7'],
    ['#cws-alias/?project=test-private','/app/?project=test-private'],
    ['#cws-alias/gantt/?projectId=project-private&app=other','/app/?projectId=project-private&app=gantt'],
    ['#cws-alias/login/?next=%2Fapp%2F%3Fapp%3Dgantt','/app/?app=gantt'],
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
    await expect(page.locator('[data-login-copy]')).toContainText('onvolledig');
    await expect(page.locator('[data-login-method]')).toHaveCount(0);
  }
});

test('empty module bookmarks show four choices without probing Access, returning sessions require 204',async({page,context,baseURL})=>{
  await install(context,baseURL,{sessionCheck:true});
  let probes=0;
  await context.route(protectedOrigin+'/api/signin-status',route=>{
    probes++;
    return route.fulfill({status:204,headers:{'Access-Control-Allow-Origin':website,'Access-Control-Allow-Credentials':'true'}});
  });
  for(const path of ['app/?app=gantt','gantt/','login/','ketenplanning/']){
    await page.goto('about:blank');
    await page.goto(chooser+'#cws-alias/'+path);
    await expect(page.locator('[data-login-method]')).toHaveCount(4);
    expect(probes).toBe(0);
  }
  await page.evaluate(()=>localStorage.setItem('cws.planning.lastReturn',String(Date.now())));
  await page.goto('about:blank');
  await page.goto(chooser+'#cws-alias/app/?app=gantt',{waitUntil:'commit'});
  await expect(page).toHaveURL(protectedOrigin+'/app/?app=gantt');
  expect(probes).toBe(1);
});

test('captured trial and project emails survive blocked images and resume at the intended company and project',async({page,context,baseURL})=>{
  const visits=await install(context,baseURL);
  await page.setViewportSize({width:360,height:800});
  await page.route('**/cws-logo-mail.png',route=>route.abort('blockedbyclient'));
  const db=createMigratedDb(),messages=[];
  const owner='trial-owner@example.test',guest='project-guest@example.test';
  const env={CWS_SIGNUP_ENABLED:'true',CWS_APP_URL:protectedOrigin,CWS_PUBLIC_URL:website,
    CWS_MAIL_PROVIDER:'cloudflare-worker',CWS_MAILER:{fetch:req=>relay.fetch(req,{
      EMAIL:{async send(message){messages.push(message);return {messageId:'local-'+messages.length};}}
    })}};
  const ctx=(path,email,body,companyId)=>makeContext(db,makeRequest('http://127.0.0.1/api/'+path,{
    email,method:body?'POST':'GET',body,
    headers:companyId?{Cookie:'cws_company='+companyId,'X-CWS-Company':companyId}:{}
  }),env);
  async function follow(message,label){
    await page.goto('about:blank');
    await page.setContent(message.html);
    const link=page.getByRole('link',{name:label,exact:true});
    await expect(link).toBeVisible();
    const href=new URL(await link.getAttribute('href'));
    expect(href.origin+href.pathname+href.search).toBe(chooser);
    expect(message.text).toContain(href.href);
    await link.click();
    await expect(page.locator('[data-login-method]')).toHaveCount(4);
    await page.locator('[data-login-method]').nth(1).click();
    await page.waitForURL(protectedOrigin+'/**');
    return new URL(page.url());
  }
  try{
    const created=await createCompany(ctx('companies',owner,{action:'create',requestId:crypto.randomUUID(),
      startTrial:true,starterDemo:true,name:'Demo workspace',contactEmail:'invoice@example.test',language:'nl'}));
    expect(created.status).toBe(201);
    const {company,welcomeEmail}=await created.json();
    expect(welcomeEmail).toMatchObject({accepted:true,deliveryConfirmed:false});
    expect(messages).toHaveLength(1);
    expect(messages[0].to).toBe(owner);
    expect(messages[0].text).toContain('Your free trial ends');
    const welcome=await follow(messages[0],'Open your company workspace');
    expect(welcome.pathname).toBe('/beheer/');
    expect(welcome.searchParams.get('expectedCompany')).toBe(company.id);
    expect(welcome.searchParams.get('tab')).toBe('overzicht');
    expect(welcome.searchParams.has('start')).toBe(false);
    const {state}=await readActiveState(scopedDatabase(db,company.id));
    const projectId=state.projects.order[0];
    const invited=await invitations.onRequestPost(ctx('invitations',owner,{
      email:guest,displayName:'Guest',projectId,projectRole:'viewer',scopeKind:'project'
    },company.id));
    expect(invited.status).toBe(201);
    expect(messages).toHaveLength(2);
    expect(messages[1].to).toBe(guest);
    const received=await follow(messages[1],'Open invitation');
    expect(received.pathname).toBe('/uitnodiging/');
    const token=received.searchParams.get('token');
    expect(token).toMatch(/^[a-f0-9]{64}$/);
    for(const {url,referer} of visits.filter(v=>[website,account].includes(v.url.origin))){
      expect(url.href+(referer||'')).not.toContain(token);
      expect(url.href+(referer||'')).not.toContain(company.id);
    }
    const accept=email=>invitations.onRequestPost(ctx('invitations',email,{action:'accept',token}));
    expect((await accept('other@example.test')).status).toBe(404);
    const accepted=await accept(guest);
    expect(accepted.status).toBe(200);
    const result=await accepted.json();
    expect(result.hasCompanyAccess).toBe(false);
    expect(result.company.moduleIds).toEqual(['gantt']);
    expect(new URL(result.nextUrl,protectedOrigin).searchParams.get('projectId')).toBe(projectId);
    const reopened=await invitations.onRequestGet(ctx('invitations?token='+token,guest));
    expect((await reopened.json()).sharedProject).toMatchObject({companyId:company.id,projectId});
  }finally{db.close();}
});

test('P10 P12 P13 A15 a captured board mail opens the German reader after sign-in and reopens it directly with an active session',async({page,context,baseURL})=>{
  const visits=await install(context,baseURL,{sessionCheck:true});
  const db=createMigratedDb(),messages=[],checks=[];
  const id='workspace',owner='sender@example.test',guest='recipient@example.test';
  const env={CWS_APP_URL:protectedOrigin,CWS_PUBLIC_URL:website,CWS_MAIL_PROVIDER:'cloudflare-worker',
    CWS_MAILER:{fetch:req=>relay.fetch(req,{EMAIL:{async send(message){messages.push(message);return {messageId:'board-local'};}}})}};
  const ctx=(path,email,body)=>makeContext(db,makeRequest('http://127.0.0.1/api/'+path,{
    email,method:body?'POST':'GET',body,
    headers:email===owner?{Cookie:'cws_company='+id,'X-CWS-Company':id}:{}
  }),env);
  let signedIn=false;
  await context.route(protectedOrigin+'/api/signin-status',async route=>{
    const req=route.request();
    checks.push({method:req.method(),origin:req.headers().origin,referer:req.headers().referer});
    if(!signedIn)return route.fulfill({status:403,body:''});
    return route.fulfill({status:204,headers:{'Access-Control-Allow-Origin':website,'Access-Control-Allow-Credentials':'true','Cache-Control':'no-store'}});
  });
  await context.route(protectedOrigin+'/revisie/**',async route=>{
    if(!signedIn)return route.abort();
    return route.fulfill({response:await context.request.get(baseURL+'/revisie/')});
  });
  await context.route(protectedOrigin+'/api/board-participants**',async route=>{
    if(!signedIn)return route.abort();
    const req=route.request(),post=req.method()==='POST';
    const response=await (post?participants.onRequestPost:participants.onRequestGet)(
      ctx('board-participants'+new URL(req.url()).search,guest,post?req.postDataJSON():undefined));
    return route.fulfill({status:response.status,json:await response.json()});
  });
  try {
    await provisionCompany(db,{id,name:'Sample workshop',ownerEmail:owner,status:'active'});
    const document={view:'list',columns:[{id:'one',name:'Montage'},{id:'two',name:'Nicht geteilt'}],
      rows:[{id:'row',cells:{one:'Beispiel',two:'PRIVATE-CELL'}}]};
    const made=await boardApi.onRequestPost(ctx('planboards',owner,{action:'create',boardId:'work',version:0,requestId:'create-work',name:'Montageplan',document}));
    expect(made.status).toBe(200);
    const data={action:'invite',requestId:'invite-work',boardId:'work',role:'viewer',email:guest,
      inviter:'forged@example.test',language:'de',sendEmail:true,columns:['one'],accessExpiresAt:new Date(Date.now()+7*86400000).toISOString()};
    const sent=await participants.onRequestPost(ctx('board-participants',owner,data));
    expect(sent.status).toBe(201);
    expect((await sent.json()).invitation.deliveryStatus).toBe('sent');
    await participants.onRequestPost(ctx('board-participants',owner,data));
    expect(messages).toHaveLength(1);
    const message=messages[0];
    expect(message.to).toBe(guest);expect(message.subject).toContain('Montageplan');
    for(const text of [message.text,message.html]){
      expect(text).toContain('Invited by: '+owner);expect(text).toContain('Sample workshop');
      expect(text).not.toContain('forged@example.test');
    }
    await page.setViewportSize({width:320,height:680});await page.setContent(message.html);
    await expect(page.locator('img')).toHaveCount(0);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
    const action=page.getByRole('link',{name:'Open invitation',exact:true});
    const url=await action.getAttribute('href');
    const next=new URLSearchParams(new URL(url).hash.slice('#cws-open?'.length)).get('next');
    const token=new URL(next,protectedOrigin).searchParams.get('token');
    expect(token).toMatch(/^[a-f0-9]{64}$/);
    await action.click();
    await expect(page.locator('[data-login-method]')).toHaveCount(4);
    expect(checks).toEqual([{method:'GET',origin:website,referer:undefined}]);
    signedIn=true;
    await page.locator('[data-login-method]').nth(1).click();
    await expect(page).toHaveURL(protectedOrigin+next);
    await expect(page.locator('html')).toHaveAttribute('lang','de');
    await page.getByRole('button',{name:'Einladung annehmen'}).click();
    await expect(page.locator('#schedule')).toContainText('Beispiel');
    await expect(page.locator('body')).not.toContainText('PRIVATE-CELL');
    await page.goto(url,{waitUntil:'commit'});
    await expect(page).toHaveURL(protectedOrigin+next);
    await expect(page.locator('#schedule h2')).toHaveText('Aktuell geteilte Plantafel');
    await expect(page.locator('#schedule')).toContainText('Beispiel');
    await expect(page.locator('body')).not.toContainText('PRIVATE-CELL');
    expect(checks).toHaveLength(2);expect(visits.filter(v=>v.url.origin===account)).toHaveLength(1);
    for(const {url,referer} of visits.filter(v=>[website,account].includes(v.url.origin)))expect(url.href+(referer||'')).not.toContain(token);
    expect(db.sqlite.prepare('SELECT count(*) n FROM cws_memberships WHERE email=?').get(guest).n).toBe(0);
  } finally {db.close();}
});

test('P10 no session data or destination enters the status request, and invalid or blocked checks keep the chooser',async({page,context,baseURL})=>{
  const visits=await install(context,baseURL,{sessionCheck:true});
  const checks=[];let answer='html';
  await context.route(protectedOrigin+'/api/signin-status',async route=>{
    const req=route.request();
    checks.push({url:req.url(),referer:req.headers().referer,body:req.postData()});
    const headers={'Access-Control-Allow-Origin':website,'Access-Control-Allow-Credentials':'true'};
    if(answer==='html')return route.fulfill({contentType:'text/html',body:'Sign in',headers});
    if(answer==='blocked')return route.abort('blockedbyclient');
    return route.fulfill({status:204,headers});
  });
  const next='/app/?app=gantt&projectId=project-private&lang=en#focus-private';
  const address=chooser+'#cws-open?'+new URLSearchParams({next});
  for(answer of ['html','blocked']){
    await page.goto('about:blank');await page.goto(address,{waitUntil:'commit'});
    await expect(page.locator('[data-login-method]')).toHaveCount(4);
    await expect(page).toHaveURL(address);
    expect(visits.filter(v=>[account,protectedOrigin].includes(v.url.origin))).toHaveLength(0);
  }
  answer='active';
  await page.goto('about:blank');await page.goto(address,{waitUntil:'commit'});
  await expect(page).toHaveURL(protectedOrigin+next);
  expect(checks).toEqual(Array(3).fill({url:protectedOrigin+'/api/signin-status',referer:undefined,body:null}));
  expect(visits.filter(v=>v.url.origin===account)).toHaveLength(0);
});

for(const width of [1440,390,844])test('old bookmark to one protected return, project and fragment kept · '+width,async({page,context,baseURL})=>{
  const visits=await install(context,baseURL,{sessionCheck:true,protectedReturn:true});
  await page.setViewportSize({width,height:width===844?390:850});
  for(const [path,next] of [
    ['app/index.html?app=gantt&projectId=a%2Bb-private&qrCompany=co-private#list','/app/?app=gantt&projectId=a%2Bb-private&qrCompany=co-private#list'],
    ['ketenplanning/?projectId=abc-private#comment','/ketenplanning/?projectId=abc-private#comment'],
    ['inloggen/?plan=cws-jaar','/beheer/?start=1&plan=cws-jaar'],
    ['login/?next='+encodeURIComponent('https://app.cws-planning.nl/revisie/?id=r-private'),'/revisie/?id=r-private'],
  ]){
    visits.length=0;
    await page.goto(chooser+'oud/'+path,{waitUntil:'commit'});
    await expect(page.locator('[data-login-method]')).toHaveCount(4);
    await page.locator('[data-login-method=onetimepin]').click();
    await expect(page).toHaveURL(protectedOrigin+next);
    expect(visits.filter(v=>v.url.origin===account)).toHaveLength(1);
    expect(visits.filter(v=>v.url.pathname.startsWith('/cws-hervat/'))).toHaveLength(1);
    for(const {url,referer} of visits.filter(v=>[website,account].includes(v.url.origin)&&!v.url.pathname.startsWith('/inloggen/oud/')))
      expect(url.href+(referer||'')).not.toContain('-private');
  }
  await page.goto(chooser+'oud/login/?next=https%3A%2F%2Foutside.example%2Fapp%2F',{waitUntil:'commit'});
  await expect(page.locator('[data-login-copy]')).toContainText('onvolledig');
  await expect(page.locator('[data-login-method]')).toHaveCount(0);
});
