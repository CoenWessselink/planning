import {test,expect} from '@playwright/test';
import { internalCompanyStorage } from '../helpers/internal-company.mjs';
test.use({storageState:internalCompanyStorage});
test('R02 startup renders a 76-project planning with one state request and no navigation writes',async({page,request,baseURL},testInfo)=>{
  const headers={'X-CWS-Local-User-Email':'local-admin@cws.test',Origin:new URL(baseURL).origin};
  await page.goto('/index.html',{waitUntil:'domcontentloaded'});await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');
  const fixture=await page.evaluate(()=>CWS.recovery.createRestoredD1Fixture());
  const activeProjects=Object.values(fixture.projects.byId).filter(p=>!['gereed','completed','done','afgerond'].includes(String(p.status||'').toLowerCase())).length;
  const before=await request.get('/api/state?payload=raw-state',{headers});const version=Number(before.headers()['x-cws-version']);
  const saved=await request.put('/api/state',{headers:{...headers,'X-CWS-Destructive-Intent':'import','X-CWS-Destructive-Confirm':String(version)},data:{baseVersion:version,state:fixture}});expect(saved.ok()).toBe(true);
  await page.evaluate(()=>{localStorage.clear();sessionStorage.clear();});
  await page.addInitScript(()=>{
    window.__r02Timing={};const observer=new MutationObserver(()=>{const body=document.body;if(!body)return;const t=window.__r02Timing;if(body.dataset.cwsShellReady==='true'&&!t.shell)t.shell=performance.now();if(body.dataset.cwsReady==='true'&&!t.ready)t.ready=performance.now();});observer.observe(document,{subtree:true,attributes:true,childList:true});
  });
  let puts=0;const stateReads=[];page.on('request',req=>{if(new URL(req.url()).pathname==='/api/state'){if(req.method()==='PUT')puts++;else stateReads.push(req.url());}});
  const metrics=[];
  for(const label of ['cold','warm']){
    stateReads.length=0;await page.reload({waitUntil:'domcontentloaded'});await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');await expect(page.frameLocator('#appFrame').locator('#rows tr')).toHaveCount(activeProjects);
    const timing=await page.evaluate(()=>({...window.__r02Timing,hydration:CWS.storageStatus.bootDurationMs,projects:CWS.getStateMetrics().projectCount,rows:CWS.getStateMetrics().ganttRowCount}));
    metrics.push({label,...timing,stateRequests:stateReads.length});expect(timing.projects).toBe(76);expect(stateReads).toHaveLength(1);expect(timing.shell).toBeLessThan(1500);expect(timing.ready).toBeLessThan(2500);
  }
  expect(puts).toBe(0);await testInfo.attach('startup-measurements.json',{body:JSON.stringify({environment:'local isolated API, Chromium, no CPU/network throttling',metrics},null,2),contentType:'application/json'});
});

test('slow normal startup and a healthy save never flash the connection error banner',async({page})=>{
  await page.addInitScript(()=>{
    window.__prematureConnectionWarnings=[];
    new MutationObserver(()=>{const banner=document.getElementById('storageWarning');if(banner&&!banner.hidden&&banner.textContent.includes('tijdelijk niet bereikbaar')&&window.CWS?.storageStatus?.booting)window.__prematureConnectionWarnings.push(banner.textContent);}).observe(document,{subtree:true,attributes:true,childList:true});
  });
  await page.route('**/api/state?**',async route=>{await new Promise(resolve=>setTimeout(resolve,650));await route.continue();});
  await page.goto('/index.html',{waitUntil:'domcontentloaded'});await expect(page.locator('#storagePill')).toHaveText('Planning laden');await expect(page.locator('#storageWarning')).toBeHidden();
  await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');await expect(page.locator('#storageWarning')).toBeHidden();expect(await page.evaluate(()=>window.__prematureConnectionWarnings)).toEqual([]);
  // The synchronous debounce interval is part of an ordinary autosave, not an outage.
  const pending=await page.evaluate(()=>{const s=CWS.storageStatus,old={unsynced:s.unsynced,lastError:s.lastError};s.unsynced=true;s.lastError=null;CWS_Shell.refreshStatus();const result={hidden:document.getElementById('storageWarning').hidden,text:document.getElementById('storagePill').textContent};Object.assign(s,old);CWS_Shell.refreshStatus();return result;});expect(pending).toEqual({hidden:true,text:'Opslaan…'});
});

test('a confirmed startup connection failure still offers recovery after loading finishes',async({page})=>{
  await page.route('**/api/state?**',route=>route.fulfill({status:503,contentType:'application/json',body:JSON.stringify({error:'Gecontroleerde test: verbinding niet beschikbaar'})}));
  await page.goto('/index.html',{waitUntil:'domcontentloaded'});await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');
  await expect(page.locator('#storageWarning')).toBeVisible();await expect(page.locator('#storageWarning')).toContainText('tijdelijk niet bereikbaar');await expect(page.getByRole('button',{name:'Opnieuw verbinden',exact:true})).toBeVisible();
});

test('cached shell reloads always reach the requested module and never get stuck in the loading document',async({page})=>{
  for(const [app,layer] of [['instellingen','laag10_instellingen'],['projecten','laag3_projecten'],['capaciteit-dagplanning','laag14_afdelingsplanning']]){
    await page.goto('/index.html?app='+app,{waitUntil:'domcontentloaded'});
    for(let i=0;i<3;i++){
      if(i)await page.reload({waitUntil:'domcontentloaded'});
      await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');
      await expect.poll(()=>page.locator('#appFrame').evaluate(frame=>frame.contentDocument?.URL||'')).toContain('/layers/'+layer);
      await expect(page.frameLocator('#appFrame').locator('body')).toBeVisible();
    }
  }
});
