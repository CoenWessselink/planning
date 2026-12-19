#!/usr/bin/env node
/** A24 measurement, explicit opt-in; no production traffic or invented budgets. */
import {spawn} from 'node:child_process';
import {performance} from 'node:perf_hooks';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import os from 'node:os';
import path from 'node:path';
import {chromium,expect} from '@playwright/test';
import {planboardProfileFixture} from './planboard-fixture.mjs';
const args=Object.fromEntries(process.argv.slice(2).map(s=>{const[k,...v]=s.replace(/^--/,'').split('=');return[k,v.join('=')];}));
const root=process.cwd(),port=Number(args.port||53181),origin='http://127.0.0.1:'+port,network=args.network||'local';
const coldRuns=Number(args.cold||20),warmRuns=Number(args.warm||21),saveRuns=Number(args.saves||10),profile=args.profile||'both';
if(!Number.isInteger(port)||port<1024||port>65535||![coldRuns,warmRuns,saveRuns].every(n=>Number.isInteger(n)&&n>0)||!['local','delayed','upload-only'].includes(network))throw Error('Invalid local measurement options.');
const output=path.resolve(args.out||path.join(root,'artifacts/a24-'+network+'.json')),wireFile=output.replace(/\.json$/,'.wire.jsonl'),captureWire=args.wire==='true'||network!=='local';await mkdir(path.dirname(output),{recursive:true});
const hashFiles=['index.html','js/core/dayplanning_board.js','js/core/dayplanning_model.js','js/core/planboard-r02-views.js','js/core/dayplanning_dialogs.js','js/core/store.js','functions/api/state.js','functions/api/dayplanning-command.js','functions/api/_validation.js','functions/api/_shared.js','js/core/resource-lists.js','js/core/planboard-viewport.js','js/core/planboard-axes.js','js/core/planning-calendar-model.js','js/core/planboard-team-model.js','scripts/local-pages-server.mjs'];
const hashes={};for(const file of hashFiles)try{hashes[file]=createHash('sha256').update(await readFile(path.join(root,file))).digest('hex');}catch{}
const percentile=(values,p)=>{const sorted=[...values].sort((a,b)=>a-b);return sorted.length?Math.round(sorted[Math.max(0,Math.ceil(sorted.length*p)-1)]*100)/100:null;};
function waitForStateWrite(page){
 const isWrite=request=>new URL(request.url()).origin===origin&&['/api/state','/api/dayplanning-command'].includes(new URL(request.url()).pathname)&&['PUT','POST'].includes(request.method());
 return new Promise((resolve,reject)=>{const finish=(error,response)=>{clearTimeout(timer);page.off('response',responseHandler);page.off('requestfailed',failureHandler);error?reject(error):resolve(response);},responseHandler=response=>{if(isWrite(response.request()))finish(null,response);},failureHandler=request=>{if(isWrite(request))finish(Error('Actual state write failed: '+(request.failure()?.errorText||'request failed')));},timer=setTimeout(()=>finish(Error('Actual state write did not produce a response within180s.')),180000);page.on('response',responseHandler);page.on('requestfailed',failureHandler);});
}
const distribution=values=>({n:values.length,p50Ms:percentile(values,.5),p95Ms:percentile(values,.95),minMs:values.length?Math.min(...values):null,maxMs:values.length?Math.max(...values):null,samplesMs:values});
const report={requirement:'A24 / R10 §16',startedAt:new Date().toISOString(),network,staticEncoding:args.gzip==='true'?'gzip':'identity',sourceHashes:hashes,sourceCommit:args.commit||null,sourceSnapshot:args.snapshot||null,environment:{node:process.version,platform:os.platform(),arch:os.arch(),cpu:os.cpus()[0]?.model,osCpuCount:os.cpus().length,availableParallelism:os.availableParallelism(),osMemoryBytes:os.totalmem(),viewport:{width:1440,height:1000},browser:null},method:{cold:'Fresh browser context/cache, real selected-company cookie; navigation start to ready board, at least one visible booking and two animation frames.',warm:'Each view loaded once with separately recorded first-visit timings; then actual day/week/month toolbar click through synchronous event handler plus two animation frames.',selection:'Actual booking element click through event handler and two animation frames.',save:'Actual task details note edit; Save click to successful state/command API response, then closed dialog and confirmed usable board. Read-back verifies server state.',percentile:'Nearest rank; p95 with small n is indicative, not a population guarantee.',budgets:{selectionMs:100,warmViewMs:500,usableOpeningMs:2000,saveMs:null},delayedScope:network==='upload-only'?'actual browser save only; initial load and view checks use local network':network==='delayed'?'all browser page traffic':'none',delayed:network!=='local'?{latencyMs:150,downloadBytesPerSecond:200000,uploadBytesPerSecond:93750}:null,noProductionTraffic:true},profiles:[]};
for(const file of ['cpu.max','memory.max'])try{report.environment[file]=String(await readFile('/sys/fs/cgroup/'+file)).trim();}catch{}
const persist=async()=>{if(captureWire){try{report.localEncodedBodies=String(await readFile(wireFile)).trim().split('\n').filter(Boolean).map(line=>JSON.parse(line));}catch{}}report.updatedAt=new Date().toISOString();await writeFile(output,JSON.stringify(report,null,2)+'\n');};
const log=async(message)=>{console.log(message);await persist();};
const server=spawn(process.execPath,['scripts/local-pages-server.mjs','--profile=a24-'+port,'--port='+port,'--reset',...(captureWire?['--wire-metrics='+wireFile]:[]),...(args.gzip==='true'?['--gzip-static']:[]),...(args.prebuilt==='true'?[]:['--build'])],{cwd:root,stdio:['ignore','pipe','pipe']});let serverLog='',browser,lastPage;
server.stdout.on('data',x=>{serverLog+=x;});server.stderr.on('data',x=>{serverLog+=x;});
const headers={'X-CWS-Local-User-Email':'local-admin@cws.test',Origin:origin};
try{
 for(let i=0;i<180;i++){if(server.exitCode!==null)throw Error('Server exited: '+serverLog);try{const r=await fetch(origin+'/api/health');if(r.ok)break;}catch{}if(i===179)throw Error('Local server unavailable: '+serverLog);await new Promise(r=>setTimeout(r,500));}
 browser=await chromium.launch({headless:true,executablePath:args.chromium||process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH||'/tmp/chromium'});report.environment.browser=browser.version();
 const setup=await browser.newContext({extraHTTPHeaders:headers}),api=setup.request;
 for(const [resources,bookings]of [[100,2000],[500,10000]].filter(([n])=>profile==='both'||profile===String(n))){
  const row={resources,bookings,fictional:true,bookingMode:'daily-hours, .25h × 20 = 5h per employee, no timed overlaps',cold:[],firstVisits:[],warm:[],selection:[],serverConfirm:[],saveUsable:[],errors:[],savedVerifications:0};report.profiles.push(row);await log('Seeding '+resources+' resources / '+bookings+' bookings');
  const created=await api.post(origin+'/api/platform',{headers,data:{name:'A24 '+network+' '+resources+' fictief',ownerEmail:headers['X-CWS-Local-User-Email'],status:'active'}});expect(created.status(),await created.text()).toBe(201);const id=(await created.json()).company.id,scoped={...headers,'X-CWS-Company':id,Cookie:'cws_company='+id};
  const before=await api.get(origin+'/api/state?payload=raw-state',{headers:scoped}),seedStart=performance.now();
  const seeded=await api.put(origin+'/api/state',{headers:scoped,data:{state:planboardProfileFixture(resources,bookings),baseVersion:Number(before.headers()['x-cws-version'])},timeout:180000});expect(seeded.ok(),await seeded.text()).toBe(true);row.seedMs=performance.now()-seedStart;
  const verified=await api.get(origin+'/api/state?payload=raw-state',{headers:scoped});const initial=await verified.json();expect(initial.planningAssignments).toHaveLength(bookings);expect(initial.resources.order).toHaveLength(resources);row.seedBytes=Number(verified.headers()['x-cws-bytes'])||JSON.stringify(initial).length;let expectedSavedVersion=Number(verified.headers()['x-cws-version']);
  let context,page,frame;
  const paint=async()=>frame.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  for(let run=0;run<coldRuns;run++){
   await context?.close();context=await browser.newContext({viewport:report.environment.viewport,extraHTTPHeaders:headers});await context.route('**/*',route=>new URL(route.request().url()).origin===origin?route.continue():route.abort());
   expect((await context.request.post(origin+'/api/companies',{headers,data:{action:'select',companyId:id}})).ok()).toBe(true);
   page=await context.newPage();lastPage=page;page.setDefaultTimeout(30000);page.on('pageerror',error=>row.errors.push(error.message));
   if(network==='delayed'){const cdp=await context.newCDPSession(page);await cdp.send('Network.enable');await cdp.send('Network.emulateNetworkConditions',{offline:false,latency:150,downloadThroughput:200000,uploadThroughput:93750,connectionType:'cellular4g'});}
   const start=performance.now();await page.goto(origin+'/index.html?app=capaciteit-dagplanning',{waitUntil:'domcontentloaded',timeout:180000});await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true',{timeout:180000});await expect(page.frameLocator('#appFrame').getByTestId('dayplanning-board')).toHaveAttribute('data-ready','true',{timeout:180000});frame=page.frames().find(f=>f.url().includes('laag14_afdelingsplanning.html'));if(!frame)throw Error('Actual Planbord frame missing');await expect(frame.locator('.dp-block').first()).toBeVisible({timeout:180000});await paint();row.cold.push(performance.now()-start);
   expect(await page.evaluate(()=>CWS.getState().planningAssignments.length)).toBe(bookings);row.renderedBookings=await frame.locator('.dp-block').count();row.domElements=await frame.locator('*').count();await log('cold '+resources+' '+(run+1)+'/'+coldRuns+' '+row.cold.at(-1).toFixed(1)+'ms');
  }
  if(args.cpu==='true'){
   const profiler=await context.newCDPSession(page);await profiler.send('Profiler.enable');await profiler.send('Profiler.setSamplingInterval',{interval:1000});await profiler.send('Profiler.start');
   await frame.evaluate(async()=>{document.querySelector('button[data-scale="week"]').click();await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));});
   const {profile:sample}=await profiler.send('Profiler.stop'),byId=new Map(sample.nodes.map(node=>[node.id,node.callFrame])),totals=new Map();
   for(let i=0;i<sample.samples.length;i++){const f=byId.get(sample.samples[i]),key=JSON.stringify(f);totals.set(key,(totals.get(key)||0)+(sample.timeDeltas[i]||0));}
   row.cpuWarmSwitchSelfMs=[...totals].map(([key,us])=>({...JSON.parse(key),selfMs:us/1000})).sort((a,b)=>b.selfMs-a.selfMs).slice(0,30);await profiler.detach();await log('CPU warm diagnostic '+JSON.stringify(row.cpuWarmSwitchSelfMs.slice(0,10)));
  }
  for(const scale of ['week','month','day']){
   const ms=await frame.evaluate(async scale=>{const start=performance.now();document.querySelector('button[data-scale="'+scale+'"]').click();await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));return performance.now()-start;},scale);row.firstVisits.push({scale,ms});await log('first visit '+resources+' '+scale+' '+ms.toFixed(1)+'ms');
  }
  for(let run=0;run<warmRuns;run++){
   const scale=['week','month','day'][run%3];const result=await frame.evaluate(async scale=>{const button=document.querySelector('button[data-scale="'+scale+'"]');if(!button)throw Error('Toolbar scale missing');const start=performance.now();button.click();await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));return {ms:performance.now()-start,scale:document.querySelector('[data-testid="dayplanning-board"]').dataset.scale};},scale);expect(result.scale).toBe(scale);row.warm.push(result.ms);
   if((run+1)%3===0)await log('warm '+resources+' '+(run+1)+'/'+warmRuns+' '+result.ms.toFixed(1)+'ms');
  }
  const logical=await frame.evaluate(()=>{const records=CWSPlanboardViewport?.logicalRows(document.getElementById('cpRoot'));return records?new Set(records.flatMap(row=>JSON.parse(row.dataset.assignmentIds))).size:document.querySelectorAll('.dp-block').length;});expect(logical).toBe(bookings);
  await frame.locator('.dp-block').first().press('Control+a');expect(await frame.evaluate(()=>CWS_DayPlanningBoard.getSelectedIds().length)).toBe(bookings);
  await frame.locator('[data-dp-scroll]').first().evaluate(el=>{el.scrollTop=el.scrollHeight;});await expect(frame.locator('.dp-resource-row[data-resource-id="R'+(resources-1)+'"]')).toHaveCount(1,{timeout:30000});
  await frame.locator('[data-dp-scroll]').first().evaluate(el=>{el.scrollTop=0;});await expect(frame.locator('.dp-resource-row[data-resource-id="R0"]')).toHaveCount(1,{timeout:30000});row.actualBoardChecks={canonicalBookings:bookings,logicalBookings:logical,ctrlASelected:bookings,lastResourceRendered:true,returnedToFirstResource:true};
  await log('Beginning selection measurements '+resources);
  for(let run=0;run<Math.min(20,warmRuns);run++){row.selection.push(await frame.evaluate(async()=>{const block=document.querySelector('.dp-block');const start=performance.now();block.click();await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));return performance.now()-start;}));}
  if(network==='upload-only'){const cdp=await context.newCDPSession(page);await cdp.send('Network.enable');await cdp.send('Network.emulateNetworkConditions',{offline:false,latency:150,downloadThroughput:200000,uploadThroughput:93750,connectionType:'cellular4g'});}
  await log('Beginning real saves '+resources);
  for(let run=0;run<saveRuns;run++){
   await log('Opening task B0 '+run);await frame.locator('.dp-block[data-assignment-id="B0"]').first().press('Enter');const drawer=frame.getByTestId('dp-assignment-dialog');await expect(drawer).toBeVisible();await drawer.locator('[data-activity-tab=comments]').click();const value='A24 '+resources+' '+network+' save '+run;await drawer.locator('[name=notes]').fill(value);
   await log('Saving task B0 '+run);const responsePromise=waitForStateWrite(page),start=performance.now();await drawer.getByTestId('dp-save').click();const response=await responsePromise;expect(response.ok(),await response.text()).toBe(true);row.serverConfirm.push(performance.now()-start);await expect(drawer).toHaveCount(0,{timeout:180000});await expect.poll(()=>page.evaluate(()=>Boolean(CWS.hasPendingChanges?.()||CWS.storageStatus?.unsynced||CWS.storageStatus?.remoteSaveInFlight||CWS.storageStatus?.lastError)),{timeout:180000}).toBe(false);await expect(frame.getByTestId('dayplanning-board')).toHaveAttribute('data-ready','true');await paint();row.saveUsable.push(performance.now()-start);
   const readback=await api.get(origin+'/api/state?payload=raw-state',{headers:scoped,timeout:180000}),state=await readback.json();expect(state.planningAssignments).toHaveLength(bookings);expect(state.planningAssignments.find(a=>a.id==='B0').notes).toBe(value);const savedVersion=Number(readback.headers()['x-cws-version']);expect(savedVersion).toBe(expectedSavedVersion+1);expectedSavedVersion=savedVersion;row.savedVerifications++;await log('saved '+resources+' '+(run+1)+'/'+saveRuns+' confirmed '+row.serverConfirm.at(-1).toFixed(1)+'ms / usable '+row.saveUsable.at(-1).toFixed(1)+'ms');
  }
  await context?.close();row.distributions={cold:distribution(row.cold),firstVisitView:distribution(row.firstVisits.map(row=>row.ms)),warm:distribution(row.warm),selection:distribution(row.selection),serverConfirmedSave:distribution(row.serverConfirm),usableSave:distribution(row.saveUsable)};row.budgets={cold:row.distributions.cold.p95Ms<2000,warm:row.distributions.warm.p95Ms<500,selection:row.distributions.selection.p95Ms<100};expect(row.errors).toEqual([]);await log('Completed '+resources+' '+JSON.stringify(row.distributions));
 }
 await setup.close();report.completedAt=new Date().toISOString();await persist();console.log('A24 report '+output);
}catch(error){try{await lastPage?.screenshot({path:output.replace(/\.json$/,'.failure.png')});}catch{}report.failure=error.stack||error.message;await persist();throw error;}finally{await browser?.close();server.kill();}
