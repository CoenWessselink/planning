import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { handleRequest } from '../../../recovery/access-origin-20261204/worker.mjs';

const sourceOrigin = 'https://app.cws-planning.com';
const chooser = 'https://www.cws-planning.com/inloggen/';
const unexpectedFetch = () => { throw new Error('A redirect must not fetch an origin.'); };

test('all supported documents use the chooser with private queries confined to the fragment', async () => {
  const paths = ['/', '/index.html', '/index.html/'];
  for (const group of ['app', 'beheer', 'inloggen', 'uitnodiging', 'betalen', 'betalen/status', 'revisie', 'planning-delen', 'materiaalplanning']) {
    paths.push('/' + group, '/' + group + '/', '/' + group + '/index.html', '/' + group + '/index.html/');
  }
  const query = '?start=1&plan=cws-jaar&purchasePlan=cws-jaar&company=tenant-a&orderId=order-a&lang=de&token=a%2Bb%2F%3D&tag=one&tag=two';
  for (const path of paths) {
    for (const method of ['GET', 'HEAD']) {
      const response = await handleRequest(new Request(sourceOrigin + path + query, { method }), unexpectedFetch);
      assert.equal(response.status, 302, method + ' ' + path);
      const target = new URL(response.headers.get('Location'));
      assert.equal(target.origin + target.pathname + target.search, chooser);
      assert.ok(target.hash.startsWith('#cws-open?'));
      const normalized = path.replace(/\/index\.html\/?$/, '').replace(/\/$/, '') || '/app';
      const next = new URLSearchParams(target.hash.slice('#cws-open?'.length)).get('next');
      assert.equal(next, normalized === '/inloggen' ? '/app/' : normalized + '/' + query);
      assert.equal(response.headers.get('Cache-Control'), 'no-store');
      assert.equal(response.headers.get('Referrer-Policy'), 'no-referrer');
      assert.equal(response.headers.get('Set-Cookie'), null);
      assert.equal(await response.text(), '');
    }
  }
});

test('HTTP documents always target HTTPS and query data cannot select another host', async () => {
  const query = '?next=https%3A%2F%2Fforeign.example%2F&redirect=%2F%2Fforeign.example&url=javascript%3Aalert(1)&q=a+b%20c%2bd';
  const response = await handleRequest(new Request('http://app.cws-planning.com/beheer/' + query), unexpectedFetch);
  assert.equal(response.status, 302);
  const target = new URL(response.headers.get('Location'));
  assert.equal(target.origin + target.pathname + target.search, chooser);
  assert.equal(new URLSearchParams(target.hash.slice('#cws-open?'.length)).get('next'), '/beheer/' + query);
});

test('plain bookmarks keep their client-side fragment and a fixed destination', async () => {
  for (const [path, suffix] of [['/', ''], ['/inloggen/', ''], ['/app/', ''], ['/beheer/', '?next=%2Fbeheer%2F'], ['/revisie', '?next=%2Frevisie%2F']]) {
    const response = await handleRequest(new Request(sourceOrigin + path), unexpectedFetch);
    assert.equal(response.status, 302);
    assert.equal(response.headers.get('Location'), chooser + suffix);
  }
});

test('browser documents can combine private queries with fragments without reflecting any input', async () => {
  const request = new Request(sourceOrigin + '/uitnodiging/?token=PRIVATE-VALUE', {headers:{Accept:'text/html'}});
  const first = await handleRequest(request, unexpectedFetch);
  const second = await handleRequest(request, unexpectedFetch);
  assert.equal(first.status, 200);
  assert.equal(first.headers.get('Cache-Control'), 'no-store');
  assert.equal(first.headers.get('Referrer-Policy'), 'no-referrer');
  assert.equal(first.headers.get('Set-Cookie'), null);
  const policy = first.headers.get('Content-Security-Policy');
  assert.ok(policy.includes("default-src 'none'"));
  const nonce = policy.match(/script-src 'nonce-([a-f0-9]{32})'/)[1];
  assert.ok(!second.headers.get('Content-Security-Policy').includes(nonce));
  const html = await first.text();
  assert.ok(html.includes('<script nonce="'+nonce+'">'));
  assert.ok(html.includes('href="'+chooser+'"'));
  assert.doesNotMatch(html, /PRIVATE-VALUE/);
});

test('API, assets, Access callbacks and non-document lookalikes retain the original same-host request and response', async () => {
  const paths = [
    '/api/companies', '/api/billing/checkout', '/api/billing/webhook',
    '/assets/logo.svg', '/js/portal/portal.js', '/css/portal.css',
    '/cdn-cgi/access/authorized', '/cdn-cgi/access/logout',
    '/beheer-extra', '/beheer/child', '/app.js', '/app//', '/app%2F',
    '/betalen/status-more', '/betalen/status/child', '/Betalen/',
    '/index.htmlx', '/index.html/child', '/missing', '/favicon.ico',
  ];
  for (const path of paths) {
    const request = new Request(sourceOrigin + path + '?state=fixture', { headers: { 'X-Example': 'unchanged' } });
    const upstream = new Response('original-response', { status: 401, headers: { 'X-Origin-Proof': 'fixture' } });
    let calls = 0;
    const response = await handleRequest(request, async original => {
      calls++;
      assert.equal(original, request, path);
      assert.equal(original.headers.get('X-Example'), 'unchanged');
      return upstream;
    });
    assert.equal(calls, 1, path);
    assert.equal(response, upstream, path);
    assert.equal(response.headers.get('Location'), null, path);
  }
});

