import assert from 'node:assert/strict';
import test from 'node:test';
import { parseArgs, reviewAccessCallback, reviewAuthMethods, reviewBillingCatalog, reviewPublishedPrices, reviewAdvertisedPrices, reviewPageAssets, trustedOrigin } from '../../../scripts/review-deployment.mjs';
import { ENVIRONMENTS } from '../../../scripts/build-release.mjs';
import { onRequestGet as getAuthMethods } from '../../../functions/api/auth-methods.js';
import { catalog } from '../../../functions/api/_billing.js';
import { createMigratedDb } from '../helpers/d1-sqlite.mjs';
import { expectedPageTitle, expectedSitemap, reviewPageTitle, reviewRobots, reviewSitemap } from '../../../scripts/review-deployment.mjs';
import { WEBSITE_LANGUAGES, localizedPath } from '../../../website/i18n.mjs';
import { readFile } from 'node:fs/promises';

test('final SEO titles follow the published R11 language order and R12 overrides for all 30 affected pages', async () => {
  const pages = JSON.parse(await readFile(new URL('../../../website/pages.json',import.meta.url), 'utf8'));
  const published = [], preview = [];
  for (const page of pages) for (const language of WEBSITE_LANGUAGES) {
    const route = localizedPath(page.path, language);
    if (expectedPageTitle(page, language, true, 'base') !== 'base') published.push(route);
    if (expectedPageTitle(page, language, false, 'base') !== 'base') preview.push(route);
  }
  const cases = ['/voor-wie/staalbouwer/', '/functies/capaciteitsplanning/', '/voor-wie/aannemer/',
    '/voor-wie/infra/', '/voor-wie/installateur/', '/voor-wie/machinebouwer/', '/voor-wie/productie-montage/',
    '/functies/modules/planbord/', '/functies/modules/gantt/', '/functies/projectplanning/'];
  const routes = list => list.flatMap(route => WEBSITE_LANGUAGES.map(l => localizedPath(route,l))).sort();
  assert.deepEqual(published.sort(), routes(cases));
  assert.deepEqual(preview.sort(), routes(cases.slice(0,2)));
  const title = (route, language) => expectedPageTitle(pages.find(page => page.path === route), language, true, 'base');
  assert.equal(title('/functies/modules/gantt/', 'nl'), 'Gantt-planning maken met taken en mijlpalen | CWS Planning');
  assert.equal(title('/voor-wie/installateur/', 'en'), 'Job scheduling for installation crews | CWS Planning');
  assert.equal(title('/voor-wie/installateur/', 'de'), 'Einsatzplanung für Installationsbetriebe | CWS Planning');
  assert.equal(title('/functies/capaciteitsplanning/', 'de'), 'Kapazitätsplanung berechnen | Excel-Vorlage und Beispiel');
  assert.equal(title('/voor-wie/staalbouwer/', 'en'), 'Steel fabrication scheduling | 84 columns in 3 weeks');
  assert.equal(title('/functies/modules/transportplanning/', 'nl'), 'base');
  assert.equal(title('/inloggen/', 'en'), 'base');
});

test('title review rejects a stale, missing, duplicated or wrong-language title', () => {
  const page = {path:'/voor-wie/staalbouwer/',private:false};
  const expected = expectedPageTitle(page, 'nl', true, 'old');
  reviewPageTitle('<title>Planningssoftware voor staalbouw | 84 kolommen in 3 weken</title>', expected);
  reviewPageTitle('<title data-cws-i18n="test">A &amp; B</title>', 'A & B');
  const current = '<title>' + expected + '</title>';
  for (const html of ['', current + current, '<title>old</title>',
    '<title>Planningssoftware voor staalconstructie en montage | CWS Planning</title>',
    '<title>' + expectedPageTitle(page, 'en', true, 'old') + '</title>']) {
    assert.throws(() => reviewPageTitle(html, expected));
  }
});

