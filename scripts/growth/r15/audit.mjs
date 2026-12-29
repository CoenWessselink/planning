// Run from the repository root after build:website. No account or network is needed.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createServer} from 'node:http';
import path from 'node:path';
import {chromium} from 'playwright';

const out=fs.realpathSync('dist-website');
const fixtures=JSON.parse(fs.readFileSync('scripts/growth/r15/projects.json','utf8'));
assert.deepEqual(fixtures.map(p=>p.tasks.length),[30,40,50,35,30,30,35,30,25,25]);
assert.equal(new Set(fixtures.map(p=>p.id)).size,10);
const types={'.html':'text/html; charset=utf-8','.css':'text/css','.js':'application/javascript','.mjs':'application/javascript','.pdf':'application/pdf','.woff2':'font/woff2','.woff':'font/woff','.svg':'image/svg+xml','.json':'application/json','.webp':'image/webp','.jpg':'image/jpeg','.png':'image/png','.mp4':'video/mp4','.ico':'image/x-icon'};
const server=createServer((req,res)=>{
  try{
    const uri=new URL(req.url,'http://127.0.0.1');
    const file=path.resolve(out,'.'+decodeURIComponent(uri.pathname),uri.pathname.endsWith('/')?'index.html':'');
    if(req.method!=='GET'||!file.startsWith(out+path.sep)||!fs.realpathSync(file).startsWith(out+path.sep)||!fs.statSync(file).isFile())throw Error('missing');
    res.setHeader('content-type',types[path.extname(file)]||'application/octet-stream');
    if(path.extname(file)==='.html'){
      // Scope the consent check to this loopback origin and a dummy tag.
      // No built file is changed and every request to an external host is aborted.
      const source=fs.readFileSync(file,'utf8').replaceAll('https://www.cws-planning.com',origin)
        .replace(/("measurementId"\s*:\s*)"[^"]+"/g,'$1"G-TESTONLY15"');
      res.end(source);return;
    }
    const stream=fs.createReadStream(file);
    stream.on('error',()=>res.destroy());
    res.on('close',()=>stream.destroy());
    stream.pipe(res);
  }catch{res.writeHead(404);res.end();}
});
const browser=await chromium.launch(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{});
const jsErrors=[],badAssets=[],writes=[];
const counts={workflows:0,pdfLinks:0,pdfDownloads:0,roundTrips:0,templates:0,consent:0};
let origin;
async function session(width){
  const ctx=await browser.newContext({viewport:{width,height:width===375?844:920},reducedMotion:'reduce',acceptDownloads:true,serviceWorkers:'block'});
  await ctx.route('**/*',r=>{
    const req=r.request(),url=new URL(req.url());
    if(req.method()!=='GET'){writes.push(url.pathname);return r.abort();}
    if(url.origin!==origin)return r.abort();
    return r.continue();
  });
  const page=await ctx.newPage();
  page.setDefaultTimeout(7500);
  page.on('pageerror',e=>jsErrors.push([width,page.url(),e.message]));
  page.on('response',r=>{if(r.status()>=400&&r.url().startsWith(origin+'/assets/website/r15/'))badAssets.push([r.status(),r.url()]);});
  return {page,ctx};
}

