/* Gantt assistance. Work on detached proposals and the already authorized
   company projection. Only the explicit assignment button writes via ctx.save. */
(function(root){
  'use strict';
  const list=x=>Array.isArray(x)?x:[], str=x=>String(x??'').trim(), lower=x=>str(x).toLowerCase();
  const unique=xs=>[...new Set(xs.filter(Boolean).map(String))];
  const inactive=x=>!x||x.active===false||x.deleted||x.deletedAt||x.archived||x.archivedAt||x.isDeleted||lower(x.status)==='geannuleerd';
  const phase=r=>r.type==='summary'||r.type==='phase';
  const task=r=>!phase(r)&&!r.milestone&&r.type!=='milestone'&&!inactive(r)&&r.status!=='N.v.t.';
  const label=r=>str(r.name||r.title||r.id);
  const iso=value=>{
    const v=str(value).replace(/^(\d{2})[-/.](\d{2})[-/.](\d{4})$/,'$3-$2-$1');
    return root.CWS_GanttR02.isoDate(v)||'';
  };
  const valid=s=>s&&iso(s.start)&&iso(s.end)&&s.start<=s.end;
  const round=v=>Math.round(v*100)/100;
  const dayModel=()=>root.CWS_DayPlanningModel, capacity=()=>root.CWS_CapacityModel;
  const locale=ctx=>ctx.t('nl-NL','en-GB','de-DE');
  const formats=new Map();
  function format(ctx){
    const lang=locale(ctx);
    if(formats.has(lang))return formats.get(lang);
    const fmt=new Intl.DateTimeFormat(lang,{day:'2-digit',month:'short',year:'numeric',timeZone:'UTC'});
    const num=new Intl.NumberFormat(lang,{maximumFractionDigits:2});
    const day=d=>iso(d)?fmt.format(Date.parse(iso(d)+'T00:00:00Z')):'—';
    const result={day,n:n=>num.format(n),range:s=>s?.end&&s.start!==s.end?day(s.start)+' – '+day(s.end):day(s?.start)};
    formats.set(lang,result);return result;
  }
  function access(ctx){
    const c=ctx.CWS,user=c?.getCurrentUser?.()||ctx.state?.user||{}, company=root.parent?.CWSCompany;
    const status=c?.storageStatus, identity=company?.get?.();
    const can=(perm,pid=ctx.pid)=>c?.hasPermission?.(perm,{projectId:pid})!==false;
    const module=id=>company?.moduleAllowed?.(id)!==false;
    const allowed=!!ctx.pid&&!ctx.guest&&user.accessScope!=='projects'&&user.active!==false&&user.active!==0&&
      !user.supportReadOnly&&!user.supportSessionId&&!identity?.supportSession&&!status?.accessMissing&&!status?.projectAccessChanged&&
      (!identity?.companyId||!status?.companyId||identity.companyId===status.companyId)&&
      (!identity?.email||!user.email||lower(identity.email)===lower(user.email))&&
      root.parent?.document?.body?.dataset.companyBlocked!=='true'&&!company?.planningOnly?.()&&module('gantt')&&can('view_planning');
    const resources=allowed&&company?.resourcesAllowed?.()!==false&&can('view_resources')&&user.role!=='afdelingsplanner';
    return {allowed,resources,capacity:resources&&module('capaciteit'),board:resources&&module('capaciteit-dagplanning'),
      edit:resources&&ctx.editable&&can('planning_assign')&&can('edit_planning'),can,
      stamp:[identity?.companyId,user.email,user.role,ctx.pid].join('|')};
  }

  // A proposal changes one project. Reuse the outside load, date availability
  // and departmental supply only within the same immutable store snapshot.
  const snapshots=new WeakMap();
  function reference(ctx,grants){
    const st=ctx.state;
    const fromProject=pid=>pid===ctx.pid||(!st.projectTrash?.[pid]&&!inactive(st.projects?.byId?.[pid])&&grants.can('view_planning',pid));
    const allowed=Object.keys(st.projects?.byId||{}).filter(fromProject);
    const key=JSON.stringify([grants.stamp,grants.board,grants.capacity,allowed]);
    const old=snapshots.get(st);
    if(old?.key===key)return old;
    const day=dayModel(), cap=capacity(), catalogue=day.resources(st);
    const byId=new Map(catalogue.map(r=>[r.id,r])),names=new Map();
    for(const r of catalogue.filter(r=>!inactive(r))){
      const name=lower(r.name);if(name)names.set(name,names.has(name)?null:r);
    }
    const lookup=value=>byId.get(str(value))||names.get(lower(value));
    const employees=catalogue.filter(r=>r.type==='employee'&&!inactive(r)),departments=cap.departments(st);
    const other=Object.fromEntries(Object.entries(st.ganttV2?.byProject||{}).filter(([pid])=>pid!==ctx.pid&&fromProject(pid)));
    const assignments=grants.board?list(st.planningAssignments).filter(a=>!inactive(a)&&(!a.projectId||fromProject(a.projectId))&&(!a.sourceProjectId||fromProject(a.sourceProjectId))):[];
    const own=a=>a.projectId===ctx.pid||a.sourceProjectId===ctx.pid;
    const availability=new Map(),supply=new Map(),roster=new Map();
    for(const employee of employees){
      const department=departments.canonical(employee.departmentId);
      if(!roster.has(department))roster.set(department,[]);
      roster.get(department).push(employee);
    }
    const ref={key,st,departments,byId,employees,lookup,own:assignments.filter(own),
      availability(r,d){
        const id=r.id+'|'+d;
        if(!availability.has(id))availability.set(id,day.availability(st,r,d));
        return availability.get(id);
      },
      supply(dept,d){
        const id=dept+'|'+d;
        if(!supply.has(id)){
          const people=roster.get(dept)||[],override=cap.departmentOverride(st,dept,d,departments.canonical);
          const hours=people.map(r=>this.availability(r,d).hours);
          const total=hours.length&&hours.every(Number.isFinite)?round(hours.reduce((a,b)=>a+b,0)):null;
          const amount=cap.globalNonWorking(st,d)?0:override?.hours!=null?Math.max(0,Number(override.hours)):total;
          supply.set(id,Number.isFinite(amount)?amount:null);
        }
        return supply.get(id);
      }
    };
    ref.outside=ledger(ctx,ref,other,assignments.filter(a=>!own(a)));
    snapshots.set(st,ref);
    return ref;
  }
  function links(row,ref){
    const resource=ref.lookup(row.resourceId||row.resource);
    const people=Array.isArray(row.employeeIds)?row.employeeIds:resource?.type==='employee'?[resource.id]:[];
    const bookings=Array.isArray(row.resourceBookings)?row.resourceBookings:
      resource&&resource.type!=='employee'?[{resourceId:resource.id}]:[];
    const ids=new Map(people.map(id=>[str(id),1]));
    for(const b of bookings)if(b?.resourceId)ids.set(str(b.resourceId),Number(b.quantity)||1);
    for(const id of [...list(row.resourceIds),...list(row.machineIds),...list(row.equipmentIds)])
      if(!ids.has(str(id)))ids.set(str(id),1);
    return ids;
  }
  // Match the source-date semantics of store.reconcileGanttDailyHours without
  // mutating the proposed Gantt or moving a manually scheduled shift.
  function proposed(ctx,ref,model){
    const original=ctx.state.ganttV2?.byProject?.[ctx.pid],engine=root.CWS_GanttR02;
    const deltas=new Map(),schedule=model.sched||{};
    const rows=model.rows.map(row=>{
      const a=original?.sched?.[row.id],b=schedule[row.id];
      if(!valid(a)||!valid(b)||a.start===b.start||a.end===b.end)return row;
      if(!Object.keys(row.dailyHoursOverrides||{}).length&&!ref.own.some(x=>x.sourceAssignmentId&&String(x.sourceTaskId||x.ganttTaskId)===String(row.id)))return row;
      if(engine.dates(a.start,a.end,ctx.working).length!==engine.dates(b.start,b.end,ctx.working).length)return row;
      const delta=Math.round((Date.parse(b.start)-Date.parse(a.start))/86400000);
      deltas.set(String(row.id),delta);
      const old=original.rows.find(x=>x.id===row.id);
      if(!row.dailyHoursOverrides||JSON.stringify(old?.dailyHoursOverrides)!==JSON.stringify(row.dailyHoursOverrides))return row;
      const dailyHoursOverrides=Object.fromEntries(Object.entries(row.dailyHoursOverrides).filter(([d])=>iso(d)).map(([d,h])=>[engine.add(d,delta),h]));
      return {...row,dailyHoursOverrides};
    });
    const assignments=ref.own.map(a=>{
      const id=str(a.sourceTaskId||a.ganttTaskId),delta=deltas.get(id);
      if(!a.sourceAssignmentId||!delta||!iso(a.sourceDate))return a;
      const sourceDate=engine.add(a.sourceDate,delta);
      return {...a,sourceDate,sourceAssignmentId:'gantt_'+sourceDate+'_'+a.sourceDepartmentId+'_'+ctx.pid+'_'+id};
    });
    return ledger(ctx,ref,{[ctx.pid]:{...model,rows}},assignments);
  }
  const cell=(id,d)=>d+'|'+id;
  const origin=(pid,id,d)=>JSON.stringify([pid,id,d]);
  // Date-only proposals keep each task's allocation when the count of working
  // days stays equal. Reuse those daily shares across drag and date-search
  // candidates. For resizes, manual overrides and edits to demand, recalculate
  // the whole project with the store's allocator instead.
  const fields=['id','department','dept','afdeling','name','resourceId','resource','type','milestone','unscheduled','hours','manualHours',
    'hoursMode','hoursSource','allocationMode','allocationWeight','weight','dailyHoursBaseWeight','dailyHoursOverrides','resourceBookings',
    'resourceIds','employeeIds','equipmentIds','machineIds','startTime','endTime','active','archived','deleted','status'];
  const allocationKey=row=>JSON.stringify(fields.map(k=>row[k]));
  function shifted(ctx,ref,model,filter){
    const source=ref.st.ganttV2?.byProject?.[ctx.pid];
    if(!source||source.rows.length!==model.rows.length||!filter?.size||ref.own.length)return null;
    if(!ref.base){
      ref.base=ledger(ctx,ref,{[ctx.pid]:source},[]);
      ref.rows=new Map(source.rows.map(row=>[str(row.id),allocationKey(row)]));
    }
    const base=ref.base,changes=[];
    for(const r of model.rows){
      const id=str(r.id);
      if(ref.rows.get(id)!==allocationKey(r))return null;
      if(!task(r))continue;
      const before=source.sched?.[id],after=model.sched?.[id];
      if(!filter.has(id)){
        if(before?.start!==after?.start||before?.end!==after?.end)return null;
        continue;
      }
      if(r.startTime||r.endTime||Object.keys(r.dailyHoursOverrides||{}).length||!valid(after)||!base.dates.has(id))return null;
      const days=root.CWS_GanttR02.dates(after.start,after.end,ctx.working),loads=[...base.dates.get(id).values()];
      if(!days.length||days.length!==loads.length)return null;
      changes.push({id,r,days,loads});
    }
    const demand=new Map(),book=new Map();
    for(const {id,r,days,loads} of changes){
      const dept=ref.departments.canonical(r.department||r.dept||r.afdeling||'(Geen)'),reservations=links(r,ref);
      const count=[...reservations.keys()].filter(k=>ref.byId.get(k)?.type==='employee').length||1;
      for(let i=0;i<days.length;i++){
        const d=days[i],load=loads[i],k=cell(dept,d);
        if(load>0){
          if(!demand.has(k)){
            const ids=new Set([...(base.demand.get(k)?.ids||[])].filter(x=>!filter.has(x)));
            const total=[...ids].reduce((n,x)=>n+(base.dates.get(x)?.get(d)||0),0);
            demand.set(k,{d,dept,total,ids});
          }
          const entry=demand.get(k);entry.total+=load;entry.ids.add(id);
        }
        for(const [rid,qty] of reservations){
          const resource=ref.byId.get(rid),key=cell(rid,d);
          if(!resource||['consumable','requirement'].includes(resource.planningMode))continue;
          if(!book.has(key))book.set(key,(base.book.get(key)||[]).filter(b=>!filter.has(b.id)));
          book.get(key).push({pid:ctx.pid,id,d,rid,qty,title:label(r),h:load/count||null,start:'',end:''});
        }
      }
    }
    return {demand,book};
  }
  function ledger(ctx,ref,projects,assignments){
    const st=ref.st, book=new Map(),demand=new Map(),blocks=new Set(),dates=new Map(),hours=new Map(),replaced=new Set();
    const projectState={...st,ganttV2:{byProject:projects},planningAssignments:assignments};
    const facts=ctx.CWS.gantt.dailyFacts(projectState,{recalculate:true,includeZero:true});
    for(const fact of facts){
      const pid=str(fact.projectId),id=str(fact.taskId),d=fact.date,h=Number(fact.hours)||0;
      if(!fact.assignmentId)hours.set(origin(pid,id,d),h);
      if(h<=0)continue;
      const dept=ref.departments.canonical(fact.dept),key=cell(dept,d);
      if(!demand.has(key))demand.set(key,{dept,d,total:0,ids:new Set()});
      const obj=demand.get(key);obj.total+=h;obj.ids.add(id);
    }
    const timed=(row)=>/^\d\d:\d\d$/.test(row.startTime)&&/^\d\d:\d\d$/.test(row.endTime)&&row.startTime<row.endTime;
    const details=dayModel().calculationContext(st,[...ref.byId.values()]);
    function reserve(pid,id,d,row,quantity,total,manual){
      const people=[...quantity.keys()].filter(k=>ref.byId.get(k)?.type==='employee').length||1;
      for(const [rid,qty] of quantity){
        const r=ref.byId.get(rid);
        if(!r||['consumable','requirement'].includes(r.planningMode))continue;
        const key=cell(rid,d);
        if(!book.has(key))book.set(key,[]);
        const slot=timed(row),start=slot?row.startTime:'',end=slot?row.endTime:'';
        const effort=slot&&r.type==='employee'?dayModel().productiveHours(st,{...row,date:d},r,details):total/people;
        book.get(key).push({pid,id,d,rid,qty,title:label(row),h:effort>0?effort:null,manual,start,end,progress:Number(row.progress)||0});
      }
    }
    for(const entry of assignments){
      if(!iso(entry.date))continue;
      const row=dayModel().normalizeStored(projectState,entry,ref.lookup);
      const id=str(row.ganttTaskId||row.sourceTaskId||row.id),pid=str(row.projectId||row.sourceProjectId);
      if(row.sourceAssignmentId)replaced.add(origin(row.sourceProjectId||pid,row.sourceTaskId||id,row.sourceDate||row.date));
      if(pid===ctx.pid&&(row.ganttTaskId||row.sourceTaskId))blocks.add(id);
      reserve(pid,id,row.date,row,links(row,ref),Number(row.hours)||0,true);
    }
    for(const [pid,m] of Object.entries(projects)){
      for(const row of list(m?.rows)){
        const id=str(row.id),s=m.sched?.[id];
        if(!task(row)||!valid(s)||row.unscheduled)continue;
        const quantity=links(row,ref);
        if(!quantity.size&&pid!==ctx.pid)continue;
        const days=new Map();
        for(const d of root.CWS_GanttR02.dates(s.start,s.end,d=>ctx.working(d)||Number(row.dailyHoursOverrides?.[d])>0)){
          const key=origin(pid,id,d);
          if(replaced.has(key)||row.dailyHoursOverrides?.[d]===0)continue;
          const load=hours.get(key)||0;
          days.set(d,load);
          if(quantity.size)reserve(pid,id,d,row,quantity,load,false);
        }
        if(pid===ctx.pid)dates.set(id,days);
      }
    }
    return {book,demand,dates,blocks};
  }
  function structure(ctx,model,emit,fmt,filter){
    const {pid,state:st,t,working}=ctx, {day,range}=fmt,engine=root.CWS_GanttR02;
    const rows=model.rows.filter(r=>!inactive(r)&&r.status!=='N.v.t.'),sched=model.sched||{};
    const byId=new Map(rows.map(r=>[str(r.id),r])),project=st.projects?.byId?.[pid]||{};
    const deadline=[project.deadline,project.deliveryDate,project.dueDate,project.opleverdatum,project.endDate,project.end].map(iso).find(Boolean);
    const closures=list(model.meta?.constructionClosures);
    const index=new Map(),children=new Map(),stack=[];
    for(const row of rows){
      const id=str(row.id),level=Number(row.level||0);
      while(stack.length&&stack.at(-1).level>=level)stack.pop();
      if(phase(row)){stack.push({id,level});children.set(id,[]);continue;}
      for(const parent of unique(stack.map(s=>s.id).concat(str(row.parent)))){
        if(children.has(parent))children.get(parent).push(id);
      }
      if(!row.unscheduled&&valid(sched[id]))index.set(id,sched[id]);
    }
    for(const [id,ids] of children){
      if(!ids.length&&!filter)emit('missing','warning',[id],t('Lege fase','Empty phase','Leere Phase'),label(byId.get(id)),t('Voeg taken toe of verwijder deze fase.','Add tasks or remove this phase.','Aufgaben ergänzen oder Phase entfernen.'));
      const dates=ids.map(x=>index.get(x)).filter(Boolean);
      if(dates.length)index.set(id,{start:dates.map(x=>x.start).sort()[0],end:dates.map(x=>x.end).sort().at(-1)});
    }
    if(!filter){
      if(!rows.some(task))emit('missing','warning',[],t('Geen werkzaamheden','No activities','Keine Arbeiten'),label(project),t('Voeg taken toe of kies een sjabloon.','Add tasks or choose a template.','Aufgaben hinzufügen oder Vorlage auswählen.'));
      const templateId=project.templateId||project.taskSetId;
      const template=templateId&&list(st.templates?.taskSets).find(x=>x.id===templateId);
      if(template){
        const names=new Set(rows.filter(task).map(r=>lower(r.name)));
        for(const section of list(template.phases)){
          const missing=list(section.tasks).filter(r=>r?.name&&!names.has(lower(r.name))&&!byId.has(str(r.id)));
          if(missing.length)emit('missing','info',[],t('Controleer het sjabloon','Review template','Vorlage prüfen')+' · '+label(section),missing.map(label).join(', '),t('Deze taaknamen ontbreken. Controleer of ze zijn hernoemd of voeg het werk toe.','These names are missing. Check for renamed tasks or add the work.','Diese Namen fehlen. Umbenennungen prüfen oder Aufgaben ergänzen.'));
        }
      }
    }
    const incoming=new Map(),outgoing=new Map(),possible=[];
    const next=t('Controleer de datums en de koppeling.','Check the dates and dependency.','Termine und Verknüpfung prüfen.');
    for(const row of rows){
      if(phase(row))continue;
      const id=str(row.id),s=index.get(id),name=label(row);
      const relations=engine.parse(row.predecessor);
      const parents=unique(relations.flatMap(link=>children.get(link.id)||[link.id])).filter(x=>byId.has(x));
      incoming.set(id,parents.length);
      for(const p of parents){if(!outgoing.has(p))outgoing.set(p,[]);outgoing.get(p).push(id);}
      if(filter&&!filter.has(id)&&!parents.some(x=>filter.has(x)))continue;
      if(!str(row.name)&&!filter)emit('missing','warning',[id],t('Naam ontbreekt','Missing name','Name fehlt'),id,t('Geef de taak een herkenbare naam.','Name this task.','Aufgabe benennen.'));
      if(!s){
        emit('missing','error',[id],t('Taak zonder geldige periode','Task without valid dates','Aufgabe ohne gültige Termine'),name,t('Kies een startdatum en duur.','Set a start date and duration.','Start und Dauer festlegen.'));
        continue;
      }
      const blocked=closures.find(c=>c.start<=s.end&&c.end>=s.start&&engine.dates(c.start>s.start?c.start:s.start,c.end<s.end?c.end:s.end,working).length);
      // A regular weekend inside a bar is not a booking. Positive explicit
      // day overrides and non-working boundaries are actual exceptions.
      const badDay=[s.start,s.end,...Object.keys(row.dailyHoursOverrides||{}).filter(d=>row.dailyHoursOverrides[d]>0&&d>=s.start&&d<=s.end)].find(d=>!working(d));
      if(blocked||badDay)emit('calendar','error',[id],blocked?t('Projectsluiting','Project shutdown','Projektsperre'):t('Niet-werkbare dag','Non-working day','Arbeitsfreier Tag'),name+' · '+(blocked?range(blocked):day(badDay)),t('Verplaats het werk buiten de sluiting of pas de kalender aan.','Move the task outside the closure or adjust the calendar.','Arbeiten verlegen oder Kalender anpassen.'));
      const due=iso(row.deadline||row.dueDate)||deadline;
      if(due&&s.end>due)emit('deadline','error',[id],t('Opleverdatum overschreden','Deadline exceeded','Fertigstellung überschritten'),name+' · '+day(s.end)+' > '+day(due),t('Plan terug vanaf de opleverdatum of verdeel het werk opnieuw.','Schedule backwards from the deadline or redistribute work.','Ab dem Liefertermin rückwärts planen oder Arbeit umverteilen.'));
      else if(due&&!filter&&Number(row.progress||0)<100&&row.status!=='Gereed'&&engine.dates(s.end,due,working).length<=3)possible.push({id,name,due});
      let latest='',bound;
      for(const rel of relations){
        const pred=index.get(rel.id),source=byId.get(rel.id);
        if(!pred||Math.abs(rel.lag)>2600){
          emit('order','error',[id],t('Controleer de voorganger','Check predecessor','Vorgänger prüfen'),name+' · '+(source?label(source):rel.id),next);continue;
        }
        const boundary=rel.type[0]==='F'?pred.end:pred.start;
        const aim=engine.shift(boundary,rel.lag+(rel.type==='FS'?1:0),working);
        const actual=rel.type[1]==='F'?s.end:s.start;
        const ids=[id,rel.id,...(children.get(rel.id)||[]).filter(x=>index.get(x)?.[rel.type[0]==='F'?'end':'start']===boundary)];
        if(actual<aim)emit('order','error',ids,t('Onlogische volgorde','Out of sequence','Falsche Reihenfolge'),label(source)+' → '+name+' · '+day(actual)+' < '+day(aim),t('Plan opnieuw met alle opvolgers.','Reschedule with successors.','Mit allen Nachfolgern neu planen.'));
        if(!filter){
          const first=rel.type[1]==='S'?aim:engine.shift(aim,1-Math.max(1,engine.dates(s.start,s.end,working).length),working);
          if(first>latest){latest=first;bound={id:rel.id,name:label(source)};}
        }
      }
      if(!filter&&bound&&s.start>latest&&row.progress!==100&&row.status!=='Gereed'&&!row.locked){
        const gap=engine.dates(latest,s.start,d=>working(d)&&!closures.some(c=>c.start<=d&&c.end>=d)).length-1;
        if(gap>0)emit('gap','info',[id,bound.id],t('Mogelijke stilstand','Possible idle time','Möglicher Leerlauf'),bound.name+' → '+name+' · '+gap+' '+t('werkdagen','working days','Arbeitstage'),t('Controleer de tussenruimte. Vervroeg de taak of leg de gewenste buffer vast.','Check the gap. Start earlier or set the required buffer.','Lücke prüfen. Aufgabe vorziehen oder Puffer festlegen.'));
      }
    }
    if(possible.length)emit('deadline','warning',possible.map(x=>x.id),t('Weinig ruimte tot oplevering','Little time before delivery','Wenig Zeit bis zur Übergabe'),possible.slice(0,4).map(x=>x.name+' · '+day(x.due)).join(', '),t('Er zijn maximaal twee werkdagen over. Controleer de laatste taken.','At most two working days remain. Check the final tasks.','Höchstens zwei Arbeitstage übrig. Letzte Aufgaben prüfen.'));
    const ready=[...incoming.keys()].filter(id=>!incoming.get(id));
    for(const id of ready)for(const child of outgoing.get(id)||[]){incoming.set(child,incoming.get(child)-1);if(!incoming.get(child))ready.push(child);}
    const cycle=[...incoming.keys()].filter(id=>incoming.get(id)>0);
    if(cycle.length)emit('order','error',cycle,t('Cirkel in de planning','Dependency cycle','Zyklische Verknüpfung'),cycle.slice(0,4).map(id=>label(byId.get(id))).join(', '),t('Verwijder de terugkoppeling bij de voorgangers.','Remove the circular link.','Zyklische Verknüpfung entfernen.'));
  }

  const overlap=(a,b)=>a.start<b.end&&a.end>b.start;
  function covers(supply,slot,employee){
    if(supply.nonWorking||supply.hours===0)return false;
    if(!slot.start)return true;
    if(list(supply.blocked).some(span=>overlap(span,slot)))return false;
    if(!supply.known&&!supply.hasRosterLimits)return true;
    let start=slot.start;
    const intervals=employee?[...list(supply.intervals),...list(supply.breaks)]:list(supply.reservationIntervals);
    for(const span of intervals.slice().sort((a,b)=>a.start.localeCompare(b.start)))if(span.start<=start&&span.end>start)start=span.end;
    return start>=slot.end;
  }
  function conflict(r,all,own,supply){
    const employee=r.type==='employee',limit=employee?1:r.quantity;
    if(inactive(r)||own.some(b=>!covers(supply,b,employee)))return 'availability';
    // Half-open clock intervals allow a handover at an identical boundary.
    const timed=all.filter(b=>b.start),loose=all.filter(b=>!b.start);
    const local=new Set(own),events=timed.flatMap(b=>[
      {time:b.start,quantity:b.qty,own:local.has(b)?1:0},
      {time:b.end,quantity:-b.qty,own:local.has(b)?-1:0}
    ]).sort((a,b)=>a.time.localeCompare(b.time)||a.quantity-b.quantity);
    let active=0,localActive=0,peak=0,localPeak=0;
    for(const event of events){
      active+=event.quantity;localActive+=event.own;
      peak=Math.max(peak,active);if(localActive>0)localPeak=Math.max(localPeak,active);
    }
    const hours=all.reduce((sum,b)=>sum+(b.h||0),0);
    if(limit!=null&&localPeak>limit)return 'booking';
    if(employee&&supply.hours!=null&&hours>supply.hours+.005)return all.length>1?'booking':'capacity';
    const uncertainPeak=loose.some(b=>local.has(b))?peak:localPeak;
    if(loose.length&&all.length>1&&(limit==null||uncertainPeak+loose.reduce((n,b)=>n+b.qty,0)>limit))return 'possible';
    return '';
  }
  function workload(ctx,model,grants,emit,fmt,filter){
    const ref=reference(ctx,grants),own=shifted(ctx,ref,model,filter)||proposed(ctx,ref,model),{t}=ctx,{day,n}=fmt;
    const relevant=ids=>!filter||ids.some(x=>filter.has(x));
    const problem=t('Controleer de tijden op het planbord of kies een andere datum.','Check times on the board or choose another date.','Zeiten auf der Plantafel prüfen oder Termin ändern.');
    for(const a of ref.own){
      const id=str(a.ganttTaskId||a.sourceTaskId||a.id),s=model.sched?.[id];
      if(!iso(a.date)||!relevant([id]))continue;
      const blocked=!ctx.working(a.date)||list(model.meta?.constructionClosures).some(c=>c.start<=a.date&&c.end>=a.date);
      if(blocked)emit('calendar','error',[id],t('Boeking tijdens sluiting','Booking during closure','Buchung während Sperrzeit'),label(a)+' · '+day(a.date),problem);
      else if(valid(s)&&(a.date<s.start||a.date>s.end))emit('calendar','warning',[id],t('Boeking buiten taakperiode','Booking outside task dates','Buchung außerhalb der Aufgabe'),label(a)+' · '+day(a.date),problem);
    }
    for(const [key,bookings] of own.book){
      const ids=unique(bookings.map(x=>x.id));
      if(!relevant(ids))continue;
      const {rid,d}=bookings[0],r=ref.byId.get(rid),supply=ref.availability(r,d);
      const all=bookings.concat(ref.outside.book.get(key)||[]);
      const type=conflict(r,all,bookings,supply);
      if(!type)continue;
      const employee=r.type==='employee';
      const title=type==='availability'?t('Niet beschikbaar','Unavailable','Nicht verfügbar'):
        type==='capacity'?t('Te weinig uren','Insufficient hours','Zu wenig Stunden'):
        type==='possible'?t('Mogelijke dubbele inzet','Potential double booking','Mögliche Doppelbelegung'):
        t('Dubbele inzet','Double booking','Doppelbelegung');
      const detail=unique(all.map(b=>b.title)).slice(0,3).join(' · ');
      const hint=type==='possible'?problem:employee?t('Kies een beschikbare medewerker of verplaats de taak.','Choose an available employee or move the task.','Verfügbare Person wählen oder Aufgabe verlegen.'):
        t('Reserveer een ander middel of kies een vrije datum.','Reserve other equipment or choose a free date.','Anderes Gerät oder freien Termin wählen.');
      emit(type==='possible'?'booking':type,type==='possible'?'warning':'error',ids,title+' · '+r.name,day(d)+' · '+detail,hint,rid);
    }
    if(!filter)for(const row of model.rows.filter(task)){
      if(row.resourceId&&inactive(ref.lookup(row.resourceId)))emit('unverified','info',[str(row.id)],t('Inzet niet verifieerbaar','Unverified booking','Einsatz nicht prüfbar'),label(row)+' · '+row.resourceId,t('Kies een actief middel of een medewerker uit de lijst.','Select active equipment or staff from the list.','Aktives Gerät oder Personal aus der Liste auswählen.'));
    }
    if(!grants.capacity)return;
    const unknown=new Map();
    for(const [key,cell] of own.demand){
      const ids=[...cell.ids];
      if(!relevant(ids))continue;
      const supply=ref.supply(cell.dept,cell.d),name=ref.departments.list.find(x=>x.id===cell.dept)?.label||cell.dept;
      if(supply===null){
        if(!filter){if(!unknown.has(name))unknown.set(name,new Set());for(const id of ids)unknown.get(name).add(id);}
        continue;
      }
      const hours=cell.total+(ref.outside.demand.get(key)?.total||0);
      if(hours>supply+.005)emit('capacity','error',ids,t('Capaciteitstekort','Capacity shortage','Kapazitätsengpass')+' · '+name,day(cell.d)+' · '+n(hours)+' / '+n(supply)+' h · −'+n(hours-supply)+' h',t('Verdeel uren over meer werkdagen of plan extra capaciteit.','Spread hours over more working days or add capacity.','Stunden auf mehr Arbeitstage verteilen oder Kapazität erhöhen.'),cell.dept);
    }
    for(const [name,ids] of unknown)emit('unverified','info',[...ids],t('Capaciteit onbekend','Capacity unknown','Kapazität unbekannt'),name,t('Vul de afdelingsbezetting en werkroosters aan.','Complete the staffing and work calendars.','Besetzung und Arbeitskalender ergänzen.'));
  }
  function analyze(ctx,model=ctx.model,movedIds){
    const grants=access(ctx);
    if(!grants.allowed||!model)return [];
    const filter=movedIds?new Set([...movedIds].map(String)):null;
    const issues=[],seen=new Set(),fmt=format(ctx);
    function emit(kind,severity,ids,title,detail,suggestion,group){
      ids=unique(ids);
      if(filter&&(severity==='info'||!ids.some(id=>filter.has(id))))return;
      // Show the first occurrence of a repeated issue to avoid hundreds of
      // identical notifications for a long job. Include the affected task IDs.
      if(group){
        const key=JSON.stringify([kind,severity,group,ids,title]);
        if(seen.has(key))return;
        seen.add(key);
      }
      issues.push({kind,severity,ids,title,detail,suggestion});
    }
    try{
      structure(ctx,model,emit,fmt,filter);
      if(grants.resources)workload(ctx,model,grants,emit,fmt,filter);
    }catch(error){
      emit('unverified','warning',filter?[...filter]:[],ctx.t('Controle onvolledig','Incomplete check','Prüfung unvollständig'),ctx.t('Controleer de planning en de kalender.','Review schedule and calendars.','Planung und Kalender prüfen.'),ctx.t('Controleer inzet handmatig.','Check bookings manually.','Einsätze manuell prüfen.'));
    }
    const order={error:0,warning:1,info:2};
    return issues.sort((a,b)=>order[a.severity]-order[b.severity]);
  }
  function candidates(ctx,id){
    const grants=access(ctx), {model,pid}=ctx;
    const row=model.rows.find(r=>str(r.id)===id);
    if(!grants.resources||!row||!task(row)||row.unscheduled||!valid(model.sched[id]))return [];
    const ref=reference(ctx,grants),own=proposed(ctx,ref,model),days=own.dates.get(id);
    if(!days?.size||[...days.keys()].some(d=>!ctx.working(d)||list(model.meta?.constructionClosures).some(c=>d>=c.start&&d<=c.end)))return [];
    const required=list(row.requiredSkills).map(lower),certificates=list(row.requirements).filter(q=>q.type==='certificate');
    const current=links(row,ref),dept=ref.departments.canonical(row.department||row.departmentId||row.dept),people=[];
    for(const employee of ref.employees){
      if(current.has(employee.id))continue;
      const skills=(Array.isArray(employee.skills)?employee.skills:str(employee.skills).split(/[,;]+/)).map(lower);
      if(required.some(skill=>!skills.includes(skill)))continue;
      if(certificates.some(c=>dayModel().missingCertificate({employeeIds:[employee.id],date:model.sched[id].end},c.label||c.name,ref.byId).length))continue;
      let spare=Infinity,free=true,unknownWork=false;
      for(const [d,requiredHours] of days){
        const supply=ref.availability(employee,d),k=cell(employee.id,d);
        const others=[...(own.book.get(k)||[]),...(ref.outside.book.get(k)||[])];
        const timed=row.startTime&&row.endTime&&row.startTime<row.endTime;
        const slot=timed?{start:row.startTime,end:row.endTime}:{start:'',end:''};
        const need=timed?dayModel().productiveHours(ref.st,{...row,date:d},employee):requiredHours;
        const left=supply.hours-others.reduce((sum,b)=>sum+b.h,0);
        if(!covers(supply,slot,true)||supply.hours==null||left<=0||left+.005<need||
          (timed&&!supply.known)||others.some(b=>!b.h||(timed&&(!b.start||overlap(b,slot))))){
          free=false;break;
        }
        if(!need){unknownWork=true;if(others.length){free=false;break;}}
        spare=Math.min(spare,left);
      }
      if(free)people.push({id:employee.id,name:employee.name,department:employee.departmentId,
        match:!!dept&&dept===ref.departments.canonical(employee.departmentId),free:round(spare),unknownWork,
        canAssign:grants.edit&&!row.locked&&!model._readOnly&&row.status!=='Gereed'&&!(Number(row.progress)>=100)&&
          !own.blocks.has(id)&&!list(row.teamSnapshots).length&&!list(row.teamIds).length&&
          list(row.employeeIds).length<=1&&!(Number(row.requiredPeople)>1)});
    }
    return people.sort((a,b)=>Number(b.match)-Number(a.match)||b.free-a.free||str(a.name).localeCompare(str(b.name)));
  }
  function personal(ctx,employeeId){
    const grants=access(ctx);
    if(!grants.resources)return [];
    const ref=reference(ctx,grants),employee=ref.employees.find(x=>x.id===employeeId);
    if(!employee)return [];
    const own=proposed(ctx,ref,ctx.model),result=[];
    for(const pool of [own,ref.outside])for(const [k,items] of pool.book){
      if(items[0]?.rid!==employeeId)continue;
      const supply=ref.availability(employee,items[0].d),both=(own.book.get(k)||[]).concat(ref.outside.book.get(k)||[]);
      const issue=conflict(employee,both,items,supply);
      for(const b of items){
        const project=ctx.state.projects?.byId?.[b.pid];
        result.push({...b,issue,project:project?[project.nr||project.number,label(project)].filter(Boolean).join(' · '):b.pid});
      }
    }
    return result.sort((a,b)=>a.d.localeCompare(b.d)||a.start.localeCompare(b.start)||a.title.localeCompare(b.title));
  }
  function show(ctx,id){
    if(ctx.focus&&id){ctx.close();ctx.focus(id);}
  }
  function checkView(ctx,grants){
    const {t,esc:e}=ctx,issues=analyze(ctx),rows=new Map(ctx.model.rows.map(r=>[str(r.id),r]));
    const title=t('Controleer planning','Check schedule','Planung prüfen');
    const types={error:t('Conflicten','Conflicts','Konflikte'),warning:t('Waarschuwingen','Warnings','Warnungen'),info:t('Aandachtspunten','Notes','Hinweise')};
    const counts=Object.entries(types).map(([id,name])=>{
      const n=issues.filter(x=>x.severity===id).length;
      return '<option value="'+id+'">'+name+' ('+n+')</option>';
    }).join('');
    const limited=!grants.resources?t('Alleen taken en datums zichtbaar.','Only tasks and dates are visible.','Nur Aufgaben und Termine sichtbar.'):
      !grants.capacity||!grants.board?t('Beperkte controle door toegangsrechten.','Some checks are limited by your access.','Prüfung durch Zugriffsrechte eingeschränkt.'):
      t('Controle van dit project met de beschikbare roosters en boekingen. Bij herhaling staat de eerste melding in beeld.','Check for this project using available calendars and bookings. Repeated issues show their first occurrence.','Prüfung mit verfügbaren Kalendern und Buchungen. Wiederholte Meldungen erscheinen nur einmal.');
    const filter='<div class="r17-fields"><label>'+t('Meldingen','Findings','Meldungen')+'<select data-severity><option value="">'+t('Alles','All','Alle')+' ('+issues.length+')</option>'+counts+'</select></label>'+
      '<label>'+t('Zoeken','Search','Suchen')+'<input type="search" data-find></label></div>';
    const el=ctx.dialog(title,'<p class="r17-muted">'+limited+'</p>'+(issues.length?filter:'')+'<div class="r17-list" data-results aria-live="polite"></div>');
    const out=el.querySelector('[data-results]'),severity=el.querySelector('[data-severity]'),search=el.querySelector('[data-find]');
    let limit=60;
    function draw(){
      const query=lower(search?.value),kind=severity?.value;
      const matches=issues.filter(x=>(!kind||x.severity===kind)&&(!query||lower([x.title,x.detail,x.suggestion,...x.ids.map(id=>rows.get(id)?.name)].join(' ')).includes(query)));
      const cards=matches.slice(0,limit).map((item,i)=>{
        const id=item.ids.find(id=>rows.has(id)),r=rows.get(id);
        const color=({error:'#b42318',warning:'#9a5305',info:'#195d97'})[item.severity];
        const action=ctx.focus&&id?'<button type="button" data-focus="'+i+'">'+t('Taak tonen','Show task','Aufgabe anzeigen')+'</button>':'';
        const people=grants.resources&&r&&task(r)&&['capacity','booking','availability','unverified'].includes(item.kind)?'<button type="button" data-people="'+i+'">'+t('Beschikbare medewerkers','Available staff','Verfügbare Mitarbeiter')+'</button>':'';
        return '<article class="r17-card" style="border-left:4px solid '+color+';overflow-wrap:anywhere" data-issue="'+item.kind+'"><strong style="color:'+color+'">'+e(item.title)+'</strong><p>'+e(item.detail)+'</p><p class="r17-muted">'+e(item.suggestion)+'</p>'+action+' '+people+'</article>';
      });
      if(!cards.length)cards.push('<p class="r17-card">'+(issues.length?t('Geen zoekresultaten.','No results.','Keine Ergebnisse.'):t('Geen knelpunten gevonden in de gecontroleerde gegevens.','No issues found in the data checked.','Keine Auffälligkeiten in den geprüften Daten.'))+'</p>');
      if(matches.length>limit)cards.push('<button type="button" data-more>'+t('Meer tonen','Show more','Mehr anzeigen')+'</button>');
      out.innerHTML=cards.join('');
      out.onclick=ev=>{
        const b=ev.target.closest('button');
        if(!b)return;
        if(b.hasAttribute('data-more')){limit+=60;draw();return;}
        const item=matches[Number(b.dataset.focus??b.dataset.people)],id=item?.ids.find(id=>rows.has(id));
        if(!id)return;
        if(b.hasAttribute('data-focus'))show(ctx,id);
        else{ctx.close();open({...ctx,ids:[id]},'people');}
      };
    }
    if(severity)severity.onchange=search.oninput=()=>{limit=60;draw();};
    draw();return el;
  }
  function peopleView(ctx,grants){
    const {t,esc:e}=ctx,fmt=format(ctx),ref=reference(ctx,grants);
    const tasks=ctx.model.rows.filter(r=>task(r)&&valid(ctx.model.sched?.[r.id])&&!r.unscheduled);
    const options=tasks.map(row=>'<option value="'+e(row.id)+'">'+e(label(row))+'</option>').join('');
    const title=t('Beschikbare medewerkers','Available employees','Verfügbare Mitarbeiter');
    const el=ctx.dialog(title,(tasks.length?'<div class="r17-fields"><label>'+t('Taak','Task','Aufgabe')+'<select data-job>'+options+'</select></label></div>':'')+'<div data-people aria-live="polite"></div>');
    const select=el.querySelector('[data-job]'),out=el.querySelector('[data-people]');
    if(!select){out.textContent=t('Plan eerst een taak met datums.','Schedule a task with dates first.','Zunächst Aufgabe mit Terminen planen.');return el;}
    const choice=tasks.find(r=>ctx.ids?.includes(str(r.id)));
    if(choice)select.value=choice.id;
    function draw(){
      const id=select.value,row=tasks.find(r=>str(r.id)===id),people=candidates(ctx,id);
      const current=ref.lookup(row.resourceId),names=unique([...links(row,ref).keys()].map(key=>ref.byId.get(key)?.name||key).concat(!current?str(row.resourceId):''));
      const explanation=t('Vrije uren vóór deze taak, op de krapste werkdag. Eigen afdeling eerst.','Free hours before this task on the tightest day. Same department first.','Freie Stunden vor dieser Aufgabe am knappsten Tag. Eigene Abteilung zuerst.');
      const notes=[fmt.range(ctx.model.sched[id])+' · '+t('Huidige inzet','Current assignment','Aktueller Einsatz')+' · '+(names.join(', ')||'—'),explanation];
      if(!grants.board)notes.push(t('Het planbord kon niet worden gecontroleerd.','Board bookings could not be checked.','Plantafel konnte nicht geprüft werden.'));
      if(!people.length)notes.push(t('Geen bevestigde beschikbaarheid voor de hele periode. Controleer uren, roosters en vaardigheden.','No confirmed availability for the entire period. Check hours, calendars and skills.','Keine bestätigte Verfügbarkeit für den gesamten Zeitraum. Stunden, Kalender und Fähigkeiten prüfen.'));
      else if(!people[0].canAssign)notes.push(t('Alleen advies. Controleer rechten, blokkeringen, ploegen en boekingen op het planbord.','Advice only. Check permissions, locks, teams and board bookings.','Nur Vorschläge. Rechte, Sperren, Teams und Buchungen prüfen.'));
      if(people[0]?.unknownWork)notes.push(t('Taakuren ontbreken op een of meer dagen. Controleer de benodigde uren.','Some task days have no hours. Check the effort required.','An einzelnen Tagen fehlen Aufgabenstunden. Aufwand prüfen.'));
      const replacing=!!row.resourceId&&(!current||current.type==='employee')||list(row.employeeIds).length>0;
      const action=replacing?t('Medewerker vervangen','Replace employee','Mitarbeiter ersetzen'):t('Toewijzen','Assign','Zuweisen');
      out.innerHTML=notes.map(s=>'<p class="r17-muted">'+e(s)+'</p>').join('')+'<div class="r17-list">'+people.map((p,i)=>
        '<article class="r17-card" style="overflow-wrap:anywhere"><strong>'+e(p.name)+' · '+e(p.id)+'</strong><p class="r17-muted">'+e(p.department||'—')+' · '+fmt.n(p.free)+' h</p>'+
        (p.canAssign?'<button type="button" class="r17-primary" data-assign="'+i+'">'+action+'</button>':'')+'</article>').join('')+'</div><p role="alert" class="r17-error"></p>';
      out.onclick=ev=>{
        const button=ev.target.closest('[data-assign]');
        if(!button)return;
        const p=people[Number(button.dataset.assign)],error=out.querySelector('[role=alert]');
        const fresh={...ctx,state:ctx.CWS?.getState?.()||ctx.state};
        if(!p?.canAssign||ctx.valid?.()===false||!access(fresh).edit||!candidates(fresh,id).some(x=>x.id===p.id&&x.canAssign)){
          error.textContent=t('Heropen de actuele planning.','Reopen the current schedule.','Aktuelle Planung neu öffnen.');return;
        }
        const updated={...row,resourceId:p.id};
        // Imported explicit staff arrays have priority on the board. Preserve
        // existing equipment bookings when placing a person in Resource.
        if(Array.isArray(row.employeeIds))updated.employeeIds=[p.id];
        if(current&&current.type!=='employee'&&!Array.isArray(row.resourceBookings))updated.resourceBookings=[{resourceId:current.id,quantity:1}];
        const result=ctx.save({...ctx.model,rows:ctx.model.rows.map(r=>r===row?updated:r)},t('Medewerker toegewezen','Employee assigned','Mitarbeiter zugewiesen'));
        if(result?.ok===false)error.textContent=result.errors?.[0]||t('Toewijzen mislukt.','Assignment failed.','Zuweisung fehlgeschlagen.');
      };
    }
    select.onchange=draw;draw();return el;
  }
  function personalView(ctx,grants){
    const {t,esc:e}=ctx,fmt=format(ctx),ref=reference(ctx,grants);
    const people=ref.employees.slice().sort((a,b)=>str(a.name).localeCompare(str(b.name)));
    const me=lower(ctx.CWS?.getCurrentUser?.()?.email);
    const selected=ctx.model.rows.find(r=>ctx.ids?.includes(str(r.id)));
    const preferred=people.find(r=>selected&&links(selected,ref).has(r.id))||people.find(r=>me&&lower(r.email)===me);
    const options=people.map(r=>'<option value="'+e(r.id)+'">'+e(r.name)+' · '+e(r.id)+'</option>').join('');
    const title=t('Persoonlijke planning','Personal schedule','Persönliche Planung');
    if(!people.length)return ctx.dialog(title,'<p>'+t('Geen actieve medewerkers.','No active employees.','Keine aktiven Mitarbeiter.')+'</p>');
    const fields='<div class="r17-fields"><label>'+t('Medewerker','Employee','Mitarbeiter')+'<select data-person>'+options+'</select></label>'+
      '<label>'+t('Project','Project','Projekt')+'<select data-scope><option value="">'+t('Alle toegankelijke projecten','All accessible projects','Alle zugänglichen Projekte')+'</option><option value="own">'+t('Dit project','This project','Dieses Projekt')+'</option></select></label>'+
      '<label>'+t('Van','From','Von')+'<input type="date" data-from></label><label>'+t('Tot en met','Through','Bis einschließlich')+'<input type="date" data-to></label></div>';
    const el=ctx.dialog(title,fields+'<div data-agenda aria-live="polite"></div>'),q=s=>el.querySelector(s),out=q('[data-agenda]');
    if(preferred)q('[data-person]').value=preferred.id;
    let limit=90;
    function draw(){
      const from=q('[data-from]').value,to=q('[data-to]').value;
      if(from&&to&&to<from){out.textContent=t('Controleer de periode.','Check the date range.','Zeitraum prüfen.');return;}
      const rows=personal(ctx,q('[data-person]').value).filter(b=>(!q('[data-scope]').value||b.pid===ctx.pid)&&(!from||b.d>=from)&&(!to||b.d<=to));
      const known=rows.reduce((sum,b)=>sum+(b.h||0),0);
      const summary=rows.length+' '+t('boekingen','bookings','Buchungen')+' · '+fmt.n(known)+' h'+(rows.some(b=>!b.h)?' + '+t('onbekende uren','unknown hours','unbekannte Stunden'):'');
      const cards=['<p class="r17-muted">'+summary+'</p>'];
      if(!grants.board)cards.push('<p class="r17-muted">'+t('Alleen Gantt-taken.','Gantt tasks only.','Nur Gantt-Aufgaben.')+'</p>');
      let previous='';
      rows.slice(0,limit).forEach((b,i)=>{
        if(b.d!==previous){cards.push('<strong>'+fmt.day(b.d)+'</strong>');previous=b.d;}
        const details=[b.start&&b.start+'–'+b.end,b.h?fmt.n(b.h)+' h':t('Uren onbekend','Hours unknown','Stunden unbekannt'),b.project].filter(Boolean).join(' · ');
        const action=ctx.focus&&b.pid===ctx.pid&&ctx.model.rows.some(r=>str(r.id)===b.id)?'<button type="button" data-open="'+i+'">'+t('Taak tonen','Show task','Aufgabe anzeigen')+'</button>':'';
        cards.push('<article class="r17-card" style="overflow-wrap:anywhere"><strong>'+e(b.title)+'</strong><p class="r17-muted">'+e(details)+'</p>'+
          (b.issue?'<p class="r17-error">'+t('Controleer inzet en beschikbaarheid','Check bookings and availability','Einsatz und Verfügbarkeit prüfen')+'</p>':'')+action+'</article>');
      });
      if(rows.length>limit)cards.push('<button type="button" data-more>'+t('Meer tonen','Show more','Mehr anzeigen')+'</button>');
      out.innerHTML='<div class="r17-list">'+cards.join('')+'</div>';
      out.onclick=ev=>{
        if(ev.target.closest('[data-more]')){limit+=90;draw();return;}
        const button=ev.target.closest('[data-open]');if(button)show(ctx,rows[Number(button.dataset.open)]?.id);
      };
    }
    el.querySelectorAll('input,select').forEach(input=>input.onchange=()=>{limit=90;draw();});
    draw();return el;
  }
  function open(ctx,mode='check'){
    const grants=access(ctx);
    if(!grants.allowed||(mode!=='check'&&!grants.resources)){
      ctx.toast(ctx.t('Geen toegang tot deze weergave.','You cannot access this view.','Keine Berechtigung für diese Ansicht.'),'warn');return;
    }
    if(mode==='people')return peopleView(ctx,grants);
    if(mode==='personal')return personalView(ctx,grants);
    return checkView(ctx,grants);
  }
  root.CWSAssistant17=Object.freeze({analyze,open,candidates,personal,access});
})(typeof window==='undefined'?globalThis:window);
