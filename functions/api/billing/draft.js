import {queueOrganic} from '../_organic.js';
import {catalog, hash, normalizeBillingAddress, startCheckout, checkoutUrl} from '../_billing.js';
import {draftLookup, newDraftId, sealDraft} from '../_checkout_draft.js';
import {assertSameOrigin, errorResponse, json, optionsResponse} from '../_shared.js';
import {httpError, normalizeEmail, readJsonBody} from '../_validation.js';

const lifetime = 60 * 60;
const perHour = 12;

// A random receipt can only read minimal payment progress. It never authenticates
// the buyer or selects an existing workspace. The provider webhook grants access.
async function purchaseKey(token){
  if(typeof token!=='string'||!/^[a-f0-9]{64}$/.test(token))throw httpError('Ongeldige betaalreferentie.',400,'INVALID_RECEIPT');
  return 'guest-'+await hash('planning:payment:'+token);
}
async function receipt(db,token,context,signal){
  const key=await purchaseKey(token);
  const row=await db.prepare(`SELECT o.status,o.mode,o.company_id,o.chargeback_cents,o.refunded_cents,o.total_cents,
    c.status AS company_status, mail.status AS mail_status, m.active
    FROM cws_billing_orders o JOIN cws_companies c ON c.id=o.company_id
    LEFT JOIN cws_memberships m ON m.company_id=o.company_id AND m.email=o.created_by AND m.role='admin'
    LEFT JOIN cws_billing_invoices i ON i.order_id=o.id AND i.kind='invoice'
    LEFT JOIN cws_billing_invoice_mail mail ON mail.invoice_id=i.id
    WHERE o.company_id=? AND o.request_key=?`).bind('co_pay_'+key.slice(6,38),key).first();
  if(!row)throw httpError('Betaling niet gevonden.',404,'RECEIPT_UNKNOWN');
  if(['canceled','failed','expired'].includes(row.status)||row.chargeback_cents>0||row.refunded_cents>=row.total_cents)
    return json({ok:true,status:'stopped'});
  if(row.mode==='live' && row.status==='paid' && row.company_status==='active' && row.active===1){
    queueOrganic(context,key,signal);
    return json({ok:true,status:'paid',companyId:row.company_id,mailed:row.mail_status==='sent'});
  }
  return json({ok:true,status:'pending'});
}

async function pay(env,body,offer,billing,accountEmail,bucket,now){
  const db=env.DB;
  if(!offer.checkoutAvailable || offer.mode!=='live' || String(env.CWS_SIGNUP_ENABLED)!=='true')
    throw httpError('Online bestellen is momenteel niet beschikbaar.',503,'CHECKOUT_CLOSED');
  const plan=offer.plans.find(p=>p.id===body.planId);
  if(body.totalCents!==plan.totalCents || body.interval!==plan.interval)
    throw httpError('Het abonnement is gewijzigd. Controleer uw bestelling opnieuw.',409,'PLAN_CHANGED');
  if(offer.legal && body.acceptBusiness!==true)throw httpError('Bevestig uw bevoegdheid.',400,'BUSINESS_DECLARATION_REQUIRED');
  if(plan.paymentType==='recurring' && body.acceptRecurring!==true)throw httpError('Bevestig de automatische vervolgbetalingen.',400,'RECURRING_CONSENT_REQUIRED');
  const key=await purchaseKey(body.receipt);
  const id='co_pay_'+key.slice(6,38);
  const fingerprint=await hash(JSON.stringify([accountEmail,billing,body.planId,body.method,body.termsVersion,body.totalCents,body.interval]));
  const marker=JSON.stringify({_pendingPurchase:fingerprint});
  // No membership or app state until verified settlement. The unique reservation
  // serializes retries and enforces the same anonymous intake limit as drafts.
  await db.batch([
    db.prepare('DELETE FROM cws_checkout_drafts WHERE expires_at<=?').bind(now),
    db.prepare(`INSERT OR IGNORE INTO cws_checkout_drafts(lookup_hash,plan_id,origin_bucket,expires_at)
      SELECT ?,?,?,? WHERE (SELECT count(*) FROM cws_checkout_drafts WHERE origin_bucket=?)<?`)
      .bind(key,body.planId,bucket,now+lifetime,bucket,perHour),
    db.prepare(`INSERT OR IGNORE INTO cws_companies(id,slug,name,status,contact_email,settings_json)
      SELECT ?,?,?,'pending',?,? WHERE changes()=1`).bind(id,'pay-'+id.slice(7),billing.name,accountEmail,marker)
  ]);
  const company=await db.prepare('SELECT * FROM cws_companies WHERE id=?').bind(id).first();
  if(!company)throw httpError('Probeer het later opnieuw.',429,'CHECKOUT_DRAFT_RATE_LIMIT');
  if(company.settings_json!==marker || company.status!=='pending' || company.contact_email!==accountEmail)
    throw httpError('Controleer de status van uw eerdere betaling.',409,'PURCHASE_CONFLICT');
  const result=await startCheckout({db,tenantId:id,company,identity:{email:accountEmail,unverifiedPurchase:true},receipt:body.receipt},env,
    {planId:body.planId,totalCents:body.totalCents,interval:body.interval,method:body.method,language:body.language,billing,idempotencyKey:key,termsVersion:body.termsVersion,
     acceptTerms:body.acceptTerms,acceptBusiness:body.acceptBusiness,acceptRecurring:body.acceptRecurring,legalDigest:body.legalDigest});
  if(!result.checkoutUrl)return receipt(db,body.receipt);
  return json({ok:true,checkoutUrl:checkoutUrl(result.checkoutUrl,body.method)});
}

