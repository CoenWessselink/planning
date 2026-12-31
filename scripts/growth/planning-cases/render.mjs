import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';

const read = file => readFileSync(new URL(file,import.meta.url),'utf8');
const languages = ['nl','en','de'];
const hubs = ['/functies/praktijkgids/','/en/functies/field-guide/','/de/functies/praxiswissen/'];
const definitions = [
  ['steel',['productieplanning-staalbouw','steel-fabrication-schedule','produktionsplanung-stahlbau']],
  ['build',['bouwplanning-6-weken','six-week-lookahead-schedule','sechs-wochen-vorschau-bau']],
  ['capacity',['capaciteitsplanning-werkplaats','workshop-capacity-planning','kapazitaetsplanung-werkstatt']]
];
export const planningCases = definitions.map(([caseId,localizedSlugs])=>{
  const pages=JSON.parse(read(caseId+'.json'));
  assert.equal(pages.length,3);
  const a={caseId,localizedSlugs};
  for(const [i,page] of pages.entries()){
    assert(page.title.endsWith(' | CWS Planning') && page.title.length<=65);
    assert(page.description.length>=120 && page.description.length<=165);
    assert(page.columns.length===4 && page.rows.length===6 && page.rows.every(row=>row.length===4));
    assert(page.steps.length===4 && page.faq.length===3 && page.checklist.length>=4);
    a[languages[i]]={...page,title:page.title.replace(/ \| CWS Planning$/,'')};
  }
  return a;
});

function worksheet(page,l){
  // Static authored cells only. Keep the signed balances numeric when opened in Excel.
  const cell=value=>{
    if(/^[+−]?\d+$/.test(value))return String(Number(value.replace('−','-')));
    assert(!/^\s*[=+@-]/.test(value));
    return '"'+value.replaceAll('"','""')+'"';
  };
  return '\uFEFF'+[page.columns,...page.rows].map(row=>row.map(cell).join(l==='en'?',':';')).join('\r\n')+'\r\n';
}

function scenario(id,t){
  const heading=t('Probeer het zelf|Try a change|Selbst ausprobieren');
  const steel=id==='steel';
  const label=steel?t('Uren voor kolom K02 en ligger L02|Hours for column K02 and beam L02|Stunden für Stütze K02 und Träger L02'):
    t('Uren van samenstellen naar lassen|Hours moved from fit-up to welding|Stunden vom Zusammenbau zum Schweißen');
  const caption=steel?t('Er is nog 28 uur werk tot vrijdag.|The crew needs 28 hours by Friday.|Bis Freitag sind noch 28 Stunden Arbeit nötig.'):
    t('Eén collega kan donderdag maximaal 8 uur bijspringen.|One worker can cover up to 8 hours on Thursday.|Eine Fachkraft kann am Donnerstag bis zu 8 Stunden aushelfen.');
  const control=id==='build' ? `
    <label for="case-input">${t('Welke vleugel is maandag in week 13 vrij?|Which wing is ready on Monday of week 13?|Welcher Flügel ist am Montag in KW 13 frei?')}</label>
    <select id="case-input">
      <option>${t('Oost en west|East and west|Ost und West')}</option>
      <option>${t('Alleen west|West only|Nur West')}</option>
      <option>${t('Alleen oost|East only|Nur Ost')}</option>
      <option>${t('Geen van beide|Neither|Keiner von beiden')}</option>
    </select>` : `
    <label for="case-input">${label}</label>
    <span>${caption}</span>
    <input id="case-input" type="range" min="${steel?16:0}" max="${steel?40:8}" value="${steel?32:0}" step="1">`;
  return `<aside class="pc-test" hidden><small>${heading}</small>${control}<output for="case-input" aria-live="polite"></output></aside>`;
}

