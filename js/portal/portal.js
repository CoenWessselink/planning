(() => {
  "use strict";
  const $ = (selector) => document.querySelector(selector);
  const esc = (value) =>
    String(value ?? "").replace(
      /[&<>"']/g,
      (char) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        })[char],
    );
  const euro = (value) =>
    value == null
      ? "Nog niet ingesteld"
      : new Intl.NumberFormat(company?.settings?.locale || "nl-NL", {
          style: "currency",
          currency: "EUR",
        }).format(Number(value) / 100);
  const date = (value) =>
    value
      ? new Date(value).toLocaleDateString(company?.settings?.locale || "nl-NL", {
          day: "numeric",
          month: "short",
          year: "numeric",
        })
      : "—";
  const labels = {
    active: "Actief",
    pending: "In afwachting",
    paused: "Gepauzeerd",
    archived: "Gearchiveerd",
    paid: "Betaald",
    open: "Openstaand",
    failed: "Mislukt",
    canceled: "Geannuleerd",
    cancelled: "Opgezegd",
    expired: "Verlopen",
    accepted: "Geaccepteerd",
    revoked: "Ingetrokken",
    sent: "Verzonden",
    not_configured: "Uitnodigingslink gereed",
    queued: "In behandeling",
    admin: "Beheerder",
    planner: "Planner",
    viewer: "Lezer",
    afdelingsplanner: "Afdelingsplanner",
    new: "Nieuw",
    contacted: "In behandeling",
    closed: "Afgerond",
    test: "Testmodus",
    live: "Live",
    in_progress: "In behandeling",
    waiting: "Wacht op klant",
    requested: "Ontvangen",
    processing: "In behandeling",
    waiting_customer: "Wacht op informatie",
    completed: "Afgerond",
    withdrawn: "Ingetrokken",
    resolved: "Afgerond",
    scheduled: "Gepland",
    manual: "Handmatig beheerd",
    legacy: "Bestaand pakket",
    fulfilled: "Toegang bijgewerkt",
    test_completed: "Test afgerond",
    subscription_pending: "Automatische verlenging in behandeling",
    test_subscription_pending: "Test: verlenging in behandeling",
    review_required: "Controle nodig",
    unfulfilled: "Nog niet verwerkt",
  };
  const status = (value) =>
    `<span class="status ${esc(String(value || "").replace(/[^a-z_]/g, ""))}">${esc(labels[value] || value || "—")}</span>`;
  const button = (text, action, secondary = false, attrs = "") =>
    `<button type="button" class="button${secondary ? " secondary" : ""}" data-action="${esc(action)}" ${attrs}>${esc(text)}</button>`;
  const field = (name, label, value = "", type = "text", extra = "") =>
    `<div class="field"><label for="field-${esc(name)}">${esc(label)}</label><input id="field-${esc(name)}" name="${esc(name)}" type="${type}" value="${esc(value)}" ${extra}></div>`;
  const select = (name, label, value, options) =>
    `<div class="field"><label for="field-${esc(name)}">${esc(label)}</label><select id="field-${esc(name)}" name="${esc(name)}">${options.map(([id, text]) => `<option value="${esc(id)}"${String(id) === String(value) ? " selected" : ""}>${esc(text)}</option>`).join("")}</select></div>`;
  const heading = (title, description, actions = "") =>
    `<div class="page-heading"><div><span class="eyebrow">CWS Planning</span><h1>${esc(title)}</h1><p>${esc(description)}</p></div><div class="actions">${actions}</div></div>`;
  const empty = (title, text, action = "") =>
    `<div class="empty"><div class="empty-symbol">◇</div><h2>${esc(title)}</h2><p>${esc(text)}</p>${action}</div>`;
  const panel = (title, subtitle, body, action = "") =>
    `<section class="panel"><div class="panel-head"><div><h2>${esc(title)}</h2>${subtitle ? `<p>${esc(subtitle)}</p>` : ""}</div>${action}</div>${body}</section>`;
  const fulfillmentText = order => {
    if (order.mode === "test") return "Testbetaling · geeft geen toegang tot een live abonnement.";
    if (order.fulfillmentStatus === "revoked") return "Toegang ingetrokken na terugbetaling of terugboeking.";
    if (order.fulfillmentStatus === "review_required") return "Deze betaling vraagt om controle door de platformbeheerder.";
    if (order.fulfillmentStatus === "subscription_pending") return "De betaalde periode is verwerkt. Automatische verlenging wordt nog ingesteld.";
    if (order.fulfillmentStatus === "fulfilled") return "De betaalde periode is verwerkt in je bedrijfsomgeving.";
    return "De betaalstatus wordt gecontroleerd bij de betaalprovider.";
  };
  const paymentAgreementPanel = agreement => {
    if (!agreement) return panel("Betaalafspraken", "Afspraken voor deze bedrijfsomgeving", '<div class="panel-body"><p class="muted">Er is nog geen betaalde betaalafspraak vastgelegd. Zodra een betaling is verwerkt, verschijnen hier het bedrag en de betaalperiode.</p></div>');
    const recurring = agreement.type === "recurring";
    const stopped = ["canceled", "completed"].includes(agreement.status);
    const method = { directdebit: "SEPA-incasso", creditcard: "kaartbetaling", ideal: "iDEAL", wero: "Wero" }[agreement.method] || agreement.method || "Niet vastgelegd";
    const kind = recurring ? `${agreement.interval === "year" ? "Jaarlijkse" : "Maandelijkse"} ${method}` : agreement.interval === "year" ? "Eenmalig jaar vooruit" : "Eenmalig vooruitbetalen";
    const frequency = recurring ? agreement.interval === "year" ? "Elk jaar" : "Elke maand" : agreement.interval === "year" ? "Eenmalig · 12 maanden vooruit" : agreement.interval === "month" ? "Eenmalig · 1 maand vooruit" : "Eenmalig";
    const next = !recurring ? "Geen automatische verlenging" : stopped ? "Geen volgende betaling · opgezegd" : agreement.nextPaymentDate ? date(agreement.nextPaymentDate) : "Nog niet vastgelegd";
    const consent = agreement.consent;
    return panel("Betaalafspraken", agreement.mode === "test" ? "Testafspraak · dit is geen live betaalverplichting." : "Vastgelegd bij je bestelling", `<div class="panel-body" data-payment-agreement><dl class="definition"><dt>Betaaltype</dt><dd><strong>${esc(kind)}</strong></dd><dt>Bedrag</dt><dd><strong>${euro(agreement.totalCents)} incl. btw</strong><br><span class="muted">${euro(agreement.amountCents)} excl. btw + ${euro(agreement.taxCents)} btw</span></dd><dt>Frequentie</dt><dd>${esc(frequency)}</dd><dt>Volgende betaling</dt><dd>${esc(next)}</dd>${recurring ? `<dt>Automatische verlenging</dt><dd>${stopped ? "Opgezegd" : status(agreement.status)}</dd>` : `<dt>Betaalmethode</dt><dd>${esc(method)}</dd>`}</dl>${recurring ? `<div class="consent-card"><h3>Toestemming en mandaat</h3>${consent ? `<p>Toestemming voor terugkerende betaling vastgelegd op <strong>${date(consent.acceptedAt)}</strong> door ${esc(consent.acceptedBy)}. Voorwaardenversie: <strong>${esc(consent.termsVersion)}</strong>.</p>` : '<p>Er is geen toestemmingsregistratie beschikbaar bij de eerste bestelling.</p>'}<p>${agreement.mandateId ? `Mandaatkenmerk vastgelegd: <strong>${esc(agreement.mandateId)}</strong>.` : "Er is nog geen mandaatkenmerk vastgelegd."}</p><p>Bij opzeggen stopt de automatische verlenging. Je toegang blijft behouden tot het einde van de betaalde periode.</p><p>Dit overzicht toont de opgeslagen registratie. De actuele geldigheid van het mandaat is hier niet gecontroleerd.</p></div>` : '<p class="muted">Deze betaling geldt voor de vastgelegde periode. Er is hiervoor geen terugkerende betaaltoestemming vastgelegd.</p>'}</div>`);
  };
  const invoiceTable = invoices => invoices.length ? `<div class="table-wrap"><table><thead><tr><th>Factuur</th><th>Datum</th><th>Bedrag</th><th></th></tr></thead><tbody>${invoices.map(i=>`<tr><td>${esc(i.number || i.id)}${i.mode === "test" ? " · TEST" : ""}${i.kind === "credit" ? " · Credit" : ""}</td><td>${date(i.issuedAt)}</td><td>${euro(i.totalCents)}</td><td><a class="button secondary small" href="${esc(i.downloadUrl || `/api/billing/invoice?id=${encodeURIComponent(i.id)}`)}">PDF downloaden</a></td></tr>`).join("")}</tbody></table></div>` : empty("Nog geen facturen", "Na een verwerkte betaling verschijnt je factuur hier.");
  const orderTable = (orders, platform=false, central=platform) => orders.length ? `<div class="table-wrap"><table><thead><tr>${platform?"<th>Bedrijf</th>":""}<th>Omschrijving</th><th>Datum</th><th>Bedrag</th><th>Status</th></tr></thead><tbody>${orders.map(o=>`<tr>${platform?`<td><a class="inline-link" href="?tab=betalingen&amp;companyId=${encodeURIComponent(o.companyId)}">${esc(o.companyName)}</a></td>`:""}<td><strong>${esc(o.planName || "Abonnement")}</strong><small>${o.mode === "test" ? "TEST · " : ""}${esc(labels[o.fulfillmentStatus] || o.fulfillmentStatus || "")}</small></td><td>${date(o.createdAt)}</td><td>${euro(o.totalCents)}${o.refundedCents ? `<small>Terugbetaald: ${euro(o.refundedCents)}</small>` : ""}${o.chargebackCents ? `<small>Teruggeboekt: ${euro(o.chargebackCents)}</small>` : ""}</td><td>${status(o.status)}${!central ? `<br><a class="inline-link" href="${esc(paymentStatusHref(o.id))}">Betaalstatus bekijken</a>` : ""}${o.contractDownloadUrl ? `<br><a class="inline-link" href="${esc(o.contractDownloadUrl)}">Contractregistratie downloaden</a>` : ""}</td></tr>`).join("")}</tbody></table></div>` : empty("Nog geen betalingen", "Je betaalgeschiedenis komt hier te staan.");
  async function reconcileBilling(companyId) {
    let cursor = null, checked = 0, failures = 0;
    do {
      const result = await api(companyId ? "/api/billing/admin" : "/api/billing/reconcile", {method:"POST",body:{...(companyId?{companyId,action:"reconcile"}:{}),...(cursor?{cursor}:{})}});
      checked += Number(result.checked || 0); failures += result.failures?.length || 0;
      cursor = result.nextCursor || null;
      toast(`Betaalgegevens controleren: ${checked} verwerkt${failures?`, ${failures} nog niet bereikbaar`:""}…`);
    } while (cursor && !contextBlocked);
    await render();
    toast(failures ? `${checked} betalingen gecontroleerd; ${failures} controles konden nog niet worden afgerond. Probeer die later opnieuw.` : `${checked} betalingen gecontroleerd. De gegevens zijn bijgewerkt.`);
  }
  const roles = [
    ["admin", "Beheerder"],
    ["planner", "Planner"],
    ["afdelingsplanner", "Afdelingsplanner"],
    ["viewer", "Lezer"],
  ];
  const modules = [
    ["dashboard", "Dashboard"],
    ["projecten", "Projecten"],
    ["gantt", "Gantt"],
    ["capaciteit", "Capaciteit"],
    ["afdelingsplanning", "Afdelingsplanning"],
    ["werkvoorraad", "Werkvoorraad"],
    ["resources", "Resources"],
    ["conflicten", "Conflicten"],
    ["mijnwerk", "Mijn werk"],
    ["rollenrechten", "Rollen & rechten"],
    ["projectoverzicht", "Projectoverzicht"],
    ["projectplanning", "Projectplanning"],
    ["planbord", "Planbord"],
    ["transport", "Transportplanning"],
    ["rapporten", "Rapporten"],
    ["importexport", "Import / Export"],
    ["instellingen", "Instellingen"],
    ["audit", "Auditlog"],
    ["preflight", "Self-test / Preflight"],
  ];
  let session = null,
    company = null,
    tab = new URLSearchParams(location.search).get("tab") || "overzicht",
    renderSequence = 0,
    dialogSubmit = null,
    contextBlocked = false;
  let purchasePlanId = null, purchasePlanName = "", purchaseWarning = "";
  let onboardingEntry = new URLSearchParams(location.search).has("start");
  const purchaseStorageKey = () => `cws.purchase-intent.r07:${session.user.email.toLowerCase()}`;
  const validPlanId = value => typeof value === "string" && /^[a-z0-9][a-z0-9-]{1,63}$/.test(value);
  const hasPlanningAccess = item => item?.status === "active"
    && (!item.accessUntil || Date.parse(item.accessUntil) > Date.now())
    && (!item.trial?.enabled || Boolean(item.accessUntil) || item.trial.status === "active");
  const canOpenPlanning = item => hasPlanningAccess(item) || Boolean(session?.supportSession && item?.id === company?.id);
  const checkoutHref = (id, plan = purchasePlanId) => "/betalen/?" + new URLSearchParams({...(plan ? {plan} : {}), company:id});
  const paymentStatusHref = (id, companyId = company?.id) => "/betalen/status/?" + new URLSearchParams({orderId:id, ...(companyId ? {company:companyId} : {})});
  function clearPurchaseIntent() {
    try { sessionStorage.removeItem(purchaseStorageKey()); } catch {}
    purchasePlanId = null; purchasePlanName = ""; purchaseWarning = ""; onboardingEntry = false;
    const url = new URL(location.href); url.searchParams.delete("purchasePlan");
    history.replaceState({}, "", url);
  }
  async function restorePurchaseIntent() {
    const url = new URL(location.href);
    let requested = url.searchParams.get("purchasePlan") ?? (onboardingEntry ? url.searchParams.get("plan") : null);
    if (requested === null) {
      try {
        const saved = JSON.parse(sessionStorage.getItem(purchaseStorageKey()) || "null");
        if (saved && Date.now() - saved.savedAt >= 0 && Date.now() - saved.savedAt < 86400000) requested = saved.planId;
      } catch {}
    }
    if (requested === null) return;
    if (!validPlanId(requested)) {
      try { sessionStorage.removeItem(purchaseStorageKey()); } catch {}
      purchaseWarning = "De pakketkeuze is niet geldig. Kies straks een beschikbaar pakket in Abonnement.";
      url.searchParams.delete("purchasePlan"); if (onboardingEntry) url.searchParams.delete("plan");
      history.replaceState({}, "", url); return;
    }
    purchasePlanId = requested;
    try { sessionStorage.setItem(purchaseStorageKey(), JSON.stringify({planId:requested,savedAt:Date.now()})); } catch {}
    url.searchParams.set("purchasePlan", requested); if (onboardingEntry) url.searchParams.delete("plan");
    history.replaceState({}, "", url);
    try {
      const catalog = await api("/api/billing/catalog");
      const plan = (catalog.plans || []).find(item => item.id === requested && item.enabled);
      purchasePlanName = plan?.name || "";
      if (!plan) purchaseWarning = "Uw eerdere pakketkeuze is momenteel niet beschikbaar. Kies op de betaalpagina zelf een beschikbaar pakket.";
    } catch { purchaseWarning = "Uw pakketkeuze blijft bewaard. De actuele beschikbaarheid wordt op de betaalpagina gecontroleerd."; }
  }
  function purchaseNotice() {
    if (!purchasePlanId && !purchaseWarning) return "";
    return `<div class="banner${purchaseWarning ? " warning" : ""}" data-purchase-intent role="status"><strong>${purchasePlanName ? `Gekozen pakket: ${esc(purchasePlanName)}` : "Uw pakketkeuze"}</strong><p>${esc(purchaseWarning || "Kies bewust voor welk bedrijf u verdergaat. Daarna controleert u de factuurgegevens en de betaling.")}</p>${button("Pakketkeuze verlaten", "cancel-purchase", true)}</div>`;
  }

  const contextCodes = new Set(["IDENTITY_CONTEXT_CHANGED", "COMPANY_CONTEXT_CHANGED", "COMPANY_CONTEXT_REQUIRED", "COMPANY_FORBIDDEN", "USER_INACTIVE", "MEMBERSHIP_INACTIVE", "SUPPORT_SESSION_EXPIRED", "SUPPORT_SESSION_INVALID", "SUPPORT_READ_ONLY"]);
  function blockContext(message, supportExpired = false) {
    if (contextBlocked) return;
    contextBlocked = true;
    closeDialog();
    const overlay = document.createElement("div");
    overlay.className = "portal-context-blocked";
    overlay.setAttribute("role", "alertdialog");
    overlay.setAttribute("aria-modal", "true");
    overlay.setAttribute("aria-labelledby", "contextBlockedTitle");
    overlay.innerHTML = `<section><span class="eyebrow">CWS Planning</span><h2 id="contextBlockedTitle">Controleer je bedrijfsomgeving</h2><p>${esc(message)}</p><p>Open deze pagina opnieuw om met de juiste gebruiker en bedrijfsomgeving verder te gaan.</p><button class="button" type="button">Opnieuw openen</button></section>`;
    if(supportExpired)overlay.querySelector("button").textContent="Supportsessie beëindigen";
    overlay.querySelector("button").addEventListener("click", async () => {if(supportExpired)await fetch("/api/support-sessions",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"end"})});location.reload();});
    for (const child of document.body.children) child.inert = true;
    document.body.append(overlay);
    overlay.querySelector("button").focus();
  }
  function announceContext() {
    try { localStorage.setItem("cws.company.changed.r05", JSON.stringify({companyId:company?.id || null,email:session.user.email,supportSessionId:session.supportSession?.id||null,at:Date.now()})); } catch {}
  }
  window.addEventListener("storage", event => {
    if (event.key !== "cws.company.changed.r05" || !session || !event.newValue) return;
    let value; try { value = JSON.parse(event.newValue); } catch { return; }
    if (value.companyId !== (company?.id || null) || value.email !== session.user.email || (value.supportSessionId||null) !== (session.supportSession?.id||null)) blockContext("In een ander tabblad is een andere bedrijfsomgeving of gebruiker geopend.");
  });

  async function api(path, options = {}) {
    if (contextBlocked) throw new Error("Open deze pagina opnieuw om je bedrijfsomgeving te controleren.");
    const headers = new Headers(options.headers || {});
    headers.set("Accept", "application/json");
    if (session?.user?.email) headers.set("X-CWS-Identity", session.user.email);
    if (company?.id && !path.startsWith("/api/companies"))
      headers.set("X-CWS-Company", company.id);
    let body = options.body;
    if (
      body &&
      !(body instanceof Blob) &&
      !(body instanceof FormData) &&
      typeof body !== "string"
    ) {
      headers.set("Content-Type", "application/json");
      body = JSON.stringify(body);
    }
    const response = await fetch(path, {
      ...options,
      body,
      headers,
      credentials: "same-origin",
      cache: "no-store",
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
      const error = new Error(
        payload.error || "Het verzoek kon niet worden verwerkt.",
      );
      error.code = payload.code;
      error.status = response.status;
      if (response.status === 401 || contextCodes.has(payload.code)) blockContext(error.message,["SUPPORT_SESSION_EXPIRED","SUPPORT_SESSION_INVALID"].includes(payload.code));
      throw error;
    }
    return payload;
  }
  document.addEventListener("click", async event => {
    const link = event.target.closest("a[href]");
    if (!link) return;
    const url = new URL(link.href, location.href);
    if (url.origin !== location.origin || !url.pathname.startsWith("/api/")) return;
    event.preventDefault();
    try {
      if (contextBlocked) throw new Error("Open deze pagina opnieuw om je bedrijfsomgeving te controleren.");
      const headers = new Headers();
      if (company?.id) headers.set("X-CWS-Company", company.id);
      if (session?.user?.email) headers.set("X-CWS-Identity", session.user.email);
      const response = await fetch(url.href, {headers, credentials:"same-origin",cache:"no-store"});
      if (!response.ok) {
        const error = await response.json().catch(() => ({}));
        if (response.status === 401 || contextCodes.has(error.code)) blockContext(error.error || "Je toegang is gewijzigd.",["SUPPORT_SESSION_EXPIRED","SUPPORT_SESSION_INVALID"].includes(error.code));
        throw new Error(error.error || "Het downloaden is niet gelukt.");
      }
      const disposition = response.headers.get("Content-Disposition") || "";
      const encoded = disposition.match(/filename\*=UTF-8''([^;]+)/i);
      const plain = disposition.match(/filename="?([^";]+)"?/i);
      const name = encoded ? decodeURIComponent(encoded[1]) : plain?.[1] || "cws-download";
      const objectUrl = URL.createObjectURL(await response.blob());
      const download = document.createElement("a");
      download.href = objectUrl; download.download = name; download.click();
      setTimeout(() => URL.revokeObjectURL(objectUrl), 30000);
    } catch (error) { toast(error.message); }
  });
  function toast(message) {
    const node = $("#portalToast");
    node.textContent = message;
    node.hidden = false;
    clearTimeout(toast.timer);
    toast.timer = setTimeout(() => {
      node.hidden = true;
    }, 6000);
  }
  function bindAction(name, handler) {
    document.querySelectorAll(`[data-action="${name}"]`).forEach((node) =>
      node.addEventListener("click", async (event) => {
        node.disabled = true;
        try {
          await handler(event, node);
        } catch (error) {
          toast(error.message);
        } finally {
          node.disabled = false;
        }
      }),
    );
  }
  function dialog(title, html, submit, label = "Opslaan") {
    $("#dialogTitle").textContent = title;
    $("#dialogBody").oninput = null;
    $("#dialogBody").innerHTML = html;
    $("#dialogError").hidden = true;
    $("#dialogSubmit").textContent = label;
    dialogSubmit = submit;
    if (!$("#portalDialog").open) $("#portalDialog").showModal();
  }
  function closeDialog() {
    $("#dialogBody").oninput = null;
    $("#portalDialog").close();
    dialogSubmit = null;
  }
  $("#closeDialog").addEventListener("click", closeDialog);
  $("#cancelDialog").addEventListener("click", closeDialog);
  $("#dialogForm").addEventListener("submit", async (event) => {
    event.preventDefault();
    const node = $("#dialogSubmit");
    node.disabled = true;
    $("#dialogError").hidden = true;
    try {
      const shouldClose = await dialogSubmit?.(
        Object.fromEntries(new FormData(event.currentTarget)),
        event.currentTarget,
      );
      if (shouldClose !== false) closeDialog();
    } catch (error) {
      $("#dialogError").textContent = error.message;
      $("#dialogError").hidden = false;
    } finally {
      node.disabled = false;
    }
  });

  async function refreshSession(allowCompanyChange = false) {
    const next = await api("/api/companies");
    if (session && (next.user.email !== session.user.email || (!allowCompanyChange && next.selectedCompanyId !== session.selectedCompanyId))) {
      blockContext("Je account of bedrijfskeuze is in een ander tabblad gewijzigd.");
      throw new Error("Open de bedrijfsomgeving opnieuw.");
    }
    session = next;
    company =
      (session.companies || []).find(
        (item) => item.id === session.selectedCompanyId,
      ) || null;
    $("#accountLabel").textContent = session.user?.email || "";
    $("#companyLabel").textContent = company?.name || "Bedrijf kiezen";
    $("#roleLabel").textContent = company
      ? `${labels[company.role] || company.role} · ${labels[company.status] || company.status}`
      : "Je account is geverifieerd";
    const planningLink = document.querySelector(".portal-header .header-link");
    if (planningLink) {
      planningLink.href = canOpenPlanning(company) ? "/app/" : company?.role === "admin" ? "/beheer/?tab=abonnement" : "/beheer/?tab=bedrijven";
      planningLink.textContent = canOpenPlanning(company) ? "Naar planning" : company?.role === "admin" ? "Abonnement" : "Bedrijf kiezen";
    }
    renderNav();
    renderSupportBanner();
    announceContext();
  }
  function renderNav() {
    const admin = company?.role === "admin";
    const items = [
      ["overzicht", "Overzicht", "▦"],
      ["bedrijven", "Bedrijven", "▤"],
    ];
    if (company) {
      items.push(["bestanden", "Bestanden", "□"]);
      if (admin)
        items.push(
          ["gebruikers", "Gebruikers", "♧"],
          ["abonnement", "Abonnement", "◈"],
          ["gegevens", "Gegevens en vertrek", "□"],
          ["instellingen", "Bedrijfsgegevens", "⚙"],
        );
    }
    if (company?.role === "admin" || session?.isPlatformAdmin) items.push(["support", "Support", "support"]);
    if (session?.isPlatformAdmin)
      items.push(
        ["platform", "Platformbeheer", "platform"],
        ["centralegebruikers", "Centrale gebruikers", "users"],
        ["betalingen", "Betaalbeheer", "◈"],
        ["aanvragen", "Aanvragen", "✉"],
        ["dataverzoeken", "Gegevensverzoeken", "□"],
        ["betaalinstellingen", "Betaalinstellingen", "◇"],
      );
    $("#portalNav").innerHTML = items
      .map(
        ([id, text, icon]) =>
          `<a class="nav-link ${tab === id || (tab === "dossier" && id === "platform") ? "active" : ""}" href="?tab=${id}" data-tab="${id}"><span class="nav-icon" aria-hidden="true">${navIcon(id)}</span>${text}</a>`,
      )
      .join("");
    document.querySelectorAll("[data-tab]").forEach((link) =>
      link.addEventListener("click", (event) => {
        event.preventDefault();
        navigate(link.dataset.tab);
      }),
    );
  }
  function navigate(next, preserveQuery = false) {
    tab = next;
    const url = new URL(location.href);
    url.searchParams.set("tab", tab);
    url.searchParams.delete("start");
    if (!preserveQuery) for (const key of ["q","status","plan","role","active","invite","expectedCompany"]) url.searchParams.delete(key);
    if (!preserveQuery && next !== "abonnement") url.searchParams.delete("orderId");
    if (!preserveQuery && next !== "betalingen") { url.searchParams.delete("companyId"); url.searchParams.delete("section"); }
    if (!preserveQuery) history.pushState({}, "", url);
    renderNav();
    render();
  }
  window.addEventListener("popstate", () => {
    tab = new URLSearchParams(location.search).get("tab") || "overzicht";
    renderNav();
    render();
  });
  async function chooseCompany(id, planning = false, purchase = false) {
    const selected = (session.companies || []).find(item => item.id === id);
    if (purchase && (!selected || selected.role !== "admin" || session.supportSession || !["pending", "active"].includes(selected.status)))
      throw new Error("Kies een bedrijfsomgeving waarvoor je als beheerder een abonnement mag afsluiten.");
    const nextCheckout = purchase ? checkoutHref(id) : null;
    await api("/api/companies", {
      method: "POST",
      body: { action: "select", companyId: id },
    });
    await refreshSession(true);
    onboardingEntry = false;
    clearCompanyNavigation();
    try {
      localStorage.setItem(
        "cws.company.changed.r05",
        JSON.stringify({
          companyId: id,
          email: session.user.email,
          at: Date.now(),
        }),
      );
    } catch {}
    if (purchase) { clearPurchaseIntent(); location.assign(nextCheckout); }
    else if (planning && canOpenPlanning(company)) location.href = "/app/";
    else navigate(canOpenPlanning(company) || company.role !== "admin" ? "overzicht" : "abonnement");
  }
  function clearCompanyNavigation() {
    // Order and dossier identifiers belong to the previous company. Keep the
    // return-order link only while its original company remains selected.
    const url = new URL(location.href);
    for (const key of ["orderId", "companyId", "section", "start", "invite", "expectedCompany"])
      url.searchParams.delete(key);
    history.replaceState({}, "", url);
  }
  function newCompany(platform = false) {
    const key=`cws.company-draft.r06:${session.user.email}:${platform?'platform':'self'}`;
    let saved={};try{saved=JSON.parse(sessionStorage.getItem(key)||'{}');}catch{}
    let step=Math.min(saved.created?.company?.id?3:2,Math.max(0,Number(saved.step)||0)),values={requestId:crypto.randomUUID(),name:'',contactEmail:session.user.email,ownerEmail:'',ownerName:'',displayName:'',status:'pending',personalMessage:'',...(saved.values||{})},created=saved.created?.company?.id?saved.created:null;
    const persist=()=>{const draftValues={...values};delete draftValues.inviteUrl;try{sessionStorage.setItem(key,JSON.stringify({step,values:draftValues,created:created?{company:created.company,emailSent:created.emailSent===true,deliveryStatus:['sent','failed','not_configured','not_sent'].includes(created.deliveryStatus)?created.deliveryStatus:null}:null,updatedAt:new Date().toISOString()}));}catch{}};
    const collect=()=>{Object.assign(values,Object.fromEntries(new FormData($('#dialogForm'))));persist();};
    const draw=()=>{
      const stages=['Bedrijf','Beheerder','Controleren','Gereed'];
      const progress=`<ol class="wizard-steps" aria-label="Voortgang">${stages.map((label,i)=>`<li class="${i===step?'current':i<step?'complete':''}" ${i===step?'aria-current="step"':''}><span>${i+1}</span>${label}</li>`).join('')}</ol>`;
      let body='';
      if(step===0)body=`<p class="muted">Vul de basis in. Je concept blijft tijdens deze browsersessie bewaard.</p><div class="form-grid">${field('name','Bedrijfsnaam',values.name,'text','required maxlength=140')}${field('contactEmail','Contactadres',values.contactEmail,'email','required')}${!platform?field('displayName','Jouw naam',values.displayName,'text','required maxlength=100'):''}</div>`;
      if(step===1)body=platform?`<p>De eerste beheerder ontvangt pas toegang na acceptatie van een persoonlijke uitnodiging.</p><div class="form-grid">${field('ownerEmail','E-mailadres eerste beheerder',values.ownerEmail,'email','required')}${field('ownerName','Naam eerste beheerder',values.ownerName,'text','required maxlength=100')}${select('status','Startstatus',values.status,[['pending','In afwachting'],['active','Actief']])}<div class="field wide"><label for="field-personalMessage">Persoonlijk bericht</label><textarea id="field-personalMessage" name="personalMessage" maxlength="2000">${esc(values.personalMessage)}</textarea></div></div>`:`<h3>Je geverifieerde account wordt beheerder</h3><dl class="definition"><dt>Naam</dt><dd>${esc(values.displayName)}</dd><dt>E-mailadres</dt><dd>${esc(session.user.email)}</dd><dt>Rol</dt><dd>Beheerder van ${esc(values.name)}</dd></dl><p class="muted">De nieuwe omgeving start in afwachting. Je kunt de bedrijfsgegevens aanvullen; de planning wordt beschikbaar na toegestane activering.</p>`;
      if(step===2)body=`<h3>Controleer je gegevens</h3><dl class="definition"><dt>Bedrijf</dt><dd>${esc(values.name)}</dd><dt>Contact</dt><dd>${esc(values.contactEmail)}</dd><dt>Eerste beheerder</dt><dd>${esc(platform?values.ownerName:values.displayName)}<br>${esc(platform?values.ownerEmail:session.user.email)}</dd><dt>Startstatus</dt><dd>${esc(labels[platform?values.status:'pending'])}</dd></dl><p class="muted">Er wordt één lege bedrijfsomgeving gemaakt. Bestaande bedrijven en planningen blijven behouden. ${!platform&&purchasePlanId?"Je gekozen pakket gaat mee naar de factuurgegevens; je bevestigt de betaling pas daarna.":"Kies na het aanmaken een beschikbaar abonnement."}</p>`;
      if(step===3)body=`<div class="onboarding-complete"><span class="success-icon" aria-hidden="true">✓</span><h3>${esc(created.company.name)} staat klaar</h3><p>${platform?'De eerste beheerder moet de persoonlijke uitnodiging accepteren.':purchasePlanId?'Je geverifieerde account is als beheerder gekoppeld. Ga verder met je gekozen pakket en controleer de factuurgegevens.':'Je geverifieerde account is als beheerder gekoppeld. Kies je abonnement om de planning te activeren.'}</p>${created.inviteUrl?field('inviteUrl','Persoonlijke uitnodigingslink',created.inviteUrl,'text','readonly'):''}${created.inviteUrl?button('Link kopiëren','copy-owner-invite',true):platform?button('Uitnodigingslink vernieuwen','reissue-owner',true):''}<p class="muted">${platform?(created.emailSent?'De uitnodigingsmail is verstuurd. Controleer of de eerste beheerder deze heeft ontvangen.':created.deliveryStatus==='failed'?'De uitnodigingsmail kon niet worden verstuurd. Deel de link met de bedoelde persoon.':'Er is geen uitnodigingsmail verstuurd. Deel de link met de bedoelde persoon.')+' Een uitnodigingslink is zeven dagen geldig.':'Je nieuwe bedrijf staat onder Jouw bedrijven.'}</p></div>`;
      dialog(platform?'Bedrijf toevoegen':'Je bedrijfsomgeving aanmaken',progress+body+(step>0&&step<3?'<button class="button secondary wizard-back" type="button" data-wizard-back>Vorige stap</button>':''),async(current)=>{
        Object.assign(values,current);persist();
        if(step<2){step++;persist();draw();return false;}
        if(step===2){
          created=await api(platform?'/api/platform':'/api/companies',{method:'POST',body:platform?{...values,inviteOwner:true}:{action:'create',requestId:values.requestId,name:values.name,contactEmail:values.contactEmail,displayName:values.displayName}});
          step=3;persist();await refreshSession(!platform);if(!platform)clearCompanyNavigation();await render();draw();return false;
        }
        try{sessionStorage.removeItem(key);}catch{}
        if(platform)navigate('platform');
        else if(purchasePlanId || onboardingEntry)await chooseCompany(created.company.id,false,true);
        else { onboardingEntry=false; if(company?.id!==created.company.id)await chooseCompany(created.company.id);else navigate('abonnement'); }
        toast('Bedrijfsomgeving aangemaakt.');
      },step<2?'Volgende stap':step===2?'Bedrijf aanmaken':!platform&&(purchasePlanId || onboardingEntry)?'Verder naar factuurgegevens':'Afronden');
      $('#dialogBody').oninput=collect;
      $('#dialogBody [data-wizard-back]')?.addEventListener('click',()=>{collect();step--;persist();draw();});
      $('#dialogBody [data-action="reissue-owner"]')?.addEventListener('click',async()=>{try{const result=await api('/api/platform',{method:'POST',body:{action:'reissue-owner',companyId:created.company.id}});created={...created,...result};persist();draw();}catch(e){toast(e.message);}});
      $('#dialogBody [data-action="copy-owner-invite"]')?.addEventListener('click',async()=>{try{await navigator.clipboard.writeText(created.inviteUrl);toast('Uitnodigingslink gekopieerd.');}catch{toast('Selecteer de link om deze te kopiëren.');}});
    };
    draw();
  }
  function companyCards(onboarding = false) {
    return (session.companies || [])
      .map(
        (item) =>
          `<article class="company-card ${company?.id === item.id ? "current" : ""}"><div class="company-card-head"><span class="company-logo">${esc(
            item.name
              .split(/\s+/)
              .slice(0, 2)
              .map((x) => x[0])
              .join("")
              .toUpperCase(),
          )}</span>${status(item.status)}</div><div><h2>${esc(item.name)}</h2><p>${esc(labels[item.role] || item.role)}${company?.id === item.id ? " · Huidige omgeving" : ""}</p></div><div class="actions">${onboarding && item.role === "admin" && !session.supportSession && ["pending","active"].includes(item.status) ? button("Verder met dit bedrijf", "continue-company", false, `data-id="${esc(item.id)}"`) : button(canOpenPlanning(item) ? "Open planning" : "Inrichting bekijken", "select-company", false, `data-id="${esc(item.id)}" data-planning="${canOpenPlanning(item)}"`)}${!onboarding && item.status === "active" ? button("Beheren", "select-company", true, `data-id="${esc(item.id)}"`) : ""}${onboarding && item.role !== "admin" ? '<p class="muted">Alleen de bedrijfsbeheerder kan voor dit bedrijf een abonnement afsluiten.</p>' : ""}</div></article>`,
      )
      .join("");
  }
  function bindCompanies() {
    bindAction("new-company", () => newCompany());
    bindAction("continue-company", (_, node) => chooseCompany(node.dataset.id, false, Boolean(purchasePlanId) || onboardingEntry));
    bindAction("cancel-purchase", () => { clearPurchaseIntent(); navigate("bedrijven"); });
    bindAction("select-company", (_, node) =>
      chooseCompany(node.dataset.id, node.dataset.planning === "true"),
    );
  }

  function extensionContext() { return {api,company,session,esc,date,status,button,field,select,heading,panel,empty,toast,bindAction,render,dialog,labels,roles,modules,navigate,newCompany,platformCompanyDialog,memberDialog,refreshSession,showInvite}; }
  function navIcon(id) {
    const paths={overzicht:'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',bedrijven:'M4 21V5h11v16 M8 9h3 M8 13h3 M8 17h3 M15 10h5v11 M3 21h18',bestanden:'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z M14 2v6h6',gebruikers:'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2 M16 3a4 4 0 0 1 0 8 M22 21v-2a4 4 0 0 0-3-3.87 M9 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8',abonnement:'M3 5h18v14H3z M3 10h18 M7 15h3',instellingen:'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8 M12 2v3 M12 19v3 M2 12h3 M19 12h3 M5 5l2 2 M17 17l2 2 M5 19l2-2 M17 7l2-2',platform:'M3 21h18 M5 21V3h14v18 M8 7h2 M14 7h2 M8 11h2 M14 11h2 M10 21v-6h4v6',betalingen:'M3 5h18v14H3z M3 10h18 M7 15h3',aanvragen:'M3 5h18v14H3z M3 5l9 7 9-7',betaalinstellingen:'M3 5h18v14H3z M3 10h18 M7 15h3',support:'M3 14v-3a9 9 0 0 1 18 0v3 M3 12h4v7H3z M17 12h4v7h-4z M21 19c0 3-4 3-9 3'};
    return `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[id]||paths.gebruikers}"/></svg>`;
  }
  function renderSupportBanner() {
    document.querySelector('#supportSessionBanner')?.remove();
    if(!session?.supportSession)return;
    const support=session.supportSession,banner=document.createElement('div');banner.id='supportSessionBanner';banner.className='support-session-banner';banner.setAttribute('role','status');
    banner.innerHTML=`<div><strong>Supportsessie · alleen lezen · ${esc(company?.name)}</strong><span>${esc(support.reason)} · eindigt om ${new Date(support.expiresAt).toLocaleTimeString('nl-NL',{hour:'2-digit',minute:'2-digit'})}</span></div><button class="button secondary" type="button">Supportsessie beëindigen</button>`;
    document.querySelector('.portal-header').after(banner);banner.querySelector('button').addEventListener('click',async()=>{await fetch('/api/support-sessions',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'end'})});location.href='/beheer/?tab=platform';});
  }
  async function dataRequestView(platform=false) {
    if(platform&&!session.isPlatformAdmin)throw new Error('Alleen de platformbeheerder heeft toegang.');
    if(!platform&&company?.role!=='admin')throw new Error('Alleen een bedrijfsbeheerder kan gegevens exporteren of een verzoek indienen.');
    const query=new URLSearchParams(location.search),offset=Number(query.get('offset')||0),fileOffset=Number(query.get('fileOffset')||0);
    const [data,files]=await Promise.all([
      api('/api/data-requests?'+new URLSearchParams({...(platform?{scope:'platform'}:{}),offset:String(offset)})),
      platform?Promise.resolve(null):api('/api/files?'+new URLSearchParams({exit:'1',companyId:company.id,limit:'100',offset:String(fileOffset)}))
    ]);
    const kind={export:'Hulp bij export',switch:'Overstappen',delete:'Gegevens verwijderen'};
    const requestRows=data.requests.map((r,index)=>`<tr>${platform?`<td><strong>${esc(r.companyName)}</strong><small>${esc(r.createdBy)}</small></td>`:''}<td><strong>${esc(kind[r.type])}</strong><small>${date(r.createdAt)} · ${esc(r.id)}</small><p class="preformatted">${esc(r.description||'Geen toelichting')}</p>${r.outcome?`<p><strong>Terugkoppeling</strong><br>${esc(r.outcome)}</p>`:''}${r.providerFollowup?`<p class="banner warning"><strong>Betaalopvolging</strong><br>${esc(r.providerFollowup)}</p>`:''}</td><td>${status(r.status)}<small>Streefdatum ${date(r.targetAt)}</small>${platform&&r.type==='switch'&&r.activeBilling?'<small>Automatische verlenging nog actief</small>':''}${r.retrievalUntil?`<small>Gegevens beschikbaar tot minstens ${date(r.retrievalUntil)}</small>`:''}</td><td>${!['completed','withdrawn'].includes(r.status)?button(platform?'Bijwerken':'Verzoek intrekken',platform?'update-data-request':'withdraw-data-request',true,`data-index="${index}"`):''}</td></tr>`).join('');
    const tabName=platform?'dataverzoeken':'gegevens';
    const pages=(current,more,key)=>`<div class="actions">${current?`<a class="button secondary" href="?tab=${tabName}&amp;${key}=${Math.max(0,current-100)}">Vorige pagina</a>`:''}${more?`<a class="button secondary" href="?tab=${tabName}&amp;${key}=${current+100}">Volgende pagina</a>`:''}</div>`;
    const html=heading(platform?'Gegevensverzoeken':'Gegevens en vertrek',platform?'Behandel aanvragen voor export, overstappen en verwijdering per bedrijf.':'Neem je bedrijfsgegevens mee en volg een verzoek om hulp, overstappen of verwijdering.',platform?'':button('Nieuw verzoek','new-data-request'))+
      (platform?'':panel('Bedrijfsgegevens downloaden','Deze mogelijkheid blijft beschikbaar voor bevoegde beheerders na afloop van het abonnement.',`<div class="panel-body"><p>De JSON-export bevat de planning, beschikbare opgeslagen versies en revisies, bedrijfsgegevens, gebruikersrollen, documentmetadata, auditgegevens, klantzichtbare support en factuur- en contractgegevens.</p><div class="actions"><a class="button" href="/api/company?action=export&amp;companyId=${encodeURIComponent(company.id)}">Bedrijfsexport downloaden (JSON)</a><a class="button secondary" href="?tab=abonnement">Abonnement en facturen</a></div><p class="muted">Download de oorspronkelijke bestanden hieronder afzonderlijk. Een download beëindigt je abonnement niet en verwijdert geen gegevens. Bekijk de <a href="https://www.cws-planning.nl/gegevens-en-overstappen/" target="_blank" rel="noopener">afspraken over overstappen en gegevens</a>.</p></div>`)+
      panel('Oorspronkelijke bestanden',`${files.total} bestanden · pagina ${Math.floor(fileOffset/100)+1}`,files.files.length?`<div class="table-wrap"><table><thead><tr><th>Bestand</th><th>Grootte</th><th></th></tr></thead><tbody>${files.files.map(f=>`<tr><td>${esc(f.name)}<small>${esc(f.projectLabel||'')}</small></td><td>${new Intl.NumberFormat('nl-NL').format(f.sizeBytes)} bytes</td><td><a class="button secondary small" href="/api/files?id=${encodeURIComponent(f.id)}&amp;exit=1&amp;companyId=${encodeURIComponent(company.id)}">Download</a></td></tr>`).join('')}</tbody></table></div>${pages(fileOffset,files.hasMore,'fileOffset')}`:empty('Geen bestanden','Dit bedrijf heeft geen oorspronkelijke bestanden opgeslagen.')))+
      panel('Verzoeken en voortgang',platform?'Een statuswijziging registreert de gecontroleerde uitvoering; zij voert zelf geen migratie of verwijdering uit.':'Een exportverzoek, opzegging en verwijderingsverzoek zijn afzonderlijke keuzes.',data.requests.length?`<div class="table-wrap"><table><thead><tr>${platform?'<th>Bedrijf</th>':''}<th>Verzoek</th><th>Status en termijn</th><th></th></tr></thead><tbody>${requestRows}</tbody></table></div>${pages(offset,data.hasMore,'offset')}`:empty('Nog geen verzoeken',platform?'Nieuwe klantverzoeken verschijnen hier.':'Je kunt zelfstandig exporteren of een verzoek om ondersteuning indienen.'));
    return {html,bind(){
      bindAction('new-data-request',()=>{
        const requestId=crypto.randomUUID();
        dialog('Nieuw gegevensverzoek',`${select('type','Soort verzoek','export',Object.entries(kind))}<div class="field"><label for="data-request-description">Toelichting</label><textarea id="data-request-description" name="description" maxlength="6000" rows="5" placeholder="Geef aan welke gegevens of hulp je nodig hebt. Deel geen wachtwoorden of bijzondere persoonsgegevens."></textarea></div><label class="check"><input type="checkbox" name="understood" required> Ik begrijp dat dit een verzoek registreert. Er worden nu geen gegevens verwijderd en de automatische verlenging wordt hierdoor niet direct stopgezet.</label><p>Opzeggen kan afzonderlijk onder Abonnement. CWS legt bij een overstap de uitvoering en de termijn om gegevens op te halen vast.</p>`,async(values)=>{await api('/api/data-requests',{method:'POST',body:{action:'create',type:values.type,description:values.description,understood:values.understood==='on',requestId}});await render();toast('Je verzoek is geregistreerd. De voortgang staat in dit overzicht.');},'Verzoek registreren');
      });
      bindAction('withdraw-data-request',async(event,node)=>{const r=data.requests[Number(node.dataset.index)];if(!confirm('Dit gegevensverzoek intrekken?'))return;await api('/api/data-requests',{method:'POST',body:{action:'withdraw',id:r.id}});await render();toast('Het verzoek is ingetrokken.');});
      bindAction('update-data-request',(event,node)=>{
        const r=data.requests[Number(node.dataset.index)];
        dialog('Verzoek bijwerken',`<p><strong>${esc(r.companyName)}</strong> · ${esc(kind[r.type])}</p>${select('status','Status',r.status,[['requested','Ontvangen'],['processing','In behandeling'],['waiting_customer','Wacht op informatie'],['completed','Afgerond'],['withdrawn','Ingetrokken']])}<div class="field"><label for="data-request-outcome">Terugkoppeling aan klant</label><textarea id="data-request-outcome" name="outcome" maxlength="6000" rows="5">${esc(r.outcome)}</textarea></div><label class="check"><input type="checkbox" name="confirmed"> Ik heb de uitvoering en het resultaat gecontroleerd. Verplicht bij Afgerond.</label>${r.type==='switch'?`${field('effectiveAt','Feitelijke afrondingsdatum (optioneel; anders nu)','','datetime-local')}<label class="check"><input type="checkbox" name="billingReviewed"> Automatische verlenging en de vereiste afrekening zijn gecontroleerd.</label><div class="field"><label for="provider-followup">Openstaande betaalopvolging bij providerstoring</label><textarea id="provider-followup" name="providerFollowup" maxlength="2000" rows="3"></textarea></div><p><a href="?tab=betalingen&amp;companyId=${encodeURIComponent(r.companyId)}">Betaalbeheer van dit bedrijf openen</a>. Een providerstoring wijzigt de echte einddatum niet; leg de noodzakelijke correctie vast.</p>`:''}<p>Bij afronding van een overstap wordt minimaal dertig dagen beschikbaarheid voor het ophalen van gegevens vastgelegd. Registreer een daadwerkelijke verwijdering pas nadat de gegevens, bewaarplichten en back-upkopieën zijn gecontroleerd.</p>`,async values=>{await api('/api/data-requests',{method:'PATCH',body:{id:r.id,status:values.status,outcome:values.outcome,confirmed:values.confirmed==='on',billingReviewed:values.billingReviewed==='on',providerFollowup:values.providerFollowup||'',...(values.effectiveAt?{effectiveAt:new Date(values.effectiveAt).toISOString()}:{})}});await render();toast('De voortgang is bijgewerkt.');},'Voortgang opslaan');
      });
    }};
  }
  const views = {
    async gegevens() { return dataRequestView(false); },
    async dataverzoeken() { return dataRequestView(true); },
    async dossier() { return window.CWSAdmin.dossier(extensionContext()); },
    async centralegebruikers() { return window.CWSAdmin.centralUsers(extensionContext()); },
    async support() { return window.CWSAdmin.support(extensionContext()); },
    async bedrijven() {
      const onboarding = onboardingEntry || Boolean(purchasePlanId);
      return {
        html:
          heading(
            "Jouw bedrijven",
            onboarding ? "Kies je bestaande bedrijf of maak bewust een nieuwe bedrijfsomgeving aan." : "Kies de omgeving waarin je wilt werken. De gegevens blijven per bedrijf gescheiden.",
            session.signupEnabled || session.isPlatformAdmin
              ? button(onboarding && session.companies.length ? "Nieuw bedrijf aanmaken" : "Bedrijf toevoegen", "new-company")
              : "",
          ) + purchaseNotice() +
          (session.companies.length
            ? `<div class="grid three">${companyCards(onboarding)}</div>`
            : `<section class="panel">${empty("Welkom bij CWS Planning", "Je account is gereed. Maak je bedrijfsomgeving aan of accepteer een uitnodiging.", session.signupEnabled || session.isPlatformAdmin ? button("Mijn bedrijf aanmaken", "new-company") : "")}</section>`),
        bind: bindCompanies,
      };
    },
    async overzicht() {
      if (!company) return views.bedrijven();
      const detail = await api("/api/company");
      const c = detail.company;
      return {
        html:
          heading(
            `Welkom bij ${c.name}`,
            "Beheer je organisatie en ga verder met de planning.",
            canOpenPlanning(c) ? `<a class="button" href="/app/">Open planning</a>` : company.role === "admin" ? '<a class="button" href="?tab=abonnement">Abonnement bekijken</a>' : '',
          ) +
          (!canOpenPlanning(c)
            ? `<div class="banner warning"><strong>De planning is nog niet beschikbaar.</strong><p>${company.role === "admin" ? 'Controleer je abonnement en toegangsperiode om verder te gaan.' : 'Vraag je bedrijfsbeheerder om de toegang te controleren.'}</p>${company.role === "admin" ? '<a class="button" href="?tab=abonnement" data-tab="abonnement">Abonnement bekijken</a>' : ''}</div>`
            : "") +
          `<section class="portal-welcome-photo"><img src="/assets/website/photos/planning-team.webp" width="1600" height="900" loading="lazy" decoding="async" alt="Collega’s bespreken projecttekeningen en planning"><div><span class="eyebrow">Goed werk begint samen</span><h2>Van voorbereiding naar uitvoering.</h2><p>Stem projecten, teams en beschikbare uren af vanuit één bedrijfsomgeving.</p><a class="inline-link" href="/demo/#video">Bekijk de korte uitleg met geluid</a><small>Stockfotografie · geen klantproject</small></div></section><div class="stats"><div class="stat"><span>Bedrijfsstatus</span><strong>${esc(labels[c.status] || c.status)}</strong><small>Gegevens blijven bij dit bedrijf</small></div><div class="stat"><span>Jouw rol</span><strong style="font-size:23px">${esc(labels[detail.user.role] || detail.user.role)}</strong><small>${esc(detail.user.email)}</small></div><div class="stat"><span>Actieve gebruikers</span><strong>${detail.users ? detail.users.filter((u) => u.active).length : "—"}</strong><small>${c.seatLimit ? `Van ${esc(c.seatLimit)} beschikbare plaatsen` : "Beheerd door je organisatie"}</small></div><div class="stat"><span>Modules</span><strong>${c.moduleIds?.includes("*") ? 19 : (c.moduleIds?.length ?? 19)}</strong><small>Planning en bedrijfsvoering</small></div></div><div class="grid two">${panel("Bedrijfsgegevens", "De basis voor je omgeving", `<div class="panel-body"><dl class="definition"><dt>Bedrijf</dt><dd>${esc(c.name)}</dd><dt>Contact</dt><dd>${esc(c.contactEmail)}</dd><dt>Pakket</dt><dd>${esc(labels[c.planKey] || c.planKey || "Nog niet gekozen")}</dd><dt>Adres</dt><dd>${esc([c.settings?.address, c.settings?.postalCode, c.settings?.city].filter(Boolean).join(", ") || "Nog niet ingevuld")}</dd></dl>${company.role === "admin" ? '<a class="inline-link" href="?tab=instellingen">Bedrijfsgegevens aanpassen</a>' : ""}</div>`)}${panel("Aan de slag", "Je inrichting in drie stappen", '<div class="panel-body"><p class="step-label">1 · Bedrijfsgegevens</p><p class="muted">Vul contactgegevens en factuurgegevens aan.</p><p class="step-label">2 · Afdelingen en medewerkers</p><p class="muted">Richt afdelingen in bij Instellingen in de planning en geef medewerkers passende rechten.</p><p class="step-label">3 · Projecten en capaciteit</p><p class="muted">Maak je eerste project, plan de fasen en bekijk de beschikbare uren.</p></div>')}</div>`,
        bind: () => {},
      };
    },
    async instellingen() {
      const { company: c } = await api("/api/company");
      const s = c.settings || {};
      return {
        html:
          heading(
            "Bedrijfsgegevens",
            "Houd de contact- en factuurgegevens van je bedrijf actueel.",
          ) +
          panel(
            "Organisatie",
            "Alleen beheerders kunnen deze gegevens wijzigen.",
            `<form id="settingsForm" class="panel-body"><div class="form-grid">${field("name", "Bedrijfsnaam", c.name, "text", "required maxlength=140")}${field("displayName", "Weergavenaam op rapporten", s.displayName || c.name, "text", "maxlength=140")}${select("locale", "Regio voor datums en getallen", s.locale || "nl-NL", [["nl-NL","Nederland"],["nl-BE","België"],["en-GB","Verenigd Koninkrijk"],["de-DE","Duitsland"],["fr-FR","Frankrijk"]])}${field("contactEmail", "Contactadres", c.contactEmail, "email", "required")}${field("phone", "Telefoon", s.phone, "tel")}${field("website", "Website", s.website, "url")}${field("address", "Adres", s.address)}${field("postalCode", "Postcode", s.postalCode)}${field("city", "Plaats", s.city)}${select(
              "country",
              "Land",
              s.country || "NL",
              [
                ["NL", "Nederland"],
                ["BE", "België"],
                ["DE", "Duitsland"],
                ["FR", "Frankrijk"],
              ],
            )}${field("registrationNumber", "KvK- of ondernemingsnummer", s.registrationNumber)}${field("vatNumber", "Btw-nummer", s.vatNumber)}${field("invoiceEmail", "Factuuradres per e-mail", s.invoiceEmail || c.contactEmail, "email")}${field("accentColor", "Bedrijfskleur", s.accentColor || "#176be8", "color")}</div><div class="form-footer"><button class="button" type="submit">Wijzigingen opslaan</button><p>Afdelingen, kalender en planningsinstellingen beheer je in de planning.</p></div></form>`,
          ) +
          panel("Voorbeeld rapportkop", "Dit voorbeeld volgt de ingevoerde gegevens. Sla op om ze toe te passen.", `<div class="panel-body"><div id="reportHeaderPreview" class="report-header-preview"></div></div>`) +
          panel(
            "Bedrijfslogo",
            "Je eigen logo verschijnt in de planning en op afdrukken.",
            `<div class="panel-body logo-settings"><div class="logo-preview">${s.logoFileId ? `<img src="/api/files?id=${encodeURIComponent(s.logoFileId)}&preview=1" alt="Logo van ${esc(c.name)}" width="180" height="88">` : `<span class="company-logo">${esc(c.name.split(/\s+/).slice(0,2).map(x=>x[0]).join("").toUpperCase())}</span>`}</div><div><div class="actions">${button("Logo toevoegen", "upload-logo", true)}${s.logoFileId ? button("Logo verwijderen", "remove-logo", true) : ""}</div><p class="muted">PNG, JPG of WebP, maximaal 2 MB. Het originele bestand blijft in je bedrijfsbestanden.</p><input id="logoInput" type="file" accept="image/png,image/jpeg,image/webp" hidden></div></div>`,
          ) +
          panel(
            "Gegevens meenemen",
            "Download de gegevens van dit bedrijf voor eigen archivering.",
            `<div class="panel-body"><a class="button secondary" href="/api/company?action=export&amp;companyId=${encodeURIComponent(c.id)}">Bedrijfsgegevens exporteren</a></div>`,
          ),
        bind: () => {
          const reportPreview=()=>{const v=Object.fromEntries(new FormData($("#settingsForm")));const node=$("#reportHeaderPreview");node.style.borderColor=/^#[0-9a-f]{6}$/i.test(v.accentColor)?v.accentColor:'#176be8';node.innerHTML=`<div class="report-brand">${s.logoFileId?`<img src="/api/files?id=${encodeURIComponent(s.logoFileId)}&preview=1" alt="Bedrijfslogo">`:''}<div><strong>${esc(v.displayName||v.name)}</strong><span>${esc([v.address,v.postalCode,v.city].filter(Boolean).join(' · '))}</span><span>${esc([v.phone,v.contactEmail,v.website].filter(Boolean).join(' · '))}</span></div></div><div class="report-caption"><strong>Projectplanning</strong><span>${esc(new Date().toLocaleDateString(v.locale||'nl-NL'))}</span></div>`;};
          $("#settingsForm").addEventListener('input',reportPreview);reportPreview();
          bindAction("upload-logo", () => $("#logoInput").click());
          bindAction("remove-logo", async () => {
            await api("/api/company", {method:"PATCH", body:{settings:{logoFileId:""}}});
            await refreshSession(); await render(); toast("Bedrijfslogo verwijderd.");
          });
          $("#logoInput").addEventListener("change", async event => {
            const file = event.target.files?.[0];
            if (!file) return;
            try {
              if (!/^image\/(png|jpeg|webp)$/.test(file.type) || file.size > 2 * 1024 * 1024) throw new Error("Kies een PNG, JPG of WebP van maximaal 2 MB.");
              toast("Logo wordt opgeslagen…");
              const result = await api(`/api/files?name=${encodeURIComponent(file.name)}`, {method:"POST",body:file,headers:{"Content-Type":file.type}});
              await api("/api/company", {method:"PATCH",body:{settings:{logoFileId:result.file.id}}});
              await refreshSession(); await render(); toast("Bedrijfslogo opgeslagen.");
            } catch (error) { toast(error.message); }
          });
          $("#settingsForm").addEventListener("submit", async (event) => {
            event.preventDefault();
            const btn = event.currentTarget.querySelector("button");
            btn.disabled = true;
            try {
              const { name, contactEmail, ...settings } = Object.fromEntries(
                new FormData(event.currentTarget),
              );
              await api("/api/company", {
                method: "PATCH",
                body: { name, contactEmail, settings },
              });
              await refreshSession();
              toast("Bedrijfsgegevens opgeslagen.");
            } catch (error) {
              toast(error.message);
            } finally {
              btn.disabled = false;
            }
          });
        },
      };
    },
    async gebruikers() {
      const [usersData, invites] = await Promise.all([
        api("/api/users"),
        api("/api/invitations"),
      ]);
      const users = usersData.users || [];
      const rows = users
        .map(
          (u, i) =>
            `<tr data-user-search="${esc([u.email,u.displayName,u.display_name].join(" ").toLowerCase())}" data-role="${esc(u.role)}" data-active="${u.active ? "1" : "0"}"><td><strong>${esc(u.displayName || u.display_name || u.email)}</strong><small>${esc(u.email)}</small></td><td>${esc(labels[u.role] || u.role)}</td><td>${status(u.active ? "active" : "paused")}</td><td>${esc(u.departmentIds?.join(", ") || "Alle / niet van toepassing")}</td><td>${u.lastSeenAt ? date(u.lastSeenAt) : "Nog niet vastgelegd"}</td><td>${button("Aanpassen", "edit-user", true, `data-index="${i}"`)}</td></tr>`,
        )
        .join("");
      const inviteRows = (invites.invitations || [])
        .map(
          (i) =>
            `<tr><td><strong>${esc(i.displayName || i.email)}</strong><small>${esc(i.email)}</small></td><td>${esc(labels[i.role] || i.role)}</td><td>${status(i.status)}<small>${esc(labels[i.deliveryStatus] || i.deliveryStatus || "")}</small></td><td>${date(i.expiresAt)}</td><td>${i.status === "pending" ? `${button("Opnieuw uitnodigen", "resend-invite", true, `data-id="${esc(i.id)}"`)} ${button("Intrekken", "revoke-invite", true, `data-id="${esc(i.id)}"`)}` : ""}</td></tr>`,
        )
        .join("");
      return {
        html:
          heading(
            "Gebruikers en uitnodigingen",
            "Geef iedere medewerker de toegang die bij het werk past.",
            button("Medewerker uitnodigen", "invite-user"),
          ) +
          (!invites.emailConfigured
            ? '<div class="banner warning">Uitnodigingen zijn beschikbaar via een persoonlijke link. Automatische e-mailverzending wordt actief zodra de verzendinstellingen zijn gekoppeld.</div>'
            : "") +
          panel(
            "Gebruikers",
            `${users.filter((u) => u.active).length} actief${company.seatLimit ? ` · limiet ${company.seatLimit}` : ""}`,
            `<div class="filter-bar">${field("userSearch","Zoek naam of e-mailadres","","search")}${select("userRole","Rol","",[["","Alle rollen"],...roles])}${select("userStatus","Status","",[["","Alle statussen"],["1","Actief"],["0","Gepauzeerd"]])}</div><div class="table-wrap"><table id="companyUsersTable"><thead><tr><th>Medewerker</th><th>Rol</th><th>Status</th><th>Afdelingen</th><th>Laatste activiteit</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>`,
          ) +
          panel(
            "Uitnodigingen",
            "Iedere uitnodiging is persoonlijk en tijdelijk geldig.",
            inviteRows
              ? `<div class="table-wrap"><table><thead><tr><th>Medewerker</th><th>Rol</th><th>Status</th><th>Geldig tot</th><th></th></tr></thead><tbody>${inviteRows}</tbody></table></div>`
              : empty(
                  "Nog geen uitnodigingen",
                  "Nodig een medewerker uit om samen te plannen.",
                ),
          ),
        bind: () => {
          const filterUsers=()=>{const q=$("#field-userSearch").value.trim().toLowerCase(),r=$("#field-userRole").value,a=$("#field-userStatus").value;document.querySelectorAll('#companyUsersTable tbody tr').forEach(row=>row.hidden=Boolean(q&&!row.dataset.userSearch.includes(q)||r&&row.dataset.role!==r||a&&row.dataset.active!==a));};
          ['userSearch','userRole','userStatus'].forEach(id=>$('#field-'+id).addEventListener('input',filterUsers));
          bindAction("invite-user", () => memberDialog());
          bindAction("edit-user", (_, node) =>
            memberDialog(users[Number(node.dataset.index)]),
          );
          bindAction("resend-invite", async (_, node) => {
            const r = await api("/api/invitations", {
              method: "POST",
              body: { action: "resend", id: node.dataset.id },
            });
            await render();
            showInvite(r);
          });
          bindAction("revoke-invite", async (_, node) => {
            if (!confirm("Deze uitnodiging intrekken?")) return;
            await api("/api/invitations", {
              method: "POST",
              body: { action: "revoke", id: node.dataset.id },
            });
            await render();
            toast("Uitnodiging ingetrokken.");
          });
        },
      };
    },
    async bestanden() {
      if (window.CWSDocuments) return window.CWSDocuments.view(extensionContext());
      const result = await api("/api/files");
      const files = result.files || [];
      return {
        html:
          heading(
            "Bestanden",
            "Documenten van deze bedrijfsomgeving, beveiligd opgeslagen.",
            company.role !== "viewer"
              ? button("Bestand toevoegen", "upload-file")
              : "",
          ) +
          panel(
            "Bedrijfsdocumenten",
            "Alleen gebruikers van dit bedrijf hebben toegang.",
            files.length
              ? `<div class="table-wrap"><table><thead><tr><th>Bestand</th><th>Grootte</th><th>Toegevoegd</th><th></th></tr></thead><tbody>${files.map((f) => `<tr><td><strong>${esc(f.name || f.fileName || f.file_name)}</strong><small>${esc(f.contentType || f.content_type || "")}</small></td><td>${(Number(f.size || f.sizeBytes || f.size_bytes || 0) / 1024).toLocaleString("nl-NL", { maximumFractionDigits: 0 })} kB</td><td>${date(f.createdAt || f.created_at)}</td><td><a class="button secondary small" href="/api/files?id=${encodeURIComponent(f.id)}">Downloaden</a> ${company.role === "admin" ? button("Verwijderen", "delete-file", true, `data-id="${esc(f.id)}"`) : ""}</td></tr>`).join("")}</tbody></table></div>`
              : empty(
                  "Je documenten op één plek",
                  "Voeg projectdocumenten of bedrijfsbestanden toe.",
                ),
          ) +
          `<input id="fileInput" type="file" hidden>`,
        bind: () => {
          bindAction("upload-file", () => $("#fileInput").click());
          $("#fileInput").addEventListener("change", async (event) => {
            const file = event.target.files?.[0];
            if (!file) return;
            try {
              toast("Bestand wordt opgeslagen…");
              await api(`/api/files?name=${encodeURIComponent(file.name)}`, {
                method: "POST",
                body: file,
                headers: {
                  "Content-Type": file.type || "application/octet-stream",
                },
              });
              await render();
              toast("Bestand opgeslagen.");
            } catch (error) {
              toast(error.message);
            }
          });
          bindAction("delete-file", async (_, node) => {
            if (!confirm("Dit bestand definitief verwijderen?")) return;
            await api(`/api/files?id=${encodeURIComponent(node.dataset.id)}`, {
              method: "DELETE",
            });
            await render();
            toast("Bestand verwijderd.");
          });
        },
      };
    },
    async abonnement() {
      const orderId = new URLSearchParams(location.search).get("orderId");
      let paymentResult = null;
      let paymentNotice = "";
      if (orderId) {
        try {
          paymentResult = await api(`/api/billing/status?orderId=${encodeURIComponent(orderId)}`);
        } catch (error) {
          if (error.code !== "ORDER_NOT_FOUND") throw error;
          const clean = new URL(location.href); clean.searchParams.delete("orderId");
          history.replaceState({}, "", clean);
          paymentNotice = "Deze betaalverwijzing is niet beschikbaar voor het gekozen bedrijf. Hieronder staan het abonnement en de facturen van je huidige bedrijfsomgeving.";
        }
        // Reconciliation can activate the company while this page is loading.
        // Refresh the account header and navigation from the resulting state.
        await refreshSession();
      }
      const [overview, catalog, profile] = await Promise.all([
        api("/api/billing/overview"),
        api("/api/billing/catalog"),
        api("/api/billing/profile"),
      ]);
      const billing = profile.billing || {};
      const order = paymentResult?.order || null;
      const subscription = overview.paymentAgreement?.type === "oneoff" ? null : overview.subscription;
      const plans = (catalog.plans || []).filter(plan => Number.isSafeInteger(plan.amountCents) && plan.amountCents > 0);
      const currentPlanKey = overview.planKey || company.planKey;
      const currentPlanName = overview.paymentAgreement?.planName || subscription?.plan?.name || subscription?.planName || subscription?.plan_name
        || plans.find(plan => plan.id === currentPlanKey)?.name || labels[currentPlanKey] || currentPlanKey || "Nog niet gekozen";
      const invoices = overview.invoices || [];
      const orders = overview.orders || [];
      return {
        html:
          heading(
            "Abonnement en facturen",
            "Bekijk je pakket, betalingen en facturen.",
            button("Vernieuwen", "refresh-billing", true) + button("Betaalgegevens controleren", "reconcile-billing", true),
          ) +
          (paymentNotice ? `<div class="banner" role="status">${esc(paymentNotice)}</div>` : "") +
          (order ? `<div class="banner ${order.mode === "live" && order.fulfillmentStatus === "fulfilled" ? "success" : ""}"><strong>${order.mode === "test" ? "TEST · " : ""}Betaalstatus: ${esc(labels[order.status] || order.status)}</strong><p>${esc(fulfillmentText(order))}</p>${paymentResult.refreshError ? `<p class="form-error">De providercontrole kon niet worden afgerond: ${esc(paymentResult.refreshError.message || paymentResult.refreshError.code || "Controle tijdelijk niet beschikbaar")}. Vernieuw de status later.</p>` : ""}<div class="actions"><a class="button secondary" href="${esc(paymentStatusHref(order.id))}">Betaalstatus bekijken</a>${order.mode === "live" && order.status === "paid" && ["fulfilled","subscription_pending"].includes(order.fulfillmentStatus) && hasPlanningAccess(company) ? '<a class="button" href="/app/">Open mijn planning</a>' : ''}</div></div>` : "") +
          (!catalog.checkoutAvailable ? '<div class="banner warning"><strong>Abonnement aanvragen</strong><p>Online afrekenen wordt beschikbaar zodra de tarieven en betaalinstellingen zijn vastgesteld. Je bedrijfsomgeving blijft bewaard.</p></div>' : "") +
          panel(
            "Je abonnement",
            overview.mode === "test"
              ? "Testomgeving · er worden geen live betalingen verwerkt."
              : "Abonnement voor deze bedrijfsomgeving",
            `<div class="panel-body"><dl class="definition"><dt>Pakket</dt><dd>${esc(currentPlanName)}</dd><dt>Status</dt><dd>${status(subscription?.status || overview.billingStatus || company.billingStatus || company.status)}</dd><dt>Toegang tot</dt><dd>${date(overview.accessUntil || subscription?.accessUntil || subscription?.currentPeriodEnd || subscription?.current_period_end || company.accessUntil)}</dd></dl>${subscription && !["canceled", "cancelled"].includes(subscription.status) ? button("Abonnement opzeggen", "cancel-subscription", true) : ""}</div>`,
          ) +
          paymentAgreementPanel(overview.paymentAgreement) +
          (plans.length
            ? `<h2 class="company-list-heading">Beschikbare pakketten</h2><div class="grid two">${plans.map((p) => `<article class="plan-card"><h3>${esc(p.name)}</h3><div class="plan-price">${euro(p.amountCents)} <small>excl. btw / ${p.interval === "year" ? "jaar" : "maand"}</small></div><p>${esc(p.seatLimit || "—")} accounts per bedrijfsomgeving · ${p.paymentType === "oneoff" ? "Eenmalig vooruitbetalen" : p.interval === "year" ? "Automatische jaarlijkse verlenging" : "Automatische maandelijkse verlenging"}</p>${catalog.checkoutAvailable && p.enabled && Number.isSafeInteger(p.amountCents) && p.amountCents > 0 ? `<a class="button" href="${esc(checkoutHref(company.id,p.id))}">Pakket kiezen</a>` : `<p class="muted">Momenteel niet beschikbaar om af te sluiten.</p>`}</article>`).join("")}</div>`
            : "") +
          panel("Factuurgegevens", "Deze gegevens gelden voor toekomstige betalingen. Uitgegeven facturen en bestaande bestellingen blijven behouden.", `<form id="billingProfileForm" class="panel-body"><div class="form-grid">${field("billingName","Factuurnaam",billing.name||company.name,"text","required maxlength=140")}${field("billingEmail","Factuur-e-mail",billing.email||company.contactEmail,"email","required")}${field("billingAddress","Adres",billing.addressLine||"","text","required")}${field("billingPostalCode","Postcode",billing.postalCode||"","text","required")}${field("billingCity","Plaats",billing.city||"","text","required")}${select("billingCountry","Land",billing.country||"NL",[["NL","Nederland"],["BE","België"],["DE","Duitsland"],["FR","Frankrijk"]])}${field("billingVatId","Btw-nummer",billing.vatId||"")}${field("billingRegistrationId","KvK- of ondernemingsnummer",billing.registrationId||"")}</div><div class="form-footer"><button class="button" type="submit">Factuurgegevens opslaan</button></div></form>`) +
          panel("Facturen", "Download de facturen van dit bedrijf.", invoiceTable(invoices)) +
          panel("Betalingen", "De status wordt bij de betaalprovider gecontroleerd.", orderTable(orders)),
        bind: () => {
          $('#billingProfileForm').addEventListener('submit',async e=>{e.preventDefault();const b=e.currentTarget.querySelector('button');b.disabled=true;const v=Object.fromEntries(new FormData(e.currentTarget));try{await api('/api/billing/profile',{method:'PUT',body:{billing:{name:v.billingName,email:v.billingEmail,addressLine:v.billingAddress,postalCode:v.billingPostalCode,city:v.billingCity,country:v.billingCountry,vatId:v.billingVatId,registrationId:v.billingRegistrationId}}});toast('Factuurgegevens opgeslagen voor toekomstige betalingen.');}catch(error){toast(error.message);}finally{b.disabled=false;}});
          bindAction("refresh-billing", render);
          bindAction("reconcile-billing", () => reconcileBilling());
          bindAction("cancel-subscription", async () => {
            if (
              !confirm(
                "Het abonnement opzeggen? De toegang blijft behouden tot het einde van de betaalde periode.",
              )
            )
              return;
            await api("/api/billing/subscription", {
              method: "POST",
              body: { action: "cancel", confirm: "CANCEL_SUBSCRIPTION" },
            });
            await render();
            toast("Opzegging verwerkt.");
          });
        },
      };
    },
    async platform() {
      if (window.CWSAdmin) return window.CWSAdmin.platform(extensionContext());
      const result = await api("/api/platform");
      return {
        html:
          heading(
            "Platformbeheer",
            "Beheer de bedrijven die CWS Planning gebruiken.",
            button("Bedrijf toevoegen", "platform-create"),
          ) +
          `<div class="stats">${[
            ["Bedrijven", result.summary.total],
            ["Actief", result.summary.active],
            ["In afwachting", result.summary.pending],
            ["Gepauzeerd", result.summary.paused],
          ]
            .map(
              ([label, count]) =>
                `<div class="stat"><span>${label}</span><strong>${count}</strong></div>`,
            )
            .join("")}</div>` +
          panel(
            "Alle bedrijven",
            "Toegang, gebruikers en pakket per organisatie.",
            `<div class="table-wrap"><table><thead><tr><th>Bedrijf</th><th>Status</th><th>Gebruikers</th><th>Pakket</th><th></th></tr></thead><tbody>${result.companies.map((c, i) => `<tr><td><strong>${esc(c.name)}</strong><small>${esc(c.contactEmail)}</small></td><td>${status(c.status)}</td><td>${c.activeUsers}${c.seatLimit ? ` / ${c.seatLimit}` : ""}<small>${c.pendingInvites} uitnodigingen</small></td><td>${esc(c.planKey || "—")}</td><td>${button("Beheren", "platform-edit", true, `data-index="${i}"`)}</td></tr>`).join("")}</tbody></table></div>`,
          ),
        bind: () => {
          bindAction("platform-create", () => newCompany(true));
          bindAction("platform-edit", (_, node) =>
            platformCompanyDialog(result.companies[Number(node.dataset.index)]),
          );
        },
      };
    },
    async betalingen() {
      const selectedId = new URLSearchParams(location.search).get("companyId") || "";
      const [companiesData, result] = await Promise.all([api("/api/platform"), api("/api/billing/admin" + (selectedId ? `?companyId=${encodeURIComponent(selectedId)}` : ""))]);
      const selected = companiesData.companies.find(c => c.id === selectedId);
      const subscriptions = selectedId ? (result.subscription ? [{...result.subscription,companyId:selectedId,companyName:selected?.name,mode:result.mode}] : []) : result.subscriptions || [];
      return {html:heading("Betaalbeheer", "Bekijk abonnementen, controleer betalingen en download facturen per bedrijf.") +
        panel("Bedrijfsomgeving", "Dit overzicht verandert je geselecteerde planningsbedrijf niet.", `<div class="panel-body">${select("billingCompany", "Bedrijf", selectedId, [["", "Alle bedrijven"], ...companiesData.companies.map(c => [c.id,c.name])])}${selectedId ? `<div class="actions" style="margin-top:16px">${button("Betaalgegevens controleren", "admin-reconcile", true)}</div>` : ""}</div>`) +
        panel("Abonnementen", selected?.name || "De laatst gewijzigde abonnementen", subscriptions.length ? `<div class="table-wrap"><table><thead><tr><th>Bedrijf / pakket</th><th>Status</th><th>Toegang tot</th><th>Volgende betaling</th><th></th></tr></thead><tbody>${subscriptions.map(s=>`<tr><td><strong>${esc(s.companyName)}</strong><small>${esc(s.plan?.name)}${s.mode === "test" ? " · TEST" : ""}</small></td><td>${status(s.status)}</td><td>${date(s.accessUntil)}</td><td>${date(s.nextPaymentDate)}</td><td>${selectedId && s.status !== "canceled" ? button("Opzeggen", "admin-cancel", true) : `<a class="inline-link" href="?tab=betalingen&amp;companyId=${encodeURIComponent(s.companyId)}">Bekijken</a>`}</td></tr>`).join("")}</tbody></table></div>` : empty("Nog geen abonnementen", "Abonnementen verschijnen zodra de betaling en de inrichting zijn verwerkt.")) +
        (selectedId ? panel("Facturen", "Facturen van " + (selected?.name || "dit bedrijf"), invoiceTable(result.invoices || [])) : "") +
        panel("Betalingen", selectedId ? "Betaalgeschiedenis van dit bedrijf" : `De ${result.limit || 200} meest recente betalingen`, orderTable(result.orders || [], !selectedId, true)),
        bind:()=>{
          $("#field-billingCompany").addEventListener("change", event=>{const url=new URL(location.href);if(event.target.value)url.searchParams.set("companyId",event.target.value);else url.searchParams.delete("companyId");history.pushState({},"",url);render();});
          bindAction("admin-reconcile",()=>reconcileBilling(selectedId));
          bindAction("admin-cancel",async()=>{if(!confirm(`Het abonnement van ${selected?.name || "dit bedrijf"} opzeggen? De betaalde toegangstermijn blijft behouden.`))return;await api("/api/billing/admin",{method:"POST",body:{companyId:selectedId,action:"cancel",confirm:"CANCEL_SUBSCRIPTION"}});await render();toast("Opzegging verwerkt.");});
        }};
    },
    async aanvragen() {
      const result = await api("/api/enquiries");
      const rows = result.enquiries || [];
      return {
        html:
          heading(
            "Aanvragen",
            "Contact- en demonstratieaanvragen vanaf de website.",
          ) +
          panel(
            "Binnengekomen aanvragen",
            `${rows.length} aanvragen`,
            rows.length
              ? `<div class="table-wrap"><table><thead><tr><th>Naam / bedrijf</th><th>Onderwerp</th><th>Ontvangen</th><th>Status</th><th></th></tr></thead><tbody>${rows.map((r, i) => `<tr><td><strong>${esc(r.name)}</strong><small>${esc(r.company)} · ${esc(r.email)}</small></td><td>${esc(r.interest || "Contact")}</td><td>${date(r.createdAt)}</td><td>${status(r.status)}</td><td>${button("Bekijken", "view-enquiry", true, `data-index="${i}"`)}</td></tr>`).join("")}</tbody></table></div>`
              : empty(
                  "Nog geen aanvragen",
                  "Aanvragen via het contactformulier verschijnen hier.",
                ),
          ),
        bind: () =>
          bindAction("view-enquiry", (_, node) => {
            const item = rows[Number(node.dataset.index)];
            dialog(
              "Aanvraag van " + item.name,
              `<p>${esc(item.company)} · <a href="mailto:${esc(item.email)}">${esc(item.email)}</a></p><p class="preformatted">${esc(item.message)}</p>${select(
                "status",
                "Afhandeling",
                item.status,
                [
                  ["new", "Nieuw"],
                  ["contacted", "In behandeling"],
                  ["closed", "Afgerond"],
                ],
              )}`,
              async (value) => {
                await api("/api/enquiries", {
                  method: "PATCH",
                  body: { id: item.id, status: value.status },
                });
                await render();
                toast("Aanvraag bijgewerkt.");
              },
            );
          }),
      };
    },
    async betaalinstellingen() {
      const data = await api("/api/billing/settings");
      const config = data.config || data.settings || data;
      const seller = config.seller || {};
      const plans = config.plans || [];
      return {
        html:
          heading(
            "Betaalinstellingen",
            "Stel de verkoopgegevens en tarieven vast voordat online afrekenen beschikbaar wordt.",
          ) +
          `<div class="banner"><strong>${esc(data.runtime?.mode === "live" ? "Live betaalomgeving" : "Betaalomgeving")}</strong><p>${data.runtime?.ready || data.checkoutAvailable ? "De betaalverbinding is geconfigureerd." : "Controleer de accountkoppeling, verkoopgegevens en goedgekeurde tarieven voor activering."}</p></div>` +
          panel(
            "Verkoper en factuurgegevens",
            "Deze gegevens verschijnen in de betaalroute en op facturen.",
            `<form id="billingSettingsForm" class="panel-body"><div class="form-grid">${field("legalName", "Bedrijfsnaam verkoper", seller.legalName, "text", "required")}${field("email", "Contactadres verkoper", seller.email, "email", "required")}${field("addressLine", "Adres", seller.addressLine, "text", "required")}${field("postalCode", "Postcode", seller.postalCode, "text", "required")}${field("city", "Plaats", seller.city, "text", "required")}${select(
              "country",
              "Land",
              seller.country || "NL",
              [
                ["NL", "Nederland"],
                ["BE", "België"],
                ["DE", "Duitsland"],
                ["FR", "Frankrijk"],
              ],
            )}${field("registrationId", "Registratienummer", seller.registrationId)}${field("vatId", "Btw-nummer", seller.vatId)}${field("taxPercent", "Btw-percentage", Number(config.taxRateBps ?? 2100) / 100, "number", 'min="0" max="100" step="0.01" required')}${field("termsVersion", "Versie verkoopvoorwaarden", config.termsVersion || "", "text", "required")}</div><h3>Abonnementen</h3><p class="muted">Bedragen zijn exclusief btw. Alleen ingeschakelde pakketten worden aangeboden.</p><div id="planEditors" class="grid">${(plans.length
              ? plans
              : [
                  {
                    id: "maand",
                    name: "CWS Planning maandelijks",
                    interval: "month",
                    paymentType: "recurring",
                    amountCents: null,
                    seatLimit: 5,
                    moduleIds: ["*"],
                    enabled: false,
                  },
                  {
                    id: "jaar",
                    name: "CWS Planning jaarlijks",
                    interval: "year",
                    paymentType: "recurring",
                    amountCents: null,
                    seatLimit: 5,
                    moduleIds: ["*"],
                    enabled: false,
                  },
                ]
            )
              .map(
                (p, i) =>
                  `<section class="plan-card" data-plan="${i}" data-plan-id="${esc(p.id)}"><div class="form-grid">${field(`planName${i}`, "Pakketnaam", p.name, "text", "required")}${field(`planAmount${i}`, "Bedrag excl. btw (€)", p.amountCents == null ? "" : (p.amountCents / 100).toFixed(2), "number", 'min="0.01" step="0.01"')}${select(
                    `planInterval${i}`,
                    "Periode",
                    p.interval,
                    [
                      ["month", "Maand"],
                      ["year", "Jaar"],
                    ],
                  )}${select(`planType${i}`, "Betaalwijze", p.paymentType, [
                    ["recurring", "Automatisch terugkerend"],
                    ["oneoff", "Eenmalig vooruit"],
                  ])}${field(`planSeats${i}`, "Aantal accounts per bedrijf", p.seatLimit || 5, "number", 'min="1" max="100000" required')}</div><label class="check"><input type="checkbox" name="planEnabled${i}"${p.enabled ? " checked" : ""}> Dit pakket aanbieden</label></section>`,
              )
              .join(
                "",
              )}</div><div class="grid" style="margin-top:24px"><label class="check"><input type="checkbox" name="approved"${config.approved ? " checked" : ""}> Ik bevestig dat deze verkoopgegevens en tarieven definitief zijn.</label><label class="check"><input type="checkbox" name="enabled"${config.enabled ? " checked" : ""}> Online afrekenen inschakelen zodra de betaalverbinding gereed is.</label></div><div class="form-footer"><button type="submit" class="button">Betaalinstellingen opslaan</button></div></form>`,
          ),
        bind: () => {
          for (const card of document.querySelectorAll("[data-plan]")) {
            const index = card.dataset.plan;
            const interval = card.querySelector(`[name="planInterval${index}"]`);
            const type = card.querySelector(`[name="planType${index}"]`);
            const syncPeriod = () => {
              type.querySelector('option[value="recurring"]').textContent = interval.value === "year" ? "Automatisch jaarlijks" : "Automatisch maandelijks";
            };
            interval.addEventListener("change", syncPeriod); syncPeriod();
          }
          $("#billingSettingsForm").addEventListener(
            "submit",
            async (event) => {
              event.preventDefault();
              const form = event.currentTarget,
                btn = form.querySelector('button[type="submit"]');
              btn.disabled = true;
              try {
                const values = Object.fromEntries(new FormData(form));
                const newPlans = [...form.querySelectorAll("[data-plan]")].map(
                  (node) => {
                    const i = node.dataset.plan;
                    return {
                      id: node.dataset.planId,
                      name: values[`planName${i}`],
                      amountCents: values[`planAmount${i}`]
                        ? Math.round(Number(values[`planAmount${i}`]) * 100)
                        : null,
                      interval: values[`planInterval${i}`],
                      paymentType: values[`planType${i}`],
                      seatLimit: Number(values[`planSeats${i}`]),
                      moduleIds: plans[Number(i)]?.moduleIds || ["*"],
                      enabled: values[`planEnabled${i}`] === "on",
                    };
                  },
                );
                await api("/api/billing/settings", {
                  method: "PUT",
                  body: {
                    enabled: values.enabled === "on",
                    approved: values.approved === "on",
                    currency: "EUR",
                    taxRateBps: Math.round(Number(values.taxPercent) * 100),
                    termsVersion: values.termsVersion,
                    seller: Object.fromEntries(
                      [
                        "legalName",
                        "email",
                        "addressLine",
                        "postalCode",
                        "city",
                        "country",
                        "registrationId",
                        "vatId",
                      ].map((k) => [k, values[k]]),
                    ),
                    plans: newPlans,
                  },
                });
                toast("Betaalinstellingen opgeslagen.");
                await render();
              } catch (error) {
                toast(error.message);
              } finally {
                btn.disabled = false;
              }
            },
          );
        },
      };
    },
  };

  async function memberDialog(user = null) {
    const existing = Boolean(user);
    const state = await api("/api/state");
    let model = {};
    try {
      model = state.stateJson ? JSON.parse(state.stateJson) : state.state || {};
    } catch {}
    const departments = model.settings?.tables?.departments || [];
    const deptOptions = departments
      .filter((d) => d.active !== false && !d.deleted)
      .map((d) => ({ id: String(d.id || d.name), name: d.name || d.id }));
    const fields = `<div class="form-grid">${field("displayName", "Naam", user?.displayName || user?.display_name || "", "text", "required maxlength=100")}${field("email", "E-mailadres", user?.email || "", "email", `required ${existing ? "readonly" : ""}`)}${select("role", "Rol", user?.role || "planner", roles)}${
      existing
        ? select("active", "Toegang", user.active ? "1" : "0", [
            ["1", "Actief"],
            ["0", "Gepauzeerd"],
          ])
        : ""
    }<p id="roleExplanation" class="role-explanation field wide"></p>${!existing ? `<div class="field wide"><label for="field-personalMessage">Persoonlijk bericht bij de uitnodiging</label><textarea id="field-personalMessage" name="personalMessage" maxlength="2000"></textarea></div>` : ""}<div class="field wide"><label>Afdelingen voor een afdelingsplanner</label><div class="modules-grid">${deptOptions.map((d) => `<label class="check"><input type="checkbox" name="departmentIds" value="${esc(d.id)}"${user?.departmentIds?.includes(d.id) ? " checked" : ""}>${esc(d.name)}</label>`).join("") || '<span class="muted">Maak eerst afdelingen aan onder Instellingen in de planning.</span>'}</div></div></div>`;
    dialog(
      existing ? "Gebruiker aanpassen" : "Medewerker uitnodigen",
      fields,
      async (values, form) => {
        const payload = {
          email: values.email,
          displayName: values.displayName,
          role: values.role,
          personalMessage: values.personalMessage || "",
          departmentIds:
            values.role === "afdelingsplanner"
              ? new FormData(form).getAll("departmentIds")
              : [],
        };
        if (existing) {
          await api("/api/users", {
            method: "PUT",
            body: { ...payload, active: values.active === "1" },
          });
          await render();
          toast("Gebruiker bijgewerkt.");
        } else {
          const response = await api("/api/invitations", {
            method: "POST",
            body: { action: "create", ...payload },
          });
          await render();
          setTimeout(() => showInvite(response), 0);
        }
      },
      existing ? "Opslaan" : "Uitnodiging maken",
    );
    const roleHelp={admin:'Beheert dit bedrijf, gebruikers, documenten en de volledige beschikbare planning. Heeft geen platformbeheerrechten.',planner:'Wijzigt projecten en planning binnen het beschikbare pakket. Beheert geen gebruikers of betaalinstellingen.',afdelingsplanner:'Plant alleen voor de hieronder toegewezen actieve afdelingen. Kies minimaal één afdeling.',viewer:'Leest de beschikbare planning en documenten. Wijzigingen worden door de server geweigerd.'};
    const showRole=()=>{$('#roleExplanation').textContent=roleHelp[$('#field-role').value]||'';};$('#field-role').addEventListener('change',showRole);showRole();
  }
  function showInvite(result) {
    if (result.emailSent) {
      toast("Uitnodiging verzonden.");
      return;
    }
    dialog(
      "Persoonlijke uitnodigingslink",
      `<p>De uitnodiging is aangemaakt. Deel deze link met de bedoelde medewerker.</p>${field("inviteUrl", "Uitnodigingslink", result.inviteUrl || "", "text", "readonly")}<p class="muted">Alleen het uitgenodigde e-mailadres kan deze uitnodiging accepteren.</p>`,
      async (values) => {
        await navigator.clipboard.writeText(values.inviteUrl);
        toast("Uitnodigingslink gekopieerd.");
      },
      "Link kopiëren",
    );
  }
  function platformCompanyDialog(c) {
    const selected = c.moduleIds || ["*"];
    dialog(
      c.name,
      `<div class="form-grid">${field("name", "Bedrijfsnaam", c.name, "text", "required")}${field("contactEmail", "Contactadres", c.contactEmail, "email", "required")}${select(
        "status",
        "Bedrijfsstatus",
        c.status,
        [
          ["active", "Actief"],
          ["pending", "In afwachting"],
          ["paused", "Gepauzeerd"],
          ["archived", "Gearchiveerd"],
        ],
      )}${field("seatLimit", "Gebruikerslimiet", c.seatLimit || "", "number", 'min="1" max="100000"')}${field("planKey", "Pakketcode", c.planKey || "custom", "text", "required")}${field("fileQuotaMB", "Documentopslag (MB)", Math.round(c.fileQuotaBytes / 1048576), "number", 'min="0" max="10240"')}${select("trialEnabled", "Afzonderlijke proefperiode", c.trial?.enabled ? "1" : "0", [["0","Niet ingesteld"],["1","Ingeschakeld"]])}${field("trialStart", "Begin proefperiode (UTC)", c.trial?.startsAt?.slice(0,16) || "", "datetime-local")}${field("trialEnd", "Einde proefperiode (UTC)", c.trial?.endsAt?.slice(0,16) || "", "datetime-local")}</div><p class="muted">Een proefperiode heeft eigen begin- en einddatums. Deze instelling registreert geen betaling en wijzigt geen vastgelegde facturen.</p><h3>Beschikbare modules</h3><div class="modules-grid">${modules.map(([id, name]) => `<label class="check"><input type="checkbox" name="moduleIds" value="${id}"${selected.includes("*") || selected.includes(id) ? " checked" : ""}>${esc(name)}</label>`).join("")}</div>`,
      async (values, form) => {
        await api("/api/platform", {
          method: "PATCH",
          body: {
            companyId: c.id,
            name: values.name,
            contactEmail: values.contactEmail,
            status: values.status,
            seatLimit: values.seatLimit ? Number(values.seatLimit) : null,
            planKey: values.planKey,
            fileQuotaBytes: Number(values.fileQuotaMB) * 1048576,
            trial: { enabled: values.trialEnabled === "1", startsAt: values.trialStart ? values.trialStart+":00.000Z" : null, endsAt: values.trialEnd ? values.trialEnd+":00.000Z" : null },
            moduleIds: new FormData(form).getAll("moduleIds"),
          },
        });
        await refreshSession();
        await render();
        toast("Bedrijf bijgewerkt.");
      },
    );
  }
  async function invitationView() {
    const token = new URLSearchParams(location.search).get("token");
    const result = await api(
      `/api/invitations?token=${encodeURIComponent(token || "")}`,
    );
    const invite = result.invitation || {};
    $("#portalMain").innerHTML =
      heading(
        "Je bent uitgenodigd",
        `Werk samen met ${result.companyName || "je bedrijf"} in CWS Planning.`,
      ) +
      panel(
        "Uitnodiging accepteren",
        "Je identiteit wordt gecontroleerd via je inlogaccount.",
        `<div class="panel-body onboarding">${invite.personalMessage ? `<blockquote class="preformatted">${esc(invite.personalMessage)}</blockquote>` : ""}<dl class="definition"><dt>Bedrijf</dt><dd>${esc(result.companyName)}</dd><dt>E-mailadres</dt><dd>${esc(invite.email)}</dd><dt>Rol</dt><dd>${esc(labels[invite.role] || invite.role)}</dd><dt>Geldig tot</dt><dd>${date(invite.expiresAt)}</dd></dl>${result.expired ? '<div class="banner warning">Deze uitnodiging is verlopen. Vraag je beheerder om een nieuwe uitnodiging.</div>' : button("Uitnodiging accepteren", "accept-invite")}</div>`,
      );
    bindAction("accept-invite", async () => {
      await api("/api/invitations", {
        method: "POST",
        body: { action: "accept", token },
      });
      location.href = "/beheer/?tab=bedrijven";
    });
  }
  async function render() {
    const sequence = ++renderSequence;
    $("#portalMain").innerHTML =
      '<div class="loading-panel" role="status">Gegevens laden…</div>';
    try {
      const view = await (views[tab] || views.overzicht)();
      if (sequence !== renderSequence) return;
      $("#portalMain").innerHTML = view.html;
      document.title = `${$("#portalMain h1")?.textContent || "Beheer"} | CWS Planning`;
      view.bind?.();
    } catch (error) {
      if (sequence !== renderSequence) return;
      $("#portalMain").innerHTML =
        heading(
          "Dit onderdeel is niet beschikbaar",
          "Controleer je toegang of probeer opnieuw.",
        ) +
        `<div class="banner warning"><p>${esc(error.message)}</p>${button("Opnieuw proberen", "retry", true)} <a class="button secondary" href="?tab=bedrijven">Bedrijven bekijken</a></div>`;
      bindAction("retry", render);
    }
  }
  (async () => {
    try {
      await refreshSession();
      if (location.pathname.startsWith("/uitnodiging")) {
        await invitationView();
        return;
      }
      await restorePurchaseIntent();
      const entry = new URL(location.href);
      if (purchasePlanId && !entry.searchParams.has("tab")) tab = "bedrijven";
      const expectedCompany = entry.searchParams.get("expectedCompany");
      const openInvite = entry.searchParams.get("invite") === "1";
      if (expectedCompany && expectedCompany !== company?.id) {
        clearCompanyNavigation();
        tab = "bedrijven";
        const destination = new URL(location.href);
        destination.searchParams.set("tab", tab);
        history.replaceState({}, "", destination);
        await render(); renderNav();
        toast("Je bedrijfskeuze is gewijzigd. Kies eerst het bedrijf waarvoor je gebruikers wilt beheren.");
        return;
      }
      if (expectedCompany || openInvite) {
        entry.searchParams.delete("expectedCompany"); entry.searchParams.delete("invite");
        history.replaceState({}, "", entry);
      }
      if (!company) tab = "bedrijven";
      // A purchase started on the website resumes at checkout after Access.
      // Do not change the selected company or guess between memberships. An
      // ambiguous account still gets the explicit company chooser below.
      if ((onboardingEntry || purchasePlanId) && !entry.searchParams.has("tab") && !session.supportSession
        && company?.role === "admin" && ["pending", "active"].includes(company.status)
        && session.companies.length === 1 && (!expectedCompany || expectedCompany === company.id)) {
        const destination = checkoutHref(company.id);
        clearPurchaseIntent();
        location.replace(destination);
        return;
      }
      if (new URLSearchParams(location.search).has("start")) {
        tab = "bedrijven";
        await render();
        if (!session.companies.length && (session.signupEnabled || session.isPlatformAdmin)) newCompany();
      } else { await render(); if (openInvite && tab === "gebruikers" && company?.role === "admin") memberDialog(); }
      renderNav();
    } catch (error) {
      $("#portalMain").innerHTML =
        heading(
          "Welkom bij CWS Planning",
          "Log in om je bedrijfsomgeving te openen.",
        ) +
        `<section class="panel">${empty("Toegang controleren", error.message, '<button class="button" type="button" onclick="location.reload()">Opnieuw inloggen</button>')}</section>`;
      $("#accountLabel").textContent = "Niet ingelogd";
    }
  })();
})();
