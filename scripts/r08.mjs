import fs from 'node:fs'
import path from 'node:path'
function add(dir,url,lang,title,desc,heading,body,links,client,terms){
 const base=path.join(dir,url)
 for(const [to] of links)if(!fs.existsSync(path.join(dir,to,'index.html')))throw Error(to)
 for(const f of [path.join(base,'index.html'),...(!url.endsWith('/')?[base+'.html']:[])]){
 let s=fs.readFileSync(f,'utf8')
 const canonical=s.match(/<link rel="canonical" href="([^"]+)"/)?.[1]
 if(!canonical||new URL(canonical).pathname!==url||!s.includes('</main>')||s.includes('id="r08"'))throw Error(f)
 if(title)s=s.replace(/<title>.*?<\/title>/,'<title>'+title+'</title>').replace(/(<meta (?:name|property)="(?:og:title|twitter:title)" content=")[^"]*/g,'$1'+title)
 if(desc)s=s.replace(/(<meta (?:name|property)="(?:description|og:description|twitter:description)" content=")[^"]*/g,'$1'+desc)
 const graph={'@context':'https://schema.org','@type':terms?'DefinedTermSet':'WebPageElement','@id':canonical+'#r08',name:heading,inLanguage:lang,url:canonical+'#r08',hasDefinedTerm:terms?.map(([name,description])=>({'@type':'DefinedTerm',name,description}))}
 const panel='<section id="r08" aria-labelledby="r08-title" style="box-sizing:border-box;max-width:48rem;margin:2rem auto;padding:clamp(16px,4vw,32px);border:1px solid #bdd5d8;border-radius:16px;background:#f4fafb;color:#15394a;line-height:1.55;overflow-wrap:anywhere"><h2 id="r08-title" style="color:inherit">'+heading+'</h2>'+body+'<p>'+links.map(([href,t])=>'<a style="color:#075b70;text-decoration:underline" href="'+href+'">'+t+'</a>').join(' · ')+'</p></section>'
 s=s.replace('</head>','<script type="application/ld+json">'+JSON.stringify(graph)+'</script></head>')
 const tag=s.match(/<\/h1>[\s\S]*?(<\/section>)/)
 const pos=tag?tag.index+tag[0].length:s.indexOf('</main>')
 const at=pos<s.indexOf('</main>')?pos:s.indexOf('</main>')
 s=s.slice(0,at)+panel+s.slice(at)
 if(client){
 fs.writeFileSync(path.join(dir,'r08.js'),'('+client.toString()+')()')
 s=s.replace('</body>','<script defer src="/r08.js"></script></body>')
 }
 fs.writeFileSync(f,s)
 }
}

