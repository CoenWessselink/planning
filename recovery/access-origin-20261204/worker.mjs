// Temporary document-only bridge to the existing, Access-protected Pages app.
// It neither authenticates a visitor nor proxies requests to a different host.
export const SOURCE_HOST = 'app.cws-planning.com';
export const TARGET_ORIGIN = 'https://planning-cop.pages.dev';

export function isRecoveryDocumentPath(pathname) {
  return pathname === '/'
    || /^\/index\.html\/?$/.test(pathname)
    || /^\/(?:app|beheer|inloggen|uitnodiging|betalen(?:\/status)?)(?:\/index\.html)?\/?$/.test(pathname);
}

export async function handleRequest(request, originFetch = fetch) {
  const source = new URL(request.url);
  if (!['http:', 'https:'].includes(source.protocol)
      || source.hostname !== SOURCE_HOST || source.port || source.username || source.password) {
    return new Response('Not found.', {
      status: 404,
      headers: { 'Cache-Control': 'no-store', 'Content-Type': 'text/plain; charset=utf-8' },
    });
  }

  if (!['GET', 'HEAD'].includes(request.method) || !isRecoveryDocumentPath(source.pathname)) {
    // On a Worker Route, this continues to this hostname's existing Pages
    // origin. Do not construct a cross-host API request or copy credentials.
    return originFetch(request);
  }

  const target = new URL(TARGET_ORIGIN);
  target.pathname = source.pathname;
  target.search = source.search;
  return new Response(null, {
    status: 302,
    headers: {
      Location: target.href,
      'Cache-Control': 'no-store',
      'Referrer-Policy': 'no-referrer',
    },
  });
}

export default {
  fetch(request) {
    return handleRequest(request);
  },
};
