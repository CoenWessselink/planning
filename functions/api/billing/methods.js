import { requestLanguage } from '../_navigation.js';
import { paymentMethods } from '../_billing.js';
import { errorResponse, json } from '../_shared.js';
export async function onRequestGet(context){try{const u=new URL(context.request.url);return json(await paymentMethods(context.env.DB,context.env,u.searchParams.get('planId'),u.searchParams.get('country')||'NL',requestLanguage(context.request)));}catch(error){return errorResponse(error);}}
