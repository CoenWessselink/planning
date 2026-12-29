// Run from the existing distribution: CHROMIUM_BIN=/tmp/chromium node tests/release/r22/assistant.mjs
// A private loopback process and a new, ephemeral SQLite directory for every run.
// Never attach to a listening server, even on the intended port.
import {chromium,webkit,expect} from '@playwright/test';
import {DEFAULT_STATE_JSON} from '../../../functions/api/_shared.js';
import {internalCompanyStorage} from '../helpers/internal-company.mjs';
import assert from 'node:assert/strict';
import {copyFile,access,mkdir,mkdtemp,readFile,rm,symlink} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {once} from 'node:events';
import {spawn} from 'node:child_process';
const root=fileURLToPath(new URL('../../../',import.meta.url));
const apple=process.env.IFC_WEBKIT==='1';
const port=apple?9175:9174, baseURL='http://127.0.0.1:'+port, profile='e2e-'+port;
const temp=await mkdtemp(join(tmpdir(),'cws-ifc-assistant-'));
let server,browser,page,tests=0;
const errors=[],requests=[];
const check=name=>console.log(++tests+' OK '+name);

async function start(){
  await access(join(root,'dist/js/4d/assistant.js'));
  await mkdir(join(temp,'scripts'));
  for(const name of ['dist','functions','migrations','node_modules'])
    await symlink(join(root,name),join(temp,name),process.platform==='win32'?'junction':'dir');
  const script='scripts/local-pages-server.mjs';
  await copyFile(join(root,script),join(temp,script));
  await copyFile(join(root,'package.json'),join(temp,'package.json'));
  server=spawn(process.execPath,[script,'--profile='+profile,'--port='+port],{
    cwd:temp,stdio:['ignore','pipe','inherit'],env:{...process.env,CWS_BOOTSTRAP_ADMIN_EMAIL:'',CWS_MAINTENANCE_TOKEN:''}
  });
  await new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>reject(Error('Local CWS fixture did not start')),30000);
    let status='';
    server.once('error',e=>{clearTimeout(timer);reject(e);});
    server.once('exit',code=>{clearTimeout(timer);reject(Error('Fixture exited '+code));});
    server.stdout.on('data',bytes=>{
      status+=bytes.toString();
      if(status.includes('CWS_LOCAL_READY '+baseURL+' profile='+profile+' ')){clearTimeout(timer);resolve();}
    });
  });
}
async function seed(ctx,id,existing) {
  const headers={Origin:baseURL};
  const prior=await ctx.request.get('/api/state?payload=raw-state',{headers});
  assert.ok(prior.ok(),'Fixture GET: '+prior.status());
  const state=JSON.parse(DEFAULT_STATE_JSON);
  const dept={id:'Montage',name:'Montage',code:'M',active:true};
  state.settings.tables.departments=[dept];state.departments={order:['Montage'],byId:{Montage:dept}};
  state.settings.calendar={workweek:{1:true,2:true,3:true,4:true,5:true,6:false,7:false},overrides:{}};
  state.projects.order=[id];
  state.projects.byId[id]={id,nr:id,name:'Testhal IFC',status:'Ingepland',start:'01-12-2026',needHours:80,deptHours:{Montage:80}};
  if(existing)state.ganttV2.byProject={[id]:{
    rows:[{id:'P1',name:'Montage fase 100',progress:100,type:'task',level:0,department:'Montage',duration:2}],
    sched:{P1:{start:'2026-12-01',end:'2026-12-02',workdays:2}},revisions:[]
  }};
  const baseVersion=Number(prior.headers()['x-cws-version']||0);
  const saved=await ctx.request.put('/api/state',{headers:{...headers,'X-CWS-Destructive-Intent':'import','X-CWS-Destructive-Confirm':String(baseVersion)},data:{baseVersion,state}});
  assert.ok(saved.ok(),(await saved.text()).slice(0,200));
}

