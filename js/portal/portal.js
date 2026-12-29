(() => {
  "use strict";
  const L=window.CWSLocale, _t=(source,vars)=>L.t(source,vars);
  L.register({
    "Hoe wil je starten?": {"en": "How would you like to start?", "de": "Wie möchten Sie beginnen?"},
    "Een branchevoorbeeld gebruiken": {"en": "Use an industry example", "de": "Ein Branchenbeispiel verwenden"},
    "Leeg beginnen": {"en": "Start empty", "de": "Leer beginnen"},
    "Later kiezen": {"en": "Choose later", "de": "Später wählen"},
    "Je begint zonder voorbeeldgegevens. Je kunt later altijd de importassistent openen.": {"en": "You start without example data. You can open the import assistant later at any time.", "de": "Sie beginnen ohne Beispieldaten. Sie können den Importassistenten jederzeit später öffnen."},
    "De basisdemo bevat één voorbeeldproject met fasen, taken, afdelingen, medewerkers en middelen. Voorbeelden zijn herkenbaar en kunnen worden aangepast of verwijderd.": {"en": "The starter demo contains one example project with phases, tasks, departments, employees and equipment. Examples are clearly marked and can be changed or removed.", "de": "Die Basisdemo enthält ein Beispielprojekt mit Phasen, Aufgaben, Abteilungen, Mitarbeitern und Arbeitsmitteln. Beispiele sind erkennbar und können angepasst oder entfernt werden."},
    "Mijn planning importeren": {"en": "Import my schedule", "de": "Meinen Terminplan importieren"},
    "Je begint zonder voorbeeldgegevens. Na activering controleer je de import voordat je opslaat.": {"en": "You start without sample data. After activation, review the import before saving.", "de": "Sie beginnen ohne Beispieldaten. Nach der Aktivierung prüfen Sie den Import, bevor Sie speichern."}
  });
  const word=(nl,en,de)=>({en,de})[L.get()]||nl;
  const displayPlanName=name=>({
    'CWS Planning Gantt + Capaciteit':'CWS Planning Gantt + '+_t('Capaciteit'),
    'CWS Planning Gantt + Planbord':'CWS Planning Gantt + '+_t('Planbord'),
    'CWS Planning Compleet':word('CWS Planning Compleet','CWS Planning Complete','CWS Planning Komplett')
  })[name]||(["CWS Planning maandelijks","CWS Planning jaarlijks"].includes(name)?_t(name):name);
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
      ? _t("Nog niet ingesteld")
      : new Intl.NumberFormat(L.locale(), {
          style: "currency",
          currency: "EUR",
        }).format(Number(value) / 100);
  const date = (value) =>
    value
      ? new Date(value).toLocaleDateString(L.locale(), {
          day: "numeric",
          month: "short",
          year: "numeric",
        })
      : "—";
  const labels = {
    active: _t("Actief"),
    pending: _t("In afwachting"),
    paused: _t("Gepauzeerd"),
    archived: _t("Gearchiveerd"),
    paid: _t("Betaald"),
    open: _t("Openstaand"),
    failed: _t("Mislukt"),
    canceled: _t("Geannuleerd"),
    cancelled: _t("Opgezegd"),
    expired: _t("Verlopen"),
    accepted: _t("Geaccepteerd"),
    revoked: _t("Ingetrokken"),
    sent: _t("Verzonden"),
    not_configured: _t("Uitnodigingslink gereed"),
    queued: _t("In behandeling"),
    sending: _t("Verzendstatus niet bevestigd"),
    admin: _t("Beheerder"),
    planner: _t("Planner"),
    viewer: _t("Lezer"),
    afdelingsplanner: _t("Afdelingsplanner"),
    new: _t("Nieuw"),
    contacted: _t("In behandeling"),
    closed: _t("Afgerond"),
    test: _t("Testmodus"),
    live: _t("Live"),
    in_progress: _t("In behandeling"),
    waiting: _t("Wacht op klant"),
    requested: _t("Ontvangen"),
    processing: _t("In behandeling"),
    waiting_customer: _t("Wacht op informatie"),
    completed: _t("Afgerond"),
    withdrawn: _t("Ingetrokken"),
    resolved: _t("Afgerond"),
    scheduled: _t("Gepland"),
    manual: _t("Handmatig beheerd"),
    "gantt-trial": word("Gantt · Proefperiode","Gantt · Trial","Gantt · Testphase"),
    "gantt-month": "Gantt",
    "gantt-year": "Gantt",
    "gantt-capacity-month": displayPlanName("CWS Planning Gantt + Capaciteit"),
    "gantt-planboard-month": displayPlanName("CWS Planning Gantt + Planbord"),
    "complete-month": displayPlanName("CWS Planning Compleet"),
    "complete-year": displayPlanName("CWS Planning Compleet"),
    legacy: _t("Bestaand pakket"),
    fulfilled: _t("Toegang bijgewerkt"),
    test_completed: _t("Test afgerond"),
    subscription_pending: _t("Automatische verlenging in behandeling"),
    test_subscription_pending: "Test: verlenging in behandeling",
    review_required: _t("Controle nodig"),
    unfulfilled: _t("Nog niet verwerkt"),
  };
  const status = (value) =>
    L.html`<span class="status ${esc(String(value || "").replace(/[^a-z_]/g, ""))}">${esc(labels[value] || value || "—")}</span>`;
  const button = (text, action, secondary = false, attrs = "") =>
    L.html`<button type="button" class="button${secondary ? " secondary" : ""}" data-action="${esc(action)}" ${attrs}>${esc(text)}</button>`;
  const field = (name, label, value = "", type = "text", extra = "") =>
    L.html`<div class="field"><label for="field-${esc(name)}">${esc(label)}</label><input id="field-${esc(name)}" name="${esc(name)}" type="${type}" value="${esc(value)}" ${extra}></div>`;
  const select = (name, label, value, options) =>
    L.html`<div class="field"><label for="field-${esc(name)}">${esc(label)}</label><select id="field-${esc(name)}" name="${esc(name)}">${options.map(([id, text]) => L.html`<option value="${esc(id)}"${String(id) === String(value) ? " selected" : ""}>${esc(text)}</option>`).join("")}</select></div>`;
  const heading = (title, description, actions = "") =>
    L.html`<div class="page-heading"><div><span class="eyebrow">CWS Planning</span><h1>${esc(title)}</h1><p>${esc(description)}</p></div><div class="actions">${actions}</div></div>`;
  const empty = (title, text, action = "") =>
    L.html`<div class="empty"><div class="empty-symbol">◇</div><h2>${esc(title)}</h2><p>${esc(text)}</p>${action}</div>`;
  const panel = (title, subtitle, body, action = "") =>
    L.html`<section class="panel"><div class="panel-head"><div><h2>${esc(title)}</h2>${subtitle ? L.html`<p>${esc(subtitle)}</p>` : ""}</div>${action}</div>${body}</section>`;
  const fulfillmentText = order => {
    if (order.mode === "test") return _t("Testbetaling · geeft geen toegang tot een live abonnement.");
    if (order.fulfillmentStatus === "revoked") return _t("Toegang ingetrokken na terugbetaling of terugboeking.");
    if (order.fulfillmentStatus === "review_required") return _t("Deze betaling vraagt om controle door de platformbeheerder.");
    if (order.fulfillmentStatus === "subscription_pending") return _t("De betaalde periode is verwerkt. Automatische verlenging wordt nog ingesteld.");
    if (order.fulfillmentStatus === "fulfilled") return _t("De betaalde periode is verwerkt in je bedrijfsomgeving.");
    return _t("De betaalstatus wordt gecontroleerd bij de betaalprovider.");
  };
  const paymentAgreementPanel = agreement => {
    if (!agreement) return panel(_t("Betaalafspraken"), _t("Afspraken voor deze bedrijfsomgeving"), L.html('<div class="panel-body"><p class="muted">Er is nog geen betaalde betaalafspraak vastgelegd. Zodra een betaling is verwerkt, verschijnen hier het bedrag en de betaalperiode.</p></div>'));
    const recurring = agreement.type === "recurring";
    const stopped = ["canceled", "completed"].includes(agreement.status);
    const method = { directdebit: _t("SEPA-incasso"), creditcard: _t("kaartbetaling"), ideal: _t("iDEAL"), wero: _t("Wero") }[agreement.method] || agreement.method || _t("Niet vastgelegd");
    const kind = recurring ? `${agreement.interval === "year" ? _t("Jaarlijkse") : _t("Maandelijkse")} ${method}` : agreement.interval === "year" ? _t("Eenmalig jaar vooruit") : _t("Eenmalig vooruitbetalen");
    const frequency = recurring ? agreement.interval === "year" ? _t("Elk jaar") : _t("Elke maand") : agreement.interval === "year" ? _t("Eenmalig · 12 maanden vooruit") : agreement.interval === "month" ? _t("Eenmalig · 1 maand vooruit") : _t("Eenmalig");
    const next = !recurring ? _t("Geen automatische verlenging") : stopped ? _t("Geen volgende betaling · opgezegd") : agreement.nextPaymentDate ? date(agreement.nextPaymentDate) : _t("Nog niet vastgelegd");
    const consent = agreement.consent;
    return panel(_t("Betaalafspraken"), agreement.mode === "test" ? _t("Testafspraak · dit is geen live betaalverplichting.") : _t("Vastgelegd bij je bestelling"), L.html`<div class="panel-body" data-payment-agreement><dl class="definition"><dt>Betaaltype</dt><dd><strong>${esc(kind)}</strong></dd><dt>Bedrag</dt><dd><strong>${euro(agreement.totalCents)} incl. btw</strong><br><span class="muted">${euro(agreement.amountCents)} excl. btw + ${euro(agreement.taxCents)} btw</span></dd><dt>Frequentie</dt><dd>${esc(frequency)}</dd><dt>Volgende betaling</dt><dd>${esc(next)}</dd>${recurring ? L.html`<dt>Automatische verlenging</dt><dd>${stopped ? _t("Opgezegd") : status(agreement.status)}</dd>` : L.html`<dt>Betaalmethode</dt><dd>${esc(method)}</dd>`}</dl>${recurring ? L.html`<div class="consent-card"><h3>Toestemming en mandaat</h3>${consent ? L.html`<p>Toestemming voor terugkerende betaling vastgelegd op <strong>${date(consent.acceptedAt)}</strong> door ${esc(consent.acceptedBy)}. Voorwaardenversie: <strong>${esc(consent.termsVersion)}</strong>.</p>` : L.html('<p>Er is geen toestemmingsregistratie beschikbaar bij de eerste bestelling.</p>')}<p>${agreement.mandateId ? L.html`Mandaatkenmerk vastgelegd: <strong>${esc(agreement.mandateId)}</strong>.` : _t("Er is nog geen mandaatkenmerk vastgelegd.")}</p><p>Bij opzeggen stopt de automatische verlenging. Je toegang blijft behouden tot het einde van de betaalde periode.</p><p>Dit overzicht toont de opgeslagen registratie. De actuele geldigheid van het mandaat is hier niet gecontroleerd.</p></div>` : L.html('<p class="muted">Deze betaling geldt voor de vastgelegde periode. Er is hiervoor geen terugkerende betaaltoestemming vastgelegd.</p>')}</div>`);
  };
  const invoiceMailStatus = email => ({pending:_t("Factuurmail staat klaar"),sending:_t("Mailstatus onzeker · controle nodig"),sent:_t("Aangeboden aan maildienst"),failed:_t("Niet verstuurd · automatische herkansing"),not_configured:_t("Mailinstelling vereist · automatische herkansing"),test_blocked:_t("Testmail geblokkeerd"),not_scheduled:_t("Eerdere factuur · alleen PDF")})[email?.status || "not_scheduled"] || _t("Mailstatus onzeker · controle nodig");
  function bindInvoiceMail(companyId) {
    bindAction("retry-invoice-mail", async (_, node) => {
      const result = await api(companyId ? "/api/billing/admin" : "/api/billing/email", {method:"POST",body:{invoiceId:Number(node.dataset.id),...(companyId ? {companyId,action:"retry-invoice-email"} : {})}});
      await render(); toast(invoiceMailStatus(result.email));
    });
  }
  const invoiceTable = invoices => invoices.length ? L.html`<div class="table-wrap"><table><thead><tr><th>Factuur</th><th>Datum</th><th>Bedrag</th><th>Factuurmail</th><th></th></tr></thead><tbody>${invoices.map(i=>L.html`<tr><td>${esc(i.number || i.id)}${i.mode === "test" ? _t(" · TEST") : ""}${i.kind === "credit" ? _t(" · Credit") : ""}</td><td>${date(i.issuedAt)}</td><td>${euro(i.totalCents)}</td><td><small>${esc(invoiceMailStatus(i.email))}</small>${i.email?.canRetry ? L.html`<button class="button secondary small" type="button" data-action="retry-invoice-mail" data-id="${i.id}">Mail opnieuw proberen</button>` : ""}</td><td><a class="button secondary small" href="${esc(i.downloadUrl || `/api/billing/invoice?id=${encodeURIComponent(i.id)}`)}">PDF downloaden</a></td></tr>`).join("")}</tbody></table></div>` : empty(_t("Nog geen facturen"), _t("Na een verwerkte betaling verschijnt je factuur hier."));
  const orderTable = (orders, platform=false, central=platform) => orders.length ? L.html`<div class="table-wrap"><table><thead><tr>${platform?L.html("<th>Bedrijf</th>"):""}<th>Omschrijving</th><th>Datum</th><th>Bedrag</th><th>Status</th></tr></thead><tbody>${orders.map(o=>L.html`<tr>${platform?L.html`<td><a class="inline-link" href="?tab=betalingen&amp;companyId=${encodeURIComponent(o.companyId)}">${esc(o.companyName)}</a></td>`:""}<td><strong>${esc(displayPlanName(o.planName) || _t("Abonnement"))}</strong><small>${o.mode === "test" ? _t("TEST · ") : ""}${esc(labels[o.fulfillmentStatus] || o.fulfillmentStatus || "")}</small></td><td>${date(o.createdAt)}</td><td>${euro(o.totalCents)}${o.refundedCents ? L.html`<small>Terugbetaald: ${euro(o.refundedCents)}</small>` : ""}${o.chargebackCents ? L.html`<small>Teruggeboekt: ${euro(o.chargebackCents)}</small>` : ""}</td><td>${status(o.status)}${!central ? L.html`<br><a class="inline-link" href="${esc(paymentStatusHref(o.id))}">Betaalstatus bekijken</a>` : ""}${o.contractDownloadUrl ? L.html`<br><a class="inline-link" href="${esc(o.contractDownloadUrl)}">Contractregistratie downloaden</a>` : ""}</td></tr>`).join("")}</tbody></table></div>` : empty(_t("Nog geen betalingen"), _t("Je betaalgeschiedenis komt hier te staan."));
  async function reconcileBilling(companyId) {
    let cursor = null, checked = 0, failures = 0;
    do {
      const result = await api(companyId ? "/api/billing/admin" : "/api/billing/reconcile", {method:"POST",body:{...(companyId?{companyId,action:"reconcile"}:{}),...(cursor?{cursor}:{})}});
      checked += Number(result.checked || 0); failures += result.failures?.length || 0;
      cursor = result.nextCursor || null;
      toast(L.text`Betaalgegevens controleren: ${checked} verwerkt${failures?L.text`, ${failures} nog niet bereikbaar`:""}…`);
    } while (cursor && !contextBlocked);
    await render();
    toast(failures ? L.text`${checked} betalingen gecontroleerd; ${failures} controles konden nog niet worden afgerond. Probeer die later opnieuw.` : L.text`${checked} betalingen gecontroleerd. De gegevens zijn bijgewerkt.`);
  }
  const roles = [
    ["admin", _t("Beheerder")],
    ["planner", _t("Planner")],
    ["afdelingsplanner", _t("Afdelingsplanner")],
    ["viewer", _t("Lezer")],
  ];
  const modules = [
    ["dashboard", _t("Dashboard")],
    ["projecten", _t("Projecten")],
    ["gantt", _t("Gantt")],
    ["capaciteit", _t("Capaciteit")],
    ["afdelingsplanning", _t("Afdelingsplanning")],
    ["werkvoorraad", _t("Werkvoorraad")],
    ["resources", _t("Resources")],
    ["conflicten", _t("Conflicten")],
    ["mijnwerk", _t("Mijn werk")],
    ["rollenrechten", _t("Rollen & rechten")],
    ["projectoverzicht", _t("Projectoverzicht")],
    ["projectplanning", _t("Projectplanning")],
    ["planbord", _t("Planbord")],
    ["transport", _t("Transportplanning")],
    ["rapporten", _t("Rapporten")],
    ["importexport", _t("Import / Export")],
    ["instellingen", _t("Instellingen")],
    ["audit", _t("Auditlog")],
    ["preflight", _t("Self-test / Preflight")],
  ];
  let session = null,
    company = null,
    tab = new URLSearchParams(location.search).get("tab") || "overzicht",
    renderSequence = 0,
    dialogSubmit = null,
    contextBlocked = false;
  let purchasePlanId = null, purchasePlanName = "", purchaseWarning = "", purchaseDraft = null;
  const savedFormValues=new WeakMap();
  function controlValue(control,defaults=false) {
    if(control.type==="file")return Boolean(control.files?.length);
    if(["checkbox","radio"].includes(control.type))return defaults?control.defaultChecked:control.checked;
    if(control.tagName==="SELECT"){
      let selected=[...control.options].filter(option=>defaults?option.defaultSelected:option.selected);
      if(defaults&&!selected.length&&!control.multiple&&control.options.length)selected=[control.options[0]];
      return JSON.stringify(selected.map(option=>option.value));
    }
    return defaults?control.defaultValue:control.value;
  }
  const formValues=root=>new Map([...root.querySelectorAll("input,select,textarea")].map(control=>[control,controlValue(control)]));
  const rememberFormValues=values=>{for(const [control,value]of values)savedFormValues.set(control,value);};
  function hasPendingFormChanges() {
    return $("#portalDialog").open || Boolean($("#portalMain form[aria-busy=true]")) ||
      [...document.querySelectorAll("#portalMain input,#portalMain select,#portalMain textarea")].some(control=>{
        if(control.disabled)return false;
        const saved=savedFormValues.has(control)?savedFormValues.get(control):controlValue(control,true);
        return controlValue(control)!==saved;
      });
  }
  const languageHost=document.createElement("div");languageHost.className="language-switcher";
  document.querySelector(".header-actions")?.prepend(languageHost);
  L.mountSelector(languageHost,{reload:true,beforeChange:()=>{
    if(hasPendingFormChanges()){toast(_t("Sla uw wijzigingen op of sluit het formulier voordat u de taal wijzigt."));return false;}
    return true;
  }});
  let onboardingEntry = new URLSearchParams(location.search).has("start");
  const trialStartEntry=new URLSearchParams(location.search).get('trial')==='1';
  const chosenTrialSector=window.CWSTrialStart?.validSector(new URLSearchParams(location.search).get('sector'))||'';
  const purchaseStorageKey = () => `cws.purchase-intent.r07:${session.user.email.toLowerCase()}`;
  const validPlanId = value => typeof value === "string" && /^[a-z0-9][a-z0-9-]{1,63}$/.test(value);
  const hasPlanningAccess = item => item?.status === "active"
    && (!item.accessUntil || Date.parse(item.accessUntil) > Date.now())
    && (!item.trial?.enabled || Boolean(item.accessUntil) || item.trial.status === "active");
  const canOpenPlanning = item => hasPlanningAccess(item) || Boolean(session?.supportSession && item?.id === company?.id);
  const checkoutHref = (id, plan, draft) => CWSUI.url("/betalen/?" + new URLSearchParams({...(plan ? {plan} : {}), company:id, ...(draft ? {draft} : {})}));
  const paymentStatusHref = (id, companyId = company?.id) => CWSUI.url("/betalen/status/?" + new URLSearchParams({orderId:id, ...(companyId ? {company:companyId} : {})}));
  function trialPanel(workspace) {
    const trial=workspace?.trial;
    if(!trial?.enabled || workspace.accessUntil || session.supportSession || !Number.isFinite(Date.parse(trial.endsAt)))return '';
    const end=new Date(trial.endsAt), remaining=Math.ceil((end.getTime()-Date.now())/86400000);
    const heading=remaining<=0?word('Proefperiode afgelopen','Trial expired','Testzeitraum abgelaufen'):
      trial.status==='scheduled'?word('Proefperiode gepland','Trial scheduled','Testzeitraum geplant'):
      word('Resterende proefdagen','Trial days remaining','Verbleibende Testtage')+' · '+remaining;
    const plans=word(
      'Kies voor betaald doorgaan een beschikbaar maand- of jaarpakket. Controleer de factuurgegevens en rond de betaling af. Projecten, instellingen en deelnemers blijven in dit bedrijf.',
      'To continue with a paid plan, select an available monthly or annual plan, check the billing details and complete payment. This workspace keeps your projects, settings and members.',
      'Wählen Sie für die kostenpflichtige Fortsetzung einen verfügbaren Monats- oder Jahrestarif. Prüfen Sie die Rechnungsdaten und schließen Sie die Zahlung ab. Projekte, Einstellungen und Teilnehmer bleiben in diesem Unternehmen erhalten.');
    const explanation=word(
      'Meer proeftijd nodig? Vraag dit aan via Support. De CWS-platformbeheerder beslist. Een aanvraag verlengt de proefperiode niet automatisch en start geen abonnement.',
      'Need more trial time? Request it through Support. The CWS platform administrator decides. A request does not automatically extend the trial or start a subscription.',
      'Benötigen Sie mehr Zeit zum Testen? Stellen Sie eine Anfrage beim Support. Die CWS-Plattformverwaltung entscheidet. Eine Anfrage verlängert den Testzeitraum nicht automatisch und startet kein Abonnement.');
    return L.html`<section class="banner" data-trial-options><strong>${esc(heading)} · ${esc(workspace.name)}</strong>
      <p>${word('Einddatum','End date','Enddatum')} · <time datetime="${esc(trial.endsAt)}">${end.toLocaleString(L.locale(),{dateStyle:'medium',timeStyle:'short'})}</time></p>
      <p>${esc(plans)}</p><p>${esc(explanation)}</p>
      ${button(word('Proefverlenging aanvragen','Request trial extension','Testverlängerung beantragen'),'request-trial-extension',true)}
    </section>`;
  }
  function requestTrialExtension() {
    const id=company?.id,trial=company?.trial;
    if(!id || company.role!=='admin' || session.supportSession || !trial?.enabled || company.accessUntil)return;
    const title=word('Proefverlenging aanvragen','Request trial extension','Testverlängerung beantragen');
    const label=word('Waarom heb je meer tijd nodig?','Why do you need more time?','Warum benötigen Sie mehr Zeit?');
    dialog(title,L.html`<p><strong>${esc(company.name)}</strong> · ${date(trial.endsAt)}</p>
      <div class="field"><label for="trial-extension-reason">${esc(label)}</label>
      <textarea id="trial-extension-reason" name="description" rows="4" required maxlength="2000"></textarea></div>`,
      async values=>{
        if(id!==company?.id || session.supportSession)throw new Error(_t('Open de bedrijfsomgeving opnieuw.'));
        await api('/api/support',{method:'POST',body:{companyId:id,subject:title,description:values.description}});
        navigate('support');
        toast(word('Aanvraag geregistreerd. De einddatum blijft gelijk tot goedkeuring.','Request received. Your end date stays the same until approval.','Anfrage erfasst. Das Enddatum bleibt bis zur Genehmigung unverändert.'));
      },word('Aanvraag versturen','Send request','Anfrage senden'));
  }
  function clearPurchaseIntent() {
    try { sessionStorage.removeItem(purchaseStorageKey()); } catch {}
    if (purchaseDraft) {
      try { sessionStorage.removeItem(companyDraftKey(false)); } catch {}
    }
    purchasePlanId = null; purchasePlanName = ""; purchaseWarning = ""; onboardingEntry = false; purchaseDraft = null;
    const url = new URL(location.href);
    for (const key of ["start", "plan", "purchasePlan", "draft"]) url.searchParams.delete(key);
    history.replaceState({}, "", url);
  }
  async function restorePurchaseDraft() {
    const url = new URL(location.href);
    const draftId = url.searchParams.get("draft");
    if (draftId === null) return true;
    let message = _t("Deze bestelgegevens zijn verlopen of horen bij een ander inlogadres. Gebruik het adres waarmee je de bestelling begon, of vul de gegevens opnieuw in.");
    if (/^[a-f0-9]{64}$/.test(draftId) && !session.supportSession) {
      try {
        const draft = await api("/api/billing/draft-details", {method:"POST", body:{draftId}});
        if (typeof draft.orderId === "string" && draft.orderId && typeof draft.companyId === "string" && draft.companyId) {
          clearPurchaseIntent();
          location.replace(paymentStatusHref(draft.orderId, draft.companyId));
          return false;
        }
        if (validPlanId(draft.planId) && typeof draft.billing?.name === "string" && typeof draft.billing.email === "string") {
          purchaseDraft = {id:draftId, planId:draft.planId, name:draft.billing.name, contactEmail:draft.billing.email};
          return true;
        }
      } catch (error) {
        if (contextBlocked) return false;
        if (error.code !== "CHECKOUT_DRAFT_UNAVAILABLE") message = _t("Je bestelgegevens konden niet worden opgehaald. Probeer het opnieuw of vul de gegevens opnieuw in.");
      }
    }
    $("#portalMain").innerHTML = heading(_t("Bestelgegevens ophalen"), message) +
      button(_t("Opnieuw proberen"), "retry-draft", true) + " " + button(_t("Gegevens opnieuw invullen"), "restart-draft");
    if (/^[a-f0-9]{64}$/.test(draftId) && !session.supportSession) {
      const plan=url.searchParams.get("plan") || url.searchParams.get("purchasePlan");
      if(validPlanId(plan)){
        $("#portalMain").insertAdjacentHTML("beforeend"," "+button(_t("Ander e-mailadres gebruiken"),"switch-order"));
        bindAction("switch-order",()=>location.assign("https://www.cws-planning.com/inloggen/#cws-order?"+new URLSearchParams({draft:draftId,plan,lang:L.get()})));
      }
    }
    bindAction("retry-draft", () => location.reload());
    bindAction("restart-draft", () => {
      url.searchParams.delete("draft");
      url.searchParams.set("start", "1");
      location.replace(url.href);
    });
    return false;
  }
  async function restorePurchaseIntent() {
    const url = new URL(location.href);
    let requested = purchaseDraft?.planId ?? url.searchParams.get("purchasePlan") ?? (onboardingEntry ? url.searchParams.get("plan") : null);
    if (requested === null) {
      try {
        const saved = JSON.parse(sessionStorage.getItem(purchaseStorageKey()) || "null");
        if (saved && Date.now() - saved.savedAt >= 0 && Date.now() - saved.savedAt < 86400000) requested = saved.planId;
      } catch {}
    }
    if (requested === null) return;
    if (!validPlanId(requested)) {
      try { sessionStorage.removeItem(purchaseStorageKey()); } catch {}
      purchaseWarning = _t("De pakketkeuze is niet geldig. Kies straks een beschikbaar pakket in Abonnement.");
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
      purchasePlanName = displayPlanName(plan?.name) || "";
      if (!plan) purchaseWarning = _t("Uw eerdere pakketkeuze is momenteel niet beschikbaar. Kies op de betaalpagina zelf een beschikbaar pakket.");
    } catch { purchaseWarning = _t("Uw pakketkeuze blijft bewaard. De actuele beschikbaarheid wordt op de betaalpagina gecontroleerd."); }
  }
  function purchaseNotice() {
    if (!purchasePlanId && !purchaseWarning) return "";
    return L.html`<div class="banner${purchaseWarning ? " warning" : ""}" data-purchase-intent role="status"><strong>${purchasePlanName ? L.text`Gekozen pakket: ${esc(purchasePlanName)}` : _t("Uw pakketkeuze")}</strong><p>${esc(purchaseWarning || _t("Kies bewust voor welk bedrijf u verdergaat. Daarna controleert u de factuurgegevens en de betaling."))}</p>${button(_t("Pakketkeuze verlaten"), "cancel-purchase", true)}</div>`;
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
    overlay.innerHTML = L.html`<section><span class="eyebrow">CWS Planning</span><h2 id="contextBlockedTitle">Controleer je bedrijfsomgeving</h2><p>${esc(message)}</p><p>Open deze pagina opnieuw om met de juiste gebruiker en bedrijfsomgeving verder te gaan.</p><button class="button" type="button">Opnieuw openen</button></section>`;
    if(supportExpired)overlay.querySelector("button").textContent=_t("Supportsessie beëindigen");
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
    if (value.companyId !== (company?.id || null) || value.email !== session.user.email || (value.supportSessionId||null) !== (session.supportSession?.id||null)) blockContext(_t("In een ander tabblad is een andere bedrijfsomgeving of gebruiker geopend."));
  });

  async function api(path, options = {}) {
    if (contextBlocked) throw new Error(_t("Open deze pagina opnieuw om je bedrijfsomgeving te controleren."));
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
        payload.error || _t("Het verzoek kon niet worden verwerkt."),
      );
      error.code = payload.code;
      error.status = response.status;
      error.message = CWSUI.error(error);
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
      if (contextBlocked) throw new Error(_t("Open deze pagina opnieuw om je bedrijfsomgeving te controleren."));
      const headers = new Headers();
      if (company?.id) headers.set("X-CWS-Company", company.id);
      if (session?.user?.email) headers.set("X-CWS-Identity", session.user.email);
      const response = await fetch(url.href, {headers, credentials:"same-origin",cache:"no-store"});
      if (!response.ok) {
        const error = await response.json().catch(() => ({}));
        if (response.status === 401 || contextCodes.has(error.code)) blockContext(error.error || _t("Je toegang is gewijzigd."),["SUPPORT_SESSION_EXPIRED","SUPPORT_SESSION_INVALID"].includes(error.code));
        throw new Error(error.error || _t("Het downloaden is niet gelukt."));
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
  function dialog(title, html, submit, label = _t("Opslaan")) {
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
      blockContext(_t("Je account of bedrijfskeuze is in een ander tabblad gewijzigd."));
      throw new Error(_t("Open de bedrijfsomgeving opnieuw."));
    }
    session = next;
    company =
      (session.companies || []).find(
        (item) => item.id === session.selectedCompanyId,
      ) || null;
    $("#accountLabel").textContent = session.user?.email || "";
    $("#companyLabel").textContent = company?.name || _t("Bedrijf kiezen");
    $("#roleLabel").textContent = company
      ? `${labels[company.role] || company.role} · ${labels[company.status] || company.status}`
      : _t("Je account is geverifieerd");
    const planningLink = document.querySelector(".portal-header .header-link");
    if (planningLink) {
      planningLink.href = canOpenPlanning(company) ? "/app/" : company?.role === "admin" ? "/beheer/?tab=abonnement" : "/beheer/?tab=bedrijven";
      planningLink.textContent = canOpenPlanning(company) ? _t("Naar planning") : company?.role === "admin" ? _t("Abonnement") : _t("Bedrijf kiezen");
    }
    renderNav();
    renderSupportBanner();
    window.CWSSupportControls?.watch(extensionContext());
    announceContext();
  }
  function availableTabs() {
    const admin = company?.role === "admin";
    const items = [
      ["overzicht", _t("Overzicht"), "▦"],
      ["bedrijven", _t("Bedrijven"), "▤"],
    ];
    if (company) {
      items.push(["bestanden", _t("Bestanden"), "□"]);
      if (admin)
        items.push(
          ["gebruikers", _t("Gebruikers"), "♧"],
          ["abonnement", _t("Abonnement"), "◈"],
          ["gegevens", _t("Gegevens en vertrek"), "□"],
          ["instellingen", _t("Bedrijfsgegevens"), "⚙"],
        );
    }
    if (company || session?.isPlatformAdmin) items.push(["support", _t("Support"), "support"]);
    if (session?.isPlatformAdmin)
      items.push(
        ["platform", _t("Platformbeheer"), "platform"],
        ["centralegebruikers", _t("Centrale gebruikers"), "users"],
        ["betalingen", _t("Betaalbeheer"), "◈"],
        ["aanvragen", _t("Aanvragen"), "✉"],
        ["dataverzoeken", _t("Gegevensverzoeken"), "□"],
        ["betaalinstellingen", _t("Betaalinstellingen"), "◇"],
      );
    return items;
  }
  const portalNav = $("#portalNav");
  const invitationPage=location.pathname.startsWith("/uitnodiging");
  if(invitationPage){
    document.body.classList.add("invitation-entry");
    document.querySelector(".portal-header .brand")?.removeAttribute("href");
    document.querySelector("title")?.removeAttribute("data-cws-i18n-node");
    document.title=_t("Je bent uitgenodigd")+" | CWS Planning";
  }
  const previous = $("#navPrevious");
  const next = $("#navNext");
  function updateNavArrows() {
    previous.disabled = portalNav.scrollLeft <= 1;
    next.disabled = portalNav.scrollLeft + portalNav.clientWidth >= portalNav.scrollWidth - 1;
  }
  function fitNav() {
    // Measure against the full strip, including space currently used by the arrows.
    const fits = portalNav.scrollWidth <= portalNav.parentElement.clientWidth;
    previous.hidden = next.hidden = fits;
    const active = portalNav.querySelector(".active");
    if (active && !fits) {
      const strip = portalNav.getBoundingClientRect();
      const item = active.getBoundingClientRect();
      if (item.left < strip.left || item.right > strip.right)
        portalNav.scrollLeft += item.left - strip.left - (strip.width - item.width) / 2;
    }
    updateNavArrows();
  }
  function shiftNav(direction) {
    portalNav.scrollLeft += direction * Math.floor(portalNav.clientWidth * .8);
  }
  previous.addEventListener("click", () => shiftNav(-1));
  next.addEventListener("click", () => shiftNav(1));
  portalNav.addEventListener("scroll", updateNavArrows, {passive: true});
  new ResizeObserver(fitNav).observe(portalNav.parentElement);
  document.fonts.ready.then(fitNav);

  function renderNav() {
    if(invitationPage)return;
    const restoreFocus = portalNav.contains(document.activeElement);
    portalNav.innerHTML = availableTabs()
      .map(([id, text]) => {
        const active = tab === id || (tab === "dossier" && id === "platform");
        return L.html`<a class="nav-link ${active ? "active" : ""}" ${active ? 'aria-current="page"' : ""} href="?tab=${id}" data-tab="${id}"><span class="nav-icon" aria-hidden="true">${navIcon(id)}</span>${text}</a>`;
      })
      .join("");
    document.querySelectorAll("[data-tab]").forEach((link) =>
      link.addEventListener("click", (event) => {
        event.preventDefault();
        navigate(link.dataset.tab);
      }),
    );
    fitNav();
    if (restoreFocus) portalNav.querySelector(".active")?.focus({preventScroll: true});
  }
  function navigate(next, preserveQuery = false) {
    tab = next;
    const url = new URL(location.href);
    url.searchParams.set("tab", tab);
    url.searchParams.delete("start");
    if (!preserveQuery) for (const key of ["q","status","plan","role","active","invite","expectedCompany"]) url.searchParams.delete(key);
    if (!preserveQuery && next !== "aanvragen") {
      url.searchParams.delete('after');url.searchParams.delete('trialAfter');
    }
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
      throw new Error(_t("Kies een bedrijfsomgeving waarvoor je als beheerder een abonnement mag afsluiten."));
    const nextCheckout = purchase ? checkoutHref(id, purchasePlanId, purchaseDraft?.id) : null;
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
    else if (planning && canOpenPlanning(company)) location.href = CWSUI.url("/app/");
    else navigate(canOpenPlanning(company) || company.role !== "admin" ? "overzicht" : "abonnement");
  }
  function clearCompanyNavigation() {
    // Order and dossier identifiers belong to the previous company. Keep the
    // return-order link only while its original company remains selected.
    const url = new URL(location.href);
    for (const key of ["orderId", "companyId", "section", "start", "trial", "invite", "expectedCompany"])
      url.searchParams.delete(key);
    history.replaceState({}, "", url);
  }
  function companyDraftKey(platform) {
    const key = `cws.company-draft.r06:${session.user.email}:${platform?'platform':'self'}`;
    return !platform && purchaseDraft ? key + ":" + purchaseDraft.id : key;
  }
  const importFormats=()=>word(
    "Kies Excel, CSV, PDF, een afbeelding, OpenDocument (.ods), Microsoft Project (MPP of XML), Primavera P6, Asta Powerproject (PP SQLite) of GanttProject.",
    "Choose Excel, CSV, PDF, an image, OpenDocument (.ods), Microsoft Project (MPP or XML), Primavera P6, Asta Powerproject (PP SQLite) or GanttProject.",
    "Wählen Sie Excel, CSV, PDF, ein Bild, OpenDocument (.ods), Microsoft Project (MPP oder XML), Primavera P6, Asta Powerproject (PP SQLite) oder GanttProject."
  );
  // Only the request to open the assistant crosses pages. No file or project data.
  function rememberImportStart(companyId,fromSettings=false){
    const email=session.user.email.toLowerCase();
    try {
      sessionStorage.setItem('cws.smart-import.start.r01:'+encodeURIComponent(email)+':'+encodeURIComponent(companyId),
        JSON.stringify({version:1,companyId,email,createdAt:Date.now(),fromSettings}));
      return true;
    } catch { return false; }
  }
  function canStartImport(c,user){
    return !contextBlocked && !session.supportSession && c?.id && c.id===company?.id && c.id===session.selectedCompanyId &&
      user?.role==='admin' && user.email?.toLowerCase()===session.user.email.toLowerCase() && company.role==='admin' &&
      [company,c].every(item=>item.accessScope!=='projects' && !item.supportReadOnly && hasPlanningAccess(item) && packageIncludesModule(item,'gantt'));
  }
  function bindImportStart(c,user) {
    bindAction("import-planning",async(_,node)=>{
      const saveFirst=word("Sla je wijzigingen op voordat je de planning importeert.",
        "Save your changes before importing your schedule.","Speichern Sie Ihre Änderungen vor dem Import.");
      if(hasPendingFormChanges())return toast(saveFirst);
      await refreshSession();
      if(!node.isConnected || !canStartImport(c,user))return toast(_t("Open de bedrijfsomgeving opnieuw."));
      if(hasPendingFormChanges())return toast(saveFirst);
      if(!rememberImportStart(c.id,true))return toast(word(
        "Open de planning en kies Importeren. Je browser kon de startkeuze niet bewaren.",
        "Open your schedule and choose Import. Your browser could not save the start option.",
        "Öffnen Sie den Terminplan und wählen Sie Importieren. Ihr Browser konnte die Auswahl nicht speichern."));
      location.assign(CWSUI.url("/app/"));
    });
  }
  function newCompany(platform = false, trialEntry = false) {
    const key=companyDraftKey(platform)+(trialEntry?':trial':'');
    // An order or an administrator's invitation follows its own access rules.
    const offerTrial = !platform && !purchasePlanId && !purchaseDraft;
    const trialSelected = () => offerTrial && (trialEntry || values.startTrial === '1');
    const trialActive = () => !platform && created?.company?.trial?.status === 'active' && hasPlanningAccess(created.company);
    let saved={};try{saved=JSON.parse(sessionStorage.getItem(key)||'{}');}catch{}
    const defaults = !platform && purchaseDraft ? {name:purchaseDraft.name, contactEmail:purchaseDraft.contactEmail} : {};
    let step=Math.min(saved.created?.company?.id?3:2,Math.max(0,Number(saved.step)||0)),values={requestId:crypto.randomUUID(),name:'',contactEmail:session.user.email,ownerEmail:'',ownerName:'',displayName:'',status:'pending',starterDemo:'1',language:L.get(),personalMessage:'',starterSector:platform?'':chosenTrialSector,...defaults,...(saved.values||{})},created=saved.created?.company?.id?saved.created:null;
    values.starterSector=window.CWSTrialStart?.validSector(values.starterSector)||'';
    values.starterDemo=values.starterDemo==='import'?'import':values.starterDemo===false||values.starterDemo==='0'?'0':'1';
    const startLabel=()=>values.starterDemo==='import'?_t('Mijn planning importeren'):values.starterDemo==='0'?(platform?_t('Lege bedrijfsomgeving'):_t('Leeg beginnen')):platform?_t('Basisdemo met voorbeeldproject'):_t('Een branchevoorbeeld gebruiken');
    const startInfo=()=>values.starterDemo==='import'?importFormats()+' '+_t('Je begint zonder voorbeeldgegevens. Na activering controleer je de import voordat je opslaat.'):values.starterDemo==='0'?_t('Je begint zonder voorbeeldgegevens. Je kunt later altijd de importassistent openen.'):_t('De basisdemo bevat één voorbeeldproject met fasen, taken, afdelingen, medewerkers en middelen. Voorbeelden zijn herkenbaar en kunnen worden aangepast of verwijderd.');
    const rememberImport=()=>{
      if(!platform && values.starterDemo==='import' && created?.company?.id) rememberImportStart(created.company.id);
    };
    const persist=()=>{const draftValues={...values};delete draftValues.inviteUrl;try{sessionStorage.setItem(key,JSON.stringify({step,values:draftValues,created:created?{company:created.company,emailSent:created.emailSent===true,deliveryStatus:['sent','failed','not_configured','not_sent','sending'].includes(created.deliveryStatus)?created.deliveryStatus:null,welcomeEmail:created.welcomeEmail?{status:['sent','failed','not_configured','not_sent','sending'].includes(created.welcomeEmail.status)?created.welcomeEmail.status:'sending'}:null}:null,updatedAt:new Date().toISOString()}));}catch{}};
    const collect=()=>{Object.assign(values,Object.fromEntries(new FormData($('#dialogForm'))));persist();};
    const draw=()=>{
      const stages=[_t('Bedrijf'),_t('Beheerder'),_t('Controleren'),_t('Gereed')];
      const progress=L.html`<ol class="wizard-steps" aria-label="Voortgang">${stages.map((label,i)=>L.html`<li class="${i===step?'current':i<step?'complete':''}" ${i===step?'aria-current="step"':''}><span>${i+1}</span>${label}</li>`).join('')}</ol>`;
      const journey=!platform&&(trialEntry||trialSelected())?window.CWSTrialStart?.progressMarkup(step===3?2:1,values.starterSector)||'':'';
      const nextStep=!platform&&(trialEntry||trialSelected())?'<p class="trial-next-step" data-trial-next>'+esc(step===3?word('Volgende stap: open je eerste planning.','Next: open your first schedule.','Weiter: Öffnen Sie Ihren ersten Plan.'):step===2?word('Volgende stap: maak je bedrijf aan en start je 14 proefdagen.','Next: create your company and start your 14-day trial.','Weiter: Erstellen Sie Ihr Unternehmen und beginnen Sie Ihren 14-tägigen Test.'):word('Volgende stap: vul je bedrijfsgegevens in en controleer je startkeuze.','Next: enter your company details and check how you want to start.','Weiter: Ergänzen Sie Ihre Firmendaten und prüfen Sie Ihre Startauswahl.'))+'</p>':'';
      let body='';
      if(step===0)body=L.html`<p class="muted">Vul de basis in. Je concept blijft tijdens deze browsersessie bewaard.</p><div class="form-grid">${field('name',_t('Bedrijfsnaam'),values.name,'text','required maxlength=140')}${field('contactEmail',_t('Contactadres'),values.contactEmail,'email','required')}${!platform?field('displayName',_t('Jouw naam'),values.displayName,'text','required maxlength=100'):''}${select('starterDemo',_t(platform?'Startgegevens':'Hoe wil je starten?'),values.starterDemo,platform?[['1',_t('Basisdemo met voorbeeldproject')],['0',_t('Lege bedrijfsomgeving')]]:[['import',_t('Mijn planning importeren')],['1',_t('Een branchevoorbeeld gebruiken')],['0',_t('Leeg beginnen')]])}${!platform?select('starterSector',word('Branche','Industry','Branche'),values.starterSector,[['',word('Algemeen voorbeeld','General example','Allgemeines Beispiel')],...Object.keys(window.CWSTrialStart?.sectors||{}).map(id=>[id,window.CWSTrialStart.sectorLabel(id)])]):''}${platform?select('language',_t('Taal basisdemo'),values.language,[['nl','Nederlands'],['en','English'],['de','Deutsch']]):''}</div><p class="muted" data-starter-demo-info>${startInfo()}</p>${!platform?L.html`<button class="button secondary" type="button" data-start-later>${_t('Later kiezen')}</button>`:''}`;
      const trialLabel = _t('14 dagen gratis proberen');
      const trialChoice = () => L.html`<div class="form-grid">${select('startTrial',_t('Startstatus'),trialEntry ? '1' : values.startTrial || '0',[
        ...(trialEntry ? [] : [['0',_t('Abonnement kiezen')]]), ['1',trialLabel]
      ])}</div><p class="muted">${_t('De proefperiode start bij het aanmaken van je bedrijf en stopt automatisch. Je betaalt niets.')}</p>`;
      if(step===1)body=platform?L.html`<p>De eerste beheerder ontvangt pas toegang na acceptatie van een persoonlijke uitnodiging.</p><div class="form-grid">${field('ownerEmail',_t('E-mailadres eerste beheerder'),values.ownerEmail,'email','required')}${field('ownerName',_t('Naam eerste beheerder'),values.ownerName,'text','required maxlength=100')}${select('status',_t('Startstatus'),values.status,[['pending',_t('In afwachting')],['active',_t('Actief · handmatig verleende toegang')]])}<p class="muted wide">Actief geeft na acceptatie direct toegang. Dit registreert geen betaling. Een proefperiode met einddatum stel je in via Toegang en pakket beheren.</p><div class="field wide"><label for="field-personalMessage">Persoonlijk bericht</label><textarea id="field-personalMessage" name="personalMessage" maxlength="2000">${esc(values.personalMessage)}</textarea></div></div>`:L.html`<h3>Je geverifieerde account wordt beheerder</h3><dl class="definition"><dt>Naam</dt><dd>${esc(values.displayName)}</dd><dt>E-mailadres</dt><dd>${esc(session.user.email)}</dd><dt>Rol</dt><dd>Beheerder van ${esc(values.name)}</dd></dl>${offerTrial ? trialChoice() : L.html('<p class="muted">De nieuwe omgeving start in afwachting. Je kunt de bedrijfsgegevens aanvullen; de planning wordt beschikbaar na toegestane activering.</p>')}`;
      if(step===2)body=L.html`<h3>Controleer je gegevens</h3><dl class="definition"><dt>Bedrijf</dt><dd>${esc(values.name)}</dd><dt>Contact</dt><dd>${esc(values.contactEmail)}</dd><dt>Eerste beheerder</dt><dd>${esc(platform?values.ownerName:values.displayName)}<br>${esc(platform?values.ownerEmail:session.user.email)}</dd><dt>Startstatus</dt><dd>${esc(trialSelected()?trialLabel:labels[platform?values.status:'pending'])}</dd><dt>${word('Branche','Industry','Branche')}</dt><dd>${esc(window.CWSTrialStart?.sectorLabel(values.starterSector)||word('Algemeen voorbeeld','General example','Allgemeines Beispiel'))}</dd><dt>Startgegevens</dt><dd>${startLabel()}</dd></dl><p class="muted">${_t('Er wordt één nieuwe bedrijfsomgeving gemaakt.')} ${platform?_t('De gekozen toegang wordt toegepast zodra de eerste beheerder de uitnodiging accepteert.') : purchasePlanId?_t("Je gekozen pakket gaat mee naar de factuurgegevens; je bevestigt de betaling pas daarna."):trialSelected()?_t('De proefperiode start bij het aanmaken van je bedrijf en stopt automatisch. Je betaalt niets.'):_t("Kies na het aanmaken een beschikbaar abonnement.")}</p>`;
      if(step===3)body=L.html`<div class="onboarding-complete"><span class="success-icon" aria-hidden="true">✓</span><h3>${esc(created.company.name)} staat klaar</h3><p>${platform?_t('De eerste beheerder moet de persoonlijke uitnodiging accepteren.'):trialActive()?L.html`<span data-trial-ready>${_t('Einde proefperiode')} <time datetime="${esc(created.company.trial.endsAt)}">${esc(new Date(created.company.trial.endsAt).toLocaleString(L.locale(),{dateStyle:'long',timeStyle:'short'}))}</time></span>`:purchasePlanId?_t('Je geverifieerde account is als beheerder gekoppeld. Ga verder met je gekozen pakket en controleer de factuurgegevens.'):_t('Je geverifieerde account is als beheerder gekoppeld. Kies je abonnement om de planning te activeren.')}</p>${created.company.starterDemo?L.html('<div class="banner" data-starter-demo-ready><strong>Basisdemo staat klaar</strong><p>Je kunt direct het voorbeeldproject bekijken en oefenen zodra je toegang actief is.</p></div>'):''}${created.inviteUrl?field('inviteUrl',_t('Persoonlijke uitnodigingslink'),created.inviteUrl,'text','readonly'):''}${created.inviteUrl?button(_t('Link kopiëren'),'copy-owner-invite',true):platform?button(_t('Uitnodigingslink vernieuwen'),'reissue-owner',true):''}<p class="muted">${platform?(created.emailSent?_t('De uitnodigingsmail is verstuurd. Controleer of de eerste beheerder deze heeft ontvangen.'):created.deliveryStatus==='sending'?_t('De verzendstatus van de uitnodigingsmail is niet bevestigd. Deel zo nodig de link met de bedoelde persoon.'):created.deliveryStatus==='failed'?_t('De uitnodigingsmail kon niet worden verstuurd. Deel de link met de bedoelde persoon.'):_t('Er is geen uitnodigingsmail verstuurd. Deel de link met de bedoelde persoon.'))+_t(' Een uitnodigingslink is zeven dagen geldig.'):_t('Je nieuwe bedrijf staat onder Jouw bedrijven.')+(created.welcomeEmail?' '+_t(created.welcomeEmail.status==='sent'?'De welkomstmail is aangeboden aan de maildienst. Controleer je inbox.':created.welcomeEmail.status==='sending'?'De verzendstatus van de welkomstmail is niet bevestigd. Je kunt hier verdergaan.':'De welkomstmail is niet verstuurd. Je kunt hier verdergaan.'):'')}</p></div>`;
      dialog(platform?_t('Bedrijf toevoegen'):_t('Je bedrijfsomgeving aanmaken'),journey+nextStep+progress+body+(step>0&&step<3?L.html('<button class="button secondary wizard-back" type="button" data-wizard-back>Vorige stap</button>'):''),async(current)=>{
        Object.assign(values,current);persist();
        if(step<2){step++;persist();draw();return false;}
        if(step===2){
          created=await api(platform?'/api/platform':'/api/companies',{method:'POST',body:platform?{...values,starterDemo:values.starterDemo==='1',inviteOwner:true}:{action:'create',requestId:values.requestId,name:values.name,contactEmail:values.contactEmail,displayName:values.displayName,language:L.get(),...(trialSelected()?{startTrial:true}:{}),starterDemo:values.starterDemo==='1',starterSector:values.starterSector||null}});
          step=3;rememberImport();persist();await refreshSession(!platform);if(!platform)clearCompanyNavigation();await render();draw();return false;
        }
        rememberImport();try{sessionStorage.removeItem(key);}catch{}
        if(platform)navigate('platform');
        else if(trialActive())await chooseCompany(created.company.id,true);
        else if(purchasePlanId || onboardingEntry)await chooseCompany(created.company.id,false,true);
        else { onboardingEntry=false; if(company?.id!==created.company.id)await chooseCompany(created.company.id);else navigate('abonnement'); }
        toast(_t('Bedrijfsomgeving aangemaakt.'));
      },step<2?_t('Volgende stap'):step===2?_t('Bedrijf aanmaken'):trialActive()?word('Naar eerste planning','Open first schedule','Ersten Plan öffnen'):!platform&&(purchasePlanId || onboardingEntry)?_t('Verder naar factuurgegevens'):_t('Afronden'));
      $('#dialogBody').oninput=collect;
      $('#field-starterSector')?.addEventListener('change',()=>{collect();const selected=$('#dialogBody .trial-sector');if(selected)selected.textContent=word('Branche: ','Industry: ','Branche: ')+(window.CWSTrialStart?.sectorLabel(values.starterSector)||word('Algemeen voorbeeld','General example','Allgemeines Beispiel'));});
      $('#field-starterDemo')?.addEventListener('change',()=>{collect();$('#dialogBody [data-starter-demo-info]').textContent=startInfo();});
      $('#dialogBody [data-start-later]')?.addEventListener('click',()=>{$('#field-starterDemo').value='0';collect();$('#dialogBody [data-starter-demo-info]').textContent=startInfo();});
      $('#dialogBody [data-wizard-back]')?.addEventListener('click',()=>{collect();step--;persist();draw();});
      $('#dialogBody [data-action="reissue-owner"]')?.addEventListener('click',async()=>{try{const result=await api('/api/platform',{method:'POST',body:{action:'reissue-owner',companyId:created.company.id}});created={...created,...result};persist();draw();}catch(e){toast(e.message);}});
      $('#dialogBody [data-action="copy-owner-invite"]')?.addEventListener('click',async()=>{try{await navigator.clipboard.writeText(created.inviteUrl);toast(_t('Uitnodigingslink gekopieerd.'));}catch{toast(_t('Selecteer de link om deze te kopiëren.'));}});
    };
    draw();
  }
  function companyInitials(name) {
    return (name.match(/[\p{L}\p{N}]+/gu) || []).slice(0, 2).map(word => [...word][0]).join("").toUpperCase();
  }
  function companyCards(onboarding = false) {
    return (session.companies || [])
      .map(
        (item) =>
          L.html`<article class="company-card ${company?.id === item.id ? "current" : ""}"><div class="company-card-head"><span class="company-logo">${esc(
            companyInitials(item.name),
          )}</span>${status(item.status)}</div><div><h2>${esc(item.name)}</h2><p>${esc(labels[item.role] || item.role)}${company?.id === item.id ? _t(" · Huidige omgeving") : ""}</p></div><div class="actions">${onboarding && item.role === "admin" && !session.supportSession && ["pending","active"].includes(item.status) ? button(_t("Verder met dit bedrijf"), "continue-company", false, `data-id="${esc(item.id)}"`) : button(canOpenPlanning(item) ? _t("Open planning") : _t("Inrichting bekijken"), "select-company", false, `data-id="${esc(item.id)}" data-planning="${canOpenPlanning(item)}"`)}${!onboarding && item.status === "active" ? button(_t("Beheren"), "select-company", true, `data-id="${esc(item.id)}"`) : ""}${onboarding && item.role !== "admin" ? L.html('<p class="muted">Alleen de bedrijfsbeheerder kan voor dit bedrijf een abonnement afsluiten.</p>') : ""}</div></article>`,
      )
      .join("");
  }
  function bindCompanies() {
    bindAction("new-company", () => newCompany(false,trialStartEntry));
    bindAction("continue-company", (_, node) => chooseCompany(node.dataset.id, false, Boolean(purchasePlanId) || onboardingEntry));
    bindAction("cancel-purchase", () => { clearPurchaseIntent(); navigate("bedrijven"); });
    bindAction("select-company", (_, node) =>
      chooseCompany(node.dataset.id, node.dataset.planning === "true"),
    );
  }

  function extensionContext() { return {api,company,session,esc,date,status,button,field,select,heading,panel,empty,toast,bindAction,render,dialog,labels,roles,modules,navigate,newCompany,platformCompanyDialog,memberDialog,refreshSession,showInvite,packageIncludesModule,companyModules}; }
  function navIcon(id) {
    const paths={overzicht:'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',bedrijven:'M4 21V5h11v16 M8 9h3 M8 13h3 M8 17h3 M15 10h5v11 M3 21h18',bestanden:'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z M14 2v6h6',gebruikers:'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2 M16 3a4 4 0 0 1 0 8 M22 21v-2a4 4 0 0 0-3-3.87 M9 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8',gegevens:'M10 3H4v18h6 M8 12h13 M16 7l5 5-5 5',dataverzoeken:'M14 3H5v18h14V8z M14 3v5h5 M9 12h6 M9 16h4',betaalinstellingen:'M3 6h9 M17 6h4 M3 12h3 M11 12h10 M3 18h10 M18 18h3 M12 4h5v4h-5z M6 10h5v4H6z M13 16h5v4h-5z',abonnement:'M3 5h18v14H3z M3 10h18 M7 15h3',instellingen:'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8 M12 2v3 M12 19v3 M2 12h3 M19 12h3 M5 5l2 2 M17 17l2 2 M5 19l2-2 M17 7l2-2',platform:'M3 21h18 M5 21V3h14v18 M8 7h2 M14 7h2 M8 11h2 M14 11h2 M10 21v-6h4v6',betalingen:'M3 5h18v14H3z M3 10h18 M7 15h3',aanvragen:'M3 5h18v14H3z M3 5l9 7 9-7',support:'M3 14v-3a9 9 0 0 1 18 0v3 M3 12h4v7H3z M17 12h4v7h-4z M21 19c0 3-4 3-9 3'};
    return L.html`<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[id]||paths.gebruikers}"/></svg>`;
  }
  function renderSupportBanner() {
    document.querySelector('#supportSessionBanner')?.remove();
    if(!session?.supportSession)return;
    const support=session.supportSession,banner=document.createElement('div');banner.id='supportSessionBanner';banner.className='support-session-banner';banner.setAttribute('role','status');
    banner.innerHTML=L.html`<div><strong>Supportsessie · alleen lezen · ${esc(company?.name)}</strong><span>${esc(support.actorEmail)} · ${esc(support.targetEmail)} · ${esc(support.projectId||_t('Huidige CWS-toegang'))} · ${esc(support.reason)} · ${esc(_t('Aparte CWS-weergave; geen schermspiegeling.'))} · ${esc(_t('Eindigt om'))} ${new Date(support.expiresAt).toLocaleTimeString(L.locale(),{hour:'2-digit',minute:'2-digit'})}</span></div><button class="button secondary" type="button">Supportsessie beëindigen</button>`;
    document.querySelector('.portal-header').after(banner);banner.querySelector('button').addEventListener('click',async()=>{await fetch('/api/support-sessions',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'end'})});location.href=CWSUI.url('/beheer/?tab=platform');});
  }
  async function dataRequestView(platform=false) {
    if(platform&&!session.isPlatformAdmin)throw new Error(_t('Alleen de platformbeheerder heeft toegang.'));
    if(!platform&&company?.role!=='admin')throw new Error(_t('Alleen een bedrijfsbeheerder kan gegevens exporteren of een verzoek indienen.'));
    const query=new URLSearchParams(location.search),offset=Number(query.get('offset')||0),fileOffset=Number(query.get('fileOffset')||0);
    const [data,files]=await Promise.all([
      api('/api/data-requests?'+new URLSearchParams({...(platform?{scope:'platform'}:{}),offset:String(offset)})),
      platform?Promise.resolve(null):api('/api/files?'+new URLSearchParams({exit:'1',companyId:company.id,limit:'100',offset:String(fileOffset)}))
    ]);
    const kind={export:_t('Hulp bij export'),switch:_t('Overstappen'),delete:_t('Gegevens verwijderen')};
    const requestRows=data.requests.map((r,index)=>L.html`<tr>${platform?L.html`<td><strong>${esc(r.companyName)}</strong><small>${esc(r.createdBy)}</small></td>`:''}<td><strong>${esc(kind[r.type])}</strong><small>${date(r.createdAt)} · ${esc(r.id)}</small><p class="preformatted">${esc(r.description||_t('Geen toelichting'))}</p>${r.outcome?L.html`<p><strong>Terugkoppeling</strong><br>${esc(r.outcome)}</p>`:''}${r.providerFollowup?L.html`<p class="banner warning"><strong>Betaalopvolging</strong><br>${esc(r.providerFollowup)}</p>`:''}</td><td>${status(r.status)}<small>Streefdatum ${date(r.targetAt)}</small>${platform&&r.type==='switch'&&r.activeBilling?L.html('<small>Automatische verlenging nog actief</small>'):''}${r.retrievalUntil?L.html`<small>Gegevens beschikbaar tot minstens ${date(r.retrievalUntil)}</small>`:''}</td><td>${!['completed','withdrawn'].includes(r.status)?button(platform?_t('Bijwerken'):_t('Verzoek intrekken'),platform?'update-data-request':'withdraw-data-request',true,`data-index="${index}"`):''}</td></tr>`).join('');
    const tabName=platform?'dataverzoeken':'gegevens';
    const pages=(current,more,key)=>L.html`<div class="actions">${current?L.html`<a class="button secondary" href="?tab=${tabName}&amp;${key}=${Math.max(0,current-100)}">Vorige pagina</a>`:''}${more?L.html`<a class="button secondary" href="?tab=${tabName}&amp;${key}=${current+100}">Volgende pagina</a>`:''}</div>`;
    const html=heading(platform?_t('Gegevensverzoeken'):_t('Gegevens en vertrek'),platform?_t('Behandel aanvragen voor export, overstappen en verwijdering per bedrijf.'):_t('Neem je bedrijfsgegevens mee en volg een verzoek om hulp, overstappen of verwijdering.'),platform?'':button(_t('Nieuw verzoek'),'new-data-request'))+
      (platform?'':panel(_t('Bedrijfsgegevens downloaden'),_t('Deze mogelijkheid blijft beschikbaar voor bevoegde beheerders na afloop van het abonnement.'),L.html`<div class="panel-body"><p>De JSON-export bevat de planning, beschikbare opgeslagen versies en revisies, bedrijfsgegevens, gebruikersrollen, documentmetadata, auditgegevens, klantzichtbare support en factuur- en contractgegevens.</p><div class="actions"><a class="button" href="/api/company?action=export&amp;companyId=${encodeURIComponent(company.id)}">Bedrijfsexport downloaden (JSON)</a><a class="button secondary" href="?tab=abonnement">Abonnement en facturen</a></div><p class="muted">Download de oorspronkelijke bestanden hieronder afzonderlijk. Een download beëindigt je abonnement niet en verwijdert geen gegevens. Bekijk de <a href="https://www.cws-planning.com/gegevens-en-overstappen/" target="_blank" rel="noopener">afspraken over overstappen en gegevens</a>.</p></div>`)+
      panel(_t('Oorspronkelijke bestanden'),L.text`${files.total} bestanden · pagina ${Math.floor(fileOffset/100)+1}`,files.files.length?L.html`<div class="table-wrap"><table><thead><tr><th>Bestand</th><th>Grootte</th><th></th></tr></thead><tbody>${files.files.map(f=>L.html`<tr><td>${esc(f.name)}<small>${esc(f.projectLabel||'')}</small></td><td>${new Intl.NumberFormat(L.locale()).format(f.sizeBytes)} bytes</td><td><a class="button secondary small" href="/api/files?id=${encodeURIComponent(f.id)}&amp;exit=1&amp;companyId=${encodeURIComponent(company.id)}">Download</a></td></tr>`).join('')}</tbody></table></div>${pages(fileOffset,files.hasMore,'fileOffset')}`:empty(_t('Geen bestanden'),_t('Dit bedrijf heeft geen oorspronkelijke bestanden opgeslagen.'))))+
      panel(_t('Verzoeken en voortgang'),platform?_t('Een statuswijziging registreert de gecontroleerde uitvoering; zij voert zelf geen migratie of verwijdering uit.'):_t('Een exportverzoek, opzegging en verwijderingsverzoek zijn afzonderlijke keuzes.'),data.requests.length?L.html`<div class="table-wrap"><table><thead><tr>${platform?L.html('<th>Bedrijf</th>'):''}<th>Verzoek</th><th>Status en termijn</th><th></th></tr></thead><tbody>${requestRows}</tbody></table></div>${pages(offset,data.hasMore,'offset')}`:empty(_t('Nog geen verzoeken'),platform?_t('Nieuwe klantverzoeken verschijnen hier.'):_t('Je kunt zelfstandig exporteren of een verzoek om ondersteuning indienen.')));
    return {html,bind(){
      bindAction('new-data-request',()=>{
        const requestId=crypto.randomUUID();
        dialog(_t('Nieuw gegevensverzoek'),L.html`${select('type',_t('Soort verzoek'),'export',Object.entries(kind))}<div class="field"><label for="data-request-description">Toelichting</label><textarea id="data-request-description" name="description" maxlength="6000" rows="5" placeholder="Geef aan welke gegevens of hulp je nodig hebt. Deel geen wachtwoorden of bijzondere persoonsgegevens."></textarea></div><label class="check"><input type="checkbox" name="understood" required> Ik begrijp dat dit een verzoek registreert. Er worden nu geen gegevens verwijderd en de automatische verlenging wordt hierdoor niet direct stopgezet.</label><p>Opzeggen kan afzonderlijk onder Abonnement. CWS legt bij een overstap de uitvoering en de termijn om gegevens op te halen vast.</p>`,async(values)=>{await api('/api/data-requests',{method:'POST',body:{action:'create',type:values.type,description:values.description,understood:values.understood==='on',requestId}});await render();toast(_t('Je verzoek is geregistreerd. De voortgang staat in dit overzicht.'));},_t('Verzoek registreren'));
      });
      bindAction('withdraw-data-request',async(event,node)=>{const r=data.requests[Number(node.dataset.index)];if(!confirm(_t('Dit gegevensverzoek intrekken?')))return;await api('/api/data-requests',{method:'POST',body:{action:'withdraw',id:r.id}});await render();toast(_t('Het verzoek is ingetrokken.'));});
      bindAction('update-data-request',(event,node)=>{
        const r=data.requests[Number(node.dataset.index)];
        dialog(_t('Verzoek bijwerken'),L.html`<p><strong>${esc(r.companyName)}</strong> · ${esc(kind[r.type])}</p>${select('status',_t('Status'),r.status,[['requested',_t('Ontvangen')],['processing',_t('In behandeling')],['waiting_customer',_t('Wacht op informatie')],['completed',_t('Afgerond')],['withdrawn',_t('Ingetrokken')]])}<div class="field"><label for="data-request-outcome">Terugkoppeling aan klant</label><textarea id="data-request-outcome" name="outcome" maxlength="6000" rows="5">${esc(r.outcome)}</textarea></div><label class="check"><input type="checkbox" name="confirmed"> Ik heb de uitvoering en het resultaat gecontroleerd. Verplicht bij Afgerond.</label>${r.type==='switch'?L.html`${field('effectiveAt',_t('Feitelijke afrondingsdatum (optioneel; anders nu)'),'','datetime-local')}<label class="check"><input type="checkbox" name="billingReviewed"> Automatische verlenging en de vereiste afrekening zijn gecontroleerd.</label><div class="field"><label for="provider-followup">Openstaande betaalopvolging bij providerstoring</label><textarea id="provider-followup" name="providerFollowup" maxlength="2000" rows="3"></textarea></div><p><a href="?tab=betalingen&amp;companyId=${encodeURIComponent(r.companyId)}">Betaalbeheer van dit bedrijf openen</a>. Een providerstoring wijzigt de echte einddatum niet; leg de noodzakelijke correctie vast.</p>`:''}<p>Bij afronding van een overstap wordt minimaal dertig dagen beschikbaarheid voor het ophalen van gegevens vastgelegd. Registreer een daadwerkelijke verwijdering pas nadat de gegevens, bewaarplichten en back-upkopieën zijn gecontroleerd.</p>`,async values=>{await api('/api/data-requests',{method:'PATCH',body:{id:r.id,status:values.status,outcome:values.outcome,confirmed:values.confirmed==='on',billingReviewed:values.billingReviewed==='on',providerFollowup:values.providerFollowup||'',...(values.effectiveAt?{effectiveAt:new Date(values.effectiveAt).toISOString()}:{})}});await render();toast(_t('De voortgang is bijgewerkt.'));},_t('Voortgang opslaan'));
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
            _t("Jouw bedrijven"),
            onboarding ? _t("Kies je bestaande bedrijf of maak bewust een nieuwe bedrijfsomgeving aan.") : _t("Kies de omgeving waarin je wilt werken. De gegevens blijven per bedrijf gescheiden."),
            session.signupEnabled || session.isPlatformAdmin
              ? button(onboarding && session.companies.length ? _t("Nieuw bedrijf aanmaken") : _t("Bedrijf toevoegen"), "new-company")
              : "",
          ) + purchaseNotice() +
          (session.companies.length
            ? L.html`<div class="grid three">${companyCards(onboarding)}</div>`
            : L.html`<section class="panel">${empty(_t("Welkom bij CWS Planning"), _t("Ben je uitgenodigd? Open de link in je oorspronkelijke uitnodiging en log in met het e-mailadres waarop je die hebt ontvangen."), session.signupEnabled || session.isPlatformAdmin ? button(_t("Mijn bedrijf aanmaken"), "new-company") : "")}</section>`),
        bind: bindCompanies,
      };
    },
    async overzicht() {
      if (!company) return views.bedrijven();
      const detail = await api("/api/company");
      const c = detail.company;
      const modular=modularPackage(c);
      const intro=modular
        ? word("Stem je Gantt-planning af met je projectpartners.","Coordinate your Gantt schedule with project partners.","Stimmen Sie Ihren Gantt-Plan mit Ihren Projektpartnern ab.")
        : _t("Stem projecten, teams en beschikbare uren af vanuit één bedrijfsomgeving.");
      const setupSteps=modular
        ? L.html`<div class="panel-body"><p class="step-label">1 · Bedrijfsgegevens</p><p class="muted">Vul contactgegevens en factuurgegevens aan.</p>
            <p class="step-label">${word("2 · Maak een Gantt-planning","2 · Create a Gantt schedule","2 · Gantt-Plan erstellen")}</p>
            <p class="muted">${word("Maak een project en plan de taken en afhankelijkheden.","Create a project and schedule tasks and dependencies.","Legen Sie ein Projekt an und planen Sie Aufgaben und Abhängigkeiten.")}</p>
            <p class="step-label" data-partner-step>${word("3 · Nodig een partner uit","3 · Invite a partner","3 · Partner einladen")}</p>
            <p class="muted">${word("Kies in Gantt welke taken je deelt. Je partner kan gratis reageren.","Choose which tasks to share in Gantt. Your partner can respond for free.","Wählen Sie in Gantt die Aufgaben aus, die Sie teilen möchten. Ihr Partner kann kostenlos antworten.")}</p></div>`
        : L.html('<div class="panel-body"><p class="step-label">1 · Bedrijfsgegevens</p><p class="muted">Vul contactgegevens en factuurgegevens aan.</p><p class="step-label">2 · Afdelingen en medewerkers</p><p class="muted">Richt afdelingen in bij Instellingen in de planning en geef medewerkers passende rechten.</p><p class="step-label">3 · Projecten en capaciteit</p><p class="muted">Maak je eerste project, plan de fasen en bekijk de beschikbare uren.</p></div>');
      return {
        html:
          heading(
            L.text`Welkom bij ${c.name}`,
            _t("Beheer je organisatie en ga verder met de planning."),
            canOpenPlanning(c) ? L.html`<a class="button" href="/app/">Open planning</a>` : company.role === "admin" ? L.html('<a class="button" href="?tab=abonnement">Abonnement bekijken</a>') : '',
          ) +
          (!canOpenPlanning(c)
            ? L.html`<div class="banner warning"><strong>De planning is nog niet beschikbaar.</strong><p>${company.role === "admin" ? _t('Controleer je abonnement en toegangsperiode om verder te gaan.') : _t('Vraag je bedrijfsbeheerder om de toegang te controleren.')}</p>${company.role === "admin" ? L.html('<a class="button" href="?tab=abonnement" data-tab="abonnement">Abonnement bekijken</a>') : ''}</div>`
            : "") +
          L.html`<section class="portal-welcome-photo"><img src="/assets/website/photos/planning-drawings.webp" width="1600" height="1067" loading="lazy" decoding="async" alt="Twee mensen werken samen aan een technische bouwtekening"><div><span class="eyebrow">Goed werk begint samen</span><h2>Van voorbereiding naar uitvoering.</h2><p>${esc(intro)}</p><a class="inline-link" href="/demo/#video">Bekijk de korte uitleg met geluid</a><small>Stockfotografie · geen klantproject</small></div></section><div class="stats"><div class="stat"><span>Bedrijfsstatus</span><strong>${esc(labels[c.status] || c.status)}</strong><small>Gegevens blijven bij dit bedrijf</small></div><div class="stat"><span>Jouw rol</span><strong style="font-size:23px">${esc(labels[detail.user.role] || detail.user.role)}</strong><small>${esc(detail.user.email)}</small></div><div class="stat"><span>Actieve gebruikers</span><strong>${detail.users ? detail.users.filter((u) => u.active).length : "—"}</strong><small>${c.seatLimit ? L.text`Van ${esc(c.seatLimit)} beschikbare plaatsen` : _t("Beheerd door je organisatie")}</small></div><div class="stat"><span>Modules</span><strong>${visibleModuleCount(c)}</strong><small>Planning en bedrijfsvoering</small></div></div><div class="grid two">${panel(_t("Bedrijfsgegevens"), _t("De basis voor je omgeving"), L.html`<div class="panel-body"><dl class="definition"><dt>Bedrijf</dt><dd>${esc(c.name)}</dd><dt>Contact</dt><dd>${esc(c.contactEmail)}</dd><dt>Pakket</dt><dd>${esc(labels[c.planKey] || c.planKey || _t("Nog niet gekozen"))}</dd><dt>Adres</dt><dd>${esc([c.settings?.address, c.settings?.postalCode, c.settings?.city].filter(Boolean).join(", ") || _t("Nog niet ingevuld"))}</dd></dl>${company.role === "admin" ? L.html('<a class="inline-link" href="?tab=instellingen">Bedrijfsgegevens aanpassen</a>') : ""}</div>`)}${panel(_t("Aan de slag"), _t("Je inrichting in drie stappen"), setupSteps)}</div>`,
        bind: () => {},
      };
    },
    async instellingen() {
      const { company: c, user } = await api("/api/company");
      const s = c.settings || {};
      return {
        html:
          heading(
            _t("Bedrijfsgegevens"),
            _t("Houd de contact- en factuurgegevens van je bedrijf actueel."),
          ) +
          (canStartImport(c,user) ? panel(
            word("Bestaande planning","Existing schedule","Vorhandener Terminplan")+" · "+c.name,
            importFormats()+" "+word("Je controleert de gegevens voordat je ze opslaat.",
              "Review the data before saving.","Prüfen Sie die Daten vor dem Speichern."),
            "",button(_t("Mijn planning importeren"),"import-planning")
          ) : "") +
          panel(
            _t("Organisatie"),
            _t("Alleen beheerders kunnen deze gegevens wijzigen."),
            L.html`<form id="settingsForm" class="panel-body"><div class="form-grid">${field("name", _t("Bedrijfsnaam"), c.name, "text", "required maxlength=140")}${field("displayName", _t("Weergavenaam op rapporten"), s.displayName || c.name, "text", "maxlength=140")}${select("locale", _t("Regio voor datums en getallen"), s.locale || "nl-NL", [["nl-NL",_t("Nederland")],["nl-BE",_t("België")],["en-GB",_t("Verenigd Koninkrijk")],["de-DE",_t("Duitsland")],["fr-FR",_t("Frankrijk")]])}${field("contactEmail", _t("Contactadres"), c.contactEmail, "email", "required")}${field("phone", _t("Telefoon"), s.phone, "tel")}${field("website", _t("Website"), s.website, "url")}${field("address", _t("Adres"), s.address)}${field("postalCode", _t("Postcode"), s.postalCode)}${field("city", _t("Plaats"), s.city)}${select(
              "country",
              _t("Land"),
              s.country || "NL",
              [
                ["NL", _t("Nederland")],
                ["BE", _t("België")],
                ["DE", _t("Duitsland")],
                ["FR", _t("Frankrijk")],
              ],
            )}${field("registrationNumber", _t("KvK- of ondernemingsnummer"), s.registrationNumber)}${field("vatNumber", _t("Btw-nummer"), s.vatNumber)}${field("invoiceEmail", _t("Factuuradres per e-mail"), s.invoiceEmail || c.contactEmail, "email")}${field("accentColor", _t("Bedrijfskleur"), s.accentColor || "#176be8", "color")}</div><div class="form-footer"><button class="button" type="submit">Wijzigingen opslaan</button><p>Afdelingen, kalender en planningsinstellingen beheer je in de planning.</p></div></form>`,
          ) +
          panel(_t("Voorbeeld rapportkop"), _t("Dit voorbeeld volgt de ingevoerde gegevens. Sla op om ze toe te passen."), L.html`<div class="panel-body"><div id="reportHeaderPreview" class="report-header-preview"></div></div>`) +
          panel(
            _t("Bedrijfslogo"),
            _t("Je eigen logo verschijnt in de planning en op afdrukken."),
            L.html`<div class="panel-body logo-settings"><div class="logo-preview">${s.logoFileId ? L.html`<img src="/api/files?id=${encodeURIComponent(s.logoFileId)}&preview=1" alt="Logo van ${esc(c.name)}" width="180" height="88">` : L.html`<span class="company-logo">${esc(companyInitials(c.name))}</span>`}</div><div><div class="actions">${button(_t("Logo toevoegen"), "upload-logo", true)}${s.logoFileId ? button(_t("Logo verwijderen"), "remove-logo", true) : ""}</div><p class="muted">PNG, JPG of WebP, maximaal 2 MB. Het originele bestand blijft in je bedrijfsbestanden.</p><input id="logoInput" type="file" accept="image/png,image/jpeg,image/webp" hidden></div></div>`,
          ) +
          panel(
            _t("Gegevens meenemen"),
            _t("Download de gegevens van dit bedrijf voor eigen archivering."),
            L.html`<div class="panel-body"><a class="button secondary" href="/api/company?action=export&amp;companyId=${encodeURIComponent(c.id)}">Bedrijfsgegevens exporteren</a></div>`,
          ),
        bind: () => {
          const reportPreview=()=>{const v=Object.fromEntries(new FormData($("#settingsForm")));const node=$("#reportHeaderPreview");node.style.borderColor=/^#[0-9a-f]{6}$/i.test(v.accentColor)?v.accentColor:'#176be8';node.innerHTML=L.html`<div class="report-brand">${s.logoFileId?L.html`<img src="/api/files?id=${encodeURIComponent(s.logoFileId)}&preview=1" alt="Bedrijfslogo">`:''}<div><strong>${esc(v.displayName||v.name)}</strong><span>${esc([v.address,v.postalCode,v.city].filter(Boolean).join(' · '))}</span><span>${esc([v.phone,v.contactEmail,v.website].filter(Boolean).join(' · '))}</span></div></div><div class="report-caption"><strong>Projectplanning</strong><span>${esc(new Date().toLocaleDateString(L.locale()))}</span></div>`;};
          $("#settingsForm").addEventListener('input',reportPreview);reportPreview();
          bindImportStart(c,user);
          bindAction("upload-logo", () => $("#logoInput").click());
          bindAction("remove-logo", async () => {
            await api("/api/company", {method:"PATCH", body:{settings:{logoFileId:""}}});
            await refreshSession(); await render(); toast(_t("Bedrijfslogo verwijderd."));
          });
          $("#logoInput").addEventListener("change", async event => {
            const file = event.target.files?.[0];
            if (!file) return;
            try {
              if (!/^image\/(png|jpeg|webp)$/.test(file.type) || file.size > 2 * 1024 * 1024) throw new Error(_t("Kies een PNG, JPG of WebP van maximaal 2 MB."));
              toast(_t("Logo wordt opgeslagen…"));
              const result = await api(`/api/files?name=${encodeURIComponent(file.name)}`, {method:"POST",body:file,headers:{"Content-Type":file.type}});
              await api("/api/company", {method:"PATCH",body:{settings:{logoFileId:result.file.id}}});
              await refreshSession(); await render(); toast(_t("Bedrijfslogo opgeslagen."));
            } catch (error) { toast(error.message); }
          });
          $("#settingsForm").addEventListener("submit", async (event) => {
            event.preventDefault();
            const form=event.currentTarget,saved=formValues(form);
            const btn = form.querySelector("button");
            btn.disabled = true;
            form.setAttribute("aria-busy","true");
            try {
              const { name, contactEmail, ...settings } = Object.fromEntries(
                new FormData(event.currentTarget),
              );
              await api("/api/company", {
                method: "PATCH",
                body: { name, contactEmail, settings },
              });
              await refreshSession();
              rememberFormValues(saved);
              toast(_t("Bedrijfsgegevens opgeslagen."));
            } catch (error) {
              toast(error.message);
            } finally {
              btn.disabled = false;
              form.removeAttribute("aria-busy");
            }
          });
        },
      };
    },
    async gebruikers() {
      const [usersData, invites] = await Promise.all([
        api("/api/users?access=planning"),
        api("/api/invitations"),
      ]);
      const users = usersData.users || [];
      const t=window.CWSProjectText;
      const {projects,departments,grants}=usersData.access;
      const projectNames=new Map(projects.map(p=>[p.id,[p.nr||p.id,p.name].filter((v,i,a)=>v&&a.indexOf(v)===i).join(" · ")]));
      const deptNames=new Map(departments.map(d=>[d.id,d.name]));
      const options=map=>[...map].sort((a,b)=>a[1].localeCompare(b[1],L.get(),{numeric:true}));
      const deptLabel=ids=>(ids||[]).map(id=>deptNames.get(id)||id).join(", ");
      const scope=g=>g.scopeKind==="departments"?deptLabel(g.departmentIds):t(g.scopeKind==="own"?"scopeOwn":"scopeProject");
      const byEmail=new Map();
      for(const grant of grants){
        const key=grant.email.toLowerCase();
        if(!byEmail.has(key))byEmail.set(key,[]);
        byEmail.get(key).push(grant);
      }
      const userRows=users.map((u,i)=>{
        const guest=u.accessScope==="projects";
        const staffScope=u.role==="afdelingsplanner"?t("assigned")+" · "+deptLabel(u.departmentIds):t("allDepartments");
        const entries=[];
        if(u.active&&!guest)entries.push({company:true,departments:u.role==="afdelingsplanner"?u.departmentIds:null,
          html:L.html`<strong>${esc(t("allProjects"))}</strong><small>${esc(t("companyRole"))} · ${esc(staffScope)}</small>`});
        if(u.active)for(const g of byEmail.get(u.email.toLowerCase())||[]){
          entries.push({project:g.projectId,departments:g.scopeKind==="project"?null:g.departmentIds,
            html:L.html`<strong>${esc(projectNames.get(g.projectId)||g.projectId)}</strong><small>${esc(t(g.role))} · ${esc(scope(g))}${g.expiresAt?" · "+esc(_t("Geldig tot"))+" "+date(g.expiresAt):""}</small>`});
        }
        const role=guest?"projects":u.role;
        const html=L.html`<tr data-user-search="${esc([u.email,u.displayName,u.display_name].join(" ").toLowerCase())}" data-role="${esc(role)}" data-active="${u.active?"1":"0"}">
          <td><strong>${esc(u.displayName||u.display_name||u.email)}</strong><small>${esc(u.email)}</small></td>
          <td>${esc(guest?t("projectGuest"):labels[u.role]||u.role)}</td><td>${status(u.active?"active":"paused")}</td>
          <td>${entries.map(item=>L.html`<div data-grant>${item.html}</div>`).join("")||esc(t(u.active?"noProjects":"noAccess"))}</td>
          <td>${u.lastSeenAt?date(u.lastSeenAt):_t("Nog niet vastgelegd")}</td>
          <td>${button(_t("Aanpassen"),"edit-user",true,`data-index="${i}"`)}</td></tr>`;
        return {entries,html};
      });
      const rows=userRows.map(row=>row.html).join("");
      const inviteStamp=value=>value?new Date(value).toLocaleString(L.locale(),{dateStyle:'medium',timeStyle:'short'}):'—';
      const inviteRows = (invites.invitations || [])
        .map(
          (i) =>
            L.html`<tr><td><strong>${esc(i.displayName || i.email)}</strong><small>${esc(i.email)}</small><small>${esc(t("sender"))} ${esc(i.initialOwner?'CWS Planning':i.createdBy||'—')}</small><small>${esc(t("requestedOn"))} <time datetime="${esc(i.createdAt)}">${esc(inviteStamp(i.createdAt))}</time></small></td><td>${esc(i.projectId?t(i.projectRole):labels[i.role]||i.role)}<small>${esc(i.projectId?(projectNames.get(i.projectId)||i.projectId)+" · "+scope(i):t("totalCompany")+" · "+(deptLabel(i.departmentIds)||t("allDepartments")))}</small></td><td>${status(i.status==="pending"&&i.expired?"expired":i.status)}<small>${esc(t("mail"))} · ${esc(t(i.deliveryStatus||"notSent"))}</small></td><td><time datetime="${esc(i.expiresAt)}">${esc(inviteStamp(i.expiresAt))}</time></td><td>${i.status === "pending" ? `${button(_t("Opnieuw uitnodigen"), "resend-invite", true, `data-id="${esc(i.id)}"`)} ${button(_t("Intrekken"), "revoke-invite", true, `data-id="${esc(i.id)}"`)}` : ""}</td></tr>`,
        )
        .join("");
      return {
        html:
          heading(
            _t("Gebruikers en uitnodigingen"),
            _t("Geef iedere medewerker de toegang die bij het werk past."),
            button(_t("Medewerker uitnodigen"), "invite-user"),
          ) +
          (!invites.emailConfigured
            ? L.html('<div class="banner warning">Uitnodigingen zijn beschikbaar via een persoonlijke link. Automatische e-mailverzending wordt actief zodra de verzendinstellingen zijn gekoppeld.</div>')
            : "") +
          panel(
            _t("Gebruikers"),
            L.text`${users.filter((u) => u.active).length} actief${company.seatLimit ? L.text` · limiet ${company.seatLimit}` : ""}`,
            L.html`<div class="filter-bar">${field("userSearch",_t("Zoek naam of e-mailadres"),"","search")}${select("userRole",_t("Rol"),"",[["",_t("Alle rollen")],...roles,["projects",t("projectGuest")]])}${select("userStatus",_t("Status"),"",[["",_t("Alle statussen")],["1",_t("Actief")],["0",_t("Gepauzeerd")]])}</div><div class="filter-bar">${select("accessProject",t("project"),"",[["",t("totalCompany")],...options(projectNames)])}${select("accessDepartment",t("department"),"",[["",t("allDepartments")],...options(deptNames)])}<div role="status" id="accessCount"></div></div><div class="table-wrap"><table id="companyUsersTable"><thead><tr><th>Medewerker</th><th>Rol</th><th>Status</th><th>${esc(t("accessHeading"))}</th><th>Laatste activiteit</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>`,
          ) +
          panel(
            _t("Uitnodigingen"),
            _t("Iedere uitnodiging is persoonlijk en tijdelijk geldig."),
            inviteRows
              ? L.html`<div class="table-wrap"><table id="companyInvitationsTable"><thead><tr><th>Medewerker</th><th>Rol</th><th>Status</th><th>${esc(t("linkExpiry"))}</th><th></th></tr></thead><tbody>${inviteRows}</tbody></table></div>`
              : empty(
                  _t("Nog geen uitnodigingen"),
                  _t("Nodig een medewerker uit om samen te plannen."),
                ),
          ),
        bind: () => {
          const filterUsers=()=>{
            const q=$("#field-userSearch").value.trim().toLowerCase(),r=$("#field-userRole").value,a=$("#field-userStatus").value;
            const project=$("#field-accessProject").value,dept=$("#field-accessDepartment").value;
            let count=0;
            document.querySelectorAll('#companyUsersTable tbody tr').forEach((row,i)=>{
              let matches=false;
              row.querySelectorAll("[data-grant]").forEach((node,j)=>{
                const g=userRows[i].entries[j];
                node.hidden=Boolean((project&&!g.company&&project!==g.project)||(dept&&g.departments!==null&&!g.departments?.includes(dept)));
                if(!node.hidden)matches=true;
              });
              row.hidden=Boolean((q&&!row.dataset.userSearch.includes(q))||(r&&row.dataset.role!==r)||(a&&row.dataset.active!==a)||((project||dept)&&!matches));
              if(!row.hidden)count++;
            });
            $("#accessCount").textContent=count?t("matches")+" · "+count:t("noResults");
          };
          ["userSearch","userRole","userStatus","accessProject","accessDepartment"].forEach(id=>$("#field-"+id).addEventListener("input",filterUsers));
          filterUsers();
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
            if (!confirm(_t("Deze uitnodiging intrekken?"))) return;
            await api("/api/invitations", {
              method: "POST",
              body: { action: "revoke", id: node.dataset.id },
            });
            await render();
            toast(_t("Uitnodiging ingetrokken."));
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
            _t("Bestanden"),
            _t("Documenten van deze bedrijfsomgeving, beveiligd opgeslagen."),
            company.role !== "viewer"
              ? button(_t("Bestand toevoegen"), "upload-file")
              : "",
          ) +
          panel(
            _t("Bedrijfsdocumenten"),
            _t("Alleen gebruikers van dit bedrijf hebben toegang."),
            files.length
              ? L.html`<div class="table-wrap"><table><thead><tr><th>Bestand</th><th>Grootte</th><th>Toegevoegd</th><th></th></tr></thead><tbody>${files.map((f) => L.html`<tr><td><strong>${esc(f.name || f.fileName || f.file_name)}</strong><small>${esc(f.contentType || f.content_type || "")}</small></td><td>${(Number(f.size || f.sizeBytes || f.size_bytes || 0) / 1024).toLocaleString(L.locale(), { maximumFractionDigits: 0 })} kB</td><td>${date(f.createdAt || f.created_at)}</td><td><a class="button secondary small" href="/api/files?id=${encodeURIComponent(f.id)}">Downloaden</a> ${company.role === "admin" ? button(_t("Verwijderen"), "delete-file", true, `data-id="${esc(f.id)}"`) : ""}</td></tr>`).join("")}</tbody></table></div>`
              : empty(
                  _t("Je documenten op één plek"),
                  _t("Voeg projectdocumenten of bedrijfsbestanden toe."),
                ),
          ) +
          L.html`<input id="fileInput" type="file" hidden>`,
        bind: () => {
          bindAction("upload-file", () => $("#fileInput").click());
          $("#fileInput").addEventListener("change", async (event) => {
            const file = event.target.files?.[0];
            if (!file) return;
            try {
              toast(_t("Bestand wordt opgeslagen…"));
              await api(`/api/files?name=${encodeURIComponent(file.name)}`, {
                method: "POST",
                body: file,
                headers: {
                  "Content-Type": file.type || "application/octet-stream",
                },
              });
              await render();
              toast(_t("Bestand opgeslagen."));
            } catch (error) {
              toast(error.message);
            }
          });
          bindAction("delete-file", async (_, node) => {
            if (!await window.CWSDelete.ask({kind:"file",name:files.find(file=>file.id===node.dataset.id)?.name,message:_t("Dit bestand definitief verwijderen?")})) return;
            await api(`/api/files?id=${encodeURIComponent(node.dataset.id)}`, {
              method: "DELETE",
            });
            await render();
            toast(_t("Bestand verwijderd."));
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
          paymentNotice = _t("Deze betaalverwijzing is niet beschikbaar voor het gekozen bedrijf. Hieronder staan het abonnement en de facturen van je huidige bedrijfsomgeving.");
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
      const manageModules=modularPackage(company)&&company.role==="admin"&&!session.supportSession&&hasPlanningAccess(company);
      const modulesLink="/app/?"+new URLSearchParams({app:"instellingen",settings:"modules",expectedCompany:company.id,lang:L.get()});
      const currentPlanName = overview.paymentAgreement?.planName || subscription?.plan?.name || subscription?.planName || subscription?.plan_name
        || plans.find(plan => plan.id === currentPlanKey)?.name || labels[currentPlanKey] || currentPlanKey || _t("Nog niet gekozen");
      const invoices = overview.invoices || [];
      const orders = overview.orders || [];
      return {
        html:
          heading(
            _t("Abonnement en facturen"),
            _t("Bekijk je pakket, betalingen en facturen."),
            button(_t("Vernieuwen"), "refresh-billing", true) + button(_t("Betaalgegevens controleren"), "reconcile-billing", true),
          ) +
          trialPanel(company) +
          (paymentNotice ? L.html`<div class="banner" role="status">${esc(paymentNotice)}</div>` : "") +
          (order ? L.html`<div class="banner ${order.mode === "live" && order.fulfillmentStatus === "fulfilled" ? "success" : ""}"><strong>${order.mode === "test" ? _t("TEST · ") : ""}Betaalstatus: ${esc(labels[order.status] || order.status)}</strong><p>${esc(fulfillmentText(order))}</p>${paymentResult.refreshError ? L.html`<p class="form-error">De providercontrole kon niet worden afgerond: ${esc(paymentResult.refreshError.message || paymentResult.refreshError.code || _t("Controle tijdelijk niet beschikbaar"))}. Vernieuw de status later.</p>` : ""}<div class="actions"><a class="button secondary" href="${esc(paymentStatusHref(order.id))}">Betaalstatus bekijken</a>${order.mode === "live" && order.status === "paid" && ["fulfilled","subscription_pending"].includes(order.fulfillmentStatus) && hasPlanningAccess(company) ? L.html('<a class="button" href="/app/">Open mijn planning</a>') : ''}</div></div>` : "") +
          (!catalog.checkoutAvailable ? L.html('<div class="banner warning"><strong>Abonnement aanvragen</strong><p>Online afrekenen wordt beschikbaar zodra de tarieven en betaalinstellingen zijn vastgesteld. Je bedrijfsomgeving blijft bewaard.</p></div>') : "") +
          panel(
            _t("Je abonnement"),
            overview.mode === "test"
              ? _t("Testomgeving · er worden geen live betalingen verwerkt.")
              : _t("Abonnement voor deze bedrijfsomgeving"),
            L.html`<div class="panel-body"><dl class="definition"><dt>Pakket</dt><dd>${esc(displayPlanName(currentPlanName))}</dd><dt>Status</dt><dd>${status(subscription?.status || overview.billingStatus || company.billingStatus || company.status)}</dd><dt>Toegang tot</dt><dd>${date(overview.accessUntil || subscription?.accessUntil || subscription?.currentPeriodEnd || subscription?.current_period_end || company.accessUntil)}</dd></dl>${subscription && !["canceled", "cancelled"].includes(subscription.status) ? button(_t("Abonnement opzeggen"), "cancel-subscription", true) : ""}</div>`,
          ) +
          paymentAgreementPanel(overview.paymentAgreement) +
          (manageModules?L.html`<div class="banner"><a class="button secondary" href="${esc(modulesLink)}">${esc(word("Abonnement en modules","Subscription and modules","Abonnement und Module"))}</a></div>`:"") +
          (plans.length && !(manageModules&&subscription&&!["canceled","cancelled","expired"].includes(subscription.status))
            ? L.html`<h2 class="company-list-heading">Beschikbare pakketten</h2><div class="grid two">${plans.map((p) => L.html`<article class="plan-card"><h3>${esc(displayPlanName(p.name))}</h3><div class="plan-price">${euro(p.amountCents)} <small>excl. btw / ${p.interval === "year" ? _t("jaar") : _t("maand")}</small></div><p>${esc(p.seatLimit || "—")} accounts per bedrijfsomgeving · ${p.paymentType === "oneoff" ? _t("Eenmalig vooruitbetalen") : p.interval === "year" ? _t("Automatische jaarlijkse verlenging") : _t("Automatische maandelijkse verlenging")}</p>${catalog.checkoutAvailable && p.enabled && Number.isSafeInteger(p.amountCents) && p.amountCents > 0 ? L.html`<a class="button" href="${esc(checkoutHref(company.id,p.id))}">Pakket kiezen</a>` : L.html`<p class="muted">Momenteel niet beschikbaar om af te sluiten.</p>`}</article>`).join("")}</div>`
            : "") +
          panel(_t("Factuurgegevens"), _t("Deze gegevens gelden voor toekomstige betalingen. Uitgegeven facturen en bestaande bestellingen blijven behouden."), L.html`<form id="billingProfileForm" class="panel-body"><div class="form-grid">${field("billingName",_t("Factuurnaam"),billing.name||company.name,"text","required maxlength=140")}${field("billingEmail",_t("Factuur-e-mail (optioneel)"),billing.email||company.contactEmail,"email")}${field("billingAddress",_t("Adres"),billing.addressLine||"","text","required")}${field("billingPostalCode",_t("Postcode"),billing.postalCode||"","text","required")}${field("billingCity",_t("Plaats"),billing.city||"","text","required")}${select("billingCountry",_t("Land"),billing.country||"NL",[["NL",_t("Nederland")],["BE",_t("België")],["DE",_t("Duitsland")],["FR",_t("Frankrijk")]])}${field("billingVatId",_t("Btw-nummer"),billing.vatId||"")}${field("billingRegistrationId",_t("KvK- of ondernemingsnummer"),billing.registrationId||"")}</div><div class="form-footer"><button class="button" type="submit">Factuurgegevens opslaan</button></div></form>`) +
          panel(_t("Facturen"), _t("Download de facturen van dit bedrijf. Aangeboden aan de maildienst bevestigt nog geen inboxontvangst."), invoiceTable(invoices)) +
          panel(_t("Betalingen"), _t("De status wordt bij de betaalprovider gecontroleerd."), orderTable(orders)),
        bind: () => {
          bindAction('request-trial-extension',requestTrialExtension);
          $('#billingProfileForm').addEventListener('submit',async e=>{
            e.preventDefault();
            const form=e.currentTarget,b=form.querySelector('button'),saved=formValues(form);
            b.disabled=true;form.setAttribute('aria-busy','true');
            const v=Object.fromEntries(new FormData(form));
            try{
              await api('/api/billing/profile',{method:'PUT',body:{billing:{name:v.billingName,email:v.billingEmail,addressLine:v.billingAddress,postalCode:v.billingPostalCode,city:v.billingCity,country:v.billingCountry,vatId:v.billingVatId,registrationId:v.billingRegistrationId}}});
              // Only the submitted snapshot is saved. Edits made while the
              // request was pending remain dirty and cannot be lost to reload.
              rememberFormValues(saved);
              toast(_t('Factuurgegevens opgeslagen voor toekomstige betalingen.'));
            }catch(error){toast(error.message);}finally{b.disabled=false;form.removeAttribute('aria-busy');}
          });
          bindAction("refresh-billing", render);
          bindAction("reconcile-billing", () => reconcileBilling());
          bindInvoiceMail();
          bindAction("cancel-subscription", async () => {
            if (
              !confirm(
                _t("Het abonnement opzeggen? De toegang blijft behouden tot het einde van de betaalde periode."),
              )
            )
              return;
            await api("/api/billing/subscription", {
              method: "POST",
              body: { action: "cancel", confirm: "CANCEL_SUBSCRIPTION" },
            });
            await render();
            toast(_t("Opzegging verwerkt."));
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
            _t("Platformbeheer"),
            _t("Beheer de bedrijven die CWS Planning gebruiken."),
            button(_t("Bedrijf toevoegen"), "platform-create"),
          ) +
          L.html`<div class="stats">${[
            [_t("Bedrijven"), result.summary.total],
            [_t("Actief"), result.summary.active],
            [_t("In afwachting"), result.summary.pending],
            [_t("Gepauzeerd"), result.summary.paused],
          ]
            .map(
              ([label, count]) =>
                L.html`<div class="stat"><span>${label}</span><strong>${count}</strong></div>`,
            )
            .join("")}</div>` +
          panel(
            _t("Alle bedrijven"),
            _t("Toegang, gebruikers en pakket per organisatie."),
            L.html`<div class="table-wrap"><table><thead><tr><th>Bedrijf</th><th>Status</th><th>Gebruikers</th><th>Pakket</th><th></th></tr></thead><tbody>${result.companies.map((c, i) => L.html`<tr><td><strong>${esc(c.name)}</strong><small>${esc(c.contactEmail)}</small></td><td>${status(c.status)}</td><td>${c.activeUsers}${c.seatLimit ? ` / ${c.seatLimit}` : ""}<small>${c.pendingInvites} uitnodigingen</small></td><td>${esc(c.planKey || "—")}</td><td>${button(_t("Beheren"), "platform-edit", true, `data-index="${i}"`)}</td></tr>`).join("")}</tbody></table></div>`,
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
      return {html:heading(_t("Betaalbeheer"), _t("Bekijk abonnementen, controleer betalingen en download facturen per bedrijf.")) +
        panel(_t("Bedrijfsomgeving"), _t("Dit overzicht verandert je geselecteerde planningsbedrijf niet."), L.html`<div class="panel-body">${select("billingCompany", _t("Bedrijf"), selectedId, [["", _t("Alle bedrijven")], ...companiesData.companies.map(c => [c.id,c.name])])}${selectedId ? L.html`<div class="actions" style="margin-top:16px">${button(_t("Betaalgegevens controleren"), "admin-reconcile", true)}</div>` : ""}</div>`) +
        panel(_t("Abonnementen"), selected?.name || _t("De laatst gewijzigde abonnementen"), subscriptions.length ? L.html`<div class="table-wrap"><table><thead><tr><th>Bedrijf / pakket</th><th>Status</th><th>Toegang tot</th><th>Volgende betaling</th><th></th></tr></thead><tbody>${subscriptions.map(s=>L.html`<tr><td><strong>${esc(s.companyName)}</strong><small>${esc(s.plan?.name)}${s.mode === "test" ? _t(" · TEST") : ""}</small></td><td>${status(s.status)}</td><td>${date(s.accessUntil)}</td><td>${date(s.nextPaymentDate)}</td><td>${selectedId && s.status !== "canceled" ? button(_t("Opzeggen"), "admin-cancel", true) : L.html`<a class="inline-link" href="?tab=betalingen&amp;companyId=${encodeURIComponent(s.companyId)}">Bekijken</a>`}</td></tr>`).join("")}</tbody></table></div>` : empty(_t("Nog geen abonnementen"), _t("Abonnementen verschijnen zodra de betaling en de inrichting zijn verwerkt."))) +
        (selectedId ? panel(_t("Facturen"), _t("Facturen van ") + (selected?.name || _t("dit bedrijf")), invoiceTable(result.invoices || [])) : "") +
        panel(_t("Betalingen"), selectedId ? _t("Betaalgeschiedenis van dit bedrijf") : L.text`De ${result.limit || 200} meest recente betalingen`, orderTable(result.orders || [], !selectedId, true)),
        bind:()=>{
          $("#field-billingCompany").addEventListener("change", event=>{const url=new URL(location.href);if(event.target.value)url.searchParams.set("companyId",event.target.value);else url.searchParams.delete("companyId");history.pushState({},"",url);render();});
          bindAction("admin-reconcile",()=>reconcileBilling(selectedId));
          bindInvoiceMail(selectedId);
          bindAction("admin-cancel",async()=>{if(!confirm(L.text`Het abonnement van ${selected?.name || _t("dit bedrijf")} opzeggen? De betaalde toegangstermijn blijft behouden.`))return;await api("/api/billing/admin",{method:"POST",body:{companyId:selectedId,action:"cancel",confirm:"CANCEL_SUBSCRIPTION"}});await render();toast(_t("Opzegging verwerkt."));});
        }};
    },
    async aanvragen() {
      const entry=new URL(location.href),query=new URLSearchParams();
      for(const key of ['after','trialAfter'])if(entry.searchParams.has(key))query.set(key,entry.searchParams.get(key));
      const result = await api("/api/enquiries"+(query.size?'?'+query:''));
      const pages=key=>{
        const link=(cursor,label)=>{
          const url=new URL(entry);
          if(cursor)url.searchParams.set(key,cursor);else url.searchParams.delete(key);
          return L.html`<a class="button secondary" href="${esc(url.pathname+url.search)}">${esc(label)}</a>`;
        };
        return L.html`<div class="actions">${query.has(key)?link('',word('Eerste pagina','First page','Erste Seite')):''}${result.next?.[key]?link(result.next[key],word('Volgende pagina','Next page','Nächste Seite')):''}</div>`;
      };
      const mailLabels={
        sent:word('Aangeboden aan maildienst','Accepted by mail service','Vom Maildienst angenommen'),
        sending:word('Verzending niet bevestigd','Sending unconfirmed','Versand unbestätigt'),
        failed:labels.failed,not_configured:word('Mail niet ingesteld','Mail not configured','Mail nicht eingerichtet'),
        suppressed:word('Herhaalde mail overgeslagen','Repeat email skipped','Wiederholung übersprungen')
      };
      const moment=value=>value?new Date(value).toLocaleString(L.locale(),{dateStyle:'medium',timeStyle:'short'}):'—';
      const demoSummary=access=>!access?'—':access.status==='grant_issued'
        ?word('Activering niet bevestigd','Activation unconfirmed','Aktivierung unbestätigt')
        :L.html`${status(access.status)}<small>${esc(mailLabels[access.mailStatus]||'—')}</small>`;
      const rows = result.enquiries || [],trialRegistrations=result.trialRegistrations||[];
      const trialWords=({en:['Registered trial workspaces','Contact / company','Registered','Start','End','Status','Workspace','Only the confirmed workspace trial dates are shown here. A short demo sign-in grant is not a trial activation.'],de:['Registrierte Testbereiche','Kontakt / Unternehmen','Registriert','Beginn','Ende','Status','Unternehmensbereich','Hier stehen die bestätigten Testdaten des Unternehmensbereichs. Ein kurzlebiger Demo-Anmeldelink ist keine Testaktivierung.']})[L.get()]||['Geregistreerde proefomgevingen','Contact / bedrijf','Aangemeld','Begin','Einde','Status','Bedrijfsomgeving','Hier staan de vastgelegde proefdatums van de bedrijfsomgeving. Een korte demo-inloglink is geen activering van een proefperiode.'];
      const trialPanel=panel(trialWords[0],trialWords[7],trialRegistrations.length?L.html`<div class="table-wrap"><table data-trial-registrations><thead><tr>${trialWords.slice(1,6).map(word=>L.html`<th>${esc(word)}</th>`).join('')}<th></th></tr></thead><tbody>${trialRegistrations.map(row=>L.html`<tr data-trial-company="${esc(row.companyId)}"><td><strong>${esc(row.company)}</strong><small>${esc(row.contactName)} · ${esc(row.contactEmail)}</small></td><td>${date(row.createdAt)}</td><td>${date(row.trial.startsAt)}</td><td>${date(row.trial.endsAt)}</td><td>${status(row.trial.status)}</td><td><a href="?tab=platform&amp;company=${encodeURIComponent(row.companyId)}&amp;section=modules">${esc(trialWords[6])}</a></td></tr>`).join('')}</tbody></table></div>`:empty(trialWords[0],_t('Nog geen aanvragen')));
      return {
        html:
          heading(
            _t("Aanvragen"),
            _t("Contact- en demonstratieaanvragen vanaf de website."),
          ) +trialPanel+pages('trialAfter')+
          panel(
            _t("Binnengekomen aanvragen"),
            L.text`${rows.length} aanvragen`,
            rows.length
              ? L.html`<div class="table-wrap"><table data-enquiry-list><thead><tr><th>Naam / bedrijf</th><th>Onderwerp</th><th>Ontvangen</th><th>Status</th><th>Demo</th><th>${esc(trialWords[3])}</th><th>${esc(trialWords[4])}</th><th></th></tr></thead><tbody>${rows.map((r, i) => L.html`<tr><td><strong>${esc(r.name)}</strong><small>${esc(r.company)} · ${esc(r.email)}</small></td><td>${esc(r.interest || _t("Contact"))}</td><td>${date(r.createdAt)}</td><td>${status(r.status)}</td><td>${demoSummary(r.demoAccess)}</td><td>${moment(r.demoAccess?.startsAt)}</td><td>${moment(r.demoAccess?.endsAt)}</td><td>${button(_t("Bekijken"), "view-enquiry", true, `data-index="${i}"`)}</td></tr>`).join("")}</tbody></table></div>`
              : empty(
                  _t("Nog geen aanvragen"),
                  _t("Aanvragen via het contactformulier verschijnen hier."),
                ),
          )+pages('after'),
        bind: () =>
          bindAction("view-enquiry", (_, node) => {
            const item = rows[Number(node.dataset.index)];
            dialog(
              _t("Aanvraag van ") + item.name,
              L.html`<p>${esc(item.company)} · <a href="mailto:${esc(item.email)}">${esc(item.email)}</a></p><p class="preformatted">${esc(item.message)}</p>${item.demoAccess?L.html`<p>Demo · ${demoSummary(item.demoAccess)}</p><p>${esc(trialWords[3])} · ${moment(item.demoAccess.startsAt)}<br>${esc(trialWords[4])} · ${moment(item.demoAccess.endsAt)}</p>`:''}${select(
                "status",
                _t("Afhandeling"),
                item.status,
                [
                  ["new", _t("Nieuw")],
                  ["contacted", _t("In behandeling")],
                  ["closed", _t("Afgerond")],
                ],
              )}`,
              async (value) => {
                await api("/api/enquiries", {
                  method: "PATCH",
                  body: { id: item.id, status: value.status },
                });
                await render();
                toast(_t("Aanvraag bijgewerkt."));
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
            _t("Betaalinstellingen"),
            _t("Stel de verkoopgegevens en tarieven vast voordat online afrekenen beschikbaar wordt."),
          ) +
          L.html`<div class="banner"><strong>${esc(data.runtime?.mode === "live" ? _t("Live betaalomgeving") : _t("Betaalomgeving"))}</strong><p>${data.runtime?.ready || data.checkoutAvailable ? _t("De betaalverbinding is geconfigureerd.") : _t("Controleer de accountkoppeling, verkoopgegevens en goedgekeurde tarieven voor activering.")}</p></div>` +
          panel(
            _t("Verkoper en factuurgegevens"),
            _t("Deze gegevens verschijnen in de betaalroute en op facturen."),
            L.html`<form id="billingSettingsForm" class="panel-body"><div class="form-grid">${field("legalName", _t("Bedrijfsnaam verkoper"), seller.legalName, "text", "required")}${field("email", _t("Contactadres verkoper"), seller.email, "email", "required")}${field("addressLine", _t("Adres"), seller.addressLine, "text", "required")}${field("postalCode", _t("Postcode"), seller.postalCode, "text", "required")}${field("city", _t("Plaats"), seller.city, "text", "required")}${select(
              "country",
              _t("Land"),
              seller.country || "NL",
              [
                ["NL", _t("Nederland")],
                ["BE", _t("België")],
                ["DE", _t("Duitsland")],
                ["FR", _t("Frankrijk")],
              ],
            )}${field("registrationId", _t("Registratienummer"), seller.registrationId)}${field("vatId", _t("Btw-nummer"), seller.vatId)}${field("taxPercent", _t("Btw-percentage"), Number(config.taxRateBps ?? 2100) / 100, "number", 'min="0" max="100" step="0.01" required')}${field("termsVersion", _t("Versie verkoopvoorwaarden"), config.termsVersion || "", "text", "required")}</div><h3>Abonnementen</h3><p class="muted">Bedragen zijn exclusief btw. Alleen ingeschakelde pakketten worden aangeboden.</p><div id="planEditors" class="grid">${(plans.length
              ? plans
              : [
                  {
                    id: _t("maand"),
                    name: _t("CWS Planning maandelijks"),
                    interval: "month",
                    paymentType: "recurring",
                    amountCents: null,
                    seatLimit: 5,
                    moduleIds: ["*"],
                    enabled: false,
                  },
                  {
                    id: _t("jaar"),
                    name: _t("CWS Planning jaarlijks"),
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
                  L.html`<section class="plan-card" data-plan="${i}" data-plan-id="${esc(p.id)}"><div class="form-grid">${field(`planName${i}`, _t("Pakketnaam"), p.name, "text", "required")}${field(`planAmount${i}`, _t("Bedrag excl. btw (€)"), p.amountCents == null ? "" : (p.amountCents / 100).toFixed(2), "number", 'min="0.01" step="0.01"')}${select(
                    `planInterval${i}`,
                    _t("Periode"),
                    p.interval,
                    [
                      ["month", _t("Maand")],
                      ["year", _t("Jaar")],
                    ],
                  )}${select(`planType${i}`, _t("Betaalwijze"), p.paymentType, [
                    ["recurring", _t("Automatisch terugkerend")],
                    ["oneoff", _t("Eenmalig vooruit")],
                  ])}${field(`planSeats${i}`, _t("Aantal accounts per bedrijf"), p.seatLimit || 5, "number", 'min="1" max="100000" required')}</div><label class="check"><input type="checkbox" name="planEnabled${i}"${p.enabled ? " checked" : ""}> Dit pakket aanbieden</label></section>`,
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
              type.querySelector('option[value="recurring"]').textContent = interval.value === "year" ? _t("Automatisch jaarlijks") : _t("Automatisch maandelijks");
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
                toast(_t("Betaalinstellingen opgeslagen."));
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
    const fields = L.html`<div class="form-grid">${field("displayName", _t("Naam"), user?.displayName || user?.display_name || "", "text", "required maxlength=100")}${field("email", _t("E-mailadres"), user?.email || "", "email", `required ${existing ? "readonly" : ""}`)}${select("role", _t("Rol"), user?.role || "planner", roles)}${
      existing
        ? select("active", _t("Toegang"), user.active ? "1" : "0", [
            ["1", _t("Actief")],
            ["0", _t("Gepauzeerd")],
          ])
        : ""
    }<p id="roleExplanation" class="role-explanation field wide"></p>${!existing ? L.html`<div class="field wide"><label for="field-personalMessage">Persoonlijk bericht bij de uitnodiging</label><textarea id="field-personalMessage" name="personalMessage" maxlength="2000"></textarea></div>` : ""}<div class="field wide"><label>Afdelingen voor een afdelingsplanner</label><div class="modules-grid">${deptOptions.map((d) => L.html`<label class="check"><input type="checkbox" name="departmentIds" value="${esc(d.id)}"${user?.departmentIds?.includes(d.id) ? " checked" : ""}>${esc(d.name)}</label>`).join("") || L.html('<span class="muted">Maak eerst afdelingen aan onder Instellingen in de planning.</span>')}</div></div></div>`;
    dialog(
      existing ? _t("Gebruiker aanpassen") : _t("Medewerker uitnodigen"),
      fields,
      async (values, form) => {
        const payload = {
          email: values.email,
          displayName: values.displayName,
          role: user?.accessScope === "projects" ? user.role : values.role,
          ...(user?.accessScope === "projects" ? {accessScope:"projects"} : {}),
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
          toast(_t("Gebruiker bijgewerkt."));
        } else {
          const response = await api("/api/invitations", {
            method: "POST",
            body: { action: "create", ...payload },
          });
          await render();
          setTimeout(() => showInvite(response), 0);
        }
      },
      existing ? _t("Opslaan") : _t("Uitnodiging maken"),
    );
    if(user?.accessScope==="projects"){$('#field-role').disabled=true;$('#field-role').insertAdjacentHTML('afterend',`<strong>${esc(window.CWSProjectText("projectGuest"))}</strong>`);}
    const roleHelp={admin:_t('Beheert dit bedrijf, gebruikers, documenten en de volledige beschikbare planning. Heeft geen platformbeheerrechten.'),planner:_t('Wijzigt projecten en planning binnen het beschikbare pakket. Beheert geen gebruikers of betaalinstellingen.'),afdelingsplanner:_t('Plant alleen voor de hieronder toegewezen actieve afdelingen. Kies minimaal één afdeling.'),viewer:_t('Leest de beschikbare planning en documenten. Wijzigingen worden door de server geweigerd.')};
    const showRole=()=>{$('#roleExplanation').textContent=user?.accessScope==="projects"?window.CWSProjectText("guestHelp"):(roleHelp[$('#field-role').value]||'');};$('#field-role').addEventListener('change',showRole);showRole();
  }
  function showInvite(result) {
    if (result.emailSent) {
      toast(_t("Uitnodiging verzonden."));
      return;
    }
    dialog(
      _t("Persoonlijke uitnodigingslink"),
      L.html`<p>De uitnodiging is aangemaakt. Deel deze link met de bedoelde medewerker.</p>${field("inviteUrl", _t("Uitnodigingslink"), result.inviteUrl || "", "text", "readonly")}<p class="muted">Alleen het uitgenodigde e-mailadres kan deze uitnodiging accepteren.</p>`,
      async (values) => {
        await navigator.clipboard.writeText(values.inviteUrl);
        toast(_t("Uitnodigingslink gekopieerd."));
      },
      _t("Link kopiëren"),
    );
  }
  function packageIncludesModule(company, id) {
    const ids = company.moduleIds || ["*"];
    return ids.includes(id) || (ids.includes("*") && (id !== "mijnwerk" || company.id === "internal"));
  }
  // Keep the summary and package settings in sync with moduleAllowed in js/core/company_context.js.
  const modularPackage=c=>['gantt-trial','gantt-month','gantt-year','gantt-capacity-month','gantt-planboard-month','complete-month','complete-year'].includes(c.planKey);
  const publishedModule=(c,id)=>released.has(id)||(id==="planbord"&&modularPackage(c));
  const released = new Set(["projecten", "gantt", "capaciteit", "instellingen", "mijnwerk"]);
  function visibleModuleCount(c) {
    return modules.filter(([id]) => packageIncludesModule(c, id)
      && (c.id === "internal" || publishedModule(c,id))
      && !(session?.supportSession && id === "mijnwerk")
      && (c.accessScope !== "projects" || id === "gantt")).length;
  }
  function companyModules(c, editable = false) {
    const items = editable ? modules : modules.filter(([id]) => packageIncludesModule(c, id));
    function group(entries) {
      if (editable) return L.html`<div class="modules-grid">${entries.map(([id, name]) =>
        L.html`<label class="check"><input type="checkbox" name="moduleIds" value="${id}"${packageIncludesModule(c, id) ? " checked" : ""}>${esc(name)}</label>`
      ).join("")}</div>`;
      return L.html`<div class="module-chips">${entries.map(([, name]) => L.html`<span>${esc(name)}</span>`).join("") || L.html("<p>Er zijn geen modules beschikbaar.</p>")}</div>`;
    }
    if (c.id === "internal") return (editable ? L.html("<h3>Beschikbare modules</h3>") : "") + group(items);

    return L.html`<h3>Modules in het klantmenu</h3>
      ${modularPackage(c)?L.html`<p class="muted">${esc(word("Capaciteit en Planbord zijn afzonderlijke uitbreidingen. Toegang volgt het abonnement, de proefperiode en de rol.","Capacity and Planning board are separate add-ons. Access depends on the subscription, trial and role.","Kapazität und Plantafel sind getrennte Erweiterungen. Der Zugriff richtet sich nach Abonnement, Testphase und Rolle."))}</p>`:L.html('<p class="muted">Gebruikers zien ingeschakelde modules volgens hun rechten. Dagplanning valt onder Capaciteit. Mijn werk vereist een apart vinkje en is verborgen tijdens support.</p>')}
      ${group(items.filter(([id]) => publishedModule(c,id)))}
      <h3>Interne modules</h3>
      <p class="muted">Deze pakketkeuzes worden opgeslagen. Ook aangevinkte interne modules blijven verborgen in het klantmenu.</p>
      ${group(items.filter(([id]) => !publishedModule(c,id)))}`;
  }
  function platformCompanyDialog(c) {
    const selected = c.moduleIds || ["*"];
    const trialText=(nl,en,de)=>({en,de})[L.get()]||nl;
    L.register({"Leg een reden vast voor het verlengen of opnieuw activeren van deze proefperiode.":{en:"Record a reason for extending or reactivating this trial.",de:"Geben Sie einen Grund für die Verlängerung oder Reaktivierung dieser Testphase an."},"De proefperiode is elders gewijzigd. Open de actuele bedrijfsgegevens opnieuw.":{en:"The trial was changed elsewhere. Reopen the current company details.",de:"Die Testphase wurde andernorts geändert. Öffnen Sie die aktuellen Firmendaten erneut."},"Ongeldige proefperiodevergelijking.":{en:"Invalid trial comparison.",de:"Ungültiger Vergleich der Testphase."}});
    const chosenDate=(value,original)=>value===(original||'').slice(0,16)?original||null:value?value+':00.000Z':null;
    dialog(
      c.name,
      L.html`<div class="form-grid">${field("name", _t("Bedrijfsnaam"), c.name, "text", "required")}${field("contactEmail", _t("Contactadres"), c.contactEmail, "email", "required")}${select(
        "status",
        _t("Bedrijfsstatus"),
        c.status,
        [
          ["active", _t("Actief")],
          ["pending", _t("In afwachting")],
          ["paused", _t("Gepauzeerd")],
          ["archived", _t("Gearchiveerd")],
        ],
      )}${field("seatLimit", _t("Gebruikerslimiet"), c.seatLimit || "", "number", 'min="1" max="100000"')}${field("planKey", _t("Pakketcode"), c.planKey || "custom", "text", "required")}${field("fileQuotaMB", _t("Documentopslag (MB)"), Math.round(c.fileQuotaBytes / 1048576), "number", 'min="0" max="10240"')}${select("trialEnabled", _t("Afzonderlijke proefperiode"), c.trial?.enabled ? "1" : "0", [["0",_t("Niet ingesteld")],["1",_t("Ingeschakeld")]])}${field("trialStart", _t("Begin proefperiode (UTC)"), c.trial?.startsAt?.slice(0,16) || "", "datetime-local")}${field("trialEnd", _t("Einde proefperiode (UTC)"), c.trial?.endsAt?.slice(0,16) || "", "datetime-local")}${field("trialReason", trialText("Reden voor verlengen of opnieuw activeren","Reason for extension or reactivation","Grund für Verlängerung oder Reaktivierung"), "", "text", "maxlength=500")}</div><p class="muted">Een proefperiode heeft eigen begin- en einddatums. Deze instelling registreert geen betaling en wijzigt geen vastgelegde facturen.</p>${companyModules(c, true)}`,
      async (values, form) => {
        // Preserve the original package order independently of the visual groups.
        const checked = new FormData(form).getAll("moduleIds");
        let moduleIds = modules.map(([id]) => id).filter(id => checked.includes(id));
        const optionalWork = c.id !== "internal";
        if (selected.includes("*") && modules.every(([id]) => (optionalWork && id === "mijnwerk") || moduleIds.includes(id))) {
          moduleIds = optionalWork && moduleIds.includes("mijnwerk") ? ["*", "mijnwerk"] : ["*"];
        }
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
            trial: { enabled: values.trialEnabled === "1", startsAt: chosenDate(values.trialStart,c.trial?.startsAt), endsAt: chosenDate(values.trialEnd,c.trial?.endsAt), reason:values.trialReason, expected:{enabled:Boolean(c.trial?.enabled),startsAt:c.trial?.startsAt||null,endsAt:c.trial?.endsAt||null} },
            moduleIds,
          },
        });
        await refreshSession();
        await render();
        toast(_t("Bedrijf bijgewerkt."));
      },
    );
    const reason=$('#field-trialReason'),updateTrialReason=()=>{reason.required=$('#field-trialEnabled').value==='1'&&Boolean(c.trial?.endsAt)&&(Date.parse(chosenDate($('#field-trialEnd').value,c.trial?.endsAt))>Date.parse(c.trial.endsAt)||!c.trial.enabled);};
    for(const id of ['#field-trialEnabled','#field-trialEnd'])$(id).addEventListener('input',updateTrialReason);updateTrialReason();

  }
  async function invitationView() {
    const token = new URLSearchParams(location.search).get("token");
    const pt=window.CWSProjectText || _t;
    const result = await api(`/api/invitations?token=${encodeURIComponent(token || "")}`);
    const invite = result.invitation || {};
    if(invite.projectId && invite.status==="accepted" && !result.expired){
      const shared=result.sharedProject;
      if(!shared || shared.projectId!==invite.projectId || !shared.companyId || session.supportSession){
        $("#portalMain").innerHTML=heading(pt("shared"))+L.html`<div class="banner warning" role="status">${esc(pt("sharedExpired"))}</div>`;
        return;
      }
      const open=()=>{
        if(contextBlocked)return;
        const target=new URLSearchParams({app:shared.app==="projecten"?"projecten":"gantt",projectId:shared.projectId,sharedCompany:shared.companyId});
        location.replace(CWSUI.url("/index.html?"+target));
      };
      if(company?.id===shared.companyId){open();return;}
      // Switching company affects other open tabs and only happens on a click.
      $("#portalMain").innerHTML=heading(pt("shared"),shared.companyName)+
        panel(shared.name,pt(shared.role),L.html`<div class="panel-body onboarding">${button(pt("openShared"),"open-shared-project")}</div>`);
      bindAction("open-shared-project",async()=>{
        const selected=await api("/api/companies",{method:"POST",body:{action:"select",companyId:shared.companyId}});
        if(selected.selectedCompanyId!==shared.companyId)throw new Error(pt("sharedExpired"));
        open();
      });
      return;
    }
    const projectName=result.projectName || invite.projectName;
    const projectDetails=invite.projectId ? `<dt>${esc(pt("project"))}</dt><dd>${esc(projectName||invite.projectId)}</dd><dt>${esc(pt("rights"))}</dt><dd>${esc(pt(invite.projectRole||"viewer"))}</dd><dt>${esc(pt("scope"))}</dt><dd>${esc(pt(invite.scopeKind==="departments"?"scopeDepartments":invite.scopeKind==="own"?"scopeOwn":"scopeProject"))}</dd>${invite.accessExpiresAt?`<dt>${esc(pt("expires"))}</dt><dd>${date(invite.accessExpiresAt)}</dd>`:""}` : `<dt>${esc(_t("Rol"))}</dt><dd>${esc(labels[invite.role] || invite.role)}</dd>`;
    $("#portalMain").innerHTML = heading(_t("Je bent uitgenodigd"),projectName||L.text`Werk samen met ${result.companyName || _t("je bedrijf")} in CWS Planning.`) + panel(_t("Uitnodiging accepteren"), _t("Je identiteit wordt gecontroleerd via je inlogaccount."), L.html`<div class="panel-body onboarding">${invite.personalMessage ? L.html`<blockquote class="preformatted">${esc(invite.personalMessage)}</blockquote>` : ""}<dl class="definition"><dt>Bedrijf</dt><dd>${esc(result.companyName)}</dd><dt>E-mailadres</dt><dd>${esc(invite.email)}</dd>${projectDetails}<dt>Geldig tot</dt><dd>${date(invite.expiresAt)}</dd></dl>${invite.projectId?`<p>${esc(pt("acceptance"))}</p>`:""}${result.expired ? L.html('<div class="banner warning">Deze uitnodiging is verlopen. Vraag je beheerder om een nieuwe uitnodiging.</div>') : invite.status!=="pending" ? `<div class="banner">${esc(labels[invite.status]||invite.status)}</div>` : button(_t("Uitnodiging accepteren"), "accept-invite")}</div>`);
    bindAction("accept-invite", async () => {
      const accepted=await api("/api/invitations", {method:"POST",body:{action:"accept",token}});
      let next="/beheer/?tab=bedrijven";
      if(accepted.nextUrl){
        const candidate=new URL(accepted.nextUrl,location.origin);
        if(candidate.origin===location.origin && candidate.pathname==="/index.html" && candidate.searchParams.get("app")==="gantt")next=candidate.pathname+candidate.search;
      }
      if(accepted.projectId)location.replace(CWSUI.url(next));
      else location.href=CWSUI.url(next);
    });
  }
  async function render() {
    const sequence = ++renderSequence;
    $("#portalMain").innerHTML =
      L.html('<div class="loading-panel" role="status">Gegevens laden…</div>');
    try {
      const view = await (views[tab] || views.overzicht)();
      if (sequence !== renderSequence) return;
      $("#portalMain").innerHTML = view.html;
      document.title = L.text`${$("#portalMain h1")?.textContent || _t("Beheer")} | CWS Planning`;
      view.bind?.();
      rememberFormValues(formValues($("#portalMain")));
    } catch (error) {
      if (sequence !== renderSequence) return;
      $("#portalMain").innerHTML =
        heading(
          _t("Dit onderdeel is niet beschikbaar"),
          _t("Controleer je toegang of probeer opnieuw."),
        ) +
        L.html`<div class="banner warning"><p>${esc(error.message)}</p>${button(_t("Opnieuw proberen"), "retry", true)} <a class="button secondary" href="?tab=bedrijven">Bedrijven bekijken</a></div>`;
      bindAction("retry", render);
    }
  }
  (async () => {
    try {
      await refreshSession();
      const previousLanguage=L.get();L.usePreference(company?.settings?.language||company?.settings?.locale);
      if(L.get()!==previousLanguage){L.set(L.get(),{reload:true});return;}
      if (invitationPage) {
        await invitationView();
        return;
      }
      // A trial is a separate signup, even with a pending order in this browser.
      const params = new URLSearchParams(location.search);
      if (params.get('trial') === '1' && !session.supportSession &&
          !['start','plan','purchasePlan','draft','orderId','invite','expectedCompany','tab'].some(k => params.has(k))) {
        const active = session.companies.filter(c => c.trial?.status === 'active' && hasPlanningAccess(c));
        if (active.length === 1) {
          await chooseCompany(active[0].id, true);
          return;
        }
        tab = "bedrijven";
        await render();
        renderNav();
        if (!active.length && (session.signupEnabled || session.isPlatformAdmin)) newCompany(false, true);
        return;
      }
      if (!await restorePurchaseDraft()) return;
      await restorePurchaseIntent();
      // A project-only account can return here via an old management link
      // or a normal login. Keep intentional onboarding and company choice.
      if (company?.accessScope==="projects" && company.moduleIds?.includes("gantt") &&
          !session.isPlatformAdmin && !session.supportSession && !onboardingEntry &&
          !purchasePlanId && !purchaseDraft && !purchaseWarning &&
          session.companies.length===1 && canOpenPlanning(company) && tab!=="support") {
        location.replace(CWSUI.url("/app/?app=gantt"));
        return;
      }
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
        toast(_t("Je bedrijfskeuze is gewijzigd. Kies eerst het bedrijf waarvoor je gebruikers wilt beheren."));
        return;
      }
      if (expectedCompany || openInvite) {
        entry.searchParams.delete("expectedCompany"); entry.searchParams.delete("invite");
        history.replaceState({}, "", entry);
      }
      if (!company && !(session.isPlatformAdmin && tab === "dossier") && !availableTabs().some(([id]) => id === tab && id !== "overzicht")) tab = "bedrijven";
      // A purchase started on the website resumes at checkout after Access.
      // Do not change the selected company or guess between memberships. An
      // ambiguous account still gets the explicit company chooser below.
      if ((onboardingEntry || purchasePlanId) && !entry.searchParams.has("tab") && !session.supportSession
        && company?.role === "admin" && ["pending", "active"].includes(company.status)
        && (!purchaseDraft || company.name.trim().toLowerCase() === purchaseDraft.name.trim().toLowerCase())
        && session.companies.length === 1 && (!expectedCompany || expectedCompany === company.id)) {
        const destination = checkoutHref(company.id, purchasePlanId, purchaseDraft?.id);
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
          _t("Welkom bij CWS Planning"),
          _t("Log in om je bedrijfsomgeving te openen."),
        ) +
        L.html`<section class="panel">${empty(_t("Toegang controleren"), error.message, L.html('<button class="button" type="button" onclick="location.reload()">Opnieuw inloggen</button>'))}</section>`;
      $("#accountLabel").textContent = _t("Niet ingelogd");
    }
  })();
})();
