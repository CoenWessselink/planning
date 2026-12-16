import { invoiceNumber, invoicePdf } from './_billing_pdf.js';
import { customerMailUrl } from './_mail_layout.js';
import { language } from './_navigation.js';
import { sendBillingInvoiceEmail } from './_mail.js';

const RETRYABLE = ['pending', 'failed', 'not_configured', 'test_blocked'];
const DELAYS = [5 * 60, 15 * 60, 60 * 60, 6 * 60 * 60, 24 * 60 * 60];
const EMAIL = /^[^\s<>@]+@[^\s<>@]+\.[^\s<>@]+$/;
const now = () => new Date().toISOString();
const changes = result => Number(result?.meta?.changes ?? result?.changes ?? 0);
const parse = value => { try { return JSON.parse(value || '{}'); } catch { return {}; } };
const copy = {
  nl: { invoice:'Betaling ontvangen — factuur', credit:'Creditnota', paid:'Wij hebben uw betaling voor CWS Planning ontvangen. De factuur is bijgevoegd als PDF.', refunded:'Bijgevoegd vindt u de creditnota voor de verwerkte terugbetaling.', company:'Bedrijf', plan:'Abonnement', period:'Factuurperiode', net:'Exclusief btw', tax:'Btw', total:'Totaal', open:'Betaling en factuur openen', access:'De actuele betaal- en toegangsstatus vindt u in uw beveiligde bedrijfsomgeving. Log in met uw eigen account.', test:'TESTBERICHT: dit betreft uitsluitend een testbetaling. Er is geen echt bedrag betaald en dit geeft geen live toegang.', questions:'Vragen? Antwoord op deze e-mail.' },
  en: { invoice:'Payment received — invoice', credit:'Credit note', paid:'We have received your payment for CWS Planning. Your invoice is attached as a PDF.', refunded:'Attached is the credit note for the processed refund.', company:'Company', plan:'Subscription', period:'Billing period', net:'Excluding VAT', tax:'VAT', total:'Total', open:'Open payment and invoice', access:'Your current payment and access status is available in your secure company workspace. Sign in with your own account.', test:'TEST MESSAGE: this is a test payment only. No real payment was made and this does not grant live access.', questions:'Questions? Reply to this email.' },
  de: { invoice:'Zahlung erhalten — Rechnung', credit:'Gutschrift', paid:'Wir haben Ihre Zahlung für CWS Planning erhalten. Ihre Rechnung ist als PDF beigefügt.', refunded:'Anbei erhalten Sie die Gutschrift für die verarbeitete Rückerstattung.', company:'Unternehmen', plan:'Abonnement', period:'Abrechnungszeitraum', net:'Ohne MwSt.', tax:'MwSt.', total:'Gesamt', open:'Zahlung und Rechnung öffnen', access:'Den aktuellen Zahlungs- und Zugangsstatus finden Sie in Ihrem geschützten Unternehmensbereich. Melden Sie sich mit Ihrem eigenen Konto an.', test:'TESTNACHRICHT: Dies ist ausschließlich eine Testzahlung. Es wurde kein echter Betrag bezahlt und kein Live-Zugang freigeschaltet.', questions:'Fragen? Antworten Sie auf diese E-Mail.' },
};

