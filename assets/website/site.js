(() => {
  "use strict";
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  let config = {};
  try { config = JSON.parse($("#cws-public-config")?.textContent || "{}"); } catch (_) {}
  const safeOrigin = value => {
    try { const url = new URL(value); return (url.protocol === "https:" || ["localhost", "127.0.0.1"].includes(url.hostname)) && !url.username && !url.password ? url.origin : ""; } catch (_) { return ""; }
  };
  const appOrigin = safeOrigin(config.appOrigin) || location.origin;
  const publicOrigin = safeOrigin(config.publicOrigin);
  const appLink = route => appOrigin + route;
  const validPlanId = value => typeof value === "string" && /^[a-z0-9][a-z0-9-]{1,63}$/.test(value);
  const paymentRoute = (pathname, orderId, companyId) => pathname + "?" + new URLSearchParams({orderId, ...(companyId ? {company:companyId} : {})});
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
  const money = (cents, currency = "EUR") => Number.isSafeInteger(cents) ? new Intl.NumberFormat("nl-NL", { style:"currency", currency }).format(cents / 100) : "—";
  const text = (selector, value, root = document) => { const element = $(selector, root); if (element) element.textContent = String(value); };
  const errorMessage = error => {
    if (error?.name === "AbortError") return "Het antwoord duurt langer dan verwacht. Probeer het nog een keer.";
    if (error?.name === "TypeError") return "Er kon geen verbinding worden gemaakt. Controleer uw verbinding en probeer opnieuw.";
    if (error?.status === 401 || error?.code?.startsWith("ACCESS_")) return "Log eerst in via uw bedrijfsomgeving en probeer het daarna opnieuw.";
    if (error?.status === 429) return "Er zijn kort na elkaar meerdere verzoeken gedaan. Wacht even en probeer het opnieuw.";
    if (error?.status === 403) return "Uw account heeft geen toegang tot deze handeling. Controleer uw bedrijfskeuze en rol.";
    if (error?.status >= 500) return "Dit onderdeel is tijdelijk niet beschikbaar. Probeer het later opnieuw.";
    return error?.message || "Het verzoek kon niet worden verwerkt. Probeer het nog een keer.";
  };
  async function api(route, options = {}) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 20000);
    try {
      const response = await fetch(route, { credentials:"same-origin", ...options, signal:controller.signal, headers:{ Accept:"application/json", ...(options.body ? { "Content-Type":"application/json" } : {}), ...options.headers } });
      let payload;
      try { payload = await response.json(); } catch (_) { throw Object.assign(new Error("Open uw bedrijfsomgeving om verder te gaan."), { status:response.status === 200 ? 401 : response.status }); }
      if (!response.ok || payload?.ok === false) throw Object.assign(new Error(payload?.error || "Het verzoek kon niet worden verwerkt."), { status:response.status, code:payload?.code });
      return payload;
    } finally { clearTimeout(timeout); }
  }
  function showFormStatus(form, message, kind = "") {
    const status = $(".form-status", form);
    if (!status) return;
    status.hidden = false;
    status.className = "form-status " + kind;
    status.textContent = message;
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
    const explanation = message || "In een ander tabblad is een andere bedrijfsomgeving of gebruiker geopend.";
    const form = $("#checkout-form");
    if (form) {
      $$("input,select,textarea,button", form).forEach(control => { control.disabled = true; });
      form.setAttribute("aria-disabled", "true");
      $("[data-checkout-content]").hidden = true;
      const notice = $("[data-checkout-message]");
      notice.hidden = false;
      notice.setAttribute("role", "alert");
      const copy = $("span", notice);
      copy.textContent = explanation + " Open de betaalpagina opnieuw vanuit de juiste bedrijfsomgeving. ";
      const link = document.createElement("a");
      link.className = "text-link";
      link.href = appLink("/beheer/?tab=bedrijven");
      link.textContent = "Controleer uw bedrijfsomgeving";
      copy.append(link);
    }
    const panel = $("[data-payment-status]");
    if (panel) {
      panel.classList.remove("success","error");
      text("[data-status-title]", "Controleer uw bedrijfsomgeving");
      text("[data-status-copy]", explanation);
      text("[data-status-note]", "Open de betaalstatus opnieuw vanuit de juiste gebruiker en bedrijfsomgeving.");
      $("[data-status-details]").hidden = true;
      $("[data-status-refresh]").hidden = true;
      const warning = $("[data-status-refresh-error]");
      if (warning) warning.hidden = true;
      const link = $("[data-status-primary]");
      link.href = appLink("/beheer/?tab=bedrijven");
      link.textContent = "Bedrijfsomgeving controleren";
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
  function offerPaymentCompany(companies, expectedCompany, copy, primary, destination) {
    const target = (companies.companies || []).find(item => item.id === expectedCompany);
    primary.href = appLink("/beheer/?tab=bedrijven");
    primary.textContent = "Bedrijfsomgevingen bekijken";
    if (!target || target.role !== "admin" || companies.supportSession) {
      copy.textContent = "Deze betaalverwijzing hoort niet bij een bedrijfsomgeving die u als beheerder mag gebruiken. Kies uw eigen bedrijfsomgeving om verder te gaan.";
      return;
    }
    copy.textContent = "Selecteer " + target.name + " om deze betaalverwijzing te controleren. Er wordt pas na uw keuze van bedrijfsomgeving gewisseld.";
    primary.textContent = "Verder met " + target.name;
    primary.href = appLink(destination);
    let selecting = false;
    primary.addEventListener("click", async event => {
      event.preventDefault(); if (selecting) return;
      selecting = true; primary.setAttribute("aria-disabled", "true");
      try {
        const selected = await api("/api/companies", {method:"POST",headers:{"X-CWS-Identity":companies.user.email},body:JSON.stringify({action:"select",companyId:target.id})});
        if (selected.selectedCompanyId !== target.id) throw new Error("De bedrijfskeuze kon niet worden bevestigd. Open uw bedrijfsomgeving opnieuw.");
        try { localStorage.setItem("cws.company.changed.r05",JSON.stringify({companyId:target.id,email:companies.user.email,at:Date.now()})); } catch {}
        location.replace(appLink(destination));
      } catch (error) { copy.textContent = errorMessage(error); }
      finally { selecting = false; primary.removeAttribute("aria-disabled"); }
    });
  }
  function assertPaymentContext() {
    if (paymentBlocked || !paymentContext) throw Object.assign(new Error("Open de betaalpagina opnieuw om uw gebruiker en bedrijfsomgeving te controleren."), {code:"PAYMENT_CONTEXT_CHANGED"});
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
    toggle?.setAttribute("aria-label", "Menu openen");
  }
  toggle?.addEventListener("click", () => {
    const open = toggle.getAttribute("aria-expanded") !== "true";
    toggle.setAttribute("aria-expanded", String(open));
    toggle.setAttribute("aria-label", open ? "Menu sluiten" : "Menu openen");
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
      const label = shifted ? "Zet de voorbeeldplanning terug" : "Verschuif 40 productie-uren";
      event.currentTarget.lastChild.nodeType === Node.TEXT_NODE
        ? event.currentTarget.lastChild.textContent = label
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
        dates[0].textContent=begin;dates[1].textContent=end;
        track.style.setProperty("--start",shifted?row.dataset.shiftStart:row.dataset.originalStart);
        track.style.setProperty("--length",shifted?row.dataset.shiftLength:row.dataset.originalLength);
        task.dataset.ganttNote=row.dataset.originalNote.replace(row.dataset.originalBegin+" tot en met "+row.dataset.originalEnd,begin+" tot en met "+end);
      });
      const dependencies=$("[data-gantt-dependencies]",demo);
      if(dependencies){
        dependencies.firstElementChild.setAttribute("d",shifted?"M380 90H397V162H420M580 198H592V270H580M600 270H612V306H600":"M380 90H397V162H420M520 198H534V270H560M580 270H592V306H580");
        dependencies.lastElementChild.setAttribute("d",shifted?"M414 158L420 162L414 166M586 266L580 270L586 274M606 302L600 306L606 310":"M414 158L420 162L414 166M554 266L560 270L554 274M586 302L580 306L586 310");
      }
      const selectedTask=$("[data-gantt-note][aria-pressed=true]",demo);
      text("[data-gantt-feedback]",selectedTask?selectedTask.dataset.ganttNote:shifted?"Afwerking: 14 december. Transport en montage volgen één werkdag later.":"Selecteer een taak voor datums en uren.",demo);
      text("[data-capacity-percent]", shifted ? "92" : "112", demo);
      text("[data-capacity-hours]", shifted ? "184" : "224", demo);
      text("[data-capacity-delta]", shifted ? "16 uur ruimte" : "24 uur te veel", demo);
      text("[data-next-week]", shifted ? "224 uur · 112%" : "184 uur · 92%", demo);
      text("[data-capacity-note]", shifted ? "Week 50 krijgt ruimte. Week 51 heeft nu 24 uur meer werk dan beschikbare capaciteit." : "Een overschrijding in week 50. Bekijk welke taken verschoven kunnen worden.", demo);
      text("[data-demo-live]", shifted ? "Voorbeeld gewijzigd: 40 uur verplaatst. Week 50: 184 van 200 uur. Week 51: 224 van 200 uur. Het knelpunt is verplaatst naar week 51." : "Voorbeeldgegevens. Capaciteit per week: 200 uur. Een verplaatsing verandert de verdeling, niet de totale hoeveelheid werk.", demo);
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
      text("[data-gantt-feedback]",({day:"Dagdetail",week:"Weekoverzicht",month:"Maandoverzicht"})[button.dataset.ganttScale]+" · dezelfde zes voorbeeldtaken.",preview);
    }));
    $$("[data-gantt-note]",preview).forEach(button=>button.addEventListener("click",()=>{
      text("[data-gantt-feedback]",button.dataset.ganttNote,preview);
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
      previewDialog.innerHTML='<header class="preview-dialog-header"><h2 id="preview-dialog-title">De planning van dichtbij</h2><label class="preview-dialog-zoom">Zoom <input type="range" min="12" max="36" value="20" step="2" aria-label="Zoom van de voorbeeldplanning"></label><button type="button" class="preview-dialog-close">Sluiten</button></header><div class="preview-dialog-content"></div>';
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
    text("[data-gantt-feedback]",selectedTask?selectedTask.dataset.ganttNote:"Veeg of scroll om alle weken te bekijken. Selecteer een taak voor datums en uren.",clone);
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
    {name:"Voorbereiding",tone:"blue",load:[88,104,96,72],capacity:[120,120,120,96]},
    {name:"Productie",tone:"purple",load:[224,184,160,80],capacity:[200,200,200,160]},
    {name:"Montage",tone:"teal",load:[152,168,144,72],capacity:[160,160,160,128]},
    {name:"Transport",tone:"amber",load:[36,24,32,16],capacity:[40,40,40,32]}
  ];
  const hours=value=>new Intl.NumberFormat("nl-NL",{maximumFractionDigits:1}).format(value);
  const matrixPeriods=scale=>scale==="day"?["Ma 7 dec.","Di 8 dec.","Wo 9 dec.","Do 10 dec.","Vr 11 dec."]:
    scale==="month"?["December 2026 · vanaf 7 dec.","Januari 2027 · t/m 3 jan."]:["W50 · 7–13 dec.","W51 · 14–20 dec.","W52 · 21–27 dec.","W53 · 28 dec.–3 jan."];
  const matrixValues=(values,scale)=>scale==="day"?Array(5).fill(values[0]/5):scale==="month"?[values.reduce((a,b)=>a+b,0),0]:values;
  function renderMatrixCards(matrix,scale,index=0){
    const cards=$("[data-matrix-cards]",matrix);if(!cards)return;
    cards.replaceChildren();
    matrixDepartments.forEach(dept=>{
      const load=matrixValues(dept.load,scale)[index],capacity=matrixValues(dept.capacity,scale)[index];
      const percent=capacity?Math.round(load/capacity*100):null;
      const card=document.createElement("article");card.className="matrix-mobile-card"+(load>capacity?" capacity-over":"");card.dataset.department=dept.name;
      const head=document.createElement("div"),title=document.createElement("h4"),dot=document.createElement("i"),percentage=document.createElement("strong");
      dot.className="legend-dot "+dept.tone;title.append(dot,document.createTextNode(dept.name));percentage.textContent=percent===null?"—":percent+"%";head.append(title,percentage);
      const detail=document.createElement("p");detail.className="matrix-card-hours";detail.textContent=hours(load)+" / "+hours(capacity)+" uur";
      const label=document.createElement("p");label.className="matrix-card-label";label.textContent="gepland / beschikbaar";
      const signal=document.createElement("span");signal.className="matrix-card-signal";signal.textContent=percent===null?"Geen werk of capaciteit in deze periode":load>capacity?hours(load-capacity)+" uur te veel":hours(capacity-load)+" uur ruimte";
      card.append(head,detail,label,signal);cards.append(card);
    });
  }
  function renderMatrix(matrix,scale) {
    const names=matrixPeriods(scale);matrix.dataset.capacityScale=scale;
    const head=$("thead tr",matrix); head.replaceChildren();
    ["Afdeling",...names].forEach(label=>{const cell=document.createElement("th");cell.scope="col";cell.textContent=label;head.append(cell);});
    const body=$("tbody",matrix);body.replaceChildren();
    matrixDepartments.forEach(dept=>{
      const loads=matrixValues(dept.load,scale),capacities=matrixValues(dept.capacity,scale);
      const row=document.createElement("tr"),label=document.createElement("th");label.scope="row";
      const dot=document.createElement("i");dot.className="legend-dot "+dept.tone;label.append(dot,document.createTextNode(dept.name));row.append(label);
      loads.forEach((load,index)=>{
        const capacity=capacities[index], percent=capacity?Math.round(load/capacity*100):null;
        const cell=document.createElement("td");if(load>capacity)cell.className="capacity-over";
        const percentage=document.createElement("span");percentage.className="matrix-percent";percentage.textContent=percent===null?"—":percent+"%";
        const meter=document.createElement("span");meter.className="matrix-meter";const fill=document.createElement("i");fill.style.setProperty("--fill",Math.min(percent||0,125)/1.25+"%");meter.append(fill);
        const detail=document.createElement("span");detail.className="matrix-hours";detail.textContent=hours(load)+" / "+hours(capacity)+" uur";
        cell.append(percentage,meter,detail);row.append(cell);
      });body.append(row);
    });
    text("[data-matrix-note]",scale==="day"?"Alle projecten van het voorbeeldbedrijf · dagdetail van week 50. Dezelfde 224 productie-uren verdeeld over vijf werkdagen.":scale==="month"?"Alle projecten van het voorbeeldbedrijf · 7 december t/m 3 januari. Op 1 januari en in de weekenden staat geen capaciteit gepland.":"Alle projecten van het voorbeeldbedrijf · weekoverzicht. Rood markeert meer geplande dan beschikbare uren. De tabel toont beide aantallen.",matrix);
    const periods=$("[data-matrix-period]",matrix);periods.replaceChildren();
    names.forEach((name,index)=>{const option=document.createElement("option");option.value=String(index);option.textContent=name;periods.append(option);});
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
      $("[data-tour-next]",tour).textContent=step===panels.length-1?"Opnieuw bekijken":"Volgende stap";
      text("[data-tour-progress]","Stap "+(step+1)+" van "+panels.length,tour);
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
  if(hero && matchMedia("(pointer:fine)").matches){
    let frame=0,position=null;
    hero.addEventListener("pointermove",event=>{if(reducedMotion.matches)return;position={x:event.clientX,y:event.clientY};if(frame)return;frame=requestAnimationFrame(()=>{frame=0;const box=hero.getBoundingClientRect();hero.style.setProperty("--parallax-x",((position.x-box.left)/box.width-.5)*12+"px");hero.style.setProperty("--parallax-y",((position.y-box.top)/box.height-.5)*9+"px");});},{passive:true});
    hero.addEventListener("pointerleave",()=>{if(frame){cancelAnimationFrame(frame);frame=0;}hero.style.setProperty("--parallax-x","0px");hero.style.setProperty("--parallax-y","0px");});
  }
  const productVideo=$("#product-video");
  const videoSound=$("[data-video-sound]");
  if(productVideo&&videoSound){
    const syncVideoButton=()=>{videoSound.textContent=productVideo.paused?"Afspelen met geluid":"Pauzeren";videoSound.setAttribute("aria-label",productVideo.paused?"CWS Planning-video afspelen met geluid":"CWS Planning-video pauzeren");};
    videoSound.addEventListener("click",async()=>{
      const feedback=$("[data-video-feedback]");if(feedback)feedback.hidden=true;
      if(!productVideo.paused){productVideo.pause();return;}
      productVideo.muted=false;productVideo.volume=0.7;
      try{await productVideo.play();}catch(_){if(feedback){feedback.hidden=false;feedback.textContent="Gebruik de afspeelknop in de video. Controleer het volume van uw apparaat als u geen geluid hoort.";}productVideo.focus();}
    });
    ["play","pause","ended"].forEach(event=>productVideo.addEventListener(event,syncVideoButton));
    syncVideoButton();
  }
  productVideo?.addEventListener("timeupdate",()=>{
    const chapters=$$("[data-seek]");
    chapters.forEach((chapter,index)=>chapter.setAttribute("aria-current",String(productVideo.currentTime>=Number(chapter.dataset.seek)&&(!chapters[index+1]||productVideo.currentTime<Number(chapters[index+1].dataset.seek)))));
  });
  async function setupLogin(){
    const panel=$("[data-login-panel]");if(!panel)return;
    const primary=$("[data-login-primary]",panel), methods=$("[data-login-methods]",panel);
    const requested=new URLSearchParams(location.search).get("next")||"/app/";
    const validDestination=value=>{
      if(typeof value!=="string"||!value||/[\\\u0000-\u001f]/.test(value))return null;
      try{
        const url=new URL(value,appOrigin);
        const path=value.replace(/^https?:\/\/[^/]+/i,"").split(/[?#]/,1)[0];
        if(/%(?:2f|5c|25|2e)/i.test(path)||path.split("/").some(part=>part==="."||part===".."))return null;
        return url.origin===appOrigin&&["http:","https:"].includes(url.protocol)&&!url.username&&!url.password&&/^\/(?:app|beheer|uitnodiging|betalen)(?:\/|$)/.test(url.pathname)?url:null;
      }catch(_){return null;}
    };
    const requestedUrl=requested.startsWith("/")&&!requested.startsWith("//")?validDestination(requested):null;
    const safeNext=requestedUrl?requestedUrl.pathname+requestedUrl.search+requestedUrl.hash:"/app/";
    primary.href=appLink(safeNext);
    try{
      const result=await api("/api/auth-methods?next="+encodeURIComponent(safeNext));
      const url=validDestination(result.loginUrl);
      if(result.available===false||!url)throw new Error("De inlogroute is niet beschikbaar.");
      primary.href=url.href;
      const configured=Array.isArray(result.methods)?result.methods:[];
      const descriptions={onetimepin:"Ontvang een eenmalige code in uw mailbox.",google:"Gebruik uw Google-account.","google-apps":"Gebruik uw Google Workspace-werkaccount.",azureAD:"Gebruik uw Microsoft-werkaccount.",oidc:"Gebruik uw bedrijfsaccount.",saml:"Gebruik uw bedrijfsaccount.",passkeys:"Gebruik uw opgeslagen passkey, bijvoorbeeld met vingerafdruk of pincode."};
      const seen=new Set();
      configured.forEach(method=>{
        if(!method||!Object.hasOwn(descriptions,method.type)||typeof method.label!=="string"||!method.label.trim()||/[<>\u0000-\u001f]/.test(method.label))return;
        const name=method.label.trim().slice(0,64),key=method.type+":"+name;
        if(seen.has(key))return;seen.add(key);
        const link=document.createElement("a");link.className="login-method";link.href=url.href;link.setAttribute("aria-label",name);link.dataset.loginMethod=method.type;
        const symbol=document.createElement("span");symbol.className="login-method-icon";symbol.setAttribute("aria-hidden","true");
        if(method.type==="azureAD")symbol.innerHTML='<svg viewBox="0 0 24 24"><path fill="#f25022" d="M1 1h10v10H1z"/><path fill="#7fba00" d="M13 1h10v10H13z"/><path fill="#00a4ef" d="M1 13h10v10H1z"/><path fill="#ffb900" d="M13 13h10v10H13z"/></svg>';
        else if(method.type==="google"||method.type==="google-apps")symbol.textContent="G";
        else if(method.type==="passkeys")symbol.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle cx="8" cy="15" r="5"/><path d="m11.5 11.5 9-9m-4 4 3 3m-6 0 3 3"/></svg>';
        else symbol.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><rect x="3" y="6" width="18" height="13" rx="2"/><path d="m3 8 9 6 9-6"/></svg>';
        const copy=document.createElement("span");copy.className="login-method-copy";
        const label=document.createElement("span");label.className="login-method-label";label.textContent=name;
        const description=document.createElement("small");description.id="login-method-help-"+seen.size;description.textContent=descriptions[method.type];link.setAttribute("aria-describedby",description.id);
        copy.append(label,description);link.append(symbol,copy);methods.append(link);
      });
      if(methods.children.length)text("[data-login-copy]","Kies uw methode op de beveiligde inlogpagina. Gebruik het e-mailadres waarmee u toegang heeft tot CWS.",panel);
      const emailHelp=$("[data-login-email-help]",panel);
      if(emailHelp)emailHelp.hidden=!methods.querySelector('[data-login-method="onetimepin"]');
    }catch(_){text("[data-login-copy]","Open de beveiligde inlogpagina en kies daar de beschikbare methode. Uw bedrijfstoegang wordt na het aanmelden gecontroleerd.",panel);}
  }
  setupLogin();

  const filter = $("[data-module-filter]");
  filter?.addEventListener("input", () => {
    const query = filter.value.trim().toLocaleLowerCase("nl");
    let count = 0;
    $$("[data-module-search]").forEach(module => { const matches = module.dataset.moduleSearch.includes(query); module.hidden = !matches; if (matches) count++; });
    text("[data-module-count]", count + (count === 1 ? " module" : " modules"));
    $("[data-no-modules]").hidden = count !== 0;
  });
  let videoSeekRequest = 0;
  $$("[data-seek]").forEach(chapter => chapter.addEventListener("click", async () => {
    const video = $("#product-video");
    if (!video) return;
    const sequence = ++videoSeekRequest;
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
      showFormStatus(contact, "Uw aanvraag wordt verstuurd…");
      const data = Object.fromEntries(new FormData(contact).entries());
      try {
        const result = await api("/api/enquiries", { method:"POST", body:JSON.stringify(data) });
        showFormStatus(contact, "Uw aanvraag is ontvangen. Bewaar eventueel deze referentie: " + String(result.id || "ontvangen") + ".", "success");
        contact.reset();
      } catch (error) {
        showFormStatus(contact, errorMessage(error) + " Uw ingevulde gegevens zijn behouden.", "error");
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
  const demoChoices = Array.isArray(config.demoSectors) ? config.demoSectors : [];
  const demoQuery = new URLSearchParams(location.search);
  const branchPath = /^\/voor-wie\/([a-z0-9-]+)\/$/.exec(location.pathname)?.[1];
  const requestedDemo = demoChoices.find(choice => typeof choice?.id === "string" && choice.id === (demoQuery.get("sector") || branchPath));
  const requestedDemoLanguage = ["nl", "en", "de"].includes(demoQuery.get("lang")) ? demoQuery.get("lang") : "";
  function withDemoSelection(value) {
    const target = new URL(value);
    if (requestedDemo) target.searchParams.set("sector", requestedDemo.id);
    if (requestedDemoLanguage) target.searchParams.set("lang", requestedDemoLanguage);
    return target.href;
  }
  if (requestedDemo || requestedDemoLanguage) {
    $$('a[href]').forEach(link => {
      const target = new URL(link.href, location.href);
      if (target.pathname !== "/demo/aanvragen/" || ![location.origin, publicOrigin].includes(target.origin)) return;
      if (requestedDemo && !target.searchParams.has("sector")) target.searchParams.set("sector", requestedDemo.id);
      if (requestedDemoLanguage) target.searchParams.set("lang", requestedDemoLanguage);
      link.href = target.href;
    });
  }
  const demoRequest = $("#demo-request-form");
  if (demoRequest) {
    const submit = $('button[type="submit"]', demoRequest);
    const continuation = $("[data-demo-continue]", demoRequest);
    const status = $(".form-status", demoRequest);
    const controls = $$("input,textarea,button", demoRequest);
    if (requestedDemo) {
      const selected = document.createElement("p");
      selected.className = "notice demo-selection-notice";
      selected.dataset.demoSelection = requestedDemo.id;
      selected.textContent = "Gekozen voorbeeld: " + requestedDemo.name + ". Na uw aanvraag staat deze branche voor u klaar. U kunt ook de andere voorbeelden proberen.";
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
    if (!ready) showFormStatus(demoRequest, "De demo kan momenteel niet worden geopend. Probeer het later opnieuw of neem contact op via de contactpagina.", "error");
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
        field.setCustomValidity(field.value.trim() ? "" : "Vul dit veld in.");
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
      showFormStatus(demoRequest, "Uw demoaanvraag wordt verwerkt…");
      try {
        const result = await api("/api/demo/request", {method:"POST",body:JSON.stringify({...payload,requestId})});
        if (result.id === "received" && !result.handoffUrl) {
          report("Uw aanvraag is ontvangen.", "success");
          complete = true;
          return;
        }
        const approvedHandoff = demoHandoff(result.handoffUrl);
        if (!approvedHandoff) throw new Error("Uw aanvraag is ontvangen, maar de demo kon niet veilig worden geopend. Probeer het opnieuw of neem contact op.");
        const handoff = withDemoSelection(approvedHandoff);
        complete = true;
        continuation.href = handoff;
        continuation.hidden = false;
        report("Uw aanvraag is ontvangen. De branchevoorbeelden worden geopend. Gebruik ‘Open de demo’ als u op deze pagina blijft.", "success");
        location.assign(handoff);
      } catch (error) {
        if (error.code === "DEMO_REQUEST_CONFLICT") requestId = "";
        report(errorMessage(error) + " Uw ingevulde gegevens zijn behouden.");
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
      const live = catalog.checkoutAvailable && catalog.mode === "live";
      const plans = Array.isArray(catalog.plans) ? catalog.plans : [];
      $$("[data-plan-interval]").forEach(card => {
        // Published tariff information remains useful while checkout is closed.
        // Never replace it with amounts from a provider test environment.
        const plan = catalog.mode === "live" ? plans.find(item => item.interval === card.dataset.planInterval && item.enabled) : null;
        const priced = Number.isSafeInteger(plan?.amountCents) && plan.amountCents > 0;
        if (!priced) return;
        text("[data-plan-price]", money(plan.amountCents, plan.currency), card);
        const period = plan.interval === "year" ? "jaar" : "maand";
        text("[data-plan-tax]", "Exclusief btw · " + (plan.paymentType === "recurring" ? "per " : "voor één ") + period, card);
        const description = $(".plan-description", card);
        if (description) description.textContent = plan.paymentType === "recurring"
          ? "Een abonnement met automatische vervolgbetalingen per " + period + " via een ondersteunde betaalroute."
          : "Eén " + period + " met één voorafgaande betaling. Er volgt geen automatische verlenging.";
        const limits = [];
        if (Number.isInteger(plan.seatLimit)) limits.push("Tot " + plan.seatLimit + " accounts per bedrijfsomgeving");
        if (Array.isArray(plan.moduleIds) && plan.moduleIds.length) limits.push((plan.moduleIds.includes("*") ? 19 : plan.moduleIds.length) + " modules");
        text("[data-plan-limits]", limits.join(" · "), card);
        const action = $("[data-plan-action]", card);
        if (live) {
          action.href = appLink("/beheer/?start=1&plan=" + encodeURIComponent(plan.id));
          action.textContent = "Kies " + (plan.interval === "month" ? "maandbetaling" : "jaarbetaling");
        }
      });
      if (notice) notice.textContent = live
        ? "De beschikbare betaalmethoden en het totaal inclusief btw worden op de betaalpagina getoond."
        : "De tarieven staan hierboven. Online bestellen is nog niet beschikbaar; u kunt de demo aanvragen of informatie vragen over uw pakket.";
    } catch (_) {
      if (notice) notice.textContent = "De gepubliceerde tarieven staan hierboven. De actuele online bestelbaarheid kan nu niet worden gecontroleerd. Vraag informatie aan vóór u bestelt.";
    }
  }
  populatePlans();

  const checkout = $("#checkout-form");
  function setCheckoutProgress(current) {
    $$("[data-checkout-step]").forEach((item,index)=>{
      if(index===current)item.setAttribute("aria-current","step");else item.removeAttribute("aria-current");
      item.classList.toggle("complete",index<current);
      $(".step-index",item).textContent=index<current?"✓":String(index+1);
    });
  }
  async function setupCheckout() {
    if (!checkout) return;
    const message = $("[data-checkout-message]"), messageText = $("span", message), content = $("[data-checkout-content]");
    const search = new URLSearchParams(location.search), resumeOrderId = search.get("orderId"), expectedCompany = search.get("company");
    if (appOrigin !== location.origin) {
      message.hidden = true;
      const handoff = $("[data-checkout-handoff]"); handoff.hidden = false;
      $("a.button", handoff).href = appLink("/betalen/" + location.search);
      return;
    }
    if(resumeOrderId&&!/^[a-zA-Z0-9_-]{1,160}$/.test(resumeOrderId)) {messageText.textContent="De bestellingsverwijzing is niet geldig. Open de bestelling vanuit uw abonnementsoverzicht.";return;}
    let catalog, companies;
    try { [catalog, companies] = await Promise.all([getCatalog(), api("/api/companies")]); }
    catch (error) {
      messageText.textContent = errorMessage(error);
      const link = document.createElement("a"); link.className = "text-link"; link.href = appLink("/betalen/" + location.search); link.textContent = error.status === 401 ? "Opnieuw inloggen en verdergaan" : "Opnieuw proberen";
      messageText.append(document.createTextNode(" "), link); return;
    }
    if (expectedCompany && expectedCompany !== companies.selectedCompanyId) {
      const copy = document.createElement("span"), link = document.createElement("a"); link.className = "text-link";
      messageText.replaceChildren(copy, document.createTextNode(" "), link);
      offerPaymentCompany(companies, expectedCompany, copy, link, "/betalen/" + location.search);
      return;
    }
    const companyId = companies.selectedCompanyId, company = (companies.companies || []).find(item => item.id === companyId);
    if (!companyId || !company) {
      messageText.textContent = "Kies of maak eerst de bedrijfsomgeving waarvoor u wilt betalen. ";
      const requestedPlan = search.get("plan");
      const link = document.createElement("a"); link.className = "text-link"; link.href = appLink("/beheer/?" + new URLSearchParams({start:"1",...(validPlanId(requestedPlan)?{plan:requestedPlan}:{})})); link.textContent = "Naar bedrijfskeuze"; messageText.append(link); return;
    }
    if (!pinPaymentContext(companies)) {if (!paymentBlocked) messageText.textContent = "Uw ingelogde account kon niet worden gecontroleerd. Open uw bedrijfsomgeving opnieuw."; return;}
    if (company.role !== "admin" || companies.supportSession) { messageText.textContent = "Alleen een bedrijfsbeheerder kan voor deze omgeving een abonnement afsluiten."; return; }
    if (!["pending", "active"].includes(company.status)) {
      messageText.textContent = "Deze bedrijfsomgeving kan momenteel geen abonnement afsluiten. Open uw abonnementsoverzicht om de toegang te controleren. ";
      const link = document.createElement("a"); link.className = "text-link"; link.href = appLink("/beheer/?tab=abonnement"); link.textContent = "Abonnement bekijken"; messageText.append(link); return;
    }
    let plans = (catalog.plans || []).filter(plan => plan.enabled && Number.isSafeInteger(plan.amountCents) && plan.amountCents > 0);
    if (!catalog.checkoutAvailable || !plans.length || !catalog.termsVersion) {messageText.textContent = "Online betalen is voor deze omgeving nog niet beschikbaar. U kunt informatie aanvragen via de contactpagina.";return;}
    let resumeOrder=null, profile=null;
    try {
      if(resumeOrderId){
        const result=await paymentApi("/api/billing/status?orderId="+encodeURIComponent(resumeOrderId));
        resumeOrder=result.order;
        if(!resumeOrder||resumeOrder.id!==resumeOrderId)throw new Error("De bewaarde bestelling kon niet worden gecontroleerd.");
        if(result.refreshError){messageText.textContent="De laatste betaalstatus kon niet worden gecontroleerd. Open de betaalstatus voordat u opnieuw probeert.";const link=document.createElement("a");link.href=paymentRoute("/betalen/status/",resumeOrderId,company.id);link.className="text-link";link.textContent="Betaalstatus bekijken";messageText.append(" ",link);return;}
        if(!resumeOrder.resumable&&!result.canRetry){location.replace(paymentRoute("/betalen/status/",resumeOrderId,company.id));return;}
        if(!resumeOrder.plan||!resumeOrder.billing)throw new Error("De opgeslagen pakket- of factuurgegevens ontbreken. Open uw abonnementsoverzicht.");
        const snapshot={...resumeOrder.plan,id:resumeOrder.planId||resumeOrder.plan.id,amountCents:resumeOrder.amountCents??resumeOrder.plan.amountCents,totalCents:resumeOrder.totalCents??resumeOrder.plan.totalCents,currency:resumeOrder.currency||resumeOrder.plan.currency,enabled:true};
        plans=[snapshot];
      }else{
        profile=await paymentApi("/api/billing/profile");
      }
    } catch(error) {
      if(paymentBlocked)return;
      if(resumeOrderId){messageText.textContent=errorMessage(error);return;}
      // A temporary profile read failure may fall back to already-authorized company data.
      // The order still receives an explicit, reviewed address; no write is made here.
      profile=null;
    }
    if(paymentBlocked)return;
    const legal=catalog.legal;
    if(catalog.termsVersion==='cws-b2b-2026-12-03-v2'&&(!legal||legal.version!==catalog.termsVersion||!/^[a-f0-9]{64}$/.test(legal.sha256||'')||!Array.isArray(legal.documents)||['terms','processing','exit'].some(id=>!legal.documents.some(doc=>doc.id===id)))){
      message.hidden=false;messageText.textContent='De contractdocumenten zijn niet volledig geladen. Open de betaalpagina opnieuw; er is geen betaling gestart.';return;
    }
    if(legal){
      const downloads=$('[data-legal-downloads]',checkout),links=$('[data-legal-documents]',checkout),business=$('[data-business-declaration]',checkout);
      downloads.replaceChildren();links.replaceChildren();links.hidden=false;business.hidden=false;
      checkout.elements.acceptBusiness.disabled=false;checkout.elements.acceptBusiness.required=true;
      text('[data-business-text]',legal.businessDeclaration,checkout);text('[data-legal-consent]',legal.consentText,checkout);
      legal.documents.filter(doc=>['terms','processing','exit'].includes(doc.id)).forEach(doc=>{
        const row=document.createElement('p'),read=document.createElement('a'),pdf=document.createElement('a');
        read.href=new URL(doc.url,publicOrigin||location.origin).href;read.textContent=doc.title+' · '+doc.version;read.className='text-link';read.target='_blank';read.rel='noopener';
        pdf.href=new URL(doc.pdfUrl,publicOrigin||location.origin).href;pdf.textContent=doc.title+' (PDF)';pdf.download='';pdf.target='_blank';pdf.rel='noopener';
        row.append(read);links.append(row);downloads.append(pdf,document.createElement('br'));
      });
      const version=document.createElement('span');version.textContent='Documentpakket '+legal.version;downloads.append(version);
      const registration=checkout.elements['billing-registrationId'];registration.required=true;registration.pattern='[0-9]{8}';registration.maxLength=8;registration.inputMode='numeric';
      registration.setAttribute('aria-describedby','business-registration-help');
      const registrationLabel=checkout.querySelector('label[for="billing-registrationId"]');if(registrationLabel)registrationLabel.textContent='KvK-nummer *';
      const help=document.createElement('p');help.id='business-registration-help';help.className='field-hint';help.textContent='Alleen zakelijke afnemers. Vul uw KvK-nummer van acht cijfers in. Voor een organisatie zonder KvK-nummer kunt u contact opnemen.';registration.after(help);
    }
    content.hidden = false;
    if (catalog.mode === "test") messageText.textContent = "Testbetaling: deze route controleert de betaalafhandeling en activeert geen live abonnement.";
    else message.hidden = true;
    text("[data-checkout-company]",company.name||"Uw bedrijfsomgeving");
    text("[data-checkout-identity]","Aangemeld als "+paymentContext.email);
    const planSelect = checkout.elements.planId;
    plans.forEach(plan => { const option = document.createElement("option"); option.value = plan.id; option.textContent = plan.name + " · " + (plan.paymentType === "recurring" ? "per " : "één ") + (plan.interval === "year" ? "jaar" : "maand") + (plan.paymentType === "oneoff" ? " vooruit" : ""); planSelect.append(option); });
    const selected = resumeOrder ? plans[0].id : search.get("plan");
    if (plans.some(plan => plan.id === selected)) planSelect.value = selected;
    else if (selected) {
      const placeholder = document.createElement("option"); placeholder.value = ""; placeholder.textContent = "Kies uw pakket"; placeholder.disabled = true;
      planSelect.prepend(placeholder); planSelect.value = "";
      if (selected) { const notice = $("[data-resume-notice]"); notice.hidden = false; notice.textContent = "Het eerder gekozen pakket is niet beschikbaar. Kies hieronder zelf een ander pakket voordat u verdergaat."; }
    }
    if(resumeOrder){planSelect.disabled=true;const notice=$("[data-resume-notice]");notice.hidden=false;notice.textContent="Bewaarde bestelling "+resumeOrder.id+". Pakket en factuurgegevens zijn hersteld. Een nieuwe betaalpoging blijft aan deze bestelling gekoppeld.";}
    const planOptions=$("[data-plan-options]",checkout);
    plans.forEach(plan=>{
      const label=document.createElement("label");label.className="plan-option";
      const radio=document.createElement("input");radio.type="radio";radio.name="planChoice";radio.value=plan.id;radio.checked=plan.id===planSelect.value;radio.required=true;radio.disabled=Boolean(resumeOrder);
      const copy=document.createElement("span");copy.className="plan-option-copy";
      const title=document.createElement("strong");title.textContent=plan.interval==="year"?"Per jaar":"Per maand";
      const price=document.createElement("span");price.className="plan-option-price";price.textContent=money(plan.amountCents,plan.currency);
      const description=document.createElement("small");description.textContent="Excl. btw · "+(plan.paymentType==="recurring"?"automatische verlenging":"eenmalig vooruit");
      copy.append(title,price,description);label.append(radio,copy);
      const monthly=plans.find(item=>item.interval==="month"&&item.paymentType===plan.paymentType&&item.currency===plan.currency&&item.seatLimit===plan.seatLimit&&JSON.stringify(item.moduleIds)===JSON.stringify(plan.moduleIds));
      if(plan.interval==="year"&&monthly&&monthly.amountCents*12>plan.amountCents){const saving=document.createElement("span");saving.className="plan-saving";saving.textContent="Bespaar "+money(monthly.amountCents*12-plan.amountCents,plan.currency)+" per jaar";copy.append(saving);}
      radio.addEventListener("change",()=>{if(radio.checked&&!paymentBlocked&&!checkoutBusy){planSelect.value=radio.value;void updatePlan();}});
      planOptions.append(label);
    });
    if(plans.length){planSelect.tabIndex=-1;planSelect.setAttribute("aria-hidden","true");$(".plan-select-fallback",checkout).classList.add("sr-only");}
    const settings=company.settings||{};
    const billing={name:company.name||"",email:settings.invoiceEmail||settings.billingEmail||company.contactEmail||companies.user?.email||"",addressLine:settings.address||"",postalCode:settings.postalCode||"",city:settings.city||"",country:settings.country||"NL",vatId:settings.vatNumber||settings.vatId||"",registrationId:settings.registrationNumber||settings.registrationId||"",...(profile?.billing||{}),...(resumeOrder?.billing||{})};
    ["name","email","addressLine","postalCode","city","country","vatId","registrationId"].forEach(key=>{
      const control=checkout.elements["billing-"+key];if(!control)return;
      if(key==="country"&&billing[key]&&!Array.from(control.options).some(option=>option.value===billing[key])){const option=document.createElement("option");option.value=billing[key];option.textContent=billing[key]+" · offerte aanvragen";option.disabled=true;control.append(option);}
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
      const modules=Array.isArray(plan.moduleIds)?(plan.moduleIds.includes("*")?19:plan.moduleIds.length):null;
      const entries=[
        ["Bedrijf en factuurgegevens",b.name,[b.addressLine,[b.postalCode,b.city].filter(Boolean).join(" "),b.country,b.email,b.vatId?"Btw-nummer: "+b.vatId:"",b.registrationId?"KvK- of ondernemingsnummer: "+b.registrationId:""].filter(Boolean).join("\n")],
        ["Uw pakket",plan.name,[(modules?modules+" modules":""),(Number.isInteger(plan.seatLimit)?"Maximaal "+plan.seatLimit+" accounts per bedrijfsomgeving":"")].filter(Boolean).join(" · ")],
        ["Periode en betaling",plan.interval==="year"?"Twaalf maanden toegang":"Eén maand toegang",plan.paymentType==="recurring"?"Automatische vervolgbetaling van "+money(planTotal(plan),plan.currency)+" inclusief btw ("+money(plan.amountCents,plan.currency)+" exclusief btw) per "+(plan.interval==="year"?"jaar":"maand")+". Bij opzeggen blijft uw toegang behouden tot het einde van de betaalde periode.":"Eenmalig vooruitbetalen. Er volgt geen automatische verlenging."],
      ];
      entries.forEach(([label,title,copy])=>{const block=document.createElement("div");block.className="review-block";const key=document.createElement("span");key.className="review-label";key.textContent=label;const h=document.createElement("h3");h.textContent=title;const p=document.createElement("p");p.textContent=copy;block.append(key,h,p);root.append(block);});
    }
    $$("[data-checkout-next]",checkout).forEach(button=>button.addEventListener("click",()=>{
      const step=Number(button.dataset.checkoutNext);if(paymentBlocked||checkoutBusy||!stageValid(step))return;
      review();changeStage(step+1);
    }));
    $$("[data-checkout-back]",checkout).forEach(button=>button.addEventListener("click",()=>changeStage(Number(button.dataset.checkoutBack))));
    async function updatePlan() {
      if (paymentBlocked || checkoutBusy) return;
      const sequence = ++methodRequest, plan = planNow();
      methodsReady = false; submit.disabled = true;
      const methodsContainer = $("[data-payment-methods]");methodsContainer.replaceChildren();
      text("[data-payment-help]", "Beschikbare betaalmethoden worden opgehaald…");
      const summaryMethods=$("[data-summary-methods]");summaryMethods?.replaceChildren();
      const explainer=$("[data-payment-explainer]");if(explainer)explainer.hidden=true;
      $$("input[name=planChoice]",checkout).forEach(radio=>radio.checked=radio.value===planSelect.value);
      if (!plan) { text("[data-payment-help]", "Kies eerst uw pakket bij de factuurgegevens."); return; }
      const total = planTotal(plan);
      const period = plan.interval === "year" ? "jaar" : "maand";
      text("[data-summary-includes]",[(Number.isInteger(plan.seatLimit)?"Tot "+plan.seatLimit+" accounts per bedrijfsomgeving":""),(plan.moduleIds?.includes("*")?"Alle 19 modules":"Projectplanning en capaciteit")].filter(Boolean).join(" · "));
      text("[data-summary-plan]", plan.name);text("[data-summary-period]", (plan.paymentType === "recurring" ? "Per " : "Eén ") + period);
      text("[data-summary-net]", money(plan.amountCents, plan.currency));text("[data-summary-tax]", money(total - plan.amountCents, plan.currency));text("[data-summary-total]", money(total, plan.currency));text("[data-payment-total]", money(total, plan.currency));
      recurringConsent.hidden = plan.paymentType !== "recurring";
      checkout.elements.acceptRecurring.required = plan.paymentType === "recurring";
      checkout.elements.acceptRecurring.checked = false;checkout.elements.acceptTerms.checked=false;
      if(checkout.elements.acceptBusiness)checkout.elements.acceptBusiness.checked=false;
      text("[data-recurring-text]", "Ik geef toestemming om " + money(total, plan.currency) + " inclusief btw (" + money(plan.amountCents, plan.currency) + " exclusief btw) per " + period + " automatisch te betalen voor dit abonnement.");
      text("[data-summary-note]", plan.paymentType === "recurring" ? "Uw abonnement wordt automatisch per " + period + " verlengd. Bij opzeggen blijft uw toegang behouden tot het einde van de betaalde periode." : "U betaalt eenmalig voor één " + period + ". Er volgt geen automatische verlenging.");
      const country = checkout.elements["billing-country"];
      country.setCustomValidity(country.value === "NL" ? "" : "Online afsluiten is beschikbaar voor Nederlandse factuuradressen. Vraag voor uw buitenlandse factuuradres een offerte aan via de contactpagina.");
      if (country.value !== "NL") {
        text("[data-payment-help]", "Vraag een offerte aan voor uw buitenlandse factuuradres via de contactpagina.");
        return;
      }
      try {
        const result = await paymentApi("/api/billing/methods?planId=" + encodeURIComponent(plan.id) + "&country=" + encodeURIComponent(checkout.elements["billing-country"].value));
        if (sequence !== methodRequest) return;
        const methods = Array.isArray(result.methods) ? result.methods.filter(item => /^[a-z][a-z0-9_]{0,40}$/.test(item.id)) : [];
        if (!result.available || !methods.length) {text("[data-payment-help]", "Er is voor deze keuze momenteel geen betaalmethode beschikbaar.");return;}
        const methodNames={ideal:"iDEAL | Wero",directdebit:"SEPA-incasso",creditcard:"Betaalkaart",paypal:"PayPal",wero:"Wero"};
        const localLogos=new Set(["ideal","directdebit","creditcard","paypal","wero"]);
        const methodLogo=(id,name)=>{const image=document.createElement("img");image.className="payment-logo";image.src="/assets/website/payments/"+id+".svg";image.alt=name;image.width=64;image.height=40;image.addEventListener("error",()=>image.hidden=true,{once:true});return image;};
        function explainSelectedMethod(){
          const chosen=methods.find(method=>method.id===checkout.elements.method?.value);
          // Recurring iDEAL is returned only after the backend has checked that
          // SEPA direct debit is activated for this amount and merchant.
          const sepa=plan.paymentType==="recurring"&&chosen&&(chosen.recurringMethod==="directdebit"||chosen.id==="ideal");
          if(explainer)explainer.hidden=!sepa;
          if(sepa)text("[data-renewal-explanation]","U betaalt nu "+money(total,plan.currency)+" via iDEAL | Wero. Na uw toestemming wordt hetzelfde bedrag per "+period+" automatisch geïncasseerd. Opzeggen kan via Bedrijfsbeheer vóór de volgende verlenging.");
        }
        methods.forEach((method,index)=>{
          const label=document.createElement("label");label.className="payment-option";
          const radio=document.createElement("input");radio.type="radio";radio.name="method";radio.value=method.id;radio.required=true;
          radio.checked=resumeOrder?.method&&methods.some(m=>m.id===resumeOrder.method)?method.id===resumeOrder.method:index===0;
          const copy=document.createElement("span");copy.className="payment-option-copy";
          const name=document.createElement("strong");name.id="payment-method-name-"+method.id;name.textContent=methodNames[method.id]||method.name||method.id;copy.append(name);radio.setAttribute("aria-labelledby",name.id);
          const detail=document.createElement("small");detail.id="payment-method-help-"+method.id;detail.textContent=method.id==="ideal"?"Eerste betaling via uw eigen bank":method.id==="creditcard"?"Betalen met uw betaalkaart":"Veilig bevestigen bij Mollie";copy.append(detail);radio.setAttribute("aria-describedby",detail.id);
          label.append(radio,copy);if(localLogos.has(method.id)){const logo=methodLogo(method.id,name.textContent);logo.alt="";label.append(logo);}methodsContainer.append(label);
          radio.addEventListener("change",explainSelectedMethod);
          if(summaryMethods){const badge=document.createElement("span");badge.className="summary-method-badge";if(localLogos.has(method.id))badge.append(methodLogo(method.id,name.textContent));else badge.textContent=name.textContent;summaryMethods.append(badge);}
        });
        explainSelectedMethod();
        methodsReady=true;submit.disabled=false;
        text("[data-payment-help]",catalog.mode==="test"?"U doorloopt de testomgeving van de betaalprovider.":"U gaat voor de betaling verder via Mollie.");
      }catch(error){if(sequence===methodRequest)text("[data-payment-help]",errorMessage(error));}
    }
    planSelect.addEventListener("change",updatePlan);checkout.elements["billing-country"].addEventListener("change",updatePlan);
    await updatePlan();
    changeStage(0,false);
    checkout.addEventListener("submit",async event=>{
      event.preventDefault();
      if(paymentBlocked||checkoutBusy)return;
      // Pressing Enter in an earlier step advances only to that step's review.
      if(currentStep<2){if(stageValid(currentStep)){review();changeStage(currentStep+1);}return;}
      if(!methodsReady||![0,1,2].every(stageValid))return;
      const plan=planNow();
      const payload={planId:plan.id,method:checkout.elements.method?.value,billing:billingValue(),acceptTerms:checkout.elements.acceptTerms.checked,acceptRecurring:checkout.elements.acceptRecurring.checked,termsVersion:catalog.termsVersion,...(resumeOrderId?{resumeOrderId}:{} )};
      if(legal){payload.legalDigest=legal.sha256;payload.acceptBusiness=checkout.elements.acceptBusiness.checked;}
      const fingerprint=JSON.stringify(payload);
      if(fingerprint!==requestFingerprint){idempotencyKey=crypto.randomUUID();requestFingerprint=fingerprint;}
      payload.idempotencyKey=idempotencyKey;
      checkoutBusy=true;
      const controls=$$("input,select,textarea,button",checkout).map(control=>[control,control.disabled]);controls.forEach(([control])=>control.disabled=true);
      showFormStatus(checkout,"Uw betaling wordt voorbereid. Een ogenblik…");
      try{
        const result=await paymentApi("/api/billing/checkout",{method:"POST",body:JSON.stringify(payload)});
        if(result.checkoutUrl){const next=new URL(result.checkoutUrl);if(next.protocol!=="https:"||next.username||next.password)throw new Error("De betaalroute is niet beschikbaar.");location.assign(next.href);}
        else if(result.orderId){location.assign(paymentRoute("/betalen/status/",result.orderId,company.id));}
        else throw new Error("Er is geen betaalroute ontvangen. Probeer het opnieuw.");
      }catch(error){
        if(!paymentBlocked)showFormStatus(checkout,error.code==="ORDER_PRICE_CHANGED"?"De pakketafspraken zijn gewijzigd sinds deze bestelling. Er is geen nieuwe betaling gestart. Laat de bestelling door de beheerder beoordelen.":errorMessage(error),"error");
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
      text("[data-status-title]", "Bekijk de status in uw bedrijfsomgeving");
      text("[data-status-copy]", "Open de beveiligde omgeving om de betaling bij uw bedrijf te bekijken.");
      primary.href = appLink("/betalen/status/" + location.search); primary.textContent = "Open de betaalstatus";
      refreshButton.hidden = true; text("[data-status-note]", "Uw inlogsessie bepaalt welke bedrijfsgegevens u mag bekijken."); return;
    }
    if (!orderId || !/^[a-zA-Z0-9_-]{1,160}$/.test(orderId)) {
      text("[data-status-title]", "Geen bestelling geselecteerd");
      text("[data-status-copy]", "Open uw abonnementsoverzicht om de bijbehorende betaling te bekijken.");
      refreshButton.hidden = true; text("[data-status-note]", "Een betaling wordt pas getoond nadat de bestelling is gecontroleerd."); return;
    }
    refreshButton.disabled = true;
    try {
      const companies = await api("/api/companies");
      if (expectedCompany && expectedCompany !== companies.selectedCompanyId) {
        text("[data-status-title]", "Controleer de bedrijfsomgeving bij deze betaling");
        text("[data-status-note]", "De betaalstatus wordt pas opgehaald na uw bedrijfskeuze.");
        refreshButton.hidden = true;
        offerPaymentCompany(companies, expectedCompany, $("[data-status-copy]"), primary, paymentRoute("/betalen/status/",orderId,expectedCompany));
        return;
      }
      const company = (companies.companies || []).find(item => item.id === companies.selectedCompanyId);
      if (!company || !pinPaymentContext(companies)) {
        if (!paymentBlocked) blockPaymentContext("Kies eerst de bedrijfsomgeving en het account waarvoor u de betaling wilt bekijken.");
        return;
      }
    } catch (error) {
      text("[data-status-title]", "De betaalstatus is nog niet beschikbaar");
      text("[data-status-copy]", errorMessage(error));
      text("[data-status-note]", "Open uw bedrijfsomgeving om de gebruiker en het bedrijf te controleren.");
      primary.href = appLink(paymentRoute("/betalen/status/",orderId,expectedCompany));
      primary.textContent = error.status === 401 ? "Opnieuw inloggen en status bekijken" : "Opnieuw proberen";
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
        if (!order) throw new Error("Deze bestelling is niet beschikbaar.");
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
        primary.textContent = "Naar bedrijfsbeheer";
        let keepPolling = false;
        // A provider payment remains paid after reversal. Entitlement state is
        // therefore authoritative before the general paid branch.
        if (fulfillment === "revoked") {
          panel.classList.add("error");
          text("[data-status-title]", test ? "Testbetaling teruggedraaid" : "Toegang ingetrokken");
          text("[data-status-copy]", test
            ? "Deze testbetaling is terugbetaald of teruggeboekt. Dit heeft uw live abonnement en toegang niet gewijzigd."
            : "De toegang die bij deze betaling hoort is ingetrokken na een terugbetaling of terugboeking. Controleer uw abonnementsoverzicht.");
          text("[data-status-note]", test ? "Uw bestaande live toegang is door deze testbetaling niet gewijzigd." : "Neem contact op als u vragen heeft over deze wijziging.");
        } else if (fulfillment === "review_required") {
          panel.classList.add("error");
          text("[data-status-title]", status === "paid" ? "Betaling ontvangen, controle nodig" : "Controle van de betaling nodig");
          text("[data-status-copy]", "De inrichting van dit pakket vraagt om controle door de platformbeheerder. Het pakket is nog niet volledig verwerkt.");
          text("[data-status-note]", "Start geen nieuwe betaling voor deze bestelling. Open het abonnementsoverzicht of neem contact op.");
        } else if (["refunded","charged_back","chargeback"].includes(status)) {
          panel.classList.add("error");
          text("[data-status-title]", "De betaalstatus is gewijzigd");
          text("[data-status-copy]", "Deze betaling is terugbetaald of teruggeboekt. Bekijk uw abonnementsoverzicht voor de bijbehorende toegang.");
          text("[data-status-note]", "Neem contact op als u vragen heeft over deze wijziging.");
        } else if (status === "paid") {
          panel.classList.add("success");
          text("[data-status-title]", test ? "Testbetaling ontvangen" : renewalPending && currentAccess ? "Betaling ontvangen, verlenging in behandeling" : successful || renewalPending ? "Betaling ontvangen" : "Betaling ontvangen, activering loopt");
          text("[data-status-copy]", test
            ? "De betaalroute is in testmodus doorlopen. Hiermee is geen live abonnement geactiveerd."
            : successful || renewalPending
              ? !accessChecked
                ? "De betaling is verwerkt. De actuele toegang tot uw planning kon nog niet worden gecontroleerd. Controleer de status opnieuw."
                : !currentAccess
                  ? "De betaling is verwerkt. Uw bedrijfsomgeving heeft op dit moment geen actieve toegang tot de planning. Bekijk uw abonnement voor de actuele status en toegangsperiode."
                  : renewalPending
                    ? "Uw betaalde periode is actief. De automatische verlenging wordt nog ingesteld."
                    : "De betaling is gecontroleerd en verwerkt. U kunt verder in uw bedrijfsomgeving."
              : "De betaling is gecontroleerd. De bijbehorende bedrijfsomgeving of abonnementswijziging wordt verwerkt.");
          text("[data-status-note]", test
            ? "Uw bestaande live toegang is door deze testbetaling niet gewijzigd."
            : renewalPending && currentAccess
              ? "U hoeft voor de betaalde periode niet opnieuw te betalen. Controleer later of de automatische verlenging is ingesteld."
              : "U hoeft voor deze bestelling niet opnieuw te betalen.");
          if (currentAccess && (fulfillment === "fulfilled" || renewalPending)) {
            primary.href = appLink("/app/"); primary.textContent = "Open mijn planning";
          }
          keepPolling = !test && (!successful && (!renewalPending || currentAccess));
        } else if (["failed","canceled","cancelled","expired"].includes(status)) {
          panel.classList.add("error");
          text("[data-status-title]", status === "expired" ? "De betaaltermijn is verlopen" : status === "failed" ? "De betaling is niet gelukt" : "De betaling is geannuleerd");
          text("[data-status-copy]", "Er is voor deze bestelling geen geslaagde betaling bevestigd. Controleer uw abonnement voordat u opnieuw begint.");
          text("[data-status-note]", "Heeft uw bank wel een afschrijving getoond? Controleer de status opnieuw of neem contact op.");
          if (result.canRetry) { primary.href = paymentRoute("/betalen/",orderId,paymentContext.companyId); primary.textContent = "Bestelling hervatten"; }
        } else {
          text("[data-status-title]", "De betaling is nog in behandeling");
          text("[data-status-copy]", "Er is nog geen definitieve betaalbevestiging. Deze pagina controleert de status opnieuw.");
          text("[data-status-note]", "U hoeft niet opnieuw te betalen terwijl de status nog wordt gecontroleerd.");
          keepPolling = true;
        }
        const details = $("[data-status-details]"); details.replaceChildren(); details.hidden = false;
        [["Pakket",order.planName || "CWS Planning"],["Totaal",money(order.totalCents,order.currency)],["Bestelling",order.id]].forEach(([label,value]) => {
          const row = document.createElement("div"); row.className = "summary-row";
          const key = document.createElement("span"); key.textContent = label;
          const val = document.createElement("strong"); val.textContent = String(value); row.append(key,val); details.append(row);
        });
        if (result.refreshError) {
          const detail = typeof result.refreshError === "string" ? result.refreshError : result.refreshError.message;
          warning.textContent = "De actuele controle bij de betaalprovider is niet afgerond. Hieronder staat de laatst opgeslagen status."
            + (typeof detail === "string" && detail.trim() ? " " + detail.trim() : "")
            + " Controleer de status later opnieuw.";
          warning.hidden = false;
          keepPolling = false;
        }
        if (keepPolling && ++polls < 36) timer = setTimeout(refresh, 5000);
        if (keepPolling && polls >= 36) text("[data-status-note]", renewalPending && currentAccess
          ? "De automatische verlenging is nog in behandeling. Uw betaalde periode blijft actief. Controleer later opnieuw."
          : "De verwerking duurt langer. U kunt later terugkomen of zelf opnieuw controleren.");
      } catch (error) {
        if (!paymentBlocked) {
          panel.classList.remove("success","error");
          text("[data-status-title]", "De betaalstatus is nog niet beschikbaar");
          text("[data-status-copy]", errorMessage(error));
          text("[data-status-note]", "Een fout bij het ophalen van de status is geen bewijs dat een betaling is mislukt.");
        }
      } finally { busy = false; refreshButton.disabled = paymentBlocked; }
    }
    refreshButton.addEventListener("click", () => { polls = 0; refresh(); });
    refresh();
  }
  setupPaymentStatus();
})();
