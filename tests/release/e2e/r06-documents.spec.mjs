import {test,expect} from '@playwright/test';
import {DEFAULT_STATE_JSON} from '../../../functions/api/_shared.js';
const ADMIN='local-admin@cws.test';
const headers=(baseURL,id)=>({Origin:new URL(baseURL).origin,'X-CWS-Local-User-Email':ADMIN,...(id?{'X-CWS-Company':id}:{})});
const response=(page,method)=>page.waitForResponse(item=>new URL(item.url()).pathname==='/api/files'&&item.request().method()===method);
async function setup({request,context,baseURL},suffix){
  const name='R06 Documenten '+suffix+' '+Date.now();
  const created=await request.post('/api/platform',{headers:headers(baseURL),data:{name,ownerEmail:ADMIN,status:'active'}});expect(created.status(),await created.text()).toBe(201);
  const company=(await created.json()).company;
  expect((await context.request.post('/api/companies',{headers:headers(baseURL),data:{action:'select',companyId:company.id}})).ok()).toBe(true);
  const initial=await context.request.get('/api/state?payload=raw-state',{headers:headers(baseURL,company.id)}),version=Number(initial.headers()['x-cws-version']);
  const state=JSON.parse(DEFAULT_STATE_JSON);state.projects={order:['DOC-P1'],byId:{'DOC-P1':{id:'DOC-P1',nr:'T-106',name:'R06 Hal Atlas',status:'In te plannen',needHours:0,deptHours:{}}},deptHours:[]};
  const saved=await context.request.put('/api/state',{headers:headers(baseURL,company.id),data:{state,baseVersion:version}});expect(saved.ok(),await saved.text()).toBe(true);
  return company;
}
test('R06 documenten project revisie filters metadatawijziging download en globale documentzoeker',async({page,context,request,baseURL},testInfo)=>{
  const company=await setup({context,request,baseURL},'metadata');
  await page.goto('/beheer/?tab=bestanden');await expect(page.locator('#fileInput')).toBeAttached();
  await page.locator('#field-upload-projectId').selectOption('DOC-P1');await page.locator('#field-upload-revision').fill('R02');await page.locator('#field-upload-category').selectOption('montage');
  const upload=response(page,'POST');await page.locator('#fileInput').setInputFiles({name:'Atlas-montage-R06.txt',mimeType:'text/plain',buffer:Buffer.from('R06 echte documentinhoud')});
  const uploaded=await upload;expect(uploaded.status(),await uploaded.text()).toBe(201);const file=(await uploaded.json()).file;
  const row=page.locator(`[data-document-id="${file.id}"]`);await expect(row).toContainText('T-106 - R06 Hal Atlas');await expect(row).toContainText('R02');await expect(row).toContainText('Montage');
  await page.locator('#documentsQuery').fill('niet-bestaand');await page.locator('#documentsFilters').getByRole('button',{name:'Zoeken',exact:true}).click();await expect(page.getByRole('heading',{name:'Geen documenten gevonden'})).toBeVisible();
  await page.getByRole('button',{name:'Filters wissen'}).click();await expect(row).toBeVisible();
  await row.getByRole('button',{name:'Gegevens',exact:true}).click();await page.locator('#field-edit-revision').fill('R03');await page.locator('#field-edit-audience').selectOption('project');await expect(page.locator('#edit-team')).toBeVisible();
  const patched=response(page,'PATCH');await page.locator('#dialogSubmit').click();expect((await patched).ok()).toBe(true);await expect(page.locator('#portalDialog')).not.toBeVisible();await expect(row).toContainText('R03');await expect(row).toContainText('Projectteam');
  await page.reload();await expect(row).toContainText('R03');
  const downloaded=page.waitForEvent('download');await row.getByRole('link',{name:'Downloaden',exact:true}).click();const download=await downloaded;const chunks=[];for await(const chunk of await download.createReadStream())chunks.push(chunk);expect(Buffer.concat(chunks).toString()).toBe('R06 echte documentinhoud');
  await testInfo.attach('r06-documenten-desktop',{body:await page.screenshot(),contentType:'image/png'});
  await page.goto('/app/');await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');await page.locator('[aria-label="Zoeken"]').click();await page.locator('#globalSearchInput').fill('Atlas-montage-R06');
  await expect(page.locator('#globalSearchCompany')).toHaveText('Je doorzoekt: '+company.name);await expect(page.locator('#globalSearchResults')).toContainText('Atlas-montage-R06.txt');
  await page.getByRole('button',{name:'Bestand openen',exact:true}).click();await expect(page).toHaveURL(/tab=bestanden/);await expect(row).toHaveClass(/document-highlight/);
});

test('R06 documenten slepen en neerzetten en mobiele filters blijven bruikbaar',async({page,context,request,baseURL},testInfo)=>{
  await setup({context,request,baseURL},'drop');await page.setViewportSize({width:390,height:844});
  await page.goto('/beheer/?tab=bestanden');await expect(page.locator('#documentsDropzone')).toBeVisible();
  const transfer=await page.evaluateHandle(()=>{const data=new DataTransfer();data.items.add(new File(['Gedropt bestand'], 'R06-drop.txt', {type:'text/plain'}));return data;});
  const uploaded=response(page,'POST');await page.locator('#documentsDropzone').dispatchEvent('drop',{dataTransfer:transfer});expect((await uploaded).status()).toBe(201);
  await expect(page.locator('.documents-table')).toContainText('R06-drop.txt');
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBe(true);
  await page.locator('#field-filter-type').selectOption('pdf');await expect(page.getByRole('heading',{name:'Geen documenten gevonden'})).toBeVisible();
  await page.getByRole('button',{name:'Filters wissen'}).click();await expect(page.locator('.documents-table')).toContainText('R06-drop.txt');
  for(const name of ['Downloaden','Gegevens','Verwijderen']){
    const action=page.locator('.documents-row-actions').getByRole(name==='Downloaden'?'link':'button',{name,exact:true});
    await action.scrollIntoViewIfNeeded();const box=await action.boundingBox();expect(box.x).toBeGreaterThanOrEqual(0);expect(box.x+box.width).toBeLessThanOrEqual(390);
  }
  await testInfo.attach('r06-documenten-mobiel',{body:await page.screenshot({fullPage:true}),contentType:'image/png'});
});
