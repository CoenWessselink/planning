import {test,expect} from '@playwright/test';
import {startDemoGatewayHarness} from '../helpers/demo-server.mjs';
import {DEMO_COOKIE} from '../../../demo/functions/_demo_core.js';

let harness;
test.beforeAll(async()=>{harness=await startDemoGatewayHarness();});
test.afterAll(async()=>{await harness?.stop();});

async function visitor(browser,options={}){
  const context=await browser.newContext({viewport:{width:1440,height:1000},...options});
  const external=[];
  // This is an egress firewall only: no local endpoint response is mocked.
  await context.route('**/*',route=>{
    const url=new URL(route.request().url());
    if(['http:','https:'].includes(url.protocol)&&![harness.publicOrigin,harness.demoOrigin].includes(url.origin)){
      external.push(url.origin+url.pathname);return route.abort('blockedbyclient');
    }
    return route.continue();
  });
  const page=await context.newPage(),errors=[];page.on('pageerror',error=>errors.push(String(error)));
  return {context,page,errors,external};
}
const apiResponse=(page,origin,pathname)=>page.waitForResponse(response=>new URL(response.url()).origin===origin&&new URL(response.url()).pathname===pathname);
async function requestAccess(page,suffix){
  const requestStart=harness.requests.length;
  await page.getByRole('textbox',{name:'Naam *',exact:true}).fill('Gateway bezoeker '+suffix);
  await page.getByRole('textbox',{name:'Bedrijf *',exact:true}).fill('Fictieve gateway werkplaats '+suffix);
  await page.getByRole('textbox',{name:'Zakelijk e-mailadres *',exact:true}).fill('gateway-'+suffix+'@example.test');
  await page.locator('[name=acceptPrivacy]').check();
  const created=apiResponse(page,harness.publicOrigin,'/api/demo/request'),exchanged=apiResponse(page,harness.demoOrigin,'/api/demo/exchange');
  await page.getByRole('button',{name:'Demo aanvragen en openen',exact:true}).click();
  const [response,exchangeResponse]=await Promise.all([created,exchanged]);
  expect(response.status()).toBe(201);expect(exchangeResponse.status()).toBe(200);
  const saved=harness.mainDb.sqlite.prepare('SELECT id FROM cws_enquiries WHERE email=?').get('gateway-'+suffix+'@example.test');
  const result=harness.handoffFor(saved.id);expect(result?.ok).toBe(true);
  await harness.settle();
  expect(harness.requests.slice(requestStart).filter(row=>row.activation)).toEqual([
    {surface:'website',method:'POST',path:'/api/demo/request',status:204,activation:true,hasDemoCookie:false}
  ]);
  const session=harness.demoDb.sqlite.prepare('SELECT created_at,expires_at FROM demo_sessions WHERE enquiry_id=?').get(saved.id);
  expect(session.expires_at-session.created_at).toBe(7*24*60*60);
  expect(harness.mainDb.sqlite.prepare('SELECT * FROM cws_demo_activations WHERE enquiry_id=?').all(saved.id)).toEqual([
    {enquiry_id:saved.id,activated_at:session.created_at,ends_at:session.expires_at,mail_status:'not_configured'}
  ]);
  await expect(page).toHaveURL(harness.demoOrigin+'/keuze/');
  await expect(page.locator('[data-demo-sector]')).toHaveCount(11);
  // Playwright's URL filter omits Secure cookies on http even though Chromium
  // correctly treats loopback as trustworthy and sends the cookie itself.
  expect((await page.context().cookies()).find(cookie=>cookie.name===DEMO_COOKIE)).toMatchObject({httpOnly:true,secure:true,sameSite:'Lax',path:'/'});
  return result;
}
async function selectSector(page,id){
  const response=apiResponse(page,harness.demoOrigin,'/api/demo/sector');
  await page.locator('[data-demo-sector="'+id+'"]').click();
  expect((await response).status()).toBe(200);
  await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');
  await expect(page.locator('#cwsDemoBar')).toBeVisible();
  expect(await page.evaluate(()=>CWSDemo.getSector())).toBe(id);
}
async function addLocalProject(page){
  await page.evaluate(()=>Router.loadApp('projecten'));
  await expect(page.locator('#appFrame')).toHaveAttribute('data-loaded-app','projecten');
  const frame=page.frameLocator('#appFrame');
  await frame.locator('#newProject').click();await frame.locator('#npNr').fill('GW-ONLY');
  await frame.locator('#npName').fill('Alleen in deze fictieve demo');await frame.locator('#npSave').click();
  await expect(frame.locator('#rows')).toContainText('GW-ONLY');
  expect(await page.evaluate(()=>CWS.persistNow('gateway-browser-proof'))).toBe(true);
}

