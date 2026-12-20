#!/usr/bin/env node
/** Capture the actual local app using fictional acceptance data, never production. */
import {spawn,execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {mkdir,writeFile,readFile} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium,expect} from '@playwright/test';
import {dayPlanningB0} from '../../tests/release/helpers/dayplanning-fixture.mjs';
const args=Object.fromEntries(process.argv.slice(2).map(x=>{const [key,...v]=x.replace(/^--/,'').split('=');return[key,v.join('=')];}));
const root=path.resolve(args['source-root']||fileURLToPath(new URL('../../',import.meta.url)));
const port=Number(args.port||53177),origin='http://127.0.0.1:'+port,out=path.resolve(args.out||path.join(root,'assets/website'));
if(!Number.isInteger(port)||port<1024||port>65535)throw Error('Use a non-privileged local port.');
await mkdir(out,{recursive:true});
const server=spawn(process.execPath,['scripts/local-pages-server.mjs','--profile=website-product-'+port,'--port='+port,'--reset',...(args.prebuilt==='true'?[]:['--build'])],{cwd:root,env:process.env,stdio:['ignore','pipe','pipe']});
let serverLog='';server.stdout.on('data',x=>serverLog+=x);server.stderr.on('data',x=>serverLog+=x);
let browser;const rows=[];
try{
 for(let i=0;i<180;i++){
  if(server.exitCode!==null)throw Error('Local server exited: '+serverLog);
  try{const r=await fetch(origin+'/api/health');if(r.ok)break;}catch{}
  if(i===179)throw Error('Local capture server unavailable: '+serverLog);
  await new Promise(r=>setTimeout(r,500));
 }
 browser=await chromium.launch({headless:true,...(args.chromium?{executablePath:args.chromium}:{})});
 for(const language of ['nl','en','de']){
  const context=await browser.newContext({locale:{nl:'nl-NL',en:'en-GB',de:'de-DE'}[language],viewport:{width:1440,height:1360},extraHTTPHeaders:{'X-CWS-Local-User-Email':'local-admin@cws.test'}});
  await context.route('**/*',route=>new URL(route.request().url()).origin===origin?route.continue():route.abort());
  const headers={Origin:origin,'X-CWS-Local-User-Email':'local-admin@cws.test'};
  const created=await context.request.post(origin+'/api/platform',{headers,data:{name:'Voorbeeld Metaal · fictieve gegevens '+language,ownerEmail:'local-admin@cws.test',status:'active'}});
  expect(created.status(),await created.text()).toBe(201);const company=(await created.json()).company,scoped={...headers,'X-CWS-Company':company.id,Cookie:'cws_company='+company.id};
  const before=await context.request.get(origin+'/api/state?payload=raw-state',{headers:scoped});
  const state=dayPlanningB0();
  // Localise fictional business data separately. The app translates menus,
  // but correctly preserves a customer's task and project names.
  const [north,south,phase,...jobs]={
    nl:['Hal Noord','Hal Zuid','Productie','Samenstellen','Lassen liggers','Maatcontrole','Platen boren','Nabewerken'],
    en:['North Hall','South Hall','Production','Fit steelwork','Weld beams','Check dimensions','Drill plates','Finish plates'],
    de:['Halle Nord','Halle Süd','Produktion','Teile fügen','Träger schweißen','Maßkontrolle','Platten bohren','Nacharbeiten']
  }[language];
  state.projects.byId['P-26041'].name=north;
  state.projects.byId['P-26042'].name=south;
  state.settings.tables.departments[0].name=phase;
  for(const id of state.projects.order)state.projects.byId[id].client={nl:'Voorbeeldbouw',en:'Example Construction',de:'Beispiel Bau'}[language];
  const resourceNames={
    nl:['Lasbank 1','Lasbank 2','Boorlijn','Afwerkplek A','Hijsklemmen','Bedrijfsbus 1','Lasgas'],
    en:['Welding bench 1','Welding bench 2','Drill line','Finishing station A','Lifting clamps','Van 1','Welding gas'],
    de:['Schweißtisch 1','Schweißtisch 2','Bohrlinie','Endbearbeitung A','Hebeklemmen','Firmenwagen 1','Schutzgas']
  }[language];
  for(const [i,id] of ['LB1','LB2','BOOR','AFWERK','KLEMMEN','BUS','GAS'].entries())state.resources.byId[id].name=resourceNames[i];
  for(const [i,booking] of state.planningAssignments.entries()){
    booking.title=jobs[i];
    const rows=state.ganttV2.byProject[booking.projectId].rows;
    rows[0].name=phase;
    const task=rows.find(r=>r.id===booking.ganttTaskId);
    task.name=booking.title;
    // A two-hour quality check keeps the person's name readable on the
    // real card. The source demand and the booking must still balance.
    if(booking.id==='N03'){
      booking.endTime='15:00';
      booking.hours=booking.sourceHours=task.hours=task.manualHours=task.dailyHoursOverrides[booking.date]=2;
      state.gantt.sourcesByDay[booking.date].PR[i].hours=2;
      state.gantt.hoursByDay[booking.date].PR=16;
    }
    state.gantt.sourcesByDay[booking.date].PR[i].taskName=booking.title;
  }
  // Fictional registered execution states make the actual status summary readable.
  const exampleStatuses={'T-N01':['Gereed',100],'T-N02':['In uitvoering',35],'T-N03':['Niet gestart',0],'T-Z01':['Geblokkeerd',0],'T-Z02':['Niet gestart',0]};
  for(const model of Object.values(state.ganttV2.byProject))for(const row of model.rows){row.parent=row.type==='summary'?'':row.parentId||'';row.level=row.type==='summary'?0:1;if(exampleStatuses[row.id])[row.status,row.progress]=exampleStatuses[row.id];}
  state.company.name={nl:'Voorbeeld Metaal',en:'Example Metal',de:'Beispiel Metall'}[language];state.settings.preferences={...state.settings.preferences,theme:'light'};
  const saved=await context.request.put(origin+'/api/state',{headers:scoped,data:{baseVersion:Number(before.headers()['x-cws-version']),state}});expect(saved.ok(),await saved.text()).toBe(true);
  expect((await context.request.post(origin+'/api/companies',{headers,data:{action:'select',companyId:company.id}})).ok()).toBe(true);
  const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(origin+'/index.html?app=capaciteit-dagplanning&lang='+language);
  await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');
  const frame=page.frameLocator('#appFrame');await expect(frame.getByTestId('dayplanning-board')).toHaveAttribute('data-ready','true');
  await frame.locator('#cpRoot').evaluate(()=>window.CWS_DayPlanningBoard.setState({date:'2026-12-07',scale:'detail',lens:'work',groups:['project','phase','activity'],cardSize:'normal',cardDetail:'people',cardColour:'project',timeAxis:'top',query:'',departmentId:'PR'}));
  await expect(frame.locator('.dp-block[data-assignment-id]')).toHaveCount(5);
  for(const label of [north,south,phase])await expect(frame.getByTestId('dayplanning-board')).toContainText(label);
  for(const [i,booking] of state.planningAssignments.entries()){
    const bar=frame.locator('.dp-block[data-assignment-id="'+booking.id+'"]');
    await expect(bar).toBeInViewport({ratio:.95});
    await expect(bar).toContainText(jobs[i]);
    await expect(bar).toContainText(state.resources.byId[booking.employeeIds[0]].name);
  }
  await page.evaluate(()=>document.fonts.ready);
  // Capture the actual planning area. Its explicit week/day heading is clear
  // in every language and the work remains readable without browser controls.
  const boardTarget=frame.locator('.dp-timeline');
  const boardBounds=await boardTarget.boundingBox();
  const boardImageSize={width:Math.ceil(boardBounds.width),height:Math.ceil(boardBounds.height)};
  const board='planning-planbord-'+language+'.png';await boardTarget.screenshot({path:path.join(out,board)});
  await page.setViewportSize({width:390,height:844});
  await page.goto(origin+'/index.html?app=gantt&lang='+language);await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');
  const gantt=page.frameLocator('#appFrame');await expect(gantt.locator('#tableRows tr[data-id]')).not.toHaveCount(0);await expect(gantt.locator('body')).toHaveAttribute('data-mobile-gantt-view','timeline');
  await expect(gantt.locator('.mobile-gantt-timeline-name').first()).toBeVisible();await page.evaluate(()=>document.fonts.ready);
  const mobile='planning-gantt-mobile-'+language+'.png';await page.screenshot({path:path.join(out,mobile)});
  // The desktop homepage hero also comes from the current real application.
  // A separate, built-in fictional starter project provides three named phases.
  const heroCreated=await context.request.post(origin+'/api/platform',{headers,data:{name:{nl:'Voorbeeld Staalbouw · fictieve gegevens',en:'Example Steelwork · fictional data',de:'Beispiel Stahlbau · fiktive Daten'}[language],ownerEmail:'local-admin@cws.test',status:'active',language,starterDemo:true}});
  expect(heroCreated.status(),await heroCreated.text()).toBe(201);
  const heroCompany=(await heroCreated.json()).company,heroScoped={...headers,'X-CWS-Company':heroCompany.id,Cookie:'cws_company='+heroCompany.id};
  const heroBefore=await context.request.get(origin+'/api/state?payload=raw-state',{headers:heroScoped}),heroState=await heroBefore.json();
  const people=['Nora','Daan','Lina'];
  for(const [i,person] of heroState.settings.tables.employees.entries()){
    const old=person.id, name=people[i];
    person.id=person.name=name;
    delete heroState.resources.byId[old];
    heroState.resources.byId[name]={...person};
    heroState.resources.order[heroState.resources.order.indexOf(old)]=name;
    heroState.ganttV2.byProject['CWS-DEMO-P1'].rows.find(row=>row.resourceId===old).resourceId=name;
  }
  const heroStatuses={'CWS-DEMO-T1':['Gereed',100],'CWS-DEMO-T2':['In uitvoering',35],'CWS-DEMO-T3':['Niet gestart',0]};
  for(const row of heroState.ganttV2.byProject['CWS-DEMO-P1'].rows)if(heroStatuses[row.id])[row.status,row.progress]=heroStatuses[row.id];
  heroState.settings.preferences={...heroState.settings.preferences,theme:'light'};
  const heroSaved=await context.request.put(origin+'/api/state',{headers:heroScoped,data:{baseVersion:Number(heroBefore.headers()['x-cws-version']),state:heroState}});expect(heroSaved.ok(),await heroSaved.text()).toBe(true);
  expect((await context.request.post(origin+'/api/companies',{headers,data:{action:'select',companyId:heroCompany.id}})).ok()).toBe(true);
  await page.setViewportSize({width:1680,height:800});await page.goto(origin+'/index.html?app=gantt&lang='+language);
  await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');
  const desktop=page.frameLocator('#appFrame');await expect(desktop.locator('#tableRows tr[data-id]')).toHaveCount(7);
  // Use the real column picker. The saved company and the rendered table
  // both contain the same three fictional people.
  await desktop.locator('#columnsBtn').evaluate(button=>button.click());
  await desktop.locator('#colsGrid [data-col=resource]').check();
  await desktop.locator('#modalSave').click();
  await desktop.locator('#ganttToolbarMode').selectOption('focus');await desktop.locator('[data-zoom="day"]').click();await page.evaluate(()=>document.fonts.ready);
  for(const [i,name] of people.entries()){
    const field=desktop.locator('#tableRows tr[data-id="CWS-DEMO-T'+(i+1)+'"] [data-k=resourceId]');
    await expect(field).toHaveValue(name);
    await expect(field).toBeInViewport({ratio:.95});
  }
  await expect(desktop.locator('#toast.show')).toHaveCount(0);
  await desktop.locator('body').evaluate(async body=>{
    await Promise.all(body.ownerDocument.getAnimations().filter(a=>Number.isFinite(a.effect?.getTiming()?.iterations)).map(a=>a.finished.catch(()=>{})));
  });
  const hero='planning-gantt-'+language+'.png',heroWebp='planning-gantt-'+language+'.webp',heroSmall='planning-gantt-'+language+'-840.webp';
  await page.screenshot({path:path.join(out,hero)});
  execFileSync('python3',['-c','from PIL import Image; import sys; im=Image.open(sys.argv[1]).convert("RGB"); im.save(sys.argv[2],"WEBP",lossless=True,method=6); im.resize((840,400),Image.Resampling.LANCZOS).save(sys.argv[3],"WEBP",quality=85,method=6)',path.join(out,hero),path.join(out,heroWebp),path.join(out,heroSmall)]);
  if(errors.length)throw Error('Product capture page errors: '+errors.join('; '));
  rows.push({language,board,mobile,hero,heroWebp,heroSmall,boardViewport:{width:1440,height:1360},boardImageSize,boardRegion:'.dp-timeline',mobileViewport:{width:390,height:844},heroViewport:{width:1680,height:800},heroView:{toolbar:'focus',scale:'day',people},boardView:{projects:[north,south],phase,jobs},heroSmallDimensions:{width:840,height:400},pageErrors:errors.length});await context.close();
 }
 let sourceCommit=args['source-commit']||'explicit-source-package',sourceWorkingTreeDirty=null,gitHead='';try{gitHead=execFileSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8',stdio:['ignore','pipe','ignore']}).trim();sourceWorkingTreeDirty=Boolean(execFileSync('git',['status','--porcelain'],{cwd:root,encoding:'utf8'}).trim());}catch{}
 if(args['source-commit']&&!/^[a-f0-9]{40}$/.test(args['source-commit']))throw Error('Use a full source commit SHA.');if(gitHead&&args['source-commit']&&gitHead!==args['source-commit'])throw Error('Source commit does not match this checkout.');sourceCommit=gitHead||sourceCommit;
 const servedSource={};for(const file of ['index.html','js/core/dayplanning_board.js','layers/laag4_gantt.html','js/core/planning-progress-summary.js','js/core/planboard-viewport.js','layers/laag14_afdelingsplanning.html']){try{servedSource[file]=createHash('sha256').update(await readFile(path.join(root,'dist',file))).digest('hex');}catch{}}
 const manifest=path.resolve(args.manifest||path.join(root,'docs/media/planning-release-captures.json'));await mkdir(path.dirname(manifest),{recursive:true});
 const assets={};for(const {board,mobile,hero,heroWebp,heroSmall} of rows)for(const filename of [board,mobile,hero,heroWebp,heroSmall]){const bytes=await readFile(path.join(out,filename));assets[filename]={bytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex')};}
 await writeFile(manifest,JSON.stringify({sourceCommit,sourceWorkingTreeDirty,servedSource,captureScriptSha256:createHash('sha256').update(await readFile(fileURLToPath(import.meta.url))).digest('hex'),fictionalFixtures:['dayPlanningB0','built-in starter demo'],webpEncoding:{source:'actual desktop PNG',full:'lossless',method:6,smallResize:'Lanczos, 840×400',smallQuality:85},capturedAt:new Date().toISOString(),origin:'isolated localhost only',rows,assets},null,2)+'\n');
 console.log('Captured actual Planbord, mobile Gantt and desktop Gantt in NL/EN/DE; 15 images including responsive WebP derivatives, fictional local data, no production requests.');
}finally{await browser?.close();server.kill();}
