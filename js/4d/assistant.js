import {sectors,sectorTitle,detectSector,norms} from './packages.js';
import {learnedRates,proposal,previousRuns,applyLinks} from './proposal.js';
import {days} from './planning.js';

export function assistant(env,{mode,selection,delta,links,mapping,finish}){
  const {node,btn,t,fmt,check,modal,ctx,data,api}=env;
  const {d,body,foot,error}=modal(t('Planning uit 3D-model','Schedule from 3D model','Terminplan aus 3D-Modell'),true);
  d.classList.add('fa-dialog');
  const current=()=>env.alive()&&d.open&&env.data===data&&env.ctx.scope===ctx.scope&&env.ctx.editable;
  const runs=previousRuns(ctx.preview?[]:ctx.rows),latest=[...runs.keys()].at(-1);
  const detected=detectSector(data.objects);
  const parts=t('onderdelen','parts','Bauteile'),tasks=t('taken','tasks','Aufgaben');
  const unit=u=>({piece:t('st','pcs','Stk'),m2:'m²',m3:'m³',tonne:'t',m:'m',day:t('dag','day','Tag')})[u]||u;
  const stageNames={engineering:t('Engineering','Engineering','Planung'),procurement:t('Inkoop','Procurement','Einkauf'),
    production:t('Productie','Fabrication','Fertigung'),coating:t('Conservering','Coating','Beschichtung'),transport:t('Transport','Transport','Transport'),
    assembly:t('Uitvoering','Construction','Ausführung'),inspection:t('Controle','Inspection','Prüfung')};
  const field=(parent,k,label,value,choices=null,kind='number',min=.001,max=1e6,step='any')=>{
    const group=node('label',parent,null,'fa-field');
    node('span',group,label);
    const e=node(choices?'select':'input',group);
    if(choices)for(const [v,n] of choices)node('option',e,n).value=v;
    else{
      e.type=kind;
      if(kind==='number')Object.assign(e,{min,max,step});
    }
    e.required=true;e.value=value;e.id='fa-'+k;return e;
  };
  const msg=(where,text)=>node('div',where,text,'fa-note');
  const grid=parent=>node('div',parent,null,'fa-grid');
  function details(parent,label){
    const block=node('details',parent);node('summary',block,label);return block;
  }
  const stat=(el,v,l)=>{const a=node('div',el);node('b',a,v);node('span',a,l);};
  const indicator=node('div',body,null,'fa-progress');
  const steps=[t('Instellen','Set up','Einrichten'),t('Voorstel','Review','Vorschlag'),t('Gantt','Gantt','Gantt')].map((s,i)=>node('b',indicator,(i+1)+'  '+s));
  const setup=node('div',body),preview=node('div',body),done=node('div',body);
  function open(i){
    [setup,preview,done].forEach((el,k)=>el.hidden=i!==k);
    steps.forEach((s,k)=>s.classList.toggle('on',i===k));
    error.textContent='';foot.replaceChildren(error);body.scrollTop=0;
  }
  const all=data.objects,linked=all.filter(o=>links.get(o.id)?.row).length;
  node('h3',setup,ctx.project+' · '+data.filename);
  const stats=node('div',setup,null,'fa-stats');
  stat(stats,fmt(all.length),parts);
  stat(stats,fmt(new Set(all.map(o=>o.phase).filter(Boolean)).size),t('fasen','phases','Phasen'));
  stat(stats,fmt(linked),t('gekoppeld','linked','zugeordnet'));
  stat(stats,fmt(all.filter(o=>o.hours!=null).length),t('met uren','with hours','mit Stunden'));
  if(data.sample)msg(setup,t('Voorbeeldhal. Na bevestiging komen de taken in dit project.','Example hall. Confirmation adds tasks to this project.','Beispielhalle. Bestätigte Aufgaben werden in diesem Projekt gespeichert.'));
  if(delta)msg(setup,[['added',t('nieuw','new','neu')],['changed',t('gewijzigd','changed','geändert')],['removed',t('vervallen','removed','entfallen')],['ambiguous',t('onzeker','ambiguous','unklar')]].map(([k,v])=>delta[k].size+' '+v).join(' · '));
  const row=grid(setup);
  const choices=[['new',t('Nieuwe planning toevoegen','Append new schedule','Neuen Plan anfügen')],
    ['free',t('Alleen ongekoppelde onderdelen','Only unlinked parts','Nur offene Bauteile')],
    ['links',t('Koppelen aan bestaande taken','Link to existing tasks','Bestehenden Aufgaben zuordnen')]];
  if(runs.size)choices.push(['update',t('Revisie verwerken','Update from revision','Revision einarbeiten')]);
  const action=field(row,'mode',t('Actie','Action','Aktion'),mode==='new'?'new':latest&&!selection?.size?'update':linked?'free':'new',choices);
  const sector=field(row,'sector',t('Sector','Sector','Branche'),detected,sectors.map(k=>[k,sectorTitle(k,t)]));
  const run=field(row,'run',t('Eerdere planning','Earlier proposal','Bisheriger Plan'),latest||'',
    [...runs].map(([key,rows],i)=>[key,'#'+(i+1)+' · '+sectorTitle(rows[0].bimMeta.sector,t)+' · '+rows.length+' '+tasks+' · '+(rows[0].start||'')]));
  if(mode==='update'&&!runs.size)msg(setup,t('Geen eerdere reeks uit de assistent gevonden. Koppel bestaande taken of plan alleen openstaande onderdelen.','No earlier run. Link existing tasks or plan unlinked parts.','Keine bisherige Serie. Aufgaben zuordnen oder offene Teile planen.'));
  const scope=selection?.size?check(setup,t('Alleen 3D-selectie','3D selection only','Nur 3D-Auswahl')+' ('+selection.size+')',true,()=>{}):null;
  const detail=field(row,'detail',t('Groepeer per','Group by','Gruppierung'),all.some(o=>o.phase)?'phase':all.some(o=>o.storey)?'storey':'zone',[
    ['phase',t('Fase','Phase','Phase')],['zone',t('Montagevak','Work zone','Montagebereich')],['storey',t('Gebouw en verdieping','Building and storey','Gebäude und Geschoss')],['mark',t('Merk en fase','Mark and phase','Position und Phase')]]);
  const order=field(row,'order',t('Bouwrichting','Build direction','Baurichtung'),'asc',[['asc',t('Oplopend','Ascending','Aufsteigend')],['desc',t('Aflopend','Descending','Absteigend')]]);
  const size=field(row,'size',t('Stramienen per vak','Grid lines per zone','Achsen pro Bereich'),2,null,'number',1,1000,1);
  detail.onchange=()=>size.parentElement.hidden=detail.value!=='zone';
  const dateRow=grid(setup);
  const direction=field(dateRow,'direction',t('Rekenen vanaf','Schedule from','Berechnen ab'),'forward',[['forward',t('Startdatum','Start date','Starttermin')],['backward',t('Opleverdatum','Handover date','Übergabetermin')]]);
  const date=field(dateRow,'date',t('Datum','Date','Datum'),ctx.first||ctx.today,null,'date');
  const crew=field(dateRow,'crew',t('Personen per ploeg','People per crew','Personen pro Team'),4,null,'number',1,1000,1);
  const hrs=field(dateRow,'hours',t('Uren per persoon per dag','Hours per person per day','Stunden pro Person und Tag'),8,null,'number',.25,24,.25);
  const week=node('div',setup,null,'fa-week');
  const weekdays=t('Ma Di Wo Do Vr Za Zo','Mon Tue Wed Thu Fri Sat Sun','Mo Di Mi Do Fr Sa So').split(' ').map((day,i)=>check(week,day,i<5,()=>{}));
  node('p',setup,t('De bedrijfskalender bepaalt de beschikbare werkdagen.','The company calendar limits available workdays.','Der Firmenkalender bestimmt verfügbare Arbeitstage.'));
  const job=grid(setup);
  const full=check(job,t('Volledige bouwplanning','Full construction plan','Gesamter Bauablauf'),true,v=>{engineering.checked=production.checked=v;});
  const engineering=check(job,stageNames.engineering,true,()=>{});
  const production=check(job,stageNames.production,true,()=>{});
  const source=check(job,t('Modeluren gebruiken indien bekend','Use available model hours','Modellstunden bevorzugen'),true,()=>{});
  const capacity=ctx.capacityEnabled&&check(job,t('Capaciteit controleren','Check capacity','Kapazität prüfen'),true,()=>{});
  const departments=details(setup,t('Afdelingen per bewerking','Departments by operation','Abteilungen je Arbeitsgang'));
  const depts=grid(departments),deptFields={};
  const patterns={engineering:/engin|teken|planun/i,production:/prod|fabr|werkpl|fertig/i,coating:/coat|conserv|verzink|beschicht/i,
    transport:/trans|logist/i,procurement:/inkoop|procure|einkauf/i,assembly:/mont|bouw|uitvoer|construct|assembly|bau/i,inspection:/inspect|keur|quality|prüf/i};
  const deps=ctx.departments||[];
  departments.hidden=!deps.length;
  for(const [key,title] of Object.entries(stageNames))if(deps.length){
    const match=deps.find(d=>patterns[key].test(d.name));
    deptFields[key]=field(depts,'dept-'+key,title,(match||deps[0]).id,deps.map(d=>[d.id,d.name]));
  }
  const settings=details(setup,t('Normen en nacalculatie','Production rates and actuals','Leistung und Nachkalkulation'));
  const values=node('div',settings);
  const readRates=()=>Object.fromEntries([...values.querySelectorAll('input')].map(e=>[e.dataset.key,Number(e.value)]));
  const validate=container=>{
    for(const input of container.querySelectorAll('input,select')){
      if(input.disabled||input.closest('[hidden]')||input.checkValidity())continue;
      for(let el=input.parentElement;el;el=el.parentElement)if(el.tagName==='DETAILS')el.open=true;
      input.reportValidity();return false;
    }
    return true;
  };
  function renderRates(){
    values.replaceChildren();
    node('p',values,t('Hoeveelheid per ploeg per 8 uur. Controleer voorbeeldnormen. Suggesties gebruiken alleen geregistreerde uren van afgeronde taken met dezelfde eenheid.',
      'Quantity per crew per 8 hours. Check sample rates. Suggestions use recorded hours from completed tasks in the same unit only.',
      'Menge pro Team in 8 Stunden. Beispielwerte prüfen. Vorschläge nutzen erfasste Stunden abgeschlossener Aufgaben derselben Einheit.'));
    const standards=norms(sector.value,t),learned=learnedRates(ctx.history,sector.value,standards);
    const list=grid(values);
    for(const n of standards){
      const saved=env.ctx.rates?.[sector.value]?.[n.key];
      const input=field(list,'rate-'+n.key,n.label+' · '+unit(n.unit),saved??n.rate);
      input.dataset.key=n.key;
      node('small',input.parentElement,saved!=null?t('Bedrijfsnorm','Company rate','Firmennorm'):t('Voorbeeld','Example','Beispiel'));
      const h=learned.get(n.key);
      if(h)btn(input.parentElement,t('Overnemen','Use actuals','Übernehmen')+' '+fmt(h.rate)+' ('+h.n+')',()=>{input.value=h.rate;});
    }
    if(ctx.canSaveRates){
      const status=node('p',values);
      btn(values,t('Opslaan als bedrijfsnormen','Save as company rates','Als Firmennormen speichern'),async()=>{
        if(!current()||!validate(values))return;
        try{
          await api.saveRates(ctx.scope,sector.value,readRates());
          status.textContent=t('Bedrijfsnormen opgeslagen.','Company rates saved.','Firmennormen gespeichert.');
        }catch(e){status.textContent=e.message;}
      }).id='fa-save-rates';
    }
  }
  sector.onchange=renderRates;
  const note=node('p',setup);
  action.onchange=run.onchange=()=>{
    const update=action.value==='update';
    run.parentElement.hidden=!update;run.disabled=!update;sector.disabled=detail.disabled=update;
    if(scope){scope.disabled=update;if(update)scope.checked=false;}
    if(update){
      const meta=runs.get(run.value)[0].bimMeta;
      size.value=meta.zoneSize||2;order.value=meta.directionOrder||'asc';source.checked=meta.useHours!==false;
      hrs.value=meta.dayHours||8;weekdays.forEach((v,i)=>v.checked=(meta.week||[1,2,3,4,5]).includes(i+1));
      sector.value=meta.sector;detail.value=meta.detail;crew.value=meta.crew||4;
      const previous=runs.get(run.value);
      engineering.checked=previous.some(r=>r.bimMeta.stage==='engineering');
      production.checked=previous.some(r=>r.bimMeta.stage==='production');
      full.checked=previous.some(r=>['inspection','transport','procurement'].includes(r.bimMeta.stage));
      const first=previous.map(r=>r.start).filter(Boolean).sort()[0];
      if(first)date.value=first;
    }
    detail.onchange();renderRates();
    if(update)for(const item of runs.get(run.value)){
      const m=item.bimMeta;
      const e=values.ownerDocument.getElementById('fa-rate-'+m.normKey);
      if(e&&values.contains(e)&&m.rate>0&&m.rate<=1e6&&+e.value!==m.rate){
        e.value=m.rate;e.nextElementSibling.textContent=t('Eerdere planning','Previous schedule','Vorheriger Plan');
      }
    }
    note.textContent=update?t('Alleen deze reeks wordt herberekend. Controleer dat dit de juiste modelrevisie is. Vervallen taken blijven staan.','Only this run is recalculated. Verify the model revision. Removed tasks are retained.','Nur diese Serie wird neu berechnet. Modellrevision prüfen. Entfallene Aufgaben bleiben erhalten.'):
      t('Suggestie op basis van het model','Model suggestion','Modellvorschlag')+' · '+sectorTitle(detected,t);
  };
  action.onchange();
  const group=crypto.randomUUID();
  let proposalData,opts,rows;
  function configure(){
    open(0);
    btn(foot,t('Koppelingen','Links','Zuordnung'),mapping);
    btn(foot,t('Voorstel bekijken','Review proposal','Vorschlag prüfen'),()=>attempt(build),'fd-primary').id='fa-preview';
  }
  function attempt(fn){
    error.textContent='';
    try{
      if(!current())throw Error(t('Open het project opnieuw.','Reopen the project.','Projekt erneut öffnen.'));
      fn();
    }catch(e){error.textContent=e.message;}
  }
  function build(){
    if(action.value==='links')return mapping();
    if(!validate(setup))return;
    const week=weekdays.flatMap((e,i)=>e.checked?[i+1]:[]);
    if(!week.length)throw Error(t('Kies minstens één werkdag.','Choose at least one working day.','Mindestens einen Arbeitstag wählen.'));
    const update=action.value==='update',old=update?runs.get(run.value):[];
    const partial=old.some(r=>r.bimMeta.partial);
    const previousIds=new Set(old.map(r=>String(r.id)));
    if(partial&&!all.some(o=>previousIds.has(data.manual.get(o.id))))throw Error(t('Voor een deelplanning zijn de bewaarde 4D-koppelingen nodig. Open de juiste projectversie.','A partial schedule requires saved 4D links. Open its model version.','Für Teilpläne die Modellversion mit gespeicherten Zuordnungen öffnen.'));
    const objects=all.filter(o=>(!partial||previousIds.has(data.manual.get(o.id)))&&(!scope?.checked||selection.has(o.id))&&data.manual.get(o.id)!==''&&
      (action.value!=='free'||!links.get(o.id)?.row)&&!delta?.ambiguous.has(o.id))
      .map(o=>data.proposals.has(o.id)?{...o,phase:data.proposals.get(o.id)}:o);
    if(!objects.length)throw Error(t('Geen te plannen onderdelen in deze selectie.','No parts to schedule in this selection.','Keine einzuplanenden Teile in der Auswahl.'));
    opts={partial:!!(partial||scope?.checked||action.value==='free'),date:date.value,direction:direction.value,week,capacity:!!capacity?.checked,sector:sector.value,
      detail:detail.value,directionOrder:order.value,zoneSize:+size.value,crew:+crew.value,dayHours:+hrs.value,
      full:full.checked,engineering:engineering.checked,production:production.checked,rates:readRates(),useHours:source.checked,
      departments:Object.fromEntries(Object.entries(deptFields).map(([k,e])=>[k,e.value])),group:update?run.value:group};
    proposalData=proposal(objects,{...opts,direction:opts.directionOrder},old,t);
    if(proposalData.items.length>500)throw Error(t('Meer dan 500 taken. Groepeer per fase of kies een kleiner deel in 3D.','Over 500 tasks. Group by phase or select fewer parts in 3D.','Über 500 Aufgaben. Nach Phase gruppieren oder weniger Teile auswählen.'));
    proposalData.objects=objects;
    render();
  }
  function render(){
    const {items,skipped,orphans,objects,linked:planned}=proposalData;
    if(!items.length)throw Error(t('Alle taken zijn beschermd of er zijn geen werkpakketten.','All tasks are protected or there are no work packages.','Alle Aufgaben geschützt oder keine Arbeitspakete vorhanden.'));
    rows=api.schedule(ctx.scope,items.map(x=>x.spec),opts,false);
    open(1);preview.replaceChildren();
    const first=rows.map(r=>r.start).sort()[0],last=rows.map(r=>r.end).sort().at(-1);
    const duration=days(first,last)+1;
    const dateFmt=new Intl.DateTimeFormat(ctx.lang,{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'});
    const pretty=v=>dateFmt.format(new Date(v));
    node('h3',preview,sectorTitle(opts.sector,t)+' · '+pretty(first)+' – '+pretty(last));
    const head=node('div',preview,null,'fa-stats');
    stat(head,items.filter(x=>!x.r).length,t('nieuw','new','neu'));
    stat(head,items.filter(x=>x.r).length,t('bijwerken','update','aktualisieren'));
    stat(head,fmt(rows.reduce((a,r)=>a+Number(r.hours),0)),t('mensuren','person-hours','Arbeitsstunden'));
    stat(head,planned.size+' / '+all.length,t('in uitvoeringstaken','in work packages','in Arbeitspaketen'));
    const issues=new Map();
    for(const [i,{p}] of items.entries())for(const w of [...p.warnings,...rows[i].warnings]){
      issues.set(w,(issues.get(w)||0)+1);
    }
    const external=objects.filter(o=>o.ifcTasks?.some(task=>task.start||task.end));
    if(external.length)msg(preview,external.length+' '+t('onderdelen met brondatums. Vergelijk deze in de taakdetails met de berekende planning.','parts with source dates. Compare these with the proposed dates in task details.','Bauteile mit Quelldaten. Mit berechneten Terminen in den Aufgabendetails vergleichen.'));
    const conflicts=objects.filter(o=>planned.has(o.id)&&links.get(o.id)?.row&&links.get(o.id).row.bimMeta?.group!==opts.group);
    if(conflicts.length)msg(preview,conflicts.length+' '+t('bestaande 4D-koppelingen worden vervangen. De oorspronkelijke taken blijven staan.','existing 4D links will change. Original tasks will be retained.','bestehende Zuordnungen werden ersetzt. Ursprüngliche Aufgaben bleiben erhalten.'));
    if(skipped.length||orphans.length||objects.length<all.length){
      const summary=details(preview,t('Buiten dit voorstel','Outside this proposal','Außerhalb des Vorschlags')+' · '+skipped.length+' + '+orphans.length+' '+tasks+' · '+(all.length-objects.length)+' '+parts);
      node('p',summary,t('Vergrendelde, gestarte en vervallen taken blijven ongewijzigd. Controleer hun koppelingen.','Locked, started and removed tasks will be retained. Check their links.','Gesperrte, begonnene und entfallene Aufgaben bleiben unverändert. Verknüpfungen prüfen.'));
      for(const row of [...skipped.map(x=>x.r),...orphans])node('div',summary,row.name+' · '+row.start+' – '+row.end);
    }
    if(issues.size||data.warnings.length){
      const box=details(preview,t('Controlepunten','Checks','Prüfpunkte')+' · '+(issues.size+data.warnings.length));
      for(const [w,n] of issues)node('div',box,w+' (×'+n+')');
      for(const w of data.warnings)node('div',box,w);
    }
    const list=node('div',preview,null,'fa-list');
    const editors=[];
    const commit=btn(foot,t('Overnemen in Gantt','Apply to Gantt','In Gantt übernehmen'),'','fd-primary');
    commit.id='fa-commit';
    const back=btn(foot,t('Terug','Back','Zurück'),configure);
    foot.insertBefore(back,commit);
    const recalc=btn(foot,t('Herberekenen','Recalculate','Neu berechnen'),()=>attempt(()=>{
      if(!validate(list))return;
      const changes=editors.map(f=>f());
      for(const [i,change] of changes.entries()){Object.assign(items[i].spec,change);items[i].spec.meta.crewDays=change.workdays;}
      render();
    }),'fd-primary');
    recalc.hidden=true;recalc.id='fa-recalc';
    const dirty=()=>{commit.hidden=true;commit.disabled=true;recalc.hidden=false;};
    list.oninput=dirty;list.onchange=dirty;
    const names=new Map(items.map(({spec},i)=>[spec.key,i+1]));
    for(const [i,{p,spec,r,changed}] of items.entries()){
      const row=rows[i];
      const box=node('details',list,null,'fa-task');
      const line=node('summary',box);
      const desc=node('div',line);
      node('b',desc,(i+1)+'. '+row.name);
      node('small',desc,[row.start+' – '+row.end,spec.workdays+' d',fmt(row.hours)+' h',row.department].filter(Boolean).join(' · '));
      const bar=node('div',line,null,'fa-track'),span=node('i',bar);
      span.style.marginLeft=days(first,row.start)*100/duration+'%';
      span.style.width=(days(row.start,row.end)+1)*100/duration+'%';
      span.dataset.stage=spec.stage;
      if(r)node('small',desc,t('Was','Was','Bisher')+' '+r.start+' – '+r.end+' · '+fmt(r.hours)+' h'+(changed?' · '+t('gewijzigd','changed','geändert'):''));
      const taskWarnings=[...p.warnings,...row.warnings];
      if(taskWarnings.length)node('small',desc,'⚠ '+taskWarnings.length+' · '+taskWarnings[0],'fa-warning');
      const effort=p.objects.filter(o=>Number.isFinite(o.hours)&&opts.useHours&&p.stage==='assembly').length;
      node('p',box,[fmt(p.qty)+' '+unit(p.unit),t('Norm','Rate','Leistung')+' '+fmt(p.rate)+' '+unit(p.unit)+'/8h',effort+' / '+p.objects.length+' '+t('met modeluren','using model hours','mit Modellstunden'),
        spec.depends.length?t('Na taak','After task','Nach Aufgabe')+' '+spec.depends.map(k=>names.get(k)).join(', '):'',...spec.existingDepends].filter(Boolean).join(' · '));
      const linkedTasks=new Set();
      for(const o of p.objects)for(const task of o.ifcTasks||[])linkedTasks.add([task.name,task.start,task.end].filter(Boolean).join(' · '));
      if(linkedTasks.size)node('p',box,'IFC · '+[...linkedTasks].slice(0,8).join(' / '));
      node('p',box,p.objects.slice(0,8).map(o=>[o.mark||o.name,o.grid].filter(Boolean).join(' ')).join(', ')+(p.objects.length>8?' …':''));
      for(const w of taskWarnings.slice(1))node('div',box,w,'fa-warning');
      const gridRow=grid(box);
      const label=field(gridRow,'name-'+i,t('Taak','Task','Aufgabe'),spec.name,null,'text');label.maxLength=180;
      const hours=field(gridRow,'work-'+i,t('Mensuren','Person-hours','Arbeitsstunden'),spec.hours,null,'number',0);
      const work=field(gridRow,'days-'+i,t('Werkdagen','Workdays','Arbeitstage'),spec.workdays,null,'number',1,3650,1);
      const dept=deps.length?field(gridRow,'dep-'+i,t('Afdeling','Department','Abteilung'),row.department,deps.map(d=>[d.id,d.name])):null;
      hours.oninput=()=>work.value=Math.max(1,Math.ceil(+hours.value/(opts.crew*opts.dayHours)));
      editors.push(()=>({name:label.value.trim(),hours:+hours.value,workdays:+work.value,department:dept?.value||''}));
    }
    node('p',preview,t('Controleer ook vrijgaven, levertijden, montagevolgorde en beschikbaar materieel. De balken tonen kalenderdagen.','Check approvals, lead times, erection sequence and equipment. Bars show calendar days.','Freigaben, Lieferzeiten, Montagefolge und Geräte prüfen. Balken zeigen Kalendertage.'));
    const ok=check(preview,t('Ik heb het voorstel en de koppelingen gecontroleerd.','I reviewed the proposal and links.','Vorschlag und Zuordnungen geprüft.'),false,v=>commit.disabled=!v||commit.hidden);
    ok.id='fa-reviewed';commit.disabled=true;
    commit.onclick=()=>attempt(()=>{
      if(!ok.checked||commit.disabled||commit.hidden)return;
      const saved=api.schedule(ctx.scope,items.map(x=>x.spec),opts,true);
      commit.disabled=true;
      applyLinks(data,items,saved);finish();env.goto(first);
      result(saved);
    });
  }
  function result(saved){
    open(2);
    node('h3',done,fmt(saved.length)+' '+t('taken verwerkt in Gantt','tasks applied to Gantt','Aufgaben in Gantt übernommen'));
    node('p',done,t('Gebruik de tijdlijn om de bouwvolgorde in 4D te bekijken. Bewaar ook het model met de koppelingen als je het opnieuw wilt openen.',
      'Use the timeline for 4D playback. Save the model with its links to reopen it later.',
      'Baufolge auf der Zeitachse in 4D prüfen. Modell mit Zuordnungen zum erneuten Öffnen speichern.'));
    btn(foot,t('Bekijk in 4D','View in 4D','In 4D anzeigen'),()=>d.close(),'fd-primary').id='fa-done';
    const W=window.parent;
    const allowed=()=>!!ctx.companyKey&&W.CWSChain?.supported?.()&&W.CWS_ProjectAccess?.canManage?.(ctx.pid);
    if(!allowed())return;
    const box=details(done,t('Werkpakketten delen met een partner','Share work packages with a partner','Arbeitspakete mit Partner teilen'));
    const choices=new Map();
    node('p',box,t('Selecteer de taken. Je controleert de ontvanger en rechten vóór verzending.','Select tasks. Review recipient and permissions before sending.','Aufgaben wählen. Empfänger und Rechte vor dem Versand prüfen.'));
    for(const r of saved){
      const c=check(box,r.name+' · '+r.start+' – '+r.end,false,()=>{});
      choices.set(r,c);c.parentElement.classList.add('fa-share');
    }
    btn(box,t('Uitnodiging voorbereiden','Prepare invitation','Einladung vorbereiten'),async()=>{
      try{
        const tasks=new Map([...choices].filter(([,c])=>c.checked).map(([r])=>[String(r.id),{title:r.name,start:r.start,end:r.end}]));
        if(!tasks.size)throw Error(t('Selecteer taken.','Select tasks.','Aufgaben auswählen.'));
        if(W.CWS.hasPendingChanges())await W.CWS.persistNow('before-chain-planning');
        const valid=()=>current()&&allowed()&&W.CWSCompany.get().companyId===ctx.companyKey&&!W.CWS.hasPendingChanges();
        if(!valid())throw Error(t('Controleer of de planning is opgeslagen.','Check that your schedule is saved.','Speicherstatus prüfen.'));
        W.CWSChain.open(ctx.pid,{view:'invite',importSelection:{companyId:ctx.companyKey,tasks,current:valid}});
      }catch(e){error.textContent=e.message;}
    }).id='fa-invite';
  }
  configure();
}
