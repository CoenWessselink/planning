import { requireCompanyContext } from '../_tenancy.js';
import { errorResponse, responseHeaders } from '../_shared.js';
import { httpError } from '../_validation.js';
import { invoiceNumber, invoicePdf } from '../_billing_pdf.js';
export async function onRequestGet(context){try{
  const scope=await requireCompanyContext(context,{admin:true,allowInactive:true});const id=Number(new URL(context.request.url).searchParams.get('id'));
  if(!Number.isSafeInteger(id)||id<1)throw httpError('Factuur niet gevonden.',404,'INVOICE_NOT_FOUND');
  const row=await scope.db.prepare('SELECT * FROM cws_billing_invoices WHERE id=? AND company_id=?').bind(id,scope.tenantId).first();
  if(!row)throw httpError('Factuur niet gevonden.',404,'INVOICE_NOT_FOUND');
  return new Response(invoicePdf(row),{headers:responseHeaders({'Content-Type':'application/pdf','Content-Disposition':`attachment; filename="${invoiceNumber(row)}.pdf"`})});
}catch(error){return errorResponse(error);}}
