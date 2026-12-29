import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';

export function addSchedules(out){
 const updated = new Set();
 const assets = path.join(out,'assets/website');
 for(const name of ['r13.css','r13-capacity.js']) fs.copyFileSync(new URL('./'+name,import.meta.url),path.join(assets,name));
 for (const [i,lang] of ['nl','en','de'].entries()){
  const t = s => s.split('|')[i], base = i ? '/'+lang+'/' : '/', fn = base+'functies/';
  const guide = fn+t('praktijkgids|field-guide|praxiswissen')+'/';
  const example = fn+t('praktijkvoorbeelden/staalbouw|worked-examples/steel-fabrication|praxisbeispiele/stahlbau')+'/';
  const number = x => String(x).replace('.',lang==='en'?'.':',');
  const link=(url,copy)=>'<a href="'+url+'">'+t(copy)+'</a>';
  function edit(url,apply){
   const f=path.join(out,url,'index.html');
   const original=fs.readFileSync(f,'utf8');
   const h=apply(original);
   assert.notEqual(h,original,url);
   assert.equal(h.match(/<h1\b/g)?.length,1);
   fs.writeFileSync(f,h.replace('</head>','<link rel="stylesheet" href="/assets/website/r13.css"></head>'));
   updated.add(url);
  }
  const steel=base+'voor-wie/staalbouwer/';
  const table = '<table><caption>'+t('Drie series van 28 kolommen · uren|Three batches of 28 columns · hours|Drei Lose mit je 28 Stützen · Stunden')+'</caption><thead><tr>'+
   ['Week|Week|Woche','Inzetbaar|Available|Verfügbar','Nodig|Required|Bedarf','Reserve|Spare|Reserve'].map(x=>'<th scope="col">'+t(x)+'</th>').join('')+'</tr></thead><tbody>'+
   [136,115.6,136].map((v,n)=>'<tr><th scope="row">'+(n+1)+'</th><td data-hours>'+number(v)+'</td><td>112</td><td data-spare>'+number(+(v-112).toFixed(1))+'</td></tr>').join('')+
   '</tbody><tfoot><tr><th scope="row">'+t('Totaal|Total|Summe')+'</th><td data-hours>'+number(387.6)+'</td><td>336</td><td data-spare>'+number(51.6)+'</td></tr></tfoot></table>';
  const steelText=[
   'Hoeveel kolommen kan een werkplaats per week maken?|How many steel columns can a workshop make per week?|Wie viele Stahlstützen schafft die Werkstatt pro Woche?',
   'Vier medewerkers werken elk 40 uur. Na intern transport, overleg en instellen van machines blijft in dit voorbeeld 85% van de tijd over. Dat geeft 4 × 40 × 0,85 = 136 productie-uren. Bij vier uur per kolom zijn dat 34 kolommen per week.|Four employees each work 40 hours. Allowing for handling, meetings and machine setup leaves 85% of that time in this example. That gives 4 × 40 × 0.85 = 136 production hours. At four hours per column, the team can make 34 columns a week.|Vier Beschäftigte arbeiten je 40 Stunden. Nach Materialtransport, Besprechungen und Rüsten bleiben in diesem Beispiel 85 % der Arbeitszeit. Das ergibt 4 × 40 × 0,85 = 136 Fertigungsstunden. Bei vier Stunden pro Stütze schafft das Team 34 Stützen pro Woche.',
   'Voor 84 kolommen heb je 336 uur nodig. Deel de order op in drie gelijke vrachten. Bij drie dagen afwezigheid van één collega verlies je in week 2 precies 3 × 8 × 0,85 = 20,4 uur. Van de 51,6 uur reserve zit dan maar 3,6 uur in die week.|The 84 columns require 336 hours. Split the order into three equal loads. With one employee off for three days in week 2, the team loses 3 × 8 × 0.85 = 20.4 hours. Only 3.6 of the 51.6 spare hours fall in that week.|Für 84 Stützen sind 336 Stunden nötig. Teilen Sie den Auftrag in drei gleiche Lieferungen auf. Fehlt in Woche 2 eine Person drei Tage, entfallen 3 × 8 × 0,85 = 20,4 Stunden. Von 51,6 Stunden Reserve bleiben in dieser Woche nur 3,6 Stunden.',
   'Bij vijf dagen uitval kom je in week 2 tien uur tekort. Door drie kolommen eerder te maken verschuif je twaalf uur werk naar week 1. Leg per vracht de vrijgave, conservering en het transport vast voordat je een montagedatum afspreekt.|Five days off leave a ten-hour shortfall in week 2. Making three columns earlier shifts twelve hours of work to week 1. Confirm release, coating and transport for each load before committing to an installation date.|Bei fünf Fehltagen fehlen in Woche 2 zehn Stunden. Drei vorgezogene Stützen verlagern zwölf Arbeitsstunden in die erste Woche. Klären Sie je Lieferung die Freigabe, den Korrosionsschutz und den Transport, bevor Sie die Montage zusagen.'
  ].map(t);
  const xls='<a download href="/downloads/production-'+lang+'.xlsx">'+t('Productieplanning in Excel|Excel production schedule|Fertigungsplan in Excel')+'</a>';
  const widget='<div class="r13-control" hidden><label for="absence">'+t('Afwezigheid van één medewerker in week 2 (dagen)|Days off for one employee in week 2|Fehltage einer Person in Woche 2')+'</label><select id="absence">'+[0,1,2,3,4,5].map(d=>'<option'+(d===3?' selected':'')+'>'+d+'</option>').join('')+'</select></div>';
  const body='<article class="r13 r13-steel" id="serie-84" lang="'+lang+'"><h2>'+steelText[0]+'</h2><p>'+steelText[1]+'</p><p>'+steelText[2]+'</p>'+widget+table+
    '<output aria-live="polite"></output><p>'+steelText[3]+'</p><div class="r13-links">'+link(example,'Bekijk de staalbouwplanning|Steel fabrication example|Planungsbeispiel Stahlbau')+link(fn+'capaciteitsplanning/','Bereken je capaciteit|Plan team capacity|Kapazität berechnen')+xls+'</div></article>';
  edit(steel,h=>{
    const lead=h.indexOf('<h1>'),s=h.indexOf('</section>',lead);
    assert(s>lead&&lead>0);
    const top=h.slice(0,s).replace(/<a [^>]+href="#werkproces"[^>]*>[^<]*<\/a>/, '<a class="button secondary" href="#serie-84">'+t('Bereken de weekplanning|Calculate weekly capacity|Wochenplan berechnen')+'</a>');
    assert(top.includes('href="#serie-84"'));
    return top+'</section>'+body+'<script defer src="/assets/website/r13-capacity.js"></script>'+h.slice(s+10);
  });
  const multipath=guide+t('planning-meerdere-projecten|multi-project-scheduling|multiprojektplanung')+'/';
  const crane=[
   'Twee bouwplaatsen, één montagekraan|Two sites, one shared crane|Multiprojektplanung mit einem Montagekran',
   'De kraan kan vijf dagen van acht uur werken. Woensdag is er vier uur onderhoud. Er blijven 36 uur over. Locatie A vraagt 24 uur en B vraagt 20 uur. De projecten passen afzonderlijk, maar samen komen ze acht uur tekort.|The crane is available for five eight-hour days. Four hours of maintenance on Wednesday leave 36 hours. Site A needs 24 hours and B needs 20. Each project fits on its own. Together they are eight hours short.|Der Kran steht an fünf Tagen je acht Stunden zur Verfügung. Am Mittwoch sind vier Stunden für die Wartung reserviert. Es bleiben 36 Stunden. Baustelle A benötigt 24, Baustelle B weitere 20 Stunden. Einzeln passen beide Aufträge in die Woche. Zusammen fehlen acht Stunden.',
   'Hoeveel uur blijven er na transport over?|How much time is left after transport?|Wie viel Zeit bleibt nach dem Standortwechsel?',
   'Een verhuizing van twee uur brengt de vraag op 46 uur. Je komt nu tien uur tekort. Plan de kraan als volgt als A voorrang heeft.|A two-hour move brings demand to 46 hours. The gap is now ten hours. If site A takes priority, assign the crane as follows.|Der Standortwechsel dauert zwei Stunden. Damit steigt der Bedarf auf 46 Stunden. Jetzt fehlen zehn Stunden. Hat Baustelle A Vorrang, ergibt sich folgender Wochenplan.',
   'Maandag en dinsdag · 16 uur op A.|Monday and Tuesday · 16 hours at A.|Montag und Dienstag · 16 Stunden auf A.',
   'Woensdag · 4 uur op A en 4 uur onderhoud.|Wednesday · 4 hours at A and 4 hours of maintenance.|Mittwoch · 4 Stunden auf A und 4 Stunden Wartung.',
   'Donderdag · 4 uur op A, 2 uur transport en 2 uur op B.|Thursday · 4 hours at A, 2 in transit and 2 at B.|Donnerstag · 4 Stunden auf A, 2 Stunden Transport und 2 Stunden auf B.',
   'Vrijdag · 8 uur op B. Daar zijn nu 10 van de 20 uur gereed.|Friday · 8 hours at B, completing 10 of its 20 hours.|Freitag · 8 Stunden auf B. Damit sind dort 10 von 20 Stunden erledigt.',
   'Reserveer voor B nog acht uur op maandag en twee op dinsdag. Moet B vrijdag klaar zijn? Controleer of een tweede kraan tien uur kan overnemen en of beide ploegen tegelijk kunnen werken. Eén extra dienst van acht uur laat nog twee uur open.|Reserve another eight hours on Monday and two on Tuesday for B. If Friday is fixed, check whether a second crane can cover ten hours and whether both crews can work concurrently. One extra eight-hour shift still leaves two hours uncovered.|Reservieren Sie für B weitere acht Stunden am Montag und zwei am Dienstag. Ist der Freitag verbindlich, prüfen Sie, ob ein zweiter Kran zehn Stunden übernehmen kann und beide Teams gleichzeitig arbeiten können. Eine zusätzliche Achtstundenschicht allein lässt zwei Stunden offen.'
  ].map(t);
  const section='<section id="montagekran" class="r13"><h2>'+crane[0]+'</h2><p>'+crane[1]+'</p><h3>'+crane[2]+'</h3><p>'+crane[3]+'</p><ul>'+crane.slice(4,8).map(x=>'<li>'+x+'</li>').join('')+'</ul><p>'+crane[8]+'</p><div class="r13-links">'+link(guide+t('montageplanning-maken|installation-planning|montageplanung-erstellen')+'/','Montageplanning maken|Schedule installation|Montageplanung erstellen')+link(fn+t('planning-software-vergelijken|compare-planning-software|planungssoftware-vergleichen')+'/','Vergelijk 10 pakketten|Compare 10 tools|10 Programme vergleichen')+'</div></section>';
  edit(multipath,h=>h.replace('<section id="s2">',section+'<section id="s2">').replace(/(<a [^>]*href="#s2"[^>]*>)/,link('#montagekran','Montagekraan|Shared crane|Montagekran')+'$1'));
  updated.add(base+'voor-wie/verhuur/');
  updated.add(fn+t('gratis-tools/excel-planning-template|free-tools/excel-planning-template|kostenlose-tools/excel-planungsvorlage')+'/');
 }
 const file=path.join(out,'sitemap.xml');
 fs.writeFileSync(file,fs.readFileSync(file,'utf8').replace(/<url>\s*<loc>(.*?)<\/loc>[\s\S]*?<\/url>/g,(entry,loc)=>{
   if(!updated.has(new URL(loc).pathname))return entry;
   const stamp='<lastmod>2026-12-29</lastmod>';
   return entry.includes('<lastmod>')?entry.replace(/<lastmod>.*?<\/lastmod>/,stamp):entry.replace('</loc>','</loc>'+stamp);
 }));
 console.log('R13: '+updated.size+' localized routes with new resources or worked schedules.');
}
