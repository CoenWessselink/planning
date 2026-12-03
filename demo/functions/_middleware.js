import {demoOrigins,isDemoSector} from './_demo_core.js';
import {demoErrorResponse, demoJson, requireDemoSession, secureDemoResponse} from './_gateway.js';

const PUBLIC_ASSETS = new Set(['/start/', '/js/demo/start.js', '/js/demo/config.js', '/css/demo.css', '/assets/cws-mark.svg']);
const DEMO_API = new Set(['/api/demo/exchange', '/api/demo/session', '/api/demo/sector']);

export async function onRequest(context) {
  const url = new URL(context.request.url);
  const read = ['GET', 'HEAD'].includes(context.request.method);
  try {
    // No production endpoint exists on the demo host. Unknown API calls must
    // never fall through to a static SPA page or another deployment.
    if (url.pathname === '/api' || url.pathname.startsWith('/api/')) {
      if (!DEMO_API.has(url.pathname)) return demoJson({ok: false, error: 'Deze functie is niet beschikbaar in de demo.', code: 'DEMO_API_UNAVAILABLE'}, 404);
      return secureDemoResponse(await context.next());
    }
    if (url.pathname === '/start' && read) {
      const destination=new URL('/start/',url.origin);
      if(isDemoSector(url.searchParams.get('sector')))destination.searchParams.set('sector',url.searchParams.get('sector'));
      if(['nl','en','de'].includes(url.searchParams.get('lang')))destination.searchParams.set('lang',url.searchParams.get('lang'));
      return secureDemoResponse(Response.redirect(destination.href,308));
    }
    if (PUBLIC_ASSETS.has(url.pathname)) {
      if (!read) return demoJson({ok: false, error: 'Method not allowed.'}, 405, {Allow: 'GET,HEAD'});
      return secureDemoResponse(await context.next());
    }
    if (!read) return demoJson({ok: false, error: 'Method not allowed.'}, 405, {Allow: 'GET,HEAD'});
    try { await requireDemoSession(context); }
    catch (error) {
      if (error?.code !== 'DEMO_SESSION_REQUIRED') throw error;
      const {issuer} = demoOrigins(context.env);
      // One fixed destination. Only catalogue/locale hints survive; arbitrary
      // URLs, personal data and a user-supplied return destination never do.
      const destination=new URL('/demo/aanvragen/?reason=session',issuer);
      if(isDemoSector(url.searchParams.get('sector')))destination.searchParams.set('sector',url.searchParams.get('sector'));
      if(['nl','en','de'].includes(url.searchParams.get('lang')))destination.searchParams.set('lang',url.searchParams.get('lang'));
      return secureDemoResponse(Response.redirect(destination.href, 303));
    }
    return secureDemoResponse(await context.next());
  } catch (error) { return demoErrorResponse(error); }
}
