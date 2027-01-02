import {onRequestGet as moduleGet,onRequestPost as modulePost} from '../../../functions/api/billing/modules.js';
import { readFile } from 'node:fs/promises';
import mailWorker from '../../../workers/mail-relay/index.mjs';
import { dispatchBillingMail, dispatchInvoiceMail } from '../../../functions/api/_billing_email.js';
import { invoicePdf } from '../../../functions/api/_billing_pdf.js';
import { onRequestPost as retryInvoiceEmail } from '../../../functions/api/billing/email.js';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import test from 'node:test';
import { createMigratedDb } from '../helpers/d1-sqlite.mjs';
import { makeContext, makeRequest, jsonBody } from '../helpers/context.mjs';
import { provisionCompany, requireCompanyContext } from '../../../functions/api/_tenancy.js';
import { saveSettings, webhookToken, catalog, mollie, checkoutUrl } from '../../../functions/api/_billing.js';
import { reconcilePayment } from '../../../functions/api/_billing_lifecycle.js';
import { onRequestGet as getCatalog } from '../../../functions/api/billing/catalog.js';
import { onRequestPost as createDraft } from '../../../functions/api/billing/draft.js';
import { onRequestPost as readDraft } from '../../../functions/api/billing/draft-details.js';
import { onRequestPost as checkout } from '../../../functions/api/billing/checkout.js';
import { onRequestGet as getStatus } from '../../../functions/api/billing/status.js';
import { onRequestPost as webhook } from '../../../functions/api/billing/webhook.js';
import { onRequestPost as cancel } from '../../../functions/api/billing/subscription.js';
import { onRequestGet as invoice } from '../../../functions/api/billing/invoice.js';
import { onRequestPut as settings } from '../../../functions/api/billing/settings.js';
import { onRequestGet as overview } from '../../../functions/api/billing/overview.js';
import { onRequestPost as reconcile } from '../../../functions/api/billing/reconcile.js';
import { onRequestGet as adminGet, onRequestPost as adminPost } from '../../../functions/api/billing/admin.js';
import { onRequestGet as profileGet, onRequestPut as profilePut } from '../../../functions/api/billing/profile.js';
import { LEGAL_PACKAGE_VERSION,legalPackage } from '../../../functions/api/_legal.js';
import { onRequestGet as contractGet } from '../../../functions/api/billing/contract.js';

const runtime=(mode='live')=>({MOLLIE_API_KEY:mode+'_123456789012345678901234567890',CWS_BILLING_WEBHOOK_SECRET:'fixture-secret-at-least-thirty-two-characters',CWS_PUBLIC_URL:'https://public.example.test',CWS_APP_URL:'https://app.example.test',CWS_BILLING_LIVE_ENABLED:'true',CWS_PLATFORM_ADMIN_EMAILS:'admin@example.test'});
const approvedConfig={enabled:true,approved:true,currency:'EUR',taxRateBps:2100,termsVersion:'2026-12-test',seller:{legalName:'Testverkoper BV',addressLine:'Teststraat 1',postalCode:'1000 AA',city:'Teststad',country:'NL',email:'billing@example.test',vatId:'NL123456789B01',registrationId:'12345678'},plans:[
  {id:'test-year',name:'Test jaarpakket',interval:'year',paymentType:'oneoff',amountCents:99000,seatLimit:10,moduleIds:['*'],enabled:true},
  {id:'test-month',name:'Test maandpakket',interval:'month',paymentType:'recurring',amountCents:9900,seatLimit:10,moduleIds:['*'],enabled:true}
]};

