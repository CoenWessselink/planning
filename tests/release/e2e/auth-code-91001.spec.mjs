import {test,expect} from '@playwright/test';
import {onRequestGet} from '../../../functions/api/auth-methods.js';

const codeUrl='https://account.cws-planning.com/account/code?lang=en&product=planning';
const codeButton='[data-login-method="onetimepin"]';
const providers=[{type:'onetimepin',enabled:true},{type:'google',enabled:true},{type:'passkeys',enabled:true}];

async function intercept(page,baseURL,options={}){
  const origin=new URL(baseURL).origin;
  expect(['localhost','127.0.0.1','[::1]']).toContain(new URL(baseURL).hostname);
  await page.context().route('**/*',route=>new URL(route.request().url()).origin===origin
    ? route.continue() : route.abort('blockedbyclient'));
  await page.route('**/api/auth-methods?**',async route=>{
    const response=await onRequestGet({
      request:new Request(route.request().url()),
      env:{CWS_LOCAL_AUTH_BYPASS:'true',CWS_APP_URL:origin,CWS_ACCESS_LOGIN_METHODS:JSON.stringify(providers),
        CWS_SIGN_IN_CODE_ENABLED:options.enabled===false?'false':'true'}
    });
    const data=await response.json();
    if(options.override) data.signInCodeUrl=options.override;
    await route.fulfill({status:response.status,contentType:'application/json',body:JSON.stringify(data)});
  });
  return origin;
}

test('standalone CWS code links to the localized German account route, leaving passkey and Google on Access',async({page,baseURL})=>{
  const origin=await intercept(page,baseURL);
  await page.setViewportSize({width:375,height:780});
  await page.goto('/de/inloggen/?lang=de');
  const localized=codeUrl.replace('lang=en','lang=de');
  const code=page.locator(codeButton);
  await expect(code).toContainText('Mit E-Mail-Code anmelden');
  await expect(code).toHaveCount(1);
  await expect(code).toHaveAttribute('href',localized);
  await expect(code).toHaveAttribute('referrerpolicy','no-referrer');
  const gateway=page.locator('[data-login-method=access]');
  await expect(gateway).toHaveAttribute('data-providers','passkeys google');
  await expect(gateway).toHaveAttribute('href',origin+'/app/?lang=de');
  await page.route(localized,route=>route.fulfill({contentType:'text/html',body:'<main>Local identity fixture</main>'}));
  await code.click();
  await expect(page).toHaveURL(localized);
});

test('signed handoffs and explicit destinations never leave Access even if code metadata is supplied',async({page,baseURL})=>{
  const origin=await intercept(page,baseURL,{override:codeUrl});
  for(const next of ['/uitnodiging/?token=opaque%2Fvalue&company=test','/beheer/?start=1&draft=opaque',
    '/betalen/status/?orderId=order_test&company=test','/app/?company=test#project-123','/app/']){
    await page.goto('/inloggen/?next='+encodeURIComponent(next));
    await expect(page.locator(codeButton)).toHaveCount(0);
    await expect(page.locator('[data-login-method=access]')).toHaveAttribute('data-providers','passkeys google');
    await expect(page.locator('[data-login-method=access]')).toHaveAttribute('href',origin+next);
  }
  await page.goto('/inloggen/?plan=standard-month');
  await expect(page.locator(codeButton)).toHaveCount(0);
    await expect(page.locator('[data-login-method=access]')).toHaveAttribute('data-providers','passkeys google');
    await expect(page.locator('[data-login-method=access]')).toHaveAttribute('href',origin+'/beheer/?start=1&plan=standard-month');
});

test('code metadata is ignored by default and malformed standalone destinations stay on Access',async({page,baseURL})=>{
  const options={enabled:false};
  const origin=await intercept(page,baseURL,options);
  for(const override of [undefined,codeUrl+'&next=/app/',codeUrl.replace('planning.com','planning.com.example.test'),
    codeUrl.replace('product=planning','product=material'),codeUrl.replace('lang=en','lang=de')]){
    options.override=override;
    await page.goto('/inloggen/');
    await expect(page.locator(codeButton)).toHaveCount(0);
    await expect(page.locator('[data-login-method=access]')).toHaveAttribute('data-providers','passkeys google onetimepin');
    await expect(page.locator('[data-login-method=access]')).toHaveAttribute('href',origin+'/app/');
  }
});
