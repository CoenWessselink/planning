import { applySecurityHeaders } from "./api/_shared.js";
import { canonicalWebsiteRedirect } from "./_website-routing.js";

export async function onRequest(context) {
  try {
    const bookmark=legacyBookmark(context.request,context.env);
    if(bookmark)return bookmark;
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
    // Account routes and the application retain their self-only CSP.
    if (context.request.method==='GET' && response.ok &&
        ['https://www.cws-planning.com','https://www.cws-planning.nl'].includes(url.origin) &&
        /^\/(?:en\/|de\/)?inloggen(?:\/index\.html)?\/?$/.test(url.pathname) &&
        response.headers.get('Content-Type')?.includes('text/html')) {
      const csp=response.headers.get('Content-Security-Policy');
      response.headers.set('Content-Security-Policy', csp.replace("connect-src 'self';",
        "connect-src 'self' https://planning-cop.pages.dev/api/signin-status;"));
    }
    // The consent-gated Google tag belongs only to public marketing documents.
    // Do not widen the application, account, checkout, API or preview policies.
    const marketingPath=url.pathname.replace(/^\/(?:de|en)(?=\/|$)/,'')||'/';
    if(['GET','HEAD'].includes(context.request.method)&&response.ok&&
       url.origin==='https://www.cws-planning.com'&&context.env.CWS_PUBLIC_URL===url.origin&&
       (['/','/index.html'].includes(marketingPath)||/^\/(?:functies|voor-wie|demo|tarieven|contact|veelgestelde-vragen|privacy)(?:\/|$)/.test(marketingPath))&&
       !/^\/demo\/aanvragen(?:\/|$)/.test(marketingPath)&&response.headers.get('Content-Type')?.includes('text/html')){
      const csp=response.headers.get('Content-Security-Policy');
      response.headers.set('Content-Security-Policy',csp
        .replace("script-src 'self'", "script-src 'self' https://www.googletagmanager.com")
        .replace("img-src 'self'", "img-src 'self' https://*.google-analytics.com")
        .replace("connect-src 'self';", "connect-src 'self' https://*.google-analytics.com https://*.analytics.google.com https://www.googletagmanager.com;"));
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
// Isolated bridge for links from old emails, bookmarks and printed QR codes.
// No request values, external scripts, tracking, cookies or application APIs.
const loginOrigin='https://www.cws-planning.com';
const publicHosts=new Set(['www.cws-planning.com','cws-planning.com','www.cws-planning.nl','cws-planning.nl','cws-planning.pages.dev']);
const legacyDoc=/^\/(?:inloggen\/oud\/)?(?:(?:nl|en|de)\/)?(?:(?:app|beheer|uitnodiging|revisie|planning-delen|ketenplanning|materiaalplanning|login|gantt|inloggen|betalen(?:\/status)?)(?:\/index\.html)?\/?|(?:index\.html\/?)?)$/;

export function legacyBookmark(request,env){
  const u=new URL(request.url);
  if(!['GET','HEAD'].includes(request.method)||env?.CWS_PUBLIC_URL!==loginOrigin||
    !publicHosts.has(u.hostname)||u.port||u.username||u.password||!legacyDoc.test(u.pathname))return null;
  const old=u.pathname.startsWith('/inloggen/oud/');
  const path=u.pathname.replace(/^\/inloggen\/oud\//,'/').replace(/^\/(nl|en|de)\//,'/').replace(/\/index\.html\/?$/,'/').replace(/\/$/,'');
  if(!old){
    // Leave the marketing site, normal checkout and the single-use
    // account callback alone. Only explicit app links use the homepage.
    // Unprefixed app documents use the static redirects on the website.
    // Only the language routes below already invoke this middleware.
    if(path&&!/^\/(?:de|en)\//.test(u.pathname))return null;
    if(!path&&!['app','projectId','qrCompany'].some(key=>u.searchParams.has(key)))return null;
    if(path.startsWith('/betalen')||path==='/inloggen')return null;
  }
  const headers={'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer',
    'X-Content-Type-Options':'nosniff','X-Robots-Tag':'noindex, nofollow'};
  if(u.protocol!=='https:')return new Response(null,{status:302,headers:{...headers,Location:loginOrigin+u.pathname+u.search}});
  const nonce=crypto.randomUUID().replaceAll('-','');
  // Join both the query and the caller's fragment here. A Location header
  // with a new fragment would otherwise discard the old, client-side one.
  const body=`<!doctype html><html lang="nl"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>CWS Planning</title><body><a id="open" href="https://www.cws-planning.com/inloggen/">Inloggen bij CWS Planning</a>
<script nonce="${nonce}">
const link=document.getElementById('open'),dest=new URL(link.href);
const raw=location.pathname.replace(/^\\/inloggen\\/oud\\//,'/');
const lang=raw.match(/^\\/(de|en|nl)\\//)?.[1];
const path=raw.replace(/^\\/(de|en|nl)\\//,'/').replace(/\\/index\\.html\\/?$/,'/').replace(/\\/$/,'')||'/app';
const query=new URLSearchParams(location.search);
const locale=query.get('lang')||lang;
if(locale==='en'||locale==='de')dest.pathname='/'+locale+'/inloggen/';
const login=path==='/inloggen'||path==='/login';
if(login&&/^#cws-(?:invite|open|order)[?]/.test(location.hash)){
  dest.hash=location.hash;
}else{
  const plan=query.get('plan');
  let next=path+'/'+location.search;
  if(path==='/gantt'){
    query.set('app','gantt');next='/app/?'+query;
  }else if(login){
    next=query.has('next')?(query.getAll('next').length===1?query.get('next'):''):
      (plan&&/^[a-z0-9][a-z0-9-]{1,63}$/.test(plan)?'/beheer/?'+new URLSearchParams({start:'1',plan}):'/app/'+location.search);
  }
  if(location.hash)next=next.split('#')[0]+location.hash;
  dest.hash='cws-open?'+new URLSearchParams({next});
}
link.href=dest.href;location.replace(dest.href);
</script></body></html>`;
  return new Response(request.method==='HEAD'?null:body,{headers:{...headers,
    'Content-Type':'text/html; charset=utf-8',
    'Content-Security-Policy':"default-src 'none'; script-src 'nonce-"+nonce+"'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'"}});
}
