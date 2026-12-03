import assert from 'node:assert/strict';
import {cp, mkdtemp, readFile, rm} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import test from 'node:test';
import {ROOT, ENVIRONMENTS, parseReleaseToml, validateConfig} from '../../../scripts/build-release.mjs';
import {loginDestination} from '../../../functions/api/auth-methods.js';
import {runtimeBilling} from '../../../functions/api/_billing.js';
import {authenticateRequest} from '../../../functions/api/_auth.js';
import {reviewPageAssets} from '../../../scripts/review-deployment.mjs';
import {signDemoGrant, verifyDemoGrant} from '../../../demo/functions/_demo_core.js';

const PUBLIC = 'https://www.cws-planning.nl';
const APP = 'https://app.cws-planning.nl';
const DEMO = 'https://cws-planning-demo.pages.dev';
async function configs() {
  const result = {};
  for (const [target, file] of [['app','wrangler.toml'],['website','wrangler.website.toml'],['demo','wrangler.demo.toml']]) {
    const text = await readFile(path.join(ROOT, file), 'utf8');
    validateConfig(text, target);
    result[target] = parseReleaseToml(text);
  }
  return result;
}

test('production app, billing and demo issuer agree on custom domains while preview stays isolated', async () => {
  const all = await configs();
  assert.equal(ENVIRONMENTS.production.publicOrigin, PUBLIC);
  assert.equal(ENVIRONMENTS.production.appOrigin, APP);
  assert.equal(ENVIRONMENTS.production.demoOrigin, DEMO);
  for (const target of ['app','website','demo']) {
    for (const section of ['vars','env.production.vars']) {
      const env = all[target].sections[section];
      assert.equal(env.CWS_PUBLIC_URL, PUBLIC);
      assert.equal(env.CWS_DEMO_URL, DEMO);
      if (target !== 'demo') {
        assert.equal(env.ACCESS_AUD, ENVIRONMENTS.production.accessAudience);
        assert.equal(env.CWS_APP_URL, APP);
        assert.equal(loginDestination(new Request(PUBLIC + '/api/auth-methods?next=%2Fapp%2F'), env), APP + '/app/');
        const billing = runtimeBilling({...env, MOLLIE_API_KEY: 'live_fixtureOnlyNotARealCredential', CWS_BILLING_WEBHOOK_SECRET: 'test-only-webhook-secret-at-least-thirty-two-characters'});
        assert.equal(billing.publicOrigin, PUBLIC);
        assert.equal(billing.appOrigin, APP);
        assert.equal(billing.ready, false);
        assert.deepEqual(billing.reasons, ['LIVE_BILLING_NOT_ENABLED']);
      }
    }
    const preview = all[target].sections['env.preview.vars'];
    assert.equal(preview.CWS_PUBLIC_URL, 'https://r05-staging.cws-planning.pages.dev');
    assert.equal(preview.CWS_DEMO_URL, 'https://r05-staging.cws-planning-demo.pages.dev');
    if (target !== 'demo') {
      assert.equal(preview.CWS_APP_URL, 'https://r05-staging.planning-cop.pages.dev');
      assert.equal(preview.ACCESS_AUD, ENVIRONMENTS.preview.accessAudience);
      assert.notEqual(preview.ACCESS_AUD, all[target].sections['env.production.vars'].ACCESS_AUD);
    }
    assert.notEqual(all[target].arrays.d1_databases[0].database_id, all[target].arrays['env.preview.d1_databases'][0].database_id);
  }
});

test('production and preview accept their own signed Access identity and reject the other audience', async t => {
  const all = await configs();
  const environments = Object.fromEntries(['production','preview'].map(name => [name, all.app.sections[`env.${name}.vars`]]));
  const issuer = environments.production.ACCESS_TEAM_DOMAIN;
  assert.equal(environments.preview.ACCESS_TEAM_DOMAIN, issuer);
  const pair = await crypto.subtle.generateKey({name:'RSASSA-PKCS1-v1_5', modulusLength:2048,
    publicExponent:new Uint8Array([1,0,1]), hash:'SHA-256'}, true, ['sign','verify']);
  const key = {...await crypto.subtle.exportKey('jwk', pair.publicKey), kid:'domain-isolation-fixture', alg:'RS256', use:'sig'};
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url, issuer + '/cdn-cgi/access/certs');
    assert.equal(options.redirect, 'manual');
    return Response.json({keys:[key]});
  });
  const b64 = value => Buffer.from(JSON.stringify(value)).toString('base64url');
  for (const name of ['production','preview']) {
    const now = Math.floor(Date.now() / 1000), env = environments[name];
    const input = b64({alg:'RS256',kid:key.kid}) + '.' + b64({type:'app',iss:issuer,aud:[env.ACCESS_AUD],
      exp:now+300,nbf:now-5,iat:now-5,email:'customer@fixture.invalid',sub:'fixture-user'});
    const signature = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', pair.privateKey, new TextEncoder().encode(input));
    const request = new Request(ENVIRONMENTS[name].appOrigin + '/api/companies', {headers:{
      'Cf-Access-Jwt-Assertion':input + '.' + Buffer.from(signature).toString('base64url')}});
    assert.equal((await authenticateRequest(request, env)).email, 'customer@fixture.invalid');
    const other = environments[name === 'production' ? 'preview' : 'production'];
    await assert.rejects(authenticateRequest(request, other), error => error.status === 401 && error.code === 'ACCESS_AUDIENCE_INVALID');
  }
});