test('real demo request, signed grant, secure session, app edit and replay stay separated from the main planning',async({browser},testInfo)=>{
  test.setTimeout(60000);
  const first=await visitor(browser);let replay;
  try{
    await first.page.goto(harness.publicOrigin+'/demo/aanvragen/');
    const result=await requestAccess(first.page,'desktop');
    const saved=harness.mainDb.sqlite.prepare('SELECT * FROM cws_enquiries WHERE id=?').get(result.id);
    expect(saved).toMatchObject({name:'Gateway bezoeker desktop',company:'Fictieve gateway werkplaats desktop',email:'gateway-desktop@example.test',interest:'demo',status:'new'});
    expect(harness.mainDb.sqlite.prepare('SELECT privacy_version FROM cws_demo_requests WHERE enquiry_id=?').get(result.id)).toMatchObject({privacy_version:'cws-privacy-2026-12-03-v1'});
    const sessionRow=harness.demoDb.sqlite.prepare('SELECT id,enquiry_id,selected_sector FROM demo_sessions WHERE enquiry_id=?').get(result.id);
    expect(sessionRow.selected_sector).toBeNull();
    const cookies=await first.context.cookies(),cookie=cookies.find(value=>value.name===DEMO_COOKIE);
    expect(cookie).toMatchObject({domain:'127.0.0.1',path:'/',httpOnly:true,secure:true,sameSite:'Lax'});
    const publicCheck=await first.context.newPage();
    await publicCheck.goto(harness.publicOrigin+'/demo/aanvragen/');await publicCheck.close();
    expect(harness.requests.filter(request=>request.surface==='website').every(request=>!request.hasDemoCookie)).toBe(true);
    expect(await first.page.evaluate(name=>document.cookie.includes(name+'='),DEMO_COOKIE)).toBe(false);
    expect(new URL(first.page.url()).hash).toBe('');
    await selectSector(first.page,'staalbouwer');
    expect(harness.demoDb.sqlite.prepare('SELECT selected_sector FROM demo_sessions WHERE id=?').get(sessionRow.id).selected_sector).toBe('staalbouwer');
    await addLocalProject(first.page);await first.page.reload();
    await expect(first.page.locator('body')).toHaveAttribute('data-cws-ready','true');
    expect(await first.page.evaluate(()=>CWSDemo.getSector())).toBe('staalbouwer');
    expect(await first.page.evaluate(()=>Object.values(CWS.getState().projects.byId).some(project=>project.nr==='GW-ONLY'))).toBe(true);

    const requestCount=harness.requests.length;
    const blocked=await first.page.evaluate(async publicOrigin=>{
      const inputs=[['/api/state','GET'],['/api/users','POST'],['/api/billing/checkout','POST'],[publicOrigin+'/api/state','POST']];
      return Promise.all(inputs.map(async([url,method])=>({url,method,status:(await fetch(url,{method,...(method==='POST'?{body:'{}'}:{})})).status})));
    },harness.publicOrigin);
    expect(blocked.map(result=>result.status)).toEqual([403,403,403,403]);
    expect(harness.requests.slice(requestCount).filter(request=>request.path.startsWith('/api/')&&!request.path.startsWith('/api/demo/'))).toEqual([]);
    expect(harness.snapshotMain()).toBe(harness.mainBefore);

    // The real middleware blocks server calls even without the frontend guard.
    const unavailable=await first.context.request.post(harness.demoOrigin+'/api/billing/checkout',{data:{}});
    expect(unavailable.status()).toBe(404);expect((await unavailable.json()).code).toBe('DEMO_API_UNAVAILABLE');

    const sessionsBefore=harness.demoDb.sqlite.prepare('SELECT COUNT(*) AS n FROM demo_sessions').get().n;
    const replayStart=harness.requests.length;
    replay=await visitor(browser);
    const rejected=apiResponse(replay.page,harness.demoOrigin,'/api/demo/exchange');
    await replay.page.goto(result.handoffUrl);
    const rejectedResponse=await rejected;expect(rejectedResponse.status()).toBe(409);
    expect((await rejectedResponse.json()).code).toBe('DEMO_GRANT_USED');
    await expect(replay.page.getByRole('heading',{level:1})).toHaveText('We konden je demo niet openen');
    await expect(replay.page.locator('[data-demo-sector]')).toHaveCount(0);
    expect(harness.demoDb.sqlite.prepare('SELECT COUNT(*) AS n FROM demo_sessions').get().n).toBe(sessionsBefore);
    expect((await replay.context.cookies()).some(value=>value.name===DEMO_COOKIE)).toBe(false);
    expect(new URL(replay.page.url()).hash).toBe('');

    // Reopening the link in its existing browser resumes the same real session.
    await first.page.goto(result.handoffUrl);await expect(first.page).toHaveURL(harness.demoOrigin+'/keuze/');
    await expect(first.page.locator('[data-demo-sector]')).toHaveCount(11);
    expect(harness.demoDb.sqlite.prepare('SELECT COUNT(*) AS n FROM demo_sessions').get().n).toBe(sessionsBefore);
    expect(harness.demoDb.sqlite.prepare('SELECT selected_sector FROM demo_sessions WHERE id=?').get(sessionRow.id).selected_sector).toBe('staalbouwer');
    await harness.settle();
    expect(harness.requests.slice(replayStart).filter(row=>row.activation)).toEqual([]);
    expect(harness.snapshotMain()).toBe(harness.mainBefore);
    expect(first.errors).toEqual([]);expect(replay.errors).toEqual([]);expect(first.external).toEqual([]);expect(replay.external).toEqual([]);expect(harness.failures).toEqual([]);
    await first.page.screenshot({path:testInfo.outputPath('real-demo-choice-desktop.png'),fullPage:true});
  }finally{await first.context.close();await replay?.context.close();}
});

