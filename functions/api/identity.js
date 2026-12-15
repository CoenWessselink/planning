import { errorResponse,json,optionsResponse } from './_shared.js';
import { requireCompanyContext,companyView,supportSessionView } from './_tenancy.js';
export async function onRequestGet(context) {
  try {
    const {db,identity,user,tenantId,company,isPlatformAdmin,supportSession}=await requireCompanyContext(context,{allowInactive:true});
    if(!supportSession)await db.prepare("UPDATE cws_memberships SET last_seen_at=? WHERE company_id=? AND lower(email)=lower(?) AND (last_seen_at IS NULL OR last_seen_at<?)").bind(new Date().toISOString(),tenantId,identity.email,new Date(Date.now()-300000).toISOString()).run();
    return json({ok:true,supportSession:supportSessionView(supportSession),present:true,email:user.email,displayName:user.display_name||user.email,role:user.role,departmentIds:user.departmentIds||[],accessScope:user.accessScope||'company',projectGrants:user.projectGrants||[],moduleIds:user.moduleIds||[],moduleRights:user.moduleRights||{},active:Boolean(Number(user.active)),source:identity.source,companyId:tenantId,company:companyView(company),isPlatformAdmin,version:'cws-company-identity-v3-projects'},200,{'X-CWS-Company':tenantId});
  }catch(e){return errorResponse(e);}
}
export function onRequestOptions(){return optionsResponse('GET,OPTIONS');}
export function onRequest(){return json({ok:false,error:'Method not allowed.'},405,{Allow:'GET,OPTIONS'});}
