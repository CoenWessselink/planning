import {test,expect} from '@playwright/test';
import {startDemoGatewayHarness} from '../helpers/demo-server.mjs';

let harness;
test.beforeAll(async()=>{harness=await startDemoGatewayHarness();});
test.afterAll(async()=>{await harness?.stop();});
const copy={
  nl:{heading:'Welke planning wil je proberen?',sector:'Staalbouwer',choose:'Andere demo kiezen',tour:'Rondleiding',tourTitle:'1. Verplaats een taak in productie',next:'Volgende',step2:'2. Bekijk wat er verandert in de bezetting',failed:'We konden je demo niet openen'},
  de:{heading:'Welche Planung möchten Sie ausprobieren?',sector:'Stahlbauer',choose:'Andere Demo auswählen',tour:'Rundgang',tourTitle:'1. Eine Fertigungsaufgabe verschieben',next:'Weiter',step2:'2. Die Änderung der Auslastung prüfen',failed:'Ihre Demo konnte nicht geöffnet werden'},
  en:{heading:'Which schedule would you like to try?',sector:'Steel fabricator',choose:'Choose another demo',tour:'Guided tour',tourTitle:'1. Move a production task',next:'Next',step2:'2. Review the change in capacity',failed:'We could not open your demo'}
};
async function visitor(browser,language){
  const context=await browser.newContext({viewport:{width:language==='de'?390:1440,height:language==='de'?844:1000}});
  const external=[],errors=[];
  await context.route('**/*',route=>{
    const u=new URL(route.request().url());
    if(['http:','https:'].includes(u.protocol)&&![harness.publicOrigin,harness.demoOrigin].includes(u.origin)){
      external.push(u.origin+u.pathname);return route.abort('blockedbyclient');
    }
    return route.continue();
  });
  const page=await context.newPage();page.on('pageerror',error=>errors.push(String(error)));
  return {context,page,errors,external};
}
for(const language of ['nl','de','en'])test(`real demo handoff, chooser, app, tour and return keep ${language} across separate hosts`,async({browser},testInfo)=>{
  const {context,page,errors,external}=await visitor(browser,language),c=copy[language];
  try{
    await page.goto(harness.publicOrigin+'/demo/aanvragen/?sector=installateur&lang='+language);
    await expect(page.locator('[data-cws-language]')).toHaveValue(language);
    await page.locator('[name=name]').fill('Language visitor '+language);
    await page.locator('[name=company]').fill('Language sample '+language);
    await page.locator('[name=email]').fill('demo-language-'+language+'@example.test');
    await page.locator('[name=acceptPrivacy]').check();
    const exchange=page.waitForRequest(request=>new URL(request.url()).pathname==='/api/demo/exchange');
    await page.locator('#demo-request-form button[type=submit]').click();
    const exchanged=await exchange;
    expect(new URL(exchanged.url()).search).toBe('');
    await expect(page).toHaveURL(harness.demoOrigin+'/keuze/?sector=installateur&lang='+language);
    expect(new URL(page.url()).hash).toBe('');
    await expect(page.locator('html')).toHaveAttribute('lang',language);
    await expect(page.locator('[data-cws-language]')).toHaveValue(language);
    await expect(page.locator('h1')).toHaveText(c.heading);
    await expect(page.locator('[data-demo-sector]')).toHaveCount(11);
    await expect(page.locator('[data-demo-card]').first()).toHaveAttribute('data-demo-card','installateur');
    await expect(page.locator('[data-demo-card=staalbouwer] h2')).toHaveText(c.sector);
    await expect(page.locator('[data-demo-card=staalbouwer] ul')).toContainText('Bedrijfshal Noord');
    await expect(page.locator('[data-demo-website]')).toHaveAttribute('href',harness.publicOrigin+'/?lang='+language);
    expect(await page.evaluate(()=>localStorage.getItem('cws_language'))).toBe(language);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
    await page.screenshot({path:testInfo.outputPath('demo-choice-'+language+'.png'),fullPage:true});
    await page.locator('[data-demo-sector=staalbouwer]').click();
    await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');
    expect(new URL(page.url()).searchParams.get('lang')).toBe(language);
    await expect(page.locator('html')).toHaveAttribute('lang',language);
    await expect(page.frameLocator('#appFrame').locator('html')).toHaveAttribute('lang',language);
    await expect(page.locator('#cwsDemoBar strong')).toHaveText('DEMO · '+c.sector);
    await expect(page.locator('#cwsDemoBar [data-demo-exit]')).toHaveAttribute('href',harness.publicOrigin+'/aanmelden/?lang='+language);
    expect(await page.evaluate(()=>CWS.getState().projects.byId['ST-DEMO-1'].name)).toBe('Bedrijfshal Noord');
    await page.getByRole('button',{name:c.tour,exact:true}).click();
    await expect(page.locator('#demoTour h2')).toHaveText(c.tourTitle);
    await page.locator('#demoTour').getByRole('button',{name:c.next,exact:true}).click();
    await expect(page.locator('#demoTour h2')).toHaveText(c.step2);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
    await page.screenshot({path:testInfo.outputPath('demo-tour-'+language+'.png'),fullPage:true});
    await page.locator('.demo-tips-close').click();
    await page.getByRole('button',{name:c.choose,exact:true}).click();
    await expect(page).toHaveURL(harness.demoOrigin+'/keuze/?sector=staalbouwer&lang='+language);
    await expect(page.locator('h1')).toHaveText(c.heading);
    const nextLanguage=language==='en'?'de':'en';
    await page.locator('[data-cws-language]').selectOption(nextLanguage);
    await expect(page.locator('h1')).toHaveText(copy[nextLanguage].heading);
    await page.locator('[data-demo-sector=aannemer]').click();
    await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');
    expect(new URL(page.url()).searchParams.get('lang')).toBe(nextLanguage);
    expect(await page.evaluate(()=>CWS.getState().projects.byId['BO-DEMO-1'].name)).toBe('Nieuwbouw 12 woningen');
    expect(errors).toEqual([]);expect(external).toEqual([]);expect(harness.failures).toEqual([]);
    expect(harness.snapshotMain()).toBe(harness.mainBefore);
  }finally{await context.close();}
});

