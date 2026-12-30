/* Public sandbox. User edits and spreadsheets never leave this tab. */
(() => {
 'use strict';
 const M=window.CWSBuild15, projects=window.CWSBuildProjects, root=document.querySelector('#bouwplanning');
 if(!root||!M||!projects?.length)return;
 const lang=document.documentElement.lang.split('-')[0],li=['nl','en','de'].indexOf(lang);
 const T=s=>s.split('|')[li], E=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
 const {sum,total,range,capacity,copy}=M;
 const fmt=n=>n.toLocaleString(['nl-NL','en-GB','de-DE'][li]);
 const L={gantt:T('Planning|Schedule|Terminplan'),capacity:T('Capaciteit|Capacity|Kapazität'),board:T('Planbord|Board|Plantafel'),team:T('Ploeg|Crew|Team'),task:T('Taak|Task|Aufgabe'),week:T('Week|Week|Woche'),hours:T('uur|hours|Stunden'),cancel:T('Annuleren|Cancel|Abbrechen'),apply:T('Toepassen|Apply|Anwenden'),edit:T('Zelf aanpassen|Edit schedule|Selbst anpassen'),excel:T('Eigen Excel importeren|Import Excel|Excel importieren'),template:T('Gebruik als template|Use as template|Als Vorlage nutzen'),trial:T('14 dagen gratis proberen|Try free for 14 days|14 Tage kostenlos testen'),print:T('Afdrukvoorbeeld|Print preview|Druckvorschau'),error:T('Controleer de taak, uren en beginweek.|Check the task, hours and start week.|Aufgabe, Stunden und Startwoche prüfen.'),back:T('Terug|Back|Zurück')};
 const err={limit:T('Maximaal 100 taken, 18 ploegen en 52 weken.|Up to 100 tasks, 18 crews and 52 weeks.|Maximal 100 Aufgaben, 18 Teams und 52 Wochen.'),order:T('Plan na de voorgangers. Verwijs alleen naar eerdere taaknummers.|Start after all predecessors. Only refer to earlier tasks.|Erst nach den Vorgängern beginnen. Nur frühere Aufgaben verknüpfen.'),columns:T('Koprij niet herkend. Gebruik de kolommen van het Excel-voorbeeld.|Header not recognised. Use the sample workbook columns.|Kopfzeile nicht erkannt. Bitte die Spalten der Excel-Vorlage nutzen.'),dates:T('Gebruik hele weeknummers of datums in alle regels.|Use either whole week numbers or dates throughout.|Einheitliche Wochennummern oder Datumswerte verwenden.'),crew:T('Gebruik één vaste weekcapaciteit per ploeg.|Use one weekly capacity per crew.|Eine feste Wochenkapazität pro Team angeben.')};
 const icon=path=>'<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+path+'"/></svg>';
 const icons={gantt:icon('M3 3v18h18M6 6h7v2H6zM10 11h7v2h-7zM14 16h6v1h-6z'),capacity:icon('M3 21h18M5 18V9h3v9M11 18V3h3v15M17 18v-6h3v6'),board:icon('M3 4h18v16H3zM3 9h18M9 10v10M15 10v10'),pdf:icon('M6 9V3h12v6M6 18H3V9h18v9h-3M6 14h12v7H6zM17 11h1'),wide:icon('M3 10V3h7M14 3h7v7M21 14v7h-7M10 21H3v-7'),undo:icon('M8 5L3 10l5 5M3 10h11a6 6 0 1 1 0 12'),file:icon('M5 2h10l4 4v16H5zM9 10l6 7m0-7-6 7')};
 const btn=(act,title,cls='',svg='',extra='')=>`<button type="button" class="${cls}" data-do="${act}" ${extra}>${svg}${E(title)}</button>`;
 const title=app=>app.label;
 const rootURL=lang==='nl'?'/':'/'+lang+'/';
 const href=()=>rootURL+'inloggen/?next='+encodeURIComponent('/beheer/?trial=1&lang='+lang+'&guided=1&sector='+d.sector);
 const trial=()=>`<a class="b15-primary" data-trial-link data-hx-event="trial_intent" href="${E(href())}">${L.trial} →</a>`;
 const draft=new Map();
 let d,base,stack=[],view='gantt',compare=false,wide=false,focusWeek=1,selected=0,busy=false;
 const q=s=>element.querySelector(s), stateKey=()=>d.id;
 const element=document.createElement('div');element.className='b15';
 const dialog=document.createElement('dialog');dialog.className='b15 b15-modal';
 const emit=(event,params={})=>{
   const detail={version:1,event,language:lang,source:'homepage',view,project:d.id==='local'?'custom':d.id,...params};
   document.dispatchEvent(new CustomEvent('cws:marketing-event',{detail}));
 };
 function choose(id){
   if(d)draft.set(stateKey(),{d,base,stack,selected});
   if(draft.has(id))({d,base,stack,selected}=draft.get(id));
   else{d=M.init(projects.find(x=>x.id===id)||projects[0]);base=copy(d);stack=[];selected=0;}
   compare=false;view='gantt';focusWeek=1;
 }
 const params=new URLSearchParams(location.hash.split('?')[1]||'');
 const pick=projects.find(x=>x.id===params.get('project'));
 choose(pick?.id||'housing');
 const menu=()=>projects.concat(d.id==='local'?[d]:draft.has('local')?[draft.get('local').d]:[]).map(x=>`<option value="${x.id}" ${d.id===x.id?'selected':''}>${E(title(x))} · ${x.tasks.length}</option>`).join('');
 const changed=(a,i)=>JSON.stringify(a)!==JSON.stringify(base.tasks[i]);
 const gridHead=(first,last)=>range(last-first+1).map(w=>`<span>${first+w}</span>`).join('');
 function schedule(){
   return `<div class="b15-gantt" style="--weeks:${d.weeks}"><div class="b15-row b15-axis"><span>${L.task}</span><span>${L.team}</span><span>${L.hours}</span><div class="b15-weeks">${gridHead(1,d.weeks)}</div></div><ol>${d.tasks.map((t,i)=>{
     const crew=d.crews[t.crew],before=base.tasks[i],diff=changed(t,i);
     const span=t.first+(t.first===t.last?'':'–'+t.last);
     const label=E(t.name+' · '+L.week+' '+span+' · '+t.alloc.join(' + ')+' '+L.hours);
     return `<li class="b15-row ${diff?'b15-changed':''}" style="--team:${crew.color}"><button type="button" class="b15-task" data-task="${i}" aria-label="${label}"><small>${String(i+1).padStart(2,'0')}</small>${E(t.name)}</button><span class="b15-team">${E(crew.name)}</span><span class="b15-num">${fmt(sum(t.alloc))}<i> · W${span}</i></span>
       <div class="b15-track" title="${label}">${compare&&diff?`<span class="b15-old" style="grid-column:${before.first}/${before.last+1}"></span>`:''}<button type="button" tabindex="-1" aria-hidden="true" class="b15-bar" data-bar="${i}" style="grid-column:${t.first}/${t.last+1}">${d.weeks<=27?span:''}</button></div></li>`;
   }).join('')}</ol></div>`;
 }
 function cap(rows){
   const names=[T('Beschikbaar|Available|Verfügbar'),T('Benodigd|Required|Bedarf'),T('Verschil|Balance|Differenz')];
   const totals=range(d.weeks).map(w=>Object.fromEntries(['available','need','free'].map(f=>[f,sum(rows.map(r=>r[w][f]))])));
   const indices=range(rows.length).sort((a,b)=>Math.min(...rows[a].map(c=>c.free))-Math.min(...rows[b].map(c=>c.free)));
   const groups=indices.concat([-1]).map(i=>{
     const list=i===-1?totals:rows[i];
     const team=i===-1?T('Alle ploegen|All crews|Alle Teams'):d.crews[i].name;
     return `<tbody><tr><th colspan="${d.weeks+1}"><b>${E(team)}</b></th></tr>${['available','need','free'].map((name,k)=>`<tr><th scope="row">${names[k]}</th>${list.map((c,j)=>`<td class="${k===2?c.free<0?'b15-neg':c.free>0?'b15-pos':'':''}" title="${E(team)} · W${j+1}">${c[name]}</td>`).join('')}</tr>`).join('')}</tbody>`;
   }).join('');
   return `<div class="b15-cap" tabindex="0" role="region" aria-label="${L.capacity}"><table style="min-width:${145+d.weeks*48}px"><thead><tr><th>${L.week}</th>${range(d.weeks).map(w=>'<th scope="col">'+(w+1)+'</th>').join('')}</tr></thead>${groups}</table></div>`;
 }
 function board(rows){
   const len=Math.min(6,d.weeks);
   const from=Math.min(focusWeek,d.weeks-len+1);
   return `<div class="b15-six">${btn('prev','← '+L.week,'','',from===1?'disabled':'')}<b>W${from} – W${from+len-1}</b>${btn('next',L.week+' →','','',from+len>d.weeks?'disabled':'')}</div>
    <div class="b15-cap" tabindex="0" role="region" aria-label="${L.board}"><table class="b15-board" style="min-width:${150+len*145}px"><thead><tr><th>${L.team}</th>${range(len).map(w=>'<th>'+L.week+' '+(w+from)+'</th>').join('')}</tr></thead><tbody>
    ${d.crews.map((c,k)=>`<tr><th scope="row">${E(c.name)}</th>${range(len).map(w=>{
      const week=w+from,cell=rows[k][week-1];
      return `<td class="${cell.free<0?'b15-neg':''}">${d.tasks.map((t,j)=>t.crew===k&&t.alloc[week-t.first]?`<button data-task="${j}" type="button" style="--team:${c.color}">${E(t.name)}<small>${t.alloc[week-t.first]} ${L.hours}</small></button>`:'').join('')}<small>${cell.need} / ${cell.available}</small></td>`;
    }).join('')}</tr>`).join('')}</tbody></table></div>`;
 }
 function render(message='',keep=false){
   const old=q('.b15-content'),scroll=keep&&old?old.scrollTop:0;
   const rows=capacity(d),over=rows.flat().filter(c=>c.free<0).sort((a,b)=>a.week-b.week),c=over[0];
   const gap=c?d.crews[c.crew].name+' · '+L.week+' '+c.week+' · '+(-c.free)+' '+T('uur tekort|hours short|Stunden fehlen'):T('Alle ploegen passen binnen de weekcapaciteit|All crews fit within weekly capacity|Wochenkapazitäten eingehalten');
   const count=d.tasks.filter(changed).length;
   const changes=compare&&count?`<div class="b15-diff"><b>${T('Oorspronkelijk → voorstel|Original → scenario|Ursprung → Vorschlag')}</b>${d.tasks.map((t,i)=>!changed(t,i)?'':`<div>${E(t.name)} · ${[base.tasks[i],t].map(x=>'W'+x.first+'–'+x.last+' · '+E(d.crews[x.crew].name)+' · '+x.alloc.join(' + ')+' '+L.hours).join(' → ')}</div>`).join('')}</div>`:'';
   element.innerHTML=`<div class="b15-top"><div><div class="b15-label">CWS Planning &nbsp; / &nbsp; ${d.id==='local'?T('Eigen bestand|Local file|Eigene Datei'):T('Voorbeeldproject|Sample project|Beispielprojekt')}</div>
    <h2 id="r15-heading">${E(d.project)}</h2><p>${d.tasks.length} ${T('taken|tasks|Aufgaben')} · ${d.crews.length} ${T('ploegen|crews|Teams')} · ${d.weeks} ${T('weken|weeks|Wochen')} · ${fmt(total(d))} ${L.hours}</p></div>
    <div class="b15-pick"><label>${T('Kies een bouwproject|Choose a project|Bauprojekt wählen')}<select data-project>${menu()}</select></label>${btn('wide',wide?T('Sluiten|Close|Schließen'):T('Vergroten|Enlarge|Vergrößern'),'b15-icon',icons.wide,'aria-pressed="'+wide+'"')}</div></div>
    <div class="b15-window"><div class="b15-tools"><div class="b15-tabs">${Object.keys(icons).slice(0,3).map(k=>btn(k,L[k],'',icons[k],'aria-pressed="'+(view===k)+'"')).join('')}</div>
    <div class="b15-actions">${btn('edit',L.edit,'b15-edit')}${btn('xlsx','Excel','',icons.file)}${btn('pdf',L.print,'',icons.pdf)}</div></div>
    <div class="b15-gap ${c?'':'b15-ok'}"><div><b>${E(gap)}</b><span>${E(message||d.intro)}</span></div><div>${c?btn('solve',T('Bekijk voorstel|Review proposal|Vorschlag ansehen')):''}${count?btn('compare',T('Vergelijk|Compare|Vergleichen')+' ('+count+')','','','aria-pressed="'+compare+'"'):''}${stack.length?btn('undo',T('Herstel|Undo|Zurück'),'',icons.undo)+btn('reset',T('Begin opnieuw|Reset|Zurücksetzen')):''}</div></div>
    ${changes}<div class="b15-content">${view==='gantt'?schedule():view==='capacity'?cap(rows):board(rows)}</div>
    <div class="b15-note">${view==='gantt'?T('Kies een taak of sleep een balk. Gekoppelde taken schuiven zo nodig mee.|Select a task or drag a bar. Linked tasks follow when needed.|Aufgabe wählen oder Balken ziehen. Nachfolger verschieben sich bei Bedarf.'):T('De inzet geldt voor dit project. Per ploeg zie je het aantal beschikbare uren per week.|Demand is for this project. Availability is per crew per week.|Bedarf für dieses Projekt, verfügbare Stunden je Team und Woche.')}</div></div>
    <div class="b15-bottom">${btn('use',L.template,'b15-fill')}${btn('import',L.excel)}${trial()}</div>
    <div class="b15-local">${T('Aanpassingen blijven in dit tabblad. Bewaar je planning als Excel voordat je de pagina verlaat.|Changes stay in this tab. Save to Excel before leaving the page.|Änderungen bleiben in diesem Tab. Vor dem Verlassen als Excel speichern.')}</div>
    <div data-live class="b15-announce" role="status"></div>`;
   q('.b15-content').scrollTop=scroll;
   const sc=q('.b15-cap');
   if(sc&&view==='capacity'&&c)sc.scrollLeft=Math.max(0,(c.week-2)*((sc.scrollWidth-140)/d.weeks));
   const gantt=q('.b15-gantt');
   if(gantt&&d.weeks>28)gantt.classList.add('b15-long');
   if(message)q('[data-live]').textContent=message;
 }
 function notice(s){const node=q('.b15-gap span');if(node)node.textContent=s;q('[data-live]').textContent=s;}
 function save(next,message){
   if(JSON.stringify(next)===JSON.stringify(d))return;
   stack.push(d);if(stack.length>30)stack.shift();d=next;compare=false;render(message,true);
   emit('example_change');
 }
 function modal(label,body,ok,onSubmit){
   if(dialog.open)dialog.close();
   dialog.innerHTML=`<form><div class="b15-mh"><h3 id="b15-dtitle">${E(label)}</h3>${btn('cancel','×','','','aria-label="'+L.cancel+'"')}</div>${body}<p class="b15-warning" role="alert"></p><footer>${btn('cancel',ok?L.cancel:L.back)}${ok?'<button class="b15-fill" type="submit">'+E(ok)+'</button>':''}</footer></form>`;
   dialog.setAttribute('aria-labelledby','b15-dtitle');
   dialog.querySelector('form').onsubmit=async ev=>{ev.preventDefault();if(!onSubmit||busy)return;busy=true;try{await onSubmit(new FormData(ev.target));dialog.close();}catch(e){dialog.querySelector('.b15-warning').textContent=err[e.message]||L.error;}finally{busy=false;}};
   dialog.showModal();
 }
 function editor(i){
   selected=i;const t=d.tasks[i];
   const min=Math.max(1,...t.after.map(n=>d.tasks[n-1].last+1));
   modal(L.edit,`<label>${L.task}<select data-select-task>${d.tasks.map((a,n)=>`<option value="${n}" ${n===i?'selected':''}>${n+1}. ${E(a.name)}</option>`).join('')}</select></label>
    <label>${T('Omschrijving|Description|Bezeichnung')}<input name="name" value="${E(t.name)}" required maxlength="140"></label>
    <div class="b15-two"><label>${T('Startweek|Start week|Startwoche')}<input name="first" type="number" min="${min}" max="${53-t.alloc.length}" value="${t.first}" required></label>
    <label>${T('Totaaluren|Total hours|Gesamtstunden')}<input name="hours" type="number" min="1" max="10000" value="${sum(t.alloc)}" required></label></div>
    <label>${L.team}<select name="crew">${d.crews.map((c,n)=>`<option value="${n}" ${t.crew===n?'selected':''}>${E(c.name)}</option>`).join('')}</select></label>
    <p>${T('Voorgangers|Predecessors|Vorgänger')} · ${t.after.map(k=>E(d.tasks[k-1].name)).join(', ')||'—'}</p><p>${T('Uren per week|Hours per week|Stunden pro Woche')} · ${t.alloc.join(' + ')}</p>`,L.apply,f=>{
      const next=M.edit(d,i,{name:f.get('name'),first:+f.get('first'),hours:+f.get('hours'),crew:+f.get('crew')});
      const n=next.tasks.filter((x,j)=>x.first!==d.tasks[j].first).length;
      save(next,T('Verschoven taken|Tasks moved|Verschobene Aufgaben')+' · '+n);
   });
   dialog.querySelector('[data-select-task]').onchange=e=>editor(+e.target.value);
 }
 function solve(){
   const p=M.proposal(d);
   if(!p){view='capacity';render(T('Geen vrije ruimte binnen de taakduur. Pas de week of ploeg aan.|No free hours within the task. Change its week or crew.|Keine freien Stunden innerhalb der Dauer. Woche oder Team ändern.'));return;}
   const name=d.tasks[p.id].name,rows=capacity(d)[d.tasks[p.id].crew],result=capacity(p.d)[d.tasks[p.id].crew];
   const summary=p.amount+' '+L.hours+' · W'+p.from+' → W'+p.to;
   modal(T('Uren herverdelen|Redistribute hours|Stunden umverteilen'),`<h4>${E(name)}</h4><p>${summary}</p><div class="b15-diff">${[p.from,p.to].map(w=>`<div>W${w} &nbsp; ${rows[w-1].need} → <b>${result[w-1].need}</b> / ${rows[w-1].available} ${L.hours}</div>`).join('')}</div><p>${T('Controleer de werkvolgorde. De looptijd en het totale aantal uren blijven gelijk.|Check the sequence. Duration and total hours stay the same.|Reihenfolge prüfen. Laufzeit und Stunden bleiben gleich.')}</p>`,L.apply,()=>{view='capacity';focusWeek=p.from;save(p.d,summary);const sc=q('.b15-cap');if(sc)sc.scrollLeft=(p.from-2)*(sc.scrollWidth-140)/d.weeks;emit('example_balance');});
 }

 const scripts=new Map();
 function script(name){
   if(!scripts.has(name))scripts.set(name,new Promise((yes,no)=>{
     const el=document.createElement('script');el.src='/assets/website/r15/'+name;
     el.onload=yes;el.onerror=()=>{scripts.delete(name);no(Error('read'));};document.head.append(el);
   }));
   return scripts.get(name);
 }
 function download(blob,name){
   const url=URL.createObjectURL(blob),a=document.createElement('a');
   a.href=url;a.download=name;document.body.append(a);a.click();a.remove();
   setTimeout(()=>URL.revokeObjectURL(url),120000);
 }
 function xlsx(){
   download(M.workbook(d,lang),'CWS-'+d.id+'-'+lang+'.xlsx');emit('example_excel');
 }
 async function previews(){
   modal(L.print+' · A3',`<p>${E(d.project)} · ${fmt(total(d))} ${L.hours}</p><div class="b15-filelist"></div>`);
   const list=dialog.querySelector('.b15-filelist');
   list.textContent=T('PDF wordt gemaakt…|Preparing PDF…|PDF wird erstellt…');
   if(!window.jspdf)await script('jspdf.umd.min.js');
   if(!dialog.open||!list.isConnected)return;
   list.textContent='';
   for(const name of ['gantt','capacity','board']){
     const url=URL.createObjectURL(window.cwsPrintProject(d,name,lang));
     list.insertAdjacentHTML('beforeend',`<div><a href="${url}" target="_blank" rel="noopener" data-preview="${name}">${icons.pdf} ${L[name]} ↗</a><a href="${url}" download="CWS-${d.id}-${name}-${lang}.pdf" data-preview="${name}">PDF ↓</a></div>`);
     dialog.addEventListener('close',()=>setTimeout(()=>URL.revokeObjectURL(url),120000),{once:true});
   }
   list.onclick=e=>{const a=e.target.closest('a');if(a)emit(a.hasAttribute('download')?'example_pdf_download':'example_pdf_open',{view:a.dataset.preview});};
 }
 function use(){
   emit('example_template');
   modal(L.template,`<h4>${E(d.project)}</h4><p>${T('Kies een maandag voor projectweek 1. Sla je versie op als Excel en open daarna Slim importeren in CWS Planning. Controleer taken, datums en ploegkoppelingen vóór je bevestigt.|Choose a Monday for week 1. Save your copy as Excel, then open Smart import in CWS Planning. Review tasks, dates and crew assignments before you confirm.|Wählen Sie für Woche 1 einen Montag. Als Excel speichern und danach in CWS Planning den Import öffnen. Prüfen Sie Aufgaben, Termine und Teams vor der Bestätigung.')}</p>
   <label>${T('Start project|Project start|Projektstart')}<input data-monday type="date" min="2000-01-03" max="2098-12-29" step="7" value="${d.start}"></label>
   <div class="b15-bottom">${btn('template-file',T('Template opslaan|Save template|Vorlage speichern'),'b15-fill',icons.file)}${trial()}</div><p>${T('Een ongewijzigd voorbeeld kun je ook direct in de importassistent kiezen. Alleen de branche gaat mee naar de proefperiode.|You can also select an unedited sample in the import assistant. Only the sector is passed to the trial.|Unveränderte Beispiele sind auch im Importassistenten verfügbar. Nur die Branche wird an die Testversion übergeben.')}</p>`);
   dialog.querySelector('[data-do="template-file"]').onclick=()=>{
     const el=dialog.querySelector('[data-monday]');
     if(!el.value||!el.reportValidity()||new Date(el.value).getUTCDay()!==1)return;
     d={...d,start:el.value};xlsx();
   };
 }
 function importFile(){
   err.read=T('Kan dit bestand niet openen. Gebruik een geldig .xlsx-bestand van maximaal 10 MB.|Cannot open this file. Choose a valid .xlsx up to 10 MB.|Datei kann nicht geöffnet werden. Gültige .xlsx bis 10 MB wählen.');
   modal(L.excel,`<p>${T('Je bestand blijft in je browser. Gebruik Taak, Ploeg, Startweek, Eindweek en Uren. Datums worden per projectweek ingedeeld. Zonder weekcapaciteit rekenen we met 160 uur per ploeg.|Your file stays in your browser. Use Task, Crew, Start week, End week and Hours. Dates are grouped by project week. Availability defaults to 160 hours per crew per week.|Die Datei bleibt im Browser. Spalten für Aufgabe, Team, Startwoche, Endwoche und Stunden verwenden. Datumswerte werden nach Projektwoche gruppiert. Standard sind 160 Stunden je Team und Woche.')}</p>
    <input required type="file" accept=".xlsx" data-file aria-label="Excel"><label data-sheet-label hidden>${T('Werkblad|Worksheet|Tabellenblatt')}<select data-sheet></select></label>
    <p data-preview-import role="status"></p><p>${T('Maximaal 100 taken. Je vorige eigen voorbeeld wordt vervangen zodra je bevestigt.|Up to 100 tasks. Confirming replaces your previous local example.|Bis zu 100 Aufgaben. Bestätigen ersetzt das bisherige eigene Beispiel.')}</p>`,T('Open in de planning|Open in schedule|Im Plan öffnen'),()=>{
     if(!pending)throw Error('read');
     if(d.id!=='local')draft.set(d.id,{d,base,stack,selected});
     d=pending;base=copy(d);stack=[];compare=false;focusWeek=1;view='gantt';selected=0;
     render();emit('example_import');
   });
   let book,pending,ticket=0;
   const file=dialog.querySelector('[data-file]'),select=dialog.querySelector('[data-sheet]'),preview=dialog.querySelector('[data-preview-import]'),confirm=dialog.querySelector('[type=submit]');
   confirm.disabled=true;
   function analyze(){
     pending=null;confirm.disabled=true;
     try{
       const sheet=book.sheets[+select.value];
       if(sheet.rows.some(r=>r.hidden))throw Error('hidden');
       pending=M.readRows(sheet.rows.map(r=>r.values),T('Eigen planning|Your schedule|Eigener Plan'));
       preview.textContent=pending.tasks.length+' '+T('taken|tasks|Aufgaben')+' · '+total(pending)+' '+L.hours+' · '+pending.tasks[0].name+' … '+pending.tasks.at(-1).name;
       confirm.disabled=false;
     }catch(e){preview.textContent=err[e.message]||(e.message==='hidden'?T('Maak verborgen rijen eerst zichtbaar.|Unhide rows before importing.|Ausgeblendete Zeilen zuerst einblenden.'):L.error);}
   }
   select.onchange=analyze;
   file.onchange=async()=>{
     const id=++ticket;pending=null;confirm.disabled=true;preview.textContent='…';select.innerHTML='';select.parentElement.hidden=true;
     try{
       if(!window.CWS15Reader)await script('reader.js');
       const parsed=await window.CWS15Reader.parseWorkbook(file.files[0]);
       if(ticket!==id||!preview.isConnected)return;
       book=parsed;if(!book.sheets.length)throw Error('read');
       book.sheets.forEach((s,i)=>select.add(new Option(s.name,String(i))));
       select.parentElement.hidden=false;analyze();
     }catch{if(ticket===id)preview.textContent=err.read;}
   };
 }
 function expand(toggle){
   wide=toggle;
   if(wide){
     document.body.append(element);element.classList.add('b15-wide');
     document.documentElement.classList.add('b15-lock');
     for(const child of document.body.children)if(child!==element&&child!==dialog&&!child.inert&&!['SCRIPT','STYLE','LINK'].includes(child.tagName)){child.inert=true;child.dataset.b15Inert='';}
   }else{
     document.documentElement.classList.remove('b15-lock');
     document.querySelectorAll('[data-b15-inert]').forEach(x=>{x.inert=false;delete x.dataset.b15Inert;});
     element.classList.remove('b15-wide');root.prepend(element);
   }
   render();element.querySelector('[data-do=wide]').focus({preventScroll:true});
   if(!wide)root.scrollIntoView({block:'start'});
 }
 dialog.addEventListener('click',e=>{if(e.target.closest('[data-do=cancel]'))dialog.close();});
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&wide&&!dialog.open)expand(false);});
 element.onchange=e=>{
   if(!e.target.matches('[data-project]'))return;
   choose(e.target.value);render();emit('example_select');element.querySelector('[data-project]').focus({preventScroll:true});
 };
 let drag=null,suppress=false;
 element.onpointerdown=e=>{
   const bar=e.target.closest('[data-bar]');
   if(!bar||e.button!==0)return;
   const track=bar.parentElement;
   drag={bar,id:+bar.dataset.bar,x:e.clientX,step:track.getBoundingClientRect().width/d.weeks,pointer:e.pointerId,offset:0};
   bar.setPointerCapture(e.pointerId);
 };
 element.onpointermove=e=>{
   if(!drag||e.pointerId!==drag.pointer)return;
   drag.offset=Math.round((e.clientX-drag.x)/drag.step);
   drag.bar.style.transform='translateX('+(drag.offset*drag.step)+'px)';
 };
 element.onpointercancel=()=>{if(drag)drag.bar.style.transform='';drag=null;};
 element.onpointerup=e=>{
   if(!drag||e.pointerId!==drag.pointer)return;
   const {id,offset,bar}=drag;drag=null;bar.style.transform='';
   if(!offset)return;
   suppress=true;setTimeout(()=>suppress=false,150);
   try{save(M.edit(d,id,{first:d.tasks[id].first+offset}),T('Volgorde bijgewerkt|Sequence updated|Ablauf aktualisiert'));}
   catch(e){notice(err[e.message]||L.error);}
 };
 element.onclick=async e=>{
   if(suppress)return;
   const task=e.target.closest('[data-task],[data-bar]');
   if(task){editor(+(task.dataset.task??task.dataset.bar));return;}
   const act=e.target.closest('[data-do]')?.dataset.do;if(!act)return;
   if(['gantt','capacity','board'].includes(act)){view=act;render();emit('example_view');element.querySelector('[data-do="'+view+'"]').focus({preventScroll:true});}
   if(act==='solve')solve();
   if(act==='edit')editor(selected);
   if(act==='prev'||act==='next'){focusWeek=Math.max(1,Math.min(d.weeks-5,focusWeek+(act==='prev'?-6:6)));render();}
   if(act==='wide')expand(!wide);
   if(act==='compare'){compare=!compare;render('',true);}
   if(act==='undo'&&stack.length){d=stack.pop();compare=false;render('',true);}
   if(act==='reset'){stack=[];d=copy(base);compare=false;focusWeek=1;render();}
   if(act==='xlsx')xlsx();
   if(act==='use')use();
   if(act==='import')importFile();
   if(act==='pdf')try{await previews();}catch(e){const list=dialog.querySelector('.b15-filelist');if(list)list.textContent=T('PDF kon niet worden gemaakt. Probeer opnieuw.|Could not generate the PDF. Try again.|PDF konnte nicht erstellt werden. Erneut versuchen.');}
 };
 root.prepend(element);document.body.append(dialog);
 render();
 root.classList.add('b15-ready');root.setAttribute('aria-labelledby','r15-heading');
 const activateLink=()=>{
   if(!location.hash.startsWith('#bouwplanning?'))return;
   const id=new URLSearchParams(location.hash.split('?')[1]).get('project');
   if(projects.some(p=>p.id===id)){if(d.id!==id)choose(id);render();root.scrollIntoView({block:'start'});}
 };
 window.addEventListener('hashchange',activateLink);
 if(pick)requestAnimationFrame(activateLink);
})();
