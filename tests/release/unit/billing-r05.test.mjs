import assert from 'node:assert/strict';
import test from 'node:test';
import { addPeriod, cents, checkoutUrl, mollieSubscriptionInterval, money, runtimeBilling, webhookToken, checkWebhookToken } from '../../../functions/api/_billing.js';
import { invoiceNumber, invoicePdf } from '../../../functions/api/_billing_pdf.js';

test('billing runtime fails closed for missing secrets, origin, or live enable flag',()=>{
  assert.equal(runtimeBilling({}).ready,false);
  assert.equal(runtimeBilling({MOLLIE_API_KEY:'live_123456789012345',CWS_PUBLIC_URL:'https://example.test',CWS_BILLING_WEBHOOK_SECRET:'x'.repeat(32)}).ready,false);
  assert.equal(runtimeBilling({MOLLIE_API_KEY:'test_123456789012345',CWS_PUBLIC_URL:'https://example.test',CWS_BILLING_WEBHOOK_SECRET:'x'.repeat(32)}).ready,true);
  assert.equal(runtimeBilling({MOLLIE_API_KEY:'test_123456789012345',CWS_PUBLIC_URL:'https://good.test@evil.test/path',CWS_BILLING_WEBHOOK_SECRET:'x'.repeat(32)}).ready,false);
});
test('money uses exact decimal cents and rejects ambiguous or overflow values',()=>{
  assert.equal(cents('95.59'),9559);assert.equal(money(9559),'95.59');assert.equal(cents('0.01'),1);
  for(const s of ['1','1,50','1.005','-5.00','1e2','9007199254740991.99'])assert.throws(()=>cents(s));
});
test('paid period arithmetic clamps month ends and preserves leap-year boundaries',()=>{
  assert.equal(addPeriod('2028-01-31T12:00:00.000Z','month'),'2028-02-29T12:00:00.000Z');
  assert.equal(addPeriod('2028-02-29T12:00:00.000Z','year'),'2029-02-28T12:00:00.000Z');
  assert.equal(addPeriod('2027-02-28T12:00:00.000Z','year'),'2028-02-28T12:00:00.000Z');
  assert.equal(addPeriod('2027-12-31T12:00:00.000Z','year'),'2028-12-31T12:00:00.000Z');
  assert.throws(()=>addPeriod('2027-01-01T00:00:00.000Z','quarter'),e=>e.code==='PAYMENT_INTERVAL_INVALID');
});
test('Mollie cadence uses documented calendar months and refuses unsupported stored periods',()=>{
  assert.equal(mollieSubscriptionInterval('month'),'1 month');
  assert.equal(mollieSubscriptionInterval('year'),'12 months');
  for(const interval of ['1 year','quarter',null])assert.throws(()=>mollieSubscriptionInterval(interval),e=>e.code==='SUBSCRIPTION_INTERVAL_REVIEW_REQUIRED');
});
test('checkout redirect permits only HTTPS Mollie hosts without credentials',()=>{
  assert.equal(checkoutUrl('https://www.mollie.com/checkout/123'),'https://www.mollie.com/checkout/123');
  for(const s of ['http://mollie.com/checkout','https://mollie.com.evil.test/','javascript:alert(1)','https://user:pass@mollie.com/'])assert.throws(()=>checkoutUrl(s));
});
test('webhook token validates exact secret-derived value before any provider request',async()=>{
  const env={CWS_BILLING_WEBHOOK_SECRET:'a-long-random-secret-with-32-characters'};
  const token=await webhookToken(env);assert.equal(token.length,64);await checkWebhookToken(env,token);
  await assert.rejects(checkWebhookToken(env,token.slice(1)),e=>e.code==='WEBHOOK_FORBIDDEN');
  await assert.rejects(checkWebhookToken({},token),e=>e.code==='WEBHOOK_NOT_CONFIGURED');
});
test('invoice is deterministic PDF with an explicit test marker and immutable amounts',()=>{
  const row={id:1,issued_at:'2026-12-01 10:00:00',kind:'invoice',mode:'test',order_id:'order-12345',amount_cents:7900,tax_cents:1659,total_cents:9559,snapshot_json:JSON.stringify({seller:{legalName:'Voorbeeld BV',addressLine:'Straat 1',postalCode:'1000 AA',city:'Plaats',country:'NL',email:'info@example.test',vatId:'NL123',registrationId:'123'},billing:{name:'Klant BV'},planName:'Testpakket',paidAt:'2026-12-01T10:00:00Z',accessUntil:'2027-01-01T10:00:00Z',taxRateBps:2100})};
  const bytes=invoicePdf(row);const text=Buffer.from(bytes).toString('latin1');
  assert.equal(invoiceNumber(row),'TEST-CWS-2026-000001');assert.ok(text.startsWith('%PDF-1.7'));
  assert.ok(text.includes('/FontFile2'));assert.ok(text.includes('/ToUnicode'));assert.ok(text.includes('/Subtype /CIDFontType2'));
  const xref=Number(/startxref\n(\d+)/.exec(text)[1]);assert.equal(text.slice(xref,xref+4),'xref');
  assert.deepEqual(invoicePdf(row),bytes);
});
