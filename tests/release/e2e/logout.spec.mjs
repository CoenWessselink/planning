import {test, expect} from '@playwright/test';

import {DEFAULT_STATE_JSON} from '../../../functions/api/_shared.js';
import {internalCompanyStorage} from '../helpers/internal-company.mjs';

test.use({storageState:internalCompanyStorage});

const headers={'X-CWS-Local-User-Email':'local-admin@cws.test'};
async function snapshot(request){
  const response=await request.get('/api/state?payload=raw-state',{headers});
  expect(response.ok()).toBe(true);
  return {version:Number(response.headers()['x-cws-version']),state:await response.json()};
}
test.beforeEach(async({request,baseURL})=>{
  expect(['localhost','127.0.0.1','[::1]']).toContain(new URL(baseURL).hostname);
  const before=await snapshot(request),state=JSON.parse(DEFAULT_STATE_JSON);
  state.projects={order:['LOGOUT'],byId:{LOGOUT:{id:'LOGOUT',nr:'UIT-01',name:'Bestaande planning',status:'Ingepland',deptHours:{},needHours:0}},deptHours:[]};
  const response=await request.put('/api/state',{headers:{...headers,Origin:new URL(baseURL).origin,'X-CWS-Destructive-Intent':'import','X-CWS-Destructive-Confirm':String(before.version)},data:{baseVersion:before.version,state}});
  expect(response.ok(),await response.text()).toBe(true);
});
async function open(page){
  await page.goto('/index.html?app=projecten&next=https%3A%2F%2Fexample.invalid%2F&returnTo=%2Fapi%2Fstate',{waitUntil:'domcontentloaded'});
  await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');
  await expect(page.locator('#storagePill')).toHaveText('Alles opgeslagen');
}
const logoutQuery='?returnTo='+encodeURIComponent('https://account.cws-planning.com/account/signed-out?product=planning');
async function captureLogout(page){
  const visits=[];
  // Cloudflare owns this reserved endpoint. Record the browser navigation
  // locally; this does not pretend to exercise external token revocation.
  await page.route('**/cdn-cgi/access/logout*',route=>{
    const request=route.request(),url=new URL(request.url());
    visits.push({origin:url.origin,path:url.pathname,query:url.search,method:request.method(),navigation:request.isNavigationRequest()});
    return route.fulfill({status:200,contentType:'text/html',body:'<!doctype html><html lang="nl"><title>Uitlogroute bereikt</title><h1>Uitlogroute bereikt</h1></html>'});
  });
  return visits;
}

