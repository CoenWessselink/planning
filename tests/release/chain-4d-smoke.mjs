// Run from the project root after npm run build. Temporary local database only.
import {spawn} from 'node:child_process';
import {rm} from 'node:fs/promises';
import {strict as assert} from 'node:assert';
import {chromium,webkit,expect,devices} from '@playwright/test';
import {D1Sqlite} from './helpers/d1-sqlite.mjs';
import {DatabaseSync} from 'node:sqlite';
import {DEFAULT_STATE_JSON} from '../../functions/api/_shared.js';
import {readActiveState,writeStateCAS} from '../../functions/api/_state_storage.js';

const safari=process.env.CWS_TEST_WEBKIT==='1';
const port=Number(process.env.CWS_TEST_PORT||18713);
const profile='tree-4d-'+port+'-'+process.pid;
const server=spawn(process.execPath,['scripts/local-pages-server.mjs','--profile='+profile,'--port='+port,'--reset'],{stdio:['ignore','pipe','inherit']});
const base='http://127.0.0.1:'+port,filename='.local-d1/'+profile+'.sqlite';
const admin='local-admin@cws.test';
const errors=[];
let browser,db;
async function invite(email,body){
  const res=await fetch(base+'/api/chain-planning',{method:'POST',headers:{Origin:base,'Content-Type':'application/json','X-CWS-Local-User-Email':email},body:JSON.stringify({lang:'nl',permissions:{reshare:true},taskIds:['t1'],...body})});
  const data=await res.json();
  assert.ok(data.ok,JSON.stringify(data));
  return (await db.prepare('SELECT id FROM cws_chain WHERE email=?').bind(body.email).first()).id;
}
async function check(width,height){
  const phone=width<1000,size=width+'x'+height; if(process.env.HEAD_ONLY&&!phone)return;
  if(process.env.WIDTHS&&!process.env.WIDTHS.split(',').includes(String(width)))return;
  const page=await browser.newPage({...(phone&&safari?devices['iPhone 13']:{}),viewport:{width,height},hasTouch:phone,locale:'nl-NL',extraHTTPHeaders:{'X-CWS-Local-User-Email':admin}});
  const shot=async label=>{if(process.env.SHOTS)await page.screenshot({path:process.env.SHOTS+'/tree4d-'+size+'-'+label+'.png'});};
  page.setDefaultTimeout(18000);
  if(phone)await page.addInitScript(()=>Object.defineProperty(HTMLIFrameElement.prototype,'requestFullscreen',{value:undefined}));
  page.on('pageerror',err=>errors.push(size+' '+err.message));
  // WebKit reports reads of in-memory IFC blobs as local requests. Intercept network traffic only.
  await page.route(/^https?:/,r=>r.request().url().startsWith(base+'/')?r.continue():r.abort());
  try{
    await page.goto(base+'/app/?app=gantt&projectId=p&lang=nl',{waitUntil:'domcontentloaded'});
    const frame=page.frameLocator('#appFrame'),el=x=>frame.locator(x);
    const tree=el(phone?'#mobileChainOverview':'.chain-tree-toggle');
    const four=el('[data-open4d]:visible').first();
    await tree.waitFor();await four.waitFor();
    await el('body').evaluate(async b=>{await b.ownerDocument.fonts.ready;});
    const measure=async()=>{
      const geom=await el('body').evaluate((body,phone)=>{
        const root=body.ownerDocument.documentElement;
        const head=body.querySelector('.mobile-gantt-head');
        const parts=phone?[...head.children]:[body.querySelector('.chain-tree-toggle'),...[...body.querySelectorAll('[data-open4d]')]];
        const buttons=parts.filter(el=>el.offsetWidth).map(el=>{
          const {x,y,width,height}=el.getBoundingClientRect();
          return [el.id||el.className,Math.round(x),Math.round(y),Math.round(width),Math.round(height)];
        });
        return {screen:root.clientWidth,header:[head.clientWidth,head.scrollWidth],buttons};
      },phone);
      console.log(size,JSON.stringify(geom));
      const {buttons,header,screen}=geom;
      if(phone&&header[1]>header[0]+1)errors.push(size+' header overflow '+header);
      for(const [j,[name,x,y,w,h]] of buttons.entries()){
        if(x<0||x+w>screen+1)errors.push(size+' outside viewport '+name);
        if(name==='mobileProjectSel'&&w<50)errors.push(size+' project selector width '+w);
        for(const [other,a,b,c,d] of buttons.slice(j+1)){
          if(x<a+c-1&&x+w>a+1&&y<b+d-1&&y+h>b+1)errors.push(size+' overlap '+name+' / '+other);
        }
      }
    };
    await measure();await shot('head');
    if(phone){
      if(width<height){await el('#agendaSwitch').click();await measure();await shot('timeline');}
      await el('body').evaluate(b=>b.ownerDocument.defaultView.CWSMobileActions.filters());
      await el('#ganttViewSheet [type=search]').fill('100');
      await el('#ganttViewSheet [type=submit]').click();
      await el('.gantt-filter-reset').waitFor();
      await measure();await shot('filter');
      await el('.gantt-filter-reset').click();
      if(width<height)await el('#agendaSwitch').click();
      if(process.env.HEAD_ONLY)return;
    }
    await tree.click();
    const overview=phone?page.locator('.chain-readonly .chain-tree'):el('#chainProjectTree');
    await expect(overview.locator('[data-chain-party]')).toHaveCount(3);
    await expect(overview).toContainText('Kraan West');
    assert.ok(await overview.evaluate(n=>n.scrollWidth<=n.clientWidth+1));
    await shot('tree');
    if(phone)await page.locator('.chain-readonly [data-action=close]').click();else await tree.click();
    await four.click();await el('#fd-sample').click();await el('#fd-links').waitFor();
    await expect(el('#boardWrap')).toBeVisible();
    await expect(el('#cws4DHost')).toBeVisible();
    const date=el('.fd-nav input[type=date]');
    await date.fill('2026-12-03');await date.blur();
    await expect(el('.fd-built')).toContainText('15',{timeout:15000});
    if(phone&&width>height)assert.ok((await el('.fd-canvas').boundingBox()).height>=80,'3D model too short');
    await shot('model');
    await el('.fd-corner button').last().click();
    await expect(el('#cws4DHost')).toBeHidden({timeout:15000});
    await tree.waitFor();await four.waitFor();
    await tree.click();
    await expect(overview.locator('[data-chain-party]')).toHaveCount(3);
    console.log(size,'chain, 4D and return to chain OK');
  }catch(e){await shot('error').catch(()=>{});errors.push(size+' '+e.message.slice(0,480));console.error(errors.at(-1));}
  finally{await page.close();}
}
try{
  await new Promise((ok,fail)=>{server.once('exit',()=>fail(Error('server stopped')));server.stdout.once('data',ok);});
  const identity=await fetch(base+'/api/identity');assert.equal(identity.status,200);
  db=new D1Sqlite();db.close();db.sqlite=new DatabaseSync(filename,{timeout:5000});db.sqlite.exec("PRAGMA foreign_keys=ON;");
  const state=JSON.parse(DEFAULT_STATE_JSON);
  state.projects.order.push('p');state.projects.byId.p={id:'p',nr:'T-042',name:'Hal Noord',status:'Ingepland',start:'01-12-2026'};
  state.ganttV2.byProject.p={rows:[
    {id:'t1',type:'task',department:'Montage',level:0,name:'Montage fase 100',duration:2},
    {id:'t2',type:'task',department:'Montage',level:0,name:'Montage fase 101',duration:3}
  ],sched:{t1:{start:'2026-12-01',end:'2026-12-02',workdays:2},t2:{start:'2026-12-03',end:'2026-12-07',workdays:3}},revisions:[]};
  const stored=await writeStateCAS(db,{state,baseVersion:(await readActiveState(db)).version,email:admin});
  assert.ok(!stored.conflict);
  const a=await invite(admin,{action:'invite',projectId:'p',email:'steel@example.test',externalCompany:'Staal Oost'});
  const b=await invite('steel@example.test',{action:'delegate',inviteId:a,revision:1,email:'crew@example.test',externalCompany:'Montage Noord'});
  await invite('crew@example.test',{action:'delegate',inviteId:b,revision:1,email:'crane@example.test',externalCompany:'Kraan West'});
  browser=safari?await webkit.launch():await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--disable-dev-shm-usage']});
  for(const [w,h] of [[568,320],[667,375],[320,680],[844,390],[390,844],[1440,950]])await check(w,h);
  assert.deepEqual(errors,[]);
}finally{
  await browser?.close();db?.close();
  if(server.exitCode===null){const exited=new Promise(r=>server.once('exit',r));server.kill();await exited;}
  for(const suffix of ['','-wal','-shm'])await rm(filename+suffix,{force:true});
}
