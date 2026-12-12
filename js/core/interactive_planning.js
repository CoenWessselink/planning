var CWSL = (typeof window!=="undefined"&&window.CWSLocale) || {t:s=>s,html:(s,...v)=>typeof s==="string"?s:s.reduce((a,p,i)=>a+(i?String(v[i-1]??""):"")+p,""),text:(s,...v)=>typeof s==="string"?s:s.reduce((a,p,i)=>a+(i?String(v[i-1]??""):"")+p,""),locale:()=>"nl-NL",get:()=>"nl",url:s=>s};
(function(){
  "use strict";

  const CONFLICT_TYPES = [
    "OVER_CAPACITY",
    "DOUBLE_BOOKED_EMPLOYEE",
    "DOUBLE_BOOKED_EQUIPMENT",
    "DOUBLE_BOOKED_TOOL",
    "OUTSIDE_WORKING_HOURS",
    "NON_WORKING_DAY",
    "OUTSIDE_GANTT_RANGE",
    "DEPENDENCY_NOT_DONE",
    "MATERIAL_NOT_AVAILABLE",
    "DRAWING_NOT_RELEASED",
    "MISSING_RESOURCE",
    "MISSING_EQUIPMENT",
    "MISSING_TOOL",
    "TASK_OVERDUE",
    "UNSCHEDULED_HOURS",
    "D1_SYNC_RISK"
  ];

  const RESOURCE_TYPES = ["employee", "team", "equipment", "tool", "vehicle", "workspace", "machine", "external"];
  const DAYS = [CWSL.t("Ma"), CWSL.t("Di"), CWSL.t("Wo"), CWSL.t("Do"), CWSL.t("Vr")];
  const esc = value => String(value ?? "").replace(/[&<>"']/g, c => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", "\"":"&quot;", "'":"&#39;" }[c]));
  const pad = n => String(n).padStart(2, "0");
  const norm = value => String(value || "").trim().toLowerCase();
  const round = value => Math.round((Number(value) || 0) * 100) / 100;

  function cws(){
    try{ return window.CWS || window.parent?.CWS || null; }catch(_error){ return window.CWS || null; }
  }
  function state(){
    return cws()?.getState?.() || {};
  }
  function currentUser(){ return cws()?.getCurrentUser?.() || {role:"viewer",departmentIds:[]}; }
  function isDepartmentPlanner(){ return currentUser().role === "afdelingsplanner"; }
  function canEditDepartment(dept,st = state()){
    const user=currentUser(), api=cws();
    if(isDepartmentPlanner()){
      const id=api?.departments?.resolve?.(dept,st) || "";
      return !!id && Array.isArray(user.departmentIds) && user.departmentIds.includes(id);
    }
    return ["admin","planner"].includes(user.role) && !!(api?.hasPermission?.("edit_planning") || api?.hasPermission?.("planning_assign"));
  }
  function canEdit(){
    return isDepartmentPlanner() ? departments().some(dept=>canEditDepartment(dept)) : canEditDepartment("");
  }
  function canEditGeneral(){ return !isDepartmentPlanner() && canEdit(); }
  function canInvite(){
    const api = cws();
    const role = currentUser().role || "viewer";
    return (role === "admin" || role === "planner") && !!api?.hasPermission?.("invite_employee");
  }
  function projects(st = state()){
    return (st.projects?.order || Object.keys(st.projects?.byId || {})).map(id => ({ id, ...(st.projects?.byId?.[id] || {}) })).filter(p => p.id);
  }
  function resources(st = state(), type = ""){
    const fromResources = (st.resources?.order || Object.keys(st.resources?.byId || {})).map(id => ({ id, type:"employee", ...(st.resources?.byId?.[id] || {}) })).filter(r => r.id);
    const employees = Array.isArray(st.settings?.tables?.employees) ? st.settings.tables.employees.map((e, i) => ({
      id:e.id || e.email || e.name || `emp_${i + 1}`,
      name:e.name || e.email || `Medewerker ${i + 1}`,
      dept:e.dept || e.department || "",
      email:e.email || "",
      ...e,
      daily:Number(e.daily ?? e.ma ?? 0),
      type:"employee",
      active:e.active !== false
    })) : [];
    const equipmentRows = Array.isArray(st.settings?.tables?.equipment) ? st.settings.tables.equipment : [];
    const toolsRows = Array.isArray(st.settings?.tables?.tools) ? st.settings.tables.tools : [];
    const extra = []
      .concat(equipmentRows.map((r, i) => ({ ...r,id:r.id || r.name || `equipment_${i + 1}`, name:r.name || `Materieel ${i + 1}`, dept:r.dept || "", type:"equipment", active:r.active !== false })))
      .concat(toolsRows.map((r, i) => ({ ...r,id:r.id || r.name || `tool_${i + 1}`, name:r.name || `Gereedschap ${i + 1}`, dept:r.dept || "", type:"tool", active:r.active !== false })));
    // The employee master remains authoritative for names and weekly hours.
    // Resource-only planning details (time intervals, pauses, absence) are retained.
    const employeeById = new Map(employees.map(row => [String(row.id), row]));
    const mergedResources = fromResources.map(row => row.type === "employee" && employeeById.has(String(row.id)) ? {...row, ...employeeById.get(String(row.id))} : row);
    const seen = new Set();
    return mergedResources.concat(employees, extra).filter(r => {
      const key = String(r.id || r.name);
      if(seen.has(key)) return false;
      seen.add(key);
      return !type || r.type === type;
    });
  }
  function departments(st = state()){
    return (cws()?.departments?.list?.(st) || []).map(row=>row.id || row.name);
  }
  function departmentLabel(value, st = state()){
    return cws()?.departments?.label?.(value, st) || (departments(st).includes(value)?String(value):"Zonder afdeling");
  }
  function reportDepartments(st = state()){
    // Master departments are authoritative. Historical task/hour records stay
    // in the source dataset but never become ghost department headings/options.
    return departments(st).slice().sort((a,b)=>departmentLabel(a,st).localeCompare(departmentLabel(b,st),'nl'));
  }
  function projectName(projectId, st = state()){
    const p = st.projects?.byId?.[projectId] || {};
    return p.name || p.nr || projectId || "Project";
  }
  function isoWeekStart(year, week){
    const simple = new Date(Date.UTC(year, 0, 4));
    simple.setUTCDate(simple.getUTCDate() - ((simple.getUTCDay() + 6) % 7) + (week - 1) * 7);
    return simple;
  }
  function iso(date){
    return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`;
  }
  function currentWeekStart(st = state()){
    const wk = st.ui?.week || {};
    if(wk.year && wk.week) return isoWeekStart(Number(wk.year), Number(wk.week));
    const now = new Date();
    const d = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
    const day = d.getUTCDay() || 7;
    d.setUTCDate(d.getUTCDate() - day + 1);
    return d;
  }
  function addDays(date, amount){
    const next = new Date(date.getTime());
    next.setUTCDate(next.getUTCDate() + amount);
    return next;
  }
  function weekDays(st = state()){
    const start = currentWeekStart(st);
    return DAYS.map((label, index) => ({ label, date:iso(addDays(start, index)), index }));
  }
  function capacityModel(){
    try { return window.CWS_CapacityModel || window.parent?.CWS_CapacityModel || null; }
    catch(_) { return window.CWS_CapacityModel || null; }
  }
  function isNonWorkingDate(st,dateIso){
    const calendar=cws()?.calendar;
    if(calendar?.isNonWorkingDate)return calendar.isNonWorkingDate(st,dateIso);
    const model=capacityModel();if(model?.globalNonWorking)return model.globalNonWorking(st,dateIso);
    const wd=new Date(`${dateIso}T00:00:00Z`).getUTCDay()||7,cal=st.settings?.calendar||{};
    if(typeof cal.overrides?.[dateIso]==="boolean")return cal.overrides[dateIso];
    return typeof cal.workweek?.[wd]==="boolean"?!cal.workweek[wd]:wd>5;
  }
  function availableByDeptDay(st, dept, dateIso){
    const model = capacityModel();
    if(model?.available && model?.departments){
      const {canonical} = model.departments(st);
      return model.available(st,canonical(dept),dateIso,canonical);
    }
    const override = st.resourceAvailability?.find?.(row => norm(row.departmentId || row.dept) === norm(dept) && row.date === dateIso);
    if(override && override.hours != null) return round(override.hours);
    const day = new Date(`${dateIso}T00:00:00Z`).getUTCDay() || 7;
    if(isNonWorkingDate(st,dateIso)) return 0;
    const key = ["ma", "di", "wo", "do", "vr", "za", "zo"][day - 1];
    const employees = resources(st, "employee").filter(r => norm(r.dept) === norm(dept) && r.active !== false);
    return round(employees.reduce((sum, r) => sum + Number(r[key] ?? r.daily ?? 0), 0));
  }
  const derivedGanttStates = new WeakMap();
  function assignmentsFromGantt(st = state(), sourceLinks){
    if(!Object.keys(st.gantt?.sourcesByDay || {}).length && typeof cws()?.buildSourcesByDayFromGantt === "function" && Object.values(st.ganttV2?.byProject || {}).some(model=>model?.rows?.length)){
      if(!derivedGanttStates.has(st)){
        const copy=JSON.parse(JSON.stringify(st));
        cws().buildSourcesByDayFromGantt(copy);
        derivedGanttStates.set(st,copy);
      }
      st=derivedGanttStates.get(st);
    }
    const out = [];
    Object.entries(st.gantt?.sourcesByDay || {}).forEach(([date, byDept]) => {
      Object.entries(byDept || {}).forEach(([dept, list]) => {
        (Array.isArray(list) ? list : []).forEach((src, index) => {
          const res = src.resourceId || "";
          const task = sourceLinks && st.ganttV2?.byProject?.[src.projectId]?.rows?.find(row => String(row.id) === String(src.taskId || src.rowId));
          out.push({
            id:`gantt_${date}_${dept}_${src.projectId || "project"}_${src.taskId || index}`,
            projectId:src.projectId || "",
            ganttTaskId:src.taskId || src.rowId || "",
            title:src.taskName || CWSL.t("Gantt taak"),
            departmentId:dept,
            date,
            startTime:src.startTime || "",
            endTime:src.endTime || "",
            hours:round(src.hours || 0),
            employeeIds:Array.isArray(src.employeeIds) ? [...src.employeeIds] : res ? [res] : [],
            equipmentIds:[],
            toolIds:[],
            vehicleIds:[],
            workspaceIds:[],
            status:"gepland",
            location:src.location || "",
            notes:src.why || "",
            ...(sourceLinks ? sourceLinks(src, task || {}) : {}),
            source:"gantt"
          });
        });
      });
    });
    if(!out.length && st.ganttV2?.byProject){
      Object.entries(st.ganttV2.byProject || {}).forEach(([projectId, model]) => {
        const rows = Array.isArray(model?.rows) ? model.rows : [];
        rows.forEach((row, rowIndex) => {
          if(row?.type === "summary" || row?.type === "milestone") return;
          const schedule = model?.sched?.[row.id] || {};
          const start = String(schedule.start || row.start || "").slice(0, 10);
          const end = String(schedule.end || row.end || start).slice(0, 10);
          if(!/^\d{4}-\d{2}-\d{2}$/.test(start)) return;
          const dept = row.department || row.dept || "";
          const days = [];
          let cursor = new Date(`${start}T00:00:00Z`);
          const last = new Date(`${/^\d{4}-\d{2}-\d{2}$/.test(end) ? end : start}T00:00:00Z`);
          if(!Number.isFinite(cursor.getTime()) || !Number.isFinite(last.getTime()) || last < cursor || (last - cursor) / 86400000 > 3660) return;
          while(cursor <= last){
            const day = cursor.getUTCDay() || 7;
            if(!isNonWorkingDate(st,iso(cursor))) days.push(iso(cursor));
            cursor = addDays(cursor, 1);
          }
          const workdays = days;
          if(!workdays.length)return;
          const totalHours = Number(row.hours || row.manualHours || row.durationHours || 0);
          const hundredths = Math.max(0, Math.round(totalHours * 100));
          const baseHundredths = Math.floor(hundredths / workdays.length);
          const remainingHundredths = hundredths % workdays.length;
          const res = row.resourceId || "";
          workdays.forEach((date, dayIndex) => {
            const hours = (baseHundredths + (dayIndex < remainingHundredths ? 1 : 0)) / 100;
            out.push({
              id:`ganttv2_${projectId}_${row.id || rowIndex}_${date}`,
              projectId,
              ganttTaskId:row.id || "",
              title:row.name || row.title || row.id || CWSL.t("Gantt taak"),
              departmentId:dept,
              date,
              startTime:row.startTime || "",
              endTime:row.endTime || "",
              hours,
              employeeIds:Array.isArray(row.employeeIds) ? [...row.employeeIds] : res ? [res] : [],
              equipmentIds:[],
              toolIds:[],
              vehicleIds:[],
              workspaceIds:[],
              status:row.status || "gepland",
              location:row.location || "",
              notes:"Afgeleid uit Gantt V2 planning",
              ...(sourceLinks ? sourceLinks(row) : {}),
              source:"ganttV2"
            });
          });
        });
      });
    }
    const manual = Array.isArray(st.planningAssignments) ? st.planningAssignments : [];
    const replaced = new Set(manual.map(a => a.sourceAssignmentId).filter(Boolean));
    return manual.concat(out.filter(a => !replaced.has(a.id))).filter(a => a.projectId || a.title);
  }
  function weekAssignments(st = state()){
    const days = new Set(weekDays(st).map(d => d.date));
    return assignmentsFromGantt(st).filter(a => days.has(a.date));
  }
  function workQueue(st = state()){
    const assignments=assignmentsFromGantt(st),rows=[];
    const doneProject=id=>String(st.projects?.byId?.[id]?.status||"").toLowerCase()==="gereed";
    Object.entries(st.ganttV2?.byProject||{}).forEach(([projectId,model])=>{
      if(doneProject(projectId))return;
      (model.rows||[]).forEach(row=>{
        if(row.type==="summary"||row.milestone||row.type==="milestone"||Number(row.progress)>=100||/^(gereed|afgerond|done)$/i.test(String(row.status||"")))return;
        const linked=assignments.filter(a=>a.projectId===projectId&&String(a.ganttTaskId||a.title)===String(row.id||row.name));
        const manual=linked.filter(a=>a.source==="manual");
        const sc=model.sched?.[row.id]||{},date=manual.find(a=>a.date)?.date||sc.start||"";
        const employees=[...new Set(linked.flatMap(a=>a.employeeIds||[]).concat(row.employeeIds||[],row.resourceId||row.resource||[]).filter(Boolean))];
        const waiting=/blok|wacht|materiaal|tekening/i.test(String(row.status||"")+" "+String(row.why||"")),blocked=!!row.locked||/blok/i.test(String(row.status||""));
        if(date&&employees.length&&!waiting&&!blocked)return;
        const reasons=[];if(!date)reasons.push("Geen startdatum");if(!employees.length)reasons.push("Geen resource");if(blocked)reasons.push("Geblokkeerd");if(row.why)reasons.push(String(row.why));else if(waiting)reasons.push(String(row.status));
        rows.push({id:`queue_${projectId}_${row.id||row.name}`,projectId,ganttTaskId:row.id||"",title:row.name||row.id||CWSL.t("Taak"),departmentId:row.department||row.dept||"",hours:round(linked.length?linked.reduce((sum,a)=>sum+Number(a.hours||0),0):row.manualHours??row.hours??0),status:blocked?"Geblokkeerd":"In te plannen",priority:String(row.priority||"").trim()||"Normaal",date,resourceId:employees[0]||"",deadline:sc.end||"",reason:[...new Set(reasons)].join(" · ")});
      });
    });
    const withModels=new Set(Object.entries(st.ganttV2?.byProject||{}).filter(([,m])=>(m.rows||[]).length).map(([id])=>id));
    projects(st).forEach(project=>{
      if(doneProject(project.id)||withModels.has(project.id))return;
      const total=Number(project.needHours||0),linked=assignments.filter(a=>a.projectId===project.id);
      if(total>0&&!linked.length)rows.push({id:`queue_${project.id}`,projectId:project.id,title:project.name||project.id,departmentId:"",hours:total,status:"In te plannen",priority:"Normaal",date:"",resourceId:"",deadline:project.end||"",reason:"Geen planning"});
    });
    return rows;
  }
  function validDate(value){
    const text = String(value || "");
    if(!/^\d{4}-\d{2}-\d{2}$/.test(text)) return false;
    const date = new Date(`${text}T00:00:00Z`);
    return Number.isFinite(date.getTime()) && iso(date) === text;
  }
  function shiftPlanningDate(value, view, direction){
    if(!validDate(value)) return "";
    const date = new Date(`${value}T00:00:00Z`);
    const step = Math.sign(Number(direction));
    if(view === "maand"){
      const day = date.getUTCDate();
      date.setUTCDate(1);
      date.setUTCMonth(date.getUTCMonth() + step);
      const last = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).getUTCDate();
      date.setUTCDate(Math.min(day, last));
    }else date.setUTCDate(date.getUTCDate() + step * (view === "dag" ? 1 : 7));
    return iso(date);
  }
  function isoWeekMeta(value){
    if(!validDate(value)) return null;
    const date=new Date(`${value}T00:00:00Z`);
    date.setUTCDate(date.getUTCDate()+3-((date.getUTCDay()+6)%7));
    const year=date.getUTCFullYear(), first=new Date(Date.UTC(year,0,4));
    const week=1+Math.round(((date-first)/86400000-3+((first.getUTCDay()+6)%7))/7);
    return { year, week };
  }
  function ownEmployees(st,user){
    // When signed in, match the active email identity used by personal-work.
    // A stale local selection must not add another person's assignments.
    const email = String(user.email||'').trim().toLowerCase();
    return resources(st,"employee").filter(r => r.active!==false &&
      (email ? String(r.email||'').trim().toLowerCase()===email :
        user.resourceId && String(user.resourceId)===String(r.id)));
  }
  function ownAssignments(st = state(), user = cws()?.getCurrentUser?.() || st.user || {}){
    const ids = new Set(ownEmployees(st,user).map(r => String(r.id)));
    return assignmentsFromGantt(st).filter(a => (a.employeeIds || []).some(id => ids.has(String(id))))
      .sort((a,b) => `${a.date}|${a.startTime || ""}`.localeCompare(`${b.date}|${b.startTime || ""}`));
  }
  function scenarioAllocations(st, { scope="week", weekKey="", scenario="", projectIds=null } = {}){
    const suffix = scenario ? `@${scenario}` : "";
    const allowed = projectIds ? new Set(projectIds.map(String)) : null;
    return Object.entries(st.allocations?.byWeek || {}).filter(([key]) => {
      if(scope === "week") return key === `${weekKey}${suffix}`;
      return suffix ? key.endsWith(suffix) : !key.includes("@");
    }).flatMap(([week, rows]) => (Array.isArray(rows) ? rows : []).map(row => ({ ...row, week })))
      .filter(row => !allowed || allowed.has(String(row.projectId)));
  }
  function timeMinutes(value){
    if(!/^\d{2}:\d{2}$/.test(String(value || ""))) return null;
    const [h,m] = value.split(":").map(Number);
    return h < 24 && m < 60 ? h * 60 + m : null;
  }
  function overlaps(a, b){
    if(!a.date || a.date !== b.date) return false;
    const startA=timeMinutes(a.startTime ?? a.start), endA=timeMinutes(a.endTime ?? a.end);
    const startB=timeMinutes(b.startTime ?? b.start), endB=timeMinutes(b.endTime ?? b.end);
    return startA !== null && endA !== null && startB !== null && endB !== null && startA < endA && startB < endB && startA < endB && endA > startB;
  }
  function transportConflict(trip, trips){
    return trips.some(other => other.id !== trip.id && overlaps(trip,other) &&
      ((trip.vehicleId && trip.vehicleId === other.vehicleId) || (trip.driverId && trip.driverId === other.driverId)));
  }
  function movePlanningAssignment(st, sourceId, target){
    const source = assignmentsFromGantt(st).find(a => a.id === sourceId) || workQueue(st).find(a => a.id === sourceId);
    if(!source) return { ok:false, error:"Deze taak bestaat niet meer. Vernieuw de planning." };
    if(!validDate(target.date)) return { ok:false, error:"Kies een geldige planningsdatum." };
    if(isNonWorkingDate(st,target.date))return {ok:false,error:"Deze datum is niet planbaar volgens de bedrijfskalender. Kies een werkdag of wijzig de kalender bij Instellingen."};
    const departmentId = target.departmentId || source.departmentId || "";
    if(!departmentId) return { ok:false, error:"Kies een afdeling voor deze taak." };
    const current = (st.planningAssignments || []).find(a => a.id === source.id);
    const derived = source.source === "gantt" || source.source === "ganttV2";
    const startTime = target.startTime ?? source.startTime ?? "";
    let endTime = source.endTime || "";
    if(startTime){
      const minutes = timeMinutes(startTime);
      if(minutes === null) return { ok:false, error:"Kies een geldige begintijd." };
      const sourceStart=timeMinutes(source.startTime), sourceEnd=timeMinutes(source.endTime);
      const duration = sourceStart !== null && sourceEnd > sourceStart ? sourceEnd - sourceStart : Math.round(Number(source.hours || 0) * 60);
      if(duration > 0 && minutes + duration < 1440) endTime = `${pad(Math.floor((minutes + duration) / 60))}:${pad((minutes + duration) % 60)}`;
      else if(target.resourceId) return { ok:false, error:"Deze uren passen niet in één werkdag. Verdeel eerst de taakuren." };
      else endTime = "";
    }
    const next = { ...source,
      id:current?.id || `pa_${Date.now()}_${Math.random().toString(16).slice(2,8)}`,
      date:target.date, departmentId, startTime, endTime,
      employeeIds:target.resourceId ? [target.resourceId] : [],
      source:"manual", hoursSource:source.hoursSource || (derived ? "gantt-override" : "manual-assignment"),
      status:source.source ? (source.status || "gepland") : "gepland", createdAt:source.createdAt || new Date().toISOString(), updatedAt:new Date().toISOString()
    };
    if(derived) Object.assign(next, { sourceAssignmentId:source.id, sourceDate:source.date,
      sourceDepartmentId:source.departmentId, sourceTaskId:source.ganttTaskId || "",
      sourceProjectId:source.projectId, sourceHours:Number(source.hours || 0) });
    st.planningAssignments = Array.isArray(st.planningAssignments) ? st.planningAssignments : [];
    const index = st.planningAssignments.findIndex(a => a.id === next.id);
    if(index >= 0) st.planningAssignments[index] = next;
    else st.planningAssignments.push(next);
    return { ok:true, assignment:next };
  }
  function conflictTaskDone(row){
    return Number(row?.progress || 0) >= 100 || /^(gereed|afgerond|voltooid|done|completed)$/i.test(String(row?.status || "").trim());
  }
  function conflictTaskStarted(row){
    return conflictTaskDone(row) || Number(row?.progress || 0) > 0 || /^(in uitvoering|gestart|in progress|started)$/i.test(String(row?.status || "").trim());
  }
  function conflictDependencies(value){
    return String(value || "").split(/[;,]+/).map(x=>x.trim()).filter(Boolean).map(part=>{
      const match=part.match(/^(.+?)(FS|SS|FF|SF)([+-]\d+)?$/i);
      return match ? {id:match[1].trim(),type:match[2].toUpperCase(),lag:Number(match[3] || 0)} : {id:part,type:"FS",lag:0};
    });
  }
  function conflicts(st = state()){
    const out=[],seen=new Set(),today=iso(new Date()),model=capacityModel();
    const departmentScope=model?.departments?.(st),canonical=departmentScope?.canonical || (value=>String(value || ""));
    const unassigned=model?.UNASSIGNED || "__cws_capacity_unassigned__";
    const displayDepartment=departmentScope?.display || (cws()?.departments?.displayId ? value=>cws().departments.displayId(value,st)||unassigned : canonical);
    const assignments=assignmentsFromGantt(st).filter(a=>!/^(geannuleerd|cancelled)$/i.test(String(a.status || "")));
    const taskModels=st.ganttV2?.byProject || {},taskMaps=new Map(Object.entries(taskModels).map(([id,m])=>[id,new Map((m.rows || []).map(r=>[String(r.id),r]))]));
    const resourceMap=new Map(resources(st).map(r=>[String(r.id),r]));
    // Canonical employee calendars override old resource copies with the same ID.
    (st.settings?.tables?.employees || []).forEach((e,i)=>{const id=String(e.id || e.email || e.name || `emp_${i+1}`);resourceMap.set(id,{...resourceMap.get(id),...e,id,type:"employee"});});
    const push=(type,a,cause,suggestion,severity="Midden",extra={})=>{
      const departmentId=Object.hasOwn(a,"departmentId")||Object.hasOwn(a,"department")?displayDepartment(a.departmentId||a.department||""):"";
      const item={type,projectId:a.projectId || "",task:a.title || a.name || a.ganttTaskId || "Planning",departmentId,date:a.date || "",severity,cause,suggestion,assignmentId:a.id || "",taskId:a.ganttTaskId || "",...extra};
      const key=JSON.stringify([type,item.projectId,item.taskId,item.task,item.departmentId,item.date,cause]);
      if(!seen.has(key)){seen.add(key);out.push(item);}
    };
    const globalNonWorking=day=>{
      if(model?.globalNonWorking)return model.globalNonWorking(st,day);
      const wd=new Date(`${day}T00:00:00Z`).getUTCDay() || 7,cal=st.settings?.calendar || {};
      if(typeof cal.overrides?.[day]==="boolean")return cal.overrides[day];
      return cal.workweek && typeof cal.workweek[wd]==="boolean" ? !cal.workweek[wd] : wd>5;
    };
    const employeeNonWorking=(employee,day)=>model?.employeeNonWorking ? model.employeeNonWorking(st,employee,day) : globalNonWorking(day) || employee.overrides?.[day]===true;
    const dayHours=(employee,day)=>{
      if(!validDate(day)||employee.active===false||employeeNonWorking(employee,day))return 0;
      const key=["ma","di","wo","do","vr","za","zo"][(new Date(`${day}T00:00:00Z`).getUTCDay() || 7)-1];
      const value=employee[key] ?? employee.daily;
      return value===undefined||value===null||value==="" ? null : Math.max(0,Number(value)||0);
    };
    const taskState=(row,projectModel)=>{
      if(row?.type!=="summary")return {done:conflictTaskDone(row),started:conflictTaskStarted(row)};
      const rows=projectModel.rows || [],index=rows.indexOf(row),children=[];
      for(let i=index+1;i<rows.length&&Number(rows[i].level||0)>Number(row.level||0);i++)if(rows[i].type!=="summary")children.push(rows[i]);
      return children.length ? {done:children.every(conflictTaskDone),started:children.some(conflictTaskStarted)} : {done:conflictTaskDone(row),started:conflictTaskStarted(row)};
    };
    const facts=model?.sourceRows ? model.sourceRows(st,canonical) : assignments.filter(a=>validDate(a.date)).map(a=>({date:a.date,dept:canonical(a.departmentId),projectId:a.projectId,taskId:a.ganttTaskId,hours:Number(a.hours)||0}));
    // Keep historical supply under the same neutral grouping as capacity. Its
    // original keys still select the correct employee calendars and overrides.
    const orphanDepartments=new Map(),addOrphan=value=>{const id=canonical(value);if(displayDepartment(id)===unassigned)orphanDepartments.set(norm(id),id);};
    facts.forEach(f=>addOrphan(f.dept));
    (st.settings?.tables?.employees||[]).forEach(e=>addOrphan(e.dept||e.department));
    Object.values(st.resources?.byId||{}).forEach(r=>addOrphan(r.dept||r.department));
    Object.keys(st.capacity?.availabilityOverrides||{}).forEach(addOrphan);
    const supplyFor=(dept,date)=>{
      const read=id=>model?.available ? model.available(st,id,date,canonical) : availableByDeptDay(st,id,date);
      return dept===unassigned ? [...orphanDepartments.values()].reduce((total,id)=>total+read(id),0) : read(dept);
    };
    const demand=new Map(),plannedByProject=new Map(),plannedByDept=new Map(),plannedByTask=new Map();
    facts.forEach(f=>{
      if(!validDate(f.date))return;const hours=Math.max(0,Number(f.hours)||0),dept=displayDepartment(f.dept),p=String(f.projectId || ""),task=String(f.taskId || "");
      const key=`${f.date}|${dept}`;demand.set(key,(demand.get(key)||0)+hours);
      plannedByProject.set(p,(plannedByProject.get(p)||0)+hours);plannedByDept.set(`${p}|${dept}`,(plannedByDept.get(`${p}|${dept}`)||0)+hours);plannedByTask.set(`${p}|${task}`,(plannedByTask.get(`${p}|${task}`)||0)+hours);
    });
    demand.forEach((planned,key)=>{
      const split=key.indexOf("|"),date=key.slice(0,split),dept=key.slice(split+1);
      // Reuse this calculation's aliases; deriving them per day scans all source days again.
      const available=supplyFor(dept,date);
      if(planned>available+.005)push("OVER_CAPACITY",{title:CWSL.t("Capaciteit"),departmentId:dept,date},`${round(planned)}u gepland / ${round(available)}u beschikbaar`,"Open capaciteit en bekijk welke taken kunnen verschuiven.","Hoog",{plannedHours:round(planned),availableHours:round(available)});
    });
    const byResourceDate=new Map();
    assignments.forEach(a=>{
      const projectModel=taskModels[a.projectId] || {},row=taskMaps.get(String(a.projectId))?.get(String(a.ganttTaskId)) || {},schedule=projectModel.sched?.[a.ganttTaskId] || {};
      const statusText=[a.status,row.status].map(norm),blockedReason=[a.notes,row.why,row.feedback].filter(Boolean).join(" ").toLowerCase();
      const says=(pattern)=>statusText.some(text=>pattern.test(text)) || (statusText.some(text=>/^(geblokkeerd|blocked)$/.test(text))&&pattern.test(blockedReason));
      const ids=field=>Array.from(new Set((Array.isArray(a[field])?a[field]:[]).filter(Boolean).map(String)));
      const employees=ids("employeeIds");
      if(!employees.length)push("MISSING_RESOURCE",a,"Geen medewerker of team gekoppeld","Kies een medewerker of team.");
      [["employeeIds","EMPLOYEE","MISSING_RESOURCE"],["equipmentIds","EQUIPMENT","MISSING_EQUIPMENT"],["toolIds","TOOL","MISSING_TOOL"]].forEach(([field,type,missingType])=>{
        ids(field).forEach(id=>{
          const resource=resourceMap.get(id);
          if(!resource||resource.active===false)push(missingType,a,`${type==="EMPLOYEE"?"Medewerker/team":type==="EQUIPMENT"?"Materieel":"Gereedschap"} ${resource?.name || id} bestaat niet of is inactief`,"Controleer de gekoppelde resource.","Midden",{resourceIds:[id]});
          const key=`${type}|${id}|${a.date}`,arr=byResourceDate.get(key)||[];
          if(!arr.some(other=>other.id===a.id&&other.startTime===a.startTime&&other.endTime===a.endTime))arr.push(a);
          byResourceDate.set(key,arr);
        });
      });
      if(!ids("equipmentIds").length&&says(/(?:zonder|wacht op|ontbrekend) materieel|materieel (?:ontbreekt|niet beschikbaar)/i))push("MISSING_EQUIPMENT",a,"De taak noemt ontbrekend materieel; er is geen materieel gekoppeld","Koppel beschikbaar materieel of wijzig de blokkerende status.");
      if(!ids("toolIds").length&&says(/(?:zonder|wacht op|ontbrekend) gereedschap|gereedschap (?:ontbreekt|niet beschikbaar)/i))push("MISSING_TOOL",a,"De taak noemt ontbrekend gereedschap; er is geen gereedschap gekoppeld","Koppel beschikbaar gereedschap of wijzig de blokkerende status.");
      if(validDate(a.date)){
        if(globalNonWorking(a.date))push("NON_WORKING_DAY",a,"De bedrijfskalender markeert deze datum als niet werkbaar","Controleer de bedrijfskalender of verplaats de taak.");
        else{
          const unavailable=employees.map(id=>resourceMap.get(id)).filter(e=>e&&e.active!==false&&(employeeNonWorking(e,a.date)||dayHours(e,a.date)===0));
          if(unavailable.length)push("NON_WORKING_DAY",a,`Niet beschikbaar volgens persoonlijke werkweek/kalender: ${unavailable.map(e=>e.name||e.id).join(", ")}`,"Kies een beschikbare medewerker of pas de werkdatum aan.","Midden",{resourceIds:unavailable.map(e=>e.id)});
        }
        const start=String(schedule.start || row.start || "").slice(0,10),end=String(schedule.end || row.end || "").slice(0,10);
        if(validDate(start)&&validDate(end)&&(a.date<start||a.date>end))push("OUTSIDE_GANTT_RANGE",a,`Gepland op ${a.date}; gekoppelde Gantt-taak loopt van ${start} t/m ${end}`,"Open de Gantt-bron en stem de datums af.");
        if(a.date<today&&!conflictTaskDone(a)&&!conflictTaskDone(row))push("TASK_OVERDUE",a,"Taakdatum ligt in het verleden en de taak is niet gereed","Werk de voortgang bij of herplan.");
      }
      if(says(/wacht op materiaal|materiaal (?:ontbreekt|niet beschikbaar)/i))push("MATERIAL_NOT_AVAILABLE",a,"Materiaalstatus blokkeert uitvoering","Controleer materiaal of kies een andere taak.");
      if(says(/wacht op tekening(?:en)?|tekening(?:en)? (?:ontbreekt|ontbreken|niet vrijgegeven|niet beschikbaar)/i))push("DRAWING_NOT_RELEASED",a,"De taak meldt ontbrekende of niet vrijgegeven tekeningen","Controleer de vrijgave en werk de taakstatus bij.");
      for(const dependency of conflictDependencies(row.predecessor)){
        const predecessor=taskMaps.get(String(a.projectId))?.get(dependency.id);
        if(!predecessor){push("DEPENDENCY_NOT_DONE",a,`Voorganger ${dependency.id} ontbreekt in het project`,"Herstel de voorgangerkoppeling in Gantt.","Hoog",{relatedTaskIds:[dependency.id]});continue;}
        const targetDone=conflictTaskDone(row)||conflictTaskDone(a),targetStarted=conflictTaskStarted(row)||conflictTaskStarted(a),relevant=dependency.type.endsWith("F")?targetDone:targetStarted||(validDate(a.date)&&a.date<=today);
        if(!relevant)continue;
        const previous=taskState(predecessor,projectModel),needsFinish=dependency.type.startsWith("F"),boundary=String(projectModel.sched?.[dependency.id]?.[needsFinish?"end":"start"]||"").slice(0,10);
        // Negative lag explicitly permits overlap before the predecessor boundary.
        if(dependency.lag<0&&validDate(boundary)&&validDate(a.date)&&a.date<=boundary)continue;
        if(needsFinish?!previous.done:!previous.started)push("DEPENDENCY_NOT_DONE",a,`Voorganger ${predecessor.name||dependency.id} is nog niet ${needsFinish?"gereed":"gestart"} (${dependency.type})`,"Controleer de voortgang van de voorganger vóór uitvoering.","Hoog",{relatedTaskIds:[dependency.id]});
      }
    });
    byResourceDate.forEach((arr,key)=>{
      const [type,id,date]=key.split("|"),resource=resourceMap.get(id);
      arr.forEach((a,i)=>arr.slice(i+1).filter(b=>a.id!==b.id&&overlaps(a,b)).forEach(b=>push(`DOUBLE_BOOKED_${type}`,a,`Tijden van ${a.title} en ${b.title} overlappen voor ${resource?.name||id}`,"Vervang de resource of verplaats één van de taken.","Hoog",{resourceIds:[id],assignmentIds:[a.id,b.id]})));
      if(type!=="EMPLOYEE"||!resource||!validDate(date))return;
      const available=dayHours(resource,date);if(available===null||available<=0)return;
      // Only real entered intervals determine duration; no assumed shift times.
      const intervals=arr.map(a=>[timeMinutes(a.startTime),timeMinutes(a.endTime)]).filter(([a,b])=>a!==null&&b!==null&&b>a).sort((a,b)=>a[0]-b[0]);
      let total=0,start=null,end=null;for(const interval of intervals){if(start===null){[start,end]=interval;}else if(interval[0]<=end)end=Math.max(end,interval[1]);else{total+=end-start;[start,end]=interval;}}if(start!==null)total+=end-start;
      if(total/60>available+.005)push("OUTSIDE_WORKING_HOURS",arr[0],`${resource.name||id}: ${round(total/60)} uur ingeplande tijd bij ${round(available)} uur beschikbaar op deze dag`,"Verdeel de ingeplande tijd over beschikbare werkdagen.","Midden",{resourceIds:[id],plannedHours:round(total/60),availableHours:round(available)});
    });
    const rawBudgets=new Map(),budgetRows=new Set();
    (st.projects?.deptHours || []).forEach(r=>{
      const projectId=String(r.projectId||r.project||""),departmentId=canonical(r.deptId||r.dept||r.department||""),hours=Math.max(0,Number(r.hours)||0),key=`${projectId}|${departmentId}`,rowKey=`${key}|${r.id||r.rowId||hours}`;
      if(!projectId||!departmentId||budgetRows.has(rowKey))return;budgetRows.add(rowKey);rawBudgets.set(key,(rawBudgets.get(key)||0)+hours);
    });
    projects(st).forEach(p=>{
      const fallback={...(p.requiredDeptHours||{}),...(p.deptHours||{})};Object.entries(fallback).forEach(([dept,hours])=>{const key=`${p.id}|${canonical(dept)}`;if(!rawBudgets.get(key))rawBudgets.set(key,Math.max(0,Number(hours)||0));});
    });
    const budgets=new Map();rawBudgets.forEach((hours,key)=>{const split=key.indexOf("|"),group=`${key.slice(0,split)}|${displayDepartment(key.slice(split+1))}`;budgets.set(group,(budgets.get(group)||0)+hours);});
    const deficitGroups=new Set();
    budgets.forEach((needed,key)=>{
      const planned=plannedByDept.get(key)||0;if(needed<=planned+.005)return;
      const split=key.indexOf("|"),projectId=key.slice(0,split),departmentId=key.slice(split+1);if(conflictTaskDone(st.projects?.byId?.[projectId]))return;deficitGroups.add(key);
      push("UNSCHEDULED_HOURS",{projectId,departmentId,title:CWSL.t("Projecturen")},`${round(needed-planned)} uur van het afdelingsbudget is nog niet op een datum gepland (${round(planned)} / ${round(needed)} uur)`,"Open de werkvoorraad en plan de ontbrekende uren.","Midden",{unplannedHours:round(needed-planned)});
    });
    projects(st).forEach(p=>{
      if(conflictTaskDone(p))return;
      if(![...budgets.keys()].some(key=>key.startsWith(`${p.id}|`))){const needed=Math.max(0,Number(p.needHours)||0),planned=plannedByProject.get(String(p.id))||0;if(needed>planned+.005){deficitGroups.add(`${p.id}|`);push("UNSCHEDULED_HOURS",{projectId:p.id,title:CWSL.t("Projecturen")},`${round(needed-planned)} benodigde projecturen zijn nog niet op een datum gepland`,"Open het project en verdeel de ontbrekende uren.","Midden",{unplannedHours:round(needed-planned)});}}
      (taskModels[p.id]?.rows||[]).filter(row=>row.type!=="summary"&&!row.milestone&&!conflictTaskDone(row)).forEach(row=>{
        const manual=row.hoursMode==="manual"||row.hoursSource==="manual"||(row.hoursMode!=="auto"&&Number(row.manualHours)>0),hours=manual?Math.max(0,Number(row.manualHours??row.hours)||0):0,planned=plannedByTask.get(`${p.id}|${row.id}`)||0,dept=displayDepartment(row.department||row.dept||"");
        if(hours>planned+.005&&!deficitGroups.has(`${p.id}|${dept}`)&&!deficitGroups.has(`${p.id}|`))push("UNSCHEDULED_HOURS",{projectId:p.id,ganttTaskId:row.id,title:row.name,departmentId:dept},`${round(hours-planned)} handmatige taakuren hebben nog geen geplande datum`,"Open de taak in Gantt of plan deze vanuit de werkvoorraad.","Midden",{unplannedHours:round(hours-planned)});
      });
    });
    if(cws()?.storageStatus?.unsynced||cws()?.storageStatus?.mode!=="api")push("D1_SYNC_RISK",{title:CWSL.t("Opslaan"),date:today},"Wijzigingen zijn nog niet centraal bevestigd","Controleer de verbinding en probeer opnieuw op te slaan.","Laag");
    return out;
  }
  function openModal(title, html, actions = []){
    const content = document.createElement("div");
    content.innerHTML = html;
    if(window.UI?.openModal) return window.UI.openModal({ title, contentEl:content, actions:actions.length ? actions : [{ label:CWSL.t("Sluiten"), className:"btn", onClick:({ close }) => close() }] });
    const overlay = document.createElement("div");
    overlay.className = "cws-modal-overlay";
    overlay.innerHTML = CWSL.html`<div class="cws-modal" role="dialog" aria-modal="true"><div class="cws-modal-hdr"><div class="cws-modal-title">${esc(title)}</div><button class="btn" data-close>Sluiten</button></div><div class="cws-modal-body">${html}</div></div>`;
    document.body.appendChild(overlay);
    overlay.querySelector("[data-close]").onclick = () => overlay.remove();
    overlay.addEventListener("click", event => { if(event.target === overlay) overlay.remove(); });
    return { close:() => overlay.remove(), overlay };
  }
  let contextNode = null;
  function showContextMenu(event, items = []){
    event.preventDefault();
    event.stopPropagation();
    contextNode?.remove();
    contextNode = document.createElement("div");
    contextNode.className = "cws-context-menu";
    contextNode.setAttribute("role", "menu");
    contextNode.innerHTML = items.map((item, index) => item.sep ? CWSL.html`<div class="sep"></div>` : CWSL.html`<button type="button" data-index="${index}" ${item.disabled ? "disabled" : ""}>${esc(item.label)}</button>`).join("");
    document.body.appendChild(contextNode);
    const x = Math.min(event.clientX || 12, window.innerWidth - 260);
    const y = Math.min(event.clientY || 12, window.innerHeight - 360);
    contextNode.style.left = `${Math.max(8, x)}px`;
    contextNode.style.top = `${Math.max(8, y)}px`;
    contextNode.querySelectorAll("button[data-index]").forEach(btn => {
      btn.onclick = () => {
        const item = items[Number(btn.dataset.index)];
        contextNode?.remove();
        contextNode = null;
        if(item && !item.disabled) item.action?.();
      };
    });
  }
  document.addEventListener("click", event => {
    if(contextNode && !event.target.closest(".cws-context-menu")){
      contextNode.remove();
      contextNode = null;
    }
  });
  function bindLongPress(node, callback){
    let timer = null;
    const clear = () => { if(timer) clearTimeout(timer); timer = null; };
    node.addEventListener("touchstart", event => {
      timer = setTimeout(() => callback(event.touches?.[0] || event), 520);
    }, { passive:true });
    ["touchend", "touchmove", "touchcancel"].forEach(type => node.addEventListener(type, clear, { passive:true }));
  }
  function printHtml(title, body, options = {}){
    // Keep the content and report metadata chosen at opening. Changing paper
    // settings must never read a newer planning, user or report selection.
    const snapshot = {
      title:String(title ?? ""), body:String(body ?? ""),
      subtitle:String(options.subtitle || "CWS Planning"), extraCss:String(options.extraCss || ""),
      author:String(cws()?.getCurrentUser?.()?.email || "CWS Planning"),
      printedAt:new Date().toLocaleString(CWSL.locale())
    };
    const requestedPaper = String(options.paper || "A4 portrait").trim().split(/\s+/);
    const defaults = {
      paper:["A4","A3","A2","A1","A0"].includes(requestedPaper[0]) ? requestedPaper[0] : "A4",
      orientation:requestedPaper[1] === "landscape" ? "landscape" : "portrait",
      ...(options.defaults || {})
    };
    const branding = window.UI?.companyPrintInfo?.() || {};
    const rawLogo = String(options.logo || branding.logo || "");
    let logoLoading;
    let logo = (() => {
      if (!rawLogo) return "";
      const api = cws();
      const safeData = api?.safeLogoDataUrl?.({ dataUrl:rawLogo, name:"print-logo" }) || "";
      if (safeData) return safeData;
      try {
        const parsed = new URL(rawLogo, location.href);
        return parsed.origin === location.origin && !/^javascript:/i.test(parsed.protocol) ? parsed.href : "";
      } catch (_) { return ""; }
    })();
    const contentFor=chosen=>{const value=options.renderContent?.({...chosen});return typeof value==='string'?{body:value}:{body:snapshot.body,...(value||{})};};
    const buildDocument = (chosen,content=contentFor(chosen)) => {
      const paper = `${chosen.paper} ${chosen.orientation}`;
      const pageSize = ({"A0 landscape":"1189mm 841mm","A0 portrait":"841mm 1189mm","A1 landscape":"841mm 594mm","A1 portrait":"594mm 841mm","A2 landscape":"594mm 420mm","A2 portrait":"420mm 594mm"})[paper] || paper;
      return CWSL.html`<!doctype html><html lang="${CWSL.get()}"><head><meta charset="utf-8"><title>${esc(content.title??snapshot.title)}</title><style>
      @page{size:${pageSize};margin:10mm}
      *{box-sizing:border-box;-webkit-print-color-adjust:exact!important;print-color-adjust:exact!important}
      body{font:11px Arial,Helvetica,sans-serif;color:#0f172a;background:#fff;margin:0}
      .print-page{border:1px solid #111;padding:10mm;min-height:100%}
      .print-head{display:grid;grid-template-columns:38mm 1fr 58mm;gap:8mm;align-items:start;margin-bottom:8mm}
      .print-logo{max-width:38mm;max-height:18mm;object-fit:contain}.print-title{text-align:center}.print-title h1{margin:0 0 3mm;font-size:20px}.print-meta{border-collapse:collapse;width:100%}.print-meta td{border:1px solid #888;padding:3px 5px}
      table{width:100%;border-collapse:collapse}thead{display:table-header-group}tr{break-inside:avoid}th,td{border:1px solid #cbd5e1;padding:5px;text-align:left;vertical-align:top}th{background:#f1f5f9}.print-summary{margin:0 0 6mm;padding:3mm;background:#f1f5f9;font-weight:bold}
      .no-print-ui,.no-print,.cp-planning-queue,button{display:none!important}
      .cp-muted,.cp-table-footer{font-size:9px;color:#62758b}.cp-scroll{overflow:visible!important;border:0!important}.cp-table{min-width:0!important;font-size:9px}.cp-table thead{display:table-header-group}.cp-table tr{break-inside:avoid}.cp-table td,.cp-table th{word-break:normal;overflow-wrap:anywhere;white-space:normal}
      .cp-period-title{display:flex;align-items:baseline;gap:14px}.cp-period-title h2{text-transform:capitalize}.cp-period-title>span{font-size:9px;color:#62758b}
      .cp-month-heading,.cp-month{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:0}.cp-month-heading{text-align:center;color:#62758b;font-size:10px;padding:4px 0}.cp-month{border-left:1px solid #bccbd9;border-top:1px solid #bccbd9}.cp-day{display:flex;flex-direction:column;min-height:30mm;border:0;border-right:1px solid #bccbd9;border-bottom:1px solid #bccbd9;padding:5px;background:white;break-inside:avoid}.cp-day.weekend{background:#e8edf3}.cp-day.nonwork{background:#d0d7e0;border-color:#9aaaba}.cp-day.outside-month{color:#7a8798}.cp-day-title{font-size:10px;font-weight:bold}.cp-day-mini{display:flex;flex-direction:column;gap:3px;margin-top:4px}.cp-month-task{padding:3px;border-left:3px solid var(--task-color,#176be8);background:#eaf2ff;font-size:8px}.cp-day-load{margin-top:auto;font-size:8px;color:#62758b}
      .cp-week{display:grid;grid-template-columns:32mm repeat(5,minmax(0,1fr));border-left:1px solid #bccbd9;border-top:1px solid #bccbd9}.cp-headcell,.cp-cell{border-right:1px solid #bccbd9;border-bottom:1px solid #bccbd9;padding:5px;min-height:12mm;break-inside:avoid}.cp-headcell{background:#edf2f8;font-weight:bold}.cp-task{display:block;background:#eaf2ff;border-left:3px solid var(--task-color,#176be8);padding:4px;margin:3px 0;font-size:8px}.cp-task strong,.cp-task span{display:block}.cp-week-print{table-layout:fixed;min-width:0!important}.cp-week-print th:first-child,.cp-week-print td:first-child{width:32mm}.cp-week-print thead{display:table-header-group}.cp-week-print tr{break-inside:avoid}.cp-week-print .cp-task{break-inside:avoid}.cp-empty-slot,.cp-scroll-hint{display:none}.cp-pill{padding:2px 6px;border-radius:8px;background:#eaf2ff}.cp-pill.red{background:#ffebeb;color:#ab3434}.cp-pill.orange{background:#fff3d9;color:#9b6500}
      .cp-card{margin:0 0 7mm;padding:0;break-inside:avoid}.cp-card-heading{display:flex;justify-content:space-between}.cp-card h2{font-size:14px;margin:3mm 0}.cp-department-dot{display:inline-block;width:7px;height:7px;border-radius:50%;margin-right:4px}.cp-detail-list{display:grid;grid-template-columns:1fr 1fr;gap:4mm}.cp-details dt{font-weight:bold}.cp-details dd{margin:0}

    </style>${snapshot.extraCss}</head><body><div class="print-page"><header class="print-head"><div>${logo ? `<img class="print-logo" src="${esc(logo)}" alt="">` : ""}</div><div class="print-title"><h1>${esc(content.title??snapshot.title)}</h1><div>${esc(content.subtitle??snapshot.subtitle)}</div></div><table class="print-meta"><tr><td>Datum</td><td>${esc(snapshot.printedAt)}</td></tr><tr><td>Auteur</td><td>${esc(snapshot.author)}</td></tr></table></header>${content.summary?CWSL.html`<p class="print-summary">${esc(content.summary)}</p>`:""}${content.body}</div></body></html>`;
    };
    if (options.returnHtml) return buildDocument(defaults);
    return window.UI.openPrintPreview({
      key:options.key || document.body.dataset.module || location.pathname,
      title:CWSL.text`${snapshot.title} · afdrukken`,
      description:options.subtitle ? snapshot.subtitle : CWSL.t("Huidige selectie met de gekozen filters en periode."),
      defaults,
      fields:[
        {key:"paper",label:CWSL.t("Papierformaat"),options:["A4","A3","A2","A1","A0"].map(value=>({value,label:value}))},
        {key:"orientation",label:CWSL.t("Richting"),options:[{value:"landscape",label:CWSL.t("Liggend")},{value:"portrait",label:CWSL.t("Staand")}]},
        ...(options.fields || [])
      ],
      render:chosen=>{
        const render=()=>{const content=contentFor(chosen),html=buildDocument(chosen,content);return options.renderContent?{html,summary:content.summary,description:content.description}:html;};
        if(options.logo||!branding.resolveLogo)return render();
        logoLoading ||= branding.resolveLogo().catch(error=>{logoLoading=null;throw error;});
        return logoLoading.then(value=>{logo=value;return render();});
      }
    }).catch(error=>window.UI.toast?.(error.message));
  }
  async function sha256(value){
    const bytes = new TextEncoder().encode(value);
    const digest = await crypto.subtle.digest("SHA-256", bytes);
    return Array.from(new Uint8Array(digest)).map(b => b.toString(16).padStart(2, "0")).join("");
  }
  async function createInvite(employee, role = "viewer"){
    if(!canInvite()) throw new Error(CWSL.t("Geen rechten om medewerkers uit te nodigen."));
    const api=cws(), email=String(employee?.email||"").trim().toLowerCase();
    if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error(CWSL.t("Vul een geldig e-mailadres in."));
    const host=window.parent===window?window:window.parent;
    if(host.CWS_DEMO_CONFIG || api?.recovery?.isLocalTestMode?.()) throw new Error(CWSL.t("Uitnodigen is alleen beschikbaar in een eigen bedrijfsomgeving."));
    if(api?.hasPendingChanges?.() && (!await api.persistNow("before-invitation") || api.hasPendingChanges()))throw new Error(CWSL.t("Sla je wijzigingen eerst op voordat je het gebruikersbeheer opent."));
    const departmentId=String(employee?.departmentId||employee?.dept||"");
    const body={action:"create",email,displayName:String(employee?.name||email.split("@")[0]),role:["admin","planner","afdelingsplanner","viewer"].includes(role)?role:"viewer",departmentIds:role==="afdelingsplanner"?[departmentId]:[]};
    if(employee?.projectId){body.projectId=String(employee.projectId);body.projectRole=["viewer","member","planner","manager"].includes(role)?role:"viewer";body.scopeKind=departmentId?"departments":"project";body.departmentIds=departmentId?[departmentId]:[];}
    const response=await host.fetch("/api/invitations",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)}),result=await response.json();
    if(!response.ok||result.ok===false)throw new Error(result.error||CWSL.t("Uitnodiging versturen is niet gelukt."));
    return {...result,email,name:body.displayName,departmentId,sent:result.emailSent===true,status:result.invitation?.status||"pending"};
  }
  function route(app){
    try{
      if(window.parent && window.parent !== window && typeof window.parent.Router?.loadApp === "function"){
        window.parent.Router.loadApp(app);
        return;
      }
    }catch(_error){}
    try{
      if(/^afdelingsplanning/.test(String(app || "")) && window.CWS_CompletePromptLayers?.render){
        const url = new URL(window.location.href);
        url.searchParams.set("app", app);
        window.history.replaceState(null, "", url);
        if(window.frameElement) window.frameElement.dataset.activeApp = app;
        window.CWS_CompletePromptLayers.render();
        return;
      }
    }catch(_error){}
    try{
      if(app) window.location.href = `${window.location.pathname}?app=${encodeURIComponent(app)}`;
    }catch(_error){}
  }

  window.CWS_InteractivePlanning = {
    marker:"CWS_INTERACTIVE_PLANNING_V190",
    conflictTypes:CONFLICT_TYPES,
    resourceTypes:RESOURCE_TYPES,
    days:DAYS,
    esc,
    norm,
    round,
    cws,
    state,
    currentUser,
    isDepartmentPlanner,
    canEdit,
    canEditDepartment,
    canEditGeneral,
    canInvite,
    projects,
    resources,
    departments,
    reportDepartments,
    departmentLabel,
    projectName,
    weekDays,
    availableByDeptDay,
    isNonWorkingDate,
    assignmentsFromGantt,
    weekAssignments,
    workQueue,
    validDate,
    shiftPlanningDate,
    isoWeekStart,
    isoWeekMeta,
    ownEmployees,
    ownAssignments,
    scenarioAllocations,
    timeMinutes,
    overlaps,
    transportConflict,
    movePlanningAssignment,
    conflicts,
    openModal,
    showContextMenu,
    bindLongPress,
    printHtml,
    createInvite,
    route
  };
})();
