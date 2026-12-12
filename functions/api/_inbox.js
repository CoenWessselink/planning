import { invitationMailConfigured, sendInboxEmail } from './_mail.js';

const defaultRecipient = 'info@cws-planning.nl';
const emailPattern = /^[^\s<>@]+@[^\s<>@]+\.[^\s<>@]+$/;
const kinds = new Set(['contact', 'demo', 'support', 'support_reply']);
const statuses = new Set(['pending', 'sending', 'sent', 'failed', 'not_configured']);
const result = status => ({ status, accepted: status === 'sent', deliveryConfirmed: false });
const readable = value => String(value ?? '').replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/g, '');

function recipient(env) {
  const address = String(env.CWS_INBOX_EMAIL ?? defaultRecipient).trim().toLowerCase();
  return address.length <= 254 && emailPattern.test(address) ? address : '';
}

// Add this statement to the transaction that creates the source record. No
// submitted field can change the recipient or create a delivery on its own.
export function inboxNotificationStatement(db, env, kind, sourceId) {
  if (!kinds.has(kind) || !/^[a-zA-Z0-9_-]{1,80}$/.test(sourceId)) throw new Error('Invalid internal notification reference.');
  return db.prepare('INSERT INTO cws_inbox_notifications(id,source_kind,source_id,recipient) VALUES(?,?,?,?)')
    .bind(`${kind}:${sourceId}`, kind, sourceId, recipient(env));
}

async function messageFor(db, notification) {
  const id = notification.source_id;
  if (notification.source_kind === 'contact' || notification.source_kind === 'demo') {
    const row = await db.prepare('SELECT * FROM cws_enquiries WHERE id=?').bind(id).first();
    if (!row) return null;
    const label = notification.source_kind === 'demo' ? 'Demo request' : 'Contact request';
    return {
      subject: `CWS Planning — ${label}: ${row.company || row.name}`,
      text: `${label} for CWS Planning\n\nName: ${row.name}\nCompany: ${row.company || 'Not provided'}\nEmail: ${row.email}\nSubject: ${row.interest}\nReference: ${id}\n\n${row.message}\n\nYou can review this request in the platform administration area.`,
    };
  }
  if (notification.source_kind === 'support') {
    const row = await db.prepare('SELECT t.*,c.name AS company_name FROM cws_support_tickets t JOIN cws_companies c ON c.id=t.company_id WHERE t.id=?').bind(id).first();
    if (!row) return null;
    return {
      subject: `CWS Planning — Support: ${row.subject}`,
      text: `New support ticket for CWS Planning\n\nCompany: ${row.company_name}\nEmail: ${row.created_by}\nPriority: ${row.priority}\nSubject: ${row.subject}\nReference: ${id}\n\n${row.description}\n\nYou can review this ticket in the support section of the platform administration area.`,
    };
  }
  const row = await db.prepare('SELECT n.body,n.created_by,n.ticket_id,t.subject,c.name AS company_name FROM cws_support_notes n JOIN cws_support_tickets t ON t.id=n.ticket_id JOIN cws_companies c ON c.id=t.company_id WHERE n.id=? AND n.internal=0').bind(id).first();
  if (!row) return null;
  return {
    subject: `CWS Planning — Support reply: ${row.subject}`,
    text: `A customer has replied to a CWS Planning support ticket.\n\nCompany: ${row.company_name}\nEmail: ${row.created_by}\nSubject: ${row.subject}\nTicket: ${row.ticket_id}\nReply: ${id}\n\n${row.body}\n\nThis reply has been added to the support ticket.`,
  };
}

export async function deliverInboxNotification(db, env, notificationId) {
  try {
    const notification = await db.prepare('SELECT * FROM cws_inbox_notifications WHERE id=?').bind(notificationId).first();
    if (!notification || !kinds.has(notification.source_kind) || !statuses.has(notification.status)) return result('not_sent');
    if (notification.status !== 'pending') return result(notification.status);
    if (!notification.recipient || !invitationMailConfigured(env)) return result('not_configured');
    const message = await messageFor(db, notification);
    if (!message) return result('not_sent');
    const claimId = crypto.randomUUID();
    const claim = await db.prepare("UPDATE cws_inbox_notifications SET status='sending',claim_id=?,attempted_at=? WHERE id=? AND status='pending'")
      .bind(claimId, new Date().toISOString(), notification.id).run();
    if (!Number(claim.meta?.changes ?? claim.changes)) {
      const current = await db.prepare('SELECT status FROM cws_inbox_notifications WHERE id=?').bind(notification.id).first();
      return result(statuses.has(current?.status) ? current.status : 'sending');
    }
    const delivery = await sendInboxEmail(env, { recipient: notification.recipient, notificationId: notification.id,
      subject: readable(message.subject), text: readable(message.text) });
    await db.prepare("UPDATE cws_inbox_notifications SET status=?,message_id=?,completed_at=? WHERE id=? AND status='sending' AND claim_id=?")
      .bind(delivery.status, delivery.id, new Date().toISOString(), notification.id, claimId).run();
    return result(delivery.status);
  } catch {
    // The business record has already committed. Keep an uncertain claim, do
    // not retry, and never leak provider details or turn intake into a failure.
    return result('sending');
  }
}

export async function scheduleInboxNotification(context, db, notificationId) {
  if (!invitationMailConfigured(context.env || {})) return;
  const delivery = deliverInboxNotification(db, context.env || {}, notificationId);
  if (typeof context.waitUntil === 'function') {
    try { context.waitUntil(delivery); return; } catch { /* Await the same attempt, never start another. */ }
  }
  await delivery;
}