test('demo grants from the custom website validate on the unchanged demo host; stale issuer is rejected', async () => {
  const all = await configs();
  const fixture = {CWS_DEMO_SIGNING_SECRET: 'test-only-demo-signing-key-never-a-deployment-secret'};
  const website = {...all.website.sections['env.production.vars'], ...fixture};
  const demo = {...all.demo.sections['env.production.vars'], ...fixture};
  const now = Math.floor(Date.now() / 1000);
  const token = await signDemoGrant({id: crypto.randomUUID(), jti: crypto.randomUUID(), issuedAt: now, expiresAt: now + 300}, website);
  const verified = await verifyDemoGrant(token, demo, now);
  assert.equal(verified.iss, PUBLIC);
  assert.equal(verified.aud, DEMO);
  await assert.rejects(verifyDemoGrant(token, {...demo, CWS_PUBLIC_URL: 'https://cws-planning.pages.dev'}, now), error => error.code === 'DEMO_GRANT_INVALID');
});

test('generated production SEO uses www throughout; preview and private routes remain noindex', async t => {
  const temporary = await mkdtemp(path.join(os.tmpdir(), 'cws-domain-seo-'));
  t.after(() => rm(temporary, {recursive: true, force: true}));
  const website = path.join(temporary, 'website');
  await cp(path.join(ROOT, 'website'), website, {recursive: true, filter: source => path.relative(path.join(ROOT, 'website'), source).split(path.sep)[0] !== 'public'});
  const pages = JSON.parse(await readFile(path.join(website, 'pages.json'), 'utf8'));
  for (const environment of ['production','preview']) {
    const origins = ENVIRONMENTS[environment], production = environment === 'production';
    const result = spawnSync(process.execPath, [path.join(website, 'generate.mjs')], {
      cwd: temporary, encoding: 'utf8',
      env: {...process.env, CWS_PUBLIC_ORIGIN: origins.publicOrigin, CWS_APP_ORIGIN: origins.appOrigin,
        CWS_DEMO_URL: origins.demoOrigin, CWS_PUBLIC_INDEXING: String(production), CWS_VIDEO_UPLOAD_DATE: ''},
    });
    assert.equal(result.status, 0, result.stderr || result.stdout);
    const output = path.join(website, 'public');
    for (const page of pages) {
      const html = await readFile(path.join(output, page.file), 'utf8');
      reviewPageAssets(html);
      if (production && page.path === '/') {
        assert.throws(() => reviewPageAssets(html.replace('site.css?v=20261203-commercial', 'site.css?v=20261203-login')), /CSS/);
      }
      assert.ok(html.includes('<meta name="robots" content="' + (production && !page.private ? 'index,follow' : 'noindex,follow') + '">'));
      const canonical = [...html.matchAll(/<link rel="canonical" href="([^"]+)">/g)].map(match => match[1]);
      assert.deepEqual(canonical, page.private ? [] : [origins.publicOrigin + page.path]);
      const config = JSON.parse(html.match(/<script type="application\/json" id="cws-public-config">([^<]+)<\/script>/)[1]);
      assert.equal(config.publicOrigin, origins.publicOrigin);
      assert.equal(config.appOrigin, origins.appOrigin);
      assert.equal(config.demoOrigin, origins.demoOrigin);
      assert.equal(config.indexing, production);
    }
    const sitemap = await readFile(path.join(output, 'sitemap.xml'), 'utf8');
    assert.deepEqual([...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(match => match[1]), pages.filter(page => !page.private).map(page => origins.publicOrigin + page.path));
    const robots = await readFile(path.join(output, 'robots.txt'), 'utf8');
    assert.equal(robots, 'User-agent: *\nAllow: /\nDisallow: /api/\n' + (production ? `Sitemap: ${PUBLIC}/sitemap.xml\n` : ''));
  }
});

test('runtime diagnostics recognize the custom app without treating unknown hosts as production', async () => {
  const source = await readFile(path.join(ROOT, 'js/core/store.js'), 'utf8');
  for (const [host, expected] of [['app.cws-planning.nl','production'],['planning-cop.pages.dev','production'],['abcdef01.planning-cop.pages.dev','preview'],['127.0.0.1','local'],['unrelated.example','other']]) {
    const location = {hostname: host, origin: 'https://' + host, href: 'https://' + host + '/app/', protocol: 'https:', search: ''};
    const storage = {getItem: () => null, setItem() {}, removeItem() {}, key() {}, length: 0};
    const window = {location, CWS: {}, frames: [], addEventListener() {}};
    const document = {addEventListener() {}, querySelectorAll: () => []};
    const context = vm.createContext({window, location, document, localStorage: storage, sessionStorage: storage, console, URL, URLSearchParams, Date, Map, Set, Math, structuredClone, TextEncoder, TextDecoder, performance, setTimeout: () => 1, clearTimeout() {}});
    vm.runInContext(source, context);
    assert.equal(window.CWS.getRuntimeInfo().environment, expected, host);
    if (host === 'app.cws-planning.nl') {
      assert.equal(window.CWS.getRuntimeInfo().isPagesDev, false);
      assert.equal(window.CWS.boot.getDiagnostics().deploymentType, 'production-pages');
    }
  }
});
