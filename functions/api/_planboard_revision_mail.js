import {revisionMailContext} from './_revision_mail_context.js';
import { sendDueMail } from './_revision_mail_queue.js';
import {customerMailUrl} from './_mail_layout.js';

// SQLite checks entitlement and identity against the same snapshot used to read
// the document or create a grant. API preflight alone leaves a revocation race.
const authorizedSender = `s.active=1 AND s.role IN ('planner','admin') AND s.access_scope='company'
  AND c.status='active' AND (c.billing_access_until IS NULL OR julianday(c.billing_access_until)>julianday('now'))
  AND (c.trial_enabled=0 OR c.billing_access_until IS NOT NULL OR
    (julianday(c.trial_starts_at)<=julianday('now') AND julianday(c.trial_ends_at)>julianday('now')))
  AND EXISTS (SELECT 1 FROM json_each(c.module_ids_json) WHERE value IN ('*','planbord'))
  AND (c.id<>'internal' OR NOT EXISTS (SELECT 1 FROM app_users u WHERE u.email=s.email AND u.active=0))`;
export const currentActor = `WITH actor AS (SELECT c.id FROM cws_companies c JOIN cws_memberships s ON s.company_id=c.id
  WHERE c.id=? AND s.email=? AND ${authorizedSender})`;

export function enabledRecipient(company, email) {
  return `NOT EXISTS (SELECT 1 FROM cws_memberships m WHERE m.company_id=${company} AND m.email=${email} AND m.active=0)
    AND (${company}<>'internal' OR NOT EXISTS (SELECT 1 FROM app_users u WHERE u.email=${email} COLLATE NOCASE AND u.active=0))`;
}
export const available = `d.revoked_at IS NULL AND julianday(d.expires_at)>julianday('now')
  AND EXISTS (SELECT 1 FROM cws_companies c JOIN cws_memberships s ON s.company_id=c.id
    WHERE c.id=d.company_id AND s.email=d.actor AND ${authorizedSender})
  AND ${enabledRecipient('d.company_id','d.recipient')}`;

function planboardMailLink(env,id) {
  try {
    const base = new URL(env.CWS_APP_URL);
    if (base.protocol !== 'https:' || base.username || base.password) return null;
    // The private production Worker still uses the Pages project origin.
    if (base.origin === 'https://planning-cop.pages.dev') base.hostname = 'app.cws-planning.com';
    const url = new URL('/revisie/',base.origin);
    url.searchParams.set('kind','planboard');
    url.searchParams.set('id',id);
    return customerMailUrl(url.href);
  } catch { return null; }
}

const boardMail = {table:'cws_planboard_deliveries',available,link:planboardMailLink,context:(db,row)=>revisionMailContext(db,row,{board:true,available}),uncertainStatus:'uncertain'};

export async function dispatchPlanboardMail(db,env) {
  const now = new Date().toISOString();
  const due = await db.prepare(`SELECT id FROM cws_planboard_deliveries WHERE mail_next_attempt_at<=?
    ORDER BY mail_next_attempt_at,id LIMIT 10`).bind(now).all();
  for (const {id} of due.results) {
    // Drop a due entry whose grant expired or was withdrawn. The claim itself
    // also checks access in case it changes between these statements.
    await db.prepare(`UPDATE cws_planboard_deliveries AS d SET mail_status='cancelled',mail_next_attempt_at=NULL
      WHERE d.id=? AND d.mail_next_attempt_at<=? AND NOT (${available})`).bind(id,now).run();
    await sendDueMail(boardMail,db,env,id);
  }
  return {checked:due.results.length};
}
