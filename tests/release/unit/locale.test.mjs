import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFile} from 'node:fs/promises';
const helper=await readFile(new URL('../../../js/core/locale.js',import.meta.url),'utf8');
const catalog=await readFile(new URL('../../../js/core/locale-catalog.js',import.meta.url),'utf8');
const websiteUI=await readFile(new URL('../../../assets/website/locale-ui.js',import.meta.url),'utf8');
function context({url='https://app.cws-planning.nl/?app=projecten',cookie='',stored=null,blockedStorage=false,websiteConfig=null}={}){
 const location=new URL(url),values=new Map(stored?[['cws_language',stored]]:[]),events=[],writes=[];
 const document={documentElement:{lang:'nl'},cookie,readyState:'loading',querySelectorAll:()=>[],querySelector:selector=>selector==='#cws-public-config'&&websiteConfig?{textContent:JSON.stringify(websiteConfig)}:null,addEventListener:()=>{}};
 const storage={getItem:k=>{if(blockedStorage)throw Error('disabled');return values.get(k)||null;},setItem:(k,v)=>{if(blockedStorage)throw Error('disabled');values.set(k,v);}};
 const sandbox={document,location,localStorage:storage,history:{state:null,replaceState:(state,title,url)=>{writes.push(String(url));location.href=String(url);}},URL,Intl,CustomEvent:class{constructor(type,options){this.type=type;this.detail=options.detail;}},addEventListener:()=>{},dispatchEvent:event=>events.push(event)};
 sandbox.window=sandbox;vm.createContext(sandbox);vm.runInContext(helper,sandbox);vm.runInContext(catalog,sandbox);return {locale:sandbox.CWSLocale,document,values,events,writes,sandbox};
}
test('locale precedence is URL, shared cookie, local preference, legacy setting and Dutch',()=>{
 let env=context({url:'https://app.cws-planning.nl/?lang=de',cookie:'cws_language=en',stored:'nl'});assert.equal(env.locale.get(),'de');assert.equal(env.locale.usePreference('English'),'de');assert.equal(env.values.get('cws_language'),'de');assert.match(env.document.cookie,/Domain=cws-planning.nl/);
 env=context({cookie:'cws_language=nl',stored:'de'});assert.equal(env.locale.get(),'nl');assert.equal(env.locale.hasPreference(),true);
 env=context({stored:'en'});assert.equal(env.locale.get(),'en');
 env=context();assert.equal(env.locale.get(),'nl');assert.equal(env.locale.hasPreference(),false);assert.equal(env.locale.usePreference('Deutsch'),'de');assert.equal(env.locale.hasPreference(),true);
 env=context({url:'https://app.cws-planning.nl/?lang=unsupported'});assert.equal(env.locale.get(),'nl');assert.equal(env.locale.set('fr'),false);
});
test('a chosen locale is persisted safely on subdomains and host-only previews',()=>{
 const env=context();env.locale.set('en');assert.equal(env.values.get('cws_language'),'en');assert.match(env.document.cookie,/SameSite=Lax; Domain=cws-planning.nl; Secure/);assert.match(env.writes[0],/lang=en/);assert.equal(env.events[0].detail.language,'en');assert.equal(env.document.documentElement.lang,'en');
 const preview=context({url:'https://branch.cws-planning.pages.dev/?lang=de',blockedStorage:true});assert.equal(preview.locale.get(),'de');assert.doesNotMatch(preview.document.cookie,/Domain=/);
});
test('only owned navigation receives language, preserving query and hash',()=>{
 const {locale}=context({stored:'de'});assert.equal(locale.url('/beheer/?tab=abonnement#plan'),'/beheer/?tab=abonnement&lang=de#plan');assert.equal(locale.url('https://www.cws-planning.nl/betalen/?plan=monthly'),'https://www.cws-planning.nl/betalen/?plan=monthly&lang=de');assert.equal(locale.url('https://checkout.mollie.com/pay/abc'),'https://checkout.mollie.com/pay/abc');assert.equal(locale.url('mailto:info@cws-planning.nl'),'mailto:info@cws-planning.nl');
});
test('authored HTML is translated while customer values, escaped markup and identifiers stay exact',()=>{
 const {locale}=context({stored:'de'});const name='Opslaan',other='Projecten &lt;img src=x&gt; {0}';
 assert.equal(locale.html`<h2>Projecten</h2><p>${name}</p><p>${other}</p><button data-action="save" title="Opslaan">Opslaan</button>`,'<h2>Projekte</h2><p>Opslaan</p><p>Projecten &lt;img src=x&gt; {0}</p><button data-action="save" title="Speichern">Speichern</button>');
 assert.equal(locale.html`<option value="Gereed">Gereed</option><input value="${name}" placeholder="Projectnaam">`,'<option value="Gereed">Abgeschlossen</option><input value="Opslaan" placeholder="Projektname">');
 assert.equal(locale.text`Projectbudget ${name} ${other} regel ${2}`,`Projektbudget ${name} ${other} Zeile 2`);
});
test('template slot numbering remains correct with surrounding authored markup',()=>{
 const {locale}=context({stored:'en'});
 assert.equal(locale.html`<p>${'client'}</p><span>${3} geselecteerd</span><small>${'Opslaan'}</small>`,'<p>client</p><span>3 selected</span><small>Opslaan</small>');
 assert.equal(locale.t('  {11} geselecteerd  ',{11:7}),'  7 selected  ');
  locale.register({'{8} bron {2}':{en:'{2} source {8}',de:'{2} Quelle {8}'}});
  assert.equal(locale.t('{12} bron {9}',{12:'client',9:'project'}),'project source client');
});
test('date and number presentation follows locale; monetary currency stays explicitly EUR',()=>{
 const {locale}=context({stored:'de'});assert.equal(locale.formatNumber(1234.5,{minimumFractionDigits:2}),'1.234,50');assert.match(locale.formatNumber(59,{style:'currency',currency:'EUR'}),/€/);locale.set('en');assert.equal(locale.formatNumber(1234.5,{minimumFractionDigits:2}),'1,234.50');assert.match(locale.formatDate('2026-12-03',{month:'long',timeZone:'UTC'}),/December/);
});
test('catalogue reports missing source strings instead of silently claiming coverage',()=>{
 const {locale}=context({stored:'de'});assert.equal(locale.t('Untranslated authored fixture'),'Untranslated authored fixture');assert.equal(locale.missing().includes('Untranslated authored fixture'),true);assert.equal(locale.t('DATA LEEGMAKEN'),'DATA LEEGMAKEN');
  locale.register({'Untranslated authored fixture':{de:'Übersetzte feste Testquelle',en:'Translated authored fixture'}});
  assert.equal(locale.missing().includes('Untranslated authored fixture'),false);
});

