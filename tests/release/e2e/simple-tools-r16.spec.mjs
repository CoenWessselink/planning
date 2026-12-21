import {test,expect} from '@playwright/test';
import {setupWork} from '../helpers/mobile-work.mjs';

const api = '/api/preferences?screen=simple-tools';
async function open(page,app='projecten'){
  await page.goto('/index.html?app='+app);
  await expect(page.locator('#appFrame')).toHaveAttribute('data-loaded-app',app);
  await page.evaluate(()=>window.CWSSimpleToolsR16.ready());
  return page.frameLocator('#appFrame');
}
const choose=(page,value)=>page.evaluate(value=>window.CWSSimpleToolsR16.setEnabled(value),value);
test('simple toolbars collapse secondary commands only, including after switching modules and devices',async({page,browser,baseURL,context,request})=>{
  const {headers}=await setupWork({page,context,request,baseURL});
  const f=await open(page);
  await expect(f.locator('#colsBtn')).toBeVisible();
  await expect(f.locator('[data-simple-expand]')).toHaveCount(0);
  const write=page.waitForResponse(r=>r.url().endsWith(api)&&r.request().method()==='PUT');
  await page.locator("#openWorkspaceR16").click();
  await page.locator("#workspaceR16 .w16-switch input").check();
  await page.locator("#workspaceR16 .w16-exit").click();
  expect((await write).request().postDataJSON().settings).toEqual({boardLayout:{simple:true}});
  for(const [app,primary,advanced] of [
    ['projecten','#newProject','#colsBtn'],
    ['gantt','#addTaskBtn','#columnsBtn'],
    ['capaciteit','#todayBtn','#viewMenuBtn'],
    ['capaciteit-dagplanning','[data-action=add-assignment]','[data-action=columns]']
  ]){
    if(app!=='projecten')await page.evaluate(app=>Router.loadApp(app),app);
    await expect(page.locator('#appFrame')).toHaveAttribute('data-loaded-app',app);
    const more=f.locator(app==='capaciteit-dagplanning'?'[data-action=more-r05]':'[data-simple-expand]');
    await expect(f.locator(primary)).toBeVisible();
    await expect(more).toBeVisible();
    await expect(f.locator(advanced)).toBeHidden();
    if(app==='projecten'){
      const bar=f.locator('.cws-table-selectionbar');
      await expect(bar).toBeHidden();
      await f.locator('.cws-row-selector').first().check();
      await expect(bar).toBeVisible();
      await bar.locator('[data-selection-action=clear]').click();
      await expect(bar).toBeHidden();
    }
    await more.click();
    await expect(more).toHaveAttribute('aria-expanded','true');
    await expect(f.locator(advanced)).toBeVisible();
    await more.click();
    await expect(f.locator(advanced)).toBeHidden();
    await expect(f.locator(primary)).toBeVisible();
  }
  const other=await browser.newContext({baseURL,storageState:{...(await context.storageState()),origins:[]},
    extraHTTPHeaders:{'X-CWS-Local-User-Email':headers['X-CWS-Local-User-Email']}});
  try {
    const second=await other.newPage();
    const f2=await open(second);
    await expect(f2.locator('[data-simple-expand]')).toBeVisible();
    await expect(f2.locator('#colsBtn')).toBeHidden();
    await second.setViewportSize({width:390,height:844});
    await expect(f2.locator('[data-simple-expand]')).toBeHidden();
    await second.setViewportSize({width:1400,height:900});
    await expect(f2.locator('[data-simple-expand]')).toBeVisible();
    expect(await choose(second,false)).toBe(true);
    await expect(f2.locator('[data-simple-expand]')).toHaveCount(0);
    await expect(f2.locator('#colsBtn')).toBeVisible();
  } finally {await other.close();}
});

test('a stale toolbar preference cannot overwrite a more recent setting on another device',async({page,context,request,baseURL})=>{
  await setupWork({page,context,request,baseURL});
  const f=await open(page);
  const other=await context.newPage();
  await open(other);
  expect(await choose(other,true)).toBe(true);
  expect(await choose(other,false)).toBe(true);
  expect(await choose(page,true)).toBe(false);
  await expect(f.locator('[data-simple-expand]')).toBeVisible();
  await open(page);
  await expect(f.locator('#colsBtn')).toBeVisible();
  await expect(f.locator('[data-simple-expand]')).toHaveCount(0);
});

test('simple mode leaves a separately saved Gantt Focus mode under its original More control',async({page,context,request,baseURL})=>{
  await setupWork({page,context,request,baseURL});
  const appearance='/api/preferences?screen=gantt-appearance';
  const read=page.waitForResponse(r=>r.url().includes(appearance)&&r.request().method()==='GET');
  const f=await open(page,'gantt');
  expect((await read).ok()).toBe(true);
  const saved=page.waitForResponse(r=>r.url().includes(appearance)&&r.request().method()==='PUT'&&r.request().postDataJSON().settings.boardLayout.toolbarMode==='focus');
  await f.locator('#ganttToolbarMode').selectOption('focus');
  expect((await saved).ok()).toBe(true);
  expect(await choose(page,true)).toBe(true);
  await open(page,'gantt');
  await expect(f.locator('#ganttToolbar')).toHaveAttribute('data-mode','focus');
  await expect(f.locator('[data-simple-expand]')).toHaveCount(1);
  await expect(f.locator('[data-simple-expand]')).toBeHidden();
  await expect(f.locator('#addTaskBtn')).toBeVisible();
  await f.locator('#ganttMoreActions').click();
  await expect(f.locator('#departmentsBtn')).toBeVisible();
  await f.locator('#ganttMoreActions').click();
  await expect(f.locator('#ganttManagement')).toBeHidden();
  expect(await choose(page,false)).toBe(true);
  await expect(f.locator('#ganttToolbarMode')).toHaveValue('focus');
});
