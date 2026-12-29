// The caller supplies the active CWS work calendar and a detached Gantt model.
// No state, geometry, task selections or source files are persisted here.
const fail=message=>{throw new Error(message);};
const nl=message=>message;
const completed=row=>Number(row.progress)>=100||/^(gereed|done|completed|fertig)$/i.test(row.status||'');
const jobKey=(pid,id)=>JSON.stringify([String(pid),String(id)]);
const isPositive=value=>Number.isFinite(Number(value))&&Number(value)>0;

export function bookedTasks(state,pid){
  const ids=new Set();
  for(const a of state.planningAssignments||[]){
    if(a.status==='geannuleerd')continue;
    if(String(a.projectId)===String(pid)&&a.ganttTaskId)ids.add(String(a.ganttTaskId));
    if(String(a.sourceProjectId||a.projectId)===String(pid)&&a.sourceTaskId)ids.add(String(a.sourceTaskId));
  }
  return ids;
}

export function protectedTask(row,booked){
  return !!(row.milestone||row.locked||row.datesLocked||row.progress>0||row.actualHours>0||completed(row)||row.actualStart||
    /^(in uitvoering|gestart|bezig|in progress|started|begonnen)$/i.test(row.status||'')||
    booked.has(String(row.id))||Object.keys(row.dailyHoursOverrides||{}).length);
}

export function historyFor(state){
  const actual=new Map(),history=[];
  for(const a of state.planningAssignments||[]){
    if(a.status==='geannuleerd'||a.demandMode==='reservation')continue;
    const id=a.sourceTaskId||a.ganttTaskId;
    if(!id)continue;
    const key=jobKey(a.sourceProjectId||a.projectId,id);
    const prev=actual.get(key)??0;
    // Do not infer productivity from a partially booked job.
    actual.set(key,!isPositive(a.actualHours)?NaN:prev+Number(a.actualHours));
  }
  for(const [pid,model] of Object.entries(state.ganttV2?.byProject||{})){
    for(const row of model?.rows||[]){
      if(!row.bimMeta?.normKey||!completed(row)||row.milestone||row.type==='summary')continue;
      const hours=row.actualHours??actual.get(jobKey(pid,row.id));
      if(isPositive(hours))history.push({meta:{...row.bimMeta},actualHours:Number(hours)});
    }
  }
  return history;
}

export function checkedRates(sector,rates,t=nl){
  const invalid=()=>fail(t('Controleer de sector en normen.','Check sector and rates.','Branche und Richtwerte prüfen.'));
  if(!['steel','housing','utility','concrete','timber','mep'].includes(sector)||!rates||typeof rates!=='object'||Array.isArray(rates))invalid();
  const entries=Object.entries(rates);
  if(entries.length>250)invalid();
  return Object.fromEntries(entries.map(([key,value])=>{
    if(!/^[a-zA-Z0-9][a-zA-Z0-9_.:-]{0,99}$/.test(key)||Object.hasOwn(Object.prototype,key)||!isPositive(value)||Number(value)>1e8)invalid();
    return [key,Number(value)];
  }));
}

