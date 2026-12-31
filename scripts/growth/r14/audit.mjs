// Test only local dist-website. Fulfil every request using the built files.
import {chromium} from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
const out=path.resolve('dist-website');
import {createServer} from 'node:http';
const resolve=u=>path.join(out,u,u.endsWith('/')?'index.html':'');
const read=u=>fs.readFileSync(resolve(u),'utf8');
const errors=[];
const sitemap=[...read('/sitemap.xml').matchAll(/<loc>(.*?)<\/loc>/g)].map(m=>new URL(m[1]).pathname);
assert.equal(new Set(sitemap).size,309);
const trades=sitemap.filter(url=>read(url).includes('data-r14-trade="'));
assert.equal(trades.length,72);
for(const url of trades){
  const body=read(url);
  const area=body.match(/<p data-r14-trade[^>]+>.*?<\/p>/s)?.[0];
  const link=area.match(/href="([^"]+)"/)[1];
  const prefix=/^\/(en|de)\//.exec(url)?.[0]||'/';
  assert.ok(link.startsWith(prefix+'voor-wie/'));
  assert.ok(sitemap.includes(link));
  assert.equal((body.match(/#voorbeeld=[^"]+/g)||[]).length,4,url);
}
const browser=await chromium.launch(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{});
const data=JSON.parse(fs.readFileSync(new URL('./data.json',import.meta.url)));
const mime={'.html':'text/html; charset=utf-8','.css':'text/css','.js':'application/javascript','.pdf':'application/pdf','.woff2':'font/woff2','.svg':'image/svg+xml','.json':'application/json','.webp':'image/webp','.jpg':'image/jpeg','.png':'image/png'};
const server=createServer((req,res)=>{
  const u=new URL(req.url,'http://127.0.0.1');
  const f=resolve(u.pathname);
  if(!f.startsWith(out+path.sep) || !fs.existsSync(f) || !fs.statSync(f).isFile()){res.writeHead(404);res.end();return}
  res.setHeader('content-type',mime[path.extname(f)]||'application/octet-stream');
  fs.createReadStream(f).pipe(res);
});
await new Promise(ok=>server.listen(0,'127.0.0.1',ok));
const host='http://127.0.0.1:'+server.address().port;
const results=[];
try{
 for(const width of [375,1366,320,768,1024]){
  const context=await browser.newContext({viewport:{width,height:940},reducedMotion:'reduce',acceptDownloads:true});
  await context.route('**/*',async r=>{
    const u=new URL(r.request().url()), filename=resolve(u.pathname);
    if(u.origin!==host || !filename.startsWith(out+path.sep) || !fs.existsSync(filename))return r.abort();
    await r.continue();
  });
  const page=await context.newPage();
  page.setDefaultTimeout(5000);
  page.on('pageerror',e=>errors.push([page.url(),e.message]));
  for(const [i,lang] of ['nl','en','de'].entries()){
   const base=i?'/'+lang+'/':'/';
   await page.goto(host+base);
   await page.evaluate(()=>document.fonts.ready);
   const decline=page.locator('[data-analytics-decline]');
   if(await decline.isVisible())await decline.click();
   assert.equal(await page.locator('.bp-bar').count(),30);
   assert.equal(await page.locator('.bp-k2 .bp-over').count(),1);
   assert.equal(await page.locator('.bp .bp-file a').count(),4);
   const lean=()=>page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1);
   assert(await lean(),lang+' gantt '+width);
   if(process.env.R14_SCREEN && lang==='nl' && [375,1366].includes(width))await page.screenshot({path:'../hero'+width+'.jpg',quality:86});
   await page.locator('.bp-jump').click();
   await page.waitForURL('**/#bouwplanning');
   await page.waitForFunction(()=>document.querySelector('.bp').getBoundingClientRect().top<200);
   const clear=await page.evaluate(()=>document.querySelector('.bp').getBoundingClientRect().top-document.querySelector('.site-header').getBoundingClientRect().bottom);
   assert(clear>=-3&&clear<75,'anchor '+clear+' '+width+' '+lang);
   if(process.env.R14_SCREEN && [375,1366].includes(width))await page.screenshot({path:'../bp'+lang+width+'.jpg',quality:90});
   const bars=await page.locator('.bp-row .bp-track').evaluateAll(nodes=>nodes.map(el=>{
      const a=el.getBoundingClientRect(),b=el.firstChild.getBoundingClientRect();
      return [Math.floor(20*(b.left-a.left)/a.width)+1,Math.ceil(20*(b.right-a.left)/a.width)];
   }));
   assert.deepEqual(bars,data.tasks.map(t=>[t.first,t.last]));
   await page.locator('[aria-controls="bp-cap"]').click();
   assert(await lean(),lang+' capacity '+width);
   assert(await page.locator('#bp-plan').isHidden());
   const over=await page.locator('.bp-over').boundingBox();
   assert(over.x>0&&over.x+over.width<=width,lang+' deficit visible '+width);
   const projection=await page.locator('.bp-k1').last().locator('td').allTextContents();
   assert.equal(projection.reduce((s,n)=>s+(+n),0),4944);
   if(process.env.R14_SCREEN && [375,1366].includes(width))await page.screenshot({path:'../cap'+lang+width+'.jpg',quality:90});
   const start=page.locator('.bp [data-week="1"]');
   if(await start.isVisible()){
    await start.click();
    assert.equal(await page.locator('.bp-table').evaluate(e=>e.scrollLeft),0);
    await page.locator('.bp [data-week="17"]').click();
    assert((await page.locator('.bp-over').boundingBox()).x<width);
   }
   await page.locator('[aria-controls="bp-plan"]').click();
   assert(await page.locator('#bp-cap').isHidden());
   assert(await page.locator('#bp-plan').isVisible());
   if([375,1366].includes(width)){
    for(const type of ['planning','capacity']){
     const url='/assets/website/r14/'+type+'-'+lang+'.pdf';
     const links=page.locator('.bp [data-bp-pdf="'+type+'"]');
     assert.equal(await links.first().getAttribute('href'),url);
     assert.equal(await links.first().getAttribute('target'),'_blank');
     const [download]=await Promise.all([page.waitForEvent('download'),links.last().click()]);
     assert(fs.readFileSync(await download.path()).equals(fs.readFileSync(resolve(url))));
    }
    await page.goto(host+base+'voor-wie/');
    const card=page.locator('[data-sector-card="productie-montage"]');
    assert(await card.isVisible());
    const count=await page.locator('[data-sector-count]').innerText();
    console.log('branch filter',lang,width,count);
    assert(count.includes('12'));
    assert(await lean());
    await page.locator('[data-sector-group="maak"]').click();
    assert(await card.isVisible());
    await page.locator('[data-sector-group="bouw"]').click();
    assert(await card.isHidden());
   }
   results.push([lang,width]);
  }
  if([375,1366].includes(width)){
   for(const route of trades){
    const res=await page.goto(host+route,{waitUntil:'domcontentloaded'});
    assert.equal(res.status(),200);
    await page.evaluate(()=>document.fonts.ready);
    assert(await page.locator('main [data-r14-trade] a').isVisible(),route);
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),route+' '+width);
    assert.equal(await page.locator('main [href*="#voorbeeld="]').count(),4);
   }
   for(const [i,p] of ['/functies/praktijkvoorbeelden/','/en/functies/worked-examples/','/de/functies/praxisbeispiele/'].entries()){
    await page.goto(host+p);
    const anchor=page.locator('main a[href$="#bouwplanning"]');
    assert(await anchor.isVisible());
    await anchor.click();
    assert.equal(await page.locator('.bp-bar').count(),30);
   }
   console.log(width,'72 practice pages and 3 overview links rendered');
  }
  await context.close();
 }
} finally {server.close();await browser.close()}
assert.deepEqual(errors,[]);
console.log('PASS',JSON.stringify({results,urls:sitemap.length,localised:trades.length,downloads:12,errors}));
