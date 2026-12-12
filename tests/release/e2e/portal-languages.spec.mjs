import {test,expect} from '@playwright/test';

for(const language of ['de','en'])test(`portal ${language}: all company and platform views use authored translations with real local API`,async({page,context,request,baseURL},info)=>{
  const headers={Origin:baseURL,'X-CWS-Local-User-Email':'local-admin@cws.test'};
  const response=await request.post('/api/platform',{headers,data:{name:'Opslaan',contactEmail:'local-admin@cws.test',ownerEmail:'local-admin@cws.test',status:'active'}});
  expect(response.status(),await response.text()).toBe(201);
  const company=(await response.json()).company;
  const selected=await context.request.post('/api/companies',{headers,data:{action:'select',companyId:company.id}});
  expect(selected.ok(),await selected.text()).toBe(true);
  const errors=[],missing=new Set();page.on('pageerror',error=>errors.push(error.message));
  const collect=async()=>{(await page.evaluate(()=>CWSLocale.missing())).forEach(source=>missing.add(source));};
  for(const tab of ['overzicht','bedrijven','instellingen','gebruikers','bestanden','abonnement','gegevens','support','platform','dossier','centralegebruikers','betalingen','aanvragen','dataverzoeken','betaalinstellingen']){
    await page.goto(`/beheer/?tab=${tab}&companyId=${company.id}&lang=${language}`);
    await expect(page.locator('#portalMain .loading-panel')).toHaveCount(0);
    await expect(page.locator('#portalMain h1')).toBeVisible();
    await expect(page.locator('#portalMain [data-action=retry]')).toHaveCount(0);
    await expect(page.locator('#companyLabel')).toHaveText('Opslaan');
    await expect(page.locator('html')).toHaveAttribute('lang',language);
    await collect();
    if(tab==='dossier'){
      const main=page.locator('#portalMain');
      await main.locator('[data-section="modules"]').click();
      await expect(page).toHaveURL(/[?&]section=modules(?:&|$)/);
      await expect(main.locator('.module-chips')).toHaveCount(2);
      await expect(main.locator('.module-chips').first().locator('span')).toHaveCount(4);
      await main.locator('[data-action="dossier-edit"]').click();
      const groups=page.locator('#portalDialog .modules-grid');
      await expect(groups).toHaveCount(2);
      await expect(groups.first().locator('input:checked')).toHaveCount(4);
      await expect(groups.last().locator('input[value="planbord"]')).toBeChecked();
      await collect();
      await page.locator('#closeDialog').click();
    }
    const action={gebruikers:'invite-user',gegevens:'new-data-request',support:'new-ticket',platform:'platform-create'}[tab];
    if(action&&await page.locator(`[data-action="${action}"]`).count()){
      await page.locator(`[data-action="${action}"]`).first().click();
      await expect(page.locator('#portalDialog')).toBeVisible();
      await collect();await page.locator('#closeDialog').click();
    }
  }
  await info.attach('missing-portal-keys',{body:JSON.stringify([...missing].sort(),null,2),contentType:'application/json'});
  expect([...missing].sort()).toEqual([]);
  expect(errors).toEqual([]);
});
