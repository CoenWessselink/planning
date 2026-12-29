import {test as base,expect} from '@playwright/test';
import {exampleProject,EXAMPLE_ASSET_VERSION} from '../../../website/example-project.mjs';

// Product demos use explicit fictitious datasets. Billing fixtures test UI
// contracts only and do not contact Mollie or prove a provider transaction.
const test=base.extend({localOnly:[async({context,baseURL},use)=>{
  const origin=new URL(baseURL).origin;
  expect(['localhost','127.0.0.1','[::1]']).toContain(new URL(baseURL).hostname);
  const external=[];
  await context.route('**/*',route=>{
    const url=new URL(route.request().url());
    if(['http:','https:'].includes(url.protocol)&&url.origin!==origin){external.push(url.origin+url.pathname);return route.abort('blockedbyclient');}
    return route.continue();
  });
  await use();expect(external).toEqual([]);
},{auto:true}]});
const noOverflow=async page=>expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
const json=(route,body,status=200)=>route.fulfill({status,contentType:'application/json',body:JSON.stringify(body)});

test('R06 tablet hero keeps its copy and actions clear of the planning card at responsive boundaries',async({page},info)=>{
  await page.emulateMedia({reducedMotion:'reduce'});
  for(const width of [390,760,768,820,940,941,1024,1100,1150,1279,1280,1440]){
    await page.setViewportSize({width,height:1000});await page.goto('/website/');
    await page.evaluate(()=>document.fonts.ready);
    const board=page.locator('.hero-board');
    await expect(board).toHaveCSS('opacity','1');
    const rectangles=await page.locator('.hero').evaluate(hero=>{
      const bounds=element=>{const r=element.getBoundingClientRect();return {left:r.left,top:r.top,right:r.right,bottom:r.bottom};};
      return {card:bounds(hero.querySelector('.hero-board')),content:[...hero.querySelectorAll('.hero-copy .eyebrow,.hero-copy h1,.hero-copy .lead,.hero-copy .actions a,.hero-copy .hero-note')].map(element=>({label:element.textContent.trim(),...bounds(element)}))};
    });
    for(const rect of rectangles.content){
      const overlapX=Math.min(rect.right,rectangles.card.right)-Math.max(rect.left,rectangles.card.left);
      const overlapY=Math.min(rect.bottom,rectangles.card.bottom)-Math.max(rect.top,rectangles.card.top);
      expect(overlapX>0.5&&overlapY>0.5,`${width}px: planning card covers ${rect.label}`).toBe(false);
    }
    await noOverflow(page);
    if([390,768,1024,1440].includes(width)){
      await expect.poll(()=>page.locator('.hero-art').evaluate(image=>image.complete&&image.naturalWidth>0)).toBe(true);
      await page.screenshot({path:info.outputPath('home-'+width+'.png')});
      if(width===768)await page.locator('.hero').screenshot({path:info.outputPath('home-hero-768.png')});
    }
  }
});

test('R06 hero follows pointer motion after its introduction and respects reduced motion',async({page})=>{
  await page.setViewportSize({width:1440,height:1000});await page.emulateMedia({reducedMotion:'no-preference'});
  await page.goto('/website/');
  const hero=page.locator('.hero-art');
  await expect.poll(()=>hero.evaluate(image=>image.getAnimations().every(animation=>animation.playState==='finished'))).toBe(true);
  await page.mouse.move(1150,480);
  await expect.poll(()=>hero.evaluate(image=>getComputedStyle(image).transform)).not.toBe('matrix(1, 0, 0, 1, 0, 0)');
  expect(await hero.evaluate(image=>getComputedStyle(image).transform)).not.toBe('none');
  await page.emulateMedia({reducedMotion:'reduce'});await page.mouse.move(1000,400);
  await expect(hero).toHaveCSS('transform','none');
});

