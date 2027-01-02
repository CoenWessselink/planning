#!/usr/bin/env node
// Read-only remote release review. No cookies, login, redirect following, or
// write requests. Only the explicitly requested local JSON report is written.
import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ENVIRONMENTS } from './build-release.mjs';
import { cases as seoCases } from './growth/r11/cases.mjs';
import { pages as seoAnswers } from './growth/r12-copy.mjs';
import { WEBSITE_LANGUAGES, LANGUAGE_REGIONS, localizedPath, loadWebsiteTranslations } from '../website/i18n.mjs';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const ACCESS_ORIGIN = 'https://dry-queen-2690.cloudflareaccess.com';
const TRUSTED_HOSTS = Object.freeze({
  website: { pages: 'cws-planning.pages.dev', custom: ['cws-planning.com', 'www.cws-planning.com'] },
  app: { pages: 'planning-cop.pages.dev', custom: ['app.cws-planning.com'] },
});
const SITE_JS_URL = '/assets/website/site.js?v=20270102-login';
const SITE_CSS_URL = '/assets/website/site.css?v=20270102-login';
// Read authored SEO copy, never the deployed HTML or sitemap, as the baseline.
// Both SEO sources use NL/EN/DE, unlike the website's NL/DE/EN navigation.
const seoLanguages = ['nl', 'en', 'de'];
const caseTitles = new Map(seoCases.filter(([, , title]) => title)
  .map(([route, , title]) => ['/' + route + '/', title.split('|')]));
const answerTitles = new Map([
  ['/voor-wie/staalbouwer/', seoAnswers.steel],
  ['/functies/capaciteitsplanning/', seoAnswers.capacity],
]);

export function expectedPageTitle(page, language, production, originalTitle) {
  const index = seoLanguages.indexOf(language);
  assert.notEqual(index, -1, 'Onbekende paginataal.');
  // R12 replaces R11 for two manifest pages, also in noindex previews.
  if (answerTitles.has(page.path)) return answerTitles.get(page.path)[index][0];
  // R11 writes titles only for indexable pages, never for private modules.
  if (production && !page.private && caseTitles.has(page.path)) {
    const title = caseTitles.get(page.path)[index];
    assert.ok(title, 'SEO-titel ontbreekt voor ' + language + ' ' + page.path);
    return title + ' | CWS Planning';
  }
  return originalTitle;
}

export function reviewPageTitle(html, expected) {
  const titles = [...html.matchAll(/<title\b[^>]*>([\s\S]*?)<\/title>/gi)];
  assert.equal(titles.length, 1, 'Verwacht één paginatitel.');
  assert.equal(decodeEntities(titles[0][1]).trim(), expected, 'Paginatitel wijkt af van de verwachte SEO-titel.');
}

export function reviewRobots(text, publicOrigin, production) {
  const expected = 'User-agent: *\nAllow: /\nDisallow: /api/\nDisallow: /cdn-cgi/l/email-protection\n'
    + (production ? 'Sitemap: ' + publicOrigin + '/sitemap.xml\n' : '');
  assert.equal(text.replace(/\r\n/g, '\n').trim(), expected.trim(), 'robots.txt wijkt af van de publicatieregels.');
}

