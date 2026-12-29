import {escapeHTML as esc} from './i18n.mjs';

// Published offer for new customers. The order form only enables plans that
// the approved catalogue actually offers, identified by id as well as period.
export const offers = [
  ['gantt', 39, 399],
  ['complete', 59, 599],
  ['gantt-capacity', 54],
  ['gantt-planboard', 54]
];

export function pricingPage(content, lang) {
  const t = (nl,en,de) => esc(({nl,en,de})[lang]);
  const capacity = t('Capaciteit','Capacity','Kapazität');
  const board = t('Planbord','Planning board','Plantafel');
  const details = {
    gantt: [
      'Gantt', t('Basis','Base plan','Grundpaket'),
      t('Plan projecten, leg afhankelijkheden vast en nodig partners uit voor de taken die hen aangaan.',
        'Schedule projects, link tasks and invite partners to see just the work that involves them.',
        'Planen Sie Projekte, verknüpfen Sie Vorgänge und laden Sie Partner zu den für sie relevanten Arbeiten ein.')
    ],
    complete: [
      t('Compleet','Complete','Komplett'), t('Beide uitbreidingen','Both add-ons','Beide Erweiterungen'),
      t('Combineer Gantt met Capaciteit en Planbord. U bespaart € 10 per maand vergeleken met beide losse uitbreidingen.',
        'Combine Gantt with Capacity and Planning board. Save €10 a month compared with adding both separately.',
        'Gantt mit Kapazität und Plantafel. Sie sparen 10 € monatlich gegenüber der Einzelbuchung beider Erweiterungen.')
    ],
    'gantt-capacity': [
      'Gantt + '+capacity, t('Uitbreiding · + € 15 per maand','Add-on · + €15 a month','Erweiterung · + 15 € im Monat'),
      t('Vergelijk de benodigde uren met de beschikbare uren per afdeling. Uw bezetting blijft privé.',
        'Compare hours needed with hours available by department. Staffing details stay private.',
        'Vergleichen Sie benötigte und verfügbare Stunden je Abteilung. Ihre Auslastung bleibt intern.')
    ],
    'gantt-planboard': [
      'Gantt + '+board, t('Uitbreiding · + € 15 per maand','Add-on · + €15 a month','Erweiterung · + 15 € im Monat'),
      t('Verdeel werk over mensen, machines en middelen per dag, week of maand. Ook zonder Capaciteit.',
        'Assign people, equipment and machines by day, week or month. Works independently of Capacity.',
        'Planen Sie Personal, Maschinen und Betriebsmittel pro Tag, Woche oder Monat. Auch ohne Kapazität.')
    ]
  };
  const per = {month:t('per maand','per month','pro Monat'),year:t('per jaar','per year','pro Jahr')};
  const info = t('Vraag informatie aan','Request information','Informationen anfordern');
  const row = (key,period,amount) => {
    const value = new Intl.NumberFormat({nl:'nl-NL',de:'de-DE',en:'en-GB'}[lang],{style:'currency',currency:'EUR'}).format(amount).replaceAll('\u00a0',' ');
    return '<article class="module-price" data-plan-id="'+key+'-'+period+'" data-plan-interval="'+period+'">'+
      '<div><strong data-plan-price>'+value+'</strong><span data-plan-tax>'+per[period]+'</span></div>'+
      '<a class="button '+(period==='year'?'secondary':'')+'" data-plan-action href="/contact/?interest=tarieven">'+info+'</a></article>';
  };
  const cards = offers.map(([key,month,year]) => {
    const [name,heading,explanation] = details[key];
    return '<div class="module-product'+(key==='gantt'?' featured':'')+'">'+
      '<p class="module-eyebrow">'+heading+'</p><h2>'+name+'</h2><p>'+explanation+'</p>'+
      '<div class="module-prices">'+row(key,'month',month)+(year?row(key,'year',year):'')+'</div></div>';
  }).join('');
  const note = t('Alle prijzen zijn exclusief btw en gelden per bedrijf voor maximaal vijf gebruikers. Externe gasten kunnen gratis reageren. Een losse uitbreiding is alleen per maand verkrijgbaar.',
    'All prices exclude VAT and cover up to five users per company. External guests can reply for free. Individual add-ons are available on monthly plans only.',
    'Alle Preise verstehen sich zzgl. MwSt. und gelten für bis zu fünf Benutzer je Unternehmen. Externe Gäste können kostenlos antworten. Einzelne Erweiterungen sind nur monatlich erhältlich.');
  const heading = t('Gantt vanaf € 39 per maand','Gantt from €39 a month','Gantt ab 39 € pro Monat');
  const intro = t('Met Gantt stemmen partners gratis af over gedeelde taken. Voeg Capaciteit of Planbord naar keuze toe.',
    'With Gantt, partners can respond to shared tasks for free. Add Capacity or Planning board as needed.',
    'Mit Gantt stimmen Sie geteilte Vorgänge kostenlos mit Partnern ab. Ergänzen Sie Kapazität oder Plantafel nach Bedarf.');
  const anchor = /<div class="plan-grid" data-plan-grid>[\s\S]*?<\/article><\/div>(?=<div class="billing-notice" data-catalog-notice>)/;
  if (!anchor.test(content)) throw Error('Missing pricing anchor');
  return content.replace('class="page-hero page-center"','class="page-hero page-center module-hero"').replace(/<h1\b[\s\S]*?<\/h1><p class="lead"[^>]*>.*?<\/p>/s, '<h1>'+heading+'</h1><p class="lead">'+intro+'</p>')
    .replace(anchor, legacy => '<div class="module-pricing" data-plan-grid><p class="module-pricing-note">'+note+'</p>'+cards+
      '</div><template id="legacy-pricing">'+legacy+'</template>');
}
