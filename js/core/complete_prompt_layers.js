var CWSL = (typeof window!=="undefined"&&window.CWSLocale) || {t:s=>s,html:(s,...v)=>typeof s==="string"?s:s.reduce((a,p,i)=>a+(i?String(v[i-1]??""):"")+p,""),text:(s,...v)=>typeof s==="string"?s:s.reduce((a,p,i)=>a+(i?String(v[i-1]??""):"")+p,""),locale:()=>"nl-NL",get:()=>"nl",url:s=>s};
(function(){
  "use strict";

  const CP = () => window.CWS_InteractivePlanning;
  const $ = (s, r=document) => r.querySelector(s);
  const $$ = (s, r=document) => Array.from(r.querySelectorAll(s));
  const esc = v => CP().esc(v);
  const norm = v => CP().norm(v);
  const pad = n => String(n).padStart(2, "0");
  const moduleName = () => document.body.dataset.cpModule || "afdelingsplanning";
  const root = () => document.getElementById("cpRoot");
  const queueView={search:"",filter:"all",department:""};
  function deptColor(id,st=state()){
    const entry=(CP().cws()?.departments?.list?.(st)||[]).find(d=>norm(d.id)===norm(id)||norm(d.name)===norm(id));
    const shared=CP().cws()?.departments?.color?.(id,st);if(shared)return shared;
    const value=String(entry?.color||"");return /^#[0-9a-f]{6}$/i.test(value)?value:"#176be8";
  }
  function nonWorking(dateIso){return CP().isNonWorkingDate(state(),dateIso);}


  const PERMISSIONS = [
    ["view_projects", CWSL.t("Projecten zien")],
    ["edit_projects", CWSL.t("Projecten wijzigen")],
    ["view_planning", CWSL.t("Planning zien")],
    ["edit_planning", CWSL.t("Planning wijzigen")],
    ["planning_assign", CWSL.t("Werk toewijzen")],
    ["invite_employee", CWSL.t("Medewerkers uitnodigen")],
    ["view_resources", CWSL.t("Resources zien")],
    ["view_own_work", CWSL.t("Eigen werk")],
    ["admin_settings", CWSL.t("Beheer")],
    ["print_export", CWSL.t("Print/export")]
  ];

  const ROLE_TEMPLATE = {
    admin: { name:"Admin", permissions:["*"] },
    planner: { name:"Planner", permissions:["view_projects","edit_projects","view_planning","edit_planning","planning_assign","invite_employee","view_resources","auto_plan","view_reports","audit_view","import_data","print_export"] },
    afdelingsplanner: { name:"Afdelingsplanner", permissions:["view_projects","view_planning","edit_planning","planning_assign","view_resources","view_reports","print_export"] },
    projectleider: { name:"Projectleider", permissions:["view_projects","edit_projects_limited","view_planning","view_reports","print_export"] },
    medewerker_viewer: { name:"Medewerker viewer", permissions:["view_own_work","view_planning_readonly","print_export"] },
    extern_viewer: { name:"Extern viewer", permissions:["view_shared_readonly","print_export"] },
    viewer: { name:"Viewer", permissions:["view_projects","view_planning","view_reports"] }
  };

  function state(){ return CP().state(); }
  function todayIso(){ const d=new Date(); return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`; }
  function toDate(iso){
    const date = new Date(`${String(iso || todayIso()).slice(0, 10)}T00:00:00Z`);
    return Number.isNaN(date.getTime()) ? new Date(`${todayIso()}T00:00:00Z`) : date;
  }
  function iso(date){ return date.toISOString().slice(0, 10); }
  function addDaysIso(dateIso, amount){
    const date = toDate(dateIso);
    date.setUTCDate(date.getUTCDate() + amount);
    return iso(date);
  }
  function startOfWeekIso(dateIso){
    const date = toDate(dateIso);
    const day = date.getUTCDay() || 7;
    date.setUTCDate(date.getUTCDate() - day + 1);
    return iso(date);
  }
  function isoWeekMeta(dateIso){
    const date = toDate(dateIso);
    date.setUTCHours(0, 0, 0, 0);
    date.setUTCDate(date.getUTCDate() + 3 - ((date.getUTCDay() + 6) % 7));
    const week1 = new Date(Date.UTC(date.getUTCFullYear(), 0, 4));
    const week = 1 + Math.round(((date.getTime() - week1.getTime()) / 86400000 - 3 + ((week1.getUTCDay() + 6) % 7)) / 7);
    return { year:date.getUTCFullYear(), week };
  }
  function fmtDate(dateIso){
    const value = String(dateIso || "");
    return /^\d{4}-\d{2}-\d{2}/.test(value)?new Date(value.slice(0,10)+'T12:00:00Z').toLocaleDateString(CWSL.locale(),{day:'2-digit',month:'2-digit',year:'numeric',timeZone:'UTC'}):value;
  }
  function hourEnd(startTime, hours){
    const [h, m] = String(startTime || "08:00").split(":").map(Number);
    const start = (Number.isFinite(h) ? h : 8) * 60 + (Number.isFinite(m) ? m : 0);
    const end = start + Math.round(Number(hours) * 60);
    return `${pad(Math.floor(end / 60))}:${pad(end % 60)}`;
  }
  function notify(message){
    try{ window.UI?.toast?.(message); return; }catch(_error){}
    try{ window.parent?.UI?.toast?.(message); }catch(_error){}
  }
  function shell(title, subtitle, body, options = {}){
    const tabs = options.tabs ? CWSL.html`<div class="cp-tabs no-print">${options.tabs}</div>` : "";
    root().innerHTML = CWSL.html`<section class="cp-shell" data-cp-shell="${esc(moduleName())}">
      <header class="cp-head">
        <div><h1>${esc(title)}</h1><p>${esc(subtitle)}</p></div>
        <div class="cp-row no-print">${options.actions || ""}</div>
      </header>
      ${tabs}
      <main class="cp-content">${body}</main>
    </section>`;
  }
  function btn(label, attrs = "", cls = ""){
    return CWSL.html`<button class="cp-btn ${cls}" type="button" ${attrs}>${esc(label)}</button>`;
  }
  function table(headers, rows, attrs = ""){
    return CWSL.html`<div class="cp-scroll" ${attrs}><table class="cp-table"><thead><tr>${headers.map(h => CWSL.html`<th>${esc(h)}</th>`).join("")}</tr></thead><tbody>${rows.join("") || CWSL.html`<tr><td colspan="${headers.length}" class="cp-muted">Geen gegevens gevonden in de huidige planning.</td></tr>`}</tbody></table></div>`;
  }
  function projectLabel(projectId){
    const st = state();
    const p = st.projects?.byId?.[projectId] || {};
    return [p.nr || projectId, p.name].filter(Boolean).join(" - ");
  }
  function selectedDept(st = state()){
    return displayDept(st.ui?.departmentPlanningDept,st);
  }
  function displayDept(value,st=state()){const api=CP().cws()?.departments;return String(api?.displayId?api.displayId(value,st):api?.resolve?.(value,st)||'');}
  function allAssignments(st = state()){
    return CP().assignmentsFromGantt(st).filter(a => a.date).sort((a, b) => String(a.date).localeCompare(String(b.date)) || String(a.startTime || "").localeCompare(String(b.startTime || "")));
  }
  function visibleAssignments(st = state(), list = allAssignments(st)){
    const dept = selectedDept(st);
    const resource=String(st.ui?.departmentPlanningResource||"");
    return list.filter(a=>(!dept||displayDept(a.departmentId,st)===dept)&&(!resource||(a.employeeIds||[]).map(String).includes(resource)));
  }
  function planningAnchorDate(st = state()){
    const explicit = String(st.ui?.departmentPlanningDate || "").slice(0, 10);
    if(/^\d{4}-\d{2}-\d{2}$/.test(explicit)) return explicit;
    const weekDates = new Set(CP().weekDays(st).map(d => d.date));
    if(weekDates.has(todayIso())) return todayIso();
    return CP().weekDays(st)[0]?.date || todayIso();
  }
  function weekDaysFromAnchor(st = state()){
    const start = startOfWeekIso(planningAnchorDate(st));
    return CP().days.map((label, index) => ({ label, date:addDaysIso(start, index), index }));
  }
  function mutateUi(mutator, reason){
    if(CP().cws()?.setUi){ CP().cws().setUi(mutator); return; }
    CP().cws()?.setState?.(draft => {
      draft.ui = draft.ui || {};
      mutator(draft.ui);
      return draft;
    }, { userAction:false, reason, persistLocal:false });
  }
  function setPlanningDate(dateIso){
    const date = CP().validDate(dateIso) ? dateIso : todayIso();
    const week = isoWeekMeta(date);
    mutateUi(ui => {
      ui.departmentPlanningDate = date;
      ui.week = { year:week.year, week:week.week };
    }, "department-planning-date");
  }
  function setPlanningTab(tab){
    mutateUi(ui => { ui.departmentPlanningTab = tab; }, "department-planning-tab");
  }
  function setPlanningDept(dept){
    mutateUi(ui => { ui.departmentPlanningDept = dept || ""; }, "department-planning-dept");
  }
  function routeTab(appId, label, active){
    return btn(label, `data-route="${appId}"`, active ? "active" : "");
  }
  function activePlanningTab(){
    const fromQuery = new URLSearchParams(location.search).get("app") || "";
    const fromFrame = window.frameElement?.dataset?.activeApp || "";
    const fromParent = (() => { try{ return window.parent?.Router?.getActiveApp?.() || ""; }catch(_){ return ""; } })();
    const app = fromQuery || fromFrame || fromParent;
    if(app.includes("dag")) return "dag";
    if(app.includes("week")) return "week";
    if(app.includes("maand")) return "maand";
    return state().ui?.departmentPlanningTab || "maand";
  }
  function planningToolbar(tab){
    const st=state(),anchor=planningAnchorDate(st),dept=selectedDept(st),resource=st.ui?.departmentPlanningResource||"";
    const deptOptions=CWSL.html('<option value="">Alle afdelingen</option>')+CP().reportDepartments(st).map(d=>CWSL.html`<option value="${esc(d)}" ${norm(d)===norm(dept)?"selected":""}>${esc(CP().departmentLabel(d,st))}</option>`).join("");
    const resourceOptions=CWSL.html('<option value="">Alle resources</option>')+CP().resources(st).filter(r=>!dept||displayDept(r.dept,st)===dept).map(r=>CWSL.html`<option value="${esc(r.id)}" ${String(r.id)===String(resource)?"selected":""}>${esc(r.name||r.id)}</option>`).join("");
    const month=toDate(anchor).toLocaleDateString(CWSL.locale(),{month:"long",year:"numeric",timeZone:"UTC"}),week=isoWeekMeta(anchor);
    const label=tab==="maand"?month:tab==="week"?CWSL.text`Week ${week.week} · ${week.year}`:toDate(anchor).toLocaleDateString(CWSL.locale(),{weekday:"long",day:"numeric",month:"long",year:"numeric",timeZone:"UTC"});
    return CWSL.html`<section class="cp-planning-toolbar no-print"><div class="cp-row">
      <select class="cp-select" data-planning-dept aria-label="Afdeling">${deptOptions}</select>
      <select class="cp-select" data-planning-resource aria-label="Resource">${resourceOptions}</select>
      <div class="cp-period-tabs">${["maand","week","dag"].map(v=>routeTab('afdelingsplanning-'+v,CWSL.t(v[0].toUpperCase()+v.slice(1)),v===tab)).join("")}</div>
      <span class="cp-spacer"></span>${btn("‹","data-plan-shift='-1' aria-label='Vorige periode'")}<input class="cp-input" type="date" data-planning-date value="${esc(anchor)}" aria-label="Planningsdatum">${btn(CWSL.t("Vandaag"),"data-plan-today")}${btn("›","data-plan-shift='1' aria-label='Volgende periode'")}${btn(CWSL.t("+ Taak"),"data-add-planning","primary")}
    </div></section><div class="cp-period-title"><h2>${esc(label)}</h2><span>${visibleAssignments(st).length} planningregels · ${CP().workQueue(st).length} in werkvoorraad</span></div>`;
  }
  function assignmentMatchesRow(assignment, row){
    const ids = assignment.employeeIds || [];
    if(row.isDept) return !ids.length && displayDept(assignment.departmentId) === displayDept(row.dept);
    return ids.map(String).includes(String(row.id));
  }
  function resourceRows(st = state()){
    const dept = selectedDept(st);
    const depts = dept ? [dept] : CP().reportDepartments(st);
    const deptRows = depts.map(d => ({ id:`dept:${d}`, name:`Afdeling ${CP().departmentLabel(d,st)}`, dept:d, type:"afdeling", isDept:true }));
    const employees = CP().resources(st, "employee").filter(r => !dept || displayDept(r.dept,st) === dept);
    const visible = visibleAssignments(st), employeeIds = new Set(employees.map(r=>String(r.id)));
    if(!dept && visible.some(a=>!displayDept(a.departmentId,st) && !(a.employeeIds || []).length)) deptRows.unshift({id:"dept:",name:CWSL.t("Zonder afdeling"),dept:"",type:"afdeling",isDept:true});
    visible.forEach(a=>(a.employeeIds || []).forEach(id=>{
      if(employeeIds.has(String(id)))return;
      employees.push({id,name:`Medewerker ${id} · koppeling controleren`,dept:a.departmentId || "",type:"employee"});employeeIds.add(String(id));
    }));
    return deptRows.concat(employees);
  }
  function taskBlock(a, cls = ""){
    return CWSL.html`<span class="cp-task ${cls}" style="--task-color:${deptColor(a.departmentId)}" draggable="${CP().canEditDepartment(a.departmentId)}" data-assignment-id="${esc(a.id)}" data-project-id="${esc(a.projectId || "")}" data-task-title="${esc(a.title || "")}" title="Klik voor details">
      <strong>${esc(a.title || CWSL.t("Taak"))}</strong><br>
      <span class="cp-muted">${esc(a.startTime || CWSL.t("Tijd nog te bepalen"))} | ${esc(projectLabel(a.projectId))} | ${esc(CP().departmentLabel(a.departmentId))} | ${esc(a.hours || 0)}u</span>
    </span>`;
  }
  function queueBlock(q){
    return CWSL.html`<span class="cp-task warn" draggable="${CP().canEditDepartment(q.departmentId)}" data-queue-id="${esc(q.id)}" title="Klik om te plannen">
      <strong>${esc(q.title)}</strong><br>
      <span class="cp-muted">${esc(projectLabel(q.projectId))} | ${esc(q.hours || 0)}u | ${esc(q.status || CWSL.t("nog te plannen"))}</span>
    </span>`;
  }

  function renderPlanning(){
    const tab=activePlanningTab();
    const actions=routeTab("werkvoorraad",CWSL.t("Werkvoorraad"),false)+routeTab("resources",CWSL.t("Resources"),false)+routeTab("conflicten",CWSL.t("Conflicten"),false)+btn(CWSL.t("Planningcheck"),"data-run-planning-check")+btn(CWSL.t("What-if"),"data-open-scenario")+btn(CWSL.t("Print"),"data-print-current");
    shell(CWSL.t("Afdelingsplanning"),CWSL.t("Maand, week en dag per afdeling en resource"),planningToolbar(tab)+(tab==="dag"?dayPlanning():tab==="week"?weekPlanning():monthPlanning()),{actions});bindCommon();
  }
  function monthPlanning(){
    const st=state(),anchor=planningAnchorDate(st),monthStart=anchor.slice(0,7)+"-01",weekStart=st.settings?.preferences?.weekStart===0?0:1,offset=(toDate(monthStart).getUTCDay()-weekStart+7)%7,first=addDaysIso(monthStart,-offset),last=new Date(Date.UTC(+anchor.slice(0,4),+anchor.slice(5,7),0));
    const count=Math.ceil((offset+last.getUTCDate())/7)*7;
    const assignments=visibleAssignments(st),depts=selectedDept(st)?[selectedDept(st)]:CP().reportDepartments(st);
    const headers=(weekStart===0?["Zo","Ma","Di","Wo","Do","Vr","Za"]:["Ma","Di","Wo","Do","Vr","Za","Zo"]).map(d=>CWSL.html`<div class="cp-month-weekday">${CWSL.t(d)}</div>`).join("");
    const days=Array.from({length:count},(_,i)=>{
      const dateIso=addDaysIso(first,i),items=assignments.filter(a=>a.date===dateIso),closed=nonWorking(dateIso),outside=dateIso.slice(0,7)!==anchor.slice(0,7),weekend=[0,6].includes(toDate(dateIso).getUTCDay());
      const planned=items.reduce((sum,a)=>sum+Number(a.hours||0),0),available=depts.reduce((sum,d)=>sum+CP().availableByDeptDay(st,d,dateIso),0);
      const preview=items.slice(0,4).map(a=>CWSL.html`<span class="cp-month-task" style="--task-color:${deptColor(a.departmentId,st)}" title="${esc(projectLabel(a.projectId)+' · '+a.title+' · '+a.hours+CWSL.t(' u'))}">${esc(st.projects?.byId?.[a.projectId]?.nr||a.projectId)} · ${esc(a.title||CWSL.t("Taak"))}</span>`).join("");
      return CWSL.html`<button class="cp-day${closed?" nonwork":""}${weekend?" weekend":""}${outside?" outside-month":""}${dateIso===todayIso()?" today":""}" data-day-date="${dateIso}" aria-label="${esc(fmtDate(dateIso)+', '+items.length+CWSL.t(' taken, ')+planned+CWSL.t(' uur gepland')+(closed?CWSL.t(', niet planbaar'):''))}" type="button"><span class="cp-day-title">${Number(dateIso.slice(8))}</span><span class="cp-day-mini">${preview}${items.length>4?CWSL.html`<span class="cp-month-more">+ ${items.length-4} meer</span>`:""}</span><span class="cp-day-load" title="${esc(planned+CWSL.t(' u gepland / ')+available+CWSL.t(' u beschikbaar'))}">${items.length?`${CP().round(planned)} u · ${items.length} taken`:""}</span></button>`;
    }).join("");
    return CWSL.html`<div class="cp-calendar-scroll"><div class="cp-month-heading">${headers}</div><div class="cp-month">${days}</div></div>`;
  }
  function weekPlanning(){
    const st = state();
    const days = weekDaysFromAnchor(st);
    const assignments = visibleAssignments(st);
    const rowsData = resourceRows(st).filter(r=>!st.ui?.departmentPlanningResource||String(r.id)===String(st.ui.departmentPlanningResource));
    const conflicts = CP().conflicts(st);
    const header = CWSL.html`<div class="cp-headcell">Resource / team</div>${days.map(d => CWSL.html`<div class="cp-headcell">${esc(d.label)}<br><span class="cp-muted">${esc(fmtDate(d.date).slice(0, 5))}</span></div>`).join("")}`;
    const rows = rowsData.map(row => {
      const cells = days.map(day => {
        const items = assignments.filter(a => a.date === day.date && assignmentMatchesRow(a, row));
        const conflict = conflicts.some(c => c.date === day.date && (!c.departmentId || norm(c.departmentId) === norm(row.dept)));
        return CWSL.html`<div class="cp-cell cp-clickable" data-drop-date="${esc(day.date)}" data-resource-id="${esc(row.isDept ? "" : row.id || "")}" data-row-dept="${esc(row.dept || "")}">${items.map(a => taskBlock(a, conflict ? "conflict" : "")).join("") || CWSL.html`<span class="cp-empty-slot">+ plannen</span>`}</div>`;
      }).join("");
      return CWSL.html`<div class="cp-cell"><strong>${esc(row.name || row.id)}</strong><br><span class="cp-muted">${esc(row.type || "resource")} | ${esc(CP().departmentLabel(row.dept))}</span></div>${cells}`;
    }).join("");
    const queue = CP().workQueue(st).map(queueBlock).join("") || CWSL.html`<p class="cp-muted">Geen werkvoorraad buiten planning gevonden.</p>`;
    return CWSL.html`<div class="cp-scroll cp-week-scroll"><div class="cp-week">${header}${rows}</div></div><details class="cp-card cp-planning-queue"><summary>Werkvoorraad · klik of sleep naar een dag en resource</summary>${queue}</details>`;
  }
  function dayPlanning(){
    const st = state();
    const day = planningAnchorDate(st);
    const rowsData = resourceRows(st).filter(r=>!st.ui?.departmentPlanningResource||String(r.id)===String(st.ui.departmentPlanningResource));
    const assignments = visibleAssignments(st).filter(a => a.date === day);
    const dayResources = rowsData.length ? rowsData : [{ id:"", name:CWSL.t("Geen resources ingericht"), type:"resource", dept:"" }];
    const minWidth = Math.max(420, 92 + dayResources.length * 165);
    const gridStyle = `grid-template-columns:92px repeat(${dayResources.length},minmax(165px,1fr));min-width:${minWidth}px`;
    const header = CWSL.html`<div class="cp-headcell">Tijd</div>${dayResources.map(r => CWSL.html`<div class="cp-headcell">${esc(r.name || r.id)}<br><span class="cp-muted">${esc(r.type || "employee")}</span></div>`).join("")}`;
    const rows = [CWSL.html`<div class="cp-cell cp-time">Tijd te bepalen</div>`];
    dayResources.forEach(r => rows.push(CWSL.html`<div class="cp-cell">${assignments.filter(a => CP().timeMinutes(a.startTime) === null && assignmentMatchesRow(a,r)).map(a => taskBlock(a)).join("") || "—"}</div>`));
    const actualHours = assignments.map(a => CP().timeMinutes(a.startTime)).filter(v => v !== null).map(v => Math.floor(v / 60));
    const firstHour = Math.min(6, ...actualHours), lastHour = Math.max(18, ...actualHours);
    for(let hour = firstHour; hour <= lastHour; hour += 1){
      rows.push(CWSL.html`<div class="cp-cell cp-time ${day === todayIso() && hour === new Date().getHours() ? "cp-now" : ""}">${pad(hour)}:00</div>`);
      dayResources.forEach(r => {
        const time = `${pad(hour)}:00`;
        const items = assignments.filter(a => CP().timeMinutes(a.startTime) !== null && Math.floor(CP().timeMinutes(a.startTime) / 60) === hour && assignmentMatchesRow(a, r));
        rows.push(CWSL.html`<div class="cp-cell cp-clickable" data-drop-date="${esc(day)}" data-drop-time="${time}" data-resource-id="${esc(r.isDept ? "" : r.id || "")}" data-row-dept="${esc(r.dept || "")}">${items.map(a => taskBlock(a)).join("") || CWSL.html`<span class="cp-empty-slot">+ plannen</span>`}</div>`);
      });
    }
    return CWSL.html`<article class="cp-card cp-day-summary"><h2>${esc(fmtDate(day))}</h2><p class="cp-muted">${assignments.length} regels zichtbaar. Klik een leeg vak om direct te plannen.</p></article><div class="cp-scroll-hint">Horizontaal scrollen voor meer resources</div><div class="cp-scroll"><div class="cp-dayplan" style="${gridStyle}">${header}${rows.join("")}</div></div>`;
  }

  function renderWorkload(){
    queueView.department=displayDept(queueView.department);
    const all=CP().workQueue(state()),columns=[{key:"project",label:CWSL.t("Project"),visible:true},{key:"title",label:CWSL.t("Taak"),visible:true},{key:"department",label:CWSL.t("Afdeling"),visible:true},{key:"hours",label:CWSL.t("Uren"),visible:true},{key:"reason",label:CWSL.t("Reden"),visible:true},{key:"status",label:CWSL.t("Status"),visible:true}];
    let visibleColumns=window.UI.getTableColumns?.('workqueue',columns)||columns;
    const csvRows=keys=>[[...columns.map(c=>c.label)],...all.filter(q=>!keys||keys.includes(String(q.id))).map(q=>[projectLabel(q.projectId),q.title,CP().departmentLabel(q.departmentId),q.hours,q.reason,q.status])];
    const filters=[["all",CWSL.t("Alle")],["date",CWSL.t("Geen datum")],["resource",CWSL.t("Geen resource")],["blocked",CWSL.t("Geblokkeerd")],["today",CWSL.t("Vandaag")],["week",CWSL.t("Deze week")],["late",CWSL.t("Te laat")],["material",CWSL.t("Wacht op materiaal")],["drawing",CWSL.t("Wacht op tekening")]];
    const deptOptions=CWSL.html('<option value="">Alle afdelingen</option>')+CP().reportDepartments(state()).map(d=>CWSL.html`<option value="${esc(d)}" ${norm(d)===norm(queueView.department)?"selected":""}>${esc(CP().departmentLabel(d))}</option>`).join("");
    shell(CWSL.t("Werkvoorraad"),CWSL.t("Nog te plannen werk, blokkades en ontbrekende resources"),CWSL.html`<div class="cp-list-toolbar no-print"><input class="cp-input" data-queue-search placeholder="Zoek taak, fase of project" aria-label="Werkvoorraad doorzoeken" value="${esc(queueView.search)}"><select class="cp-select" data-queue-department aria-label="Afdeling filteren">${deptOptions}</select>${btn(CWSL.t("Kolommen"),"data-queue-columns")}<span class="cp-spacer"></span>${btn(CWSL.t("Exporteren"),"data-queue-export")}</div><div class="cp-filter-tabs no-print">${filters.map(([id,label])=>btn(label,`data-queue-filter="${id}"`,queueView.filter===id?"active":"")).join("")}</div><div data-queue-selection></div><div class="cp-scroll"><table class="cp-table" data-queue-table><thead><tr></tr></thead><tbody></tbody></table></div><div class="cp-table-footer" data-queue-count></div>`,{actions:btn(CWSL.t("Planning toevoegen"),"data-add-planning","primary")+btn(CWSL.t("Print werkvoorraad"),"data-print-current")});
    let visible=[],selection=null;
    const matches=q=>{
      const search=norm(queueView.search),filter=queueView.filter;
      if(search&&!norm([projectLabel(q.projectId),q.title,q.reason,q.departmentId].join(" ")).includes(search))return false;
      if(queueView.department&&displayDept(q.departmentId)!==queueView.department)return false;
      return filter==="all"||filter==="date"&&!q.date||filter==="resource"&&!q.resourceId||filter==="blocked"&&/blok/i.test(q.status)||filter==="today"&&q.deadline===todayIso()||filter==="week"&&q.deadline>=startOfWeekIso(todayIso())&&q.deadline<=addDaysIso(startOfWeekIso(todayIso()),6)||filter==="late"&&q.deadline&&q.deadline<todayIso()||filter==="material"&&/materiaal/i.test(q.reason)||filter==="drawing"&&/tekening/i.test(q.reason);
    };
    const refresh=()=>{
      visible=all.filter(matches);const cols=visibleColumns.filter(c=>c.visible!==false),table=$("[data-queue-table]");
      table.tHead.innerHTML=CWSL.html('<tr>')+cols.map(c=>CWSL.html`<th>${esc(c.label)}</th>`).join("")+CWSL.html('<th class="no-print">Acties</th></tr>');
      table.tBodies[0].innerHTML=visible.map(q=>{const values={project:CWSL.html`<button class="cp-link" data-queue-open="${esc(q.id)}">${esc(state().projects?.byId?.[q.projectId]?.nr||q.projectId)}</button>`,title:esc(q.title),department:CWSL.html`<span class="cp-department-dot" style="background:${deptColor(q.departmentId)}"></span>${esc(CP().departmentLabel(q.departmentId))}`,hours:esc(q.hours)+" u",reason:esc(q.reason),status:CWSL.html`<span class="cp-pill ${/blok/i.test(q.status)?"red":"orange"}">${esc(q.status)}</span>`};return CWSL.html`<tr data-cws-row-key="${esc(q.id)}" draggable="${CP().canEditDepartment(q.departmentId)}">${cols.map(c=>CWSL.html`<td>${values[c.key]||""}</td>`).join("")}<td class="no-print">${btn(CWSL.t("Plannen"),`data-queue-plan="${esc(q.id)}" ${CP().canEditDepartment(q.departmentId)?"":"disabled"}`)}</td></tr>`;}).join("")||CWSL.html`<tr><td colspan="${cols.length+1}" class="cp-muted">Geen werkvoorraad voor deze selectie.</td></tr>`;
      $("[data-queue-count]").textContent=CWSL.text`${visible.length} zichtbare taken · ${all.length} totaal`;
      table.querySelectorAll('[data-queue-open]').forEach(b=>b.onclick=()=>openQueueDetail(b.dataset.queueOpen));table.querySelectorAll('[data-queue-plan]').forEach(b=>b.onclick=()=>openAssignmentModal(planningAnchorDate(),"",b.dataset.queuePlan));
      table.querySelectorAll('tr[data-cws-row-key]').forEach(row=>row.ondragstart=e=>{if(e.target.closest('button,input'))return e.preventDefault();e.dataTransfer.setData('text/cws-queue',row.dataset.cwsRowKey);});
      selection?.refresh();
    };
    refresh();selection=window.UI.attachTableSelection({table:$("[data-queue-table]"),toolbarHost:$("[data-queue-selection]"),getAllKeys:()=>all.map(q=>String(q.id)),getRowLabel:id=>all.find(q=>q.id===id)?.title||id,getExportRows:csvRows,filename:"werkvoorraad-selectie.csv",onEdit:openQueueDetail,editLabel:"Taak openen"});
    $("[data-queue-search]").oninput=e=>{queueView.search=e.target.value;refresh();};$("[data-queue-department]").onchange=e=>{queueView.department=e.target.value;refresh();};
    $$('[data-queue-filter]').forEach(b=>b.onclick=()=>{queueView.filter=b.dataset.queueFilter;$$('[data-queue-filter]').forEach(x=>x.classList.toggle('active',x===b));refresh();});
    $("[data-queue-export]").onclick=()=>window.UI.downloadCSV("werkvoorraad.csv",csvRows(visible.map(q=>q.id)));
    $("[data-queue-columns]").onclick=()=>window.UI.openColumnWizard({tableKey:"workqueue",columns:visibleColumns,onApply:cols=>{visibleColumns=cols;refresh();}});
    bindCommon();
    $("[data-print-current]").onclick=()=>window.UI.printTable({key:'workqueue',title:CWSL.t('Werkvoorraad'),subtitle:[filters.find(([id])=>id===queueView.filter)?.[1],queueView.search?`Zoekfilter: ${queueView.search}`:''].filter(Boolean).join(' · '),columns:visibleColumns.filter(c=>c.visible!==false).map(c=>({key:c.key,label:c.label})),rows:visible.map(q=>({id:q.id,departmentId:q.departmentId,hours:Number(q.hours)||0,values:{project:projectLabel(q.projectId),title:q.title,department:CP().departmentLabel(q.departmentId),hours:q.hours,reason:q.reason,status:q.status}})),selectedIds:selection?.getSelectedKeys?.()||[],departments:CP().reportDepartments(state()).map(id=>({id,name:CP().departmentLabel(id)})),summary:rows=>CWSL.text`${rows.length} taken · ${CP().round(rows.reduce((sum,row)=>sum+row.hours,0))} uur in werkvoorraad`});
  }
  const resourceView={search:"",department:""},conflictView={search:"",department:"",status:"open"};
  let appliedResourceTarget="";
  try{appliedResourceTarget=sessionStorage.getItem("cws.resources.r03.search-target")||"";}catch(_){}
  const resourceTypeName=type=>{const label={employee:"Medewerker",equipment:"Materieel",tool:"Gereedschap",afdeling:"Afdeling"}[type];return label?CWSL.t(label):type||CWSL.t("Medewerker");};
  const conflictTypeName=type=>({OVER_CAPACITY:"Capaciteit",DOUBLE_BOOKING:"Dubbel ingepland",RESOURCE_OVERLAP:"Dubbel ingepland",NON_WORKING_DAY:"Niet-werkbare dag",RESOURCE_UNAVAILABLE:"Beschikbaarheid",EMPLOYEE_UNAVAILABLE:"Beschikbaarheid",DEPENDENCY_BLOCKED:"Afhankelijkheid",DEPENDENCY_NOT_DONE:"Afhankelijkheid",DRAWING_NOT_RELEASED:"Tekening niet vrijgegeven",MATERIAL_NOT_AVAILABLE:"Materiaal ontbreekt",MISSING_EQUIPMENT:"Materieel ontbreekt",MISSING_TOOL:"Gereedschap ontbreekt",OUTSIDE_GANTT_RANGE:"Buiten taakperiode",OUTSIDE_WORKING_HOURS:"Buiten werktijd",TASK_OVERDUE:"Taak verlopen",UNSCHEDULED_HOURS:"Ongeplande uren",MISSING_RESOURCE:"Geen resource",MISSING_DATE:"Geen datum",D1_SYNC_RISK:"Opslaan",BLOCKED_TASK:"Geblokkeerd",MATERIAL_WAIT:"Materiaal",DRAWING_WAIT:"Tekening"}[type]||String(type||"").toLowerCase().replace(/_/g," ").replace(/^./,c=>c.toUpperCase()));
  function resourceAvailability(resource){
    if(resource.type!=="employee")return resource.availability||resource.status||(resource.active===false?"Niet beschikbaar":"Beschikbaar");
    const st=state(),start=CP().isoWeekStart(st.ui.week.year,st.ui.week.week);let hours=0;
    for(let i=0;i<7;i++){const day=new Date(start);day.setUTCDate(day.getUTCDate()+i);const dateIso=day.toISOString().slice(0,10),wd=day.getUTCDay()||7;
      if(resource.active===false||CP().cws()?.calendar?.isEmployeeNonWorkingDate?.(st,resource,dateIso))continue;
      hours+=Math.max(0,Number(resource[["ma","di","wo","do","vr","za","zo"][wd-1]]??resource.daily??0)||0);
    }
    return CWSL.text`${CP().round(hours)} u / week`;
  }
  const fullListPrintRenderers=new WeakMap();
  function renderDataList({title,subtitle,key,rows,columns,view,tabs="",actions="",open,actionLabel="Details",rowAttributes=()=>"",filter=()=>true,pageSize=0}){
    view.department=displayDept(view.department);
    const saved=window.UI.getTableColumns?.(key,state().ui?.tableColumns?.[key]);let cols=Array.isArray(saved)?saved:columns,visible=[],selection;
    let currentPage=0;
    // Keep Array.find's first-ID semantics without scanning every row for each selection label.
    const rowsById=new Map();for(const row of rows){const id=String(row.id);if(!rowsById.has(id))rowsById.set(id,row);}
    const textValue=(row,column)=>String(column.value(row)??""),csv=keys=>[columns.map(c=>c.label),...rows.filter(row=>!keys||keys.includes(String(row.id))).map(row=>columns.map(c=>textValue(row,c)))];
    const departments=CP().departments(state()),options=CWSL.html('<option value="">Alle afdelingen</option>')+departments.map(d=>CWSL.html`<option value="${esc(d)}" ${view.department===d?"selected":""}>${esc(CP().departmentLabel(d))}</option>`).join("");
    shell(title,subtitle,CWSL.html`<div class="cp-list-toolbar no-print"><input class="cp-input" data-list-query aria-label="${esc(title)} doorzoeken" placeholder="${key==='resources'?'Zoek naam, type of afdeling':'Zoek oorzaak, project of resource'}" value="${esc(view.search)}"><select class="cp-select" data-list-department aria-label="Afdeling filteren">${options}</select>${btn(CWSL.t("Kolommen"),"data-list-columns")}<span class="cp-spacer"></span>${btn(CWSL.t("Exporteren"),"data-list-export")}</div><div class="cp-filter-tabs no-print">${tabs}</div><div data-list-selection></div><div class="cp-scroll"><table class="cp-table" data-list-table><thead></thead><tbody></tbody></table></div><div class="cp-table-footer" data-list-count></div>`,{actions});
    const shownColumns=()=>cols.filter(c=>c.visible!==false).map(c=>({...c,definition:columns.find(x=>x.key===c.key)})).filter(c=>c.definition);
    const cells=(row,shown)=>shown.map(c=>CWSL.html('<td>')+(c.definition.html?c.definition.html(row):esc(textValue(row,c.definition)))+'</td>').join('');
    const refresh=()=>{
      const query=norm(view.search),department=norm(CP().departmentLabel(view.department));
      visible=rows.filter(row=>filter(row)&&(!view.department||norm(CP().departmentLabel(row.departmentId||row.dept))===department)&&(!query||norm(columns.map(c=>textValue(row,c)).join(" ")).includes(query)));
      const shown=shownColumns(),table=$("[data-list-table]");
      currentPage=pageSize?Math.max(0,Math.min(currentPage,Math.ceil(visible.length/pageSize)-1)):0;
      const start=pageSize?currentPage*pageSize:0,pageRows=pageSize?visible.slice(start,start+pageSize):visible;
      table.tHead.innerHTML=CWSL.html('<tr>')+shown.map(c=>CWSL.html('<th>')+esc(c.label)+'</th>').join('')+CWSL.html('<th class="no-print">Actie</th></tr>');
      table.tBodies[0].innerHTML=pageRows.map(row=>CWSL.html`<tr data-cws-row-key="${esc(row.id)}" ${rowAttributes(row)}>${cells(row,shown)}<td class="no-print">${btn(actionLabel,`data-list-open="${esc(row.id)}"`)}</td></tr>`).join('')||CWSL.html`<tr><td colspan="${shown.length+1}" class="cp-muted">Geen gegevens voor deze selectie.</td></tr>`;
      const footer=$("[data-list-count]");
      if(pageSize){
        footer.innerHTML=CWSL.html`<div class="cp-row"><span data-list-range role="status" aria-live="polite">${visible.length?start+1:0}–${Math.min(start+pageSize,visible.length)} van ${visible.length}</span><span class="cp-spacer"></span><nav class="cp-row no-print" aria-label="Pagina's met conflicten">${btn(CWSL.t("Vorige pagina"),`data-list-prev ${currentPage===0?'disabled':''}`)}${btn(CWSL.t("Volgende pagina"),`data-list-next ${start+pageSize>=visible.length?'disabled':''}`)}</nav></div>`;
        const turnPage=direction=>{currentPage+=direction;refresh();const preferred=footer.querySelector(direction<0?'[data-list-prev]':'[data-list-next]'),opposite=footer.querySelector(direction<0?'[data-list-next]':'[data-list-prev]');(preferred.disabled?opposite:preferred).focus();};
        footer.querySelector('[data-list-prev]').onclick=()=>turnPage(-1);footer.querySelector('[data-list-next]').onclick=()=>turnPage(1);
      }else footer.textContent=visible.length+CWSL.t(" zichtbare rijen");
      table.querySelectorAll('[data-list-open]').forEach(button=>button.onclick=()=>open(rowsById.get(button.dataset.listOpen)));selection?.refresh();
    };
    refresh();selection=window.UI.attachTableSelection({table:$("[data-list-table]"),toolbarHost:$("[data-list-selection]"),getAllKeys:()=>rows.map(row=>String(row.id)),getRowLabel:id=>String(rowsById.get(id)?.name||title),getExportRows:csv,filename:key+'-selectie.csv',onEdit:id=>open(rowsById.get(id)),editLabel:"Details openen",outsideSelectionLabel:pageSize?CWSL.t('buiten deze pagina'):CWSL.t('buiten filter')});
    if(pageSize){const table=$("[data-list-table]");table.dataset.fullListPrint=key;fullListPrintRenderers.set(table,()=>{const shown=shownColumns();return{count:visible.length,html:CWSL.html('<thead><tr>')+shown.map(c=>CWSL.html('<th>')+esc(c.label)+'</th>').join('')+CWSL.html('</tr></thead><tbody>')+visible.map(row=>CWSL.html('<tr>')+cells(row,shown)+'</tr>').join('')+'</tbody>'};});}
    $("[data-list-query]").oninput=e=>{view.search=e.target.value;currentPage=0;refresh();};$("[data-list-department]").onchange=e=>{view.department=e.target.value;currentPage=0;refresh();};
    $("[data-list-columns]").onclick=()=>window.UI.openColumnWizard({tableKey:key,columns:cols.map(c=>({key:c.key,label:c.label,visible:c.visible!==false})),onApply:next=>{cols=next;currentPage=0;refresh();}});
    $("[data-list-export]").onclick=()=>window.UI.downloadCSV(key+'.csv',csv(visible.map(row=>String(row.id))));
    bindCommon();
    $("[data-print-current]").onclick=()=>{
      const printColumns=shownColumns().map(c=>({key:c.key,label:c.label})),snapshotRows=visible.map(row=>({id:row.id,departmentId:row.departmentId||row.dept||'',values:Object.fromEntries(columns.map(column=>[column.key,textValue(row,column)]))}));
      window.UI.printTable({key,title,subtitle:[subtitle,view.search?`Zoekfilter: ${view.search}`:'',key==='conflicts'?`Status: ${view.status==='resolved'?'Opgelost':view.status==='in_progress'?'In behandeling':'Open'}`:''].filter(Boolean).join(' · '),columns:printColumns,rows:snapshotRows,selectedIds:selection?.getSelectedKeys?.()||[],departments:departments.map(id=>({id,name:CP().departmentLabel(id)})),description:CWSL.t('Alle gefilterde rijen, ook buiten de huidige schermpagina. De gekozen kolommen en status blijven behouden.')});
    };
    return {refresh};
  }
  function renderResources(){
    const st=state(),target=st.ui?.globalSearchTarget,opened=Date.parse(target?.openedAt||""),age=Date.now()-opened;
    const targetKey=target?.module==="resources"&&target.resourceId&&age>=0&&age<=120000&&(!target.expiresAt||Date.now()<=Date.parse(target.expiresAt))?`${target.openedAt}|${target.resourceId}`:"";
    const selectedResource=targetKey&&targetKey!==appliedResourceTarget?CP().resources(st).find(r=>String(r.id)===String(target.resourceId)):null;
    let type=new URLSearchParams(location.search).get("type")||document.body.dataset.resourceType||"all";
    if(selectedResource){
      resourceView.search="";resourceView.department="";type="all";document.body.dataset.resourceType="all";
      appliedResourceTarget=targetKey;try{sessionStorage.setItem("cws.resources.r03.search-target",targetKey);}catch(_){}
    }
    const tabs=["all","employee","equipment","tool"].map(value=>btn(value==='all'?CWSL.t("Alle"):value==='employee'?CWSL.t("Medewerkers"):resourceTypeName(value),`data-resource-tab="${value}"`,type===value?"active":"")).join('');
    const columns=[{key:"name",label:CWSL.t("Naam"),value:r=>r.name||r.id},{key:"type",label:CWSL.t("Type"),value:r=>resourceTypeName(r.type)},{key:"department",label:CWSL.t("Afdeling"),value:r=>CP().departmentLabel(r.dept),html:r=>CWSL.html`<span class="cp-department-dot" style="background:${deptColor(r.dept)}"></span>${esc(CP().departmentLabel(r.dept))}`},{key:"email",label:CWSL.t("E-mail"),value:r=>r.email||"—"},{key:"availability",label:CWSL.t("Beschikbaarheid"),value:resourceAvailability},{key:"daily",label:CWSL.t("Uren/dag"),visible:false,value:r=>r.daily??r.ma??""},{key:"active",label:CWSL.t("Status"),visible:false,value:r=>r.active===false?"Niet actief":"Actief"}];
    renderDataList({title:CWSL.t("Resources"),subtitle:CWSL.t("Medewerkers, materieel, gereedschap en beschikbaarheid"),key:"resources",rows:CP().resources(state(),type==='all'?null:type),columns,view:resourceView,tabs,open:r=>r&&openResourceDetail(r.id),rowAttributes:r=>`data-resource-id="${esc(r.id)}"`,actions:btn(CWSL.t("Medewerker uitnodigen"),`data-company-users ${CP().currentUser().role==='admin'?"":"disabled"}`,"primary")+btn(CWSL.t("Print resources"),"data-print-current")});
    if(selectedResource){
      const row=Array.from(document.querySelectorAll("tr[data-resource-id]")).find(r=>r.dataset.resourceId===String(selectedResource.id));
      row?.scrollIntoView({block:"nearest"});openResourceDetail(selectedResource.id);
    }
  }
  function conflictKey(item){return JSON.stringify([item.type,item.projectId,item.taskId,item.assignmentId,item.task,item.departmentId,item.date,item.cause]);}
  function reviewedConflicts(){
    const current=CP().conflicts(state()),reviews=state().conflictReviews||{},seen=new Set();
    const rows=current.map((item,index)=>{const key=conflictKey(item);seen.add(key);return {...item,id:key,sourceIndex:index,reviewStatus:reviews[key]?.status==='in_progress'?'in_progress':'open'};});
    Object.entries(reviews).forEach(([key,review])=>{if(!seen.has(key)&&review.snapshot)rows.push({...review.snapshot,id:key,reviewStatus:'resolved',resolved:true});});return rows;
  }
  function openConflictRecord(item){
    if(!item)return;const editable=CP().canEditGeneral(),place=[CP().departmentLabel(item.departmentId),fmtDate(item.date),projectLabel(item.projectId)].filter(Boolean).join(' · ');
    CP().openModal(conflictTypeName(item.type),CWSL.html`<h3>${esc(place||item.task)}</h3><dl class="cp-detail-list"><dt>Oorzaak</dt><dd>${esc(item.cause)}</dd><dt>Taak</dt><dd>${esc(item.task)}</dd><dt>Voorstel</dt><dd>${esc(item.suggestion)}</dd>${item.plannedHours!==undefined?CWSL.html`<dt>Gepland / beschikbaar</dt><dd>${esc(item.plannedHours)} / ${esc(item.availableHours)} u</dd>`:''}<dt>Status</dt><dd>${item.resolved?'Opgelost':item.reviewStatus==='in_progress'?'In behandeling':'Open'}</dd></dl>`,[
      {label:CWSL.t("Open capaciteit"),className:"btn",onClick:({close})=>{close();if(item.departmentId)CP().cws()?.setUi?.(ui=>{ui.globalDepartment=item.departmentId;});CP().route('capaciteit');}},
      {label:CWSL.t("Betrokken taken"),className:"btn",onClick:({close})=>{close();if(item.date)setPlanningDate(item.date);CP().route('afdelingsplanning-week');}},
      ...(!item.resolved&&editable?[{label:item.reviewStatus==='in_progress'?CWSL.t("Terug naar open"):CWSL.t("Markeer in behandeling"),className:"btn primary",onClick:({close})=>{CP().cws().mutate('conflict_reviewed',{key:item.id},draft=>{draft.conflictReviews||={};draft.conflictReviews[item.id]={status:item.reviewStatus==='in_progress'?'open':'in_progress',snapshot:{...item},updatedAt:new Date().toISOString(),user:CP().currentUser().email};});close();renderConflicts();}}]:[]),
      {label:CWSL.t("Sluiten"),className:"btn",onClick:({close})=>close()}
    ]);
  }
  function renderConflicts(){
    const rows=reviewedConflicts(),tabs=[["open",CWSL.t("Openstaand")],["in_progress",CWSL.t("In behandeling")],["resolved",CWSL.t("Opgelost")]].map(([key,label])=>btn(label+' '+rows.filter(r=>r.reviewStatus===key).length,`data-conflict-tab="${key}"`,conflictView.status===key?'active':'')).join('');
    const columns=[{key:"type",label:CWSL.t("Type"),value:c=>conflictTypeName(c.type),html:c=>CWSL.html`<span class="cp-pill ${c.severity==='Hoog'?'red':c.severity==='Midden'?'orange':'blue'}">${esc(conflictTypeName(c.type))}</span>`},{key:"where",label:CWSL.t("Waar"),value:c=>[CP().departmentLabel(c.departmentId),fmtDate(c.date)].filter(Boolean).join(' · ')},{key:"cause",label:CWSL.t("Oorzaak"),value:c=>c.cause},{key:"involved",label:CWSL.t("Betrokken"),value:c=>[projectLabel(c.projectId),c.task].filter(Boolean).join(' · ')},{key:"status",label:CWSL.t("Status"),value:c=>c.resolved?'Opgelost':c.reviewStatus==='in_progress'?'In behandeling':c.severity==='Hoog'?'Aandacht':'Controleren'},{key:"suggestion",label:CWSL.t("Voorstel"),visible:false,value:c=>c.suggestion}];
    renderDataList({title:CWSL.t("Conflicten"),subtitle:CWSL.t("Oorzaak, betrokken planning en gerichte acties"),key:"conflicts",rows,columns,view:conflictView,tabs,filter:r=>r.reviewStatus===conflictView.status,open:openConflictRecord,actionLabel:"Oplossen",rowAttributes:c=>`data-conflict-type="${esc(c.type)}" data-conflict-index="${c.sourceIndex??''}"`,actions:btn(CWSL.t("Planningcheck"),"data-run-planning-check")+btn(CWSL.t("Print conflicten"),"data-print-current"),pageSize:100});
    $$('[data-conflict-tab]').forEach(button=>button.onclick=()=>{conflictView.status=button.dataset.conflictTab;renderConflicts();});
  }
  function myWorkTable(assignments,options={}){
    const resources=new Map(CP().resources(state()).map(r=>[String(r.id),r.name||r.id]));
    const names=ids=>(ids||[]).map(id=>resources.get(String(id))||id).join(", ");
    const rows = assignments.map(a => CWSL.html`<tr data-assignment-id="${esc(a.id)}"><td>${esc(fmtDate(a.date))}</td><td>${esc(a.startTime || CWSL.t("Tijd te bepalen"))}${a.endTime ? `–${esc(a.endTime)}` : ""}</td><td>${esc(projectLabel(a.projectId))}</td><td>${esc(a.title)}</td><td>${esc(CP().departmentLabel(a.departmentId))}</td>${options.includeEmployees?CWSL.html`<td>${esc(names(a.employeeIds))}</td>`:""}<td>${esc(a.location || "")}</td><td>${esc(names(a.equipmentIds))}</td><td>${esc(names(a.toolIds))}</td><td>${esc(a.notes || "")}</td></tr>`);
    return table([CWSL.t("Datum"),CWSL.t("Tijd"),CWSL.t("Project"),CWSL.t("Taak"),CWSL.t("Afdeling"),...(options.includeEmployees?[CWSL.t("Resource")]:[]),CWSL.t("Locatie"),CWSL.t("Materieel"),CWSL.t("Gereedschap"),CWSL.t("Opmerkingen")], rows);
  }
  function renderMyWork(){
    const st = state();
    const user = CP().cws()?.getCurrentUser?.() || st.user || {};
    const own = CP().ownAssignments(st,user);
    const today = todayIso(), weekStart = startOfWeekIso(today), nextWeek = addDaysIso(weekStart,7);
    const dayItems = own.filter(a => a.date === today);
    const weekItems = own.filter(a => a.date >= weekStart && a.date < nextWeek);
    const nextItems = own.filter(a => a.date >= nextWeek && a.date < addDaysIso(nextWeek,7));
    const linked = CP().resources(st,"employee").some(r => (user.resourceId && String(user.resourceId) === String(r.id)) || (user.email && norm(r.email) === norm(user.email)));
    const intro = linked ? CWSL.html`<p class="cp-muted">${esc(user.email || CWSL.t("Eigen planning"))} · alleen aan u toegewezen werkzaamheden</p>` : CWSL.html`<div class="cp-alert"><strong>Uw account is nog niet aan een medewerker gekoppeld.</strong><span>Laat de beheerder het e-mailadres of de medewerkerkoppeling controleren. Er worden geen werkzaamheden van anderen getoond.</span></div>`;
    const body = intro + CWSL.html`<article class="cp-card"><div class="cp-card-heading"><h2>Vandaag · ${esc(fmtDate(today))}</h2>${btn(CWSL.t("Gezien"),"data-seen-work")}</div>${myWorkTable(dayItems)}</article><article class="cp-card"><h2>Weekoverzicht</h2>${myWorkTable(weekItems)}</article><details class="cp-card"><summary>Volgende week · ${nextItems.length} taken</summary>${myWorkTable(nextItems)}</details><details class="cp-card"><summary>Alle eigen werkzaamheden (${own.length})</summary>${myWorkTable(own)}</details>`;
    shell(CWSL.t("Mijn werk"), CWSL.t("Uw dag- en weekplanning"), body, { actions:btn(CWSL.t("Print dag"), "data-print-own='day'") + btn(CWSL.t("Print week"), "data-print-own='week'") });
    bindCommon();
    $$("[data-print-own]").forEach(button => button.onclick = () => {
      printAssignments({own:true,period:button.dataset.printOwn,anchor:today});
    });
  }
  let rolesTab="users";
  const accountPrintSnapshots=new WeakMap();
  function effectiveRightsTable(){
    const roles=[['admin',CWSL.t('Beheerder')],['planner',CWSL.t('Planner')],['afdelingsplanner',CWSL.t('Afd.planner')],['viewer',CWSL.t('Alleen lezen')]],st=state();
    const has=(role,permission)=>{const permissions=st.roles?.[role]?.permissions||ROLE_TEMPLATE[role]?.permissions||[];return permissions.includes('*')||permissions.includes(permission);};
    const rule=(role,permission,scope='Ja')=>has(role,permission)?scope:'—';
    const rows=[
      ['Projecten bekijken',role=>rule(role,'view_projects')],
      ['Projecten wijzigen',role=>['admin','planner'].includes(role)?rule(role,'edit_projects'):'—'],
      ['Gantt wijzigen',role=>['admin','planner'].includes(role)?rule(role,'edit_planning'):'—'],
      ['Afdelingsplanning en planbord wijzigen',role=>role==='viewer'?'—':rule(role,'edit_planning',role==='afdelingsplanner'?'Toegewezen afdelingen':'Ja')],
      ['Capaciteit wijzigen',role=>role==='viewer'?'—':rule(role,'edit_planning',role==='afdelingsplanner'?'Toegewezen afdelingen':'Ja')],
      ['Instellingen en afdelingen beheren',role=>role==='admin'?'Ja':'—'],
      ['Importeren',role=>['admin','planner'].includes(role)?rule(role,'import_data'):'—'],
      ['Gebruikers en afdelingstoegang beheren',role=>role==='admin'?'Ja':'—']
    ];
    return table([CWSL.t('Bevoegdheid'),...roles.map(r=>r[1])],rows.map(([label,scope])=>CWSL.html('<tr><td>')+esc(CWSL.t(label))+'</td>'+roles.map(([id])=>CWSL.html('<td>')+esc(CWSL.t(scope(id)))+'</td>').join('')+'</tr>'),'data-effective-rights');
  }
  function renderRoles(){
    const st = state();
    const roles = st.roles || ROLE_TEMPLATE;
    const rows = Object.entries(roles).map(([id, role]) => {
      const perms = Array.isArray(role.permissions) ? role.permissions : [];
      const wildcard = perms.includes("*");
      const editable = id !== "admin" && CP().currentUser().role === "admin";
      const nameInput = CWSL.html`<input class="cp-input cp-role-name" value="${esc(role.name || id)}" data-role-name="${esc(id)}" ${editable ? "" : "disabled"} aria-label="Rolnaam ${esc(id)}">`;
      const cells = PERMISSIONS.map(([perm]) => {
        const checked = wildcard || perms.includes(perm);
        return CWSL.html`<td><label class="cp-check"><input type="checkbox" data-role-permission="${esc(perm)}" data-role-id="${esc(id)}" ${checked ? "checked" : ""} ${editable ? "" : "disabled"}><span>${checked ? "ja" : "nee"}</span></label></td>`;
      }).join("");
      return CWSL.html`<tr data-role-row="${esc(id)}"><td><strong>${esc(id)}</strong><br>${nameInput}</td>${cells}</tr>`;
    });
    const inviteRows = (Array.isArray(st.portalInvites) ? st.portalInvites : []).map((i, index) => CWSL.html`<tr><td>${esc(i.email)}</td><td>${esc(i.role)}</td><td>${esc(i.invitedAt)}</td><td>${esc(i.expiresAt)}</td><td>${esc(i.revokedAt ? CWSL.t("Ingetrokken") : i.sentAt ? CWSL.t("Verzonden") : CWSL.t("Geregistreerd; niet verzonden"))}</td><td>${i.revokedAt ? "" : btn(CWSL.t("Token intrekken"), `data-revoke-invite="${index}"`)}</td></tr>`);
    const admin=CP().currentUser().role==="admin";
    const accounts=admin ? CWSL.html`<article class="cp-card"><div class="cp-row"><h2>Accounts en afdelingstoegang</h2>${btn(CWSL.t("Account toevoegen"),"data-new-account")}${btn(CWSL.t("Vernieuwen"),"data-reload-accounts")}</div><p class="cp-muted">Nodig een nieuwe collega uit via Medewerker uitnodigen. In bedrijfsbeheer staan de persoonlijke uitnodigingslink, verzendstatus en accountrechten bij elkaar. Hieronder kun je bestaande toegang rechtstreeks aanpassen.</p><p class="cp-muted">Een afdelingsplanner wijzigt alleen planning en capaciteit van de toegewezen afdelingen. Projecten, Gantt en instellingen blijven voor deze rol alleen leesbaar.</p><div data-accounts-list aria-live="polite">Accounts laden…</div></article>` : CWSL.html`<div class="cp-alert">Alleen een beheerder kan accounts en afdelingstoegang aanpassen.</div>`;
    const descriptions=CWSL.html`<details class="cp-card" style="margin-top:12px"><summary>Rolbeschrijvingen en werkafspraken</summary><p class="cp-muted">Een rolbeschrijving bepaalt welke schermfuncties worden aangeboden. De accountrol en toegewezen afdelingen begrenzen de wijzigingen die opgeslagen kunnen worden. Een extra beschrijving maakt geen nieuwe accountrol aan.</p>${table([CWSL.t("Rol")].concat(PERMISSIONS.map(([,label])=>label)),rows,"data-role-matrix")}</details>`;
    const body=CWSL.html`<section data-role-panel="users" ${rolesTab==='users'?'':'hidden'}>${accounts}</section><section data-role-panel="rights" ${rolesTab==='rights'?'':'hidden'}><p class="cp-muted">De vier beschikbare accountrollen en hun geldende scope. Extra werkafspraken blijven afzonderlijk bewaard.</p>${effectiveRightsTable()}${descriptions}</section><section data-role-panel="invites" ${rolesTab==='invites'?'':'hidden'}><article class="cp-card"><h2>Uitnodigingen</h2><p class="cp-muted">Persoonlijke uitnodigingen en hun werkelijke verzendstatus beheer je via Medewerker uitnodigen. Een geregistreerde notitie hieronder verleent geen accounttoegang.</p><details data-invitation-notes><summary>Uitnodigingsnotities en eerdere registraties</summary><p class="cp-muted">Deze notities blijven behouden als werkafspraak. Er wordt vanuit deze registratie geen e-mail verstuurd.</p>${admin?btn(CWSL.t("Uitnodigingsnotitie maken"),"data-new-invite"):''}${table([CWSL.t("E-mail"),CWSL.t("Rol"),CWSL.t("Uitgenodigd"),CWSL.t("Verloopt"),CWSL.t("Status"),CWSL.t("Actie")],inviteRows)}</details></article></section>`;
    const tabs=[['users',CWSL.t('Gebruikers')],['rights',CWSL.t('Rechtenmatrix')],['invites',CWSL.t('Uitnodigingen')]].map(([id,label])=>btn(label,`data-roles-tab="${id}"`,rolesTab===id?'active':'')).join('');
    shell(CWSL.t("Rollen & rechten"),CWSL.t("Accountbeheer en toegang per afdeling"),body,{tabs,actions:(admin?btn(CWSL.t("Medewerker uitnodigen"),"data-company-users","primary")+btn(CWSL.t("Rolbeschrijving toevoegen"),"data-new-role"):'')+btn(CWSL.t("Rechtenoverzicht"),"data-security-check")+btn(CWSL.t("Print rollen"),"data-print-current")});
    $$('[data-roles-tab]').forEach(button=>button.onclick=()=>{rolesTab=button.dataset.rolesTab;renderRoles();});
    bindCommon();
    if(admin){
      $("[data-new-account]").onclick=()=>openAccountModal();
      $("[data-reload-accounts]").onclick=()=>loadAccounts();
      loadAccounts();
    }
  }
  async function accountRequest(method,body){
    const response=await fetch("/api/users",{method,credentials:"same-origin",headers:body?{"Content-Type":"application/json"}:undefined,body:body?JSON.stringify(body):undefined});
    const result=await response.json().catch(()=>({}));
    if(!response.ok || result.ok===false)throw new Error(result.error || result.message || CWSL.t("Accountbeheer is momenteel niet beschikbaar."));
    return result;
  }
  async function loadAccounts(){
    const container=$("[data-accounts-list]");if(!container || CP().currentUser().role!=="admin")return;
    accountPrintSnapshots.delete(container);
    container.textContent=CWSL.t("Accounts laden…");
    try{
      const result=await accountRequest("GET");if(!container.isConnected)return;
      const users=Array.isArray(result.users)?result.users:[];
      accountPrintSnapshots.set(container,structuredClone(users));
      container.innerHTML=table([CWSL.t("Naam"),CWSL.t("E-mail"),CWSL.t("Rol"),CWSL.t("Afdelingen"),CWSL.t("Status"),CWSL.t("Actie")],users.map((user,index)=>CWSL.html`<tr><td>${esc(user.display_name || user.displayName || "")}</td><td>${esc(user.email)}</td><td>${esc(user.role)}</td><td>${esc((user.departmentIds || []).map(id=>CP().departmentLabel(id)).join(", ") || "—")}</td><td>${CWSL.t(Number(user.active)?"Actief":"Inactief")}</td><td>${btn(CWSL.t("Bewerken"),`data-account-index="${index}"`)}</td></tr>`));
      $$("[data-account-index]",container).forEach(button=>button.onclick=()=>openAccountModal(users[Number(button.dataset.accountIndex)]));
    }catch(error){if(container.isConnected)container.textContent=error.message;}
  }
  function openAccountModal(account={}){
    if(CP().currentUser().role!=="admin")return;
    const departments=CP().departments(), selected=new Set(account.departmentIds || []);
    const options=[["admin",CWSL.t("Beheerder")],["planner",CWSL.t("Planner")],["afdelingsplanner",CWSL.t("Afdelingsplanner")],["viewer",CWSL.t("Alleen lezen")]];
    let pending=false;
    const modal=CP().openModal(account.email?CWSL.t("Account bewerken"):CWSL.t("Account toevoegen"),CWSL.html`<form class="cp-form-grid" data-account-form><label>E-mailadres<input class="cp-input" type="email" data-account-field="email" value="${esc(account.email || "")}" ${account.email?"readonly":""}></label><label>Naam<input class="cp-input" data-account-field="name" value="${esc(account.display_name || account.displayName || "")}"></label><label>Rol<select class="cp-select" data-account-field="role">${options.map(([id,label])=>CWSL.html`<option value="${id}" ${id===(account.role || "viewer")?"selected":""}>${label}</option>`).join("")}</select></label><label><input type="checkbox" data-account-field="active" ${account.active===undefined || Number(account.active)?"checked":""}> Account actief</label><fieldset data-account-scopes><legend>Toegewezen afdelingen</legend>${departments.map(id=>CWSL.html`<label class="cp-check"><input type="checkbox" data-account-dept="${esc(id)}" ${selected.has(id)?"checked":""}>${esc(CP().departmentLabel(id))}</label>`).join("") || "Maak eerst een afdeling aan bij Instellingen."}</fieldset></form><p class="cp-muted">Voor een afdelingsplanner is minimaal één afdeling nodig. Een account toevoegen verstuurt geen uitnodiging.</p><p data-account-error role="alert" class="cp-muted"></p>`,[
      {label:CWSL.t("Annuleren"),className:"btn",onClick:({close})=>{if(!pending)close();}},
      {label:CWSL.t("Account opslaan"),className:"btn primary",onClick:async({close})=>{
        if(pending)return;
        const scope=modal.overlay || document, field=name=>scope.querySelector(`[data-account-field="${name}"]`), error=scope.querySelector("[data-account-error]");
        const body={email:field("email").value.trim(),displayName:field("name").value.trim(),role:field("role").value,active:field("active").checked,departmentIds:$$("[data-account-dept]:checked",scope).map(input=>input.dataset.accountDept)};
        if(!body.email || !field("email").checkValidity()){error.textContent=CWSL.t("Vul een geldig e-mailadres in.");return;}
        if(body.role==="afdelingsplanner" && !body.departmentIds.length){error.textContent=CWSL.t("Wijs minimaal één afdeling toe.");return;}
        pending=true;error.textContent=CWSL.t("Account opslaan…");
        try{await accountRequest("PUT",body);close();notify(CWSL.t("Account en toegang opgeslagen."));await loadAccounts();}catch(cause){error.textContent=cause.message;}finally{pending=false;}
      }}
    ]);
    const role=modal.overlay.querySelector('[data-account-field="role"]'), section=modal.overlay.querySelector("[data-account-scopes]");
    const toggle=()=>{section.hidden=role.value!=="afdelingsplanner";};role.onchange=toggle;toggle();
  }

  function openTaskDetail(assignmentId){
    const a = allAssignments(state()).find(item => item.id === assignmentId);
    if(!a) return;
    CP().openModal(CWSL.t("Taakdetail"), CWSL.html`<dl class="cp-detail-list">
      <dt>Taak</dt><dd>${esc(a.title || CWSL.t("Taak"))}</dd>
      <dt>Project</dt><dd>${esc(projectLabel(a.projectId))}</dd>
      <dt>Datum/tijd</dt><dd>${esc(fmtDate(a.date))} ${esc(a.startTime || "")}-${esc(a.endTime || "")}</dd>
      <dt>Afdeling</dt><dd>${esc(CP().departmentLabel(a.departmentId))}</dd>
      <dt>Uren</dt><dd>${esc(a.hours || 0)}u</dd>
      <dt>Bron</dt><dd>${esc(({gantt:CWSL.t("Gantt-planning"),manual:CWSL.t("Handmatige planning"),planning:CWSL.t("Planning")})[a.source] || a.source || CWSL.t("Planning"))}</dd>
    </dl>`, [
      { label:CWSL.t("Open Gantt"), className:"btn", onClick:({ close }) => { close(); CP().cws()?.setUi?.(ui=>{ui.activeProjectId=a.projectId;ui.projectId=a.projectId;ui.gantt={...(ui.gantt||{}),projectId:a.projectId};});CP().route("gantt"); } },
      { label:CWSL.t("Open capaciteit"), className:"btn", onClick:({ close }) => { close(); CP().cws()?.setUi?.(ui=>{ui.globalDepartment=a.departmentId||"";});CP().route("capaciteit"); } },
      { label:CWSL.t("Open dagplanning"), className:"btn", onClick:({ close }) => { close(); setPlanningDate(a.date); setPlanningTab("dag"); CP().route("afdelingsplanning-dag"); } },
      { label:CWSL.t("Sluiten"), className:"btn primary", onClick:({ close }) => close() }
    ]);
  }
  function openDayDetail(dateIso){
    const st = state();
    const items = visibleAssignments(st).filter(a => a.date === dateIso);
    const rows = items.map(a => CWSL.html`<tr><td>${esc(a.startTime || "")}-${esc(a.endTime || "")}</td><td>${esc(a.title || "")}</td><td>${esc(projectLabel(a.projectId))}</td><td>${esc(CP().departmentLabel(a.departmentId))}</td><td>${esc(a.hours || 0)}u</td></tr>`);
    CP().openModal(CWSL.text`Dagplanning ${fmtDate(dateIso)}`, CWSL.html`<p class="cp-muted">${items.length} geplande regels. Klik op Nieuwe planning om direct een taak toe te voegen.</p>${table([CWSL.t("Tijd"),CWSL.t("Taak"),CWSL.t("Project"),CWSL.t("Afdeling"),CWSL.t("Uren")], rows)}`, [
      { label:CWSL.t("Open dagplanning"), className:"btn", onClick:({ close }) => { close(); setPlanningDate(dateIso); setPlanningTab("dag"); CP().route("afdelingsplanning-dag"); } },
      { label:CWSL.t("Nieuwe planning"), className:"btn primary", onClick:({ close }) => { close(); openAssignmentModal(dateIso); } },
      { label:CWSL.t("Sluiten"), className:"btn", onClick:({ close }) => close() }
    ]);
  }
  function openQueueDetail(queueId){
    const q = CP().workQueue(state()).find(item => item.id === queueId);
    if(!q) return;
    CP().openModal(CWSL.t("Werkvoorraad"), CWSL.html`<dl class="cp-detail-list"><dt>Taak</dt><dd>${esc(q.title)}</dd><dt>Project</dt><dd>${esc(projectLabel(q.projectId))}</dd><dt>Afdeling</dt><dd>${esc(CP().departmentLabel(q.departmentId))}</dd><dt>Uren</dt><dd>${esc(q.hours || 0)}u</dd><dt>Status</dt><dd>${esc(q.status || "")}</dd></dl>`, [
      { label:CWSL.t("Plan deze taak"), className:"btn primary", onClick:({ close }) => { close(); openAssignmentModal(planningAnchorDate(), "", queueId); } },
      { label:CWSL.t("Sluiten"), className:"btn", onClick:({ close }) => close() }
    ]);
  }
  function openAssignmentModal(dateIso = planningAnchorDate(), resourceId = "", queueId = "", startTime = "08:00"){
    if(!CP().canEdit()){
      CP().openModal(CWSL.t("Alleen lezen"), CWSL.html("<p>Deze rol mag de planning bekijken, maar niet wijzigen.</p>"));
      return;
    }
    const st = state();
    const queue = CP().workQueue(st).filter(q=>!CP().isDepartmentPlanner() || CP().canEditDepartment(q.departmentId,st));
    const source = queue.find(q => q.id === queueId) || {};
    const projects = CP().projects(st);
    const resources = CP().resources(st, "employee").filter(r=>r.active!==false && (!CP().isDepartmentPlanner() || CP().canEditDepartment(r.dept,st)));
    const depts = CP().departments(st).filter(d=>CP().canEditDepartment(d,st));
    if(!depts.length){ window.alert(CWSL.t("Maak eerst een afdeling aan bij Instellingen → Afdelingen.")); return; }
    const resource = resources.find(r => String(r.id) === String(resourceId)) || {};
    const requestedDept = source.departmentId || resource.dept || selectedDept(st) || "";
    const deptDefault = requestedDept ? (CP().cws()?.departments?.resolve?.(requestedDept,st) || "") : "";
    const projectDefault = source.projectId || projects[0]?.id || "";
    const queueOptions = [CWSL.html`<option value="">Losse planning</option>`].concat(queue.map(q => CWSL.html`<option value="${esc(q.id)}" ${q.id === queueId ? "selected" : ""}>${esc(q.title)} - ${esc(projectLabel(q.projectId))}</option>`)).join("");
    const projectOptions = projects.map(p => CWSL.html`<option value="${esc(p.id)}" ${p.id === projectDefault ? "selected" : ""}>${esc(projectLabel(p.id))}</option>`).join("");
    const deptOptions = CWSL.html`<option value="">Kies een ingestelde afdeling</option>` + depts.map(d => CWSL.html`<option value="${esc(d)}" ${norm(d) === norm(deptDefault) ? "selected" : ""}>${esc(CP().departmentLabel(d,st))}</option>`).join("");
    const resourceOptions = [CWSL.html`<option value="">Geen medewerker / afdelingstaak</option>`].concat(resources.map(r => CWSL.html`<option value="${esc(r.id)}" ${String(r.id) === String(resourceId) ? "selected" : ""}>${esc(r.name || r.id)} (${esc(CP().departmentLabel(r.dept))})</option>`)).join("");
    const api = CP().openModal(CWSL.t("Planning toevoegen"), CWSL.html`<form class="cp-assignment-form" data-assignment-form><section class="cp-assignment-panel"><h3>Taak en toewijzing</h3><p class="cp-muted">Bestaande werkvoorraad kan als vertrekpunt worden gekozen.</p><div class="cp-form-grid">
      <label>Werkvoorraad<select class="cp-select" data-field="queueId">${queueOptions}</select></label>
      <label>Project<select class="cp-select" data-field="projectId">${projectOptions}</select></label>
      <label>Titel<input class="cp-input" data-field="title" value="${esc(source.title || "")}" placeholder="Taaknaam"></label>
      <label>Afdeling<select class="cp-select" data-field="departmentId">${deptOptions}</select></label>
      <label>Medewerker<select class="cp-select" data-field="resourceId">${resourceOptions}</select></label>
      <label>Datum<input class="cp-input" type="date" data-field="date" value="${esc(dateIso)}"></label>
      <label>Start<input class="cp-input" type="time" data-field="startTime" value="${esc(startTime || "08:00")}"></label>
      <label>Uren<input class="cp-input" type="number" min="0.25" step="0.25" data-field="hours" value="${esc(source.hours || 4)}"></label>
      </div></section><section class="cp-assignment-panel"><h3>Status en bron</h3><p class="cp-muted">De nieuwe regel behoudt de bronkoppeling.</p><div class="cp-form-grid cp-assignment-status">
      <label>Status<select class="cp-select" data-field="status"><option value="gepland">Gepland</option><option value="wacht op materiaal">Wacht op materiaal</option><option value="gereed">Gereed</option></select></label>
      <label>Opmerking<textarea class="cp-input" data-field="notes" rows="3" placeholder="Korte notitie"></textarea></label>
    </div></section></form>`, [
      { label:CWSL.t("Opslaan"), className:"btn primary", onClick:({ close }) => {
        const scope = api.overlay || document;
        const read = name => scope.querySelector(`[data-field="${name}"]`)?.value || "";
        const hours = Number(read("hours"));
        const startMinutes = CP().timeMinutes(read("startTime"));
        if(!CP().validDate(read("date")) || startMinutes === null || !Number.isFinite(hours) || hours < 0.25 || startMinutes + Math.round(hours * 60) >= 1440){ notify(CWSL.t("Controleer datum, begintijd en uren. De taak moet binnen de gekozen dag passen.")); return; }
        if(CP().isNonWorkingDate(state(),read("date"))){notify(CWSL.t("Deze datum is niet planbaar volgens de bedrijfskalender. Kies een werkdag of wijzig de kalender bij Instellingen."));return;}
        if(!read("projectId") || !state().projects?.byId?.[read("projectId")]){ notify(CWSL.t("Kies een bestaand project.")); return; }
        const selectedQueue = queue.find(q => q.id === read("queueId"));
        const selectedDepartment = CP().cws()?.departments?.resolve?.(read("departmentId"),CP().state());
        if(!selectedDepartment){ window.alert(CWSL.t("Kies een bestaande afdeling. Nieuwe afdelingen maakt u bij Instellingen.")); return; }
        const resourceValue = read("resourceId");
        if(!CP().canEditDepartment(selectedDepartment))return notify(CWSL.t("U mag alleen binnen uw toegewezen afdeling plannen."));
        const linkedResource=resources.find(r=>String(r.id)===resourceValue);
        if(resourceValue && (!linkedResource || CP().cws()?.departments?.resolve?.(linkedResource.dept,state())!==selectedDepartment))return notify(CWSL.t("De medewerker hoort niet bij de gekozen afdeling."));
        CP().cws()?.setState?.(draft => {
          draft.planningAssignments = Array.isArray(draft.planningAssignments) ? draft.planningAssignments : [];
          draft.planningAssignments.push({
            id:`pa_${Date.now()}_${Math.random().toString(16).slice(2, 8)}`,
            projectId:read("projectId") || selectedQueue?.projectId || "",
            ganttTaskId:selectedQueue?.ganttTaskId || "",
            title:read("title") || selectedQueue?.title || CWSL.t("Nieuwe planning"),
            departmentId:selectedDepartment,
            date:read("date") || dateIso,
            startTime:read("startTime") || "08:00",
            endTime:hourEnd(read("startTime"), hours),
            hours,
            employeeIds:resourceValue ? [resourceValue] : [],
            teamIds:[],
            equipmentIds:[],
            toolIds:[],
            vehicleIds:[],
            workspaceIds:[],
            status:read("status") || "gepland",
            location:"",
            notes:read("notes") || "Handmatig gepland",
            source:"manual",
            hoursSource:"manual-assignment",
            createdAt:new Date().toISOString(),
            updatedAt:new Date().toISOString()
          });
          return draft;
        }, { userAction:true, reason:"manual-planning-assignment" });
        close();
        notify(CWSL.t("Planning opgeslagen."));
        render();
      } },
      { label:CWSL.t("Annuleren"), className:"btn", onClick:({ close }) => close() }
    ]);
  }
  function openPlanningCheck(){
    const st = state();
    const assignments = visibleAssignments(st);
    const queue = CP().workQueue(st);
    const conflicts = CP().conflicts(st);
    const missingResource = assignments.filter(a => !(a.employeeIds || []).length).length;
    const mailConfigured = !!(st.settings?.mail?.provider || st.settings?.tables?.mail?.[0]?.provider);
    CP().openModal(CWSL.t("Werkbaarheidstest"), CWSL.html`<section class="cp-check-grid">
      <article><b>${assignments.length}</b><span>planningregels zichtbaar</span></article>
      <article><b>${queue.length}</b><span>werkvoorraadregels</span></article>
      <article><b>${conflicts.length}</b><span>conflicten/aandachtspunten</span></article>
      <article><b>${missingResource}</b><span>zonder medewerker</span></article>
      <article><b>${mailConfigured ? "OK" : "Actie"}</b><span>mailconfiguratie</span></article>
      <article><b>${CP().canEdit() ? "OK" : "Read-only"}</b><span>huidige rol</span></article>
    </section><p class="cp-muted">Deze check gebruikt de live state en is bedoeld als snelle werkbaarheidscontrole voor planning, rollen, mail en data-integriteit.</p>`);
  }
  function openScenarioModal(){
    if(!CP().canEditGeneral())return notify(CWSL.t("Scenario’s opslaan is beschikbaar voor planners en beheerders."));
    const st = state();
    const assignments = visibleAssignments(st);
    CP().cws()?.setState?.(draft => {
      draft.planningScenarios = Array.isArray(draft.planningScenarios) ? draft.planningScenarios : [];
      draft.planningScenarios.push({
        id:`scenario_${Date.now()}`,
        name:`What-if ${new Date().toLocaleString(CWSL.locale())}`,
        createdAt:new Date().toISOString(),
        department:selectedDept(st),
        assignmentCount:assignments.length,
        conflictCount:CP().conflicts(st).length,
        assignments:JSON.parse(JSON.stringify(assignments))
      });
      return draft;
    }, { userAction:true, reason:"planning-what-if-snapshot" });
    CP().openModal(CWSL.t("What-if scenario opgeslagen"), CWSL.html`<p>Er is een scenario-snapshot gemaakt met ${assignments.length} zichtbare planningregels. De echte planning is niet gewijzigd.</p><p class="cp-muted">Gebruik dit als veilige vergelijkbasis voordat je taken verschuift.</p>`);
  }
  function openConflictWizard(index){
    const c = CP().conflicts(state())[Number(index)];
    if(!c) return;
    CP().openModal(CWSL.t("Conflict oplossen"), CWSL.html`<dl class="cp-detail-list"><dt>Type</dt><dd>${esc(c.type === "D1_SYNC_RISK" ? CWSL.t("Opslaan") : c.type)}</dd><dt>Oorzaak</dt><dd>${esc(c.cause)}</dd><dt>Suggestie</dt><dd>${esc(c.suggestion)}</dd></dl><p class="cp-muted">Kies een vervolgactie. De wizard wijzigt niets zonder expliciete keuze.</p>`, [
      { label:CWSL.t("Open capaciteit"), className:"btn", onClick:({ close }) => { close(); CP().route("capaciteit"); } },
      { label:CWSL.t("Open weekplanning"), className:"btn primary", onClick:({ close }) => { close(); if(c.date) setPlanningDate(c.date); CP().route("afdelingsplanning-week"); } },
      { label:CWSL.t("Sluiten"), className:"btn", onClick:({ close }) => close() }
    ]);
  }
  function openResourceDetail(resourceId){
    const resource=CP().resources(state()).find(item=>String(item.id)===String(resourceId));if(!resource)return;
    const role=resource.role||resource.function||'Medewerker / viewer';
    CP().openModal(resource.name||"Resourcedetail",CWSL.html`<dl class="cp-detail-list"><dt>Type</dt><dd>${esc(resourceTypeName(resource.type))}</dd><dt>Afdeling</dt><dd><span class="cp-department-dot" style="background:${deptColor(resource.dept)}"></span>${esc(CP().departmentLabel(resource.dept))}</dd><dt>E-mail</dt><dd>${esc(resource.email||'—')}</dd><dt>Rol</dt><dd>${esc(role)}</dd><dt>Beschikbaarheid</dt><dd>${esc(resourceAvailability(resource))}</dd></dl>`,[
      ...(resource.type==='employee'?[{label:CWSL.t("Werkweek & kalender"),className:"btn",onClick:({close})=>{close();CP().cws()?.setUi?.(ui=>{ui.selectedEmployeeId=resource.id;});CP().route('werknemerswerkweek');}}]:[]),
      ...(resource.type==='employee'&&CP().canInvite()?[{label:CWSL.t("Uitnodigen"),className:"btn primary",onClick:({close})=>{close();inviteResource(resource.id);}}]:[]),
      {label:CWSL.t("Sluiten"),className:"btn",onClick:({close})=>close()}
    ]);
  }
  async function inviteResource(resourceId){
    if (!CP().resources(state()).some(r => String(r.id) === String(resourceId))) return;
    await openCompanyUsers();
  }
  async function openCompanyUsers(){
    const host=window.parent===window?window:window.parent, cws=CP().cws();
    if (CP().currentUser().role!=="admin") return notify(CWSL.t("Vraag een beheerder om deze medewerker toegang te geven."));
    if (host.CWS_DEMO_CONFIG?.build==='cws-public-demo-v1' || cws?.recovery?.isLocalTestMode?.()) {
      CP().openModal(CWSL.t("Medewerkers uitnodigen"), CWSL.html("<p>In een eigen bedrijfsomgeving maak je hier een persoonlijke uitnodiging. De ontvanger krijgt toegang na het accepteren met het juiste account.</p><p>In deze oefenomgeving worden geen uitnodigingen of accountrechten aangemaakt.</p>"));
      return;
    }
    const storage=cws?.storageStatus || {};
    if (cws?.hasPendingChanges?.() || storage.unsynced || storage.remoteSaveInFlight || storage.remoteSaveQueued) {
      if (!await cws?.persistNow?.("open-company-users")) return notify(CWSL.t("Sla je wijzigingen eerst op voordat je het gebruikersbeheer opent."));
      if (cws?.hasPendingChanges?.()) return notify(CWSL.t("Er zijn nog wijzigingen die aandacht nodig hebben. Rond het opslaan eerst af."));
    }
    const url=new URL('/beheer/?tab=gebruikers&invite=1',host.location.origin);
    const context=host.CWSCompany?.get?.();
    if(context?.companyId)url.searchParams.set('expectedCompany',context.companyId);
    host.location.assign(url.href);
  }
  function showRegisteredInvitation(invitation){
    const greeting=invitation.name || "collega", department=CP().departmentLabel(invitation.departmentId);
    const text=`Beste ${greeting},\n\nJe bent uitgenodigd om CWS Planning te gebruiken.${department?`\nAfdeling: ${department}.`:""}\nOpen ${location.origin}/ en meld je aan met ${invitation.email}. De beheerder kan je account en toegang activeren.\n\nMet vriendelijke groet`;
    const modal=CP().openModal(CWSL.t("Uitnodiging geregistreerd"),CWSL.html`<p>De uitnodiging voor ${esc(invitation.email)} is geregistreerd en <strong>nog niet verzonden</strong>.</p><p class="cp-muted">U kunt onderstaande berichttekst kopiëren. Een beheerder beheert de daadwerkelijke toegang via Accounts en afdelingstoegang.</p><label>Berichttekst<textarea class="cp-input" data-invitation-message rows="8" readonly style="width:100%">${esc(text)}</textarea></label>`,[
      {label:CWSL.t("Bericht kopiëren"),className:"btn primary",onClick:async()=>{try{await navigator.clipboard.writeText(text);notify(CWSL.t("Berichttekst gekopieerd."));}catch(_){modal.overlay.querySelector("[data-invitation-message]").select();notify(CWSL.t("Selecteer en kopieer de berichttekst."));}}},
      {label:CWSL.t("Sluiten"),className:"btn",onClick:({close})=>close()}
    ]);
  }
  function openInviteModal(){
    if(!CP().canInvite())return;
    const roles = Object.keys(state().roles || ROLE_TEMPLATE);
    const roleOptions = roles.map(role => CWSL.html`<option value="${esc(role)}" ${role === "medewerker_viewer" ? "selected" : ""}>${esc(role)}</option>`).join("");
    const api = CP().openModal(CWSL.t("Uitnodigingsnotitie maken"), CWSL.html`<form class="cp-form-grid"><label>Naam<input class="cp-input" data-field="name" placeholder="Naam medewerker"></label><label>E-mail<input class="cp-input" type="email" data-field="email" placeholder="medewerker@example.nl"></label><label>Afdeling<select class="cp-select" data-field="departmentId"><option value="">Kies afdeling</option>${CP().departments().map(id=>CWSL.html`<option value="${esc(id)}">${esc(CP().departmentLabel(id))}</option>`).join("")}</select></label><label>Rol<select class="cp-select" data-field="role">${roleOptions}</select></label></form><p class="cp-muted">Deze stap bewaart een notitie. Er wordt geen bericht verzonden en geen accounttoegang verleend. Gebruik Medewerker uitnodigen voor een persoonlijke uitnodigingslink.</p>`, [
      { label:CWSL.t("Uitnodiging registreren"), className:"btn primary", onClick:async ({ close }) => {
        const scope = api.overlay || document;
        const email = scope.querySelector('[data-field="email"]')?.value || "";
        const role = scope.querySelector('[data-field="role"]')?.value || "medewerker_viewer";
        const name=scope.querySelector('[data-field="name"]').value.trim(), departmentId=scope.querySelector('[data-field="departmentId"]').value;
        if(!name || !departmentId || !scope.querySelector('[data-field="email"]').checkValidity() || !email){notify(CWSL.t("Vul naam, e-mailadres en afdeling in."));return;}
        try{
          const invitation=await CP().createInvite({ email, name, departmentId }, role);
          close();showRegisteredInvitation(invitation);render();
        }catch(error){notify(error.message || String(error));}
      } },
      { label:CWSL.t("Annuleren"), className:"btn", onClick:({ close }) => close() }
    ]);
  }
  function openNewRoleModal(){
    if(CP().currentUser().role!=="admin")return;
    const api = CP().openModal(CWSL.t("Nieuwe rolbeschrijving"), CWSL.html`<form class="cp-form-grid"><label>Rol-ID<input class="cp-input" data-field="roleId" placeholder="werkvoorbereider"></label><label>Naam<input class="cp-input" data-field="roleName" placeholder="Werkvoorbereider"></label></form><p class="cp-muted">Een rolbeschrijving legt werkafspraken vast. De bestaande accountrol bepaalt de daadwerkelijke toegang en opgeslagen wijzigingen.</p>`, [
      { label:CWSL.t("Aanmaken"), className:"btn primary", onClick:({ close }) => {
        const scope = api.overlay || document;
        const rawId = scope.querySelector('[data-field="roleId"]')?.value || "";
        const name = scope.querySelector('[data-field="roleName"]')?.value || rawId;
        const id = rawId.trim().toLowerCase().replace(/[^a-z0-9_-]+/g, "_").replace(/^_+|_+$/g, "");
        if(!id){ notify(CWSL.t("Rol-ID ontbreekt.")); return; }
        CP().cws()?.setState?.(draft => {
          draft.roles = draft.roles || {};
          if(!draft.roles[id]) draft.roles[id] = { name:name || id, permissions:["view_projects","view_planning"] };
          return draft;
        }, { userAction:true, reason:"role-create" });
        close();
        notify(CWSL.t("Rol aangemaakt."));
        renderRoles();
      } },
      { label:CWSL.t("Annuleren"), className:"btn", onClick:({ close }) => close() }
    ]);
  }
  function openSecurityCheck(){
    const user=CP().currentUser(),scope=(user.departmentIds||[]).map(id=>CP().departmentLabel(id)).join(', ');
    CP().openModal(CWSL.t("Rechtenoverzicht / Security test"),CWSL.html`<p><strong>Aangemeld:</strong> ${esc(user.email||CWSL.t('Onbekend'))} · <strong>Accountrol:</strong> ${esc(user.role||'viewer')}${scope?CWSL.html(' · <strong>Afdelingen:</strong> ')+esc(scope):''}</p><p class="cp-muted">Dit overzicht toont de beschikbare accountrollen met hun geldende grenzen. Een eigen rolbeschrijving verleent geen extra accounttoegang.</p>${effectiveRightsTable()}`);
  }
  function updateRolePermission(roleId, permission, checked){
    if(CP().currentUser().role!=="admin")return;
    CP().cws()?.setState?.(draft => {
      draft.roles = draft.roles || {};
      const role = draft.roles[roleId] = draft.roles[roleId] || { name:roleId, permissions:[] };
      if(roleId === "admin") return draft;
      let perms = Array.isArray(role.permissions) ? role.permissions.filter(p => p !== "*") : [];
      if(checked && !perms.includes(permission)) perms.push(permission);
      if(!checked) perms = perms.filter(p => p !== permission);
      role.permissions = perms;
      role.updatedAt = new Date().toISOString();
      return draft;
    }, { userAction:true, reason:"role-permission-change" });
    notify(CWSL.t("Rechten opgeslagen."));
    renderRoles();
  }
  function updateRoleName(roleId, name){
    if(CP().currentUser().role!=="admin")return;
    CP().cws()?.setState?.(draft => {
      if(draft.roles?.[roleId] && roleId !== "admin"){
        draft.roles[roleId].name = name || roleId;
        draft.roles[roleId].updatedAt = new Date().toISOString();
      }
      return draft;
    }, { userAction:true, reason:"role-name-change" });
    notify(CWSL.t("Rolnaam opgeslagen."));
  }
  function printableContent(node){
    const clone=node.cloneNode(true);
    node.querySelectorAll('[data-full-list-print]').forEach(table=>{const render=fullListPrintRenderers.get(table),target=clone.querySelector('[data-full-list-print]');if(!render||!target)return;const all=render();target.innerHTML=all.html;const footer=clone.querySelector('[data-list-count]');if(footer)footer.textContent=all.count+CWSL.t(' gefilterde rijen');});
    clone.querySelectorAll('[hidden],.no-print,.cws-table-selectionbar,.cws-selection-cell,.cws-row-menu').forEach(el=>el.remove());
    clone.querySelectorAll('button.cp-day,button.cp-link').forEach(button=>{const div=document.createElement('div');div.className=button.className;div.innerHTML=button.innerHTML;clone.contains(button)&&button.replaceWith(div);});
    clone.querySelectorAll('.cp-week').forEach(grid=>{
      const cells=Array.from(grid.children),columns=cells.findIndex((cell,index)=>index>0&&!cell.classList.contains('cp-headcell'))||6;
      if(columns<2)return;const table=document.createElement('table');table.className='cp-table cp-week-print';
      table.innerHTML=CWSL.html('<thead><tr>')+cells.slice(0,columns).map(cell=>CWSL.html('<th>')+cell.innerHTML+'</th>').join('')+CWSL.html('</tr></thead><tbody>')+Array.from({length:Math.ceil((cells.length-columns)/columns)},(_,index)=>CWSL.html('<tr>')+cells.slice(columns+index*columns,columns+(index+1)*columns).map(cell=>CWSL.html('<td>')+cell.innerHTML+'</td>').join('')+'</tr>').join('')+'</tbody>';
      grid.replaceWith(table);
    });
    clone.querySelectorAll('input,select,textarea').forEach(el=>{const text=document.createElement('span');text.textContent=el.tagName==='SELECT'?(el.selectedOptions[0]?.textContent||''):['checkbox','radio'].includes(el.type)?(el.checked?CWSL.t('Ja'):CWSL.t('Nee')):el.value;el.replaceWith(text);});
    return clone.innerHTML;
  }
  function printPlanningDay(dateIso){
    return printAssignments({period:'day',anchor:dateIso});
  }
  function assignmentPrintRange(chosen){
    const anchor=String(chosen.anchor||'');
    if(!/^\d{4}-\d{2}-\d{2}$/.test(anchor)||!Number.isFinite(Date.parse(anchor+'T00:00:00Z'))||new Date(anchor+'T00:00:00Z').toISOString().slice(0,10)!==anchor)throw new Error(CWSL.t('Kies een geldige planningsdatum.'));
    if(chosen.period==='day')return{start:anchor,end:anchor};
    if(chosen.period==='week'){const start=startOfWeekIso(anchor);return{start,end:addDaysIso(start,6)};}
    const start=anchor.slice(0,7)+'-01',end=new Date(Date.UTC(+anchor.slice(0,4),+anchor.slice(5,7),0)).toISOString().slice(0,10);
    return{start,end};
  }
  function printAssignments({own=false,period='week',anchor=planningAnchorDate(),onlyIds=null}={}){
    const snapshot=structuredClone(state()),user=structuredClone(CP().cws()?.getCurrentUser?.()||snapshot.user||{}),resources=CP().resources(snapshot),byResource=new Map(resources.map(row=>[String(row.id),row.name||row.id]));
    const names=ids=>(ids||[]).map(id=>byResource.get(String(id))||String(id)).join(', ');
    const assignments=(own?CP().ownAssignments(snapshot,user):visibleAssignments(snapshot)).filter(row=>!onlyIds||onlyIds.map(String).includes(String(row.id)));
    const columns=[['date',CWSL.t('Datum')],['time',CWSL.t('Tijd')],['project',CWSL.t('Project')],['task',CWSL.t('Taak')],['department',CWSL.t('Afdeling')],['employees',CWSL.t('Resources')],['location',CWSL.t('Locatie')],['equipment',CWSL.t('Materieel')],['tools',CWSL.t('Gereedschap')],['hours',CWSL.t('Uren')],['notes',CWSL.t('Opmerkingen')]].map(([key,label])=>({key,label}));
    const rows=assignments.map(a=>({id:a.id,date:a.date,hours:Number(a.hours)||0,departmentId:a.departmentId||'',values:{date:fmtDate(a.date),time:(a.startTime||'Tijd te bepalen')+(a.endTime?'–'+a.endTime:''),project:[snapshot.projects?.byId?.[a.projectId]?.nr||a.projectId,snapshot.projects?.byId?.[a.projectId]?.name].filter(Boolean).join(' · '),task:a.title||'Taak',department:CP().departmentLabel(a.departmentId,snapshot),employees:names(a.employeeIds),location:a.location||'',equipment:names(a.equipmentIds),tools:names(a.toolIds),hours:Number(a.hours)||0,notes:a.notes||''}}));
    const resourceId=String(snapshot.ui?.departmentPlanningResource||''),context=own?'Alleen aan u toegewezen werkzaamheden':[selectedDept(snapshot)?CP().departmentLabel(selectedDept(snapshot),snapshot):'Alle afdelingen',resourceId?`Resource: ${byResource.get(resourceId)||resourceId}`:'Alle resources'].join(' · ');
    const dateRange=chosen=>{const range=assignmentPrintRange(chosen);return `${fmtDate(range.start)} t/m ${fmtDate(range.end)}`;};
    window.UI.printTable({key:own?'own-work':onlyIds?'planning-task':'department-planning',title:own?CWSL.t('Mijn werk'):onlyIds?CWSL.t('Taak'):CWSL.t('Afdelingsplanning'),subtitle:context,columns,rows,departments:CP().departments(snapshot).map(id=>({id,name:CP().departmentLabel(id,snapshot)})),paper:'A3 landscape',defaults:{period,anchor,layout:own||period==='day'?'list':'calendar'},fields:[...(!onlyIds?[{key:'period',label:CWSL.t('Periode'),options:[{value:'day',label:CWSL.t('Dag')},{value:'week',label:CWSL.t('Week')},{value:'month',label:CWSL.t('Maand')}]},{key:'anchor',type:'date',label:CWSL.t('Planningsdatum')}]:[]),{key:'layout',label:CWSL.t('Weergave'),help:CWSL.t('De taaklijst toont alle regels onder elkaar. De kalender groepeert alle taken per dag.'),options:[{value:'list',label:CWSL.t('Volledige taaklijst')},{value:'calendar',label:CWSL.t('Kalender per dag')}]}],filterRow:(row,chosen)=>{const range=assignmentPrintRange(chosen);return row.date>=range.start&&row.date<=range.end;},summary:(visible,chosen)=>CWSL.text`${dateRange(chosen)} · ${visible.length} planningregels · ${CP().round(visible.reduce((sum,row)=>sum+row.hours,0))} uur`,description:chosen=>CWSL.text`${context} · ${dateRange(chosen)}. Alle taken binnen deze selectie worden afgedrukt.`,extraCss:'.cp-calendar-print{table-layout:fixed}.cp-calendar-print th{text-align:center}.cp-calendar-print td{vertical-align:top}.cp-calendar-print tr{break-inside:auto}.cp-calendar-task{padding:5px;margin:4px 0;background:#eff6ff;border-left:3px solid #176be8;break-inside:avoid}.cp-calendar-task strong,.cp-calendar-task span{display:block}.cp-calendar-print .nonwork{background:#e2e8f0}',renderRows:(visible,chosen)=>{
      if(chosen.layout!=='calendar')return '';
      const range=assignmentPrintRange(chosen),start=chosen.period==='day'?range.start:startOfWeekIso(range.start),days=[];
      for(let date=start;date<=range.end;date=addDaysIso(date,1))days.push(date);
      const width=chosen.period==='day'?1:7;while(days.length%width)days.push(addDaysIso(days.at(-1),1));
      const headers=width===1?[CWSL.t('Dag')]:[CWSL.t('Maandag'),CWSL.t('Dinsdag'),CWSL.t('Woensdag'),CWSL.t('Donderdag'),CWSL.t('Vrijdag'),CWSL.t('Zaterdag'),CWSL.t('Zondag')];
      const cells=days.map(date=>CWSL.html('<td class="cp-day ')+(CP().isNonWorkingDate(snapshot,date)?'nonwork':'')+CWSL.html('"><strong>')+esc(fmtDate(date))+'</strong>'+visible.filter(row=>row.date===date).map(row=>CWSL.html('<div class="cp-calendar-task" data-print-row="')+esc(row.id)+CWSL.html('"><strong>')+esc(row.values.task)+CWSL.html('</strong><span>')+esc(row.values.project)+CWSL.html('</span><span>')+esc([row.values.time,row.values.department,row.values.employees,`${row.hours} u`].filter(Boolean).join(' · '))+'</span>'+(row.values.notes?CWSL.html('<span>')+esc(row.values.notes)+'</span>':'')+'</div>').join('')+'</td>');
      const month=chosen.period==='month'?new Date(range.start+'T00:00:00Z').toLocaleDateString(CWSL.locale(),{month:'long',year:'numeric',timeZone:'UTC'}):'';
      return CWSL.html('<table class="cp-calendar-print">')+(month?'<caption style="text-align:left;font-size:16px;font-weight:bold;padding:0 0 8px">'+esc(month.charAt(0).toUpperCase()+month.slice(1))+'</caption>':'')+CWSL.html('<thead><tr>')+headers.map(label=>CWSL.html('<th>')+esc(label)+'</th>').join('')+CWSL.html('</tr></thead><tbody>')+Array.from({length:cells.length/width},(_,index)=>CWSL.html('<tr>')+cells.slice(index*width,(index+1)*width).join('')+'</tr>').join('')+'</tbody></table>';
    }});
  }
  function printCurrent(title){
    const node=root().querySelector('.cp-content');if(!node)return;
    const planning=moduleName()==='afdelingsplanning';
    if(planning)return printAssignments({period:({dag:'day',week:'week',maand:'month'})[activePlanningTab()]||'month'});
    if(moduleName()==='rollenrechten'&&rolesTab==='users'){
      const users=accountPrintSnapshots.get($('[data-accounts-list]'));if(!users)return notify(CWSL.t('De accounts zijn nog niet beschikbaar om af te drukken.'));
      return window.UI.printTable({key:'accounts',title:CWSL.t('Accounts en afdelingstoegang'),subtitle:CWSL.t('Gebruikers'),paper:'A4 landscape',columns:[['name',CWSL.t('Naam')],['email',CWSL.t('E-mail')],['role',CWSL.t('Rol')],['department',CWSL.t('Toegewezen afdelingen')],['status',CWSL.t('Status')]].map(([key,label])=>({key,label})),rows:users.map((user,index)=>({id:String(user.id||user.email||index),active:!!Number(user.active),departmentIds:user.departmentIds||[],values:{name:user.display_name||user.displayName||'',email:user.email,role:user.role,department:(user.departmentIds||[]).map(id=>CP().departmentLabel(id)).join(', ')||'Zonder afdeling',status:Number(user.active)?'Actief':'Inactief'}})),departments:CP().departments().map(id=>({id,name:CP().departmentLabel(id)})),departmentLabel:'Toegewezen afdeling',departmentHelp:'Filtert op expliciet toegewezen accountafdelingen.',defaults:{status:'all'},fields:[{key:'status',label:CWSL.t('Accountstatus'),options:[{value:'all',label:CWSL.t('Alle accounts')},{value:'active',label:CWSL.t('Actieve accounts')},{value:'inactive',label:CWSL.t('Inactieve accounts')}]}],filterRow:(row,chosen)=>chosen.status==='all'||(chosen.status==='active'?row.active:!row.active)});
    }
    if(moduleName()==='rollenrechten'&&rolesTab==='invites'){
      return window.UI.printTable({key:'invitations',title:CWSL.t('Uitnodigingen'),subtitle:CWSL.t('Geregistreerde uitnodigingen'),paper:'A4 landscape',columns:[['email',CWSL.t('E-mail')],['role',CWSL.t('Rol')],['department',CWSL.t('Afdeling')],['invited',CWSL.t('Uitgenodigd')],['expires',CWSL.t('Verloopt')],['status',CWSL.t('Status')]].map(([key,label])=>({key,label})),rows:(state().portalInvites||[]).map((invite,index)=>({id:String(index),departmentId:invite.departmentId||'',values:{email:invite.email,role:invite.role,department:CP().departmentLabel(invite.departmentId),invited:invite.invitedAt,expires:invite.expiresAt,status:invite.revokedAt?'Ingetrokken':invite.sentAt?'Verzonden':'Geregistreerd; niet verzonden'}})),departments:CP().departments().map(id=>({id,name:CP().departmentLabel(id)}))});
    }
    const subtitle=planning?`${planningAnchorDate()} · ${activePlanningTab()} · ${selectedDept()?CP().departmentLabel(selectedDept()):"Alle afdelingen"}`:"CWS Planning";
    const body=printableContent(node),rights=moduleName()==='rollenrechten'&&rolesTab==='rights';
    CP().printHtml(title,body,{paper:planning||['resources','conflicten','werkvoorraad','rollenrechten'].includes(moduleName())?"A3 landscape":"A4 portrait",subtitle:rights?CWSL.t('Rechtenmatrix'):subtitle,...(rights?{key:'rights',defaults:{descriptions:false},fields:[{key:'descriptions',type:'checkbox',label:CWSL.t('Rolbeschrijvingen meenemen'),persist:false}],renderContent:chosen=>{const clone=document.createElement('div');clone.innerHTML=body;clone.querySelectorAll('details').forEach(section=>{if(chosen.descriptions)section.open=true;else section.remove();});return{body:clone.innerHTML,summary:'Geldende rechten per accountrol'};}}:{})});
  }
  function bindTaskInteractions(){
    $$("[data-assignment-id]").forEach(node => {
      node.addEventListener("dragstart", event => {
        const a=allAssignments().find(row=>row.id===node.dataset.assignmentId);
        if(!a || !CP().canEditDepartment(a.departmentId)){ event.preventDefault(); return; }
        event.dataTransfer.setData("text/cws-assignment", node.dataset.assignmentId);
      });
      node.addEventListener("click", event => {
        event.stopPropagation();
        openTaskDetail(node.dataset.assignmentId);
      });
      node.addEventListener("dblclick", event => {
        event.stopPropagation();
        openTaskDetail(node.dataset.assignmentId);
      });
      node.addEventListener("contextmenu", event => CP().showContextMenu(event, [
        { label:CWSL.t("Details"), action:() => openTaskDetail(node.dataset.assignmentId) },
        { label:CWSL.t("Open project"), action:() => CP().route("projecten") },
        { label:CWSL.t("Open Gantt"), action:() => CP().route("gantt") },
        { label:CWSL.t("Open conflicten"), action:() => CP().route("conflicten") },
        { label:CWSL.t("Print taak"), action:() => {const assignment=allAssignments().find(row=>String(row.id)===String(node.dataset.assignmentId));if(assignment)printAssignments({period:'day',anchor:assignment.date,onlyIds:[assignment.id]});} }
      ]));
      CP().bindLongPress(node, point => CP().showContextMenu(point, [
        { label:CWSL.t("Details"), action:() => openTaskDetail(node.dataset.assignmentId) },
        { label:CWSL.t("Open dagplanning"), action:() => CP().route("afdelingsplanning-dag") }
      ]));
    });
  }
  function bindDropTargets(){
    $$("[data-drop-date]").forEach(cell => {
      cell.addEventListener("dragover", event => { if(CP().canEdit()) event.preventDefault(); });
      cell.addEventListener("click", event => {
        if(event.target.closest("[data-assignment-id]")) return;
        openAssignmentModal(cell.dataset.dropDate, cell.dataset.resourceId || "", "", cell.dataset.dropTime || "08:00");
      });
      cell.addEventListener("drop", event => {
        if(!CP().canEdit()) return;
        event.preventDefault();
        const assignmentId = event.dataTransfer.getData("text/cws-assignment");
        const queueId = event.dataTransfer.getData("text/cws-queue");
        const st = state();
        const source = CP().assignmentsFromGantt(st).find(a => a.id === assignmentId) || CP().workQueue(st).find(a => a.id === queueId);
        if(!source) return;
        const target = { date:cell.dataset.dropDate, resourceId:cell.dataset.resourceId || "",
          departmentId:cell.dataset.rowDept || source.departmentId || "",
          startTime:cell.dataset.dropTime || source.startTime || "" };
        if(!CP().canEditDepartment(source.departmentId) || !CP().canEditDepartment(target.departmentId))return notify(CWSL.t("Verplaatsen kan alleen binnen uw toegewezen afdeling."));
        const candidate = JSON.parse(JSON.stringify(st));
        const result = CP().movePlanningAssignment(candidate,source.id,target);
        if(!result.ok){ notify(result.error); return; }
        const risks = CP().conflicts(candidate).filter(c => c.date === target.date && c.severity === "Hoog" && (!c.departmentId || norm(c.departmentId) === norm(target.departmentId)));
        if(risks.length && !window.confirm(CWSL.text`${risks.length} capaciteits- of overlapconflict(en) op deze dag.\n${risks.map(c => c.cause).join("\n")}\n\nToch verplaatsen?`)) return;
        CP().cws()?.setState?.(draft => {
          const moved = CP().movePlanningAssignment(draft,source.id,target);
          if(!moved.ok) throw new Error(moved.error);
          return draft;
        }, { userAction:true, reason:"planning-assignment-move" });
        notify(CWSL.text`${source.title || CWSL.t("Taak")} verplaatst naar ${fmtDate(target.date)}${risks.length ? CWSL.text` · ${risks.length} aandachtspunten` : ""}.`);
        render();
      });
    });
  }
  function bindCommon(){
    $$('[data-list-search]').forEach(input=>input.oninput=()=>{const q=norm(input.value);$$('.cp-table tbody tr').forEach(row=>{row.hidden=!!q&&!norm(row.textContent).includes(q);});});
    $$('[data-planning-resource]').forEach(select=>select.onchange=()=>{mutateUi(ui=>{ui.departmentPlanningResource=select.value;},"planning-resource");renderPlanning();});
    $$("[data-route]").forEach(button => button.onclick = () => {
      const route = button.dataset.route || "";
      if(route.includes("maand")) setPlanningTab("maand");
      if(route.includes("week")) setPlanningTab("week");
      if(route.includes("dag")) setPlanningTab("dag");
      CP().route(route);
    });
    $$("[data-print-current]").forEach(button => button.onclick = () => printCurrent(document.querySelector(".cp-head h1")?.textContent || "CWS Planning"));
    $$("[data-plan-shift]").forEach(button => button.onclick = () => {
      setPlanningDate(CP().shiftPlanningDate(planningAnchorDate(), activePlanningTab(), Number(button.dataset.planShift || 0)));
      renderPlanning();
    });
    $$("[data-plan-today]").forEach(button => button.onclick = () => {
      setPlanningDate(todayIso());
      renderPlanning();
    });
    $$("[data-planning-date]").forEach(input => input.onchange = () => {
      setPlanningDate(input.value);
      renderPlanning();
    });
    $$("[data-planning-dept]").forEach(select => select.onchange = () => {
      mutateUi(ui=>{ui.departmentPlanningResource="";},"planning-resource-reset");
      setPlanningDept(select.value);
      renderPlanning();
    });
    $$("[data-add-planning]").forEach(button => button.onclick = () => openAssignmentModal());
    $$("[data-run-planning-check]").forEach(button => button.onclick = () => openPlanningCheck());
    $$("[data-open-scenario]").forEach(button => button.onclick = () => openScenarioModal());
    $$("[data-day-date]").forEach(day => {
      day.onclick = () => openDayDetail(day.dataset.dayDate);
      day.oncontextmenu = event => CP().showContextMenu(event, [
        { label:CWSL.t("Details"), action:() => openDayDetail(day.dataset.dayDate) },
        { label:CWSL.t("Open dagplanning"), action:() => { setPlanningDate(day.dataset.dayDate); CP().route("afdelingsplanning-dag"); } },
        { label:CWSL.t("Open weekplanning"), action:() => { setPlanningDate(day.dataset.dayDate); CP().route("afdelingsplanning-week"); } },
        { label:CWSL.t("Open capaciteit"), action:() => CP().route("capaciteit") },
        { label:CWSL.t("Print dag"), action:() => printPlanningDay(day.dataset.dayDate) }
      ]);
    });
    $$("[data-queue-id]").forEach(node => {
      node.addEventListener("dragstart", event => {
        const q=CP().workQueue(state()).find(row=>row.id===node.dataset.queueId);
        if(!q || !CP().canEditDepartment(q.departmentId)){ event.preventDefault(); return; }
        event.dataTransfer.setData("text/cws-queue", node.dataset.queueId);
      });
      node.onclick = () => openQueueDetail(node.dataset.queueId);
      node.ondblclick = () => openQueueDetail(node.dataset.queueId);
      node.oncontextmenu = event => CP().showContextMenu(event, [
        { label:CWSL.t("Details"), action:() => openQueueDetail(node.dataset.queueId) },
        { label:CWSL.t("Plan deze taak"), action:() => openAssignmentModal(planningAnchorDate(), "", node.dataset.queueId) },
        { label:CWSL.t("Open weekplanning"), action:() => CP().route("afdelingsplanning-week") },
        { label:CWSL.t("Open dagplanning"), action:() => CP().route("afdelingsplanning-dag") }
      ]);
    });
    $$("[data-resource-tab]").forEach(button => button.onclick = () => {
      document.body.dataset.resourceType = button.dataset.resourceTab;
      renderResources();
    });
    $$("[data-invite-resource]").forEach(button => button.onclick = () => inviteResource(button.dataset.inviteResource));
    $$("[data-resource-detail]").forEach(button => button.onclick = () => openResourceDetail(button.dataset.resourceDetail));
    $$("[data-revoke-invite]").forEach(button => button.onclick = () => {
      const index = Number(button.dataset.revokeInvite);
      CP().cws()?.setState?.(draft => {
        if(Array.isArray(draft.portalInvites) && draft.portalInvites[index]) draft.portalInvites[index].revokedAt = new Date().toISOString();
        return draft;
      }, { userAction:true, reason:"invite-revoke" });
      notify(CWSL.t("Token ingetrokken."));
      renderRoles();
    });
    $$("[data-role-permission]").forEach(input => input.onchange = () => updateRolePermission(input.dataset.roleId, input.dataset.rolePermission, input.checked));
    $$("[data-role-name]").forEach(input => input.onchange = () => updateRoleName(input.dataset.roleName, input.value));
    $$("[data-new-role]").forEach(button => button.onclick = () => openNewRoleModal());
    $$("[data-new-invite]").forEach(button => button.onclick = () => openInviteModal());
    $$("[data-company-users]").forEach(button => button.onclick = () => openCompanyUsers());
    $$("[data-security-check]").forEach(button => button.onclick = () => openSecurityCheck());
    $$("[data-seen-work]").forEach(button => button.onclick = () => CP().openModal(CWSL.t("Gezien"), CWSL.html("<p>Werkoverzicht is gemarkeerd als gezien voor deze sessie.</p>")));
    $$("[data-resolve-conflict]").forEach(button => button.onclick = () => openConflictWizard(button.dataset.resolveConflict));
    $$("tr[data-resource-id]").forEach(row => row.ondblclick = () => openResourceDetail(row.dataset.resourceId));
    $$("tr[data-conflict-type]").forEach(row => row.ondblclick = () => openConflictWizard(row.dataset.conflictIndex || 0));
    bindTaskInteractions();
    bindDropTargets();
  }

  function render(){
    const mod = moduleName();
    if(!window.CWS_InteractivePlanning){
      root().innerHTML = CWSL.html("<div class='cp-card'>Interactielaag niet geladen.</div>");
      return;
    }
    if(mod === "werkvoorraad") return renderWorkload();
    if(mod === "resources") return renderResources();
    if(mod === "conflicten") return renderConflicts();
    if(mod === "mijnwerk") return renderMyWork();
    if(mod === "rollenrechten") return renderRoles();
    return renderPlanning();
  }

  window.CWS_CompletePromptLayers = { render, marker:"CWS_COMPLETE_PROMPT_LAYERS_V192" };
  render();
})();