// These localized tools and guides are built after website/pages.json. Keep the
// expected public paths independent of whichever sitemap the live site returns.
export function expectedSitemap(renderedPages, publicOrigin, production) {
  if (!production) return [];
  const expected = renderedPages.filter(page => !page.private).map(page => publicOrigin + page.path);
  const guides = [
    ['nl','balkenplanning-capaciteit','vergelijken','praktijkgids','dag-en-weekcapaciteit','terugplannen-montagedatum','excel-naar-gedeelde-planning'],
    ['en','gantt-capacity','compare','field-guide','daily-weekly-capacity','backward-scheduling-installation','excel-to-shared-schedule'],
    ['de','balkenplan-kapazitaet','vergleich','praxiswissen','tages-und-wochenkapazitaet','rueckwaertsplanung-montage','von-excel-zum-teamplan'],
  ];
  for (const [language, tool, compare, hub, ...articles] of guides) {
    const root = publicOrigin + localizedPath('/functies/', language);
    expected.push(root + tool + '/', root + tool + '-' + compare + '/', root + hub + '/');
    for (const slug of ['vplan','microsoft-project-planner','monday-com','teamleader-focus','excel',...articles]) {
      expected.push(root + hub + '/' + slug + '/');
    }
  }
  // Reviewed inventory of the additional authored tools, sharing pages and
  // planning guides. Do not derive this from the fetched sitemap or import
  // generator data: a missing generator route must remain detectable here.
  const additions = [
    {
      language:'nl', tools:'gratis-tools', hub:'praktijkgids',
      calculators:['gantt-diagram-maken','capaciteitsplanning-rekentool','excel-planning-template','weekplanning-maken'],
      landing:['planning-software-vergelijken','planning-delen','planning-delen-medewerkers','planning-delen-opdrachtgever','planning-revisies-delen'],
      articles:['projectplanning-software-kiezen','digitaal-planbord-maken','personeelsplanning-projecten','capaciteitsplanning-berekenen','gantt-diagram-maken','werkplaatsplanning-staalbouw','bouwplanning-aannemer','productieplanning-machinebouw','montageplanning-maken','weekplanning-maken','projectplanning-afhankelijkheden','kritieke-pad-planning','planning-meerdere-projecten','planning-uren-ramen','planning-wijzigingen-beheren','planning-installatiebedrijf','planning-engineering','productieplanning-staalbouw','bouwplanning-6-weken','capaciteitsplanning-werkplaats'],
    },
    {
      language:'en', tools:'free-tools', hub:'field-guide',
      calculators:['gantt-chart-maker','capacity-planning-calculator','excel-planning-template','weekly-planner'],
      landing:['compare-planning-software','share-project-schedules','share-schedules-with-employees','share-schedules-with-clients','share-schedule-revisions'],
      articles:['choose-project-planning-software','digital-planning-board','workforce-planning-projects','calculate-capacity-planning','make-a-gantt-chart','steel-fabrication-workshop-planning','construction-scheduling-contractor','machine-building-production-planning','installation-planning','make-a-weekly-plan','project-scheduling-dependencies','critical-path-scheduling','multi-project-scheduling','estimate-planning-hours','manage-schedule-changes','installation-contractor-scheduling','engineering-team-scheduling','steel-fabrication-schedule','six-week-lookahead-schedule','workshop-capacity-planning'],
    },
    {
      language:'de', tools:'kostenlose-tools', hub:'praxiswissen',
      calculators:['gantt-diagramm-erstellen','kapazitaetsplanung-rechner','excel-planungsvorlage','wochenplan-erstellen'],
      landing:['planungssoftware-vergleichen','projektplanung-teilen','planung-mit-mitarbeitern-teilen','planung-mit-auftraggebern-teilen','planrevisionen-teilen'],
      articles:['projektplanungssoftware-auswaehlen','digitale-plantafel-erstellen','personaleinsatzplanung-projekte','kapazitaetsplanung-berechnen','gantt-diagramm-erstellen','werkstattplanung-stahlbau','bauzeitenplan-bauunternehmen','produktionsplanung-maschinenbau','montageplanung-erstellen','wochenplanung-erstellen','projektplanung-abhaengigkeiten','kritischer-pfad-terminplanung','multiprojektplanung','planungsstunden-schaetzen','planungsaenderungen-verwalten','planung-installationsbetrieb','engineering-kapazitaetsplanung','produktionsplanung-stahlbau','sechs-wochen-vorschau-bau','kapazitaetsplanung-werkstatt'],
    },
  ];
  for (const {language,tools,hub,calculators,landing,articles} of additions) {
    const root = publicOrigin + localizedPath('/functies/', language);
    expected.push(...calculators.map(slug => root + tools + '/' + slug + '/'),
      ...landing.map(slug => root + slug + '/'), ...articles.map(slug => root + hub + '/' + slug + '/'));
  }
  const examples = [
    ['nl','praktijkvoorbeelden','klantervaring-tasche-staalbouw','kiezen-en-overstappen','staalbouw','aannemer','installatie','projectontwikkeling','machinebouw','interieurbouw','prefab','dak-en-gevel','infra-en-gww','engineering','onderhoud','productie-en-montage','renovatie','timmerwerk-en-houtbouw','betonbouw','metselwerk','afbouw-en-stucwerk','schilderwerk','grondwerk','selectieve-sloop','restauratie','isolatie-en-verduurzaming','kozijnen-en-beglazing','bestrating-en-terrein'],
    ['de','praxisbeispiele','kundenerfahrung-tasche-staalbouw','auswaehlen-und-umsteigen','stahlbau','bauunternehmen','installationstechnik','projektentwicklung','maschinenbau','innenausbau','vorfertigung','dach-und-fassade','tiefbau-und-infrastruktur','engineering','instandhaltung','fertigung-und-montage','sanierung','zimmerei-und-holzbau','betonbau','mauerwerk','ausbau-und-trockenbau','malerarbeiten','erdarbeiten','selektiver-rueckbau','restaurierung','daemmung-und-sanierung','fenster-und-verglasung','pflaster-und-aussenanlagen'],
    ['en','worked-examples','customer-experience-tasche-staalbouw','choose-and-migrate','steel-fabrication','contractor','installation-contractor','property-development','machine-building','interior-fitout','prefabrication','roof-and-facade','civil-engineering','engineering','maintenance','production-and-installation','renovation','carpentry-and-timber','concrete','masonry','fitout-and-drylining','painting','groundworks','selective-demolition','restoration','insulation-and-retrofit','windows-and-glazing','paving-and-external-works'],
  ];
  for(const [language,hub,...slugs] of examples){const base=publicOrigin+localizedPath('/functies/',language)+hub+'/';expected.push(base,...slugs.map(slug=>base+slug+'/'));}
  for (const prefix of ['/','/de/','/en/']) for (const slug of ['evenementen','schoonmaak','logistiek','verhuur']) expected.push(publicOrigin+prefix+'voor-wie/'+slug+'/');
  assert.equal(new Set(expected).size, expected.length, 'Dubbele publieke sitemaproute.');
  return expected;
}

export function reviewSitemap(locations, expected) {
  assert.equal(new Set(locations).size, locations.length, 'Sitemap bevat dubbele pagina’s.');
  assert.deepEqual(locations.slice().sort(), expected.slice().sort(), 'Sitemap bevat ontbrekende of onverwachte pagina’s.');
  return { entries:locations.length };
}
const WEBP_FILES = [
  'hero_3d-800.webp', 'hero_3d-1200.webp',
  'workflow_3d-640.webp', 'workflow_3d-960.webp',
  'video-poster-640.webp', 'video-poster-960.webp',
  'video-poster-1440.webp',
];
const PRIVATE_PATHS = [
  '/api/state', '/api/files', '/api/recovery', '/api/audit', '/api/identity',
  '/api/companies', '/api/company', '/api/users', '/api/platform', '/api/support-sessions',
  '/api/billing/status', '/api/billing/checkout', '/api/billing/draft-details', '/api/billing/settings', '/api/billing/profile',
  '/api/data-requests', '/api/billing/contract',
  '/functions/api/_auth.js', '/migrations/0011_recovery_r06.sql',
  '/scripts/review-deployment.mjs', '/tests/release/unit/auth.test.mjs',
  '/wrangler.toml', '/wrangler.website.toml', '/.env', '/.git/config',
  '/js/core/store.js', '/portal/index.html', '/_worker.js',
];

