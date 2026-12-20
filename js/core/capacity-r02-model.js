var CWSL = (typeof window!=="undefined"&&window.CWSLocale) || {t:s=>s,html:(s,...v)=>typeof s==="string"?s:s.reduce((a,p,i)=>a+(i?String(v[i-1]??""):"")+p,""),text:(s,...v)=>typeof s==="string"?s:s.reduce((a,p,i)=>a+(i?String(v[i-1]??""):"")+p,""),locale:()=>"nl-NL",get:()=>"nl",url:s=>s};
/* Pure capacity calculations: one date/source/filter contract for matrix, WHY and output. */
(function(root){
  "use strict";
  const DAY_KEYS=["ma","di","wo","do","vr","za","zo"], PATTERN_KEYS=["mon","tue","wed","thu","fri","sat","sun"];
  const round=v=>Math.round((Number(v)||0)*100)/100;
  const norm=v=>String(v||"").trim().toLowerCase();
  const UNASSIGNED="__cws_capacity_unassigned__";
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
  const validDate=value=>/^\d{4}-\d{2}-\d{2}$/.test(String(value||""))&&Number.isFinite(date(value).getTime())&&iso(date(value))===value;
  const addDays=(v,n)=>{const d=v instanceof Date?new Date(v):date(v);d.setUTCDate(d.getUTCDate()+n);return d;};
  const weekday=v=>(date(v).getUTCDay()||7);
  function isoWeek(value){const d=value instanceof Date?new Date(value):date(value);d.setUTCDate(d.getUTCDate()+4-(d.getUTCDay()||7));return{year:d.getUTCFullYear(),week:Math.ceil((((d-Date.UTC(d.getUTCFullYear(),0,1))/86400000)+1)/7)};}
  function monday(value){const d=value instanceof Date?new Date(value):date(value);return addDays(d,1-(d.getUTCDay()||7));}
  function rangeDays(start,end){const out=[];for(let d=date(start),i=0;iso(d)<=end&&i<1100;d=addDays(d,1),i++)out.push(iso(d));return out;}
  function periods(options){
    const mode=options.mode||"week",out=[];
    let start,end;
    if(options.start!==undefined||options.end!==undefined){
      start=String(options.start||"");end=String(options.end||"");
    }else{
      if(!validDate(options.anchor))throw new Error(CWSL.t("Kies een geldige begindatum voor de capaciteit."));
      const anchor=date(options.anchor),count=(value,fallback,max)=>Math.max(1,Math.min(max,Math.floor(Number(value)||fallback)));
      if(mode==="day"){
        start=iso(anchor);end=iso(addDays(anchor,count(options.dayWeeks,2,26)*7-1));
      }else if(mode==="month"||mode==="year"){
        const month=mode==="year"?0:anchor.getUTCMonth(),months=mode==="year"?12:count(options.months,6,12);
        start=iso(new Date(Date.UTC(anchor.getUTCFullYear(),month,1)));end=iso(new Date(Date.UTC(anchor.getUTCFullYear(),month+months,0)));
      }else{
        start=iso(monday(anchor));end=iso(addDays(start,count(options.weeks,8,52)*7-1));
      }
    }
    if(!validDate(start)||!validDate(end)||end<start)throw new Error(CWSL.t("Kies een geldige begin- en einddatum voor de capaciteit."));
    if((date(end)-date(start))/86400000>=1100)throw new Error(CWSL.t("Kies een capaciteitsperiode van maximaal 1.100 dagen."));
    // A scale change only groups the selected dates: partial first/last periods
    // retain their exact bounds so demand and supply cannot silently expand.
    for(let cursor=date(start);iso(cursor)<=end;){
      const first=iso(cursor);let last,label,detail,key;
      if(mode==="day"){
        last=first;key=first;label=cursor.toLocaleDateString(CWSL.locale(),{day:"2-digit",month:"2-digit",timeZone:"UTC"});detail=cursor.toLocaleDateString(CWSL.locale(),{weekday:"short",timeZone:"UTC"});
      }else if(mode==="month"||mode==="year"){
        last=iso(new Date(Date.UTC(cursor.getUTCFullYear(),cursor.getUTCMonth()+1,0)));key=first.slice(0,7);label=cursor.toLocaleDateString(CWSL.locale(),{month:"long",timeZone:"UTC"});detail=String(cursor.getUTCFullYear());
      }else{
        const mondayDate=monday(cursor),week=isoWeek(mondayDate);last=iso(addDays(mondayDate,6));key=`${week.year}-W${String(week.week).padStart(2,"0")}`;label=`W${String(week.week).padStart(2,"0")} ${week.year}`;detail=cursor.toLocaleDateString(CWSL.locale(),{day:"2-digit",month:"2-digit",timeZone:"UTC"});
      }
      if(last>end)last=end;
      out.push({key,start:first,end:last,label,detail});cursor=addDays(last,1);
    }
    return out;
  }
  function departments(st){
    const api=root.CWS?.departments,list=[],ids=new Map(),aliases=new Map();
    const active=value=>value==null||value===""||!["false","nee","no","0","inactive","uit"].includes(norm(value));
    const deleted=st.settings?.deletedDepartments||[];
    const master=typeof api?.list==="function"?api.list(st):Array.isArray(st.settings?.tables?.departments)?st.settings.tables.departments:(st.departments?.order||[]).map(id=>st.departments.byId[id]);
    for(const row of master){
      if(!row||!active(row.active??row.actief??row.Actief??row.enabled))continue;
      const label=String(row.name||row.dept||row.afdeling||row.id||"").trim(),id=String(row.id||label).trim();
      if(!id||!label||id===UNASSIGNED||ids.has(id)||(typeof api?.list!=="function"&&deleted.some(d=>(d.id&&String(d.id)===id)||(norm(d.name||d.deletedName)&&norm(d.name||d.deletedName)===norm(label)))))continue;
      list.push({id,label});ids.set(id,id);
      for(const value of [id,row.code,label,row.dept].filter(Boolean)){
        const key=norm(value),previous=aliases.get(key);aliases.set(key,aliases.has(key)&&previous!==id?null:id);
      }
    }
    const resolve=value=>{
      const text=String(value||"").trim();if(!text||text===UNASSIGNED)return null;
      // The central resolver knows tombstones and ambiguous names/codes. A
      // deleted reference must never turn into a newly named active department.
      if(typeof api?.displayId==="function")return api.displayId(text,st)||null;
      if(typeof api?.resolve==="function")return api.resolve(text,st)||null;
      if(deleted.some(d=>[d.id,d.code,d.name,d.deletedName].filter(Boolean).some(v=>norm(v)===norm(text))))return null;
      return ids.get(text)||aliases.get(norm(text))||null;
    };
    const canonical=value=>resolve(value)||String(value||"").trim();
    const display=value=>resolve(value)||UNASSIGNED;
    return{list,canonical,display,isActive:value=>!!resolve(value)};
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
  function nonWorkingPeriod(st,start,end){return rangeDays(start,end).every(day=>globalNonWorking(st,day));}
  function departmentColor(st,dept){
    const ds=departments(st),id=ds.canonical(dept),label=ds.list.find(d=>d.id===id)?.label||"",defaults={productie:"#dff0d8",engineering:"#f8efc8",montage:"#dbeafe",werkvoorbereiding:"#d6f4f0",conservering:"#f2dfc8",logistiek:"#e9d5ff",transport:"#fde2e2"};
    const master=(root.CWS?.departments?.list?.(st)||st.settings?.tables?.departments||[]).find(d=>String(d.id||d.name)===id);
    const configured=master?.color||master?.colour||master?.colorKey;
    let color=configured?(root.CWS?.departments?.color?.(id,st)||configured):(defaults[norm(label)]||"#e8edf3");
    if(!/^#[0-9a-f]{6}$/i.test(color))return defaults[norm(label)]||"#e8edf3";
    const rgb=[1,3,5].map(i=>parseInt(color.slice(i,i+2),16));
    if(Math.min(...rgb)<190)color="#"+rgb.map(v=>Math.round(v*.2+255*.8).toString(16).padStart(2,"0")).join("");
    return color;
  }
  function weekGroups(columns){
    const groups=[];for(const col of columns){const {year,week}=isoWeek(col.start||col.startDate),key=`${year}-W${week}`,last=groups.at(-1);if(last?.key===key){last.span++;last.nonWorking=last.nonWorking&&col.nonWorking;}else groups.push({key,label:`Week ${week} · ${year}`,span:1,nonWorking:!!col.nonWorking});}return groups;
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
  // Build once per matrix. The same catalogue, work intervals and absence
  // deductions are used in day planning and in the capacity print preview.
  function roster(st) {
    if(root.CWS_DayPlanningModel)return root.CWS_DayPlanningModel.resources(st).filter(row=>row.type==="employee"&&row.active);
    const employees=st.settings?.tables?.employees;
    return Array.isArray(employees)&&employees.length?employees:Object.values(st.resources?.byId||{}).filter(r=>!r.type||r.type==="employee");
  }
  // The merged board has a resolved departmentId. In raw settings the user
  // edits dept, where a deliberate blank clears any older departmentId.
  const rosterDepartment=employee=>root.CWS_DayPlanningModel
    ? employee.departmentId??employee.dept??employee.department
    : employee.dept??employee.departmentId??employee.department;
  function baseAvailable(st,dept,day,canonical=v=>v,rows=roster(st)){
    if(globalNonWorking(st,day))return 0;
    const key=DAY_KEYS[weekday(day)-1];
    let total=0;
    for(const e of rows){
      if(e.active===false||norm(canonical(rosterDepartment(e)))!==norm(dept))continue;
      if(root.CWS_DayPlanningModel)total+=root.CWS_DayPlanningModel.availability(st,e,day).hours??0;
      else if(!employeeNonWorking(st,e,day))total+=Math.max(0,Number(e[key]??e.daily??0)||0);
    }
    return round(total);
  }
  function available(st,dept,day,canonical=v=>v,rows){
    // Retain a historical override, but only apply it on a working day.
    if(globalNonWorking(st,day))return 0;
    const ov=departmentOverride(st,dept,day,canonical);
    return ov&&ov.hours!==undefined?round(Math.max(0,Number(ov.hours)||0)):baseAvailable(st,dept,day,canonical,rows);
  }
  function sourceRows(st,canonical=v=>v){
    st=readState(st);
    if(root.CWS?.gantt?.dailyFacts)return root.CWS.gantt.dailyFacts(st).map(row=>({...row,dept:canonical(row.dept)}));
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
      if(a?.demandMode==="reservation"||!a?.date||(!Number(a.hours)&&!a.sourceAssignmentId)||a.status==="geannuleerd")continue;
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
  function projectBudgetRows(st){
    const rows=[],central=Array.isArray(st.projects?.deptHours)?st.projects.deptHours:[];
    for(const id of st.projects?.order||Object.keys(st.projects?.byId||{})){
      const project=st.projects.byId[id]||{},source=central.map((row,index)=>({row,index})).filter(({row})=>String(row.projectId||row.project||"")===String(id));
      if(source.length){
        source.forEach(({row,index})=>rows.push({projectId:String(id),dept:String(row.deptId||row.dept||row.department||""),hours:parseHours(row.hours??row.uren??0)??0,type:"row",index}));
      }else{
        const map=project.deptHours&&Object.values(project.deptHours).some(v=>(parseHours(v)||0)>0)?project.deptHours:project.requiredDeptHours||project.deptHours||{};
        Object.entries(map).forEach(([dept,hours])=>rows.push({projectId:String(id),dept,hours:parseHours(hours)??0,type:"legacy"}));
        if(!Object.values(map).some(v=>(parseHours(v)||0)>0)&&(parseHours(project.needHours)||0)>0)rows.push({projectId:String(id),dept:"",hours:parseHours(project.needHours),type:"legacy-total"});
      }
    }
    return rows;
  }
  function budgetSourceSignature(st,source){return JSON.stringify({rows:(st.projects?.deptHours||[]).filter(row=>String(row.projectId||row.project||"")===source.projectId),project:st.projects?.byId?.[source.projectId]||null,indexedRow:source.type==="row"?st.projects?.deptHours?.[source.index]||null:null});}
  function budgetEditSources(st,options={}){
    const ds=departments(st),dept=options.dept?ds.display(options.dept):"",projectId=String(options.projectId||"");
    const rows=projectBudgetRows(st).filter(row=>(!projectId||row.projectId===projectId)&&(!dept||ds.display(row.dept)===dept)&&(!options.status||options.status==="Alle"||st.projects.byId[row.projectId]?.status===options.status));
    if(projectId&&st.projects?.byId?.[projectId]&&ds.isActive(options.dept)&&!rows.length)rows.push({projectId,dept:ds.canonical(options.dept),hours:0,type:"new"});
    return rows.map((row,index)=>({...row,key:`budget:${row.projectId}:${row.index??index}:${row.type}`,signature:budgetSourceSignature(st,row)}));
  }
  function applyBudgetEdits(st,changes){
    for(const {source,hours}of changes){
      if(parseHours(hours)===null)throw new Error(CWSL.t("Vul geldige projecturen in: nul of een positief getal."));
      if(budgetSourceSignature(st,source)!==source.signature)throw new Error(CWSL.t("De projecturen zijn ondertussen gewijzigd. Open de actuele uren opnieuw."));
    }
    const original=projectBudgetRows(st),materialized=new Set();st.projects.deptHours=st.projects.deptHours||[];
    for(const {source,hours}of changes){
      const value=parseHours(hours);
      if(source.type==="row")st.projects.deptHours[source.index].hours=value;
      else{
        if(!materialized.has(source.projectId)&&!st.projects.deptHours.some(row=>String(row.projectId||row.project||"")===source.projectId)){
          original.filter(row=>row.projectId===source.projectId).forEach(row=>st.projects.deptHours.push({projectId:row.projectId,deptId:row.dept,hours:row.hours}));materialized.add(source.projectId);
        }
        const row=st.projects.deptHours.find(row=>String(row.projectId||row.project||"")===source.projectId&&String(row.deptId||row.dept||row.department||"")===source.dept);
        if(row)row.hours=value;else st.projects.deptHours.push({projectId:source.projectId,deptId:source.dept,hours:value});
      }
    }
    return st;
  }
  function planningBounds(st,options={}){
    const ds=departments(st),dept=options.dept?ds.display(options.dept):"",projectId=String(options.projectId||""),dates=[];
    const allowed=(pid,d)=>(!projectId||pid===projectId)&&(!dept||ds.display(d)===dept)&&(!options.status||options.status==="Alle"||st.projects?.byId?.[pid]?.status===options.status);
    Object.entries(st.ganttV2?.byProject||{}).forEach(([pid,model])=>(model?.rows||[]).forEach(row=>{if(!row||["phase","summary"].includes(row.type)||row.milestone||!allowed(pid,row.department||row.dept||row.afdeling))return;const schedule=model.sched?.[row.id];if(schedule?.start&&schedule?.end)dates.push(schedule.start,schedule.end);}));
    (st.planningAssignments||[]).forEach(row=>{if(row.status!=="geannuleerd"&&row.date&&allowed(String(row.projectId||""),row.departmentId||row.dept))dates.push(String(row.date).slice(0,10));});
    dates.sort();return {start:dates[0]||null,end:dates.at(-1)||null};
  }
  function demandEditSources(st,options={}){
    if(!root.CWS?.gantt?.dailyEditSources)throw new Error(CWSL.t("De gedeelde dagurenmodule is nog niet geladen."));
    return root.CWS.gantt.dailyEditSources(st,options);
  }
  function demandSourceSignature(st,source){
    if(!root.CWS?.gantt?.dailySourceSignature)throw new Error(CWSL.t("De gedeelde dagurenmodule is nog niet geladen."));
    return root.CWS.gantt.dailySourceSignature(st,source);
  }
  function applyDemandEdits(st,changes){
    if(!root.CWS?.gantt?.applyDailyEdits)throw new Error(CWSL.t("De gedeelde dagurenmodule is nog niet geladen."));
    return root.CWS.gantt.applyDailyEdits(st,changes);
  }
  function build(st,options={}){
    st=readState(st);
    const ds=departments(st),cols=periods(options).map(c=>({...c,nonWorking:nonWorkingPeriod(st,c.start,c.end)})),start=cols[0].start,end=cols.at(-1).end;
    const selected=ds.isActive(options.dept)?ds.canonical(options.dept):"";
    const deps=ds.list.filter(d=>!selected||d.id===selected);
    const projectRows=(st.projects?.order||Object.keys(st.projects?.byId||{})).map(id=>({id,...st.projects.byId[id]})).filter(p=>!options.status||options.status==="Alle"||p.status===options.status);
    const allowedProjects=new Set(projectRows.map(p=>String(p.id))),allFacts=sourceRows(st,ds.canonical);
    const wholeFacts=allFacts.filter(r=>(!selected||ds.display(r.dept)===selected)&&(!options.status||options.status==="Alle"||allowedProjects.has(r.projectId))).map(r=>({...r,sourceDept:r.dept,dept:ds.display(r.dept)}));
    const facts=wholeFacts.filter(r=>r.date>=start&&r.date<=end);
    const budgets=projectBudgetRows(st).filter(r=>allowedProjects.has(r.projectId)&&(!selected||ds.display(r.dept)===selected)).map(r=>({...r,sourceDept:r.dept,dept:ds.display(r.dept)}));
    const indexTotals=source=>{const totals=new Map();for(const row of source)for(const key of ["all",`dept:${row.dept}`,`project:${row.projectId}`,`projectDept:${row.projectId}|${row.dept}`])totals.set(key,(totals.get(key)||0)+row.hours);return totals;};
    const budgetIndex=indexTotals(budgets),requiredIndex=indexTotals(wholeFacts);
    const scopeKey=(projectId,dept)=>projectId!==null&&dept?`projectDept:${projectId}|${dept}`:projectId!==null?`project:${projectId}`:dept?`dept:${dept}`:"all";
    const budgetTotal=(projectId=null,dept=null)=>round(budgetIndex.get(scopeKey(projectId,dept))||0);
    const requiredTotal=(projectId=null,dept=null)=>round(requiredIndex.get(scopeKey(projectId,dept))||0);
    const dayToCol=new Map();cols.forEach((c,i)=>rangeDays(c.start,c.end).forEach(day=>dayToCol.set(day,i)));
    const buckets=new Map(),totals=new Map(),empty=()=>cols.map(()=>0),get=key=>{if(!buckets.has(key))buckets.set(key,empty());return buckets.get(key);};
    facts.forEach(r=>{const i=dayToCol.get(r.date);if(i===undefined)return;["all",`dept:${r.dept}`,`project:${r.projectId}`,`projectDept:${r.projectId}|${r.dept}`].forEach(k=>{get(k)[i]+=r.hours;totals.set(k,(totals.get(k)||0)+r.hours);});});
    const demandKey=(projectId,dept)=>projectId!==null&&dept?`projectDept:${projectId}|${dept}`:projectId!==null?`project:${projectId}`:dept?`dept:${dept}`:"all";
    const demand=(projectId=null,dept=null)=>(get(demandKey(projectId,dept))||empty()).map(round);
    // Full-period totals aggregate the source once, before rounding. Summing
    // rounded day/week/month cells would change the total when the scale changes.
    const demandTotal=(projectId=null,dept=null)=>round(totals.get(demandKey(projectId,dept))||0);
    // The central resolver scans the department catalogue. Reuse its answer for
    // equal references within this matrix only. Availability remains date-specific.
    const employees=roster(st),supply=new Map(),supplyDepartments=new Map();
    const supplyDepartment=value=>{
      if(!supplyDepartments.has(value))supplyDepartments.set(value,ds.canonical(value));
      return supplyDepartments.get(value);
    };
    const dailySupply=(id,day)=>available(st,id,day,supplyDepartment,employees);
    deps.forEach(d=>supply.set(d.id,cols.map(c=>round(rangeDays(c.start,c.end).reduce((s,day)=>s+dailySupply(d.id,day),0)))));
    if(!selected){
      // Historical references remain intact. Only their visible grouping is
      // neutral; zero references cannot recreate removed master departments.
      // baseAvailable compares normalized IDs. A case variant already counted
      // under an active ID cannot also contribute to the neutral row.
      const counted=new Set(deps.map(d=>norm(d.id))),orphanIds=new Map();
      const add=value=>{const id=supplyDepartment(value),key=norm(id);if(!counted.has(key)&&!ds.isActive(id))orphanIds.set(key,id);};
      allFacts.forEach(f=>add(f.dept));
      // Discover supply from the same effective roster and reference used
      // by baseAvailable, including employees stored with only departmentId.
      employees.forEach(e=>add(rosterDepartment(e)));
      Object.keys(st.capacity?.availabilityOverrides||{}).forEach(add);
      const values=cols.map(c=>round(rangeDays(c.start,c.end).reduce((total,day)=>total+[...orphanIds.values()].reduce((s,id)=>s+dailySupply(id,day),0),0)));
      if(requiredTotal(null,UNASSIGNED)>0||budgetTotal(null,UNASSIGNED)>0||values.some(v=>v>0)){
        deps.push({id:UNASSIGNED,label:"Zonder afdeling",unassigned:true});supply.set(UNASSIGNED,values);
      }
    }
    const totalSupply=cols.map((_,i)=>round(deps.reduce((s,d)=>s+(supply.get(d.id)?.[i]||0),0))),totalDemand=demand();
    const sum=arr=>round(arr.reduce((s,h)=>s+h,0));
    const departmentTotals=deps.map(d=>{const available=sum(supply.get(d.id)||[]),planned=demandTotal(null,d.id);return{...d,available,planned,remaining:round(available-planned)};});
    const projectTotals={available:budgetTotal(),needed:requiredTotal(),remaining:round(budgetTotal()-requiredTotal())};
    return{columns:cols,start,end,departmentTotals,projectTotals,budgetTotal,requiredTotal,budgets,wholeFacts,days:rangeDays(start,end),departments:deps,allDepartments:ds.list,projects:projectRows,facts,demand,demandTotal,supply,totalSupply,totalDemand,availableTotal:sum(totalSupply),plannedTotal:demandTotal(),remainingTotal:round(sum(totalSupply)-demandTotal()),sum,canonical:ds.canonical,displayDepartment:ds.display,isActiveDepartment:ds.isActive,unassignedHours:requiredTotal(null,UNASSIGNED),unlinkedHours:round(facts.filter(r=>r.unlinked).reduce((s,r)=>s+r.hours,0)),status:options.status||"Alle",dept:selected};
  }
  // A frame may borrow either method. Track the actual delegated calendar
  // even when a caller replaces the other method or the store after startup.
  for(const fn of [globalNonWorking,employeeNonWorking])Object.defineProperty(fn,"calendarSource",{get:()=>root.CWS?.calendar});
  const supportsWeeklySupply=provider=>provider.globalNonWorking===globalNonWorking && provider.employeeNonWorking===employeeNonWorking;
  root.CWS_CapacityModel={supportsWeeklySupply,build,periods,departments,sourceRows,parseHours,projectBudgetRows,budgetSourceSignature,budgetEditSources,applyBudgetEdits,planningBounds,demandEditSources,demandSourceSignature,applyDemandEdits,globalNonWorking,nonWorkingPeriod,departmentColor,weekGroups,employeeNonWorking,baseAvailable,available,departmentOverride,isoWeek,monday,iso,date,validDate,addDays,rangeDays,round,UNASSIGNED};
})(typeof window!=="undefined"?window:globalThis);
