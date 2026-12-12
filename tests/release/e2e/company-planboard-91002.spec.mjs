import {test,expect} from '@playwright/test';
import { internalCompanyStorage } from '../helpers/internal-company.mjs';
test.use({ storageState: internalCompanyStorage });

test('company board holds free text outside capacity and restores exact versions',async({page,request},testInfo)=>{
  const available=await request.get('/api/planboards');
  test.skip(available.status()===404,'Requires the 91001 planboards endpoint and migration 0024.');
  expect(available.ok(),await available.text()).toBe(true);
  await page.goto('/index.html?app=planbord');
  const f=page.frameLocator('#appFrame');
  await f.getByRole('button',{name:'Bedrijfsplanborden'}).click();
  const dialog=f.getByRole('dialog',{name:'Bedrijfsplanborden'});
  const action=id=>dialog.locator('[data-act="'+id+'"]');
  await action('new').click();
  await dialog.locator('[name=name]').fill('Montage proef');
  await dialog.locator('[name=template]').selectOption('Montage');
  let releaseCreate;
  const holdCreate=new Promise(resolve=>{releaseCreate=resolve;});
  const createStarted=page.waitForRequest(req=>req.method()==='POST'&&new URL(req.url()).pathname==='/api/planboards'&&req.postDataJSON().action==='create');
  await page.route('**/api/planboards',async route=>{
    const req=route.request();
    if(req.method()==='POST'&&req.postDataJSON().action==='create')await holdCreate;
    await route.continue();
  });
  try {
    await dialog.getByRole('button',{name:'Aanmaken',exact:true}).click();
    await createStarted;
    await expect(action('new')).toBeDisabled();
    await expect(dialog.locator('.pb-actions button:enabled')).toHaveCount(0);
  } finally { releaseCreate(); }
  await expect(dialog.getByRole('grid',{name:'Montage proef',exact:true})).toBeVisible();
  await expect(dialog.locator('thead th')).toHaveCount(7);
  const business=()=>page.evaluate(()=>JSON.stringify(CWS.getState().planningAssignments||[]));
  const before=await business();
  await action('row').click();
  const cell=dialog.getByRole('gridcell').first();
  await cell.click();
  await cell.evaluate(el=>{const data=new DataTransfer();data.setData('text/plain','Hal A\tPloeg 1\r\nHal B\tPloeg 2');el.dispatchEvent(new ClipboardEvent('paste',{bubbles:true,clipboardData:data}));});
  await expect(dialog.locator('tbody tr')).toHaveCount(2);
  await expect(dialog.locator('[data-r="1"][data-c="1"]')).toHaveText('Ploeg 2');
  await action('save').click();
  await expect(dialog.getByRole('status')).toContainText('v2');
  await action('undo').click();await expect(dialog.locator('tbody tr')).toHaveCount(0);
  await action('redo').click();await expect(dialog.locator('tbody tr')).toHaveCount(2);
  await action('split').click();
  await dialog.getByRole('searchbox',{name:'Filter tweede planbord'}).fill('Hal B');
  await expect(dialog.locator('.pb-second-content tbody tr')).toHaveCount(1);
  await expect(dialog.locator('.pb-grid-scroll tbody tr')).toHaveCount(2);
  await action('split').click();
  await action('theme').click();
  await expect(dialog).toHaveClass(/pb-dark/);
  await action('theme').click();
  await dialog.locator('[data-r="1"][data-c="1"]').click();
  await action('print').click();
  const preview=f.locator('dialog.pb-output');
  const paper=preview.frameLocator('iframe');
  await expect(paper.locator('tbody tr')).toHaveCount(2);
  await preview.locator('[name=scope]').selectOption('selection');
  await expect(paper.locator('tbody td')).toHaveCount(1);
  await expect(paper.locator('tbody td')).toHaveText('Ploeg 2');
  await preview.locator('[name=direction]').selectOption('portrait');
  await preview.locator('[name=scale]').selectOption('120');
  await expect.poll(()=>paper.locator('style').textContent()).toContain('portrait');
  await expect.poll(()=>paper.locator('style').textContent()).toContain('12pt Arial');
  await preview.locator('[data-close]').click();
  await action('lock').click();await expect(action('save')).toHaveCount(0);
  await expect(cell).toHaveText('Hal A');expect(await business()).toBe(before);
  await action('reload').click();await expect(cell).toHaveText('Hal A');
  await page.screenshot({path:testInfo.outputPath('91002-company-board.png')});
});

