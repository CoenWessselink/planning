import {test,expect} from '@playwright/test';
import {dayPlanningB0} from '../helpers/dayplanning-fixture.mjs';
const ADMIN='local-admin@cws.test',SUBJECT='boot-subject@cws.test';
const headers=(baseURL,id='',email=ADMIN)=>({Origin:new URL(baseURL).origin,'X-CWS-Local-User-Email':email,...(id?{'X-CWS-Company':id,Cookie:'cws_company='+id}:{})});

test('a fresh boot identity demotion discards an earlier admin state before hydration',async({page,context,request,baseURL})=>{
  const created=await request.post('/api/platform',{headers:headers(baseURL),data:{name:'Prefetch authority '+crypto.randomUUID(),ownerEmail:ADMIN,status:'active'}});
  expect(created.status()).toBe(201);const company=(await created.json()).company.id;
  const previous=await request.get('/api/state?payload=raw-state',{headers:headers(baseURL,company)});
  expect((await request.put('/api/state',{headers:headers(baseURL,company),data:{baseVersion:Number(previous.headers()['x-cws-version']),state:dayPlanningB0()}})).ok()).toBe(true);
  expect((await request.put('/api/users',{headers:headers(baseURL,company),data:{email:SUBJECT,displayName:'Prefetch subject',role:'admin',active:true}})).ok()).toBe(true);
  expect((await context.request.post('/api/companies',{headers:headers(baseURL,'',SUBJECT),data:{action:'select',companyId:company}})).ok()).toBe(true);
  await page.setExtraHTTPHeaders({'X-CWS-Local-User-Email':SUBJECT});
  let identities=0,states=0,release;
  const demoted=new Promise(resolve=>release=resolve);
  await page.route('**/api/identity',async route=>{
    identities++;
    // Let the speculative pair capture its original document first. The
    // foreground check must observe the real, newly stored viewer role.
    if(identities>1)await demoted;
    await route.continue();
  });
  await page.route('**/api/state?payload=raw-state',async route=>{
    states++;
    if(states!==1)return route.continue();
    const response=await route.fetch(),body=await response.body();
    expect(response.headers()['x-cws-user-role']).toBe('admin');
    const changed=await request.put('/api/users',{headers:headers(baseURL,company),data:{email:SUBJECT,displayName:'Prefetch subject',role:'viewer',active:true}});
    expect(changed.ok(),await changed.text()).toBe(true);
    release();
    await route.fulfill({response,body});
  });
  await page.goto('/index.html?app=capaciteit-dagplanning');
  await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');
  expect(await page.evaluate(()=>CWS.getCurrentUser().role)).toBe('viewer');
  expect(await page.evaluate(()=>CWS.hasPermission('edit_planning'))).toBe(false);
  expect(states).toBeGreaterThanOrEqual(2);
});
