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
  // Checkout is also served by the protected app host. Its informational
  // navigation must still point to the public website.
  if (publicOrigin && publicOrigin !== location.origin && appOrigin === location.origin) {
    $$('a[href^="/"]').forEach(link => {
      const target = new URL(link.getAttribute("href"), location.origin);
      if (target.pathname === "/" || /^\/(?:functies|voor-wie|demo|tarieven|contact|veelgestelde-vragen|aanmelden|privacy|voorwaarden)(?:\/|$)/.test(target.pathname)) {
        link.href = publicOrigin + target.pathname + target.search + target.hash;
      }
    });
  }
  const money = (cents, currency = "EUR") => Number.isSafeInteger(cents) ? new Intl.NumberFormat("nl-NL", { style:"currency", currency }).format(cents / 100) : "—";
  const text = (selector, value, root = document) => { const element = $(selector, root); if (element) element.textContent = String(value); };
  const errorMessage = error => {
    if (error?.name === "AbortError") return "Het antwoord duurt langer dan verwacht. Probeer het nog een keer.";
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
      text("[data-capacity-percent]", shifted ? "92" : "112", demo);
      text("[data-capacity-hours]", shifted ? "184" : "224", demo);
      text("[data-capacity-delta]", shifted ? "16 uur ruimte" : "24 uur te veel", demo);
      text("[data-next-week]", shifted ? "224 uur · 112%" : "184 uur · 92%", demo);
      text("[data-capacity-note]", shifted ? "Week 50 krijgt ruimte. Week 51 heeft nu 24 uur meer werk dan beschikbare capaciteit." : "Een overschrijding in week 50. Bekijk welke taken verschoven kunnen worden.", demo);
      text("[data-demo-live]", shifted ? "Voorbeeld gewijzigd: 40 uur verplaatst. Week 50: 184 van 200 uur. Week 51: 224 van 200 uur. Het knelpunt is verplaatst naar week 51." : "Voorbeeldgegevens. Capaciteit per week: 200 uur. Een verplaatsing verandert de verdeling, niet de totale hoeveelheid werk.", demo);
    });
  });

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
        const plan = plans.find(item => item.interval === card.dataset.planInterval && item.enabled);
        const priced = live && Number.isSafeInteger(plan?.amountCents) && plan.amountCents > 0;
        if (!priced) return;
        text("[data-plan-price]", money(plan.amountCents, plan.currency), card);
        const period = plan.interval === "year" ? "jaar" : "maand";
        text("[data-plan-tax]", "Exclusief btw · " + (plan.paymentType === "recurring" ? "per " : "voor één ") + period, card);
        const description = $(".plan-description", card);
        if (description) description.textContent = plan.paymentType === "recurring"
          ? "Een abonnement met automatische vervolgbetalingen per " + period + " via een ondersteunde betaalroute."
          : "Eén " + period + " met één voorafgaande betaling. Er volgt geen automatische verlenging.";
        const limits = [];
        if (Number.isInteger(plan.seatLimit)) limits.push("Tot " + plan.seatLimit + " gebruikers");
        if (Array.isArray(plan.moduleIds) && plan.moduleIds.length) limits.push((plan.moduleIds.includes("*") ? 19 : plan.moduleIds.length) + " modules");
        text("[data-plan-limits]", limits.join(" · "), card);
        const action = $("[data-plan-action]", card);
        action.href = appLink("/beheer/?start=1&plan=" + encodeURIComponent(plan.id));
        action.textContent = "Kies " + (plan.interval === "month" ? "maandbetaling" : "jaarbetaling");
      });
      if (notice) notice.textContent = live
        ? "De beschikbare betaalmethoden en het totaal inclusief btw worden op de betaalpagina getoond."
        : "Online bestellen is nog niet beschikbaar. Vraag informatie aan over het pakket dat bij uw organisatie past.";
    } catch (_) {
      if (notice) notice.textContent = "De actuele pakketten kunnen nu niet worden opgehaald. Vraag informatie aan; we helpen u met de mogelijkheden.";
    }
  }
  populatePlans();

  const checkout = $("#checkout-form");
  async function setupCheckout() {
    if (!checkout) return;
    const message = $("[data-checkout-message]");
    const messageText = $("span", message);
    const content = $("[data-checkout-content]");
    if (appOrigin !== location.origin) {
      message.hidden = true;
      const handoff = $("[data-checkout-handoff]");
      handoff.hidden = false;
      $("a.button", handoff).href = appLink("/betalen/" + location.search);
      return;
    }
    let catalog, companies;
    try { [catalog, companies] = await Promise.all([getCatalog(), api("/api/companies")]); }
    catch (error) {
      messageText.textContent = errorMessage(error);
      const link = document.createElement("a");
      link.className = "text-link";
      link.href = appLink("/beheer/?start=1");
      link.textContent = "Open uw bedrijfsomgeving";
      messageText.append(document.createTextNode(" "), link);
      return;
    }
    const companyId = companies.selectedCompanyId;
    const company = (companies.companies || []).find(item => item.id === companyId);
    if (!companyId || !company) {
      messageText.textContent = "Kies of maak eerst de bedrijfsomgeving waarvoor u wilt betalen. ";
      const link = document.createElement("a"); link.className = "text-link"; link.href = appLink("/beheer/?start=1"); link.textContent = "Naar bedrijfskeuze"; messageText.append(link); return;
    }
    if (!pinPaymentContext(companies)) {
      if (!paymentBlocked) messageText.textContent = "Uw ingelogde account kon niet worden gecontroleerd. Open uw bedrijfsomgeving opnieuw.";
      return;
    }
    if (company.role !== "admin" && !companies.isPlatformAdmin) { messageText.textContent = "Alleen een bedrijfsbeheerder kan voor deze omgeving een abonnement afsluiten."; return; }
    const plans = (catalog.plans || []).filter(plan => plan.enabled && Number.isSafeInteger(plan.amountCents) && plan.amountCents > 0);
    if (!catalog.checkoutAvailable || !plans.length || !catalog.termsVersion) {
      messageText.textContent = "Online betalen is voor deze omgeving nog niet beschikbaar. U kunt informatie aanvragen via de contactpagina.";
      return;
    }
    content.hidden = false;
    if (catalog.mode === "test") messageText.textContent = "Testbetaling: deze route controleert de betaalafhandeling en activeert geen live abonnement.";
    else { message.hidden = true; }
    const planSelect = checkout.elements.planId;
    plans.forEach(plan => { const option = document.createElement("option"); option.value = plan.id; option.textContent = plan.name + " · " + (plan.interval === "month" ? "per maand" : "per jaar"); planSelect.append(option); });
    const selected = new URLSearchParams(location.search).get("plan");
    if (plans.some(plan => plan.id === selected)) planSelect.value = selected;
    checkout.elements["billing-name"].value = company.name || "";
    checkout.elements["billing-email"].value = company.contactEmail || companies.user?.email || "";
    const submit = $("button[type=submit]", checkout);
    const recurringConsent = $("[data-recurring-consent]");
    let methodRequest = 0;
    let methodsReady = false;
    let checkoutBusy = false;
    paymentStops.add(() => { methodRequest++; methodsReady = false; submit.disabled = true; });
    let idempotencyKey = "";
    let requestFingerprint = "";
    async function updatePlan() {
      if (paymentBlocked || checkoutBusy) return;
      const sequence = ++methodRequest;
      const plan = plans.find(item => item.id === planSelect.value);
      methodsReady = false;
      submit.disabled = true;
      const methodsContainer = $("[data-payment-methods]");
      methodsContainer.replaceChildren();
      text("[data-payment-help]", "Beschikbare betaalmethoden worden opgehaald…");
      if (!plan) return;
      const total = Number.isSafeInteger(plan.totalCents) ? plan.totalCents : Math.round(plan.amountCents * (1 + (plan.taxRateBps || 0) / 10000));
      text("[data-summary-plan]", plan.name);
      text("[data-summary-period]", plan.interval === "month" ? "Per maand" : "Per jaar");
      text("[data-summary-net]", money(plan.amountCents, plan.currency));
      text("[data-summary-tax]", money(total - plan.amountCents, plan.currency));
      text("[data-summary-total]", money(total, plan.currency));
      recurringConsent.hidden = plan.paymentType !== "recurring";
      checkout.elements.acceptRecurring.required = plan.paymentType === "recurring";
      checkout.elements.acceptRecurring.checked = false;
      const period = plan.interval === "year" ? "jaar" : "maand";
      text("[data-recurring-text]", "Ik geef toestemming om " + money(total, plan.currency) + " inclusief btw per " + period + " automatisch te betalen voor dit abonnement.");
      text("[data-summary-note]", plan.paymentType === "recurring"
        ? "De eerste betaling legt de ondersteunde betaalroute vast. Vervolgbetalingen per " + period + " vragen een geldig mandaat."
        : "U betaalt eenmalig voor één " + period + ". Er volgt geen automatische verlenging.");
      try {
        const result = await paymentApi("/api/billing/methods?planId=" + encodeURIComponent(plan.id) + "&country=" + encodeURIComponent(checkout.elements["billing-country"].value));
        if (sequence !== methodRequest) return;
        const methods = Array.isArray(result.methods) ? result.methods.filter(item => /^[a-z][a-z0-9_]{0,40}$/.test(item.id)) : [];
        if (!result.available || !methods.length) { text("[data-payment-help]", "Er is voor deze keuze momenteel geen betaalmethode beschikbaar."); return; }
        methods.forEach((method, index) => {
          const label = document.createElement("label"); label.className = "payment-option";
          const radio = document.createElement("input"); radio.type = "radio"; radio.name = "method"; radio.value = method.id; radio.required = true; radio.checked = index === 0;
          const name = document.createElement("span"); name.textContent = method.name || method.id;
          label.append(radio, name); methodsContainer.append(label);
        });
        methodsReady = true; submit.disabled = false;
        text("[data-payment-help]", catalog.mode === "test" ? "U doorloopt de testomgeving van de betaalprovider." : "U gaat voor de betaling verder via Mollie.");
      } catch (error) { if (sequence === methodRequest) text("[data-payment-help]", errorMessage(error)); }
    }
    planSelect.addEventListener("change", updatePlan);
    checkout.elements["billing-country"].addEventListener("change", updatePlan);
    await updatePlan();
    checkout.addEventListener("submit", async event => {
      event.preventDefault();
      if (paymentBlocked || checkoutBusy || !methodsReady || !checkout.reportValidity()) return;
      const fields = new FormData(checkout);
      const billing = Object.fromEntries(["name","email","addressLine","postalCode","city","country","vatId"].map(key => [key, String(fields.get("billing-" + key) || "").trim()]));
      const payload = { planId:fields.get("planId"), method:fields.get("method"), billing, acceptTerms:fields.get("acceptTerms") === "on", acceptRecurring:fields.get("acceptRecurring") === "on", termsVersion:catalog.termsVersion };
      const fingerprint = JSON.stringify(payload);
      if (fingerprint !== requestFingerprint) { idempotencyKey = crypto.randomUUID(); requestFingerprint = fingerprint; }
      payload.idempotencyKey = idempotencyKey;
      checkoutBusy = true;
      const controls = $$("input,select,textarea", checkout).map(control => [control,control.disabled]);
      controls.forEach(([control]) => { control.disabled = true; });
      submit.disabled = true;
      showFormStatus(checkout, "Uw betaling wordt voorbereid. Een ogenblik…");
      try {
        const result = await paymentApi("/api/billing/checkout", { method:"POST", body:JSON.stringify(payload) });
        if (result.checkoutUrl) {
          const next = new URL(result.checkoutUrl);
          if (next.protocol !== "https:" || next.username || next.password) throw new Error("De betaalroute is niet beschikbaar.");
          location.assign(next.href);
        } else if (result.orderId) {
          location.assign("/betalen/status/?orderId=" + encodeURIComponent(result.orderId));
        } else { throw new Error("Er is geen betaalroute ontvangen. Probeer het opnieuw."); }
      } catch (error) {
        if (!paymentBlocked) showFormStatus(checkout, errorMessage(error), "error");
        submit.disabled = paymentBlocked;
      } finally {
        checkoutBusy = false;
        if (!paymentBlocked) controls.forEach(([control,disabled]) => { control.disabled = disabled; });
      }
    });
  }
  setupCheckout();

  async function setupPaymentStatus() {
    const panel = $("[data-payment-status]");
    if (!panel) return;
    const orderId = new URLSearchParams(location.search).get("orderId");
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
      const company = (companies.companies || []).find(item => item.id === companies.selectedCompanyId);
      if (!company || !pinPaymentContext(companies)) {
        if (!paymentBlocked) blockPaymentContext("Kies eerst de bedrijfsomgeving en het account waarvoor u de betaling wilt bekijken.");
        return;
      }
    } catch (error) {
      text("[data-status-title]", "De betaalstatus is nog niet beschikbaar");
      text("[data-status-copy]", errorMessage(error));
      text("[data-status-note]", "Open uw bedrijfsomgeving om de gebruiker en het bedrijf te controleren.");
      primary.href = appLink("/beheer/?tab=bedrijven");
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
          text("[data-status-title]", test ? "Testbetaling ontvangen" : renewalPending ? "Betaling ontvangen, verlenging in behandeling" : successful ? "Betaling ontvangen" : "Betaling ontvangen, activering loopt");
          text("[data-status-copy]", test
            ? "De betaalroute is in testmodus doorlopen. Hiermee is geen live abonnement geactiveerd."
            : renewalPending
              ? "Uw betaalde periode is actief. De automatische verlenging wordt nog ingesteld."
              : successful
                ? "De betaling is gecontroleerd en verwerkt. U kunt verder in uw bedrijfsomgeving."
                : "De betaling is gecontroleerd. De bijbehorende bedrijfsomgeving of abonnementswijziging wordt verwerkt.");
          text("[data-status-note]", test
            ? "Uw bestaande live toegang is door deze testbetaling niet gewijzigd."
            : renewalPending
              ? "U hoeft voor de betaalde periode niet opnieuw te betalen. Controleer later of de automatische verlenging is ingesteld."
              : "U hoeft voor deze bestelling niet opnieuw te betalen.");
          keepPolling = !test && !successful;
        } else if (["failed","canceled","cancelled","expired"].includes(status)) {
          panel.classList.add("error");
          text("[data-status-title]", status === "expired" ? "De betaaltermijn is verlopen" : status === "failed" ? "De betaling is niet gelukt" : "De betaling is geannuleerd");
          text("[data-status-copy]", "Er is voor deze bestelling geen geslaagde betaling bevestigd. Controleer uw abonnement voordat u opnieuw begint.");
          text("[data-status-note]", "Heeft uw bank wel een afschrijving getoond? Controleer de status opnieuw of neem contact op.");
          if (result.canRetry) { primary.href = "/betalen/"; primary.textContent = "Opnieuw een betaling starten"; }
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
        if (keepPolling && polls >= 36) text("[data-status-note]", renewalPending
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
