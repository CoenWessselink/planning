import {readFile,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {practicePath,specialSlugs} from './practice.mjs';

const languages=['nl','de','en'];
const tr=(l,s)=>s.split('|')[languages.indexOf(l)];
const base=l=>l==='nl'?'/':'/'+l+'/';
const a=(href,text,cls='text-link')=>'<a class="'+cls+'" href="'+href+'">'+text+'</a>';

// Select complete top-level sections, including any nested sections, so moving
// content cannot leave partial cards, duplicate IDs or unclosed containers.
export function sections(markup){
 const result=[];let depth=0,start=0;
 for(const m of markup.matchAll(/<\/?section\b[^>]*>/g)){
  if(m[0].startsWith('</')){if(--depth<0)throw Error('Unbalanced home sections');if(depth===0)result.push(markup.slice(start,m.index+m[0].length));}
  else{if(depth===0)start=m.index;depth++;}
 }
 if(depth)throw Error('Unclosed home section');
 return result;
}
export async function refineHomepages(out){
 const branches=JSON.parse(await readFile(new URL('../../website/branches.json',import.meta.url),'utf8'));
 const examples=JSON.parse(await readFile(new URL('../../website/practice-examples.json',import.meta.url),'utf8'));
 if(branches.length!==11||examples.length!==24)throw Error('Review branch/demo counts before publishing');
 for(const l of languages){
  const file=path.join(out,base(l).slice(1),'index.html');let html=await readFile(file,'utf8');
  const main=html.match(/<main\b[^>]*>([\s\S]*?)<\/main>/)?.[1];if(!main)throw Error('Missing homepage main');
  const blocks=sections(main);
  const one=marker=>{const matches=blocks.filter(s=>s.includes(marker));if(matches.length!==1)throw Error('Home section missing/duplicated '+l+' '+marker);return matches[0]};
  const trial=base(l)+'inloggen/?next='+encodeURIComponent('/beheer/?trial=1&lang='+l);
  const routes=(extra='')=>'<div class="actions purchase-actions" '+extra+'>'+a(trial,tr(l,'14 dagen gratis proberen|14 Tage kostenlos testen|Try free for 14 days'),'button')+a(base(l)+'demo/',tr(l,'Demo bekijken|Demo ansehen|View demo'),'button ghost')+'</div>';
  let hero=one('data-hero-parallax');
  hero=hero.replace(/<div class="actions purchase-actions">[\s\S]*?<\/div>/,routes('data-home-actions'))
   .replace('class="button" href="'+trial+'"','class="button" data-trial-link aria-describedby="trial-help" href="'+trial+'"')
   .replace(/<a class="ww-jump"[\s\S]*?<\/a>/,'');
  // This is a demo count, not the number of authored planning examples.
  hero=hero.replace(/<span data-cws-i18n="Ontdek elf branchevoorbeelden\.">[\s\S]*?<\/span>/,'<span>'+tr(l,'Bekijk de 11 branche-demo’s.|Die 11 Branchen-Demos entdecken.|Explore the 11 industry demos.')+'</span>');
  const overview=practicePath(l);
  const clarity=tr(l,'24 uitgewerkte oefenprojecten met taken en uren. Daarnaast zijn er 11 branche-demo’s om de werking interactief te ontdekken. Alle voorbeeldprojecten gebruiken fictieve gegevens.|24 ausgearbeitete Übungsprojekte mit Vorgängen und Stunden. Zusätzlich zeigen 11 Branchen-Demos die Bedienung interaktiv. Alle Beispielprojekte verwenden fiktive Daten.|24 worked training projects with tasks and hours. There are also 11 industry demos for exploring how planning works interactively. All example projects use fictional data.');
  let practical=one('practice-grid');
  practical=practical.replace('<section>','<section class="section home-examples" id="branchevoorbeelden"><div class="container">').replace('</section>','</div></section>')
   .replace(/<h2>[\s\S]*?<\/h2>/,'<h2>'+tr(l,'Een planning voor jouw branche|Ein Plan für Ihr Gewerk|A schedule for your trade')+'</h2><p class="lead" data-branch-counts>'+clarity+'</p>')
   .replace(/<p><a href="[^"]+">[^<]*\(24\)<\/a><\/p>/,'<div class="home-discovery-links">'+a(overview,tr(l,'Alle 24 praktijkvoorbeelden|Alle 24 Praxisbeispiele|All 24 worked examples'))+a(base(l)+'voor-wie/',tr(l,'De 11 branche-demo’s|Die 11 Branchen-Demos|The 11 industry demos'))+'</div>');
  let customer=one('data-customer-review="tasche-staalbouw"');
  customer=customer.replace(/(<h2 id="tasche-review-title">)[\s\S]*?<\/h2>/,'$1'+tr(l,'Tasche Staalbouw over CWS Planning|Tasche Staalbouw über CWS Planning|Tasche Staalbouw on CWS Planning')+'</h2>')
   .replace('</blockquote>','</blockquote><p>'+a(practicePath(l,specialSlugs[l][0]),tr(l,'Lees de goedgekeurde klantervaring|Freigegebene Kundenerfahrung lesen|Read the approved customer experience'))+'</p>');
  // Keep the paired screenshots in the features section, without inserting a
  // new top-level block or restoring the old calls to action above the fold.
  const screens=one('class="section release-planboard-section"');
  const features=one('class="feature-grid"').replace(/<\/section>\s*$/,screens+'</section>');
  const week=one('id="werkweek"');
  // Keep the learning and sharing pages reachable without repeating their full
  // explanations and interactive Gantt captures on the homepage.
  const resources=one('data-cws-growth="1"');
  const sharing=one('data-cws-sharing="1"');
  const links=[...resources.matchAll(/<a\b[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/g),...sharing.matchAll(/<a\b[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/g)].map(([,href,label])=>a(href,label.replace(/<[^>]+>/g,'')));
  const further='<section class="section surface home-resources"><div class="container"><h2>'+tr(l,'Verder met je planning|Weiter mit Ihrer Planung|Take your planning further')+'</h2><div class="home-discovery-links">'+a(base(l)+'functies/modules/planbord/',tr(l,'Planbord|Plantafel|Planning board'))+a(practicePath(l,specialSlugs[l][1]),tr(l,'Kiezen en overstappen vanuit Excel|Auswählen und aus Excel umsteigen|Choose and migrate from Excel'))+a(base(l)+'tarieven/',tr(l,'Tarieven|Preise|Pricing'))+a(base(l)+'veelgestelde-vragen/',tr(l,'Veelgestelde vragen|Häufige Fragen|Frequently asked questions'))+'</div><details class="home-learning"><summary>'+tr(l,'Gratis tools, kennisbank en vergelijken|Kostenlose Werkzeuge, Wissen und Vergleich|Free tools, guides and comparisons')+'</summary><div class="home-discovery-links">'+links.join('')+'</div></details></div></section>';
  const close='<section class="section home-next"><div class="container"><h2>'+tr(l,'Ontdek wat past bij jouw planning|Entdecken Sie, was zu Ihrer Planung passt|Find what fits your planning')+'</h2><p>'+tr(l,'Probeer CWS 14 dagen of bekijk eerst de demo. Direct bestellen kan via het menu en de tariefpagina.|CWS 14 Tage testen oder zuerst die Demo ansehen. Eine direkte Bestellung ist über das Menü und die Preisseite möglich.|Try CWS for 14 days or explore the demo first. Order directly through the menu or pricing page.')+'</p>'+routes('data-home-next')+'</div></section>';
  const compact=[hero,practical,customer,features,week,further,close].join('\n');
  if(sections(compact).length!==7)throw Error('Unexpected homepage structure');
  html=html.replace(/(<main\b[^>]*>)[\s\S]*?<\/main>/,'$1'+compact+'</main>')
   .replace('<body','<body data-home-focus="20261219-r01"')
   .replace('</head>','<link rel="stylesheet" href="/assets/cws-growth/home-focus.css?v=20261219-r01"></head>');
  await writeFile(file,html);
  for(const route of ['voor-wie/','demo/']){
   const f=path.join(out,base(l).slice(1),route,'index.html');let page=await readFile(f,'utf8');
   const note='<div class="container home-branch-note" data-branch-counts><p>'+clarity+'</p><p>'+a(overview,tr(l,'Bekijk de 24 uitgewerkte voorbeelden|Die 24 ausgearbeiteten Beispiele ansehen|View the 24 worked examples'))+'</p></div>';
   page=page.replace(/(<main\b[^>]*>[\s\S]*?<\/h1>)/,'$1'+note).replace('</head>','<link rel="stylesheet" href="/assets/cws-growth/home-focus.css?v=20261219-r01"></head>');
   await writeFile(f,page);
  }
  const faqFile=path.join(out,base(l).slice(1),'veelgestelde-vragen/index.html');let faq=await readFile(faqFile,'utf8');
  const answer=tr(l,'CWS is bedoeld voor projectmatig werk in bouw, techniek en productie. Bekijk de 11 interactieve branche-demo’s of de 24 uitgewerkte oefenprojecten met taken en uren. Deze voorbeelden gebruiken fictieve gegevens.|CWS ist für projektbezogene Arbeit in Bau, Technik und Fertigung gedacht. Entdecken Sie 11 interaktive Branchen-Demos oder 24 ausgearbeitete Übungsprojekte mit Vorgängen und Stunden. Diese Beispiele verwenden fiktive Daten.|CWS is intended for project work in construction, engineering and production. Explore 11 interactive industry demos or 24 worked training projects with tasks and hours. These examples use fictional data.');
  faq=faq.replace(/(<details><summary\b[^>]*>[\s\S]*?<\/summary>)<p\b[^>]*>[\s\S]*?<\/p>/,'$1<p data-branch-counts>'+answer+' '+a(base(l)+'voor-wie/',tr(l,'Branche-demo’s|Branchen-Demos|Industry demos'))+' · '+a(overview,tr(l,'Praktijkvoorbeelden|Praxisbeispiele|Worked examples'))+'</p>');
  if(!faq.includes('data-branch-counts'))throw Error('Missing FAQ branch explanation');
  await writeFile(faqFile,faq);
  console.log('Homepage '+l+': '+blocks.length+' → 7 sections; approved customer statement retained');
 }
 const sitemapFile=path.join(out,'sitemap.xml');let sitemap=await readFile(sitemapFile,'utf8');
 const changed=new Set(languages.flatMap(l=>['','demo/','voor-wie/','veelgestelde-vragen/'].map(s=>base(l)+s)));
 sitemap=sitemap.replace(/<url>([\s\S]*?)<\/url>/g,(all,body)=>{const loc=body.match(/<loc>(.*?)<\/loc>/)?.[1];return loc&&changed.has(new URL(loc).pathname)?'<url>'+body.replace(/<lastmod>.*?<\/lastmod>/,'').replace('</loc>','</loc><lastmod>2026-12-19</lastmod>')+'</url>':all});
 await writeFile(sitemapFile,sitemap);
 await writeFile(path.join(out,'assets/cws-growth/home-focus.css'),`
.home-examples .practice-grid{margin:24px 0}.home-examples .practice-grid article{border:1px solid #d5e0eb;border-radius:12px;padding:24px;background:white}.home-examples h3{margin:0 0 16px;font-size:21px}.home-examples .practice-grid a{color:var(--blue)}.home-examples .practice-grid p{margin:12px 0;color:var(--muted)}
.home-discovery-links{display:flex;flex-wrap:wrap;gap:14px 28px;margin:20px 0}.home-discovery-links a{min-height:44px;display:inline-flex;align-items:center;line-height:1.45}.home-learning{border-top:1px solid var(--line,#d5e0eb);margin-top:24px;padding-top:20px}.home-learning summary{cursor:pointer;font-weight:650;min-height:44px}.home-branch-note{margin-top:24px;margin-bottom:24px;padding:18px 24px;border-left:4px solid var(--blue);background:#edf5fc;border-radius:6px;max-width:950px}.home-branch-note p{font-size:16px;line-height:1.6;margin:8px 0}
[data-home-focus] .purchase-actions .button{white-space:normal;text-align:center;min-height:48px}[data-home-focus] .section{padding-top:56px;padding-bottom:56px}.home-next{text-align:center}.home-next .actions{justify-content:center}.home-examples h2{max-width:900px}
@media(max-width:760px){[data-home-focus] .section{padding-top:36px;padding-bottom:36px}.home-examples .practice-grid{grid-template-columns:1fr}.home-branch-note{width:calc(100% - 40px)}.home-discovery-links{gap:10px 20px}}
`);
}
