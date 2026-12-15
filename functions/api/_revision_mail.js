import {sendDueMail} from './_revision_mail_queue.js';
import {customerMailUrl} from './_mail_layout.js';

// A link is restricted to this frozen revision. Both the sender's current
// authority and the recipient's current full-project access must still hold.
export const revisionAvailable=`revoked_at IS NULL AND julianday(expires_at)>julianday('now')
  AND EXISTS(SELECT 1 FROM cws_companies c JOIN cws_memberships sender ON sender.company_id=c.id
    WHERE c.id=d.company_id AND c.status='active' AND sender.email=d.actor AND sender.active=1
      AND sender.role IN ('planner','admin') AND sender.access_scope='company'
      AND (sender.role='admin' OR coalesce(json_extract(sender.module_rights_json,'$.gantt'),'edit')<>'none')
      AND (c.billing_access_until IS NULL OR julianday(c.billing_access_until)>julianday('now'))
      AND (c.trial_enabled=0 OR c.billing_access_until IS NOT NULL OR
        (julianday(c.trial_starts_at)<=julianday('now') AND julianday(c.trial_ends_at)>julianday('now')))
      AND EXISTS(SELECT 1 FROM json_each(c.module_ids_json) WHERE value IN ('*','gantt')))
  AND EXISTS(SELECT 1 FROM cws_memberships reader WHERE reader.company_id=d.company_id
    AND reader.email=d.recipient AND reader.active=1 AND (reader.role='admin' OR coalesce(json_extract(reader.module_rights_json,'$.gantt'),'edit')<>'none') AND (reader.access_scope='company' OR EXISTS(
      SELECT 1 FROM cws_project_members g WHERE g.company_id=d.company_id AND g.email=d.recipient
      AND g.project_id=d.project_id AND g.scope_kind='project' AND g.active=1
      AND (g.expires_at IS NULL OR julianday(g.expires_at)>julianday('now')))))
  AND (d.company_id<>'internal' OR NOT EXISTS(SELECT 1 FROM app_users u
    WHERE lower(u.email) IN (lower(d.recipient),lower(d.actor)) AND u.active=0))`;

export function revisionReaderUrl(origin, id) {
  const url = new URL('/revisie/', origin);
  url.searchParams.set('id', id);
  return customerMailUrl(url.href);
}

function revisionMailLink(env, id) {
  try {
    const base = new URL(env.CWS_APP_URL);
    if (base.protocol !== 'https:' || base.username || base.password) return null;
    return revisionReaderUrl(base.origin, id);
  } catch {
    return null;
  }
}

const ganttMail = {table:'cws_revision_dispatch', available:revisionAvailable, link:revisionMailLink, uncertainStatus:'sending'};
export async function sendDueRevision(db, env, id, expectedAttempts = null) {
  return sendDueMail(ganttMail, db, env, id, expectedAttempts);
}

export async function dispatchRevisionMail(db, env) {
  const due = await db.prepare(`SELECT d.id FROM cws_revision_dispatch d
    WHERE d.mail_next_attempt_at<=? AND d.notify=1 AND ${revisionAvailable}
    ORDER BY d.mail_next_attempt_at,d.id LIMIT 10`).bind(new Date().toISOString()).all();
  // Each durable claim stands on its own if a transport or DB reply is interrupted.
  for (const {id} of due.results) await sendDueRevision(db, env, id);
  return {checked:due.results.length};
}
