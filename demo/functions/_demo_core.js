// Shared, dependency-free demo grant protocol. This module contains no app auth,
// database access, customer data or provider credentials.
export const DEMO_GRANT_SECONDS = 5 * 60;
export const DEMO_SESSION_SECONDS = 7 * 24 * 60 * 60;
export const DEMO_COOKIE = '__Host-cws-demo';
export const DEMO_SECTORS = Object.freeze([
  Object.freeze({"id":"staalbouwer","name":"Staalbouwer"}),
  Object.freeze({"id":"aannemer","name":"Aannemer"}),
  Object.freeze({"id":"projectontwikkelaar","name":"Projectontwikkelaar"}),
  Object.freeze({"id":"installateur","name":"Installatiebedrijf"}),
  Object.freeze({"id":"machinebouwer","name":"Machinebouwer"}),
  Object.freeze({"id":"interieurbouwer","name":"Interieurbouwer"}),
  Object.freeze({"id":"prefab","name":"Prefab en houtskeletbouw"}),
  Object.freeze({"id":"dak-gevel","name":"Dak- en gevelbedrijf"}),
  Object.freeze({"id":"infra","name":"Infra en GWW"}),
  Object.freeze({"id":"engineering","name":"Engineering- en tekenbureau"}),
  Object.freeze({"id":"onderhoud","name":"Onderhoud en renovatie"}),
]);
const UUID = /^[a-f0-9]{8}-[a-f0-9]{4}-[1-5][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
const encoder = new TextEncoder();

export function demoError(message, status = 400, code = 'DEMO_INVALID') {
  return Object.assign(new Error(message), {status, code});
}
function origin(value) {
  try {
    const url = new URL(String(value || ''));
    const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
    if ((url.protocol !== 'https:' && !(local && url.protocol === 'http:')) ||
        url.username || url.password || url.search || url.hash || url.pathname !== '/') throw new Error('origin');
    return url.origin;
  } catch {
    throw demoError('De demo is tijdelijk niet beschikbaar.', 503, 'DEMO_UNAVAILABLE');
  }
}
export function demoOrigins(env = {}) {
  const issuer = origin(env.CWS_PUBLIC_URL);
  const audience = origin(env.CWS_DEMO_URL);
  if (issuer === audience) throw demoError('De demo is tijdelijk niet beschikbaar.', 503, 'DEMO_UNAVAILABLE');
  return {issuer, audience};
}
function secret(env) {
  const value = env?.CWS_DEMO_SIGNING_SECRET;
  if (typeof value !== 'string' || encoder.encode(value).length < 32 || value.length > 4096 || /[\r\n]/.test(value)) {
    throw demoError('De demo is tijdelijk niet beschikbaar.', 503, 'DEMO_UNAVAILABLE');
  }
  return value;
}
export function assertDemoConfigured(env) {
  secret(env);
  return demoOrigins(env);
}
export function base64url(bytes) {
  return btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function decode(value) {
  if (!/^[A-Za-z0-9_-]+$/.test(value) || value.length % 4 === 1) throw new Error('encoding');
  const bytes = Uint8Array.from(atob(value.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
  if (base64url(bytes) !== value) throw new Error('canonical encoding');
  return bytes;
}
async function key(env) {
  return crypto.subtle.importKey('raw', encoder.encode(secret(env)), {name: 'HMAC', hash: 'SHA-256'}, false, ['sign', 'verify']);
}
export async function demoDigest(value) {
  return base64url(await crypto.subtle.digest('SHA-256', encoder.encode(String(value))));
}
export async function demoRequestDigest(value, env) {
  // A domain-separated keyed digest prevents low-entropy enquiry details from
  // being recovered by guessing against the idempotency metadata alone.
  return base64url(await crypto.subtle.sign('HMAC', await key(env), encoder.encode('cws-demo-request-v1\0' + value)));
}
export async function signDemoGrant({id, jti, issuedAt, expiresAt}, env) {
  const {issuer, audience} = assertDemoConfigured(env);
  if (!UUID.test(id) || !UUID.test(jti) || !Number.isSafeInteger(issuedAt) || expiresAt !== issuedAt + DEMO_GRANT_SECONDS) {
    throw demoError('De demo is tijdelijk niet beschikbaar.', 503, 'DEMO_UNAVAILABLE');
  }
  const payload = {v: 1, iss: issuer, aud: audience, id, jti, iat: issuedAt, exp: expiresAt};
  const encoded = base64url(encoder.encode(JSON.stringify(payload)));
  const signature = await crypto.subtle.sign('HMAC', await key(env), encoder.encode(encoded));
  return encoded + '.' + base64url(signature);
}
export async function verifyDemoGrant(token, env, now = Math.floor(Date.now() / 1000)) {
  const {issuer, audience} = assertDemoConfigured(env);
  try {
    if (typeof token !== 'string' || token.length > 2048) throw new Error('token');
    const parts = token.split('.');
    if (parts.length !== 2) throw new Error('parts');
    const signature = decode(parts[1]);
    if (signature.length !== 32 || !await crypto.subtle.verify('HMAC', await key(env), signature, encoder.encode(parts[0]))) throw new Error('signature');
    const data = JSON.parse(new TextDecoder('utf-8', {fatal: true}).decode(decode(parts[0])));
    // A grant can be issued just before the .com release and redeemed just
    // after it. Accept that already signed .nl handoff only on the same
    // production demo. Signature, audience, one-use redemption and the exact
    // five-minute expiry remain mandatory. Preview has no issuer aliases.
    const compatibleIssuer = issuer === 'https://www.cws-planning.com' &&
      audience === 'https://cws-planning-demo.pages.dev' && data?.iss === 'https://www.cws-planning.nl';
    if (!data || Array.isArray(data) || Object.keys(data).sort().join(',') !== 'aud,exp,iat,id,iss,jti,v' ||
        data.v !== 1 || (data.iss !== issuer && !compatibleIssuer) || data.aud !== audience || !UUID.test(data.id) || !UUID.test(data.jti) ||
        !Number.isSafeInteger(data.iat) || data.iat < 0 || !Number.isSafeInteger(data.exp) ||
        data.exp !== data.iat + DEMO_GRANT_SECONDS || data.iat > now + 30 || data.exp <= now) throw new Error('claims');
    return data;
  } catch {
    throw demoError('Deze demolink is ongeldig of verlopen. Vraag de demo opnieuw aan.', 401, 'DEMO_GRANT_INVALID');
  }
}
export function newDemoToken() {
  return base64url(crypto.getRandomValues(new Uint8Array(32)));
}
export function isDemoSector(value) {
  return typeof value === 'string' && DEMO_SECTORS.some(sector => sector.id === value);
}
export function isDemoRequestId(value) {
  return typeof value === 'string' && UUID.test(value);
}

// An activation receipt reports a committed session. It authenticates neither
// a browser nor a user. No identity, cookie, grant or return URL crosses back.
function receiptData(env, id, jti, started) {
  const {issuer, audience} = assertDemoConfigured(env);
  if (!UUID.test(id) || !UUID.test(jti) || !Number.isSafeInteger(started)) throw demoError('Invalid receipt.', 403);
  return encoder.encode(JSON.stringify(['cws-demo-activation-v1', audience, issuer, id, jti, started]));
}
export async function demoActivationReceipt(env, grant, started) {
  const data = receiptData(env, grant.id, grant.jti, started);
  const proof = base64url(await crypto.subtle.sign('HMAC', await key(env), data));
  return {id:grant.id, jti:grant.jti, started, proof};
}
export async function verifyDemoActivation(env, body, now) {
  try {
    const {id,jti,started,proof} = body;
    if (Object.keys(body).sort().join(',') !== 'id,jti,proof,started' || typeof proof !== 'string' ||
        proof.length !== 43 || started < now-300 || started > now+30) return false;
    return await crypto.subtle.verify('HMAC', await key(env), decode(proof), receiptData(env,id,jti,started));
  } catch { return false; }
}
