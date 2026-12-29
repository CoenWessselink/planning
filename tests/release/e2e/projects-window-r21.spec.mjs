import {test, expect} from '@playwright/test';
import {readFile} from 'node:fs/promises';
import {DEFAULT_STATE_JSON} from '../../../functions/api/_shared.js';
import {internalCompanyStorage} from '../helpers/internal-company.mjs';

test.use({storageState:internalCompanyStorage,viewport:{width:1440,height:900}});
test.beforeEach(async({request,baseURL})=>{
  const headers={'X-CWS-Local-User-Email':'local-admin@cws.test','X-CWS-Company':'internal',Origin:new URL(baseURL).origin};
  const before=await request.get('/api/state?payload=raw-state',{headers});
  const baseVersion=Number(before.headers()['x-cws-version']),state=JSON.parse(DEFAULT_STATE_JSON);
  state.projects={order:[],byId:{},deptHours:[]};
  state.settings.tables.employees=[];
  for(let i=1;i<=180;i++){
    const id='P'+i,nr=String(1000+i);
    state.projects.order.push(id);
    state.projects.byId[id]={id,nr,name:'Hal '+nr,client:i%2?'Noord':'Zuid',status:'In te plannen',needHours:i};
    state.settings.tables.employees.push({id:'E'+i,name:'Persoon '+nr,active:true,ma:8});
  }
  const saved=await request.put('/api/state',{headers:{...headers,'X-CWS-Destructive-Intent':'import','X-CWS-Destructive-Confirm':String(baseVersion)},data:{baseVersion,state}});
  expect(saved.ok(),await saved.text()).toBe(true);
});

async function open(page,app='projecten'){
  await page.goto('/index.html?app='+app);
  await expect(page.locator('#appFrame')).toHaveAttribute('data-loaded-app',app);
  return page.frameLocator('#appFrame');
}
const bottom=loc=>loc.evaluate(el=>{el.scrollTop=el.scrollHeight});

test('project window keeps the filtered order, range selection, export and print independent of the viewport',async({page})=>{
  const f=await open(page),rows=f.locator('#rows tr[data-cws-row-key]');
  await expect(f.locator('#rows')).toHaveAttribute('data-filtered-count','180');
  expect(await rows.count()).toBeLessThan(45);
  await expect(f.locator('#mobileProjectCards article')).toHaveCount(0);
  await rows.first().evaluate(el=>window.original=el);
  await f.locator('#search').fill('Hal');
  expect(await rows.first().evaluate(el=>window.original===el)).toBe(true);
  await rows.first().locator('.cws-row-selector').check();
  await bottom(f.locator('.projects-infinite-panel>.table-wrap'));
  await expect(rows.last()).toHaveAttribute('data-cws-row-key','P180');
  await rows.last().locator('.cws-row-selector').click({modifiers:['Shift']});
  await expect(f.locator('.cws-selection-count')).toHaveText('180 geselecteerd');
  await f.locator('#search').fill('Noord');
  await expect(f.locator('.cws-selection-count')).toHaveText('180 geselecteerd · 90 buiten filter');
  await f.locator('[data-selection-action=clear]').click();
  const next=page.waitForEvent('download');await f.locator('#exportBtn').click();
  const csv=await readFile(await (await next).path(),'utf8');
  expect(csv).toContain('Hal 1179');expect(csv).not.toContain('Hal 1180');
  await f.locator('#printBtn').click();
  const preview=f.frameLocator('#cwsPrintPreview');
  await expect(preview.locator('body')).toContainText('Hal 1179');
  await expect(preview.locator('body')).not.toContainText('Hal 1180');
});

test('arrow navigation crosses window boundaries and a project edit remains after scrolling',async({page})=>{
  const f=await open(page);
  await f.locator('#rows .cws-row-selector').first().focus();
  for(let i=0;i<32;i++)await page.keyboard.press('ArrowDown');
  await expect(f.locator('[data-cws-row-key=P33] .cws-row-selector')).toBeFocused();
  const edit=f.locator('[data-cws-row-key=P33] [data-key=name]');
  await edit.fill('Bewerkte hal');
  await bottom(f.locator('.projects-infinite-panel>.table-wrap'));
  await expect(f.locator('[data-cws-row-key=P180]')).toBeAttached();
  await expect.poll(()=>page.evaluate(()=>CWS.getState().projects.byId.P33.name)).toBe('Bewerkte hal');
  await f.locator('#search').fill('Bewerkte');
  await expect(edit).toBeVisible();
});

test('mobile cards remain searchable, open their own menu and switch to the desktop table',async({page})=>{
  await page.setViewportSize({width:390,height:844});
  const f=await open(page),cards=f.locator('#mobileProjectCards article');
  await expect(cards.first()).toHaveAttribute('data-project-id','P1');
  expect(await cards.count()).toBeLessThan(30);
  await expect(f.locator('#rows tr')).toHaveCount(0);
  await bottom(f.locator('.projects-infinite-panel'));
  await expect(cards.last()).toHaveAttribute('data-project-id','P180');
  await f.locator('#mobileProjectSearch').fill('Hal 1169');
  await expect(cards).toHaveCount(1);
  await page.locator('[data-mobile-action=more]').click();
  await page.locator('[data-mobile-action=mode]').click();
  await cards.locator('[data-project-menu]').click();
  await expect(f.getByRole('menu')).toContainText('Hal 1169');
  await page.keyboard.press('Escape');
  await page.setViewportSize({width:1440,height:900});
  await expect(f.locator('#rows tr[data-cws-row-key=P169]')).toBeVisible();
  await expect(cards).toHaveCount(0);
});

test('employee table searches all rows, retains selection and edits the correct employee',async({page})=>{
  const f=await open(page,'instellingen');
  await f.locator('[data-settings-view="tables"]').click();
  await f.locator('[data-settings-group="Geavanceerd"] > summary').click();
  await f.locator('[data-setting-id="werknemers"]').click();
  const dialog=f.locator('.cws-modal').last(),rows=dialog.locator('tbody tr[data-cws-row-key]');
  await expect(dialog.locator('tbody')).toHaveAttribute('data-filtered-count','180');
  expect(await rows.count()).toBeLessThan(45);
  await dialog.locator('.cws-select-visible').check();
  await bottom(dialog.locator('.table-wrap'));
  await expect(rows.last()).toContainText('Persoon 1180');
  await dialog.locator('[data-el=q]').fill('Persoon 1171');
  await expect(rows).toHaveCount(1);
  await expect(rows.locator('.cws-row-selector')).toBeChecked();
  const hours=rows.locator('td[data-key=ma]');
  await hours.fill('6');await hours.press('Tab');
  await expect.poll(()=>page.evaluate(()=>CWS.getState().settings.tables.employees.find(e=>e.id==='E171').ma)).toBe(6);
});
