import { sendServiceEmail } from './_mail.js';
import { customerMailUrl } from './_mail_layout.js';
import contract from './product-mail.json' with {type:'json'};

// Events are created by D1 in the business transaction after explicit
// activation. Neither an HTTP endpoint nor a customer can submit mail content.
const retryable = "status IN('pending','failed','not_configured') AND attempts<4";
const changes = result => Number(result.meta?.changes ?? result.changes ?? 0);
const formatDate = date => new Intl.DateTimeFormat('en-GB',{
  dateStyle:'long', timeStyle:'short', timeZone:'UTC',
}).format(new Date(date))+' UTC';
// Preserve the environment of the queue. An invalid Worker configuration
// must never send a test user to the production app or an arbitrary host.
function serviceOrigin(raw) {
  try {
    const root=customerMailUrl(raw);
    if (root==='https://app.cws-planning.com/' || root==='https://r05-staging.planning-cop.pages.dev/') return root;
  } catch { /* Treat a missing or malformed origin as not configured. */ }
  return null;
}

function workspace(companyId,origin) {
  const url = new URL('/beheer/',origin);
  url.searchParams.set('tab','abonnement');
  url.searchParams.set('expectedCompany',companyId);
  return 'Open your company workspace: '+customerMailUrl(url.href);
}

function message(row,origin) {
  const [subject,intro] = contract.events[row.kind];
  const info = ['Workspace: '+row.company_name.replace(/[\x00-\x1f\x7f]/g,' ')];
  if (row.kind==='trial'||row.kind==='reminder') info.push('Trial ends: '+formatDate(row.trial_ends_at));
  if (row.kind==='subscription') info.push('Automatic renewal is active.');
  if (row.kind==='cancellation') info.push('Automatic renewal has stopped.');
  if (row.access_until) info.push('Paid period ends: '+formatDate(row.access_until));
  if (row.kind==='payment_failed') info.push('Sign in to check the latest payment status before trying again.');
  return {subject, text:[intro, info.join('\n'), row.kind==='permissions'
    ? 'Open planning: '+customerMailUrl(new URL('/app/',origin).href) : workspace(row.company_id,origin)].join('\n\n')};
}

async function deliver(db,env,id) {
  // A stale event is terminal. A competing scheduler can never clear a claim.
  const claim = crypto.randomUUID();
  const result = await db.prepare(`UPDATE cws_service_mail SET
    status=CASE WHEN EXISTS(SELECT 1 FROM cws_eligible_service_mail WHERE id=?) THEN 'sending' ELSE 'cancelled' END,
    claim_id=? WHERE id=? AND ${retryable} AND due_at<=strftime('%Y-%m-%dT%H:%M:%fZ','now')`)
    .bind(id,claim,id).run();
  if (!changes(result)) return 'skipped';
  const row = await db.prepare("SELECT * FROM cws_eligible_service_mail WHERE id=? AND claim_id=? AND status='sending'")
    .bind(id,claim).first();
  if (!row) {
    await db.prepare("UPDATE cws_service_mail SET status='cancelled' WHERE id=? AND claim_id=? AND status='sending'").bind(id,claim).run();
    return 'cancelled';
  }
  const origin = serviceOrigin(env?.CWS_APP_URL);
  const started = await db.prepare(`UPDATE cws_service_mail SET attempted_at=?,attempts=attempts+1
    WHERE id=? AND claim_id=? AND status='sending' AND EXISTS(SELECT 1 FROM cws_eligible_service_mail WHERE id=?)`)
    .bind(new Date().toISOString(),id,claim,id).run();
  if (!changes(started)) {
    await db.prepare("UPDATE cws_service_mail SET status='cancelled' WHERE id=? AND claim_id=? AND status='sending'").bind(id,claim).run();
    return 'cancelled';
  }
  const response = origin ? await sendServiceEmail(env,{...message(row,origin),id,recipient:row.recipient})
    : {status:'not_configured',code:'SERVICE_MAIL_URL_NOT_CONFIGURED'};
  // A transport timeout can mean the provider already accepted the email.
  // Never retry uncertain acceptance, hard rejection or suppression.
  const retry = ['E_RATE_LIMIT_EXCEEDED','E_DAILY_LIMIT_EXCEEDED'].includes(response.code)
    || response.status==='not_configured';
  const next = retry && row.attempts<3
    ? new Date(Date.now()+[5,30,120][row.attempts]*60000).toISOString() : null;
  await db.prepare(`UPDATE cws_service_mail SET status=?,provider_message_id=?,error_code=?,due_at=?
    WHERE id=? AND claim_id=? AND status='sending'`)
    .bind(response.status,response.id||null,response.code||(response.status==='sending'?'ACCEPTANCE_UNCERTAIN':null),
      next,id,claim).run();
  return response.status;
}

export async function dispatchServiceMail(db,env) {
  const due = await db.prepare(`SELECT id FROM cws_service_mail WHERE ${retryable}
    AND due_at<=strftime('%Y-%m-%dT%H:%M:%fZ','now') AND EXISTS(SELECT 1 FROM cws_service_mail_switch)
    ORDER BY due_at,id LIMIT 5`).all();
  const statuses = [];
  for (const {id} of due.results||[]) {
    try { statuses.push(await deliver(db,env,id)); }
    catch { statuses.push('unresolved'); } // Never release a possibly used claim.
  }
  return {checked:statuses.length,statuses};
}