// Walk the dependency graph in either direction. A company holiday always
// wins over the workweek selected for this crew. Multiple roots can overlap.
export function ranges(specs,options,working,G,t=nl,after=new Map()){
  const calendarError=()=>fail(t('Controleer de datum, werkweek en bedrijfskalender.','Check the date, workweek and company calendar.','Datum, Arbeitswoche und Betriebskalender prüfen.'));
  const linkError=()=>fail(t('Controleer ontbrekende of cyclische voorgangers.','Check for missing or circular predecessors.','Fehlende oder zyklische Vorgänger prüfen.'));
  const limit=()=>fail(t('Splits dit voorstel in kleinere fasen.','Split the proposal into smaller phases.','Vorschlag in kleinere Phasen aufteilen.'));
  const {date,direction,week}=options;
  if(!date||G.isoDate(date)!==date||!['forward','backward'].includes(direction)||!Array.isArray(week)||!week.length||week.some(n=>!Number.isInteger(n)||n<1||n>7))calendarError();
  if(!specs.length||specs.length>500)limit();
  const sign=direction==='backward'?-1:1;
  const nodes=new Map();
  let total=0;
  for(const spec of specs){
    if(!spec.key||nodes.has(spec.key)||!Array.isArray(spec.depends||[]))linkError();
    if(!Number.isInteger(spec.workdays)||spec.workdays<1||spec.workdays>2600||(total+=spec.workdays)>18000||
      !Number.isFinite(spec.hours)||spec.hours<0||spec.hours>1e6||!String(spec.name||'').trim())limit();
    const lower=after.get(spec.key);
    nodes.set(spec.key,{spec,incoming:0,outgoing:[],anchor:sign>0&&lower>date?lower:date});
  }
  for(const node of nodes.values()){
    for(const key of new Set(node.spec.depends||[])){
      const parent=nodes.get(key);
      if(!parent)linkError();
      const [source,target]=sign>0?[parent,node]:[node,parent];
      source.outgoing.push(target);target.incoming++;
    }
  }
  const queue=Array.from(nodes.values()).filter(n=>!n.incoming),companyDays=new Map();
  const companyWorks=day=>{
    if(!companyDays.has(day))companyDays.set(day,working(day));
    return companyDays.get(day);
  };
  const crewWorks=day=>week.includes(new Date(day+'T00:00:00Z').getUTCDay()||7);
  for(const node of queue){
    let day=node.anchor;
    const crew=[],business=[];
    for(let i=0;crew.length<node.spec.workdays;i++,day=G.add(day,sign)){
      if(i>3660||!G.isoDate(day)||Math.abs(Date.parse(day)-Date.parse(date))>7300*86400000)calendarError();
      if(!companyWorks(day))continue;
      if(crewWorks(day))crew.push(day);
      if(crew.length)business.push(day);
    }
    if(sign<0){crew.reverse();business.reverse();}
    const start=crew[0],end=crew.at(-1);
    node.range={start,end,crew,business};
    const boundary=G.add(sign>0?end:start,sign);
    for(const target of node.outgoing){
      if(sign>0?boundary>target.anchor:boundary<target.anchor)target.anchor=boundary;
      if(!--target.incoming)queue.push(target);
    }
  }
  if(queue.length!==nodes.size)linkError();
  return specs.map(spec=>nodes.get(spec.key).range);
}

function customWeek(crew,business,hours){
  if(crew.length===business.length)return;
  // CWS daily overrides replace (rather than redistribute) hours. Specify
  // the entire span so that excluding a weekday never loses planned hours.
  const scheduled=new Set(crew);
  const out={};
  let used=0;
  for(const day of business){
    const value=scheduled.has(day)?day===crew.at(-1)?hours-used:Math.floor(hours/crew.length*1e6)/1e6:0;
    out[day]=Math.max(0,Math.round(value*1e6)/1e6);used+=out[day];
  }
  return out;
}

