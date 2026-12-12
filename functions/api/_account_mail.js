import {sendAccountEmail} from './_mail.js';
import {customerMailUrl} from './_mail_layout.js';
import contract from './product-mail.json' with {type:'json'};

const retryMinutes = [5, 15, 60, 360, 1440];
const databaseNow = "strftime('%Y-%m-%dT%H:%M:%fZ','now')";

// Claim or invalidate a due item atomically. A concurrent cron, membership
// change, resumed payment or paid conversion cannot rely on stale preflight.
const eligible = `EXISTS (
  SELECT 1 FROM cws_companies c JOIN cws_memberships m ON m.company_id=c.id
  WHERE c.id=d.company_id AND m.email=d.recipient AND c.status<>'archived' AND (
    (d.event='permissions'
      AND (m.last_seen_at IS NOT NULL OR EXISTS (
        SELECT 1 FROM cws_invitations i WHERE i.company_id=m.company_id AND i.email=m.email
          AND i.status='accepted' AND i.accepted_at IS NOT NULL)
        OR CASE WHEN json_valid(c.settings_json) THEN
          json_extract(c.settings_json,'$._welcomeEmail.recipient')=m.email END)
      AND NOT EXISTS (
      SELECT 1 FROM cws_account_mail newer WHERE newer.company_id=d.company_id
        AND newer.event='permissions' AND newer.recipient=d.recipient
        AND newer.source_id=d.source_id AND newer.id>d.id) AND (
      (d.source_id='' AND CAST(m.active AS TEXT)=d.expected)
      OR (m.active=1 AND EXISTS (SELECT 1 FROM cws_project_members p
        WHERE p.company_id=c.id AND p.email=m.email AND p.project_id=d.source_id
          AND CAST(p.active AS TEXT)=d.expected))))
    OR (m.active=1 AND m.role='admin' AND m.access_scope='company' AND (
      (d.event='reminder' AND c.status='active' AND c.trial_enabled=1 AND c.billing_access_until IS NULL
        AND c.trial_ends_at=d.expected AND julianday(c.trial_ends_at)>julianday('now')
        AND julianday(c.trial_ends_at)<=julianday('now','+3 days')
        AND NOT EXISTS (SELECT 1 FROM cws_billing_orders o WHERE o.company_id=c.id AND o.mode='live'
          AND o.paid_at IS NOT NULL AND o.paid_at>=c.trial_starts_at))
      OR (d.event='payment_failed' AND EXISTS (SELECT 1 FROM cws_billing_orders o
        WHERE o.company_id=c.id AND o.mode='live' AND o.id=d.source_id AND o.payment_id=d.expected
          AND o.status='failed' AND o.paid_at IS NULL AND o.created_by=m.email
          AND (o.sequence_type<>'recurring' OR EXISTS (
            SELECT 1 FROM cws_billing_subscriptions s WHERE s.company_id=c.id AND s.mode='live'
              AND s.provider_subscription_id=o.provider_subscription_id AND s.status='past_due'))))
      OR (d.event IN ('subscription','cancellation') AND EXISTS (
        SELECT 1 FROM cws_billing_subscriptions s WHERE s.company_id=c.id AND s.mode='live'
          AND s.id=d.source_id AND s.status=d.expected
          AND (d.event='cancellation' OR s.canceled_at IS NULL)))
    ))
  ))`;

function content(row, env) {
  const base = new URL(customerMailUrl(env.CWS_APP_URL));
  if (base.origin!=='https://app.cws-planning.com' || base.username || base.password ||
      base.pathname!=='/' || base.search || base.hash) throw new Error('APP_URL_INVALID');
  const [subject,intro] = contract.events[row.event];
  const lines = [intro];
  if (row.event==='permissions') {
    lines.push((row.source_id?'Project':'Company') + (row.expected==='1'
      ? ' permissions have been updated. Sign in to check your current access.'
      : ' access has been withdrawn. Contact your administrator if this was unexpected.'));
    base.pathname='/beheer/';
    base.searchParams.set('tab','bedrijven');
  } else {
    if (row.event==='reminder') lines.push('Your CWS Planning trial ends on '+new Date(row.expected).toUTCString()+'.');
    if (row.event==='subscription') lines.push('Automatic renewal is active.');
    if (row.event==='cancellation') lines.push('Automatic renewal has stopped. Check the end date of your current access in your workspace.');
    base.pathname='/beheer/';
    base.searchParams.set('tab','abonnement');
  }
  lines.push('Open your company workspace: '+base.href);
  return {subject,text:lines.join('\n\n')};
}

async function claimAndSend(db, env, id) {
  const row=await db.prepare(`WITH approved AS MATERIALIZED
      (SELECT id FROM cws_account_mail d WHERE d.id=? AND ${eligible})
    UPDATE cws_account_mail SET
      status=CASE WHEN id IN approved THEN 'sending' ELSE 'cancelled' END,
      attempts=attempts+(id IN approved),
      attempted_at=CASE WHEN id IN approved THEN ${databaseNow} ELSE attempted_at END,
      next_attempt_at=NULL,last_error_code=NULL
    WHERE id=? AND next_attempt_at<=${databaseNow} AND status IN ('queued','failed','not_configured')
    RETURNING *`).bind(id,id).first();
  if (!row || row.status!=='sending') return;
  let message;
  try { message=content(row,env); } catch { /* No provider request started. */ }
  const result=message
    ? await sendAccountEmail(env, {id:row.message_key, recipient:row.recipient, ...message})
    : {status:'not_configured',code:'APP_URL_INVALID'};
  const status=result.status==='sending'?'uncertain':result.status;
  const rejected=status==='failed'||status==='not_configured';
  const delay=rejected && retryMinutes[row.attempts-1];
  const next=delay ? new Date(Date.parse(row.attempted_at)+delay*60000).toISOString() : null;
  const code=result.code||(status==='uncertain'?'ACCEPTANCE_UNCERTAIN':null);
  await db.prepare(`UPDATE cws_account_mail SET status=?,last_error_code=?,next_attempt_at=?
    WHERE message_key=? AND attempts=? AND status='sending' AND next_attempt_at IS NULL`)
    .bind(status,code,next,row.message_key,row.attempts).run();
}

export async function dispatchAccountMail(db,env) {
  const {results}=await db.prepare(`SELECT id FROM cws_account_mail
    WHERE next_attempt_at<=${databaseNow} ORDER BY next_attempt_at,id LIMIT 10`).all();
  for (const {id} of results) await claimAndSend(db,env,id);
  return {checked:results.length};
}
