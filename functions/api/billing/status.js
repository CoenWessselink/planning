import { orderStatus } from '../_billing_lifecycle.js';
import { requireCompanyContext } from '../_tenancy.js';
import { errorResponse, json } from '../_shared.js';
export async function onRequestGet(context){try{const scope=await requireCompanyContext(context,{admin:true,allowInactive:true});return json(await orderStatus(scope,context.env,new URL(context.request.url).searchParams.get('orderId')));}catch(error){return errorResponse(error);}}