export function createPlan({model,specs,options,working,G,t=nl,departments,canEdit,booked=new Set()}){
  const after=new Map();
  for(const spec of specs){
    for(const id of spec.existingDepends||[]){
      const end=G.isoDate(model.sched[id]?.end);
      if(end&&end>=(after.get(spec.key)||''))after.set(spec.key,G.add(end,1));
    }
  }
  const spans=ranges(specs,options,working,G,t,after);
  const byId=new Map(model.rows.map(row=>[String(row.id),row]));
  const used=new Set([...byId.keys(),...Object.keys(model.sched)]);
  const targets=new Set(),ids=new Map(),validDepartments=new Set(departments.map(d=>String(d.id)));
  const reject=label=>fail(t('Controleer de taak, afdeling en bewerkrechten.','Check task, department and editing permissions.','Aufgabe, Abteilung und Bearbeitungsrechte prüfen.')+' '+label);
  const updates=new Map();
  let number=1;
  for(const spec of specs){
    let id=String(spec.taskId||'');
    if(id){
      const row=byId.get(id);
      if(targets.has(id)||!row||row.milestone||row.type!=='task'||row.locked||row.datesLocked||!canEdit(row.department))reject(spec.name);
      if(protectedTask(row,booked))
        fail(t('Taak heeft voortgang, boekingen of dagcorrecties.','Task has progress, bookings or daily adjustments.','Aufgabe mit Fortschritt, Buchungen oder Tageskorrekturen.')+' '+row.name);
      updates.set(id,row);
    }else{
      do{id='BIM-'+number++;}while(used.has(id));
      used.add(id);
    }
    targets.add(id);ids.set(spec.key,id);
  }
  const result=specs.map((spec,i)=>{
    const id=ids.get(spec.key),old=updates.get(id);
    const department=String(spec.department||old?.department||departments[0]?.id||'');
    if((department&&!validDepartments.has(department))||!canEdit(department))reject(spec.name);
    const {start,end,business,crew}=spans[i];
    const warnings=[];
    if(!department)warnings.push(t('Kies een afdeling.','Select a department.','Abteilung auswählen.'));
    if(crew.length<business.length)warnings.push(t('Afwijkende werkweek met daguren.','Custom workweek with daily hours.','Abweichende Arbeitswoche mit Tagesstunden.'));
    const deps=(spec.depends||[]).map(key=>ids.get(key));
    for(const dep of spec.existingDepends||[]){
      if(!byId.has(String(dep))||id===String(dep))reject(spec.name);
      deps.push(String(dep));
    }
    // Preserve links to manually scheduled work. Replace only links that this
    // assistant created, and only when both tasks are part of this proposal.
    const manual=G.parse(old?.predecessor).filter(rel=>!targets.has(rel.id)||!old?.bimPredecessors?.includes?.(G.encode([rel])));
    const generated=deps.filter(ref=>!manual.some(edge=>edge.id===ref)).map(ref=>({id:ref,type:'FS',lag:0}));
    const predecessor=G.encode([...manual,...generated]);
    const meta=JSON.parse(JSON.stringify(spec.meta||{}));
    if(JSON.stringify(meta).length>6000)reject(spec.name);
    const row=old||{id,type:'task',level:0,parent:'',resourceId:'',progress:0,locked:false,
      colorKey:({engineering:'c3',production:'c2',coating:'c4',transport:'c5',inspection:'c6'})[spec.stage]||'c1'};
    const hours=Math.round(spec.hours*1e6)/1e6;
    Object.assign(row,{name:String(spec.name).trim().slice(0,180),department,predecessor,
      hoursMode:'manual',hoursSource:'manual',manualHours:hours,hours,duration:business.length,
      unscheduled:false,why:old?.why||String(spec.note||'').slice(0,1200),bimMeta:meta,
      bimPredecessors:generated.map(edge=>G.encode([edge]))});
    const overrides=customWeek(crew,business,hours);
    if(overrides)row.dailyHoursOverrides=overrides;
    const schedule={...model.sched[id],start,end,workdays:business.length,explicitRange:true};
    if(!old)model.rows.push(row);
    model.sched[id]=schedule;
    return {...row,...schedule,key:spec.key,warnings,crewDays:crew.length};
  });
  if(updates.size||specs.some(s=>s.existingDepends?.length)){
    const plan=G.rescheduleSuccessors(model,[...targets],working);
    if(!plan.ok||plan.moved.size||plan.warnings.length)
      fail(plan.errors?.[0]||t('De nieuwe datums botsen met bestaande taken. Controleer de voorgangers.','Dates conflict with existing tasks. Check predecessors.','Terminkonflikt mit vorhandenen Aufgaben. Vorgänger prüfen.')+' '+(plan.name||plan.warnings?.[0]?.name||''));
  }
  return result;
}

export function checkCapacity(rows,demand,available,days,t=nl){
  const totals=new Map(),cache=new Map();
  for(const {date,dept,hours} of demand){
    const key=date+'|'+dept;
    totals.set(key,(totals.get(key)||0)+Number(hours||0));
  }
  for(const row of rows){
    if(!row.department||!row.hours)continue;
    for(const day of days(row)){
      const key=day+'|'+row.department,need=totals.get(key)||0;
      if(!need||row.dailyHoursOverrides?.[day]===0)continue;
      if(!cache.has(key))cache.set(key,available(row.department,day));
      const supply=cache.get(key);
      if(need>supply+.005){
        row.warnings.push(t('Capaciteitstekort','Capacity shortage','Kapazitätsengpass')+' · '+day+' · '+Math.round(need*100)/100+' / '+supply+' h');
        break;
      }
    }
  }
}