test('robots review requires both crawler exclusions and only the assigned production sitemap', () => {
  const origin = ENVIRONMENTS.production.publicOrigin;
  const rules = 'User-agent: *\nAllow: /\nDisallow: /api/\nDisallow: /cdn-cgi/l/email-protection\n';
  const live = rules + 'Sitemap: ' + origin + '/sitemap.xml\n';
  reviewRobots(live.replaceAll('\n', '\r\n'), origin, true);
  reviewRobots(rules, origin, false);
  assert.throws(() => reviewRobots(live, origin, false));
  for (const invalid of [rules, live.replace('Disallow: /api/\n',''),
    live.replace('Disallow: /cdn-cgi/l/email-protection\n',''), live.replace(origin, 'https://example.test'),
    live + 'Disallow: /\n']) assert.throws(() => reviewRobots(invalid, origin, true));
});

test('page asset review requires the final CSS version and rejects the previously released immutable URL', () => {
  const current='<link rel="stylesheet" href="/assets/website/site.css?v=20270102-login"><script src="/assets/website/site.js?v=20270102-login" defer></script>';
  assert.equal(reviewPageAssets(current).css,'/assets/website/site.css?v=20270102-login');
  const previous=current.replace('site.css?v=20270102-login','site.css?v=20261216-revision-login-templates');
  assert.notEqual(previous,current);
  assert.throws(()=>reviewPageAssets(previous),/Actuele CSS-verwijzing ontbreekt/);
  assert.throws(()=>reviewPageAssets(current.replace('site.css?v=20270102-login','site.css')),/Actuele CSS-verwijzing ontbreekt/);
});

test('public sitemap review includes localized guides and calculators, never private or preview pages', () => {
  const pages = [{path:'/', private:false}, {path:'/account/', private:true}];
  const host = ENVIRONMENTS.production.publicOrigin;
  assert.deepEqual(expectedSitemap(pages, host, false), []);
  const expected = expectedSitemap(pages, host, true);
  assert.equal(expected.length, 214);
  assert.ok(expected.includes(host + '/'));
  assert.ok(expected.includes(host + '/functies/balkenplanning-capaciteit/'));
  assert.ok(expected.includes(host + '/en/functies/field-guide/daily-weekly-capacity/'));
  assert.ok(expected.includes(host + '/de/functies/balkenplan-kapazitaet-vergleich/'));
  for (const route of ['/functies/gratis-tools/excel-planning-template/', '/functies/planning-delen-opdrachtgever/',
    '/en/functies/free-tools/weekly-planner/', '/en/functies/field-guide/engineering-team-scheduling/',
    '/de/functies/planrevisionen-teilen/', '/de/functies/praxiswissen/projektplanungssoftware-auswaehlen/']) {
    assert.ok(expected.includes(host + route), route);
  }
  assert.ok(!expected.includes(host + '/account/'));
  assert.throws(() => expectedSitemap([...pages, pages[0]], host, true), /Dubbele/);
});

test('the current independent sitemap inventory covers all 309 public pages and rejects missing, duplicate or unapproved routes', async () => {
  const manifest = JSON.parse(await readFile(new URL('../../../website/pages.json',import.meta.url),'utf8'));
  const rendered = manifest.flatMap(page => WEBSITE_LANGUAGES.map(language => ({...page,path:localizedPath(page.path,language)})));
  const host = ENVIRONMENTS.production.publicOrigin;
  const expected = expectedSitemap(rendered,host,true);
  assert.equal(expected.length,309);
  for (const prefix of ['/', '/en/', '/de/']) {
    const pages = expected.filter(url => {
      const route = new URL(url).pathname;
      return prefix === '/' ? !route.startsWith('/en/') && !route.startsWith('/de/') : route.startsWith(prefix);
    });
    assert.equal(pages.length,103,prefix);
  }
  for(const language of WEBSITE_LANGUAGES)assert.ok(expected.includes(host+localizedPath('/functies/modules/planbord/',language)),language+' public Planbord');
  assert.deepEqual(reviewSitemap([...expected].reverse(),expected),{entries:309});
  assert.throws(() => reviewSitemap(expected.filter(url=>url!==host+'/functies/planning-revisies-delen/'),expected), /ontbrekende/);
  assert.throws(() => reviewSitemap([...expected,expected[0]],expected), /dubbele/);
  assert.throws(() => reviewSitemap([...expected,host+'/account/'],expected), /onverwachte/);
});

