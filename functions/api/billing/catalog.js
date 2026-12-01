import { catalog } from '../_billing.js';
import { errorResponse, json } from '../_shared.js';
export async function onRequestGet(context){try{return json(await catalog(context.env.DB,context.env));}catch(error){return errorResponse(error);}}
