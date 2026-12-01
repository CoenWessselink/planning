import { cancelSubscription } from '../_billing_lifecycle.js';
import { readBillingBody } from '../_billing.js';
import { requireCompanyContext } from '../_tenancy.js';
import { assertSameOrigin, errorResponse, json } from '../_shared.js';
export async function onRequestPost(context){try{assertSameOrigin(context.request,context.env);const scope=await requireCompanyContext(context,{admin:true,allowInactive:true,requireExpectedCompany:true});return json(await cancelSubscription(scope,context.env,await readBillingBody(context.request)));}catch(error){return errorResponse(error);}}
