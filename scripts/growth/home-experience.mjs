import {exampleProject,EXAMPLE_ASSET_VERSION} from '../../website/example-project.mjs';
import {readFile,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {sections} from './home-focus.mjs';
import {workflowSteps} from './workflow.mjs';
import {practicePath,specialSlugs} from './practice.mjs';
import {projectOverview} from '../../website/home-planning.mjs';

const languages=['nl','de','en'];
const t=(l,s)=>s.split('|')[languages.indexOf(l)];
const root=l=>l==='nl'?'/':'/'+l+'/';
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const link=(href,label,cls='text-link',extra='')=>'<a class="'+cls+'" href="'+esc(href)+'" '+extra+'>'+esc(label)+'</a>';
const assetVersion=EXAMPLE_ASSET_VERSION;
const actions=l=>'<div class="actions purchase-actions" data-home-actions>'+link(root(l)+'inloggen/?next='+encodeURIComponent('/beheer/?trial=1&lang='+l),t(l,'14 dagen gratis proberen|14 Tage kostenlos testen|Try free for 14 days'),'button','data-trial-link aria-describedby="trial-help" data-hx-event="trial_intent"')+link(root(l)+'demo/',t(l,'Bekijk de demo|Demo ansehen|View the demo'),'button ghost','data-hx-event="demo_intent"')+'</div>';

function capacity(l){
 const example=exampleProject(l),c=example.capacity;
 return '<div class="hx-capacity"><p class="hx-demo-label">'+esc(example.name)+' · '+example.dateLabel+'</p><h2>'+t(l,'Past het werk binnen de beschikbare uren?|Passt die Arbeit in die verfügbaren Stunden?|Does the work fit the available hours?')+'</h2><dl class="hx-metrics">'+[[c.available,'Beschikbaar|Verfügbar|Available'],[c.required,'Benodigd|Benötigt|Required'],[c.assigned,'Toegewezen|Zugewiesen|Assigned']].map(([n,s])=>'<div><dt>'+t(l,s)+'</dt><dd>'+n+' <small>h</small></dd></div>').join('')+'</dl><div class="hx-meter"><span>'+t(l,'Benodigd ten opzichte van beschikbaar|Bedarf gegenüber Verfügbarkeit|Required versus available')+'</span><meter min="0" max="'+c.available+'" value="'+c.required+'">'+c.required+' / '+c.available+' h</meter><strong>'+c.required+' / '+c.available+' h</strong></div><p class="hx-capacity-note">'+t(l,'De uren passen in de dagcapaciteit. Nog toe te wijzen:|Die Stunden passen in die Tageskapazität. Noch zuzuweisen:|The hours fit within daily capacity. Still to assign:')+' '+c.unassigned+' h. '+t(l,'Controleer ook vaardigheden, tijdvakken en andere projecten.|Auch Qualifikationen, Zeitfenster und andere Projekte prüfen.|Also check skills, time slots and other projects.')+'</p><p class="hx-demo-label">'+t(l,'Uitlegvisual bij dezelfde fictieve projecten; uren zijn mensuren.|Erklärgrafik für dieselben fiktiven Projekte; die Stunden sind Personenstunden.|Explanatory visual for the same fictional projects; hours are person-hours.')+'</p>'+link(root(l)+'functies/capaciteitsplanning/',t(l,'Zo controleer je capaciteit|So prüfen Sie Kapazität|How to check capacity'))+'<details class="hx-example"><summary>'+t(l,'Bekijk de taken en medewerkers van dit voorbeeld|Vorgänge und Mitarbeiter dieses Beispiels ansehen|See the tasks and people in this example')+'</summary>'+projectOverview(l,true)+'</details></div>';
}
function gallery(l,original){
 const example=exampleProject(l);
 const image=(kind,asset,width,height,label)=>'<figure class="hx-product-image"><a class="screen-link" data-product-view="'+kind+'" href="/assets/website/planning-'+asset+'-'+l+'.png'+assetVersion+'"><img src="/assets/website/planning-'+asset+'-'+l+'.png'+assetVersion+'" width="'+width+'" height="'+height+'" loading="lazy" decoding="async" alt="'+esc(label)+'"><span class="screen-label">'+esc(label)+' <strong>'+t(l,'Vergroten|Vergrößern|Enlarge')+' ⤢</strong></span></a></figure>';
 const gantt=original.replace('data-screen-link','data-screen-link data-product-view="gantt"').replace(/<span data-cws-i18n="Fictief staalbouwproject">[\s\S]*?<\/span>/,'<span>'+esc(example.name)+'</span>');
 const items=[['projects',t(l,'1. Projecten|1. Projekte|1. Projects'),image('projects','projecten',1680,800,t(l,'Projecten|Projekte|Projects')+' · '+example.name)],['gantt',t(l,'2. Gantt|2. Gantt|2. Gantt'),gantt],['capacity',t(l,'3. Capaciteit|3. Kapazität|3. Capacity'),capacity(l)],['board',t(l,'4. Planbord|4. Plantafel|4. Planning board'),'<div class="hx-project-overview" data-home-project-overview>'+projectOverview(l,true)+'</div>'+image('board','planbord',1390,512,t(l,'Planbord|Plantafel|Planning board')+' · '+example.name)]];
 return '<div class="hx-showcase" data-hx-gallery data-example-case="'+example.id+'"><div class="hx-window-title"><span aria-hidden="true">● ● ●</span><strong>CWS Planning</strong><span>'+t(l,'Hetzelfde voorbeeld in vier stappen|Dasselbe Beispiel in vier Schritten|The same example in four steps')+'</span></div><p class="hx-case-title"><strong>'+esc(example.name)+'</strong><span>'+example.dateLabel+' · '+example.capacity.required+' '+t(l,'mensuren benodigd|Personenstunden Bedarf|person-hours required')+'</span></p><div class="hx-tabs" role="tablist" aria-label="'+t(l,'Productweergaven|Produktansichten|Product views')+'">'+items.map(([id,label])=>'<button type="button" role="tab" id="hx-tab-'+id+'" aria-controls="hx-panel-'+id+'" aria-selected="'+(id==='board')+'" tabindex="'+(id==='board'?'0':'-1')+'" data-hx-tab="'+id+'">'+label+'</button>').join('')+'</div>'+items.map(([id,label,html])=>'<div class="hx-panel" role="tabpanel" id="hx-panel-'+id+'" aria-labelledby="hx-tab-'+id+'" tabindex="0" data-hx-panel="'+id+'">'+html+'</div>').join('')+'<details class="hx-mobile-example"><summary>'+t(l,'Bekijk dezelfde Gantt op mobiel|Dasselbe Gantt auf dem Smartphone ansehen|View the same Gantt on mobile')+'</summary>'+image('mobile','gantt-mobile',390,844,t(l,'Mobiele Gantt|Mobiles Gantt|Mobile Gantt')+' · '+example.projects[0].name)+'</details><p class="hx-showcase-note">'+t(l,'Twee fictieve projecten, vijf taken. Capaciteit toont de uren uit dit voorbeeld.|Zwei fiktive Projekte, fünf Vorgänge. Kapazität zeigt die Stunden des Beispiels.|Two fictional projects, five tasks. Capacity shows the hours for this example.')+'</p></div>';
}
// Real screens with fictional data, captured in each language. Full-size links
// work with the existing image dialog or without JavaScript.
function mobileWorkflow(l){
 const text=words=>t(l,words);
 const day=text('Daglijst|Tagesliste|Day list');
 const week=text('Weekplanning|Wochenplan|Weekly schedule');
 const screen=(kind,width,height,alt,label)=>{
  const src='/assets/website/mobile-r15-'+kind+'-'+l+'.png';
  return `<a href="${src}" data-screen-link data-product-view="${kind==='agenda'?'mobile':'gantt'}" class="hx-phone-${kind}">
   <img src="${src}" width="${width}" height="${height}" loading="lazy" decoding="async" alt="${esc(text(alt))}">
   <span>${label} <span aria-hidden="true">⤢</span></span>
  </a>`;
 };
 return `<section class="section cws-workflow cws-wf-full hx-field" id="werkwijze" data-cws-workflow="20261221-r16" aria-labelledby="cws-workflow-title">
  <div class="container">
   <div class="hx-field-copy">
    <p class="hx-eyebrow">${text('CWS Planning op je telefoon|CWS Planning auf dem Smartphone|CWS Planning on your phone')}</p>
    <h2 id="cws-workflow-title">${text('Wat staat er vandaag op de planning?|Was steht heute an?|What’s on today?')}</h2>
    <p>${text('Bekijk per taak wie er werkt, hoe laat je begint en wat er is gewijzigd. Draai je telefoon voor de hele week in Gantt.|Sehen Sie, wer wann arbeitet und was sich geändert hat. Drehen Sie das Smartphone für die Wochenansicht im Gantt.|See who is working on each task, when you start and what has changed. Turn your phone for a full week in Gantt.')}</p>
    <small>${text('Schermbeelden van een fictief staalbouwproject. Tik om te vergroten.|Bildschirmansichten eines fiktiven Stahlbauprojekts. Zum Vergrößern antippen.|Screens from a fictional steelwork project. Tap to enlarge.')}</small>
   </div>
   <div class="hx-phones" role="group" aria-labelledby="cws-workflow-title">
    <input id="hx-day" type="radio" name="hx-orientation" checked><label for="hx-day">${day}</label>
    <input id="hx-week" type="radio" name="hx-orientation"><label for="hx-week">${week}</label>
    ${screen('agenda',780,1688,'Daglijst met werktijden, voortgang en gewijzigde montage van dakliggers|Tagesliste mit Uhrzeiten, Fortschritt und geänderter Dachträgermontage|Day list with times, progress and an update to roof girder assembly',day)}
    ${screen('wide',1748,804,'Brede Gantt met de montageplanning van 14 tot en met 18 december|Gantt im Querformat mit den Montagearbeiten vom 14. bis 18. Dezember|Landscape Gantt with installation work from 14 to 18 December',week)}
   </div>
   <details class="hx-steps">
    <summary>${text('Van project tot planbord in vier stappen|In vier Schritten vom Projekt zur Plantafel|From project to planning board in four steps')}</summary>
    <ol class="cws-wf-steps">${workflowSteps.map((step,i)=>`<li class="cws-wf-step" data-workflow-step="${i+1}"><span class="cws-wf-number">${i+1}</span><h3 class="cws-wf-name">${link(root(l)+step.route.slice(1),text(step.title),'')}</h3><p>${esc(text(step.copy))}</p></li>`).join('')}</ol>
   </details>
  </div>
 </section>`;
}
function chooser(l,cases,branches,cards){
 const data=cases.map(c=>({id:c.id,name:c.name[l],project:c.project[l],example:practicePath(l,c.slugs[l]),demo:root(l)+'demo/?sector='+encodeURIComponent(c.id)+'#werkweek',sector:branches.some(b=>b.slug===c.id)?c.id:''}));
 return '<section class="section hx-choice home-examples" id="branchevoorbeelden"><div class="container"><div class="hx-section-head"><p class="hx-eyebrow">'+t(l,'Herken jouw situatie|Ihre Arbeit wiedererkennen|Find your situation')+'</p><h2>'+t(l,'Waar wil je mee beginnen?|Womit möchten Sie beginnen?|Where would you like to start?')+'</h2><p data-branch-counts>'+t(l,'Kies uit 24 oefenprojecten en 11 branche-demo’s met fictieve gegevens.|Wählen Sie aus 24 Übungsprojekten und 11 Branchen-Demos mit fiktiven Daten.|Choose from 24 training projects and 11 industry demos with fictional data.')+'</p></div><form class="hx-choice-form" data-hx-chooser hidden><label>'+t(l,'Mijn branche|Mein Gewerk|My industry')+'<select name="branch"><option value="">'+t(l,'Kies een branche|Gewerk auswählen|Choose an industry')+'</option>'+data.map(c=>'<option value="'+c.id+'">'+esc(c.name)+'</option>').join('')+'</select></label><label>'+t(l,'Ik wil vooral|Ich möchte vor allem|I mainly want to')+'<select name="goal"><option value="schedule">'+t(l,'Projecten en taken plannen|Projekte und Vorgänge planen|Schedule projects and tasks')+'</option><option value="capacity">'+t(l,'Capaciteit en bezetting controleren|Kapazität und Auslastung prüfen|Check capacity and workload')+'</option><option value="board">'+t(l,'Mensen en middelen inzetten|Menschen und Betriebsmittel einsetzen|Allocate people and equipment')+'</option></select></label><button class="button" type="submit">'+t(l,'Toon mijn startpunt|Meinen Einstieg anzeigen|Show my starting point')+' <span aria-hidden="true">→</span></button></form><div class="hx-recommendation" data-hx-recommendation hidden><h3 tabindex="-1"></h3><p data-hx-description></p><div class="actions"><a class="button" data-hx-example>'+t(l,'Bekijk het branchevoorbeeld|Branchenbeispiel ansehen|View the industry example')+'</a><a class="button ghost" data-hx-demo data-hx-event="demo_intent">'+t(l,'Bekijk de demo|Demo ansehen|View the demo')+'</a><a class="text-link" data-hx-feature></a></div></div><noscript><p>'+link(practicePath(l),t(l,'Bekijk alle praktijkvoorbeelden|Alle Praxisbeispiele ansehen|View all worked examples'))+'</p></noscript><details class="hx-examples"><summary>'+t(l,'Bekijk voorbeeldprojecten|Beispielprojekte ansehen|View sample projects')+'</summary>'+cards+'</details><p class="hx-all-examples">'+link(practicePath(l),t(l,'Alle 24 praktijkvoorbeelden|Alle 24 Praxisbeispiele|All 24 worked examples'))+' · '+link(root(l)+'voor-wie/',t(l,'De 11 branche-demo’s|Die 11 Branchen-Demos|The 11 industry demos'))+'</p><script type="application/json" id="hx-choices">'+JSON.stringify(data).replaceAll('<','\\u003c')+'</script></div></section>';
}
function costs(l,resources,pricing){
 const price=period=>{const card=pricing.match(new RegExp('<article\\b[^>]*data-plan-interval="'+period+'"[^>]*>([\\s\\S]*?)<\\/article>'))?.[1];const p=card?.match(/data-plan-price>\s*([^<]+)</)?.[1]?.trim();if(!p)throw Error('Missing published '+period+' price');return p;};
 const faqs=[
 ['Wat is het verschil tussen demo en proefperiode?|Was unterscheidet Demo und Testzeitraum?|How do the demo and free trial differ?','De website-demo gebruikt fictieve gegevens. Voor 14 dagen proefgebruik log je in en kies je de proefperiode bij het aanmaken van je bedrijf. Deze stopt automatisch.|Die Website-Demo verwendet fiktive Daten. Für den 14-tägigen Test anmelden und beim Anlegen des Unternehmens den Testzeitraum auswählen. Er endet automatisch.|The website demo uses fictional data. For the 14-day trial, sign in and choose the trial when creating your company. It ends automatically.'],
 ['Hoeveel accounts zijn inbegrepen?|Wie viele Konten sind enthalten?|How many accounts are included?','Vijf accounts per bedrijf. Medewerkers die je alleen als resource plant, tellen niet als account.|Fünf Konten je Unternehmen. Mitarbeiter, die nur als Ressource geplant werden, zählen nicht als Konto.|Five accounts per company. Employees scheduled only as resources do not count as accounts.'],
 ['Kan ik de planning op mijn telefoon bekijken?|Kann ich die Planung auf dem Smartphone ansehen?|Can I view the schedule on my phone?','Ja, bekijk de mobiele Gantt-weergave en probeer de demo op je eigen toestel. Voor uitgebreid plannen biedt een groter scherm meer werkruimte.|Ja, die mobile Gantt-Ansicht ansehen und die Demo auf dem eigenen Gerät testen. Für umfangreiche Planung bietet ein größerer Bildschirm mehr Arbeitsfläche.|Yes. View the mobile Gantt and try the demo on your own device. A larger screen gives you more room for detailed scheduling.'],
 ['Hoe stap ik over vanuit Excel?|Wie steige ich aus Excel um?|How do I move from Excel?','Begin met één herkenbaar project. Vergelijk taken, datums en uren en controleer het ondersteunde bestandsformaat in je omgeving.|Mit einem bekannten Projekt beginnen. Vorgänge, Termine und Stunden vergleichen und das unterstützte Dateiformat in Ihrer Umgebung prüfen.|Start with one familiar project. Compare tasks, dates and hours and check the file format supported in your workspace.']
 ];
 return '<section class="section hx-costs" id="tarieven-en-vragen"><div class="container"><div class="hx-section-head"><p class="hx-eyebrow">'+t(l,'Een helder begin|Ein klarer Einstieg|A clear start')+'</p><h2>'+t(l,'Tarieven en veelgestelde vragen|Preise und häufige Fragen|Pricing and frequently asked questions')+'</h2></div><div class="hx-cost-grid"><div class="hx-prices"><div><span>'+t(l,'Per maand|Pro Monat|Per month')+'</span><strong>'+esc(price('month'))+'</strong></div><div><span>'+t(l,'Per jaar|Pro Jahr|Per year')+'</span><strong>'+esc(price('year'))+'</strong></div><p>'+t(l,'Exclusief btw · 5 accounts per bedrijf.|Zuzüglich MwSt. · 5 Konten je Unternehmen.|Excluding VAT · 5 accounts per company.')+'</p>'+link(root(l)+'tarieven/',t(l,'Tarieven en voorwaarden|Preise und Bedingungen|Pricing and terms'),'button ghost')+'</div><div class="hx-faq">'+faqs.map(([q,a],i)=>'<details><summary>'+t(l,q)+'</summary><p>'+t(l,a)+(i===3?' '+link(practicePath(l,specialSlugs[l][1]),t(l,'Bekijk de overstapgids|Leitfaden zum Umstieg ansehen|Read the migration guide')):'')+'</p></details>').join('')+'<p>'+link(root(l)+'veelgestelde-vragen/',t(l,'Alle veelgestelde vragen|Alle häufigen Fragen|All frequently asked questions'))+'</p></div></div>'+actions(l).replace('data-home-actions','data-home-next')+resources.match(/<details class="home-learning">[\s\S]*?<\/details>/)[0]+'</div></section>';
}

export async function addHomeExperience(out){
 const cases=JSON.parse(await readFile(new URL('../../website/practice-examples.json',import.meta.url),'utf8'));
 const branches=JSON.parse(await readFile(new URL('../../website/branches.json',import.meta.url),'utf8'));
 for(const l of languages){
  const file=path.join(out,root(l).slice(1),'index.html');let html=await readFile(file,'utf8');const main=html.match(/<main\b[^>]*>([\s\S]*?)<\/main>/)?.[1],parts=sections(main||'');
  if(parts.length!==7||!parts[1].includes('data-cws-workflow')||!parts[3].includes('data-customer-review'))throw Error('Homepage source changed: '+l);
  let hero=parts[0];const figure=hero.match(/<figure class="hero-board">[\s\S]*?<\/figure>/)?.[0];if(!figure)throw Error('Missing genuine Gantt preview');
  const lead=t(l,'Plan taken, controleer de capaciteit en zie wie waar werkt.|Planen Sie Aufgaben, prüfen Sie die Kapazität und sehen Sie, wer wo arbeitet.|Schedule tasks, check capacity and see who is working where.');
  hero=hero.replace('class="hero"','class="hero hx-hero"').replace(/<p class="lead"[^>]*>[\s\S]*?<\/p>/,'<p class="lead">'+lead+'</p>').replace(/<div class="actions purchase-actions"[^>]*>[\s\S]*?<\/div>/,actions(l)).replace(figure,gallery(l,figure));
  hero=hero.replace(/<p id="trial-help" class="muted">[\s\S]*?<\/p>/,'<p id="trial-help" class="muted">'+t(l,'Log in en kies de proefperiode bij het instellen van je bedrijf. De proefperiode stopt automatisch.|Melden Sie sich an und wählen Sie beim Einrichten Ihres Unternehmens die Testphase. Sie endet automatisch.|Sign in and select the free trial when setting up your company. The trial ends automatically.')+'</p>');
  hero=hero.replace(/<div class="hero-strip">[\s\S]*?<\/div><\/div>(?=<\/section>)/,'');
  const cards=parts[2].match(/<div class="practice-grid">[\s\S]*?<\/div>/)?.[0];if(!cards)throw Error('Missing reviewed industry cards');
  let exercise=parts[4].replace(/<div class="ww-copy">\s*<div class="eyebrow">[\s\S]*?<\/h2>/,'<div class="ww-copy"><div class="hx-exercise-head"><p class="hx-eyebrow">'+t(l,'Zelf ervaren · zonder account|Selbst ausprobieren · ohne Konto|Try it yourself · no account needed')+'</p><h2 id="week-title">'+t(l,'Verschuif één taak. Begrijp het verschil.|Einen Vorgang verschieben. Die Wirkung verstehen.|Move one task. Understand the effect.')+'</h2></div>');
  exercise=exercise.replace(/(<div class="ww-board"[^>]*>)/,'$1<div class="hx-demo-guide" aria-live="polite" data-hx-guide><strong></strong><p></p></div>');
  exercise=exercise.replace(/<div class="ww-more">[\s\S]*?<\/div>(?=\s*<\/div>\s*<\/section>)/,'<div class="ww-more">'+link(root(l)+'demo/project-plannen/',t(l,'Verder met een volledige projectplanning|Weiter mit einem vollständigen Projektplan|Continue with a full project schedule'),'button ghost','data-hx-event="demo_intent"')+'<p>'+link(root(l)+'functies/capaciteitsplanning/',t(l,'Lees hoe je capaciteit controleert|Kapazitätsprüfung kennenlernen|Learn how to check capacity'))+'</p></div>');
  const pricing=await readFile(path.join(out,root(l).slice(1),'tarieven/index.html'),'utf8');
  const body=[hero,mobileWorkflow(l),chooser(l,cases,branches,cards),exercise,costs(l,parts[5],pricing)].join('\n');
  if(sections(body).length!==5)throw Error('Homepage must have five sections');
  html=html.replace(main,body).replace('<body','<body data-home-experience="20261221-r16"').replace('</head>','<link rel="stylesheet" href="/assets/cws-growth/home-experience.css?v=20261221-r16"><script defer src="/assets/cws-growth/home-experience.js?v=20261220-r11"></script></head>');
  await writeFile(file,html);
 }
 for(const name of ['home-experience.css','home-experience.js'])await writeFile(path.join(out,'assets/cws-growth',name),await readFile(new URL('./'+name,import.meta.url),'utf8'));
 console.log('Guided homepage: 3 languages, product selector, 24-industry chooser, capacity exercise and clear pricing');
}
