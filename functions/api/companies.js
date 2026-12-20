import { assertSameOrigin,errorResponse,httpError,json,optionsResponse } from './_shared.js';
import { cleanString,readJsonBody } from './_validation.js';
import { identityContext,listMemberships,selectedCompanyId,companyView,companyCookie,provisionCompany,supportSessionView,visibleSupportSessions } from './_tenancy.js';
import { language,requestLanguage } from './_navigation.js';
import { deliverCompanyWelcome } from './_welcome.js';
export async function onRequestGet(context) {
  try {
    const {db,identity,isPlatformAdmin,supportSession}=await identityContext(context);
    if(supportSession){const row=await db.prepare('SELECT * FROM cws_companies WHERE id=?').bind(supportSession.company_id).first();row.access_scope=supportSession.target.accessScope;return json({ok:true,companies:[{...companyView(row),role:'viewer'}],selectedCompanyId:row.id,isPlatformAdmin:false,user:{email:identity.email},signupEnabled:false,supportSession:supportSessionView(supportSession)});}
    const rows=await listMemberships(db,identity.email,context.env||{});
    const selected=selectedCompanyId(context.request),current=rows.find(x=>x.id===selected)||(!selected&&rows.length===1?rows[0]:null);
    const activeSupportSessions=current?await visibleSupportSessions(db,current.id,identity.email,current.role==='admin'&&current.access_scope!=='projects'):[];
    return json({ok:true,companies:rows.map(row=>({...companyView(row),role:row.role})),selectedCompanyId:current?.id||null,isPlatformAdmin,user:{email:identity.email},activeSupportSessions,signupEnabled:String(context.env?.CWS_SIGNUP_ENABLED)==='true'});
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
      if(body.startTrial!==undefined && typeof body.startTrial!=='boolean')throw httpError('Ongeldige proefkeuze.',400,'TRIAL_INVALID');
      if(body.startTrial && !body.requestId)throw httpError('Een aanvraagkenmerk is vereist.',400,'REQUEST_ID_REQUIRED');
      const requestId=body.requestId===undefined?null:cleanString(body.requestId,{max:36,field:'Aanvraag',allowEmpty:false,pattern:/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i});
      const retry=requestId?await db.prepare("SELECT c.name FROM cws_companies c JOIN cws_memberships m ON m.company_id=c.id WHERE c.id=? AND lower(m.email)=lower(?) AND m.role='admin' AND m.active=1").bind('co_'+requestId.replace(/-/g,''),identity.email).first():null;
      if(retry&&retry.name!==String(body.name||'').trim())throw httpError('Deze aanvraag is al voor een andere bedrijfsnaam gebruikt.',409,'COMPANY_REQUEST_CONFLICT');
      const count=await db.prepare("SELECT COUNT(*) AS n FROM cws_memberships WHERE lower(email)=lower(?) AND role='admin'").bind(identity.email).first();
      if(!isPlatformAdmin&&!retry&&Number(count?.n||0)>=5)throw httpError('Neem contact op om meer bedrijfsomgevingen toe te voegen.',429,'COMPANY_LIMIT_REACHED');
      const company=await provisionCompany(db,{...(requestId?{id:'co_'+requestId.replace(/-/g,'')}:{}),name:body.name,ownerEmail:identity.email,ownerName:body.displayName,contactEmail:body.contactEmail,status:body.startTrial?'active':'pending',startTrial:body.startTrial===true,maxAdminCompanies:isPlatformAdmin?null:5,welcomeLanguage:language(body.language,requestLanguage(context.request)),starterDemo:body.starterDemo===undefined?true:body.starterDemo,starterLanguage:language(body.language,requestLanguage(context.request)),starterSector:body.starterSector??null});
      const welcomeEmail=await deliverCompanyWelcome(db,context.env||{},company.id,identity.email,context.request);
      return json({ok:true,company:companyView(company),selectedCompanyId:company.id,welcomeEmail},201,{'Set-Cookie':companyCookie(company.id,context.request),'X-CWS-Company':company.id});
    }
    throw httpError('Onbekende bedrijfshandeling.',400,'ACTION_INVALID');
  }catch(e){return errorResponse(e);}
}
export function onRequestOptions(){return optionsResponse('GET,POST,OPTIONS');}
export function onRequest(){return json({ok:false,error:'Method not allowed.'},405,{Allow:'GET,POST,OPTIONS'});}
