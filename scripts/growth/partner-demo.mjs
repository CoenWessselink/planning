import {readFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';

const pages=['planning-delen-opdrachtgever','share-schedules-with-clients','planung-mit-auftraggebern-teilen'];
const sharing=['planning-delen','share-project-schedules','projektplanung-teilen'];
export async function addPartnerDemo(root){
 for(const ext of ['css','js']){
  const name='partner-demo.'+ext;
  await writeFile(join(root,'assets',name),await readFile(new URL('./'+name,import.meta.url)));
 }
 for(const [i,prefix] of ['/', '/en/', '/de/'].entries()){
  const t=s=>s.split('|')[i];
  const landing='functies/'+pages[i]+'/';
  const revisions='functies/'+t('planning-revisies-delen|share-schedule-revisions|planrevisionen-teilen')+'/';
  const teaser='<aside class="cp-teaser"><div><strong>'+t('Nodig partners uit voor uw planning|Invite partners to your schedule|Partner zur Planung einladen')+'</strong><p>'+
   t('Deel alleen het werk dat uw partner aangaat. Bekijk wie akkoord is en wat een andere montagedatum betekent voor de oplevering.|Share only relevant tasks. See who agreed and how a change to installation dates affects handover.|Teilen Sie gezielt Aufgaben. Sehen Sie, wer zugesagt hat und wie sich neue Montagetermine auf die Übergabe auswirken.')+
   '</p></div><nav class="cp-watch"><a href="'+prefix+landing+'#partner-demo">'+t('Probeer de uitnodiging|Try an invitation|Einladung ausprobieren')+' →</a>'+
   '<a class="cp-films" href="'+prefix+'demo/#video"><span aria-hidden="true">▶</span> '+t('Bekijk beide films|Watch both films|Beide Filme ansehen')+'</a></nav></aside>';
  const buttons=(a,b,c)=>[a,b,c].map((v,n)=>'<button type="button" data-choice="'+n+'">'+t(v)+'</button>').join('');
  const demo='<section id="partner-demo" class="cp-demo"><h2>'+t('Van uitnodiging tot afspraak|From invitation to agreement|Von der Einladung zur Zusage')+
   '</h2><p>'+t('Speel beide rollen in dit voorbeeld. Er worden geen gegevens opgeslagen of e-mails verstuurd.|Try both roles in this example. Nothing is stored or emailed.|Probieren Sie beide Rollen aus. Es werden keine Daten gespeichert oder E-Mails versendet.')+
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
  for(const page of [landing,'',revisions,'functies/'+sharing[i]+'/','voor-wie/aannemer/','voor-wie/staalbouwer/','voor-wie/installateur/',t('functies/praktijkvoorbeelden/aannemer/|functies/worked-examples/contractor/|functies/praxisbeispiele/bauunternehmen/')]){
    const file=join(root,prefix,page,'index.html');
    let html=await readFile(file,'utf8');
    const full=page===landing;
    const pos=full?html.indexOf('<article>'):page===''?html.indexOf('<section id="bouwplanning"'):html.indexOf('</main>');
    if(pos<0)throw Error('Missing partner demo position in '+file);
    const link=page===revisions?teaser.replace(/<p>.*?<\/p>/,'<p>'+t('Een ontvangstbevestiging geldt voor de revisie. Vraag apart akkoord op de datums van een taak.|Receipt confirms delivery of the revision. Ask for agreement on task dates separately.|Der Empfang bestätigt die Zustellung der Revision. Lassen Sie sich die Vorgangstermine gesondert bestätigen.')+'</p>'):teaser;
    html=html.slice(0,pos)+(full?demo.replaceAll(' okt',t(' okt| Oct|. Okt')).replaceAll(' sep',t(' sep| Sep|. Sep')):link)+html.slice(pos);
    html=html.replace('</head>','<link rel="stylesheet" href="/assets/partner-demo.css?v=r19-film03">'+(full?'<script defer src="/assets/partner-demo.js?v=r19"></script>':'')+'</head>');
    await writeFile(file,html);
  }
 }
}
