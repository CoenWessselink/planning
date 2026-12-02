/* Pure capacity calculations: one date/source/filter contract for matrix, WHY and output. */
(function(root){
  "use strict";
  const DAY_KEYS=["ma","di","wo","do","vr","za","zo"], PATTERN_KEYS=["mon","tue","wed","thu","fri","sat","sun"];
  const round=v=>Math.round((Number(v)||0)*100)/100;
  const norm=v=>String(v||"").trim().toLowerCase();
  const derivedStates=new WeakMap();
  function readState(st){
    // Fast startup may hydrate only canonical Gantt rows. Derive their hours lazily
    // with the store's existing allocation rule, on a private copy, never by saving.
    if(Object.keys(st.gantt?.sourcesByDay||{}).length||Object.keys(st.gantt?.hoursByDay||{}).length)return st;
    if(!Object.values(st.ganttV2?.byProject||{}).some(p=>p?.rows?.length)||typeof root.CWS?.buildSourcesByDayFromGantt!=="function")return st;
    if(derivedStates.has(st))return derivedStates.get(st);
    const copy=typeof structuredClone==="function"?structuredClone(st):JSON.parse(JSON.stringify(st));
    root.CWS.buildSourcesByDayFromGantt(copy);
    derivedStates.set(st,copy);derivedStates.set(copy,copy);return copy;
  }
  const iso=d=>d.toISOString().slice(0,10);
  const date=v=>new Date(String(v).slice(0,10)+"T00:00:00Z");
  const addDays=(v,n)=>{const d=v instanceof Date?new Date(v):date(v);d.setUTCDate(d.getUTCDate()+n);return d;};
  const weekday=v=>(date(v).getUTCDay()||7);
  function isoWeek(value){const d=value instanceof Date?new Date(value):date(value);d.setUTCDate(d.getUTCDate()+4-(d.getUTCDay()||7));return{year:d.getUTCFullYear(),week:Math.ceil((((d-Date.UTC(d.getUTCFullYear(),0,1))/86400000)+1)/7)};}
  function monday(value){const d=value instanceof Date?new Date(value):date(value);return addDays(d,1-(d.getUTCDay()||7));}
  function rangeDays(start,end){const out=[];for(let d=date(start),i=0;iso(d)<=end&&i<1100;d=addDays(d,1),i++)out.push(iso(d));return out;}
  function periods(options){
    const mode=options.mode||"week",out=[];
    if(options.start!==undefined||options.end!==undefined){
      const start=String(options.start||""),end=String(options.end||"");
      const valid=value=>/^\d{4}-\d{2}-\d{2}$/.test(value)&&Number.isFinite(date(value).getTime())&&iso(date(value))===value;
      if(!valid(start)||!valid(end)||end<start)throw new Error("Kies een geldige begin- en einddatum voor de capaciteit.");
      if((date(end)-date(start))/86400000>=1100)throw new Error("Kies een capaciteitsperiode van maximaal 1.100 dagen.");
      // A scale change only groups the selected dates: partial first/last periods
      // retain their exact bounds so demand and supply cannot silently expand.
      for(let cursor=date(start);iso(cursor)<=end;){
        const first=iso(cursor);let last,label,detail,key;
        if(mode==="day"){
          last=first;key=first;label=cursor.toLocaleDateString("nl-NL",{day:"2-digit",month:"2-digit",timeZone:"UTC"});detail=cursor.toLocaleDateString("nl-NL",{weekday:"short",timeZone:"UTC"});
        }else if(mode==="month"||mode==="year"){
          last=iso(new Date(Date.UTC(cursor.getUTCFullYear(),cursor.getUTCMonth()+1,0)));key=first.slice(0,7);label=cursor.toLocaleDateString("nl-NL",{month:"long",timeZone:"UTC"});detail=String(cursor.getUTCFullYear());
        }else{
          const mondayDate=monday(cursor),week=isoWeek(mondayDate);last=iso(addDays(mondayDate,6));key=`${week.year}-W${String(week.week).padStart(2,"0")}`;label=`W${String(week.week).padStart(2,"0")} ${week.year}`;detail=cursor.toLocaleDateString("nl-NL",{day:"2-digit",month:"2-digit",timeZone:"UTC"});
        }
        if(last>end)last=end;
        out.push({key,start:first,end:last,label,detail});cursor=addDays(last,1);
      }
      return out;
    }
    const anchor=date(options.anchor);
    if(mode==="day")for(let i=0;i<14;i++){const d=addDays(anchor,i);out.push({key:iso(d),start:iso(d),end:iso(d),label:d.toLocaleDateString("nl-NL",{day:"2-digit",month:"2-digit",timeZone:"UTC"}),detail:d.toLocaleDateString("nl-NL",{weekday:"short",timeZone:"UTC"})});}
    else if(mode==="month"||mode==="year")for(let i=0;i<(mode==="year"?12:6);i++){const d=new Date(Date.UTC(anchor.getUTCFullYear(),mode==="year"?i:anchor.getUTCMonth()+i,1)),end=new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+1,0));out.push({key:iso(d).slice(0,7),start:iso(d),end:iso(end),label:d.toLocaleDateString("nl-NL",{month:"long",timeZone:"UTC"}),detail:String(d.getUTCFullYear())});}
    else for(let i=0;i<Math.max(1,Math.min(52,Number(options.weeks)||8));i++){const d=addDays(monday(anchor),i*7),w=isoWeek(d);out.push({key:`${w.year}-W${String(w.week).padStart(2,"0")}`,start:iso(d),end:iso(addDays(d,6)),label:`W${String(w.week).padStart(2,"0")} ${w.year}`,detail:d.toLocaleDateString("nl-NL",{day:"2-digit",month:"2-digit",timeZone:"UTC"})});}
    return out;
  }
  function departments(st){
    const list=[],known=new Map(),alias=new Map();
    function add(value,label=value){const key=norm(value);if(!key)return;if(!known.has(key)){const d={id:String(value),label:String(label)};known.set(key,d);list.push(d);}return known.get(key);}
    (st.settings?.tables?.departments||[]).forEach(d=>{const name=d.name||d.dept||d.id;if(!name)return;add(name);[d.id,d.code,d.name,d.dept].filter(Boolean).forEach(k=>alias.set(norm(k),String(name)));});
    const canonical=v=>alias.get(norm(v))||String(v||"").trim();
    (st.resources?.order||Object.keys(st.resources?.byId||{})).forEach(id=>add(canonical(st.resources?.byId?.[id]?.dept)));
    (st.settings?.tables?.employees||[]).forEach(e=>add(canonical(e.dept||e.department)));
    (st.projects?.deptHours||[]).forEach(r=>add(canonical(r.deptId||r.dept||r.department)));
    [st.gantt?.sourcesByDay,st.gantt?.hoursByDay].forEach(days=>Object.values(days||{}).forEach(byDept=>Object.keys(byDept||{}).forEach(d=>add(canonical(d)))));
    (st.planningAssignments||[]).forEach(a=>add(canonical(a.departmentId||a.dept)));
    return{list,canonical};
  }
  function globalNonWorking(st,day){
    if(root.CWS?.calendar?.isNonWorkingDate)return root.CWS.calendar.isNonWorkingDate(st,day);
    const cal=st.settings?.calendar||{},legacy=st.settings?.nonWorking||{},wd=weekday(day);
    if(typeof cal.overrides?.[day]==="boolean")return cal.overrides[day];
    if(typeof legacy.overrides?.[day]==="boolean")return !legacy.overrides[day];
    const row=(st.settings?.tables?.calendar||[]).find(r=>r.date===day);
    if(row&&typeof row.isWorking==="boolean")return !row.isWorking;
    if(cal.workweek&&typeof cal.workweek[wd]==="boolean")return !cal.workweek[wd];
    if(legacy.weekPattern&&typeof legacy.weekPattern[PATTERN_KEYS[wd-1]]==="boolean")return !legacy.weekPattern[PATTERN_KEYS[wd-1]];
    return wd>5;
  }
  function employeeNonWorking(st,e,day){
    if(root.CWS?.calendar?.isEmployeeNonWorkingDate)return root.CWS.calendar.isEmployeeNonWorkingDate(st,e,day);
    if(globalNonWorking(st,day))return true;
    const personal=st.settings?.employeeWork?.[e.id]||{},wd=weekday(day);
    // Canonical employee values win; old employeeWork values remain a fallback.
    // employee.overrides stores true=nonworking; employeeWork stores true=working.
    if(typeof e.overrides?.[day]==="boolean")return e.overrides[day];
    if(typeof personal.overrides?.[day]==="boolean")return !personal.overrides[day];
    if(e.workweek&&typeof e.workweek[wd]==="boolean")return !e.workweek[wd];
    if(personal.weekPattern&&typeof personal.weekPattern[PATTERN_KEYS[wd-1]]==="boolean")return !personal.weekPattern[PATTERN_KEYS[wd-1]];
    if(e.workdays)return !String(e.workdays).toLowerCase().split(/[,;\s]+/).includes(DAY_KEYS[wd-1]);
    return false;
  }
  function departmentOverride(st,dept,day,canonical=v=>v){
    const match=Object.entries(st.capacity?.availabilityOverrides||{}).find(([d])=>norm(canonical(d))===norm(dept));
    return match?.[1]?.[day]||null;
  }
  function baseAvailable(st,dept,day,canonical=v=>v){
    if(globalNonWorking(st,day))return 0;
    const emps=st.settings?.tables?.employees;
    const rows=Array.isArray(emps)&&emps.length?emps:(st.resources?.order||Object.keys(st.resources?.byId||{})).map(id=>({id,...st.resources.byId[id]})).filter(r=>!r.type||r.type==="employee");
    const key=DAY_KEYS[weekday(day)-1];
    return round(rows.filter(e=>norm(canonical(e.dept||e.department))===norm(dept)&&e.active!==false&&!employeeNonWorking(st,e,day)).reduce((sum,e)=>sum+Math.max(0,Number(e[key]??e.daily??0)||0),0));
  }
  function available(st,dept,day,canonical=v=>v){const ov=departmentOverride(st,dept,day,canonical);return ov&&ov.hours!==undefined?round(Math.max(0,Number(ov.hours)||0)):baseAvailable(st,dept,day,canonical);}
  function sourceRows(st,canonical=v=>v){
    st=readState(st);
    const out=[],seen=new Set(),covered=new Set();
    Object.entries(st.gantt?.sourcesByDay||{}).forEach(([day,byDept])=>Object.entries(byDept||{}).forEach(([rawDept,items])=>{
      const dept=canonical(rawDept);(Array.isArray(items)?items:[]).forEach((item,index)=>{
        const hours=Number(item?.hours)||0;if(!hours)return;
        const taskId=String(item.taskId||item.rowId||""),projectId=String(item.projectId||"");
        // A task/day has one demand amount. Resource references describe that
        // source; a repeated reference must not create another copy of its hours.
        const identity=taskId?[projectId,taskId]:item.sourceId||item.id?[projectId,"source",item.sourceId||item.id]:[projectId,"anonymous",index];
        const key=JSON.stringify([day,dept,...identity]);
        if(seen.has(key))return;seen.add(key);covered.add(`${day}|${dept}`);
        out.push({...item,date:day,dept,projectId,taskId,hours,sourceAssignmentId:`gantt_${day}_${rawDept}_${projectId||"project"}_${taskId||index}`});
      });
    }));
    // Preserve unlinked historical totals as explicit source rows, never silently omit them.
    Object.entries(st.gantt?.hoursByDay||{}).forEach(([day,byDept])=>Object.entries(byDept||{}).forEach(([rawDept,h])=>{const dept=canonical(rawDept);if(Number(h)>0&&!covered.has(`${day}|${dept}`))out.push({date:day,dept,projectId:"",taskId:"",hours:Number(h),taskName:"Bronregels ontbreken",hoursSource:"Ongekoppelde bron",unlinked:true});}));
    const replaced=new Set();
    for(const a of st.planningAssignments||[]){
      if(!a?.date||(!Number(a.hours)&&!a.sourceAssignmentId)||a.status==="geannuleerd")continue;
      if(a.sourceAssignmentId){
        const sourceKey=[a.sourceDate,canonical(a.sourceDepartmentId),a.sourceProjectId,a.sourceTaskId].join("|");
        if(replaced.has(sourceKey))continue;replaced.add(sourceKey);
        const candidates=out.filter(r=>r.sourceAssignmentId===a.sourceAssignmentId||(r.date===a.sourceDate&&norm(r.dept)===norm(canonical(a.sourceDepartmentId))&&r.projectId===String(a.sourceProjectId||a.projectId||"")&&r.taskId===String(a.sourceTaskId||a.ganttTaskId||"")));
        let remaining=Math.max(0,Number(a.sourceHours??a.hours)||0);
        for(const row of candidates){const reduce=Math.min(row.hours,remaining);row.hours-=reduce;remaining-=reduce;if(remaining<=0)break;}
      }
      out.push({date:String(a.date).slice(0,10),dept:canonical(a.departmentId||a.dept),projectId:String(a.projectId||""),taskId:String(a.ganttTaskId||a.id||""),taskName:a.title||"Planningregel",resourceId:(a.employeeIds||[]).join(", "),hours:Number(a.hours)||0,hoursSource:a.hoursSource||(a.sourceAssignmentId?"gantt-override":"manual-assignment"),assignmentId:a.id});
    }
    return out.filter(r=>r.hours>0);
  }
  function parseHours(value){
    const text=String(value??"").trim();
    if(!/^\d+(?:[.,]\d+)?$/.test(text))return null;
    const hours=Number(text.replace(",","."));
    return Number.isFinite(hours)&&hours>=0?round(hours):null;
  }
  function demandSourceSignature(st,item){
    if(item.type==="assignment")return JSON.stringify((st.planningAssignments||[]).find(a=>String(a.id)===item.assignmentId)||null);
    const model=st.ganttV2?.byProject?.[item.projectId],row=model?.rows?.find(r=>String(r.id)===item.taskId),project=st.projects?.byId?.[item.projectId];
    return JSON.stringify({row:row||null,schedule:model?.sched?.[item.taskId]||null,budget:(st.projects?.deptHours||[]).filter(r=>String(r.projectId||r.project||"")===item.projectId),deptHours:project?.deptHours,requiredDeptHours:project?.requiredDeptHours});
  }
  function demandEditSources(st,options={}){
    const ds=departments(st),dept=ds.canonical(options.dept||""),facts=sourceRows(st,ds.canonical),projectId=String(options.projectId||""),start=options.start||"0000-01-01",end=options.end||"9999-12-31",items=[];
    const taskFacts=new Map();facts.forEach(f=>{if(f.assignmentId)return;const key=JSON.stringify([f.projectId,f.taskId]);if(!taskFacts.has(key))taskFacts.set(key,[]);taskFacts.get(key).push(f);});
    const allowed=(pid,d,a,b)=>{
      const p=st.projects?.byId?.[pid];
      return (!projectId||pid===projectId)&&(!dept||norm(d)===norm(dept))&&(!options.status||options.status==="Alle"||p?.status===options.status)&&a&&b&&a<=end&&b>=start;
    };
    Object.entries(st.ganttV2?.byProject||{}).forEach(([pid,model])=>(model?.rows||[]).forEach(row=>{
      if(!row||["summary","phase"].includes(row.type)||row.milestone)return;
      const taskId=String(row.id||""),d=ds.canonical(row.department||row.dept||row.afdeling||"(Geen)"),sc=model.sched?.[row.id]||{};
      if(!taskId||!allowed(pid,d,sc.start,sc.end))return;
      const matching=taskFacts.get(JSON.stringify([pid,taskId]))||[],mode=String(row.hoursMode||row.hoursSource||row.allocationMode||"").trim().toLowerCase(),manual=["manual","handmatig","manual-override","task-hours"].includes(mode),taskHours=matching.find(f=>Number.isFinite(Number(f.taskHours)))?.taskHours;
      const totalHours=manual?Math.max(0,Number(String(row.manualHours??row.hours??0).replace(",","."))||0):taskHours!==undefined?Number(taskHours):matching.reduce((n,f)=>n+f.hours,0);
      items.push({key:JSON.stringify(["task",pid,taskId]),type:"task",projectId:pid,taskId,dept:d,name:row.name||taskId,start:sc.start,end:sc.end,totalHours:round(totalHours),scopeHours:round(matching.filter(f=>f.date>=start&&f.date<=end).reduce((n,f)=>n+f.hours,0)),mode:manual?"Handmatig":"Automatisch",locked:!!row.locked});
    }));
    (st.planningAssignments||[]).forEach(a=>{
      const pid=String(a.projectId||""),d=ds.canonical(a.departmentId||a.dept),day=String(a.date||"").slice(0,10);
      if(!a.id||a.status==="geannuleerd"||!allowed(pid,d,day,day))return;
      items.push({key:JSON.stringify(["assignment",a.id]),type:"assignment",assignmentId:String(a.id),sourceAssignmentId:String(a.sourceAssignmentId||""),projectId:pid,taskId:String(a.ganttTaskId||""),dept:d,name:a.title||"Planningregel",start:day,end:day,totalHours:round(a.hours),scopeHours:round(a.hours),mode:a.sourceAssignmentId?"Verplaatste planning":"Handmatige planning",locked:!!a.locked});
    });
    return items.map(item=>({...item,signature:demandSourceSignature(st,item)}));
  }
  function applyDemandEdits(st,changes){
    // Validate the entire batch before changing one source. A daily derived cell is
    // never stored as a second demand record; edits go back to its canonical task.
    for(const {source,hours}of changes){
      if(parseHours(hours)===null)throw new Error("Vul geldige uren in: nul of een positief getal.");
      if(source.locked)throw new Error("Een vergrendelde taak kan niet worden gewijzigd.");
      if(demandSourceSignature(st,source)!==source.signature)throw new Error("Een bronregel is ondertussen gewijzigd. Open de actuele uren opnieuw.");
    }
    for(const {source,hours}of changes){
      const value=parseHours(hours);
      if(source.type==="assignment"){
        const assignment=st.planningAssignments.find(a=>String(a.id)===source.assignmentId);
        assignment.hours=value;assignment.updatedAt=new Date().toISOString();
      }else{
        const row=st.ganttV2.byProject[source.projectId].rows.find(r=>String(r.id)===source.taskId);
        row.hoursMode="manual";row.hoursSource="manual";row.manualHours=value;row.hours=value;
      }
    }
    return st;
  }
  function build(st,options={}){
    st=readState(st);
    const ds=departments(st),cols=periods(options),start=cols[0].start,end=cols.at(-1).end;
    const selected=ds.canonical(options.dept||"");
    const deps=ds.list.filter(d=>!selected||norm(d.id)===norm(selected));
    const projectRows=(st.projects?.order||Object.keys(st.projects?.byId||{})).map(id=>({id,...st.projects.byId[id]})).filter(p=>!options.status||options.status==="Alle"||p.status===options.status);
    const allowedProjects=new Set(projectRows.map(p=>String(p.id))),allFacts=sourceRows(st,ds.canonical);
    const facts=allFacts.filter(r=>r.date>=start&&r.date<=end&&(!selected||norm(r.dept)===norm(selected))&&(!options.status||options.status==="Alle"||allowedProjects.has(r.projectId)));
    const dayToCol=new Map();cols.forEach((c,i)=>rangeDays(c.start,c.end).forEach(day=>dayToCol.set(day,i)));
    const buckets=new Map(),totals=new Map(),empty=()=>cols.map(()=>0),get=key=>{if(!buckets.has(key))buckets.set(key,empty());return buckets.get(key);};
    facts.forEach(r=>{const i=dayToCol.get(r.date);if(i===undefined)return;["all",`dept:${r.dept}`,`project:${r.projectId}`,`projectDept:${r.projectId}|${r.dept}`].forEach(k=>{get(k)[i]+=r.hours;totals.set(k,(totals.get(k)||0)+r.hours);});});
    const demandKey=(projectId,dept)=>projectId!==null&&dept?`projectDept:${projectId}|${dept}`:projectId!==null?`project:${projectId}`:dept?`dept:${dept}`:"all";
    const demand=(projectId=null,dept=null)=>(get(demandKey(projectId,dept))||empty()).map(round);
    // Full-period totals aggregate the source once, before rounding. Summing
    // rounded day/week/month cells would change the total when the scale changes.
    const demandTotal=(projectId=null,dept=null)=>round(totals.get(demandKey(projectId,dept))||0);
    const supply=new Map();deps.forEach(d=>supply.set(d.id,cols.map(c=>round(rangeDays(c.start,c.end).reduce((s,day)=>s+available(st,d.id,day,ds.canonical),0)))));
    const totalSupply=cols.map((_,i)=>round(deps.reduce((s,d)=>s+(supply.get(d.id)?.[i]||0),0))),totalDemand=demand();
    const sum=arr=>round(arr.reduce((s,h)=>s+h,0));
    const departmentTotals=deps.map(d=>{const available=sum(supply.get(d.id)||[]),planned=demandTotal(null,d.id);return{...d,available,planned,remaining:round(available-planned)};});
    return{columns:cols,start,end,departmentTotals,days:rangeDays(start,end),departments:deps,allDepartments:ds.list,projects:projectRows,facts,demand,demandTotal,supply,totalSupply,totalDemand,availableTotal:sum(totalSupply),plannedTotal:demandTotal(),remainingTotal:round(sum(totalSupply)-demandTotal()),sum,canonical:ds.canonical,unlinkedHours:round(facts.filter(r=>r.unlinked).reduce((s,r)=>s+r.hours,0)),status:options.status||"Alle",dept:selected};
  }
  root.CWS_CapacityModel={build,periods,departments,sourceRows,parseHours,demandEditSources,demandSourceSignature,applyDemandEdits,globalNonWorking,employeeNonWorking,baseAvailable,available,departmentOverride,isoWeek,monday,iso,date,addDays,rangeDays,round};
})(typeof window!=="undefined"?window:globalThis);
