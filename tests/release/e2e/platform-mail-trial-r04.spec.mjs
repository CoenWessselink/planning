import {test,expect} from '@playwright/test';
const ADMIN='local-admin@cws.test';
async function company(request,baseURL,name){const response=await request.post('/api/platform',{headers:{Origin:baseURL},data:{name,ownerEmail:ADMIN,status:'active'}});expect(response.status(),await response.text()).toBe(201);return (await response.json()).company;}
test('platform company dossier identifies actual mail recipient and labels absent historical sender honestly',async({page,context,request,baseURL},info)=>{
 const c=await company(request,baseURL,'Mail context '+crypto.randomUUID()),email='mail-'+crypto.randomUUID()+'@example.test';const selected=await context.request.post('/api/companies',{headers:{Origin:baseURL},data:{action:'select',companyId:c.id}});expect(selected.ok()).toBe(true);const invitation=await context.request.post('/api/invitations',{headers:{Origin:baseURL,'X-CWS-Company':c.id},data:{email,displayName:'Mail reader',role:'viewer'}});expect(invitation.ok(),await invitation.text()).toBe(true);
 await page.goto('/beheer/?tab=dossier&companyId='+c.id+'&lang=nl');await page.locator('#planning-mail-status summary').click();await expect(page.locator('#planning-mail-status')).toContainText(email);await expect(page.locator('#planning-mail-status')).toContainText('Afzender niet historisch vastgelegd');await expect(page.locator('#planning-mail-status')).toContainText('Bedrijfsbericht');await expect(page.locator('#planning-mail-status')).toContainText('Registratie');await expect(page.locator('#planning-mail-status')).not.toContainText('token_hash');await page.screenshot({path:info.outputPath('operator-mail-context.png'),fullPage:true});
});
test('trial settings preserve exact existing timestamps and require a reason for an extension',async({page,request,baseURL},info)=>{
 const c=await company(request,baseURL,'Trial reason '+crypto.randomUUID()),initial={enabled:true,startsAt:'2099-01-01T00:00:12.345Z',endsAt:'2099-01-15T00:00:56.789Z'};const setup=await request.patch('/api/platform',{headers:{Origin:baseURL},data:{companyId:c.id,trial:initial}});expect(setup.ok(),await setup.text()).toBe(true);
 await page.goto('/beheer/?tab=dossier&companyId='+c.id+'&section=modules&lang=nl');await page.getByRole('button',{name:'Toegang en pakket beheren',exact:true}).click();await page.locator('#field-planKey').fill('trial-proof');let saving=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/platform'&&r.request().method()==='PATCH');await page.locator('#dialogSubmit').click();let response=await saving;expect(response.ok(),await response.text()).toBe(true);expect((await response.json()).company.trial.endsAt).toBe(initial.endsAt);
 await page.getByRole('button',{name:'Toegang en pakket beheren',exact:true}).click();await page.locator('#field-trialEnd').fill('2099-01-22T00:00');await expect(page.locator('#field-trialReason')).toHaveAttribute('required','');expect(await page.locator('#field-trialReason').evaluate(input=>input.checkValidity())).toBe(false);await page.locator('#field-trialReason').fill('Klant heeft aanvullende praktijktest nodig.');saving=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/platform'&&r.request().method()==='PATCH');await page.locator('#dialogSubmit').click();response=await saving;expect(response.ok(),await response.text()).toBe(true);expect((await response.json()).company.trial.endsAt).toBe('2099-01-22T00:00:00.000Z');await expect(page.locator('#portalDialog')).not.toBeVisible();const details=await request.get('/api/platform?companyId='+c.id);expect((await details.json()).history.some(event=>event.metadata.trialReason==='Klant heeft aanvullende praktijktest nodig.')).toBe(true);await page.screenshot({path:info.outputPath('trial-extension-audit.png'),fullPage:true});
});

test('P02 contact registry distinguishes activation, follow-up, expiry, mail acceptance and the separate trial workspace',async({page})=>{
  const lead={id:'demo-one',name:'Demo visitor',company:'Sample lead',interest:'demo',email:'lead@example.test',createdAt:'2026-12-01T10:00:00Z',status:'new',
    demoAccess:{status:'expired',startsAt:'2026-12-01T10:01:00Z',endsAt:'2026-12-08T10:01:00Z',mailStatus:'sent'}};
  const trial={companyId:'company',company:'Real workspace',contactName:'Test owner',contactEmail:'trial@example.test',createdAt:'2026-12-02T10:00:00Z',
    trial:{status:'active',startsAt:'2026-12-02T10:00:00Z',endsAt:'2026-12-16T10:00:00Z'}};
  await page.route('**/api/enquiries**',route=>{
    const q=new URL(route.request().url()).searchParams;
    return route.fulfill({json:{ok:true,
      enquiries:q.get('after')===lead.id?[{...lead,name:'Later visitor',demoAccess:{status:'grant_issued'}}]:[lead],
      trialRegistrations:[trial],next:{after:q.has('after')?null:lead.id,trialAfter:null}}});
  });
  await page.goto('/beheer/?tab=aanvragen&lang=nl');
  const list=page.locator('[data-enquiry-list]');
  await expect(list).toContainText('Demo visitor');
  await expect(list).toContainText('Aangeboden aan maildienst');
  await expect(list).toContainText('Verlopen');
  await expect(list).toContainText('Nieuw');
  await expect(list.locator('tbody td').nth(5)).toContainText('1 dec');
  await expect(list.locator('tbody td').nth(6)).toContainText('8 dec');
  await expect(page.locator('[data-trial-registrations]')).toContainText('Real workspace');
  await list.getByRole('button',{name:'Bekijken'}).click();
  await expect(page.locator('#dialogBody')).toContainText('8 dec');
  await page.locator('#cancelDialog').click();
  await page.getByRole('link',{name:'Volgende pagina'}).click();
  await expect(list).toContainText('Later visitor');
  await expect(list).toContainText('Activering niet bevestigd');
  await expect(list.locator('tbody td').nth(5)).toHaveText('—');
  await page.getByRole('link',{name:'Eerste pagina'}).click();
  await expect(list).toContainText('Demo visitor');
});