for(const width of [1440,768,390])test('R06 actual Gantt capture '+width+'px keeps the shared case, enlargement and focus return',async({page},info)=>{
  const example=exampleProject('nl');
  await page.setViewportSize({width,height:1000});await page.emulateMedia({reducedMotion:'reduce'});
  await page.goto('/functies/projectplanning/');
  // The hand-drawn nine-row starter preview was replaced by the real capture
  // of the same hall case used by Projects, Capacity and the planning board.
  const preview=page.locator('.page-hero [data-example-view="gantt"]');
  await expect(preview).toHaveCount(1);
  await expect(page.locator('[data-gantt-preview]')).toHaveCount(0);
  const capture='/assets/website/planning-gantt-nl.png'+EXAMPLE_ASSET_VERSION;
  const expand=preview.locator('a[data-example-image]'),image=expand.locator('img');
  await expect(expand).toHaveAttribute('href',capture);
  await expect(image).toHaveAttribute('alt','Gantt · '+example.name);
  await expect(preview.locator('figcaption')).toContainText('Echte productweergave met fictieve gegevens.');
  await expect(preview.locator('figcaption')).toContainText(example.dateLabel);
  await expect(preview.locator('figcaption')).toContainText('Hal Noord uit dezelfde case: drie taken, 12 mensuren. Hal Zuid heeft twee taken en 4 mensuren.');
  await expect.poll(()=>image.evaluate(i=>[i.complete,i.naturalWidth,i.naturalHeight])).toEqual([true,1680,800]);
  await noOverflow(page);
  await expand.focus();await page.keyboard.press('Enter');
  await expect(page).toHaveURL(new URL(capture,page.url()).href);
  await expect.poll(()=>page.locator('img').evaluate(i=>[i.naturalWidth,i.naturalHeight])).toEqual([1680,800]);
  await page.goBack();
  await expect(preview).toBeVisible();
  // The shared five-task schedule still provides the in-page dialog, whose
  // close control and Escape must remain usable with focus returning correctly.
  const schedule=page.locator('[data-example-schedule]'),zoom=schedule.locator('.case-zoom'),dialog=schedule.locator('dialog');
  await expect(zoom.locator('[data-example-project]')).toHaveCount(2);
  await expect(zoom.locator('.case-track i')).toHaveCount(5);
  await zoom.focus();await page.keyboard.press('Enter');
  await expect(dialog).toBeVisible();
  await expect(dialog.locator('.case-grid')).toHaveText(await zoom.locator('.case-grid').innerText(),{useInnerText:true});
  await expect(dialog.locator('form button')).toBeInViewport({ratio:.95});
  const bounds=await dialog.boundingBox();expect(bounds.x).toBeGreaterThanOrEqual(0);expect(bounds.x+bounds.width).toBeLessThanOrEqual(width+1);
  await page.screenshot({path:info.outputPath('planning-zoom-'+width+'.png')});
  await page.keyboard.press('Escape');await expect(dialog).toBeHidden();await expect(zoom).toBeFocused();
  await noOverflow(page);
  await page.goto('/website/');await noOverflow(page);
  await expect(page.locator('.hero-board')).toHaveCSS('opacity','1');
  await expect.poll(()=>page.locator('.hero-art').evaluate(i=>i.complete&&i.naturalWidth>0)).toBe(true);
  expect(await page.locator('.hero-art').evaluate(i=>i.currentSrc)).toMatch(/planning-site(?:-240|-800)?\.webp$/);
  await page.screenshot({path:info.outputPath('home-'+width+'.png')});
  if(width===1440)await page.locator('.product-showcase').screenshot({path:info.outputPath('showcase-1440.png')});
});

