import {hash} from './_billing.js';
import {httpError, normalizeEmail} from './_validation.js';

const fromHex = value => Uint8Array.from(value.match(/../g), pair => parseInt(pair,16));
const encode = value => btoa(String.fromCharCode(...new Uint8Array(value)));
const decode = value => Uint8Array.from(atob(value), char => char.charCodeAt(0));

export function newDraftId() {
  return Array.from(crypto.getRandomValues(new Uint8Array(32)), byte => byte.toString(16).padStart(2,'0')).join('');
}
export const draftLookup = (draftId, accountEmail) => hash('checkout-draft:' + draftId + ':' + accountEmail);
const billingKey = draftId => crypto.subtle.importKey('raw',fromHex(draftId),'AES-GCM',false,['encrypt','decrypt']);

export async function sealDraft(draftId, billing) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = new TextEncoder().encode(JSON.stringify(billing));
  const encrypted = await crypto.subtle.encrypt({name:'AES-GCM',iv}, await billingKey(draftId), data);
  return encode(iv) + '.' + encode(encrypted);
}
export async function openDraft(draftId, sealed) {
  const [iv, encrypted] = sealed.split('.');
  const data = await crypto.subtle.decrypt({name:'AES-GCM',iv:decode(iv)}, await billingKey(draftId), decode(encrypted));
  return JSON.parse(new TextDecoder().decode(data));
}

// A final confirmation in two tabs must yield one tenant and one order. Billing
// still checks the chosen plan, reviewed evidence and payload fingerprint.
export async function claimDraft(scope, draftId, mode) {
  const {db, identity, tenantId} = scope;
  if (typeof draftId !== 'string' || !/^[a-f0-9]{64}$/.test(draftId)) throw draftUnavailable();
  const lookup = await draftLookup(draftId,normalizeEmail(identity.email));
  const requestKey = 'draft-' + lookup;
  const now = Math.floor(Date.now()/1000);
  const claimed = await db.prepare(`UPDATE cws_checkout_drafts SET company_id=?, mode=?
    WHERE lookup_hash=? AND expires_at>? AND (company_id IS NULL OR (company_id=? AND mode=?)) RETURNING lookup_hash`)
    .bind(tenantId,mode,lookup,now,tenantId,mode).first();
  if (!claimed) {
    // A retry after expiration can still recover an existing order. It may
    // never turn an expired draft into a new purchase for another company.
    const existing = await db.prepare('SELECT id FROM cws_billing_orders WHERE company_id=? AND mode=? AND request_key=? AND created_by=?')
      .bind(tenantId,mode,requestKey,identity.email).first();
    if (!existing) throw draftUnavailable();
  }
  return {lookup,requestKey};
}

export const draftUnavailable = () => httpError('Deze bestelgegevens zijn verlopen of horen bij een andere gebruiker of bedrijfsomgeving.',404,'CHECKOUT_DRAFT_UNAVAILABLE');
