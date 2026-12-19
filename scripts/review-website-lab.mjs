#!/usr/bin/env node
/**
 * Read-only lab review of three public CWS routes. Never starts a server/build,
 * signs in, submits a form, records page text/screenshots, or publishes output.
 *
 * node scripts/review-website-lab.mjs --base-url=https://PUBLIC-HOST \
 *   --chrome=/absolute/path/to/chrome --output=/absolute/path/to/results
 *
 * 3 cold-browser runs per route/profile = 18 runs. Results are lab observations,
 * not a Lighthouse score, field p75, INP measurement, or an entire user session.
 * Method references: https://web.dev/articles/lcp , https://web.dev/articles/cls
 * https://chromedevtools.github.io/devtools-protocol/tot/Network/
 * https://chromedevtools.github.io/devtools-protocol/tot/Emulation/
 */
import { chromium } from '@playwright/test';
import { mkdir, stat, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { arch, cpus, platform, release } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const RUNS = 3, OBSERVATION_AFTER_LOAD_MS = 8000, TIMEOUT_MS = 45000;
const ROUTES = [
  { path:'/', marker:'.hero[data-hero-parallax]', name:'home' },
  { path:'/functies/projectplanning/', marker:'.page-hero [data-gantt-preview]', name:'projectplanning' },
  { path:'/functies/capaciteitsplanning/', marker:'[data-capacity-matrix]', name:'capaciteit' },
];
// Bytes/sec use decimal bits / 8. Latency is CDP's minimum request-to-headers
// delay, not a claim about a measured physical RTT or a named mobile network.
const PROFILES = [
  { name:'desktop', viewport:{width:1440,height:1000}, deviceScaleFactor:1, isMobile:false, hasTouch:false,
    cpuSlowdown:1, network:{offline:false,latency:20,downloadThroughput:1250000,uploadThroughput:625000,connectionType:'ethernet'} },
  { name:'mobile', viewport:{width:390,height:844}, deviceScaleFactor:3, isMobile:true, hasTouch:true,
    cpuSlowdown:4, network:{offline:false,latency:150,downloadThroughput:200000,uploadThroughput:93750,connectionType:'cellular4g'} },
];
const numeric = (value, places=2) => Number.isFinite(value) ? Number(value.toFixed(places)) : null;
const fingerprint = value => createHash('sha256').update(String(value)).digest('hex').slice(0,16);
function safeUrl(value) {
  try { const u=new URL(value);return ['http:','https:'].includes(u.protocol)?u.origin+u.pathname:u.protocol; }
  catch { return '[unparseable-url]'; }
}
function options(argv) {
  const result={};
  for(let i=0;i<argv.length;i++){
    if(argv[i]==='--help')return {help:true};
    const match=/^--(base-url|chrome|output)(?:=(.*))?$/.exec(argv[i]);
    if(!match||result[match[1]])throw new Error('Gebruik uitsluitend --base-url, --chrome en --output.');
    result[match[1]]=match[2]??argv[++i];
    if(!result[match[1]]||result[match[1]].startsWith('--'))throw new Error('Een verplichte argumentwaarde ontbreekt.');
  }
  if(!result['base-url']||!result.chrome||!result.output)throw new Error('Een expliciete base-url, Chrome-pad en outputmap zijn verplicht.');
  const base=new URL(result['base-url']);
  if(base.username||base.password||base.search||base.hash||base.pathname!=='/'||
    !(base.protocol==='https:'||(base.protocol==='http:'&&['localhost','127.0.0.1','[::1]'].includes(base.hostname))))
    throw new Error('Base-url moet één openbare HTTPS-origin zijn; HTTP mag alleen lokaal. Geen account, query of subpad.');
  if(!path.isAbsolute(result.chrome)||!path.isAbsolute(result.output))throw new Error('Chrome-pad en outputmap moeten absoluut zijn.');
  return {baseURL:base.origin,chrome:result.chrome,output:result.output};
}

// Installed before navigation. Only timings/numbers and the LCP element tag are
// retained. CLS is the largest session window (<1 s gap, <5 s duration), ignoring
// hadRecentInput. Summing all shifts would incorrectly report the old metric.
function installObservers() {
  performance.setResourceTimingBufferSize(2000);
  const state={supported:[...PerformanceObserver.supportedEntryTypes],lcp:null,shifts:[],paint:{},observers:[]};
  const observe=(type,receive)=>{
    if(!state.supported.includes(type))return;
    const observer=new PerformanceObserver(list=>receive(list.getEntries()));
    observer.observe({type,buffered:true});state.observers.push({type,observer,receive});
  };
  observe('largest-contentful-paint',entries=>entries.forEach(entry=>{
    state.lcp={startTime:entry.startTime,renderTime:entry.renderTime,loadTime:entry.loadTime,
      size:entry.size,tag:entry.element?.tagName?.toLowerCase()||null,url:entry.url||null};
  }));
  observe('layout-shift',entries=>entries.forEach(entry=>{
    if(!entry.hadRecentInput)state.shifts.push({at:entry.startTime,value:entry.value});
  }));
  observe('paint',entries=>entries.forEach(entry=>{state.paint[entry.name]=entry.startTime;}));
  state.snapshot=(stopLcp=false)=>{
    state.observers.forEach(item=>{item.receive(item.observer.takeRecords());if(stopLcp&&item.type==='largest-contentful-paint')item.observer.disconnect();});
    let start=0,last=0,windowValue=0,maxWindow=0;
    for(const shift of state.shifts){
      if(windowValue>0&&shift.at-last<1000&&shift.at-start<5000)windowValue+=shift.value;
      else {start=shift.at;windowValue=shift.value;}
      last=shift.at;maxWindow=Math.max(maxWindow,windowValue);
    }
    const nav=performance.getEntriesByType('navigation')[0];
    return {observedUntilMs:performance.now(),visibility:document.visibilityState,supported:state.supported,
      lcp:state.lcp,cls:maxWindow,layoutShiftCount:state.shifts.length,paint:state.paint,
      navigation:nav?{ttfbMs:nav.responseStart,domContentLoadedMs:nav.domContentLoadedEventEnd,
        loadMs:nav.loadEventEnd,redirectMs:nav.redirectEnd-nav.redirectStart,
        transferSize:nav.transferSize,encodedBodySize:nav.encodedBodySize,decodedBodySize:nav.decodedBodySize}:null,
      resources:performance.getEntriesByType('resource').map(e=>({url:e.name,type:e.initiatorType,
        startTime:e.startTime,duration:e.duration,transferSize:e.transferSize,
        encodedBodySize:e.encodedBodySize,decodedBodySize:e.decodedBodySize,protocol:e.nextHopProtocol})),
      environment:{userAgent:navigator.userAgent,viewport:{width:innerWidth,height:innerHeight},
        deviceScaleFactor:devicePixelRatio,touchPoints:navigator.maxTouchPoints,
        connection:navigator.connection?{effectiveType:navigator.connection.effectiveType,
          downlink:navigator.connection.downlink,rtt:navigator.connection.rtt}:null}};
  };
  window.__cwsWebsiteLab=state;
}

function watchNetwork(cdp) {
  const requests=new Map(),redirects=[];
  cdp.on('Network.requestWillBeSent',event=>{
    if(event.redirectResponse)redirects.push({url:safeUrl(event.redirectResponse.url),
      status:event.redirectResponse.status,bytes:event.redirectResponse.encodedDataLength||0});
    requests.set(event.requestId,{url:safeUrl(event.request.url),type:event.type||'Other',status:null,
      bytes:0,complete:false,failed:false,fromCache:false,fromServiceWorker:false});
  });
  cdp.on('Network.responseReceived',event=>{
    const item=requests.get(event.requestId);if(!item)return;
    Object.assign(item,{status:event.response.status,protocol:event.response.protocol,
      fromCache:Boolean(event.response.fromDiskCache||event.response.fromPrefetchCache),
      fromServiceWorker:Boolean(event.response.fromServiceWorker)});
  });
  cdp.on('Network.loadingFinished',event=>{
    const item=requests.get(event.requestId);if(item)Object.assign(item,{bytes:event.encodedDataLength,complete:true});
  });
  cdp.on('Network.loadingFailed',event=>{const item=requests.get(event.requestId);if(item)item.failed=true;});
  return ()=>{
    const entries=[...requests.values()].map(item=>({...item})),byType={};
    for(const item of entries){const bucket=byType[item.type]??={requests:0,bytes:0};bucket.requests++;bucket.bytes+=item.bytes;}
    return {requestCount:entries.length,completedCount:entries.filter(item=>item.complete).length,
      incompleteCount:entries.filter(item=>!item.complete&&!item.failed).length,
      bytes:entries.reduce((sum,item)=>sum+item.bytes,0)+redirects.reduce((sum,item)=>sum+item.bytes,0),
      byType,requests:entries,redirects:[...redirects]};
  };
}

function sanitizeTiming(timing) {
  if(timing.lcp?.url)timing.lcp.url=safeUrl(timing.lcp.url);
  timing.resources.forEach(resource=>{resource.url=safeUrl(resource.url);});
  return timing;
}
async function imageAudit(page) {
  // This phase starts AFTER initial-viewport LCP/CLS are frozen. It deliberately
  // scrolls to exercise lazy images and reports its network/CLS totals separately.
  // Scrolling alone never reveals the full-size image inside the closed dialog.
  // Open the same-origin planning preview and verify its actual download, keeping
  // the existing image and network checks in force even after it closes.
  const preview=page.locator('a[data-screen-link][href^="/assets/website/planning-gantt-"]');
  if(await preview.count()){
    const dialog=page.locator('dialog.screen-dialog');
    await preview.press('Enter');
    await dialog.waitFor({state:'visible'});
    await page.waitForFunction(()=>{
      const image=document.querySelector('dialog.screen-dialog[open] img');
      return image?.complete && image.naturalWidth>0;
    },null,{timeout:15000});
    await page.keyboard.press('Escape');
    await dialog.waitFor({state:'hidden'});
  }
  let reachedEnd=false;
  for(let step=0;step<80;step++){
    reachedEnd=await page.evaluate(()=>scrollY+innerHeight>=document.documentElement.scrollHeight-2);
    if(reachedEnd)break;
    await page.evaluate(()=>scrollBy({top:innerHeight*.8,behavior:'instant'}));
    await page.waitForTimeout(150);
  }
  let imageWaitTimedOut=false;
  try {await page.waitForFunction(()=>[...document.images].every(img=>img.complete&&img.naturalWidth>0),null,{timeout:15000});}
  catch {imageWaitTimedOut=true;}
  const images=await page.evaluate(()=>[...document.images].map(img=>({url:img.currentSrc||img.src,
    complete:img.complete,naturalWidth:img.naturalWidth,naturalHeight:img.naturalHeight,
    loading:img.loading,renderedWidth:img.getBoundingClientRect().width})));
  images.forEach(img=>{img.url=safeUrl(img.url);});
  return {reachedEnd,imageWaitTimedOut,images,complete:reachedEnd&&!imageWaitTimedOut&&images.every(img=>img.complete&&img.naturalWidth>0)};
}

async function measure(config,profile,route,run) {
  const result={profile:profile.name,route:route.path,run,startedAt:new Date().toISOString(),ok:false,
    consoleErrors:[],pageErrors:[],requestFailures:[]};
  let browser,phase='launch';
  try {
    // A separate browser per run avoids reusing browser HTTP/font caches. OS DNS,
    // network/CDN caches and host load are not cleared and remain an explicit limit.
    browser=await chromium.launch({executablePath:config.chrome,headless:true});result.browserVersion=browser.version();
    const context=await browser.newContext({viewport:profile.viewport,deviceScaleFactor:profile.deviceScaleFactor,
      isMobile:profile.isMobile,hasTouch:profile.hasTouch,locale:'nl-NL',timezoneId:'Europe/Amsterdam',
      colorScheme:'light',reducedMotion:'no-preference',serviceWorkers:'block'});
    const page=await context.newPage();page.setDefaultTimeout(15000);
    page.on('console',message=>{if(message.type()==='error')result.consoleErrors.push({
      fingerprint:fingerprint(message.text()),source:safeUrl(message.location().url||'')});});
    page.on('pageerror',error=>result.pageErrors.push({name:error.name,fingerprint:fingerprint(error.message)}));
    page.on('requestfailed',request=>result.requestFailures.push({url:safeUrl(request.url()),
      fingerprint:fingerprint(request.failure()?.errorText||'unknown')}));
    const cdp=await context.newCDPSession(page);await cdp.send('Network.enable');
    const networkSnapshot=watchNetwork(cdp);phase='apply-conditions';
    await cdp.send('Network.setCacheDisabled',{cacheDisabled:true});
    await cdp.send('Network.setBypassServiceWorker',{bypass:true});
    await cdp.send('Emulation.setCPUThrottlingRate',{rate:profile.cpuSlowdown});
    const {offline,...network}=profile.network;
    await cdp.send('Network.emulateNetworkConditionsByRule',{offline,matchedNetworkConditions:[{urlPattern:'',...network}]});
    await cdp.send('Network.overrideNetworkState',profile.network);
    result.conditionsApplied=true;
    await page.addInitScript(installObservers);phase='navigate';
    const url=new URL(route.path,config.baseURL).href;
    const response=await page.goto(url,{waitUntil:'load',timeout:TIMEOUT_MS});
    result.status=response?.status()??null;result.finalURL=safeUrl(page.url());
    if(result.status!==200||page.url()!==url)throw new Error('Public route failed or redirected; no sign-in/bypass is attempted.');
    await page.locator(route.marker).first().waitFor({state:'visible'});
    phase='initial-observation';
    await page.waitForFunction(()=>document.fonts.status==='loaded',null,{timeout:15000});
    await page.waitForTimeout(OBSERVATION_AFTER_LOAD_MS);
    result.initial=sanitizeTiming(await page.evaluate(()=>window.__cwsWebsiteLab.snapshot(true)));
    result.initialNetwork=networkSnapshot();
    phase='image-audit';result.imageAudit=await imageAudit(page);
    result.afterImageAudit=sanitizeTiming(await page.evaluate(()=>window.__cwsWebsiteLab.snapshot()));
    result.fullPageNetwork=networkSnapshot();
    result.httpErrors=result.fullPageNetwork.requests.filter(item=>item.status>=400);
    result.ok=result.initial.supported.includes('layout-shift')&&result.initial.supported.includes('largest-contentful-paint')&&
      Number.isFinite(result.initial.lcp?.startTime)&&result.initial.visibility==='visible'&&result.imageAudit.complete&&
      !result.consoleErrors.length&&!result.pageErrors.length&&!result.requestFailures.length&&!result.httpErrors.length&&
      result.fullPageNetwork.incompleteCount===0;
  } catch(error) {
    // Avoid persisting page text, query strings, account identifiers or token-like
    // messages. Reproduce the failed phase interactively if diagnosis is needed.
    result.failure={phase,name:error.name,fingerprint:fingerprint(error.message)};
  } finally {if(browser)await browser.close();}
  result.finishedAt=new Date().toISOString();return result;
}

function spread(values) {
  const sorted=values.filter(Number.isFinite).sort((a,b)=>a-b);
  if(!sorted.length)return {n:0,min:null,median:null,max:null};
  const middle=Math.floor(sorted.length/2),median=sorted.length%2?sorted[middle]:(sorted[middle-1]+sorted[middle])/2;
  return {n:sorted.length,min:numeric(sorted[0],4),median:numeric(median,4),max:numeric(sorted.at(-1),4)};
}
function summarize(results) {
  return PROFILES.flatMap(profile=>ROUTES.map(route=>{
    const rows=results.filter(item=>item.profile===profile.name&&item.route===route.path),valid=rows.filter(item=>item.ok);
    return {profile:profile.name,route:route.path,validRuns:valid.length,totalRuns:rows.length,
      lcpMs:spread(valid.map(item=>item.initial.lcp.startTime)),cls:spread(valid.map(item=>item.initial.cls)),
      ttfbMs:spread(valid.map(item=>item.initial.navigation?.ttfbMs)),
      initialBytes:spread(valid.map(item=>item.initialNetwork.bytes)),fullPageBytes:spread(valid.map(item=>item.fullPageNetwork.bytes))};
  }));
}
function markdown(report) {
  const lines=['# CWS website — labobservaties','',`Start: ${report.startedAt}. Origin: ${report.baseURL}.`,
    '', '**Geen Lighthouse-score, veldpercentiel of INP-meting.** Dit zijn drie afzonderlijke browserproeven per route/profiel. Alleen geldige runs tellen mee voor de mediaan en spreiding.',
    '', '## Omstandigheden','', '| Profiel | Viewport / DPR | CPU-vertraging | Netwerk: vertraging / download / upload |', '| --- | --- | --- | --- |'];
  for(const p of PROFILES)lines.push(`| ${p.name} | ${p.viewport.width} × ${p.viewport.height} / ${p.deviceScaleFactor} | ${p.cpuSlowdown}× t.o.v. host | ${p.network.latency} ms / ${p.network.downloadThroughput} B/s / ${p.network.uploadThroughput} B/s |`);
  lines.push('',`Headless Chromium, expliciet executable: ${report.chrome}. Browserversies: ${[...new Set(report.results.map(r=>r.browserVersion).filter(Boolean))].join(', ')||'geen geslaagde start'}.`,
    '', 'Iedere run krijgt een nieuwe browser en context, uitgeschakelde HTTP-cache, geblokkeerde serviceworkers, nl-NL, Europe/Amsterdam, lichte kleurstand en normale beweging. Mobiel is viewport/touch-emulatie; de werkelijke browser-UA staat per run in JSON. OS/DNS/CDN-caches en de werkelijke host-/netwerklast blijven buiten de controle.',
    '', `LCP is de laatste gemeten kandidaat vóór interactie. De eerste snapshot volgt na load, geladen fonts en ${OBSERVATION_AFTER_LOAD_MS} ms observatie. CLS gebruikt de grootste sessiewindow van maximaal vijf seconden, met minder dan één seconde tussen shifts en zonder recente input. De latere scrollcontrole voor lazy images heeft aparte bytes en CLS; zij verandert de eerste meting niet.`,
    '', '## Mediaan van geldige runs','', '| Profiel | Route | Geldig | LCP ms (min–max) | CLS (min–max) | TTFB ms | Eerste bytes | Volledige pagina bytes |', '| --- | --- | --- | --- | --- | --- | --- | --- |');
  const range=v=>v.n?`${v.median} (${v.min}–${v.max})`:'—';
  for(const s of report.summary)lines.push(`| ${s.profile} | ${s.route} | ${s.validRuns}/${s.totalRuns} | ${range(s.lcpMs)} | ${range(s.cls)} | ${s.ttfbMs.median??'—'} | ${s.initialBytes.median??'—'} | ${s.fullPageBytes.median??'—'} |`);
  lines.push('', '## Afzonderlijke runs','', '| Profiel | Route | Run | Controle | LCP ms | CLS | Console / page errors | Beelden compleet |', '| --- | --- | --- | --- | --- | --- | --- | --- |');
  for(const r of report.results)lines.push(`| ${r.profile} | ${r.route} | ${r.run} | ${r.ok?'OK':`ONGELDIG (${r.failure?.phase||'health-check'})`} | ${numeric(r.initial?.lcp?.startTime)??'—'} | ${numeric(r.initial?.cls,4)??'—'} | ${r.consoleErrors.length} / ${r.pageErrors.length} | ${r.imageAudit?.complete?'ja':'nee/onbekend'} |`);
  lines.push('', '## Interpretatie','', 'Bytes uit CDP zijn ontvangen netwerkbytes per voltooid request, met redirects afzonderlijk meegeteld. Resource/Navigation Timing vermeldt daarnaast transfer-, encoded- en decoded-bodygroottes. Cross-origin timingvelden kunnen zonder Timing-Allow-Origin nul zijn; nul betekent daarom niet automatisch dat een bron niets kostte.',
    '', 'Deze gecontroleerde laadproeven dekken geen volledige gebruikssessie. INP is niet gemeten. R04-veldcriteria moeten afzonderlijk op echte bezoeken en per apparaatgroep worden beoordeeld. Een lage labmediaan bewijst geen veld-p75 of zoekmachine-indexering.',
    '', 'Geen cookies, storageState, screenshots, HTML, formulieren of klantgegevens zijn geëxporteerd. De JSON bevat openbare URL-paden zonder query/fragment en foutvingerafdrukken in plaats van ruwe console-inhoud. Het script uploadt of publiceert niets.',
    '', 'Bronnen: [LCP](https://web.dev/articles/lcp), [CLS](https://web.dev/articles/cls), [CDP Network](https://chromedevtools.github.io/devtools-protocol/tot/Network/), [CDP Emulation](https://chromedevtools.github.io/devtools-protocol/tot/Emulation/).','');
  return lines.join('\n');
}

export async function main(argv=process.argv.slice(2)) {
  const config=options(argv);
  if(config.help){console.log('node scripts/review-website-lab.mjs --base-url=https://PUBLIC-HOST --chrome=/absolute/chrome --output=/absolute/results\n18 cold-browser lab runs; no build, login, screenshots or publication.');return;}
  if(!(await stat(config.chrome)).isFile())throw new Error('Chrome-pad is geen uitvoerbaar bestand.');
  await mkdir(config.output,{recursive:true});
  const stamp=new Date().toISOString().replaceAll(':','-'),jsonFile=path.join(config.output,`website-lab-${stamp}.json`),mdFile=path.join(config.output,`website-lab-${stamp}.md`);
  const report={kind:'controlled-lab-observations',startedAt:new Date().toISOString(),baseURL:config.baseURL,chrome:config.chrome,
    host:{platform:platform(),release:release(),arch:arch(),cpuModel:cpus()[0]?.model,logicalCpus:cpus().length,node:process.version},
    runsPerRouteAndProfile:RUNS,observationAfterLoadMs:OBSERVATION_AFTER_LOAD_MS,profiles:PROFILES,results:[],summary:[]};
  // Reserve unique files; never overwrite another run if timestamps collide.
  await writeFile(jsonFile,JSON.stringify(report,null,2)+'\n',{flag:'wx'});
  await writeFile(mdFile,markdown(report),{flag:'wx'});
  // Alternate profiles within each repetition to reduce order/host-time bias.
  for(let run=1;run<=RUNS;run++)for(const profile of PROFILES)for(const route of ROUTES){
    console.log(`[lab] ${profile.name} ${route.path} run ${run}/${RUNS}`);
    const result=await measure(config,profile,route,run);report.results.push(result);report.summary=summarize(report.results);
    report.finishedAt=new Date().toISOString();
    await writeFile(jsonFile,JSON.stringify(report,null,2)+'\n');await writeFile(mdFile,markdown(report));
    console.log(`[lab] ${result.ok?'OK':'INVALID'} LCP=${numeric(result.initial?.lcp?.startTime)??'n/a'}ms CLS=${numeric(result.initial?.cls,4)??'n/a'}`);
  }
  console.log(`[lab] Saved ${jsonFile}\n[lab] Saved ${mdFile}`);
  if(report.results.some(result=>!result.ok))process.exitCode=1;
}
if(process.argv[1]&&pathToFileURL(path.resolve(process.argv[1])).href===import.meta.url){
  main().catch(error=>{console.error('[lab] '+error.message);process.exitCode=2;});
}
