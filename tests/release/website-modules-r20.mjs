// Run after the production-origin website build. All requests stay local.
// The real migration and document bundle are used; Mollie is a browser fixture.
import {spawn} from 'node:child_process';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium} from 'playwright';
import {createMigratedDb} from './helpers/d1-sqlite.mjs';
import {catalog} from '../../functions/api/_billing.js';
import {LEGAL_PACKAGE_VERSION} from '../../functions/api/_legal.js';
import {reviewPublishedPrices,reviewAdvertisedPrices} from '../../scripts/review-deployment.mjs';

const db=createMigratedDb();
db.sqlite.exec("UPDATE cws_billing_config SET approved=1,enabled=1,terms_version='cws-b2b-2026-12-03-v2'");
db.sqlite.exec(await readFile('scripts/activate-modules-r20.sql','utf8'));
const {plans,legal,orderIntakeAvailable}=await catalog(db,{});
db.sqlite.close();
assert.equal(legal.version,LEGAL_PACKAGE_VERSION);
assert.ok(orderIntakeAvailable);
const publicHtml=route=>readFile('dist-website/'+route+'/index.html','utf8');
const [pricing,terms]=await Promise.all(['tarieven','voorwaarden'].map(publicHtml));
assert.equal(Object.keys(reviewPublishedPrices(plans,pricing,terms)).length,6);
assert.deepEqual(reviewAdvertisedPrices(plans,pricing.match(/<title[^>]*>([^<]+)<\/title>/)[1]),{month:3900,year:39900});
assert.throws(()=>reviewPublishedPrices(plans,pricing.replace('€ 54,00','€ 51,00'),terms));
assert.throws(()=>reviewPublishedPrices(plans,pricing,terms.replace('€ 65,34','€ 64,34')));
assert.throws(()=>reviewPublishedPrices([...plans,plans[0]],pricing,terms));
assert.throws(()=>reviewPublishedPrices(plans.map(plan=>plan.id==='gantt-capacity-month'?
  {...plan,availableModuleIds:['projecten','gantt','instellingen','planbord']}:plan),pricing,terms));
