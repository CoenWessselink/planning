import {chromium} from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {publicLanding} from '../../../functions/api/_organic.js';
const live=process.argv.includes('--live'),origin='https://www.cws-planning.com';
const out='dist-website',read=p=>fs.readFileSync(path.join(out,p,p.endsWith('/')?'index.html':''),'utf8');
const pages=[...read('/sitemap.xml').matchAll(/<loc>(.*?)<\/loc>/g)].map(m=>new URL(m[1]).pathname);
const titles=new Set(),descs=new Set(),downloadRefs=new Set(),errors=[];
for(const route of pages){
 const h=read(route);
 assert.equal(publicLanding(route),route);
 assert(h.includes('rel="canonical" href="'+origin+route+'"'),route);
 assert(!h.includes('name="robots" content="noindex'),route);
 assert.equal((h.match(/<h1\b/g)||[]).length,1,route);
 const title=h.match(/<title[^>]*>(.*?)<\/title>/s)?.[1],desc=h.match(/<meta name="description" content="(.*?)"/s)?.[1];
 if(!title||titles.has(title))errors.push([route,'title',title]);titles.add(title);
 if(!desc||descs.has(desc))errors.push([route,'description']);descs.add(desc);
 for(const tag of h.matchAll(/<script [^>]*type="application\/ld\+json"[^>]*>(.*?)<\/script>/gs))JSON.parse(tag[1]);
 for(const m of h.matchAll(/href="(\/downloads\/[^"]+)"/g)){assert(fs.existsSync(path.join(out,m[1])));downloadRefs.add(m[1]);}
 for(const m of h.matchAll(/href="([^"]+#(?:downloads|praktijkproef))"/g)){
  const [p,id]=m[1].split('#');assert(read(p).includes('id="'+id+'"'),route+' '+m[1]);
 }
}
console.log('inventory',titles.size,descs.size,downloadRefs.size,'issues',errors.slice(0,6));
assert.equal(downloadRefs.size,24);
assert.equal(titles.size,300);
for(const lang of ['nl','en','de']){
 const base=lang==='nl'?'/':'/'+lang+'/';
 const rental=read(base+'voor-wie/verhuur/');
 assert(rental.includes('/downloads/verhuur-'+lang+'.xlsx')&&!rental.includes('/downloads/montage-'));
 assert(read(base+'voor-wie/staalbouwer/').includes('id="serie-84"'));
}
const browser=await chromium.launch(process.env.CHROME_PATH ? {executablePath:process.env.CHROME_PATH} : {});
const all=['/','/en/','/de/','/voor-wie/staalbouwer/','/voor-wie/aannemer/','/en/functies/capaciteitsplanning/','/de/functies/praxiswissen/multiprojektplanung/','/functies/gratis-tools/excel-planning-template/','/functies/praktijkgids/bouwplanning-aannemer/','/en/functies/field-guide/steel-fabrication-workshop-planning/',...pages.filter(x=>/voor-wie\/(logistiek|schoonmaak|verhuur|evenementen)\//.test(x))];
try{
for(const width of live?[390]:[360,1366]){
 const ctx=await browser.newContext({viewport:{width,height:900},reducedMotion:'reduce'});
 await ctx.route('**/*',async r=>{
  const u=new URL(r.request().url());if(u.origin!==origin)return r.abort();
  if(live)return r.continue();
  const file=path.join(out,u.pathname,u.pathname.endsWith('/')?'index.html':'');
  if(!fs.existsSync(file))return r.fulfill({status:404,body:''});
  return r.fulfill({path:file});
 });
 const page=await ctx.newPage();
 page.on('pageerror',e=>errors.push([page.url(),e.message]));
 for(const p of all){
  const res=await page.goto(origin+p,{waitUntil:'domcontentloaded'});
  assert.equal(res.status(),200,p);
  await page.evaluate(()=>document.fonts.ready);
  if(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+2))errors.push([p,width,'overflow']);
  assert.equal(await page.locator('h1').count(),1,p);
  const consentButton=page.locator(!live&&p==='/voor-wie/evenementen/'?'[data-analytics-accept]':'[data-analytics-decline]');
  if(await consentButton.isVisible())await consentButton.click({timeout:4000});
  if(await page.locator('.g24-plan').count()){
    console.log('scenario',p);
    await page.locator('.g24-plan input').last().evaluate(n=>n.scrollIntoView({block:'center'}));
    let a=await page.locator('.g24-plan output').innerText();
    await page.locator('.g24-plan input').last().check({timeout:3000});
    assert.notEqual(await page.locator('.g24-plan output').innerText(),a,p);
  }
  if(p==='/')assert.equal(await page.locator('nav.r11-home a').count(),9);
  if(p.includes('excel-planning-template'))assert.equal(await page.locator('#downloads a[download]').count(),8);
  if(!live&&p==='/voor-wie/evenementen/'){
   await page.evaluate(()=>document.querySelector('[data-analytics-preferences]').click());
   await page.locator('[data-analytics-accept]').click({timeout:3000});
   await page.locator('.r11-box a[download]').first().click({timeout:3000});
   assert(await page.evaluate(()=>window.dataLayer.some(e=>e[1]==='template_download')));
  }
 }
 console.log(width,all.length,'rendered',JSON.stringify(errors.slice(0,10)));await ctx.close();
}
}finally{await browser.close()}
assert.deepEqual(errors,[]);
