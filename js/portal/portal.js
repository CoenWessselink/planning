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
      : new Intl.NumberFormat("nl-NL", {
          style: "currency",
          currency: "EUR",
        }).format(Number(value) / 100);
  const date = (value) =>
    value
      ? new Date(value).toLocaleDateString("nl-NL", {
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
    manual: "Handmatig beheerd",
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
  const invoiceTable = invoices => invoices.length ? `<div class="table-wrap"><table><thead><tr><th>Factuur</th><th>Datum</th><th>Bedrag</th><th></th></tr></thead><tbody>${invoices.map(i=>`<tr><td>${esc(i.number || i.id)}${i.mode === "test" ? " · TEST" : ""}${i.kind === "credit" ? " · Credit" : ""}</td><td>${date(i.issuedAt)}</td><td>${euro(i.totalCents)}</td><td><a class="button secondary small" href="${esc(i.downloadUrl || `/api/billing/invoice?id=${encodeURIComponent(i.id)}`)}">PDF downloaden</a></td></tr>`).join("")}</tbody></table></div>` : empty("Nog geen facturen", "Na een verwerkte betaling verschijnt je factuur hier.");
  const orderTable = (orders, platform=false) => orders.length ? `<div class="table-wrap"><table><thead><tr>${platform?"<th>Bedrijf</th>":""}<th>Omschrijving</th><th>Datum</th><th>Bedrag</th><th>Status</th></tr></thead><tbody>${orders.map(o=>`<tr>${platform?`<td><a class="inline-link" href="?tab=betalingen&amp;companyId=${encodeURIComponent(o.companyId)}">${esc(o.companyName)}</a></td>`:""}<td><strong>${esc(o.planName || "Abonnement")}</strong><small>${o.mode === "test" ? "TEST · " : ""}${esc(labels[o.fulfillmentStatus] || o.fulfillmentStatus || "")}</small></td><td>${date(o.createdAt)}</td><td>${euro(o.totalCents)}${o.refundedCents ? `<small>Terugbetaald: ${euro(o.refundedCents)}</small>` : ""}${o.chargebackCents ? `<small>Teruggeboekt: ${euro(o.chargebackCents)}</small>` : ""}</td><td>${status(o.status)}</td></tr>`).join("")}</tbody></table></div>` : empty("Nog geen betalingen", "Je betaalgeschiedenis komt hier te staan.");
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

  const contextCodes = new Set(["IDENTITY_CONTEXT_CHANGED", "COMPANY_CONTEXT_CHANGED", "COMPANY_CONTEXT_REQUIRED", "COMPANY_FORBIDDEN", "USER_INACTIVE", "MEMBERSHIP_INACTIVE"]);
  function blockContext(message) {
    if (contextBlocked) return;
    contextBlocked = true;
    closeDialog();
    const overlay = document.createElement("div");
    overlay.className = "portal-context-blocked";
    overlay.setAttribute("role", "alertdialog");
    overlay.setAttribute("aria-modal", "true");
    overlay.setAttribute("aria-labelledby", "contextBlockedTitle");
    overlay.innerHTML = `<section><span class="eyebrow">CWS Planning</span><h2 id="contextBlockedTitle">Controleer je bedrijfsomgeving</h2><p>${esc(message)}</p><p>Open deze pagina opnieuw om met de juiste gebruiker en bedrijfsomgeving verder te gaan.</p><button class="button" type="button">Opnieuw openen</button></section>`;
    overlay.querySelector("button").addEventListener("click", () => location.reload());
    for (const child of document.body.children) child.inert = true;
    document.body.append(overlay);
    overlay.querySelector("button").focus();
  }
  function announceContext() {
    try { localStorage.setItem("cws.company.changed.r05", JSON.stringify({companyId:company?.id || null,email:session.user.email,at:Date.now()})); } catch {}
  }
  window.addEventListener("storage", event => {
    if (event.key !== "cws.company.changed.r05" || !session || !event.newValue) return;
    let value; try { value = JSON.parse(event.newValue); } catch { return; }
    if (value.companyId !== (company?.id || null) || value.email !== session.user.email) blockContext("In een ander tabblad is een andere bedrijfsomgeving of gebruiker geopend.");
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
      if (response.status === 401 || contextCodes.has(payload.code)) blockContext(error.message);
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
        if (response.status === 401 || contextCodes.has(error.code)) blockContext(error.error || "Je toegang is gewijzigd.");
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
    $("#dialogBody").innerHTML = html;
    $("#dialogError").hidden = true;
    $("#dialogSubmit").textContent = label;
    dialogSubmit = submit;
    $("#portalDialog").showModal();
  }
  function closeDialog() {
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
      await dialogSubmit?.(
        Object.fromEntries(new FormData(event.currentTarget)),
        event.currentTarget,
      );
      closeDialog();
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
    renderNav();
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
          ["instellingen", "Bedrijfsgegevens", "⚙"],
        );
    }
    if (session?.isPlatformAdmin)
      items.push(
        ["platform", "Platformbeheer", "▥"],
        ["betalingen", "Betaalbeheer", "◈"],
        ["aanvragen", "Aanvragen", "✉"],
        ["betaalinstellingen", "Betaalinstellingen", "◇"],
      );
    $("#portalNav").innerHTML = items
      .map(
        ([id, text, icon]) =>
          `<a class="nav-link ${tab === id ? "active" : ""}" href="?tab=${id}" data-tab="${id}"><span class="nav-icon" aria-hidden="true">${icon}</span>${text}</a>`,
      )
      .join("");
    document.querySelectorAll("[data-tab]").forEach((link) =>
      link.addEventListener("click", (event) => {
        event.preventDefault();
        navigate(link.dataset.tab);
      }),
    );
  }
  function navigate(next) {
    tab = next;
    const url = new URL(location.href);
    url.searchParams.set("tab", tab);
    url.searchParams.delete("start");
    if (next !== "betalingen") url.searchParams.delete("companyId");
    history.pushState({}, "", url);
    renderNav();
    render();
  }
  window.addEventListener("popstate", () => {
    tab = new URLSearchParams(location.search).get("tab") || "overzicht";
    renderNav();
    render();
  });
  async function chooseCompany(id, planning = false) {
    await api("/api/companies", {
      method: "POST",
      body: { action: "select", companyId: id },
    });
    await refreshSession(true);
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
    if (planning) location.href = "/app/";
    else navigate(company.status === "active" ? "overzicht" : "abonnement");
  }
  function newCompany(platform = false) {
    dialog(
      platform ? "Bedrijf toevoegen" : "Je bedrijfsomgeving aanmaken",
      `<p class="muted">Begin met de basisgegevens. Je kunt je afdelingen en planning daarna inrichten.</p><div class="form-grid">${field("name", "Bedrijfsnaam", "", "text", "required maxlength=140")}${field("contactEmail", "Contactadres", session.user.email, "email", "required")}${platform ? field("ownerEmail", "E-mailadres beheerder", session.user.email, "email", "required") : field("displayName", "Jouw naam", "", "text", "required maxlength=100")}${
        platform
          ? select("status", "Startstatus", "pending", [
              ["pending", "In afwachting"],
              ["active", "Actief"],
            ])
          : ""
      }</div>`,
      async (values) => {
        const result = await api(
          platform ? "/api/platform" : "/api/companies",
          {
            method: "POST",
            body: platform ? values : { action: "create", ...values },
          },
        );
        await refreshSession(!platform);
        if (!platform) await chooseCompany(result.company.id);
        else await render();
        toast("Bedrijfsomgeving aangemaakt.");
      },
      "Bedrijf aanmaken",
    );
  }
  function companyCards() {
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
          )}</span>${status(item.status)}</div><div><h2>${esc(item.name)}</h2><p>${esc(labels[item.role] || item.role)}${company?.id === item.id ? " · Huidige omgeving" : ""}</p></div><div class="actions">${button(item.status === "active" ? "Open planning" : "Inrichting bekijken", "select-company", false, `data-id="${esc(item.id)}" data-planning="${item.status === "active"}"`)}${item.status === "active" ? button("Beheren", "select-company", true, `data-id="${esc(item.id)}"`) : ""}</div></article>`,
      )
      .join("");
  }
  function bindCompanies() {
    bindAction("new-company", () => newCompany());
    bindAction("select-company", (_, node) =>
      chooseCompany(node.dataset.id, node.dataset.planning === "true"),
    );
  }

  const views = {
    async bedrijven() {
      return {
        html:
          heading(
            "Jouw bedrijven",
            "Kies de omgeving waarin je wilt werken. De gegevens blijven per bedrijf gescheiden.",
            session.signupEnabled || session.isPlatformAdmin
              ? button("Bedrijf toevoegen", "new-company")
              : "",
          ) +
          (session.companies.length
            ? `<div class="grid three">${companyCards()}</div>`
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
            `<a class="button" href="/app/">Open planning</a>`,
          ) +
          (c.status !== "active"
            ? `<div class="banner warning"><strong>Je bedrijfsomgeving staat klaar.</strong><p>Rond je abonnement af of laat de omgeving door de platformbeheerder activeren.</p><a class="button" href="?tab=abonnement" data-tab="abonnement">Abonnement bekijken</a></div>`
            : "") +
          `<div class="stats"><div class="stat"><span>Bedrijfsstatus</span><strong>${esc(labels[c.status] || c.status)}</strong><small>Gegevens blijven bij dit bedrijf</small></div><div class="stat"><span>Jouw rol</span><strong style="font-size:23px">${esc(labels[detail.user.role] || detail.user.role)}</strong><small>${esc(detail.user.email)}</small></div><div class="stat"><span>Actieve gebruikers</span><strong>${detail.users ? detail.users.filter((u) => u.active).length : "—"}</strong><small>${c.seatLimit ? `Van ${esc(c.seatLimit)} beschikbare plaatsen` : "Beheerd door je organisatie"}</small></div><div class="stat"><span>Modules</span><strong>${c.moduleIds?.includes("*") ? 19 : c.moduleIds?.length || 19}</strong><small>Planning en bedrijfsvoering</small></div></div><div class="grid two">${panel("Bedrijfsgegevens", "De basis voor je omgeving", `<div class="panel-body"><dl class="definition"><dt>Bedrijf</dt><dd>${esc(c.name)}</dd><dt>Contact</dt><dd>${esc(c.contactEmail)}</dd><dt>Pakket</dt><dd>${esc(c.planKey || "Nog niet gekozen")}</dd><dt>Adres</dt><dd>${esc([c.settings?.address, c.settings?.postalCode, c.settings?.city].filter(Boolean).join(", ") || "Nog niet ingevuld")}</dd></dl>${company.role === "admin" ? '<a class="inline-link" href="?tab=instellingen">Bedrijfsgegevens aanpassen</a>' : ""}</div>`)}${panel("Aan de slag", "Je inrichting in drie stappen", '<div class="panel-body"><p class="step-label">1 · Bedrijfsgegevens</p><p class="muted">Vul contactgegevens en factuurgegevens aan.</p><p class="step-label">2 · Afdelingen en medewerkers</p><p class="muted">Richt afdelingen in bij Instellingen in de planning en geef medewerkers passende rechten.</p><p class="step-label">3 · Projecten en capaciteit</p><p class="muted">Maak je eerste project, plan de fasen en bekijk de beschikbare uren.</p></div>')}</div>`,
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
            `<form id="settingsForm" class="panel-body"><div class="form-grid">${field("name", "Bedrijfsnaam", c.name, "text", "required maxlength=140")}${field("contactEmail", "Contactadres", c.contactEmail, "email", "required")}${field("phone", "Telefoon", s.phone, "tel")}${field("website", "Website", s.website, "url")}${field("address", "Adres", s.address)}${field("postalCode", "Postcode", s.postalCode)}${field("city", "Plaats", s.city)}${select(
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
            `<tr><td><strong>${esc(u.displayName || u.display_name || u.email)}</strong><small>${esc(u.email)}</small></td><td>${esc(labels[u.role] || u.role)}</td><td>${status(u.active ? "active" : "paused")}</td><td>${button("Aanpassen", "edit-user", true, `data-index="${i}"`)}</td></tr>`,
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
            `<div class="table-wrap"><table><thead><tr><th>Medewerker</th><th>Rol</th><th>Status</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>`,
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
      if (orderId) {
        paymentResult = await api(
          `/api/billing/status?orderId=${encodeURIComponent(orderId)}`,
        );
        // Reconciliation can activate the company while this page is loading.
        // Refresh the account header and navigation from the resulting state.
        await refreshSession();
      }
      const [overview, catalog] = await Promise.all([
        api("/api/billing/overview"),
        api("/api/billing/catalog"),
      ]);
      const order = paymentResult?.order || null;
      const subscription = overview.subscription;
      const plans = catalog.plans || [];
      const currentPlanKey = overview.planKey || company.planKey;
      const currentPlanName = subscription?.plan?.name || subscription?.planName || subscription?.plan_name
        || plans.find(plan => plan.id === currentPlanKey)?.name || currentPlanKey || "Nog niet gekozen";
      const invoices = overview.invoices || [];
      const orders = overview.orders || [];
      return {
        html:
          heading(
            "Abonnement en facturen",
            "Bekijk je pakket, betalingen en facturen.",
            button("Vernieuwen", "refresh-billing", true) + button("Betaalgegevens controleren", "reconcile-billing", true),
          ) +
          (order ? `<div class="banner ${order.mode === "live" && order.fulfillmentStatus === "fulfilled" ? "success" : ""}"><strong>${order.mode === "test" ? "TEST · " : ""}Betaalstatus: ${esc(labels[order.status] || order.status)}</strong><p>${esc(fulfillmentText(order))}</p>${paymentResult.refreshError ? `<p class="form-error">De providercontrole kon niet worden afgerond: ${esc(paymentResult.refreshError.message || paymentResult.refreshError.code || "Controle tijdelijk niet beschikbaar")}. Vernieuw de status later.</p>` : ""}</div>` : "") +
          (!catalog.checkoutAvailable ? '<div class="banner warning"><strong>Abonnement aanvragen</strong><p>Online afrekenen wordt beschikbaar zodra de tarieven en betaalinstellingen zijn vastgesteld. Je bedrijfsomgeving blijft bewaard.</p></div>' : "") +
          panel(
            "Je abonnement",
            overview.mode === "test"
              ? "Testomgeving · er worden geen live betalingen verwerkt."
              : "Abonnement voor deze bedrijfsomgeving",
            `<div class="panel-body"><dl class="definition"><dt>Pakket</dt><dd>${esc(currentPlanName)}</dd><dt>Status</dt><dd>${status(subscription?.status || overview.billingStatus || company.billingStatus || company.status)}</dd><dt>Toegang tot</dt><dd>${date(overview.accessUntil || subscription?.accessUntil || subscription?.currentPeriodEnd || subscription?.current_period_end || company.accessUntil)}</dd></dl>${subscription && !["canceled", "cancelled"].includes(subscription.status) ? button("Abonnement opzeggen", "cancel-subscription", true) : ""}</div>`,
          ) +
          (plans.length
            ? `<h2 class="company-list-heading">Beschikbare pakketten</h2><div class="grid two">${plans.map((p) => `<article class="plan-card"><h3>${esc(p.name)}</h3><div class="plan-price">${euro(p.amountCents)} <small>excl. btw / ${p.interval === "year" ? "jaar" : "maand"}</small></div><p>${esc(p.seatLimit || "—")} gebruikers · ${p.paymentType === "oneoff" ? "Eenmalig vooruitbetalen" : "Periodiek abonnement"}</p>${catalog.checkoutAvailable && p.enabled && Number.isSafeInteger(p.amountCents) && p.amountCents > 0 ? `<a class="button" href="/betalen/?plan=${encodeURIComponent(p.id)}">Pakket kiezen</a>` : `<p class="muted">Momenteel niet beschikbaar om af te sluiten.</p>`}</article>`).join("")}</div>`
            : "") +
          panel("Facturen", "Download de facturen van dit bedrijf.", invoiceTable(invoices)) +
          panel("Betalingen", "De status wordt bij de betaalprovider gecontroleerd.", orderTable(orders)),
        bind: () => {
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
        panel("Betalingen", selectedId ? "Betaalgeschiedenis van dit bedrijf" : `De ${result.limit || 200} meest recente betalingen`, orderTable(result.orders || [], !selectedId)),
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
                    seatLimit: 10,
                    moduleIds: ["*"],
                    enabled: false,
                  },
                  {
                    id: "jaar",
                    name: "CWS Planning jaarlijks",
                    interval: "year",
                    paymentType: "oneoff",
                    amountCents: null,
                    seatLimit: 10,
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
                  ])}${field(`planSeats${i}`, "Aantal gebruikers", p.seatLimit || 10, "number", 'min="1" max="100000" required')}</div><label class="check"><input type="checkbox" name="planEnabled${i}"${p.enabled ? " checked" : ""}> Dit pakket aanbieden</label></section>`,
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
              const annual = interval.value === "year";
              type.querySelector('option[value="recurring"]').disabled = annual;
              if (annual) type.value = "oneoff";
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
    }<div class="field wide"><label>Afdelingen voor een afdelingsplanner</label><div class="modules-grid">${deptOptions.map((d) => `<label class="check"><input type="checkbox" name="departmentIds" value="${esc(d.id)}"${user?.departmentIds?.includes(d.id) ? " checked" : ""}>${esc(d.name)}</label>`).join("") || '<span class="muted">Maak eerst afdelingen aan onder Instellingen in de planning.</span>'}</div></div></div>`;
    dialog(
      existing ? "Gebruiker aanpassen" : "Medewerker uitnodigen",
      fields,
      async (values, form) => {
        const payload = {
          email: values.email,
          displayName: values.displayName,
          role: values.role,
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
      )}${field("seatLimit", "Gebruikerslimiet", c.seatLimit || "", "number", 'min="1" max="100000"')}${field("planKey", "Pakketcode", c.planKey || "custom", "text", "required")}</div><h3>Beschikbare modules</h3><div class="modules-grid">${modules.map(([id, name]) => `<label class="check"><input type="checkbox" name="moduleIds" value="${id}"${selected.includes("*") || selected.includes(id) ? " checked" : ""}>${esc(name)}</label>`).join("")}</div>`,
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
        `<div class="panel-body onboarding"><dl class="definition"><dt>Bedrijf</dt><dd>${esc(result.companyName)}</dd><dt>E-mailadres</dt><dd>${esc(invite.email)}</dd><dt>Rol</dt><dd>${esc(labels[invite.role] || invite.role)}</dd><dt>Geldig tot</dt><dd>${date(invite.expiresAt)}</dd></dl>${result.expired ? '<div class="banner warning">Deze uitnodiging is verlopen. Vraag je beheerder om een nieuwe uitnodiging.</div>' : button("Uitnodiging accepteren", "accept-invite")}</div>`,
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
      if (!company) tab = "bedrijven";
      if (new URLSearchParams(location.search).has("start")) {
        tab = "bedrijven";
        await render();
        if (session.signupEnabled || session.isPlatformAdmin) newCompany();
      } else await render();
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
