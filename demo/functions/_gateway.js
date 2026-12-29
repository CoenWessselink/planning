import {assertDemoConfigured, demoDigest, demoError, DEMO_COOKIE, DEMO_SECTORS, DEMO_SESSION_SECONDS} from './_demo_core.js';

const SECURITY_HEADERS = Object.freeze({
  'Cache-Control': 'private, no-store',
  'X-Robots-Tag': 'noindex, nofollow, noarchive',
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'SAMEORIGIN',
  'Referrer-Policy': 'no-referrer',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=()',
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Resource-Policy': 'same-origin',
  'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
  'Content-Security-Policy': "default-src 'self'; base-uri 'self'; object-src 'none'; frame-ancestors 'self'; form-action 'self'; script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self'; frame-src 'self'; worker-src 'self' blob:; manifest-src 'self'",
});
export function secureDemoResponse(response) {
  const headers = new Headers(response.headers);
  for (const [name, value] of Object.entries(SECURITY_HEADERS)) headers.set(name, value);
  headers.delete('Access-Control-Allow-Origin');
  return new Response(response.body, {status: response.status, statusText: response.statusText, headers});
}
export function demoJson(body, status = 200, extra = {}) {
  return secureDemoResponse(new Response(JSON.stringify(body), {status, headers: {'Content-Type': 'application/json; charset=utf-8', ...extra}}));
}
export function demoErrorResponse(error) {
  return demoJson({ok: false, error: error?.status ? error.message : 'De demo is tijdelijk niet beschikbaar.', code: error?.code || 'DEMO_UNAVAILABLE'}, error?.status || 503);
}
export function assertDemoHost(context) {
  const origins = assertDemoConfigured(context.env);
  if (new URL(context.request.url).origin !== origins.audience) throw demoError('Deze demo is niet beschikbaar op dit adres.', 403, 'DEMO_HOST_INVALID');
  return origins;
}
export function assertDemoOrigin(context) {
  assertDemoHost(context);
  const origin = context.request.headers.get('Origin');
  if (origin !== new URL(context.request.url).origin) throw demoError('Dit verzoek is niet toegestaan.', 403, 'DEMO_ORIGIN_FORBIDDEN');
  if (!/^application\/json(?:\s*;|$)/i.test(context.request.headers.get('Content-Type') || '')) throw demoError('Gebruik een JSON-verzoek.', 415, 'DEMO_CONTENT_TYPE');
}
export async function readDemoJson(request, maxBytes = 4096) {
  if (Number(request.headers.get('Content-Length') || 0) > maxBytes) throw demoError('Het verzoek is te groot.', 413, 'DEMO_BODY_TOO_LARGE');
  const raw = await request.text();
  if (new TextEncoder().encode(raw).length > maxBytes) throw demoError('Het verzoek is te groot.', 413, 'DEMO_BODY_TOO_LARGE');
  try {
    const body = JSON.parse(raw);
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw new Error('object');
    return body;
  } catch { throw demoError('Ongeldig verzoek.', 400, 'DEMO_BODY_INVALID'); }
}
export function demoDatabase(context) {
  if (!context.env?.DEMO_DB) throw demoError('De demo is tijdelijk niet beschikbaar.', 503, 'DEMO_UNAVAILABLE');
  // Never fall back to DB or any production binding.
  return context.env.DEMO_DB;
}
function sessionToken(request) {
  const candidates = String(request.headers.get('Cookie') || '').split(';').map(value => value.trim()).filter(value => value.startsWith(DEMO_COOKIE + '='));
  if (candidates.length !== 1) return '';
  const value = candidates[0].slice(DEMO_COOKIE.length + 1);
  return /^[A-Za-z0-9_-]{43}$/.test(value) ? value : '';
}
export async function requireDemoSession(context) {
  assertDemoHost(context);
  const token = sessionToken(context.request);
  if (!token) throw demoError('Vraag eerst een demo aan om deze omgeving te openen.', 401, 'DEMO_SESSION_REQUIRED');
  const hash = await demoDigest(token);
  const row = await demoDatabase(context).prepare('SELECT id,enquiry_id,selected_sector,created_at,expires_at FROM demo_sessions WHERE token_hash=? AND expires_at>?')
    .bind(hash, Math.floor(Date.now() / 1000)).first();
  if (!row) throw demoError('Je demosessie is verlopen. Vraag de demo opnieuw aan.', 401, 'DEMO_SESSION_REQUIRED');
  return row;
}
export function demoSessionView(row) {
  return {id: row.id, selectedSector: row.selected_sector || null, expiresAt: new Date(row.expires_at * 1000).toISOString()};
}
export function demoSessionResponse(row, headers = {}) {
  return demoJson({ok: true, session: demoSessionView(row), sectors: DEMO_SECTORS}, 200, headers);
}
export function demoSessionCookie(token) {
  return `${DEMO_COOKIE}=${token}; Path=/; Max-Age=${DEMO_SESSION_SECONDS}; HttpOnly; Secure; SameSite=Lax`;
}
