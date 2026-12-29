import { changePlan, changeTrial, moduleOverview, reconcileModuleChange } from '../_billing_modules.js';
import { requireCompanyContext } from '../_tenancy.js';
import { assertSameOrigin, errorResponse, httpError, json, optionsResponse } from '../_shared.js';
import { readJsonBody } from '../_validation.js';
import { runtimeBilling } from '../_billing.js';

async function handle(context,write){
  try{
    if(write)assertSameOrigin(context.request,context.env);
    const scope=await requireCompanyContext(context,{admin:true,requireExpectedCompany:true});
    const {db,tenantId}=scope;
    if(write){
      const body=await readJsonBody(context.request,2048);
      if(body.action==='trial'||body.action==='endTrial')await changeTrial(scope,body);
      else if(body.action==='change')await changePlan(scope,context.env,body);
      else if(body.action==='reconcile'){
        const sub=await db.prepare("SELECT * FROM cws_billing_subscriptions WHERE company_id=? AND mode=? AND status='active' AND canceled_at IS NULL")
          .bind(tenantId,runtimeBilling(context.env).mode).first();
        if(sub)await reconcileModuleChange(db,context.env,sub);
      }else throw httpError('Onbekende modulekeuze.',400,'MODULE_ACTION_INVALID');
    }
    return json(await moduleOverview(scope,context.env),200,{'X-CWS-Company':tenantId});
  }catch(error){return errorResponse(error);}
}
export const onRequestGet=context=>handle(context,false);
export const onRequestPost=context=>handle(context,true);
export const onRequestOptions=()=>optionsResponse('GET,POST,OPTIONS');