test('template validation is localized without translating task names, dependency IDs or mutating input',async()=>{
 const order=await readFile(new URL('../../../js/core/template-order.js',import.meta.url),'utf8');
 for(const language of ['de','en']){
  const env=context({stored:language});vm.runInContext(order,env.sandbox);
  const input={phases:[{id:'PH',name:'Kalender',tasks:[{id:'A',name:'Opslaan',pred:'ProjectenFS'}]}]},before=JSON.stringify(input);
  const result=env.sandbox.CWS_TemplateOrder.canonicalize(input);
  assert.equal(result.ok,false);assert.equal(JSON.stringify(input),before);
  assert.equal(result.errors[0],language==='de'?'Aufgabe „Opslaan“: Vorgänger „Projecten“ fehlt. Reparieren Sie zuerst diese Verknüpfung.':'Task “Opslaan”: Predecessor “Projecten” is missing. Repair this dependency first.');
  assert.deepEqual(Array.from(env.locale.missing()),[]);
 }
});


test('static website language routes take precedence over a stale cookie and retain query and fragment handoffs',()=>{
 const websiteConfig={publicOrigin:'https://www.cws-planning.com',appOrigin:'https://app.cws-planning.com',pageLanguage:'de',pagePath:'/functies/',localizedRoutes:['/','/functies/','/contact/']};
 const env=context({url:'https://www.cws-planning.com/de/functies/',cookie:'cws_language=nl',websiteConfig});
 assert.equal(env.locale.get(),'de');
 assert.match(env.document.cookie,/Domain=cws-planning.com/);
 assert.equal(env.locale.url('/functies/?campaign=bouw#details'),'/de/functies/?campaign=bouw#details');
 assert.equal(env.locale.url('/en/contact/?lang=en#bedrijfsgegevens'),'/de/contact/#bedrijfsgegevens');
 assert.equal(env.locale.url('/inloggen/?next=%2Fbeheer%2F'),'/inloggen/?next=%2Fbeheer%2F&lang=de');
 assert.equal(env.locale.url('https://app.cws-planning.com/beheer/?start=1'),'https://app.cws-planning.com/beheer/?start=1&lang=de');
 env.locale.set('en');
 assert.equal(env.writes.at(-1),'https://www.cws-planning.com/en/functies/');
 const dutch=context({url:'https://www.cws-planning.com/',cookie:'cws_language=en',websiteConfig:{...websiteConfig,pageLanguage:'nl',pagePath:'/'}});
 assert.equal(dutch.locale.get(),'nl');
 assert.equal(dutch.values.get('cws_language'),'nl','An existing preference follows the explicitly opened Dutch route');
 const firstDutch=context({url:'https://www.cws-planning.com/',websiteConfig:{...websiteConfig,pageLanguage:'nl',pagePath:'/'}});
 assert.equal(firstDutch.locale.get(),'nl');
 assert.equal(firstDutch.locale.hasPreference(),false,'A default first visit is not an explicit new preference');
 assert.equal(firstDutch.values.has('cws_language'),false);
});

