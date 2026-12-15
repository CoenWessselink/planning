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

test('91003 product login presents one action per destination and all enabled providers',async({page,baseURL},info)=>{
  await configure(page,baseURL);
  for(const [language,width] of [['nl',320],['en',390],['de',768],['en',1280]]){
    await page.setViewportSize({width,height:900});
    await page.goto((language==='nl'?'':'/'+language)+'/inloggen/?lang='+language);
    const panel=page.locator('[data-login-panel]');
    await expect(panel.locator('h1')).toHaveText('Log in to CWS-Planning.nl');
    const shared=panel.locator('[data-login-method=access]');
    await expect(shared).toHaveAttribute('data-providers','passkeys cws-password google');
    await expect(shared).toHaveAccessibleDescription(/Passkey.*CWS.*Google/i);
    await expect(panel.locator('[data-login-method]')).toHaveCount(2);
    await expect(panel.locator('[data-login-method=onetimepin]')).toHaveAccessibleName('Sign in with code');
    await expect(panel.locator('[data-login-method=onetimepin]')).toHaveAttribute('href','https://account.cws-planning.com/account/code?lang=en&product=planning');
    await expect(panel.locator('[data-login-email-help]')).toContainText(/acht cijfers|eight digits|acht Ziffern/);
    const destinations=await panel.locator('[data-login-method]').evaluateAll(els=>els.map(el=>el.href));
    expect(new Set(destinations).size).toBe(2);
    await expect(panel.locator('[href^="mailto:"]')).toHaveAttribute('href','mailto:info@cws-planning.nl');
    expect(await page.locator('body').innerText()).not.toMatch(/Cloudflare|\bOIDC\b|Projectmanagement en Engineering/i);
    for(const action of ['forgot','register']){
      const link=panel.locator('[data-login-account="'+action+'"]');
      await expect(link).toHaveAttribute('href','https://account.cws-planning.com/account/'+action+'?lang='+language+'&product=planning');
      await expect(link).toHaveAttribute('referrerpolicy','no-referrer');
    }
    await page.evaluate(()=>document.fonts.ready);
    const boxes=await panel.locator('[data-login-method]').evaluateAll(els=>els.map(el=>el.getBoundingClientRect()));
    for(const [i,box] of boxes.entries()){
      expect(box.height).toBeGreaterThanOrEqual(44);
      expect(box.left).toBe(boxes[0].left);
      if(i)expect(box.top).toBeGreaterThan(boxes[i-1].bottom);
    }
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
    await page.screenshot({path:info.outputPath('login-'+width+'.png')});
  }
});

test('91003 account shortcuts cannot bypass a protected sign-in continuation',async({page,baseURL})=>{
  const origin=await configure(page,baseURL);
  for(const destination of ['/uitnodiging/?token=opaque','/beheer/?start=1&draft=opaque','/app/#project','/betalen/status/?orderId=fixture']){
    await page.goto('/inloggen/?next='+encodeURIComponent(destination));
    const links=page.locator('[data-login-method]');
    await expect(links).toHaveCount(1);
    await expect(links).toHaveAttribute('data-providers','passkeys cws-password google');
    await expect(page.locator('[data-login-copy]')).toContainText('Inloggen met een code');
    for(const link of await links.all())await expect(link).toHaveAttribute('href',origin+destination);
    await expect(page.locator('[data-login-account]')).toHaveCount(0);
  }
});
