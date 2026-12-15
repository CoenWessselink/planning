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

const labels=['Sign in with passkey','Sign in with mail','Sign in with Google','Sign in with code'];

test('91003 four product choices with direct CWS account forms and a guided provider handoff',async({page,baseURL},info)=>{
  const origin=await configure(page,baseURL);
  for(const [language,width] of [['nl',320],['en',390],['de',768],['en',1280]]){
    await page.setViewportSize({width,height:900});
    await page.goto((language==='nl'?'':'/'+language)+'/inloggen/?lang='+language);
    const panel=page.locator('[data-login-panel]');
    await expect(panel.locator('h1')).toHaveText('Log in to CWS-Planning.nl');
    const choices=panel.locator('[data-login-method]');
    await expect(choices).toHaveText(labels);
    await expect(panel.locator('[data-login-copy]')).toHaveText('Choose how you want to sign in.');
    await expect(panel.locator('[href^="mailto:"]')).toHaveAttribute('href','mailto:info@cws-planning.nl');
    expect(await page.locator('body').innerText()).not.toMatch(/Cloudflare|\bOIDC\b|Projectmanagement en Engineering/i);
    const accountRoot='https://account.cws-planning.com/account/';
    for(const [path,action] of [['login',choices.nth(1)],['code',choices.nth(3)],['forgot',panel.getByText('Forgot your password?')],['register',panel.getByText('Create an account')]]){
      await expect(action).toHaveAttribute('href',accountRoot+path+'?lang=en&product=planning');
      await expect(action).toHaveAttribute('referrerpolicy','no-referrer');
    }
    await page.evaluate(()=>document.fonts.ready);
    const boxes=await choices.evaluateAll(els=>els.map(el=>el.getBoundingClientRect()));
    for(const [i,box] of boxes.entries()){
      expect(box.height).toBeGreaterThanOrEqual(44);
      expect(box.left).toBe(boxes[0].left);
      if(i)expect(box.top).toBeGreaterThan(boxes[i-1].bottom);
    }
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
    await page.screenshot({path:info.outputPath('login-'+width+'.png')});
    for(const i of [0,2]){
      await choices.nth(i).click();
      const proceed=panel.getByRole('link',{name:'Continue',exact:true});
      await expect(proceed).toBeFocused();
      await expect(proceed).toHaveAccessibleDescription(i===0?/passkey/:/Google/);
      await expect(proceed).toHaveAttribute('href',origin+'/app/?lang='+language);
      if(i===0)await page.keyboard.press('Escape');
      else await panel.getByRole('button',{name:'Choose another method'}).click();
      await expect(choices.nth(i)).toBeFocused();
    }
  }
});

test('91003 account choices retain the original signed continuation for every method',async({page,baseURL})=>{
  const origin=await configure(page,baseURL);
  for(const destination of ['/uitnodiging/?token=opaque%2Fvalue','/beheer/?start=1&draft=opaque','/app/#project','/betalen/status/?orderId=fixture','/app/']){
    await page.goto('/inloggen/?next='+encodeURIComponent(destination));
    const choices=page.locator('[data-login-method]');
    await expect(choices).toHaveText(labels);
    await expect(page.locator('[data-login-panel] a[href^="https://account."]')).toHaveCount(0);
    for(const [i,guide] of [/passkey/,/password/,/Google/,/Sign in with code/].entries()){
      await choices.nth(i).press('Enter');
      await expect(page.locator('[data-login-copy]')).toContainText(guide);
      await expect(page.locator('[data-login-continue]')).toHaveAttribute('href',origin+destination);
      await page.getByRole('button',{name:'Choose another method'}).click();
    }
  }
});