test('R06 capacity keeps the shared case demand and assignments distinct on desktop, tablet and mobile',async({page},info)=>{
  const example=exampleProject('nl');
  await page.emulateMedia({reducedMotion:'reduce'});await page.setViewportSize({width:1440,height:1000});
  await page.goto('/functies/capaciteitsplanning/');
  const matrices=page.locator('[data-example-capacity="'+example.id+'"]');
  await expect(matrices).toHaveCount(2);
  await expect(page.locator('[data-capacity-matrix]')).toHaveCount(0);
  const expectedCells=['12 h','9 h','4 h','4 h','16 h','13 h'];
  for(const width of [1440,768,390]){
    await page.setViewportSize({width,height:844});
    for(const matrix of await matrices.all()){
      await expect(matrix.getByRole('heading',{name:example.name,exact:true})).toBeVisible();
      await expect(matrix).toContainText(example.dateLabel);
      await expect(matrix.locator('thead th')).toHaveText(['Project','Benodigd','Toegewezen']);
      await expect(matrix.locator('tbody th')).toHaveText(['Hal Noord','Hal Zuid','Totaal']);
      await expect(matrix.locator('tbody td')).toHaveText(expectedCells);
      await expect(matrix).toContainText('Beschikbaar: 32 h · Benodigd: 16 h · Verschil: 16 h · Nog toe te wijzen: 3 h');
      await expect(matrix).toContainText('Dit dagtotaal vervangt geen controle per medewerker, vaardigheid en tijdvak.');
      await matrix.locator('tbody td').last().scrollIntoViewIfNeeded();
      await expect(matrix.locator('tbody td').last()).toBeInViewport({ratio:.95});
      await noOverflow(page);
    }
  }
  const schedule=page.locator('[data-example-schedule]'),zoom=schedule.locator('.case-zoom'),dialog=schedule.locator('dialog');
  await zoom.focus();await page.keyboard.press('Enter');
  await expect(dialog).toBeVisible();
  await expect(dialog.locator('[data-example-project]')).toHaveCount(2);
  await expect(dialog.locator('.case-track i')).toHaveCount(5);
  await expect(dialog.locator('form button')).toBeInViewport({ratio:.95});
  await page.keyboard.press('Escape');await expect(dialog).toBeHidden();await expect(zoom).toBeFocused();
  await noOverflow(page);await matrices.last().screenshot({path:info.outputPath('capacity-mobile.png')});
});

for(const [slug,title] of [['project-plannen','Een project plannen'],['capaciteit','Capaciteit beoordelen'],['bedrijf-inrichten','Een bedrijf inrichten']])test('R06 guided tour '+slug+' traverses all four steps without production writes',async({page})=>{
  const writes=[];page.on('request',req=>{if(new URL(req.url()).pathname.startsWith('/api/')&&req.method()!=='GET')writes.push(req.url());});
  await page.setViewportSize({width:390,height:844});await page.emulateMedia({reducedMotion:'reduce'});
  await page.goto('/demo/'+slug+'/');await expect(page.getByRole('heading',{level:1})).toHaveText(title);
  const tour=page.locator('[data-guided-tour]');
  for(let i=0;i<4;i++){
    await expect(tour.locator('[data-tour-panel="'+i+'"]')).toBeVisible();
    await expect(tour.locator('[data-tour-progress]')).toHaveText('Stap '+(i+1)+' van 4');
    await noOverflow(page);
    if(i<3)await tour.getByRole('button',{name:'Volgende stap',exact:true}).click();
  }
  await tour.getByRole('button',{name:'Opnieuw bekijken',exact:true}).click();
  await expect(tour.locator('[data-tour-panel="0"]')).toBeVisible();
  await expect(tour.getByRole('button',{name:'Vorige stap',exact:true})).toBeDisabled();
  expect(writes).toEqual([]);
});

test('R06 all five released modules open their own explanation and company demos remain explicitly fictitious',async({page,request})=>{
  await page.goto('/functies/');
  const links=page.locator('.module-detail-link');await expect(links).toHaveCount(5);
  const hrefs=await links.evaluateAll(elements=>elements.map(element=>element.getAttribute('href')));expect(new Set(hrefs).size).toBe(5);
  for(const href of hrefs){const response=await request.get(href);expect(response.status(),href).toBe(200);const html=await response.text();
    if(href==='/functies/modules/planbord/'){
      expect(html).toContain('Planbord toevoegen aan Gantt');
      expect(html).toContain('href="/demo/aanvragen/"');
      expect(html).toContain('ook zonder Capaciteit');
    }else{
      expect(html).toContain('Bekijk een passende rondleiding');expect(html).toContain('Uw bedrijfslidmaatschap');
    }
    expect((html.match(/<h1/g)||[]).length).toBe(1);}
  for(const slug of ['voorbeeld-metaal','noord-montage','meerdere-bedrijven']){await page.goto('/demo/'+slug+'/');await expect(page.getByText('Dit is een illustratief bedrijfsvoorbeeld.',{exact:false})).toBeVisible();await expect(page.locator('[data-guided-tour]')).toHaveCount(1);}
});

