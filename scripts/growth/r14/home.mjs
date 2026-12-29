import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';

const source = name => new URL('./'+name,import.meta.url);
const data = JSON.parse(fs.readFileSync(source('data.json'),'utf8'));
const {weeks,project,crews,tasks} = data;
const times = Array.from({length:weeks},(_,i)=>i+1);
const total = a => a.reduce((x,y)=>x+y,0);
const duration = t => t.last-t.first+1;
const hours = total(tasks.map(t=>t.hours*duration(t)));
const required = crews.map((crew,c)=>times.map(w=>total(tasks
  .filter(t=>t.crew===c && t.first<=w && w<=t.last).map(t=>t.hours))));
const combined = times.map((_,n)=>total(required.map(r=>r[n])));
const available = total(crews.map(c=>c.available));
const languages = ['nl','en','de'];
const assetDir = '/assets/website/r14/';
const prefix = i=>i?'/'+languages[i]+'/':'/';
const numeric = (n,i)=>n.toLocaleString(['nl-NL','en-GB','de-DE'][i]);
const html = value=>String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;');
const icon = (d)=>'<svg width="20" height="20" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="'+d+'"/></svg>';
const printer=icon('M6 9V3h12v6M6 18H3V9h18v9h-3M6 14h12v7H6zM17 11.5h1');
const download=icon('M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5');
const schedule=icon('M3 4v16h18M6 6h7v2H6zM10 11h7v2h-7zM15 16h6v1h-6z');
const capacity=icon('M3 20h18M5 17v-6h3v6M11 17V4h3v13M17 17V8h3v9');
const arrow=icon('M12 4v16m-6-6 6 6 6-6');
const nameFor=(type,i)=>type+'-'+languages[i]+'.pdf';
const sourceID = createHash('sha256').update(JSON.stringify(data)).digest('hex');
function check(){
  assert.equal(weeks,20);
  assert.equal(tasks.length,30);
  assert.equal(new Set(tasks.map(t=>t.name[0])).size,30);
  assert.equal(hours,total(combined));
  assert.equal(hours,4944);
  for (const t of tasks) assert.ok(t.name.length===3 && t.first>=1 && t.last<=weeks && duration(t)>0 && t.hours>0 && crews[t.crew]);
  assert.deepEqual(required.flatMap((r,c)=>r.flatMap((h,n)=>h>crews[c].available?[[c,n+1,h-crews[c].available]]:[])),[[6,17,40]]);
  assert.equal(crews[6].available-required[6][17],40);
}
check();

