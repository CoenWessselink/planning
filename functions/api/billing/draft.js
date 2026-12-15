import {catalog, hash, normalizeBillingAddress} from '../_billing.js';
import {draftLookup, newDraftId, sealDraft} from '../_checkout_draft.js';
import {assertSameOrigin, errorResponse, json, optionsResponse} from '../_shared.js';
import {httpError, normalizeEmail, readJsonBody} from '../_validation.js';

const lifetime = 60 * 60;
const perHour = 12;

export async function onRequestPost({request, env}) {
  try {
    assertSameOrigin(request,env);
    const body = await readJsonBody(request,8192);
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