test('Uitloggen stays by the account on desktop and mobile and navigates to the fixed Access logout endpoint',async({page,request,baseURL},testInfo)=>{
  await open(page);const before=await snapshot(request),visits=await captureLogout(page);
  for(const width of [1440,1280,1024,768,390,320]){
    await page.setViewportSize({width,height:844});
    if(width<768){
      await expect(page.locator('html')).toHaveAttribute('data-mobile-mode','view');
      await page.locator('#mobileTop [data-mobile-action=navigation]').click();
      const sheet=page.locator('#mobileSheet');
      const logout=sheet.getByRole('button',{name:'Uitloggen',exact:true});
      await expect(logout).toBeEnabled();
      const controls=[logout,sheet.locator('select'),sheet.locator('[data-mobile-action=help]')];
      if(await page.locator('[data-account-menu]').count())controls.push(sheet.locator('[data-mobile-action=account]'));
      const boxes=[];
      for(const control of controls){
        await expect(control).toBeVisible();
        const box=await control.boundingBox();
        expect(box.x).toBeGreaterThanOrEqual(0);
        expect(box.x+box.width).toBeLessThanOrEqual(width);
        expect(box.y).toBeGreaterThanOrEqual(0);
        expect(box.y+box.height).toBeLessThanOrEqual(844);
        expect(await control.evaluate(el=>{
          const rect=el.getBoundingClientRect();
          return el.contains(document.elementFromPoint(rect.x+rect.width/2,rect.y+rect.height/2));
        })).toBe(true);
        for(const other of boxes)expect(box.x+box.width<=other.x || box.x>=other.x+other.width || box.y+box.height<=other.y || box.y>=other.y+other.height).toBe(true);
        boxes.push(box);
      }
      expect(boxes[0].height).toBeGreaterThanOrEqual(40);
      expect(await page.locator('body').evaluate(el=>el.scrollWidth)).toBeLessThanOrEqual(width+1);
      if(width===390){
        await testInfo.attach('uitloggen-'+width,{body:await page.screenshot(),contentType:'image/png'});
        await page.keyboard.press('Escape');
        await expect(sheet).toBeHidden();
      }
      continue;
    }
    const button=page.getByRole('button',{name:'Uitloggen',exact:true});
    await expect(button).toBeVisible();await expect(button).toBeEnabled();
    const layout=await button.evaluate(el=>{
      const box=el.getBoundingClientRect(),account=el.closest('.r02-account'),user=account.querySelector('.r02-user').getBoundingClientRect();
      const center=document.elementFromPoint(box.x+box.width/2,box.y+box.height/2);
      const help=document.querySelector('#helpButton').getBoundingClientRect();
      return {x:box.x,right:box.right,y:box.y,bottom:box.bottom,height:box.height,viewport:innerWidth,bodyWidth:document.body.scrollWidth,userRight:user.right,userVisible:user.width>0,hit:el===center||el.contains(center),helpRight:help.right};
    });
    expect(layout.x).toBeGreaterThanOrEqual(0);expect(layout.right).toBeLessThanOrEqual(width);
    expect(layout.y).toBeGreaterThanOrEqual(0);expect(layout.bottom).toBeLessThanOrEqual(52);
    expect(layout.bodyWidth).toBeLessThanOrEqual(width+1);expect(layout.hit).toBe(true);
    expect(layout.helpRight).toBeLessThanOrEqual(layout.x);
    if(layout.userVisible)expect(layout.userRight).toBeLessThanOrEqual(layout.x);
    const language=page.locator('#appLanguage select');await expect(language).toBeVisible();
    const languageBox=await language.boundingBox();
    expect(languageBox.x).toBeGreaterThanOrEqual(0);expect(languageBox.x+languageBox.width).toBeLessThanOrEqual(layout.x);
    expect(languageBox.y).toBeGreaterThanOrEqual(0);expect(languageBox.y+languageBox.height).toBeLessThanOrEqual(52);
    expect(await language.evaluate(el=>{const box=el.getBoundingClientRect();return document.elementFromPoint(box.x+box.width/2,box.y+box.height/2)===el;})).toBe(true);
    if(width===1440)await testInfo.attach('uitloggen-'+width,{body:await page.screenshot(),contentType:'image/png'});
  }
  const beforeClick=await snapshot(request);expect(beforeClick.version).toBe(before.version);
  await page.getByRole('button',{name:'Uitloggen',exact:true}).focus();await page.keyboard.press('Enter');
  await expect(page.getByRole('heading',{name:'Uitlogroute bereikt'})).toBeVisible();
  expect(visits).toEqual([{origin:new URL(baseURL).origin,path:'/cdn-cgi/access/logout',query:logoutQuery,method:'GET',navigation:true}]);
  expect((await snapshot(request)).version).toBe(before.version);
});

