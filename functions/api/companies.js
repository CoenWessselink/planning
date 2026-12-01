import { assertSameOrigin,errorResponse,httpError,json,optionsResponse } from './_shared.js';
import { readJsonBody } from './_validation.js';
import { identityContext,listMemberships,selectedCompanyId,companyView,companyCookie,provisionCompany } from './_tenancy.js';
export async function onRequestGet(context) {
  try {
    const {db,identity,isPlatformAdmin}=await identityContext(context);
    const rows=await listMemberships(db,identity.email,context.env||{});
    const selected=selectedCompanyId(context.request),current=rows.find(x=>x.id===selected)||(!selected?rows[0]:null);
    return json({ok:true,companies:rows.map(row=>({...companyView(row),role:row.role})),selectedCompanyId:current?.id||null,isPlatformAdmin,user:{email:identity.email},signupEnabled:String(context.env?.CWS_SIGNUP_ENABLED)==='true'});
  }catch(e){return errorResponse(e);}
}
export async function onRequestPost(context) {
  try {
    assertSameOrigin(context.request,context.env||{});
    const {db,identity,isPlatformAdmin}=await identityContext(context);
    const body=await readJsonBody(context.request,16000);
    if(body.action==='select') {
      const rows=await listMemberships(db,identity.email,context.env||{}),company=rows.find(x=>x.id===String(body.companyId||''));
      if(!company)throw httpError('Geen toegang tot deze bedrijfsomgeving.',403,'COMPANY_FORBIDDEN');
      return json({ok:true,company:companyView(company),selectedCompanyId:company.id},200,{'Set-Cookie':companyCookie(company.id,context.request),'X-CWS-Company':company.id});
    }
    if(body.action==='create') {
      if(!isPlatformAdmin&&String(context.env?.CWS_SIGNUP_ENABLED)!=='true')throw httpError('Aanmelden is momenteel alleen op uitnodiging mogelijk.',403,'SIGNUP_DISABLED');
      const count=await db.prepare("SELECT COUNT(*) AS n FROM cws_memberships WHERE lower(email)=lower(?) AND role='admin'").bind(identity.email).first();
      if(!isPlatformAdmin&&Number(count?.n||0)>=5)throw httpError('Neem contact op om meer bedrijfsomgevingen toe te voegen.',429,'COMPANY_LIMIT_REACHED');
      const company=await provisionCompany(db,{name:body.name,ownerEmail:identity.email,ownerName:body.displayName,contactEmail:body.contactEmail,status:'pending'});
      return json({ok:true,company:companyView(company),selectedCompanyId:company.id},201,{'Set-Cookie':companyCookie(company.id,context.request),'X-CWS-Company':company.id});
    }
    throw httpError('Onbekende bedrijfshandeling.',400,'ACTION_INVALID');
  }catch(e){return errorResponse(e);}
}
export function onRequestOptions(){return optionsResponse('GET,POST,OPTIONS');}
export function onRequest(){return json({ok:false,error:'Method not allowed.'},405,{Allow:'GET,POST,OPTIONS'});}
