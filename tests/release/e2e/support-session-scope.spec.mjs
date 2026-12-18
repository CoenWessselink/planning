import {test,expect} from '@playwright/test';
import {DEFAULT_STATE_JSON} from '../../../functions/api/_shared.js';
const ADMIN='local-admin@cws.test';
const headers=(baseURL,id='')=>({Origin:baseURL,...(id?{'X-CWS-Company':id,Cookie:'cws_company='+id}:{})});
test('support: named user consents to one planning, sees the operator, and immediately stops the independent readonly view',async({page,context,request,browser,baseURL})=>{
  const name='Support scope '+Date.now(),email='support-subject-'+Date.now()+'@cws.test';
  const created=await request.post('/api/platform',{headers:headers(baseURL),data:{name,ownerEmail:ADMIN,status:'active'}});expect(created.status()).toBe(201);const company=(await created.json()).company;
  expect((await context.request.post('/api/companies',{headers:headers(baseURL),data:{action:'select',companyId:company.id}})).ok()).toBe(true);
  expect((await request.put('/api/users',{headers:headers(baseURL,company.id),data:{email,displayName:'Gebruiker met hulpvraag',role:'viewer',active:true}})).ok()).toBe(true);
  const before=await request.get('/api/state',{headers:headers(baseURL,company.id)}),model=JSON.parse(DEFAULT_STATE_JSON);
  model.projects={order:['HELP','HIDDEN'],byId:{HELP:{id:'HELP',nr:'HELP-1',name:'Afgesproken planning',status:'In te plannen'},HIDDEN:{id:'HIDDEN',nr:'SECRET-2',name:'Buiten de toestemming',status:'In te plannen'}},deptHours:[]};
  expect((await request.put('/api/state',{headers:headers(baseURL,company.id),data:{baseVersion:Number(before.headers()['x-cws-version']),state:model}})).ok()).toBe(true);
  const customer=await browser.newContext({extraHTTPHeaders:{'X-CWS-Local-User-Email':email}});
  try{
    expect((await customer.request.post('/api/companies',{headers:headers(baseURL),data:{action:'select',companyId:company.id}})).ok()).toBe(true);
    const userPage=await customer.newPage();await userPage.goto('/beheer/?tab=support');await userPage.getByRole('button',{name:'Tijdelijk toestemming geven',exact:true}).click();
    await expect(userPage.locator('#field-targetEmail')).toHaveValue(email);await userPage.locator('#field-projectId').selectOption('HELP');await userPage.locator('#field-reason').fill('Hulp bij de afgesproken planning');await userPage.locator('#field-confirmation').fill('TOESTEMMING '+name);await userPage.locator('[name=confirmed]').check();
    const consentResponse=userPage.waitForResponse(r=>new URL(r.url()).pathname==='/api/support-sessions'&&r.request().method()==='POST');await userPage.locator('#dialogSubmit').click();expect((await consentResponse).status()).toBe(201);
    await expect(userPage.locator('#portalMain')).toContainText('Gantt-planning: HELP');
    await page.goto('/beheer/?tab=dossier&companyId='+company.id+'&section=support');await expect(page.locator('#portalMain')).toContainText(email);await page.getByRole('button',{name:'Supportsessie starten',exact:true}).click();await page.locator('#field-reason').fill('Onderzoek van de hulpvraag');const start=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/support-sessions'&&r.request().method()==='POST');await page.locator('#dialogSubmit').click();expect((await start).status()).toBe(201);
    await expect(page.locator('#supportSessionBanner')).toContainText(email);await expect(page.locator('#supportSessionBanner')).toContainText('geen schermspiegeling');
    const op=await page.evaluate(async()=>{const r=await fetch('/api/state');return {status:r.status,email:r.headers.get('X-CWS-User-Email'),...await r.json()};});expect(op.status).toBe(200);expect(op.email).toBe(ADMIN);expect(Object.keys(JSON.parse(op.stateJson).projects.byId)).toEqual(['HELP']);
    await userPage.reload();await expect(userPage.locator('#customerSupportBanner')).toContainText(ADMIN);await expect(userPage.locator('#customerSupportBanner')).toContainText('HELP');
    const stop=userPage.waitForResponse(r=>new URL(r.url()).pathname==='/api/support-sessions'&&r.request().method()==='POST');await userPage.locator('#customerSupportBanner').getByRole('button',{name:'Meekijken nu stoppen',exact:true}).click();expect((await stop).status()).toBe(200);await expect(userPage.locator('#customerSupportBanner')).toHaveCount(0);
    const blocked=await page.evaluate(async()=>{const r=await fetch('/api/state');return {status:r.status,...await r.json()};});expect(blocked.status).toBe(403);expect(blocked.code).toBe('SUPPORT_SESSION_EXPIRED');
    for(const [lang,title,clarity]of [['en','Temporary support access','not an exact screen mirror'],['de','Zeitweiliger Supportzugriff','keine exakte Bildschirmspiegelung']]){
      await userPage.goto('/beheer/?tab=support&lang='+lang);await expect(userPage.getByRole('heading',{name:title,exact:true})).toBeVisible();await expect(userPage.locator('#portalMain')).toContainText(clarity);await expect(userPage.locator('#portalMain')).toContainText(email);
    }
  }finally{await customer.close();}
});
