var CWSL = (typeof window!=="undefined"&&window.CWSLocale) || {t:s=>s,html:(s,...v)=>typeof s==="string"?s:s.reduce((a,p,i)=>a+(i?String(v[i-1]??""):"")+p,""),text:(s,...v)=>typeof s==="string"?s:s.reduce((a,p,i)=>a+(i?String(v[i-1]??""):"")+p,""),locale:()=>"nl-NL",get:()=>"nl",url:s=>s};
/* Company context is pinned to this tab, independently of the shared session cookie. */
(() => {
  "use strict";
  const nativeFetch = window.fetch.bind(window);
  let context = null;
  let initialization = null;
  let blocked = null;
  let supportWatch = null;
  CWSL.register?.({"Support leest mee":{"en":"Support is viewing","de":"Support liest mit"},"Huidige CWS-toegang":{"en":"Current CWS access","de":"Aktueller CWS-Zugriff"},"Aparte CWS-weergave; geen schermspiegeling.":{"en":"Separate CWS view; no screen mirroring.","de":"Separate CWS-Ansicht; keine Bildschirmspiegelung."},"Meekijken nu stoppen":{"en":"Stop support access now","de":"Supportzugriff jetzt beenden"},"Meekijken stoppen mislukt.":{"en":"Stopping support access failed.","de":"Supportzugriff konnte nicht beendet werden."},"De supportsessie is beëindigd of verlopen.":{"en":"The support session has ended or expired.","de":"Die Supportsitzung ist beendet oder abgelaufen."}});
  const maxLogoBytes = 2 * 1024 * 1024;
  const maxLogoDataUrlLength = 4 * Math.ceil(maxLogoBytes / 3) + 64;
  let logoCache = {key:"", dataUrl:""};
  const noticeKey = "cws.company.changed.r05";
  const escape = (value) =>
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

  async function endSupportSession() {
    const response = await nativeFetch('/api/support-sessions', {
      method: 'POST', credentials: 'same-origin',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({action: 'end'}),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || CWSL.t('Beëindigen is niet gelukt.'));
    location.href = CWSL.url('/beheer/?tab=platform');
  }

  function block(message, code = '', sameUserSwitch = false) {
    if (blocked) return;
    // A background refresh can receive the revocation before the next user action.
    // Keep that denial distinct from a company switch, without another network call.
    blocked = code === "PROJECT_ACCESS_REVOKED"
      ? { status: 403, code, error: "Uw projecttoegang is verlopen of ingetrokken." }
      : { status: 409, code: "COMPANY_CONTEXT_CHANGED", error: "Open de bedrijfsomgeving opnieuw." };
    document.body.dataset.companyBlocked = "true";
    if (code === "TRIAL_NOT_ACTIVE") window.CWSTrialStatus?.render?.();
    window.CWSFormDrafts?.onBlocked(sameUserSwitch);
    const frame = document.getElementById("appFrame");
    if (frame) { frame.hidden = true; frame.style.display = "none"; }
    const overlay = document.createElement("div");
    overlay.className = "company-blocked";
    overlay.setAttribute("role", "alertdialog");
    overlay.setAttribute("aria-modal", "true");
    overlay.setAttribute("aria-labelledby", "company-blocked-title");
    overlay.innerHTML = CWSL.html`<section><img class="cws-brand-mark" src="/assets/website/cws-logo.svg" width="40" height="40" alt="CWS"><h2 id="company-blocked-title">Controleer je bedrijfsomgeving</h2><p>${escape(message)}</p><p data-draft-message>Eventuele wijzigingen in dit tabblad blijven bewaard bij het oorspronkelijke bedrijf.</p><div class="company-blocked-actions"><button type="button" data-action="download">Wijzigingen downloaden</button><button type="button" data-action="reload">Opnieuw openen</button><a href="${CWSL.url("/beheer/?tab=bedrijven")}">Bedrijf kiezen</a></div></section>`;
    if(window.CWSFormDrafts?.pending()) {
      overlay.querySelector("[data-draft-message]").textContent=sameUserSwitch
        ? ({en:"Unsaved input. Download the changes before reopening the original company.",de:"Ungespeicherte Eingaben. Lade die Änderungen herunter, bevor du das ursprüngliche Unternehmen erneut öffnest."})[CWSL.get()]||"Nog niet opgeslagen invoer. Download de wijzigingen voordat je het oorspronkelijke bedrijf opnieuw opent."
        : ({en:"Your form has not been saved.",de:"Dein Formular wurde nicht gespeichert."})[CWSL.get()]||"Je formulier is niet opgeslagen.";
    }
    if(code==='TRIAL_NOT_ACTIVE'){
      const trial=context?.company?.trial,end=trial?.endsAt;
      if(end&&Number.isFinite(Date.parse(end))){const detail=document.createElement('p');detail.textContent=({en:'Trial end: ',de:'Ende des Testzeitraums: '})[CWSL.get?.()]||'Einde proefperiode: ';detail.append(document.createTextNode(new Date(end).toLocaleString(CWSL.locale())));overlay.querySelector('section').append(detail);}
      const isAdmin=context?.company?.role==='admin'&&!context.supportSession;
      const more=document.createElement('p');
      more.textContent=isAdmin
        ?({en:'Choose a monthly or annual plan, or request a trial extension through Support. The CWS platform administrator decides.',de:'Wählen Sie ein Monats- oder Jahresabo oder beantragen Sie eine Testverlängerung beim Support. Die CWS-Plattformverwaltung entscheidet.'})[CWSL.get?.()]||'Kies een maand- of jaarabonnement of vraag via Support proefverlenging aan. De CWS-platformbeheerder beslist.'
        :({en:'Please contact your company administrator to continue.',de:'Wenden Sie sich an Ihre Unternehmensverwaltung, um fortzufahren.'})[CWSL.get?.()]||'Vraag je bedrijfsbeheerder om de planning voort te zetten.';
      overlay.querySelector('section').append(more);
      if(isAdmin) {
        const subscribe=document.createElement('a');subscribe.textContent=({en:'Choose subscription',de:'Abonnement wählen'})[CWSL.get?.()]||'Abonnement afsluiten';subscribe.href=CWSL.url('/beheer/?tab=abonnement&expectedCompany='+encodeURIComponent(context?.companyId||''));overlay.querySelector('.company-blocked-actions').prepend(subscribe);
      }
    }
    overlay
      .querySelector('[data-action="download"]')
      .addEventListener("click", () => window.CWS?.downloadConflictBackup?.());
    overlay
      .querySelector('[data-action="reload"]')
      .addEventListener("click", () => location.reload());
    if (context?.supportSession || ['SUPPORT_SESSION_EXPIRED', 'SUPPORT_SESSION_INVALID'].includes(code)) {
      const end = document.createElement('button');
      end.type = 'button'; end.textContent = CWSL.t('Supportsessie beëindigen');
      end.addEventListener('click', async () => {
        end.disabled = true;
        try { await endSupportSession(); }
        catch (error) { overlay.querySelector('p').textContent = error.message; end.disabled = false; }
      });
      overlay.querySelector('.company-blocked-actions').prepend(end);
    }
    for (const child of document.body.children) child.inert = true;
    document.body.append(overlay);
    overlay.querySelector("button").focus();
  }

  async function scopedFetch(input, options = {}) {
    const url = new URL(
      typeof input === "string" || input instanceof URL
        ? String(input)
        : input.url,
      location.href,
    );
    const ownApi =
      url.origin === location.origin && url.pathname.startsWith("/api/");
    const scoped =
      ownApi &&
      !["/api/companies", "/api/health", "/api/billing/catalog"].includes(
        url.pathname,
      );
    if (scoped && blocked)
      return new Response(
        JSON.stringify({
          ok: false,
          code: blocked.code,
          error: blocked.error,
        }),
        { status: blocked.status, headers: { "Content-Type": "application/json" } },
      );
    const headers = new Headers(
      input && typeof input === "object" && "headers" in input ? input.headers : undefined,
    );
    new Headers(options.headers || {}).forEach((value, key) =>
      headers.set(key, value),
    );
    if (scoped && context?.companyId)
      headers.set("X-CWS-Company", context.companyId);
    if (ownApi && context?.email) headers.set("X-CWS-Identity", context.email);
    const response = await nativeFetch(input, { ...options, headers });
    if (scoped && context) {
      const actual = response.headers.get("X-CWS-Company");
      const actualEmail = response.headers.get("X-CWS-User-Email");
      if ((actual && actual !== context.companyId) || (actualEmail && actualEmail.toLowerCase() !== context.email.toLowerCase())) {
        block(
          "Het actieve bedrijf is in een ander tabblad gewijzigd. Open de juiste omgeving opnieuw.", "", Boolean(actualEmail && actualEmail.toLowerCase()===context.email.toLowerCase() && !context.supportSession),
        );
        return new Response(
          JSON.stringify({
            ok: false,
            code: "COMPANY_CONTEXT_CHANGED",
            error: "Bedrijfscontext gewijzigd.",
          }),
          { status: 409, headers: { "Content-Type": "application/json" } },
        );
      }
      if ([401, 403, 409, 428].includes(response.status)) {
        const payload = await response
          .clone()
          .json()
          .catch(() => ({}));
        if (
          response.status === 401 ||
          [
            "COMPANY_CONTEXT_CHANGED",
            "IDENTITY_CONTEXT_CHANGED",
            "COMPANY_CONTEXT_REQUIRED",
            "COMPANY_FORBIDDEN",
            "COMPANY_NOT_ACTIVE",
            "SUBSCRIPTION_EXPIRED",
            "TRIAL_NOT_ACTIVE",
            "COMPANY_ACCESS_FORBIDDEN",
            "COMPANY_INACTIVE",
            "COMPANY_PAUSED",
            "USER_INACTIVE",
            "USER_NOT_PROVISIONED",
            "PROJECT_ACCESS_REVOKED",
            "MEMBERSHIP_INACTIVE",
            "SUPPORT_SESSION_EXPIRED",
            "SUPPORT_SESSION_INVALID",
          ].includes(payload.code)
        ) {
          block(
            payload.error ||
              "Je toegang of bedrijfskeuze is gewijzigd. Controleer je omgeving.", payload.code, ["COMPANY_CONTEXT_CHANGED", "TRIAL_NOT_ACTIVE"].includes(payload.code) && !context.supportSession,
          );
        }
      }
    }
    return response;
  }

  // A loaded tab can outlive a trial. The local deadline only triggers a
  // server check: an extension or a paid membership may already be in force.
  function watchTrialDeadline() {
    const current = context?.company;
    if (context?.supportSession || current?.accessUntil || !current?.trial?.enabled ||
        current.trial.status !== "active") return;
    // Allow for sub-second timer skew between the browser and the server.
    const checkAfter = endsAt => Date.parse(endsAt) + 100;
    let timer, pending = false, deadline = checkAfter(current.trial.endsAt);
    if (!Number.isFinite(deadline)) return;
    const stop = () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", wake);
      window.removeEventListener("pageshow", wake);
      window.removeEventListener("focus", wake);
      window.removeEventListener("online", wake);
    };
    const arm = (delay) => {
      clearTimeout(timer);
      if (blocked) return stop();
      timer = setTimeout(check, Math.min(2147483647, Math.max(0, delay)));
    };
    function wake() {
      if (!document.hidden && Date.now() >= deadline) check();
    }
    async function check() {
      if (blocked) return stop();
      if (pending) return;
      if (Date.now() < deadline) return arm(deadline - Date.now());
      pending = true;
      let retry = 5000;
      try {
        const response = await scopedFetch("/api/identity", {
          cache: "no-store", credentials: "same-origin", redirect: "error",
          signal: AbortSignal.timeout(10000),
        });
        if (blocked) return stop();
        if (!response.ok) return;
        const data = await response.json();
        if (!data.ok || !data.company || blocked) return;
        if (data.companyId !== context.companyId || data.company.id !== context.companyId ||
            data.email?.toLowerCase() !== context.email.toLowerCase() || data.supportSession) {
          stop();
          return block(CWSL.t("Open de bedrijfsomgeving opnieuw."), "COMPANY_CONTEXT_CHANGED");
        }
        // Keep the existing identity, local drafts and loaded planning intact.
        const { trial, accessUntil } = data.company;
        context = Object.freeze({ ...context, company: { ...context.company, trial, accessUntil } });
        window.CWSTrialStatus?.render?.();
        if (accessUntil || !trial?.enabled) return stop();
        if (trial.status === "expired") {
          stop();
          const msg = {en: "Your trial has ended.", de: "Ihr Testzeitraum ist abgelaufen."};
          return block(msg[CWSL.get?.()] || "De proefperiode is afgelopen.", "TRIAL_NOT_ACTIVE", true);
        }
        const end = checkAfter(trial.endsAt);
        if (trial.status === "active" && Number.isFinite(end)) {
          deadline = end;
          retry = Math.max(1000, end - Date.now());
        }
      } catch {
        // A temporary network error is not proof of expiry. Retry in place.
      } finally {
        pending = false;
        if (blocked || !context.company.trial?.enabled || context.company.accessUntil) stop();
        else arm(retry);
      }
    }
    document.addEventListener("visibilitychange", wake);
    for (const event of ["pageshow","focus","online"]) window.addEventListener(event, wake);
    arm(deadline - Date.now());
  }

  // Check only at the next add-on deadline. A background tab may wake much
  // later. Re-read the membership before acting, as the add-on can be paid by
  // then. Never push a stale roster/board snapshot through a changed scope.
  function watchModuleTrials() {
    if (!modularPlan() || planningOnly() || context.supportSession) return;
    const keys=['capaciteit','planbord'];
    const next=company=>Math.min(...keys.map(k=>Date.parse(company.moduleTrialUntil?.[k]))
      .filter(Number.isFinite));
    let deadline=next(context.company), timer, checking=false;
    if (!Number.isFinite(deadline)) return;
    const events=['pageshow','focus','online'];
    function stop(){
      clearTimeout(timer);
      document.removeEventListener('visibilitychange',wake);
      for(const event of events)window.removeEventListener(event,wake);
    }
    function arm(){
      clearTimeout(timer);
      if(blocked || !Number.isFinite(deadline))return stop();
      timer=setTimeout(check,Math.min(2147483647,Math.max(100,deadline-Date.now()+100)));
    }
    function wake(){
      if(!document.hidden && Date.now()>=deadline)void check();
    }
    function pause(message){
      stop();
      block(message,'MODULE_TRIAL_ENDED',true);
    }
    async function check(){
      if(blocked)return stop();
      if(checking)return;
      if(Date.now()<deadline)return arm();
      checking=true;
      try{
        const response=await scopedFetch('/api/identity',{
          cache:'no-store',credentials:'same-origin',redirect:'error',signal:AbortSignal.timeout(10000)
        });
        if(blocked)return stop();
        if(!response.ok)throw Error();
        const result=await response.json(),current=result.company;
        if(!result.ok||!Array.isArray(current?.moduleIds))throw Error();
        if(result.companyId!==context.companyId||current.id!==context.companyId||
            result.email?.toLowerCase()!==context.email.toLowerCase()||result.supportSession){
          stop();
          return block(CWSL.t('Open de bedrijfsomgeving opnieuw.'),'COMPANY_CONTEXT_CHANGED');
        }
        const before=context.company;
        context=Object.freeze({...context,company:{...before,...current}});
        if(!keys.some(k=>before.moduleIds.includes(k)!==current.moduleIds.includes(k))){
          deadline=next(current);
          // A fast local clock must not cause a tight retry loop.
          if(deadline<=Date.now())deadline=Date.now()+Math.max(1000,deadline-(Date.parse(response.headers.get('Date'))||Date.now()));
          return arm();
        }
        stop();
        refreshNavigation();
        const frame=document.getElementById('appFrame');
        const editing=doc=>doc?.activeElement?.matches?.('input,textarea,select,[contenteditable=true]')||
          doc?.querySelector?.('dialog[open],.modal-backdrop.show,.cws-modal-overlay:not([hidden]),[data-cap-inline-hours]');
        if(window.CWS?.hasPendingChanges?.()||window.CWSFormDrafts?.pending()||
            editing(document)||editing(frame?.contentDocument)){
          return pause(({en:'Your module access changed. Check and download pending changes before reopening your schedule.',
            de:'Ihr Modulzugriff hat sich geändert. Prüfen und sichern Sie offene Änderungen vor dem erneuten Öffnen.'})[CWSL.get()]||
            'Je moduletoegang is gewijzigd. Controleer en download openstaande wijzigingen voordat je de planning opnieuw opent.');
        }
        // Reload the authoritative projection and clear the expired app URL.
        location.replace(CWSL.url('/app/?app=gantt&expectedCompany='+encodeURIComponent(context.companyId)));
      }catch{
        if(!blocked)pause(({en:'Module access could not be verified. Reopen the schedule once connected.',
          de:'Der Modulzugriff konnte nicht geprüft werden. Öffnen Sie die Planung erneut, sobald die Verbindung besteht.'})[CWSL.get()]||
          'De moduletoegang kon niet worden gecontroleerd. Open de planning opnieuw zodra je verbinding hebt.');
      }finally{checking=false;}
    }
    document.addEventListener('visibilitychange',wake);
    for(const event of events)window.addEventListener(event,wake);
    arm();
  }

  function fetchCompanies() {
    return nativeFetch("/api/companies", {
      headers: { Accept: "application/json" },
      credentials: "same-origin",
      cache: "no-store",
    });
  }
  // Start this single read during script loading. Selection, support checks and
  // all state requests still wait for initialize() to verify the response.
  let earlyRequest;
  if (document.currentScript?.hasAttribute("data-board-prefetch") &&
      !window.CWSDemo && new URLSearchParams(location.search).get("app") === "capaciteit-dagplanning") {
    earlyRequest = fetchCompanies();
    earlyRequest.catch(() => {}); // initialize() handles the original rejection.
  }

  async function initialize() {
    if (initialization) return initialization;
    initialization = (async () => {
      // Only the dedicated demo build includes this runtime. Its session is
      // verified by the separate demo gateway; production keeps the normal flow.
      if (window.CWSDemo?.companyContext) {
        context = await window.CWSDemo.companyContext();
        window.CWS.configurePublicDemo(context);
        return context;
      }
      const response = await (earlyRequest || fetchCompanies());
      let payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        if (['SUPPORT_SESSION_EXPIRED', 'SUPPORT_SESSION_INVALID'].includes(payload.code)) block(payload.error, payload.code);
        throw new Error(
          payload.error || CWSL.t("De bedrijfsomgeving kon niet worden gecontroleerd."),
        );
      }
      // A first visit may have several memberships but no company cookie.
      // Let the user select an existing membership. Never replace an active
      // company from a URL, and never trust the QR as proof of entitlement.
      if (!payload.selectedCompanyId && !payload.supportSession && new URL(location.href).searchParams.has('qrCompany')) {
        // State prefetch can reach this point before deferred scripts finish.
        if (!window.CWSProjectQR && document.readyState !== 'complete') {
          await new Promise(resolve=>window.addEventListener('load',resolve,{once:true}));
        }
        const requested=await window.CWSProjectQR?.chooseCompany?.(payload);
        if (requested) {
          const selection=await nativeFetch('/api/companies',{
            method:'POST', credentials:'same-origin', headers:{'Content-Type':'application/json'},
            body:JSON.stringify({action:'select',companyId:requested})
          });
          if (selection.ok) {
            const check=await fetchCompanies();
            const verified=await check.json().catch(()=>({}));
            if (check.ok && !verified.supportSession && verified.selectedCompanyId===requested &&
                payload.user?.email && verified.user?.email===payload.user.email) payload=verified;
          }
        }
      }
      const company = (payload.companies || []).find(
        (item) => item.id === payload.selectedCompanyId,
      );
      if (!company || (company.status !== "active" && !payload.supportSession)) {
        location.replace(CWSL.url("/beheer/?tab=bedrijven"));
        throw new Error(
          company
            ? CWSL.t("Je bedrijf is nog niet actief. Open bedrijfsbeheer.")
            : CWSL.t("Kies eerst je bedrijfsomgeving."),
        );
      }
      context = Object.freeze({
        companyId: company.id,
        email: payload.user.email,
        company,
        isPlatformAdmin: Boolean(payload.isPlatformAdmin),
        supportSession: payload.supportSession || null,
        activeSupportSessions: payload.activeSupportSessions || [],
      });
      window.fetch = scopedFetch;
      watchTrialDeadline();
      watchModuleTrials();
      window.CWS?.configureCompanyContext?.(context);
      try { localStorage.setItem(noticeKey, JSON.stringify({companyId:context.companyId,email:context.email,supportSessionId:context.supportSession?.id||'',at:Date.now()})); } catch {}
      return context;
    })();
    return initialization;
  }

  // Use the selected membership before the first state fetch. The identity
  // returned by the state API can only narrow that initial navigation.
  function planningOnly() {
    return context?.company?.accessScope === "projects" || window.CWS?.getCurrentUser?.()?.accessScope === "projects";
  }
  // Only the modular catalogue separates the two licences. Grandfathered
  // subscriptions and the demo keep their original board via Capacity.
  function modularPlan() {
    return ['gantt-trial','gantt-month','gantt-year','gantt-capacity-month','gantt-planboard-month','complete-month','complete-year'].includes(context?.company?.planKey);
  }
  function moduleAllowed(id) {
    if (planningOnly() && id !== "gantt") return false;
    if (modularPlan()) {
      // The released board uses laag14. The old internal week board is a
      // separate app and must never become reachable through the SKU name.
      const ids = context.company.moduleIds;
      if (!Array.isArray(ids) || id === 'planbord') return false;
      if (id === 'werknemerswerkweek' && !resourcesAllowed()) return false;
      if (id === 'capaciteit-dagplanning') return ids.includes('planbord');
    }
    const aliases = {
      "capaciteit-dagplanning": "capaciteit",
      nietwerkbaredagen: "instellingen",
      werknemerswerkweek: "instellingen",
    };
    const key =
      aliases[id] ||
      (String(id).startsWith("afdelingsplanning-") ? "afdelingsplanning" : id);
    const allowed = context?.company?.moduleIds;
    // Customer workspaces and public demos expose only the released modules.
    // The internal workspace retains all enabled modules for development.
    if (context && context.companyId !== "internal") {
      if (key === "mijnwerk") return !context.supportSession && !!allowed?.includes(key);
      if (!["projecten","gantt","capaciteit","instellingen"].includes(key)) return false;
    }
    return !allowed || allowed.includes("*") || allowed.includes(key);
  }
  function resourcesAllowed() {
    return !planningOnly() && (!modularPlan() || moduleAllowed('capaciteit') || moduleAllowed('capaciteit-dagplanning'));
  }
  function companyName() {
    if(context?.company?.settings?.displayName)return context.company.settings.displayName;
    if (context?.companyId === "internal") return window.CWS?.getCompanyName?.() || "Tasche Staalbouw";
    return (
      context?.company?.name ||
      window.CWS?.getState?.()?.company?.name ||
      "CWS Planning"
    );
  }
  function logoUrl() {
    const settings = context?.company?.settings || {};
    const id = settings.logoFileId;
    if (id) return `/api/files?id=${encodeURIComponent(id)}&preview=1`;
    const safe = window.CWS?.getCompanyLogo?.();
    if (
      !Object.hasOwn(settings, "logoFileId") &&
      safe &&
      /^data:image\/(png|jpeg);base64,[A-Za-z0-9+/]+={0,2}$/.test(safe)
    )
      return safe;
    return context?.companyId === "internal" && !Object.hasOwn(settings, "logoFileId")
      ? "/assets/tasche-logo.png"
      : "/assets/cws-mark.svg";
  }
  function safeLogoDataUrl(value) {
    return typeof value === "string" && value.length <= maxLogoDataUrlLength && /^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(value) ? value : "";
  }
  function assertLogoContext(expectedCompanyId) {
    if (blocked || !context?.companyId || context.companyId !== expectedCompanyId)
      throw new Error(CWSL.t("De bedrijfskeuze is gewijzigd. Open de afdruk opnieuw."));
  }
  // Resolve protected files before constructing a print document: an <img>
  // request cannot carry the company header that pins this tab to its tenant.
  async function resolveLogoDataUrl(expectedCompanyId = context?.companyId) {
    assertLogoContext(expectedCompanyId);
    const source = logoUrl(), key = expectedCompanyId + "|" + source;
    const inline = safeLogoDataUrl(source);
    if (inline) return inline;
    const url = new URL(source, location.origin);
    const privateLogo = url.origin === location.origin && url.pathname === "/api/files" && url.searchParams.get("id") && url.searchParams.get("preview") === "1";
    const internalLogo = expectedCompanyId === "internal" && url.origin === location.origin && url.pathname === "/assets/tasche-logo.png" && !url.search;
    if (!privateLogo && !internalLogo) return "";
    if (logoCache.key === key) return logoCache.dataUrl;
    const response = await scopedFetch(url.href, {cache:"no-store", credentials:"same-origin", headers:{"X-CWS-Company":expectedCompanyId}});
    if (!response.ok) throw new Error(CWSL.t("Het bedrijfslogo kon niet worden geladen. Probeer opnieuw."));
    const actual = response.headers.get("X-CWS-Company");
    if (actual && actual !== expectedCompanyId) throw new Error(CWSL.t("Logo hoort bij een andere bedrijfsomgeving."));
    const blob = await response.blob();
    if (!/^image\/(?:png|jpeg|webp)$/.test(blob.type) || blob.size > maxLogoBytes || !blob.size)
      throw new Error(CWSL.t("Kies een PNG, JPG of WebP van maximaal 2 MB."));
    const dataUrl = safeLogoDataUrl(await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ""));
      reader.onerror = () => reject(new Error(CWSL.t("Het bedrijfslogo kon niet worden geladen. Probeer opnieuw.")));
      reader.readAsDataURL(blob);
    }));
    assertLogoContext(expectedCompanyId);
    if (!dataUrl || source !== logoUrl()) throw new Error(CWSL.t("Het bedrijfslogo is gewijzigd. Open de afdruk opnieuw."));
    logoCache = {key, dataUrl};
    return dataUrl;
  }
  async function logoRequest(url, options, expectedCompanyId) {
    assertLogoContext(expectedCompanyId);
    const response = await scopedFetch(url, {...options, credentials:"same-origin"});
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(payload.error || CWSL.t("Bedrijfslogo opslaan is niet gelukt. Probeer opnieuw."));
    assertLogoContext(expectedCompanyId);
    return payload;
  }
  async function selectLogoFile(fileId, expectedCompanyId) {
    const payload = await logoRequest("/api/company", {method:"PATCH", headers:{"Content-Type":"application/json"}, body:JSON.stringify({settings:{logoFileId:fileId}})}, expectedCompanyId);
    if (payload.company?.id !== expectedCompanyId) throw new Error(CWSL.t("Logo hoort bij een andere bedrijfsomgeving."));
    context = Object.freeze({...context, company:{...context.company, ...payload.company}});
    logoCache = {key:"", dataUrl:""};
    return payload.company;
  }
  async function saveLogo(file) {
    const expectedCompanyId = context?.companyId;
    assertLogoContext(expectedCompanyId);
    if (!file || !/^image\/(?:png|jpeg|webp)$/.test(file.type) || !file.size || file.size > maxLogoBytes)
      throw new Error(CWSL.t("Kies een PNG, JPG of WebP van maximaal 2 MB."));
    const payload = await logoRequest(`/api/files?name=${encodeURIComponent(file.name || "bedrijfslogo.png")}`, {method:"POST", headers:{"Content-Type":file.type}, body:file}, expectedCompanyId);
    if (!payload.file?.id) throw new Error(CWSL.t("Bedrijfslogo opslaan is niet gelukt. Probeer opnieuw."));
    const company = await selectLogoFile(payload.file.id, expectedCompanyId);
    return {file:payload.file, company};
  }
  async function removeLogo() {
    return selectLogoFile("", context?.companyId);
  }
  function refreshNavigation(){
    const guest = planningOnly();
    document.body.dataset.navigationScope = guest ? "planning" : "company";
    if (guest) {
      const companyButton = document.querySelector(".headerbar .company-switch");
      if (companyButton) {
        const name = document.createElement("span");
        name.className = "cws-brand-text";
        name.textContent = companyName();
        companyButton.replaceWith(name);
      }
    }
    document.querySelectorAll('[data-top-app]').forEach(node=>{
      const id=node.dataset.topApp;
      node.hidden=!moduleAllowed(id)||(typeof Permissions!=='undefined'&&!Permissions.can(null,'switch_app',{appId:id}));
    });
  }
  function watchCustomerSupport() {
    if(supportWatch!==null)return;
    if(context.supportSession){
      if(typeof window.setInterval==='function')supportWatch=window.setInterval(async()=>{
        try{const response=await nativeFetch('/api/support-sessions',{credentials:'same-origin',cache:'no-store',headers:{'X-CWS-Identity':context.email}});if(response.ok&&(await response.json()).expired)block(CWSL.t('De supportsessie is beëindigd of verlopen.'),'SUPPORT_SESSION_EXPIRED');}catch{}
      },15000);
      return;
    }
    function show(rows){
      const previous=document.getElementById('cwsCustomerSupportBanner');
      if(previous?.remove)previous.remove();
      if(!rows.length)return;
      const banner=document.createElement('aside');banner.id='cwsCustomerSupportBanner';banner.setAttribute('role','status');
      banner.style.cssText='display:flex;gap:12px;padding:10px 20px;background:#fff2c9;color:#553b00;flex-wrap:wrap;position:relative;z-index:1100';
      for(const row of rows){
        const block=document.createElement('div'),label=document.createElement('span'),stop=document.createElement('button');
        label.textContent=CWSL.t('Support leest mee')+' · '+row.actorEmail+' · '+row.targetEmail+' · '+(row.projectId||CWSL.t('Huidige CWS-toegang'))+' · '+row.reason+CWSL.t(' · Tot ')+new Date(row.expiresAt).toLocaleTimeString(CWSL.locale(),{hour:'2-digit',minute:'2-digit'})+'. '+CWSL.t('Aparte CWS-weergave; geen schermspiegeling.');
        stop.type='button';stop.className='btn';stop.textContent=CWSL.t('Meekijken nu stoppen');
        stop.addEventListener('click',async()=>{
          stop.disabled=true;
          try{
            const response=await nativeFetch('/api/support-sessions',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json','X-CWS-Company':context.companyId,'X-CWS-Identity':context.email},body:JSON.stringify({action:'stop',id:row.id})});
            const payload=await response.json();if(!response.ok)throw Error(payload.error||CWSL.t('Meekijken stoppen mislukt.'));
            await refresh();
          }catch(error){label.textContent=error.message;stop.disabled=false;}
        });
        block.append(label,stop);banner.append(block);
      }
      document.body.prepend(banner);
    }
    async function refresh(){
      try{
        const response=await nativeFetch('/api/support-sessions',{credentials:'same-origin',cache:'no-store',headers:{'X-CWS-Company':context.companyId,'X-CWS-Identity':context.email}});
        if(!response.ok)return;
        const payload=await response.json();show((payload.sessions||[]).filter(row=>row.active));
      }catch{/* The regular company guard handles connection/authentication failures. */}
    }
    show(context.activeSupportSessions||[]);
    // Native fetch preserves the tab's authenticated identity and company headers.
    if(typeof window.setInterval==='function')supportWatch=window.setInterval(refresh,15000);
  }
  function mount() {
    if (!context) return;
    if (context.demoSession && window.CWSDemo?.isActive()) {
      window.CWSDemo.mountCompany();
      return;
    }
    if(context.supportSession&&!document.getElementById('cwsSupportBanner')){
      const session=context.supportSession,banner=document.createElement('aside'),label=document.createElement('span'),end=document.createElement('button');
      banner.id='cwsSupportBanner';banner.setAttribute('role','status');
      banner.style.cssText='display:flex;align-items:center;justify-content:space-between;gap:12px;padding:10px 20px;background:#fff2c9;color:#553b00;border-bottom:1px solid #d6b560;font:600 14px/1.5 Open Sans,Arial,sans-serif;position:relative;z-index:1100;flex-wrap:wrap';
      label.textContent=CWSL.t('Ondersteuning · Alleen lezen · ')+companyName()+' · '+session.actorEmail+' · '+session.targetEmail+' · '+(session.projectId||CWSL.t('Huidige CWS-toegang'))+' · '+session.reason+' · '+CWSL.t('Aparte CWS-weergave; geen schermspiegeling.')+CWSL.t(' · Tot ')+new Date(session.expiresAt).toLocaleTimeString(CWSL.locale(),{hour:'2-digit',minute:'2-digit'});
      end.type='button';end.className='btn';end.textContent=CWSL.t('Supportsessie beëindigen');
      end.addEventListener('click',async()=>{
        end.disabled=true;
        try{await endSupportSession();}
        catch(error){label.textContent=error.message;end.disabled=false;}
      });
      banner.append(label,end);document.body.prepend(banner);
    }
    watchCustomerSupport();
    refreshNavigation();
    const text = document.querySelector(".cws-brand-text");
    if (text && planningOnly()) {
      text.removeAttribute("data-cws-i18n-node");
      text.textContent = companyName();
      return;
    }
    if (text) {
      const button = document.createElement("button");
      button.className = "company-switch";
      button.type = "button";
      button.textContent = companyName();
      button.title = CWSL.t("Bedrijfsbeheer en bedrijfskeuze");
      button.setAttribute(
        "aria-label",
        CWSL.text`Bedrijf ${context.company.name}. Bedrijfsbeheer openen`,
      );
      button.addEventListener("click", async () => {
        if(window.CWSFormDrafts?.canLeave()===false)return;
        button.disabled = true;
        try {
          await window.CWS?.persistNow?.("company-navigation");
          if (
            window.CWS?.storageStatus?.unsynced &&
            !confirm(
              CWSL.t("Er zijn nog niet opgeslagen wijzigingen. Deze blijven lokaal bewaard bij dit bedrijf. Bedrijfsbeheer openen?"),
            )
          )
            return;
          location.href = CWSL.url("/beheer/?tab=bedrijven");
        } finally {
          button.disabled = false;
        }
      });
      text.replaceWith(button);
    }
    const footer = document.getElementById("appsFooter");
    if (footer) {
      const link = document.createElement("a");
      link.href = CWSL.url("/beheer/");
      link.textContent = CWSL.t("Bedrijfsbeheer");
      link.className = "company-management-link";
      footer.append(" · ", link);
    }
  }

  window.addEventListener("storage", (event) => {
    if (event.key !== noticeKey || !context || !event.newValue) return;
    let value;
    try {
      value = JSON.parse(event.newValue);
    } catch {
      return;
    }
    if (value.companyId !== context.companyId || value.email !== context.email || (value.supportSessionId || '') !== (context.supportSession?.id || ''))
      block(
        "In een ander tabblad is de bedrijfsomgeving, gebruiker of supportsessie gewijzigd.", "", Boolean(value.email === context.email && !value.supportSessionId && !context.supportSession),
      );
  });
  window.CWSCompany = {
    initialize,
    mount,
    fetch: scopedFetch,
    get: () => context,
    block,
    noticeKey,
    planningOnly,
    moduleAllowed,
    modularPlan,
    resourcesAllowed,
    refreshNavigation,
    companyName,
    logoUrl,
    resolveLogoDataUrl,
    saveLogo,
    removeLogo,
  };
})();
