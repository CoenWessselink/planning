import {test,expect} from '@playwright/test';
import {onRequestGet} from '../../../functions/api/auth-methods.js';

async function configure(page,baseURL){
  const origin=new URL(baseURL).origin;
  expect(['localhost','127.0.0.1','[::1]']).toContain(new URL(baseURL).hostname);
  await page.context().route('**/*',route=>new URL(route.request().url()).origin===origin
    ? route.continue() : route.abort('blockedbyclient'));
  await page.route('**/api/auth-methods?**',async route=>{
    const response=await onRequestGet({
      request:new Request(route.request().url()),
      env:{
        CWS_LOCAL_AUTH_BYPASS:'true',CWS_APP_URL:origin,CWS_SIGN_IN_CODE_ENABLED:'true',
        CWS_ACCESS_LOGIN_METHODS:[
          {type:'google-apps',enabled:true},
          {type:'passkeys',enabled:true},{type:'google',enabled:true},
          {type:'oidc',purpose:'cws-password',enabled:true}
        ]
      }
    });
    await route.fulfill({status:response.status,json:await response.json()});
  });
  return origin;
}

const labels=['Inloggen met passkey','Inloggen met wachtwoord','Inloggen met Google','Inloggen met e-mailcode'];
const translated={
  nl:['Inloggen bij CWS Planning',labels,'Kies hoe u wilt inloggen.','Wachtwoord vergeten?','Account aanmaken'],
  en:['Log in to CWS Planning',['Sign in with passkey','Sign in with mail','Sign in with Google','Sign in with code'],'Choose how you want to sign in.','Forgot your password?','Create an account'],
  de:['Bei CWS Planning anmelden',['Mit Passkey anmelden','Mit Passwort anmelden','Mit Google anmelden','Mit E-Mail-Code anmelden'],'Wählen Sie, wie Sie sich anmelden möchten.','Passwort vergessen?','Konto erstellen']
};

const methods=['passkey','mail','google','code'];
const root='https://account.cws-planning.com/account/';
const start=(method,locale='nl')=>root+'start?method='+method+'&site=planning&lang='+locale;

test('91003 four independent choices in the product sign-in panel',async({page,baseURL},info)=>{
  const origin=await configure(page,baseURL);
  for(const [language,width] of [['nl',320],['en',390],['de',768],['en',1280]]){
    await page.setViewportSize({width,height:900});
    await page.goto((language==='nl'?'':'/'+language)+'/inloggen/?lang='+language);
    const panel=page.locator('[data-login-panel]');
    const [title,buttons,intro,forgot,register]=translated[language];
    await expect(panel.locator('h1')).toHaveText(title);
    const choices=panel.locator('[data-login-method]');
    await expect(choices).toHaveText(buttons);
    await expect(choices.locator('.login-method-icon svg')).toHaveCount(4);
    await expect(panel.locator('[data-login-copy]')).toHaveText(intro);
    await expect(panel.locator('[href^="mailto:"]')).toHaveAttribute('href','mailto:info@cws-planning.nl');
    expect(await page.locator('body').innerText()).not.toMatch(/Cloudflare|\bOIDC\b|Projectmanagement en Engineering/i);
    for(const [index,method] of methods.entries()){
      await expect(choices.nth(index)).toHaveAttribute('href',start(method,language));
      await expect(choices.nth(index)).toHaveAttribute('referrerpolicy','no-referrer');
    }
    for(const [path,action] of [['forgot',panel.getByText(forgot)],['register',panel.getByText(register)]]){
      await expect(action).toHaveAttribute('href',root+path+'?lang='+language+'&product=planning');
      await expect(action).toHaveAttribute('referrerpolicy','no-referrer');
    }
    expect(await page.evaluate(()=>Object.keys(sessionStorage).filter(key=>key.startsWith('cws.planning.signin.')))).toEqual([]);
    await page.evaluate(()=>document.fonts.ready);
    const boxes=await choices.evaluateAll(els=>els.map(el=>el.getBoundingClientRect()));
    for(const [i,box] of boxes.entries()){
      expect(box.height).toBeGreaterThanOrEqual(44);
      expect(box.left).toBe(boxes[0].left);
      if(i)expect(box.top).toBeGreaterThan(boxes[i-1].bottom);
    }
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
    await page.screenshot({path:info.outputPath('login-'+width+'.png')});
  }
});