export function renderCase({a,page:p,esc,l,t,dir,write,demo,price,home,mainLink,related}){
  const id=a.caseId;
  const name=a.localizedSlugs[languages.indexOf(l)];
  const file=dir+name+'.csv';
  write(file,worksheet(p,l));
  const caption=id==='capacity'?t('Uren per bewerking|Hours by operation|Stunden je Arbeitsgang'):
    id==='steel'?t('Vrijgave per vracht|Release by load|Freigabe je Ladung'):t('Week 10 tot en met 15|Weeks 10 to 15|KW 10 bis 15');
  const table=`<table><caption>${caption}</caption><thead><tr>${p.columns.map(h=>`<th scope="col">${esc(h)}</th>`).join('')}</tr></thead>
    <tbody>${p.rows.map(row=>`<tr><th scope="row">${esc(row[0])}</th>${row.slice(1).map((v,i)=>`<td data-label="${esc(p.columns[i+1])}">${esc(v)}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
  const view=t('Bekijk de demo|View demo|Demo ansehen');
  const topic=id==='capacity'?'functies/capaciteitsplanning/':id==='steel'?'voor-wie/staalbouwer/':'voor-wie/aannemer/';
  const feature=id==='capacity'?t('Capaciteit in CWS|Capacity in CWS|Kapazität in CWS'):
    id==='steel'?t('Planningssoftware voor staalbouw|Steel planning software|Planungssoftware für Stahlbau'):
    t('Bouwplanning voor aannemers|Scheduling for contractors|Bauzeitenplanung für Bauunternehmen');
  return `<div class="pc" data-case="${id}">
    <div class="pc-intro">
      <div>${mainLink}
        <h1>${esc(p.h1)}</h1><p class="lead">${esc(p.lead)}</p>
        <div class="links"><a class="cta" href="${file}" download>${t('Download het schema|Download schedule|Plan herunterladen')} (CSV)</a>
        <a href="${demo}">${view} →</a></div>
      </div>
      ${scenario(id,t)}
    </div>
    <section class="pc-example">
      <small>${t('Praktijkvoorbeeld|Worked example|Praxisbeispiel')}</small>
      <h2>${esc(p.caseTitle)}</h2><p>${esc(p.caseIntro)}</p>
      ${table}
      <p class="pc-insight">${esc(p.insight)}</p>
    </section>
    <section class="pc-steps"><h2>${esc(p.howTitle)}</h2>
      <ol>${p.steps.map(([h,v])=>`<li><h3>${esc(h)}</h3><p>${esc(v)}</p></li>`).join('')}</ol>
    </section>
    <div class="pc-split">
      <section><h2>${esc(p.scenarioTitle)}</h2>${p.scenario.map(s=>`<p>${esc(s)}</p>`).join('')}</section>
      <section class="pc-list"><h2>${t('Checklist voor het overleg|Meeting checklist|Checkliste für die Besprechung')}</h2>
        ${p.checklist.map(item=>`<label><input type="checkbox"><span>${esc(item)}</span></label>`).join('')}
        <div class="pc-progress" hidden><output aria-live="polite"></output><button type="button">${t('Opnieuw|Reset|Zurücksetzen')}</button></div>
      </section>
    </div>
    <section class="pc-demo">
      <h2>${t('Zo plan je dit in CWS Planning|Set this up in CWS Planning|So planen Sie mit CWS Planning')}</h2>
      <p>${esc(p.cws)}</p>
      <div class="links"><a class="cta" href="${demo}">${view}</a><a href="${home+topic}">${feature}</a>
        <a href="${price}">${t('Tarieven|Pricing|Preise')}</a></div>
    </section>
    <section><h2>${t('Veelgestelde vragen|Frequently asked questions|Häufige Fragen')}</h2>
      ${p.faq.map(([q,v])=>`<details><summary>${esc(q)}</summary><p>${esc(v)}</p></details>`).join('')}
    </section>
    <section><h2>${t('Andere praktijkvoorbeelden|More worked examples|Weitere Praxisbeispiele')}</h2>${related}</section>
  </div>`;
}

// Attach links after the earlier page enrichments, so their introductory copy stays intact.
export function linkPlanningCases(out){
  const changed=new Set();
  for(const ext of ['css','js'])writeFileSync(join(out,'assets/cws-growth/cases.'+ext),read('cases.'+ext));
  for(const [i,lang] of languages.entries()){
    const root=i?'/'+lang+'/':'/';
    const examples=root+'functies/'+['praktijkvoorbeelden','worked-examples','praxisbeispiele'][i]+'/';
    const sources={
      steel:[root+'voor-wie/staalbouwer/',examples+['staalbouw','steel-fabrication','stahlbau'][i]+'/',hubs[i]+['werkplaatsplanning-staalbouw','steel-fabrication-workshop-planning','werkstattplanung-stahlbau'][i]+'/'],
      build:[root+'voor-wie/aannemer/',examples,examples+['aannemer','contractor','bauunternehmen'][i]+'/',hubs[i]+['bouwplanning-aannemer','construction-scheduling-contractor','bauzeitenplan-bauunternehmen'][i]+'/'],
      capacity:[root+'functies/capaciteitsplanning/',root+'voor-wie/productie-montage/',hubs[i]+['capaciteitsplanning-berekenen','calculate-capacity-planning','kapazitaetsplanung-berechnen'][i]+'/']
    };
    changed.add(hubs[i]);
    for(const a of planningCases){
      const target=hubs[i]+a.localizedSlugs[i]+'/';
      const text=a[lang].title;
      assert(!/[<&"]/.test(text));
      for(const src of sources[a.caseId]){
        const f=join(out,src,'index.html');
        const html=readFileSync(f,'utf8');
        const result=html.replace(/(<p class="lead"[^>]*>[\s\S]*?<\/p>)/,`$1<p class="pc-ref"><a href="${target}">${text} →</a></p>`);
        assert.notEqual(result,html,'No introduction on '+src);
        writeFileSync(f,result);
        changed.add(src);
      }
    }
  }
  const sitemap=join(out,'sitemap.xml');
  writeFileSync(sitemap,readFileSync(sitemap,'utf8').replace(/<url>\s*<loc>(.*?)<\/loc>[\s\S]*?<\/url>/g,(item,loc)=>
    changed.has(new URL(loc).pathname)?item.replace(/<lastmod>.*?<\/lastmod>/,'').replace('</loc>','</loc><lastmod>2026-12-31</lastmod>'):item));
}
