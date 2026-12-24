import {readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';

const guides=[
  ['nl','functies/praktijkgids','werkplaatsplanning-staalbouw','bouwplanning-aannemer'],
  ['en','en/functies/field-guide','steel-fabrication-workshop-planning','construction-scheduling-contractor'],
  ['de','de/functies/praxiswissen','werkstattplanung-stahlbau','bauzeitenplan-bauunternehmen']
];

const copy={
  nl:{
    days:['Ma','Di','Wo','Do','Vr'], labels:['Eerste voorstel','Na bijsturing','Beschikbaar'], more:'Bekijk de planning voor', steel:'staalbouwers', homes:'aannemers', download:['Vul je eigen lasuren in','Maak je eigen bouwplanning','Bekijk de woningbouwplanning van 24 weken'],
    workshop:[
      'Hoe red je het transport met zes lasuren te veel?',
      'Vrijdag om 13.00 uur komt de vrachtwagen de spanten ophalen. Op maandag ziet de werkvoorbereider dat de lasafdeling deze week nog zes uur over heeft. Toch dreigt de vracht te blijven staan. Hoe kan dat?',
      'Reken terug vanaf het laden',
      'In dit rekenvoorbeeld zijn twee lassers van maandag tot en met donderdag ieder acht uur inzetbaar. Vrijdagochtend heeft ieder nog vier uur voor ander werk. De spanten moeten donderdag al zijn vrijgegeven voor de eindcontrole en het laden. Dat levert 72 beschikbare lasuren op, waarvan er 66 zijn ingepland.',
      'Op dinsdag komen de spanten van de samenstellers. De twee lassers hebben er samen zestien uur voor nodig. Een trap voor een ander project vraagt die dag nog eens zes uur. De vier vrije uren op maandag helpen niet. De onderdelen van de trap komen pas dinsdag binnen.',
      'Lasuren per dag voor beide projecten',
      'Laat de trap op donderdag lassen',
      'Bel eerst degene die de trap naar de verzinkerij brengt. Als de trap pas vrijdagmiddag mee hoeft en de controle op vrijdagochtend past, kan het laswerk naar donderdag. Dan stijgt de belasting die dag van tien naar zestien uur en blijven de spanten op schema.',
      'Controleer ook de werkplek. In dit voorbeeld doet één lasser de trap in zes uur en werkt die nog twee uur aan het andere werk. De tweede lasser neemt de resterende acht uur over. Laat de ploegbaas bevestigen dat zij naast elkaar kunnen werken.',
      'Wat als de verzinkerij de trap eerder verwacht?',
      'Als de trap donderdag om 08.00 uur weg moet, vervalt die oplossing. Woensdag zijn maar twee uur vrij. Vraag dan of vier uur van het geplande woensdagwerk naar maandag kan. Controleer materiaal en tekenvrijgave voordat je de trap voor woensdag toezegt.',
      'Zet de twee projecten op aparte regels. Noteer de overdracht aan de controleur en het vertrek van elke vracht als afzonderlijke afspraken. Zo blijft zichtbaar wie een gewijzigde tijd moet bevestigen.'
    ],
    contractor:[
      'Hoe houd je de oplevering van vier woningen op vrijdag?',
      'Een ploeg van twee monteurs plaatst binnendeuren in vier woningen. Op dinsdag blijkt woning B nog niet vrij te zijn. De uitvoerder wil B op woensdag inhalen. De monteurs zien meteen wat er misgaat. Op woensdag staan ook C en D op de planning.',
      'Tel de uren van de ploeg',
      'In dit fictieve project werkt het duo steeds samen. Per woning hebben de monteurs vier uur nodig. Dat zijn vier ploeguren en acht persoonsuren. In de grafiek rekenen we met ploeguren. Op maandag meet de ploeg twee uur in. Dinsdag plaatst zij de deuren in A. De sleutels van B komen pas woensdag beschikbaar.',
      'Het eerste voorstel zet B, C en D op woensdag. Dat vraagt twaalf uur van één ploeg in een werkdag van acht uur. De vier uur die dinsdag vrijvallen, lossen dat probleem niet op. Bekijk daarom ook de afspraken ná de montage.',
      'Ploeguren tot de overdracht op vrijdagmiddag',
      'Verplaats de controle binnen donderdag',
      'Laat C en D op woensdag staan. Reserveer donderdag van 08.00 tot 12.00 uur voor B. De gezamenlijke controle van alle vier de woningen kan dan van 13.00 tot 17.00 uur plaatsvinden. Spreek vóór het omboeken af dat de uitvoerder en de sleutelbeheerder daarbij zijn.',
      'Vrijdagochtend blijven twee van de vier beschikbare uren gereserveerd voor kleine herstelpunten. De andere twee uur zijn de laatste speling voor de overdracht om 12.00 uur. De totale inzet blijft 24 ploeguren, oftewel 48 persoonsuren.',
      'Maak de sleuteloverdracht een beslismoment',
      'Laat de uitvoerder woensdag om 15.00 uur bevestigen dat B toegankelijk is, dat de vloer beschermd is en dat alle deuren op de verdieping staan. Zet de bevestiging bij de montage van B. Controleer meteen of de monteur met de juiste sleutel kan beginnen.',
      'Ontbreekt de vrijgave, spreek dan die middag een afzonderlijke oplevering van B af of regel extra capaciteit. Stuur de aangepaste volgorde naar de ploeg en de betrokken bewoners zodra de afspraak vaststaat.'
    ]
  },
  en:{
    days:['Mon','Tue','Wed','Thu','Fri'], labels:['First proposal','Revised plan','Available'],more:'Explore scheduling for',steel:'steel fabricators',homes:'contractors',download:['Enter your own welding hours','Build your own construction schedule','View the 24-week housing schedule'],
    workshop:[
      'Can you keep the dispatch date with six excess welding hours?',
      'The truck is due at 1 pm on Friday to collect the roof trusses. The planner can see six hours of spare welding capacity this week. Why is the shipment still at risk?',
      'Work back from loading',
      'In this example two welders each have eight hours a day from Monday to Thursday. On Friday morning each has four hours available for other work. The trusses must be released by Thursday for final inspection and loading. The workshop has booked 66 of its 72 available welding hours.',
      'The fabrication team hands over the trusses on Tuesday. Welding them takes 16 hours between the two welders. A staircase for a different order needs another six hours that day. Monday has four hours to spare, but the staircase parts only arrive on Tuesday.',
      'Daily welding hours for both orders',
      'Move the staircase to Thursday',
      'Call the haulier taking the staircase to the galvanizer. If collection is on Friday afternoon and the inspector can check the staircase on Friday morning, move the welding to Thursday. That raises Thursday’s load from ten hours to 16. The trusses stay on schedule.',
      'Check the workstations too. One welder can spend six hours on the staircase and two hours on existing work. The other takes the remaining eight hours. Ask the supervisor to confirm that both jobs can run side by side.',
      'What if the galvanizer needs the staircase earlier?',
      'A Thursday collection at 8 am rules out that option. Wednesday has just two hours free. Could four hours of Wednesday’s other work move to Monday? Check the drawings and materials before promising to weld the staircase on Wednesday.',
      'Keep the two orders on separate lines. Record the handover to the inspector and each collection as separate appointments so the planner knows whose confirmation is still outstanding.'
    ],
    contractor:[
      'Can you hand over four homes on Friday?',
      'Two fitters are installing internal doors in four homes. On Tuesday they discover that home B is still locked. The site manager suggests catching up on Wednesday. The fitters already have homes C and D booked that day.',
      'Count hours for the crew',
      'In this example the two fitters always work together. Each home takes four crew hours, equivalent to eight person-hours. The chart uses crew hours. The team spends two hours measuring on Monday and fits the doors in A on Tuesday. The keys to B will only be available on Wednesday.',
      'The first proposal puts B, C and D on Wednesday. That means 12 hours of work for one crew in an eight-hour day. The four hours freed up on Tuesday cannot cover the gap. Look at what happens after installation.',
      'Crew hours before the Friday handover',
      'Move the inspection to Thursday afternoon',
      'Keep C and D on Wednesday. Book B for Thursday from 8 am to noon. The joint inspection of all four homes can run from 1 to 5 pm. Check that the site manager and key holder can attend before changing the schedule.',
      'The crew has four hours available on Friday morning. Two are reserved for minor repairs, leaving two hours of slack before the noon handover. The total stays at 24 crew hours, or 48 person-hours.',
      'Set a deadline for the keys',
      'By 3 pm on Wednesday, ask the site manager to confirm access to B, floor protection and delivery of all doors to the correct floor. Record the confirmation against the installation task. Check who will have the key at 8 am.',
      'If access is still uncertain, agree a separate handover for B that afternoon or arrange another crew. Send the revised order of work to the fitters and residents once everyone has confirmed the change.'
    ]
  },
  de:{
    days:['Mo','Di','Mi','Do','Fr'], labels:['Erster Vorschlag','Neuer Plan','Verfügbar'],more:'Zur Planung für',steel:'Stahlbauer',homes:'Bauunternehmen',download:['Eigene Schweißstunden eintragen','Eigenen Bauzeitenplan erstellen','Bauzeitenplan für 24 Wochen ansehen'],
    workshop:[
      'Reicht die Zeit bis zur Abholung trotz sechs Schweißstunden zu viel?',
      'Am Freitag um 13 Uhr holt ein Lkw die Dachbinder ab. Laut Wochenübersicht hat die Schweißerei noch sechs Stunden frei. Warum steht der Abholtermin trotzdem auf der Kippe?',
      'Vom Verladetermin aus rückwärts planen',
      'In diesem Beispiel arbeiten zwei Schweißer von Montag bis Donnerstag jeweils acht Stunden pro Tag. Am Freitagvormittag kann jeder vier Stunden an anderen Aufträgen arbeiten. Die Binder müssen bereits am Donnerstag für Endkontrolle und Verladung freigegeben sein. Die Werkstatt hat 66 von 72 verfügbaren Schweißstunden verplant.',
      'Am Dienstag übergibt die Vormontage die Binder an die Schweißerei. Beide Schweißer benötigen zusammen 16 Stunden. Für die Treppe eines anderen Kunden kommen sechs Stunden dazu. Am Montag wären vier Stunden frei, doch die Treppenteile treffen erst am Dienstag ein.',
      'Schweißstunden pro Tag für beide Aufträge',
      'Die Treppe am Donnerstag schweißen',
      'Klären Sie zuerst den Transport zur Verzinkerei. Wenn die Treppe erst am Freitagnachmittag abgeholt wird und die Prüfung am Vormittag möglich ist, verschieben Sie die Schweißarbeiten auf Donnerstag. Die Auslastung steigt an diesem Tag von zehn auf 16 Stunden. Die Binder bleiben im Plan.',
      'Prüfen Sie auch die Arbeitsplätze. Ein Schweißer arbeitet sechs Stunden an der Treppe und zwei Stunden an den übrigen Aufgaben. Der zweite übernimmt die verbleibenden acht Stunden. Lassen Sie sich vom Meister bestätigen, dass beide parallel arbeiten können.',
      'Was passiert bei einer früheren Abholung?',
      'Muss die Treppe schon am Donnerstag um 8 Uhr verladen werden, scheidet diese Lösung aus. Am Mittwoch sind nur zwei Stunden frei. Lassen sich vier Stunden der übrigen Mittwochsarbeit auf Montag vorziehen? Prüfen Sie Material und Zeichnungsfreigabe, bevor Sie die Treppe für Mittwoch zusagen.',
      'Führen Sie beide Aufträge in getrennten Zeilen. Halten Sie die Übergabe an den Prüfer und die Abfahrt jedes Lkw als eigene Termine fest. So sehen Sie, wessen Bestätigung noch fehlt.'
    ],
    contractor:[
      'Können Sie am Freitag vier Wohnungen übergeben?',
      'Zwei Monteure bauen Innentüren in vier Wohnungen ein. Am Dienstag fehlt der Schlüssel für Wohnung B. Der Bauleiter schlägt vor, die Arbeit am Mittwoch nachzuholen. Für diesen Tag sind aber bereits C und D eingeplant.',
      'Mit den Stunden des Teams rechnen',
      'In diesem Beispiel arbeiten beide Monteure immer zusammen. Pro Wohnung brauchen sie vier Stunden. Das entspricht vier Teamstunden oder acht Personenstunden. Die Grafik zeigt Teamstunden. Am Montag nimmt das Team zwei Stunden lang Maß. Am Dienstag montiert es die Türen in A. Der Schlüssel für B kommt erst am Mittwoch.',
      'Im ersten Vorschlag stehen B, C und D am Mittwoch an. Ein Team müsste an einem achtstündigen Arbeitstag zwölf Stunden leisten. Die vier freien Stunden am Dienstag helfen dabei nicht. Prüfen Sie daher die Termine nach der Montage.',
      'Teamstunden bis zur Übergabe am Freitag',
      'Den Kontrollgang auf Donnerstagnachmittag legen',
      'Lassen Sie C und D am Mittwoch im Plan. Reservieren Sie für B den Donnerstag von 8 bis 12 Uhr. Der gemeinsame Kontrollgang durch alle vier Wohnungen kann dann von 13 bis 17 Uhr stattfinden. Klären Sie vorab, ob Bauleitung und Schlüsselverwaltung Zeit haben.',
      'Am Freitagvormittag sind zwei der vier verfügbaren Stunden für kleine Nacharbeiten vorgesehen. Damit bleiben vor der Übergabe um 12 Uhr zwei Stunden Reserve. Insgesamt sind es weiterhin 24 Teamstunden oder 48 Personenstunden.',
      'Eine Frist für die Schlüsselübergabe setzen',
      'Lassen Sie sich am Mittwoch bis 15 Uhr bestätigen, dass B zugänglich ist, der Boden geschützt ist und alle Türen auf der Etage bereitstehen. Vermerken Sie die Freigabe bei der Montageaufgabe. Klären Sie, wer morgens den Schlüssel hat.',
      'Fehlt die Freigabe, vereinbaren Sie noch am Nachmittag eine getrennte Übergabe für B oder organisieren Sie ein weiteres Team. Informieren Sie Monteure und Bewohner über die neue Reihenfolge, sobald der Termin feststeht.'
    ]
  }
};

const css=`<style id="cws-article-11">
#praktijkproef{scroll-margin-top:7rem;overflow-wrap:anywhere}
#praktijkproef h3{margin:1.6em 0 .4em;font-size:1.2rem;line-height:1.35;color:#102b42}
#praktijkproef figure{box-sizing:border-box;max-width:100%;margin:1.4rem 0;padding:clamp(10px,2.4vw,20px);border:1px solid #c9dce6;border-radius:12px;background:#f7fbfd;color:#102b42}
#praktijkproef figcaption{font-size:1rem;font-weight:700;line-height:1.45;color:#102b42;margin-bottom:.75rem}
#praktijkproef .pp-key,#praktijkproef .pp-links{display:flex;flex-wrap:wrap;gap:.45rem 1rem}
#praktijkproef .pp-key{font-size:.875rem;line-height:1.4;margin-bottom:.6rem}
#praktijkproef .pp-key span{display:inline-flex;align-items:center;gap:.35rem}
#praktijkproef .pp-key i{display:inline-block;width:12px;height:12px;background:#5c758a;border-radius:2px}
#praktijkproef .pp-key span:nth-child(2) i{background:#08776e}
#praktijkproef .pp-key span:last-child i{border-left:2px solid #152e40;background:transparent;width:3px}
#praktijkproef .pp-row{display:grid;grid-template-columns:2.4rem minmax(0,1fr) 3.25rem 3.25rem;align-items:center;padding:.5rem 0;border-top:1px solid #d5e2ea;font-size:.95rem;line-height:1.45;font-variant-numeric:tabular-nums}
#praktijkproef .pp-row strong{font-size:.9rem}
#praktijkproef .pp-rail{display:grid;row-gap:5px;position:relative;background:#e6eef4}
#praktijkproef .pp-rail i{height:9px;display:block;background:#5c758a}
#praktijkproef .pp-rail i:nth-child(2){background:#08776e}
#praktijkproef .pp-rail b{position:absolute;top:-3px;bottom:-3px;border-left:2px solid #152e40}
#praktijkproef .pp-hours{display:grid;text-align:right}
#praktijkproef .pp-hours span:last-child{color:#05655e;font-weight:700}
#praktijkproef .pp-hours em{font-weight:bold;font-style:normal;color:#a33e12}
#praktijkproef .pp-limit{border-left:1px solid #b5c3cd;margin-left:.45rem;text-align:right}
#praktijkproef .pp-links a{font-weight:650;text-decoration:underline;text-underline-offset:.2em;line-height:1.55;padding:.45rem 0;color:#09577d}
@media print{#praktijkproef figure{break-inside:avoid;print-color-adjust:exact;-webkit-print-color-adjust:exact}}
</style>`;

function article(lang,steel){
  const c=copy[lang];
  const [title,intro,first,p1,p2,caption,second,p3,p4,third,p5,p6]=steel?c.workshop:c.contractor;
  const hours=steel?[[12,12,16],[22,16,16],[14,14,16],[10,16,16],[8,8,8]]:[[2,2,8],[4,4,8],[12,8,8],[4,8,8],[2,2,4]];
  const max=steel?24:12;
  const rows=hours.map(([a,b,cap],i)=>`<div class="pp-row">
    <strong>${c.days[i]}</strong>
    <span class="pp-rail" aria-hidden="true"><i style="width:${100*a/max}%"></i><i style="width:${100*b/max}%"></i><b style="left:${100*cap/max}%"></b></span>
    <span class="pp-hours"><span title="${c.labels[0]}">${a>cap?'<em>'+a+' h</em>':a+' h'}</span><span title="${c.labels[1]}">${b} h</span></span>
    <span class="pp-limit" title="${c.labels[2]}">${cap} h</span>
    </div>`).join('');
  const base=(lang==='nl'?'':'/'+lang)+'/voor-wie/';
  const button=(name,idx,ext='xlsx')=>`<a href="/downloads/${name}-${lang}.${ext}" download>${c.download[idx]} (${ext==='pdf'?'PDF':'Excel'})</a>`;
  return `<section id="praktijkproef" aria-labelledby="pp-title">
    <h2 id="pp-title">${title}</h2><p>${intro}</p>
    <h3>${first}</h3><p>${p1}</p><p>${p2}</p>
    <figure><figcaption>${caption}</figcaption>
    <div class="pp-key">${c.labels.map(l=>'<span><i aria-hidden="true"></i>'+l+'</span>').join('')}</div>
    ${rows}</figure>
    <h3>${second}</h3><p>${p3}</p><p>${p4}</p>
    <h3>${third}</h3><p>${p5}</p><p>${p6}</p>
    <div class="pp-links">${steel?button('capacity',0):button('gantt',1)+button('housing',2,'pdf')}
    <a href="${base}${steel?'staalbouwer':'aannemer'}/">${c.more} ${steel?c.steel:c.homes}</a></div>
    </section>`;
}

export function articles(out){
  for(const [lang,dir,steel,homes] of guides){
    for(const slug of [steel,homes]){
      const file=join(out,dir,slug,'index.html');
      const html=readFileSync(file,'utf8');
      if(html.includes('id="praktijkproef"'))continue;
      const lead=/<article\b[^>]*>\s*(?:<small>[^<]*<\/small>\s*)?<h1\b[^>]*>[\s\S]*?<\/h1>\s*<p class="lead">[\s\S]*?<\/p>/i;
      if(!lead.test(html)||!html.includes('</head>'))throw Error('Missing CWS guide lead or head '+file);
      writeFileSync(file,html.replace('</head>',css+'</head>').replace(lead,m=>m+article(lang,slug===steel)));
    }
  }
}
