/* CWS day planning: one canonical assignment, multiple views. */
(function () {
  "use strict";
  const W = window;
  let moreOpen=false, compactToolbar=true, printingBoard=false;
  const expandedBookingDays=new Set();
  // Presentation only. Never share this choice through the company planning state.
  function toolbarPreference(value) {
    try {
      const owner=presetStorageKey();
      if(!owner)return;
      const key=owner+":compact-toolbar";
      if(value===undefined)compactToolbar=W.localStorage.getItem(key)!=="expanded";
      else W.localStorage.setItem(key,value?"compact":"expanded");
    } catch { /* The current session remains usable if storage is unavailable. */ }
  }
  function boardDensityButton() {
    const label=lang("Werkbalk","Toolbar","Werkzeugleiste");
    const mode=compactToolbar?lang("Compact","Compact","Kompakt"):lang("Uitgebreid","Expanded","Erweitert");
    const change=compactToolbar?lang("Alle knoppen tonen","Show all controls","Alle Schaltflächen anzeigen"):lang("Compacte werkbalk","Compact toolbar","Kompakte Werkzeugleiste");
    return `<button type="button" class="dp-btn dp-density" data-action="board-density" aria-expanded="${!compactToolbar}" aria-label="${esc(label+" · "+mode+" · "+change)}" title="${esc(change)}">${actionIcon("manage-views")}<span>${esc(mode)}</span><span aria-hidden="true">${compactToolbar?"⌄":"⌃"}</span></button>`;
  }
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
  const dateFormatters=new Map(),dateLabels=new Map();
  const formatDate = (date, options) => {const locale=L.locale(),settings={timeZone:"UTC",day:"numeric",month:"long",...options},key=JSON.stringify([locale,settings]),labelKey=key+"/"+date;
    if(dateLabels.has(labelKey))return dateLabels.get(labelKey);if(!dateFormatters.has(key))dateFormatters.set(key,new Intl.DateTimeFormat(locale,settings));
    const label=dateFormatters.get(key).format(asDate(date));if(dateLabels.size>4096)dateLabels.clear();dateLabels.set(labelKey,label);return label;};
  const phoneMedia=W.matchMedia("(max-width:700px)");
  const numberFormatters=new Map();
  const number = value => {if(value===null)return t("Uren niet ingesteld");const locale=L.locale();if(!numberFormatters.has(locale))numberFormatters.set(locale,new Intl.NumberFormat(locale,{maximumFractionDigits:2}));return numberFormatters.get(locale).format(Number(value||0));};
  const uid = () => `dp_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  const actionIcon=key=>W.CWSPlanboardIcons?.action(key)||"";
  const objectIcon=type=>W.CWSPlanboardIcons?.object(type)||"";
  const button = (label, action, extra = "", cls = "") => `<button type="button" class="dp-btn ${cls}" data-action="${esc(action)}" ${extra}>${actionIcon(action)}${esc(t(label))}</button>`;
  const columns = [
    ["project", "Project"], ["phase", "Fase"], ["activity", "Activiteit"], ["department", "Afdeling"],
    ["people", "Mensen"], ["teams", "Ploegen"], ["resources", "Middelen"], ["date", "Datum"], ["time", "Tijd"],
    ["location", "Locatie"], ["hours", "Benodigde mensuren"], ["status", "Status"], ["notes","Opmerking"], ["vehicles","Voertuigen"], ["supplies","Benodigdheden"]
  ];
  const layouts=()=>[...(R02()?.layouts||[["board","Tijdlijn"],["table","Lijst"],["classic","Klassieke weekplanning"],["calendar","Kalender"]]),...(W.CWSPlanboardWork?.layouts||[])];
  function syncWorkColumns(){for(let i=columns.length-1;i>=0;i--)if(columns[i][0].startsWith("work:"))columns.splice(i,1);for(const field of (appState().projects?.planboardFields||[]).filter(field=>!field.archived))columns.push(["work:"+field.id,field.label]);}
  const columnLabel = key => {const label=columns.find(column=>column[0]===key)?.[1]||key;return key.startsWith("work:")?label:t(label);};
  const groupable = new Set(["project", "phase", "activity", "department", "people", "teams", "resources"]);
  let view, selected = new Set(), lastSelected = "", selectionAnchor = null, lastItems = [], lastRows = [], lastRange, allItems = [], allResources = [];
  let initialized = false, unsubscribe, raf = 0, renderSerial = 0, dragging = null, suppressClick = false, clicksSinceDrag = 2;
  const lang = (nl,en,de) => ({en,de}[L.get?.()] || nl);
  const effortLabel = value => value == null ? t("Onbekend") : number(value)+" "+(value===1 ? lang("mensuur","person-hour","Personenstunde") : t("mensuren"));
  const openWorkLabel = () => lang("Nog in te plannen", "Still to schedule", "Noch einzuplanen");
  let includeStaffed = false;
  const paletteQueries = { backlog: "", people: "", resources: "" };
  let contextNode = null, pendingCommit = false;
  let dateDraft = null, dateBlurPending = false;
  let draggedCrew = null;
  let resourceById = new Map(), phasesByTask = new Map(), sourceOrder = new Map(), issueCache = new Map();
  let splitRows = Object.create(null);

  let personal = null, personalWarning = "";
const personalKeys = ["darkMode","orders","listLayout","classicHeaders","classicLines","cardSize","cardDetail","cardColour","columns","columnWidths","workColumnOrder","workHiddenColumns","workColumnWidths","workSort","workPinned","workFilter","workGroup","rowOrder","collapsed","groups","leftWidth","layout","lens","scale","timeAxis","timeAxes","contentZoom","mobilePresentation","weekend","datedPeriod","savedViews","myPlanning","defaultDuration","dayStart","dayEnd","timeStep","status","resourceType","workStatus","workOwner","zoom","filtersOpen","panel","r02"];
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
      read: () => { const saved=editorView||view; return Object.fromEntries(personalKeys.filter(k=>saved[k]!==undefined).map(k=>[k,clone(saved[k])])); },
      apply: data => {
        const values = Object.fromEntries(personalKeys.filter(k=>Object.hasOwn(data,k)).map(k=>[k,data[k]]));
        const activeRoute = W.frameElement?.dataset?.activeApp || "";
        const routeScale = {"afdelingsplanning-dag":"detail","afdelingsplanning-week":"week","afdelingsplanning-maand":"month"}[activeRoute];
        // A dated route must remain dated even if the last general board was
        // an undated stock/sequence. Other personal presentation choices stay.
        const datedLayout=routeScale&&['work-stock','work-sequence'].includes(values.layout||view.layout)?{layout:'board'}:{};
        const restored=cleanState({...(editorView||view),...landingView(values),...(routeScale?{scale:routeScale}:{}),...datedLayout});
        if (editorView) editorView=restored;
        else view=restored;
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
  function rememberSelection(ids){
    try{const company=W.parent.CWSCompany.get();W.parent.sessionStorage.setItem('cws.planboard.selection',JSON.stringify({companyId:company.companyId,email:company.email,ids,expires:Date.now()+120000}));}catch{}
  }
  function restoreSelection(){
    try{const raw=W.parent.sessionStorage.getItem('cws.planboard.selection');if(!raw)return;W.parent.sessionStorage.removeItem('cws.planboard.selection');const entry=JSON.parse(raw),company=W.parent.CWSCompany.get();if(entry.companyId===company.companyId&&entry.email===company.email&&entry.expires>Date.now()&&Array.isArray(entry.ids)&&entry.ids.length<=100)selected=new Set(entry.ids.filter(id=>typeof id==='string'));}catch{}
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
      if (Array.isArray(saved)) return saved.filter(p => p && typeof p.name === "string" && p.state && typeof p.state === "object");
    } catch { /* Older views in the current session remain available. */ }
    return Array.isArray(fallback) ? fallback : [];
  }
  // A legacy split view and open picker can leave no working area. Keep
  // saved views intact and remember deliberate choices in the new interface.
  function landingView(data) {
    if(data.layout!=="split")return data;
    try{if(W.localStorage.getItem(presetStorageKey()+":split-r10")==="chosen")return data;}catch{}
    return {...data,layout:"board",panel:"",scale:"day",datedPeriod:"week",periodDays:0};
  }
  function initialState() {
    const st = appState(), saved = landingView(st.ui?.dayPlanningBoard || {});
    const legacy = { dag: "detail", week: "week", maand: "month" }[st.ui?.departmentPlanningTab];
    let activeRoute = new URLSearchParams(location.search).get("app") || "";
    try { activeRoute ||= W.frameElement?.dataset?.activeApp || W.parent?.Router?.getActiveApp?.() || ""; } catch (_) {}
    const routeScale = { "afdelingsplanning-dag": "detail", "afdelingsplanning-week": "week", "afdelingsplanning-maand": "month" }[activeRoute];
    const handoffDate = /^\d{4}-\d{2}-\d{2}$/.test(st.ui?.departmentPlanningDate || "") ? st.ui.departmentPlanningDate : "";
    const openingWeek=!(legacy || saved.scale || routeScale) || saved.datedPeriod==="week";
    return cleanState({ date: st.ui?.departmentPlanningDate || today(), scale: legacy || "day", datedPeriod: openingWeek ? "week" : "", lens: "work",
      departmentId: st.ui?.departmentPlanningDept || st.ui?.globalDepartment || "", projectId: "", resourceType: "", resourceId: "", query: "", status: "all",
      layout: "board", groups: openingWeek ? ["project"] : ["project", "phase", "activity"], columns: ["project", "activity", "date", "time", "people", "resources", "hours", "status"],
      columnWidths: {}, rowOrder: [], collapsed: [], panel: "", leftWidth: openingWeek ? 228 : 280, ...saved, darkMode:false, orders:{},listLayout:{},classicLines:[],classicHeaders:{}, savedViews: storedPresets(saved.savedViews),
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
    v.darkMode = v.darkMode === true;
    v.myPlanning = v.myPlanning === true;
    if(!Number.isInteger(v.dayStart)||!Number.isInteger(v.dayEnd)||v.dayStart<0||v.dayEnd>24||v.dayStart>=v.dayEnd){
      v.dayStart=6;v.dayEnd=18;
    }
    if(![5,10,15,30,60].includes(v.timeStep))v.timeStep=15;
    v.defaultDuration=Math.max(15,Math.min(480,Math.round((Number(v.defaultDuration)||60)/15)*15));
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
    v.workColumnWidths=Object.fromEntries(Object.entries(v.workColumnWidths||{}).filter(([key,value])=>typeof key==='string'&&Number.isFinite(Number(value))).slice(0,120).map(([key,value])=>[key,Math.max(70,Math.min(800,Number(value)))]));
    if(!["owners","departmentId","projectId","workStatus"].includes(v.workGroup))v.workGroup="";
    v.workPinned=typeof v.workPinned==="string"?v.workPinned.slice(0,200):undefined;
    if(typeof v.workFilter?.key!=="string"||typeof v.workFilter?.text!=="string")v.workFilter=null;
    else v.workFilter={key:v.workFilter.key.slice(0,200),text:v.workFilter.text.slice(0,240)};
    if(!v.workSort||typeof v.workSort.key!=='string'||!['asc','desc'].includes(v.workSort.direction))v.workSort=null;
    v.orders=Object.fromEntries(["table","classic","calendar","weekdays"].map(key=>[key,orderKeys(v.orders?.[key])]));
    if(!['small','normal','large'].includes(v.cardSize))v.cardSize='normal';
    if(!['auto','time','project','people','resources','department','status','hours'].includes(v.cardDetail))v.cardDetail='auto';
    if(!['fixed','project','department','person','status','priority'].includes(v.cardColour))v.cardColour='project';
    v.zoom=[100,125,150,200].includes(Number(v.zoom))?Number(v.zoom):100;
    v.savedViews = Array.isArray(v.savedViews) ? v.savedViews : [];
    v.leftWidth = Math.max(180, Math.min(600, Number(v.leftWidth) || 280));
    return v;
  }
  const reader = W.CWSPlanboardReader;
  const reading = () => reader?.viewer() === true;
  let editorView = null, readerBusy = () => false, actionKey;
  // Keep the mobile projection private to this frame, including its zoom.
  // Never write a simplified layout back into the user's saved desktop view.
  function syncReader() {
    if (!reading()) {
      if (editorView) {
        view = {...editorView,date:view.date};
        editorView = null;
        document.querySelector("dialog.dp-reader-sheet")?.close();
      }
      return;
    }
    if (!editorView) {
      editorView = view;
      view = {...view,cardSize:"normal",cardDetail:"auto"};
      closeContext();
      // The root survives renders. Remove handlers from a previous editor.
      for (const event of ["click","change","input","dblclick","contextmenu","keydown","pointerdown","dragstart","dragover","drop","dragend","dragleave"]) root()["on"+event]=null;
    }
    view = {...view,layout:"board",panel:"",timeAxis:"top",mobilePresentation:"planning",
      groups:[view.lens==="work"?"project":view.lens],collapsed:[],cardColour:"project",
      contentZoom:Math.max(45,view.contentZoom)};
  }
  function mobileActions() {
    if (!reader || !W.parent.CWSMobileView) return;
    const canEdit = () => !!CP()?.canEdit?.() && !api()?.getCurrentUser?.()?.supportReadOnly && !W.parent.CWSCompany?.get?.()?.supportSession;
    const key = [reading(),canEdit(),canPublishBoard()].join("/");
    if (actionKey===key) return;
    actionKey=key;
    const period = value => {
      setState({layout:"board",scale:value==="day"?"detail":"day",datedPeriod:value==="day"?"":value,periodDays:0});
      const area=root().querySelector("[data-dp-scroll]");
      if(area)area.scrollLeft=0;
    };
    const zoom = direction => W.CWSPlanboardPresentation.action(`content-zoom-${direction}`);
    W.CWSMobileActions = {
      canEdit,
      today:()=>{
        const date=today();
        setState({date});
        const area=root().querySelector("[data-dp-scroll]");
        if(!area)return;
        const cell=area.querySelector('[data-slot-date="'+date+'"]');
        const axis=area.querySelector(".dp-axis");
        area.scrollLeft=cell && axis ? cell.getBoundingClientRect().left-axis.getBoundingClientRect().left : 0;
      },
      zoomIn:()=>zoom("in"),
      zoomOut:()=>zoom("out"),
      day:()=>period("day"), week:()=>period("week"), month:()=>period("month"),
      print:()=>reading()?invoke("print",null):root().querySelector('[data-action="print"]')?.click(),
      filters:()=>reading()?reader.filters(toolbar):root().querySelector('[data-action="filters"]')?.click(),
      ...(reading()?{
        settings:()=>reader.settings(cardControls(),showWeekends(),view.darkMode),
        legend:()=>reader.legend(lastItems,projectName,cardAppearance)
      }:{}),
      ...(canPublishBoard()?{share:publishBoard}:{})
    };
    W.parent.dispatchEvent(new CustomEvent("cws:mobile-actions"));
  }
  function saveView(patch = {}) {
    if (reading()) return;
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
    if(patch.layout==="split"){try{W.localStorage.setItem(presetStorageKey()+":split-r10","chosen");}catch{}}
    const current=view||initialState(),nextKey=(patch.lens||current.lens)+"|"+(patch.layout||current.layout);
    if(Object.hasOwn(patch,"timeAxis"))patch={...patch,timeAxes:{...current.timeAxes,...patch.timeAxes,[nextKey]:patch.timeAxis}};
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
  function canEdit(item) { return !editorView && view?.layout !== "monitor" && !!CP()?.canEditDepartment?.(item?.departmentId ?? view.departmentId ?? ""); }
  function projectName(id) { const p = appState().projects?.byId?.[id]; return p ? [p.nr, p.name].filter(Boolean).join(" · ") || id : id || t("Zonder project"); }
  function resourceName(id) { return resourceById.get(String(id))?.name || id || t("Niet toegewezen"); }
  function resourceIds(item) {
    return [...new Set([...(item.resourceBookings || []).map(r => r.resourceId), ...(item.equipmentIds || []), ...(item.toolIds || []), ...(item.vehicleIds || []), ...(item.workspaceIds || [])].map(String).filter(Boolean))];
  }
  const teamModel=()=>W.CWSPlanboardTeams||W.parent?.CWSPlanboardTeams;
  const activeTeams=()=>M().crews(appState()).filter(team=>team.active!==false&&!team.archived&&!team.deleted&&!team.deletedAt);
  const teamSnapshots=item=>(item.teamSnapshots||[]).filter(snapshot=>(item.teamIds||[]).includes(snapshot.teamId));
  function teamCatalogue(){const rows=new Map(activeTeams().map(team=>[String(team.id),{...team,type:"team"}]));for(const item of allItems)for(const snapshot of teamSnapshots(item))rows.set(snapshot.teamId,{...snapshot,id:snapshot.teamId,type:"team",active:rows.has(snapshot.teamId),departmentId:item.departmentId});return [...rows.values()];}
  function employeeIds(item) { return [...new Set((item.employeeIds || []).map(String))]; }
  function phaseName(item) {
    return item.phase || item.phaseName || phasesByTask.get(`${item.projectId}/${item.ganttTaskId}`) || deptName(item.departmentId);
  }
  let hoursContext, currentRenderContext;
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
    return item.hours==null?null:Math.max(0, Number(item.hours || 0) - M().assignedHours(appState(), item, hoursContext));
  }
  function overbookingIssue(item) {
    // An acknowledgement is audit history, not proof that the conflict still
    // exists. Check all affected rows together, once per unfiltered snapshot.
    if (!currentRenderContext.overbookingIssues) {
      const flagged = allItems.filter(row => row.overbooking);
      const check = M().validate(appState(), flagged);
      const active = new Map();
      for (const warning of check.warnings) {
        if (warning.overridden) active.set(warning.itemId, warning);
      }
      // A new unacknowledged conflict takes precedence over an old approval.
      for (const error of check.errors) {
        if (M().SOFT_OVERBOOKING_CODES.includes(error.code)) active.set(error.itemId, error);
      }
      currentRenderContext.overbookingIssues = active;
    }
    return currentRenderContext.overbookingIssues.get(item.id);
  }
  function issues(item) {
    if (issueCache.has(item)) return issueCache.get(item);
    const out = [];
    const required = Number(item.requiredPeople || 0);
    if (item.hours==null) out.push(t("Uren niet ingesteld"));
    if (required > employeeIds(item).length) out.push(`${required - employeeIds(item).length} ${t("persoon nodig")}`);
    if (!item.startTime || !item.endTime) out.push(t("Tijd instellen"));
    else if (!out.length && missingHours(item) > 1e-6) out.push(t("Een deel van de benodigde mensuren is nog niet toegewezen."));
    for (const r of item.requirements || []) {
      if(r.type==="certificate"){
        const absent=M().missingCertificate(item,r.label,resourceById);
        if(!item.employeeIds.length||absent.length)out.push([r.label,...absent.map(resourceName)].join(" · "));
      }else if(!["ready","available","confirmed","done","gereed","beschikbaar","bevestigd","not_required"].includes(String(r.status||"").toLowerCase()))out.push(r.label||t("Voorwaarde controleren"));
    }
    if (item.overbooking) {
      const issue = overbookingIssue(item);
      if (issue?.overridden) out.push([t("Bewuste overboeking"), issue.acknowledgedBy, issue.reason].join(" · "));
      else if (issue) out.push(issue.message);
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
  let mineCache={resources:null,email:"",ids:[]};
  function myResourceIds() {
    const identity=W.parent?.CWSCompany?.get?.()||W.CWSCompany?.get?.(), user=api()?.getCurrentUser?.()||{};
    if(identity?.supportSession||user.supportReadOnly)return [];
    const email=String(identity?.email||user.email||"").trim().toLowerCase();
    if(mineCache.resources!==allResources||mineCache.email!==email)mineCache={resources:allResources,email,ids:email?allResources.filter(resource=>resource.active!==false&&isPerson(resource)&&String(resource.email||"").trim().toLowerCase()===email).map(resource=>String(resource.id)):[]};
    return mineCache.ids;
  }
  function matches(item, includeRange = true, departmentFilter = view.departmentId, groups = view.layout === "board" ? view.groups : [], destinationStock = false) {
    // Exclude other periods before resolving resources, teams and conflicts.
    // Backlog and print callers can deliberately request the entire range.
    if (includeRange && (!item.date || item.date < lastRange.start || item.date > lastRange.end)) return false;
    if (includeRange && hideWeekend() && isWeekend(item.date)) return false;
    // A regenerated Gantt cache includes explicit zero-day allocations. They do
    // not extend a booking or create extra resize targets in the daily views.
    if (item.source === "gantt" && item.hoursSource === "task-day-override" && item.hours === 0 &&
        !item.startTime && !item.endTime && !item.employeeIds?.length && !item.resourceBookings?.length) return false;
    if (!deptMatch(item.departmentId, departmentFilter)) return false;
    if (view.projectId && String(item.projectId) !== view.projectId) return false;
    const ids = resourceIds(item), people = employeeIds(item);
    if (view.myPlanning && !people.some(id=>myResourceIds().includes(id))) return false;
    const teams=teamSnapshots(item);
    if(!destinationStock && view.resourceType==="team"){
      if (!teams.length) return false;
      if (teams.length && view.resourceId && !teams.some(team=>team.teamId===view.resourceId)) return false;
    }
    else if(!destinationStock){if(view.resourceId&&!ids.includes(view.resourceId)&&!people.includes(view.resourceId))return false;
      if(view.resourceType==="employee"&&!people.length)return false;
      if(view.resourceType&&view.resourceType!=="employee"&&!ids.some(id=>resourceCategory(resourceById.get(id))===view.resourceType))return false;}
    if (view.status === "unassigned" && item.startTime && item.endTime && people.length &&
        people.length >= Number(item.requiredPeople || 0) && missingHours(item)!==null && missingHours(item) <= 1e-6) return false;
    if (view.status === "attention" && !issues(item).length) return false;
    if (view.status === "released" && item.releaseStatus !== "released") return false;
    if (view.query) {
      const hay = [item.title, item.notes, projectName(item.projectId), phaseName(item), deptName(item.departmentId), ...people.map(resourceName), ...ids.map(resourceName),...teams.map(team=>team.name)].join(" ").toLocaleLowerCase();
      if (!hay.includes(view.query.toLocaleLowerCase())) return false;
    }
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
  function resourceCategory(resource) { return resource?.customType ? `custom:${resource.customType}` : resourceType(resource); }
  function resourceDept(resource) { return resource?.departmentId || resource?.dept || resource?.department || ""; }
  function resourceInDepartment(resource) {
    const department = resourceDept(resource);
    if (resource.type !== "team" || department || !view.departmentId) return deptMatch(department);
    // New teams can have members in the department before their first booking.
    const belongs = id => deptMatch(resourceDept(resourceById.get(id)));
    return resource.employeeIds?.some(belongs) || resource.resourceBookings?.some(booking=>belongs(booking.resourceId));
  }
  function isPerson(resource) { return ["employee", "person", "medewerker"].includes(resourceType(resource)); }
  function isMachine(resource) { return resourceType(resource) === "machine"; }
  function typeLabel(type) { return String(type).startsWith("custom:") ? String(type).slice(7) : t(({ employee: "Medewerker", person: "Medewerker", equipment: "Materieel", machine: "Machine", tool: "Gereedschap", vehicle: "Voertuig", workspace: "Werkplek", room: "Ruimte", space: "Ruimte", consumable: "Verbruiksmiddel", material: "Materiaal", document: "Document", service: "Dienst", external: "Externe inzet", team: "Ploeg", resource: "Middel" })[type] || type); }
  function range() {
    let start = view.date, end = view.date, count = 1, minWidth = 900;
    if (view.scale === "day") { start = monday(view.date); end = addDays(start, 27); count = 28; minWidth = 840; }
    if (view.scale === "week") { start = monday(view.date); end = addDays(start, 111); count = 16; minWidth = 960; }
    if (view.scale === "month") { const d = asDate(view.date); d.setUTCDate(1); start = iso(d); d.setUTCMonth(d.getUTCMonth() + 12); end = addDays(iso(d), -1); count = 12; minWidth = 960; }
    if (view.datedPeriod === "week" && (view.layout === "classic" || view.layout==="board" && view.scale==="day")) {start=monday(view.date);end=addDays(start,6);}
    if (view.datedPeriod === "month" && (view.layout === "calendar" || view.layout==="board" && view.scale==="day")) {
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
    // Extend the preferred window when needed so existing work stays visible.
    let startMinute = view.dayStart*60, endMinute = view.dayEnd*60;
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
    if (view.scale === "detail") return { date: view.date, minute: Math.max(0, Math.min(1440-view.timeStep, Math.round((lastRange.startMinute + fraction * (lastRange.endMinute - lastRange.startMinute)) / view.timeStep) * view.timeStep)) };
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
    const display=button("Volledig scherm","view-fullscreen");
    if(!['calendar','board','split','kanban'].includes(view.layout))return copy+display;
    const zoom=['board','split'].includes(view.layout)?cardSelect('zoom','Tijdlijnzoom',[['100','100%'],['125','125%'],['150','150%'],['200','200%']]):'';
    return cardSelect('cardSize','Kaartgrootte',[['small','Compact'],['normal','Normaal'],['large','Uitgebreid']])+
      cardSelect('cardDetail','Kaartinhoud',[['auto','Automatisch'],['time','Tijd'],['project','Project'],['people','Mensen'],['resources','Middelen'],['department','Afdeling'],['status','Status'],['hours','Uren']])+
      cardSelect('cardColour','Kleur per',[['fixed','Vaste kleur'],['project','Project'],['department','Afdeling'],['person','Medewerker'],['status','Status'],['priority','Prioriteit']])+zoom+display;
  }
  function cardAppearance(item,mode=view.cardColour) {
    if(mode==='fixed')return '';
    const key=({project:item.projectId,department:item.departmentId,person:employeeIds(item)[0],status:item.releaseStatus||item.status,
      priority:item.priority||item.staffPlan?.priority||(issues(item).length?'attention':'normal')})[mode];
    if(!key)return '';
    const palette=['#40742f','#16639c','#8553bb','#3145aa','#1965db','#008073','#a45a08','#b34969'];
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
  function axisSwitchButton(){return `<button type="button" class="dp-btn" data-action="swap-axis" aria-pressed="${view.timeAxis==='left'}" title="${esc(t(view.timeAxis==='left'?'Tijd links':'Tijd boven'))}">${axisSwitchIcon()}<span>${esc(t('Assen wisselen'))}</span><small class="dp-axis-direction">${esc(t(view.timeAxis==='left'?'Tijd links':'Tijd boven'))}</small></button>`;}
  function canPublishBoard(){const user=api()?.getCurrentUser?.()||{},identity=W.parent?.CWSCompany?.get?.();return user.role==="admin"&&user.accessScope==="company"&&!user.supportReadOnly&&!identity?.supportSession&&!appState().meta?.fictitious;}
  let publicationRequest;
  async function publishBoard(){
    if(!canPublishBoard())return;
    const frame=W.frameElement,company=W.parent.CWSCompany,identity={...company.get()},active=()=>(!frame||frame.contentWindow===W)&&company.get()?.companyId===identity.companyId&&company.get()?.email===identity.email&&canPublishBoard();
    try{
      if(!W.CWSBoardPublication||!W.CWSBoardFields){
        if(!W.CWSBoardGrid?.preparePublication)throw Error(t("De aanvraag is niet gelukt."));
        try{await W.CWSBoardGrid.preparePublication();}
        catch(error){if(active())notify(error.message,true);return;}
        if(!active())return;
      }
      if(!await api().persistNow("planboard_publication_prepare")||api().hasPendingChanges?.())throw Error(t("Sla de bestaande wijzigingen eerst centraal op."));
      if(!active())return;
      const work=["work-stock","work-sequence"].includes(view.layout),data=work?W.CWSPlanboardWork.exportRows():null;
      const ids=work?data.items.map(row=>String(row.id)):(!editorView && selected.size?lastItems.filter(row=>selected.has(String(row.id))):lastItems).map(row=>String(row.id));
      if(!ids.length)return notify(t("Geen werkzaamheden binnen deze selectie om te delen."),true);
      const keys=["date","lens","projectId","departmentId","status","query","workOwner","workStatus","myPlanning","timeAxis","weekend","workSort",...(work?["workFilter"]:[]),...(view.layout==="work-stock"?[]:["resourceId","resourceType"])],filters=Object.fromEntries(keys.filter(key=>view[key]!==undefined&&view[key]!==null).map(key=>[key,clone(view[key])]));
      filters.periodStart=lastRange.start;filters.periodEnd=lastRange.end;filters.columns=work?data.columns.map(column=>column.key):view.columns.slice();
      const source={kind:work?view.layout:"dayplanning",stateVersion:api().getRemoteVersion(),lang:L.get?.()||"nl",view:filters,ids},signature=JSON.stringify(source);
      if(publicationRequest?.signature!==signature)publicationRequest={signature,requestId:crypto.randomUUID()};
      const request=async(path,body)=>{if(!active())throw Error(t("De bedrijfsomgeving is gewijzigd."));const response=await company.fetch(path,{method:body?"POST":"GET",cache:"no-store",headers:{"Content-Type":"application/json"},...(body?{body:JSON.stringify(body)}:{})});const result=await response.json();if(!response.ok)throw Error(result.error||t("De aanvraag is niet gelukt."));if(!active())throw Error(t("De bedrijfsomgeving is gewijzigd."));return result;};
      const result=await request("/api/planboard-revisions",{action:"prepare-workboard",requestId:publicationRequest.requestId,source});
      publicationRequest=null;
      W.CWSBoardPublication.open({board:result.board,owner:document.body,email:identity.email,api:request,contextValid:active,visible:result.board.document.rows.map((_,index)=>index),picked:null});
    }catch(error){notify(error.message,true);}
  }
  function toolbar() {
    const st = appState(), departments = api()?.departments?.list?.(st) || [], edit = view.layout !== "monitor" && CP()?.canEdit?.();
    const user = api()?.getCurrentUser?.() || {}, company = W.CWSCompany?.get?.() || W.parent?.CWSCompany?.get?.();
    const materialPlanning = !st.meta?.fictitious && user.accessScope === "company" && !user.supportReadOnly && !company?.supportSession && ["admin", "planner", "viewer"].includes(user.role);
    const departmentTabs = `<button type="button" class="dp-btn dp-department ${!view.departmentId ? "active" : ""}" data-department="">${esc(t("Alle afdelingen"))}</button>` + departments.map(d => `<button type="button" class="dp-btn dp-department ${deptId(d.id) === deptId(view.departmentId) ? "active" : ""}" data-department="${esc(d.id)}">${esc(d.name || d.label || d.id)}</button>`).join("");
    const scales = [["detail", "Uurdetail"], ["day", "Dag · 4 weken"], ["week", "Week · 16 weken"], ["month", "Maand · 1 jaar"]].map(([key, label]) => `<button type="button" class="dp-btn dp-scale ${view.scale === key && !view.datedPeriod && !view.periodDays ? "active" : ""}" data-scale="${key}" aria-pressed="${view.scale === key && !view.datedPeriod && !view.periodDays}">${esc(t(label))}</button>`).join("");
    // Resources and people are categories within the same Inzetplanning.
    // Keep saved resource lenses compatible while exposing two viewpoints.
    const lenses = [["work", "Projectplanning"], ["people", "Inzetplanning"]].map(([key, label]) => {
      const active=key==="work"?view.lens==="work":view.lens!=="work";
      return `<button type="button" class="dp-btn ${active ? "active" : ""}" data-lens="${key}" aria-pressed="${active}">${objectIcon(key==="work"?"project":"team")}${esc(t(label))}</button>`;
    }).join("");
    const projects = (st.projects?.order || Object.keys(st.projects?.byId || {})).map(id => `<option value="${esc(id)}" ${view.projectId === String(id) ? "selected" : ""}>${esc(projectName(id))}</option>`).join("");
    const types = [...new Set([...allResources.map(resourceCategory),...(teamCatalogue().length?["team"]:[])])].sort().map(type => `<option value="${esc(type)}" ${view.resourceType === type ? "selected" : ""}>${esc(typeLabel(type))}</option>`).join("");
    const themeLabel=esc(t("Donkere modus"));
    const themeButton=`<button type="button" class="dp-btn" data-action="dark-mode" aria-pressed="${view.darkMode}" aria-label="${themeLabel}" title="${themeLabel}"><span aria-hidden="true">◐</span><span>${themeLabel}</span></button>`;
    const clearAvailability = view.freeOnly ? `<button type="button" class="dp-btn active" data-action="clear-availability" title="${esc(t("Filters wissen"))}">${esc(lastRange.availabilityFilter || availabilityLabel(false))} ×</button>` : "";
    const resourceOptions = (view.resourceType==="team"?teamCatalogue():allResources).filter(r => r.active !== false && resourceInDepartment(r) && (!view.resourceType || resourceCategory(r) === view.resourceType)).map(r => `<option value="${esc(r.id)}" ${view.resourceId === String(r.id) ? "selected" : ""}>${esc(r.name || r.id)}</option>`).join("");
    const isList = ["work-stock","work-sequence"].includes(view.layout);
    const projectsFirst = view.layout === "work-stock" || (view.layout !== "work-sequence" && view.lens === "work");
    const period = view.scale === "detail" ? "day" : view.periodDays===7 && view.date===monday(view.date) ? "week" : view.datedPeriod;
    const perspectiveLabel = projectsFirst ? t("Projectplanning") : t("Inzetplanning");
    const choose = (key, label, active) => `<button type="button" class="dp-btn" data-presentation="${key}" aria-pressed="${active}">${esc(t(label))}</button>`;
    const periods = [["day","Dag"],["week","Week"],["month","Maand"]].map(([key,label]) =>
      `<button type="button" class="dp-btn" data-period="${key}" aria-pressed="${view.layout==="board"&&period===key}">${esc(t(label))}</button>`).join("");
    const currentDepartment = departments.find(d => deptId(d.id) === deptId(view.departmentId));
    const departmentName = currentDepartment?.name || currentDepartment?.label || t("Alle afdelingen");
    const weekly=projectWeek();
    const layoutPicker=`<select class="dp-select" data-dp="layout" aria-label="${esc(t("Planbordweergave"))}">${layouts().map(([key,label])=>`<option value="${key}" ${view.layout===key?"selected":""}>${esc(R02()?.t(label)||t(label))}</option>`).join("")}</select>`;
    const heading = period==="week" && view.layout==="board" ? `${t("Week")} ${week(view.date).week} · ${periodTitle()}` : periodTitle();
    return `<header class="dp-header dp-r10${weekly?" dp-week-tools":""}${moreOpen?" more-open":""}">
      <div class="dp-toolbar dp-subnav">
        <div class="dp-lenses" role="group" aria-label="${esc(t("Planningstype"))}">${lenses}</div>
        <div class="dp-mode" role="group" aria-label="${esc(perspectiveLabel)}">
          ${choose("board","Planning",view.layout==="board")}
          ${projectsFirst?choose("work-stock","Werkvoorraad",isList):choose("work-sequence","Volgorde",isList)}
        </div>
        ${weekly?layoutPicker:""}
        <div class="dp-grow"></div>
        ${edit ? (window.parent.document.getElementById("globalSave")?.getClientRects().length?"":button("Opslaan","manual-save",'data-r03-save="true" aria-label="'+esc(t('Opslaan'))+' · '+esc(t('Planbord'))+' (Ctrl+S)"'))+button("Ongedaan", "undo", api()?.canUndo?.() ? "" : "disabled") + button("Opnieuw", "redo", api()?.canRedo?.() ? "" : "disabled") : ""}
        ${edit?button("+ Inplannen","add-assignment","","primary"):""}
        ${canPublishBoard()?button("Delen en revisies", "publish-board"):""}
        ${button("Afdrukken", "print", "data-print-current")}
        ${personalWarning?button("Persoonlijke weergave herladen","reload-personal"):""}
        ${boardDensityButton()}
        <button class="dp-btn" type="button" data-action="more-r05" aria-controls="dpMoreActions" aria-expanded="${moreOpen}">${esc(t("Meer"))}<span aria-hidden="true">⌄</span></button>
      </div>
      <div class="dp-toolbar dp-primary-dates">
        <div class="dp-periods" role="group" aria-label="${esc(t("Periode"))}" ${isList?"hidden":""}>${periods}</div>
        <h2 ${isList?"hidden":""}>${esc(heading)}</h2>
        ${button("Vandaag", "today")}${button("‹", "prev", `aria-label="${esc(t("Vorige periode"))}"`)}<input type="date" class="dp-input" data-dp="date" aria-label="${esc(t("Datum"))}" value="${esc(view.date)}">${button("›", "next", `aria-label="${esc(t("Volgende periode"))}"`)}
        <div class="dp-grow"></div>
        <select class="dp-select dp-department-quick" data-dp="departmentId" aria-label="${esc(t("Afdeling"))}" title="${esc(departmentName)}">
          <option value="">${esc(t("Alle afdelingen"))}</option>
          ${departments.map(d=>`<option value="${esc(d.id)}" ${deptId(d.id)===deptId(view.departmentId)?"selected":""}>${esc(d.name||d.label||d.id)}</option>`).join("")}
        </select>
        <input class="dp-input dp-search" type="search" data-dp="query" data-testid="dp-search" value="${esc(view.query)}" placeholder="${esc(t("Zoek project, werk, mens of middel…"))}" aria-label="${esc(t("Zoeken"))}">${button("Filters", "filters", `aria-expanded="${!!view.filtersOpen}" title="${esc(t("Filters"))}"`)}${clearAvailability}
        ${button("Kolommen", "columns", `title="${esc(t("Kolommen"))}"`)}
      </div>
      <div class="dp-toolbar dp-view-tools">
        ${weekly?"":layoutPicker}
        ${["board","split"].includes(view.layout)?axisSwitchButton():""}
        ${W.CWSPlanboardPresentation?.controls(view)||""}
      </div>
      <div id="dpMoreActions" class="dp-more-tools">
        <div class="dp-toolbar dp-admin-actions">${themeButton}<div class="dp-departments" role="group" aria-label="${esc(t("Afdeling"))}">${departmentTabs}</div>
          ${materialPlanning?`<a class="dp-btn" href="/materiaalplanning/?lang=${esc(L.get?.()||'nl')}" target="_blank" rel="noopener">CWS Materiaal ↗</a>`:''}${dialogs()?.canRequestStaff?.()?button("Personeelsaanvragen","staff-requests"):""}${button("Werknemers", "employee-manager", 'aria-haspopup="dialog"')}${dialogs()?.canManageEmployees?.()?button("+ Werknemer","add-person"):""}${button("Middelen", "resource-manager", 'aria-haspopup="dialog"')}${dialogs()?.canManageResources?.()?button("+ Middel","add-resource"):""}
        </div>
        <div class="dp-toolbar dp-extra-actions">
          <div class="dp-scales" role="group" aria-label="${esc(t("Schaal"))}">${scales}<button type="button" data-hour-r04>◷ ${esc(t("Uren"))}</button></div>
          ${button("Vrije periode","custom-range",`aria-pressed="${!!view.periodDays}"`)}
          ${button("Weekend","weekend",`aria-pressed="${showWeekends()}"`)}
          ${button("Capaciteit","capacity")}
          ${CP()?.canEdit?.()?button("Importeren","smart-import"):""}${button("CSV","export-csv",`aria-label="${esc(t("Exporteer lijst naar CSV"))}"`)}
        </div>
        <div class="dp-toolbar dp-saved-actions">
          ${button("Weergave opslaan", "save-view")}${button("Weergaven beheren", "manage-views")}
          ${button("Mijn planning", "my-planning",`aria-pressed="${view.myPlanning}"`)}<select class="dp-select" data-dp="start-view" aria-label="${esc(t("Startindeling"))}"><option value="">${esc(t("Startindeling"))}</option>${[["engineering","Engineering"],["workshop","Werkplaats"],["installation","Montage"],["reset","Standaardweergave herstellen"]].map(([key,label])=>`<option value="${key}">${esc(t(label))}</option>`).join("")}</select>${materialPlanning?button("Bedrijfsplanborden","company-boards"):""}<select class="dp-select dp-saved-view" data-dp="preset" aria-label="${esc(t("Opgeslagen weergave"))}"><option value="">${esc(t("Opgeslagen weergaven"))}</option>${view.savedViews.map((v, i) => `<option value="${i}">${esc(v.name)}</option>`).join("")}</select>
        </div>
      </div>
      <div class="dp-filters" ${view.filtersOpen ? "" : "hidden"}><label>${esc(t("Project"))}<select class="dp-select" data-dp="projectId"><option value="">${esc(t("Alle projecten"))}</option>${projects}</select></label><label>${esc(t("Type middel"))}<select class="dp-select" data-dp="resourceType"><option value="">${esc(t("Alle typen"))}</option>${types}</select></label><label>${esc(t("Mens of middel"))}<select class="dp-select" data-dp="resourceId"><option value="">${esc(t("Iedereen / alle middelen"))}</option>${resourceOptions}</select></label><label>${esc(t("Status"))}<select class="dp-select" data-dp="status">${[["all", "Alle statussen"], ["unassigned", "Nog in te plannen"], ["attention", "Aandacht nodig"], ["released", "Vrijgegeven"]].map(([value, label]) => `<option value="${value}" ${view.status === value ? "selected" : ""}>${esc(t(label))}</option>`).join("")}</select></label><label><input type="checkbox" data-dp="freeOnly" ${view.freeOnly?"checked":""}> ${esc(t("Alleen beschikbare resources"))}</label><label>${esc(t("Van"))}<input class="dp-input" type="time" data-dp="freeFrom" value="${esc(view.freeFrom||"")}"></label><label>${esc(t("Tot"))}<input class="dp-input" type="time" data-dp="freeTo" value="${esc(view.freeTo||"")}"></label><small>${esc(t("Planning op de gekozen dag. Controleer externe reserveringen en transport in Materiaalplanning."))}</small>${cardControls()}${button("Filters wissen", "clear-filters")}</div>
      <div class="dp-notice" role="status" aria-live="polite" hidden></div></header>`;
  }
  function metricBar() {
    const st=appState(), {start,end}=lastRange, options={context:hoursContext,skipWeekend:hideWeekend()};
    const teamMode=view.resourceType==="team", single=!teamMode && resourceById.get(view.resourceId);
    // Only the two demand counters use metrics(). Passing a full year here
    // would calculate every roster twice. The rows below cover the full range.
    const result=single?null:M().metrics(st,lastItems,null,{...options,departmentId:view.departmentId,roster:false});
    const equipment=single?!isPerson(single):!teamMode && !!view.resourceType && view.resourceType!=="employee";
    const teams=teamMode?activeTeams().filter(team=>!view.resourceId || team.id===view.resourceId):[];
    const members=new Set(teams.flatMap(team=>team.employeeIds || []));
    // A saved team can have changed since the booking. Count the people on
    // the booking once, even if they are also shown on a separate row.
    if(teamMode)for(const item of lastItems)for(const team of teamSnapshots(item)){
      if(!view.resourceId || team.teamId===view.resourceId)for(const id of team.employeeIds || [])members.add(id);
    }
    const mine=view.myPlanning?new Set(myResourceIds()):null;
    const resources=single?[single]:allResources.filter(r=>{
      if(r.active===false || !resourceInDepartment(r) || (view.freeOnly&&!available(r.id)))return false;
      if(teamMode)return members.has(r.id) && isPerson(r) && (!mine||mine.has(r.id));
      if(isPerson(r))return !equipment && (!mine||mine.has(r.id));
      return equipment?resourceCategory(r)===view.resourceType:!view.resourceType && view.lens==="resources";
    });
    // Switching lenses keeps the same people totals. The resources lens
    // also lists individual machines and pools in the workload panel.
    // Keep a bounded set of recently viewed ranges on the immutable render
    // context. A data, calendar or access change replaces the entire context.
    const ranges=currentRenderContext.workload ||= new Map();
    const key=JSON.stringify([start,end,options.skipWeekend]);
    if(!ranges.has(key)){
      if(ranges.size>=6)ranges.delete(ranges.keys().next().value);
      ranges.set(key,new Map());
    }
    const cache=ranges.get(key), visible=new Set(lastItems);
    const details=resources.map(resource=>workloadRow(st,resource,options,visible,cache));
    const rows=equipment?details:details.filter(row=>row.person);
    const total=workloadTotal(rows);
    const conflicts=details.flatMap(row=>row.conflicts).sort((a,b)=>a.date.localeCompare(b.date));
    const unit=rows[0]?.unit || (equipment?t("uur"):t("mensuren"));
    const scope=single?.name || (teamMode && view.resourceId && teams[0]?.name) ||
      (view.resourceType?typeLabel(view.resourceType):equipment?t("Middelen"):t("Mensen"));
    const metric=(key,label,value,units=unit)=>`<span>${esc(t(label))} <strong data-testid="dp-metric-${key}">${value==null?esc(t("Onbekend")):number(value)}</strong>${value==null?"":units===t('mensuren')?' <span class="dp-hours-unit">'+esc(units)+'</span>':' '+esc(units)}</span>`;
    const period=periodTitle();
    const planned=total?.planned, selected=total?.selected;
    const filtered=rows.some(row=>row.filtered);
    const warning=conflicts.length?`<button class="dp-load-alert" type="button" popovertarget="dp-workload" data-testid="dp-day-conflicts"><span aria-hidden="true">⚠</span> <b>${esc(t("Dagconflict"))}</b> · ${esc(workloadAlert(conflicts[0]))}${conflicts.length>1?` (+${conflicts.length-1})`:""}</button>`:"";
    const primary=total?`<div class="dp-load-values">
      <div>${metric("roster","Beschikbaar",total.available)}</div>
      <div>${metric("planned","Ingepland",planned)}</div>
      <div class="${total.free<0?"dp-load-deficit":total.free>0?"dp-load-surplus":""}">${single?`<span class="dp-load-label">${esc(t("Verschil"))} · </span>${metric("free","Vrij",total.free)}`:metric("free","Verschil",total.free)}</div>
    </div>`:`<b>${esc(rows.some(row=>row.load)?t("Bekijk de uren per middel"):t("Geen urenrooster"))}</b>`;
    const note=total && (planned==null || total.available==null)?`<span class="dp-load-incomplete">${esc(t("Onvolledig"))}${planned==null && total.knownPlanned>0?` · ${number(total.knownPlanned)} ${esc(unit)} ${esc(t("bekend"))}`:""}</span>`:"";
    const selection=filtered && total?`<span data-testid="dp-metric-selection">${selected==null?esc(t("Onbekend")):number(selected)+" "+esc(unit)} ${esc(t("in deze selectie"))}</span>`:"";
    const demand=single?"":`<div class="dp-load-demand">${metric("required","Benodigd",result.requiredHours,t("mensuren"))} · ${metric("unassigned","Nog toe te wijzen",result.unassignedHours,t("mensuren"))}</div>`;
    return `<div class="dp-metrics dp-load" aria-label="${esc(t("Uren per mens of middel"))}">
      ${primary}
      <div class="dp-load-scope"><b>${esc(scope)}</b><span class="dp-scope-period"> · ${esc(period)}</span><div>${single||filtered?esc(t("Alle boekingen in deze periode"))+" · ":""}<span class="dp-small">${esc(bookingCount(lastItems.length))}${single?" "+esc(t("zichtbaar")):""}</span></div></div>
      <div class="dp-load-meta">${note}${selection}${demand}</div>
      <button type="button" class="dp-btn dp-load-toggle" popovertarget="dp-workload">${esc(t("Werkdruk"))}</button>${warning}
    </div>${workloadPanel(details,conflicts,period)}`;
  }
  function workloadRow(st,resource,options,visible,cache){
    const {start,end}=lastRange;
    if(!cache.has(resource)){
      const indexKey=JSON.stringify([isPerson(resource)?"employee":"resource",resource.id]);
      const bookings=(hoursContext.bookings.byResource.get(indexKey)||[]).filter(item=>item.date>=start&&item.date<=end&&item.status!=="geannuleerd"&&(!options.skipWeekend||!isWeekend(item.date)));
      const load=M().resourceLoad(st,resource,bookings,start,end,options), conflicts=[];
      if(load){
        const byDay=new Map();
        for(const item of bookings){
          if(!byDay.has(item.date))byDay.set(item.date,[]);
          byDay.get(item.date).push(item);
        }
        for(const [date,items] of byDay){
          const day=start===end?load:M().resourceLoad(st,resource,items,date,date,options);
          if(day?.free<0 || items.some(item=>item.overbooking && overbookingIssue(item)?.resourceId===resource.id))conflicts.push({date,load:day});
        }
      }
      cache.set(resource,{bookings,load,conflicts});
    }
    const {bookings,load,conflicts}=cache.get(resource), selection=bookings.filter(item=>visible.has(item)), filtered=selection.length!==bookings.length;
    // Only cache all-booking loads. A filter affects the visible share on
    // every render, including a zero when all this person's work is hidden.
    const selected=load && filtered?(selection.length?M().resourceLoad(st,resource,selection,start,end,{...options,includeAvailability:false}).planned:0):load?.planned;
    const unit=load?.pooled?t("stukuren"):isPerson(resource)?t("mensuren"):t("uur"),name=resource.name||resource.id;
    return {name,unit,person:isPerson(resource),load,selected,filtered,conflicts:conflicts.map(entry=>({...entry,name,unit}))};
  }
  function workloadTotal(rows){
    if(!rows.length)return {available:null,planned:null,free:null,selected:null,knownPlanned:0};
    // A consumable has no hour roster. Piece-hours and machine-hours are
    // intentionally never converted into each other or into person-hours.
    if(rows.some(row=>!row.load || row.unit!==rows[0].unit))return null;
    const sum=values=>values.some(value=>value==null)?null:Math.round(values.reduce((acc,value)=>acc+value,0)*100)/100;
    return {
      available:sum(rows.map(row=>row.load.available)), planned:sum(rows.map(row=>row.load.planned)),
      free:sum(rows.map(row=>row.load.free)), selected:sum(rows.map(row=>row.selected)),
      knownPlanned:sum(rows.map(row=>row.load.planned??row.load.knownPlanned))
    };
  }
  function workloadAlert({date,name,unit,load}){
    return `${formatDate(date,{weekday:"short",month:"short"})} · ${name} · ${load?.planned==null?t("Onbekend"):number(load.planned)} / ${load?.available==null?t("Onbekend"):number(load.available)} ${unit}`;
  }
  function workloadPanel(rows,conflicts,period){
    const value=hours=>hours==null?esc(t("Onbekend")):number(hours);
    return `<section class="dp-workload" id="dp-workload" popover="auto" aria-label="${esc(t("Werkdruk"))}">
      <header><b>${esc(t("Werkdruk"))} · ${esc(period)}</b><button type="button" class="dp-btn" popovertarget="dp-workload" popovertargetaction="hide" aria-label="${esc(t("Werkdruk sluiten"))}">×</button></header>
      ${conflicts.map(issue=>`<button type="button" data-action="open-date" data-date="${esc(issue.date)}" class="dp-load-alert">${esc(t("Dagconflict"))} · ${esc(workloadAlert(issue))} →</button>`).join("")}
      <p>${esc(t("Alle boekingen in deze periode"))}</p>
      ${rows.map(({name,load,unit,filtered,selected})=>`<div class="dp-workload-row"><b>${esc(name)}</b>${load?`<div>${esc(t("Ingepland"))} / ${esc(t("Beschikbaar"))} · ${value(load.planned)} / ${value(load.available)} ${esc(unit)}${filtered?`<div>${value(selected)} ${esc(unit)} ${esc(t("in deze selectie"))}</div>`:""}</div><b class="${load.free<0?"dp-load-deficit":load.free>0?"dp-load-surplus":""}">${esc(t("Verschil"))} ${value(load.free)}</b>`:esc(t("Geen urenrooster"))}</div>`).join("")}
    </section>`;
  }
  function groupingBar() {
    return `<div class="dp-groupbar" data-group-drop="end"><span>${esc(t("Groepeer op"))}:</span>${view.groups.map(key => `<span class="dp-group-chip" draggable="true" data-group="${key}" tabindex="0" title="${esc(t("Sleep om de volgorde te veranderen. Alt+pijlen werkt ook."))}"><span class="dp-grip" aria-hidden="true">⠿</span>${esc(columnLabel(key))}<button type="button" data-action="remove-group" data-value="${key}" aria-label="${esc(t("Groep verwijderen"))}" ${view.groups.length < 2 ? "disabled" : ""}>×</button></span>`).join(`<span class="dp-chevron" aria-hidden="true">›</span>`)}<select class="dp-select dp-add-group" data-dp="addGroup" aria-label="${esc(t("Groep toevoegen"))}"><option value="">+ ${esc(t("Groeperen"))}</option>${columns.filter(([key]) => groupable.has(key) && !view.groups.includes(key)).map(([key, label]) => `<option value="${key}">${esc(t(label))}</option>`).join("")}</select><div class="dp-grow"></div>${button("Nog in te plannen", "backlog", `aria-pressed="${view.panel === "backlog"}"`)}${button("Mensen kiezen", "people-picker", `aria-pressed="${view.panel === "people"}"`)}${button("Middelen kiezen", "resources-picker", `aria-pressed="${view.panel === "resources"}"`)}</div>`;
  }
  // Keep the selection across filters and view changes so restoring the
  // original view restores the selection too. Rows outside the virtual
  // viewport are still part of the current view, collapsed rows are not.
  function selectionScope() {
    const visible = new Set();
    const mobileListActive = phoneMedia.matches && view.timeAxis !== "left" && view.mobilePresentation !== "planning";
    if (view.layout === "split" || (view.layout === "board" && !mobileListActive)) {
      for (const row of lastRows) for (const item of row.items) {
        const id=String(item.id);
        if (selected.has(id)&&!row.hiddenBookingIds?.has(id)) visible.add(id);
      }
    } else if (!["work-stock","work-sequence"].includes(view.layout)) {
      for (const item of lastItems) {
        const id=String(item.id);
        if (selected.has(id)) visible.add(id);
      }
    }
    return [...selected].filter(id => visible.has(id));
  }
  function hiddenSelectionWarning() {
    return lang("De selectie bevat verborgen boekingen. Pas de selectie aan.", "Your selection contains hidden bookings. Adjust the selection.", "Die Auswahl enthält ausgeblendete Buchungen. Auswahl anpassen.");
  }
  function selectionBar() {
    const items = allItems.filter(item => selected.has(String(item.id)));
    const editable = items.every(canEdit);
    const ids = items.map(item => String(item.id));
    if (!ids.length && !CP()?.canEdit?.()) return "";
    if (!ids.length) return `<div class="dp-selection-hint">${esc(t("Selecteer werk om te verplaatsen, te delen of af te drukken. Ctrl / Shift voor meerdere boekingen."))}</div>`;
    const visible = selectionScope(), hidden = ids.length - visible.length;
    let first="", last="";
    for (const {date} of items) {
      if (date && (!first || date < first)) first=date;
      if (date && date > last) last=date;
    }
    const dateLabel = day => formatDate(day, {month:"short",year:"numeric"});
    const period = !first ? "" : first === last ? dateLabel(first) : dateLabel(first) + " – " + dateLabel(last);
    const info = `<strong>${ids.length} ${esc(ids.length === 1 ? t("dagboeking geselecteerd") : t("dagboekingen geselecteerd"))}</strong>`;
    const range = `<span class="dp-selection-range">${esc(period)}</span>`;
    const bar = `<div class="dp-selectionbar" role="toolbar" aria-label="${esc(t("Acties voor selectie"))}">`;
    if (hidden) {
      const count = `${hidden} ${lang("verborgen", "hidden", "ausgeblendet")} · ${visible.length} ${lang("zichtbaar", "visible", "sichtbar")}`;
      const keep = visible.length ? button(lang("Alleen zichtbare behouden", "Keep visible only", "Nur sichtbare behalten"), "keep-visible") : "";
      return bar + `<span role="status" class="dp-selection-hidden">${esc(count)}</span>` + info + range + keep + button("Selectie opheffen", "clear-selection") + "</div>";
    }
    const editableSelection=editable&&items.every(item=>!item.locked);
    return bar + info + range + `${editable ? button("Bewerken / verplaatsen", "batch")+button("Naar ander project", "transfer") : ""}${editableSelection?button("Herhalen","repeat-series")+(ids.length>1?button("Productievolgorde toepassen","sequence"):""):""}${editable && dialogs()?.canSimulateMove?.() ? button("Verplaatsing simuleren", "simulate-move") : ""}${editable&&dialogs()?.canShare?.(items)?button("Delen / uitnodigen", "share"):""}${button("Selectie afdrukken", "print-selection")}${button("Selectie opheffen", "clear-selection")}<div class="dp-grow"></div><span class="dp-small">${esc(t("Ctrl / Cmd-klik of Shift-klik voor meerdere boekingen"))}</span></div>`;
  }
  function groupValues(item, key) {
    if (key === "project") return [{ id: String(item.projectId || "none"), name: projectName(item.projectId) }];
    if (key === "department") return [{ id: deptId(item.departmentId) || "none", name: deptName(item.departmentId) }];
    if (key === "phase") return [{ id: phaseName(item), name: phaseName(item) }];
    if (key === "activity") return [{ id: `${item.projectId || ""}/${item.ganttTaskId || item.title || item.id}`, name: item.title || t("Los werkpakket") }];
    if(key==="teams"){const teams=teamSnapshots(item).filter(team=>!view.resourceId||view.resourceType!=="team"||team.teamId===view.resourceId);return teams.map(team=>({id:team.teamId,name:team.name,resourceId:team.teamId,resourceKind:"teams"}));}
    const allIds = key === "people" ? employeeIds(item) : resourceIds(item);
    const filterSameKind = view.resourceId && (key === "people" ? isPerson(resourceById.get(view.resourceId)) : !isPerson(resourceById.get(view.resourceId)));
    const ids = allIds.filter(id => (!view.myPlanning || key!=="people" || myResourceIds().includes(id)) && (!view.freeOnly || available(id)) && (!filterSameKind || id === view.resourceId) && (key !== "resources" || !view.resourceType || resourceCategory(resourceById.get(id)) === view.resourceType));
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
          node.children.set(key, { key, parentKey:path, name: part.name, rank: rank < 0 ? node.children.size : rank, projectId:field==="project"?part.id:node.projectId||"",resourceId: part.resourceKind ? part.resourceId || "" : node.resourceId || "", resourceKind: part.resourceKind || node.resourceKind || "", depth, children: new Map(), items: [] });
        }
        put(item, key, depth + 1, node.children.get(key));
      }
    };
    for (const item of lastItems) put(item, "");
    const kind = view.groups.length === 1 ? view.groups[0] : "";
    if (["people", "resources","teams"].includes(kind)) {
      for (const r of kind==="teams"?teamCatalogue():allResources) {
        if (r.active === false || !resourceInDepartment(r) || (kind === "teams"?r.type!=="team":kind === "people" ? !isPerson(r) : isPerson(r))) continue;
        if (view.myPlanning && !myResourceIds().includes(String(r.id))) continue;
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
    const cell = (label, sub, start, end, attrs = "") => `<button type="button" class="dp-axis-cell" data-rest-day="${!!attrs&&!!CP()?.isNonWorkingDate?.(appState(),attrs)}" style="${attrs===today()?'box-shadow:inset 0 -3px #1875bd;background:#eaf5ff;':''}${timePosition(start,end)}" data-action="open-date" data-date="${esc(attrs)}" data-slot-date="${esc(attrs)}"><span>${esc(label)}</span><small>${esc(sub)}</small></button>`;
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
      const weekLabels=dates.length<=7 && view.timeAxis!=="left" && !phoneMedia.matches;
      dates.forEach((d,i)=>{
        const title=weekLabels?formatDate(d,{weekday:"long",month:undefined}):String(asDate(d).getUTCDate());
        const sub=weekLabels?formatDate(d,{day:undefined,year:"numeric"}):formatDate(d,{weekday:"short",day:undefined,month:undefined});
        lower+=cell(title,sub,i/count,(i+1)/count,d);
      });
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
  let gridMarkup=null;
  function gridBackground() {
    if(gridMarkup!==null)return gridMarkup;
    if (view.scale === "detail") return gridMarkup= `<div class="dp-grid-lines" style="--dp-cells:${(lastRange.endMinute - lastRange.startMinute) / 60}"></div>`;
    let html = "";
    if (view.scale === "day") for (let i = 0; i < lastRange.dates.length; i++) { const date = lastRange.dates[i]; if (CP()?.isNonWorkingDate?.(appState(), date)) html += `<span class="dp-nonworking" data-date="${esc(date)}" style="${timePosition(i/lastRange.count,(i+1)/lastRange.count)}" title="${esc(t("Niet-werkbare dag"))}"></span>`; }
    return gridMarkup=`${html}<div class="dp-grid-lines" style="--dp-cells:${lastRange.count}"></div>`;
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
    const step=view.timeStep;
    const fallback=Math.max(lastRange.startMinute,Math.min(480,lastRange.endMinute-step));
    const duration=Math.min(lastRange.endMinute-fallback,Math.max(step,Math.round((Number(item.hours)||1)*60/people/step)*step));
    return {start:fallback,end:fallback+duration};
  }
  function changeClock(item, delta, edge) {
    const clock = displayInterval(item);
    const start = clock.start + (edge === "end" ? 0 : delta);
    const end = clock.end + (edge === "start" ? 0 : delta);
    const next = { ...item, startTime: time(start), endTime: time(end) };
    if (start < 0 || end > 1440 || end <= start) next.shiftError = t("De eindtijd moet na de begintijd liggen, binnen dezelfde dag.");
    return next;
  }
  function projectWeek() {
    return view.layout==="board" && view.timeAxis==="top" && view.lens==="work" &&
      view.groups.length===1 && view.groups[0]==="project" && view.scale==="day" && (view.datedPeriod==="week" || view.periodDays===7);
  }
  // A repeated title or shared Gantt task does not link day bookings.
  // Keep only ranges made by stretching a bar together for resizing.
  function clusterItems(items) {
    if (view.scale === "detail") return items.map(item => ({ items: [item], start: item.date, end: item.date, minuteStart: minutes(item.startTime), minuteEnd: minutes(item.endTime) }));
    const ranges=new Map(),entries=[];
    for(const item of items){
      const key=item.rangeRootId && JSON.stringify([item.projectId,item.rangeRootId]);
      let entry=key && ranges.get(key);
      if(!entry) {
        entry={items:[],start:item.date,end:item.date};
        entries.push(entry);
        if(key) ranges.set(key,entry);
      }
      entry.items.push(item);
      if(item.date<entry.start)entry.start=item.date;
      if(item.date>entry.end)entry.end=item.date;
    }
    for (const range of ranges.values()) range.items.sort((a,b)=>a.date.localeCompare(b.date));
    return entries.sort((a,b)=>a.start.localeCompare(b.start)||
      String(a.items[0].startTime||"24:00").localeCompare(String(b.items[0].startTime||"24:00")));
  }
  const shortHour=()=>({de:"Std.",en:"h"}[L.get?.()]||"u");
  function weekHours(items) {
    let assigned=0,needed=0,hasDemand=false;
    const state=appState(),model=M();
    for(const item of items){
      if(item.status==="geannuleerd")continue;
      if(assigned!==null)assigned=model.effortKnown(state,item,hoursContext) ? assigned+model.assignedHours(state,item,hoursContext) : null;
      if(item.demandMode!=="reservation"){
        hasDemand=true;
        if(needed!==null)needed=item.hours==null || item.hours==="" || !Number.isFinite(Number(item.hours)) ? null : needed+Math.max(0,Number(item.hours));
      }
    }
    return {assigned,needed:hasDemand?needed:null,hasDemand};
  }
  function projectWeekLabel(row) {
    const project=appState().projects?.byId?.[row.projectId],totals=weekHours(row.items);
    const value=n=>n===null?t("Onbekend"):number(n);
    const summary=t("Ingepland")+" "+value(totals.assigned)+(totals.hasDemand?" / "+value(totals.needed):"")+
      (totals.assigned===null && totals.needed===null?"":" "+shortHour());
    const description=totals.hasDemand?t("Ingepland")+" / "+t("Benodigd")+" · "+t("mensuren"):t("Ingepland")+" · "+t("mensuren");
    const colour=cardAppearance(row.items[0],"project");
    const phases=[...new Set(row.items.map(phaseName).filter(Boolean))];
    const details=[project?.nr,...phases].filter(Boolean).join(" · ");
    return `<div class="dp-project-label" style="${colour}">
      <strong>${project?`<span data-project-details="${esc(row.projectId)}">${esc(project.name||row.name)}</span>`:esc(row.name)}</strong>
      <small title="${esc(details)}">${esc(details)}</small>
      <small class="dp-project-hours" title="${esc(description)}">${esc(summary)}</small>
    </div>`;
  }
  function dayDisclosure(key,day,hidden,position="") {
    const open=expandedBookingDays.has(key);
    const label=formatDate(day,{month:"short"})+" · "+(open?lang("Minder tonen","Show less","Weniger anzeigen"):lang("Meer tonen","Show more","Mehr anzeigen")+" · "+bookingCount(hidden));
    return `<button type="button" class="dp-unassigned-toggle" data-action="unassigned-day" data-booking-day="${esc(key)}" aria-expanded="${open}" aria-label="${esc(label)}" title="${esc(label)}" style="${position}">${open?"−":"+"+hidden}<span> ${esc(open?lang("Minder","Less","Weniger"):lang("meer","more","mehr"))}</span></button>`;
  }
  // Fold only the painted lanes. The original items still feed capacity,
  // publication, print and the editor. A linked range always stays intact.
  function foldUnassigned(row,placements,laneHeight) {
    const days=new Map(),shown=[],hidden=new Set();
    for(const entry of placements){
      const inRange=entry.cluster.items.filter(a=>a.date>=lastRange.start&&a.date<=lastRange.end);
      const dates=[...new Set(inRange.map(a=>a.date))];
      const expanded=dates.some(day=>expandedBookingDays.has(row.key+"|"+day));
      if(entry.lane<2||expanded)shown.push(entry);
      else for(const id of entry.ids)hidden.add(id);
      if(entry.lane>=2)for(const day of dates)days.set(day,(days.get(day)||0)+1);
    }
    const laneCount=shown.reduce((max,e)=>Math.max(max,e.lane+1),0);
    const controls=[];
    for(const [day,count] of days) {
      const x=axisX(day),right=axisX(addDays(day,1));
      if(right<=x)continue;
      controls.push(dayDisclosure(row.key+"|"+day,day,count,
        `left:calc(${x*100}% + 1px);width:calc(${(right-x)*100}% - 2px);top:${laneCount*laneHeight+7}px`));
    }
    row.hiddenBookingIds=hidden;
    return {visible:shown,controls:controls.join(""),laneCount};
  }
  function renderLeaf(row, rowIndex, defer) {
    const vertical=view.timeAxis==="left", laneWidth=view.cardSize==="small"?190:view.cardSize==="large"?280:220;
    const laneHeight=view.cardSize==='small'?36:view.cardSize==='large'?68:49;
    const stacked=projectWeek();
    const clusters = clusterItems(row.items), lanes = [], placements = [];
    for (const cluster of clusters) {
      let start = axisX(cluster.start, cluster.minuteStart), end = axisX(view.scale === "detail" ? cluster.end : addDays(cluster.end, 1), cluster.minuteEnd);
      const unscheduled = view.scale === "detail" && (cluster.minuteStart == null || cluster.minuteEnd == null || cluster.minuteEnd <= cluster.minuteStart);
      if (unscheduled) {
        const suggested = displayInterval(cluster.items[0]);
        start = axisX(cluster.start, suggested.start); end = axisX(cluster.end, suggested.end);
      }
      const x = Math.max(0, start), right = Math.min(1, end);
      if (right <= 0 || x >= 1) continue;
      // Compressed scales use a minimum clickable width. Do not mask a
      // separate booking in the next date cell with that enlarged target.
      const stop=Math.max(right,x+(vertical?26:30)/lastRange.minWidth);
      let lane = lanes.findIndex(boundary => boundary <= x+1e-10);
      if (lane < 0) lane = lanes.length;
      lanes[lane] = view.scale === "detail" ? stop + .003 : stop;
      placements.push({cluster,x,right,lane,unscheduled,ids:cluster.items.map(a=>String(a.id))});
    }
    const foldable=!vertical&&!printingBoard&&!reading()&&view.scale==="day"&&
      row.resourceKind==="people"&&!row.resourceId&&lanes.length>2;
    const {visible,controls,laneCount}=foldable?foldUnassigned(row,placements,laneHeight):
      {visible:placements,controls:"",laneCount:lanes.length};
    const height = Math.max(stacked?88:view.cardSize==="small"?48:58, laneCount * laneHeight + 12 + (controls?32:0));
    const width = Math.max(1,lanes.length)*laneWidth+16;
    const paint = () => paintLeaf(row,rowIndex,visible,{vertical,laneWidth,laneHeight,stacked,height,width,controls});
    if (!defer) return paint();
    // Geometry and selection remain complete, even for an offscreen row.
    // Avoid formatting its bars and then parsing the entire markup back.
    const records=visible.map(({ids})=>({dataset:{
      assignmentId:ids[0],assignmentIds:JSON.stringify(ids),rowKey:row.key
    }}));
    return defer({key:row.key,size:vertical?width:height+1,records},paint);
  }
  function paintLeaf(row,rowIndex,placements,{vertical,laneWidth,laneHeight,stacked,height,width,controls}) {
    const bars=[];
    for(const {cluster,x,right,lane,unscheduled,ids} of placements) {
      const item = cluster.items[0], isSelected = !editorView && ids.every(id => selected.has(id)), attention = cluster.items.flatMap(issues), locked = cluster.items.some(a => a.locked), editable = cluster.items.every(canEdit) && !locked;
      const title = view.lens === "work" ? item.title || t("Los werkpakket") : `${projectName(item.projectId)} / ${item.title || t("Los werkpakket")}`;
      const hint = unscheduled ? `${t("Tijd instellen")} · ${number(item.hours)} ${t("mensuren")}` : view.scale === "detail" ? `${item.startTime}–${item.endTime} · ${employeeIds(item).map(resourceName).join(", ") || t("Geen medewerker")}${resourceIds(item).length ? ` · ${resourceIds(item).map(resourceName).join(", ")}` : ""}` : `${formatDate(cluster.start, { month: "short" })} – ${formatDate(cluster.end, { month: "short" })} · ${bookingCount(cluster.items.length)}`;
      // Project rows already name the work. On a week card, show who is
      // booked and when. Keep the complete work title in the accessible name.
      const weekCard=view.scale==="day" && lastRange.count<=7 && view.cardDetail==="auto";
      const names=weekCard && view.lens==="work" && (employeeIds(item).map(resourceName).join(", ") || resourceIds(item).map(resourceName).join(", "));
      const label=names || (weekCard && view.lens!=="work" && appState().projects?.byId?.[item.projectId]?.name) || title;
      const slot=item.startTime && item.endTime ? item.startTime+"–"+item.endTime : item.hours==null ? t("Tijd instellen") : number(item.hours)+" "+t("mensuren");
      const hours=stacked && weekCard ? weekHours(cluster.items) : null;
      const amount=hours && (employeeIds(item).length ? hours.assigned : hours.needed);
      const measured=amount==null ? t("Onbekend") : number(amount)+" "+shortHour();
      const subtitle=hours ? [measured,names?title:slot].filter(Boolean).join(" · ") :
        weekCard && cluster.items.length===1 ? (view.lens==="work" ? slot : [slot,item.title].filter(Boolean).join(" · ")) : cardDescription(item,hint);
      const fullHint=weekCard ? [...new Set([employeeIds(item).map(resourceName).join(", "),resourceIds(item).map(resourceName).join(", "),slot,hours && measured,hint].filter(Boolean))].join(" · ") : hint;
      const placement=vertical ? `top:${x*100}%;height:max(26px,${Math.max(.002,right-x)*100}%);left:${8+lane*laneWidth}px` :
        stacked ? `left:calc(${x*100}% + 6px);width:max(30px,calc(${Math.max(.002,right-x)*100}% - 12px));top:${8+lane*laneHeight}px` :
        `left:${x*100}%;width:max(30px,${Math.max(.002,right-x)*100}%);top:${8+lane*laneHeight}px`;
      bars.push(`<div class="dp-block ${attention.length ? "has-attention" : ""} ${isSelected ? "is-selected" : ""} ${unscheduled ? "is-unscheduled" : ""} ${locked ? "is-locked" : ""}" role="button" tabindex="0" data-assignment-id="${esc(item.id)}" data-assignment-ids="${esc(JSON.stringify(ids))}" data-row-key="${esc(row.key)}" data-source-resource="${esc(row.resourceId || "")}" data-source-kind="${esc(row.resourceKind || "")}" data-start-date="${esc(cluster.start)}" data-end-date="${esc(cluster.end)}" aria-label="${esc(`${title}. ${fullHint}${attention.length ? `. ${attention.join(", ")}` : ""}`)}" aria-pressed="${isSelected}" style="${placement};${cardAppearance(item)}" title="${esc(`${title}\n${fullHint}${attention.length ? `\n${attention.join(" · ")}` : ""}`)}">
        ${editable ? `<span class="dp-resize start" data-resize="start" role="button" tabindex="0" aria-label="${esc(t("Begintijd wijzigen"))}"></span>` : ""}<span class="dp-block-label">${esc(label)}</span><span class="dp-block-sub">${esc(subtitle)}</span>${cardExtra(item)}<span class="dp-block-actions"><input type="checkbox" data-select-id="${esc(item.id)}" aria-label="${esc(t("Werkpakket selecteren"))}" ${isSelected ? "checked" : ""}><button type="button" data-action="block-menu" aria-label="${esc(t("Acties"))}">⋯</button></span>${editable ? `<span class="dp-resize end" data-resize="end" role="button" tabindex="0" aria-label="${esc(t("Eindtijd wijzigen"))}"></span>` : ""}</div>`);
    }
    const r = row.resourceId && allResources.find(x => String(x.id) === row.resourceId), extra = r ? `${typeLabel(resourceCategory(r))}${r.quantity != null && !isPerson(r) ? ` · ${number(r.quantity)} ${r.unit || t("stuks")}` : ""}` : bookingCount(row.items.length);
    let parents="";
    if(vertical){
      const ancestors=[],byKey=new Map(lastRows.map(value=>[value.key,value]));let parent=byKey.get(row.parentKey);
      while(parent){ancestors.unshift(parent);parent=byKey.get(parent.parentKey);}
      parents='<div class="dp-axis-parents">'+ancestors.map(parent=>`<button type="button" data-action="collapse" data-value="${esc(parent.key)}" data-row-drag="${esc(parent.key)}" data-row-key="${esc(parent.key)}" draggable="true" aria-expanded="true">▾ ${projectLabel(parent)}</button>`).join('')+'</div>';
    }
    return `<div class="dp-timeline-row dp-resource-row" data-row-key="${esc(row.key)}" data-resource-id="${esc(row.resourceId)}" data-resource-kind="${esc(row.resourceKind)}" style="min-height:${height}px;--dp-column-width:${width}px;--dp-lane-width:${laneWidth}px"><div class="dp-row-label" style="padding-left:${10 + row.depth * 15}px"><span class="dp-row-grip" draggable="true" data-row-drag="${esc(row.key)}" tabindex="0" role="button" aria-label="${esc(t("Rijvolgorde veranderen"))}">⠿</span>${stacked ? projectWeekLabel(row) : `<div>${parents}<strong>${objectIcon(row.resourceKind==="teams"?"team":r?.type||"work")}${esc(row.name)}</strong><small>${esc(extra)}</small></div>`}${row.resourceKind==="teams"?`<button type="button" class="dp-icon-btn" data-action="team-details" data-value="${esc(row.resourceId)}" aria-label="${esc(t("Ploeg"))}">⋯</button>`:""}${r ? `<button type="button" class="dp-icon-btn" data-action="resource-details" data-value="${esc(r.id)}" aria-label="${esc(t("Middel of medewerker bewerken"))}">⋯</button>` : ""}</div><div class="dp-track" data-project-id="${esc(row.projectId||"")}" data-row-index="${rowIndex}" data-row-key="${esc(row.key)}" data-resource-id="${esc(row.resourceId)}" data-resource-kind="${esc(row.resourceKind)}" data-slot-date="${esc(view.date)}" style="height:${height}px">${gridBackground()}${resourceBackground(row)}${bars.join("")}${controls}${!row.items.length ? `<span class="dp-empty-track">${esc(t(!reading() && CP()?.canEdit?.() ? "Sleep werk hierheen of dubbelklik om in te plannen" : "Geen werk ingepland"))}</span>` : ""}</div></div>`;
  }
  function timeline(allowDeferred = true) {
    gridMarkup=null;
    lastRows = buildRows();
    const empty=!reading() && !lastRows.length ? `<div class="dp-empty"><h3>${esc(t("Hier begint de dagplanning"))}</h3><p>${esc(allItems.length || !CP()?.canEdit?.() ? t("Geen werk binnen de gekozen periode en filters. Kies een andere datum of open de werkvoorraad.") : t("Plan bestaand projectwerk in en wijs mensen en middelen toe."))}</p>${button("Werkvoorraad openen", "backlog")}${CP()?.canEdit?.() ? button("+ Inplannen", "add-assignment", "", "primary") : ""}</div>`:"";
    const vertical=view.timeAxis==="left";
    const defer=allowDeferred && lastRows.length>40 && W.CWSPlanboardViewport?.defer;
    const rowHTMLs=lastRows.map((row,i)=>{
      if(!row.children.size)return renderLeaf(row,i,defer);
      if(vertical){
        if(!view.collapsed.includes(row.key))return "";
        return `<div class="dp-resource-row dp-axis-collapsed" data-row-key="${esc(row.key)}" style="--dp-column-width:220px"><div class="dp-row-label"><button type="button" class="dp-btn" data-action="collapse" data-value="${esc(row.key)}" data-row-drag="${esc(row.key)}" draggable="true" aria-expanded="false">▸ ${projectLabel(row)}</button></div></div>`;
      }
      return `<div class="dp-group-row" data-row-key="${esc(row.key)}"><button type="button" data-action="collapse" data-value="${esc(row.key)}" draggable="true" data-row-drag="${esc(row.key)}" style="padding-left:${12+row.depth*15}px" aria-expanded="${!view.collapsed.includes(row.key)}"><span>${view.collapsed.includes(row.key)?"▸":"▾"}</span>${objectIcon(row.key.includes("/project:")?"project":"work")}${projectLabel(row)}</button></div>`;
    });
    const rows=W.CWSPlanboardViewport?.render(rowHTMLs,{axis:view.timeAxis,zoom:(Number(view.contentZoom)||100)/100,scroll:root().querySelector('[data-dp-scroll]'),key:JSON.stringify([view.lens,view.layout,view.scale,view.groups,view.date,view.projectId,view.departmentId,view.resourceId,view.resourceType,view.query,view.status,view.freeOnly,view.cardSize,view.contentZoom])})??rowHTMLs.join('');
    return `<div class="dp-scroll" data-dp-scroll><div class="dp-timeline${projectWeek()?" dp-project-week":""}" data-time-axis="${view.timeAxis}" style="--dp-left:${view.leftWidth}px;--dp-min:${lastRange.minWidth}px;--dp-column-head:${62+Math.max(0,view.groups.length-1)*26}px">${axisHeader()}${rows}${empty}</div></div>`;
  }
  function columnValue(item, key, snapshot = null) {
    if(key.startsWith("work:"))return W.CWSPlanboardWork?.columnValue(item,key,snapshot?.workState||snapshot?.state)||"";
    const resourceLabel = snapshot?.resourceName || resourceName, catalogue = snapshot?.resourcesById || resourceById;
    if (key === "project") return (snapshot?.projectName || projectName)(item.projectId);
    if (key === "activity") return item.title || t("Los werkpakket");
    if (key === "phase") return (snapshot?.phaseName || phaseName)(item);
    if (key === "department") return (snapshot?.departmentName || deptName)(item.departmentId);
    if (key === "people") return employeeIds(item).map(resourceLabel).join(", ") || "—";
    if(key==="teams")return teamSnapshots(item).map(team=>team.name).join(", ")||"—";
    if (key === "location") return item.location || "";
    if (key === "notes") return item.notes||"";
    if (key === "vehicles") return resourceIds(item).filter(id=>catalogue.get(id)?.type==="vehicle").map(resourceLabel).join(", ")||"—";
    if (key === "supplies") return [
      ...(item.resourceBookings||[]).filter(b=>catalogue.get(b.resourceId)?.type!=="vehicle").map(b=>resourceLabel(b.resourceId)+(b.quantity>1?" × "+number(b.quantity):"")),
      ...(item.requirements||[]).map(r=>r.label+(r.quantity?" × "+number(r.quantity):""))
    ].join(", ")||"—";
    if (key === "resources") return resourceIds(item).map(resourceLabel).join(", ") || "—";
    if (key === "date") return `${formatDate(item.date, { month: "short", year: "numeric" })} · W${pad(week(item.date).week)}`;
    if (key === "time") {
      if(!item.startTime||!item.endTime)return t("Tijd instellen");
      const pause=M().bookingBreak(item);
      return item.startTime+"–"+item.endTime+(pause?" · "+t("Pauze")+" "+M().timeString(pause.start)+"–"+M().timeString(pause.end):"");
    }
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
    return `<div class="dp-scroll dp-table-scroll" data-dp-scroll><table class="dp-table"><thead><tr><th class="dp-check-col"><input type="checkbox" data-action="select-all" aria-label="${esc(t("Alle zichtbare dagboekingen selecteren"))}" ${lastItems.length && lastItems.every(a => selected.has(String(a.id))) ? "checked" : ""}></th>${view.columns.map(key=>columnHeader(key)).join("")}<th>${esc(t("Acties"))}</th></tr></thead><tbody>${lastItems.map(item => `<tr data-order-row="w:${esc(item.id)}" data-assignment-id="${esc(item.id)}" data-assignment-ids="${esc(JSON.stringify([String(item.id)]))}" class="${selected.has(String(item.id)) ? "is-selected" : ""}" tabindex="0"><td>${rowGripper()}<input type="checkbox" data-select-id="${esc(item.id)}" aria-label="${esc(t("Werkpakket selecteren"))}" ${selected.has(String(item.id)) ? "checked" : ""}></td>${view.columns.map(key => `<td${key === "project" && item.projectId ? ` data-project-details="${esc(item.projectId)}"` : ""}>${["people","teams","resources","project","activity"].includes(key)?objectIcon(({people:"employee",teams:"team",resources:"equipment",project:"project",activity:"work"})[key]):""}${esc(columnValue(item, key))}</td>`).join("")}<td>${canEdit(item) ? `<button type="button" class="dp-icon-btn" data-action="edit-assignment" aria-label="${esc(t("Bewerken"))}">✎</button>` : ""}<button type="button" class="dp-icon-btn" data-action="block-menu" aria-label="${esc(t("Acties"))}">⋯</button></td></tr>`).join("") || `<tr><td colspan="${view.columns.length + 2}">${esc(t("Geen dagboekingen binnen deze selectie."))}</td></tr>`}</tbody></table></div>`;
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
  async function deleteClassicLine(id){
    const row=view.classicLines.find(item=>item.id===id);
    if(!row||reading()||!CP()?.canEdit?.())return;
    const name=Object.values(row.values||{}).filter(Boolean).join(' · ')||t("Vrije regel");
    if(!await W.UI.confirmDelete({kind:"row",name})||reading()||!CP()?.canEdit?.())return;
    setState({classicLines:view.classicLines.filter(row=>row.id!==id),
      orders:{...view.orders,classic:view.orders.classic.filter(key=>key!=="l:"+id)}});
    return true;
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
      {label:t("Verwijderen"),className:"btn danger",onClick:async({close})=>{if(await deleteClassicLine(id))close();}},
      {label:t("Opslaan"),className:"btn primary",onClick:({close})=>{
        const values={...existing.values};
        for(const [key,input] of inputs)if(input.value)values[key]=input.value;else delete values[key];
        const classicLines=view.classicLines.map(row=>row.id===id?{...row,values}:row);
        if(saveOrder({classicLines}))close();else error.textContent=t("De persoonlijke indeling is vol. Verwijder eerst oude regels.");
      }}];
    W.UI.openModal({title:t("Vrije regel bewerken")+" · "+formatDate(day),contentEl:form,actions,onClose:()=>stopDraft?.()});
    const stopDraft=W.parent?.CWSFormDrafts?.watch(form,{type:"personal-line",day,id});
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
        const grip = canEdit(item) && !item.locked ? `<span class="dp-dated-grip" title="${esc(t("Verplaatsen"))}" aria-hidden="true">↔</span>` : "";
        const controls = rowGripper() + grip + `<button type="button" class="dp-icon-btn" data-action="block-menu" aria-label="${esc(t("Acties"))}">⋯</button>`;
        const details = `<button class="dp-link" type="button" data-action="details">${esc(item.title||t("Los werkpakket"))}</button>`;
        if (!classic) return `<article ${attrs} style="${cardAppearance(item)}">${controls}${details}<small>${esc(cardDescription(item,[item.startTime,projectName(item.projectId)].filter(Boolean).join(" · ")))}</small>${cardExtra(item)}</article>`;
        return `<tr ${attrs}>${view.columns.map((key,i)=>`<td style="white-space:normal;${i===0?"min-width:100px":""}">${i===0?controls:""}${key==="activity"?details:key==="project" && item.projectId ? `<span data-project-details="${esc(item.projectId)}">${esc(columnValue(item,key))}</span>`:esc(columnValue(item,key))}</td>`).join("")}</tr>`;
      }).join("");
      const content = classic ? `<table class="dp-table"><thead><tr>${view.columns.map(key=>columnHeader(key,true)).join("")}</tr></thead><tbody>${cards}</tbody></table>` : cards;
      return `<section class="dp-dated-day" data-board-day="${day}" style="--weekday:${weekdays.indexOf(String(weekday))+1};--week-row:${Math.floor(dayDiff(day,monday(lastRange.start))/7)+1}">${header}${content}</section>`;
    }).join("");
    return `<div class="dp-scroll dp-dated ${classic?"dp-classic":"dp-calendar"}" data-dp-scroll style="--day-count:${showWeekends()?7:5}">${sections}</div>`;
  }
  function mobileCard(item) {
    return `<article class="dp-mobile-card ${issues(item).length ? "has-attention" : ""} ${selected.has(String(item.id)) ? "is-selected" : ""}" data-assignment-id="${esc(item.id)}" data-assignment-ids="${esc(JSON.stringify([String(item.id)]))}"><div class="dp-mobile-card-head"><input type="checkbox" data-select-id="${esc(item.id)}" aria-label="${esc(t("Selecteren"))}" ${selected.has(String(item.id)) ? "checked" : ""}><strong>${esc(columnValue(item, "date"))}</strong><button type="button" class="dp-icon-btn" data-action="block-menu" aria-label="${esc(t("Acties"))}">⋯</button></div><button type="button" class="dp-mobile-card-main" data-action="details"><span>${esc(columnValue(item, "time"))}</span><strong>${esc(projectName(item.projectId))} / ${esc(item.title || t("Los werkpakket"))}</strong><span>${esc(columnValue(item, "people"))}</span><span>${esc(columnValue(item, "resources"))}</span><small>${esc(columnValue(item, "status"))}</small></button></article>`;
  }
  function unassignedCards(items) {
    const days=new Map();
    for(const item of items){
      if(!days.has(item.date))days.set(item.date,[]);
      days.get(item.date).push(item);
    }
    return [...days].map(([day,entries])=>{
      const key="mobile|"+day;
      if(entries.length<=2)return entries.map(mobileCard).join("");
      const visible=expandedBookingDays.has(key)?entries:entries.slice(0,2);
      return visible.map(mobileCard).join("")+dayDisclosure(key,day,entries.length-2);
    }).join("");
  }
  function mobileList() {
    const empty = `<p class="dp-empty">${esc(t("Geen werk in deze periode. Open de werkvoorraad of kies een andere datum."))}</p>`;
    if (view.lens === "work") return `<div class="dp-mobile-list">${lastItems.map(mobileCard).join("") || empty}</div>`;
    if(view.resourceType==="team")return '<div class="dp-mobile-list">'+teamCatalogue().filter(team=>(!view.resourceId||team.id===view.resourceId)&&lastItems.some(row=>teamSnapshots(row).some(snapshot=>snapshot.teamId===team.id))).map(team=>'<section class="dp-mobile-resource" data-mobile-team-id="'+esc(team.id)+'"><h3>'+esc(team.name)+'</h3>'+lastItems.filter(item=>teamSnapshots(item).some(snapshot=>snapshot.teamId===team.id)).map(mobileCard).join('')+'</section>').join('')+'</div>';
    const people = view.lens === "people", groups = new Map(), unassigned = [];
    const filtered = !!(view.departmentId || view.projectId || view.resourceId || view.resourceType || view.query || view.status !== "all");
    const noWork = t(filtered ? "Geen werk binnen deze selectie." : "Geen werk ingepland");

    for (const resource of allResources) if ((!view.myPlanning||myResourceIds().includes(String(resource.id))) && resource.active !== false && deptMatch(resourceDept(resource)) && (people ? isPerson(resource) : !isPerson(resource)) && (!view.resourceId || String(resource.id) === view.resourceId) && (!view.resourceType || resourceCategory(resource) === view.resourceType)) groups.set(String(resource.id), { resource, items: [] });
    for (const item of lastItems) {
      const ids = people ? employeeIds(item) : resourceIds(item);
      if (!ids.length) unassigned.push(item);
      for (const id of ids) { if (!groups.has(id)) { const resource = resourceById.get(id); if (resource && (!view.resourceId || id === view.resourceId) && (!view.resourceType || people || resourceCategory(resource) === view.resourceType)) groups.set(id, { resource, items: [] }); } groups.get(id)?.items.push(item); }
    }
    const html = [...groups].sort(([a],[b])=>people?Number(available(b))-Number(available(a)):0).filter(([id]) => !lastRange.availabilityFilter || available(id))
      .filter(([, group]) => !view.query || group.items.length || String(group.resource.name).toLocaleLowerCase().includes(view.query.toLocaleLowerCase())).map(([id, { resource, items }]) => {
      const unit = ["consumable", "requirement"].includes(resource.planningMode) ? resource.unit || t("stuks") : t(filtered ? "uur ingepland binnen deze selectie" : "uur ingepland");
      let amount = people ? items.reduce((sum, item) => sum + (M().productiveHours?.(appState(), item, resource) || 0), 0) : ["consumable", "requirement"].includes(resource.planningMode) ? items.reduce((sum, item) => sum + (item.resourceBookings || []).filter(b => b.resourceId === id).reduce((n, b) => n + Number(b.quantity || 0), 0), 0) : items.reduce((sum, item) => sum + Math.max(0, ((minutes(item.endTime) || 0) - (minutes(item.startTime) || 0)) / 60), 0);
      if(items.some(item=>people?!M().effortKnown(appState(),item,hoursContext):!["consumable","requirement"].includes(resource.planningMode)&&(minutes(item.startTime)===null||minutes(item.endTime)===null||minutes(item.endTime)<=minutes(item.startTime))))amount=null;
      return `<section class="dp-mobile-resource" data-mobile-resource-id="${esc(id)}"><header class="dp-mobile-resource-head"><button type="button" data-action="resource-details" data-value="${esc(id)}"><strong>${objectIcon(resource.type)}${esc(resource.name || id)}</strong><small>${esc(typeLabel(resourceCategory(resource)))} · ${number(amount)} ${esc(unit)}</small></button><button type="button" class="dp-icon-btn" data-action="resource-details" data-value="${esc(id)}" aria-label="${esc(t("Eigenschappen"))}">⋯</button></header>${items.map(mobileCard).join("") || `<div class="dp-mobile-free"><span>${esc(noWork)}</span>${CP()?.canEdit?.() ? button("+ Inplannen", "add-assignment", `data-default-resource="${esc(id)}"`) : ""}</div>`}</section>`;
    }).join("");
    return `<div class="dp-mobile-list">${html}${unassigned.length ? `<section class="dp-mobile-resource"><h3>${esc(t(people ? "Nog geen medewerker" : "Zonder middel"))}</h3>${people?unassignedCards(unassigned):unassigned.map(mobileCard).join("")}</section>` : ""}${!html && !unassigned.length ? empty : ""}</div>`;
  }
  function projectLabel(row) {
    if (!row.projectId || !row.key.endsWith("/project:" + row.projectId)) return esc(row.name);
    const hint = lang("Dubbelklik voor projectgegevens","Double-click for project details","Doppelklick für Projektdaten");
    return `<span data-project-details="${esc(row.projectId)}" title="${esc(hint)}">${esc(row.name)}</span>`;
  }
  function routeProject(id) {
    if (!Object.hasOwn(appState().projects?.byId || {},id)) return;
    api().setUi(ui => {
      ui.selectedProjectId=id; ui.activeProjectId=id; ui.lastProjectId=id;
      ui.globalSearchTarget={module:"projecten",projectId:id,openedAt:new Date().toISOString(),expiresAt:new Date(Date.now()+120000).toISOString()};
    });
    return CP().route("projecten");
  }
  function projectDetails(id) {
    const projects = appState().projects?.byId || {};
    if (!Object.hasOwn(projects,id)) return;
    const project = projects[id], content = document.createElement("section");
    content.dataset.projectDetailsId = id;
    const st=appState(), model=W.CWSPlanboardWorkModel;
    const work=model.list(st).filter(row=>row.projectId===id);
    const definitions=(st.projects.planboardFields || []).filter(field=>!field.archived);
    const extraFields=(scope,row)=>definitions.filter(field=>model.fieldScope(field)===scope)
      .map(field=>[field.label,model.fieldValue(st,row,field)]);
    const fields = [
      [lang("Projectnummer","Project number","Projektnummer"),project.nr || id],
      [t("Project"),project.name],
      [lang("Opdrachtgever","Client","Auftraggeber"),project.client],
      [t("Status"),t(project.status || "")]
    ];
    if (project.departmentId) fields.push([t("Afdeling"),deptName(project.departmentId)]);
    if (project.notes) fields.push([t("Opmerking"),project.notes]);
    const bookings=allItems.filter(item=>item.projectId===id && item.status!=="geannuleerd");
    const planned=bookings.some(item=>!M().effortKnown(st,item,hoursContext)) ? null
      : bookings.reduce((n,item)=>n+M().assignedHours(st,item,hoursContext),0);
    fields.push([t("Ingepland"),effortLabel(planned)]);
    const assignedTo=[...new Set(bookings.flatMap(item=>[...employeeIds(item),...resourceIds(item)]))];
    if(assignedTo.length) fields.push([lang("Toewijzingen","Assignments","Zuweisungen"),assignedTo.map(resourceName).join(", ")]);
    fields.push(...extraFields("project",{projectId:id}));
    const pairs=entries=>entries.map(([label,value])=>`<p><strong>${esc(label)}</strong> · ${esc(value==null||value===""?"—":value)}</p>`).join("");
    const related=work.filter(row=>row.loose||row.ganttTaskId||row.hours!=null||row.bookingIds.length||project.planWork?.byId?.[row.id]);
    content.innerHTML=pairs(fields)+related.map(row=>{
      const details=[[t("Status"),t(row.workStatus)],[t("Benodigd"),effortLabel(row.hours)],[t("Ingepland"),effortLabel(row.assignedHours)]];
      if (row.departmentId) details.push([t("Afdeling"),deptName(row.departmentId)]);
      if (row.action) details.push([t("Opmerking"),row.action]);
      if (row.ownerIds.length) details.push([lang("Behandelaar","Owner","Bearbeiter"),row.ownerIds.map(resourceName).join(", ")]);
      return `<details data-project-work="${esc(row.id)}"><summary>${esc(lang("Werkitem","Work item","Arbeitspaket"))} · ${esc(row.title)}</summary>${pairs(details.concat(extraFields("work",row)))}</details>`;
    }).join("");
    // Editing stays with the canonical project editor and its permissions.
    W.UI.openModal({title:projectName(id),contentEl:content,actions:[
      {label:t("Sluiten"),onClick:({close})=>close()},
      {label:t("Project openen"),onClick:({close})=>{close();routeProject(id);}}
    ]});
  }
  function palette() {
    if (!view.panel) return "";
    let cards = "", heading = view.panel === "backlog" ? openWorkLabel() : t(view.panel === "people" ? "Mensen kiezen" : "Middelen kiezen");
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
      departmentPicker += `<label class="dp-small"><input type="checkbox" data-action="include-staffed" ${includeStaffed ? "checked" : ""}> ${esc(lang("Ook volledig ingepland tonen","Include fully scheduled work","Vollständig eingeplante Arbeit anzeigen"))}</label>`;
      // Lens filters select the drop destinations. Unstaffed work must remain
      // reachable even if a single employee or team is selected on the board.
      const destinations = view.layout === "board" && view.groups.some(group => ["people","teams"].includes(group));
      const sourceKey = item => JSON.stringify([item.projectId, item.ganttTaskId || item.id]);
      const bySource = new Map(sources.map(src => [sourceKey(src), src]));
      const remaining = item => M().effortKnown(appState(),item,hoursContext) ? missingHours(item) : null;
      const candidates = allItems.filter(item => {
        if (!matches(item, false, backlogDepartment, [], destinations) || ["gereed","geannuleerd"].includes(item.status) || item.releaseStatus === "released") return false;
        if (includeStaffed) return true;
        if (item.demandMode === "reservation") return false;
        const open = remaining(item);
        return open === null || open > 1e-6 || employeeIds(item).length < Number(item.requiredPeople || 0);
      });
      const represented = new Set(allItems.map(a => JSON.stringify([a.projectId, a.ganttTaskId || a.id])));
      const unscheduled = sources.filter(src => !view.myPlanning && !represented.has(sourceKey(src)) && (includeStaffed || src.hours !== 0)
        && deptMatch(src.departmentId, backlogDepartment) && (!view.projectId || src.projectId === view.projectId));
      const rows = candidates.map(item => ({ item, source: false })).concat(unscheduled.map(item => ({ item, source: true })));
      // A loose work item or unallocated project budget has no Gantt task.
      // Show only its still unallocated share, never the existing bookings twice.
      if (!view.myPlanning) for (const work of W.CWSPlanboardWorkModel.list(appState())) {
        if (work.ganttTaskId || !deptMatch(work.departmentId,backlogDepartment) || (view.projectId && work.projectId!==view.projectId)) continue;
        if (!(work.unallocatedHours>0 || (work.loose && work.hours===null && !work.bookingIds.length))) continue;
        const item={id:work.id,title:work.title,departmentId:work.departmentId,projectId:work.projectId,
          workItemId:work.id,hours:work.unallocatedHours,employeeIds:work.ownerIds};
        rows.push({item,source:true});
      }
      cards = rows.filter(({ item }) => `${item.title || item.name} ${projectName(item.projectId)}`.toLocaleLowerCase().includes(paletteQuery.toLocaleLowerCase())).map(({ item, source }) => {
        const payload = { kind: source ? "source" : "assignment", id: String(item.id), projectId: item.projectId,
          ...(source && item.workItemId ? {workItemId:item.workItemId} : {ganttTaskId:item.ganttTaskId || item.id}) };
        const crew = employeeIds(item).map(resourceName).join(", ");
        const split = canEdit(item) && !item.locked && item.hours > 0 ? `<button type="button" class="dp-link" data-action="split-work">${esc(t("Splitsen"))}</button>` : "";
        const src = bySource.get(sourceKey(item));
        const end = item.details?.deadline || (src?.row && src.end);
        const dateLabel = end && M().validDate(end) ? formatDate(end,{month:"short",year:"numeric"}) : t("Onbekend");
        const due = item.details?.deadline ? lang("Deadline","Deadline","Frist") : lang("Gewenst einde","Target end","Gewünschtes Ende");
        const left = source ? item.hours : remaining(item);
        const effort = effortLabel(left);
        const phase = item.phase || item.phaseName || phasesByTask.get(`${item.projectId}/${item.ganttTaskId}`);
        return pickCard(payload, `<strong>${esc(item.title || item.name || t("Los werkpakket"))}</strong><small>${esc(projectName(item.projectId))} · ${esc(t("Fase"))} ${esc(phase || "—")}</small>
          <small>${esc(lang("Resterend","Remaining","Verbleibend"))} ${esc(effort)}${item.carriedFromId ? " · " + esc(t("Deeltaak")) : ""}</small>
          <small>${esc(due)} ${esc(dateLabel)}</small>${crew ? `<small>${esc(crew)}</small>` : ""}${split}`, "Inplannen", "", canEdit(item));
      }).join("");
    } else {
      cards = allResources.filter(r => r.active !== false && deptMatch(resourceDept(r)) && (view.panel === "people" ? isPerson(r) : !isPerson(r)) && (!view.resourceType || view.panel === "people" || resourceCategory(r) === view.resourceType) && `${r.name} ${typeLabel(resourceCategory(r))}`.toLocaleLowerCase().includes(paletteQuery.toLocaleLowerCase())).map(r => {
        let availability = ""; try { const av = M().availability?.(appState(), r, view.date); availability = av?.hours == null ? t("Rooster onbekend") : `${number(av.hours)} ${t("uur volgens rooster")}`; } catch (_) { availability = t("Beschikbaarheid controleren"); }
        const payload = { kind: "resource", id: String(r.id), type: resourceType(r) };
        return pickCard(payload, `<strong>${objectIcon(r.type)}${esc(r.name || r.id)}</strong><small>${esc(typeLabel(resourceCategory(r)))} · ${esc(deptName(resourceDept(r)))}</small><small>${esc(r.planningMode === "pool" ? `${r.quantity ?? 0} ${r.unit || t("stuks")}` : availability)}</small>`, "Toewijzen aan geselecteerd werk", `<button type="button" class="dp-icon-btn" data-action="resource-details" data-value="${esc(r.id)}" aria-label="${esc(t("Eigenschappen"))}">⋯</button>`);
      }).join("");
    }
    if (view.panel === "people") {
      const teams = activeTeams().filter(team =>
        team.name.toLocaleLowerCase().includes(paletteQuery.toLocaleLowerCase()) &&
        team.employeeIds.some(id => resourceById.get(id) && deptMatch(resourceDept(resourceById.get(id)))));
      cards = teams.map(team => {
        const payload = {kind:"crew",id:team.id};
        return pickCard(payload, `<strong>${objectIcon("team")}${esc(team.name)}</strong><small>${esc(team.employeeIds.map(resourceName).join(", "))}</small>`, "Toewijzen aan geselecteerd werk");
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

    const labels={all:t("Alle"),people:lang("Werknemers","Employees","Mitarbeiter"),projects:t("Projecten"),teams:"Teams",machines:t("Machines"),resources:t("Materieel"),free:t("Vrije regel")};
    const st=appState(),groups={
      people:{label:t("Mensen"),items:[]},resources:{label:t("Middelen"),items:[]},
      machines:{label:t("Machines"),items:[]},projects:{label:t("Projecten"),items:[]},
      teams:{label:labels.teams,items:[]},free:{label:labels.free,items:[],empty:CP()?.canEdit?.()?"":t("Alleen lezen")}
    };
    for(const key of ["people","resources","machines","teams"])groups[key].filterLabel=t("Afdeling");
    if(CP()?.canEdit?.())groups.free.items.push({id:"new-line",label:labels.free,detail:lang("Persoonlijke tekst zonder uren","Personal text without hours","Persönlicher Text ohne Stunden")});
    // A personal text row must never reserve hours or create an assignment.
    // Reuse the existing private row editor on the exact day of the drop.
    function addFreeLine(day){
      if(!CP()?.canEdit?.()||!M().validDate(day))return;
      if(view.layout!=="classic"||!root().querySelector('[data-board-day="'+day+'"]')){
        setState({layout:"classic",datedPeriod:"week",date:day,...(isWeekend(day)?{weekend:true}:{})});
      }
      insertClassicLine(day);
    }
    const workspace=root().querySelector(".dp-workspace");
    workspace.addEventListener("drop",event=>{
      if(!event.dataTransfer||!event.target.closest("[data-board-day],.dp-track,[data-assignment-id],[data-row-key],[data-mobile-resource-id]"))return;
      const raw=event.dataTransfer.getData("application/x-cws-dayplanning");
      if(raw!=="cws-private-line"||!resourceLists.draggingFree)return;
      event.preventDefault();event.stopPropagation();
      endNativeDrag();
      const track=event.target.closest(".dp-track"),block=event.target.closest("[data-assignment-id]");
      const day=event.target.closest("[data-board-day]")?.dataset.boardDay||
        (track&&pointOnTrack(track,event.clientX,event.clientY)?.date)||
        (block&&getItems(getIds(block))[0]?.date)||view.date;
      addFreeLine(day);
    },true);
    resourceLists.ondragend=()=>endNativeDrag(true);
    for(const team of activeTeams()){
      let snapshot;
      try{snapshot=teamModel().capture(st,team.id);}
      catch(error){if(error.message==="TEAM_SNAPSHOT_INVALID")continue;throw error;}
      if(!resourceInDepartment({...team,...snapshot,type:"team"}))continue;
      const required=new Map(snapshot.employeeIds.map(id=>[id,1]));
      for(const row of snapshot.resourceBookings)required.set(row.resourceId,row.quantity);
      const members=[...required.keys()],resources=members.map(id=>resourceById.get(String(id)));
      if(resources.some(r=>!r||r.active===false))continue;
      const openings=resources.map(r=>openingFor(r));
      const free=openings.filter((o,i)=>o.known&&o.quantity>=required.get(members[i])).length;
      // Without a requested time, check overlap. Disjoint free intervals
      // for individual people do not make a whole crew available together.
      let common=[[0,1440]];
      if(free===members.length&&!view.freeFrom&&!view.freeTo){
        for(const [index,o] of openings.entries()){
          if(resources[index].planningMode==="consumable")continue;
          const slots=o.slots.filter(slot=>slot.quantity>=required.get(members[index]));
          common=common.flatMap(([a,b])=>slots.map(slot=>[Math.max(a,minutes(slot.start)),Math.min(b,minutes(slot.end))]).filter(([a,b])=>a<b));
          if(!common.length)break;
        }
      }
      if(view.freeOnly&&(free!==members.length||!common.length))continue;
      const status=openings.some(o=>!o.known)?t("Rooster onbekend"):!common.length?
        lang("Geen gezamenlijk tijdvak","No shared time slot","Kein gemeinsames Zeitfenster"):free+"/"+members.length+" "+t("vrij");
      const detail=members.map(resourceName).join(", ")+" · "+status;
      const departments=[...new Set(resources.map(r=>deptName(resourceDept(r))))];
      groups.teams.items.push({id:team.id,label:team.name,filters:departments,detail});
    }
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
      drawer:{labels,title:lang("Bronnen","Sources","Quellen"),empty:t("Geen resultaten binnen deze selectie.")},
      resizeLabel:lang("Hoogte van bronnen aanpassen","Resize sources","Höhe der Quellen ändern"),
      layout:{open:!compactToolbar||view.layout!=="board"||view.datedPeriod!=="month",...view.listLayout},chooseLists:t("Onderlijsten aanpassen"),resetLists:t("Standaardindeling"),
      onLayout(layout){view.listLayout=layout;personal?.schedule();},
      heading:t("Mensen, middelen, machines en projecten")+" · "+formatDate(view.date,{weekday:"short",year:"numeric"}),actionLabel:t("Acties"),all:t("Alle"),filter:t("Filter"),search:t("Zoeken"),writable:!!CP()?.canEdit?.(),
      actions(key,id){
        if(key==="free")return CP()?.canEdit?.()?[{label:t("+ Vrije regel"),run:()=>addFreeLine(view.date)}]:[];
        if(key==="teams"){
          const actions=[{label:t("Toewijzingen tonen"),run:()=>resourceLists.open(key,id)}];
          if(CP()?.canEdit?.()&&(!view.departmentId||canEdit({departmentId:view.departmentId}))){
            actions.push({label:t("Inplannen"),run:()=>{
              try{return invoke("openAssignment",teamModel().attach(appState(),{date:view.date,departmentId:view.departmentId,projectId:view.projectId},id));}
              catch{return notify(t("Deze ploeg is niet beschikbaar. Controleer de medewerkers en middelen."),true);}
            }});
          }
          return actions;
        }
        const project=key==="projects",person=key==="people";
        const dept=project?view.departmentId:resourceDept(resourceById.get(id))||view.departmentId;
        const actions=[{label:project?t("Project openen"):t("Stamgegevens"),run:()=>project?routeProject(id):resourceLists.open(key,id)}];
        if(project) actions.unshift({label:lang("Projectgegevens","Project details","Projektdaten"),run:()=>projectDetails(id)});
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
        if(key==="free")return addFreeLine(view.date);
        if(key==="teams")return setState({layout:"board",lens:"resources",resourceId:id,resourceType:"team",groups:["teams"],filtersOpen:true,collapsed:[],projectId:"",query:"",status:"all"});
        if(key==="projects")return projectDetails(id);
        invoke(key==="people"?"openEmployee":"openResource",id);
      },
      drag(e,key,ids){
        e.dataTransfer.effectAllowed="copy";
        resourceLists.draggingFree=key==="free";
        if(key==="free"){
          startNativeDrag(resourceLists,{kind:"free"});
          return e.dataTransfer.setData("application/x-cws-dayplanning","cws-private-line");
        }
        if(key==="teams"){
          if(ids.length!==1){e.preventDefault();return notify(lang("Kies één team.","Choose one team.","Ein Team auswählen."),true);}
          startNativeDrag(resourceLists,{kind:"crew",id:ids[0]});
          draggedCrew={node:resourceLists,id:ids[0]};
          e.dataTransfer.setData("text/plain",ids[0]);
          return e.dataTransfer.setData("application/x-cws-dayplanning",JSON.stringify({kind:"crew",id:ids[0]}));
        }
        const payload={kind:key==="projects"?"projects":"resources",ids};
        startNativeDrag(resourceLists,payload);
        e.dataTransfer.setData("application/x-cws-dayplanning",JSON.stringify(payload));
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
      // Each split pane temporarily overrides the global board context.
      const html = timeline(false);
      splitRows[key] = lastRows;
      return html;
    } finally { view = savedView; lastItems = savedItems; lastRows = savedRows; }
  }
  function r02Context() {
    return {state:appState(),view,range:lastRange,model:M(),capacityModel:W.CWS_CapacityModel||W.parent?.CWS_CapacityModel,
      signalsModel:W.CWS_ActivityDetailsModel,items:lastItems,allItems,resources:allResources,
      departments:api()?.departments?.list?.(appState())||[],resolveDepartment:deptId,selected:[...selected],getSelectedIds:()=>[...selected],canEdit,canArrange:!!CP()?.canEdit?.(),issues,
      rememberSelection,getMyResourceIds:()=>myResourceIds().slice(),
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
    syncReader();
    mobileActions();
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
    currentRenderContext=M().renderContext(appState(),W.CWSCompany?.get?.()||W.parent?.CWSCompany?.get?.()||null,currentRenderContext);
    allResources=currentRenderContext.resources;allItems=currentRenderContext.all;
    hoursContext=currentRenderContext.context;
    openings.clear();
    resourceById = new Map(allResources.map(resource => [String(resource.id), resource])); phasesByTask = new Map(); sourceOrder = new Map(); issueCache = new Map();
    for (const [projectId, model] of Object.entries(appState().ganttV2?.byProject || {})) { const rows = model?.rows || [], byId = new Map(rows.map(row => [String(row.id), row])); for (const [index, row] of rows.entries()) { sourceOrder.set(`${projectId}/${row.id}`, index); const parent = byId.get(String(row.parentId || row.parent || "")); if (parent) phasesByTask.set(`${projectId}/${row.id}`, parent.name || parent.title); } }
    lastRange = range(); lastItems = allItems.filter(item => view.layout === "split" ? matchesSplit(item) : matches(item)).sort((a, b) => String(a.date).localeCompare(String(b.date)) || String(a.startTime).localeCompare(String(b.startTime)) || String(a.id).localeCompare(String(b.id)));
    workOrder(lastItems);
    const existing = new Set(allItems.map(a => String(a.id))); selected = new Set([...selected].filter(id => existing.has(id)));
    const dated = ["classic","calendar"].includes(view.layout), advanced = R02()?.advanced.has(view.layout), monitor = view.layout === "monitor";
    R02()?.beforeRender(root()); splitRows = Object.create(null);
    const workMode=["work-stock","work-sequence"].includes(view.layout);
    if (reading()) {
      const heading = view.scale==="detail" ? formatDate(view.date,{weekday:"short",month:"short",year:"numeric"})
        : view.datedPeriod==="month" ? formatDate(view.date,{day:undefined,year:"numeric"})
        : view.datedPeriod==="week" ? t("Week")+" "+week(view.date).week+" · "+formatDate(lastRange.start,{month:"short"})
        : periodTitle();
      root().innerHTML = `<section class="dp-board dp-reader" data-testid="dayplanning-board" data-card-size="${view.cardSize}" data-content-zoom="${view.contentZoom}" data-dp-theme="${view.darkMode?"dark":"light"}" data-ready="true" data-view="${esc(view.lens)}" data-time-axis="top" data-scale="${esc(view.scale)}" data-render="${++renderSerial}">${timeline()}</section>`;
      readerBusy=reader.mount({root:root(),view,heading,navigate:navigateDate,toolbar,empty:!lastRows.length,
        itemsFor:block=>getItems(getIds(block)),value:columnValue,label:columnLabel});
      const area=root().querySelector("[data-dp-scroll]");
      area.scrollLeft=left;
      area.scrollTop=top;
      W.CWSPlanboardViewport?.bind(root(),scheduleRender,{canRender:()=>!readerBusy()});
      return;
    }
    const content = workMode ? W.CWSPlanboardWork.render(view) : advanced ? R02().render(view.layout,r02Context()) : dated ? datedView() : view.layout === "table" ? tableView() : timeline();
    if(view.layout === "split") lastRows = Object.values(splitRows).flat();
    root().innerHTML = `<section class="dp-board ${workMode?"dp-work-mode":""} ${monitor?"dp-monitor-mode":""}" data-testid="dayplanning-board" data-toolbar="${compactToolbar?"compact":"expanded"}" data-dp-theme="${view.darkMode?"dark":"light"}" data-period-view="${view.scale==="day" && lastRange.count<=7?"week":esc(view.datedPeriod)}" data-card-size="${view.cardSize}" data-card-colour="${view.cardColour}" data-ready="true" data-view="${esc(view.lens)}" data-time-axis="${view.timeAxis}" data-scale="${esc(view.scale)}" data-render="${++renderSerial}">${toolbar()}${monitor||workMode?"":metricBar()+groupingBar()}<div class="dp-workspace ${view.panel&&!monitor ? "has-palette" : ""}" data-layout="${esc(view.layout)}"><main class="dp-main"><div class="${advanced?"dp-r02-content":dated?"dp-dated-content":"dp-desktop-content"}">${content}</div>${dated||advanced||workMode||!phoneMedia.matches||view.layout==="table"||view.timeAxis==="left"||view.mobilePresentation==="planning"?"":mobileList()}</main>${monitor?"":palette()}${W.CWSPlanboardAxes?.targets(esc)||""}</div><div class="dp-selection-slot">${monitor?"":selectionBar()}</div><div class="dp-lists-slot"></div><footer class="dp-footer"><span>${esc(t(CP()?.canEdit?.()&&!monitor ? "Sleep werk, mensen of middelen. Dubbelklik voor invoer; rechtermuisknop of ⋯ voor acties." : "Alleen lezen"))}</span><span>${esc(t("Wijzigingen blijven gekoppeld aan dezelfde projectactiviteit."))}</span></footer><div class="dp-drag-preview" role="status" aria-live="polite" hidden></div></section>`;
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
    W.CWSPlanboardViewport?.bind(root(),scheduleRender,{canRender:()=>!dragging&&!nativeDrag&&!pendingCommit});
    if(workMode)W.CWSPlanboardWork.bind(root());
    if(advanced) R02().bind(root(),r02Context());
  }

  function getIds(element) {
    if (!element) return [];
    try { return JSON.parse(element.dataset.assignmentIds || "[]").map(String); } catch (_) { return element.dataset.assignmentId ? [String(element.dataset.assignmentId)] : []; }
  }
  function getItems(ids) { const set = new Set(ids.map(String)); return M().list(appState()).filter(item => set.has(String(item.id))); }
  // Never drag or remove a filtered-out booking.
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
    return W.CWSPlanboardViewport?.logicalRows(root())||[...root().querySelectorAll("[data-assignment-ids]")].filter(node => node.getClientRects().length);
  }
  function select(ids, event = {}, checked) {
    if (!ids.length) return;
    const first = ids[0];
    const clicked = event.target?.closest?.("[data-assignment-ids]");
    if (event.shiftKey && lastSelected && clicked) {
      const visible = visibleSelectionRows();
      let from = visible.indexOf(selectionAnchor);
      if (from < 0) from = visible.findIndex(node => getIds(node).includes(lastSelected));
      const to = visible.findIndex(node=>node===clicked||node.dataset.rowKey===clicked.dataset.rowKey&&node.dataset.assignmentIds===clicked.dataset.assignmentIds);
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
  // A range can span weekends, a hidden day or two records on the same
  // date. For a single-day action, resolve a unique calendar hit or ask
  // which booking was meant. Keyboard and menu buttons have no hit date.
  function withDayBooking(block, action, point) {
    if (document.querySelector(".dp-day-choice")) return;
    const ids = getIds(block);
    if (!ids.length) return;
    if (ids.length === 1) return action(ids[0]);
    const items = getItems(ids).sort((a,b) => a.date.localeCompare(b.date));
    const track = block.closest(".dp-track");
    if (track && point && view.scale === "day") {
      const {date} = pointOnTrack(track, point.clientX, point.clientY);
      const hits = items.filter(item => item.date === date);
      if (hits.length === 1) return action(String(hits[0].id));
    }
    const label = lang("Kies een dagboeking", "Choose a daily assignment", "Tageseinsatz auswählen");
    const list = document.createElement("div");
    list.className = "dp-form-grid dp-day-choice";
    list.dataset.testid = "dp-day-choice";
    const modal = W.UI.openModal({title:label,contentEl:list,actions:[{label:t("Annuleren")}]});
    for (const item of items) {
      const option = document.createElement("button");
      option.type = "button";
      option.className = "btn";
      option.dataset.dayChoice = item.date;
      option.textContent = [formatDate(item.date,{weekday:"short",month:"short",year:"numeric"}),
        item.startTime && item.endTime ? item.startTime+"–"+item.endTime : effortLabel(item.hours),
        item.title,employeeIds(item).map(resourceName).join(", ")].filter(Boolean).join(" · ");
      option.onclick = () => {
        modal.close();
        // The modal restores the old focus on the next frame. Move focus
        // to the chosen editor/menu only after that restoration has run.
        requestAnimationFrame(() => {
          if (!block.isConnected || getItems([item.id])[0]?.date !== item.date)
            return notify(t("Het werkpakket is intussen gewijzigd. Probeer opnieuw."), true);
          action(String(item.id));
        });
      };
      list.append(option);
    }
    requestAnimationFrame(() => { if (list.isConnected) list.firstElementChild?.focus(); });
  }
  function openBooking(block, point) {
    return withDayBooking(block, assignmentId => invoke("openAssignment", {assignmentId}), point);
  }
  function showContext(element, x, y, trigger = element, point = null, dayId = "", fromTouch = false) {
    // A native contextmenu may follow the keyboard event on Windows.
    // The chooser owns the interaction until it is dismissed.
    if (document.querySelector(".dp-day-choice")) return;
    closeContext();
    const info=orderInfo(element);
    const blockIds = getIds(element);
    if (!dayId && blockIds.length > 1 && element.matches(".dp-block")) {
      return withDayBooking(element, id => showContext(element, x, y, trigger, null, id), point);
    }
    const ids = dayId ? [dayId] : selectedOr(blockIds), items = getItems(ids), editable = items.length && items.every(canEdit);
    if(!info&&!ids.length)return;
    if(ids.length){selected = new Set(ids); updateSelectionDOM();}
    contextNode = document.createElement("div"); contextNode.className = "dp-context-menu"; contextNode.setAttribute("role", "menu");
    const canSplit = items.length === 1 && editable && !items[0].locked && items[0].hours > 0 && items[0].releaseStatus !== "released" && items[0].status !== "gereed";
    const actions = [["details", "Details / benodigdheden"], ...(ids.length === 1 ? [["edit", "Bewerken"]] : []), ...(canSplit ? [["split", "Splitsen"]] : []), ["transfer", "Naar ander project"], ["move", "Selectie verplaatsen"], ["people", "Mensen toevoegen"], ["resources", "Middelen toevoegen"], ["share", "Delen / uitnodigen"], ["release", "Vrijgeven"], ["return-work", "Terug naar werkvoorraad"], ["remove", "Uit dagplanning halen"]];
    const bookingActions=ids.length?actions.filter(([key])=>key==="share"?editable&&dialogs()?.canShare?.(items):editable||key==="details"):[];
    const menuActions=bookingActions.slice();
    menuActions.splice(editable?menuActions.length-1:menuActions.length,0,...orderActions(info));
    const heading=ids.length?bookingCount(ids.length):t(info?.horizontal?"Kolomvolgorde veranderen":"Rijvolgorde veranderen");
    const day = dayId && items[0] ? formatDate(items[0].date,{month:"short",year:"numeric"}) : "";
    contextNode.innerHTML = `<strong>${esc(heading)}</strong>` + (day ? `<span>${esc(day)}</span>` : "") + menuActions.map(([key,label,disabled])=>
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
    // WebKit can retarget the original touch's compatibility click to a
    // newly opened menu item. Require a separate gesture inside this menu.
    // Keyboard and assistive activation (detail 0) remain available.
    let waitForPress = fromTouch;
    if (waitForPress) contextNode.addEventListener("pointerdown", () => { waitForPress = false; }, {capture:true, once:true});
    contextNode.onclick = async event => {
      if (waitForPress && event.detail) { event.preventDefault(); event.stopPropagation(); return; }
      const action = event.target.closest("[data-context-action]")?.dataset.contextAction; if (!action) return;
      closeContext();
      if(action.startsWith("order-")||action.startsWith("line-"))return orderAction(info,action);
      if (!element.isConnected) return notify(t("Het werkpakket is intussen gewijzigd. Probeer opnieuw."), true);
      selected = new Set(ids);
      if (action === "details") return invoke("openDetails", dayId || blockIds[0]);
      if (action === "edit") return invoke("openAssignment", { assignmentId: ids[0] });
      if (action === "split") return invoke("openSplit", items[0]);
      if (action === "move") return invoke("openBatch", ids);
      if (action === "transfer") return invoke("openTransfer", ids);
      if (action === "people" || action === "resources") return setState({ panel: action });
      if (action === "share") return invoke("openShare", ids);
      if (action === "release") return commit(items.map(item => ({ ...item, releaseStatus: "released" })), "dayplanning_release", t("Werkpakketten vrijgegeven"));
      if (action === "return-work") return returnToBacklog(ids);
      if (action === "remove") return removeAssignments(ids);
    };
    contextNode.querySelector("button:not(:disabled)")?.focus();
  }
  function syncTeamBindings(item){if(!item.teamSnapshots?.length)return item;return {...item,teamIds:(item.teamIds||[]).filter(id=>{const team=item.teamSnapshots.find(team=>team.teamId===id);return team&&team.employeeIds.every(id=>employeeIds(item).includes(id))&&team.resourceBookings.every(row=>(item.resourceBookings||[]).some(booking=>booking.resourceId===row.resourceId&&booking.quantity>=row.quantity));})};}
  async function commit(items, reason = "dayplanning_board_updated", message = t("Planning gewijzigd"), removeIds = []) {
    if (reading()) return false;
    items=items.map(syncTeamBindings);
    if (pendingCommit || !items.length && !removeIds.length) return false;
    const existing = M().list(appState());
    if (items.some(item => !canEdit(item)) || removeIds.some(id => !canEdit(existing.find(a => a.id === id)))) { notify(t("Je hebt geen bewerkrechten voor deze afdeling."), true); return false; }
    const check = M().validate(appState(), items, { replacingIds: items.map(a => a.id), removeIds });
    if (!check.ok) { notify(check.errors.map(e => t(e.message)).join(" · "), true); return false; }
    pendingCommit = true;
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
      selected = new Set(check.items.map(item => String(item.id))); pendingCommit = false; render();
      notify(`${message}${check.warnings.length ? ` · ${check.warnings.map(e => t(e.message)).join(" · ")}` : ""}`);
      return true;
    } catch (error) { pendingCommit = false; render(); notify(error.message || t("Opslaan is niet gelukt."), true); return false; }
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
          close();paletteQueries.backlog="";includeStaffed=false;
          setState({panel:"backlog",backlogDepartmentId:view.departmentId,resourceId:"",resourceType:"",status:"all",query:""});
        }
      }}
    ]});
  }
  async function removeAssignments(ids) {
    const items = getItems(ids);
    if (!items.length || items.length !== ids.length || !items.every(canEdit)) return;
    if (items.some(item=>item.locked)) return notify(t("Ontgrendel dit werkpakket voordat je het verwijdert."),true);
    const snapshot = JSON.stringify(items);
    const fromSources = items.some(a => a.sourceAssignmentId || ["gantt", "ganttV2"].includes(a.source));
    if (fromSources) return returnToBacklog(ids);
    const name=items.map(item=>[item.title,item.date,item.startTime].filter(Boolean).join(" · ")).join("\n");
    if(!await W.UI.confirmDelete({title:t("Uit dagplanning halen"),name,message:t("Deze dagboekingen en hun inzet worden verwijderd. De projectactiviteiten blijven behouden.")}))return;
    if(snapshot!==JSON.stringify(getItems(ids)))return notify(t("Het werkpakket is intussen gewijzigd. Probeer opnieuw."),true);
    const action="dayplanning_removed",label=t("Dagboekingen verwijderd");
    if(await commit([],action,label,ids)&&appState().meta?.lastAction===action&&api().canUndo?.()){
      W.parent.CWSDelete.undo(label,()=>{
        if(reading()||!items.every(canEdit))return;
        root().querySelector('[data-action="undo"]')?.click();
      },W);
    }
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
    if((view.layout==="classic"||view.layout==="board"&&view.scale==="day")&&view.datedPeriod==="week")return setState({date:addDays(view.date,direction*7)});
    if((view.layout==="calendar"||view.layout==="board"&&view.scale==="day")&&view.datedPeriod==="month"){const next=asDate(view.date.slice(0,7)+"-01");next.setUTCMonth(next.getUTCMonth()+direction);return setState({date:iso(next)});}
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
  async function storePresets(saved) {
    if(!fitsPersonalLayout({savedViews:saved}))return false;
    const key=presetStorageKey();
    try { if(!key)throw Error(); W.localStorage.setItem(key,JSON.stringify(saved)); }
    catch { notify(t("De weergave kan niet in deze browser worden opgeslagen."),true); return false; }
    view.savedViews=saved;
    if(personal&&!await personal.saveNow()){notify(t("De persoonlijke weergave kon niet worden gesynchroniseerd."),true);return false;}
    render();return true;
  }
  function presetSnapshot(dateMode="fixed") {
    const snapshot=clone(view),keys=view.layout==="calendar"?["calendar","weekdays"]:[view.layout];
    delete snapshot.darkMode;delete snapshot.savedViews;delete snapshot.classicLines;snapshot.panel="";
    snapshot.orders=Object.fromEntries(keys.filter(key=>Object.hasOwn(view.orders,key)).map(key=>[key,view.orders[key].slice()]));
    return {state:snapshot,dateMode};
  }
  function activatePreset(preset) {
    const patch={workFilter:null,workPinned:undefined,workGroup:"",...preset.state,orders:{...view.orders,...preset.state.orders},classicLines:view.classicLines,savedViews:view.savedViews};
    if(["day","week","month"].includes(preset.dateMode)){
      patch.date=preset.dateMode==="week"?monday(today()):preset.dateMode==="month"?today().slice(0,7)+"-01":today();
      if(preset.dateMode==="week"){patch.scale="day";patch.periodDays=7;patch.datedPeriod="";}
      if(preset.dateMode==="day"){patch.scale="detail";patch.periodDays=0;patch.datedPeriod="";}
      if(preset.dateMode==="month"){patch.scale="day";patch.periodDays=dayDiff(addDays(patch.date,32).slice(0,7)+"-01",patch.date);patch.datedPeriod="";}
    }
    if(fitsPersonalLayout(patch))setState(patch);
  }
  function savePreset() {
    const content=document.createElement("div");content.className="dp-form-grid";
    content.innerHTML='<label>'+esc(t("Naam van deze weergave"))+'<input class="dp-input" name="viewName" maxlength="100" aria-label="'+esc(t("Naam van deze weergave"))+'"></label><label>'+esc(t("Periode van de weergave"))+'<select class="dp-select" name="viewDateMode">'+[["fixed","Vaste datum"],["day","Vandaag"],["week","Deze week"],["month","Deze maand"]].map(([id,label])=>'<option value="'+id+'">'+esc(t(label))+'</option>').join("")+'</select></label>';
    const input=content.querySelector("input"),mode=content.querySelector("select");
    W.UI.openModal({title:t("Weergave opslaan"),contentEl:content,actions:[{label:t("Annuleren"),onClick:({close})=>close()},{label:t("Opslaan"),className:"btn primary",onClick:async({close})=>{
      const name=input.value.trim();if(!name){input.focus();return;}
      const saved=storedPresets(view.savedViews).filter(preset=>preset.name!==name);
      saved.push({name,...presetSnapshot(mode.value)});if(await storePresets(saved))close();
    }}]});input.focus();
  }
  function managePresets() {
    const content=document.createElement("div");content.className="dp-form-grid";
    const saved=storedPresets(view.savedViews);
    content.innerHTML='<label>'+esc(t("Opgeslagen weergave"))+'<select class="dp-select" name="managedView">'+saved.map((preset,index)=>'<option value="'+index+'">'+esc(preset.name)+'</option>').join("")+'</select></label><label>'+esc(t("Naam van deze weergave"))+'<input class="dp-input" name="viewName" maxlength="100"></label><p role="status">'+(saved.length?'':esc(t("Er zijn nog geen opgeslagen weergaven.")))+'</p>';
    const select=content.querySelector("select"),name=content.querySelector("input");
    const current=()=>saved[Number(select.value)],refresh=()=>{name.value=current()?.name||"";name.disabled=!current();};select.onchange=refresh;refresh();
    const run=async(action,close)=>{
      const index=Number(select.value);if(!current())return;
      if(action==="delete"){
        if(!await W.UI.confirmDelete({title:t("Weergave verwijderen"),name:current().name}))return;
        saved.splice(index,1);
      }
      else if(action==="update")saved[index]={name:current().name,...presetSnapshot(current().dateMode||"fixed")};
      else{const value=name.value.trim();if(!value){name.focus();return;}if(saved.some((preset,i)=>i!==index&&preset.name===value)){content.querySelector('[role=status]').textContent=t("Deze weergavenaam bestaat al.");return;}saved[index]={...current(),name:value};}
      if(await storePresets(saved))close();
    };
    W.UI.openModal({title:t("Weergaven beheren"),contentEl:content,actions:[{label:t("Sluiten"),onClick:({close})=>close()},...(saved.length?[["rename","Naam wijzigen"],["update","Huidige indeling bewaren"],["delete","Weergave verwijderen"]].map(([id,label])=>({label:t(label),onClick:({close})=>run(id,close)})):[])]});
  }
  function startView(key) {
    const base={projectId:"",resourceId:"",resourceType:"",query:"",status:"all",freeOnly:false,freeFrom:"",freeTo:"",myPlanning:false,workOwner:"",workStatus:"",workSort:null,workPinned:undefined,workFilter:null,workGroup:"",collapsed:[],columnWidths:{},workColumnOrder:[],workHiddenColumns:[],workColumnWidths:{},timeAxis:"top",contentZoom:100,mobilePresentation:"planning",panel:"",date:monday(today()),scale:"day",periodDays:7,datedPeriod:"",lens:"work",groups:["project","phase","activity"],layout:"board",columns:["project","activity","date","time","people","resources","hours","status"]};
    const choices={
      engineering:{layout:"work-stock",groups:["activity"],workColumnOrder:["projectNumber","title","client","owners","workStatus","action","order","hours","assignedHours","remainingHours","planningStatus"]},
      workshop:{layout:"work-sequence",lens:"people",groups:["people"]},
      installation:{layout:"board",periodDays:0,datedPeriod:"week",groups:["project"],leftWidth:228,columns:["project","location","activity","date","time","teams","people","resources","hours","status"]},
      reset:{rowOrder:[],orders:{},listLayout:{},classicHeaders:{},zoom:100,periodDays:0,datedPeriod:"week",groups:["project"],leftWidth:228}
    };
    if(!choices[key])return;
    const label=({engineering:"Engineering",workshop:"Werkplaats",installation:"Montage"})[key],department=(api()?.departments?.list?.(appState())||[]).find(row=>String(row.name||row.label||row.id).trim().toLowerCase()===String(label).toLowerCase());
    setState({...base,...choices[key],departmentId:department?.id||""});
    if(label&&!department)notify(t("Deze afdeling is nog niet ingericht. De indeling toont de beschikbare gegevens."));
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
      const tab = target.closest("[data-presentation]"), period = target.closest("[data-period]");
      if (tab || period) {
        const layout=tab?.dataset.presentation||"board";
        const key=period?.dataset.period;
        const change= key ? {scale:key==="day"?"detail":"day",datedPeriod:key==="day"?"":key,periodDays:0} : {};
        setState({layout,panel:"",mobilePresentation:"planning",...change});
        root().querySelector(key?`[data-period="${key}"]`:`[data-presentation="${layout}"]`)?.focus({preventScroll:true});
        return;
      }
      if (lens) return setState({ ...(["work-stock","work-sequence"].includes(view.layout)?{layout:lens.dataset.lens==="work"?"work-stock":"work-sequence"}:{}), lens: lens.dataset.lens, groups: lens.dataset.lens === "people" ? ["people"] : lens.dataset.lens === "resources" ? ["resources"] : view.lens==="work" ? view.groups : view.datedPeriod==="week" ? ["project"] : ["project", "phase", "activity"], resourceType: "", resourceId: "", collapsed: [] });
      if (scale) return setState({ scale: scale.dataset.scale,datedPeriod:"",periodDays:0 });
      if (department) return setState({ departmentId: department.dataset.department, resourceId: "", collapsed: [] });
      const actionNode = target.closest("[data-action]"), action = actionNode?.dataset.action, block = target.closest("[data-assignment-id]");
      if (actionNode?.disabled || target.closest("[data-project-details]")) return;
      if (target.closest("[data-sort-handle],.dp-row-grip"))return openOrderMenu(target.closest("[data-order-row],[data-row-drag]"));
      if (target.closest(".dp-grip") && target.closest("[data-column]"))return openOrderMenu(target.closest("[data-column]"));
      if (action === "board-density") {
        compactToolbar=!compactToolbar;
        moreOpen=!compactToolbar;
        toolbarPreference(compactToolbar);
        render();
        root().querySelector('[data-action="board-density"]')?.focus({preventScroll:true});
        return;
      }
      if(action==="unassigned-day"){
        const key=actionNode.dataset.bookingDay;
        if(!key)return;
        if(expandedBookingDays.has(key))expandedBookingDays.delete(key);
        else expandedBookingDays.add(key);
        render();
        const control=root().querySelector(`[data-booking-day="${CSS.escape(key)}"]`);
        control?.focus({preventScroll:true});
        return;
      }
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
      if(W.CWSPlanboardPresentation?.action(action))return;
      if (action === "swap-axis") return setState({timeAxis:view.timeAxis==="left"?"top":"left",mobilePresentation:"planning"});
      if (action === "weekend") return setState({weekend:!showWeekends()});
      if (action === "custom-range") return choosePeriod();
      if(action==="copy-week"&&view.layout==="classic"&&view.datedPeriod==="week")return invoke("openSeries",lastItems.map(a=>String(a.id)),false,1);
      if(action==="view-fullscreen"){
        const workspace=W.parent?.document?.getElementById("workspaceFullscreen");
        if(workspace){workspace.click();return;}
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
      if(action==="team-details")return invoke("openTeam",actionNode.dataset.value);
      if (action === "resource-details") { const resource = allResources.find(r => String(r.id) === actionNode.dataset.value); return invoke(isPerson(resource) ? "openEmployee" : "openResource", actionNode.dataset.value); }
      if (action === "classic-line") return editClassicLine(actionNode.closest("[data-board-day]")?.dataset.boardDay,actionNode.dataset.id);
      if (action === "columns"&&["work-stock","work-sequence"].includes(view.layout))return W.CWSPlanboardWork.openColumns();
      if (action === "columns") return invoke("openColumns");
      if (action === "filters") return setState({ filtersOpen: !view.filtersOpen });
      if (action === "clear-availability") return setState({freeOnly:false});
      if (action === "clear-filters") return setState({workFilter:null,workStatus:"",workOwner:"",myPlanning:false,freeOnly:false,freeFrom:"",freeTo:"",projectId: "", resourceType: "", resourceId: "", query: "", status: "all" });
      if (action === "toggle-layout") return setState({ layout: view.layout === "board" ? "table" : "board" });
      if (action === "company-boards") return W.CWSBoardGrid?.open();
      if (action === "reload-personal") return personal?.load(true);
      if (action === "save-view") return savePreset();
      if (action === "manage-views") return managePresets();
      if (action === "publish-board") return publishBoard();
      if (action === "my-planning") {setState({myPlanning:!view.myPlanning,projectId:"",resourceId:"",resourceType:"",query:"",status:"all",freeOnly:false,lens:"work",groups:["project","activity"],layout:"board"});if(view.myPlanning&&!myResourceIds().length)notify(t("Je account is nog niet gekoppeld aan een medewerker. Vraag de beheerder om de koppeling te controleren."));return;}
      if(action==="print"&&["work-stock","work-sequence"].includes(view.layout))return W.CWSPlanboardWork.print();
      if(action==="export-csv"&&["work-stock","work-sequence"].includes(view.layout))return W.CWSPlanboardWork.exportCsv();
      if (action === "keep-visible") {
        selected = new Set(selectionScope()); lastSelected = ""; selectionAnchor = null;
        return updateSelectionDOM();
      }
      if (["batch","transfer","repeat-series","sequence","simulate-move","print-selection","share"].includes(action) &&
          selectionScope().length !== selected.size) return notify(hiddenSelectionWarning(), true);
      if (action === "print" || action === "print-selection") return R02()?.advanced.has(view.layout) ? R02().print(r02Context(),action === "print-selection" ? [...selected] : null) : invoke("print", action === "print-selection" ? [...selected] : null);
      if(action==="smart-import")return (W.CWSSmartImport||W.parent?.CWSSmartImport)?.open();
      if (action === "export-csv") return exportCSV();
      if (action === "backlog" || action === "people-picker" || action === "resources-picker") { if(action === "backlog") includeStaffed = false; const panel = { backlog: "backlog", "people-picker": "people", "resources-picker": "resources" }[action]; return setState({ panel: view.panel === panel ? "" : panel }); }
      if (action === "close-panel") return setState({ panel: "" });
      if (action === "clear-selection") { selected.clear(); lastSelected = ""; selectionAnchor = null; return updateSelectionDOM(); }
      if(action==="repeat-series"||action==="sequence")return invoke("openSeries",[...selected],action==="sequence");
      if (action === "simulate-move") return invoke("openMoveScenario", [...selected]);
      if (action === "batch") return invoke("openBatch", [...selected]);
      if (action === "transfer") return invoke("openTransfer", [...selected]);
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
      if (action === "details") return withDayBooking(block, id => invoke("openDetails", id));
      if (action === "edit-assignment") return openBooking(block);
      if (action === "block-menu") return showContext(block, event.clientX || actionNode.getBoundingClientRect().left, event.clientY || actionNode.getBoundingClientRect().bottom, actionNode);
      const checkbox = target.closest("[data-select-id]");
      if (checkbox) return select(block ? getIds(block) : [checkbox.dataset.selectId], event, checkbox.checked);
      if (action === "select-all" || target.closest("[data-resize]")) return;
      if (block) return select(getIds(block), event);
    };
    el.onchange = event => {
      const target = event.target;
      if (target.dataset.action === "include-staffed") { includeStaffed = target.checked; return render(); }
      if (target.dataset.action === "select-all") { selected = target.checked ? new Set(lastItems.map(a => String(a.id))) : new Set(); return updateSelectionDOM(); }
      const field = target.dataset.dp; if (!field || ["query", "paletteQuery"].includes(field)) return;
      if(field==="start-view")return startView(target.value);
      if(field==="freeOnly")return setState({freeOnly:target.checked});
      if(field==="freeFrom"||field==="freeTo"){
        setState({[field]:target.value});
        if((view.freeFrom||view.freeTo)&&!(view.freeFrom&&view.freeTo&&view.freeFrom<view.freeTo))notify(t("Kies een begin- en eindtijd op dezelfde dag."),true);
        return;
      }
      if (["cardSize","cardDetail","cardColour","zoom","defaultDuration"].includes(field)) return setState({[field]:target.value});
      if (field === "departmentId") return setState({departmentId:target.value, resourceId:"", collapsed:[]});
      if (field === "layout") return setState({layout:target.value,...(target.value==="work-stock"?{lens:"work"}:target.value==="work-sequence"&&view.lens==="work"?{lens:"people"}:{}),datedPeriod:({classic:"week",calendar:"month"})[target.value]||""});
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
        const preset=view.savedViews[Number(target.value)];
        if(target.value!=="" && preset){
          activatePreset(preset);
        }
        return;
      }
      if(field==="resourceType"){const groups=target.value==="team"?["teams"]:target.value==="employee"?["people"]:["resources"];return setState({resourceType:target.value,resourceId:"",...(view.lens!=="work"?{groups,lens:target.value==="employee"?"people":"resources"}:{}),collapsed:[]});}
      if (["projectId", "resourceId", "status", "backlogDepartmentId"].includes(field)) return setState({[field]:target.value});
    };
    el.oninput = event => {
      const field = event.target.dataset.dp;
      // WebKit can deliver a completed date via input without a change event.
      // Keep keyboard segments in draft until Enter or blur commits the edit.
      if (event.target === dateInput && !editingSegment && !dateDraft &&
          dateInput.value !== view.date && M().validDate(dateInput.value)) {
        return finishDateEdit();
      }
      // Combine input events arriving in one frame. Save the final query
      // synchronously so navigating away cannot discard the current filter.
      if (field === "query") { view.query = event.target.value; saveView(); scheduleRender(); }
      if (field === "paletteQuery") { paletteQueries[view.panel] = event.target.value; scheduleRender(); }
    };
    el.ondblclick = event => {
      const resize=event.target.closest("[data-column-resize]");
      if(resize)return fitColumn(resize.dataset.columnResize);
      if (suppressClick || clicksSinceDrag < 2) return;
      const project = event.target.closest("[data-project-details]");
      if (project) return projectDetails(project.dataset.projectDetails);
      if (event.target.closest("button,input,select,[data-resize]")) return;
      const free=event.target.closest("[data-free-cell]");
      if(free)return editClassicCell(free);
      const block = event.target.closest("[data-assignment-id]");
      if (block) return openBooking(block, event);
      const resourceRow = event.target.closest(".dp-row-label")?.closest("[data-resource-id]");
      if (resourceRow && !resourceRow.dataset.resourceId) {
        const row = lastRows.find(value=>value.key===resourceRow.dataset.rowKey);
        if (row?.projectId && row.key.endsWith("/project:"+row.projectId)) return projectDetails(row.projectId);
      }
      if(resourceRow?.dataset.resourceKind==="teams")return invoke("openTeam",resourceRow.dataset.resourceId);
      if (resourceRow?.dataset.resourceId) { const resource = allResources.find(r => String(r.id) === resourceRow.dataset.resourceId); return invoke(isPerson(resource) ? "openEmployee" : "openResource", resourceRow.dataset.resourceId); }
      const day = event.target.closest("[data-board-day]");
      if (day && CP()?.canEdit?.() && !event.target.closest("[data-classic-line],thead")) {
        return invoke("openAssignment", {date:day.dataset.boardDay,departmentId:view.departmentId,projectId:view.projectId,resourceId:view.resourceId});
      }
      const track = event.target.closest(".dp-track"); if (!track) return;
      const at = pointOnTrack(track, event.clientX, event.clientY);
      if (view.scale !== "detail") return setState({ date: at.date, scale: "detail" });
      if (!CP()?.canEdit?.()) return;
      invoke("openAssignment", { ...rowDefaults(track,at), date: at.date, startTime: time(at.minute), endTime: time(Math.min(1440, at.minute + view.defaultDuration)), resourceId: track.dataset.resourceId });
    };
    el.oncontextmenu = event => {
      if(view.layout==="monitor")return;
      const node=event.target.closest("[data-assignment-id],[data-classic-line],[data-column],[data-group],[data-weekday],[data-row-drag],.dp-row-label,.dp-group-row");
      if(node&&(node.dataset.assignmentId||CP()?.canEdit?.())){event.preventDefault();showContext(node,event.clientX,event.clientY,node,event);}
    };
    el.onkeydown = event => {
      if (event.key==="Escape" && moreOpen && event.target.closest(".dp-header") && !event.defaultPrevented) {
        event.preventDefault();
        const toggle=el.querySelector('[data-action="more-r05"]');
        toggle.click(); toggle.focus(); return;
      }
      keyboard(event);
    };
    el.onpointerdown = pointerDown;
    el.ondragstart = nativeDragStart;
    el.ondragover = nativeDragOver;
    el.ondrop = nativeDrop;
    el.ondragend = () => endNativeDrag(true);
    el.ondragleave = event => {
      if (nativeDrag && !el.contains(event.relatedTarget)) clearHover(nativeDrag);
    };
  }
  // A second keypress can arrive while the first save still owns pendingCommit.
  // Keep the intended steps, never a stale copy of the booking. Recheck the
  // active company, selection and edit permissions before applying each step.
  let keyboardRun = null;
  function keyboardScope() {
    const identity = W.parent.CWSCompany?.get?.() || W.CWSCompany?.get?.();
    return JSON.stringify([identity?.companyId,identity?.email,identity?.supportSession?.id,
      view.scale, view.layout, view.timeAxis, view.date, view.departmentId,view.timeStep,view.dayStart,view.dayEnd]);
  }
  async function moveWithKeys(block, edge, delta, repeat) {
    const ids = selectedOr(getIds(block)), clock = view.scale === "detail" && !block.closest("[data-board-day]");
    const scope = keyboardScope(), key = JSON.stringify([scope,ids,clock,edge]);
    if (keyboardRun) {
      // Avoid replaying an unbounded OS auto-repeat after a slow connection.
      if (keyboardRun.key === key && (!repeat || !keyboardRun.steps.length)) keyboardRun.steps.push(delta);
      return;
    }
    if (pendingCommit || !ids.length) return;
    const run = keyboardRun = { key, steps:[delta] };
    try {
      while (run.steps.length && keyboardRun === run && initialized && scope === keyboardScope()) {
        const items = getItems(ids);
        if (items.length !== ids.length || items.some(item => !canEdit(item))) break;
        const step = run.steps.shift();
        let proposed, removeIds;
        if (clock) proposed = items.map(item => changeClock(item, step * view.timeStep, edge));
        else if (edge) {
          const drag = { items, ids: items.map(item => item.id), resize: edge };
          proposed = resizeCalendar(drag, step);
          if (drag.invalidRange) return notify(t("De einddatum moet op of na de begindatum liggen."), true);
          removeIds = drag.removeIds;
        } else proposed = items.map(item => M().shift(item, { days: step }));
        const ok = await commit(proposed, edge ? "dayplanning_resize" : "dayplanning_move",
          clock || edge ? t("Tijd aangepast") : t("Werk verplaatst"), removeIds);
        if (!ok || ids.some(id => !selected.has(String(id)))) break;
        // A date change can move a focused booking into another lane of a tall row.
        const active=document.activeElement?.closest('.dp-block');
        if(active && ids.includes(active.dataset.assignmentId)){
          const bounds=active.getBoundingClientRect(), scroll=active.closest('[data-dp-scroll]');
          const viewport=scroll?.getBoundingClientRect(), header=scroll?.querySelector('.dp-axis-row')?.getBoundingClientRect();
          const vertical=W.CWSPlanboardAxes?.vertical(active);
          if(viewport && (bounds.top<(vertical?viewport.top:header?.bottom??viewport.top) || bounds.bottom>viewport.bottom ||
            bounds.left<(vertical?header?.right??viewport.left:viewport.left) || bounds.right>viewport.right)){
            active.scrollIntoView({block:'center',inline:'center'});
          }
        }
      }
    } finally { if (keyboardRun === run) keyboardRun = null; }
  }

  function keyboard(event) {
    const target = event.target;
    if (event.key === "Escape") { if (dragging) cancelDrag(); closeContext(); return; }
    if (view.layout === "monitor") return;
    if (target.matches("input,textarea,select")) return;
    if(event.altKey || event.key==="ContextMenu" || event.shiftKey&&event.key==="F10"){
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
    if (event.key === "Enter" || event.key === "F2") { event.preventDefault(); return openBooking(block); }
    if (event.key === " ") { event.preventDefault(); return select(getIds(block), { ctrlKey: true }); }
    if (event.key === "ContextMenu" || event.key === "F10" && event.shiftKey) { event.preventDefault(); const box = block.getBoundingClientRect(); return showContext(block, box.left, box.bottom); }
    if (event.altKey && !event.shiftKey && (W.CWSPlanboardAxes?.vertical(block)?["ArrowUp","ArrowDown"]:["ArrowLeft","ArrowRight"]).includes(event.key)) {
      event.preventDefault();
      return moveWithKeys(block, target.dataset.resize, ["ArrowLeft","ArrowUp"].includes(event.key) ? -1 : 1, event.repeat);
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
    if(kind!=="people"){
      const from=resourceById.get(fromId),to=resourceById.get(toId);
      if(!from||!to||from.type!==to.type||from.planningMode!==to.planningMode||String(from.unit||"")!==String(to.unit||""))return {...next,shiftError:t("Kies een middel met hetzelfde type en dezelfde eenheid.")};
    }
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
    const projectIds = [...new Set(items.map(item => item.projectId))], context = { date: at.date || view.date, departmentId, projectId: rowElement?.dataset.projectId || (projectIds.length === 1 ? projectIds[0] : view.projectId), resourceId: row?.resourceId || "" };
    if (at.minute != null && view.scale === "detail") { context.startTime = time(at.minute); context.endTime = time(Math.min(1440, at.minute + view.defaultDuration)); }
    // A project heading may contain several activities. Never pick its first task.
    if (!context.projectId && row?.key) { const match = row.key.match(/\/project:([^/]+)/); if (match && Object.hasOwn(appState().projects?.byId || {}, match[1])) context.projectId = match[1]; }
    return context;
  }
  function backlogItem(payload, bookingId) {
    if (payload.kind === "assignment") return getItems([payload.id])[0];
    if (payload.workItemId) {
      const row = W.CWSPlanboardWorkModel.list(appState()).find(work=>work.id===payload.workItemId && work.projectId===payload.projectId);
      if (!row || row.ganttTaskId || !(row.unallocatedHours>0 || (row.loose && row.hours===null && !row.bookingIds.length))) return null;
      const people = [...new Set([...row.ownerIds,...row.resourceIds].filter(id=>isPerson(resourceById.get(id))))];
      return M().normalize({id:bookingId || "work_"+crypto.randomUUID(),date:view.date,title:row.title,
        projectId:row.projectId,workItemId:row.id,departmentId:row.departmentId,hours:row.unallocatedHours,
        requiredPeople:Math.max(1,people.length),employeeIds:people,
        resourceBookings:row.resourceIds.filter(id=>!people.includes(id)).map(resourceId=>({resourceId,quantity:1}))});
    }
    const task = M().sourceTasks(appState()).find(source => source.projectId === payload.projectId && source.id === payload.id);
    if (!task) return null;
    return M().normalize({ id: bookingId || "work_" + crypto.randomUUID(), projectId: task.projectId, ganttTaskId: task.ganttTaskId,
      title: task.title, departmentId: task.departmentId, date: M().validDate(task.start) ? task.start : view.date,
      hours: task.hours, requiredPeople: task.row?.requiredPeople ?? 1, locked: task.row?.locked === true });
  }
  function directReservation(defaults,ids,id=uid()) {
    const st=appState(),catalogue=ids.map(value=>resourceById.get(String(value)));
    if(!defaults.projectId||!Object.hasOwn(st.projects?.byId||{},defaults.projectId)||!catalogue.length||catalogue.some(resource=>!resource||resource.active===false))return null;
    const date=defaults.date||view.date,people=catalogue.filter(isPerson),supplies=catalogue.map(resource=>M().availability(st,resource,date));
    let startTime="",endTime="",hours=null,bookingMode;
    if(view.scale==="detail"){
      const start=Math.min(1440-view.timeStep,atMinute(defaults.startTime)),end=Math.min(1440,start+view.defaultDuration);
      startTime=time(start);endTime=time(end);
    }else if(supplies.every(supply=>supply.known&&supply.reservationIntervals.length)){
      const start=Math.max(...supplies.map(supply=>Math.min(...supply.reservationIntervals.map(span=>minutes(span.start))))),end=Math.min(...supplies.map(supply=>Math.max(...supply.reservationIntervals.map(span=>minutes(span.end)))));
      if(end>start){startTime=time(start);endTime=time(end);}
    }else if(supplies.every(supply=>supply.hoursKnown)){
      bookingMode="daily-hours";hours=people.length?people.reduce((sum,resource)=>sum+(supplies[catalogue.indexOf(resource)].hours||0),0):0;
    }
    let item=M().reservation(st,{id,projectId:defaults.projectId,departmentId:defaults.departmentId||"",title:st.projects.byId[defaults.projectId].name||defaults.projectId,date,startTime,endTime,hours,requiredPeople:people.length,employeeIds:people.map(resource=>String(resource.id)),resourceBookings:catalogue.filter(resource=>!isPerson(resource)).map(resource=>({resourceId:String(resource.id),quantity:1})),...(bookingMode?{bookingMode}:{}),releaseStatus:"concept",status:"gepland"});
    if(startTime&&endTime)item.hours=M().assignedHours(st,item);
    return item;
  }
  const atMinute=value=>minutes(value)??480;
  async function applyPayload(payload, target = null, at = {}, bookingId) {
    const proposal = workDropProposal(payload, target, at, bookingId);
    if (!proposal || proposal.kind === "noop") return;
    if (proposal.kind === "error") return notify(proposal.message, true);
    if (proposal.kind === "edit") return invoke("openAssignment", proposal.defaults);
    if (proposal.kind === "split") return invoke("openSplit", proposal.item, proposal.defaults);
    return commit(proposal.items, proposal.reason, proposal.message);
  }
  // Preview and drop resolve the same package and slot. Recompute at release
  // against the current state; never save an earlier hover or a second demand.
  function workDropProposal(payload, target, at, bookingId) {
    try { return resolveWorkDrop(payload, target, at, bookingId); }
    catch (error) {
      if (error.message !== "TEAM_SNAPSHOT_INVALID") throw error;
      return {kind:"error",message:t("Deze ploeg is niet beschikbaar. Controleer de medewerkers en middelen.")};
    }
  }
  function resolveWorkDrop(payload, target, at, bookingId) {
    if (!payload || !["assignment", "source", "resource", "crew", "projects", "resources"].includes(payload.kind)) return;
    const assigned = (items, name) => ({kind:"commit", items, name, reason:"dayplanning_resource_assigned", message:t("Inzet toegevoegd aan werkpakket")});
    const scheduled = (item, name, reason) => ({kind:"commit", items:[item], name, reason, message:t("Werk ingepland")});
    const block = target?.closest?.("[data-assignment-id]");
    if (!block && selected.size && (payload.kind === "crew" || payload.kind === "resource" && !target)
        && selectionScope().length !== selected.size) return {kind:"error",message:hiddenSelectionWarning()};
    if(["projects","resources"].includes(payload.kind)){
      if(!CP()?.canEdit?.() || !Array.isArray(payload.ids))return;
      const ids=[...new Set(payload.ids.map(String))];
      if(!ids.length)return;
      if(payload.kind==="projects"){
        if(ids.length!==1||!Object.hasOwn(appState().projects?.byId||{},ids[0]))return {kind:"error",message:t("Kies één project.")};
        const defaults={...rowDefaults(target,at),projectId:ids[0],date:target?.closest("[data-board-day]")?.dataset.boardDay||at.date||view.date};
        const team=target?.closest?.('[data-resource-kind="teams"]')&&activeTeams().find(team=>team.id===defaults.resourceId),snapshot=team&&teamModel().capture(appState(),team.id);
        let direct=!target?.closest("[data-assignment-id]")&&defaults.resourceId&&directReservation(defaults,snapshot?[...snapshot.employeeIds,...snapshot.resourceBookings.map(row=>row.resourceId)]:[defaults.resourceId],bookingId);
        if(direct&&team)direct=teamModel().attach(appState(),direct,team.id);
        return direct ? scheduled(direct,team?.name || resourceName(defaults.resourceId),"dayplanning_reservation_created") : {kind:"edit",defaults};
      }
      if(ids.some(id=>!resourceById.has(id)))return;
      if(ids.length===1)return resolveWorkDrop({kind:"resource",id:ids[0]},target,at,bookingId);
      const items=block?getItems(getIds(block)):[];
      if(!items.length||items.some(item=>!item.startTime||!item.endTime||item.locked||!canEdit(item)))return {kind:"error",message:t("Selecteer een bewerkbaar werkpakket met een tijdvak.")};
      return assigned(items.map(item=>ids.reduce((next,id)=>addResourceTo(next,id),item)),ids.map(resourceName).join(", "));
    }
    if (payload.kind === "crew") {
      const team = M().crews(appState()).find(team => team.id === payload.id);
      if (!team || !CP()?.canEdit?.()) return;
      const items = getItems(block ? getIds(block) : [...selected]);
      if (!items.length && !block) {
        const snapshot = teamModel().capture(appState(),team.id);
        const ids = [...snapshot.employeeIds,...snapshot.resourceBookings.map(row=>row.resourceId)];
        const reservation = directReservation(rowDefaults(target,at),ids,bookingId);
        if (reservation) return scheduled(teamModel().attach(appState(),reservation,team.id), team.name, "dayplanning_team_reserved");
        return {kind:"error",message:t("Kies een project of selecteer een bewerkbaar werkpakket.")};
      }
      if (!items.length || items.some(item=>item.locked||!canEdit(item))) return {kind:"error",message:t("Selecteer een bewerkbaar werkpakket met een tijdvak.")};
      return assigned(items.map(item=>teamModel().attach(appState(),item,team.id)), team.name);
    }
    if (payload.kind === "resource") {
      const resource = allResources.find(r => String(r.id) === String(payload.id)); if (!resource) return;
      const ids = block ? getIds(block) : target ? [] : [...selected], items = getItems(ids);
      if (!items.length) {
        if (block) return {kind:"error",message:t("Het werkpakket is intussen gewijzigd. Probeer opnieuw.")};
        const defaults = rowDefaults(target, at); defaults.resourceId = payload.id;
        const direct = target && directReservation(defaults,[payload.id],bookingId);
        return direct ? scheduled(direct,resourceName(payload.id),"dayplanning_reservation_created") : {kind:"edit",defaults};
      }
      if (items.some(item => !item.startTime || !item.endTime)) return {kind:"edit",defaults:{ assignmentId: items[0].id, resourceId: payload.id, ...at.date ? { date: at.date } : {} }};
      return assigned(items.map(item => addResourceTo(item, payload.id)), resourceName(payload.id));
    }
    const item = backlogItem(payload, bookingId);
    if (!item) return;
    if (!target) return {kind:"edit", defaults:payload.kind === "source" ? item : { assignmentId: item.id }};
    const row = target.closest("[data-resource-id],[data-mobile-resource-id]");
    const resourceId = row?.dataset.resourceId || row?.dataset.mobileResourceId;
    const teamRow = row?.dataset.resourceKind === "teams";
    const team = teamRow && activeTeams().find(entry=>entry.id===resourceId);
    if (teamRow && !team) return {kind:"error",message:t("Deze ploeg is niet beschikbaar. Controleer de medewerkers en middelen.")};
    const name = team ? team.name : resourceId && resourceName(resourceId);
    const attach = value => team ? teamModel().attach(appState(),value,team.id) : addResourceTo(value,resourceId);
    const person = !team && resourceId && isPerson(resourceById.get(resourceId));
    const timed = item.startTime && item.endTime;
    const date = at.date || (timed ? item.date : view.date);
    const sameSlot = timed && date === item.date && (view.scale !== "detail" || at.minute == null ||
      (at.minute >= minutes(item.startTime) && at.minute < minutes(item.endTime)));
    const staffed = person && timed && employeeIds(item).some(id => isPerson(resourceById.get(id)));
    if (resourceId && (sameSlot || staffed)) {
      if (!sameSlot && item.hours > 0) {
        const startTime = view.scale === "detail" && at.minute != null ? time(at.minute) : item.startTime;
        return {kind:"split", item, defaults:{ date, employeeId: resourceId, startTime }};
      }
      const attached = team ? item.teamIds || [] : person ? employeeIds(item) : resourceIds(item);
      if (attached.includes(resourceId)) return {kind:"noop", item, name};
      const next = attach(item);
      if (person && !next.requiredPeople) next.requiredPeople = 1;
      return assigned([next], name);
    }
    const start = view.scale === "detail" && at.minute != null ? Math.min(at.minute, 1440-view.timeStep) : minutes(item.startTime) ?? 480;
    const estimatedMinutes = (item.hours || 1) * 60 / Math.max(1, item.requiredPeople);
    const duration = timed ? minutes(item.endTime) - minutes(item.startTime) : Math.max(view.timeStep, Math.min(60, Math.ceil(estimatedMinutes / view.timeStep) * view.timeStep));
    let next = { ...item, date, startTime: time(start), endTime: time(Math.min(1440, start + duration)) };
    if (resourceId) next = attach(next);
    if (person && !next.requiredPeople) next.requiredPeople = 1;
    return scheduled(next, name, "dayplanning_work_scheduled");
  }
  let dragOrder=null, nativeDrag=null;
  function startNativeDrag(node,payload) {
    nativeDrag = {node,payload,previewId:payload.kind==="source"?"work_"+crypto.randomUUID():uid()};
  }
  function clearHover(drag) {
    stopEdgeScroll(drag);
    drag.previewTrack = null;
    document.querySelectorAll(".dp-drop-target").forEach(node=>node.classList.remove("dp-drop-target"));
    const label=root()?.querySelector(".dp-drag-preview");
    if (label) label.hidden=true;
  }
  function restoreDragScroll(drag) {
    for (const [scroller,position] of drag.origins || []) {
      if (scroller.isConnected) scroller.scrollTo({...position,behavior:"instant"});
    }
  }
  function endNativeDrag(cancelled=false) {
    // Chromium can continue its built-in drag autoscroll after Escape until
    // the pointer moves. Restore the original viewport and replace that
    // scroll target, also discarding any temporarily extended row window.
    const restore = cancelled && nativeDrag?.origins?.size;
    if (nativeDrag) {
      if (nativeDrag.payload.kind==="free") nativeDrag.node.draggingFree=false;
      clearHover(nativeDrag);
      if (cancelled) restoreDragScroll(nativeDrag);
    }
    nativeDrag=null; dragOrder=null; draggedCrew=null;
    if (restore) render();
  }
  function stopEdgeScroll(drag) {
    if (drag?.edgeFrame) cancelAnimationFrame(drag.edgeFrame);
    if (drag) drag.edgeFrame=0;
  }
  // Continue scrolling while the pointer is held still. Re-evaluate the exact
  // slot below it after each step; scrolling itself never commits a change.
  function edgeScroll(drag,event,target) {
    const scroller = target?.closest(".dp-scroll") || (drag.resize && drag.sourceTrack?.closest(".dp-scroll"));
    if (!scroller) return stopEdgeScroll(drag);
    drag.origins ||= new Map();
    if (!drag.origins.has(scroller)) drag.origins.set(scroller,{left:scroller.scrollLeft,top:scroller.scrollTop});
    const rect=scroller.getBoundingClientRect(), x=event.clientX, y=event.clientY;
    const axis=drag===nativeDrag && dragOrder;
    const horizontal=!axis || axis.horizontal, vertical=!axis || !axis.horizontal;
    const labelWidth=drag.kind==="block"&&!drag.dated ? view.timeAxis==="left"?144:view.leftWidth : 0;
    const dx = !horizontal ? 0 : x>rect.right-32 ? 1 : x<rect.left+labelWidth+24 ? -1 : 0;
    const dy = !vertical || (drag.resize && view.timeAxis!=="left") ? 0
      : y>rect.bottom-28 && (drag.kind!=="block" || y>drag.startY+5) ? 1
      : y<rect.top+48 && (drag.kind!=="block" || y<drag.startY-5) ? -1 : 0;
    if (!dx && !dy) return stopEdgeScroll(drag);
    drag.edge = {scroller,dx,dy,event};
    if (drag.edgeFrame) return;
    let last = performance.now() + 100;
    const tick = now => {
      if ((drag!==dragging && drag!==nativeDrag) || !drag.node.isConnected) return stopEdgeScroll(drag);
      if (now < last+16) {drag.edgeFrame=requestAnimationFrame(tick);return;}
      const {scroller,dx,dy,event} = drag.edge;
      const left=scroller.scrollLeft, top=scroller.scrollTop, distance=Math.min(24,Math.round((now-last)*.5));
      last=now;
      scroller.scrollBy(dx*distance,dy*distance);
      if ((left===scroller.scrollLeft && top===scroller.scrollTop) || !scroller.isConnected) return stopEdgeScroll(drag);
      W.CWSPlanboardViewport?.extendForDrag?.(scroller);
      drag.edgeFrame=requestAnimationFrame(tick);
      if (drag===nativeDrag) nativeHover(event,document.elementFromPoint(event.clientX,event.clientY));
      else pointerMove(event);
    };
    drag.edgeFrame=requestAnimationFrame(tick);
  }
  function nativeDragStart(event) {
    dragOrder=orderInfo(event.target);
    draggedCrew = null;
    const column = event.target.closest("[data-column]"), chip = event.target.closest("[data-group]"), row = event.target.closest("[data-row-drag]"), picker = event.target.closest("[data-payload]");
    const payload = event.target.closest("[data-sort-handle],[data-weekday]") && dragOrder ? {kind:"order",key:dragOrder.key} : column ? { kind: "column", key: column.dataset.column } : chip ? { kind: "group", key: chip.dataset.group } : row ? { kind: "row", key: row.dataset.rowDrag } : picker ? JSON.parse(picker.dataset.payload) : null;
    if (!payload) { event.preventDefault(); return; }
    // WebKit may strip the custom MIME type during native drag. Only allow
    // a fallback for an ongoing crew drag from this board, never pasted text.
    if (picker && payload.kind === "crew") draggedCrew = { node: picker, id: payload.id };
    startNativeDrag(picker || event.target,payload);
    event.dataTransfer.effectAllowed = picker ? "copy" : "move";
    event.dataTransfer.setData("application/x-cws-dayplanning", JSON.stringify(payload));
    event.dataTransfer.setData("text/plain", payload.key || payload.id || "");
  }
  const workTarget = "[data-assignment-id],[data-board-day],.dp-track,[data-row-key],[data-mobile-resource-id]";
  function nativeHover(event,element) {
    const drag=nativeDrag, order=dragOrder && ["column","row","group","order"].includes(drag.payload.kind);
    const target=element?.closest(order ? "[data-order-row],[data-weekday],.dp-groupbar,[data-column],[data-row-key]" : workTarget);
    if (!target) { clearHover(drag); return false; }
    edgeScroll(drag,event,target);
    if (drag.previewTrack!==target) {
      drag.previewTrack?.classList.remove("dp-drop-target");
      target.classList.add("dp-drop-target");
    }
    if (order) {
      const type=dragOrder.type;
      const label=type==="groups" || target.matches(".dp-groupbar") ? lang("Groepering aanpassen","Change grouping","Gruppierung ändern")
        : type==="columns" || type==="weekdays" ? t("Kolomvolgorde veranderen") : t("Rijvolgorde veranderen");
      preview(label);
    } else if (drag.payload.kind!=="free") {
      const at=pickerSlot(target,event), slot=at.date+"/"+at.minute;
      if (drag.previewTrack!==target || drag.previewSlot!==slot) {
        previewWorkDrop(workDropProposal(drag.payload,target,at,drag.previewId));
        drag.previewSlot=slot;
      }
    }
    drag.previewTrack=target;
    return true;
  }
  function nativeDragOver(event) {
    if (!nativeDrag || !root().contains(nativeDrag.node)) return;
    const localCrew = draggedCrew && root().contains(draggedCrew.node);
    if (!localCrew && ![...event.dataTransfer.types].includes("application/x-cws-dayplanning")) return;
    if (!nativeHover(event,event.target)) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = localCrew || event.dataTransfer.effectAllowed === "copy" ? "copy" : "move";
  }
  function nativeDrop(event) {
    const crew=draggedCrew, source=dragOrder, drag=nativeDrag;
    endNativeDrag();
    if (!drag || !root().contains(drag.node)) return;
    let raw = event.dataTransfer.getData("application/x-cws-dayplanning");
    if (!raw && crew && root().contains(crew.node) && event.dataTransfer.getData("text/plain") === crew.id)
      raw = JSON.stringify({ kind: "crew", id: crew.id });
    if (!raw) return;
    event.preventDefault(); document.querySelectorAll(".dp-drop-target").forEach(n => n.classList.remove("dp-drop-target"));
    let payload; try { payload = JSON.parse(raw); } catch (_) { return; }
    if (JSON.stringify(payload)!==JSON.stringify(drag.payload)) return;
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
    const target = event.target.closest(workTarget);
    if (target) return applyPayload(payload,target,pickerSlot(target,event),drag.previewId);
  }
  function pointerDown(event) {
    if (event.button !== 0 || dragging || event.target.closest("[data-sort-handle]")) return;
    suppressClick = false;
    if (event.target.closest("[data-project-details]")) return;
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
      const ids = selectedOr(getIds(block)), items = getItems(ids);
      if (!items.length) return;
      if (items.some(item=>!canEdit(item) || item.locked)) {
        // Selection and ordinary read-only clicks remain available. Reject the
        // whole gesture only once the pointer actually crosses the drag threshold.
        const reason = items.some(item=>!canEdit(item))
          ? lang("Geen bewerkrechten voor alle geselecteerde inzetten. Pas de selectie aan.", "Some selected assignments cannot be edited. Adjust the selection.", "Bearbeitungsrechte fehlen. Auswahl anpassen.")
          : lang("De selectie bevat vergrendeld werk. Pas de selectie aan.", "Selection contains locked work. Adjust the selection.", "Die Auswahl enthält gesperrte Arbeit. Auswahl anpassen.");
        dragging = {kind:"denied",pointerId:event.pointerId,node:block,startX:event.clientX,startY:event.clientY,moved:false,reason};
        return;
      }
      const track = block.closest(".dp-track");
      let edge = event.target.closest("[data-resize]");
      // The visible border belongs to the bar itself, outside its inset handle.
      if (!dated && !edge && event.target === block) {
        const bounds = block.getBoundingClientRect();
        const side = view.timeAxis==="left" ? (event.clientY<=bounds.top+5?"start":event.clientY>=bounds.bottom-5?"end":"") : (event.clientX<=bounds.left+5?"start":event.clientX>=bounds.right-5?"end":"");
        if (side) edge = block.querySelector(`[data-resize="${side}"]`);
      }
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
      dragging.touchSelect = event.pointerType === "touch" && !blockControl && !datedLink;
    } else return;
    dragging.captureNode ||= dragging.node;
    try { dragging.captureNode.setPointerCapture(event.pointerId); } catch (_) {}
  }
  function preview(message, valid = true, warnings = false) {
    const node = root()?.querySelector(".dp-drag-preview"); if (!node) return;
    node.hidden = false; node.textContent = message; node.className = `dp-drag-preview ${valid ? warnings ? "has-warning" : "is-valid" : "is-invalid"}`;
  }
  function pickerSlot(destination, event) {
    const track = destination.closest(".dp-track");
    return track ? pointOnTrack(track,event.clientX,event.clientY) : {date:destination.closest("[data-board-day]")?.dataset.boardDay};
  }
  // Only use relationships resolved in the current planning snapshot.
  // Never infer successors from neighbouring dates or reveal raw missing IDs.
  function dragImpact(after,before=[],includeHours=true) {
    const st = appState(), people = rows => [...new Set(rows.flatMap(employeeIds))].map(resourceName).join(", ") || t("Geen medewerker");
    const effort = rows => rows.some(row=>!M().effortKnown(st,row,hoursContext)) ? t("Onbekend")
      : effortLabel(rows.reduce((total,row)=>total+M().assignedHours(st,row,hoursContext),0));
    const change = read => {
      const proposed = read(after), previous = before.length ? read(before) : proposed;
      return previous === proposed ? proposed : previous+" → "+proposed;
    };
    const impact = [change(people)];
    if (includeHours) impact.push(change(effort));
    const affected = new Set(after.concat(before).map(row=>row.id)), next = new Set();
    for (const row of allItems) {
      if (!affected.has(row.id) && row.details?.dependencyIds?.some(id=>affected.has(id))) next.add(row.title || projectName(row.projectId));
    }
    const parse = W.parent?.CWS_GanttR02?.parse;
    if (parse) {
      const sources = new Map();
      for (const row of after.concat(before)) if (row.ganttTaskId) {
        if (!sources.has(row.projectId)) sources.set(row.projectId,new Set());
        sources.get(row.projectId).add(row.ganttTaskId);
      }
      for (const [id,ids] of sources) {
        for (const row of st.ganttV2?.byProject?.[id]?.rows || []) {
          if (!ids.has(row.id) && row.predecessor && parse(row.predecessor).some(link=>ids.has(link.id))) next.add(row.name || row.title || projectName(id));
        }
      }
    }
    impact.push(next.size ? lang("Vervolgwerk","Successors","Nachfolger")+" "+[...next].slice(0,4).join(", ")+(next.size>4?" +"+(next.size-4):"")
      : lang("Geen gekoppeld vervolgwerk","No linked successors","Keine verknüpften Nachfolger"));
    return impact.join(" · ");
  }
  function previewWorkDrop(proposal) {
    if (!proposal) return preview(t("Sleep naar een werkpakket of een tijdvak"), false);
    if (proposal.kind === "error") return preview(proposal.message, false);
    if (proposal.kind === "edit") return preview(t("Activiteit en tijd kiezen; de bestaande projectkoppeling blijft behouden"));
    if (proposal.kind === "split") {
      const {date,employeeId,startTime} = proposal.defaults;
      return preview([t("Werkpakket splitsen"),proposal.item.title,resourceName(employeeId),date,startTime].join(" · "));
    }
    if (proposal.kind === "noop") return preview([proposal.item.title,proposal.name,t("Al gekoppeld aan dit werkpakket")].join(" · "));
    const items = proposal.items.map(syncTeamBindings);
    if (items.some(item=>!canEdit(item))) return preview(t("Je hebt geen bewerkrechten voor deze afdeling."),false);
    const st = appState(), check = M().validate(st,items,{replacingIds:items.map(item=>item.id)});
    const label = [proposal.name];
    if (items.length === 1) {
      const item = check.items[0];
      label.push(projectName(item.projectId), item.title, item.date,
        item.startTime && item.endTime ? item.startTime+"–"+item.endTime : t("Tijd instellen"));
      // Required work is independent of the actual number of people assigned.
      // A standalone reservation contributes to scheduled hours only.
      if (item.demandMode !== "reservation") label.push(t("Benodigd")+" "+effortLabel(item.hours));
      const assigned = M().effortKnown(st,item,hoursContext) ? M().assignedHours(st,item,hoursContext) : null;
      label.push(t("Ingepland")+" "+effortLabel(assigned));
      if (item.startTime && item.endTime && assigned != null) {
        const clock = (minutes(item.endTime) - minutes(item.startTime)) * employeeIds(item).length / 60;
        if (clock - assigned > 1e-4) label.push(lang("Pauze","Break","Pause")+" "+effortLabel(clock-assigned));
      }
    } else label.push(bookingCount(items.length));
    label.push(dragImpact(check.items,[],items.length > 1),check.errors[0]?.message || check.warnings[0]?.message);
    return preview(label.filter(Boolean).join(" · "),check.ok,!!check.warnings.length);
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
      teamIds: rootItem.teamIds || [],teamSnapshots:rootItem.teamSnapshots||[], requirements: rootItem.requirements,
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
      if (field === "hours" && items.some(row=>row.hours==null)) continue;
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
    drag.transfer=null;drag.transferError="";
    const projectId=targetTrack?.dataset.projectId;
    if(!drag.resize&&projectId&&items.some(item=>item.projectId!==projectId)){
      if(drag.copy)return changes.map(item=>({...item,projectId,ganttTaskId:"",workItemId:""}));
      try{
        const shift=view.scale==="detail"?{days:0,minutes:drag.delta}:{days:drag.delta,minutes:0},occurrence=drag.resourceId&&['people','resources','teams'].includes(drag.resourceKind)?{resourceId:drag.resourceId,kind:drag.resourceKind==='teams'?'team':drag.resourceKind==='people'?'employee':'resource'}:undefined;
        drag.transferOperationId ||= crypto.randomUUID();
        const result=M().transfer(appState(),drag.ids,projectId,{operationId:drag.transferOperationId,shift,...(occurrence?{occurrence}:{})});
        drag.transfer={projectId,shift,occurrence,...result};return result.items.filter(item=>result.transferredIds.includes(item.id));
      }catch(error){drag.transferError=error.message;return changes;}
    }
    const toId = targetTrack?.dataset.resourceId, toKind = targetTrack?.dataset.resourceKind;
    if (drag.resize || !toId || drag.resourceKind !== toKind || drag.resourceId === toId) {
      drag.targetResourceId = ""; return changes;
    }
    drag.targetResourceId = toId;
    if(toKind==="teams")return changes.map(item=>{const snapshot=teamSnapshots(item).find(team=>team.teamId===drag.resourceId);if(!snapshot)return teamModel().attach(appState(),item,toId);const peers=teamSnapshots(item).filter(team=>team.teamId!==drag.resourceId);if(peers.some(team=>team.employeeIds.some(id=>snapshot.employeeIds.includes(id))||team.resourceBookings.some(row=>snapshot.resourceBookings.some(own=>own.resourceId===row.resourceId))))return {...item,shiftError:t("De ploeg deelt een toewijzing met een andere ploeg. Kies de afzonderlijke inzet of het hele werkpakket.")};const detached=teamModel().detach(appState(),item,drag.resourceId);detached.employeeIds=employeeIds(detached).filter(id=>!snapshot.employeeIds.includes(id));detached.resourceBookings=detached.resourceBookings.filter(row=>!snapshot.resourceBookings.some(own=>own.resourceId===row.resourceId));return teamModel().attach(appState(),detached,toId);});
    return changes.map(item => {
      const linked = toKind === "people" ? employeeIds(item) : resourceIds(item);
      return linked.includes(drag.resourceId) ? replaceResource(item, drag.resourceId, toId, toKind) : addResourceTo(item, toId);
    });
  }
  function previewBar(drag, track, proposed) {
    const ids = new Set([...drag.barIds,...(drag.transfer?.transferredIds||[])]);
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
    if (drag.kind === "denied") return preview(drag.reason,false);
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
    edgeScroll(drag,event,target);
    // A resize stays on its original row when the pointer strays above or below it.
    const targetTrack = drag.resize ? drag.sourceTrack : target?.closest?.(drag.dated ? "[data-board-day]" : ".dp-track");
    document.querySelectorAll(".dp-drop-target").forEach(node => node.classList.remove("dp-drop-target"));
    if (drag.kind === "picker") {
      const destination = target?.closest?.("[data-assignment-id],[data-board-day],.dp-track,[data-row-key],[data-mobile-resource-id]"); destination?.classList.add("dp-drop-target");
      if (!destination) { drag.previewTrack = null; return previewWorkDrop(null); }
      const at = pickerSlot(destination,event), slot = at.date + "/" + at.minute;
      if (drag.previewTrack === destination && drag.previewSlot === slot) return;
      drag.previewTrack = destination;
      drag.previewSlot = slot;
      drag.previewId ||= drag.payload.kind === "source" ? "work_"+crypto.randomUUID() : uid();
      return previewWorkDrop(workDropProposal(drag.payload,destination,at,drag.previewId));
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
    if(drag.transferError)return preview(drag.transferError,false);
    if (drag.invalidRange) {
      if (drag.outline) drag.outline.hidden = true;
      return preview(t("De einddatum moet op of na de begindatum liggen."), false);
    }
    if (!drag.dated) previewBar(drag, targetTrack, next);
    // Validate each snapped destination once for feedback, then again before saving.
    const candidate=drag.copy?next.map((item,index)=>dialogs().copyWork(item,item.date,drag.copyIds[index])):next;
    const check = M().validate(appState(),drag.transfer?.items||candidate, { replacingIds: drag.copy?[]:drag.ids, removeIds: drag.removeIds,...(drag.transfer?{authorizedTransfers:drag.ids}:{}) });
    if (drag.outline) drag.outline.classList.toggle("is-invalid", !check.ok);
    const sample = next[0], destination = !drag.dated && view.scale === "detail" ? `${sample.startTime}–${sample.endTime}` : `${formatDate(sample.date, { month: "short" })}${next.length > 1 ? ` · ${next.length} ${t("bestaande dagboekingen")}` : ""}`;
    const scope = drag.transfer?projectName(drag.transfer.projectId)+" · "+t("Gekoppelde activiteit wordt losgemaakt; bronbehoefte blijft behouden"):drag.copy?t("Kopie als nieuw werkpakket"):drag.targetResourceId && drag.targetResourceId !== drag.resourceId ? `${resourceName(drag.resourceId)} → ${resourceName(drag.targetResourceId)}` : t("Complete inzet schuift mee");
    const impact = dragImpact(check.items,drag.copy ? [] : drag.items);
    preview(`${destination} · ${scope} · ${impact}${check.errors.length ? ` · ${check.errors[0].message}` : check.warnings.length ? ` · ${check.warnings[0].message}` : ""}`, check.ok, !!check.warnings.length);
  }
  function cleanupDrag(drag) {
    stopEdgeScroll(drag);
    drag?.outline?.remove(); drag?.ghost?.remove(); drag?.node?.classList?.remove("is-dragging");
    try { drag?.captureNode?.releasePointerCapture(drag.pointerId); } catch (_) {}
    document.querySelectorAll(".dp-drop-target").forEach(node => node.classList.remove("dp-drop-target"));
    const previewNode = root()?.querySelector(".dp-drag-preview"); if (previewNode) previewNode.hidden = true;
  }
  async function commitProjectTransfer(drag){
    const company=W.parent.CWSCompany,identity={...company.get()},active=()=>company.get()?.companyId===identity.companyId&&company.get()?.email===identity.email;
    pendingCommit=true;let feedback="",failed=false;
    try{
      if(!await api().persistNow("dayplanning_transfer")||api().hasPendingChanges?.())throw Error(t("Sla de bestaande wijzigingen eerst centraal op."));
      if(!active())return;
      const body={type:"transfer",operationId:drag.transferOperationId,baseVersion:api().getRemoteVersion(),assignmentIds:drag.ids,targetProjectId:drag.transfer.projectId,detachTask:true,shift:drag.transfer.shift,...(drag.transfer.occurrence?{occurrence:drag.transfer.occurrence}:{})};
      const response=await company.fetch("/api/dayplanning-command",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)}),result=await response.json();
      if(!response.ok)throw Error(result.error||t("De aanvraag is niet gelukt."));
      if(!active())return;
      rememberSelection(result.transferredIds);
      if(!(await api().reconnect()).ok)throw Error(t("De wijziging is opgeslagen. Laad de actuele planning opnieuw."));
      selected=new Set(result.transferredIds);feedback=t("Werk en gekoppelde inzet verplaatst");
    }catch(error){feedback=error.message;failed=true;}finally{pendingCommit=false;if(active()){render();if(feedback)notify(feedback,failed);}}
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
          showContext(drag.node, event.clientX, event.clientY, drag.touchMenu, null, "", true);
        } else {
          select(getIds(drag.node), event);
        }
      } else if (drag.touchSelect) {
        // Pointer capture plus preventDefault can suppress the synthesized
        // click on touchscreens. Complete the same ordinary bar selection.
        // Native checkbox, menu and details controls keep their own actions.
        suppressClick = true;
        select(getIds(drag.node), event);
      }
      return;
    }
    suppressClick = true; clicksSinceDrag = 0;
    if (drag.kind === "denied") return notify(drag.reason,true);
    if (drag.kind === "left-width") return setState({ leftWidth: drag.newWidth || view.leftWidth });
    if (drag.kind === "column-width") return setState({ columnWidths: { ...view.columnWidths, [drag.column]: drag.newWidth || drag.width } });
    const target = document.elementFromPoint(event.clientX, event.clientY);
    if (drag.kind === "picker") {
      const dest = target?.closest?.("[data-assignment-id],[data-board-day],.dp-track,[data-row-key],[data-mobile-resource-id]"); if (!dest) return render();
      return applyPayload(drag.payload, dest, pickerSlot(dest,event), drag.previewId);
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
    if(drag.transferError){render();return notify(drag.transferError,true);}
    if(drag.transfer)return commitProjectTransfer(drag);
    if (drag.invalidRange) { render(); return notify(t("De einddatum moet op of na de begindatum liggen."), true); }
    if (!drag.delta && (!drag.targetResourceId || drag.targetResourceId === drag.resourceId)) return render();
    if(drag.copy) {
      const copies=proposed.map((item,index)=>dialogs().copyWork(item,item.date,drag.copyIds[index]));
      return commit(copies,"dayplanning_copied",t("Kopie als nieuw werkpakket"));
    }
    return commit(proposed, drag.resize ? "dayplanning_resized" : "dayplanning_moved", t(drag.resize ? "Planningduur gewijzigd; benodigde uren behouden" : "Werk en gekoppelde inzet verplaatst"), drag.removeIds);
  }
  function cancelDrag(event) {
    if (nativeDrag && event?.pointerId == null) endNativeDrag(true);
    const drag = dragging;
    if (!drag || event?.pointerId != null && drag.pointerId !== event.pointerId) return;
    restoreDragScroll(drag);
    suppressClick = drag.moved; if (drag.moved) clicksSinceDrag = 0; cleanupDrag(drag); dragging = null; render();
  }
  function scheduleRender() { if (raf) cancelAnimationFrame(raf); raf = requestAnimationFrame(() => { raf = 0; render(); }); }
  function initialize() {
    if (initialized) return render();
    initialized = true;
    toolbarPreference();
    moreOpen=!compactToolbar;
    W.addEventListener("beforeprint",beforeBoardPrint,true);
    W.addEventListener("afterprint",afterBoardPrint,true);
    phoneMedia.addEventListener("change",scheduleRender);
    W.addEventListener("cws:mobile-view",scheduleRender);
    document.addEventListener("pointermove", pointerMove, { passive: false });
    document.addEventListener("pointerup", pointerUp);
    document.addEventListener("pointercancel", cancelDrag);
    document.addEventListener("keydown", event => { if (event.key === "Escape") { closeContext(); cancelDrag(); } });
    document.addEventListener("pointerdown", event => { if (contextNode && !contextNode.contains(event.target)) closeContext(); });
    unsubscribe = api()?.subscribe?.(scheduleRender);
    restoreSelection();render();connectPreferences();
    try{const params=new URLSearchParams(W.parent.location.search),id=params.get('boardId'),expected=params.get('expectedCompany'),company=W.parent.CWSCompany?.get?.();
      if(id&&id.length<=200&&expected&&expected===company?.companyId&&!company.supportSession){params.delete('boardId');params.delete('expectedCompany');W.parent.history.replaceState(null,'',W.parent.location.pathname+'?'+params.toString()+W.parent.location.hash);W.CWSBoardGrid?.open({boardId:id});}}
    catch(_){}
  }
  function beforeBoardPrint(){printingBoard=true;}
  function afterBoardPrint(){printingBoard=false;}
  function destroy() {
    W.removeEventListener("beforeprint",beforeBoardPrint,true);
    W.removeEventListener("afterprint",afterBoardPrint,true);
    expandedBookingDays.clear();
    if(raf){cancelAnimationFrame(raf);raf=0;} W.removeEventListener("cws:mobile-view",scheduleRender); keyboardRun=null; phoneMedia.removeEventListener("change",scheduleRender);personal?.close();personal=null;cancelDrag(); closeContext(); unsubscribe?.(); R02()?.destroy(); initialized = false; document.removeEventListener("pointermove", pointerMove); document.removeEventListener("pointerup", pointerUp); document.removeEventListener("pointercancel", cancelDrag); }
  W.CWS_DayPlanningBoard = {
    version: 1, render: initialize, refresh: render, destroy, getState: () => clone(view || initialState()), setState,
    classicPrintSnapshot,
    getColumns: () => columns.map(([key, label]) => ({ key, label: key.startsWith("work:")?label:t(label), groupable: groupable.has(key) })),
    getSelectedIds: () => [...selected], setSelectedIds: ids => { selected = new Set((ids || []).map(String)); render(); },
    rememberSelection,getMyResourceIds:()=>myResourceIds().slice(),
    getAvailableResourceIds:()=>allResources.filter(resource=>available(resource.id)).map(resource=>String(resource.id)),
    getFilteredAssignments: () => clone(lastItems),
    getPeriodAssignments: () => clone(workOrder(allItems.filter(a=>a.date&&(view.layout==="split"?matchesSplit(a,false):matches(a,false))&&(!hideWeekend()||!isWeekend(a.date))).sort((a,b)=>a.date.localeCompare(b.date)||String(a.startTime).localeCompare(String(b.startTime))))), getAppState: appState,
    getRange: () => ({ ...(lastRange || range()), weekend:showWeekends(), weekdays:view.layout==='calendar'?weekdayKeys():null }), selectAssignment: id => select([String(id)]), commit
  };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", initialize, { once: true }); else initialize();
})();
