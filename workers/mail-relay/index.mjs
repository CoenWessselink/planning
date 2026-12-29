import {dispatchChainMail} from '../../functions/api/_chain_mail.js';
import {runOperationsMonitor} from '../../functions/api/_operations_monitor.js';
import { dispatchServiceMail } from '../../functions/api/_service_mail.js';
import { dispatchBillingMail } from '../../functions/api/_billing_email.js';
import { dispatchPlanboardMail } from '../../functions/api/_planboard_revision_mail.js';
import { dispatchRevisionMail } from '../../functions/api/_revision_mail.js';
// Private service-binding target. Keep workers.dev, preview URLs and routes off.
// Cloudflare Email Service Workers API returns { messageId }, not delivery lists.
import { plainPlanningMail } from '../../functions/api/_mail_layout.js';
const SENDER = Object.freeze({ email: 'noreply@cws-planning.com', name: 'CWS Planning' });
const MAX_REQUEST_BYTES = 2 * 1024 * 1024;
const REPLY_TO = 'info@cws-planning.nl';
const CONFIGURATION_ERRORS = new Set([
  'E_SENDER_NOT_VERIFIED', 'E_SENDER_DOMAIN_NOT_AVAILABLE',
  'E_SENDER_DOMAIN_NOT_CONFIGURED', 'E_EMAIL_SENDING_NOT_READY',
  'E_RECIPIENT_PLAN_RESTRICTED', 'E_ACCOUNT_SUSPENDED'
]);
const REJECTION_ERRORS = new Set([
  'E_VALIDATION_ERROR', 'E_FIELD_MISSING', 'E_TOO_MANY_RECIPIENTS',
  'E_TOO_MANY_ATTACHMENTS', 'E_RECIPIENT_NOT_ALLOWED', 'E_RECIPIENT_SUPPRESSED',
  'E_CONTENT_TOO_LARGE', 'E_DELIVERY_FAILED', 'E_HEADER_NOT_ALLOWED',
  'E_HEADER_USE_API_FIELD', 'E_HEADER_VALUE_INVALID', 'E_HEADER_VALUE_TOO_LONG',
  'E_HEADER_NAME_INVALID', 'E_HEADERS_TOO_LARGE', 'E_HEADERS_TOO_MANY'
]);

