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
    return applySecurityHeaders(await context.next());
  } catch (error) {
    const response = new Response(JSON.stringify({ ok: false, error: "Onverwachte serverfout." }), {
      status: 500,
      headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" }
    });
    return applySecurityHeaders(response);
  }
}
