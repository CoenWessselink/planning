import assert from "node:assert/strict";
import { createServer } from "node:http";
import test from "node:test";
import { authenticateRequest, isLocalRequest } from "../../../functions/api/_auth.js";
import { assertSameOrigin } from "../../../functions/api/_shared.js";

function b64url(value) {
  return Buffer.from(JSON.stringify(value)).toString("base64url");
}

test("lokale bypass werkt uitsluitend expliciet op een lokaal adres", async () => {
  const local = new Request("http://127.0.0.1/api/identity", { headers: { "X-CWS-Local-User-Email": "ADMIN@EXAMPLE.TEST" } });
  assert.equal(isLocalRequest(local), true);
  const identity = await authenticateRequest(local, { CWS_LOCAL_AUTH_BYPASS: "true" });
  assert.equal(identity.email, "admin@example.test");

  const remote = new Request("https://planning.example.test/api/identity", { headers: { "X-CWS-Local-User-Email": "admin@example.test" } });
  await assert.rejects(() => authenticateRequest(remote, { CWS_LOCAL_AUTH_BYPASS: "true" }), error => error?.code === "ACCESS_JWT_MISSING");
});

test("een Access e-mailheader zonder JWT wordt geweigerd", async () => {
  const request = new Request("https://planning.example.test/api/identity", {
    headers: { "CF-Access-Authenticated-User-Email": "admin@example.test" }
  });
  await assert.rejects(() => authenticateRequest(request, {}), error => error?.status === 401 && error?.code === "ACCESS_JWT_MISSING");
});

test("niet-RS256 of onvolledige JWT's worden vóór netwerkvalidatie geweigerd", async () => {
  const token = `${b64url({ alg: "none", kid: "x" })}.${b64url({ email: "admin@example.test" })}.x`;
  const request = new Request("https://planning.example.test/api/identity", { headers: { "Cf-Access-Jwt-Assertion": token } });
  await assert.rejects(
    () => authenticateRequest(request, { ACCESS_TEAM_DOMAIN: "team.cloudflareaccess.com", ACCESS_AUD: "aud" }),
    error => error?.code === "ACCESS_JWT_ALGORITHM"
  );
});

test("mutaties vereisen exact dezelfde origin", () => {
  const same = new Request("https://planning.example.test/api/state", { method: "PUT", headers: { Origin: "https://planning.example.test" } });
  assert.equal(assertSameOrigin(same), true);
  const cross = new Request("https://planning.example.test/api/state", { method: "PUT", headers: { Origin: "https://evil.example" } });
  assert.throws(() => assertSameOrigin(cross), error => error?.code === "ORIGIN_FORBIDDEN");
  const absent = new Request("https://planning.example.test/api/state", { method: "PUT" });
  assert.throws(() => assertSameOrigin(absent), error => error?.code === "ORIGIN_REQUIRED");
});

test("Access kan issuer en audience nooit uit een aangeleverd token vertrouwen", async () => {
  const token = `${b64url({ alg: "RS256", kid: "x" })}.${b64url({ iss: "https://other-team.cloudflareaccess.com", aud: ["aud"], email: "admin@example.test", exp: Math.floor(Date.now()/1000)+300 })}.x`;
  const request = new Request("https://planning.example.test/api/identity", { headers: { "Cf-Access-Jwt-Assertion": token } });
  await assert.rejects(
    () => authenticateRequest(request, { CWS_ACCESS_AUTO_DISCOVERY: "true" }),
    error => error?.code === "ACCESS_CONFIG_MISSING"
  );
});

const trustedIssuer = 'https://auth-r06-test.cloudflareaccess.com';
const env = { ACCESS_TEAM_DOMAIN: trustedIssuer, ACCESS_AUD: 'planning-app-audience' };
const keyPair = await crypto.subtle.generateKey({ name:'RSASSA-PKCS1-v1_5', modulusLength:2048, publicExponent:new Uint8Array([1,0,1]), hash:'SHA-256' }, true, ['sign','verify']);
const publicKey = { ...await crypto.subtle.exportKey('jwk', keyPair.publicKey), kid:'r06-auth-test', alg:'RS256', use:'sig' };
function claims(extra = {}) {
  const now = Math.floor(Date.now()/1000);
  return { type:'app', iss:trustedIssuer, aud:[env.ACCESS_AUD], exp:now+300, nbf:now-5, iat:now-5, email:'ADMIN@EXAMPLE.TEST', sub:'verified-user', ...extra };
}
async function signedRequest(extra = {}, headerExtra = {}, headers = {}) {
  const input = b64url({ alg:'RS256', kid:publicKey.kid, ...headerExtra }) + '.' + b64url(claims(extra));
  const signature = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', keyPair.privateKey, new TextEncoder().encode(input));
  return new Request('https://planning.example.test/api/identity', { headers:{ 'Cf-Access-Jwt-Assertion':input+'.'+Buffer.from(signature).toString('base64url'), ...headers } });
}