test('R06 login only shows configured methods and uses the native Access destination',async({page,baseURL})=>{
  const origin=new URL(baseURL).origin;
  await page.route('**/api/auth-methods?**',route=>json(route,{ok:true,provider:'cloudflare-access',selection:'cloudflare-access',loginUrl:origin+'/app/',methodsConfigured:true,methods:[{type:'onetimepin',label:'E-mailcode',icon:'mail'}]}));
  await page.goto('/inloggen/?next=/app/');
  await expect(page.locator('.login-method')).toHaveCount(1);await expect(page.locator('.login-method-label')).toHaveText('Inloggen met e-mailcode');
  await expect(page.locator('.login-method')).toHaveAttribute('href',origin+'/app/');
  await expect(page.locator('[data-login-primary]')).toHaveAttribute('href',origin+'/app/');
  await expect(page.locator('[data-login-panel]')).not.toContainText('Microsoft');await expect(page.locator('[data-login-panel]')).not.toContainText('Google');
  await page.getByText('Hoe werkt inloggen met e-mail?',{exact:true}).click();
  await expect(page.locator('[data-login-email-help]')).toContainText('Een apart CWS-wachtwoord is niet nodig.');
  await expect(page.locator('[data-login-email-help]')).toContainText('de laatst ontvangen code');
  await noOverflow(page);
});

test('R06 login presents configured OTP and Passkey through the native Access chooser',async({page,baseURL},info)=>{
  const origin=new URL(baseURL).origin;
  // Presentation contract only: this fixture does not activate or authenticate a real Passkey provider.
  await page.route('**/api/auth-methods?**',route=>json(route,{ok:true,provider:'cloudflare-access',selection:'cloudflare-access',loginUrl:origin+'/app/',available:true,methodsConfigured:true,methods:[{type:'onetimepin',label:'E-mailcode',icon:'mail'},{type:'passkeys',label:'Passkey',icon:'key'}]}));
  for(const width of [1440,390]){
    await page.setViewportSize({width,height:1000});
    await page.goto('/inloggen/?next=/app/');
    await expect(page.locator('[data-login-method]')).toHaveCount(1);
    await expect(page.locator('[data-login-method=access]')).toHaveAttribute('data-providers','passkeys onetimepin');
    await expect(page.locator('[data-login-method=access]')).toHaveAttribute('href',origin+'/app/');
    await expect(page.locator('[data-login-copy]')).toContainText('Kies uw methode op de beveiligde inlogpagina.');
    await expect(page.locator('[data-login-panel]')).not.toContainText('Microsoft');
    await expect(page.locator('[data-login-panel]')).not.toContainText('Google');
    await noOverflow(page);
    await page.screenshot({path:info.outputPath('login-otp-passkey-'+width+'.png')});
  }
});

test('login preserves invitation destination for configured Google and email without activating providers',async({page,baseURL})=>{
  const origin=new URL(baseURL).origin,target='/uitnodiging/?token=uitnodiging&company=bedrijf',requests=[];
  await page.route('**/api/auth-methods?**',route=>{requests.push(new URL(route.request().url()).searchParams.get('next'));return json(route,{ok:true,available:true,loginUrl:origin+target,methods:[{type:'google',label:'Google'},{type:'google-apps',label:'Google Workspace'},{type:'onetimepin',label:'E-mailcode'}]});});
  await page.goto('/inloggen/?next='+encodeURIComponent(target));
  await expect(page.locator('[data-login-method]')).toHaveCount(1);
  await expect(page.locator('[data-login-method=access]')).toHaveAttribute('data-providers','google onetimepin');
  await expect(page.locator('[data-login-method=access]')).toHaveAttribute('href',origin+target);
  expect(requests).toEqual([target]);
  await expect(page.locator('[data-login-copy]')).toContainText('het e-mailadres waarmee u toegang heeft');
});

