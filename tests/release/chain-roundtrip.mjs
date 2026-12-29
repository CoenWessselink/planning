// Run on a built app. All requests use an ephemeral local D1 profile and
// non-routable identities. No provider, production account or remote DB.
import {spawn} from 'node:child_process';
import {createRequire} from 'node:module';
import {rm} from 'node:fs/promises';
import {strict as assert} from 'node:assert';
import {D1Sqlite} from './helpers/d1-sqlite.mjs';
import {DatabaseSync} from 'node:sqlite';
import {DEFAULT_STATE_JSON} from '../../functions/api/_shared.js';
import {readActiveState,writeStateCAS} from '../../functions/api/_state_storage.js';
import {provisionCompany,scopedDatabase} from '../../functions/api/_tenancy.js';
const {chromium}=createRequire(import.meta.url)('playwright');
const port=Number(process.env.CWS_TEST_PORT||18791),profile='keten-'+process.pid;
const server=spawn(process.execPath,['scripts/local-pages-server.mjs','--profile='+profile,'--port='+port,'--reset'],{stdio:['ignore','pipe','inherit']});
const base='http://127.0.0.1:'+port,filename='.local-d1/'+profile+'.sqlite';
let browser,db,owner,recipient;
const guest='bouw@example.test',first='2027-01-04',next='2027-01-11';
const errors=[];
const useGantt=process.argv.includes('--gantt-only');
const basePlan=async id=>{
 if(!useGantt)return;
 await db.prepare("UPDATE cws_companies SET plan_key='gantt-month',module_ids_json=(SELECT module_ids_json FROM cws_modular_offers WHERE id='gantt-month'),seat_limit=5,billing_status='active',billing_access_until='2099-01-01' WHERE id=?").bind(id).run();
};
try{
 await new Promise((ok,fail)=>{server.once('exit',()=>fail(Error('server stopped')));server.stdout.once('data',ok);});
 const identity=await fetch(base+'/api/identity');assert.equal(identity.status,200);
 db=new D1Sqlite();db.close();db.sqlite=new DatabaseSync(filename,{timeout:5000});db.sqlite.exec("PRAGMA foreign_keys=ON;");
 await basePlan('internal');
 const state=JSON.parse(DEFAULT_STATE_JSON);
 state.projects.order.push('p');state.projects.byId.p={id:'p',nr:'T-042',name:'Hal Noord',status:'Ingepland'};
 state.ganttV2.byProject.p={rows:[
  {id:'a',type:'task',department:'Montage',level:0,name:'Fundering'},
  {id:'b',type:'task',department:'Montage',level:0,name:'Montage'},
  {id:'c',type:'task',department:'Montage',level:0,name:'Intern overleg',predecessor:'aFS'}
 ],sched:{a:{start:first,end:first},b:{start:'2027-01-18',end:'2027-01-18'},c:{start:'2027-01-05',end:'2027-01-05'}}};
 const stored=await writeStateCAS(db,{state,baseVersion:(await readActiveState(db)).version,email:'local-admin@cws.test'});
 assert.ok(!stored.conflict);
 browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{})});
 async function open(email,width){
   const page=await browser.newPage({viewport:{width,height:890},extraHTTPHeaders:{'X-CWS-Local-User-Email':email}});
   page.setDefaultTimeout(7500);
   page.on('pageerror',err=>errors.push(err.message));
   page.on('response',r=>{if(r.url().includes('chain-planning')&&r.status()>=400)errors.push(r.status()+' '+r.url());});
   await page.route('**/*',r=>r.request().url().startsWith(base+'/')?r.continue():r.abort());
   return page;
 }
 owner=await open('local-admin@cws.test',1440);
 await owner.goto(base+'/app/?app=gantt&projectId=p&lang=nl');
 const frame=owner.frameLocator('#appFrame');
 await frame.locator('[data-chain-open="Ketenplanning"]').click();
 await owner.locator('.chain-dialog [data-action=invite]').click();
 await owner.locator('[data-invite-form] input[name=email]').fill(guest);
 await owner.locator('[data-invite-form] input[name=externalCompany]').fill('Bouwbedrijf Oost');
 await owner.locator('[data-invite-form] input[name=tasks][value="a"]').check();
 await owner.locator('[data-invite-form] input[name=tasks][value="b"]').check();
 await owner.locator('[data-invite-form] input[name=tasks][value="c"]').uncheck();
 await owner.locator('[data-invite-form] button[type=submit]').click();
 const url=await owner.locator('.chain-notice input[readonly]').inputValue();
 assert.ok(url.startsWith(base+'/ketenplanning/?inviteId='));
 const id=new URL(url).searchParams.get('inviteId');
 recipient=await open(guest,375);await recipient.goto(url);
 const reply=recipient.locator('[data-reply]');await reply.first().waitFor();
 assert.equal(await reply.count(),2);assert.doesNotMatch(await recipient.locator('body').innerText(),/Intern overleg/);
 await reply.nth(0).selectOption('counter');
 await recipient.locator('[data-start]:visible').fill(next);await recipient.locator('[data-end]:visible').fill(next);
 await reply.nth(1).selectOption('accepted');
 await recipient.locator('#chainResponses button[type=submit]').click();
 await recipient.locator('#chainNotice:not([hidden])').waitFor();
 assert.equal(await recipient.locator('#chainImport').count(),0);
 assert.equal((await readActiveState(db)).state.ganttV2.byProject.p.sched.a.start,first);
 console.log('Free guest response and isolated task selection OK');
 await provisionCompany(db,{id:'east',name:'Bouwbedrijf Oost',status:'active',ownerEmail:guest});
 await db.prepare("UPDATE cws_companies SET billing_status='active',billing_access_until='2099-01-01' WHERE id='east'").run();
 await basePlan('east');
 await recipient.reload();await recipient.locator('.chain-import>summary').click();
 await recipient.locator('#chainImport button').click();
 await recipient.locator('#chainNotice:not([hidden])').waitFor();
 const target=()=>readActiveState(scopedDatabase(db,'east'));
 const pid=(await target()).state.projects.order[0];assert.ok(pid);
 assert.equal((await target()).state.ganttV2.byProject[pid].rows.length,1);
 await owner.goto(base+'/app/?app=gantt&projectId=p&sharedCompany=internal&lang=nl&chain='+id);
 await owner.locator('[data-action=review]').waitFor();
 await owner.locator('.chain-dialog [data-action=close]').click();
 await frame.locator('[data-ct-inline="a"].ct-state-counter').waitFor();
 assert.equal(await frame.locator('[data-ct-inline="c"].ct-effect').count(),1);
 assert.match(await frame.locator('[data-ct-inline="a"].ct-state-counter').innerText(),/bouw@example.test/);
 // A scale-only redraw keeps the table but must restore the partner overlays.
 for(const scale of ['day','week']){
   await frame.locator('[data-zoom="'+scale+'"]').click();
   await frame.locator('[data-ct-inline="a"].ct-state-counter').waitFor();
   await frame.locator('[data-ct-inline="c"].ct-effect').waitFor();
 }
 await frame.locator('[data-ct-open]').click();
 const panel=owner.locator('.ct-dialog');
 await panel.locator('.ct-state-counter').waitFor();
 assert.equal(await panel.locator('.ct-state-accepted').count(),1);
 assert.match(await panel.innerText(),/Bouwbedrijf Oost/);
 assert.equal(await panel.locator('.ct-band.ct-effect').count(),1);
 await panel.locator('.ct-filters select').last().selectOption('accepted');
 assert.equal(await panel.locator('.ct-task').count(),1);
 await panel.locator('.ct-filters select').last().selectOption('');
 await panel.locator('.ct-task[data-task-id="a"] .ct-name').click();
 await panel.locator('.ct-focus .ct-primary').click();
 console.log('Response dashboard, owner visibility, links to review and status filters OK');
 await owner.locator('[name=decision]').selectOption('accepted');
 await owner.locator('[data-review] button[type=submit]').click();
 await owner.locator('.chain-dialog [data-action=invite]').waitFor();
 const src=(await readActiveState(db)).state.ganttV2.byProject.p;
 assert.equal(src.sched.a.start,next);assert.equal(src.sched.c.start,'2027-01-12');
 const dest=(await target()).state.ganttV2.byProject[pid];
 assert.equal(dest.rows.length,2);assert.equal(dest.sched[dest.rows.find(r=>r.name==='Fundering').id].start,next);
 await recipient.reload();await recipient.locator('[data-reply]').first().waitFor();
 assert.equal(await recipient.locator('main').evaluate(el=>el.scrollWidth<=el.clientWidth+1),true);
 assert.deepEqual(errors,[]);
 console.log('Paid import, deep link, approval, two workspaces and successor dates OK');
} catch(e){
 console.error(errors);
 for(const page of [owner,recipient].filter(Boolean)){
   console.error(page.url(),(await page.locator('body').innerText({timeout:1500}).catch(()=>'' )).slice(-600));
   console.error(await page.evaluate(()=>[window.CWS?.getCurrentUser?.()?.role,window.CWSCompany?.get?.()?.companyId,
    window.CWS?.getState?.().projects?.order,window.CWS?.storageStatus?.lastError,!!window.CWSChain,document.querySelector('iframe')?.getAttribute('src'),document.querySelector('iframe')?.contentDocument?.body.innerText.slice(0,320)]).catch(()=>[]));
 }
 throw e;
}finally{
 await browser?.close();db?.close();if(server.exitCode===null){const exited=new Promise(r=>server.once('exit',r));server.kill();await exited;}
 for(const suffix of ['','-wal','-shm'])await rm(filename+suffix,{force:true});
}
