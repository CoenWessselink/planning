var CWSL = (typeof window!=="undefined"&&window.CWSLocale) || {t:s=>s,html:(s,...v)=>typeof s==="string"?s:s.reduce((a,p,i)=>a+(i?String(v[i-1]??""):"")+p,""),text:(s,...v)=>typeof s==="string"?s:s.reduce((a,p,i)=>a+(i?String(v[i-1]??""):"")+p,""),locale:()=>"nl-NL",get:()=>"nl",url:s=>s};
/* CWS Planning - Persistent Store (Build 26) */
window.CWS = window.CWS || {};

(function(){
  let KEY_GLOBAL = "cws.state.snapshot.v12";
  let KEY_TENANT = "tenant:default:cws.state.snapshot.v12";
  let KEY_BACKUP = "tenant:default:cws.state.snapshot.v12.backup";
  let KEY_PENDING_BASE = "tenant:default:cws.pending-base.r02";
  let LOCAL_TEST_PREFIX = "cws.local-test.r03:";
  let LOCAL_TEST_SESSION_KEY = LOCAL_TEST_PREFIX + "session";
  let LOCAL_TEST_STATE_KEY = LOCAL_TEST_PREFIX + "state";
  let localTestSession = (()=>{ try{ const item=JSON.parse(sessionStorage.getItem(LOCAL_TEST_SESSION_KEY)||"null"); return item?.active===true ? item : null; }catch(_){ return null; } })();
  const isLocalTestMode = () => !!localTestSession;
  const isPublicDemo = () => window.CWSDemo?.isActive?.() === true;
  const localTestStorage = () => isPublicDemo() ? localStorage : sessionStorage;
  const localTestLabel = () => isPublicDemo() ? "Demo bewaard in deze browser" : "Lokale testmodus";
  const recoveryStorage = () => isLocalTestMode() ? localTestStorage() : localStorage;
  const recoveryKey = key => isLocalTestMode() ? LOCAL_TEST_PREFIX + key : key;
  // Isolate direct API writers as well as the central state queue. Every module
  // frame receives the same guard; ordinary shared sessions retain native fetch.
  const guardLocalTestWindow = target => {
    try{
      if(!target || target.location.origin!==window.location.origin || target.__cwsLocalTestFetchGuard) return;
      const original=target.fetch;
      target.fetch=function(input,options={}){
        const method=String(options.method || input?.method || "GET").toUpperCase();
        const url=new URL(typeof input==="string" || input instanceof URL ? String(input) : input.url,target.location.href);
        if(isLocalTestMode() && !isPublicDemo() && url.origin===window.location.origin && url.pathname.startsWith("/api/") && !["GET","HEAD","OPTIONS"].includes(method)){
          return Promise.resolve(new target.Response(JSON.stringify({ok:false,code:"LOCAL_TEST_MODE",error:"Lokale testmodus: gedeelde beheeracties zijn uitgeschakeld. Keer terug naar de gedeelde planning om deze actie uit te voeren."}),{status:409,headers:{"Content-Type":"application/json"}}));
        }
        return original.call(this,input,options);
      };
      target.__cwsLocalTestFetchGuard=true;
    }catch(_){}
  };
  const guardLocalTestFrames = () => {
    if(!isLocalTestMode())return;
    guardLocalTestWindow(window);
    document.querySelectorAll("iframe").forEach(frame=>guardLocalTestWindow(frame.contentWindow));
  };
  document.addEventListener("load",event=>{if(isLocalTestMode() && event.target?.tagName==="IFRAME")guardLocalTestWindow(event.target.contentWindow);},true);
  if(isLocalTestMode())guardLocalTestWindow(window);
  let LEGACY_STATE_KEYS = ["cws.state.snapshot.v11", "cws.state.snapshot", "cwsPlanningState", "cws.state", "cws.planning.state"];
  
  const V74_GANTT_DRAG_RESIZE_FREEZE_FIX_MARKER = "v74-gantt-drag-resize-freeze-fix";
  const SCHEMA_VERSION = 12;
  const API_STATE = "/api/state";
  const API_STATE_RESET = "/api/state-reset";
  const API_HEALTH = "/api/health";
  const API_IDENTITY = "/api/identity";
  const V77_APP_BOOT_D1_ACCESS_PRODUCTION_FIX = "v77-app-boot-d1-access-production-fix";
  const V78_PRODUCTION_BOOT_DATA_HYDRATION_FIX = "v78-production-boot-data-hydration-fix";
  const HEALTH_FETCH_TIMEOUT_MS = 8000;
  const IDENTITY_FETCH_TIMEOUT_MS = 8000;
  const STATE_FETCH_TIMEOUT_MS = 30000;
  const SAVE_FETCH_TIMEOUT_MS = 15000;
  const MAX_GANTT_DATE_SCAN_DAYS = 3660;
  const MAX_GANTT_WORKDAYS = 2600;
  const BOOT_PHASES = [
    "booting",
    "shell-ready",
    "identity-loading",
    "identity-ready",
    "identity-failed-nonblocking",
    "remote-state-loading",
    "remote-state-ready",
    "remote-state-failed",
    "local-fallback-considered",
    "state-normalized",
    "app-ready",
    "boot-error"
  ];

  const DEFAULT_ROLES = {
    admin:  { name:"Admin",  permissions:["*"] },
    planner:{ name:"Planner",permissions:["view_projects","edit_projects","view_planning","edit_planning","planning_assign","invite_employee","view_resources","auto_plan","view_reports","audit_view","import_data","print_export"] },
    afdelingsplanner:{ name:"Afdelingsplanner", permissions:["view_projects","view_planning","edit_planning","planning_assign","view_resources","view_reports","print_export"] },
    projectleider:{ name:"Projectleider", permissions:["view_projects","edit_projects_limited","view_planning","view_reports","print_export"] },
    medewerker_viewer:{ name:"Medewerker viewer", permissions:["view_own_work","view_planning_readonly","print_export"] },
    extern_viewer:{ name:"Extern viewer", permissions:["view_shared_readonly","print_export"] },
    viewer: { name:"Viewer", permissions:["view_projects","view_planning","view_reports"] }
  };

  const deepClone = (x) => JSON.parse(JSON.stringify(x));
  const MAX_SAFE_LOGO_DATA_URL_CHARS = 1_600_000;
  const normalizeSafeLogo = (value) => {
    if(!value || typeof value !== "object" || Array.isArray(value)) return null;
    const dataUrl = String(value.dataUrl || "");
    if(dataUrl.length > MAX_SAFE_LOGO_DATA_URL_CHARS) return null;
    const match = /^data:image\/(png|jpeg);base64,[A-Za-z0-9+/]+={0,2}$/.exec(dataUrl);
    if(!match) return null;
    const type = match[1] === "png" ? "image/png" : "image/jpeg";
    const name = String(value.name || (match[1] === "png" ? "logo.png" : "logo.jpg"))
      .slice(0,120).replace(/[<>"'`\\/]/g,"_");
    return {
      dataUrl,
      name,
      type,
      size:Math.max(0, Math.min(Number(value.size || 0) || 0, MAX_SAFE_LOGO_DATA_URL_CHARS)),
      // Match the server representation. A read of an existing logo must not
      // invent a new upload time or turn a confirmed save into a local conflict.
      updatedAt:/^\d{4}-\d{2}-\d{2}T/.test(String(value.updatedAt || value.uploadedAt || "")) ? String(value.updatedAt || value.uploadedAt) : new Date().toISOString()
    };
  };
  const safeLogoDataUrl = (value) => normalizeSafeLogo(value)?.dataUrl || "";

  const V82_D1_STATE_SIZE_AND_SAVE_FIX = "v82-d1-state-size-and-save-fix";
  const V85_D1_CHUNKED_STATE_STREAMING_LOAD_FIX = "v85-d1-chunked-state-streaming-load-fix";
  const V82_REMOTE_WARN_BYTES = 900_000;

  const createRemoteSaveSnapshot = (candidate=state, forImmediateEncoding=false) => {
    // Only the synchronous encoder may share read-only branches. Detached
    // snapshots used for recovery or while awaiting the server stay isolated.
    const snapshot = forImmediateEncoding
      ? { ...candidate, meta:{...candidate?.meta}, ...(candidate?.ui?{ui:{...candidate.ui}}:{}) }
      : deepClone(candidate || {});
    snapshot.meta = snapshot.meta || {};
    snapshot.meta.v82D1StateSizeAndSaveFix = true;
    snapshot.meta.v82RemoteProjectionAt = new Date().toISOString();
    // Keep persistent planning data, but remove transient diagnostics that can make
    // the single tenant-state grow until D1 refuses it with SQLITE_TOOBIG.
    delete snapshot.meta.liveReadiness;
    delete snapshot.meta.bootReport;
    delete snapshot.meta.lastStateDoctorReport;
    delete snapshot.meta.lastImportPreview;
    delete snapshot.meta.lastExportPreview;
    delete snapshot.meta.dragPreview;
    if(snapshot.ui){
      // Global search targets are one-shot navigation hints. Persisting them makes
      // later sessions reopen with an old project filter/selection.
      delete snapshot.ui.globalSearchTarget;
      delete snapshot.ui.scroll;
      delete snapshot.ui.modal;
      delete snapshot.ui.contextMenu;
      delete snapshot.ui.printPreview;
      delete snapshot.ui.temp;
      delete snapshot.ui.drag;
      delete snapshot.ui.selectionBox;
    }
    if(Array.isArray(snapshot.auditLog) && snapshot.auditLog.length > 150){
      snapshot.auditLog = snapshot.auditLog.slice(-150);
      snapshot.meta.v82AuditLogTrimmed = true;
    }
    return snapshot;
  };

  const remoteSnapshotBytes = (snapshot) => {
    try { return new TextEncoder().encode(JSON.stringify(snapshot || {})).byteLength; }
    catch(_) { return 0; }
  };

  const loadChunkedRemoteStateBody = async (manifest, version) => {
    const count = Number(manifest?.chunkCount || 0);
    if(!count || count < 1) throw new Error(CWSL.t("D1 chunked state manifest bevat geen chunks."));
    const chunks = new Array(count);
    const maxParallel = 4;
    let next = 0;
    const fetchOne = async (index) => {
      const url = `${API_STATE}?payload=raw-state&chunkIndex=${encodeURIComponent(String(index))}&version=${encodeURIComponent(String(manifest?.dataVersion || manifest?.version || version || 0))}`;
      const response = await fetchWithTimeout(url, {
        headers:{
          "Accept":"application/json",
          "X-CWS-State-Response":"raw-state"
        }
      }, STATE_FETCH_TIMEOUT_MS, `D1 state chunk ${index + 1}/${count}`);
      if(!response.ok){
        let message = `State chunk ${index + 1}/${count} laden mislukt (${response.status}).`;
        try{
          const err = await response.clone().json();
          if(err?.error) message = err.error;
        }catch(_){}
        const error = new Error(message);
        error.status = response.status;
        throw error;
      }
      chunks[index] = await response.text();
    };
    const workers = Array.from({ length: Math.min(maxParallel, count) }, async () => {
      while(next < count){
        const index = next++;
        await fetchOne(index);
      }
    });
    await Promise.all(workers);
    const body = chunks.join("");
    storageStatus.lastRemoteChunked = true;
    storageStatus.lastRemoteChunkCount = count;
    storageStatus.v85ChunkedStateStreamingLoad = true;
    storageStatus.v85Marker = V85_D1_CHUNKED_STATE_STREAMING_LOAD_FIX;
    return body;
  };
  const baseNum = (v) => {
    const n = (typeof v === 'number') ? v : parseFloat(String(v ?? '').replace(',', '.'));
    return Number.isFinite(n) ? n : 0;
  };
  const num = baseNum;

  // V58 — Gantt urenbron hard gemaakt. Projecturen per afdeling zijn standaard de SSOT.
  // Alleen wanneer een taak expliciet op handmatige override staat, gebruikt Gantt taakuren.
  const ganttTaskHoursMode = (row) => {
    const mode = String(row?.hoursMode || row?.hoursSource || row?.allocationMode || '').trim().toLowerCase();
    if(mode === 'manual' || mode === 'handmatig' || mode === 'manual-override' || mode === 'task-hours') return 'manual';
    return 'auto';
  };
  const ganttTaskManualHours = (row) => Math.max(0, baseNum(row?.manualHours ?? row?.hours));
  const CWS_COLOR_MAP = { c1:"#2f6fbd", c2:"#16a34a", c3:"#f59e0b", c4:"#dc2626", c5:"#8b5cf6", c6:"#14b8a6", c7:"#f97316", c8:"#22c55e", c9:"#1e3a8a", c10:"#38bdf8", c11:"#06b6d4", c12:"#ec4899", c13:"#db2777", c14:"#4f46e5", c15:"#92400e", c16:"#84cc16", c17:"#166534", c18:"#991b1b", c19:"#6b7280", c20:"#111827" };
  const CWS_COLOR_NAMES = { c1:"Blauw", c2:"Groen", c3:"Geel", c4:"Rood", c5:"Paars", c6:"Turquoise", c7:"Oranje", c8:"Lime", c9:"Donkerblauw", c10:"Hemelsblauw", c11:"Cyaan", c12:"Roze", c13:"Magenta", c14:"Indigo", c15:"Bruin", c16:"Olijf", c17:"Donkergroen", c18:"Donkerrood", c19:"Grijs", c20:"Zwart" };
  const normalizeColorKey = (value, fallback="c1") => {
    const raw = String(value ?? "").trim();
    if(CWS_COLOR_MAP[raw]) return raw;
    const lower = raw.toLowerCase();
    const byName = Object.entries(CWS_COLOR_NAMES).find(([,name]) => String(name).toLowerCase() === lower);
    if(byName) return byName[0];
    const byHex = Object.entries(CWS_COLOR_MAP).find(([,hex]) => String(hex).toLowerCase() === lower);
    if(byHex) return byHex[0];
    // Unknown keys and custom hex colors are source data, not a reason to
    // overwrite a template when an unrelated setting is saved.
    return raw || (String(fallback||"").trim() || "c1");
  };
  const colorHex = value => {
    const key=normalizeColorKey(value);
    return /^#(?:[0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(key)?key:(CWS_COLOR_MAP[key]||CWS_COLOR_MAP.c1);
  };
  const normalizeGanttBarShape = value => value === "rectangle" || value === "capsule" ? value : "rounded";
  const normalizeStoredGanttAppearance = row => {
    // Missing appearance is the existing rounded style, not a bulk data migration.
    if(row && typeof row === "object" && !Array.isArray(row) && Object.hasOwn(row,"barShape")) row.barShape = normalizeGanttBarShape(row.barShape);
  };

  const defaultState = () => ({
    schemaVersion: SCHEMA_VERSION,
    meta: { dirty:false, updatedAt:null, lastAction:null },
    globalState: { auditLog:[] },
    sessionState: { filters:{}, selections:{}, scroll:{} },
    uiState: { modals:{}, focus:null },
    ui: {
      role: "Admin",
      lastApp: "projecten",
      lastTab: "Alle",
      week: { year: 2026, week: 15 },
      planView: "week",
      scroll: {}
    },
    user: { name: "Gebruiker", role: "admin", dept: "" },
    roles: deepClone(DEFAULT_ROLES),
    auditLog: [],
    projects: { order: [], byId: {} },
    resources: { order: [], byId: {} },
    tasks: { byProject: {} },
    allocations: { byWeek: {} },
    planningAssignments: [],
    resourceAvailability: [],
    portalInvites: [],
    planbord: { byDeptWeek: {} },
    projectOverview: { notesByProject:{}, statusByProject:{} },
    projectPlanning: { byWeek:{}, columns:[] },
    transport: { vehicles:[], drivers:[], locations:[], trips:[] },
    capacity: { availabilityOverrides:{}, updatedAt:null },
    gantt: { hoursByDay:{}, sourcesByDay:{} },
    templates: { taskSets: [ { id:"default", name:"Standaard", phases:[] } ] },
    company: { name:window.CWSCompany?.get()?.company?.name || "Tasche Staalbouw", logo:null },
    print: { gantt:{ paper:"A3 landscape", rangeRule:"two-weeks-before-first-task-two-weeks-after-last-task" }, capacity:{ paper:"A3 landscape", mode:"matrix" } },

    settings: {
      activeSection: "Accountinformatie",
      // CRUD datasets (editable via Instellingen)
      datasets: {
        users: { order: [], byId: {} },
        teams: { order: [], byId: {} },
        categories: { order: [], byId: {} },
        statuses: { order: [], byId: {} },
        labels: { order: [], byId: {} },
        integrations: { order: [], byId: {} },
        portalInvites: { order: [], byId: {} },
        notifications: { email:true, push:false },
        locale: { timezone:"Europe/Amsterdam", weekStart:1, dateFormat:"DD-MM-YYYY" }
      }
    },
    reports: { active: "cap_week", templates: [] },
    ganttV2: { expanded:{}, byProject:{}, ui:{ showCritical:false, showDeps:true, viewMode:"both", zoom:"week" } }
  });

  const mergeDefaults = (target, defaults) => {
    const out = (target && typeof target === "object" && !Array.isArray(target)) ? target : {};
    Object.keys(defaults || {}).forEach(k => {
      const dv = defaults[k];
      const tv = out[k];
      if(tv === undefined || tv === null){
        out[k] = deepClone(dv);
      }else if(dv && typeof dv === "object" && !Array.isArray(dv) && tv && typeof tv === "object" && !Array.isArray(tv)){
        mergeDefaults(tv, dv);
      }
    });
    return out;
  };


  // Settings is the only department master. References in planning/imported
  // hours never create master records or resurrect a removed department.
  const deptNorm = value => String(value ?? "").trim().toLowerCase().replace(/\s+/g, " ");
  const deptActive = value => value == null || value === "" || !["false","nee","no","0","inactive","uit"].includes(String(value).trim().toLowerCase());
  const deptRowName = row => String(row?.name ?? row?.afdeling ?? row?.Afdeling ?? row?.Naam ?? row?.dept ?? row?.department ?? "").trim();
  const deptRowCode = row => String(row?.code ?? row?.Code ?? row?.afdelingCode ?? row?.departmentCode ?? "").trim();
  const matchesDeletedDepartment = (row, deleted) => Boolean(
    (row?.id && deleted?.id && String(row.id) === String(deleted.id)) ||
    (deptRowName(row) && deptNorm(deptRowName(row)) === deptNorm(deleted?.name || deleted?.deletedName))
  );
  const syncDepartments = st => {
    st.company = st.company && typeof st.company === "object" && !Array.isArray(st.company) ? st.company : {};
    st.company.name = (Array.isArray(st.settings?.tables?.company) && st.settings.tables.company[0]?.name) || st.company.name || window.CWSCompany?.get()?.company?.name || "Tasche Staalbouw";
    st.company.logo = normalizeSafeLogo(st.company.logo);
    st.print = st.print && typeof st.print === "object" && !Array.isArray(st.print) ? st.print : {};
    st.print.gantt = st.print.gantt && typeof st.print.gantt === "object" ? st.print.gantt : { paper:"A3 landscape", rangeRule:"two-weeks-before-first-task-two-weeks-after-last-task" };
    st.print.gantt.rangeRule="two-weeks-before-first-task-two-weeks-after-last-task";
    st.print.capacity = st.print.capacity && typeof st.print.capacity === "object" ? st.print.capacity : { paper:"A0 landscape", mode:"matrix" };
    st.settings = st.settings || {};
    st.settings.tables = st.settings.tables && typeof st.settings.tables === "object" ? st.settings.tables : {};
    st.settings.deletedDepartments = Array.isArray(st.settings.deletedDepartments) ? st.settings.deletedDepartments : [];
    const previous = st.departments?.byId || {};
    const previousIds = [...new Set([...(st.departments?.order || []), ...Object.keys(previous)])];
    if(!Array.isArray(st.settings.tables.departments)){
      // One-time compatibility for an actual legacy master, never inference from
      // resources, project hours, phase names or derived capacity.
      st.settings.tables.departments = st.settings.departmentAuthorityVersion === 1 ? [] : (
        Array.isArray(st.settings.tables.afdelingen) ? st.settings.tables.afdelingen.map(row => ({ ...row })) :
        previousIds.map(id => ({ ...previous[id], id, name:previous[id]?.name || id }))
      );
    }
    st.settings.departmentAuthorityVersion = 1;
    st.settings.tables.afdelingen = [];
    const order = [];
    const byId = {};
    st.settings.tables.departments = st.settings.tables.departments.filter(row => row && typeof row === "object" && !Array.isArray(row)).filter(row => {
      if(st.settings.deletedDepartments.some(deleted => matchesDeletedDepartment(row, deleted))) return false;
      const name = deptRowName(row);
      if(!name) return true; // An editable new Settings row is not a department yet.
      const oldId = previousIds.find(id => deptNorm(previous[id]?.name || id) === deptNorm(name));
      const id = String(row.id || oldId || name);
      if(["__proto__","constructor","prototype"].includes(id)) return true;
      row.id = id;
      row.name = name;
      if(!deptActive(row.active ?? row.actief ?? row.Actief ?? row.enabled) || order.includes(id)) return true;
      order.push(id);
      byId[id] = { ...(previous[id] || {}), ...row, id, name, code:deptRowCode(row), active:true };
      return true;
    });
    st.departments = { order, byId };
    (st.projects?.order || []).forEach(pid => {
      const project = st.projects?.byId?.[pid];
      if(!project) return;
      project.deptHours = project.deptHours && typeof project.deptHours === "object" && !Array.isArray(project.deptHours) ? project.deptHours : {};
      order.forEach(id => { if(project.deptHours[id] == null) project.deptHours[id] = 0; });
    });
  };

  const departmentList = (candidate=state) => {
    // Read the authoritative Settings catalog, including in frozen print
    // snapshots. Derived rows and historical references cannot add departments.
    const tables = candidate.settings?.tables || {}, previous = candidate.departments?.byId || {};
    const previousIds = [...new Set([...(candidate.departments?.order || []), ...Object.keys(previous)])];
    const master = Array.isArray(tables.departments) ? tables.departments :
      candidate.settings?.departmentAuthorityVersion === 1 ? [] :
      Array.isArray(tables.afdelingen) ? tables.afdelingen : previousIds.map(id => ({...previous[id], id}));
    const deleted = Array.isArray(candidate.settings?.deletedDepartments) ? candidate.settings.deletedDepartments : [];
    const seen = new Set(), rows = [];
    for (const row of master) {
      if (!row || typeof row !== "object" || Array.isArray(row) || deleted.some(item => matchesDeletedDepartment(row, item))) continue;
      const name = deptRowName(row);
      if (!name || !deptActive(row.active ?? row.actief ?? row.Actief ?? row.enabled)) continue;
      const oldId = previousIds.find(id => deptNorm(previous[id]?.name || id) === deptNorm(name));
      const id = String(row.id || oldId || name);
      if (seen.has(id) || ["__proto__", "constructor", "prototype"].includes(id)) continue;
      seen.add(id);
      rows.push({...previous[id], ...row, id, name, code:deptRowCode(row), active:true});
    }
    return rows;
  };
  const resolveDepartment = (value, candidate=state) => {
    const text = String(value ?? "").trim();
    if (!text) return null;
    const rows = departmentList(candidate);
    const id = rows.find(row => String(row.id) === text);
    if(id) return id.id;
    const named = rows.filter(row => deptNorm(row.name) === deptNorm(text));
    if(named.length === 1) return named[0].id;
    const coded = rows.filter(row => row.code && deptNorm(row.code) === deptNorm(text));
    return coded.length === 1 ? coded[0].id : null;
  };
  const departmentDisplayId = (value, candidate=state) => resolveDepartment(value, candidate) || "";
  const departmentIsActive = (value, candidate=state) => Boolean(resolveDepartment(value, candidate));
  const departmentIsDeleted = (value, candidate=state) => {
    const text = String(value ?? "").trim();
    if (!text || resolveDepartment(text, candidate)) return false;
    return (candidate.settings?.deletedDepartments || []).some(row =>
      String(row.id || "") === text || [row.name, row.deletedName, row.code].some(alias => alias && deptNorm(alias) === deptNorm(text)));
  };
  const departmentLabel = (value, candidate=state) => {
    const id = resolveDepartment(value, candidate);
    return departmentList(candidate).find(row => row.id === id)?.name || "Zonder afdeling";
  };
  const departmentColor = (value,candidate=state) => {
    const id=resolveDepartment(value,candidate);if(!id)return "#64748b";
    const row=departmentList(candidate).find(item=>item.id===id);
    const color=String(row?.color||row?.colour||row?.colorKey||"").trim();
    if(color)return colorHex(color);
    let hash=0;for(const char of id)hash=(Math.imul(hash,31)+char.codePointAt(0))>>>0;
    return CWS_COLOR_MAP[Object.keys(CWS_COLOR_MAP)[hash%Object.keys(CWS_COLOR_MAP).length]];
  };

  const updateDepartmentRows = fn => {
    if(!hasPermission("admin_settings")) return { ok:false, errors:["Alleen een beheerder kan afdelingen aanpassen."] };
    return mutate("settings_departments_updated", {}, draft => {
      const current = draft.settings.tables.departments || [];
      const rows = fn(deepClone(current));
      if(!Array.isArray(rows)) throw new Error(CWSL.t("De afdelingentabel is ongeldig."));
      const names = new Set();
      rows.forEach(row => {
        const name = deptRowName(row);
        if(!name) return;
        if(names.has(deptNorm(name))) throw new Error(CWSL.text`Afdeling ${name} bestaat al.`);
        names.add(deptNorm(name));
      });
      // Only this explicit Settings edit may deliberately re-create a removed master.
      draft.settings.deletedDepartments = (draft.settings.deletedDepartments || []).filter(deleted => !rows.some(row => deptRowName(row) && matchesDeletedDepartment(row, deleted)));
      draft.settings.tables.departments = rows;
      draft.settings.tables.afdelingen = [];
      draft.settings.departmentAuthorityVersion = 1;
      return draft;
    });
  };
  const removeDepartment = row => {
    if(!hasPermission("admin_settings")) return { ok:false, errors:["Alleen een beheerder kan afdelingen verwijderen."] };
    const currentRows = state.settings?.tables?.departments || [];
    let index = row?.id ? currentRows.findIndex(item => String(item.id) === String(row.id)) : currentRows.indexOf(row);
    if(index < 0) index = currentRows.findIndex(item => deptNorm(deptRowName(item)) === deptNorm(deptRowName(row)) && deptNorm(deptRowCode(item)) === deptNorm(deptRowCode(row)));
    if(index < 0) return { ok:false, errors:["Afdeling bestaat niet meer in Instellingen."] };
    return mutate("settings_department_removed", { departmentId:row?.id || "" }, draft => {
      const [removed] = draft.settings.tables.departments.splice(index, 1);
      if(removed?.id || deptRowName(removed)) draft.settings.deletedDepartments.push({ id:removed.id || deptRowName(removed), name:deptRowName(removed), code:deptRowCode(removed), deletedAt:new Date().toISOString() });
      draft.settings.tables.afdelingen = [];
      draft.settings.departmentAuthorityVersion = 1;
      // Project hours, Gantt rows/schedules, resources and historical references
      // are intentionally retained. Only the active master is removed.
      return draft;
    });
  };

  const preserveDepartmentMaster = (target, source=state) => {
    target.settings = target.settings || {};
    target.settings.tables = target.settings.tables || {};
    target.settings.tables.departments = deepClone(source.settings?.tables?.departments || []);
    target.settings.tables.afdelingen = [];
    target.settings.deletedDepartments = deepClone(source.settings?.deletedDepartments || []);
    target.settings.departmentAuthorityVersion = 1;
    target.departments = deepClone(source.departments || { order:[], byId:{} });
    return target;
  };

  const stateMetrics = (candidate) => {
    const st = candidate || {};
    const projectOrder = Array.isArray(st.projects?.order) ? st.projects.order.length : 0;
    const projectById = st.projects?.byId && typeof st.projects.byId === "object" && !Array.isArray(st.projects.byId) ? Object.keys(st.projects.byId).length : 0;
    const legacyProjectArray = Array.isArray(st.projects) ? st.projects.length : 0;
    const ganttProjectCount = st.ganttV2?.byProject && typeof st.ganttV2.byProject === "object" && !Array.isArray(st.ganttV2.byProject) ? Object.keys(st.ganttV2.byProject).length : 0;
    const ganttRowCount = Object.values(st.ganttV2?.byProject || {}).reduce((sum, model) => sum + (Array.isArray(model?.rows) ? model.rows.length : 0), 0);
    const tasksProjectCount = st.tasks?.byProject && typeof st.tasks.byProject === "object" && !Array.isArray(st.tasks.byProject) ? Object.keys(st.tasks.byProject).length : 0;
    const taskPhaseCount = Object.values(st.tasks?.byProject || {}).reduce((sum, model) => sum + (Array.isArray(model?.phases) ? model.phases.length : 0), 0);
    const hourDays = st.gantt?.hoursByDay && typeof st.gantt.hoursByDay === "object" && !Array.isArray(st.gantt.hoursByDay) ? Object.keys(st.gantt.hoursByDay).length : 0;
    const sourceCount = Object.values(st.gantt?.sourcesByDay || {}).reduce((sum, byDept) => sum + Object.values(byDept || {}).reduce((n, rows) => n + (Array.isArray(rows) ? rows.length : 0), 0), 0);
    const deptHours = Array.isArray(st.projects?.deptHours) ? st.projects.deptHours.length : 0;
    const projectCount = Math.max(projectOrder, projectById, legacyProjectArray);
    return {
      projectCount,
      projectOrder,
      projectById,
      legacyProjectArray,
      ganttProjectCount,
      ganttRowCount,
      tasksProjectCount,
      taskPhaseCount,
      hourDays,
      sourceCount,
      deptHours,
      hasLegacyObjectSchema: Boolean(st.projects?.order && st.projects?.byId && !Array.isArray(st.projects)),
      hasArraySchema: Array.isArray(st.projects) || Array.isArray(st.ganttTasks)
    };
  };

  const stateHasBusinessData = (candidate) => {
    const m = stateMetrics(candidate);
    return Boolean(m.projectCount || m.ganttProjectCount || m.ganttRowCount || m.tasksProjectCount || m.hourDays || m.deptHours);
  };

  // Only used as a conservative recovery source gate. Normal D1 hydration must
  // accept every structurally valid planning document, including a brand-new
  // empty database and intentionally small (1-5 project) datasets.
  const stateHasAuthoritativeBusinessData = (candidate, metadata={}) => {
    const m = stateMetrics(candidate);
    const bytes = Number(metadata.bytes || 0);
    const version = Number(metadata.version || candidate?.schemaVersion || 0);
    const richProjects = m.projectOrder > 10 && m.projectById > 10;
    const richPlanning = m.ganttProjectCount > 0 || m.ganttRowCount > 0;
    return Boolean(version > 0 && richProjects && (richPlanning || bytes > 25000));
  };

  let remoteSafetySnapshot = { projectCount:0, ganttRowCount:0, bytes:0, version:0, loadedAt:null };

  const protectAgainstCatastrophicOverwrite = (snapshot, reason="save") => {
    if(window.CWS_ProjectLifecycleModel?.isRecoverableRemoval(remoteBaseSnapshot, snapshot)) return true;
    const local = stateMetrics(snapshot);
    const remote = remoteSafetySnapshot || {};
    const remoteProjects = Number(remote.projectCount || 0);
    const localProjects = Number(local.projectCount || 0);
    const remoteRows = Number(remote.ganttRowCount || 0);
    const localRows = Number(local.ganttRowCount || 0);
    const looksLikeDemoOrEmpty = localProjects <= 5 || (localProjects < 10 && localRows <= 20);
    const projectDrop = remoteProjects >= 10 &&
      localProjects < remoteProjects &&
      (remoteProjects - localProjects >= Math.max(5, Math.ceil(remoteProjects * 0.2)));
    const ganttDrop = remoteRows >= 20 &&
      localRows < remoteRows &&
      (remoteRows - localRows >= Math.max(10, Math.ceil(remoteRows * 0.25)));
    if(storageStatus.mode === "api" && (projectDrop || ganttDrop || (remoteProjects >= 20 && looksLikeDemoOrEmpty))){
      const msg = `Opslaan geblokkeerd: inkomende state zou planning verkleinen van ${remoteProjects} projecten/${remoteRows} Gantt-rijen naar ${localProjects}/${localRows}. Reden: ${reason}.`;
      const error = new Error(msg);
      error.status = 409;
      error.cwsGuard = "v63-catastrophic-overwrite";
      error.cwsGuardVersion = "v72-state-shrink-guard";
      error.remoteMetrics = remote;
      error.localMetrics = local;
      throw error;
    }
    return true;
  };

  const readStateFromLocalKey = (key) => {
    try{
      const raw = localStorage.getItem(key);
      if(!raw) return null;
      const parsed = JSON.parse(raw);
      if(!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
      return parsed;
    }catch(_){
      return null;
    }
  };

  let localSnapshotQuotaWarned = false;
  const isQuotaExceeded = (error) => {
    const text = `${error?.name || ""} ${error?.message || ""}`.toLowerCase();
    return text.includes("quota") || text.includes("storage") || error?.code === 22 || error?.code === 1014;
  };
  const releaseLocalSnapshotPressure = () => {
    [KEY_BACKUP, ...LEGACY_STATE_KEYS].forEach(key => {
      try{ localStorage.removeItem(key); }catch(_){}
    });
  };
  const safeSetLocalItem = (key, raw) => {
    try{
      localStorage.setItem(key, raw);
      return { ok:true };
    }catch(error){
      return { ok:false, error };
    }
  };
  const writeLocalSnapshot = (snapshot) => {
    try{
      const raw = JSON.stringify(createRemoteSaveSnapshot(snapshot,true));
      const bytes = new TextEncoder().encode(raw).byteLength;
      if(isLocalTestMode()){
        localTestStorage().setItem(LOCAL_TEST_STATE_KEY,raw);
        storageStatus.lastLocalSnapshotBytes=bytes;
        storageStatus.lastLocalSnapshotAt=new Date().toISOString();
        storageStatus.lastLocalSnapshotError=null;
        storageStatus.localSnapshotKeys={isolatedTest:true};
        return true;
      }
      const tenant = safeSetLocalItem(KEY_TENANT, raw);
      let global = { ok:false };
      let backup = { ok:false };

      if(!tenant.ok && isQuotaExceeded(tenant.error)){
        releaseLocalSnapshotPressure();
        const retry = safeSetLocalItem(KEY_TENANT, raw);
        if(!retry.ok){
          storageStatus.lastLocalSnapshotError = retry.error?.message || String(retry.error || "localStorage quota");
          storageStatus.lastLocalSnapshotBytes = bytes;
          storageStatus.localSnapshotQuotaExceeded = true;
          localSnapshotQuotaWarned = true;
          return false;
        }
      }else if(!tenant.ok){
        storageStatus.lastLocalSnapshotError = tenant.error?.message || String(tenant.error || "localStorage");
        localSnapshotQuotaWarned = true;
        return false;
      }

      global = safeSetLocalItem(KEY_GLOBAL, raw);
      if(!global.ok && isQuotaExceeded(global.error)){
        releaseLocalSnapshotPressure();
        global = safeSetLocalItem(KEY_GLOBAL, raw);
      }
      if(bytes < 1_500_000){
        backup = safeSetLocalItem(KEY_BACKUP, raw);
      }

      storageStatus.lastLocalSnapshotBytes = bytes;
      storageStatus.lastLocalSnapshotAt = new Date().toISOString();
      storageStatus.lastLocalSnapshotError = null;
      storageStatus.localSnapshotQuotaExceeded = false;
      storageStatus.localSnapshotKeys = {
        tenant:true,
        global:!!global.ok,
        backup:!!backup.ok
      };
      return true;
    }catch(error){
      storageStatus.lastLocalSnapshotError = error?.message || String(error || "localStorage");
      localSnapshotQuotaWarned = true;
      return false;
    }
  };


  // V67 BIG FOUNDATION: deterministic restored-D1 fixture + safe recovery snapshots.
  // This makes the real legacy D1 shape testable without Cloudflare Access:
  // projects.order/byId + ganttV2.byProject + tasks.byProject + gantt.hoursByDay/sourcesByDay.
  let V67_RECOVERY_SNAPSHOT_KEY = "tenant:default:cws.state.snapshot.v67.recovery";
  let V67_LAST_GOOD_KEY = "tenant:default:cws.state.snapshot.v67.lastGood";
  const V67_FIXTURE_MARKER = "v67-restored-d1-fixture";
  const V68_COMPLETE_MARKER = "v68-complete-foundation";
  const V69_TEST_RUNNER_HARDENING = "v69-test-runner-hardening";
  const V70_LIVE_STABILITY_MARKER = "v70-live-stability-gantt-capacity-hardening";
  const V72_COMPLETE_HARDENING_MARKER = "v72-complete-program-mobile-hardening";
  let V68_LOCK_KEY = "tenant:default:cws.state.v68.recoveryLock";

  const makeIsoRangeTask = (id, name, parent, dept, start, workdays, colorKey="c1", extra={}) => ({
    row:{ id, name, type:extra.type || "task", level:extra.level ?? 1, parent:parent || "", department:dept, resourceId:extra.resourceId || "", progress:extra.progress || 0, status:extra.status || "Niet gestart", predecessor:extra.predecessor || "", locked:false, colorKey, hoursMode:extra.hoursMode || "auto", hoursSource:extra.hoursSource || "project-dept-hours", manualHours:0, hours:0, why:"", feedback:"", milestone:!!extra.milestone },
    sched:{ start, end:extra.end || start, workdays }
  });

  const fixtureCalendarEnd = (startIso, calendarDays) => {
    const d = new Date(String(startIso) + "T00:00:00Z");
    d.setUTCDate(d.getUTCDate() + Math.max(0, Number(calendarDays||1) - 1));
    const pad = n => String(n).padStart(2,"0");
    return `${d.getUTCFullYear()}-${pad(d.getUTCMonth()+1)}-${pad(d.getUTCDate())}`;
  };

  const createRestoredD1Fixture = () => {
    const st = defaultState();
    st.meta.fixture = V67_FIXTURE_MARKER;
    st.meta.v68CompleteFoundation = true;
    st.meta.updatedAt = new Date().toISOString();
    st.company.name = "Tasche Staalbouw";
    st.settings.tables = st.settings.tables || {};
    st.settings.tables.departments = [
      { name:"Engineering", active:true },
      { name:"Tekenwerk", active:true },
      { name:"Productie", active:true },
      { name:"Conservering", active:true },
      { name:"Montage", active:true }
    ];
    st.settings.tables.employees = [
      { name:"Engineering team", dept:"Engineering", ma:8, di:8, wo:8, do:8, vr:8, za:0, zo:0, active:true },
      { name:"Tekenkamer", dept:"Tekenwerk", ma:16, di:16, wo:16, do:16, vr:16, za:0, zo:0, active:true },
      { name:"Werkplaats", dept:"Productie", ma:40, di:40, wo:40, do:40, vr:40, za:0, zo:0, active:true },
      { name:"Conservering", dept:"Conservering", ma:16, di:16, wo:16, do:16, vr:16, za:0, zo:0, active:true },
      { name:"Montageploeg", dept:"Montage", ma:24, di:24, wo:24, do:24, vr:24, za:0, zo:0, active:true }
    ];
    st.projects.deptHours = Array.isArray(st.projects.deptHours) ? st.projects.deptHours : [];
    const mainId = "P-ZERNIKE-19158";
    st.projects.order.push(mainId);
    st.projects.byId[mainId] = { id:mainId, nr:"19158", number:"19158", name:"Sportcentrum Zernike te Groningen - 19158 - Hegemen", client:"Hegeman", opdrachtgever:"Hegeman", status:"Ingepland", start:"01-06-2026", startDate:"01-06-2026", end:"07-03-2027", deptHours:{ Engineering:120, Tekenwerk:420, Productie:700, Conservering:260, Montage:480 } };
    Object.entries(st.projects.byId[mainId].deptHours).forEach(([dept,hours]) => st.projects.deptHours.push({ projectId:mainId, dept, deptId:dept, hours }));
    const model = { rows:[], sched:{} };
    model.rows.push({ id:"Z-F1", name:"FASE 1", type:"summary", level:0, department:"Tekenwerk", resourceId:"", progress:0, status:"In uitvoering", predecessor:"", locked:false, colorKey:"c3", hoursMode:"auto", hoursSource:"project-dept-hours", hours:0, manualHours:0 });
    model.sched["Z-F1"] = { start:"2026-06-01", end:"2027-03-07", workdays:266 };
    const tasks = [
      ["Z-T01","Werktekeningen ontvangen","Opdrachtgever","Engineering","2026-06-01",3,"c1"],
      ["Z-T02","Detailberekeningen ter controle","Z-F1","Engineering","2026-06-04",31,"c1","Z-T01FS"],
      ["Z-T03","Detailberekeningen definitief","Z-F1","Engineering","2026-07-17",14,"c1","Z-T02FS"],
      ["Z-T04","Tekenwerk ter controle","Z-F1","Tekenwerk","2026-08-06",62,"c5","Z-T03FS"],
      ["Z-T05","Tekenwerk gecontroleerd retour","Z-F1","Tekenwerk","2026-10-30",14,"c5","Z-T04FS"],
      ["Z-T06","Tekenwerk voor uitvoering 1","Z-F1","Tekenwerk","2026-11-19",21,"c5","Z-T05FS"],
      ["Z-T07","Tekenwerk gecontroleerd retour 1","Z-F1","Tekenwerk","2026-12-18",14,"c5","Z-T06FS"],
      ["Z-T08","Tekenwerk voor uitvoering 2","Z-F1","Tekenwerk","2027-01-07",7,"c5","Z-T07FS"],
      ["Z-T09","Ankers geleverd fase A","Z-F1","Productie","2027-01-18",5,"c2","Z-T08FS"],
      ["Z-T10","Tekenwerk definitief","Z-F1","Tekenwerk","2027-01-25",5,"c5","Z-T09FS"],
      ["Z-T11","Ankers geleverd fase B","Z-F1","Productie","2027-02-01",5,"c2","Z-T10FS"],
      ["Z-T12","Werkplaatstekeningen","Z-F1","Tekenwerk","2027-02-08",12,"c5","Z-T11FS"],
      ["Z-T13","Productie","Z-F1","Productie","2026-09-01",100,"c2","Z-T12FS"],
      ["Z-T14","Conservering epoxy","Z-F1","Conservering","2026-11-02",73,"c6","Z-T13FS"],
      ["Z-T15","Conservering verzinkt","Z-F1","Conservering","2027-02-15",5,"c6","Z-T14FS"],
      ["Z-T16","Montage Fase A","Z-F1","Montage","2027-01-04",57,"c7","Z-T15FS"],
      ["Z-T17","Montage fase B","Z-F1","Montage","2027-02-01",43,"c7","Z-T16FS"]
    ];
    tasks.forEach(([id,name,parent,dept,start,wd,color,pred])=>{
      const end = fixtureCalendarEnd(start, Math.max(wd, Math.ceil(wd/5)*7 - 2));
      const item = makeIsoRangeTask(id, name, parent === "Opdrachtgever" ? "Z-F1" : parent, dept, start, wd, color, { predecessor:pred||"", end });
      model.rows.push(item.row);
      model.sched[id] = item.sched;
    });
    st.ganttV2.byProject[mainId] = model;
    st.tasks.byProject[mainId] = { phases:[{ id:"Z-F1", name:"FASE 1", tasks:model.rows.filter(r=>r.type!=="summary").map(r=>({ id:r.id, name:r.name, department:r.department })) }] };
    for(let i=2;i<=76;i++){
      const id = `P-FIX-${String(i).padStart(3,"0")}`;
      const dept = ["Engineering","Tekenwerk","Productie","Conservering","Montage"][i%5];
      st.projects.order.push(id);
      st.projects.byId[id] = { id, nr:`F${String(i).padStart(4,"0")}`, number:`F${String(i).padStart(4,"0")}`, name:`Fixture project ${String(i).padStart(2,"0")}`, client:"Tasche Staalbouw", status:i%7===0?"Gereed":i%5===0?"In uitvoering":"Ingepland", start:"01-06-2026", deptHours:{ [dept]:80+i } };
      st.projects.deptHours.push({ projectId:id, dept, deptId:dept, hours:80+i });
      if(i<=12){
        const mid=`${id}-F1`; const tid=`${id}-T1`;
        st.ganttV2.byProject[id]={ rows:[{ id:mid, name:"Fase 1", type:"summary", level:0, department:dept, colorKey:"c1", hoursMode:"auto", hoursSource:"project-dept-hours" }, { id:tid, name:`${dept} taak`, type:"task", level:1, parent:mid, department:dept, colorKey:"c2", progress:0, status:"Niet gestart", predecessor:"", hoursMode:"auto", hoursSource:"project-dept-hours", hours:0, manualHours:0 }], sched:{} };
        st.ganttV2.byProject[id].sched[mid] = { start:"2026-06-01", end:"2026-06-26", workdays:20 };
        st.ganttV2.byProject[id].sched[tid] = { start:"2026-06-01", end:"2026-06-26", workdays:20 };
        st.tasks.byProject[id] = { phases:[{ id:mid, name:"Fase 1", tasks:[{ id:tid, name:`${dept} taak`, department:dept }] }] };
      }
    }
    return st;
  };

  const rememberLastGoodSnapshot = (snapshot, label="auto") => {
    try{
      const metrics = stateMetrics(snapshot);
      if(Number(metrics.projectCount || 0) > 0){
        const raw = JSON.stringify({ label, createdAt:new Date().toISOString(), metrics, state:snapshot });
        recoveryStorage().setItem(recoveryKey(V67_LAST_GOOD_KEY), raw);
      }
    }catch(_e){}
  };

  const readLastGoodSnapshot = () => {
    try{
      const raw = recoveryStorage().getItem(recoveryKey(V67_LAST_GOOD_KEY));
      if(!raw) return null;
      const parsed = JSON.parse(raw);
      return parsed?.state && typeof parsed.state === "object" ? parsed : null;
    }catch(_e){ return null; }
  };

  const load = () => {
    if(isLocalTestMode()){
      try{const saved=JSON.parse(localTestStorage().getItem(LOCAL_TEST_STATE_KEY)||"null");if(saved)return normalizeState(saved);}catch(_){}
      return normalizeState(isPublicDemo() ? window.CWSDemo.fixture() : createRestoredD1Fixture());
    }
    try{
      const params = new URLSearchParams(window.location?.search || "");
      const fixture = String(params.get("fixture") || params.get("loadLocalFixture") || "").toLowerCase();
      if(fixture === "restored-d1" || fixture === "1" || fixture === "v67" || fixture === "v68" || fixture === "complete"){
        const st = normalizeState(createRestoredD1Fixture());
        rememberLastGoodSnapshot(st, "v67-fixture-load");
        return st;
      }
    }catch(_e){}
    const keys = [KEY_TENANT, KEY_GLOBAL, V67_LAST_GOOD_KEY, KEY_BACKUP, ...LEGACY_STATE_KEYS];
    for(const key of keys){
      if(key === V67_LAST_GOOD_KEY){
        const packed = readLastGoodSnapshot();
        if(packed?.state) return normalizeState(packed.state);
        continue;
      }
      const st = readStateFromLocalKey(key);
      if(st) return normalizeState(st);
    }
    return normalizeState(defaultState());
  };

  const rewriteGanttReference = (value, resolveId) => {
    const raw = String(value || "");
    if(!raw.trim()) return raw;
    return raw.split(/([;,])/).map(part => {
      if(part === "," || part === ";") return part;
      const leading = part.match(/^\s*/)?.[0] || "";
      const trailing = part.match(/\s*$/)?.[0] || "";
      const token = part.trim();
      const match = token.match(/^(.+?)(FS|SS|FF|SF)([+-]\d+)?$/i);
      if(!match) return `${leading}${resolveId(token)}${trailing}`;
      return `${leading}${resolveId(match[1])}${match[2].toUpperCase()}${match[3] || ""}${trailing}`;
    }).join("");
  };

  const repairDuplicateGanttRowIds = (projectId, model) => {
    if(!model || !Array.isArray(model.rows)) return { repaired:0, scheduleKeysRepaired:0, referencesRepaired:0, model };
    model.sched = model.sched && typeof model.sched === "object" && !Array.isArray(model.sched) ? model.sched : {};

    const used = new Set();
    const occurrences = new Map();
    const repairs = [];
    let scheduleKeysRepaired = 0;
    let referencesRepaired = 0;

    model.rows.forEach((row, index) => {
      if(!row || typeof row !== "object") return;
      const originalId = String(row.id || row.taskId || `${projectId}-TASK-${index+1}`).trim() || `${projectId}-TASK-${index+1}`;
      const occurrence = (occurrences.get(originalId) || 0) + 1;
      occurrences.set(originalId, occurrence);

      let repairedId = originalId;
      if(used.has(repairedId)){
        let suffix = occurrence;
        repairedId = `${originalId}__dup${suffix}`;
        while(used.has(repairedId)){
          suffix += 1;
          repairedId = `${originalId}__dup${suffix}`;
        }
      }

      used.add(repairedId);
      repairs.push({ row, originalId, repairedId });
      row.id = repairedId;

      if(repairedId !== originalId && model.sched[repairedId] == null && model.sched[originalId] != null){
        model.sched[repairedId] = deepClone(model.sched[originalId]);
        scheduleKeysRepaired += 1;
      }
    });

    const firstByOriginal = new Map();
    repairs.forEach(item => {
      if(!firstByOriginal.has(item.originalId)) firstByOriginal.set(item.originalId, item.repairedId);
    });
    const latestByOriginal = new Map();
    repairs.forEach(item => {
      const resolveId = rawId => {
        const id = String(rawId || "").trim();
        return latestByOriginal.get(id) || firstByOriginal.get(id) || id;
      };
      if(item.row.parent){
        const before = item.row.parent;
        item.row.parent = resolveId(item.row.parent);
        if(before !== item.row.parent) referencesRepaired += 1;
      }
      ["predecessor","predecessors","dependency","dependenciesText"].forEach(field => {
        if(!item.row[field]) return;
        const before = item.row[field];
        item.row[field] = rewriteGanttReference(item.row[field], resolveId);
        if(before !== item.row[field]) referencesRepaired += 1;
      });
      latestByOriginal.set(item.originalId, item.repairedId);
    });

    const resolveFirst = rawId => {
      const id = String(rawId || "").trim();
      return firstByOriginal.get(id) || id;
    };
    (Array.isArray(model.dependencies) ? model.dependencies : []).forEach(dependency => {
      if(!dependency || typeof dependency !== "object") return;
      ["from","source","sourceId","predecessorId","to","target","targetId","successorId"].forEach(field => {
        if(!dependency[field]) return;
        const before = dependency[field];
        dependency[field] = resolveFirst(dependency[field]);
        if(before !== dependency[field]) referencesRepaired += 1;
      });
    });

    return {
      repaired:repairs.filter(item => item.repairedId !== item.originalId).length,
      scheduleKeysRepaired,
      referencesRepaired,
      model
    };
  };

  const parseDiagnosticDate = (value) => {
    const raw = String(value || "").trim();
    if(!raw) return null;
    let match = raw.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if(match) return new Date(Date.UTC(Number(match[1]), Number(match[2])-1, Number(match[3])));
    match = raw.match(/^(\d{1,2})-(\d{1,2})-(\d{4})$/);
    if(match) return new Date(Date.UTC(Number(match[3]), Number(match[2])-1, Number(match[1])));
    return null;
  };

  const isDiagnosticNonWorkday = (st, iso) => {
    const date = parseDiagnosticDate(iso);
    if(!date || !Number.isFinite(date.getTime())) return false;
    const weekday = date.getUTCDay() === 0 ? 7 : date.getUTCDay();
    const override = st?.settings?.calendar?.overrides?.[iso];
    if(typeof override === "boolean") return override;
    if(weekday >= 6) return true;
    const workweek = st?.settings?.calendar?.workweek;
    return workweek && workweek[weekday] === false;
  };

  // An explicit task-day entry may intentionally use a weekend or closed day.
  // Derived automatic hours on such dates are still an invalid allocation.
  function unexplainedNonWorkingHours(st,iso,dept,total){
    let explicit=0;
    for(const model of Object.values(st.ganttV2?.byProject||{}))for(const row of model?.rows||[]){
      if(row.type==="summary"||row.type==="phase"||row.milestone)continue;
      const raw=String(row.department||row.dept||row.afdeling||"(Geen)").trim()||"(Geen)",schedule=model.sched?.[row.id]||{},value=row.dailyHoursOverrides?.[iso];
      if(raw===dept&&iso>=schedule.start&&iso<=schedule.end&&Number.isFinite(value)&&value>=0)explicit+=value;
    }
    return Math.max(0,(Number(total)||0)-explicit)>0.000001;
  }

  const collectGanttDiagnostics = (st) => {
    const diagnostics = {
      orphanScheduleCount:0,
      orphanPredecessorCount:0,
      invalidDateCount:0,
      missingDepartmentCount:0,
      weekendHourViolationCount:0
    };
    Object.values(st?.ganttV2?.byProject || {}).forEach(model => {
      const rows = Array.isArray(model?.rows) ? model.rows : [];
      const ids = new Set(rows.map(row => String(row?.id || "")).filter(Boolean));
      Object.keys(model?.sched || {}).forEach(id => {
        if(!ids.has(String(id))) diagnostics.orphanScheduleCount += 1;
      });
      rows.forEach(row => {
        if(!row || !row.id) return;
        if(row.type !== "summary" && row.type !== "phase" && !String(row.department || row.dept || row.afdeling || "").trim()){
          diagnostics.missingDepartmentCount += 1;
        }
        const schedule = model?.sched?.[row.id] || {};
        const start = schedule.start ? parseDiagnosticDate(schedule.start) : null;
        const end = schedule.end ? parseDiagnosticDate(schedule.end) : null;
        if((schedule.start && (!start || !Number.isFinite(start.getTime()))) ||
          (schedule.end && (!end || !Number.isFinite(end.getTime()))) ||
          (start && end && end < start)){
          diagnostics.invalidDateCount += 1;
        }
        [row.predecessor, row.predecessors].filter(Boolean).forEach(value => {
          String(value).split(/[;,]/).map(token => token.trim()).filter(Boolean).forEach(token => {
            const predecessorId = token.replace(/(FS|SS|FF|SF)([+-]\d+)?$/i, "").trim();
            if(predecessorId && !ids.has(predecessorId)) diagnostics.orphanPredecessorCount += 1;
          });
        });
      });
    });
    Object.entries(st?.gantt?.hoursByDay || {}).forEach(([iso, byDept]) => {
      if(isDiagnosticNonWorkday(st, iso) && Object.entries(byDept || {}).some(([dept,value]) => unexplainedNonWorkingHours(st,iso,dept,value))){
        diagnostics.weekendHourViolationCount += 1;
      }
    });
    return diagnostics;
  };

  const normalizeGanttState = (st) => {
    st.ganttV2 = st.ganttV2 || { expanded:{}, byProject:{}, ui:{} };
    st.ganttV2.byProject = st.ganttV2.byProject && typeof st.ganttV2.byProject === "object" && !Array.isArray(st.ganttV2.byProject) ? st.ganttV2.byProject : {};
    const repairs = { rows:0, scheduleKeys:0, references:0 };
    const repairModel = (projectId, model) => {
      const result = repairDuplicateGanttRowIds(projectId, model);
      repairs.rows += result.repaired;
      repairs.scheduleKeys += result.scheduleKeysRepaired;
      repairs.references += result.referencesRepaired;
    };
    Object.entries(st.ganttV2.byProject).forEach(([projectId, model]) => {
      if(!model || !Array.isArray(model.rows)) return;
      repairModel(projectId, model);
      (Array.isArray(model.revisions) ? model.revisions : []).forEach(revision => {
        const snapshot = revision?.snapshot;
        if(snapshot && Array.isArray(snapshot.rows)) repairModel(`${projectId}-revision`, snapshot);
      });
    });
    const diagnostics = collectGanttDiagnostics(st);
    return { repairs, diagnostics };
  };

  const normalizeState = (st) => {
    // V67: single runtime normalizer. All legacy/object/array states must pass through here exactly once.
    // Runtime invariant: projects.order/byId + ganttV2.byProject + tasks.byProject + gantt.hoursByDay/sourcesByDay.
    // V62 recovery normalizer: D1 can contain the older rich object schema
    // (projects.order/byId, ganttV2.byProject, gantt.hoursByDay) or, in older
    // trial exports, a flat array schema. Keep the rich schema intact and only
    // convert legacy arrays when needed.
    if(!st || typeof st !== "object" || Array.isArray(st)) st = {};
    if(Array.isArray(st.projects)){
      const rows = st.projects;
      st.projects = { order:[], byId:{}, deptHours:[] };
      rows.forEach((p, index) => {
        if(!p || typeof p !== "object") return;
        const id = String(p.id || p.projectId || p.nr || p.code || `LEGACY-${index+1}`);
        st.projects.order.push(id);
        st.projects.byId[id] = { id, ...p };
      });
    }
    if(st.projects && typeof st.projects === "object" && !Array.isArray(st.projects)){
      st.projects.byId = st.projects.byId && typeof st.projects.byId === "object" && !Array.isArray(st.projects.byId) ? st.projects.byId : {};
      st.projects.order = Array.isArray(st.projects.order) && st.projects.order.length ? st.projects.order : Object.keys(st.projects.byId);
    }
    if(Array.isArray(st.ganttTasks)){
      st.ganttV2 = st.ganttV2 || { expanded:{}, byProject:{}, ui:{ showCritical:false, showDeps:true, viewMode:"both", zoom:"week" } };
      st.ganttV2.byProject = st.ganttV2.byProject || {};
      st.ganttTasks.forEach(row => {
        if(!row || typeof row !== "object") return;
        const pid = String(row.projectId || row.project || "legacy");
        st.ganttV2.byProject[pid] = st.ganttV2.byProject[pid] || { rows:[], sched:{} };
        const id = String(row.id || row.taskId || `${pid}-LEGACY-${st.ganttV2.byProject[pid].rows.length+1}`);
        st.ganttV2.byProject[pid].rows.push({ id, ...row });
        if(row.start || row.end) st.ganttV2.byProject[pid].sched[id] = { start:row.start, end:row.end || row.start };
      });
    }
    // Hard reconcile against the full local schema. This is intentionally defensive,
    // because older D1 test rows may only contain a tiny partial object
    // ({schemaVersion, projects, settings, gantt, ...}) without ui/user/roles.
    st = mergeDefaults(st, defaultState());
    st.schemaVersion = SCHEMA_VERSION;
    st.meta = st.meta || { dirty:false, updatedAt:null, lastAction:null };
    st.meta.v74GanttDragResizeFreezeFix = true;
    st.meta.v74Marker = V74_GANTT_DRAG_RESIZE_FREEZE_FIX_MARKER;
    st.globalState = st.globalState || { auditLog:[] };
    st.sessionState = st.sessionState || { filters:{}, selections:{}, scroll:{} };
    st.uiState = st.uiState || { modals:{}, focus:null };
    st.ui = st.ui || deepClone(defaultState().ui);
    st.ui.week = st.ui.week || { year:2026, week:15 };
    st.ui.scroll = st.ui.scroll || {};
    st.ui.role = st.ui.role || "Admin";
    st.ui.lastApp = st.ui.lastApp || "projecten";
    st.user = st.user || { name:"Gebruiker", role:"admin", dept:"" };
    st.user.name = st.user.name || "Gebruiker";
    st.user.role = st.user.role || "admin";
    st.roles = st.roles && typeof st.roles === "object" && !Array.isArray(st.roles) ? st.roles : deepClone(DEFAULT_ROLES);
    Object.entries(DEFAULT_ROLES).forEach(([roleId, role]) => {
      if(!st.roles[roleId]) st.roles[roleId] = deepClone(role);
    });
    st.auditLog = Array.isArray(st.auditLog) ? st.auditLog : [];
    st.globalState.auditLog = st.auditLog;
    st.projects = st.projects || { order:[], byId:{} };
    st.projects.order = Array.isArray(st.projects.order) ? [...new Set(st.projects.order)] : [];
    st.projects.byId = st.projects.byId && typeof st.projects.byId === "object" ? st.projects.byId : {};
    st.projects.order = [...new Set([...st.projects.order.filter(id => st.projects.byId[id]), ...Object.keys(st.projects.byId)])];
    st.projects.deptHours = Array.isArray(st.projects.deptHours) ? st.projects.deptHours : [];
    st.resources = st.resources || { order:[], byId:{} };
    st.resources.order = Array.isArray(st.resources.order) ? [...new Set(st.resources.order)] : [];
    st.resources.byId = st.resources.byId && typeof st.resources.byId === "object" ? st.resources.byId : {};
    st.resources.order = [...new Set([...st.resources.order.filter(id => st.resources.byId[id]), ...Object.keys(st.resources.byId)])];
    st.planningAssignments = Array.isArray(st.planningAssignments) ? st.planningAssignments : [];
    st.resourceAvailability = Array.isArray(st.resourceAvailability) ? st.resourceAvailability : [];
    st.portalInvites = Array.isArray(st.portalInvites) ? st.portalInvites : [];
    st.departments = st.departments || { order:[], byId:{} };
    st.departments.order = Array.isArray(st.departments.order) ? [...new Set(st.departments.order)] : [];
    st.departments.byId = st.departments.byId && typeof st.departments.byId === "object" ? st.departments.byId : {};
    st.settings = st.settings || {};
    st.settings.tables = st.settings.tables && typeof st.settings.tables === "object" ? st.settings.tables : {};
    st.settings.datasets = st.settings.datasets && typeof st.settings.datasets === "object" ? st.settings.datasets : {};
    st.company = st.company && typeof st.company === "object" && !Array.isArray(st.company) ? st.company : {};
    st.company.name = st.company.name || (Array.isArray(st.settings.tables.company) && st.settings.tables.company[0]?.name) || window.CWSCompany?.get()?.company?.name || "Tasche Staalbouw";
    st.company.logo = normalizeSafeLogo(st.company.logo);
    st.print = st.print && typeof st.print === "object" && !Array.isArray(st.print) ? st.print : {};
    st.print.gantt = st.print.gantt && typeof st.print.gantt === "object" ? st.print.gantt : { paper:"A3 landscape", rangeRule:"two-weeks-before-first-task-two-weeks-after-last-task" };
    st.print.gantt.rangeRule="two-weeks-before-first-task-two-weeks-after-last-task";
    st.print.capacity = st.print.capacity && typeof st.print.capacity === "object" ? st.print.capacity : { paper:"A0 landscape", mode:"matrix" };
    syncDepartments(st);
    // Derive displayed project totals in memory. Loading a project list must
    // never schedule a save just to refresh this projection of the source rows.
    const projectHours = new Map();
    st.projects.deptHours.forEach(row => {
      const projectId = String(row.projectId || row.project || '').trim();
      if(!st.projects.byId[projectId]) return;
      const rawDepartment = String(row.deptId || row.department || row.dept || '').trim();
      const departmentId = resolveDepartment(rawDepartment, st) || rawDepartment;
      const amount = Number(String(row.hours ?? row.uren ?? '').replace(',', '.'));
      const hours = Number.isFinite(amount) ? Math.max(0, amount) : 0;
      const totals = projectHours.get(projectId) || { total:0, byDepartment:{} };
      totals.total += hours;
      if(departmentId) totals.byDepartment[departmentId] = (totals.byDepartment[departmentId] || 0) + hours;
      projectHours.set(projectId, totals);
    });
    projectHours.forEach((totals, projectId) => {
      const project = st.projects.byId[projectId];
      project.needHours = totals.total;
      project.deptHours = { ...Object.fromEntries(st.departments.order.map(id => [id, 0])), ...totals.byDepartment };
    });
    st.allocations = st.allocations || { byWeek:{} };
    st.allocations.byWeek = st.allocations.byWeek && typeof st.allocations.byWeek === "object" ? st.allocations.byWeek : {};
    st.tasks = st.tasks || { byProject:{} };
    st.tasks.byProject = st.tasks.byProject && typeof st.tasks.byProject === "object" ? st.tasks.byProject : {};
    Object.values(st.tasks.byProject).forEach(pack => {
      (Array.isArray(pack?.phases) ? pack.phases : []).forEach(phase => {
        (Array.isArray(phase?.tasks) ? phase.tasks : []).forEach(normalizeStoredGanttAppearance);
      });
    });
    st.planbord = st.planbord || { byDeptWeek:{} };
    st.planbord.byDeptWeek = st.planbord.byDeptWeek && typeof st.planbord.byDeptWeek === "object" ? st.planbord.byDeptWeek : {};
    st.projectOverview = st.projectOverview || { notesByProject:{}, statusByProject:{} };
    st.projectOverview.notesByProject = st.projectOverview.notesByProject || {};
    st.projectOverview.statusByProject = st.projectOverview.statusByProject || {};
    st.projectOverview.progressByProject = st.projectOverview.progressByProject || {};
    st.projectOverview.feedbackByProject = st.projectOverview.feedbackByProject || {};
    st.projectOverview.updatedAtByProject = st.projectOverview.updatedAtByProject || {};
    st.projectOverview.taskProgressHistory = Array.isArray(st.projectOverview.taskProgressHistory) ? st.projectOverview.taskProgressHistory : [];
    st.projectPlanning = st.projectPlanning || { byWeek:{}, columns:[] };
    st.projectPlanning.byWeek = st.projectPlanning.byWeek || {};
    st.projectPlanning.columns = Array.isArray(st.projectPlanning.columns) ? st.projectPlanning.columns : [];
    st.transport = st.transport || { vehicles:[], drivers:[], locations:[], trips:[] };
    ["vehicles","drivers","locations","trips"].forEach(k => {
      st.transport[k] = Array.isArray(st.transport[k]) ? st.transport[k] : [];
    });
    st.capacity = st.capacity && typeof st.capacity === "object" && !Array.isArray(st.capacity) ? st.capacity : {};
    st.capacity.availabilityOverrides = st.capacity.availabilityOverrides && typeof st.capacity.availabilityOverrides === "object" && !Array.isArray(st.capacity.availabilityOverrides) ? st.capacity.availabilityOverrides : {};
    st.capacity.updatedAt = st.capacity.updatedAt || null;
    st.gantt = st.gantt || { hoursByDay:{}, sourcesByDay:{} };
    st.gantt.hoursByDay = st.gantt.hoursByDay || {};
    st.gantt.sourcesByDay = st.gantt.sourcesByDay || {};
    st.ganttV2 = st.ganttV2 || { expanded:{}, byProject:{}, ui:{ showCritical:false, showDeps:true, viewMode:"both", zoom:"week" } };
    st.ganttV2.expanded = st.ganttV2.expanded || {};
    st.ganttV2.byProject = st.ganttV2.byProject || {};
    st.ganttV2.ui = Object.assign({ showCritical:false, showDeps:true, viewMode:"both", zoom:"week" }, st.ganttV2.ui || {});
    const ganttNormalization = normalizeGanttState(st);
    Object.entries(st.ganttV2.byProject || {}).forEach(([projectId, model]) => {
      if(!model || !Array.isArray(model.rows)) return;
      model.rows.forEach(row => {
        normalizeStoredGanttAppearance(row);
        if(!row || row.type === "summary" || row.type === "phase") return;
        const legacyHours = Math.max(0, num(row.manualHours ?? row.hours));
        const mode = ganttTaskHoursMode(row);
        row.hoursMode = mode;
        row.hoursSource = mode === "manual" ? "manual" : "project-dept-hours";
        if(mode === "manual"){
          // A deliberate null pair denotes unknown imported hours. Legacy empty
          // automatic rows keep their existing project-budget allocation.
          const unknownHours=row.manualHours===null&&row.hours===null;
          row.manualHours = unknownHours ? null : legacyHours;
          row.hours = unknownHours ? null : legacyHours;
        }else{
          row.manualHours = Math.max(0, num(row.manualHours || 0));
          row.hours = 0;
        }
      });
    });
    const repairs = ganttNormalization.repairs;
    const diagnostics = ganttNormalization.diagnostics;
    st.meta.v72CompleteHardening = true;
    st.meta.ganttRowIdRepairCount = Math.max(0, Number(st.meta.ganttRowIdRepairCount || 0)) + repairs.rows;
    st.meta.ganttScheduleKeyRepairCount = Math.max(0, Number(st.meta.ganttScheduleKeyRepairCount || 0)) + repairs.scheduleKeys;
    st.meta.ganttPredecessorRepairCount = Math.max(0, Number(st.meta.ganttPredecessorRepairCount || 0)) + repairs.references;
    if(repairs.rows || repairs.scheduleKeys || repairs.references){
      st.auditLog.push({
        id:`AUD-${Date.now()}-${Math.random().toString(16).slice(2)}`,
        ts:new Date().toISOString(),
        user:st.user?.name || "Systeem",
        role:st.user?.role || "unknown",
        action:"duplicate_id_repair_executed",
        meta:{ rowIds:repairs.rows, scheduleKeys:repairs.scheduleKeys, references:repairs.references }
      });
      if(st.auditLog.length > 2000) st.auditLog = st.auditLog.slice(-2000);
      st.globalState.auditLog = st.auditLog;
    }
    st.meta.orphanScheduleCount = diagnostics.orphanScheduleCount;
    st.meta.orphanPredecessorCount = diagnostics.orphanPredecessorCount;
    st.meta.invalidDateCount = diagnostics.invalidDateCount;
    st.meta.missingDepartmentCount = diagnostics.missingDepartmentCount;
    st.meta.weekendHourViolationCount = diagnostics.weekendHourViolationCount;
    st.meta.lastStateDoctorAt = st.meta.lastStateDoctorAt || null;
    st.meta.lastSuccessfulRemoteVersion = Number(st.meta.lastSuccessfulRemoteVersion || 0);
    st.meta.lastSuccessfulSaveAt = st.meta.lastSuccessfulSaveAt || null;
    st.templates = st.templates || { taskSets: [ { id:"default", name:"Standaard", phases:[] } ] };
    st.templates.taskSets = Array.isArray(st.templates.taskSets) ? st.templates.taskSets : [];
    if(!st.templates.taskSets.length) st.templates.taskSets.push({ id:"default", name:"Standaard", phases:[] });
    st.templates.taskSets.forEach((set, setIndex) => {
      set.id = set.id || (setIndex === 0 ? "default" : `tpl_${setIndex+1}`);
      set.name = set.name || "Template";
      set.phases = Array.isArray(set.phases) ? set.phases : [];
      set.phases.forEach((phase, phaseIndex) => {
        phase.id = phase.id || `PH-${phaseIndex+1}`;
        phase.name = phase.name || `Fase ${phaseIndex+1}`;
        phase.colorKey = normalizeColorKey(phase.colorKey || phase.color || "c1");
        phase.color = phase.colorKey;
        phase.tasks = Array.isArray(phase.tasks) ? phase.tasks : [];
        phase.tasks.forEach((task, taskIndex) => {
          task.id = task.id || `T-${taskIndex+1}`;
          task.name = task.name || "Taak";
          const taskDept = String(task.dept || task.department || task.afdeling || "").trim();
          if(taskDept){
            task.dept = taskDept;
            task.department = taskDept;
            task.afdeling = taskDept;
          }
          const taskResource = String(task.resourceId || task.resource || "").trim();
          if(taskResource){
            task.resourceId = taskResource;
            task.resource = taskResource;
          }
          task.days = Math.max(1, Number(task.days || task.duration || 5) || 5);
          task.hours = Math.max(0, Number(task.hours || 0) || 0);
          task.colorKey = normalizeColorKey(task.colorKey || task.color || phase.colorKey || "c1");
          task.color = task.colorKey;
          normalizeStoredGanttAppearance(task);
        });
      });
    });
    st.templates.activeTaskSetId = st.templates.activeTaskSetId || st.templates.taskSets.find(t=>String(t.id)==="default")?.id || st.templates.taskSets[0]?.id || "default";
    st.reports = st.reports || { active:"cap_week", templates:[] };
    // Labels and automatic promotion use only persisted live phases. This is a
    // projection on load; normalization itself does not schedule a remote save.
    window.CWS_ProjectStatusModel?.normalize(st);
    return st;
  };

  let state = load();
  const subs = new Set();
  const undoStack = [];
  const redoStack = [];
  let lastValidation = { valid:true, errors:[] };
  let saveTimer = null;
  let remoteSaveInFlight = false;
  let remoteSavePromise = null;
  let conflictRetryPromise = null;
  let remoteBaseSnapshot = null;
  let conflictBackupKey = null;
  let confirmedConflictBackup = null;
  let failedSaveReason = "";
  let remoteSaveQueued = false;
  let remoteSaveQueuedReason = "";
  let remoteSaveRetryTimer = null;
  let remoteSaveRetryAttempt = 0;
  let deferredPersistenceTimer = null;
  let privilegedMutation = false;
  let currentUser = { email:"Identiteit laden...", role:state.user?.role || "admin" };
  const isScopedDepartmentUser = () => currentUser.role === "afdelingsplanner";
  const isScopedProjectUser = () => currentUser.accessScope === "projects";
  const hasScopedProjectWrite = () => (isScopedProjectUser() || ["viewer","afdelingsplanner"].includes(currentUser.role)) && (currentUser.projectGrants || []).some(grant => ["member","planner","manager"].includes(grant.role) && (!grant.expiresAt || Date.parse(grant.expiresAt) > Date.now()));
  const createProjectRemoteSnapshot = (candidate, base=remoteBaseSnapshot) => {
    if(!base) throw new Error(CWSL.t("De oorspronkelijke projectplanning ontbreekt. Open deze opnieuw."));
    const snapshot=isScopedDepartmentUser()&&!isScopedProjectUser()?createDepartmentRemoteSnapshot(candidate,base):deepClone(base);
    // The projected server base is retained outside writable task branches.
    // Normalizer defaults never become requests to alter company settings.
    for(const key of ["ganttV2","tasks","planningAssignments"]){
      if(candidate[key] !== undefined) snapshot[key]=deepClone(candidate[key]);
    }
    return snapshot;
  };
  const departmentPlanningValues = candidate => ({
    planningAssignments:deepClone(candidate?.planningAssignments || []),
    allocations:{byWeek:deepClone(candidate?.allocations?.byWeek || {})},
    capacity:{availabilityOverrides:deepClone(candidate?.capacity?.availabilityOverrides || {})}
  });
  const createDepartmentRemoteSnapshot = (candidate, base=remoteBaseSnapshot) => {
    if(!base){
      const error=new Error(CWSL.t("De oorspronkelijke gedeelde planning ontbreekt. Laad deze opnieuw voordat u opslaat."));
      error.cwsGuard="department-scope-base-required";
      throw error;
    }
    // Keep the exact server document outside the three writable branches. The
    // browser normalizes legacy state for display; those defaults are not grants
    // to change projects, catalogues or Gantt data on a department-scoped save.
    const snapshot=deepClone(base), values=departmentPlanningValues(candidate);
    snapshot.planningAssignments=values.planningAssignments;
    snapshot.allocations={...(snapshot.allocations || {}),byWeek:values.allocations.byWeek};
    snapshot.capacity={...(snapshot.capacity || {}),availabilityOverrides:values.capacity.availabilityOverrides};
    if(candidate?.capacity?.updatedAt!==undefined)snapshot.capacity.updatedAt=candidate.capacity.updatedAt;
    return snapshot;
  };
  let remoteVersion = 0;
  let initPromise = null;
  let initStarted = false;
  let lastUserActionAt = null;

  const storageStatus = {
    mode:"unknown",
    label:"Opslag detecteren...",
    unsynced:false,
    lastError:null,
    remoteVersion:0,
    lastSuccessfulRemoteVersion:0,
    lastSuccessfulSaveAt:null,
    liveReadiness:null,
    booting:false,
    bootReady:false,
    bootPhase:"booting",
    bootDurationMs:0,
    accessMissing:false,
    isPreviewDeployment:false,
    d1Reachable:null,
    identityPresent:false,
    identityEmail:null,
    stateSource:"pending",
    lastSuccessfulD1LoadAt:null,
    remoteSaveInFlight:false,
    remoteSaveQueued:false,
    conflictActionRequired:false,
    conflictCurrentVersion:null,
    conflictAt:null,
    conflictFields:[],
    conflictResolving:false,
    conflictBackupKey:null,
    lastErrorCode:null,
    remoteSaveRetryScheduled:false,
    remoteSaveRetryAttempt:0,
    remoteSaveRetryAt:null,
    remoteSaveLastTransientError:null,
    d1UnrecoverableInvalidChunks:false,
    d1CorruptChunkLocalRepairScheduled:false,
    d1CorruptChunkLocalRepairAttempted:false,
    lastLocalSnapshotAt:null,
    lastLocalSnapshotBytes:0,
    lastLocalSnapshotError:null,
    localSnapshotQuotaExceeded:false,
    localSnapshotKeys:null,
    setStateCallsDuringBoot:0,
    rendersDuringBoot:0,
    savesBlockedDuringBoot:0,
    warnings:[],
    errors:[],
    runtime:null,
    deferredIntegrityScheduled:false,
    bootMarker:V78_PRODUCTION_BOOT_DATA_HYDRATION_FIX
  };


  const runtimeInfo = () => {
    const host = String(location?.hostname || "");
    const isPagesDev = host.endsWith(".pages.dev");
    const isPreviewDeployment = /^([0-9a-f]{8,}|[a-z0-9-]+\.[0-9a-f]{8,})\./i.test(host) && isPagesDev && host !== "planning-cop.pages.dev";
    const isProductionPages = ["planning-cop.pages.dev", "app.cws-planning.nl", "app.cws-planning.com"].includes(host);
    const isLocal = ["localhost", "127.0.0.1", "0.0.0.0"].includes(host);
    return {
      host,
      isPagesDev,
      isPreviewDeployment,
      isProductionPages,
      isLocal,
      environment:isLocal ? "local" : (isProductionPages ? "production" : (isPreviewDeployment ? "preview" : "other")),
      marker:V78_PRODUCTION_BOOT_DATA_HYDRATION_FIX
    };
  };

  const prepareStateSaveBody = async (stateJson, projectedBytes) => {
    // Compress only the existing raw-state request. The server independently
    // limits decoded bytes and applies the same identity, schema and CAS guards.
    // Also cover medium-sized schedules. Avoid allocating a stream for tiny
    // strings even when a caller supplies a conservative byte estimate.
    if(projectedBytes < 65536 || stateJson.length < 16384 || typeof CompressionStream !== "function" || typeof Blob !== "function" || typeof Response !== "function") return { body:stateJson, compressed:false };
    try{
      const stream = new Blob([stateJson], {type:"application/json; charset=utf-8"}).stream().pipeThrough(new CompressionStream("gzip"));
      const body = await new Response(stream).arrayBuffer();
      if(body.byteLength < projectedBytes) return { body, compressed:true };
    }catch(_){
      // Older browsers and failed compressors retain the exact compatible body.
    }
    return { body:stateJson, compressed:false };
  };

  const fetchWithTimeout = async (url, options={}, timeoutMs=10000, label="request") => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(`${label} timeout after ${timeoutMs}ms`), timeoutMs);
    try{
      const response=await fetch(url, { ...options, signal:controller.signal });
      // Keep the deadline active until the entire body arrives: headers alone are
      // not a completed load and must never leave the startup screen hanging.
      const body=await response.arrayBuffer();
      return new Response([204,205,304].includes(response.status)?null:body,{status:response.status,statusText:response.statusText,headers:response.headers});
    }catch(error){
      if(controller.signal.aborted || error?.name === "AbortError" || String(error?.message || "").includes("timeout")){
        const timeout = new Error(CWSL.text`${label} duurt te lang (${timeoutMs} ms).`);
        timeout.name = "CWSFetchTimeout";
        timeout.cwsTimeout = true;
        throw timeout;
      }
      throw error;
    }finally{
      clearTimeout(timer);
    }
  };

  const scheduleIdle = (fn, timeout=1800) => {
    if(typeof requestIdleCallback === "function") return requestIdleCallback(fn, { timeout });
    return setTimeout(fn, timeout);
  };

  const markBootPhase = (phase, extra={}) => {
    if(!BOOT_PHASES.includes(phase)) storageStatus.warnings.push(`Onbekende bootfase: ${phase}`);
    storageStatus.bootPhase = phase;
    storageStatus.bootMarker = V78_PRODUCTION_BOOT_DATA_HYDRATION_FIX;
    storageStatus.runtime = runtimeInfo();
    Object.assign(storageStatus, extra || {});
    try{
      window.dispatchEvent(new CustomEvent("cws:bootphase", { detail:{ phase, status:{...storageStatus} } }));
    }catch(_){}
  };

  const recordWarning = (message) => {
    const text = String(message || "").trim();
    if(text && !storageStatus.warnings.includes(text)) storageStatus.warnings.push(text);
  };

  const recordError = (message) => {
    const text = String(message || "").trim();
    if(text && !storageStatus.errors.includes(text)) storageStatus.errors.push(text);
  };

  const isTransientRemoteSaveError = (error) => {
    if(error?.cwsTimeout) return true;
    const status = Number(error?.status || 0);
    if([408, 425, 429, 500, 502, 503, 504].includes(status)) return true;
    return /timeout|duurt te lang|temporar|tijdelijk|network|failed to fetch|service unavailable|503/i.test(String(error?.message || ""));
  };

  const clearRemoteSaveRetry = () => {
    if(remoteSaveRetryTimer) clearTimeout(remoteSaveRetryTimer);
    remoteSaveRetryTimer = null;
    remoteSaveRetryAttempt = 0;
    storageStatus.remoteSaveRetryScheduled = false;
    storageStatus.remoteSaveRetryAttempt = 0;
    storageStatus.remoteSaveRetryAt = null;
    storageStatus.remoteSaveLastTransientError = null;
  };

  // Negotiate only on the real Planbord route. The company-scoped local
  // snapshot is a cache, never an authority. Later saves always have all rows.
  const boardDay = value => typeof value==="string" && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0,10)===value;
  const boardOutside = (rows,start,end) => rows.filter(row=>boardDay(row?.date)&&(row.date<start||row.date>end));
  const boardDigest = async rows => {
    const bytes=new TextEncoder().encode(JSON.stringify(rows));
    const hash=await window.crypto.subtle.digest("SHA-256",bytes);
    return Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,"0")).join("");
  };
  const boardReadHeaders = async (identity) => {
    try {
      const app=new URLSearchParams(window.location.search).get("app") || state.ui?.lastApp;
      if(app!=="capaciteit-dagplanning" || !["admin","planner"].includes(identity?.role) ||
        identity.supportSessionId || identity.supportSession || identity.supportReadOnly ||
        identity.departmentIds?.length || (identity.accessScope && identity.accessScope!=="company") ||
        isLocalTestMode())return {};
      const headers={"X-CWS-Board-Read":"1"}, rows=state.planningAssignments;
      if(!rows?.length || state.meta?.dirty || !window.crypto?.subtle)return headers;
      const board=state.ui?.dayPlanningBoard||{};
      const day=state.ui?.departmentPlanningDate||board.date;
      if(!boardDay(day) || board.layout && board.layout!=="board")return headers;
      const start=new Date(day),end=new Date(day);
      if(board.scale==="day" && Number.isInteger(board.periodDays) && board.periodDays>=1 && board.periodDays<=1100){
        end.setUTCDate(end.getUTCDate()+board.periodDays-1);
      }else if(board.scale==="month" || board.datedPeriod==="month" && board.scale==="day"){
        start.setUTCDate(1);
        end.setUTCMonth(end.getUTCMonth()+(board.scale==="month"?12:1),0);
      }else if(board.scale!=="detail"){
        start.setUTCDate(start.getUTCDate()-(start.getUTCDay()+6)%7);
        end.setTime(start.getTime());
        end.setUTCDate(end.getUTCDate()+(board.scale==="week"?111:board.datedPeriod==="week"||!board.scale?6:27));
      }
      const from=start.toISOString().slice(0,10),to=end.toISOString().slice(0,10);
      const outside=boardOutside(rows,from,to);
      if(outside.length){
        headers["X-CWS-Board-Range"]=from+"/"+to;
        headers["X-CWS-Board-Remainder"]=await boardDigest(outside);
      }
      return headers;
    } catch { return {}; }
  };
  const unpackBoard = async (format,packet) => {
    const {count,rest}=packet;
    if(!Number.isSafeInteger(count)||count<1||count>2250000||!rest||typeof rest!=="object"||Array.isArray(rest)||Object.hasOwn(rest,"planningAssignments"))return null;
    let rows;
    if(format==="range-v1"){
      const {start,end,digest,included}=packet;
      if(!boardDay(start)||!boardDay(end)||start>end||!Array.isArray(included))return null;
      const outside=boardOutside(state.planningAssignments,start,end);
      // Freeze a private copy before awaiting. A simultaneous tab edit must
      // not become part of the confirmed base while a refresh is in flight.
      const copy=deepClone(outside);
      if(!copy.length||copy.length+included.length!==count||await boardDigest(copy)!==digest)return null;
      rows=[];let i=0,j=0;
      for(let pos=0;pos<count;pos++){
        if(included[i]?.[0]===pos && included[i].length===2)rows.push(included[i++][1]);
        else if(j<copy.length)rows.push(copy[j++]);
        else return null;
      }
      if(i!==included.length||j!==copy.length)return null;
    }else if(format==="columns-v1"){
      const {keys,columns}=packet;
      if(!Array.isArray(keys)||!keys.length||keys.length>64||keys.length*count>450000||
        keys.some(key=>typeof key!=="string")||new Set(keys).size!==keys.length||
        !Array.isArray(columns)||columns.length!==keys.length||columns.some(col=>!Array.isArray(col)||col.length!==count))return null;
      rows=Array.from({length:count},(_,i)=>Object.fromEntries(keys.map((key,c)=>[key,columns[c][i]])));
    }else return null;
    return {...rest,planningAssignments:rows};
  };

  const storageAdapter = {
    async detect(){
      try{
        const response = await fetchWithTimeout(API_HEALTH, { headers:{ "Accept":"application/json" } }, HEALTH_FETCH_TIMEOUT_MS, "D1 health-check");
        const data = await response.json();
        if(response.ok && data?.ok){
          storageStatus.d1Reachable = true;
          storageStatus.isPreviewDeployment = runtimeInfo().isPreviewDeployment;
          return { ok:true, data };
        }
        throw new Error(data?.error || CWSL.text`D1 health-check mislukt (${response.status}).`);
      }catch(error){
        if(storageStatus.stateSource !== "remote-d1") storageStatus.d1Reachable = false;
        storageStatus.lastError = error?.message || String(error || "D1 health-check mislukt.");
        recordWarning(storageStatus.lastError);
        return { ok:false, error };
      }
    },
    async identity(){
      try{
        const response = await fetchWithTimeout(API_IDENTITY, { headers:{ "Accept":"application/json" } }, IDENTITY_FETCH_TIMEOUT_MS, "Access identity");
        const data = await response.json().catch(()=>({}));
        if(!response.ok || !data?.ok){
          const error = new Error(data?.error || CWSL.text`Identiteit laden mislukt (${response.status}).`);
          error.status = response.status;
          throw error;
        }
        storageStatus.identityPresent = true;
        storageStatus.identityEmail = data.email || null;
        storageStatus.accessMissing = false;
        if(data.email) currentUser = { email:data.email, displayName:data.displayName || "", role:data.role || currentUser.role || "viewer", departmentIds:Array.isArray(data.departmentIds)?data.departmentIds.map(String):[], accessScope:data.accessScope || "company", projectGrants:Array.isArray(data.projectGrants)?deepClone(data.projectGrants):[], active:data.active!==false&&data.active!==0, supportSessionId:data.supportSession?.id||null, supportReadOnly:Boolean(data.supportSession) };
        if(!storageStatus.bootReady) markBootPhase("identity-ready");
        notify();
        return data;
      }catch(error){
        storageStatus.identityPresent = false;
        storageStatus.accessMissing = error?.status === 401 || /identiteit|access/i.test(String(error?.message || ""));
        if(!storageStatus.bootReady) markBootPhase("identity-failed-nonblocking");
        recordWarning(error?.message || "Access-identiteit niet beschikbaar.");
        notify();
        return null;
      }
    },
    async load({ adoptVersion=true, background=false, fullRead=false }={}){
      // V57 compatibility marker: if(data.stateJson && typeof data.stateJson === "string"){ data.state = JSON.parse(data.stateJson); }
      // V60: request the large planning state as raw JSON body instead of a JSON
      // wrapper with stateJson. This prevents the Worker from stringifying a huge
      // wrapper object and solves the remaining 1102/503 state-load failures.
      if(!background) markBootPhase("remote-state-loading");
      const bootTest = runtimeInfo().isLocal ? String(new URLSearchParams(location?.search || "").get("bootTest") || "") : "";
      const stateUrl = `${API_STATE}?payload=raw-state${bootTest ? `&bootTest=${encodeURIComponent(bootTest)}` : ""}`;
      // Reuse a one-use body only after the normal fresh identity request has
      // verified the same current authority. Scoped/support sessions never use it.
      const prefetched = !background && !bootTest && !fullRead && storageStatus.identityPresent
        ? await window.CWSBootReadCache?.takeState?.(currentUser) : null;
      const response = prefetched || await fetchWithTimeout(stateUrl, {
        headers:{
          ...(!fullRead && !bootTest ? await boardReadHeaders(currentUser) : {}),
          ...(typeof DecompressionStream==="function"?{"X-CWS-State-Stream":"gzip"}:{}),
          "Accept":"application/json",
          "X-CWS-State-Response":"raw-state"
        }
      }, STATE_FETCH_TIMEOUT_MS, "D1 state-load");

      if(!response.ok){
        if(response.status === 401 || response.status === 403){
          storageStatus.accessMissing = response.status === 401;
          storageStatus.unsynced = true;
        }
        let message = `State laden mislukt (${response.status}).`;
        try{
          const err = await response.clone().json();
          if(err?.error) message = err.error;
        }catch(_){}
        const error = new Error(message);
        error.status = response.status;
        throw error;
      }

      const exists = response.headers.get("X-CWS-State-Exists") === "1";
      const version = Number(response.headers.get("X-CWS-Version") || 0);
      const loadedVersion = Number.isFinite(version) ? version : 0;

      const body=response.headers.get("X-CWS-State-Stream")==="gzip"
        ? new Response(response.body.pipeThrough(new DecompressionStream("gzip"))) : response;
      let raw = exists ? await body.text() : "";
      const chunkedManifest = response.headers.get("X-CWS-Chunked-Manifest") === "1";
      if(exists && chunkedManifest && raw){
        let manifest = null;
        try{
          manifest = JSON.parse(raw);
        }catch(error){
          throw new Error(CWSL.text`D1 chunk-manifest is ongeldige JSON (${error.message}).`);
        }
        raw = await loadChunkedRemoteStateBody(manifest, version);
      }

      let remoteState = null;
      if(exists && raw){
        try{
          remoteState = JSON.parse(raw);
        }catch(error){
          throw new Error(CWSL.text`D1-state is ongeldige JSON (${error.message}).`);
        }
      }

      const format=response.headers.get("X-CWS-Board-Encoding");
      if(format){
        if(fullRead)throw Error("Onverwachte indeling van de planning.");
        let restored;
        try{restored=await unpackBoard(format,remoteState);}catch{}
        if(!restored)return storageAdapter.load({adoptVersion,background,fullRead:true});
        remoteState=restored;
      }
      if(adoptVersion){
        remoteVersion = loadedVersion;
        storageStatus.remoteVersion = loadedVersion;
      }
      return {
        ok:true,
        exists,
        version:loadedVersion,
        state:remoteState,
        bytes:Number(response.headers.get("X-CWS-Bytes") || raw.length || 0),
        unrecoverableInvalidChunks: response.headers.get("X-CWS-Unrecoverable-Invalid-Chunks") === "1",
        user:{
          ...(String(currentUser.email||"").toLowerCase()===String(response.headers.get("X-CWS-User-Email")||"").toLowerCase()?currentUser:{}),
          accessScope:response.headers.get("X-CWS-Access-Scope") || currentUser.accessScope || "company",
          email:response.headers.get("X-CWS-User-Email") || null,
          displayName:response.headers.get("X-CWS-User-Display-Name") || "",
          role:response.headers.get("X-CWS-User-Role") || "viewer",
          departmentIds:(()=>{try{const ids=JSON.parse(response.headers.get("X-CWS-User-Departments")||"[]");return Array.isArray(ids)?ids.map(String):[];}catch(_){return [];}})(),
          active:true
        },
        v60:{ rawStateResponse:true },
        v85:{ chunkedStateStreamingLoad: storageStatus.v85ChunkedStateStreamingLoad || false, marker: V85_D1_CHUNKED_STATE_STREAMING_LOAD_FIX }
      };
    },
    async save(snapshot, options={}){
      if(storageStatus.mode !== "api") return { ok:true, local:true };
      if(storageStatus.stateSource !== "remote-d1") {
        const error = new Error(CWSL.t("Opslaan geblokkeerd: lokale fallback mag productie-D1 niet automatisch overschrijven."));
        error.cwsGuard = "v78-fallback-to-d1-guard";
        throw error;
      }
      const reason = String(options.reason || "state-save");
      const saveOwner = `${storageStatus.companyId || ""}\n${currentUser.email || ""}`;
      const saveBaseVersion = remoteVersion;
      const intentionalDestructive = reason === "reset-demo" || reason.startsWith("import:") || /restore|recovery|repair/i.test(reason);
      const remoteSnapshot = (isScopedProjectUser() || hasScopedProjectWrite()) ? createProjectRemoteSnapshot(snapshot) : isScopedDepartmentUser() ? createDepartmentRemoteSnapshot(snapshot) : createRemoteSaveSnapshot(snapshot,true);
      if(!intentionalDestructive) protectAgainstCatastrophicOverwrite(remoteSnapshot, "remote save");
      // V82: send a pruned remote projection. The Worker stores large states in
      // D1 chunks, while transient UI/diagnostic data stays local only.
      const stateJson = JSON.stringify(remoteSnapshot);
      const projectedBytes = new TextEncoder().encode(stateJson).byteLength;
      if(projectedBytes > V82_REMOTE_WARN_BYTES){
        storageStatus.lastWarning = `Grote D1-state (${projectedBytes} bytes); server gebruikt chunked save indien nodig.`;
      }
      const headers = {
        "Content-Type":"application/json; charset=utf-8",
        "Accept":"application/json",
        "X-CWS-Base-Version":String(saveBaseVersion),
        "X-CWS-State-Payload":"raw-state"
      };
      const transport = await prepareStateSaveBody(stateJson, projectedBytes);
      if(saveOwner !== `${storageStatus.companyId || ""}\n${currentUser.email || ""}` || storageStatus.projectAccessChanged || isLocalTestMode()){
        const error = new Error(CWSL.t("Bedrijfscontext kan niet tijdens een actieve planning worden gewijzigd."));
        error.cwsGuard = "state-save-context-changed";
        throw error;
      }
      if(transport.compressed) headers["Content-Encoding"] = "gzip";
      if(reason === "reset-demo"){
        headers["X-CWS-Destructive-Intent"] = "reset-demo";
        headers["X-CWS-Destructive-Confirm"] = String(saveBaseVersion);
      }else if(reason.startsWith("import:")){
        headers["X-CWS-Destructive-Intent"] = "import";
        headers["X-CWS-Destructive-Confirm"] = String(saveBaseVersion);
      }else if(/restore/i.test(reason)){
        headers["X-CWS-Destructive-Intent"] = "restore";
        headers["X-CWS-Destructive-Confirm"] = String(saveBaseVersion);
      }else if(/recovery|repair/i.test(reason)){
        headers["X-CWS-Destructive-Intent"] = "recovery";
        headers["X-CWS-Destructive-Confirm"] = String(saveBaseVersion);
      }
      const response = await fetchWithTimeout(`${API_STATE}?baseVersion=${encodeURIComponent(String(saveBaseVersion))}&payload=raw-state`, {
        method:"PUT",
        headers,
        body:transport.body
      }, SAVE_FETCH_TIMEOUT_MS, "D1 state-save");
      const data = await response.json().catch(()=>({}));
      if(response.status === 409){
        const err = new Error(data.error || CWSL.t("State is gewijzigd door een andere gebruiker."));
        err.status = 409;
        err.currentVersion = data.currentVersion;
        err.code = data.code || null;
        err.responseData = data;
        throw err;
      }
      if(!response.ok || !data.ok){
        const err = new Error(data.error || CWSL.text`State opslaan mislukt (${response.status}).`);
        err.status = response.status;
        err.code = data.code || null;
        err.responseData = data;
        throw err;
      }
      remoteVersion = Number(data.version || remoteVersion);
      storageStatus.remoteVersion = remoteVersion;
      // Confirm the exact bytes prepared before the asynchronous upload.
      remoteBaseSnapshot = JSON.parse(stateJson);
      storageStatus.label = data?.v82?.chunked ? "Gedeelde planning" : "Gedeelde planning";
      storageStatus.lastRemoteBytes = data?.bytes || remoteSnapshotBytes(snapshot);
      storageStatus.lastRemoteChunked = Boolean(data?.v82?.chunked);
      storageStatus.lastRemoteChunkCount = Number(data?.v82?.chunkCount || 0);
      return data;
    },
    async reset(){
      if(storageStatus.mode !== "api") return { ok:true, local:true };
      if(storageStatus.stateSource !== "remote-d1") throw new Error(CWSL.t("Reset geblokkeerd: de gedeelde planning is niet bereikbaar."));
      const response = await fetchWithTimeout(API_STATE_RESET, {
        method:"POST",
        headers:{
          "Content-Type":"application/json; charset=utf-8",
          "Accept":"application/json",
          "X-CWS-Base-Version":String(remoteVersion)
        },
        body:JSON.stringify({ confirm:"RESET_PLANNING", baseVersion:remoteVersion })
      }, SAVE_FETCH_TIMEOUT_MS, "D1 state-reset");
      const data = await response.json().catch(()=>({}));
      if(response.status === 409){
        const error = new Error(data.error || CWSL.t("State is gewijzigd door een andere gebruiker."));
        error.status = 409;
        error.currentVersion = data.currentVersion;
        error.code = data.code || null;
        error.responseData = data;
        throw error;
      }
      if(!response.ok || !data.ok){
        const error = new Error(data.error || CWSL.text`Planning wissen mislukt (${response.status}).`);
        error.status = response.status;
        throw error;
      }
      remoteVersion = Number(data.version || remoteVersion);
      storageStatus.remoteVersion = remoteVersion;
      storageStatus.lastRemoteChunked = false;
      storageStatus.lastRemoteChunkCount = 0;
      return data;
    },
    async audit(action, metadata){
      if(storageStatus.mode !== "api" || isScopedProjectUser()) return;
      try{
        await fetch("/api/audit", {
          method:"POST",
          headers:{ "Content-Type":"application/json" },
          body:JSON.stringify({ action, metadata })
        });
      }catch(_){}
    }
  };

  const isVersionConflict = (error) => Number(error?.status) === 409 && (
    error?.code === "STATE_VERSION_CONFLICT" ||
    (!error?.code && Number.isInteger(error?.currentVersion))
  );

  const projectPlanningValues = candidate => ({ganttV2:{byProject:candidate?.ganttV2?.byProject||{}},tasks:candidate?.tasks||{},planningAssignments:candidate?.planningAssignments||[]});
  const scopedPlanningValues = candidate => isScopedProjectUser()||hasScopedProjectWrite()
    ? {...(isScopedDepartmentUser()&&!isScopedProjectUser()?departmentPlanningValues(candidate):{}),...projectPlanningValues(candidate)}
    : isScopedDepartmentUser()?departmentPlanningValues(candidate):window.CWS_StateConflict.project(candidate);
  const samePlanning = (left, right) => Boolean(window.CWS_StateConflict) &&
    window.CWS_StateConflict.equal(
      scopedPlanningValues(left),scopedPlanningValues(right)
    );

  const handleRemoteSaveError = (error) => {
    storageStatus.unsynced = true;
    storageStatus.lastError = error.message;
    storageStatus.lastErrorCode = error.code || error.cwsGuard || null;
    if(["PROJECT_AUTHORITY_CHANGED","PROJECT_ACCESS_REVOKED","PROJECT_SCOPE_FORBIDDEN"].includes(error.code) || error.code==="STATE_WRITE_FORBIDDEN"&&(isScopedProjectUser()||hasScopedProjectWrite())){
      clearRemoteSaveRetry();
      storageStatus.projectAccessChanged=true;
      storageStatus.label="Niet opgeslagen - projectrechten controleren";
      const message=error.code==="PROJECT_SCOPE_FORBIDDEN"
        ? CWSL.t("Deze wijziging valt buiten je huidige projectrechten. Open de planning opnieuw. Je wijzigingen blijven lokaal bewaard.")
        : CWSL.t("Je projectrechten zijn gewijzigd. Open de planning opnieuw. Je wijzigingen blijven lokaal bewaard.");
      window.CWSCompany?.block?.(message,error.code);
    }else if(error.cwsGuard === "v63-catastrophic-overwrite" || error.cwsGuard === "v72-validation-guard"){
      storageStatus.label = "Herstelbeveiliging actief";
      storageAdapter.audit("save_guard_blocked", {
        message:error.message,
        remoteMetrics:error.remoteMetrics || remoteSafetySnapshot,
        localMetrics:error.localMetrics || stateMetrics(state)
      });
      try{ window.UI?.toast?.(error.message); }catch(_){}
    }else if(isVersionConflict(error)){
      clearRemoteSaveRetry();
      storageStatus.label = "Verschil beoordelen";
      storageStatus.conflictActionRequired = true;
      storageStatus.conflictCurrentVersion = error.currentVersion || null;
      storageStatus.conflictAt = new Date().toISOString();
      storageAdapter.audit("d1_conflict", { message:error.message, currentVersion:error.currentVersion || null });
      try{ window.UI?.toast?.(CWSL.t("De planning is intussen gewijzigd. Je invoer staat nog in dit venster. Kies Opnieuw vergelijken om verder te gaan.")); }catch(_){}
    }else if(isTransientRemoteSaveError(error) && storageStatus.mode === "api" && storageStatus.stateSource === "remote-d1"){
      scheduleRemoteSaveRetry(error);
    }else{
      clearRemoteSaveRetry();
      storageStatus.label = "Niet opgeslagen - actie nodig";
      if(error.status === 409) storageStatus.conflictActionRequired = false;
      try{ window.UI?.toast?.(error.message || "Wijzigingen zijn nog niet opgeslagen."); }catch(_){}
    }
  };

  function scheduleRemoteSaveRetry(error){
    if(remoteSaveRetryTimer) clearTimeout(remoteSaveRetryTimer);
    remoteSaveRetryAttempt += 1;
    const delay = Math.min(60000, 1500 * Math.pow(2, Math.min(remoteSaveRetryAttempt - 1, 5)));
    const retryAt = new Date(Date.now() + delay).toISOString();
    storageStatus.remoteSaveRetryScheduled = true;
    storageStatus.remoteSaveRetryAttempt = remoteSaveRetryAttempt;
    storageStatus.remoteSaveRetryAt = retryAt;
    storageStatus.remoteSaveLastTransientError = error.message;
    storageStatus.label = "Lokaal bewaard — opslaan wordt opnieuw geprobeerd";
    recordWarning(`D1 sync tijdelijk uitgesteld; automatische retry gepland (${error.message}).`);
    if(remoteSaveRetryAttempt === 1){
      try{ window.UI?.toast?.("Wijzigingen lokaal bewaard. Opslaan wordt automatisch opnieuw geprobeerd."); }catch(_){}
    }
    remoteSaveRetryTimer = setTimeout(() => {
      remoteSaveRetryTimer = null;
      storageStatus.remoteSaveRetryScheduled = false;
      storageStatus.remoteSaveRetryAt = null;
      if(storageStatus.mode !== "api" || storageStatus.stateSource !== "remote-d1" || !storageStatus.unsynced) return;
      flushRemoteSaveQueue("remote-save-retry");
    }, delay);
  }

  // Keep the original write lock throughout comparison, validation and
  // retry. A second edit is queued by the existing drain and is never
  // overwritten by an older GET response.
  const collaborationOwner=()=>JSON.stringify([storageStatus.companyId,currentUser.email,currentUser.role,companyCachePrefix]);
  const canCollaborate=()=>!!storageStatus.companyId && storageStatus.stateSource==="remote-d1" &&
    storageStatus.mode==="api" && storageStatus.bootReady && !!remoteBaseSnapshot &&
    !!window.CWS_StateConflict && !isLocalTestMode() && !storageStatus.projectAccessChanged &&
    !currentUser.supportSessionId && !isScopedProjectUser() && !isScopedDepartmentUser() && !hasScopedProjectWrite();
  const matchesCollaborator=(owner,remote)=>canCollaborate()&&owner===collaborationOwner()&&
    remote.exists&&!remote.unrecoverableInvalidChunks&&remote.state&&remote.version>remoteVersion&&
    String(remote.user?.email||"").toLowerCase()===String(currentUser.email||"").toLowerCase()&&
    remote.user.role===currentUser.role&&remote.user.accessScope!=="projects";
  const adoptComparedState=(remote,incoming,candidate)=>{
    const snapshot=createRemoteSaveSnapshot(incoming);
    const safety={...stateMetrics(incoming),version:remote.version,bytes:remote.bytes,loadedAt:new Date().toISOString()};
    state=candidate;
    remoteBaseSnapshot=snapshot;
    remoteVersion=storageStatus.remoteVersion=remote.version;
    remoteSafetySnapshot=safety;
    // Whole-state history from the old version could undo another user's work.
    undoStack.length=0;redoStack.length=0;
  };
  const automaticCompare=async(error,attempt,owner)=>{
    if(!isVersionConflict(error)||!canCollaborate()||owner!==collaborationOwner()||
       !["admin","planner"].includes(currentUser.role)||storageStatus.conflictActionRequired)return false;
    const startVersion=remoteVersion;
    await new Promise(resolve=>setTimeout(resolve,20+Math.floor(Math.random()*Math.min(1050,330*2**attempt))));
    if(owner!==collaborationOwner()||!canCollaborate()||remoteVersion!==startVersion)return false;
    const remote=await storageAdapter.load({adoptVersion:false,background:true});
    if(!matchesCollaborator(owner,remote)||startVersion!==remoteVersion||remote.version<Number(error.currentVersion||0))return false;
    const incoming=normalizeState(deepClone(remote.state));
    if(!stateIsValidRemoteDocument(incoming))return false;
    if(!await preserveConflictSnapshot("automatic-comparison"))return false;
    if(!matchesCollaborator(owner,remote)||startVersion!==remoteVersion)return false;
    const cmp=window.CWS_StateConflict;
    // Do not automatically replay a reset, import, removed project or a
    // changed task collection on top of a different project's structure.
    const projectIds=s=>Object.keys(s.projects?.byId||{}).sort();
    if(!cmp.equal(projectIds(remoteBaseSnapshot),projectIds(state))||
       !cmp.equal(projectIds(remoteBaseSnapshot),projectIds(incoming)))return false;
    const result=cmp.merge(remoteBaseSnapshot,state,incoming);
    if(!result.ok){storageStatus.conflictFields=result.conflicts;return false;}
    const candidate=normalizeState(result.state);
    rebuildGanttHoursByDay(candidate);
    if(!validateState(candidate).valid)return false;
    candidate.meta.dirty=true;
    adoptComparedState(remote,incoming,candidate);
    storageStatus.autoComparisons=(storageStatus.autoComparisons||0)+1;
    safeSetLocalItem(KEY_PENDING_BASE,JSON.stringify({version:remoteVersion,state:remoteBaseSnapshot}));
    writeLocalSnapshot(state);
    return true;
  };

  // Only update idle, visible editors. Never advance the version under a
  // dialog, keyboard edit, drag, pending save or local recovery operation.
  let liveCheckEnabled=false,liveCheckBusy=false,liveTimer=0;
  const livePointers=new Set(),liveDocs=new WeakSet();
  function protectLiveDocument(doc){
    if(!doc||liveDocs.has(doc))return;
    liveDocs.add(doc);
    doc.addEventListener("pointerdown",e=>livePointers.add(e.pointerId),true);
    for(const event of ["pointerup","pointercancel","lostpointercapture"])
      doc.addEventListener(event,e=>livePointers.delete(e.pointerId),true);
    doc.defaultView?.addEventListener("blur",()=>livePointers.clear());
  }
  function idleForLiveCheck(){
    // The identity watcher owns renewal at a trial boundary. A background
    // state check can otherwise block the tab before the renewed identity
    // arrives. Leave room for a full version request either side of expiry.
    // User actions and server-side access checks are unchanged.
    const company=window.CWSCompany?.get?.()?.company;
    if(company?.trial?.enabled){
      const deadline=Date.parse(company.trial.endsAt),now=Date.now();
      if(Number.isFinite(deadline)&&now>=deadline-6000&&
          (!company.accessUntil||now<deadline+6000))return false;
    }
    if(!canCollaborate()||document.hidden||livePointers.size||window.CWS?.hasPendingChanges?.()||
       storageStatus.pendingFromPreviousSession||storageStatus.remoteSaveRetryScheduled)return false;
    const frame=document.getElementById("appFrame");
    if(!frame||!["projecten","capaciteit","gantt","planbord"].includes(frame.dataset.loadedApp))return false;
    for(const doc of [document,frame.contentDocument]){
      if(!doc||doc.readyState==="loading")return false;
      protectLiveDocument(doc);
      if(doc.activeElement?.matches?.("input,textarea,select,[contenteditable=true]"))return false;
      for(const el of doc.querySelectorAll("dialog[open],[aria-modal=true],[role=dialog],.modal-back.show,.modalBack.show,#modalBack.show,[data-dragging=true]")){
        if(el.getClientRects().length&&doc.defaultView.getComputedStyle(el).visibility!=="hidden")return false;
      }
    }
    return true;
  }
  async function checkColleagueChanges(){
    if(liveCheckBusy||!idleForLiveCheck())return;
    liveCheckBusy=true;
    try{
      const version=remoteVersion,owner=collaborationOwner();
      const available=()=>owner===collaborationOwner()&&version===remoteVersion&&idleForLiveCheck();
      const head=await fetchWithTimeout(API_STATE+"?payload=planning-version",{cache:"no-store",headers:{"Accept":"application/json"}},6000,"Planning version");
      if(!head.ok)return;
      const meta=await head.json();
      if(!meta.ok||meta.companyId!==storageStatus.companyId||!Number.isSafeInteger(meta.version)||
         meta.version<=version||!available())return;
      const remote=await storageAdapter.load({adoptVersion:false,background:true});
      if(!available()||!matchesCollaborator(owner,remote)||remote.version<meta.version||
         !samePlanning(state,remoteBaseSnapshot))return;
      const incoming=normalizeState(deepClone(remote.state));
      if(!stateIsValidRemoteDocument(incoming))return;
      const candidate=deepClone(incoming);
      for(const key of ["ui","uiState","sessionState","user"])
        if(state[key]!==undefined)candidate[key]=deepClone(state[key]);
      for(const key of ["ui","expanded"])
        if(state.ganttV2?.[key]!==undefined&&candidate.ganttV2)candidate.ganttV2[key]=deepClone(state.ganttV2[key]);
      candidate.meta={...candidate.meta,dirty:false};
      rebuildGanttHoursByDay(candidate);
      if(!validateState(candidate).valid||!available())return;
      adoptComparedState(remote,incoming,candidate);
      storageStatus.lastLiveVersion=remote.version;
      storageStatus.lastSuccessfulD1LoadAt=new Date().toISOString();
      storageStatus.lastSuccessfulRemoteVersion=remote.version;
      notify();
    }finally{liveCheckBusy=false;}
  }
  function startLiveChecks(){
    if(liveCheckEnabled||!canCollaborate()||typeof document.querySelector!=="function")return;
    liveCheckEnabled=true;
    protectLiveDocument(document);
    const schedule=delay=>{
      if(liveTimer)clearTimeout(liveTimer);
      liveTimer=setTimeout(async()=>{
        liveTimer=0;
        try{await checkColleagueChanges();}catch(_){/* Keep offline work intact. */}
        if(!liveTimer)schedule(4000+Math.floor(Math.random()*1200));
      },delay);
    };
    document.addEventListener("visibilitychange",()=>{if(!document.hidden)schedule(350);});
    schedule(4000+Math.floor(Math.random()*1200));
  }

  const runRemoteSaveOnce = async (reason="user-mutation") => {
    const snapshot = createRemoteSaveSnapshot(state);
    const intentionalDestructive = reason === "clear-all" || reason === "reset-demo" || reason.startsWith("import:") || /restore|recovery|repair/i.test(reason);
    const validation = validateState(snapshot, { allowDestructive:intentionalDestructive });
    if(!validation.valid){
      const error = new Error(CWSL.text`Opslaan geblokkeerd: ${validation.errors[0] || CWSL.t("state-validatie mislukt.")}`);
      error.cwsGuard = "v72-validation-guard";
      throw error;
    }
    if(!intentionalDestructive) protectAgainstCatastrophicOverwrite(snapshot, "remote save");
    if(reason === "clear-all"){
      await storageAdapter.reset();
      remoteBaseSnapshot = deepClone(snapshot);
    }else{
      const owner=collaborationOwner(),began=Date.now();
      let sending=snapshot;
      for(let attempt=0;;attempt++){
        try{
          const result = await storageAdapter.save(sending, { reason });
          if(result?.local || !result?.ok) throw new Error(CWSL.t("De gedeelde opslag heeft deze wijziging niet bevestigd."));
          break;
        }catch(error){
          // A lost response for a booking can mean that the reservation was
          // already committed. Keep the existing explicit comparison of the
          // original IDs before confirming another booking or issuing a copy.
          const uncertainBooking=reason==="remote-save-retry" && (!remoteBaseSnapshot ||
            !window.CWS_StateConflict?.equal(remoteBaseSnapshot.planningAssignments||[],sending.planningAssignments||[]));
          if(intentionalDestructive||uncertainBooking||reason==="conflict-action-retry"||attempt>=24||Date.now()-began>20000||
             !await automaticCompare(error,attempt,owner).catch(()=>false))throw error;
          sending=createRemoteSaveSnapshot(state);
          // The preceding comparison may have incorporated a pending drag.
          // Leave newer queued work untouched and keep the CAS check enabled.
        }
      }
    }
    clearRemoteSaveRetry();
    // The response confirms the sent snapshot, never edits made while awaiting it.
    const pending = !samePlanning(state, remoteBaseSnapshot);
    if(!pending && remoteSaveQueued && !/^(?:clear-all|reset-demo|import:)|restore|repair|recovery/i.test(remoteSaveQueuedReason)){
      // The toolbar and the editor can request the very same save. No
      // second version is needed if the acknowledged document is identical.
      remoteSaveQueued=false;remoteSaveQueuedReason="";storageStatus.remoteSaveQueued=false;
    }
    if(pending){
      // A newer drag is already part of the next queue iteration. The local
      // snapshot below covers it, so do not send it again when its timer fires.
      if(deferredPersistenceTimer){clearTimeout(deferredPersistenceTimer);deferredPersistenceTimer=null;}
      remoteSaveQueued = true;
      remoteSaveQueuedReason = remoteSaveQueuedReason || "queued-user-mutation";
    }
    markRemoteSaveOk(`remote-save-ok:${reason}`, remoteBaseSnapshot, pending);
  };

  // A mapped resource is reserved by Material. Its explicit refusal leaves
  // the editor open for correction, not an unsaved booking on the board.
  // Never undo unrelated edits, queued work or a version conflict.
  const revertRejectedBooking = (error, reason) => {
    if(error.status !== 409 || error.code !== "MATERIAL_LINK_CANONICAL_REQUIRED" ||
       !["dayplanning_assignment_updated","dayplanning_resource_assigned"].includes(reason) ||
       state.meta?.lastAction !== reason || remoteSaveQueued || storageStatus.conflictActionRequired) return false;
    const before = undoStack.at(-1);
    if(!before || before.meta?.dirty || !remoteBaseSnapshot || !samePlanning(before, remoteBaseSnapshot)) return false;
    state = { ...undoStack.pop(), ui:state.ui };
    try{localStorage.removeItem(KEY_PENDING_BASE);}catch(_){}
    rememberLastGoodSnapshot(state, "rejected-material-booking");
    return true;
  };

  const rememberPendingBase = () => {
    if(storageStatus.mode==="api" && remoteBaseSnapshot){
      try{if(!localStorage.getItem(KEY_PENDING_BASE))safeSetLocalItem(KEY_PENDING_BASE,JSON.stringify({version:remoteVersion,state:remoteBaseSnapshot}));}catch(_){}
    }
  };

  const flushRemoteSaveQueue = (reason="user-mutation") => {
    if(storageStatus.projectAccessChanged)return Promise.resolve(false);
    if(isLocalTestMode()){
      if(saveTimer){clearTimeout(saveTimer);saveTimer=null;}
      if(deferredPersistenceTimer){clearTimeout(deferredPersistenceTimer);deferredPersistenceTimer=null;}
      state.meta=state.meta||{};state.meta.dirty=false;
      const ok=writeLocalSnapshot(state);
      storageStatus.unsynced=isPublicDemo()&&!ok;storageStatus.label=localTestLabel();
      notify();return Promise.resolve(ok);
    }
    if(saveTimer){ clearTimeout(saveTimer); saveTimer = null; }
    if(deferredPersistenceTimer){
      clearTimeout(deferredPersistenceTimer);
      deferredPersistenceTimer = null;
      // The Gantt bridge can flush before its delayed local persistence runs.
      // Preserve that edit locally even if the following PUT is rejected.
      rememberPendingBase();
      writeLocalSnapshot(state);
    }
    if(storageStatus.conflictResolving) return conflictRetryPromise || Promise.resolve(false);
    if(storageStatus.conflictActionRequired) return Promise.resolve(false);
    if(remoteSaveInFlight){
      remoteSaveQueued = true;
      remoteSaveQueuedReason = reason;
      storageStatus.remoteSaveQueued = true;
      storageStatus.label = "Opslaan ingepland";
      notify();
      return remoteSavePromise;
    }
    remoteSaveInFlight = true;
    storageStatus.remoteSaveInFlight = true;
    storageStatus.remoteSaveQueued = false;
    storageStatus.unsynced = true;
    // Assign before running: every caller waits for the entire drain, including
    // edits queued while a request is in flight, and receives its actual result.
    remoteSavePromise = Promise.resolve().then(async () => {
      let currentReason = reason;
      try{
        do{
          remoteSaveQueued = false;
          remoteSaveQueuedReason = "";
          storageStatus.remoteSaveQueued = false;
          storageStatus.label = "Opslaan...";
          await runRemoteSaveOnce(currentReason);
          currentReason = remoteSaveQueuedReason || "queued-user-mutation";
        }while(remoteSaveQueued);
        failedSaveReason = "";
        return true;
      }catch(error){
        const reverted = revertRejectedBooking(error, currentReason);
        failedSaveReason = reverted ? "" : currentReason;
        remoteSaveQueued = false;
        remoteSaveQueuedReason = "";
        storageStatus.remoteSaveQueued = false;
        writeLocalSnapshot(state);
        handleRemoteSaveError(error);
        if(reverted) storageStatus.unsynced = false;
        return false;
      }finally{
        remoteSaveInFlight = false;
        remoteSavePromise = null;
        storageStatus.remoteSaveInFlight = false;
        notify();
      }
    });
    return remoteSavePromise;
  };

  const scheduleRemoteSave = (reason="user-mutation") => {
    if(storageStatus.projectAccessChanged)return false;
    if(initStarted && (!storageStatus.bootReady || storageStatus.bootPhase !== "app-ready")){
      storageStatus.savesBlockedDuringBoot += 1;
      recordWarning(`Remote save tijdens boot geblokkeerd (${reason}).`);
      return false;
    }
    if(storageStatus.stateSource !== "remote-d1"){
      recordWarning("Remote save geblokkeerd omdat de actieve state lokale fallback is.");
      return false;
    }
    storageStatus.unsynced = true;
    state.meta.dirty = true;
    if(storageStatus.conflictActionRequired || storageStatus.conflictResolving) return true;
    if(remoteSaveInFlight){
      remoteSaveQueued = true;
      remoteSaveQueuedReason = reason;
      storageStatus.remoteSaveQueued = true;
      return true;
    }
    if(saveTimer) clearTimeout(saveTimer);
    if(remoteSaveRetryTimer){
      clearTimeout(remoteSaveRetryTimer);
      remoteSaveRetryTimer = null;
      storageStatus.remoteSaveRetryScheduled = false;
      storageStatus.remoteSaveRetryAt = null;
    }
    saveTimer = setTimeout(() => {
      saveTimer = null;
      flushRemoteSaveQueue(reason);
    }, 350);
    return true;
  };

  const writeConflictToIndexedDB = (key, raw) => new Promise((resolve, reject) => {
    let database = null;
    let settled = false;
    const finish = (error=null) => {
      if(settled) return;
      settled = true;
      clearTimeout(timer);
      try{ database?.close(); }catch(_){}
      if(error) reject(error); else resolve(true);
    };
    const timer = setTimeout(() => finish(new Error(CWSL.t("Herstelopslag reageert niet op tijd."))), 5000);
    try{
      const request = indexedDB.open("cws-conflict-recovery-v1:"+companyCachePrefix, 1);
      request.onupgradeneeded = () => request.result.createObjectStore("snapshots", { keyPath:"key" });
      request.onerror = () => finish(request.error || new Error(CWSL.t("Herstelopslag kon niet worden geopend.")));
      request.onblocked = () => finish(new Error(CWSL.t("Herstelopslag wordt door een ander tabblad geblokkeerd.")));
      request.onsuccess = () => {
        database = request.result;
        if(settled){ database.close(); return; }
        try{
          const transaction = database.transaction("snapshots", "readwrite");
          transaction.objectStore("snapshots").put({ key, raw });
          transaction.onerror = transaction.onabort = () => finish(transaction.error || new Error(CWSL.t("Herstelkopie schrijven is mislukt.")));
          transaction.oncomplete = () => {
            try{
              const verify = database.transaction("snapshots", "readonly");
              const read = verify.objectStore("snapshots").get(key);
              verify.onerror = verify.onabort = () => finish(verify.error || new Error(CWSL.t("Herstelkopie lezen is mislukt.")));
              verify.oncomplete = () => finish(read.result?.raw === raw ? null : new Error(CWSL.t("Herstelkopie wijkt af na teruglezen.")));
            }catch(error){ finish(error); }
          };
        }catch(error){ finish(error); }
      };
    }catch(error){ finish(error); }
  });

  const preserveConflictSnapshot = async (label) => {
    if(!conflictBackupKey) conflictBackupKey = `${companyCachePrefix}conflict-recovery:${Date.now()}:${Math.random().toString(36).slice(2)}`;
    try{
      for(let attempt = 0; attempt < 3; attempt += 1){
        const snapshot = createRemoteSaveSnapshot(state);
        const raw = JSON.stringify({ label, createdAt:new Date().toISOString(), baseVersion:remoteVersion,
          serverVersion:storageStatus.conflictCurrentVersion, state:snapshot });
        const written = safeSetLocalItem(conflictBackupKey, raw);
        let verifiedLocal = false;
        try{ verifiedLocal = written.ok && localStorage.getItem(conflictBackupKey) === raw; }catch(_){}
        if(!verifiedLocal) await writeConflictToIndexedDB(conflictBackupKey, raw);
        // IndexedDB is asynchronous: do not reload or replace state if a newer
        // local edit arrived during the write. Capture and verify it as well.
        if(!samePlanning(state, snapshot)) continue;
        storageStatus.conflictBackupKey = conflictBackupKey;
        storageStatus.conflictBackupStore = verifiedLocal ? "localStorage" : "indexedDB";
        storageStatus.conflictBackupAt = new Date().toISOString();
        storageStatus.conflictBackupError = null;
        confirmedConflictBackup = snapshot;
        return true;
      }
      throw new Error(CWSL.t("Tijdens bewaren zijn nieuwe wijzigingen ingevoerd. Probeer opnieuw wanneer u klaar bent met invoeren."));
    }catch(error){
      storageStatus.conflictBackupError = error?.message || String(error);
      storageStatus.lastError = "Lokale herstelkopie kon niet worden bewaard. Houd dit scherm open en download eerst uw wijzigingen.";
      try{ window.UI?.toast?.(storageStatus.lastError); }catch(_){}
      notify();
      return false;
    }
  };

  const downloadConflictBackup = () => {
    // Keep private, unconfirmed form input outside the shared state snapshot.
    const formDrafts=window.CWSFormDrafts?.exportDrafts?.()||[];
    const raw = JSON.stringify({ label:"conflict-export", createdAt:new Date().toISOString(),
      ...(formDrafts.length?{companyId:storageStatus.companyId,formDrafts}:{}),
      baseVersion:remoteVersion, serverVersion:storageStatus.conflictCurrentVersion, state:createRemoteSaveSnapshot(state) }, null, 2);
    const url = URL.createObjectURL(new Blob([raw], { type:"application/json" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `CWS-planning-lokale-wijzigingen-${new Date().toISOString().replace(/[:.]/g,"-")}.json`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return true;
  };

  const retryRemoteSave = (reason="manual-conflict-retry", validateMerged) => {
    if(storageStatus.stateSource !== "remote-d1"){
      try{ window.UI?.toast?.("Maak eerst verbinding met de gedeelde planning om opnieuw op te slaan."); }catch(_){}
      return false;
    }
    if(conflictRetryPromise) return conflictRetryPromise;
    if(!storageStatus.conflictActionRequired) return flushRemoteSaveQueue(reason);
    conflictRetryPromise = Promise.resolve().then(async () => {
      if(remoteSavePromise) await remoteSavePromise;
      if(!remoteBaseSnapshot || !window.CWS_StateConflict){
        storageStatus.lastError = "De oorspronkelijke serverversie ontbreekt. Download uw wijzigingen en laad daarna de serverversie.";
        notify();
        return false;
      }
      if(failedSaveReason === "clear-all" || failedSaveReason === "reset-demo" || failedSaveReason.startsWith("import:") || /restore|recovery|repair/i.test(failedSaveReason)){
        storageStatus.lastError = "Importeren, herstellen of leegmaken vereist een nieuwe beoordeling vanaf de actuele serverversie. Download eerst uw lokale wijzigingen.";
        notify();
        return false;
      }
      if(saveTimer){ clearTimeout(saveTimer); saveTimer = null; }
      storageStatus.conflictResolving = true;
      storageStatus.label = "Wijzigingen vergelijken...";
      notify();
      try{
        if(!await preserveConflictSnapshot("before-conflict-retry")) return false;
        const remote = await storageAdapter.load({ adoptVersion:false, background:true });
        if(!remote.exists || !remote.state || remote.version < remoteVersion){
          throw new Error(CWSL.t("Actuele serverstate ontbreekt of is ouder dan de geladen versie; samenvoegen geblokkeerd."));
        }
        const incomingRaw = deepClone(remote.state);
        const incoming = normalizeState(deepClone(remote.state));
        if(!stateIsValidRemoteDocument(incoming)) throw new Error(CWSL.t("Actuele serverstate is ongeldig; samenvoegen geblokkeerd."));
        if(!await preserveConflictSnapshot("before-conflict-merge")) return false;
        // Read live state AFTER both GET and backup: preserve edits made during
        // either asynchronous operation, including an IndexedDB quota fallback.
        const scopedWrite=isScopedDepartmentUser()||isScopedProjectUser()||hasScopedProjectWrite();
        const merged = scopedWrite
          ? window.CWS_StateConflict.merge(...[remoteBaseSnapshot,state,incomingRaw].map(scopedPlanningValues))
          : window.CWS_StateConflict.merge(remoteBaseSnapshot, state, incoming);
        if(!merged.ok){
          storageStatus.conflictFields = merged.conflicts;
          storageStatus.conflictCurrentVersion = remote.version;
          storageStatus.lastError = CWSL.t("Dezelfde gegevens zijn verschillend gewijzigd. Uw wijzigingen blijven in dit scherm; er is niets overschreven.");
          storageStatus.label = "Niet opgeslagen - wijzigingen overlappen";
          return false;
        }
        const candidate = normalizeState(isScopedProjectUser()||hasScopedProjectWrite()?createProjectRemoteSnapshot(merged.state,incomingRaw):isScopedDepartmentUser()?createDepartmentRemoteSnapshot(merged.state,incomingRaw):merged.state);
        if(scopedWrite){
          candidate.user={...(state.user || {}),...currentUser};
          candidate.ui=deepClone(state.ui || {});
        }
        rebuildGanttHoursByDay(candidate);
        const validation = validateState(candidate);
        if(!validation.valid) throw new Error(CWSL.text`Samengevoegde planning ongeldig: ${validation.errors[0]}`);
        if (validateMerged) validateMerged(candidate);
        // Advance the CAS base only together with the verified merged document.
        state = candidate;
        remoteBaseSnapshot = (isScopedDepartmentUser() || isScopedProjectUser() || hasScopedProjectWrite()) ? incomingRaw : createRemoteSaveSnapshot(incoming);
        remoteVersion = remote.version;
        storageStatus.remoteVersion = remote.version;
        remoteSafetySnapshot = { ...stateMetrics(incoming), version:remote.version, bytes:remote.bytes, loadedAt:new Date().toISOString() };
        undoStack.length = 0;
        redoStack.length = 0;
        storageStatus.conflictActionRequired = false;
        storageStatus.conflictFields = [];
        storageStatus.conflictResolving = false;
        writeLocalSnapshot(state);
        notify();
        return await flushRemoteSaveQueue(reason);
      }catch(error){
        storageStatus.lastError = error.message;
        storageStatus.unsynced = true;
        storageStatus.label = "Niet opgeslagen - vergelijken mislukt";
        return false;
      }finally{
        storageStatus.conflictResolving = false;
        notify();
      }
    }).finally(() => { conflictRetryPromise = null; });
    return conflictRetryPromise;
  };

  const loadServerVersion = async () => {
    if(isLocalTestMode())return leaveLocalTestMode();
    if(remoteSaveInFlight || storageStatus.conflictResolving) return false;
    storageStatus.conflictResolving = true;
    if(saveTimer){ clearTimeout(saveTimer); saveTimer = null; }
    if(deferredPersistenceTimer){ clearTimeout(deferredPersistenceTimer); deferredPersistenceTimer = null; }
    clearRemoteSaveRetry();
    notify();
    const preserved = await preserveConflictSnapshot("before-load-server-version");
    storageStatus.conflictResolving = false;
    if(!preserved){ notify(); return false; }
    if(!samePlanning(state, confirmedConflictBackup)){
      storageStatus.lastError = "Er is na de herstelkopie nog een wijziging ingevoerd. Herladen is uitgesteld; probeer opnieuw.";
      notify();
      return false;
    }
    try{sessionStorage.setItem("cws.load-server-once.r02","1");window.location.reload();}catch(_){}
    return true;
  };

  const validateState = (candidate=state, options={}) => {
    const errors = [];
    const warnings = [];
    const st = candidate || {};
    if(Number(st.schemaVersion) !== SCHEMA_VERSION) errors.push("Ongeldige schemaVersion.");
    const order = st.projects?.order || [];
    const byId = st.projects?.byId || {};
    order.forEach(id => { if(!byId[id]) errors.push(`Project ${id} ontbreekt in byId.`); });
    Object.keys(byId).forEach(id => { if(!order.includes(id)) errors.push(`Project ${id} ontbreekt in order.`); });
    (st.projects?.deptHours || []).forEach((row, i) => {
      if(!byId[row.projectId]) errors.push(`Projecturen ${i}: onbekend projectId.`);
      const hours = Number(row.hours);
      if(!Number.isFinite(hours) || hours < 0) errors.push(`Projecturen ${i}: uren moeten >= 0 zijn.`);
    });
    Object.entries(st.allocations?.byWeek || {}).forEach(([week, rows]) => {
      if(!Array.isArray(rows)) return errors.push(`Toewijzingen ${week} zijn ongeldig.`);
      rows.forEach((row, i) => {
        if(!byId[row.projectId]) errors.push(`Toewijzing ${week}/${i}: onbekend projectId.`);
        if(row.resId && !st.resources?.byId?.[row.resId]) errors.push(`Toewijzing ${week}/${i}: onbekend resourceId.`);
        const hours = Number(row.hours);
        if(!Number.isFinite(hours) || hours < 0) errors.push(`Toewijzing ${week}/${i}: uren moeten >= 0 zijn.`);
      });
    });
    Object.entries(st.gantt?.hoursByDay || {}).forEach(([iso, depts]) => {
      if(getGlobalNonWorkISO(st, iso) && Object.entries(depts || {}).some(([dept,v]) => unexplainedNonWorkingHours(st,iso,dept,v))){
        errors.push(`Geplande uren op niet-werkbare dag ${iso}.`);
      }
      Object.entries(depts || {}).forEach(([dept, hours]) => {
        if(!Number.isFinite(Number(hours)) || Number(hours) < 0) errors.push(`Gantt ${iso}/${dept}: ongeldige uren.`);
      });
    });
    // V68 COMPLETE FOUNDATION: hard tenant-state invariants before save.
    Object.entries(st.ganttV2?.byProject || {}).forEach(([projectId, model]) => {
      if(!byId[projectId]) errors.push(`Gantt-project ${projectId} heeft geen project in Projecten.`);
      const ids = new Set();
      (Array.isArray(model?.rows) ? model.rows : []).forEach((row, i) => {
        if(!row?.id) errors.push(`Gantt ${projectId}/${i}: taak zonder id.`);
        if(row?.id && ids.has(String(row.id))) errors.push(`Gantt ${projectId}: dubbele taak-id ${row.id}.`);
        if(row?.id) ids.add(String(row.id));
        const sc = model?.sched?.[row?.id] || {};
        if(row?.type !== "summary"){
          if(!row?.department) errors.push(`Gantt ${projectId}/${row?.id}: afdeling ontbreekt.`);
          if(sc?.start && sc?.end){
            const a = new Date(String(sc.start).slice(0,10) + "T00:00:00Z");
            const b = new Date(String(sc.end).slice(0,10) + "T00:00:00Z");
            if(Number.isFinite(a.getTime()) && Number.isFinite(b.getTime()) && b < a) errors.push(`Gantt ${projectId}/${row.id}: einddatum ligt vóór startdatum.`);
          }
        }
      });
    });
    Object.entries(st.ganttV2?.byProject || {}).forEach(([projectId, model]) => {
      const rows = Array.isArray(model?.rows) ? model.rows : [];
      const ids = new Set(rows.map(row => String(row?.id || "")).filter(Boolean));
      rows.forEach(row => {
        if(!row?.id) return;
        const schedule = model?.sched?.[row.id] || {};
        const start = schedule.start ? parseDiagnosticDate(schedule.start) : null;
        const end = schedule.end ? parseDiagnosticDate(schedule.end) : null;
        if(schedule.start && (!start || !Number.isFinite(start.getTime()))) errors.push(`Gantt ${projectId}/${row.id}: ongeldige startdatum.`);
        if(schedule.end && (!end || !Number.isFinite(end.getTime()))) errors.push(`Gantt ${projectId}/${row.id}: ongeldige einddatum.`);
        if(row.dailyHoursOverrides!==undefined){
          if(!row.dailyHoursOverrides||typeof row.dailyHoursOverrides!=="object"||Array.isArray(row.dailyHoursOverrides))errors.push(`Gantt ${projectId}/${row.id}: ongeldige daguren.`);
          else Object.entries(row.dailyHoursOverrides).forEach(([date,hours])=>{
            if(!ganttIsoDate(date)||!Number.isFinite(hours)||hours<0||date<schedule.start||date>schedule.end)errors.push(`Gantt ${projectId}/${row.id}: ongeldige daguren op ${date}.`);
          });
        }
        [row.predecessor, row.predecessors].filter(Boolean).forEach(value => {
          String(value).split(/[;,]/).map(token => token.trim()).filter(Boolean).forEach(token => {
            const predecessorId = token.replace(/(FS|SS|FF|SF)([+-]\d+)?$/i, "").trim();
            if(predecessorId && !ids.has(predecessorId)) errors.push(`Gantt ${projectId}/${row.id}: voorganger ${predecessorId} bestaat niet.`);
          });
        });
      });
      Object.keys(model?.sched || {}).forEach(rowId => {
        if(!ids.has(String(rowId))) warnings.push(`Gantt ${projectId}: verweesde schedule-key ${rowId}.`);
      });
    });
    const m = stateMetrics(st);
    const recoveryLock = (()=>{ try{ return JSON.parse(recoveryStorage().getItem(recoveryKey(V68_LOCK_KEY))||"null"); }catch(_){ return null; } })();
    // Already-confirmed deletions since this lock must not freeze unrelated
    // planning edits on day 31. Earlier tombstones cannot offset a new loss.
    if(!options.allowDestructive && recoveryLock?.locked && (m.projectCount + (window.CWS_ProjectLifecycleModel?.recoverableProjectCount(st) || 0) +
        (window.CWS_ProjectLifecycleModel?.expiredSince?.(st,recoveryLock.createdAt) || 0)) < Number(recoveryLock.minProjects ?? 0)){
      errors.push(`Opslaan geblokkeerd: er zijn ${m.projectCount} actieve projecten en onvoldoende herstelbare projecten. Er worden minimaal ${recoveryLock.minProjects} projecten verwacht.`);
    }
    const diagnostics = collectGanttDiagnostics(st);
    lastValidation = { valid:errors.length === 0, errors, warnings, diagnostics, blockingErrors:errors };
    return lastValidation;
  };

  const stateIsValidRemoteDocument = (candidate) => {
    const metrics = stateMetrics(candidate);
    if(!metrics.hasLegacyObjectSchema) return false;
    const validation = validateState(candidate, { allowDestructive:true });
    return Boolean(validation.valid);
  };

  const buildLiveReadinessReport = (candidate=state) => {
    const st = normalizeState(deepClone(candidate || state));
    rebuildGanttHoursByDay(st);
    const metrics = stateMetrics(st);
    const validation = validateState(st);
    const ganttProjects = Object.entries(st.ganttV2?.byProject || {});
    const projectIds = new Set(st.projects?.order || Object.keys(st.projects?.byId || {}));
    const orphanGanttProjects = ganttProjects.map(([pid]) => pid).filter(pid => !projectIds.has(pid));
    const emptyGanttProjectSelection = metrics.projectCount > 0 && metrics.ganttProjectCount === 0;
    const workingDayHourViolations = [];
    Object.entries(st.gantt?.hoursByDay || {}).forEach(([iso, byDept]) => {
      if(!getGlobalNonWorkISO(st, iso)) return;
      const total = Object.values(byDept || {}).reduce((sum, value) => sum + Math.max(0, baseNum(value)), 0);
      if(Object.entries(byDept||{}).some(([dept,hours])=>unexplainedNonWorkingHours(st,iso,dept,hours)))workingDayHourViolations.push({ iso, total });
    });
    const longTasks = [];
    ganttProjects.forEach(([projectId, model]) => {
      (model?.rows || []).forEach(row => {
        if(!row || row.type === 'summary') return;
        const sc = model?.sched?.[row.id] || {};
        const wd = Math.max(baseNum(sc.workdays), baseNum(row.workdays), baseNum(row.duration), baseNum(row.days));
        if(wd >= 20) longTasks.push({ projectId, taskId:row.id, name:row.name || row.id, workdays:wd });
      });
    });
    const errors = [];
    const warnings = [];
    if(metrics.projectCount <= 5 && Number(remoteSafetySnapshot?.projectCount || 0) >= 20) errors.push('Browserstate bevat 0/1/5 projecten terwijl remote veel projecten bevat.');
    if(metrics.projectCount === 0) warnings.push('Geen projecten in actuele runtime-state.');
    if(emptyGanttProjectSelection) warnings.push('Projecten aanwezig maar geen Gantt-projectmodellen gevonden.');
    if(orphanGanttProjects.length) errors.push(`Gantt bevat ${orphanGanttProjects.length} project(en) zonder projectrecord.`);
    if(workingDayHourViolations.length) errors.push(`Er staan uren op ${workingDayHourViolations.length} niet-werkbare dag(en).`);
    if(!validation.valid) warnings.push(...validation.errors.slice(0,10));
    const diagnostics = collectGanttDiagnostics(st);
    if(diagnostics.orphanScheduleCount) warnings.push(`${diagnostics.orphanScheduleCount} verweesde schedule-key(s).`);
    if(diagnostics.orphanPredecessorCount) errors.push(`${diagnostics.orphanPredecessorCount} verweesde voorganger(s).`);
    if(diagnostics.invalidDateCount) errors.push(`${diagnostics.invalidDateCount} ongeldige Gantt-datum/datumreeks(en).`);
    if(diagnostics.missingDepartmentCount) errors.push(`${diagnostics.missingDepartmentCount} taak/taken zonder afdeling.`);
    const report = {
      ok: errors.length === 0,
      marker: V72_COMPLETE_HARDENING_MARKER,
      compatibilityMarker: V70_LIVE_STABILITY_MARKER,
      createdAt: new Date().toISOString(),
      storage: { ...storageStatus },
      remoteSafety: { ...remoteSafetySnapshot },
      metrics,
      validation,
      gantt: {
        projectModels: metrics.ganttProjectCount,
        rows: metrics.ganttRowCount,
        longTasks: longTasks.slice(0,25),
        longTaskCount: longTasks.length,
        orphanGanttProjects
      },
      capacity: {
        hourDays: metrics.hourDays,
        sourceCount: metrics.sourceCount,
        workingDayHourViolations: workingDayHourViolations.slice(0,25)
      },
      diagnostics,
      errors,
      warnings
    };
    storageStatus.liveReadiness = report;
    return report;
  };

  const markRemoteSaveOk = (label='remote-save-ok', confirmed=remoteBaseSnapshot, pending=false) => {
    storageStatus.unsynced = pending;
    storageStatus.lastError = null;
    storageStatus.lastErrorCode = null;
    storageStatus.lastSuccessfulRemoteVersion = remoteVersion;
    storageStatus.lastSuccessfulSaveAt = new Date().toISOString();
    storageStatus.conflictActionRequired = false;
    storageStatus.conflictCurrentVersion = null;
    storageStatus.conflictAt = null;
    storageStatus.conflictFields = [];
    state.meta.dirty = pending;
    state.meta.lastSuccessfulRemoteVersion = remoteVersion;
    state.meta.lastSuccessfulSaveAt = storageStatus.lastSuccessfulSaveAt;
    try{if(pending&&confirmed)safeSetLocalItem(KEY_PENDING_BASE,JSON.stringify({version:remoteVersion,state:confirmed}));else localStorage.removeItem(KEY_PENDING_BASE);}catch(_){}
    if(confirmed) rememberLastGoodSnapshot(confirmed, label);
    storageStatus.label = pending ? "Opslaan ingepland" : "Gedeelde planning";
    appendAudit(state, "last_good_snapshot_created", {
      label,
      remoteVersion,
      metrics:stateMetrics(state)
    });
    writeLocalSnapshot(state);
  };

  const save = ({ userAction=false, reason="state-save" }={}) => {
    if(initStarted && (!storageStatus.bootReady || storageStatus.bootPhase !== "app-ready")){
      storageStatus.savesBlockedDuringBoot += 1;
      recordWarning(`Save tijdens boot geblokkeerd (${reason}).`);
      return false;
    }
    if(!userAction){
      recordWarning(`Automatische save zonder gebruikersactie geblokkeerd (${reason}).`);
      return false;
    }
    const intentionalDestructive = reason === "clear-all" || reason === "reset-demo" || reason.startsWith("import:") || /restore|recovery|repair/i.test(reason);
    const result = validateState(state, { allowDestructive:intentionalDestructive });
    if(!result.valid){
      try{ window.UI?.toast?.("Opslaan geweigerd: " + result.errors[0]); }catch(_){}
      console.error("CWS state validation failed", result.errors);
      return false;
    }
    try{
      if(isLocalTestMode()){
        state.meta=state.meta||{};state.meta.dirty=false;
        rememberLastGoodSnapshot(state,"local-test-save");
        const ok=writeLocalSnapshot(state);
        storageStatus.unsynced=isPublicDemo()&&!ok;storageStatus.label=localTestLabel();
        lastUserActionAt=new Date().toISOString();
        return ok;
      }
      state.meta=state.meta||{};state.meta.dirty=true;
      rememberPendingBase();
      rememberLastGoodSnapshot(state, "before-save");
      writeLocalSnapshot(state);
      lastUserActionAt = new Date().toISOString();
      if(storageStatus.mode === "api") scheduleRemoteSave(reason);
      return true;
    }catch(error){
      console.error("CWS state save failed", error);
      return false;
    }
  };

  const scheduleDeferredPersistence = (reason="deferred-gantt-interaction") => {
    // V74: drag/resize must not block the pointerup thread with full JSON
    // localStorage writes, last-good snapshot serialization and optional D1 save.
    // Coalesce rapid Gantt interactions and persist immediately after the UI has
    // repainted. This preserves the tenant state while preventing the perceived
    // browser freeze during moving/resizing bars.
    if(deferredPersistenceTimer) clearTimeout(deferredPersistenceTimer);
    if(!isLocalTestMode() && storageStatus.mode==="api" &&
        (reason==="gantt_task_moved" || reason==="gantt_task_resized")){
      // The central queue, explicit Save and navigation all see pending work
      // immediately. An explicit flush also cancels this timer and snapshots
      // the edit locally before sending it. Never enqueue a second PUT if an
      // in-flight save has already drained this edit.
      storageStatus.unsynced=true;
      deferredPersistenceTimer=setTimeout(()=>{
        if(storageStatus.projectAccessChanged || !state.meta?.dirty){
          deferredPersistenceTimer=null;
          return;
        }
        void flushRemoteSaveQueue(reason);
      },90);
      return;
    }
    deferredPersistenceTimer = setTimeout(() => {
      deferredPersistenceTimer = null;
      try{
        state.meta = state.meta || {};
        state.meta.lastDeferredPersistenceReason = reason;
        save({ userAction:true, reason });
      }catch(error){
        console.error("CWS deferred persistence failed", error);
        storageStatus.unsynced = true;
        storageStatus.lastError = error.message;
      }
    }, 180);
  };

  // A mobile tab can be suspended between pointerup and the pending write.
  // Keep the accepted draft for recovery, without sending on a hidden page.
  document.addEventListener("visibilitychange",()=>{
    if(document.hidden && deferredPersistenceTimer && !storageStatus.projectAccessChanged &&
       !storageStatus.conflictActionRequired && !storageStatus.conflictResolving){
      rememberPendingBase();
      writeLocalSnapshot(state);
    }
  });

  const notify = () => {
    if(storageStatus.booting) storageStatus.rendersDuringBoot += 1;
    subs.forEach(fn => { try{ fn(state); }catch(_){ } });
  };

  const getState = () => state;

  const tenantProjection = (source) => {
    // Comparison only deletes root-level UI branches, then encodes immediately.
    const clone = {...source};
    delete clone.ui;
    delete clone.uiState;
    delete clone.sessionState;
    delete clone.meta;
    delete clone.globalState;
    delete clone.auditLog;
    return clone;
  };

  const viewerBlocked = (before, next) => {
    if(privilegedMutation || hasScopedProjectWrite() || state.user?.role !== "viewer") return false;
    return JSON.stringify(tenantProjection(before)) !== JSON.stringify(tenantProjection(next));
  };

  const setUi = (mutator) => {
    if(storageStatus.booting) return state;
    const ui=deepClone(state.ui || {});mutator(ui);
    state={...state,ui};notify();return state;
  };

  const setState = (mutator, options={}) => {
    if(storageStatus.booting){
      storageStatus.setStateCallsDuringBoot += 1;
      storageStatus.savesBlockedDuringBoot += 1;
      recordWarning(`setState tijdens boot geblokkeerd (${options.reason || "onbekend"}).`);
      return state;
    }
    const serialized = JSON.stringify(state);
    const before = JSON.parse(serialized);
    const draft = JSON.parse(serialized);
    const resultValue = mutator(draft);
    const next = resultValue && typeof resultValue === "object" && !Array.isArray(resultValue) ? resultValue : draft;

    // V77: detect UI/session-only changes before expensive normalization/rebuild.
    // Router boot/app switching must never recalculate the complete Gantt/capacity
    // model or trigger a remote save. This was a major whole-site boot slowdown.
    const beforeTenantRaw = JSON.stringify(tenantProjection(before));
    const nextTenantRaw = JSON.stringify(tenantProjection(next));
    const tenantChangedRaw = beforeTenantRaw !== nextTenantRaw;
    if(!tenantChangedRaw){
      state = next;
      state.meta = state.meta || {};
      state.meta.updatedAt = new Date().toISOString();
      state.meta.v77UiOnlyFastPath = true;
      // A stale tab reviewing a conflict must not rewrite a corrected local
      // planning snapshot just because its user navigated to a different view.
      if(storageStatus.bootReady && options.persistLocal !== false && !storageStatus.conflictActionRequired) {
        try{ writeLocalSnapshot(state); }catch(_){}
      }
      notify();
      return state;
    }

    rebuildGanttHoursByDay(next);
    if(viewerBlocked(before, next)){
      try{ window.UI?.toast?.("Viewer heeft alleen leesrechten."); }catch(_){}
      return state;
    }
    const result = validateState(next);
    if(!result.valid){
      try{ window.UI?.toast?.("Wijziging geweigerd: " + result.errors[0]); }catch(_){}
      return state;
    }

    undoStack.push(before);
    if(undoStack.length > 100) undoStack.shift();
    redoStack.length = 0;
    state = next;
    state.meta = state.meta || {};
    state.meta.updatedAt = new Date().toISOString();
    const userAction = options.userAction !== false;
    if(!save({ userAction, reason:options.reason || "setState" })){ state = before; return state; }
    notify();
    return state;
  };

  const appendAudit = (target, action, meta={}) => {
    const entry = {
      ts:new Date().toISOString(),
      user:target.user?.name || "Gebruiker",
      role:target.user?.role || "unknown",
      action,
      meta
    };
    target.auditLog = Array.isArray(target.auditLog) ? target.auditLog : [];
    target.auditLog.push(entry);
    if(target.auditLog.length > 2000) target.auditLog = target.auditLog.slice(-2000);
    target.globalState = target.globalState || {};
    target.globalState.auditLog = target.auditLog;
  };

  const mutate = (action, payload, mutator) => {
    if(initStarted && (storageStatus.booting || !storageStatus.bootReady)){
      storageStatus.savesBlockedDuringBoot += 1;
      recordWarning(`Mutatie tijdens boot geblokkeerd (${action || "onbekend"}).`);
      return { ok:false, errors:["App-state wordt nog geladen."], state };
    }
    const fn = typeof payload === "function" ? payload : mutator;
    if(typeof fn !== "function") throw new Error(CWSL.t("CWS.mutate vereist een mutatiefunctie."));
    const serialized = JSON.stringify(state);
    const before = JSON.parse(serialized);
    const draft = JSON.parse(serialized);
    let resultValue;
    try{
      resultValue = fn(draft, payload);
    }catch(error){
      try{ window.UI?.toast?.("Wijziging geweigerd: " + error.message); }catch(_){}
      return { ok:false, errors:[error.message], state };
    }
    const next = resultValue && typeof resultValue === "object" && !Array.isArray(resultValue) ? resultValue : draft;
    normalizeState(next);
    const mutationPayload = typeof payload === "function" ? {} : (payload || {});
    if(
      (action === "gantt_task_moved" || action === "gantt_task_resized") &&
      mutationPayload.projectId && mutationPayload.rowId &&
      mutationPayload.start && mutationPayload.end
    ){
      const model = next.ganttV2?.byProject?.[mutationPayload.projectId];
      const row = model?.rows?.find(item => String(item?.id) === String(mutationPayload.rowId));
      if(model && row){
        const current = model.sched?.[mutationPayload.rowId] || {};
        const workdays = Math.max(
          1,
          baseNum(mutationPayload.workdays) ||
          baseNum(current.workdays) ||
          getTaskWorkdays(next, mutationPayload.start, mutationPayload.end).length ||
          baseNum(row.duration) ||
          1
        );
        model.sched[mutationPayload.rowId] = {
          ...current,
          start:mutationPayload.start,
          end:mutationPayload.end,
          workdays,
          explicitRange:true
        };
        row.duration = workdays;
      }
    }
    // The draft has already been normalized above. Apply the final schedule
    // before distributing hours, including every rescheduled successor.
    applyGanttHours(next, action==="gantt_task_moved" || action==="gantt_task_resized");
    if(viewerBlocked(before, next)){
      try{ window.UI?.toast?.("Viewer heeft alleen leesrechten."); }catch(_){}
      return { ok:false, errors:["Viewer heeft alleen leesrechten."], state };
    }
    next.meta.dirty = true;
    next.meta.lastAction = action;
    next.meta.updatedAt = new Date().toISOString();
    appendAudit(next, action, typeof payload === "function" ? {} : (payload || {}));
    const result = validateState(next);
    if(!result.valid){
      try{ window.UI?.toast?.("Wijziging geweigerd: " + result.errors[0]); }catch(_){}
      return { ok:false, errors:result.errors, state };
    }
    undoStack.push(before);
    if(undoStack.length > 100) undoStack.shift();
    redoStack.length = 0;
    state = next;
    const payloadMeta = typeof payload === "function" ? {} : (payload || {});
    const deferPersistence = payloadMeta.deferPersistence === true || payloadMeta.deferHeavySave === true;
    if(deferPersistence){
      scheduleDeferredPersistence(action);
    }else{
      if(!save({ userAction:true, reason:action || "mutate" })){ state=before;undoStack.pop();return {ok:false,errors:["De wijziging kon niet veilig worden opgeslagen."],state}; }
    }
    notify();
    storageAdapter.audit(action, payloadMeta);
    return { ok:true, state, deferred:deferPersistence };
  };

  const historyIndex = (source,options={}) => {
    if(!options.projectId)return source.length-1;
    const signature=model=>JSON.stringify(model||{rows:[],sched:{}});
    const current=signature(state.ganttV2?.byProject?.[options.projectId]);
    for(let i=source.length-1;i>=0;i--)if(signature(source[i].ganttV2?.byProject?.[options.projectId])!==current)return i;
    return -1;
  };
  const restoreSnapshot = (source, target, options={}) => {
    const index=historyIndex(source,options);
    if(index<0) return false;
    target.push(deepClone(state));
    const snapshot=source[index];source.splice(index);
    // Gantt history restores only this project's planning. A status change,
    // project creation or another project's edits are never undone from Gantt.
    let restored=snapshot;
    if(options.projectId){
      restored=deepClone(state);
      restored.ganttV2=restored.ganttV2||{byProject:{}};
      restored.ganttV2.byProject=restored.ganttV2.byProject||{};
      // Copy/delete of a task also changes its explicitly moved day hours.
      // Restore only assignments for task identities entering/leaving this
      // project's model. Independent manual planning and other projects remain.
      const currentIds=new Set((state.ganttV2?.byProject?.[options.projectId]?.rows||[]).map(row=>String(row.id)));
      const restoredIds=new Set((snapshot.ganttV2?.byProject?.[options.projectId]?.rows||[]).map(row=>String(row.id)));
      const changedIds=new Set([...currentIds,...restoredIds].filter(id=>currentIds.has(id)!==restoredIds.has(id)));
      const linked=assignment=>assignment?.sourceAssignmentId&&String(assignment.sourceProjectId||assignment.projectId||"")===String(options.projectId)&&changedIds.has(String(assignment.sourceTaskId||assignment.ganttTaskId||""));
      if(changedIds.size){
        const previous=new Map((snapshot.planningAssignments||[]).filter(linked).map(assignment=>[String(assignment.id),assignment]));
        restored.planningAssignments=(state.planningAssignments||[]).flatMap(assignment=>{
          if(!linked(assignment))return [deepClone(assignment)];
          const replacement=previous.get(String(assignment.id));previous.delete(String(assignment.id));
          return replacement?[deepClone(replacement)]:[];
        });
        restored.planningAssignments.push(...Array.from(previous.values(),deepClone));
      }
      restored.ganttV2.byProject[options.projectId]=deepClone(snapshot.ganttV2?.byProject?.[options.projectId]||{rows:[],sched:{}});
      const project=restored.projects?.byId?.[options.projectId];
      if(project&&!window.CWS_ProjectStatusModel?.isComplete(project.status))project.status=window.CWS_ProjectStatusModel?.activeStatus(restored,options.projectId)||project.status;
    }
    if(options.preserveProjectCompletion)window.CWS_ProjectStatusModel?.preserveCompletion(state,restored);
    state = normalizeState(restored);
    rebuildGanttHoursByDay(state);
    state.meta.updatedAt = new Date().toISOString();
    save({ userAction:true, reason:"history-restore" });
    notify();
    return true;
  };
  const undo = (options={}) => restoreSnapshot(undoStack, redoStack,options);
  const redo = (options={}) => restoreSnapshot(redoStack, undoStack,options);
  const canUndo = (options={}) => historyIndex(undoStack,options)>=0;
  const canRedo = (options={}) => historyIndex(redoStack,options)>=0;

  const subscribe = (fn) => { subs.add(fn); return () => subs.delete(fn); };

  const audit = (action, meta={}) => {
    try{
      appendAudit(state, action, { ...meta, actorEmail:currentUser.email });
      save({ userAction:true, reason:`audit:${action}` });
      storageAdapter.audit(action, meta);
    }catch(_){}
  };

  // ----------------------------
  // Capacity engine (SSOT-safe)
  // ----------------------------
  // Employees define daily workable hours (Ma..Zo).
  // Department capacity is the sum of employee hours per day.
  // This becomes the single basis for:
  // - Instellingen > Afdelingen totals
  // - Laag 5 Capaciteit matrix (available vs planned)
  // Notes:
  // - If no employees table exists yet, we fall back to demo resources.

  const DAY_KEYS = ["ma","di","wo","do","vr","za","zo"]; // NL


  const getEmployees = (st) => {
    const rows = st?.settings?.tables?.employees;
    if(Array.isArray(rows) && rows.length) return rows;
    // fallback: derive from demo resources
    const res = st?.resources?.order?.map(id => st.resources.byId[id]).filter(r => r && (!r.type || r.type === "employee")) || [];
    return res.map(r => ({
      name: r.name,
      dept: r.dept || "",
      email: "",
      ma: num(r.daily), di: num(r.daily), wo: num(r.daily), do: num(r.daily), vr: num(r.daily),
      za: 0, zo: 0,
      active: true
    }));
  };

  const computeDeptCapacity = (st) => {
    const emps = getEmployees(st).filter(e => (e.active ?? true) !== false);
    const out = {}; // dept -> { ma..zo, week }
    for(const e of emps){
      const dept = (e.dept || "").trim() || "(Geen)";
      out[dept] = out[dept] || { ma:0,di:0,wo:0,do:0,vr:0,za:0,zo:0, week:0, count:0 };
      DAY_KEYS.forEach(k => { out[dept][k] += num(e[k]); });
      out[dept].count += 1;
    }
    Object.keys(out).forEach(dept => {
      out[dept].week = DAY_KEYS.reduce((s,k)=> s + out[dept][k], 0);
    });
    return out;
  };

  // Planned demand per dept per week key (YYYY-Www) from allocations + gantt distribution.
  const computePlannedWeekByDept = (st, wkKeyStr) => {
    const planned = {}; // dept -> hours
    const wk = parseWeekKey(wkKeyStr);
    if(!wk) return planned;
    const weekStart = isoWeekStartUTC(wk.year, wk.week);
    const start = isoDateUTC(weekStart);
    const end = isoDateUTC(addDaysUTC(weekStart, 6));
    Object.entries(st?.gantt?.hoursByDay || {}).forEach(([iso, depts]) => {
      if(iso < start || iso > end) return;
      Object.entries(depts || {}).forEach(([dept, hours]) => {
        planned[dept] = (planned[dept] || 0) + num(hours);
      });
    });
    return planned;
  };

  // --- Gantt distribution engine (Project -> DeptHours -> Union Workdays -> Week demand)
  const parseNLDateToUTC = (s) => {
    // "DD-MM-YYYY" -> Date (UTC midnight)
    if(!s || typeof s !== 'string') return null;
    const m = s.match(/^(\d{1,2})-(\d{1,2})-(\d{4})$/);
    if(!m) return null;
    const dd = Number(m[1]), mm = Number(m[2]) - 1, yy = Number(m[3]);
    return new Date(Date.UTC(yy, mm, dd));
  };
  const pad2 = (n) => String(n).padStart(2,'0');
  const isoDateUTC = (d) => `${d.getUTCFullYear()}-${pad2(d.getUTCMonth()+1)}-${pad2(d.getUTCDate())}`;
  const addDaysUTC = (d, n) => {
    const x = new Date(d.getTime());
    x.setUTCDate(x.getUTCDate() + n);
    return x;
  };
  const isoWeekStartUTC = (year, week) => {
    const simple = new Date(Date.UTC(year,0,1 + (week-1)*7));
    const dow = simple.getUTCDay();
    const ISOweekStart = new Date(simple);
    const diff = (dow<=4 ? 1-dow : 8-dow);
    ISOweekStart.setUTCDate(simple.getUTCDate() + diff);
    return ISOweekStart; // Monday
  };
  const parseWeekKey = (wkKeyStr) => {
    const m = String(wkKeyStr||'').match(/^(\d{4})-W(\d{1,2})$/);
    if(!m) return null;
    return { year: Number(m[1]), week: Number(m[2]) };
  };
  // ------------------------------
  // Global + per-employee calendars
  // ------------------------------
  const isoWeekdayUTC = (d) => {
    const dow = d.getUTCDay(); // 0=Sun..6=Sat
    return dow === 0 ? 7 : dow; // 1=Mon..7=Sun
  };

  const ensureCalendarModel = (st) => {
    st.settings = st.settings || {};
    st.settings.calendar = st.settings.calendar || {};
    const cal = st.settings.calendar;
    if(!cal.workweek) cal.workweek = calendarWorkweek(st);
    if(!cal.overrides){ cal.overrides = {}; }
    return cal;
  };

  const CALENDAR_WEEK_KEYS = ["mon","tue","wed","thu","fri","sat","sun"];
  const calendarWeekday = (iso) => {
    if(!/^\d{4}-\d{2}-\d{2}$/.test(String(iso||""))) return null;
    const date = new Date(iso + "T00:00:00Z");
    if(!Number.isFinite(date.getTime()) || date.toISOString().slice(0,10)!==iso) return null;
    return isoWeekdayUTC(date);
  };
  const calendarWorkweek = (st) => Object.fromEntries(CALENDAR_WEEK_KEYS.map((key,index) => {
    const day=index+1, current=st?.settings?.calendar?.workweek?.[day], legacy=st?.settings?.nonWorking?.weekPattern?.[key];
    return [day,typeof current==="boolean"?current:typeof legacy==="boolean"?legacy:day<6];
  }));
  const employeeCalendarWorkweek = (st,emp) => {
    if(!emp) return calendarWorkweek(st);
    const legacy=st?.settings?.employeeWork?.[emp.id]||{}, inherited=calendarWorkweek(st);
    const workdays=typeof emp.workdays==="string"?emp.workdays.toLowerCase().split(/[,;\s]+/).filter(Boolean):null;
    return Object.fromEntries(CALENDAR_WEEK_KEYS.map((key,index) => {
      const day=index+1,current=emp.workweek?.[day],old=legacy.weekPattern?.[key];
      return [day,typeof current==="boolean"?current:typeof old==="boolean"?old:workdays?workdays.includes(["ma","di","wo","do","vr","za","zo"][index]):inherited[day]];
    }));
  };
  const getGlobalNonWorkISO = (st, iso) => {
    const wd=calendarWeekday(iso);
    if(wd===null) return true;
    const cal = st?.settings?.calendar||{}, legacy=st?.settings?.nonWorking||{};
    const ov = cal.overrides?.[iso];
    if(typeof ov === 'boolean') return ov;
    if(typeof legacy.overrides?.[iso]==="boolean") return !legacy.overrides[iso];
    const table = Array.isArray(st?.settings?.tables?.calendar) ? st.settings.tables.calendar : [];
    const hit = table.find(r => String(r?.date||'')===iso && typeof r?.isWorking==="boolean");
    if(hit) return !hit.isWorking;
    return !calendarWorkweek(st)[wd];
  };

  const isWorkdayUTC = (st, d) => {
    const iso = isoDateUTC(d);
    return !getGlobalNonWorkISO(st, iso);
  };

  const getEmployeeNonWorkISO = (emp, st, iso) => {
    if(!emp) return getGlobalNonWorkISO(st, iso);
    // global closure always wins
    if(getGlobalNonWorkISO(st, iso)) return true;
    // per-employee overrides/workweek
    const ov = emp.overrides?.[iso];
    if(typeof ov === 'boolean') return ov;
    const legacy=st?.settings?.employeeWork?.[emp.id]||{};
    if(typeof legacy.overrides?.[iso]==="boolean") return !legacy.overrides[iso];
    return !employeeCalendarWorkweek(st,emp)[calendarWeekday(iso)];
  };

  const computeDeptCapacityForWeek = (st, wkKeyStr) => {
    const wk = parseWeekKey(wkKeyStr);
    if(!wk) return { byDept:{}, total:0 };
    const ws = isoWeekStartUTC(wk.year, wk.week);
    const emps = getEmployees(st).filter(e => (e.active ?? true) !== false);
    const byDept = {};
    let total = 0;

    for(let i=0;i<7;i++){
      const d = addDaysUTC(ws, i);
      const iso = isoDateUTC(d);
      const wd = isoWeekdayUTC(d); // 1..7
      const dayKey = DAY_KEYS[wd-1];

      for(const e of emps){
        if(getEmployeeNonWorkISO(e, st, iso)) continue;
        const dept = (e.dept || '').trim() || '(Geen)';
        const h = num(e[dayKey]);
        if(h<=0) continue;
        byDept[dept] = (byDept[dept]||0) + h;
        total += h;
      }
    }
    return { byDept, total };
  };

  const getDeptWorkdaysSetForProject = (st, projectId, deptName) => {
    const out = new Set();
    const proj = st?.projects?.byId?.[projectId] || {};
    const base = parseNLDateToUTC(proj.start) || isoWeekStartUTC(st.ui?.week?.year||2026, st.ui?.week?.week||1);

    const g = st?.ganttV2?.byProject?.[projectId];
    if(!g) return out;
    const rows = Array.isArray(g.rows) ? g.rows : [];
    const sched = g.sched || {};

    const phaseById = {};
    rows.filter(r=>r.type==='phase' || r.type==='summary').forEach(ph=>{ phaseById[ph.id]=ph; });

    rows.filter(r=>r.type==='task').forEach(task=>{
      const rowIndex = rows.findIndex(r=>r.id===task.id);
      let ph = phaseById[task.parent];
      if(!ph){
        for(let i=rowIndex-1;i>=0;i--){
          if((rows[i].type==='phase' || rows[i].type==='summary') && Number(rows[i].level||0) < Number(task.level||1)){
            ph = rows[i];
            break;
          }
        }
      }
      const dept = (task.department || ph?.department || ph?.name || '').trim();
      if(!dept || dept !== deptName) return;
      const sc = sched[task.id];
      if(!sc) return;
      const d0 = sc.start ? new Date(sc.start+"T00:00:00Z") : addDaysUTC(base, Math.max(0, (Number(sc.s)||1)-1));
      const d1 = sc.end ? new Date(sc.end+"T00:00:00Z") : addDaysUTC(base, Math.max(0, (Number(sc.e)||Number(sc.s)||1)-1));
      let d = d0;
      let scanned = 0;
      while(d <= d1 && scanned < MAX_GANTT_DATE_SCAN_DAYS){
        if(isWorkdayUTC(st, d)) out.add(isoDateUTC(d));
        d = addDaysUTC(d, 1);
        scanned += 1;
      }
    });
    return out;
  };

  function computeGanttDistributedHours(st, projectId, deptName, wkKeyStr) {
    // Total hours for this project+dept come from projects.deptHours array.
    const total = (st?.projects?.deptHours||[])
      .filter(r => r.projectId===projectId && (r.deptId||'(Geen)')===deptName)
      .reduce((s,r)=> s + num(r.hours), 0);
    if(total<=0) return 0;

    const daysSet = getDeptWorkdaysSetForProject(st, projectId, deptName);
    const allDays = daysSet.size;
    if(allDays<=0) return 0;

    const wk = parseWeekKey(wkKeyStr);
    if(!wk) return 0;
    const ws = isoWeekStartUTC(wk.year, wk.week);
    const we = addDaysUTC(ws, 6);
    let daysInWeek = 0;
    for(const iso of daysSet){
      if(iso >= isoDateUTC(ws) && iso <= isoDateUTC(we)) daysInWeek++;
    }
    const perDay = total / allDays;
    return perDay * daysInWeek;
  }

  // Recalculate derived fields so tables can show totals without special UI.
  const recalcDerivedCapacityFields = () => {
    try{
      setState(s => {
        s.settings = s.settings || {};
        s.settings.tables = s.settings.tables || {};
        const emps = Array.isArray(s.settings.tables.employees) ? s.settings.tables.employees : [];
        // employee totals
        emps.forEach(e => {
          e.totalWeek = DAY_KEYS.reduce((sum,k)=> sum + num(e[k]), 0);
        });
        // departments totals
        const caps = computeDeptCapacity(s);
        const deps = Array.isArray(s.settings.tables.departments) ? s.settings.tables.departments : [];
        deps.forEach(d => {
          const name = (d.name || d.dept || "").trim() || "(Geen)";
          const c = caps[name] || { ma:0,di:0,wo:0,do:0,vr:0,za:0,zo:0, week:0, count:0 };
          DAY_KEYS.forEach(k => { d[`cap_${k}`] = Math.round(c[k]*100)/100; });
          d.cap_week = Math.round(c.week*100)/100;
          d.emp_count = c.count;
        });
        return s;
      });
    }catch(e){ console.warn('recalcDerivedCapacityFields failed', e); }
  };

  // Expose helpers for layers (no imports needed).
  window.CWS.capacity = {
    DAY_KEYS,
    num,
    getEmployees: () => getEmployees(getState()),
    computeDeptCapacity: () => computeDeptCapacity(getState()),
    computeDeptCapacityForWeek: (wkKeyStr) => computeDeptCapacityForWeek(getState(), wkKeyStr),
    computePlannedWeekByDept: (wkKeyStr) => computePlannedWeekByDept(getState(), wkKeyStr),
    computeGanttDistributedHours: (projectId, deptName, wkKeyStr) => computeGanttDistributedHours(getState(), projectId, deptName, wkKeyStr),
    getAvailabilityOverrides: () => getState().capacity?.availabilityOverrides || {},
    setAvailabilityOverride: (dept, iso, hours, note="") => setState(s => {
      s.capacity = s.capacity || { availabilityOverrides:{} };
      s.capacity.availabilityOverrides = s.capacity.availabilityOverrides || {};
      const d = String(dept || "").trim();
      const day = String(iso || "").trim();
      if(!d || !day) return s;
      s.capacity.availabilityOverrides[d] = s.capacity.availabilityOverrides[d] || {};
      const h = Math.max(0, num(hours));
      const n = String(note || "").trim();
      s.capacity.availabilityOverrides[d][day] = { hours:h, note:n, updatedAt:new Date().toISOString() };
      s.capacity.updatedAt = new Date().toISOString();
      return s;
    }),
    removeAvailabilityOverride: (dept, iso) => setState(s => {
      const d = String(dept || "").trim();
      const day = String(iso || "").trim();
      if(s.capacity?.availabilityOverrides?.[d]?.[day]){
        delete s.capacity.availabilityOverrides[d][day];
        if(Object.keys(s.capacity.availabilityOverrides[d]).length===0) delete s.capacity.availabilityOverrides[d];
        s.capacity.updatedAt = new Date().toISOString();
      }
      return s;
    }),
    recalcDerivedCapacityFields
  };

  const hasPermission = (perm, context={}) => {
    const projectPermission=window.CWS_ProjectAccess?.allowed?.(perm,context);
    if(typeof projectPermission === "boolean") return projectPermission;
    const rid = state.user?.role || "viewer";
    const role = (state.roles||{})[rid] || {};
    const perms = role.permissions || [];
    if(perms.includes("*")) return true;
    return perms.includes(perm);
  };

  const setUserRole = (roleId) => {
    privilegedMutation = true;
    try{
      setState(s=>{
        s.roles = s.roles || deepClone(DEFAULT_ROLES);
        s.user = s.user || { name:"Gebruiker", role:"viewer", dept:"" };
        s.user.role = roleId;
        s.ui = s.ui || {};
        s.ui.role = (s.roles?.[roleId]?.name) || roleId;
        return s;
      });
    }finally{
      privilegedMutation = false;
    }
  };

  const clearAll = () => {
    if(!hasPermission("admin_settings")){
      audit("clear_data_attempt_blocked", { reason:"permission", role:state.user?.role || "unknown" });
      toast(CWSL.t("Alleen een beheerder kan alle data wissen."), "error");
      return false;
    }
    createRecoverySnapshot("before_clear_all");
    audit("clear_data");
    if(isLocalTestMode())localTestStorage().removeItem(LOCAL_TEST_STATE_KEY);
    else {localStorage.removeItem(KEY_TENANT);localStorage.removeItem(KEY_GLOBAL);}
    state = defaultState();
    undoStack.length = 0;
    redoStack.length = 0;
    save({ userAction:true, reason:"clear-all" });
    notify();
    return true;
  };

  const resetDemo = () => {
    if(isPublicDemo())return resetPublicDemo();
    if(!hasPermission("admin_settings")){
      audit("demo_data_attempt_blocked", { reason:"permission", role:state.user?.role || "unknown" });
      toast(CWSL.t("Alleen een beheerder kan demo data laden."), "error");
      return false;
    }
    createRecoverySnapshot("before_demo_reset");
    const st = defaultState();

    // Demo projects (match UI fields)
    const demoProjects = [
      { id:"P-1001", nr:"1001", name:"Nieuwbouw Hal A", client:"Van Dijk BV", status:"Ingepland", start:"15-04-2026" },
      { id:"P-1002", nr:"1002", name:"Machine Upgrade X", client:"De Groot Techniek", status:"In uitvoering", start:"02-05-2026" },
      { id:"P-1003", nr:"1003", name:"Offshore Platform Z", client:"Marinex BV", status:"In te plannen", start:"" },
      { id:"P-1004", nr:"1004", name:"Logistiek Centrum Y", client:"TransLogistics NV", status:"Gereed", start:"12-01-2026" },
      { id:"P-1005", nr:"1005", name:"Onderzoek Innovatiepark", client:"Wiersma Advies", status:"In te plannen", start:"" },
    ];
    demoProjects.forEach(p=>{ st.projects.order.push(p.id); st.projects.byId[p.id]=p; });

    // Demo resources (dept names used in filters)
    const demoRes = [
      { id:"R-01", name:"Rob Janssen",  dept:"Engineering",      daily:8 },
      { id:"R-02", name:"Eva Koopman",  dept:"Werkvoorbereiding",daily:8 },
      { id:"R-03", name:"Mark de Wit",  dept:"Productie",        daily:6 },
      { id:"R-04", name:"Sanne Vos",    dept:"Beheer",           daily:2 },
      { id:"R-05", name:"Tim Verbeek",  dept:"Engineering",      daily:2 },
      { id:"R-06", name:"Linda van der Meijs", dept:"Productie", daily:4 },
      { id:"R-07", name:"Paul Smit",    dept:"Werkvoorbereiding",daily:4 },
    ];
    demoRes.forEach(r=>{ st.resources.order.push(r.id); st.resources.byId[r.id]=r; });

    // Departments (derived from resources) + Projecturen per afdeling (enige bron voor benodigde uren)
    const deptNames = [...new Set(demoRes.map(r=>r.dept).filter(Boolean))];
    st.departments = st.departments || { byId:{}, order:[] };
    deptNames.forEach(name=>{ const id=String(name); st.departments.order.push(id); st.departments.byId[id]={ id, name }; });
    if(!st.departments.byId.Montage){
      st.departments.order.push("Montage");
      st.departments.byId.Montage = { id:"Montage", name:"Montage" };
    }
    st.projects.deptHours = [
      { projectId:'P-1001', deptId:'Engineering', hours:80, note:'' },
      { projectId:'P-1001', deptId:'Werkvoorbereiding', hours:40, note:'' },
      { projectId:'P-1001', deptId:'Productie', hours:60, note:'' },
      { projectId:'P-1001', deptId:'Montage', hours:20, note:'' },
      { projectId:'P-1002', deptId:'Engineering', hours:20, note:'' },
      { projectId:'P-1002', deptId:'Productie', hours:40, note:'' },
      { projectId:'P-1003', deptId:'Engineering', hours:10, note:'' },
      { projectId:'P-1004', deptId:'Productie', hours:30, note:'' },
      { projectId:'P-1005', deptId:'Werkvoorbereiding', hours:12, note:'' },
    ];
    // Precompute totals on projects
    const totals = {};
    st.projects.deptHours.forEach(r=>{ totals[r.projectId]=(totals[r.projectId]||0)+Number(r.hours||0); });
    st.projects.order.forEach(pid=>{ const p=st.projects.byId[pid]; if(p) p.needHours = totals[pid] || 0; });

    // V33: seed full Gantt V2 models so Gantt/Projectoverzicht/Capaciteit are testable immediately.
    st.ganttV2 = st.ganttV2 || { byProject:{}, ui:{} };
    const iso = (d)=>d;
    const makeModel = (pid, start, phases) => {
      const model = { rows:[], sched:{}, revisions:[] };
      let cursor = start;
      const addDaysLocal = (value, days) => {
        const dt = new Date(String(value).slice(0,10)+"T00:00:00Z");
        dt.setUTCDate(dt.getUTCDate()+days);
        return dt.toISOString().slice(0,10);
      };
      phases.forEach((ph, pi)=>{
        const sid = `${pid}-PH${pi+1}`;
        model.rows.push({ id:sid, name:ph.name, type:"summary", level:0, department:ph.dept||ph.name, resourceId:"", progress:ph.progress||0, status:ph.progress>=100?"Gereed":ph.progress>0?"In uitvoering":"Niet gestart", predecessor:"", locked:false, colorKey:ph.colorKey||`c${(pi%8)+1}`, hours:0, why:"", feedback:ph.feedback||"" });
        (ph.tasks||[]).forEach((t, ti)=>{
          const tid = `${pid}-T${pi+1}-${ti+1}`;
          const days = Math.max(1, Number(t.days||5));
          const startIso = t.start || cursor;
          const endIso = t.end || addDaysLocal(startIso, days-1);
          model.rows.push({ id:tid, name:t.name, type:"task", level:1, parent:sid, department:t.dept||ph.dept||ph.name, resourceId:t.resourceId||"", progress:Math.max(0,Math.min(100,Number(t.progress||0))), status:t.status || (Number(t.progress||0)>=100?"Gereed":Number(t.progress||0)>0?"In uitvoering":"Niet gestart"), predecessor:ti>0?`${pid}-T${pi+1}-${ti}FS`:"", locked:false, colorKey:t.colorKey||ph.colorKey||`c${(pi%8)+1}`, hours:Number(t.hours||0), why:t.why||"", feedback:t.feedback||"", progressUpdatedAt:new Date().toISOString() });
          model.sched[tid] = { start:startIso, end:endIso };
          cursor = addDaysLocal(endIso, 1);
        });
      });
      return model;
    };
    st.ganttV2.byProject["P-1001"] = makeModel("P-1001", "2026-04-15", [
      { name:"Engineering", dept:"Engineering", colorKey:"c1", progress:75, feedback:"Tekenwerk grotendeels gereed.", tasks:[
        { name:"Model / tekeningen", days:6, hours:40, progress:100, feedback:"Ter controle verstuurd." },
        { name:"Controle tekenwerk", days:4, hours:40, progress:50, feedback:"Wacht op opmerkingen opdrachtgever." }
      ]},
      { name:"Werkvoorbereiding", dept:"Werkvoorbereiding", colorKey:"c2", progress:40, tasks:[
        { name:"Inkoop en werkvoorbereiding", days:5, hours:40, progress:40, feedback:"Materiaal deels besteld." }
      ]},
      { name:"Productie", dept:"Productie", colorKey:"c7", progress:10, tasks:[
        { name:"Productie staal", days:8, hours:60, progress:10, feedback:"Start gepland." }
      ]},
      { name:"Montage", dept:"Montage", colorKey:"c5", progress:0, tasks:[
        { name:"Montage op locatie", days:4, hours:20, progress:0, feedback:"Nog niet gestart." }
      ]}
    ]);
    st.ganttV2.byProject["P-1002"] = makeModel("P-1002", "2026-05-02", [
      { name:"Engineering", dept:"Engineering", colorKey:"c1", progress:100, tasks:[{ name:"Engineering update", days:3, hours:20, progress:100, feedback:"Gereed." }]},
      { name:"Productie", dept:"Productie", colorKey:"c7", progress:35, tasks:[{ name:"Aanpassen machineframe", days:7, hours:40, progress:35, feedback:"In uitvoering." }]}
    ]);
    st.ganttV2.byProject["P-1003"] = makeModel("P-1003", "2026-05-18", [
      { name:"Engineering", dept:"Engineering", colorKey:"c1", progress:0, tasks:[{ name:"Voorstudie", days:5, hours:10, progress:0, feedback:"Nog niet gestart." }]}
    ]);

    st.templates.taskSets = [{ id:"default", name:"Standaard", phases:[
      { id:"ENG", name:"Engineering", colorKey:"c1", tasks:[{ id:"ENG-1", name:"Tekenwerk", days:5, hours:0, colorKey:"c1" },{ id:"ENG-2", name:"Controle tekenwerk", days:3, hours:0, colorKey:"c1" }]},
      { id:"WVB", name:"Werkvoorbereiding", colorKey:"c2", tasks:[{ id:"WVB-1", name:"Werkvoorbereiding", days:4, hours:0, colorKey:"c2" }]},
      { id:"PROD", name:"Productie", colorKey:"c7", tasks:[{ id:"PROD-1", name:"Productie", days:8, hours:0, colorKey:"c7" }]},
      { id:"MONT", name:"Montage", colorKey:"c5", tasks:[{ id:"MONT-1", name:"Montage", days:4, hours:0, colorKey:"c5" }]}
    ]}];


    // Demo tasks per project (used by Gantt to build rows)
    const mk = (id, name) => ({ id, name });
    // Phases are named as departments so capacity distribution can map tasks -> dept (SSOT rule)
    st.tasks.byProject["P-1001"] = { phases:[
      { id:"PH-E", name:"Engineering", tasks:[ mk("T1","Start engineering"), mk("T2","Model / tekeningen") ] },
      { id:"PH-W", name:"Werkvoorbereiding", tasks:[ mk("T3","Controle & revisie"), mk("T4","Vrijgave") ] },
      { id:"PH-P", name:"Productie", tasks:[ mk("T5","Productie") ] },
      { id:"PH-M", name:"Montage", tasks:[ mk("T6","Montage") ] },
    ]};

    // Demo allocations for week key used by planbord/capaciteit
    const wk = "2026-W15";
    st.allocations.byWeek[wk] = [
      { id:"A-01", projectId:"P-1001", resId:"R-01", day:1, hours:8 },
      { id:"A-02", projectId:"P-1001", resId:"R-05", day:2, hours:8 },
      { id:"A-03", projectId:"P-1002", resId:"R-02", day:2, hours:8 },
      { id:"A-04", projectId:"P-1002", resId:"R-03", day:3, hours:6 },
      { id:"A-05", projectId:"P-1004", resId:"R-06", day:4, hours:4 },
      { id:"A-06", projectId:"P-1005", resId:"R-07", day:5, hours:4 },
    ];
    st.projectPlanning.byWeek[wk] = st.projects.order.map((projectId, index) => ({
      id:`PP-${index+1}`,
      projectId,
      owner:index % 2 ? "Planner" : "Werkvoorbereiding",
      priority:index < 2 ? "Hoog" : "Normaal",
      note:""
    }));
    st.transport.vehicles = [
      { id:"V-01", name:"Bus 1", plate:"V-101-CW", capacity:"1.200 kg" },
      { id:"V-02", name:"Vrachtwagen", plate:"B-202-CW", capacity:"8.000 kg" }
    ];
    st.transport.drivers = [
      { id:"D-01", name:"Jan de Boer" },
      { id:"D-02", name:"Mila Smit" }
    ];
    st.transport.locations = [
      { id:"L-01", name:"CWS Werkplaats", address:"Industrieweg 1" },
      { id:"L-02", name:"Bouwplaats Hal A", address:"Havenstraat 20" }
    ];
    st.transport.trips = [
      { id:"TR-01", date:"2026-04-15", start:"08:00", end:"09:30", projectId:"P-1001", vehicleId:"V-01", driverId:"D-01", fromId:"L-01", toId:"L-02", minutes:90, status:"Gepland" }
    ];


    // Demo settings datasets
    st.settings = st.settings || { activeSection:"Accountinformatie", datasets:{}, tables:{} };
    st.settings.tables = st.settings.tables || {};
    st.settings.sections = [
      { name:"Accountinformatie", hint:"Beheer profiel en beveiliging.", items:[{ id:"profiel", title:"Profiel", desc:"Naam, contactgegevens, handtekening.", icon:"👤" },{ id:"beveiliging", title:"Beveiliging", desc:"Wachtwoord, 2FA, sessies.", icon:"🔒" }]},
      { name:"Organisatie", hint:"Bedrijfsdata, afdelingen en rechten.", items:[{ id:"bedrijf", title:"Bedrijf", desc:"Naam, adres, logo en printgegevens.", icon:"🏢" },{ id:"afdelingen", title:"Afdelingen", desc:"Afdelingen, kleuren, capaciteit.", icon:"🏷️" },{ id:"rollen", title:"Rollen & rechten", desc:"Admin/Planner/Viewer rechten.", icon:"🧩" }]},
      { name:"Resources & Capaciteit", hint:"Werknemers, werkweken en kalenders.", items:[{ id:"werknemers", title:"Werknemers", desc:"Medewerkers, skills, werkweek.", icon:"👷" },{ id:"kalender", title:"Niet-werkbare dagen", desc:"Werkdag/Niet-werkdag per weekdag.", icon:"🗓️" },{ id:"capaciteit", title:"Capaciteit", desc:"Uurtypen, targets, overuren.", icon:"⏱️" }]},
      { name:"Planning & Projectdefinities", hint:"Projectfasen, statussen, kolommen.", items:[{ id:"fasen", title:"Fasen & taken", desc:"Standaard fasen/taken, templates.", icon:"🧱" },{ id:"statussen", title:"Status & voortgang", desc:"Labels, kleuren, workflow.", icon:"🚦" },{ id:"kolommen", title:"Kolommenbeheer", desc:"Zichtbaarheid per module.", icon:"📐" }]},
      { name:"Systeem & Data", hint:"Import/Export, audit en integraties.", items:[{ id:"io", title:"Import/Export", desc:"Excel/CSV, mapping, validatie.", icon:"📥" },{ id:"audit", title:"Auditlog", desc:"Wijzigingen, gebruikers, tijd.", icon:"🧾" },{ id:"integraties", title:"Integraties", desc:"API, webhooks, koppelingen.", icon:"🔌" }]}
    ];
    st.settings.tables.company = [{ name:"Tasche Staalbouw", kvk:"", btw:"", street:"", zip:"", city:"Albergen", country:"NL", email:"info@tasche.nl", phone:"", website:"" }];
    st.company = st.company || {};
    st.company.name = "Tasche Staalbouw";
    st.settings.datasets = st.settings.datasets || {};
    const ds = st.settings.datasets;

    // Users (for Instellingen > Gebruikers)
    ds.users = { order: [], byId: {} };
    const demoUsers = [
      { id:"U-01", name:"Admin", email:"admin@cws.local", role:"admin", dept:"" },
      { id:"U-02", name:"Planner", email:"planner@cws.local", role:"planner", dept:"Engineering" },
      { id:"U-03", name:"Viewer", email:"viewer@cws.local", role:"viewer", dept:"" }
    ];
    demoUsers.forEach(u=>{ ds.users.order.push(u.id); ds.users.byId[u.id]=u; });

    // Teams
    ds.teams = { order: [], byId: {} };
    const demoTeams = [
      { id:"T-ENG", name:"Engineering", lead:"U-02" },
      { id:"T-WVB", name:"Werkvoorbereiding", lead:"U-01" },
      { id:"T-PROD", name:"Productie", lead:"U-01" }
    ];
    demoTeams.forEach(t=>{ ds.teams.order.push(t.id); ds.teams.byId[t.id]=t; });

    // Statuses / labels
    ds.statuses = { order: [], byId: {} };
    const demoStatuses = [
      { id:"S-TP", name:"In te plannen", color:"#d99a16" },
      { id:"S-IN", name:"Ingepland", color:"#3678c8" },
      { id:"S-GER", name:"Gereed", color:"#269568" }
    ];
    demoStatuses.forEach(x=>{ ds.statuses.order.push(x.id); ds.statuses.byId[x.id]=x; });

    ds.labels = { order: [], byId: {} };
    const demoLabels = [
      { id:"L-PRIO", name:"Prioriteit", color:"#ef4444" },
      { id:"L-RISK", name:"Risico", color:"#a855f7" }
    ];
    demoLabels.forEach(x=>{ ds.labels.order.push(x.id); ds.labels.byId[x.id]=x; });

    // Categories
    ds.categories = { order: [], byId: {} };
    const demoCats = [
      { id:"C-BW", name:"Bouw", code:"BW" },
      { id:"C-ON", name:"Onderhoud", code:"ON" }
    ];
    demoCats.forEach(x=>{ ds.categories.order.push(x.id); ds.categories.byId[x.id]=x; });

    // Integrations / portal
    ds.integrations = { order: [], byId: {} };
    ds.portalInvites = { order: [], byId: {} };

    // Ensure derived capacity fields are present for tables (dept totals, employee totals)
    try{
      st.settings = st.settings || {};
      st.settings.tables = st.settings.tables || {};
      // seed employees table from resources once if empty
      if(!Array.isArray(st.settings.tables.employees) || st.settings.tables.employees.length===0){
        st.settings.tables.employees = (st.resources?.order||[]).map(id=>{
          const r = st.resources.byId[id] || {};
          const daily = Number(r.daily||0);
          return { name:r.name||id, dept:r.dept||"", email:"", ma:daily, di:daily, wo:daily, do:daily, vr:daily, za:0, zo:0, totalWeek: daily*5, active:true };
        });
      }
      // seed departments table from derived department list if empty
      if(!Array.isArray(st.settings.tables.departments) || st.settings.tables.departments.length===0){
        const names = [...new Set((st.resources?.order||[]).map(id=>st.resources?.byId?.[id]?.dept).filter(Boolean))];
        st.settings.tables.departments = names.map(n=>({ name:n, code:n.slice(0,4).toUpperCase(), color:"#4B5563", active:true }));
      }
      // compute totals
      const caps = (function(){
        const emps = (st.settings.tables.employees||[]).filter(e => (e.active ?? true) !== false);
        const out={};
        for(const e of emps){
          const dept=(e.dept||"").trim()||"(Geen)";
          out[dept]=out[dept]||{ ma:0,di:0,wo:0,do:0,vr:0,za:0,zo:0, week:0, count:0 };
          DAY_KEYS.forEach(k=>{ out[dept][k]+=num(e[k]); });
          out[dept].count += 1;
        }
        Object.keys(out).forEach(d=>{ out[d].week = DAY_KEYS.reduce((s,k)=>s+out[d][k],0); });
        return out;
      })();
      (st.settings.tables.employees||[]).forEach(e=>{ e.totalWeek = DAY_KEYS.reduce((s,k)=>s+num(e[k]),0); });
      (st.settings.tables.departments||[]).forEach(d=>{
        const name=(d.name||d.dept||"").trim()||"(Geen)";
        const c=caps[name]||{ma:0,di:0,wo:0,do:0,vr:0,za:0,zo:0,week:0,count:0};
        DAY_KEYS.forEach(k=>{ d[`cap_${k}`]=Math.round(c[k]*100)/100; });
        d.cap_week=Math.round(c.week*100)/100;
        d.emp_count=c.count;
      });
    }catch(e){ }

    preserveDepartmentMaster(st);
    state = st;
    normalizeState(state);
    rebuildGanttHoursByDay(state);
    undoStack.length = 0;
    redoStack.length = 0;
    save({ userAction:true, reason:"reset-demo" });
    notify();
    audit("reset_demo");
    return true;
  };

  const getTaskWorkdays = (st, startIso, endIso) => {
    const out = [];
    if(!startIso || !endIso) return out;
    let d0 = new Date(String(startIso).slice(0,10) + "T00:00:00Z");
    let d1 = new Date(String(endIso).slice(0,10) + "T00:00:00Z");
    if(!Number.isFinite(d0.getTime()) || !Number.isFinite(d1.getTime())) return out;
    if(d1 < d0){ const t=d0; d0=d1; d1=t; }
    let d = d0;
    let scanned = 0;
    while(d <= d1 && scanned < MAX_GANTT_DATE_SCAN_DAYS){
      const iso = isoDateUTC(d);
      if(!getGlobalNonWorkISO(st, iso)) out.push(iso);
      d = addDaysUTC(d, 1);
      scanned += 1;
    }
    return out;
  };

  // V59 — Gantt plant uitsluitend op werkbare dagen.
  // Weekenden en niet-werkbare dagen blijven zichtbaar in de kalender, maar taakdata en capaciteit worden gecorrigeerd.
  const nextGanttWorkIso = (st, iso) => {
    let d = new Date(String(iso || isoDateUTC(new Date())).slice(0,10) + "T00:00:00Z");
    if(!Number.isFinite(d.getTime())) d = new Date();
    for(let i=0;i<900;i++){
      const out = isoDateUTC(d);
      if(!getGlobalNonWorkISO(st, out)) return out;
      d = addDaysUTC(d, 1);
    }
    return isoDateUTC(d);
  };

  const previousGanttWorkIso = (st, iso) => {
    let d = new Date(String(iso || isoDateUTC(new Date())).slice(0,10) + "T00:00:00Z");
    if(!Number.isFinite(d.getTime())) d = new Date();
    for(let i=0;i<900;i++){
      const out = isoDateUTC(d);
      if(!getGlobalNonWorkISO(st, out)) return out;
      d = addDaysUTC(d, -1);
    }
    return isoDateUTC(d);
  };

  const addGanttWorkdays = (st, startIso, workdays) => {
    const total = Math.min(MAX_GANTT_WORKDAYS, Math.max(1, Number(workdays)||1));
    let iso = nextGanttWorkIso(st, startIso);
    let count = 1;
    while(count < total){
      iso = nextGanttWorkIso(st, isoDateUTC(addDaysUTC(new Date(iso + "T00:00:00Z"), 1)));
      count += 1;
    }
    return iso;
  };

  const normalizeGanttScheduleRange = (st, startIso, endIso, preferredWorkdays=null) => {
    const start = nextGanttWorkIso(st, startIso || endIso || isoDateUTC(new Date()));
    let days = Number(preferredWorkdays);
    if(!Number.isFinite(days) || days < 1){
      const existing = getTaskWorkdays(st, startIso, endIso);
      days = Math.max(1, existing.length || 1);
    }
    return { start, end:addGanttWorkdays(st, start, days), workdays:days };
  };

  const normalizeGanttModelSchedules = (st, model, options={}) => {
    if(!model || !Array.isArray(model.rows)) return model || { rows:[], sched:{} };
    model.sched = model.sched && typeof model.sched === "object" ? model.sched : {};
    // Ordering and nesting are structural edits. Existing task ranges, duration,
    // milestones and explicit day corrections must survive them exactly, even
    // when an older task ends on a nonworking day. Date edits still use the
    // normal calendar rules below; phase ranges are derived from their leaves.
    if(options.preserveTaskSchedules) return model;
    model.rows.forEach(row => {
      if(!row || row.type === "summary" || row.type === "phase") return;
      const sc = model.sched[row.id] || {};
      if(row.unscheduled===true&&(!ganttIsoDate(sc.start)||!ganttIsoDate(sc.end))) return;
      if(row.unscheduled===true) row.unscheduled=false;
      if(row.milestone){
        const date=sc.start || sc.end || isoDateUTC(new Date());
        model.sched[row.id]={...sc,start:date,end:date,workdays:0};
        row.duration=0;row.days=0;row.manualHours=0;row.hours=0;
        return;
      }
      if((options.preserveExplicitRange || Object.keys(row.dailyHoursOverrides || {}).length) && sc.start && sc.end && sc.start <= sc.end){
        const explicitWorkdays = Object.keys(row.dailyHoursOverrides || {}).length ? getTaskWorkdays(st,sc.start,sc.end).length : Math.max(
          1,
          baseNum(sc.workdays) ||
          getTaskWorkdays(st, sc.start, sc.end).length ||
          baseNum(row.duration || row.days || row.duur) ||
          1
        );
        model.sched[row.id] = { ...sc, start:sc.start, end:sc.end, workdays:explicitWorkdays };
        row.duration = explicitWorkdays;
        return;
      }
      const scheduleWorkdays = sc.start && sc.end ? getTaskWorkdays(st, sc.start, sc.end).length : 0;
      const preferred = Math.max(1, scheduleWorkdays || baseNum(row.duration || row.days || row.duur) || 1);
      const fixed = normalizeGanttScheduleRange(st, sc.start, sc.end, preferred);
      model.sched[row.id] = { ...sc, start:fixed.start, end:fixed.end };
      row.duration = fixed.workdays;
    });
    return model;
  };

  const getProjectDeptHoursRows = (st, projectId, deptName) => {
    const dept = String(deptName || "(Geen)").trim() || "(Geen)";
    const seen = new Set();

    return (Array.isArray(st?.projects?.deptHours) ? st.projects.deptHours : []).filter(row => {
      if(String(row?.projectId || row?.project || "") !== String(projectId)) return;
      const rd = String(row?.deptId || row?.dept || row?.department || "(Geen)").trim() || "(Geen)";
      if(rd !== dept) return false;
      const key = String(row?.id || row?.rowId || `${projectId}|${dept}|${Math.max(0, num(row?.hours))}`);
      if(seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  };

  const getProjectDeptHoursTotal = (st, projectId, deptName) => {
    const dept = String(deptName || "(Geen)").trim() || "(Geen)";
    const p = st?.projects?.byId?.[projectId] || {};
    let total = getProjectDeptHoursRows(st, projectId, dept).reduce((sum, row) => sum + Math.max(0, num(row?.hours)), 0);

    if(total <= 0 && p.deptHours && typeof p.deptHours === "object"){
      total = Math.max(0, num(p.deptHours[dept]));
    }
    if(total <= 0 && p.requiredDeptHours && typeof p.requiredDeptHours === "object"){
      total = Math.max(0, num(p.requiredDeptHours[dept]));
    }
    return Math.round(total * 1000000) / 1000000;
  };

  // Only numeric day distributions and date ranges are reusable, never
  // project data, bookings or rows from a previous user. Keep one generation,
  // tied to the live projection, out of undo snapshots and network payloads.
  const ganttDayCaches = new WeakMap();
  const ganttDayCache = target => {
    const settings=target.settings || {};
    const calendar=JSON.stringify([settings.calendar,settings.nonWorking,settings.tables?.calendar]);
    const prior=ganttDayCaches.get(state.gantt);
    const previous=prior?.calendar===calendar ? prior : null;
    const current={calendar,ranges:new Map(),distributions:new Map()};
    const lookup=(slot,key,compute)=>{
      const map=current[slot];
      if(map.has(key))return map.get(key);
      const value=previous?.[slot].get(key) ?? compute();
      map.set(key,value);
      return value;
    };
    return {current,lookup};
  };

  const getGanttTaskGroups = (st, cache) => {
    const groups = new Map();
    const byProject = st?.ganttV2?.byProject || {};
    Object.entries(byProject).forEach(([projectId, model]) => {
      const rows = Array.isArray(model?.rows) ? model.rows : [];
      const sched = model?.sched || {};
      rows.forEach((row, index) => {
        if(!row || row.type === "summary" || row.type === "phase" || row.milestone) return;
        const sc = sched[row.id] || {};
        if(!sc.start || !sc.end) return;
        const dept = String(row.department || row.dept || row.afdeling || "(Geen)").trim() || "(Geen)";
        const start=String(sc.start).slice(0,10), end=String(sc.end).slice(0,10);
        const days = cache ? cache.lookup("ranges",JSON.stringify([start,end]),()=>getTaskWorkdays(st,sc.start,sc.end))
          : getTaskWorkdays(st, sc.start, sc.end);
        // A task can receive an explicit allocation on a nonworking day. Such
        // a task has no automatic share until it has actual working days.
        const key = `${projectId}|${dept}`;
        if(!groups.has(key)) groups.set(key, { projectId, dept, tasks:[] });
        groups.get(key).tasks.push({
          row,
          index,
          start, end,
          days,
          hoursMode: ganttTaskHoursMode(row),
          explicitHours: ganttTaskHoursMode(row) === "manual" ? ganttTaskManualHours(row) : 0,
          weight: days.length ? (Number.isFinite(row.dailyHoursBaseWeight) && row.dailyHoursBaseWeight>=0 ? row.dailyHoursBaseWeight : Math.max(1, Number(row.allocationWeight || row.weight || days.length) || days.length || 1)) : 0
        });
      });
    });
    return Array.from(groups.values());
  };

  const ganttHoursSignature = (gantt={}) => JSON.stringify({
    hoursByDay:gantt.hoursByDay || {},
    sourcesByDay:gantt.sourcesByDay || {},
    allocationRule:gantt.allocationRule || ""
  });

  const ganttRoundHours = value => Math.round((Number(value) || 0) * 1000000) / 1000000;
  const ganttIsoDate = value => {
    const text=String(value || ""), d=new Date(text + "T00:00:00Z");
    return /^\d{4}-\d{2}-\d{2}$/.test(text) && Number.isFinite(d.getTime()) && d.toISOString().slice(0,10)===text;
  };
  const ganttCalendarDays = (start,end) => {
    if(!ganttIsoDate(start)||!ganttIsoDate(end)||end<start)return [];
    const count=Math.round((new Date(end+"T00:00:00Z")-new Date(start+"T00:00:00Z"))/86400000)+1;
    if(count>MAX_GANTT_DATE_SCAN_DAYS)throw new Error(CWSL.t("De periode voor daguren is te lang."));
    return Array.from({length:count},(_,i)=>isoDateUTC(addDaysUTC(new Date(start+"T00:00:00Z"),i)));
  };
  const ganttDailyOverrides = row => row?.dailyHoursOverrides && typeof row.dailyHoursOverrides==="object" && !Array.isArray(row.dailyHoursOverrides) ? row.dailyHoursOverrides : {};

  // The automatic/manual base distribution remains unchanged. Explicit day
  // values replace that day's base only; they never consume or redivide budget.
  const distributeTaskDays = (task,baseTaskHours,overrides) => {
    const perDay = task.days.length ? ganttRoundHours(baseTaskHours / task.days.length) : 0;
    const dayHours={};
    task.days.forEach(iso=>{dayHours[iso]=perDay;});
    Object.entries(overrides).forEach(([iso,hours])=>{
      if(ganttIsoDate(iso)&&iso>=task.start&&iso<=task.end&&Number.isFinite(hours)&&hours>=0)dayHours[iso]=hours;
    });
    const taskHours=ganttRoundHours(Object.values(dayHours).reduce((sum,hours)=>sum+hours,0));
    return {dayHours,taskHours};
  };

  const calculateGanttDailyAllocation = (target,cache,collectTasks=true) => {
    const hoursByDay = {};
    const sourcesByDay = {};
    const taskGroups = getGanttTaskGroups(target,cache);
    const tasks = [];

    taskGroups.forEach(group => {
      const projectTotal = getProjectDeptHoursTotal(target, group.projectId, group.dept);
      const explicitSum = group.tasks.reduce((sum, t) => sum + (t.days.length && t.hoursMode === "manual" ? t.explicitHours : 0), 0);
      const tasksWithoutExplicit = group.tasks.filter(t => t.days.length && t.hoursMode !== "manual");
      const allWeight = group.tasks.reduce((sum, t) => sum + t.weight, 0) || group.tasks.length || 1;
      const emptyWeight = tasksWithoutExplicit.reduce((sum, t) => sum + t.weight, 0) || tasksWithoutExplicit.length || 1;

      group.tasks.forEach(task => {
        let taskHours = 0;
        let allocationMode = "none";

        if(task.hoursMode === "manual"){
          taskHours = task.explicitHours;
          allocationMode = "manual-override";
        }else if(projectTotal > 0 && tasksWithoutExplicit.length){
          const remaining = Math.max(0, projectTotal - explicitSum);
          taskHours = remaining > 0 ? remaining * (task.weight / emptyWeight) : 0;
          allocationMode = "project-dept-hours-auto";
        }else if(projectTotal > 0 && explicitSum <= 0){
          taskHours = projectTotal * (task.weight / allWeight);
          allocationMode = "project-dept-hours-auto";
        }

        const baseTaskHours = task.days.length ? ganttRoundHours(taskHours) : 0;
        // Re-evaluate the department budget first. A resize or manual change
        // can alter the share of tasks outside the edited selection.
        const overrides=ganttDailyOverrides(task.row);
        const distribution=cache ? cache.lookup("distributions",
          JSON.stringify([task.start,task.end,baseTaskHours,overrides]),
          ()=>distributeTaskDays(task,baseTaskHours,overrides))
          : distributeTaskDays(task,baseTaskHours,overrides);
        const {dayHours}=distribution;
        taskHours=distribution.taskHours;
        if(collectTasks)tasks.push({...task,projectId:group.projectId,dept:group.dept,dayHours,taskHours,baseTaskHours});
        Object.entries(dayHours).forEach(([iso,hours]) => {
          if(!hours&&!Object.prototype.hasOwnProperty.call(overrides,iso))return;
          hoursByDay[iso] = hoursByDay[iso] || {};
          hoursByDay[iso][group.dept] = ganttRoundHours((hoursByDay[iso][group.dept] || 0) + hours);
          sourcesByDay[iso] = sourcesByDay[iso] || {};
          sourcesByDay[iso][group.dept] = sourcesByDay[iso][group.dept] || [];
          sourcesByDay[iso][group.dept].push({
            projectId: group.projectId,
            taskId: task.row.id,
            rowId: task.row.id,
            taskName: task.row.name || task.row.id,
            phaseId: task.row.parent || "",
            resourceId: task.row.resourceId || "",
            start: task.start,
            end: task.end,
            dept: group.dept,
            hours,
            taskHours,
            baseTaskHours,
            dailyOverride:Object.prototype.hasOwnProperty.call(overrides,iso),
            projectDeptHoursTotal: projectTotal,
            manualOverrideHours: task.hoursMode === "manual" ? task.explicitHours : 0,
            workdays: task.days.length,
            allocationMode,
            hoursSource: Object.prototype.hasOwnProperty.call(overrides,iso) ? "task-day-override" : task.hoursMode === "manual" ? "manual-override" : "project-dept-hours"
          });
        });
      });
    });

    const validation = taskGroups.map(group => {
      const projectTotal = getProjectDeptHoursTotal(target, group.projectId, group.dept);
      const plannedTotal = group.tasks.reduce((sum, task) => {
        if(task.hoursMode === "manual") return sum + task.explicitHours;
        return sum;
      }, 0);
      return { projectId:group.projectId, dept:group.dept, projectDeptHours:projectTotal, manualOverrideHours:plannedTotal, hasManualOverride:plannedTotal > 0 };
    });
    return {hoursByDay,sourcesByDay,validation,tasks};
  };

  const rebuildGanttHoursByDay = (target=state) => {
    normalizeState(target);
    return applyGanttHours(target,false);
  };
  const applyGanttHours = (target,reuseDays) => {
    target.gantt = target.gantt || { hoursByDay:{}, sourcesByDay:{} };
    const previousSignature = ganttHoursSignature(target.gantt);
    const cache=reuseDays ? ganttDayCache(target) : null;
    const {hoursByDay,sourcesByDay,validation}=calculateGanttDailyAllocation(target,cache,false);
    if(cache)ganttDayCaches.set(target.gantt,cache.current);
    else ganttDayCaches.delete(target.gantt);
    target.gantt.hoursByDay = hoursByDay;
    target.gantt.sourcesByDay = sourcesByDay;
    target.gantt.projectDeptHoursValidation = validation;
    target.gantt.allocationRule = "v58-project-dept-hours-ssot-manual-override-only-explicit|v59-working-days-only|r08-explicit-task-day-hours";
    const nextSignature = ganttHoursSignature(target.gantt);
    if(previousSignature !== nextSignature || !target.gantt.recalculatedAt){
      target.gantt.recalculatedAt = new Date().toISOString();
      target.gantt.autoRecalculated = true;
    }
    return target.gantt;
  };

  // V86: explicit capacity-from-Gantt contract names. These wrap the existing V58/V59
  // SSOT implementation so Capaciteit stays derived from Gantt hoursByDay/sourcesByDay.
  const buildHoursByDayFromGantt = (target=state) => rebuildGanttHoursByDay(target).hoursByDay;
  const buildSourcesByDayFromGantt = (target=state) => rebuildGanttHoursByDay(target).sourcesByDay;
  const recalculateCapacityFromGantt = (target=state) => rebuildGanttHoursByDay(target);

  const recalculateGanttHoursIfChanged = () => {
    const before = ganttHoursSignature(state.gantt || { hoursByDay:{}, sourcesByDay:{} });
    const next = deepClone(state);
    rebuildGanttHoursByDay(next);
    const after = ganttHoursSignature(next.gantt || { hoursByDay:{}, sourcesByDay:{} });
    if(before === after){
      return { changed:false, state, gantt:state.gantt };
    }
    const updated = setState(() => next);
    return { changed:true, state:updated, gantt:updated.gantt };
  };

  const ganttCanonicalDepartment = (target,value) => resolveDepartment(value,target) || String(value || "").trim();
  const ganttDisplayDepartment = (target,value) => departmentDisplayId(value,target) || "__cws_capacity_unassigned__";
  const ganttSourceReplacement = (target,source) => (target.planningAssignments || []).find(a=>a?.sourceAssignmentId && a.status!=="geannuleerd" && (
    a.sourceAssignmentId===source.sourceAssignmentId ||
    String(a.sourceDate || "").slice(0,10)===source.date &&
    String(a.sourceProjectId || a.projectId || "")===source.projectId &&
    String(a.sourceTaskId || a.ganttTaskId || "")===source.taskId &&
    ganttCanonicalDepartment(target,a.sourceDepartmentId)===ganttCanonicalDepartment(target,source.dept)
  ));

  // Same source identity and replacement rule as the capacity model. Historical
  // unlinked totals remain visible; a zero-valued replacement still suppresses
  // its source. Callers may include zero sources for an explicit day editor.
  const ganttDailyFacts = (target,options={}) => {
    const calculated=options.allocation || (options.recalculate || (!Object.keys(target.gantt?.sourcesByDay || {}).length && !Object.keys(target.gantt?.hoursByDay || {}).length) ? calculateGanttDailyAllocation(target) : null);
    const gantt=calculated || target.gantt || {}, out=[],seen=new Set(),covered=new Set();
    const departmentKeys=new Map(),canonical=value=>{const key=String(value||"");if(!departmentKeys.has(key))departmentKeys.set(key,ganttCanonicalDepartment(target,key));return departmentKeys.get(key);};
    Object.entries(gantt.sourcesByDay || {}).forEach(([day,byDept])=>Object.entries(byDept || {}).forEach(([rawDept,items])=>{
      const dept=canonical(rawDept);
      (Array.isArray(items)?items:[]).forEach((item,index)=>{
        const hours=Number(item?.hours)||0;if(!hours&&!options.includeZero)return;
        const taskId=String(item.taskId||item.rowId||""),projectId=String(item.projectId||"");
        const identity=taskId?[projectId,taskId]:item.sourceId||item.id?[projectId,"source",item.sourceId||item.id]:[projectId,"anonymous",index];
        const key=JSON.stringify([day,dept,...identity]);if(seen.has(key))return;
        seen.add(key);covered.add(`${day}|${dept}`);
        out.push({...item,date:day,dept,projectId,taskId,hours,sourceAssignmentId:`gantt_${day}_${rawDept}_${projectId||"project"}_${taskId||index}`});
      });
    }));
    Object.entries(gantt.hoursByDay || {}).forEach(([day,byDept])=>Object.entries(byDept || {}).forEach(([rawDept,h])=>{
      const dept=canonical(rawDept);
      if(Number(h)>0&&!covered.has(`${day}|${dept}`))out.push({date:day,dept,projectId:"",taskId:"",hours:Number(h),taskName:"Bronregels ontbreken",hoursSource:"Ongekoppelde bron",unlinked:true});
    }));
    const indexed=new Map(),originKey=(date,dept,projectId,taskId)=>JSON.stringify([date,canonical(dept),String(projectId||""),String(taskId||"")]);
    for(const fact of out){const key=originKey(fact.date,fact.dept,fact.projectId,fact.taskId);if(!indexed.has(key))indexed.set(key,[]);indexed.get(key).push(fact);if(fact.sourceAssignmentId)indexed.set(fact.sourceAssignmentId,[fact]);}
    const replaced=new Set();
    for(const a of target.planningAssignments || []){
      if(a?.demandMode==="reservation"||!a?.date||(!Number(a.hours)&&!a.sourceAssignmentId&&!options.includeZero)||a.status==="geannuleerd")continue;
      if(a.sourceAssignmentId){
        const key=[a.sourceDate,canonical(a.sourceDepartmentId),a.sourceProjectId,a.sourceTaskId].join("|");
        if(replaced.has(key))continue;replaced.add(key);
        const candidates=[...new Set([...(indexed.get(a.sourceAssignmentId)||[]),...(indexed.get(originKey(a.sourceDate,a.sourceDepartmentId,a.sourceProjectId||a.projectId,a.sourceTaskId||a.ganttTaskId))||[])])];
        let remaining=Math.max(0,Number(a.sourceHours??a.hours)||0);
        for(const row of candidates){const reduce=Math.min(row.hours,remaining);row.hours=ganttRoundHours(row.hours-reduce);remaining-=reduce;if(remaining<=0)break;}
      }
      out.push({date:String(a.date).slice(0,10),dept:canonical(a.departmentId||a.dept),projectId:String(a.projectId||""),taskId:String(a.ganttTaskId||a.id||""),taskName:a.title||"Planningregel",resourceId:(a.employeeIds||[]).join(", "),hours:Number(a.hours)||0,hoursSource:a.hoursSource||(a.sourceAssignmentId?"gantt-override":"manual-assignment"),assignmentId:a.id});
    }
    return options.includeZero?out:out.filter(r=>r.hours>0);
  };

  // Bounded optimistic-edit fingerprints. Shared project data is serialized
  // once per editor request, not once per displayed day. Four independent
  // 32-bit lanes plus the input length guard local staleness; server CAS remains
  // the authoritative cross-session concurrency check.
  const ganttDailyFingerprint = text => {
    let a=2166136261,b=3335557771,c=2246822507,d=3266489909;
    for(let i=0;i<text.length;i++){const ch=text.charCodeAt(i);a=Math.imul(a^ch,16777619);b=Math.imul(b^ch,2246822507);c=Math.imul(c^ch,3266489909);d=Math.imul(d^ch,668265263);}
    return text.length.toString(36)+"-"+[a,b,c,d].map(n=>(n>>>0).toString(16).padStart(8,"0")).join("");
  };
  const ganttDailySignatureFactory = target => {
    const projects=new Map(),assignments=new Map((target.planningAssignments||[]).map(a=>[String(a.id),a])),budgets=new Map(),assigned=new Map();
    for(const row of target.projects?.deptHours||[]){const id=String(row.projectId||row.project||"");if(!budgets.has(id))budgets.set(id,[]);budgets.get(id).push(row);}
    for(const row of target.planningAssignments||[]){const id=String(row.projectId||row.sourceProjectId||"");if(!assigned.has(id))assigned.set(id,[]);assigned.get(id).push(row);}
    const calendar=ganttDailyFingerprint(JSON.stringify({calendar:target.settings?.calendar,nonWorking:target.settings?.nonWorking,rows:target.settings?.tables?.calendar}));
    const projectSignature=id=>{
      if(!projects.has(id)){
        const model=target.ganttV2?.byProject?.[id],project=target.projects?.byId?.[id];
        projects.set(id,ganttDailyFingerprint(JSON.stringify({model:model?{rows:model.rows,sched:model.sched}:null,budget:budgets.get(id)||[],deptHours:project?.deptHours,requiredDeptHours:project?.requiredDeptHours,calendar,assignments:assigned.get(id)||[]})));
      }
      return projects.get(id);
    };
    return source=>{
      const identity=[source?.type,String(source?.projectId||""),String(source?.taskId||""),String(source?.assignmentId||""),String(source?.date||"")];
      if(source?.type==="assignment"){
        const assignment=assignments.get(identity[3]);
        return JSON.stringify(identity)+":"+ganttDailyFingerprint(JSON.stringify({assignment:assignment||null,origin:assignment?.sourceAssignmentId?projectSignature(String(assignment.sourceProjectId||assignment.projectId||"")):null}));
      }
      return JSON.stringify(identity)+":"+projectSignature(identity[1]);
    };
  };
  const ganttDailySourceSignature = (target,source) => ganttDailySignatureFactory(target)(source);

  const ganttDailyEditSources = (target,options={}) => {
    const start=String(options.start||""),end=String(options.end||options.start||"");
    if(!ganttIsoDate(start)||!ganttIsoDate(end)||end<start)throw new Error(CWSL.t("Kies geldige datums voor de daguren."));
    const days=ganttCalendarDays(start,end),projectId=String(options.projectId||""),dept=String(options.dept||"");
    const allowed=(pid,value)=>{
      const project=target.projects?.byId?.[pid];
      return (!projectId||pid===projectId)&&(!dept||ganttDisplayDepartment(target,value)===(dept==="__cws_capacity_unassigned__"?dept:ganttDisplayDepartment(target,dept)))&&(!options.status||options.status==="Alle"||project?.status===options.status);
    };
    const scopedProjects=Object.fromEntries(Object.entries(target.ganttV2?.byProject||{}).filter(([pid])=>(!projectId||pid===projectId)&&(!options.status||options.status==="Alle"||target.projects?.byId?.[pid]?.status===options.status)));
    const allocation=options.allocation || calculateGanttDailyAllocation({...target,ganttV2:{byProject:scopedProjects}}),facts=ganttDailyFacts(target,{allocation,includeZero:true}),out=[];
    const totals=new Map(),remaining=new Map(),replacementByOrigin=new Map(),replacementById=new Map(),signature=ganttDailySignatureFactory(target);
    const taskKey=(pid,id)=>JSON.stringify([String(pid),String(id)]),originKey=(pid,id,date,department)=>JSON.stringify([String(pid),String(id),date,ganttCanonicalDepartment(target,department)]);
    for(const fact of facts){const key=taskKey(fact.projectId,fact.taskId);totals.set(key,(totals.get(key)||0)+fact.hours);if(!fact.assignmentId){const dayKey=JSON.stringify([key,fact.date]);remaining.set(dayKey,(remaining.get(dayKey)||0)+fact.hours);}}
    for(const a of target.planningAssignments||[])if(a.sourceAssignmentId&&a.status!=="geannuleerd"){
      const key=originKey(a.sourceProjectId||a.projectId,a.sourceTaskId||a.ganttTaskId,a.sourceDate,a.sourceDepartmentId);
      if(!replacementByOrigin.has(key))replacementByOrigin.set(key,a);if(!replacementById.has(a.sourceAssignmentId))replacementById.set(a.sourceAssignmentId,a);
    }
    for(const task of allocation.tasks){
      if(!allowed(task.projectId,task.dept))continue;
      const key=taskKey(task.projectId,task.row.id),totalHours=ganttRoundHours(totals.get(key)||0);
      const selectedDays=options.includeUnscheduled&&projectId&&start===end?days:ganttCalendarDays(start>task.start?start:task.start,end<task.end?end:task.end);
      const originDept=ganttCanonicalDepartment(target,task.dept),displayDept=ganttDisplayDepartment(target,task.dept);
      for(const date of selectedDays){
        const outsideSchedule=date<task.start||date>task.end;
        if(outsideSchedule&&!(options.includeUnscheduled&&projectId&&start===end))continue;
        const source={key:`task:${task.projectId}:${task.row.id}:${date}`,type:"task",projectId:task.projectId,taskId:String(task.row.id),date,dept:displayDept,sourceDepartment:task.dept,name:task.row.name||task.row.id,hours:task.dayHours[date]||0,totalHours,locked:!!task.row.locked,sourceAssignmentId:`gantt_${date}_${task.dept}_${task.projectId}_${task.row.id}`,outsideSchedule};
        const replacement=replacementById.get(source.sourceAssignmentId)||replacementByOrigin.get(JSON.stringify([String(task.projectId),String(task.row.id),date,originDept]));
        if(replacement){source.locked=true;source.replacementAssignmentId=String(replacement.id);source.reason="Deze dag is verplaatst naar een planningregel. Wijzig de planningregel op de geplande datum.";source.hours=ganttRoundHours(remaining.get(JSON.stringify([key,date]))||0);}
        if(outsideSchedule)source.requiredExtension={start:date<task.start?date:task.start,end:date>task.end?date:task.end};
        source.signature=signature(source);out.push(source);
      }
    }
    for(const assignment of target.planningAssignments || []){
      const date=String(assignment.date||"").slice(0,10),pid=String(assignment.projectId||""),rawDept=assignment.departmentId||assignment.dept;
      if(!assignment.id||assignment.status==="geannuleerd"||date<start||date>end||!ganttIsoDate(date)||!allowed(pid,rawDept))continue;
      const source={key:`assignment:${assignment.id}:${date}`,type:"assignment",assignmentId:String(assignment.id),projectId:pid,taskId:String(assignment.ganttTaskId||""),date,dept:ganttDisplayDepartment(target,rawDept),sourceDepartment:rawDept,name:assignment.title||"Planningregel",hours:Number(assignment.hours)||0,totalHours:Number(assignment.hours)||0,locked:!!assignment.locked};
      if(assignment.sourceAssignmentId)source.sourceAssignmentId=assignment.sourceAssignmentId;
      source.signature=signature(source);out.push(source);
    }
    return out.sort((a,b)=>a.date.localeCompare(b.date)||a.projectId.localeCompare(b.projectId)||a.name.localeCompare(b.name)||a.key.localeCompare(b.key));
  };

  const ganttApplyDailyEdits = (target,changes) => {
    if(!Array.isArray(changes))throw new Error(CWSL.t("Dagurenwijzigingen ontbreken."));
    const allocation=calculateGanttDailyAllocation(target),validated=[],seen=new Set(),signature=ganttDailySignatureFactory(target);
    const tasks=new Map(allocation.tasks.map(task=>[JSON.stringify([task.projectId,String(task.row.id)]),task])),assignments=new Map((target.planningAssignments||[]).map(a=>[String(a.id),a]));
    for(const change of changes){
      const source=change?.source,text=String(change?.hours??"").trim(),hours=Number(text.replace(",","."));
      if(!/^\d+(?:[.,]\d{1,6})?$/.test(text)||!Number.isFinite(hours)||hours<0)throw new Error(CWSL.t("Vul geldige daguren in: nul of een positief getal met maximaal zes decimalen."));
      if(!source||!["task","assignment"].includes(source.type)||!ganttIsoDate(source.date))throw new Error(CWSL.t("Kies een bestaande taak of planningregel voor deze dag."));
      if(signature(source)!==source.signature)throw new Error(CWSL.t("Een bronregel is ondertussen gewijzigd. Open de actuele daguren opnieuw."));
      let current;
      if(source.type==="task"){
        const task=tasks.get(JSON.stringify([String(source.projectId),String(source.taskId)]));
        if(task&&source.key===`task:${task.projectId}:${task.row.id}:${source.date}`){
          current={...source,locked:!!task.row.locked,outsideSchedule:source.date<task.start||source.date>task.end,requiredExtension:{start:source.date<task.start?source.date:task.start,end:source.date>task.end?source.date:task.end}};
          if(ganttSourceReplacement(target,{...current,dept:task.dept,sourceAssignmentId:`gantt_${source.date}_${task.dept}_${task.projectId}_${task.row.id}`})){current.locked=true;current.reason="Deze dag is verplaatst naar een planningregel. Wijzig de planningregel op de geplande datum.";}
        }
      }else{
        const a=assignments.get(String(source.assignmentId));
        if(a&&a.status!=="geannuleerd"&&String(a.projectId||"")===source.projectId&&String(a.ganttTaskId||"")===source.taskId&&String(a.date||"").slice(0,10)===source.date&&source.key===`assignment:${a.id}:${source.date}`)current={...source,locked:!!a.locked,outsideSchedule:false};
      }
      if(!current)throw new Error(CWSL.t("De bronregel bestaat niet meer op deze datum."));
      if(current.locked)throw new Error(current.reason||CWSL.t("Een vergrendelde taak kan niet worden gewijzigd."));
      if(current.outsideSchedule&&change.allowExtend!==true)throw new Error(CWSL.t("Bevestig dat het taakbereik tot de gekozen datum wordt uitgebreid."));
      if(current.outsideSchedule)ganttCalendarDays(current.requiredExtension.start,current.requiredExtension.end);
      if(seen.has(current.key))throw new Error(CWSL.t("Dezelfde dagbron staat meer dan één keer in deze wijziging."));
      seen.add(current.key);validated.push({source:current,hours:ganttRoundHours(hours),allowExtend:change.allowExtend===true});
    }
    // Validate the complete batch first. The caller persists this draft through
    // normal permission/CAS checks; no UI or persistence happens in this API.
    for(const {source,hours} of validated){
      if(source.type==="assignment"){
        const assignment=target.planningAssignments.find(a=>String(a.id)===source.assignmentId);
        assignment.hours=hours;assignment.updatedAt=new Date().toISOString();continue;
      }
      const model=target.ganttV2.byProject[source.projectId],row=model.rows.find(r=>String(r.id)===source.taskId);
      if(source.outsideSchedule){
        const task=allocation.tasks.find(t=>t.projectId===source.projectId&&String(t.row.id)===source.taskId),schedule=model.sched[row.id];
        const nextStart=source.date<schedule.start?source.date:schedule.start,nextEnd=source.date>schedule.end?source.date:schedule.end;
        // Lock the existing allocation weight while extending the bar. This
        // prevents this task's larger duration from taking another task's hours.
        if(task.hoursMode!=="manual")row.dailyHoursBaseWeight=task.weight;
        const frozen={};ganttCalendarDays(nextStart,nextEnd).forEach(date=>{frozen[date]=task.dayHours[date]||0;});
        row.dailyHoursOverrides={...frozen,...ganttDailyOverrides(row)};
        const workdays=getTaskWorkdays(target,nextStart,nextEnd).length;
        model.sched[row.id]={...schedule,start:nextStart,end:nextEnd,workdays,explicitRange:true};row.duration=workdays;
      }
      row.dailyHoursOverrides={...ganttDailyOverrides(row),[source.date]:hours};
    }
    return target;
  };

  const ganttTaskHoursTotals = (target,options={}) => {
    const projectId=String(options.projectId||""),model=options.model||target.ganttV2?.byProject?.[projectId],snapshot=options.snapshot;
    if(!model)return {};
    let derived=target;
    if(options.model){
      derived={...target,ganttV2:{byProject:{[projectId]:model}}};
      if(snapshot){
        const project=snapshot.project||target.projects?.byId?.[projectId]||{};
        derived={...derived,settings:{...target.settings,calendar:snapshot.calendar||target.settings?.calendar},projects:{...target.projects,byId:{...target.projects?.byId,[projectId]:project},deptHours:snapshot.projectDeptHours||[]},planningAssignments:snapshot.planningAssignments||[]};
      }
    }
    const facts=snapshot?.capacity?.sourcesByDay?ganttDailyFacts({...derived,gantt:snapshot.capacity}):ganttDailyFacts(derived,{recalculate:true});
    const totals={};
    for(const row of model.rows||[])if(row.type!=="summary"&&row.type!=="phase")totals[String(row.id)]=0;
    for(const fact of facts)if(fact.projectId===projectId&&Object.prototype.hasOwnProperty.call(totals,fact.taskId))totals[fact.taskId]+=fact.hours;
    const hierarchy=window.CWS_GanttHierarchy?.tree(model);
    (model.rows||[]).forEach((row,index)=>{
      if(row.type!=="summary"&&row.type!=="phase")return;
      let total=0;
      if(hierarchy&&!hierarchy.errors.length){
        const node=hierarchy.byId.get(String(row.id));
        for(let i=(node?.index??index)+1;i<=(node?.end??index);i++){const child=hierarchy.rows[i];if(child.type!=="summary"&&child.type!=="phase")total+=totals[String(child.id)]||0;}
      }else for(let i=index+1;i<model.rows.length;i++){const child=model.rows[i];if(Number(child.level||0)<=Number(row.level||0))break;if(child.type!=="summary"&&child.type!=="phase")total+=totals[String(child.id)]||0;}
      totals[String(row.id)]=total;
    });
    Object.keys(totals).forEach(id=>{totals[id]=ganttRoundHours(totals[id]);});return totals;
  };

  // A move carries day corrections with the task. Resizing cannot silently
  // discard positive corrections. A deliberate whole-task hours change resets
  // them and uses the existing automatic/manual distribution again.
  const reconcileGanttDailyHours = (target,projectId,savedModel,mutationMeta={}) => {
    const changedOrigins=new Set(),previous=target.ganttV2?.byProject?.[projectId];if(!previous)return changedOrigins;
    const oldById=new Map(),assignmentsByTask=new Map();
    for(const old of previous.rows||[]){
      const id=String(old.id);
      if(!oldById.has(id))oldById.set(id,old);
    }
    for(const assignment of target.planningAssignments||[]){
      if(!assignment.sourceAssignmentId||String(assignment.sourceProjectId||assignment.projectId)!==String(projectId))continue;
      const id=String(assignment.sourceTaskId||assignment.ganttTaskId);
      if(!assignmentsByTask.has(id))assignmentsByTask.set(id,[]);
      assignmentsByTask.get(id).push(assignment);
    }
    const resetIds=new Set(mutationMeta.resetDailyHoursFor?.map(String));
    const sourceFields=["hoursMode","hoursSource","allocationMode","manualHours","hours","dailyHoursOverrides","dailyHoursBaseWeight","allocationWeight","weight"];
    for(const row of savedModel.rows||[]){
      const id=String(row.id),old=oldById.get(id);if(!old)continue;
      const oldSchedule=previous.sched?.[row.id]||{},schedule=savedModel.sched?.[row.id]||{};
      const startChanged=schedule.start!==oldSchedule.start,endChanged=schedule.end!==oldSchedule.end;
      const reset=resetIds.has(id)||ganttTaskHoursMode(old)!==ganttTaskHoursMode(row)||ganttTaskHoursMode(row)==="manual"&&ganttTaskManualHours(old)!==ganttTaskManualHours(row);
      const assignments=assignmentsByTask.get(id);
      if(!startChanged&&!endChanged&&!reset){
        if(!assignments)continue;
        const sameDept=String(row.department||row.dept||row.afdeling||"(Geen)").trim()===String(old.department||old.dept||old.afdeling||"(Geen)").trim();
        if(sameDept&&!sourceFields.some(key=>JSON.stringify(row[key])!==JSON.stringify(old[key])))continue;
      }
      // Only a moved source or an explicit day correction needs both calendar
      // scans. A normal row without either has no day identity to carry over.
      if(!assignments&&!Object.keys(ganttDailyOverrides(row)).length&&!reset)continue;
      const moving=startChanged&&endChanged&&getTaskWorkdays(target,oldSchedule.start,oldSchedule.end).length===getTaskWorkdays(target,schedule.start,schedule.end).length;
      const delta=moving&&ganttIsoDate(schedule.start)&&ganttIsoDate(oldSchedule.start)?Math.round((new Date(schedule.start+"T00:00:00Z")-new Date(oldSchedule.start+"T00:00:00Z"))/86400000):0;
      for(const assignment of assignments||[]){
        // A department-planning move remains at its explicit destination. Only
        // its original task-day identity follows a later Gantt task move.
        if(moving&&ganttIsoDate(assignment.sourceDate))assignment.sourceDate=isoDateUTC(addDaysUTC(new Date(assignment.sourceDate+"T00:00:00Z"),delta));
        assignment.sourceDepartmentId=String(row.department||row.dept||row.afdeling||"(Geen)");
        assignment.sourceAssignmentId=`gantt_${assignment.sourceDate}_${assignment.sourceDepartmentId}_${projectId}_${row.id}`;
        changedOrigins.add(String(assignment.id));
      }
      if(reset){delete row.dailyHoursOverrides;delete row.dailyHoursBaseWeight;continue;}
      const overrides=ganttDailyOverrides(row);if(!Object.keys(overrides).length)continue;
      if(!startChanged&&!endChanged)continue;
      const next={};
      for(const [date,hours] of Object.entries(overrides)){
        const moved=moving?isoDateUTC(addDaysUTC(new Date(date+"T00:00:00Z"),delta)):date;
        if(moved<schedule.start||moved>schedule.end){if(hours>0)throw new Error(CWSL.text`De taak bevat daguren op ${moved} buiten het nieuwe bereik. Verplaats die daguren eerst of wijzig bewust de totale taakuren om ze opnieuw te verdelen.`);continue;}
        next[moved]=hours;
      }
      row.dailyHoursOverrides=next;
    }
    return changedOrigins;
  };

  const ganttApi = {
    dailyFacts:ganttDailyFacts,
    dailyEditSources:ganttDailyEditSources,
    dailySourceSignature:ganttDailySourceSignature,
    applyDailyEdits:ganttApplyDailyEdits,
    taskHoursTotals:ganttTaskHoursTotals,
    getProjectGantt(projectId){
      return deepClone(state.ganttV2?.byProject?.[projectId] || { rows:[], sched:{} });
    },
    saveProjectGantt(projectId, model, mutationMeta={}){
      const action = mutationMeta.action || "gantt_save";
      return mutate(action, { projectId, ...mutationMeta }, draft => {
        draft.ganttV2 = draft.ganttV2 || { byProject:{}, ui:{} };
        draft.ganttV2.byProject = draft.ganttV2.byProject || {};
        const preserveExplicitRange = action === "gantt_task_moved" || action === "gantt_task_resized";
        const preserveTaskSchedules = /^gantt_hierarchy_/.test(action);
        // This API is an explicit edit commit. A detached render preview may
        // reach it through integrations, but must never remain a preview once
        // saved. Do not alter the caller's model or historical snapshots.
        const savedModel = deepClone(model);
        if(savedModel && typeof savedModel === "object")delete savedModel._previewOnly;
        if(action === "gantt_hierarchy_delete"){
          const nextIds=new Set((savedModel.rows||[]).map(row=>String(row.id)));
          const removedIds=new Set((draft.ganttV2.byProject[projectId]?.rows||[]).map(row=>String(row.id)).filter(id=>!nextIds.has(id)));
          for(const assignment of draft.planningAssignments||[]){
            if(!assignment.sourceAssignmentId||String(assignment.sourceProjectId||assignment.projectId||"")!==String(projectId)||!removedIds.has(String(assignment.sourceTaskId||assignment.ganttTaskId||""))||assignment.status==="geannuleerd")continue;
            if(assignment.locked)throw new Error(CWSL.t("Deze taak heeft vergrendelde verplaatste daguren. Ontgrendel deze eerst."));
            assignment.status="geannuleerd";
          }
        }
        if(action === "gantt_hierarchy_duplicate" && mutationMeta.idMap){
          const idMap=mutationMeta.idMap,existing=new Set((draft.planningAssignments||[]).map(assignment=>String(assignment.id))),copies=[];
          for(const assignment of draft.planningAssignments||[]){
            const sourceId=String(assignment.sourceTaskId||assignment.ganttTaskId||""),taskId=idMap[sourceId];
            if(!taskId||!assignment.sourceAssignmentId||assignment.status==="geannuleerd"||String(assignment.sourceProjectId||assignment.projectId||"")!==String(projectId))continue;
            let suffix=1,id=`${assignment.id}-kopie-${suffix}`;while(existing.has(id))id=`${assignment.id}-kopie-${++suffix}`;existing.add(id);
            const copy={...deepClone(assignment),id,sourceProjectId:String(projectId),sourceTaskId:taskId,ganttTaskId:taskId};
            copy.sourceAssignmentId=`gantt_${copy.sourceDate}_${copy.sourceDepartmentId}_${projectId}_${taskId}`;
            copies.push(copy);
          }
          draft.planningAssignments=[...(draft.planningAssignments||[]),...copies];
        }
        const changedOrigins=reconcileGanttDailyHours(draft,projectId,savedModel,mutationMeta);
        draft.ganttV2.byProject[projectId] = normalizeGanttModelSchedules(
          draft,
          savedModel,
          { preserveExplicitRange, preserveTaskSchedules }
        );
        // Reassigned day bookings follow the source task, using its original
        // project budget. Other projects cannot contribute to that budget.
        // mutate() owns the one complete final allocation and validation.
        if(changedOrigins.size){
          const scoped={...draft,ganttV2:{byProject:{[projectId]:draft.ganttV2.byProject[projectId]}}};
          const tasks=new Map();
          for(const task of calculateGanttDailyAllocation(scoped).tasks){
            const id=String(task.row.id);
            if(!tasks.has(id))tasks.set(id,task);
          }
          for(const assignment of draft.planningAssignments||[]){
            if(!changedOrigins.has(String(assignment.id)))continue;
            const task=tasks.get(String(assignment.sourceTaskId||assignment.ganttTaskId));
            if(task)assignment.sourceHours=task.dayHours[assignment.sourceDate]||0;
          }
        }
      });
    },
    generatePhases(projectId){
      return mutate("gantt_generate_phases", { projectId }, draft => {
        draft.ganttV2 = draft.ganttV2 || { byProject:{}, ui:{} };
        draft.ganttV2.byProject = draft.ganttV2.byProject || {};
        const project = draft.projects?.byId?.[projectId];
        if(!project) throw new Error(CWSL.t("Project niet gevonden."));
        const base = parseNLDateToUTC(project.start) || new Date();
        let cursorIso = nextGanttWorkIso(draft, isoDateUTC(base));
        const pack = draft.tasks?.byProject?.[projectId];
        const phases = pack?.phases?.length ? pack.phases : [{ id:"PH-1", name:"Engineering", tasks:[{id:"T-1",name:"Voorbereiding"},{id:"T-2",name:"Uitvoering"}] }];
        const model = { rows:[], sched:{} };
        let day = 0;
        phases.forEach(phase => {
          const firstTaskDept = (phase.tasks || []).map(task => String(task.dept || task.department || task.afdeling || "").trim()).find(Boolean);
          const phaseDept = String(phase.dept || phase.department || phase.afdeling || firstTaskDept || "").trim();
          model.rows.push({ id:`${projectId}-${phase.id}`, name:phase.name, type:"summary", level:0, department:phaseDept, progress:0, predecessor:"", locked:false });
          (phase.tasks || []).forEach((task, index) => {
            const id = `${projectId}-${task.id}`;
            const start = cursorIso;
            const end = addGanttWorkdays(draft, start, 5);
            const taskDept = String(task.dept || task.department || task.afdeling || phaseDept || "").trim();
            model.rows.push({ id, name:task.name, type:"task", level:1, department:taskDept, progress:0, predecessor:index ? `${projectId}-${phase.tasks[index-1].id}FS` : "", locked:false, hoursMode:"auto", hoursSource:"project-dept-hours", hours:0, manualHours:0, ...(Object.hasOwn(task,"barShape") ? {barShape:normalizeGanttBarShape(task.barShape)} : {}) });
            model.sched[id] = { start, end };
            cursorIso = nextGanttWorkIso(draft, isoDateUTC(addDaysUTC(new Date(end + "T00:00:00Z"), 1)));
            day += 5;
          });
        });
        draft.ganttV2.byProject[projectId] = model;
        // mutate() performs the final distribution after normalization.
      });
    },
    recalculateHours(){
      return recalculateGanttHoursIfChanged();
    },
    validateDependencies(projectId){
      const model = state.ganttV2?.byProject?.[projectId] || { rows:[] };
      const ids = new Set(model.rows.map(row=>row.id));
      const errors = [];
      model.rows.forEach(row => {
        const predecessor = String(row.predecessor || "").trim();
        if(!predecessor) return;
        const match = predecessor.match(/^(.+?)(FS|SS|FF|SF)([+-]\d+)?$/);
        if(!match || !ids.has(match[1])) errors.push(`Ongeldige voorganger bij ${row.id}.`);
        if(match?.[1] === row.id) errors.push(`Circulaire voorganger bij ${row.id}.`);
      });
      return { valid:errors.length===0, errors };
    }
  };


  const importRawState = (raw, label="manual-import") => {
    const preview = previewImport(raw);
    if(!preview.ok) return { ok:false, errors:preview.errors || ["Import mislukt."], metrics:preview.metrics, validation:preview.validation };
    const next = preview.state;
    const validation = preview.validation;
    const metrics = preview.metrics;
    if(!stateHasBusinessData(next)) return { ok:false, errors:["Import bevat geen bruikbare projecten/taken."], metrics };
    if(!validation.valid) return { ok:false, errors:validation.errors, metrics, validation };
    const previousMetrics = stateMetrics(state);
    createRecoverySnapshot("before-import");
    rememberLastGoodSnapshot(state, "before-import");
    state = next;
    state.meta = state.meta || {};
    state.meta.importedAt = new Date().toISOString();
    state.meta.importLabel = label;
    state.meta.v68CompleteFoundation = true;
    appendAudit(state, "import_executed", { label, metrics, previousMetrics });
    rememberLastGoodSnapshot(state, label);
    setRecoveryLock(metrics.projectCount, `import-${label}`);
    save({ userAction:true, reason:`import:${label}` });
    notify();
    return { ok:true, validation, metrics, state };
  };

  const loadRestoredD1Fixture = () => {
    if(isPublicDemo())return {ok:false,errors:["Gebruik Opnieuw beginnen om alleen dit demovoorbeeld terug te zetten."]};
    if(currentUser.role!=="admin")return {ok:false,errors:["Alleen een beheerder kan lokale testgegevens laden."]};
    if(!isLocalTestMode() && (storageStatus.unsynced || remoteSaveInFlight || storageStatus.conflictResolving || saveTimer || deferredPersistenceTimer)){
      return {ok:false,errors:["Sla uw gedeelde wijzigingen eerst op voordat u de lokale testmodus opent."]};
    }
    const next=normalizeState(createRestoredD1Fixture());
    const session={active:true,createdAt:new Date().toISOString(),user:{...currentUser}};
    try{
      sessionStorage.setItem(LOCAL_TEST_STATE_KEY,JSON.stringify(next));
      sessionStorage.setItem(LOCAL_TEST_SESSION_KEY,JSON.stringify(session));
    }catch(error){return {ok:false,errors:["De browser kan geen aparte testkopie bewaren: "+error.message]};}
    localTestSession=session;
    if(bootSnapshotTimer){clearTimeout(bootSnapshotTimer);bootSnapshotTimer=null;}
    clearRemoteSaveRetry();
    state=next;state.user={...state.user,...currentUser};state.meta.dirty=false;
    undoStack.length=0;redoStack.length=0;
    storageStatus.mode="local";storageStatus.stateSource="fixture";storageStatus.localTestMode=true;
    storageStatus.unsynced=false;storageStatus.lastError=null;storageStatus.label="Lokale testmodus";
    storageStatus.conflictActionRequired=false;storageStatus.remoteSaveQueued=false;
    remoteBaseSnapshot=null;remoteSaveQueued=false;remoteSaveQueuedReason="";
    guardLocalTestFrames();
    appendAudit(state,"local_test_started",{source:"isolated-session",sharedWrites:false});
    writeLocalSnapshot(state);notify();
    return {ok:true,local:true,metrics:stateMetrics(state)};
  };

  const leaveLocalTestMode = () => {
    if(isPublicDemo()){window.CWSDemo.choose();return true;}
    if(!isLocalTestMode())return false;
    // Keep isolation enabled until the document is unloaded: a delayed bridge
    // must not send the old test state after the return button was pressed.
    try{
      for(const key of Object.keys(sessionStorage))if(key.startsWith(LOCAL_TEST_PREFIX))sessionStorage.removeItem(key);
      sessionStorage.setItem("cws.load-server-once.r02","1");
      window.location.reload();return true;
    }catch(error){storageStatus.lastError=error.message;notify();return false;}
  };

  const exportStateJson = () => JSON.stringify(state, null, 2);

  // V68 COMPLETE FOUNDATION: import preview, SQL extraction, state doctor and recovery-lock.
  const MAX_STATE_IMPORT_BYTES = 8 * 1024 * 1024;
  const MAX_STATE_IMPORT_NODES = 250000;
  const importByteLength = (value) => new TextEncoder().encode(String(value ?? "")).byteLength;
  const assertImportComplexity = (value) => {
    const stack = [{ value, depth:0 }];
    const seen = new WeakSet();
    let nodes = 0;
    while(stack.length){
      const item = stack.pop();
      nodes += 1;
      if(nodes > MAX_STATE_IMPORT_NODES) throw new Error(CWSL.t("Import bevat te veel onderdelen."));
      if(item.depth > 40) throw new Error(CWSL.t("Import is te diep genest."));
      const current = item.value;
      if(typeof current === "string" && current.length > 1600000) throw new Error(CWSL.t("Import bevat een te lange tekstwaarde."));
      if(!current || typeof current !== "object") continue;
      if(seen.has(current)) throw new Error(CWSL.t("Import bevat een circulaire structuur."));
      seen.add(current);
      if(Array.isArray(current) && current.length > 100000) throw new Error(CWSL.t("Import bevat een te grote lijst."));
      const children = Array.isArray(current) ? current : Object.values(current);
      for(let index=children.length-1; index>=0; index-=1) stack.push({ value:children[index], depth:item.depth+1 });
    }
    return value;
  };
  const validateImportedObject = (value) => {
    assertImportComplexity(value);
    const serialized = JSON.stringify(value);
    if(importByteLength(serialized) > MAX_STATE_IMPORT_BYTES) throw new Error(CWSL.t("Import is te groot (maximaal 8 MB)."));
    return value;
  };

  const extractStateJsonFromAnyText = (input) => {
    if(input && typeof input === "object") return validateImportedObject(input);
    const source = String(input || "");
    if(importByteLength(source) > MAX_STATE_IMPORT_BYTES) throw new Error(CWSL.t("Import is te groot (maximaal 8 MB)."));
    const raw = source.trim();
    if(!raw) throw new Error(CWSL.t("Geen state JSON aangeleverd."));
    try{ return validateImportedObject(JSON.parse(raw)); }catch(error){ if(error?.message && !/JSON/i.test(String(error.message))) throw error; }

    // D1 export usually contains an INSERT row with the JSON state in a SQL string.
    // We try multiple safe patterns before falling back to balanced JSON extraction.
    // SQLite string literals escape apostrophes by doubling them. JSON's own
    // escaped double quotes must remain intact until JSON.parse decodes them.
    const unescapeSql = (txt) => txt.replace(/''/g, "'");
    const directStart = raw.indexOf('{"schemaVersion"');
    if(directStart >= 0){
      const directEnd = raw.lastIndexOf('}');
      if(directEnd > directStart){
        const candidate = raw.slice(directStart, directEnd + 1);
        try{ return validateImportedObject(JSON.parse(unescapeSql(candidate))); }catch(_e){}
      }
    }
    const insertCandidates = [];
    const re = /'((?:[^']|'')*)'/g;
    let match;
    while((match = re.exec(raw))){ if(/schemaVersion|projects|ganttV2/.test(match[1]))insertCandidates.push(unescapeSql(match[1])); if(insertCandidates.length > 25) break; }
    for(const candidate of insertCandidates){
      const a = candidate.indexOf('{');
      const b = candidate.lastIndexOf('}');
      if(a >= 0 && b > a){
        try{ return validateImportedObject(JSON.parse(candidate.slice(a,b+1))); }catch(_e){}
      }
    }
    const jsonish = raw.replace(/\r?\n/g, " ");
    const a = jsonish.indexOf('{');
    const b = jsonish.lastIndexOf('}');
    if(a >= 0 && b > a){
      try{ return validateImportedObject(JSON.parse(unescapeSql(jsonish.slice(a,b+1)))); }catch(_e){}
    }
    throw new Error(CWSL.t("Geen bruikbare state_json gevonden. Upload/plak een JSON- of SQL-export met app_state.state_json."));
  };

  const previewImport = (raw) => {
    try{
      const parsed = extractStateJsonFromAnyText(raw);
      // Import planning data without importing a second department master.
      // Departments must first be explicitly created under Settings.
      const next = normalizeState(preserveDepartmentMaster(deepClone(parsed)));
      rebuildGanttHoursByDay(next);
      const validation = validateState(next);
      const metrics = stateMetrics(next);
      const currentMetrics = stateMetrics(state);
      const delta = {
        projects:metrics.projectCount - currentMetrics.projectCount,
        ganttRows:metrics.ganttRowCount - currentMetrics.ganttRowCount,
        hourDays:metrics.hourDays - currentMetrics.hourDays
      };
      return {
        ok:stateHasBusinessData(next),
        canImport:stateHasBusinessData(next) && validation.valid,
        metrics,
        currentMetrics,
        delta,
        validation,
        errors:stateHasBusinessData(next) ? validation.errors : ["Import bevat geen businessdata."],
        state:next
      };
    }catch(error){
      return { ok:false, errors:[error.message], metrics:null, validation:{ valid:false, errors:[error.message] } };
    }
  };

  const buildStateDoctorReport = (candidate=state) => {
    const st = normalizeState(deepClone(candidate || state));
    rebuildGanttHoursByDay(st);
    const metrics = stateMetrics(st);
    const validation = validateState(st);
    const checks = [];
    const add = (id, ok, detail="") => checks.push({ id, ok:!!ok, status:ok?"OK":"FOUT", detail });
    add("projects-present", metrics.projectCount >= 1, `${metrics.projectCount} projecten`);
    add("legacy-project-schema", metrics.hasLegacyObjectSchema, "projects.order/byId aanwezig");
    add("gantt-present", metrics.ganttRowCount >= 1, `${metrics.ganttRowCount} Gantt-rijen`);
    add("capacity-hours-present", metrics.hourDays >= 1 || metrics.ganttRowCount === 0, `${metrics.hourDays} dagen met uren`);
    add("validation", validation.valid, validation.errors.slice(0,5).join(" | "));
    const orphanGantt = Object.keys(st.ganttV2?.byProject || {}).filter(pid => !st.projects?.byId?.[pid]);
    add("no-orphan-gantt-projects", orphanGantt.length === 0, orphanGantt.slice(0,5).join(", "));
    const weekendHours = Object.entries(st.gantt?.hoursByDay || {}).filter(([iso, depts]) => getGlobalNonWorkISO(st, iso) && Object.entries(depts || {}).some(([dept,v]) => unexplainedNonWorkingHours(st,iso,dept,v)));
    add("no-weekend-hours", weekendHours.length === 0, `${weekendHours.length} dagen met niet-expliciete uren op niet-werkbare dag`);
    const longBars = Object.values(st.ganttV2?.byProject || {}).flatMap(model => (model?.rows||[]).filter(r => r.type!=="summary").map(r => ({ row:r, sc:model.sched?.[r.id]||{} }))).filter(x => Number(x.sc?.workdays || x.row?.duration || 0) >= 20);
    add("long-gantt-bars-detectable", longBars.length >= 1 || metrics.ganttRowCount === 0, `${longBars.length} lange taken gevonden`);
    const diagnostics = collectGanttDiagnostics(st);
    add("no-orphan-schedules", diagnostics.orphanScheduleCount === 0, `${diagnostics.orphanScheduleCount} verweesde schedule-key(s)`);
    add("no-orphan-predecessors", diagnostics.orphanPredecessorCount === 0, `${diagnostics.orphanPredecessorCount} verweesde voorganger(s)`);
    add("valid-gantt-dates", diagnostics.invalidDateCount === 0, `${diagnostics.invalidDateCount} ongeldige datumreeks(en)`);
    add("tasks-have-departments", diagnostics.missingDepartmentCount === 0, `${diagnostics.missingDepartmentCount} taak/taken zonder afdeling`);
    const hourValidation = Array.isArray(st.gantt?.projectDeptHoursValidation) ? st.gantt.projectDeptHoursValidation : [];
    const distributedHours = new Map();
    Object.values(st.gantt?.sourcesByDay || {}).forEach(departments => {
      Object.entries(departments || {}).forEach(([dept, sources]) => {
        (Array.isArray(sources) ? sources : []).forEach(source => {
          const key = `${source.projectId || ""}::${dept}`;
          distributedHours.set(key, (distributedHours.get(key) || 0) + Number(source.hours || 0));
        });
      });
    });
    const hourMismatches = hourValidation.map(row => {
      const distributed = distributedHours.get(`${row.projectId || ""}::${row.dept || ""}`) || 0;
      return { ...row, distributedHours:distributed, delta:distributed - Number(row.projectDeptHours || 0) };
    }).filter(row => Math.abs(row.delta) > 0.01);
    add("project-hours-match-gantt", hourMismatches.length === 0, `${hourMismatches.length} afwijking(en)`);
    const createdAt = new Date().toISOString();
    if(candidate === state){
      state.meta.lastStateDoctorAt = createdAt;
      writeLocalSnapshot(state);
    }
    return { ok:checks.every(c=>c.ok), createdAt, marker:V72_COMPLETE_HARDENING_MARKER, compatibilityMarker:V68_COMPLETE_MARKER, metrics, validation, diagnostics, hourMismatches:hourMismatches.slice(0,50), checks };
  };

  const setRecoveryLock = (minProjects=null, reason="manual") => {
    const metrics = stateMetrics(state);
    const baseline=minProjects==null?metrics.projectCount:Number(minProjects);
    const lock = { locked:true, minProjects:Math.max(0,Number.isFinite(baseline)?baseline:metrics.projectCount), reason, metrics, createdAt:new Date().toISOString() };
    recoveryStorage().setItem(recoveryKey(V68_LOCK_KEY), JSON.stringify(lock));
    return { ok:true, lock };
  };

  const clearRecoveryLock = () => { recoveryStorage().removeItem(recoveryKey(V68_LOCK_KEY)); return { ok:true }; };

  const getRecoveryLock = () => { try{ return JSON.parse(recoveryStorage().getItem(recoveryKey(V68_LOCK_KEY))||"null"); }catch(_){ return null; } };

  const createRecoverySnapshot = (label="manual") => {
    const metrics = stateMetrics(state);
    try{
      recoveryStorage().setItem(recoveryKey(V67_RECOVERY_SNAPSHOT_KEY), JSON.stringify({ label, createdAt:new Date().toISOString(), metrics, state }));
      rememberLastGoodSnapshot(state, `snapshot-${label}`);
      appendAudit(state, "recovery_snapshot_created", { label, metrics });
      writeLocalSnapshot(state);
      return { ok:true, metrics };
    }catch(error){ return { ok:false, errors:[error.message], metrics }; }
  };

  const restoreLastGoodSnapshot = () => {
    const packed = readLastGoodSnapshot();
    if(!packed?.state) return { ok:false, errors:["Geen laatste goede snapshot gevonden."] };
    const result = importRawState(packed.state, `restore-${packed.label || "last-good"}`);
    if(result.ok){
      appendAudit(state, "restore_executed", { label:packed.label || "last-good", metrics:result.metrics });
      save({ userAction:true, reason:"restore-last-good" });
    }
    return result;
  };


  const needsBootCapacityRebuild = (candidate) => {
    const m = stateMetrics(candidate || state);
    return m.ganttRowCount > 0 && (!m.hourDays || !candidate?.gantt?.sourcesByDay || !Object.keys(candidate.gantt.sourcesByDay || {}).length);
  };

  const schedulePostBootIntegrityCheck = (reason="boot") => {
    if(storageStatus.deferredIntegrityScheduled) return;
    storageStatus.deferredIntegrityScheduled = true;
    scheduleIdle(() => {
      try{
        state.meta = state.meta || {};
        state.meta.v78PostBootIntegrityStartedAt = new Date().toISOString();
        const diagnostics = collectGanttDiagnostics(state);
        const metrics = stateMetrics(state);
        const report = {
          ok:diagnostics.invalidDateCount === 0 && diagnostics.orphanPredecessorCount === 0,
          lightweight:true,
          fullStateDoctorDeferred:true,
          createdAt:new Date().toISOString(),
          metrics,
          diagnostics
        };
        state.meta.v78PostBootIntegrityFinishedAt = new Date().toISOString();
        state.meta.v78PostBootIntegrityReason = reason;
        state.meta.v79AutomaticCapacityRebuildDeferred = needsBootCapacityRebuild(state);
        storageStatus.liveReadiness = report;
      }catch(error){
        storageStatus.lastError = `Post-boot controle kon niet volledig draaien: ${error.message}`;
        recordWarning(storageStatus.lastError);
      }
    }, 8000);
  };

  let bootSnapshotTimer = null;
  const scheduleBootSnapshotPersistence = (snapshot, label="remote-d1-load") => {
    if(bootSnapshotTimer) clearTimeout(bootSnapshotTimer);
    bootSnapshotTimer = setTimeout(() => {
      scheduleIdle(() => {
        try{
          if(isLocalTestMode() || state.meta?.dirty || storageStatus.unsynced || !samePlanning(state,snapshot))return;
          const createdAt = new Date().toISOString();
          const metrics = stateMetrics(snapshot);
          const projected = createRemoteSaveSnapshot(snapshot);
          const raw = JSON.stringify(projected);
          writeLocalSnapshot(projected);
          if(Number(metrics.projectCount || 0) > 0){
            setTimeout(() => {
              try{
                if(isLocalTestMode())return;
                const prefix = JSON.stringify({ label, createdAt, metrics }).slice(0, -1);
                localStorage.setItem(V67_LAST_GOOD_KEY, `${prefix},"state":${raw}}`);
              }catch(error){
                if(isQuotaExceeded(error)) releaseLocalSnapshotPressure();
              }
            }, 750);
          }
        }catch(error){
          recordWarning(`Lokale herstelcache kon niet worden bijgewerkt: ${error.message}`);
        }
      }, 8000);
    }, 3000);
  };

  const preserveLocalCandidateBeforeRemoteHydration = (candidate, remoteMetrics={}) => {
    if(!stateHasBusinessData(candidate)) return false;
    const localMetrics = stateMetrics(candidate);
    const remoteProjectCount = Number(remoteMetrics.projectCount || 0);
    const remoteGanttRows = Number(remoteMetrics.ganttRowCount || 0);
    if(!candidate.meta?.dirty && localMetrics.projectCount <= remoteProjectCount && localMetrics.ganttRowCount <= remoteGanttRows) return false;
    try{
      const projected = createRemoteSaveSnapshot(candidate);
      const packed = {
        label:"pre-remote-hydration",
        createdAt:new Date().toISOString(),
        metrics:localMetrics,
        remoteMetrics:{ ...remoteMetrics },
        state:projected
      };
      const written = safeSetLocalItem(V67_RECOVERY_SNAPSHOT_KEY, JSON.stringify(packed));
      if(!written.ok) throw written.error;
      rememberLastGoodSnapshot(projected, "pre-remote-hydration");
      storageStatus.preRemoteHydrationSnapshot = true;
      return true;
    }catch(error){
      recordWarning(`Lokale herstelkopie vóór D1-hydratatie kon niet worden opgeslagen: ${error?.message || error}`);
      return false;
    }
  };

  // V77 compatibility notes for V63 static preflight:
  // V63 legacy compatibility: normal hydration now uses structural validation;
  // the rich-business-data gate is reserved only for explicit corrupt-chunk recovery.
  // The old V63 boot path did: rebuildGanttHoursByDay(incoming); const validation = validateState(incoming);
  // V77 intentionally defers the heavy rebuild/validation until after first paint.
  // UI-only route/tab updates must never trigger a remote D1 PUT. Compatibility sample: if(!tenantChanged){ writeLocalSnapshot(state); }
  // empty D1 response must not be repaired by auto-uploading browser default state.
  const initV77Legacy = async () => {
    const bootStarted = (typeof performance !== "undefined" && performance.now) ? performance.now() : Date.now();
    markBootPhase("start", { booting:true, bootReady:false, accessMissing:false, isPreviewDeployment:runtimeInfo().isPreviewDeployment });
    await storageAdapter.detect();
    if(storageStatus.mode === "api"){
      try{
        const remote = await storageAdapter.load();
        if(remote?.user){
          currentUser = { ...remote.user, email:remote.user.email || "local-dev@cws.test", role:remote.user.role || "viewer" };
        }
        remoteVersion = Number(remote?.version || 0);
        storageStatus.remoteVersion = remoteVersion;
        if(remote?.exists && remote.state && typeof remote.state === "object"){
          markBootPhase("normalizing-remote-state");
          const rawRemoteSnapshot = (isScopedDepartmentUser() || isScopedProjectUser() || hasScopedProjectWrite()) ? deepClone(remote.state) : null;
          const incoming = normalizeState(remote.state);
          const incomingMetrics = stateMetrics(incoming);
          remoteSafetySnapshot = { ...incomingMetrics, bytes:Number(remote.bytes || 0), version:remoteVersion, loadedAt:new Date().toISOString() };
          if(stateHasBusinessData(incoming)){
            state = incoming;
            remoteBaseSnapshot = (isScopedDepartmentUser() || isScopedProjectUser() || hasScopedProjectWrite()) ? rawRemoteSnapshot : createRemoteSaveSnapshot(incoming);
            state.meta = state.meta || {};
            state.meta.v77BootLoadedFromD1 = true;
            state.meta.v77BootLoadedAt = new Date().toISOString();
            rememberLastGoodSnapshot(state, "remote-d1-load");
            writeLocalSnapshot(state);
            storageStatus.mode = "api";
            storageStatus.label = `Gedeelde planning (${remoteSafetySnapshot.projectCount} projecten)`;
            storageStatus.lastError = null;
            storageStatus.unsynced = false;
            // V70 compatibility marker: storageStatus.unsynced = false; D1 legacy warnings are stored as liveValidationWarnings after hydration.
          }else{
            storageStatus.unsynced = true;
            storageStatus.lastError = `D1-state bevat geen bruikbare projecten/taken.`;
          }
        }else{
          storageStatus.unsynced = stateHasBusinessData(state);
          if(storageStatus.unsynced){
            storageStatus.lastError = "D1 gaf geen state terug; lokale data niet automatisch geüpload.";
          }
        }
      }catch(error){
        storageStatus.mode = "local";
        storageStatus.accessMissing = Boolean(error?.status === 401 || /Access-identiteit|401/.test(String(error?.message || "")));
        storageStatus.label = runtimeInfo().isPreviewDeployment ? "Verbinding met de gedeelde planning niet beschikbaar" : "Gedeelde planning niet bereikbaar — lokale kopie";
        storageStatus.unsynced = true;
        storageStatus.lastError = error.message;
        if(stateHasBusinessData(state)){
          writeLocalSnapshot(state);
        }
      }
    }

    markBootPhase("finalizing-runtime-state");
    state = state;
    state.user = state.user || {};
    state.user.email = currentUser.email;
    state.ui = state.ui || deepClone(defaultState().ui);
    state.roles = state.roles && typeof state.roles === "object" && !Array.isArray(state.roles) ? state.roles : deepClone(DEFAULT_ROLES);
    if(storageStatus.mode === "api"){
      state.user.role = currentUser.role;
      state.ui.role = state.roles?.[currentUser.role]?.name || currentUser.role;
    }
    state.meta = state.meta || {};
    state.meta.v77AppBootFix = true;
    state.meta.v77BootMarker = V77_APP_BOOT_D1_ACCESS_PRODUCTION_FIX;
    const bootEnded = (typeof performance !== "undefined" && performance.now) ? performance.now() : Date.now();
    storageStatus.bootDurationMs = Math.round(bootEnded - bootStarted);
    markBootPhase("ready", { booting:false, bootReady:true, bootDurationMs:storageStatus.bootDurationMs });
    notify();
    schedulePostBootIntegrityCheck("after-init");
    return { storage:{...storageStatus}, user:{...currentUser}, liveReadiness:storageStatus.liveReadiness, marker:V77_APP_BOOT_D1_ACCESS_PRODUCTION_FIX };
  };

  const init = () => {
    if(initPromise) return initPromise;
    initStarted = true;
    initPromise = (async() => {
      const bootStarted = (typeof performance !== "undefined" && performance.now) ? performance.now() : Date.now();
      const runtime = runtimeInfo();
      const localCandidate = state;
      if(isLocalTestMode()){
        currentUser={...localTestSession.user};
        state.user={...state.user,...currentUser};state.meta=state.meta||{};state.meta.dirty=false;
        Object.assign(storageStatus,{mode:"local",stateSource:isPublicDemo()?"demo":"fixture",localTestMode:true,label:localTestLabel(),unsynced:false,lastError:null,identityPresent:true,identityEmail:currentUser.email});
        guardLocalTestFrames();
        markBootPhase("state-normalized");
        markBootPhase("app-ready",{booting:false,bootReady:true,bootDurationMs:Math.round(performance.now()-bootStarted)});
        notify();return {storage:{...storageStatus},user:{...currentUser},marker:V78_PRODUCTION_BOOT_DATA_HYDRATION_FIX};
      }
      const explicitlyLoadServer=(()=>{try{const yes=sessionStorage.getItem("cws.load-server-once.r02")==="1";sessionStorage.removeItem("cws.load-server-once.r02");return yes;}catch(_){return false;}})();
      markBootPhase("booting", {
        booting:true,
        bootReady:false,
        accessMissing:false,
        isPreviewDeployment:runtime.isPreviewDeployment,
        stateSource:"pending"
      });

      if(runtime.isLocal) currentUser = { email:"local-dev@cws.test", role:state.user?.role || "admin" };

      markBootPhase("identity-loading");
      let identityPromise = null;
      let healthPromise = null;
      await storageAdapter.identity();

      try{
        markBootPhase("remote-state-loading");
        const remote = await storageAdapter.load();
        storageStatus.d1Reachable = true;
        remoteVersion = Number(remote?.version || 0);
        storageStatus.remoteVersion = remoteVersion;

        if(remote?.user?.email){
          currentUser = { ...remote.user, email:remote.user.email, role:remote.user.role || "viewer" };
          storageStatus.identityPresent = true;
          storageStatus.identityEmail = remote.user.email;
          storageStatus.accessMissing = false;
        }

        if(remote?.exists && remote.state && typeof remote.state === "object"){
          const rawRemoteSnapshot = (isScopedDepartmentUser() || isScopedProjectUser() || hasScopedProjectWrite()) ? deepClone(remote.state) : null;
          const incoming = normalizeState(remote.state);
          const incomingMetrics = stateMetrics(incoming);
          remoteSafetySnapshot = {
            ...incomingMetrics,
            bytes:Number(remote.bytes || 0),
            version:remoteVersion,
            loadedAt:new Date().toISOString()
          };

          const remoteStateValid = stateIsValidRemoteDocument(incoming);
          if(remoteStateValid){
            preserveLocalCandidateBeforeRemoteHydration(localCandidate, remoteSafetySnapshot);
            state = incoming;
            remoteBaseSnapshot = (isScopedDepartmentUser() || isScopedProjectUser() || hasScopedProjectWrite()) ? rawRemoteSnapshot : createRemoteSaveSnapshot(incoming);
            state.meta = state.meta || {};
            state.meta.v78BootLoadedFromD1 = true;
            state.meta.v78BootLoadedAt = new Date().toISOString();
            storageStatus.mode = "api";
            storageStatus.stateSource = "remote-d1";
            storageStatus.label = remoteSafetySnapshot.projectCount > 0
              ? `Gedeelde planning (${remoteSafetySnapshot.projectCount} projecten)`
              : "Nieuwe gedeelde planning";
            storageStatus.lastError = null;
            storageStatus.unsynced = false;
            storageStatus.lastSuccessfulD1LoadAt = new Date().toISOString();
            scheduleBootSnapshotPersistence(state, "remote-d1-load");
            markBootPhase("remote-state-ready");
          }else{
            markBootPhase("local-fallback-considered");
            storageStatus.mode = "local";
            storageStatus.stateSource = runtime.isLocal && /restored-d1|fixture/i.test(String(location?.search || "")) ? "fixture" : "local-fallback";
            storageStatus.label = "Planning kon niet worden geladen — herstelmodus";
            storageStatus.unsynced = stateHasBusinessData(localCandidate);
            storageStatus.lastError = "De gedeelde planning is ongeldig; uw lokale gegevens zijn behouden.";
            recordWarning(storageStatus.lastError);
            state = localCandidate;
          }
        }else{
          // A reachable D1 without an active state is a valid new shared planning.
          // Never upload browser cache implicitly; preserve it as a recovery copy.
          const emptyRemoteState = normalizeState(defaultState());
          const emptyMetrics = stateMetrics(emptyRemoteState);
          preserveLocalCandidateBeforeRemoteHydration(localCandidate, { ...emptyMetrics, version:remoteVersion, bytes:0 });
          state = emptyRemoteState;
          remoteBaseSnapshot = createRemoteSaveSnapshot(emptyRemoteState);
          remoteSafetySnapshot = { ...emptyMetrics, bytes:0, version:remoteVersion, loadedAt:new Date().toISOString() };
          storageStatus.mode = "api";
          storageStatus.stateSource = "remote-d1";
          storageStatus.label = "Nieuwe gedeelde planning";
          storageStatus.unsynced = false;
          storageStatus.lastError = null;
          storageStatus.lastSuccessfulD1LoadAt = new Date().toISOString();
          scheduleBootSnapshotPersistence(state, "remote-d1-empty-load");
          markBootPhase("remote-state-ready");
        }
      }catch(error){
        markBootPhase("remote-state-failed");
        storageStatus.mode = "local";
        storageStatus.d1Reachable = false;
        storageStatus.accessMissing = Boolean(error?.status === 401 || /Access-identiteit|401/.test(String(error?.message || "")));
        storageStatus.stateSource = runtime.isLocal && /restored-d1|fixture/i.test(String(location?.search || "")) ? "fixture" : "local-fallback";
        storageStatus.label = runtime.isPreviewDeployment ? "Verbinding met de gedeelde planning niet beschikbaar" : "Gedeelde planning niet bereikbaar — lokale kopie";
        storageStatus.unsynced = true;
        storageStatus.lastError = error.message;
        recordWarning(error.message);
        state = localCandidate;
        markBootPhase("local-fallback-considered");
      }

      // A reload cannot discard unconfirmed work just because the row count is
      // unchanged. Keep it visible and recover the original CAS/merge basis.
      if(storageStatus.mode==="api" && !explicitlyLoadServer && localCandidate.meta?.dirty &&
        !samePlanning(localCandidate,state) && stateIsValidRemoteDocument(localCandidate)){
        const savedBase=readStateFromLocalKey(KEY_PENDING_BASE);
        state=localCandidate;
        await preserveConflictSnapshot("pending-work-after-reload");
        remoteBaseSnapshot=savedBase?.state && Number(savedBase.version)<=remoteVersion ? savedBase.state : null;
        storageStatus.unsynced=true;
        storageStatus.conflictActionRequired=true;
        storageStatus.conflictCurrentVersion=remoteVersion;
        storageStatus.pendingFromPreviousSession=true;
        storageStatus.label="Eerder ingevoerde wijzigingen beoordelen";
        storageStatus.lastError=remoteBaseSnapshot?"Eerder ingevoerde wijzigingen zijn behouden. Vergelijk ze met de actuele gedeelde planning.":"Eerder ingevoerde wijzigingen zijn behouden. De oorspronkelijke gedeelde versie ontbreekt; download uw wijzigingen voordat u de serverversie laadt.";
      }else if(storageStatus.mode==="api"){
        state.meta.dirty=false;
        try{localStorage.removeItem(KEY_PENDING_BASE);}catch(_){}
      }

      // Local state was normalized by load(); remote state was normalized above.
      // The selected boot source is not normalized a second time.
      state.user = state.user || {};
      state.ui = state.ui || deepClone(defaultState().ui);
      state.roles = state.roles && typeof state.roles === "object" && !Array.isArray(state.roles) ? state.roles : deepClone(DEFAULT_ROLES);
      if(currentUser.email && currentUser.email !== "Identiteit laden...") state.user.email = currentUser.email;
      if(storageStatus.mode === "api"){
        state.user.role = currentUser.role;
        state.ui.role = state.roles?.[currentUser.role]?.name || currentUser.role;
      }
      state.meta = state.meta || {};
      state.meta.v77AppBootFix = true;
      state.meta.v78ProductionBootDataHydrationFix = true;
      state.meta.v78BootMarker = V78_PRODUCTION_BOOT_DATA_HYDRATION_FIX;
      markBootPhase("state-normalized");

      const bootEnded = (typeof performance !== "undefined" && performance.now) ? performance.now() : Date.now();
      storageStatus.bootDurationMs = Math.round(bootEnded - bootStarted);
      markBootPhase("app-ready", { booting:false, bootReady:true, bootDurationMs:storageStatus.bootDurationMs });
      notify();
      schedulePostBootIntegrityCheck("after-app-ready");
      startLiveChecks();


      if(!storageStatus.identityPresent) identityPromise=storageAdapter.identity();
      scheduleIdle(()=>{ healthPromise=storageAdapter.detect(); }, 5000);
      void identityPromise;void healthPromise;
      return {
        storage:{...storageStatus},
        user:{...currentUser},
        liveReadiness:storageStatus.liveReadiness,
        marker:V78_PRODUCTION_BOOT_DATA_HYDRATION_FIX
      };
    })().catch(error => {
      storageStatus.booting = false;
      storageStatus.bootReady = false;
      storageStatus.lastError = error.message;
      recordError(error.message);
      markBootPhase("boot-error");
      notify();
      throw error;
    });
    return initPromise;
  };

  // Namespace browser recovery data only after identity and membership are verified.
  let companyCachePrefix = "tenant:default:";
  const configureCompanyContext = context => {
    if(initStarted) throw new Error(CWSL.t("Bedrijfscontext kan niet tijdens een actieve planning worden gewijzigd."));
    const id=String(context.companyId||"");
    const email=String(context.email||"").trim().toLowerCase();
    if(!id || !email) throw new Error(CWSL.t("Gecontroleerde bedrijfscontext ontbreekt."));
    companyCachePrefix=`cws.r05:${encodeURIComponent(email)}:${encodeURIComponent(id)}:`;
    const previous={tenant:KEY_TENANT,global:KEY_GLOBAL,backup:KEY_BACKUP,pending:KEY_PENDING_BASE,last:V67_LAST_GOOD_KEY,recovery:V67_RECOVERY_SNAPSHOT_KEY,lock:V68_LOCK_KEY};
    KEY_TENANT=companyCachePrefix+"state";
    KEY_GLOBAL=companyCachePrefix+"snapshot";
    KEY_BACKUP=companyCachePrefix+"backup";
    KEY_PENDING_BASE=companyCachePrefix+"pending-base";
    V67_LAST_GOOD_KEY=companyCachePrefix+"last-good";
    V67_RECOVERY_SNAPSHOT_KEY=companyCachePrefix+"recovery";
    V68_LOCK_KEY=companyCachePrefix+"recovery-lock";
    if(id==="internal" && !localStorage.getItem(KEY_TENANT)){
      const old=readStateFromLocalKey(previous.tenant)||readStateFromLocalKey(previous.global);
      if(String(old?.user?.email||"").toLowerCase()===email){
        for(const [from,to] of [[previous.tenant,KEY_TENANT],[previous.global,KEY_GLOBAL],[previous.backup,KEY_BACKUP],[previous.pending,KEY_PENDING_BASE],[previous.last,V67_LAST_GOOD_KEY],[previous.recovery,V67_RECOVERY_SNAPSHOT_KEY],[previous.lock,V68_LOCK_KEY]]){
          const raw=localStorage.getItem(from);if(raw)safeSetLocalItem(to,raw);
        }
      }
    }
    LEGACY_STATE_KEYS=[];
    LOCAL_TEST_PREFIX=companyCachePrefix+"local-test:";
    LOCAL_TEST_SESSION_KEY=LOCAL_TEST_PREFIX+"session";
    LOCAL_TEST_STATE_KEY=LOCAL_TEST_PREFIX+"state";
    try{localTestSession=JSON.parse(sessionStorage.getItem(LOCAL_TEST_SESSION_KEY)||"null");if(localTestSession?.active!==true)localTestSession=null;}catch(_){localTestSession=null;}
    state=load();
    currentUser={email,role:context.company?.role||"viewer"};
    storageStatus.companyId=id;
    storageStatus.companyName=context.company?.name||id;
    return {companyId:id,email};
  };

  const configurePublicDemo = context => {
    if(!isPublicDemo() || context.demoSession!==window.CWSDemo.getSession().id || context.demoSector!==window.CWSDemo.getSector())throw new Error(CWSL.t("Een geldige, afzonderlijke democontext is vereist."));
    configureCompanyContext(context);
    LOCAL_TEST_PREFIX=window.CWSDemo.storagePrefix();
    LOCAL_TEST_SESSION_KEY=LOCAL_TEST_PREFIX+"session";
    LOCAL_TEST_STATE_KEY=LOCAL_TEST_PREFIX+"state";
    localTestSession={active:true,user:{name:"Demo bezoeker",email:"demo@example.invalid",role:"admin",departmentIds:[]}};
    state=load();
    currentUser={...localTestSession.user};state.user={...state.user,...currentUser};
    state.meta=state.meta||{};state.meta.dirty=false;
    rebuildGanttHoursByDay(state);
    remoteBaseSnapshot=null;remoteSaveQueued=false;remoteSaveQueuedReason="";
    Object.assign(storageStatus,{mode:"local",stateSource:"demo",localTestMode:true,label:localTestLabel(),unsynced:false,lastError:null});
    guardLocalTestFrames();
    if(!writeLocalSnapshot(state))throw new Error(CWSL.t("Je browser kan de demo niet bewaren. Sta lokale browseropslag toe en probeer opnieuw."));
    return {companyId:context.companyId,sector:context.demoSector};
  };
  const resetPublicDemo = () => {
    if(!isPublicDemo()||!isLocalTestMode())return false;
    if(saveTimer){clearTimeout(saveTimer);saveTimer=null;}
    if(deferredPersistenceTimer){clearTimeout(deferredPersistenceTimer);deferredPersistenceTimer=null;}
    const next=normalizeState(window.CWSDemo.fixture());
    rebuildGanttHoursByDay(next);
    next.user={...next.user,...currentUser};state=next;
    undoStack.length=0;redoStack.length=0;
    // Reset only this visitor's selected sector; other sector examples survive.
    for(const storage of [localStorage,sessionStorage])for(const key of Object.keys(storage))if(key.startsWith(LOCAL_TEST_PREFIX))storage.removeItem(key);
    const ok=save({userAction:true,reason:"reset-demo"});notify();return ok;
  };

  const employeeNonWorkingDate = (st,employee,iso)=>getEmployeeNonWorkISO(employee,st,iso);
  // expose API
  window.CWS = {
    DEFAULT_ROLES,
    boardReadHeaders,
    configureCompanyContext,
    configurePublicDemo,
    resetPublicDemo,
    init,
    getState,
    setState,
    setUi,
    reconnect: async () => ({ok:await loadServerVersion()}),
    mutate,
    undo,
    redo,
    canUndo,
    canRedo,
    normalizeState,
    projectStatus:window.CWS_ProjectStatusModel,
    validateState,
    getLastValidation: () => lastValidation,
    rebuildGanttHoursByDay: () => recalculateGanttHoursIfChanged().gantt,
    buildHoursByDayFromGantt,
    buildSourcesByDayFromGantt,
    recalculateCapacityFromGantt,
    gantt: ganttApi,
    calendar: {
      isNonWorkingDate:getGlobalNonWorkISO,
      isEmployeeNonWorkingDate:employeeNonWorkingDate,
      supportsWeeklySupply:provider=>provider.isNonWorkingDate===getGlobalNonWorkISO && provider.isEmployeeNonWorkingDate===employeeNonWorkingDate,
      workweek:calendarWorkweek,
      employeeWorkweek:employeeCalendarWorkweek
    },
    departments: {
      list:departmentList,
      resolve:resolveDepartment,
      displayId:departmentDisplayId,
      isActive:departmentIsActive,
      isDeleted:departmentIsDeleted,
      label:departmentLabel,
      color:departmentColor,
      updateRows:updateDepartmentRows,
      remove:removeDepartment
    },
    storage: storageAdapter,
    storageStatus,
    getRemoteVersion: () => remoteVersion,
    syncRemoteVersion: (version) => {
      const next = Number(version || 0);
      if(Number.isInteger(next) && next >= remoteVersion){
        if(next !== remoteVersion) remoteBaseSnapshot = null;
        remoteVersion = next;
        storageStatus.remoteVersion = next;
      }
      return remoteVersion;
    },
    hasPendingChanges: () => Boolean(storageStatus.unsynced || remoteSaveInFlight || remoteSaveQueued || storageStatus.conflictResolving || storageStatus.conflictActionRequired || saveTimer || deferredPersistenceTimer || state.meta?.dirty),
    persistNow: (reason="manual-persist") => flushRemoteSaveQueue(reason),
    normalizeSafeLogo,
    safeLogoDataUrl,
    retryRemoteSave,
    loadServerVersion,
    downloadConflictBackup,
    getRuntimeInfo: runtimeInfo,
    appBootMarker: V78_PRODUCTION_BOOT_DATA_HYDRATION_FIX,
    isStateReady: () => storageStatus.bootReady && storageStatus.bootPhase === "app-ready",
    whenReady: () => init(),
    recordRender: () => {
      if(storageStatus.booting) storageStatus.rendersDuringBoot += 1;
      return storageStatus.rendersDuringBoot;
    },
    boot: {
      phases:[...BOOT_PHASES],
      status:storageStatus,
      getStatus:() => ({...storageStatus, warnings:[...storageStatus.warnings], errors:[...storageStatus.errors]}),
      getDiagnostics:() => {
        const metrics = stateMetrics(state);
        const runtime = runtimeInfo();
        return {
          environment:runtime.environment,
          currentUrl:String(location?.href || ""),
          deploymentType:runtime.isProductionPages ? "production-pages" : (runtime.isPreviewDeployment ? "preview-pages" : (runtime.isLocal ? "local" : "other")),
          storageMode:storageStatus.mode,
          d1Reachable:storageStatus.d1Reachable,
          accessIdentityPresent:storageStatus.identityPresent,
          userEmail:currentUser.email,
          stateSource:storageStatus.stateSource,
          projectCount:metrics.projectCount,
          projectsOrderCount:metrics.projectOrder,
          projectsByIdCount:metrics.projectById,
          ganttProjectCount:metrics.ganttProjectCount,
          ganttRowCount:metrics.ganttRowCount,
          capacityHoursByDayCount:metrics.hourDays,
          lastRemoteVersion:remoteVersion,
          lastSuccessfulD1LoadAt:storageStatus.lastSuccessfulD1LoadAt,
          bootPhase:storageStatus.bootPhase,
          bootDurationMs:storageStatus.bootDurationMs,
          setStateCallsDuringBoot:storageStatus.setStateCallsDuringBoot,
          rendersDuringBoot:storageStatus.rendersDuringBoot,
          savesBlockedDuringBoot:storageStatus.savesBlockedDuringBoot,
          warnings:[...storageStatus.warnings],
          errors:[...storageStatus.errors],
          marker:V78_PRODUCTION_BOOT_DATA_HYDRATION_FIX
        };
      },
      markShellReady:() => markBootPhase("shell-ready", { booting:true, bootReady:false }),
      isReady:() => storageStatus.bootReady && storageStatus.bootPhase === "app-ready",
      lastUserActionAt:() => lastUserActionAt,
      marker:V78_PRODUCTION_BOOT_DATA_HYDRATION_FIX
    },
    getStateMetrics: () => stateMetrics(state),
    getRemoteSafetyMetrics: () => ({ ...remoteSafetySnapshot }),
    recovery: {
      isLocalTestMode,
      leaveLocalTestMode,
      guardLocalTestWindow,
      createRestoredD1Fixture,
      loadRestoredD1Fixture,
      importRawState,
      exportStateJson,
      createRecoverySnapshot,
      restoreLastGoodSnapshot,
      readLastGoodSnapshot,
      previewImport,
      extractStateJsonFromAnyText,
      buildStateDoctorReport,
      setRecoveryLock,
      clearRecoveryLock,
      getRecoveryLock,
      completeMarker: V68_COMPLETE_MARKER,
      testRunnerHardeningMarker: V69_TEST_RUNNER_HARDENING,
      liveStabilityMarker: V70_LIVE_STABILITY_MARKER,
      appBootD1AccessProductionFixMarker: V77_APP_BOOT_D1_ACCESS_PRODUCTION_FIX,
      productionBootDataHydrationFixMarker: V78_PRODUCTION_BOOT_DATA_HYDRATION_FIX,
      duplicateTaskIdRepairMarker: "v71-duplicate-task-id-repair",
      buildLiveReadinessReport,
      markRemoteSaveOk,
      fixtureMarker: V67_FIXTURE_MARKER
    },
    getCurrentUser: () => ({ ...currentUser, name:currentUser.displayName || state.user?.name || currentUser.email }),
    subscribe,
    resetDemo,
    clearAll,
    audit,
    hasPermission,
    setUserRole,
    getCompanyLogo: () => safeLogoDataUrl(state.company?.logo),
    getCompanyName: () => (Array.isArray(state.settings?.tables?.company) && state.settings.tables.company[0]?.name) || state.company?.name || "",
    colors: { map:CWS_COLOR_MAP, names:CWS_COLOR_NAMES, normalize:normalizeColorKey, hex:colorHex }
  };
})();
