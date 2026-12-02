import {demoErrorResponse, demoJson, demoSessionResponse, requireDemoSession} from '../../_gateway.js';

export async function onRequestGet(context) {
  try { return demoSessionResponse(await requireDemoSession(context)); }
  catch (error) { return demoErrorResponse(error); }
}
export function onRequest() { return demoJson({ok: false, error: 'Method not allowed.'}, 405, {Allow: 'GET'}); }
