import {assertSameOrigin, errorResponse, httpError, json, optionsResponse} from '../_shared.js';
import {cleanString, normalizeEmail, readJsonBody} from '../_validation.js';
import {inboxNotificationStatement, scheduleInboxNotification} from '../_inbox.js';
import {recordActivation} from '../_demo_activation.js';
import {assertDemoConfigured, demoDigest, demoRequestDigest, DEMO_GRANT_SECONDS, DEMO_SESSION_SECONDS, isDemoRequestId, signDemoGrant} from '../../../demo/functions/_demo_core.js';

const PRIVACY_VERSION = 'cws-privacy-2026-12-03-v1';
function unavailable() {
  return httpError('De demoaanvraag kan tijdelijk niet worden verwerkt. Probeer het opnieuw.', 503, 'DEMO_UNAVAILABLE');
}
async function findRequest(db, requestKey) {
  return db.prepare('SELECT r.* FROM cws_demo_requests r JOIN cws_enquiries e ON e.id=r.enquiry_id WHERE r.request_key=?').bind(requestKey).first();
}
async function responseFor(row, payloadHash, db, env, now, status = 200, context = null) {
  if (row.payload_hash !== payloadHash) throw httpError('Deze aanvraag is al voor andere gegevens gebruikt. Verstuur een nieuwe demoaanvraag.', 409, 'DEMO_REQUEST_CONFLICT');
  if (row.created_at + DEMO_SESSION_SECONDS <= now) throw httpError('Deze demoaanvraag is verlopen. Verstuur een nieuwe aanvraag.', 409, 'DEMO_REQUEST_EXPIRED');
  if (row.grant_expires_at <= now) {
    // Concurrent retries converge on one current grant. A retry never invents
    // another contact record or trusts the request ID without its exact payload.
    await db.prepare('UPDATE cws_demo_requests SET grant_jti=?,grant_issued_at=?,grant_expires_at=? WHERE request_key=? AND grant_jti=? AND payload_hash=?')
      .bind(crypto.randomUUID(), now, now + DEMO_GRANT_SECONDS, row.request_key, row.grant_jti, payloadHash).run();
    row = await findRequest(db, row.request_key);
    if (!row || row.payload_hash !== payloadHash || row.grant_expires_at <= now) throw unavailable();
  }
  const grant = await signDemoGrant({id: row.enquiry_id, jti: row.grant_jti, issuedAt: row.grant_issued_at, expiresAt: row.grant_expires_at}, env);
  const {audience} = assertDemoConfigured(env);
  if (context) await scheduleInboxNotification(context,db,`demo:${row.enquiry_id}`);
  return json({ok: true, id: row.enquiry_id, handoffUrl: audience + '/start/#' + grant}, status, {'Referrer-Policy': 'no-referrer'});
}
export async function onRequestPost(context) {
  try {
    if (context.request.headers.get('X-CWS-Demo-Activation')==='1') return await recordActivation(context);
    assertSameOrigin(context.request, context.env || {});
    const body = await readJsonBody(context.request, 12000);
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw httpError('Ongeldige aanvraag.', 400, 'DEMO_REQUEST_INVALID');
    if (String(body.website || '').trim()) return json({ok: true, id: 'received'}, 202);
    assertDemoConfigured(context.env);
    const db = context.env?.DB;
    if (!db) throw unavailable();
    if (!isDemoRequestId(body.requestId)) throw httpError('De aanvraagreferentie is ongeldig. Vernieuw het formulier.', 400, 'DEMO_REQUEST_ID_INVALID');
    if (body.acceptPrivacy !== true) throw httpError('Bevestig dat je de privacyinformatie bij deze demoaanvraag hebt gelezen.', 400, 'DEMO_PRIVACY_REQUIRED');
    if (typeof body.name !== 'string' || typeof body.company !== 'string' || typeof body.email !== 'string' ||
        (body.message !== undefined && typeof body.message !== 'string')) throw httpError('Vul de aanvraagvelden in als tekst.', 400, 'DEMO_REQUEST_INVALID');
    const name = cleanString(body.name, {max: 120, field: 'Naam', allowEmpty: false});
    const company = cleanString(body.company, {max: 140, field: 'Bedrijf', allowEmpty: false});
    const email = normalizeEmail(body.email);
    const message = cleanString(body.message || '', {max: 2000, field: 'Toelichting'});
    const requestKey = await demoRequestDigest('id:' + body.requestId, context.env);
    const payloadHash = await demoRequestDigest(JSON.stringify({name, company, email, message, acceptPrivacy: true, privacyVersion: PRIVACY_VERSION}), context.env);
    const now = Math.floor(Date.now() / 1000);
    const existing = await findRequest(db, requestKey);
    if (existing) return await responseFor(existing, payloadHash, db, context.env, now, 200, context);
    const ip = context.request.headers.get('CF-Connecting-IP') || 'local';
    const bucket = await demoDigest('demo:' + Math.floor(now / 3600) + ':' + ip);
    const rate = await db.prepare(`INSERT INTO cws_enquiry_rate(bucket,count,expires_at) VALUES(?,1,?)
      ON CONFLICT(bucket) DO UPDATE SET count=count+1 WHERE count<8 RETURNING count`).bind(bucket, now + 7200).first();
    if (!rate) throw httpError('Er zijn meerdere aanvragen ontvangen. Probeer het later opnieuw.', 429, 'DEMO_RATE_LIMIT');
    const id = crypto.randomUUID();
    const jti = crypto.randomUUID();
    try {
      await db.batch([
        db.prepare('INSERT INTO cws_enquiries(id,name,company,email,interest,message) VALUES(?,?,?,?,?,?)')
          .bind(id, name, company, email, 'demo', message || 'Demo aangevraagd. De bezoeker kiest hierna een voorbeeldomgeving.'),
        inboxNotificationStatement(db,context.env||{},'demo',id),
        db.prepare('INSERT INTO cws_demo_requests(request_key,enquiry_id,payload_hash,grant_jti,grant_issued_at,grant_expires_at,privacy_version,created_at) VALUES(?,?,?,?,?,?,?,?)')
          .bind(requestKey, id, payloadHash, jti, now, now + DEMO_GRANT_SECONDS, PRIVACY_VERSION, now),
        db.prepare('INSERT INTO cws_demo_activations(enquiry_id) VALUES(?)').bind(id),
        db.prepare('DELETE FROM cws_enquiry_rate WHERE expires_at<?').bind(now),
      ]);
    } catch {
      // The transaction rolls back its enquiry on an idempotency race or failure.
      const raced = await findRequest(db, requestKey);
      if (raced) return await responseFor(raced, payloadHash, db, context.env, now, 200, context);
      throw unavailable();
    }
    const saved = await findRequest(db, requestKey);
    if (!saved) throw unavailable();
    return await responseFor(saved, payloadHash, db, context.env, now, 201, context);
  } catch (error) {
    // Database internals and submitted personal details never become API errors.
    return errorResponse(error?.status ? error : unavailable());
  }
}
export function onRequestOptions() { return optionsResponse('POST,OPTIONS'); }
export function onRequest() { return json({ok: false, error: 'Method not allowed.'}, 405, {Allow: 'POST,OPTIONS'}); }
