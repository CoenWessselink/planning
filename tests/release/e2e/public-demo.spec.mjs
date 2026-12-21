import {enableMobileEditing} from '../helpers/mobile-view.mjs';
import {test,expect} from '@playwright/test';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {DEMO_SECTORS,isDemoSector} from '../../../demo/functions/_demo_core.js';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../../..');
const injections='<link rel="stylesheet" href="/css/demo.css?v=20261203-branches-languages"><script src="/js/core/locale.js?v=20261203-branches-languages"></script><script src="/js/demo/locale.js?v=20261213-workflows-r01"></script><script src="/js/demo/config.js?v=20261203-branches-languages"></script><script src="/js/demo/fixtures.js?v=20261203-branches-languages"></script><script src="/js/demo/runtime.js?v=20261213-workflows-r01"></script>';
const sessions=new Map(),apiHits=[];let server,origin;
const payload=id=>({ok:true,session:{id,selectedSector:sessions.get(id)||null,expiresAt:new Date(Date.now()+3600000).toISOString()},sectors:DEMO_SECTORS});
test.beforeAll(async()=>{
  server=createServer(async(req,res)=>{
    try{
      const url=new URL(req.url,'http://localhost'),pathname=url.pathname;
      const id=/\bdemo_test_session=([^;]+)/.exec(req.headers.cookie||'')?.[1];
      const json=(data,status=200)=>{res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(data));};
      if(pathname.startsWith('/api/')){
        apiHits.push({path:pathname,method:req.method,id});
        if(pathname==='/api/demo/session')return id?json(payload(id)):json({ok:false,error:'Demotoegang ontbreekt.'},401);
        if(pathname==='/api/demo/sector'&&req.method==='POST'&&id){let raw='';for await(const chunk of req)raw+=chunk;const {sector}=JSON.parse(raw);if(!isDemoSector(sector))return json({ok:false},400);sessions.set(id,sector);return json(payload(id));}
        return json({ok:false,error:'Niet beschikbaar'},404);
      }
      if(pathname==='/js/demo/config.js'){res.writeHead(200,{'Content-Type':'text/javascript'});return res.end('window.CWS_DEMO_CONFIG=Object.freeze({build:"cws-public-demo-v1",websiteUrl:"https://website.example.test/",signupUrl:"https://app.example.test/aanmelden/"});');}
      let filename=['/','/app/','/app/index.html'].includes(pathname)?'index.html':pathname==='/keuze/'?'demo/keuze/index.html':pathname==='/start/'?'demo/start/index.html':pathname.replace(/^\//,'');
      const full=path.resolve(root,filename);if(!full.startsWith(root+path.sep))return json({ok:false},404);
      let bytes=await readFile(full);const extension=path.extname(full);
      if(extension==='.html'&&!filename.startsWith('demo/'))bytes=Buffer.from(bytes.toString().replace(/<head>/i,'<head>'+injections));
      res.writeHead(200,{'Content-Type':({'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.woff':'font/woff','.woff2':'font/woff2','.png':'image/png','.webp':'image/webp'})[extension]||'application/octet-stream','Cache-Control':'no-store'});res.end(bytes);
    }catch{res.writeHead(404);res.end('Not found');}
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));origin=`http://127.0.0.1:${server.address().port}`;
});
test.afterAll(async()=>{if(server)await new Promise(resolve=>server.close(resolve));});
async function visitor(browser,id,options={}){
  const context=await browser.newContext({viewport:{width:1440,height:1000},...options});await context.addCookies([{name:'demo_test_session',value:id,url:origin}]);return {context,page:await context.newPage()};
}
async function choose(page,sector,language){await page.goto(origin+'/keuze/'+(language?'?lang='+language:''));await page.locator(`[data-demo-sector="${sector}"]`).click();await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');await expect(page.locator('#cwsDemoBar')).toBeVisible();}
async function module(page,name){await page.evaluate(name=>Router.loadApp(name),name);await expect(page.locator('#appFrame')).toHaveAttribute('data-loaded-app',name);return page.frameLocator('#appFrame');}
async function addProject(page,number,name){const frame=await module(page,'projecten');await frame.locator('#newProject').click();await frame.locator('#npNr').fill(number);await frame.locator('#npName').fill(name);await frame.locator('#npSave').click();await expect(frame.locator('#rows')).toContainText(number);expect(await page.evaluate(()=>CWS.persistNow('demo-browser-proof'))).toBe(true);}

test('demo editing, reload, three-sector switching and reset preserve the right local example',async({browser},testInfo)=>{
  const {context,page}=await visitor(browser,'demo-edit-'+testInfo.workerIndex),errors=[];page.on('pageerror',error=>errors.push(String(error)));
  await choose(page,'staalbouwer');await expect(page.frameLocator('#appFrame').locator('#tableRows tr[data-id]')).toHaveCount(9);
  expect(await page.evaluate(()=>Object.keys(CWS.getState().gantt.hoursByDay).length)).toBeGreaterThan(0);
  await addProject(page,'TRY-1','Mijn demo wijziging');await page.reload();await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');expect(await page.evaluate(()=>CWS.getStateMetrics().projectCount)).toBe(4);
  await page.getByRole('button',{name:'Andere demo kiezen',exact:true}).click();await page.locator('[data-demo-sector="aannemer"]').click();await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');expect(await page.evaluate(()=>CWS.getStateMetrics().projectCount)).toBe(3);
  await addProject(page,'BUILD-1','Bouwvoorbeeld bewaren');
  await choose(page,'projectontwikkelaar');expect(await page.evaluate(()=>CWS.getState().projects.byId['ON-DEMO-1'].name)).toBe('Woonkwartier Parkzicht');
  await choose(page,'staalbouwer');expect(await page.evaluate(()=>CWS.getStateMetrics().projectCount)).toBe(4);
  page.once('dialog',dialog=>dialog.accept());await page.getByRole('button',{name:'Opnieuw beginnen',exact:true}).click();expect(await page.evaluate(()=>CWS.getStateMetrics().projectCount)).toBe(3);
  await choose(page,'aannemer');expect(await page.evaluate(()=>CWS.getStateMetrics().projectCount)).toBe(4);expect(await page.evaluate(()=>Object.values(CWS.getState().projects.byId).some(p=>p.name==='Bouwvoorbeeld bewaren'))).toBe(true);
  await module(page,'capaciteit');await expect(page.frameLocator('#appFrame').locator('#matrix')).toBeVisible();await page.screenshot({path:testInfo.outputPath('demo-capaciteit-desktop.png'),fullPage:true});
  expect(errors).toEqual([]);await context.close();
});

test('separate visitors never share edits; production API reads and writes are blocked even inside modules',async({browser},testInfo)=>{
  const a=await visitor(browser,'demo-a-'+testInfo.workerIndex),b=await visitor(browser,'demo-b-'+testInfo.workerIndex);
  await choose(a.page,'staalbouwer');await addProject(a.page,'PRIVATE-DEMO','Alleen bezoeker A');
  await choose(b.page,'staalbouwer');expect(await b.page.evaluate(()=>CWS.getStateMetrics().projectCount)).toBe(3);
  const blocked=await a.page.evaluate(async()=>Promise.all(['/api/state','/api/users','/api/files','/api/billing/checkout','https://planning-cop.pages.dev/api/state'].map(async url=>({url,status:(await fetch(url)).status}))));expect(blocked.every(result=>result.status===403)).toBe(true);
  const frame=a.page.frames().find(frame=>frame.url().includes('laag3_projecten'));
  expect(await frame.evaluate(async()=>({read:(await fetch('/api/state')).status,write:(await fetch('/api/users',{method:'POST',body:'{}'})).status}))).toEqual({read:403,write:403});
  expect(apiHits.filter(hit=>!hit.path.startsWith('/api/demo/'))).toEqual([]);
  await a.context.close();await b.context.close();
});

test('the separate demo never offers Cloudflare account logout',async({browser},testInfo)=>{
  const {context,page}=await visitor(browser,'demo-no-account-logout-'+testInfo.workerIndex),accessRequests=[];
  page.on('request',request=>{if(new URL(request.url()).pathname.startsWith('/cdn-cgi/access/'))accessRequests.push(request.url());});
  await choose(page,'staalbouwer');
  await expect(page.locator('#logoutButton')).toBeHidden();
  await page.setViewportSize({width:390,height:844});await expect(page.locator('#logoutButton')).toBeHidden();
  await expect(page.getByRole('button',{name:'Andere demo kiezen',exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Andere demo kiezen',exact:true}).click();
  await expect(page.locator('[data-demo-sector]')).toHaveCount(11);expect(accessRequests).toEqual([]);
  await context.close();
});

test('mobile chooser and tour fit the viewport; unavailable session never boots a local company',async({browser},testInfo)=>{
  const {context,page}=await visitor(browser,'demo-mobile-'+testInfo.workerIndex,{viewport:{width:390,height:844},isMobile:true,hasTouch:true});
  await page.goto(origin+'/keuze/');await expect(page.locator('[data-demo-sector]')).toHaveCount(11);expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);await page.screenshot({path:testInfo.outputPath('demo-keuze-mobile.png'),fullPage:true});
  await page.locator('[data-demo-sector="projectontwikkelaar"]').click();await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');await page.getByRole('button',{name:'Rondleiding',exact:true}).click();await expect(page.locator('#demoTour')).toContainText('Verplaats een taak');await page.getByRole('button',{name:'Volgende',exact:true}).click();await expect(page.locator('#demoTour')).toContainText('Bekijk wat er verandert');
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);await page.screenshot({path:testInfo.outputPath('demo-capaciteit-mobile.png'),fullPage:true});await context.close();
  const missing=await browser.newContext();const noSession=await missing.newPage();await noSession.goto(origin+'/app/');await expect(noSession.locator('.demo-expired')).toBeVisible();await expect(noSession.locator('body')).not.toHaveAttribute('data-cws-ready','true');expect(await noSession.evaluate(()=>window.CWS?.storageStatus?.stateSource)).not.toBe('demo');await missing.close();
});

test('four released demo modules and the daily planning shortcut open without script errors or production API traffic',async({browser},testInfo)=>{
  const {context,page}=await visitor(browser,'demo-modules-'+testInfo.workerIndex,{viewport:{width:1680,height:1000}}),errors=[],moduleDocuments=[];
  page.on('pageerror',error=>errors.push(String(error)));
  page.on('request',request=>{const pathname=new URL(request.url()).pathname;if(request.resourceType()==='document'&&pathname.startsWith('/layers/'))moduleDocuments.push(pathname);});
  const released=['projecten','gantt','capaciteit','instellingen'];
  const topNavigation=[...released,'capaciteit-dagplanning'];
  const shortcuts=['projecten','gantt','capaciteit','capaciteit-dagplanning','instellingen'];
  const unreleased=['dashboard','afdelingsplanning','werkvoorraad','resources','conflicten','mijnwerk','rollenrechten','projectoverzicht','planbord','rapporten','importexport','audit','preflight','projectplanning','transport'];
  try{
    await choose(page,'staalbouwer');
    await expect(page.locator('[data-top-app]:visible')).toHaveCount(topNavigation.length);
    expect(await page.locator('[data-top-app]:visible').evaluateAll(nodes=>nodes.map(node=>node.dataset.topApp))).toEqual(topNavigation);
    for(const name of shortcuts){
      await page.locator('#openApps').click();
      await expect(page.locator('#appsGrid [data-app-id]:visible')).toHaveCount(shortcuts.length);
      expect(await page.locator('#appsGrid [data-app-id]:visible').evaluateAll(nodes=>nodes.map(node=>node.dataset.appId))).toEqual(shortcuts);
      await page.locator(`#appsGrid [data-app-id="${name}"]`).click();
      await expect(page.locator('#appFrame')).toHaveAttribute('data-loaded-app',name);
      const frame=page.frameLocator('#appFrame');
      await expect(frame.locator('body')).not.toBeEmpty();
      await expect(frame.locator('body')).not.toContainText('Opstarten is niet voltooid');
      if(name==='instellingen')await expect(frame.locator('.demo-feature-note')).toBeVisible();
    }
    const settingsFrame=await page.locator('#appFrame').getAttribute('src');
    for(const name of unreleased){
      expect(await page.evaluate(name=>{Router.loadApp(name);return {allowed:CWSCompany.moduleAllowed(name),active:Router.getActiveApp()};},name)).toEqual({allowed:false,active:'instellingen'});
      await expect(page.locator('#appFrame')).toHaveAttribute('data-loaded-app','instellingen');
      await expect(page.locator('#appFrame')).toHaveAttribute('src',settingsFrame);
    }
    // Hashes are read at boot. Reload each bookmark so this tests the actual
    // entry route rather than an unchanged frame after a hash-only navigation.
    for(const name of [...shortcuts,...unreleased]){
      await page.goto(origin+'/app/#'+name);
      await page.reload();
      await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');
      await expect(page.locator('#appFrame')).toHaveAttribute('data-loaded-app',shortcuts.includes(name)?name:'projecten');
      await expect(page.locator('#cwsDemoBar')).toBeVisible();
    }
    const releasedDocuments=['/layers/laag3_projecten.html','/layers/laag4_gantt.html','/layers/laag5_capaciteit.html','/layers/laag14_afdelingsplanning.html','/layers/laag10_instellingen.html'];
    expect(moduleDocuments.filter(document=>!releasedDocuments.includes(document))).toEqual([]);
    expect(errors).toEqual([]);expect(apiHits.filter(hit=>!hit.path.startsWith('/api/demo/'))).toEqual([]);
  }finally{await context.close();}
});

test('branch discovery supports searching, groups and a validated preselection without opening it',async({browser},testInfo)=>{
  const {context,page}=await visitor(browser,'demo-discovery-'+testInfo.workerIndex);
  try{
    await page.goto(origin+'/keuze/?sector=installateur&lang=en');
    await expect(page.locator('[data-demo-sector]')).toHaveCount(11);
    await expect(page.locator('[data-demo-card]').first()).toHaveAttribute('data-demo-card','installateur');
    await expect(page.locator('#demoChoiceHint')).toContainText('Building services contractor');
    expect(await page.evaluate(()=>CWSDemo.getSector())).toBeNull();
    await page.getByLabel('Search your industry or type of work').fill('interieur');
    await expect(page.locator('[data-demo-card]:visible')).toHaveCount(1);
    await expect(page.locator('[data-demo-card="interieurbouwer"]')).toBeVisible();
    await expect(page.locator('#demoResultsStatus')).toHaveText('1 of 11 industries');
    await page.getByLabel('Search your industry or type of work').fill('');
    await page.getByRole('button',{name:'Production & assembly',exact:true}).click();
    await expect(page.locator('[data-demo-card]:visible')).toHaveCount(4);
    await page.getByLabel('Search your industry or type of work').fill('qwerty-geen-branche');
    await expect(page.locator('#demoNoResults')).toBeVisible();
    await page.getByLabel('Search your industry or type of work').fill('');
    await page.getByRole('button',{name:'All industries',exact:true}).click();
    await page.locator('[data-demo-sector="installateur"]').click();
    await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');
    expect(new URL(page.url()).searchParams.get('lang')).toBe('en');
    expect(await page.evaluate(()=>CWSDemo.getSector())).toBe('installateur');
    await page.getByRole('button',{name:'Choose another demo',exact:true}).click();
    expect(new URL(page.url()).searchParams.get('lang')).toBe('en');
    await expect(page.locator('[data-demo-card]').first()).toHaveAttribute('data-demo-card','installateur');
    await page.goto(origin+'/keuze/?sector=constructor');
    await expect(page.locator('[data-demo-sector]')).toHaveCount(11);
    await expect(page.locator('#demoChoiceHint')).toBeHidden();
    await expect(page.locator('[data-demo-card][data-recommended="true"]')).toHaveCount(0);
    await page.screenshot({path:testInfo.outputPath('eleven-demo-branches-desktop.png'),fullPage:true});
  }finally{await context.close();}
});

for(const language of ['nl','en','de'])test(`each added branch opens its own projects, phases and relevant tour in ${language}`,async({browser},testInfo)=>{
  test.setTimeout(90000);
  const {context,page}=await visitor(browser,'demo-branches-'+language+'-'+testInfo.workerIndex),errors=[];
  page.on('pageerror',error=>errors.push(String(error)));
  const ui={nl:{tour:'Rondleiding',next:'Volgende',close:'Rondleiding sluiten',step2:'2. Bekijk de uren',step3:'3. Bekijk de mensen',step4:'4. Bespreek de planning',capacity:'Kies Week'},en:{tour:'Guided tour',next:'Next',close:'Close tour',step2:'2. Review the hours',step3:'3. Review the people',step4:'4. Discuss the schedule',capacity:'Choose Week'},de:{tour:'Rundgang',next:'Weiter',close:'Rundgang schließen',step2:'2. Die Stunden',step3:'3. Die Mitarbeiter',step4:'4. Die Planung',capacity:'Wählen Sie Woche'}}[language];
  const examples=[
    ['installateur','IN','Renovatie techniekruimte','Kabelwegen en aansluitingen monteren'],
    ['machinebouwer','MB','Ombouw verpakkingsmachine','Machine en modules assembleren'],
    ['interieurbouwer','IB','Balie en maatwerkkasten','Inmeten en tekenwerk uitwerken'],
    ['prefab','PF','Prefab dakdelen uitbreiding','Elementen per bouwdeel produceren'],
    ['dak-gevel','DG','Dakrenovatie werkplaats','Dakvlakken monteren en afwerken'],
    ['infra','GW','Riolering bedrijventerrein','Grondwerk per werkvak uitvoeren'],
    ['engineering','EN','Tekenwerk installatieframe','Uitgangspunten verzamelen en afstemmen'],
    ['onderhoud','OH','Onderhoud bedrijfspand West','Werkzaamheden per ruimte uitvoeren']
  ];
  try{
    for(const [id,prefix,project,task] of examples){
      await page.goto(origin+'/keuze/?lang='+language);
      await expect(page.locator('[data-demo-sector]')).toHaveCount(11);
      expect(await page.evaluate(()=>CWSLocale.missing())).toEqual([]);
      await page.locator(`[data-demo-sector="${id}"]`).click();
      await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');
      expect(new URL(page.url()).searchParams.get('lang')).toBe(language);
      expect(await page.evaluate(id=>CWS.getState().projects.byId[id].name,prefix+'-DEMO-2')).toBe(project);
      await expect(page.frameLocator('#appFrame').locator('#tableRows tr[data-id]')).toHaveCount(9);
      await page.getByRole('button',{name:ui.tour,exact:true}).click();
      await expect(page.locator('#demoTour')).toContainText(project);
      await expect(page.locator('#demoTour')).toContainText(task);
      await page.getByRole('button',{name:ui.next,exact:true}).click();
      await expect(page.locator('#demoTour h2')).toContainText(ui.step2);
      await expect(page.locator('#appFrame')).toHaveAttribute('data-loaded-app','capaciteit');
      await expect(page.locator('#demoTour p')).toContainText(ui.capacity);
      await page.getByRole('button',{name:ui.next,exact:true}).click();
      await expect(page.locator('#demoTour h2')).toContainText(ui.step3);
      await expect(page.locator('#appFrame')).toHaveAttribute('data-loaded-app','capaciteit-dagplanning');
      await page.getByRole('button',{name:ui.next,exact:true}).click();
      await expect(page.locator('#demoTour h2')).toContainText(ui.step4);
      await expect(page.locator('#appFrame')).toHaveAttribute('data-loaded-app','projecten');
      await expect(page.locator('#demoTour p')).toContainText(project);
      await page.getByRole('button',{name:ui.close,exact:true}).click();
    }
    expect(errors).toEqual([]);
  }finally{await context.close();}
});

test('edits in added branches survive reloads and reset only the selected branch',async({browser},testInfo)=>{
  const {context,page}=await visitor(browser,'demo-new-edit-'+testInfo.workerIndex);
  try{
    await choose(page,'installateur');await addProject(page,'INSTALL-ONLY','Eigen installatievoorbeeld');
    await page.reload();await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');
    expect(await page.evaluate(()=>CWS.getStateMetrics().projectCount)).toBe(4);
    await choose(page,'onderhoud');expect(await page.evaluate(()=>CWS.getStateMetrics().projectCount)).toBe(3);
    await addProject(page,'RENOVATE-ONLY','Eigen renovatievoorbeeld');
    await choose(page,'installateur');expect(await page.evaluate(()=>CWS.getStateMetrics().projectCount)).toBe(4);
    page.once('dialog',dialog=>dialog.accept());await page.getByRole('button',{name:'Opnieuw beginnen',exact:true}).click();
    expect(await page.evaluate(()=>CWS.getStateMetrics().projectCount)).toBe(3);
    await choose(page,'onderhoud');expect(await page.evaluate(()=>Object.values(CWS.getState().projects.byId).some(p=>p.name==='Eigen renovatievoorbeeld'))).toBe(true);
  }finally{await context.close();}
});

for(const [width,height] of [[375,667],[390,844],[430,932]])test('phone '+width+' keeps Gantt save and the project board accessible',async({browser},testInfo)=>{
  const {context,page}=await visitor(browser,'demo-editor-'+width+'-'+testInfo.workerIndex,{viewport:{width,height},isMobile:true,hasTouch:true});
  try{
    await choose(page,'staalbouwer');
    const frame=page.frameLocator('#appFrame');
    const nav=page.locator('#mobileTop'),signup=page.locator('#cwsDemoBar a.demo-primary');
    await expect(signup).toBeVisible();
    await expect(nav).toBeVisible();
    const bar=await page.locator('#cwsDemoBar').boundingBox();
    expect((await nav.boundingBox()).y).toBeGreaterThanOrEqual(bar.y+bar.height);
    await signup.click({trial:true});
    await enableMobileEditing(page);
    await frame.locator('[data-mobile-view="list"]').click();
    await frame.locator('button.mobile-gantt-open:visible').filter({hasText:'Staalconstructie produceren'}).first().click();
    await frame.locator('#mName').fill('Constructie bewerkt');
    const save=frame.locator('#modalSave');
    await expect(save).toBeVisible();
    const box=await save.boundingBox();
    expect(box.y+box.height).toBeLessThanOrEqual(height);
    await save.click();
    await expect(frame.locator('button.mobile-gantt-open:visible').filter({hasText:'Constructie bewerkt'}).first()).toBeVisible();
    await nav.locator('[data-mobile-action=navigation]').click();
    await page.locator('#mobileSheet [data-destination=projecten]').click();
    const board=frame.locator('[data-open-board]').first();
    await expect(board).toBeVisible();
    expect(await frame.locator('.mobile-projects-view').evaluate(node=>node.scrollWidth<=node.clientWidth)).toBe(true);
    const projectId=await board.getAttribute('data-open-board');
    expect(projectId).toBeTruthy();
    await board.click();
    await expect(page.locator('#appFrame')).toHaveAttribute('data-loaded-app','capaciteit-dagplanning');
    expect(await page.evaluate(()=>CWS.getState().ui.dayPlanningBoard)).toMatchObject({layout:'classic',datedPeriod:'week',projectId});
  }finally{await context.close();}
});

test('Planbord is searchable as Dagplanning and CSV preserves negative numbers and protects text',async({browser},testInfo)=>{
  const {context,page}=await visitor(browser,'demo-board-csv-'+testInfo.workerIndex);
  try{
    await choose(page,'staalbouwer');
    await page.locator('#openApps').click();
    await page.locator('#appsSearch').fill('Dagplanning');
    const board=page.locator('#appsGrid [data-app-id="capaciteit-dagplanning"]');
    await expect(board).toContainText('Planbord');
    await board.click();
    await expect(page.locator('#appFrame')).toHaveAttribute('data-loaded-app','capaciteit-dagplanning');
    const frame=await module(page,'capaciteit');
    const downloading=page.waitForEvent('download');
    await frame.locator('#exportBtn').click();
    const csv=await readFile(await (await downloading).path(),'utf8');
    expect(csv).toMatch(/,-\d+(?:\.\d+)?(?:,|\r?$)/m);
    expect(csv).not.toMatch(/,'-\d+(?:\.\d+)?(?:,|\r?$)/m);
    expect(await page.evaluate(()=>[-9.6,'-9.6','-2+3',' @cmd','=1+1','+1'].map(UI.neutralizeSpreadsheetFormula)))
      .toEqual(['-9.6',"'-9.6","'-2+3","' @cmd","'=1+1","'+1"]);
  }finally{await context.close();}
});

test('Nieuw project in Gantt blijft na herladen in de eigen demo beschikbaar',async({browser},info)=>{
  const {context,page}=await visitor(browser,'demo-project-'+info.workerIndex);
  try{
    await choose(page,'staalbouwer');
    const f=page.frameLocator('#appFrame');
    await f.locator('#newProject').click();
    await f.locator('#npNr').fill('PROEF-42');
    await f.locator('#npName').fill('Aanbouw');
    await f.locator('#npSave').click();
    await expect(f.locator('#projectSel')).toHaveValue('PROEF-42');
    await page.reload();
    await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');
    expect(await page.evaluate(()=>CWS.getState().projects.byId['PROEF-42'].name)).toBe('Aanbouw');
  }finally{await context.close();}
});

for(const [lang,saved,undone] of [
  ['nl','Import alleen in deze browser opgeslagen.','Import teruggedraaid. De wijziging is alleen in deze browser opgeslagen.'],
  ['en','Import saved only in this browser.','Import undone. The change was saved only in this browser.'],
  ['de','Import nur in diesem Browser gespeichert.','Import rückgängig gemacht. Die Änderung wurde nur in diesem Browser gespeichert.']
])test('demo import and undo report browser-only storage in '+lang,async({browser})=>{
  const id='import-'+lang,{context,page}=await visitor(browser,id);
  try{
    await choose(page,'staalbouwer',lang);await module(page,'projecten');
    await page.locator('#workspaceImport').click();
    const dialog=page.locator('.cws-smart-import'),next=dialog.locator('[data-si-next]');
    const count=()=>page.evaluate(()=>Object.values(CWS.getState().projects.byId).filter(p=>p.nr==='TEST-384').length);
    await dialog.locator('[data-si-paste]').fill('Projectnummer\tProjectnaam\tUren\nTEST-384\tProefhal\t40');
    await dialog.locator('[data-si-use-paste]').click();
    for(let i=0;i<5;i++)await next.click();
    await expect(dialog.locator('.si-summary')).toHaveText(saved);
    expect(await count()).toBe(1);
    await dialog.locator('[data-si-undo]').click();
    await expect(dialog.locator('.si-summary')).toHaveText(undone);
    await expect(dialog).not.toContainText(/centraal|centrally|zentral/i);
    await page.reload();await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');
    expect(await count()).toBe(0);
    expect(apiHits.filter(hit=>hit.id===id&&hit.method!=='GET'&&hit.path!=='/api/demo/sector')).toEqual([]);
  }finally{await context.close();}
});

test('browser-only import and undo can retry a failed confirmation without replaying the edit',async({browser})=>{
  const {context,page}=await visitor(browser,'import-retry');
  try{
    await choose(page,'staalbouwer','nl');await module(page,'projecten');
    await page.locator('#workspaceImport').click();
    const dialog=page.locator('.cws-smart-import'),next=dialog.locator('[data-si-next]'),undo=dialog.locator('[data-si-undo]');
    await dialog.locator('[data-si-paste]').fill('Projectnummer\tProjectnaam\nTEST-385\tControlehal');
    await dialog.locator('[data-si-use-paste]').click();
    for(let i=0;i<4;i++)await next.click();
    // The local mutation writes once, then persistNow confirms the resulting state.
    const failConfirmation=()=>page.evaluate(()=>{
      const original=Storage.prototype.setItem,key=CWSDemo.storagePrefix()+'state';let writes=0;
      Storage.prototype.setItem=function(name,value){
        if(this===localStorage&&name===key&&++writes===2){
          Storage.prototype.setItem=original;
          throw new DOMException('Storage full','QuotaExceededError');
        }
        return original.call(this,name,value);
      };
    });
    const count=()=>page.evaluate(()=>Object.values(CWS.getState().projects.byId).filter(p=>p.nr==='TEST-385').length);
    await failConfirmation();await next.click();
    await expect(dialog.locator('[data-si-error]')).toHaveText('Opslaan in deze browser is niet gelukt. Kies Opnieuw opslaan.');
    await next.click();await expect(dialog.locator('.si-summary')).toHaveText('Import alleen in deze browser opgeslagen.');
    expect(await count()).toBe(1);
    await failConfirmation();await undo.click();
    await expect(dialog.locator('[data-si-error]')).toHaveText('Opslaan in deze browser is mislukt. Kies nogmaals ‘Deze import terugdraaien’.');
    await undo.click();await expect(undo).toBeDisabled();
    await expect(dialog.locator('[data-si-error]')).toBeEmpty();
    await expect(dialog.locator('.si-summary')).toContainText('Import teruggedraaid.');
    await page.reload();await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');
    expect(await count()).toBe(0);
  }finally{await context.close();}
});