test('configured CWS password uses the protected order continuation and explains email verification and reset',async({page,baseURL})=>{
  const origin=new URL(baseURL).origin;
  const target='/beheer/?start=1&plan=standard-month&draft=opaque';
  await page.route('**/api/auth-methods?**',route=>{
    const query=new URL(route.request().url()).searchParams;
    expect(query.get('next')).toBe(target);
    expect(query.get('lang')).toBe('en');
    return json(route,{ok:true,available:true,loginUrl:origin+target+'&lang=en',methods:[{type:'oidc',label:'Bedrijfsaccount'},{type:'cws-password',label:'CWS-wachtwoord'}]});
  });
  await page.goto('/en/inloggen/?lang=en&next='+encodeURIComponent(target));
  const method=page.locator('[data-login-method=access]');
  await expect(method).toHaveAttribute('href',origin+target+'&lang=en');
  await expect(method).toHaveAccessibleDescription(/CWS password.*company account/i);
  await expect(page.locator('[data-login-primary]')).toBeHidden();
  await expect(method).toHaveAttribute('data-providers','cws-password oidc');
  await expect(page.locator('[data-login-email-help]')).toBeHidden();
  await page.route('**/beheer/?**',route=>route.fulfill({contentType:'text/html',body:'<main>Protected handoff</main>'}));
  await method.click();
  await expect(page).toHaveURL(origin+target+'&lang=en');
});

test('login unavailable metadata keeps a safe app destination and never creates a null login link',async({page,baseURL})=>{
  const origin=new URL(baseURL).origin;
  await page.route('**/api/auth-methods?**',route=>json(route,{ok:true,available:false,loginUrl:null,methods:[{type:'google',label:'Google'}]}));
  await page.goto('/inloggen/?next='+encodeURIComponent('/app/../../unrelated'));
  await expect(page.locator('[data-login-copy]')).toContainText('Open de beveiligde inlogpagina');
  await expect(page.locator('[data-login-primary]')).toHaveAttribute('href',origin+'/app/');
  await expect(page.locator('.login-method')).toHaveCount(0);
  await expect(page.locator('[data-login-email-help]')).toBeHidden();
});

test('login malformed provider metadata is ignored without breaking the valid email choice',async({page,baseURL})=>{
  const origin=new URL(baseURL).origin;
  await page.route('**/api/auth-methods?**',route=>json(route,{ok:true,available:true,loginUrl:origin+'/app/',methods:[null,{type:'google',label:'<script>'},{type:'invented',label:'Fake'},{type:'onetimepin',label:'E-mailcode'},{type:'onetimepin',label:'E-mailcode'}]}));
  await page.goto('/inloggen/');
  await expect(page.locator('.login-method-label')).toHaveText(['Inloggen met e-mailcode']);
  await expect(page.locator('[data-login-panel]')).not.toContainText('Google');
  await expect(page.locator('[data-login-email-help]')).toBeVisible();
});

const plan={id:'annual',name:'Bewaard jaarpakket',interval:'year',paymentType:'oneoff',amountCents:10000,taxRateBps:2100,totalCents:12100,currency:'EUR',seatLimit:6,moduleIds:['*'],enabled:true};
const billing={name:'Bewaarde Werkplaats',email:'facturen@example.test',addressLine:'Werkstraat 42',postalCode:'7600 AA',city:'Borne',country:'NL',vatId:'NL123456789B01'};
async function billingFixture(page,options={}){
  const calls={checkout:[],status:[]};let paid=false;
  await page.route('**/api/**',route=>{
    const req=route.request(),url=new URL(req.url());
    if(url.pathname==='/api/companies')return json(route,{ok:true,selectedCompanyId:'co_resume',user:{email:'owner@example.test'},companies:[{id:'co_resume',name:'Bedrijfsnaam',contactEmail:'owner@example.test',role:'admin',status:'pending',settings:{}}]});
    if(url.pathname==='/api/billing/catalog')return json(route,{ok:true,checkoutAvailable:true,mode:'test',plans:[plan],termsVersion:'r06-reviewed'});
    if(url.pathname==='/api/billing/profile')return json(route,{ok:true,billing});
    if(url.pathname==='/api/billing/methods')return json(route,{ok:true,available:true,mode:'test',methods:[{id:'wero',name:'Wero'},{id:'creditcard',name:'Betaalkaart'}]});
    if(url.pathname==='/api/billing/status'){
      calls.status.push(url.searchParams.get('orderId'));
      const status=paid?'paid':options.status||'canceled';
      return json(route,{ok:true,canRetry:status==='canceled',order:{id:'order_resume',status,resumable:status==='canceled',fulfillmentStatus:paid?'test_paid':'pending',mode:'test',planId:plan.id,planName:plan.name,plan,billing,method:'creditcard',termsVersion:'old-version',totalCents:12100,amountCents:10000,currency:'EUR'}});
    }
    if(url.pathname==='/api/billing/checkout'){calls.checkout.push({body:req.postDataJSON(),headers:req.headers()});if(options.checkoutError)return json(route,{ok:false,code:'ORDER_PRICE_CHANGED',error:'Pakket gewijzigd'},409);paid=true;return json(route,{ok:true,orderId:'order_resume',status:'paid',mode:'test'});}
    return route.fallback();
  });return calls;
}