test('day board preferences persist across browsers and resolve a stale update explicitly',async({browser,page,request,baseURL,storageState})=>{
  const endpoint='/api/preferences?screen=dayplanning',response=await request.get(endpoint);
  test.skip(response.status()===404,'Requires the 91001 preferences endpoint and migration 0021.');
  const other=await browser.newContext({baseURL,storageState,extraHTTPHeaders:{'X-CWS-Local-User-Email':'local-admin@cws.test'}});
  try{
    async function open(pg){
      const read=pg.waitForResponse(r=>r.url().includes(endpoint)&&r.request().method()==='GET');
      await pg.goto('/index.html?app=capaciteit-dagplanning');
      expect((await read).ok()).toBe(true);
      return pg.frameLocator('#appFrame');
    }
    const a=await open(page),bPage=await other.newPage(),b=await open(bPage);
    const initial=await a.locator('[data-dp=layout]').inputValue();
    const saved=page.waitForResponse(r=>r.url().includes(endpoint)&&r.request().method()==='PUT');
    await a.locator('[data-dp=layout]').selectOption('classic');expect((await saved).status()).toBe(200);
    const conflict=bPage.waitForResponse(r=>r.url().includes(endpoint)&&r.request().method()==='PUT');
    await b.locator('[data-dp=layout]').selectOption('calendar');expect((await conflict).status()).toBe(409);
    await b.locator('[data-action=reload-personal]').click();
    await expect(b.locator('[data-dp=layout]')).toHaveValue('classic');
    if(initial!=='classic'){
      const restored=bPage.waitForResponse(r=>r.url().includes(endpoint)&&r.request().method()==='PUT');
      await b.locator('[data-dp=layout]').selectOption(initial);
      expect((await restored).status()).toBe(200);
    }
  }finally{await other.close();}
});

test('vrij planbord vult de selectie en bewaart de vastgezette rijen en kolommen', async({page,request})=>{
  const response=await request.get('/api/planboards');
  test.skip(response.status()===404,'Requires the 91001 planboards endpoint.');
  await page.goto('/index.html?app=planbord');
  const f=page.frameLocator('#appFrame');
  await f.getByRole('button',{name:'Bedrijfsplanborden'}).click();
  const dialog=f.getByRole('dialog',{name:'Bedrijfsplanborden'});
  const action=id=>dialog.locator('[data-act="'+id+'"]');
  const cell=(r,c)=>dialog.locator('[data-r="'+r+'"][data-c="'+c+'"]');
  await action('new').click();
  await dialog.locator('[name=name]').fill('Montage · kopregels');
  await dialog.locator('[name=template]').selectOption('Montage');
  await dialog.getByRole('button',{name:'Aanmaken',exact:true}).click();
  await action('row').click();await action('row').click();
  await cell(0,0).dblclick();await cell(0,0).locator('textarea').fill('Kraan');
  await cell(0,0).locator('textarea').press('Enter');
  await cell(0,0).click();await cell(1,0).click({modifiers:['Shift']});
  await cell(1,0).click({button:'right'});await action('fill-down').click();
  await expect(cell(1,0)).toHaveText('Kraan');
  await cell(0,0).click({button:'right'});await action('freeze-row').click();
  await cell(0,0).click({button:'right'});await action('freeze-column').click();
  await action('save').click();await expect(dialog.getByRole('status')).toContainText('v2');
  await action('reload').click();
  await expect(cell(0,0)).toHaveClass(/pb-pinned-row/);
  await expect(cell(1,0)).toHaveClass(/pb-pinned-column/);
  await expect(cell(1,1)).not.toHaveClass(/pb-pinned/);
});