const port=process.env.CWS_MODULE_TEST_PORT||18799;
const server=spawn(process.execPath,['scripts/serve.mjs','--root=dist-website','--port='+port],{stdio:['ignore','pipe','inherit']});
const base='http://127.0.0.1:'+port,errors=[];
let browser;
try{
  await new Promise((ok,fail)=>{server.once('exit',()=>fail(Error('Server stopped')));server.stdout.once('data',ok);});
  browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{})});
  for(const [lang,expectedBoard,complete] of [['nl','Planbord','Compleet'],['en','Planning board','Complete'],['de','Plantafel','Komplett']]){
    const page=await browser.newPage({viewport:{width:1366,height:920},reducedMotion:'reduce'});
    page.setDefaultTimeout(7500);
    page.on('pageerror',err=>errors.push(err.message));
    const orders=[];
    let activePlans=plans,bundle=legal;
    await page.route('**/*',r=>{
      const req=r.request(),url=new URL(req.url()),path=url.pathname;
      const send=data=>r.fulfill({json:{ok:true,...data}});
      if(url.href==='https://www.mollie.com/checkout/fixture')return r.fulfill({contentType:'text/html',body:'<p>Local payment fixture</p>'});
      if(url.origin!==base)return r.abort();
      if(path==='/api/billing/catalog')return send({plans:activePlans,mode:'live',termsVersion:legal.version,legal:bundle,orderIntakeAvailable:true,checkoutAvailable:true});
      if(path==='/api/billing/methods')return send({available:true,methods:[{id:'ideal'},{id:'creditcard'}]});
      if(path==='/api/billing/draft'){
        orders.push(req.postDataJSON());
        return send({checkoutUrl:'https://www.mollie.com/checkout/fixture'});
      }
      if(req.method()!=='GET'||path.startsWith('/api/'))errors.push(req.method()+' '+path);
      return r.continue();
    });
    const dir=lang==='nl'?'/':'/'+lang+'/';
    const open=path=>page.goto(base+dir+path,{waitUntil:'domcontentloaded'});
    await open('tarieven/');
    await page.locator('.module-price a[href*="plan=gantt-planboard-month"]').waitFor();
    assert.equal(await page.locator('.module-price a[href*="plan="]').count(),6);
    for(const plan of plans){
      const target=new URL(await page.locator('.module-price[data-plan-id="'+plan.id+'"] a').getAttribute('href'),base);
      assert.equal(target.pathname,dir+'betalen/');
      assert.equal(target.searchParams.get('plan'),plan.id);
    }
    const fits=async selector=>{
      for(const width of [1366,820,375,320]){
        await page.setViewportSize({width,height:920});
        // Let Chromium apply responsive rules and fonts before measuring geometry.
        await page.evaluate(async()=>{
          await document.fonts.ready;
          await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
        });
        const overflow=await page.locator(selector).evaluateAll(els=>els.filter(el=>el.scrollWidth>el.clientWidth+1||el.getBoundingClientRect().right>innerWidth+2).map(el=>el.innerText.slice(0,55)));
        assert.deepEqual(overflow,[],lang+' '+selector+' at '+width+'px');
        assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));
      }
    };
    await fits('.module-product,.module-price');
    await page.locator('.module-price a[href*="plan=gantt-planboard-month"]').click();
    await page.locator('input[name=planChoice]:checked').waitFor();
    assert.equal(await page.locator('input[name=planChoice]:checked').inputValue(),'gantt-planboard-month');
    assert.ok((await page.locator('[data-summary-plan]').innerText()).includes(expectedBoard));
    assert.equal(await page.locator('input[name=planChoice]').count(),6);
    await fits('.plan-option,.plan-options');
    for(const plan of plans){
      await page.locator('input[name=planChoice][value="'+plan.id+'"]').check();
      const digits=text=>Number(text.replace(/\D/g,''));
      assert.equal(digits(await page.locator('[data-summary-net]').innerText()),plan.amountCents);
      assert.equal(digits(await page.locator('[data-summary-total]').innerText()),plan.totalCents);
      if(plan.id.startsWith('complete-'))assert.equal(await page.locator('[data-summary-plan]').innerText(),complete);
    }
    await page.locator('input[name=planChoice][value="gantt-planboard-month"]').check();
    const billing={name:'Testbedrijf',addressLine:'Teststraat 1',postalCode:'7600 AA',city:'Borne'};
    await page.locator('[name=accountEmail]').fill('planner@example.test');
    for(const [key,value] of Object.entries(billing))await page.locator('[name=billing-'+key+']').fill(value);
    await page.locator('[data-checkout-next="0"]').click();
    assert.ok((await page.locator('[data-checkout-review]').innerText()).includes(expectedBoard));
    for(const field of ['acceptBusiness','acceptTerms','acceptRecurring']){
      const box=page.locator('[name='+field+']');
      assert.ok(!await box.isChecked());
      await box.check();
    }
    assert.equal(orders.length,0);
    await page.locator('[data-checkout-next="1"]').click();
    await page.locator('[name=method][value=creditcard]').check();
    await page.locator('#checkout-form [type=submit]').click();
    await page.waitForURL('https://www.mollie.com/checkout/fixture');
    assert.equal(orders.length,1);
    assert.equal(orders[0].planId,'gantt-planboard-month');
    assert.equal(orders[0].totalCents,6534);
    assert.equal(orders[0].language,lang);
    assert.equal(orders[0].legalDigest,legal.sha256);
    activePlans=plans.filter(plan=>plan.id!=='gantt-planboard-month');
    await open('tarieven/');
    await page.locator('.module-price a[href*="plan=gantt-capacity-month"]').waitFor();
    assert.equal(await page.locator('.module-price[data-plan-id="gantt-planboard-month"] a[href*="/contact/"]').count(),1);
    await open('betalen/?plan=gantt-planboard-month');
    await page.locator('[data-resume-notice]').waitFor();
    assert.equal(await page.locator('input[name=planChoice]:checked').count(),0);
    bundle=null;
    await open('betalen/?plan=gantt-month');
    await page.waitForLoadState('networkidle');
    assert.equal(await page.locator('input[name=planChoice]').count(),0);
    assert.equal(orders.length,1);
    await page.close();
    console.log(lang,'6 offers, 4 widths, mock order, unavailable plan and missing agreement OK');
  }
  assert.deepEqual(errors,[]);
}finally{await browser?.close();server.kill();}
