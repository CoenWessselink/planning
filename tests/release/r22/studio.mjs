// Run from the existing distribution: CHROMIUM_BIN=/tmp/chromium node tests/release/r22/studio.mjs
// A private loopback process and a new, ephemeral SQLite directory for every run.
// Never attach to a listening server, even on the intended port.
import {chromium,expect} from '@playwright/test';
import {DEFAULT_STATE_JSON} from '../../../functions/api/_shared.js';
import {internalCompanyStorage} from '../helpers/internal-company.mjs';
import assert from 'node:assert/strict';
import {copyFile,access,mkdir,mkdtemp,readFile,rm,symlink} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {once} from 'node:events';
import {spawn,spawnSync} from 'node:child_process';
const root=fileURLToPath(new URL('../../../',import.meta.url));
const port=8975, baseURL='http://127.0.0.1:'+port, profile='e2e-'+port;
const temp=await mkdtemp(join(tmpdir(),'cws-studio-'));
let server,browser,page,tests=0;
const errors=[],requests=[];
const check=name=>console.log(++tests+' OK '+name);

async function start(){
  await access(join(root,'dist/js/4d/studio.js'));
  await mkdir(join(temp,'scripts'));
  for(const name of ['dist','functions','migrations','node_modules'])
    await symlink(join(root,name),join(temp,name),process.platform==='win32'?'junction':'dir');
  const script='scripts/local-pages-server.mjs';
  await copyFile(join(root,script),join(temp,script));
  await copyFile(join(root,'package.json'),join(temp,'package.json'));
  server=spawn(process.execPath,[script,'--profile='+profile,'--port='+port,'--reset'],{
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
async function seed(ctx) {
  const headers={Origin:baseURL};
  const prior=await ctx.request.get('/api/state?payload=raw-state',{headers});
  assert.ok(prior.ok(),'Fixture GET: '+prior.status());
  const state=JSON.parse(DEFAULT_STATE_JSON);
  const dept={id:'Montage',name:'Montage',code:'M',active:true};
  state.settings.tables.departments=[dept];state.departments={order:['Montage'],byId:{Montage:dept}};
  state.settings.calendar={workweek:{1:true,2:true,3:true,4:true,5:true,6:false,7:false},overrides:{}};
  const id='r23-studio';
  state.projects.order=[id];
  state.projects.byId[id]={id,nr:id,name:'Testhal Studio',status:'Ingepland',start:'01-12-2026',needHours:80,deptHours:{Montage:80}};
  const specs=[
    ['P1','Montage fase 100','01','02',100],['P2','Montage fase 101','03','04',25],
    ['P3','Montage fase 102','07','08',0],['P4','Montage fase 103','09','10',0],
    ['P5','Montage fase 104','11','14',0],['P6','Montage fase 105','15','16',0],
    ['P7','Handmatig gekozen taak','17','18',0]
  ];
  state.ganttV2.byProject={[id]:{
    rows:specs.map(([id,name,,,progress])=>({id,name,progress,type:'task',level:0,department:'Montage',duration:2})),
    sched:Object.fromEntries(specs.map(([id,,start,end])=>[id,{start:'2026-12-'+start,end:'2026-12-'+end,workdays:2}])),
    revisions:[]
  }};
  const baseVersion=Number(prior.headers()['x-cws-version']||0);
  const saved=await ctx.request.put('/api/state',{headers:{...headers,'X-CWS-Destructive-Intent':'import','X-CWS-Destructive-Confirm':String(baseVersion)},data:{baseVersion,state}});
  assert.ok(saved.ok(),(await saved.text()).slice(0,200));
}
async function videoTest(download){
  const path=await download.path();
  assert.match(download.suggestedFilename(),/\.(webm|mp4)$/i);
  const buffer=await readFile(path);
  assert.ok(buffer.length>5000,'Empty video');
  assert.ok(buffer.readUInt32BE(0)===0x1a45dfa3 || buffer.toString('ascii',4,8)==='ftyp');
  const probe=spawnSync('ffprobe',['-v','error','-select_streams','v:0','-count_frames','-show_entries','stream=codec_name,width,height,nb_read_frames','-of','json',path],{encoding:'utf8',timeout:45000});
  if(!probe.error){
    assert.equal(probe.status,0,probe.stderr);
    const [s]=JSON.parse(probe.stdout).streams;
    assert.ok(s.width>=1280&&s.height>=720&&Number(s.nb_read_frames)>2,JSON.stringify(s));
    console.log('Video:',s.codec_name,s.width,s.height,s.nb_read_frames,buffer.length);
  }else if(probe.error.code!=='ENOENT')throw probe.error;
  // Decode the actual download. Compare model pixels away from the title, dates and footer.
  const movie=await browser.newPage();
  try{
    await movie.setContent('<input type=file><video muted playsinline></video>');
    await movie.locator('input').setInputFiles(path);
    const result=await movie.evaluate(async()=>{
      const v=document.querySelector('video');
      const c=document.createElement('canvas');c.width=128;c.height=64;
      const ctx=c.getContext('2d',{willReadFrequently:true});
      const completed=new Promise((resolve,reject)=>{
        const id=setTimeout(()=>reject(Error('Playback timeout')),20000);
        v.onended=()=>{clearTimeout(id);resolve();};
        v.onerror=()=>{clearTimeout(id);reject(Error('Video decode failed'));};
      });
      v.src=URL.createObjectURL(document.querySelector('input').files[0]);
      const frames=[];
      const inspect=()=>{
        ctx.drawImage(v,0,v.videoHeight*.14,v.videoWidth,v.videoHeight*.72,0,0,128,64);
        frames.push(ctx.getImageData(0,0,128,64).data);
        if(!v.ended)v.requestVideoFrameCallback(inspect);
      };
      v.requestVideoFrameCallback(inspect);
      await v.play();await completed;
      const difference=frames.at(-1)?.reduce((n,val,i)=>n+(Math.abs(val-frames[0][i])>25),0)||0;
      return {difference,frames:frames.length,width:v.videoWidth,height:v.videoHeight};
    });
    assert.ok(result.frames>1 && result.difference>40,JSON.stringify(result));
    assert.ok(result.width>=1280&&result.height>=720);
  }finally{await movie.close();}
}

async function run(){
  await start();
  browser=await chromium.launch({executablePath:process.env.CHROMIUM_BIN||undefined,args:['--disable-dev-shm-usage']});
  let storageState;
  await internalCompanyStorage({baseURL},async s=>{storageState=s;});
  const context=await browser.newContext({baseURL,storageState,viewport:{width:1600,height:1040},locale:'nl-NL',
    acceptDownloads:true,extraHTTPHeaders:{'X-CWS-Local-User-Email':'local-admin@cws.test'}});
  await context.route('**/*',route=>{
    const url=new URL(route.request().url());
    if(url.origin!==baseURL)return route.abort();
    return route.continue();
  });
  await seed(context);
  const p=page=await context.newPage();
  p.setDefaultTimeout(15000);
  p.on('pageerror',e=>errors.push(e.message));
  p.on('response',response=>{
    const url=new URL(response.url());
    if(url.pathname==='/api/models-4d'){
      requests.push([response.request().method(),url.searchParams.get('action')||url.searchParams.get('part')||'list',response.status()]);
    }
  });
  const f=p.frameLocator('#appFrame'),el=x=>f.locator(x);
  const dialog=el('dialog.fd-dialog[open]'),host=el('#cws4DHost');
  const canvas=el('.fd-canvas canvas[data-renderer]'),panel=el('.fs-panel');
  const button=(container,name)=>container.getByRole('button',{name,exact:true});
  const tool=key=>host.locator('button[data-tool="'+key+'"]:visible').first();
  const close=()=>dialog.locator('header button').first().click();
  const nextFrame=()=>canvas.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))));
  const draw=async()=>{await nextFrame();return canvas.screenshot();};
  const get=async control=>{
    const [dl]=await Promise.all([p.waitForEvent('download',{timeout:30000}),control.click()]);
    assert.equal(await dl.failure(),null);return dl;
  };
  const pageOpen=async()=>{
    await p.goto('/index.html?app=gantt',{waitUntil:'domcontentloaded'});
    await el('#tableRows tr[data-id="P1"]').waitFor({state:'attached'});
    await el('[data-open4d]:visible').first().click();
  };
  const firstModel=await readFile(join(root,'assets/4d/Bedrijfshal.ifc'));
  const revised=Buffer.from(firstModel.toString('utf8').replace("'Poer met ankers'","'Poer aangepast'"));
  assert.notDeepEqual(firstModel,revised);
  const file=(name,buffer)=>({name,mimeType:'application/octet-stream',buffer});
  await pageOpen();
  await dialog.locator('input[type=file]').first().setInputFiles(file('Studio-A.ifc',firstModel));
  await el('#fd-load').click();
  await canvas.waitFor();
  await expect(host).toContainText('Studio-A.ifc');
  check('IFC opened in isolated Gantt project');
  const menu=async id=>{await tool('menu').click();await panel.locator('#fs-'+id).click();};
  const dismiss=()=>panel.locator('[data-tool=exit]').click();
  const mode=host.locator('.fs-mode'),phase=host.locator('.fs-phases select');
  const labels=host.locator('.fs-labels span'),selection=host.locator('.fs-selection');
  const calendar=host.locator('.fd-nav input[type=date]');
  const future=host.locator('.fd-nav label').filter({hasText:'Toekomst'}).locator('input');
  const unlinked=host.locator('.fd-nav label').filter({hasText:'Ongekoppeld'}).locator('input');
  const position=async label=>{
    const {x,y,width,height}=await label.boundingBox();
    return {x:x+width/2,y:y+height/2};
  };
  const labelsOn=async key=>{
    await tool('tag').click();
    await panel.locator('select').first().selectOption(key);
    await dismiss();
    await nextFrame();
  };
  const orientation=async name=>{
    await host.locator('.fs-scene > button').click();
    await button(panel,name).click();
    await nextFrame();
  };
  const clear=()=>selection.locator('[data-tool=exit]').click();
  const mark='Dak 103 bovenaanzicht';
  await tool('search').click();
  await dialog.locator('.fd-fields select').first().selectOption('103');
  await expect(dialog.locator('.fs-results button')).toHaveCount(12);
  await dialog.locator('input[type=search]').fill('D401');
  await expect(dialog.locator('.fs-results button')).toHaveCount(12);
  await button(dialog,'Selecteren').click();
  await expect(selection).toContainText('12 × D401');
  await clear();
  await future.uncheck();
  await mode.selectOption('phase');
  await phase.first().selectOption('103');
  await expect(phase.last()).toHaveValue('single');
  await orientation('Boven');
  await labelsOn('visible');
  await expect(labels).toHaveCount(12);
  assert.deepEqual(new Set(await labels.allTextContents()),new Set(['D401']));
  check('Search, phase filter and 12 projected roof marks');

  await menu('views');
  await dialog.locator('input[type=text]').fill(mark);
  await button(dialog,'Opslaan').click();
  const json=await get(button(dialog,'Camera’s naar JSON'));
  const [view]=JSON.parse(await readFile(await json.path(),'utf8')).views;
  assert.equal(view.name,mark);assert.equal(view.camera.tilt,90);
  await close();
  const top=await draw();
  await orientation('Voor');
  assert.ok(!top.equals(await draw()),'No view change');
  await tool('reset').click();
  await mode.selectOption('schedule');
  await labelsOn('none');
  await menu('views');
  await button(dialog,mark).click();
  await expect(mode).toHaveValue('phase');
  await expect(phase.first()).toHaveValue('103');
  await expect(phase.last()).toHaveValue('single');
  await expect(labels).toHaveCount(12);
  const centers=await Promise.all((await labels.all()).map(position));
  const topRow=centers.filter(point=>point.y<Math.min(...centers.map(p=>p.y))+2).sort((a,b)=>a.x-b.x);
  assert.equal(topRow.length,6);
  check('Top and front views, camera JSON and restoration of saved filters');

  await tool('slice').click();
  const axis=panel.locator('select'),reverse=panel.locator('input[type=checkbox]');
  await expect(axis).toHaveValue('x');
  await expect(labels).toHaveCount(6);
  const left=await draw();
  const center=topRow[2].x+(topRow[3].x-topRow[2].x)/2;
  assert.ok((await position(labels.last())).x<center);
  await reverse.check();
  await nextFrame();
  assert.ok((await position(labels.first())).x>center);
  assert.ok(!left.equals(await draw()),'Reverse section');
  await axis.selectOption('y');
  await expect(labels).toHaveCount(6);
  await reverse.uncheck();
  await axis.selectOption('z');
  await expect(labels).toHaveCount(0);
  await button(panel,'Doorsnede uit').click();
  await expect(labels).toHaveCount(12);
  check('X, Y, Z and reverse clipping affect roof geometry and labels');

  // Use two projected roof centres six metres apart. The two mouse clicks should hit real surfaces.
  const [a,b]=topRow.slice(2,4);
  await tool('measure').click();
  await p.mouse.click(a.x,a.y);
  await expect(host.locator('.fs-status')).toContainText('tweede punt');
  await p.mouse.click(b.x,b.y);
  const status=host.locator('.fs-status');
  await expect(status).toContainText('ΔXYZ');
  const mm=Number((await status.innerText()).split(' mm')[0].replace(/[.\s]/g,'').replace(',','.'));
  assert.ok(Math.abs(mm-6000)<120,'Expected 6 m, found '+mm+' mm');
  await tool('measure').click();
  await expect(status).toBeHidden();
  check('3D measuring between adjacent IFC roof panels ('+mm+' mm)');

  await tool('box').click();
  await p.mouse.move(a.x-10,a.y-8);await p.mouse.down();
  await p.mouse.move(b.x+10,b.y+8,{steps:5});await p.mouse.up();
  await expect(selection).toContainText('2 × D401');
  await clear();
  await p.mouse.click(a.x,a.y);
  await expect(selection).toContainText('1 × D401');
  await p.keyboard.down('Control');
  try{await p.mouse.click(b.x,b.y);}finally{await p.keyboard.up('Control');}
  await expect(selection).toContainText('2 × D401');
  const initial=await draw();
  await tool('focus').click();
  assert.ok(!initial.equals(await draw()),'Selection focus did not zoom');
  await expect(selection).toContainText('2 × D401');
  await tool('info').click();
  await button(panel,'Taak koppelen').click();
  await expect(dialog).toContainText('2 × hele samenstellingen');
  await dialog.locator('select').first().selectOption('schedule');
  await dialog.locator('select').last().selectOption('id:P7');
  await button(dialog,'Toepassen').click();
  await expect(mode).toHaveValue('schedule');
  await tool('info').click();
  await expect(panel).toContainText('Handmatig gekozen taak');
  await panel.locator('#fs-localcheck').click();
  await dialog.locator('select').selectOption('attention');
  await dialog.locator('textarea').fill('=controle-754');
  await button(dialog,'Opslaan').click();
  await mode.selectOption('checks');
  await tool('info').click();
  await expect(panel.locator('#fs-localcheck')).toContainText('Aandacht nodig');
  await dismiss();
  await mode.selectOption('schedule');
  check('Local checks and notes are separate from progress and keyed by occurrence');
  await tool('reset').click();
  await labelsOn('none');
  await future.check();
  await unlinked.check();
  await calendar.fill('2026-12-10');
  check('Box and Ctrl selection, zoom, linking original assemblies to Gantt task P7');

  const partsCsv=async()=>{
    const csv=await readFile(await (await get(button(dialog,'Onderdelen CSV'))).path(),'utf8');
    const rows=csv.trim().split(/\r?\n/).slice(1);
    assert.equal(rows.length,74);
    const linked=rows.filter(s=>s.includes('Handmatig gekozen taak'));
    assert.equal(linked.length,2);
    for(const row of linked)assert.match(row,/"D401".+"2026-12-17";"2026-12-18"/);
    return linked.sort();
  };
  await menu('export');
  const linked=await partsCsv();
  const report=JSON.parse(await readFile(await (await get(button(dialog,'Modelcontrole JSON'))).path(),'utf8'));
  assert.equal(report.parts.length,74);
  assert.ok(report.meshCount>=74&&report.triangles>=74&&report.axisCount===9);
  assert.ok(!JSON.stringify(report).includes('controle-754'));
  const checkCsv=await readFile(await (await get(button(dialog,'Eigen controles CSV'))).path(),'utf8');
  assert.ok(checkCsv.includes("'=controle-754")&&checkCsv.trim().split(String.fromCharCode(10)).length===2);
  const png=await readFile(await (await get(button(dialog,'PNG'))).path());
  assert.equal(png.toString('ascii',1,4),'PNG');assert.ok(png.length>15000);
  check('Parts CSV links, JSON object count and PNG download');

  await dialog.getByText('Video van de planning',{exact:true}).click();
  const dates=dialog.locator('input[type=date]');
  await dates.first().fill('2026-12-01');await dates.last().fill('2026-12-18');
  await dialog.locator('input[type=number]').fill('2');
  const movie=await get(button(dialog,'Video maken'));
  await expect(calendar).toHaveValue('2026-12-10');
  await videoTest(movie);
  check('Downloaded movie decodes, model pixels change and selected day is restored');

  await dialog.getByText('Zelfstandige 3D-viewer',{exact:true}).click();
  const htmlFile=await get(button(dialog,'Bewaar HTML'));
  const html=await readFile(await htmlFile.path(),'utf8');
  assert.doesNotMatch(html,/Handmatig gekozen taak|local-admin@cws\.test/);
  assert.ok(!html.includes('controle-754'));
  await dialog.locator('label').filter({hasText:'Eigen controles en opmerkingen insluiten'}).locator('input').check();
  const withNotes=await readFile(await (await get(button(dialog,'Bewaar HTML'))).path(),'utf8');
  assert.ok(withNotes.includes('controle-754'));
  const offline=await browser.newPage({offline:true});
  offline.on('pageerror',e=>errors.push(e.message));
  try{
    await offline.setContent(html);
    await expect(offline.locator('#model canvas[data-renderer]')).toBeVisible();
    await offline.locator('#zoomIn').click();await offline.locator('#zoomOut').click();
    await offline.locator('#phase').selectOption('103');
    await expect(offline.locator('#count')).toHaveText('12 van 74 objecten');
    await offline.locator('#list button').first().click();
    await expect(offline.locator('#detail')).toContainText('D401');
  }finally{await offline.close();await p.bringToFront();}
  await close();
  check('Offline HTML opens without a network and supports phase filtering and object details');

  await menu('revision');
  await dialog.locator('input[type=file]').first().setInputFiles(file('Studio-oud.ifc',revised));
  await dialog.locator('#fs-compare').click();
  await expect(panel).toContainText('Studio-oud.ifc → Studio-A.ifc');
  await expect(mode).toHaveValue('revision');
  await expect(button(panel,'Gewijzigd · 1')).toBeEnabled();
  await expect(button(panel,'Gelijk · 73')).toBeEnabled();
  const diff=await readFile(await (await get(button(panel,'CSV'))).path(),'utf8');
  assert.equal((diff.match(/"Gewijzigd"/g)||[]).length,1);
  assert.equal((diff.match(/"Gelijk"/g)||[]).length,73);
  await button(panel,'Gewijzigd · 1').click();
  await expect(selection).toContainText('1 × ');
  await expect(host).toContainText('Poer met ankers');
  await tool('reset').click();
  await mode.selectOption('schedule');
  check('IFC comparison via GUID, isolated change and revision CSV');

  assert.deepEqual(requests,[],'No project API traffic permitted before opening the library');
  await menu('cloud');
  await expect(dialog.locator('.fs-list')).toContainText('Opgeslagen versies · 0');
  await dialog.locator('#fs-save').click();
  await expect(dialog.locator('.fd-error')).toContainText('Bevestig eerst');
  assert.ok(requests.every(([method])=>method==='GET'));
  await dialog.locator('input[type=checkbox]').check();
  await dialog.locator('#fs-save').click();
  await expect(dialog.locator('.fs-version')).toContainText('Studio-A.ifc');
  for(const key of ['start','settings','file','commit']){
    assert.ok(requests.some(([method,k,status])=>method!=='GET'&&k===key&&status>=200&&status<300),key+' missing');
  }
  await button(dialog,'Vergelijken').click();
  await expect(button(panel,'Gelijk · 74')).toBeEnabled();
  await expect(button(panel,'Gewijzigd · 0')).toBeDisabled();
  await button(panel,'Vergelijking sluiten').click();
  check('Explicit sharing consent, project version upload and comparison with stored version');

  // Import without "save on this device" above, then make the app load both settings and file again.
  requests.length=0;
  await pageOpen();
  await dialog.locator('#fs-open-project').click();
  await expect(dialog.locator('.fs-version')).toContainText('Studio-A.ifc');
  await button(dialog,'Open').click();
  await expect(host).toContainText('Studio-A.ifc');
  for(const key of ['settings','file']){
    assert.ok(requests.some(([method,k,status])=>method==='GET'&&k===key&&status===200),key+' not retrieved');
  }
  await menu('views');
  await expect(button(dialog,mark)).toBeVisible();
  await button(dialog,mark).click();
  // Shared bookmarks restore only the camera. Include the one unlinked fixture object again.
  await unlinked.check();
  await menu('export');
  await expect(button(dialog,'Eigen controles CSV')).toHaveCount(0);
  assert.deepEqual(await partsCsv(),linked);
  await close();
  await menu('cloud');
  await button(dialog,'Verwijder').click();
  await button(dialog,'Versie definitief wissen?').click();
  await expect(dialog.locator('.fs-list')).toContainText('Opgeslagen versies · 0');
  check('Project version reopened after reload, two exact Gantt links and camera retained, version deleted');
  await close();
  await tool('search').click();
  await dialog.locator('input[type=search]').fill('D401');
  await button(dialog,'Selecteren').click();
  await menu('process');
  await dialog.locator('input[type=date]').fill('2026-12-01');
  await dialog.locator('input[type=text]').fill('Werkpakket D401');
  for(const field of await dialog.locator('.fs-row').all())await field.locator('input[type=number]').first().fill('6');
  await expect(dialog).toContainText('Montage · Werkpakket D401');
  await button(dialog,'Taken toevoegen').click();
  await expect(mode).toHaveValue('production');
  await tool('info').click();
  for(const op of ['Productie','Conservering','Transport','Montage'])await expect(panel).toContainText(op+' · Werkpakket D401');
  await expect(panel).toContainText('Bouwstand · Montage · Werkpakket D401');
  check('Four successive operations for the selection, with assembly as primary schedule');
  assert.deepEqual(errors,[]);
  console.log('Studio passed:',tests,'checks, no browser exceptions');
}

try{await run();}
catch(e){
  console.error('Browser errors',errors,'Project API',requests);
  if(page&&!page.isClosed()){
    const snapshot=await page.frameLocator('#appFrame').locator('#cws4DHost,dialog[open]').allInnerTexts().catch(()=>[]);
    for(const item of snapshot)console.error(item.slice(0,1200));
    if(process.env.SHOTS)await page.screenshot({path:join(process.env.SHOTS,'studio-error.png'),timeout:6000}).catch(()=>{});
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
