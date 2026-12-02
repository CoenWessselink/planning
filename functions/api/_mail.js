// Server-only invitation delivery. Provider acceptance is not proof of inbox delivery.
// Cloudflare REST uses address/name objects, unlike the Workers email binding.
const EMAIL_PATTERN = /^[^\s<>@]+@[^\s<>@]+\.[^\s<>@]+$/;
const ACCOUNT_PATTERN = /^[a-f0-9]{32}$/i;
const failed = () => ({ status: 'failed', id: null });
const escapeHtml = value => String(value).replace(/[&<>"']/g, char => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[char]));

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
  const name = String(company.name || '');
  const personalMessage = String(invite.personalMessage || '');
  const message = {
    from: config.provider === 'cloudflare'
      ? (config.from.name ? { address: config.from.address, name: config.from.name } : config.from.address)
      : config.from.raw,
    to: [recipient],
    subject: `Uitnodiging voor ${name.replace(/[\r\n]/g, ' ')} in CWS Planning`,
    text: `${personalMessage ? personalMessage + '\n\n' : ''}U bent uitgenodigd voor ${name}. Open ${url} en log in met ${recipient}. De uitnodiging is zeven dagen geldig.`,
    html: `${personalMessage ? '<p>' + escapeHtml(personalMessage).replace(/\n/g, '<br>') + '</p>' : ''}<p>U bent uitgenodigd voor <strong>${escapeHtml(name)}</strong>.</p><p><a href="${escapeHtml(url)}">Uitnodiging openen</a></p><p>Log in met ${escapeHtml(recipient)}. De uitnodiging is zeven dagen geldig.</p>`,
  };
  try {
    const response = await fetch(config.endpoint, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${config.key}`,
        'Content-Type': 'application/json',
        ...(config.provider === 'resend' ? { 'Idempotency-Key': `cws-invitation-${invite.id}` } : {}),
      },
      body: JSON.stringify(message),
      // Never forward the credential or personal invitation to a redirect target.
      redirect: 'manual',
      signal: AbortSignal.timeout(15000),
    });
    if (!response.ok) return failed();
    const result = await response.json();
    if (config.provider === 'resend') {
      return typeof result?.id === 'string' && result.id.trim() ? { status: 'sent', id: result.id.slice(0, 200) } : failed();
    }
    const outcome = result?.result;
    const includesRecipient = values => Array.isArray(values) && values.some(value => typeof value === 'string' && value.toLowerCase() === recipient);
    // A successful HTTP response may still report a suppressed/bounced recipient.
    // Queued means accepted for delivery, never a confirmed inbox receipt.
    const accepted = result?.success === true && typeof outcome?.message_id === 'string' && outcome.message_id.trim()
      && !includesRecipient(outcome.permanent_bounces) && !includesRecipient(outcome.suppressed_recipients)
      && (includesRecipient(outcome.delivered) || includesRecipient(outcome.queued));
    return accepted ? { status: 'sent', id: outcome.message_id.slice(0, 200) } : failed();
  } catch {
    // No automatic retry: Cloudflare's REST contract does not promise deduplication.
    return failed();
  }
}
