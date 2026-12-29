import { supportsInvoiceText } from './_billing_pdf.js';
import { language } from './_navigation.js';
import { isModularPlan, COMPANY_MODULES, effectiveCompanyModules } from './_module_scope.js';
import { cleanString, httpError, normalizeEmail, readJsonBody } from './_validation.js';
import { LEGAL_PACKAGE_VERSION, legalPackage, publicLegalPackage, assertLegalConsent, legalEvidence, insertLegalEvidence } from './_legal.js';

const MOLLIE_ORIGIN = 'https://api.mollie.com';
const KEY_PATTERN = /^(test|live)_[A-Za-z0-9]{10,}$/;
const PLAN_PATTERN = /^[a-z0-9][a-z0-9-]{1,63}$/;
const ORDER_PATTERN = /^[a-zA-Z0-9_-]{8,100}$/;
export const PAYMENT_PATTERN = /^tr_[a-zA-Z0-9]{5,80}$/;
export const TERMINAL_PAYMENT_STATUSES = new Set(['paid','failed','canceled','expired']);
const textEncoder = new TextEncoder();
const now = () => new Date().toISOString();
export const parseJson = (value, fallback = {}) => { try { return JSON.parse(value || ''); } catch { return fallback; } };
export const money = cents => (Number(cents) / 100).toFixed(2);
export function cents(value) {
  if (!/^\d+\.\d{2}$/.test(String(value ?? ''))) throw httpError('Ongeldig bedrag ontvangen van de betaalprovider.', 502, 'PAYMENT_AMOUNT_INVALID');
  const [whole, fraction] = String(value).split('.');
  const result = Number(whole) * 100 + Number(fraction);
  if (!Number.isSafeInteger(result)) throw httpError('Betaalbedrag is te groot.', 502, 'PAYMENT_AMOUNT_INVALID');
  return result;
}
export async function hash(value) {
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', textEncoder.encode(String(value))))).map(b => b.toString(16).padStart(2,'0')).join('');
}
function integer(value, min, max, field) {
  const n = Number(value);
  if (!Number.isSafeInteger(n) || n < min || n > max) throw httpError(`${field} is ongeldig.`, 400, 'BILLING_VALUE_INVALID');
  return n;
}
function secureOrigin(value) {
  try { const u = new URL(String(value)); return u.protocol === 'https:' && !u.username && !u.password && u.pathname === '/' && !u.search && !u.hash ? u.origin : null; } catch { return null; }
}
export function runtimeBilling(env = {}) {
  const key = String(env.MOLLIE_API_KEY || '');
  const match = KEY_PATTERN.exec(key);
  const mode = match?.[1] || 'disabled';
  const publicOrigin = secureOrigin(env.CWS_PUBLIC_URL);
  const appOrigin = secureOrigin(env.CWS_APP_URL || env.CWS_PUBLIC_URL);
  const secretReady = String(env.CWS_BILLING_WEBHOOK_SECRET || '').length >= 32;
  const reasons = [];
  if (!match) reasons.push('PAYMENT_PROVIDER_NOT_CONFIGURED');
  if (!publicOrigin || !appOrigin) reasons.push('BILLING_URL_NOT_CONFIGURED');
  if (!secretReady) reasons.push('WEBHOOK_NOT_CONFIGURED');
  if (mode === 'live' && String(env.CWS_BILLING_LIVE_ENABLED) !== 'true') reasons.push('LIVE_BILLING_NOT_ENABLED');
  return { mode, publicOrigin, appOrigin, ready:reasons.length === 0, reasons };
}
export async function getBillingConfig(db) {
  if (!db) throw httpError('Gegevensopslag is niet beschikbaar.', 503, 'D1_BINDING_MISSING');
  const config = await db.prepare('SELECT * FROM cws_billing_config WHERE id=1').first();
  if (!config) throw httpError('Betalingen zijn nog niet ingericht.', 503, 'BILLING_MIGRATION_REQUIRED');
  const plans = (await db.prepare('SELECT * FROM cws_billing_plans ORDER BY interval DESC,id').all()).results || [];
  return { ...config, seller:parseJson(config.seller_json), plans };
}
export function planView(plan, config, { hideUnapproved = true } = {}) {
  const amount = hideUnapproved && !Number(config.approved) ? null : plan.amount_cents;
  const tax = amount == null ? null : Math.round(Number(amount) * Number(config.tax_rate_bps) / 10000);
  const moduleIds = parseJson(plan.module_ids_json, ['*']);
  return { id:plan.id, name:plan.name, interval:plan.interval, paymentType:plan.payment_type, amountCents:amount,
    taxRateBps:Number(config.tax_rate_bps), taxCents:tax, totalCents:amount == null ? null : Number(amount) + tax,
    currency:config.currency, seatLimit:Number(plan.seat_limit), moduleIds,
    // Keep the commercial entitlement intact while describing only modules a
    // customer can actually open in this release, using the authorization scope.
    availableModuleIds:effectiveCompanyModules({plan_key:plan.id,moduleIds}), enabled:Boolean(Number(plan.enabled)) };
}
// The modular tariff and the matching terms are one offer. Never publish
// drafts below the legacy agreement or fall back to a wildcard plan.
const priceTable = Object.freeze({
  'gantt-month':3900, 'gantt-year':39900, 'gantt-capacity-month':5400,
  'gantt-planboard-month':5400, 'complete-month':5900, 'complete-year':59900
});
function matchesOffer(id, interval, type, amount, seat, modules, taxRate) {
  const expected=effectiveCompanyModules({plan_key:id, moduleIds:['*']});
  return Object.hasOwn(priceTable,id) && priceTable[id]===amount && seat===5 && taxRate===2100 &&
    type==='recurring' && interval===(id.endsWith('-year')?'year':'month') &&
    Array.isArray(modules) && modules.length===expected.length && expected.every(key=>modules.includes(key));
}
function offers(config) {
  const modular=config.terms_version===LEGAL_PACKAGE_VERSION && config.plans.some(p=>isModularPlan(p.id)&&Number(p.enabled));
  return config.plans.filter(p=>isModularPlan(p.id) ? modular &&
    matchesOffer(p.id,p.interval,p.payment_type,p.amount_cents,p.seat_limit,parseJson(p.module_ids_json),config.tax_rate_bps)
    : !modular);
}
export async function catalog(db, env) {
  const config = await getBillingConfig(db);
  const runtime = runtimeBilling(env);
  const legal = await legalPackage(config.terms_version);
  const configReady = Number(config.enabled) && Number(config.approved) && config.terms_version;
  const plans = offers(config).map(plan => planView(plan, config));
  const orderIntakeAvailable = Boolean(configReady && plans.some(plan => plan.enabled && plan.amountCents > 0));
  const checkoutAvailable = orderIntakeAvailable && runtime.ready;
  return { ok:true, orderIntakeAvailable, checkoutAvailable, mode:runtime.mode, reason:checkoutAvailable ? null : 'Betalen is nog niet beschikbaar. Neem contact op voor de mogelijkheden.',
    plans, termsVersion:config.terms_version, legal:publicLegalPackage(legal), appUrl:runtime.appOrigin, testMode:runtime.mode === 'test' };
}
export async function settingsView(db, env) {
  const config = await getBillingConfig(db);
  return { ok:true, enabled:Boolean(config.enabled), approved:Boolean(config.approved), currency:config.currency,
    taxRateBps:config.tax_rate_bps, termsVersion:config.terms_version, seller:config.seller,
    plans:config.plans.map(p => planView(p, config, {hideUnapproved:false})), runtime:runtimeBilling(env), updatedAt:config.updated_at };
}
export function normalizeBillingAddress(value = {}, {seller = false, required = true, accountEmail = ''} = {}) {
  const clean = (key, max=180) => cleanString(value[key] || '', { max, field:key, allowEmpty:!required });
  const result = { name:clean(seller ? 'legalName' : 'name'), addressLine:clean('addressLine'), postalCode:clean('postalCode',24), city:clean('city',100),
    country:cleanString(value.country || 'NL', {max:2, pattern:/^[A-Z]{2}$/, field:'Land', allowEmpty:false}),
    email:value.email || accountEmail ? normalizeEmail(value.email || accountEmail) : '', vatId:cleanString(value.vatId || '',{max:40}),
    registrationId:cleanString(value.registrationId || '',{max:40}) };
  if (required && !result.email) throw httpError('E-mailadres ontbreekt.',400,'EMAIL_REQUIRED');
  if(Object.values(result).some(v=>!supportsInvoiceText(v)))throw httpError('De factuurgegevens bevatten een teken dat het factuurlettertype nog niet ondersteunt.',400,'INVOICE_CHARACTER_UNSUPPORTED');
  if (seller) { result.legalName=result.name; delete result.name; }
  return result;
}
export async function saveSettings(db, identity, body) {
  const enabled = body.enabled === true ? 1 : 0;
  const approved = body.approved === true ? 1 : 0;
  if (enabled && !approved) throw httpError('Bevestig eerst de definitieve verkoopprijzen en bedrijfsgegevens.',400,'BILLING_APPROVAL_REQUIRED');
  if (body.currency && body.currency !== 'EUR') throw httpError('Alleen EUR wordt ondersteund.',400,'BILLING_CURRENCY_UNSUPPORTED');
  const taxRateBps = integer(body.taxRateBps ?? 2100,0,10000,'Btw-tarief');
  const seller = normalizeBillingAddress(body.seller || {}, {seller:true,required:Boolean(approved)});
  if (approved && (!seller.vatId || !seller.registrationId)) throw httpError('Btw- en registratienummer van de verkoper ontbreken.',400,'SELLER_INCOMPLETE');
  const termsVersion=cleanString(body.termsVersion || '',{max:100,allowEmpty:!approved,field:'Versie verkoopvoorwaarden'});
  if(approved)await legalPackage(termsVersion);
  if (!Array.isArray(body.plans) || !body.plans.length || body.plans.length > 20) throw httpError('Geef 1 tot 20 pakketten op.',400,'PLANS_INVALID');
  const seen=new Set();
  const plans=body.plans.map(p=>{
    const id=cleanString(p.id,{max:64,pattern:PLAN_PATTERN,allowEmpty:false,field:'Pakketcode'});
    if(seen.has(id))throw httpError('Pakketcodes moeten uniek zijn.',400,'PLAN_DUPLICATE'); seen.add(id);
    if(!['month','year'].includes(p.interval)||!['recurring','oneoff'].includes(p.paymentType)) throw httpError('Ongeldige betaalperiode.',400,'PLAN_INTERVAL_INVALID');
    if(!supportsInvoiceText(p.name))throw httpError('De pakketnaam bevat een niet ondersteund factuurteken.',400,'INVOICE_CHARACTER_UNSUPPORTED');
    const amount=p.amountCents == null || p.amountCents === '' ? null : integer(p.amountCents,1,10000000,'Pakketprijs');
    if(p.enabled && amount == null)throw httpError('Een actief pakket heeft een prijs nodig.',400,'PLAN_PRICE_REQUIRED');
    const modules=Array.isArray(p.moduleIds)?[...new Set(p.moduleIds)]:['*'];
    if(!modules.length||modules.length>40||modules.some(m=>m!=='*'&&!COMPANY_MODULES.includes(m)))throw httpError('Modulekeuze is ongeldig.',400,'PLAN_MODULES_INVALID');
    if(isModularPlan(id) && p.enabled && (termsVersion!==LEGAL_PACKAGE_VERSION ||
      !matchesOffer(id,p.interval,p.paymentType,amount,Number(p.seatLimit??5),modules,taxRateBps)))
      throw httpError('Controleer de moduleprijs, vijf accounts, rechten en de bijbehorende voorwaarden.',400,'MODULAR_OFFER_INVALID');
    return {id,name:cleanString(p.name,{max:120,allowEmpty:false,field:'Pakketnaam'}),interval:p.interval,type:p.paymentType,amount,seat:integer(p.seatLimit??5,1,100000,'Gebruikerslimiet'),modules,enabled:p.enabled===true?1:0};
  });
  await db.batch([
    db.prepare('UPDATE cws_billing_config SET enabled=?,approved=?,tax_rate_bps=?,seller_json=?,terms_version=?,updated_by=?,updated_at=? WHERE id=1').bind(enabled,approved,taxRateBps,JSON.stringify(seller),termsVersion,identity.email,now()),
    db.prepare('UPDATE cws_billing_plans SET enabled=0'),
    ...plans.map(p=>db.prepare(`INSERT INTO cws_billing_plans(id,name,interval,payment_type,amount_cents,seat_limit,module_ids_json,enabled) VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET name=excluded.name,interval=excluded.interval,payment_type=excluded.payment_type,amount_cents=excluded.amount_cents,seat_limit=excluded.seat_limit,module_ids_json=excluded.module_ids_json,enabled=excluded.enabled,updated_at=CURRENT_TIMESTAMP`).bind(p.id,p.name,p.interval,p.type,p.amount,p.seat,JSON.stringify(p.modules),p.enabled)),
    eventStatement(db,null,null,'billing_settings_changed',{by:identity.email,enabled:Boolean(enabled),approved:Boolean(approved),planIds:plans.map(p=>p.id)})
  ]);
}
export function eventStatement(db, companyId, orderId, type, metadata={}) {
  return db.prepare('INSERT INTO cws_billing_events(company_id,order_id,event_type,metadata_json) VALUES(?,?,?,?)').bind(companyId,orderId,type,JSON.stringify(metadata));
}
export async function mollie(env, path, { method='GET', body, idempotencyKey }={}) {
  const key=String(env.MOLLIE_API_KEY||'');
  if(!KEY_PATTERN.test(key))throw httpError('Betaalprovider is niet ingericht.',503,'PAYMENT_PROVIDER_NOT_CONFIGURED');
  const url=new URL(path,MOLLIE_ORIGIN+'/v2/');
  if(url.origin!==MOLLIE_ORIGIN||!url.pathname.startsWith('/v2/'))throw httpError('Ongeldige betaalproviderroute.',500,'PAYMENT_ROUTE_INVALID');
  let response;
  // Never follow a provider redirect with credentials or payment data.
  try { response=await fetch(url.href,{method,headers:{Authorization:`Bearer ${key}`,Accept:'application/json',...(body?{'Content-Type':'application/json'}:{}),...(idempotencyKey?{'Idempotency-Key':idempotencyKey}:{})},body:body?JSON.stringify(body):undefined,redirect:'manual',signal:AbortSignal.timeout(12000)}); }
  catch { throw httpError('Betaalprovider is tijdelijk niet bereikbaar. Controleer de bestaande bestelling voordat u opnieuw probeert.',503,'PAYMENT_PROVIDER_UNAVAILABLE'); }
  if(!response.ok){
    const code=response.status===429?'PAYMENT_PROVIDER_RATE_LIMIT':response.status===409?'PAYMENT_PROVIDER_BUSY':response.status===404?'PAYMENT_PROVIDER_NOT_FOUND':'PAYMENT_PROVIDER_REJECTED';
    throw httpError(response.status===404?'Betaling is niet gevonden bij de provider.':'De betaalprovider kon dit verzoek niet verwerken.',response.status===404?404:503,code);
  }
  if(response.status===204)return null;
  try{return await response.json();}catch{throw httpError('Ongeldig antwoord van de betaalprovider.',502,'PAYMENT_PROVIDER_INVALID_RESPONSE');}
}
export async function webhookToken(env) {
  const secret=String(env.CWS_BILLING_WEBHOOK_SECRET||'');
  if(secret.length<32)throw httpError('Betaalmeldingen zijn niet ingericht.',503,'WEBHOOK_NOT_CONFIGURED');
  const key=await crypto.subtle.importKey('raw',textEncoder.encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign']);
  return Array.from(new Uint8Array(await crypto.subtle.sign('HMAC',key,textEncoder.encode('cws-mollie-webhook-v1')))).map(b=>b.toString(16).padStart(2,'0')).join('');
}
export async function checkWebhookToken(env, supplied) {
  const expected=await webhookToken(env); let diff=expected.length^String(supplied||'').length;
  for(let i=0;i<expected.length;i++)diff|=expected.charCodeAt(i)^(String(supplied||'').charCodeAt(i)||0);
  if(diff!==0)throw httpError('Betaalmelding geweigerd.',403,'WEBHOOK_FORBIDDEN');
}
export async function billingPlan(db, env, planId) {
  const config=await getBillingConfig(db),runtime=runtimeBilling(env);
  if(!Number(config.enabled)||!Number(config.approved))throw httpError('Betalen is nog niet beschikbaar.',503,'BILLING_NOT_ENABLED');
  if(!runtime.ready)throw httpError('Betalen is nog niet beschikbaar.',503,runtime.reasons[0]);
  const plan=offers(config).find(p=>p.id===planId&&Number(p.enabled)&&Number(p.amount_cents)>0);
  if(!plan)throw httpError('Dit pakket is niet beschikbaar.',400,'PLAN_UNAVAILABLE');
  return{config,runtime,plan,view:planView(plan,config),legal:await legalPackage(config.terms_version)};
}
export async function paymentMethods(db, env, planId, country='NL', uiLanguage='nl') {
  const {runtime,view}=await billingPlan(db,env,planId);
  if(!/^[A-Z]{2}$/.test(country))throw httpError('Ongeldige landcode.',400,'COUNTRY_INVALID');
  const params=new URLSearchParams({sequenceType:view.paymentType==='recurring'?'first':'oneoff','amount[value]':money(view.totalCents),'amount[currency]':view.currency,billingCountry:country,locale:{nl:'nl_NL',de:'de_DE',en:'en_US'}[language(uiLanguage)]});
  const result=await mollie(env,'methods?'+params);
  let methods=(result?._embedded?.methods||[]).filter(m=>/^[a-z][a-z0-9_]{1,40}$/.test(m.id)).map(m=>({id:m.id,name:String(m.description||m.id).slice(0,100)}));
  if(view.paymentType==='recurring'){
    const recurring=await mollie(env,'methods?'+new URLSearchParams({sequenceType:'recurring','amount[value]':money(view.totalCents),'amount[currency]':view.currency}));
    const enabled=new Set((recurring?._embedded?.methods||[]).map(m=>m.id));
    methods=methods.filter(m=>m.id==='ideal'?enabled.has('directdebit'):m.id==='creditcard'||m.id==='paypal'?enabled.has(m.id):false).map(m=>({...m,recurringMethod:m.id==='ideal'?'directdebit':m.id}));
  }
  return {ok:true,available:methods.length>0,mode:runtime.mode,methods,reason:methods.length?null:'Er is momenteel geen passende betaalmethode beschikbaar.'};
}
export function orderView(row) {
  const plan=parseJson(row.plan_snapshot_json);
  const previousPaymentReview=row.last_error_code==='PREVIOUS_PAYMENT_REVIEW_REQUIRED';
  return {id:row.id,status:row.status,fulfillmentStatus:row.fulfillment_status,mode:row.mode,amountCents:row.amount_cents,taxCents:row.tax_cents,totalCents:row.total_cents,currency:row.currency,
    planId:row.plan_id,planName:plan.name,interval:plan.interval,paymentType:plan.paymentType,createdAt:row.created_at,paidAt:row.paid_at,accessFrom:row.access_from||null,accessUntil:row.access_until,
    checkoutUrl:!previousPaymentReview&&!row.paid_at&&['open','pending','creating'].includes(row.status)?row.checkout_url:null,refundedCents:row.refunded_cents,chargebackCents:row.chargeback_cents,lastErrorCode:row.last_error_code||null,
    ...(row.legal_acceptance_id?{contractDownloadUrl:`/api/billing/contract?orderId=${encodeURIComponent(row.id)}`}:{ }),
    attemptNo:Number(row.attempt_no)||1,resumable:!previousPaymentReview&&Boolean(row.payment_id)&&['failed','canceled','expired'].includes(row.status)&&row.sequence_type!=='recurring'&&!row.paid_at};
}
export function validateOrderId(value) {
  if(!ORDER_PATTERN.test(String(value||'')))throw httpError('Bestelling is ongeldig.',400,'ORDER_INVALID');return String(value);
}
export async function getCompanyOrder(db, companyId, orderId) {
  const row=await db.prepare('SELECT * FROM cws_billing_orders WHERE id=? AND company_id=?').bind(validateOrderId(orderId),companyId).first();
  if(!row)throw httpError('Bestelling niet gevonden.',404,'ORDER_NOT_FOUND');return row;
}
export function addPeriod(value,interval) {
  if(!['month','year'].includes(interval))throw httpError('Ongeldige betaalperiode.',502,'PAYMENT_INTERVAL_INVALID');
  const start=new Date(value);if(!Number.isFinite(start.getTime()))throw httpError('Ongeldige betaalperiode.',502,'PAYMENT_DATE_INVALID');
  const day=start.getUTCDate();start.setUTCDate(1);start.setUTCMonth(start.getUTCMonth()+(interval==='year'?12:1));
  const last=new Date(Date.UTC(start.getUTCFullYear(),start.getUTCMonth()+1,0)).getUTCDate();start.setUTCDate(Math.min(day,last));return start.toISOString();
}
export function mollieSubscriptionInterval(interval) {
  // Mollie's API accepts days/weeks/months, not "1 year". Twelve calendar
  // months keep the annual anniversary, including February date clamping.
  if(interval==='month')return '1 month';
  if(interval==='year')return '12 months';
  throw httpError('De opgeslagen abonnementsperiode vereist controle.',409,'SUBSCRIPTION_INTERVAL_REVIEW_REQUIRED');
}
function validProviderId(value,prefix) { if(!new RegExp(`^${prefix}_[A-Za-z0-9]{5,80}$`).test(String(value||'')))throw httpError('Ongeldig antwoord van de betaalprovider.',502,'PAYMENT_PROVIDER_ID_INVALID');return value; }
export function checkoutUrl(value,method='') {
  let u;try{u=new URL(value);}catch{throw httpError('Betaallink ontbreekt.',502,'CHECKOUT_URL_INVALID');}
  // A verified Mollie iDEAL payment can link directly to the iDEAL bank picker.
  const ideal=method==='ideal'&&u.hostname==='pay.ideal.nl';
  if(u.protocol!=='https:'||u.username||u.password||u.port||!(ideal||u.hostname==='mollie.com'||u.hostname.endsWith('.mollie.com')))throw httpError('Betaallink is ongeldig.',502,'CHECKOUT_URL_INVALID');return u.href;
}
async function customerFor(db,env,company,identity,billing,mode,uiLanguage='nl') {
  const current=await db.prepare('SELECT provider_customer_id FROM cws_billing_customers WHERE company_id=? AND mode=?').bind(company.id,mode).first();
  if(current)return current.provider_customer_id;
  const customer=await mollie(env,'customers',{method:'POST',idempotencyKey:'cws-customer-'+await hash(company.id+':'+mode),body:{name:billing.name,email:billing.email,locale:{nl:'nl_NL',de:'de_DE',en:'en_US'}[language(uiLanguage)],metadata:{cwsCompanyId:company.id}}});
  const id=validProviderId(customer.id,'cst');
  await db.prepare('INSERT OR IGNORE INTO cws_billing_customers(company_id,mode,provider_customer_id) VALUES(?,?,?)').bind(company.id,mode,id).run();
  return (await db.prepare('SELECT provider_customer_id FROM cws_billing_customers WHERE company_id=? AND mode=?').bind(company.id,mode).first()).provider_customer_id;
}
export async function findProviderRecord(env,path,collection,predicate) {
  let next=path;
  for(let page=0;page<20;page++){
    const result=await mollie(env,next);const items=result?._embedded?.[collection]||[];
    const matches=items.filter(predicate);if(matches.length>1)throw httpError('Meerdere betaalregistraties vereisen controle.',409,'PAYMENT_REVIEW_REQUIRED');
    if(matches[0])return matches[0];
    next=result?._links?.next?.href;if(!next)return null;
  }
  throw httpError('De betaalregistratie vereist verdere controle.',409,'PAYMENT_REVIEW_REQUIRED');
}
export async function startCheckout(scope,env,body) {
  const {db,identity,company,tenantId}=scope;
  const requestedLanguage=language(body.language);
  if(!['pending','active'].includes(company.status))throw httpError('Dit bedrijf kan momenteel geen abonnement afsluiten.',409,'COMPANY_NOT_BILLABLE');
  const {config,runtime,view,legal}=await billingPlan(db,env,body.planId);
  if(scope.receipt && (body.totalCents!==view.totalCents || body.interval!==view.interval))throw httpError('Controleer de gewijzigde prijs.',409,'PLAN_CHANGED');
  const usedSeats=await db.prepare('SELECT COUNT(*) AS n FROM cws_reserved_company_seats WHERE company_id=?').bind(tenantId).first();
  if(Number(usedSeats.n)>view.seatLimit)throw httpError('Dit pakket heeft minder gebruikersplaatsen dan er momenteel actief zijn. Pas eerst de gebruikers aan.',409,'PLAN_SEAT_LIMIT_BELOW_USAGE');
  const billing=normalizeBillingAddress(body.billing,{accountEmail:identity.email});
  // Cross-border VAT/reverse-charge is deliberately not inferred from a VAT ID.
  if(billing.country!==config.seller.country)throw httpError('Voor een buitenlands factuuradres is een offerte op maat nodig.',400,'BILLING_COUNTRY_REVIEW_REQUIRED');
  if(body.acceptTerms!==true||body.termsVersion!==config.terms_version)throw httpError('Accepteer de actuele verkoopvoorwaarden.',400,'TERMS_ACCEPTANCE_REQUIRED');
  assertLegalConsent(legal,body,billing);
  if(view.paymentType==='recurring'&&body.acceptRecurring!==true)throw httpError('Toestemming voor de terugkerende betaling ontbreekt.',400,'RECURRING_CONSENT_REQUIRED');
  const requestKey=cleanString(body.idempotencyKey,{max:100,min:16,pattern:/^[A-Za-z0-9_-]+$/,allowEmpty:false,field:'Bestelkenmerk'});
  const method=cleanString(body.method,{max:40,pattern:/^[a-z][a-z0-9_]+$/,allowEmpty:false,field:'Betaalmethode'});
  const fingerprint=await hash(JSON.stringify({planId:view.id,billing,method,termsVersion:body.termsVersion,by:identity.email,...(legal?{legalDigest:legal.sha256,acceptBusiness:true}:{})}));
  let order=await db.prepare('SELECT * FROM cws_billing_orders WHERE company_id=? AND mode=? AND request_key=?').bind(tenantId,runtime.mode,requestKey).first();
  const currentResult=async()=>{const current=await getCompanyOrder(db,tenantId,order.id);return{ok:true,orderId:current.id,checkoutUrl:orderView(current).checkoutUrl,mode:current.mode,status:current.status};};
  if(order&&order.request_fingerprint!==fingerprint)throw httpError('Dit bestelkenmerk hoort bij andere gegevens.',409,'IDEMPOTENCY_CONFLICT');
  if(order?.last_error_code==='PREVIOUS_PAYMENT_REVIEW_REQUIRED')throw httpError('Een eerdere betaalpoging vereist controle. Maak geen nieuwe betaling aan.',409,'PREVIOUS_PAYMENT_REVIEW_REQUIRED');
  if(order?.payment_id)return{ok:true,orderId:order.id,checkoutUrl:orderView(order).checkoutUrl,mode:order.mode,status:order.status};
  const activeSub=await db.prepare("SELECT * FROM cws_billing_subscriptions WHERE company_id=? AND mode=? AND status IN('pending','active','past_due','creating','suspended')").bind(tenantId,runtime.mode).first();
  const settling=await db.prepare("SELECT o.id FROM cws_billing_orders o LEFT JOIN cws_billing_subscriptions s ON s.first_order_id=o.id WHERE o.company_id=? AND o.mode=? AND o.sequence_type='first' AND o.status='paid' AND o.refunded_cents<o.total_cents AND o.chargeback_cents=0 AND (s.id IS NULL OR (s.canceled_at IS NULL AND s.status NOT IN('canceled','completed'))) LIMIT 1").bind(tenantId,runtime.mode).first();
  if(activeSub||settling)throw httpError('Er bestaat al een abonnement voor dit bedrijf. Beheer dit eerst in het abonnementsoverzicht.',409,'SUBSCRIPTION_EXISTS');
  if(!order){
    const methods=await paymentMethods(db,env,view.id,billing.country,requestedLanguage);
    if(!methods.methods.some(m=>m.id===method))throw httpError('Deze betaalmethode is niet beschikbaar voor dit pakket.',400,'PAYMENT_METHOD_UNAVAILABLE');
    const id=crypto.randomUUID();
    const acceptedAt=now(),evidence=await legalEvidence({bundle:legal,orderId:id,attemptNo:1,companyId:tenantId,companyName:company.name,identity,billing,plan:view,seller:config.seller,recurring:view.paymentType==='recurring',acceptedAt});
    try{await db.batch([
      db.prepare(`INSERT INTO cws_billing_orders(id,company_id,created_by,plan_id,plan_snapshot_json,seller_snapshot_json,billing_json,currency,amount_cents,tax_cents,total_cents,tax_rate_bps,mode,request_key,request_fingerprint,method,sequence_type,terms_version,consent_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).bind(id,tenantId,identity.email,view.id,JSON.stringify({...view,language:requestedLanguage}),JSON.stringify(config.seller),JSON.stringify(billing),view.currency,view.amountCents,view.taxCents,view.totalCents,view.taxRateBps,runtime.mode,requestKey,fingerprint,method,view.paymentType==='recurring'?'first':'oneoff',config.terms_version,acceptedAt),
      ...(evidence?[insertLegalEvidence(db,evidence),db.prepare('UPDATE cws_billing_orders SET legal_acceptance_id=? WHERE id=? AND company_id=?').bind(evidence.id,id,tenantId)]:[])
    ]);}
    catch(error){
      const same=await db.prepare('SELECT * FROM cws_billing_orders WHERE company_id=? AND mode=? AND request_key=?').bind(tenantId,runtime.mode,requestKey).first();
      if(same&&same.request_fingerprint===fingerprint)order=same;
      else if(await db.prepare("SELECT id FROM cws_billing_orders WHERE company_id=? AND mode=? AND status IN('creating','open','pending','authorized')").bind(tenantId,runtime.mode).first())throw httpError('Er staat al een betaling open. Bekijk eerst de bestaande bestelling.',409,'CHECKOUT_ALREADY_OPEN');
      else throw error;
    }
    if(!order)order=await getCompanyOrder(db,tenantId,id);
  }
  if(legal&&!order.legal_acceptance_id)throw httpError('De contractregistratie ontbreekt. Er wordt geen betaling gestart; laat deze bestelling controleren.',409,'LEGAL_EVIDENCE_MISSING');
  // Snapshot the initial language with the order so retries, renewals and invoices
  // cannot drift with the browser or a delayed provider callback.
  const checkoutLanguage=language(parseJson(order.plan_snapshot_json).language,requestedLanguage);
  const customerId=order.provider_customer_id||await customerFor(db,env,company,identity,billing,runtime.mode,checkoutLanguage);
  const customerLinked=await db.prepare('UPDATE cws_billing_orders SET provider_customer_id=? WHERE id=? AND company_id=? AND attempt_no=? AND payment_id IS NULL').bind(customerId,order.id,tenantId,Number(order.attempt_no)||1).run();
  if(!Number(customerLinked.meta?.changes??customerLinked.changes))return currentResult();
  const keyHash=await hash(env.MOLLIE_API_KEY);
  let payment=null;
  if(order.provider_attempted_at){
    payment=await findProviderRecord(env,`customers/${customerId}/payments?limit=250`,'payments',p=>p.metadata?.cwsOrderId===order.id&&Number(p.metadata?.cwsAttemptNo||1)===Number(order.attempt_no||1));
    if(!payment&&(Date.now()-Date.parse(order.provider_attempted_at)>45*60*1000||order.provider_key_hash!==keyHash))throw httpError('Een eerdere betaalpoging moet eerst worden gecontroleerd. Er wordt geen tweede betaling aangemaakt.',409,'PAYMENT_REVIEW_REQUIRED');
  }
  if(!payment){
    const redirect=scope.receipt?new URL('/betalen/',runtime.publicOrigin):new URL('/betalen/status/',runtime.appOrigin);
    if(scope.receipt)redirect.hash='receipt='+scope.receipt;
    else {redirect.searchParams.set('orderId',order.id);redirect.searchParams.set('company',tenantId);}
    if(body.language!==undefined||parseJson(order.plan_snapshot_json).language)redirect.searchParams.set('lang',checkoutLanguage);
    // A customer can return after their Access session expired. Enter through
    // the CWS chooser, keeping order and company IDs out of the public query.
    // Anonymous checkout has a separate receipt flow.
    let returnTarget=redirect;
    if(!scope.receipt && runtime.publicOrigin==='https://www.cws-planning.com'
      && ['https://planning-cop.pages.dev','https://app.cws-planning.com','https://app.cws-planning.nl'].includes(runtime.appOrigin)){
      returnTarget=new URL('/inloggen/',runtime.publicOrigin);
      returnTarget.hash='cws-open?'+new URLSearchParams({next:redirect.pathname+redirect.search});
    }
    const webhook=new URL('/api/billing/webhook',runtime.publicOrigin);webhook.searchParams.set('token',await webhookToken(env));
    const plan=parseJson(order.plan_snapshot_json);
    const claimed=await db.prepare("UPDATE cws_billing_orders SET provider_attempted_at=COALESCE(provider_attempted_at,?),provider_key_hash=COALESCE(provider_key_hash,?) WHERE id=? AND company_id=? AND attempt_no=? AND payment_id IS NULL AND (last_error_code IS NULL OR last_error_code<>'PREVIOUS_PAYMENT_REVIEW_REQUIRED')").bind(now(),keyHash,order.id,tenantId,Number(order.attempt_no)||1).run();
    if(!Number(claimed.meta?.changes??claimed.changes))return currentResult();
    try{payment=await mollie(env,'payments',{method:'POST',idempotencyKey:'cws-checkout-'+order.id+(Number(order.attempt_no)>1?'-a'+order.attempt_no:''),body:{amount:{currency:order.currency,value:money(order.total_cents)},description:`CWS ${plan.name.replace(/^CWS\s+/i,'')} ${order.id.slice(0,8)}`,method:order.method,customerId,sequenceType:order.sequence_type,redirectUrl:returnTarget.href,webhookUrl:webhook.href,locale:{nl:'nl_NL',de:'de_DE',en:'en_US'}[checkoutLanguage],billingAddress:{organizationName:billing.name,streetAndNumber:billing.addressLine,postalCode:billing.postalCode,city:billing.city,country:billing.country,email:billing.email},metadata:{cwsOrderId:order.id,cwsCompanyId:tenantId,cwsAttemptNo:Number(order.attempt_no)||1}}});}
    catch(error){await db.prepare("UPDATE cws_billing_orders SET last_error_code=?,updated_at=? WHERE id=? AND attempt_no=? AND payment_id IS NULL AND (last_error_code IS NULL OR last_error_code<>'PREVIOUS_PAYMENT_REVIEW_REQUIRED')").bind(error.code||'PAYMENT_PROVIDER_UNAVAILABLE',now(),order.id,Number(order.attempt_no)||1).run();throw error;}
  }
  validProviderId(payment.id,'tr');
  if(payment.amount?.currency!==order.currency||cents(payment.amount?.value)!==order.total_cents||payment.metadata?.cwsOrderId!==order.id||Number(payment.metadata?.cwsAttemptNo||1)!==Number(order.attempt_no||1)||payment.customerId!==customerId||payment.mode!==runtime.mode)throw httpError('Betaalgegevens komen niet overeen met de bestelling.',502,'PAYMENT_MISMATCH');
  if(!['open','pending','authorized','paid','canceled','expired','failed'].includes(payment.status))throw httpError('Onbekende betaalstatus.',502,'PAYMENT_STATUS_INVALID');
  const url=payment._links?.checkout?.href?checkoutUrl(payment._links.checkout.href,order.method):null;
  if(!url&&!TERMINAL_PAYMENT_STATUSES.has(payment.status))throw httpError('Betaallink ontbreekt.',502,'CHECKOUT_URL_INVALID');
  await db.prepare(`UPDATE cws_billing_orders SET payment_id=?,
    status=CASE WHEN paid_at IS NOT NULL OR status='paid' OR ?='paid' THEN 'paid' WHEN status IN('failed','canceled','expired') THEN status ELSE ? END,
    checkout_url=?,last_error_code=CASE WHEN last_error_code='PREVIOUS_PAYMENT_REVIEW_REQUIRED' THEN last_error_code ELSE NULL END,updated_at=?
    WHERE id=? AND company_id=? AND mode=? AND attempt_no=? AND (payment_id IS NULL OR payment_id=?)`)
    .bind(payment.id,payment.status,payment.status,url,now(),order.id,tenantId,runtime.mode,Number(order.attempt_no)||1,payment.id).run();
  // Read the order after the guarded write. A webhook or a resumed attempt may
  // have won the race; never return an obsolete checkout link from its response.
  return currentResult();
}
export async function readBillingBody(request){return readJsonBody(request,32000);}