test('provider redirects 301/302/303/307/308 never receive a follow-up request or forwarded payment secrets',async t=>{
  const nativeFetch=globalThis.fetch,requests=[],optionsSeen=[];
  let responseStatus=301;
  const server=createServer(async(request,response)=>{
    let body='';for await(const chunk of request)body+=chunk;
    requests.push({path:request.url,method:request.method,headers:request.headers,body});
    response.writeHead(request.url==='/provider'?responseStatus:200,{'Content-Type':'application/json',Location:'/redirect-target'});
    response.end(JSON.stringify({id:'tr_redirect_guard_fixture'}));
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  t.after(()=>new Promise(resolve=>{server.closeAllConnections();server.close(resolve);}));
  const origin=`http://127.0.0.1:${server.address().port}`,env=runtime('test');
  t.mock.method(globalThis,'fetch',(url,options)=>{
    optionsSeen.push({url,redirect:options.redirect});
    // Native fetch proves that Location is not followed; the provider is local.
    return nativeFetch(origin+'/provider',options);
  });
  const body={description:'fixture payment',amount:{currency:'EUR',value:'10.00'}};
  for(const status of [301,302,303,307,308]){
    responseStatus=status;
    await assert.rejects(()=>mollie(env,'payments',{method:'POST',body,idempotencyKey:'redirect-fixture-'+status}),
      error=>error?.status===503&&error?.code==='PAYMENT_PROVIDER_REJECTED');
    assert.equal(optionsSeen.at(-1).url,'https://api.mollie.com/v2/payments');
    assert.equal(optionsSeen.at(-1).redirect,'manual');
  }
  assert.equal(requests.length,5,'only five initial requests; no redirect target is contacted');
  for(const request of requests){
    assert.equal(request.path,'/provider');assert.equal(request.method,'POST');
    assert.equal(request.headers.authorization,'Bearer '+env.MOLLIE_API_KEY);
    assert.match(request.headers['idempotency-key'],/^redirect-fixture-(301|302|303|307|308)$/);
    assert.deepEqual(JSON.parse(request.body),body);
  }
  responseStatus=200;
  assert.deepEqual(await mollie(env,'payments',{method:'POST',body}),{id:'tr_redirect_guard_fixture'});
  assert.equal(requests.length,6,'a direct successful provider response remains accepted');
});

function fakeMollie(t){
  const original=globalThis.fetch;const state={payments:new Map(),customers:new Map(),subscriptions:new Map(),calls:[],replays:new Map(),validMandate:true,failPaymentCreate:false};
  globalThis.fetch=async (input,init={})=>{
    const url=new URL(input);assert.equal(url.origin,'https://api.mollie.com');
    const method=init.method||'GET',body=init.body?JSON.parse(init.body):null;
    state.calls.push({method,path:url.pathname,query:url.search,body,headers:init.headers});
    const reply=(value,status=200)=>new Response(JSON.stringify(value),{status,headers:{'Content-Type':'application/json'}});
    const mode=String(init.headers.Authorization).includes('test_')?'test':'live';
    const key=init.headers['Idempotency-Key'];
    if(method==='POST'&&key&&state.replays.has(key))return reply(state.replays.get(key),201);
    if(url.pathname==='/v2/methods')return reply({_embedded:{methods:(url.searchParams.get('sequenceType')==='recurring'?['directdebit','creditcard']:['ideal','wero','creditcard']).map(id=>({id,description:id}))}});
    if(url.pathname==='/v2/customers'&&method==='POST'){
      const c={id:'cst_mock'+String(state.customers.size+1).padStart(6,'0'),...body};state.customers.set(c.id,c);state.replays.set(key,c);return reply(c,201);
    }
    if(url.pathname==='/v2/payments'&&method==='POST'){
      if(state.failPaymentCreate)throw new Error('injected uncertain network failure');
      const p={id:'tr_mock'+String(state.payments.size+1).padStart(6,'0'),...body,mode,status:'open',createdAt:'2026-12-01T10:00:00.000Z',_links:{checkout:{href:state.checkoutHref||'https://www.mollie.com/checkout/fixture'}}};state.payments.set(p.id,p);state.replays.set(key,p);return reply(p,201);
    }
    const paymentMatch=/^\/v2\/payments\/(tr_\w+)$/.exec(url.pathname);
    if(paymentMatch){const p=state.payments.get(paymentMatch[1]);return reply(p||{},p?200:404);}
    const customerPayments=/^\/v2\/customers\/(cst_\w+)\/payments$/.exec(url.pathname);
    if(customerPayments)return reply({_embedded:{payments:[...state.payments.values()].filter(p=>p.customerId===customerPayments[1])}});
    const mandates=/^\/v2\/customers\/(cst_\w+)\/mandates$/.exec(url.pathname);
    if(mandates)return reply({_embedded:{mandates:state.validMandate?[{id:'mdt_valid12345',status:'valid',method:'directdebit',scopes:['customer-not-present']}]:[]}});
    const subscriptions=/^\/v2\/customers\/(cst_\w+)\/subscriptions$/.exec(url.pathname);
    if(subscriptions){
      if(method==='GET')return reply({_embedded:{subscriptions:[...state.subscriptions.values()].filter(s=>s.customerId===subscriptions[1])}});
      if(method==='POST'){
        // Observed Mollie contract: selecting a specific mandate excludes method.
        // Returning the request unchanged hid this real provider rejection.
        if(body.method!=null&&body.mandateId!=null)return reply({status:422,title:'Unprocessable Entity',detail:"The 'method' and 'mandateId' parameters are mutually exclusive."},422);
        const selectedMethod=body.method??(body.mandateId==='mdt_valid12345'?'directdebit':null);
        const s={id:'sub_mock'+String(state.subscriptions.size+1).padStart(6,'0'),customerId:subscriptions[1],...body,method:selectedMethod,status:'active',nextPaymentDate:body.startDate};state.subscriptions.set(s.id,s);state.replays.set(key,s);return reply(s,201);
      }
    }
    const sub=/^\/v2\/customers\/(cst_\w+)\/subscriptions\/(sub_\w+)$/.exec(url.pathname);
    if(sub&&method==='PATCH'){
      const agreement=state.subscriptions.get(sub[2]);
      if(!agreement||agreement.customerId!==sub[1]||agreement.status!=='active')return reply({},404);
      if(state.rejectPatch)return reply({},422);
      Object.assign(agreement,body);
      if(state.losePatchResponse)throw Error('Simulated connection loss after provider update');
      return reply(agreement);
    }
    if(sub&&['GET','DELETE'].includes(method)){const s=state.subscriptions.get(sub[2]);if(!s||s.customerId!==sub[1])return reply({},404);if(method==='DELETE')s.status='canceled';return reply(s);}
    throw new Error('Unexpected mocked Mollie request '+method+' '+url.pathname);
  };
  t.after(()=>{globalThis.fetch=original;});return state;
}
async function fixture(t,{mode='live',configure=true,trialWorkspace=false}={}){
  // The provider fixtures settle on 1 December 2026. Anchor their clock
  // inside the paid period, regardless of the day the suite runs. Module
  // trials use their own current timestamps. Keep real network timers.
  if(!trialWorkspace)t.mock.timers.enable({apis:['Date'],now:new Date('2026-12-02T10:00:00.000Z')});
  const db=createMigratedDb();t.after(()=>db.close());const provider=fakeMollie(t);
  await provisionCompany(db,{id:'company_a',name:'Bedrijf A',ownerEmail:'a@example.test',...(trialWorkspace?{status:'active',startTrial:true,starterDemo:true}:{})});
  await provisionCompany(db,{id:'company_b',name:'Bedrijf B',ownerEmail:'b@example.test'});
  if(configure)await saveSettings(db,{email:'admin@example.test'},approvedConfig);
  const env=runtime(mode);
  function ctx(path,{company='company_a',email=company==='company_b'?'b@example.test':'a@example.test',...options}={}){
    return makeContext(db,makeRequest('http://127.0.0.1'+path,{...options,email,headers:{Cookie:'cws_company='+company,'X-CWS-Company':company,...options.headers}}),env);
  }
  const body=(changes={})=>({planId:'test-year',method:'wero',billing:{name:'Bedrijf A',email:'a@example.test',addressLine:'Klantstraat 2',postalCode:'2000 BB',city:'Klantstad',country:'NL'},acceptTerms:true,termsVersion:approvedConfig.termsVersion,idempotencyKey:'fixture-checkout-0001',...changes});
  async function begin(changes={},options={}){const response=await checkout(ctx('/api/billing/checkout',{method:'POST',body:body(changes),...options}));return{response,data:await jsonBody(response)};}
  async function markPaid(orderId,at='2026-12-01T10:00:00.000Z'){
    const order=await db.prepare('SELECT * FROM cws_billing_orders WHERE id=?').bind(orderId).first();const p=provider.payments.get(order.payment_id);p.status='paid';p.paidAt=at;return p;
  }
  async function notify(id){const token=await webhookToken(env);return webhook(makeContext(db,new Request('https://public.example.test/api/billing/webhook?token='+token,{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({id})}),env));}
  return{db,provider,env,ctx,body,begin,markPaid,notify};
}

test('new installation has no invented prices or enabled checkout and performs no provider request',async t=>{
  const f=await fixture(t,{configure:false});const r=await getCatalog(f.ctx('/api/billing/catalog'));const c=await jsonBody(r);
  assert.equal(r.status,200);assert.equal(c.checkoutAvailable,false);assert.ok(c.plans.every(p=>p.amountCents===null));assert.equal(f.provider.calls.length,0);
  assert.ok(c.plans.every(p=>p.seatLimit===5&&p.paymentType==='recurring'&&!p.enabled));
  const bad=await f.begin();assert.equal(bad.response.status,503);assert.equal(bad.data.code,'BILLING_NOT_ENABLED');assert.equal(f.provider.calls.length,0);
});
test('public order intake survives Access only for its intended login and consumes one order across retries', async t => {
  const f = await fixture(t);
  const billing = {...f.body().billing, email:'accounts@example.test', vatId:'', registrationId:'12345678'};
  const input = {method:'ideal',acceptTerms:true,termsVersion:approvedConfig.termsVersion,planId:'test-year', accountEmail:'A@EXAMPLE.TEST', billing};
  const publicContext = body => makeContext(f.db,makeRequest('https://public.example.test/api/billing/draft',{method:'POST',body}),{CWS_LOCAL_AUTH_BYPASS:'false'});
  const intake = await catalog(f.db,{});
  assert.equal(intake.orderIntakeAvailable,true);
  assert.equal(intake.checkoutAvailable,false);
  for(const change of [{acceptTerms:false},{termsVersion:'old'},{method:''}])
    assert.equal((await createDraft(publicContext({...input,...change}))).status,400);
  const created = await createDraft(publicContext(input));
  assert.equal(created.status,201);
  const {draftId} = await created.json();
  assert.match(draftId,/^[a-f0-9]{64}$/);
  const stored = JSON.stringify(await f.db.prepare('SELECT * FROM cws_checkout_drafts').first());
  for (const plain of [draftId, billing.name, billing.email, input.accountEmail.toLowerCase(), billing.addressLine]) assert.equal(stored.includes(plain),false);
  assert.equal(f.provider.calls.length,0);
  assert.equal(await f.db.prepare('SELECT count(*) FROM cws_billing_orders').first('count(*)'),0);
  const details = email => readDraft(f.ctx('/api/billing/draft-details',{method:'POST',email,body:{draftId}}));
  assert.equal((await details(billing.email)).status,404);
  assert.equal((await details('b@example.test')).status,404);
  for (let i=0;i<2;i++) {
    const restored = await details('a@example.test');
    assert.equal(restored.headers.get('Cache-Control'),'no-store');
    assert.deepEqual(await restored.json(),{ok:true,planId:'test-year',billing,method:'ideal'});
  }
  assert.equal((await readDraft(publicContext({draftId}))).status,401);
  assert.equal((await f.begin({draftId,billing,acceptTerms:false})).response.status,400);
  await provisionCompany(f.db,{id:'company_other',name:'Andere omgeving',ownerEmail:'a@example.test'});
  const wrongCompany = await f.begin({draftId,billing},{company:'company_other',email:'a@example.test'});
  assert.equal(wrongCompany.data.code,'CHECKOUT_DRAFT_UNAVAILABLE');
  const wrongAccount = await f.begin({draftId,billing},{company:'company_b'});
  assert.equal(wrongAccount.data.code,'CHECKOUT_DRAFT_UNAVAILABLE');
  const first = await f.begin({draftId,billing});
  assert.equal(first.response.status,200,JSON.stringify(first.data));
  const later = await f.begin({draftId,billing,idempotencyKey:'another-browser-tab-checkout-id'});
  assert.equal(later.data.orderId,first.data.orderId);
  assert.equal(f.provider.payments.size,1);
  assert.deepEqual(await (await details('a@example.test')).json(),{ok:true,companyId:'company_a',orderId:first.data.orderId});
  assert.equal(await f.db.prepare('SELECT sealed_billing FROM cws_checkout_drafts').first('sealed_billing'),null);
  await f.db.exec('DELETE FROM cws_checkout_drafts');
  assert.equal((await details('a@example.test')).status,404);
  assert.equal((await f.begin({draftId,billing})).data.orderId,first.data.orderId);
  assert.equal(f.provider.payments.size,1);
});

test('public draft intake rejects closed or invalid offers and expires and limits anonymous submissions',async t=>{
  const f = await fixture(t);
  const input = {method:'ideal',acceptTerms:true,termsVersion:approvedConfig.termsVersion,planId:'test-month',accountEmail:'first-admin@example.test',billing:f.body().billing};
  const context = body => f.ctx('/api/billing/draft',{method:'POST',body});
  assert.equal((await createDraft(context({...input,planId:'retired-plan'}))).status,409);
  assert.equal((await createDraft(context({...input,accountEmail:'invalid'}))).status,400);
  await f.db.exec('UPDATE cws_billing_config SET approved=0');
  assert.equal((await createDraft(context(input))).status,409);
  assert.equal((await catalog(f.db,{})).orderIntakeAvailable,false);
  await f.db.exec('UPDATE cws_billing_config SET approved=1');
  const created = await (await createDraft(context(input))).json();
  const readWithoutCompany=()=>readDraft(makeContext(f.db,makeRequest('http://127.0.0.1/api/billing/draft-details',
    {method:'POST',email:input.accountEmail,body:{draftId:created.draftId}})));
  assert.equal((await readWithoutCompany()).status,200);
  await f.db.exec('UPDATE cws_checkout_drafts SET expires_at=1');
  assert.equal((await readWithoutCompany()).status,404);
  const submissions = await Promise.all(Array.from({length:13},()=>createDraft(context(input))));
  assert.equal(submissions.filter(response=>response.status===201).length,12);
  assert.equal(submissions.filter(response=>response.status===429).length,1);
  assert.equal(await f.db.prepare('SELECT count(*) AS n FROM cws_checkout_drafts').first('n'),12);
  assert.equal(f.provider.calls.length,0);
});
test('public plans describe the released customer modules without rewriting commercial entitlements',async t=>{
  const f=await fixture(t);
  await f.db.prepare("UPDATE cws_billing_plans SET module_ids_json=? WHERE id='test-month'").bind(JSON.stringify(['gantt','capaciteit','transport'])).run();
  const result=await catalog(f.db,f.env);
  const yearly=result.plans.find(plan=>plan.id==='test-year'),monthly=result.plans.find(plan=>plan.id==='test-month');
  assert.deepEqual(yearly.moduleIds,['*']);
  assert.deepEqual(yearly.availableModuleIds,['projecten','gantt','capaciteit','instellingen']);
  assert.deepEqual(monthly.moduleIds,['gantt','capaciteit','transport']);
  assert.deepEqual(monthly.availableModuleIds,['gantt','capaciteit']);
  assert.equal((await f.db.prepare("SELECT module_ids_json FROM cws_billing_plans WHERE id='test-year'").first()).module_ids_json,'["*"]');
  assert.equal(f.provider.calls.length,0);
});
test('only platform owner can approve commercial prices',async t=>{
  const f=await fixture(t,{configure:false});const r=await settings(f.ctx('/api/billing/settings',{method:'PUT',body:approvedConfig}));assert.equal(r.status,403);
  assert.equal((await catalog(f.db,f.env)).checkoutAvailable,false);
});
test('checkout snapshots server prices, customer address and mode and uses app return/public webhook',async t=>{
  const f=await fixture(t);const {response,data}=await f.begin({amountCents:1,totalCents:1});assert.equal(response.status,200,JSON.stringify(data));
  const p=f.provider.payments.values().next().value;assert.equal(p.amount.value,'1197.90');assert.equal(p.sequenceType,'oneoff');
  const returnUrl=new URL(p.redirectUrl);
  assert.equal(returnUrl.origin,'https://app.example.test');
  assert.equal(returnUrl.pathname,'/betalen/status/');
  assert.equal(returnUrl.searchParams.get('orderId'),data.orderId);
  assert.equal(returnUrl.searchParams.get('company'),'company_a');
  assert.deepEqual([...returnUrl.searchParams.keys()].sort(),['company','lang','orderId']);
  assert.equal(returnUrl.searchParams.get('lang'),'nl');
  assert.equal(new URL(p.webhookUrl).origin,'https://public.example.test');
  assert.ok(new URL(p.webhookUrl).searchParams.get('token'));assert.equal(data.mode,'live');
  const replay=await f.begin();assert.equal(replay.data.orderId,data.orderId);assert.equal(f.provider.payments.size,1);
  const conflict=await f.begin({billing:{...f.body().billing,city:'Andere plaats'}});assert.equal(conflict.response.status,409);assert.equal(conflict.data.code,'IDEMPOTENCY_CONFLICT');
});
test('wrong-company tab header and unauthorized role cannot create checkout',async t=>{
  const f=await fixture(t);let r=await f.begin({}, {headers:{'X-CWS-Company':'company_b'}});assert.equal(r.response.status,409);
  await f.db.prepare("INSERT INTO cws_memberships(company_id,email,display_name,role,active) VALUES('company_a','viewer@example.test','Viewer','viewer',1)").run();
  r=await f.begin({}, {email:'viewer@example.test'});assert.equal(r.response.status,403);assert.equal(f.provider.payments.size,0);
});
test('checkout preserves NL/DE/EN through provider locale, return and cancelled-order retry without changing company or price',async t=>{
  const f=await fixture(t);
  for(const [language,locale] of [['nl','nl_NL'],['de','de_DE'],['en','en_US']]){
    const first=await f.begin({language,idempotencyKey:'language-checkout-'+language});
    assert.equal(first.response.status,200,JSON.stringify(first.data));
    const order=await f.db.prepare('SELECT * FROM cws_billing_orders WHERE id=?').bind(first.data.orderId).first();
    const payment=f.provider.payments.get(order.payment_id),target=new URL(payment.redirectUrl);
    assert.equal(payment.locale,locale);assert.equal(target.searchParams.get('lang'),language);
    assert.equal(target.searchParams.get('company'),'company_a');assert.equal(target.searchParams.get('orderId'),first.data.orderId);
    assert.equal(payment.amount.value,'1197.90');assert.equal(target.origin,'https://app.example.test');
    payment.status='canceled';
    await getStatus(f.ctx('/api/billing/status?orderId='+first.data.orderId));
    const retry=await f.begin({language,resumeOrderId:first.data.orderId,idempotencyKey:'language-retry-'+language});
    assert.equal(retry.response.status,200,JSON.stringify(retry.data));assert.equal(retry.data.orderId,first.data.orderId);
    const latest=await f.db.prepare('SELECT * FROM cws_billing_orders WHERE id=?').bind(first.data.orderId).first();
    const nextPayment=f.provider.payments.get(latest.payment_id);
    assert.equal(nextPayment.locale,locale);assert.equal(new URL(nextPayment.redirectUrl).searchParams.get('lang'),language);
    assert.equal(latest.company_id,'company_a');assert.equal(latest.amount_cents,99000);
    nextPayment.status='canceled';await getStatus(f.ctx('/api/billing/status?orderId='+first.data.orderId));
  }
});
test('unsupported checkout language cannot inject an external return destination',async t=>{
  const f=await fixture(t),result=await f.begin({language:'https://attacker.invalid/'});
  assert.equal(result.response.status,200);const payment=f.provider.payments.values().next().value;
  assert.equal(payment.locale,'nl_NL');const target=new URL(payment.redirectUrl);
  assert.equal(target.origin,'https://app.example.test');assert.equal(target.searchParams.get('lang'),'nl');
});
test('monthly Wero is rejected and explicit recurring consent is required',async t=>{
  const f=await fixture(t);let r=await f.begin({planId:'test-month'});assert.equal(r.data.code,'RECURRING_CONSENT_REQUIRED');
  r=await f.begin({planId:'test-month',acceptRecurring:true});assert.equal(r.data.code,'PAYMENT_METHOD_UNAVAILABLE');assert.equal(f.provider.payments.size,0);
});
test('verified live payment activates only the linked company once and emits a scoped PDF',async t=>{
  const f=await fixture(t);const b=await f.begin();assert.equal(b.response.status,200,JSON.stringify(b.data));const p=await f.markPaid(b.data.orderId);
  let r=await f.notify(p.id);assert.equal(r.status,200,await r.text());
  const first=await f.db.prepare('SELECT * FROM cws_companies WHERE id=?').bind('company_a').first();assert.equal(first.status,'active');assert.equal(first.seat_limit,10);assert.equal(first.billing_access_until,'2027-12-01T10:00:00.000Z');
  r=await f.notify(p.id);assert.equal(r.status,200);assert.equal((await f.db.prepare("SELECT COUNT(*) AS n FROM cws_billing_invoices WHERE kind='invoice'").first()).n,1);
  assert.equal((await f.db.prepare("SELECT billing_access_until FROM cws_companies WHERE id='company_a'").first()).billing_access_until,first.billing_access_until);
  assert.equal((await f.db.prepare("SELECT status FROM cws_companies WHERE id='company_b'").first()).status,'pending');
  const currentOverview=await jsonBody(await overview(f.ctx('/api/billing/overview')));
  assert.equal(currentOverview.planKey,'test-year');assert.equal(currentOverview.billingStatus,'active');assert.equal(currentOverview.accessUntil,first.billing_access_until);
  const inv=await f.db.prepare('SELECT id FROM cws_billing_invoices').first();
  const pdf=await invoice(f.ctx('/api/billing/invoice?id='+inv.id));assert.equal(pdf.status,200);assert.equal(pdf.headers.get('Content-Type'),'application/pdf');assert.ok((await pdf.text()).startsWith('%PDF-1.7'));
  const other=await invoice(f.ctx('/api/billing/invoice?id='+inv.id,{company:'company_b'}));assert.equal(other.status,404);
  const statusOther=await getStatus(f.ctx('/api/billing/status?orderId='+b.data.orderId,{company:'company_b'}));assert.equal(statusOther.status,404);
});
test('a test-mode paid callback never grants live company access',async t=>{
  const f=await fixture(t,{mode:'test'});const b=await f.begin();const p=await f.markPaid(b.data.orderId);const r=await f.notify(p.id);assert.equal(r.status,200,await r.text());
  const c=await f.db.prepare("SELECT status,billing_access_until FROM cws_companies WHERE id='company_a'").first();assert.equal(c.status,'pending');assert.equal(c.billing_access_until,null);
  const order=await f.db.prepare('SELECT fulfillment_status FROM cws_billing_orders WHERE id=?').bind(b.data.orderId).first();assert.equal(order.fulfillment_status,'test_completed');
});
test('invalid callback token or forged amount cannot activate a company',async t=>{
  const f=await fixture(t);const b=await f.begin();const p=await f.markPaid(b.data.orderId);
  const before=f.provider.calls.length;
  const denied=await webhook(makeContext(f.db,new Request('https://public.example.test/api/billing/webhook?token=forged',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:'id='+p.id}),f.env));
  assert.equal(denied.status,403);assert.equal(f.provider.calls.length,before);
  p.amount.value='0.01';const bad=await f.notify(p.id);assert.equal(bad.status,409);assert.equal((await f.db.prepare("SELECT status FROM cws_companies WHERE id='company_a'").first()).status,'pending');
});
test('manual pause survives a successful payment callback',async t=>{
  const f=await fixture(t);const b=await f.begin();await f.db.prepare("UPDATE cws_companies SET status='paused' WHERE id='company_a'").run();const p=await f.markPaid(b.data.orderId);
  const r=await f.notify(p.id);assert.equal(r.status,200,await r.text());assert.equal((await f.db.prepare("SELECT status FROM cws_companies WHERE id='company_a'").first()).status,'paused');
});
test('first monthly payment creates one mandated subscription after its paid term; renewal is idempotent',async t=>{
  const f=await fixture(t);const b=await f.begin({planId:'test-month',method:'ideal',acceptRecurring:true});assert.equal(b.response.status,200,JSON.stringify(b.data));const p=await f.markPaid(b.data.orderId);
  let r=await f.notify(p.id);assert.equal(r.status,200,await r.text());assert.equal(f.provider.subscriptions.size,1);
  const sub=f.provider.subscriptions.values().next().value;assert.equal(sub.startDate,'2027-01-01');assert.equal(sub.interval,'1 month');assert.equal(sub.method,'directdebit');assert.equal(sub.mandateId,'mdt_valid12345');
  r=await f.notify(p.id);assert.equal(r.status,200);assert.equal(f.provider.subscriptions.size,1);
  const renewal={id:'tr_renewal0001',mode:'live',customerId:p.customerId,subscriptionId:sub.id,metadata:sub.metadata,status:'paid',paidAt:'2027-01-01T10:00:00.000Z',amount:sub.amount,method:'directdebit'};f.provider.payments.set(renewal.id,renewal);
  r=await f.notify(renewal.id);assert.equal(r.status,200,await r.text());
  r=await f.notify(renewal.id);assert.equal(r.status,200);
  assert.equal((await f.db.prepare("SELECT billing_access_until FROM cws_companies WHERE id='company_a'").first()).billing_access_until,'2027-02-01T10:00:00.000Z');
  assert.equal((await f.db.prepare("SELECT COUNT(*) AS n FROM cws_billing_orders").first()).n,2);
  assert.equal((await f.db.prepare("SELECT COUNT(*) AS n FROM cws_billing_invoices WHERE kind='invoice'").first()).n,2);
});
test('pending mandate is recoverable without a second payment or first-period extension',async t=>{
  const f=await fixture(t);f.provider.validMandate=false;const b=await f.begin({planId:'test-month',method:'ideal',acceptRecurring:true});const p=await f.markPaid(b.data.orderId);
  assert.equal((await f.notify(p.id)).status,200);assert.equal(f.provider.subscriptions.size,0);
  assert.equal((await f.db.prepare('SELECT fulfillment_status FROM cws_billing_orders WHERE id=?').bind(b.data.orderId).first()).fulfillment_status,'subscription_pending');
  f.provider.validMandate=true;assert.equal((await f.notify(p.id)).status,200);assert.equal(f.provider.subscriptions.size,1);assert.equal(f.provider.payments.size,1);
  assert.equal((await f.db.prepare("SELECT billing_access_until FROM cws_companies WHERE id='company_a'").first()).billing_access_until,'2027-01-01T10:00:00.000Z');
});
test('cancellation stops renewal but retains the already paid term',async t=>{
  const f=await fixture(t);const b=await f.begin({planId:'test-month',method:'ideal',acceptRecurring:true});const p=await f.markPaid(b.data.orderId);await f.notify(p.id);
  const response=await cancel(f.ctx('/api/billing/subscription',{method:'POST',body:{action:'cancel',confirm:'CANCEL_SUBSCRIPTION'}}));const data=await jsonBody(response);
  assert.equal(response.status,200,JSON.stringify(data));assert.equal(data.status,'canceled');assert.equal(data.accessUntil,'2027-01-01T10:00:00.000Z');
  assert.equal(f.provider.subscriptions.values().next().value.status,'canceled');
  assert.equal((await f.db.prepare("SELECT status FROM cws_companies WHERE id='company_a'").first()).status,'active');
  await f.notify(p.id);assert.equal(f.provider.subscriptions.size,1);assert.equal((await f.db.prepare("SELECT status FROM cws_billing_subscriptions").first()).status,'canceled');
});
test('refund reconciliation issues one credit and revokes fully refunded entitlement',async t=>{
  const f=await fixture(t);const b=await f.begin();const p=await f.markPaid(b.data.orderId);await f.notify(p.id);
  p.amountRefunded={currency:'EUR',value:p.amount.value};assert.equal((await f.notify(p.id)).status,200);assert.equal((await f.notify(p.id)).status,200);
  const credit=await f.db.prepare("SELECT COUNT(*) AS n,SUM(total_cents) AS total FROM cws_billing_invoices WHERE kind='credit'").first();assert.equal(credit.n,1);assert.equal(credit.total,-119790);
  assert.equal((await f.db.prepare("SELECT billing_status FROM cws_companies WHERE id='company_a'").first()).billing_status,'refunded');
  assert.equal((await f.db.prepare('SELECT fulfillment_status FROM cws_billing_orders WHERE id=?').bind(b.data.orderId).first()).fulfillment_status,'revoked');
});
test('a refunded payment received before first webhook still preserves original invoice and credit',async t=>{
  const f=await fixture(t);const b=await f.begin();const p=await f.markPaid(b.data.orderId);p.amountRefunded={currency:'EUR',value:p.amount.value};const r=await f.notify(p.id);assert.equal(r.status,200,await r.text());
  const rows=(await f.db.prepare('SELECT kind FROM cws_billing_invoices ORDER BY id').all()).results;assert.deepEqual(rows.map(x=>x.kind),['invoice','credit']);assert.equal((await f.db.prepare("SELECT status FROM cws_companies WHERE id='company_a'").first()).status,'pending');
});
test('uncertain provider create older than idempotency window is not blindly repeated',async t=>{
  const f=await fixture(t);f.provider.failPaymentCreate=true;const first=await f.begin();assert.equal(first.response.status,503);
  await f.db.prepare("UPDATE cws_billing_orders SET provider_attempted_at='2025-01-01T00:00:00.000Z'").run();f.provider.failPaymentCreate=false;
  const second=await f.begin();assert.equal(second.response.status,409);assert.equal(second.data.code,'PAYMENT_REVIEW_REQUIRED');assert.equal(f.provider.payments.size,0);
});
test('billing overview exposes only selected company orders',async t=>{
  const f=await fixture(t);await f.begin();const r=await overview(f.ctx('/api/billing/overview',{company:'company_b'}));assert.equal(r.status,200);const body=await jsonBody(r);assert.equal(body.companyId,'company_b');assert.equal(body.orders.length,0);assert.equal(body.invoices.length,0);
});

test('parallel callbacks grant one term and generate one invoice',async t=>{
  const f=await fixture(t);const b=await f.begin();const p=await f.markPaid(b.data.orderId);
  const results=await Promise.all([f.notify(p.id),f.notify(p.id),f.notify(p.id)]);assert.ok(results.every(r=>r.status===200));
  assert.equal((await f.db.prepare('SELECT COUNT(*) AS n FROM cws_billing_invoices').first()).n,1);
  assert.equal((await f.db.prepare("SELECT billing_access_until FROM cws_companies WHERE id='company_a'").first()).billing_access_until,'2027-12-01T10:00:00.000Z');
});
test('partial refund credits add up exactly to the eventual full refund',async t=>{
  const f=await fixture(t);const b=await f.begin();const p=await f.markPaid(b.data.orderId);await f.notify(p.id);
  p.amountRefunded={currency:'EUR',value:'0.01'};assert.equal((await f.notify(p.id)).status,200);
  p.amountRefunded.value='10.00';const results=await Promise.all([f.notify(p.id),f.notify(p.id)]);assert.ok(results.every(r=>r.status===200));
  p.amountRefunded.value=p.amount.value;assert.equal((await f.notify(p.id)).status,200);
  const sums=await f.db.prepare("SELECT SUM(amount_cents) AS net,SUM(tax_cents) AS tax,SUM(total_cents) AS gross FROM cws_billing_invoices WHERE kind='credit'").first();
  assert.equal(sums.net,-99000);assert.equal(sums.tax,-20790);assert.equal(sums.gross,-119790);
});
test('a canceled subscription can be replaced while its history is retained',async t=>{
  const f=await fixture(t);const b=await f.begin({planId:'test-month',method:'ideal',acceptRecurring:true});const p=await f.markPaid(b.data.orderId);await f.notify(p.id);
  assert.equal((await cancel(f.ctx('/api/billing/subscription',{method:'POST',body:{action:'cancel',confirm:'CANCEL_SUBSCRIPTION'}}))).status,200);
  const b2=await f.begin({planId:'test-month',method:'ideal',acceptRecurring:true,idempotencyKey:'fixture-checkout-0002'});assert.equal(b2.response.status,200,JSON.stringify(b2.data));
  const p2=await f.markPaid(b2.data.orderId,'2026-12-02T10:00:00.000Z');const result=await f.notify(p2.id);assert.equal(result.status,200,await result.text());
  assert.equal(f.provider.subscriptions.size,2);const rows=(await f.db.prepare('SELECT status,first_order_id FROM cws_billing_subscriptions ORDER BY first_order_id').all()).results;
  assert.equal(rows.length,2);assert.deepEqual(rows.map(r=>r.status).sort(),['active','canceled']);
});
test('a failed renewal does not extend an existing paid term',async t=>{
  const f=await fixture(t);const b=await f.begin({planId:'test-month',method:'ideal',acceptRecurring:true});const p=await f.markPaid(b.data.orderId);await f.notify(p.id);const s=f.provider.subscriptions.values().next().value;
  const renewal={id:'tr_failed00001',mode:'live',customerId:p.customerId,subscriptionId:s.id,metadata:s.metadata,status:'failed',amount:s.amount,method:'directdebit'};f.provider.payments.set(renewal.id,renewal);
  const result=await f.notify(renewal.id);assert.equal(result.status,200,await result.text());
  assert.equal((await f.db.prepare("SELECT billing_access_until FROM cws_companies WHERE id='company_a'").first()).billing_access_until,'2027-01-01T10:00:00.000Z');
  assert.equal((await f.db.prepare("SELECT status FROM cws_billing_subscriptions").first()).status,'past_due');
});

test('checkout refuses a plan below existing active seat usage',async t=>{
  const f=await fixture(t);await f.db.prepare('UPDATE cws_billing_plans SET seat_limit=1').run();
  await f.db.prepare("INSERT INTO cws_memberships(company_id,email,display_name,role,active) VALUES('company_a','other@example.test','Other','viewer',1)").run();
  const r=await f.begin();assert.equal(r.response.status,409);assert.equal(r.data.code,'PLAN_SEAT_LIMIT_BELOW_USAGE');assert.equal(f.provider.payments.size,0);
});
test('seat usage changing during payment is held for review without silently lowering limits',async t=>{
  const f=await fixture(t);await f.db.prepare('UPDATE cws_billing_plans SET seat_limit=1').run();const b=await f.begin();
  await f.db.prepare("INSERT INTO cws_memberships(company_id,email,display_name,role,active) VALUES('company_a','other@example.test','Other','viewer',1)").run();
  const p=await f.markPaid(b.data.orderId);const r=await f.notify(p.id);assert.equal(r.status,409);assert.equal((await jsonBody(r)).code,'ENTITLEMENT_REVIEW_REQUIRED');
  assert.equal((await f.db.prepare("SELECT status FROM cws_companies WHERE id='company_a'").first()).status,'pending');
  assert.equal((await f.db.prepare('SELECT COUNT(*) AS n FROM cws_billing_invoices').first()).n,1);
  await f.db.prepare("UPDATE cws_memberships SET active=0 WHERE email='other@example.test'").run();assert.equal((await f.notify(p.id)).status,200);
  assert.equal((await f.db.prepare("SELECT status FROM cws_companies WHERE id='company_a'").first()).status,'active');
});

test('company reconciliation recovers missing payment and renewal callbacks in either order',async t=>{
  const f=await fixture(t);const b=await f.begin({planId:'test-month',method:'ideal',acceptRecurring:true});const p=await f.markPaid(b.data.orderId);
  let r=await reconcile(f.ctx('/api/billing/reconcile',{method:'POST',body:{}}));let data=await jsonBody(r);assert.equal(r.status,200,JSON.stringify(data));assert.equal(data.checked,1);assert.equal(data.ok,true);
  const s=f.provider.subscriptions.values().next().value;
  for(const [id,date] of [['tr_later000001','2027-02-01T10:00:00.000Z'],['tr_earlier0001','2027-01-01T10:00:00.000Z']])f.provider.payments.set(id,{id,mode:'live',customerId:p.customerId,subscriptionId:s.id,metadata:s.metadata,status:'paid',createdAt:date,paidAt:date,amount:s.amount,method:'directdebit'});
  r=await reconcile(f.ctx('/api/billing/reconcile',{method:'POST',body:{}}));data=await jsonBody(r);assert.equal(data.ok,true,JSON.stringify(data));assert.equal(data.checked,3);
  assert.equal((await f.db.prepare("SELECT billing_access_until FROM cws_companies WHERE id='company_a'").first()).billing_access_until,'2027-03-01T10:00:00.000Z');
  assert.equal((await f.db.prepare("SELECT COUNT(*) AS n FROM cws_billing_invoices WHERE kind='invoice'").first()).n,3);
  const denied=await reconcile(f.ctx('/api/billing/reconcile',{company:'company_b',method:'POST',body:{orderId:b.data.orderId}}));assert.equal(denied.status,404);
});

test('central billing management and invoice access require platform authority and explicit company',async t=>{
  const f=await fixture(t);const b=await f.begin();await f.markPaid(b.data.orderId);
  assert.equal((await adminGet(f.ctx('/api/billing/admin'))).status,403);
  assert.equal((await adminPost(f.ctx('/api/billing/admin',{method:'POST',body:{companyId:'company_a',action:'reconcile'}}))).status,403);
  const r=await adminPost(f.ctx('/api/billing/admin',{email:'admin@example.test',method:'POST',body:{companyId:'company_a',action:'reconcile',orderId:b.data.orderId}}));assert.equal(r.status,200,await r.text());
  const listing=await adminGet(f.ctx('/api/billing/admin?companyId=company_a',{email:'admin@example.test'}));const data=await jsonBody(listing);assert.equal(data.invoices.length,1);assert.match(data.invoices[0].downloadUrl,/companyId=company_a&invoiceId=/);
  assert.equal((await adminGet(f.ctx(data.invoices[0].downloadUrl,{email:'admin@example.test'}))).headers.get('Content-Type'),'application/pdf');
  assert.equal((await adminGet(f.ctx('/api/billing/admin?companyId=company_b&invoiceId='+data.invoices[0].id,{email:'admin@example.test'}))).status,404);
});

test('a provider chargeback revokes the disputed term without issuing a fictitious refund credit',async t=>{
  const f=await fixture(t);const b=await f.begin();const p=await f.markPaid(b.data.orderId);await f.notify(p.id);
  p.amountChargedBack={currency:'EUR',value:p.amount.value};assert.equal((await f.notify(p.id)).status,200);
  const c=await f.db.prepare("SELECT billing_status,billing_access_until FROM cws_companies WHERE id='company_a'").first();assert.equal(c.billing_status,'chargeback');assert.ok(Date.parse(c.billing_access_until)<=Date.now());
  assert.equal((await f.db.prepare("SELECT COUNT(*) AS n FROM cws_billing_invoices WHERE kind='credit'").first()).n,0);
});

test('late mandate recovery cannot silently start a subscription in an elapsed first period',async t=>{
  const f=await fixture(t);const b=await f.begin({planId:'test-month',method:'ideal',acceptRecurring:true});const p=await f.markPaid(b.data.orderId,'2020-01-01T10:00:00.000Z');
  const r=await f.notify(p.id);assert.equal(r.status,409);assert.equal((await jsonBody(r)).code,'SUBSCRIPTION_START_DATE_REVIEW_REQUIRED');assert.equal(f.provider.subscriptions.size,0);
  assert.equal((await f.db.prepare('SELECT fulfillment_status FROM cws_billing_orders WHERE id=?').bind(b.data.orderId).first()).fulfillment_status,'subscription_pending');
});

test('inconsistent order and subscription periods require review before any collection schedule is created',async t=>{
  const f=await fixture(t);f.provider.validMandate=false;
  const b=await f.begin({planId:'test-month',method:'ideal',acceptRecurring:true});const p=await f.markPaid(b.data.orderId);
  assert.equal((await f.notify(p.id)).status,200);f.provider.validMandate=true;
  // An inconsistent snapshot from a manual repair or import must fail closed too.
  const row=await f.db.prepare('SELECT plan_snapshot_json FROM cws_billing_subscriptions WHERE first_order_id=?').bind(b.data.orderId).first();const snapshot=JSON.parse(row.plan_snapshot_json);snapshot.interval='year';
  await f.db.prepare('UPDATE cws_billing_subscriptions SET plan_snapshot_json=? WHERE first_order_id=?').bind(JSON.stringify(snapshot),b.data.orderId).run();
  const notification=await f.notify(p.id);assert.equal(notification.status,409);assert.equal((await jsonBody(notification)).code,'SUBSCRIPTION_INTERVAL_REVIEW_REQUIRED');assert.equal(f.provider.subscriptions.size,0);
  assert.equal(f.provider.calls.filter(c=>c.method==='POST'&&c.path.endsWith('/subscriptions')).length,0);
});

test('R06 failed checkout resumes the same order with complete address and retained payment history',async t=>{
  const f=await fixture(t);const first=await f.begin();const old=f.provider.payments.values().next().value;
  old.status='failed';assert.equal((await f.notify(old.id)).status,200);
  const status=await jsonBody(await getStatus(f.ctx('/api/billing/status?orderId='+first.data.orderId)));
  assert.deepEqual(status.order.billing,normalizeFixtureAddress(f.body().billing));assert.equal(status.order.resumable,true);assert.equal(status.order.plan.id,'test-year');
  const resumed=await f.begin({resumeOrderId:first.data.orderId,idempotencyKey:'resume-fixture-000001'});
  assert.equal(resumed.response.status,200,JSON.stringify(resumed.data));assert.equal(resumed.data.orderId,first.data.orderId);assert.equal(f.provider.payments.size,2);
  assert.equal((await f.db.prepare('SELECT COUNT(*) AS n FROM cws_billing_orders').first()).n,1);
  const previous=await f.db.prepare('SELECT * FROM cws_billing_attempts WHERE order_id=?').bind(first.data.orderId).first();
  assert.equal(previous.payment_id,old.id);assert.equal(previous.status,'failed');assert.equal(previous.attempt_no,1);
  const replay=await f.begin({resumeOrderId:first.data.orderId,idempotencyKey:'resume-fixture-000001'});assert.equal(replay.response.status,200);assert.equal(f.provider.payments.size,2);
  assert.equal((await f.notify(old.id)).status,200);
  assert.equal((await f.db.prepare('SELECT status,attempt_no FROM cws_billing_orders').first()).status,'open');
  const paid=await f.markPaid(first.data.orderId);assert.equal((await f.notify(paid.id)).status,200);
  assert.equal((await f.db.prepare('SELECT COUNT(*) AS n FROM cws_billing_invoices').first()).n,1);
});

function normalizeFixtureAddress(billing){return{...billing,vatId:billing.vatId||'',registrationId:billing.registrationId||''};}

test('R06 repeated resume action never retries again after immediate provider failure',async t=>{
  const f=await fixture(t);const first=await f.begin();f.provider.payments.values().next().value.status='canceled';
  const request={resumeOrderId:first.data.orderId,idempotencyKey:'resume-fixture-000002'};
  assert.equal((await f.begin(request)).response.status,200);
  const row=await f.db.prepare('SELECT payment_id FROM cws_billing_orders').first();f.provider.payments.get(row.payment_id).status='failed';await f.notify(row.payment_id);
  assert.equal((await f.begin(request)).response.status,200);assert.equal(f.provider.payments.size,2);
  assert.equal((await f.begin({...request,idempotencyKey:'resume-fixture-000003'})).response.status,200);assert.equal(f.provider.payments.size,3);
});

test('R06 active or paid checkout is not duplicated and another company cannot resume it',async t=>{
  const f=await fixture(t);const first=await f.begin();const request={resumeOrderId:first.data.orderId,idempotencyKey:'resume-fixture-000004'};
  assert.equal((await f.begin(request)).response.status,200);assert.equal(f.provider.payments.size,1);
  const other=await f.begin(request,{company:'company_b'});assert.equal(other.response.status,404);
  await f.markPaid(first.data.orderId);assert.equal((await f.begin(request)).response.status,200);assert.equal(f.provider.payments.size,1);
});

test('R06 retry refuses changed prices and uncertain provider status before creating a payment',async t=>{
  const f=await fixture(t);const first=await f.begin();const payment=f.provider.payments.values().next().value;payment.status='expired';
  await f.db.prepare("UPDATE cws_billing_plans SET amount_cents=99900 WHERE id='test-year'").run();
  const retry=await f.begin({resumeOrderId:first.data.orderId,idempotencyKey:'resume-fixture-000005'});
  assert.equal(retry.response.status,409);assert.equal(retry.data.code,'ORDER_PRICE_CHANGED');assert.equal(f.provider.payments.size,1);
  assert.equal((await f.db.prepare('SELECT attempt_no FROM cws_billing_orders').first()).attempt_no,1);
});

test('R06 delayed archived callback cannot corrupt the current order or fulfill it twice',async t=>{
  const f=await fixture(t);const first=await f.begin();const old=f.provider.payments.values().next().value;old.status='failed';
  await f.begin({resumeOrderId:first.data.orderId,idempotencyKey:'resume-fixture-000006'});
  old.status='paid';old.paidAt='2026-12-01T10:00:00Z';const callback=await f.notify(old.id);
  assert.equal(callback.status,409);assert.equal((await jsonBody(callback)).code,'PREVIOUS_PAYMENT_REVIEW_REQUIRED');
  assert.equal((await f.db.prepare('SELECT status FROM cws_billing_orders').first()).status,'open');
  assert.equal((await f.db.prepare('SELECT COUNT(*) AS n FROM cws_billing_invoices').first()).n,0);
});

test('new customer billing defaults use company settings names and preserve explicitly accepted billing details',async t=>{
  const f=await fixture(t);
  const settings={invoiceEmail:'invoices@example.test',vatNumber:'NL123456789B01',registrationNumber:'12345678',address:'Factuurstraat 8',postalCode:'1234 AB',city:'Factuurstad',country:'NL',billingEmail:'legacy@example.test',vatId:'legacy-vat',registrationId:'legacy-registration'};
  await f.db.prepare('UPDATE cws_companies SET settings_json=? WHERE id=?').bind(JSON.stringify(settings),'company_a').run();
  const current=(await jsonBody(await profileGet(f.ctx('/api/billing/profile')))).billing;
  assert.equal(current.email,settings.invoiceEmail);assert.equal(current.vatId,settings.vatNumber);assert.equal(current.registrationId,settings.registrationNumber);
  assert.equal(current.addressLine,settings.address);assert.equal(current.postalCode,settings.postalCode);assert.equal(current.city,settings.city);
  const legacy={billingEmail:'legacy@example.test',vatId:'legacy-vat',registrationId:'legacy-registration'};
  await f.db.prepare('UPDATE cws_companies SET settings_json=? WHERE id=?').bind(JSON.stringify(legacy),'company_a').run();
  const old=(await jsonBody(await profileGet(f.ctx('/api/billing/profile')))).billing;
  assert.equal(old.email,legacy.billingEmail);assert.equal(old.vatId,legacy.vatId);assert.equal(old.registrationId,legacy.registrationId);
  const {response}=await f.begin();assert.equal(response.status,200);
  await f.db.prepare('UPDATE cws_companies SET settings_json=? WHERE id=?').bind(JSON.stringify(settings),'company_a').run();
  const accepted=(await jsonBody(await profileGet(f.ctx('/api/billing/profile')))).billing;
  assert.equal(accepted.email,f.body().billing.email);assert.equal(accepted.addressLine,f.body().billing.addressLine);
});
test('R06 billing profile changes future invoices only and remains company/admin scoped',async t=>{
  const f=await fixture(t);const first=await f.begin({planId:'test-month',method:'ideal',acceptRecurring:true});const p=await f.markPaid(first.data.orderId);await f.notify(p.id);
  const original=await f.db.prepare('SELECT snapshot_json FROM cws_billing_invoices').first();
  const billing={...f.body().billing,addressLine:'Nieuwe straat 9',city:'Nieuwe plaats'};
  const changed=await profilePut(f.ctx('/api/billing/profile',{method:'PUT',body:{billing}}));assert.equal(changed.status,200,await changed.text());
  assert.equal((await jsonBody(await profileGet(f.ctx('/api/billing/profile')))).billing.city,'Nieuwe plaats');
  assert.equal((await f.db.prepare('SELECT snapshot_json FROM cws_billing_invoices').first()).snapshot_json,original.snapshot_json);
  assert.equal(JSON.parse((await f.db.prepare('SELECT billing_json FROM cws_billing_subscriptions').first()).billing_json).city,'Nieuwe plaats');
  assert.notEqual((await jsonBody(await profileGet(f.ctx('/api/billing/profile',{company:'company_b'})))).billing.city,'Nieuwe plaats');
  await f.db.prepare("INSERT INTO cws_memberships(company_id,email,role,active) VALUES('company_a','reader@example.test','viewer',1)").run();
  assert.equal((await profilePut(f.ctx('/api/billing/profile',{email:'reader@example.test',method:'PUT',body:{billing}}))).status,403);
});

test('a change of billing country requires review for future renewals and preserves the existing profile',async t=>{
  const f=await fixture(t,{mode:'test'});
  const order=await f.begin({planId:'test-month',method:'ideal',acceptRecurring:true});
  const payment=await f.markPaid(order.data.orderId);
  await f.notify(payment.id);
  const domestic=f.body().billing;
  const save=billing=>profilePut(f.ctx('/api/billing/profile',{method:'PUT',body:{billing}}));
  assert.equal((await save(domestic)).status,200);
  const countEvents=()=>f.db.prepare("SELECT COUNT(*) AS n FROM cws_billing_events WHERE event_type='billing_profile_updated'").first('n');
  const before=await countEvents();
  const response=await save({...domestic,country:'DE',city:'Berlin'});
  assert.equal(response.status,400);
  assert.equal((await response.json()).code,'BILLING_COUNTRY_REVIEW_REQUIRED');
  assert.equal(await countEvents(),before);
  for(const table of ['cws_billing_profiles','cws_billing_subscriptions']){
    const stored=await f.db.prepare('SELECT billing_json FROM '+table+' WHERE company_id=?').bind('company_a').first('billing_json');
    assert.equal(JSON.parse(stored).country,'NL');
    assert.equal(JSON.parse(stored).city,domestic.city);
  }
});

test('R06 callback read before resume cannot overwrite the next attempt after its guarded write',async t=>{
  const f=await fixture(t),first=await f.begin(),old=f.provider.payments.values().next().value;
  old.status='failed';await f.notify(old.id);
  const originalBatch=f.db.batch.bind(f.db);
  let release,entered,intercept=true;
  const gate=new Promise(resolve=>{release=resolve;}),waiting=new Promise(resolve=>{entered=resolve;});
  f.db.batch=async statements=>{
    if(intercept&&statements[0]?.sql.includes('UPDATE cws_billing_orders SET status=CASE')){intercept=false;entered();await gate;}
    return originalBatch(statements);
  };
  const delayed=f.notify(old.id);await waiting;
  const resumed=await f.begin({resumeOrderId:first.data.orderId,idempotencyKey:'resume-race-00000001'});
  assert.equal(resumed.response.status,200,JSON.stringify(resumed.data));
  const currentBefore=await f.db.prepare('SELECT * FROM cws_billing_orders').first();assert.notEqual(currentBefore.payment_id,old.id);assert.equal(currentBefore.attempt_no,2);assert.equal(currentBefore.status,'open');
  release();assert.equal((await delayed).status,200);
  const current=await f.db.prepare('SELECT * FROM cws_billing_orders').first();
  assert.equal(current.payment_id,currentBefore.payment_id);assert.equal(current.status,'open');assert.equal(current.attempt_no,2);assert.equal(current.paid_at,null);
  assert.equal((await f.db.prepare('SELECT COUNT(*) AS n FROM cws_billing_invoices').first()).n,0);
});

test('R06 webhook winning the creation response preserves paid state and never returns its old checkout URL',async t=>{
  const f=await fixture(t),providerFetch=globalThis.fetch;let intercepted=false;
  globalThis.fetch=async(input,init={})=>{
    const response=await providerFetch(input,init);
    if(!intercepted&&init.method==='POST'&&new URL(input).pathname==='/v2/payments'){
      intercepted=true;const snapshot=await response.clone().json(),payment=f.provider.payments.get(snapshot.id);
      payment.status='paid';payment.paidAt='2026-12-01T10:00:00.000Z';
      const callback=await f.notify(payment.id);assert.equal(callback.status,200,await callback.clone().text());
    }
    return response;
  };
  const created=await f.begin();assert.equal(created.response.status,200,JSON.stringify(created.data));assert.equal(created.data.status,'paid');assert.equal(created.data.checkoutUrl,null);
  const order=await f.db.prepare('SELECT * FROM cws_billing_orders').first();assert.equal(order.status,'paid');assert.equal(order.paid_at,'2026-12-01T10:00:00.000Z');
  assert.equal((await f.db.prepare('SELECT COUNT(*) AS n FROM cws_billing_invoices').first()).n,1);
  assert.equal(f.provider.payments.size,1);
});

test('R06 stale open callback between verified paid state and entitlement settlement cannot downgrade the payment',async t=>{
  const f=await fixture(t),first=await f.begin(),payment=f.provider.payments.values().next().value;
  const providerFetch=globalThis.fetch,originalBatch=f.db.batch.bind(f.db);
  let releaseOpen,sawOpen,releasePaid,sawPaid,holdOpen=true,holdPaid=true;
  const openGate=new Promise(resolve=>{releaseOpen=resolve;}),openSeen=new Promise(resolve=>{sawOpen=resolve;});
  const paidGate=new Promise(resolve=>{releasePaid=resolve;}),paidSeen=new Promise(resolve=>{sawPaid=resolve;});
  globalThis.fetch=async(input,init={})=>{
    const response=await providerFetch(input,init);
    if(holdOpen&&new URL(input).pathname==='/v2/payments/'+payment.id){holdOpen=false;sawOpen();await openGate;}
    return response;
  };
  const stale=f.notify(payment.id);await openSeen;
  f.db.batch=async statements=>{
    const result=await originalBatch(statements);
    if(holdPaid&&statements[0]?.sql.includes('UPDATE cws_billing_orders SET status=CASE')&&statements[0].values[0]==='paid'){holdPaid=false;sawPaid();await paidGate;}
    return result;
  };
  await f.markPaid(first.data.orderId);const paid=f.notify(payment.id);await paidSeen;
  releaseOpen();assert.equal((await stale).status,200);
  assert.equal((await f.db.prepare('SELECT status,paid_at FROM cws_billing_orders').first()).status,'paid');
  releasePaid();assert.equal((await paid).status,200);
  const order=await f.db.prepare('SELECT * FROM cws_billing_orders').first();assert.equal(order.status,'paid');assert.ok(order.paid_at);assert.ok(order.access_until);
  assert.equal((await f.db.prepare('SELECT COUNT(*) AS n FROM cws_billing_invoices').first()).n,1);
});

test('R06 unexpected archived payment remains under review through current settlement and blocks another checkout',async t=>{
  const f=await fixture(t),first=await f.begin(),old=f.provider.payments.values().next().value;old.status='failed';
  await f.begin({resumeOrderId:first.data.orderId,idempotencyKey:'resume-sticky-0000001'});
  old.status='paid';old.paidAt='2026-12-01T10:00:00.000Z';assert.equal((await f.notify(old.id)).status,409);
  const active=await f.db.prepare('SELECT * FROM cws_billing_orders').first();
  const status=await jsonBody(await getStatus(f.ctx('/api/billing/status?orderId='+active.id)));assert.equal(status.order.lastErrorCode,'PREVIOUS_PAYMENT_REVIEW_REQUIRED');assert.equal(status.order.checkoutUrl,null);assert.equal(status.order.resumable,false);
  await f.markPaid(active.id);assert.equal((await f.notify(active.payment_id)).status,200);
  const settled=await f.db.prepare('SELECT * FROM cws_billing_orders').first();assert.equal(settled.last_error_code,'PREVIOUS_PAYMENT_REVIEW_REQUIRED');assert.equal(settled.fulfillment_status,'review_required');
  const again=await f.begin({resumeOrderId:first.data.orderId,idempotencyKey:'resume-sticky-0000002'});assert.equal(again.response.status,409);assert.equal(again.data.code,'PREVIOUS_PAYMENT_REVIEW_REQUIRED');assert.equal(f.provider.payments.size,2);
  assert.equal((await f.db.prepare('SELECT COUNT(*) AS n FROM cws_billing_invoices').first()).n,1);
});

test('R06 C09 one-off agreement keeps the paid price, has no recurring consent and stays within company and mode',async t=>{
  const f=await fixture(t);assert.equal((await jsonBody(await overview(f.ctx('/api/billing/overview')))).paymentAgreement,null);
  const b=await f.begin(),p=await f.markPaid(b.data.orderId);assert.equal((await f.notify(p.id)).status,200);
  await f.db.prepare("UPDATE cws_billing_plans SET amount_cents=500 WHERE id='test-year'").run();
  const calls=f.provider.calls.length,read=await jsonBody(await overview(f.ctx('/api/billing/overview'))),a=read.paymentAgreement;
  assert.equal(a.type,'oneoff');assert.equal(a.interval,'year');assert.equal(a.totalCents,119790);assert.equal(a.amountCents,99000);assert.equal(a.taxCents,20790);
  assert.equal(a.sourceOrderId,b.data.orderId);assert.equal(a.method,'wero');assert.equal(a.nextPaymentDate,null);assert.equal(a.consent,null);assert.equal(a.mandateId,null);
  assert.equal((await jsonBody(await overview(f.ctx('/api/billing/overview',{company:'company_b'})))).paymentAgreement,null);
  const testContext=f.ctx('/api/billing/overview');testContext.env={...testContext.env,...runtime('test')};assert.equal((await jsonBody(await overview(testContext))).paymentAgreement,null);
  assert.equal(f.provider.calls.length,calls,'Overview must read stored data without claiming provider verification');
});

test('R06 C09 monthly agreement reads original consent and mandate even when the first order is outside payment pagination',async t=>{
  const f=await fixture(t),b=await f.begin({planId:'test-month',method:'ideal',acceptRecurring:true}),p=await f.markPaid(b.data.orderId);assert.equal((await f.notify(p.id)).status,200);
  const first=await f.db.prepare('SELECT * FROM cws_billing_orders WHERE id=?').bind(b.data.orderId).first();
  await f.db.prepare("UPDATE cws_billing_orders SET created_at='2020-01-01' WHERE id=?").bind(first.id).run();
  for(let i=0;i<101;i++)await f.db.prepare(`INSERT INTO cws_billing_orders(id,company_id,created_by,plan_id,plan_snapshot_json,seller_snapshot_json,billing_json,currency,amount_cents,tax_cents,total_cents,tax_rate_bps,mode,request_key,request_fingerprint,method,sequence_type,terms_version,consent_at,status)
    SELECT ?,company_id,created_by,plan_id,plan_snapshot_json,seller_snapshot_json,billing_json,currency,amount_cents,tax_cents,total_cents,tax_rate_bps,mode,?,request_fingerprint,method,'recurring',terms_version,consent_at,'failed' FROM cws_billing_orders WHERE id=?`).bind('history-'+i,'history-'+i,first.id).run();
  const before=JSON.stringify((await f.db.prepare('SELECT * FROM cws_billing_subscriptions').all()).results),calls=f.provider.calls.length;
  const read=await jsonBody(await overview(f.ctx('/api/billing/overview'))),a=read.paymentAgreement;
  assert.equal(read.orders.length,100);assert.ok(!read.orders.some(o=>o.id===first.id));
  assert.equal(a.type,'recurring');assert.equal(a.interval,'month');assert.equal(a.method,'directdebit');assert.equal(a.totalCents,11979);assert.equal(a.nextPaymentDate,'2027-01-01');assert.equal(a.mandateId,'mdt_valid12345');
  assert.deepEqual(a.consent,{acceptedAt:first.consent_at,termsVersion:first.terms_version,acceptedBy:first.created_by});
  assert.equal(f.provider.calls.length,calls);assert.equal(JSON.stringify((await f.db.prepare('SELECT * FROM cws_billing_subscriptions').all()).results),before);
  await f.db.prepare('UPDATE cws_billing_subscriptions SET mandate_id=NULL,next_payment_date=NULL').run();
  const pending=(await jsonBody(await overview(f.ctx('/api/billing/overview')))).paymentAgreement;assert.equal(pending.mandateId,null);assert.equal(pending.nextPaymentDate,null);assert.deepEqual(pending.consent,a.consent);
});

test('R06 C09 cancellation suppresses the old collection date and a later annual payment becomes the current agreement',async t=>{
  const f=await fixture(t),b=await f.begin({planId:'test-month',method:'ideal',acceptRecurring:true}),p=await f.markPaid(b.data.orderId);assert.equal((await f.notify(p.id)).status,200);
  assert.equal((await cancel(f.ctx('/api/billing/subscription',{method:'POST',body:{action:'cancel',confirm:'CANCEL_SUBSCRIPTION'}}))).status,200);
  const canceled=(await jsonBody(await overview(f.ctx('/api/billing/overview')))).paymentAgreement;assert.equal(canceled.status,'canceled');assert.equal(canceled.nextPaymentDate,null);assert.equal(canceled.mandateId,'mdt_valid12345');
  const year=await f.begin({idempotencyKey:'annual-after-month-0001'});assert.equal(year.response.status,200,JSON.stringify(year.data));const annual=await f.markPaid(year.data.orderId,'2027-01-02T10:00:00.000Z');assert.equal((await f.notify(annual.id)).status,200);
  const a=(await jsonBody(await overview(f.ctx('/api/billing/overview')))).paymentAgreement;assert.equal(a.type,'oneoff');assert.equal(a.sourceOrderId,year.data.orderId);assert.equal(a.planName,'Test jaarpakket');assert.equal(a.consent,null);assert.equal(a.mandateId,null);
});

const annualCheckout={planId:'test-year',method:'ideal',acceptRecurring:true};
async function annualFixture(t,options={}){
  const f=await fixture(t,options),config=structuredClone(approvedConfig);
  for(const plan of config.plans){plan.paymentType='recurring';plan.seatLimit=5;plan.amountCents=plan.interval==='year'?59900:5900;}
  await saveSettings(f.db,{email:'admin@example.test'},config);
  f.beginAnnual=(changes={})=>f.begin({...annualCheckout,...changes});
  return f;
}
async function paidAnnual(t,{paidAt='2026-12-01T10:00:00.000Z',...options}={}){
  const f=await annualFixture(t,options),b=await f.beginAnnual();assert.equal(b.response.status,200,JSON.stringify(b.data));
  const p=await f.markPaid(b.data.orderId,paidAt),r=await f.notify(p.id);assert.equal(r.status,200,await r.text());
  return{...f,b,p,sub:f.provider.subscriptions.values().next().value};
}
function renewal(f,{id,date,status='paid',paidAt=date,...changes}){
  const p={id,mode:f.p.mode,customerId:f.p.customerId,subscriptionId:f.sub.id,metadata:f.sub.metadata,status,createdAt:date,
    ...(status==='paid'?{paidAt}:{}),amount:f.sub.amount,method:'directdebit',sequenceType:'recurring',...changes};
  f.provider.payments.set(id,p);return p;
}

test('annual recurring settings are supported with five-seat defaults, while unsupported periods remain rejected',async t=>{
  const f=await fixture(t),body=structuredClone(approvedConfig);
  body.plans[0].paymentType='recurring';delete body.plans[0].seatLimit;
  let r=await settings(f.ctx('/api/billing/settings',{email:'admin@example.test',method:'PUT',body}));assert.equal(r.status,200,await r.text());
  const plan=await f.db.prepare("SELECT payment_type,seat_limit FROM cws_billing_plans WHERE id='test-year'").first();assert.equal(plan.payment_type,'recurring');assert.equal(plan.seat_limit,5);
  body.plans[0].interval='quarter';r=await settings(f.ctx('/api/billing/settings',{email:'admin@example.test',method:'PUT',body}));assert.equal(r.status,400);assert.equal((await jsonBody(r)).code,'PLAN_INTERVAL_INVALID');
  assert.equal(f.provider.calls.length,0);
});

test('Mollie labels keep a single CWS prefix for a branded annual plan',async t=>{
  const f=await annualFixture(t);
  await f.db.prepare("UPDATE cws_billing_plans SET name='CWS Planning jaarlijks' WHERE id='test-year'").run();
  const b=await f.beginAnnual();
  assert.equal(b.response.status,200);
  assert.equal(f.provider.payments.values().next().value.description,'CWS Planning jaarlijks '+b.data.orderId.slice(0,8));
});

test('annual checkout requires recurring consent and a mandate-compatible method before charging EUR 724.79',async t=>{
  const f=await annualFixture(t);
  let b=await f.beginAnnual({acceptRecurring:false});assert.equal(b.data.code,'RECURRING_CONSENT_REQUIRED');
  b=await f.beginAnnual({method:'wero'});assert.equal(b.data.code,'PAYMENT_METHOD_UNAVAILABLE');assert.equal(f.provider.payments.size,0);
  b=await f.beginAnnual();assert.equal(b.response.status,200,JSON.stringify(b.data));
  const p=f.provider.payments.values().next().value;assert.equal(p.sequenceType,'first');assert.deepEqual(p.amount,{currency:'EUR',value:'724.79'});
  assert.equal(p.description,'CWS Test jaarpakket '+b.data.orderId.slice(0,8));
  assert.equal(f.provider.subscriptions.size,0,'no automatic schedule before the first payment has been paid');
  const order=await f.db.prepare('SELECT * FROM cws_billing_orders WHERE id=?').bind(b.data.orderId).first();
  assert.equal(order.amount_cents,59900);assert.equal(order.tax_cents,12579);assert.equal(order.total_cents,72479);assert.equal(JSON.parse(order.plan_snapshot_json).seatLimit,5);
});

test('paid first annual payment schedules twelve months after the paid year, with no second immediate charge or duplicate invoice',async t=>{
  const f=await paidAnnual(t);
  const request=f.provider.calls.find(c=>c.method==='POST'&&c.path.endsWith('/subscriptions'));
  assert.equal(Object.hasOwn(request.body,'method'),false,'Mollie rejects method together with an explicit mandate');
  assert.equal(request.body.mandateId,'mdt_valid12345','the prevalidated mandate still selects the recurring payment source');
  assert.equal(f.sub.interval,'12 months');assert.equal(f.sub.startDate,'2027-12-01');assert.equal(f.sub.nextPaymentDate,'2027-12-01');
  assert.equal(f.sub.method,'directdebit');assert.equal(f.sub.mandateId,'mdt_valid12345');assert.equal(f.sub.amount.value,'724.79');
  const results=await Promise.all([f.notify(f.p.id),f.notify(f.p.id)]);assert.ok(results.every(r=>r.status===200));
  assert.equal(f.provider.calls.filter(c=>c.method==='POST'&&c.path==='/v2/payments').length,1);
  assert.equal(f.provider.calls.filter(c=>c.method==='POST'&&c.path.endsWith('/subscriptions')).length,1);
  const company=await f.db.prepare("SELECT * FROM cws_companies WHERE id='company_a'").first();assert.equal(company.seat_limit,5);assert.equal(company.billing_access_until,'2027-12-01T10:00:00.000Z');
  assert.equal((await f.db.prepare('SELECT COUNT(*) AS n FROM cws_billing_invoices').first()).n,1);
  await f.db.prepare("UPDATE cws_billing_plans SET amount_cents=70000,payment_type='oneoff',seat_limit=20 WHERE id='test-year'").run();
  const agreement=(await jsonBody(await overview(f.ctx('/api/billing/overview')))).paymentAgreement;
  assert.equal(agreement.type,'recurring');assert.equal(agreement.interval,'year');assert.equal(agreement.totalCents,72479);assert.equal(agreement.nextPaymentDate,'2027-12-01');assert.equal(agreement.consent.termsVersion,approvedConfig.termsVersion);
});

test('annual renewal pays its own year, snapshots the service start, refreshes the provider date and remains idempotent',async t=>{
  const f=await paidAnnual(t);
  const p=renewal(f,{id:'tr_annualrenew01',date:'2027-12-01T10:00:00.000Z',paidAt:'2027-12-04T10:00:00.000Z'});
  f.sub.nextPaymentDate='2028-12-01';
  for(let i=0;i<2;i++){const r=await f.notify(p.id);assert.equal(r.status,200,await r.text());}
  const order=await f.db.prepare('SELECT * FROM cws_billing_orders WHERE payment_id=?').bind(p.id).first();
  assert.equal(order.access_from,p.createdAt);assert.equal(order.paid_at,p.paidAt);assert.equal(order.access_until,'2028-12-01T10:00:00.000Z');
  const inv=await f.db.prepare("SELECT * FROM cws_billing_invoices WHERE order_id=? AND kind='invoice'").bind(order.id).first(),snapshot=JSON.parse(inv.snapshot_json);
  assert.equal(snapshot.accessFrom,p.createdAt);assert.equal(snapshot.paidAt,p.paidAt);assert.equal(snapshot.accessUntil,order.access_until);
  assert.equal(inv.total_cents,72479);assert.equal((await f.db.prepare('SELECT COUNT(*) AS n FROM cws_billing_invoices').first()).n,2);
  const view=await jsonBody(await overview(f.ctx('/api/billing/overview')));assert.equal(view.accessUntil,order.access_until);assert.equal(view.paymentAgreement.nextPaymentDate,'2028-12-01');
  assert.equal(view.orders.find(o=>o.id===order.id).accessFrom,p.createdAt);
  assert.equal(f.provider.calls.filter(c=>c.method==='POST'&&c.path==='/v2/payments').length,1,'Mollie, not reconciliation, originates scheduled renewals');
});

test('annual dates clamp February 29 and test-mode renewals never grant live access',async t=>{
  const f=await paidAnnual(t,{mode:'test',paidAt:'2028-02-29T12:00:00.000Z'});
  assert.equal(f.sub.startDate,'2029-02-28');assert.equal(f.sub.interval,'12 months');
  const p=renewal(f,{id:'tr_annualleap01',date:'2029-02-28T12:00:00.000Z'});f.sub.nextPaymentDate='2030-02-28';
  const r=await f.notify(p.id);assert.equal(r.status,200,await r.text());
  const order=await f.db.prepare('SELECT * FROM cws_billing_orders WHERE payment_id=?').bind(p.id).first();assert.equal(order.access_until,'2030-02-28T12:00:00.000Z');assert.equal(order.fulfillment_status,'test_completed');
  const company=await f.db.prepare("SELECT status,billing_access_until FROM cws_companies WHERE id='company_a'").first();assert.equal(company.status,'pending');assert.equal(company.billing_access_until,null);
});

test('failed canceled and expired annual collections never extend access, and an older failure cannot undo a successful retry',async t=>{
  const f=await paidAnnual(t);
  for(const [index,status] of ['failed','canceled','expired'].entries()){
    const p=renewal(f,{id:'tr_annualfailed'+index,date:'2027-12-01T10:00:00.000Z',status});
    const r=await f.notify(p.id);assert.equal(r.status,200,await r.text());
  }
  assert.equal((await f.db.prepare('SELECT status FROM cws_billing_subscriptions').first()).status,'past_due');
  assert.equal((await f.db.prepare("SELECT billing_access_until FROM cws_companies WHERE id='company_a'").first()).billing_access_until,'2027-12-01T10:00:00.000Z');
  assert.equal((await f.db.prepare('SELECT COUNT(*) AS n FROM cws_billing_invoices').first()).n,1);
  // A retry is a new provider payment. A terminal failed payment is not mutated
  // into a successful fixture; its later webhook remains a separate old event.
  const paid=renewal(f,{id:'tr_annualretry01',date:'2027-12-03T10:00:00.000Z'});f.sub.nextPaymentDate='2028-12-03';
  assert.equal((await f.notify(paid.id)).status,200);assert.equal((await f.notify('tr_annualfailed0')).status,200);
  assert.equal((await f.db.prepare('SELECT status,next_payment_date FROM cws_billing_subscriptions').first()).status,'active');
  assert.equal((await f.db.prepare("SELECT billing_access_until FROM cws_companies WHERE id='company_a'").first()).billing_access_until,'2028-12-03T10:00:00.000Z');
  assert.equal((await f.db.prepare('SELECT COUNT(*) AS n FROM cws_billing_invoices').first()).n,2);
});

test('out-of-order annual callbacks do not append an older year or erase a newer unpaid period',async t=>{
  const f=await paidAnnual(t),later=renewal(f,{id:'tr_annlater001',date:'2028-12-01T10:00:00.000Z'}),earlier=renewal(f,{id:'tr_annearlier01',date:'2027-12-01T10:00:00.000Z'});
  f.sub.nextPaymentDate='2029-12-01';
  assert.equal((await f.notify(later.id)).status,200);assert.equal((await f.notify(earlier.id)).status,200);
  assert.equal((await f.db.prepare("SELECT billing_access_until FROM cws_companies WHERE id='company_a'").first()).billing_access_until,'2029-12-01T10:00:00.000Z');
  const failed=renewal(f,{id:'tr_annlaterfail01',date:'2029-12-01T10:00:00.000Z',status:'failed'});
  assert.equal((await f.notify(failed.id)).status,200);assert.equal((await f.notify(earlier.id)).status,200);
  assert.equal((await f.db.prepare('SELECT status FROM cws_billing_subscriptions').first()).status,'past_due');
  assert.equal((await f.db.prepare('SELECT COUNT(*) AS n FROM cws_billing_invoices').first()).n,3);
});

for(const partialRefund of [false,true])test('paid first-year '+(partialRefund?'partial-refund ':'')+'replay after the unpaid anniversary preserves company past_due and expired access',async t=>{
  const f=await paidAnnual(t);
  if(partialRefund){f.p.amountRefunded={currency:'EUR',value:'10.00'};assert.equal((await f.notify(f.p.id)).status,200);}
  t.mock.timers.setTime(Date.parse('2027-12-03T10:00:00.000Z'));
  const failed=renewal(f,{id:'tr_annexpireddebt01',date:'2027-12-01T10:00:00.000Z',status:'failed'});assert.equal((await f.notify(failed.id)).status,200);
  assert.equal((await f.db.prepare("SELECT billing_status FROM cws_companies WHERE id='company_a'").first()).billing_status,'past_due');
  assert.equal((await f.notify(f.p.id)).status,200);
  const company=await f.db.prepare("SELECT billing_status,billing_access_until FROM cws_companies WHERE id='company_a'").first();assert.equal(company.billing_status,'past_due');assert.equal(company.billing_access_until,'2027-12-01T10:00:00.000Z');
  assert.equal((await f.db.prepare('SELECT status FROM cws_billing_subscriptions').first()).status,'past_due');
  await assert.rejects(()=>requireCompanyContext(f.ctx('/api/state')),error=>error.code==='SUBSCRIPTION_EXPIRED');
  const paid=renewal(f,{id:'tr_annexpiredpaid01',date:'2027-12-03T10:00:00.000Z'});f.sub.nextPaymentDate='2028-12-03';assert.equal((await f.notify(paid.id)).status,200);
  assert.equal((await f.db.prepare("SELECT billing_status FROM cws_companies WHERE id='company_a'").first()).billing_status,'active');
  assert.equal((await f.db.prepare('SELECT status FROM cws_billing_subscriptions').first()).status,'active');
  assert.equal((await requireCompanyContext(f.ctx('/api/state'))).tenantId,'company_a');
});

test('annual cancellation is idempotent and partial-refund callbacks preserve cancellation or a newer active contract',async t=>{
  const f=await paidAnnual(t),request={method:'POST',body:{action:'cancel',confirm:'CANCEL_SUBSCRIPTION'}};
  for(let i=0;i<2;i++){const r=await cancel(f.ctx('/api/billing/subscription',request));assert.equal(r.status,200);assert.equal((await jsonBody(r)).accessUntil,'2027-12-01T10:00:00.000Z');}
  assert.equal(f.provider.calls.filter(c=>c.method==='DELETE'&&c.path.endsWith('/'+f.sub.id)).length,1);
  assert.equal((await f.notify(f.p.id)).status,200);
  const row=await f.db.prepare('SELECT * FROM cws_billing_subscriptions').first();assert.equal(row.status,'canceled');assert.equal(row.next_payment_date,null);
  const company=await f.db.prepare("SELECT status,billing_status,billing_access_until FROM cws_companies WHERE id='company_a'").first();assert.equal(company.status,'active');assert.equal(company.billing_status,'canceled');assert.equal(company.billing_access_until,'2027-12-01T10:00:00.000Z');
  const agreement=(await jsonBody(await overview(f.ctx('/api/billing/overview')))).paymentAgreement;assert.equal(agreement.status,'canceled');assert.equal(agreement.nextPaymentDate,null);assert.equal(agreement.accessUntil,company.billing_access_until);
  assert.equal(f.provider.subscriptions.size,1);
  f.p.amountRefunded={currency:'EUR',value:'10.00'};assert.equal((await f.notify(f.p.id)).status,200);
  assert.equal((await f.db.prepare("SELECT billing_status FROM cws_companies WHERE id='company_a'").first()).billing_status,'canceled');
  const replacement=await f.beginAnnual({idempotencyKey:'annual-replacement-0001'});assert.equal(replacement.response.status,200,JSON.stringify(replacement.data));
  const paid=await f.markPaid(replacement.data.orderId,'2026-12-02T10:00:00.000Z');assert.equal((await f.notify(paid.id)).status,200);
  const current=await f.db.prepare("SELECT billing_status,billing_access_until FROM cws_companies WHERE id='company_a'").first();assert.equal(current.billing_status,'active');assert.equal(current.billing_access_until,'2028-12-01T10:00:00.000Z');
  f.p.amountRefunded.value='20.00';assert.equal((await f.notify(f.p.id)).status,200);
  assert.deepEqual(await f.db.prepare("SELECT billing_status,billing_access_until FROM cws_companies WHERE id='company_a'").first(),current);
  assert.equal((await f.db.prepare('SELECT status FROM cws_billing_subscriptions WHERE first_order_id=?').bind(replacement.data.orderId).first()).status,'active');
  assert.equal((await f.db.prepare("SELECT COUNT(*) AS n FROM cws_billing_invoices WHERE order_id=? AND kind='credit'").bind(f.b.data.orderId).first()).n,2);
});

test('annual cancellation read before a concurrent creation claim cannot falsely confirm that collection has stopped',async t=>{
  const f=await annualFixture(t);f.provider.validMandate=false;
  const b=await f.beginAnnual(),p=await f.markPaid(b.data.orderId);assert.equal((await f.notify(p.id)).status,200);f.provider.validMandate=true;
  let releaseCancel,sawCancel,releaseCreate,sawCreate,holdCancel=true;
  const cancelGate=new Promise(resolve=>{releaseCancel=resolve;}),cancelSeen=new Promise(resolve=>{sawCancel=resolve;});
  const createGate=new Promise(resolve=>{releaseCreate=resolve;}),createSeen=new Promise(resolve=>{sawCreate=resolve;});
  t.after(()=>{releaseCancel();releaseCreate();});
  const prepare=f.db.prepare.bind(f.db),providerFetch=globalThis.fetch;
  f.db.prepare=sql=>{
    const statement=prepare(sql);
    if(sql.startsWith('SELECT * FROM cws_billing_subscriptions WHERE company_id=? AND mode=? ORDER BY')){
      const bind=statement.bind.bind(statement);statement.bind=(...values)=>{
        const bound=bind(...values),first=bound.first.bind(bound);bound.first=async(...args)=>{const row=await first(...args);if(holdCancel){holdCancel=false;sawCancel();await cancelGate;}return row;};return bound;
      };
    }
    return statement;
  };
  globalThis.fetch=async(input,init={})=>{if(init.method==='POST'&&new URL(input).pathname.endsWith('/subscriptions')){sawCreate();await createGate;}return providerFetch(input,init);};
  const request={method:'POST',body:{action:'cancel',confirm:'CANCEL_SUBSCRIPTION'}},canceling=cancel(f.ctx('/api/billing/subscription',request));await cancelSeen;
  const creating=f.notify(p.id);await createSeen;releaseCancel();
  const refused=await canceling;assert.equal(refused.status,409);assert.equal((await jsonBody(refused)).code,'SUBSCRIPTION_REVIEW_REQUIRED');
  assert.equal((await f.db.prepare("SELECT COUNT(*) AS n FROM cws_billing_events WHERE event_type='subscription_canceled'").first()).n,0);
  releaseCreate();assert.equal((await creating).status,200);
  const stopped=await cancel(f.ctx('/api/billing/subscription',request));assert.equal(stopped.status,200);assert.equal(f.provider.subscriptions.values().next().value.status,'canceled');
});

test('annual reconciliation verifies actual provider cadence and refreshes changed collection or canceled schedule',async t=>{
  const f=await paidAnnual(t);f.sub.nextPaymentDate='2027-12-03';
  let r=await reconcile(f.ctx('/api/billing/reconcile',{method:'POST',body:{}}));let data=await jsonBody(r);assert.equal(data.ok,true,JSON.stringify(data));
  assert.equal((await f.db.prepare('SELECT next_payment_date FROM cws_billing_subscriptions').first()).next_payment_date,'2027-12-03');
  f.sub.interval='1 month';r=await reconcile(f.ctx('/api/billing/reconcile',{method:'POST',body:{}}));data=await jsonBody(r);assert.equal(data.ok,false);assert.equal(data.failures[0].code,'SUBSCRIPTION_MISMATCH');
  f.sub.interval='12 months';f.sub.status='canceled';delete f.sub.nextPaymentDate;
  r=await reconcile(f.ctx('/api/billing/reconcile',{method:'POST',body:{}}));data=await jsonBody(r);assert.equal(data.ok,true,JSON.stringify(data));
  const row=await f.db.prepare('SELECT * FROM cws_billing_subscriptions').first();assert.equal(row.status,'canceled');assert.ok(row.canceled_at);assert.equal(row.next_payment_date,null);assert.equal(row.access_until,'2027-12-01T10:00:00.000Z');
});

for(const mismatch of ['interval','startDate','mandateId','method'])test('annual schedule '+mismatch+' mismatch is held for review without a second create',async t=>{
  const f=await annualFixture(t),providerFetch=globalThis.fetch;
  globalThis.fetch=async(input,init={})=>{
    const response=await providerFetch(input,init);
    if(init.method==='POST'&&new URL(input).pathname.endsWith('/subscriptions')){
      const sub=f.provider.subscriptions.values().next().value;sub[mismatch]={interval:'1 month',startDate:'2026-12-01',mandateId:'mdt_wrong12345',method:'creditcard'}[mismatch];return new Response(JSON.stringify(sub),{status:201,headers:{'Content-Type':'application/json'}});
    }
    return response;
  };
  const b=await f.beginAnnual(),p=await f.markPaid(b.data.orderId);
  for(let i=0;i<2;i++){const r=await f.notify(p.id);assert.equal(r.status,502);assert.equal((await jsonBody(r)).code,'SUBSCRIPTION_MISMATCH');}
  assert.equal(f.provider.calls.filter(c=>c.method==='POST'&&c.path.endsWith('/subscriptions')).length,1);
  const order=await f.db.prepare('SELECT * FROM cws_billing_orders WHERE id=?').bind(b.data.orderId).first();assert.equal(order.fulfillment_status,'subscription_pending');assert.equal(order.access_until,'2027-12-01T10:00:00.000Z');
});

for(const nullable of [false,true])test('annual schedule accepts documented '+(nullable?'null':'omitted')+' mandate response while retaining the validated requested mandate',async t=>{
  const f=await annualFixture(t),providerFetch=globalThis.fetch;
  globalThis.fetch=async(input,init={})=>{
    const response=await providerFetch(input,init);
    if(init.method==='POST'&&new URL(input).pathname.endsWith('/subscriptions')){
      const sub=f.provider.subscriptions.values().next().value;sub.method=null;if(nullable)sub.mandateId=null;else delete sub.mandateId;
      return new Response(JSON.stringify(sub),{status:201,headers:{'Content-Type':'application/json'}});
    }
    return response;
  };
  const b=await f.beginAnnual(),p=await f.markPaid(b.data.orderId),r=await f.notify(p.id);assert.equal(r.status,200,await r.text());
  const request=f.provider.calls.find(c=>c.method==='POST'&&c.path.endsWith('/subscriptions'));assert.equal(Object.hasOwn(request.body,'method'),false);assert.equal(request.body.mandateId,'mdt_valid12345');
  const row=await f.db.prepare('SELECT status,mandate_id FROM cws_billing_subscriptions').first();assert.equal(row.status,'active');assert.equal(row.mandate_id,'mdt_valid12345');
});

test('annual pending collection keeps its creation date when paid later and resumed first attempts reset provider event time',async t=>{
  const f=await annualFixture(t),first=await f.beginAnnual(),failed=f.provider.payments.values().next().value;
  failed.status='failed';assert.equal((await f.notify(failed.id)).status,200);
  assert.equal((await f.db.prepare('SELECT provider_created_at FROM cws_billing_orders WHERE id=?').bind(first.data.orderId).first()).provider_created_at,failed.createdAt);
  const resumed=await f.beginAnnual({resumeOrderId:first.data.orderId,idempotencyKey:'annual-resume-time-0001'});assert.equal(resumed.response.status,200,JSON.stringify(resumed.data));
  let order=await f.db.prepare('SELECT * FROM cws_billing_orders WHERE id=?').bind(first.data.orderId).first();assert.equal(order.provider_created_at,null);
  const p=f.provider.payments.get(order.payment_id);p.createdAt='2026-12-03T10:00:00.000Z';p.status='paid';p.paidAt=p.createdAt;assert.equal((await f.notify(p.id)).status,200);
  order=await f.db.prepare('SELECT * FROM cws_billing_orders WHERE id=?').bind(first.data.orderId).first();assert.equal(order.provider_created_at,p.createdAt);
  const sub=f.provider.subscriptions.values().next().value,renewed=renewal({...f,p,sub},{id:'tr_annpending01',date:'2027-12-03T10:00:00.000Z',status:'pending'});
  assert.equal((await f.notify(renewed.id)).status,200);
  assert.equal((await f.db.prepare('SELECT access_from FROM cws_billing_orders WHERE payment_id=?').bind(renewed.id).first()).access_from,null);
  renewed.status='paid';renewed.paidAt='2027-12-06T10:00:00.000Z';sub.nextPaymentDate='2028-12-03';assert.equal((await f.notify(renewed.id)).status,200);
  const settled=await f.db.prepare('SELECT access_from,access_until,paid_at FROM cws_billing_orders WHERE payment_id=?').bind(renewed.id).first();
  assert.equal(settled.access_from,renewed.createdAt);assert.equal(settled.access_until,'2028-12-03T10:00:00.000Z');assert.equal(settled.paid_at,renewed.paidAt);
});

test('lost annual subscription-create response recovers the existing provider schedule without charging or creating again',async t=>{
  const f=await annualFixture(t),providerFetch=globalThis.fetch;let loseResponse=true;
  globalThis.fetch=async(input,init={})=>{const response=await providerFetch(input,init);if(loseResponse&&init.method==='POST'&&new URL(input).pathname.endsWith('/subscriptions')){loseResponse=false;throw new Error('injected lost subscription response');}return response;};
  const b=await f.beginAnnual(),p=await f.markPaid(b.data.orderId);
  assert.equal((await f.notify(p.id)).status,503);assert.equal((await f.notify(p.id)).status,200);
  assert.equal(f.provider.subscriptions.size,1);assert.equal(f.provider.payments.size,1);
  assert.equal(f.provider.calls.filter(c=>c.method==='POST'&&c.path.endsWith('/subscriptions')).length,1);
  const row=await f.db.prepare('SELECT status,provider_subscription_id FROM cws_billing_subscriptions').first();assert.equal(row.status,'active');assert.ok(row.provider_subscription_id);
});

test('legacy annual oneoff and early prepaid extension keep oneoff consent and the actual service period',async t=>{
  const f=await fixture(t),b=await f.begin(),first=await f.markPaid(b.data.orderId);assert.equal((await f.notify(first.id)).status,200);
  const original=await f.db.prepare('SELECT snapshot_json FROM cws_billing_invoices WHERE order_id=?').bind(b.data.orderId).first();
  const next=await f.begin({idempotencyKey:'early-year-extension-001'});assert.equal(next.response.status,200,JSON.stringify(next.data));
  const paid=await f.markPaid(next.data.orderId,'2026-12-02T10:00:00.000Z');assert.equal((await f.notify(paid.id)).status,200);
  const order=await f.db.prepare('SELECT * FROM cws_billing_orders WHERE id=?').bind(next.data.orderId).first();assert.equal(order.sequence_type,'oneoff');assert.equal(order.access_from,'2027-12-01T10:00:00.000Z');assert.equal(order.access_until,'2028-12-01T10:00:00.000Z');
  const inv=await f.db.prepare('SELECT snapshot_json FROM cws_billing_invoices WHERE order_id=?').bind(order.id).first();assert.equal(JSON.parse(inv.snapshot_json).accessFrom,order.access_from);assert.equal(JSON.parse(inv.snapshot_json).paidAt,paid.paidAt);
  assert.equal((await f.db.prepare('SELECT snapshot_json FROM cws_billing_invoices WHERE order_id=?').bind(b.data.orderId).first()).snapshot_json,original.snapshot_json);
  assert.equal(f.provider.subscriptions.size,0);assert.equal((await jsonBody(await overview(f.ctx('/api/billing/overview')))).paymentAgreement.consent,null);
});

async function enableLegalPackage(f) {
  await saveSettings(f.db,{email:'admin@example.test'},{...approvedConfig,termsVersion:LEGAL_PACKAGE_VERSION});
  const legal=(await catalog(f.db,f.env)).legal;
  return {termsVersion:LEGAL_PACKAGE_VERSION,legalDigest:legal.sha256,acceptBusiness:true,billing:{...f.body().billing,registrationId:'12345678'}};
}
test('current legal package requires business authority, valid optional KvK and exact documents before any provider request; proof is immutable and tenant scoped',async t=>{
  const f=await fixture(t),accepted=await enableLegalPackage(f);
  for(const [changes,code] of [[{acceptBusiness:false},'BUSINESS_DECLARATION_REQUIRED'],[{legalDigest:'0'.repeat(64)},'LEGAL_PACKAGE_CHANGED'],[{billing:{...accepted.billing,registrationId:'12x'}},'BUSINESS_REGISTRATION_REQUIRED'],[{acceptTerms:false},'TERMS_ACCEPTANCE_REQUIRED']]) {
    const result=await f.begin({...accepted,...changes});assert.equal(result.data.code,code);assert.equal(f.provider.calls.length,0);
  }
  const result=await f.begin(accepted);assert.equal(result.response.status,200,JSON.stringify(result.data));
  const order=await f.db.prepare('SELECT * FROM cws_billing_orders WHERE id=?').bind(result.data.orderId).first();
  const evidence=await f.db.prepare('SELECT * FROM cws_legal_acceptances WHERE id=?').bind(order.legal_acceptance_id).first();
  assert.equal(evidence.accepted_by,'a@example.test');assert.equal(evidence.company_id,'company_a');assert.equal(evidence.package_version,LEGAL_PACKAGE_VERSION);
  const snapshot=JSON.parse(evidence.snapshot_json),bundle=await legalPackage(LEGAL_PACKAGE_VERSION);
  assert.equal(snapshot.packageSha256,bundle.sha256);assert.deepEqual(snapshot.documents.map(d=>d.content),bundle.content.map(d=>d.content));
  assert.ok(['terms','processing','exit'].every(id=>snapshot.documents.some(d=>d.id===id)));
  assert.equal(snapshot.plan.amountCents,99000);assert.equal(snapshot.billing.registrationId,'12345678');assert.equal(snapshot.businessDeclaration.accepted,true);
  assert.throws(()=>f.db.sqlite.prepare("UPDATE cws_legal_acceptances SET accepted_by='forged@example.test' WHERE id=?").run(evidence.id),/CWS_LEGAL_EVIDENCE_IMMUTABLE/);
  let response=await contractGet(f.ctx('/api/billing/contract?orderId='+order.id+'&format=json'));assert.equal(response.status,200);assert.deepEqual(await response.json(),snapshot);
  response=await contractGet(f.ctx('/api/billing/contract?orderId='+order.id));assert.equal(response.status,200);assert.match(response.headers.get('Content-Disposition'),/\.html/);assert.match(await response.text(),/geen bewijs dat een betaling is geslaagd/);
  response=await contractGet(f.ctx('/api/billing/contract?orderId='+order.id,{company:'company_b'}));assert.equal(response.status,404);
  const platformUrl='/api/billing/admin?companyId=company_a&contractOrderId='+order.id;
  response=await adminGet(f.ctx(platformUrl));assert.equal(response.status,403,'a company administrator cannot use platform contract access');
  response=await adminGet(f.ctx(platformUrl+'&format=json',{email:'admin@example.test'}));assert.equal(response.status,200);assert.equal(response.headers.get('X-CWS-Company'),'company_a');assert.deepEqual(await response.json(),snapshot);
  response=await adminGet(f.ctx('/api/billing/admin?companyId=company_b&contractOrderId='+order.id,{email:'admin@example.test'}));assert.equal(response.status,404,'even platform downloads must name the actual company');
  for(const path of ['/api/billing/admin?companyId=company_a','/api/billing/admin']){
    const listing=await jsonBody(await adminGet(f.ctx(path,{email:'admin@example.test'})));
    assert.equal(listing.orders.find(item=>item.id===order.id).contractDownloadUrl,platformUrl);
  }
  await f.db.prepare("UPDATE cws_companies SET status='paused' WHERE id='company_a'").run();
  response=await contractGet(f.ctx('/api/billing/contract?orderId='+order.id));assert.equal(response.status,200,'contract stays downloadable after service access ends');
});
test('domestic checkout retains verified account email when optional invoicing fields are empty',async t=>{
  const f=await fixture(t),accepted=await enableLegalPackage(f);
  const result=await f.begin({...accepted,billing:{...accepted.billing,email:'',registrationId:'',vatId:''}});
  assert.equal(result.response.status,200,JSON.stringify(result.data));
  const order=await f.db.prepare('SELECT billing_json FROM cws_billing_orders WHERE id=?').bind(result.data.orderId).first();
  assert.equal(JSON.parse(order.billing_json).email,'a@example.test');
});
test('legal acceptance and new order commit atomically before a payment can be created',async t=>{
  const f=await fixture(t),accepted=await enableLegalPackage(f);
  f.db.failBatchAt=1;
  const result=await f.begin(accepted);assert.equal(result.response.status,500);
  assert.equal((await f.db.prepare('SELECT COUNT(*) AS n FROM cws_billing_orders').first()).n,0);
  assert.equal((await f.db.prepare('SELECT COUNT(*) AS n FROM cws_legal_acceptances').first()).n,0);
  assert.equal(f.provider.payments.size,0);
});
test('resuming a legacy failed order records newly accepted documents without rewriting its original version or fabricating past evidence',async t=>{
  const f=await fixture(t),first=await f.begin(),before=await f.db.prepare('SELECT * FROM cws_billing_orders WHERE id=?').bind(first.data.orderId).first();
  f.provider.payments.get(before.payment_id).status='failed';
  const accepted=await enableLegalPackage(f),input={...accepted,resumeOrderId:before.id,idempotencyKey:'resume-new-legal-1234567'};
  const result=await f.begin(input);assert.equal(result.response.status,200,JSON.stringify(result.data));
  const current=await f.db.prepare('SELECT * FROM cws_billing_orders WHERE id=?').bind(before.id).first();
  assert.equal(current.terms_version,before.terms_version);assert.equal(current.consent_at,before.consent_at);assert.equal(current.attempt_no,2);
  const evidence=await f.db.prepare('SELECT * FROM cws_legal_acceptances WHERE id=?').bind(current.legal_acceptance_id).first();
  assert.equal(evidence.attempt_no,2);assert.equal(evidence.package_version,LEGAL_PACKAGE_VERSION);
  assert.equal((await f.db.prepare('SELECT COUNT(*) AS n FROM cws_legal_acceptances WHERE order_id=?').bind(before.id).first()).n,1);
  assert.equal((await f.begin(input)).response.status,200);assert.equal(f.provider.payments.size,2);
  const status=await jsonBody(await getStatus(f.ctx('/api/billing/status?orderId='+before.id)));assert.equal(status.order.termsVersion,LEGAL_PACKAGE_VERSION);
});
test('recurring renewal inherits the accepted package and does not invent a fresh contract acceptance',async t=>{
  const f=await fixture(t),accepted=await enableLegalPackage(f);
  const first=await f.begin({...accepted,planId:'test-month',method:'ideal',acceptRecurring:true});assert.equal(first.response.status,200,JSON.stringify(first.data));
  const payment=await f.markPaid(first.data.orderId);assert.equal((await f.notify(payment.id)).status,200);
  const sub=f.provider.subscriptions.values().next().value;
  const next={id:'tr_legalrenew001',mode:'live',customerId:payment.customerId,subscriptionId:sub.id,metadata:sub.metadata,status:'paid',createdAt:'2027-01-01T10:00:00.000Z',paidAt:'2027-01-01T10:00:00.000Z',amount:sub.amount,method:'directdebit'};f.provider.payments.set(next.id,next);
  assert.equal((await f.notify(next.id)).status,200);
  const orders=(await f.db.prepare('SELECT legal_acceptance_id FROM cws_billing_orders WHERE company_id=?').bind('company_a').all()).results;
  assert.equal(orders.length,2);assert.equal(orders[0].legal_acceptance_id,orders[1].legal_acceptance_id);
  assert.equal((await f.db.prepare('SELECT COUNT(*) AS n FROM cws_legal_acceptances').first()).n,1);
  const agreement=(await jsonBody(await overview(f.ctx('/api/billing/overview')))).paymentAgreement;
  assert.equal(agreement.contract.version,LEGAL_PACKAGE_VERSION);assert.equal(agreement.contract.acceptedBy,'a@example.test');assert.equal(agreement.consent.termsVersion,LEGAL_PACKAGE_VERSION);
});
for(const [language,locale] of [['de','de_DE'],['en','en_US']])test(`selected ${language} is persisted through customer, payment, renewal and immutable invoice`,async t=>{
  const f=await fixture(t);const first=await f.begin({language,planId:'test-month',method:'ideal',acceptRecurring:true});
  assert.equal(first.response.status,200,JSON.stringify(first.data));
  const customer=f.provider.customers.values().next().value,payment=f.provider.payments.values().next().value;
  assert.equal(customer.locale,locale);assert.equal(payment.locale,locale);
  const methods=f.provider.calls.find(call=>call.path==='/v2/methods');assert.equal(new URLSearchParams(methods.query).get('locale'),locale);
  assert.equal(new URL(payment.redirectUrl).searchParams.get('lang'),language);
  await f.markPaid(first.data.orderId);assert.equal((await f.notify(payment.id)).status,200);
  const original=await f.db.prepare('SELECT * FROM cws_billing_invoices WHERE order_id=?').bind(first.data.orderId).first();
  assert.equal(JSON.parse(original.snapshot_json).language,language);
  const savedBytes=await (await invoice(f.ctx('/api/billing/invoice?id='+original.id+'&lang=nl'))).arrayBuffer();
  assert.match(Buffer.from(savedBytes).toString('latin1'),new RegExp(`/Lang \\(${language==='de'?'de-DE':'en-GB'}\\)`));
  const subscription=f.provider.subscriptions.values().next().value;
  const renewal={id:'tr_languagerenewal'+language,mode:'live',customerId:payment.customerId,subscriptionId:subscription.id,metadata:subscription.metadata,status:'paid',paidAt:'2027-01-01T10:00:00.000Z',amount:subscription.amount,method:'directdebit'};
  f.provider.payments.set(renewal.id,renewal);assert.equal((await f.notify(renewal.id)).status,200);assert.equal((await f.notify(renewal.id)).status,200);
  const rows=(await f.db.prepare('SELECT snapshot_json,total_cents FROM cws_billing_invoices ORDER BY id').all()).results;
  assert.equal(rows.length,2);assert.ok(rows.every(row=>JSON.parse(row.snapshot_json).language===language&&row.total_cents===11979));
  const fetchedAgain=await (await invoice(f.ctx('/api/billing/invoice?id='+original.id+'&lang=en'))).arrayBuffer();
  assert.deepEqual(new Uint8Array(fetchedAgain),new Uint8Array(savedBytes));
});

test('a deliberate language switch before retry affects the new attempt without changing prices or duplicating payment',async t=>{
  const f=await fixture(t);const first=await f.begin({language:'de'});
  const oldPayment=f.provider.payments.values().next().value;oldPayment.status='canceled';
  assert.equal((await f.notify(oldPayment.id)).status,200);
  const retry=await f.begin({language:'en',resumeOrderId:first.data.orderId,idempotencyKey:'language-changed-retry-001'});
  assert.equal(retry.response.status,200,JSON.stringify(retry.data));assert.equal(retry.data.orderId,first.data.orderId);
  const nextPayment=[...f.provider.payments.values()].at(-1);assert.equal(nextPayment.locale,'en_US');
  assert.equal(new URL(nextPayment.redirectUrl).searchParams.get('lang'),'en');assert.deepEqual(nextPayment.amount,oldPayment.amount);
  const repeated=await f.begin({language:'nl',resumeOrderId:first.data.orderId,idempotencyKey:'language-changed-retry-001'});
  assert.equal(repeated.response.status,200);assert.equal(f.provider.payments.size,2);
  const stored=await f.db.prepare('SELECT plan_snapshot_json FROM cws_billing_orders WHERE id=?').bind(first.data.orderId).first();
  assert.equal(JSON.parse(stored.plan_snapshot_json).language,'en');
});

function billingMailFixture(f, send) {
  const messages=[];
  const native={async send(message){messages.push(message);return send ? send(message,messages.length) : {messageId:'fixture-invoice-'+messages.length};}};
  f.env.CWS_MAIL_PROVIDER='cloudflare-worker';
  f.env.CWS_MAILER={fetch:request=>mailWorker.fetch(request,{EMAIL:native})};
  return {messages,native};
}
for(const separate of [false,true])test('public payment before login and one-time activation, separate invoice '+separate,async t=>{
  const f=await fixture(t);f.env.CWS_SIGNUP_ENABLED='true';
  const {messages}=billingMailFixture(f);
  const legal=await enableLegalPackage(f);
  const input={...legal,action:'pay',planId:'test-month',method:'ideal',interval:'month',totalCents:11979,
    accountEmail:separate?'new@example.test':'a@example.test',acceptTerms:true,acceptRecurring:true,receipt:'c'.repeat(64)};
  const post=body=>createDraft(makeContext(f.db,makeRequest('https://public.example.test/api/billing/draft',{method:'POST',body}),f.env));
  for(const bad of [{acceptTerms:false},{acceptRecurring:false},{acceptBusiness:false},{totalCents:1},{legalDigest:'wrong'}])
    assert.equal((await post({...input,...bad})).status,bad.totalCents?409:400);
  const first=await post(input),data=await first.json();
  assert.equal(first.status,200,JSON.stringify(data));assert.equal(data.checkoutUrl,'https://www.mollie.com/checkout/fixture');
  assert.equal((await post(input)).status,200);assert.equal(f.provider.payments.size,1);
  const order=await f.db.prepare('SELECT * FROM cws_billing_orders').first();
  assert.notEqual(order.company_id,'company_a');
  const members=()=>f.db.prepare('SELECT * FROM cws_memberships WHERE company_id=?').bind(order.company_id).all().then(r=>r.results);
  const status=async()=>await (await post({action:'receipt',receipt:input.receipt})).json();
  assert.equal((await status()).status,'pending');assert.equal((await members()).length,0);assert.equal(messages.length,0);
  const payment=await f.markPaid(order.id);
  assert.match(payment.redirectUrl,/^https:\/\/public.example.test\/betalen\/.*#receipt=/);
  for(let i=0;i<2;i++){const res=await f.notify(payment.id);assert.equal(res.status,200,await res.text());}
  assert.equal((await members())[0].email,input.accountEmail);
  assert.equal((await status()).status,'paid');
  assert.equal(messages.length,separate?2:1,JSON.stringify(await queuedMail(f)));
  assert.ok(messages.some(m=>m.text.includes('instellingen')));
  await f.db.prepare("INSERT INTO cws_memberships(company_id,email,display_name,role,active) VALUES(?,'other@example.test','Other','admin',1)").bind(order.company_id).run();
  await f.db.prepare("UPDATE cws_memberships SET active=0 WHERE company_id=? AND email=?").bind(order.company_id,input.accountEmail).run();
  await f.notify(payment.id);assert.equal((await members()).find(m=>m.email===input.accountEmail).active,0);
});
test('canceled payment never grants a membership, creates a subscription or sends a receipt',async t=>{
  const f=await fixture(t);f.env.CWS_SIGNUP_ENABLED='true';
  const {messages}=billingMailFixture(f);
  const input={...await enableLegalPackage(f),action:'pay',planId:'test-month',method:'ideal',interval:'month',totalCents:11979,
    accountEmail:'new@example.test',acceptTerms:true,acceptRecurring:true,receipt:'d'.repeat(64)};
  const post=body=>createDraft(makeContext(f.db,makeRequest('https://public.example.test/api/billing/draft',{method:'POST',body}),f.env));
  assert.equal((await post(input)).status,200);
  const [payment]=f.provider.payments.values();payment.status='canceled';
  assert.equal((await f.notify(payment.id)).status,200);
  assert.equal((await (await post({action:'receipt',receipt:input.receipt})).json()).status,'stopped');
  assert.equal(await f.db.prepare("SELECT count(*) n FROM cws_memberships WHERE email='new@example.test'").first('n'),0);
  assert.equal(messages.length,0);assert.equal(f.provider.subscriptions.size,0);
});
const queuedMail = f => f.db.prepare('SELECT * FROM cws_billing_invoice_mail ORDER BY invoice_id').all().then(r=>r.results);
const makeMailDue = f => f.db.prepare("UPDATE cws_billing_invoice_mail SET next_attempt_at='2000-01-01T00:00:00.000Z'").run();

for(const lang of ['nl','en','de']){
  const subject='Payment received',intro='We have received your payment';
  test(`paid ${lang} invoice sends once to its immutable billing recipient with the exact protected PDF`,async t=>{
    const f=await fixture(t),mail=billingMailFixture(f);
    const started=await f.begin({language:lang});assert.equal(started.response.status,200);
    const p=await f.markPaid(started.data.orderId);
    const responses=await Promise.all([f.notify(p.id),f.notify(p.id)]);for(const r of responses)assert.equal(r.status,200,await r.text());
    const rows=await queuedMail(f);assert.equal(rows.length,1);assert.equal(rows[0].status,'sent');assert.equal(rows[0].attempts,1);assert.equal(mail.messages.length,1);
    const sent=mail.messages[0],stored=await f.db.prepare('SELECT * FROM cws_billing_invoices WHERE id=?').bind(rows[0].invoice_id).first();
    assert.equal(sent.to,'a@example.test');assert.deepEqual(sent.from,{email:'noreply@cws-planning.com',name:'CWS Planning'});assert.equal(sent.replyTo,'info@cws-planning.nl');
    assert.ok(sent.subject.includes(subject));assert.ok(sent.text.includes(intro));
    const link=sent.text.match(/https:\/\/app\.example\.test\/betalen\/status\/\?\S+/)?.[0];assert.ok(link);
    assert.equal(new URL(link).searchParams.get('company'),'company_a');assert.equal(new URL(link).searchParams.get('lang'),lang);
    assert.ok(sent.attachments[0].content instanceof ArrayBuffer,'native PDF attachment must contain binary bytes');
    assert.deepEqual(Buffer.from(sent.attachments[0].content),Buffer.from(invoicePdf(stored)));
    const own=await jsonBody(await overview(f.ctx('/api/billing/overview')));assert.equal(own.invoices[0].email.providerAccepted,true);assert.equal(own.invoices[0].email.deliveryConfirmed,false);assert.equal(own.invoices[0].email.canRetry,false);
    const other=await jsonBody(await overview(f.ctx('/api/billing/overview',{company:'company_b'})));assert.equal(other.invoices.length,0);
    assert.equal((await retryInvoiceEmail(f.ctx('/api/billing/email',{method:'POST',company:'company_b',body:{invoiceId:stored.id}}))).status,404);
    assert.equal((await retryInvoiceEmail(f.ctx('/api/billing/email',{method:'POST',body:{invoiceId:stored.id}}))).status,409);
    assert.equal(mail.messages.length,1);
    assert.equal((await f.db.prepare("SELECT status FROM cws_companies WHERE id='company_a'").first()).status,'active');
  });
}

// Exercise the verified webhook, native subscription transitions and private
// scheduled relay together. fakeMollie and the in-memory mail binding keep all
// messages and payment attempts inside the fixture.
test('failed payments notify once after verification and a later successful collection supersedes a pending failure',async t=>{
  const f=await fixture(t),mail=billingMailFixture(f);
  f.db.sqlite.exec("INSERT INTO cws_service_mail_switch(id,enabled_at) VALUES(1,'2026-11-30T00:00:00.000Z')");
  const cron=()=>mailWorker.scheduled({}, {DB:f.db,CWS_APP_URL:'https://planning-cop.pages.dev',EMAIL:mail.native});
  const first=await f.begin();
  const p=f.provider.payments.values().next().value;
  p.status='failed';
  for(let i=0;i<2;i++)assert.equal((await f.notify(p.id)).status,200);
  assert.equal(first.response.status,200);
  assert.equal(mail.messages.length,0);
  await Promise.all([cron(),cron()]);
  assert.equal(mail.messages.length,1);
  assert.match(mail.messages[0].subject,/unsuccessful/);
  assert.equal(mail.messages[0].to,'a@example.test');
  assert.match(mail.messages[0].html,/www.cws-planning.com\/inloggen\/#cws-open\?next=%2Fbeheer%2F%3Ftab%3Dabonnement/);
  await f.notify(p.id);
  await cron();
  assert.equal(mail.messages.length,1);
  const second=await f.begin({idempotencyKey:'checkout-retry-case-02'});
  assert.equal(second.response.status,200);
  const next=Array.from(f.provider.payments.values()).at(-1);
  next.status='failed';
  assert.equal((await f.notify(next.id)).status,200);
  await f.markPaid(second.data.orderId);
  assert.equal((await f.notify(next.id)).status,200);
  await cron();
  assert.equal(mail.messages.length,2);
  assert.match(mail.messages[1].subject,/Payment received/);
  assert.deepEqual(f.db.sqlite.prepare('SELECT status FROM cws_service_mail ORDER BY id').all().map(row=>row.status),['sent','cancelled']);
});

test('one payment invoice, activation and cancellation each survive a verified callback replay',async t=>{
  const f=await fixture(t),mail=billingMailFixture(f);
  f.db.sqlite.exec("INSERT INTO cws_service_mail_switch(id,enabled_at) VALUES(1,'2026-11-30T00:00:00.000Z')");
  const cron=()=>mailWorker.scheduled({}, {DB:f.db,CWS_APP_URL:'https://app.cws-planning.com',EMAIL:mail.native});
  const started=await f.begin({planId:'test-month',method:'ideal',acceptRecurring:true});
  assert.equal(started.response.status,200);
  const p=await f.markPaid(started.data.orderId);
  for(let i=0;i<2;i++)assert.equal((await f.notify(p.id)).status,200);
  await Promise.all([cron(),cron()]);
  assert.equal(mail.messages.length,2);
  assert.match(mail.messages[0].subject,/Payment received/);
  assert.match(mail.messages[1].text,/Automatic renewal is active/);
  for(let i=0;i<2;i++)assert.equal((await cancel(f.ctx('/api/billing/subscription',{method:'POST',
    body:{action:'cancel',confirm:'CANCEL_SUBSCRIPTION'}}))).status,200);
  await f.notify(p.id);
  await Promise.all([cron(),cron()]);
  assert.equal(mail.messages.length,3);
  assert.match(mail.messages[2].text,/Automatic renewal has stopped/);
  assert.ok(mail.messages.every(message=>message.to==='a@example.test'));
});

test('test-mode failures cannot enqueue real account notifications',async t=>{
  const f=await fixture(t,{mode:'test'}),mail=billingMailFixture(f);
  f.db.sqlite.exec("INSERT INTO cws_service_mail_switch(id,enabled_at) VALUES(1,'2026-11-30T00:00:00.000Z')");
  assert.equal((await f.begin()).response.status,200);
  const p=f.provider.payments.values().next().value;
  p.status='failed';
  assert.equal((await f.notify(p.id)).status,200);
  await mailWorker.scheduled({}, {DB:f.db,CWS_APP_URL:'https://app.cws-planning.com',EMAIL:mail.native});
  assert.equal(mail.messages.length,0);
  assert.deepEqual(f.db.sqlite.prepare('SELECT id FROM cws_service_mail').all(),[]);
});

test('known mail rejection preserves payment/access and cron retries without a returning customer',async t=>{
  const f=await fixture(t),mail=billingMailFixture(f,(_message,n)=>{if(n===1)throw Object.assign(new Error('fixture rejection'),{code:'E_RATE_LIMIT_EXCEEDED'});return {messageId:'fixture-retry-accepted'};});
  const started=await f.begin(),p=await f.markPaid(started.data.orderId);
  assert.equal((await f.notify(p.id)).status,200);assert.equal((await queuedMail(f))[0].status,'failed');
  const order=await f.db.prepare('SELECT * FROM cws_billing_orders WHERE id=?').bind(started.data.orderId).first();assert.equal(order.status,'paid');assert.equal(order.fulfillment_status,'fulfilled');
  assert.equal((await f.db.prepare("SELECT billing_status FROM cws_companies WHERE id='company_a'").first()).billing_status,'active');
  await mailWorker.scheduled({}, {DB:f.db,CWS_APP_URL:f.env.CWS_APP_URL,EMAIL:mail.native});assert.equal(mail.messages.length,1,'backoff blocks early cron retry');
  await makeMailDue(f);
  await Promise.all([mailWorker.scheduled({}, {DB:f.db,CWS_APP_URL:f.env.CWS_APP_URL,EMAIL:mail.native}),mailWorker.scheduled({}, {DB:f.db,CWS_APP_URL:f.env.CWS_APP_URL,EMAIL:mail.native})]);
  assert.equal(mail.messages.length,2);assert.equal((await queuedMail(f))[0].status,'sent');assert.equal((await queuedMail(f))[0].attempts,2);
  assert.equal((await f.db.prepare('SELECT access_until FROM cws_billing_orders WHERE id=?').bind(order.id).first()).access_until,order.access_until);
});

test('timeout or failure to store provider acceptance keeps the permanent claim and cannot resend',async t=>{
  for(const failSave of [false,true]) await t.test(failSave?'accepted before database failure':'unknown provider outcome',async st=>{
    const f=await fixture(st),mail=billingMailFixture(f,()=>{if(!failSave)throw new Error('timeout after possible acceptance');return {messageId:'fixture-accepted-before-crash'};});
    if(failSave){const original=f.db._runBound.bind(f.db);f.db._runBound=bound=>{if(bound.sql.includes('SET status=?,provider_message_id='))throw new Error('fixture D1 outage');return original(bound);};}
    const started=await f.begin(),p=await f.markPaid(started.data.orderId);assert.equal((await f.notify(p.id)).status,200);
    assert.equal((await queuedMail(f))[0].status,'sending');assert.equal(mail.messages.length,1);
    await makeMailDue(f);assert.equal((await f.notify(p.id)).status,200);
    await mailWorker.scheduled({}, {DB:f.db,CWS_APP_URL:f.env.CWS_APP_URL,EMAIL:mail.native});
    const retry=await retryInvoiceEmail(f.ctx('/api/billing/email',{method:'POST',body:{invoiceId:(await queuedMail(f))[0].invoice_id}}));assert.equal(retry.status,409);
    assert.equal(mail.messages.length,1);assert.equal((await f.db.prepare('SELECT status FROM cws_billing_orders WHERE id=?').bind(started.data.orderId).first()).status,'paid');
  });
});

test('missing transport is retryable by the owning admin and cannot redirect the stored invoice',async t=>{
  const f=await fixture(t),started=await f.begin(),p=await f.markPaid(started.data.orderId);assert.equal((await f.notify(p.id)).status,200);
  const row=(await queuedMail(f))[0];assert.equal(row.status,'not_configured');const mail=billingMailFixture(f);
  const forbidden=await retryInvoiceEmail(f.ctx('/api/billing/email',{method:'POST',body:{invoiceId:row.invoice_id},origin:false,headers:{Origin:'https://attacker.invalid'}}));assert.equal(forbidden.status,403);
  const wrongTenant=await adminPost(f.ctx('/api/billing/admin',{method:'POST',email:'admin@example.test',body:{companyId:'company_b',action:'retry-invoice-email',invoiceId:row.invoice_id}}));assert.equal(wrongTenant.status,404);
  const result=await retryInvoiceEmail(f.ctx('/api/billing/email',{method:'POST',body:{invoiceId:row.invoice_id,recipient:'attacker@example.test'}}));assert.equal(result.status,200);assert.equal((await jsonBody(result)).email.providerAccepted,true);
  assert.equal(mail.messages.length,1);assert.equal(mail.messages[0].to,'a@example.test');
});

test('TEST invoices are blocked by default and production cron cannot send them or grant live access',async t=>{
  const f=await fixture(t,{mode:'test'}),mail=billingMailFixture(f),started=await f.begin(),p=await f.markPaid(started.data.orderId);
  assert.equal((await f.notify(p.id)).status,200);let row=(await queuedMail(f))[0];assert.equal(row.status,'test_blocked');assert.equal(mail.messages.length,0);
  await makeMailDue(f);await mailWorker.scheduled({}, {DB:f.db,CWS_APP_URL:f.env.CWS_APP_URL,EMAIL:mail.native});assert.equal(mail.messages.length,0);
  f.env.CWS_BILLING_TEST_MAIL_RECIPIENT='other@example.test';await dispatchInvoiceMail(f.db,f.env,{invoiceId:row.invoice_id,companyId:'company_a',mode:'test',force:true});assert.equal(mail.messages.length,0);
  f.env.CWS_BILLING_TEST_MAIL_RECIPIENT='a@example.test';
  assert.equal((await retryInvoiceEmail(f.ctx('/api/billing/email',{method:'POST',body:{invoiceId:row.invoice_id}}))).status,200);
  assert.equal(mail.messages.length,1);assert.match(mail.messages[0].subject,/^TEST — CWS Planning/);assert.match(mail.messages[0].text,/TEST MESSAGE/);assert.match(mail.messages[0].attachments[0].filename,/^TEST-CWS-/);
  assert.equal((await f.db.prepare("SELECT status FROM cws_companies WHERE id='company_a'").first()).status,'pending');
});

test('recurring invoices and incremental refund credits each get their own single confirmation',async t=>{
  const f=await fixture(t),mail=billingMailFixture(f),started=await f.begin({planId:'test-month',method:'ideal',acceptRecurring:true,language:'de'});
  const p=await f.markPaid(started.data.orderId);assert.equal((await f.notify(p.id)).status,200);
  const sub=[...f.provider.subscriptions.values()][0];
  const renewal={id:'tr_mailrenewal0001',mode:'live',customerId:p.customerId,subscriptionId:sub.id,metadata:sub.metadata,status:'paid',paidAt:'2027-01-01T10:00:00.000Z',amount:sub.amount,method:'directdebit'};f.provider.payments.set(renewal.id,renewal);
  for(const id of [renewal.id,renewal.id])assert.equal((await f.notify(id)).status,200);
  p.amountRefunded={currency:'EUR',value:'60.00'};assert.equal((await f.notify(p.id)).status,200);assert.equal((await f.notify(p.id)).status,200);
  p.amountRefunded={currency:'EUR',value:'119.79'};assert.equal((await f.notify(p.id)).status,200);
  const mails=await queuedMail(f);assert.equal(mails.length,4);assert.ok(mails.every(m=>m.status==='sent'&&m.attempts===1));assert.equal(mail.messages.length,4);
  const credits=(await f.db.prepare("SELECT * FROM cws_billing_invoices WHERE kind='credit' ORDER BY id").all()).results;
  for(let n=0;n<credits.length;n++){const message=mail.messages[n+2];assert.match(message.subject,/Credit note/);assert.match(message.attachments[0].filename,/^CN-/);assert.ok(message.attachments[0].content instanceof ArrayBuffer);assert.deepEqual(Buffer.from(message.attachments[0].content),Buffer.from(invoicePdf(credits[n])));}
  assert.match(mail.messages[2].text,/-60,00/);assert.match(mail.messages[3].text,/-59,79/);
});

test('migration queues only newly issued invoices, never historical invoices on replay or cron',async t=>{
  const f=await fixture(t);await f.db.exec('DROP TRIGGER cws_billing_invoice_mail_issue; DROP TABLE cws_billing_invoice_mail;');
  const mail=billingMailFixture(f),started=await f.begin(),p=await f.markPaid(started.data.orderId);assert.equal((await f.notify(p.id)).status,200);
  await f.db.exec(await readFile('migrations/0019_billing_email_outbox.sql','utf8'));
  assert.equal((await f.notify(p.id)).status,200);await dispatchBillingMail(f.db,f.env,{mode:'live'});
  assert.equal((await queuedMail(f)).length,0);assert.equal(mail.messages.length,0);
  const data=await jsonBody(await overview(f.ctx('/api/billing/overview')));assert.equal(data.invoices[0].email.status,'not_scheduled');
  const retry=await retryInvoiceEmail(f.ctx('/api/billing/email',{method:'POST',body:{invoiceId:data.invoices[0].id}}));assert.equal(retry.status,409);
});

test('91003 service notices use verified payment events, deduplicate replays and exclude test-mode billing',async t=>{
  for (const mode of ['live','test']) await t.test(mode,async st=>{
    const f=await fixture(st,{mode});
    f.db.sqlite.exec("INSERT INTO cws_service_mail_switch(id,enabled_at) VALUES(1,'2026-11-30T00:00:00.000Z')");
    const out=[];
    const mailOrigin='https://r05-staging.planning-cop.pages.dev';
    const tick=async()=>mailWorker.scheduled({},{
      DB:f.db,CWS_APP_URL:mailOrigin,
      EMAIL:{async send(message){if(!message.attachments)out.push(message);return {messageId:crypto.randomUUID()};}}
    });
    const first=await f.begin({planId:'test-month',method:'ideal',acceptRecurring:true});
    const p=await f.markPaid(first.data.orderId);
    for(let i=0;i<2;i++)assert.equal((await f.notify(p.id)).status,200);
    await tick();
    const s=f.provider.subscriptions.values().next().value;
    const renewal={id:'tr_declined099',mode,customerId:p.customerId,subscriptionId:s.id,metadata:s.metadata,status:'failed',
      createdAt:'2027-01-01T10:00:00.000Z',amount:s.amount,method:'directdebit'};
    f.provider.payments.set(renewal.id,renewal);
    for(let i=0;i<2;i++)assert.equal((await f.notify(renewal.id)).status,200);
    await tick();
    for(let i=0;i<2;i++)assert.equal((await cancel(f.ctx('/api/billing/subscription',
      {method:'POST',body:{action:'cancel',confirm:'CANCEL_SUBSCRIPTION'}}))).status,200);
    await tick();
    assert.deepEqual(out.map(item=>item.subject),mode==='test'?[]:[
      'Your subscription has changed','Your payment was unsuccessful','Your cancellation is recorded',
    ]);
    assert.ok(out.every(item=>item.to==='a@example.test'&&!item.text.includes(renewal.id)));
    assert.ok(out.every(item=>item.text.includes(mailOrigin+'/beheer/?tab=abonnement&expectedCompany=company_a')));
    assert.equal(await f.db.prepare('SELECT count(*) AS n FROM cws_service_mail').first('n'),out.length);
  });
});

test('only the exact HTTPS iDEAL checkout host is accepted for iDEAL orders',()=>{
  const url='https://pay.ideal.nl/fixture';
  assert.equal(checkoutUrl(url,'ideal'),url);
  for(const method of ['creditcard','paypal','',undefined])assert.throws(()=>checkoutUrl(url,method),{code:'CHECKOUT_URL_INVALID'});
  for(const bad of ['http://pay.ideal.nl','https://pay.ideal.nl.evil.test','https://user@pay.ideal.nl','https://pay.ideal.nl:8443','https://other.ideal.nl'])
    assert.throws(()=>checkoutUrl(bad,'ideal'),{code:'CHECKOUT_URL_INVALID'});
});

test('public iDEAL retry recovers an existing payment after a rejected checkout URL without a second charge',async t=>{
  const f=await fixture(t);f.env.CWS_SIGNUP_ENABLED='true';
  const legal=await enableLegalPackage(f);
  const body={...legal,action:'pay',planId:'test-month',method:'ideal',interval:'month',totalCents:11979,
    accountEmail:'new@example.test',acceptTerms:true,acceptRecurring:true,receipt:'e'.repeat(64)};
  const post=()=>createDraft(makeContext(f.db,makeRequest('https://public.example.test/api/billing/draft',{method:'POST',body}),f.env));
  f.provider.checkoutHref='https://untrusted.example.test/';
  assert.equal((await post()).status,502);
  const [payment]=f.provider.payments.values();
  payment._links.checkout.href='https://pay.ideal.nl/fixture';
  for(let i=0;i<2;i++)assert.equal((await (await post()).json()).checkoutUrl,payment._links.checkout.href);
  assert.equal(f.provider.calls.filter(c=>c.method==='POST'&&c.path==='/v2/payments').length,1);
  assert.equal((await f.db.prepare('SELECT status FROM cws_billing_orders').first()).status,'open');
});

test('production account checkout returns through CWS sign-in without exposing order details on the public URL',async t=>{
  const f=await fixture(t);
  f.env.CWS_PUBLIC_URL='https://www.cws-planning.com';
  f.env.CWS_APP_URL='https://planning-cop.pages.dev';
  const first=await f.begin({language:'de'});
  assert.equal(first.response.status,200);
  const payment=f.provider.payments.values().next().value;
  const redirect=new URL(payment.redirectUrl);
  assert.equal(redirect.origin+redirect.pathname+redirect.search,'https://www.cws-planning.com/inloggen/');
  assert.ok(redirect.hash.startsWith('#cws-open?'));
  const route=new URLSearchParams(redirect.hash.slice('#cws-open?'.length)).get('next');
  assert.equal(route,'/betalen/status/?orderId='+first.data.orderId+'&company=company_a&lang=de');
  const webhook=new URL(payment.webhookUrl);
  assert.equal(webhook.origin+webhook.pathname,'https://www.cws-planning.com/api/billing/webhook');
  assert.ok(webhook.searchParams.get('token'));
  assert.ok(!payment.redirectUrl.includes(webhook.searchParams.get('token')));
  const replay=await f.begin({language:'de'});
  assert.equal(replay.data.orderId,first.data.orderId);
  assert.equal(f.provider.payments.size,1);
});

test('P19 a simulated paid upgrade keeps the trial company, project, settings and members exactly once',async t=>{
  const f=await fixture(t,{trialWorkspace:true});
  const sql=f.db.sqlite;
  const id='company_a';
  const endsAt=sql.prepare('SELECT trial_ends_at FROM cws_companies WHERE id=?').get(id).trial_ends_at;
  sql.prepare("INSERT INTO cws_memberships(company_id,email,display_name,role,active) VALUES(?, 'teammate@example.test','Tester','planner',1)").run(id);
  const snapshot=()=>({
    companies:sql.prepare('SELECT id FROM cws_companies ORDER BY id').all(),
    settings:sql.prepare('SELECT id,name,settings_json FROM cws_companies WHERE id=?').get(id),
    members:sql.prepare('SELECT email,role,active FROM cws_memberships WHERE company_id=? ORDER BY email').all(id),
    projects:JSON.parse(sql.prepare("SELECT json_extract(state_json,'$.projects') AS projects FROM app_state WHERE tenant_id=?").get(id).projects)
  });
  const before=snapshot();assert.equal(before.projects.order.length,1);assert.equal(before.members.length,2);
  const started=await f.begin();
  assert.equal(started.response.status,200);
  const payment=await f.markPaid(started.data.orderId,new Date().toISOString());
  for(let i=0;i<2;i++)assert.equal((await f.notify(payment.id)).status,200);
  assert.deepEqual(snapshot(),before);
  const overviewResult=await overview(f.ctx('/api/billing/overview'));
  const paid=await jsonBody(overviewResult);
  assert.ok(Date.parse(paid.accessUntil)>Date.parse(endsAt));
  assert.equal(paid.invoices.length,1);
  assert.equal((await requireCompanyContext(f.ctx('/api/state'))).tenantId,id);
});

for(const repeats of [0,1,3])test('replaying a verified payment preserves the next invoice number (replays: '+repeats+')',async t=>{
  const f=await paidAnnual(t);
  const documents=()=>f.db.sqlite.prepare('SELECT id,kind FROM cws_billing_invoices ORDER BY id').all();
  const first=documents()[0];
  for(let n=0;n<repeats;n++)assert.equal((await f.notify(f.p.id)).status,200);
  assert.equal(documents().length,1);
  const payment=renewal(f,{id:'tr_renewcounter01',date:'2027-12-01T10:00:00.000Z'});
  f.sub.nextPaymentDate='2028-12-01';
  assert.equal((await f.notify(payment.id)).status,200);
  assert.deepEqual(documents().map(row=>[row.kind,row.id]),[['invoice',first.id],['invoice',first.id+1]]);
});

test('two independent payments and concurrent retries consume two invoice numbers',async t=>{
  const f=await fixture(t);
  const a=await f.begin();
  const b=await f.begin({idempotencyKey:'invoice-counter-company-b',billing:{...f.body().billing,name:'Bedrijf B',email:'b@example.test'}},{company:'company_b'});
  assert.equal(a.response.status,200);assert.equal(b.response.status,200);
  const pa=await f.markPaid(a.data.orderId),pb=await f.markPaid(b.data.orderId);
  assert.notEqual(pa.id,pb.id);
  const result=await Promise.all([pa,pb,pa,pb].map(p=>f.notify(p.id)));
  assert.ok(result.every(r=>r.status===200));
  const rows=f.db.sqlite.prepare('SELECT id,company_id,order_id FROM cws_billing_invoices ORDER BY company_id').all();
  assert.deepEqual(rows.map(r=>[r.company_id,r.order_id]),[['company_a',a.data.orderId],['company_b',b.data.orderId]]);
  assert.deepEqual(rows.map(r=>r.id).sort((a,b)=>a-b),[1,2]);
  assert.equal(f.db.sqlite.prepare("SELECT seq FROM sqlite_sequence WHERE name='cws_billing_invoices'").get().seq,2);
});

test('a shared invoice and credit counter advances only for a new document and retains existing numbers',async t=>{
  const f=await fixture(t);
  const issue=async key=>{
    const b=await f.begin({idempotencyKey:key});assert.equal(b.response.status,200);
    const p=await f.markPaid(b.data.orderId);
    assert.equal((await f.notify(p.id)).status,200);
    return p;
  };
  const rows=()=>f.db.sqlite.prepare('SELECT * FROM cws_billing_invoices ORDER BY id').all();
  const p=await issue('invoice-counter-original');
  const original=Buffer.from(invoicePdf(rows()[0]));
  for(const amount of ['60.00',p.amount.value]){
    p.amountRefunded={currency:'EUR',value:amount};
    const result=await Promise.all([f.notify(p.id),f.notify(p.id)]);
    assert.ok(result.every(r=>r.status===200));
  }
  assert.equal(rows().reduce((sum,r)=>sum+r.total_cents,0),0);
  await issue('invoice-counter-replacement');
  assert.deepEqual(rows().map(r=>[r.id,r.kind]),[[1,'invoice'],[2,'credit'],[3,'credit'],[4,'invoice']]);
  assert.deepEqual(Buffer.from(invoicePdf(rows()[0])),original);
});

test('replaying an old invoice preserves any historical counter gap without reusing numbers',async t=>{
  const f=await paidAnnual(t);
  const first=f.db.sqlite.prepare('SELECT * FROM cws_billing_invoices').get();
  f.db.sqlite.exec("UPDATE sqlite_sequence SET seq=9 WHERE name='cws_billing_invoices'");
  assert.equal((await f.notify(f.p.id)).status,200);
  const payment=renewal(f,{id:'tr_renewcounter02',date:'2027-12-01T10:00:00.000Z'});
  f.sub.nextPaymentDate='2028-12-01';
  assert.equal((await f.notify(payment.id)).status,200);
  const rows=f.db.sqlite.prepare('SELECT * FROM cws_billing_invoices ORDER BY id').all();
  assert.deepEqual(rows[0],first);
  assert.deepEqual(rows.map(row=>row.id),[first.id,10]);
});

// R20 uses the same checkout, order snapshots, invoices and provider simulator.
async function modularFixture(t,planId='gantt-month'){
  const f=await fixture(t,{trialWorkspace:true});
  await f.db.exec("UPDATE cws_billing_config SET terms_version='cws-b2b-2026-12-03-v2'");
  await f.db.exec(await readFile('scripts/activate-modules-r20.sql','utf8'));
  const api='/api/billing/modules';
  const module=async(body,options={})=>{
    const r=await (body?modulePost:moduleGet)(f.ctx(api,{...(body?{method:'POST',body}:{}),...options}));
    return {status:r.status,...await r.json()};
  };
  const offer=await catalog(f.db,f.env);
  const purchase=async(id=planId)=>{
    const start=await f.begin({planId:id,method:'ideal',acceptRecurring:true,acceptBusiness:true,
      legalDigest:offer.legal.sha256,termsVersion:offer.termsVersion});
    assert.equal(start.response.status,200,JSON.stringify(start.data));
    const payment=await f.markPaid(start.data.orderId,new Date().toISOString());
    const paid=await f.notify(payment.id);
    assert.equal(paid.status,200,await paid.clone().text());
    return {payment,sub:[...f.provider.subscriptions.values()][0]};
  };
  const switchTo=(view,id)=>({action:'change',planId:id,expectedPlanId:view.scheduledPlanId||view.planId,
    expectedTotalCents:view.plans.find(p=>p.id===id).totalCents,expectedDate:view.changeDate,confirm:true});
  return {...f,module,offer,purchase,switchTo};
}
test('R20 six prices and VAT match the versioned documents and five seats, with old terms still verifiable',async t=>{
  const f=await modularFixture(t);
  assert.deepEqual(Object.fromEntries(f.offer.plans.map(p=>[p.id,[p.amountCents,p.totalCents]])),{
    'gantt-month':[3900,4719],'gantt-year':[39900,48279],'gantt-capacity-month':[5400,6534],
    'gantt-planboard-month':[5400,6534],'complete-month':[5900,7139],'complete-year':[59900,72479]});
  assert.ok(f.offer.plans.every(p=>p.seatLimit===5&&p.enabled&&!p.moduleIds.includes('*')));
  for(const plan of f.offer.plans)assert.deepEqual(plan.availableModuleIds,plan.moduleIds);
  assert.equal(f.offer.termsVersion,'cws-b2b-2026-12-29-v3');
  const previous=await legalPackage('cws-b2b-2026-12-03-v2');
  assert.notEqual(previous.sha256,f.offer.legal.sha256);
  assert.doesNotMatch(previous.content[0].content,/Gantt met Planbord/);
  const terms=await legalPackage(f.offer.termsVersion);
  for(const doc of terms.content)assert.equal(await readFile('.'+doc.url.replace('.html','.txt'),'utf8'),doc.content);
  for(const plan of f.offer.plans)assert.ok(terms.content[0].content.includes('€ '+(plan.totalCents/100).toFixed(2).replace('.',',')));
  assert.equal((await f.begin({planId:'test-year'})).data.code,'PLAN_UNAVAILABLE');
  assert.equal(f.provider.calls.length,0);
});
test('R20 separate one-time trials last 14 days, require the correct admin and never charge',async t=>{
  const f=await modularFixture(t),view=await f.module();
  assert.equal(view.planId,'gantt-trial');assert.equal(view.modules.capaciteit.active,false);assert.equal(view.modules.planbord.active,false);
  const ask={action:'trial',moduleId:'planbord'};
  assert.equal((await f.module(ask,{headers:{'X-CWS-Company':'company_b'}})).status,409);
  assert.equal((await f.module({...ask,moduleId:'constructor'})).status,400);
  assert.equal((await f.module(ask,{company:'company_b'})).status,403);
  await f.db.exec("INSERT INTO cws_memberships(company_id,email,display_name,role,active) VALUES('company_a','reader@example.test','Viewer','viewer',1)");
  assert.equal((await f.module(ask,{email:'reader@example.test'})).status,403);
  const at=Date.now(),both=await Promise.all([f.module(ask),f.module(ask)]);
  assert.deepEqual(both.map(x=>x.status).sort(),[200,409],JSON.stringify(both));
  const result=await f.module();assert.equal(result.modules.capaciteit.active,false);assert.equal(result.modules.planbord.active,true);
  assert.ok(Math.abs(Date.parse(result.modules.planbord.trialUntil)-at-14*86400000)<15000);
  const withCap=await f.module({...ask,moduleId:'capaciteit'});assert.equal(withCap.modules.capaciteit.active,true);
  const end=await f.module({...ask,action:'endTrial'});assert.equal(end.modules.planbord.active,false);
  assert.equal(end.modules.capaciteit.active,true);assert.equal((await f.module(ask)).status,409);
  assert.equal(f.provider.calls.length,0);
  assert.equal(await f.db.prepare('SELECT count(*) n FROM cws_billing_orders').first('n'),0);
});
for(const initial of ['gantt-month','gantt-capacity-month','gantt-planboard-month','complete-month','gantt-year','complete-year']){
  test('R20 checkout, paid access and correct next payment for '+initial,async t=>{
    const f=await modularFixture(t,initial);
    const {sub}=await f.purchase();
    const view=await f.module(),plan=f.offer.plans.find(p=>p.id===initial);
    assert.equal(view.planId,initial);assert.equal(view.canChange,true,JSON.stringify(view));
    assert.equal(sub.metadata.cwsPlanId,initial);assert.equal(sub.amount.value,(plan.totalCents/100).toFixed(2));
    assert.equal(sub.interval,initial.endsWith('-year')?'12 months':'1 month');
    for(const id of ['capaciteit','planbord']){
      assert.equal(view.modules[id].included,plan.moduleIds.includes(id));
      assert.equal(view.modules[id].active,plan.moduleIds.includes(id));
      if(view.modules[id].included)assert.equal((await f.module({action:'trial',moduleId:id})).status,409);
    }
    const change=f.switchTo(view,initial.endsWith('-year')?'gantt-capacity-month':'complete-year');
    assert.equal((await f.module(change)).status,409);
    assert.equal(f.provider.calls.filter(c=>c.method==='PATCH').length,0);
  });
}
test('R20 change at renewal, same-price add-ons, duplicate delivery, reversal and no second subscription',async t=>{
  const f=await modularFixture(t,'gantt-capacity-month'),{sub,payment}=await f.purchase();
  const view=await f.module(),change=f.switchTo(view,'gantt-planboard-month');
  for(const bad of [{confirm:false},{expectedPlanId:'gantt-month'},{expectedTotalCents:5400},{expectedDate:'2030-10-10'}]){
    assert.ok((await f.module({...change,...bad})).status>=400);
  }
  assert.equal(f.provider.calls.filter(c=>c.method==='PATCH').length,0);
  const scheduled=await f.module(change);
  assert.equal(scheduled.scheduledPlanId,change.planId,JSON.stringify(scheduled));assert.equal(scheduled.planId,view.planId);
  assert.equal(scheduled.modules.capaciteit.active,true);assert.equal(scheduled.modules.planbord.active,false);
  assert.equal((await f.module(change)).status,409);
  assert.equal(f.provider.subscriptions.size,1);assert.equal(f.provider.payments.size,1);
  assert.equal(sub.metadata.cwsPlanId,change.planId);assert.equal(sub.amount.value,'65.34');
  const createdAt=view.changeDate+'T00:01:00Z';
  const p={id:'tr_modulepayment1',customerId:payment.customerId,mode:'live',subscriptionId:sub.id,metadata:sub.metadata,status:'paid',
    createdAt,paidAt:createdAt,amount:sub.amount,method:'directdebit'};
  f.provider.payments.set(p.id,p);
  for(let i=0;i<2;i++){const r=await f.notify(p.id);assert.equal(r.status,200,await r.clone().text());}
  const result=await f.module();assert.equal(result.planId,change.planId);assert.equal(result.scheduledPlanId,null);
  assert.equal(result.modules.capaciteit.active,false);assert.equal(result.modules.planbord.active,true);
  assert.equal(await f.db.prepare("SELECT count(*) n FROM cws_billing_invoices WHERE kind='invoice'").first('n'),2);
  assert.equal(await f.db.prepare("SELECT plan_id FROM cws_billing_orders WHERE sequence_type='first'").first('plan_id'),view.planId);
  p.amountRefunded=p.amount;
  assert.equal((await f.notify(p.id)).status,200);
  assert.equal((await f.module()).planId,view.planId);
});
test('R20 pending provider instruction recovers after lost reply, supports undo and protects current data',async t=>{
  const f=await modularFixture(t),{sub}=await f.purchase();
  const initial=await f.module(),change=f.switchTo(initial,'complete-month');
  f.provider.losePatchResponse=true;
  const lost=await f.module(change);assert.equal(lost.code,'MODULE_CHANGE_PENDING');
  assert.equal((await f.module()).pendingChange,true);
  const synced=await f.module({action:'reconcile'});
  assert.equal(synced.scheduledPlanId,'complete-month');assert.equal(synced.modules.capaciteit.active,false);
  const agreement=await jsonBody(await overview(f.ctx('/api/billing/overview')));
  assert.equal(agreement.paymentAgreement.totalCents,7139);
  assert.equal(agreement.orders[0].totalCents,4719);
  f.provider.losePatchResponse=false;
  const undo=await f.module(f.switchTo(synced,'gantt-month'));
  assert.equal(undo.scheduledPlanId,null);assert.equal(sub.amount.value,'47.19');
  assert.equal(f.provider.calls.filter(c=>c.method==='PATCH').length,2);
});
test('R20 catalog switch is idempotent and preserves the exact legacy agreement, invoice, provider schedule and company',async t=>{
  const f=await fixture(t),v2='cws-b2b-2026-12-03-v2';
  await saveSettings(f.db,{email:'admin@example.test'},{...approvedConfig,termsVersion:v2});
  const old=await catalog(f.db,f.env);
  const {data}=await f.begin({planId:'test-month',method:'ideal',acceptRecurring:true,acceptBusiness:true,legalDigest:old.legal.sha256,termsVersion:v2});
  const payment=await f.markPaid(data.orderId,new Date().toISOString());
  assert.equal((await f.notify(payment.id)).status,200);
  const snapshot=()=>JSON.stringify(['cws_companies','cws_billing_orders','cws_billing_subscriptions','cws_billing_invoices','cws_legal_acceptances']
    .map(table=>f.db.sqlite.prepare('SELECT * FROM '+table+' ORDER BY rowid').all()));
  const saved=snapshot(),requests=f.provider.calls.length,activation=await readFile('scripts/activate-modules-r20.sql','utf8');
  await f.db.exec(activation);await f.db.exec(activation);
  assert.equal((await catalog(f.db,f.env)).plans.length,6);
  assert.equal(snapshot(),saved);
  const legacy=await jsonBody(await moduleGet(f.ctx('/api/billing/modules')));
  assert.equal(legacy.modular,false);assert.equal(legacy.canChange,false);
  assert.equal(f.provider.calls.length,requests);
  const agreement=await jsonBody(await overview(f.ctx('/api/billing/overview')));
  assert.equal(agreement.paymentAgreement.contract.version,v2);
  assert.equal(agreement.paymentAgreement.totalCents,11979);
});
test('R20 unauthorized activation and conflicting historical plan codes do not switch the catalog',async t=>{
  const f=await fixture(t,{configure:false});
  const activation=await readFile('scripts/activate-modules-r20.sql','utf8');
  await f.db.exec(activation);
  assert.equal((await catalog(f.db,f.env)).checkoutAvailable,false);
  assert.equal(await f.db.prepare("SELECT count(*) n FROM cws_billing_plans WHERE id='gantt-month'").first('n'),0);
  await f.db.exec("UPDATE cws_billing_config SET approved=1,enabled=1,terms_version='cws-b2b-2026-12-03-v2'; INSERT INTO cws_billing_plans(id,name,interval,payment_type,amount_cents) VALUES('gantt-month','Old','month','recurring',1200)");
  await f.db.exec(activation);
  assert.equal((await catalog(f.db,f.env)).termsVersion,'cws-b2b-2026-12-03-v2');
  assert.equal(await f.db.prepare("SELECT amount_cents FROM cws_billing_plans WHERE id='gantt-month'").first('amount_cents'),1200);
});
test('R20 simultaneous changes are serialized and a rejected renewal does not deliver paid rights',async t=>{
  const f=await modularFixture(t),{sub,payment}=await f.purchase();
  const view=await f.module();
  const replies=await Promise.all(['complete-month','gantt-planboard-month'].map(id=>f.module(f.switchTo(view,id))));
  assert.deepEqual(replies.map(r=>r.status).sort(),[200,409]);
  assert.equal(f.provider.calls.filter(c=>c.method==='PATCH').length,1);
  const p={id:'tr_rejectedmodule',customerId:payment.customerId,mode:'live',subscriptionId:sub.id,metadata:sub.metadata,status:'failed',
    createdAt:view.changeDate+'T00:01:00Z',amount:sub.amount,method:'directdebit'};
  f.provider.payments.set(p.id,p);
  assert.equal((await f.notify(p.id)).status,200);
  const result=await f.module();
  assert.equal(result.planId,'gantt-month');assert.equal(result.modules.planbord.included,false);
});
