import { errorResponse,json,optionsResponse } from './_shared.js';
import { requireCompanyContext,companyView } from './_tenancy.js';
export async function onRequestGet(context) {
  try {
    const {identity,user,tenantId,company,isPlatformAdmin}=await requireCompanyContext(context,{allowInactive:true});
    return json({ok:true,present:true,email:user.email,displayName:user.display_name||user.email,role:user.role,departmentIds:user.departmentIds||[],active:Boolean(Number(user.active)),source:identity.source,companyId:tenantId,company:companyView(company),isPlatformAdmin,version:'cws-company-identity-v2'},200,{'X-CWS-Company':tenantId});
  }catch(e){return errorResponse(e);}
}
export function onRequestOptions(){return optionsResponse('GET,OPTIONS');}
export function onRequest(){return json({ok:false,error:'Method not allowed.'},405,{Allow:'GET,OPTIONS'});}
