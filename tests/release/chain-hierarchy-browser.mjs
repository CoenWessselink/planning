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
const {chromium}=createRequire(import.meta.url)('playwright');
const port=Number(process.env.CWS_TEST_PORT||18876),profile='tree-'+port+'-'+process.pid;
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
 await db.prepare("UPDATE cws_companies SET name='Bouwbedrijf Noord' WHERE id='internal'").run();
 const state=JSON.parse(DEFAULT_STATE_JSON);
 state.projects.order.push('p');state.projects.byId.p={id:'p',nr:'T-042',name:'Hal Noord',status:'Ingepland'};
 state.ganttV2.byProject.p={rows:[
  {id:'a',type:'task',department:'Montage',level:0,name:'Montage staal'},
  {id:'b',type:'task',department:'Montage',level:0,name:'Levering staal'},
  {id:'c',type:'task',department:'Montage',level:0,name:'Intern overleg',predecessor:'aFS'}
 ],sched:{a:{start:first,end:first},b:{start:'2027-01-18',end:'2027-01-18'},c:{start:'2027-01-05',end:'2027-01-05'}}};
 const stored=await writeStateCAS(db,{state,baseVersion:(await readActiveState(db)).version,email:'local-admin@cws.test'});
 assert.ok(!stored.conflict);
 browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{})});
 async function open(email,width){
   const page=await browser.newPage({viewport:{width,height:890},extraHTTPHeaders:{'X-CWS-Local-User-Email':email}});
   page.setDefaultTimeout(14000);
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
 await owner.locator('[data-invite-form] input[name=externalCompany]').fill('Staalbouw Oost');
 await owner.locator('[data-invite-form] input[name=tasks][value="a"]').check();
 await owner.locator('[data-invite-form] input[name=tasks][value="b"]').check();
 await owner.locator('[data-invite-form] input[name=tasks][value="c"]').uncheck();
 assert.ok(await owner.locator('[data-invite-form] [name=reshare]').isChecked());
 await owner.locator('[data-invite-form] button[type=submit]').click();
 const url=await owner.locator('.chain-notice input[readonly]').inputValue();
 assert.ok(url.startsWith(base+'/ketenplanning/?inviteId='));
 const id=new URL(url).searchParams.get('inviteId');
 recipient=await open(guest,375);await recipient.goto(url);

 async function share(p,email,name,task){
   await p.locator('[data-action=delegate]').click();
   const form=p.locator('#guestDelegate');
   await form.locator('[name=externalCompany]').fill(name);
   await form.locator('[name=email]').fill(email);
   await form.locator('[name=taskIds][value='+task+']').check();
   assert.equal(await form.locator('[name=reshare]').isChecked(),true);
   assert.ok(await form.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
   await form.locator('button[type=submit]').click();
   await p.locator('#guestTree [data-child-id]').filter({hasText:name}).first().waitFor();
   const row=await db.prepare("SELECT id,parent_id FROM cws_chain WHERE email=?").bind(email).first();
   assert.equal(row.parent_id,new URL(p.url()).searchParams.get('inviteId'));
   const child=await open(email,375);
   await child.goto(base+'/ketenplanning/?inviteId='+row.id+'&lang=nl');
   await child.locator('[data-reply]').first().waitFor();
   assert.equal(await child.locator('[data-reply]').count(),1);
   return child;
 }
 const crew=await share(recipient,'montage@example.test','Montage Twente','a');
 const crane=await share(crew,'kraan@example.test','Kraanverhuur West','a');
 const transport=await share(recipient,'transport@example.test','Transport Noord','b');
 await transport.locator('[data-reply]').selectOption('accepted');
 await transport.locator('#chainResponses button[type=submit]').click();
 await transport.locator('#chainNotice:not([hidden])').waitFor();
 await crane.locator('[data-reply]').selectOption('counter');
 await crane.locator('[data-start]:visible').fill(next);await crane.locator('[data-end]:visible').fill(next);
 await crane.locator('#chainResponses button[type=submit]').click();
 await crane.locator('#chainNotice:not([hidden])').waitFor();
 await recipient.reload();
 await recipient.locator('#guestTree > summary').click();
 assert.equal(await recipient.locator('#guestTree [data-child-id]').count(),3);
 assert.match(await recipient.locator('#guestTree').innerText(),/Kraanverhuur West/);
 await crew.reload();
 await crew.locator('#guestTree > summary').click();
 assert.doesNotMatch(await crew.locator('body').innerText(),/Transport Noord|Levering staal|Intern overleg/);
 const grab=async (page,name)=>{if(process.env.CWS_TREE_CHECKS)await page.screenshot({path:process.env.CWS_TREE_CHECKS+'/'+name+'.png'})};
 await grab(recipient,'guest');
 await owner.reload();
 const tree=frame.locator('#chainProjectTree');
 const party=tree.locator('[data-chain-party]');
 await frame.locator('.chain-tree-toggle').click();
 await tree.waitFor();
 assert.equal(await party.count(),4);
 console.log('Tree',await tree.innerText());
 assert.match(await tree.innerText(),/Tegenvoorstel/);
 await grab(owner,'owner');
 await party.filter({hasText:'Kraanverhuur West'}).click();
 const card=owner.locator('.chain-dialog .chain-invite[open]').filter({hasText:'Kraanverhuur West'});
 await card.locator('[data-action=review]').waitFor();
 assert.equal(await card.locator('[data-action=permissions]').count(),0);
 await owner.locator('.chain-dialog [data-action=close]').click();
 await frame.locator('[data-chain-open=Ketenplanning]').click();
 await owner.locator('.chain-tree-wrap[open]').waitFor();
 assert.equal(await owner.locator('.chain-tree-wrap [data-chain-party]').count(),4);
 await grab(owner,'dialog');
 await owner.locator('.chain-dialog [data-action=close]').click();
 await owner.setViewportSize({width:390,height:844});
 await owner.reload();
 const mobile=frame.locator('#mobileChainOverview');
 await mobile.waitFor();
 await grab(owner,'mobilebar');
 await mobile.click();
 const mobileTree=owner.locator('.chain-readonly .chain-tree');
 await mobileTree.waitFor();
 assert.equal(await mobileTree.locator('[data-chain-party]').count(),4);
 await grab(owner,'mobile');
 assert.ok(await mobileTree.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
 await mobileTree.locator('[data-chain-party]').filter({hasText:'Kraanverhuur West'}).click();
 await card.locator('[data-rix]').first().waitFor();
 assert.equal(await owner.locator('.chain-readonly :is([data-action=review],[data-action=invite],[data-action=revoke])').count(),0);
 await owner.locator('.chain-dialog [data-action=close]').click();
 const selected=recipient.locator('#guestTree [data-child-id]').filter({hasText:'Montage Twente'}).first();
 await selected.locator('summary').click();
 recipient.once('dialog',d=>d.accept());
 await selected.locator('[data-action=undelegate]').click();
 await recipient.locator('#guestTree [data-child-id]').nth(1).waitFor({state:'detached'});
 assert.match(await recipient.locator('#guestTree').innerText(),/Transport Noord/);
 const rows=await db.prepare('SELECT email FROM cws_chain WHERE revoked_at IS NOT NULL ORDER BY email').all();
 assert.deepEqual(rows.results.map(r=>r.email),['kraan@example.test','montage@example.test']);
 assert.deepEqual(errors,[]);
 console.log('Desktop and mobile tree, sharing, permissions, responses and branch revocation passed.');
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
