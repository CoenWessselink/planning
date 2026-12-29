import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {cases} from './cases.mjs';
import {articles} from './articles.mjs';

const dir=fileURLToPath(new URL('.',import.meta.url));
const downloads={
 gantt:'Bouwplanning · 12 weken|Construction schedule · 12 weeks|Bauzeitenplan · 12 Wochen',
 verhuur:'Verhuur · reservering en retour|Rental · booking and return|Vermietung · Buchung und Rückgabe',
 montage:'Montage · 12 dagen|Installation · 12 days|Montage · 12 Tage',
 personnel:'Personeel · 7 dagen|Staff · 7 days|Personal · 7 Tage',
 capacity:'Capaciteit · 7 dagen|Capacity · 7 days|Kapazität · 7 Tage',
 production:'Productie · stuks per week|Production · units per week|Fertigung · Stück pro Woche',
 events:'Evenement · 12 dagen|Event · 12 days|Veranstaltung · 12 Tage',
 housing:'Woningbouw · 24 weken|House construction · 24 weeks|Wohnungsbau · 24 Wochen'
};
const sectors={evenementen:['Evenementen|Events|Veranstaltungen','events'],verhuur:['Verhuur|Rental|Vermietung','verhuur'],logistiek:['Logistiek|Logistics|Logistik','capacity'],schoonmaak:['Schoonmaak|Cleaning|Reinigung','personnel']};
const escape=s=>s.replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;');
function meta(html,title,desc){
 const oldTitle=html.match(/<title>(.*?)<\/title>/s)[1];
 const oldDesc=html.match(/<meta name="description" content="(.*?)"/s)?.[1];
 const next=escape(title)+' | CWS Planning';
 return html.replace(/<head>[\s\S]*?<\/head>/,head=>{
   head=head.replaceAll(oldTitle,next);
   if(oldDesc&&desc)head=head.replaceAll(oldDesc,escape(desc));
   return head;
 });
}
export function grow(out){
 execFileSync(process.execPath,[path.join(dir,'sectors.mjs'),out],{stdio:'inherit'});
 fs.cpSync(path.join(dir,'resources'),path.join(out,'downloads'),{recursive:true});
 fs.copyFileSync(path.join(dir,'links.css'),path.join(out,'assets/website/r11.css'));
 articles(out);
 const changed=new Set();
 const update=(url,fn)=>{
   const file=path.join(out,url,'index.html');
   let html=fn(fs.readFileSync(file,'utf8'));
   if(!html.includes('/assets/website/r11.css'))html=html.replace('</head>','<link rel="stylesheet" href="/assets/website/r11.css"></head>');
   assert(!html.includes('>undefined<')&&html.includes('</main>'),url);
   fs.writeFileSync(file,html);
   changed.add(url);
 };
 for(const [i,l] of ['nl','en','de'].entries()){
   const t=s=>s.split('|')[i], base=i?'/'+l+'/':'/',fn=base+'functies/',guide=fn+t('praktijkgids|field-guide|praxiswissen')+'/',tools=fn+t('gratis-tools|free-tools|kostenlose-tools')+'/',library=tools+t('excel-planning-template|excel-planning-template|excel-planungsvorlage')+'/',steel=guide+t('werkplaatsplanning-staalbouw|steel-fabrication-workshop-planning|werkstattplanung-stahlbau')+'/#praktijkproef',housing=guide+t('bouwplanning-aannemer|construction-scheduling-contractor|bauzeitenplan-bauunternehmen')+'/#praktijkproef';
   const anchor=(url,label)=>'<a href="'+url+'">'+escape(t(label))+'</a>';
   const dl=k=>{const ext=k==='housing'?'pdf':'xlsx';return '<a download href="/downloads/'+k+'-'+l+'.'+ext+'">'+t(downloads[k])+' <span>'+ext.toUpperCase()+' ↓</span></a>'};
   const refs=anchor(steel,'Zes lasuren te veel|Six welding hours over capacity|Sechs Schweißstunden zu viel')+anchor(housing,'Vier woningen opleveren|Handing over four homes|Vier Wohnungen übergeben');
   const all=anchor(library+'#downloads','Alle 8 downloads|All 8 downloads|Alle 8 Downloads');
   const block=(q,p,links,id='')=>'<aside class="r11-box" '+(id?'id="'+id+'"':'')+'><h2>'+t(q)+'</h2>'+(p?'<p>'+t(p)+'</p>':'')+'<div class="r11-links">'+links+'</div></aside>';
   const append=(html,box)=>html.replace('</main>',box+'</main>');
   const access=anchor(base+'voor-wie/staalbouwer/','Staalbouw|Steel fabrication|Stahlbau')+anchor(base+'voor-wie/aannemer/','Aannemers|Contractors|Bauunternehmen')+anchor(fn+'capaciteitsplanning/','Capaciteitsplanning|Collaborative capacity planning|Kapazitätsplanung')+anchor(base+'voor-wie/productie-montage/','Montageplanning|Installation scheduling|Montageplanung')+Object.entries(sectors).map(([k,[name]])=>anchor(base+'voor-wie/'+k+'/',name)).join('');
   update(base,html=>{
    if(l==='en')html=meta(html,'Online planning software for construction and production','Plan projects, workshop hours and crews together. Try a live scheduling example and download a free Excel template.');
    const at=html.indexOf('<section class="workweek"'),end=html.lastIndexOf('</section>',at);
    assert(end>0);
    return html.slice(0,end)+'<nav class="r11-home container" aria-label="'+t('Direct naar|Quick links|Direkt zu')+'"><div class="r11-links">'+access+all+'</div></nav>'+html.slice(end).replace('</main>',block('Uitgewerkte planningen|Worked schedules|Planungsbeispiele','',refs)+'</main>');
   });
   update(guide,html=>html.replace(/<\/h1>/,'</h1>'+block('Twee praktijkvragen|Two scheduling questions|Zwei Fragen aus der Praxis','',refs+all)));
   update(library,html=>html.replace('</h1>','</h1>'+block('Gratis planningen voor Excel en PDF|Free Excel schedules and PDF|Kostenlose Excel-Pläne und PDF','Begin met de voorbeeldgegevens. Pas in Excel de invoervelden aan en controleer de uitkomst. De woningplanning is een afdrukbaar voorbeeld.|Start with the sample data. Edit the input cells in Excel and check the totals. The house schedule is a printable example.|Nutzen Sie die Beispieldaten. Ändern Sie die Eingabezellen in Excel und prüfen Sie das Ergebnis. Den Bauzeitenplan gibt es als Druckbeispiel.',Object.keys(downloads).map(dl).join(''),'downloads')));
   for(const [route,key,title,desc,q,p] of cases){
    update(base+route+'/',html=>{
     if(title&&!html.includes('name="robots" content="noindex')&&html.includes('<title>'))html=meta(html,t(title),desc&&t(desc));
     if(i===1&&key==='capacity'&&route==='functies/capaciteitsplanning')html=html.replace(/<h1>[^<]+<\/h1>/,'<h1>Collaborative capacity planning for people and departments</h1>');
     let links=dl(key)+all;
     if(route.endsWith('staalbouwer'))links+=anchor(steel,'Bekijk de lasplanning|See the welding schedule|Schweißplan ansehen')+anchor(fn+t('praktijkvoorbeelden/klantervaring-tasche-staalbouw|worked-examples/customer-experience-tasche-staalbouw|praxisbeispiele/kundenerfahrung-tasche-staalbouw')+'/','Tasche Staalbouw|Tasche Staalbouw|Tasche Staalbouw');
     if(route.endsWith('aannemer'))links+=anchor(housing,'Bekijk de oplevering|See the handover|Übergabe ansehen');
     if(route.endsWith('capaciteitsplanning'))links+=anchor(tools+t('capaciteitsplanning-rekentool|capacity-planning-calculator|kapazitaetsplanung-rechner')+'/','Bereken je capaciteit|Calculate capacity|Kapazität berechnen');
     return append(html,block(q,p,links,'weekvoorbeeld'));
    });
   }
   for(const [slug,[,key]] of Object.entries(sectors))update(base+'voor-wie/'+slug+'/',html=>{
    // The production CSP permits only same-origin executable scripts.
    html=html.replace(/<script>\(\(\)=>\{const panel=[\s\S]*?<\/script>/,script=>{
     const src='/assets/website/scenario-'+slug+'-'+l+'.js';
     fs.writeFileSync(path.join(out,src),script.slice(8,-9));
     return '<script defer src="'+src+'"></script>';
    });
    const guide=key==='verhuur'?'Gebruik voor iedere machine een eigen code. De retourdag telt mee als bezet. Leg ook onderhoud vast. Vul de code in cel F5 in om de beschikbaarheid voor twaalf dagen te bekijken. Een dubbele boeking? Verplaats de volgende uitgifte of kies een andere machine.|Give each machine its own ID. The return date counts as booked. Include maintenance and enter the ID in F5 to see availability over twelve days. If bookings overlap, move the next collection or assign another machine.|Verwenden Sie für jede Maschine eine eigene Kennung. Der Rückgabetag zählt als belegt. Erfassen Sie auch Wartungstage. Geben Sie die Kennung in F5 ein, um die Verfügbarkeit für zwölf Tage zu sehen. Bei einer Doppelbuchung verschieben Sie die nächste Ausgabe oder wählen eine andere Maschine.':'';
    return append(html,block('Zelf verder plannen|Plan your own week|Selbst weiterplanen',guide,dl(key)+all));
   });
   const focus=[
    [tools+t('weekplanning-maken|weekly-planner|wochenplan-erstellen'),'personnel','Plan per persoon|Plan by person|Nach Person planen','Bereken per persoon hoeveel uren na verlof overblijven. Vergelijk dit met de ingeplande uren voordat je de week deelt.|Deduct leave for each person. Compare the remaining hours with assigned work before sharing the week.|Ziehen Sie je Person den Urlaub ab und vergleichen Sie die Reststunden vor der Freigabe mit der Belegung.'],
    [tools+t('capaciteitsplanning-rekentool|capacity-planning-calculator|kapazitaetsplanung-rechner'),'capacity','Van rekentool naar weekoverleg|From calculator to team meeting|Vom Rechner zur Wochenrunde','Reken eerst met de hele ploeg. Splits het resultaat daarna in de Excel-planning per dag. Een positief weektotaal kan een tekort op maandag verbergen.|Start with the team total, then split the hours by day in Excel. A spare day on Friday can mask a shortfall on Monday.|Rechnen Sie zuerst für die ganze Kolonne. Teilen Sie die Stunden in Excel auf die Tage auf. Freie Zeit am Freitag kann einen Engpass am Montag verdecken.'],
    [fn+t('balkenplanning-capaciteit|gantt-capacity|balkenplan-kapazitaet'),'gantt','Controleer de overlap|Check the overlap|Überschneidung prüfen','Twee balken van elk drie dagen kunnen dezelfde monteur vereisen. Leg de balken naast de beschikbare uren voordat je de startdatum vastzet.|Two three-day bars may need the same fitter. Check available hours alongside the bars before committing to a start date.|Zwei Balken über je drei Tage können denselben Monteur betreffen. Prüfen Sie die Stunden vor der Terminzusage.'],
    [guide+t('planning-meerdere-projecten|multi-project-scheduling|multiprojektplanung'),'capacity','Twee projecten, één specialist|Two projects, one specialist|Zwei Projekte, eine Fachkraft','Dezelfde tekenaar staat op beide projecten voor 24 uur. Bij 40 uur per week moet één project acht uur inleveren. Kies op basis van de eerstvolgende vrijgave.|Both jobs need the same drafter for 24 hours each. A 40-hour week leaves eight hours unfilled. Give priority to the earliest release.|Beide Aufträge brauchen denselben Zeichner je 24 Stunden. Bei 40 Wochenstunden fehlen acht. Entscheiden Sie nach der nächsten Freigabe.'],
    [guide+t('digitaal-planbord-maken|digital-planning-board|digitale-plantafel-erstellen'),'events','Probeer een ploegwissel|Try a crew change|Teamwechsel ausprobieren','Een evenement begint een uur eerder. Werk vanaf de opening terug naar de geluidstest en de opbouw. Controleer of de ochtendploeg op tijd kan beginnen.|An event opens one hour earlier. Work back from opening to sound check and setup. Can the morning crew start in time?|Eine Veranstaltung beginnt eine Stunde früher. Rechnen Sie bis zum Toncheck und Aufbau zurück. Kann die Frühschicht rechtzeitig starten?'],
    [fn+t('planning-software-vergelijken|compare-planning-software|planungssoftware-vergleichen'),'gantt','Vergelijk met hetzelfde project|Compare using the same project|Mit demselben Projekt vergleichen','Gebruik de bouwplanning voor een eerlijke proef. Verplaats één levering twee dagen en noteer per pakket hoeveel handelingen nodig zijn om de nieuwe planning te delen.|Use the sample construction schedule in each tool. Move a delivery by two days and count the steps needed to share the revision.|Nutzen Sie in jedem Programm denselben Bauzeitenplan. Verschieben Sie eine Lieferung um zwei Tage und zählen Sie die Schritte bis zur Freigabe.']
   ];
   for(const [url,key,q,p] of focus)update(url+'/',h=>append(h,block(q,p,dl(key)+all)));
   for(const url of [steel,housing])changed.add(url.split('#')[0]);
 }
 const file=path.join(out,'sitemap.xml');
 fs.writeFileSync(file,fs.readFileSync(file,'utf8').replace(/<url>\s*<loc>(.*?)<\/loc>[\s\S]*?<\/url>/g,(entry,loc)=>{
   if(!changed.has(new URL(loc).pathname))return entry;
   return entry.includes('<lastmod>')?entry.replace(/<lastmod>.*?<\/lastmod>/,'<lastmod>2026-12-24</lastmod>'):entry.replace('</loc>','</loc><lastmod>2026-12-24</lastmod>');
 }));
 console.log('R11: '+changed.size+' localized routes with new content or resources.');
}