test('a protected checkout does not acquire public language prefixes on its own host',()=>{
 const websiteConfig={publicOrigin:'https://www.cws-planning.com',appOrigin:'https://app.cws-planning.com',pageLanguage:null,pagePath:'/betalen/',localizedRoutes:['/','/demo/','/betalen/','/betalen/status/']};
 const env=context({url:'https://app.cws-planning.com/betalen/?lang=en',websiteConfig});
 assert.equal(env.locale.url('/betalen/status/?orderId=fixture'),'\/betalen/status/?orderId=fixture&lang=en');
 assert.equal(env.locale.url('/demo/'),'/demo/?lang=en');
 assert.equal(env.locale.url('https://www.cws-planning.com/demo/'),'https://www.cws-planning.com/en/demo/');
});

test('a combined app build retains checkout return queries while public pages use static language paths',()=>{
 const websiteConfig={publicOrigin:'',appOrigin:'',pageLanguage:'nl',pagePath:'/betalen/',localizedRoutes:['/','/demo/','/betalen/','/betalen/status/']};
 const env=context({url:'http://127.0.0.1:8788/betalen/?plan=jaar&company=fixture&lang=de',websiteConfig});
 assert.equal(env.locale.url('/betalen/status/?orderId=order-fixture&company=fixture'),'/betalen/status/?orderId=order-fixture&company=fixture&lang=de');
 assert.equal(env.locale.url('/en/betalen/?orderId=order-fixture&company=fixture'),'/betalen/?orderId=order-fixture&company=fixture&lang=de');
 assert.equal(env.locale.url('/demo/'),'/de/demo/');
 env.locale.set('en');
 assert.equal(env.writes.at(-1),'http://127.0.0.1:8788/betalen/?plan=jaar&company=fixture&lang=en');
 const website=context({url:'https://www.cws-planning.com/en/betalen/',websiteConfig:{...websiteConfig,publicOrigin:'https://www.cws-planning.com',appOrigin:'https://planning-cop.pages.dev',pageLanguage:'en'}});
 assert.equal(website.locale.url('/betalen/status/?orderId=order-fixture'),'/en/betalen/status/?orderId=order-fixture');
 assert.equal(website.locale.url('https://planning-cop.pages.dev/betalen/status/?orderId=order-fixture'),'https://planning-cop.pages.dev/betalen/status/?orderId=order-fixture&lang=en');
});

test('a default Dutch website handoff overrides a stale English preference on the separate app origin',()=>{
 const appOrigin='https://planning-cop.pages.dev';
 const websiteConfig={publicOrigin:'https://www.cws-planning.com',appOrigin,pageLanguage:'nl',localizedRoutes:['/','/tarieven/']};
 const website=context({url:'https://www.cws-planning.com/',websiteConfig});
 vm.runInContext(websiteUI,website.sandbox);
 assert.equal(website.locale.hasPreference(),false);
 assert.equal(website.sandbox.CWSUI.url('/tarieven/'),'/tarieven/');
 const handoff=website.sandbox.CWSUI.url(appOrigin+'/beheer/?start=1&plan=jaar');
 assert.equal(handoff,appOrigin+'/beheer/?start=1&plan=jaar&lang=nl');
 const app=context({url:handoff,stored:'en'});
 assert.equal(app.locale.get(),'nl');
 assert.equal(app.locale.usePreference('English'),'nl');
 assert.equal(app.locale.url('/betalen/?company=fixture'),'/betalen/?company=fixture&lang=nl');
 assert.equal(website.sandbox.CWSUI.url('https://checkout.mollie.com/pay/fixture'),'https://checkout.mollie.com/pay/fixture');
});

test('change history and planboard hour labels translate without altering resource names or hours',()=>{
 for (const [language,heading,unit] of [['de','Änderungsverlauf','Std.'],['en','Change history','h']]) {
  const {locale}=context({stored:language});
  assert.equal(locale.t('Wijzigingshistorie'),heading);
  assert.equal(locale.text`${'Opslaan'} ${'3,5'} u`,'Opslaan 3,5 '+unit);
  assert.deepEqual(Array.from(locale.missing()),[]);
 }
});