function messageFor(row, env) {
  const data = parse(row.snapshot_json), lang = language(data.language), labels = copy.en;
  const recipient = String(data.billing?.email || '').trim().toLowerCase();
  if (!EMAIL.test(recipient) || recipient.length > 254) throw new Error('BILLING_MAIL_RECIPIENT_INVALID');
  let origin;
  try { const url = new URL(env.CWS_APP_URL); if (url.protocol === 'https:' && !url.username && !url.password && url.pathname === '/' && !url.search && !url.hash) origin = url.origin; } catch {}
  if (!origin) throw new Error('BILLING_MAIL_URL_NOT_CONFIGURED');
  const url = new URL('/betalen/status/', customerMailUrl(origin));
  url.searchParams.set('orderId', row.order_id); url.searchParams.set('company', row.company_id); url.searchParams.set('lang', lang);
  const number = invoiceNumber(row), credit = row.kind === 'credit';
  const money = value => new Intl.NumberFormat({nl:'nl-NL',en:'en-GB',de:'de-DE'}[lang], {style:'currency',currency:data.currency || 'EUR'}).format(Number(value) / 100);
  const date = value => new Intl.DateTimeFormat('en-GB', {dateStyle:'long',timeZone:'UTC'}).format(new Date(value));
  const setup=data.setup && !credit && row.mode==='live' ? new URL('/inloggen/',env.CWS_PUBLIC_URL) : null;
  if(setup)setup.searchParams.set('next','/beheer/?tab=instellingen&expectedCompany='+row.company_id);
  const text = [row.mode === 'test' ? labels.test : '', credit ? labels.refunded : labels.paid,
    `${credit ? labels.credit : labels.invoice}: ${number}`,
    `${labels.company}: ${String(data.billing?.name || '')}`, `${labels.plan}: ${String(data.planName || 'CWS Planning')}`,
    data.accessFrom && data.accessUntil ? `${labels.period}: ${date(data.accessFrom)} – ${date(data.accessUntil)}` : '',
    `${labels.net}: ${money(row.amount_cents)}\n${labels.tax}: ${money(row.tax_cents)}\n${labels.total}: ${money(row.total_cents)}`,
    setup?({nl:'Log in met dit e-mailadres om uw bedrijf in te stellen.',en:'Sign in with this email address to set up your company.',de:'Melden Sie sich mit dieser E-Mail-Adresse an, um Ihr Unternehmen einzurichten.'}[lang]):labels.access,
    labels.questions, setup?'CWS Planning: '+setup.href:`${labels.open}: ${customerMailUrl(url.href)}`].filter(Boolean).join('\n\n');
  const bytes = invoicePdf(row); let binary = '';
  for (let offset = 0; offset < bytes.length; offset += 16384) binary += String.fromCharCode(...bytes.subarray(offset, offset + 16384));
  return {recipient, subject:`${row.mode === 'test' ? 'TEST — ' : ''}CWS Planning — ${credit ? labels.credit : labels.invoice} ${number}`, text,
    invoice:{filename:`${number}.pdf`,content:btoa(binary)}};
}

export function invoiceMailView(row) {
  const status = row.mail_status || 'not_scheduled';
  return {status, providerAccepted:status === 'sent', deliveryConfirmed:false,
    attempts:Number(row.mail_attempts || 0), nextAttemptAt:row.mail_next_attempt_at || null,
    canRetry:['failed','not_configured','test_blocked'].includes(status)};
}

