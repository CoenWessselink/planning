import { normalizeBillingAddress, parseJson, readBillingBody, eventStatement } from '../_billing.js';
import { requireCompanyContext } from '../_tenancy.js';
import { assertSameOrigin, errorResponse, httpError, json } from '../_shared.js';

export async function onRequestGet(context){
  try{
    const scope=await requireCompanyContext(context,{admin:true,allowInactive:true});
    const profile=await scope.db.prepare('SELECT billing_json,updated_at FROM cws_billing_profiles WHERE company_id=?').bind(scope.tenantId).first();
    const recent=profile?null:await scope.db.prepare('SELECT billing_json FROM cws_billing_orders WHERE company_id=? ORDER BY created_at DESC LIMIT 1').bind(scope.tenantId).first();
    const settings=parseJson(scope.company.settings_json);
    const billing=profile||recent?parseJson((profile||recent).billing_json):{name:scope.company.name,email:settings.invoiceEmail||settings.billingEmail||scope.identity.email,addressLine:settings.address||'',postalCode:settings.postalCode||'',city:settings.city||'',country:settings.country||'NL',vatId:settings.vatNumber||settings.vatId||'',registrationId:settings.registrationNumber||settings.registrationId||''};
    return json({ok:true,billing,updatedAt:profile?.updated_at||null});
  }catch(error){return errorResponse(error);}
}
export async function onRequestPut(context){
  try{
    assertSameOrigin(context.request,context.env);
    const scope=await requireCompanyContext(context,{admin:true,allowInactive:true,requireExpectedCompany:true});
    const billing=normalizeBillingAddress((await readBillingBody(context.request)).billing,{accountEmail:scope.identity.email});
    const previous=await scope.db.prepare('SELECT billing_json FROM cws_billing_profiles WHERE company_id=?').bind(scope.tenantId).first();
    const value=JSON.stringify(billing),updatedAt=new Date().toISOString();
    await scope.db.batch([
      scope.db.prepare(`INSERT INTO cws_billing_profiles(company_id,billing_json,updated_by,updated_at) VALUES(?,?,?,?) ON CONFLICT(company_id) DO UPDATE SET billing_json=excluded.billing_json,updated_by=excluded.updated_by,updated_at=excluded.updated_at`).bind(scope.tenantId,value,scope.identity.email,updatedAt),
      // Only future renewal snapshots change. Existing orders and issued
      // invoices retain their originally accepted customer details.
      scope.db.prepare("UPDATE cws_billing_subscriptions SET billing_json=?,updated_at=? WHERE company_id=? AND canceled_at IS NULL").bind(value,updatedAt,scope.tenantId),
      eventStatement(scope.db,scope.tenantId,null,'billing_profile_updated',{by:scope.identity.email,changedFields:Object.keys(billing).filter(k=>parseJson(previous?.billing_json)[k]!==billing[k])})
    ]);
    return json({ok:true,billing,updatedAt});
  }catch(error){
    if(String(error?.message).includes('CWS_SUBSCRIPTION_BILLING_COUNTRY_REVIEW')){
      return errorResponse(httpError('Voor een buitenlands factuuradres is een offerte op maat nodig.',400,'BILLING_COUNTRY_REVIEW_REQUIRED'));
    }
    return errorResponse(error);
  }
}
