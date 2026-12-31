import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFile,mkdtemp,cp,rm} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {expectedSitemap,reviewSitemap} from '../../../scripts/review-deployment.mjs';
import {WEBSITE_LANGUAGES,localizedPath} from '../../../website/i18n.mjs';
import {sections} from '../../../scripts/growth/home-focus.mjs';
const root=path.resolve(fileURLToPath(new URL('../../../',import.meta.url)));
const host='https://www.cws-planning.com';
test('growth website publishes 309 searchable pages with localized resources and safe preview behavior',async t=>{
 const temp=await mkdtemp(path.join(os.tmpdir(),'cws-growth-'));t.after(()=>rm(temp,{recursive:true,force:true}));
 for(const f of ['website','assets','js/core/import_excel.js','node_modules/jspdf/dist/jspdf.umd.min.js','node_modules/jspdf/LICENSE','js/core/locale.js','js/core/trial-start.js','css/trial-start.css','scripts/build-website.mjs','scripts/r07.mjs','scripts/r08.mjs','scripts/r09.mjs','scripts/growth','functions/_website-routing.js','_headers','package.json']){
  await cp(path.join(root,f),path.join(temp,f),{recursive:true,filter:f=>!f.includes(path.sep+'website'+path.sep+'public')});
 }
 const build=(index)=>{const r=spawnSync(process.execPath,['scripts/build-website.mjs'],{cwd:temp,env:{...process.env,CWS_PUBLIC_ORIGIN:host,CWS_APP_ORIGIN:'https://planning-cop.pages.dev',CWS_PUBLIC_INDEXING:String(index)},encoding:'utf8'});assert.equal(r.status,0,r.stdout+'\n'+r.stderr)};
 const get=p=>readFile(path.join(temp,'dist-website',p),'utf8');
 build(true);
 const sitemap=await get('sitemap.xml'),urls=[...sitemap.matchAll(/<loc>(.*?)<\/loc>/g)].map(m=>m[1]);assert.equal(urls.length,309);assert.equal(new Set(urls).size,309);
 const manifest=JSON.parse(await readFile(path.join(temp,'website/pages.json'),'utf8'));
 const rendered=manifest.flatMap(p=>WEBSITE_LANGUAGES.map(l=>({...p,path:localizedPath(p.path,l)})));
 reviewSitemap(urls,expectedSitemap(rendered,host,true));
 assert.equal([...sitemap.matchAll(/<xhtml:link rel="alternate"/g)].length,309*4);
 assert.equal((sitemap.match(/<lastmod>2026-12-31<\/lastmod>/g)||[]).length,309);
 const editorialFields=Array.from({length:5},()=>new Set());
 const identities=[new Set(),new Set()];
 let fullWorkflows=0,compactWorkflows=0;
 for(const url of urls){
  const html=await get(new URL(url).pathname.slice(1)+'index.html');
  const lang=html.match(/<html lang="([^" ]+)"/)[1],prefix=lang==='nl'?'/':'/'+lang+'/';
  const note=html.match(/<div class="cws-editorial"[^>]*>([\s\S]*?)<\/a>/)?.[1];
  assert(note,url);
  assert.equal((html.match(/id="cws-editorial-heading"/g)||[]).length,1);
  assert(html.includes('href="/assets/cws-growth/editorial.css?v=20261231"'));
  const prose=[...note.matchAll(/<(h2|h3|p)\b[^>]*>([^<]+)<\/\1>/g)].map(m=>m[2]);
  assert.equal(prose.length,5,url);
  assert([prose[1],prose[2],prose[4]].join(' ').split(/\s+/).length>=82,url);
  prose.forEach((value,i)=>{assert(!editorialFields[i].has(value),url+' duplicate '+value);editorialFields[i].add(value)});
  const related=note.match(/<a href="([^"]+)"/)[1];
  assert(related.startsWith(prefix) && host+related!==url && urls.includes(host+related),url);
  if(lang==='nl')assert(!/^\/(en|de)\//.test(related),url);
  const title=html.match(/<title[^>]*>([^<]+)<\/title>/)[1];
  const description=html.match(/<meta name="description" content="([^"]+)"/)[1];
  [title,description].forEach((value,i)=>{assert(!identities[i].has(value),url+' duplicate metadata');identities[i].add(value)});
  assert.equal((html.match(/<h1\b/g)||[]).length,1,url);
  assert(html.includes('rel="canonical" href="'+url+'"'),url);
  assert.match(html.match(/<header\b[\s\S]*?<\/header>/)[0],new RegExp(prefix+'functies/#werkwijze'));
  const footer=html.match(/<footer\b[\s\S]*?<\/footer>/)[0];
  const order=['functies/modules/projecten/','functies/projectplanning/','functies/capaciteitsplanning/','functies/modules/planbord/'].map(p=>footer.indexOf('href="'+prefix+p+'"'));
  assert.ok(order.every(n=>n>=0));assert.deepEqual([...order].sort((a,b)=>a-b),order,'Footer follows the same working order');
  if(!html.includes('data-cws-workflow='))continue;
  assert.equal((html.match(/id="werkwijze"/g)||[]).length,1);
  assert.deepEqual([...html.matchAll(/data-workflow-step="(\d)"/g)].map(m=>Number(m[1])),[1,2,3,4]);
  if(html.includes('cws-wf-full'))fullWorkflows++;else compactWorkflows++;
  for(const path of ['functies/modules/projecten/','functies/projectplanning/','functies/capaciteitsplanning/','functies/modules/planbord/'])assert.ok(html.includes('href="'+prefix+path+'"'));
  if(new URL(url).pathname===prefix){assert.ok(html.includes('planning-gantt-'+lang+'.webp?v=20261220-r11'));assert.ok(html.includes('planning-planbord-'+lang+'.png?v=20261220-r11'));}
 }
 assert.equal(fullWorkflows,24);assert.equal(compactWorkflows,132);

 for(const prefix of ['', 'en/', 'de/']){const route=prefix+'functies/modules/planbord/';assert.ok(urls.includes(host+'/'+route));const html=await get(route+'index.html');assert.doesNotMatch(html,/noindex/);assert.ok(html.includes('rel="canonical" href="'+host+'/'+route+'"'));assert.equal((html.match(/rel="alternate" hreflang=/g)||[]).length,4);}
 // Every generated resource uses the same localized brand/navigation/footer.
 for(const url of urls){
  const html=await get(new URL(url).pathname.slice(1)+'index.html');
  for(const match of html.matchAll(/\/assets\/website\/planning-gantt-(?:nl|en|de)\.webp([^\s"'<>]*)/g))assert.equal(match[1],'?v=20261220-r11','Growth Planning screenshots use the refreshed immutable asset version');
  if(!html.includes('/assets/cws-growth/style.css'))continue;
  assert.match(html,/<header class="site-header">/);
  assert.match(html,/<footer class="site-footer">/);
  assert.equal((html.match(/class="brand-mark"/g)||[]).length,2);
  assert.match(html,/id="hoofdnavigatie"/);
  assert.match(html,/data-growth-language/);
  assert.match(html,/class="growth-content/);
  assert.equal((html.match(/<h1\b/g)||[]).length,1);
 }
 const scoped=await get('assets/cws-growth/style.css');
 assert.ok(!/(^|})body\b/.test(scoped));
 assert.ok(scoped.includes('.growth-content'));
 assert.match(await get('assets/cws-growth/reading.css'), /\.growth-content \.reading-grid\{/);
 assert.match(await get('functies/balkenplanning-capaciteit/index.html'), /<body class="growth-page" data-file="gantt">/);
 const guides=JSON.parse(await readFile(path.join(temp,'scripts/growth/planning-guides.json'),'utf8'));
 assert.equal(guides.length,17);
 const locales=[['','praktijkgids','gratis-tools'],['en/','field-guide','free-tools'],['de/','praxiswissen','kostenlose-tools']];
 const shareRoutes=[['planning-software-vergelijken','planning-delen','planning-delen-medewerkers','planning-delen-opdrachtgever','planning-revisies-delen'],['compare-planning-software','share-project-schedules','share-schedules-with-employees','share-schedules-with-clients','share-schedule-revisions'],['planungssoftware-vergleichen','projektplanung-teilen','planung-mit-mitarbeitern-teilen','planung-mit-auftraggebern-teilen','planrevisionen-teilen']];
 const routes=[['gantt-diagram-maken','capaciteitsplanning-rekentool','excel-planning-template','weekplanning-maken'],['gantt-chart-maker','capacity-planning-calculator','excel-planning-template','weekly-planner'],['gantt-diagramm-erstellen','kapazitaetsplanung-rechner','excel-planungsvorlage','wochenplan-erstellen']];
 for(const [i,[prefix,guide,tools]] of locales.entries()){
  const landing=await get(prefix+'index.html');const hub=await get(prefix+'functies/'+guide+'/index.html');assert.ok(landing.includes('/'+prefix+'functies/'+guide+'/'));
  for(const [j,slug] of shareRoutes[i].entries()){const route=prefix+'functies/'+slug+'/';assert.ok(urls.includes(host+'/'+route));assert.ok(landing.includes('/'+route));assert.ok(hub.includes('/'+route));const html=await get(route+'index.html');assert.equal((html.match(/<h1\b/g)||[]).length,1);if(j===0){assert.equal((html.match(/data-product=/g)||[]).length,10);assert.equal((html.match(/data-pick\b/g)||[]).length,10);assert.equal((html.match(/data-cost-product=/g)||[]).length,10);assert.ok(html.includes('comparison.js?v=20261215-seo-r02'));assert.deepEqual([...html.matchAll(/data-rank="(\d+)"/g)].map(m=>Number(m[1])),[1,2,3,4,5,6,7,8,9,10]);assert.match(html,/data-rank="1"[^>]*>[\s\S]*?<span class="rank-number">1<\/span><span>CWS Planning<\/span>/);assert.deepEqual([...html.matchAll(/data-score="(\d+)"/g)].map(m=>Number(m[1])),[5,5,5,5,5,5,4,4,4,4]);assert.equal((html.match(/class="rank-stars"/g)||[]).length,10);assert.equal((html.match(/class="rank-evidence"/g)||[]).length,10);assert.ok(html.includes('reading.css?v=20261217-shell-r01'));assert.ok(!html.includes('"aggregateRating"'));assert.ok(html.includes('https://www.float.com/resources/resource-management-software-tools'));}}
  for(const a of guides){const route=prefix+'functies/'+guide+'/'+a.localizedSlugs[i]+'/';assert.ok(urls.includes(host+'/'+route));assert.ok(hub.includes('/'+route));const html=await get(route+'index.html');assert.equal((html.match(/<h1\b/g)||[]).length,1);assert.match(html,/application\/ld\+json/);}
  for(const [j,slug] of routes[i].entries()){const route=prefix+'functies/'+tools+'/'+slug+'/';assert.ok(urls.includes(host+'/'+route));assert.ok(landing.includes('/'+route));assert.ok(hub.includes('/'+route));const html=await get(route+'index.html');assert.ok(html.includes('tools.js?v=20261227-practice-r12'));assert.ok(html.includes(['id="gantt"','id="hours-net"','id="excel-template"','id="week-plan"'][j]));}
 }
 // All worked examples are crawlable in each language, with truthful labels and
 // the same inputs as the interactive tools. Check every source, not a sample.
 const examples=JSON.parse(await readFile(path.join(temp,'website/practice-examples.json'),'utf8'));
 const hubs={nl:'praktijkvoorbeelden',de:'praxisbeispiele',en:'worked-examples'};
 const noindex={nl:'Fictief oefenproject',de:'Fiktives Übungsprojekt',en:'Fictional training project'};
 for(const language of ['nl','de','en']){
  const prefix=language==='nl'?'':language+'/';
  const homepage=await get(prefix+'index.html');
  assert.ok(homepage.includes('data-home-focus="20261219-r01"'));
  const homeSections=sections(homepage.match(/<main\b[^>]*>([\s\S]*?)<\/main>/)[1]);
  assert.equal(homeSections.length,6,'One large construction example between the intro and workflow');
  assert.match(homeSections[1],/id="bouwplanning"/);
  assert.equal((homeSections[1].match(/class="bp-bar"/g)||[]).length,30);
  assert.ok(homepage.includes('assets/website/r15/catalog-'+language+'.js'));
  assert.ok(homepage.includes('assets/website/r15/planner.js'));
  assert.ok(homepage.includes('assets/website/r15/planner.css'));
  assert.match(homeSections[5],/data-home-next/);
  assert.match(homeSections[2],/class="hx-steps"/);
  for(const kind of ['agenda','wide']){
   const asset='assets/website/mobile-r15-'+kind+'-'+language+'.png';
   assert.ok(homeSections[2].includes('href="/'+asset+'"') && homeSections[2].includes('src="/'+asset+'"'));
   assert.ok((await readFile(path.join(temp,'dist-website',asset))).byteLength>1000);
  }
  const header=homepage.match(/<header\b[\s\S]*?<\/header>/)[0];
  const footer=homepage.match(/<footer\b[\s\S]*?<\/footer>/)[0];
  assert.doesNotMatch(header,/cws-seo-nav/);
  for(const slug of shareRoutes[['nl','en','de'].indexOf(language)].slice(0,2))assert.ok(footer.includes('href="/'+prefix+'functies/'+slug+'/"'));
  assert.ok(homeSections[2].includes('data-cws-workflow='),'Workflow directly follows the construction schedule');
  assert.deepEqual([...homeSections[2].matchAll(/data-workflow-step="(\d)"/g)].map(m=>Number(m[1])),[1,2,3,4]);
  assert.ok(homepage.includes('data-home-experience="20261221-r16"'));
  assert.ok(homeSections[0].includes('data-customer-proof="tasche-staalbouw"'),'Customer statement accompanies the opening');
  assert.ok(homeSections[0].indexOf('data-customer-proof=')<homeSections[0].indexOf('data-home-actions'),'Customer evidence precedes the opening trial action');
  assert.equal((homeSections[1].match(/role="tab"/g)||[]).length,4);
  assert.equal((homeSections[1].match(/role="tabpanel"/g)||[]).length,4);
  assert.match(homeSections[1],/role="tab" id="hx-tab-board"[^>]*aria-selected="true"/,'The initial view opens the multi-project board');
  const firstView=homeSections[1].match(/data-hx-panel="board">([\s\S]*?)(?=<details class="hx-mobile-example">)/)?.[1];
  assert.ok(firstView?.includes('data-home-project-overview'),'Both projects appear directly in the first view');
  assert.doesNotMatch(firstView,/<details\b[\s\S]*?data-example-schedule/,'The combined planning does not require opening a disclosure');
  assert.equal((firstView.match(/data-example-project=/g)||[]).length,2);
  assert.equal((firstView.match(/class="case-track"/g)||[]).length,5);
  assert.ok(homeSections[1].includes('max="32" value="16"'));
  assert.doesNotMatch(homeSections[0],/data-cws-i18n="Ontdek elf branchevoorbeelden/,'The older translation binding must not restore the ambiguous label');
  assert.ok(homeSections[3].includes('data-branch-counts')&&homeSections[3].includes('practice-grid'),'Examples follow the workflow');
  assert.equal((homepage.match(/data-customer-proof="tasche-staalbouw"/g)||[]).length,1);
  assert.ok(homeSections[4].includes('data-hx-guide')&&homeSections[4].includes('class="ww-save"'),'Guidance retains the functional workweek exercise');
  const choices=JSON.parse(homeSections[3].match(/id="hx-choices">([^<]+)/)[1]);
  assert.equal(choices.length,24);assert.equal(new Set(choices.map(c=>c.id)).size,24);
  for(const choice of choices){assert.ok(urls.includes(host+choice.example));assert.ok(choice.demo.startsWith('/'+prefix+'demo/'));}
  const prices=await get(prefix+'tarieven/index.html');
  for(const period of ['month','year']){const card=prices.match(new RegExp('<article\\b[^>]*data-plan-interval="'+period+'"[^>]*>([\\s\\S]*?)<\\/article>'))[1];const price=card.match(/data-plan-price>\s*([^<]+)</)[1].trim();assert.ok(homeSections[5].includes(price));}
  for(const [kind,asset] of [['board','planbord'],['mobile','gantt-mobile']]){
   const href='/assets/website/planning-'+asset+'-'+language+'.png?v=20261220-r11';
   assert.equal(homeSections[1].split('data-product-view="'+kind+'"').length,2,'One '+kind+' preview in the product presentation');
   assert.ok(homeSections[1].includes('href="'+href+'"')&&homeSections[1].includes('src="'+href+'"'),'Localized screenshot and enlargement stay paired');
  }
  assert.ok(homeSections[1].includes('data-product-view="gantt"'));
  const example=homeSections[1].match(/<div class="case-plan" data-example-schedule>([\s\S]*?)<\/dialog>/)?.[1];
  assert.ok(example,'The combined example survives homepage simplification');
  assert.equal((example.match(/data-example-project=/g)||[]).length,2);
  assert.equal((example.match(/class="case-track"/g)||[]).length,5);
  for(const label of {nl:['Hal Noord','Hal Zuid','Productie','Maatcontrole','Nabewerken','Fictieve projecten'],en:['North Hall','South Hall','Production','Check dimensions','Finish plates','Fictional projects'],de:['Halle Nord','Halle Süd','Produktion','Maßkontrolle','Nacharbeiten','Fiktive Projekte']}[language])assert.ok(example.includes(label),label);
  assert.ok(example.includes('href="/'+prefix+'inloggen/?next='+encodeURIComponent('/beheer/?trial=1&lang='+language+'&guided=1')+'"'));
  assert.ok(example.includes('href="/'+prefix+'demo/"'));
  const primary=homepage.match(/<div class="actions purchase-actions" data-home-actions>([\s\S]*?)<\/div>/)[1];
  assert.equal([...primary.matchAll(/<a\b/g)].length,2);
  assert.ok(primary.includes('/inloggen/?next=')&&primary.includes('/demo/'));
  const review=await get(prefix+'functies/'+hubs[language]+'/'+({nl:'klantervaring-tasche-staalbouw',de:'kundenerfahrung-tasche-staalbouw',en:'customer-experience-tasche-staalbouw'}[language])+'/index.html');
  const customerQuote=review.match(/<blockquote><p>([\s\S]*?)<\/p>/)[1];
  assert.ok(customerQuote && !homepage.includes(customerQuote),'The full quote is on the dedicated case page, never duplicated on the homepage');
  assert.doesNotMatch(homepage,/aggregateRating|ratingValue|"@type":"Review"/);
  for(const [route,step,next]of [['modules/projecten/',1,'projectplanning/'],['projectplanning/',2,'capaciteitsplanning/'],['modules/gantt/',2,'capaciteitsplanning/'],['capaciteitsplanning/',3,'modules/planbord/'],['modules/capaciteit/',3,'modules/planbord/'],['modules/planbord/',4,'capaciteitsplanning/']]){const html=await get(prefix+'functies/'+route+'index.html');const journey=html.match(/<aside class="hx-journey"[\s\S]*?<\/aside>/)[0];assert.ok(journey.includes('data-hx-journey="'+step+'"'));assert.ok(journey.includes('href="/'+prefix+'functies/'+next+'"'));}
  const steel=await get(prefix+'voor-wie/staalbouwer/index.html');assert.ok(steel.includes('data-hx-steel'));assert.ok(steel.includes(customerQuote));assert.ok(steel.includes('/demo/?sector=staalbouwer#werkweek'));
  assert.ok(homepage.includes('href="/'+prefix+'betalen/"'),'Direct purchase stays reachable');
  for(const route of ['demo/','voor-wie/'])assert.ok((await get(prefix+route+'index.html')).includes('data-branch-counts'));
  const hub=prefix+'functies/'+hubs[language]+'/';
  const directory=await get(hub+'index.html');
  for(const c of examples){
   const route=hub+c.slugs[language]+'/';
   assert.ok(urls.includes(host+'/'+route));assert.ok(directory.includes('href="/'+route+'"'));
   const html=await get(route+'index.html');
   assert.ok(html.includes('/#voorbeeld='+encodeURIComponent(c.id)+'"'),route);
   assert.doesNotMatch(html,/href="[^"]*\?voorbeeld=/);
   assert.ok(html.includes(noindex[language]));assert.ok(html.includes(c.constraint[language]));
   assert.equal((html.match(/<h1\b/g)||[]).length,1);assert.ok(html.includes('class="brand-mark"'));
   assert.ok(html.includes('rel="canonical" href="'+host+'/'+route+'"'));
   assert.equal((html.match(/rel="alternate" hreflang=/g)||[]).length,4);
   assert.ok(html.includes(c.available+' − ('+c.firstWeekHours+' + '+c.otherHours+')'));
   assert.doesNotMatch(html,/aggregateRating|"@type":"Review"/);
  }
  const langIndex=['nl','en','de'].indexOf(language);
  for(const slug of routes[langIndex]){
   const html=await get(prefix+'functies/'+locales[langIndex][2]+'/'+slug+'/index.html');
   const data=JSON.parse(html.match(/<script id="practice-data" type="application\/json">([^<]+)/)[1]);
   assert.equal(data.length,24);assert.equal(new Set(data.map(c=>c.id)).size,24);
   assert.ok(html.includes('id="practice-load"'));assert.ok(html.includes('id="practice-example"'));
  }
 }
 for(const prefix of ['', 'de/', 'en/']){
  for(const path of ['voor-wie/staalbouwer/', 'functies/capaciteitsplanning/']){
   const doc=await get(prefix+path+'index.html');
   const title=doc.match(/<title>(.*?)<\/title>/)[1];
   const description=doc.match(/<meta name="description" content="([^"]+)"/)[1];
   const graph=JSON.parse(doc.match(/<script type="application\/ld\+json">([^<]+)/)[1])['@graph'];
   const page=graph.find(n=>n['@type']==='WebPage');
   assert.equal(page.name,title);
   assert.equal(page.description,description);
   assert.ok(doc.includes('property="og:title" content="'+title+'"'));
   assert.ok(doc.includes('name="twitter:description" content="'+description+'"'));
  }
 }
 const cases = [];
 for(const [i,[prefix,guide]] of locales.entries()){
  const hub=prefix+'functies/'+guide+'/';
  const hubHtml=await get(hub+'index.html');
  const links=[...hubHtml.match(/<section id="cases">[\s\S]*?<\/section>/)[0].matchAll(/href="([^"]+)"/g)];
  assert.equal(links.length,3);
  for(const [,route] of links){
   const file=route.slice(1)+'index.html';
   cases.push(file);
   assert.ok(route.startsWith('/'+hub) && urls.includes(host+route));
   const html=await get(file);
   assert.ok(html.includes('rel="canonical" href="'+host+route+'"'));
   assert.equal((html.match(/<tbody>[\s\S]*?<\/tbody>/)[0].match(/<tr>/g)||[]).length,6);
   assert.equal((html.match(/<summary>/g)||[]).length,3);
   assert.equal((html.match(/<link rel="alternate" hreflang=/g)||[]).length,4);
   const schema=JSON.parse(html.match(/<script type="application\/ld\+json">([^<]+)/)[1]);
   assert.equal(schema['@graph'][1].url,host+route);
   assert.equal(schema['@graph'][1].inLanguage,['nl','en','de'][i]);
   const csv=await get(html.match(/href="(\/assets\/cws-growth\/[^"]+\.csv)" download/)[1].slice(1));
   assert.ok(csv.startsWith('\uFEFF'));
   assert.equal(csv.trim().split('\r\n').length,7);
  }
 }
 assert.equal(new Set(cases).size,9);
 build(false);
 for(const file of cases)assert.match(await get(file),/noindex,follow/);
 assert.doesNotMatch(await get('sitemap.xml'),/<loc>/);
 assert.match(await get('de/functies/praxisbeispiele/stahlbau/index.html'),/noindex,follow/);
 assert.match(await get('functies/gratis-tools/weekplanning-maken/index.html'),/noindex,follow/);
});
