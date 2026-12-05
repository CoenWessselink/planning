import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import {canonicalWebsiteRedirect, isWebsiteDocumentPath, PUBLIC_API_ROUTES, PUBLIC_WEBSITE_ROUTES} from '../../../functions/_website-routing.js';
import {onRequest} from '../../../functions/_middleware.js';

const canonical = 'https://www.cws-planning.com';
const env = {CWS_PUBLIC_URL:canonical};
const pages = JSON.parse(await readFile(new URL('../../../website/pages.json',import.meta.url),'utf8'));
function invoked(path) {
  return PUBLIC_WEBSITE_ROUTES.some(route => route.endsWith('*') ? path.startsWith(route.slice(0,-1)) : path === route);
}

test('every public document locale is routed without adding private app APIs or broad asset access', () => {
  for (const page of pages) {
    const variants = [page.path, '/de' + page.path, '/en' + page.path];
    for (const path of variants) {
      assert.equal(invoked(path),true,path);
      assert.equal(isWebsiteDocumentPath(path),true,path);
      if (path !== '/') assert.equal(invoked(path.replace(/\/$/,'')),true,path+' without trailing slash');
    }
  }
  assert.equal(PUBLIC_API_ROUTES.length,7);
  for (const route of ['/api/state','/api/identity','/api/platform','/api/companies','/api/billing/checkout',
    '/api/billing/draft-details','/api/billing/status','/api/billing/settings','/api/users','/api/demo/request/not-a-route',
    '/app/','/beheer/','/uitnodiging/','/functions/api/_auth.js','/assets/website/secret',
    '/js/core/store.js','/wrangler.toml','/unknown-route/']) assert.equal(invoked(route),false,route);
  assert.ok(PUBLIC_WEBSITE_ROUTES.length <= 100);
  assert.equal(new Set(PUBLIC_WEBSITE_ROUTES).size,PUBLIC_WEBSITE_ROUTES.length);
});

test('legacy marketing GET and HEAD use a single HTTPS permanent redirect preserving path and exact query', async () => {
  for (const host of ['cws-planning.pages.dev','cws-planning.com','www.cws-planning.nl','www.cws-planning.com']) {
    for (const method of ['GET','HEAD']) {
      for (const route of ['/?lang=de&utm_source=nieuwsbrief&utm_campaign=cws%20planning',
        '/de/functies/projectplanning/?utm_medium=email&next=%2Fapp%2F',
        '/en/voor-wie/engineering/?test=a%2Bb&empty=', '/betalen/status/?order=fixture&lang=en',
        '/robots.txt', '/sitemap.xml']) {
        let nextCalled = false;
        const request = new Request('http://' + host + route,{method});
        const response = await onRequest({request,env,next:async()=>{nextCalled=true;return new Response('asset');}});
        assert.equal(response.status,308,host+route);
        assert.equal(response.headers.get('Location'),canonical+route);
        assert.equal(response.headers.get('Cache-Control'),'no-store');
        assert.equal(response.headers.get('X-Content-Type-Options'),'nosniff');
        assert.equal(response.body,null);
        assert.equal(nextCalled,false);
      }
    }
  }
});

test('canonical, preview, app, unknown and unverified hosts never redirect through website middleware', async () => {
  for (const host of ['www.cws-planning.com','r05-staging.cws-planning.pages.dev','abcd1234.cws-planning.pages.dev',
    'planning-cop.pages.dev','app.cws-planning.com','app.cws-planning.nl','cws-planning.nl',
    'other.cws-planning.com','www.cws-planning.com.evil.example','evil.example']) {
    let calls=0;
    const response = await onRequest({request:new Request('https://'+host+'/functies/'),env,
      next:async()=>{calls++;return new Response('canonical static body',{headers:{'Content-Type':'text/html'}});}});
    assert.equal(response.status,200,host);
    assert.equal(response.headers.get('Location'),null);
    assert.equal(await response.text(),'canonical static body');
    assert.equal(calls,1);
  }
  for (const CWS_PUBLIC_URL of [undefined,'https://r05-staging.cws-planning.pages.dev','https://www.cws-planning.nl','https://other.example']) {
    assert.equal(canonicalWebsiteRedirect(new Request('https://cws-planning.pages.dev/'),{CWS_PUBLIC_URL}),null);
  }
});

test('explicit legacy language queries resolve to static documents without changing account choices', () => {
  for (const language of ['nl','en','de']) for (const route of ['/','/demo/aanvragen/','/aanmelden/','/inloggen/','/betalen/status/','/voorwaarden/']) {
    const request=new Request(canonical+route+'?plan=jaar&lang='+language+'&sector=installateur&next=%2Fbeheer%2F%3Fstart%3D1');
    const response=canonicalWebsiteRedirect(request,env);
    assert.equal(response.status,308);
    const target=new URL(response.headers.get('Location'));
    assert.equal(target.pathname,language==='nl'?route:'/'+language+route);
    assert.deepEqual(Object.fromEntries(target.searchParams),{plan:'jaar',sector:'installateur',next:'/beheer/?start=1'});
    assert.equal(canonicalWebsiteRedirect(new Request(target),env),null,'Language routing is stable');
  }
  for (const url of [
    canonical+'/en/inloggen/?lang=xx', canonical+'/inloggen/?lang=en&lang=de',
    canonical+'/api/auth-methods?lang=en',canonical+'/robots.txt?lang=en',canonical+'/sitemap.xml?lang=de',
    'https://planning-cop.pages.dev/betalen/?plan=jaar&lang=en',
    'https://cws-planning-demo.pages.dev/?lang=de',
  ]) assert.equal(canonicalWebsiteRedirect(new Request(url),env),null,url);
  assert.equal(canonicalWebsiteRedirect(new Request(canonical+'/contact/?lang=en',{method:'POST'}),env),null);
});

test('callbacks, APIs, range assets and non-reading methods keep their original handler and origin', async () => {
  for (const method of ['GET','HEAD','POST','PUT','PATCH','DELETE','OPTIONS']) {
    const routes = [...PUBLIC_API_ROUTES,'/api/state','/api','/api/','/assets/website/product-demo.mp4','/app/','/beheer/'];
    if (!['GET','HEAD'].includes(method)) routes.push('/','/de/','/contact/','/demo/aanvragen/','/betalen/');
    for (const route of routes) {
      let seen;
      const request = new Request('https://cws-planning.pages.dev'+route+'?fixture=1',{method});
      const response = await onRequest({request,env,next:async()=>{seen=request;return new Response(null,{status:204});}});
      assert.equal(response.status,204,method+' '+route);
      assert.equal(response.headers.get('Location'),null);
      assert.equal(seen,request);
    }
  }
  for (const route of ['/api%2Fbilling%2Fwebhook','/%61pi/billing/webhook','/de/api/state']) {
    assert.equal(canonicalWebsiteRedirect(new Request('https://cws-planning.pages.dev'+route),env),null,route);
  }
});
