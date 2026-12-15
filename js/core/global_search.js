var CWSL = (typeof window!=="undefined"&&window.CWSLocale) || {t:s=>s,html:(s,...v)=>typeof s==="string"?s:s.reduce((a,p,i)=>a+(i?String(v[i-1]??""):"")+p,""),text:(s,...v)=>typeof s==="string"?s:s.reduce((a,p,i)=>a+(i?String(v[i-1]??""):"")+p,""),locale:()=>"nl-NL",get:()=>"nl",url:s=>s};
const CWS_GlobalSearch = (() => {
  const MAX_RESULTS = 40;
  let activeIndex = 0;
  let lastResults = [];
  let returnFocus = null;
  let bound = false;
  let documentResults = [];
  let documentQuery = '';
  let documentCompany = '';
  let documentStatus = '';
  let documentSearchId = 0;
  let documentTimer = null;
  let documentRequest = null;
  const keyboardDocuments = new WeakSet();

  const esc = value => String(value ?? "").replace(/[&<>"']/g, c => ({
    "&":"&amp;", "<":"&lt;", ">":"&gt;", "\"":"&quot;", "'":"&#39;"
  }[c]));

  const state = () => window.CWS?.getState?.() || {
    projects:{ order:[], byId:{} },
    ganttV2:{ byProject:{} },
    tasks:{ byProject:{} },
    resources:{ order:[], byId:{} },
    departments:{ order:[], byId:{} },
    gantt:{ sourcesByDay:{} },
  };

  const text = (...parts) => parts.flat().filter(Boolean).join(" ").toLowerCase();
  const companyKey = () => window.CWSCompany?.get?.()?.companyId || '';
  const moduleAllowed = id => !window.CWSCompany?.moduleAllowed || window.CWSCompany.moduleAllowed(id==='project360'?'projectoverzicht':id==='documenten'?'instellingen':id);
  const documentSearchAllowed = () => moduleAllowed('instellingen') && window.CWS?.getCurrentUser?.()?.accessScope !== 'projects';
  const companyLabel = () => window.CWSCompany?.companyName?.() || window.CWSCompany?.get?.()?.company?.name || window.CWS?.getCompanyName?.() || 'Actieve bedrijfsomgeving';
  const includesAll = (haystack, query) => {
    const q = String(query || "").trim().toLowerCase();
    if(!q) return true;
    return q.split(/\s+/).every(part => haystack.includes(part));
  };

  function projectList(st=state()){
    const ids = st.projects?.order?.length ? st.projects.order : Object.keys(st.projects?.byId || {});
    return ids.map(id => st.projects?.byId?.[id]).filter(Boolean);
  }

  function projectLabel(project){
    return [project?.nr || project?.code || project?.id, project?.name || project?.title || "Project"].filter(Boolean).join(" - ");
  }

  function buildResults(query){
    const st = state();
    const results = [];

    projectList(st).forEach(project => {
      const hay = text(project.id, project.nr, project.code, project.name, project.title, project.client, project.customer, project.opdrachtgever, project.status);
      if(includesAll(hay, query)){
        results.push({
          type:"project",
          label:projectLabel(project),
          meta:[project.client || project.customer || project.opdrachtgever, project.status, "Project"].filter(Boolean).join(" | "),
          projectId:project.id,
          defaultModule:"projecten",
          score:100,
        });
      }
    });

    Object.entries(st.ganttV2?.byProject || {}).forEach(([projectId, model]) => {
      const project = st.projects?.byId?.[projectId] || {};
      (model?.rows || []).forEach(row => {
        const department=window.CWS?.departments?.label?.(row.department,st)||"Zonder afdeling";
        const hay = text(row.id, row.name, department, row.resourceId, row.status, project.nr, project.name, project.client);
        if(!includesAll(hay, query)) return;
        const sched = model?.sched?.[row.id] || {};
        results.push({
          type:"task",
          label:row.name || row.id,
          meta:[projectLabel(project) || projectId, department, sched.start && sched.end ? `${sched.start} - ${sched.end}` : "", "Gantt-taak"].filter(Boolean).join(" | "),
          projectId,
          taskId:row.id,
          defaultModule:"gantt",
          score:90,
        });
      });
    });

    const resources=window.CWS_InteractivePlanning?.resources?.(st) || (st.resources?.order || Object.keys(st.resources?.byId || {})).map(id=>({id,...st.resources.byId[id]}));
    resources.forEach(resource => {
      if(!resource) return;
      const id=resource.id,department=window.CWS?.departments?.label?.(resource.dept,st)||resource.dept;
      const kind=({employee:"Medewerker",equipment:"Materieel",tool:"Gereedschap"})[resource.type]||"Resource";
      const hay = text(id, resource.name, resource.email, department, resource.role, kind);
      if(includesAll(hay, query)){
        results.push({
          type:"resource",
          label:resource.name || id,
          meta:[department, resource.role, kind].filter(Boolean).join(" | "),
          resourceId:id,
          dept:resource.dept,
          defaultModule:"resources",
          score:70,
        });
      }
    });

    (window.CWS?.departments?.list?.(st)||[]).forEach(department => {
      if(includesAll(text(department.name, department.code, "afdeling capaciteit"), query)){
        results.push({
          type:"department",
          label:department.name,
          meta:"Afdeling | Capaciteit",
          dept:department.id,
          defaultModule:"capaciteit",
          score:60,
        });
      }
    });

    Object.keys(st.gantt?.sourcesByDay || {}).forEach(date => {
      const d = new Date(date + "T00:00:00");
      if(!Number.isFinite(d.getTime())) return;
      const oneJan = new Date(Date.UTC(d.getUTCFullYear(),0,1));
      const days = Math.floor((Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) - oneJan.getTime()) / 86400000);
      const week = Math.ceil((days + oneJan.getUTCDay() + 1) / 7);
      const label = `W${String(week).padStart(2,"0")} ${d.getUTCFullYear()}`;
      if(includesAll(text(label, date, "week capaciteit planning"), query)){
        results.push({
          type:"week",
          label,
          meta:`Week rond ${date} | Capaciteit`,
          weekLabel:label,
          date,
          defaultModule:"capaciteit",
          score:45,
        });
      }
    });

    if(documentCompany === companyKey() && documentQuery === String(query || '').trim()) {
      for(const file of documentResults) results.push({
        type:'document',label:file.name,
        meta:[file.projectLabel || file.projectId || 'Bedrijfsdocument',file.revision && 'Revisie '+file.revision,file.type?.toUpperCase(),'Document'].filter(Boolean).join(' | '),
        projectId:file.projectId || '',documentId:file.id,companyId:documentCompany,defaultModule:'documenten',score:80
      });
    }

    const seen = new Set();
    return results
      .sort((a,b) => b.score - a.score || String(a.label).localeCompare(String(b.label)))
      .filter(result => {
        if(!moduleAllowed(result.defaultModule))return false;
        const key = `${result.type}|${result.projectId||""}|${result.taskId||""}|${result.resourceId||""}|${result.dept||""}|${result.weekLabel||""}|${result.documentId||""}`;
        if(seen.has(key)) return false;
        seen.add(key);
        return true;
      })
      .slice(0, MAX_RESULTS);
  }

  async function searchDocuments(query) {
    const q=String(query||'').trim(),company=companyKey(),searchId=++documentSearchId;
    documentRequest?.abort();documentResults=[];documentQuery=q;documentCompany=company;
    if(!documentSearchAllowed()){documentStatus='';render();return [];}
    if(!company||q.length<2){documentStatus=q.length<2?'Documenten worden vanaf twee tekens doorzocht.':'';render();return [];}
    documentStatus='Documenten doorzoeken…';render();
    const controller=new AbortController();documentRequest=controller;
    try{
      const request=window.CWSCompany?.fetch || window.fetch.bind(window);
      const response=await request('/api/files?q='+encodeURIComponent(q)+'&limit=30',{headers:{Accept:'application/json'},credentials:'same-origin',cache:'no-store',signal:controller.signal});
      if(!response.ok)throw new Error(CWSL.t('Bestanden niet bereikbaar'));
      const payload=await response.json();
      if(searchId!==documentSearchId||company!==companyKey())return [];
      if(payload.companyId!==company)throw new Error(CWSL.t('Bedrijfscontext gewijzigd'));
      documentResults=(payload.files||[]).filter(file=>file&&typeof file.id==='string'&&typeof file.name==='string');
      documentStatus=payload.hasMore?'Meer documenten gevonden. Verfijn je zoekterm of open Bestanden.':`${documentResults.length} documenten gevonden in ${companyLabel()}.`;
      render();return documentResults;
    }catch(error){
      if(searchId!==documentSearchId||error.name==='AbortError')return [];
      documentResults=[];documentStatus='Documenten konden niet worden doorzocht. Probeer opnieuw of open Bestanden.';render();return [];
    }
  }
  function scheduleDocumentSearch(query){
    clearTimeout(documentTimer);documentRequest?.abort();documentSearchId++;
    documentResults=[];documentQuery=String(query||'').trim();documentCompany=companyKey();documentStatus=documentQuery.length>=2?'Documenten doorzoeken…':'Documenten worden vanaf twee tekens doorzocht.';
    if(!documentSearchAllowed()){documentStatus='';return;}
    documentTimer=setTimeout(()=>searchDocuments(query),180);
  }

  function ensureModal(){
    let el = document.getElementById("globalSearchBackdrop");
    if(el) return el;
    el = document.createElement("div");
    el.id = "globalSearchBackdrop";
    el.className = "global-search-backdrop";
    el.setAttribute("aria-hidden", "true");
    el.innerHTML = CWSL.html`
      <div class="global-search-modal" role="dialog" aria-modal="true" aria-labelledby="globalSearchTitle">
        <div class="global-search-head">
          <div>
            <b id="globalSearchTitle">Zoeken</b>
            <span id="globalSearchCompany"></span>
            <span id="globalSearchHelp">Ctrl+K zoekt in projecten, taken, werknemers, afdelingen, weken en documenten.</span>
          </div>
          <button type="button" class="global-search-close" aria-label="Zoeken sluiten">X</button>
        </div>
        <input id="globalSearchInput" class="global-search-input" type="search" role="combobox" aria-label="Globale zoekterm" aria-controls="globalSearchResults" aria-autocomplete="list" aria-expanded="false" autocomplete="off" spellcheck="false" placeholder="Zoek project, taak, werknemer, afdeling, week of document...">
        <div id="globalSearchResults" class="global-search-results" role="listbox"></div>
        <div id="globalSearchDocuments" class="global-search-foot" role="status" aria-live="polite"></div>
        <div class="global-search-foot" id="globalSearchNavigationHelp">Pijlen kiezen een resultaat; Enter opent het. De knoppen openen direct Project, Gantt, Resource, Capaciteit, Project 360 of Bestanden.</div>
      </div>`;
    document.body.appendChild(el);
    el.addEventListener("click", event => {
      if(event.target === el || event.target.closest(".global-search-close")) close();
      const action = event.target.closest("[data-global-search-action]");
      if(action){
        const result = lastResults[Number(action.dataset.index)];
        if(result) navigate(result, action.dataset.globalSearchAction);
      }
    });
    el.querySelector("#globalSearchInput")?.addEventListener("input",event=>{activeIndex=0;scheduleDocumentSearch(event.target.value);render();});
    el.querySelector("#globalSearchInput")?.addEventListener("keydown", event => {
      if(event.key === "ArrowDown"){ event.preventDefault(); activeIndex = Math.min(lastResults.length - 1, activeIndex + 1); render();document.getElementById(`globalSearchResult-${activeIndex}`)?.scrollIntoView({block:"nearest"}); }
      if(event.key === "ArrowUp"){ event.preventDefault(); activeIndex = Math.max(0, activeIndex - 1); render();document.getElementById(`globalSearchResult-${activeIndex}`)?.scrollIntoView({block:"nearest"}); }
      if(event.key === "Enter"){ event.preventDefault(); if(lastResults[activeIndex]) navigate(lastResults[activeIndex], lastResults[activeIndex].defaultModule); }
      if(event.key === "Escape"){ event.preventDefault(); close(); }
    });
    return el;
  }

  function render(){
    const input = document.getElementById("globalSearchInput");
    const out = document.getElementById("globalSearchResults");
    if(!input || !out) return;
    const companyNode=document.getElementById('globalSearchCompany'),documentsNode=document.getElementById('globalSearchDocuments');
    if(companyNode)companyNode.textContent=CWSL.t('Je doorzoekt: ')+companyLabel();
    if(documentsNode)documentsNode.textContent=documentStatus;
    lastResults = buildResults(input.value);
    activeIndex = Math.max(0, Math.min(activeIndex, Math.max(0, lastResults.length - 1)));
    if(!lastResults.length){
      input.removeAttribute("aria-activedescendant");
      out.innerHTML = CWSL.html`<div class="global-search-empty">Geen resultaten. Zoek op projectnummer, projectnaam, opdrachtgever, taaknaam, werknemer, afdeling, weeknummer of documentnaam.</div>`;
      return;
    }
    out.innerHTML = lastResults.map((result, index) => CWSL.html`
      <div id="globalSearchResult-${index}" class="global-search-result ${index === activeIndex ? "active" : ""}" role="option" aria-selected="${index === activeIndex ? "true" : "false"}">
        <button type="button" class="global-search-main" data-global-search-action="${esc(result.defaultModule)}" data-index="${index}">
          <span class="global-search-type">${esc(result.type==='document'?CWSL.t('Document'):result.type)}</span>
          <span class="global-search-label">${esc(result.label)}</span>
          <span class="global-search-meta">${esc(result.meta)}</span>
        </button>
        <div class="global-search-actions">
          ${result.projectId && moduleAllowed('projecten') ? CWSL.html`<button type="button" data-global-search-action="projecten" data-index="${index}">Project</button>` : ""}
          ${result.projectId && moduleAllowed('gantt') ? CWSL.html`<button type="button" data-global-search-action="gantt" data-index="${index}">Gantt</button>` : ""}
          ${result.resourceId && moduleAllowed('resources') ? CWSL.html`<button type="button" data-global-search-action="resources" data-index="${index}">Resource</button>` : ""}
          ${result.documentId && documentSearchAllowed() ? CWSL.html`<button type="button" data-global-search-action="documenten" data-index="${index}">Bestand openen</button>` : moduleAllowed('capaciteit') ? CWSL.html`<button type="button" data-global-search-action="capaciteit" data-index="${index}">Capaciteit</button>` : ""}
          ${result.projectId && moduleAllowed('projectoverzicht') ? CWSL.html`<button type="button" data-global-search-action="project360" data-index="${index}">Project 360</button>` : ""}
        </div>
      </div>`).join("");
    input.setAttribute("aria-activedescendant",`globalSearchResult-${activeIndex}`);
  }

  function setTarget(result, module){
    const payload = {
      module,
      projectId:result.projectId || "",
      taskId:result.taskId || "",
      dept:result.dept || "",
      resourceId:result.resourceId || "",
      date:result.date || "",
      weekLabel:result.weekLabel || "",
      openedAt:new Date().toISOString(),
      expiresAt:new Date(Date.now() + 120000).toISOString(),
      source:"global-search",
      ...(result.openRevisions?{openRevisions:true}:{}),
    };
    try{ sessionStorage.setItem("cws.globalSearchTarget", JSON.stringify(payload)); }catch(_){}
    try{
      window.CWS?.setUi?.(ui => {
        ui.globalSearchTarget = payload;
        if(payload.projectId){
          ui.activeProjectId = payload.projectId;
          ui.lastProjectId = payload.projectId;
        }
      });
    }catch(_){}
    return payload;
  }

  function navigate(result, module){
    if(!moduleAllowed(module||result.defaultModule))return;
    if((module||result.defaultModule)==='documenten'&&result.documentId){
      if(result.companyId!==companyKey()||document.body?.dataset?.companyBlocked==='true')return;
      close(false);
      window.location.assign(CWSL.url('/beheer/?tab=bestanden&fileId='+encodeURIComponent(result.documentId)+'&q='+encodeURIComponent(result.label)));
      return;
    }
    const targetModule = module === "project360" ? "projectoverzicht" : (module || result.defaultModule || "projecten");
    const router = (typeof Router !== "undefined") ? Router : window.Router;
    setTarget(result, module || result.defaultModule);
    close(false);
    router?.loadApp?.(targetModule);
  }

  function open(initial=""){
    if(window.CWSCompany?.planningOnly?.())return;
    const el = ensureModal();
    if(!moduleAllowed('projectoverzicht')){
      const modules=['projecten','gantt','capaciteit'].filter(moduleAllowed).map(id=>CWSL.t({projecten:'Projecten',gantt:'Gantt',capaciteit:'Capaciteit'}[id])).join(' · ');
      el.querySelector('#globalSearchHelp').textContent='Ctrl+K · '+modules;
      el.querySelector('#globalSearchNavigationHelp').textContent=modules;
      el.querySelector('#globalSearchInput').placeholder=CWSL.t('Zoeken…');
    }
    if(!el.classList.contains("show")){
      returnFocus=document.activeElement;
      try{if(returnFocus?.tagName==="IFRAME")returnFocus=returnFocus.contentDocument.activeElement;}catch(_){}
    }
    el.classList.add("show");
    el.removeAttribute("aria-hidden");
    const input = el.querySelector("#globalSearchInput");
    if(input){
      input.value = initial;
      input.setAttribute("aria-expanded","true");
      activeIndex = 0;
      scheduleDocumentSearch(initial);
      render();
      setTimeout(() => input.focus(), 0);
    }
  }

  function close(restoreFocus=true){
    const el = document.getElementById("globalSearchBackdrop");
    if(!el) return;
    clearTimeout(documentTimer);documentRequest?.abort();documentSearchId++;
    el.classList.remove("show");
    el.setAttribute("aria-hidden", "true");
    el.querySelector("#globalSearchInput")?.setAttribute("aria-expanded","false");
    if(restoreFocus&&returnFocus?.isConnected)returnFocus.focus({preventScroll:true});
  }

  function bind(){
    if(bound)return;bound=true;
    ensureModal();
    document.querySelector('[aria-label="Zoeken"]')?.addEventListener("click", () => open());
    const onKey=event => {
      const key = String(event.key || "").toLowerCase();
      if((event.ctrlKey || event.metaKey) && key === "k"){
        event.preventDefault();event.stopPropagation();
        open();
      }
      if(event.key === "Escape" && document.getElementById("globalSearchBackdrop")?.classList.contains("show")){event.preventDefault();event.stopPropagation();close();}
    };
    const bindDocument=doc=>{if(doc&&!keyboardDocuments.has(doc)){keyboardDocuments.add(doc);doc.addEventListener("keydown",onKey,true);}};
    bindDocument(document);
    const frame=document.getElementById("appFrame");
    const bindFrame=()=>{try{bindDocument(frame?.contentDocument);}catch(_){}};
    frame?.addEventListener("load",bindFrame);bindFrame();
  }

  return { bind, open, close, navigate, buildResults, searchDocuments };
})();
window.CWS_GlobalSearch=CWS_GlobalSearch;
