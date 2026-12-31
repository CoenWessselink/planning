import {exampleProject,EXAMPLE_ASSET_VERSION} from '../../website/example-project.mjs';
import {readFile,writeFile,readdir} from 'node:fs/promises';
import path from 'node:path';
import {sections} from './home-focus.mjs';
import {projectOverview} from '../../website/home-planning.mjs';
import {practicePath,specialSlugs} from './practice.mjs';

const langs=['nl','de','en'];
const tr=(l,s)=>s.split('|')[langs.indexOf(l)];
const prefix=l=>l==='nl'?'/':'/'+l+'/';
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
export const workflowSteps=[
 {route:'/functies/modules/projecten/',name:'Project|Projekt|Project',title:'Project aanmaken|Projekt anlegen|Create a project',question:'Wat moet er gebeuren?|Was ist zu erledigen?|What needs to be done?',copy:'Leg het werk vast: projectnaam, klant, gewenste opleverdatum en geraamde uren.|Arbeit erfassen: Projektname, Kunde, gewünschter Fertigstellungstermin und geschätzte Stunden.|Define the work: project name, client, target completion date and estimated hours.',result:'Een herkenbaar project met een duidelijk doel.|Ein klar benanntes Projekt mit einem eindeutigen Ziel.|An identifiable project with a clear goal.',icon:'M3 7h7l2 3h9v10H3z M3 7V4h7l2 3'},
 {route:'/functies/projectplanning/',name:'Projectplanning|Projektplanung|Project scheduling',title:'Projectplanning maken|Projektplan erstellen|Build the project schedule',question:'Wanneer voeren we het uit?|Wann wird die Arbeit ausgeführt?|When will we do the work?',copy:'Verdeel het project in fasen en taken. Plan datums, afhankelijkheden en benodigde uren per afdeling. Gantt is de tijdlijnweergave.|Projekt in Phasen und Vorgänge gliedern. Termine, Abhängigkeiten und benötigte Abteilungsstunden planen. Gantt ist die Zeitachsenansicht.|Break the project into phases and tasks. Schedule dates, dependencies and required departmental hours. Gantt is the timeline view.',result:'Een planning met volgorde, datums en uren.|Ein Plan mit Reihenfolge, Terminen und Stunden.|A schedule with a sequence, dates and hours.',icon:'M4 3v18h17 M8 6h7 M11 11h9 M15 16h6'},
 {route:'/functies/capaciteitsplanning/',name:'Capaciteit|Kapazität|Capacity',title:'Capaciteit controleren|Kapazität prüfen|Check capacity',question:'Is de planning haalbaar?|Ist der Plan machbar?|Is the schedule feasible?',copy:'Vergelijk met de optionele module Capaciteit de benodigde en beschikbare uren. Neem ander projectwerk, de werkweek en afwezigheid mee. Stuur bij waar het knelt.|Mit der optionalen Kapazität benötigte und verfügbare Stunden vergleichen. Andere Projekte, Arbeitswoche und Abwesenheiten berücksichtigen. Engpässe korrigieren.|Compare required and available hours with the optional Capacity add-on. Include other projects, the working week and absences. Adjust where capacity is tight.',result:'Zicht op overbelasting en beschikbare ruimte.|Überblick über Überlastung und freie Kapazität.|Visibility of overload and available capacity.',icon:'M4 20V9h3v11 M11 20V4h3v16 M18 20v-7h3v7 M2 20h21'},
 {route:'/functies/modules/planbord/',name:'Planbord|Plantafel|Planning board',title:'Werk verdelen op het planbord|Arbeit auf der Plantafel verteilen|Allocate work on the planning board',question:'Wie voert welk werk uit?|Wer übernimmt welche Arbeit?|Who will do each job?',copy:'Open de optionele module Planbord. Verdeel het werk over medewerkers, ploegen, machines en middelen voor de gekozen dag of week. Stem de concrete inzet af op de projectplanning.|Die optionale Plantafel öffnen. Arbeit für den gewählten Tag oder die Woche auf Mitarbeiter, Kolonnen, Maschinen und Betriebsmittel verteilen. Konkreten Einsatz mit dem Projektplan abstimmen.|Open the optional Planning board add-on. Allocate work to people, crews, machines and equipment for the selected day or week. Align the detailed assignments with the project schedule.',result:'Een concrete werkverdeling voor de uitvoering.|Eine konkrete Arbeitsverteilung für die Ausführung.|A concrete allocation of work for delivery.',icon:'M3 4h18v16H3z M3 9h18 M9 9v11 M15 9v11 M11 12h2 M5 16h2 M17 14h2'}
];
const fullRoutes=new Set(['/','/functies/','/functies/projectplanning/','/functies/capaciteitsplanning/','/functies/modules/projecten/','/functies/modules/gantt/','/functies/modules/capaciteit/','/functies/modules/planbord/']);
export function workflowKind(route,l){
 const base=route.replace(/^\/(?:de|en)(?=\/)/,'');
 if(fullRoutes.has(base))return 'full';
 if(base.startsWith('/voor-wie/')||['/demo/','/demo/project-plannen/','/demo/capaciteit/','/demo/bedrijf-inrichten/','/veelgestelde-vragen/'].includes(base))return 'compact';
 if(route===practicePath(l)||route===practicePath(l,specialSlugs[l][1]))return 'compact';
 // Only worked projects get the workflow reminder, never the customer statement.
 const root=practicePath(l);if(route.startsWith(root)&&!route.includes(specialSlugs[l][0]))return 'compact';
 return null;
}
function render(l,kind,route){
 const t=s=>tr(l,s),full=kind==='full';
 const heading=t('Van project naar een haalbare werkplanning|Vom Projekt zum machbaren Arbeitsplan|From project to a feasible work schedule');
 const intro=t('Plan een project in Gantt en deel taken met partners. Dit voorbeeld laat ook de twee betaalde uitbreidingen Capaciteit en Planbord zien.|Planen Sie ein Projekt in Gantt und teilen Sie Aufgaben mit Partnern. Dieses Beispiel zeigt auch die kostenpflichtigen Erweiterungen Kapazität und Plantafel.|Plan a project in Gantt and share tasks with partners. This example also shows the two paid add-ons, Capacity and Planning board.');
 const cards=workflowSteps.map((s,i)=>{
  const href=prefix(l)+s.route.slice(1),active=route===href;
  return '<li class="cws-wf-step'+(active?' is-current':'')+'" data-workflow-step="'+(i+1)+'"><span class="cws-wf-number">'+(i+1)+'</span>'+(full?'<svg class="cws-wf-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+s.icon+'"/></svg>':'')+'<'+(full?'h3':'span')+' class="cws-wf-name"><a href="'+href+'"'+(active?' aria-current="page"':'')+'>'+esc(t(full?s.title:s.name))+'</a></'+(full?'h3':'span')+'>'+(full?'<p class="cws-wf-question">'+esc(t(s.question))+'</p><p>'+esc(t(s.copy))+'</p><p class="cws-wf-result">'+esc(t(s.result))+'</p>':'')+'</li>';
 }).join('');
 const example=exampleProject(l);
 const caseNote='<p class="cws-wf-case" data-example-case="'+example.id+'">'+esc(example.name)+' · '+example.dateLabel+' · '+example.capacity.required+' '+t('mensuren benodigd|Personenstunden Bedarf|person-hours required')+'</p>';
 const feedback=t('Verandert er iets? Controleer opnieuw wat dit betekent voor de planning en bezetting. Gebruik dezelfde projecten, taken en uren als uitgangspunt in alle vier de weergaven.|Ändert sich etwas? Folgen für Terminplan und Auslastung erneut prüfen. In allen vier Ansichten dieselben Projekte, Vorgänge und Stunden als Grundlage verwenden.|Something changed? Recheck the effect on the schedule and workload. Use the same projects, tasks and hours as the basis in all four views.');
 const pictures=full&&['/','/functies/'].includes(route.replace(/^\/(?:de|en)(?=\/)/,''))?'<div class="cws-wf-screens">'+[
  {kind:'gantt',src:'/assets/website/planning-gantt-'+l+'.webp'+EXAMPLE_ASSET_VERSION,original:'/assets/website/planning-gantt-'+l+'.png'+EXAMPLE_ASSET_VERSION,width:1680,height:800,title:t('Projectplanning · Gantt|Projektplanung · Gantt|Project scheduling · Gantt'),desc:t('Fasen en taken op één tijdlijn.|Phasen und Vorgänge auf einer Zeitachse.|Phases and tasks on one timeline.')},
  {kind:'board',src:'/assets/website/planning-planbord-'+l+'.png'+EXAMPLE_ASSET_VERSION,original:'/assets/website/planning-planbord-'+l+'.png'+EXAMPLE_ASSET_VERSION,width:1390,height:512,title:t('Planbord · werk verdelen|Plantafel · Arbeit verteilen|Planning board · allocate work'),desc:t('Een weergave voor de concrete inzet.|Eine Ansicht für den konkreten Einsatz.|A view for detailed assignments.')},
  {kind:'mobile',src:'/assets/website/planning-gantt-mobile-'+l+'.png'+EXAMPLE_ASSET_VERSION,original:'/assets/website/planning-gantt-mobile-'+l+'.png'+EXAMPLE_ASSET_VERSION,width:390,height:844,title:t('Mobiele Gantt|Mobiles Gantt|Mobile Gantt'),desc:t('De weekplanning op je telefoon.|Der Wochenplan auf dem Smartphone.|The weekly schedule on your phone.')}
 ].map(s=>'<figure><a data-product-view="'+s.kind+'" href="'+s.original+'" aria-label="'+esc(t('Vergroot productbeeld|Produktansicht vergrößern|Enlarge product view')+': '+s.title)+'"><img src="'+s.src+'" width="'+s.width+'" height="'+s.height+'" loading="lazy" decoding="async" alt="'+esc(s.title+' — '+s.desc)+'"></a><figcaption><strong>'+esc(s.title)+'</strong><span>'+esc(s.desc)+' '+t('Productbeeld met fictieve demogegevens.|Produktansicht mit fiktiven Demodaten.|Product view with fictional demo data.')+'</span></figcaption></figure>').join('')+'</div>':'';
 return '<section class="cws-workflow '+(full?'section cws-wf-full':'cws-wf-compact')+'" id="werkwijze" data-cws-workflow="20261219-r01" aria-labelledby="cws-workflow-title"><div class="container"><div class="cws-wf-heading"><p class="cws-wf-eyebrow">'+t('Eén samenhangende werkwijze|Ein zusammenhängender Ablauf|One connected workflow')+'</p><h2 id="cws-workflow-title">'+heading+'</h2>'+(full?'<p class="cws-wf-intro">'+intro+'</p>':'')+'</div>'+(full?caseNote:'')+'<ol class="cws-wf-steps">'+cards+'</ol><p class="cws-wf-feedback"><span aria-hidden="true">↻</span> '+feedback+'</p>'+(route===prefix(l)?projectOverview(l,true):'')+pictures+'</div></section>';
}
export async function addWorkflow(out){
 const manifest=JSON.parse(await readFile(new URL('../../website/pages.json',import.meta.url),'utf8'));
 const privateRoutes=new Set(manifest.filter(p=>p.private).map(p=>p.path));const changed=new Set();let full=0,compact=0,headers=0;
 for(const name of await readdir(out,{recursive:true})){
  if(name!=='index.html'&&!name.endsWith(path.sep+'index.html'))continue;
  const route='/'+name.split(path.sep).join('/').replace(/index\.html$/,'');
  const l=route.startsWith('/de/')?'de':route.startsWith('/en/')?'en':'nl',bare=route.replace(/^\/(?:de|en)(?=\/)/,'');
  if(privateRoutes.has(bare))continue;
  const file=path.join(out,name);let html=await readFile(file,'utf8');if(!/class="site-header(?:\s[^"]*)?"/.test(html))continue;
  // Remove the previous translation binding so hydration cannot restore an old
  // menu label. Keep the public functions route and its selected-language path.
  html=html.replace(/<header\b[\s\S]*?<\/header>/,header=>header.replace(new RegExp('<a\\b[^>]*href="'+prefix(l)+'functies/"[^>]*>[\\s\\S]*?<\\/a>'),'<a href="'+prefix(l)+'functies/#werkwijze">'+tr(l,'Werkwijze|Ablauf|Workflow')+'</a>'));
  html=html.replace(/<footer\b[\s\S]*?<\/footer>/,footer=>{
   const projectLink='<a href="'+prefix(l)+'functies/modules/projecten/">'+tr(l,'Projecten|Projekte|Projects')+'</a>';
   const boardLink='<a href="'+prefix(l)+'functies/modules/planbord/">'+tr(l,'Planbord|Plantafel|Planning board')+'</a>';
   footer=footer.replace(new RegExp('<a\\b[^>]*href="'+prefix(l)+'functies/projectplanning/"[^>]*>'),tag=>projectLink+tag);
   footer=footer.replace(new RegExp('<a\\b[^>]*href="'+prefix(l)+'functies/capaciteitsplanning/"[^>]*>[\\s\\S]*?<\\/a>'),tag=>tag+boardLink);
   return footer;
  });
  headers++;
  const kind=workflowKind(route,l);
  if(kind){
   const block=render(l,kind,route);
   if(bare==='/'){
    const main=html.match(/<main\b[^>]*>([\s\S]*?)<\/main>/)?.[1],parts=sections(main||'');
    if(parts.length!==7||!parts[3].includes('class="feature-grid"'))throw Error('Homepage workflow anchor changed');
    html=html.replace(main,[parts[0],block,parts[1],parts[2],...parts.slice(4)].join('\n'));
   }else if(bare==='/functies/'){
    // The full workflow is the introduction to the existing feature catalogue.
    const main=html.match(/<main\b[^>]*>([\s\S]*?)<\/main>/)?.[1],parts=sections(main||'');
    if(!parts.length)throw Error('Missing feature hero');
    const lead=tr(l,'In Gantt nodigt u partners uit en spreekt u uitvoeringsdatums af. Capaciteit en Planbord zijn afzonderlijke betaalde uitbreidingen.|In Gantt laden Sie Partner ein und stimmen Ausführungstermine ab. Kapazität und Plantafel sind separat buchbare, kostenpflichtige Erweiterungen.|Use Gantt to invite partners and agree on dates. Capacity and Planning board are separate paid add-ons.');
    const hero=parts[0].replace(/<p class="lead"[^>]*>[\s\S]*?<\/p>/,'<p class="lead">'+lead+'</p>');
    html=html.replace(parts[0],hero+block);
   }else html=html.replace('</main>',block+'</main>');
   if(kind==='full')full++;else compact++;
   html=html.replace('</head>','<link rel="stylesheet" href="/assets/cws-growth/workflow.css?v=20261219-r02"></head>');
   changed.add(route);
  }
  // Add a practical FAQ answer; it describes the recommended working order,
  // without promising automatic optimisation or assigning a new app feature.
  if(bare==='/veelgestelde-vragen/')html=html.replace('<div class="faq-list">','<div class="faq-list"><details><summary>'+tr(l,'In welke volgorde werk ik met CWS Planning?|In welcher Reihenfolge arbeite ich mit CWS Planning?|In what order should I use CWS Planning?')+'</summary><p>'+tr(l,'In Gantt nodigt u partners uit en spreekt u uitvoeringsdatums af. Capaciteit en Planbord zijn afzonderlijke betaalde uitbreidingen.|In Gantt laden Sie Partner ein und stimmen Ausführungstermine ab. Kapazität und Plantafel sind separat buchbare, kostenpflichtige Erweiterungen.|Use Gantt to invite partners and agree on dates. Capacity and Planning board are separate paid add-ons.')+'</p></details>');
  await writeFile(file,html);
 }
 await writeFile(path.join(out,'assets/cws-growth/workflow.css'),await readFile(new URL('./workflow.css',import.meta.url),'utf8'));
 const sitemapFile=path.join(out,'sitemap.xml');let sitemap=await readFile(sitemapFile,'utf8');
 sitemap=sitemap.replace(/<url>([\s\S]*?)<\/url>/g,(all,body)=>{const loc=body.match(/<loc>(.*?)<\/loc>/)?.[1];return loc&&changed.has(new URL(loc).pathname)?'<url>'+body.replace(/<lastmod>.*?<\/lastmod>/,'').replace('</loc>','</loc><lastmod>2026-12-19</lastmod>')+'</url>':all});
 await writeFile(sitemapFile,sitemap);
 if(full!==24||compact!==132||headers!==297)throw Error('Unexpected public workflow inventory: '+JSON.stringify({full,compact,headers}));
 console.log('Workflow published: '+full+' full pages, '+compact+' compact pages, '+headers+' public navigation headers');
}
