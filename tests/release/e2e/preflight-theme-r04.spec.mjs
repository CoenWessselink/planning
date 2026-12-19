import {test,expect} from '@playwright/test';
import {DEFAULT_STATE_JSON} from '../../../functions/api/_shared.js';
import {internalCompanyStorage} from '../helpers/internal-company.mjs';

test.use({storageState:internalCompanyStorage});

async function measure(frame) {
  const values=await frame.locator(
    '.panel-head strong,.panel-head .smallmuted,#run,#summary,#cards .card,#cards .card b,#results li,#results li strong'
  ).evaluateAll(nodes=>{
    function luminance(css) {
      const [r,g,b]=css.match(/[\d.]+/g).map(Number).map(n=>{
        const c=n/255;
        return c<=0.04045?c/12.92:((c+0.055)/1.055)**2.4;
      });
      return .2126*r+.7152*g+.0722*b;
    }
    return nodes.map(node=>{
      const color=getComputedStyle(node).color;
      let layer=node;
      while(layer && getComputedStyle(layer).backgroundColor==='rgba(0, 0, 0, 0)')layer=layer.parentElement;
      const background=layer?getComputedStyle(layer).backgroundColor:'rgb(255, 255, 255)';
      const text=luminance(color),surface=luminance(background);
      return {tag:node.tagName,id:node.id,color,background,contrast:(Math.max(text,surface)+.05)/(Math.min(text,surface)+.05)};
    });
  });
  expect(values.length).toBeGreaterThan(46);
  expect(values.filter(x=>x.contrast<4.5)).toEqual([]);
  return values;
}

test('planning checks stay readable on light and dark screens and keep a light print palette',async({page,baseURL})=>{
  // The diagnostics module is internal only. An empty local fixture reliably
  // produces real warnings regardless of the previous test's planning.
  const headers={Origin:baseURL,'X-CWS-Company':'internal'};
  const state=async()=>{
    const r=await page.request.get('/api/state?payload=raw-state',{headers});
    expect(r.status()).toBe(200);
    return {version:r.headers()['x-cws-version'],state:await r.json()};
  };
  const {version}=await state();
  const seed=await page.request.put('/api/state',{
    headers:{...headers,'X-CWS-Destructive-Intent':'import','X-CWS-Destructive-Confirm':version},
    data:{baseVersion:Number(version),state:JSON.parse(DEFAULT_STATE_JSON)}
  });
  expect(seed.status(),await seed.text()).toBe(200);
  const before=await state();
  await page.goto('/index.html?app=preflight&lang=nl');
  const frame=page.frameLocator('#appFrame');
  const check=async theme=>{
    await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');
    await expect(page.locator('#appFrame')).toHaveAttribute('data-loaded-app','preflight');
    await expect(frame.locator('html')).toHaveAttribute('data-theme',theme);
    await expect(frame.locator('#cards .card')).toHaveCount(21);
    await expect(frame.locator('#cards .card b')).toHaveCount(21);
    await expect(frame.locator('#run')).toBeEnabled();
    await expect(frame.locator('#results .ok').first()).toBeVisible();
    await expect(frame.locator('#results .warn').first()).toBeVisible();
    await expect(frame.locator('#results .fail')).toHaveCount(0);
    await measure(frame);
    // Only the rerun loses its local health response. Boot and the initial run use the real API.
    await page.route('**/api/health',r=>r.fulfill({status:503,json:{error:'Fixture failure'}}),{times:1});
    await frame.locator('#run').click();
    await expect(frame.locator('#results .fail').first()).toContainText('Fixture failure');
    await expect(frame.locator('#summary')).toHaveClass('fail');
    await expect(frame.locator('#run')).toBeEnabled();
    const screen=await measure(frame);
    await page.emulateMedia({media:'print'});
    const print=await measure(frame);
    await page.emulateMedia({media:'screen'});
    return {screen,print};
  };
  const choose=async theme=>{
    await page.locator('[data-account-menu]').click();
    await page.locator('[data-account-action=appearance]').click();
    await page.locator('[data-account-preference=theme]').selectOption(theme);
    await page.locator('.r02-account-preferences').locator('..').locator('..').getByRole('button',{name:'Opslaan',exact:true}).click();
    await expect(page.locator('.r02-account-preferences')).toHaveCount(0);
    await expect(frame.locator('html')).toHaveAttribute('data-theme',theme);
    await page.reload();
    return check(theme);
  };
  await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');
  const account='/api/preferences?screen=account';
  const previous=await (await page.request.get(account,{headers})).json();
  try{
    const light=await choose('light');
    const dark=await choose('dark');
    expect(dark.screen).not.toEqual(light.screen);
    expect(dark.print).toEqual(light.print);
    expect(dark.print.every(x=>x.background==='rgb(255, 255, 255)')).toBe(true);
    expect(await state()).toEqual(before);
  }finally{
    const current=await (await page.request.get(account,{headers})).json();
    const restored=await page.request.put(account,{headers,data:{version:current.version,settings:previous.settings}});
    expect(restored.status(),await restored.text()).toBe(200);
  }
});
