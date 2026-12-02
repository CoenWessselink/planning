import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';
import workerd from 'workerd';

const root = new URL('../../../', import.meta.url);
const compatibilityDate = '2026-08-12';
const audience = 'synthetic-workerd-auth-audience';
const issuer = name => `https://${name}-runtime-test.cloudflareaccess.com`;
const b64 = value => Buffer.from(JSON.stringify(value)).toString('base64url');

// Test the production module inside workerd, not a Node fetch replacement.
// The only socket is loopback. All outbound fetches go to a fixture Worker;
// the explicit empty internet allowlist also denies any accidental egress.
async function startRuntime(t, directory) {
  const child = spawn(workerd.default, ['serve', '--control-fd=1', path.join(directory, 'config.capnp')], {
    cwd: directory, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe']
  });
  let stderr = '', stdout = '', stopped = false;
  const closed = new Promise(resolve => child.once('close', () => { stopped = true; resolve(); }));
  child.stderr.setEncoding('utf8').on('data', chunk => { stderr = (stderr + chunk).slice(-6000); });
  t.after(async () => {
    if (!stopped) {
      child.kill();
      await Promise.race([closed, delay(3000, undefined, { ref: false })]);
      if (!stopped) { child.kill('SIGKILL'); await closed; }
    }
  });
  return await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`workerd did not become ready: ${stderr}`)), 10_000);
    const fail = error => { clearTimeout(timer); reject(error); };
    child.once('error', fail);
    child.once('exit', code => fail(new Error(`workerd exited (${code}) before readiness: ${stderr}`)));
    child.stdout.setEncoding('utf8').on('data', chunk => {
      stdout += chunk;
      for (;;) {
        const end = stdout.indexOf('\n');
        if (end < 0) break;
        const line = stdout.slice(0, end); stdout = stdout.slice(end + 1);
        let event;
        try { event = JSON.parse(line); } catch { continue; }
        if (event.event === 'listen' && event.socket === 'http' && Number.isInteger(event.port)) {
          clearTimeout(timer);
          resolve(`http://127.0.0.1:${event.port}`);
        }
      }
    });
  });
}