test('each method sends only a nonce and consumes its validated original destination once',async({page,baseURL})=>{
  const origin=await configure(page,baseURL);
  await page.route(root+'start?**',route=>route.fulfill({contentType:'text/html',body:'<main>Local identity fixture</main>'}));
  const seen=new Set();
  for(const [index,destination] of ['/uitnodiging/?token=opaque%2Fvalue','/beheer/?start=1&draft=opaque','/app/#project','/betalen/status/?orderId=fixture','/revisie/?id=frozen&kind=planboard&lang=de','/planning-delen/?token=shared','/beheer/?trial=1&guided=1&sector=staalbouwer&lang=nl','/beheer/?trial=1&guided=1&sector=afbouw&lang=en','/beheer/?trial=1&guided=1&sector=projectontwikkelaar&lang=de','/beheer/?trial=1&guided=1&sector=renovatie&lang=nl'].entries()){
    const target=origin+destination;
    await page.route(target.split('#')[0],route=>route.fulfill({contentType:'text/html',body:'<main>Protected Planning fixture</main>'}));
    await page.goto('/inloggen/?next='+encodeURIComponent(destination));
    const choices=page.locator('[data-login-method]');
    await expect(choices).toHaveText(labels);
    await expect(page.locator('[data-login-account]')).toHaveCount(0);
    const request=page.waitForRequest(req=>req.url().startsWith(root+'start?'));
    await choices.nth(index%4).press('Enter');
    const sent=await request;
    expect(sent.headers().referer).toBeUndefined();
    const state=new URL(sent.url()).searchParams.get('state');
    expect(state).toMatch(/^[a-f0-9]{32}$/);
    expect(seen.has(state)).toBe(false);seen.add(state);
    expect(sent.url()).toBe(start(methods[index%4])+'&state='+state);
    await expect(page).toHaveURL(sent.url());
    const resume='/inloggen/?resume='+state;
    await page.goto(resume);
    await expect(page).toHaveURL(target);
    expect(await page.evaluate(state=>sessionStorage.getItem('cws.planning.signin.'+state),state)).toBeNull();
    await page.goto(resume);
    await expect(page.locator('[data-login-copy]')).toContainText('verlopen');
    await expect(choices).toHaveText(labels);
  }
});

test('emailed invitations keep the token out of public requests, then reopen the protected invitation in its own language',async({page,baseURL})=>{
  const origin=await configure(page,baseURL);
  const token='ab'.repeat(32);
  const destination=origin+'/uitnodiging/?token='+token+'&lang=de';
  const requests=[];
  page.on('request',req=>requests.push(req.url().split('#')[0]));
  await page.route(root+'start?**',route=>route.fulfill({contentType:'text/html',body:'<main>Account fixture</main>'}));
  await page.route(destination,route=>route.fulfill({contentType:'text/html',body:'<main>Invitation fixture</main>'}));
  for(const index of [1,3]){
    requests.length=0;
    await page.goto('/inloggen/#cws-invite?token='+token+'&lang=de&next=https%3A%2F%2Fexample.invalid');
    await expect(page.locator('[data-login-copy]')).toContainText('de uitnodiging hebt ontvangen');
    await expect(page.locator('[data-login-method]')).toHaveText(labels);
    const sent=page.waitForRequest(req=>req.url().startsWith(root+'start?'));
    await page.locator('[data-login-method]').nth(index).click();
    const request=await sent;
    const state=new URL(request.url()).searchParams.get('state');
    expect(request.headers().referer).toBeUndefined();
    expect(request.url()).toBe(start(methods[index%4])+'&state='+state);
    expect(requests.some(url=>url.includes(token))).toBe(false);
    await page.goto('/inloggen/?resume='+state);
    await expect(page).toHaveURL(destination);
    expect(requests.filter(url=>url.includes(token))).toEqual([destination]);
  }
  await page.goto('/inloggen/#cws-invite?token='+token+'&token=second');
  await expect(page.locator('[data-login-copy]')).toContainText('onvolledig');
});

