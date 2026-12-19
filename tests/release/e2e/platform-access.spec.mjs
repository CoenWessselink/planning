import {test,expect} from '@playwright/test';

test('admin can inspect, revoke and restore one invited user and review mail status',async({page,request,baseURL})=>{
  const id=crypto.randomUUID(), email='viewer-'+id+'@example.test';
  const create=async(path,data,headers={})=>{
    const response=await page.request.post(path,{data,headers:{Origin:baseURL,...headers}});
    expect(response.ok(),await response.text()).toBeTruthy();
    return response.json();
  };
  const foreignEmail='other-'+id+'@example.test';
  const {company:other}=await create('/api/platform',{name:'Separate '+id,ownerEmail:'local-admin@cws.test',status:'active'});
  await create('/api/companies',{action:'select',companyId:other.id});
  await create('/api/invitations',{action:'create',email:foreignEmail,displayName:'Separate member',role:'viewer'},
    {'X-CWS-Company':other.id});
  const {company}=await create('/api/platform',{name:'Registry '+id,ownerEmail:'local-admin@cws.test',status:'active'});
  await create('/api/companies',{action:'select',companyId:company.id});
  const {inviteUrl}=await create('/api/invitations',{action:'create',email,displayName:'Team member',role:'viewer'},
    {'X-CWS-Company':company.id});
  const accepted=await request.post('/api/invitations',{headers:{Origin:baseURL,'X-CWS-Local-User-Email':email},
    data:{action:'accept',token:new URL(inviteUrl).searchParams.get('token')}});
  expect(accepted.ok(),await accepted.text()).toBeTruthy();
  await create('/api/platform-customers',{id,version:0,name:company.name,reason:'Registration',
    products:{planning:company.id,material:null,weld:null}});
  await page.goto('/beheer/?lang=nl&tab=platform&section=producten&customer='+id);
  const path='/api/platform-mail?companyId='+company.id;
  const compact=await request.get(path);
  expect(compact.status()).toBe(200);
  expect((await compact.json()).streams.invitation.items).toHaveLength(1);
  expect(await compact.text()).not.toContain(email);
  expect(await compact.text()).not.toContain('correspondence');
  const loading=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/platform-mail');
  await page.locator('#planning-mail-status summary').click();
  const response=await loading, details=path+'&details=correspondence';
  expect(response.url()).toBe(baseURL+details);
  expect(response.status()).toBe(200);
  const token=new URL(inviteUrl).searchParams.get('token');
  expect(token).toBeTruthy();
  const body=await response.text();
  expect(body).not.toContain(token);
  expect(body).not.toMatch(/token|deliveryId|providerId/i);
  expect(body).not.toContain(foreignEmail);
  const row=page.locator('[data-mail-status] tr').filter({hasText:'Uitnodigingen'});
  await expect(row).toContainText(email);
  await expect(row).toContainText('Afzender niet historisch vastgelegd');
  for(const endpoint of [path,details]){
    const denied=await request.get(endpoint,{headers:{'X-CWS-Local-User-Email':email,'X-CWS-Company':company.id}});
    expect(denied.status()).toBe(403);
  }
  const target=()=>request.get('/api/identity',{headers:{'X-CWS-Local-User-Email':email,'X-CWS-Company':company.id}});
  expect((await target()).status()).toBe(200);
  for(const [label,reason,status] of [['Toegang intrekken','Geen project meer',403],['Toegang herstellen','Weer in dienst',200]]){
    await page.getByRole('button',{name:'Producttoegang'}).click();
    const modal=page.locator('#portalDialog');
    await modal.getByLabel('E-mailadres').fill(email);
    await modal.getByRole('button',{name:'Toegang controleren'}).click();
    await expect(modal).toContainText(email);
    await modal.getByLabel('Reden van de wijziging').fill(reason);
    await modal.getByRole('button',{name:label}).click();
    await expect(modal).not.toBeVisible();
    await expect(page.getByText(reason,{exact:true})).toBeVisible();
    expect((await target()).status()).toBe(status);
  }
  await page.reload();
  await expect(page.getByText('Uitgevoerd',{exact:true})).toHaveCount(2);
});

test('only the original operator can explicitly resume an uncertain request from history',async({page,baseURL})=>{
  const id=crypto.randomUUID(),requestId=crypto.randomUUID(),actor='local-admin@cws.test';
  const reg=await page.request.post('/api/platform-customers',{headers:{Origin:baseURL},data:{
    id,version:0,name:'Resume '+id,reason:'Registration',products:{planning:null,material:'m1',weld:null}}});
  expect(reg.status()).toBe(201);
  let resumed=false;
  await page.route('**/api/platform-access**',async route=>{
    if(route.request().method()==='POST'){
      expect(route.request().postDataJSON()).toEqual({id,version:1,requestId,action:'resume'});
      resumed=true;
      return route.fulfill({json:{ok:true}});
    }
    const entry={seq:2,requestId,product:'material',companyId:'m1',customerVersion:1,actor,reason:'Review',
      email:'member@example.test',createdAt:'2026-01-01T10:00:00Z',active:false,outcome:resumed?'applied':'unconfirmed'};
    return route.fulfill({json:{ok:true,next:null,history:[entry,{...entry,seq:1,actor:'other@example.test'}]}});
  });
  await page.goto('/beheer/?lang=nl&tab=platform&section=producten&customer='+id);
  const resume=page.locator('[data-action="access-resume"]');
  await expect(resume).toHaveCount(1);
  await resume.click();
  await expect(page.locator('#portalDialog')).toContainText('member@example.test');
  expect(resumed).toBe(false);
  await page.locator('#dialogSubmit').click();
  await expect(resume).toHaveCount(0);
  expect(resumed).toBe(true);
});
