import {test,expect} from '@playwright/test';

test('platform operator creates, finds and updates a central customer without granting access', async ({page,request,baseURL}) => {
  const name='Registry '+crypto.randomUUID();
  const response=await request.post('/api/platform',{headers:{Origin:baseURL},data:{
    name,ownerEmail:'local-admin@cws.test',status:'active'
  }});
  expect(response.status()).toBe(201);
  const {company}=await response.json();
  await page.request.post('/api/companies',{headers:{Origin:baseURL},data:{action:'select',companyId:company.id}});
  await page.goto('/beheer/?tab=platform&lang=nl');
  await page.getByRole('link',{name:'Centrale klantdossiers'}).click();
  await page.getByRole('button',{name:'Klantdossier toevoegen'}).click();
  const form=page.locator('#dialogForm');
  await form.getByLabel('Bedrijfsnaam').fill(name);
  await form.getByLabel('CWS Planning · ID').fill(company.id);
  await form.getByLabel('CWS Materiaal · ID').fill('m-'+crypto.randomUUID());
  await form.getByLabel('Reden van de wijziging').fill('Dossier aanmaken');
  await form.getByRole('button',{name:'Opslaan'}).click();
  await expect(page.getByRole('heading',{name,exact:true})).toBeVisible();
  await expect(page.getByRole('row').filter({hasText:'CWS Planning'})).toContainText(name);
  await expect(page.getByRole('row').filter({hasText:'CWS Materiaal'})).toContainText('Koppeling nog niet geverifieerd');
  await page.getByRole('button',{name:'Productkoppelingen bewerken'}).click();
  await form.getByLabel('CWS Materiaal · ID').fill('');
  await form.getByLabel('Reden van de wijziging').fill('Koppeling verwijderd');
  await form.getByRole('button',{name:'Opslaan'}).click();
  await expect(page.getByRole('row').filter({hasText:'CWS Materiaal'})).toContainText('Geen productkoppeling');
  await expect(page.getByText('Koppeling verwijderd')).toBeVisible();
  await page.getByRole('link',{name:'Alle klantdossiers'}).click();
  await page.getByLabel('Bedrijfsnaam of product-ID').fill(company.id);
  await page.getByRole('button',{name:'Zoeken'}).click();
  await expect(page.getByRole('row').filter({hasText:name})).toBeVisible();
});

test('explicit multi-company comparison is read only and limited to selected records',async({page,baseURL})=>{
  const key=crypto.randomUUID(),ids=[];
  for(let i=0;i<3;i++){
    const name='Group '+key+' '+i;
    const r=await page.request.post('/api/platform',{headers:{Origin:baseURL},data:{
      name,ownerEmail:'local-admin@cws.test',status:'active'
    }});
    expect(r.status()).toBe(201);
    const {company}=await r.json();
    if(!i)await page.request.post('/api/companies',{headers:{Origin:baseURL},data:{action:'select',companyId:company.id}});
    const id=crypto.randomUUID();
    ids.push(id);
    const reg=await page.request.post('/api/platform-customers',{headers:{Origin:baseURL},data:{
      id,version:0,name,reason:'Registration',products:{planning:company.id,material:null,weld:null}
    }});
    expect(reg.status()).toBe(201);
  }
  await page.goto('/beheer/?lang=nl&tab=platform&section=producten&q='+key);
  const check=i=>page.locator('[data-compare-company][value="'+ids[i]+'"]');
  await check(0).check();
  await expect(page.locator('#compare-selected')).toBeDisabled();
  await check(1).check();
  await page.locator('#compare-selected').click();
  await expect(page.getByText('Alleen ter vergelijking. De dossiers blijven afzonderlijk.')).toBeVisible();
  await expect(page.locator('[data-invoice-product="planning"]')).toHaveCount(2);
  await expect(page.locator('[data-action^="access-"]')).toHaveCount(0);
  await expect(page.locator('body')).not.toContainText('Group '+key+' 2');
  await page.locator('[data-invoice-product="planning"] summary').first().click();
  await expect(page.getByText('Geen facturen gevonden.').first()).toBeVisible();
  await page.getByRole('link',{name:'Dossier',exact:true}).first().click();
  await expect(page.getByRole('link',{name:'CWS Planning · Gebruikers'})).toBeVisible();
  await expect(page.getByRole('button',{name:'Producttoegang'})).toBeVisible();
});
