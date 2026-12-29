import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {pages} from './r12-copy.mjs';

const escape=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;');
function editAnswer(html,[title,description,h1,lead]){
 const esc=escape;
 assert.match(html,/<h1\b[^>]*>[\s\S]*?<\/h1>/);
 assert.match(html,/<p class="lead"[^>]*>/);
 html=html.replace(/<title\b[^>]*>[^<]+<\/title>/,'<title>'+esc(title)+'</title>')
  .replace(/<meta (name|property)="((?:(?:og|twitter):)?(?:title|description))" content="[^"]*"[^>]*>/g,
    (_,attr,key)=>'<meta '+attr+'="'+key+'" content="'+esc(key.endsWith('title')?title:description)+'">')
  .replace(/<h1\b[^>]*>[\s\S]*?<\/h1>/,'<h1>'+esc(h1)+'</h1>')
  .replace(/<p class="lead"[^>]*>[\s\S]*?<\/p>/,'<p class="lead">'+esc(lead)+'</p>');
 // Keep publisher, breadcrumbs and application identity intact.
 return html.replace(/<script type="application\/ld\+json">([^<]+)<\/script>/g,(block,body)=>{
  const data=JSON.parse(body);
  for(const node of data['@graph']||[data]){
   if(['WebPage','CollectionPage','WebApplication','Article','TechArticle'].includes(node['@type'])){
    if(node.name)node.name=title;
    if(node.headline)node.headline=h1;
    node.description=description;
   }
  }
  return block.replace(body,()=>JSON.stringify(data).replaceAll('<','\\u003c'));
 });
}
export function improveSearch(out){
 const changed=new Set();
 for(const [i,lang] of ['nl','en','de'].entries()){
  const t=s=>s.split('|')[i],root=i?'/'+lang+'/':'/',fn=root+'functies/';
  const guide=fn+t('praktijkgids|field-guide|praxiswissen')+'/';
  const tools=fn+t('gratis-tools|free-tools|kostenlose-tools')+'/';
  const routes={
   steel:root+'voor-wie/staalbouwer/',capacity:fn+'capaciteitsplanning/',
   comparison:fn+t('planning-software-vergelijken|compare-planning-software|planungssoftware-vergleichen')+'/',
   excel:tools+t('excel-planning-template|excel-planning-template|excel-planungsvorlage')+'/',
   multi:guide+t('planning-meerdere-projecten|multi-project-scheduling|multiprojektplanung')+'/',
   install:guide+t('montageplanning-maken|installation-planning|montageplanung-erstellen')+'/'
  };
  function edit(url,transform){
   const f=path.join(out,url.slice(1),'index.html');
   const old=fs.readFileSync(f,'utf8'),s=transform(old);
   assert.notEqual(s,old,'Unchanged page '+url);
   assert.equal((s.match(/<h1\b/g)||[]).length,1,url);
   fs.writeFileSync(f,s);changed.add(url);
  }
  for(const [key,url] of Object.entries(routes))edit(url,s=>editAnswer(s,pages[key][i]));
  // Contextual links belong in the article. Keep resource and demo actions visible.
  function example(url,title,body,links){
   edit(url,html=>{
    const anchors=links.map(([href,label])=>'<a href="'+href+'">'+escape(t(label))+'</a>').join('');
    const content='<section class="r12" data-r12><h2>'+escape(t(title))+'</h2><p>'+escape(t(body))+'</p><div>'+anchors+'</div></section>';
    const marker=html.includes('class="reading-grid"')?'</article>':'</main>';
    assert.ok(html.includes(marker)&&!html.includes('data-r12'),url);
    return html.replace(marker,content+marker).replace('</head>','<link rel="stylesheet" href="/assets/website/r12.css"></head>');
   });
  }
  const g=key=>guide+t(key)+'/';
  const share=fn+t('planning-delen|share-project-schedules|projektplanung-teilen')+'/';
  const team=fn+t('planning-delen-medewerkers|share-schedules-with-employees|planung-mit-mitarbeitern-teilen')+'/';
  const client=fn+t('planning-delen-opdrachtgever|share-schedules-with-clients|planung-mit-auftraggebern-teilen')+'/';
  const calc=tools+t('capaciteitsplanning-rekentool|capacity-planning-calculator|kapazitaetsplanung-rechner')+'/';
  const software=g('projectplanning-software-kiezen|choose-project-planning-software|projektplanungssoftware-auswaehlen');
  const dep=g('projectplanning-afhankelijkheden|project-scheduling-dependencies|projektplanung-abhaengigkeiten');
  const build=g('bouwplanning-aannemer|construction-scheduling-contractor|bauzeitenplan-bauunternehmen');
  const times=g('dag-en-weekcapaciteit|daily-weekly-capacity|tages-und-wochenkapazitaet');
  const workshop=g('werkplaatsplanning-staalbouw|steel-fabrication-workshop-planning|werkstattplanung-stahlbau');
  const xls=[routes.excel+'#downloads','7 Excel-sjablonen en een pdf|7 Excel templates and a PDF|7 Excel-Vorlagen und ein PDF'];
  const project=[routes.multi,'Twee projecten plannen|Schedule two projects|Multiprojektplanung'];
  const fitting=[routes.install,'Montageplanning maken|Schedule installation|Montageplanung erstellen'];
  const templates=[routes.comparison,'Vergelijk 10 pakketten|Compare 10 tools|10 Planungstools vergleichen'];
  example(routes.capacity,'Waar gaat de ploeg op dinsdag heen?|Which job gets the crew on Tuesday?|Wo arbeitet die Kolonne am Dienstag?',
   'Door een vracht te verplaatsen komen vrijdag acht uur vrij. Dat helpt alleen als de acht uur werk van dinsdag ook echt tot vrijdag kunnen wachten. Controleer materiaal en de volgende taak vóór je het weektotaal aanpast.|Moving a delivery frees eight hours on Friday. That only solves Tuesday’s clash if the task can wait. Check the delivery and the next dependent task before changing the weekly total.|Eine spätere Lieferung schafft am Freitag acht freie Stunden. Das hilft am Dienstag nur, wenn der Einsatz bis Freitag warten kann. Prüfen Sie die Anlieferung und den nachfolgenden Vorgang.',
   [project,[times,'Vergelijk dag en week|Compare day and week|Tag und Woche vergleichen'],[team,'Deel de planning met de ploeg|Share with the crew|Plan mit der Kolonne teilen']]);
  example(routes.multi,'Verdeel de tekenuren|Allocate the design hours|Zeichenstunden verteilen',
   'Reserveer maandag tot en met woensdag voor project A. Donderdag en vrijdag blijven samen 16 uur over voor B. Leg de ontbrekende acht uur vast op de eerstvolgende vrije werkdag en controleer de start van productie.|Reserve Monday through Wednesday for A. Thursday and Friday leave 16 hours for B. Book its remaining eight hours on the next available day and check when production can start.|Reservieren Sie Montag bis Mittwoch für A. Donnerstag und Freitag bleiben zusammen 16 Stunden für B. Legen Sie die fehlenden acht Stunden auf den nächsten freien Arbeitstag und prüfen Sie den Fertigungsbeginn.',
   [[calc,'Bereken de bezetting|Calculate capacity|Kapazität berechnen'],[dep,'Afhankelijkheden|Task dependencies|Abhängigkeiten'],[client,'Deel een nieuwe datum|Share a new date|Neuen Termin mitteilen']]);
  example(routes.install,'Een dag vóór de montage|One day before installation|Am Tag vor der Montage',
   'Controleer maandagmiddag de vrachtlijst per bouwdeel. Ontbreekt het eerste vak, reserveer de ploeg dan pas voor het tweede vak nadat de werkvoorbereider de aangepaste volgorde heeft bevestigd.|Check Monday’s load list by bay. If the first bay is missing, confirm the revised sequence with the planner before moving the crew to the second bay.|Prüfen Sie am Montag die Ladeliste je Bauabschnitt. Fehlt der erste Abschnitt, klären Sie die geänderte Reihenfolge mit der Arbeitsvorbereitung, bevor Sie die Kolonne umplanen.',
   [xls,[workshop,'Werkplaatsplanning|Workshop schedule|Werkstattplanung'],[share,'Deel de wijziging|Share a change|Planänderung teilen']]);
  example(workshop,'Wat hoort bij vracht 1?|What goes on the first truck?|Was gehört auf den ersten Lkw?',
   'Neem de montagevolgorde over op de laadlijst. Noteer per merk de geplande vrijgave en het vrachtnummer. Zo zie je vóór het laden of een ontbrekend onderdeel de eerste montagedag raakt.|Use the erection sequence to prepare the load list. Record the planned release and load number for each mark to spot missing pieces before dispatch.|Übertragen Sie die Montagereihenfolge in die Ladeliste. Erfassen Sie Freigabetermin und Ladungsnummer je Position. So erkennen Sie vor dem Versand, ob ein Teil für den ersten Montagetag fehlt.',
   [[routes.steel,'Planningssoftware voor staalbouw|Steel fabrication scheduling|Planungssoftware für Stahlbau'],fitting]);
  example(routes.comparison,'Controleer je keuze met de ploeg|Check the shortlist with your crew|Auswahl mit dem Team prüfen',
   'Laat de uitvoerder de nieuwe datum op zijn telefoon opzoeken. Vraag daarna welke taak is verschoven en of hij de vorige revisie kan herkennen. Noteer per pakket hoeveel uitleg hij nodig had.|Ask a supervisor to find the new date on a phone. Which task moved? Can they identify the previous revision? Record how much help they needed with each product.|Lassen Sie den Bauleiter den neuen Termin auf dem Handy suchen. Welche Aufgabe wurde verschoben? Ist der alte Stand erkennbar? Notieren Sie je Programm, welche Hilfe nötig war.',
   [[software,'Vijf selectiecriteria|Five selection criteria|Fünf Auswahlkriterien'],[g('planning-wijzigingen-beheren|manage-schedule-changes|planungsaenderungen-verwalten'),'Revisies beheren|Manage revisions|Änderungen verwalten'],project]);
  example(software,'Welke werkwijze past?|Which workflow fits?|Welche Arbeitsweise passt?',
   'Vergelijk een losse lijst en een gedeeld plan met dezelfde projecttaken. Tel hoeveel kopieën je moet bijwerken als de einddatum verschuift. Vraag ook wie de nieuwe datum mag publiceren.|Compare a standalone list and a shared plan using the same tasks. Count the copies that need updating when a deadline moves. Check who can publish the new date.|Vergleichen Sie eine Liste und einen gemeinsamen Plan mit denselben Aufgaben. Zählen Sie, wie viele Kopien bei einer Terminänderung zu ändern sind. Wer darf den neuen Termin freigeben?',
   [[guide+'excel/','Plannen in Excel|Planning in Excel|Mit Excel planen'],[guide+'monday-com/','monday.com|monday.com|monday.com'],[guide+'teamleader-focus/','Teamleader Focus|Teamleader Focus|Teamleader Focus'],templates]);
  example(fn+'projectplanning/','De volgende taak kan nog niet starten|The next task cannot start yet|Der nächste Vorgang muss warten',
   'De tekening is klaar, maar de opdrachtgever heeft de maatvoering nog niet bevestigd. Zet de goedkeuring als aparte mijlpaal vóór productie. Zo blijft de oorzaak van uitstel zichtbaar.|The drawing is ready, but the client has yet to confirm dimensions. Add approval as a milestone before production so everyone can see what is holding up the work.|Die Zeichnung ist fertig, der Auftraggeber hat die Maße noch nicht bestätigt. Planen Sie die Freigabe als eigenen Meilenstein vor der Fertigung ein.',
   [[dep,'Taken koppelen|Link tasks|Vorgänge verknüpfen'],[build,'Bouwplanning als voorbeeld|Construction example|Beispiel für einen Bauzeitenplan'],[g('gantt-diagram-maken|make-a-gantt-chart|gantt-diagramm-erstellen'),'Gantt-diagram maken|Create a Gantt chart|Gantt-Diagramm erstellen'],templates]);
  example(fn+'modules/planbord/','Eén bord, twee doelgroepen|One board, two audiences|Ein Plan, zwei Zielgruppen',
   'De ploeg wil de indeling voor morgen zien. De opdrachtgever heeft genoeg aan de nieuwe opleverdatum. Controleer vóór het delen welke planning en welke details voor ieder van hen nodig zijn.|The crew needs tomorrow’s assignments. The client needs the handover date. Check which plan and details each person needs before sharing.|Die Kolonne braucht die Einteilung für morgen, der Auftraggeber den Übergabetermin. Prüfen Sie vor der Freigabe, wer welche Details benötigt.',
   [[team,'Voor medewerkers|For employees|Für Mitarbeiter'],[client,'Voor opdrachtgevers|For clients|Für Auftraggeber'],[fn+'modules/instellingen/','Instellingen|Settings|Einstellungen']]);
  example(build,'Van weekplanning naar dagplanning|From weeks to days|Vom Wochenplan zum Tagesplan',
   'Bel de installateur vóór de wanden sluiten. Noteer wanneer de laatste aansluitingen zijn gecontroleerd en geef de stukadoor daarna de definitieve startdag.|Call the installer before closing walls. Record when the final connections have been checked, then confirm the plasterer’s start date.|Klären Sie vor dem Schließen der Wände mit dem Installateur, wann die letzten Anschlüsse geprüft sind. Bestätigen Sie dann den Starttermin für den Verputzer.',
   [xls,[share,'Integrale planning in de bouw|Integrated construction scheduling|Gewerkeübergreifende Bauplanung'],[client,'Afstemmen met onderaannemers|Coordinate with subcontractors|Nachunternehmen einbinden'],[g('planning-installatiebedrijf|installation-contractor-scheduling|planung-installationsbetrieb'),'Installatiewerk plannen|Plan installation work|Installation planen'],[g('planning-engineering|engineering-team-scheduling|engineering-kapazitaetsplanung'),'Engineering plannen|Plan engineering|Engineering planen']]);
 }
 fs.copyFileSync(new URL('./r12.css',import.meta.url),path.join(out,'assets/website/r12.css'));
 const sitemap=path.join(out,'sitemap.xml');
 if(fs.existsSync(sitemap))fs.writeFileSync(sitemap,fs.readFileSync(sitemap,'utf8').replace(/<url>\s*<loc>(.*?)<\/loc>[\s\S]*?<\/url>/g,(entry,loc)=>{
  if(!changed.has(new URL(loc).pathname))return entry;
  const stamp='<lastmod>2026-12-27</lastmod>';
  return entry.includes('<lastmod>')?entry.replace(/<lastmod>.*?<\/lastmod>/,stamp):entry.replace('</loc>','</loc>'+stamp);
 }));
 console.log('R12: '+changed.size+' localized answers and practical examples.');
}
