import { requestLanguage } from '../_navigation.js';
import { readBillingBody, startCheckout } from '../_billing.js';
import { resumeCheckout } from '../_billing_resume.js';
import { requireCompanyContext } from '../_tenancy.js';
import { assertSameOrigin, errorResponse, json } from '../_shared.js';
export async function onRequestPost(context){try{assertSameOrigin(context.request,context.env);const scope=await requireCompanyContext(context,{admin:true,allowInactive:true,requireExpectedCompany:true});const body=await readBillingBody(context.request);if(body.language===undefined)body.language=requestLanguage(context.request);return json(await (body.resumeOrderId?resumeCheckout(scope,context.env,body):startCheckout(scope,context.env,body)));}catch(error){return errorResponse(error);}}
