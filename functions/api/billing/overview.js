import { billingOverview } from '../_billing_lifecycle.js';
import { catalog } from '../_billing.js';
import { requireCompanyContext } from '../_tenancy.js';
import { errorResponse, json } from '../_shared.js';
export async function onRequestGet(context){try{const scope=await requireCompanyContext(context,{admin:true,allowInactive:true});return json({...await billingOverview(scope,context.env),checkoutAvailable:(await catalog(scope.db,context.env)).checkoutAvailable});}catch(error){return errorResponse(error);}}