test('geldige RS256-appidentiteit gebruikt de vaste trustconfiguratie en accepteert meerdere IdPs', async t => {
  let fetches = 0;
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url, trustedIssuer+'/cdn-cgi/access/certs');
    assert.equal(options.redirect, 'manual');
    fetches++;
    return Response.json({ keys:[publicKey] });
  });
  for (const idp of ['google', 'google-apps', 'azureAD', 'onetimepin', 'passkeys']) {
    const identity = await authenticateRequest(await signedRequest({ idp }), env);
    assert.equal(identity.email, 'admin@example.test');
    assert.equal(identity.source, 'cloudflare-access-jwt');
  }
  assert.equal(fetches, 1, 'JWK cache hergebruikt de vertrouwde sleutel');
});

test('JWK redirects 301/302/303/307/308 worden zonder vervolgaanvraag of doorgestuurde identiteit geweigerd', async t => {
  const nativeFetch = globalThis.fetch;
  const requests = [], optionsSeen = [];
  const server = createServer((request, response) => {
    requests.push({ path:request.url, headers:request.headers });
    const url = new URL(request.url, 'http://localhost');
    const status = url.pathname === '/certs' ? Number(url.searchParams.get('status')) : 200;
    response.writeHead(status, { 'Content-Type':'application/json', Location:'/redirect-target' });
    response.end(JSON.stringify({ keys:[publicKey] }));
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise(resolve => { server.closeAllConnections(); server.close(resolve); }));
  const origin = `http://127.0.0.1:${server.address().port}`;
  let responseStatus = 301;
  t.mock.method(globalThis, 'fetch', (url, options) => {
    optionsSeen.push({ url, redirect:options.redirect });
    // Keep actual HTTP redirect handling; only the network destination is local.
    return nativeFetch(`${origin}/certs?status=${responseStatus}`, options);
  });
  for (const status of [301,302,303,307,308]) {
    responseStatus = status;
    const issuer = `https://redirect-${status}.cloudflareaccess.com`;
    const request = await signedRequest({ iss:issuer }, {}, {
      Cookie:'CF_Authorization=fixture-cookie', Authorization:'Bearer fixture-inbound-secret'
    });
    await assert.rejects(() => authenticateRequest(request, {...env,ACCESS_TEAM_DOMAIN:issuer}),
      error => error?.status === 503 && error?.code === 'ACCESS_JWKS_UNAVAILABLE');
    assert.equal(optionsSeen.at(-1).url, issuer+'/cdn-cgi/access/certs');
    // Outside the fetch mock so the verifier's catch cannot hide a failed assertion.
    assert.equal(optionsSeen.at(-1).redirect, 'manual');
  }
  assert.equal(requests.length, 5, 'geen redirectdoel of tweede certaanvraag benaderd');
  assert.ok(requests.every(request => request.path.startsWith('/certs?status=')));
  for (const {headers} of requests) {
    assert.equal(headers.authorization, undefined);
    assert.equal(headers.cookie, undefined);
    assert.equal(headers['cf-access-jwt-assertion'], undefined);
    assert.equal(headers['cf-access-authenticated-user-email'], undefined);
  }
});

test('juiste handtekening verleent geen toegang bij verkeerde issuer audience type of claimtijd', async t => {
  t.mock.method(globalThis, 'fetch', () => { throw new Error('Afgekeurde claims mogen geen netwerkverkeer starten'); });
  const cases = [
    [{ iss:'https://other-team.cloudflareaccess.com' }, 'ACCESS_ISSUER_INVALID'],
    [{ aud:['other-app'] }, 'ACCESS_AUDIENCE_INVALID'],
    [{ type:'org' }, 'ACCESS_TOKEN_TYPE_INVALID'],
    [{ exp:Math.floor(Date.now()/1000)-120 }, 'ACCESS_JWT_EXPIRED'],
    [{ exp:'9999999999' }, 'ACCESS_JWT_EXPIRED'],
    [{ nbf:'not-a-number' }, 'ACCESS_JWT_NOT_YET_VALID'],
    [{ iat:'not-a-number' }, 'ACCESS_JWT_IAT_INVALID'],
    [{ nbf:Math.floor(Date.now()/1000)+600 }, 'ACCESS_JWT_NOT_YET_VALID']
  ];
  for (const [extra, code] of cases) {
    await assert.rejects(() => signedRequest(extra).then(request => authenticateRequest(request, env)), error => error?.code === code, code);
  }
});

test('service-identiteiten, ontbrekende mail en afwijkende emailheaders worden geweigerd', async t => {
  t.mock.method(globalThis, 'fetch', async ()=>Response.json({keys:[publicKey]}));
  await assert.rejects(() => signedRequest({ email:undefined, sub:'admin@example.test' }).then(request=>authenticateRequest(request, env)), error=>error?.code==='ACCESS_EMAIL_MISSING');
  await assert.rejects(() => signedRequest({}, {}, {'CF-Access-Authenticated-User-Email':'other@example.test'}).then(request=>authenticateRequest(request, env)), error=>error?.code==='ACCESS_IDENTITY_MISMATCH');
});

test('gewijzigde payload met gekopieerde handtekening wordt geweigerd', async t => {
  t.mock.method(globalThis, 'fetch', async ()=>Response.json({keys:[publicKey]}));
  const request = await signedRequest();
  const [header,,signature] = request.headers.get('Cf-Access-Jwt-Assertion').split('.');
  const forged = new Request(request.url, {headers:{'Cf-Access-Jwt-Assertion':header+'.'+b64url(claims({email:'attacker@example.test'}))+'.'+signature}});
  await assert.rejects(()=>authenticateRequest(forged,env),error=>error?.code==='ACCESS_JWT_SIGNATURE');
});

test('onbekende kid ververst de vertrouwde JWK set en accepteert sleutelrotatie', async t => {
  let fetches = 0;
  const rotated = {...publicKey,kid:'rotated-r06-auth'};
  t.mock.method(globalThis, 'fetch', async url=>{
    assert.equal(url,trustedIssuer+'/cdn-cgi/access/certs'); fetches++;
    return Response.json({keys:[rotated]});
  });
  const identity = await authenticateRequest(await signedRequest({}, {kid:rotated.kid}),env);
  assert.equal(identity.email,'admin@example.test');
  assert.equal(fetches,1);
});

test('ongeldige trust-origin en externe .local-hosts krijgen geen lokale bypass', async () => {
  assert.equal(isLocalRequest(new Request('https://attacker.local/api/identity')),false);
  await assert.rejects(()=>signedRequest().then(request=>authenticateRequest(request,{...env,ACCESS_TEAM_DOMAIN:trustedIssuer+'/unexpected'})),error=>error?.code==='ACCESS_CONFIG_INVALID');
  await assert.rejects(()=>authenticateRequest(new Request('https://attacker.local/api/identity'),{CWS_LOCAL_AUTH_BYPASS:'true'}),error=>error?.code==='ACCESS_JWT_MISSING');
});

test('P10 session check returns only a bodyless answer for an authenticated Access user and the exact product origin', async t=>{
  const {onRequestGet}=await import('../../../functions/api/signin-status.js');
  const {onRequest}=await import('../../../functions/_middleware.js');
  t.mock.method(globalThis,'fetch',async()=>Response.json({keys:[publicKey]}));
  const app='https://planning-cop.pages.dev',site='https://www.cws-planning.com';
  const config={...env,CWS_APP_URL:app,CWS_PUBLIC_URL:site};
  const get=async(origin,base=app,extra={},custom='')=>{
    const token=await signedRequest(extra);
    const request=new Request(base+'/api/signin-status',{headers:{Origin:origin,
      'Cf-Access-Jwt-Assertion':custom||token.headers.get('Cf-Access-Jwt-Assertion')}});
    return onRequestGet({request,env:config});
  };
  for(const allowed of [site,'https://www.cws-planning.nl']){
    const ok=await get(allowed);
    assert.equal(ok.status,204);assert.equal(await ok.text(),'');
    assert.equal(ok.headers.get('Access-Control-Allow-Origin'),allowed);
    assert.equal(ok.headers.get('Access-Control-Allow-Credentials'),'true');
    assert.equal(ok.headers.get('Cache-Control'),'no-store');assert.equal(ok.headers.get('Set-Cookie'),null);
  }
  for(const response of [await get(site+'.example.test'),await get(site,site),await get(site,app,{exp:1}),await get(site,app,{},'invalid')]){
    assert.equal(response.status,403);assert.equal(response.headers.get('Access-Control-Allow-Origin'),null);
    assert.equal(await response.text(),'');
  }
  for(const href of [site+'/inloggen/',site+'/de/inloggen/',site+'/en/inloggen/',site+'/contact/',app+'/inloggen/',
    app+'/contact/',site+'/api/auth-methods',site+'/betalen/',site+'/demo/aanvragen/',site+'/beheer/']){
    const result=await onRequest({request:new Request(href),env:config,next:()=>new Response('page',{headers:{'Content-Type':'text/html'}})});
    const policy=result.headers.get('Content-Security-Policy');
    const login=href.startsWith(site)&&href.endsWith('/inloggen/');
    const marketing=href===site+'/contact/';
    const allowed=login ? ' '+app+'/api/signin-status' : marketing
      ? ' https://*.google-analytics.com https://*.analytics.google.com https://www.googletagmanager.com' : '';
    assert.deepEqual(policy.split(';').map(value=>value.trim()).filter(value=>value.startsWith('connect-src')),
      ["connect-src 'self'"+allowed], href);
    assert.equal(policy.includes('/api/signin-status'),login,href);
    assert.equal(policy.includes('googletagmanager.com'),marketing,href);
    assert.equal(policy.includes('google-analytics.com'),marketing,href);
  }
});
