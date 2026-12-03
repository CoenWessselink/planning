/* User-facing shell; storage implementation is deliberately not UI vocabulary. */
const CWS_Shell = (() => {
  const subtitles = {
    projecten:"Projectgegevens en uren per afdeling", gantt:"Taken, fasen, afhankelijkheden en voortgang",
    capaciteit:"Projectbudget, benodigde uren en verschil", afdelingsplanning:"Maand, week en dag per afdeling en resource",
    dashboard:"Planning, voortgang en aandachtspunten", werkvoorraad:"Werk dat nog moet worden gepland",
    resources:"Medewerkers, materieel en beschikbaarheid", conflicten:"Aandachtspunten in de actuele planning",
    mijnwerk:"Uw eigen dag- en weekplanning", rollenrechten:"Gebruikers en toegangsrechten",
    projectoverzicht:"Portfolio en Project 360", projectplanning:"Projecten en overdracht per week",
    planbord:"Werk indelen per resource en werkdag", transport:"Ritten, voertuigen en chauffeurs",
    rapporten:"Rapportages vanuit dezelfde planning", importexport:"Gegevens importeren, exporteren en herstellen",
    instellingen:"De centrale plek voor stamgegevens en voorkeuren", audit:"Wijzigingen, gebruikers en tijdstippen",
    preflight:"Controle van planning, opslag en instellingen", nietwerkbaredagen:"Bedrijfskalender en uitzonderingen",
    werknemerswerkweek:"Medewerkers, werkweken en persoonlijke kalender"
  };
  const $ = id => document.getElementById(id);
  const readableError = value => String(value || "")
    .replace(/Cloudflare\s*(?:Access|D1)?/gi,"de verbinding")
    .replace(/\bD1\b/gi,"gedeelde opslag")
    .replace(/\b(?:state|chunk)-?(?:manifest|set|load|save|ready)?\b/gi,"planning")
    .replace(/\bAccess-identiteit\b/gi,"aanmelding");
  function statusText() {
    const s = CWS.storageStatus;
    if(s.localTestMode||CWS.recovery?.isLocalTestMode?.())return { text:"Lokale testmodus", state:"attention" };
    if(!CWS.isStateReady?.()) return { text:"Planning laden", state:"saving" };
    if(s.conflictActionRequired) return { text:"Verschil beoordelen", state:"attention" };
    if(s.mode !== "api") return { text:"Verbinding controleren", state:"attention" };
    if(s.remoteSaveInFlight || s.remoteSaveQueued || (s.mode==="api"&&s.unsynced&&!s.lastError&&!s.accessMissing)) return { text:"Opslaan…", state:"saving" };
    if(s.unsynced) return { text:"Nog niet opgeslagen", state:"attention" };
    return { text:"Alles opgeslagen", state:"saved" };
  }
  function action(label, callback, primary=false) {
    const button=document.createElement("button");button.type="button";
    button.className="btn"+(primary?" primary":"");button.textContent=label;
    button.addEventListener("click",callback);return button;
  }
  function revisionIsReadOnly(){
    try{return !!document.getElementById("appFrame")?.contentWindow?.CWS_GanttFrameAPI?.getUi?.().revisionId;}catch(_){return false;}
  }
  function applyPreferences(st) {
    const prefs=st.settings?.preferences||{};
    const values={theme:prefs.theme==="dark"?"dark":"light",showGrid:String(prefs.showGrid!==false),tableDensity:prefs.tableDensity||"compact"};
    const apply=doc=>{
      for(const node of [doc?.documentElement,doc?.body])if(node)for(const [key,value]of Object.entries(values))if(node.dataset[key]!==value)node.dataset[key]=value;
    };
    apply(document);
    try{apply($("appFrame")?.contentDocument);}catch(_){}
  }
  function refreshStatus() {
    const st=CWS.getState(), s=CWS.storageStatus, status=statusText();
    const localTestMode=!!(s.localTestMode||CWS.recovery?.isLocalTestMode?.());
    applyPreferences(st);
    $("rolePill").textContent=st.ui?.role || st.user?.role || "—";
    $("deptPill").textContent=CWS.departments?.isActive?.(st.ui?.globalDepartment,st) ? CWS.departments.label(st.ui.globalDepartment,st) : "Alle";
    $("storagePill").textContent=status.text;$("storagePill").dataset.state=status.state;
    const user=CWS.getCurrentUser();
    $("userPill").textContent=user.name && user.name!=="Gebruiker" ? user.name : user.email || "Gebruiker";
    $("userPill").title=user.email || "";
    $("userAvatar").textContent=(user.name || user.email || "CW").split(/[\s@._-]+/).filter(Boolean).slice(0,2).map(p=>p[0]).join("").toUpperCase();
    $("roleToggle").hidden=true;
    $("globalUndo").disabled=revisionIsReadOnly()||!CWS.canUndo?.();$("globalRedo").disabled=revisionIsReadOnly()||!CWS.canRedo?.();
    const warning=$("storageWarning");
    const connectionPending=!!s.booting||(s.mode==="unknown"&&!s.lastError);
    const healthySavePending=s.mode==="api"&&!s.lastError&&!s.accessMissing&&!s.conflictActionRequired;
    warning.hidden=!localTestMode && (connectionPending || healthySavePending || (s.mode==="api"&&!s.unsynced&&!s.conflictActionRequired));
    warning.className="storage-warning";warning.replaceChildren();
    if(warning.hidden) return;
    const label=document.createElement("span");
    if(localTestMode) {
      warning.classList.add("storage-test-notice");
      label.textContent="Lokale testmodus. U werkt met testgegevens in dit browservenster; deze wijzigingen worden niet gedeeld. ";
      warning.append(label,action("Terug naar gedeelde planning",async()=>{
        try{await CWS.recovery?.leaveLocalTestMode?.();refreshStatus();}
        catch(error){UI.toast("Terugkeren is niet gelukt. "+readableError(error.message));}
      },true));
    } else if(s.conflictActionRequired) {
      label.textContent=s.conflictResolving ? "Uw wijzigingen worden vergeleken met de actuele planning. " : "Dezelfde gegevens zijn op meerdere plaatsen gewijzigd. Uw wijzigingen zijn bewaard; vergelijk de verschillen. ";
      warning.append(label,action("Opnieuw vergelijken",()=>CWS.retryRemoteSave("conflict-action-retry"),true),action("Serverversie laden",()=>CWS.loadServerVersion()),action("Lokale wijzigingen downloaden",()=>CWS.downloadConflictBackup()));
      for(const b of warning.querySelectorAll("button")) b.disabled=!!s.conflictResolving;
      const differences=s.conflictFields || [];
      if(differences.length) {
        const detail=document.createElement("details"),summary=document.createElement("summary"),table=document.createElement("table");
        summary.textContent=`Verschillen bekijken (${differences.length})`;
        const head=table.createTHead().insertRow();["Gegeven","Oorspronkelijk","Uw wijziging","Op de server"].forEach(t=>{const cell=document.createElement("th");cell.textContent=t;head.append(cell);});
        const body=table.createTBody();
        differences.forEach(c=>{const row=body.insertRow();const parts=String(c.path||"").split("/");const p=st.projects?.byId?.[parts[3]];const fields={name:"Naam",client:"Opdrachtgever",status:"Status",hours:"Uren",needHours:"Totaaluren"};
          [(p?`${p.nr||p.id} — `:"")+(fields[parts.at(-1)]||parts.at(-1)||"Planning"),c.base,c.local,c.remote].forEach(v=>{const cell=row.insertCell();cell.textContent=v===undefined?"Verwijderd":typeof v==="string"?v:JSON.stringify(v);});});
        detail.append(summary,table);warning.append(detail);
      }
    } else if(s.remoteSaveInFlight || s.remoteSaveQueued || s.remoteSaveRetryScheduled) {
      warning.classList.add("storage-sync-notice");
      label.textContent="Uw wijziging wordt opgeslagen. Bij een tijdelijke onderbreking probeert de planning dit automatisch opnieuw.";
      warning.append(label);
    } else {
      label.textContent=s.accessMissing ? "Uw aanmelding is verlopen. Uw lokale wijzigingen blijven behouden. Meld opnieuw aan om te synchroniseren. "
        : "De gedeelde planning is tijdelijk niet bereikbaar. Controleer de verbinding; lokaal bewaarde wijzigingen zijn nog niet gedeeld. ";
      warning.append(label,action("Opnieuw verbinden",async()=>{const result=await CWS.reconnect?.();if(result?.ok) Router.markReady();},true),action("Herstelkopie downloaden",()=>CWS.recovery && UI.downloadText("CWS_Planning_herstelkopie.json",CWS.recovery.exportStateJson(),"application/json")));
    }
  }
  function showStatus() {
    const body=document.createElement("div");body.className="r02-status-details";
    const status=statusText(),summary=document.createElement("p");summary.textContent=status.text;body.append(summary);
    const detail=document.createElement("p");detail.textContent=CWS.storageStatus.localTestMode||CWS.recovery?.isLocalTestMode?.() ? "U werkt met lokale testgegevens in dit browservenster. Wijzigingen worden niet naar de gedeelde planning verstuurd." : status.state==="saved" ? "De huidige wijzigingen zijn bevestigd in de gedeelde planning." : readableError(CWS.storageStatus.lastError) || "De planning probeert de verbinding automatisch te herstellen.";body.append(detail);
    const list=document.createElement("ul");
    (CWS.storageStatus.warnings || []).slice(-8).reverse().forEach(text=>{const li=document.createElement("li");li.textContent=readableError(text);list.append(li);});
    if(list.childElementCount)body.append(list);
    UI.openModal({title:"Meldingen",subtitle:"Opslag en actuele aandachtspunten",contentEl:body,actions:[{label:"Sluiten",onClick:({close})=>close()}]});
  }
  function help() {
    const body=document.createElement("div");
    const intro=document.createElement("p");intro.textContent="Gebruik de knoppen bovenin om te wisselen. Via Apps zijn alle onderdelen bereikbaar. Uw project, filters en periode blijven bij terugkeer beschikbaar.";body.append(intro);
    const table=document.createElement("table");table.className="r02-help-table";
    for(const [key,text] of [["Ctrl / Cmd + K","Zoeken in projecten, taken en resources"],["Checkbox / Ctrl-klik","Eén of meerdere rijen selecteren"],["Shift-klik","Een aansluitend bereik selecteren"],["Rechtermuisknop / ⋯ / Shift+F10","Acties bij de gekozen rij openen"],["Scrollen / Shift + scrollen","Verticaal / horizontaal door de planning"],["Escape","Menu of venster sluiten"],["↶ Ongedaan / Opnieuw ↷","De vorige wijziging terugnemen of opnieuw uitvoeren"]]) {const row=table.insertRow();row.insertCell().textContent=key;row.insertCell().textContent=text;}
    body.append(table);
    const note=document.createElement("p");note.textContent="Een project verwijderen kan via de rijacties of de projecteditor. Verwijderde projecten staan in Verwijderde projecten en kunnen daar worden hersteld. Afdelingen worden uitsluitend bij Instellingen beheerd.";body.append(note);
    UI.openModal({title:"Hulp bij CWS Planning",subtitle:"Bediening en sneltoetsen",contentEl:body,actions:[{label:"Sluiten",onClick:({close})=>close()}]});
  }
  function setActive(app) {
    const module=String(app||"").startsWith("afdelingsplanning-")?"afdelingsplanning":app;
    document.querySelectorAll("[data-top-app]").forEach(button=>{const active=button.dataset.topApp===module;button.classList.toggle("active",active);if(active)button.setAttribute("aria-current","page");else button.removeAttribute("aria-current");});
    $("moduleSubtitle").textContent=subtitles[module]||"Alle functies van CWS Planning";
  }
  function bindLogout() {
    const button=$("logoutButton");
    if(!button || window.CWSDemo) return;
    // The application-domain endpoint clears its Access cookie and revokes
    // the Access session. No caller-supplied next/returnTo is forwarded.
    // https://developers.cloudflare.com/cloudflare-one/access-controls/access-settings/session-management/#log-out-as-a-user
    const logoutPath="/cdn-cgi/access/logout";
    const label=button.querySelector("span");
    let leaving=false;
    button.hidden=false;
    button.addEventListener("click",async()=>{
      if(button.disabled || leaving) return;
      button.disabled=true;
      button.setAttribute("aria-busy","true");
      try{
        if(window.CWS?.hasPendingChanges?.()){
          label.textContent="Opslaan…";
          let saved=false;
          try{saved=await window.CWS.persistNow("sign-out");}catch(_){}
          if(!saved || window.CWS.hasPendingChanges()){
            if(!window.confirm("Niet alle wijzigingen zijn gedeeld opgeslagen. Als u nu uitlogt, kunnen uw laatste wijzigingen verloren gaan. Toch uitloggen?")) return;
          }
        }
        leaving=true;
        window.location.assign(logoutPath);
      }finally{
        if(!leaving){button.disabled=false;button.removeAttribute("aria-busy");label.textContent="Uitloggen";}
      }
    });
  }
  function bind() {
    document.querySelectorAll("[data-top-app]").forEach(button=>button.addEventListener("click",()=>Router.loadApp(button.dataset.topApp)));
    document.addEventListener("cws:appchange",e=>setActive(e.detail.app));
    $("helpButton").addEventListener("click",help);$("notificationsButton").addEventListener("click",showStatus);$("storagePill").addEventListener("click",showStatus);
    $("globalUndo").addEventListener("click",()=>{if(!revisionIsReadOnly())CWS.undo();});$("globalRedo").addEventListener("click",()=>{if(!revisionIsReadOnly())CWS.redo();});
    window.addEventListener("online",()=>{if(CWS.storageStatus.mode==="api"&&CWS.storageStatus.unsynced&&!CWS.storageStatus.conflictActionRequired)CWS.retryRemoteSave("network-restored");});
    $("appFrame").addEventListener("load",refreshStatus);
    window.addEventListener("cws:gantt-viewchange",refreshStatus);
    setActive("projecten");
  }
  // Bind before asynchronous company/identity initialization.
  // The separate demo has no Cloudflare Access account session to end.
  bindLogout();
  return {bind,refreshStatus,statusText,readableError,applyPreferences};
})();
