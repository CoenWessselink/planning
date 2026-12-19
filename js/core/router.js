var CWSL = (typeof window!=="undefined"&&window.CWSLocale) || {t:s=>s,html:(s,...v)=>typeof s==="string"?s:s.reduce((a,p,i)=>a+(i?String(v[i-1]??""):"")+p,""),text:(s,...v)=>typeof s==="string"?s:s.reduce((a,p,i)=>a+(i?String(v[i-1]??""):"")+p,""),locale:()=>"nl-NL",get:()=>"nl",url:s=>s};

const Router = (() => {
  const V78_BOOT_ROUTER_MARKER = "v78-router-waits-for-state-ready";
  let requestedApp = "projecten";
  let routerReady = false;
  let routeSequence = 0;
  const contexts=new Map();
  const scrollSelector=".table-wrap,.tablewrap,.gantt-left,.gantt-right,.gantt-wrap,.timeline-wrap,.matrix-wrap,.cp-scroll,.rep-right,.pb-right";
  function moduleDocumentMatches(documentUrl,app){
    if(!appFrames[app])return false;
    try{
      const actual=new URL(documentUrl),expected=new URL(appFrames[app],document.baseURI);
      if(actual.origin!==location.origin||expected.origin!==location.origin)return false;
      // Pages redirects module.html to module. Both identify the same document;
      // substring matches could also accept a different path or a foreign URL.
      if(actual.pathname!==expected.pathname&&actual.pathname!==expected.pathname.replace(/\.html$/,""))return false;
      const views=actual.searchParams.getAll("app");
      if(views.length)return views.length===1&&views[0]===app;
      // Month/week/day share one file, so a missing view cannot confirm which
      // module finished loading. Normal router URLs always carry this query.
      return Object.values(appFrames).filter(value=>value===appFrames[app]).length===1;
    }catch(_){return false;}
  }
  function captureContext(frame){
    try{
      const doc=frame?.contentDocument, app=frame?.dataset.loadedApp;
      if(!doc?.body||!moduleDocumentMatches(doc.URL,app))return;
      contexts.set(app,{x:frame.contentWindow.scrollX,y:frame.contentWindow.scrollY,areas:Array.from(doc.querySelectorAll(scrollSelector)).map((node,index)=>({id:node.id,index,x:node.scrollLeft,y:node.scrollTop}))});
    }catch(_){}
  }
  function restoreContext(frame,app,sequence){
    const context=contexts.get(app);if(!context)return;
    requestAnimationFrame(()=>requestAnimationFrame(()=>{
      if(sequence!==routeSequence||frame.dataset.loadedApp!==app)return;
      try{
        frame.contentWindow.scrollTo(context.x,context.y);
        const doc=frame.contentDocument,nodes=Array.from(doc.querySelectorAll(scrollSelector));
        context.areas.forEach(area=>{const node=area.id?doc.getElementById(area.id):nodes[area.index];if(node){node.scrollLeft=area.x;node.scrollTop=area.y;}});
      }catch(_){}
    }));
  }

  const appFrames = {
    projecten: "layers/laag3_projecten.html",
    gantt: "layers/laag4_gantt.html",
    capaciteit: "layers/laag5_capaciteit.html",
    "capaciteit-dagplanning": "layers/laag14_afdelingsplanning.html",
    afdelingsplanning: "layers/laag14_afdelingsplanning.html",
    "afdelingsplanning-maand": "layers/laag14_afdelingsplanning.html",
    "afdelingsplanning-week": "layers/laag14_afdelingsplanning.html",
    "afdelingsplanning-dag": "layers/laag14_afdelingsplanning.html",
    werkvoorraad: "layers/laag15_werkvoorraad.html",
    resources: "layers/laag16_resources.html",
    conflicten: "layers/laag17_conflicten.html",
    mijnwerk: "layers/laag18_mijn_werk.html",
    rollenrechten: "layers/laag19_rollen_rechten.html",
    projectoverzicht: "layers/laag6_projectoverzicht.html",
    projectplanning: "layers/laag7_projectplanning.html",
    planbord: "layers/laag8_planbord.html",
    transport: "layers/laag9_transport.html",
    rapporten: "layers/laag8_rapporten.html",
    dashboard: "layers/laag9_dashboard.html",
    instellingen: "layers/laag10_instellingen.html",
    nietwerkbaredagen: "layers/laag10_nietwerkbaredagen.html",
    werknemerswerkweek: "layers/laag10_werknemers_werkweek.html",
    importexport: "layers/laag11_io.html",
    audit: "layers/laag12_audit.html",
    preflight: "layers/laag13_preflight.html",
  };

  const setTitle = (t) => {
    const titleEl = document.getElementById("moduleTitle");
    if (titleEl) titleEl.textContent = t;
  };

  const appToTitle = {
    projecten: CWSL.t("Projecten"),
    gantt: CWSL.t("Gantt"),
    projectoverzicht: CWSL.t("Projectoverzicht"),
    projectplanning: CWSL.t("Projectplanning"),
    planbord: CWSL.t("Weekbord"),
    transport: CWSL.t("Transportplanning"),
    capaciteit: CWSL.t("Capaciteit"),
    "capaciteit-dagplanning": CWSL.t("Planbord"),
    afdelingsplanning: CWSL.t("Afdelingsplanning"),
    "afdelingsplanning-maand": CWSL.t("Afdelingsplanning maand"),
    "afdelingsplanning-week": CWSL.t("Afdelingsplanning week"),
    "afdelingsplanning-dag": CWSL.t("Afdelingsplanning dag"),
    werkvoorraad: CWSL.t("Werkvoorraad"),
    resources: CWSL.t("Resources"),
    conflicten: CWSL.t("Conflicten"),
    mijnwerk: CWSL.t("Mijn werk"),
    rollenrechten: CWSL.t("Rollen & rechten"),
    rapporten: CWSL.t("Rapporten"),
    dashboard: CWSL.t("Dashboard"),
    instellingen: CWSL.t("Instellingen"),
    nietwerkbaredagen: CWSL.t("Niet-werkbare dagen"),
    werknemerswerkweek: CWSL.t("Werknemers"),
    importexport: CWSL.t("Import / Export"),
    audit: CWSL.t("Audit"),
    preflight: CWSL.t("Self-test / Preflight"),
  };


  const appFromUrl = () => {
    try{
      const url = new URL(window.location.href);
      const q = String(url.searchParams.get("app") || "").trim().toLowerCase();
      const h = String(url.hash || "").replace(/^#\/?/, "").trim().toLowerCase();
      const candidate = q || h;
      return appFrames[candidate] ? candidate : "";
    }catch(_){ return ""; }
  };

  const safeBootApp = () => {
    const allowed = id => Boolean(appFrames[id]) && (!window.CWSCompany || window.CWSCompany.moduleAllowed(id));
    if(window.CWSCompany?.planningOnly?.()) return allowed("gantt") ? "gantt" : null;
    const explicit = appFromUrl();
    if(explicit && allowed(explicit)) return explicit;
    if((window.CWS_MobileAdapter?.profile?.().family === "mobile" || window.innerWidth <= 640) && allowed("dashboard")) return "dashboard";
    // V77: always start the production shell on a cheap stable module. The previous
    // D1 ui.lastApp could force a heavy Gantt boot before the app was interactive.
    return allowed("projecten") ? "projecten" : Object.keys(appFrames).find(allowed) || null;
  };

  const showLoading = (app, message="Planningdata laden...") => {
    const frame = document.getElementById("appFrame");
    if(!frame) return;
    const safeText=CWSL.t(message).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
    const loading = CWSL.html`<!doctype html><html lang="${CWSL.get()}"><head><meta charset="utf-8"><style>
      body{font-family:Arial,sans-serif;margin:0;color:#62758b;background:#f2f5f9;font-size:14px}
      .loading{display:flex;align-items:center;gap:12px;padding:14px 0}.spinner{width:18px;height:18px;border:2px solid #d6e4ef;border-top-color:#176be8;border-radius:50%;animation:spin 1s linear infinite}
      .skeleton{height:42px;border:1px solid #d6e4ef;border-bottom:0;background:#fff}.skeleton:first-of-type{background:#eaf0f6}.skeleton:last-of-type{border-bottom:1px solid #d6e4ef}
      @keyframes spin{to{transform:rotate(360deg)}}@media(prefers-reduced-motion:reduce){.spinner{animation:none}}
    </style></head><body><div class="loading" role="status"><span class="spinner"></span>${safeText}</div><div class="skeleton"></div><div class="skeleton"></div><div class="skeleton"></div><div class="skeleton"></div><div class="skeleton"></div></body></html>`;

    // WebKit can commit a queued srcdoc after the requested module, leaving
    // the frame on the loading page after reload. Preserve the same loading
    // layout without scheduling another navigation for a new empty frame.
    const empty = !frame.hasAttribute?.("src") && !frame.hasAttribute?.("srcdoc") && frame.contentDocument;
    if (empty?.body && empty.URL === "about:blank") {
      const status = new DOMParser().parseFromString(loading,"text/html");
      empty.documentElement.lang = status.documentElement.lang;
      empty.head.replaceChildren(...Array.from(status.head.childNodes));
      empty.body.replaceChildren(...Array.from(status.body.childNodes));
    } else {
      frame.removeAttribute("src");
      frame.srcdoc = loading;
    }
    setTitle(appToTitle[app] || CWSL.t("App"));
  };

  const commitRouteState = (app) => { CWS.setUi(ui=>{ui.lastApp=app;}); };

  const renderApp = (app) => {
    if(!app || !appFrames[app] || (window.CWSCompany && !window.CWSCompany.moduleAllowed(app))) {
      const fallback = safeBootApp();
      if(!fallback) {
        if (window.CWSCompany?.planningOnly?.()) return window.CWSCompany.block(window.CWSProjectText("sharedExpired"));
        window.location.replace(CWSL.url("/beheer/?tab=overzicht")); return;
      }
      app = fallback;
      requestedApp = fallback;
    }
    if(window.CWSCompany?.planningOnly?.()){
      // Old bookmarks and mobile defaults should reopen the invited Gantt.
      // Keep language, company and project until the invitation is checked.
      const current = new URL(location.href);
      if (current.searchParams.get("app") !== "gantt" || current.hash) {
        current.searchParams.set("app","gantt");
        if (Object.hasOwn(appFrames,current.hash.replace(/^#\/?/,"").toLowerCase())) current.hash="";
        history.replaceState(history.state,"",current);
      }
    }
    const url = appFrames[app] || appFrames.projecten;
    const frame = document.getElementById("appFrame");
    if(!frame)return;
    captureContext(frame);
    const sequence=++routeSequence;
    delete frame.dataset.loadedApp;
    frame.removeAttribute("srcdoc");
    frame.dataset.activeApp = app;
    frame.addEventListener("load",()=>{
      if(sequence!==routeSequence)return;
      try{if(!moduleDocumentMatches(frame.contentDocument?.URL,app))return;}catch(_){return;}
      frame.dataset.loadedApp=app;
      restoreContext(frame,app,sequence);
    },{once:true});
    const frameUrl=`${url}?app=${encodeURIComponent(app)}&v=20261219-r09-01`;
    // Respect the app base URL before adding presentation language. On /app/ a
    // relative layer path must still point at /layers/, not /app/layers/.
    frame.src = window.CWSLocale?.hasPreference()||CWSL.get()!=="nl"?CWSL.url(new URL(frameUrl,document.baseURI).href):frameUrl;
    setTitle(appToTitle[app] || CWSL.t("App"));
    commitRouteState(app);
    CWS.recordRender?.();
    try{
      document.body.dataset.activeApp = app;
      document.dispatchEvent(new CustomEvent("cws:appchange", { detail:{ app, title: appToTitle[app] || CWSL.t("App"), url } }));
    }catch(_){ }
  };

  const loadApp = (app) => {
    if(window.CWSFormDrafts?.canLeave()===false)return;
    if(window.CWSCompany?.planningOnly?.() && app!=="gantt")return;
    if(window.CWSCompany && !window.CWSCompany.moduleAllowed(app))return UI.toast(CWSL.t("Deze module is niet beschikbaar in je pakket."));
    const st = CWS.getState();
    if (!Permissions.can(st.ui.role, "switch_app", { appId: app })) return UI.toast(CWSL.t("Geen rechten"));
    // A module may finish a direct field edit before its frame is replaced.
    // Returning false keeps the existing module and its validation message visible.
    const frame=document.getElementById("appFrame");
    try{
      const beforeLeave=frame?.contentWindow?.CWS_ModuleBeforeLeave;
      if(typeof beforeLeave==="function"&&beforeLeave({app})===false)return;
    }catch(error){UI.toast(CWSL.t("De huidige invoer kon niet worden opgeslagen. Controleer het geopende veld."));return;}
    requestedApp = appFrames[app] ? app : safeBootApp();
    if(!routerReady || !CWS.isStateReady?.()){
      showLoading(requestedApp);
      return;
    }
    renderApp(requestedApp);
  };

  const boot = () => {
    requestedApp = safeBootApp();
    showLoading(requestedApp, "De actuele planning wordt geladen…");
    CWS.boot?.markShellReady?.();
    try{
      document.body.dataset.activeApp = requestedApp;
      document.body.dataset.routerMarker = V78_BOOT_ROUTER_MARKER;
    }catch(_){}
  };

  const markReady = () => {
    routerReady = true;
    renderApp(requestedApp);
  };

  const showBootError = (message) => {
    routerReady = false;
    showLoading(requestedApp, "De planning kon niet worden geladen. Gebruik Opnieuw verbinden bovenin.");
  };

  return {
    loadApp,
    boot,
    markReady,
    showBootError,
    appFrames,
    appToTitle,
    getActiveApp: () => requestedApp,
    marker:V78_BOOT_ROUTER_MARKER
  };
})();
window.Router = Router;
