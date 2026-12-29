import {test,expect} from '@playwright/test';

const action='[data-action="import-planning"]';
const assistant='.cws-smart-import:not(.si-image-dialog)';
const terms=['Excel','CSV','PDF','OpenDocument','Microsoft Project','MPP','XML'];
const languages=[
  ['nl',1360,'Mijn planning importeren','Later importeren'],
  ['en',390,'Import my schedule','Import later'],
  ['de',390,'Meinen Terminplan importieren','Später importieren']
];

// The checkout fixture in public-order.spec.mjs ends at this destination.
// Exercise it with a real, local Gantt company and no payment or external mail.
for(const [lang,width,label,later] of languages) test('import from company setup, then defer and reopen in '+lang,async({page,baseURL})=>{
  expect(new URL(baseURL).hostname).toBe('127.0.0.1');
  const id=crypto.randomUUID().slice(0,8),email='company-import-'+id+'@example.test';
  const creates=[],billing=[],errors=[];
  await page.setExtraHTTPHeaders({'X-CWS-Local-User-Email':email});
  await page.setViewportSize({width,height:900});
  page.on('pageerror',error=>errors.push(error.message));
  page.on('request',req=>{
    const path=new URL(req.url()).pathname;
    if(path==='/api/companies'&&req.method()==='POST'&&req.postDataJSON().action==='create')creates.push(req.postDataJSON());
    if(path.startsWith('/api/billing/')&&req.method()==='POST')billing.push(path);
  });
  await page.goto('/beheer/?trial=1&lang='+lang);
  await page.locator('#field-name').fill('Import '+id);
  await page.locator('#field-displayName').fill('Company owner');
  const choice=page.locator('#field-starterDemo');
  await choice.selectOption('import');
  await expect(choice.locator('option:checked')).toHaveText(label);
  for(const term of terms)await expect(page.locator('[data-starter-demo-info]')).toContainText(term);
  await page.locator('[data-start-later]').click();
  await expect(choice).toHaveValue('0');
  const next=page.locator('#dialogSubmit');
  await next.click();await next.click();
  const created=page.waitForResponse(r=>r.request().method()==='POST'&&new URL(r.url()).pathname==='/api/companies');
  await next.click();
  const result=await created;
  expect(result.status()).toBe(201);
  const {company}=await result.json();
  expect([...company.moduleIds].sort()).toEqual(['gantt','instellingen','projecten']);
  await next.click();
  await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');
  await expect(page.locator(assistant)).toHaveCount(0);

  const destination='/beheer/?'+new URLSearchParams({tab:'instellingen',expectedCompany:company.id,lang});
  await page.goto(destination);
  const start=page.locator(action);
  await expect(start).toHaveText(label);
  for(const term of terms)await expect(start.locator('..')).toContainText(term);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
  if(lang==='nl'){
    await page.locator('#field-phone').fill('0612345678');
    await start.click();
    await expect(page.locator('#field-phone')).toHaveValue('0612345678');
    await expect(page.locator('#portalToast')).toContainText('Sla je wijzigingen op');
    await page.locator('#settingsForm [type=submit]').click();
    await expect(page.locator('#settingsForm')).not.toHaveAttribute('aria-busy','true');
  }
  await start.click();
  const dialog=page.locator(assistant);
  await expect(dialog).toBeVisible();
  expect(await page.evaluate(()=>CWSCompany.get().companyId)).toBe(company.id);
  const defer=dialog.locator('[data-import-start-later]');
  await expect(defer).toHaveText(later);
  await defer.click();
  await expect(dialog).toHaveCount(0);
  await page.reload();
  await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');
  await expect(dialog).toHaveCount(0);
  expect(await page.evaluate(()=>CWS.getStateMetrics().projectCount)).toBe(0);
  await page.goto('/beheer/?tab=instellingen&lang='+lang);
  await start.click();
  await expect(dialog).toBeVisible();
  await dialog.locator('[data-si-paste]').fill('Projectnummer\tProjectnaam\n17\tProject A');
  await dialog.locator('[data-si-use-paste]').click();
  await dialog.locator('[data-si-next]').click();
  await expect(dialog.locator('ol li').nth(1)).toHaveAttribute('aria-current','step');
  await expect(defer).toHaveCount(0);
  await dialog.locator('[data-si-back]').click();
  await expect(defer).toHaveText(later);
  await defer.click();
  expect(creates).toHaveLength(1);
  expect(creates[0].starterDemo).toBe(false);
  expect(billing).toEqual([]);
  expect(errors).toEqual([]);
});

test('the paid setup entry requires a matching, active company admin with Gantt access',async({page,baseURL})=>{
  expect(new URL(baseURL).hostname).toBe('127.0.0.1');
  const email='admin@example.test';
  const active={id:'co_pay_mock',name:'Example',status:'active',role:'admin',planKey:'gantt-month',
    accessUntil:new Date(Date.now()+86400000).toISOString(),moduleIds:['projecten','gantt','instellingen'],settings:{},contactEmail:email};
  let membership=active;
  await page.route('**/api/companies',route=>route.fulfill({json:{ok:true,user:{email},companies:[membership],selectedCompanyId:membership.id}}));
  await page.route('**/api/company',route=>route.fulfill({json:{ok:true,company:membership,user:{email,role:membership.role}}}));
  const route='/beheer/?tab=instellingen&expectedCompany=';
  await page.goto(route+'other');
  await expect(page.locator('#portalMain .company-card')).toBeVisible();
  await expect(page.locator(action)).toHaveCount(0);
  for(const patch of [{status:'pending'},{accessUntil:'2020-01-01'},{role:'viewer'},{moduleIds:['instellingen']}]) {
    membership={...active,...patch};
    await page.goto(route+active.id);
    await expect(page.locator('#settingsForm')).toBeVisible();
    await expect(page.locator(action)).toHaveCount(0);
  }
  membership=active;
  await page.goto(route+active.id);
  await expect(page.locator(action)).toBeVisible();
  membership={...active,role:'viewer'};
  await page.locator(action).click();
  await expect(page.locator('#portalToast')).toBeVisible();
  expect(await page.evaluate(()=>Object.keys(sessionStorage).filter(key=>key.startsWith('cws.smart-import.start.')))).toEqual([]);
  expect(new URL(page.url()).pathname).toBe('/beheer/');
});
