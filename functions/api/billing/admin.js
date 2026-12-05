import { retryInvoiceMail } from './email.js';
import { orderView, parseJson, readBillingBody, runtimeBilling } from '../_billing.js';
import { billingOverview, cancelSubscription, reconcileCompany } from '../_billing_lifecycle.js';
import { requirePlatformContext } from '../_tenancy.js';
import { assertSameOrigin, errorResponse, json, responseHeaders } from '../_shared.js';
import { httpError } from '../_validation.js';
import { invoiceNumber, invoicePdf } from '../_billing_pdf.js';
import { contractResponse } from './contract.js';
async function companyScope(context,companyId){const base=await requirePlatformContext(context);const company=await base.db.prepare('SELECT * FROM cws_companies WHERE id=?').bind(String(companyId||'')).first();if(!company)throw httpError('Bedrijf niet gevonden.',404,'COMPANY_NOT_FOUND');return{...base,tenantId:company.id,company};}
function adminOrderView(order,companyId){return{...order,contractDownloadUrl:order.contractDownloadUrl?`/api/billing/admin?companyId=${encodeURIComponent(companyId)}&contractOrderId=${encodeURIComponent(order.id)}`:null};}
export async function onRequestGet(context){try{
  const url=new URL(context.request.url),companyId=url.searchParams.get('companyId');
  if(companyId){
    const scope=await companyScope(context,companyId),invoiceId=url.searchParams.get('invoiceId'),contractOrderId=url.searchParams.get('contractOrderId');
    if(contractOrderId)return await contractResponse(scope,contractOrderId,url.searchParams.get('format'));
    if(invoiceId){
      const id=Number(invoiceId);if(!Number.isSafeInteger(id)||id<1)throw httpError('Factuur niet gevonden.',404,'INVOICE_NOT_FOUND');
      const row=await scope.db.prepare('SELECT * FROM cws_billing_invoices WHERE id=? AND company_id=?').bind(id,scope.tenantId).first();
      if(!row)throw httpError('Factuur niet gevonden.',404,'INVOICE_NOT_FOUND');
      return new Response(invoicePdf(row),{headers:responseHeaders({'Content-Type':'application/pdf','Content-Disposition':`attachment; filename="${invoiceNumber(row)}.pdf"`})});
    }
    const result=await billingOverview(scope,context.env);
    result.invoices=result.invoices.map(i=>({...i,downloadUrl:`/api/billing/admin?companyId=${encodeURIComponent(scope.tenantId)}&invoiceId=${i.id}`}));
    result.orders=result.orders.map(order=>adminOrderView(order,scope.tenantId));
    return json(result);
  }
  const {db}=await requirePlatformContext(context);
  const rows=(await db.prepare('SELECT o.*,c.name AS company_name FROM cws_billing_orders o JOIN cws_companies c ON c.id=o.company_id ORDER BY o.created_at DESC,o.id DESC LIMIT 200').all()).results||[];
  const subs=(await db.prepare('SELECT s.*,c.name AS company_name FROM cws_billing_subscriptions s JOIN cws_companies c ON c.id=s.company_id ORDER BY s.updated_at DESC LIMIT 200').all()).results||[];
  return json({ok:true,mode:runtimeBilling(context.env).mode,orders:rows.map(r=>({...adminOrderView(orderView(r),r.company_id),companyId:r.company_id,companyName:r.company_name})),subscriptions:subs.map(s=>({id:s.id,companyId:s.company_id,companyName:s.company_name,status:s.status,mode:s.mode,plan:parseJson(s.plan_snapshot_json),accessUntil:s.access_until,nextPaymentDate:s.next_payment_date,canceledAt:s.canceled_at})),limit:200});
}catch(error){return errorResponse(error);}}
export async function onRequestPost(context){try{assertSameOrigin(context.request,context.env);const body=await readBillingBody(context.request),scope=await companyScope(context,body.companyId);if(body.action==='retry-invoice-email')return json(await retryInvoiceMail(scope,context.env,body));if(body.action==='reconcile')return json(await reconcileCompany(scope,context.env,body));if(body.action==='cancel')return json(await cancelSubscription(scope,context.env,body));throw httpError('Onbekende betaalbeheeractie.',400,'BILLING_ACTION_INVALID');}catch(error){return errorResponse(error);}}
