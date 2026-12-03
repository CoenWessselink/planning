import {test,expect} from '@playwright/test';
import {readFile} from 'node:fs/promises';

const pages=JSON.parse(await readFile(new URL('../../../website/pages.json',import.meta.url),'utf8'));
// Render the shipped HTML and scripts. External identity/payment providers are
// not involved in this presentation audit; customer checkout has its own tests.
for(const language of ['de','en'])test(`public website ${language}: authored page copy, language links and narrow layout`,async({page,baseURL},info)=>{
  test.setTimeout(180000);
  const origin=new URL(baseURL).origin,errors=[],missing=new Set();
  page.on('pageerror',error=>errors.push(error.message));
  await page.context().route('**/*',route=>new URL(route.request().url()).origin===origin?route.continue():route.abort('blockedbyclient'));
  await page.setViewportSize({width:390,height:844});
  for(const entry of pages.filter(p=>!['/betalen/','/betalen/status/'].includes(p.path))){
    // The local combined app build exposes the public homepage at /website/;
    // production's public build serves the exact same generated HTML at /.
    await page.goto((entry.path==='/'?'/website/':entry.path)+'?lang='+language,{waitUntil:'domcontentloaded'});
    await expect(page.locator('html')).toHaveAttribute('lang',language);
    await expect(page.locator('[data-cws-language]')).toBeVisible();
    const audit=await page.evaluate(()=>({missing:CWSLocale.missing(),overflow:document.documentElement.scrollWidth>innerWidth+1,sourceMarkers:[...document.querySelectorAll('[data-cws-i18n-node]')].filter(n=>!n.closest('.legal-document')).length}));
    audit.missing.forEach(source=>missing.add(source));
    expect(audit.overflow,'page width '+entry.path).toBe(false);
    expect(audit.sourceMarkers).toBeGreaterThan(5);
    for(const link of await page.locator('a[href^="/beheer/"]').all())await expect(link).toHaveAttribute('href',new RegExp(`lang=${language}`));
  }
  await info.attach('missing-authored-catalogue-keys',{body:JSON.stringify([...missing].sort(),null,2),contentType:'application/json'});
  expect([...missing].sort()).toEqual([]);
  expect(errors).toEqual([]);
});
