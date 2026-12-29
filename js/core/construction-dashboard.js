/* Construction review for the Gantt frame. The only write is the frame's
   checked project save. Nothing is written while calculating or comparing. */
(function(root) {
  'use strict';
  const engine=()=>root.CWS_GanttR02;
  const local=s=>s.split('|')[({nl:0,en:1,de:2})[root.CWSLocale?.get?.()]??0];
  const label='Zeswekenplanning|Six-week schedule|Sechswochenplan';
  const date=d=>d && engine().isoDate(d)===d;
  const clone=v=>JSON.parse(JSON.stringify(v));
  const moveDay=(d,n)=>engine().add(d,n);
  const number=v=>new Intl.NumberFormat(root.CWSLocale?.locale?.()||'nl-NL',{maximumFractionDigits:2}).format(v);
  const day=d=>date(d)?new Intl.DateTimeFormat(root.CWSLocale?.locale?.()||'nl-NL',{timeZone:'UTC',day:'2-digit',month:'short',year:'numeric'}).format(new Date(d+'T00:00:00Z')):'—';
  const monday=d=>moveDay(d,1-(new Date(d+'T00:00:00Z').getUTCDay()||7));
  const leaves=m=>m.rows.filter(r=>!['summary','phase'].includes(r.type)&&!r.unscheduled&&date(m.sched[r.id]?.start)&&date(m.sched[r.id]?.end));
  const finish=m=>leaves(m).reduce((max,r)=>m.sched[r.id].end>max?m.sched[r.id].end:max,'');
  const complete=r=>r.status==='Gereed'||Number(r.progress)>=100;
  const frozen=(row,fixed)=>row.locked||Number(row.progress)>0||['In uitvoering','Gereed','Geblokkeerd','N.v.t.'].includes(row.status)||fixed.has(String(row.id))||Object.keys(row.dailyHoursOverrides||{}).length>0;
  const windows=m=>m.meta?.constructionClosures||[];
  const validRanges=xs=>Array.isArray(xs)&&xs.length<=24&&xs.every(x=>x&&date(x.start)&&date(x.end)&&x.start<=x.end);
  const stop=s=>{ throw Error(local(s)); };
  // Check direct Gantt changes as well. Existing historical exceptions are
  // left alone so an unrelated note or status update is never blocked.
  function blockedEdit(before,after,working) {
    if(!before||!after)return '';
    const blocks=windows(after);
    if(!validRanges(blocks)||!blocks.length)return '';
    for(const row of leaves(after)){
      const old=before.sched?.[row.id],sc=after.sched[row.id];
      if(old?.start===sc.start&&old?.end===sc.end)continue;
      for(const block of blocks){
        if(block.end<sc.start||block.start>sc.end)continue;
        if(engine().dates(sc.start>block.start?sc.start:block.start,sc.end<block.end?sc.end:block.end,working).length){
          return (row.name||row.id)+' — '+local('Taak valt in een projectsluiting. Controleer de zeswekenplanning.|Task overlaps a project shutdown. Review the six-week schedule.|Aufgabe liegt in einer Projektsperre. Sechswochenplan prüfen.');
        }
      }
    }
    return '';
  }
  function sixWeeks(model,anchor){
    const first=monday(anchor);
    return Array.from({length:6},(_,i)=>{
      const start=moveDay(first,7*i),end=moveDay(start,6);
      return {start,end,tasks:leaves(model).filter(r=>model.sched[r.id].start<=end&&model.sched[r.id].end>=start)};
    });
  }
  function scopeAllowed({company,account,pid,user,identity,status,guest,revision,blocked,granted}){
    return !!(company&&account&&pid&&identity&&user&&granted&&!blocked&&!guest&&!revision&&
      ['admin','planner'].includes(user.role)&&user.accessScope!=='projects'&&
      user.active!==false&&user.active!==0&&!user.supportReadOnly&&!user.supportSessionId&&
      !identity.supportSession&&!status?.accessMissing&&!status?.projectAccessChanged&&
      (!status?.companyId||status.companyId===company)&&(!identity.companyId||identity.companyId===company)&&
      (!identity.email||identity.email.toLowerCase()===account));
  }
  function fixedTasks(state,pid){
    const fixed=new Set();
    for(const entry of state.planningAssignments||[]){
      if(entry.status==='geannuleerd')continue;
      if(String(entry.projectId)===pid&&entry.ganttTaskId)fixed.add(String(entry.ganttTaskId));
      if(String(entry.sourceProjectId||entry.projectId)===pid&&entry.sourceTaskId)fixed.add(String(entry.sourceTaskId));
    }
    return fixed;
  }
  // Closures are local to the project. Move an affected task in its entirety
  // to the next continuous window, so working-day hours and their weights in
  // both the existing browser and server allocators remain unchanged.
  function scenario({model,working,fixed},id,delay,ranges) {
    if(!validRanges(ranges)||!Number.isInteger(delay)||delay<0||delay>365)
      stop('Controleer de periode en het aantal werkdagen (0–365).|Check the date range and working days (0–365).|Zeitraum und Arbeitstage (0–365) prüfen.');
    const e=engine(),rows=leaves(model),byId=new Map(rows.map(r=>[String(r.id),r]));
    const shifted=new Map(),sched={...model.sched};
    if(id&&!byId.has(id))stop('Selecteer een geplande taak.|Select a scheduled task.|Eine geplante Aufgabe wählen.');
    if(delay&&!id)stop('Voor een vertraging is een taak nodig.|Select a task to delay.|Eine zu verschiebende Aufgabe wählen.');
    const ordered=ranges.slice().sort((a,b)=>a.start.localeCompare(b.start));
    const move=(row,start,cause)=>{
      const key=String(row.id),original=model.sched[key],cur=sched[key];
      const duration=row.milestone?0:e.dates(original.start,original.end,working).length;
      if(!row.milestone&&!duration)stop('Taak zonder werkdag. Controleer de kalender.|Task without a working day. Check the calendar.|Aufgabe ohne Arbeitstag. Kalender prüfen.');
      let end=start===cur.start?cur.end:e.shift(start,Math.max(0,duration-1),working);
      for(const block of ordered){
        if(block.start>end||block.end<start)continue;
        if(!e.dates(block.start>start?block.start:start,block.end<end?block.end:end,working).length)continue;
        start=e.nearest(moveDay(block.end,1),working);
        end=e.shift(start,Math.max(0,duration-1),working);
        cause='closure';
      }
      if(start===cur.start&&end===cur.end)return;
      if(frozen(row,fixed))throw Error(String(row.name||key)+' — '+local('Controleer eerst de status, vergrendeling, daguren of boeking.|Check status, lock, daily hours or booking first.|Zuerst Status, Sperre, Tagesstunden oder Buchung prüfen.'));
      if(end>='9999-01-01')stop('Datum buiten bereik.|Date out of range.|Datum außerhalb des Bereichs.');
      sched[key]={...cur,start,end,workdays:duration,explicitRange:true};
      shifted.set(key,cause);
    };
    for(const row of rows){
      const key=String(row.id),sc=sched[key];
      if(complete(row))continue;
      if(key===id&&delay)move(row,e.shift(sc.start,delay,working),'delay');
      else if(ordered.length)move(row,sc.start,'closure');
    }
    if(!shifted.size&&JSON.stringify(ranges)===JSON.stringify(windows(model)))stop('Geen wijziging. Kies een vertraging of pas de sluiting aan.|No change. Choose a delay or edit the closure.|Keine Änderung. Verzögerung oder Sperrzeit ändern.');
    // Use the same signed FS/SS/FF/SF constraints and summary rules as drag.
    let seeds=[...shifted.keys()];
    for(let i=0;seeds.length;i++){
      if(i>rows.length+ordered.length)stop('Controleer de afhankelijkheden.|Review dependencies.|Abhängigkeiten prüfen.');
      const linked=e.rescheduleSuccessors({rows:model.rows,sched},seeds,working);
      if(!linked.ok)throw Error([linked.name,local('Controleer de koppelingen en vastgezette of gestarte taken.|Review links and locked or started tasks.|Verknüpfungen und gesperrte oder gestartete Aufgaben prüfen.')].filter(Boolean).join(' — '));
      seeds=[];
      // A predecessor and its successor can share a closure. Move the
      // successor again if its new start would override the dependency.
      for(const warning of linked.warnings){
        move(byId.get(warning.id),warning.earliest,'linked');
        seeds.push(warning.id);
      }
      for(const [key,sc] of linked.moved){
        const row=byId.get(key);
        if(!row)stop('Controleer de ongeplande taken.|Check unscheduled tasks.|Ungeplante Aufgaben prüfen.');
        move(row,sc.start,'linked');
        if(sched[key].start!==sc.start||sched[key].end!==sc.end)seeds.push(key);
      }
    }
    const next={...model,sched,meta:{...model.meta,constructionClosures:clone(ranges)},rows:model.rows.map(row=>shifted.has(String(row.id))?{...row,duration:sched[row.id].workdays}:row)};
    return {next,shifted,delay,id,end:finish(next)};
  }

  function capacityContext(context) {
    const {st,pid,model,store,capacity}=context;
    const ds=capacity.departments(st),hours=store.gantt.dailyFacts(st),supply=new Map();
    const roster=root.CWS_DayPlanningModel?.resources(st)?.filter(r=>r.type==='employee'&&r.active);
    const outside=new Map();
    const key=(department,day)=>day+'|'+department;
    for(const fact of hours) if(String(fact.projectId)!==pid){
      const k=key(ds.canonical(fact.dept),fact.date);
      outside.set(k,(outside.get(k)||0)+fact.hours);
    }
    const assignments=(st.planningAssignments||[]).filter(a=>String(a.projectId)===pid||String(a.sourceProjectId)===pid);
    function assess(m) {
      const own=store.gantt.dailyFacts({...st,planningAssignments:assignments,ganttV2:{byProject:{[pid]:m}}},{recalculate:true});
      const totals=new Map(),details=[];
      let unknown=0,demand=0;
      for(const fact of own){
        if(String(fact.projectId)!==pid)continue;
        demand+=fact.hours;
        const dept=ds.canonical(fact.dept),k=key(dept,fact.date);
        if(!ds.isActive(dept)){unknown+=fact.hours;continue;}
        if(!totals.has(k))totals.set(k,{dept,date:fact.date,own:0,ids:new Set()});
        const cell=totals.get(k);cell.own+=fact.hours;cell.ids.add(String(fact.taskId));
      }
      for(const [k,cell] of totals){
        if(!supply.has(k))supply.set(k,capacity.available(st,cell.dept,cell.date,ds.canonical,roster));
        const available=supply.get(k);
        if(!Number.isFinite(available)){unknown+=cell.own;continue;}
        // Measure the extra shortfall caused by this project, not capacity
        // already missing on days occupied by other work.
        const other=outside.get(k)||0;
        const deficit=capacity.round(Math.max(0,cell.own-Math.max(0,available-other)));
        if(deficit>0)details.push({...cell,deficit,available,other});
      }
      details.sort((a,b)=>a.date.localeCompare(b.date));
      return {details,unknown,demand,total:capacity.round(details.reduce((s,x)=>s+x.deficit,0))};
    }
    return {before:assess(model),assess};
  }
  function recommend(context,id,minimum,ranges) {
    const cap=context.cap;
    if(!cap||!id)stop('Kies een taak en controleer de capaciteitsrechten.|Select a task and check capacity access.|Aufgabe wählen und Kapazitätsrechte prüfen.');
    if(cap.before.unknown)stop('Koppel eerst alle uren aan actieve afdelingen.|Assign all hours to active departments first.|Alle Stunden aktiven Abteilungen zuweisen.');
    if(!Number.isInteger(minimum)||minimum<0||minimum>365)stop('Controleer de vertraging.|Check the delay.|Verzögerung prüfen.');
    let best=null,firstError;
    for(let n=Math.max(minimum,1);n<=Math.min(365,Math.max(minimum,1)+19);n++){
      let plan;
      try{plan=scenario(context,id,n,ranges);}catch(error){firstError??=error;continue;}
      const load=cap.assess(plan.next);
      if(load.unknown||Math.abs(load.demand-cap.before.demand)>.01)continue;
      if(!best||load.total<best.load.total||(load.total===best.load.total&&plan.end<best.end))best={...plan,load};
      if(load.total===0)break;
    }
    if(!best&&firstError)throw firstError;
    if(!best||(!minimum&&best.load.total>=cap.before.total))stop('Geen verbetering binnen 20 werkdagen. Controleer capaciteit en werkvolgorde.|No improvement within 20 working days. Check staffing and sequence.|Keine Verbesserung in 20 Arbeitstagen. Besetzung und Reihenfolge prüfen.');
    return best;
  }

  function install(frame) {
    const buttons=[...document.querySelectorAll('[data-cws-sixweek]')];
    const store=root.CWS,host=root.parent;
    let active=null;
    function inspect(){
      const pid=String(frame.project()||''),user=store.getCurrentUser?.(),identity=host.CWSCompany?.get?.()||{},status=store.storageStatus;
      const st=store.getState(),company=identity.companyId||status?.companyId,account=String(user?.email||'').trim().toLowerCase();
      const model=st.ganttV2?.byProject?.[pid];
      if(!model||!model.rows?.length||model._previewOnly||!st.projects?.byId?.[pid])return null;
      if(!scopeAllowed({pid,user,identity,status,account,company,guest:frame.guest(),revision:frame.revision(),
        blocked:host.document?.body?.dataset.companyBlocked==='true',
        granted:host.CWSCompany?.moduleAllowed?.('gantt')&&store.hasPermission?.('view_planning',{projectId:pid})}))return null;
      const capacity=host.CWSCompany.moduleAllowed('capaciteit')?root.CWS_CapacityModel:null;
      const edit=frame.edit()&&!!store.hasPermission?.('edit_planning',{projectId:pid});
      const key=JSON.stringify([company,account,pid,user.role,!!capacity,!!edit]);
      return {st,key,model,pid,edit,capacity,version:store.getRemoteVersion?.()};
    }
    function refresh(){
      const now=inspect();
      buttons.forEach(b=>{b.hidden=!now;b.textContent=local(label);});
      if(active&&(!now||now.key!==active.key))active.dialog.close();
    }
    function open(){
      const info=inspect();
      if(!info||active)return;
      const {st,pid,key,edit,capacity,version}=info;
      const model=frame.read(pid);
      if(!model?.rows?.length||model._previewOnly||model._readOnly)return;
      const project=st.projects.byId[pid],fixed=fixedTasks(st,pid);
      const cache=new Map(),working=d=>{
        if(!cache.has(d))cache.set(d,frame.working(st,d));
        return cache.get(d);
      };
      const ctx={st,pid,model,working,fixed,store,capacity};
      const elem=(tag,text,klass)=>{
        const el=document.createElement(tag);if(text!=null)el.textContent=text;if(klass)el.className=klass;return el;
      };
      const button=(words,fn,cls)=>{
        const b=elem('button',local(words),cls);b.type='button';b.onclick=fn;return b;
      };
      const field=(words,control)=>{
        const wrap=elem('label',local(words));wrap.append(control);return wrap;
      };
      const input=(type,value='')=>{
        const el=elem('input');el.type=type;el.value=value;return el;
      };
      const pretty=sc=>sc.start===sc.end?day(sc.start):day(sc.start)+' – '+day(sc.end);
      const content=elem('div',null,'cd-body'),dialog=elem('dialog');
      dialog.id='constructionDashboard';
      dialog.setAttribute('aria-labelledby','cd-title');
      const title=elem('h2',local(label)+' · '+(project.name||project.nr||pid));title.id='cd-title';
      const head=elem('div',null,'cd-head');const close=button('Sluiten|Close|Schließen',()=>dialog.close());
      head.append(title,close);dialog.append(head,content);
      const leavesNow=leaves(model),today=new Date();
      const current=new Date(today.valueOf()-today.getTimezoneOffset()*60000).toISOString().slice(0,10);
      let ranges=clone(windows(model));const invalid=!validRanges(ranges);
      if(invalid)ranges=[];
      const baseline=leavesNow.map(r=>r.baselineEnd).filter(d=>date(d)).sort().at(-1);
      const overdue=leavesNow.filter(r=>!complete(r)&&r.status!=='N.v.t.'&&model.sched[r.id].end<current);
      const metrics=elem('div',null,'cd-metrics');
      const metric=(words,value)=>{
        const tile=elem('div');tile.append(elem('span',local(words)),elem('strong',value));metrics.append(tile);
      };
      metric('Geplande einddatum|Scheduled finish|Geplantes Ende',day(finish(model)));
      metric('Laatste baseline-einde|Latest baseline finish|Letztes Basisplanende',day(baseline));
      metric('Voorbij einddatum zonder gereedmelding|Past due without sign-off|Überfällig ohne Abschluss',overdue.length);
      const warn=elem('div',null,'cd-load');
      if(capacity){
        try{
          const cap=ctx.cap=capacityContext(ctx);
          metric('Tekort door dit project|Shortfall due to this project|Fehlstunden durch dieses Projekt',number(cap.before.total)+' h');
          if(cap.before.unknown)warn.append(elem('p',number(cap.before.unknown)+' h · '+local('geen actieve afdeling of bekende capaciteit|no active department or known capacity|keine aktive Abteilung oder bekannte Kapazität')));
          if(cap.before.details.length){
            const details=elem('details');
            details.append(elem('summary',local('Knelpunten per afdeling en dag|Bottlenecks by department and day|Engpässe nach Abteilung und Tag')+' · '+cap.before.details.length));
            const list=elem('ul');
            for(const cell of cap.before.details.slice(0,60))list.append(elem('li',day(cell.date)+' · '+frame.department(cell.dept,st)+' · '+number(cell.own)+' h '+local('voor dit project|for this project|für dieses Projekt')+' · '+number(cell.other)+' h '+local('ander werk|other work|weitere Arbeit')+' · '+number(cell.available)+' h '+local('beschikbaar|available|verfügbar')+' · '+number(cell.deficit)+' h '+local('tekort door dit project|project shortfall|Fehlstunden durch dieses Projekt')));
            details.append(list);warn.append(details);
            if(cap.before.details.length>60)warn.append(elem('small',local('De eerste 60 knelpunten worden getoond.|Showing the first 60 bottlenecks.|Die ersten 60 Engpässe werden angezeigt.')));
          }
        }catch{warn.append(elem('p',local('Capaciteit niet beschikbaar.|Capacity unavailable.|Kapazität nicht verfügbar.')));}
      }
      content.append(metrics,warn);
      if(overdue.length){
        const note=elem('details');
        note.append(elem('summary',local('Controleer de voortgang van deze taken|Review progress on these tasks|Fortschritt dieser Aufgaben prüfen')));
        for(const row of overdue)note.append(elem('p',day(model.sched[row.id].end)+' · '+row.name));
        content.append(note);
      }
      const controls=elem('div',null,'cd-controls'),weeks=elem('div',null,'cd-weeks');
      const soon=leavesNow.map(r=>model.sched[r.id].start).sort()[0];
      const first=soon&&soon>moveDay(current,41)?soon:current;
      const start=input('date',monday(first));
      const seek=n=>{start.value=monday(moveDay(start.value||current,n));drawWeeks();};
      const nav=elem('div',null,'cd-controls');
      nav.append(button('Vorige 6 weken|Previous 6 weeks|Vorige 6 Wochen',()=>seek(-42)),field('Vanaf|From|Ab',start),
        button('Volgende 6 weken|Next 6 weeks|Nächste 6 Wochen',()=>seek(42)),button('Vandaag|Today|Heute',()=>{start.value=current;seek(0);}));
      start.onchange=()=>seek(0);
      let plan=null;
      function drawWeeks(){
        weeks.replaceChildren();
        const source=plan?.next||model;
        for(const w of sixWeeks(source,start.value||current)){
          const tile=elem('div');
          tile.append(elem('b',frame.week(w.start)+' · '+day(w.start)));
          if(validRanges(windows(source)))for(const block of windows(source))if(block.start<=w.end&&block.end>=w.start)
            tile.append(elem('small',local('Sluiting|Shutdown|Sperrzeit')+' · '+pretty(block),'cd-closure'));
          if(!w.tasks.length)tile.append(elem('small',local('Geen taken|No tasks|Keine Aufgaben')));
          for(const row of w.tasks){
            const line=elem('div',row.name||row.id,plan?.shifted.has(String(row.id))?'cd-moved':'');
            const sc=source.sched[row.id];
            line.title=pretty(sc);
            line.append(elem('small',frame.department(row.department,st)));
            tile.append(line);
          }
          weeks.append(tile);
        }
      }
      const caption=elem('h3');
      const liveLabel=local('Huidige planning|Current schedule|Aktueller Plan');
      caption.textContent=liveLabel;
      content.append(caption,nav,weeks);
      drawWeeks();
      const options=elem('select'),delay=input('number','0');
      delay.min='0';delay.max='365';delay.step='1';
      options.add(new Option(local('Alleen sluitingen|Closures only|Nur Sperrzeiten'),''));
      const overloaded=new Set(ctx.cap?.before.details.flatMap(c=>[...c.ids])||[]);
      for(const row of leavesNow.filter(r=>!frozen(r,fixed))){
        const id=String(row.id);
        const item=new Option((overloaded.has(id)?'! ':'')+(row.name||id)+' · '+day(model.sched[row.id].start),id);
        options.add(item);
      }
      const selected=[frame.selected(),...overloaded].find(id=>id&&[...options.options].some(o=>o.value===String(id)));
      if(selected)options.value=String(selected);
      else if(options.length>1)options.selectedIndex=1;
      controls.append(field('Taak · ! bij tekort|Task · ! for shortfall|Aufgabe · ! bei Engpass',options),field('Vertraging in werkdagen|Delay in working days|Verzögerung in Arbeitstagen',delay));
      const closures=elem('details'),items=elem('div',null,'cd-dates'),from=input('date'),until=input('date');
      const result=elem('div',null,'cd-result');result.setAttribute('aria-live','polite');
      const reset=()=>{
        plan=null;result.replaceChildren();caption.textContent=liveLabel;drawWeeks();
      };
      const error=message=>{reset();result.append(elem('p',message,'cd-note'));};
      const drawRanges=()=>{
        items.replaceChildren();
        for(const [i,x] of ranges.entries()){
          const row=elem('div',pretty(x));row.append(button('Verwijder|Remove|Entfernen',()=>{ranges.splice(i,1);drawRanges();reset();}));items.append(row);
        }
      };
      options.onchange=delay.oninput=reset;
      from.oninput=until.oninput=reset;
      closures.append(elem('summary',local('Bouwvak en sluitingen voor dit project|Project shutdowns and holidays|Bauferien und Sperrzeiten für dieses Projekt')),
        elem('p',local('Het voorstel verschuift een overlappende taak in haar geheel. Deze periodes gelden voor dit project in de zeswekenplanning. De bedrijfskalender blijft gelijk.|The proposal moves each overlapping task in full. These dates apply to this project in the six-week schedule. The company calendar stays unchanged.|Der Vorschlag verschiebt betroffene Aufgaben vollständig. Die Zeiten gelten für dieses Projekt im Sechswochenplan. Der Firmenkalender bleibt unverändert.')),items);
      closures.open=ranges.length>0;
      const dates=elem('div',null,'cd-controls');
      dates.append(field('Van|From|Von',from),field('Tot en met|Through|Bis einschließlich',until),button('Periode toevoegen|Add period|Zeitraum hinzufügen',()=>{
        const x={start:from.value,end:until.value};
        if(!validRanges([...ranges,x]))return error(local('Controleer de begin- en einddatum. Maximaal 24 periodes.|Check both dates. Maximum 24 periods.|Beide Daten prüfen. Maximal 24 Zeiträume.'));
        ranges.push(x);from.value=until.value='';drawRanges();reset();
      }));
      closures.append(dates);drawRanges();
      const stale=local('De gegevens of rechten zijn gewijzigd. Open de planning opnieuw.|Data or permissions changed. Reopen the schedule.|Daten oder Rechte geändert. Plan erneut öffnen.');
      const currentScope=()=>{
        const now=inspect();
        return now?.key===key&&now.st===st&&now.model===info.model&&now.version===version;
      };
      function preview(auto){
        reset();
        if(!currentScope())return error(stale);
        if(from.value||until.value)return error(local('Voeg de periode eerst toe of wis de datums.|Add the date range first or clear the dates.|Zeitraum zuerst hinzufügen oder Daten löschen.'));
        try{
          plan=auto?recommend(ctx,options.value,delay.valueAsNumber,ranges):scenario(ctx,options.value,delay.valueAsNumber,ranges);
          if(ctx.cap&&!plan.load)plan.load=ctx.cap.assess(plan.next);
          if(plan.load&&Math.abs(plan.load.demand-ctx.cap.before.demand)>.01)stop('Uren zijn gewijzigd. Controleer de taakverdeling.|Hours changed. Check allocation.|Stunden geändert. Verteilung prüfen.');
          caption.textContent=local('Voorstel · nog niet toegepast|Proposal · not applied yet|Vorschlag · noch nicht übernommen');
          drawWeeks();
          const title=elem('h3',local('Einddatum|Finish|Ende')+' · '+day(finish(model))+' → '+day(plan.end));
          result.append(title);
          if(plan.load)result.append(elem('p',local('Tekort door dit project|Shortfall due to this project|Fehlstunden durch dieses Projekt')+' · '+number(ctx.cap.before.total)+' h → '+number(plan.load.total)+' h'));
          if(auto)result.append(elem('p',local('Voorkeur voor het kleinste tekort binnen 20 mogelijke startdagen vanaf de gekozen vertraging. Bij gelijke uitkomst telt de vroegste einddatum.|Minimises shortfall across 20 possible starts from the specified delay. An earlier finish breaks ties.|Geringster Engpass bei 20 möglichen Startterminen ab der gewählten Verzögerung. Bei Gleichstand zählt das früheste Ende.')));
          if(plan.shifted.size){
            const changes=elem('div',null,'cd-changes');
            for(const [id,reason] of plan.shifted){
              const row=model.rows.find(r=>String(r.id)===id),line=elem('div');
              const text={delay:'Start verschoven|Start shifted|Start verschoben',closure:'Sluiting|Shutdown|Sperrzeit',linked:'Afhankelijkheid|Dependency|Abhängigkeit'}[reason];
              line.append(elem('strong',row.name||id),elem('span',local(text)),elem('span',pretty(model.sched[id])+' → '+pretty(plan.next.sched[id])));
              changes.append(line);
            }
            result.append(changes);
          }else result.append(elem('p',local('Alleen de sluitingsperiodes wijzigen.|Only shutdown dates change.|Nur die Sperrzeiten ändern sich.')));
          result.append(button('Voorstel wissen|Discard proposal|Vorschlag verwerfen',reset));
          if(edit)result.append(button('Toepassen op dit project|Apply to this project|Für dieses Projekt übernehmen',()=>{
            if(!plan||!currentScope())return error(stale);
            let fresh;
            try{
              fresh=scenario(ctx,plan.id,plan.delay,ranges);
              if(JSON.stringify(fresh.next)!==JSON.stringify(plan.next))return error(stale);
              const response=frame.save(pid,fresh.next,[...fresh.shifted.keys()]);
              if(response?.ok!==true)return error(response?.errors?.[0]||stale);
            }catch(e){return error(e.message);}
            dialog.close();frame.done();
          },'cd-primary'));
          result.scrollIntoView({block:'nearest'});
        }catch(e){error(e.message);}
      }
      if(!invalid){
        const actions=elem('div',null,'cd-controls');
        actions.append(button('Vergelijk planning|Compare schedules|Pläne vergleichen',()=>preview(false),'cd-primary'));
        if(ctx.cap)actions.append(button('Zoek ruimte|Find capacity|Kapazität suchen',()=>preview(true)));
        content.append(elem('h3',local('Wat als het werk opschuift?|What if work slips?|Was passiert bei Verzögerung?')),elem('p',local('Alleen taken zonder voortgang, blokkade, vaste daguren of gekoppelde boeking zijn verplaatsbaar.|Only tasks without progress, locks, fixed daily hours or linked bookings can move.|Nur Aufgaben ohne Fortschritt, Sperre, feste Tagesstunden oder Buchung lassen sich verschieben.')),controls,closures,actions,result);
      }else content.append(elem('p',local('Controleer de opgeslagen sluitingsperiodes.|Check stored shutdown periods.|Gespeicherte Sperrzeiten prüfen.')));
      if(!edit)content.append(elem('p',local('Alleen bekijken en vergelijken.|View and compare only.|Nur ansehen und vergleichen.')));
      active={key,dialog};
      document.body.append(dialog);
      dialog.addEventListener('close',()=>{active=null;dialog.remove();},{once:true});
      dialog.showModal();
    }
    buttons.forEach(b=>b.onclick=()=>{
      const menu=b.closest('details');if(menu)menu.open=false;
      open();
    });
    refresh();
    return {refresh};
  }
  root.CWSConstruction=Object.freeze({install,scenario,sixWeeks,recommend,capacityContext,scopeAllowed,fixedTasks,blockedEdit});
})(typeof window==='undefined'?globalThis:window);
