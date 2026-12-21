import {test,expect} from '@playwright/test';
import {enableMobileEditing} from '../helpers/mobile-view.mjs';
import {dayPlanningB0} from '../helpers/dayplanning-fixture.mjs';
const ADMIN='local-admin@cws.test';
const auth=(baseURL,id='')=>({Origin:new URL(baseURL).origin,'X-CWS-Local-User-Email':ADMIN,...(id?{'X-CWS-Company':id,Cookie:'cws_company='+id}:{})});
async function open({page,context,request,baseURL},lang="nl"){
  const created=await request.post('/api/platform',{headers:auth(baseURL),data:{name:'R10 acceptance '+crypto.randomUUID(),ownerEmail:ADMIN,status:'active'}});
  expect(created.status(),await created.text()).toBe(201);const company=(await created.json()).company;
  const previous=await request.get('/api/state?payload=raw-state',{headers:auth(baseURL,company.id)});
  const seed=await request.put('/api/state',{headers:auth(baseURL,company.id),data:{baseVersion:Number(previous.headers()['x-cws-version']),state:dayPlanningB0()}});
  expect(seed.ok(),await seed.text()).toBe(true);
  expect((await context.request.post('/api/companies',{headers:auth(baseURL),data:{action:'select',companyId:company.id}})).ok()).toBe(true);
  await page.goto('/index.html?app=capaciteit-dagplanning&lang='+lang);await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');
  const f=page.frameLocator('#appFrame');await expect(f.getByTestId('dayplanning-board')).toHaveAttribute('data-ready','true');
  await page.waitForFunction(()=>CWS.getState().meta.v78PostBootIntegrityReason==='after-app-ready');
  return {f,company};
}

test('A24 Dutch board loads only the active view and handles consecutive requests once',async({page,context,baseURL,request})=>{
  const paths=[];
  page.on('request',req=>paths.push(new URL(req.url()).pathname));
  const {f}=await open({page,context,request,baseURL});
  expect(paths.filter(path=>path==='/api/companies')).toHaveLength(1);
  // The responsive adapter must recognize the generated R02 sheet and
  // never inject it again after board-specific styles, even on resize.
  const responsive='link[data-cws-r02-stylesheet="true"]';
  const shared=await page.locator(responsive).getAttribute('href');
  expect(shared).toMatch(/^\/css\/cws-bundle-[a-f0-9]{20}\.css$/);
  await expect(f.locator(responsive)).toHaveAttribute('href',shared);
  await page.setViewportSize({width:390,height:844});
  await expect(f.locator('body')).toHaveAttribute('data-cws-viewport','mobile-small');
  await page.setViewportSize({width:1280,height:720});
  await expect(f.locator('body')).toHaveAttribute('data-cws-viewport','desktop');
  await expect(f.locator(responsive)).toHaveCount(1);
  expect(paths).not.toContain('/css/r02.css');
  for (const asset of ['dayplanning_locale','smart-import-layout','smart-import-derived','smart-import-model','smart-import','smart-import-images','planboard-grid','planboard-excel']) {
    expect(paths).not.toContain('/js/core/'+asset+'.js');
  }
  await f.locator('body').evaluate(()=>Promise.all([CWSBoardGrid.open(),CWSBoardGrid.open()]));
  await expect(f.locator('.cws-board-editor[open]')).toHaveCount(1);
  expect(paths.filter(path=>path==='/js/core/planboard-grid.js')).toHaveLength(1);
  await f.locator('.cws-board-editor [data-act="close"]').click();
  await page.evaluate(()=>Promise.all([CWSSmartImport.open(),CWSSmartImport.open()]));
  await expect(page.locator('.cws-smart-import[open]')).toHaveCount(1);
  expect(paths.filter(path=>path==='/js/core/smart-import.js')).toHaveLength(1);
  await page.locator('[data-si-close]').first().click();
  await page.evaluate(()=>document.getElementById('workspaceImport').click());
  await expect(page.locator('.cws-smart-import[open]')).toHaveCount(1);
});

test('A24 legacy Excel opens its hour parser on demand without opening the new wizard',async({page,context,request,baseURL})=>{
  await open({page,context,request,baseURL});
  expect(await page.evaluate(()=>typeof window.CWSSmartImportModel)).toBe('undefined');
  await page.evaluate(()=>CWS_ExcelImport.open({legacy:true}));
  await expect(page.locator('#excelImportBackdrop.show')).toBeVisible();
  await expect(page.locator('.cws-smart-import')).toHaveCount(0);
  expect(await page.evaluate(()=>CWSSmartImportModel.hours('1,5'))).toEqual({value:1.5});
  expect(await page.evaluate(()=>CWSSmartImportModel.hours('ongeldig').error)).toBe('HOURS_INVALID');
});