test('R06 resume restores the same order, full address, method and review before one new attempt',async({page})=>{
  const calls=await billingFixture(page);await page.goto('/betalen/?orderId=order_resume');
  await expect(page.locator('[data-resume-notice]')).toContainText('Bewaarde bestelling order_resume');
  await expect(page.locator('[name=planChoice]')).toBeDisabled();
  await expect(page.locator('[data-summary-period]')).toHaveText('Eén jaar');
  await expect(page.locator('[data-summary-note]')).toContainText('Er volgt geen automatische verlenging.');
  for(const key of Object.keys(billing))await expect(page.locator('[name="billing-'+key+'"]')).toHaveValue(billing[key]);
  await page.getByRole('button',{name:'Verder naar controleren',exact:true}).click();
  await expect(page.locator('[data-checkout-review]')).toContainText('Werkstraat 42');await expect(page.locator('[data-checkout-review]')).toContainText('Bewaard jaarpakket');
  await expect(page.locator('[data-recurring-consent]')).toBeHidden();
  expect(calls.checkout).toHaveLength(0);
  await page.getByRole('button',{name:'Verder naar betalen',exact:true}).click();await expect(page.locator('[name=acceptTerms]')).toBeFocused();
  await page.locator('[name=acceptTerms]').check();await page.getByRole('button',{name:'Verder naar betalen',exact:true}).click();
  await expect(page.getByRole('radio',{name:'Betaalkaart',exact:true})).toBeChecked();
  await page.getByRole('button',{name:'Betaling bevestigen',exact:true}).click();
  await expect(page).toHaveURL(/\/betalen\/status\/\?orderId=order_resume&company=co_resume$/);await expect(page.getByRole('heading',{level:1})).toHaveText('Testbetaling ontvangen');
  expect(calls.checkout).toHaveLength(1);expect(calls.checkout[0].body).toMatchObject({resumeOrderId:'order_resume',planId:'annual',billing,method:'creditcard',termsVersion:'r06-reviewed',acceptTerms:true});
  expect(calls.checkout[0].headers['x-cws-company']).toBe('co_resume');expect(calls.checkout[0].headers['x-cws-identity']).toBe('owner@example.test');
});

test('R06 a pending resumed order returns to status without making another payment',async({page})=>{
  const calls=await billingFixture(page,{status:'pending'});await page.goto('/betalen/?orderId=order_resume');
  await expect(page).toHaveURL(/\/betalen\/status\/\?orderId=order_resume&company=co_resume$/);
  await expect(page.getByRole('heading',{level:1})).toHaveText('De betaling is nog in behandeling');expect(calls.checkout).toHaveLength(0);
});

test('R06 saved billing profile prefills a new order and changed saved prices remain blocked',async({page})=>{
  await billingFixture(page);await page.goto('/betalen/');
  for(const key of Object.keys(billing))await expect(page.locator('[name="billing-'+key+'"]')).toHaveValue(billing[key]);
  await page.unroute('**/api/**');const calls=await billingFixture(page,{checkoutError:true});await page.goto('/betalen/?orderId=order_resume');
  await page.getByRole('button',{name:'Verder naar controleren',exact:true}).click();await page.locator('[name=acceptTerms]').check();await page.getByRole('button',{name:'Verder naar betalen',exact:true}).click();await page.getByRole('button',{name:'Betaling bevestigen',exact:true}).click();
  await expect(page.locator('#checkout-form .form-status[role="status"]')).toContainText('Er is geen nieuwe betaling gestart.');
  await expect(page).toHaveURL(/\/betalen\/\?orderId=order_resume$/);expect(calls.checkout).toHaveLength(1);
  await page.getByRole('button',{name:'Bestelling controleren',exact:true}).click();await page.getByRole('button',{name:'Gegevens wijzigen',exact:true}).click();
  await expect(page.locator('[name="billing-addressLine"]')).toHaveValue('Werkstraat 42');
});
