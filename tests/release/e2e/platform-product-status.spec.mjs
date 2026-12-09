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