test('A24 editor retries a failed dependency before opening',async({page,context,request,baseURL})=>{
  const {f}=await open({page,context,request,baseURL});
  const messages=[];
  page.on('dialog',async alert=>{messages.push(alert.message());await alert.accept();});
  await page.route('**/planboard-excel.js?*',route=>route.abort(),{times:1});
  await f.locator('body').evaluate(()=>CWSBoardGrid.open());
  expect(messages).toEqual(['Laden mislukt. Probeer het opnieuw.']);
  await expect(f.locator('.cws-board-editor')).toHaveCount(0);
  await f.locator('body').evaluate(()=>CWSBoardGrid.open());
  await expect(f.locator('.cws-board-editor[open]')).toHaveCount(1);
  expect(await f.locator('body').evaluate(()=>typeof CWSBoardExcel.open)).toBe('function');
});

for (const [lang,translation] of [['de','Plantafelansicht'],['en','Board view']]) {
  test('A24 board dictionaries register before '+lang+' rendering',async({page,context,baseURL,request})=>{
    const {f}=await open({page,context,request,baseURL},lang);
    expect(await page.evaluate(()=>CWSLocale.t('Planbordweergave'))).toBe(translation);
    expect(await f.locator('body').evaluate(()=>CWSLocale.t('Planbordweergave'))).toBe(translation);
  });
}

test('A24 publication loads only on use, recovers a failed field module and shares it with the editor',async({page,context,request,baseURL})=>{
  const paths=[];
  page.on('request',req=>paths.push(new URL(req.url()).pathname));
  const {f}=await open({page,context,request,baseURL});
  const body=f.locator('body');
  expect(await body.evaluate(()=>[typeof window.CWSBoardFields,typeof window.CWSBoardPublication])).toEqual(['undefined','undefined']);
  await page.route('**/planboard-fields.js?*',route=>route.abort(),{times:1});
  await f.locator('[data-action=publish-board]').click();
  await expect(f.locator('.dp-notice.is-error')).toContainText('Laden mislukt. Probeer het opnieuw.');
  expect(paths).not.toContain('/api/planboard-revisions');
  expect(paths).not.toContain('/js/core/planboard-grid.js');
  await body.evaluate(()=>Promise.all([CWSBoardGrid.preparePublication(),CWSBoardGrid.open()]));
  await expect(f.locator('.cws-board-editor[open]')).toHaveCount(1);
  expect(paths.filter(path=>path==='/js/core/planboard-fields.js')).toHaveLength(2);
  expect(paths.filter(path=>path==='/js/core/planboard-publication.js')).toHaveLength(1);
  expect(await body.evaluate(()=>[typeof CWSBoardFields.reader,typeof CWSBoardPublication.open,typeof CWSBoardExcel.open])).toEqual(['function','function','function']);
});

test('P31 A47 mobile week keeps a booking reachable next to or beyond the name column',async({page,context,baseURL,request})=>{
  await page.setViewportSize({width:390,height:844});
  const {f}=await open({page,context,request,baseURL});
  await enableMobileEditing(page);
  const before=await page.evaluate(()=>CWS.getState().planningAssignments);
  await f.locator('button[data-lens="people"]').click();
  await f.locator('[data-period="week"]').click();
  const timeline=f.locator('#cpRoot .dp-timeline[data-time-axis="top"]').first();
  for(const width of [320,390,768]){
    await page.setViewportSize({width,height:844});
    for(const level of [100,125,150,175,200]){
      await f.locator(level===100?'[data-action="content-normal"]':'[data-action="content-zoom-in"]').click();
      await expect(f.locator('.dp-board')).toHaveAttribute('data-content-zoom',String(level));
      await expect.poll(()=>timeline.evaluate(node=>{
        const area=node.closest('.dp-scroll'),label=node.querySelector('.dp-row-label'),task=node.querySelector('.dp-block');
        if(!label||!task||!area)return false;
        const sticky=getComputedStyle(label).left!=='auto';
        area.scrollLeft=sticky?0:label.getBoundingClientRect().width;
        area.scrollTop=0;
        const scroll=area.getBoundingClientRect(),item=task.getBoundingClientRect();
        const from=Math.max(scroll.left,item.left,label.getBoundingClientRect().right);
        const to=Math.min(scroll.right,item.right);
        const hit=document.elementFromPoint((from+to)/2,item.top+item.height/2);
        return (to-from)>108 && !!hit?.closest('.dp-block') && document.documentElement.scrollWidth<=innerWidth+1;
      }),{message:'Touch target '+width+'px at '+level+'%'}).toBe(true);
    }
  }
  expect(await page.evaluate(()=>CWS.getState().planningAssignments)).toEqual(before);
});
