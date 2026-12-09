import {sendRevisionEmail} from './_mail.js';

// A link is restricted to this frozen revision. Both the sender's current
// authority and the recipient's current full-project access must still hold.
export const revisionAvailable=`revoked_at IS NULL AND julianday(expires_at)>julianday('now')
  AND EXISTS(SELECT 1 FROM cws_companies c JOIN cws_memberships sender ON sender.company_id=c.id
    WHERE c.id=d.company_id AND c.status='active' AND sender.email=d.actor AND sender.active=1
      AND sender.role IN ('planner','admin') AND sender.access_scope='company'
      AND (c.billing_access_until IS NULL OR julianday(c.billing_access_until)>julianday('now'))
      AND (c.trial_enabled=0 OR c.billing_access_until IS NOT NULL OR
        (julianday(c.trial_starts_at)<=julianday('now') AND julianday(c.trial_ends_at)>julianday('now')))
      AND EXISTS(SELECT 1 FROM json_each(c.module_ids_json) WHERE value IN ('*','gantt')))
  AND EXISTS(SELECT 1 FROM cws_memberships reader WHERE reader.company_id=d.company_id
    AND reader.email=d.recipient AND reader.active=1 AND (reader.access_scope='company' OR EXISTS(
      SELECT 1 FROM cws_project_members g WHERE g.company_id=d.company_id AND g.email=d.recipient
      AND g.project_id=d.project_id AND g.scope_kind='project' AND g.active=1
      AND (g.expires_at IS NULL OR julianday(g.expires_at)>julianday('now')))))
  AND (d.company_id<>'internal' OR NOT EXISTS(SELECT 1 FROM app_users u
    WHERE lower(u.email) IN (lower(d.recipient),lower(d.actor)) AND u.active=0))`;

const retryMinutes = [5, 15, 60, 360, 1440];

function revisionMailLink(env, id) {
  try {
    const base = new URL(env.CWS_APP_URL);
    if (base.protocol !== 'https:' || base.username || base.password) return null;
    const url = new URL('/api/revision-deliveries', base.origin);
    url.searchParams.set('id', id);
    return url.href;
  } catch {
    return null;
  }
}

// A due timestamp marks unclaimed work. An attempted send without a known
// outcome has no due timestamp and cannot be claimed again, including after a crash.
export async function sendDueRevision(db, env, id, expectedAttempts = null) {
  const started = new Date().toISOString();
  const manual = expectedAttempts !== null;
  const eligible = manual
    ? "d.mail_status IN ('failed','not_configured') AND d.mail_attempts=?"
    : "d.mail_status IN ('sending','failed','not_configured') AND d.mail_next_attempt_at<=?";
  const row = await db.prepare(`UPDATE cws_revision_dispatch AS d
    SET mail_attempts=mail_attempts+1,mail_attempted_at=?,mail_next_attempt_at=NULL,
        mail_status='sending',mail_error_code=NULL
    WHERE d.id=? AND d.notify=1 AND ${eligible} AND ${revisionAvailable}
    RETURNING *`).bind(started,id,manual ? expectedAttempts : started).first();
  if (!row) return;

  const url = revisionMailLink(env, id);
  const result = url
    ? await sendRevisionEmail(env, row, url)
    : {status:'not_configured',id:null,code:'APP_URL_INVALID'};
  const rejected = result.status === 'failed' || result.status === 'not_configured';
  const retryDelay = rejected && retryMinutes[row.mail_attempts - 1];
  const next = retryDelay ? new Date(Date.parse(started) + retryDelay * 60000).toISOString() : null;
  await db.prepare(`UPDATE cws_revision_dispatch
    SET mail_status=?,provider_id=?,mail_next_attempt_at=?,mail_error_code=?
    WHERE id=? AND mail_attempts=? AND mail_status='sending' AND mail_next_attempt_at IS NULL`)
    .bind(result.status,result.id,next && next < row.expires_at ? next : null,
      result.code || (result.status === 'sending' ? 'ACCEPTANCE_UNCERTAIN' : null),id,row.mail_attempts).run();
}

export async function dispatchRevisionMail(db, env) {
  const due = await db.prepare(`SELECT d.id FROM cws_revision_dispatch d
    WHERE d.mail_next_attempt_at<=? AND d.notify=1 AND ${revisionAvailable}
    ORDER BY d.mail_next_attempt_at,d.id LIMIT 10`).bind(new Date().toISOString()).all();
  // Each durable claim stands on its own if a transport or DB reply is interrupted.
  for (const {id} of due.results) await sendDueRevision(db, env, id);
  return {checked:due.results.length};
}