export function parseArgs(argv) {
  const args = {};
  for (let index = 0; index < argv.length; index += 1) {
    if (argv[index] === '--help') { args.help = true; continue; }
    const match = /^--(environment|output|website|public-origin|app-origin|expected-billing-mode|expected-checkout)(?:=(.*))?$/.exec(argv[index]);
    assert.ok(match, `Onbekend argument: ${argv[index]}`);
    assert.ok(!Object.hasOwn(args, match[1]), `Dubbel argument: --${match[1]}`);
    const value = match[2] ?? argv[++index];
    assert.ok(value && !value.startsWith('--'), `Waarde ontbreekt: --${match[1]}`);
    args[match[1]] = value;
  }
  if (args.help) return args;
  assert.ok(['preview', 'production'].includes(args.environment), '--environment preview|production is verplicht.');
  assert.ok(args.output, '--output <rapport.json> is verplicht.');
  args['expected-billing-mode'] ??= 'disabled';
  args['expected-checkout'] ??= 'disabled';
  assert.ok(['disabled', 'test', 'live'].includes(args['expected-billing-mode']), '--expected-billing-mode disabled|test|live is vereist.');
  assert.ok(['disabled', 'enabled'].includes(args['expected-checkout']), '--expected-checkout disabled|enabled is vereist.');
  assert.ok(args['expected-checkout'] !== 'enabled' || args['expected-billing-mode'] !== 'disabled',
    'Beschikbare checkout vereist expliciet --expected-billing-mode test|live.');
  return args;
}

export function trustedOrigin(value, role) {
  assert.ok(Object.hasOwn(TRUSTED_HOSTS, role), 'Een vertrouwde originrol website|app is vereist.');
  const { pages, custom } = TRUSTED_HOSTS[role];
  const url = new URL(value);
  assert.ok(url.protocol === 'https:' && !url.username && !url.password && !url.port &&
    url.pathname === '/' && !url.search && !url.hash, 'Een HTTPS-origin zonder pad, query of credentials is vereist.');
  assert.ok(url.hostname === pages || url.hostname.endsWith('.' + pages) || custom.includes(url.hostname),
    'De origin hoort niet bij het vertrouwde Pages-project of eigen domein voor deze rol.');
  return url.origin;
}

export function reviewBillingCatalog(data, { mode, checkoutAvailable, appOrigin }) {
  assert.equal(data.ok, true);
  assert.equal(data.mode, mode, 'Betaalmodus wijkt af van de expliciet verwachte inrichting.');
  assert.equal(data.checkoutAvailable, checkoutAvailable, 'Checkoutbeschikbaarheid wijkt af van de verwachte vrijgave.');
  assert.equal(data.testMode, mode === 'test', 'Testmarkering past niet bij de verwachte betaalmodus.');
  assert.equal(data.appUrl, appOrigin, 'Betaalbestemming wijkt af van de vertrouwde app.');
  assert.ok(Array.isArray(data.plans));
  return { mode: data.mode, checkoutAvailable: data.checkoutAvailable, testMode: data.testMode, planCount: data.plans.length };
}

