import {applyR09} from './r09.mjs'
import {applyR08} from './r08.mjs'
const pages = [
  [
    "/functies/praktijkgids/projectplanning-software-kiezen/",
    "Past de montage nog in week 12?",
    "Een staalbouwer plant 24 uur zagen, 40 uur lassen en 16 uur montage. Dezelfde ploeg heeft 72 uur beschikbaar. Verplaats de montage een dag en kijk of het tekort van 8 uur verdwijnt. Binnen dezelfde week blijft de werkdruk gelijk.",
    "Wat test ik tijdens een demo?",
    "Schuif het laswerk op. Controleer de start van de montage, de uren per ploeg en de leverdatum. Vergelijk daarna de gewijzigde planning met het origineel.",
    "Zagen|Lassen|Montage",
    "Ploeguren beschikbaar|Tekort|Ruimte|Download de voorbeeldplanning voor Excel"
  ],
  [
    "/en/functies/field-guide/choose-project-planning-software/",
    "Will installation still fit in week 12?",
    "A steel crew needs 24 hours for cutting, 40 for welding and 16 for installation. With 72 hours available, moving installation from Thursday to Friday leaves the same eight-hour shortfall.",
    "What should I test in a demo?",
    "Delay welding. Check the installation start, crew workload and handover date against the original schedule.",
    "Cutting|Welding|Installation",
    "Available crew hours|Shortfall|Spare hours|Download the sample schedule for Excel"
  ],
  [
    "/de/functies/praxiswissen/projektplanungssoftware-auswaehlen/",
    "Passt die Montage noch in KW 12?",
    "Eine Stahlbaukolonne braucht 24 Stunden zum Sägen, 40 zum Schweißen und 16 für die Montage. Bei 72 verfügbaren Stunden fehlen acht Stunden, auch wenn die Montage von Donnerstag auf Freitag rückt.",
    "Was sollte ich in der Demo prüfen?",
    "Verschieben Sie die Schweißarbeiten. Vergleichen Sie Montagebeginn, Auslastung und Übergabetermin mit dem ursprünglichen Plan.",
    "Sägen|Schweißen|Montage",
    "Verfügbare Stunden|Fehlstunden|Freie Stunden|Beispielplan für Excel herunterladen"
  ]
]
const product=0
import fs from 'node:fs'
import path from 'node:path'
const read=f=>fs.readFileSync(f,'utf8')
function file(dir,url){
 const p=path.join(dir,url)
 const f=[path.join(p,'index.html'),p+'.html'].find(f=>fs.existsSync(f))
 if(!f) throw Error('R07 missing '+url)
 return f
}
export function enrich(dir){
 const start=product===0?1:3
 for(const [i,[url,title,intro,q,answer,options,extra]] of pages.entries()){
 const f=file(dir,url), lang=Math.floor(i/start)
 const [a,b,c,d,e,g,h]=(options||'').split('|')
 const links=product===0?[]:pages.slice(lang*3,lang*3+3).filter(p=>p[0]!==url)
 let body='',csv='',js=''
 const id='r07-'+product+'-'+i
 if(product===0){
 const [hours,minus,plus,download]=extra.split('|')
 body=[a,b,c].map((t,j)=>'<div>'+t+' · '+[24,40,16][j]+' h <meter style="display:block;width:100%" min="0" max="80" value="'+[24,40,16][j]+'"></meter></div>').join('')+
 '<label>'+hours+' <input type="range" min="40" max="120" value="72" step="4"></label> <output>72 h · '+minus+' 8 h</output>'
 js="const input=root.querySelector('input');input.oninput=()=>{let n=Number(input.value);root.querySelector('output').textContent=n+' h · '+(n<80?"+JSON.stringify(minus)+":"+JSON.stringify(plus)+")+' '+Math.abs(n-80)+' h'}"
 csv=[download,['ID;'+['Taak;Week;Uren;Voorganger','Task;Week;Hours;Predecessor','Aufgabe;KW;Stunden;Vorgänger'][lang],'1;'+a+';12;24;','2;'+b+';12;40;1','3;'+c+';12;16;2']]
 }
 if(product===1&&i%3===1){
 body='<label>'+a+' <input type="date" value="2027-01-11"></label><ul>'+[e,g,h].map((t,j)=>'<li>'+t+' · 2027-01-'+[10,15,28][j]+' · <span>'+[b,c,d][j]+'</span></li>').join('')+'</ul>'
 js="const input=root.querySelector('input');input.oninput=()=>root.querySelectorAll('li span').forEach((el,j)=>{const days=(Date.UTC(2027,0,[10,15,28][j])-input.valueAsNumber)/86400000;el.textContent=Number.isNaN(days)?'—':("+JSON.stringify([b,c,d]) +")[days<0?0:days<=7?1:2]})"
 }
 if(product===2&&options){
 body=[a,b,c].map(t=>'<div><label><input type="checkbox"> '+t+'</label></div>').join('')
 csv=[d,[['Project;Tekening;Las;Foto;Status;Actie','Project;Drawing;Weld;Photo;Status;Action','Projekt;Zeichnung;Naht;Foto;Status;Maßnahme'][lang],'DEMO A;T12 B;L-017;L017-02;'+['Open;Overzichtsfoto vragen','Open;Request overview photo','Offen;Übersichtsbild anfordern'][lang]]]
 }
 if(js){fs.writeFileSync(path.join(dir,id+'.js'),'(()=>{const root=document.getElementById("'+id+'");if(!root)return;'+js+'})();');body+='<script defer src="/'+id+'.js"></script>'}
 if(csv){fs.writeFileSync(path.join(dir,id+'.csv'),'\ufeff'+csv[1].join('\r\n')+'\r\n');body+='<p><a download href="/'+id+'.csv">'+csv[0]+' (CSV)</a></p>'}
 const section='<section id="'+id+'" style="max-width:68ch;margin:2rem auto;padding:1.25rem;border:1px solid currentColor;border-radius:1rem;overflow-wrap:anywhere"><h2>'+title+'</h2><p>'+intro+'</p>'+body+'<details><summary style="cursor:pointer;font-weight:600">'+q+'</summary><p>'+answer+'</p></details>'+links.map(([u,t])=>'<p><a href="'+u+'">'+t+'</a></p>').join('')+'</section>'
 let html=read(f)
 if(!html.includes('</main>')||html.includes('id="'+id+'"'))throw Error(f)
 html=html.replace('</main>',()=>section+'</main>')
 if(product===1||product===0)html=html.replace(/<title>[^<]+<\/title>/,t=>t.length>75?t.replace(/\s*[|–—]\s*CWS[^<]+/,''):t)
 fs.writeFileSync(f,html)
 }

 for(let lang=0;lang<3;lang++){
 const home=[['/','/en/','/de/'],['/','/en/','/de/'],['/nl/','/','/de/']][product][lang]
 const f=file(dir,home),html=read(f)
 const links=pages.slice(lang*start,lang*start+start).map(([url,t])=>'<p><a href="'+url+'">'+t+'</a></p>').join('')
 const tag=html.includes('</main>')?'</main>':'<footer'
 if(!html.includes(tag))throw Error(f)
 fs.writeFileSync(f,html.replace(tag,()=>'<aside style="max-width:68ch;margin:2rem auto;padding:1rem"><h2>'+['Uit de praktijk','Practical examples','Praxisbeispiele'][lang]+'</h2>'+links+'</aside>'+tag))
 }
 applyR08(dir)
 applyR09(dir)
}