export async function onRequestPost(context) {
  const {request,env}=context;
  try {
    assertSameOrigin(request,env);
    const body = await readJsonBody(request,8192);
    if(body?.action==='receipt')return await receipt(env.DB,body.receipt,context,body.organic);
    if (!body?.billing || typeof body.billing !== 'object' || Array.isArray(body.billing) ||
        Object.values(body.billing).some(value => typeof value !== 'string') || typeof body.accountEmail !== 'string') {
      throw httpError('Controleer uw gegevens voordat u verdergaat.',400,'CHECKOUT_DRAFT_INVALID');
    }
    const accountEmail = normalizeEmail(body.accountEmail);
    const billing = normalizeBillingAddress(body.billing,{accountEmail});
    const offer = await catalog(env.DB,env);
    if (!offer.orderIntakeAvailable || !offer.plans.some(plan => plan.id === body.planId && plan.enabled && plan.amountCents > 0)) {
      throw httpError('Dit abonnement is momenteel niet beschikbaar. Controleer de pakketkeuze.',409,'CHECKOUT_PLAN_UNAVAILABLE');
    }
    if(body.acceptTerms!==true || body.termsVersion!==offer.termsVersion || (offer.legal && body.legalDigest!==offer.legal.sha256))
      throw httpError('Accepteer de actuele verkoopvoorwaarden.',400,'TERMS_ACCEPTANCE_REQUIRED');
    if(typeof body.method!=='string' || !/^[a-z][a-z0-9_]{0,40}$/.test(body.method))
      throw httpError('Kies een betaalmethode.',400,'PAYMENT_METHOD_REQUIRED');
    if (billing.country !== 'NL') throw httpError('Online bestellen is beschikbaar voor Nederlandse factuuradressen.',400,'BILLING_COUNTRY_UNSUPPORTED');
    if (offer.legal && billing.registrationId && !/^\d{8}$/.test(billing.registrationId)) {
      throw httpError('Vul uw KvK-nummer van acht cijfers in.',400,'BUSINESS_REGISTRATION_REQUIRED');
    }

    const now = Math.floor(Date.now()/1000);
    const ip = request.headers.get('CF-Connecting-IP') || 'local';
    const bucket = await hash('checkout:' + Math.floor(now/lifetime) + ':' + ip);
    if(body.action==='pay')return await pay(env,body,offer,billing,accountEmail,bucket,now);
    const draftId = newDraftId();
    const [lookup, sealed] = await Promise.all([draftLookup(draftId,accountEmail),sealDraft(draftId,{...billing,orderPreference:{method:body.method,termsVersion:offer.termsVersion,legalDigest:offer.legal?.sha256,reviewedAt:now}})]);
    // The limit check and insert share one SQL statement, including concurrent submissions.
    const [, inserted] = await env.DB.batch([
      env.DB.prepare('DELETE FROM cws_checkout_drafts WHERE expires_at<=?').bind(now),
      env.DB.prepare(`INSERT INTO cws_checkout_drafts(lookup_hash,sealed_billing,plan_id,origin_bucket,expires_at)
        SELECT ?,?,?,?,? WHERE (SELECT count(*) FROM cws_checkout_drafts WHERE origin_bucket=?)<?`)
        .bind(lookup,sealed,body.planId,bucket,now+lifetime,bucket,perHour),
    ]);
    if (!inserted.meta.changes) throw httpError('Er zijn meerdere bestelformulieren verstuurd. Probeer het later opnieuw.',429,'CHECKOUT_DRAFT_RATE_LIMIT');
    return json({ok:true,draftId},201);
  } catch (error) {
    return errorResponse(error.status ? error : httpError('Uw bestelgegevens konden niet worden bewaard. Probeer het opnieuw.',503,'CHECKOUT_DRAFT_STORAGE'));
  }
}
export function onRequestOptions() { return optionsResponse('POST,OPTIONS'); }
export function onRequest() { return json({ok:false,error:'Method not allowed.'},405,{Allow:'POST,OPTIONS'}); }
