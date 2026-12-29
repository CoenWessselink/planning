// Local D1 membership, application state, add-on trial lifecycle and billing panel.
// Only scheduled subscription changes use a stub response. No remote requests.
import {spawn} from 'node:child_process';
import {strict as assert} from 'node:assert';
import {rm} from 'node:fs/promises';
import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {chromium} from 'playwright';
import {D1Sqlite} from './helpers/d1-sqlite.mjs';
import {provisionCompany} from '../../functions/api/_tenancy.js';
const profile='modules-'+process.pid;
const port=Number(process.env.CWS_TEST_PORT||18322),base='http://127.0.0.1:'+port;
const server=spawn(process.execPath,['scripts/local-pages-server.mjs','--profile='+profile,'--port='+port,'--reset'],{stdio:['ignore','pipe','inherit']});
const filename='.local-d1/'+profile+'.sqlite',email='admin@example.test';
let db,browser,page;
const errors=[];
try{
  await new Promise((ok,fail)=>{server.once('exit',()=>fail(Error('server stopped')));server.stdout.once('data',ok);});
  db=new D1Sqlite();db.close();db.sqlite=new DatabaseSync(filename,{timeout:5000});
  db.sqlite.exec("PRAGMA foreign_keys=ON; UPDATE cws_billing_config SET approved=1,enabled=1,terms_version='cws-b2b-2026-12-03-v2';");
  db.sqlite.exec(readFileSync('scripts/activate-modules-r20.sql','utf8'));
  await provisionCompany(db,{id:'tester',name:'Bouwbedrijf Oost',status:'active',ownerEmail:email,startTrial:true,starterDemo:true});
  browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{})});
  page=await browser.newPage({viewport:{width:1366,height:960},extraHTTPHeaders:{'X-CWS-Local-User-Email':email}});
  page.setDefaultTimeout(7500);
  page.on('pageerror',e=>errors.push(e.message));
  page.on('response',resp=>{if(resp.status()>=400&&resp.url().includes('/api/'))errors.push(resp.status()+' '+resp.url());});
  await page.route('**/*',r=>r.request().url().startsWith(base+'/')?r.continue():r.abort());
  const frame=page.frameLocator('#appFrame');
  const app=async(id,lang='nl',expected=id)=>{
    await page.goto(base+'/app/?app='+id+'&lang='+lang);
    await page.waitForFunction(value=>document.getElementById('appFrame').dataset.loadedApp===value,expected);
  };
  const nav=()=>page.locator('[data-top-app]:not([hidden])').evaluateAll(nodes=>nodes.map(n=>n.dataset.topApp).sort());
  const panel=async(lang='nl',mobile=false)=>{
    await app('instellingen',lang);
    if(mobile){
      await page.locator('[data-mobile-action=currentMode]:visible').click();
      await page.locator('[data-mobile-action=mode]').click();
    }
    await frame.locator('[data-settings-view=modules]').click();
    await frame.locator('[data-module-refresh]').waitFor();
    assert(await frame.locator('#subscriptionModules').evaluate(n=>n.scrollWidth<=n.clientWidth+1),'width');
  };
  async function checkTrial(action,moduleId){
    await frame.locator('[data-module-'+action+'='+moduleId+']').click();
    const confirm=frame.locator('[data-module-confirm]');
    const response=page.waitForResponse(resp=>resp.url()===base+'/api/billing/modules'&&resp.request().method()==='POST');
    const navigation=page.waitForNavigation({waitUntil:'domcontentloaded'});
    await confirm.click();
    assert.equal((await response).status(),200);
    await navigation;
    await frame.locator('[data-module-refresh]').waitFor();
  }
  await app('capaciteit','nl','projecten');
  const basic=['gantt','instellingen','projecten'];
  assert.deepEqual(await nav(),basic);
  await app('capaciteit-dagplanning','nl','projecten');
  await app('gantt');
  await frame.locator('[data-chain-invite]').waitFor();
  assert.equal(await frame.locator('#resourceSel:visible').count(),0);
  await panel();
  assert.equal(await frame.locator('[data-module-trial]').count(),2);
  assert.match(await frame.locator('[data-module=planbord]').innerText(),/15/);
  assert.equal(await frame.locator('[data-module-plan]').count(),0);
  await frame.locator('[data-module-trial=capaciteit]').click();
  await frame.locator('.sm-confirm footer button').first().click();
  assert.deepEqual(await nav(),basic);
  await checkTrial('trial','planbord');
  assert.deepEqual(await nav(),['capaciteit-dagplanning',...basic]);
  await frame.locator('[data-settings-view=tables]').click();
  assert.equal(await frame.locator('[data-setting-id=capaciteit]').count(),0);
  assert.equal(await frame.locator('[data-setting-id=werknemers]').count(),1);
  await app('capaciteit-dagplanning');
  await panel();
  await checkTrial('end','planbord');
  assert.deepEqual(await nav(),basic);
  assert.equal(await frame.locator('[data-module-trial=planbord]').count(),0);
  await checkTrial('trial','capaciteit');
  assert.deepEqual(await nav(),['capaciteit',...basic]);
  await app('capaciteit');
  await panel();
  await checkTrial('end','capaciteit');
  assert.deepEqual(await nav(),basic);
  assert.equal(await frame.locator('[data-module-trial]').count(),0);
  console.log('Local D1: Gantt, chain invitation, separate one-time trials, settings, direct URLs OK');
  const paid=async planId=>{
    await db.prepare("UPDATE cws_companies SET plan_key=?,module_ids_json=(SELECT module_ids_json FROM cws_billing_plans WHERE id=?),billing_access_until='2099-01-01',billing_status='active' WHERE id='tester'").bind(planId,planId).run();
  };
  await paid('gantt-planboard-month');
  await panel('en');
  assert.deepEqual(await nav(),['capaciteit-dagplanning',...basic]);
  assert.match(await frame.locator('[data-module=planbord]').innerText(),/Included/);
  await paid('gantt-capacity-month');
  await page.setViewportSize({width:375,height:812});
  await panel('de',true);
  assert.deepEqual(await nav(),['capaciteit',...basic]);
  assert.match(await frame.locator('[data-module=capaciteit]').innerText(),/Enthalten/);
  await paid('complete-month');
  await page.setViewportSize({width:1366,height:960});
  await panel();
  assert.deepEqual(await nav(),['capaciteit','capaciteit-dagplanning',...basic]);
  console.log('Paid entitlements, tabs, responsive layout NL/EN/DE OK');
  let scheduled=null,pending=false;
  const posts=[];
  await page.route('**/api/billing/modules',async route=>{
    const req=route.request();
    assert.equal(req.headers()['x-cws-company'],'tester');
    const resp=await route.fetch({method:'GET',postData:undefined});
    const body=await resp.json();
    if(req.method()==='POST'){
      const input=req.postDataJSON();posts.push(input);
      if(input.action==='reconcile')pending=false;
      else scheduled=input.planId===body.planId?null:input.planId;
    }
    await route.fulfill({json:{...body,canChange:!pending,scheduledPlanId:scheduled,pendingChange:pending,changeDate:'2027-02-01'}});
  });
  await paid('gantt-month');await panel();
  assert.equal(await frame.locator('[data-module-plan]').count(),4);
  await frame.locator('[data-module-plan=gantt-capacity-month]').click();
  assert.match(await frame.locator('.sm-confirm').innerText(),/65,34/);
  assert.deepEqual(posts,[]);
  await frame.locator('[data-module-confirm=change]').click();
  await frame.locator('[data-module-undo]').waitFor();
  assert.deepEqual(posts[0],{action:'change',planId:'gantt-capacity-month',expectedPlanId:'gantt-month',expectedTotalCents:6534,expectedDate:'2027-02-01',confirm:true});
  assert.deepEqual(await nav(),basic);
  await frame.locator('[data-module-undo]').click();
  await frame.locator('[data-module-confirm=change]').click();
  await frame.locator('[data-module-undo]').waitFor({state:'detached'});
  assert.equal(posts[1].expectedPlanId,'gantt-capacity-month');
  pending=true;await panel();
  assert.equal(await frame.locator('[data-module-plan]').count(),0);
  await frame.locator('[data-module-reconcile]').click();
  await frame.locator('[data-module-plan=gantt-month]').waitFor();
  assert.deepEqual(posts.at(-1),{action:'reconcile'});
  await paid('gantt-year');await panel();
  assert.deepEqual(await frame.locator('[data-module-plan]').evaluateAll(nodes=>nodes.map(n=>n.dataset.modulePlan).sort()),['complete-year','gantt-year']);
  assert.deepEqual(errors,[]);
  console.log('Simulated renewal: explicit gross amount, undo, reconciliation, annual options OK');
}catch(e){
  console.error(errors);
  if(page&&!page.isClosed()){
    console.error((await page.locator('body').innerText()).slice(0,230));
    for(const f of page.frames().slice(1))console.error((await f.locator('body').innerText({timeout:1100}).catch(()=>'' )).slice(0,450));
  }
  throw e;
}finally{
  await browser?.close();
  db?.close();
  // On Windows the SQLite file stays locked until the child releases its handles.
  if(server.exitCode===null && server.signalCode===null){
    const exited=new Promise(resolve=>server.once('exit',resolve));
    server.kill();
    await exited;
  }
  for(const suffix of ['','-wal','-shm'])await rm(filename+suffix,{force:true});
}