test('invalid grants and missing sessions keep the selected language without trusting redirect data',async({browser})=>{
  const {context,page,errors}=await visitor(browser,'de');
  try{
    const exchange=page.waitForResponse(response=>new URL(response.url()).pathname==='/api/demo/exchange');
    await page.goto(harness.demoOrigin+'/start/?lang=de&next=https%3A%2F%2Fforeign.example%2F#invalid-demo-grant');
    expect((await exchange).status()).toBe(401);
    await expect(page.locator('h1')).toHaveText(copy.de.failed);
    await expect(page.locator('#demoStartStatus')).toHaveText('Dieser Demolink ist ungültig oder abgelaufen. Fordern Sie die Demo erneut an.');
    await expect(page).toHaveURL(harness.demoOrigin+'/start/?lang=de');
    await expect(page.locator('#demoRequestAgain')).toHaveAttribute('href',harness.publicOrigin+'/demo/aanvragen/?lang=de');
    await page.goto(harness.demoOrigin+'/app/?lang=de&next=https%3A%2F%2Fforeign.example%2F');
    await expect(page).toHaveURL(harness.publicOrigin+'/demo/aanvragen/?reason=session&lang=de');
    await expect(page.locator('html')).toHaveAttribute('lang','de');
    const response=await context.request.get(harness.demoOrigin+'/app/?lang=unsupported',{maxRedirects:0,headers:{Cookie:''}});
    expect(response.status()).toBe(303);
    expect(response.headers().location).toBe(harness.publicOrigin+'/demo/aanvragen/?reason=session');
    expect(errors).toEqual([]);
  }finally{await context.close();}
});
