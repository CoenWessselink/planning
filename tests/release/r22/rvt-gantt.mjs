// Run from the repository root after building dist. Each run uses its own local database.
// CWS_RVT_FIXTURE must point to 20_T_U_Roof.rvt from R2025_TU_Roof.zip.
// https://github.com/user-attachments/files/34048901/R2025_TU_Roof.zip
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {createHash} from 'node:crypto';
import {readFile,rm} from 'node:fs/promises';
import {chromium,webkit,expect} from '@playwright/test';
import {DEFAULT_STATE_JSON} from '../../../functions/api/_shared.js';
import {internalCompanyStorage} from '../helpers/internal-company.mjs';

const fixture=process.env.CWS_RVT_FIXTURE;
assert.ok(fixture,'Set CWS_RVT_FIXTURE to the local public 20_T_U_Roof.rvt sample.');
const bytes=await readFile(fixture);
assert.equal(createHash('sha256').update(bytes).digest('hex'),'206ae9dff395a2cb76bb8e23302d5b71928534ab294eaa6d22f1e72b6f6a7ddc');
const port=Number(process.env.PORT||19756);
assert.ok(Number.isInteger(port)&&port>1024&&port<65536);
const baseURL='http://127.0.0.1:'+port,profile='e2e-rvt-'+port+'-'+process.pid;
const touch=process.env.R22_TOUCH||'';
const server=spawn(process.execPath,['scripts/local-pages-server.mjs','--profile='+profile,'--port='+port,'--reset'],{stdio:['ignore','pipe','inherit']});
let browser;
const errors=[];
async function seed(ctx){
  const headers={Origin:baseURL};
  const prior=await ctx.request.get('/api/state?payload=raw-state',{headers});
  assert.ok(prior.ok());
  const baseVersion=Number(prior.headers()['x-cws-version']||0);
  const state=JSON.parse(DEFAULT_STATE_JSON);
  const dept={id:'Montage',name:'Montage',code:'M',active:true};
  state.settings.tables.departments=[dept];
  state.departments={order:['Montage'],byId:{Montage:dept}};
  state.settings.calendar={workweek:{1:true,2:true,3:true,4:true,5:true,6:false,7:false},overrides:{}};
  const project='rvt-2025';
  state.projects.order=[project];
  state.projects.byId[project]={id:project,nr:'RVT',name:'Wanden en dak',status:'Ingepland',start:'01-12-2026'};
  state.ganttV2.byProject[project]={rows:[
    {id:'walls',name:'Montage wanden',type:'task',level:0,department:'Montage',progress:100,duration:2},
    {id:'roofs',name:'Montage dak',type:'task',level:0,department:'Montage',progress:0,duration:3}
  ],sched:{walls:{start:'2026-12-01',end:'2026-12-02',workdays:2},roofs:{start:'2026-12-03',end:'2026-12-07',workdays:3}},revisions:[]};
  const saved=await ctx.request.put('/api/state',{headers:{...headers,'X-CWS-Destructive-Intent':'import','X-CWS-Destructive-Confirm':String(baseVersion)},data:{baseVersion,state}});
  assert.ok(saved.ok(),(await saved.text()).slice(0,200));
}
async function run(ctx,width){
  const phone=width<800;
  const p=await ctx.newPage();
  const el=selector=>p.frameLocator('#appFrame').locator(selector);
  const click=loc=>touch?loc.tap():loc.click();
  const capture=async name=>{if(process.env.SHOTS)await p.screenshot({path:process.env.SHOTS+'/rvt-'+(touch||'desktop')+'-'+width+'-'+name+'.png'});};
  p.on('pageerror',err=>errors.push(err.message));
  p.setDefaultTimeout(20000);
  if(phone)await p.addInitScript(()=>Object.defineProperty(HTMLIFrameElement.prototype,'requestFullscreen',{value:undefined}));
  await p.setViewportSize({width,height:phone?844:950});
  const files=el('.fd-dialog input[type=file]');
  const cal=el('.fd-nav > input').first();
  const date=async value=>{await cal.fill(value);await cal.blur();};
  const checkDate=async (day,built,active)=>{
    await date(day);
    await expect(el('.fd-built')).toHaveText(built+' Gereed');
    await expect(el('.fd-active')).toHaveText(active+' In uitvoering');
  };
  try{
    await p.goto('/app/?app=gantt&projectId=rvt-2025&lang=nl',{waitUntil:'domcontentloaded'});
    await click(el('[data-open4d]:visible').first());
    await expect(files.first()).toHaveAttribute('accept',/\.rvt/);
    await files.first().setInputFiles({name:'invalid.rvt',buffer:Buffer.from('not a model'),mimeType:'application/octet-stream'});
    await click(el('#fd-load'));
    await expect(el('.fd-error')).not.toBeEmpty({timeout:20000});
    await expect(el('#fd-load')).toBeEnabled();
    await expect(el('#cws4DHost')).toBeHidden();
    // Recover in the same dialog. The GUID is from the first of two source roofs.
    // On Windows, Playwright WebKit intermittently loses local path handles even
    // on a blank page. Keep the path test on Chromium and use the exact same
    // SHA-256-verified bytes via WebKit's in-memory file picker.
    await files.first().setInputFiles(touch==='webkit' && process.platform==='win32'
      ? {name:'20_T_U_Roof.rvt',buffer:bytes,mimeType:'application/octet-stream'}
      : fixture);
    const csv='GUID;Merknummer;Materiaal;kg;Activiteit;Arbeidsuren\r\n3ab4xYc4z3Q8Wz3TctC1BI;DK-31;S355;137;Montage;2,5\r\n';
    await files.nth(1).setInputFiles({name:'test.csv',buffer:Buffer.from(csv),mimeType:'text/csv'});
    await click(el('#fd-load'));
    await el('#fd-links').waitFor({timeout:60000});
    await expect(el('#boardWrap')).toBeVisible();
    await expect(el('.fd-item')).toContainText('18 onderdelen');
    await expect(el('.fd-canvas canvas[data-renderer]')).toBeVisible();
    await checkDate('2026-11-25',0,0);
    await expect(el('.fd-future')).toHaveText('2 Later');
    await expect(el('.fd-soon')).toHaveText('16 Binnen 7 dagen');
    await checkDate('2026-12-01',0,16);
    await expect(el('.fd-soon')).toHaveText('2 Binnen 7 dagen');
    await expect(el('.fd-future')).toHaveCount(0);
    await checkDate('2026-12-03',16,2);
    await expect(el('.fd-resources')).toContainText('S355');
    await expect(el('.fd-resources')).toContainText('2,5 h');
    await capture('active');
    await click(el('#fd-links'));
    await expect(el('.fd-intro p')).toContainText('18 / 18 gekoppeld');
    const roof=el('.fd-table tbody tr').filter({hasText:'DK-31'});
    await expect(roof).toHaveCount(1);
    await expect(roof).toContainText('137 kg');
    await expect(roof.locator('select')).toHaveValue('row:roofs');
    await click(el('.fd-dialog header button.btn'));
    await checkDate('2026-12-08',18,0);
    if(phone){
      await p.setViewportSize({width:844,height:390});
      await expect.poll(async()=> (await el('.fd-canvas').boundingBox()).height).toBeGreaterThan(80);
      await expect.poll(async()=> (await el('#boardWrap').boundingBox()).height).toBeGreaterThan(90);
      await checkDate('2026-12-03',16,2);
      await capture('landscape');
      await p.setViewportSize({width:390,height:844});
    }else{
      await click(el('.bar[data-id=roofs]').first());
      await expect(el('.fd-item')).toContainText('Montage dak');
    }
    await click(el('#tableRows tr[data-id=walls] td[data-col=name]'));
    await expect(cal).toHaveValue('2026-12-01');
    await expect(el('.fd-active')).toHaveText('16 In uitvoering');
    await click(el('.fd-corner button').last());
    await expect(el('#cws4DHost')).toBeHidden();
    console.log(touch||'chromium',width,'RVT 2025, invalid file recovery, 16 walls, 2 roofs, CSV, dates and Gantt OK');
  }catch(error){
    await capture('error').catch(()=>{});
    console.log(await el('.fd-error').allTextContents(),await el('.fd-counts').allTextContents());
    throw error;
  }finally{await p.close();}
}
try{
  await new Promise((ok,fail)=>{
    server.once('error',fail);
    server.once('exit',()=>fail(Error('Local server exited before setup')));
    server.stdout.once('data',data=>String(data).includes('CWS_LOCAL_READY')?ok():fail(Error('Expected local test server')));
  });
  browser=touch==='webkit'?await webkit.launch():await chromium.launch({executablePath:process.env.CHROMIUM_BIN||undefined,args:['--disable-dev-shm-usage']});
  let storageState;
  await internalCompanyStorage({baseURL},async s=>{storageState=s;});
  const ctx=await browser.newContext({hasTouch:!!touch,isMobile:!!touch,locale:'nl-NL',baseURL,storageState,extraHTTPHeaders:{'X-CWS-Local-User-Email':'local-admin@cws.test'}});
  await ctx.route(/^https?:/,route=>{
    const req=route.request(),body=req.postDataBuffer();
    if(new URL(req.url()).origin!==baseURL||body?.includes(bytes.subarray(0,128))||body?.includes('DK-31')){
      errors.push('Unexpected network request during import '+new URL(req.url()).pathname);
      return route.abort();
    }
    return route.continue();
  });
  await seed(ctx);
  for(const width of touch?[390]:[1440,390])await run(ctx,width);
  assert.deepEqual(errors,[]);
}finally{
  await browser?.close();
  if(server.exitCode===null){const exited=new Promise(ok=>server.once('exit',ok));server.kill();await exited;}
  for(const suffix of ['','-wal','-shm'])await rm('.local-d1/'+profile+'.sqlite'+suffix,{force:true});
}