test('the mail image must be the exact public PNG, usable from an external email client',async () => {
  const {readFile}=await import('node:fs/promises');
  const {reviewMailLogo}=await import('../../../scripts/review-deployment.mjs');
  const logo=await readFile(new URL('../../../assets/website/cws-logo-mail.png',import.meta.url));
  const ok={status:200,bytes:logo,headers:new Headers({'content-type':'image/png','cross-origin-resource-policy':'cross-origin'})};
  assert.equal(reviewMailLogo(ok,logo).bytes,logo.length);
  for(const override of [{status:404},{status:302},{bytes:Buffer.from('<html>')},
    {headers:new Headers({'content-type':'text/html'})},
    {headers:new Headers({'content-type':'image/png','cross-origin-resource-policy':'same-origin'})}]) {
    assert.throws(()=>reviewMailLogo({...ok,...override},logo));
  }
  const headers=(await readFile(new URL('../../../_headers',import.meta.url),'utf8')).replace(/\r/g,'');
  assert.ok(headers.includes('/assets/website/cws-logo-mail.png\n  ! Cross-Origin-Resource-Policy\n  Cross-Origin-Resource-Policy: cross-origin\n'));
  assert.equal(headers.match(/Cross-Origin-Resource-Policy: cross-origin/g).length,1);
});

const baseArgs = ['--environment=production', '--output=fixture-review.json'];
const appOrigin = 'https://planning-cop.pages.dev';
const expected = args => ({ mode: args['expected-billing-mode'], checkoutAvailable: args['expected-checkout'] === 'enabled', appOrigin });
const productionMethods = [{type:'passkeys',enabled:true},{type:'google',enabled:true},{type:'oidc',purpose:'cws-password',enabled:true}];
async function authMethods(methods, production = true) {
  const response = await getAuthMethods({
    request:new Request('https://www.cws-planning.com/api/auth-methods?next=%2Fapp%2F%3Fapp%3Dgantt'),
    env:{CWS_PUBLIC_URL:production?'https://www.cws-planning.com':'https://preview.example.test',CWS_APP_URL:appOrigin,CWS_ACCESS_LOGIN_METHODS:JSON.stringify(methods),CWS_SIGN_IN_CODE_ENABLED:"true"},
  });
  return response.json();
}

test('auth review verifies the CWS password and other published production methods and an empty preview contract', async () => {
  for (const production of [true,false]) {
    const methods = production ? productionMethods : [];
    assert.deepEqual(reviewAuthMethods(await authMethods(methods,production),{production,appOrigin,expectedPath:'/app/?app=gantt'}),{
      safeDestination:true,methods:production?['passkeys','google','cws-password']:[],
    });
  }
});

test('only production must advertise a boolean session check without session data', async () => {
  const options = {production:true,appOrigin,expectedPath:'/app/?app=gantt'};
  const live = await authMethods(productionMethods);
  const preview = await authMethods([],false);
  const {sessionCheck, ...missing} = live;
  assert.equal(sessionCheck,true);
  assert.throws(()=>reviewAuthMethods(missing,options));
  for (const value of [false,null,1,'true',{},undefined]) {
    assert.throws(()=>reviewAuthMethods({...live,sessionCheck:value},options));
  }
  assert.throws(()=>reviewAuthMethods({...live,sessionId:'unexpected'},options));
  assert.throws(()=>reviewAuthMethods({...preview,sessionCheck:true},{...options,production:false}));
});

test('production requires the fixed CWS code route only on the standalone login', async () => {
  const env = {CWS_PUBLIC_URL:'https://www.cws-planning.com',CWS_APP_URL:appOrigin,CWS_ACCESS_LOGIN_METHODS:productionMethods,CWS_SIGN_IN_CODE_ENABLED:'true'};
  const request = new Request('https://www.cws-planning.com/api/auth-methods?next=%2Fapp%2F');
  const data = await (await getAuthMethods({request,env})).json();
  const options = {production:true,appOrigin,expectedPath:'/app/'};
  assert.deepEqual(reviewAuthMethods(data,options).methods,['passkeys','google','cws-password','onetimepin']);
  for (const signInCodeUrl of [undefined,'https://other.example.test/']) {
    assert.throws(()=>reviewAuthMethods({...data,signInCodeUrl},options));
  }
  const signed = await authMethods(productionMethods);
  assert.throws(()=>reviewAuthMethods({...signed,signInCodeUrl:data.signInCodeUrl},{...options,expectedPath:'/app/?app=gantt'}));
});

