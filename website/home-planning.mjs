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
    .replace(/(\/assets\/website\/home\.(?:css|js))\?v=[^"]+/g,'$1'+version);
}
