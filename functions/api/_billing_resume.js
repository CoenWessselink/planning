import { billingPlan, getCompanyOrder, hash, normalizeBillingAddress, orderView, parseJson, startCheckout, eventStatement } from './_billing.js';
import { reconcilePayment } from './_billing_lifecycle.js';
import { cleanString, httpError } from './_validation.js';
import { assertLegalConsent, legalEvidence, insertLegalEvidence } from './_legal.js';
import { language } from './_navigation.js';

const retryable=new Set(['failed','canceled','expired']);
export async function resumeCheckout(scope,env,body){
  const {db,tenantId,identity}=scope;
  if(!['pending','active'].includes(scope.company.status))throw httpError('Dit bedrijf kan momenteel geen abonnement afsluiten.',409,'COMPANY_NOT_BILLABLE');
  let order=await getCompanyOrder(db,tenantId,body.resumeOrderId);
  if(order.last_error_code==='PREVIOUS_PAYMENT_REVIEW_REQUIRED')throw httpError('Een eerdere betaalpoging vereist controle. Maak geen nieuwe betaling aan.',409,'PREVIOUS_PAYMENT_REVIEW_REQUIRED');
  const key=cleanString(body.idempotencyKey,{max:100,min:16,pattern:/^[A-Za-z0-9_-]+$/,allowEmpty:false,field:'Bestelkenmerk'});
  if(order.sequence_type==='recurring')throw httpError('Beheer deze termijnbetaling via het abonnement.',409,'RENEWAL_RETRY_UNSUPPORTED');
  // Replaying the same resume action must never create another attempt, even
  // when the just-created attempt has already failed at the provider.
  if(order.resume_key===key)return startCheckout(scope,env,{...body,planId:order.plan_id,idempotencyKey:order.request_key});
  if(order.payment_id)order=await reconcilePayment(db,env,order.payment_id,{expectedCompanyId:tenantId});
  if(order.last_error_code==='PREVIOUS_PAYMENT_REVIEW_REQUIRED')throw httpError('Een eerdere betaalpoging vereist controle. Maak geen nieuwe betaling aan.',409,'PREVIOUS_PAYMENT_REVIEW_REQUIRED');
  if(!order.payment_id)throw httpError('De vorige betaalpoging is nog niet bevestigd bij de provider. Controleer eerst de bestaande bestelling.',409,'PAYMENT_REVIEW_REQUIRED');
  if(order.paid_at||!retryable.has(order.status)){
    if(order.payment_id)return{ok:true,orderId:order.id,checkoutUrl:orderView(order).checkoutUrl,mode:order.mode,status:order.status};
    throw httpError('De vorige betaalpoging wordt nog gecontroleerd. Vernieuw eerst de bestelstatus.',409,'PAYMENT_REVIEW_REQUIRED');
  }
  const {view,runtime,config,legal}=await billingPlan(db,env,order.plan_id);
  if(runtime.mode!==order.mode)throw httpError('De betaalmodus van deze bestelling is niet actief.',409,'BILLING_MODE_MISMATCH');
  if(body.planId!==order.plan_id)throw httpError('Hervatten behoudt het gekozen pakket. Gebruik de oorspronkelijke bestelling.',409,'RESUME_PLAN_MISMATCH');
  const storedPlan=parseJson(order.plan_snapshot_json);
  if(view.totalCents!==order.total_cents||view.amountCents!==order.amount_cents||view.taxRateBps!==order.tax_rate_bps||view.currency!==order.currency||view.paymentType!==storedPlan.paymentType||view.interval!==storedPlan.interval||view.seatLimit!==storedPlan.seatLimit||JSON.stringify(view.moduleIds)!==JSON.stringify(storedPlan.moduleIds))throw httpError('Het pakket is gewijzigd sinds deze bestelling. Laat de bestelling eerst beoordelen.',409,'ORDER_PRICE_CHANGED');
  const billing=normalizeBillingAddress(body.billing,{accountEmail:identity.email});
  if(billing.country!==config.seller.country)throw httpError('Voor een buitenlands factuuradres is een offerte op maat nodig.',400,'BILLING_COUNTRY_REVIEW_REQUIRED');
  if(body.acceptTerms!==true||body.termsVersion!==config.terms_version)throw httpError('Accepteer de actuele verkoopvoorwaarden.',400,'TERMS_ACCEPTANCE_REQUIRED');
  assertLegalConsent(legal,body,billing);
  if(view.paymentType==='recurring'&&body.acceptRecurring!==true)throw httpError('Toestemming voor de terugkerende betaling ontbreekt.',400,'RECURRING_CONSENT_REQUIRED');
  const method=cleanString(body.method,{max:40,pattern:/^[a-z][a-z0-9_]+$/,allowEmpty:false,field:'Betaalmethode'});
  const {paymentMethods}=await import('./_billing.js');
  if(!(await paymentMethods(db,env,order.plan_id,billing.country)).methods.some(m=>m.id===method))throw httpError('Deze betaalmethode is niet beschikbaar.',400,'PAYMENT_METHOD_UNAVAILABLE');
  const fingerprint=await hash(JSON.stringify({planId:view.id,billing,method,termsVersion:body.termsVersion,by:identity.email,...(legal?{legalDigest:legal.sha256,acceptBusiness:true}:{})}));
  const timestamp=new Date().toISOString();
  const evidence=await legalEvidence({bundle:legal,orderId:order.id,attemptNo:Number(order.attempt_no)+1,companyId:tenantId,companyName:scope.company.name,identity,billing,plan:view,seller:parseJson(order.seller_snapshot_json),recurring:view.paymentType==='recurring',acceptedAt:timestamp});
  let result;
  try{
    result=await db.batch([
      db.prepare(`INSERT OR IGNORE INTO cws_billing_attempts(order_id,attempt_no,company_id,mode,payment_id,status,method,billing_json)
        SELECT id,attempt_no,company_id,mode,payment_id,status,method,billing_json FROM cws_billing_orders
        WHERE id=? AND company_id=? AND payment_id=? AND attempt_no=? AND status IN('failed','canceled','expired') AND paid_at IS NULL AND (last_error_code IS NULL OR last_error_code<>'PREVIOUS_PAYMENT_REVIEW_REQUIRED')`).bind(order.id,tenantId,order.payment_id,order.attempt_no),
      ...(evidence?[insertLegalEvidence(db,evidence,order)]:[]),
      db.prepare(`UPDATE cws_billing_orders SET attempt_no=attempt_no+1,resume_key=?,payment_id=NULL,checkout_url=NULL,status='creating',provider_attempted_at=NULL,provider_key_hash=NULL,provider_created_at=NULL,last_error_code=NULL,billing_json=?,method=?,request_fingerprint=?,plan_snapshot_json=?,terms_version=CASE WHEN ? IS NULL THEN ? ELSE terms_version END,consent_at=CASE WHEN ? IS NULL THEN ? ELSE consent_at END,legal_acceptance_id=COALESCE(?,legal_acceptance_id),updated_at=?
        WHERE id=? AND company_id=? AND payment_id=? AND attempt_no=? AND status IN('failed','canceled','expired') AND paid_at IS NULL AND (last_error_code IS NULL OR last_error_code<>'PREVIOUS_PAYMENT_REVIEW_REQUIRED')`).bind(key,JSON.stringify(billing),method,fingerprint,JSON.stringify({...storedPlan,language:language(body.language,language(storedPlan.language))}),evidence?.id||null,body.termsVersion,evidence?.id||null,timestamp,evidence?.id||null,timestamp,order.id,tenantId,order.payment_id,order.attempt_no)
    ]);
  }catch(error){
    if(/UNIQUE constraint/i.test(String(error?.message)))throw httpError('Er staat al een andere betaling open. Bekijk eerst de bestelstatus.',409,'CHECKOUT_ALREADY_OPEN');
    throw error;
  }
  if(!Number(result.at(-1)?.meta?.changes??result.at(-1)?.changes))throw httpError('Deze bestelling is inmiddels gewijzigd. Vernieuw de bestelstatus.',409,'ORDER_CHANGED');
  await eventStatement(db,tenantId,order.id,'checkout_resumed',{by:identity.email,previousPaymentId:order.payment_id,attemptNo:Number(order.attempt_no)+1}).run();
  return startCheckout(scope,env,{...body,idempotencyKey:order.request_key});
}
