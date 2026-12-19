import { applySecurityHeaders } from "./api/_shared.js";
import { canonicalWebsiteRedirect } from "./_website-routing.js";

export async function onRequest(context) {
  try {
    const redirect = canonicalWebsiteRedirect(context.request, context.env);
    if (redirect) return applySecurityHeaders(redirect);
    const url=new URL(context.request.url);
    if(context.request.method==='GET' && url.pathname==='/api/revision-deliveries' && url.searchParams.has('id')
      && !url.searchParams.has('format') && /text\/html/i.test(context.request.headers.get('Accept')||'')){
      const reader=new URL('/revisie/',url.origin);
      reader.searchParams.set('id',url.searchParams.get('id'));
      const lang=url.searchParams.get('lang');
      if(['nl','en','de'].includes(lang))reader.searchParams.set('lang',lang);
      return applySecurityHeaders(new Response(null,{status:302,headers:{Location:reader.href,'Cache-Control':'no-store',Vary:'Accept'}}));
    }
    const response=applySecurityHeaders(await context.next());
    // Permit only a credentialed, bodyless status check on the login document.
    // Keep every other public page and the application on the self-only CSP.
    if (context.request.method==='GET' && response.ok &&
        ['https://www.cws-planning.com','https://www.cws-planning.nl'].includes(url.origin) &&
        /^\/(?:en\/|de\/)?inloggen(?:\/index\.html)?\/?$/.test(url.pathname) &&
        response.headers.get('Content-Type')?.includes('text/html')) {
      const csp=response.headers.get('Content-Security-Policy');
      response.headers.set('Content-Security-Policy', csp.replace("connect-src 'self';",
        "connect-src 'self' https://planning-cop.pages.dev/api/signin-status;"));
    }
    return response;
  } catch (error) {
    const response = new Response(JSON.stringify({ ok: false, error: "Onverwachte serverfout." }), {
      status: 500,
      headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" }
    });
    return applySecurityHeaders(response);
  }
}
