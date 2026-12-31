// Run on an indexable local website build. No external traffic or account needed.
import assert from 'node:assert/strict';
import {existsSync, readFileSync} from 'node:fs';
import {createServer} from 'node:http';
import {extname, join, resolve, sep} from 'node:path';
import {chromium,webkit} from 'playwright';
import {publicLanding} from '../../../functions/api/_organic.js';

const out=resolve('dist-website');
const file=route=>join(out,route,route.endsWith('/')?'index.html':'');
const read=route=>readFileSync(file(route),'utf8');
const origin='https://www.cws-planning.com';
const urls=[...read('/sitemap.xml').matchAll(/<loc>(.*?)<\/loc>/g)].map(m=>new URL(m[1]).pathname);
const routes=urls.filter(r=>read(r).includes('class="pc" data-case='));
assert.equal(routes.length,9);
const all=urls.map(r=>read(r));
for(const route of routes){
  const html=read(route);
  assert.equal(publicLanding(route),route);
  assert(all.filter(h=>h.includes('class="pc-ref"><a href="'+route+'"')).length>=3,route);
  assert(html.includes('rel="canonical" href="'+origin+route+'"'));
  const langs=[...html.matchAll(/<link rel="alternate" hreflang="([^"]+)" href="([^"]+)"/g)];
  assert.deepEqual(langs.map(m=>m[1]),['nl','en','de','x-default']);
  for(const [,lang,url] of langs){
    const path=new URL(url).pathname;
    assert(routes.includes(path));
    assert(read(path).includes('hreflang="'+html.match(/<html lang="(\w+)"/)[1]+'" href="'+origin+route+'"'));
    if(lang==='x-default')assert.equal(url,langs[0][2]);
  }
}
const engine=process.argv.includes('--webkit')?webkit:chromium;
const browser=await engine.launch();
const mime={'.html':'text/html; charset=utf-8','.css':'text/css','.js':'application/javascript','.csv':'text/csv; charset=utf-8','.woff2':'font/woff2','.woff':'font/woff','.svg':'image/svg+xml','.json':'application/json','.webp':'image/webp','.jpg':'image/jpeg','.png':'image/png','.mp4':'video/mp4'};
const server=createServer((req,res)=>{
  const path=file(new URL(req.url,'http://127.0.0.1').pathname);
  if(!path.startsWith(out+sep)||!existsSync(path)){res.writeHead(404).end();return;}
  res.setHeader('content-type',mime[extname(path)]||'application/octet-stream');
  res.end(readFileSync(path));
});
await new Promise(ok=>server.listen(0,'127.0.0.1',ok));
const local='http://127.0.0.1:'+server.address().port;
const errors=[];
try{
 for(const width of [390,1366,320,768]){
  const context=await browser.newContext({viewport:{width,height:900},hasTouch:width<768,acceptDownloads:true,reducedMotion:'reduce'});
  await context.route('**/*',r=>{
    const url=new URL(r.request().url()), target=file(url.pathname);
    if(url.origin!==local||r.request().method()!=='GET'||!target.startsWith(out+sep))return r.abort();
    if(!existsSync(target))return r.fulfill({status:404,body:''});
    return r.continue();
  });
  const page=await context.newPage();
  page.setDefaultTimeout(5000);
  page.on('pageerror',e=>errors.push([page.url(),e.message]));
  for(const route of routes){
    await page.goto(local+route,{waitUntil:'domcontentloaded'});
    await page.evaluate(()=>document.fonts.ready);
    const decline=page.locator('[data-analytics-decline]');
    if(await decline.isVisible())await decline.click();
    assert.equal(await page.locator('h1').count(),1);
    const kind=await page.locator('.pc').getAttribute('data-case');
    const lang=await page.locator('html').getAttribute('lang');
    if(process.env.CWS_CASE_PREVIEW && lang==='nl' && [390,1366].includes(width))
      await page.screenshot({path:'../case-'+kind+width+'.jpg',quality:80});
    const clean=()=>page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1);
    assert(await clean(),route+' '+width);
    assert.equal(await page.locator('.pc tbody tr').count(),6);
    const control=page.locator('#case-input');
    const output=page.locator('.pc-test output');
    const first=await output.innerText();
    if(kind==='build'){
      const answers=new Set([first]);
      for(const index of [1,2,3]){
        await control.selectOption({index});
        answers.add(await output.innerText());
      }
      assert.equal(answers.size,4);
    }else{
      await control.press(kind==='steel'?'Home':'End');
      assert.equal(await output.getAttribute('data-deficit'),String(kind==='steel'));
      assert((await output.innerText()).includes(kind==='steel'?'12':'8'));
    }
    assert.notEqual(await output.innerText(),first);
    await page.locator('.pc-list input').first().check();
    assert.match(await page.locator('.pc-progress output').innerText(),/^1 \//);
    await page.locator('.pc-progress button').click();
    assert.equal(await page.locator('.pc-list input:checked').count(),0);
    await page.locator('.pc summary').first().click();
    assert(await page.locator('.pc details p').first().isVisible());
    assert(await clean());
    const link=page.locator('.pc a[download]');
    const path=await link.getAttribute('href');
    const [download]=await Promise.all([page.waitForEvent('download'),link.click()]);
    assert(readFileSync(await download.path()).equals(readFileSync(file(path))));
    if(width===390){
      const other=lang==='nl'?'en':'nl';
      const selector=page.locator('[data-growth-language]');
      const target=await selector.locator('[data-language="'+other+'"]').getAttribute('value');
      await selector.selectOption(target,{force:true});
      await page.waitForURL(local+target);
      assert.equal(await page.locator('.pc').getAttribute('data-case'),kind);
    }else if(width===1366){
      await page.locator('.pc-demo a').first().click();
      await page.waitForURL(local+(lang==='nl'?'/':'/'+lang+'/')+'demo/',{waitUntil:'domcontentloaded'});
      await page.locator('h1').first().waitFor({state:'visible'});
    }
  }
  console.log(engine.name(),width,routes.length,'cases tested');
  await context.close();
 }
 assert.deepEqual(errors,[]);
} finally {server.close();await browser.close();}