test('auth review rejects missing or extra providers, provider secrets and unsafe public metadata', async () => {
  const data = await authMethods(productionMethods), options = {production:true,appOrigin,expectedPath:'/app/?app=gantt'};
  for (const change of [
    payload=>payload.methods.pop(),
    payload=>payload.methods.push({type:'google-apps',label:'Google Workspace',icon:'google'}),
    payload=>{payload.methods[2].client_secret='must-not-be-published';},
    payload=>{payload.methods[2].icon='mail';},
    payload=>{payload.methods[2].label='<script>';},
    payload=>{payload.methodsConfigured=false;},
    payload=>{payload.loginUrl='https://untrusted.example/app/?app=gantt';},
    payload=>{payload.extraProviderConfiguration={};},
  ]) {
    const candidate=structuredClone(data);change(candidate);
    assert.throws(()=>reviewAuthMethods(candidate,options));
  }
  assert.throws(()=>reviewAuthMethods(data,{...options,production:false}));
  assert.throws(()=>reviewAuthMethods(data,{...options,production:undefined}));
});

test('anonymous callback review records only routing evidence, never a completed login', () => {
  const response = { status: 400, headers: new Headers({ 'Content-Type': 'text/html; charset=UTF-8' }),
    text: '<!doctype html><title>Error &#12539; Cloudflare Access</title><p>Token required.</p>' };
  assert.deepEqual(reviewAccessCallback(response), {
    method: 'GET', status: 400, accessErrorPage: true, tokenProvided: false, authenticatedFlowVerified: false,
  });
});

test('anonymous callback review rejects the observed custom-domain 404 and unexpected success or redirects', () => {
  const headers = new Headers({ 'Content-Type': 'text/html' });
  assert.throws(() => reviewAccessCallback({ status: 404, headers,
    text: '<title>404 Not Found</title><h1>404 Not Found</h1><center>cloudflare</center>' }), /HTTP 404; verwacht 400/);
  for (const status of [200, 204, 301, 302, 303, 307, 308, 401, 403, 404, 500, 503]) {
    assert.throws(() => reviewAccessCallback({ status, headers,
      text: '<title>Error ・ Cloudflare Access</title>' }), /HTTP .*; verwacht 400/);
  }
});

test('anonymous callback review cannot pass on a generic 400, JSON error or wrong HTML page', () => {
  for (const [type, text] of [
    ['text/html', '<title>400 Bad Request</title><center>cloudflare</center>'],
    ['text/html', '<title>CWS Planning</title><p>Cloudflare Access</p>'],
    ['text/html', ''],
    ['application/json', '{"error":"Cloudflare Access"}'],
    ['text/plain', '<title>Error ・ Cloudflare Access</title>'],
  ]) assert.throws(() => reviewAccessCallback({ status: 400, headers: new Headers({ 'Content-Type': type }), text }));
});

test('deployment review defaults remain closed for preview and production', () => {
  for (const environment of ['preview', 'production']) {
    const args = parseArgs(['--environment', environment, '--output', 'fixture-review.json']);
    assert.equal(args['expected-billing-mode'], 'disabled');
    assert.equal(args['expected-checkout'], 'disabled');
    assert.equal(trustedOrigin(ENVIRONMENTS[environment].publicOrigin, 'website'), ENVIRONMENTS[environment].publicOrigin);
    assert.equal(trustedOrigin(ENVIRONMENTS[environment].appOrigin, 'app'), ENVIRONMENTS[environment].appOrigin);
  }
});

test('test/live billing and checkout expectations require valid explicit options', () => {
  for (const mode of ['test', 'live']) {
    const prepared = parseArgs([...baseArgs, '--expected-billing-mode', mode]);
    assert.equal(prepared['expected-checkout'], 'disabled', 'a key alone does not imply checkout approval');
    const enabled = parseArgs([...baseArgs, '--expected-billing-mode=' + mode, '--expected-checkout=enabled']);
    assert.deepEqual(expected(enabled), { mode, checkoutAvailable: true, appOrigin });
  }
  for (const extra of [
    ['--expected-checkout=enabled'],
    ['--expected-billing-mode=disabled', '--expected-checkout=enabled'],
    ['--expected-billing-mode=automatic'], ['--expected-checkout=true'],
    ['--expected-billing-mode=test', '--expected-billing-mode=live'],
    ['--expected-checkout=disabled', '--expected-checkout=enabled'],
    ['--expected-billing-mode'], ['--expected-checkout'],
    ['--skip-billing'], ['--force'],
  ]) assert.throws(() => parseArgs([...baseArgs, ...extra]));
});

