import { dispatchBillingMail, invoiceMailView } from './_billing_email.js';
import { DEFAULT_STATE_JSON } from './_shared.js';
import { deliverCompanyWelcome } from './_welcome.js';
import { language } from './_navigation.js';
import { acceptedLegalEvidence } from './_legal.js';
import { httpError } from './_validation.js';
import { addPeriod, cents, eventStatement, findProviderRecord, getCompanyOrder, hash, mollie, mollieSubscriptionInterval, money, orderView, parseJson, PAYMENT_PATTERN, runtimeBilling, webhookToken } from './_billing.js';

const now=()=>new Date().toISOString();
const paidStates=new Set(['paid']);
const validStatuses=new Set(['open','pending','authorized','paid','canceled','expired','failed']);
function modeMatches(env,mode){if(runtimeBilling(env).mode!==mode)throw httpError('De betaalmodus van deze bestelling is niet actief.',409,'BILLING_MODE_MISMATCH');}
function providerId(value,prefix){if(!new RegExp(`^${prefix}_[A-Za-z0-9]{5,80}$`).test(String(value||'')))throw httpError('Ongeldige betaalproviderregistratie.',502,'PAYMENT_PROVIDER_ID_INVALID');return String(value);}
function verifiedTime(value){const d=new Date(value);if(!value||!Number.isFinite(d.getTime()))throw httpError('Betaaldatum ontbreekt bij de provider.',502,'PAYMENT_DATE_INVALID');return d.toISOString();}
function verifiedSubscription(sub,remote,{startDate,method,mandateId}={}){
  const plan=parseJson(sub.plan_snapshot_json),interval=mollieSubscriptionInterval(plan.interval),expectedMandateId=mandateId||sub.mandate_id;
  providerId(remote?.id,'sub');
  if(plan.paymentType!=='recurring'||(sub.provider_subscription_id&&remote.id!==sub.provider_subscription_id)||
    (remote.customerId&&remote.customerId!==sub.provider_customer_id)||(remote.mode&&remote.mode!==sub.mode)||
    remote.metadata?.cwsSubscriptionId!==sub.id||remote.metadata?.cwsCompanyId!==sub.company_id||
    remote.amount?.currency!==plan.currency||cents(remote.amount?.value)!==plan.totalCents||remote.interval!==interval||
    (startDate&&remote.startDate!==startDate)||(method&&remote.method!=null&&remote.method!==method)||
    (expectedMandateId&&remote.mandateId!=null&&remote.mandateId!==expectedMandateId)||
    !['pending','active','canceled','completed','suspended'].includes(remote.status)){
    throw httpError('Abonnementsgegevens komen niet overeen met de betaalafspraak.',502,'SUBSCRIPTION_MISMATCH');
  }
  // The documented response permits method:null and an absent/null mandateId.
  // A concrete conflicting value fails verification; the request still fixes
  // the mandate after its status, method and customer-not-present scope check.
  if(remote.nextPaymentDate!=null&&(!/^\d{4}-\d{2}-\d{2}$/.test(remote.nextPaymentDate)||verifiedTime(remote.nextPaymentDate).slice(0,10)!==remote.nextPaymentDate)){
    throw httpError('De volgende incassodatum van de provider is ongeldig.',502,'SUBSCRIPTION_DATE_INVALID');
  }
  return remote;
}
async function refreshSubscription(db,env,sub){
  const remote=verifiedSubscription(sub,await mollie(env,`customers/${providerId(sub.provider_customer_id,'cst')}/subscriptions/${providerId(sub.provider_subscription_id,'sub')}`));
  // Mollie can adjust the next collection after a retry and does not send
  // subscription-status webhooks. Never derive that date from our own clock.
  // An active provider schedule does not clear an unpaid local renewal.
  await db.prepare(`UPDATE cws_billing_subscriptions SET
    status=CASE WHEN canceled_at IS NOT NULL THEN status WHEN ? IN('canceled','completed','suspended') THEN ? WHEN status='past_due' THEN status ELSE ? END,
    canceled_at=CASE WHEN ? IN('canceled','completed') THEN COALESCE(canceled_at,?) ELSE canceled_at END,
    next_payment_date=CASE WHEN canceled_at IS NOT NULL OR ? IN('canceled','completed') THEN NULL ELSE ? END,updated_at=? WHERE id=?`)
    .bind(remote.status,remote.status,remote.status,remote.status,now(),remote.status,remote.nextPaymentDate||null,now(),sub.id).run();
  return remote;
}
async function recordInvoice(db,env,order,kind='invoice',refundedTotal=0){
  const plan=parseJson(order.plan_snapshot_json),seller=parseJson(order.seller_snapshot_json),billing=parseJson(order.billing_json);
  const snapshot={seller,billing,...(order.company_id.startsWith('co_pay_') && order.request_key?.startsWith('guest-') && order.mode==='live' && kind==='invoice' && billing.email===order.created_by ? {setup:true}:{}),language:language(plan.language),planName:plan.name,interval:plan.interval,currency:order.currency,taxRateBps:order.tax_rate_bps,paymentId:order.payment_id,orderId:order.id,
    paidAt:order.paid_at,accessFrom:order.access_from||null,accessUntil:order.access_until,amountCents:order.amount_cents,taxCents:order.tax_cents,totalCents:order.total_cents,mode:order.mode,kind};
  if(kind==='credit'){
    // Calculate the incremental credit in one SQLite statement. Two concurrent
    // webhook deliveries cannot both credit the same cumulative refund amount.
    const cumulativeNet=Math.round(refundedTotal*order.amount_cents/order.total_cents);
    await db.prepare(`WITH prior AS (
      SELECT COALESCE(-SUM(total_cents),0) AS gross,COALESCE(-SUM(amount_cents),0) AS net
      FROM cws_billing_invoices WHERE order_id=? AND kind='credit')
      INSERT OR IGNORE INTO cws_billing_invoices(company_id,order_id,kind,mode,source_key,amount_cents,tax_cents,total_cents,snapshot_json)
      SELECT ?,?,'credit',?,?, -(?-net),-(?-gross)+(?-net),-(?-gross),? FROM prior WHERE ?>gross`)
      .bind(order.id,order.company_id,order.id,order.mode,'refund:'+order.payment_id+':'+refundedTotal,cumulativeNet,refundedTotal,cumulativeNet,refundedTotal,JSON.stringify(snapshot),refundedTotal).run();
    await dispatchOrderMail(db,env,order);
    return;
  }
  // An ignored duplicate can still advance SQLite AUTOINCREMENT. Check the
  // unique source in the same write statement, before allocating a number.
  const sourceKey='payment:'+order.payment_id;
  await db.prepare(`INSERT INTO cws_billing_invoices(company_id,order_id,kind,mode,source_key,amount_cents,tax_cents,total_cents,snapshot_json)
    SELECT ?,?,?,?,?,?,?,?,? WHERE NOT EXISTS (SELECT 1 FROM cws_billing_invoices WHERE source_key=?)`)
    .bind(order.company_id,order.id,kind,order.mode,sourceKey,order.amount_cents,order.tax_cents,order.total_cents,JSON.stringify(snapshot),sourceKey).run();
  await dispatchOrderMail(db,env,order);
}
async function dispatchOrderMail(db,env,order){
  try{await dispatchBillingMail(db,env,{mode:order.mode,companyId:order.company_id,orderId:order.id});}
  catch{/* Durable outbox retries independently; email cannot undo paid access. */}
}
async function settleEntitlements(db,env,order,payment){
  const plan=parseJson(order.plan_snapshot_json);
  const paidAt=verifiedTime(payment.paidAt);
  // Exclude this payment so duplicate delivery cannot extend its paid term again.
  const prior=await db.prepare("SELECT MAX(access_until) AS until FROM cws_billing_orders WHERE company_id=? AND mode=? AND id<>? AND paid_at IS NOT NULL AND chargeback_cents=0 AND refunded_cents<total_cents").bind(order.company_id,order.mode,order.id).first();
  // A recurring charge pays its own billing period. Delayed or out-of-order
  // webhook delivery must not append an older renewal after a newer one.
  const start=order.access_from||(order.sequence_type==='recurring'
    ? verifiedTime(order.provider_created_at||payment.createdAt||payment.paidAt)
    : prior?.until&&Date.parse(prior.until)>Date.parse(paidAt)?prior.until:paidAt);
  const until=addPeriod(start,plan.interval);
  const reversed=order.chargeback_cents>0||order.refunded_cents>=order.total_cents;
  const fulfillment=reversed?'revoked':order.mode==='test'?'test_completed':'fulfilled';
  const statements=[db.prepare(`UPDATE cws_billing_orders SET paid_at=COALESCE(paid_at,?),
    access_from=CASE WHEN access_until IS NULL THEN COALESCE(access_from,?) ELSE access_from END,access_until=COALESCE(access_until,?),
    fulfillment_status=CASE WHEN last_error_code='PREVIOUS_PAYMENT_REVIEW_REQUIRED' THEN 'review_required' ELSE ? END,
    last_error_code=CASE WHEN last_error_code='PREVIOUS_PAYMENT_REVIEW_REQUIRED' THEN last_error_code ELSE NULL END,updated_at=?
    WHERE id=? AND status='paid' AND payment_id=? AND attempt_no=?`).bind(paidAt,start,until,fulfillment,now(),order.id,payment.id,Number(order.attempt_no)||1)];
  if(order.mode==='live')statements.push(db.prepare(`UPDATE cws_companies SET
    status=CASE WHEN status='pending' THEN 'active' ELSE status END,
    seat_limit=?,module_ids_json=?,plan_key=?,billing_status=CASE WHEN EXISTS(
      SELECT 1 FROM cws_billing_subscriptions WHERE (first_order_id=? OR provider_subscription_id=?) AND canceled_at IS NOT NULL
    ) THEN 'canceled' ELSE 'active' END,
    billing_access_until=(SELECT access_until FROM cws_billing_orders WHERE id=?),updated_at=?
    WHERE id=? AND EXISTS(SELECT 1 FROM cws_billing_orders WHERE id=? AND status='paid' AND chargeback_cents=0 AND refunded_cents<total_cents AND access_until IS NOT NULL)
    AND (billing_access_until IS NULL OR billing_access_until<=(SELECT access_until FROM cws_billing_orders WHERE id=?))
    AND ? >= (SELECT COUNT(*) FROM cws_reserved_company_seats WHERE company_id=?)`).bind(plan.seatLimit,JSON.stringify(plan.moduleIds),plan.id,order.id,order.provider_subscription_id,order.id,now(),order.company_id,order.id,order.id,plan.seatLimit,order.company_id));
  const guest=!reversed && order.mode==='live' && order.company_id.startsWith('co_pay_') && order.request_key?.startsWith('guest-');
  const separate=guest && parseJson(order.billing_json).email!==order.created_by;
  if(guest){
    // Consume this marker exactly once. Replayed callbacks cannot restore a
    // removed owner, reset settings, or overwrite work saved after activation.
    const settings=separate?{_welcomeEmail:{version:1,status:'pending',paid:true,language:language(plan.language),recipient:order.created_by}}:{};
    statements.push(
      db.prepare(`UPDATE cws_companies SET settings_json=? WHERE id=? AND status='active'
        AND json_type(settings_json,'$._pendingPurchase')='text' AND contact_email=?
        AND EXISTS(SELECT 1 FROM cws_billing_orders WHERE id=? AND company_id=? AND payment_id=? AND status='paid'
          AND fulfillment_status='fulfilled' AND chargeback_cents=0 AND refunded_cents<total_cents AND mode='live')
        AND NOT EXISTS(SELECT 1 FROM cws_memberships WHERE company_id=?)`)
        .bind(JSON.stringify(settings),order.company_id,order.created_by,order.id,order.company_id,payment.id,order.company_id),
      db.prepare("INSERT INTO cws_memberships(company_id,email,display_name,role,active) SELECT ?,?,?,'admin',1 WHERE changes()=1")
        .bind(order.company_id,order.created_by,order.created_by.split('@')[0].slice(0,100)),
      db.prepare("INSERT INTO app_state(tenant_id,state_key,state_json,version,updated_by) SELECT ?,'main',?,1,? WHERE changes()=1")
        .bind(order.company_id,DEFAULT_STATE_JSON,order.created_by)
    );
  }
  await db.batch(statements);
  const fresh=await getCompanyOrder(db,order.company_id,order.id);
  await recordInvoice(db,env,fresh);
  if(separate)await deliverCompanyWelcome(db,env,order.company_id,order.created_by,{url:env.CWS_PUBLIC_URL});
  if(!reversed&&order.mode==='live'){
    const effective=await db.prepare('SELECT billing_access_until,(SELECT COUNT(*) FROM cws_reserved_company_seats WHERE company_id=?) AS seats FROM cws_companies WHERE id=?').bind(order.company_id,order.company_id).first();
    if(Number(effective.seats)>plan.seatLimit&&(!effective.billing_access_until||effective.billing_access_until<fresh.access_until)){
      await db.prepare("UPDATE cws_billing_orders SET fulfillment_status='review_required',last_error_code=CASE WHEN last_error_code='PREVIOUS_PAYMENT_REVIEW_REQUIRED' THEN last_error_code ELSE 'PLAN_SEAT_LIMIT_BELOW_USAGE' END WHERE id=?").bind(order.id).run();
      throw httpError('De betaling is ontvangen, maar het aantal actieve gebruikers overschrijdt het pakket. Pas de gebruikers aan en controleer de betaling opnieuw.',409,'ENTITLEMENT_REVIEW_REQUIRED');
    }
  }
  if(!reversed&&plan.paymentType==='recurring'&&order.sequence_type==='first')await ensureSubscription(db,order,fresh,payment);
  return fresh;
}
async function ensureSubscription(db,original,fresh,payment){
  const plan=parseJson(fresh.plan_snapshot_json);
  await db.prepare(`INSERT OR IGNORE INTO cws_billing_subscriptions(id,company_id,mode,plan_id,plan_snapshot_json,seller_snapshot_json,billing_json,provider_customer_id,status,first_order_id,access_until)
    VALUES(?,?,?,?,?,?,?,?,?,?,?)`).bind('sub_'+fresh.id,fresh.company_id,fresh.mode,plan.id,fresh.plan_snapshot_json,fresh.seller_snapshot_json,fresh.billing_json,fresh.provider_customer_id,'pending',fresh.id,fresh.access_until).run();
  await db.prepare(`UPDATE cws_billing_subscriptions SET access_until=CASE WHEN access_until IS NULL OR access_until<? THEN ? ELSE access_until END,updated_at=? WHERE first_order_id=?`).bind(fresh.access_until,fresh.access_until,now(),fresh.id).run();
}
async function createSubscriptionIfReady(db,env,order){
  const orderPlan=parseJson(order.plan_snapshot_json);
  if(order.sequence_type!=='first'||orderPlan.paymentType!=='recurring')return;
  let sub=await db.prepare('SELECT * FROM cws_billing_subscriptions WHERE first_order_id=?').bind(order.id).first();
  if(!sub||sub.first_order_id!==order.id||sub.provider_subscription_id||sub.canceled_at||sub.status==='canceled')return;
  const plan=parseJson(sub.plan_snapshot_json),interval=mollieSubscriptionInterval(orderPlan.interval);
  if(plan.paymentType!=='recurring'||plan.interval!==orderPlan.interval)throw httpError('De opgeslagen abonnementsperiode vereist controle.',409,'SUBSCRIPTION_INTERVAL_REVIEW_REQUIRED');
  // Verify a mandate suitable for subsequent, customer-not-present payments.
  const mandates=await mollie(env,`customers/${providerId(sub.provider_customer_id,'cst')}/mandates?limit=250`);
  const desired=order.method==='ideal'?'directdebit':order.method;
  const mandate=(mandates?._embedded?.mandates||[]).find(m=>m.status==='valid'&&m.method===desired&&(!Array.isArray(m.scopes)||m.scopes.includes('customer-not-present')));
  if(!mandate){await db.prepare("UPDATE cws_billing_orders SET fulfillment_status=?,last_error_code='MANDATE_PENDING' WHERE id=?").bind(order.mode==='test'?'test_subscription_pending':'subscription_pending',order.id).run();return;}
  providerId(mandate.id,'mdt');
  const providerPath=`customers/${sub.provider_customer_id}/subscriptions`;
  let remote=await findProviderRecord(env,providerPath+'?limit=250','subscriptions',s=>s.metadata?.cwsSubscriptionId===sub.id);
  const keyHash=await hash(env.MOLLIE_API_KEY);
  if(!remote){
    if(sub.provider_attempted_at&&(Date.now()-Date.parse(sub.provider_attempted_at)>45*60*1000||sub.provider_key_hash!==keyHash))throw httpError('De eerdere abonnementsaanvraag vereist controle voordat opnieuw wordt geprobeerd.',409,'SUBSCRIPTION_REVIEW_REQUIRED');
    if(order.access_until.slice(0,10)<now().slice(0,10))throw httpError('De betaalde eerste periode is inmiddels verstreken. Controleer het abonnement voordat automatische verlenging wordt gestart.',409,'SUBSCRIPTION_START_DATE_REVIEW_REQUIRED');
    const runtime=runtimeBilling(env),url=new URL('/api/billing/webhook',runtime.publicOrigin);url.searchParams.set('token',await webhookToken(env));
    const claimed=await db.prepare("UPDATE cws_billing_subscriptions SET provider_attempted_at=COALESCE(provider_attempted_at,?),provider_key_hash=COALESCE(provider_key_hash,?),status='creating',mandate_id=? WHERE id=? AND canceled_at IS NULL").bind(now(),keyHash,mandate.id,sub.id).run();
    if(!Number(claimed.meta?.changes||claimed.changes))throw httpError('Dit abonnement is inmiddels opgezegd.',409,'SUBSCRIPTION_CANCELED');
    // Mollie rejects method together with mandateId. The prevalidated mandate
    // fixes the payment source; retain the expected method in response checks.
    remote=await mollie(env,providerPath,{method:'POST',idempotencyKey:'cws-subscription-'+order.id,body:{amount:{currency:order.currency,value:money(order.total_cents)},interval,startDate:order.access_until.slice(0,10),description:`${plan.name} ${sub.company_id}`,mandateId:mandate.id,webhookUrl:url.href,metadata:{cwsSubscriptionId:sub.id,cwsCompanyId:sub.company_id}}});
  }
  verifiedSubscription(sub,remote,{startDate:order.access_until.slice(0,10),method:desired,mandateId:mandate.id});
  await db.batch([
    db.prepare("UPDATE cws_billing_subscriptions SET provider_subscription_id=?,mandate_id=?,status=CASE WHEN canceled_at IS NOT NULL THEN 'canceled' ELSE ? END,next_payment_date=CASE WHEN canceled_at IS NOT NULL OR ? IN('canceled','completed') THEN NULL ELSE ? END,updated_at=? WHERE id=?").bind(remote.id,mandate.id,remote.status,remote.status,remote.nextPaymentDate||null,now(),sub.id),
    db.prepare('UPDATE cws_billing_orders SET provider_subscription_id=?,fulfillment_status=?,last_error_code=NULL WHERE id=?').bind(remote.id,order.mode==='test'?'test_completed':'fulfilled',order.id)
  ]);
}
async function findOrderForPayment(db,payment,mode){
  let order=await db.prepare('SELECT * FROM cws_billing_orders WHERE payment_id=? AND mode=?').bind(payment.id,mode).first();
  if(order)return order;
  const archived=await db.prepare('SELECT order_id,attempt_no FROM cws_billing_attempts WHERE payment_id=? AND mode=?').bind(payment.id,mode).first();
  if(archived){
    order=await db.prepare('SELECT * FROM cws_billing_orders WHERE id=? AND mode=?').bind(archived.order_id,mode).first();
    if(order)return {...order,_archivedPayment:payment.id,_archivedAttempt:archived.attempt_no};
  }
  if(payment.subscriptionId){
    const sub=await db.prepare('SELECT * FROM cws_billing_subscriptions WHERE provider_subscription_id=? AND mode=?').bind(payment.subscriptionId,mode).first();
    if(!sub||payment.customerId!==sub.provider_customer_id||payment.metadata?.cwsSubscriptionId!==sub.id)throw httpError('Onbekende abonnementsbetaling.',404,'PAYMENT_NOT_LINKED');
    const initial=await getCompanyOrder(db,sub.company_id,sub.first_order_id),plan=parseJson(sub.plan_snapshot_json);
    if(payment.amount?.currency!==plan.currency||cents(payment.amount?.value)!==plan.totalCents)throw httpError('Abonnementsbedrag komt niet overeen.',409,'PAYMENT_MISMATCH');
    const id='rec_'+payment.id;
    await db.prepare(`INSERT OR IGNORE INTO cws_billing_orders(id,company_id,created_by,plan_id,plan_snapshot_json,seller_snapshot_json,billing_json,currency,amount_cents,tax_cents,total_cents,tax_rate_bps,mode,request_key,request_fingerprint,method,sequence_type,terms_version,consent_at,provider_customer_id,payment_id,provider_subscription_id,status,legal_acceptance_id)
      VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).bind(id,sub.company_id,initial.created_by,sub.plan_id,sub.plan_snapshot_json,sub.seller_snapshot_json,sub.billing_json,plan.currency,plan.amountCents,plan.taxCents,plan.totalCents,plan.taxRateBps,mode,'rec_'+payment.id,'provider_'+payment.id,payment.method||'directdebit','recurring',initial.terms_version,initial.consent_at,sub.provider_customer_id,payment.id,sub.provider_subscription_id,payment.status||'pending',initial.legal_acceptance_id||null).run();
    return getCompanyOrder(db,sub.company_id,id);
  }
  // A webhook may beat the response to the original payment creation call.
  const proposed=String(payment.metadata?.cwsOrderId||'');
  if(/^[a-zA-Z0-9_-]{8,100}$/.test(proposed))order=await db.prepare('SELECT * FROM cws_billing_orders WHERE id=? AND mode=? AND payment_id IS NULL').bind(proposed,mode).first();
  if(!order||Number(payment.metadata?.cwsAttemptNo||1)!==Number(order.attempt_no||1))throw httpError('Betaling hoort niet bij de huidige betaalpoging.',404,'PAYMENT_NOT_LINKED');
  if(payment.metadata?.cwsCompanyId!==order.company_id||payment.customerId!==order.provider_customer_id||payment.amount?.currency!==order.currency||cents(payment.amount?.value)!==order.total_cents)throw httpError('Betaalgegevens komen niet overeen.',409,'PAYMENT_MISMATCH');
  await db.prepare('UPDATE cws_billing_orders SET payment_id=? WHERE id=? AND payment_id IS NULL').bind(payment.id,order.id).run();
  return getCompanyOrder(db,order.company_id,order.id);
}
async function reconcileArchivedPayment(db,order,payment){
  const archived=await db.prepare('SELECT * FROM cws_billing_attempts WHERE order_id=? AND company_id=? AND mode=? AND payment_id=?').bind(order.id,order.company_id,order.mode,payment.id).first();
  if(!archived)throw httpError('De betaalpoging is intussen gewijzigd. Vernieuw de bestelstatus.',409,'ORDER_CHANGED');
  await db.prepare("UPDATE cws_billing_attempts SET status=CASE WHEN status='paid' THEN status ELSE ? END,updated_at=? WHERE order_id=? AND payment_id=?").bind(payment.status,now(),order.id,payment.id).run();
  if(archived.status==='paid'||!['failed','canceled','expired'].includes(payment.status)){
    await db.batch([
      db.prepare("UPDATE cws_billing_orders SET last_error_code='PREVIOUS_PAYMENT_REVIEW_REQUIRED',fulfillment_status='review_required' WHERE id=? AND company_id=?").bind(order.id,order.company_id),
      eventStatement(db,order.company_id,order.id,'previous_payment_requires_review',{paymentId:payment.id,status:payment.status,attemptNo:archived.attempt_no})
    ]);
    throw httpError('Een eerdere betaalpoging is onverwacht gewijzigd en vereist controle.',409,'PREVIOUS_PAYMENT_REVIEW_REQUIRED');
  }
  return getCompanyOrder(db,order.company_id,order.id);
}
async function reconcileReversal(db,env,order){
  if(order.refunded_cents>0)await recordInvoice(db,env,order,'credit',order.refunded_cents);
  if(order.mode!=='live')return;
  // A partial refund keeps the purchased term. It only creates its credit;
  // it must not overwrite cancellation, a later unpaid renewal, or a newer
  // contract's status/access when an old refund notification is replayed.
  if(!order.chargeback_cents&&order.refunded_cents<order.total_cents)return;
  const available=await db.prepare("SELECT MAX(access_until) AS until FROM cws_billing_orders WHERE company_id=? AND mode='live' AND paid_at IS NOT NULL AND chargeback_cents=0 AND refunded_cents<total_cents").bind(order.company_id).first();
  const until=available?.until||now();
  const status=available?.until&&Date.parse(available.until)>Date.now()?'active':order.chargeback_cents>0?'chargeback':order.refunded_cents>=order.total_cents?'refunded':'active';
  await db.prepare('UPDATE cws_companies SET billing_access_until=?,billing_status=?,updated_at=? WHERE id=?').bind(until,status,now(),order.company_id).run();
}
export async function reconcilePayment(db,env,paymentId,{expectedCompanyId=null}={}){
  if(!PAYMENT_PATTERN.test(String(paymentId)))throw httpError('Ongeldig betalingskenmerk.',400,'PAYMENT_ID_INVALID');
  const payment=await mollie(env,`payments/${paymentId}?embed=refunds,chargebacks`);
  if(payment.id!==paymentId||!['test','live'].includes(payment.mode))throw httpError('Onverwacht antwoord van betaalprovider.',502,'PAYMENT_MISMATCH');
  modeMatches(env,payment.mode);
  const order=await findOrderForPayment(db,payment,payment.mode);
  if(expectedCompanyId&&order.company_id!==expectedCompanyId)throw httpError('Betaling niet gevonden.',404,'ORDER_NOT_FOUND');
  if(payment.customerId!==order.provider_customer_id||payment.amount?.currency!==order.currency||cents(payment.amount?.value)!==order.total_cents||
    (order.provider_subscription_id&&payment.subscriptionId!==order.provider_subscription_id&&order.sequence_type==='recurring')||
    (order.sequence_type!=='recurring'&&payment.metadata?.cwsOrderId!==order.id))throw httpError('Betaalgegevens komen niet overeen met de bestelling.',409,'PAYMENT_MISMATCH');
  if(!validStatuses.has(payment.status))throw httpError('Onbekende betaalstatus.',502,'PAYMENT_STATUS_INVALID');
  if(order._archivedPayment)return reconcileArchivedPayment(db,order,payment);
  const providerCreatedAt=payment.createdAt?verifiedTime(payment.createdAt):payment.paidAt?verifiedTime(payment.paidAt):null;
  if(order.sequence_type==='recurring'){
    const sub=await db.prepare('SELECT * FROM cws_billing_subscriptions WHERE provider_subscription_id=? AND company_id=? AND mode=?').bind(order.provider_subscription_id,order.company_id,order.mode).first();
    if(!sub||parseJson(order.plan_snapshot_json).interval!==parseJson(sub.plan_snapshot_json).interval)throw httpError('Abonnementsgegevens komen niet overeen.',409,'SUBSCRIPTION_MISMATCH');
    await refreshSubscription(db,env,sub);
  }
  const refunded=payment.amountRefunded?cents(payment.amountRefunded.value):0;
  const chargedBack=payment.amountChargedBack?cents(payment.amountChargedBack.value):0;
  if(refunded>order.total_cents||chargedBack>order.total_cents)throw httpError('Onverwachte terugboeking.',502,'PAYMENT_REVERSAL_INVALID');
  // Paid cannot regress to a stale open status; reversal amounts are monotone.
  const status=order.paid_at||order.status==='paid'?'paid':payment.status;
  const verified=await db.batch([
    db.prepare("UPDATE cws_billing_orders SET status=CASE WHEN paid_at IS NOT NULL OR status='paid' THEN 'paid' ELSE ? END,refunded_cents=MAX(refunded_cents,?),chargeback_cents=MAX(chargeback_cents,?),provider_created_at=COALESCE(provider_created_at,?),updated_at=? WHERE id=? AND company_id=? AND mode=? AND payment_id=? AND attempt_no=?")
      .bind(status,refunded,chargedBack,providerCreatedAt,now(),order.id,order.company_id,order.mode,payment.id,Number(order.attempt_no)||1),
    db.prepare(`INSERT INTO cws_billing_events(company_id,order_id,event_type,metadata_json)
      SELECT ?,?,'payment_verified',? WHERE EXISTS(SELECT 1 FROM cws_billing_orders WHERE id=? AND company_id=? AND mode=? AND payment_id=? AND attempt_no=?)`)
      .bind(order.company_id,order.id,JSON.stringify({paymentId,status,mode:payment.mode,refundedCents:refunded,chargebackCents:chargedBack}),order.id,order.company_id,order.mode,payment.id,Number(order.attempt_no)||1)
  ]);
  if(!Number(verified[0]?.meta?.changes??verified[0]?.changes))return reconcileArchivedPayment(db,await getCompanyOrder(db,order.company_id,order.id),payment);
  let fresh=await getCompanyOrder(db,order.company_id,order.id);
  if(paidStates.has(payment.status)){
    fresh=await settleEntitlements(db,env,fresh,payment);
    if(fresh.refunded_cents<fresh.total_cents&&!fresh.chargeback_cents&&order.sequence_type==='recurring')await db.prepare(`UPDATE cws_billing_subscriptions SET status=CASE
      WHEN canceled_at IS NOT NULL OR status IN('completed','suspended') THEN status
      WHEN EXISTS(SELECT 1 FROM cws_billing_orders WHERE provider_subscription_id=? AND sequence_type='recurring'
        AND paid_at IS NULL AND status IN('failed','canceled','expired') AND provider_created_at>?) THEN 'past_due' ELSE 'active' END,
      access_until=CASE WHEN access_until IS NULL OR access_until<? THEN ? ELSE access_until END,updated_at=? WHERE provider_subscription_id=?`)
      .bind(fresh.provider_subscription_id,fresh.provider_created_at,fresh.access_until,fresh.access_until,now(),fresh.provider_subscription_id).run();
    try{if(fresh.refunded_cents<fresh.total_cents&&!fresh.chargeback_cents&&fresh.last_error_code!=='PREVIOUS_PAYMENT_REVIEW_REQUIRED')await createSubscriptionIfReady(db,env,fresh);}catch(error){
      await db.prepare("UPDATE cws_billing_orders SET fulfillment_status=CASE WHEN last_error_code='PREVIOUS_PAYMENT_REVIEW_REQUIRED' THEN 'review_required' ELSE ? END,last_error_code=CASE WHEN last_error_code='PREVIOUS_PAYMENT_REVIEW_REQUIRED' THEN last_error_code ELSE ? END WHERE id=?").bind(fresh.mode==='test'?'test_subscription_pending':'subscription_pending',error.code||'SUBSCRIPTION_PENDING',fresh.id).run();throw error;
    }
  }else if(['failed','canceled','expired'].includes(payment.status)&&order.sequence_type==='recurring'&&!fresh.paid_at&&fresh.status!=='paid'){
    // A delayed failure must not undo a later successful collection or revive
    // a canceled schedule. Provider timestamps, not callback order, decide.
    await db.prepare(`UPDATE cws_billing_subscriptions SET
      status=CASE WHEN canceled_at IS NOT NULL OR status IN('completed','suspended') THEN status ELSE 'past_due' END,updated_at=?
      WHERE provider_subscription_id=? AND NOT EXISTS(SELECT 1 FROM cws_billing_orders WHERE provider_subscription_id=?
        AND sequence_type='recurring' AND paid_at IS NOT NULL AND chargeback_cents=0 AND refunded_cents<total_cents
        AND COALESCE(provider_created_at,access_from,paid_at)>=?)`).bind(now(),order.provider_subscription_id,order.provider_subscription_id,fresh.provider_created_at).run();
  }
  fresh=await getCompanyOrder(db,order.company_id,order.id);
  // This also runs after a paid replay. Settlement of an old paid term must
  // not leave the company marked active when a newer renewal is still unpaid.
  if(fresh.mode==='live'&&fresh.provider_subscription_id)await db.prepare(`UPDATE cws_companies SET billing_status='past_due'
    WHERE id=? AND (billing_access_until IS NULL OR billing_access_until<=?)
    AND EXISTS(SELECT 1 FROM cws_billing_subscriptions WHERE provider_subscription_id=? AND status='past_due')`)
    .bind(fresh.company_id,now(),fresh.provider_subscription_id).run();
  if(fresh.refunded_cents||fresh.chargeback_cents)await reconcileReversal(db,env,fresh);
  return getCompanyOrder(db,order.company_id,order.id);
}
export async function orderStatus(scope,env,orderId,{refresh=true}={}){
  let order=await getCompanyOrder(scope.db,scope.tenantId,orderId);
  let refreshError=null;
  if(refresh&&order.payment_id&&runtimeBilling(env).mode===order.mode){
    try{order=await reconcilePayment(scope.db,env,order.payment_id,{expectedCompanyId:scope.tenantId});}
    catch(error){refreshError={code:error.code||'PAYMENT_PROVIDER_UNAVAILABLE',message:error.message};order=await getCompanyOrder(scope.db,scope.tenantId,orderId);}
  }
  const invoice=await scope.db.prepare("SELECT id FROM cws_billing_invoices WHERE order_id=? AND company_id=? AND kind='invoice'").bind(order.id,scope.tenantId).first();
  const legal=await acceptedLegalEvidence(scope.db,order);
  return{ok:true,order:{...orderView(order),billing:parseJson(order.billing_json),plan:parseJson(order.plan_snapshot_json),method:order.method,termsVersion:legal?.package_version||order.terms_version,invoiceId:invoice?.id||null},canRetry:orderView(order).resumable,refreshError};
}
export async function cancelSubscription(scope,env,body){
  if(body.action!=='cancel'||body.confirm!=='CANCEL_SUBSCRIPTION')throw httpError('Bevestig het stoppen van de automatische verlenging.',400,'CANCEL_CONFIRM_REQUIRED');
  const mode=runtimeBilling(env).mode;
  const sub=await scope.db.prepare("SELECT * FROM cws_billing_subscriptions WHERE company_id=? AND mode=? ORDER BY CASE WHEN canceled_at IS NULL THEN 0 ELSE 1 END,updated_at DESC,id DESC LIMIT 1").bind(scope.tenantId,mode).first();
  if(!sub)throw httpError('Geen automatisch abonnement gevonden.',404,'SUBSCRIPTION_NOT_FOUND');
  if(sub.status==='canceled')return{ok:true,status:'canceled',accessUntil:sub.access_until};
  if(sub.provider_subscription_id){
    const result=await mollie(env,`customers/${providerId(sub.provider_customer_id,'cst')}/subscriptions/${providerId(sub.provider_subscription_id,'sub')}`,{method:'DELETE'});
    if(result&&result.status!=='canceled')throw httpError('Opzegging is nog niet bevestigd.',502,'SUBSCRIPTION_CANCELLATION_PENDING');
  }else if(sub.provider_attempted_at){
    const remote=await findProviderRecord(env,`customers/${sub.provider_customer_id}/subscriptions?limit=250`,'subscriptions',s=>s.metadata?.cwsSubscriptionId===sub.id);
    if(remote){const result=await mollie(env,`customers/${sub.provider_customer_id}/subscriptions/${providerId(remote.id,'sub')}`,{method:'DELETE'});if(result&&result.status!=='canceled')throw httpError('Opzegging is nog niet bevestigd.',502,'SUBSCRIPTION_CANCELLATION_PENDING');}
    else throw httpError('De eerdere abonnementsaanvraag moet eerst worden gecontroleerd voordat opzegging kan worden bevestigd.',409,'SUBSCRIPTION_REVIEW_REQUIRED');
  }
  const unattempted=!sub.provider_subscription_id&&!sub.provider_attempted_at;
  const canceled=await scope.db.batch([
    // A concurrent first-payment callback may have claimed creation after our
    // read. Do not confirm a local-only cancellation of that in-flight request.
    scope.db.prepare(`UPDATE cws_billing_subscriptions SET status='canceled',canceled_at=?,next_payment_date=NULL,updated_at=?
      WHERE id=? AND (?=0 OR (provider_attempted_at IS NULL AND provider_subscription_id IS NULL))`).bind(now(),now(),sub.id,unattempted?1:0),
    scope.db.prepare(`INSERT INTO cws_billing_events(company_id,order_id,event_type,metadata_json)
      SELECT ?,NULL,'subscription_canceled',? WHERE EXISTS(SELECT 1 FROM cws_billing_subscriptions WHERE id=? AND canceled_at IS NOT NULL)`)
      .bind(scope.tenantId,JSON.stringify({by:scope.identity.email,accessUntil:sub.access_until}),sub.id)
  ]);
  if(!Number(canceled[0]?.meta?.changes??canceled[0]?.changes))throw httpError('De abonnementsaanvraag wordt intussen verwerkt. Controleer het abonnement en bevestig daarna de opzegging opnieuw.',409,'SUBSCRIPTION_REVIEW_REQUIRED');
  if(mode==='live')await scope.db.prepare("UPDATE cws_companies SET billing_status='canceled' WHERE id=?").bind(scope.tenantId).run();
  return{ok:true,status:'canceled',accessUntil:sub.access_until};
}
export async function billingOverview(scope,env){
  const runtime=runtimeBilling(env);
  const mode=runtime.mode;
  const orders=(await scope.db.prepare('SELECT * FROM cws_billing_orders WHERE company_id=? ORDER BY created_at DESC LIMIT 100').bind(scope.tenantId).all()).results||[];
  const invoices=(await scope.db.prepare(`SELECT i.id,i.order_id,i.kind,i.mode,i.amount_cents,i.tax_cents,i.total_cents,i.issued_at,m.status AS mail_status,m.attempts AS mail_attempts,m.next_attempt_at AS mail_next_attempt_at FROM cws_billing_invoices i LEFT JOIN cws_billing_invoice_mail m ON m.invoice_id=i.id AND m.company_id=i.company_id WHERE i.company_id=? ORDER BY i.id DESC LIMIT 100`).bind(scope.tenantId).all()).results||[];
  const sub=await scope.db.prepare("SELECT * FROM cws_billing_subscriptions WHERE company_id=? AND mode=? ORDER BY CASE WHEN canceled_at IS NULL THEN 0 ELSE 1 END,updated_at DESC,id DESC LIMIT 1").bind(scope.tenantId,mode).first();
  // Use immutable paid-order snapshots, never today's catalogue prices. Read the
  // first order separately: it can be older than the 100 visible payment rows.
  const first=sub?await scope.db.prepare('SELECT * FROM cws_billing_orders WHERE id=? AND company_id=? AND mode=?').bind(sub.first_order_id,scope.tenantId,mode).first():null;
  const latest=await scope.db.prepare("SELECT * FROM cws_billing_orders WHERE company_id=? AND mode=? AND sequence_type IN('oneoff','first') AND status='paid' AND refunded_cents<total_cents AND chargeback_cents=0 ORDER BY paid_at DESC,created_at DESC,id DESC LIMIT 1").bind(scope.tenantId,mode).first();
  const currentSub=Boolean(sub&&first&&(!sub.canceled_at&&!['canceled','completed'].includes(sub.status)||latest?.id===first.id));
  const agreementOrder=currentSub?first:latest;
  const agreementPlan=agreementOrder?parseJson(agreementOrder.plan_snapshot_json):null;
  const agreementEvidence=await acceptedLegalEvidence(scope.db,agreementOrder);
  const recurring=agreementOrder?.sequence_type==='first'&&agreementPlan?.paymentType==='recurring';
  const agreementSub=recurring&&sub?.first_order_id===agreementOrder.id?sub:null;
  const stopped=Boolean(agreementSub?.canceled_at||['canceled','completed'].includes(agreementSub?.status));
  const paymentAgreement=agreementOrder?{type:recurring?'recurring':'oneoff',mode:agreementOrder.mode,sourceOrderId:agreementOrder.id,planName:agreementPlan.name,
    interval:agreementPlan.interval,amountCents:agreementOrder.amount_cents,taxCents:agreementOrder.tax_cents,totalCents:agreementOrder.total_cents,currency:agreementOrder.currency,
    method:recurring&&agreementOrder.method==='ideal'?'directdebit':agreementOrder.method,status:recurring?(stopped?'canceled':agreementSub?.status||'pending'):agreementOrder.status,
    nextPaymentDate:recurring&&!stopped?agreementSub?.next_payment_date||null:null,accessUntil:agreementSub?.access_until||agreementOrder.access_until,
    consent:recurring&&agreementOrder.consent_at&&agreementOrder.terms_version?{acceptedAt:agreementEvidence?.accepted_at||agreementOrder.consent_at,termsVersion:agreementEvidence?.package_version||agreementOrder.terms_version,acceptedBy:agreementEvidence?.accepted_by||agreementOrder.created_by}:null,
    ...(agreementEvidence?{contract:{version:agreementEvidence.package_version,sha256:agreementEvidence.package_sha256,acceptedAt:agreementEvidence.accepted_at,acceptedBy:agreementEvidence.accepted_by,downloadUrl:`/api/billing/contract?orderId=${encodeURIComponent(agreementOrder.id)}`}}:{}),
    mandateId:recurring?agreementSub?.mandate_id||null:null}:null;
  return{ok:true,companyId:scope.tenantId,mode,paymentAgreement,subscription:sub?{id:sub.id,status:sub.status,planId:sub.plan_id,plan:parseJson(sub.plan_snapshot_json),accessUntil:sub.access_until,nextPaymentDate:sub.next_payment_date,canceledAt:sub.canceled_at}:null,
    orders:orders.map(orderView),invoices:invoices.map(i=>({id:i.id,orderId:i.order_id,kind:i.kind,mode:i.mode,amountCents:i.amount_cents,taxCents:i.tax_cents,totalCents:i.total_cents,issuedAt:i.issued_at,email:invoiceMailView(i),downloadUrl:`/api/billing/invoice?id=${i.id}`})),
    billingStatus:scope.company.billing_status||'manual',accessUntil:scope.company.billing_access_until||null,planKey:scope.company.plan_key||null};
}

export async function reconcileCompany(scope,env,{orderId=null,cursor=null}={}){
  if(orderId){const order=await getCompanyOrder(scope.db,scope.tenantId,orderId);if(!order.payment_id)throw httpError('Deze bestelling heeft nog geen bevestigd betalingskenmerk. Hervat de bestaande betaalpoging.',409,'PAYMENT_REVIEW_REQUIRED');await reconcilePayment(scope.db,env,order.payment_id,{expectedCompanyId:scope.tenantId});return{ok:true,checked:1,nextCursor:null};}
  const mode=runtimeBilling(env).mode;
  if(mode==='disabled')throw httpError('Betaalprovider is niet ingericht.',503,'PAYMENT_PROVIDER_NOT_CONFIGURED');
  const customer=await scope.db.prepare('SELECT provider_customer_id FROM cws_billing_customers WHERE company_id=? AND mode=?').bind(scope.tenantId,mode).first();
  if(!customer)return{ok:true,checked:0,nextCursor:null};
  const query=new URLSearchParams({limit:'20'});
  if(cursor){if(!PAYMENT_PATTERN.test(String(cursor)))throw httpError('Ongeldig vervolgkenmerk.',400,'PAYMENT_CURSOR_INVALID');query.set('from',cursor);}
  const page=await mollie(env,`customers/${providerId(customer.provider_customer_id,'cst')}/payments?${query}`);
  let checked=0;const failures=[];
  for(const p of page?._embedded?.payments||[]){
    if(p.customerId!==customer.provider_customer_id)continue;
    try{await reconcilePayment(scope.db,env,p.id,{expectedCompanyId:scope.tenantId});checked++;}
    catch(error){if(error.code!=='PAYMENT_NOT_LINKED')failures.push({paymentId:p.id,code:error.code||'PAYMENT_PROVIDER_UNAVAILABLE'});}
  }
  // Refresh cancellation/failed status that may have been changed in Mollie.
  const subscriptions=(await scope.db.prepare('SELECT * FROM cws_billing_subscriptions WHERE company_id=? AND mode=? AND canceled_at IS NULL AND provider_subscription_id IS NOT NULL').bind(scope.tenantId,mode).all()).results||[];
  for(const sub of subscriptions){
    try{
      await refreshSubscription(scope.db,env,sub);
    }catch(error){failures.push({subscriptionId:sub.id,code:error.code||'PAYMENT_PROVIDER_UNAVAILABLE'});}
  }
  let nextCursor=null;
  if(page?._links?.next?.href){const u=new URL(page._links.next.href);if(u.origin!=='https://api.mollie.com'||u.pathname!==`/v2/customers/${customer.provider_customer_id}/payments`)throw httpError('Ongeldige vervolgpagina van betaalprovider.',502,'PAYMENT_PROVIDER_INVALID_RESPONSE');nextCursor=u.searchParams.get('from');}
  return{ok:failures.length===0,checked,nextCursor,failures};
}
