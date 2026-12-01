import {test,expect} from '@playwright/test';
const headers={'X-CWS-Local-User-Email':'local-admin@cws.test',Origin:'http://127.0.0.1:8788'};
test('R02 startup renders a 76-project planning with one state request and no navigation writes',async({page,request},testInfo)=>{
  await page.goto('/index.html',{waitUntil:'domcontentloaded'});await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');
  const fixture=await page.evaluate(()=>CWS.recovery.createRestoredD1Fixture());
  const before=await request.get('/api/state?payload=raw-state',{headers});const version=Number(before.headers()['x-cws-version']);
  const saved=await request.put('/api/state',{headers:{...headers,'X-CWS-Destructive-Intent':'import','X-CWS-Destructive-Confirm':String(version)},data:{baseVersion:version,state:fixture}});expect(saved.ok()).toBe(true);
  await page.evaluate(()=>{localStorage.clear();sessionStorage.clear();});
  await page.addInitScript(()=>{
    window.__r02Timing={};const observer=new MutationObserver(()=>{const body=document.body;if(!body)return;const t=window.__r02Timing;if(body.dataset.cwsShellReady==='true'&&!t.shell)t.shell=performance.now();if(body.dataset.cwsReady==='true'&&!t.ready)t.ready=performance.now();});observer.observe(document,{subtree:true,attributes:true,childList:true});
  });
  let puts=0;const stateReads=[];page.on('request',req=>{if(new URL(req.url()).pathname==='/api/state'){if(req.method()==='PUT')puts++;else stateReads.push(req.url());}});
  const metrics=[];
  for(const label of ['cold','warm']){
    stateReads.length=0;await page.reload({waitUntil:'domcontentloaded'});await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');await expect(page.frameLocator('#appFrame').locator('#rows tr')).toHaveCount(76);
    const timing=await page.evaluate(()=>({...window.__r02Timing,hydration:CWS.storageStatus.bootDurationMs,projects:CWS.getStateMetrics().projectCount,rows:CWS.getStateMetrics().ganttRowCount}));
    metrics.push({label,...timing,stateRequests:stateReads.length});expect(timing.projects).toBe(76);expect(stateReads).toHaveLength(1);expect(timing.shell).toBeLessThan(1500);expect(timing.ready).toBeLessThan(2500);
  }
  expect(puts).toBe(0);await testInfo.attach('startup-measurements.json',{body:JSON.stringify({environment:'local isolated API, Chromium, no CPU/network throttling',metrics},null,2),contentType:'application/json'});
});
