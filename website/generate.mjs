import {planningFormats} from './planning-formats.mjs';
import {renderFilms} from './films.mjs';
import {pricingPage} from './module-offers.mjs';
import {consistentExampleViews} from './example-views.mjs';
import {customerReview} from './customer-review.mjs';
import {EXAMPLE_ASSET_VERSION} from './example-project.mjs';
import {homePlanning} from './home-planning.mjs';
import {renderWorkweek} from './workweek.mjs';
import { readFile, mkdir, writeFile, rm } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {WEBSITE_LANGUAGES, LANGUAGE_REGIONS, SOCIAL_LOCALES, LANGUAGE_NAMES, localizedPath, loadWebsiteTranslations, translateAuthoredHTML, localizeWebsiteLinks} from "./i18n.mjs";

const root = path.dirname(fileURLToPath(import.meta.url));
const out = path.resolve(root, "public");
const pages = JSON.parse(await readFile(path.join(root, "pages.json"), "utf8"));
// Authored per-language search intent: one useful landing page per workflow,
// rather than generated keyword variants or client-side-only search copy.
const searchIntents = JSON.parse(await readFile(path.join(root, "search-intent.json"), "utf8"));
const branches = JSON.parse(await readFile(path.join(root, "branches.json"), "utf8"));
const video = JSON.parse(await readFile(path.join(root, "product-video.json"), "utf8"));
const providerFooter = await readFile(path.join(root, "partials", "provider-footer.html"), "utf8");
function origin(value) {
  if (!value) return "";
  const parsed = new URL(value);
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(parsed.hostname);
  if (parsed.protocol !== "https:" && !(local && parsed.protocol === "http:")) throw new Error("CWS website origin must use HTTPS.");
  if (parsed.username || parsed.password || parsed.search || parsed.hash || !["", "/"].includes(parsed.pathname)) throw new Error("CWS website origin must contain an origin only.");
  return parsed.origin;
}
const publicOrigin = origin(process.env.CWS_PUBLIC_ORIGIN || "");
const appOrigin = origin(process.env.CWS_APP_ORIGIN || process.env.CWS_APP_URL || "");
const demoOrigin = origin(process.env.CWS_DEMO_URL || "");
const indexable = process.env.CWS_PUBLIC_INDEXING === "true" && Boolean(publicOrigin);
const configuredVideoDate = String(process.env.CWS_VIDEO_UPLOAD_DATE || "").trim();
if (configuredVideoDate && (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(configuredVideoDate) || !Number.isFinite(Date.parse(configuredVideoDate)))) throw new Error("CWS_VIDEO_UPLOAD_DATE must be the actual publication timestamp in ISO 8601 format.");
// Account and legal pages remain noindex, but their public presentation is
// translated in the response just like searchable pages.
const publicPaths = new Set(pages.map(page => page.path));
const translate = await loadWebsiteTranslations();
const videoPosterPath = language => language === 'nl'
  ? '/assets/website/product-demo-poster.webp?v=' + video.cacheVersion
  : '/assets/website/product-demo-poster.' + language + '.png?v=' + video.cacheVersion;
