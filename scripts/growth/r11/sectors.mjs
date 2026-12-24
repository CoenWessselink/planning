// Localized sector guides reuse the website's real shell and language selector.
// Generated after the public pages have been assembled, before release validation.
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
assert(process.argv[2], 'Usage: node sectors.mjs <dist-root>');
const root=path.resolve(process.argv[2]);
const read=file=>fs.readFileSync(path.join(root,file),'utf8');
const write=(file,value)=>{
  const out=path.join(root,file);
  fs.mkdirSync(path.dirname(out),{recursive:true});
  fs.writeFileSync(out,value);
};
const esc=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;');
const languages=['nl','de','en'];
const prefix=l=>l==='nl'?'':'/'+l;
const hub='/voor-wie/';
const guide=slug=>hub+slug+'/';
const localized=(s,i)=>s.split('|')[i];
const entries=[
  {
    slug:'evenementen',start:8,limit:13,crew:[3,2,2,1],dur:[1,2,1,1],
    name:'Evenementen|Veranstaltungen|Events',
    title:'Personeelsplanning voor evenementen|Personalplanung für Veranstaltungen|Event crew scheduling',
    intro:'De deuren gaan om 13.00 uur open. Hoe verdeel je de opbouw, de geluidstest en de overdracht zodat de zaal op tijd klaar is?|Einlass ist um 13 Uhr. Wie verteilen Sie Aufbau, Tonprobe und Übergabe, damit der Saal rechtzeitig fertig ist?|Doors open at 13:00. How do you coordinate the load-in, sound check and handover so the hall is ready on time?',
    tasks:[
      'Podiumdelen lossen|Bühnenteile entladen|Unload staging',
      'Podium opbouwen|Bühne aufbauen|Build stage',
      'Geluid testen|Tonprobe|Sound check',
      'Zaal overdragen|Saal übergeben|Hand over hall'
    ],
    heading:'De vrachtwagen komt een uur later|Der Lkw kommt eine Stunde später|The truck arrives an hour late',
    fix:'De technici kunnen pas testen als het podium staat. Reserveer de laadplek een uur eerder als dat kan, of spreek met de locatie af welke podiumdelen de avond ervoor al naar binnen mogen. Leg vast wie de zaal vrijgeeft voor het publiek.|Die Tonprobe kann erst beginnen, wenn die Bühne steht. Reservieren Sie die Ladezone möglichst eine Stunde früher oder vereinbaren Sie mit dem Veranstalter, welche Teile schon am Vorabend in den Saal dürfen. Legen Sie fest, wer den Saal für den Einlass freigibt.|The sound check needs a finished stage. Reserve the loading bay an hour earlier if possible, or agree with the venue which parts can be brought inside the night before. Assign responsibility for releasing the hall to the audience.',
    method:'Maak per evenement een project. Plan de ploeg per taak, zet de opening als vast beslismoment in de planning en deel de nieuwe volgorde met de locatiemanager. Plan de afbouw apart, zodat je de avondploeg niet dubbel inzet.|Legen Sie pro Veranstaltung ein Projekt an. Ordnen Sie jeder Aufgabe ein Team zu, halten Sie den Einlass als festen Termin fest und teilen Sie den neuen Ablauf mit der Hallenleitung. Planen Sie den Abbau getrennt, damit Sie die Abendcrew nicht doppelt einteilen.|Create one project per event. Assign a crew to each task, record the opening as a fixed deadline and share the sequence with the venue manager. Schedule dismantling separately to avoid booking the evening crew twice.'
  },
  {
    slug:'verhuur',start:9,limit:15,crew:[2,1,2,1],dur:[1,1,2,1],
    name:'Materieelverhuur|Gerätevermietung|Equipment rental',
    title:'Materieelplanning voor verhuurbedrijven|Einsatzplanung für die Gerätevermietung|Equipment rental scheduling',
    intro:'Een set machines komt om 09.00 uur terug en is om 15.00 uur opnieuw nodig. Hoeveel tijd blijft er over voor controle en onderhoud?|Ein Maschinensatz kommt um 9 Uhr zurück und wird um 15 Uhr wieder gebraucht. Wie viel Zeit bleibt für Prüfung und Wartung?|A set of machines returns at 09:00 and is needed again at 15:00. How much time can you allow for inspection and servicing?',
    tasks:[
      'Retour innemen|Rückgabe annehmen|Receive equipment',
      'Onderdelen tellen|Teile zählen|Count accessories',
      'Reinigen en inspecteren|Reinigen und prüfen|Clean and inspect',
      'Set klaarzetten|Geräte bereitstellen|Stage equipment'
    ],
    heading:'De retour loopt uit|Die Rückgabe verzögert sich|The return is delayed',
    fix:'Eén uur vertraging past precies. Bij twee uur vertraging heb je een andere set of een nieuwe afhaaltijd nodig. Maak de inspectie niet korter om een reservering te redden. Laat de werkplaats de vrijgave bevestigen voordat je de set inplant.|Eine Stunde Verspätung passt gerade noch. Bei zwei Stunden brauchen Sie Ersatzgeräte oder einen neuen Abholtermin. Kürzen Sie die Prüfung nicht. Lassen Sie sich die Freigabe von der Werkstatt bestätigen, bevor Sie die Geräte wieder einplanen.|One hour of delay uses all available slack. With two hours of delay, arrange a substitute set or a later pickup. Keep the full inspection slot. Have the workshop confirm release before you reassign the equipment.',
    method:'Plan de machine als middel en de controleur als medewerker. Maak aparte taken voor retour, inspectie en uitgifte. Laat contracten, facturen en voorraad in je verhuuradministratie staan en gebruik het planbord om de overdracht te organiseren.|Planen Sie das Gerät als Ressource und den Prüfer als Mitarbeiter ein. Trennen Sie Rückgabe, Prüfung und Ausgabe. Verträge, Rechnungen und Bestände bleiben in der Mietverwaltung. Nutzen Sie die Plantafel für die Übergabe.|Assign the machine as a resource and the inspector as a team member. Use separate tasks for returns, inspection and dispatch. Keep contracts, invoices and stock in your rental system and use the planning board to organise handovers.'
  },
  {
    slug:'logistiek',start:6,limit:12,crew:[2,3,1,2],dur:[1,2,1,2],
    name:'Logistiek en magazijn|Logistik und Lager|Warehouse logistics',
    title:'Personeelsplanning voor het magazijn|Personaleinsatzplanung im Lager|Warehouse staff scheduling',
    intro:'Een uitgaande vracht moet om 12.00 uur vertrekken. Stem het verzamelen, de controle en het laden af op de bezetting van het laadperron.|Eine Lieferung muss das Lager um 12 Uhr verlassen. Stimmen Sie Kommissionierung, Prüfung und Verladung mit der Belegung der Rampe ab.|An outbound load must leave at noon. Coordinate picking, checks and loading around the availability of the loading bay.',
    tasks:[
      'Picklijsten verdelen|Picklisten verteilen|Assign picking lists',
      'Orders verzamelen|Kommissionieren|Pick orders',
      'Zending controleren|Sendung prüfen|Check shipment',
      'Vrachtwagen laden|Lkw beladen|Load truck'
    ],
    heading:'Het laadperron is nog bezet|Die Rampe ist noch belegt|The loading bay is still occupied',
    fix:'De laatste twee uur heb je tegelijk een laadperron en twee medewerkers nodig. Een extra orderpicker lost een tekort aan laadruimte niet op. Reserveer een tweede perron of stem een ander vertrekmoment af met de vervoerder.|Für die letzten zwei Stunden brauchen Sie gleichzeitig eine Rampe und zwei Mitarbeiter. Ein weiterer Kommissionierer schafft keine freie Rampe. Reservieren Sie eine zweite Rampe oder stimmen Sie eine andere Abfahrt mit dem Frachtführer ab.|The last two hours require a loading bay and two people at the same time. An extra picker cannot free a bay. Reserve another bay or agree a different departure time with the carrier.',
    method:'Plan de uitgaande vracht als project en het perron als middel. Zet de ploeg per taak op het planbord. Vergelijk de benodigde uren met de beschikbare uren van de vroege dienst. Houd ritvolgorde en actuele voorraad in je transport- en magazijnsysteem.|Planen Sie die Sendung als Projekt und die Rampe als Ressource. Ordnen Sie die Schicht den Aufgaben zu. Vergleichen Sie den Stundenbedarf mit den verfügbaren Stunden der Frühschicht. Touren und Bestände führen Sie weiter im Transport- und Lagerverwaltungssystem.|Set up the shipment as a project and the loading bay as a resource. Assign workers by task on the planning board. Compare the hours needed with early shift capacity. Continue to manage routing and inventory in your transport and warehouse systems.'
  },
  {
    slug:'schoonmaak',start:16,limit:22,crew:[2,2,1,1],dur:[1,2,1,1],
    name:'Schoonmaak|Gebäudereinigung|Cleaning services',
    title:'Personeelsplanning voor schoonmaakbedrijven|Einsatzplanung für Reinigungsfirmen|Staff scheduling for cleaning companies',
    intro:'Twee kantoren delen één schoonmaakploeg. Het tweede pand sluit om 22.00 uur. Past de reistijd nog tussen de twee opdrachten?|Ein Reinigungsteam betreut zwei Büros. Das zweite Gebäude schließt um 22 Uhr. Reicht die Zeit für die Fahrt zwischen den Einsätzen?|One cleaning team covers two offices. The second building closes at 22:00. Is there enough time to travel between jobs?',
    tasks:[
      'Kantoor A gereedmaken|Büro A vorbereiten|Prepare office A',
      'Kantoor A reinigen|Büro A reinigen|Clean office A',
      'Reis naar kantoor B|Fahrt zu Büro B|Travel to office B',
      'Kantoor B reinigen|Büro B reinigen|Clean office B'
    ],
    heading:'Eén medewerker rijdt door|Eine Person fährt weiter|One team member continues',
    fix:'De eerste drie uur werken twee mensen samen. Daarna gaat één medewerker naar kantoor B. Dat zijn acht personeelsuren in vijf klokuren. Bij een latere sleuteloverdracht kun je de tweede locatie door een andere ploeg laten starten.|Zwei Personen arbeiten drei Stunden zusammen. Dann fährt eine Person zu Büro B. Das ergibt acht Personenstunden in fünf Zeitstunden. Verzögert sich die Schlüsselübergabe, kann ein anderes Team am zweiten Standort beginnen.|Two people work together for the first three hours. One then continues to office B. That adds up to eight staff hours in five elapsed hours. If key collection is delayed, another crew could start at the second site.',
    method:'Maak voor elk pand een eigen project. Plan de reistijd als aparte taak voor de medewerker die doorrijdt. Controleer per medewerker hoeveel tijd er overblijft en deel alleen de relevante planning met de contactpersoon van de locatie.|Legen Sie für jedes Gebäude ein Projekt an. Tragen Sie die Fahrt als eigene Aufgabe für die weiterfahrende Person ein. Prüfen Sie die verbleibende Zeit je Mitarbeiter und teilen Sie den jeweiligen Plan mit dem Ansprechpartner vor Ort.|Create a separate project for each building. Assign travel as its own task to the person going to the second office. Check each worker’s remaining time and share the relevant schedule with the site contact.'
  }
];
const routeList=entries.map(e=>guide(e.slug));
const config=(html,pagePath)=>html.replace(/(<script [^>]*id="cws-public-config"[^>]*>)([^<]+)<\/script>/,(_,tag,data)=>{
  const cfg=JSON.parse(data);
  cfg.localizedRoutes=[...new Set([...cfg.localizedRoutes,...routeList])];
  if(pagePath) cfg.pagePath=pagePath;
  return tag+JSON.stringify(cfg).replaceAll('<','\\u003c')+'</script>';
});
const style=`<style>
.g24-block{padding:clamp(28px,4vw,55px) 0;color:var(--ink,#102338);overflow-wrap:anywhere}
.g24-block h2{font-size:clamp(1.45rem,2.4vw,2.05rem);line-height:1.26;letter-spacing:-.03em;margin:0 0 .7em}
.g24-block p{margin:0 0 1em;color:#43566d;line-height:1.7;max-width:76ch}
.g24-tiles{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,218px),1fr));gap:16px}
.g24-tiles a{display:flex;flex-direction:column;gap:12px;padding:20px;border:1px solid #d5e0ed;background:white;border-radius:12px;text-decoration:none;color:inherit}
.g24-tiles a:is(:hover,:focus-visible){border-color:var(--blue,#176be8);box-shadow:0 6px 15px #1a3b6010}
.g24-tiles strong{color:#125abc;font-size:1.1rem;line-height:1.4}
.g24-tiles span{font-size:.92rem;line-height:1.6;color:#41536a}
.g24-panels{display:grid;grid-template-columns:1.32fr 1fr;gap:clamp(20px,4vw,52px);align-items:start}
.g24-panels>*{min-width:0}
.g24-plan{padding:clamp(16px,2.5vw,30px);border:1px solid #d9e3f0;border-radius:14px;background:white;box-shadow:0 10px 24px #0f336508}
.g24-plan fieldset{margin:0;padding:0;border:0;min-width:0}
.g24-plan legend{font-weight:bold;font-size:.94rem;margin-bottom:8px}
.g24-plan label{display:inline-flex;align-items:center;gap:6px;cursor:pointer;background:#edf4ff;padding:8px 12px;border-radius:6px;margin:0 6px 8px 0}
.g24-plan label:has(input:checked){color:white;background:#165dbb}
.g24-plan input{width:16px;height:16px;accent-color:#123157}
.g24-plan ol{list-style:none;padding:0;margin:8px 0 16px}
.g24-plan li{border-bottom:1px solid #e3eaf3;padding:.7rem 0;display:grid;grid-template-columns:1fr auto;gap:.3rem .6rem;font-size:.95rem;line-height:1.45}
.g24-plan li small{font-size:.88rem;color:#4e6278}
.g24-plan time{font-weight:600;white-space:nowrap;font-variant-numeric:tabular-nums}
.g24-rail{grid-column:1/-1;background:#edf2f8;height:8px;border-radius:4px;position:relative;margin:4px 0}
.g24-rail b{position:absolute;height:100%;border-radius:4px;background:#1a68d7}
.g24-rail::after{content:'';position:absolute;top:-3px;height:14px;width:2px;background:#183650;left:var(--fixed)}
.g24-plan output{display:block;margin:10px 0;background:#e6f4f1;color:#07534d;font-weight:600;padding:12px;border-radius:8px}
.g24-plan output[data-late]{background:#fff0dd;color:#85430f}
.g24-nav{display:flex;flex-wrap:wrap;gap:12px 22px;align-items:center}
.g24-title{overflow-wrap:anywhere;font-size:clamp(1.85rem,4vw,3.8rem)!important}
@media(max-width:850px){.g24-panels{grid-template-columns:1fr}}
@media(max-width:475px){.g24-plan li strong{grid-column:1/-1}.g24-plan li small{text-align:right}}
</style>`;
const sitemapFile='sitemap.xml';
let sitemap=read(sitemapFile);
const entriesXml=[];
for(const [i,lang] of languages.entries()){
  const t=s=>localized(s,i),base=prefix(lang),hubPath=base+hub;
  const site=read(hubPath+'index.html');
  const pconfig=JSON.parse(site.match(/id="cws-public-config"[^>]*>([^<]+)</)[1]);
  const origin=(pconfig.publicOrigin||'').replace(/\/$/,'');
  const searchable=Boolean(origin)&&pconfig.indexing===true&&process.env.CWS_PUBLIC_INDEXING!=='false'&&!site.includes('name="robots" content="noindex');

  const home=base+'/index.html';
  write(home,config(read(home)));
  const hubLabel=t('Branches|Branchen|Industries');
  const cards=(omit)=>`<section class="g24-block surface" data-cws-guides="g24"><div class="container"><h2>${t('Meer sectoren in de praktijk|Weitere Branchenbeispiele|More industries in practice')}</h2><div class="g24-tiles">${entries.filter(e=>e.slug!==omit).map(e=>`<a href="${base+guide(e.slug)}"><strong>${esc(t(e.name))} →</strong><span>${esc(t(e.intro))}</span></a>`).join('')}</div></div></section>`;
  const clean=site.replace(/<section class="g24-block surface" data-cws-guides="g24">[\s\S]*?<\/section>/g,'').replace(style,'');
  assert(clean.includes('<main')&&clean.includes('</main>')&&clean.includes('</head>'));
  const anchor=clean.match(/<section (?:class="section surface"|data-cws-sharing=|data-cws-growth=)/)?.index??clean.indexOf('</main>');
  write(hubPath+'index.html',config(clean.slice(0,anchor)+cards()+clean.slice(anchor)).replace('</head>',style+'</head>'));
  for(const entry of entries){
    const rel=guide(entry.slug),url=origin+base+rel;
    const h1=t(entry.title),title=h1+' | CWS Planning',desc=t(entry.intro);
    const alt=[...languages,'x-default'].map(l=>`<xhtml:link rel="alternate" hreflang="${l}" href="${origin+prefix(l==='x-default'?'nl':l)+rel}"/>`).join('');
    if(searchable&&!sitemap.includes('<loc>'+url+'</loc>'))entriesXml.push(`  <url><loc>${url}</loc>${alt}</url>`);
    const words=t('medewerkers|Personen|people'),one=t('medewerker|Person|person');
    const unit=t('u|Std.|h');
    const elapsed=entry.dur.reduce((s,n)=>s+n,0),work=entry.dur.reduce((s,n,k)=>s+n*entry.crew[k],0);
    const scale=entry.limit-entry.start+2;
    const clock=n=>String(n).padStart(2,'0')+':00';
    const remain=entry.limit-entry.start-elapsed;
    const states=[0,1,2].map(n=>n===remain?t('Precies op tijd|Genau rechtzeitig|Right on time'):n<remain?(remain-n)+' '+unit+' '+t('over|Puffer|to spare'):(n-remain)+' '+unit+' '+t('te laat|zu spät|late'));
    let cursor=entry.start;
    const tasks=entry.tasks.map((label,k)=>{
      const start=cursor,crew=entry.crew[k];
      cursor+=entry.dur[k];
      return `<li><strong>${esc(t(label))}</strong><time data-begin="${start}" data-end="${cursor}">${clock(start)} – ${clock(cursor)}</time><small>${crew} ${crew===1?one:words} × ${entry.dur[k]} ${unit}</small><div class="g24-rail" aria-hidden="true"><b style="left:${(start-entry.start)*100/scale}%;width:${entry.dur[k]*100/scale}%"></b></div></li>`;
    }).join('');
    const body=`<main id="inhoud"><section class="page-hero"><div class="container"><nav class="breadcrumb" aria-label="${t('Kruimelpad|Brotkrumennavigation|Breadcrumb')}"><ol><li><a href="${base}/">Home</a></li><li><a href="${hubPath}">${hubLabel}</a></li><li><span aria-current="page">${esc(t(entry.name))}</span></li></ol></nav><h1 class="g24-title">${esc(h1)}</h1><p class="lead">${esc(desc)}</p><div class="g24-nav"><a class="button" href="#scenario">${t('Test de planning|Zeitplan testen|Test the schedule')}</a><a class="text-link" href="${base}/demo/">${t('Bekijk de algemene demo|Allgemeine Demo ansehen|View the general demo')} →</a></div></div></section>
<section class="g24-block" id="scenario" style="scroll-margin-top:100px"><div class="container g24-panels"><div class="g24-plan" style="--fixed:${100*(scale-2)/scale}%">
<h2>${t('Wat als je later begint?|Was passiert bei einem späteren Start?|What if you start later?')}</h2>
<p>${t('Fictief rekenvoorbeeld. Elke taak begint zodra de vorige klaar is. De donkere lijn geeft de eindtijd aan.|Fiktives Beispiel. Jede Aufgabe beginnt nach der vorherigen. Die dunkle Linie markiert die Frist.|Illustrative example. Each task follows the previous one. The dark line marks the deadline.')} <strong>${clock(entry.limit)}</strong></p>
<fieldset><legend>${t('Starttijd|Beginn|Start time')}</legend>${[0,1,2].map(n=>`<label><input type="radio" name="start" value="${n}" ${n?'':'checked'}>${clock(entry.start+n)}</label>`).join('')}</fieldset>
<ol>${tasks}</ol>
<strong>${work} ${t('personeelsuren|Personenstunden|staff hours')} · ${elapsed} ${t('klokuren|Zeitstunden|elapsed hours')}</strong>
<output aria-live="polite">${clock(cursor)} · ${states[0]}</output>
</div><div><h2>${esc(t(entry.heading))}</h2><p>${esc(t(entry.fix))}</p><h2>${t('Zo plan je dit in CWS|So planen Sie in CWS|Set it up in CWS')}</h2><p>${esc(t(entry.method))}</p><div class="g24-nav"><a class="text-link" href="${base}/functies/capaciteitsplanning/">${t('Capaciteit controleren|Kapazität prüfen|Check capacity')} →</a><a class="text-link" href="${base}/functies/modules/planbord/">${t('Het planbord bekijken|Plantafel ansehen|View planning board')} →</a></div></div></div></section>
<script>(()=>{const panel=document.querySelector('.g24-plan'),clock=n=>String(n).padStart(2,'0')+':00';function draw(){const n=Number(panel.querySelector('input:checked').value);panel.querySelectorAll('time').forEach(el=>{const start=Number(el.dataset.begin)+n;el.textContent=clock(start)+' – '+clock(Number(el.dataset.end)+n);el.parentNode.querySelector('b').style.left=((start-${entry.start})*100/${scale})+'%'});const out=panel.querySelector('output');out.textContent=clock(${cursor}+n)+' · '+${JSON.stringify(states)}[n];out.toggleAttribute('data-late',n>${remain})}panel.addEventListener('change',draw);window.addEventListener('pageshow',draw);draw()})()</script>
${cards(entry.slug)}</main>`;
    let html=clean.replace(/<main\b[^>]*>[\s\S]*?<\/main>/,()=>body)
      .replace(/<script [^>]+\/branches\.js[^>]+><\/script>/,'')
      .replace(/<title[^>]*>.*?<\/title>/,'<title>'+esc(title)+'</title>')
      .replace(/<meta (?:name|property)="(?:twitter|og):image[^"]*"[^>]+>/g,'')
      .replace('content="summary_large_image"','content="summary"')
      .replace(/(<meta (?:name|property)="(?:twitter:|og:)?(title|description)" content=")[^"]*/g,(_,tag,key)=>tag+esc(key==='title'?title:desc))
      .replace(/(<(?:meta property="og:url"|link rel="(?:canonical|alternate)")[^>]*?https?:\/\/[^"]*?\/voor-wie\/)"/g,'$1'+entry.slug+'/"')
      .replace(/(<a href="(?:\/(?:de|en))?\/voor-wie\/)" hreflang=/g,'$1'+entry.slug+'/" hreflang=')
      .replace(/(<a href="(?:\/(?:de|en))?\/voor-wie\/") aria-current="page"/g,'$1')
      .replace(/(<script type="application\/ld\+json">)(.+?)<\/script>/,(_,tag,data)=>{
        const schema=JSON.parse(data),graph=schema['@graph'];
        const page=graph.find(g=>g['@type']==='WebPage'),crumb=graph.find(g=>g['@type']==='BreadcrumbList');
        Object.assign(page,{'@id':url+'#webpage',url,name:title,description:desc,breadcrumb:{'@id':url+'#breadcrumb'}});
        crumb['@id']=url+'#breadcrumb';
        crumb.itemListElement.push({'@type':'ListItem',position:3,name:t(entry.name),item:url});
        return tag+JSON.stringify(schema).replaceAll('<','\\u003c')+'</script>';
      }).replace('</head>',style+'</head>');
    html=config(html,rel);
    if(!searchable)html=html.replace(/<meta name="robots" content="[^"]*">/,'<meta name="robots" content="noindex,follow">');
    if(origin)assert(html.includes('rel="canonical" href="'+url+'"')&&html.includes('content="'+esc(desc)+'"'));
    assert.equal((html.match(/<h1\b/g)||[]).length,1);
    if(origin)for(const l of languages) assert(html.includes('hreflang="'+l+'" href="'+origin+prefix(l)+rel+'"'));
    write(base+rel+'index.html',html);
  }
}
assert(sitemap.includes('</urlset>'));
if(entriesXml.length)write(sitemapFile,sitemap.replace('</urlset>',entriesXml.join('\n')+'\n</urlset>'));
console.log('Sector guides: '+entries.length+' sectors, '+languages.length+' locales, '+entriesXml.length+' sitemap entries added');
