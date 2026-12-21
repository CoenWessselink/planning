import {demoActivationReceipt, demoDigest, demoOrigins, demoError, DEMO_SESSION_SECONDS, newDemoToken, verifyDemoGrant} from '../../_demo_core.js';
import {assertDemoOrigin, demoDatabase, demoErrorResponse, demoJson, demoSessionCookie, demoSessionResponse, readDemoJson} from '../../_gateway.js';

// The receipt goes only to the configured website. It cannot grant access or
// alter the committed session. A lost acknowledgement can be retried safely.
async function reportActivation(env, grant, started) {
  const {issuer} = demoOrigins(env);
  const body = JSON.stringify(await demoActivationReceipt(env, grant, started));
  // Workers on the pinned compatibility date reject redirect: 'error' before
  // sending the request. Handle all 3xx replies here, never forward a receipt.
  let failure='transport';
  for (let attempt=0; attempt<2; attempt++) {
    try {
      const result = await fetch(issuer+'/api/demo/request', {
        method:'POST', redirect:'manual', signal:AbortSignal.timeout(6000),
        headers:{'Content-Type':'application/json','X-CWS-Demo-Activation':'1'}, body
      });
      if (result.status===204) return;
      failure='status-'+result.status;
      if (result.status<500) break;
    } catch { failure='transport'; }
  }
  console.warn('Demo activation receipt unavailable.',failure);
}

export async function onRequestPost(context) {
  try {
    assertDemoOrigin(context);
    const body = await readDemoJson(context.request);
    const now = Math.floor(Date.now() / 1000);
    const grant = await verifyDemoGrant(body.grant, context.env, now);
    const db = demoDatabase(context);
    const token = newDemoToken();
    const row = {id: crypto.randomUUID(), enquiry_id: grant.id, selected_sector: null, created_at: now, expires_at: now + DEMO_SESSION_SECONDS};
    try {
      await db.batch([
        db.prepare('INSERT INTO demo_used_grants(jti,enquiry_id,expires_at,used_at) VALUES(?,?,?,?)').bind(grant.jti, grant.id, grant.exp, now),
        db.prepare('INSERT INTO demo_sessions(id,token_hash,enquiry_id,selected_sector,created_at,expires_at,updated_at) VALUES(?,?,?,NULL,?,?,?)')
          .bind(row.id, await demoDigest(token), grant.id, now, row.expires_at, now),
        db.prepare('DELETE FROM demo_used_grants WHERE expires_at<?').bind(now),
        db.prepare('DELETE FROM demo_sessions WHERE expires_at<=?').bind(now),
      ]);
    } catch {
      if (await db.prepare('SELECT jti FROM demo_used_grants WHERE jti=?').bind(grant.jti).first()) {
        throw demoError('Deze demolink is al gebruikt. Open je bestaande demosessie of vraag de demo opnieuw aan.', 409, 'DEMO_GRANT_USED');
      }
      throw demoError('De demo kan tijdelijk niet worden geopend. Probeer het opnieuw.', 503, 'DEMO_UNAVAILABLE');
    }
    if (typeof context.waitUntil==='function') {
      context.waitUntil(reportActivation(context.env, grant, row.created_at).catch(()=>console.warn('Demo activation receipt unavailable.')));
    }
    return demoSessionResponse(row, {'Set-Cookie': demoSessionCookie(token)});
  } catch (error) { return demoErrorResponse(error); }
}
export function onRequest() { return demoJson({ok: false, error: 'Method not allowed.'}, 405, {Allow: 'POST'}); }