const config = { protectedReturn:publicOrigin==='https://www.cws-planning.com'&&appOrigin==='https://planning-cop.pages.dev', localizedRoutes:[...publicPaths], releasedModuleIds:['projecten','gantt','capaciteit','planbord','instellingen'], publicOrigin, appOrigin, demoOrigin, indexing: indexable, videoType: "product-introduction", videoDuration: video.duration, demoSectors: branches.map(branch => ({id: branch.slug, name: branch.name})) };
const html = value => String(value).replace(/[&<>"']/g, char => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" }[char]));
const safeJSON = value => JSON.stringify(value).replace(/</g, "\\u003c").replace(/>/g, "\\u003e").replace(/&/g, "\\u0026");
const cartIcon = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 3h2l2.4 12h11.2l2-8H6"/><circle cx="9" cy="20" r="1"/><circle cx="18" cy="20" r="1"/></svg>';
const orderLink = (label = "Bestellen", classes = "button small-button") => '<a class="' + classes + ' order-link" href="/betalen/" data-order-link>' + cartIcon + '<span data-cws-i18n="' + html(label) + '">' + html(label) + '</span></a>';
const loginLink = '<a class="login-link" href="/inloggen/" data-cws-i18n="Inloggen">Inloggen</a>';
const byPath = new Map(pages.map(page => [page.path, page]));
if (byPath.size !== pages.length) throw new Error("Duplicate website routes are not allowed.");
if (new Set(pages.map(page => page.file)).size !== pages.length) throw new Error("Duplicate website output files are not allowed.");
const labels = page => page.label || page.title.split(" | ")[0];
function breadcrumbs(page) {
  if (page.path === "/") return [];
  const parts = page.path.split("/").filter(Boolean);
  const parents = parts.slice(0, -1).map((_, index) => "/" + parts.slice(0, index + 1).join("/") + "/").filter(route => byPath.has(route));
  return [{path:"/",label:"Home"}, ...parents.map(route => ({path:route,label:labels(byPath.get(route))})), {path:page.path,label:labels(page)}];
}
function organization() {
  return {
    "@type":"Organization", "@id":publicOrigin + "/#organization", name:"CWS Planning",
    legalName:"CWS Projectmanagement & Engineering", url:publicOrigin + "/",
    logo:publicOrigin + "/assets/website/cws-logo.svg", email:"info@cws-planning.nl",
    vatID:"NL004439803B26", identifier:{"@type":"PropertyValue",propertyID:"KvK",value:"98090097"},
    contactPoint:{"@type":"ContactPoint",contactType:"customer service",email:"info@cws-planning.nl",availableLanguage:WEBSITE_LANGUAGES}
  };
}
await rm(out, { recursive:true, force:true });
await mkdir(out, { recursive:true });
const legalTranslations = JSON.parse(await readFile(path.join(root, 'legal-translations.json'), 'utf8'));
await mkdir(path.join(out, 'assets/website'), {recursive:true});
await writeFile(path.join(out, 'assets/website/locale-legal.js'), 'window.CWSLocale?.register(' + safeJSON(legalTranslations) + ');\n');
let generatedCount = 0;
for (const page of pages) {
  if (!/^\/(?:[a-z0-9-]+\/)*$/.test(page.path) || !page.file.endsWith("index.html") || page.file.includes("..")) throw new Error("Invalid website route: " + page.path);
  for (const language of WEBSITE_LANGUAGES) {
  const searchIntent = searchIntents[page.path]?.[language];
  const title = searchIntent?.title || translate(page.title, language);
  const description = searchIntent?.description || translate(page.description, language);
  const route = localizedPath(page.path, language);
  let content = await readFile(path.join(root, "templates", page.file), "utf8");
  const capture = '/assets/website/planning-gantt-' + language;
  const productImageVersion = EXAMPLE_ASSET_VERSION;
  const screenshot = capture + '.png' + productImageVersion;
  content = content.replaceAll('__CWS_GANTT_SMALL__', capture + '-840.webp' + productImageVersion)
    .replaceAll('__CWS_POSTER_SMALL__', '/assets/website/product-demo-poster-' + language + '-800.webp?v=' + video.cacheVersion);
  content = content.replaceAll('__CWS_BOARD_SCREEN__', '/assets/website/planning-planbord-' + language + '.png' + productImageVersion).replaceAll('__CWS_MOBILE_GANTT_SCREEN__', '/assets/website/planning-gantt-mobile-' + language + '.png' + productImageVersion);
  content = content.replaceAll('__CWS_GANTT_SCREEN__', screenshot).replaceAll('__CWS_GANTT_WEBP__', capture + '.webp' + productImageVersion);
  content = content.replaceAll(videoPosterPath('nl'), videoPosterPath(language));
  content = content.replace('<html lang="nl">', '<html lang="' + language + '" data-cws-static-locale="' + language + '">');
  if (page.path === '/inloggen/') {
    const title = {nl:'Inloggen bij CWS Planning',en:'Log in to CWS Planning',de:'Bei CWS Planning anmelden'}[language];
    content = content.replace('<h1 lang="en" translate="no">Log in to CWS Planning</h1>',
      '<h1 lang="' + language + '" translate="no">' + title + '</h1>');
  }
  // Share the customer entry points across every generated public page.
  // Both links remain usable before scripts load.
  content = content.replace(/<div class="nav-actions">.*?<\/div>/s, () => '<div class="nav-actions">' + loginLink + orderLink() + '</div>');
  if (page.path === '/betalen/' || page.path === '/betalen/status/') {
    const statusPage = page.path === '/betalen/status/';
    const destination = statusPage ? '#betaalstatus' : '#bestelling';
    content = content.replace(/(<a class="checkout-support"[^>]*>.*?<\/a>)/s, '$1<div class="nav-actions checkout-nav-actions">' + loginLink + '<a class="button small-button order-link" href="' + html(destination) + '" ' + (statusPage ? 'data-order-status-link' : 'data-order-summary-link') + '>' + cartIcon + '<span data-cws-i18n="Uw bestelling">Uw bestelling</span></a></div>');
    content = statusPage
      ? content.replace('<div class="status-panel"', '<div id="betaalstatus" class="status-panel" tabindex="-1"')
      : content.replace('<aside class="checkout-summary"', '<aside id="bestelling" class="checkout-summary" tabindex="-1"');
  }
  // Purchase links lead to the localized public order form.
  content = content.replace(/<a class="button [^"]*" href="\/aanmelden\/"[^>]*>.*?<\/a>/gs, () => orderLink('Direct bestellen', 'button'));
  if (page.path === '/' || page.path === '/demo/') {
    content = content.replace(/<div class="actions">(.*?)<\/div>/s, (_, actions) => '<div class="actions purchase-actions">' + orderLink('Direct bestellen', page.path === '/' ? 'button ghost' : 'button') + actions.replace('class="button "', 'class="button ' + (page.path === '/' ? 'ghost' : 'secondary') + '"') + '</div>');
  }
  // The manifest owns page metadata: template copy cannot silently drift from
  // the title, social preview and sitemap used by a release.
  for (const [pattern, replacement, name] of [
    [/<title\b[^>]*>[^<]*<\/title>/g, '<title' + (searchIntent ? '' : ' data-cws-i18n="' + html(page.title) + '"') + '>' + html(title) + "</title>", "title"],
    [/<meta name="description" content="[^"]*">/g, '<meta name="description" content="' + html(description) + '">', "description"]
  ]) {
    if ([...content.matchAll(pattern)].length !== 1) throw new Error("Exactly one " + name + " is required: " + page.file);
    content = content.replace(pattern, () => replacement);
  }
  if ((content.match(/<h1(?:\s|>)/g) || []).length !== 1) throw new Error("Exactly one H1 is required: " + page.file);
  const canonical = publicOrigin ? publicOrigin + route : "";
  const crumbs = breadcrumbs(page);
  if (crumbs.length) {
    const trail = '<nav class="breadcrumb" aria-label="Kruimelpad" data-cws-i18n-aria-label="Kruimelpad"><ol>' + crumbs.map((crumb, index) => '<li>' + (index === crumbs.length - 1 ? '<span aria-current="page" data-cws-i18n="' + html(crumb.label) + '">' + html(crumb.label) + '</span>' : '<a href="' + html(crumb.path) + '" data-cws-i18n="' + html(crumb.label) + '">' + html(crumb.label) + '</a>') + '</li>').join("") + '</ol></nav>';
    content = content.replace(/<div class="breadcrumb">.*?<\/div>/s, () => trail);
  }
  const meta = [
    '<meta name="robots" content="' + (indexable && !page.private ? "index,follow,max-image-preview:large" : "noindex,follow") + '">',
    '<meta property="og:type" content="website">',
    '<meta property="og:locale" content="' + SOCIAL_LOCALES[language] + '">',
    '<meta property="og:site_name" content="CWS Planning">',
    '<meta property="og:title" content="' + html(title) + '">',
    '<meta property="og:description" content="' + html(description) + '">',
    '<meta name="twitter:card" content="summary_large_image">',
    '<meta name="twitter:title" content="' + html(title) + '">',
    '<meta name="twitter:description" content="' + html(description) + '">'
  ];
  if (canonical && !page.private) {
    const preview = page.image || {path:"/assets/website/photos/planning-site.webp", alt:"CWS Planning: sfeerbeeld van een bouwproject in uitvoering", width:1600, height:1200};
    if (!/^\/assets\/website\/photos\/[a-z0-9-]+\.webp$/.test(preview.path) || !Number.isSafeInteger(preview.width) || !Number.isSafeInteger(preview.height)) throw new Error("Invalid social preview: " + page.path);
    const imageURL = publicOrigin + preview.path;
    const imageAlt = translate(preview.alt, language);
    meta.push('<link rel="canonical" href="' + html(canonical) + '">');
    for (const alternate of WEBSITE_LANGUAGES) {
      meta.push('<link rel="alternate" hreflang="' + alternate + '" href="' + html(publicOrigin + localizedPath(page.path,alternate)) + '">');
      if (alternate !== language) meta.push('<meta property="og:locale:alternate" content="' + SOCIAL_LOCALES[alternate] + '">');
    }
    meta.push('<link rel="alternate" hreflang="x-default" href="' + html(publicOrigin + page.path) + '">');
    meta.push('<meta property="og:url" content="' + html(canonical) + '">');
    meta.push('<meta property="og:image" content="' + html(imageURL) + '">');
    meta.push('<meta property="og:image:type" content="image/webp">');
    meta.push('<meta property="og:image:width" content="' + preview.width + '">');
    meta.push('<meta property="og:image:height" content="' + preview.height + '">');
    meta.push('<meta property="og:image:alt" content="' + html(imageAlt) + '">');
    meta.push('<meta name="twitter:image" content="' + html(imageURL) + '">');
    meta.push('<meta name="twitter:image:alt" content="' + html(imageAlt) + '">');
    const graph = [
      organization(),
      {"@type":"WebSite","@id":publicOrigin + "/#website",name:"CWS Planning",alternateName:"CWS Planning software",url:publicOrigin + "/",inLanguage:WEBSITE_LANGUAGES.map(code => LANGUAGE_REGIONS[code]),publisher:{"@id":publicOrigin + "/#organization"}},
      {"@type":page.path === "/contact/" ? "ContactPage" : "WebPage","@id":canonical + "#webpage",url:canonical,name:title,description,inLanguage:LANGUAGE_REGIONS[language],isPartOf:{"@id":publicOrigin + "/#website"},publisher:{"@id":publicOrigin + "/#organization"},...(crumbs.length ? {breadcrumb:{"@id":canonical + "#breadcrumb"}} : {})}
    ];
    if (page.path === '/' || page.path === '/functies/') {
      const software = {
        "@type":"SoftwareApplication", "@id":publicOrigin + "/#software", name:"CWS Planning",
        applicationCategory:"BusinessApplication", operatingSystem:"Web", description,
        url:publicOrigin + localizedPath("/",language), screenshot:publicOrigin + screenshot,
        publisher:{"@id":publicOrigin + "/#organization"}, inLanguage:WEBSITE_LANGUAGES
      };
      graph.find(node => node["@type"] === "WebPage").mainEntity = {"@id":software["@id"]};
      graph.push(software);
    }
    if (crumbs.length) graph.push({"@type":"BreadcrumbList","@id":canonical + "#breadcrumb",itemListElement:crumbs.map((crumb, index) => ({"@type":"ListItem",position:index + 1,name:translate(crumb.label,language),item:publicOrigin + localizedPath(crumb.path,language)}))});
    // Do not fabricate a publication date or ratings to obtain video/app rich
    // results. Video markup is emitted only with a real supplied upload date.
    if (page.path === "/demo/" && configuredVideoDate) graph.push({"@type":"VideoObject",name:translate("CWS Planning in " + video.duration + " seconden",language),description:translate("Korte productintroductie met geluid en fictieve demogegevens. Projecten, taken, afhankelijkheden en capaciteit.",language),thumbnailUrl:publicOrigin + videoPosterPath(language),contentUrl:publicOrigin + "/assets/website/product-demo.mp4?v=" + video.cacheVersion,uploadDate:configuredVideoDate,duration:"PT" + video.duration + "S",inLanguage:video.language,isFamilyFriendly:true});
    meta.push('<script type="application/ld+json">' + safeJSON({"@context":"https://schema.org","@graph":graph}) + "</script>");
  }
  if ((content.match(/<!--CWS_META-->/g) || []).length !== 1 || (content.match(/<!--CWS_CONFIG-->/g) || []).length !== 1) throw new Error("Metadata/config anchor missing or duplicated: " + page.file);
  content = content.replace("<!--CWS_META-->", meta.join("\n"));
  content = content.replace("<!--CWS_CONFIG-->", '<script type="application/json" id="cws-public-config">' + safeJSON({...config,pagePath:page.path,pageLanguage:language}) + "</script>");
  // Public Dutch documents use authored text. Language changes navigate to
  // a translated document. Keep both dictionaries on private routes such
  // as checkout, which translates live while retaining unsaved form inputs.
  const localeScripts = ['js/core/locale',
    ...(!page.private && language === 'nl' ? [] : ['assets/website/locale-catalog', 'assets/website/locale-dynamic']),
    'assets/website/locale-ui'];
  const siteTag = '<script src="/assets/website/site.js';
  content = content.replace(siteTag, localeScripts.map(file => '<script src="/' + file + '.js?v=20261216-revision-login-templates" defer></script>').join('') + siteTag);
  if (["/voorwaarden/", "/privacy/", "/verwerkersovereenkomst/", "/gegevens-en-overstappen/"].includes(page.path)) {
    const notice = 'Deze vertaling is ter informatie. De oorspronkelijke Nederlandse tekst en de vermelde documentversie blijven leidend. De downloads bevatten het Nederlandse origineel.';
    if (language !== 'nl') content = content.replace(/(<main\b[^>]*>)/, '$1<div class="container legal-language-notice" role="note" data-cws-i18n="' + html(notice) + '">' + html(notice) + '</div>');
    content = content.replace('class="prose legal-document"','class="prose legal-document" lang="' + language + '"');
    content = content.replace('<script src="/assets/website/locale-ui.js', '<script src="/assets/website/locale-legal.js?v=20261204-complete-languages" defer></script><script src="/assets/website/locale-ui.js');
  }
  content = content.replaceAll("__CWS_APP_ORIGIN__", html(appOrigin));
  if ((content.match(/<div class="footer-bottom">/g) || []).length !== 1) throw new Error("CWS footer anchor missing or duplicated: " + page.file);
  content = content.replace('<div class="footer-bottom">', (page.path === '/inloggen/' ? '' : providerFooter) + '<div class="footer-bottom">');
  content = content.replace(/\/assets\/website\/site\.css\?v=[^"']+/g, "/assets/website/site.css?v=20270102-login");
  content = content.replace(/(\/(?:assets\/website\/(?:site|branches|locale-catalog|locale-dynamic|locale-ui)|js\/core\/locale)\.js)\?v=[^"']+/g, (_, file) => file + (/\/(site|locale-catalog)\.js$/.test(file) ? "?v=20270102-login" : file.endsWith("/locale-dynamic.js") ? "?v=20261218-r04-final" : "?v=20261216-revision-login-templates"));
  content = content.replace(/<img\b(?![^>]*\bdecoding=)([^>]+)>/g, '<img decoding="async"$1>');
  {
    content = content.replace(/<track\b[^>]*srclang="(nl|de|en)"[^>]*>/g, (tag, code) => tag.replace(/\sdefault\b/g, '').replace(/>$/, code === language ? ' default>' : '>'));
    content = translateAuthoredHTML(content,language,translate);
    content = consistentExampleViews(content,page.path,language);
    if(page.path==='/')content=homePlanning(content, language, productImageVersion);
    content = renderWorkweek(content, {page, language, branches, translate});
    if (searchIntent) {
      const relatedHeading = {nl:'Verder met uw planning',de:'Passende Planungsschritte',en:'Continue planning'}[language];
      const scopeHeading = {nl:'Wat deze werkwijze ondersteunt',de:'Was dieser Ablauf unterstützt',en:'What this workflow supports'}[language];
      const links = searchIntent.links.map(route => {
        const linkedPage = byPath.get(route);
        if (!linkedPage || linkedPage.private) throw new Error('Invalid search-intent link: ' + route);
        return '<li><a href="' + html(route) + '">' + html(translate(labels(linkedPage),language)) + '</a></li>';
      }).join('');
      content = content.replace(/<h1\b[^>]*>[\s\S]*?<\/h1>/, () => '<h1>' + html(searchIntent.h1) + '</h1>');
      const section = '<section class="section" data-cws-search-intent="20261219-r01" aria-labelledby="search-workflow-title"><div class="container"><div class="section-head"><div><h2 id="search-workflow-title">' + html(searchIntent.scenario) + '</h2><p class="lead">' + html(searchIntent.description) + '</p></div></div><div class="seo-content-grid"><article class="seo-article"><ol class="seo-checklist">' + searchIntent.steps.map(step => '<li>' + html(step) + '</li>').join('') + '</ol></article><article class="seo-article"><h3>' + scopeHeading + '</h3><p>' + html(searchIntent.boundary) + '</p><h3>' + relatedHeading + '</h3><ul class="seo-related-links">' + links + '</ul></article></div></div></section>';
      if (content.split('</main>').length !== 2) throw new Error('Missing search-intent anchor: ' + page.file);
      content = content.replace('</main>', section + '</main>');
    }
    if(page.path==='/tarieven/')content=pricingPage(content, language);
    const formats = planningFormats(page.path, language);
    if (formats) content = content.replace('</main>', () => formats + '</main>');
    content = localizeWebsiteLinks(content,language,{publicOrigin,appOrigin,demoOrigin,publicPaths});
    if (publicOrigin === 'https://www.cws-planning.com' && appOrigin === 'https://planning-cop.pages.dev') {
      // Safe even before deferred JavaScript runs, on long press and in the footer.
      content=content.replace(/<a\b[^>]*\bhref="https:\/\/planning-cop\.pages\.dev(\/[^"]*)"[^>]*>/gi,(tag,encoded)=>{
        const route=encoded.replaceAll('&amp;','&');
        if(!/^\/(app|beheer|uitnodiging|revisie|planning-delen|ketenplanning|materiaalplanning|betalen)(?:\/|$)/.test(route))return tag;
        const login=publicOrigin+localizedPath('/inloggen/',language);
        if(tag.includes('data-login-primary'))return tag.replace(/ href="[^"]*"/,' hidden');
        const signup=route.startsWith('/beheer/?start=1') ? ' data-signup-start' : '';
        const destination=new URL(route,appOrigin);
        if(destination.hash || [...destination.searchParams.keys()].some(key=>!['lang','plan','tab','start','app'].includes(key)))throw new Error('Unexpected public destination in '+page.file);
        return tag.replace(/ href="[^"]*"/,()=>signup+' href="'+html(login+'?next='+encodeURIComponent(route))+'"');
      });
    }
    if (['/', '/demo/', '/tarieven/'].includes(page.path)) {
      const [label, hint] = {
    nl: ['14 dagen gratis proberen', 'Log in en kies bij het aanmaken van uw bedrijf voor de gratis proefperiode. Deze stopt automatisch.'],
    en: ['Try free for 14 days', 'Sign in and select the free trial when creating your company. It ends automatically.'],
    de: ['14 Tage kostenlos testen', 'Melden Sie sich an und wählen Sie beim Anlegen Ihres Unternehmens den kostenlosen Test. Er endet automatisch.']
  }[language];
      const next = encodeURIComponent('/beheer/?trial=1&lang=' + language);
      const trial = '<a class="button' + (page.path === '/' ? '' : ' secondary') + '" data-trial-link href="' + localizedPath('/inloggen/',language) + '?next=' + next + '" aria-describedby="trial-help">' + label + '</a>';
      const help = '<p id="trial-help" class="muted">' + hint + '</p>';
      if (page.path === '/tarieven/') {
        content = content.replace(/(<h1\b[\s\S]*?<\/h1>\s*<p\b[\s\S]*?<\/p>)/, '$1<div class="actions">' + trial + '</div>' + help);
      } else {
        content = content.replace(/(<div class="actions purchase-actions">)([\s\S]*?<\/div>)/, '$1' + trial + '$2' + help);
      }
    }
    const languageLinks = '<nav class="footer-legal language-links" aria-label="' + html(translate('Taal kiezen',language)) + '">' + WEBSITE_LANGUAGES.map(code => '<a href="' + localizedPath(page.path,code) + '" hreflang="' + code + '" lang="' + code + '"' + (code === language ? ' aria-current="page"' : '') + '>' + LANGUAGE_NAMES[code] + '</a>').join('') + '</nav>';
    content = content.replace('<div class="footer-bottom">', languageLinks + '<div class="footer-bottom">');
  }
  // A concrete, localized evaluation path. Links use established public routes.
  if (page.path === '/') {
    const scenarios = {
      nl: ['Probeer uw eigen werksituatie in de demo', 'Van project tot planning delen: test drie herkenbare handelingen met fictieve gegevens, zonder account.', [['Plan een project', 'Verschuif een taak en bekijk de samenhang met andere activiteiten.', '/demo/project-plannen/', 'Projectplanning proberen'], ['Controleer de bezetting', 'Bekijk of beschikbare en benodigde uren per afdeling op elkaar aansluiten.', '/demo/capaciteit/', 'Capaciteit proberen'], ['Deel de juiste planning', 'Bepaal welke informatie een collega of externe partner mag raadplegen.', '/functies/planning-delen/', 'Planning delen bekijken']]],
      en: ['Try your own workflow in the demo', 'From scheduling to sharing: test three familiar tasks using fictional data, without an account.', [['Schedule a project', 'Move a task and review its relationship to other activities.', '/demo/project-plannen/', 'Try project scheduling'], ['Review capacity', 'Compare available and required hours by department.', '/demo/capaciteit/', 'Try capacity planning'], ['Share the right schedule', 'Decide what information a colleague or external partner should see.', '/en/functies/share-project-schedules/', 'Explore schedule sharing']]],
      de: ['Testen Sie Ihren Arbeitsablauf in der Demo', 'Von der Projektplanung bis zur Freigabe: drei typische Aufgaben mit fiktiven Daten ohne Konto testen.', [['Projekt planen', 'Verschieben Sie einen Vorgang und prüfen Sie seine Beziehung zu anderen Aufgaben.', '/demo/project-plannen/', 'Projektplanung testen'], ['Kapazität prüfen', 'Vergleichen Sie verfügbare und benötigte Stunden je Abteilung.', '/demo/capaciteit/', 'Kapazität testen'], ['Den richtigen Plan teilen', 'Legen Sie fest, welche Informationen Kollegen oder externe Partner sehen dürfen.', '/de/functies/projektplanung-teilen/', 'Planfreigabe ansehen']]]
    }[language];
    // All supported demo paths are localized by the same generator as the menu.
    // Sharing guides are only generated for the marketing site, never in the app package.
    const demoRoute = (route) => route.startsWith('/demo/') ? localizedPath(route, language)
      : process.argv.includes('--app') ? (publicOrigin || 'https://www.cws-planning.com') + route : route;
    const cards = scenarios[2].map(([heading, desc, route, label]) => '<article class="feature-card"><h3>' + html(heading) + '</h3><p>' + html(desc) + '</p><a class="button ghost" href="' + demoRoute(route) + '">' + html(label) + ' <span aria-hidden="true">→</span></a></article>').join('');
    const section = '<section class="section surface" aria-labelledby="cws-evaluate-title"><div class="container"><div class="section-head"><div><h2 id="cws-evaluate-title">' + html(scenarios[0]) + '</h2><p class="lead">' + html(scenarios[1]) + '</p></div></div><div class="evaluation-grid">' + cards + '</div></div></section>';
    content = content.replace('<section class="section home-video-section">', section + '<section class="section home-video-section">');
  }
  // Customer-approved Dutch testimonial, translated for the localized pages.
  // No star rating, individual spokesperson or performance figure was supplied.
  if (page.path === '/' || page.path === '/voor-wie/staalbouwer/') {
    const heading = {nl:'Ervaring uit de staalbouw', de:'Erfahrung aus dem Stahlbau', en:'Experience from a steel construction company'}[language];
    const {quote, note} = customerReview[language];
    const review = '<section class="section surface" data-customer-review="tasche-staalbouw" aria-labelledby="tasche-review-title"><div class="container"><div class="section-head"><div><h2 id="tasche-review-title">' + html(heading) + '</h2></div></div><div class="feature-card"><blockquote><p>' + html(quote) + '</p></blockquote><p><strong>Tasche Staalbouw</strong>' + (note ? ' <span class="muted">· ' + html(note) + '</span>' : '') + '</p></div></div></section>';
    const homeAnchor = '<section class="section home-video-section">';
    const reviewAnchor = page.path === '/' && content.includes(homeAnchor) ? homeAnchor : '</main>';
    if (content.split(reviewAnchor).length !== 2) throw new Error('Missing or duplicated customer review anchor: ' + page.file);
    content = content.replace(reviewAnchor, review + reviewAnchor);
  }
  if (page.path === '/demo/') {
    if (!content.includes('<!--CWS_FILMS-->')) throw new Error('Missing film placement');
    content = content.replace('<!--CWS_FILMS-->', () => renderFilms({language,video,poster:videoPosterPath(language),translate}))
      .replace('</head>', '<link rel="stylesheet" href="/assets/website/films.css?v='+video.cacheVersion+'"></head>');
  }
  const target = path.join(out, language === 'nl' ? page.file : language + '/' + page.file);
  await mkdir(path.dirname(target), { recursive:true });
  await writeFile(target, content, "utf8");
  generatedCount += 1;
  }
}
await writeFile(path.join(out, "404.html"), await readFile(path.join(out, "niet-gevonden", "index.html"), "utf8"), "utf8");
// Crawlers must be allowed to read noindex. Authentication, rather than robots,
// protects application data. Preview builds do not advertise indexable URLs.
const robots = "User-agent: *\nAllow: /\nDisallow: /api/\n" + (indexable ? "Sitemap: " + publicOrigin + "/sitemap.xml\n" : "");
await writeFile(path.join(out, "robots.txt"), robots, "utf8");
const urls = indexable ? pages.filter(page => !page.private).flatMap(page => WEBSITE_LANGUAGES.map(language => {
  const alternates = WEBSITE_LANGUAGES.map(code => '<xhtml:link rel="alternate" hreflang="' + code + '" href="' + html(publicOrigin + localizedPath(page.path,code)) + '"/>').join('');
  const updated = searchIntents[page.path] ? '<lastmod>2026-12-19</lastmod>' : '';
  return '  <url><loc>' + html(publicOrigin + localizedPath(page.path,language)) + '</loc>' + updated + alternates + '<xhtml:link rel="alternate" hreflang="x-default" href="' + html(publicOrigin + page.path) + '"/></url>';
})).join("\n") : "";
await writeFile(path.join(out, "sitemap.xml"), '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n' + urls + "\n</urlset>\n", "utf8");
console.log("CWS marketing build: " + generatedCount + " pages; indexing " + (indexable ? "enabled" : "disabled") + "; output " + out);
