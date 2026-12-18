import {requirePlatformContext,scopedDatabase} from './_tenancy.js';
import {assertSameOrigin,errorResponse,httpError,json,optionsResponse} from './_shared.js';
import {cleanString,readJsonBody} from './_validation.js';
import {readRecovery,applyRecovery} from './_recovery.js';

async function guard(context,input){
 const base=await requirePlatformContext(context);
 if(!input||input.purpose!=='planning-recovery')throw httpError('Bevestig het doel: uitsluitend bedrijfsplanning herstellen.',400,'PLATFORM_RECOVERY_PURPOSE_REQUIRED');
 const companyId=cleanString(input.companyId,{max:80,field:'Doelbedrijf',allowEmpty:false,pattern:/^[a-zA-Z0-9_-]+$/});
 const company=await base.db.prepare('SELECT * FROM cws_companies WHERE id=?').bind(companyId).first();
 if(!company)throw httpError('Doelbedrijf niet gevonden.',404,'COMPANY_NOT_FOUND');
 // This is the authenticated platform recovery capability, not a membership.
 // Only scoped app_state commits are restored. Membership/billing/file tables
 // have no restore statement in the shared recovery engine.
 const user={email:base.identity.email,display_name:base.identity.email,role:'admin',active:1,accessScope:'company',departmentIds:[],projectGrants:[],moduleIds:['*'],tenantId:companyId,companyName:company.name,platformRecovery:true};
 return {...base,rawDb:base.db,db:scopedDatabase(base.db,companyId),tenantId:companyId,company,user};
}
export async function onRequestGet(context){try{
 const q=new URL(context.request.url).searchParams;
 for(const key of q.keys())if(!['companyId','purpose','version'].includes(key)||q.getAll(key).length!==1)throw httpError('Gebruik één expliciet doelbedrijf en herstelversie.',400,'PLATFORM_RECOVERY_REQUEST_INVALID');
 return await readRecovery(await guard(context,{companyId:q.get('companyId'),purpose:q.get('purpose')}),context.request);
 }catch(error){return errorResponse(error);}}
export async function onRequestPost(context){try{
 assertSameOrigin(context.request,context.env||{});const body=await readJsonBody(context.request,16000);
 if(!body||typeof body!=='object'||Array.isArray(body)||Object.keys(body).some(key=>!['action','companyId','purpose','reason','version','baseVersion','exportId','confirm','reviewed'].includes(key)))throw httpError('Gebruik uitsluitend het expliciete planningherstelverzoek.',400,'PLATFORM_RECOVERY_REQUEST_INVALID');
 const scope=await guard(context,body),reason=cleanString(body.reason,{max:2000,field:'Herstelreden',allowEmpty:false});
 const authorityStatements=()=>{
  const id=crypto.randomUUID();return [scope.db.prepare(`INSERT INTO cws_project_authority_checks(id,allowed)
   SELECT ?,EXISTS(SELECT 1 FROM cws_companies WHERE id=? AND name=? AND status=? AND module_ids_json=?)`).bind(id,scope.tenantId,scope.company.name,scope.company.status,scope.company.module_ids_json),scope.db.prepare('DELETE FROM cws_project_authority_checks WHERE id=?').bind(id)];
 };
 return await applyRecovery(context,scope,body,{authorityStatements,auditMetadata:{authority:'platform-admin',purpose:'planning-recovery',companyId:scope.tenantId,reason}});
 }catch(error){return errorResponse(error);}}
export function onRequestOptions(context){return optionsResponse('GET,POST,OPTIONS',context.request);}
export function onRequest(){return json({ok:false},405,{Allow:'GET,POST,OPTIONS'});}
