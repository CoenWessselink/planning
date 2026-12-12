import {test,expect} from '@playwright/test';
import {readFile} from 'node:fs/promises';

// A private scheduler never sends from the test site. Use the actual registry
// and permission guard, then present fixture states from the six new events.
test('service mail in the Planning dossier is legible in all three languages',async({page,baseURL},info)=>{
  expect(['localhost','127.0.0.1','[::1]']).toContain(new URL(baseURL).hostname);
  const create=async(path,data)=>{
    const response=await page.request.post(path,{data,headers:{Origin:baseURL}});
    expect(response.ok(),await response.text()).toBeTruthy();
    return response.json();
  };
  const id=crypto.randomUUID();
  const {company}=await create('/api/platform',{name:'Planning '+id,ownerEmail:'local-admin@cws.test',status:'active'});
  await create('/api/companies',{action:'select',companyId:company.id});
  await create('/api/platform-customers',{id,version:0,name:'Werkplaats Noord',reason:'Registration',
    products:{planning:company.id,material:null,weld:null}});
  await page.route('**/api/platform-mail?*',async route=>{
    const response=await route.fetch();
    expect(response.status()).toBe(200);
    const data=await response.json();
    expect(data.companyId).toBe(company.id);
    expect(data.streams.service.items).toHaveLength(0);
    data.streams.service.items=['trial','reminder','subscription','payment_failed','cancellation','permissions']
      .map((kind,i)=>({kind,createdAt:'2026-12-12T10:00:00Z',status:i===1?'pending':'sent',attempts:i===1?0:1,
        nextAttemptAt:i===1?'2026-12-23T10:00:00Z':null}));
    await route.fulfill({response,json:data});
  });
  for (const [lang,width,labels] of [
    ['nl',1440,['Proefperiode','Herinnering','Abonnement','Betaling mislukt','Opzegging','Rechten gewijzigd']],
    ['en',390,['Trial period','Reminder','Subscription','Payment failed','Cancellation','Permissions changed']],
    ['de',768,['Testphase','Erinnerung','Abonnement','Zahlung fehlgeschlagen','Kündigung','Berechtigungen geändert']],
  ]) {
    await page.setViewportSize({width,height:900});
    await page.goto('/beheer/?lang='+lang+'&tab=platform&section=producten&customer='+id);
    await page.locator('#planning-mail-status summary').click();
    const rows=page.locator('[data-mail-status] tbody tr td:first-child');
    await expect(rows).toHaveText(labels);
    expect(await page.locator('#planning-mail-status .table-wrap').evaluate(table=>table.scrollWidth<=table.clientWidth+1)).toBe(true);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
    await page.locator('#planning-mail-status').screenshot({path:info.outputPath('service-'+lang+'.png')});
  }
});

test('public Planning logo path serves the original PNG and never the login HTML',async({request,baseURL})=>{
  expect(['localhost','127.0.0.1','[::1]']).toContain(new URL(baseURL).hostname);
  const asset='/assets/website/cws-logo-mail.png';
  const response=await request.get(asset,{maxRedirects:0});
  expect(response.status()).toBe(200);
  expect(response.headers()['content-type']).toMatch(/^image\/png/);
  expect((await response.body()).equals(await readFile('.'+asset))).toBe(true);
});