function gantt(){
 const el=document.querySelector('#r08'),slider=el.querySelector('input')
 function update(){
 const shift=Number(slider.value)
 el.querySelectorAll('b[data-start]').forEach((b,i)=>{
 const start=Number(b.dataset.start)+(i?shift:0),end=start+Number(b.dataset.duration)-1
 b.style.marginLeft=((start-1)*10)+'%'
 b.textContent=start===end?start:start+'–'+end
 })
 el.querySelector('output').textContent=7+shift
 }
 slider.oninput=update
 update()
}
export function applyR08(dir){
 const cases=[
 ['staalbouwer',['Staalbouw','Steel fabrication','Stahlbau'],['Zagen|Lassen|Coaten|Montage','Cutting|Welding|Coating|Erection','Zuschnitt|Schweißen|Beschichtung|Montage'],['De profielen zijn gezaagd. De lasploeg komt later. Kijk wanneer de montageploeg kan starten en controleer de kraanreservering.','The beams are cut. The welding crew is delayed. Check the new erection date before confirming the crane booking.','Die Träger sind zugeschnitten. Das Schweißteam kommt später. Prüfen Sie den Montagetermin vor der Kranbuchung.']],
 ['aannemer',['Bouwplaats','Construction site','Baustelle'],['Opname|Stelwerk|Gevel|Controle','Survey|Framing|Cladding|Inspection','Aufmaß|Unterbau|Fassade|Abnahme'],['Het stelwerk begint later. Controleer of de steiger tot de gevelcontrole kan blijven staan.','Framing starts late. Check whether the scaffold can stay until the final inspection.','Der Unterbau verzögert sich. Kann das Gerüst bis zur Abnahme stehen bleiben?']],
 ['projectontwikkelaar',['Oplevering','Handover','Übergabe'],['Opname|Herstel|Controle|Overdracht','Walkthrough|Repairs|Checks|Handover','Begehung|Nacharbeit|Prüfung|Übergabe'],['Herstel begint later. Bekijk wanneer u de sleuteloverdracht met de koper kunt inplannen.','Repairs start late. Find a new date to hand over the keys to the buyer.','Die Nacharbeiten beginnen später. Wann können Sie die Schlüssel übergeben?']]]
 for(const [i,prefix] of ['/','/en/','/de/'].entries()){
 const guide=['/functies/praktijkgids/projectplanning-software-kiezen/','/en/functies/field-guide/choose-project-planning-software/','/de/functies/praxiswissen/projektplanungssoftware-auswaehlen/'][i]
 for(const [slug,name,tasks,copy] of cases){
 const primary=!i&&slug==='staalbouwer'
 const rows=tasks[i].split('|').map((t,j)=>'<div>'+t+'<div style="background:#dae6ec;border-radius:4px"><b data-start="'+[1,2,5,7][j]+'" data-duration="'+[1,3,2,1][j]+'" style="display:block;text-align:center;border-radius:4px;background:#09566c;color:white;width:'+[10,30,20,10][j]+'%;margin-left:'+[0,10,40,60][j]+'%">'+['1','2–4','5–6','7'][j]+'</b></div></div>').join('')
 add(dir,prefix+'voor-wie/'+slug+'/', ['nl','en','de'][i],primary?'Planningssoftware voor staalconstructie | CWS Planning':null,primary?'Van zagen tot montage in één Gantt-planning. Verschuif de lasploeg in het staalbouwvoorbeeld en zie direct op welke werkdag de montage start.':null,name[i]+[' in een Gantt-planning',' in a Gantt chart',' im Gantt-Diagramm'][i],
 '<p>'+copy[i]+'</p><label>'+['Vertraging van taak 2 in werkdagen','Task 2 delay in working days','Verzögerung von Aufgabe 2 in Arbeitstagen'][i]+' <span>0 <input style="width:60%;vertical-align:middle" type="range" min="0" max="3" value="0"> 3</span></label>'+rows+'<p>'+['Laatste taak start op werkdag ','Final task starts on working day ','Letzte Aufgabe ab Arbeitstag '][i]+'<output>7</output></p><details><summary>'+['Waarom schuift alles mee?','Why do later tasks move?','Warum verschieben sich die Folgetermine?'][i]+'</summary>'+['In dit voorbeeld volgt elke taak direct op de vorige, zonder buffer.','Each task starts immediately after the previous one, with no slack in this example.','In diesem Beispiel folgen die Aufgaben ohne Zeitpuffer aufeinander.'][i]+'</details>',[[guide,['Test uw capaciteitsplanning','Test your capacity plan','Kapazität prüfen'][i]]],gantt)
 }
 }
 add(dir,'/de/functies/planungssoftware-vergleichen/','de','Planungssoftware im Vergleich – 10 Tools für Projekte | CWS','Vergleichen Sie zehn Planungslösungen. Testen Sie mit einem verschobenen Montagetermin, wie sich Engpässe erkennen und Änderungen weitergeben lassen.','Praxistest für Excel, vPlan, MS Project und CWS Planning',
 '<p>Planen Sie in jedem Werkzeug zwei Baustellen mit derselben Montagekolonne. Baustelle A benötigt die Kolonne am Montag und Dienstag, Baustelle B am Mittwoch. Verschieben Sie A um einen Tag.</p><details><summary>Woran erkenne ich den Konflikt?</summary><p>Am Mittwoch ist die Kolonne doppelt eingeplant. Prüfen Sie, ob der Engpass automatisch erscheint oder ob Sie die Pläne abgleichen müssen. Verschieben Sie B auf Donnerstag und prüfen Sie die Ansicht der Bauleitung.</p></details><p>Halten Sie je Produkt die getestete Version, die benötigte Lizenz und die manuellen Schritte fest.</p>',[['/de/voor-wie/staalbouwer/','Montagetermin verschieben'],['/de/voor-wie/aannemer/','Baustellenbeispiel']])
}
