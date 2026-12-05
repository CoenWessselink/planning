import { dispatchInvoiceMail } from '../_billing_email.js';
import { readBillingBody, runtimeBilling } from '../_billing.js';
import { requireCompanyContext } from '../_tenancy.js';
import { assertSameOrigin, errorResponse, json } from '../_shared.js';
import { httpError } from '../_validation.js';

export async function retryInvoiceMail(scope, env, body) {
  const invoiceId = Number(body.invoiceId);
  if (!Number.isSafeInteger(invoiceId) || invoiceId < 1) throw httpError('Factuur niet gevonden.',404,'INVOICE_NOT_FOUND');
  const row = await scope.db.prepare(`SELECT i.mode,m.status FROM cws_billing_invoices i
    LEFT JOIN cws_billing_invoice_mail m ON m.invoice_id=i.id AND m.company_id=i.company_id
    WHERE i.id=? AND i.company_id=?`).bind(invoiceId,scope.tenantId).first();
  if (!row) throw httpError('Factuur niet gevonden.',404,'INVOICE_NOT_FOUND');
  if (!row.status) throw httpError('Deze eerdere factuur is niet ingepland voor e-mail. Download de PDF.',409,'INVOICE_MAIL_NOT_SCHEDULED');
  if (row.mode !== runtimeBilling(env).mode) throw httpError('De betaalmodus van deze factuur is niet actief.',409,'BILLING_MODE_MISMATCH');
  if (row.status === 'sent' || row.status === 'sending') throw httpError('Deze mail is al aangeboden of de verzendstatus moet eerst worden gecontroleerd.',409,'INVOICE_MAIL_ALREADY_CLAIMED');
  const result = await dispatchInvoiceMail(scope.db,env,{invoiceId,companyId:scope.tenantId,mode:row.mode,force:true});
  return {ok:true,email:{status:result.status,providerAccepted:result.status === 'sent',deliveryConfirmed:false}};
}

export async function onRequestPost(context) {
  try {
    assertSameOrigin(context.request,context.env);
    const scope = await requireCompanyContext(context,{admin:true,allowInactive:true,requireExpectedCompany:true});
    return json(await retryInvoiceMail(scope,context.env,await readBillingBody(context.request)));
  } catch (error) { return errorResponse(error); }
}
