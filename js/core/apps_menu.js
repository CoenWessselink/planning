var CWSL = (typeof window!=="undefined"&&window.CWSLocale) || {t:s=>s,html:(s,...v)=>typeof s==="string"?s:s.reduce((a,p,i)=>a+(i?String(v[i-1]??""):"")+p,""),text:(s,...v)=>typeof s==="string"?s:s.reduce((a,p,i)=>a+(i?String(v[i-1]??""):"")+p,""),locale:()=>"nl-NL",get:()=>"nl",url:s=>s};

const AppsMenu = (() => {
  const backdrop = () => document.getElementById("appsBackdrop");
  const openBtn = () => document.getElementById("openApps");
  const closeBtn = () => document.getElementById("closeApps");
  const grid = () => document.getElementById("appsGrid");
  const footer = () => document.getElementById("appsFooter");
  const roleBtn = () => document.getElementById("roleToggle");
  const deptBtn = () => document.getElementById("deptToggle");
  const deptPill = () => document.getElementById("deptPill");

  let lastFocus = null;

  const items = [
    { id:"dashboard", label:CWSL.t("Dashboard"), icon:"DA", desc:CWSL.t("Direct overzicht van planning, aandachtspunten en status.") },
    { id:"projecten", label:CWSL.t("Projecten"), icon:"PR", desc:CWSL.t("Projectgegevens, afdelingsuren en projectstatus beheren.") },
    { id:"gantt", label:CWSL.t("Gantt"), icon:"GA", desc:CWSL.t("Planning, fasen, taken, afhankelijkheden en voortgang.") },
    { id:"capaciteit", label:CWSL.t("Capaciteit"), icon:"CA", desc:CWSL.t("Bezetting en heatmap vanuit Gantt-uren per dag.") },
    { id:"capaciteit-dagplanning", label:CWSL.t("Planbord"), icon:"DP", desc:CWSL.t("Dagplanning")+" · "+CWSL.t("Werk, mensen en middelen") },
    { id:"afdelingsplanning", label:CWSL.t("Afdelingsplanning"), icon:"AP", desc:CWSL.t("Maand, week en dagplanning voor afdelingen en resources.") },
    { id:"werkvoorraad", label:CWSL.t("Werkvoorraad"), icon:"WV", desc:CWSL.t("Nog te plannen taken, blokkades en ontbrekende resources.") },
    { id:"resources", label:CWSL.t("Resources"), icon:"RE", desc:CWSL.t("Medewerkers, materieel, gereedschap en beschikbaarheid.") },
    { id:"conflicten", label:CWSL.t("Conflicten"), icon:"CO", desc:CWSL.t("Centraal conflictcenter met oorzaken en oplossuggesties.") },
    { id:"mijnwerk", label:CWSL.t("Mijn werk"), icon:"MW", desc:CWSL.t("Eigen planning, werkbonnen en urenregistratie.") },
    { id:"rollenrechten", label:CWSL.t("Rollen & rechten"), icon:"RR", desc:CWSL.t("Rechtenmatrix, uitnodigingen en viewerrollen.") },
    { id:"projectoverzicht", label:CWSL.t("Projectoverzicht"), icon:"PO", desc:CWSL.t("Portfolio-overzicht, risico's en Project 360.") },
    { id:"planbord", label:CWSL.t("Weekbord"), icon:"PL", desc:CWSL.t("Operationele planning en resource-indeling.") },
    { id:"rapporten", label:CWSL.t("Rapporten"), icon:"RA", desc:CWSL.t("Rapportages, signaleringen en exports.") },
    { id:"importexport", label:CWSL.t("Import / Export"), icon:"IO", desc:CWSL.t("Excel, CSV en state-uitwisseling.") },
    { id:"instellingen", label:CWSL.t("Instellingen"), icon:"IN", desc:CWSL.t("Bedrijf, afdelingen, medewerkers en kalender.") },
    { id:"audit", label:CWSL.t("Auditlog"), icon:"AU", desc:CWSL.t("Controleer wijzigingen, saves en systeemacties.") },
  ];

  const utilityItems = [
    { id:"preflight", label:CWSL.t("Self-test / Preflight"), icon:"PF", desc:CWSL.t("Technische controles voor release en beheer.") },
    { id:"projectplanning", label:CWSL.t("Projectplanning"), icon:"PP", desc:CWSL.t("Projectplanning en detailafstemming.") },
    { id:"transport", label:CWSL.t("Transportplanning"), icon:"TR", desc:CWSL.t("Transportplanning en logistieke voorbereiding.") },
  ];

  const show = () => {
    const st = CWS.getState();
    if (!Permissions.can(st.ui.role, "open_apps_menu")) return UI.toast(CWSL.t("Geen rechten"));
    lastFocus = document.activeElement;
    render();
    const bd = backdrop();
    bd.classList.add("show");
    bd.removeAttribute("aria-hidden");
    renderFooter();
    // Keep the search and close controls reachable without scrolling the list.
    setTimeout(()=>{
      const first = document.getElementById("appsSearch") || bd.querySelector(".app-card");
      if(first) first.focus({ preventScroll:true });
    }, 0);
  };

  const hide = () => {
    const bd = backdrop();
    if(!bd.classList.contains("show"))return;
    bd.classList.remove("show");
    bd.setAttribute("aria-hidden","true");
    // restore focus
    setTimeout(()=>{
      try{
        const tgt = (lastFocus && document.contains(lastFocus)) ? lastFocus : openBtn();
        tgt && tgt.focus && tgt.focus();
      }catch(_){ }
    },0);
  };

  const renderFooter = () => {
    const st = CWS.getState();
    const n = st.projects.order.length;
    footer().textContent = CWSL.text`${n} projecten · CWS Planning · `;
    const manage=document.createElement("a");manage.href="/beheer/";manage.className="company-management-link";manage.textContent=CWSL.t("Bedrijfsbeheer");footer().append(manage);
  };

  const renderCards = (host, list, className) => {
    host.innerHTML = "";
    const st = CWS.getState();
    const visible = list.filter(it => (!window.CWSCompany || window.CWSCompany.moduleAllowed(it.id)) && Permissions.can(st.ui.role, "switch_app", { appId:it.id }));
    visible.forEach(it => {
      const card = document.createElement("button");
      card.className = className;
      card.type = "button";
      card.setAttribute("aria-label", CWSL.text`${it.label} openen`);
      card.dataset.appId = it.id;
      const current = Router.getActiveApp();
      const active = current === it.id || (it.id === "afdelingsplanning" && current.startsWith("afdelingsplanning-"));
      card.classList.toggle("active", active);
      if(active) card.setAttribute("aria-current", "page");

      const icon = document.createElement("div");
      icon.className = "app-icon";
      icon.setAttribute("aria-hidden", "true");
      icon.innerHTML = CWSL.html('<svg viewBox="0 0 16 16" focusable="false"><rect x="1" y="1" width="5" height="5" rx="1"/><rect x="9" y="1" width="5" height="5" rx="1"/><rect x="1" y="9" width="5" height="5" rx="1"/><rect x="9" y="9" width="5" height="5" rx="1"/></svg>');

      const label = document.createElement("div");
      label.className = "app-label";
      label.textContent = it.label;

      const sub = document.createElement("div");
      sub.className = "smallmuted";
      sub.textContent = it.desc || CWSL.t("Open module");

      const arrow = document.createElement("span");
      arrow.className = "app-arrow";
      arrow.setAttribute("aria-hidden", "true");
      arrow.textContent = "->";

      card.append(icon,label,sub,arrow);

      const open = () => { Router.loadApp(it.id); hide(); };
      card.addEventListener("click", open);
      card.addEventListener("keydown", (e)=>{ if(e.key==="Enter" || e.key===" "){ e.preventDefault(); open(); } });

      host.appendChild(card);
    });
    return visible.length;
  };

  const render = () => {
    const host=grid();host.replaceChildren();
    const query=(document.getElementById("appsSearch")?.value || "").toLowerCase();
    const groups=[
      ["Dagelijks werk",["dashboard","projecten","projectoverzicht","mijnwerk"]],
      ["Planning",["gantt","capaciteit","capaciteit-dagplanning","afdelingsplanning","werkvoorraad","planbord","projectplanning","transport"]],
      ["Organisatie & beheer",["resources","conflicten","rollenrechten","rapporten","importexport","instellingen","audit","preflight"]]
    ];
    const all=[...items,...utilityItems];
    let total=0;
    for(const [title,ids] of groups){
      const matches=ids.map(id=>all.find(item=>item.id===id)).filter(Boolean).filter(item=>!query || `${item.label} ${item.desc}`.toLowerCase().includes(query));
      if(!matches.length)continue;
      const heading=document.createElement('h2');heading.className='apps-group-title';heading.textContent=title;
      const section=document.createElement('div');section.className='apps-group-grid';
      const count=renderCards(section,matches,'app-card');
      if(count){host.append(heading,section);total+=count;}
    }
    host.dataset.mainAppCount=String(total);
    if(!total){
      const empty=document.createElement("p");empty.className="apps-empty";
      empty.setAttribute("role","status");empty.textContent=CWSL.t("Geen apps gevonden. Probeer een andere zoekterm.");
      host.append(empty);
    }
    document.getElementById('appsUtility').hidden=true;
    renderFooter();
  };

  const bind = () => {
    openBtn().addEventListener("click", show);
    document.getElementById("appsSearch")?.addEventListener("input",render);
    closeBtn().addEventListener("click", hide);
    backdrop().addEventListener("click", (e)=>{ if(e.target === backdrop()) hide(); });
    document.addEventListener("keydown", (e)=>{
      if(!backdrop().classList.contains("show"))return;
      if(e.key==="Escape"){e.preventDefault();hide();return;}
      if(e.key!=="Tab")return;
      const controls=Array.from(backdrop().querySelectorAll('button,input,[tabindex="0"]')).filter(el=>!el.disabled&&el.offsetParent!==null);
      if(!controls.length)return;
      if(e.shiftKey&&document.activeElement===controls[0]){e.preventDefault();controls.at(-1).focus();}
      else if(!e.shiftKey&&document.activeElement===controls.at(-1)){e.preventDefault();controls[0].focus();}
    });

    deptBtn().addEventListener("click", () => {
      const content=document.createElement('div');content.style.display='grid';content.style.gap='6px';
      const departments=[{id:'',name:'Alle'},...(CWS.departments?.list?.() || [])];
      let dialog;
      departments.forEach(dept=>{const b=document.createElement('button');b.className='btn';b.textContent=dept.name||dept.id;b.onclick=()=>{
        CWS.setUi(ui=>{ui.globalDepartment=dept.id;ui.departmentPlanningDept=dept.id;ui.globalDepartmentChangedAt=Date.now();});
        dialog?.close?.();Router.loadApp(Router.getActiveApp());
      };content.append(b);});
      dialog=UI.openModal({title:CWSL.t('Afdeling kiezen'),contentEl:content,actions:[{label:CWSL.t('Sluiten'),onClick:({close})=>close()}]});
    });

    roleBtn().addEventListener("click", () => {
      const st=CWS.getState();
      const roles = ["admin","planner","afdelingsplanner","projectleider","medewerker_viewer","extern_viewer","viewer"];
      const cur = st.user?.role || "admin";
      const next = roles[(Math.max(0, roles.indexOf(cur)) + 1) % roles.length];
      CWS.setUserRole(next);
      CWS.audit("change_role", { to: next });
      UI.toast(CWSL.t("Gebruiker: ") + CWS.getState().ui.role);
      // IMPORTANT: role switch does not change menu availability
      renderFooter();
      const pill = document.getElementById("rolePill");
      pill.textContent = CWS.getState().ui.role;
      const dp0 = document.getElementById('deptPill');
      if(dp0) dp0.textContent = CWS.getState().user?.dept || CWSL.t('Alle');
      const dp=document.getElementById("deptPill"); if(dp) dp.textContent = CWS.getState().user?.dept || CWSL.t("Alle");
    });
  };

  return { render, bind, show, hide };
})();
