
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
    { id:"dashboard", label:"Dashboard", icon:"DA", desc:"Direct overzicht van planning, aandachtspunten en status." },
    { id:"projecten", label:"Projecten", icon:"PR", desc:"Projectgegevens, afdelingsuren en projectstatus beheren." },
    { id:"gantt", label:"Gantt", icon:"GA", desc:"Planning, fasen, taken, afhankelijkheden en voortgang." },
    { id:"capaciteit", label:"Capaciteit", icon:"CA", desc:"Bezetting en heatmap vanuit Gantt-uren per dag." },
    { id:"afdelingsplanning", label:"Afdelingsplanning", icon:"AP", desc:"Maand, week en dagplanning voor afdelingen en resources." },
    { id:"werkvoorraad", label:"Werkvoorraad", icon:"WV", desc:"Nog te plannen taken, blokkades en ontbrekende resources." },
    { id:"resources", label:"Resources", icon:"RE", desc:"Medewerkers, materieel, gereedschap en beschikbaarheid." },
    { id:"conflicten", label:"Conflicten", icon:"CO", desc:"Centraal conflictcenter met oorzaken en oplossuggesties." },
    { id:"mijnwerk", label:"Mijn werk", icon:"MW", desc:"Read-only medewerkerportaal met dag- en weekoverzicht." },
    { id:"rollenrechten", label:"Rollen & rechten", icon:"RR", desc:"Rechtenmatrix, uitnodigingen en viewerrollen." },
    { id:"projectoverzicht", label:"Projectoverzicht", icon:"PO", desc:"Portfolio-overzicht, risico's en Project 360." },
    { id:"planbord", label:"Planbord", icon:"PL", desc:"Operationele planning en resource-indeling." },
    { id:"rapporten", label:"Rapporten", icon:"RA", desc:"Rapportages, signaleringen en exports." },
    { id:"importexport", label:"Import / Export", icon:"IO", desc:"Excel, CSV en state-uitwisseling." },
    { id:"instellingen", label:"Instellingen", icon:"IN", desc:"Bedrijf, afdelingen, medewerkers en kalender." },
    { id:"audit", label:"Auditlog", icon:"AU", desc:"Controleer wijzigingen, saves en systeemacties." },
  ];

  const utilityItems = [
    { id:"preflight", label:"Self-test / Preflight", icon:"PF", desc:"Technische controles voor release en beheer." },
    { id:"projectplanning", label:"Projectplanning", icon:"PP", desc:"Projectplanning en detailafstemming." },
    { id:"transport", label:"Transportplanning", icon:"TR", desc:"Transportplanning en logistieke voorbereiding." },
  ];

  const show = () => {
    const st = CWS.getState();
    if (!Permissions.can(st.ui.role, "open_apps_menu")) return UI.toast("Geen rechten");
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
    footer().textContent = `${n} projecten · CWS Planning · `;
    const manage=document.createElement("a");manage.href="/beheer/";manage.className="company-management-link";manage.textContent="Bedrijfsbeheer";footer().append(manage);
  };

  const renderCards = (host, list, className) => {
    host.innerHTML = "";
    const st = CWS.getState();
    const visible = list.filter(it => (!window.CWSCompany || window.CWSCompany.moduleAllowed(it.id)) && Permissions.can(st.ui.role, "switch_app", { appId:it.id }));
    visible.forEach(it => {
      const card = document.createElement("button");
      card.className = className;
      card.type = "button";
      card.setAttribute("aria-label", `${it.label} openen`);
      card.dataset.appId = it.id;
      const current = Router.getActiveApp();
      const active = current === it.id || (it.id === "afdelingsplanning" && current.startsWith("afdelingsplanning-"));
      card.classList.toggle("active", active);
      if(active) card.setAttribute("aria-current", "page");

      const icon = document.createElement("div");
      icon.className = "app-icon";
      icon.setAttribute("aria-hidden", "true");
      icon.innerHTML = '<svg viewBox="0 0 16 16" focusable="false"><rect x="1" y="1" width="5" height="5" rx="1"/><rect x="9" y="1" width="5" height="5" rx="1"/><rect x="1" y="9" width="5" height="5" rx="1"/><rect x="9" y="9" width="5" height="5" rx="1"/></svg>';

      const label = document.createElement("div");
      label.className = "app-label";
      label.textContent = it.label;

      const sub = document.createElement("div");
      sub.className = "smallmuted";
      sub.textContent = it.desc || "Open module";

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
      ["Planning",["gantt","capaciteit","afdelingsplanning","werkvoorraad","planbord","projectplanning","transport"]],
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
      empty.setAttribute("role","status");empty.textContent="Geen apps gevonden. Probeer een andere zoekterm.";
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
      dialog=UI.openModal({title:'Afdeling kiezen',contentEl:content,actions:[{label:'Sluiten',onClick:({close})=>close()}]});
    });

    roleBtn().addEventListener("click", () => {
      const st=CWS.getState();
      const roles = ["admin","planner","afdelingsplanner","projectleider","medewerker_viewer","extern_viewer","viewer"];
      const cur = st.user?.role || "admin";
      const next = roles[(Math.max(0, roles.indexOf(cur)) + 1) % roles.length];
      CWS.setUserRole(next);
      CWS.audit("change_role", { to: next });
      UI.toast("Gebruiker: " + CWS.getState().ui.role);
      // IMPORTANT: role switch does not change menu availability
      renderFooter();
      const pill = document.getElementById("rolePill");
      pill.textContent = CWS.getState().ui.role;
      const dp0 = document.getElementById('deptPill');
      if(dp0) dp0.textContent = CWS.getState().user?.dept || 'Alle';
      const dp=document.getElementById("deptPill"); if(dp) dp.textContent = CWS.getState().user?.dept || "Alle";
    });
  };

  return { render, bind, show, hide };
})();