// Published monthly offers can share the same price and billing period.
// Verify the assigned product, amounts, taxes and documents independently.
const moduleTariffs = {
  'gantt-month':['Gantt per maand',3900],
  'gantt-capacity-month':['Gantt met Capaciteit per maand',5400],
  'gantt-planboard-month':['Gantt met Planbord per maand',5400],
  'complete-month':['Compleet per maand',5900],
  'gantt-year':['Gantt per jaar',39900],
  'complete-year':['Compleet per jaar',59900],
};
function reviewModulePrices(active,pricing,terms) {
  const result = {};
  const cards = [...pricing.matchAll(/<article\b([^>]*\bdata-plan-id="[^"]+"[^>]*)>([\s\S]*?)<\/article>/g)];
  const rows = [...terms.matchAll(/<tr\b[^>]*>\s*<td\b[^>]*>([^<]+)<\/td>((?:\s*<td\b[^>]*>€\s*\d+,\d{2}<\/td>){3})\s*<\/tr>/g)];
  const count = Object.keys(moduleTariffs).length;
  assert.equal(cards.length,count,'Verwacht één tarief per pakket en periode.');
  assert.equal(rows.length,count,'Controleer de prijstabel in de voorwaarden.');
  assert.equal(active.length,count,'Controleer de actieve pakketten.');
  for(const [id,[name,net]] of Object.entries(moduleTariffs)){
    const plan = active.find(p=>p.id===id);
    const card = cards.find(c=>attributes('<article '+c[1]+'>')['data-plan-id']===id);
    const row = rows.find(r=>r[1]===name);
    assert.ok(plan && card && row,'Ontbrekend pakket op de website, in de catalogus of in de voorwaarden: '+id);
    const interval = id.endsWith('-month') ? 'month' : 'year';
    assert.equal(plan.interval,interval);
    assert.equal(attributes('<article '+card[1]+'>')['data-plan-interval'],interval);
    assert.equal(plan.currency,'EUR');
    assert.equal(plan.seatLimit,5);
    assert.equal(plan.paymentType,'recurring');
    assert.equal(plan.taxRateBps,2100);
    const rights=['projecten','gantt','instellingen'];
    if(id.startsWith('complete-') || id==='gantt-capacity-month')rights.push('capaciteit');
    if(id.startsWith('complete-') || id==='gantt-planboard-month')rights.push('planbord');
    for(const key of ['moduleIds','availableModuleIds']) {
      assert.deepEqual([...(plan[key]||[])].sort(),rights.slice().sort(),'Verkeerde modules voor '+id);
    }
    const tax = Math.round(net*plan.taxRateBps/10000),gross = net+tax;
    const amounts = markup => [...markup.matchAll(/€\s*(\d+),(\d{2})/g)].map(([,a,b])=>Number(a)*100+Number(b));
    assert.deepEqual(amounts(card[2]),[net],'Tariefkaart wijkt af voor '+id);
    assert.deepEqual(amounts(row[2]),[net,tax,gross],'Voorwaarden wijken af voor '+id);
    assert.deepEqual([plan.amountCents,plan.taxCents,plan.totalCents],[net,tax,gross],'Catalogus wijkt af voor '+id);
    result[id]={net,tax,gross,currency:plan.currency,accounts:plan.seatLimit};
  }
  return result;
}

// Compare the pre-hydration price and terms to the real catalogue. The browser
// replaces card prices after loading, which can otherwise mask stale terms.
export function reviewPublishedPrices(plans, pricing, terms) {
  const active = plans.filter(plan => plan.enabled === true);
  if(active.some(plan=>Object.hasOwn(moduleTariffs,plan.id)) || pricing.includes('class="module-pricing"')) return reviewModulePrices(active,pricing,terms);
  const offers = {};
  const cents = (euros, fraction) => Number(euros) * 100 + Number(fraction);
  const rows = [...terms.matchAll(/<tr>\s*<td\b[^>]*>Per (maand|jaar)<\/td>((?:\s*<td>€\s*\d+,\d{2}<\/td>){3})\s*<\/tr>/g)];
  for (const [interval, name] of [['month','maand'], ['year','jaar']]) {
    const cards = [...pricing.matchAll(/<article\b[^>]*data-plan-interval="([^"]+)"[^>]*>([\s\S]*?)<\/article>/g)]
      .filter(card => card[1] === interval);
    const matches = active.filter(plan => plan.interval === interval);
    const prices = rows.filter(row => row[1] === name);
    assert.equal(cards.length, 1, 'Verwacht één tariefkaart per ' + name);
    assert.equal(prices.length, 1, 'Verwacht één regel in de voorwaarden per ' + name);
    assert.equal(matches.length, 1, 'Verwacht één actief tarief per ' + name);
    const markup = cards[0][2].match(/\bdata-plan-price>\s*€\s*(\d+),(\d{2})\s*</);
    assert.ok(markup, 'Onleesbaar tarief per ' + name);
    const [net, tax, gross] = [...prices[0][2].matchAll(/€\s*(\d+),(\d{2})/g)].map(([,a,b]) => cents(a,b));
    const plan = matches[0];
    assert.equal(plan.currency, 'EUR');
    assert.equal(plan.seatLimit, 5);
    assert.equal(plan.paymentType, 'recurring');
    assert.equal(cents(markup[1], markup[2]), net, 'Tariefkaart wijkt af van voorwaarden per ' + name);
    assert.equal(plan.amountCents, net, 'Catalogus wijkt af per ' + name + ' (centen): ' + plan.amountCents + ' versus ' + net);
    assert.equal(plan.taxCents, tax);
    assert.equal(plan.totalCents, gross);
    assert.equal(net + tax, gross);
    offers[interval] = { net, tax, gross, currency: plan.currency, accounts: plan.seatLimit };
  }
  assert.equal(active.length, 2, 'Onverwacht extra actief tarief.');
  return offers;
}

// Compare the active checkout with the published Dutch offer. Never change
// billing configuration, historical plan snapshots or existing subscriptions.
export function reviewAdvertisedPrices(plans, title) {
  const prices = {};
  const modular = plans.some(p=>p.enabled && Object.hasOwn(moduleTariffs,p.id));
  for (const [interval, word] of [['month','maand'],['year','jaar']]) {
    const match = String(title).match(new RegExp('€\\s*(\\d+)(?:[,.](\\d{2}))?\\s+per\\s+' + word + '\\b', 'i'));
    assert.ok(match, 'Gepubliceerde prijs per ' + word + ' niet gevonden.');
    const cents = Number(match[1]) * 100 + Number(match[2] || 0);
    const active = plans.filter(plan => plan.enabled === true && plan.interval === interval && (!modular || plan.id === 'gantt-'+interval));
    assert.equal(active.length, 1, 'Verwacht één openbaar tarief per ' + word + '.');
    const [plan] = active;
    assert.equal(plan.currency, 'EUR');
    assert.equal(plan.amountCents, cents, 'De betaalprijs per ' + word + ' wijkt af van de website.');
    assert.equal(plan.taxRateBps, 2100);
    const tax = Math.round(cents * plan.taxRateBps / 10000);
    assert.equal(plan.taxCents, tax);
    assert.equal(plan.totalCents, cents + tax);
    prices[interval] = cents;
  }
  return prices;
}

export function reviewAuthMethods(data, { production, appOrigin, expectedPath }) {
  assert.equal(typeof production, 'boolean', 'De vrijgaveomgeving moet expliciet zijn.');
  assert.equal(data.ok, true); assert.equal(data.available, true);
  assert.equal(data.provider, 'cloudflare-access'); assert.equal(data.selection, 'cloudflare-access');
  assert.equal(data.loginUrl, appOrigin + expectedPath, 'Loginbestemming wijkt af van de vertrouwde app.');
  assert.ok(Array.isArray(data.methods));
  const directCode = production && expectedPath === '/app/';
  const expectedMethods = production ? ['passkeys', 'google', 'cws-password'] : [];
  if (directCode) {
    assert.equal(data.signInCodeUrl, 'https://account.cws-planning.com/account/code?lang=en&product=planning');
    expectedMethods.push('onetimepin');
  }
  assert.deepEqual(data.methods.map(method => method.type), expectedMethods, 'Controleer de CWS-coderoute en de vrijgegeven inlogmethoden.');
  assert.equal(data.methodsConfigured, production);
  assert.equal(data.cwsCodeEnabled, production ? true : undefined);
  assert.equal(data.sessionCheck, production ? true : undefined, 'De sessiecontrole moet uitsluitend in productie aanstaan.');
  assert.deepEqual(Object.keys(data).sort(), ['ok', 'provider', 'selection', 'loginUrl', 'methods', 'methodsConfigured', 'available', ...(production ? ['cwsCodeEnabled', 'sessionCheck'] : []), ...(directCode ? ['signInCodeUrl'] : [])].sort(), 'Onverwachte velden in het openbare auth-contract.');
  for (const method of data.methods) {
    assert.deepEqual(Object.keys(method).sort(), ['type', 'label', 'icon'].sort(), 'Niet-openbare providermetadata aangetroffen.');
    assert.equal(method.icon, { onetimepin: 'mail', passkeys: 'key', google: 'google', 'cws-password': 'lock' }[method.type], 'Inlogicoon past niet bij de methode.');
    assert.ok(typeof method.label === 'string' && method.label.length > 0 && method.label.length <= 64 && !/[<>\u0000-\u001f]/.test(method.label));
  }
  return { safeDestination: true, methods: data.methods.map(method => method.type) };
}

export function reviewAccessCallback(response) {
  // An Access login redirect alone did not catch the custom-domain failure on
  // 2026-12-04: /authorized returned Cloudflare's generic 404 after OTP. The
  // working Pages hostname rejected the same tokenless request with an Access
  // error page and HTTP 400. Treat changes to that observed response as review
  // failures, not as proof that a real authenticated callback has succeeded.
  requireStatus(response, 400);
  requireType(response, /^text\/html(?:;|$)/i);
  const title = /<title\b[^>]*>([\s\S]*?)<\/title>/i.exec(response.text)?.[1] || '';
  assert.ok(/\bCloudflare Access\b/i.test(decodeEntities(title)),
    'De callback geeft geen herkenbare Cloudflare Access-foutpagina; controleer de Access-koppeling van het appdomein.');
  return { method: 'GET', status: response.status, accessErrorPage: true, tokenProvided: false, authenticatedFlowVerified: false };
}

export function reviewPageAssets(content) {
  const links = [...content.matchAll(/<link\b[^>]*>/gi)].map(match => attributes(match[0]));
  assert.ok(links.some(link => link.href === SITE_CSS_URL), 'Actuele CSS-verwijzing ontbreekt.');
  const scripts = [...content.matchAll(/<script\b[^>]*>/gi)].map(match => attributes(match[0]));
  assert.ok(scripts.some(script => script.src === SITE_JS_URL), 'Actuele JS-verwijzing ontbreekt.');
  return { css: SITE_CSS_URL, script: SITE_JS_URL };
}

function decodeEntities(value) {
  return String(value).replace(/&(?:amp|quot|apos|lt|gt|#39|#\d+|#x[0-9a-f]+);/gi, entity => {
    const named = { '&amp;': '&', '&quot;': '"', '&apos;': "'", '&lt;': '<', '&gt;': '>', '&#39;': "'" };
    if (Object.hasOwn(named, entity.toLowerCase())) return named[entity.toLowerCase()];
    const hex = entity.slice(0, 3).toLowerCase() === '&#x';
    return String.fromCodePoint(parseInt(entity.slice(hex ? 3 : 2, -1), hex ? 16 : 10));
  });
}

function attributes(tag) {
  const result = {};
  for (const match of tag.matchAll(/([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) {
    result[match[1].toLowerCase()] = decodeEntities(match[2] ?? match[3]);
  }
  return result;
}

function pageConfig(html) {
  for (const match of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
    if (attributes(match[1]).id === 'cws-public-config') return JSON.parse(match[2]);
  }
  assert.fail('De openbare buildconfiguratie ontbreekt.');
}

async function request(url, { method = 'GET', headers = {}, body = true, maxBytes = 1_500_000 } = {}) {
  assert.ok(['GET', 'HEAD'].includes(method), 'Alleen GET en HEAD zijn toegestaan.');
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15_000);
  try {
    const response = await fetch(url, {
      method, redirect: 'manual', credentials: 'omit', cache: 'no-store', signal: controller.signal,
      headers: { 'User-Agent': 'CWS-ReleaseReview/1.0 (read-only deployment checks)', ...headers },
    });
    let bytes = Buffer.alloc(0);
    if (body && method !== 'HEAD' && response.body) {
      const reader = response.body.getReader(), chunks = [];
      let total = 0;
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        total += value.byteLength;
        if (total > maxBytes) { await reader.cancel(); throw new Error('HTTP-body overschrijdt de controlelimiet.'); }
        chunks.push(Buffer.from(value));
      }
      bytes = Buffer.concat(chunks);
    } else await response.body?.cancel();
    return { status: response.status, headers: response.headers, bytes, text: bytes.toString('utf8') };
  } finally { clearTimeout(timeout); }
}

function requireStatus(response, expected) {
  assert.equal(response.status, expected, `HTTP ${response.status}; verwacht ${expected}.`);
}

function requireType(response, pattern) {
  assert.match(response.headers.get('content-type') || '', pattern, 'Onjuist content-type.');
}

function parseJson(response) {
  requireStatus(response, 200);
  requireType(response, /^application\/json(?:;|$)/i);
  return JSON.parse(response.text);
}

export function reviewMailLogo(response,source) {
  requireStatus(response,200);
  requireType(response,/^image\/png(?:;|$)/i);
  assert.equal(response.headers.get('cross-origin-resource-policy'),'cross-origin','Mailbeeld geblokkeerd voor externe clients.');
  assert.ok(response.bytes.equals(source),'Mailbeeld wijkt af van de geteste PNG.');
  return {status:response.status,bytes:response.bytes.length};
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) {
    console.log(`Gebruik: node scripts/review-deployment.mjs --environment preview|production --output rapport.json
Optioneel: --website https://<deployment>.cws-planning.pages.dev
           --public-origin https://<canonical>.cws-planning.pages.dev
           --app-origin https://<deployment>.planning-cop.pages.dev
           --expected-billing-mode disabled|test|live (standaard disabled)
           --expected-checkout disabled|enabled (standaard disabled)
Vertrouwde eigen domeinen: website/public-origin cws-planning.com of
www.cws-planning.com; app-origin uitsluitend app.cws-planning.com (altijd HTTPS).
Defaults komen uit scripts/build-release.mjs. --website verandert alleen het
HTTP-doel; canonicals en appbestemming volgen de gekozen releaseomgeving tenzij
expliciet overschreven. Productie verwacht OTP + Passkeys + Google; preview verwacht geen
gepubliceerde loginmethoden. De betaalcontrole blijft standaard disabled; een
test- of livecontrole vereist expliciete verwachtingen en schakelt niets in.
Geen login, cookies, bypass,
mutaties of klantgegevens; privé-URL's gebruiken HEAD, behalve de preview-API:
daar wordt de ondersteunde GET gebruikt en de responsebody direct geannuleerd.
De productiecontrole leest daarnaast de openbare Access-foutpagina van een
callback zonder token. Dit bewijst geen voltooide OTP-login of betaalroute.
Exit 0 = alle toepasselijke controles geslaagd; exit 1 = fout of controle mislukt.`);
    return;
  }
  const defaults = ENVIRONMENTS[args.environment];
  const website = trustedOrigin(args.website || defaults.publicOrigin, 'website');
  const publicOrigin = trustedOrigin(args['public-origin'] || defaults.publicOrigin, 'website');
  const appOrigin = trustedOrigin(args['app-origin'] || defaults.appOrigin, 'app');
  const expectedBilling = { mode: args['expected-billing-mode'], checkoutAvailable: args['expected-checkout'] === 'enabled' };
  const output = path.resolve(args.output);
  const pages = JSON.parse(await readFile(path.join(ROOT, 'website/pages.json'), 'utf8'));
  const searchIntents = JSON.parse(await readFile(path.join(ROOT, 'website/search-intent.json'), 'utf8'));
  const translate = await loadWebsiteTranslations();
  const production = args.environment === 'production';
  const renderedPages = pages.flatMap(page => WEBSITE_LANGUAGES.map(language => ({
    ...page, basePath:page.path, path:localizedPath(page.path,language), language,
    title:expectedPageTitle(page, language, production,
      searchIntents[page.path]?.[language]?.title || translate(page.title,language)),
  })));
  const sitemap = expectedSitemap(renderedPages, publicOrigin, production);
  const report = {
    schemaVersion: 1, environment: args.environment, startedAt: new Date().toISOString(),
    website, publicOrigin, appOrigin, trustedAccessOrigin: ACCESS_ORIGIN,
    expectedBilling,
    readOnly: true, followsRedirects: false, usesCredentials: false,
    manifestPages: pages.length, renderedPages: renderedPages.length,
    sitemapExpected: sitemap.length,
    checks: [],
    limitations: [
      'HTTP-controle zonder login; geen bewijs van een voltooide OTP-login, passkeyregistratie, betaling of ingelogde applicatiewerking.',
      'De anonieme Access-callbackcontrole verifieert alleen de waargenomen routering naar een Access-foutpagina; de echte aanmelding en terugkeer naar betalen moeten afzonderlijk slagen.',
    ],
  };
  const jobs = [];
  function check(id, endpoint, run) { jobs.push({ id, endpoint, run }); }

  check('manifest', 'website/pages.json', async () => {
    assert.equal(pages.length, 56, 'De branche-uitbreiding verwacht 56 pagina’s in het manifest.');
    for (const required of ['/demo/aanvragen/', '/voor-wie/', '/voor-wie/staalbouwer/', '/voor-wie/aannemer/', '/voor-wie/projectontwikkelaar/', '/voor-wie/installateur/', '/voor-wie/machinebouwer/', '/voor-wie/interieurbouwer/', '/voor-wie/prefab/', '/voor-wie/dak-gevel/', '/voor-wie/infra/', '/voor-wie/engineering/', '/voor-wie/onderhoud/', '/voorwaarden/', '/privacy/', '/verwerkersovereenkomst/', '/gegevens-en-overstappen/']) assert.ok(pages.some(page => page.path === required), 'Verplichte openbare pagina ontbreekt.');
    assert.equal(new Set(pages.map(page => page.path)).size, pages.length, 'Dubbele manifestpaden.');
    for (const page of pages) assert.ok(/^\/(?!\/)[^?#\\]*$/.test(page.path) && typeof page.private === 'boolean', 'Ongeldige manifestpagina.');
    return { pages: pages.length, sitemapEntries: report.sitemapExpected };
  });

  for (const page of renderedPages) check('page:' + page.path, page.path, async () => {
    const response = await request(new URL(page.path, website), { headers: { Accept: 'text/html' } });
    requireStatus(response, 200); requireType(response, /^text\/html(?:;|$)/i);
    reviewPageTitle(response.text, page.title);
    assert.equal(attributes(response.text.match(/<html\b[^>]*>/i)?.[0] || '').lang,page.language,'HTML-taal wijkt af van het openbare taalpad.');
    const metas = [...response.text.matchAll(/<meta\b[^>]*>/gi)].map(match => attributes(match[0]));
    const robots = metas.filter(meta => meta.name?.toLowerCase() === 'robots');
    assert.equal(robots.length, 1, 'Verwacht één robots-meta.');
    assert.equal(robots[0].content, production && !page.private ? 'index,follow,max-image-preview:large' : 'noindex,follow');
    const links = [...response.text.matchAll(/<link\b[^>]*>/gi)].map(match => attributes(match[0]));
    const canonicals = links.filter(link => link.rel?.toLowerCase().split(/\s+/).includes('canonical'));
    assert.deepEqual(canonicals.map(link => link.href), page.private ? [] : [publicOrigin + page.path], 'Canonical wijkt af van de generatorregels.');
    const alternates = links.filter(link => link.rel === 'alternate' && link.hreflang).map(link => [link.hreflang,link.href]);
    assert.deepEqual(alternates,page.private ? [] : [
      ...WEBSITE_LANGUAGES.map(language => [language,publicOrigin + localizedPath(page.basePath,language)]),
      ['x-default',publicOrigin + page.basePath],
    ],'Hreflang verwijst niet naar dezelfde publicatie en equivalenten.');
    reviewPageAssets(response.text);
    const config = pageConfig(response.text);
    assert.equal(config.publicOrigin, publicOrigin); assert.equal(config.appOrigin, appOrigin);
    assert.equal(config.demoOrigin, defaults.demoOrigin);
    assert.equal(config.indexing, production, 'Build heeft de verkeerde indexeringsmodus.');
    assert.equal(config.pagePath,page.basePath);
    assert.equal(config.pageLanguage,page.language);
    if (!page.private) {
      const graph = JSON.parse(response.text.match(/<script type="application\/ld\+json">([^<]+)<\/script>/)?.[1] || '{}')['@graph'];
      const pageEntity = graph?.find(entity => ['WebPage','ContactPage'].includes(entity['@type']));
      assert.equal(pageEntity?.inLanguage,LANGUAGE_REGIONS[page.language]);
      assert.equal(pageEntity?.url,publicOrigin + page.path);
    }
    return { status: response.status, robots: robots[0].content, canonical: canonicals[0]?.href || null };
  });

  check('robots', '/robots.txt', async () => {
    const response = await request(new URL('/robots.txt', website)); requireStatus(response, 200);
    reviewRobots(response.text, publicOrigin, production);
    return { status: response.status, sitemapAdvertised: production };
  });
  check('sitemap', '/sitemap.xml', async () => {
    const response = await request(new URL('/sitemap.xml', website)); requireStatus(response, 200);
    requireType(response, /^(?:application|text)\/xml(?:;|$)/i);
    assert.match(response.text, /<urlset\b[^>]*xmlns="http:\/\/www\.sitemaps\.org\/schemas\/sitemap\/0\.9"/);
    const locations = [...response.text.matchAll(/<loc>(.*?)<\/loc>/gs)].map(match => decodeEntities(match[1]));
    return { status: response.status, ...reviewSitemap(locations, sitemap) };
  });
  if (production && publicOrigin === 'https://www.cws-planning.com') {
    for (const host of ['cws-planning.pages.dev','cws-planning.com','www.cws-planning.nl']) {
      const suffix = '/de/functies/projectplanning/?utm_source=cws-release&lang=de';
      check('canonical-host:' + host,'https://' + host + suffix,async () => {
        const response = await request('https://' + host + suffix,{method:'HEAD',body:false});
        requireStatus(response,308);
        assert.equal(response.headers.get('location'),publicOrigin + suffix,'Hostredirect moet pad en query behouden.');
        return {method:'HEAD',status:response.status,followed:false,destination:publicOrigin+suffix};
      });
      check('legacy-auth-api:' + host,'https://' + host + '/api/auth-methods',async () => {
        const response = await request('https://' + host + '/api/auth-methods?next=%2Fbeheer%2F',{headers:{Accept:'application/json'},maxBytes:32_000});
        const data = parseJson(response);
        return reviewAuthMethods(data,{production,appOrigin,expectedPath:'/beheer/'});
      });
    }
  }
  for (const [file, assetUrl, type, tokens] of [
    ['site.css', SITE_CSS_URL, /^text\/css(?:;|$)/i, ['.login-methods', '.tour-stage', '.module-card', '.footer-provider', '.terms-table']],
    ['site.js', SITE_JS_URL, /^(?:application|text)\/(?:java|ecma)script(?:;|$)/i, ['/api/auth-methods', 'resumeOrderId', 'data-module-filter']],
  ]) check('asset:' + file, assetUrl, async () => {
    const response = await request(new URL(assetUrl, website));
    requireStatus(response, 200); requireType(response, type);
    for (const token of tokens) assert.ok(response.text.includes(token), `R06-token ontbreekt: ${token}`);
    return { status: response.status, bytes: response.bytes.length, verifiedTokens: tokens };
  });
  const logoPath='/assets/website/cws-logo-mail.png';
  check('mail-logo',logoPath, async () => {
    const response=await request(new URL(logoPath,website),{headers:{Accept:'image/png'},maxBytes:128_000});
    return reviewMailLogo(response,await readFile(path.join(ROOT,logoPath)));
  });
  for (const file of WEBP_FILES) check('webp:' + file, '/assets/website/' + file, async () => {
    const response = await request(new URL('/assets/website/' + file, website), { headers: { Accept: 'image/webp' } });
    requireStatus(response, 200); requireType(response, /^image\/webp(?:;|$)/i);
    assert.ok(response.bytes.length > 12 && response.bytes.toString('ascii', 0, 4) === 'RIFF' && response.bytes.toString('ascii', 8, 12) === 'WEBP', 'Geen geldig WebP-containerformaat.');
    return { status: response.status, bytes: response.bytes.length };
  });
  for (const weight of ['regular', 'semibold', 'bold', 'regular-latin', 'semibold-latin', 'bold-latin']) {
    const file = 'open-sans-' + weight + '.woff2';
    check('font:' + file, '/assets/fonts/' + file, async () => {
      const response = await request(new URL('/assets/fonts/' + file, website));
      requireStatus(response, 200); requireType(response, /^font\/woff2(?:;|$)/i);
      assert.equal(response.bytes.toString('ascii', 0, 4), 'wOF2', 'Geen WOFF2-container.');
      assert.ok(response.bytes.equals(await readFile(path.join(ROOT, 'assets/fonts', file))), 'Lettertype wijkt af van de geverifieerde bron.');
      return { status: response.status, bytes: response.bytes.length, sourceBytesMatch: true };
    });
  }
  check('video-range', '/assets/website/product-demo.mp4', async () => {
    const response = await request(new URL('/assets/website/product-demo.mp4', website), {
      headers: { Range: 'bytes=0-1023', 'Accept-Encoding': 'identity', Accept: 'video/mp4' }, maxBytes: 1024,
    });
    requireStatus(response, 206); requireType(response, /^video\/mp4(?:;|$)/i);
    const range = /^bytes 0-1023\/(\d+)$/.exec(response.headers.get('content-range') || '');
    assert.ok(range && Number(range[1]) > 1024, 'Content-Range komt niet overeen met de aangevraagde bytes.');
    assert.equal(response.bytes.length, 1024);
    return { status: response.status, range: response.headers.get('content-range'), bytes: response.bytes.length };
  });

  for (const [next, expectedPath] of [
    ['/app/', '/app/'], ['/beheer/', '/beheer/'], ['/app/?app=dashboard', '/app/?app=dashboard'],
    ['https://invalid.example/', '/beheer/'], ['//invalid.example/', '/beheer/'],
    ['/app/../../other', '/beheer/'],
  ]) check('auth-methods:' + next, '/api/auth-methods?next=' + encodeURIComponent(next), async () => {
    const url = new URL('/api/auth-methods', website); url.searchParams.set('next', next);
    const data = parseJson(await request(url, { headers: { Accept: 'application/json' }, maxBytes: 32_000 }));
    return reviewAuthMethods(data, { production, appOrigin, expectedPath });
  });
  check('catalog-checkout-' + (expectedBilling.checkoutAvailable ? 'enabled' : 'disabled'), '/api/billing/catalog', async () => {
    const data = parseJson(await request(new URL('/api/billing/catalog', website), { headers: { Accept: 'application/json' }, maxBytes: 128_000 }));
    const result = reviewBillingCatalog(data, { ...expectedBilling, appOrigin });
    if (production && result.mode === 'live' && result.checkoutAvailable) {
      const [pricing,terms] = await Promise.all(['/tarieven/','/voorwaarden/'].map(async route=>{
        const response = await request(new URL(route,website),{headers:{Accept:'text/html'}});
        requireStatus(response,200);
        requireType(response,/^text\/html(?:;|$)/i);
        return response.text;
      }));
      result.advertisedCents = reviewAdvertisedPrices(data.plans,decodeEntities(pricing.match(/<title\b[^>]*>([^<]+)<\/title>/i)?.[1]||''));
      result.offers = reviewPublishedPrices(data.plans,pricing,terms);
    }
    return result;
  });
  for (const endpoint of PRIVATE_PATHS) check('private-404:' + endpoint, endpoint, async () => {
    // HEAD deliberately avoids fetching a customer/source body even if a
    // deployment accidentally exposes this private route.
    const response = await request(new URL(endpoint, website), { method: 'HEAD', body: false });
    requireStatus(response, 404);
    return { method: 'HEAD', status: response.status, bodyRead: false };
  });
  for (const endpoint of production ? ['/app/', '/beheer/', '/api/state'] : ['/api/identity', '/api/state', '/api/companies']) check('app-access:' + endpoint, appOrigin + endpoint, async () => {
    // Pages onRequestGet handlers reject HEAD before authentication runs.
    // Exercise their supported method without consuming a private response body.
    const method = production ? 'HEAD' : 'GET';
    const response = await request(new URL(endpoint, appOrigin), { method, body: false });
    if (!production && response.status === 401) return { method, status: 401, followed: false, bodyRead: false };
    requireStatus(response, 302);
    const location = response.headers.get('location'); assert.ok(location, 'Access-redirect ontbreekt.');
    const target = new URL(location, appOrigin);
    assert.equal(target.origin, ACCESS_ORIGIN, 'Redirect gaat niet naar de vertrouwde Access-organisatie.');
    assert.ok(!target.username && !target.password && target.pathname.startsWith('/cdn-cgi/access/'), 'Onverwacht Access-redirectpad.');
    // Never store the redirect query: it may contain an Access state token.
    return { method, status: response.status, accessOrigin: target.origin, followed: false, bodyRead: false };
  });
  if (production) check('app-access-callback', appOrigin + '/cdn-cgi/access/authorized', async () => {
    // No query, token, cookie, login or redirect following. Only the public
    // error page is read; neither it nor its headers are retained in the report.
    const response = await request(new URL('/cdn-cgi/access/authorized', appOrigin), {
      headers: { Accept: 'text/html' }, maxBytes: 128_000,
    });
    return reviewAccessCallback(response);
  });

  let cursor = 0;
  async function worker() {
    for (;;) {
      const index = cursor++; if (index >= jobs.length) return;
      const job = jobs[index], started = Date.now();
      try {
        const evidence = await job.run();
        report.checks.push({ id: job.id, endpoint: job.endpoint, status: 'pass', durationMs: Date.now() - started, evidence });
      } catch (error) {
        // Assertions only use public expectations; response bodies and headers
        // are never copied into the report.
        report.checks.push({ id: job.id, endpoint: job.endpoint, status: 'fail', durationMs: Date.now() - started,
          error: String(error.message || 'Controle mislukt.').slice(0, 1200) });
      }
    }
  }
  await Promise.all(Array.from({ length: 4 }, worker));
  report.checks.sort((a, b) => a.id.localeCompare(b.id));
  report.finishedAt = new Date().toISOString();
  report.summary = {
    passed: report.checks.filter(check => check.status === 'pass').length,
    failed: report.checks.filter(check => check.status === 'fail').length,
    notApplicable: report.checks.filter(check => check.status === 'not_applicable').length,
  };
  report.ok = report.summary.failed === 0;
  await mkdir(path.dirname(output), { recursive: true });
  await writeFile(output, JSON.stringify(report, null, 2) + '\n', 'utf8');
  console.log(`HTTP-review ${args.environment}: ${report.summary.passed} geslaagd, ${report.summary.failed} mislukt. Rapport: ${output}`);
  if (!report.ok) process.exitCode = 1;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { await main(); }
  catch (error) { console.error('HTTP-review gestopt: ' + error.message); process.exitCode = 1; }
}
