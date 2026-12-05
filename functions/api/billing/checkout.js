import { requestLanguage } from '../_navigation.js';
import { readBillingBody, runtimeBilling, startCheckout } from '../_billing.js';
import { resumeCheckout } from '../_billing_resume.js';
import { claimDraft } from '../_checkout_draft.js';
import { requireCompanyContext } from '../_tenancy.js';
import { assertSameOrigin, errorResponse, json } from '../_shared.js';

export async function onRequestPost(context) {
  try {
    assertSameOrigin(context.request,context.env);
    const scope = await requireCompanyContext(context,{admin:true,allowInactive:true,requireExpectedCompany:true});
    const body = await readBillingBody(context.request);
    if (body.language === undefined) body.language = requestLanguage(context.request);
    if (body.resumeOrderId) return json(await resumeCheckout(scope,context.env,body));
    const runtime = runtimeBilling(context.env);
    const draft = runtime.ready && body.draftId !== undefined ? await claimDraft(scope,body.draftId,runtime.mode) : null;
    if (draft) body.idempotencyKey = draft.requestKey;
    const result = await startCheckout(scope,context.env,body);
    if (result.orderId && draft) {
      // Consuming autofill data cannot invalidate a successfully created provider payment.
      try {
        await scope.db.prepare('UPDATE cws_checkout_drafts SET sealed_billing=NULL,order_id=? WHERE lookup_hash=? AND company_id=?')
          .bind(result.orderId,draft.lookup,scope.tenantId).run();
      } catch {
        console.error('CHECKOUT_DRAFT_CLEANUP_FAILED');
      }
    }
    return json(result);
  } catch (error) {
    return errorResponse(error);
  }
}
