// The production builder embeds a data-free reader here. Never cache requests,
// responses, APIs, attachments, login pages or authenticated app HTML.
self.addEventListener('install', event => event.waitUntil(self.skipWaiting()));
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()));
self.addEventListener('fetch', event => {
  const request = event.request, url = new URL(request.url);
  if (request.method !== 'GET' || request.mode !== 'navigate' || url.origin !== self.location.origin ||
      !['/app/', '/app/index.html', '/app/offline'].includes(url.pathname)) return;
  event.respondWith(fetch(request).catch(() => new Response(READER_HTML, {
    headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store',
      'Content-Security-Policy':READER_POLICY,'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'}
  })));
});
