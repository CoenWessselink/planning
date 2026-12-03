var CWSL = (typeof window!=="undefined"&&window.CWSLocale) || {t:s=>s,html:(s,...v)=>typeof s==="string"?s:s.reduce((a,p,i)=>a+(i?String(v[i-1]??""):"")+p,""),text:(s,...v)=>typeof s==="string"?s:s.reduce((a,p,i)=>a+(i?String(v[i-1]??""):"")+p,""),locale:()=>"nl-NL",get:()=>"nl",url:s=>s};
/* Company context is pinned to this tab, independently of the shared session cookie. */
(() => {
  "use strict";
  const nativeFetch = window.fetch.bind(window);
  let context = null;
  let initialization = null;
  let blocked = false;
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

  function block(message, code = '') {
    if (blocked) return;
    blocked = true;
    document.body.dataset.companyBlocked = "true";
    const frame = document.getElementById("appFrame");
    if (frame) { frame.hidden = true; frame.style.display = "none"; }
    const overlay = document.createElement("div");
    overlay.className = "company-blocked";
    overlay.setAttribute("role", "alertdialog");
    overlay.setAttribute("aria-modal", "true");
    overlay.setAttribute("aria-labelledby", "company-blocked-title");
    overlay.innerHTML = CWSL.html`<section><img class="cws-brand-mark" src="/assets/website/cws-logo.svg" width="40" height="40" alt="CWS"><h2 id="company-blocked-title">Controleer je bedrijfsomgeving</h2><p>${escape(message)}</p><p>Eventuele wijzigingen in dit tabblad blijven bewaard bij het oorspronkelijke bedrijf.</p><div class="company-blocked-actions"><button type="button" data-action="download">Wijzigingen downloaden</button><button type="button" data-action="reload">Opnieuw openen</button><a href="${CWSL.url("/beheer/?tab=bedrijven")}">Bedrijf kiezen</a></div></section>`;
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
          code: "COMPANY_CONTEXT_CHANGED",
          error: "Open de bedrijfsomgeving opnieuw.",
        }),
        { status: 409, headers: { "Content-Type": "application/json" } },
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
          "Het actieve bedrijf is in een ander tabblad gewijzigd. Open de juiste omgeving opnieuw.",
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
              "Je toegang of bedrijfskeuze is gewijzigd. Controleer je omgeving.", payload.code,
          );
        }
      }
    }
    return response;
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
      const response = await nativeFetch("/api/companies", {
        headers: { Accept: "application/json" },
        credentials: "same-origin",
        cache: "no-store",
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        if (['SUPPORT_SESSION_EXPIRED', 'SUPPORT_SESSION_INVALID'].includes(payload.code)) block(payload.error, payload.code);
        throw new Error(
          payload.error || CWSL.t("De bedrijfsomgeving kon niet worden gecontroleerd."),
        );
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
      });
      window.fetch = scopedFetch;
      window.CWS?.configureCompanyContext?.(context);
      try { localStorage.setItem(noticeKey, JSON.stringify({companyId:context.companyId,email:context.email,supportSessionId:context.supportSession?.id||'',at:Date.now()})); } catch {}
      return context;
    })();
    return initialization;
  }

  function moduleAllowed(id) {
    const aliases = {
      nietwerkbaredagen: "instellingen",
      werknemerswerkweek: "instellingen",
    };
    const key =
      aliases[id] ||
      (String(id).startsWith("afdelingsplanning-") ? "afdelingsplanning" : id);
    const allowed = context?.company?.moduleIds;
    if(window.CWS?.getCurrentUser?.()?.accessScope==='projects' && !["projecten","gantt","capaciteit"].includes(key))return false;
    // Customer workspaces and public demos expose only the released modules.
    // The internal workspace retains all enabled modules for development.
    if(context && context.companyId !== "internal" && !["projecten","gantt","capaciteit","instellingen"].includes(key))return false;
    return !allowed || allowed.includes("*") || allowed.includes(key);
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
    const id = context?.company?.settings?.logoFileId;
    if (id) return `/api/files?id=${encodeURIComponent(id)}&preview=1`;
    const safe = window.CWS?.getCompanyLogo?.();
    if (
      safe &&
      /^data:image\/(png|jpeg);base64,[A-Za-z0-9+/]+={0,2}$/.test(safe)
    )
      return safe;
    return context?.companyId === "internal"
      ? "/assets/tasche-logo.png"
      : "/assets/cws-mark.svg";
  }
  function refreshNavigation(){
    document.querySelectorAll('[data-top-app]').forEach(node=>{
      const id=node.dataset.topApp;
      node.hidden=!moduleAllowed(id)||(typeof Permissions!=='undefined'&&!Permissions.can(null,'switch_app',{appId:id}));
    });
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
      label.textContent=CWSL.t('Ondersteuning · Alleen lezen · ')+companyName()+' · '+session.reason+CWSL.t(' · Tot ')+new Date(session.expiresAt).toLocaleTimeString(CWSL.locale(),{hour:'2-digit',minute:'2-digit'});
      end.type='button';end.className='btn';end.textContent=CWSL.t('Supportsessie beëindigen');
      end.addEventListener('click',async()=>{
        end.disabled=true;
        try{await endSupportSession();}
        catch(error){label.textContent=error.message;end.disabled=false;}
      });
      banner.append(label,end);document.body.prepend(banner);
    }
    refreshNavigation();
    const text = document.querySelector(".cws-brand-text");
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
        "In een ander tabblad is de bedrijfsomgeving, gebruiker of supportsessie gewijzigd.",
      );
  });
  window.CWSCompany = {
    initialize,
    mount,
    fetch: scopedFetch,
    get: () => context,
    block,
    noticeKey,
    moduleAllowed,
    refreshNavigation,
    companyName,
    logoUrl,
  };
})();
