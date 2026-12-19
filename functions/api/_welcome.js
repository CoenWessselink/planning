import { invitationMailConfigured, sendWelcomeEmail } from './_mail.js';
import { language } from './_navigation.js';
import { companySetupUrl } from './_mail_layout.js';

const result = status => ({ status, accepted: status === 'sent', deliveryConfirmed: false });
const knownStatuses = new Set(['pending', 'sending', 'sent', 'failed', 'not_configured']);
function marker(row) {
  try { return JSON.parse(row?.settings_json || '{}')._welcomeEmail; } catch { return null; }
}

// Only selfservice provisioning inserts this marker, in the same transaction as
// the company and first membership. Existing companies are never backfilled.
// A committed claim precedes the provider call. An uncertain outcome stays
// claimed; retrying the company request cannot send another welcome email.
export async function deliverCompanyWelcome(db, env, companyId, ownerEmail, request) {
  try {
    const company = await db.prepare('SELECT * FROM cws_companies WHERE id=?').bind(companyId).first();
    const welcome = marker(company);
    if (welcome?.version !== 1 || welcome.recipient !== ownerEmail || !knownStatuses.has(welcome.status)) return result('not_sent');
    if (welcome.status !== 'pending') return result(welcome.status);
    if (!invitationMailConfigured(env)) return result('not_configured');
    const origin = new URL(env.CWS_APP_URL || new URL(request.url).origin);
    if (origin.protocol !== 'https:' || origin.username || origin.password) return result('not_configured');
    const lang = language(welcome.language);
    // A trial has already been provisioned. The purchase-only start flag can
    // otherwise send the sole administrator to checkout from a welcome email.
    const entry = company.trial_enabled
      ? {tab:'overzicht',expectedCompany:companyId,lang} : {start:'1',lang};
    const url = welcome.paid ? companySetupUrl(env.CWS_PUBLIC_URL,companyId,lang)
      : new URL('/beheer/?' + new URLSearchParams(entry),origin.origin).href;
    const claimId = crypto.randomUUID();
    const claim = await db.prepare(`UPDATE cws_companies SET settings_json=json_set(settings_json,
      '$._welcomeEmail.status','sending','$._welcomeEmail.claimId',?,'$._welcomeEmail.attemptedAt',?)
      WHERE id=? AND json_extract(settings_json,'$._welcomeEmail.version')=1
      AND json_extract(settings_json,'$._welcomeEmail.status')='pending'
      AND json_extract(settings_json,'$._welcomeEmail.recipient')=?`)
      .bind(claimId, new Date().toISOString(), companyId, ownerEmail).run();
    if (!Number(claim.meta?.changes ?? claim.changes)) {
      const current = marker(await db.prepare('SELECT settings_json FROM cws_companies WHERE id=?').bind(companyId).first());
      return result(knownStatuses.has(current?.status) ? current.status : 'sending');
    }
    const delivery = await sendWelcomeEmail(env, { recipient: welcome.recipient, company,
      selectedLanguage: welcome.language, paid:welcome.paid===true, url });
    await db.prepare(`UPDATE cws_companies SET settings_json=json_set(settings_json,
      '$._welcomeEmail.status',?,'$._welcomeEmail.messageId',?,'$._welcomeEmail.completedAt',?)
      WHERE id=? AND json_extract(settings_json,'$._welcomeEmail.status')='sending'
      AND json_extract(settings_json,'$._welcomeEmail.claimId')=?`)
      .bind(delivery.status, delivery.id, new Date().toISOString(), companyId, claimId).run();
    return result(delivery.status);
  } catch {
    // Company creation remains successful. Never release a possibly used claim
    // or retry a provider because the response or bookkeeping was interrupted.
    return result('sending');
  }
}
