/* CWS day planning: one canonical assignment, multiple views. */
(function () {
  "use strict";
  const W = window;
  let moreOpen=false;
  const L = W.CWSLocale || { t: value => value, locale: () => "nl-NL" };
  const t = value => L.t(value);
  const bookingCount = count => `${count} ${count === 1 ? t("dagboeking") : t("dagboekingen")}`;
  const esc = value => String(value ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const clone = value => JSON.parse(JSON.stringify(value));
  const CP = () => W.CWS_InteractivePlanning;
  const M = () => W.CWS_DayPlanningModel;
  const api = () => W.CWS || W.parent?.CWS;
  const appState = () => api()?.getState?.() || {};
  const root = () => document.getElementById("cpRoot");
  const dialogs = () => W.CWS_DayPlanningDialogs;
  const R02 = () => W.CWSPlanboardR02;
  const Views = () => W.CWSPlanboardViews;
  const pad = n => String(n).padStart(2, "0");
  const iso = date => date.toISOString().slice(0, 10);
  const asDate = value => new Date(`${value}T12:00:00Z`);
  const today = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
  const addDays = (date, n) => { const d = asDate(date); d.setUTCDate(d.getUTCDate() + n); return iso(d); };
  const dayDiff = (a, b) => Math.round((asDate(a) - asDate(b)) / 86400000);
  const monday = date => addDays(date, -((asDate(date).getUTCDay() + 6) % 7));
  const minutes = value => /^\d{2}:\d{2}$/.test(String(value || "")) ? Number(value.slice(0, 2)) * 60 + Number(value.slice(3)) : null;
  const time = value => `${pad(Math.floor(Math.max(0, value) / 60))}:${pad(Math.max(0, value) % 60)}`;
  const week = date => M()?.isoWeekMeta?.(date) || CP()?.isoWeekMeta?.(date) || {};
  const formatDate = (date, options) => asDate(date).toLocaleDateString(L.locale(), { timeZone: "UTC", day: "numeric", month: "long", ...options });
  const number = value => Number(value || 0).toLocaleString(L.locale(), { maximumFractionDigits: 2 });
  const uid = () => `dp_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  const button = (label, action, extra = "", cls = "") => `<button type="button" class="dp-btn ${cls}" data-action="${esc(action)}" ${extra}>${esc(t(label))}</button>`;
  const columns = [
    ["project", "Project"], ["phase", "Fase"], ["activity", "Activiteit"], ["department", "Afdeling"],
    ["people", "Mensen"], ["resources", "Middelen"], ["date", "Datum"], ["time", "Tijd"],
    ["hours", "Benodigde mensuren"], ["status", "Status"], ["notes","Opmerking"], ["location","Locatie"], ["vehicles","Voertuigen"], ["supplies","Benodigdheden"]
  ];
  const layouts=()=>[...(R02()?.layouts||[["board","Tijdlijn"],["table","Lijst"],["classic","Klassieke weekplanning"],["calendar","Kalender"]]),...(W.CWSPlanboardWork?.layouts||[])];
  function syncWorkColumns(){for(let i=columns.length-1;i>=0;i--)if(columns[i][0].startsWith("work:"))columns.splice(i,1);for(const field of (appState().projects?.planboardFields||[]).filter(field=>!field.archived))columns.push(["work:"+field.id,field.label]);}
  const columnLabel = key => {const label=columns.find(column=>column[0]===key)?.[1]||key;return key.startsWith("work:")?label:t(label);};
  const groupable = new Set(["project", "phase", "activity", "department", "people", "resources"]);
  let view, selected = new Set(), lastSelected = "", selectionAnchor = null, lastItems = [], lastRows = [], lastRange, allItems = [], allResources = [];
  let initialized = false, unsubscribe, raf = 0, renderSerial = 0, dragging = null, suppressClick = false, clicksSinceDrag = 2;
  const paletteQueries = { backlog: "", people: "", resources: "" };
  let contextNode = null, pendingCommit = false, commitFinished = null, keyboardQueue = Promise.resolve(true), keyboardWaiting = 0;
  let dateDraft = null, dateBlurPending = false;
  let draggedCrew = null;
  let resourceById = new Map(), phasesByTask = new Map(), sourceOrder = new Map(), issueCache = new Map();
  let splitRows = Object.create(null);

  let personal = null, personalWarning = "";
  const personalKeys = ["darkMode","orders","listLayout","classicHeaders","classicLines","cardSize","cardDetail","cardColour","columns","columnWidths","workColumnOrder","workHiddenColumns","workColumnWidths","workVisibleOptionalColumns","workSort","timeAxis","timeAxes","axisByPresentation","contentZoom","mobilePresentation","rowOrder","collapsed","groups","leftWidth","layout","lens","scale","weekend","datedPeriod","savedViews","activePresetId","status","resourceType","workStatus","workOwner","zoom","filtersOpen","panel","r02"];
  function connectPreferences() {
    const company = W.parent?.CWSCompany, identity = company?.get?.();
    if (!identity?.companyId || !identity.email || identity.supportSession || api()?.recovery?.isLocalTestMode?.() || appState().meta?.fictitious) return;
    personal = W.CWSScreenPreferences?.connect({
      storageKey:presetStorageKey()+":pending",
      active: () => initialized && company.get()?.companyId===identity.companyId && company.get()?.email===identity.email,
      async request(body) {
        const res = await company.fetch("/api/preferences?screen=dayplanning", {method:body?"PUT":"GET",keepalive:!!body,cache:"no-store",credentials:"same-origin",headers:{"Content-Type":"application/json"},...(body?{body:JSON.stringify(body)}:{})});
        if (!res.ok) throw Object.assign(new Error(),{status:res.status});
        return res.json();
      },
      read: () => Object.fromEntries(personalKeys.filter(k=>view[k]!==undefined).map(k=>[k,clone(view[k])])),
      apply: data => {
        const values = Object.fromEntries(personalKeys.filter(k=>Object.hasOwn(data,k)).map(k=>[k,data[k]]));
        const activeRoute = W.frameElement?.dataset?.activeApp || "";
        const routeScale = {"afdelingsplanning-dag":"detail","afdelingsplanning-week":"week","afdelingsplanning-maand":"month"}[activeRoute];
        // A dated route must remain dated even if the last general board was
        // an undated stock/sequence. Other personal presentation choices stay.
        const datedLayout=routeScale&&['work-stock','work-sequence'].includes(values.layout||view.layout)?{layout:'board'}:{};
        view=cleanState({...view,...values,...(routeScale?{scale:routeScale}:{}),...datedLayout});
        const activePreset=view.savedViews.find(preset=>preset.id===view.activePresetId);
        if(activePreset&&activePreset.period!=='fixed'&&!routeScale)view=cleanState({...view,...Views().periodPatch({...activePreset,state:view},today())});
        personalWarning="";
        if (Array.isArray(values.savedViews)) try { W.localStorage.setItem(presetStorageKey(),JSON.stringify(values.savedViews)); } catch {}
        render();
      },
      conflict: () => { personalWarning=t("Een ander scherm heeft je weergave gewijzigd."); render(); notify(personalWarning,true); },
      failed: () => { personalWarning=t("De persoonlijke weergave kon niet worden gesynchroniseerd."); render(); notify(personalWarning,true); }
    });
    W.addEventListener("pagehide", event=>{ if (!event.persisted) personal?.close(); },{once:true});
    void personal?.load();
  }
  function presetStorageKey() {
    const company = W.CWSCompany?.get?.() || W.parent?.CWSCompany?.get?.();
    if (!company?.companyId || !company.email) return "";
    return `cws.r05:${encodeURIComponent(company.email.toLowerCase())}:${encodeURIComponent(company.companyId)}:dayplanning-views`;
  }
  function storedPresets(fallback) {
    try {
      const key = presetStorageKey();
      const saved = key && JSON.parse(W.localStorage.getItem(key) || "null");
      if (Array.isArray(saved)) return Views().records(saved);
    } catch { /* Older views in the current session remain available. */ }
    return Views().records(fallback);
  }
  function initialState() {
    const st = appState(), saved = st.ui?.dayPlanningBoard || {};
    const legacy = { dag: "detail", week: "week", maand: "month" }[st.ui?.departmentPlanningTab];
    let activeRoute = new URLSearchParams(location.search).get("app") || "";
    try { activeRoute ||= W.frameElement?.dataset?.activeApp || W.parent?.Router?.getActiveApp?.() || ""; } catch (_) {}
    const routeScale = { "afdelingsplanning-dag": "detail", "afdelingsplanning-week": "week", "afdelingsplanning-maand": "month" }[activeRoute];
    const handoffDate = /^\d{4}-\d{2}-\d{2}$/.test(st.ui?.departmentPlanningDate || "") ? st.ui.departmentPlanningDate : "";
    return cleanState({ date: st.ui?.departmentPlanningDate || today(), scale: legacy || "detail", lens: "work",
      departmentId: st.ui?.departmentPlanningDept || st.ui?.globalDepartment || "", projectId: "", resourceType: "", resourceId: "", query: "", status: "all",
      layout: "board", groups: ["project", "phase", "activity"], columns: ["project", "activity", "date", "time", "people", "resources", "hours", "status"],
      columnWidths: {}, rowOrder: [], collapsed: [], panel: "", leftWidth: 280, ...saved, darkMode:false, orders:{},listLayout:{},classicLines:[],classicHeaders:{}, savedViews: storedPresets(saved.savedViews),
      ...(handoffDate ? { date: handoffDate } : {}), ...(routeScale ? { scale: routeScale,...(['work-stock','work-sequence'].includes(saved.layout)?{layout:'board'}:{}) } : {}) });
  }
  function cleanState(value) {
    syncWorkColumns();
    const v = { ...value };
    if (!/^\d{4}-\d{2}-\d{2}$/.test(v.date || "")) v.date = today();
    if (!["detail", "day", "week", "month"].includes(v.scale)) v.scale = "detail";
    if(!Number.isInteger(v.periodDays)||v.periodDays<1||v.periodDays>1100||v.scale!=="day")v.periodDays=0;
    if(v.periodDays)v.datedPeriod="";
    if (!["work", "people", "resources"].includes(v.lens)) v.lens = "work";
    if (!layouts().map(([key])=>key).includes(v.layout)) v.layout = "board";
    v.timeAxis = v.timeAxis === "left" ? "left" : "top";
    v.contentZoom=Math.max(25,Math.min(200,Number(v.contentZoom)||100));v.mobilePresentation=v.mobilePresentation==='planning'?'planning':'list';
    v.timeAxes=Object.fromEntries(Object.entries(v.timeAxes||{}).filter(([key,axis])=>/^(work|people|resources)\|(board|split)$/.test(key)&&["left","top"].includes(axis)));
    for(const [key,axis]of Object.entries(v.axisByPresentation||{}))if(/^(work|people|resources):(board|split)$/.test(key)&&['left','top'].includes(axis)&&!Object.hasOwn(v.timeAxes,key.replace(':','|')))v.timeAxes[key.replace(':','|')]=axis;
    if(!Object.hasOwn(value.timeAxes||{},v.lens+'|'+v.layout)&&Object.hasOwn(value.axisByPresentation||{},v.lens+':'+v.layout))v.timeAxis=v.timeAxes[v.lens+'|'+v.layout]||'top';
    if(value.timeAxis===undefined)v.timeAxis=v.timeAxes[v.lens+'|'+v.layout]||'top';
    v.darkMode = v.darkMode === true;
    v.freeOnly = v.freeOnly === true;
    v.r02 = R02()?.normalizeOptions(v.r02) || {};
    v.groups = [...new Set((v.groups || []).filter(key => groupable.has(key)))];
    if (!v.groups.length) v.groups = [v.lens === "people" ? "people" : v.lens === "resources" ? "resources" : "activity"];
    v.columns = [...new Set((v.columns || []).filter(key => columns.some(c => c[0] === key)))];
    if (!v.columns.length) v.columns = ["activity", "date", "time"];
    v.classicHeaders=Object.fromEntries(columns.filter(([key])=>typeof v.classicHeaders?.[key]==="string").map(([key])=>[key,v.classicHeaders[key].slice(0,80)]));
    v.classicLines=Array.isArray(v.classicLines)?v.classicLines.filter(line=>line&&typeof line.id==="string"&&M().validDate(line.day)):[];
    v.collapsed = Array.isArray(v.collapsed) ? v.collapsed : [];
    const orderKeys=list=>Array.isArray(list)?[...new Set(list.filter(id=>typeof id==="string"))]:[];
    v.rowOrder = orderKeys(v.rowOrder);
    v.workColumnOrder=orderKeys(v.workColumnOrder).slice(0,120);v.workHiddenColumns=orderKeys(v.workHiddenColumns).slice(0,120);
    v.workVisibleOptionalColumns=orderKeys(v.workVisibleOptionalColumns).filter(key=>key==='client');
    v.workColumnWidths=Object.fromEntries(Object.entries(v.workColumnWidths||{}).filter(([key,value])=>typeof key==='string'&&Number.isFinite(Number(value))).slice(0,120).map(([key,value])=>[key,Math.max(70,Math.min(800,Number(value)))]));
    if(!v.workSort||typeof v.workSort.key!=='string'||!['asc','desc'].includes(v.workSort.direction))v.workSort=null;
    v.axisByPresentation=Object.fromEntries(Object.entries(v.axisByPresentation||{}).filter(([key,value])=>/^(work|people|resources):[a-z-]+$/.test(key)&&['top','left'].includes(value)).slice(0,40));
    v.contentZoom=Math.max(25,Math.min(200,Number(v.contentZoom)||100));v.mobilePresentation=v.mobilePresentation==='planning'?'planning':'list';
    v.orders=Object.fromEntries(["table","classic","calendar","weekdays"].map(key=>[key,orderKeys(v.orders?.[key])]));
    if(!['small','normal','large'].includes(v.cardSize))v.cardSize='normal';
    if(!['auto','time','project','people','resources','department','status','hours'].includes(v.cardDetail))v.cardDetail='auto';
    if(!['fixed','project','department','person','status','priority'].includes(v.cardColour))v.cardColour='fixed';
    v.zoom=[100,125,150,200].includes(Number(v.zoom))?Number(v.zoom):100;
    v.savedViews = Views().records(v.savedViews);
    v.activePresetId=typeof v.activePresetId==='string'?v.activePresetId:'';
    v.leftWidth = Math.max(180, Math.min(600, Number(v.leftWidth) || 280));
    return v;
  }
  function saveView(patch = {}) {
    if (!api()?.setUi || !view) return;
    if (personalKeys.some(key=>Object.hasOwn(patch,key))) personal?.schedule();
    const board = clone(view);
    // Named views are personal browser preferences and do not belong in the company state.
    delete board.darkMode;
    delete board.r02?.orders;delete board.r02?.split?.left?.rowOrder;delete board.r02?.split?.right?.rowOrder;
    delete board.orders;delete board.listLayout;delete board.savedViews;delete board.classicLines;delete board.classicHeaders;
    api().setUi(ui => { ui.dayPlanningBoard = board; ui.departmentPlanningDate = view.date; ui.departmentPlanningDept = view.departmentId; });
  }
  function setState(patch = {}) {
    if(Object.hasOwn(patch,'date')&&!Object.hasOwn(patch,'activePresetId'))patch={...patch,activePresetId:''};
    const current=view||initialState(),nextKey=(patch.lens||current.lens)+"|"+(patch.layout||current.layout);
    if(Object.hasOwn(patch,'axisByPresentation')&&!Object.hasOwn(patch,'timeAxis')){
      const timeAxes=Object.fromEntries(Object.entries(patch.axisByPresentation||{}).map(([key,axis])=>[key.replace(':','|'),axis]));patch={...patch,timeAxes,timeAxis:timeAxes[nextKey]||'top'};
    }
    if(Object.hasOwn(patch,"timeAxis"))patch={...patch,timeAxes:{...current.timeAxes,...patch.timeAxes,[nextKey]:patch.timeAxis},axisByPresentation:{...current.axisByPresentation,...patch.axisByPresentation,[nextKey.replace('|',':')]:patch.timeAxis}};
    else if(Object.hasOwn(patch,"lens")||Object.hasOwn(patch,"layout"))patch={...patch,timeAxis:(patch.timeAxes||current.timeAxes)?.[nextKey]||"top"};
    view = cleanState({ ...(view || initialState()), ...patch });
    closeContext(); saveView(patch); render();
  }
  function notify(message, error = false) {
    const node = root()?.querySelector(".dp-notice");
    if (node) { node.textContent = message; node.hidden = false; node.classList.toggle("is-error", error); }
    W.UI?.toast?.(message);
  }
  function invoke(name, ...args) {
    closeContext();
    if (typeof dialogs()?.[name] === "function") return dialogs()[name](...args);
    notify(t("Dit venster kon niet worden geladen. Vernieuw de pagina."), true);
  }
  function deptId(value, st = appState()) { return String(api()?.departments?.resolve?.(value, st) || value || ""); }
  function deptName(value, st = appState()) { return api()?.departments?.label?.(value, st) || value || t("Zonder afdeling"); }
  function deptMatch(value, filter = view.departmentId) { return !filter || deptId(value) === deptId(filter); }
  function canEdit(item) { return view?.layout !== "monitor" && !!CP()?.canEditDepartment?.(item?.departmentId ?? view.departmentId ?? ""); }
  function projectName(id) { const p = appState().projects?.byId?.[id]; return p ? [p.nr, p.name].filter(Boolean).join(" · ") || id : id || t("Zonder project"); }
  function resourceName(id) { return resourceById.get(String(id))?.name || id || t("Niet toegewezen"); }
  function resourceIds(item) {
    return [...new Set([...(item.resourceBookings || []).map(r => r.resourceId), ...(item.equipmentIds || []), ...(item.toolIds || []), ...(item.vehicleIds || []), ...(item.workspaceIds || [])].map(String).filter(Boolean))];
  }
  function employeeIds(item) { return [...new Set((item.employeeIds || []).map(String))]; }
  function phaseName(item) {
    return item.phase || item.phaseName || phasesByTask.get(`${item.projectId}/${item.ganttTaskId}`) || deptName(item.departmentId);
  }
  let hoursContext;
  // Share one calculation per resource and render. Hidden bookings still occupy their slots.
  const openings = new Map();
  function openingFor(resource) {
    if (!openings.has(resource)) openings.set(resource, M().resourceOpenings(appState(),resource,view.date,allItems,
      {startTime:view.freeFrom,endTime:view.freeTo,context:hoursContext}));
    return openings.get(resource);
  }
  function available(id) {
    const resource = resourceById.get(String(id));
    return resource && resource.active !== false && openingFor(resource).quantity > 0;
  }
  const resourceGroup = key => key === "people" || key === "resources";
  function availabilityLabel(onTimeline) {
    const day = formatDate(view.date,{month:"short",year:"numeric"});
    const slot = view.freeFrom || view.freeTo ? ` · ${view.freeFrom || "…"}–${view.freeTo || "…"}` : "";
    return t(onTimeline ? "Alleen beschikbare resources" : "Alleen beschikbaar in onderlijsten") + " · " + day + slot;
  }
  function missingHours(item) {
    return Math.max(0, Number(item.hours || 0) - M().assignedHours(appState(), item, hoursContext));
  }
  function issues(item) {
    if (issueCache.has(item)) return issueCache.get(item);
    const out = [];
    const required = Number(item.requiredPeople || 0);
    if (required > employeeIds(item).length) out.push(`${required - employeeIds(item).length} ${t("persoon nodig")}`);
    if (!item.startTime || !item.endTime) out.push(t("Tijd instellen"));
    else if (!out.length && missingHours(item) > 1e-6) out.push(t("Een deel van de benodigde mensuren is nog niet toegewezen."));
    for (const r of item.requirements || []) {
      if(r.type==="certificate"){
        const absent=M().missingCertificate(item,r.label,resourceById);
        if(!item.employeeIds.length||absent.length)out.push([r.label,...absent.map(resourceName)].join(" · "));
      }else if(!["ready","available","confirmed","done","gereed","beschikbaar","bevestigd","not_required"].includes(String(r.status||"").toLowerCase()))out.push(r.label||t("Voorwaarde controleren"));
    }
    if (item.locked) out.push(t("Vergrendeld"));
    issueCache.set(item, out); return out;
  }
  function showWeekends() {
    // Preserve each view's historical default until the planner makes a choice.
    return typeof view.weekend === "boolean" ? view.weekend : !["calendar","classic"].includes(view.layout);
  }
  const hideWeekend = () => !showWeekends() && (view.scale !== "detail" || ["calendar","classic"].includes(view.layout));
  const isWeekend = date => [0,6].includes(asDate(date).getUTCDay());
  function matches(item, includeRange = true, departmentFilter = view.departmentId, groups = view.layout === "board" ? view.groups : []) {
    // A regenerated Gantt cache includes explicit zero-day allocations. They do
    // not extend a booking or create extra resize targets in the daily views.
    if (item.source === "gantt" && item.hoursSource === "task-day-override" && item.hours === 0 &&
        !item.startTime && !item.endTime && !item.employeeIds?.length && !item.resourceBookings?.length) return false;
    if (!deptMatch(item.departmentId, departmentFilter)) return false;
    if (view.projectId && String(item.projectId) !== view.projectId) return false;
    const ids = resourceIds(item), people = employeeIds(item);
    if (view.resourceId && !ids.includes(view.resourceId) && !people.includes(view.resourceId)) return false;
    if (view.resourceType && !ids.some(id => resourceCategory(allResources.find(r => String(r.id) === id)) === view.resourceType)) return false;
    if (view.status === "unassigned" && item.startTime && item.endTime && people.length &&
        people.length >= Number(item.requiredPeople || 0) && missingHours(item) <= 1e-6) return false;
    if (view.status === "attention" && !issues(item).length) return false;
    if (view.status === "released" && item.releaseStatus !== "released") return false;
    if (view.query) {
      const hay = [item.title, item.notes, projectName(item.projectId), phaseName(item), deptName(item.departmentId), ...people.map(resourceName), ...ids.map(resourceName)].join(" ").toLocaleLowerCase();
      if (!hay.includes(view.query.toLocaleLowerCase())) return false;
    }
    if (includeRange && hideWeekend() && item.date && isWeekend(item.date)) return false;
    if (includeRange && (!item.date || item.date < lastRange.start || item.date > lastRange.end)) return false;
    if (view.freeOnly && groups.some(key => resourceGroup(key) && !groupValues(item,key).length)) return false;
    return true;
  }
  function matchesPane(item, pane, includeRange = true) {
    const department = pane.departmentId === "__current__" ? view.departmentId : pane.departmentId;
    if (!matches(item, includeRange, department, [pane.lens])) return false;
    if (!pane.query) return true;
    return [item.title,item.notes,projectName(item.projectId),phaseName(item),deptName(item.departmentId),...employeeIds(item).map(resourceName),...resourceIds(item).map(resourceName)].join(" ").toLocaleLowerCase().includes(pane.query.toLocaleLowerCase());
  }
  function matchesSplit(item, includeRange = true) {
    return [view.r02.split.left,view.r02.split.right].some(pane=>matchesPane(item,pane,includeRange));
  }
  function resourceType(resource) { return String(resource?.type || "resource"); }
  const resourceIcon = resource => `<span data-resource-icon="${esc(resourceType(resource))}" aria-hidden="true"></span>`;
  function resourceCategory(resource) { return resource?.customType ? `custom:${resource.customType}` : resourceType(resource); }
  function resourceDept(resource) { return resource?.departmentId || resource?.dept || resource?.department || ""; }
  function isPerson(resource) { return ["employee", "person", "medewerker"].includes(resourceType(resource)); }
  function isMachine(resource) { return resourceType(resource) === "machine"; }
  function typeLabel(type) { return String(type).startsWith("custom:") ? String(type).slice(7) : t(({ employee: "Medewerker", person: "Medewerker", equipment: "Materieel", machine: "Machine", tool: "Gereedschap", vehicle: "Voertuig", workspace: "Werkplek", room: "Ruimte", space: "Ruimte", consumable: "Verbruiksmiddel", material: "Materiaal", document: "Document", service: "Dienst", external: "Externe inzet", team: "Ploeg", resource: "Middel" })[type] || type); }
  function range() {
    let start = view.date, end = view.date, count = 1, minWidth = 900;
    if (view.scale === "day") { start = monday(view.date); end = addDays(start, 27); count = 28; minWidth = 840; }
    if (view.scale === "week") { start = monday(view.date); end = addDays(start, 111); count = 16; minWidth = 960; }
    if (view.scale === "month") { const d = asDate(view.date); d.setUTCDate(1); start = iso(d); d.setUTCMonth(d.getUTCMonth() + 12); end = addDays(iso(d), -1); count = 12; minWidth = 960; }
    if (view.datedPeriod === "week" && view.layout === "classic") {start=monday(view.date);end=addDays(start,6);}
    if (view.datedPeriod === "month" && view.layout === "calendar") {
      start=view.date.slice(0,7)+"-01";const next=asDate(start);next.setUTCMonth(next.getUTCMonth()+1);end=addDays(iso(next),-1);
    }
    let dates;
    if(view.periodDays){start=view.date;end=addDays(start,view.periodDays-1);}
    if(view.scale==="day"){
      dates=[];
      for(let d=start; d<=end; d=addDays(d,1))if(!hideWeekend()||!isWeekend(d))dates.push(d);
      count=Math.max(1,dates.length);
      minWidth=Math.max(840,count*30);
    }
    let startMinute = 360, endMinute = 1080;
    if (view.scale === "detail") {
      for (const item of allItems) {
        if (item.date !== view.date || !(view.layout === "split" ? matchesSplit(item, false) : matches(item, false))) continue;
        const from = minutes(item.startTime), to = minutes(item.endTime);
        if (from === null || to === null || to <= from) continue;
        startMinute = Math.min(startMinute, Math.floor(from / 60) * 60);
        endMinute = Math.max(endMinute, Math.ceil(to / 60) * 60);
      }
      minWidth = Math.max(minWidth, (endMinute - startMinute) / 60 * 75);
    }
    const groups = view.layout === "split" ? [view.r02.split.left.lens,view.r02.split.right.lens] : view.layout === "board" ? view.groups : [];
    const availabilityFilter = view.freeOnly && groups.some(resourceGroup) ? availabilityLabel(true) : "";
    return { start, end, count, dates, minWidth:Math.round(minWidth*view.zoom/100), startMinute, endMinute, availabilityFilter };
  }
  function axisX(date, minute = 0) {
    const r = lastRange;
    if (view.scale === "detail") return (minute - r.startMinute) / (r.endMinute - r.startMinute);
    if (view.scale === "month") {
      const a = asDate(r.start), d = asDate(date), month = (d.getUTCFullYear() - a.getUTCFullYear()) * 12 + d.getUTCMonth() - a.getUTCMonth();
      const length = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
      return (month + (d.getUTCDate() - 1 + minute / 1440) / length) / 12;
    }
    if (r.dates) {
      // A boundary falling on a hidden weekend belongs to the next visible day.
      const index=r.dates.findIndex(day=>day>=date);
      return index<0?1:(index+(r.dates[index]===date?minute/1440:0))/r.count;
    }
    return (dayDiff(date, r.start) + minute / 1440) / 112;
  }
  function axisDate(fraction) {
    if (view.scale === "detail") return { date: view.date, minute: Math.max(0, Math.min(1425, Math.round((lastRange.startMinute + fraction * (lastRange.endMinute - lastRange.startMinute)) / 15) * 15)) };
    if (view.scale === "month") {
      const at = Math.max(0, Math.min(11.9999, fraction * 12)), month = Math.floor(at), d = asDate(lastRange.start); d.setUTCMonth(d.getUTCMonth() + month);
      const days = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
      return { date: addDays(iso(d), Math.floor((at - month) * days)), minute: 480 };
    }
    const d=lastRange.dates?lastRange.dates[Math.floor(fraction*lastRange.count)]||lastRange.start:addDays(lastRange.start, Math.floor(fraction*112));
    return { date: d, minute: 480 };
  }
  function periodTitle() { const meta = week(view.date); return view.scale === "detail" && lastRange.start===lastRange.end ? `${formatDate(view.date, { weekday: "short", year: "numeric" })} · ${t("Week")} ${meta.week}` : `${formatDate(lastRange.start, { month: "short", year: "numeric" })} – ${formatDate(lastRange.end, { month: "short", year: "numeric" })}`; }

  function cardControls() {
    const cardSelect=(key,label,options)=>'<label>'+esc(t(label))+'<select class="dp-select" data-dp="'+key+'">'+options.map(([id,text])=>'<option value="'+id+'" '+(String(view[key])===id?'selected':'')+'>'+esc(t(text))+'</option>').join('')+'</select></label>';
    const weekRows=view.layout==='classic'&&view.datedPeriod==='week'&&lastItems.length&&lastItems.every(a=>canEdit(a)&&!a.locked);
    const copy=weekRows?button("Week kopiëren","copy-week",'title="'+esc(t('Alleen de zichtbare boekingen van deze week worden gekopieerd.'))+'"'):'';
    const display=document.fullscreenEnabled?button("Volledig scherm","view-fullscreen"):"";
    if(!['calendar','board','split','kanban'].includes(view.layout))return copy+display;
    const zoom=['board','split'].includes(view.layout)?cardSelect('zoom','Tijdlijnzoom',[['100','100%'],['125','125%'],['150','150%'],['200','200%']]):'';
    return cardSelect('cardSize','Kaartgrootte',[['small','Compact'],['normal','Normaal'],['large','Uitgebreid']])+
      cardSelect('cardDetail','Kaartinhoud',[['auto','Automatisch'],['time','Tijd'],['project','Project'],['people','Mensen'],['resources','Middelen'],['department','Afdeling'],['status','Status'],['hours','Uren']])+
      cardSelect('cardColour','Kleur per',[['fixed','Vaste kleur'],['project','Project'],['department','Afdeling'],['person','Medewerker'],['status','Status'],['priority','Prioriteit']])+zoom+display;
  }
  function cardAppearance(item) {
    if(view.cardColour==='fixed')return '';
    const key=({project:item.projectId,department:item.departmentId,person:employeeIds(item)[0],status:item.releaseStatus||item.status,
      priority:item.priority||item.staffPlan?.priority||(issues(item).length?'attention':'normal')})[view.cardColour];
    if(!key)return '';
    const palette=['#174679','#07687e','#3656a3','#226c56','#5e558e','#386380','#075bba','#546477'];
    let hash=0;for(const letter of String(key))hash=(hash*31+letter.charCodeAt(0))>>>0;
    return '--dp-card-accent:'+palette[hash%palette.length]+';';
  }
  function cardDescription(item,hint){
    if(view.cardDetail==='auto')return hint;
    return columnValue(item,view.cardDetail)+(view.cardDetail==='hours'?' '+t("mensuren"):'');
  }
  function cardExtra(item){
    if(view.cardSize!=='large')return '';
    const details=['time','project','people','resources'].filter(key=>key!==view.cardDetail).map(key=>columnValue(item,key)).filter(v=>v&&v!=='—');
    return '<span class="dp-block-sub dp-card-extra">'+esc(details.join(' · '))+'</span>';
  }
  function axisSwitchIcon(){return '<svg width="16" height="16" viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 2v13m-3-3 3 3 3-3M2 4h13m-3-3 3 3-3 3"/></svg>';}
  function axisSwitchButton(){return `<button type="button" class="dp-btn" data-action="swap-axis" aria-pressed="${view.timeAxis==='left'}" title="${esc(t(view.timeAxis==='left'?'Tijd links':'Tijd boven'))}"><span>${esc(t('Assen wisselen'))}</span></button>`;}
  function toolbar() {
    const st = appState(), departments = api()?.departments?.list?.(st) || [], edit = view.layout !== "monitor" && CP()?.canEdit?.();
    const user = api()?.getCurrentUser?.() || {}, company = W.CWSCompany?.get?.() || W.parent?.CWSCompany?.get?.();
    const materialPlanning = !st.meta?.fictitious && user.accessScope === "company" && !user.supportReadOnly && !company?.supportSession && ["admin", "planner", "viewer"].includes(user.role);
    const departmentTabs = `<button type="button" class="dp-btn dp-department ${!view.departmentId ? "active" : ""}" data-department="">${esc(t("Alle afdelingen"))}</button>` + departments.map(d => `<button type="button" class="dp-btn dp-department ${deptId(d.id) === deptId(view.departmentId) ? "active" : ""}" data-department="${esc(d.id)}">${esc(d.name || d.label || d.id)}</button>`).join("");
    const scales = [["detail", "Uurdetail"], ["day", "Dag · 4 weken"], ["week", "Week · 16 weken"], ["month", "Maand · 1 jaar"]].map(([key, label]) => `<button type="button" class="dp-btn dp-scale ${view.scale === key && !view.datedPeriod && !view.periodDays ? "active" : ""}" data-scale="${key}" aria-pressed="${view.scale === key && !view.datedPeriod && !view.periodDays}">${esc(t(label))}</button>`).join("");
    const lenses = [["work", "Werk"], ["people", "Mensen"], ["resources", "Middelen"]].map(([key, label]) => `<button type="button" class="dp-btn ${view.lens === key ? "active" : ""}" data-lens="${key}" aria-pressed="${view.lens === key}">${esc(t(label))}</button>`).join("");
    const projects = (st.projects?.order || Object.keys(st.projects?.byId || {})).map(id => `<option value="${esc(id)}" ${view.projectId === String(id) ? "selected" : ""}>${esc(projectName(id))}</option>`).join("");
    const types = [...new Set(allResources.filter(r => !isPerson(r)).map(resourceCategory))].sort().map(type => `<option value="${esc(type)}" ${view.resourceType === type ? "selected" : ""}>${esc(typeLabel(type))}</option>`).join("");
    const themeLabel=esc(t("Donkere modus"));
    const themeButton=`<button type="button" class="dp-btn" data-action="dark-mode" aria-pressed="${view.darkMode}" aria-label="${themeLabel}" title="${themeLabel}"><span aria-hidden="true">◐</span><span>${themeLabel}</span></button>`;
    const clearAvailability = view.freeOnly ? `<button type="button" class="dp-btn active" data-action="clear-availability" title="${esc(t("Filters wissen"))}">${esc(lastRange.availabilityFilter || availabilityLabel(false))} ×</button>` : "";
    const resourceOptions = allResources.filter(r => r.active !== false && deptMatch(resourceDept(r)) && (!view.resourceType || resourceCategory(r) === view.resourceType)).map(r => `<option value="${esc(r.id)}" ${view.resourceId === String(r.id) ? "selected" : ""}>${esc(r.name || r.id)}</option>`).join("");
    return `<header class="dp-header${moreOpen?" more-open":""}"><div class="dp-subnav">${button("Capaciteit", "capacity")}<span aria-current="page">${esc(t("Planbord"))}</span><div class="dp-grow"></div><button class="dp-btn" type="button" data-action="more-r05" aria-expanded="${moreOpen}">${({en:"More",de:"Mehr"})[L.get?.()]||"Meer"}</button>${themeButton}${edit ? (window.parent.document.getElementById("globalSave")?.getClientRects().length?"":button("Opslaan","manual-save",'data-r03-save="true" aria-label="'+esc(t('Opslaan'))+' · '+esc(t('Planbord'))+' (Ctrl+S)"'))+button("Ongedaan", "undo", api()?.canUndo?.() ? "" : "disabled") + button("Opnieuw", "redo", api()?.canRedo?.() ? "" : "disabled") : ""}</div>
      <div class="dp-toolbar"><div class="dp-departments" role="group" aria-label="${esc(t("Afdeling"))}">${departmentTabs}</div><div class="dp-grow"></div>${materialPlanning?`<a class="dp-btn" href="/materiaalplanning/?lang=${esc(L.get?.()||'nl')}" target="_blank" rel="noopener">CWS Materiaal ↗</a>`:''}${dialogs()?.canRequestStaff?.()?button("Personeelsaanvragen","staff-requests"):""}${button("Werknemers", "employee-manager", 'aria-haspopup="dialog"')}${dialogs()?.canManageEmployees?.()?button("+ Werknemer","add-person"):""}${button("Middelen", "resource-manager", 'aria-haspopup="dialog"')}${dialogs()?.canManageResources?.()?button("+ Middel","add-resource"):""}</div>
      <div class="dp-toolbar"><h2>${esc(periodTitle())}</h2><div class="dp-scales" role="group" aria-label="${esc(t("Schaal"))}">${scales}<button type="button" data-hour-r04>◷ ${esc(t("Uren"))}</button></div><div class="dp-grow"></div>${button("Vrije periode","custom-range",`aria-pressed="${!!view.periodDays}"`)}${button("Vandaag", "today")}${button("‹", "prev", `aria-label="${esc(t("Vorige periode"))}"`)}<input type="date" class="dp-input" data-dp="date" aria-label="${esc(t("Datum"))}" value="${esc(view.date)}">${button("›", "next", `aria-label="${esc(t("Volgende periode"))}"`)}${edit?button("+ Inplannen","add-assignment","","primary"):""}</div>
      <div class="dp-toolbar"><div class="dp-lenses" role="group" aria-label="${esc(t("Weergave"))}">${lenses}</div><input class="dp-input dp-search" type="search" data-dp="query" data-testid="dp-search" value="${esc(view.query)}" placeholder="${esc(t("Zoek project, werk, mens of middel…"))}" aria-label="${esc(t("Zoeken"))}">${button("Filters", "filters", `aria-expanded="${!!view.filtersOpen}"`)}${clearAvailability}${button("Kolommen", "columns")}${personalWarning?button("Persoonlijke weergave herladen","reload-personal"):""}${button("Weergave opslaan", "save-view")}${view.savedViews.length?button("Weergaven beheren","manage-views"):""}${W.parent?.CWSCompany?.moduleAllowed?.("mijnwerk")&&!W.parent.CWSCompany.get()?.supportSession?button("Mijn planning","my-planning"):""}${materialPlanning?button("Bedrijfsplanborden","company-boards"):""}<select class="dp-select dp-saved-view" data-dp="preset" aria-label="${esc(t("Opgeslagen weergave"))}"><option value="">${esc(t("Opgeslagen weergaven"))}</option><optgroup label="${esc(t("Startindelingen"))}">${Object.entries(Views().templates).map(([id,definition])=>`<option value="start:${id}">${esc(t(definition.label))}</option>`).join("")}</optgroup><optgroup label="${esc(t("Mijn weergaven"))}">${view.savedViews.map((v, i) => `<option value="${i}" ${view.activePresetId===v.id?"selected":""}>${esc(v.name)}</option>`).join("")}</optgroup></select><div class="dp-grow"></div><select class="dp-select" data-dp="layout" aria-label="${esc(t("Planbordweergave"))}">${layouts().map(([key,label])=>`<option value="${key}" ${view.layout===key?"selected":""}>${esc(R02()?.t(label)||t(label))}</option>`).join("")}</select>${["board","split"].includes(view.layout)?axisSwitchButton():""}${button("Weekend","weekend",`aria-pressed="${showWeekends()}"`)}${W.CWSPlanboardSourceSharing?.allowed()?button("Bordselectie delen","share-board"):""}${button("Afdrukken", "print", "data-print-current")}${button("CSV", "export-csv", `aria-label="${esc(t("Exporteer lijst naar CSV"))}"`)}</div>
      ${W.CWSPlanboardPresentation?.controls(view)||""}
      <div class="dp-filters" ${view.filtersOpen ? "" : "hidden"}><label>${esc(t("Project"))}<select class="dp-select" data-dp="projectId"><option value="">${esc(t("Alle projecten"))}</option>${projects}</select></label><label>${esc(t("Type middel"))}<select class="dp-select" data-dp="resourceType"><option value="">${esc(t("Alle typen"))}</option>${types}</select></label><label>${esc(t("Mens of middel"))}<select class="dp-select" data-dp="resourceId"><option value="">${esc(t("Iedereen / alle middelen"))}</option>${resourceOptions}</select></label><label>${esc(t("Status"))}<select class="dp-select" data-dp="status">${[["all", "Alle statussen"], ["unassigned", "Nog in te plannen"], ["attention", "Aandacht nodig"], ["released", "Vrijgegeven"]].map(([value, label]) => `<option value="${value}" ${view.status === value ? "selected" : ""}>${esc(t(label))}</option>`).join("")}</select></label><label><input type="checkbox" data-dp="freeOnly" ${view.freeOnly?"checked":""}> ${esc(t("Alleen beschikbare resources"))}</label><label>${esc(t("Van"))}<input class="dp-input" type="time" data-dp="freeFrom" value="${esc(view.freeFrom||"")}"></label><label>${esc(t("Tot"))}<input class="dp-input" type="time" data-dp="freeTo" value="${esc(view.freeTo||"")}"></label><small>${esc(t("Planning op de gekozen dag. Controleer externe reserveringen en transport in Materiaalplanning."))}</small>${cardControls()}${button("Filters wissen", "clear-filters")}</div>
      <div class="dp-notice" role="status" aria-live="polite" hidden></div></header>`;
  }
  function metricBar() {
    const st = appState(); let result = {};
    try { result = M().metrics(st, lastItems, lastRange.start === lastRange.end ? lastRange.start : null, { departmentId: view.departmentId, start: lastRange.start, end: lastRange.end,skipWeekend:hideWeekend() }) || {}; } catch (_) { /* A missing calendar is shown as unknown. */ }
    const resource=resourceById.get(view.resourceId);
    if(resource){
      const load=M().resourceLoad(st,resource,allItems,lastRange.start,lastRange.end,{skipWeekend:hideWeekend(),context:hoursContext});
      const unit=load?.pooled?t("stukuren"):isPerson(resource)?t("mensuren"):t("uur");
      const entry=(id,label,hours)=>`<span>${esc(t(label))} <strong data-testid="dp-metric-${id}">${hours==null?esc(t("Onbekend")):number(hours)}</strong> ${hours==null?"":esc(unit)}</span>`;
      return `<div class="dp-metrics" aria-label="${esc(t("Uren per mens of middel"))}"><b>${esc(resource.name)}</b>${load?entry("roster","Beschikbaar",load.available)+entry("planned","Ingepland",load.planned)+entry("free","Vrij",load.free):esc(t("Geen urenrooster"))}<span class="dp-small">${esc(t("Alle boekingen in deze periode"))} · ${esc(bookingCount(lastItems.length))} ${esc(t("zichtbaar"))}</span></div>`;
    }
    const metric = (key, label, value, cls = "") => `<span class="${cls}">${esc(t(label))} <strong data-testid="dp-metric-${key}">${value == null ? esc(t("Onbekend")) : number(value)}</strong>${value == null ? "" : ` ${esc(t("mensuren"))}`}</span>`;
    return `<div class="dp-metrics" aria-label="${esc(t("Uren in de selectie"))}">${metric("required", "Benodigd", result.requiredHours)}${metric("planned", "Ingepland", result.assignedHours)}${metric("unassigned", "Nog toe te wijzen", result.unassignedHours, Number(result.unassignedHours) > 0 ? "dp-warning" : "")}${metric("roster", "Rooster beschikbaar", result.rosterHours)}<span class="dp-small">${esc(bookingCount(lastItems.length))}</span></div>`;
  }
  function groupingBar() {
    return `<div class="dp-groupbar" data-group-drop="end"><span>${esc(t("Groepeer op"))}:</span>${view.groups.map(key => `<span class="dp-group-chip" draggable="true" data-group="${key}" tabindex="0" title="${esc(t("Sleep om de volgorde te veranderen. Alt+pijlen werkt ook."))}"><span class="dp-grip" aria-hidden="true">⠿</span>${esc(columnLabel(key))}<button type="button" data-action="remove-group" data-value="${key}" aria-label="${esc(t("Groep verwijderen"))}" ${view.groups.length < 2 ? "disabled" : ""}>×</button></span>`).join(`<span class="dp-chevron" aria-hidden="true">›</span>`)}<select class="dp-select dp-add-group" data-dp="addGroup" aria-label="${esc(t("Groep toevoegen"))}"><option value="">+ ${esc(t("Groeperen"))}</option>${columns.filter(([key]) => groupable.has(key) && !view.groups.includes(key)).map(([key, label]) => `<option value="${key}">${esc(t(label))}</option>`).join("")}</select><div class="dp-grow"></div>${button("Werkvoorraad", "backlog", `aria-pressed="${view.panel === "backlog"}"`)}${button("Mensen kiezen", "people-picker", `aria-pressed="${view.panel === "people"}"`)}${button("Middelen kiezen", "resources-picker", `aria-pressed="${view.panel === "resources"}"`)}</div>`;
  }
  function selectionBar() {
    const items = allItems.filter(item => selected.has(String(item.id)));
    const editable = items.every(canEdit);
    const ids = items.map(item => String(item.id));
    if (!ids.length && !CP()?.canEdit?.()) return "";
    if (!ids.length) return `<div class="dp-selection-hint">${esc(t("Selecteer werk om te verplaatsen, te delen of af te drukken. Ctrl / Shift voor meerdere boekingen."))}</div>`;
    const editableSelection=editable&&items.every(item=>!item.locked);
    return `<div class="dp-selectionbar" role="toolbar" aria-label="${esc(t("Acties voor selectie"))}"><strong>${ids.length} ${esc(ids.length === 1 ? t("dagboeking geselecteerd") : t("dagboekingen geselecteerd"))}</strong>${editable ? button("Bewerken / verplaatsen", "batch") : ""}${editableSelection?button("Herhalen","repeat-series")+(ids.length>1?button("Productievolgorde toepassen","sequence"):""):""}${editable && dialogs()?.canSimulateMove?.() ? button("Verplaatsing simuleren", "simulate-move") : ""}${editable&&dialogs()?.canShare?.(items)?button("Delen / uitnodigen", "share"):""}${button("Selectie afdrukken", "print-selection")}${button("Selectie opheffen", "clear-selection")}<div class="dp-grow"></div><span class="dp-small">${esc(t("Ctrl / Cmd-klik of Shift-klik voor meerdere boekingen"))}</span></div>`;
  }
  function groupValues(item, key) {
    if (key === "project") return [{ id: String(item.projectId || "none"), name: projectName(item.projectId) }];
    if (key === "department") return [{ id: deptId(item.departmentId) || "none", name: deptName(item.departmentId) }];
    if (key === "phase") return [{ id: phaseName(item), name: phaseName(item) }];
    if (key === "activity") return [{ id: `${item.projectId || ""}/${item.ganttTaskId || item.title || item.id}`, name: item.title || t("Los werkpakket") }];
    const allIds = key === "people" ? employeeIds(item) : resourceIds(item);
    const filterSameKind = view.resourceId && (key === "people" ? isPerson(resourceById.get(view.resourceId)) : !isPerson(resourceById.get(view.resourceId)));
    const ids = allIds.filter(id => (!view.freeOnly || available(id)) && (!filterSameKind || id === view.resourceId) && (key !== "resources" || !view.resourceType || resourceCategory(resourceById.get(id)) === view.resourceType));
    return ids.length ? ids.map(id => ({ id, name: resourceName(id), resourceId: id, resourceKind: key })) : allIds.length || view.freeOnly ? [] : [{ id: "none", resourceKind: key, resourceId: "", name: key === "people" ? t("Nog geen medewerker") : t("Zonder middel") }];
  }
  function buildRows() {
    const tree = { children: new Map(), items: [] };
    const put = (item, path, depth = 0, node = tree) => {
      if (depth >= view.groups.length) { if (!node.items.some(a => a.id === item.id)) node.items.push(item); return; }
      for (const part of groupValues(item, view.groups[depth])) {
        const key = `${path}/${view.groups[depth]}:${part.id}`;
        if (!node.children.has(key)) {
          const field = view.groups[depth];
          const rank = field === "activity" || field === "phase" ? sourceOrder.get(`${item.projectId}/${item.ganttTaskId}`) ?? node.children.size : field === "project" ? (appState().projects?.order || []).indexOf(item.projectId) : field === "people" || field === "resources" ? allResources.findIndex(r => String(r.id) === part.id) : node.children.size;
          node.children.set(key, { key, parentKey:path, name: part.name, rank: rank < 0 ? node.children.size : rank, resourceId: part.resourceKind ? part.resourceId || "" : node.resourceId || "", resourceKind: part.resourceKind || node.resourceKind || "", depth, children: new Map(), items: [] });
        }
        put(item, key, depth + 1, node.children.get(key));
      }
    };
    for (const item of lastItems) put(item, "");
    const kind = view.groups.length === 1 ? view.groups[0] : "";
    if (["people", "resources"].includes(kind)) {
      for (const r of allResources) {
        if (r.active === false || !deptMatch(resourceDept(r)) || (kind === "people" ? !isPerson(r) : isPerson(r))) continue;
        if (view.freeOnly && !available(r.id)) continue;
        if (view.resourceId && String(r.id) !== view.resourceId) continue;
        if (view.resourceType && resourceCategory(r) !== view.resourceType) continue;
        if (view.query && !String(r.name || "").toLocaleLowerCase().includes(view.query.toLocaleLowerCase()) && !lastItems.some(a => (kind === "people" ? employeeIds(a) : resourceIds(a)).includes(String(r.id)))) continue;
        const key = `/${kind}:${r.id}`;
        if (!tree.children.has(key)) tree.children.set(key, { key, parentKey:"", name: r.name || r.id, rank: allResources.indexOf(r), resourceId: String(r.id), resourceKind: kind, depth: 0, children: new Map(), items: [] });
      }
    }
    const rows = [], ranks=new Map(view.rowOrder.map((key,index)=>[key,index]));
    const walk = node => {
      const children = [...node.children.values()].sort((a,b)=>(a.rank ?? 0) - (b.rank ?? 0) || a.name.localeCompare(b.name, L.locale()));
      if(ranks.size)rankVisible(children,ranks,child=>child.key);
      else if(kind==="people")children.sort((a,b)=>Number(!!available(b.resourceId))-Number(!!available(a.resourceId)));
      for (const child of children) { rows.push(child); if (!view.collapsed.includes(child.key)) walk(child); }
    };
    walk(tree); return rows;
  }
  function timePosition(start,end) {
    return view.timeAxis === "left" ? `top:${start*100}%;height:${(end-start)*100}%` : `left:${start*100}%;width:${(end-start)*100}%`;
  }
  function axisHeader() {
    let upper = "", lower = "", grid = "";
    const cell = (label, sub, start, end, attrs = "") => `<button type="button" class="dp-axis-cell" style="${attrs===today()?'box-shadow:inset 0 -3px #1875bd;background:#eaf5ff;':''}${timePosition(start,end)}" data-action="open-date" data-date="${esc(attrs)}" data-slot-date="${esc(attrs)}"><span>${esc(label)}</span><small>${esc(sub)}</small></button>`;
    if (view.scale === "detail") {
      const meta = week(view.date); upper = `<span class="dp-axis-band" style="${timePosition(0,1)}">${meta.year} · ${esc(t("Week"))} ${meta.week} · ${esc(formatDate(view.date))}</span>`;
      const hours = (lastRange.endMinute - lastRange.startMinute) / 60;
      for (let i = 0; i < hours; i++) lower += `<div class="dp-axis-cell" data-slot-date="${esc(view.date)}" data-slot-start="${time(lastRange.startMinute + i * 60)}" style="${timePosition(i/hours,(i+1)/hours)}"><span>${time(lastRange.startMinute + i * 60)}</span></div>`;
    } else if (view.scale === "day") {
      const {dates,count}=lastRange;
      for(let i=0;i<dates.length;){
        const d=dates[i], meta=week(d);
        let end=i+1;
        while(end<dates.length&&monday(dates[end])===monday(d))end++;
        upper+='<span class="dp-axis-band" style="'+timePosition(i/count,end/count)+'">'+meta.year+' · '+esc(t("Week"))+' '+meta.week+'</span>';
        i=end;
      }
      dates.forEach((d,i)=>{lower+=cell(String(asDate(d).getUTCDate()),formatDate(d,{weekday:"short",day:undefined,month:undefined}),i/count,(i+1)/count,d);});
    } else if (view.scale === "week") {
      const years = new Map();
      for (let i = 0; i < 16; i++) { const d = addDays(lastRange.start, i * 7), meta = week(d); lower += cell(`W${pad(meta.week)}`, `${pad(asDate(d).getUTCDate())}/${pad(asDate(d).getUTCMonth() + 1)}`, i / 16, (i + 1) / 16, d); const item = years.get(meta.year) || { start: i, count: 0 }; item.count++; years.set(meta.year, item); }
      for (const [year, value] of years) upper += `<span class="dp-axis-band" style="${timePosition(value.start/16,(value.start+value.count)/16)}">${year} · ${esc(t("ISO-weeknummers"))}</span>`;
    } else {
      const years = new Map();
      for (let i = 0; i < 12; i++) { const d = asDate(lastRange.start); d.setUTCMonth(d.getUTCMonth() + i); const start = iso(d); d.setUTCMonth(d.getUTCMonth() + 1); const end = addDays(iso(d), -1), a = week(start), b = week(end); lower += cell(formatDate(start, { month: "short", day: undefined }), `W${pad(a.week)}–${pad(b.week)}`, i / 12, (i + 1) / 12, start); const item = years.get(asDate(start).getUTCFullYear()) || { start: i, count: 0 }; item.count++; years.set(asDate(start).getUTCFullYear(), item); }
      for (const [year, value] of years) upper += `<span class="dp-axis-band" style="${timePosition(value.start/12,(value.start+value.count)/12)}">${year}</span>`;
    }
    upper=upper.replace(/(<span class="dp-axis-band"[^>]*>)([^<]*)(<\/span>)/g,"$1<span>$2</span>$3");
    return `<div class="dp-axis-row"><div class="dp-axis-title" style="width:var(--dp-left)">${esc(t(view.lens === "work" ? "Project / werk" : view.lens === "people" ? "Medewerker" : "Middel"))}<button type="button" class="dp-time-axis-handle" draggable="true" data-time-axis-drag data-time-axis-handle data-action="swap-axis" aria-label="${esc(t("Tijdas slepen of assen wisselen"))}" title="${esc(t("Tijdas slepen of assen wisselen"))}">${axisSwitchIcon()}</button><span class="dp-left-resizer" data-left-resize role="separator" aria-label="${esc(t("Breedte naamkolom"))}" aria-orientation="vertical" tabindex="0"></span></div><div class="dp-axis" draggable="true" data-time-axis-drag><div class="dp-axis-upper">${upper}</div><div class="dp-axis-lower">${lower}</div></div></div>`;
  }
  function gridBackground() {
    if (view.scale === "detail") return `<div class="dp-grid-lines" style="--dp-cells:${(lastRange.endMinute - lastRange.startMinute) / 60}"></div>`;
    let html = "";
    if (view.scale === "day") for (let i = 0; i < lastRange.dates.length; i++) { const date = lastRange.dates[i]; if (CP()?.isNonWorkingDate?.(appState(), date)) html += `<span class="dp-nonworking" data-date="${esc(date)}" style="${timePosition(i/lastRange.count,(i+1)/lastRange.count)}" title="${esc(t("Niet-werkbare dag"))}"></span>`; }
    return `${html}<div class="dp-grid-lines" style="--dp-cells:${lastRange.count}"></div>`;
  }
  function resourceBackground(row) {
    if (view.scale !== "detail" || !row.resourceId || !M()?.availability) return "";
    const r = allResources.find(x => String(x.id) === row.resourceId); if (!r) return "";
    let av; try { av = M().availability(appState(), r, view.date); } catch (_) { return ""; }
    let html = "";
    if (av?.nonWorking || av?.hours === 0) return `<div class="dp-unavailable"><span>${esc(t("Niet beschikbaar"))}</span></div>`;
    for (const b of [...(av?.breaks || []), ...(av?.blocked || [])]) {
      const start = typeof b.start === "number" ? b.start : minutes(b.start || b.startTime), end = typeof b.end === "number" ? b.end : minutes(b.end || b.endTime);
      if (start == null || end == null || end <= start) continue;
      const x = Math.max(0, axisX(view.date, start)), right = Math.min(1, axisX(view.date, end));
      if (right > x) html += `<span class="dp-blocked-time" style="${timePosition(x,right)}" title="${esc(b.label || b.reason || t("Niet beschikbaar"))}"></span>`;
    }
    return html;
  }
  function displayInterval(item) {
    const start = minutes(item.startTime), end = minutes(item.endTime);
    if (start !== null && end !== null && end > start) return { start, end };
    const people = Math.max(1, Number(item.requiredPeople) || 0, employeeIds(item).length);
    const duration = Math.min(lastRange.endMinute - 480, Math.max(15, Math.round((Number(item.hours) || 1) / people * 4) * 15));
    return { start: 480, end: 480 + duration };
  }
  function changeClock(item, delta, edge) {
    const clock = displayInterval(item);
    const start = clock.start + (edge === "end" ? 0 : delta);
    const end = clock.end + (edge === "start" ? 0 : delta);
    const next = { ...item, startTime: time(start), endTime: time(end) };
    if (start < 0 || end > 1440 || end <= start) next.shiftError = t("De eindtijd moet na de begintijd liggen, binnen dezelfde dag.");
    return next;
  }
  function clusterItems(items) {
    if (view.scale === "detail") return items.map(item => ({ items: [item], start: item.date, end: item.date, minuteStart: minutes(item.startTime), minuteEnd: minutes(item.endTime) }));
    const groups = new Map();
    for (const item of items) { const key = JSON.stringify([item.projectId, item.rangeRootId || (item.carriedFromId ? item.id : item.ganttTaskId || item.title || item.id), !!item.rangeRootId]); if (!groups.has(key)) groups.set(key, []); groups.get(key).push(item); }
    const clusters = [];
    for (const group of groups.values()) { group.sort((a, b) => a.date.localeCompare(b.date)); let current = null; for (const item of group) { if (!current || !item.rangeRootId && dayDiff(item.date, current.end) > 3) { current = { items: [], start: item.date, end: item.date }; clusters.push(current); } current.items.push(item); current.end = item.date; } }
    return clusters;
  }
  function renderLeaf(row, rowIndex) {
    const vertical=view.timeAxis==="left", laneWidth=view.cardSize==="small"?190:view.cardSize==="large"?280:220;
    const laneHeight=view.cardSize==='small'?36:view.cardSize==='large'?68:49;
    const clusters = clusterItems(row.items), lanes = [], bars = [];
    for (const cluster of clusters) {
      let start = axisX(cluster.start, cluster.minuteStart), end = axisX(view.scale === "detail" ? cluster.end : addDays(cluster.end, 1), cluster.minuteEnd);
      const unscheduled = view.scale === "detail" && (cluster.minuteStart == null || cluster.minuteEnd == null || cluster.minuteEnd <= cluster.minuteStart);
      if (unscheduled) {
        const suggested = displayInterval(cluster.items[0]);
        start = axisX(cluster.start, suggested.start); end = axisX(cluster.end, suggested.end);
      }
      const x = Math.max(0, start), right = Math.min(1, end);
      if (right <= 0 || x >= 1) continue;
      let lane = lanes.findIndex(stop => stop <= x); if (lane < 0) { lane = lanes.length; lanes.push(0); } lanes[lane] = right + 0.003;
      const item = cluster.items[0], ids = cluster.items.map(a => String(a.id)), isSelected = ids.every(id => selected.has(id)), attention = cluster.items.flatMap(issues), locked = cluster.items.some(a => a.locked), editable = cluster.items.every(canEdit) && !locked;
      const title = view.lens === "work" ? item.title || t("Los werkpakket") : `${projectName(item.projectId)} / ${item.title || t("Los werkpakket")}`;
      const hint = unscheduled ? `${t("Tijd instellen")} · ${number(item.hours)} ${t("mensuren")}` : view.scale === "detail" ? `${item.startTime}–${item.endTime} · ${employeeIds(item).map(resourceName).join(", ") || t("Geen medewerker")}${resourceIds(item).length ? ` · ${resourceIds(item).map(resourceName).join(", ")}` : ""}` : `${formatDate(cluster.start, { month: "short" })} – ${formatDate(cluster.end, { month: "short" })} · ${bookingCount(cluster.items.length)}`;
      bars.push(`<div class="dp-block ${attention.length ? "has-attention" : ""} ${isSelected ? "is-selected" : ""} ${unscheduled ? "is-unscheduled" : ""} ${locked ? "is-locked" : ""}" role="button" tabindex="0" data-assignment-id="${esc(item.id)}" data-assignment-ids="${esc(JSON.stringify(ids))}" data-row-key="${esc(row.key)}" data-source-resource="${esc(row.resourceId || "")}" data-source-kind="${esc(row.resourceKind || "")}" data-start-date="${esc(cluster.start)}" data-end-date="${esc(cluster.end)}" aria-label="${esc(`${title}. ${hint}${attention.length ? `. ${attention.join(", ")}` : ""}`)}" aria-pressed="${isSelected}" style="${vertical?`top:${x*100}%;height:max(26px,${Math.max(.002,right-x)*100}%);left:${8+lane*laneWidth}px`:`left:${x*100}%;width:max(30px,${Math.max(.002,right-x)*100}%);top:${8+lane*laneHeight}px`};${cardAppearance(item)}" title="${esc(`${title}\n${hint}${attention.length ? `\n${attention.join(" · ")}` : ""}`)}">
        ${editable ? `<span class="dp-resize start" data-resize="start" role="button" tabindex="0" aria-label="${esc(t("Begintijd wijzigen"))}"></span>` : ""}<span class="dp-block-label">${esc(title)}</span><span class="dp-block-sub">${esc(cardDescription(item,hint))}</span>${cardExtra(item)}<span class="dp-block-actions"><input type="checkbox" data-select-id="${esc(item.id)}" aria-label="${esc(t("Werkpakket selecteren"))}" ${isSelected ? "checked" : ""}><button type="button" data-action="block-menu" aria-label="${esc(t("Acties"))}">⋯</button></span>${editable ? `<span class="dp-resize end" data-resize="end" role="button" tabindex="0" aria-label="${esc(t("Eindtijd wijzigen"))}"></span>` : ""}</div>`);
    }
    const r = row.resourceId && allResources.find(x => String(x.id) === row.resourceId), extra = r ? `${typeLabel(resourceCategory(r))}${r.quantity != null && !isPerson(r) ? ` · ${number(r.quantity)} ${r.unit || t("stuks")}` : ""}` : bookingCount(row.items.length);
    const height = Math.max(view.cardSize==="small"?48:58, lanes.length * laneHeight + 12);
    let parents="";
    if(vertical){
      const ancestors=[],byKey=new Map(lastRows.map(value=>[value.key,value]));let parent=byKey.get(row.parentKey);
      while(parent){ancestors.unshift(parent);parent=byKey.get(parent.parentKey);}
      parents='<div class="dp-axis-parents">'+ancestors.map(parent=>`<button type="button" data-action="collapse" data-value="${esc(parent.key)}" data-row-drag="${esc(parent.key)}" data-row-key="${esc(parent.key)}" draggable="true" aria-expanded="true">▾ ${esc(parent.name)}</button>`).join('')+'</div>';
    }
    return `<div class="dp-timeline-row dp-resource-row" data-row-key="${esc(row.key)}" data-resource-id="${esc(row.resourceId)}" data-resource-kind="${esc(row.resourceKind)}" style="min-height:${height}px;--dp-column-width:${Math.max(1,lanes.length)*laneWidth+16}px;--dp-lane-width:${laneWidth}px"><div class="dp-row-label" style="padding-left:${10 + row.depth * 15}px"><span class="dp-row-grip" draggable="true" data-row-drag="${esc(row.key)}" tabindex="0" role="button" aria-label="${esc(t("Rijvolgorde veranderen"))}">⠿</span><div>${parents}<strong>${r?resourceIcon(r):''}${esc(row.name)}</strong><small>${esc(extra)}</small></div>${r ? `<button type="button" class="dp-icon-btn" data-action="resource-details" data-value="${esc(r.id)}" aria-label="${esc(t("Middel of medewerker bewerken"))}">⋯</button>` : ""}</div><div class="dp-track" data-row-index="${rowIndex}" data-row-key="${esc(row.key)}" data-resource-id="${esc(row.resourceId)}" data-resource-kind="${esc(row.resourceKind)}" data-slot-date="${esc(view.date)}" style="height:${height}px">${gridBackground()}${resourceBackground(row)}${bars.join("")}${!row.items.length ? `<span class="dp-empty-track">${esc(t(CP()?.canEdit?.() ? "Sleep werk hierheen of dubbelklik om in te plannen" : "Geen werk ingepland"))}</span>` : ""}</div></div>`;
  }
  function timeline() {
    lastRows = buildRows();
    if (!lastRows.length) return `<div class="dp-empty"><h3>${esc(t("Hier begint de dagplanning"))}</h3><p>${esc(allItems.length || !CP()?.canEdit?.() ? t("Geen werk binnen de gekozen periode en filters. Kies een andere datum of open de werkvoorraad.") : t("Plan bestaand projectwerk in en wijs mensen en middelen toe."))}</p>${button("Werkvoorraad openen", "backlog")}${CP()?.canEdit?.() ? button("+ Inplannen", "add-assignment", "", "primary") : ""}</div>`;
    const vertical=view.timeAxis==="left";
    const rows=lastRows.map((row,i)=>{
      if(!row.children.size)return renderLeaf(row,i);
      if(vertical){
        if(!view.collapsed.includes(row.key))return "";
        return `<div class="dp-resource-row dp-axis-collapsed" data-row-key="${esc(row.key)}" style="--dp-column-width:220px"><div class="dp-row-label"><button type="button" class="dp-btn" data-action="collapse" data-value="${esc(row.key)}" data-row-drag="${esc(row.key)}" draggable="true" aria-expanded="false">▸ ${esc(row.name)}</button></div></div>`;
      }
      return `<div class="dp-group-row" data-row-key="${esc(row.key)}"><button type="button" data-action="collapse" data-value="${esc(row.key)}" draggable="true" data-row-drag="${esc(row.key)}" style="padding-left:${12+row.depth*15}px" aria-expanded="${!view.collapsed.includes(row.key)}"><span>${view.collapsed.includes(row.key)?"▸":"▾"}</span>${esc(row.name)}</button></div>`;
    }).join("");
    return `<div class="dp-scroll" data-dp-scroll><div class="dp-timeline" data-time-axis="${view.timeAxis}" style="--dp-left:${view.leftWidth}px;--dp-min:${lastRange.minWidth}px;--dp-column-head:${62+Math.max(0,view.groups.length-1)*26}px">${axisHeader()}${rows}</div></div>`;
  }
  function columnValue(item, key, snapshot = null) {
    if(key.startsWith("work:"))return W.CWSPlanboardWork?.columnValue(item,key,snapshot?.workState||snapshot?.state)||"";
    const resourceLabel = snapshot?.resourceName || resourceName, catalogue = snapshot?.resourcesById || resourceById;
    if (key === "project") return (snapshot?.projectName || projectName)(item.projectId);
    if (key === "activity") return item.title || t("Los werkpakket");
    if (key === "phase") return (snapshot?.phaseName || phaseName)(item);
    if (key === "department") return (snapshot?.departmentName || deptName)(item.departmentId);
    if (key === "people") return employeeIds(item).map(resourceLabel).join(", ") || "—";
    if (key === "notes") return item.notes||"";
    if (key === "location") return item.location||"";
    if (key === "vehicles") return resourceIds(item).filter(id=>catalogue.get(id)?.type==="vehicle").map(resourceLabel).join(", ")||"—";
    if (key === "supplies") return [
      ...(item.resourceBookings||[]).filter(b=>catalogue.get(b.resourceId)?.type!=="vehicle").map(b=>resourceLabel(b.resourceId)+(b.quantity>1?" × "+number(b.quantity):"")),
      ...(item.requirements||[]).map(r=>r.label+(r.quantity?" × "+number(r.quantity):""))
    ].join(", ")||"—";
    if (key === "resources") return resourceIds(item).map(resourceLabel).join(", ") || "—";
    if (key === "date") return `${formatDate(item.date, { month: "short", year: "numeric" })} · W${pad(week(item.date).week)}`;
    if (key === "time") return item.startTime && item.endTime ? `${item.startTime}–${item.endTime}` : t("Tijd instellen");
    if (key === "hours") return number(item.hours);
    if (key === "status") return (snapshot?.issues || issues)(item).join(" · ") || t(item.releaseStatus === "released" ? "Vrijgegeven" : "Gepland");
    return "";
  }
  function columnHeader(key,classic=false) {
    const width=Number(view.columnWidths?.[key]);
    const label=classic?classicLabel(key):columnLabel(key);
    const title=t(classic?"Kolomvolgorde veranderen":"Sleep om te ordenen of sleep naar Groepeer op");
    return `<th draggable="true" data-column="${key}" tabindex="0" style="${width?`width:${Math.max(80,width)}px`:""}" title="${esc(title)}"><span class="dp-grip" aria-hidden="true">⠿</span>${esc(label)}<span class="dp-column-resize" data-column-resize="${key}" title="${esc(t("Kolombreedte"))}"></span></th>`;
  }
  function fitColumn(key) {
    // Measure the widest visible cell, including free text from other days.
    const headers=[...root().querySelectorAll(`.dp-table th[data-column="${key}"]`)];
    const cells=headers.flatMap(th=>[th,...th.closest("table").querySelectorAll(`tbody td:nth-child(${th.cellIndex+1})`)]);
    for(const cell of cells)cell.classList.add("dp-measure-width");
    const width=Math.min(800,Math.ceil(Math.max(80,...headers.map(th=>th.getBoundingClientRect().width))));
    for(const cell of cells)cell.classList.remove("dp-measure-width");
    setState({columnWidths:{...view.columnWidths,[key]:width}});
  }
  function tableView() {
    return `<div class="dp-scroll dp-table-scroll" data-dp-scroll><table class="dp-table"><thead><tr><th class="dp-check-col"><input type="checkbox" data-action="select-all" aria-label="${esc(t("Alle zichtbare dagboekingen selecteren"))}" ${lastItems.length && lastItems.every(a => selected.has(String(a.id))) ? "checked" : ""}></th>${view.columns.map(key=>columnHeader(key)).join("")}<th>${esc(t("Acties"))}</th></tr></thead><tbody>${lastItems.map(item => `<tr data-order-row="w:${esc(item.id)}" data-assignment-id="${esc(item.id)}" data-assignment-ids="${esc(JSON.stringify([String(item.id)]))}" class="${selected.has(String(item.id)) ? "is-selected" : ""}" tabindex="0"><td>${rowGripper()}<input type="checkbox" data-select-id="${esc(item.id)}" aria-label="${esc(t("Werkpakket selecteren"))}" ${selected.has(String(item.id)) ? "checked" : ""}></td>${view.columns.map(key => `<td>${esc(columnValue(item, key))}</td>`).join("")}<td>${canEdit(item) ? `<button type="button" class="dp-icon-btn" data-action="edit-assignment" aria-label="${esc(t("Bewerken"))}">✎</button>` : ""}<button type="button" class="dp-icon-btn" data-action="block-menu" aria-label="${esc(t("Acties"))}">⋯</button></td></tr>`).join("") || `<tr><td colspan="${view.columns.length + 2}">${esc(t("Geen dagboekingen binnen deze selectie."))}</td></tr>`}</tbody></table></div>`;
  }
  // Personal sorting never changes dates, capacity, project links or source records.
  // Keep the slots of hidden rows so temporarily filtering a board is reversible.
  function replaceVisible(saved, next) {
    const visible = new Set(next), result = [];
    let index = 0;
    for (const id of saved) result.push(visible.has(id) ? next[index++] : id);
    return result.concat(next.slice(index));
  }
  function ranked(rows, order, key) {
    if (!order?.length) return rows;
    const rank = new Map(order.map((id,i)=>[id,i]));
    return rankVisible(rows,rank,key);
  }
  function rankVisible(rows,rank,key) {
    // When the first move happens under a filter, the hidden rows have no rank yet.
    const moved=rows.filter(row=>rank.has(key(row))).sort((a,b)=>rank.get(key(a))-rank.get(key(b)));
    let index=0;
    for(let i=0;i<rows.length;i++) if(rank.has(key(rows[i])))rows[i]=moved[index++];
    return rows;
  }
  function workOrder(items) {
    const order = view.orders[view.layout];
    if (!order?.length) return items;
    ranked(items,order,item=>"w:"+item.id);
    // Calendar and classic have independent stacks for each date.
    if (view.layout !== "table") items.sort((a,b)=>a.date.localeCompare(b.date));
    return items;
  }
  const weekdayKeys = () => ranked(["1","2","3","4","5",...(showWeekends()?["6","7"]:[])],view.orders.weekdays,key=>key);
  function fitsPersonalLayout(patch) {
    const next = {...view,...patch};
    const payload = Object.fromEntries(personalKeys.map(key=>[key,next[key]]));
    if (new Blob([JSON.stringify(payload)]).size > 62000) {
      notify(t("De persoonlijke indeling is vol. Verwijder eerst oude regels."),true);
      return false;
    }
    return true;
  }
  function saveOrder(patch){
    if(!fitsPersonalLayout(patch))return false;
    setState(patch);
    return true;
  }
  const rowGripper = () => !CP()?.canEdit?.()?"":'<span class="dp-row-grip" draggable="true" data-sort-handle title="'+esc(t("Rijvolgorde veranderen"))+'">⠿</span>';
  function orderInfo(element) {
    if(!CP()?.canEdit?.()||view.layout==="monitor")return null;
    const node=element?.closest("[data-column],[data-group],[data-weekday],[data-order-row],[data-row-key]");
    if (!node) return null;
    const d=node.dataset, day=node.closest("[data-board-day]")?.dataset.boardDay, pane=node.closest("[data-r02-pane]")?.dataset.r02Pane;
    if (d.column) return {type:"columns",key:d.column,keys:view.columns,day,horizontal:true};
    if (d.group) return {type:"groups",key:d.group,keys:view.groups,horizontal:true};
    if (d.weekday) return {type:"weekdays",key:d.weekday,keys:weekdayKeys(),horizontal:true,day};
    if (d.orderRow) {
      const area=node.closest("[data-board-day],.dp-table-scroll");
      if (!area) return null;
      const keys=Array.from(area.querySelectorAll("[data-order-row]"),row=>row.dataset.orderRow);
      return {type:view.layout,key:d.orderRow,keys,day};
    }
    if (!d.rowKey) return null;
    const rows=pane?splitRows[pane]:lastRows;
    const row=rows?.find(r=>r.key===d.rowKey);
    if (!row) return null;
    const keys=rows.filter(r=>r.parentKey===row.parentKey).map(r=>r.key);
    return {type:"rowOrder",key:row.key,keys,pane,horizontal:view.timeAxis==="left"};
  }
  function reorder(info,target) {
    if (!info || !target || info.key===target) return;
    const {type,key,keys,day,pane}=info, list=keys.slice(), from=list.indexOf(key), to=list.indexOf(target);
    if (from<0||to<0) return notify(t("Verplaats binnen dezelfde groep."),true);
    // Splice at the original destination index, including on downward/rightward moves.
    list.splice(to,0,list.splice(from,1)[0]);
    let patch,selector;
    if (type==="columns"||type==="groups") {
      patch={[type]:list};
      selector=type==="columns"?"th[data-column]":"[data-group]";
    } else if (type==="rowOrder") {
      if(pane){
        const {r02}=view, side=r02.split[pane];
        patch={r02:{...r02,split:{...r02.split,[pane]:{...side,rowOrder:replaceVisible(side.rowOrder||[],list)}}}};
      }else patch={rowOrder:replaceVisible(view.rowOrder,list)};
      selector="[data-row-drag]";
    } else {
      patch={orders:{...view.orders,[type]:replaceVisible(view.orders[type],list)}};
      selector=type==="weekdays"?"[data-weekday]":"[data-order-row]";
    }
    if(!saveOrder(patch))return;
    const scope = pane ? root().querySelector('[data-r02-pane="'+pane+'"]') :
      day ? root().querySelector('[data-board-day="'+day+'"]') : root();
    const moved=Array.from(scope?.querySelectorAll(selector)||[]).find(n=>
      (n.dataset.column||n.dataset.group||n.dataset.rowDrag||n.dataset.weekday||n.dataset.orderRow)===key);
    moved?.focus({preventScroll:true});
    moved?.scrollIntoView({block:"nearest",inline:"nearest"});
  }
  function orderActions(info) {
    if(!info)return [];
    const index=info.keys.indexOf(info.key);
    const actions=info.horizontal?[["order-prev","Kolom naar links",index<=0],["order-next","Kolom naar rechts",index>=info.keys.length-1]]:
      [["order-prev","Rij omhoog",index<=0],["order-next","Rij omlaag",index>=info.keys.length-1]];
    if(info.type==="classic"&&CP()?.canEdit?.()){
      actions.push(["line-above","Vrije regel erboven"],["line-below","Vrije regel eronder"]);
      if(info.key.startsWith("l:"))actions.push(["line-edit","Vrije regel bewerken"],["line-duplicate","Vrije regel dupliceren"],["line-delete","Vrije regel verwijderen"]);
    }
    return actions;
  }
  function orderAction(info,action) {
    if(action==="order-prev"||action==="order-next")
      return reorder(info,info.keys[info.keys.indexOf(info.key)+(action==="order-prev"?-1:1)]);
    if(!CP()?.canEdit?.()||info?.type!=="classic")return;
    const id=info.key.slice(2);
    if(action==="line-delete")return deleteClassicLine(id);
    if(action==="line-edit")return editClassicLine(info.day,id);
    insertClassicLine(info.day,info,action);
  }
  function openOrderMenu(node) {
    const box=node.getBoundingClientRect();
    showContext(node,box.left,box.bottom);
  }

  function classicLabel(key){
    return Object.hasOwn(view.classicHeaders||{},key)?view.classicHeaders[key]:columnLabel(key);
  }
  // Legacy personal lines may still refer to the following booking via "before".
  // Use one projection for both the editable view and the private print preview.
  function classicRows(day,items){
    const lines=view.classicLines.filter(line=>line.day===day), rows=[];
    const pending=new Set(lines);
    for(const item of items){
      for(const line of lines)if(line.before===String(item.id)){
        rows.push({key:"l:"+line.id,line});pending.delete(line);
      }
      rows.push({key:"w:"+item.id,item});
    }
    for(const line of pending)rows.push({key:"l:"+line.id,line});
    return ranked(rows,view.orders.classic,row=>row.key);
  }
  function insertClassicLine(day,info,action){
    if(!CP()?.canEdit?.()||!M().validDate(day))return;
    const copy=action==="line-duplicate"&&view.classicLines.find(row=>"l:"+row.id===info.key);
    const line={id:uid(),day,values:copy?clone(copy.values):{}};
    const patch={classicLines:[...view.classicLines,line]};
    if(info){
      const keys=info.keys.slice(),at=keys.indexOf(info.key);
      keys.splice(at+(action==="line-above"?0:1),0,"l:"+line.id);
      patch.orders={...view.orders,classic:replaceVisible(view.orders.classic,keys)};
    }
    if(!saveOrder(patch))return;
    const row=root().querySelector('[data-classic-line="'+line.id+'"]');
    row?.focus({preventScroll:true});
    row?.scrollIntoView({block:"nearest",inline:"nearest"});
  }
  function deleteClassicLine(id){
    if(!CP()?.canEdit?.())return;
    setState({classicLines:view.classicLines.filter(row=>row.id!==id),
      orders:{...view.orders,classic:view.orders.classic.filter(key=>key!=="l:"+id)}});
  }
  function editClassicCell(cell,initialText){
    if(!CP()?.canEdit?.()||!cell||cell.querySelector("input"))return;
    const tr=cell.closest("[data-classic-line]"), id=tr.dataset.classicLine, key=cell.dataset.freeCell;
    const line=view.classicLines.find(row=>row.id===id);
    if(!line)return;
    const input=document.createElement("input"), old=line.values?.[key]||"";
    input.className="dp-input";input.maxLength=300;
    input.setAttribute("aria-label",classicLabel(key)||t("Vrije regel"));
    input.value=initialText??old;
    const content=cell.querySelector(".dp-line-value");
    content.replaceChildren(input);input.focus();
    if(initialText===undefined)input.select();
    const finish=(cancel=false)=>{
      input.onblur=null;
      const value=cancel?old:input.value;
      if(value!==old){
        const values={...line.values};
        if(value)values[key]=value;else delete values[key];
        const classicLines=view.classicLines.map(row=>row===line?{...row,values}:row);
        if(!fitsPersonalLayout({classicLines})){
          content.textContent=old;return;
        }
        // Keep the target cell alive for the next click and native Tab navigation.
        view.classicLines=classicLines;personal?.schedule();
      }
      content.textContent=value;
    };
    input.onblur=()=>finish();
    input.onkeydown=event=>{
      event.stopPropagation();
      if(event.isComposing)return;
      if(["Escape","Enter","Tab"].includes(event.key)){
        event.preventDefault();
        const next=event.key==="Tab"?(event.shiftKey?cell.previousElementSibling:cell.nextElementSibling):null;
        finish(event.key==="Escape");
        if(next)editClassicCell(next);else tr.focus({preventScroll:true});
      }
    };
  }
  function editClassicLine(day,id){
    if(!CP()?.canEdit?.()||!M().validDate(day))return;
    if(!id)return insertClassicLine(day);
    const existing=view.classicLines.find(row=>row.id===id&&row.day===day);
    if(!existing)return;
    const form=document.createElement("div");
    const help=document.createElement("p");help.textContent=t("Persoonlijke tekstregel. Geen boeking, geen uren en niet op gedeelde afdrukken.");
    const fields=document.createElement("div");fields.className="dp-form-grid dp-free-fields";
    const inputs=new Map();
    for(const key of view.columns){
      const label=document.createElement("label"), input=document.createElement("input");
      label.textContent=classicLabel(key)||columnLabel(key);
      input.className="dp-input";input.value=existing.values?.[key]||"";input.maxLength=300;
      input.dataset.lineColumn=key;inputs.set(key,input);label.append(input);fields.append(label);
    }
    const error=document.createElement("p");error.setAttribute("role","alert");form.append(help,fields,error);
    const actions=[{label:t("Annuleren"),onClick:({close})=>close()},
      {label:t("Verwijderen"),className:"btn danger",onClick:({close})=>{deleteClassicLine(id);close();}},
      {label:t("Opslaan"),className:"btn primary",onClick:({close})=>{
        const values={...existing.values};
        for(const [key,input] of inputs)if(input.value)values[key]=input.value;else delete values[key];
        const classicLines=view.classicLines.map(row=>row.id===id?{...row,values}:row);
        if(saveOrder({classicLines}))close();else error.textContent=t("De persoonlijke indeling is vol. Verwijder eerst oude regels.");
      }}];
    W.UI.openModal({title:t("Vrije regel bewerken")+" · "+formatDate(day),contentEl:form,actions});
  }
  function classicLineHTML(line){
    const controls=rowGripper()+'<button type="button" class="dp-link" data-action="classic-line" data-id="'+esc(line.id)+'" aria-label="'+esc(t("Vrije regel bewerken"))+'">✎</button> ';
    return '<tr data-classic-line="'+esc(line.id)+'" data-order-row="l:'+esc(line.id)+'" tabindex="0">'+view.columns.map((key,i)=>
      '<td data-free-cell="'+esc(key)+'" title="'+esc(t("Dubbelklik om tekst in te voeren"))+'">'+
      (!i&&CP()?.canEdit?.()?controls:"")+'<span class="dp-line-value">'+esc(line.values?.[key]||"")+'</span></td>').join("")+'</tr>';
  }
  // Match the visible week, including empty days. Keep this snapshot out of
  // booking rows, named views, publication payloads and shared exports.
  function classicPrintSnapshot(){
    if(view.layout!=="classic"||view.datedPeriod!=="week")return null;
    const groups=W.CWSDatedPlanboard.days(lastRange.start,lastRange.end,
      lastItems.map(item=>({start:item.date,end:item.date,item})),showWeekends());
    const days=Array.from(groups,([date,items])=>{
      const rows=classicRows(date,items).map(({item,line})=>item?
        {id:String(item.id),cells:view.columns.map(key=>columnValue(item,key))}:
        {cells:view.columns.map(key=>line.values?.[key]||"")});
      return {date,rows};
    });
    return {headers:view.columns.map(classicLabel),days};
  }
  function datedView() {
    const groups = W.CWSDatedPlanboard.days(lastRange.start,lastRange.end,
      lastItems.map(item=>({start:item.date,end:item.date,item})),showWeekends());
    const classic = view.layout === "classic";
    const weekdays=weekdayKeys();
    const sections = Array.from(groups, ([day,items])=>{
      const weekday = (asDate(day).getUTCDay()+6)%7 + 1;
      const label = formatDate(day,{weekday:"short",month:"short",year:"numeric"});
      const add = CP()?.canEdit?.() ? `<button type="button" class="dp-icon-btn" data-action="add-day" aria-label="${esc(t("Inplannen")+" · "+label)}" title="${esc(t("Inplannen"))}">+</button>` : "";
      const headerAttrs=classic?"":` draggable="true" data-weekday="${weekday}" tabindex="0" title="${esc(t("Kolomvolgorde veranderen"))}"`;
      const header = `<header${headerAttrs}>${add}<strong>${esc(label)}</strong> · W${week(day).week} ${classic&&CP()?.canEdit?.()?button("+ Vrije regel","classic-line"):""}</header>`;
      const rows=classic?classicRows(day,items):items.map(item=>({item}));
      const cards = rows.map(({item,line})=>{
        if(line)return classicLineHTML(line);
        const attrs = `data-order-row="w:${esc(item.id)}" data-assignment-id="${esc(item.id)}" data-assignment-ids="${esc(JSON.stringify([String(item.id)]))}" tabindex="0" class="${selected.has(String(item.id))?"is-selected":""}"`;
        const grip = canEdit(item) && !item.locked ? `<span class="dp-dated-grip" title="${esc(t("Verplaatsen"))}" aria-hidden="true">⠿</span>` : "";
        const controls = grip + `<button type="button" class="dp-icon-btn" data-action="block-menu" aria-label="${esc(t("Acties"))}">⋯</button>`;
        const details = `<button class="dp-link" type="button" data-action="details">${esc(item.title||t("Los werkpakket"))}</button>`;
        if (!classic) return `<article ${attrs} style="${cardAppearance(item)}">${controls}${details}<small>${esc(cardDescription(item,[item.startTime,projectName(item.projectId)].filter(Boolean).join(" · ")))}</small>${cardExtra(item)}</article>`;
        return `<tr ${attrs}>${view.columns.map((key,i)=>`<td style="white-space:normal;${i===0?"min-width:100px":""}">${i===0?controls:""}${key==="activity"?details:esc(columnValue(item,key))}</td>`).join("")}</tr>`;
      }).join("");
      const content = classic ? `<table class="dp-table"><thead><tr>${view.columns.map(key=>columnHeader(key,true)).join("")}</tr></thead><tbody>${cards}</tbody></table>` : cards;
      return `<section class="dp-dated-day" data-board-day="${day}" style="--weekday:${weekdays.indexOf(String(weekday))+1};--week-row:${Math.floor(dayDiff(day,monday(lastRange.start))/7)+1}">${header}${content}</section>`;
    }).join("");
    return `<div class="dp-scroll dp-dated ${classic?"dp-classic":"dp-calendar"}" data-dp-scroll style="--day-count:${showWeekends()?7:5}">${sections}</div>`;
  }
  function mobileCard(item) {
    return `<article class="dp-mobile-card ${issues(item).length ? "has-attention" : ""} ${selected.has(String(item.id)) ? "is-selected" : ""}" data-assignment-id="${esc(item.id)}" data-assignment-ids="${esc(JSON.stringify([String(item.id)]))}"><div class="dp-mobile-card-head"><input type="checkbox" data-select-id="${esc(item.id)}" aria-label="${esc(t("Selecteren"))}" ${selected.has(String(item.id)) ? "checked" : ""}><strong>${esc(columnValue(item, "date"))}</strong><button type="button" class="dp-icon-btn" data-action="block-menu" aria-label="${esc(t("Acties"))}">⋯</button></div><button type="button" class="dp-mobile-card-main" data-action="details"><span>${esc(columnValue(item, "time"))}</span><strong>${esc(projectName(item.projectId))} / ${esc(item.title || t("Los werkpakket"))}</strong><span>${esc(columnValue(item, "people"))}</span><span>${esc(columnValue(item, "resources"))}</span><small>${esc(columnValue(item, "status"))}</small></button></article>`;
  }
  function mobileList() {
    const empty = `<p class="dp-empty">${esc(t("Geen werk in deze periode. Open de werkvoorraad of kies een andere datum."))}</p>`;
    if (view.lens === "work") return `<div class="dp-mobile-list">${lastItems.map(mobileCard).join("") || empty}</div>`;
    const people = view.lens === "people", groups = new Map(), unassigned = [];
    const filtered = !!(view.departmentId || view.projectId || view.resourceId || view.resourceType || view.query || view.status !== "all");
    const noWork = t(filtered ? "Geen werk binnen deze selectie." : "Geen werk ingepland");

    for (const resource of allResources) if (resource.active !== false && deptMatch(resourceDept(resource)) && (people ? isPerson(resource) : !isPerson(resource)) && (!view.resourceId || String(resource.id) === view.resourceId) && (!view.resourceType || resourceCategory(resource) === view.resourceType)) groups.set(String(resource.id), { resource, items: [] });
    for (const item of lastItems) {
      const ids = people ? employeeIds(item) : resourceIds(item);
      if (!ids.length) unassigned.push(item);
      for (const id of ids) { if (!groups.has(id)) { const resource = resourceById.get(id); if (resource && (!view.resourceId || id === view.resourceId) && (!view.resourceType || people || resourceCategory(resource) === view.resourceType)) groups.set(id, { resource, items: [] }); } groups.get(id)?.items.push(item); }
    }
    const html = [...groups].sort(([a],[b])=>people?Number(available(b))-Number(available(a)):0).filter(([id]) => !lastRange.availabilityFilter || available(id))
      .filter(([, group]) => !view.query || group.items.length || String(group.resource.name).toLocaleLowerCase().includes(view.query.toLocaleLowerCase())).map(([id, { resource, items }]) => {
      const unit = ["consumable", "requirement"].includes(resource.planningMode) ? resource.unit || t("stuks") : t(filtered ? "uur ingepland binnen deze selectie" : "uur ingepland");
      const amount = people ? items.reduce((sum, item) => sum + (M().productiveHours?.(appState(), item, resource) || 0), 0) : ["consumable", "requirement"].includes(resource.planningMode) ? items.reduce((sum, item) => sum + (item.resourceBookings || []).filter(b => b.resourceId === id).reduce((n, b) => n + Number(b.quantity || 0), 0), 0) : items.reduce((sum, item) => sum + Math.max(0, ((minutes(item.endTime) || 0) - (minutes(item.startTime) || 0)) / 60), 0);
      return `<section class="dp-mobile-resource" data-mobile-resource-id="${esc(id)}"><header class="dp-mobile-resource-head"><button type="button" data-action="resource-details" data-value="${esc(id)}"><strong>${resourceIcon(resource)}${esc(resource.name || id)}</strong><small>${esc(typeLabel(resourceCategory(resource)))} · ${number(amount)} ${esc(unit)}</small></button><button type="button" class="dp-icon-btn" data-action="resource-details" data-value="${esc(id)}" aria-label="${esc(t("Eigenschappen"))}">⋯</button></header>${items.map(mobileCard).join("") || `<div class="dp-mobile-free"><span>${esc(noWork)}</span>${CP()?.canEdit?.() ? button("+ Inplannen", "add-assignment", `data-default-resource="${esc(id)}"`) : ""}</div>`}</section>`;
    }).join("");
    return `<div class="dp-mobile-list">${html}${unassigned.length ? `<section class="dp-mobile-resource"><h3>${esc(t(people ? "Nog geen medewerker" : "Zonder middel"))}</h3>${unassigned.map(mobileCard).join("")}</section>` : ""}${!html && !unassigned.length ? empty : ""}</div>`;
  }
  function palette() {
    if (!view.panel) return "";
    let cards = "", heading = t(view.panel === "people" ? "Mensen kiezen" : view.panel === "resources" ? "Middelen kiezen" : "Werkvoorraad");
    const editable = !!CP()?.canEdit?.();
    const paletteQuery = paletteQueries[view.panel] || "";
    function pickCard(payload, content, assignLabel, details = "", enabled = editable) {
      const grip = enabled ? `<span class="dp-pick-grip" data-pick-grip tabindex="0" aria-label="${esc(t(view.panel === "backlog" ? "Sleep naar planning" : "Sleep naar werkpakket"))}">⠿</span>` : "";
      const action = enabled ? `<button type="button" class="dp-icon-btn" data-action="pick-assign" aria-label="${esc(t(assignLabel))}">+</button>` : "";
      return `<div class="dp-pickcard" ${enabled ? `draggable="true" data-payload="${esc(JSON.stringify(payload))}"` : ""}>${grip}<div>${content}</div>${action}${details}</div>`;
    }
    let departmentPicker = "";
    if (view.panel === "backlog") {
      const departments = api()?.departments?.list?.(appState()) || [];
      const chosen = deptId(view.backlogDepartmentId ?? view.departmentId);
      const backlogDepartment = departments.some(d => String(d.id) === chosen) ? chosen : "";
      const options = departments.map(d => `<option value="${esc(d.id)}" ${String(d.id) === backlogDepartment ? "selected" : ""}>${esc(d.name || d.label || d.id)}</option>`).join("");
      departmentPicker = `<label class="dp-palette-filter"><span>${esc(t("Afdeling"))}</span><select class="dp-select" data-dp="backlogDepartmentId" aria-label="${esc(t("Afdeling"))}"><option value="">${esc(t("Alle afdelingen"))}</option>${options}</select></label>`;
      let sources = []; try { sources = M().sourceTasks(appState()) || []; } catch (_) { /* The list remains empty for a project without source tasks. */ }
      const candidates = allItems.filter(item => matches(item, false, backlogDepartment, []) && item.status !== "gereed" && item.releaseStatus !== "released");
      const represented = new Set(allItems.map(a => JSON.stringify([a.projectId, a.ganttTaskId || a.id])));
      const unscheduled = sources.filter(src => !represented.has(JSON.stringify([src.projectId, src.ganttTaskId || src.id]))
        && deptMatch(src.departmentId, backlogDepartment) && (!view.projectId || src.projectId === view.projectId));
      const rows = candidates.map(item => ({ item, source: false })).concat(unscheduled.map(item => ({ item, source: true })));
      cards = rows.filter(({ item }) => `${item.title || item.name} ${projectName(item.projectId)}`.toLocaleLowerCase().includes(paletteQuery.toLocaleLowerCase())).map(({ item, source }) => {
        const payload = { kind: source ? "source" : "assignment", id: String(item.id), projectId: item.projectId, ganttTaskId: item.ganttTaskId || item.id };
        const crew = employeeIds(item).map(resourceName).join(", ");
        const split = canEdit(item) && !item.locked && item.hours > 0 ? `<button type="button" class="dp-link" data-action="split-work">${esc(t("Splitsen"))}</button>` : "";
        return pickCard(payload, `<strong><span data-resource-icon="task" aria-hidden="true"></span>${esc(item.title || item.name || t("Los werkpakket"))}</strong><small>${esc(projectName(item.projectId))}</small><small>${item.date ? esc(formatDate(item.date, { month: "short" })) + " · " : ""}${number(item.hours)} ${esc(t("mensuren"))}${item.carriedFromId ? " · " + esc(t("Deeltaak")) : ""}</small>${crew ? `<small>${esc(crew)}</small>` : ""}${split}`, "Inplannen", "", canEdit(item));
      }).join("");
    } else {
      cards = allResources.filter(r => r.active !== false && deptMatch(resourceDept(r)) && (view.panel === "people" ? isPerson(r) : !isPerson(r)) && (!view.resourceType || view.panel === "people" || resourceCategory(r) === view.resourceType) && `${r.name} ${typeLabel(resourceCategory(r))}`.toLocaleLowerCase().includes(paletteQuery.toLocaleLowerCase())).map(r => {
        let availability = ""; try { const av = M().availability?.(appState(), r, view.date); availability = av?.hours == null ? t("Rooster onbekend") : `${number(av.hours)} ${t("uur volgens rooster")}`; } catch (_) { availability = t("Beschikbaarheid controleren"); }
        const payload = { kind: "resource", id: String(r.id), type: resourceType(r) };
        return pickCard(payload, `<strong>${resourceIcon(r)}${esc(r.name || r.id)}</strong><small>${esc(typeLabel(resourceCategory(r)))} · ${esc(deptName(resourceDept(r)))}</small><small>${esc(r.planningMode === "pool" ? `${r.quantity ?? 0} ${r.unit || t("stuks")}` : availability)}</small>`, "Toewijzen aan geselecteerd werk", `<button type="button" class="dp-icon-btn" data-action="resource-details" data-value="${esc(r.id)}" aria-label="${esc(t("Eigenschappen"))}">⋯</button>`);
      }).join("");
    }
    if (view.panel === "people") {
      const teams = M().crews(appState()).filter(team =>
        team.name.toLocaleLowerCase().includes(paletteQuery.toLocaleLowerCase()) &&
        team.employeeIds.some(id => resourceById.get(id) && deptMatch(resourceDept(resourceById.get(id)))));
      cards = teams.map(team => {
        const payload = {kind:"crew",id:team.id};
        return pickCard(payload, `<strong><span data-resource-icon="team" aria-hidden="true"></span>${esc(team.name)}</strong><small>${esc(team.employeeIds.map(resourceName).join(", "))}</small>`, "Toewijzen aan geselecteerd werk");
      }).join("") + cards;
    }
    const instructions = !editable ? "Alleen lezen" : view.panel === "backlog"
      ? view.layout === "table" ? "Klik op + om werk in te plannen of op Splitsen om de uren te verdelen." : "Klik op + om werk in te plannen. In de weergave Mensen kun je het naar een medewerker slepen."
      : "Sleep op een werkpakket, of selecteer het werk en klik op +.";
    return `<aside class="dp-palette" aria-label="${esc(heading)}"><header><h3>${esc(heading)}</h3>${button("×", "close-panel", `aria-label="${esc(t("Sluiten"))}"`)}</header>${departmentPicker}<input type="search" class="dp-input" data-dp="paletteQuery" value="${esc(paletteQuery)}" placeholder="${esc(t("Zoeken…"))}" aria-label="${esc(t("Zoeken in keuzelijst"))}"><p class="dp-small">${esc(t(instructions))}</p><div class="dp-palette-list">${cards || `<p class="dp-small">${esc(t("Geen resultaten binnen deze selectie."))}</p>`}</div>${view.panel === "resources" ? button("Middelen beheren", "resource-manager") : ""}</aside>`;
  }
  let resourceLists;
  function showResourceLists() {
    resourceLists ||= document.createElement("cws-resource-lists");
    // Keep board colours inside the local shadow tree of the four source lists.
    const theme=document.getElementById("dpTheme");
    if (view.darkMode && theme && resourceLists.shadowRoot && !resourceLists.shadowRoot.getElementById("dpTheme"))
      resourceLists.shadowRoot.append(theme.cloneNode());
    resourceLists.toggleAttribute("data-dp-dark",view.darkMode);
    root().querySelector(".dp-lists-slot").append(resourceLists);
    const st=appState(),groups={
      people:{label:t("Mensen"),items:[]},resources:{label:t("Middelen"),items:[]},
      machines:{label:t("Machines"),items:[]},projects:{label:t("Projecten"),items:[]}
    };
    for(const r of allResources){
      if(r.active===false||!deptMatch(resourceDept(r)))continue;
      const key=isPerson(r)?"people":isMachine(r)?"machines":"resources", dept=deptName(resourceDept(r));
      const available=openingFor(r);
      const timed=!!(view.freeFrom||view.freeTo);
      if(view.freeOnly&&!(available.quantity>0))continue;
      const info=!available.known?t("Rooster onbekend"):available.free===null||timed?
        number(available.quantity)+" "+t("vrij"):number(available.free)+" "+t(r.planningMode==="pool"?"stukuren":"uur")+" "+t("vrij");
      groups[key].items.push({id:String(r.id),label:r.name||r.id,filter:dept,detail:dept+" · "+info});
    }
    for(const [id,p] of Object.entries(st.projects?.byId||{}))groups.projects.items.push({id,label:projectName(id),filter:t(p.status||""),detail:p.client||""});
    resourceLists.configure(groups,{
      layout:view.listLayout,chooseLists:t("Onderlijsten aanpassen"),resetLists:t("Standaardindeling"),
      onLayout(layout){view.listLayout=layout;personal?.schedule();},
      heading:t("Mensen, middelen, machines en projecten")+" · "+formatDate(view.date,{weekday:"short",year:"numeric"}),actionLabel:t("Acties"),all:t("Alle"),filter:t("Filter"),search:t("Zoeken"),writable:!!CP()?.canEdit?.(),
      actions(key,id){
        const project=key==="projects",person=key==="people";
        const dept=project?view.departmentId:resourceDept(resourceById.get(id))||view.departmentId;
        const actions=[{label:project?t("Project openen"):t("Stamgegevens"),run:()=>resourceLists.open(key,id)}];
        if(!project)actions.push({label:t("Beschikbaarheid / onderhoud"),run:()=>invoke("openAvailability",id)});
        actions.push({label:t("Toewijzingen tonen"),run:()=>setState({
          ...(view.layout==="heatmap"?{layout:"board"}:{}),collapsed:[],
          filtersOpen:true,resourceId:project?"":id,projectId:project?id:"",query:"",status:"all",resourceType:"",
          lens:project?"work":person?"people":"resources",groups:project?["project","phase","activity"]:[person?"people":"resources"]
        })});
        if(CP()?.canEdit?.()&&(!dept||canEdit({departmentId:dept})))actions.push({label:t("Inplannen"),run:()=>invoke("openAssignment",{
          date:view.date,departmentId:dept,projectId:project?id:view.projectId,resourceId:project?"":id
        })});
        return actions;
      },
      open(key,id){
        if(key==="projects"){
          api().setUi(ui=>{ui.selectedProjectId=id;ui.activeProjectId=id;ui.lastProjectId=id;ui.globalSearchTarget={module:"projecten",projectId:id,openedAt:new Date().toISOString(),expiresAt:new Date(Date.now()+120000).toISOString()};});
          return CP().route("projecten");
        }
        invoke(key==="people"?"openEmployee":"openResource",id);
      },
      drag(e,key,ids){
        e.dataTransfer.effectAllowed="copy";
        e.dataTransfer.setData("application/x-cws-dayplanning",JSON.stringify({kind:key==="projects"?"projects":"resources",ids}));
      }
    });
  }
  function timelinePane(pane, key) {
    const savedView = view, savedItems = lastItems, savedRows = lastRows;
    const paneItems = allItems.filter(item=>matchesPane(item,pane));
    try {
      view = cleanState({...view, layout:"board", lens:pane.lens, rowOrder:pane.rowOrder||[],
        departmentId:pane.departmentId === "__current__" ? view.departmentId : pane.departmentId,
        groups:pane.lens === "people" ? ["people"] : pane.lens === "resources" ? ["resources"] : ["project","phase","activity"]});
      lastItems = paneItems;
      const html = timeline();
      splitRows[key] = lastRows;
      return html;
    } finally { view = savedView; lastItems = savedItems; lastRows = savedRows; }
  }
  function r02Context() {
    return {state:appState(),view,range:lastRange,model:M(),capacityModel:W.CWS_CapacityModel||W.parent?.CWS_CapacityModel,
      signalsModel:W.CWS_ActivityDetailsModel,items:lastItems,allItems,resources:allResources,
      departments:api()?.departments?.list?.(appState())||[],resolveDepartment:deptId,selected:[...selected],getSelectedIds:()=>[...selected],canEdit,canArrange:!!CP()?.canEdit?.(),issues,
      getAvailableResourceIds:()=>allResources.filter(resource=>available(resource.id)).map(resource=>String(resource.id)),
      getPaneIds:pane=>new Set(lastItems.filter(item=>matchesPane(item,pane)).map(item=>String(item.id))),
      getItems,commit,notify,refresh:render,setState,saveOrder,timelinePane,today:today(),api:api(),company:W.CWSCompany||W.parent?.CWSCompany,
      openDetails:(id,options={})=>invoke("openDetails",id,{...options,readOnly:view.layout==="monitor"}),
      openHeatmap:({id,kind,start,end})=>setState({layout:"board",date:start,scale:start===end?"detail":"day",periodDays:start===end?0:dayDiff(end,start)+1,
        datedPeriod:"",departmentId:kind==="department"?id:view.departmentId,resourceId:kind==="department"?"":id,projectId:"",resourceType:"",query:"",status:"all",
        lens:kind==="department"?"work":kind,groups:kind==="department"?["project","phase","activity"]:[kind],collapsed:[]})};
  }
  function render() {
    if (!root() || !M() || !CP()) return;
    if (!view) view = initialState();
    if (document.activeElement?.matches?.("[data-work-edit]"))return;
    syncWorkColumns();
    if (dragging || pendingCommit || (dateDraft && dateDraft === document.activeElement)) return;
    // Let a mouse click following a date edit reach its original control before replacing the board.
    if (dateBlurPending && root().matches(":active")) { scheduleRender(); return; }
    dateBlurPending = false;
    // setUi notifies subscribers synchronously. An immediate render already includes that state.
    if (raf) { cancelAnimationFrame(raf); raf=0; }
    const axisScroll = W.CWSPlanboardAxes?.capture(root())||[];
    const currentScroll = root().querySelector("[data-dp-scroll]"), left = currentScroll?.scrollLeft || 0, top = currentScroll?.scrollTop || 0;
    const focus = document.activeElement?.dataset?.dp, focusR02 = document.activeElement?.dataset?.r02, focusR02Status = document.activeElement?.dataset?.r02Status, caret = document.activeElement?.selectionStart;
    const activeBooking=document.activeElement?.matches?.('.dp-block,[data-resize]')?document.activeElement.closest('.dp-block'):null,focusBooking=activeBooking?{id:activeBooking.dataset.assignmentId,row:activeBooking.dataset.rowKey,edge:document.activeElement.dataset.resize}:null;
    const periodAction = document.activeElement?.closest(".dp-toolbar") && document.activeElement.dataset.action;
    allResources = M().resources(appState()) || []; allItems = M().list(appState()) || [];
    hoursContext = M().calculationContext(appState(), allResources);
    openings.clear();
    resourceById = new Map(allResources.map(resource => [String(resource.id), resource])); phasesByTask = new Map(); sourceOrder = new Map(); issueCache = new Map();
    for (const [projectId, model] of Object.entries(appState().ganttV2?.byProject || {})) { const rows = model?.rows || [], byId = new Map(rows.map(row => [String(row.id), row])); for (const [index, row] of rows.entries()) { sourceOrder.set(`${projectId}/${row.id}`, index); const parent = byId.get(String(row.parentId || row.parent || "")); if (parent) phasesByTask.set(`${projectId}/${row.id}`, parent.name || parent.title); } }
    lastRange = range(); lastItems = allItems.filter(item => view.layout === "split" ? matchesSplit(item) : matches(item)).sort((a, b) => String(a.date).localeCompare(String(b.date)) || String(a.startTime).localeCompare(String(b.startTime)) || String(a.id).localeCompare(String(b.id)));
    workOrder(lastItems);
    const existing = new Set(allItems.map(a => String(a.id))); selected = new Set([...selected].filter(id => existing.has(id)));
    const dated = ["classic","calendar"].includes(view.layout), advanced = R02()?.advanced.has(view.layout), monitor = view.layout === "monitor";
    R02()?.beforeRender(root()); splitRows = Object.create(null);
    const workMode=["work-stock","work-sequence"].includes(view.layout);
    const content = workMode ? W.CWSPlanboardWork.render(view) : advanced ? R02().render(view.layout,r02Context()) : dated ? datedView() : view.layout === "table" ? tableView() : timeline();
    if(view.layout === "split") lastRows = Object.values(splitRows).flat();
    root().innerHTML = `<section class="dp-board ${workMode?"dp-work-mode":""} ${monitor?"dp-monitor-mode":""}" data-testid="dayplanning-board" data-dp-theme="${view.darkMode?"dark":"light"}" data-card-size="${view.cardSize}" data-card-colour="${view.cardColour}" data-ready="true" data-view="${esc(view.lens)}" data-time-axis="${view.timeAxis}" data-scale="${esc(view.scale)}" data-render="${++renderSerial}">${toolbar()}${monitor||workMode?"":metricBar()+groupingBar()}<div class="dp-selection-slot">${monitor?"":selectionBar()}</div><div class="dp-workspace ${view.panel&&!monitor ? "has-palette" : ""}" data-layout="${esc(view.layout)}"><main class="dp-main"><div class="${advanced?"dp-r02-content":dated?"dp-dated-content":"dp-desktop-content"}">${content}</div>${dated||advanced||workMode?"":mobileList()}</main>${monitor?"":palette()}${W.CWSPlanboardAxes?.targets(esc)||""}</div><div class="dp-lists-slot"></div><footer class="dp-footer"><span>${esc(t(CP()?.canEdit?.()&&!monitor ? "Sleep werk, mensen of middelen. Dubbelklik voor invoer; rechtermuisknop of ⋯ voor acties." : "Alleen lezen"))}</span><span>${esc(t("Wijzigingen blijven gekoppeld aan dezelfde projectactiviteit."))}</span></footer><div class="dp-drag-preview" role="status" aria-live="polite" hidden></div></section>`;
    W.CWSPlanboardPresentation?.apply(root(),view,lastRange);
    const scroll = root().querySelector("[data-dp-scroll]"); if (scroll) { scroll.scrollLeft = left; scroll.scrollTop = top; }
    W.CWSPlanboardAxes?.restore(root(),axisScroll);W.CWSPlanboardAxes?.bind(root());
    if (focus) { const element = root().querySelector(`[data-dp="${focus}"]`); if (element) { element.focus({ preventScroll: true }); if (typeof caret === "number") try { element.setSelectionRange(caret, caret); } catch (_) {} } }
    else if (focusR02 || focusR02Status) {
      const attribute=focusR02?"r02":"r02-status", value=focusR02||focusR02Status, element=root().querySelector(`[data-${attribute}="${CSS.escape(value)}"]`);
      if(element){element.focus({preventScroll:true});if(typeof caret==="number")try{element.setSelectionRange(caret,caret);}catch(_){}}
    }
    else if(focusBooking){const candidates=[...root().querySelectorAll('.dp-block')].filter(node=>node.dataset.assignmentId===focusBooking.id),node=candidates.find(node=>node.dataset.rowKey===focusBooking.row)||candidates[0];(focusBooking.edge?node?.querySelector('[data-resize="'+CSS.escape(focusBooking.edge)+'"]'):node)?.focus({preventScroll:true});}
    else if (periodAction) root().querySelector(`.dp-toolbar [data-action="${CSS.escape(periodAction)}"]`)?.focus({ preventScroll: true });
    if(!monitor&&!workMode) showResourceLists();
    bind();
    if(workMode)W.CWSPlanboardWork.bind(root());
    if(advanced) R02().bind(root(),r02Context());
  }

  function getIds(element) {
    if (!element) return [];
    try { return JSON.parse(element.dataset.assignmentIds || "[]").map(String); } catch (_) { return element.dataset.assignmentId ? [String(element.dataset.assignmentId)] : []; }
  }
  function getItems(ids) { const set = new Set(ids.map(String)); return M().list(appState()).filter(item => set.has(String(item.id))); }
  // Keep the selection for exports, but never drag or remove a filtered-out booking.
  function selectedOr(ids) {
    if (!ids.some(id => selected.has(id))) return ids;
    const visible = new Set(visibleSelectionRows().flatMap(getIds));
    return [...selected].filter(id => visible.has(id));
  }
  function updateSelectionDOM() {
    // Keep the actual block nodes and their position stable between the two
    // clicks of a native double-click. Selection never rebuilds the timeline.
    const slot = root()?.querySelector(".dp-selection-slot"); if (slot) slot.innerHTML = selectionBar();
    root()?.querySelectorAll("[data-assignment-ids]").forEach(element => {
      const ids = getIds(element), active = !!ids.length && ids.every(id => selected.has(id));
      element.classList.toggle("is-selected", active); if (element.matches(".dp-block,[role=button]")) element.setAttribute("aria-pressed", String(active));
      element.querySelectorAll("[data-select-id]").forEach(input => { input.checked = active; });
    });
    const all = root()?.querySelector('[data-action="select-all"]'); if (all) all.checked = !!lastItems.length && lastItems.every(item => selected.has(String(item.id)));
  }
  function visibleSelectionRows() {
    return [...root().querySelectorAll("[data-assignment-ids]")].filter(node => node.getClientRects().length);
  }
  function select(ids, event = {}, checked) {
    if (!ids.length) return;
    const first = ids[0];
    const clicked = event.target?.closest?.("[data-assignment-ids]");
    if (event.shiftKey && lastSelected && clicked) {
      const visible = visibleSelectionRows();
      let from = visible.indexOf(selectionAnchor);
      if (from < 0) from = visible.findIndex(node => getIds(node).includes(lastSelected));
      const to = visible.indexOf(clicked);
      const rangeIds = from >= 0 && to >= 0 ? visible.slice(Math.min(from, to), Math.max(from, to) + 1).flatMap(getIds) : ids;
      if (!event.ctrlKey && !event.metaKey) selected.clear();
      for (const id of rangeIds) selected.add(id);
    } else if (checked != null || event.ctrlKey || event.metaKey) {
      const remove = checked === false || checked == null && ids.every(id => selected.has(id));
      for (const id of ids) remove ? selected.delete(id) : selected.add(id);
    } else selected = new Set(ids);
    if (!event.shiftKey || !lastSelected) { lastSelected = first; selectionAnchor = clicked; }
    updateSelectionDOM();
  }
  function closeContext() { contextNode?.remove(); contextNode = null; }
  function showContext(element, x, y, trigger = element) {
    closeContext();
    const info=orderInfo(element);
    const ids = selectedOr(getIds(element)), items = getItems(ids), editable = items.length && items.every(canEdit);
    if(!info&&!ids.length)return;
    if(ids.length){selected = new Set(ids); updateSelectionDOM();}
    contextNode = document.createElement("div"); contextNode.className = "dp-context-menu"; contextNode.setAttribute("role", "menu");
    const canSplit = items.length === 1 && editable && !items[0].locked && items[0].hours > 0 && items[0].releaseStatus !== "released" && items[0].status !== "gereed";
    const actions = [["details", "Details / benodigdheden"], ...(ids.length === 1 ? [["edit", "Bewerken"]] : []), ...(canSplit ? [["split", "Splitsen"]] : []), ["move", "Selectie verplaatsen"], ["people", "Mensen toevoegen"], ["resources", "Middelen toevoegen"], ["share", "Delen / uitnodigen"], ["release", "Vrijgeven"], ["return-work", "Terug naar werkvoorraad"], ["remove", "Uit dagplanning halen"]];
    const bookingActions=ids.length?actions.filter(([key])=>key==="share"?editable&&dialogs()?.canShare?.(items):editable||key==="details"):[];
    const menuActions=bookingActions.slice();
    menuActions.splice(editable?menuActions.length-1:menuActions.length,0,...orderActions(info));
    const heading=ids.length?bookingCount(ids.length):t(info?.horizontal?"Kolomvolgorde veranderen":"Rijvolgorde veranderen");
    contextNode.innerHTML = `<strong>${esc(heading)}</strong>` + menuActions.map(([key,label,disabled])=>
      `<button type="button" role="menuitem" data-context-action="${key}" ${disabled?"disabled":""}>${esc(t(label))}</button>`).join("");
    document.body.append(contextNode);
    contextNode.style.left = `${Math.max(4, Math.min(x, W.innerWidth - contextNode.offsetWidth - 8))}px`;
    contextNode.style.top = `${Math.max(4, Math.min(y, W.innerHeight - contextNode.offsetHeight - 8))}px`;
    contextNode.onkeydown = event => {
      if (event.key === "Escape" || event.key === "Tab") {
        if (event.key === "Escape") event.preventDefault();
        event.stopPropagation(); closeContext(); trigger?.focus({ preventScroll: true }); return;
      }
      const buttons = [...contextNode.querySelectorAll("button:not(:disabled)")], at = buttons.indexOf(document.activeElement);
      const positions = { ArrowDown: (at + 1) % buttons.length, ArrowUp: (at + buttons.length - 1) % buttons.length, Home: 0, End: buttons.length - 1 };
      if (Object.hasOwn(positions, event.key)) { event.preventDefault(); buttons[positions[event.key]].focus(); }
    };
    contextNode.onclick = async event => {
      const action = event.target.closest("[data-context-action]")?.dataset.contextAction; if (!action) return;
      closeContext();
      if(action.startsWith("order-")||action.startsWith("line-"))return orderAction(info,action);
      selected = new Set(ids);
      if (action === "details") return invoke("openDetails", ids[0]);
      if (action === "edit") return invoke("openAssignment", { assignmentId: ids[0] });
      if (action === "split") return invoke("openSplit", items[0]);
      if (action === "move") return invoke("openBatch", ids);
      if (action === "people" || action === "resources") return setState({ panel: action });
      if (action === "share") return invoke("openShare", ids);
      if (action === "release") return commit(items.map(item => ({ ...item, releaseStatus: "released" })), "dayplanning_release", t("Werkpakketten vrijgegeven"));
      if (action === "return-work") return returnToBacklog(ids);
      if (action === "remove") return removeAssignments(ids);
    };
    contextNode.querySelector("button:not(:disabled)")?.focus();
  }
  async function commit(items, reason = "dayplanning_board_updated", message = t("Planning gewijzigd"), removeIds = []) {
    if (pendingCommit || !items.length && !removeIds.length) return false;
    const existing = M().list(appState());
    if (items.some(item => !canEdit(item)) || removeIds.some(id => !canEdit(existing.find(a => a.id === id)))) { notify(t("Je hebt geen bewerkrechten voor deze afdeling."), true); return false; }
    const check = M().validate(appState(), items, { replacingIds: items.map(a => a.id), removeIds });
    if (!check.ok) { notify(check.errors.map(e => t(e.message)).join(" · "), true); return false; }
    pendingCommit = true;
    let finish,confirmed=false;const completion=commitFinished=new Promise(resolve=>finish=resolve);
    root()?.querySelector('.dp-board')?.setAttribute('aria-busy','true');
    try {
      if (typeof dialogs()?.saveItems === "function") await dialogs().saveItems(items, { reason, removeIds });
      else {
        const result = api().mutate(reason, { assignmentIds: items.map(a => a.id), removeIds }, draft => {
          const applied = M().applyToDraft(draft, items, { replacingIds: items.map(a => a.id), removeIds });
          if (!applied.ok) throw new Error(applied.errors.map(e => e.message).join(" · "));
          return draft;
        });
        if (result?.ok === false) throw new Error(result.error || t("Opslaan is niet gelukt."));
        const saved = await api().persistNow?.(reason);
        if (saved === false || api().hasPendingChanges?.()) throw new Error(t("De wijziging is lokaal bewaard, maar nog niet gedeeld opgeslagen."));
      }
      selected = new Set(check.items.map(item => String(item.id))); pendingCommit = false; confirmed=true; render();
      notify(`${message}${check.warnings.length ? ` · ${check.warnings.map(e => t(e.message)).join(" · ")}` : ""}`);
      return true;
    } catch (error) { pendingCommit = false; render(); notify(error.message || t("Opslaan is niet gelukt."), true); return false; }
    finally{finish(confirmed);if(commitFinished===completion)commitFinished=null;}
  }
  function keyboardContext(){const identity=W.parent?.CWSCompany?.get?.();return JSON.stringify([identity?.companyId,identity?.email,view.date,view.layout,view.lens,view.scale,view.departmentId,view.projectId,view.resourceId,view.query,view.timeAxis]);}
  function queueKeyboardMove(ids,delta,edge,dated){
    if(keyboardWaiting>=20)return;
    const context=keyboardContext();keyboardWaiting++;
    keyboardQueue=keyboardQueue.then(async previous=>{
      if(!previous)return false;
      if(commitFinished&&!await commitFinished)return false;
      if(!initialized||keyboardContext()!==context||document.querySelector('dialog[open]'))return false;
      const items=getItems(ids);if(items.length!==ids.length)return false;
      if(api()?.hasPendingChanges?.()){notify(t('Sla de bestaande wijzigingen eerst centraal op.'),true);return false;}
      if(view.scale==='detail'&&!dated)return commit(items.map(item=>changeClock(item,delta*15,edge)),edge?'dayplanning_resize':'dayplanning_move',t('Tijd aangepast'));
      if(edge){const drag={items,ids,resize:edge},proposed=resizeCalendar(drag,delta);if(drag.invalidRange){notify(t('De einddatum moet op of na de begindatum liggen.'),true);return false;}return commit(proposed,'dayplanning_resize',t('Tijd aangepast'),drag.removeIds);}
      return commit(items.map(item=>M().shift(item,{days:delta})),'dayplanning_move',t('Werk verplaatst'));
    }).catch(error=>{notify(error.message||t('Opslaan is niet gelukt.'),true);return false;}).finally(()=>{keyboardWaiting--;if(!keyboardWaiting)keyboardQueue=Promise.resolve(true);});
    return keyboardQueue;
  }
  function returnToBacklog(ids){
    const rows=getItems(ids);
    if(!rows.length||rows.length!==ids.length||rows.some(item=>!canEdit(item)||item.locked||item.actualHours>0||item.releaseStatus==="released"||["bezig","gereed"].includes(item.status))){
      return notify(t("Ontgrendel het werk eerst. Begonnen, vrijgegeven en geboekt werk blijft behouden."),true);
    }
    const snapshot=JSON.stringify(rows), content=document.createElement("p");
    content.textContent=bookingCount(rows.length)+" · "+t("Verwijder tijden, mensen en middelen. Datum, benodigde uren, voorwaarden en de koppeling met het hoofdplan blijven behouden.");
    W.UI.openModal({title:t("Terug naar werkvoorraad"),contentEl:content,actions:[
      {label:t("Annuleren"),onClick:({close})=>close()},
      {label:t("Terugzetten"),className:"btn primary",onClick:async({close})=>{
        if(snapshot!==JSON.stringify(getItems(ids))){close();notify(t("Het werkpakket is intussen gewijzigd. Probeer opnieuw."),true);return;}
        const changes=rows.map(item=>({...item,startTime:"",endTime:"",employeeIds:[],resourceBookings:[],equipmentIds:[],vehicleIds:[],toolIds:[],workspaceIds:[],status:"gepland",releaseStatus:"concept"}));
        if(await commit(changes,"dayplanning_backlog",t("Terug naar werkvoorraad"))){
          close();paletteQueries.backlog="";
          setState({panel:"backlog",backlogDepartmentId:view.departmentId,resourceId:"",resourceType:"",status:"all",query:""});
        }
      }}
    ]});
  }
  function removeAssignments(ids) {
    const items = getItems(ids);
    if (!items.length || items.length !== ids.length || !items.every(canEdit)) return;
    if (items.some(item=>item.locked)) return notify(t("Ontgrendel dit werkpakket voordat je het verwijdert."),true);
    const snapshot = JSON.stringify(items);
    const fromSources = items.some(a => a.sourceAssignmentId || ["gantt", "ganttV2"].includes(a.source));
    if (fromSources) return returnToBacklog(ids);
    const content = document.createElement("p"); content.textContent = t("Deze dagboekingen en hun inzet worden verwijderd. De projectactiviteiten blijven behouden.");
    W.UI.openModal({title:t("Uit dagplanning halen"),contentEl:content,actions:[{ label: t("Annuleren"), onClick: ({ close }) => close() }, { label: t("Verwijderen"), className: "btn danger", onClick: async ({ close }) => {
      if (snapshot !== JSON.stringify(getItems(ids))) { close(); return notify(t("Het werkpakket is intussen gewijzigd. Probeer opnieuw."), true); }
      if (await commit([], "dayplanning_removed", t("Dagboekingen verwijderd"), ids)) close();
    } }]});
  }
  function choosePeriod() {
    const form=document.createElement("div");
    form.className="dp-form-grid";
    form.innerHTML='<label>'+esc(t("Begindatum"))+'<input class="dp-input" type="date" name="rangeStart" required></label><label>'+esc(t("Einddatum"))+'<input class="dp-input" type="date" name="rangeEnd" required></label><label><input type="checkbox" name="rangeWeekend"> '+esc(t("Weekend"))+'</label><p role="alert"></p>';
    const [start,end,weekend]=form.querySelectorAll("input");
    start.value=lastRange.start;end.value=lastRange.end;weekend.checked=showWeekends();
    W.UI.openModal({title:t("Vrije periode"),contentEl:form,actions:[
      {label:t("Annuleren"),onClick:({close})=>close()},
      {label:t("Toepassen"),className:"btn primary",onClick:({close})=>{
        const length=dayDiff(end.value,start.value)+1;
        if(!M().validDate(start.value)||!M().validDate(end.value)||length<1||length>1100){
          form.querySelector("p").textContent=t("Kies een geldige periode van maximaal 1.100 dagen.");return;
        }
        close();setState({date:start.value,periodDays:length,scale:"day",datedPeriod:"",weekend:weekend.checked});
      }}
    ]});
  }
  function navigateDate(direction) {
    if(view.periodDays)return setState({date:addDays(view.date,direction*view.periodDays)});
    if(view.layout==="classic"&&view.datedPeriod==="week")return setState({date:addDays(view.date,direction*7)});
    if(view.layout==="calendar"&&view.datedPeriod==="month"){const next=asDate(view.date.slice(0,7)+"-01");next.setUTCMonth(next.getUTCMonth()+direction);return setState({date:iso(next)});}
    if (view.scale === "month") { const d = asDate(view.date); d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() + direction * 12); return setState({ date: iso(d) }); }
    setState({ date: addDays(view.date, direction * ({ detail: 1, day: 28, week: 112 }[view.scale] || 1)) });
  }
  function exportCSV() {
    const separator = ";", safe = value => { let text = String(value ?? ""); if (/^[=+@\-\t\r]/.test(text)) text = "'" + text; return `"${text.replace(/"/g, '""')}"`; };
    // The monitor has no selection and may show fresher data than the editor.
    const snapshot = R02()?.monitorSnapshot?.(view);
    const items = snapshot?.items || (selected.size ? lastItems.filter(item => selected.has(String(item.id))) : lastItems);
    const data = [view.columns.map(key => columnLabel(key)), ...items.map(item => view.columns.map(key => columnValue(item, key, snapshot)))].map(row => row.map(safe).join(separator)).join("\r\n");
    const blob = new Blob(["\ufeff", data], { type: "text/csv;charset=utf-8" }), url = URL.createObjectURL(blob);
    // WebKit can treat a blob download in a frame as a frame navigation.
    // Use the owning application document, keeping its frame policy intact.
    let host = document;
    try {
      if (W.parent !== W && W.parent.document.getElementById("appFrame")?.contentWindow === W) host = W.parent.document;
    } catch { /* A standalone embed can download only from its own document. */ }
    const link = host.createElement("a");
    link.href = url; link.download = `CWS_Dagplanning_${lastRange.start}_${lastRange.end}.csv`; link.click(); setTimeout(() => URL.revokeObjectURL(url), 3000);
  }
  const periodLabels={fixed:"Vaste datum",today:"Vandaag als anker","this-week":"Deze week","next-two-weeks":"Komende twee weken","this-month":"Deze maand"};
  const periodSelect=period=>'<select class="dp-select" data-view-period aria-label="'+esc(t("Periode bewaren"))+'">'+Object.entries(periodLabels).map(([key,label])=>'<option value="'+key+'" '+(key===period?'selected':'')+'>'+esc(t(label))+'</option>').join('')+'</select>';
  async function storePresets(next){
    const saved=Views().records(next),key=presetStorageKey();let local=false;
    if(!fitsPersonalLayout({savedViews:saved}))throw Error(t("De weergave kan niet in deze browser worden opgeslagen."));
    try{if(key){W.localStorage.setItem(key,JSON.stringify(saved));local=true;}}catch{}
    if(!local&&!personal)throw Error(t("De weergave kan niet in deze browser worden opgeslagen."));
    view.savedViews=saved;if(!saved.some(preset=>preset.id===view.activePresetId))view.activePresetId='';
    if(personal&&!await personal.saveNow())throw Error(t("De persoonlijke weergave kon niet worden gesynchroniseerd."));
    render();
  }
  function savePreset() {
    const input=document.createElement('input');input.className='dp-input';input.placeholder=t('Naam van deze weergave');input.maxLength=100;input.setAttribute('aria-label',t('Naam van deze weergave'));
    const active=view.savedViews.find(preset=>preset.id===view.activePresetId),body=document.createElement('div');input.value=active?.name||'';
    body.className='dp-preset-form';body.innerHTML='<label>'+esc(t('Periode bewaren'))+periodSelect(active?.period||'fixed')+'</label><p>'+esc(t('Een relatieve periode beweegt mee wanneer je de weergave later opent. Een vaste datum blijft gelijk.'))+'</p><p>'+esc(t('Een bestaande naam wordt bijgewerkt. Alleen je persoonlijke weergave verandert.'))+'</p><p data-view-error role="alert"></p>';body.prepend(input);
    W.UI.openModal({title:t('Weergave opslaan'),contentEl:body,actions:[{label:t('Annuleren'),onClick:({close})=>close()},{label:t('Opslaan'),className:'btn primary',onClick:async({close})=>{
      const name=input.value.trim();if(!name){input.focus();return;}const previous=view.savedViews.find(preset=>preset.name===name),saved=view.savedViews.filter(preset=>preset.name!==name);
      if(!previous&&saved.length>=30){body.querySelector('[data-view-error]').textContent=t('Bewaar maximaal dertig persoonlijke weergaven.');return;}
      saved.push({id:previous?.id||uid(),name,state:Views().snapshot(view),period:body.querySelector('[data-view-period]').value});
      try{await storePresets(saved);close();}catch(error){body.querySelector('[data-view-error]').textContent=error.message;}
    }}]});input.focus();
  }
  function managePresets(){
    let drafts=Views().records(view.savedViews);const body=document.createElement('div');body.className='dp-preset-manager';
    const collect=()=>drafts.map(preset=>{const row=[...body.querySelectorAll('[data-view-id]')].find(row=>row.dataset.viewId===preset.id);return {...preset,name:row.querySelector('[data-view-name]').value.trim(),period:row.querySelector('[data-view-period]').value};});
    const draw=()=>{body.innerHTML='<p>'+esc(t('Hernoem, pas aan of verwijder je eigen weergaven. Wijzigingen worden pas met Opslaan bewaard.'))+'</p>'+drafts.map(preset=>'<section data-view-id="'+esc(preset.id)+'"><label>'+esc(t('Naam van deze weergave'))+'<input class="dp-input" data-view-name maxlength="100" value="'+esc(preset.name)+'"></label><label>'+esc(t('Periode bewaren'))+periodSelect(preset.period)+'</label><button type="button" class="dp-btn" data-view-current>'+esc(t('Huidige weergave overnemen'))+'</button><button type="button" class="dp-btn" data-view-remove>'+esc(t('Verwijderen'))+'</button></section>').join('')+'<p data-view-error role="alert"></p>';};
    draw();body.onclick=event=>{const row=event.target.closest('[data-view-id]');if(!row)return;if(event.target.closest('[data-view-remove]')){drafts=collect().filter(preset=>preset.id!==row.dataset.viewId);draw();}else if(event.target.closest('[data-view-current]')){drafts=collect().map(preset=>preset.id===row.dataset.viewId?{...preset,state:Views().snapshot(view)}:preset);event.target.textContent=t('Huidige weergave klaargezet');}};
    W.UI.openModal({title:t('Weergaven beheren'),contentEl:body,actions:[{label:t('Annuleren'),onClick:({close})=>close()},{label:t('Opslaan'),className:'btn primary',onClick:async({close})=>{try{const next=collect();if(next.some(preset=>!preset.name)||new Set(next.map(preset=>preset.name)).size!==next.length)throw Error(t('Gebruik een unieke naam voor elke weergave.'));await storePresets(next);close();}catch(error){body.querySelector('[data-view-error]').textContent=error.message;}}}]});
  }
  function bind() {
    const el = root();
    const dateInput = el.querySelector('[data-dp="date"]');
    let editingSegment = false;
    function finishDateEdit() {
      dateDraft = null;
      editingSegment = false;
      if (!M().validDate(dateInput.value)) { dateInput.value = view.date; return; }
      if (dateInput.value !== view.date) {
        view.date = dateInput.value;
        saveView();
      }
      scheduleRender();
    }
    dateInput.onkeydown = event => {
      if (dateDraft && ["Enter", "Escape"].includes(event.key)) {
        event.preventDefault();
        event.stopPropagation();
        if (event.key === "Escape") dateInput.value = view.date;
        finishDateEdit();
        return;
      }
      editingSegment = !event.altKey && /^(?:\d|Backspace|Delete|ArrowUp|ArrowDown)$/.test(event.key);
      if (editingSegment || ["ArrowLeft","ArrowRight"].includes(event.key)) dateDraft = dateInput;
    };
    dateInput.onkeyup = () => { editingSegment = false; };
    dateInput.onblur = () => {
      if (dateDraft === dateInput) { dateBlurPending = true; finishDateEdit(); }
    };
    el.onclick = event => {
      if (suppressClick && event.detail) { event.preventDefault(); return; }
      if (event.detail && clicksSinceDrag < 2) clicksSinceDrag++;
      const target = event.target, lens = target.closest("button[data-lens]"), scale = target.closest("button[data-scale]"), department = target.closest("button[data-department]");
      if (lens) return setState({ lens: lens.dataset.lens, groups: lens.dataset.lens === "people" ? ["people"] : lens.dataset.lens === "resources" ? ["resources"] : ["project", "phase", "activity"], resourceType: "", resourceId: "", collapsed: [] });
      if (scale) return setState({ scale: scale.dataset.scale,datedPeriod:"",periodDays:0 });
      if (department) return setState({ departmentId: department.dataset.department, resourceId: "", collapsed: [] });
      const actionNode = target.closest("[data-action]"), action = actionNode?.dataset.action, block = target.closest("[data-assignment-id]");
      if (actionNode?.disabled) return;
      if(action&&W.CWSPlanboardPresentation?.action(action))return;
      if (target.closest("[data-sort-handle],.dp-row-grip"))return openOrderMenu(target.closest("[data-order-row],[data-row-drag]"));
      if (target.closest(".dp-grip") && target.closest("[data-column]"))return openOrderMenu(target.closest("[data-column]"));
      if (action === "more-r05") {
        moreOpen=!moreOpen;
        actionNode.closest(".dp-header").classList.toggle("more-open",moreOpen);
        actionNode.setAttribute("aria-expanded",String(moreOpen));
        return;
      }
      if (action === "dark-mode") {
        setState({darkMode:!view.darkMode});
        root().querySelector('[data-action="dark-mode"]')?.focus({preventScroll:true});
        return;
      }
      if (action === "capacity") return CP().route("capaciteit");
      if (action === "share-board") return W.CWSPlanboardSourceSharing.open();
      if (action === "my-planning") return CP().route("mijnwerk");
      if (action === "manage-views") return managePresets();
      if (action === "swap-axis") return setState({timeAxis:view.timeAxis==="left"?"top":"left",mobilePresentation:"planning"});
      if (action === "weekend") return setState({weekend:!showWeekends()});
      if (action === "custom-range") return choosePeriod();
      if(action==="copy-week"&&view.layout==="classic"&&view.datedPeriod==="week")return invoke("openSeries",lastItems.map(a=>String(a.id)),false,1);
      if(action==="view-fullscreen"){
        const op=document.fullscreenElement?document.exitFullscreen():root().requestFullscreen();
        return op.catch(()=>notify(t("Volledig scherm is niet beschikbaar."),true));
      }
      if(action==="manual-save")return window.parent.document.getElementById("globalSave")?.click();
      if (action === "today") return setState({ date: today() });
      if (action === "prev" || action === "next") {
        // WebKit does not focus a button when the user clicks it.
        actionNode.focus({ preventScroll: true });
        return navigateDate(action === "prev" ? -1 : 1);
      }
      if (action === "undo" || action === "redo") { api()?.[action]?.(); return render(); }
      if (action === "add-assignment" || action === "add-day") return invoke("openAssignment", { date: actionNode.closest("[data-board-day]")?.dataset.boardDay || view.date, departmentId: view.departmentId, projectId: view.projectId, resourceId: actionNode.dataset.defaultResource || view.resourceId });
      if (action === "add-person") return invoke("openEmployee", { departmentId: view.departmentId });
      if (action === "add-resource") return invoke("openResource", { departmentId: view.departmentId });
      if (action === "staff-requests") return invoke("openStaffRequests");
      if (action === "employee-manager" || action === "resource-manager") return invoke("openResourceManager", { type: action === "employee-manager" ? "employee" : "", departmentId: view.departmentId });
      if (action === "resource-details") { const resource = allResources.find(r => String(r.id) === actionNode.dataset.value); return invoke(isPerson(resource) ? "openEmployee" : "openResource", actionNode.dataset.value); }
      if (action === "classic-line") return editClassicLine(actionNode.closest("[data-board-day]")?.dataset.boardDay,actionNode.dataset.id);
      if (action === "columns"&&["work-stock","work-sequence"].includes(view.layout))return W.CWSPlanboardWork.openColumns();
      if (action === "columns") return invoke("openColumns");
      if (action === "filters") return setState({ filtersOpen: !view.filtersOpen });
      if (action === "clear-availability") return setState({freeOnly:false});
      if (action === "clear-filters") return setState({freeOnly:false,freeFrom:"",freeTo:"",projectId: "", resourceType: "", resourceId: "", query: "", status: "all" });
      if (action === "toggle-layout") return setState({ layout: view.layout === "board" ? "table" : "board" });
      if (action === "company-boards") return W.CWSBoardGrid?.open();
      if (action === "reload-personal") return personal?.load(true);
      if (action === "save-view") return savePreset();
      if(action==="print"&&["work-stock","work-sequence"].includes(view.layout))return W.CWSPlanboardWork.print();
      if(action==="export-csv"&&["work-stock","work-sequence"].includes(view.layout))return W.CWSPlanboardWork.exportCsv();
      if (action === "print" || action === "print-selection") return R02()?.advanced.has(view.layout) ? R02().print(r02Context(),action === "print-selection" ? [...selected] : null) : invoke("print", action === "print-selection" ? [...selected] : null);
      if (action === "export-csv") return exportCSV();
      if (action === "backlog" || action === "people-picker" || action === "resources-picker") { const panel = { backlog: "backlog", "people-picker": "people", "resources-picker": "resources" }[action]; return setState({ panel: view.panel === panel ? "" : panel }); }
      if (action === "close-panel") return setState({ panel: "" });
      if (action === "clear-selection") { selected.clear(); lastSelected = ""; selectionAnchor = null; return updateSelectionDOM(); }
      if(action==="repeat-series"||action==="sequence")return invoke("openSeries",[...selected],action==="sequence");
      if (action === "simulate-move") return invoke("openMoveScenario", [...selected]);
      if (action === "batch") return invoke("openBatch", [...selected]);
      if (action === "share") return invoke("openShare", [...selected]);
      if (action === "collapse") { const key = actionNode.dataset.value; return setState({ collapsed: view.collapsed.includes(key) ? view.collapsed.filter(x => x !== key) : view.collapsed.concat(key) }); }
      if (action === "remove-group") return setState({ groups: view.groups.filter(key => key !== actionNode.dataset.value) });
      if (action === "open-date") return setState({ date: actionNode.dataset.date, scale: "detail" });
      if (action === "split-work") {
        const payload = JSON.parse(actionNode.closest("[data-payload]").dataset.payload);
        const item = backlogItem(payload);
        if (item) return invoke("openSplit", item);
      }
      if (action === "pick-assign") { const payload = JSON.parse(target.closest("[data-payload]").dataset.payload); return applyPayload(payload); }
      if (action === "details" && block && (event.ctrlKey || event.metaKey || event.shiftKey)) return select(getIds(block), event);
      if (action === "details" || action === "edit-assignment") return invoke(action === "details" ? "openDetails" : "openAssignment", action === "details" ? getIds(block)[0] : { assignmentId: getIds(block)[0] });
      if (action === "block-menu") return showContext(block, event.clientX || actionNode.getBoundingClientRect().left, event.clientY || actionNode.getBoundingClientRect().bottom, actionNode);
      const checkbox = target.closest("[data-select-id]");
      if (checkbox) return select(block ? getIds(block) : [checkbox.dataset.selectId], event, checkbox.checked);
      if (action === "select-all" || target.closest("[data-resize]")) return;
      if (block){if(block.classList.contains('dp-block')&&event.pointerType==='touch'&&!event.ctrlKey&&!event.shiftKey)return invoke('openDetails',getIds(block)[0]);return select(getIds(block), event);}
    };
    el.onchange = event => {
      const target = event.target;
      if (target.dataset.action === "select-all") { selected = target.checked ? new Set(lastItems.map(a => String(a.id))) : new Set(); return updateSelectionDOM(); }
      const field = target.dataset.dp; if (!field || ["query", "paletteQuery"].includes(field)) return;
      if(field==="freeOnly")return setState({freeOnly:target.checked});
      if(field==="freeFrom"||field==="freeTo"){
        setState({[field]:target.value});
        if((view.freeFrom||view.freeTo)&&!(view.freeFrom&&view.freeTo&&view.freeFrom<view.freeTo))notify(t("Kies een begin- en eindtijd op dezelfde dag."),true);
        return;
      }
      if (["cardSize","cardDetail","cardColour","zoom"].includes(field)) return setState({[field]:target.value});
      if (field === "layout") return setState({layout:target.value,datedPeriod:({classic:"week",calendar:"month"})[target.value]||""});
      if (field === "date") {
        // A text fallback emits change just before blur. Let blur commit it
        // without replacing the input while Tab is transferring focus.
        if (target.type === "text" && dateDraft === target) return;
        // Native segmented date controls emit change after each digit, even for "0002".
        if (!editingSegment) {
          dateDraft = null;
          if (M().validDate(target.value)) return setState({ date: target.value });
          target.value = view.date;
        }
        return;
      }
      if (field === "addGroup" && target.value) return setState({ groups: view.groups.concat(target.value) });
      if (field === "preset") {
        if(target.value.startsWith('start:')){const choice=Views().template(target.value.slice(6),{today:today(),departments:api()?.departments?.list?.(appState())||appState().settings?.tables?.departments||[]});setState(choice.patch);if(choice.missingDepartment)notify(t('Er is geen unieke passende afdeling ingericht. Deze indeling toont het toegestane werk zonder afdelingsfilter.'));return;}
        const preset=view.savedViews[Number(target.value)];
        if(target.value!=="" && preset){
          const resolved=Views().resolve(preset,today()),patch={...resolved,orders:{...view.orders,...resolved.orders},classicLines:view.classicLines,savedViews:view.savedViews};
          if(fitsPersonalLayout(patch))setState(patch);
        }
        return;
      }
      if (["projectId", "resourceType", "resourceId", "status", "backlogDepartmentId"].includes(field)) return setState({ [field]: target.value, ...(field === "resourceType" ? { resourceId: "" } : {}) });
    };
    el.oninput = event => {
      const field = event.target.dataset.dp;
      // WebKit can deliver a completed date via input without a change event.
      // Keep keyboard segments in draft until Enter or blur commits the edit.
      if (event.target === dateInput && !editingSegment && !dateDraft &&
          dateInput.value !== view.date && M().validDate(dateInput.value)) {
        return finishDateEdit();
      }
      if (field === "query") { view.query = event.target.value; saveView(); render(); }
      if (field === "paletteQuery") { paletteQueries[view.panel] = event.target.value; render(); }
    };
    el.ondblclick = event => {
      const resize=event.target.closest("[data-column-resize]");
      if(resize)return fitColumn(resize.dataset.columnResize);
      if (suppressClick || clicksSinceDrag < 2 || event.target.closest("button,input,select,[data-resize]")) return;
      const free=event.target.closest("[data-free-cell]");
      if(free)return editClassicCell(free);
      const block = event.target.closest("[data-assignment-id]");
      if (block) return invoke("openAssignment", { assignmentId: getIds(block)[0] });
      const resourceRow = event.target.closest(".dp-row-label")?.closest("[data-resource-id]");
      if (resourceRow?.dataset.resourceId) { const resource = allResources.find(r => String(r.id) === resourceRow.dataset.resourceId); return invoke(isPerson(resource) ? "openEmployee" : "openResource", resourceRow.dataset.resourceId); }
      const day = event.target.closest("[data-board-day]");
      if (day && CP()?.canEdit?.() && !event.target.closest("[data-classic-line],thead")) {
        return invoke("openAssignment", {date:day.dataset.boardDay,departmentId:view.departmentId,projectId:view.projectId,resourceId:view.resourceId});
      }
      const track = event.target.closest(".dp-track"); if (!track) return;
      const at = pointOnTrack(track, event.clientX, event.clientY);
      if (view.scale !== "detail") return setState({ date: at.date, scale: "detail" });
      if (!CP()?.canEdit?.()) return;
      invoke("openAssignment", { ...rowDefaults(track,at), date: at.date, startTime: time(at.minute), endTime: time(Math.min(1440, at.minute + 60)), resourceId: track.dataset.resourceId });
    };
    el.oncontextmenu = event => {
      if(view.layout==="monitor")return;
      const node=event.target.closest("[data-assignment-id],[data-classic-line],[data-column],[data-group],[data-weekday],[data-row-drag],.dp-row-label,.dp-group-row");
      if(node&&(node.dataset.assignmentId||CP()?.canEdit?.())){event.preventDefault();showContext(node,event.clientX,event.clientY);}
    };
    el.onkeydown = keyboard;
    el.onpointerdown = pointerDown;
    el.ondragstart = nativeDragStart;
    el.ondragover = nativeDragOver;
    el.ondrop = nativeDrop;
    el.ondragend = () => {dragOrder=null; draggedCrew = null; document.querySelectorAll(".dp-drop-target").forEach(n => n.classList.remove("dp-drop-target")); };
  }
  function keyboard(event) {
    const target = event.target;
    if (event.key === "Escape") { if (dragging) cancelDrag(); closeContext(); return; }
    if (view.layout === "monitor") return;
    if (target.matches("input,textarea,select")) return;
    if((event.altKey || event.key==="ContextMenu" || event.shiftKey&&event.key==="F10")&&(!target.closest('[data-assignment-id]')||event.altKey&&event.shiftKey)){
      const info=orderInfo(target);
      if(info){
        const arrows=info.horizontal?["ArrowLeft","ArrowRight"]:["ArrowUp","ArrowDown"];
        if(event.altKey&&arrows.includes(event.key)&&!target.closest(".dp-block")){
          event.preventDefault();
          return orderAction(info,event.key===arrows[0]?"order-prev":"order-next");
        }
        if(event.key==="ContextMenu"||event.shiftKey&&event.key==="F10"){
          event.preventDefault();return openOrderMenu(target.closest("[data-assignment-id]")||target);
        }
      }
    }
    const freeRow=target.closest("[data-classic-line]");
    if(freeRow&&target===freeRow&&CP()?.canEdit?.()){
      if(event.key==="F2"||event.key==="Enter"||(!event.ctrlKey&&!event.metaKey&&!event.altKey&&event.key.length===1)){
        event.preventDefault();return editClassicCell(freeRow.querySelector("[data-free-cell]"),event.key.length===1?event.key:undefined);
      }
      if(event.key==="Delete"){event.preventDefault();return deleteClassicLine(freeRow.dataset.classicLine);}
    }
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "a") { event.preventDefault(); selected = new Set(visibleSelectionRows().flatMap(getIds)); return updateSelectionDOM(); }
    if ((event.ctrlKey || event.metaKey) && ["y","z"].includes(event.key.toLowerCase())) {
      event.preventDefault(); if (!CP()?.canEdit?.()) return;
      api()?.[event.shiftKey || event.key.toLowerCase()==="y" ? "redo" : "undo"]?.();
      return render();
    }
    const block = target.closest("[data-assignment-id]"), left = target.closest("[data-left-resize]");
    if (left && ["ArrowLeft", "ArrowRight"].includes(event.key)) { event.preventDefault(); return setState({ leftWidth: view.leftWidth + (event.key === "ArrowLeft" ? -20 : 20) }); }
    if (!block || target.closest("button")) return;
    if (event.key === "Delete") { event.preventDefault(); return removeAssignments(selectedOr(getIds(block))); }
    if (event.key === "Enter" || event.key === "F2") { event.preventDefault(); return invoke("openAssignment", { assignmentId: getIds(block)[0] }); }
    if (event.key === " ") { event.preventDefault(); return select(getIds(block), { ctrlKey: true }); }
    if (event.key === "ContextMenu" || event.key === "F10" && event.shiftKey) { event.preventDefault(); const box = block.getBoundingClientRect(); return showContext(block, box.left, box.bottom); }
    const timeArrows=W.CWSPlanboardAxes?.vertical(block)?['ArrowUp','ArrowDown']:['ArrowLeft','ArrowRight'];
    if (event.altKey && !event.shiftKey && timeArrows.includes(event.key)) {
      event.preventDefault();return queueKeyboardMove(selectedOr(getIds(block)),event.key===timeArrows[0]?-1:1,target.dataset.resize,!!block.closest('[data-board-day]'));
    }
  }

  function pointOnTrack(track, clientX, clientY) {
    const box=track.getBoundingClientRect(),vertical=view.timeAxis==="left";
    const fraction=vertical?(clientY-box.top)/Math.max(1,box.height):(clientX-box.left)/Math.max(1,box.width);
    return axisDate(Math.max(0,Math.min(.99999,fraction)));
  }
  function addResourceTo(item, resourceId, quantity = 1) {
    const resource = allResources.find(r => String(r.id) === String(resourceId)); if (!resource) return clone(item);
    const next = M().normalize(item);
    if (isPerson(resource)) next.employeeIds = [...new Set([...next.employeeIds, String(resourceId)])];
    else if (!next.resourceBookings.some(b => b.resourceId === String(resourceId))) next.resourceBookings.push({ resourceId: String(resourceId), quantity });
    return next;
  }
  function replaceResource(item, fromId, toId, kind) {
    if (!fromId || !toId || fromId === toId) return item;
    const next = M().normalize(item);
    if (kind === "people") next.employeeIds = [...new Set(next.employeeIds.map(id => id === fromId ? toId : id))];
    else {
      const current = next.resourceBookings.find(b => b.resourceId === fromId), already = next.resourceBookings.find(b => b.resourceId === toId);
      next.resourceBookings = next.resourceBookings.filter(b => b.resourceId !== fromId);
      if (current && !already) next.resourceBookings.push({ ...current, resourceId: toId });
      for (const field of ["equipmentIds", "toolIds", "vehicleIds", "workspaceIds"]) next[field] = (next[field] || []).filter(id => id !== fromId);
    }
    return next;
  }
  function rowDefaults(element, at = {}) {
    const paneKey = element?.closest?.("[data-r02-pane]")?.dataset.r02Pane, pane = paneKey && view.r02?.split?.[paneKey];
    const rowElement = element?.closest?.("[data-row-key]"), row = (paneKey?splitRows[paneKey]||[]:lastRows).find(r => r.key === rowElement?.dataset.rowKey), items = row?.items || [];
    const departmentId = pane && pane.departmentId !== "__current__" ? pane.departmentId : view.departmentId;
    const projectIds = [...new Set(items.map(item => item.projectId))], context = { date: at.date || view.date, departmentId, projectId: projectIds.length === 1 ? projectIds[0] : view.projectId, resourceId: row?.resourceId || "" };
    if (at.minute != null && view.scale === "detail") { context.startTime = time(at.minute); context.endTime = time(Math.min(1440, at.minute + 60)); }
    // A project heading may contain several activities. Never pick its first task.
    if (!context.projectId && row?.key) { const match = row.key.match(/\/project:([^/]+)/); if (match && Object.hasOwn(appState().projects?.byId || {}, match[1])) context.projectId = match[1]; }
    return context;
  }
  function backlogItem(payload) {
    if (payload.kind === "assignment") return getItems([payload.id])[0];
    const task = M().sourceTasks(appState()).find(source => source.projectId === payload.projectId && source.id === payload.id);
    if (!task) return null;
    return M().normalize({ id: "work_" + crypto.randomUUID(), projectId: task.projectId, ganttTaskId: task.ganttTaskId,
      title: task.title, departmentId: task.departmentId, date: M().validDate(task.start) ? task.start : view.date,
      hours: task.hours, requiredPeople: task.row?.requiredPeople ?? 1, locked: task.row?.locked === true });
  }
  async function applyPayload(payload, target = null, at = {}) {
    if (payload?.kind === "crew") {
      const team = M().crews(appState()).find(team => team.id === payload.id);
      if (!team || !CP()?.canEdit?.()) return;
      const block = target?.closest("[data-assignment-id]");
      const items = getItems(block ? getIds(block) : [...selected]);
      if (!items.length || items.some(item => item.locked || !canEdit(item)))
        return notify(t("Selecteer een bewerkbaar werkpakket met een tijdvak."),true);
      return commit(items.map(item => ({ ...item, employeeIds:[...new Set([...item.employeeIds,...team.employeeIds])] })),
        "dayplanning_resource_assigned", t("Inzet toegevoegd aan werkpakket"));
    }
    if(payload && ["projects","resources"].includes(payload.kind)){
      if(!CP()?.canEdit?.() || !Array.isArray(payload.ids))return;
      const ids=[...new Set(payload.ids.map(String))];
      if(!ids.length)return;
      if(payload.kind==="projects"){
        if(ids.length!==1||!Object.hasOwn(appState().projects?.byId||{},ids[0]))return notify(t("Kies één project."),true);
        return invoke("openAssignment",{...rowDefaults(target,at),projectId:ids[0],date:target?.closest("[data-board-day]")?.dataset.boardDay||at.date||view.date});
      }
      if(ids.some(id=>!resourceById.has(id)))return;
      const block=target?.closest("[data-assignment-id]");
      if(ids.length===1)return applyPayload({kind:"resource",id:ids[0]},target,at);
      const items=block?getItems(getIds(block)):[];
      if(!items.length||items.some(item=>!item.startTime||!item.endTime||item.locked||!canEdit(item)))return notify(t("Selecteer een bewerkbaar werkpakket met een tijdvak."),true);
      return commit(items.map(item=>ids.reduce((next,id)=>addResourceTo(next,id),item)),"dayplanning_resource_assigned",t("Inzet toegevoegd aan werkpakket"));
    }
    if (!payload || !["assignment", "source", "resource"].includes(payload.kind)) return;
    const block = target?.closest?.("[data-assignment-id]");
    if (payload.kind === "resource") {
      const resource = allResources.find(r => String(r.id) === String(payload.id)); if (!resource) return;
      const ids = block ? getIds(block) : target ? [] : [...selected], items = getItems(ids);
      if (!items.length) {
        const defaults = rowDefaults(target, at); defaults.resourceId = payload.id;
        return invoke("openAssignment", defaults);
      }
      if (items.some(item => !item.startTime || !item.endTime)) return invoke("openAssignment", { assignmentId: items[0].id, resourceId: payload.id, ...at.date ? { date: at.date } : {} });
      return commit(items.map(item => addResourceTo(item, payload.id)), "dayplanning_resource_assigned", t("Inzet toegevoegd aan werkpakket"));
    }
    const item = backlogItem(payload);
    if (!item) return;
    if (!target) return invoke("openAssignment", payload.kind === "source" ? item : { assignmentId: item.id });
    const row = target.closest("[data-resource-id],[data-mobile-resource-id]");
    const resourceId = row?.dataset.resourceId || row?.dataset.mobileResourceId;
    const person = resourceId && isPerson(resourceById.get(resourceId));
    const timed = item.startTime && item.endTime;
    const date = at.date || (timed ? item.date : view.date);
    const sameSlot = timed && date === item.date && (view.scale !== "detail" || at.minute == null ||
      (at.minute >= minutes(item.startTime) && at.minute < minutes(item.endTime)));
    const staffed = person && timed && employeeIds(item).some(id => isPerson(resourceById.get(id)));
    if (resourceId && (sameSlot || staffed)) {
      if (!sameSlot && item.hours > 0) {
        const startTime = view.scale === "detail" && at.minute != null ? time(at.minute) : item.startTime;
        return invoke("openSplit", item, { date, employeeId: resourceId, startTime });
      }
      if ((person ? employeeIds(item) : resourceIds(item)).includes(resourceId)) return;
      const next = addResourceTo(item, resourceId);
      if (person && !next.requiredPeople) next.requiredPeople = 1;
      return commit([next], "dayplanning_resource_assigned", t("Inzet toegevoegd aan werkpakket"));
    }
    const start = view.scale === "detail" && at.minute != null ? Math.min(at.minute, 1425) : minutes(item.startTime) ?? 480;
    const estimatedMinutes = (item.hours || 1) * 60 / Math.max(1, item.requiredPeople);
    const duration = timed ? minutes(item.endTime) - minutes(item.startTime) : Math.max(15, Math.min(60, Math.ceil(estimatedMinutes / 15) * 15));
    let next = { ...item, date, startTime: time(start), endTime: time(Math.min(1440, start + duration)) };
    if (resourceId) next = addResourceTo(next, resourceId);
    if (person && !next.requiredPeople) next.requiredPeople = 1;
    return commit([next], "dayplanning_work_scheduled", t("Werk ingepland"));
  }
  let dragOrder=null;
  function nativeDragStart(event) {
    dragOrder=orderInfo(event.target);
    draggedCrew = null;
    const column = event.target.closest("[data-column]"), chip = event.target.closest("[data-group]"), row = event.target.closest("[data-row-drag]"), picker = event.target.closest("[data-payload]");
    const payload = event.target.closest("[data-sort-handle],[data-weekday]") && dragOrder ? {kind:"order",key:dragOrder.key} : column ? { kind: "column", key: column.dataset.column } : chip ? { kind: "group", key: chip.dataset.group } : row ? { kind: "row", key: row.dataset.rowDrag } : picker ? JSON.parse(picker.dataset.payload) : null;
    if (!payload) { event.preventDefault(); return; }
    // WebKit may strip the custom MIME type during native drag. Only allow
    // a fallback for an ongoing crew drag from this board, never pasted text.
    if (picker && payload.kind === "crew") draggedCrew = { node: picker, id: payload.id };
    event.dataTransfer.effectAllowed = picker ? "copy" : "move";
    event.dataTransfer.setData("application/x-cws-dayplanning", JSON.stringify(payload));
    event.dataTransfer.setData("text/plain", payload.key || payload.id || "");
  }
  function nativeDragOver(event) {
    const target = event.target.closest("[data-board-day],.dp-track,[data-assignment-id],[data-order-row],.dp-groupbar,[data-column],[data-row-key],[data-mobile-resource-id]"); if (!target) return;
    const localCrew = draggedCrew && root().contains(draggedCrew.node);
    if (!localCrew && ![...event.dataTransfer.types].includes("application/x-cws-dayplanning")) return;
    event.preventDefault(); event.dataTransfer.dropEffect = localCrew || event.dataTransfer.effectAllowed === "copy" ? "copy" : "move";
    document.querySelectorAll(".dp-drop-target").forEach(n => n.classList.remove("dp-drop-target")); target.classList.add("dp-drop-target");
  }
  function nativeDrop(event) {
    const crew = draggedCrew;
    draggedCrew = null;
    let raw = event.dataTransfer.getData("application/x-cws-dayplanning");
    if (!raw && crew && root().contains(crew.node) && event.dataTransfer.getData("text/plain") === crew.id)
      raw = JSON.stringify({ kind: "crew", id: crew.id });
    if (!raw) return;
    event.preventDefault(); document.querySelectorAll(".dp-drop-target").forEach(n => n.classList.remove("dp-drop-target"));
    let payload; try { payload = JSON.parse(raw); } catch (_) { return; }
    const source=dragOrder;
    dragOrder=null;
    if(["order","row","column","group"].includes(payload.kind)&&(!source||source.key!==payload.key))return;
    if (["column", "group"].includes(payload.kind)) {
      const group = event.target.closest(".dp-groupbar"), col = event.target.closest("[data-column]");
      if (col?.dataset.column === payload.key || event.target.closest("[data-group]")?.dataset.group === payload.key) return;
      if (group && groupable.has(payload.key)) {
        const list = view.groups.filter(key => key !== payload.key), before = event.target.closest("[data-group]")?.dataset.group, index = before ? list.indexOf(before) : -1;
        if(before&&payload.kind==="group")return reorder(source,before);
        list.splice(index < 0 ? list.length : index, 0, payload.key); return setState({ groups: list });
      }
      if(col && payload.kind==="column")return reorder(source,col.dataset.column);
      return;
    }
    if(payload.kind==="order"||payload.kind==="row"){
      const to=orderInfo(event.target);
      if(!to||to.type!==source.type||to.pane!==source.pane)return;
      if(source.type!=="weekdays"&&source.day!==to.day)return;
      return reorder(source,to.key);
    }
    const target = event.target.closest("[data-assignment-id],[data-board-day],.dp-track,[data-row-key],[data-mobile-resource-id]"), track = target?.closest?.(".dp-track");
    return applyPayload(payload, target, track ? pointOnTrack(track, event.clientX, event.clientY) : {date:target?.closest("[data-board-day]")?.dataset.boardDay});
  }
  function pointerDown(event) {
    if (event.button !== 0 || dragging) return;
    suppressClick = false;
    const blockControl = event.target.closest('.dp-block [data-action="block-menu"], .dp-dated [data-action="block-menu"], .dp-block [data-select-id]');
    const dated = event.target.closest(".dp-dated [data-assignment-id]");
    const datedLink = dated && event.target.closest("[data-action=details]");
    if (pendingCommit || (!blockControl && !datedLink && event.target.closest("button,input,select,textarea"))) return;
    // Keep touch scrolling on cards and use the dotted handle for moving on small screens.
    if (dated && !blockControl && event.pointerType === "touch" && !event.target.closest(".dp-dated-grip")) return;
    const left = event.target.closest("[data-left-resize]"), column = event.target.closest("[data-column-resize]"), pick = event.target.closest("[data-pick-grip]"), block = dated || event.target.closest(".dp-block");
    if (left || column) {
      event.preventDefault(); dragging = { kind: left ? "left-width" : "column-width", pointerId: event.pointerId, node: left || column, startX: event.clientX, startY: event.clientY, width: left ? view.leftWidth : column.parentElement.getBoundingClientRect().width, column: column?.dataset.columnResize, moved: false };
    } else if (pick) {
      event.preventDefault(); dragging = { kind: "picker", pointerId: event.pointerId, node: pick, startX: event.clientX, startY: event.clientY, payload: JSON.parse(pick.closest("[data-payload]").dataset.payload), moved: false };
    } else if (block) {
      const ids = selectedOr(getIds(block)), items = getItems(ids); if (!items.length || items.some(item => !canEdit(item) || item.locked)) return;
      const track = block.closest(".dp-track");
      let edge = event.target.closest("[data-resize]");
      // The visible border belongs to the bar itself, outside its inset handle.
      if (!dated && !edge && event.target === block) {
        const bounds = block.getBoundingClientRect();
        const side = view.timeAxis==="left" ? (event.clientY<=bounds.top+5?"start":event.clientY>=bounds.bottom-5?"end":"") : (event.clientX<=bounds.left+5?"start":event.clientX>=bounds.right-5?"end":"");
        if (side) edge = block.querySelector(`[data-resize="${side}"]`);
      }
      if(!dated&&event.pointerType==='touch'&&!edge&&!blockControl)return;
      if (!blockControl && !datedLink) {
        event.preventDefault();
        (edge || block).focus({ preventScroll: true });
      }
      dragging = { kind: "block", pointerId: event.pointerId, node: block, startX: event.clientX, startY: event.clientY, sourceTrack: track, origin: dated ? {date:dated.closest("[data-board-day]").dataset.boardDay} : pointOnTrack(track, event.clientX, event.clientY), dated:!!dated, items: clone(items), ids, resize: edge?.dataset.resize || "", resourceId: block.dataset.sourceResource, resourceKind: block.dataset.sourceKind, moved: false };
      dragging.copy = !edge && (event.ctrlKey || event.metaKey);
      if(dragging.copy){
        const visible=new Set(lastItems.map(row=>String(row.id)));
        dragging.items=dragging.items.filter(item=>visible.has(String(item.id)));
        dragging.ids=dragging.items.map(item=>String(item.id));
        dragging.copyIds=dragging.items.map(()=>uid());
      }
      dragging.barIds = new Set(getIds(block));
      dragging.captureNode = datedLink || blockControl || edge || block;
      dragging.touchMenu = event.pointerType === "touch" && blockControl?.dataset.action === "block-menu" ? blockControl : null;
    } else return;
    dragging.captureNode ||= dragging.node;
    try { dragging.captureNode.setPointerCapture(event.pointerId); } catch (_) {}
  }
  function preview(message, valid = true, warnings = false) {
    const node = root()?.querySelector(".dp-drag-preview"); if (!node) return;
    node.hidden = false; node.textContent = message; node.className = `dp-drag-preview ${valid ? warnings ? "has-warning" : "is-valid" : "is-invalid"}`;
  }
  // Calendar scales persist the same daily bookings that capacity and resource views read.
  function resizeCalendar(drag, delta) {
    const items = drag.items, dates = items.map(item => item.date).sort();
    const first = dates[0], last = dates.at(-1), span = dayDiff(last, first);
    const start = drag.resize === "start" ? addDays(first, delta) : first;
    const end = drag.resize === "end" ? addDays(last, delta) : last;
    drag.invalidRange = end < start; drag.removeIds = [];
    if (!delta || drag.invalidRange) return items;
    const rootId = items[0].rangeRootId;
    const anchor = items.find(row => row.id === rootId) || (items.length === 1 ? items[0] : null);
    const completeFamily = anchor && rootId && anchor.id === rootId && items.every(row =>
      row.rangeRootId === rootId && (row.id === rootId || row.carriedFromId === rootId)
    ) && !allItems.some(row => row.rangeRootId === rootId && !drag.ids.includes(row.id));
    if (items.length !== 1 && !completeFamily) {
      // Existing independent bookings keep their identities and original links.
      return items.map((row, index) => {
        const position = span ? dayDiff(row.date, first) / span : index / (items.length - 1);
        return { ...row, date: addDays(start, Math.round(position * dayDiff(end, start))) };
      });
    }
    const model = M(), st = appState();
    const rootItem = model.materialize(st, anchor);
    const familyId = rootItem.id, workdays = [];
    for (let date = start; date <= end; date = addDays(date, 1)) {
      if (date === start || date === end || !model.globalNonWorking(st, date)) workdays.push(date);
    }
    const rootDate = anchor.date < start ? start : anchor.date > end ? end : anchor.date;
    if (!workdays.includes(rootDate)) workdays.push(rootDate);
    workdays.sort();
    const byDate = new Map(items.filter(row => row !== anchor).map(row => [row.date, row]));
    const continuation = model.materialize(st, {
      id: familyId, rangeRootId: familyId, carriedFromId: familyId, projectId: rootItem.projectId,
      ganttTaskId: rootItem.ganttTaskId, title: rootItem.title, departmentId: rootItem.departmentId,
      startTime: rootItem.startTime, endTime: rootItem.endTime, employeeIds: rootItem.employeeIds,
      requiredPeople: rootItem.requiredPeople, requiredSkills: rootItem.requiredSkills || [],
      teamIds: rootItem.teamIds || [], requirements: rootItem.requirements,
      resourceBookings: rootItem.resourceBookings.filter(b => resourceById.get(b.resourceId)?.planningMode !== "consumable"),
      notes: rootItem.notes || "", location: rootItem.location || "",
      releaseStatus: "concept", status: "gepland", source: "manual", hoursSource: "manual-assignment"
    });
    const preserved = new Set([anchor.id]), independent = new Set();
    const variableFields = new Set(["id", "date", "hours", "remainingHours"]);
    function independentlyEdited(row) {
      return Object.keys(row).some(key => !variableFields.has(key) && JSON.stringify(row[key]) !== JSON.stringify(continuation[key]));
    }
    const changes = workdays.map(date => {
      if (date === rootDate) return { ...rootItem, date, rangeRootId: familyId };
      const existing = byDate.get(date);
      if (existing) {
        preserved.add(existing.id); if (independentlyEdited(existing)) independent.add(existing.id);
        return { ...existing };
      }
      // Stable ids across previews and the final pointer-up, including repeated drags.
      drag.newIds ||= new Map();
      if (!drag.newIds.has(date)) drag.newIds.set(date, uid());
      return { ...continuation, id: drag.newIds.get(date), date };
    });
    for (const row of items.filter(row => !preserved.has(row.id))) {
      // Keep employee changes, progress and other independently edited day records.
      if (independentlyEdited(row)) {
        independent.add(row.id);
        changes.push({ ...row, date: row.date < start ? start : end });
      } else drag.removeIds.push(row.id);
    }
    const automatic = changes.filter(row => !independent.has(row.id));
    for (const field of ["hours", "remainingHours"]) {
      if (field === "remainingHours" && items.every(row => row[field] == null)) continue;
      const total = items.filter(row => !independent.has(row.id)).reduce((sum, row) => sum + Number(row[field] || 0), 0);
      // Match the model's six-decimal hour precision. Cumulative rounding retains the total.
      const units = Math.round(total * 1e6);
      automatic.forEach((row, i) => {
        row[field] = (Math.round(units * ((i + 1) / automatic.length)) - Math.round(units * (i / automatic.length))) / 1e6;
      });
    }
    return changes;
  }
  function proposalForDrag(drag, point, targetTrack) {
    const items = drag.items, changes = [];
    if (drag.dated) {
      drag.delta = dayDiff(targetTrack.dataset.boardDay, drag.origin.date);
      return items.map(item => M().shift(item, { days:drag.delta }));
    }
    if (view.scale === "detail") {
      const delta = pointOnTrack(targetTrack, point.clientX, point.clientY).minute - drag.origin.minute;
      for (const item of items) changes.push(changeClock(item, delta, drag.resize));
      drag.delta = delta;
    } else {
      const at = pointOnTrack(targetTrack, point.clientX, point.clientY), delta = dayDiff(at.date, drag.origin.date); drag.delta = delta;
      if (drag.resize) return resizeCalendar(drag, delta);
      for (const item of items) changes.push(M().shift(item, { days: delta }));
    }
    const toId = targetTrack?.dataset.resourceId, toKind = targetTrack?.dataset.resourceKind;
    if (drag.resize || !toId || drag.resourceKind !== toKind || drag.resourceId === toId) {
      drag.targetResourceId = ""; return changes;
    }
    drag.targetResourceId = toId;
    return changes.map(item => {
      const linked = toKind === "people" ? employeeIds(item) : resourceIds(item);
      return linked.includes(drag.resourceId) ? replaceResource(item, drag.resourceId, toId, toKind) : addResourceTo(item, toId);
    });
  }
  function previewBar(drag, track, proposed) {
    const ids = new Set(drag.barIds);
    for (const row of proposed) if (ids.has(row.sourceAssignmentId)) ids.add(row.id);
    const rows = proposed.filter(row => ids.has(row.id) || ids.has(row.rangeRootId));
    if (!rows.length) return;
    let left, right;
    if (view.scale === "detail") {
      const interval = displayInterval(rows[0]);
      left = axisX(rows[0].date, interval.start); right = axisX(rows[0].date, interval.end);
    } else {
      const dates = rows.map(row => row.date).sort();
      left = axisX(dates[0]); right = axisX(addDays(dates.at(-1), 1));
    }
    const outline = drag.outline || document.createElement("div");
    if (!drag.outline) {
      outline.className = "dp-bar-preview";
      outline.setAttribute("aria-hidden", "true");
      outline.textContent = drag.node.querySelector(".dp-block-label").textContent;
      drag.outline = outline;
    }
    if (outline.parentNode !== track) track.append(outline);
    outline.hidden = false;
    const extent=`max(2px,${Math.max(0,Math.min(1,right)-Math.max(0,left))*100}%)`;
    if(view.timeAxis==="left"){
      outline.style.top=`${Math.max(0,left)*100}%`;outline.style.height=extent;
      outline.style.left=`${Math.min(drag.node.offsetLeft,Math.max(0,track.clientWidth-drag.node.offsetWidth))}px`;
      outline.style.width=drag.node.offsetWidth+'px';
    }else{
      outline.style.left=`${Math.max(0,left)*100}%`;outline.style.width=extent;
      outline.style.top=`${Math.min(drag.node.offsetTop,Math.max(0,track.clientHeight-drag.node.offsetHeight))}px`;
    }
  }
  function pointerMove(event) {
    const drag = dragging; if (!drag || drag.pointerId !== event.pointerId) return;
    // In the year overview, a whole calendar day can be only three pixels wide.
    const threshold = drag.kind === "block" && view.scale === "month" ? 2 : 5;
    if (!drag.moved && Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) < threshold) return;
    drag.moved = true; event.preventDefault();
    if (drag.kind === "left-width") { const width = Math.max(180, Math.min(600, drag.width + event.clientX - drag.startX)); drag.node.closest(".dp-timeline")?.style.setProperty("--dp-left", `${width}px`); drag.newWidth = width; return; }
    if (drag.kind === "column-width") { const width = Math.max(80, drag.width + event.clientX - drag.startX); for(const th of root().querySelectorAll(`.dp-table th[data-column="${drag.column}"]`))th.style.width=`${width}px`; drag.newWidth = width; return; }
    if (drag.kind === "block") drag.node.classList.add("is-dragging");
    if (drag.kind === "picker") {
      if (!drag.ghost) {
        drag.ghost = document.createElement("div"); drag.ghost.className = "dp-drag-ghost"; document.body.append(drag.ghost);
        drag.ghost.textContent = drag.payload.kind === "crew" ? M().crews(appState()).find(team=>team.id===drag.payload.id)?.name || t("Ploeg") : drag.payload.kind === "resource" ? resourceName(drag.payload.id) : getItems([drag.payload.id])[0]?.title || t("Werk inplannen");
      }
      drag.ghost.style.transform = `translate(${event.clientX + 16}px,${event.clientY + 16}px)`;
    }
    const target = document.elementFromPoint(event.clientX, event.clientY);
    // A resize stays on its original row when the pointer strays above or below it.
    const targetTrack = drag.resize ? drag.sourceTrack : target?.closest?.(drag.dated ? "[data-board-day]" : ".dp-track");
    document.querySelectorAll(".dp-drop-target").forEach(node => node.classList.remove("dp-drop-target"));
    if (drag.kind === "picker") {
      const destination = target?.closest?.("[data-assignment-id],[data-board-day],.dp-track,[data-row-key],[data-mobile-resource-id]"); destination?.classList.add("dp-drop-target");
      if (!destination) return preview(t("Sleep naar een werkpakket of een tijdvak"), false);
      const items = getItems(getIds(target.closest("[data-assignment-id]")));
      if (drag.payload.kind === "resource" && items.length) {
        const next = items.map(item => addResourceTo(item, drag.payload.id)), check = M().validate(appState(), next, { replacingIds: items.map(a => a.id) });
        return preview(`${resourceName(drag.payload.id)} → ${items[0].title}${check.errors.length ? ` · ${check.errors[0].message}` : ` · ${t("Toevoegen aan werkpakket")}`}`, check.ok, !!check.warnings.length);
      }
      return preview(t("Activiteit en tijd kiezen; de bestaande projectkoppeling blijft behouden"));
    }
    const scroller = targetTrack?.closest(".dp-scroll") || drag.sourceTrack?.closest(".dp-scroll");
    if (scroller) {
      const rect = scroller.getBoundingClientRect();
      if (event.clientX > rect.right - 35) scroller.scrollLeft += 20;
      if (event.clientX < rect.left + (view.timeAxis==="left"?144:drag.dated?0:view.leftWidth) + 25) scroller.scrollLeft -= 20;
      // A horizontal date change must not scroll its own target out from under the pointer.
      if ((!drag.resize||view.timeAxis==="left") && event.clientY - drag.startY > 5 && event.clientY > rect.bottom - 25) scroller.scrollTop += 12;
      if ((!drag.resize||view.timeAxis==="left") && drag.startY - event.clientY > 5 && event.clientY < rect.top + 55) scroller.scrollTop -= 12;
    }
    if (!targetTrack) {
      if (drag.outline) drag.outline.hidden = true;
      drag.previewTrack = null;
      return preview(t("Laat los op een tijdvak in het planbord"), false);
    }
    targetTrack.classList.add("dp-drop-target");
    if(drag.dated&&!drag.copy&&drag.origin.date===targetTrack.dataset.boardDay&&drag.ids.length===1){
      const row=target.closest("[data-order-row]");
      if(row&&row!==drag.node){
        targetTrack.classList.remove("dp-drop-target");row.classList.add("dp-drop-target");
        return preview(t("Rijvolgorde veranderen"));
      }
    }
    const slot = drag.dated ? {date:targetTrack.dataset.boardDay} : pointOnTrack(targetTrack, event.clientX, event.clientY);
    if (drag.previewTrack === targetTrack && drag.previewSlot === slot.date + "/" + slot.minute) return;
    drag.previewTrack = targetTrack; drag.previewSlot = slot.date + "/" + slot.minute;
    const next = proposalForDrag(drag, event, targetTrack);
    if (drag.invalidRange) {
      if (drag.outline) drag.outline.hidden = true;
      return preview(t("De einddatum moet op of na de begindatum liggen."), false);
    }
    if (!drag.dated) previewBar(drag, targetTrack, next);
    // Validate each snapped destination once for feedback, then again before saving.
    const candidate=drag.copy?next.map((item,index)=>dialogs().copyWork(item,item.date,drag.copyIds[index])):next;
    const check = M().validate(appState(), candidate, { replacingIds: drag.copy?[]:drag.ids, removeIds: drag.removeIds });
    if (drag.outline) drag.outline.classList.toggle("is-invalid", !check.ok);
    const sample = next[0], destination = !drag.dated && view.scale === "detail" ? `${sample.startTime}–${sample.endTime}` : `${formatDate(sample.date, { month: "short" })}${next.length > 1 ? ` · ${next.length} ${t("bestaande dagboekingen")}` : ""}`;
    const scope = drag.copy?t("Kopie als nieuw werkpakket"):drag.targetResourceId && drag.targetResourceId !== drag.resourceId ? `${resourceName(drag.resourceId)} → ${resourceName(drag.targetResourceId)}` : t("Complete inzet schuift mee");
    preview(`${destination} · ${scope}${check.errors.length ? ` · ${check.errors[0].message}` : check.warnings.length ? ` · ${check.warnings[0].message}` : ""}`, check.ok, !!check.warnings.length);
  }
  function cleanupDrag(drag) {
    drag?.outline?.remove(); drag?.ghost?.remove(); drag?.node?.classList?.remove("is-dragging");
    try { drag?.captureNode?.releasePointerCapture(drag.pointerId); } catch (_) {}
    document.querySelectorAll(".dp-drop-target").forEach(node => node.classList.remove("dp-drop-target"));
    const previewNode = root()?.querySelector(".dp-drag-preview"); if (previewNode) previewNode.hidden = true;
  }
  async function pointerUp(event) {
    const drag = dragging; if (!drag || drag.pointerId !== event.pointerId) return;
    cleanupDrag(drag); dragging = null;
    if (!drag.moved) {
      // Some touch browsers omit click after releasing pointer capture.
      if (drag.touchMenu) {
        suppressClick = true;
        const bounds = drag.touchMenu.getBoundingClientRect();
        if (event.clientX >= bounds.left && event.clientX <= bounds.right &&
            event.clientY >= bounds.top && event.clientY <= bounds.bottom) {
          showContext(drag.node, event.clientX, event.clientY, drag.touchMenu);
        } else {
          select(getIds(drag.node), event);
        }
      }
      return;
    }
    suppressClick = true; clicksSinceDrag = 0;
    if (drag.kind === "left-width") return setState({ leftWidth: drag.newWidth || view.leftWidth });
    if (drag.kind === "column-width") return setState({ columnWidths: { ...view.columnWidths, [drag.column]: drag.newWidth || drag.width } });
    const target = document.elementFromPoint(event.clientX, event.clientY);
    if (drag.kind === "picker") {
      const dest = target?.closest?.("[data-assignment-id],[data-board-day],.dp-track,[data-row-key],[data-mobile-resource-id]"); if (!dest) return render();
      const track = dest.closest(".dp-track"); return applyPayload(drag.payload, dest, track ? pointOnTrack(track, event.clientX, event.clientY) : {date:target?.closest("[data-board-day]")?.dataset.boardDay});
    }
    const track = drag.resize ? drag.sourceTrack : target?.closest?.(drag.dated ? "[data-board-day]" : ".dp-track"); if (!track) return render();
    if(drag.dated&&!drag.copy&&drag.origin.date===track.dataset.boardDay&&drag.ids.length===1){
      const to=target.closest("[data-order-row]");
      if(to&&to!==drag.node)return reorder(orderInfo(drag.node),to.dataset.orderRow);
    }
    const current = new Map(getItems(drag.ids).map(item => [item.id, item]));
    if (drag.items.some(before => JSON.stringify(before) !== JSON.stringify(current.get(before.id)))) {
      render(); return notify(t("Het werkpakket is intussen gewijzigd. Probeer opnieuw."), true);
    }
    const proposed = proposalForDrag(drag, event, track);
    if (drag.invalidRange) { render(); return notify(t("De einddatum moet op of na de begindatum liggen."), true); }
    if (!drag.delta && (!drag.targetResourceId || drag.targetResourceId === drag.resourceId)) return render();
    if(drag.copy) {
      const copies=proposed.map((item,index)=>dialogs().copyWork(item,item.date,drag.copyIds[index]));
      return commit(copies,"dayplanning_copied",t("Kopie als nieuw werkpakket"));
    }
    return commit(proposed, drag.resize ? "dayplanning_resized" : "dayplanning_moved", t(drag.resize ? "Planningduur gewijzigd; benodigde uren behouden" : "Werk en gekoppelde inzet verplaatst"), drag.removeIds);
  }
  function cancelDrag(event) {
    const drag = dragging;
    if (!drag || event?.pointerId != null && drag.pointerId !== event.pointerId) return;
    suppressClick = drag.moved; if (drag.moved) clicksSinceDrag = 0; cleanupDrag(drag); dragging = null; render();
  }
  function scheduleRender() { if (raf) cancelAnimationFrame(raf); raf = requestAnimationFrame(() => { raf = 0; render(); }); }
  function initialize() {
    if (initialized) return render();
    initialized = true;
    document.addEventListener("pointermove", pointerMove, { passive: false });
    document.addEventListener("pointerup", pointerUp);
    document.addEventListener("pointercancel", cancelDrag);
    document.addEventListener("keydown", event => { if (event.key === "Escape") { closeContext(); cancelDrag(); } });
    document.addEventListener("pointerdown", event => { if (contextNode && !contextNode.contains(event.target)) closeContext(); });
    unsubscribe = api()?.subscribe?.(scheduleRender);
    render();connectPreferences();
  }
  function destroy() { personal?.close();personal=null;cancelDrag(); closeContext(); unsubscribe?.(); R02()?.destroy(); initialized = false; document.removeEventListener("pointermove", pointerMove); document.removeEventListener("pointerup", pointerUp); document.removeEventListener("pointercancel", cancelDrag); }
  W.CWS_DayPlanningBoard = {
    version: 1, render: initialize, refresh: render, destroy, getState: () => clone(view || initialState()), setState,
    classicPrintSnapshot,
    getColumns: () => columns.map(([key, label]) => ({ key, label: key.startsWith("work:")?label:t(label), groupable: groupable.has(key) })),
    getSelectedIds: () => [...selected], setSelectedIds: ids => { selected = new Set((ids || []).map(String)); render(); },
    getAvailableResourceIds:()=>allResources.filter(resource=>available(resource.id)).map(resource=>String(resource.id)),
    getFilteredAssignments: () => clone(lastItems),
    getPeriodAssignments: () => clone(workOrder(allItems.filter(a=>a.date&&(view.layout==="split"?matchesSplit(a,false):matches(a,false))&&(!hideWeekend()||!isWeekend(a.date))).sort((a,b)=>a.date.localeCompare(b.date)||String(a.startTime).localeCompare(String(b.startTime))))), getAppState: appState,
    getRange: () => ({ ...(lastRange || range()), weekend:showWeekends(), weekdays:view.layout==='calendar'?weekdayKeys():null }), selectAssignment: id => select([String(id)]), commit
  };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", initialize, { once: true }); else initialize();
})();
