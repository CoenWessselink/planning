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

  const PERMISSIONS = [
    ["view_projects", "Projecten zien"],
    ["edit_projects", "Projecten wijzigen"],
    ["view_planning", "Planning zien"],
    ["edit_planning", "Planning wijzigen"],
    ["planning_assign", "Werk toewijzen"],
    ["invite_employee", "Medewerkers uitnodigen"],
    ["view_resources", "Resources zien"],
    ["view_own_work", "Eigen werk"],
    ["admin_settings", "Beheer"],
    ["print_export", "Print/export"]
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
    return value.length >= 10 ? `${value.slice(8, 10)}-${value.slice(5, 7)}-${value.slice(0, 4)}` : value;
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
    const tabs = options.tabs ? `<div class="cp-tabs no-print">${options.tabs}</div>` : "";
    root().innerHTML = `<section class="cp-shell" data-cp-shell="${esc(moduleName())}">
      <header class="cp-head">
        <div><h1>${esc(title)}</h1><p>${esc(subtitle)}</p></div>
        <div class="cp-row no-print">${options.actions || ""}</div>
      </header>
      ${tabs}
      <main class="cp-content">${body}</main>
    </section>`;
  }
  function btn(label, attrs = "", cls = ""){
    return `<button class="cp-btn ${cls}" type="button" ${attrs}>${esc(label)}</button>`;
  }
  function table(headers, rows, attrs = ""){
    return `<div class="cp-scroll" ${attrs}><table class="cp-table"><thead><tr>${headers.map(h => `<th>${esc(h)}</th>`).join("")}</tr></thead><tbody>${rows.join("") || `<tr><td colspan="${headers.length}" class="cp-muted">Geen gegevens gevonden in de huidige planning.</td></tr>`}</tbody></table></div>`;
  }
  function projectLabel(projectId){
    const st = state();
    const p = st.projects?.byId?.[projectId] || {};
    return [p.nr || projectId, p.name].filter(Boolean).join(" - ");
  }
  function selectedDept(st = state()){
    return String(st.ui?.departmentPlanningDept || "").trim();
  }
  function allAssignments(st = state()){
    return CP().assignmentsFromGantt(st).filter(a => a.date).sort((a, b) => String(a.date).localeCompare(String(b.date)) || String(a.startTime || "").localeCompare(String(b.startTime || "")));
  }
  function visibleAssignments(st = state(), list = allAssignments(st)){
    const dept = selectedDept(st);
    return dept ? list.filter(a => norm(a.departmentId) === norm(dept)) : list;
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
    const st = state();
    const anchor = planningAnchorDate(st);
    const depts = CP().reportDepartments(st);
    const dept = selectedDept(st);
    const deptOptions = [`<option value="">Alle afdelingen</option>`].concat(depts.map(d => `<option value="${esc(d)}" ${norm(d) === norm(dept) ? "selected" : ""}>${esc(CP().departmentLabel(d,st))}</option>`)).join("");
    const assignments = visibleAssignments(st);
    const queue = CP().workQueue(st);
    const conflicts = CP().conflicts(st);
    return `<section class="cp-toolbar cp-planning-toolbar no-print">
      <div class="cp-row">
        ${btn("Vorige", "data-plan-shift='-1'")}
        <input class="cp-input" type="date" data-planning-date value="${esc(anchor)}" aria-label="Planningsdatum">
        ${btn("Vandaag", "data-plan-today")}
        ${btn("Volgende", "data-plan-shift='1'")}
        <select class="cp-select" data-planning-dept aria-label="Afdeling">${deptOptions}</select>
      </div>
      <div class="cp-row">
        ${btn("Nieuwe planning", "data-add-planning", "primary")}
        ${btn("Werkbaarheidstest", "data-run-planning-check")}
        ${btn("What-if scenario", "data-open-scenario")}
      </div>
      <div class="cp-summary-grid">
        <span><b>${assignments.length}</b> geplande regels</span>
        <span><b>${queue.length}</b> in werkvoorraad</span>
        <span><b>${conflicts.length}</b> aandachtspunten</span>
        <span><b>${esc(tab)}</b> actieve weergave</span>
      </div>
    </section>`;
  }
  function assignmentMatchesRow(assignment, row){
    const ids = assignment.employeeIds || [];
    if(row.isDept) return !ids.length && norm(assignment.departmentId) === norm(row.dept);
    return ids.map(String).includes(String(row.id));
  }
  function resourceRows(st = state()){
    const dept = selectedDept(st);
    const depts = dept ? [dept] : CP().reportDepartments(st);
    const deptRows = depts.map(d => ({ id:`dept:${d}`, name:`Afdeling ${CP().departmentLabel(d,st)}`, dept:d, type:"afdeling", isDept:true }));
    const employees = CP().resources(st, "employee").filter(r => !dept || norm(r.dept) === norm(dept));
    const visible = visibleAssignments(st), employeeIds = new Set(employees.map(r=>String(r.id)));
    if(!dept && visible.some(a=>!a.departmentId && !(a.employeeIds || []).length)) deptRows.unshift({id:"dept:",name:"Afdeling nog te bepalen",dept:"",type:"afdeling",isDept:true});
    visible.forEach(a=>(a.employeeIds || []).forEach(id=>{
      if(employeeIds.has(String(id)))return;
      employees.push({id,name:`Medewerker ${id} · koppeling controleren`,dept:a.departmentId || "",type:"employee"});employeeIds.add(String(id));
    }));
    return deptRows.concat(employees);
  }
  function taskBlock(a, cls = ""){
    return `<span class="cp-task ${cls}" draggable="${CP().canEditDepartment(a.departmentId)}" data-assignment-id="${esc(a.id)}" data-project-id="${esc(a.projectId || "")}" data-task-title="${esc(a.title || "")}" title="Klik voor details">
      <strong>${esc(a.title || "Taak")}</strong><br>
      <span class="cp-muted">${esc(a.startTime || "Tijd nog te bepalen")} | ${esc(projectLabel(a.projectId))} | ${esc(a.departmentId || "")} | ${esc(a.hours || 0)}u</span>
    </span>`;
  }
  function queueBlock(q){
    return `<span class="cp-task warn" draggable="${CP().canEditDepartment(q.departmentId)}" data-queue-id="${esc(q.id)}" title="Klik om te plannen">
      <strong>${esc(q.title)}</strong><br>
      <span class="cp-muted">${esc(projectLabel(q.projectId))} | ${esc(q.hours || 0)}u | ${esc(q.status || "nog te plannen")}</span>
    </span>`;
  }

  function renderPlanning(){
    const tab = activePlanningTab();
    const tabs = [
      routeTab("afdelingsplanning-maand", "Maand", tab === "maand"),
      routeTab("afdelingsplanning-week", "Week", tab === "week"),
      routeTab("afdelingsplanning-dag", "Dag", tab === "dag"),
      routeTab("werkvoorraad", "Werkvoorraad", false),
      routeTab("resources", "Resources", false),
      routeTab("conflicten", "Conflicten", false)
    ].join("");
    const content = planningToolbar(tab) + (tab === "dag" ? dayPlanning() : tab === "week" ? weekPlanning() : monthPlanning());
    shell("Afdelingsplanning", "Werk verdelen vanuit Gantt, capaciteit en werkvoorraad", content, { tabs, actions:btn("Print", "data-print-current") });
    bindCommon();
  }
  function monthPlanning(){
    const st = state();
    const anchor = planningAnchorDate(st);
    const first = toDate(startOfWeekIso(`${anchor.slice(0,7)}-01`));
    const assignments = visibleAssignments(st);
    const depts = selectedDept(st) ? [selectedDept(st)] : CP().reportDepartments(st);
    const days = Array.from({ length:42 }, (_, i) => {
      const date = new Date(first.getTime());
      date.setUTCDate(first.getUTCDate() + i);
      const dateIso = iso(date);
      const items = assignments.filter(a => a.date === dateIso);
      const planned = items.reduce((sum, a) => sum + Number(a.hours || 0), 0);
      const available = depts.reduce((sum, dept) => sum + CP().availableByDeptDay(st, dept, dateIso), 0);
      const pct = available ? Math.round(planned / available * 100) : null;
      const cls = (planned > 0 && !available) || pct > 100 ? "red" : pct > 95 ? "orange" : pct > 0 ? "green" : "gray";
      const preview = items.slice(0, 3).map(a => `<span>${esc(a.title || "Taak")}</span>`).join("");
      return `<button class="cp-day ${cls} cp-context-target" data-day-date="${dateIso}" type="button">
        <span class="cp-day-title">${esc(fmtDate(dateIso).slice(0, 5))}</span>
        <strong>${Math.round(planned)}u gepland</strong>
        <span class="cp-muted">${Math.round(available)}u beschikbaar | ${pct === null ? (planned ? "Geen capaciteit" : "—") : `${pct}%`}</span>
        <span class="cp-day-mini">${preview || "Klik voor details/plannen"}${items.length > 3 ? `<span>+ ${items.length - 3} meer · klik voor alle taken</span>` : ""}</span>
      </button>`;
    }).join("");
    return `<div class="cp-scroll-hint">Klik op een dag voor detail, planning toevoegen of doorklik naar dag/week.</div><div class="cp-month">${days}</div>`;
  }
  function weekPlanning(){
    const st = state();
    const days = weekDaysFromAnchor(st);
    const assignments = visibleAssignments(st);
    const rowsData = resourceRows(st);
    const conflicts = CP().conflicts(st);
    const header = `<div class="cp-headcell">Resource / team</div>${days.map(d => `<div class="cp-headcell">${esc(d.label)}<br><span class="cp-muted">${esc(fmtDate(d.date).slice(0, 5))}</span></div>`).join("")}`;
    const rows = rowsData.map(row => {
      const cells = days.map(day => {
        const items = assignments.filter(a => a.date === day.date && assignmentMatchesRow(a, row));
        const conflict = conflicts.some(c => c.date === day.date && (!c.departmentId || norm(c.departmentId) === norm(row.dept)));
        return `<div class="cp-cell cp-clickable" data-drop-date="${esc(day.date)}" data-resource-id="${esc(row.isDept ? "" : row.id || "")}" data-row-dept="${esc(row.dept || "")}">${items.map(a => taskBlock(a, conflict ? "conflict" : "")).join("") || `<span class="cp-empty-slot">+ plannen</span>`}</div>`;
      }).join("");
      return `<div class="cp-cell"><strong>${esc(row.name || row.id)}</strong><br><span class="cp-muted">${esc(row.type || "resource")} | ${esc(row.dept || "")}</span></div>${cells}`;
    }).join("");
    const queue = CP().workQueue(st).map(queueBlock).join("") || `<p class="cp-muted">Geen werkvoorraad buiten planning gevonden.</p>`;
    return `<section class="cp-grid cp-cols-2"><article class="cp-card"><h2>Werkvoorraad</h2><p class="cp-muted">Klik of sleep een item naar een dag/resource.</p>${queue}</article><div><div class="cp-scroll-hint">Horizontaal scrollen voor meer resources/dagen</div><div class="cp-scroll"><div class="cp-week">${header}${rows}</div></div></div></section>`;
  }
  function dayPlanning(){
    const st = state();
    const day = planningAnchorDate(st);
    const rowsData = resourceRows(st);
    const assignments = visibleAssignments(st).filter(a => a.date === day);
    const dayResources = rowsData.length ? rowsData : [{ id:"", name:"Geen resources ingericht", type:"resource", dept:"" }];
    const minWidth = Math.max(420, 92 + dayResources.length * 165);
    const gridStyle = `grid-template-columns:92px repeat(${dayResources.length},minmax(165px,1fr));min-width:${minWidth}px`;
    const header = `<div class="cp-headcell">Tijd</div>${dayResources.map(r => `<div class="cp-headcell">${esc(r.name || r.id)}<br><span class="cp-muted">${esc(r.type || "employee")}</span></div>`).join("")}`;
    const rows = [`<div class="cp-cell cp-time">Tijd te bepalen</div>`];
    dayResources.forEach(r => rows.push(`<div class="cp-cell">${assignments.filter(a => CP().timeMinutes(a.startTime) === null && assignmentMatchesRow(a,r)).map(a => taskBlock(a)).join("") || "—"}</div>`));
    const actualHours = assignments.map(a => CP().timeMinutes(a.startTime)).filter(v => v !== null).map(v => Math.floor(v / 60));
    const firstHour = Math.min(6, ...actualHours), lastHour = Math.max(18, ...actualHours);
    for(let hour = firstHour; hour <= lastHour; hour += 1){
      rows.push(`<div class="cp-cell cp-time ${day === todayIso() && hour === new Date().getHours() ? "cp-now" : ""}">${pad(hour)}:00</div>`);
      dayResources.forEach(r => {
        const time = `${pad(hour)}:00`;
        const items = assignments.filter(a => CP().timeMinutes(a.startTime) !== null && Math.floor(CP().timeMinutes(a.startTime) / 60) === hour && assignmentMatchesRow(a, r));
        rows.push(`<div class="cp-cell cp-clickable" data-drop-date="${esc(day)}" data-drop-time="${time}" data-resource-id="${esc(r.isDept ? "" : r.id || "")}" data-row-dept="${esc(r.dept || "")}">${items.map(a => taskBlock(a)).join("") || `<span class="cp-empty-slot">+ plannen</span>`}</div>`);
      });
    }
    return `<article class="cp-card cp-day-summary"><h2>${esc(fmtDate(day))}</h2><p class="cp-muted">${assignments.length} regels zichtbaar. Klik een leeg vak om direct te plannen.</p></article><div class="cp-scroll-hint">Horizontaal scrollen voor meer resources</div><div class="cp-scroll"><div class="cp-dayplan" style="${gridStyle}">${header}${rows.join("")}</div></div>`;
  }

  function renderWorkload(){
    const st = state();
    const groups = [
      ["Nog te plannen", q => /nog|plan/i.test(q.status || "")],
      ["Vandaag", q => q.deadline === todayIso()],
      ["Deze week", q => q.deadline >= startOfWeekIso(todayIso()) && q.deadline <= addDaysIso(startOfWeekIso(todayIso()),6)],
      ["Te laat", q => q.deadline && q.deadline < todayIso()],
      ["Geblokkeerd", q => /blok/i.test(q.status || q.reason || "")],
      ["Wacht op materiaal", q => /materiaal/i.test(q.status || q.reason || "")],
      ["Wacht op tekening", q => /tekening/i.test(q.status || q.reason || "")],
      ["Zonder medewerker/materieel/gereedschap", q => !q.resourceId]
    ];
    const queue = CP().workQueue(st);
    const cards = groups.map(([label, fn]) => {
      const items = queue.filter(fn);
      return `<article class="cp-card"><h2>${esc(label)}</h2>${items.map(queueBlock).join("") || `<p class="cp-muted">Geen items.</p>`}</article>`;
    }).join("");
    shell("Werkvoorraad", "Nog te plannen werk, blokkades en ontbrekende resources", `<section class="cp-workqueue">${cards}</section>`, { actions:btn("Planning toevoegen", "data-add-planning", "primary") + btn("Print werkvoorraad", "data-print-current") });
    bindCommon();
  }
  function renderResources(){
    const tab = new URLSearchParams(location.search).get("type") || document.body.dataset.resourceType || "employee";
    const tabs = ["employee","equipment","tool"].map(type => btn(type === "employee" ? "Medewerkers" : type === "equipment" ? "Materieel" : "Gereedschap", `data-resource-tab="${type}"`, tab === type ? "active" : "")).join("");
    const rows = CP().resources(state(), tab).map(r => `<tr data-resource-id="${esc(r.id)}"><td><strong>${esc(r.name || r.id)}</strong><br><span class="cp-muted">${esc(r.email || "")}</span></td><td>${esc(r.type || tab)}</td><td>${esc(r.dept || "")}</td><td>${esc(r.daily || r.ma || "")}</td><td><span class="cp-pill ${r.active === false ? "gray" : "green"}">${r.active === false ? "Niet actief" : "Actief"}</span></td><td>${tab === "employee" ? btn("Medewerker uitnodigen", `data-invite-resource="${esc(r.id)}" ${CP().canInvite() ? "" : "disabled"}`) : ""}${btn("Details", `data-resource-detail="${esc(r.id)}"`)}</td></tr>`);
    shell("Resources", "Medewerkers, materieel, gereedschap en beschikbaarheid", table(["Naam", "Type", "Afdeling", "Uren/dag", "Status", "Actie"], rows), { tabs, actions:btn("Print resources", "data-print-current") });
    bindCommon();
  }
  function renderConflicts(){
    const rows = CP().conflicts(state()).map((c, index) => `<tr data-conflict-type="${esc(c.type)}" data-conflict-index="${index}"><td><span class="cp-pill ${c.severity === "Hoog" ? "red" : c.severity === "Midden" ? "orange" : "blue"}">${esc(c.type === "D1_SYNC_RISK" ? "Opslaan" : c.type)}</span></td><td>${esc(projectLabel(c.projectId))}</td><td>${esc(c.task)}</td><td>${esc(c.departmentId)}</td><td>${esc(c.date)}</td><td>${esc(c.cause)}</td><td>${esc(c.suggestion)}</td><td>${btn("Oplossen", `data-resolve-conflict="${index}"`)}</td></tr>`);
    shell("Conflicten", "Centraal conflictcenter met oplossuggesties", table(["Type", "Project", "Taak", "Afdeling", "Datum", "Oorzaak", "Suggestie", "Actie"], rows), { actions:btn("Planningcheck", "data-run-planning-check") + btn("Print conflicten", "data-print-current") });
    bindCommon();
  }
  function myWorkTable(assignments){
    const rows = assignments.map(a => `<tr data-assignment-id="${esc(a.id)}"><td>${esc(fmtDate(a.date))}</td><td>${esc(a.startTime || "Tijd te bepalen")}${a.endTime ? `–${esc(a.endTime)}` : ""}</td><td>${esc(projectLabel(a.projectId))}</td><td>${esc(a.title)}</td><td>${esc(CP().departmentLabel(a.departmentId))}</td><td>${esc(a.location || "")}</td><td>${esc((a.equipmentIds || []).join(", "))}</td><td>${esc((a.toolIds || []).join(", "))}</td><td>${esc(a.notes || "")}</td></tr>`);
    return table(["Datum","Tijd","Project","Taak","Afdeling","Locatie","Materieel","Gereedschap","Opmerkingen"], rows);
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
    const intro = linked ? `<p class="cp-muted">${esc(user.email || "Eigen planning")} · alleen aan u toegewezen werkzaamheden</p>` : `<div class="cp-alert"><strong>Uw account is nog niet aan een medewerker gekoppeld.</strong><span>Laat de beheerder het e-mailadres of de medewerkerkoppeling controleren. Er worden geen werkzaamheden van anderen getoond.</span></div>`;
    const body = intro + `<section class="cp-grid cp-cols-2"><article class="cp-card"><h2>Vandaag · ${esc(fmtDate(today))}</h2><p>${dayItems.length} taken</p>${myWorkTable(dayItems)}${btn("Gezien","data-seen-work")}</article><article class="cp-card"><h2>Volgende week</h2><p>${nextItems.length} taken</p>${myWorkTable(nextItems)}</article></section><article class="cp-card"><h2>Deze week</h2>${myWorkTable(weekItems)}</article><details class="cp-card"><summary>Alle eigen werkzaamheden (${own.length})</summary>${myWorkTable(own)}</details>`;
    shell("Mijn werk", "Uw dag- en weekplanning", body, { actions:btn("Print dag", "data-print-own='day'") + btn("Print week", "data-print-own='week'") });
    bindCommon();
    $$("[data-print-own]").forEach(button => button.onclick = () => {
      const day = button.dataset.printOwn === "day";
      CP().printHtml(day ? `Mijn werk · ${fmtDate(today)}` : `Mijn werk · week ${fmtDate(weekStart)}`, myWorkTable(day ? dayItems : weekItems), { subtitle:user.email || "Eigen werkzaamheden" });
    });
  }
  function renderRoles(){
    const st = state();
    const roles = st.roles || ROLE_TEMPLATE;
    const rows = Object.entries(roles).map(([id, role]) => {
      const perms = Array.isArray(role.permissions) ? role.permissions : [];
      const wildcard = perms.includes("*");
      const editable = id !== "admin" && CP().currentUser().role === "admin";
      const nameInput = `<input class="cp-input cp-role-name" value="${esc(role.name || id)}" data-role-name="${esc(id)}" ${editable ? "" : "disabled"} aria-label="Rolnaam ${esc(id)}">`;
      const cells = PERMISSIONS.map(([perm]) => {
        const checked = wildcard || perms.includes(perm);
        return `<td><label class="cp-check"><input type="checkbox" data-role-permission="${esc(perm)}" data-role-id="${esc(id)}" ${checked ? "checked" : ""} ${editable ? "" : "disabled"}><span>${checked ? "ja" : "nee"}</span></label></td>`;
      }).join("");
      return `<tr data-role-row="${esc(id)}"><td><strong>${esc(id)}</strong><br>${nameInput}</td>${cells}</tr>`;
    });
    const inviteRows = (Array.isArray(st.portalInvites) ? st.portalInvites : []).map((i, index) => `<tr><td>${esc(i.email)}</td><td>${esc(i.role)}</td><td>${esc(i.invitedAt)}</td><td>${esc(i.expiresAt)}</td><td>${esc(i.revokedAt ? "Ingetrokken" : i.sentAt ? "Verzonden" : "Geregistreerd; niet verzonden")}</td><td>${i.revokedAt ? "" : btn("Token intrekken", `data-revoke-invite="${index}"`)}</td></tr>`);
    const admin=CP().currentUser().role==="admin";
    const accounts=admin ? `<article class="cp-card"><div class="cp-row"><h2>Accounts en afdelingstoegang</h2>${btn("Account toevoegen","data-new-account","primary")}${btn("Vernieuwen","data-reload-accounts")}</div><p class="cp-muted">Een afdelingsplanner wijzigt alleen planning en capaciteit van de toegewezen afdelingen. Projecten, Gantt en instellingen blijven voor deze rol alleen leesbaar.</p><div data-accounts-list aria-live="polite">Accounts laden…</div></article>` : `<div class="cp-alert">Alleen een beheerder kan accounts en afdelingstoegang aanpassen.</div>`;
    const body = accounts + `<details class="cp-card" style="margin-top:12px"><summary>Rolbeschrijvingen en werkafspraken</summary><p class="cp-muted">Deze matrix beschrijft de functies in de schermen. De accountrol en toegewezen afdelingen hierboven bepalen welke wijzigingen centraal worden toegestaan. Een extra rolbeschrijving geeft geen accounttoegang.</p>${table(["Rol"].concat(PERMISSIONS.map(([,label]) => label)), rows, "data-role-matrix")}</details><article class="cp-card" style="margin-top:12px"><h2>Uitnodigingen</h2><p class="cp-muted">Uitnodigingen worden hier geregistreerd. Automatisch verzenden is nog niet aangesloten.</p>${table(["E-mail","Rol","Uitgenodigd","Verloopt","Status","Actie"], inviteRows)}</article>`;
    shell("Rollen & rechten", "Accountbeheer en toegang per afdeling", body, { actions:(admin?btn("Rolbeschrijving toevoegen", "data-new-role") + btn("Uitnodiging", "data-new-invite"):"") + btn("Rechtenoverzicht", "data-security-check") + btn("Print rollen", "data-print-current") });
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
    if(!response.ok || result.ok===false)throw new Error(result.error || result.message || "Accountbeheer is momenteel niet beschikbaar.");
    return result;
  }
  async function loadAccounts(){
    const container=$("[data-accounts-list]");if(!container || CP().currentUser().role!=="admin")return;
    container.textContent="Accounts laden…";
    try{
      const result=await accountRequest("GET");if(!container.isConnected)return;
      const users=Array.isArray(result.users)?result.users:[];
      container.innerHTML=table(["Naam","E-mail","Rol","Afdelingen","Status","Actie"],users.map((user,index)=>`<tr><td>${esc(user.display_name || user.displayName || "")}</td><td>${esc(user.email)}</td><td>${esc(user.role)}</td><td>${esc((user.departmentIds || []).map(id=>CP().departmentLabel(id)).join(", ") || "—")}</td><td>${Number(user.active)?"Actief":"Inactief"}</td><td>${btn("Bewerken",`data-account-index="${index}"`)}</td></tr>`));
      $$("[data-account-index]",container).forEach(button=>button.onclick=()=>openAccountModal(users[Number(button.dataset.accountIndex)]));
    }catch(error){if(container.isConnected)container.textContent=error.message;}
  }
  function openAccountModal(account={}){
    if(CP().currentUser().role!=="admin")return;
    const departments=CP().departments(), selected=new Set(account.departmentIds || []);
    const options=[["admin","Beheerder"],["planner","Planner"],["afdelingsplanner","Afdelingsplanner"],["viewer","Alleen lezen"]];
    let pending=false;
    const modal=CP().openModal(account.email?"Account bewerken":"Account toevoegen",`<form class="cp-form-grid" data-account-form><label>E-mailadres<input class="cp-input" type="email" data-account-field="email" value="${esc(account.email || "")}" ${account.email?"readonly":""}></label><label>Naam<input class="cp-input" data-account-field="name" value="${esc(account.display_name || account.displayName || "")}"></label><label>Rol<select class="cp-select" data-account-field="role">${options.map(([id,label])=>`<option value="${id}" ${id===(account.role || "viewer")?"selected":""}>${label}</option>`).join("")}</select></label><label><input type="checkbox" data-account-field="active" ${account.active===undefined || Number(account.active)?"checked":""}> Account actief</label><fieldset data-account-scopes><legend>Toegewezen afdelingen</legend>${departments.map(id=>`<label class="cp-check"><input type="checkbox" data-account-dept="${esc(id)}" ${selected.has(id)?"checked":""}>${esc(CP().departmentLabel(id))}</label>`).join("") || "Maak eerst een afdeling aan bij Instellingen."}</fieldset></form><p class="cp-muted">Voor een afdelingsplanner is minimaal één afdeling nodig. Een account toevoegen verstuurt geen uitnodiging.</p><p data-account-error role="alert" class="cp-muted"></p>`,[
      {label:"Annuleren",className:"btn",onClick:({close})=>{if(!pending)close();}},
      {label:"Account opslaan",className:"btn primary",onClick:async({close})=>{
        if(pending)return;
        const scope=modal.overlay || document, field=name=>scope.querySelector(`[data-account-field="${name}"]`), error=scope.querySelector("[data-account-error]");
        const body={email:field("email").value.trim(),displayName:field("name").value.trim(),role:field("role").value,active:field("active").checked,departmentIds:$$("[data-account-dept]:checked",scope).map(input=>input.dataset.accountDept)};
        if(!body.email || !field("email").checkValidity()){error.textContent="Vul een geldig e-mailadres in.";return;}
        if(body.role==="afdelingsplanner" && !body.departmentIds.length){error.textContent="Wijs minimaal één afdeling toe.";return;}
        pending=true;error.textContent="Account opslaan…";
        try{await accountRequest("PUT",body);close();notify("Account en toegang opgeslagen.");await loadAccounts();}catch(cause){error.textContent=cause.message;}finally{pending=false;}
      }}
    ]);
    const role=modal.overlay.querySelector('[data-account-field="role"]'), section=modal.overlay.querySelector("[data-account-scopes]");
    const toggle=()=>{section.hidden=role.value!=="afdelingsplanner";};role.onchange=toggle;toggle();
  }

  function openTaskDetail(assignmentId){
    const a = allAssignments(state()).find(item => item.id === assignmentId);
    if(!a) return;
    CP().openModal("Taakdetail", `<dl class="cp-detail-list">
      <dt>Taak</dt><dd>${esc(a.title || "Taak")}</dd>
      <dt>Project</dt><dd>${esc(projectLabel(a.projectId))}</dd>
      <dt>Datum/tijd</dt><dd>${esc(fmtDate(a.date))} ${esc(a.startTime || "")}-${esc(a.endTime || "")}</dd>
      <dt>Afdeling</dt><dd>${esc(a.departmentId || "")}</dd>
      <dt>Uren</dt><dd>${esc(a.hours || 0)}u</dd>
      <dt>Bron</dt><dd>${esc(a.source || "planning")}</dd>
    </dl>`, [
      { label:"Open Gantt", className:"btn", onClick:({ close }) => { close(); CP().route("gantt"); } },
      { label:"Open capaciteit", className:"btn", onClick:({ close }) => { close(); CP().route("capaciteit"); } },
      { label:"Sluiten", className:"btn primary", onClick:({ close }) => close() }
    ]);
  }
  function openDayDetail(dateIso){
    const st = state();
    const items = visibleAssignments(st).filter(a => a.date === dateIso);
    const rows = items.map(a => `<tr><td>${esc(a.startTime || "")}-${esc(a.endTime || "")}</td><td>${esc(a.title || "")}</td><td>${esc(projectLabel(a.projectId))}</td><td>${esc(a.departmentId || "")}</td><td>${esc(a.hours || 0)}u</td></tr>`);
    CP().openModal(`Dagplanning ${fmtDate(dateIso)}`, `<p class="cp-muted">${items.length} geplande regels. Klik op Nieuwe planning om direct een taak toe te voegen.</p>${table(["Tijd","Taak","Project","Afdeling","Uren"], rows)}`, [
      { label:"Open dagplanning", className:"btn", onClick:({ close }) => { close(); setPlanningDate(dateIso); setPlanningTab("dag"); CP().route("afdelingsplanning-dag"); } },
      { label:"Nieuwe planning", className:"btn primary", onClick:({ close }) => { close(); openAssignmentModal(dateIso); } },
      { label:"Sluiten", className:"btn", onClick:({ close }) => close() }
    ]);
  }
  function openQueueDetail(queueId){
    const q = CP().workQueue(state()).find(item => item.id === queueId);
    if(!q) return;
    CP().openModal("Werkvoorraad", `<dl class="cp-detail-list"><dt>Taak</dt><dd>${esc(q.title)}</dd><dt>Project</dt><dd>${esc(projectLabel(q.projectId))}</dd><dt>Afdeling</dt><dd>${esc(q.departmentId || "")}</dd><dt>Uren</dt><dd>${esc(q.hours || 0)}u</dd><dt>Status</dt><dd>${esc(q.status || "")}</dd></dl>`, [
      { label:"Plan deze taak", className:"btn primary", onClick:({ close }) => { close(); openAssignmentModal(planningAnchorDate(), "", queueId); } },
      { label:"Sluiten", className:"btn", onClick:({ close }) => close() }
    ]);
  }
  function openAssignmentModal(dateIso = planningAnchorDate(), resourceId = "", queueId = "", startTime = "08:00"){
    if(!CP().canEdit()){
      CP().openModal("Alleen lezen", "<p>Deze rol mag de planning bekijken, maar niet wijzigen.</p>");
      return;
    }
    const st = state();
    const queue = CP().workQueue(st).filter(q=>!CP().isDepartmentPlanner() || CP().canEditDepartment(q.departmentId,st));
    const source = queue.find(q => q.id === queueId) || {};
    const projects = CP().projects(st);
    const resources = CP().resources(st, "employee").filter(r=>r.active!==false && (!CP().isDepartmentPlanner() || CP().canEditDepartment(r.dept,st)));
    const depts = CP().departments(st).filter(d=>CP().canEditDepartment(d,st));
    if(!depts.length){ window.alert("Maak eerst een afdeling aan bij Instellingen → Afdelingen."); return; }
    const resource = resources.find(r => String(r.id) === String(resourceId)) || {};
    const requestedDept = source.departmentId || resource.dept || selectedDept(st) || "";
    const deptDefault = requestedDept ? (CP().cws()?.departments?.resolve?.(requestedDept,st) || "") : "";
    const projectDefault = source.projectId || projects[0]?.id || "";
    const queueOptions = [`<option value="">Losse planning</option>`].concat(queue.map(q => `<option value="${esc(q.id)}" ${q.id === queueId ? "selected" : ""}>${esc(q.title)} - ${esc(projectLabel(q.projectId))}</option>`)).join("");
    const projectOptions = projects.map(p => `<option value="${esc(p.id)}" ${p.id === projectDefault ? "selected" : ""}>${esc(projectLabel(p.id))}</option>`).join("");
    const deptOptions = `<option value="">Kies een ingestelde afdeling</option>` + depts.map(d => `<option value="${esc(d)}" ${norm(d) === norm(deptDefault) ? "selected" : ""}>${esc(CP().departmentLabel(d,st))}</option>`).join("");
    const resourceOptions = [`<option value="">Geen medewerker / afdelingstaak</option>`].concat(resources.map(r => `<option value="${esc(r.id)}" ${String(r.id) === String(resourceId) ? "selected" : ""}>${esc(r.name || r.id)} (${esc(r.dept || "-")})</option>`)).join("");
    const api = CP().openModal("Planning toevoegen", `<form class="cp-form-grid" data-assignment-form>
      <label>Werkvoorraad<select class="cp-select" data-field="queueId">${queueOptions}</select></label>
      <label>Project<select class="cp-select" data-field="projectId">${projectOptions}</select></label>
      <label>Titel<input class="cp-input" data-field="title" value="${esc(source.title || "")}" placeholder="Taaknaam"></label>
      <label>Afdeling<select class="cp-select" data-field="departmentId">${deptOptions}</select></label>
      <label>Medewerker<select class="cp-select" data-field="resourceId">${resourceOptions}</select></label>
      <label>Datum<input class="cp-input" type="date" data-field="date" value="${esc(dateIso)}"></label>
      <label>Start<input class="cp-input" type="time" data-field="startTime" value="${esc(startTime || "08:00")}"></label>
      <label>Uren<input class="cp-input" type="number" min="0.25" step="0.25" data-field="hours" value="${esc(source.hours || 4)}"></label>
      <label>Status<select class="cp-select" data-field="status"><option value="gepland">Gepland</option><option value="wacht op materiaal">Wacht op materiaal</option><option value="gereed">Gereed</option></select></label>
      <label>Opmerking<textarea class="cp-input" data-field="notes" rows="3" placeholder="Korte notitie"></textarea></label>
    </form>`, [
      { label:"Opslaan", className:"btn primary", onClick:({ close }) => {
        const scope = api.overlay || document;
        const read = name => scope.querySelector(`[data-field="${name}"]`)?.value || "";
        const hours = Number(read("hours"));
        const startMinutes = CP().timeMinutes(read("startTime"));
        if(!CP().validDate(read("date")) || startMinutes === null || !Number.isFinite(hours) || hours < 0.25 || startMinutes + Math.round(hours * 60) >= 1440){ notify("Controleer datum, begintijd en uren. De taak moet binnen de gekozen dag passen."); return; }
        if(!read("projectId") || !state().projects?.byId?.[read("projectId")]){ notify("Kies een bestaand project."); return; }
        const selectedQueue = queue.find(q => q.id === read("queueId"));
        const selectedDepartment = CP().cws()?.departments?.resolve?.(read("departmentId"),CP().state());
        if(!selectedDepartment){ window.alert("Kies een bestaande afdeling. Nieuwe afdelingen maakt u bij Instellingen."); return; }
        const resourceValue = read("resourceId");
        if(!CP().canEditDepartment(selectedDepartment))return notify("U mag alleen binnen uw toegewezen afdeling plannen.");
        const linkedResource=resources.find(r=>String(r.id)===resourceValue);
        if(resourceValue && (!linkedResource || CP().cws()?.departments?.resolve?.(linkedResource.dept,state())!==selectedDepartment))return notify("De medewerker hoort niet bij de gekozen afdeling.");
        CP().cws()?.setState?.(draft => {
          draft.planningAssignments = Array.isArray(draft.planningAssignments) ? draft.planningAssignments : [];
          draft.planningAssignments.push({
            id:`pa_${Date.now()}_${Math.random().toString(16).slice(2, 8)}`,
            projectId:read("projectId") || selectedQueue?.projectId || "",
            ganttTaskId:selectedQueue?.ganttTaskId || "",
            title:read("title") || selectedQueue?.title || "Nieuwe planning",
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
        notify("Planning opgeslagen.");
        render();
      } },
      { label:"Annuleren", className:"btn", onClick:({ close }) => close() }
    ]);
  }
  function openPlanningCheck(){
    const st = state();
    const assignments = visibleAssignments(st);
    const queue = CP().workQueue(st);
    const conflicts = CP().conflicts(st);
    const missingResource = assignments.filter(a => !(a.employeeIds || []).length).length;
    const mailConfigured = !!(st.settings?.mail?.provider || st.settings?.tables?.mail?.[0]?.provider);
    CP().openModal("Werkbaarheidstest", `<section class="cp-check-grid">
      <article><b>${assignments.length}</b><span>planningregels zichtbaar</span></article>
      <article><b>${queue.length}</b><span>werkvoorraadregels</span></article>
      <article><b>${conflicts.length}</b><span>conflicten/aandachtspunten</span></article>
      <article><b>${missingResource}</b><span>zonder medewerker</span></article>
      <article><b>${mailConfigured ? "OK" : "Actie"}</b><span>mailconfiguratie</span></article>
      <article><b>${CP().canEdit() ? "OK" : "Read-only"}</b><span>huidige rol</span></article>
    </section><p class="cp-muted">Deze check gebruikt de live state en is bedoeld als snelle werkbaarheidscontrole voor planning, rollen, mail en data-integriteit.</p>`);
  }
  function openScenarioModal(){
    if(!CP().canEditGeneral())return notify("Scenario’s opslaan is beschikbaar voor planners en beheerders.");
    const st = state();
    const assignments = visibleAssignments(st);
    CP().cws()?.setState?.(draft => {
      draft.planningScenarios = Array.isArray(draft.planningScenarios) ? draft.planningScenarios : [];
      draft.planningScenarios.push({
        id:`scenario_${Date.now()}`,
        name:`What-if ${new Date().toLocaleString("nl-NL")}`,
        createdAt:new Date().toISOString(),
        department:selectedDept(st),
        assignmentCount:assignments.length,
        conflictCount:CP().conflicts(st).length,
        assignments:JSON.parse(JSON.stringify(assignments))
      });
      return draft;
    }, { userAction:true, reason:"planning-what-if-snapshot" });
    CP().openModal("What-if scenario opgeslagen", `<p>Er is een scenario-snapshot gemaakt met ${assignments.length} zichtbare planningregels. De echte planning is niet gewijzigd.</p><p class="cp-muted">Gebruik dit als veilige vergelijkbasis voordat je taken verschuift.</p>`);
  }
  function openConflictWizard(index){
    const c = CP().conflicts(state())[Number(index)];
    if(!c) return;
    CP().openModal("Conflict oplossen", `<dl class="cp-detail-list"><dt>Type</dt><dd>${esc(c.type === "D1_SYNC_RISK" ? "Opslaan" : c.type)}</dd><dt>Oorzaak</dt><dd>${esc(c.cause)}</dd><dt>Suggestie</dt><dd>${esc(c.suggestion)}</dd></dl><p class="cp-muted">Kies een vervolgactie. De wizard wijzigt niets zonder expliciete keuze.</p>`, [
      { label:"Open capaciteit", className:"btn", onClick:({ close }) => { close(); CP().route("capaciteit"); } },
      { label:"Open weekplanning", className:"btn primary", onClick:({ close }) => { close(); if(c.date) setPlanningDate(c.date); CP().route("afdelingsplanning-week"); } },
      { label:"Sluiten", className:"btn", onClick:({ close }) => close() }
    ]);
  }
  function openResourceDetail(resourceId){
    const r = CP().resources(state()).find(item => String(item.id) === String(resourceId));
    if(!r) return;
    CP().openModal("Resourcedetail", `<dl class="cp-detail-list"><dt>Naam</dt><dd>${esc(r.name || r.id)}</dd><dt>Type</dt><dd>${esc(r.type || "")}</dd><dt>Afdeling</dt><dd>${esc(r.dept || "")}</dd><dt>E-mail</dt><dd>${esc(r.email || "")}</dd></dl>`, [
      { label:"Uitnodigen", className:"btn primary", onClick:({ close }) => { close(); if(r.email) inviteResource(r.id); } },
      { label:"Sluiten", className:"btn", onClick:({ close }) => close() }
    ]);
  }
  async function inviteResource(resourceId){
    const resource = CP().resources(state()).find(r => String(r.id) === String(resourceId));
    try{
      const invitation=await CP().createInvite(resource, "medewerker_viewer");
      showRegisteredInvitation(invitation);
    }catch(error){
      CP().openModal("Uitnodiging registreren mislukt", `<p>${esc(error.message || error)}</p>`);
    }
    render();
  }
  function showRegisteredInvitation(invitation){
    const greeting=invitation.name || "collega", department=CP().departmentLabel(invitation.departmentId);
    const text=`Beste ${greeting},\n\nJe bent uitgenodigd om CWS Planning te gebruiken.${department?`\nAfdeling: ${department}.`:""}\nOpen ${location.origin}/ en meld je aan met ${invitation.email}. De beheerder kan je account en toegang activeren.\n\nMet vriendelijke groet`;
    const modal=CP().openModal("Uitnodiging geregistreerd",`<p>De uitnodiging voor ${esc(invitation.email)} is geregistreerd en <strong>nog niet verzonden</strong>.</p><p class="cp-muted">U kunt onderstaande berichttekst kopiëren. Een beheerder beheert de daadwerkelijke toegang via Accounts en afdelingstoegang.</p><label>Berichttekst<textarea class="cp-input" data-invitation-message rows="8" readonly style="width:100%">${esc(text)}</textarea></label>`,[
      {label:"Bericht kopiëren",className:"btn primary",onClick:async()=>{try{await navigator.clipboard.writeText(text);notify("Berichttekst gekopieerd.");}catch(_){modal.overlay.querySelector("[data-invitation-message]").select();notify("Selecteer en kopieer de berichttekst.");}}},
      {label:"Sluiten",className:"btn",onClick:({close})=>close()}
    ]);
  }
  function openInviteModal(){
    if(!CP().canInvite())return;
    const roles = Object.keys(state().roles || ROLE_TEMPLATE);
    const roleOptions = roles.map(role => `<option value="${esc(role)}" ${role === "medewerker_viewer" ? "selected" : ""}>${esc(role)}</option>`).join("");
    const api = CP().openModal("Uitnodiging maken", `<form class="cp-form-grid"><label>Naam<input class="cp-input" data-field="name" placeholder="Naam medewerker"></label><label>E-mail<input class="cp-input" type="email" data-field="email" placeholder="medewerker@example.nl"></label><label>Afdeling<select class="cp-select" data-field="departmentId"><option value="">Kies afdeling</option>${CP().departments().map(id=>`<option value="${esc(id)}">${esc(CP().departmentLabel(id))}</option>`).join("")}</select></label><label>Rol<select class="cp-select" data-field="role">${roleOptions}</select></label></form><p class="cp-muted">Deze stap registreert een uitnodiging. Er wordt geen bericht verzonden.</p>`, [
      { label:"Uitnodiging registreren", className:"btn primary", onClick:async ({ close }) => {
        const scope = api.overlay || document;
        const email = scope.querySelector('[data-field="email"]')?.value || "";
        const role = scope.querySelector('[data-field="role"]')?.value || "medewerker_viewer";
        const name=scope.querySelector('[data-field="name"]').value.trim(), departmentId=scope.querySelector('[data-field="departmentId"]').value;
        if(!name || !departmentId || !scope.querySelector('[data-field="email"]').checkValidity() || !email){notify("Vul naam, e-mailadres en afdeling in.");return;}
        try{
          const invitation=await CP().createInvite({ email, name, departmentId }, role);
          close();showRegisteredInvitation(invitation);renderRoles();
        }catch(error){notify(error.message || String(error));}
      } },
      { label:"Annuleren", className:"btn", onClick:({ close }) => close() }
    ]);
  }
  function openNewRoleModal(){
    if(CP().currentUser().role!=="admin")return;
    const api = CP().openModal("Nieuwe rol", `<form class="cp-form-grid"><label>Rol-ID<input class="cp-input" data-field="roleId" placeholder="werkvoorbereider"></label><label>Naam<input class="cp-input" data-field="roleName" placeholder="Werkvoorbereider"></label></form><p class="cp-muted">Nieuwe rollen starten met kijkrechten voor projecten en planning.</p>`, [
      { label:"Aanmaken", className:"btn primary", onClick:({ close }) => {
        const scope = api.overlay || document;
        const rawId = scope.querySelector('[data-field="roleId"]')?.value || "";
        const name = scope.querySelector('[data-field="roleName"]')?.value || rawId;
        const id = rawId.trim().toLowerCase().replace(/[^a-z0-9_-]+/g, "_").replace(/^_+|_+$/g, "");
        if(!id){ notify("Rol-ID ontbreekt."); return; }
        CP().cws()?.setState?.(draft => {
          draft.roles = draft.roles || {};
          if(!draft.roles[id]) draft.roles[id] = { name:name || id, permissions:["view_projects","view_planning"] };
          return draft;
        }, { userAction:true, reason:"role-create" });
        close();
        notify("Rol aangemaakt.");
        renderRoles();
      } },
      { label:"Annuleren", className:"btn", onClick:({ close }) => close() }
    ]);
  }
  function openSecurityCheck(){
    const st = state();
    const roles = Object.entries(st.roles || {}).map(([id, role]) => {
      const perms = Array.isArray(role.permissions) ? role.permissions : [];
      return `<tr><td>${esc(id)}</td><td>${esc(role.name || id)}</td><td>${perms.includes("*") ? "Alle rechten" : esc(perms.join(", "))}</td></tr>`;
    });
    CP().openModal("Security test", `<p class="cp-muted">Controle van de actieve rechtenmatrix en viewerbeperkingen.</p>${table(["Rol","Naam","Permissies"], roles)}`);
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
    notify("Rechten opgeslagen.");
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
    notify("Rolnaam opgeslagen.");
  }
  function printCurrent(title){
    CP().printHtml(title, root().querySelector(".cp-content")?.innerHTML || "", { subtitle:"CWS Planning" });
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
        { label:"Details", action:() => openTaskDetail(node.dataset.assignmentId) },
        { label:"Open project", action:() => CP().route("projecten") },
        { label:"Open Gantt", action:() => CP().route("gantt") },
        { label:"Open conflicten", action:() => CP().route("conflicten") },
        { label:"Print taak", action:() => CP().printHtml("Taak", `<p>${esc(node.innerText)}</p>`) }
      ]));
      CP().bindLongPress(node, point => CP().showContextMenu(point, [
        { label:"Details", action:() => openTaskDetail(node.dataset.assignmentId) },
        { label:"Open dagplanning", action:() => CP().route("afdelingsplanning-dag") }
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
        if(!CP().canEditDepartment(source.departmentId) || !CP().canEditDepartment(target.departmentId))return notify("Verplaatsen kan alleen binnen uw toegewezen afdeling.");
        const candidate = JSON.parse(JSON.stringify(st));
        const result = CP().movePlanningAssignment(candidate,source.id,target);
        if(!result.ok){ notify(result.error); return; }
        const risks = CP().conflicts(candidate).filter(c => c.date === target.date && c.severity === "Hoog" && (!c.departmentId || norm(c.departmentId) === norm(target.departmentId)));
        if(risks.length && !window.confirm(`${risks.length} capaciteits- of overlapconflict(en) op deze dag.\n${risks.map(c => c.cause).join("\n")}\n\nToch verplaatsen?`)) return;
        CP().cws()?.setState?.(draft => {
          const moved = CP().movePlanningAssignment(draft,source.id,target);
          if(!moved.ok) throw new Error(moved.error);
          return draft;
        }, { userAction:true, reason:"planning-assignment-move" });
        notify(`${source.title || "Taak"} verplaatst naar ${fmtDate(target.date)}${risks.length ? ` · ${risks.length} aandachtspunten` : ""}.`);
        render();
      });
    });
  }
  function bindCommon(){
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
      setPlanningDept(select.value);
      renderPlanning();
    });
    $$("[data-add-planning]").forEach(button => button.onclick = () => openAssignmentModal());
    $$("[data-run-planning-check]").forEach(button => button.onclick = () => openPlanningCheck());
    $$("[data-open-scenario]").forEach(button => button.onclick = () => openScenarioModal());
    $$("[data-day-date]").forEach(day => {
      day.onclick = () => openDayDetail(day.dataset.dayDate);
      day.oncontextmenu = event => CP().showContextMenu(event, [
        { label:"Details", action:() => openDayDetail(day.dataset.dayDate) },
        { label:"Open dagplanning", action:() => { setPlanningDate(day.dataset.dayDate); CP().route("afdelingsplanning-dag"); } },
        { label:"Open weekplanning", action:() => { setPlanningDate(day.dataset.dayDate); CP().route("afdelingsplanning-week"); } },
        { label:"Open capaciteit", action:() => CP().route("capaciteit") },
        { label:"Print dag", action:() => printCurrent("Afdelingsplanning dag") }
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
        { label:"Details", action:() => openQueueDetail(node.dataset.queueId) },
        { label:"Plan deze taak", action:() => openAssignmentModal(planningAnchorDate(), "", node.dataset.queueId) },
        { label:"Open weekplanning", action:() => CP().route("afdelingsplanning-week") },
        { label:"Open dagplanning", action:() => CP().route("afdelingsplanning-dag") }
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
      notify("Token ingetrokken.");
      renderRoles();
    });
    $$("[data-role-permission]").forEach(input => input.onchange = () => updateRolePermission(input.dataset.roleId, input.dataset.rolePermission, input.checked));
    $$("[data-role-name]").forEach(input => input.onchange = () => updateRoleName(input.dataset.roleName, input.value));
    $$("[data-new-role]").forEach(button => button.onclick = () => openNewRoleModal());
    $$("[data-new-invite]").forEach(button => button.onclick = () => openInviteModal());
    $$("[data-security-check]").forEach(button => button.onclick = () => openSecurityCheck());
    $$("[data-seen-work]").forEach(button => button.onclick = () => CP().openModal("Gezien", "<p>Werkoverzicht is gemarkeerd als gezien voor deze sessie.</p>"));
    $$("[data-resolve-conflict]").forEach(button => button.onclick = () => openConflictWizard(button.dataset.resolveConflict));
    $$("tr[data-resource-id]").forEach(row => row.ondblclick = () => openResourceDetail(row.dataset.resourceId));
    $$("tr[data-conflict-type]").forEach(row => row.ondblclick = () => openConflictWizard(row.dataset.conflictIndex || 0));
    bindTaskInteractions();
    bindDropTargets();
  }

  function render(){
    const mod = moduleName();
    if(!window.CWS_InteractivePlanning){
      root().innerHTML = "<div class='cp-card'>Interactielaag niet geladen.</div>";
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
