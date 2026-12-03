import {demoOrigins,isDemoSector} from './_demo_core.js';
import {demoErrorResponse, demoJson, requireDemoSession, secureDemoResponse} from './_gateway.js';

const PUBLIC_ASSETS = new Set(['/start/', '/js/demo/start.js', '/js/demo/config.js', '/js/core/locale.js', '/js/demo/locale.js', '/css/demo.css', '/assets/cws-mark.svg']);
const DEMO_API = new Set(['/api/demo/exchange', '/api/demo/session', '/api/demo/sector']);

export async function onRequest(context) {
  const url = new URL(context.request.url);
  const read = ['GET', 'HEAD'].includes(context.request.method);
  const candidate=url.searchParams.get('lang') || /(?:^|;\s*)cws_language=(nl|de|en)(?:;|$)/.exec(context.request.headers.get('Cookie')||'')?.[1];
  const language=['nl','de','en'].includes(candidate)?candidate:null;
  const hinted=value=>{
    const target=new URL(value);
    if(isDemoSector(url.searchParams.get('sector')))target.searchParams.set('sector',url.searchParams.get('sector'));
    if(language)target.searchParams.set('lang',language);
    return target.href;
  };
  try {
    // No production endpoint exists on the demo host. Unknown API calls must
    // never fall through to a static SPA page or another deployment.
    if (url.pathname === '/api' || url.pathname.startsWith('/api/')) {
      if (!DEMO_API.has(url.pathname)) return demoJson({ok: false, error: 'Deze functie is niet beschikbaar in de demo.', code: 'DEMO_API_UNAVAILABLE'}, 404);
      return secureDemoResponse(await context.next());
    }
    if (url.pathname === '/start' && read) return secureDemoResponse(Response.redirect(hinted(url.origin + '/start/'), 308));
    if (PUBLIC_ASSETS.has(url.pathname)) {
      if (!read) return demoJson({ok: false, error: 'Method not allowed.'}, 405, {Allow: 'GET,HEAD'});
      return secureDemoResponse(await context.next());
    }
    if (!read) return demoJson({ok: false, error: 'Method not allowed.'}, 405, {Allow: 'GET,HEAD'});
    try { await requireDemoSession(context); }
    catch (error) {
      if (error?.code !== 'DEMO_SESSION_REQUIRED') throw error;
      const {issuer} = demoOrigins(context.env);
      // Only catalogue/locale hints survive. A visitor-provided redirect, token
      // or personal value can never enter this fixed public destination.
      return secureDemoResponse(Response.redirect(hinted(issuer + '/demo/aanvragen/?reason=session'), 303));
    }
    return secureDemoResponse(await context.next());
  } catch (error) { return demoErrorResponse(error); }
}
