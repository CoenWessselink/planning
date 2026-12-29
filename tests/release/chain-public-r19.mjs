import {spawn} from 'node:child_process';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
const port=process.env.CWS_PUBLIC_TEST_PORT||18797;
const server=spawn(process.execPath,['scripts/serve.mjs','--root=dist-website','--port='+port],{stdio:['ignore','pipe','inherit']});
const base='http://127.0.0.1:'+port,errors=[];
let browser;
try{
 await new Promise((ok,fail)=>{server.once('exit',()=>fail(Error('Server stopped')));server.stdout.once('data',ok);});
 browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{})});
 for(const lang of ['nl','en','de']){
  const page=await browser.newPage({viewport:{width:1366,height:850}});
  page.setDefaultTimeout(7500);
  page.on('pageerror',err=>errors.push(err.message));
  await page.route('**/*',r=>{
   if(r.request().method()!=='GET')errors.push(r.request().method());
   return r.request().url().startsWith(base+'/')?r.continue():r.abort();
  });
  const dir=lang==='nl'?'/':'/'+lang+'/';
  await page.goto(base+dir,{waitUntil:'domcontentloaded'});
  for(const width of [320,1366]){
   await page.setViewportSize({width,height:850});
   const lead=page.locator('.hx-hero .hero-copy .lead');
   assert.ok(await lead.isVisible());
   assert.match(await lead.innerText(),/gratis per taak|each task for free|kostenlos pro Vorgang/);
  }
  const promo=page.locator('.cp-teaser.cp-goal');
  assert.match(await promo.innerText(),/ter wereld|in the world|der Welt/);
  const href=await promo.locator('a[href$="#partner-demo"]').getAttribute('href');
  const guide=await promo.locator('a.cp-more').getAttribute('href');
  assert.ok(href.startsWith(dir+'functies/'));
  assert.ok(guide.startsWith(dir+'functies/'));
  const films=new URL(await promo.locator('a.cp-films').getAttribute('href'),base);
  assert.equal(films.pathname,dir+'demo/');
  assert.equal(films.hash,'#video');
  await page.goto(films.href,{waitUntil:'domcontentloaded'});
  assert.equal(await page.locator('#video').count(),1);
  assert.equal(await page.locator('#planning-delen').count(),1);
  await page.goto(base+guide);
  // The home language helper can add ?lang= to an already localized URL.
  const destination=new URL(href,base);
  const target=await page.locator('.cp-teaser a[href$="#partner-demo"]').first().getAttribute('href');
  assert.equal(new URL(target,base).pathname,destination.pathname);
  assert.equal(new URL(target,base).hash,'#partner-demo');
  await page.goto(base+href);
  const video=new URL(await page.locator('#partner-demo a[href$="#planning-delen"]').getAttribute('href'),base);
  assert.equal(video.pathname,dir+'demo/');
  assert.equal(await page.locator('h1').count(),1);
  assert.equal(await page.locator('link[rel=canonical]').getAttribute('href'),'https://www.cws-planning.com'+new URL(href,base).pathname);
  assert.equal(await page.locator('link[hreflang]').count()>=4,true);
  await page.evaluate(()=>{
   window.demoEvents=[];
   document.addEventListener('cws:marketing-event',e=>{if(e.detail.event==='demo_intent')window.demoEvents.push(e.detail);});
  });
  const demo=page.locator('#partner-demo');
  const get=attribute=>demo.locator('[data-'+attribute+']');
  const activate=async button=>get(button).click();
  for(const width of [1366,320]){
   await page.setViewportSize({width,height:850});
   await activate('choice="1"');await activate('offer');
   await get('owner').waitFor();
   assert.match(await demo.innerText(),/Sam de Boer/);
   assert.ok(await demo.evaluate(el=>el.scrollWidth<=el.clientWidth+1&&el.getBoundingClientRect().right<=innerWidth+2));
   await activate('agree');
   assert.match(await demo.locator('output').innerText(),/11/);
   await activate('reset');await activate('choice="1"');await activate('offer');await activate('refuse');
   assert.match(await demo.innerText(),/6 – 17/);
   await activate('reset');await activate('choice="0"');assert.match(await demo.locator('output').innerText(),/7/);
   await activate('reset');await activate('choice="2"');assert.match(await demo.locator('output').innerText(),/Sam/);
   await activate('reset');
   console.log(lang,width,'OK');
  }
  assert.deepEqual(await page.evaluate(()=>window.demoEvents),[{event:'demo_intent',version:1,source:'landing',language:lang,project:'hall',view:'gantt'}]);
  await page.close();
 }
 assert.deepEqual(errors,[]);
}finally{await browser?.close();server.kill();}
