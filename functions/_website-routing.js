// Only these public document groups invoke Functions on the marketing site.
// Keep /api on its separate exact allowlist: the website must never expose the
// application's private API merely to implement a canonical-host redirect.
export const WEBSITE_DOCUMENT_GROUPS = Object.freeze([
  'functies', 'voor-wie', 'demo', 'tarieven', 'contact', 'veelgestelde-vragen',
  'aanmelden', 'betalen', 'privacy', 'voorwaarden', 'niet-gevonden', 'inloggen',
  'verwerkersovereenkomst', 'gegevens-en-overstappen',
]);
export const WEBSITE_DOCUMENT_ROUTES = Object.freeze([
  '/', '/index.html', '/robots.txt', '/sitemap.xml',
  ...[...WEBSITE_DOCUMENT_GROUPS, 'de', 'en'].flatMap(group => ['/' + group, '/' + group + '/*']),
]);
export const PUBLIC_API_ROUTES = Object.freeze([
  '/api/auth-methods', '/api/billing/catalog', '/api/billing/methods',
  '/api/billing/webhook', '/api/billing/draft', '/api/enquiries', '/api/demo/request',
]);
export const PUBLIC_WEBSITE_ROUTES = Object.freeze([
  ...PUBLIC_API_ROUTES, '/assets/website/product-demo.mp4', '/assets/website/planning-delen.mp4', ...WEBSITE_DOCUMENT_ROUTES,
]);
const canonicalOrigin = 'https://www.cws-planning.com';
const legacyHosts = new Set([
  'cws-planning.pages.dev', 'cws-planning.com', 'www.cws-planning.nl',
]);

export function isWebsiteDocumentPath(pathname) {
  if (['/', '/index.html', '/robots.txt', '/sitemap.xml'].includes(pathname)) return true;
  const base = pathname.replace(/^\/(?:de|en)(?=\/|$)/, '') || '/';
  return base === '/' || WEBSITE_DOCUMENT_GROUPS.includes(base.split('/')[1]);
}

export function canonicalWebsiteRedirect(request, env = {}) {
  // A preview or an incomplete domain migration must keep its own host. Mail,
  // payment callbacks, application hosts and unrelated domains never redirect.
  if (!['GET', 'HEAD'].includes(request.method) || env.CWS_PUBLIC_URL !== canonicalOrigin) return null;
  const source = new URL(request.url);
  const insecureCanonical = source.hostname === 'www.cws-planning.com' && source.protocol === 'http:';
  // A visitor's explicit legacy language link resolves to the same static
  // document that is linked in the language picker. Never use cookies or the
  // browser's language to redirect, and never rewrite the protected app host.
  const requestedLanguages = source.searchParams.getAll('lang');
  const language = requestedLanguages.length === 1 && ['nl','de','en'].includes(requestedLanguages[0]) ? requestedLanguages[0] : null;
  const languageRedirect = source.origin === canonicalOrigin && Boolean(language) && !['/robots.txt','/sitemap.xml'].includes(source.pathname);
  if (!['http:', 'https:'].includes(source.protocol) || source.port || source.username || source.password ||
      !(legacyHosts.has(source.hostname) || insecureCanonical || languageRedirect) || !isWebsiteDocumentPath(source.pathname)) return null;
  const target = new URL(canonicalOrigin);
  target.pathname = source.pathname;
  target.search = source.search;
  if (languageRedirect) {
    const basePath = source.pathname.replace(/^\/(?:de|en)(?=\/|$)/, '') || '/';
    target.pathname = language === 'nl' ? basePath : '/' + language + basePath;
    target.searchParams.delete('lang');
  }
  return new Response(null, {
    status: 308,
    headers: {
      Location: target.href,
      // Some old customer URLs contain order/query identifiers. Do not retain
      // these redirect responses in intermediary or browser caches.
      'Cache-Control': 'no-store',
    },
  });
}
