import { catalog, money, mollie, mollieSubscriptionInterval, cents, parseJson, runtimeBilling } from './_billing.js';
import { isModularPlan, effectiveCompanyModules } from './_module_scope.js';
import { httpError } from './_validation.js';
import { LEGAL_PACKAGE_VERSION } from './_legal.js';

const now=()=>new Date().toISOString();
export function providerId(value,prefix){if(!new RegExp(`^${prefix}_[A-Za-z0-9]{5,80}$`).test(String(value||'')))throw httpError('Ongeldige betaalproviderregistratie.',502,'PAYMENT_PROVIDER_ID_INVALID');return String(value);}
export function verifiedTime(value){const d=new Date(value);if(!value||!Number.isFinite(d.getTime()))throw httpError('Betaaldatum ontbreekt bij de provider.',502,'PAYMENT_DATE_INVALID');return d.toISOString();}
export function verifiedSubscription(sub,remote,{startDate,method,mandateId}={}){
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
const fields={capaciteit:'capacity_trial_until',planbord:'planboard_trial_until'};
const stale=()=>httpError('De prijs, verlengdatum of pakketkeuze is gewijzigd. Open het overzicht opnieuw.',409,'MODULE_OFFER_CHANGED');
const pendingError=()=>httpError('De pakketwijziging wordt nog gecontroleerd bij de betaalprovider.',409,'MODULE_CHANGE_PENDING');
const pathFor=sub=>'customers/'+providerId(sub.provider_customer_id,'cst')+'/subscriptions/'+providerId(sub.provider_subscription_id,'sub');
const pendingFor=(db,sub)=>db.prepare("SELECT * FROM cws_module_changes WHERE company_id=? AND subscription_id=? AND status='pending'")
  .bind(sub.company_id,sub.id).first();
const activeFor=(db,company,mode)=>db.prepare("SELECT * FROM cws_billing_subscriptions WHERE company_id=? AND mode=? AND status='active' AND canceled_at IS NULL")
  .bind(company,mode).first();
function trialStatus(company){
  const current=effectiveCompanyModules(company);
  const included=effectiveCompanyModules({...company,capacity_trial_until:null,planboard_trial_until:null});
  return Object.fromEntries(Object.entries(fields).map(([id,field])=>[id,{
    active:current.includes(id),included:included.includes(id),trialUntil:company[field]||null,
    canTrial:isModularPlan(company.plan_key)&&!current.includes(id)&&company[field]===null
  }]));
}
export async function changeTrial(scope,body){
  const {db,tenantId,identity,company}=scope,id=body.moduleId;
  if(typeof id!=='string'||!Object.hasOwn(fields,id)||!isModularPlan(company.plan_key))
    throw httpError('Geen proef beschikbaar voor deze module.',400,'MODULE_TRIAL_INVALID');
  const status=trialStatus(company)[id],field=fields[id],starting=body.action==='trial';
  if(starting?!status.canTrial:!(Date.parse(status.trialUntil)>Date.now()))
    throw httpError('Controleer de actuele proefstatus van deze module.',409,'MODULE_TRIAL_UNAVAILABLE');
  const at=now(),until=starting?new Date(Date.parse(at)+14*86400000).toISOString():at;
  const [write]=await db.batch([
    db.prepare(`UPDATE cws_companies SET ${field}=?,updated_at=? WHERE id=? AND plan_key=? AND status='active'
      AND ${field} IS ? AND EXISTS(SELECT 1 FROM cws_memberships WHERE company_id=? AND email=? AND role='admin' AND active=1 AND access_scope='company')`)
      .bind(until,at,tenantId,company.plan_key,company[field],tenantId,identity.email),
    db.prepare('INSERT INTO cws_billing_events(company_id,event_type,metadata_json) SELECT ?,?,? WHERE changes()=1')
      .bind(tenantId,starting?'module_trial_started':'module_trial_ended',JSON.stringify({by:identity.email,moduleId:id,until}))
  ]);
  if(!write.meta?.changes)throw stale();
}
export async function moduleOverview(scope,env){
  const {db,tenantId}=scope;
  const company=await db.prepare('SELECT * FROM cws_companies WHERE id=?').bind(tenantId).first();
  const offer=await catalog(db,env),planId=company.plan_key,modular=isModularPlan(planId);
  const paid=Boolean(company.billing_access_until&&Date.parse(company.billing_access_until)>Date.now());
  const sub=modular&&paid?await activeFor(db,tenantId,offer.mode):null;
  const pending=sub?await pendingFor(db,sub):null;
  const changeDate=sub?.next_payment_date||null;
  const plans=offer.plans.filter(plan=>isModularPlan(plan.id)&&plan.enabled&&plan.totalCents>0);
  const canChange=Boolean(paid && sub?.provider_subscription_id && isModularPlan(sub.plan_id) &&
    offer.checkoutAvailable && changeDate>now().slice(0,10) && !pending && plans.length);
  return {ok:true,companyId:tenantId,planId,modular,paid,canChange,changeDate,
    pendingChange:Boolean(pending),scheduledPlanId:sub&&sub.plan_id!==planId?sub.plan_id:null,
    modules:trialStatus(company),plans,mode:offer.mode};
}

// Confirm only the exact pending instruction. In particular, both single
// add-ons cost the same. Amount alone never selects the new module.
async function confirmChange(db,sub,change,remote){
  const next=parseJson(change.next_snapshot);
  verifiedSubscription({...sub,plan_snapshot_json:change.next_snapshot},remote);
  if(remote.metadata?.cwsModuleChangeId!==change.id||remote.metadata?.cwsPlanId!==next.id||
    remote.status!=='active'||remote.nextPaymentDate<change.effective_date||!remote.nextPaymentDate)throw pendingError();
  const at=now();
  const [write]=await db.batch([
    db.prepare(`UPDATE cws_billing_subscriptions SET plan_id=?,plan_snapshot_json=?,next_payment_date=?,updated_at=?
      WHERE id=? AND company_id=? AND mode=? AND canceled_at IS NULL AND status='active' AND plan_snapshot_json=?
      AND EXISTS(SELECT 1 FROM cws_module_changes WHERE id=? AND status='pending')`)
      .bind(next.id,change.next_snapshot,remote.nextPaymentDate,at,sub.id,sub.company_id,sub.mode,change.previous_snapshot,change.id),
    db.prepare("UPDATE cws_module_changes SET status='confirmed',confirmed_at=? WHERE id=? AND changes()=1").bind(at,change.id),
    db.prepare("INSERT INTO cws_billing_events(company_id,event_type,metadata_json) SELECT ?,'module_change_confirmed',? WHERE changes()=1")
      .bind(sub.company_id,JSON.stringify({changeId:change.id,by:change.requested_by,planId:next.id,effectiveDate:change.effective_date,totalCents:next.totalCents}))
  ]);
  if(!write.meta?.changes){
    const row=await db.prepare('SELECT status FROM cws_module_changes WHERE id=?').bind(change.id).first();
    if(row?.status!=='confirmed')throw pendingError();
  }
}
// Provider timeouts leave a durable pending instruction. Reconciliation
// checks the subscription remotely, without issuing another charge or PATCH.
export async function reconcileModuleChange(db,env,sub){
  if(!isModularPlan(sub.plan_id))return sub;
  const pending=await pendingFor(db,sub);
  if(!pending)return sub;
  if(!runtimeBilling(env).ready)throw pendingError();
  const remote=await mollie(env,pathFor(sub));
  if(remote.metadata?.cwsModuleChangeId===pending.id){
    await confirmChange(db,sub,pending,remote);
    return db.prepare('SELECT * FROM cws_billing_subscriptions WHERE id=?').bind(sub.id).first();
  }
  verifiedSubscription(sub,remote);
  if(Date.now()-Date.parse(pending.requested_at)<120000)throw pendingError();
  await db.prepare("UPDATE cws_module_changes SET status='rejected' WHERE id=? AND status='pending'").bind(pending.id).run();
  return sub;
}
export async function changePlan(scope,env,body){
  const {db,tenantId,identity}=scope;
  const offer=await moduleOverview(scope,env);
  if(body.confirm!==true)throw httpError('Bevestig het nieuwe bedrag voor de volgende verlenging.',400,'MODULE_CONFIRM_REQUIRED');
  if(offer.pendingChange)throw pendingError();
  if(!offer.canChange)throw httpError('Voor dit abonnement is nu geen pakketwissel beschikbaar.',409,'MODULE_CHANGE_UNAVAILABLE');
  const sub=await activeFor(db,tenantId,offer.mode);
  const plan=offer.plans.find(p=>p.id===body.planId),previous=parseJson(sub?.plan_snapshot_json);
  if(!sub||!plan||body.expectedPlanId!==sub.plan_id||plan.id===sub.plan_id||body.expectedTotalCents!==plan.totalCents||
    body.expectedDate!==sub.next_payment_date||plan.interval!==previous.interval||!isModularPlan(sub.plan_id))throw stale();
  const path=pathFor(sub),before=verifiedSubscription(sub,await mollie(env,path));
  if(before.status!=='active'||before.nextPaymentDate!==body.expectedDate||
    (before.metadata.cwsPlanId&&before.metadata.cwsPlanId!==sub.plan_id))throw stale();
  const id=crypto.randomUUID(),snapshot=JSON.stringify({...plan,language:previous.language});
  const result=await db.prepare(`INSERT OR IGNORE INTO cws_module_changes
    (id,company_id,subscription_id,mode,requested_by,requested_at,effective_date,previous_snapshot,next_snapshot,terms_version)
    SELECT ?,s.company_id,s.id,s.mode,?,?,s.next_payment_date,s.plan_snapshot_json,?,?
    FROM cws_billing_subscriptions s JOIN cws_memberships m ON m.company_id=s.company_id
    JOIN cws_companies c ON c.id=s.company_id
    WHERE s.id=? AND s.company_id=? AND s.status='active' AND s.canceled_at IS NULL
      AND s.plan_snapshot_json=? AND s.next_payment_date=? AND s.next_payment_date>date('now')
      AND c.status='active' AND c.plan_key=? AND m.email=? AND m.active=1 AND m.role='admin' AND m.access_scope='company'
      AND NOT EXISTS(SELECT 1 FROM cws_billing_orders o WHERE o.provider_subscription_id=s.provider_subscription_id
        AND o.status IN ('creating','open','pending','authorized'))`)
    .bind(id,identity.email,now(),snapshot,LEGAL_PACKAGE_VERSION,sub.id,tenantId,sub.plan_snapshot_json,body.expectedDate,offer.planId,identity.email).run();
  if(!result.meta?.changes)throw stale();
  const change=await pendingFor(db,sub);
  if(change?.id!==id)throw pendingError();
  try{
    const remote=await mollie(env,path,{method:'PATCH',idempotencyKey:'cws-modules-'+id,body:{
      amount:{value:money(plan.totalCents),currency:plan.currency},description:plan.name+' '+tenantId,
      metadata:{...before.metadata,cwsModuleChangeId:id,cwsPlanId:plan.id}}});
    if(remote?.nextPaymentDate!==change.effective_date)throw pendingError();
    await confirmChange(db,sub,change,remote);
  }catch{
    // A lost response is not evidence that the bank rejected the request.
    throw pendingError();
  }
}
export async function renewalPlan(db,sub,initial,payment){
  if(!isModularPlan(sub.plan_id))return sub.plan_snapshot_json;
  const meta=payment.metadata||{},id=meta.cwsModuleChangeId;
  let snapshot=initial.plan_snapshot_json;
  if(id){
    const record=await db.prepare("SELECT * FROM cws_module_changes WHERE id=? AND subscription_id=? AND company_id=? AND mode=? AND status='confirmed'")
      .bind(id,sub.id,sub.company_id,sub.mode).first();
    if(!record || verifiedTime(payment.createdAt||payment.paidAt).slice(0,10)<record.effective_date)throw stale();
    snapshot=record.next_snapshot;
  }
  // A payment may be delivered months late. Determine the instruction for
  // its billing date, never the one that happens to be current when received.
  const day=verifiedTime(payment.createdAt||payment.paidAt).slice(0,10);
  const expected=await db.prepare(`SELECT id FROM cws_module_changes WHERE company_id=? AND subscription_id=?
    AND mode=? AND status='confirmed' AND effective_date<=? ORDER BY effective_date DESC,rowid DESC LIMIT 1`)
    .bind(sub.company_id,sub.id,sub.mode,day).first();
  if((expected?.id||null)!==(id||null)||meta.cwsCompanyId!==sub.company_id||meta.cwsPlanId!==parseJson(snapshot).id)throw stale();
  return snapshot;
}