// Claims are permanent until an explicit, known rejection is stored. Crashes or
// timeouts after possible acceptance never release a claim and never send twice.
export async function dispatchInvoiceMail(db, env, {invoiceId, companyId, mode, force = false}) {
  const row = await db.prepare(`SELECT i.*, m.status AS mail_status, m.attempts AS mail_attempts,
    m.next_attempt_at AS mail_next_attempt_at FROM cws_billing_invoices i
    JOIN cws_billing_invoice_mail m ON m.invoice_id=i.id AND m.company_id=i.company_id AND m.order_id=i.order_id AND m.mode=i.mode
    WHERE i.id=? AND i.company_id=? AND i.mode=?`).bind(invoiceId,companyId,mode).first();
  if (!row || !RETRYABLE.includes(row.mail_status)) return {status:row?.mail_status || 'not_scheduled'};
  if (!force && row.mail_status !== 'pending' && row.mail_next_attempt_at > now()) return {status:row.mail_status};
  const recipient = String(parse(row.snapshot_json).billing?.email || '').trim().toLowerCase();
  const testRecipient = String(env.CWS_BILLING_TEST_MAIL_RECIPIENT || '').trim().toLowerCase();
  // TEST can reach only the explicitly configured own test recipient. Never
  // redirect another customer's invoice to a different address for testing.
  if (row.mode === 'test' && (!EMAIL.test(testRecipient) || recipient !== testRecipient)) {
    await db.prepare("UPDATE cws_billing_invoice_mail SET status='test_blocked',last_error_code='BILLING_TEST_MAIL_BLOCKED' WHERE invoice_id=? AND status IN('pending','failed','not_configured','test_blocked')").bind(row.id).run();
    return {status:'test_blocked'};
  }
  const claim = crypto.randomUUID(), started = now();
  const claimed = await db.prepare(`UPDATE cws_billing_invoice_mail SET status='sending',claim_id=?,attempts=attempts+1,
    attempted_at=?,last_error_code=NULL WHERE invoice_id=? AND company_id=? AND mode=?
    AND status IN('pending','failed','not_configured','test_blocked') AND (status='pending' OR ?=1 OR next_attempt_at<=?)`)
    .bind(claim,started,row.id,companyId,mode,force ? 1 : 0,started).run();
  if (!changes(claimed)) return {status:'sending'};
  let message, result;
  try { message = messageFor(row, env); }
  catch (error) { result = {status:error.message === 'BILLING_MAIL_URL_NOT_CONFIGURED' ? 'not_configured' : 'failed',id:null,code:['BILLING_MAIL_URL_NOT_CONFIGURED','BILLING_MAIL_RECIPIENT_INVALID'].includes(error.message) ? error.message : 'BILLING_MAIL_BUILD_FAILED'}; }
  if (!result) {
    try { result = await sendBillingInvoiceEmail(env, {...message, invoiceId:row.id, deliveryKey:`cws-invoice-${row.mode}-${row.order_id}-${row.id}`}); }
    catch { result = {status:'sending',id:null}; }
  }
  const status = ['sent','failed','not_configured'].includes(result.status) ? result.status : 'sending';
  const delay = DELAYS[Math.min(Number(row.mail_attempts), DELAYS.length - 1)];
  const next = new Date(Date.parse(started) + delay * 1000).toISOString();
  // A failure to persist acceptance deliberately leaves the durable sending
  // claim in place. The caller must not clear it or turn it into a retry.
  await db.prepare(`UPDATE cws_billing_invoice_mail SET status=?,provider_message_id=?,accepted_at=?,next_attempt_at=?,last_error_code=?
    WHERE invoice_id=? AND company_id=? AND claim_id=? AND status='sending'`)
    .bind(status,result.id || null,status === 'sent' ? now() : null,next,
      status === 'sent' ? null : result.code || (status === 'sending' ? 'BILLING_MAIL_ACCEPTANCE_UNCERTAIN' : 'BILLING_MAIL_'+status.toUpperCase()),row.id,companyId,claim).run();
  return {status};
}

export async function dispatchBillingMail(db, env, {mode = 'live',companyId = null,orderId = null,limit = 10} = {}) {
  if (!db || !['live','test'].includes(mode)) return {checked:0};
  const rows = (await db.prepare(`SELECT invoice_id,company_id FROM cws_billing_invoice_mail
    WHERE mode=? AND status IN('pending','failed','not_configured') AND (status='pending' OR next_attempt_at<=?)
    AND (? IS NULL OR company_id=?) AND (? IS NULL OR order_id=?) ORDER BY next_attempt_at,invoice_id LIMIT ?`)
    .bind(mode,now(),companyId,companyId,orderId,orderId,Math.max(1,Math.min(20,Number(limit)||10))).all()).results || [];
  const statuses = [];
  for (const row of rows) {
    try { statuses.push((await dispatchInvoiceMail(db,env,{invoiceId:row.invoice_id,companyId:row.company_id,mode})).status); }
    catch { statuses.push('sending'); } // Keep payment processing independent.
  }
  return {checked:rows.length,statuses};
}
