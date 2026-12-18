import {requireCompanyContext} from './_tenancy.js';
import {requireModule} from './_module_scope.js';
import {assertSameOrigin,errorResponse} from './_shared.js';
import {readJsonBody} from './_validation.js';
import {readRecovery,applyRecovery} from './_recovery.js';
async function guard(context,write=false){
 const scope=await requireCompanyContext(context,{admin:true,requireExpectedCompany:write});
 requireModule(scope.user,'importexport');return scope;
}
export async function onRequestGet(context){try{return await readRecovery(await guard(context),context.request);}catch(error){return errorResponse(error);}}
export async function onRequestPost(context){try{assertSameOrigin(context.request,context.env);return await applyRecovery(context,await guard(context,true),await readJsonBody(context.request,16000));}catch(error){return errorResponse(error);}}