test('logout waits for the real pending D1 save before leaving',async({page,request})=>{
  await open(page);const visits=await captureLogout(page);
  let release,started;const held=new Promise(resolve=>{release=resolve;}),saving=new Promise(resolve=>{started=resolve;});
  await page.route('**/api/state?*',async route=>{
    if(route.request().method()!=='PUT')return route.continue();
    started();await held;return route.continue();
  });
  await page.evaluate(()=>CWS.mutate('project_updated',state=>{state.projects.byId.LOGOUT.name='Bewaard vóór uitloggen';}));
  await page.getByRole('button',{name:'Uitloggen',exact:true}).click();
  await saving;await expect(page.locator('#logoutButton')).toBeDisabled();await expect(page.locator('#logoutButton')).toHaveText('Opslaan…');
  expect(visits).toEqual([]);expect((await snapshot(request)).state.projects.byId.LOGOUT.name).toBe('Bestaande planning');
  release();await expect(page.getByRole('heading',{name:'Uitlogroute bereikt'})).toBeVisible();
  expect((await snapshot(request)).state.projects.byId.LOGOUT.name).toBe('Bewaard vóór uitloggen');expect(visits).toHaveLength(1);
});

test('failed save keeps the planning open unless the user explicitly chooses to log out',async({page,request})=>{
  await open(page);const visits=await captureLogout(page);
  await page.route('**/api/state?*',route=>route.request().method()==='PUT'?route.fulfill({status:503,contentType:'application/json',body:JSON.stringify({error:'Test connection interruption'})}):route.continue());
  await page.evaluate(()=>CWS.mutate('project_updated',state=>{state.projects.byId.LOGOUT.name='Lokaal te bewaren wijziging';}));
  let warning='';page.once('dialog',async dialog=>{warning=dialog.message();await dialog.dismiss();});
  await page.getByRole('button',{name:'Uitloggen',exact:true}).click();
  await expect(page.getByRole('button',{name:'Uitloggen',exact:true})).toBeEnabled();
  expect(warning).toContain('Niet alle wijzigingen zijn gedeeld opgeslagen');expect(warning).toContain('verloren gaan');expect(visits).toEqual([]);
  expect(await page.evaluate(()=>CWS.getState().projects.byId.LOGOUT.name)).toBe('Lokaal te bewaren wijziging');
  expect(await page.evaluate(()=>CWS.hasPendingChanges())).toBe(true);
  expect((await snapshot(request)).state.projects.byId.LOGOUT.name).toBe('Bestaande planning');
  page.once('dialog',dialog=>dialog.accept());await page.getByRole('button',{name:'Uitloggen',exact:true}).click();
  await expect(page.getByRole('heading',{name:'Uitlogroute bereikt'})).toBeVisible();expect(visits).toHaveLength(1);
  expect((await snapshot(request)).state.projects.byId.LOGOUT.name).toBe('Bestaande planning');
});

test('the existing company-management logout link remains visible and usable on phones',async({page,baseURL},testInfo)=>{
  await page.goto('/beheer/?tab=bedrijven');
  await expect(page.locator('#accountLabel')).not.toHaveText('Account laden…');
  const visits=await captureLogout(page),link=page.getByRole('link',{name:'Uitloggen',exact:true});
  await expect(link).toHaveCount(1);await expect(link).toHaveAttribute('href','/cdn-cgi/access/logout'+logoutQuery);
  for(const width of [1440,390,320]){
    await page.setViewportSize({width,height:844});await expect(link).toBeVisible();
    const box=await link.boundingBox();expect(box.x).toBeGreaterThanOrEqual(0);expect(box.x+box.width).toBeLessThanOrEqual(width);
    const hit=await link.evaluate(el=>{const box=el.getBoundingClientRect(),target=document.elementFromPoint(box.x+box.width/2,box.y+box.height/2);return target===el||el.contains(target);});expect(hit).toBe(true);
    if(width===390)await testInfo.attach('beheer-uitloggen-mobiel',{body:await page.screenshot(),contentType:'image/png'});
  }
  await link.click();await expect(page.getByRole('heading',{name:'Uitlogroute bereikt'})).toBeVisible();
  expect(visits).toEqual([{origin:new URL(baseURL).origin,path:'/cdn-cgi/access/logout',query:logoutQuery,method:'GET',navigation:true}]);
});
