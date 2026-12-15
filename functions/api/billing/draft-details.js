import {draftLookup, draftUnavailable, openDraft} from '../_checkout_draft.js';
import {assertSameOrigin, errorResponse, json, optionsResponse, requireIdentity} from '../_shared.js';
import {httpError, normalizeEmail, readJsonBody} from '../_validation.js';

export async function onRequestPost(context) {
  try {
    assertSameOrigin(context.request,context.env);
    const identity = await requireIdentity(context);
    const {draftId} = await readJsonBody(context.request,1024) || {};
    if (typeof draftId !== 'string' || !/^[a-f0-9]{64}$/.test(draftId)) throw draftUnavailable();
    const lookup = await draftLookup(draftId,normalizeEmail(identity.email));
    const row = await context.env.DB.prepare('SELECT plan_id,sealed_billing,company_id,order_id FROM cws_checkout_drafts WHERE lookup_hash=? AND expires_at>?')
      .bind(lookup,Math.floor(Date.now()/1000)).first();
    if (!row) throw draftUnavailable();
    if (row.order_id) return json({ok:true,companyId:row.company_id,orderId:row.order_id});
    const {orderPreference,...billing}=await openDraft(draftId,row.sealed_billing);
    return json({ok:true,planId:row.plan_id,billing,...(orderPreference?{method:orderPreference.method}:{})});
  } catch (error) {
    return errorResponse(error.status ? error : httpError('Uw bestelgegevens konden niet worden opgehaald. Probeer het opnieuw.',503,'CHECKOUT_DRAFT_STORAGE'));
  }
}
export function onRequestOptions() { return optionsResponse('POST,OPTIONS'); }
export function onRequest() { return json({ok:false,error:'Method not allowed.'},405,{Allow:'POST,OPTIONS'}); }
