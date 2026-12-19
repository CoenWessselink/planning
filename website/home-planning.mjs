// Home-page product images use the same localised files as the module pages.
// Each screenshot is a direct image link, including without JavaScript.
const copy={
  nl:{
    title:'Twee projecten op één planbord',
    intro:'Jan en Piet starten samen in Hal Noord. Een halfuur later gaat Ahmed in Hal Zuid aan de slag. Bekijk wie wanneer werkt en open de weekplanning op mobiel.',
    example:'Fictieve projecten',board:'Planbord',mobile:'Mobiele Gantt',enlarge:'Vergroten',
    boardAlt:'Dagplanning voor Hal Noord en Hal Zuid met vijf taken, medewerkers en een tijdas in uren',
    phoneAlt:'Mobiele weekplanning voor Hal Noord met drie taken, voortgang en zoomknoppen',
    module:'Planbord bekijken',gantt:'Gantt bekijken',demo:'Bekijk de demo'
  },
  en:{
    title:'Two projects on one planning board',
    intro:'Jan and Piet start together in North Hall. Half an hour later, Ahmed starts in South Hall. See who works when and open the weekly schedule on mobile.',
    example:'Fictional projects',board:'Planning board',mobile:'Mobile Gantt',enlarge:'Enlarge',
    boardAlt:'Daily schedule for North Hall and South Hall showing five tasks, assigned staff and an hourly timeline',
    phoneAlt:'Weekly mobile schedule for North Hall showing three tasks, progress and zoom controls',
    module:'Explore the planning board',gantt:'Explore Gantt',demo:'View the demo'
  },
  de:{
    title:'Zwei Projekte auf einer Plantafel',
    intro:'Jan und Piet beginnen gemeinsam in Halle Nord. Eine halbe Stunde später startet Ahmed in Halle Süd. Sehen Sie, wer wann arbeitet, und öffnen Sie die mobile Wochenansicht.',
    example:'Fiktive Projekte',board:'Plantafel',mobile:'Mobiles Gantt',enlarge:'Vergrößern',
    boardAlt:'Tagesplanung für Halle Nord und Halle Süd mit fünf Aufgaben, Mitarbeitern und Stundenachse',
    phoneAlt:'Mobile Wochenplanung für Halle Nord mit drei Aufgaben, Fortschritt und Zoomtasten',
    module:'Plantafel ansehen',gantt:'Gantt ansehen',demo:'Demo ansehen'
  }
};
export function homePlanning(content,language,version){
  const c=copy[language];
  function picture(kind,asset,width,height,alt,label){
    const src='/assets/website/planning-'+asset+'-'+language+'.png'+version;
    return `<a class="screen-link" data-product-view="${kind}" href="${src}">
      <img src="${src}" width="${width}" height="${height}" alt="${alt}" loading="lazy" decoding="async">
      <span class="screen-label"><span>${label}</span><strong>${c.enlarge}<span aria-hidden="true"> ⤢</span></strong></span></a>`;
  }
  const section=`<section class="section release-planboard-section" aria-labelledby="product-views-title"><div class="container">
    <div class="eyebrow">${c.example}</div>
    <h2 id="product-views-title">${c.title}</h2>
    <p class="lead">${c.intro}</p>
    ${projectOverview(language)}
    <div class="product-views">
      ${picture('board','planbord',1440,1360,c.boardAlt,c.board)}
      ${picture('mobile','gantt-mobile',390,844,c.phoneAlt,c.mobile)}
    </div>
    <div class="actions"><a class="button" href="/demo/">${c.demo}</a><a class="button secondary" href="/functies/modules/planbord/">${c.module}</a><a class="button secondary" href="/functies/modules/gantt/">${c.gantt}</a></div>
  </div></section>`;
  const anchor='<section class="section home-video-section">';
  if(!content.includes(anchor))throw Error('Missing product presentation anchor');
  return content.replace(/<section class="section release-planboard-section">.*?<\/section>/s,'')
    .replace(anchor,section+anchor)
    .replace(/(\/assets\/website\/home\.(?:css|js))\?v=[^"]+/g,'$1?v=20261219-overview-r09');
}

// A schematic view of the same five assignments as the real board capture
// (capture-release-products.mjs). No live company or project data is read.
export function projectOverview(language,workflow=false){
  const t=words=>words.split('|')[{nl:0,en:1,de:2}[language]];
  const title=t('Twee projecten en hun fasen op één tijdlijn|Two projects and their phases on one timeline|Zwei Projekte und ihre Phasen auf einer Zeitachse');
  const date=t('7 december 2026|7 December 2026|7. Dezember 2026');
  const projects=[
    [t('Hal Noord|North Hall|Halle Nord'),[
      [t('Samenstellen|Fit steelwork|Teile fügen'),'Jan &amp; Piet','07:00','09:00'],
      [t('Lassen liggers|Weld beams|Träger schweißen'),'Jan','09:00','12:00'],
      [t('Maatcontrole|Check dimensions|Maßkontrolle'),'Jan','13:00','15:00']
    ]],
    [t('Hal Zuid|South Hall|Halle Süd'),[
      [t('Platen boren|Drill plates|Platten bohren'),'Ahmed','07:30','09:30'],
      [t('Nabewerken|Finish plates|Nacharbeiten'),'Lisa','13:00','15:00']
    ]]
  ];
  const slot=time=>(Number(time.slice(0,2))-7)*2+Number(time.slice(3))/30+1;
  const prefix=workflow&&language!=='nl'?'/'+language:'';
  const trial=prefix+'/inloggen/?next='+encodeURIComponent('/beheer/?trial=1&lang='+language);
  const rows=projects.map(([name,jobs],i)=>`<span class="case-hall hall-${i}" data-example-project="${i+1}">
    <strong>${name}</strong>
    ${jobs.map(([job,person,start,end],index)=>{
      const phase=index===jobs.length-1?(i?t('Afwerking|Finishing|Nachbearbeitung'):t('Controle|Inspection|Prüfung')):t('Productie|Production|Produktion');
      return `<span class="case-line"><span class="case-task"><small>${phase}</small><b>${job}</b></span><span class="case-who">${person} <small>${start}–${end}</small></span><span class="case-track" aria-hidden="true"><i style="grid-column:${slot(start)}/${slot(end)}"></i></span></span>`;
    }).join('')}
  </span>`).join('');
  return `<div class="case-plan" data-example-schedule>
    <div class="case-heading"><b>${title}</b><span>${copy[language].example} · ${date}</span></div>
    <button type="button" class="case-zoom" aria-haspopup="dialog" aria-label="${copy[language].enlarge} · ${title}">
      <span class="case-grid">
        <span class="case-line case-scale"><span>${t('Fase en taak|Phase and task|Phase und Vorgang')}</span><span>${t('Wie en wanneer|Who and when|Wer und wann')}</span><span aria-hidden="true">${Array.from({length:9},(_,i)=>'<span>'+String(i+7).padStart(2,'0')+':00</span>').join('')}</span></span>
        ${rows}
      </span>
      <span class="case-expand">${copy[language].enlarge} <span aria-hidden="true">⤢</span></span>
    </button>
    <div class="case-actions"><a class="button" href="${trial}">${t('14 dagen gratis proberen|Try free for 14 days|14 Tage kostenlos testen')}</a>${workflow?'<a class="button secondary" href="'+prefix+'/demo/">'+copy[language].demo+'</a>':''}</div>
    <dialog aria-label="${title}"><form method="dialog"><strong>${title}</strong><button type="submit" autofocus>${t('Sluiten|Close|Schließen')} ×</button></form><div class="case-scroll" tabindex="0"></div></dialog>
  </div>`;
}
