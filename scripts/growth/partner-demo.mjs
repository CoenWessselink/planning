import {readFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';

const pages=['planning-delen-opdrachtgever','share-schedules-with-clients','planung-mit-auftraggebern-teilen'];
const sharing=['planning-delen','share-project-schedules','projektplanung-teilen'];
export async function addPartnerDemo(root){
 for(const ext of ['css','js']){
  const name='partner-demo.'+ext;
  await writeFile(join(root,'assets',name),await readFile(new URL('./'+name,import.meta.url)));
 }
 const touched=new Set();
 for(const [i,prefix] of ['/', '/en/', '/de/'].entries()){
  const t=s=>s.split('|')[i];
  const landing='functies/'+pages[i]+'/';
  const revisions='functies/'+t('planning-revisies-delen|share-schedule-revisions|planrevisionen-teilen')+'/';
  const guide='functies/'+sharing[i]+'/';
  const comparison='functies/'+t('planning-software-vergelijken|compare-planning-software|planungssoftware-vergleichen')+'/';
  const gantt='functies/modules/gantt/';
  const ambition=t('Onze ambitie|Our ambition|Unser Anspruch');
  const example=t('functies/praktijkvoorbeelden/aannemer/|functies/worked-examples/contractor/|functies/praxisbeispiele/bauunternehmen/');
  const teasers=new Map([
    ['',[
      'De beste planningssoftware ter wereld.|The best scheduling software in the world.|Die beste Planungssoftware der Welt.',
      'De kraan komt een week later. Kun je nog op tijd opleveren? Doe als montagepartner een tegenvoorstel en zie als aannemer direct wat er verschuift.|The crane is a week late. Can you still hand over on time? Suggest a new date as the steel erector, then see the impact as the main contractor.|Der Kran kommt eine Woche später. Schaffen Sie die Übergabe noch? Schlagen Sie als Montagebetrieb einen neuen Termin vor und prüfen Sie als Generalunternehmer die Folgen.',
      'Speel beide rollen|Try both roles|Beide Rollen testen'
    ]],
    [comparison,[
      'Niemand beter in ketenplanning.|Second to none in collaborative scheduling.|Bei der Abstimmung der Gewerke wollen wir die Besten sein.',
      'Test elk pakket met twee bedrijven. Kan de staalbouwer de levering bevestigen en alleen de montage verplaatsen? Ziet de aannemer vóór akkoord wat er met de oplevering gebeurt?|Test each tool with two companies. Can the steel contractor confirm delivery but propose a new installation date? Can the builder check handover before agreeing?|Testen Sie jedes Programm mit zwei Firmen. Kann der Stahlbauer die Lieferung bestätigen und nur für die Montage einen neuen Termin vorschlagen? Sieht der Bauleiter vor der Zusage, ob sich die Übergabe verschiebt?',
      'Test CWS zonder account|Try CWS without signing up|CWS ohne Konto testen'
    ]],
    [guide,[
      'Een afspraak tussen twee bedrijven, in twee eigen planningen|One agreement, two company schedules|Eine Vereinbarung, zwei Firmenpläne',
      'De staalbouwer houdt de werkplaatsplanning voor zichzelf. De aannemer ziet wie de montagedatum heeft bevestigd. Probeer beide kanten van de afspraak.|The steel contractor keeps the workshop schedule private. The builder sees who confirmed the installation date. Try both sides of the agreement.|Der Stahlbauer behält seine Werkstattplanung für sich. Der Bauleiter sieht, wer den Montagetermin bestätigt hat. Testen Sie beide Seiten der Abstimmung.'
    ]],
    [revisions,[
      'Wie heeft de nieuwe datum al bevestigd?|Who has confirmed the revised date?|Wer hat den neuen Termin bestätigt?',
      'De ontvangst van de revisie en het akkoord op de nieuwe montagedatum zijn twee aparte stappen. Vraag de montagepartner om een reactie op de gewijzigde taak.|Acknowledging a revision and agreeing to a new date are separate steps. Ask the installer to reply to the changed task.|Eine Empfangsbestätigung und die Zusage zum neuen Montagetermin sind zwei getrennte Schritte. Bitten Sie den Montagebetrieb um Rückmeldung zum geänderten Vorgang.'
    ]],
    [gantt,[
      'Van Gantt-planning naar een afspraak met je onderaannemer|Agree on Gantt dates with your subcontractor|Termine im Gantt-Plan mit Nachunternehmen abstimmen',
      'Selecteer de taken die je wilt afstemmen. De partner kan per taak reageren. Vergelijk het voorstel met de huidige planning en bekijk welke opvolgers verschuiven.|Select the tasks you want to share. Your partner can reply to each one. Compare the proposal with your schedule to see which successors move.|Wählen Sie die Vorgänge für die Abstimmung aus. Ihr Partner antwortet einzeln. Vergleichen Sie den Vorschlag mit dem aktuellen Plan und prüfen Sie, welche Nachfolger sich verschieben.'
    ]],
    ['voor-wie/staalbouwer/',[
      'Levering akkoord. Past de montage ook?|Delivery confirmed. Can the crew install on time?|Lieferung bestätigt. Passt der Montagetermin?',
      'Bevestig de staallevering en stel een andere montageweek voor. De aannemer ziet het gevolg voor de dakmontage. Je eigen productieplanning blijft privé.|Confirm the steel delivery and propose a different week for erection. The contractor can check the roofing dates. Your production schedule stays private.|Bestätigen Sie die Stahllieferung und schlagen Sie eine andere Montagewoche vor. Der Bauleiter sieht die Folgen für das Dach. Ihre Fertigungsplanung bleibt intern.'
    ]],
    ['voor-wie/aannemer/',[
      'Welke onderaannemer kan de startdatum halen?|Which subcontractors can start on time?|Welche Nachunternehmen können pünktlich starten?',
      'Zie per taak wie akkoord is en wie een andere datum voorstelt. Bekijk eerst de gevolgen voor dak, installaties en oplevering. Beslis daarna over het voorstel.|See who agreed to each task and who suggested new dates. Check roofing, services and handover before you accept.|Prüfen Sie pro Vorgang die Zusagen und Gegenvorschläge. Sehen Sie vor der Entscheidung, was sich bei Dach, Haustechnik und Übergabe verschiebt.'
    ]],
    ['voor-wie/installateur/',[
      'Wanneer kan je installatieploeg naar binnen?|When can installation crews get on site?|Wann kann die Haustechnik beginnen?',
      'Schuift de dakmontage op? Bekijk de nieuwe startdatum voor je ploeg en stel een andere periode voor als het werk niet past.|If roofing runs late, check the revised start for your crew and propose another slot if you need one.|Verzögert sich die Dachmontage? Prüfen Sie den neuen Beginn für Ihr Team und schlagen Sie bei Bedarf einen anderen Zeitraum vor.'
    ]],
    [example,[
      'Van bouwplanning naar bevestigde montagedatum|Turn a construction schedule into agreed dates|Vom Bauzeitenplan zum bestätigten Montagetermin',
      'Test of de oplevering op 7 oktober haalbaar blijft als de montagepartner pas een week later kan starten.|Check whether you can still hand over on 7 October if steel erection starts a week late.|Prüfen Sie, ob die Übergabe am 7. Oktober möglich bleibt, wenn die Stahlmontage eine Woche später beginnt.'
    ]]
  ]);
  function teaser(page){
    const [title,copy,button]=teasers.get(page);
    const goal=page===''||page===comparison;
    const guideLink=page===guide?'':'<a class="cp-more" href="'+prefix+guide+'">'+t('Zo werkt ketenplanning|How partners share schedules|So stimmen Sie Gewerke ab')+' →</a>';
    return '<aside class="cp-teaser'+(goal?' cp-goal':'')+'"><div>'+
      (goal?'<span class="cp-label">'+ambition+'</span>':'')+'<h2>'+t(title)+'</h2><p>'+t(copy)+'</p></div>'+
      '<nav class="cp-links cp-watch"><a href="'+prefix+landing+'#partner-demo">'+t(button||'Probeer het voorbeeld|Try the example|Beispiel testen')+' →</a>'+
      '<a class="cp-films" href="'+prefix+'demo/#video"><span aria-hidden="true">▶</span> '+t('Bekijk beide films|Watch both films|Beide Filme ansehen')+'</a>'+guideLink+'</nav></aside>';
  }
  const buttons=(a,b,c)=>[a,b,c].map((v,n)=>'<button type="button" data-choice="'+n+'">'+t(v)+'</button>').join('');
  const demo='<section id="partner-demo" class="cp-demo"><h2>'+t('De kraan komt later. Wat doet dat met de oplevering?|The crane is late. Will handover slip?|Der Kran kommt später. Verschiebt sich die Übergabe?')+
   '</h2><p>'+t('De levering is al bevestigd. Kies als montagepartner ‘Wijzigen’ en beoordeel het voorstel daarna als aannemer. Je oefent zonder account. We slaan niets op en versturen geen mail.|Delivery is confirmed. Choose “Change” as the steel erector and review the proposal as the builder. No account needed. Nothing is stored or emailed.|Die Lieferung ist bestätigt. Wählen Sie als Montagebetrieb „Ändern“ und prüfen Sie den Vorschlag als Bauleiter. Sie benötigen kein Konto. Es werden keine Daten gespeichert oder E-Mails versendet.')+
   ' <a href="'+prefix+'demo/#planning-delen">'+t('Bekijk de video over delen (0:41)|Watch the sharing video (0:41)|Video zum Teilen ansehen (0:41)')+'</a></p><div class="cp-box"><div class="cp-head"><b>'+t('Uitnodiging van Noord Bouwgroep|Invitation from Noord Bouwgroep|Einladung von Noord Bouwgroep')+'</b><span>2027</span></div>'+
   '<div class="cp-task"><span>'+t('Levering staal|Steel delivery|Stahllieferung')+'</span><b>2 – 3 '+t('sep|Sep|Sep')+'</b><span class="cp-ok">'+t('Geaccepteerd|Accepted|Angenommen')+'</span></div>'+
   '<div class="cp-task"><span>'+t('Staalmontage|Steel erection|Stahlmontage')+'</span><b>6 – 17 '+t('sep|Sep|Sep')+'</b><span data-status></span></div>'+
   '<div class="cp-stage" data-guest><h3>'+t('1. Reageer als montagepartner|1. Reply as the installation partner|1. Als Montagepartner antworten')+'</h3>'+
   '<div class="cp-actions">'+buttons('Accepteren|Accept|Annehmen','Wijzigen|Change|Ändern','Afwijzen|Decline|Ablehnen')+'</div>'+
   '<div data-counter hidden><p>'+t('Stel 13 – 24 september voor. De kraan is een week later beschikbaar.|Suggest 13 – 24 September. The crane is available a week later.|Schlagen Sie den 13. bis 24. September vor. Der Kran ist eine Woche später verfügbar.')+'</p>'+
   '<button type="button" data-offer>'+t('Tegenvoorstel doen|Submit proposal|Gegenvorschlag machen')+'</button></div></div>'+
   '<div class="cp-stage" data-owner hidden><h3>'+t('2. Beoordeel als hoofdaannemer|2. Review as the main contractor|2. Als Generalunternehmer prüfen')+'</h3>'+
   '<p>'+t('Sam de Boer van De Boer Montage stelt 13 – 24 september voor. De kraan is een week later beschikbaar.|Sam de Boer of De Boer Montage suggests 13 – 24 September. The crane is available a week later.|Sam de Boer von De Boer Montage schlägt den 13. bis 24. September vor. Der Kran ist eine Woche später verfügbar.')+'</p>'+
   '<div class="cp-impact">'+t('Dakmontage|Roof installation|Dachmontage')+'<b>20 – 24 sep → 27 sep – 1 okt</b>'+t('Installaties|Services|Haustechnik')+'<b>30 sep – 6 okt → 4 – 8 okt</b>'+t('Oplevering|Handover|Übergabe')+'<b>7 okt → 11 okt</b></div>'+
   '<div class="cp-actions"><button type="button" data-agree>'+t('Voorstel accepteren|Accept proposal|Vorschlag annehmen')+'</button><button type="button" data-refuse>'+t('Voorstel afwijzen|Decline proposal|Vorschlag ablehnen')+'</button></div></div>'+
   '<div class="cp-end"><output aria-live="polite"></output><button type="button" data-reset>'+t('Opnieuw|Reset|Neu starten')+'</button></div></div></section>';
  for(const page of [landing,...teasers.keys()]){
    const file=join(root,prefix,page,'index.html');
    let html=await readFile(file,'utf8');
    const full=page===landing;
    const pos=full?html.indexOf('<article>'):page===''?html.indexOf('<section id="bouwplanning"'):page===comparison?html.indexOf('<section>',html.indexOf('</h1>')):html.indexOf('</main>');
    if(pos<0)throw Error('Missing partner demo position in '+file);
    const link=full?null:teaser(page);
    html=html.slice(0,pos)+(full?demo.replaceAll(' okt',t(' okt| Oct|. Okt')).replaceAll(' sep',t(' sep| Sep|. Sep')):link)+html.slice(pos);
    html=html.replace('</head>','<link rel="stylesheet" href="/assets/partner-demo.css?v=seo-chain-1">'+(full?'<script defer src="/assets/partner-demo.js?v=r19"></script>':'')+'</head>');
    await writeFile(file,html);
    touched.add(prefix+page);
  }
 }
 const sitemap=join(root,'sitemap.xml');
 const xml=await readFile(sitemap,'utf8');
 await writeFile(sitemap,xml.replace(/<url>\s*<loc>(.*?)<\/loc>[\s\S]*?<\/url>/g,(item,loc)=>{
   if(!touched.has(new URL(loc).pathname))return item;
   const stamp='<lastmod>2026-12-29</lastmod>';
   return item.includes('<lastmod>')?item.replace(/<lastmod>.*?<\/lastmod>/,stamp):item.replace('</loc>','</loc>'+stamp);
 }));
}