function reply(value, status, headers = {}) {
  return new Response(JSON.stringify(value), { status, headers: {
    'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff', ...headers
  } });
}
function rejected(code, status = 400, mailStatus = 'failed', headers) {
  return reply({ accepted: false, status: mailStatus, code, deliveryConfirmed: false }, status, headers);
}
class InputError extends Error {
  constructor(code, status = 400) { super(code); this.code = code; this.status = status; }
}
async function boundedJson(request) {
  if ((request.headers.get('Content-Type') || '').split(';')[0].trim().toLowerCase() !== 'application/json') {
    throw new InputError('MAIL_CONTENT_TYPE_INVALID', 415);
  }
  const declared = request.headers.get('Content-Length');
  if (declared && (!/^\d+$/.test(declared) || Number(declared) > MAX_REQUEST_BYTES)) {
    throw new InputError('MAIL_REQUEST_TOO_LARGE', 413);
  }
  if (!request.body) throw new InputError('MAIL_BODY_REQUIRED');
  const reader = request.body.getReader(), decoder = new TextDecoder('utf-8', { fatal: true });
  let bytes = 0, raw = '';
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > MAX_REQUEST_BYTES) {
        await reader.cancel();
        throw new InputError('MAIL_REQUEST_TOO_LARGE', 413);
      }
      raw += decoder.decode(value, { stream: true });
    }
    raw += decoder.decode();
    return JSON.parse(raw);
  } catch (error) {
    if (error instanceof InputError) throw error;
    throw new InputError('MAIL_BODY_INVALID');
  } finally { reader.releaseLock(); }
}
function messageFrom(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)
    || Object.keys(input).some(key => !['recipient', 'subject', 'text', 'invoice'].includes(key))) {
    throw new InputError('MAIL_FIELDS_INVALID');
  }
  if (typeof input.recipient !== 'string' || typeof input.subject !== 'string' || typeof input.text !== 'string') {
    throw new InputError('MAIL_FIELDS_INVALID');
  }
  const recipient = input.recipient.trim(), subject = input.subject.trim();
  // One plain address, without display names, recipient lists or header controls.
  const address = /^([A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+)@([A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?)+)$/.exec(recipient);
  if (!address || recipient.length > 254 || address[1].length > 64
    || address[1].startsWith('.') || address[1].endsWith('.') || address[1].includes('..')
    || address[2].split('.').some(label => label.length > 63)) throw new InputError('MAIL_RECIPIENT_INVALID');
  if (!subject || subject.length > 200 || /[\x00-\x1f\x7f]/.test(input.subject)) throw new InputError('MAIL_SUBJECT_INVALID');
  if (!input.text.trim() || input.text.length > 30000 || /[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(input.text)) {
    throw new InputError('MAIL_TEXT_INVALID');
  }
  const message = {from:SENDER,to:recipient,replyTo:REPLY_TO,subject,text:input.text,html:plainPlanningMail(subject,input.text)};
  if (input.invoice !== undefined) {
    const invoice = input.invoice;
    if (!invoice || typeof invoice !== 'object' || Array.isArray(invoice)
      || Object.keys(invoice).sort().join(',') !== 'content,filename'
      || !/^(?:TEST-)?(?:CWS|CN)-[0-9]{4}-[0-9]{6,12}\.pdf$/.test(invoice.filename)
      || typeof invoice.content !== 'string' || invoice.content.length > 1500000
      || invoice.content.length % 4 !== 0 || !/^[A-Za-z0-9+/]+={0,2}$/.test(invoice.content)) throw new InputError('MAIL_INVOICE_INVALID');
    let decoded;
    try { decoded = atob(invoice.content); } catch { throw new InputError('MAIL_INVOICE_INVALID'); }
    if (!decoded.startsWith('%PDF-1.') || !decoded.trimEnd().endsWith('%%EOF')) throw new InputError('MAIL_INVOICE_INVALID');
    // The service request is JSON/base64; native EMAIL.send needs the PDF bytes.
    // Passing the base64 string can attach that text instead of the document.
    const content = Uint8Array.from(decoded, character => character.charCodeAt(0)).buffer;
    message.attachments = [{filename:invoice.filename,content,type:'application/pdf',disposition:'attachment'}];
  }
  return message;
}

async function relayFetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname !== '/send' || url.search) return rejected('MAIL_ROUTE_NOT_FOUND', 404);
    if (request.method !== 'POST') return rejected('MAIL_METHOD_NOT_ALLOWED', 405, 'failed', { Allow: 'POST' });
    let message;
    try { message = messageFrom(await boundedJson(request)); }
    catch (error) { return rejected(error.code || 'MAIL_BODY_INVALID', error.status || 400); }
    if (typeof env?.EMAIL?.send !== 'function') return rejected('MAIL_BINDING_NOT_CONFIGURED', 409, 'not_configured');
    try {
      const result = await env.EMAIL.send(message);
      if (typeof result?.messageId !== 'string' || !result.messageId.trim()
        || result.messageId.length > 200 || /[\x00-\x1f\x7f]/.test(result.messageId)) {
        return rejected('MAIL_RESPONSE_UNCERTAIN', 502, 'sending');
      }
      // Provider acceptance is not evidence that the recipient's inbox received it.
      return reply({ accepted: true, messageId: result.messageId, deliveryConfirmed: false }, 202);
    } catch (error) {
      const code = error?.code;
      if (CONFIGURATION_ERRORS.has(code)) return rejected(code, 409, 'not_configured');
      if (REJECTION_ERRORS.has(code)) return rejected(code, 422);
      if (code === 'E_RATE_LIMIT_EXCEEDED' || code === 'E_DAILY_LIMIT_EXCEEDED') return rejected(code, 429);
      // A timeout, internal error or undocumented outcome may follow acceptance.
      // Do not turn it into a retryable failure and risk sending the message twice.
      return rejected(code === 'E_INTERNAL_SERVER_ERROR' ? code : 'MAIL_DELIVERY_UNCERTAIN', 502, 'sending');
    }
}

export default {
  fetch:relayFetch,
  async scheduled(_controller, env) {
    if (!env.DB) throw new Error('BILLING_MAIL_DB_NOT_CONFIGURED');
    // Cron is production-only, needs no Mollie/API credentials and cannot mail
    // TEST invoices. The same private adapter preserves native error semantics.
    const transport = {
      CWS_APP_URL:env.CWS_APP_URL,CWS_MAIL_PROVIDER:'cloudflare-worker',
      CWS_MAILER:{fetch:request => relayFetch(request,env)},
    };
    const [billing, revisions, planboards, service, monitoring, chain] = await Promise.all([
      dispatchBillingMail(env.DB, transport, {mode:'live',limit:10}),
      dispatchRevisionMail(env.DB, transport),
      dispatchPlanboardMail(env.DB, transport),
      dispatchServiceMail(env.DB, transport),
      env.CWS_MONITOR_ENABLED === 'true' ? runOperationsMonitor(env.DB) : {status:'disabled'},
      dispatchChainMail(env.DB,transport).catch(()=>({status:'unavailable'})),
    ]);
    return { ...billing, revisions, planboards, service, monitoring, chain };
  }
};