test('custom origins are exact and isolated by website and app roles', () => {
  for (const origin of ['https://cws-planning.com', 'https://www.cws-planning.com']) {
    assert.equal(trustedOrigin(origin, 'website'), origin);
    assert.throws(() => trustedOrigin(origin, 'app'));
  }
  assert.equal(trustedOrigin(appOrigin, 'app'), appOrigin);
  assert.equal(trustedOrigin('https://app.cws-planning.com', 'app'), 'https://app.cws-planning.com');
  assert.throws(() => trustedOrigin(appOrigin, 'website'));
  for (const [role, host] of [['website', 'cws-planning.pages.dev'], ['app', 'planning-cop.pages.dev']]) {
    assert.equal(trustedOrigin('https://' + host, role), 'https://' + host);
    assert.equal(trustedOrigin('https://release-123.' + host, role), 'https://release-123.' + host);
    assert.throws(() => trustedOrigin('https://' + host, role === 'app' ? 'website' : 'app'));
  }
  assert.throws(() => trustedOrigin(appOrigin, 'other'));
});

test('custom-domain support cannot widen review targets to unrelated origins or credential URLs', () => {
  for (const value of [
    'https://cws-planning.com.evil.example', 'https://www.cws-planning.com.evil.example',
    'https://preview.cws-planning.com', 'https://other.cws-planning.com',
    'https://evil-cws-planning.pages.dev', 'https://cws-planning.pages.dev.evil.example',
    'https://cws-planning.com@evil.example', 'https://user:pass@www.cws-planning.com',
    'http://www.cws-planning.com', 'https://www.cws-planning.com:8443',
    'https://www.cws-planning.com/path', 'https://www.cws-planning.com/?next=other',
    'https://www.cws-planning.com/#fragment', 'https://cws-planning.com.',
  ]) assert.throws(() => trustedOrigin(value, 'website'), value);
  for (const value of ['https://preview.app.cws-planning.com', 'https://app.cws-planning.com.evil.example']) {
    assert.throws(() => trustedOrigin(value, 'app'), value);
  }
});

test('review accepts actual catalog output only for the requested billing and release state', async t => {
  const db = createMigratedDb();
  t.after(() => db.close());
  const env = { CWS_PUBLIC_URL: 'https://www.cws-planning.com', CWS_APP_URL: appOrigin,
    CWS_BILLING_WEBHOOK_SECRET: 'deployment-review-fixture-secret-at-least-32-characters' };
  const defaults = expected(parseArgs(baseArgs));
  const disabled = await catalog(db, env);
  assert.equal(reviewBillingCatalog(disabled, defaults).checkoutAvailable, false);

  for (const mode of ['test', 'live']) {
    const withKey = { ...env, MOLLIE_API_KEY: mode + '_123456789012345678901234567890', CWS_BILLING_LIVE_ENABLED: 'true' };
    const prepared = await catalog(db, withKey);
    assert.equal(prepared.checkoutAvailable, false, 'unapproved database configuration stays closed');
    assert.equal(reviewBillingCatalog(prepared, expected(parseArgs([...baseArgs, '--expected-billing-mode=' + mode]))).mode, mode);
    assert.throws(() => reviewBillingCatalog(prepared, defaults), /Betaalmodus/);
    assert.throws(() => reviewBillingCatalog(prepared, { mode, checkoutAvailable: true, appOrigin }), /Checkout/);
  }

  db.sqlite.exec("UPDATE cws_billing_config SET enabled=1, approved=1, terms_version='review-fixture'; UPDATE cws_billing_plans SET enabled=1, amount_cents=1000;");
  for (const mode of ['test', 'live']) {
    const ready = await catalog(db, { ...env, MOLLIE_API_KEY: mode + '_123456789012345678901234567890', CWS_BILLING_LIVE_ENABLED: 'true' });
    const options = expected(parseArgs([...baseArgs, '--expected-billing-mode=' + mode, '--expected-checkout=enabled']));
    assert.equal(reviewBillingCatalog(ready, options).checkoutAvailable, true);
    assert.throws(() => reviewBillingCatalog(ready, { ...options, checkoutAvailable: false }), /Checkout/);
    assert.throws(() => reviewBillingCatalog(ready, { ...options, mode: mode === 'test' ? 'live' : 'test' }), /Betaalmodus/);
  }
  const blockedLive = await catalog(db, { ...env, MOLLIE_API_KEY: 'live_123456789012345678901234567890' });
  assert.throws(() => reviewBillingCatalog(blockedLive, { mode: 'live', checkoutAvailable: true, appOrigin }), /Checkout/);
});

