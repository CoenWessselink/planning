/* Read-only execution status distribution; dates, hours and bookings never infer completion. */
(function(root){
 'use strict';
 const statuses=Object.freeze(['Niet gestart','In uitvoering','Gereed','Aandacht','Geblokkeerd','N.v.t.']),unknown='Status niet ingesteld';
 const L=root.CWSLocale||{t:x=>x,locale:()=> 'nl-NL'},t=x=>L.t(x);
 L.register?.({
  'Voortgang per status':{en:'Progress by status',de:'Fortschritt nach Status'},'Status niet ingesteld':{en:'Status not set',de:'Status nicht festgelegt'},
  'Hele project':{en:'Whole project',de:'Gesamtes Projekt'},'Fase voor statusverdeling':{en:'Phase for status distribution',de:'Phase für Statusverteilung'},
  'Elke eindtaak telt één keer; faseregels en mijlpalen tellen niet mee.':{en:'Each leaf task counts once; phase rows and milestones are excluded.',de:'Jede Endaufgabe zählt einmal; Phasenzeilen und Meilensteine sind ausgeschlossen.'},
  'Nog geen uitvoerbare taken.':{en:'No executable tasks yet.',de:'Noch keine ausführbaren Aufgaben.'},
  'Statusverdeling niet beschikbaar bij ongeldige taakstructuur.':{en:'Status distribution is unavailable for an invalid task hierarchy.',de:'Die Statusverteilung ist bei einer ungültigen Aufgabenstruktur nicht verfügbar.'},
  'Voorbeeldplanning; geen geregistreerde uitvoeringsstatus.':{en:'Preview planning; no recorded execution status.',de:'Beispielplanung; kein erfasster Ausführungsstatus.'},
  'Opgeslagen revisie':{en:'Saved revision',de:'Gespeicherte Revision'},'Project':{en:'Project',de:'Projekt'},'Fase':{en:'Phase',de:'Phase'},'Taken':{en:'Tasks',de:'Aufgaben'}
 });
 function summarize(model,phaseId='',index){
  const tree=index||root.CWS_GanttHierarchy?.tree(model);if(!tree||tree.errors?.length)return {valid:false,total:0,counts:{},phases:[]};
  const counts=Object.fromEntries([...statuses,unknown].map(status=>[status,0])),phases=[...tree.byId.values()].filter(n=>['summary','phase'].includes(n.row.type)).map(n=>({id:n.id,name:n.row.name||n.id}));
  const scope=phaseId?tree.byId.get(String(phaseId)):null;if(phaseId&&!phases.some(p=>p.id===String(phaseId)))return {valid:false,total:0,counts,phases};
  let total=0;
  for(const node of tree.byId.values()){
   if(node.children.length||['summary','phase'].includes(node.row.type)||node.row.milestone)continue;
   if(scope){let parent=node.parent;while(parent&&parent!==scope)parent=parent.parent;if(parent!==scope)continue;}
   const status=statuses.includes(node.row.status)?node.row.status:unknown;counts[status]++;total++;
  }
  return {valid:true,total,counts,phases,buckets:Object.entries(counts).filter(([,count])=>count>0).map(([status,count])=>({status,count,percent:total?count/total*100:0}))};
 }
 const node=(tag,text)=>{const el=document.createElement(tag);if(text!==undefined)el.textContent=text;return el;};
 function mount({host,model,projectId,projectName,revision=false,index}){
  if(!host)return;host.setAttribute('aria-label',t('Voortgang per status'));if(!model||!projectId){host.replaceChildren();host.hidden=true;return;}host.hidden=false;
  if(host.dataset.executionProject!==String(projectId)){host.dataset.executionProject=String(projectId);host._executionPhase='';}
  const data=summarize(model,'',index);if(!data.phases.some(p=>p.id===host._executionPhase))host._executionPhase='';
  function draw(){
   host.replaceChildren();const head=node('div');head.className='pps-heading';head.append(node('strong',t('Voortgang per status')+' · '+projectName));
   if(revision)head.append(node('span',t('Opgeslagen revisie')));host.append(head);
   if(model._previewOnly){host.append(node('p',t('Voorbeeldplanning; geen geregistreerde uitvoeringsstatus.')));return;}
   if(!data.valid){host.append(node('p',t('Statusverdeling niet beschikbaar bij ongeldige taakstructuur.')));return;}
   if(data.phases.length){const label=node('label',t('Fase')),select=node('select');select.setAttribute('aria-label',t('Fase voor statusverdeling'));select.append(new Option(t('Hele project'),''));for(const phase of data.phases)select.append(new Option(phase.name,phase.id));select.value=host._executionPhase||'';select.onchange=()=>{host._executionPhase=select.value;draw();};label.append(select);head.append(label);}
   const render=(result,label,scope)=>{const section=node('div');section.className='pps-distribution';section.dataset.progressScope=scope;section.dataset.total=String(result.total);section.append(node('b',label+' · '+t('Taken')+': '+result.total));
    if(!result.total)section.append(node('span',t('Nog geen uitvoerbare taken.')));
    for(const bucket of result.buckets){const span=node('span',t(bucket.status)+': '+bucket.count+' · '+new Intl.NumberFormat(L.locale(),{maximumFractionDigits:1}).format(bucket.percent)+'%');span.dataset.progressStatus=bucket.status;span.dataset.count=String(bucket.count);section.append(span);}host.append(section);
   };
   render(data,t('Project'),'project');if(host._executionPhase){const phase=data.phases.find(p=>p.id===host._executionPhase);render(summarize(model,phase.id,index),t('Fase')+' '+phase.name,'phase');}
   const note=node('p',t('Elke eindtaak telt één keer; faseregels en mijlpalen tellen niet mee.'));note.className='pps-note';host.append(note);
  }
  draw();
 }
 root.CWSPlanningProgress=Object.freeze({statuses,unknown,summarize,mount});
})(globalThis);
