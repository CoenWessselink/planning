(() => {
  "use strict";
  const L=window.CWSLocale, _t=(source,vars)=>L.t(source,vars);
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  let config = {};
  try { config = JSON.parse($("#cws-public-config")?.textContent || "{}"); } catch (_) {}
  const safeOrigin = value => {
    try { const url = new URL(value); return (url.protocol === "https:" || ["localhost", "127.0.0.1"].includes(url.hostname)) && !url.username && !url.password ? url.origin : ""; } catch (_) { return ""; }
  };
  const appOrigin = safeOrigin(config.appOrigin) || location.origin;
  const publicOrigin = safeOrigin(config.publicOrigin);
  const productWebsite = ["https://www.cws-planning.com","https://www.cws-planning.nl"].includes(location.origin);
  const productionApp = "https://planning-cop.pages.dev";
  function chooserLink(target,method="") {
    const route = target.pathname+target.search+target.hash;
    const link = new URL("/inloggen/",location.origin);
    link.hash = "cws-open?"+new URLSearchParams({next:route,...(method?{method}:{})});
    return CWSUI.url(link.href);
  }
  function appLink(route){
    const href=CWSUI.url(appOrigin+route);
    return productWebsite ? chooserLink(new URL(href)) : href;
  }
  const validPlanId = value => typeof value === "string" && /^[a-z0-9][a-z0-9-]{1,63}$/.test(value);
  const documentPath = config.pagePath || location.pathname.replace(/^\/(?:de|en)(?=\/)/, "");
  const requestedPlan = new URLSearchParams(location.search).get("plan");
  const signupPath = "/beheer/?" + new URLSearchParams({start:"1",...(validPlanId(requestedPlan)?{plan:requestedPlan}:{})});
  // Only an authored industry hint crosses the public/account/company route.
  const trialParams=new URLSearchParams(location.search);
  const trialBranch=/^\/voor-wie\/([a-z0-9-]+)\/$/.exec(documentPath)?.[1];
  const trialDestination=(()=>{try{return new URL(trialParams.get('next')||'/app/',appOrigin);}catch{return null;}})();
  const demoChoices = Array.isArray(config.demoSectors) ? config.demoSectors : [];
  const demoChoice = id => demoChoices.find(choice => typeof choice?.id === 'string' && choice.id === id);
  const requestedDemoLanguage = ["nl", "en", "de"].includes(trialParams.get("lang")) ? trialParams.get("lang") : "";
  const originalSector = /^\/demo\/(?:aanvragen\/)?$/.test(documentPath) && window.CWSTrialStart?.validSector(trialParams.get('trialSector'));
  const trialSectorValue=(originalSector && !demoChoice(originalSector) && (!trialParams.has('sector') || demoChoice(trialParams.get('sector'))) ? originalSector : null)
    ||trialParams.get('sector')||trialBranch||trialDestination?.searchParams.get('sector');
  const validTrialSector=value=>window.CWSTrialStart?.validSector(value)||demoChoice(value)?.id||null;
  let savedTrialSector=null;try{const saved=JSON.parse(sessionStorage.getItem('cws.trial-sector.v1')||'null');if(saved?.version===1)savedTrialSector=validTrialSector(saved.sector);}catch{}
  let trialSector=validTrialSector(trialSectorValue)||(!trialSectorValue?savedTrialSector:null);
  const trialLinkDefaults=new WeakMap();
  const demoLinkDefaults=new WeakMap();
  // Keep the industry of the trial separate from a chosen demo example.
  function updateDemoLinks(example) {
    const industry = trialSector && !demoChoice(trialSector) ? trialSector : null;
    const week = $('#werkweek');
    if (week) week.dataset.trialSector = trialSector || '';
    for (const link of $$('a[href*="/demo/"]:not([data-hx-demo]):not([hreflang])')) {
      const target = new URL(link.href, location.href);
      const path = target.pathname.replace(/^\/(de|en)(?=\/)/, '');
      if (![location.origin,publicOrigin].includes(target.origin) || !['/demo/', '/demo/aanvragen/'].includes(path)) continue;
      if (requestedDemoLanguage && path === '/demo/aanvragen/') target.searchParams.set('lang',requestedDemoLanguage);
      if (!demoLinkDefaults.has(link)) demoLinkDefaults.set(link, target.searchParams.get('sector'));
      const fixed = demoLinkDefaults.get(link);
      const hint = fixed || (path === '/demo/aanvragen/' ? example : null) || trialSector;
      if (hint) target.searchParams.set('sector',hint);
      else target.searchParams.delete('sector');
      if (industry && demoChoice(hint)) target.searchParams.set('trialSector',industry);
      else target.searchParams.delete('trialSector');
      if (target.href !== link.href) link.href = target.href;
    }
  }
  if(validTrialSector(trialSectorValue))try{sessionStorage.setItem('cws.trial-sector.v1',JSON.stringify({version:1,sector:trialSector}));}catch{}
  function updateTrialLinks(){
    $$('a[href]').forEach(link=>{
      try{
        const target=new URL(link.href,location.href),next=new URL(target.searchParams.get('next')||'/app/',appOrigin);
        if(target.origin!==location.origin||target.pathname.replace(/^\/(?:de|en)(?=\/)/,'')!=='/inloggen/'||next.origin!==appOrigin||next.pathname!=='/beheer/'||next.searchParams.get('trial')!=='1')return;
        if(!trialLinkDefaults.has(link))trialLinkDefaults.set(link,validTrialSector(next.searchParams.get('sector')));
        next.searchParams.set('guided','1');
        const selected=trialSector||trialLinkDefaults.get(link);
        if(selected)next.searchParams.set('sector',selected);else next.searchParams.delete('sector');
        target.searchParams.set('next',next.pathname+next.search);link.href=target.href;
      }catch{ /* Ignore unrelated navigation. */ }
    });
  }
  updateTrialLinks();
  // The chosen industry is a functional, tab-scoped preference. It contains no
  // account data, tracking identifier or analytics consent, and changes no access.
  document.addEventListener('cws:trial-sector',event=>{
    const selected=validTrialSector(event.detail?.sector);if(!selected&&event.detail?.sector!==null)return;
    trialSector=selected;try{if(selected)sessionStorage.setItem('cws.trial-sector.v1',JSON.stringify({version:1,sector:selected}));else sessionStorage.removeItem('cws.trial-sector.v1');}catch{}
    updateTrialLinks();
    updateDemoLinks();
  });
  document.addEventListener('cws:demo-choice', event => {
    const example = demoChoice(event.detail?.sector);
    if (example) updateDemoLinks(example.id);
  });
  function publicOrderLink(planId) {
    const origin = location.origin === appOrigin && publicOrigin ? publicOrigin : location.origin;
    const target = new URL("/betalen/", origin);
    if (validPlanId(planId)) target.searchParams.set("plan", planId);
    return CWSUI.url(target.href);
  }
  $$('[data-order-link]').forEach(link => { link.href = publicOrderLink(requestedPlan); });
  if (/^\/betalen(?:\/status)?\/?$/.test(documentPath)) {
    const login = $('.checkout-nav-actions .login-link');
    if (login) login.href = productWebsite ? appLink(documentPath+location.search)
      : CWSUI.url((publicOrigin || location.origin) + '/inloggen/?' + new URLSearchParams({next:documentPath + location.search}));
  }
  if (/^\/aanmelden\/?$/.test(documentPath)) {
    // Carry only the validated package selection into the owned app route.
    // Other incoming query parameters never become part of the destination.
    $$("a[href]").forEach(link => {
      try {
        const target = new URL(link.getAttribute("href"), location.href);
        if (link.hasAttribute("data-signup-start") || (target.origin === appOrigin && target.pathname === "/beheer/" && target.searchParams.get("start") === "1")) link.href = appLink(signupPath);
        else if (target.origin === location.origin && target.pathname.replace(/^\/(?:de|en)(?=\/)/, "") === "/inloggen/" && !target.searchParams.has("next")) {
          target.searchParams.set("next", signupPath); link.href = CWSUI.url(target.href);
        }
      } catch (_) { /* Leave non-navigation links unchanged. */ }
    });
  }
  // Public navigation must enter the product chooser before the protected host.
  if(appOrigin!==location.origin){
    const throughChooser=link=>{
      if(!link || link.hasAttribute("data-login-method") || link.hasAttribute("data-login-primary"))return;
      const target=new URL(link.href,location.href);
      if(productWebsite && [productionApp,"https://app.cws-planning.com","https://app.cws-planning.nl"].includes(target.origin)
          && !target.username && !target.password && /^\/(app|beheer|uitnodiging|revisie|planning-delen|ketenplanning|materiaalplanning|betalen)(?:\/|$)/.test(target.pathname)){
        link.href=chooserLink(target);return;
      }
      if(target.origin!==appOrigin || !/^\/(app|beheer)\//.test(target.pathname) || target.hash ||
        [...target.searchParams.keys()].some(k=>!["lang","tab","start","plan","app"].includes(k)))return;
      link.href=CWSUI.url(location.origin+"/inloggen/?"+new URLSearchParams({next:target.pathname+target.search}));
    };
    if(productWebsite || appOrigin===productionApp){
      document.querySelectorAll("a[href]").forEach(throughChooser);
      for(const type of ["click","auxclick","contextmenu"])document.addEventListener(type,event=>throughChooser(event.target.closest?.("a[href]")),true);
    }
  }
  const paymentRoute = (pathname, orderId, companyId) => CWSUI.url(pathname + "?" + new URLSearchParams({orderId, ...(companyId ? {company:companyId} : {})}));
  const hasPlanningAccess = company => company?.status === "active"
    && (!company.accessUntil || Date.parse(company.accessUntil) > Date.now())
    && (!company.trial?.enabled || Boolean(company.accessUntil) || company.trial.status === "active");
  // Checkout is also served by the protected app host. Its informational
  // navigation must still point to the public website.
  if (publicOrigin && publicOrigin !== location.origin && appOrigin === location.origin) {
    $$('a[href^="/"]').forEach(link => {
      const target = new URL(link.getAttribute("href"), location.origin);
      if (target.pathname === "/" || /^\/(?:functies|voor-wie|demo|tarieven|contact|veelgestelde-vragen|aanmelden|privacy|voorwaarden|verwerkersovereenkomst|gegevens-en-overstappen)(?:\/|$)/.test(target.pathname)) {
        link.href = publicOrigin + target.pathname + target.search + target.hash;
      }
    });
  }
  const money = (cents, currency = "EUR") => Number.isSafeInteger(cents) ? new Intl.NumberFormat(L.locale(), { style:"currency", currency }).format(cents / 100) : "—";
  const text = (selector, value, root = document) => { const element = $(selector, root); if (element) CWSUI.setText(element, value); };
  const modulePlans = new Map([
    ["gantt-month",["Gantt","Gantt","Gantt"]],
    ["gantt-year",["Gantt","Gantt","Gantt"]],
    ["gantt-capacity-month",["Gantt + Capaciteit","Gantt + Capacity","Gantt + Kapazität"]],
    ["gantt-planboard-month",["Gantt + Planbord","Gantt + Planning board","Gantt + Plantafel"]],
    ["complete-month",["Compleet","Complete","Komplett"]],
    ["complete-year",["Compleet","Complete","Komplett"]]
  ]);
  const moduleCopy = values => values[({nl:0,en:1,de:2})[L.get()] ?? 0];
  const planName = plan => modulePlans.has(plan?.id) ? moduleCopy(modulePlans.get(plan.id))
    : ["CWS Planning maandelijks","CWS Planning jaarlijks"].includes(plan?.name) ? _t(plan.name) : plan?.name || "";
  const availableModules = plan => Array.isArray(plan?.availableModuleIds) ? plan.availableModuleIds : null;
  const planModuleLabel = plan => {
    if (modulePlans.has(plan?.id)) {
      return (plan.id.startsWith("complete-")
        ? moduleCopy(["Gantt, Capaciteit en Planbord","Gantt, Capacity and Planning board","Gantt, Kapazität und Plantafel"])+" · " : "")
        + moduleCopy(["Partners gratis uitnodigen","Free guest participation","Kostenlose Gastteilnahme"]);
    }
    const modules=availableModules(plan);
    return modules ? modules.length + _t(" modules") : _t("Projectplanning en capaciteit");
  };
  const languageHost = document.createElement("div");languageHost.className="language-switcher";
  ($(".site-header .nav-shell")||$(".nav-actions"))?.append(languageHost);
  const siteHeader = $('.site-header');
  if (siteHeader && typeof ResizeObserver === 'function') {
    new ResizeObserver(() => document.documentElement.style.setProperty('--site-header-offset', Math.ceil(siteHeader.getBoundingClientRect().height) + 'px')).observe(siteHeader);
  }
  L.mountSelector(languageHost,{beforeChange:()=>{
    if($("#checkout-form"))return true;
    const form=$$("form").find(form=>$$("input,textarea,select",form).some(control=>{
      if(control.disabled||control.type==="hidden")return false;
      if(["radio","checkbox"].includes(control.type))return control.checked!==control.defaultChecked;
      if(control.tagName==="SELECT"){
        let defaults=[...control.options].filter(option=>option.defaultSelected);
        if(!defaults.length&&!control.multiple&&control.options.length)defaults=[control.options[0]];
        return JSON.stringify([...control.selectedOptions].map(option=>option.value))!==JSON.stringify(defaults.map(option=>option.value));
      }
      return control.value!==control.defaultValue;
    }));
    if(form){showFormStatus(form,_t("Sla uw wijzigingen op of sluit het formulier voordat u de taal wijzigt."));return false;}
    return true;
  }});
  window.addEventListener("cws:languagechange",()=>{
    // Checkout updates its explicit bindings below without replacing inputs.
    if(!$("#checkout-form"))location.reload();
  });
  const errorMessage = error => {
    if (error?.name === "AbortError") return _t("Het antwoord duurt langer dan verwacht. Probeer het nog een keer.");
    if (error?.name === "TypeError") return _t("Er kon geen verbinding worden gemaakt. Controleer uw verbinding en probeer opnieuw.");
    if (error?.status === 401 || error?.code?.startsWith("ACCESS_")) return _t("Log eerst in via uw bedrijfsomgeving en probeer het daarna opnieuw.");
    if (error?.status === 429) return _t("Er zijn kort na elkaar meerdere verzoeken gedaan. Wacht even en probeer het opnieuw.");
    if (error?.status === 403) return _t("Uw account heeft geen toegang tot deze handeling. Controleer uw bedrijfskeuze en rol.");
    if (error?.status >= 500) return _t("Dit onderdeel is tijdelijk niet beschikbaar. Probeer het later opnieuw.");
    return CWSUI.error(error);
  };
  async function api(route, options = {}) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 20000);
    try {
      const response = await fetch(route, { credentials:"same-origin", ...options, signal:controller.signal, headers:{ Accept:"application/json", ...(options.body ? { "Content-Type":"application/json" } : {}), ...options.headers } });
      let payload;
      try { payload = await response.json(); } catch (_) { throw Object.assign(new Error(_t("Open uw bedrijfsomgeving om verder te gaan.")), { status:response.status === 200 ? 401 : response.status }); }
      if (!response.ok || payload?.ok === false) throw Object.assign(new Error(payload?.error || _t("Het verzoek kon niet worden verwerkt.")), { status:response.status, code:payload?.code });
      return payload;
    } finally { clearTimeout(timeout); }
  }
  function showFormStatus(form, message, kind = "") {
    const status = $(".form-status", form);
    if (!status) return;
    status.hidden = false;
    status.className = "form-status " + kind;
    CWSUI.setText(status, () => message);
  }

  const paymentContextCodes = new Set(["IDENTITY_CONTEXT_CHANGED","COMPANY_CONTEXT_CHANGED","COMPANY_CONTEXT_REQUIRED","COMPANY_FORBIDDEN","COMPANY_ACCESS_FORBIDDEN","USER_INACTIVE","USER_NOT_PROVISIONED","MEMBERSHIP_INACTIVE"]);
  const paymentStops = new Set();
  let paymentContext = null;
  let paymentBlocked = false;
  let latestCompanyNotice = null;
  const noticeDiffers = value => paymentContext && (String(value.companyId || "") !== paymentContext.companyId || String(value.email || "").trim().toLowerCase() !== paymentContext.email);
  function blockPaymentContext(message) {
    if (paymentBlocked) return;
    paymentBlocked = true;
    paymentStops.forEach(stop => stop());
    const explanation = message || _t("In een ander tabblad is een andere bedrijfsomgeving of gebruiker geopend.");
    const form = $("#checkout-form");
    if (form) {
      $$("input,select,textarea,button", form).forEach(control => { control.disabled = true; });
      form.setAttribute("aria-disabled", "true");
      $("[data-checkout-content]").hidden = true;
      const summaryLink = $('[data-order-summary-link]');
      if (summaryLink) summaryLink.href = appLink(signupPath);
      const notice = $("[data-checkout-message]");
      notice.hidden = false;
      notice.setAttribute("role", "alert");
      const copy = $("span", notice);
      CWSUI.setText(copy, () => explanation + _t(" Open de betaalpagina opnieuw vanuit de juiste bedrijfsomgeving. "));
      const link = document.createElement("a");
      link.className = "text-link";
      link.href = appLink("/beheer/?tab=bedrijven");
      CWSUI.setText(link, () => _t("Controleer uw bedrijfsomgeving"));
      copy.append(link);
    }
    const panel = $("[data-payment-status]");
    if (panel) {
      panel.classList.remove("success","error");
      text("[data-status-title]", () => _t("Controleer uw bedrijfsomgeving"));
      text("[data-status-copy]", () => explanation);
      text("[data-status-note]", () => _t("Open de betaalstatus opnieuw vanuit de juiste gebruiker en bedrijfsomgeving."));
      $("[data-status-details]").hidden = true;
      $("[data-status-refresh]").hidden = true;
      const warning = $("[data-status-refresh-error]");
      if (warning) warning.hidden = true;
      const link = $("[data-status-primary]");
      link.href = appLink("/beheer/?tab=bedrijven");
      CWSUI.setText(link, () => _t("Bedrijfsomgeving controleren"));
    }
  }
  function pinPaymentContext(companies) {
    const companyId = String(companies.selectedCompanyId || "");
    const email = String(companies.user?.email || "").trim().toLowerCase();
    if (!companyId || !email) return false;
    paymentContext = Object.freeze({companyId,email});
    if (latestCompanyNotice && noticeDiffers(latestCompanyNotice)) blockPaymentContext();
    return !paymentBlocked;
  }
  function offerPaymentCompany(companies, expectedCompany, copy, primary, destination, companySelection = "/beheer/?tab=bedrijven") {
    const target = (companies.companies || []).find(item => item.id === expectedCompany);
    primary.href = appLink(companySelection);
    CWSUI.setText(primary, () => _t("Bedrijfsomgevingen bekijken"));
    if (!target || target.role !== "admin" || companies.supportSession) {
      CWSUI.setText(copy, () => _t("Deze betaalverwijzing hoort niet bij een bedrijfsomgeving die u als beheerder mag gebruiken. Kies uw eigen bedrijfsomgeving om verder te gaan."));
      return;
    }
    CWSUI.setText(copy, () => L.text`Selecteer ${target.name} om deze betaalverwijzing te controleren. Er wordt pas na uw keuze van bedrijfsomgeving gewisseld.`);
    CWSUI.setText(primary, () => _t("Verder met ") + target.name);
    primary.href = appLink(destination);
    let selecting = false;
    primary.addEventListener("click", async event => {
      event.preventDefault(); if (selecting) return;
      selecting = true; primary.setAttribute("aria-disabled", "true");
      try {
        const selected = await api("/api/companies", {method:"POST",headers:{"X-CWS-Identity":companies.user.email},body:JSON.stringify({action:"select",companyId:target.id})});
        if (selected.selectedCompanyId !== target.id) throw new Error(_t("De bedrijfskeuze kon niet worden bevestigd. Open uw bedrijfsomgeving opnieuw."));
        try { localStorage.setItem("cws.company.changed.r05",JSON.stringify({companyId:target.id,email:companies.user.email,at:Date.now()})); } catch {}
        location.replace(appLink(destination));
      } catch (error) { CWSUI.setText(copy, () => errorMessage(error)); }
      finally { selecting = false; primary.removeAttribute("aria-disabled"); }
    });
  }
  function assertPaymentContext() {
    if (paymentBlocked || !paymentContext) throw Object.assign(new Error(_t("Open de betaalpagina opnieuw om uw gebruiker en bedrijfsomgeving te controleren.")), {code:"PAYMENT_CONTEXT_CHANGED"});
  }
  window.addEventListener("storage", event => {
    if (event.key !== "cws.company.changed.r05" || !event.newValue) return;
    let value; try { value = JSON.parse(event.newValue); } catch (_) { return; }
    if (!value || typeof value !== "object") return;
    latestCompanyNotice = value;
    if (noticeDiffers(value)) blockPaymentContext();
  });
  async function paymentApi(route, options = {}) {
    assertPaymentContext();
    try {
      const result = await api(route, {...options,headers:{...options.headers,"X-CWS-Company":paymentContext.companyId,"X-CWS-Identity":paymentContext.email}});
      // A late response cannot reopen checkout or redirect after a context change.
      assertPaymentContext();
      return result;
    } catch (error) {
      if (error.status === 401 || paymentContextCodes.has(error.code)) blockPaymentContext(error.message);
      throw error;
    }
  }

  const toggle = $(".mobile-toggle");
  const nav = $("#hoofdnavigatie");
  function closeMenu() {
    nav?.classList.remove("is-open");
    toggle?.setAttribute("aria-expanded", "false");
    toggle?.setAttribute("aria-label", _t("Menu openen"));
  }
  toggle?.addEventListener("click", () => {
    const open = toggle.getAttribute("aria-expanded") !== "true";
    toggle.setAttribute("aria-expanded", String(open));
    toggle.setAttribute("aria-label", open ? _t("Menu sluiten") : _t("Menu openen"));
    nav?.classList.toggle("is-open", open);
  });
  document.addEventListener("keydown", event => { if (event.key === "Escape" && nav?.classList.contains("is-open")) { closeMenu(); toggle?.focus(); } });
  nav?.addEventListener("click", event => { if (event.target.closest("a")) closeMenu(); });
  window.addEventListener("resize", () => { if (innerWidth > 760) closeMenu(); });

  // The repeated full-width example stays available without dominating a phone.
  $$("[data-compact-showcase]").forEach(details => {
    const compact = matchMedia("(max-width:760px)");
    details.open = !compact.matches;
    compact.addEventListener("change", event => { if (!event.matches) details.open = true; });
    details.addEventListener("toggle", () => {
      if (details.open) $$("[data-gantt-preview]", details).forEach(initializeGanttViewport);
    });
  });

  if ("IntersectionObserver" in window && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
    const observer = new IntersectionObserver(entries => {
      entries.forEach(entry => { if (entry.isIntersecting) { entry.target.classList.add("is-visible"); observer.unobserve(entry.target); } });
    }, { threshold:0.1 });
    $$(".reveal").forEach(element => observer.observe(element));
    document.documentElement.classList.add("js-motion");
  }

  $$("[data-planning-demo]").forEach(demo => {
    $("[data-shift-demo]", demo)?.addEventListener("click", event => {
      const shifted = !demo.classList.contains("demo-shifted");
      demo.classList.toggle("demo-shifted", shifted);
      event.currentTarget.setAttribute("aria-pressed", String(shifted));
      const label = shifted ? _t("Zet de voorbeeldplanning terug") : _t("Verschuif 40 productie-uren");
      event.currentTarget.lastChild.nodeType === Node.TEXT_NODE
        ? CWSUI.setText(event.currentTarget.lastChild, () => label)
        : event.currentTarget.append(document.createTextNode(label));
      $$("[data-shift-start]",demo).forEach(row=>{
        const track=$(".gantt-track",row),dates=$$("time",row),task=$("[data-gantt-note]",row);
        if(!row.dataset.originalStart){
          row.dataset.originalStart=track.style.getPropertyValue("--start");
          row.dataset.originalLength=track.style.getPropertyValue("--length");
          row.dataset.originalBegin=dates[0].textContent;
          row.dataset.originalEnd=dates[1].textContent;
          row.dataset.originalNote=task.dataset.ganttNote;
        }
        const begin=shifted?row.dataset.shiftBegin:row.dataset.originalBegin;
        const end=shifted?row.dataset.shiftEnd:row.dataset.originalEnd;
        CWSUI.setText(dates[0], () => begin);CWSUI.setText(dates[1], () => end);
        track.style.setProperty("--start",shifted?row.dataset.shiftStart:row.dataset.originalStart);
        track.style.setProperty("--length",shifted?row.dataset.shiftLength:row.dataset.originalLength);
        task.dataset.ganttNote=row.dataset.originalNote.replace(row.dataset.originalBegin+_t(" tot en met ")+row.dataset.originalEnd,begin+_t(" tot en met ")+end);
      });
      const dependencies=$("[data-gantt-dependencies]",demo);
      if(dependencies){
        dependencies.firstElementChild.setAttribute("d",shifted?"M380 90H397V162H420M580 198H592V270H580M600 270H612V306H600":"M380 90H397V162H420M520 198H534V270H560M580 270H592V306H580");
        dependencies.lastElementChild.setAttribute("d",shifted?"M414 158L420 162L414 166M586 266L580 270L586 274M606 302L600 306L606 310":"M414 158L420 162L414 166M554 266L560 270L554 274M586 302L580 306L586 310");
      }
      const selectedTask=$("[data-gantt-note][aria-pressed=true]",demo);
      text("[data-gantt-feedback]",() => selectedTask?selectedTask.dataset.ganttNote:shifted?"Afwerking: 14 december. Transport en montage volgen één werkdag later.":_t("Selecteer een taak voor datums en uren."),demo);
      text("[data-capacity-percent]", () => shifted ? "92" : "112", demo);
      text("[data-capacity-hours]", () => shifted ? "184" : "224", demo);
      text("[data-capacity-delta]", () => shifted ? _t("16 uur ruimte") : _t("24 uur te veel"), demo);
      text("[data-next-week]", () => shifted ? _t("224 uur · 112%") : _t("184 uur · 92%"), demo);
      text("[data-capacity-note]", () => shifted ? _t("Week 50 krijgt ruimte. Week 51 heeft nu 24 uur meer werk dan beschikbare capaciteit.") : _t("Een overschrijding in week 50. Bekijk welke taken verschoven kunnen worden."), demo);
      text("[data-demo-live]", () => shifted ? _t("Voorbeeld gewijzigd: 40 uur verplaatst. Week 50: 184 van 200 uur. Week 51: 224 van 200 uur. Het knelpunt is verplaatst naar week 51.") : _t("Voorbeeldgegevens. Capaciteit per week: 200 uur. Een verplaatsing verandert de verdeling, niet de totale hoeveelheid werk."), demo);
    });
  });


  // Product demonstrations stay local and explicitly use fictitious data.
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  const smoothOptions = () => ({behavior:reducedMotion.matches ? "instant" : "smooth",block:"nearest"});
  function initializeGanttViewport(preview){
    if(preview.dataset.viewReady==="1")return;
    const scroll=$(".gantt-preview-scroll",preview),canvas=$(".gantt-preview-canvas",preview);
    if(!scroll?.clientWidth)return;
    const style=getComputedStyle(canvas),label=parseFloat(style.getPropertyValue("--label-width"))||310,day=parseFloat(style.getPropertyValue("--day-width"))||18;
    // Narrow previews begin at the work. Context weeks stay available by swiping.
    if(canvas.scrollWidth>scroll.clientWidth+1)scroll.scrollLeft=Math.max(0,14*day-(scroll.clientWidth-label)/4);
    preview.dataset.viewReady="1";
  }
  function bindGantt(preview) {
    if (preview.dataset.bound === "1") return;
    preview.dataset.bound = "1";
    $$("[data-gantt-scale]",preview).forEach(button => button.addEventListener("click",()=>{
      preview.dataset.scale = button.dataset.ganttScale;
      $$("[data-gantt-scale]",preview).forEach(control=>control.setAttribute("aria-pressed",String(control===button)));
      const scroll=$(".gantt-preview-scroll",preview), canvas=$(".gantt-preview-canvas",preview);
      const dialog=preview.closest(".preview-dialog");
      if(dialog){
        const zoom=({day:30,week:20,month:12})[button.dataset.ganttScale];
        canvas.style.setProperty("--zoom-day",zoom+"px");
        $("input[type=range]",dialog).value=String(zoom);
      }
      // Bring the first task into view after switching scale; context weeks remain available.
      const label=parseFloat(getComputedStyle(canvas).getPropertyValue("--label-width"))||310;
      const day=parseFloat(getComputedStyle(canvas).getPropertyValue("--day-width"))||18;
      scroll.scrollTo({left:Math.max(0,14*day-(scroll.clientWidth-label)/3),behavior:reducedMotion.matches?"instant":"smooth"});
      text("[data-gantt-feedback]",() => ({day:_t("Dagdetail"),week:_t("Weekoverzicht"),month:_t("Maandoverzicht")})[button.dataset.ganttScale]+_t(" · dezelfde zes voorbeeldtaken."),preview);
    }));
    $$("[data-gantt-note]",preview).forEach(button=>button.addEventListener("click",()=>{
      text("[data-gantt-feedback]",() => button.dataset.ganttNote,preview);
      $$("[data-gantt-note]",preview).forEach(control=>control.setAttribute("aria-pressed",String(control===button)));
    }));
    $("[data-enlarge-preview]",preview)?.addEventListener("click",()=>openPreview(preview));
    initializeGanttViewport(preview);
  }
  let previewDialog, previewTrigger;
  function openPreview(source) {
    previewTrigger=document.activeElement;
    if (!previewDialog) {
      previewDialog=document.createElement("dialog");
      previewDialog.className="preview-dialog";
      previewDialog.setAttribute("aria-labelledby","preview-dialog-title");
      previewDialog.innerHTML=L.html('<header class="preview-dialog-header"><h2 id="preview-dialog-title">De planning van dichtbij</h2><label class="preview-dialog-zoom">Zoom <input type="range" min="12" max="36" value="20" step="2" aria-label="Zoom van de voorbeeldplanning"></label><button type="button" class="preview-dialog-close">Sluiten</button></header><div class="preview-dialog-content"></div>');
      document.body.append(previewDialog);
      $(".preview-dialog-close",previewDialog).addEventListener("click",()=>previewDialog.close());
      previewDialog.addEventListener("click",event=>{if(event.target===previewDialog){const b=previewDialog.getBoundingClientRect();if(event.clientX<b.left||event.clientX>b.right||event.clientY<b.top||event.clientY>b.bottom)previewDialog.close();}});
      previewDialog.addEventListener("close",()=>{document.documentElement.style.overflow="";previewTrigger?.focus();});
      $("input",previewDialog).addEventListener("input",event=>{
        const canvas=$(".gantt-preview-canvas",previewDialog),scroll=$(".gantt-preview-scroll",previewDialog);
        const style=getComputedStyle(canvas),day=parseFloat(style.getPropertyValue("--day-width"))||20,label=parseFloat(style.getPropertyValue("--label-width"))||345;
        const visible=Math.max(0,scroll.clientWidth-label),centre=(scroll.scrollLeft+visible/2)/day;
        canvas.style.setProperty("--zoom-day",event.target.value+"px");
        scroll.scrollLeft=Math.max(0,centre*Number(event.target.value)-visible/2);
      });
    }
    const clone=source.cloneNode(true); delete clone.dataset.bound;delete clone.dataset.viewReady;
    clone.dataset.scale="week";
    $$("[data-gantt-scale]",clone).forEach(control=>control.setAttribute("aria-pressed",String(control.dataset.ganttScale==="week")));
    const selectedTask=$("[data-gantt-note][aria-pressed=true]",clone);
    text("[data-gantt-feedback]",() => selectedTask?selectedTask.dataset.ganttNote:_t("Veeg of scroll om alle weken te bekijken. Selecteer een taak voor datums en uren."),clone);
    $(".preview-dialog-content",previewDialog).replaceChildren(clone);
    $("input",previewDialog).value="20";
    bindGantt(clone);
    document.documentElement.style.overflow="hidden";
    previewDialog.showModal();
    $(".preview-dialog-close",previewDialog).focus();
    const scroll=$(".gantt-preview-scroll",clone),canvas=$(".gantt-preview-canvas",clone),style=getComputedStyle(canvas);
    const label=parseFloat(style.getPropertyValue("--label-width"))||345;
    scroll.scrollLeft=Math.max(0,14*20-(scroll.clientWidth-label)/4);
  }
  $$("[data-gantt-preview]").forEach(bindGantt);

  const matrixDepartments=[
    {name:_t("Voorbereiding"),tone:"blue",load:[88,104,96,72],capacity:[120,120,120,96]},
    {name:_t("Productie"),tone:"purple",load:[224,184,160,80],capacity:[200,200,200,160]},
    {name:_t("Montage"),tone:"teal",load:[152,168,144,72],capacity:[160,160,160,128]},
    {name:_t("Transport"),tone:"amber",load:[36,24,32,16],capacity:[40,40,40,32]}
  ];
  const hours=value=>new Intl.NumberFormat(L.locale(),{maximumFractionDigits:1}).format(value);
  const matrixPeriods=scale=>scale==="day"?[_t("Ma 7 dec."),_t("Di 8 dec."),_t("Wo 9 dec."),_t("Do 10 dec."),_t("Vr 11 dec.")]:
    scale==="month"?[_t("December 2026 · vanaf 7 dec."),_t("Januari 2027 · t/m 3 jan.")]:[_t("W50 · 7–13 dec."),_t("W51 · 14–20 dec."),_t("W52 · 21–27 dec."),_t("W53 · 28 dec.–3 jan.")];
  const matrixValues=(values,scale)=>scale==="day"?Array(5).fill(values[0]/5):scale==="month"?[values.reduce((a,b)=>a+b,0),0]:values;
  function renderMatrixCards(matrix,scale,index=0){
    const cards=$("[data-matrix-cards]",matrix);if(!cards)return;
    cards.replaceChildren();
    matrixDepartments.forEach(dept=>{
      const load=matrixValues(dept.load,scale)[index],capacity=matrixValues(dept.capacity,scale)[index];
      const percent=capacity?Math.round(load/capacity*100):null;
      const card=document.createElement("article");card.className="matrix-mobile-card"+(load>capacity?" capacity-over":"");card.dataset.department=dept.name;
      const head=document.createElement("div"),title=document.createElement("h4"),dot=document.createElement("i"),percentage=document.createElement("strong");
      dot.className="legend-dot "+dept.tone;title.append(dot,document.createTextNode(dept.name));CWSUI.setText(percentage, () => percent===null?"—":percent+"%");head.append(title,percentage);
      const detail=document.createElement("p");detail.className="matrix-card-hours";CWSUI.setText(detail, () => hours(load)+" / "+hours(capacity)+_t(" uur"));
      const label=document.createElement("p");label.className="matrix-card-label";CWSUI.setText(label, () => _t("gepland / beschikbaar"));
      const signal=document.createElement("span");signal.className="matrix-card-signal";CWSUI.setText(signal, () => percent===null?_t("Geen werk of capaciteit in deze periode"):load>capacity?hours(load-capacity)+_t(" uur te veel"):hours(capacity-load)+_t(" uur ruimte"));
      card.append(head,detail,label,signal);cards.append(card);
    });
  }
  function renderMatrix(matrix,scale) {
    const names=matrixPeriods(scale);matrix.dataset.capacityScale=scale;
    const head=$("thead tr",matrix); head.replaceChildren();
    [_t("Afdeling"),...names].forEach(label=>{const cell=document.createElement("th");cell.scope="col";CWSUI.setText(cell, () => label);head.append(cell);});
    const body=$("tbody",matrix);body.replaceChildren();
    matrixDepartments.forEach(dept=>{
      const loads=matrixValues(dept.load,scale),capacities=matrixValues(dept.capacity,scale);
      const row=document.createElement("tr"),label=document.createElement("th");label.scope="row";
      const dot=document.createElement("i");dot.className="legend-dot "+dept.tone;label.append(dot,document.createTextNode(dept.name));row.append(label);
      loads.forEach((load,index)=>{
        const capacity=capacities[index], percent=capacity?Math.round(load/capacity*100):null;
        const cell=document.createElement("td");if(load>capacity)cell.className="capacity-over";
        const percentage=document.createElement("span");percentage.className="matrix-percent";CWSUI.setText(percentage, () => percent===null?"—":percent+"%");
        const meter=document.createElement("span");meter.className="matrix-meter";const fill=document.createElement("i");fill.style.setProperty("--fill",Math.min(percent||0,125)/1.25+"%");meter.append(fill);
        const detail=document.createElement("span");detail.className="matrix-hours";CWSUI.setText(detail, () => hours(load)+" / "+hours(capacity)+_t(" uur"));
        cell.append(percentage,meter,detail);row.append(cell);
      });body.append(row);
    });
    text("[data-matrix-note]",() => scale==="day"?_t("Alle projecten van het voorbeeldbedrijf · dagdetail van week 50. Dezelfde 224 productie-uren verdeeld over vijf werkdagen."):scale==="month"?_t("Alle projecten van het voorbeeldbedrijf · 7 december t/m 3 januari. Op 1 januari en in de weekenden staat geen capaciteit gepland."):_t("Alle projecten van het voorbeeldbedrijf · weekoverzicht. Rood markeert meer geplande dan beschikbare uren. De tabel toont beide aantallen."),matrix);
    const periods=$("[data-matrix-period]",matrix);periods.replaceChildren();
    names.forEach((name,index)=>{const option=document.createElement("option");option.value=String(index);CWSUI.setText(option, () => name);periods.append(option);});
    renderMatrixCards(matrix,scale);
  }
  $$("[data-capacity-matrix]").forEach(matrix=>{
    $("[data-matrix-period]",matrix)?.addEventListener("change",event=>renderMatrixCards(matrix,matrix.dataset.capacityScale||"week",Number(event.target.value)));
    $$("[data-capacity-scale]",matrix).forEach(button=>button.addEventListener("click",()=>{
      $$("[data-capacity-scale]",matrix).forEach(control=>control.setAttribute("aria-pressed",String(control===button)));
      renderMatrix(matrix,button.dataset.capacityScale);
    }));
  });
  $$("[data-guided-tour]").forEach(tour=>{
    let step=0;
    const panels=$$("[data-tour-panel]",tour),steps=$$("[data-tour-step]",tour);
    function selectStep(value,focus=false) {
      step=Math.max(0,Math.min(panels.length-1,value));
      panels.forEach((panel,index)=>{panel.hidden=index!==step;});
      $$("[data-gantt-preview]",panels[step]).forEach(initializeGanttViewport);
      steps.forEach((button,index)=>{button.classList.toggle("active",index===step);button.setAttribute("aria-current",index===step?"step":"false");});
      $("[data-tour-prev]",tour).disabled=step===0;
      CWSUI.setText($("[data-tour-next]",tour), () => step===panels.length-1?_t("Opnieuw bekijken"):_t("Volgende stap"));
      text("[data-tour-progress]",() => _t("Stap ")+(step+1)+_t(" van ")+panels.length,tour);
      if (focus) {$("h2",panels[step]).focus({preventScroll:true});panels[step].scrollIntoView(smoothOptions());}
    }
    steps.forEach(button=>button.addEventListener("click",()=>selectStep(Number(button.dataset.tourStep),true)));
    $("[data-tour-prev]",tour).addEventListener("click",()=>selectStep(step-1,true));
    $("[data-tour-next]",tour).addEventListener("click",()=>selectStep(step===panels.length-1?0:step+1,true));
  });
  if ("IntersectionObserver" in window) {
    const products=new IntersectionObserver(entries=>entries.forEach(entry=>{if(entry.isIntersecting){entry.target.classList.add("is-visible","capacity-visible");products.unobserve(entry.target);}}),{threshold:.15});
    $$("[data-company-animation],.capacity-card,[data-capacity-matrix]").forEach(element=>products.observe(element));
    const process=new IntersectionObserver(entries=>entries.filter(entry=>entry.isIntersecting).forEach(entry=>{
      $$(".workflow-step",entry.target.parentElement).forEach(step=>step.classList.toggle("process-active",step===entry.target));
    }),{rootMargin:"-20% 0px -35% 0px",threshold:.5});
    $$("[data-process-steps] .workflow-step").forEach(step=>process.observe(step));
  }
  const hero=$("[data-hero-parallax]");
  // A mouse can be attached after page load, including on hybrid tablets.
  if(hero){
    let frame=0,position=null;
    hero.addEventListener("pointermove",event=>{if(reducedMotion.matches || event.pointerType !== "mouse")return;position={x:event.clientX,y:event.clientY};if(frame)return;frame=requestAnimationFrame(()=>{frame=0;const box=hero.getBoundingClientRect();hero.style.setProperty("--parallax-x",((position.x-box.left)/box.width-.5)*12+"px");hero.style.setProperty("--parallax-y",((position.y-box.top)/box.height-.5)*9+"px");});},{passive:true});
    hero.addEventListener("pointerleave",()=>{if(frame){cancelAnimationFrame(frame);frame=0;}hero.style.setProperty("--parallax-x","0px");hero.style.setProperty("--parallax-y","0px");});
  }
  const films=$$(".cws-film video");
  for(const productVideo of films){
    const card=productVideo.closest(".cws-film");
    const videoSound=$("[data-video-sound]",card);
    productVideo.addEventListener("play",()=>{
      for(const other of films)if(other!==productVideo&&!other.paused)other.pause();
    });
    if(!videoSound)continue;
    const feedback=$("[data-video-feedback]",card);
    let startupTimer;
    const clearStartup=()=>{
      clearTimeout(startupTimer);
      if(feedback)feedback.hidden=true;
    };
    const showFallback=()=>{
      clearTimeout(startupTimer);
      if(!feedback)return;
      const copy={
        nl:"De video start niet. Kies ‘Open MP4’ onder de video om de film rechtstreeks te openen.",
        de:"Das Video startet nicht. Öffnen Sie die MP4-Datei über den Link unter dem Video.",
        en:"The video has not started. Use the MP4 link below the video to open it directly."
      };
      CWSUI.setText(feedback,()=>copy[L.get()]||copy.nl);
      feedback.hidden=false;
    };
    const watchStartup=()=>{
      clearStartup();
      const start=productVideo.currentTime;
      startupTimer=setTimeout(()=>{
        if(!productVideo.paused&&!productVideo.ended&&productVideo.currentTime<=start+0.05)showFallback();
      },7000);
    };
    productVideo.addEventListener("play",watchStartup);
    productVideo.addEventListener("timeupdate",()=>{
      if(!productVideo.paused&&!productVideo.seeking&&productVideo.currentTime>0)clearStartup();
    });
    productVideo.addEventListener("pause",clearStartup);
    productVideo.addEventListener("ended",clearStartup);
    productVideo.addEventListener("error",showFallback);
    const syncVideoButton=()=>{CWSUI.setText(videoSound, () => productVideo.paused?_t("Afspelen met geluid"):_t("Pauzeren"));videoSound.setAttribute("aria-label",productVideo.id==="product-video"?(productVideo.paused?_t("CWS Planning-video afspelen met geluid"):_t("CWS Planning-video pauzeren")):videoSound.textContent+" · "+productVideo.getAttribute("aria-label"));};
    videoSound.addEventListener("click",async()=>{
      clearStartup();
      if(!productVideo.paused){productVideo.pause();return;}
      productVideo.muted=false;productVideo.volume=0.9;
      try{await productVideo.play();}catch(error){if(error.name!=="AbortError"){showFallback();productVideo.focus();}}
    });
    ["play","pause","ended"].forEach(event=>productVideo.addEventListener(event,syncVideoButton));
    syncVideoButton();
  }
  const productVideo=$("#product-video");
  productVideo?.addEventListener("timeupdate",()=>{
    const chapters=$$("[data-seek]");
    chapters.forEach((chapter,index)=>chapter.setAttribute("aria-current",String(productVideo.currentTime>=Number(chapter.dataset.seek)&&(!chapters[index+1]||productVideo.currentTime<Number(chapters[index+1].dataset.seek)))));
  });
  async function setupLogin(){
    const panel=$("[data-login-panel]");if(!panel)return;
    const loginLanguage=L.get();
    const loginCopy={
      nl:{title:"Inloggen bij CWS Planning",intro:"Kies hoe u wilt inloggen.",methods:["Inloggen met passkey","Inloggen met wachtwoord","Inloggen met Google","Inloggen met e-mailcode"],
        register:"Account aanmaken",forgot:"Wachtwoord vergeten?",expired:"Uw inloglink is verlopen. Log opnieuw in of open de oorspronkelijke uitnodiging of bestelling.",
        opened:"Log in met het e-mailadres waarop u deze link hebt ontvangen.",invited:"Log in met het e-mailadres waarop u de uitnodiging hebt ontvangen.",
        badInvite:"De uitnodigingslink is onvolledig. Open de link in uw uitnodiging opnieuw.",badLink:"Deze link is onvolledig. Open de link uit uw e-mail opnieuw.",
        storage:"Sta tijdelijke browseropslag toe en open deze link opnieuw.",badOrder:"De bestellink is ongeldig. Open uw bestelling opnieuw.",
        unavailable:"De inlogopties zijn niet beschikbaar. Laad de pagina opnieuw.",retry:"Opnieuw proberen"},
      de:{title:"Bei CWS Planning anmelden",intro:"Wählen Sie, wie Sie sich anmelden möchten.",methods:["Mit Passkey anmelden","Mit Passwort anmelden","Mit Google anmelden","Mit E-Mail-Code anmelden"],
        register:"Konto erstellen",forgot:"Passwort vergessen?",expired:"Ihr Anmeldelink ist abgelaufen. Melden Sie sich erneut an oder öffnen Sie die ursprüngliche Einladung oder Bestellung.",
        opened:"Melden Sie sich mit der E-Mail-Adresse an, an die dieser Link gesendet wurde.",invited:"Melden Sie sich mit der E-Mail-Adresse an, an die Ihre Einladung gesendet wurde.",
        badInvite:"Der Einladungslink ist unvollständig. Öffnen Sie den Link in Ihrer Einladung erneut.",badLink:"Dieser Link ist unvollständig. Öffnen Sie den Link in Ihrer E-Mail erneut.",
        storage:"Erlauben Sie temporären Browserspeicher und öffnen Sie diesen Link erneut.",badOrder:"Der Bestelllink ist ungültig. Öffnen Sie Ihre Bestellung erneut.",
        unavailable:"Die Anmeldeoptionen sind nicht verfügbar. Laden Sie die Seite erneut.",retry:"Erneut versuchen"},
      en:{title:"Log in to CWS Planning",intro:"Choose how you want to sign in.",methods:["Sign in with passkey","Sign in with mail","Sign in with Google","Sign in with code"],
        register:"Create an account",forgot:"Forgot your password?",expired:"Your sign-in link has expired. Sign in again or reopen your original invitation or order link.",
        opened:"Sign in with the email address that received this link.",invited:"Sign in with the email address that received your invitation.",
        badInvite:"This invitation link is incomplete. Reopen the link in your invitation email.",badLink:"This link is incomplete. Reopen the link in your email.",
        storage:"Allow temporary browser storage and reopen this link to continue.",badOrder:"Invalid order link. Please reopen your order.",
        unavailable:"The sign-in options are unavailable. Reload this page to try again.",retry:"Try again"}
    };
    const t=loginCopy[loginLanguage] || loginCopy.nl;
    const heading=$("h1",panel);
    if(heading){heading.lang=loginLanguage;heading.textContent=t.title;}
    const primary=$("[data-login-primary]",panel), methods=$("[data-login-methods]",panel);
    const entry=new URLSearchParams(location.search),openEntry=location.hash.startsWith('#cws-open?')?new URLSearchParams(location.hash.slice('#cws-open?'.length)):null;
    let trialNext;try{trialNext=new URL(openEntry?.get('next')||entry.get('next')||'/app/',appOrigin);}catch{}
    if(trialNext?.origin===appOrigin&&trialNext.pathname==='/beheer/'&&trialNext.searchParams.get('trial')==='1'&&window.CWSTrialStart){
      const journey=document.createElement('div');journey.className='trial-login-progress';journey.dataset.guidedTrial='account';
      journey.innerHTML=window.CWSTrialStart.progressMarkup(0,window.CWSTrialStart.validSector(trialNext.searchParams.get('sector')));
      const next=document.createElement('p');next.className='trial-next-step';next.textContent=({en:'Next: choose a sign-in method. After verification, set up your company and open your first schedule.',de:'Weiter: Wählen Sie eine Anmeldemethode. Nach der Bestätigung richten Sie Ihr Unternehmen ein und öffnen Ihren ersten Plan.'})[L.get()]||'Volgende stap: kies een inlogmethode. Na bevestiging stel je je bedrijf in en open je je eerste planning.';
      journey.append(next);panel.before(journey);
    }

    if([productionApp,"https://app.cws-planning.com","https://app.cws-planning.nl"].includes(location.origin)){
      // Existing bookmarks inside an already authenticated Pages session can
      // still reach the legacy app copy of /inloggen/. Keep it presentation-only.
      primary.hidden=true;
      primary.removeAttribute("href");
      const login=new URL((L.get()==="nl"?"":"/"+L.get())+"/inloggen/","https://www.cws-planning.com");
      const legacy=new URLSearchParams(location.search);
      if(/^#cws-(?:invite|open|order)[?]/.test(location.hash))login.hash=location.hash;
      else if(legacy.has("next") || location.hash || validPlanId(requestedPlan) || ["app","projectId","qrCompany"].some(k=>legacy.has(k))){
        const route=legacy.get("next") || (validPlanId(requestedPlan)?signupPath:"/app/"+location.search);
        const next=location.hash?route.split("#")[0]+location.hash:route;
        login.hash="cws-open?"+new URLSearchParams({next});
      }
      location.replace(login.href);
      return;
    }
    const unavailable=()=>{
      primary.hidden=true;
      primary.removeAttribute("href");
      methods.replaceChildren();
      const copy=$("[data-login-copy]",panel);
      copy.setAttribute("role","alert");
      copy.lang=loginLanguage;copy.translate=false;
      copy.textContent=t.unavailable;
      const retry=document.createElement("button");
      retry.type="button";retry.className="button";retry.textContent=t.retry;
      retry.addEventListener("click",()=>location.reload());
      methods.append(retry);
    };
    if(productWebsite){
      primary.hidden=true;primary.removeAttribute("href");
      // A stale alias would return to this page after the account handoff.
      if(appOrigin!==productionApp){unavailable();return;}
    }
    const decorateMethod=(control,key)=>{
      const paths={
        passkey:'<path d="M8 16v-4a4 4 0 0 1 8 0v3M5 15v-3a7 7 0 0 1 14 0v3M11 12v5a9 9 0 0 1-1 4M14 18a12 12 0 0 1-1 4M5 18l1 3M19 18l-1 3"/>',
        mail:'<rect x="3" y="5" width="18" height="14" rx="3"/><path d="m4 7 8 6 8-6"/>',
        code:'<rect x="3" y="4" width="18" height="16" rx="3"/><path d="m8 10-2 2 2 2m8-4 2 2-2 2m-3-5-2 6"/>',
        google:'<path fill="#4285F4" d="M21.6 12.2c0-.7-.1-1.4-.2-2.1H12v4h5.4a4.6 4.6 0 0 1-2 3v2.6h3.3c1.9-1.7 2.9-4.2 2.9-7.5Z"/><path fill="#34A853" d="M12 22c2.7 0 5-1 6.7-2.5L15.4 17c-.9.6-2 1-3.4 1-2.6 0-4.7-1.7-5.5-4H3.1v2.6A10 10 0 0 0 12 22Z"/><path fill="#FBBC05" d="M6.5 14a6 6 0 0 1 0-4V7.4H3.1a10 10 0 0 0 0 9.2L6.5 14Z"/><path fill="#EA4335" d="M12 6c1.5 0 2.8.5 3.8 1.5l2.9-2.9A9.6 9.6 0 0 0 12 2a10 10 0 0 0-8.9 5.4L6.5 10c.8-2.3 2.9-4 5.5-4Z"/>'
      };
      key=({passkeys:"passkey","cws-password":"mail",onetimepin:"code"})[key]||key;
      if(!paths[key])return;
      const icon=document.createElement("span");icon.className="login-method-icon";icon.setAttribute("aria-hidden","true");
      icon.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">'+paths[key]+'</svg>';
      if(key==="google")icon.querySelector("svg").setAttribute("stroke","none");
      const label=document.createElement("span");label.textContent=control.textContent;label.className="login-method-label";
      control.replaceChildren(icon,label);
    };
    const params=new URLSearchParams(location.search);
    const site=location.origin==="https://www.cws-planning.nl" ? "planning-nl" :
      location.origin==="https://www.cws-planning.com" || ["localhost","127.0.0.1","[::1]"].includes(location.hostname) ? "planning" : "";
    const resume=site && params.has("resume");
    // The fixed Access sign-out callback returns to the .com chooser in this tab.
    // Rebuild every destination from validated fields, never a supplied URL.
    const orderKey="cws.planning.order.logout";
    const order=location.hash.startsWith("#cws-order?") ? new URLSearchParams(location.hash.slice(11)) : null;
    const validOrder=o=>o && /^[a-f0-9]{64}$/.test(o.draft) && validPlanId(o.plan) && ["nl","en","de"].includes(o.lang);
    if(site && !resume && !location.hash && !location.search){
      try{
        const pending=JSON.parse(sessionStorage.getItem(orderKey));
        sessionStorage.removeItem(orderKey);
        if(validOrder(pending) && ["passkey","mail","google","code"].includes(pending.method) && /^[a-f0-9]{32}$/.test(pending.state)
          && pending.until>Date.now() && pending.until<=Date.now()+120000){
          const {plan,draft,lang,state,method}=pending;
          const url=appOrigin+"/beheer/?"+new URLSearchParams({start:"1",plan,draft,lang});
          sessionStorage.setItem("cws.planning.signin."+state,JSON.stringify({url,expires:Date.now()+900000}));
          location.replace("https://account.cws-planning.com/account/start?"+new URLSearchParams({method,site,lang,state}));
          return;
        }
      }catch(_){ /* A normal visit can proceed without storage. */ }
    }
    if(order){
      const data={draft:order.get("draft"),plan:order.get("plan"),lang:order.get("lang")};
      const intro=$("[data-login-copy]",panel);
      primary.hidden=true;
      panel.classList.add("product-signin");
      panel.translate=false;
      intro.removeAttribute("data-cws-i18n-node");
      const copy={
        nl:["Bevestig je bestelling met het e-mailadres dat je hebt ingevuld. Je huidige sessie wordt eerst afgesloten.","Open de bestelling opnieuw en sta tijdelijke browseropslag toe."],
        en:["Use the email address from your order. Your current session will be signed out first.","Reopen your order and allow browser storage."],
        de:["Verwenden Sie die E-Mail-Adresse Ihrer Bestellung. Ihre aktuelle Sitzung wird zuerst beendet.","Öffnen Sie die Bestellung erneut und erlauben Sie Browserspeicher."]
      }[data.lang] || null;
      if(!site || !validOrder(data)){intro.textContent=t.badOrder;return;}
      panel.lang=data.lang;
      intro.textContent=copy[0];
      const orderCopy=loginCopy[data.lang];
      if(heading){heading.lang=data.lang;heading.textContent=orderCopy.title;}
      for(const [index,method] of ["passkey","mail","google","code"].entries()){
        const label=orderCopy.methods[index];
        const control=document.createElement("button");
        control.type="button";control.className="login-method";control.textContent=label;
        control.lang=data.lang;control.dataset.loginMethod=method;decorateMethod(control,method);
        control.addEventListener("click",()=>{
          try{
            const state=Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,"0")).join("");
            sessionStorage.setItem(orderKey,JSON.stringify({...data,state,method,until:Date.now()+120000}));
            location.assign(appOrigin+"/cdn-cgi/access/logout?returnTo="+encodeURIComponent("https://account.cws-planning.com/account/signed-out?product=planning"));
          }catch(_){intro.textContent=copy[1];}
        });
        methods.append(control);
      }
      return;
    }
    // Some mobile bookmarks passed app and project fields to /inloggen/
    // directly. Do not lose their query or forward it to the account site.
    if(site && !resume && !params.has("next") && !validPlanId(requestedPlan)
        && !location.hash.startsWith("#cws-") && ["app","projectId","qrCompany"].some(k=>params.has(k))){
      const next="/app/"+location.search+location.hash;
      history.replaceState(null,"",location.pathname+"#cws-open?"+new URLSearchParams({next}));
    }
    // Redirect Rules execute before Access. Only known document aliases can
    // arrive here. A query, including private fields, stays in the fragment.
    if(site && !resume && location.hash.startsWith("#cws-alias/")){
      const raw=location.hash.slice("#cws-alias".length);
      const match=/^\/(?:(app|beheer|login|gantt|inloggen|uitnodiging|revisie|planning-delen|ketenplanning|materiaalplanning|betalen(?:\/status)?)(?:\/index\.html)?\/?|(?:index\.html\/?)?)(\?[^#]*)?$/.exec(raw);
      let next="";
      if(match){
        const path=match[1]||"app";
        const query=match[2]||"";
        if(path==="gantt"){
          const incoming=new URLSearchParams(query);
          incoming.set("app","gantt");
          next="/app/?"+incoming;
        }else if(path==="inloggen"||path==="login"){
          const incoming=new URLSearchParams(query);
          const plan=incoming.get("plan");
          next=incoming.has("next")?(incoming.getAll("next").length===1?incoming.get("next"):""):
            (validPlanId(plan)?"/beheer/?"+new URLSearchParams({start:"1",plan}):"/app/"+query);
        }else next="/"+path+"/"+query;
      }
      // The same protected-origin allowlist and one-use return flow as mail.
      history.replaceState(null,"",location.pathname+"#cws-open?"+new URLSearchParams({next}));
    }
    // The invitation redirect uses a fragment. Keep its token out of public
    // HTTP requests, account URLs and referrers until the protected app opens.
    const invite=site && !resume && location.hash.startsWith("#cws-invite?")
      ? new URLSearchParams(location.hash.slice("#cws-invite?".length)) : null;
    const inviteToken=invite?.get("token");
    const invited=invite?.getAll("token").length===1 && /^[0-9a-f]{64}$/.test(inviteToken);
    const opened=site && !resume && location.hash.startsWith("#cws-open?")
      ? new URLSearchParams(location.hash.slice("#cws-open?".length)) : null;
    const openedNext=opened?.getAll("next").length===1 ? opened.get("next") : "";
    const requested=resume ? "/app/" : invited ? "/uitnodiging/" : opened ? openedNext : params.get("next")||(validPlanId(requestedPlan)?signupPath:"/app/");
    const validDestination=value=>{
      if(typeof value!=="string"||!value||/[\\\u0000-\u001f]/.test(value))return null;
      try{
        const url=new URL(value,appOrigin);
        const path=value.replace(/^https?:\/\/[^/]+/i,"").split(/[?#]/,1)[0];
        if(/%(?:2f|5c|25|2e)/i.test(path)||path.split("/").some(part=>part==="."||part===".."))return null;
        return url.origin===appOrigin&&["http:","https:"].includes(url.protocol)&&!url.username&&!url.password&&/^\/(?:app|beheer|uitnodiging|betalen|revisie|planning-delen|ketenplanning|materiaalplanning)(?:\/|$)/.test(url.pathname)?url:null;
      }catch(_){return null;}
    };
    // The account site only gets a random handle. The invitation, order or
    // app route stays in the Planning tab and still passes through Access.
    const storagePrefix="cws.planning.signin.";
    const lifetime=15*60*1000;
    // A hint only permits a probe. It contains no identity or destination
    // and is never accepted as proof of authentication.
    const hintKey="cws.planning.lastReturn";
    const rememberReturn=()=>{try{localStorage.setItem(hintKey,String(Date.now()));}catch{}};
    const recentReturn=()=>{
      try{
        const age=Date.now()-Number(localStorage.getItem(hintKey));
        return age>=0 && age<30*86400000;
      }catch{return false;}
    };
    if(resume && params.getAll("resume").length===1 && /^[a-f0-9]{32}$/.test(params.get("resume"))){
      try{
        const key=storagePrefix+params.get("resume");
        const saved=sessionStorage.getItem(key);
        sessionStorage.removeItem(key);
        const entry=JSON.parse(saved);
        const target=validDestination(entry?.url);
        const now=Date.now();
        if(target && Number.isSafeInteger(entry.expires) && entry.expires>now && entry.expires<=now+lifetime){
          // On first sign-in the app cookie may still be missing. Reach
          // Access on a protected fixed path outside the old bookmark list.
          if(config.protectedReturn===true && target.origin===productionApp &&
            /^\/(?:app|beheer|uitnodiging|revisie|planning-delen|ketenplanning|materiaalplanning|betalen(?:\/status)?)(?:\/index\.html)?\/?$/.test(target.pathname)){
            target.pathname='/cws-hervat'+target.pathname.replace(/\/index\.html\/?$/,'/').replace(/\/?$/,'/');
          }
          if(productWebsite && target.origin===productionApp)rememberReturn();
          location.replace(target.href);
          return;
        }
      }catch(_){ /* Missing, blocked or invalid storage returns to the chooser. */ }
    }
    // Older links sometimes embedded the original, absolute app address.
    // Normalize only the three known origins, then run the same path checks.
    const normalized=typeof requested==="string"?requested.replace(/^https:\/\/(?:planning-cop\.pages\.dev|app\.cws-planning\.(?:com|nl))(?=\/)/i,""):"";
    const requestedUrl=normalized.startsWith("/")&&!normalized.startsWith("//")?validDestination(normalized):null;
    // A redirect without a fragment inherits a bookmark's original hash.
    if(requestedUrl && location.hash && !invite && !opened && !resume)requestedUrl.hash=location.hash;
    const safeNext=requestedUrl?requestedUrl.pathname+requestedUrl.search+requestedUrl.hash:"/app/";
    const invitationTarget=()=>{
      const target=new URL("/uitnodiging/",appOrigin);
      target.searchParams.set("token",inviteToken);
      const language=invite.get("lang");
      target.searchParams.set("lang",["nl","de","en"].includes(language)?language:L.get());
      return target;
    };
    if(opened && !requestedUrl){
      primary.hidden=true;
      $("[data-login-copy]",panel).textContent=t.badLink;
      return;
    }
    if(!productWebsite)primary.href=invited?invitationTarget().href:appLink(safeNext);
    try{
      const metadataNext=opened || productWebsite ? requestedUrl?.pathname||"/app/" : safeNext;
      const result=await api("/api/auth-methods?next="+encodeURIComponent(metadataNext)+(appOrigin!==location.origin||L.hasPreference()||L.get()!=="nl"?"&lang="+L.get():""));
      let url=validDestination(result.loginUrl);
      if(result.available===false||!url)throw new Error(_t("De inlogroute is niet beschikbaar."));
      if(invited)url=invitationTarget();
      if(opened || (productWebsite && requestedUrl && !invited)){
        url=requestedUrl;
        if(!opened && !url.searchParams.has("lang"))url.searchParams.set("lang",L.get());
      }
      // Generic bookmarks in a fresh browser can show the choices directly.
      // Private links still probe Access so an active session can resume.
      const simpleLaunch=opened && !url.hash && ["/app/","/ketenplanning/"].includes(url.pathname)
        && [...url.searchParams.keys()].every(key=>key==="app"||key==="lang");
      if(productWebsite && result.sessionCheck===true && (invited || opened) && !opened?.has('method')
          && (!simpleLaunch || recentReturn())){
        // Only a positive reply from the protected origin may skip the chooser.
        // Never follow a redirect to an identity provider from a background
        // request. Cookie restrictions and timeouts leave normal sign-in intact.
        try {
          const status=await fetch(productionApp+'/api/signin-status',{
            credentials:'include',mode:'cors',redirect:'manual',referrerPolicy:'no-referrer',
            cache:'no-store',signal:AbortSignal.timeout(2500)
          });
          if(status.status===204 && !status.redirected){
            rememberReturn();
            location.replace(url.href);
            return;
          }
          if(status.type==="opaqueredirect")localStorage.removeItem(hintKey);
        }catch(_){ /* Access or browser policy requires interactive sign-in. */ }
      }
      if(!productWebsite)primary.href=invited?url.href:CWSUI.url(url.href);
      // Do not forward return targets, checkout data or invitations to the
      // standalone identity page. The broker must sign their original flow.
      const codeUrl="https://account.cws-planning.com/account/code?lang=en&product=planning";
      const standalone=safeNext==="/app/" && !location.hash
        && [...new URLSearchParams(location.search).keys()].every(key=>key==="lang")
        && url.pathname==="/app/" && !url.hash && [...url.searchParams.keys()].every(key=>key==="lang");
      const directCode=standalone && result.signInCodeUrl===codeUrl;
      const configured=Array.isArray(result.methods)?result.methods:[];
      const descriptions={onetimepin:_t("Ontvang een eenmalige code in uw mailbox."),google:_t("Gebruik uw Google-account."),"google-apps":_t("Gebruik uw Google Workspace-werkaccount."),azureAD:_t("Gebruik uw Microsoft-werkaccount."),oidc:_t("Gebruik uw bedrijfsaccount."),saml:_t("Gebruik uw bedrijfsaccount."),passkeys:_t("Gebruik uw opgeslagen passkey, bijvoorbeeld met vingerafdruk of pincode.")};
      const seen=new Set();
      const signInLabels = {
        passkeys:t.methods[0], "cws-password":t.methods[1], google:t.methods[2], onetimepin:t.methods[3]
      };
      const googleType = type => type === "google-apps" ? "google" : type;
      const order = Object.keys(signInLabels);
      const rank = method => {
        const index = order.indexOf(googleType(method?.type));
        return index < 0 ? order.length : index;
      };
      descriptions["cws-password"] = _t("Inloggen met CWS-wachtwoord");
      const enabled=[...configured].sort((a,b) => rank(a) - rank(b)).filter(method=>{
        if(!method||typeof method.label!=="string"||!method.label.trim()||/[<>\u0000-\u001f]/.test(method.label)||!Object.hasOwn(descriptions,method.type))return;
        const key=googleType(method.type);
        if(seen.has(key))return;
        seen.add(key);
        return true;
      });
      if(productWebsite && (!result.cwsCodeEnabled || !["cws-password","passkeys","google"].every(key=>seen.has(key)))){
        unavailable();return;
      }
      if(site && result.cwsCodeEnabled===true && seen.has("cws-password") &&
          [...seen].every(key=>Object.hasOwn(signInLabels,key))){
        const intro=$("[data-login-copy]",panel);
        panel.lang=loginLanguage;panel.translate=false;
        intro.removeAttribute("data-cws-i18n-node");
        CWSUI.setText(intro,()=>resume ? t.expired : opened && !simpleLaunch ? t.opened : invited ? t.invited : invite ? t.badInvite : t.intro);
        const accountLink=(href,label)=>{
          const a=document.createElement("a");
          a.href=href;
          a.referrerPolicy="no-referrer";a.hreflang=loginLanguage;
          CWSUI.setText(a,()=>label);return a;
        };
        const root="https://account.cws-planning.com/account/";
        if(standalone || resume){
          const account=document.createElement("div");
          account.className="login-account";
          for(const [path,label] of [["forgot",t.forgot],["register",t.register]]){
            const a=accountLink(root+path+"?lang="+loginLanguage+"&product=planning",label);
            a.dataset.loginAccount=path;account.append(a);
          }
          methods.after(account);
        }
        const providers={passkeys:"passkey","cws-password":"mail",google:"google",onetimepin:"code"};
        for(const key of order){
          if(key!=="onetimepin" && !seen.has(key))continue;
          const start=root+"start?"+new URLSearchParams({method:providers[key],site,lang:loginLanguage});
          // A new tab resolves its own nonce. Never send a deep link to
          // Access directly when a modifier, long press or middle click is used.
          const fallback=standalone || resume ? start : chooserLink(url,providers[key]);
          const control=accountLink(fallback,signInLabels[key]);
          control.className="login-method";control.dataset.loginMethod=key;decorateMethod(control,key);
          const begin=()=>{
            let destination=start;
            try{
              const bytes=crypto.getRandomValues(new Uint8Array(16));
              const state=Array.from(bytes,b=>b.toString(16).padStart(2,"0")).join("");
              sessionStorage.setItem(storagePrefix+state,JSON.stringify({url:url.href,expires:Date.now()+lifetime}));
              destination+="&state="+state;
            }catch(_){
              if(!standalone && !resume){
                intro.setAttribute("role","alert");
                intro.textContent=t.storage;
                return;
              }
            }
            accountLink(destination,signInLabels[key]).click();
          };
          control.addEventListener("click",event=>{
            if(event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || event.defaultPrevented)return;
            event.preventDefault();
            begin();
          });
          if(opened?.getAll("method").length===1 && opened.get("method")===providers[key]){
            history.replaceState(null,"",chooserLink(url));
            begin();
          }
          methods.append(control);
        }
        primary.hidden=true;
        panel.classList.add("product-signin");
        return;
      }
      if(productWebsite){unavailable();return;}
      // The broker chooses the provider. Give each distinct destination one action,
      // especially for signed invitation and checkout continuations.
      const shared=enabled.filter(m=>result.signInCodeUrl!==codeUrl || m.type!=="onetimepin");
      const grouped=shared.length>1;
      if(grouped){
        const gateway=document.createElement("a");
        gateway.className="login-method login-gateway";gateway.href=primary.href;
        gateway.dataset.loginMethod="access";
        gateway.dataset.providers=shared.map(m=>googleType(m.type)).join(" ");
        const icon=primary.querySelector("svg")?.cloneNode(true) || document.createElement("span");
        icon.setAttribute("aria-hidden","true");
        const copy=document.createElement("span");copy.className="login-method-copy";
        const title=document.createElement("span");title.className="login-method-label";
        const choices=document.createElement("span");choices.className="login-provider-list";choices.id="login-providers";
        const shortLabels={passkeys:_t("Passkey"),google:"Google","cws-password":_t("CWS-wachtwoord"),onetimepin:_t("E-mailcode"),azureAD:_t("Microsoft"),oidc:_t("Bedrijfsaccount"),saml:_t("Bedrijfsaccount")};
        CWSUI.setText(title,()=>_t("Verder naar veilig inloggen"));
        CWSUI.setText(choices,()=>[...new Set(shared.map(m=>shortLabels[googleType(m.type)]))].join(" · "));
        gateway.setAttribute("aria-label",_t("Verder naar veilig inloggen"));
        gateway.setAttribute("aria-describedby",choices.id);
        copy.append(title,choices);gateway.append(icon,copy);methods.append(gateway);
      }
      enabled.forEach(method=>{
        if(method.type==="onetimepin" && result.signInCodeUrl===codeUrl && !directCode)return;
        if(grouped && shared.includes(method))return;
        const key=googleType(method.type);
        const name=signInLabels[key] || ({azureAD:_t("Microsoft"),oidc:_t("Bedrijfsaccount"),saml:_t("Bedrijfsaccount")})[key];
        const link=document.createElement("a");link.className="login-method";link.href=url.href;link.setAttribute("aria-label",name);link.dataset.loginMethod=method.type;
        const symbol=document.createElement("span");symbol.className="login-method-icon";symbol.setAttribute("aria-hidden","true");
        if(method.type==="azureAD")symbol.innerHTML=L.html('<svg viewBox="0 0 24 24"><path fill="#f25022" d="M1 1h10v10H1z"/><path fill="#7fba00" d="M13 1h10v10H13z"/><path fill="#00a4ef" d="M1 13h10v10H1z"/><path fill="#ffb900" d="M13 13h10v10H13z"/></svg>');
        else if(method.type==="google"||method.type==="google-apps")CWSUI.setText(symbol, () => "G");
        else if(method.type==="onetimepin")symbol.innerHTML=L.html('<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><rect x="2" y="5" width="20" height="14" rx="3"/><path d="M7 12h.2M12 12h.2M17 12h.2" stroke-width="3"/></svg>');
        else if(method.type==="passkeys")symbol.innerHTML=L.html('<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle cx="8" cy="15" r="5"/><path d="m11.5 11.5 9-9m-4 4 3 3m-6 0 3 3"/></svg>');
        else symbol.innerHTML=L.html('<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><rect x="3" y="6" width="18" height="13" rx="2"/><path d="m3 8 9 6 9-6"/></svg>');
        if(method.type==="onetimepin" && directCode){
          link.href=codeUrl.replace("lang=en","lang="+loginLanguage);
          link.hreflang=loginLanguage;
          link.referrerPolicy="no-referrer";
        }
        const copy=document.createElement("span");copy.className="login-method-copy";
        const label=document.createElement("span");label.className="login-method-label";CWSUI.setText(label, () => name);if(signInLabels[key])label.lang=loginLanguage;
        const description=document.createElement("small");description.id="login-method-help-"+seen.size;CWSUI.setText(description, () => descriptions[method.type]);link.setAttribute("aria-describedby",description.id);
        copy.append(label,description);link.append(symbol,copy);methods.append(link);
      });
      primary.hidden=methods.children.length>0;
      if(directCode)text("[data-login-copy]",()=>t.intro,panel);
      else if(!standalone && seen.has("cws-password") && !grouped)text("[data-login-copy]",()=>_t("Kies CWS-wachtwoord op de beveiligde inlogpagina. Voor een nieuw account bevestigt u eerst uw e-mailadres en kiest u een wachtwoord. U kunt daar ook uw wachtwoord herstellen."),panel);
      else if(methods.children.length)text("[data-login-copy]",() => _t("Kies uw methode op de beveiligde inlogpagina. Gebruik het e-mailadres waarmee u toegang heeft tot CWS."),panel);
      if(standalone && seen.has("cws-password")){
        const account=document.createElement("div");
        account.className="login-account";
        for(const [path,label] of [["forgot",_t("Wachtwoord vergeten?")],["register",_t("CWS-account aanmaken")]]){
          const link=document.createElement("a");
          const target=new URL("https://account.cws-planning.com/account/"+path);
          target.searchParams.set("lang",L.get());
          target.searchParams.set("product","planning");
          link.href=target.href;
          link.referrerPolicy="no-referrer";
          link.dataset.loginAccount=path;
          CWSUI.setText(link,()=>label);
          account.append(link);
        }
        methods.after(account);
      }
      const emailHelp=$("[data-login-email-help]",panel);
      if(emailHelp){
        emailHelp.hidden=!directCode && !shared.some(m=>m.type==="onetimepin");
        if(directCode)text("p",()=>_t("Kies ‘Sign in with code’ en vul uw e-mailadres in. Voer de acht cijfers uit de CWS-mail binnen tien minuten in dezelfde browser in. Een apart CWS-wachtwoord is niet nodig."),emailHelp);
      }
    }catch(_){if(productWebsite){unavailable();return;}text("[data-login-copy]",() => _t("Open de beveiligde inlogpagina en kies daar de beschikbare methode. Uw bedrijfstoegang wordt na het aanmelden gecontroleerd."),panel);}
  }
  setupLogin();

  const filter = $("[data-module-filter]");
  filter?.addEventListener("input", () => {
    const query = filter.value.trim().toLocaleLowerCase(L.locale());
    let count = 0;
    $$("[data-module-search]").forEach(module => { const matches = (module.textContent + " " + module.dataset.moduleSearch).toLocaleLowerCase(L.locale()).includes(query); module.hidden = !matches; if (matches) count++; });
    text("[data-module-count]", () => count + (count === 1 ? _t(" module") : _t(" modules")));
    $("[data-no-modules]").hidden = count !== 0;
  });
  let videoSeekRequest = 0;
  $$("[data-seek]").forEach(chapter => chapter.addEventListener("click", async () => {
    const video = $("#product-video");
    if (!video) return;
    const sequence = ++videoSeekRequest;
    if(video.getBoundingClientRect().top<80)video.scrollIntoView({block:"center"});
    const mediaEvent = type => new Promise(resolve => {
      const finish = () => { clearTimeout(timer); video.removeEventListener(type, finish); video.removeEventListener("error", finish); resolve(); };
      const timer = setTimeout(finish, 5000);
      video.addEventListener(type, finish, {once:true});
      video.addEventListener("error", finish, {once:true});
    });
    if (video.readyState < 1) await mediaEvent("loadedmetadata");
    if (sequence !== videoSeekRequest || video.readyState < 1 || video.error) return;
    const target = Math.min(Number(chapter.dataset.seek), video.duration || 0);
    video.pause();
    if (Math.abs(video.currentTime - target) > 0.1) {
      const sought = mediaEvent("seeked");
      video.currentTime = target;
      await sought;
    }
    if (sequence !== videoSeekRequest || video.error) return;
    try { await video.play(); } catch (_) { video.focus(); }
  }));

  const contact = $("#contact-form");
  if (contact) {
    const initialInterest = new URLSearchParams(location.search).get("interest");
    if ([...contact.elements.interest.options].some(option => option.value === initialInterest)) contact.elements.interest.value = initialInterest;
    contact.addEventListener("submit", async event => {
      event.preventDefault();
      if (!contact.reportValidity()) return;
      const submit = $("button[type=submit]", contact);
      submit.disabled = true;
      showFormStatus(contact, _t("Uw aanvraag wordt verstuurd…"));
      const data = Object.fromEntries(new FormData(contact).entries());
      try {
        const result = await api("/api/enquiries", { method:"POST", body:JSON.stringify(data) });
        showFormStatus(contact, _t("Uw aanvraag is ontvangen. Bewaar eventueel deze referentie: ") + String(result.id || "ontvangen") + ".", "success");
        contact.reset();
      } catch (error) {
        showFormStatus(contact, errorMessage(error) + _t(" Uw ingevulde gegevens zijn behouden."), "error");
      } finally { submit.disabled = false; }
    });
  }

  function configuredDemoOrigin() {
    try {
      const target = new URL(config.demoOrigin);
      const local = ["localhost", "127.0.0.1", "[::1]"];
      const localDevelopment = local.includes(location.hostname) && local.includes(target.hostname) && target.protocol === "http:";
      if (target.protocol !== "https:" && !localDevelopment) return "";
      if (target.username || target.password || target.pathname !== "/" || target.search || target.hash) return "";
      return target.origin;
    } catch (_) { return ""; }
  }
  function demoHandoff(value) {
    const origin = configuredDemoOrigin();
    if (!origin || typeof value !== "string") return "";
    try {
      const target = new URL(value);
      if (target.origin !== origin || target.username || target.password || target.pathname !== "/start/" || target.search) return "";
      // The signed grant belongs in the fragment, never a request URL or log.
      if (!/^#[A-Za-z0-9._~-]{20,4096}$/.test(target.hash)) return "";
      return target.href;
    } catch (_) { return ""; }
  }
  // Only public catalogue hints may cross the website/demo boundary. The
  // signed grant still comes exclusively from the validated server response.
  const demoQuery = new URLSearchParams(location.search);
  const branchPath = /^\/voor-wie\/([a-z0-9-]+)\/$/.exec(location.pathname.replace(/^\/(?:de|en)(?=\/)/,""))?.[1];
  const requestedDemo = demoChoice(demoQuery.get("sector") || branchPath);
  const unlistedSector = trialSector && !demoChoice(trialSector) ? trialSector : null;
  updateDemoLinks(requestedDemo?.id);
  function withDemoSelection(value) {
    const target = new URL(CWSUI.url(value));
    if (requestedDemo) target.searchParams.set("sector", requestedDemo.id);
    if (requestedDemoLanguage) target.searchParams.set("lang", requestedDemoLanguage);
    if (unlistedSector) target.searchParams.set("trialSector", unlistedSector);
    return target.href;
  }
  const demoRequest = $("#demo-request-form");
  if (demoRequest && demoQuery.get('resume')==='1' && configuredDemoOrigin()) {
    // The link contains no bearer token. Only a current HttpOnly gateway
    // session can resume the demo, otherwise /start/ offers a new request.
    location.replace(new URL('/start/',configuredDemoOrigin()).href);
    return;
  }
  if (demoRequest) {
    const submit = $('button[type="submit"]', demoRequest);
    const continuation = $("[data-demo-continue]", demoRequest);
    const status = $(".form-status", demoRequest);
    const controls = $$("input,textarea,button", demoRequest);
    if (unlistedSector && !requestedDemo) {
      const note = document.createElement('p');
      note.className = 'notice demo-selection-notice';
      note.dataset.trialIndustry = unlistedSector;
      const name = window.CWSTrialStart.sectorLabel(unlistedSector);
      note.textContent = ({
        nl: 'Voor ' + name + ' is er geen aparte demo. Na de aanvraag kies je een van de elf voorbeelden. Je gratis proefperiode blijft ingesteld op ' + name + '.',
        de: 'Für ' + name + ' gibt es keine eigene Demo. Nach der Anfrage wählen Sie eines von elf Beispielen. Für den kostenlosen Test bleibt Ihre Branche gespeichert.',
        en: 'There is no dedicated demo for ' + name + '. After requesting access, choose one of eleven examples. Your free trial keeps your original industry.'
      })[L.get()];
      demoRequest.before(note);
    }
    if (requestedDemo) {
      const selected = document.createElement("p");
      selected.className = "notice demo-selection-notice";
      selected.dataset.demoSelection = requestedDemo.id;
      CWSUI.setText(selected, () => _t("Gekozen voorbeeld: {sector}. Na uw aanvraag staat deze branche voor u klaar. U kunt ook de andere voorbeelden proberen.", {sector:_t(requestedDemo.name)}));
      demoRequest.before(selected);
    }
    let pending = false, complete = false, requestId = "", lastRequestBody = "";
    const report = (message, kind = "error") => {
      showFormStatus(demoRequest, message, kind);
      status.setAttribute("role", kind === "error" ? "alert" : "status");
      status.focus();
    };
    const ready = Boolean(configuredDemoOrigin() && typeof crypto.randomUUID === "function");
    submit.disabled = !ready;
    if (!ready) showFormStatus(demoRequest, _t("De demo kan momenteel niet worden geopend. Probeer het later opnieuw of neem contact op via de contactpagina."), "error");
    demoRequest.addEventListener("input", event => {
      if (event.target.matches("input,textarea")) {
        event.target.setCustomValidity("");
        event.target.removeAttribute("aria-invalid");
      }
    });
    demoRequest.addEventListener("submit", async event => {
      event.preventDefault();
      if (!ready || pending || complete) return;
      for (const name of ["name", "company"]) {
        const field = demoRequest.elements[name];
        field.setCustomValidity(field.value.trim() ? "" : _t("Vul dit veld in."));
      }
      if (!demoRequest.reportValidity()) {
        const invalid = $(":invalid", demoRequest);
        invalid?.setAttribute("aria-invalid", "true");
        invalid?.focus();
        return;
      }
      const payload = {
        name:demoRequest.elements.name.value.trim(), company:demoRequest.elements.company.value.trim(),
        email:demoRequest.elements.email.value.trim(), message:demoRequest.elements.message.value.trim(),
        acceptPrivacy:demoRequest.elements.acceptPrivacy.checked, website:demoRequest.elements.website.value.trim()
      };
      const serialized = JSON.stringify(payload);
      // Retrying an unanswered request is idempotent. Editing the details starts a new request.
      if (!requestId || serialized !== lastRequestBody) requestId = crypto.randomUUID();
      lastRequestBody = serialized;
      pending = true;
      continuation.hidden = true;
      controls.forEach(control => { control.disabled = true; });
      demoRequest.setAttribute("aria-busy", "true");
      showFormStatus(demoRequest, _t("Uw demoaanvraag wordt verwerkt…"));
      try {
        const result = await api("/api/demo/request", {method:"POST",body:JSON.stringify({...payload,requestId})});
        if (result.id === "received" && !result.handoffUrl) {
          report(_t("Uw aanvraag is ontvangen."), "success");
          complete = true;
          return;
        }
        const approvedHandoff = demoHandoff(result.handoffUrl);
        if (!approvedHandoff) throw new Error(_t("Uw aanvraag is ontvangen, maar de demo kon niet veilig worden geopend. Probeer het opnieuw of neem contact op."));
        const handoff = withDemoSelection(approvedHandoff);
        complete = true;
        continuation.href = handoff;
        continuation.hidden = false;
        report(_t("Uw aanvraag is ontvangen. De branchevoorbeelden worden geopend. Gebruik ‘Open de demo’ als u op deze pagina blijft."), "success");
        location.assign(handoff);
      } catch (error) {
        if (error.code === "DEMO_REQUEST_CONFLICT") requestId = "";
        report(errorMessage(error) + _t(" Uw ingevulde gegevens zijn behouden."));
      } finally {
        pending = false;
        demoRequest.removeAttribute("aria-busy");
        controls.forEach(control => { control.disabled = false; });
        submit.disabled = complete || !ready;
      }
    });
  }

  let catalogPromise;
  const getCatalog = () => catalogPromise ||= api("/api/billing/catalog");
  async function populatePlans() {
    if (!$("[data-plan-grid]")) return;
    const notice = $("[data-catalog-notice] span");
    try {
      const catalog = await getCatalog();
      const acceptsOrders = catalog.mode !== "test" && (catalog.orderIntakeAvailable ?? (catalog.checkoutAvailable && catalog.mode === "live"));
      const plans = Array.isArray(catalog.plans) ? catalog.plans : [];
      // During a rolling upgrade a host may still serve the two legacy tariffs.
      // Do not match several different packages by monthly/yearly period alone.
      const legacy = $("#legacy-pricing");
      if (legacy && plans.some(plan => plan.enabled) && !plans.some(plan => plan.enabled && modulePlans.has(plan.id))) {
        $("[data-plan-grid]").replaceWith(legacy.content.cloneNode(true));
      }
      let orderable = false;
      $$("[data-plan-interval]").forEach(card => {
        // Never replace published prices with amounts from a provider test environment.
        const plan = (acceptsOrders || catalog.mode === "live") ? plans.find(item => item.interval === card.dataset.planInterval && item.enabled
          && (!card.dataset.planId || item.id === card.dataset.planId)) : null;
        const priced = Number.isSafeInteger(plan?.amountCents) && plan.amountCents > 0;
        if (!priced) return;
        text("[data-plan-price]", () => money(plan.amountCents, plan.currency), card);
        if (card.dataset.planId) {
          if (acceptsOrders) {
            const action = $("[data-plan-action]",card);
            orderable = true;
            action.href = publicOrderLink(plan.id);
            CWSUI.setText(action, () => _t(plan.interval === "month" ? "Kies maandbetaling" : "Kies jaarbetaling"));
            action.setAttribute("aria-label", planName(plan)+" · "+action.textContent+" · "+money(plan.amountCents,plan.currency));
          }
          return;
        }
        const period = plan.interval === "year" ? _t("jaar") : _t("maand");
        text("[data-plan-tax]", () => _t("Exclusief btw · ") + (plan.paymentType === "recurring" ? _t("per ") : _t("voor één ")) + period, card);
        const description = $(".plan-description", card);
        if (description) CWSUI.setText(description, () => plan.paymentType === "recurring"
          ? _t("Een abonnement met automatische vervolgbetalingen per ") + period + _t(" via een ondersteunde betaalroute.")
          : _t("Eén ") + period + _t(" met één voorafgaande betaling. Er volgt geen automatische verlenging."));
        const limits = [];
        if (Number.isInteger(plan.seatLimit)) limits.push(_t("Tot ") + plan.seatLimit + _t(" accounts per bedrijfsomgeving"));
        limits.push(planModuleLabel(plan));
        text("[data-plan-limits]", () => limits.join(" · "), card);
        const action = $("[data-plan-action]", card);
        if (acceptsOrders) {
          orderable = true;
          action.href = publicOrderLink(plan.id);
          CWSUI.setText(action, () => _t(plan.interval === "month" ? "Kies maandbetaling" : "Kies jaarbetaling"));
        }
      });
      if (notice) CWSUI.setText(notice, () => orderable
        ? _t("De beschikbare betaalmethoden en het totaal inclusief btw worden op de betaalpagina getoond.")
        : _t("De tarieven staan hierboven. Online bestellen is nog niet beschikbaar; u kunt de demo aanvragen of informatie vragen over uw pakket."));
    } catch (_) {
      if (notice) CWSUI.setText(notice, () => _t("De gepubliceerde tarieven staan hierboven. De actuele online bestelbaarheid kan nu niet worden gecontroleerd. Vraag informatie aan vóór u bestelt."));
    }
  }
  populatePlans();

  const checkout = $("#checkout-form");
  function setCheckoutProgress(current) {
    $$("[data-checkout-step]").forEach((item,index)=>{
      if(index===current)item.setAttribute("aria-current","step");else item.removeAttribute("aria-current");
      item.classList.toggle("complete",index<current);
      CWSUI.setText($(".step-index",item), () => index<current?"✓":String(index+1));
    });
  }
  async function setupCheckout() {
    if (!checkout) return;
    const message = $("[data-checkout-message]"), messageText = $("span", message), content = $("[data-checkout-content]");
    const search = new URLSearchParams(location.search), resumeOrderId = search.get("orderId"), expectedCompany = search.get("company");
    const publicEntry = appOrigin !== location.origin && !search.has("orderId") && !search.has("company") && !search.has("draft");
    if (appOrigin !== location.origin && !publicEntry) {
      message.hidden = true;
      const handoff = $("[data-checkout-handoff]"); handoff.hidden = false;
      $("a.button", handoff).href = appLink("/betalen/" + location.search);
      const summaryLink = $('[data-order-summary-link]');
      if (summaryLink) summaryLink.href = appLink('/betalen/' + location.search);
      return;
    }
    if(resumeOrderId&&!/^[a-zA-Z0-9_-]{1,160}$/.test(resumeOrderId)) {CWSUI.setText(messageText, () => _t("De bestellingsverwijzing is niet geldig. Open de bestelling vanuit uw abonnementsoverzicht."));return;}
    const tr=(nl,en,de)=>({nl,en,de}[L.get()]||en);
    const setupHelp=()=>tr("Na betaling ontvangt u een bevestiging. Log daarna met dit adres in om uw bedrijf in te stellen.","After payment you will receive confirmation. Sign in with this address to set up your company.","Nach der Zahlung erhalten Sie eine Bestätigung. Melden Sie sich mit dieser Adresse an, um Ihr Unternehmen einzurichten.");
    if(publicEntry && location.hash.startsWith("#receipt=")){
      const receipt=location.hash.slice(9);
      // Only a public landing path may accompany a first-party status poll.
      // No tracking code or third-party requests run on this payment page.
      function consentedLanding(){
        try{
          if(location.origin!=="https://www.cws-planning.com")return;
          const now=Date.now(),grant=JSON.parse(localStorage.getItem("cws.analytics-consent.v2"));
          const entry=JSON.parse(sessionStorage.getItem("cws.organic.v1"));
          if(grant?.value==="granted"&&Number.isFinite(grant.at)&&now-grant.at<180*86400000&&
             entry?.grant===grant.at&&Number.isFinite(entry.at)&&entry.at>=grant.at&&entry.at<=now&&now-entry.at<86400000&&
             typeof entry.landing==="string"&&entry.landing.length<=160&&/^\/[a-z0-9/-]*$/.test(entry.landing)){
            return {consent:true,landing:entry.landing};
          }
          sessionStorage.removeItem("cws.organic.v1");
        }catch{}
      }
      window.addEventListener("storage",e=>{if(e.key==="cws.analytics-consent.v2"||e.key===null)consentedLanding();});

      content.hidden=true;message.hidden=false;
      const area=document.createElement("section");area.className="checkout-stage";message.after(area);
      const note=document.createElement("p"),action=document.createElement("a");
      action.className="button";area.append(note,action);action.hidden=true;
      const check=async(attempt=0)=>{
        messageText.textContent=tr("Betaling controleren…","Checking payment…","Zahlung wird geprüft…");
        action.hidden=true;
        try{
          const result=await api("/api/billing/draft",{method:"POST",body:JSON.stringify({action:"receipt",receipt,organic:consentedLanding()})});
          if(result.status==="paid"){
            try{sessionStorage.removeItem("cws.organic.v1");}catch{}
            messageText.textContent=tr("Betaling ontvangen","Payment received","Zahlung eingegangen");
            note.textContent=tr("Uw abonnement is actief. Log in met het e-mailadres van uw bestelling om uw bedrijf in te stellen.","Your subscription is active. Sign in with your order email to set up your company.","Ihr Abonnement ist aktiv. Melden Sie sich mit der E-Mail-Adresse Ihrer Bestellung an.");
            const next="/beheer/?"+new URLSearchParams({tab:"instellingen",expectedCompany:result.companyId,lang:L.get()});
            action.href=productWebsite?appLink(next):"/inloggen/?"+new URLSearchParams({next,lang:L.get()});
            action.textContent=tr("Inloggen en bedrijf instellen","Sign in and set up company","Anmelden und Unternehmen einrichten");action.hidden=false;return;
          }
          if(result.status==="stopped"){
            messageText.textContent=tr("Betaling niet voltooid","Payment not completed","Zahlung nicht abgeschlossen");
            action.href="/betalen/";action.textContent=tr("Opnieuw bestellen","Start a new order","Neu bestellen");action.hidden=false;return;
          }
          if(attempt<12){setTimeout(()=>check(attempt+1),2500);return;}
        }catch(_){}
        messageText.textContent=tr("Betaling nog niet bevestigd. Betaal niet opnieuw. Controleer uw e-mail.","Payment not yet confirmed. Do not pay again. Check your email.","Zahlung noch nicht bestätigt. Bitte nicht erneut bezahlen. Prüfen Sie Ihre E-Mails.");
        action.href=location.href;action.textContent=tr("Opnieuw controleren","Check again","Erneut prüfen");action.hidden=false;
        action.onclick=e=>{e.preventDefault();action.onclick=null;void check();};
      };
      await check();return;
    }
    let catalog, companies, company;
    try {
      [catalog, companies] = await Promise.all([getCatalog(), publicEntry ? null : api("/api/companies")]);
    } catch (error) {
      CWSUI.setText(messageText, () => errorMessage(error));
      const link = document.createElement("a"); link.className = "text-link"; link.href = location.href; CWSUI.setText(link, () => error.status === 401 ? _t("Opnieuw inloggen en verdergaan") : _t("Opnieuw proberen"));
      messageText.append(document.createTextNode(" "), link); return;
    }
    if (!publicEntry) {
      const validDraft = /^[a-f0-9]{64}$/.test(search.get("draft") || "");
      const companySelection = signupPath + (validDraft ? "&draft=" + search.get("draft") : "");
      if (expectedCompany && expectedCompany !== companies.selectedCompanyId) {
        const copy = document.createElement("span"), link = document.createElement("a"); link.className = "text-link";
        messageText.replaceChildren(copy, document.createTextNode(" "), link);
        offerPaymentCompany(companies, expectedCompany, copy, link, "/betalen/" + location.search, validDraft ? companySelection : undefined);
        return;
      }
      const companyId = companies.selectedCompanyId;
      company = (companies.companies || []).find(item => item.id === companyId);
      if (!companyId || !company) {
        CWSUI.setText(messageText, () => _t("Kies of maak eerst de bedrijfsomgeving waarvoor u wilt betalen. "));
        const link = document.createElement("a"); link.className = "text-link"; link.href = appLink(companySelection);
        CWSUI.setText(link, () => _t("Naar bedrijfskeuze")); messageText.append(link); return;
      }
      if (!pinPaymentContext(companies)) {if (!paymentBlocked) CWSUI.setText(messageText, () => _t("Uw ingelogde account kon niet worden gecontroleerd. Open uw bedrijfsomgeving opnieuw.")); return;}
      if (company.role !== "admin" || companies.supportSession) { CWSUI.setText(messageText, () => _t("Alleen een bedrijfsbeheerder kan voor deze omgeving een abonnement afsluiten.")); return; }
      if (!["pending", "active"].includes(company.status)) {
        CWSUI.setText(messageText, () => _t("Deze bedrijfsomgeving kan momenteel geen abonnement afsluiten. Open uw abonnementsoverzicht om de toegang te controleren. "));
        const link = document.createElement("a"); link.className = "text-link"; link.href = appLink("/beheer/?tab=abonnement"); CWSUI.setText(link, () => _t("Abonnement bekijken")); messageText.append(link); return;
      }
    }
    let plans = (catalog.plans || []).filter(plan => plan.enabled && Number.isSafeInteger(plan.amountCents) && plan.amountCents > 0);
    const available = publicEntry ? (catalog.orderIntakeAvailable ?? catalog.checkoutAvailable) : catalog.checkoutAvailable;
    if (!available || !plans.length || !catalog.termsVersion) {
      CWSUI.setText(messageText, () => _t("Online betalen is voor deze omgeving nog niet beschikbaar. U kunt informatie aanvragen via de contactpagina."));
      const link = document.createElement("a"); link.className = "text-link";
      link.href = CWSUI.url((publicOrigin || location.origin) + "/contact/?interest=tarieven");
      CWSUI.setText(link, () => _t("Vraag informatie aan")); messageText.append(" ",link);
      return;
    }
    let resumeOrder=null, profile=null, draft=null;
    if (!publicEntry && !resumeOrderId && search.has("draft")) {
      try {
        draft = await paymentApi("/api/billing/draft-details", {method:"POST",body:JSON.stringify({draftId:search.get("draft")})});
        if (draft.orderId && draft.companyId) {
          location.replace(paymentRoute("/betalen/status/",draft.orderId,draft.companyId)); return;
        }
      } catch (error) {
        if (paymentBlocked) return;
        CWSUI.setText(messageText, () => error.code === "CHECKOUT_DRAFT_UNAVAILABLE" ? _t("Uw bestelgegevens zijn verlopen of horen bij een ander e-mailadres.") : errorMessage(error));
        const link = document.createElement("a"); link.className = "text-link";
        link.href = CWSUI.url((publicOrigin || location.origin) + "/betalen/");
        CWSUI.setText(link, () => _t("Bestelling opnieuw beginnen")); messageText.append(" ",link); return;
      }
    }
    try {
      if(resumeOrderId){
        const result=await paymentApi("/api/billing/status?orderId="+encodeURIComponent(resumeOrderId));
        resumeOrder=result.order;
        if(!resumeOrder||resumeOrder.id!==resumeOrderId)throw new Error(_t("De bewaarde bestelling kon niet worden gecontroleerd."));
        if(result.refreshError){CWSUI.setText(messageText, () => _t("De laatste betaalstatus kon niet worden gecontroleerd. Open de betaalstatus voordat u opnieuw probeert."));const link=document.createElement("a");link.href=paymentRoute("/betalen/status/",resumeOrderId,company.id);link.className="text-link";CWSUI.setText(link, () => _t("Betaalstatus bekijken"));messageText.append(" ",link);return;}
        if(!resumeOrder.resumable&&!result.canRetry){location.replace(paymentRoute("/betalen/status/",resumeOrderId,company.id));return;}
        if(!resumeOrder.plan||!resumeOrder.billing)throw new Error(_t("De opgeslagen pakket- of factuurgegevens ontbreken. Open uw abonnementsoverzicht."));
        const snapshot={...resumeOrder.plan,id:resumeOrder.planId||resumeOrder.plan.id,amountCents:resumeOrder.amountCents??resumeOrder.plan.amountCents,totalCents:resumeOrder.totalCents??resumeOrder.plan.totalCents,currency:resumeOrder.currency||resumeOrder.plan.currency,enabled:true};
        plans=[snapshot];
      }else if (!publicEntry && !draft){
        profile=await paymentApi("/api/billing/profile");
      }
    } catch(error) {
      if(paymentBlocked)return;
      if(resumeOrderId){CWSUI.setText(messageText, () => errorMessage(error));return;}
      // A temporary profile read failure may fall back to already-authorized company data.
      // The order still receives an explicit, reviewed address; no write is made here.
      profile=null;
    }
    if(paymentBlocked)return;
    const legal=catalog.legal;
    if(['cws-b2b-2026-12-03-v2','cws-b2b-2026-12-29-v3'].includes(catalog.termsVersion)&&(!legal||legal.version!==catalog.termsVersion||!/^[a-f0-9]{64}$/.test(legal.sha256||'')||!Array.isArray(legal.documents)||['terms','processing','exit'].some(id=>!legal.documents.some(doc=>doc.id===id)))){
      message.hidden=false;CWSUI.setText(messageText, () => _t('De contractdocumenten zijn niet volledig geladen. Open de betaalpagina opnieuw; er is geen betaling gestart.'));return;
    }
    if(legal){
      const downloads=$('[data-legal-downloads]',checkout),links=$('[data-legal-documents]',checkout),business=$('[data-business-declaration]',checkout);
      downloads.replaceChildren();links.replaceChildren();links.hidden=false;business.hidden=false;
      checkout.elements.acceptBusiness.disabled=false;checkout.elements.acceptBusiness.required=true;
      // These translations explain the same fixed package. The accepted version,
      // document bytes and server-side evidence remain the Dutch legal package.
      text('[data-business-text]',() => _t(legal.businessDeclaration),checkout);text('[data-legal-consent]',() => _t(legal.consentText),checkout);
      const legalLanguage=document.createElement('p');legalLanguage.className='field-hint legal-language-notice';L.bindText(legalLanguage,'De juridische documenten zijn in het Nederlands opgesteld. De Nederlandse tekst en de vermelde documentversie blijven van toepassing.');downloads.before(legalLanguage);
      legal.documents.filter(doc=>['terms','processing','exit'].includes(doc.id)).forEach(doc=>{
        const row=document.createElement('p'),read=document.createElement('a'),pdf=document.createElement('a');
        read.href=new URL(doc.url,publicOrigin||location.origin).href;CWSUI.setText(read, () => _t(doc.title)+' · '+doc.version);read.className='text-link';read.target='_blank';read.rel='noopener';
        pdf.href=new URL(doc.pdfUrl,publicOrigin||location.origin).href;CWSUI.setText(pdf, () => _t(doc.title)+_t(' (PDF)'));pdf.download='';pdf.target='_blank';pdf.rel='noopener';
        row.append(read);links.append(row);downloads.append(pdf,document.createElement('br'));
      });
      const version=document.createElement('span');CWSUI.setText(version, () => _t('Documentpakket ')+legal.version);downloads.append(version);
      const registration=checkout.elements['billing-registrationId'];registration.required=false;registration.pattern='[0-9]{8}';registration.maxLength=8;registration.inputMode='numeric';
      registration.setAttribute('aria-describedby','business-registration-help');
      const registrationLabel=checkout.querySelector('label[for="billing-registrationId"]');if(registrationLabel)CWSUI.setText(registrationLabel, () => _t('KvK-nummer (optioneel)'));
      const help=document.createElement('p');help.id='business-registration-help';help.className='field-hint';CWSUI.setText(help, () => _t('Alleen voor bedrijven. Een KvK-nummer bestaat uit acht cijfers.'));registration.after(help);
    }
    content.hidden = false;
    const summaryLink = $('[data-order-summary-link]');
    if (summaryLink) summaryLink.href = '#bestelling';
    if (catalog.mode === "test") CWSUI.setText(messageText, () => _t("Testbetaling: deze route controleert de betaalafhandeling en activeert geen live abonnement."));
    else message.hidden = true;
    if (publicEntry) {
      $(".checkout-identity", checkout).hidden = true;
      $("[data-account-field]",checkout).hidden = false;
      const accountEmail = checkout.elements.accountEmail;
      accountEmail.disabled = false; accountEmail.required = true;
      checkout.elements["billing-name"].maxLength = 140;
      text("[data-account-label]", () => _t("Uw e-mailadres voor toegang *"), checkout);
      text("[data-account-help]", () => setupHelp(), checkout);
      text(".checkout-section-title + .form-intro", () => _t("Vul uw contact- en factuurgegevens in."), checkout);
      // Keep the business declaration and recurring mandate explicit.
      const consent=$("[data-legal-consent]",checkout);
      const terms=document.createElement("a");
      terms.href=new URL(legal?.documents.find(d=>d.id==="terms")?.url || $("a",consent)?.href || "/voorwaarden/",publicOrigin||location.origin).href;
      terms.target="_blank";terms.rel="noopener";terms.className="text-link";
      const before=document.createElement("span"),after=document.createElement("span");
      consent.removeAttribute("data-cws-i18n-node");
      consent.replaceChildren(before," ",terms,after);
      if(legal){
        const dialog=document.createElement("dialog");dialog.id="order-terms";
        dialog.style.cssText="max-width:min(90vw,640px);padding:24px;border:1px solid #bfd4f0;border-radius:12px;color:#11243a";
        const title=document.createElement("h2");title.id="order-terms-heading";dialog.setAttribute("aria-labelledby",title.id);
        const close=document.createElement("button");close.type="button";close.className="button";
        CWSUI.setText(title,()=>tr("Voorwaarden","Terms","Bedingungen"));
        CWSUI.setText(close,()=>tr("Sluiten","Close","Schließen"));
        const docs=$("[data-legal-documents]",checkout),downloads=$("[data-legal-downloads]",checkout);
        const privacy=$('a[href*="/privacy/"]',$("[data-checkout-stage='1']",checkout))?.closest("p");
        dialog.append(title,docs,$(".legal-language-notice",checkout),downloads);
        if(privacy)dialog.append(privacy);
        dialog.append(close);document.body.append(dialog);
        terms.href="#order-terms";terms.removeAttribute("target");terms.setAttribute("aria-haspopup","dialog");
        terms.addEventListener("click",event=>{event.preventDefault();event.stopPropagation();dialog.showModal();});
        close.addEventListener("click",()=>dialog.close());
      }
      const labels=()=>({
        nl:["Ik ga akkoord met de","Voorwaarden","Verder naar betaalkeuze","Betaalkeuze"],
        en:["I agree to the","Terms","Choose payment method","Payment method"],
        de:["Ich akzeptiere die","Bedingungen","Weiter zur Zahlungsart","Zahlungsart"]
      }[L.get()]);
      CWSUI.setText(before,()=>labels()[0]);CWSUI.setText(terms,()=>labels()[1]);CWSUI.setText(after,()=>".");
      text("[data-checkout-next='1']",()=>labels()[2],checkout);
      text("[data-checkout-step='2'] span:last-child",()=>labels()[3]);
      text("[data-checkout-stage='2'] .form-intro",()=>tr("U betaalt veilig via Mollie. U kunt daarna inloggen en uw bedrijf instellen.","Pay securely with Mollie. Then sign in and set up your company.","Bezahlen Sie sicher über Mollie. Melden Sie sich danach an und richten Sie Ihr Unternehmen ein."),checkout);
      text("button[type=submit]",()=>tr("Bestellen en betalen","Order and pay","Zahlungspflichtig bestellen"),checkout);
      $("[data-checkout-stage='2'] .form-note",checkout).hidden=true;
    } else {
      text("[data-checkout-company]",() => company.name||_t("Uw bedrijfsomgeving"));
      text("[data-checkout-identity]",() => _t("Aangemeld als ")+paymentContext.email);
    }
    const planSelect = checkout.elements.planId;
    if (plans.some(plan => modulePlans.has(plan.id))) {
      // Keep structural equivalents adjacent. Never replace a draft or a
      // stored order with a different period or a cheaper default package.
      const order = Array.from(modulePlans.keys());
      const rank = item => modulePlans.has(item.id) ? order.indexOf(item.id) : order.length;
      plans.sort((a,b) => rank(a) - rank(b));
      text("[data-checkout-stage='0'] .form-intro", () => tr(
        "Bij elk pakket kunnen vijf gebruikers plannen en kunnen gasten gratis reageren. Capaciteit en Planbord zijn afzonderlijk beschikbaar of samen in Compleet.",
        "Every plan includes five users and free guest replies. Choose Capacity or Planning board separately, or get both with Complete.",
        "Jedes Paket umfasst fünf Benutzer und kostenlose Gastreaktionen. Kapazität und Plantafel sind einzeln oder zusammen im Komplettpaket erhältlich."),checkout);
    }
    plans.forEach(plan => { const option = document.createElement("option"); option.value = plan.id; CWSUI.setText(option, () => planName(plan) + " · " + (plan.paymentType === "recurring" ? _t("per ") : _t("één ")) + (plan.interval === "year" ? _t("jaar") : _t("maand")) + (plan.paymentType === "oneoff" ? _t(" vooruit") : "")); planSelect.append(option); });
    const selected = resumeOrder ? plans[0].id : draft?.planId ?? search.get("plan");
    if (plans.some(plan => plan.id === selected)) planSelect.value = selected;
    else if (selected || publicEntry) {
      const placeholder = document.createElement("option"); placeholder.value = ""; CWSUI.setText(placeholder, () => _t("Kies uw pakket")); placeholder.disabled = true;
      planSelect.prepend(placeholder); planSelect.value = "";
      if (selected) { const notice = $("[data-resume-notice]"); notice.hidden = false; CWSUI.setText(notice, () => _t("Het eerder gekozen pakket is niet beschikbaar. Kies hieronder zelf een ander pakket voordat u verdergaat.")); }
    }
    if(resumeOrder){planSelect.disabled=true;const notice=$("[data-resume-notice]");notice.hidden=false;CWSUI.setText(notice, () => _t("Bewaarde bestelling ")+resumeOrder.id+_t(". Pakket en factuurgegevens zijn hersteld. Een nieuwe betaalpoging blijft aan deze bestelling gekoppeld."));}
    const planOptions=$("[data-plan-options]",checkout);
    plans.forEach(plan=>{
      const label=document.createElement("label");label.className="plan-option";
      const radio=document.createElement("input");radio.type="radio";radio.name="planChoice";radio.value=plan.id;radio.checked=plan.id===planSelect.value;radio.required=true;radio.disabled=Boolean(resumeOrder);
      const copy=document.createElement("span");copy.className="plan-option-copy";
      const title=document.createElement("strong");
      if(modulePlans.has(plan.id)) {
        const packageName=document.createElement("strong");
        CWSUI.setText(packageName,()=>planName(plan));
        copy.append(packageName);
        title.className="plan-choice-period";
      }
      CWSUI.setText(title, () => plan.interval==="year"?_t("Per jaar"):_t("Per maand"));
      const price=document.createElement("span");price.className="plan-option-price";CWSUI.setText(price, () => money(plan.amountCents,plan.currency));
      const description=document.createElement("small");CWSUI.setText(description, () => _t("Excl. btw · ")+(plan.paymentType==="recurring"?_t("automatische verlenging"):_t("eenmalig vooruit")));
      copy.append(title,price,description);label.append(radio,copy);
      const monthly=plans.find(item=>item.interval==="month"&&(!modulePlans.has(plan.id)||item.id===plan.id.replace(/-year$/,"-month"))&&item.paymentType===plan.paymentType&&item.currency===plan.currency&&item.seatLimit===plan.seatLimit&&JSON.stringify(item.moduleIds)===JSON.stringify(plan.moduleIds));
      if(plan.interval==="year"&&monthly&&monthly.amountCents*12>plan.amountCents){const saving=document.createElement("span");saving.className="plan-saving";CWSUI.setText(saving, () => _t("Bespaar ")+money(monthly.amountCents*12-plan.amountCents,plan.currency)+_t(" per jaar"));copy.append(saving);}
      radio.addEventListener("change",()=>{if(radio.checked&&!paymentBlocked&&!checkoutBusy){planSelect.value=radio.value;void updatePlan();}});
      planOptions.append(label);
    });
    if(plans.length){planSelect.tabIndex=-1;planSelect.setAttribute("aria-hidden","true");$(".plan-select-fallback",checkout).classList.add("sr-only");}
    const settings=company?.settings||{};
    const billing={name:company?.name||"",email:settings.invoiceEmail||settings.billingEmail||company?.contactEmail||companies?.user?.email||"",addressLine:settings.address||"",postalCode:settings.postalCode||"",city:settings.city||"",country:settings.country||"NL",vatId:settings.vatNumber||settings.vatId||"",registrationId:settings.registrationNumber||settings.registrationId||"",...(profile?.billing||{}),...(draft?.billing||{}),...(resumeOrder?.billing||{})};
    ["name","email","addressLine","postalCode","city","country","vatId","registrationId"].forEach(key=>{
      const control=checkout.elements["billing-"+key];if(!control)return;
      if(key==="country"&&billing[key]&&!Array.from(control.options).some(option=>option.value===billing[key])){const option=document.createElement("option");option.value=billing[key];CWSUI.setText(option, () => billing[key]+_t(" · offerte aanvragen"));option.disabled=true;control.append(option);}
      control.value=String(billing[key]||"");
    });
    const submit = $("button[type=submit]", checkout), recurringConsent = $("[data-recurring-consent]");
    const stages=$$("[data-checkout-stage]",checkout);
    let methodRequest=0,methodsReady=false,checkoutBusy=false,currentStep=0,idempotencyKey="",requestFingerprint="";
    paymentStops.add(() => { methodRequest++; methodsReady = false; submit.disabled = true; });
    const planNow=()=>plans.find(item=>item.id===planSelect.value);
    const planTotal=plan=>Number.isSafeInteger(plan.totalCents)?plan.totalCents:Math.round(plan.amountCents*(1+(plan.taxRateBps||0)/10000));
    function changeStage(step,focus=true){
      if(paymentBlocked||checkoutBusy)return;
      currentStep=step;stages.forEach((stage,index)=>stage.hidden=index!==step);setCheckoutProgress(step);
      if(focus){$("h2",stages[step]).focus({preventScroll:true});checkout.scrollIntoView({behavior:reducedMotion.matches?"instant":"smooth",block:"start"});}
    }
    function stageValid(step){
      for(const field of $$("input,select,textarea",stages[step])){
        if(field.disabled||field.closest("[hidden]")&&step===currentStep)continue;
        if(!field.checkValidity()){changeStage(step,false);field.reportValidity();return false;}
      }return true;
    }
    function billingValue(){return Object.fromEntries(["name","email","addressLine","postalCode","city","country","vatId","registrationId"].map(key=>[key,String(checkout.elements["billing-"+key]?.value||"").trim()]));}
    function review(){
      const plan=planNow(), b=billingValue();if(!plan)return;
      const root=$("[data-checkout-review]");root.replaceChildren();
      const entries=[
        [_t("Bedrijf en factuurgegevens"),b.name,[b.addressLine,[b.postalCode,b.city].filter(Boolean).join(" "),b.country,b.email || (publicEntry ? checkout.elements.accountEmail.value.trim() : paymentContext.email),b.vatId?_t("Btw-nummer: ")+b.vatId:"",b.registrationId?_t("KvK- of ondernemingsnummer: ")+b.registrationId:""].filter(Boolean).join("\n")],
        [_t("Uw pakket"),planName(plan),[planModuleLabel(plan),(Number.isInteger(plan.seatLimit)?_t("Maximaal ")+plan.seatLimit+_t(" accounts per bedrijfsomgeving"):"")].filter(Boolean).join(" · ")],
        [_t("Periode en betaling"),plan.interval==="year"?_t("Twaalf maanden toegang"):_t("Eén maand toegang"),plan.paymentType==="recurring"?_t("Automatische vervolgbetaling van ")+money(planTotal(plan),plan.currency)+_t(" inclusief btw (")+money(plan.amountCents,plan.currency)+_t(" exclusief btw) per ")+(plan.interval==="year"?_t("jaar"):_t("maand"))+_t(". Bij opzeggen blijft uw toegang behouden tot het einde van de betaalde periode."):_t("Eenmalig vooruitbetalen. Er volgt geen automatische verlenging.")],
      ];
      if (publicEntry) entries.unshift([_t("E-mailadres voor toegang"), checkout.elements.accountEmail.value.trim(), setupHelp()]);
      entries.forEach(([label,title,copy])=>{const block=document.createElement("div");block.className="review-block";const key=document.createElement("span");key.className="review-label";CWSUI.setText(key, () => label);const h=document.createElement("h3");CWSUI.setText(h, () => title);const p=document.createElement("p");CWSUI.setText(p, () => copy);block.append(key,h,p);root.append(block);});
    }
    async function advance(step) {
      if(paymentBlocked||checkoutBusy||!stageValid(step))return;
      if(step<2){
        review();changeStage(step+1);
        if(publicEntry && step===1)await updatePlan({selectPayment:true});
        return;
      }
      if (!publicEntry || !methodsReady || !stageValid(0) || !stageValid(1) || !checkout.elements.acceptTerms.checked) return;
      checkoutBusy = true;
      const controls = $$("button,input,select",checkout).filter(control => !control.disabled);
      const payload = {planId:planSelect.value,accountEmail:checkout.elements.accountEmail.value.trim(),billing:billingValue(),method:checkout.elements.method.value,acceptTerms:true,termsVersion:catalog.termsVersion,...(legal?{legalDigest:legal.sha256}:{})};
      Object.assign(payload,{action:"pay",language:L.get(),acceptRecurring:checkout.elements.acceptRecurring.checked,
        acceptBusiness:checkout.elements.acceptBusiness.checked,totalCents:planTotal(planNow()),interval:planNow().interval});
      const fingerprint=JSON.stringify(payload);
      if(fingerprint!==requestFingerprint){
        requestFingerprint=fingerprint;
        idempotencyKey=Array.from(crypto.getRandomValues(new Uint8Array(32)),v=>v.toString(16).padStart(2,"0")).join("");
      }
      payload.receipt=idempotencyKey;
      controls.forEach(control => control.disabled = true);
      checkout.setAttribute("aria-busy","true");
      const restoreForm = () => {
        controls.forEach(control => control.disabled = false);
        checkout.removeAttribute("aria-busy"); checkoutBusy = false;
      };
      try {
        const result = await api("/api/billing/draft", {method:"POST",body:JSON.stringify(payload)});
        if(result.status){location.replace("/betalen/?lang="+L.get()+"#receipt="+payload.receipt);return;}
        const target=new URL(result.checkoutUrl);
        const ideal=payload.method==="ideal" && target.hostname==="pay.ideal.nl";
        if(target.protocol!=="https:" || target.username || target.password || target.port || !(ideal || target.hostname==="mollie.com" || target.hostname.endsWith(".mollie.com")))throw new Error(_t("De betaalroute is niet beschikbaar."));
        window.addEventListener("pageshow",restoreForm,{once:true});
        location.assign(target.href);
      } catch (error) {
        showFormStatus(checkout,errorMessage(error),"error");
        restoreForm();
      }
    }
    $$("[data-checkout-next]",checkout).forEach(button=>button.addEventListener("click",()=>void advance(Number(button.dataset.checkoutNext))));
    $$("[data-checkout-back]",checkout).forEach(button=>button.addEventListener("click",()=>changeStage(Number(button.dataset.checkoutBack))));
    async function updatePlan(options = {}) {
      if (paymentBlocked || checkoutBusy) return;
      const previousMethod = checkout.elements.method?.value;
      const sequence = ++methodRequest, plan = planNow();
      methodsReady = false; submit.disabled = true;
      const methodsContainer = $("[data-payment-methods]");methodsContainer.replaceChildren();
      text("[data-payment-help]", () => _t("Beschikbare betaalmethoden worden opgehaald…"));
      const summaryMethods=$("[data-summary-methods]");summaryMethods?.replaceChildren();
      const explainer=$("[data-payment-explainer]");if(explainer)explainer.hidden=true;
      $$("input[name=planChoice]",checkout).forEach(radio=>radio.checked=radio.value===planSelect.value);
      if (!plan) { text("[data-payment-help]", () => _t("Kies eerst uw pakket bij de factuurgegevens.")); return; }
      const total = planTotal(plan);
      const period = plan.interval === "year" ? _t("jaar") : _t("maand");
      text("[data-summary-includes]",() => [(Number.isInteger(plan.seatLimit)?_t("Tot ")+plan.seatLimit+_t(" accounts per bedrijfsomgeving"):""),planModuleLabel(plan)].filter(Boolean).join(" · "));
      text("[data-summary-plan]", () => planName(plan));text("[data-summary-period]", () => (plan.paymentType === "recurring" ? _t("Per ") : _t("Eén ")) + period);
      text("[data-summary-net]", () => money(plan.amountCents, plan.currency));text("[data-summary-tax]", () => money(total - plan.amountCents, plan.currency));text("[data-summary-total]", () => money(total, plan.currency));text("[data-payment-total]", () => money(total, plan.currency));
      recurringConsent.hidden = plan.paymentType !== "recurring";
      checkout.elements.acceptRecurring.required = plan.paymentType === "recurring";
      if(!options.languageOnly && !options.selectPayment){
        checkout.elements.acceptRecurring.checked = false;checkout.elements.acceptTerms.checked=false;
        if(checkout.elements.acceptBusiness)checkout.elements.acceptBusiness.checked=false;
      }
      text("[data-recurring-text]", () => L.text`Ik geef toestemming om ${money(total, plan.currency)} inclusief btw (${money(plan.amountCents, plan.currency)} exclusief btw) per ${period} automatisch te betalen voor dit abonnement.`);
      text("[data-summary-note]", () => plan.paymentType === "recurring" ? L.text`Uw abonnement wordt automatisch per ${period} verlengd. Bij opzeggen blijft uw toegang behouden tot het einde van de betaalde periode.` : L.text`U betaalt eenmalig voor één ${period}. Er volgt geen automatische verlenging.`);
      const country = checkout.elements["billing-country"];
      country.setCustomValidity(country.value === "NL" ? "" : _t("Online afsluiten is beschikbaar voor Nederlandse factuuradressen. Vraag voor uw buitenlandse factuuradres een offerte aan via de contactpagina."));
      if (country.value !== "NL") {
        text("[data-payment-help]", () => _t("Vraag een offerte aan voor uw buitenlandse factuuradres via de contactpagina."));
        return;
      }
      if (publicEntry && currentStep!==2) return;
      try {
        const result = await (publicEntry?api:paymentApi)("/api/billing/methods?planId=" + encodeURIComponent(plan.id) + "&country=" + encodeURIComponent(checkout.elements["billing-country"].value));
        if (sequence !== methodRequest) return;
        const methods = Array.isArray(result.methods) ? result.methods.filter(item => /^[a-z][a-z0-9_]{0,40}$/.test(item.id)) : [];
        if (!result.available || !methods.length) {text("[data-payment-help]", () => _t("Er is voor deze keuze momenteel geen betaalmethode beschikbaar."));return;}
        const methodNames={ideal:_t("iDEAL | Wero"),directdebit:_t("SEPA-incasso"),creditcard:_t("Betaalkaart"),paypal:_t("PayPal"),wero:_t("Wero")};
        const localLogos=new Set(["ideal","directdebit","creditcard","paypal","wero"]);
        const methodLogo=(id,name)=>{const image=document.createElement("img");image.className="payment-logo";image.src="/assets/website/payments/"+id+".svg";image.alt=name;image.width=64;image.height=40;image.addEventListener("error",()=>image.hidden=true,{once:true});return image;};
        function explainSelectedMethod(){
          const chosen=methods.find(method=>method.id===checkout.elements.method?.value);
          // Recurring iDEAL is returned only after the backend has checked that
          // SEPA direct debit is activated for this amount and merchant.
          const sepa=plan.paymentType==="recurring"&&chosen&&(chosen.recurringMethod==="directdebit"||chosen.id==="ideal");
          if(explainer)explainer.hidden=!sepa;
          if(sepa)text("[data-renewal-explanation]",() => _t("U betaalt nu ")+money(total,plan.currency)+_t(" via iDEAL | Wero. Na uw toestemming wordt hetzelfde bedrag per ")+period+_t(" automatisch geïncasseerd. Opzeggen kan via Bedrijfsbeheer vóór de volgende verlenging."));
        }
        methods.forEach((method,index)=>{
          const label=document.createElement("label");label.className="payment-option";
          const radio=document.createElement("input");radio.type="radio";radio.name="method";radio.value=method.id;radio.required=true;
          const preferred=options.languageOnly || options.selectPayment?previousMethod:resumeOrder?.method || (draft?.planId===plan.id?draft?.method:null);
          radio.checked=preferred&&methods.some(m=>m.id===preferred)?method.id===preferred:index===0;
          const copy=document.createElement("span");copy.className="payment-option-copy";
          const name=document.createElement("strong");name.id="payment-method-name-"+method.id;CWSUI.setText(name, () => methodNames[method.id]||method.name||method.id);copy.append(name);radio.setAttribute("aria-labelledby",name.id);
          const detail=document.createElement("small");detail.id="payment-method-help-"+method.id;CWSUI.setText(detail, () => method.id==="ideal"?_t("Eerste betaling via uw eigen bank"):method.id==="creditcard"?_t("Betalen met uw betaalkaart"):_t("Veilig bevestigen bij Mollie"));copy.append(detail);radio.setAttribute("aria-describedby",detail.id);
          label.append(radio,copy);if(localLogos.has(method.id)){const logo=methodLogo(method.id,name.textContent);logo.alt="";label.append(logo);}methodsContainer.append(label);
          radio.addEventListener("change",explainSelectedMethod);
          if(summaryMethods){const badge=document.createElement("span");badge.className="summary-method-badge";if(localLogos.has(method.id))badge.append(methodLogo(method.id,name.textContent));else CWSUI.setText(badge, () => name.textContent);summaryMethods.append(badge);}
        });
        explainSelectedMethod();
        methodsReady=true;submit.disabled=false;
        text("[data-payment-help]",() => publicEntry?_t("E-mailadres voor toegang")+" · "+checkout.elements.accountEmail.value.trim():catalog.mode==="test"?_t("U doorloopt de testomgeving van de betaalprovider."):_t("U gaat voor de betaling verder via Mollie."));
      }catch(error){if(sequence===methodRequest)text("[data-payment-help]",() => errorMessage(error));}
    }
    planSelect.addEventListener("change",updatePlan);checkout.elements["billing-country"].addEventListener("change",updatePlan);
    window.addEventListener("cws:languagechange",async()=>{
      // Re-render only pricing and payment labels. Billing values, selected plan,
      // consent checkboxes and the current step stay in the same form controls.
      await updatePlan({languageOnly:true});
      if(!paymentBlocked){review();CWSUI.apply();}
    });
    await updatePlan();
    if (draft && planNow() && stageValid(0)) {review();changeStage(1,false);} else changeStage(0,false);
    checkout.addEventListener("submit",async event=>{
      event.preventDefault();
      if(paymentBlocked||checkoutBusy)return;
      // Pressing Enter in an earlier step advances only to that step's review.
      if(currentStep<2){await advance(currentStep);return;}
      if(publicEntry){await advance(2);return;}
      if(!methodsReady||![0,1,2].every(stageValid))return;
      const plan=planNow();
      const payload={planId:plan.id,method:checkout.elements.method?.value,billing:billingValue(),acceptTerms:checkout.elements.acceptTerms.checked,acceptRecurring:checkout.elements.acceptRecurring.checked,termsVersion:catalog.termsVersion,...(resumeOrderId?{resumeOrderId}:{} )};
      if (draft) payload.draftId = search.get("draft");
      if(L.hasPreference()||L.get()!=="nl")payload.language=L.get();
      if(legal){payload.legalDigest=legal.sha256;payload.acceptBusiness=checkout.elements.acceptBusiness.checked;}
      const fingerprint=JSON.stringify(payload);
      if(fingerprint!==requestFingerprint){idempotencyKey=crypto.randomUUID();requestFingerprint=fingerprint;}
      payload.idempotencyKey=idempotencyKey;
      checkoutBusy=true;
      const controls=$$("input,select,textarea,button",checkout).map(control=>[control,control.disabled]);controls.forEach(([control])=>control.disabled=true);
      showFormStatus(checkout,_t("Uw betaling wordt voorbereid. Een ogenblik…"));
      try{
        const result=await paymentApi("/api/billing/checkout",{method:"POST",body:JSON.stringify(payload)});
        if(result.checkoutUrl){const next=new URL(result.checkoutUrl);if(next.protocol!=="https:"||next.username||next.password)throw new Error(_t("De betaalroute is niet beschikbaar."));location.assign(next.href);}
        else if(result.orderId){location.assign(paymentRoute("/betalen/status/",result.orderId,company.id));}
        else throw new Error(_t("Er is geen betaalroute ontvangen. Probeer het opnieuw."));
      }catch(error){
        if(!paymentBlocked)showFormStatus(checkout,error.code==="ORDER_PRICE_CHANGED"?_t("De pakketafspraken zijn gewijzigd sinds deze bestelling. Er is geen nieuwe betaling gestart. Laat de bestelling door de beheerder beoordelen."):errorMessage(error),"error");
      }finally{
        checkoutBusy=false;if(!paymentBlocked)controls.forEach(([control,disabled])=>control.disabled=disabled);
      }
    });
  }
  setupCheckout();

  async function setupPaymentStatus() {
    const panel = $("[data-payment-status]");
    if (!panel) return;
    const search = new URLSearchParams(location.search), orderId = search.get("orderId"), expectedCompany = search.get("company");
    const primary = $("[data-status-primary]");
    const refreshButton = $("[data-status-refresh]");
    if (appOrigin !== location.origin) {
      text("[data-status-title]", () => _t("Bekijk de status in uw bedrijfsomgeving"));
      text("[data-status-copy]", () => _t("Open de beveiligde omgeving om de betaling bij uw bedrijf te bekijken."));
      primary.href = appLink("/betalen/status/" + location.search); CWSUI.setText(primary, () => _t("Open de betaalstatus"));
      refreshButton.hidden = true; text("[data-status-note]", () => _t("Uw inlogsessie bepaalt welke bedrijfsgegevens u mag bekijken.")); return;
    }
    if (!orderId || !/^[a-zA-Z0-9_-]{1,160}$/.test(orderId)) {
      text("[data-status-title]", () => _t("Geen bestelling geselecteerd"));
      text("[data-status-copy]", () => _t("Open uw abonnementsoverzicht om de bijbehorende betaling te bekijken."));
      refreshButton.hidden = true; text("[data-status-note]", () => _t("Een betaling wordt pas getoond nadat de bestelling is gecontroleerd.")); return;
    }
    refreshButton.disabled = true;
    try {
      const companies = await api("/api/companies");
      if (expectedCompany && expectedCompany !== companies.selectedCompanyId) {
        text("[data-status-title]", () => _t("Controleer de bedrijfsomgeving bij deze betaling"));
        text("[data-status-note]", () => _t("De betaalstatus wordt pas opgehaald na uw bedrijfskeuze."));
        refreshButton.hidden = true;
        offerPaymentCompany(companies, expectedCompany, $("[data-status-copy]"), primary, paymentRoute("/betalen/status/",orderId,expectedCompany));
        return;
      }
      const company = (companies.companies || []).find(item => item.id === companies.selectedCompanyId);
      if (!company || !pinPaymentContext(companies)) {
        if (!paymentBlocked) blockPaymentContext(_t("Kies eerst de bedrijfsomgeving en het account waarvoor u de betaling wilt bekijken."));
        return;
      }
    } catch (error) {
      text("[data-status-title]", () => _t("De betaalstatus is nog niet beschikbaar"));
      text("[data-status-copy]", () => errorMessage(error));
      text("[data-status-note]", () => _t("Open uw bedrijfsomgeving om de gebruiker en het bedrijf te controleren."));
      primary.href = appLink(paymentRoute("/betalen/status/",orderId,expectedCompany));
      CWSUI.setText(primary, () => error.status === 401 ? _t("Opnieuw inloggen en status bekijken") : _t("Opnieuw proberen"));
      refreshButton.hidden = true;
      return;
    }
    let timer, polls = 0, busy = false;
    paymentStops.add(() => { clearTimeout(timer); refreshButton.disabled = true; });
    window.addEventListener("pagehide", () => clearTimeout(timer));
    const warning = document.createElement("p");
    warning.className = "form-status error";
    warning.setAttribute("data-status-refresh-error","");
    warning.setAttribute("role","alert");
    warning.hidden = true;
    panel.insertBefore(warning, $("[data-status-details]"));
    async function refresh() {
      if (busy || paymentBlocked) return;
      clearTimeout(timer); busy = true;
      refreshButton.disabled = true;
      warning.hidden = true;
      try {
        const result = await paymentApi("/api/billing/status?orderId=" + encodeURIComponent(orderId));
        const order = result.order;
        if (!order) throw new Error(_t("Deze bestelling is niet beschikbaar."));
        const status = order.status;
        const fulfillment = order.fulfillmentStatus;
        const test = order.mode === "test";
        const successful = ["fulfilled","active","completed"].includes(fulfillment);
        const renewalPending = fulfillment === "subscription_pending";
        let currentAccess = false, accessChecked = false;
        if (status === "paid" && !test && (successful || renewalPending)) {
          // Reconciliation can activate the company. An older paid order can
          // also outlive its entitlement, so read the current company afterward.
          try {
            const current = await paymentApi("/api/companies");
            if (String(current.selectedCompanyId || "") !== paymentContext.companyId
              || String(current.user?.email || "").trim().toLowerCase() !== paymentContext.email
              || current.supportSession) {
              blockPaymentContext(); return;
            }
            const ownCompany = (current.companies || []).find(item => item.id === paymentContext.companyId);
            if (!ownCompany) { blockPaymentContext(); return; }
            currentAccess = hasPlanningAccess(ownCompany); accessChecked = true;
          } catch (error) { if (paymentBlocked) return; }
        }
        setCheckoutProgress(currentAccess ? 3 : 2);
        panel.classList.remove("success","error");
        primary.href = appLink("/beheer/?tab=abonnement&orderId=" + encodeURIComponent(orderId));
        CWSUI.setText(primary, () => _t("Naar bedrijfsbeheer"));
        let keepPolling = false;
        // A provider payment remains paid after reversal. Entitlement state is
        // therefore authoritative before the general paid branch.
        if (fulfillment === "revoked") {
          panel.classList.add("error");
          text("[data-status-title]", () => test ? _t("Testbetaling teruggedraaid") : _t("Toegang ingetrokken"));
          text("[data-status-copy]", () => test
            ? _t("Deze testbetaling is terugbetaald of teruggeboekt. Dit heeft uw live abonnement en toegang niet gewijzigd.")
            : _t("De toegang die bij deze betaling hoort is ingetrokken na een terugbetaling of terugboeking. Controleer uw abonnementsoverzicht."));
          text("[data-status-note]", () => test ? _t("Uw bestaande live toegang is door deze testbetaling niet gewijzigd.") : _t("Neem contact op als u vragen heeft over deze wijziging."));
        } else if (fulfillment === "review_required") {
          panel.classList.add("error");
          text("[data-status-title]", () => status === "paid" ? _t("Betaling ontvangen, controle nodig") : _t("Controle van de betaling nodig"));
          text("[data-status-copy]", () => _t("De inrichting van dit pakket vraagt om controle door de platformbeheerder. Het pakket is nog niet volledig verwerkt."));
          text("[data-status-note]", () => _t("Start geen nieuwe betaling voor deze bestelling. Open het abonnementsoverzicht of neem contact op."));
        } else if (["refunded","charged_back","chargeback"].includes(status)) {
          panel.classList.add("error");
          text("[data-status-title]", () => _t("De betaalstatus is gewijzigd"));
          text("[data-status-copy]", () => _t("Deze betaling is terugbetaald of teruggeboekt. Bekijk uw abonnementsoverzicht voor de bijbehorende toegang."));
          text("[data-status-note]", () => _t("Neem contact op als u vragen heeft over deze wijziging."));
        } else if (status === "paid") {
          panel.classList.add("success");
          text("[data-status-title]", () => test ? _t("Testbetaling ontvangen") : renewalPending && currentAccess ? _t("Betaling ontvangen, verlenging in behandeling") : successful || renewalPending ? _t("Betaling ontvangen") : _t("Betaling ontvangen, activering loopt"));
          text("[data-status-copy]", () => test
            ? _t("De betaalroute is in testmodus doorlopen. Hiermee is geen live abonnement geactiveerd.")
            : successful || renewalPending
              ? !accessChecked
                ? _t("De betaling is verwerkt. De actuele toegang tot uw planning kon nog niet worden gecontroleerd. Controleer de status opnieuw.")
                : !currentAccess
                  ? _t("De betaling is verwerkt. Uw bedrijfsomgeving heeft op dit moment geen actieve toegang tot de planning. Bekijk uw abonnement voor de actuele status en toegangsperiode.")
                  : renewalPending
                    ? _t("Uw betaalde periode is actief. De automatische verlenging wordt nog ingesteld.")
                    : _t("De betaling is gecontroleerd en verwerkt. U kunt verder in uw bedrijfsomgeving.")
              : _t("De betaling is gecontroleerd. De bijbehorende bedrijfsomgeving of abonnementswijziging wordt verwerkt."));
          text("[data-status-note]", () => test
            ? _t("Uw bestaande live toegang is door deze testbetaling niet gewijzigd.")
            : renewalPending && currentAccess
              ? _t("U hoeft voor de betaalde periode niet opnieuw te betalen. Controleer later of de automatische verlenging is ingesteld.")
              : _t("U hoeft voor deze bestelling niet opnieuw te betalen."));
          if (currentAccess && (fulfillment === "fulfilled" || renewalPending)) {
            primary.href = appLink("/app/"); CWSUI.setText(primary, () => _t("Open mijn planning"));
          }
          keepPolling = !test && (!successful && (!renewalPending || currentAccess));
        } else if (["failed","canceled","cancelled","expired"].includes(status)) {
          panel.classList.add("error");
          text("[data-status-title]", () => status === "expired" ? _t("De betaaltermijn is verlopen") : status === "failed" ? _t("De betaling is niet gelukt") : _t("De betaling is geannuleerd"));
          text("[data-status-copy]", () => _t("Er is voor deze bestelling geen geslaagde betaling bevestigd. Controleer uw abonnement voordat u opnieuw begint."));
          text("[data-status-note]", () => _t("Heeft uw bank wel een afschrijving getoond? Controleer de status opnieuw of neem contact op."));
          if (result.canRetry) { primary.href = paymentRoute("/betalen/",orderId,paymentContext.companyId); CWSUI.setText(primary, () => _t("Bestelling hervatten")); }
        } else {
          text("[data-status-title]", () => _t("De betaling is nog in behandeling"));
          text("[data-status-copy]", () => _t("Er is nog geen definitieve betaalbevestiging. Deze pagina controleert de status opnieuw."));
          text("[data-status-note]", () => _t("U hoeft niet opnieuw te betalen terwijl de status nog wordt gecontroleerd."));
          keepPolling = true;
        }
        const details = $("[data-status-details]"); details.replaceChildren(); details.hidden = false;
        [[_t("Pakket"),planName({name:order.planName}) || _t("CWS Planning")],[_t("Totaal"),money(order.totalCents,order.currency)],[_t("Bestelling"),order.id]].forEach(([label,value]) => {
          const row = document.createElement("div"); row.className = "summary-row";
          const key = document.createElement("span"); CWSUI.setText(key, () => label);
          const val = document.createElement("strong"); CWSUI.setText(val, () => String(value)); row.append(key,val); details.append(row);
        });
        if (result.refreshError) {
          const detail = typeof result.refreshError === "string" ? result.refreshError : result.refreshError.message;
          CWSUI.setText(warning, () => _t("De actuele controle bij de betaalprovider is niet afgerond. Hieronder staat de laatst opgeslagen status.")
            + (typeof detail === "string" && detail.trim() ? " " + detail.trim() : "")
            + _t(" Controleer de status later opnieuw."));
          warning.hidden = false;
          keepPolling = false;
        }
        if (keepPolling && ++polls < 36) timer = setTimeout(refresh, 5000);
        if (keepPolling && polls >= 36) text("[data-status-note]", () => renewalPending && currentAccess
          ? _t("De automatische verlenging is nog in behandeling. Uw betaalde periode blijft actief. Controleer later opnieuw.")
          : _t("De verwerking duurt langer. U kunt later terugkomen of zelf opnieuw controleren."));
      } catch (error) {
        if (!paymentBlocked) {
          panel.classList.remove("success","error");
          text("[data-status-title]", () => _t("De betaalstatus is nog niet beschikbaar"));
          text("[data-status-copy]", () => errorMessage(error));
          text("[data-status-note]", () => _t("Een fout bij het ophalen van de status is geen bewijs dat een betaling is mislukt."));
        }
      } finally { busy = false; refreshButton.disabled = paymentBlocked; }
    }
    refreshButton.addEventListener("click", () => { polls = 0; refresh(); });
    refresh();
  }
  setupPaymentStatus();
})();