test('an expired or untrusted stored destination cannot redirect',async({page,baseURL})=>{
  const origin=await configure(page,baseURL);
  const state='a'.repeat(32);
  await page.goto('/inloggen/');
  for(const [url,offset] of [[origin+'/app/',-1],['https://other.invalid/app/',60000],[origin+'/api/state',60000],[origin+'/app/%2F',60000]]){
    await page.evaluate(({state,url,offset})=>sessionStorage.setItem('cws.planning.signin.'+state,JSON.stringify({url,expires:Date.now()+offset})),{state,url,offset});
    await page.goto('/inloggen/?resume='+state);
    await expect(page.locator('[data-login-copy]')).toContainText('verlopen');
    await expect(page.locator('[data-login-method]')).toHaveText(labels);
    expect(await page.evaluate(state=>sessionStorage.getItem('cws.planning.signin.'+state),state)).toBeNull();
  }
});

test('blocked storage keeps standalone provider selection and protects invitation data',async({page,baseURL})=>{
  const origin=await configure(page,baseURL);
  await page.addInitScript(()=>Object.defineProperty(window,'sessionStorage',{get(){throw new Error('Storage disabled');}}));
  await page.route(root+'start?**',route=>route.fulfill({contentType:'text/html',body:'<main>Local identity fixture</main>'}));
  await page.goto('/inloggen/');
  await page.locator('[data-login-method]').nth(1).click();
  await expect(page).toHaveURL(start('mail'));
  const invitation='/uitnodiging/?token=opaque%2Fvalue';
  await page.route(origin+invitation,route=>route.fulfill({contentType:'text/html',body:'<main>Protected Planning fixture</main>'}));
  await page.goto('/inloggen/?next='+encodeURIComponent(invitation));
  await page.locator('[data-login-method]').nth(3).click();
  await expect(page).toHaveURL(/\/inloggen\//);
  await expect(page.locator('[data-login-copy]')).toContainText('Sta tijdelijke browseropslag toe');
});

test('a signed-in user without a company gets invitation help in each language',async({page,baseURL})=>{
  await configure(page,baseURL);
  await page.route('**/api/companies',route=>route.fulfill({json:{ok:true,user:{email:'recipient@example.test'},companies:[],selectedCompanyId:null,signupEnabled:true}}));
  for(const [lang,help] of [['en','original invitation'],['nl','oorspronkelijke uitnodiging'],['de','ursprünglichen Einladung']]){
    await page.goto('/beheer/?tab=bedrijven&lang='+lang);
    await expect(page.locator('#portalMain')).toContainText(help);
    await expect(page.locator('#accountLabel')).toHaveText('recipient@example.test');
  }
});


test('all mailed screen routes keep their identifiers in the fragment until the protected app resumes',async({page,baseURL})=>{
  const origin=await configure(page,baseURL);
  await page.route(root+'start?**',route=>route.fulfill({contentType:'text/html',body:'<main>Account fixture</main>'}));
  for(const path of ['/revisie/?id=delivery-private&kind=planboard&lang=de','/revisie/?id=gantt-private','/planning-delen/?token=opaque-private','/uitnodiging/?token=invitation-private&lang=de','/beheer/?tab=abonnement&expectedCompany=company-private','/betalen/status/?orderId=order-private']){
    const target=origin+path,requests=[];
    await page.route(target,route=>route.fulfill({contentType:'text/html',body:'<main>Protected fixture</main>'}));
    const listener=req=>requests.push(req.url().split('#')[0]);page.on('request',listener);
    await page.goto('/inloggen/#cws-open?'+new URLSearchParams({next:path}));
    await expect(page.locator('[data-login-copy]')).toContainText('deze link hebt ontvangen');
    const sent=page.waitForRequest(req=>req.url().startsWith(root+'start?'));
    await page.locator('[data-login-method]').nth(2).click();
    const request=await sent,state=new URL(request.url()).searchParams.get('state');
    expect(requests.some(url=>url.includes('-private'))).toBe(false);
    expect(request.headers().referer).toBeUndefined();
    await page.goto('/inloggen/?resume='+state);
    await expect(page).toHaveURL(target);
    page.off('request',listener);
  }
  for(const next of ['//outside.test/revisie/','/api/state','/revisie/%2f']){
    await page.goto('/inloggen/#cws-open?'+new URLSearchParams({next}));
    await expect(page.locator('[data-login-copy]')).toContainText('onvolledig');
    await expect(page.locator('[data-login-method]')).toHaveCount(0);
  }
});
