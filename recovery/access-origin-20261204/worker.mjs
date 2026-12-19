// Public document entry only. The final Pages destination stays behind Access.
// Do not intercept APIs, static assets or any Cloudflare authentication endpoints.
export const SOURCE_HOST = 'app.cws-planning.com';
export const CHOOSER = 'https://www.cws-planning.com/inloggen/';
const headers = {
  'Cache-Control': 'no-store',
  'Referrer-Policy': 'no-referrer',
  'X-Content-Type-Options': 'nosniff',
  'X-Robots-Tag': 'noindex, nofollow',
};

export function isRecoveryDocumentPath(pathname) {
  return pathname === '/' || /^\/index\.html\/?$/.test(pathname)
    || /^\/(?:app|beheer|inloggen|uitnodiging|betalen(?:\/status)?|revisie|planning-delen|materiaalplanning)(?:\/index\.html)?\/?$/.test(pathname);
}

function chooserFor(source) {
  const clean = source.pathname.replace(/\/index\.html\/?$/, '').replace(/\/$/, '');
  const target = new URL(CHOOSER);
  const next = clean === '/inloggen' ? source.searchParams.get('next') || '/app/' : (clean || '/app') + '/' + source.search;
  // Only a fixed document path can appear in the public query. Browsers
  // automatically inherit the old fragment on a redirect with no fragment.
  if (!source.search) {
    if (next !== '/app/') target.searchParams.set('next', next);
  } else {
    target.hash = 'cws-open?' + new URLSearchParams({next});
  }
  return target;
}

// With both a query and a client-only hash, a server redirect that sets a
// fragment would discard the original hash. Combine them in the browser. The
// fixed document contains no request data, credentials, or external subresources.
function documentBridge() {
  const nonce = crypto.randomUUID().replaceAll('-', '');
  const body = `<!doctype html><html lang="nl"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>CWS Planning</title><body><a id="open" href="${CHOOSER}">Inloggen bij CWS Planning</a>
<script nonce="${nonce}">
const target = new URL(document.getElementById('open').href);
const path = location.pathname.replace(/\\/index\\.html\\/?$/, '').replace(/\\/$/, '');
const params = new URLSearchParams(location.search);
if (path === '/inloggen' && /^#cws-(?:invite|open|order)[?]/.test(location.hash)) {
  target.hash = location.hash;
} else {
  const route = path === '/inloggen' ? params.get('next') || '/app/' : (path || '/app') + '/' + location.search;
  const next = route.split('#')[0] + (location.hash || (route.includes('#') ? route.slice(route.indexOf('#')) : ''));
  target.hash = 'cws-open?' + new URLSearchParams({next});
}
document.getElementById('open').href = target.href;
location.replace(target.href);
</script></body></html>`;
  return new Response(body, {headers:{
    ...headers, 'Content-Type':'text/html; charset=utf-8',
    'Content-Security-Policy':"default-src 'none'; script-src 'nonce-"+nonce+"'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'",
  }});
}

export async function handleRequest(request, originFetch = fetch) {
  const source = new URL(request.url);
  if (!['http:', 'https:'].includes(source.protocol)
      || ![SOURCE_HOST, 'app.cws-planning.nl'].includes(source.hostname) || source.port || source.username || source.password) {
    return new Response('Not found.', {status:404, headers:{...headers,'Content-Type':'text/plain; charset=utf-8'}});
  }
  if (!['GET', 'HEAD'].includes(request.method) || !isRecoveryDocumentPath(source.pathname)) {
    return originFetch(request);
  }
  if (source.search && source.protocol === 'https:' && request.method === 'GET'
      && (request.headers.get('Sec-Fetch-Dest') === 'document' || /text\/html/i.test(request.headers.get('Accept') || ''))) {
    return documentBridge();
  }
  return new Response(null, {status:302, headers:{...headers, Location:chooserFor(source).href}});
}

export default { fetch(request) { return handleRequest(request); } };