test('mutations and OPTIONS on known documents pass through once with their original method, body and headers', async () => {
  for (const method of ['POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS']) {
    const body = method === 'OPTIONS' ? undefined : 'unchanged-fixture-body';
    const request = new Request(sourceOrigin + '/betalen/?company=tenant-a', {
      method, body,
      headers: { Origin: sourceOrigin, 'Content-Type': 'text/plain', 'X-Fixture-Header': 'unchanged' },
    });
    const upstream = new Response('original-status', { status: 409 });
    let calls = 0;
    const response = await handleRequest(request, async original => {
      calls++;
      assert.equal(original, request);
      assert.equal(original.method, method);
      assert.equal(original.url, request.url);
      assert.equal(original.headers.get('Origin'), sourceOrigin);
      assert.equal(original.headers.get('X-Fixture-Header'), 'unchanged');
      assert.equal(original.bodyUsed, false);
      assert.equal(await original.text(), body || '');
      return upstream;
    });
    assert.equal(calls, 1);
    assert.equal(response, upstream);
    assert.equal(response.headers.get('Location'), null);
  }
});

test('unrelated hosts and unexpected ports are rejected without an origin fetch', async () => {
  for (const origin of [
    'https://www.cws-planning.com', 'https://planning-cop.pages.dev',
    'https://app.cws-planning.com.foreign.example', 'https://foreign.example',
    'https://app.cws-planning.com:8443', 'http://127.0.0.1:8787',
  ]) {
    const response = await handleRequest(new Request(origin + '/beheer/'), unexpectedFetch);
    assert.equal(response.status, 404, origin);
    assert.equal(response.headers.get('Location'), null);
    assert.equal(response.headers.get('Cache-Control'), 'no-store');
  }
});

test('preparation has no route and activation is restricted to the specified existing hostname and zone', async () => {
  const base = new URL('../../../recovery/access-origin-20261204/', import.meta.url);
  const preparation = await readFile(new URL('wrangler.toml', base), 'utf8');
  const activation = await readFile(new URL('wrangler.route.toml', base), 'utf8');
  assert.doesNotMatch(preparation, /^\s*(?:\[\[?routes\]?\]|routes\s*=|route\s*=)/m);
  assert.equal((activation.match(/^\[\[routes\]\]$/gm) || []).length, 1);
  assert.match(activation, /^pattern = "app\.cws-planning\.com\/\*"$/m);
  assert.match(activation, /^zone_id = "bd5170ff90aed1c1371f4e4a00704596"$/m);
  for (const configuration of [preparation, activation]) {
    assert.match(configuration, /^workers_dev = false$/m);
    assert.match(configuration, /^preview_urls = false$/m);
    assert.match(configuration, /^\[observability\]\r?\nenabled = false$/m);
    assert.doesNotMatch(configuration, /^\s*(?:\[\[?(?:vars|env|d1_databases|r2_buckets|kv_namespaces|services)|binding\s*=|custom_domain\s*=)/m);
  }
});

test('Dutch alias uses the fixed CWS login and preserves protection of APIs and Access routes', async () => {
  const nl = 'https://app.cws-planning.nl';
  for (const path of ['/', '/app/', '/inloggen/', '/beheer/', '/revisie/', '/uitnodiging/?token=private']) {
    const response = await handleRequest(new Request(nl + path), unexpectedFetch);
    assert.equal(response.status, 302);
    const target = new URL(response.headers.get('Location'));
    assert.equal(target.origin + target.pathname, chooser);
    assert.ok(!target.search.includes('private'));
    assert.equal(response.headers.get('Set-Cookie'),null);
  }
  for(const path of ['/cdn-cgi/access/callback','/api/companies','/assets/logo.svg']) {
    const original = new Request(nl + path);
    const result = await handleRequest(original, request => {
      assert.equal(request,original);
      return new Response(null,{status:401});
    });
    assert.equal(result.status,401);
  }
  const config = await readFile(new URL('../../../recovery/access-origin-20261204/wrangler.nl.toml', import.meta.url), 'utf8');
  assert.ok(config.includes('pattern = "app.cws-planning.nl/*"'));
  assert.ok(config.includes('zone_name = "cws-planning.nl"'));
  assert.ok(config.includes('workers_dev = false'));
  assert.ok(config.includes('preview_urls = false'));
  assert.equal((config.match(/^pattern = /gm) || []).length,1);
});
