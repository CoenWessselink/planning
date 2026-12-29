import {test,expect} from '@playwright/test';

const cases=[
  {lang:'nl',width:1440,title:'Basisdemo met voorbeeldproject',ready:'Basisdemo staat klaar',project:'Voorbeeldproject · bedrijfshal'},
  {lang:'en',width:390,title:'Starter demo with an example project',ready:'Starter demo is ready',project:'Example project · workshop'},
  {lang:'de',width:390,title:'Basisdemo mit Beispielprojekt',ready:'Basisdemo ist bereit',project:'Beispielprojekt · Werkhalle'}
];
for(const example of cases)test(`new company, invitation and starter project work in ${example.lang} at ${example.width}px`,async({page,browser,baseURL},info)=>{
  expect(new URL(baseURL).hostname).toBe('127.0.0.1');
  const suffix=crypto.randomUUID().slice(0,8),email=`starter-${suffix}@example.test`,companyName=`Starter ${suffix}`,missing=new Set(),errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  await page.setViewportSize({width:example.width,height:900});
  await page.goto(`/beheer/?tab=platform&lang=${example.lang}`);
  await page.locator('[data-action=platform-create]').click();
  await expect(page.locator('#field-starterDemo')).toHaveValue('1');
  await expect(page.locator('#field-starterDemo option:checked')).toHaveText(example.title);
  await page.locator('#field-name').fill(companyName);await page.locator('#field-contactEmail').fill(email);
  const collect=async()=>{for(const key of await page.evaluate(()=>CWSLocale.missing()))missing.add(key);};
  await collect();await page.screenshot({path:info.outputPath(`company-start-${example.lang}.png`),fullPage:true});
  await page.locator('#dialogSubmit').click();
  await page.locator('#field-ownerEmail').fill(email);await page.locator('#field-ownerName').fill('Demo owner');await page.locator('#field-status').selectOption('active');
  await collect();await page.locator('#dialogSubmit').click();await collect();
  const creating=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/platform'&&r.request().method()==='POST');
  await page.locator('#dialogSubmit').click();const response=await creating;expect(response.status(),await response.text()).toBe(201);
  const created=await response.json();expect(created.company.starterDemo.language).toBe(example.lang);expect(created.emailSent).toBe(false);
  await expect(page.locator('[data-starter-demo-ready]')).toContainText(example.ready);await collect();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
  expect([...missing]).toEqual([]);expect(errors).toEqual([]);
  const owner=await browser.newContext({baseURL,viewport:{width:example.width,height:900},extraHTTPHeaders:{'X-CWS-Local-User-Email':email}});
  try{
    const app=await owner.newPage();await app.goto(created.inviteUrl);await app.locator('[data-action=accept-invite]').click();
    await expect(app).toHaveURL(/tab=bedrijven/);
    await app.locator('.company-card').filter({hasText:companyName}).locator('[data-action=select-company][data-planning=true]').click();
    await expect(app.locator('body')).toHaveAttribute('data-cws-ready','true');
    await expect(app.locator('#appFrame')).toHaveAttribute('data-active-app','projecten');
    // R21 renders only the active project list. Mobile uses cards, desktop uses rows.
    const projectList=app.frameLocator('#appFrame').locator(example.width<768?'#mobileProjectCards':'#rows');
    await expect(projectList).toBeVisible();
    await expect(projectList).toContainText(example.project);
    expect(await app.evaluate(()=>CWS.getStateMetrics().projectCount)).toBe(1);
    const stored=await owner.request.get('/api/state');expect(stored.ok(),await stored.text()).toBe(true);
    const state=JSON.parse((await stored.json()).stateJson);expect(state.meta.starterDemo.version).toBe(1);
    expect(state.ganttV2.byProject['CWS-DEMO-P1'].rows.filter(r=>r.type==='task'&&!r.milestone)).toHaveLength(3);
    await app.screenshot({path:info.outputPath(`starter-project-${example.lang}.png`),fullPage:true});
    await app.reload();await expect(app.locator('body')).toHaveAttribute('data-cws-ready','true');
    await expect(projectList).toBeVisible();
    await expect(projectList).toContainText(example.project);
    expect(await app.evaluate(()=>CWS.getStateMetrics().projectCount)).toBe(1);
  }finally{await owner.close();}
});
