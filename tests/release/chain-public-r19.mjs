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
  const href=await page.locator('.cp-teaser a').getAttribute('href');
  assert.ok(href.startsWith(dir+'functies/'));
  await page.goto(base+href);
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
