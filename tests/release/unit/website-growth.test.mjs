import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFile,mkdtemp,cp,rm} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=path.resolve(fileURLToPath(new URL('../../../',import.meta.url)));
const host='https://www.cws-planning.com';
test('growth website publishes 207 searchable pages with localized resources and safe preview behavior',async t=>{
 const temp=await mkdtemp(path.join(os.tmpdir(),'cws-growth-'));t.after(()=>rm(temp,{recursive:true,force:true}));
 for(const f of ['website','assets','js/core/locale.js','scripts/build-website.mjs','scripts/growth','functions/_website-routing.js','_headers','package.json']){
  await cp(path.join(root,f),path.join(temp,f),{recursive:true,filter:f=>!f.includes(path.sep+'website'+path.sep+'public')});
 }
 const build=(index)=>{const r=spawnSync(process.execPath,['scripts/build-website.mjs'],{cwd:temp,env:{...process.env,CWS_PUBLIC_ORIGIN:host,CWS_APP_ORIGIN:'https://planning-cop.pages.dev',CWS_PUBLIC_INDEXING:String(index)},encoding:'utf8'});assert.equal(r.status,0,r.stdout+'\n'+r.stderr)};
 const get=p=>readFile(path.join(temp,'dist-website',p),'utf8');
 build(true);
 const sitemap=await get('sitemap.xml'),urls=[...sitemap.matchAll(/<loc>(.*?)<\/loc>/g)].map(m=>m[1]);assert.equal(urls.length,207);assert.equal(new Set(urls).size,207);
 assert.equal([...sitemap.matchAll(/<xhtml:link rel="alternate"/g)].length,207*4);
 for(const prefix of ['', 'en/', 'de/']){const route=prefix+'functies/modules/planbord/';assert.ok(urls.includes(host+'/'+route));const html=await get(route+'index.html');assert.doesNotMatch(html,/noindex/);assert.ok(html.includes('rel="canonical" href="'+host+'/'+route+'"'));assert.equal((html.match(/rel="alternate" hreflang=/g)||[]).length,4);}
 // Every generated resource uses the same localized brand/navigation/footer.
 for(const url of urls){
  const html=await get(new URL(url).pathname.slice(1)+'index.html');
  for(const match of html.matchAll(/\/assets\/website\/planning-gantt-(?:nl|en|de)\.webp([^\s"'<>]*)/g))assert.equal(match[1],'?v=20261218-r04-final','Growth Planning screenshots use the refreshed immutable asset version');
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
  for(const [j,slug] of routes[i].entries()){const route=prefix+'functies/'+tools+'/'+slug+'/';assert.ok(urls.includes(host+'/'+route));assert.ok(landing.includes('/'+route));assert.ok(hub.includes('/'+route));const html=await get(route+'index.html');assert.ok(html.includes('tools.js?v=20261215-seo-r01'));assert.ok(html.includes(['id="gantt"','id="hours-net"','id="excel-template"','id="week-plan"'][j]));}
 }
 build(false);
 assert.doesNotMatch(await get('sitemap.xml'),/<loc>/);
 assert.match(await get('functies/gratis-tools/weekplanning-maken/index.html'),/noindex,follow/);
});