test('Cloudflare Access works in the pinned Workers runtime and rejects redirects without egress', { timeout: 30_000 }, async t => {
  for (const filename of ['wrangler.toml', 'wrangler.website.toml']) {
    const config = await readFile(new URL(filename, root), 'utf8');
    assert.equal(/^compatibility_date\s*=\s*"([^"]+)"/m.exec(config)?.[1], compatibilityDate,
      'Update the runtime proof when the deployment compatibility date changes');
    assert.doesNotMatch(config, /^compatibility_flags\s*=/m,
      'Runtime fixtures must mirror any new deployment compatibility flags');
  }
  assert.ok(workerd.compatibilityDate >= compatibilityDate, 'The installed runtime must support the deployed date');

  const auth = await readFile(new URL('functions/api/_auth.js', root), 'utf8');
  assert.equal((auth.match(/redirect:\s*["']manual["']/g) || []).length, 1);
  // Recreate only the incident's single-option regression in a temporary copy.
  // Neither the checked-out module nor a production file is changed.
  const legacyAuth = auth.replace(/redirect:\s*["']manual["']/, 'redirect: "error"');
  const keyPair = await crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048,
    publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify']);
  const publicKey = { ...await crypto.subtle.exportKey('jwk', keyPair.publicKey), kid: 'runtime-fixture-key', alg: 'RS256', use: 'sig' };
  async function token(name) {
    const now = Math.floor(Date.now() / 1000);
    const input = b64({ alg: 'RS256', kid: publicKey.kid }) + '.' + b64({
      type: 'app', iss: issuer(name), aud: [audience], iat: now - 5, nbf: now - 5, exp: now + 300,
      email: 'runtime-fixture@example.test', sub: 'synthetic-runtime-user'
    });
    const signature = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', keyPair.privateKey, new TextEncoder().encode(input));
    return input + '.' + Buffer.from(signature).toString('base64url');
  }

  const directory = await mkdtemp(path.join(os.tmpdir(), 'cws-auth-workerd-'));
  // after hooks run in registration order: stop the process before removing files.
  let origin;
  try {
    await Promise.all([
      writeFile(path.join(directory, 'auth.js'), auth),
      writeFile(path.join(directory, 'legacy-auth.js'), legacyAuth),
      writeFile(path.join(directory, 'entry.js'), `
import { authenticateRequest } from './auth.js';
import { authenticateRequest as legacyAuthenticate } from './legacy-auth.js';
export default { async fetch(request, env) {
  const name = new URL(request.url).pathname.slice(1);
  if (name === 'stats') return env.FIXTURE.fetch('https://stats.invalid/');
  const issuer = 'https://' + name + '-runtime-test.cloudflareaccess.com';
  if (name === 'raw-legacy') {
    try { await fetch(issuer + '/cdn-cgi/access/certs', { redirect: 'error' }); return Response.json({ accepted: true }); }
    catch (error) { return Response.json({ name: error.name, message: error.message }); }
  }
  try {
    const identity = await (name === 'legacy' ? legacyAuthenticate : authenticateRequest)(request, {
      ACCESS_TEAM_DOMAIN: issuer, ACCESS_AUD: ${JSON.stringify(audience)}, CWS_LOCAL_AUTH_BYPASS: 'false'
    });
    return Response.json({ email: identity.email, source: identity.source });
  } catch (error) { return Response.json({ code: error.code }, { status: error.status || 500 }); }
} };
`),
      writeFile(path.join(directory, 'fixture.js'), `
const counts = {};
export default { async fetch(request) {
  const url = new URL(request.url);
  if (url.hostname === 'stats.invalid') return Response.json(counts);
  const key = url.hostname + url.pathname;
  counts[key] = (counts[key] || 0) + 1;
  if (url.pathname !== '/cdn-cgi/access/certs' || request.method !== 'GET' ||
      request.headers.has('Cf-Access-Jwt-Assertion') || request.headers.has('Cookie')) return new Response(null, { status: 400 });
  const redirect = /^redirect-(301|302|303|307|308)-runtime-test\\.cloudflareaccess\\.com$/.exec(url.hostname);
  if (redirect) return new Response(null, { status: Number(redirect[1]),
    headers: { Location: 'https://redirect-target-runtime-test.cloudflareaccess.com/cdn-cgi/access/certs' } });
  return Response.json({ keys: [${JSON.stringify(publicKey)}] });
} };
`),
      writeFile(path.join(directory, 'config.capnp'), `using Workerd = import "/workerd/workerd.capnp";
const config :Workerd.Config = (
  services = [
    (name = "main", worker = (
      compatibilityDate = "${compatibilityDate}",
      modules = [(name = "entry.js", esModule = embed "entry.js"),
                 (name = "auth.js", esModule = embed "auth.js"),
                 (name = "legacy-auth.js", esModule = embed "legacy-auth.js")],
      globalOutbound = "fixture", bindings = [(name = "FIXTURE", service = "fixture")]
    )),
    (name = "fixture", worker = (compatibilityDate = "${compatibilityDate}",
      modules = [(name = "fixture.js", esModule = embed "fixture.js")])),
    (name = "internet", network = (allow = []))
  ],
  sockets = [(name = "http", address = "127.0.0.1:0", http = (), service = "main")]
);
`)
    ]);
    origin = await startRuntime(t, directory);
  } catch (error) {
    t.after(() => rm(directory, { recursive: true, force: true }));
    throw error;
  }
  t.after(() => rm(directory, { recursive: true, force: true }));
  const get = async (name, jwt) => {
    const response = await fetch(origin + '/' + name, { redirect: 'error', signal: AbortSignal.timeout(5000),
      headers: jwt ? { 'Cf-Access-Jwt-Assertion': jwt } : {} });
    return { status: response.status, body: await response.json() };
  };
  const countKey = name => new URL(issuer(name)).hostname + '/cdn-cgi/access/certs';

  await t.test('incident reproduction: error mode throws before the certificate request', async () => {
    const raw = await get('raw-legacy');
    assert.equal(raw.body.name, 'TypeError');
    assert.match(raw.body.message, /redirect/i);
    assert.deepEqual(await get('legacy', await token('legacy')), { status: 503, body: { code: 'ACCESS_JWKS_UNAVAILABLE' } });
    assert.deepEqual((await get('stats')).body, {}, 'Unsupported mode must fail before any outbound request');
    t.diagnostic(`workerd ${workerd.version}, compatibility ${compatibilityDate}: ${raw.body.message}`);
  });

  await t.test('actual production module verifies RS256 in workerd, without local bypass', async () => {
    assert.deepEqual(await get('success'), { status: 401, body: { code: 'ACCESS_JWT_MISSING' } });
    const jwt = await token('success');
    assert.deepEqual(await get('success', jwt), { status: 200,
      body: { email: 'runtime-fixture@example.test', source: 'cloudflare-access-jwt' } });
    const [header, payload, signature] = jwt.split('.');
    const changed = { ...JSON.parse(Buffer.from(payload, 'base64url')), email: 'forged@example.test' };
    assert.deepEqual(await get('success', header + '.' + b64(changed) + '.' + signature),
      { status: 401, body: { code: 'ACCESS_JWT_SIGNATURE' } });
    assert.equal((await get('stats')).body[countKey('success')], 1, 'Verified keys are cached; signature verification remains enforced');
  });

  await t.test('all redirect statuses fail closed and never reach their target', async () => {
    for (const status of [301, 302, 303, 307, 308]) {
      const name = 'redirect-' + status;
      assert.deepEqual(await get(name, await token(name)), { status: 503, body: { code: 'ACCESS_JWKS_UNAVAILABLE' } });
    }
    const counts = (await get('stats')).body;
    assert.deepEqual(counts, Object.fromEntries(['success', ...[301, 302, 303, 307, 308].map(status => 'redirect-' + status)]
      .map(name => [countKey(name), 1])));
  });
});
