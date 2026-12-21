import {assertDemoConfigured, DEMO_SESSION_SECONDS, verifyDemoActivation} from '../../demo/functions/_demo_core.js';
import {httpError, responseHeaders} from './_shared.js';
import {readJsonBody} from './_validation.js';
import {sendInboxEmail} from './_mail.js';

async function confirmDemo(db, env, id, issuer, endsAt) {
  const lead = await db.prepare('SELECT email FROM cws_enquiries WHERE id=?').bind(id).first();
  if (!lead) return;
  const exactEnd = new Date(endsAt*1000).toISOString().slice(0,19).replace('T',' ')+' UTC';
  const delivery = await sendInboxEmail(env, {
    notificationId:'demo_activation:'+id, recipient:lead.email,
    subject:'Your CWS Planning demo is active',
    text:[
      'Your demo is ready. You can now explore the sample projects.',
      'Demo access ends on '+exactEnd+'.',
      'Open this link in the browser you used to start the demo. This does not start a subscription.',
      'Open demo: '+issuer+'/demo/aanvragen/?resume=1'
    ].join('\n\n')
  });
  await db.prepare("UPDATE cws_demo_activations SET mail_status=? WHERE enquiry_id=? AND mail_status='sending'")
    .bind(delivery.status,id).run();
}

export async function recordActivation(context) {
  const {request,env}=context, {issuer}=assertDemoConfigured(env);
  const forbidden=()=>httpError('Ongeldige demobevestiging.',403,'DEMO_ACTIVATION_INVALID');
  if (request.headers.has('Origin') || new URL(request.url).origin!==issuer) throw forbidden();
  const receipt=await readJsonBody(request,1024);
  if (!await verifyDemoActivation(env,receipt,Math.floor(Date.now()/1000))) throw forbidden();
  const {id,jti,started}=receipt, endsAt=started+DEMO_SESSION_SECONDS, db=env.DB;
  // Atomic claim. A signed receipt is useful only for the corresponding
  // request, within the grant window. No activation of historical rows.
  // Limit repeated requests sent to one address, independent of client IP.
  const claim=await db.prepare(`UPDATE cws_demo_activations SET activated_at=?,ends_at=?,
    mail_status=CASE WHEN EXISTS(
      SELECT 1 FROM cws_enquiries e JOIN cws_demo_activations a ON a.enquiry_id=e.id
      WHERE e.email=(SELECT email FROM cws_enquiries WHERE id=?) COLLATE NOCASE
        AND a.activated_at>? AND a.mail_status IN ('sending','sent')
    ) THEN 'suppressed' ELSE 'sending' END
    WHERE enquiry_id=? AND activated_at IS NULL AND EXISTS(
      SELECT 1 FROM cws_demo_requests r WHERE r.enquiry_id=? AND r.grant_jti=?
        AND r.grant_issued_at<=? AND r.grant_expires_at>?
    ) RETURNING mail_status`).bind(started,endsAt,id,started-3600,id,id,jti,started+30,started).first();
  if (!claim) {
    // A previously acknowledged receipt remains idempotent. Do not silently
    // acknowledge an unmatched request that is still awaiting activation.
    const prior=await db.prepare('SELECT activated_at FROM cws_demo_activations WHERE enquiry_id=?').bind(id).first();
    if (prior?.activated_at == null) {
      console.warn('Demo activation not matched.');
      return new Response(null,{status:409,headers:responseHeaders()});
    }
  }
  if (claim?.mail_status==='sending') {
    // Never retry an uncertain provider claim or disclose the recipient.
    const action=confirmDemo(db,env,id,issuer,endsAt).catch(()=>console.warn('Demo confirmation status unavailable.'));
    if (typeof context.waitUntil==='function') context.waitUntil(action);
    else await action;
  }
  return new Response(null,{status:204,headers:responseHeaders()});
}