test('mobile visitor must request the demo before any protected page and can then open a persisted sector',async({browser},testInfo)=>{
  test.setTimeout(60000);
  const mobile=await visitor(browser,{viewport:{width:390,height:844},isMobile:true,hasTouch:true});
  try{
    const sessionCount=harness.demoDb.sqlite.prepare('SELECT COUNT(*) AS n FROM demo_sessions').get().n;
    await mobile.page.goto(harness.demoOrigin+'/app/');
    await expect(mobile.page).toHaveURL(harness.publicOrigin+'/demo/aanvragen/?reason=session');
    await expect(mobile.page.getByRole('heading',{level:1})).toHaveText('Vraag de demo aan.');
    await expect(mobile.page.locator('[data-demo-sector]')).toHaveCount(0);
    await expect(mobile.page.locator('body')).not.toHaveAttribute('data-cws-ready','true');
    expect(harness.demoDb.sqlite.prepare('SELECT COUNT(*) AS n FROM demo_sessions').get().n).toBe(sessionCount);
    const bare=await mobile.context.request.get(harness.demoOrigin+'/layers/laag3_projecten.html',{maxRedirects:0});
    expect(bare.status()).toBe(303);expect(bare.headers()['location']).toBe(harness.publicOrigin+'/demo/aanvragen/?reason=session');
    expect(bare.headers()['cache-control']).toBe('private, no-store');expect(bare.headers()['x-robots-tag']).toContain('noindex');
    const result=await requestAccess(mobile.page,'mobile');
    expect(await mobile.page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
    await mobile.page.screenshot({path:testInfo.outputPath('real-demo-choice-mobile.png'),fullPage:true});
    await selectSector(mobile.page,'projectontwikkelaar');
    expect(await mobile.page.evaluate(()=>CWS.getState().projects.byId['ON-DEMO-1'].name)).toBe('Woonkwartier Parkzicht');
    await mobile.page.reload();await expect(mobile.page.locator('body')).toHaveAttribute('data-cws-ready','true');
    expect(await mobile.page.evaluate(()=>CWSDemo.getSector())).toBe('projectontwikkelaar');
    expect(harness.demoDb.sqlite.prepare('SELECT selected_sector FROM demo_sessions WHERE enquiry_id=?').get(result.id).selected_sector).toBe('projectontwikkelaar');
    expect(await mobile.page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
    expect(harness.snapshotMain()).toBe(harness.mainBefore);
    expect(mobile.errors).toEqual([]);expect(mobile.external).toEqual([]);expect(harness.failures).toEqual([]);
    await mobile.page.screenshot({path:testInfo.outputPath('real-demo-app-mobile.png'),fullPage:true});
  }finally{await mobile.context.close();}
});

test('Undated task note survives a real demo import and reload without opening a reschedule prompt',async({browser})=>{
 const u=await visitor(browser);const {page}=u;
 await page.goto(harness.publicOrigin+'/demo/aanvragen/');await requestAccess(page,'aznote');
 await selectSector(page,'staalbouwer');await addLocalProject(page);
 await page.locator('#workspaceImport').click();
 const dialog=page.locator('.cws-smart-import'),next=()=>dialog.locator('[data-si-next]').click();
 await dialog.locator('[data-si-paste]').fill('Projectnummer\tTaak-ID\tTaak\tUren\nGW-ONLY\tUNDATED\tNog uitwerken\t40');
 await dialog.locator('[data-si-use-paste]').click();await next();
 await dialog.locator('[data-si-option=target]').selectOption('tasks');for(let i=0;i<4;i++)await next();
 await dialog.locator('[data-si-open]').click();const f=page.frameLocator('#appFrame');
 const row=f.locator('#tableRows tr[data-id] input.taskname').first();
 await row.dblclick();expect(await f.locator('#mStart').inputValue()).toEqual('');
 await f.locator('#mNotes').fill('Datum volgt later');await f.locator('#modalSave').click();
 await expect(f.locator('#modalBack')).toBeHidden();
 const inspect=p=>p.evaluate(()=>Object.values(CWS.getState().ganttV2.byProject).flatMap(d=>d.rows).filter(r=>r.name==='Nog uitwerken').map(r=>[r.notes,r.unscheduled,r.manualHours]));
 const expected=[['Datum volgt later',true,40]];
 expect(await inspect(page)).toEqual(expected);
 expect(await page.evaluate(()=>CWS.persistNow('demo-undated-note'))).toBe(true);
 await page.reload();await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');
 expect(await inspect(page)).toEqual(expected);
 expect(u.errors).toEqual([]);
 await u.context.close();
});
