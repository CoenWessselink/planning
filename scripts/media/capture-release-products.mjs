#!/usr/bin/env node
/** Capture the actual local app using fictional acceptance data, never production. */
import {spawn,execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {mkdir,writeFile,readFile} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium,expect} from '@playwright/test';
import {websiteExampleState} from './website-example-state.mjs';
import {exampleProject} from '../../website/example-project.mjs';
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
  const example=exampleProject(language),state=websiteExampleState(language);
  const [north,south]=example.projects.map(p=>p.name),phase=example.phase,jobs=example.tasks.map(t=>t.title);
  const saved=await context.request.put(origin+'/api/state',{headers:scoped,data:{baseVersion:Number(before.headers()['x-cws-version']),state}});expect(saved.ok(),await saved.text()).toBe(true);
  expect((await context.request.post(origin+'/api/companies',{headers,data:{action:'select',companyId:company.id}})).ok()).toBe(true);
  const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.setViewportSize({width:1680,height:800});
  await page.goto(origin+'/index.html?app=projecten&lang='+language);
  await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');
  const projectsFrame=page.frameLocator('#appFrame');
  for(const name of [north,south])await expect(projectsFrame.locator('tbody')).toContainText(name);
  await page.evaluate(()=>document.fonts.ready);
  const projects='planning-projecten-'+language+'.png';await page.screenshot({path:path.join(out,projects)});
  await page.setViewportSize({width:1440,height:1360});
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
  // Desktop Gantt uses the same saved company, projects, tasks and people as
  // the board and mobile capture. No second starter project is introduced.
  const people=Object.values(example.people);
  await page.setViewportSize({width:1680,height:800});await page.goto(origin+'/index.html?app=gantt&lang='+language);
  await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');
  const desktop=page.frameLocator('#appFrame');await expect(desktop.locator('#tableRows tr[data-id]')).toHaveCount(4);
  await expect(desktop.locator('#projectSearch')).toHaveValue(new RegExp(north));
  // Use the real column picker and verify the source task names and primary
  // assigned people in the rendered table before taking the capture.
  await desktop.locator('#columnsBtn').evaluate(button=>button.click());
  await desktop.locator('#colsGrid [data-col=resource]').check();
  await desktop.locator('#modalSave').click();
  await desktop.locator('#ganttToolbarMode').selectOption('focus');await desktop.locator('[data-zoom="day"]').click();await page.evaluate(()=>document.fonts.ready);
  for(const job of example.tasks.filter(job=>job.projectId===example.projects[0].id)){
    const row=desktop.locator('#tableRows tr[data-id="T-'+job.id+'"]');
    await expect(row.locator('[data-k=name]')).toHaveValue(job.title);
    const field=row.locator('[data-k=resourceId]');
    await expect(field).toHaveValue(example.people[job.employeeIds[0]]+' ('+job.employeeIds[0]+')');
    await expect(field).toBeInViewport({ratio:.95});
  }
  await expect(desktop.locator('#toast.show')).toHaveCount(0);
  await desktop.locator('body').evaluate(async body=>{
    await Promise.all(body.ownerDocument.getAnimations().filter(a=>Number.isFinite(a.effect?.getTiming()?.iterations)).map(a=>a.finished.catch(()=>{})));
  });
  const hero='planning-gantt-'+language+'.png',heroWebp='planning-gantt-'+language+'.webp',heroSmall='planning-gantt-'+language+'-840.webp';
  await page.screenshot({path:path.join(out,hero)});
  execFileSync(args.python||'python3',['-c','from PIL import Image; import sys; im=Image.open(sys.argv[1]).convert("RGB"); im.save(sys.argv[2],"WEBP",lossless=True,method=6); im.resize((840,400),Image.Resampling.LANCZOS).save(sys.argv[3],"WEBP",quality=85,method=6)',path.join(out,hero),path.join(out,heroWebp),path.join(out,heroSmall)]);
  if(errors.length)throw Error('Product capture page errors: '+errors.join('; '));
  rows.push({language,projects,board,mobile,hero,heroWebp,heroSmall,projectsViewport:{width:1680,height:800},boardViewport:{width:1440,height:1360},boardImageSize,boardRegion:'.dp-timeline',mobileViewport:{width:390,height:844},heroViewport:{width:1680,height:800},case:{id:example.id,name:example.name,date:example.date,capacity:example.capacity},heroView:{toolbar:'focus',scale:'day',people,project:north,projects:[north,south],jobs:example.tasks.filter(job=>job.projectId===example.projects[0].id).map(job=>job.title)},boardView:{projects:[north,south],phase,jobs},heroSmallDimensions:{width:840,height:400},pageErrors:errors.length});await context.close();
 }
 let sourceCommit=args['source-commit']||'explicit-source-package',sourceWorkingTreeDirty=null,gitHead='';try{gitHead=execFileSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8',stdio:['ignore','pipe','ignore']}).trim();sourceWorkingTreeDirty=Boolean(execFileSync('git',['status','--porcelain'],{cwd:root,encoding:'utf8'}).trim());}catch{}
 if(args['source-commit']&&!/^[a-f0-9]{40}$/.test(args['source-commit']))throw Error('Use a full source commit SHA.');if(gitHead&&args['source-commit']&&gitHead!==args['source-commit'])throw Error('Source commit does not match this checkout.');sourceCommit=gitHead||sourceCommit;
 const servedSource={};for(const file of ['index.html','js/core/dayplanning_board.js','layers/laag4_gantt.html','js/core/planning-progress-summary.js','js/core/planboard-viewport.js','layers/laag14_afdelingsplanning.html']){try{servedSource[file]=createHash('sha256').update(await readFile(path.join(root,'dist',file))).digest('hex');}catch{}}
 const manifest=path.resolve(args.manifest||path.join(root,'docs/media/planning-release-captures.json'));await mkdir(path.dirname(manifest),{recursive:true});
 const assets={};for(const {projects,board,mobile,hero,heroWebp,heroSmall} of rows)for(const filename of [projects,board,mobile,hero,heroWebp,heroSmall]){const bytes=await readFile(path.join(out,filename));assets[filename]={bytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex')};}
 await writeFile(manifest,JSON.stringify({sourceCommit,sourceWorkingTreeDirty,servedSource,caseSourceSha256:createHash('sha256').update(await readFile(path.join(root,'website/example-project.mjs'))).digest('hex'),stateAdapterSha256:createHash('sha256').update(await readFile(path.join(root,'scripts/media/website-example-state.mjs'))).digest('hex'),captureScriptSha256:createHash('sha256').update(await readFile(fileURLToPath(import.meta.url))).digest('hex'),fictionalFixtures:['website/example-project.mjs','dayPlanningB0 adapter'],webpEncoding:{source:'actual desktop PNG',full:'lossless',method:6,smallResize:'Lanczos, 840×400',smallQuality:85},capturedAt:new Date().toISOString(),origin:'isolated localhost only',rows,assets},null,2)+'\n');
 console.log('Captured actual Projects, Planbord, mobile Gantt and desktop Gantt in NL/EN/DE; 18 images including responsive WebP derivatives, fictional local data, no production requests.');
}finally{await browser?.close();server.kill();}
