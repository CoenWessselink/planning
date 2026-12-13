import {httpError} from './_shared.js';
import {invoiceNumber} from './_billing_pdf.js';

const adapters = {
  material: {prefix: 'CWS_PLATFORM_MATERIAL', path: '/api/platform/customer-summary'},
  weld: {prefix: 'CWS_PLATFORM_WELD', path: '/api/v1/platform/customer-summary'}
};

function validatedSummary(value, companyId) {
  if (!value || value.companyId !== companyId ||
      typeof value.name !== 'string' || !value.name.trim() || value.name.length > 300 ||
      typeof value.status !== 'string' || !value.status.trim() || value.status.length > 100) return null;
  const {name, status, planKey, seatLimit, activeUsers, trialEndsAt} = value;
  if (planKey !== null && (typeof planKey !== 'string' || planKey.length > 200)) return null;
  if (![seatLimit, activeUsers].every(n => n === null || (Number.isSafeInteger(n) && n >= 0))) return null;
  if (trialEndsAt !== null && (typeof trialEndsAt !== 'string' || trialEndsAt.length > 64 ||
      !Number.isFinite(Date.parse(trialEndsAt)))) return null;
  return {companyId, name, status, planKey, seatLimit, activeUsers, trialEndsAt};
}

// A remote product may omit this extension. Never substitute an empty list
// for an unavailable result, or pass through URLs, contacts or document data.
function invoiceList(rows) {
  if (!Array.isArray(rows) || rows.length > 20) return null;
  const items = [];
  for (const row of rows) {
    if (!row || typeof row.number !== 'string' || !row.number.trim() || row.number.length > 100 ||
        typeof row.issuedAt !== 'string' || row.issuedAt.length > 64 || !Number.isFinite(Date.parse(row.issuedAt)) ||
        typeof row.status !== 'string' || !/^[a-zA-Z0-9_-]{1,60}$/.test(row.status) ||
        !Number.isSafeInteger(row.totalCents) || row.currency !== 'EUR') return null;
    const {number,issuedAt,status,totalCents,currency,mode} = row;
    items.push({number,issuedAt,status,totalCents,currency,mode:['live','test'].includes(mode)?mode:null});
  }
  return items;
}

async function remoteStatus(env, product, companyId, invoices=false) {
  const {prefix, path} = adapters[product];
  const origin = env[prefix + '_ORIGIN'];
  const token = env[prefix + '_TOKEN'];
  if (!origin && !token) return {state: 'unconfigured'};
  if (!origin || !token) return {state: 'unavailable'};
  try {
    const url = new URL(origin);
    if (url.protocol !== 'https:' || url.username || url.password || url.pathname !== '/' ||
        url.search || url.hash) return {state: 'unavailable'};
    url.pathname = path;
    url.searchParams.set('companyId', companyId);
    if (invoices) url.searchParams.set('include','invoices');
    const response = await fetch(url.href, {
      method: 'GET', redirect: 'manual', signal: AbortSignal.timeout(4500),
      headers: {Accept: 'application/json', Authorization: 'Bearer ' + token}
    });
    if (!response.headers.get('content-type')?.includes('application/json')) return {state: 'unavailable'};
    if (response.status === 404) {
      const error = await response.json();
      return {state: (product === 'weld' ? error?.detail : error?.code) === 'COMPANY_NOT_FOUND'
        ? 'missing' : 'unavailable'};
    }
    if (response.status !== 200) {
      return {state: 'unavailable'};
    }
    const payload = await response.json();
    const summary = validatedSummary(payload, companyId);
    if (summary && invoices) summary.invoices = invoiceList(payload.invoices);
    return summary ? {state: 'verified', summary} : {state: 'unavailable'};
  } catch {
    return {state: 'unavailable'};
  }
}

async function planningStatus(db, companyId, invoices) {
  const row = await db.prepare(`SELECT c.id AS companyId,c.name,c.status,c.plan_key AS planKey,
    c.seat_limit AS seatLimit,CASE WHEN c.trial_enabled THEN c.trial_ends_at END AS trialEndsAt,
    (SELECT COUNT(*) FROM cws_memberships m WHERE m.company_id=c.id AND m.active=1
      AND m.access_scope='company') AS activeUsers FROM cws_companies c WHERE c.id=?`).bind(companyId).first();
  if (row && invoices) {
    const {results} = await db.prepare(`SELECT id,issued_at,total_cents,mode,kind FROM cws_billing_invoices
      WHERE company_id=? ORDER BY issued_at DESC,id DESC LIMIT 20`).bind(companyId).all();
    row.invoices = results.map(item=>({
      number:invoiceNumber(item), issuedAt:item.issued_at, status:item.kind, totalCents:item.total_cents,
      currency:'EUR', mode:item.mode
    }));
  }
  return row ? {state: 'verified', summary: row} : {state: 'missing'};
}

export async function readProductStatuses(db, env, customer, {invoices=false}={}) {
  const products = ['planning', 'material', 'weld'];
  const statuses = await Promise.all(products.map(product => {
    const id = customer[product + '_id'];
    if (!id) return {state: 'unlinked'};
    return product === 'planning' ? planningStatus(db, id, invoices) : remoteStatus(env, product, id, invoices);
  }));
  return Object.fromEntries(products.map((product, index) => [product, statuses[index]]));
}

export async function validateNewRemoteLinks(env, products, existing) {
  await Promise.all(Object.keys(adapters).map(async product => {
    const id = products[product];
    if (!id || id === existing?.[product + '_id']) return;
    const {state} = await remoteStatus(env, product, id);
    if (state === 'missing') throw httpError('Productomgeving niet gevonden.', 409, 'PRODUCT_COMPANY_UNKNOWN');
    if (state === 'unavailable') throw httpError('De productomgeving kan nu niet worden gecontroleerd.', 503, 'PRODUCT_LOOKUP_UNAVAILABLE');
  }));
}
