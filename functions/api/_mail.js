// Server-only invitation delivery. Provider acceptance is not proof of inbox delivery.
// Cloudflare REST uses address/name objects, unlike the Workers email binding.
import { customerMailUrl, planningMail, plainPlanningMail } from './_mail_layout.js';
const EMAIL_PATTERN = /^[^\s<>@]+@[^\s<>@]+\.[^\s<>@]+$/;
const ACCOUNT_PATTERN = /^[a-f0-9]{32}$/i;
const failed = () => ({ status: 'failed', id: null });
const subjectLine = value => String(value).replace(/[\r\n]/g, ' ').slice(0, 200).replace(/[\uD800-\uDBFF]$/, '');
const escapeHtml = value => String(value).replace(/[&<>"']/g, char => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[char]));
const invitationCopy = Object.freeze({
  nl: {subject:name=>`Uitnodiging voor ${name} in CWS Planning`,intro:name=>`U bent uitgenodigd voor ${name}.`,open:'Uitnodiging openen',instructions:email=>`Log in met ${email}. De uitnodiging is zeven dagen geldig.`,link:url=>`Open ${url}.`},
  de: {subject:name=>`Einladung zu ${name} in CWS Planning`,intro:name=>`Sie wurden zu ${name} eingeladen.`,open:'Einladung öffnen',instructions:email=>`Melden Sie sich mit ${email} an. Die Einladung ist sieben Tage gültig.`,link:url=>`Öffnen Sie ${url}.`},
  en: {subject:name=>`Invitation to ${name} in CWS Planning`,intro:name=>`You have been invited to ${name}.`,open:'Open invitation',instructions:email=>`Sign in with ${email}. The invitation is valid for seven days.`,link:url=>`Open ${url}.`},
});
const projectCopy = Object.freeze({
  nl:{roles:{viewer:'Alleen bekijken',member:'Eigen taken bijwerken',planner:'Planning bewerken',manager:'Project beheren'},scopes:{project:'Het hele project',departments:'De geselecteerde afdelingen',own:'Eigen toegewezen taken'},details:(role,scope)=>`Rechten: ${role}. Toegang: ${scope}. Na accepteren opent direct de gedeelde planning.`},
  en:{roles:{viewer:'View only',member:'Update own tasks',planner:'Edit planning',manager:'Manage project'},scopes:{project:'The whole project',departments:'The selected departments',own:'Your assigned tasks'},details:(role,scope)=>`Permissions: ${role}. Access: ${scope}. Accepting opens the shared planning directly.`},
  de:{roles:{viewer:'Nur ansehen',member:'Eigene Aufgaben aktualisieren',planner:'Planung bearbeiten',manager:'Projekt verwalten'},scopes:{project:'Das gesamte Projekt',departments:'Die ausgewählten Abteilungen',own:'Eigene zugewiesene Aufgaben'},details:(role,scope)=>`Rechte: ${role}. Zugriff: ${scope}. Nach dem Annehmen öffnet sich die geteilte Planung direkt.`}
});

function sender(value) {
  const raw = String(value || '').trim();
  if (!raw || raw.length > 400 || /[\r\n\x00]/.test(raw)) return null;
  const named = /^([^<>]+)\s*<([^<>]+)>$/.exec(raw);
  const address = (named ? named[2] : raw).trim();
  if (!EMAIL_PATTERN.test(address) || address.length > 254) return null;
  return { raw, address, name: named ? named[1].trim().replace(/^"(.*)"$/, '$1') : '' };
}

function configuration(env = {}) {
  // Keep the existing Resend configuration working. Cloudflare is opt-in;
  // an incomplete/unknown provider must never fall back to another account.
  const provider = String(env.CWS_MAIL_PROVIDER || 'resend').trim().toLowerCase();
  if (provider === 'cloudflare-worker') return typeof env.CWS_MAILER?.fetch === 'function'
    ? { provider, binding: env.CWS_MAILER } : null;
  const from = sender(env.CWS_MAIL_FROM);
  const key = String(provider === 'cloudflare' ? env.CWS_CLOUDFLARE_EMAIL_API_TOKEN || '' : env.RESEND_API_KEY || '').trim();
  if (!from || !key || /\s/.test(key)) return null;
  if (provider === 'resend') return { provider, from, key, endpoint: 'https://api.resend.com/emails' };
  if (provider !== 'cloudflare') return null;
  const account = String(env.CWS_CLOUDFLARE_EMAIL_ACCOUNT_ID || '').trim();
  if (!ACCOUNT_PATTERN.test(account)) return null;
  return { provider, from, key, endpoint: `https://api.cloudflare.com/client/v4/accounts/${account}/email/sending/send` };
}

export function invitationMailConfigured(env = {}) {
  return Boolean(configuration(env));
}

export async function sendInvitationEmail(env, invite, company, url) {
  const config = configuration(env);
  if (!config) return { status: 'not_configured', id: null };
  const recipient = String(invite.email || '').trim().toLowerCase();
  if (!EMAIL_PATTERN.test(recipient) || recipient.length > 254 || !/^[a-zA-Z0-9_-]{1,100}$/.test(String(invite.id || ''))) return failed();
  const name = invite.projectName ? `${String(invite.projectName)} (${String(company.name||'')})` : String(company.name || '');
  const personalMessage = String(invite.personalMessage || '');
  url=customerMailUrl(url);
  const copy=invitationCopy.en, projectLabels=projectCopy.en;
  const inviter=invite.inviter ? 'Invited by: '+String(invite.inviter) : '';
  const expires=new Date(invite.expiresAt);
  const validity=invite.expiresAt && Number.isFinite(expires.getTime())
    ? 'Link expires: '+expires.toISOString().slice(0,16).replace('T',' ')+' UTC.' : '';
  const details=invite.projectName?projectLabels.details(projectLabels.roles[invite.projectRole]||projectLabels.roles.viewer,projectLabels.scopes[invite.scopeKind]||projectLabels.scopes.project):'';
  const message = {
    from: config.provider === 'cloudflare-worker' ? undefined : config.provider === 'cloudflare'
      ? (config.from.name ? { address: config.from.address, name: config.from.name } : config.from.address)
      : config.from.raw,
    to: [recipient],
    subject: subjectLine(copy.subject(name)),
    text: `${personalMessage ? personalMessage + '\n\n' : ''}${copy.intro(name)} ${details?details+' ':''}${inviter?inviter+' ':''}${copy.link(url)} ${validity} ${copy.instructions(recipient)}`,
    html: planningMail(copy.subject(name), `<div>${personalMessage ? '<p>' + escapeHtml(personalMessage).replace(/\n/g, '<br>') + '</p>' : ''}<p>${copy.intro('<strong>'+escapeHtml(name)+'</strong>')}</p>${details?'<p>'+escapeHtml(details)+'</p>':''}${inviter?'<p>'+escapeHtml(inviter)+'</p>':''}${validity?'<p>'+escapeHtml(validity)+'</p>':''}<p><a style="display:inline-block;background:#1859b8;color:white;padding:10px 18px;text-decoration:none" href="${escapeHtml(url)}">${copy.open}</a></p><p>${copy.instructions(escapeHtml(recipient))}</p></div>`),
  };
  return deliverMessage(config, recipient, `cws-invitation-${invite.id}`, message);
}

const welcomeCopy = Object.freeze({
  nl: {
    subject: name => `Welkom bij CWS Planning — ${name}`,
    intro: (name, email) => `De bedrijfsomgeving ${name} is aangemaakt. ${email} is als beheerder gekoppeld.`,
    next: 'Dit bericht bevestigt de aanmaak van de bedrijfsomgeving en is geen betalingsbevestiging. Kies in CWS Planning een abonnement en controleer de factuurgegevens. De planning wordt beschikbaar nadat een toegestane activering is verwerkt.',
    open: 'Open uw bedrijfsomgeving', signIn: email => `Log in met ${email}.`,
  },
  en: {
    subject: name => `Welcome to CWS Planning — ${name}`,
    intro: (name, email) => `The company workspace ${name} has been created. ${email} has been linked as its administrator.`,
    next: 'This message confirms creation of the company workspace and is not a payment confirmation. Choose a subscription in CWS Planning and review the billing details. Planning becomes available once an authorised activation has been processed.',
    open: 'Open your company workspace', signIn: email => `Sign in with ${email}.`,
  },
  de: {
    subject: name => `Willkommen bei CWS Planning — ${name}`,
    intro: (name, email) => `Der Unternehmensbereich ${name} wurde angelegt. ${email} wurde als Administrator zugeordnet.`,
    next: 'Diese Nachricht bestätigt die Anlage des Unternehmensbereichs und ist keine Zahlungsbestätigung. Wählen Sie in CWS Planning ein Abonnement und prüfen Sie die Rechnungsdaten. Die Planung ist verfügbar, sobald eine zulässige Aktivierung verarbeitet wurde.',
    open: 'Unternehmensbereich öffnen', signIn: email => `Melden Sie sich mit ${email} an.`,
  },
});

export async function sendWelcomeEmail(env, { recipient, company, url }) {
  const config = configuration(env);
  if (!config) return { status: 'not_configured', id: null };
  if (!EMAIL_PATTERN.test(recipient) || recipient.length > 254 || !/^[a-zA-Z0-9_-]{1,80}$/.test(company.id)) return failed();
  url=customerMailUrl(url);
  const copy = welcomeCopy.en, name = String(company.name || '');
  const intro = copy.intro(name, recipient);
  return deliverMessage(config, recipient, `cws-welcome-${company.id}`, {
    from: config.provider === 'cloudflare-worker' ? undefined : config.provider === 'cloudflare'
      ? (config.from.name ? { address: config.from.address, name: config.from.name } : config.from.address)
      : config.from.raw,
    to: [recipient], subject: subjectLine(copy.subject(name)),
    text: `${intro}\n\n${copy.next}\n\n${copy.open}: ${url}\n\n${copy.signIn(recipient)}`,
    html: planningMail(copy.subject(name), `<div><p>${escapeHtml(intro)}</p><p>${escapeHtml(copy.next)}</p><p><a href="${escapeHtml(url)}">${copy.open}</a></p><p>${escapeHtml(copy.signIn(recipient))}</p></div>`),
  });
}

// Internal notifications reuse the product sender/transport. The caller reads
// their recipient from a server-created delivery record, never from form input.
export async function sendInboxEmail(env, { recipient, notificationId, subject, text }) {
  const config = configuration(env);
  if (!config) return { status: 'not_configured', id: null };
  if (!EMAIL_PATTERN.test(recipient) || recipient.length > 254 || !/^[a-z_]+:[a-zA-Z0-9_-]{1,80}$/.test(notificationId)
    || typeof text !== 'string' || !text.trim() || text.length > 30000) return failed();
  return deliverMessage(config, recipient, `cws-inbox-${notificationId}`, {
    from: config.provider === 'cloudflare-worker' ? undefined : config.provider === 'cloudflare'
      ? (config.from.name ? { address: config.from.address, name: config.from.name } : config.from.address)
      : config.from.raw,
    to: [recipient], subject: subjectLine(String(subject).replace(/[\x00-\x1f\x7f]/g, ' ')), text,
    html: plainPlanningMail(subject,text),
  });
}

// Billing callers persist their claim before entering this adapter. Strict
// uncertainty handling prevents an automatic retry after possible acceptance.
export async function sendBillingInvoiceEmail(env, {recipient, invoiceId, deliveryKey, subject, text, invoice}) {
  const config = configuration(env);
  if (!config) return {status:'not_configured',id:null};
  if (!EMAIL_PATTERN.test(recipient) || recipient.length > 254 || !Number.isSafeInteger(invoiceId) || invoiceId < 1
    || !/^[A-Za-z0-9_-]{1,200}$/.test(String(deliveryKey || ''))
    || !invoice || typeof invoice.content !== 'string' || typeof invoice.filename !== 'string') return failed();
  const message = {
    from:config.provider === 'cloudflare-worker' ? undefined : config.provider === 'cloudflare'
      ? (config.from.name ? {address:config.from.address,name:config.from.name} : config.from.address) : config.from.raw,
    to:[recipient],subject:subjectLine(subject),text,html:plainPlanningMail(subject,text),reply_to:'info@cws-planning.nl',
    ...(config.provider === 'cloudflare-worker' ? {invoice} : {attachments:[config.provider === 'cloudflare'
      ? {...invoice,type:'application/pdf',disposition:'attachment'} : {...invoice,content_type:'application/pdf'}]}),
  };
  return deliverMessage(config,recipient,deliveryKey,message,{preserveUncertainty:true});
}

async function deliverMessage(config, recipient, idempotencyKey, message, {preserveUncertainty = false, reportDelivered = false} = {}) {
  const uncertain = () => preserveUncertainty ? {status:'sending',id:null} : failed();
  if (config.provider === 'cloudflare-worker') {
    try {
      // Private service binding: no public endpoint or account-wide credential.
      // Persistent delivery claims belong to the calling business operation.
      const response = await config.binding.fetch(new Request('https://cws-planning-mail.internal/send', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ recipient, subject: message.subject, text: message.text, ...(message.invoice ? {invoice:message.invoice} : {}) }),
        redirect: 'manual', signal: AbortSignal.timeout(15000),
      }));
      const result = await response.json();
      const id = result?.messageId;
      if (response.status === 202 && result?.accepted === true && result.deliveryConfirmed === false
        && typeof id === 'string' && id.trim() && id.length <= 200 && !/[\x00-\x1f\x7f]/.test(id)) {
        return { status: 'sent', id };
      }
      if (result?.accepted === false && result.deliveryConfirmed === false
        && [400, 409, 413, 415, 422, 429].includes(response.status)
        && ['failed', 'not_configured'].includes(result.status)) return { status: result.status, id: null,
          ...(preserveUncertainty && /^[A-Z][A-Z0-9_]{1,79}$/.test(result.code || '') ? {code:result.code} : {}) };
    } catch { /* Acceptance may have happened before a timeout or interrupted reply. */ }
    return { status: 'sending', id: null };
  }
  try {
    const response = await fetch(config.endpoint, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${config.key}`,
        'Content-Type': 'application/json',
        ...(config.provider === 'resend' ? { 'Idempotency-Key': idempotencyKey } : {}),
      },
      body: JSON.stringify(message),
      // Never forward the credential or personal invitation to a redirect target.
      redirect: 'manual',
      signal: AbortSignal.timeout(15000),
    });
    if (!response.ok) return preserveUncertainty && (response.status < 400 || response.status === 408 || response.status >= 500) ? uncertain() : failed();
    const result = await response.json();
    if (config.provider === 'resend') {
      return typeof result?.id === 'string' && result.id.trim() ? { status: 'sent', id: result.id.slice(0, 200) } : uncertain();
    }
    const outcome = result?.result;
    const includesRecipient = values => Array.isArray(values) && values.some(value => typeof value === 'string' && value.toLowerCase() === recipient);
    // A successful HTTP response may still report a suppressed/bounced recipient.
    // Queued means accepted for delivery, never a confirmed inbox receipt.
    const accepted = result?.success === true && typeof outcome?.message_id === 'string' && outcome.message_id.trim()
      && !includesRecipient(outcome.permanent_bounces) && !includesRecipient(outcome.suppressed_recipients)
      && (includesRecipient(outcome.delivered) || includesRecipient(outcome.queued));
    if (accepted) return { status: reportDelivered && includesRecipient(outcome.delivered) ? 'delivered' : 'sent', id: outcome.message_id.slice(0, 200) };
    if (includesRecipient(outcome?.permanent_bounces) || includesRecipient(outcome?.suppressed_recipients)) return failed();
    return uncertain();
  } catch {
    // A retry after a transport timeout could duplicate a previously accepted mail.
    return uncertain();
  }
}

// Work-package sharing grants neither company membership nor project access.
// Delivery is called only after an explicit sendEmail action in the share API.
export async function sendPlanningShareEmail(env, share, company, url) {
  const config = configuration(env);
  if (!config) return { status: 'not_configured', id: null };
  const recipient = String(share.email || '').trim().toLowerCase();
  if (!EMAIL_PATTERN.test(recipient) || recipient.length > 254 || !/^[a-zA-Z0-9_-]{1,100}$/.test(String(share.id || ''))) return failed();
  url=customerMailUrl(url);
  const work=share.work||{};
  const title = `${String(work.project?.name || '')} / ${String(work.title || '')}`.replace(/[\r\n]/g, ' ');
  const copy = {
    nl:{subject:`Werkpakket ${title} — CWS Planning`,intro:`${String(company.name || '')} heeft een werkpakket met u gedeeld.`,open:'Werkpakket bekijken',confirm:share.requireConfirmation?'Bekijk de actuele inzet en bevestig of wijs af.':'Dit werkpakket is ter informatie gedeeld.',scope:'Deze link toont uitsluitend dit werkpakket en verleent geen toegang tot andere bedrijfs- of projectgegevens.',identity:`Log in met ${recipient}.`,expires:`Geldig tot ${share.expiresAt}.`},
    en:{subject:`Work package ${title} — CWS Planning`,intro:`${String(company.name || '')} shared a work package with you.`,open:'View work package',confirm:share.requireConfirmation?'Review the current assignment and accept or decline.':'This work package is shared for information.',scope:'This link shows only this work package and does not grant access to other company or project data.',identity:`Sign in with ${recipient}.`,expires:`Valid until ${share.expiresAt}.`},
    de:{subject:`Arbeitspaket ${title} — CWS Planning`,intro:`${String(company.name || '')} hat ein Arbeitspaket mit Ihnen geteilt.`,open:'Arbeitspaket ansehen',confirm:share.requireConfirmation?'Prüfen Sie die aktuelle Einteilung und bestätigen Sie oder lehnen Sie ab.':'Dieses Arbeitspaket wird zur Information geteilt.',scope:'Dieser Link zeigt ausschließlich dieses Arbeitspaket und gewährt keinen Zugriff auf andere Unternehmens- oder Projektdaten.',identity:`Melden Sie sich mit ${recipient} an.`,expires:`Gültig bis ${share.expiresAt}.`},
  }.en;
  const timing = [work.date, work.startTime && work.endTime ? `${work.startTime}–${work.endTime}` : ''].filter(Boolean).join(' ');
  const message = {
    from:config.provider === 'cloudflare-worker' ? undefined : config.provider === 'cloudflare' ? (config.from.name ? {address:config.from.address,name:config.from.name} : config.from.address) : config.from.raw,
    to:[recipient],subject:subjectLine(copy.subject),
    text:[copy.intro,title,timing,copy.confirm,url,copy.identity,copy.expires,copy.scope].join('\n\n'),
    html:planningMail(copy.subject,`<div><p>${escapeHtml(copy.intro)}</p><p><strong>${escapeHtml(title)}</strong><br>${escapeHtml(timing)}</p><p>${escapeHtml(copy.confirm)}</p><p><a href="${escapeHtml(url)}">${escapeHtml(copy.open)}</a></p><p>${escapeHtml(copy.identity)} ${escapeHtml(copy.expires)}</p><p>${escapeHtml(copy.scope)}</p></div>`),
  };
  return deliverMessage(config, recipient, `cws-planning-share-${share.id}`, message);
}

export async function sendRevisionEmail(env, dispatch, url) {
  const config=configuration(env);
  if(!config)return {status:'not_configured',id:null};
  const recipient=dispatch.recipient;
  if(!EMAIL_PATTERN.test(recipient)||recipient.length>254)return failed();
  url=customerMailUrl(url);
  const subject='A planning revision has been shared with you';
  const text=`Sign in with ${recipient} to view the saved planning revision and acknowledge receipt.\n\n${url}\n\nThis link expires on ${dispatch.expires_at}.`;
  return deliverMessage(config,recipient,'cws-revision-'+dispatch.id,{
    from:config.provider==='cloudflare-worker'?undefined:config.provider==='cloudflare'?
      (config.from.name?{address:config.from.address,name:config.from.name}:config.from.address):config.from.raw,
    to:[recipient],subject,text,
    html:planningMail(subject,`<div><p>A planning revision has been shared with you.</p><p><a href="${escapeHtml(url)}">View saved revision</a></p><p>Sign in with ${escapeHtml(recipient)}. This link expires on ${escapeHtml(dispatch.expires_at)}.</p></div>`),
  },{preserveUncertainty:true,reportDelivered:true});
}
