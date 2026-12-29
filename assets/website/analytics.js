// Basic consent mode: do not load a Google resource until the visitor agrees.
// Keep this independent from account, company, checkout and application data.
export const CONSENT_KEY='cws.analytics-consent.v2';
const events=new Set(['example_change','example_view','example_select','example_import','example_template','example_pdf_download','example_pdf_open','example_balance','example_excel','product_view','guide_recommendation','demo_intent','trial_intent','exercise_adjusted','exercise_revision']);
export function marketingEvent(detail,config,language){
 if(!detail||detail.version!==1||!events.has(detail.event)||detail.language!==language||!['homepage','landing'].includes(detail.source))return null;
 const parameters={language,cws_source:detail.source};
 const choices={project:['housing','hall','apartments','steel','renovation','installation','civil','prefab','envelope','maintenance','custom'],view:['gantt','capacity','board','mobile'],goal:['schedule','capacity','board'],branch:['all',...config.branchIds],page:['projects','schedule','capacity','board','steel']};
 for(const [key,allowed]of Object.entries(choices))if(allowed.includes(detail[key]))parameters['cws_'+key]=detail[key];
 return {name:detail.event,parameters};
}
export function readChoice(value,now,maxDays){
 try{const c=JSON.parse(value);return c&&['granted','denied'].includes(c.value)&&Number.isFinite(c.at)&&c.at<=now&&now-c.at<maxDays*86400000?c.value:null}catch{return null}
}
export function publicLocation(href,origin){try{const u=new URL(href);return u.origin===origin?u.origin+u.pathname:null}catch{return null}}
export const LANDING_KEY='cws.organic.v1';
export function templateDownload(href,origin){
 try{
  const u=new URL(href,origin);
  if(u.origin!==origin)return null;
  const m=u.pathname.match(/^\/downloads\/(gantt|capacity|events|montage|personnel|production|housing)-(nl|de|en)\.(xlsx|pdf)$/);
  if(!m||(m[1]==='housing')!==(m[3]==='pdf'))return null;
  return {cws_template:m[1],cws_format:m[3],cws_template_language:m[2]};
 }catch{return null}
}
export function keepLanding(win,referrer,canonical,allowed){
 try{
  const storage=win.sessionStorage;
  const raw=win.localStorage.getItem(CONSENT_KEY),now=Date.now();
  if(!allowed||readChoice(raw,now,180)!=='granted'){storage.removeItem(LANDING_KEY);return;}
  const grant=JSON.parse(raw).at;
  let previous;
  try{previous=JSON.parse(storage.getItem(LANDING_KEY))}catch{}
  if(previous?.grant===grant&&Number.isFinite(previous.at)&&previous.at>=grant&&now>=previous.at&&now-previous.at<86400000)return;
  storage.removeItem(LANDING_KEY);
  const target=new URL(win.location.href),page=new URL(canonical),ref=new URL(referrer);
  if(target.origin!=='https://www.cws-planning.com'||target.origin!==page.origin||target.pathname!==page.pathname)return;
  if(ref.protocol!=='https:'||! /^(?:www\.)?google\.(?:com|nl|de|be|at|ch|co\.uk|fr|ie|es|it|dk|se|no|pl)$/.test(ref.hostname))return;
  for(const [k,v] of target.searchParams){
    if(/^(?:gclid|dclid|wbraid|gbraid|gad_source|gad_campaignid|msclkid|fbclid)$/i.test(k))return;
    if(/^utm_medium$/i.test(k)&&!/^organic$/i.test(v))return;
    if(/^utm_source$/i.test(k)&&!/^google$/i.test(v))return;
  }
  if(!/^\/(?:(?:en|de)\/)?(?:(?:voor-wie|functies|demo|tarieven|contact|veelgestelde-vragen)\/(?:[a-z0-9-]+\/)*)?$/.test(page.pathname))return;
  storage.setItem(LANDING_KEY,JSON.stringify({landing:page.pathname,at:now,grant}));
 }catch{}
}
export function startAnalytics(doc=window.document,win=window){
 const node=doc.querySelector('#cws-analytics-config');if(!node)return;
 const config=JSON.parse(node.textContent),language=doc.documentElement.lang;
 if(!/^G-[A-Z0-9]{6,20}$/.test(config.measurementId)||win.location.origin!==config.origin||!['nl','de','en'].includes(language))return;
 const banner=doc.querySelector('[data-analytics-consent]'),preference=doc.querySelector('[data-analytics-preferences]');if(!banner||!preference)return;
 const tagId=config.measurementId,disable='ga-disable-'+tagId;let started=false,choice=null;
 try{
   const saved=win.localStorage.getItem(CONSENT_KEY);
   choice=readChoice(saved,Date.now(),config.consentMaxAgeDays);
   // Preserve earlier refusals. Never treat a legacy opt-in as consent for the new scope.
   if(!saved&&readChoice(win.localStorage.getItem('cws.analytics-consent.v1'),Date.now(),180)==='denied')choice='denied';
 }catch{}
 win[disable]=choice!=='granted';
 const location=publicLocation(doc.querySelector('link[rel="canonical"]')?.href||win.location.href,config.origin);if(!location)return;
 const referrer=(()=>{try{return new URL(doc.referrer).origin+'/'}catch{return ''}})();
 const gtag=function(){win.dataLayer.push(arguments)};
 function transmit(name,parameters={}){if(!started||choice!=='granted'||!config.measurePage)return;gtag('event',name,{send_to:tagId,page_location:location,page_referrer:referrer,page_title:doc.title.slice(0,180),...parameters});}
 function load(){
  if(config.measurePage)keepLanding(win,doc.referrer,location,choice==='granted');
  if(started||choice!=='granted'||!config.measurePage)return;started=true;win[disable]=false;
  win.dataLayer=win.dataLayer||[];
  gtag('consent','default',{analytics_storage:'denied',ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied'});
  gtag('js',new Date());
  gtag('consent','update',{analytics_storage:'granted',ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied'});
  gtag('config',tagId,{send_page_view:false,allow_google_signals:false,allow_ad_personalization_signals:false,cookie_prefix:'cws',cookie_domain:win.location.hostname,cookie_expires:config.consentMaxAgeDays*86400,page_location:location,page_referrer:referrer});
  const script=doc.createElement('script');script.async=true;script.referrerPolicy='no-referrer';script.dataset.cwsAnalytics='';script.src='https://www.googletagmanager.com/gtag/js?id='+encodeURIComponent(tagId);doc.head.append(script);
  transmit('page_view',{language});
 }
 function forgetCookies(){
  const names=doc.cookie.split(';').map(x=>x.trim().split('=')[0]).filter(n=>/^cws_ga(?:_|$)/.test(n));
  for(const name of names)for(const domain of ['',win.location.hostname,'.'+win.location.hostname])doc.cookie=name+'=; Max-Age=0; Path=/; Secure; SameSite=Lax'+(domain?'; Domain='+domain:'');
 }
 function choose(value){
  const wasStarted=started;choice=value;
  try{win.localStorage.setItem(CONSENT_KEY,JSON.stringify({value,at:Date.now()}))}catch{}
  banner.hidden=true;preference.focus({preventScroll:true});
  if(value==='granted')load();else{keepLanding(win,'','',false);win[disable]=true;forgetCookies();if(wasStarted){doc.querySelector('[data-cws-analytics]')?.remove();win.location.reload();}}
 }
 preference.hidden=false;
 preference.addEventListener('click',()=>{banner.hidden=false;banner.querySelector('[data-analytics-decline]').focus({preventScroll:true});});
 banner.querySelector('[data-analytics-accept]').addEventListener('click',()=>choose('granted'));
 banner.querySelector('[data-analytics-decline]').addEventListener('click',()=>choose('denied'));
 win.addEventListener('storage',event=>{
  if(event.key!==CONSENT_KEY&&event.key!==null)return;choice=readChoice(event.newValue,Date.now(),config.consentMaxAgeDays);
  if(choice==='granted'){banner.hidden=true;load();}
  else{keepLanding(win,'','',false);win[disable]=true;forgetCookies();if(started)win.location.reload();else banner.hidden=choice!==null;}
 });
 doc.addEventListener('cws:marketing-event',event=>{const safe=marketingEvent(event.detail,config,language);if(safe)transmit(safe.name,safe.parameters);});
 doc.addEventListener('click',event=>{
  const link=event.target.closest?.('a[href]');if(!link)return;
  const item=templateDownload(link.href,config.origin);
  if(item)transmit('template_download',{language,...item});
 });
 if(choice!=='granted')keepLanding(win,'','',false);
 // The guided pages already publish their own validated click intentions.
 if(!doc.body.hasAttribute('data-home-experience')&&!doc.body.hasAttribute('data-hx-page'))doc.addEventListener('click',event=>{
  const a=event.target.closest('a[href]');if(!a)return;let url;try{url=new URL(a.href,win.location.href)}catch{return}if(url.origin!==config.origin)return;
  const prefix=language==='nl'?'/':'/'+language+'/';
  if(a.hasAttribute('data-trial-link'))transmit('trial_intent',{language,cws_source:'landing'});
  else if(url.pathname.startsWith(prefix+'demo/'))transmit('demo_intent',{language,cws_source:'landing'});
 });
 banner.hidden=choice!==null;if(choice==='granted')load();
}
if(typeof document!=='undefined')startAnalytics();
