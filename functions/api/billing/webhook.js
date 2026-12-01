import { checkWebhookToken, PAYMENT_PATTERN } from '../_billing.js';
import { reconcilePayment } from '../_billing_lifecycle.js';
import { errorResponse, json } from '../_shared.js';
import { httpError, readTextBody } from '../_validation.js';
// Public provider callback: no browser identity or Origin requirement.
// The unguessable callback token is checked before any API call; only the
// payment fetched with our Mollie credential determines the stored status.
export async function onRequestPost(context){try{
  await checkWebhookToken(context.env,new URL(context.request.url).searchParams.get('token'));
  const type=context.request.headers.get('Content-Type')||'';
  if(!type.toLowerCase().startsWith('application/x-www-form-urlencoded'))throw httpError('Ongeldig meldingsformaat.',415,'WEBHOOK_CONTENT_TYPE');
  const body=new URLSearchParams(await readTextBody(context.request,4096));const paymentId=body.get('id');
  if(!PAYMENT_PATTERN.test(String(paymentId)))throw httpError('Ongeldig betalingskenmerk.',400,'PAYMENT_ID_INVALID');
  await reconcilePayment(context.env.DB,context.env,paymentId);return json({ok:true});
}catch(error){return errorResponse(error);}}