function board(i,standalone=false){
  const t = labels=>labels.split('|')[i];
  const base=prefix(i), lang=languages[i], week=t('Week|Week|Woche');
  const label=t('Bouwplanning|Construction schedule|Bauzeitenplan');
  const unit=t('uur|hours|Stunden'), team=t('Ploeg|Crew|Team');
  const scheduleText=t('Planning|Schedule|Terminplan'), capText=t('Capaciteit|Capacity|Kapazität');
  const title=t('Bouwplanning voor zes rijwoningen|Construction schedule for six terraced houses|Bauzeitenplan für sechs Reihenhäuser');
  const rowNames=[t('Beschikbaar|Available|Verfügbar'),t('Benodigd|Required|Bedarf'),t('Verschil|Balance|Differenz')];
  const summary=tasks.length+' '+t('taken|tasks|Aufgaben')+' · '+crews.length+' '+t('ploegen|crews|Teams')+' · '+weeks+' '+t('weken|weeks|Wochen')+' · '+numeric(hours,i)+' '+unit;
  function pdf(type,text){
    const filename=nameFor(type,i), href=standalone?'#'+type+'-pdf':assetDir+filename;
    const dl=t('Download|Download|Herunterladen')+' · '+text+' (PDF)';
    return '<div class="bp-file"><a data-bp-pdf="'+type+'" href="'+href+'" target="_blank" rel="noopener">'+printer+text+'<span>PDF</span></a>'+
      '<a data-bp-pdf="'+type+'" href="'+href+'" download="CWS-'+filename+'" title="'+dl+'" aria-label="'+dl+'">'+download+'</a></div>';
  }
  const taskRows=tasks.map((task,n)=>{
    const crew=crews[task.crew], range=task.first+(task.last===task.first?'':'–'+task.last);
    const description=week+' '+range+' · '+task.hours+' '+t('uur per week|hours per week|Stunden pro Woche');
    return '<li class="bp-row" style="--c:'+crew.color+'"><span class="bp-name"><span aria-hidden="true">'+String(n+1).padStart(2,'0')+'</span>'+html(task.name[i])+'</span>'+
     '<span class="bp-crew">'+html(crew.name[i])+'</span><span class="bp-total">'+(task.hours*duration(task))+'<span> '+unit+'</span></span>'+
     '<span class="bp-span">'+description+'</span><span class="bp-track" aria-hidden="true" title="'+description+'">'+
     '<span class="bp-bar" style="grid-column:'+task.first+' / span '+duration(task)+'"></span></span></li>';
  }).join('');
  const head='<div class="bp-columns bp-row" aria-hidden="true"><span>'+t('Werkzaamheden|Activity|Arbeitsschritt')+'</span><span>'+team+'</span><span>'+t('Uren|Hours|Std.')+'</span>'+
    '<span class="bp-weeks">'+times.map(w=>'<span>'+w+'</span>').join('')+'</span></div>';
  function crewRows(c,need){
    const a=times.map(()=>c.available), series=[a,need,a.map((v,n)=>v-need[n])];
    return '<tbody><tr><th colspan="21" scope="rowgroup"><span style="--c:'+c.color+'">'+html(c.name[i])+'</span></th></tr>'+
      series.map((arr,n)=>'<tr class="bp-k'+n+'"><th scope="row">'+rowNames[n]+'</th>'+arr.map((v,w)=>
        '<td'+(n===2?' class="'+(v<0?'bp-over':v>0?'bp-spare':'bp-zero')+'"':'')+
        ' title="'+html(c.name[i])+' · '+week+' '+(w+1)+' · '+rowNames[n]+'">'+(v<0?'−'+(-v):v)+'</td>').join('')+'</tr>').join('')+'</tbody>';
  }
  const all={name:['Alle ploegen','All crews','Alle Teams'],color:'#112b46',available};
  const cap='<div class="bp-table" tabindex="0" role="region" aria-label="'+capText+'"><table><caption>'+t('Uren per ploeg en projectweek|Hours by crew and project week|Stunden je Team und Projektwoche')+'</caption><thead><tr><th scope="col">'+week+'</th>'+
    times.map(w=>'<th scope="col">'+w+'</th>').join('')+'</tr></thead>'+
    [6,0,1,2,3,4,5].map(n=>crewRows(crews[n],required[n])).join('')+crewRows(all,combined)+'</table></div>';
  const fn=base+'functies/'+t('praktijkvoorbeelden|worked-examples|praxisbeispiele')+'/';
  const links=[
    [base+'voor-wie/aannemer/','Aannemers|Contractors|Bauunternehmen'],
    [fn+t('staalbouw|steel-fabrication|stahlbau')+'/','Staalbouw|Steelwork|Stahlbau'],
    [base+'voor-wie/installateur/','Installatietechniek|Building services|Haustechnik'],
    [fn+t('renovatie|renovation|sanierung')+'/','Renovatie|Renovation|Sanierung'],
    [base+'voor-wie/infra/','Infra en GWW|Civil engineering|Tiefbau'],
    [fn,'Alle voorbeelden|All examples|Alle Beispiele']
  ];
  return '<section id="bouwplanning" class="bp" aria-labelledby="bp-title" data-plan-id="'+sourceID.slice(0,12)+'"><div class="bp-wrap">'+
    '<div class="bp-head"><div><div class="bp-kicker">CWS Planning &nbsp; / &nbsp; '+t('Voorbeeldproject|Sample project|Beispielprojekt')+'</div>'+
    '<h2 id="bp-title">'+title+'</h2><p>'+summary+'</p></div>'+
    '<div class="bp-prints"><span>'+t('Afdrukvoorbeelden|Print previews|Druckvorschau')+' · A3 '+t('liggend|landscape|Querformat')+'</span><div>'+pdf('planning',scheduleText)+pdf('capacity',capText)+'</div></div></div>'+
    '<div class="bp-frame"><div class="bp-tools"><div class="bp-switch" hidden>'+
    '<button type="button" aria-controls="bp-plan" aria-pressed="true">'+schedule+scheduleText+'</button>'+
    '<button type="button" aria-controls="bp-cap" aria-pressed="false">'+capacity+capText+'</button></div>'+
    '<span>'+t('Projectweek 1–20|Project weeks 1–20|Projektwochen 1–20')+'</span></div>'+
    '<div id="bp-plan" role="region" aria-label="'+label+'">'+head+'<ol>'+taskRows+'</ol></div>'+
    '<div id="bp-cap" role="region" aria-label="'+capText+'"><div class="bp-solve"><strong>'+t('Afbouw komt 40 uur tekort in week 17|Finishing is 40 hours over capacity in week 17|Im Ausbau fehlen in Woche 17 40 Stunden')+'</strong>'+
    '<p>'+t('Stucwerk en tegelwerk vragen elk 120 uur. De ploeg heeft 200 uur. Schuif 40 uur tegelwerk door naar week 18 als de werkvolgorde dat toelaat. Beide weken komen dan uit op 200 uur.|Plastering and tiling each need 120 hours. The crew has 200 hours. If the sequence allows, move 40 hours of tiling to week 18. Both weeks then need 200 hours.|Putz- und Fliesenarbeiten benötigen jeweils 120 Stunden. Das Team hat 200 Stunden. Wenn der Ablauf es zulässt, verschieben Sie 40 Stunden Fliesenarbeiten in Woche 18. Dann sind in beiden Wochen 200 Stunden eingeplant.')+'</p>'+
    '<div hidden><button type="button" data-week="1">'+week+' 1</button><button type="button" data-week="17">'+week+' 17–18</button></div></div>'+cap+'</div></div>'+
    '<p class="bp-fine">'+t('Fictief project. De balken tonen de werkweken. De uren per taak zijn gelijk verdeeld over die weken. Beschikbaar geldt voor de hele ploeg, benodigd alleen voor dit project.|Fictional project. Bars show working weeks. Each task’s hours are split evenly across its weeks. Availability covers the whole crew, demand covers this project only.|Fiktives Projekt. Die Balken zeigen die Arbeitswochen. Die Stunden einer Aufgabe verteilen sich gleichmäßig auf diese Wochen. Die Verfügbarkeit gilt für das gesamte Team, der Bedarf nur für dieses Projekt.')+'</p>'+
    '<div class="bp-next">'+links.map(([href,copy])=>'<a href="'+href+'">'+t(copy)+' <span aria-hidden="true">→</span></a>').join('')+'</div></div></section>';
}

