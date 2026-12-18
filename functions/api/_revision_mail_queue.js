import {sendRevisionEmail} from './_mail.js';

const retryMinutes = [5, 15, 60, 360, 1440];

// A due timestamp marks unclaimed work. An attempted send without a known
// outcome has no due timestamp and cannot be claimed again, including after a crash.
export async function sendDueMail(queue, db, env, id, expectedAttempts = null) {
  const started = new Date().toISOString();
  const manual = expectedAttempts !== null;
  const eligible = manual
    ? "d.mail_status IN ('failed','not_configured') AND d.mail_attempts=?"
    : "d.mail_status IN ('queued','sending','failed','not_configured') AND d.mail_next_attempt_at<=?";
  const row = await db.prepare(`UPDATE ${queue.table} AS d
    SET mail_attempts=mail_attempts+1,mail_attempted_at=?,mail_next_attempt_at=NULL,
        mail_status='sending',mail_error_code=NULL
    WHERE d.id=? AND d.notify=1 AND ${eligible} AND ${queue.available}
    RETURNING *`).bind(started,id,manual ? expectedAttempts : started).first();
  if (!row) return;

  const url = queue.link(env, id);
  let result;
  if(!url)result={status:'not_configured',id:null,code:'APP_URL_INVALID'};
  else {
    let context={},ready=true;
    if(queue.context)try{context=await queue.context(db,row);ready=!!context;}catch{ready=false;}
    // A failed context lookup happened before the provider. It is safe to retry
    // this known failure; an uncertain transport outcome remains held below.
    result=ready?await sendRevisionEmail(env,{...row,mailContext:context},url):
      {status:'failed',id:null,code:'MAIL_CONTEXT_UNAVAILABLE'};
  }
  const rejected = result.status === 'failed' || result.status === 'not_configured';
  const retryDelay = rejected && retryMinutes[row.mail_attempts - 1];
  const next = retryDelay ? new Date(Date.parse(started) + retryDelay * 60000).toISOString() : null;
  await db.prepare(`UPDATE ${queue.table}
    SET mail_status=?,provider_id=?,mail_next_attempt_at=CASE WHEN revoked_at IS NULL THEN ? END,mail_error_code=?
    WHERE id=? AND mail_attempts=? AND mail_status='sending' AND mail_next_attempt_at IS NULL`)
    .bind(result.status === 'sending' ? queue.uncertainStatus : result.status,result.id,next && next < row.expires_at ? next : null,
      result.code || (result.status === 'sending' ? 'ACCEPTANCE_UNCERTAIN' : null),id,row.mail_attempts).run();
}