const shots=process.env.SHOTS;
const sectors=['housing','utility','concrete','timber','mep','steel'];
const source=await readFile(join(root,'assets/4d/Bedrijfshal.ifc'),'utf8');
const revised=source.replace("'Arbeidsuren',$,IFCLABEL('2')","'Arbeidsuren',$,IFCLABEL('10')");
assert.notEqual(source,revised);
async function run(width){
  const touch=width===390,existing=!touch,id='ifc-'+width;
  let storageState;
  await internalCompanyStorage({baseURL},async s=>{storageState=s;});
  const context=await browser.newContext({baseURL,storageState,viewport:{width,height:touch?844:960},locale:'nl-NL',
    isMobile:touch,hasTouch:touch,extraHTTPHeaders:{'X-CWS-Local-User-Email':'local-admin@cws.test'}});
  await context.route('**/*',route=>new URL(route.request().url()).origin===baseURL?route.continue():route.abort());
  await seed(context,id,existing);
  const p=page=await context.newPage();
  if(touch)await p.addInitScript(()=>Object.defineProperty(HTMLIFrameElement.prototype,'requestFullscreen',{value:undefined}));
  p.setDefaultTimeout(45000);
  p.on('pageerror',e=>errors.push(e.message));
  p.on('response',resp=>{
    if(new URL(resp.url()).pathname==='/api/state'&&resp.request().method()==='PUT'){
      requests.push(resp.status());
      if(!resp.ok())errors.push('PUT state '+resp.status());
    }
  });
  const f=p.frameLocator('#appFrame'),el=x=>f.locator(x),dialog=el('.fa-dialog[open]');
  const action=target=>touch?target.tap():target.click();
  const tap=selector=>action(el(selector));
  const capture=async name=>{if(shots)await p.screenshot({path:join(shots,'ifc-'+width+'-'+name+'.png')});};
  const getModel=async()=>{
    const r=await context.request.get('/api/state?payload=raw-state',{headers:{Origin:baseURL}});
    assert.ok(r.ok());
    return (await r.json()).ganttV2?.byProject?.[id]||{rows:[],sched:{}};
  };
  const saved=async()=>(await getModel()).rows.filter(row=>row.bimMeta?.v===1);
  const noOverflow=async label=>{
    const report=await dialog.evaluate(d=>{
      const r=d.getBoundingClientRect();
      return {x:r.x,right:r.right,y:r.y,bottom:r.bottom,width:innerWidth,height:innerHeight,
        overflow:[d,...d.querySelectorAll('.fd-body,footer,.fa-grid,.fa-task[open],.fa-week,.fa-stats,.fa-list')].filter(e=>e.clientWidth>0&&e.scrollWidth-e.clientWidth>2)
          .map(e=>[e.className,e.scrollWidth,e.clientWidth])};
    });
    assert.ok(report.x>=-1&&report.y>=-1&&report.right<=report.width+1&&report.bottom<=report.height+1&&!report.overflow.length,label+' '+JSON.stringify(report));
  };
  const open=()=>action(el('[data-open4d]:visible').first());
  const load=async update=>{
    if(update)await tap('.fd-actions button:nth-child(2)');
    await el('#fa-action').selectOption(update?'update':'new');
    await el('dialog.fd-dialog input[type=file]').first().setInputFiles({
      name:update?'Hal-B.ifc':'Hal-A.ifc',mimeType:'application/octet-stream',buffer:Buffer.from(update?revised:source)});
    for(const c of await el('dialog.fd-dialog input[type=checkbox]').all())if(!await c.isChecked())await action(c);
    await tap('#fd-load');
    await expect(dialog).toBeVisible({timeout:25000});
  };
  const preview=async()=>{
    await tap('#fa-preview');
    await expect(el('.fd-error')).toHaveText('');
    await expect(el('#fa-commit')).toBeDisabled();
    assert.ok(await el('.fa-task').count()>2);
  };
  const commit=async()=>{
    await tap('#fa-reviewed');
    await expect(el('#fa-commit')).toBeEnabled();
    await tap('#fa-commit');
    await expect(el('.fd-error')).toHaveText('');
    await expect(el('#fa-done')).toBeVisible();
    await noOverflow('saved');
    await capture('saved');
    await tap('#fa-done');await expect(dialog).toHaveCount(0);
  };
  console.log('Start',width,existing?'existing':'new');
  await p.goto('/index.html?app=gantt',{waitUntil:'domcontentloaded'});
  const editing=async()=>{
    if(!touch)return;
    await expect(p.locator('body')).toHaveAttribute('data-cws-ready','true');
    const html=p.locator('html');
    if(await html.getAttribute('data-mobile-mode')!=='edit'){
      await p.locator('[data-mobile-action=currentMode]').tap();
      await p.locator('#mobileSheet [data-mobile-action=mode]').tap();
    }
    await expect(html).toHaveAttribute('data-mobile-mode','edit');
    await expect(el('html')).toHaveAttribute('data-mobile-mode','edit');
  };
  if(touch){
    await expect(p.locator('html')).toHaveAttribute('data-mobile-mode','view');
    await open();
    await expect(el('#fd-load')).toBeVisible();
    await expect(el('#fa-action')).toHaveCount(0);
    await capture('viewer');
    await action(el('dialog.fd-dialog header button').first());
    await expect(el('dialog.fd-dialog')).toHaveCount(0);
    check('view-only mode hides assistant actions');
  }
  await editing();
  await open();await load(false);
  await expect(el('#fa-mode')).toHaveValue('new');
  await expect(el('#fa-sector')).toHaveValue('steel');
  assert.equal(await el('#fa-sector option').count(),6);
  await capture('setup');await noOverflow('setup');
  await el('#fa-crew').fill('0');await tap('#fa-preview');
  await expect(el('#fa-commit')).toHaveCount(0);
  await el('#fa-crew').fill('4');
  for(const sector of sectors){
    await el('#fa-sector').selectOption(sector);
    const title=await el('#fa-sector option:checked').innerText();
    await el('#fa-detail').selectOption(({housing:'storey',utility:'mark',timber:'zone'})[sector]||'phase');
    await el('#fa-direction').selectOption(sector==='concrete'?'backward':'forward');
    await el('#fa-date').fill('2027-02-01');
    await preview();
    await expect(dialog.locator('h3:visible')).toContainText(title);
    await noOverflow(sector);
    if(sector!=='steel')await action(dialog.locator('footer').getByRole('button',{name:'Terug'}));
    check(width+' '+sector+' preview');
  }
  assert.equal((await saved()).length,0);
  const count=await el('.fa-task').count();
  await capture('preview');
  await action(el('.fa-task summary').first());
  await el('#fa-name-0').fill('Gecontroleerde werkvoorbereiding');
  await expect(el('#fa-commit')).toBeHidden();
  await noOverflow('editor');await capture('editor');
  await tap('#fa-recalc');await expect(el('#fa-commit')).toBeDisabled();
  await commit();
  await expect.poll(async()=>(await saved()).length,{timeout:30000}).toBe(count);
  const before=await saved();
  assert.ok(before.every(row=>row.bimMeta.sector==='steel'));
  assert.ok(before.some(row=>row.predecessor));
  assert.equal(before[0].name,'Gecontroleerde werkvoorbereiding');
  if(existing)assert.equal((await getModel()).rows.find(r=>r.id==='P1')?.progress,100);
  check(width+' committed, confirmed via isolated SQLite API');
  await capture('gantt');
  await p.reload({waitUntil:'domcontentloaded'});
  await editing();await open();
  await expect(el('#cws4DHost')).toContainText('Hal-A.ifc');
  await tap('#fa-start');
  await expect(el('#fa-mode')).toHaveValue('update');
  await expect(el('#fa-sector')).toBeDisabled();
  await action(dialog.locator('header button').first());
  await load(true);
  await expect(el('#fa-mode')).toHaveValue('update');
  await expect(dialog).toContainText('1 gewijzigd');
  await preview();await noOverflow('update');
  await capture('revision');
  assert.equal(await el('.fa-task').count(),count);
  await commit();
  const sum=rows=>rows.filter(r=>r.bimMeta.stage==='assembly').reduce((n,r)=>n+Number(r.hours),0);
  await expect.poll(async()=>sum(await saved()),{timeout:30000}).toBe(sum(before)+8);
  const after=await saved();
  assert.deepEqual(after.map(r=>r.id),before.map(r=>r.id));
  assert.equal(after[0].name,before[0].name);
  assert.deepEqual(errors,[]);
  check(width+' reload, changed IFC and revision applied once with same task IDs');
  await context.close();
}

try{
  if(shots)await mkdir(shots,{recursive:true});
  await start();
  browser=apple?await webkit.launch():await chromium.launch({executablePath:process.env.CHROMIUM_BIN||undefined,args:['--disable-dev-shm-usage']});
  await run(390);
  if(!apple)await run(1440);
  console.log('Passed',tests,'checks, state PUT statuses',requests);
} catch(e){
  console.error('Browser errors',errors,'State',requests);
  if(page&&!page.isClosed()){
    const snapshot=await page.frameLocator('#appFrame').locator('#cws4DHost,dialog[open]').allInnerTexts().catch(()=>[]);
    for(const item of snapshot)console.error(item.slice(0,1200));
    if(shots)await page.screenshot({path:join(shots,'ifc-error.png'),timeout:6000}).catch(()=>{});
  }
  throw e;
}finally{
  await browser?.close().catch(()=>{});
  if(server?.pid&&server.exitCode===null&&server.signalCode===null){
    const ended=once(server,'exit');
    server.kill('SIGTERM');await ended;
  }
  await rm(temp,{recursive:true,force:true});
}
