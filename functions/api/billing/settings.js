import { readBillingBody, saveSettings, settingsView } from '../_billing.js';
import { requirePlatformContext } from '../_tenancy.js';
import { assertSameOrigin, errorResponse, json } from '../_shared.js';
export async function onRequestGet(context){try{const {db}=await requirePlatformContext(context);return json(await settingsView(db,context.env));}catch(error){return errorResponse(error);}}
export async function onRequestPut(context){try{assertSameOrigin(context.request,context.env);const {db,identity}=await requirePlatformContext(context);await saveSettings(db,identity,await readBillingBody(context.request));return json(await settingsView(db,context.env));}catch(error){return errorResponse(error);}}
