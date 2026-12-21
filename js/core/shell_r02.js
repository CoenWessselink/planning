var CWSL = (typeof window!=="undefined"&&window.CWSLocale) || {t:s=>s,html:(s,...v)=>typeof s==="string"?s:s.reduce((a,p,i)=>a+(i?String(v[i-1]??""):"")+p,""),text:(s,...v)=>typeof s==="string"?s:s.reduce((a,p,i)=>a+(i?String(v[i-1]??""):"")+p,""),locale:()=>"nl-NL",get:()=>"nl",url:s=>s};
/* User-facing shell; storage implementation is deliberately not UI vocabulary. */
const CWS_Shell = (() => {
  window.addEventListener("beforeunload",event=>{
    const app=window.CWS;
    if(!window.CWSFormDrafts?.pending()&&(!app?.isStateReady?.()||app.storageStatus?.localTestMode||!app.hasPendingChanges?.()))return;
    event.preventDefault();
    event.returnValue="";
  });
  const subtitles = {
    projecten:CWSL.t("Projectgegevens en uren per afdeling"), gantt:CWSL.t("Taken, fasen, afhankelijkheden en voortgang"),
    capaciteit:CWSL.t("Projectbudget, benodigde uren en verschil"), "capaciteit-dagplanning":CWSL.t("Werk, mensen en middelen"), afdelingsplanning:CWSL.t("Maand, week en dag per afdeling en resource"),
    dashboard:CWSL.t("Planning, voortgang en aandachtspunten"), werkvoorraad:CWSL.t("Werk dat nog moet worden gepland"),
    resources:CWSL.t("Medewerkers, materieel en beschikbaarheid"), conflicten:CWSL.t("Aandachtspunten in de actuele planning"),
    mijnwerk:CWSL.t("Uw eigen dag- en weekplanning"), rollenrechten:CWSL.t("Gebruikers en toegangsrechten"),
    projectoverzicht:CWSL.t("Portfolio en Project 360"), projectplanning:CWSL.t("Projecten en overdracht per week"),
    planbord:CWSL.t("Werk indelen per resource en werkdag"), transport:CWSL.t("Ritten, voertuigen en chauffeurs"),
    rapporten:CWSL.t("Rapportages vanuit dezelfde planning"), importexport:CWSL.t("Gegevens importeren, exporteren en herstellen"),
    instellingen:CWSL.t("De centrale plek voor stamgegevens en voorkeuren"), audit:CWSL.t("Wijzigingen, gebruikers en tijdstippen"),
    preflight:CWSL.t("Controle van planning, opslag en instellingen"), nietwerkbaredagen:CWSL.t("Bedrijfskalender en uitzonderingen"),
    werknemerswerkweek:CWSL.t("Medewerkers, werkweken en persoonlijke kalender")
  };
  const $ = id => document.getElementById(id);
  const readableError = value => String(value || "")
    .replace(/Cloudflare\s*(?:Access|D1)?/gi,"de verbinding")
    .replace(/\bD1\b/gi,"gedeelde opslag")
    .replace(/\b(?:state|chunk)-?(?:manifest|set|load|save|ready)?\b/gi,"planning")
    .replace(/\bAccess-identiteit\b/gi,"aanmelding");
  function statusText() {
    const s = CWS.storageStatus;
    if(s.localTestMode||CWS.recovery?.isLocalTestMode?.())return { text:CWSL.t("Lokale testmodus"), state:"attention" };
    if(!CWS.isStateReady?.()) return { text:CWSL.t("Planning laden"), state:"saving" };
    if(s.conflictActionRequired) return { text:CWSL.t("Verschil beoordelen"), state:"attention" };
    if(s.mode !== "api") return { text:CWSL.t("Verbinding controleren"), state:"attention" };
    if(window.CWSFormDrafts?.pending())return {text:window.CWSFormDrafts.title(),state:"attention"};
    if(s.remoteSaveInFlight || s.remoteSaveQueued || (s.mode==="api"&&s.unsynced&&!s.lastError&&!s.accessMissing)) return { text:CWSL.t("Opslaan…"), state:"saving" };
    if(s.unsynced) return { text:CWSL.t(s.lastError?"Opslaan mislukt":"Nog niet opgeslagen"), state:"attention" };
    if(window.CWSFormDrafts?.available())return {text:window.CWSFormDrafts.waitingTitle(),state:"attention"};
    return { text:CWSL.t("Alles opgeslagen"), state:"saved" };
  }
  function action(label, callback, primary=false) {
    const button=document.createElement("button");button.type="button";
    button.className="btn"+(primary?" primary":"");button.textContent=label;
    button.addEventListener("click",callback);return button;
  }
  function revisionIsReadOnly(){
    try{return !!document.getElementById("appFrame")?.contentWindow?.CWS_GanttFrameAPI?.getUi?.().revisionId;}catch(_){return false;}
  }
  function ganttProjectId(){
    try{return $("appFrame")?.contentWindow?.CWS_GanttFrameAPI?.getProjectId?.();}catch(_){return null;}
  }
  function historyReadOnly(){
    const user=CWS.getCurrentUser();
    if(revisionIsReadOnly()||user?.supportReadOnly)return true;
    const projectId=ganttProjectId()||CWS.getState()?.ui?.selectedProjectId;
    return !["edit_projects","edit_planning","planning_assign","admin_settings"].some(action=>Permissions.can(user?.role,action,{projectId}));
  }
  let feedbackTimer;
  function saveMessage(text,error=false){
    let box=$("saveFeedback");
    if(!box){box=document.createElement("div");box.id="saveFeedback";box.role="status";document.body.appendChild(box);}
    clearTimeout(feedbackTimer);box.hidden=false;box.dataset.error=String(error);box.textContent=text;
    feedbackTimer=setTimeout(()=>{box.hidden=true;},error?9000:2500);
  }
  async function manualSave(){
    const btn=$("globalSave"),frame=$("appFrame");
    if(btn.disabled||frame.contentDocument?.querySelector(".r02-monitor")||historyReadOnly()||!CWS.isStateReady?.())return;
    btn.disabled=true;
    try{
      const doc=frame.contentDocument,active=doc?.activeElement;
      const board=doc?.querySelector('dialog[open] [data-act="save"],[role=dialog] [data-act="save"]');
      if(board?.getClientRects().length){if(!board.disabled)board.click();return;}
      if([...(doc?.querySelectorAll('dialog[open],[role=dialog],.modal-backdrop,.modalback')||[])].some(d=>d.getClientRects().length&&getComputedStyle(d).visibility!=="hidden")){
        saveMessage(({en:"Confirm the open dialog first.",de:"Bitte zuerst den Dialog bestätigen."})[CWSL.get()]||"Bevestig eerst het openstaande venster.",true);return;
      }
      if(active&&active!==doc.body)active.blur();
      if(frame.dataset.loadedApp==="capaciteit"&&frame.contentWindow.CWS_ModuleBeforeLeave?.()===false)throw Error("invalid");
      await new Promise(resolve=>requestAnimationFrame(resolve));
      if(CWS.storageStatus.conflictActionRequired||CWS.storageStatus.accessMissing||!(await CWS.persistNow("manual-save"))||CWS.hasPendingChanges())throw Error("pending");
      saveMessage("✓ "+statusText().text);
    }catch{
      saveMessage(({en:"Save failed. Check storage status and retry.",de:"Speichern fehlgeschlagen. Speicherstatus prüfen und erneut versuchen."})[CWSL.get()]||"Opslaan mislukt. Controleer de opslagstatus en probeer opnieuw.",true);
    }finally{btn.disabled=false;refreshStatus();}
  }
  function saveShortcut(e){
    if(e.defaultPrevented||!(e.ctrlKey||e.metaKey)||e.altKey||e.shiftKey||e.key.toLowerCase()!=="s")return;
    e.preventDefault();if(!e.repeat)manualSave();
  }
  function applyPreferences(st) {
    const prefs=window.CWSAccountPreferences?.effective?.(st.settings?.preferences||{})||st.settings?.preferences||{};
    const values={theme:prefs.theme==="dark"?"dark":"light",showGrid:String(prefs.showGrid!==false),tableDensity:prefs.tableDensity||"compact"};
    const apply=doc=>{
      for(const node of [doc?.documentElement,doc?.body])if(node)for(const [key,value]of Object.entries(values))if(node.dataset[key]!==value)node.dataset[key]=value;
    };
    apply(document);
    try{apply($("appFrame")?.contentDocument);}catch(_){}
  }
  function refreshStatus() {
    window.CWSTrialStatus?.render?.();
    const st=CWS.getState(), s=CWS.storageStatus, status=statusText();
    const localTestMode=!!(s.localTestMode||CWS.recovery?.isLocalTestMode?.());
    applyPreferences(st);
    const user=CWS.getCurrentUser(), projectId=ganttProjectId();
    const grant=projectId && window.CWS_ProjectAccess?.grantFor?.(projectId);
    const showProjectRole=grant && (user?.accessScope==="projects" ||
      (!["admin","planner"].includes(user?.role)&&["manager","planner"].includes(grant.role)));
    $("rolePill").textContent=showProjectRole ? window.CWSProjectText(grant.role) : st.ui?.role || st.user?.role || "—";
    $("deptPill").textContent=CWS.departments?.isActive?.(st.ui?.globalDepartment,st) ? CWS.departments.label(st.ui.globalDepartment,st) : CWSL.t("Alle");
    $("storagePill").textContent=status.text;$("storagePill").dataset.time=(status.state==="saved"&&s.lastSuccessfulSaveAt?" · "+new Date(s.lastSuccessfulSaveAt).toLocaleTimeString(CWSL.locale(),{hour:"2-digit",minute:"2-digit"}):"");$("storagePill").dataset.state=status.state;
    $("userPill").textContent=window.CWSAccountPreferences?.displayName?.()||(user.name && user.name!=="Gebruiker" ? user.name : user.email || CWSL.t("Gebruiker"));
    $("userPill").title=user.email || "";
    $("userAvatar").textContent=(user.name || user.email || "CW").split(/[\s@._-]+/).filter(Boolean).slice(0,2).map(p=>p[0]).join("").toUpperCase();
    $("roleToggle").hidden=true;
    const readonly=historyReadOnly();
    $("globalSave").hidden=readonly;
    $("globalUndo").hidden=$("globalRedo").hidden=readonly;
    $("globalUndo").disabled=readonly||!CWS.canUndo?.();
    $("globalRedo").disabled=readonly||!CWS.canRedo?.();
    const warning=$("storageWarning");
    const connectionPending=!!s.booting||(s.mode==="unknown"&&!s.lastError);
    const healthySavePending=s.mode==="api"&&!s.lastError&&!s.accessMissing&&!s.conflictActionRequired;
    warning.hidden=!localTestMode && (connectionPending || healthySavePending || (s.mode==="api"&&!s.unsynced&&!s.conflictActionRequired));
    warning.className="storage-warning";warning.replaceChildren();
    if(warning.hidden) return;
    const label=document.createElement("span");
    if(localTestMode) {
      warning.classList.add("storage-test-notice");
      label.textContent=CWSL.t("Lokale testmodus. U werkt met testgegevens in dit browservenster; deze wijzigingen worden niet gedeeld. ");
      warning.append(label,action(CWSL.t("Terug naar gedeelde planning"),async()=>{
        try{await CWS.recovery?.leaveLocalTestMode?.();refreshStatus();}
        catch(error){UI.toast(CWSL.t("Terugkeren is niet gelukt. ")+readableError(error.message));}
      },true));
    } else if(s.conflictActionRequired) {
      label.textContent=s.conflictResolving ? CWSL.t("Uw wijzigingen worden vergeleken met de actuele planning. ") : CWSL.t("Dezelfde gegevens zijn op meerdere plaatsen gewijzigd. Uw wijzigingen zijn bewaard; vergelijk de verschillen. ");
      warning.append(label,action(CWSL.t("Opnieuw vergelijken"),()=>CWS.retryRemoteSave("conflict-action-retry"),true),action(CWSL.t("Serverversie laden"),()=>CWS.loadServerVersion()),action(CWSL.t("Lokale wijzigingen downloaden"),()=>CWS.downloadConflictBackup()));
      for(const b of warning.querySelectorAll("button")) b.disabled=!!s.conflictResolving;
      const differences=s.conflictFields || [];
      if(differences.length) {
        const detail=document.createElement("details"),summary=document.createElement("summary"),table=document.createElement("table");
        summary.textContent=CWSL.text`Verschillen bekijken (${differences.length})`;
        const head=table.createTHead().insertRow();["Gegeven","Oorspronkelijk","Uw wijziging","Op de server"].forEach(t=>{const cell=document.createElement("th");cell.textContent=CWSL.t(t);head.append(cell);});
        const body=table.createTBody();
        differences.forEach(c=>{const row=body.insertRow();const parts=String(c.path||"").split("/");const p=st.projects?.byId?.[parts[3]];const fields={name:"Naam",client:CWSL.t("Opdrachtgever"),status:CWSL.t("Status"),hours:CWSL.t("Uren"),needHours:CWSL.t("Totaaluren")};
          [(p?`${p.nr||p.id} — `:"")+(fields[parts.at(-1)]||parts.at(-1)||"Planning"),c.base,c.local,c.remote].forEach(v=>{const cell=row.insertCell();cell.textContent=v===undefined?CWSL.t("Verwijderd"):typeof v==="string"?v:JSON.stringify(v);});});
        detail.append(summary,table);warning.append(detail);
      }
    } else if(s.lastErrorCode==="MATERIAL_LINK_CANONICAL_REQUIRED" && !s.remoteSaveInFlight) {
      label.textContent=s.lastError;
      warning.append(label);
    } else if(s.remoteSaveInFlight || s.remoteSaveQueued || s.remoteSaveRetryScheduled) {
      warning.classList.add("storage-sync-notice");
      label.textContent=CWSL.t("Uw wijziging wordt opgeslagen. Bij een tijdelijke onderbreking probeert de planning dit automatisch opnieuw.");
      warning.append(label);
    } else {
      label.textContent=s.accessMissing ? CWSL.t("Uw aanmelding is verlopen. Uw lokale wijzigingen blijven behouden. Meld opnieuw aan om te synchroniseren. ")
        : CWSL.t("De gedeelde planning is tijdelijk niet bereikbaar. Controleer de verbinding; lokaal bewaarde wijzigingen zijn nog niet gedeeld. ");
      warning.append(label,action(CWSL.t("Opnieuw verbinden"),async()=>{const result=await CWS.reconnect?.();if(result?.ok) Router.markReady();},true),action(CWSL.t("Herstelkopie downloaden"),()=>CWS.recovery && UI.downloadText("CWS_Planning_herstelkopie.json",CWS.recovery.exportStateJson(),"application/json")));
    }
  }
  function showStatus() {
    const body=document.createElement("div");body.className="r02-status-details";
    const status=statusText(),summary=document.createElement("p");summary.textContent=status.text;body.append(summary);
    const detail=document.createElement("p");
    const drafts=window.CWSFormDrafts;
    const hint=drafts?.pending()?drafts.help():drafts?.available()?drafts.waitingHelp():"";
    detail.textContent=CWS.storageStatus.localTestMode||CWS.recovery?.isLocalTestMode?.()
      ? CWSL.t("U werkt met lokale testgegevens in dit browservenster. Wijzigingen worden niet naar de gedeelde planning verstuurd.")
      : status.state==="saved" ? CWSL.t("De huidige wijzigingen zijn bevestigd in de gedeelde planning.")
      : readableError(CWS.storageStatus.lastError) || hint || CWSL.t("De planning probeert de verbinding automatisch te herstellen.");
    body.append(detail);
    if(window.CWSFormDrafts?.pending())body.append(action(CWSL.t("Lokale wijzigingen downloaden"),()=>CWS.downloadConflictBackup()));
    const list=document.createElement("ul");
    (CWS.storageStatus.warnings || []).slice(-8).reverse().forEach(text=>{const li=document.createElement("li");li.textContent=readableError(text);list.append(li);});
    if(list.childElementCount)body.append(list);
    window.CWS_ActivityNotifications?.appendInbox?.(body);
    UI.openModal({title:CWSL.t("Meldingen"),subtitle:CWSL.t("Opslag en actuele aandachtspunten"),contentEl:body,actions:[{label:CWSL.t("Sluiten"),onClick:({close})=>close()}]});
  }
  function help() {
    const body=document.createElement("div");
    const intro=document.createElement("p");intro.textContent=CWSL.t("Gebruik de knoppen bovenin om te wisselen. Via Apps zijn alle onderdelen bereikbaar. Uw project, filters en periode blijven bij terugkeer beschikbaar.");body.append(intro);
    const table=document.createElement("table");table.className="r02-help-table";
    for(const [key,text] of [["Ctrl + S","Opslaan"],["Ctrl + D","Taak dupliceren"],["Ctrl + Z / Ctrl + Y","Ongedaan maken / opnieuw"],["F1","Help"],["Ctrl / Cmd + K","Zoeken in projecten, taken en resources"],["Checkbox / Ctrl-klik","Eén of meerdere rijen selecteren"],["Shift-klik","Een aansluitend bereik selecteren"],["Rechtermuisknop / ⋯ / Shift+F10","Acties bij de gekozen rij openen"],["Scrollen / Shift + scrollen","Verticaal / horizontaal door de planning"],["Escape","Menu of venster sluiten"],["↶ Ongedaan / Opnieuw ↷","De vorige wijziging terugnemen of opnieuw uitvoeren"]]) {const row=table.insertRow();row.insertCell().textContent=CWSL.t(key);row.insertCell().textContent=CWSL.t(text);}
    body.append(table);
    const note=document.createElement("p");note.textContent=CWSL.t("Een project verwijderen kan via de rijacties of de projecteditor. Verwijderde projecten staan in Verwijderde projecten en kunnen daar worden hersteld. Afdelingen worden uitsluitend bij Instellingen beheerd.");body.append(note);
    UI.openModal({title:CWSL.t("Hulp bij CWS Planning"),subtitle:CWSL.t("Bediening en sneltoetsen"),contentEl:body,actions:[{label:CWSL.t("Sluiten"),onClick:({close})=>close()}]});
  }
  function setActive(app) {
    const module=String(app||"").startsWith("afdelingsplanning")?"capaciteit-dagplanning":app;
    document.querySelectorAll("[data-top-app]").forEach(button=>{const active=button.dataset.topApp===module;button.classList.toggle("active",active);if(active)button.setAttribute("aria-current","page");else button.removeAttribute("aria-current");});
    $("moduleSubtitle").textContent=subtitles[app]||subtitles[module]||CWSL.t("Alle functies van CWS Planning");
  }
  function bindLogout() {
    const button=$("logoutButton");
    if(!button || window.CWSDemo) return;
    // The application-domain endpoint clears its Access cookie and revokes
    // the Access session. No caller-supplied next/returnTo is forwarded.
    // https://developers.cloudflare.com/cloudflare-one/access-controls/access-settings/session-management/#log-out-as-a-user
    const logoutPath="/cdn-cgi/access/logout?returnTo="+encodeURIComponent("https://account.cws-planning.com/account/signed-out?product=planning");
    const label=button.querySelector("span");
    let leaving=false;
    button.hidden=false;
    button.addEventListener("click",async()=>{
      if(button.disabled || leaving || window.CWSFormDrafts?.canLeave()===false) return;
      button.disabled=true;
      button.setAttribute("aria-busy","true");
      try{
        if(window.CWS?.hasPendingChanges?.()){
          label.textContent=CWSL.t("Opslaan…");
          let saved=false;
          try{saved=await window.CWS.persistNow("sign-out");}catch(_){}
          if(!saved || window.CWS.hasPendingChanges()){
            if(!window.confirm(CWSL.t("Niet alle wijzigingen zijn gedeeld opgeslagen. Als u nu uitlogt, kunnen uw laatste wijzigingen verloren gaan. Toch uitloggen?"))) return;
          }
        }
        leaving=true;
        window.CWSOffline?.clear();
        window.location.assign(logoutPath);
      }finally{
        if(!leaving){button.disabled=false;button.removeAttribute("aria-busy");label.textContent=CWSL.t("Uitloggen");}
      }
    });
  }
  async function prepareLanguageChange() {
    const frame=$("appFrame");
    try {
      const documents=[document,frame?.contentDocument].filter(Boolean);
      // An unfinished dialog must stay intact. Language is changed after its
      // explicit save/cancel, while direct autosave fields are committed below.
      const editing=documents.some(doc=>Array.from(doc.querySelectorAll('.cws-modal-overlay,.modal-backdrop,[role="dialog"],#modalBack,#taskBackdrop')).some(modal=>modal.getClientRects().length&&getComputedStyle(modal).visibility!=="hidden"&&modal.querySelector('input:not([type="hidden"]):not([disabled]),textarea:not([disabled]),select:not([disabled])')));
      if(editing){UI.toast(CWSL.t("Sla het geopende formulier op of sluit het voordat u de taal wijzigt."));return false;}
      const active=frame?.contentDocument?.activeElement;
      if(active&&active!==frame.contentDocument.body)active.blur();
      const beforeLeave=frame?.contentWindow?.CWS_ModuleBeforeLeave;
      if(typeof beforeLeave==="function"&&await beforeLeave({languageChange:true})===false)return false;
      if(CWS.hasPendingChanges?.()&&!CWS.recovery?.isLocalTestMode?.()){
        const saved=await CWS.persistNow("language-change");
        if(!saved||CWS.hasPendingChanges()){UI.toast(CWSL.t("De wijzigingen zijn nog niet opgeslagen. Probeer de taal opnieuw te wijzigen zodra alles is opgeslagen."));return false;}
      }
      const currentUrl=new URL(location.href),app=Router.getActiveApp?.();
      if(app)currentUrl.searchParams.set("app",app);
      history.replaceState(history.state,"",currentUrl);
      return true;
    }catch(error){UI.toast(CWSL.t("De huidige invoer kon niet worden opgeslagen. Controleer het geopende veld."));return false;}
  }
  async function changeLanguage(language) {
    const locale=window.CWSLocale;
    if(!locale?.normalize(language))return false;
    if(locale.get()===language)return true;
    return locale.setAsync(language,{reload:true,beforeChange:prepareLanguageChange});
  }
  function bind() {
    window.CWSAccountPreferences?.mount?.();
    window.CWSLocale?.mountSelector($("appLanguage"),{beforeChange:prepareLanguageChange,reload:true});
    document.querySelectorAll("[data-top-app]").forEach(button=>button.addEventListener("click",()=>Router.loadApp(button.dataset.topApp)));
    document.addEventListener("cws:appchange",e=>setActive(e.detail.app));
    document.addEventListener("cws:form-draft",refreshStatus);
    $("helpButton").addEventListener("click",help);$("notificationsButton").addEventListener("click",showStatus);$("storagePill").addEventListener("click",showStatus);
    $("globalSave").textContent=CWSL.t("Opslaan");
    $("globalSave").addEventListener("click",manualSave);
    window.addEventListener("keydown",saveShortcut);
    const bindSave=()=>{try{$("appFrame").contentWindow.addEventListener("keydown",saveShortcut);}catch{}};
    $("appFrame").addEventListener("load",bindSave);bindSave();
    $("globalUndo").addEventListener("click",()=>{if(!historyReadOnly())CWS.undo();});$("globalRedo").addEventListener("click",()=>{if(!historyReadOnly())CWS.redo();});
    window.addEventListener("online",()=>{if(CWS.storageStatus.mode==="api"&&CWS.storageStatus.unsynced&&!CWS.storageStatus.conflictActionRequired)CWS.retryRemoteSave("network-restored");});
    $("appFrame").addEventListener("load",refreshStatus);
    const remind=()=>{
      if(!CWS.isStateReady?.())return;
      $("appFrame").removeEventListener("load",remind);
      window.CWSFormDrafts?.restoreHint();
    };
    $("appFrame").addEventListener("load",remind);
    window.addEventListener("cws:gantt-viewchange",refreshStatus);
    setActive("projecten");
  }
  // Bind before asynchronous company/identity initialization.
  // The separate demo has no Cloudflare Access account session to end.
  bindLogout();
  return {bind,refreshStatus,statusText,readableError,applyPreferences,changeLanguage};
})();
window.CWS_Shell = CWS_Shell;