test('live price review detects a cheaper or more expensive catalog, incorrect totals and duplicate active offers without writes', () => {
  const title = 'Tarieven: €59 per maand of €599 per jaar | CWS Planning';
  const offer = (interval, amountCents) => {
    const taxCents = Math.round(amountCents * .21);
    return Object.freeze({interval, amountCents, taxCents, totalCents:amountCents + taxCents, currency:'EUR', taxRateBps:2100, enabled:true});
  };
  const monthly = offer('month',5900), annual = offer('year',59900);
  assert.deepEqual(reviewAdvertisedPrices([annual,monthly],title),{month:5900,year:59900});
  assert.deepEqual(reviewAdvertisedPrices([offer('year',49900),monthly],title.replace('599','499,00')),{month:5900,year:49900});
  for (const amount of [49900,69900]) assert.throws(()=>reviewAdvertisedPrices([monthly,offer('year',amount)],title), /betaalprijs per jaar/i);
  for (const plans of [[monthly],[monthly,annual,annual],[monthly,{...annual,totalCents:60379}],[monthly,{...annual,currency:'USD'}]]) {
    assert.throws(()=>reviewAdvertisedPrices(plans,title));
  }
  assert.throws(()=>reviewAdvertisedPrices([monthly,annual],'Tarieven'),/niet gevonden/);
});

test('catalog review rejects incorrect test markers, application destinations and malformed public data', () => {
  const data = { ok: true, mode: 'test', checkoutAvailable: true, testMode: true, appUrl: appOrigin, plans: [] };
  const options = { mode: 'test', checkoutAvailable: true, appOrigin };
  for (const change of [
    { ok: false }, { testMode: false }, { testMode: undefined },
    { appUrl: 'https://app.cws-planning.com.evil.example' }, { appUrl: 'https://www.cws-planning.com' },
    { appUrl: undefined }, { checkoutAvailable: 'true' }, { plans: null },
  ]) assert.throws(() => reviewBillingCatalog({ ...data, ...change }, options));
});

test('public price check detects drift between checkout, static cards and terms without mutating offers', async () => {
  const template = name => readFile(new URL('../../../website/templates/' + name + '/index.html', import.meta.url), 'utf8');
  const cards = await template('tarieven');
  const terms = await readFile(new URL('../../../assets/legal/CWS_Planning_voorwaarden_cws-av-2026-12-03-v1.html',import.meta.url),'utf8');
  const common = { enabled: true, paymentType: 'recurring', currency: 'EUR', seatLimit: 5 };
  const month = Object.freeze({ ...common, interval: 'month', amountCents: 5900, taxCents: 1239, totalCents: 7139 });
  const year = Object.freeze({ ...common, interval: 'year', amountCents: 59900, taxCents: 12579, totalCents: 72479 });
  const plans = Object.freeze([year, month, { ...year, enabled: false }]);
  assert.equal(reviewPublishedPrices(plans, cards, terms).year.net, year.amountCents);
  const mismatch = { ...year, amountCents: 49900, taxCents: 10479, totalCents: 60379 };
  assert.throws(() => reviewPublishedPrices([month, mismatch], cards, terms), /49900 versus 59900/);
  assert.throws(() => reviewPublishedPrices(plans, cards.replace('data-plan-price>€ 599,00', 'data-plan-price>€ 499,00'), terms), /Tariefkaart wijkt af/);
  assert.throws(() => reviewPublishedPrices(plans, cards, terms.replace('€ 724,79', '€ 604,79')));
  for (const change of [{ currency: 'USD' }, { seatLimit: 4 }, { paymentType: 'oneoff' }, { enabled: false }, { taxCents: 0 }]) {
    assert.throws(() => reviewPublishedPrices([month, { ...year, ...change }], cards, terms));
  }
  assert.throws(() => reviewPublishedPrices([year, month, month], cards, terms));
});