export function addBoard(out){
  const dest=path.join(out,assetDir);
  fs.mkdirSync(dest,{recursive:true});
  for(const name of ['board.css','board.js']) fs.copyFileSync(source(name),path.join(dest,name));
  for (const [i,lang] of languages.entries()){
    for(const type of ['planning','capacity']){
      const file=nameFor(type,i), bytes=fs.readFileSync(source(file));
      assert.ok(bytes.subarray(0,5).toString()==='%PDF-' && bytes.length>8000,file);
      fs.writeFileSync(path.join(dest,file),bytes);
    }
    const file=path.join(out,prefix(i),'index.html');
    const before=fs.readFileSync(file,'utf8');
    const jump=['Bekijk de bouwplanning met 30 taken','View the 30-task construction schedule','Bauzeitenplan mit 30 Aufgaben ansehen'][i];
    const page=before.replace('<figure class="customer-proof"', '<a class="bp-jump" href="#bouwplanning">'+arrow+jump+'</a><figure class="customer-proof"')
      .replace('<section class="section cws-workflow cws-wf-full',()=>board(i)+'<section class="section cws-workflow cws-wf-full')
      .replace('</head>','<link rel="stylesheet" href="'+assetDir+'board.css"><script defer src="'+assetDir+'board.js"></script></head>');
    assert.equal(page.match(/id="bouwplanning"/g)?.length,1,lang);
    assert.equal(page.match(/class="bp-jump"/g)?.length,1,lang);
    fs.writeFileSync(file,page);
  }
}

export function preview(){
  const files=Object.fromEntries(['planning','capacity'].map(type=>[type,fs.readFileSync(source(nameFor(type,0))).toString('base64')]));
  return '<!DOCTYPE html><html lang="nl"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>CWS Planning · Bouwplanning en capaciteit</title><style>body{margin:0;font:16px/1.5 system-ui,sans-serif}'+fs.readFileSync(source('board.css'),'utf8')+'</style><body>'+
    board(0,true).replaceAll('href="/','href="https://www.cws-planning.com/')+
    '<script>const previews='+JSON.stringify(files)+';for(const [type,raw] of Object.entries(previews)){const blob=new Blob([Uint8Array.from(atob(raw),c=>c.charCodeAt(0))],{type:"application/pdf"});const url=URL.createObjectURL(blob);for(const a of document.querySelectorAll("[data-bp-pdf="+type+"]")) a.href=url;}'+fs.readFileSync(source('board.js'),'utf8')+'</script></body></html>';
}

