import {authenticateRequest} from './_auth.js';
import {responseHeaders} from './_shared.js';

// This protected endpoint reveals only whether Access authenticated a user.
// It never selects a tenant, reads an invitation, creates a cookie or accepts
// a URL. Every subsequent document and API still enforces its own permissions.
export async function onRequestGet({request,env}) {
  const url = new URL(request.url), origin = request.headers.get('Origin');
  const deny = () => new Response(null,{status:403,headers:responseHeaders({Vary:'Origin'})});
  if (url.origin!=='https://planning-cop.pages.dev' || url.origin!==env.CWS_APP_URL ||
      url.search || !['https://www.cws-planning.com','https://www.cws-planning.nl'].includes(origin)) return deny();
  try {
    const identity = await authenticateRequest(request,env);
    if (identity.source!=='cloudflare-access-jwt' || identity.claims.exp<=Date.now()/1000+5) return deny();
  } catch { return deny(); }
  return new Response(null,{status:204,headers:responseHeaders({
    'Access-Control-Allow-Origin':origin, 'Access-Control-Allow-Credentials':'true', Vary:'Origin'
  })});
}
export function onRequest() { return new Response(null,{status:405,headers:responseHeaders({Allow:'GET'})}); }