async function start(page,base,allow=false){
  const response=await page.goto(origin+base,{waitUntil:'domcontentloaded'});
  assert.equal(response.status(),200);
  await page.waitForSelector('#bouwplanning.b15-ready .b15-gantt');
  const consent=page.locator(allow?'[data-analytics-accept]':'[data-analytics-decline]');
  await consent.first().click();
  await page.evaluate(()=>document.fonts.ready);
  assert.equal(await page.locator('h1').count(),1);
  assert.equal(await page.locator('#bouwplanning select[data-project] option').count(),10);
}
const scope='.b15:not(dialog)';
const button=(page,action)=>page.locator(scope+' [data-do="'+action+'"]');
const click=(page,act)=>button(page,act).click();
const dialog=page=>page.locator('dialog.b15-modal[open]');
const close=page=>dialog(page).locator('footer [data-do="cancel"]').click();
const submit=page=>dialog(page).locator('button[type=submit]').click();
const select=page=>page.locator(scope+' select[data-project]');
const events=page=>page.evaluate(()=>(window.dataLayer||[]).filter(e=>e[0]==='event').map(e=>e[1]));
async function checkFit(page,label){
  const dimensions=await page.evaluate(()=>({width:innerWidth,body:document.documentElement.scrollWidth}));
  assert(dimensions.body<=dimensions.width+2,label+' '+JSON.stringify(dimensions));
}
async function download(page,trigger){
  const [file]=await Promise.all([page.waitForEvent('download'),trigger()]);
  assert.equal(await file.failure(),null);
  const bytes=fs.readFileSync(await file.path());
  const name=file.suggestedFilename();
  await file.delete();
  return {bytes,name};
}
async function checkPDF(page,sample,lang){
  await click(page,'pdf');
  const modal=dialog(page);
  await modal.locator('a[download][data-preview="board"]').waitFor({timeout:15000});
  for(const key of ['gantt','capacity','board']){
    const anchor=modal.locator('a[data-preview="'+key+'"][target="_blank"]');
    const save=modal.locator('a[data-preview="'+key+'"][download]');
    const uri=await anchor.getAttribute('href');
    assert(uri.startsWith('blob:'+origin+'/'),key+' must be generated locally');
    assert.equal(uri,await save.getAttribute('href'));
    const proof=await anchor.evaluate(async node=>{
      const response=await fetch(node.href),blob=await response.blob();
      const raw=await blob.slice(0,12).text(),tail=await blob.slice(-48).text();
      return blob.type==='application/pdf'&&blob.size>2500&&raw.startsWith('%PDF-')&&tail.includes('%%EOF');
    });
    assert(proof,'invalid PDF '+key);
    counts.pdfLinks++;
    if(sample.id==='housing'){
      const {bytes,name}=await download(page,()=>save.click());
      assert.equal(name,'CWS-'+sample.id+'-'+key+'-'+lang+'.pdf');
      assert.equal(bytes.subarray(0,5).toString(),'%PDF-');
      counts.pdfDownloads++;
    }
  }
  await close(page);
}
async function roundTrip(page,sample,lang,hours,marker,rows){
  const {name,bytes}=await download(page,()=>click(page,'xlsx'));
  assert.equal(name,'CWS-'+sample.id+'-'+lang+'.xlsx');
  assert.equal(bytes.subarray(0,4).toString('hex'),'504b0304');
  await click(page,'import');
  const modal=dialog(page);
  const file=modal.locator('input[data-file]');
  await file.setInputFiles({name,mimeType:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',buffer:bytes});
  await page.waitForFunction(()=>{
    const msg=document.querySelector('dialog[open] [data-preview-import]')?.textContent?.trim();
    return msg&&msg!=='…';
  },null,{timeout:15000});
  const preview=await modal.locator('[data-preview-import]').innerText();
  assert(preview.includes(String(hours))&&preview.includes(marker),'import preview '+preview);
  assert(await modal.locator('button[type=submit]').isEnabled(),preview);
  await submit(page);
  assert.equal(await select(page).inputValue(),'local');
  assert.equal(await page.locator('.b15-gantt .b15-bar').count(),sample.tasks.length);
  assert.deepEqual(await ganttRows(page),rows,'round-trip changed the tasks, dates, crews or weekly hours');
  assert(await page.locator('.b15-gap.b15-ok').isVisible(),'lost the capacity adjustment on import');
  counts.roundTrips++;
}
const ganttRows=page=>page.locator('.b15-gantt li').evaluateAll(elements=>elements.map(el=>[
  el.querySelector('.b15-task').getAttribute('aria-label'),
  el.querySelector('.b15-team').textContent,
  el.querySelector('.b15-bar').style.gridColumn
]));
async function scenario(page,width,lang,index,sample){
  const n=sample.tasks.length,id=sample.id,label=[width,lang,id].join('/');
  await select(page).selectOption(id);
  assert.equal(await page.locator('#r15-heading').textContent(),sample.project[index]);
  assert.equal(await page.locator('.b15-gantt li').count(),n);
  assert.equal(await page.locator('.b15-task').first().getAttribute('data-task'),'0');
  const hours=sample.tasks.reduce((s,t)=>s+t.hours*(1+t.last-t.first),0);
  const title=page.locator('.b15-top p');
  const digits=async()=>[...(await title.textContent()).replace(/[.,]/g,'').matchAll(/\d+/g)].map(m=>Number(m[0]));
  assert.deepEqual(await digits(),[n,sample.crews.length,sample.weeks,hours]);
  assert.match(await page.locator('.b15-gap b').innerText(),/40/);
  const link=page.locator(scope+' .b15-bottom [data-trial-link]');
  const trial=new URL(await link.getAttribute('href'),origin);
  const next=new URL(trial.searchParams.get('next'),origin);
  assert.equal(next.searchParams.get('lang'),lang);
  assert.equal(next.searchParams.get('sector'),sample.sector);
  assert.equal(next.searchParams.get('trial'),'1');
  await checkFit(page,label+' gantt');
  const original=await ganttRows(page);
  assert.equal(original.length,n);
  assert(original.every(([name,crew],i)=>name.startsWith(sample.tasks[i].name[index])&&crew===sample.crews[sample.tasks[i].crew].name[index]));
  const dims=await page.locator('.b15-content').evaluate(box=>[box.clientHeight,box.scrollHeight]);
  assert(dims[0]>100&&dims[0]<1000,label+' scroll area '+dims);
  if(n===50){
    assert(dims[1]>dims[0],label+' expected an internal scroll area');
    const end=page.locator('.b15-gantt [data-task="49"]');
    await end.scrollIntoViewIfNeeded();
    assert(await end.isVisible());
    await page.locator('.b15-content').evaluate(box=>box.scrollTop=0);
  }
  await click(page,'capacity');
  assert.equal(await page.locator('.b15-cap td.b15-neg').count(),1);
  assert.equal((await page.locator('.b15-cap td.b15-neg').first().textContent()).replace('−','-'),'-40');
  await checkFit(page,label+' capacity');
  await click(page,'solve');
  assert.match(await dialog(page).innerText(),/40/);
  await submit(page);
  assert.equal(await page.locator('.b15-cap td.b15-neg').count(),0);
  assert(await page.locator('.b15-gap.b15-ok').isVisible());
  assert.equal((await digits()).at(-1),hours);
  await click(page,'compare');
  assert.match(await page.locator('.b15-window > .b15-diff').innerText(),/→/);
  await click(page,'undo');
  assert.equal(await page.locator('.b15-cap td.b15-neg').count(),1);
  await click(page,'board');
  assert.equal(await page.locator('.b15-board thead th').count(),7);
  assert.equal(await page.locator('.b15-board tbody tr').count(),sample.crews.length);
  // A capacity proposal focuses the board on the overloaded week.
  for(let i=0;i<Math.ceil(sample.weeks/6)&&await button(page,'prev').isEnabled();i++)await click(page,'prev');
  assert(await button(page,'prev').isDisabled());
  await click(page,'next');
  assert.match(await page.locator('.b15-six b').textContent(),/^W7 /);
  await click(page,'prev');
  assert.match(await page.locator('.b15-six b').textContent(),/^W1 /);
  await checkFit(page,label+' board');
  await click(page,'wide');
  assert(await page.locator('body > .b15-wide').isVisible());
  assert.equal(await button(page,'wide').getAttribute('aria-pressed'),'true');
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('.b15-wide').count(),0);
  assert.equal(await page.locator('[data-b15-inert]').count(),0);
  assert.equal(await button(page,'wide').getAttribute('aria-pressed'),'false');
  await click(page,'gantt');
  if(id==='housing'){
    await page.locator('.b15-task[data-task="0"]').click();
    await dialog(page).locator('[name=first]').fill('2');
    await submit(page);
    const later=await ganttRows(page);
    assert.notEqual(later[0][2],original[0][2]);
    assert.notEqual(later[3][2],original[3][2],'dependent task should move with its predecessor');
    await click(page,'undo');
    assert.deepEqual(await ganttRows(page),original);
    await click(page,'use');
    await dialog(page).locator('[data-monday]').fill('2027-01-04');
    const template=await download(page,()=>dialog(page).locator('[data-do="template-file"]').click());
    assert.match(template.name,/\.xlsx$/);
    assert.equal(template.bytes.subarray(0,4).toString('hex'),'504b0304');
    await close(page);
    counts.templates++;
  }
  const marker='CWS 15 & '+id+' <A>';
  await click(page,'edit');
  await dialog(page).locator('[name=name]').fill(marker);
  await submit(page);
  assert((await ganttRows(page))[0][0].startsWith(marker));
  await click(page,'solve');
  await submit(page);
  await click(page,'gantt');
  const before=await ganttRows(page);
  assert.notDeepEqual(before,original);
  await checkPDF(page,sample,lang);
  await roundTrip(page,sample,lang,hours,marker,before);
  await checkFit(page,label+' import');
  counts.workflows++;
}

async function matrix(width){
  for(const [index,lang] of ['nl','en','de'].entries()){
    const {ctx,page}=await session(width);
    const base=index?'/'+lang+'/':'/';
    let current='homepage';
    try{
      await start(page,base);
      for(const sample of fixtures){
        current=sample.id;
        await scenario(page,width,lang,index,sample);
      }
      current='deep link';
      await page.goto(origin+base+'#bouwplanning?project=steel');
      await page.waitForFunction(()=>document.querySelector('.b15 select[data-project]')?.value==='steel');
      assert.equal(await page.locator('.b15-gantt li').count(),35);
      assert(!(await events(page)).some(v=>v?.startsWith('example_')),'example events recorded despite opt-out');
      console.log('PASS',width,lang,'10 projects, workbook round trips and previews');
    }catch(error){
      console.error('FAILED',width,lang,current,await page.locator('.b15-modal[open] [role=alert], .b15-modal[open] [data-preview-import]').allTextContents().catch(()=>[]));
      throw error;
    }finally{await ctx.close();}
  }
}
async function consentProbe(){
  const {page,ctx}=await session(1366);
  try{
    await start(page,'/',true);
    await click(page,'capacity');
    await download(page,()=>click(page,'xlsx'));
    const names=await events(page);
    for(const name of ['example_view','example_excel'])assert(names.includes(name),name+' missing after test consent: '+JSON.stringify(names));
    counts.consent++;
  }finally{await ctx.close();}
}
try{
  await new Promise((ok,fail)=>server.once('error',fail).listen(0,'127.0.0.1',ok));
  origin='http://127.0.0.1:'+server.address().port;
  const checks=await Promise.allSettled([matrix(375),matrix(1366),consentProbe()]);
  const failures=checks.filter(check=>check.status==='rejected').map(check=>check.reason);
  if(failures.length)throw new AggregateError(failures,'R15 website failures');
  assert.deepEqual(jsErrors,[]);
  assert.deepEqual(badAssets,[]);
  assert.deepEqual(writes,[]);
  assert.deepEqual(counts,{workflows:60,pdfLinks:180,pdfDownloads:18,roundTrips:60,templates:6,consent:1});
  console.log('PASS R15 website',JSON.stringify(counts));
}finally{
  await browser.close();
  server.close();
}
