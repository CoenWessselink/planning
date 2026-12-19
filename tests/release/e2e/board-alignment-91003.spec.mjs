import {openPlanboardMore} from '../helpers/planboard-more.mjs';
import {test, expect} from '@playwright/test';
import {dayPlanningB0} from '../helpers/dayplanning-fixture.mjs';

async function fixture(request,context,baseURL) {
  const local={'X-CWS-Local-User-Email':'local-admin@cws.test',Origin:new URL(baseURL).origin};
  const json=async response=>{
    expect(response.ok(),await response.text()).toBe(true);
    return response.json();
  };
  const {company}=await json(await request.post('/api/platform',{headers:local,
    data:{name:'Planning '+crypto.randomUUID(),ownerEmail:local['X-CWS-Local-User-Email'],status:'active'}}));
  const headers={...local,'X-CWS-Company':company.id,Cookie:'cws_company='+company.id};
  const state=dayPlanningB0();
  const raw=()=>request.get('/api/state?payload=raw-state',{headers});
  const baseVersion=Number((await raw()).headers()['x-cws-version']);
  await json(await request.put('/api/state',{headers,data:{state,baseVersion}}));
  await json(await context.request.post('/api/companies',{headers:local,data:{action:'select',companyId:company.id}}));
  return {headers,company};
}

test('R03 preserves focus through cell cancellation, undo and redo with the R05 menu', async ({page,context,baseURL,request}) => {
  await fixture(request,context,baseURL);
  await page.goto('/index.html?app=capaciteit-dagplanning');
  const f=page.frameLocator('#appFrame');
  await openPlanboardMore(f);
  await f.getByRole('button',{name:'Bedrijfsplanborden',exact:true}).click();
  const dialog=f.getByRole('dialog',{name:'Bedrijfsplanborden'});
  const action=key=>dialog.locator('[data-act="'+key+'"]');
  await action('new').click();
  await dialog.locator('[name=name]').fill('Celbediening');
  await dialog.locator('[name=template]').selectOption('Montage');
  await dialog.getByRole('button',{name:'Aanmaken',exact:true}).click();
  await action('row').click();
  const cell=dialog.getByRole('gridcell').first(), input=cell.locator('textarea');
  await cell.click();
  await page.keyboard.press('F2');
  await input.fill('Ongedaan');
  await page.keyboard.press('Escape');
  await expect(cell).toBeFocused();
  await expect(cell).not.toContainText('Ongedaan');
  await page.keyboard.press('F2');
  await input.fill('Ploeg');
  await page.keyboard.press('Tab');
  await cell.click();
  await page.keyboard.press('Control+z');
  await expect(cell).toBeFocused();
  await expect(cell).not.toContainText('Ploeg');
  await page.keyboard.press('Control+y');
  await expect(cell).toBeFocused();
  await expect(cell).toContainText('Ploeg');
  await page.keyboard.press('Shift+F10');
  const menu=dialog.getByRole('menu');
  const first=menu.getByRole('button').first();
  await expect(first).toBeFocused();
  const target=await menu.evaluate(container=>{
    const start=container.ownerDocument.activeElement.getBoundingClientRect();
    const below=[...container.querySelectorAll('button:enabled')].map(button=>({button,rect:button.getBoundingClientRect()}))
      .filter(({rect})=>rect.width && rect.height && Math.abs(rect.x-start.x)<1 && rect.y>start.y+1)
      .sort((a,b)=>a.rect.y-b.rect.y);
    return below[0]?.button.dataset.act;
  });
  expect(target).toBeTruthy();
  await page.keyboard.press('ArrowDown');
  await expect(menu.locator('[data-act="'+target+'"]')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(cell).toBeFocused();
});

test('R03 read-only list, right-click menu and selection bar respect the server role', async ({browser,context,baseURL,request}) => {
  const {headers,company}=await fixture(request,context,baseURL);
  const email='viewer-'+crypto.randomUUID()+'@example.test';
  const create=await request.put('/api/users',{headers,data:{email,role:'viewer',active:true,displayName:'Lezer'}});
  expect(create.ok(),await create.text()).toBe(true);
  const reader=await browser.newContext({baseURL,extraHTTPHeaders:{'X-CWS-Local-User-Email':email}});
  try {
    const select=await reader.request.post('/api/companies',{headers:{Origin:new URL(baseURL).origin},data:{action:'select',companyId:company.id}});
    expect(select.ok(),await select.text()).toBe(true);
    const page=await reader.newPage();
    await page.goto('/index.html?app=capaciteit-dagplanning');
    const f=page.frameLocator('#appFrame');
    await f.locator('[data-dp=layout]').selectOption('table');
    const rows=f.locator('.dp-table tbody tr[data-assignment-id]');
    await expect(rows).toHaveCount(5);
    await expect(f.locator('[data-action=edit-assignment]:visible')).toHaveCount(0);
    await rows.first().click({button:'right'});
    await expect(f.locator('[data-context-action=details]')).toBeVisible();
    await expect(f.locator('[data-context-action]:not([data-context-action=details]):not([data-context-action=share])')).toHaveCount(0);
    await expect(f.locator('[data-action=batch]')).toHaveCount(0);
    await expect(f.locator('[data-action=print-selection]')).toBeEnabled();
    const deny=await reader.request.post('/api/planboards',{headers:{Origin:new URL(baseURL).origin,'X-CWS-Company':company.id},
      data:{action:'create',boardId:'forbidden',name:'Read only',version:0,requestId:crypto.randomUUID(),document:{view:'list',columns:[],rows:[]}}});
    expect(deny.status()).toBe(403);
  } finally {await reader.close();}
});
