var CWSL = (typeof window!=="undefined"&&window.CWSLocale) || {t:s=>s,html:(s,...v)=>typeof s==="string"?s:s.reduce((a,p,i)=>a+(i?String(v[i-1]??""):"")+p,""),text:(s,...v)=>typeof s==="string"?s:s.reduce((a,p,i)=>a+(i?String(v[i-1]??""):"")+p,""),locale:()=>"nl-NL",get:()=>"nl",url:s=>s};
CWSL.register?.({"Capaciteitsverschil":{en:"Capacity difference",de:"Kapazitätsdifferenz"}});
/* Capacity R02 controller. Modal actions are owned by one dialog and cleared on every transition. */
(function(){
  "use strict";
  const CWS=window.CWS, M=window.CWS_CapacityModel;
  const $=(s,r=document)=>r.querySelector(s), $$=(s,r=document)=>Array.from(r.querySelectorAll(s));
  const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const formatters=new Map();
  function formats(){
    const locale=CWSL.locale();
    if(!formatters.has(locale))formatters.set(locale,{
      hours:new Intl.NumberFormat(locale,{maximumFractionDigits:2}),
      date:new Intl.DateTimeFormat(locale,{day:"2-digit",month:"short",year:"numeric",timeZone:"UTC"})
    });
    return formatters.get(locale);
  }
  const fmt=v=>formats().hours.format(Number(v||0));
  const inputHours=v=>String(M.round(v)).replace(".",",");
  const today=()=>{const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;};
  const st=()=>CWS.getState();
  const viewing=()=>parent.CWSMobileView?.state().viewer===true;
  const mayEdit=()=>!!(CWS.hasPermission?.("edit_planning")||CWS.hasPermission?.("edit_projects")||CWS.hasPermission?.("admin_settings"));
  const PERIOD_CHOICES={day:[2,4,8,16,26],week:[6,8,12,26],month:[2,4,6,12],year:[12]};
  const pref={mode:"week",anchor:M.iso(M.monday(today())),range:"preset",dayWeeks:2,weeks:8,months:6,status:"Ingepland",dept:"",open:{},departmentsOpen:{},showHeatmap:true,showProjects:true,showSummaries:true,compact:true,columnWidth:88,globalDepartmentAppliedAt:"",appliedSearchTarget:""};
  const selected=new Set();let lastSelected=null,model=null,rows=[],queued=false,modalAction=null,modalKind=null,restoreFocus=null,editSession=null,demandEditSession=null,budgetEditSession=null,searchTargetKey="",modalGeneration=0,hourPointer=null,inlineEdit=null,periodDraft=null;
  const sum=arr=>M.round(arr.reduce((s,n)=>s+n,0));
  function deptLabel(d){return d===M.UNASSIGNED?"Zonder afdeling":CWS.departments?.label?.(d,st())||model?.allDepartments.find(item=>item.id===model.canonical(d))?.label||"Zonder afdeling";}
  function toast(message){$("#toast").textContent=message;$("#toast").classList.add("show");clearTimeout(toast.timer);toast.timer=setTimeout(()=>$("#toast").classList.remove("show"),3000);}
  const capacityKey=window.CWSLayoutKey?.("cws.capacity.r02",sessionStorage)||"cws.capacity.r02";
  const appearanceKey=window.CWSLayoutKey?.("cws.capacity.layout")||"cws.capacity.layout";
  let remoteLayout,hasSavedPeriod=false;
  function capacityLayout(){
    const {mode,dayWeeks,weeks,months,showHeatmap,showProjects,showSummaries,compact,columnWidth,mobileView}=pref;
    return {mode,dayWeeks,weeks,months,showHeatmap,showProjects,showSummaries,compact,columnWidth,mobileView};
  }
  function syncLayout(){
    remoteLayout=window.CWSScreenPreferences?.layout({screen:'capacity-appearance',read:capacityLayout,
      notify:msg=>toast(CWSL.t(msg)),apply(p){
        // A period explicitly opened in this tab outranks a previous device's defaults.
        if(hasSavedPeriod){hasSavedPeriod=false;return;}
        for(const [key,allowed] of Object.entries({mode:Object.keys(PERIOD_CHOICES),dayWeeks:PERIOD_CHOICES.day,weeks:PERIOD_CHOICES.week,
          months:PERIOD_CHOICES.month,columnWidth:[64,88,112,144,176],mobileView:['matrix','cards']})){
          if(allowed.includes(p[key])&&!(key==='mode'&&pref.range==='custom'))pref[key]=p[key];
        }
        for(const key of ['showHeatmap','showProjects','showSummaries','compact'])if(typeof p[key]==='boolean')pref[key]=p[key];
        storePrefs();render();
      }
    });
  }
  function storePrefs(){
    remoteLayout?.changed();
    try{sessionStorage.setItem(capacityKey,JSON.stringify(pref));}catch(_){}
    try{
      const {mode,dayWeeks,weeks,months,showHeatmap,showProjects,showSummaries,compact,columnWidth,mobileView}=pref;
      localStorage.setItem(appearanceKey,JSON.stringify({mode,dayWeeks,weeks,months,showHeatmap,showProjects,showSummaries,compact,columnWidth,mobileView}));
    }catch(_){}
  }
  function loadPrefs(){
    // Restore only the layout across sessions. A new session always opens
    // on the current period and the official, scheduled projects.
    try{
      const p=JSON.parse(localStorage.getItem(appearanceKey)||"{}");
      if(Object.hasOwn(PERIOD_CHOICES,p.mode))pref.mode=p.mode;
      for(const key of ["dayWeeks","weeks","months","columnWidth"])if(Number.isFinite(p[key]))pref[key]=p[key];
      for(const key of ["showHeatmap","showProjects","showSummaries","compact"])if(typeof p[key]==="boolean")pref[key]=p[key];
      if(["matrix","cards"].includes(p.mobileView))pref.mobileView=p.mobileView;
    }catch(_){}
    try{const saved=JSON.parse(sessionStorage.getItem(capacityKey)||"null");if(saved&&M.validDate(saved.anchor)&&["day","week","month","year"].includes(saved.mode)){Object.assign(pref,saved);hasSavedPeriod=true;}}catch(_){}
    for(const [key,mode,fallback]of [["dayWeeks","day",2],["weeks","week",8],["months","month",6]])pref[key]=PERIOD_CHOICES[mode].includes(Number(pref[key]))?Number(pref[key]):fallback;
    if(pref.range==="custom")try{M.periods({mode:pref.mode,start:pref.start,end:pref.end});}catch(_){pref.range="preset";}
    if(pref.range!=="custom"){pref.range="preset";delete pref.start;delete pref.end;}
    pref.status = pref.capacityView === "forecast" ? "In te plannen" : "Ingepland";
    if(!pref.open||typeof pref.open!=="object")pref.open={};
    if(!pref.departmentsOpen||typeof pref.departmentsOpen!=="object")pref.departmentsOpen={};
    pref.columnWidth=[64,88,112,144,176].includes(Number(pref.columnWidth))?Number(pref.columnWidth):88;
    searchTargetKey=pref.appliedSearchTarget||"";
  }
  function applyGlobalDepartment(){
    const ui=st().ui||{},timestamp=String(ui.globalDepartmentChangedAt||"");
    if(!timestamp||timestamp===pref.globalDepartmentAppliedAt)return;
    pref.dept=String(ui.globalDepartment||"");pref.globalDepartmentAppliedAt=timestamp;storePrefs();
  }
  function applySearchTarget(){
    let target=st().ui?.globalSearchTarget;
    try{const other=JSON.parse(sessionStorage.getItem("cws.globalSearchTarget")||"null");if(other?.module==="capaciteit")target=other;}catch(_){}
    if(target?.module!=="capaciteit")return;
    const expires=Date.parse(target.expiresAt||target.openedAt||"");if(!Number.isFinite(expires)||Date.now()>expires+(target.expiresAt?0:120000))return;
    const key=JSON.stringify(target);if(key===searchTargetKey)return;searchTargetKey=key;pref.appliedSearchTarget=key;
    if(target.projectId && st().projects?.byId?.[target.projectId]){
      const project=st().projects.byId[target.projectId];
      pref.status=project.status==="In te plannen"?"In te plannen":"Ingepland";
      pref.capacityView=pref.status==="Ingepland"?"official":"forecast";
      pref.showProjects=true;pref.mobileView="matrix";pref.open[target.projectId]=true;
      selected.clear();selected.add("project:"+target.projectId);pendingProject="project:"+target.projectId;
    }
    const dept=target.dept||st().resources?.byId?.[target.resourceId]?.dept;if(dept)pref.dept=String(dept);
    const targetDate=String(target.date||"").slice(0,10);
    if(M.validDate(targetDate)){
      pref.anchor=targetDate;
      if(pref.range==="custom"&&(targetDate<pref.start||targetDate>pref.end)){
        const days=M.rangeDays(pref.start,pref.end).length;pref.start=targetDate;pref.end=M.iso(M.addDays(targetDate,days-1));periodDraft=null;
      }
    }
    storePrefs();
  }
  function canEdit(dept){
    if(viewing())return false;
    if(!CWS.hasPermission?.("edit_planning")&&!CWS.hasPermission?.("admin_settings"))return false;
    if(!model.isActiveDepartment(dept))return false;
    const user=CWS.getCurrentUser?.()||{};
    if(String(user.role||"").trim().toLowerCase()!=="afdelingsplanner")return true;
    return Array.isArray(user.departmentIds)&&user.departmentIds.some(id=>model.isActiveDepartment(id)&&model.canonical(id)===model.canonical(dept));
  }
  function canEditDemand(source){
    if(viewing())return false;
    if(!source||source.locked||(!CWS.hasPermission?.("edit_planning")&&!CWS.hasPermission?.("admin_settings")))return false;
    // Match the server's existing department-planner contract. This role may
    // edit own manual assignments; canonical Gantt and linked source hours are read-only.
    return String(CWS.getCurrentUser?.()?.role||"").trim().toLowerCase()!=="afdelingsplanner"||(canEdit(source.dept)&&source.type==="assignment"&&!source.sourceAssignmentId);
  }
  function demandReadOnlyReason(source){
    if(source.locked)return "Vergrendeld";
    if(canEditDemand(source))return "";
    if(!canEdit(source.dept))return "Alleen lezen voor uw rol of afdeling";
    if(!canEditDemand(source))return source.type==="task"?"Alleen lezen · Gantt-taak":"Alleen lezen · gekoppelde bronuren";
    return "";
  }
  function heatClass(needed,available){if(needed>available)return"bad";if(available>0&&needed>available*.85)return"warn";if(needed>0)return"ok";return"neutral";}
  function percent(needed,available){return available>0?`${fmt(100*needed/available)}%`:needed>0?`Tekort ${fmt(needed)} u`:"—";}
  function datesLabel(start,end){const {date}=formats();return `${date.format(M.date(start))} – ${date.format(M.date(end))}`;}
  function periodKey(){return pref.mode==="day"?"dayWeeks":pref.mode==="month"?"months":"weeks";}
  function renderPeriodControls(){
    const custom=!!periodDraft||pref.range==="custom",unit=CWSL.t(["day","week"].includes(pref.mode)?"weken":"maanden");
    const options=PERIOD_CHOICES[pref.mode].map(value=>CWSL.html`<option value="${value}">${value} ${unit}</option>`).join("")+CWSL.html('<option value="custom">Vrije periode</option>');
    for(const id of ["periodPreset","capMobilePeriodPreset"]){const select=$("#"+id);if(select.innerHTML!==options)select.innerHTML=options;select.value=custom?"custom":String(pref.mode==="year"?12:pref[periodKey()]);}
    const draft=periodDraft||(pref.range==="custom"?{start:pref.start,end:pref.end,error:""}:null);
    $("#customPeriod").hidden=!draft;
    if(draft){
      for(const [id,key]of [["periodStart","start"],["periodEnd","end"]]){const field=$("#"+id);if(field.value!==draft[key])field.value=draft[key];field.setAttribute("aria-invalid",String(!!draft.error));}
      $("#periodError").textContent=draft.error||"";$("#periodError").hidden=!draft.error;
      $("#cancelPeriodBtn").textContent=pref.range==="custom"?CWSL.t("Herstellen"):CWSL.t("Annuleren");
    }
    const presetWeek=pref.mode==="week"&&pref.range!=="custom";
    for(const id of ["back26Btn","forward26Btn","afterTodayBtn"])$("#"+id).hidden=!presetWeek;
    const navigationUnit=pref.range==="custom"?"Periode":{day:"Dag",week:"Week",month:"Maand",year:"Jaar"}[pref.mode];
    $("#prevBtn").textContent="‹ "+navigationUnit;$("#nextBtn").textContent=navigationUnit+" ›";
    for(const id of ["prevBtn","capMobilePrev"])$("#"+id).title=pref.range==="custom"?CWSL.text`${model.days.length} dagen terug`:CWSL.text`Vorige ${navigationUnit.toLowerCase()}`;
    for(const id of ["nextBtn","capMobileNext"])$("#"+id).title=pref.range==="custom"?CWSL.text`${model.days.length} dagen vooruit`:CWSL.text`Volgende ${navigationUnit.toLowerCase()}`;
  }
  function choosePeriod(value){
    if(value==="custom"){
      const accepted=choose(()=>{periodDraft={start:pref.start||model.start,end:pref.end||model.end,error:""};});
      if(accepted)$("#periodStart").focus();else renderPeriodControls();return;
    }
    if(!PERIOD_CHOICES[pref.mode].includes(Number(value)))return;
    if(!choose(()=>{if(pref.mode!=="year")pref[periodKey()]=Number(value);pref.range="preset";delete pref.start;delete pref.end;periodDraft=null;}))renderPeriodControls();
  }
  function applyPeriod(){
    const start=$("#periodStart").value,end=$("#periodEnd").value;periodDraft={start,end,error:""};
    if(!start||!end)periodDraft.error="Vul een begin- en einddatum in.";
    else if(!M.validDate(start)||!M.validDate(end))periodDraft.error="Vul geldige datums in.";
    else if(end<start)periodDraft.error="Tot en met moet op of na Van liggen.";
    else try{M.periods({mode:pref.mode,start,end});}catch(error){periodDraft.error=error.message;}
    if(periodDraft.error){renderPeriodControls();return;}
    choose(()=>{pref.range="custom";pref.start=start;pref.end=end;pref.anchor=start;periodDraft=null;});
  }
  function moveToToday(){choose(()=>{
    const start=today();if(pref.range==="custom"){const days=model.days.length;pref.start=start;pref.end=M.iso(M.addDays(start,days-1));}
    pref.anchor=start;periodDraft=null;
  });}
  function resetMenus(){ $("#contextMenu").hidden=true;$("#viewMenu").hidden=true;$("#viewMenuBtn").setAttribute("aria-expanded","false");if($("#capMobileMore"))$("#capMobileMore").open=false; }
  function rowDescriptor(id,label,values,extra={}){return{id,label,values,total:sum(values),...extra};}
  function selectedPeriod(col=null){return col===null?{start:model.start,end:model.end,label:CWSL.t("hele periode")}:model.columns[col];}
  function hourCellLabel(action,row,col=null){
    const label=action==="budget"?"Projectbudget wijzigen":action==="available"?"Personeelscapaciteit wijzigen":action==="planned"?"Daguren wijzigen":"Bronregels bekijken";
    return `${label} voor ${action==="available"?(row?.dept?deptLabel(row.dept):"Alle afdelingen"):row?.label||"Alle afdelingen"}${col===null?"":" · "+model.columns[col].label}`;
  }
  function hourButton(text,label,attributes="",className="cap-cell-value"){
    return CWSL.html`<button type="button" class="${className}" aria-label="${esc(label)}" ${attributes}>${esc(text)}</button>`;
  }
  function activateHours(action,row=null,col=null,event=null){
    // A native double-click must not reopen an editor or clear its draft.
    if(!$("#modalBack").hidden)return;
    const target=event?.target?.closest?.("button,[role=button]")||event?.target?.closest?.("[data-hour-action]")?.querySelector("button");
    target?.focus({preventScroll:true});
    if(viewing())action="sources";
    if(action==="budget")openBudgetEditor(row);else if(action==="available")openAvailability(row,col);else if(action==="planned")openDemandEditor(row,col);else showWhy(row,col);
    if(event?.detail>0)hourPointer={x:event.clientX,y:event.clientY,at:performance.now(),generation:modalGeneration};
  }
  function ignoreRepeatedHourPointer(event){
    if(!hourPointer||$("#modalBack").hidden||hourPointer.generation!==modalGeneration||performance.now()-hourPointer.at>650||event.button!==0||(event.type==="click"&&event.detail===0))return;
    // The second click can land on the newly opened dialog/backdrop at the old
    // cell coordinates. Consume only that repeated gesture, never another button.
    if(Math.abs(event.clientX-hourPointer.x)<=4&&Math.abs(event.clientY-hourPointer.y)<=4){event.preventDefault();event.stopImmediatePropagation();}
  }
  function rowTotals(row){
    const project=row.projectId||null,dept=row.dept||null;
    const available=row.kind==="unlinked"?0:model.budgetTotal(project,dept),planned=row.kind==="unlinked"?row.total:model.requiredTotal(project,dept);
    return {available,planned,remaining:M.round(available-planned)};
  }
  function periodTotals(dept=null){
    if(!dept)return {available:model.availableTotal,planned:model.plannedTotal,remaining:model.remainingTotal};
    const totals=model.departmentTotals.find(item=>item.id===dept);
    return totals?{available:totals.available,planned:totals.planned,remaining:totals.remaining}:{available:0,planned:0,remaining:0};
  }
  function periodMetricRows(dept=null){
    const available=dept?model.supply.get(dept)||model.columns.map(()=>0):model.totalSupply,planned=dept?model.demand(null,dept):model.totalDemand,totals=periodTotals(dept);
    return [
      {key:"capacity",label:CWSL.t("Capaciteit"),values:available,total:totals.available},
      {key:"needed",label:CWSL.t("Benodigd"),values:planned,total:totals.planned},
      {key:"difference",label:CWSL.t("Capaciteitsverschil"),values:available.map((hours,index)=>M.round(hours-planned[index])),total:totals.remaining}
    ];
  }
  function periodRow(dept=pref.dept){return {id:`period:${dept||"all"}`,label:dept?deptLabel(dept):CWSL.t("Alle afdelingen"),dept:dept||null,periodScope:true};}
  function taskLink(f){
    if(!f.taskId||!f.projectId||!st().ganttV2?.byProject?.[f.projectId]?.rows?.some(r=>r.id===f.taskId))return esc(f.taskName||f.taskId||"—");
    return '<button class="btn" data-r03-project="'+esc(f.projectId)+'" data-r03-task="'+esc(f.taskId)+'">'+esc(f.taskName||f.taskId)+' ↗</button>';
  }
  document.addEventListener("click",event=>{
    const button=event.target.closest("[data-r03-task]");
    if(!button)return;
    const target={module:"gantt",projectId:button.dataset.r03Project,taskId:button.dataset.r03Task,openedAt:new Date().toISOString(),expiresAt:new Date(Date.now()+120000).toISOString()};
    CWS.setUi(ui=>{ui.selectedProjectId=target.projectId;ui.globalSearchTarget=target;});
    try{sessionStorage.setItem("cws.globalSearchTarget",JSON.stringify(target));}catch{}
    window.parent.Router.loadApp("gantt");
  });
  const defects=()=>CWSL.get()==="en"?"Overloaded weeks":CWSL.get()==="de"?"Überlastete Wochen":"Overbelaste weken";
  function overloads(){
    if(inlineEdit&&!commitInlineEditor())return;
    const weekly=M.build(st(),{...pref,mode:"week",start:model.start,end:model.end});
    const list=[];
    weekly.columns.forEach((col,i)=>{
      if(col.end<model.start||col.start>model.end)return;
      for(const {id} of weekly.allDepartments){
        if(pref.dept&&id!==pref.dept)continue;
        const free=weekly.supply.get(id)?.[i]||0,used=weekly.demand(null,id)[i];
        if(!(used>free))continue;
        const facts=weekly.facts.filter(f=>f.dept===id&&f.date>=col.start&&f.date<=col.end);
        const sources=new Map();
        for(const f of facts)sources.set(JSON.stringify([f.projectId,f.taskId]),esc(st().projects.byId[f.projectId]?.name||f.projectId||"—")+" "+taskLink(f));
        list.push("<p><strong>"+esc(datesLabel(col.start,col.end))+" · "+esc(deptLabel(id))+" · "+fmt(free-used)+" h ("+percent(used,free)+")</strong><br>"+[...sources.values()].join("<br>")+"</p>");
      }
    });
    openModal({title:defects(),kind:"overloads",html:list.join("")||"0"});
  }
  function renderPeriodSummary(showStatus){
    if(!$("#r03Weeks")){
      const button=document.createElement("button");button.id="r03Weeks";button.className="btn";button.textContent=defects();button.onclick=overloads;
      $("#weekLabel").after(button);
      const reset=document.createElement("button");reset.type="button";reset.className="btn";reset.textContent=CWSL.t("Filters wissen");
      reset.onclick=()=>choose(()=>{pref.dept="";pref.status="Ingepland";selected.clear();});
      button.after(reset);
    }
    const stats=periodMetricRows(),projects=model.columns.map(()=>new Set()),columnByDay=new Map(),catalogue=st().projects.byId;
    model.columns.forEach((column,i)=>M.rangeDays(column.start,column.end).forEach(day=>columnByDay.set(day,i)));
    for(const f of model.facts){
      if(pref.dept&&pref.dept!==f.dept)continue;
      const i=columnByDay.get(f.date);
      if(i!==undefined&&f.hours)projects[i].add(catalogue[f.projectId]?.name||f.projectId);
    }
    $("#capacitySummaryRows").innerHTML=stats.map(metric=>CWSL.html`<tr data-capacity-metric="${metric.key}"><td class="capacity-summary-label" colspan="${viewing()?1:showStatus?5:4}"><strong>${viewing()&&metric.key==="difference"?CWSL.t("Verschil"):metric.label}</strong><span>${CWSL.t(metric.key==="capacity"?"Beschikbare afdelingsuren":metric.key==="needed"?"Ingevulde uren in dezelfde periode":"Capaciteit − benodigd")}</span></td>${metric.values.map((value,index)=>{
      const column=model.columns[index],sign=metric.key==="difference"?(value<0?" capacity-negative":value>0?" capacity-positive":" capacity-zero"):"";
      return CWSL.html`<td class="period-column capacity-summary-value${sign}${column.nonWorking?" nonworking":""}" data-period-start="${column.start}" data-value="${value}" data-nonworking="${column.nonWorking}" title="${esc(metric.label+" · "+datesLabel(column.start,column.end)+" · "+percent(stats[1].values[index],stats[0].values[index])+" · "+[...projects[index]].join(", "))}" data-usage="${metric.key==="capacity"?" · "+percent(stats[1].values[index],value):metric.key==="difference"&&value<0?" h":""}">${fmt(value)}</td>`;
    }).join("")}</tr>`).join("");
  }
  function buildRows(){
    const out=[];
    out.push(rowDescriptor("total",CWSL.t("Totaal projecten"),model.totalDemand,{kind:"total",total:model.requiredTotal()}));
    if(pref.showSummaries)model.departments.filter(d=>!d.unassigned||model.budgetTotal(null,d.id)>0||model.requiredTotal(null,d.id)>0).forEach(d=>out.push(rowDescriptor(`department:${d.id}`,deptLabel(d.id),model.demand(null,d.id),{kind:"department",dept:d.id,total:model.requiredTotal(null,d.id)})));
    if(pref.showProjects){
      model.projects.forEach(p=>{
        const values=model.demand(String(p.id)),open=!!pref.open[p.id];
        out.push(rowDescriptor(`project:${p.id}`,`${p.nr||p.code||p.id} · ${p.name||"Project"}`,values,{kind:"project",projectId:String(p.id),status:p.status||"",open,total:model.requiredTotal(String(p.id))}));
        if(open)model.departments.filter(d=>!d.unassigned||model.budgetTotal(String(p.id),d.id)>0||model.requiredTotal(String(p.id),d.id)>0).forEach(d=>out.push(rowDescriptor(`projectDept:${p.id}|${d.id}`,deptLabel(d.id),model.demand(String(p.id),d.id),{kind:"projectDept",projectId:String(p.id),dept:d.id,total:model.requiredTotal(String(p.id),d.id)})));
      });
      const knownProjects=new Set(model.projects.map(p=>String(p.id))),unlinked=model.wholeFacts.filter(f=>!knownProjects.has(f.projectId));
      if(unlinked.length){const vals=model.columns.map(c=>sum(unlinked.filter(f=>f.date>=c.start&&f.date<=c.end).map(f=>f.hours)));out.push(rowDescriptor("unlinked",CWSL.t("Ongekoppelde bronregels"),vals,{kind:"unlinked",total:sum(unlinked.map(f=>f.hours))}));}
    }
    return out.map(row=>({...row,summary:rowTotals(row)}));
  }
  // Only the interactive body is windowed. Header, summaries, export and print
  // use the complete model. Row and column indices always address that model.
  let gridWindow=null,gridFrame=0,pendingProject="",nativePrint=false;
  function refreshWindow(){
    if(!gridWindow||gridFrame)return;
    gridFrame=requestAnimationFrame(()=>{gridFrame=0;gridWindow?.paint();});
  }
  function createGridWindow({body,wrap,span,rowHTML,cellHTML,reader}){
    const count=model.columns.length,offsets=[0];
    const mounted=new Map();
    const pin=()=>inlineEdit?rows.findIndex(row=>row.id===inlineEdit.rowId):-1;
    // Measure a single lightweight label per row, never the project x day
    // product. This includes wrapped mobile labels and expanded departments.
    function measure(){
      const probe=document.createElement("tbody");
      probe.dataset.capMeasure="";
      probe.setAttribute("aria-hidden","true");
      probe.innerHTML=rows.map((row,i)=>rowHTML(row,i,null,null)).join("");
      body.before(probe);
      sizeProjectColumn(probe);
      const measured=Array.from(probe.rows,row=>row.getBoundingClientRect().height||36);
      for(let i=0;i<rows.length;i++)offsets[i+1]=offsets[i]+measured[i];
      probe.remove();
    }
    function rowAt(pos){
      let lo=0,hi=rows.length;
      while(lo<hi){const mid=(lo+hi)>>1;if(offsets[mid+1]<=pos)lo=mid+1;else hi=mid;}
      return Math.min(rows.length-1,lo);
    }
    const startY=()=>body.getBoundingClientRect().top-wrap.getBoundingClientRect().top+wrap.scrollTop-wrap.clientTop;
    let previous="";
    function paint(force=false){
      const index=pin(),active=document.activeElement?.closest?.("#bodyRows tr[data-row-index]");
      const focus=active?Number(active.dataset.rowIndex):-1;
      const top=wrap.scrollTop-startY(),height=wrap.clientHeight||innerHeight;
      const detail=inlineEdit?.details?.offsetHeight||0;
      const first=Math.max(0,Math.floor(rowAt(top-detail)/4)*4-5);
      const last=Math.min(rows.length,Math.ceil((rowAt(top+height)+1)/4)*4+5);
      const head=$("#headRow .period-column"),step=head?.getBoundingClientRect().width||pref.columnWidth;
      const fixed=head?.offsetLeft||0;
      // Either the prefix is sticky or it scrolls out on a narrow device.
      const left=Math.max(0,wrap.scrollLeft-($("#matrix").classList.contains("prefix-scrolls")?fixed:0));
      const from=Math.min(count-1,Math.max(0,Math.floor(left/step/3)*3-4));
      const to=Math.min(count,Math.ceil((wrap.scrollLeft+wrap.clientWidth-fixed)/step/3)*3+5);
      const end=Math.max(from+1,to),key=[first,last,from,end,index,focus].join("/");
      if(!force&&previous===key)return;
      previous=key;
      const needed=new Set();
      for(let i=first;i<last;i++)needed.add(i);
      if(index>=0)needed.add(index);
      if(focus>=0)needed.add(focus);
      for(const [i,tr] of mounted)if(!needed.has(i)){tr.remove();mounted.delete(i);}
      body.querySelectorAll("tr[data-cap-gap]").forEach(node=>node.remove());
      let cursor=body.firstElementChild,at=0;
      function gap(stop){
        if(stop<=at)return;
        const spacer=document.createElement("tr");spacer.dataset.capGap="";
        spacer.setAttribute("aria-hidden","true");
        const cell=spacer.insertCell();cell.colSpan=span;
        cell.style.height=(offsets[stop]-offsets[at])+"px";
        body.insertBefore(spacer,cursor);
      }
      for(const i of [...needed].sort((a,b)=>a-b)){
        gap(i);
        let tr=mounted.get(i);
        // Keep the actual input and focused button connected across scrolls.
        const pinned=i===index?inlineEdit.col:i===focus?document.activeElement?.closest("[data-col]")?.dataset.col:null;
        const a=pinned==null?from:Math.min(from,+pinned),b=pinned==null?end:Math.max(end,+pinned+1);
        if(!tr){
          const html=rowHTML(rows[i],i,a,b);
          if(cursor)cursor.insertAdjacentHTML("beforebegin",html);
          else body.insertAdjacentHTML("beforeend",html);
          tr=cursor?cursor.previousElementSibling:body.lastElementChild;
          mounted.set(i,tr);
        }else if(tr._start!==a||tr._end!==b){
          // Reuse the overlapping cells during sideways movement.
          tr.querySelectorAll("[data-cap-skip]").forEach(node=>node.remove());
          for(const cell of tr.querySelectorAll("[data-col]")){
            const col=+cell.dataset.col;
            if(col<a||col>=b)cell.remove();
          }
          const prefix=skipDays(a)+cellHTML(rows[i],i,a,Math.min(b,tr._start));
          const suffix=cellHTML(rows[i],i,Math.max(a,tr._end),b)+skipDays(count-b);
          const retained=tr.querySelector("[data-col]");
          if(retained)retained.insertAdjacentHTML("beforebegin",prefix);
          else tr.insertAdjacentHTML("beforeend",prefix);
          tr.insertAdjacentHTML("beforeend",suffix);
        }
        tr._start=a;tr._end=b;
        cursor=tr.nextElementSibling;
        if(cursor?.hasAttribute("data-cap-inline-details"))cursor=cursor.nextElementSibling;
        at=i+1;
      }
      gap(rows.length);
    }
    function reveal(id,col=null){
      const i=rows.findIndex(row=>row.id===id);if(i<0)return;
      const y=startY()+offsets[i];
      if(y<wrap.scrollTop+$("#matrix thead").offsetHeight||y+offsets[i+1]-offsets[i]>wrap.scrollTop+wrap.clientHeight)
        wrap.scrollTop=Math.max(0,y-wrap.clientHeight/2);
      if(col!==null){
        const header=$("#headRow").querySelectorAll("[data-period-start]")[col];
        if(header){
          const prefix=$("#matrix").classList.contains("prefix-scrolls")?0:$("#headRow .period-column").offsetLeft;
          if(header.offsetLeft<wrap.scrollLeft+prefix)wrap.scrollLeft=header.offsetLeft-prefix;
          else if(header.offsetLeft+header.offsetWidth>wrap.scrollLeft+wrap.clientWidth)wrap.scrollLeft=header.offsetLeft+header.offsetWidth-wrap.clientWidth;
        }
      }
      paint(true);
    }
    return {paint,reveal,measure};
  }
  function skipDays(span){
    return span>0?`<td data-cap-skip aria-hidden="true" colspan="${span}"></td>`:"";
  }
  function renderTable(){
    captureInlineEditor();
    const table=$("#matrix");
    const reader=viewing();
    const showStatus=!reader&&window.matchMedia("(min-width:761px)").matches;
    // Fixed table layout reads colgroup before the first (grouped week) row.
    // Declare the real columns so a colspan cannot redistribute sticky widths.
    $("#matrixColumns").innerHTML=`<col class="matrix-label-col">${showStatus?'<col class="matrix-status-col">':""}${reader?"":'<col class="matrix-total-col" span="3">'}${model.columns.map(()=>'<col class="matrix-period-col">').join("")}`;
    const dayView=pref.mode==="day",group=$("#weekGroupRow");group.hidden=!dayView;table.classList.toggle("has-day-weeks",dayView);
    group.innerHTML=dayView?CWSL.html`<th colspan="${viewing()?1:showStatus?5:4}" class="calendar-group-lead">${reader?CWSL.t("Uren"):"Projecttotalen · daguren in de gekozen periode"}</th>${M.weekGroups(model.columns).map(g=>CWSL.html`<th scope="colgroup" colspan="${g.span}" class="week-group${g.nonWorking?" nonworking":""}" data-iso-week="${g.key}">${reader?`<b>${esc(g.label)}</b>`:esc(g.label)}</th>`).join("")}`:"";
    table.style.setProperty("--period-width",`${pref.columnWidth}px`);
    const totalsWidth=reader?"":"var(--status-width) + var(--total-width) + var(--total-width) + var(--total-width) + ";
    table.style.width=`max(100%, calc(var(--label-width) + ${totalsWidth}${model.columns.length*pref.columnWidth}px))`;
    $("#headRow").innerHTML=CWSL.html`<th class="sticky" scope="col">Project / afdeling<span>Vaste kolommen · uren</span></th>${showStatus?CWSL.html('<th class="status-column" scope="col">Status</th>'):""}${reader?"":CWSL.html`<th class="available-column" scope="col">Beschikbaar<span>projectbudget</span></th><th class="total-column" scope="col">Benodigd<span>hele planning</span></th><th class="remaining-column" scope="col">Verschil<span>beschikbaar − benodigd</span></th>`}${model.columns.map(c=>CWSL.html`<th scope="col" class="period-column${c.nonWorking?" nonworking":""}" data-period-start="${c.start}" data-nonworking="${c.nonWorking}" title="${esc(datesLabel(c.start,c.end))}${c.nonWorking?" · Geen werkdagen volgens de bedrijfskalender":""}">${esc(c.label)}<span>${esc(c.detail)}</span></th>`).join("")}`;
    renderPeriodSummary(showStatus);
    const palette=reportCellPalette(),body=$("#bodyRows"),wrap=$("#matrixWrap");
    const span=(reader?1:showStatus?5:4)+model.columns.length;
    const windowed=!nativePrint&&(rows.length>72||rows.length*model.columns.length>2400);
    table.toggleAttribute("data-windowed",windowed);
    function cellHTML(r,ri,start,end){
      let html="";
      for(let i=start;i<end;i++){
        const v=r.values[i];
        const c=model.columns[i],action=r.kind==="unlinked"?"sources":"planned";
        let cn="period-column hour-cell",title=`${fmt(v)} uur benodigd in ${c.label}. Klik om de uren direct in dit veld te wijzigen.`;
        if(reader)title=[r.label,c.label,fmt(v)+" "+CWSL.t("uur")].join(" · ");
        if(v>0)cn+=" has-hours "+(r.summary.remaining<0?"over-budget":"within-budget");
        const colors=palette(r,i),color=colors.background;if(colors.labels)title+=` Afdeling: ${colors.labels}.`;
        if(c.nonWorking){cn+=" nonworking";title="Geen werkdagen volgens de bedrijfskalender. "+title;}
        html+=CWSL.html`<td class="${cn}" data-cell-row="${ri}" data-col="${i}" data-value="${v??""}" data-nonworking="${c.nonWorking}" ${v>0&&color&&pref.showHeatmap?`style="--department-color:${color}"`:""} data-hour-action="${reader?"sources":action}" title="${esc(title)}">${hourButton(v?fmt(v):"",reader?title:hourCellLabel(action,r,i))}</td>`;
      }
      return html;
    }
    function rowHTML(r,ri,a,b){
      const expandable=r.kind==="project",sub=r.kind==="projectDept";
      const cls=[r.kind==="heatmap"?"heatmap-row":"",r.kind==="project"?"project-row":"",r.kind==="department"?"department-title":"",r.kind==="total"||r.kind==="remaining"?"total-row":"",sub?"subrow":"",selected.has(r.id)?"is-selected":""].filter(Boolean).join(" ");
      const label=CWSL.html`<div class="row-label">${!reader&&r.kind==="project"?CWSL.html`<input type="checkbox" class="row-check" aria-label="Selecteer ${esc(r.label)}" data-select-row="${ri}" ${selected.has(r.id)?"checked":""}>`:""}${expandable?CWSL.html`<button class="toggle" data-toggle-row="${ri}" aria-expanded="${r.open}" aria-label="${r.open?"Inklappen":"Uitklappen"} ${esc(r.label)}">${r.open?"▾":"▸"}</button>`:""}<span>${esc(r.label)}</span><button class="row-menu" data-menu-row="${ri}" aria-label="Acties ${esc(r.label)}">⋯</button></div>`;
      if(a===null)return `<tr class="${cls}"><td class="sticky">${label}</td></tr>`;
      const cells=skipDays(a)+cellHTML(r,ri,a,b)+skipDays(model.columns.length-b);
      const summary=r.summary,availableButton=r.kind!=="unlinked",plannedButton=summary.planned!==null,plannedAction=r.kind==="unlinked"?"sources":"planned",remainingClass=summary.remaining===null?"":summary.remaining<0?"bad":"positive";
      const availableText=summary.available===null?"—":fmt(summary.available),plannedText=summary.planned===null?"—":fmt(summary.planned);
      return CWSL.html`<tr data-row-index="${ri}" data-row-id="${esc(r.id)}" class="${cls}" aria-selected="${selected.has(r.id)}"><td class="sticky">${label}</td>${showStatus?CWSL.html`<td class="status-column">${esc(CWSL.t(r.status||""))}</td>`:""}${reader?"":CWSL.html`<td class="available-column ${availableButton?"hour-cell":""}" data-summary-available="${summary.available??""}" ${availableButton?'data-hour-action="budget" title="Klik op de uren om het projectbudget te bekijken of te wijzigen."':""}>${availableButton?hourButton(availableText,hourCellLabel("budget",r),`data-edit-available="${ri}"`,"cap-cell-edit"):esc(availableText)}</td><td class="total-column ${plannedButton?"hour-cell":""}" data-row-total="${ri}" data-value="${r.total??""}" data-summary-planned="${summary.planned??""}" ${plannedButton?`data-hour-action="${plannedAction}" title="${plannedAction==="sources"?"Ongekoppelde bronregels bekijken":"Klik om het totaal direct in dit veld te wijzigen."}"`:""}>${plannedButton?hourButton(plannedText,hourCellLabel(plannedAction,r),`data-edit-planned="${ri}"`,"cap-cell-edit"):esc(plannedText)}</td><td class="remaining-column ${remainingClass}" data-summary-remaining="${summary.remaining??""}" ${summary.remaining!==null?'title="Berekend: projectbudget − totale geplande uren. Wijzig projecturen of daguren."':""}>${summary.remaining===null?"—":esc(fmt(summary.remaining))}</td>`}${cells}</tr>`;
    }
    gridWindow=null;
    if(windowed){
      const top=wrap.scrollTop,left=wrap.scrollLeft;
      gridWindow=createGridWindow({body,wrap,span,rowHTML,cellHTML,reader});
      gridWindow.measure();
      body.replaceChildren();
      gridWindow.paint(true);
      wrap.scrollTop=top;wrap.scrollLeft=left;
      gridWindow.paint();
    }else{
      body.innerHTML=rows.map((row,i)=>rowHTML(row,i,0,model.columns.length)).join("");
      sizeProjectColumn();
    }
    if(inlineEdit)mountInlineEditor();
  }
  function sizeProjectColumn(probe){
    const table=$("#matrix"),wrap=$("#matrixWrap");if(!table||!wrap||!table.getBoundingClientRect().width)return;
    if(viewing()){
      const width=Math.min(210,Math.max(112,Math.round(wrap.clientWidth*.36)));
      table.style.setProperty("--label-width",width+"px");
      table.dataset.labelWidth=String(width);
      table.classList.remove("prefix-scrolls");
      return;
    }
    const numeric=value=>Number.parseFloat(value)||0,textWidth=node=>{const range=document.createRange();range.selectNodeContents(node);return range.getBoundingClientRect().width;};
    let needed=0;
    for(const cell of [$("#headRow>.sticky"),...$$(":scope > tr > .sticky",probe?.dataset?.capMeasure!==undefined?probe:$("#bodyRows"))]){
      const style=getComputedStyle(cell),label=$(".row-label",cell);let content=0;
      if(label){
        const parts=[...label.children],labelStyle=getComputedStyle(label);content=numeric(labelStyle.columnGap)*Math.max(0,parts.length-1);
        for(const part of parts){const partStyle=getComputedStyle(part);content+=(part.tagName==="SPAN"?textWidth(part):part.getBoundingClientRect().width)+(part.classList.contains("row-menu")?0:numeric(partStyle.marginLeft))+numeric(partStyle.marginRight);}
      }else{
        for(const child of cell.childNodes){if(child.nodeType===Node.TEXT_NODE&&!child.textContent.trim())continue;content=Math.max(content,textWidth(child));}
      }
      needed=Math.max(needed,content+numeric(style.paddingLeft)+numeric(style.paddingRight)+numeric(style.borderLeftWidth)+numeric(style.borderRightWidth));
    }
    if(!needed)return;
    const width=Math.ceil(needed);table.style.setProperty("--label-width",`${width}px`);table.dataset.labelWidth=String(width);
    const style=getComputedStyle(table),fixed=width+numeric(style.getPropertyValue("--status-width"))+3*numeric(style.getPropertyValue("--total-width"));
    table.classList.toggle("prefix-scrolls",wrap.clientWidth-fixed<Number(pref.columnWidth));
  }
  function reportCellPalette(){
    const colors=new Map(model.departments.map(d=>[d.id,M.departmentColor(st(),d.id)])),byProject=new Map(),byColumn=new Map(),unlinked=new Map(),projectIds=new Set(model.projects.map(project=>String(project.id))),dayToColumn=new Map();
    model.columns.forEach((column,index)=>M.rangeDays(column.start,column.end).forEach(day=>dayToColumn.set(day,index)));
    const add=(map,key,dept,hours)=>{if(!map.has(key))map.set(key,new Map());const group=map.get(key);group.set(dept,(group.get(dept)||0)+hours);};
    for(const fact of model.facts){if(fact.hours<=0)continue;const column=dayToColumn.get(fact.date);if(column===undefined)continue;add(byProject,`${fact.projectId}|${column}`,fact.dept,fact.hours);add(byColumn,column,fact.dept,fact.hours);if(!projectIds.has(fact.projectId))add(unlinked,column,fact.dept,fact.hours);}
    return(row,column)=>{
      const fixed=row.dept||pref.dept,parts=fixed?[[fixed,1]]:[...(row.projectId?byProject.get(`${row.projectId}|${column}`):(row.kind==="unlinked"?unlinked:byColumn).get(column))||[]];
      if(!parts.length)return {background:"",labels:""};
      const labels=parts.map(([dept])=>deptLabel(dept)).join(", ");
      if(parts.length===1)return {background:colors.get(parts[0][0])||"#e8edf3",labels};
      const total=parts.reduce((n,[,hours])=>n+hours,0);let cursor=0;
      const stops=parts.map(([dept,hours])=>{const first=cursor;cursor+=100*hours/total;return `${colors.get(dept)||"#e8edf3"} ${first.toFixed(3)}% ${cursor.toFixed(3)}%`;});
      return {background:`linear-gradient(90deg,${stops.join(",")})`,labels};
    };
  }
  function mobileDepartmentRow(dept){return rowDescriptor(`department:${dept}`,deptLabel(dept),model.demand(null,dept),{kind:"department",dept,periodScope:true,total:model.demandTotal(null,dept),summary:periodTotals(dept)});}
  function renderMobile(){
    const filter=$("#capMobileDept");if(!filter)return;
    filter.innerHTML=$("#deptSel").innerHTML;filter.value=pref.dept;
    $("#capMobileStatus").value=pref.status;$("#capMobileColumnWidth").value=String(pref.columnWidth);$("#capMobileEditHours").disabled=!(CWS.hasPermission?.("edit_planning")||CWS.hasPermission?.("admin_settings"));
    $("#capMobilePeriod").textContent=datesLabel(model.start,model.end);
    $("#capMobileScope").textContent=CWSL.text`${model.columns.length} ${pref.mode==="day"?CWSL.t("dagen"):pref.mode==="week"?CWSL.t("weken"):CWSL.t("maanden")} · ${pref.status==="Alle"?CWSL.t("Alle projectstatussen"):pref.status} · ${model.projects.length} projecten`;
    if(viewing()){
      // Keep narrowed scopes visible while the filters are closed.
      $("#capMobileScope").textContent=[
        pref.dept?deptLabel(pref.dept):"",
        pref.status==="In te plannen"?CWSL.t("Prognose"):""
      ].filter(Boolean).join(" · ");
    }
    $(".cap-shell").classList.toggle("cap-mobile-matrix",viewing()||pref.mobileView==="matrix");
    $("#capMobileMatrix").textContent=pref.mobileView==="matrix"?CWSL.t("Afdelingskaarten tonen"):CWSL.t("Projectmatrix tonen");
    $$("[data-cap-mobile-view]").forEach(button=>{const active=button.dataset.capMobileView===pref.mode;button.classList.toggle("active",active);button.setAttribute("aria-pressed",String(active));});
    $("#capMobileCards").innerHTML=model.departments.length?model.departments.filter(d=>!d.unassigned||model.budgetTotal(null,d.id)>0||model.requiredTotal(null,d.id)>0||(model.supply.get(d.id)||[]).some(hours=>hours>0)).map(d=>{
      const {available,planned:needed,remaining}=periodTotals(d.id);
      return CWSL.html`<article class="cap-mobile-card ${remaining<0?"bad":remaining>0?"ok":"neutral"}" data-mobile-department="${esc(d.id)}" data-needed="${needed}" data-available="${available}" data-remaining="${remaining}"><header><h2>${esc(deptLabel(d.id))}</h2><button data-mobile-dept-menu="${esc(d.id)}" aria-label="Acties ${esc(deptLabel(d.id))}">⋯</button></header><p class="cap-mobile-card-scope">Gekozen periode</p><p>Capaciteit <button class="cap-mobile-why" data-mobile-edit-available="${esc(d.id)}" aria-haspopup="dialog" aria-label="Personeelscapaciteit wijzigen voor ${esc(deptLabel(d.id))}">${fmt(available)} u</button> · Benodigd <button class="cap-mobile-why" data-mobile-edit-planned="${esc(d.id)}" aria-haspopup="dialog" aria-label="Daguren wijzigen voor ${esc(deptLabel(d.id))}">${fmt(needed)} u</button></p><div class="cap-mobile-card-footer"><strong class="cap-mobile-remaining">${CWSL.t("Capaciteitsverschil")} ${fmt(remaining)} u</strong><button class="cap-mobile-why" data-mobile-why="${esc(d.id)}" aria-label="Bronregels voor ${esc(deptLabel(d.id))} in de gekozen periode: ${fmt(needed)} uur ingepland">Bronregels</button></div></article>`;
    }).join(""):CWSL.html('<p class="cap-mobile-empty">Geen afdelingen binnen deze selectie.</p>');
  }
  function render(){
    try{
      const wrap=$("#matrixWrap"),position={top:wrap.scrollTop,left:wrap.scrollLeft};if(!inlineEdit){applySearchTarget();applyGlobalDepartment();}model=M.build(st(),pref);
      const filter=$("#deptSel"),options=CWSL.html('<option value="">Alle afdelingen</option>')+model.allDepartments.map(d=>CWSL.html`<option value="${esc(d.id)}">${esc(deptLabel(d.id))}</option>`).join("");if(filter.innerHTML!==options)filter.innerHTML=options;filter.value=model.dept;pref.dept=model.dept;
      if(pref.dept&&!model.allDepartments.some(d=>d.id===pref.dept)){pref.dept="";model=M.build(st(),pref);filter.value="";}
      $("#statusSel").value=pref.status;
      const picker = $("#capacityProjectSearch");
      picker.setItems(model.projects.map(p=>({id:String(p.id),label:[p.nr||p.code,p.name||p.id].filter(Boolean).join(" · ")})),selected.size===1?[...selected][0].replace(/^project:/,""):"");
      $(".capacity-titlebar h1").textContent=CWSL.t(pref.status==="Ingepland"?"Capaciteit":"Prognose");
      $(".cap-shell").classList.toggle("compact",pref.compact);
      rows=buildRows();renderMobile();renderTable();wrap.scrollTop=position.top;wrap.scrollLeft=position.left;
      gridWindow?.paint();
      if(pendingProject){gridWindow?.reveal(pendingProject);pendingProject="";}
      const totals=periodTotals();$("#availablePill").textContent=fmt(totals.available)+CWSL.t(" u");$("#plannedPill").textContent=fmt(totals.planned)+CWSL.t(" u");$("#remainingPill").textContent=fmt(totals.remaining)+CWSL.t(" u");$("#remainingPill").classList.toggle("negative",totals.remaining<0);$("#remainingPill").classList.toggle("zero",totals.remaining===0);$("#pctPill").textContent=percent(totals.planned,totals.available);$("#totalPill").textContent=CWSL.text`Capaciteit ${fmt(totals.available)} u · Benodigd ${fmt(totals.planned)} u in de gekozen periode`;
      $("#capacityKpiPeriod").textContent=datesLabel(model.start,model.end);
      $("#availablePill").title=CWSL.t("Beschikbare afdelingsuren in de gekozen periode. Klik om de personeelscapaciteit te wijzigen.");$("#plannedPill").title=CWSL.t("Opgetelde ingeplande uren in de gekozen periode. Klik om deze daguren te wijzigen.");
      $("#availablePill").setAttribute("aria-label",hourCellLabel("available",periodRow())+" · "+datesLabel(model.start,model.end));$("#plannedPill").setAttribute("aria-label",hourCellLabel("planned",periodRow())+" · "+datesLabel(model.start,model.end));
      $("#scopeExplanation").textContent=CWSL.t("Samenvatting per datumkolom: beschikbare afdelingsuren, benodigde uren en verschil. Vaste projectkolommen: projectbudget en totaal geplande uren over de hele planning.");
      const pct=totals.available>0?100*totals.planned/totals.available:totals.planned?100:0;$("#progressFill").style.width=Math.min(100,pct)+"%";$("#progressFill").style.background=pct>100?"#c33434":"#008675";
      $("#weekLabel").textContent=datesLabel(model.start,model.end);$("#scopeLabel").textContent=CWSL.text`${model.projects.length} projecten · status ${pref.status} · ${pref.dept?deptLabel(pref.dept):CWSL.t("alle afdelingen")}`;
      $$("[data-cap-view]").forEach(b=>{const on=b.dataset.capView===pref.mode;b.classList.toggle("active",on);b.setAttribute("aria-pressed",String(on));});renderPeriodControls();
      try{if(window.parent!==window&&window.parent.document.body.dataset.activeApp==="capaciteit"){const label=window.parent.document.getElementById("moduleSubtitle");if(label)label.textContent=$("#scopeLabel").textContent;}}catch(_){}
      const allOpen=model.projects.length>0&&model.projects.every(p=>pref.open[p.id]);$("#expandBtn").textContent=allOpen?CWSL.t("Projecten inklappen"):CWSL.t("Projecten uitklappen");
      $("#rowCount").textContent=CWSL.text`${rows.length} regels · ${model.columns.length} ${pref.mode==="day"?CWSL.t("dagen"):pref.mode==="week"?CWSL.t("weken"):CWSL.t("maanden")}`;
      $(".cap-shell").classList.toggle("compact",pref.compact);
      for(const [id,key]of [["showHeatmap","showHeatmap"],["showProjects","showProjects"],["showSummaries","showSummaries"],["compactRows","compact"]])$("#"+id).checked=pref[key];
      const notices=[];
      if(model.unlinkedHours)notices.push(`${fmt(model.unlinkedHours)} uur heeft geen gekoppelde Gantt-bronregel. Deze uren blijven zichtbaar onder Ongekoppelde bronregels.`);
      if(model.departments.some(d=>d.unassigned&&(model.budgetTotal(null,d.id)>0||model.requiredTotal(null,d.id)>0)))notices.push(`Zonder afdeling bundelt bestaande project- en planninguren zonder actieve afdeling. De oorspronkelijke bronnen blijven behouden; verwijderde afdelingen worden niet opnieuw aangemaakt.`);
      $("#notice").hidden=!notices.length;$("#notice").textContent=notices.join(" ");
      $("#columnWidth").value=String(pref.columnWidth);$("#editHoursBtn").disabled=!(CWS.hasPermission?.("edit_planning")||CWS.hasPermission?.("admin_settings"));
      renderSelection();document.body.dataset.capacityReady="true";
    }catch(error){$("#notice").hidden=false;$("#notice").textContent=CWSL.t("Capaciteit kon niet laden. Probeer het scherm opnieuw te openen. ")+String(error.message||error);console.error("Capaciteit",error);}
  }
  function scheduleRender(){if(queued)return;queued=true;requestAnimationFrame(()=>{queued=false;render();});}
  function choose(action){if(inlineEdit&&!commitInlineEditor())return false;action();storePrefs();render();return true;}
  function move(amount){choose(()=>{
    if(pref.range==="custom"){
      const shift=amount*model.days.length;pref.start=M.iso(M.addDays(pref.start,shift));pref.end=M.iso(M.addDays(pref.end,shift));pref.anchor=pref.start;
    }else{
      const d=M.date(pref.anchor);if(pref.mode==="year")d.setUTCFullYear(d.getUTCFullYear()+amount);else if(pref.mode==="month")d.setUTCMonth(d.getUTCMonth()+amount,1);else d.setUTCDate(d.getUTCDate()+amount*(pref.mode==="week"?7:1));pref.anchor=M.iso(d);
    }
    periodDraft=null;
  });}
  function closeModal(){
    // Never leave an edit callback attached to a read-only WHY dialog.
    modalAction=null;modalKind=null;editSession=null;demandEditSession=null;budgetEditSession=null;hourPointer=null;$("#modalOk").onclick=null;$("#modalExtra").replaceChildren();$("#modalBack").hidden=true;$("#modalBack").classList.remove("show");$("#modalBody").replaceChildren();
    if(restoreFocus?.isConnected)restoreFocus.focus();restoreFocus=null;
  }
  function openModal({title,kind,html,ok="OK",action=null,cancel=false,extra=[]}){
    const focus=document.activeElement;modalAction=null;$("#modalOk").onclick=null;$("#modalExtra").replaceChildren();editSession=null;demandEditSession=null;budgetEditSession=null;resetMenus();
    modalGeneration++;restoreFocus=focus;modalKind=kind;$("#modalTitle").textContent=title;$("#modalBody").innerHTML=html;$("#modalOk").textContent=ok;$("#modalOk").disabled=false;$("#modalCancel").hidden=!cancel;$("#modalBack").hidden=false;$("#modalBack").classList.add("show");
    modalAction=action;$("#modalOk").onclick=()=>{if(modalAction)modalAction();else closeModal();};
    extra.forEach(({label,fn,disabled=false})=>{const b=document.createElement("button");b.type="button";b.textContent=label;b.disabled=disabled;b.onclick=fn;$("#modalExtra").appendChild(b);});
    $("#modalBox").focus();
  }
  function scopeFacts(row,col=null){const period=col===null?plannedScope(row,col):model.columns[col];return (col===null?model.wholeFacts:model.facts).filter(f=>f.date>=period.start&&f.date<=period.end&&(!row?.dept||f.dept===row.dept)&&(!row?.projectId||f.projectId===row.projectId)&&(row?.kind!=="unlinked"||!model.projects.some(p=>String(p.id)===f.projectId)));}
  function scopeSupply(row,col=null){const arr=row?.dept?model.supply.get(row.dept)||model.totalSupply:model.totalSupply;return col===null?sum(arr):arr[col]||0;}
  function showWhy(row,col=null){
    if(inlineEdit&&!commitInlineEditor())return;
    const period=col===null?plannedScope(row,col):model.columns[col],facts=scopeFacts(row,col),planned=sum(facts.map(f=>f.hours)),available=row?.periodScope?scopeSupply(row,col):row?.kind==="unlinked"?0:model.budgetTotal(row?.projectId||null,row?.dept||null),wholePlanned=row?.periodScope||row?.kind==="unlinked"?planned:model.requiredTotal(row?.projectId||null,row?.dept||null);
    const sources=facts.map(f=>{
      const p=st().projects?.byId?.[f.projectId]||{},res=st().resources?.byId?.[f.resourceId],emp=(st().settings?.tables?.employees||[]).find(e=>String(e.id)===String(f.resourceId));
      const working=!M.globalNonWorking(st(),f.date)&&!(emp&&M.employeeNonWorking(st(),emp,f.date));
      const source=String(f.hoursSource||f.allocationMode||"").includes("manual")?"Handmatig":f.hoursSource==="gantt-override"?"Verplaatste Gantt-taak":f.unlinked?"Ongekoppelde bron":"Auto / projecturen";
      return CWSL.html`<tr><td>${esc(f.date.split("-").reverse().join("-"))}</td><td>${esc(deptLabel(f.dept))}</td><td>${esc(p.nr||p.code||f.projectId||"—")}</td><td>${esc(p.name||"—")}</td><td>${taskLink(f)}</td><td>${esc(res?.name||emp?.name||f.resourceId||"—")}</td><td data-why-hours="${f.hours}">${fmt(f.hours)}</td><td>${esc(source)}</td><td>${working?"Ja":"Nee"}</td></tr>`;
    }).join("");
    openModal({title:CWSL.text`WHY · ${row?.dept?deptLabel(row.dept):row?.projectId?(st().projects.byId[row.projectId]?.name||row.projectId):CWSL.t("Alle afdelingen")} · ${period.label}`,kind:"why",html:CWSL.html`<p>${esc(datesLabel(period.start,period.end))} · status ${esc(CWSL.t(pref.status))} · ${esc(CWSL.t(row?.projectId?"projectscope":"afdelingsscope"))}</p><div class="cap-kpi-detail"><span>${CWSL.t(row?.periodScope?"Capaciteit in selectie":"Projectbudget")} <strong>${fmt(available)} u</strong></span><span>Benodigd in selectie <strong id="whyTotal">${fmt(planned)} u</strong></span><span>${CWSL.t(row?.periodScope?"Verschil in selectie":"Verschil hele planning")} <strong>${fmt(available-wholePlanned)} u</strong></span></div>${sources?CWSL.html`<table class="detail-table"><thead><tr>${["Datum","Afdeling","Project","Projectnaam","Taak","Resource","Uren","Bron","Werkbare dag"].map(h=>CWSL.html`<th>${CWSL.t(h)}</th>`).join("")}</tr></thead><tbody>${sources}</tbody></table>`:CWSL.html("<p>Geen Gantt-bronregels binnen deze selectie.</p>")}`,extra:viewing()?[]:[{label:CWSL.t("Daguren wijzigen"),fn:()=>openDemandEditor(row,col),disabled:row?.kind==="unlinked"},...(row?.dept&&row.dept!==M.UNASSIGNED?[{label:CWSL.t("Personeelscapaciteit"),fn:()=>openCapacity(row.dept,period.start,period)}]:[])]});
  }
  function plannedScope(row,col){
    const scope={projectId:row?.projectId||"",dept:row?.dept||pref.dept,status:pref.status};
    if(col!==null)return {...scope,...selectedPeriod(col)};
    if(row?.periodScope)return {...scope,start:model.start,end:model.end,label:CWSL.t("gekozen periode")};
    const bounds=M.planningBounds(st(),scope),dates=[bounds.start,bounds.end].concat(model.wholeFacts.filter(f=>(!scope.projectId||f.projectId===scope.projectId)&&(!scope.dept||f.dept===scope.dept)).map(f=>f.date)).filter(Boolean).sort();
    return {...scope,start:dates[0]||model.start,end:dates.at(-1)||model.end,label:CWSL.t("hele planning")};
  }
  function inlineDemandSources(scope,extra={}){
    return CWS.gantt.dailyEditSources(st(),{...scope,dept:scope.dept===M.UNASSIGNED?"":scope.dept,...extra}).filter(source=>scope.dept!==M.UNASSIGNED||model.displayDepartment(source.dept)===M.UNASSIGNED);
  }
  function inlineSourceGroups(sources){
    const groups=new Map();
    for(const source of sources){const key=JSON.stringify([source.type,source.projectId,source.taskId,source.assignmentId||""]);if(!groups.has(key))groups.set(key,{key,sources:[],label:`${source.name} · ${deptLabel(source.dept)}${inlineEdit?.scope.projectId?"":` · ${st().projects?.byId?.[source.projectId]?.nr||source.projectId}`}`});groups.get(key).sources.push(source);}
    return [...groups.values()];
  }
  function configureInlineDemand(session){
    const editable=session.sources.filter(canEditDemand),positive=editable.some(source=>source.hours>0);
    session.choices=[];session.choice="";session.needsChoice=false;session.extension=false;session.allowExtend=false;session.readOnly=false;
    if(!session.sources.length){
      session.extension=true;
      const candidates=session.scope.projectId?inlineDemandSources(session.scope,{start:session.date,end:session.date,includeUnscheduled:true}).filter(canEditDemand):[];
      session.choices=inlineSourceGroups(candidates);session.needsChoice=true;
      if(!session.choices.length){session.readOnly=true;session.reason="Er is geen bewerkbare taak voor deze selectie. Voeg eerst een taak toe in Gantt of een planningregel in Afdelingsplanning.";}
      return;
    }
    if(!editable.length){session.readOnly=true;session.reason=session.sources.find(source=>source.reason)?.reason||demandReadOnlyReason(session.sources[0])||"Deze uren zijn alleen leesbaar.";return;}
    if(!positive){session.choices=inlineSourceGroups(editable);session.needsChoice=session.choices.length>1;if(!session.needsChoice)session.choice=session.choices[0]?.key||"";}
  }
  function openInlineEditor(cell,row,col,action,typed=""){
    if(viewing())return typed?undefined:activateHours("sources",row,col);
    if(action!=="budget"&&action!=="planned")return activateHours(action,row,col);
    if(inlineEdit?.rowId===row.id&&inlineEdit.col===col&&inlineEdit.action===action){$("[data-cap-inline-hours]",inlineEdit.editor)?.focus({preventScroll:true});return;}
    if(inlineEdit&&!commitInlineEditor())return;
    row=rows.find(item=>item.id===row.id)||row;
    if(!CWS.gantt?.dailyEditSources)return toast(CWSL.t("De dagurenmodule wordt nog geladen. Probeer opnieuw."));
    const scope=action==="budget"?{projectId:row.projectId||"",dept:row.dept||pref.dept,status:pref.status}:plannedScope(row,col);
    const value=action==="budget"?row.summary.available:col===null?row.summary.planned:row.values[col];
    const session={rowId:row.id,rowLabel:row.label,action,col,scope,value:inputHours(value),originalValue:inputHours(value),sources:action==="budget"?M.budgetEditSources(st(),scope):inlineDemandSources(scope),choices:[],choice:"",needsChoice:false,extension:false,allowExtend:false,date:scope.start,error:"",readOnly:false,reason:"",focus:true,select:true};
    inlineEdit=session;
    if(action==="budget"){
      session.readOnly=!canEditBudget()||!session.sources.length;session.reason=!canEditBudget()?"Projecturen zijn voor uw rol alleen leesbaar.":!session.sources.length?"Kies een project en afdeling om beschikbare uren in te vullen.":"";
      if(session.sources.length>1){session.needsChoice=true;session.choices=session.sources.map((source,index)=>({key:source.key,sources:[source],label:`${st().projects?.byId?.[source.projectId]?.nr||source.projectId} · ${deptLabel(source.dept)}${session.sources.filter(other=>other.projectId===source.projectId&&other.dept===source.dept).length>1?CWSL.text` · regel ${index+1}`:""}`}));}
    }else{
      session.date=M.rangeDays(scope.start,scope.end).find(day=>!M.globalNonWorking(st(),day))||scope.start;configureInlineDemand(session);
    }
    if(typed)session.value=typed;
    mountInlineEditor();
  }
  function captureInlineEditor(){
    const session=inlineEdit,input=session?.editor&&$("[data-cap-inline-hours]",session.editor);if(!input?.isConnected)return;
    const active=document.activeElement;
    // Read-only cells focus Cancel; preserve it when a save notification redraws the table.
    session.value=input.value;session.focus=active===input||(session.readOnly&&active===$("[data-cap-inline-cancel]",session.details));session.selection=[input.selectionStart,input.selectionEnd];
  }
  function inlineTargetCell(session){
    const row=$$("tr[data-row-id]",$("#bodyRows")).find(tr=>tr.dataset.rowId===session.rowId);if(!row)return null;
    if(session.col===null)return $(session.action==="budget"?"[data-summary-available]":"[data-summary-planned]",row);
    const column=model.columns.findIndex(c=>c.start===session.scope.start&&c.end===session.scope.end);
    return column<0?null:$(`[data-col="${column}"]`,row);
  }
  function mountInlineEditor(){
    const session=inlineEdit;if(!session)return;
    session.details?.remove();const cell=inlineTargetCell(session),editor=document.createElement("span");editor.className="cap-inline-editor";editor.dataset.capInlineEditor="";
    editor.innerHTML=CWSL.html`<input type="text" inputmode="decimal" autocomplete="off" data-cap-inline-hours aria-label="${esc(session.action==="budget"?CWSL.t("Beschikbare uren"):CWSL.t("Benodigde uren"))} ${esc(session.rowLabel)}${session.col===null?"":" · "+esc(session.scope.label)}" aria-describedby="capInlineHelp capInlineError" value="${esc(session.value)}" ${session.readOnly?"disabled":""}>`;
    if(cell){cell.replaceChildren(editor);cell.classList.add("is-inline-editing");}
    session.editor=editor;session.cell=cell;
    const details=document.createElement("tr");details.dataset.capInlineDetails="";details.className="cap-inline-details";
    const span=(window.matchMedia("(min-width:761px)").matches?5:4)+model.columns.length;
    details.innerHTML=CWSL.html`<td colspan="${span}"><div class="cap-inline-controls"><span class="cap-inline-context">${esc(session.rowLabel)}${session.action==="budget"?" · Beschikbaar":` · ${esc(datesLabel(session.scope.start,session.scope.end))}`}</span><span id="capInlineHelp" data-cap-inline-help></span>${session.needsChoice?CWSL.html`<label>${session.action==="budget"?"Project / afdeling":"Taak"}<select data-cap-inline-source aria-label="${session.action==="budget"?"Kies projecturen":"Kies taak voor deze uren"}" ${session.readOnly?"disabled":""}><option value="">${session.action==="budget"?"Kies project en afdeling":"Kies een bestaande taak"}</option>${session.choices.map((choice,index)=>CWSL.html`<option value="${index}" ${session.choice===choice.key?"selected":""}>${esc(choice.label)}</option>`).join("")}</select></label>`:""}${session.extension&&session.scope.start!==session.scope.end?CWSL.html`<label>Dag<input type="date" data-cap-inline-date min="${session.scope.start}" max="${session.scope.end}" value="${session.date}"></label>`:""}<span data-cap-inline-extension></span><button type="button" data-cap-inline-save ${session.readOnly?"disabled":""}>Opslaan</button><button type="button" data-cap-inline-cancel>Annuleren</button><span id="capInlineError" data-cap-inline-error role="alert" ${session.error?"":"hidden"}>${esc(session.error)}</span></div></td>`;
    if(cell)cell.closest("tr").after(details);else{$("#bodyRows").prepend(details);$(".cap-inline-controls",details).prepend(editor);}
    session.details=details;updateInlineHelp();
    const input=$("[data-cap-inline-hours]",editor);
    input.addEventListener("input",()=>{session.value=input.value;session.error="";$("[data-cap-inline-error]",details).hidden=true;input.removeAttribute("aria-invalid");});
    input.addEventListener("keydown",event=>{
      if(event.key==="Escape"){event.preventDefault();event.stopPropagation();cancelInlineEditor();}
      else if(event.key==="Enter"){event.preventDefault();event.stopPropagation();commitInlineEditor({focus:true});}
      else if(event.key==="Tab"){event.preventDefault();event.stopPropagation();commitInlineEditor({next:event.shiftKey?-1:1});}
    });
    $("[data-cap-inline-save]",details).onclick=()=>commitInlineEditor({focus:true});$("[data-cap-inline-cancel]",details).onclick=cancelInlineEditor;
    const picker=$("[data-cap-inline-source]",details);if(picker)picker.onchange=()=>{
      captureInlineEditor();const choice=picker.value===""?null:session.choices[Number(picker.value)];session.choice=choice?.key||"";session.allowExtend=false;session.error="";
      if(session.action==="budget"&&choice)session.value=inputHours(choice.sources[0].hours);
      session.focus=true;session.select=true;mountInlineEditor();
    };
    const date=$("[data-cap-inline-date]",details);if(date)date.onchange=()=>{
      captureInlineEditor();if(!/^\d{4}-\d{2}-\d{2}$/.test(date.value)||date.value<session.scope.start||date.value>session.scope.end)return inlineError("Kies een dag binnen deze kolom.");
      session.date=date.value;configureInlineDemand(session);session.error="";session.focus=false;mountInlineEditor();
    };
    if(session.focus){
      if(session.readOnly)$("[data-cap-inline-cancel]",details).focus({preventScroll:true});
      else{input.focus({preventScroll:true});if(session.select){input.select();session.select=false;}else if(session.selection)input.setSelectionRange(...session.selection);}
      if(cell&&session.col!==null){const wrap=$("#matrixWrap"),box=wrap.getBoundingClientRect(),rect=cell.getBoundingClientRect(),fixed=$("#matrix").classList.contains("prefix-scrolls")?box.left:$("#headRow .remaining-column").getBoundingClientRect().right;if(rect.left<fixed)wrap.scrollLeft+=rect.left-fixed;else if(rect.right>box.right)wrap.scrollLeft+=rect.right-box.right;}
    }
    session.focus=false;
  }
  function updateInlineHelp(){
    const session=inlineEdit;if(!session?.details)return;
    const choice=session.choices.find(item=>item.key===session.choice),sources=choice?.sources||session.sources,extension=sources.find(source=>source.outsideSchedule),help=$("[data-cap-inline-help]",session.details),container=$("[data-cap-inline-extension]",session.details);
    help.textContent=session.readOnly?session.reason:session.action==="budget"?(session.needsChoice&&!choice?CWSL.t("Kies welke projecturen u wilt wijzigen."):CWSL.t("Beschikbare projecturen wijzigen. Enter of Tab slaat op; Escape annuleert.")):session.needsChoice&&!choice?CWSL.t("Kies de taak waarvoor u de uren wilt invullen."):sources.filter(canEditDemand).length>1?CWSL.t("Het nieuwe totaal wordt naar verhouding over de ingevulde dagen verdeeld. Andere perioden blijven gelijk. Enter of Tab slaat op; Escape annuleert."):CWSL.t("Wijzig de uren in het veld. Enter of Tab slaat op; Escape annuleert.");
    container.innerHTML=extension?CWSL.html`<label><input type="checkbox" data-cap-inline-extend ${session.allowExtend?"checked":""}> Taakbereik uitbreiden naar ${esc(datesLabel(extension.requiredExtension.start,extension.requiredExtension.end))}</label>`:"";
    const check=$("[data-cap-inline-extend]",container);if(check)check.onchange=()=>{session.allowExtend=check.checked;};
  }
  function inlineError(message){
    const session=inlineEdit;if(!session)return false;session.error=message;const input=$("[data-cap-inline-hours]",session.editor),error=$("[data-cap-inline-error]",session.details);error.hidden=false;error.textContent=message;input.setAttribute("aria-invalid","true");return false;
  }
  function inlineHourChanges(session,value){
    const choice=session.choices.find(item=>item.key===session.choice);if(session.needsChoice&&!choice)throw new Error(session.action==="budget"?CWSL.t("Kies eerst het project en de afdeling."):CWSL.t("Kies eerst een taak voor deze uren."));
    if(session.action==="budget"){
      if(!canEditBudget())throw new Error(CWSL.t("Projecturen zijn voor uw rol alleen leesbaar."));
      const source=choice?.sources[0]||session.sources[0];return value===source.hours?[]:[{source,hours:value}];
    }
    const targets=choice?.sources||session.sources,editable=targets.filter(canEditDemand),editableKeys=new Set(editable.map(source=>source.key)),fixed=session.sources.filter(source=>!editableKeys.has(source.key));
    if(!editable.length)throw new Error(CWSL.t("Deze bronuren zijn alleen leesbaar."));
    const scale=1000000,fixedUnits=Math.round(fixed.reduce((n,source)=>n+Number(source.hours||0),0)*scale),remaining=Math.round(value*scale)-fixedUnits;
    if(remaining<0)throw new Error(CWSL.text`Het totaal kan niet lager zijn dan ${fmt(fixedUnits/scale)} uur: dat deel is vergrendeld of alleen leesbaar.`);
    if(editable.some(source=>source.outsideSchedule)&&!session.allowExtend)throw new Error(CWSL.t("Bevestig het uitbreiden van het taakbereik om uren op deze dag toe te voegen."));
    const filled=editable.filter(source=>source.hours>0),workdays=editable.filter(source=>!M.globalNonWorking(st(),source.date));
    const weighted=filled.length?filled:workdays.length?workdays:editable,weight=weighted.reduce((n,source)=>n+(filled.length?source.hours:1),0);
    const allocations=weighted.map((source,index)=>{const exact=remaining/10000*(filled.length?source.hours:1)/weight,units=Math.floor(exact)*10000;return {source,index,units,remainder:exact-Math.floor(exact)};});
    let residual=remaining-allocations.reduce((n,item)=>n+item.units,0);
    const priority=[...allocations].sort((a,b)=>b.remainder-a.remainder||a.index-b.index);
    for(const item of priority){if(residual<10000)break;item.units+=10000;residual-=10000;}
    if(residual&&priority[0])priority[0].units+=residual;
    const amounts=new Map(allocations.map(item=>[item.source.key,item.units/scale]));
    return editable.map(source=>({source,hours:amounts.get(source.key)||0,...(source.outsideSchedule?{allowExtend:true}:{})})).filter(({source,hours})=>Math.round(source.hours*scale)!==Math.round(hours*scale));
  }
  function commitInlineEditor(options={}){
    const session=inlineEdit;if(!session)return true;captureInlineEditor();
    if(session.saving)return false;
    if(session.readOnly){cancelInlineEditor(false);return true;}
    if(session.value===session.originalValue&&!session.choice){finishInlineEditor(session,options);return true;}
    const value=M.parseHours(session.value);if(value===null||!Number.isSafeInteger(Math.round(value*1000000)))return inlineError("Vul nul of een positief aantal uren in.");
    let changes;try{changes=inlineHourChanges(session,value);}catch(error){return inlineError(String(error.message||error));}
    if(!changes.length){finishInlineEditor(session,options);return true;}
    try{
      session.saving=true;
      if(session.action==="budget"){
        const expected=structuredClone(st());M.applyBudgetEdits(expected,changes);CWS.setState(s=>M.applyBudgetEdits(s,changes),{reason:"capacity-project-budget-inline-edit"});
        const expectedRows=M.projectBudgetRows(expected),actualRows=M.projectBudgetRows(st()),total=(list,source)=>M.round(list.filter(item=>item.projectId===source.projectId&&model.canonical(item.dept)===model.canonical(source.dept)).reduce((n,item)=>n+item.hours,0));
        if(changes.some(({source})=>total(expectedRows,source)!==total(actualRows,source)))throw new Error(CWSL.t("De wijziging is niet geaccepteerd. Uw invoer blijft hier staan."));
      }else{
        const current=inlineDemandSources(session.scope),roster=list=>JSON.stringify(list.map(source=>[source.key,source.signature,source.hours]).sort((a,b)=>a[0].localeCompare(b[0])));
        if(roster(current)!==roster(session.sources))throw new Error(CWSL.t("De uren in dit veld zijn ondertussen gewijzigd. Uw invoer is behouden. Annuleer en open het veld opnieuw om de actuele uren te gebruiken."));
        CWS.setState(s=>CWS.gantt.applyDailyEdits(s,changes),{reason:"capacity-planned-hours-inline-edit"});
        const fresh=inlineDemandSources(session.scope),byKey=new Map(fresh.map(source=>[source.key,source])),accepted=changes.every(({source,hours})=>byKey.has(source.key)&&Math.round(byKey.get(source.key).hours*1000000)===Math.round(hours*1000000))&&Math.round(fresh.reduce((n,source)=>n+source.hours,0)*1000000)===Math.round(value*1000000);
        if(!accepted)throw new Error(CWSL.t("De wijziging is niet geaccepteerd. Uw invoer blijft hier staan."));
        CWS.audit?.("capacity_planned_hours_inline_edit",{start:session.scope.start,end:session.scope.end,sources:changes.map(({source,hours})=>({type:source.type,projectId:source.projectId,date:source.date,...(source.taskId?{taskId:source.taskId}:{}),...(source.assignmentId?{assignmentId:source.assignmentId}:{}),hours}))});
      }
      finishInlineEditor(session,options);toast(CWSL.t("Uren bijgewerkt. Opslag wordt automatisch bevestigd."));return true;
    }catch(error){session.saving=false;return inlineError(String(error.message||error));}
  }
  function finishInlineEditor(session,options={}){
    const cells=$$("td[data-hour-action]",$("#bodyRows")).filter(cell=>["budget","planned"].includes(cell.dataset.hourAction)),index=cells.indexOf(session.cell),next=options.next?cells[index+options.next]:null;
    let nextTarget=next?{rowId:next.closest("tr").dataset.rowId,col:next.dataset.col===undefined?null:Number(next.dataset.col),action:next.dataset.hourAction}:null;
    if(options.next&&gridWindow){
      let i=rows.findIndex(row=>row.id===session.rowId);
      let c=(session.col??(session.action==="budget"?-2:-1))+options.next;
      if(c>=model.columns.length){i++;c=-2;}
      if(c< -2){i--;c=model.columns.length-1;}
      nextTarget=rows[i]&&rows[i].kind!=="unlinked"?{rowId:rows[i].id,col:c<0?null:c,action:c===-2?"budget":"planned"}:null;
    }
    inlineEdit=null;render();
    if(nextTarget){gridWindow?.reveal(nextTarget.rowId,nextTarget.col);const row=rows.find(item=>item.id===nextTarget.rowId),cell=inlineTargetCell({...session,...nextTarget,scope:nextTarget.col===null?session.scope:model.columns[nextTarget.col]});if(row&&cell)openInlineEditor(cell,row,nextTarget.col,nextTarget.action);}
    else if(options.focus||options.next){inlineTargetCell(session)?.querySelector("button")?.focus({preventScroll:true});}
  }
  function cancelInlineEditor(focus=true){const session=inlineEdit;if(!session)return;inlineEdit=null;render();if(focus)inlineTargetCell(session)?.querySelector("button")?.focus({preventScroll:true});}
  function blurInlineEditor(){const session=inlineEdit;if(!session||session.saving)return;setTimeout(()=>{if(inlineEdit!==session)return;const focus=document.activeElement;if(!session.editor?.contains(focus)&&!session.details?.contains(focus))commitInlineEditor();},0);}
  function openDemandEditor(row=null,col=null){
    if(inlineEdit&&!commitInlineEditor())return;
    if(!CWS.gantt?.dailyEditSources)return toast(CWSL.t("De dagurenmodule wordt nog geladen. Probeer opnieuw."));
    const scope=plannedScope(row,col),project=scope.projectId?st().projects?.byId?.[scope.projectId]:null;
    const sources=CWS.gantt.dailyEditSources(st(),{...scope,dept:scope.dept===M.UNASSIGNED?"":scope.dept}).filter(source=>scope.dept!==M.UNASSIGNED||model.displayDepartment(source.dept)===M.UNASSIGNED);
    const editable=sources.some(canEditDemand),departmentPlanner=String(CWS.getCurrentUser?.()?.role||"").trim().toLowerCase()==="afdelingsplanner";
    openModal({title:CWSL.t("Daguren wijzigen"),kind:"demand-edit",ok:"Uren opslaan",cancel:true,action:saveDemandHours,html:CWSL.html`<p data-demand-scope data-start="${esc(scope.start)}" data-end="${esc(scope.end)}" data-project-id="${esc(scope.projectId)}" data-department="${esc(scope.dept)}">${scope.projectId?CWSL.html`<strong>${esc(project?.nr||scope.projectId)} · ${esc(project?.name||CWSL.t("Project"))}</strong><br>`:""}${esc(datesLabel(scope.start,scope.end))} · ${esc(scope.dept?deptLabel(scope.dept):CWSL.t("Alle afdelingen"))} · status ${esc(CWSL.t(pref.status))}.</p><p>Elke invoer wijzigt de geplande uren op de genoemde dag. Het projectbudget en de uren op andere dagen blijven gelijk. Meerdere taken op één dag hebben elk een eigen invoer. Nul is toegestaan.</p>${departmentPlanner?CWSL.html('<p data-demand-role-policy>Als afdelingsplanner kunt u alleen uren van eigen handmatige planningregels wijzigen. Gantt-taken en gekoppelde bronuren zijn alleen leesbaar.</p>'):""}<div id="demandEditError" class="cap-dialog-error" hidden></div>${sources.length?CWSL.html`<label class="cap-edit-search">Zoeken<input id="demandEditSearch" class="cap-note" placeholder="Datum, project, taak of afdeling" type="search"></label><table class="detail-table cap-demand-table"><thead><tr>${["Project / taak","Afdeling","Datum","Huidige daguren","Nieuwe daguren","Bron"].map(h=>CWSL.html`<th>${CWSL.t(h)}</th>`).join("")}</tr></thead><tbody id="demandRows"></tbody></table><div class="cap-edit-nav" id="demandPages"><button id="demandPrev">‹ Vorige</button><span id="demandPageLabel"></span><button id="demandNext">Volgende ›</button></div>`:CWSL.html('<p data-demand-empty>Er is nog geen taak of planningregel voor deze selectie. Kies een projectregel en voeg de taak toe in Gantt of een handmatige planningregel in Afdelingsplanning.</p>')}`,extra:[{label:CWSL.t("Bronregels / WHY"),fn:()=>showWhy(row,col)}]});
    demandEditSession={sources,scope,drafts:new Map(),page:0,query:"",baseCount:sources.length};$("#modalOk").disabled=!editable;renderDemandRows();
    if(scope.start===scope.end&&scope.projectId&&String(CWS.getCurrentUser?.()?.role||"").trim().toLowerCase()!=="afdelingsplanner"){
      const optional=CWS.gantt.dailyEditSources(st(),{...scope,dept:scope.dept===M.UNASSIGNED?"":scope.dept,includeUnscheduled:true}).filter(source=>source.outsideSchedule&&canEditDemand(source)&&(scope.dept!==M.UNASSIGNED||model.displayDepartment(source.dept)===M.UNASSIGNED));
      if(optional.length){
        const panel=document.createElement("section");panel.className="cap-add-day";panel.innerHTML=CWSL.html`<h3>Dag aan bestaande taak toevoegen</h3><p>Kies de taak waarvan u het bereik naar deze dag wilt uitbreiden. Bestaande daguren blijven behouden; eventuele tussenliggende dagen krijgen nul uur.</p><label>Taak<select id="demandAddTask"><option value="">Kies een bestaande taak</option>${optional.map((source,index)=>CWSL.html`<option value="${index}">${esc(source.name)} · ${esc(deptLabel(source.dept))}</option>`).join("")}</select></label><div id="demandAddFields"></div>`;$("#modalBody").appendChild(panel);
        $("#demandAddTask").onchange=e=>{
          captureDemandEdits();for(const source of demandEditSession.sources.slice(sources.length))demandEditSession.drafts.delete(source.key);demandEditSession.sources=sources.slice();const chosen=e.target.value===""?null:optional[Number(e.target.value)];
          $("#demandAddFields").innerHTML=chosen?CWSL.html`<label>Daguren<input class="cap-input" type="text" inputmode="decimal" data-demand-hours="${sources.length}" value="0" aria-label="Uren ${esc(chosen.name)} op ${esc(chosen.date)}"></label><label><input id="demandAllowExtend" type="checkbox"> Taakbereik uitbreiden naar ${esc(datesLabel(chosen.requiredExtension.start,chosen.requiredExtension.end))}</label>`:"";
          if(chosen)demandEditSession.sources.push(chosen);$("#modalOk").disabled=!editable&&!chosen;
        };
      }
    }
    if($("#demandEditSearch"))$("#demandEditSearch").oninput=e=>{captureDemandEdits();demandEditSession.query=e.target.value.trim().toLocaleLowerCase("nl-NL");demandEditSession.page=0;renderDemandRows();};
  }
  function captureDemandEdits(){
    const session=demandEditSession;if(!session)return;
    $$('[data-demand-hours]').forEach(input=>{const source=session.sources[Number(input.dataset.demandHours)];if(!source)return;if(input.value===inputHours(source.hours))session.drafts.delete(source.key);else session.drafts.set(source.key,{hours:input.value,allowExtend:!!$("#demandAllowExtend")?.checked});});
  }
  function renderDemandRows(){
    const session=demandEditSession,body=$("#demandRows");if(!session||!body)return;
    const entries=session.sources.slice(0,session.baseCount).map((source,index)=>({source,index})).filter(({source})=>{if(!session.query)return true;const project=st().projects?.byId?.[source.projectId]||{};return [source.date,source.date.split("-").reverse().join("-"),source.name,deptLabel(source.dept),project.nr,project.name].join(" ").toLocaleLowerCase("nl-NL").includes(session.query);});
    const pages=Math.max(1,Math.ceil(entries.length/100));session.page=Math.min(session.page,pages-1);const from=session.page*100;
    body.innerHTML=entries.slice(from,from+100).map(({source,index})=>{const project=st().projects?.byId?.[source.projectId]||{},allowed=canEditDemand(source),reason=source.reason||demandReadOnlyReason(source),value=session.drafts.get(source.key)?.hours??inputHours(source.hours);return CWSL.html`<tr data-demand-source="${index}" data-source-date="${esc(source.date)}" class="${M.globalNonWorking(st(),source.date)?"nonworking":""}"><td><strong>${esc(project.nr||source.projectId||"—")} · ${esc(project.name||CWSL.t("Planningregel"))}</strong><br>${esc(source.name)}</td><td>${esc(deptLabel(source.dept))}</td><td>${esc(source.date.split("-").reverse().join("-"))}</td><td data-demand-scope-hours="${source.hours}">${fmt(source.hours)}</td><td><input class="cap-input" type="text" inputmode="decimal" data-demand-hours="${index}" value="${esc(value)}" aria-label="Uren ${esc(source.name)} op ${esc(source.date)}" ${allowed?"":"disabled"}></td><td>${esc(reason||(source.type==="task"?CWSL.t("Gantt-taak"):CWSL.t("Planningregel")))}</td></tr>`;}).join("")||CWSL.html('<tr><td colspan="6">Geen daguren gevonden voor deze zoekterm.</td></tr>');
    $("#demandPageLabel").textContent=entries.length?CWSL.text`${from+1}–${Math.min(from+100,entries.length)} van ${entries.length} dagregels${session.drafts.size?CWSL.text` · ${session.drafts.size} wijzigingen`:""}`:CWSL.t("Geen dagregels");
    $("#demandPrev").disabled=session.page===0;$("#demandNext").disabled=session.page>=pages-1;$("#demandPrev").onclick=()=>{captureDemandEdits();session.page--;renderDemandRows();};$("#demandNext").onclick=()=>{captureDemandEdits();session.page++;renderDemandRows();};
  }
  function saveDemandHours(){
    if(modalKind!=="demand-edit"||!demandEditSession)return;
    const error=message=>{const el=$("#demandEditError");el.hidden=false;el.textContent=message;},changes=[];
    captureDemandEdits();
    for(const [key,draft]of demandEditSession.drafts){
      const source=demandEditSession.sources.find(item=>item.key===key),value=M.parseHours(draft.hours);
      if(!source)continue;
      if(value===null)return error(`Vul geldige daguren in bij ${source.name} op ${source.date}.`);
      if(value===M.round(source.hours))continue;
      if(!canEditDemand(source))return error("Uw rol mag deze bronuren niet wijzigen.");
      if(source.outsideSchedule&&!draft.allowExtend)return error("Bevestig het uitbreiden van het taakbereik om uren op deze dag toe te voegen.");
      changes.push({source,hours:value,...(source.outsideSchedule?{allowExtend:true}:{})});
    }
    if(!changes.length){closeModal();return;}
    try{
      CWS.setState(s=>CWS.gantt.applyDailyEdits(s,changes),{reason:"capacity-planned-day-hours-edit"});
      const fresh=CWS.gantt.dailyEditSources(st(),{...demandEditSession.scope,dept:demandEditSession.scope.dept===M.UNASSIGNED?"":demandEditSession.scope.dept});
      const accepted=changes.every(({source,hours})=>fresh.some(item=>item.key===source.key&&M.round(item.hours)===hours));
      if(!accepted)return error("De wijziging is niet geaccepteerd. Uw invoer blijft hier staan.");
      CWS.audit?.("capacity_planned_day_hours_edit",{sources:changes.map(({source,hours})=>({type:source.type,projectId:source.projectId,date:source.date,...(source.taskId?{taskId:source.taskId}:{}),...(source.assignmentId?{assignmentId:source.assignmentId}:{}),hours}))});
      closeModal();render();toast(CWSL.t("Daguren bijgewerkt in Gantt en capaciteit. Opslag wordt automatisch bevestigd."));
    }catch(e){error(String(e.message||e));}
  }
  function canEditBudget(){return !viewing()&&!!(CWS.hasPermission?.("edit_projects")||CWS.hasPermission?.("admin_settings"));}
  function openBudgetEditor(row=null){
    if(inlineEdit&&!commitInlineEditor())return;
    const scope={projectId:row?.projectId||"",dept:row?.dept||pref.dept,status:pref.status},sources=M.budgetEditSources(st(),scope),editable=canEditBudget();
    openModal({title:CWSL.t("Projectbudget wijzigen"),kind:"budget-edit",ok:"Projecturen opslaan",cancel:true,action:saveBudgetHours,html:CWSL.html`<p>Beschikbaar zijn de ingevulde projecturen. Elke invoer hoort bij één project en afdeling, over het hele project. Deze bedragen zijn dezelfde als in Projecten. Automatisch verdeelde Gantt-taken volgen het aangepaste projectbudget.</p><div id="budgetEditError" class="cap-dialog-error" hidden></div>${sources.length?CWSL.html`<table class="detail-table cap-budget-table"><thead><tr><th>Project</th><th>Afdeling</th><th>Beschikbaar (u)</th></tr></thead><tbody>${sources.map((source,index)=>{const project=st().projects.byId[source.projectId]||{};return CWSL.html`<tr data-budget-source="${index}"><td>${esc(project.nr||source.projectId)} · ${esc(project.name||CWSL.t("Project"))}</td><td>${esc(deptLabel(source.dept))}</td><td><input class="cap-input" type="text" inputmode="decimal" data-budget-hours="${index}" value="${esc(inputHours(source.hours))}" aria-label="Projectbudget ${esc(project.nr||source.projectId)} ${esc(deptLabel(source.dept))} regel ${index+1}" ${editable?"":"disabled"}></td></tr>`;}).join("")}</tbody></table>`:CWSL.html('<p>Geen projecturen in deze selectie. Open een afzonderlijke project- en afdelingsregel om het budget in te vullen.</p>')}${editable?"":CWSL.html("<p>Projecturen zijn voor uw rol alleen leesbaar.</p>")}`});
    budgetEditSession={sources,scope};$("#modalOk").disabled=!editable||!sources.length;
  }
  function saveBudgetHours(){
    if(modalKind!=="budget-edit"||!budgetEditSession||!canEditBudget())return;
    const error=message=>{const el=$("#budgetEditError");el.hidden=false;el.textContent=message;},changes=[];
    for(const input of $$('[data-budget-hours]')){const source=budgetEditSession.sources[Number(input.dataset.budgetHours)],value=M.parseHours(input.value);if(value===null)return error("Vul nul of een positief aantal projecturen in.");if(value!==source.hours)changes.push({source,hours:value});}
    if(!changes.length){closeModal();return;}
    try{
      const expected=structuredClone(st());M.applyBudgetEdits(expected,changes);
      CWS.setState(s=>M.applyBudgetEdits(s,changes),{reason:"capacity-project-budget-edit"});
      const expectedRows=M.projectBudgetRows(expected),actualRows=M.projectBudgetRows(st());
      if(changes.some(({source})=>{const total=rows=>M.round(rows.filter(r=>r.projectId===source.projectId&&model.canonical(r.dept)===model.canonical(source.dept)).reduce((n,r)=>n+r.hours,0));return total(expectedRows)!==total(actualRows);}))return error("De wijziging is niet geaccepteerd. Uw invoer blijft hier staan.");
      closeModal();render();toast(CWSL.t("Projecturen bijgewerkt. Opslag wordt automatisch bevestigd."));
    }catch(e){error(String(e.message||e));}
  }
  function renderCapacityEditor(){
    const session=editSession;if(!session)return;
    const current=st(),from=session.page*7,days=session.days.slice(from,from+7),editable=canEdit(session.dept);
    $("#modalBody").innerHTML=CWSL.html`<p data-capacity-scope data-start="${session.days[0]}" data-end="${session.days.at(-1)}" data-department="${esc(session.dept)}">Gekozen periode: ${esc(datesLabel(session.days[0],session.days.at(-1)))} · ${session.days.length} dagen. Wijzig de beschikbare uren per dag; het periodetotaal wordt berekend. Leeg = standaard; nul = bewust nul. Een handmatige afdelingswaarde geldt alleen op werkdagen. Open een gesloten dag eerst in de bedrijfskalender.</p><div class="cap-edit-nav"><button id="capPrev" ${session.page===0?"disabled":""}>‹ Vorige week</button><span>${esc(datesLabel(days[0],days.at(-1)))}</span><button id="capNext" ${from+7>=session.days.length?"disabled":""}>Volgende week ›</button></div><div id="capEditError" class="cap-dialog-error" hidden></div><table class="detail-table"><thead><tr>${["Datum","Dag","Standaard u","Personeelsuren","Gepland in periode","Personeel − gepland","Opmerking","Bron"].map(h=>CWSL.html`<th>${CWSL.t(h)}</th>`).join("")}</tr></thead><tbody>${days.map(day=>{
      const closed=M.globalNonWorking(current,day),draft=session.drafts.get(day),ov=M.departmentOverride(current,session.dept,day,model.canonical),base=M.baseAvailable(current,session.dept,day,model.canonical),value=draft?draft.hours:ov?String(ov.hours):"",note=draft?draft.note:ov?.note||"",available=closed?0:value===""?base:(M.parseHours(value)??base),needed=sum(model.facts.filter(f=>f.date===day&&f.dept===session.dept).map(f=>f.hours));
      return CWSL.html`<tr data-day="${day}"><td>${day.split("-").reverse().join("-")}</td><td>${M.date(day).toLocaleDateString(CWSL.locale(),{weekday:"short",timeZone:"UTC"})}</td><td>${fmt(base)}</td><td><input class="cap-input" type="text" inputmode="decimal" data-cap-hours="${day}" value="${esc(value)}" placeholder="${base}" aria-label="Personeelsuren ${esc(session.dept)} op ${day}" ${editable&&!closed?"":"disabled"}></td><td>${fmt(needed)}</td><td class="${available-needed<0?"negative":available-needed>0?"positive":"zero"}" data-cap-remaining="${day}" data-needed="${needed}" data-base="${base}">${fmt(available-needed)}</td><td><input class="cap-note" data-cap-note="${day}" value="${esc(note)}" placeholder="Opmerking / reden afwijking" aria-label="Capaciteitsopmerking ${esc(session.dept)} op ${day}" ${editable&&!closed?"":"disabled"}></td><td>${closed?"Gesloten · 0 u":value===""?"Standaard":"Handmatig"}</td></tr>`;
    }).join("")}</tbody></table>${editable?"":CWSL.html("<p>Deze capaciteit is voor uw rol alleen leesbaar.</p>")}`;
    $("#capPrev").onclick=()=>{captureEdits();session.page--;renderCapacityEditor();};$("#capNext").onclick=()=>{captureEdits();session.page++;renderCapacityEditor();};
    $$('[data-cap-hours],[data-cap-note]').forEach(input=>input.addEventListener("input",()=>{
      captureEdits();const day=input.dataset.capHours||input.dataset.capNote,cell=$(`[data-cap-remaining="${day}"]`),hours=session.drafts.get(day)?.hours||"",value=hours===""?Number(cell.dataset.base):(M.parseHours(hours)??Number(cell.dataset.base)),remaining=M.round(value-Number(cell.dataset.needed));cell.textContent=fmt(remaining);cell.classList.toggle("negative",remaining<0);cell.classList.toggle("positive",remaining>0);cell.classList.toggle("zero",remaining===0);
    }));
    $("#modalOk").disabled=!editable;
  }
  function captureEdits(){
    if(!editSession)return;
    $$('[data-cap-hours]').forEach(input=>{
      const day=input.dataset.capHours,note=$(`[data-cap-note="${day}"]`)?.value||"",original=editSession.original.get(day),hours=input.value;
      if(hours!==(original?String(original.hours):"")||note!==(original?.note||""))editSession.drafts.set(day,{hours,note});else editSession.drafts.delete(day);
    });
  }
  function openAvailability(row=null,col=null){
    if(inlineEdit&&!commitInlineEditor())return;
    const period=selectedPeriod(col),dept=row?.dept||pref.dept;
    if(dept===M.UNASSIGNED)return showWhy(row,col);
    if(dept)return openCapacity(dept,period.start,period);
    const activeDepartments=model.departments.filter(d=>!d.unassigned);
    if(activeDepartments.length===1)return openCapacity(activeDepartments[0].id,period.start,period);
    openModal({title:CWSL.t("Personeelscapaciteit"),kind:"capacity-departments",ok:"Sluiten",html:CWSL.html`<p>${esc(datesLabel(period.start,period.end))}. Kies de afdeling waarvan u de personeelsuren per dag wilt wijzigen. Deze medewerkerscapaciteit staat los van de projectbudgetten.</p><table class="detail-table"><thead><tr><th>Afdeling</th><th>Personeelscapaciteit (u)</th><th>Toegang</th></tr></thead><tbody>${activeDepartments.map(d=>CWSL.html`<tr><td>${esc(deptLabel(d.id))}</td><td><button type="button" data-capacity-department="${esc(d.id)}" aria-label="Personeelscapaciteit wijzigen voor ${esc(deptLabel(d.id))}">${fmt(scopeSupply({dept:d.id},col))} u</button></td><td>${canEdit(d.id)?"Wijzigen":"Alleen lezen"}</td></tr>`).join("")}</tbody></table>`});
    $$("[data-capacity-department]").forEach(button=>button.onclick=()=>openCapacity(button.dataset.capacityDepartment,period.start,period));
  }
  function openCapacity(dept,dateHint=model.start,period=null){
    if(!model.isActiveDepartment(dept))return toast(CWSL.t("Kies een actieve afdeling om beschikbare uren te wijzigen."));
    const days=period?M.rangeDays(period.start,period.end):model.days.slice(),first=Math.max(0,days.indexOf(dateHint)),original=new Map(days.map(day=>[day,structuredClone(M.departmentOverride(st(),dept,day,model.canonical))]));
    openModal({title:CWSL.text`Personeelscapaciteit · ${deptLabel(dept)}`,kind:"capacity",html:"",ok:"Opslaan",cancel:true,action:saveCapacity,extra:[{label:CWSL.t("Standaard herstellen"),disabled:!canEdit(dept),fn:()=>{if(!editSession)return;editSession.days.slice(editSession.page*7,editSession.page*7+7).forEach(day=>editSession.drafts.set(day,{hours:"",note:""}));renderCapacityEditor();}}]});
    editSession={dept,days,original,drafts:new Map(),page:Math.floor(first/7)};renderCapacityEditor();
  }
  async function saveCapacity(){
    if(modalKind!=="capacity"||!editSession||!canEdit(editSession.dept))return;
    captureEdits();const session=editSession,changes=[...session.drafts];if(!changes.length){closeModal();return;}
    const error=message=>{const el=$("#capEditError");el.hidden=false;el.textContent=message;};
    for(const [day,draft]of changes){if(draft.hours!==""&&M.globalNonWorking(st(),day))return error(CWSL.t("Open deze dag eerst in de bedrijfskalender.")+" "+day);if(draft.hours!==""&&M.parseHours(draft.hours)===null)return error(`Vul een geldig aantal uren in op ${day}.`);const current=M.departmentOverride(st(),session.dept,day,model.canonical);if(JSON.stringify(current)!==JSON.stringify(session.original.get(day)))return error(`De capaciteit van ${day} is ondertussen gewijzigd. Sluit dit venster en open de actuele waarden.`);}
    const wanted=new Map(changes.map(([day,draft])=>[day,draft.hours===""?null:{hours:M.parseHours(draft.hours),note:draft.note.trim(),updatedAt:new Date().toISOString()}]));
    CWS.setState(s=>{s.capacity=s.capacity||{};s.capacity.availabilityOverrides=s.capacity.availabilityOverrides||{};const actualKey=Object.keys(s.capacity.availabilityOverrides).find(d=>model.canonical(d)===session.dept)||session.dept;const target=s.capacity.availabilityOverrides[actualKey]||(s.capacity.availabilityOverrides[actualKey]={});wanted.forEach((value,day)=>{if(value===null)delete target[day];else target[day]=value;});if(!Object.keys(target).length)delete s.capacity.availabilityOverrides[actualKey];s.capacity.updatedAt=new Date().toISOString();return s;},{reason:"capacity-availability-edit"});
    const accepted=[...wanted].every(([day,val])=>{const now=M.departmentOverride(st(),session.dept,day,model.canonical);return val===null?!now:Number(now?.hours)===val.hours&&String(now?.note||"")===val.note;});
    if(!accepted)return error("De wijziging is niet geaccepteerd. Uw invoer blijft hier staan.");
    CWS.audit?.("capacity_availability_edit",{department:session.dept,dates:changes.map(([day])=>day)});closeModal();render();toast(CWSL.t("Capaciteit bijgewerkt. Opslag wordt automatisch bevestigd."));
  }
  function renderSelection(){
    const visible=new Set(rows.map(r=>r.id));const hidden=[...selected].filter(id=>!visible.has(id)).length;$("#selectionBar").hidden=!selected.size;
    const suffix=hidden?CWSL.text` (${hidden} buiten beeld)`:"";
    $("#selectionCount").textContent=selected.size===1 ? CWSL.text`1 rij geselecteerd${suffix}` : CWSL.text`${selected.size} rijen geselecteerd${suffix}`;
  }
  function selectRow(index,event={}){
    const row=rows[index];if(!row)return;
    if(event.shiftKey&&lastSelected!==null){const a=Math.min(lastSelected,index),b=Math.max(lastSelected,index);for(let i=a;i<=b;i++)selected.add(rows[i].id);}
    else if(event.ctrlKey||event.metaKey||event.checkbox){if(selected.has(row.id))selected.delete(row.id);else selected.add(row.id);}
    else{selected.clear();selected.add(row.id);}lastSelected=index;render();
  }
  function popupAt(popup,x,y){popup.hidden=false;popup.style.left=Math.max(8,Math.min(x,innerWidth-popup.offsetWidth-8))+"px";popup.style.top=Math.max(8,Math.min(y,innerHeight-popup.offsetHeight-8))+"px";}
  function openContext(row,col,x,y){
    if(viewing())return showWhy(row,col);
    if(inlineEdit&&!commitInlineEditor())return;
    row=row.periodScope?mobileDepartmentRow(row.dept):rows.find(item=>item.id===row.id)||row;
    resetMenus();const popup=$("#contextMenu"),actions=[{label:CWSL.t("Bronregels / WHY"),fn:()=>showWhy(row,col)},{label:CWSL.t("Daguren wijzigen"),fn:()=>openDemandEditor(row,col),disabled:row.kind==="unlinked"},{label:CWSL.t("Projectbudget wijzigen"),fn:()=>openBudgetEditor(row),disabled:row.kind==="unlinked"}];if(row.dept&&model.isActiveDepartment(row.dept))actions.push({label:CWSL.t("Personeelscapaciteit wijzigen"),fn:()=>openAvailability(row,col)});
    if(row.projectId)actions.push({label:CWSL.t("Open Gantt"),fn:()=>{const target={module:"gantt",projectId:row.projectId,openedAt:new Date().toISOString(),expiresAt:new Date(Date.now()+120000).toISOString()};CWS.setUi(ui=>{ui.selectedProjectId=row.projectId;ui.globalSearchTarget=target;});try{sessionStorage.setItem("cws.globalSearchTarget",JSON.stringify(target));}catch(_){}window.parent.Router.loadApp("gantt");}});
    if(row.kind==="project")actions.push({label:row.open?CWSL.t("Inklappen"):CWSL.t("Uitklappen"),fn:()=>toggleRow(row)});
    actions.push({label:CWSL.t("Rij kopiëren"),fn:()=>copyRows([row])},{label:CWSL.t("Rij exporteren"),fn:()=>exportRows([row])},{label:CWSL.t("Selectie exporteren"),fn:()=>exportRows(rows.filter(r=>selected.has(r.id))),disabled:!selected.size});
    popup.replaceChildren();actions.forEach(a=>{const b=document.createElement("button");b.type="button";b.role="menuitem";b.textContent=a.label;b.disabled=!!a.disabled;b.onclick=()=>{resetMenus();a.fn();};popup.appendChild(b);});popupAt(popup,x,y);popup.querySelector("button")?.focus();
  }
  function toggleRow(row){choose(()=>{if(row.kind==="project")pref.open[row.projectId]=!row.open;else pref.departmentsOpen[row.dept]=!row.open;});}
  function periodOutputRows(dept=null){
    const label=dept?deptLabel(dept):pref.dept?deptLabel(pref.dept):"Alle afdelingen";
    return [["Capaciteit per periode",label,`Status ${pref.status}`,`${model.start} t/m ${model.end}`],["Samenvatting","Totaal gekozen periode",...model.columns.map(column=>`${column.label} (${column.start} t/m ${column.end})`)],...periodMetricRows(dept).map(metric=>[metric.label,metric.total,...metric.values])];
  }
  function outputRows(chosen=rows,includePeriodSummary=false){
    if(chosen.length&&chosen.every(row=>row.periodScope))return chosen.flatMap((row,index)=>[...(index?[[]]:[]),...periodOutputRows(row.dept)]);
    const projectRows=[["Project / afdeling","Status","Beschikbaar (projectbudget)","Benodigd (hele planning)","Verschil",...model.columns.map(c=>`${c.label} (${c.start} t/m ${c.end})`)],...chosen.map(r=>{const summary=r.summary||rowTotals(r);return[r.label,r.status||"",summary.available??"",summary.planned??"",summary.remaining??"",...r.values.map(v=>v??"")];})];
    return includePeriodSummary?[...periodOutputRows(),[],...projectRows]:projectRows;
  }
  function refreshOutputRows(chosen){return chosen.map(row=>row.periodScope?mobileDepartmentRow(row.dept):rows.find(item=>item.id===row.id)).filter(Boolean);}
  async function copyRows(chosen){if(inlineEdit&&!commitInlineEditor())return;chosen=refreshOutputRows(chosen);if(!chosen.length)return toast(CWSL.t("Selecteer eerst één of meer zichtbare rijen."));const text=outputRows(chosen).map(r=>r.join("\t")).join("\n");try{await navigator.clipboard.writeText(text);toast(CWSL.t("Rijen gekopieerd."));}catch(_){openModal({title:CWSL.t("Rijen kopiëren"),kind:"copy",html:CWSL.html`<p>Kopieer de geselecteerde tekst.</p><textarea id="copyText" style="width:100%;height:220px">${esc(text)}</textarea>`});$("#copyText").select();}}
  function exportRows(chosen){const includePeriodSummary=chosen===undefined;chosen=chosen||rows;if(inlineEdit&&!commitInlineEditor())return;chosen=refreshOutputRows(chosen);if(!chosen.length)return toast(CWSL.t("Geen zichtbare rijen geselecteerd."));const exporter=window.UI||window.parent?.UI,filename=`Capaciteit_${model.start}_${model.end}_${pref.status.replace(/\s+/g,"_")}${pref.dept?"_"+pref.dept.replace(/[^\w-]/g,"_"):""}.csv`;if(exporter?.downloadCSV){exporter.downloadCSV(filename,outputRows(chosen,includePeriodSummary));return;}const safe=v=>{if(Number.isFinite(v))return String(v);const s=String(v??"");return /^[\t\r\n ]*[=+\-@]/.test(s)?"'"+s:s;},csv=outputRows(chosen,includePeriodSummary).map(r=>r.map(v=>'"'+safe(v).replaceAll('"','""')+'"').join(",")).join("\r\n"),url=URL.createObjectURL(new Blob(["\ufeff",csv],{type:"text/csv;charset=utf-8"}));const a=document.createElement("a");a.href=url;a.download=filename;a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);}
  function printOptions(chosen={}){
    return {...pref,range:"current",selectedDept:pref.dept,status:pref.status,start:model.start,end:model.end,paper:"A3",detail:"projects",...chosen};
  }
  function currentPrintHtml(options={}){
    const printer=window.CWS_CapacityPrintTascheA3;
    if(!printer?.buildPrintModel)throw new Error(CWSL.t("De afdrukmodule wordt nog geladen. Probeer opnieuw."));
    return printer.renderHtml(printer.buildPrintModel(printOptions(options)));
  }
  function showPrint(){
    if(inlineEdit&&!commitInlineEditor())return;
    const printer=window.CWS_CapacityPrintTascheA3,helper=window.CWS_UI||window.UI;
    if(!printer?.buildPrintModel||!helper?.openPrintPreview)return toast(CWSL.t("De afdrukmodule wordt nog geladen. Probeer opnieuw."));
    const current={...structuredClone(pref),state:structuredClone(st()),selectedDept:model.dept,status:pref.status,start:model.start,end:model.end,today:today(),includeEmptyDepartments:true};
    const departments=model.allDepartments.map(d=>({value:d.id,label:deptLabel(d.id)})),labels=new Map(departments.map(d=>[d.value,d.label]));
    const describe=report=>`${datesLabel(report.period.startDate,report.period.endDate)} · ${report.filters.department?(labels.get(report.filters.department)||report.filters.department):"Alle afdelingen"} · status ${report.filters.status} · ${report.period.mode==="day"?"Dag":report.period.mode==="week"?"Week":"Maand"}${report.period.range==="standard29"?" · 29 weken":""}. Capaciteit en benodigd volgen de gekozen periode. Vaste projectkolommen vergelijken projectbudget en hele planning.`;
    return helper.openPrintPreview({
      key:"capacity",title:CWSL.t("Capaciteit · afdrukken"),description:CWSL.text`${datesLabel(current.start,current.end)} · ${current.selectedDept?(labels.get(current.selectedDept)||current.selectedDept):CWSL.t("Alle afdelingen")} · status ${current.status}. Capaciteit en benodigd volgen de gekozen periode. Vaste projectkolommen vergelijken projectbudget en hele planning.`,
      outputId:"cwsCapacityPrintFrame",defaults:{range:"current",selectedDept:current.selectedDept,status:current.status,start:current.start,end:current.end,paper:"A3",orientation:"landscape",mode:pref.mode==="year"?"month":pref.mode,detail:"projects"},
      fields:[
        {key:"selectedDept",label:CWSL.t("Afdeling"),persist:false,options:[{value:"",label:CWSL.t("Alle afdelingen")},...departments]},
        {key:"status",label:CWSL.t("Projectstatus"),persist:false,help:CWSL.t("Projectstatus filtert benodigde uren en projectregels. De beschikbare capaciteit volgt de gekozen afdeling en kalender."),options:[{value:current.status,label:CWSL.t(current.status==="Ingepland"?"Ingepland":"Prognose")}]},
        {key:"range",label:CWSL.t("Periode"),persist:false,help:values=>values.range==="standard29"?CWSL.t("Vaste indeling in 29 weekkolommen, vanaf de maandag drie weken vóór de huidige week."):values.range==="custom"?CWSL.t("De begin- en einddatum tellen beide mee."):CWSL.t("Dezelfde datums als op het capaciteitsscherm bij het openen van deze afdruk."),options:[{value:"current",label:CWSL.t("Huidige periode")},{value:"custom",label:CWSL.t("Zelf kiezen")},{value:"standard29",label:CWSL.t("Standaardoverzicht · 29 weken")}]},
        {key:"start",type:"date",label:CWSL.t("Van"),persist:false,visibleWhen:values=>values.range==="custom"},
        {key:"end",type:"date",label:CWSL.t("Tot en met"),persist:false,visibleWhen:values=>values.range==="custom",min:values=>values.start||""},
        {key:"mode",label:CWSL.t("Tijdschaal"),persist:false,visibleWhen:values=>values.range!=="standard29",disabledWhen:values=>values.range==="standard29",help:CWSL.t("Groepeert dezelfde datums per dag, week of maand. Totalen blijven gelijk."),options:[{value:"day",label:CWSL.t("Dag")},{value:"week",label:CWSL.t("Week")},{value:"month",label:CWSL.t("Maand")}]},
        {key:"paper",label:CWSL.t("Papier · liggend"),help:CWSL.t("Lange perioden worden over meerdere bladen verdeeld."),options:["A4","A3","A2","A1","A0"].map(value=>({value,label:CWSL.t(value)}))},
        {key:"detail",label:CWSL.t("Inhoud"),options:[{value:"projects",label:CWSL.t("Samenvatting en projectregels")},{value:"summary",label:CWSL.t("Alleen samenvatting per afdeling")}]}
      ],
      render:async chosen=>{
        const options={...current,...chosen,status:current.status,mode:chosen.range==="standard29"?"week":chosen.mode};
        if(chosen.range==="current"){options.start=current.start;options.end=current.end;}
        const report=printer.buildPrintModel(options),logo=await printer.resolveLogoDataUrl(report),html=printer.renderHtml(report,logo);
        window.__CWS_CAPACITY_PRINT_LAST_HTML__=html;
        return {html,description:describe(report),summary:`Capaciteit ${fmt(report.periodTotals.availableTotal)} u · Benodigd ${fmt(report.periodTotals.plannedTotal)} u · Verschil ${fmt(report.periodTotals.overTekortTotal)} u`};
      }
    }).catch(error=>toast(error.message));
  }
  function capacityScenario(){
    const snapshot=st(),official=M.build(snapshot,{...pref,status:"Ingepland"}),forecast=M.build(snapshot,{...pref,status:"In te plannen"});
    const options=forecast.projects.map(project=>`<label><input type="checkbox" data-scenario-project="${esc(project.id)}"> ${esc([project.nr,project.name].filter(Boolean).join(" · "))}</label>`).join("");
    openModal({title:CWSL.t("Wat-als-scenario"),kind:"capacity-scenario",ok:CWSL.t("Sluiten"),html:CWSL.html`
      <p>${esc(datesLabel(official.start,official.end))} · ${esc(pref.dept?deptLabel(pref.dept):CWSL.t("Alle afdelingen"))}</p>
      <label>Beschikbare capaciteit (%) <input id="scenarioSupply" type="number" step="1" min="0" max="500" value="100"></label>
      <fieldset><legend>Verwachte projecten meenemen</legend>${options||CWSL.t("Geen verwachte projecten in deze selectie.")}</fieldset>
      <div id="scenarioResults" aria-live="polite"></div>`});
    const area=$("#modalBody");
    function compare(){
      const percent=$("#scenarioSupply").valueAsNumber,output=$("#scenarioResults");
      if(!Number.isFinite(percent)||percent<0||percent>500){output.textContent=CWSL.t("Kies een percentage van 0 tot 500.");return;}
      const projects=$$("[data-scenario-project]:checked",area).map(box=>forecast.demand(box.dataset.scenarioProject));
      const rows=official.columns.map((column,i)=>{
        const available=M.round(official.totalSupply[i]*percent/100),expected=M.round(projects.reduce((total,row)=>total+(row[i]||0),0));
        return {label:column.label,available,official:official.totalDemand[i]||0,expected,remaining:M.round(available-(official.totalDemand[i]||0)-expected)};
      });
      const totals={label:CWSL.t("Totaal")};for(const k of ["available","official","expected","remaining"])totals[k]=sum(rows.map(r=>r[k]));
      output.innerHTML=CWSL.html`<table><thead><tr><th>Periode</th><th>Beschikbaar (u)</th><th>Ingepland (u)</th><th>Verwacht (u)</th><th>Resterend (u)</th></tr></thead><tbody>${[...rows,totals].map((r,i)=>`<tr ${i===rows.length?'data-scenario-total':''}><th>${esc(r.label)}</th>${["available","official","expected","remaining"].map(k=>`<td data-value="${r[k]}">${fmt(r[k])}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
    }
    area.querySelector('#scenarioSupply').oninput=compare;area.querySelectorAll('[data-scenario-project]').forEach(box=>box.onchange=compare);compare();
  }
  function installMobileActions(){
    const wrap=$("#matrixWrap");
    const scale=step=>{
      const widths=[64,88,112,144,176];
      const index=Math.max(0,Math.min(widths.length-1,widths.indexOf(pref.columnWidth)+step));
      const position=wrap.scrollLeft/pref.columnWidth;
      if(choose(()=>{pref.columnWidth=widths[index];pref.mobileView="matrix";}))wrap.scrollLeft=position*pref.columnWidth;
    };
    const mode=value=>choose(()=>{pref.mode=value;wrap.scrollLeft=0;});
    window.CWSMobileActions={
      canEdit:mayEdit,
      today:()=>{moveToToday();wrap.scrollLeft=0;},
      day:()=>mode("day"),week:()=>mode("week"),month:()=>mode("month"),
      print:showPrint,zoomIn:()=>scale(1),zoomOut:()=>scale(-1),
      filters:()=>{
        if($("#capMobileMore").offsetWidth){
          $("#capMobileMore").open=true;
          $("#capMobileDept").focus({preventScroll:true});
        }else $("#deptSel").focus();
      }
    };
    let viewer=viewing();
    window.addEventListener("cws:mobile-view",()=>{
      if(viewer===viewing())return;
      viewer=viewing();
      resetMenus();
      if(viewer){
        if(inlineEdit)cancelInlineEditor(false);
        if(modalKind&&modalKind!=="print")closeModal();
      }
      scheduleRender();
    });
  }
  function bind(){
    const wrap=$("#matrixWrap");
    wrap.addEventListener("scroll",refreshWindow,{passive:true});
    if(typeof ResizeObserver!=="undefined")new ResizeObserver(refreshWindow).observe(wrap);
    let printPosition=null;
    window.addEventListener("beforeprint",()=>{
      if(!gridWindow)return;
      printPosition=[wrap.scrollLeft,wrap.scrollTop];nativePrint=true;renderTable();
    });
    window.addEventListener("afterprint",()=>{
      if(!nativePrint)return;
      nativePrint=false;renderTable();wrap.scrollTo(...printPosition);gridWindow?.paint();
    });
    installMobileActions();
    $("#capacityScenario").onclick=capacityScenario;
    const picker = $("#capacityProjectSearch");
    picker.setAttribute("placeholder",CWSL.t("Zoek project"));
    picker.setAttribute("clear-label",CWSL.t("Wissen"));
    picker.connectedCallback();
    picker.addEventListener("cws-project",event=>{
      const id=event.detail;
      if(!model.projects.some(p=>String(p.id)===id))return;
      choose(()=>{pref.showProjects=true;pref.mobileView="matrix";selected.clear();selected.add("project:"+id);});
      gridWindow?.reveal("project:"+id);
      const tr=$('#bodyRows tr[data-row-id="'+CSS.escape("project:"+id)+'"]');
      tr?.scrollIntoView({block:"nearest"});
    });
    $$("[data-cap-mobile-view]").forEach(button=>button.onclick=()=>{$("#capMobileMore").open=false;choose(()=>{pref.mode=button.dataset.capMobileView;});});
    $("#capMobileDept").onchange=e=>choose(()=>{pref.dept=e.target.value;});$("#capMobileStatus").onchange=e=>choose(()=>{pref.status=e.target.value==="In te plannen"?"In te plannen":"Ingepland";pref.capacityView=pref.status==="Ingepland"?"official":"forecast";selected.clear();lastSelected=null;});
    for(const id of ["periodPreset","capMobilePeriodPreset"])$("#"+id).onchange=e=>choosePeriod(e.target.value);
    for(const id of ["periodStart","periodEnd"])$("#"+id).oninput=()=>{
      periodDraft={start:$("#periodStart").value,end:$("#periodEnd").value,error:""};$("#periodError").hidden=true;
      $("#periodStart").setAttribute("aria-invalid","false");$("#periodEnd").setAttribute("aria-invalid","false");
    };
    $("#applyPeriodBtn").onclick=applyPeriod;$("#cancelPeriodBtn").onclick=()=>{periodDraft=null;renderPeriodControls();};
    $("#customPeriod").onkeydown=e=>{if(e.key==="Enter"){e.preventDefault();applyPeriod();}else if(e.key==="Escape"){e.preventDefault();periodDraft=null;renderPeriodControls();}};
    $("#capMobileToday").onclick=()=>{$("#capMobileMore").open=false;moveToToday();};
    $("#capMobilePrev").onclick=()=>move(-1);$("#capMobileNext").onclick=()=>move(1);
    $("#capMobileMatrix").onclick=()=>{$("#capMobileMore").open=false;choose(()=>{pref.mobileView=pref.mobileView==="matrix"?"cards":"matrix";});};
    $("#capMobileColumnWidth").onchange=e=>choose(()=>{pref.columnWidth=Number(e.target.value);});$("#capMobileEditHours").onclick=()=>{$("#capMobileMore").open=false;openDemandEditor();};
    $("#capMobileCsv").onclick=()=>exportRows();$("#capMobilePrint").onclick=()=>{$("#capMobileMore").open=false;showPrint();};
    $("#capMobileCards").onclick=e=>{const action=e.target.closest("[data-mobile-dept-menu],[data-mobile-why],[data-mobile-edit-available],[data-mobile-edit-planned]");if(!action)return;const dept=action.dataset.mobileDeptMenu||action.dataset.mobileWhy||action.dataset.mobileEditAvailable||action.dataset.mobileEditPlanned,row=mobileDepartmentRow(dept);if(action.dataset.mobileEditAvailable)return activateHours("available",row,null,e);if(action.dataset.mobileEditPlanned)return activateHours("planned",row,null,e);if(action.dataset.mobileWhy)return showWhy(row);const box=action.getBoundingClientRect();openContext(row,null,box.right-220,box.bottom+4);};
    $("#deptSel").onchange=e=>choose(()=>{pref.dept=e.target.value;});$("#statusSel").onchange=e=>choose(()=>{pref.status=e.target.value==="In te plannen"?"In te plannen":"Ingepland";pref.capacityView=pref.status==="Ingepland"?"official":"forecast";selected.clear();lastSelected=null;});
    $$("[data-cap-view]").forEach(b=>b.onclick=()=>choose(()=>{pref.mode=b.dataset.capView;}));
    $("#prevBtn").onclick=()=>move(-1);$("#nextBtn").onclick=()=>move(1);$("#back26Btn").onclick=()=>move(-26);$("#forward26Btn").onclick=()=>move(26);$("#todayBtn").onclick=moveToToday;$("#afterTodayBtn").onclick=()=>choose(()=>{pref.anchor=today();pref.weeks=26;pref.mode="week";pref.range="preset";delete pref.start;delete pref.end;periodDraft=null;});
    $("#expandBtn").onclick=()=>choose(()=>{const open=!model.projects.every(p=>pref.open[p.id]);model.projects.forEach(p=>pref.open[p.id]=open);});
    $("#viewMenuBtn").onclick=e=>{const visible=!$("#viewMenu").hidden;resetMenus();if(!visible){const box=e.currentTarget.getBoundingClientRect();popupAt($("#viewMenu"),box.right-220,box.bottom+4);e.currentTarget.setAttribute("aria-expanded","true");}};
    for(const [id,key]of [["showHeatmap","showHeatmap"],["showProjects","showProjects"],["showSummaries","showSummaries"],["compactRows","compact"]])$("#"+id).onchange=e=>choose(()=>{pref[key]=e.target.checked;});
    $("#editHoursBtn").onclick=()=>openDemandEditor();$("#staffingBtn").onclick=()=>openAvailability();$("#capMobileStaffing").onclick=()=>openAvailability();$("#columnWidth").onchange=e=>choose(()=>{pref.columnWidth=Number(e.target.value);});
    for(const [id,action]of [["availablePill","available"],["plannedPill","planned"]]){
      const field=$("#"+id);field.setAttribute("role","button");field.setAttribute("tabindex","0");field.setAttribute("aria-haspopup","dialog");field.setAttribute("aria-label",hourCellLabel(action,null));field.title=CWSL.t("Klik op de uren om te wijzigen");field.classList.add("cap-kpi-hour");field.onclick=e=>activateHours(action,periodRow(),null,e);field.onkeydown=e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();activateHours(action,periodRow(),null,e);}};
    }
    $("#exportBtn").onclick=()=>exportRows();$("#printBtn").onclick=showPrint;$("#copySelection").onclick=()=>copyRows(rows.filter(r=>selected.has(r.id)));$("#exportSelection").onclick=()=>exportRows(rows.filter(r=>selected.has(r.id)));$("#clearSelection").onclick=()=>{selected.clear();render();};
    $("#bodyRows").addEventListener("click",e=>{
      if(e.target.closest("[data-cap-inline-editor],[data-cap-inline-details]"))return;
      const toggle=e.target.closest("[data-toggle-row]"),check=e.target.closest("[data-select-row]"),menu=e.target.closest("[data-menu-row]");
      if(toggle)return toggleRow(rows[Number(toggle.dataset.toggleRow)]);if(check)return selectRow(Number(check.dataset.selectRow),{...e,checkbox:true,shiftKey:e.shiftKey});
      if(menu){const box=menu.getBoundingClientRect();return openContext(rows[Number(menu.dataset.menuRow)],null,box.left,box.bottom);}
      const cell=e.target.closest("[data-hour-action]"),tr=e.target.closest("tr[data-row-index]");if(!tr)return;const row=rows[Number(tr.dataset.rowIndex)];
      if(e.ctrlKey||e.metaKey||e.shiftKey)return selectRow(Number(tr.dataset.rowIndex),e);
      if(cell)return openInlineEditor(cell,row,cell.dataset.col===undefined?null:Number(cell.dataset.col),cell.dataset.hourAction);
      selectRow(Number(tr.dataset.rowIndex),e);
    });
    $("#bodyRows").addEventListener("dblclick",e=>{if(e.target.closest("[data-cap-inline-editor],[data-cap-inline-details]"))return;const cell=e.target.closest("[data-hour-action]"),tr=cell?.closest("tr[data-row-index]");if(!tr||e.ctrlKey||e.metaKey||e.shiftKey)return;e.preventDefault();openInlineEditor(cell,rows[Number(tr.dataset.rowIndex)],cell.dataset.col===undefined?null:Number(cell.dataset.col),cell.dataset.hourAction);});
    $("#bodyRows").addEventListener("contextmenu",e=>{const tr=e.target.closest("tr[data-row-index]");if(!tr)return;e.preventDefault();const row=rows[Number(tr.dataset.rowIndex)],col=e.target.closest("[data-col]")?.dataset.col;if(!selected.has(row.id)){selected.clear();selected.add(row.id);render();}openContext(row,col!==undefined?Number(col):null,e.clientX,e.clientY);});
    $("#bodyRows").addEventListener("keydown",e=>{if(e.target.closest("[data-cap-inline-editor],[data-cap-inline-details]"))return;const cell=e.target.closest("[data-hour-action]"),tr=e.target.closest("tr[data-row-index]");if(!tr)return;const row=rows[Number(tr.dataset.rowIndex)],col=cell?.dataset.col===undefined?null:Number(cell.dataset.col);if(cell&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&/^[0-9.,]$/.test(e.key)){e.preventDefault();openInlineEditor(cell,row,col,cell.dataset.hourAction,e.key);}else if((e.key==="Enter"||e.key===" ")&&cell&&e.target.tagName!=="BUTTON"&&e.target.tagName!=="INPUT"){e.preventDefault();if(e.ctrlKey||e.metaKey||e.shiftKey)selectRow(Number(tr.dataset.rowIndex),e);else openInlineEditor(cell,row,col,cell.dataset.hourAction);}if(e.key==="ContextMenu"||(e.shiftKey&&e.key==="F10")){e.preventDefault();const b=e.target.getBoundingClientRect();openContext(row,col,b.left,b.bottom);}});
    $("#bodyRows").addEventListener("focusout",blurInlineEditor);
    window.addEventListener("blur",()=>{if(inlineEdit&&!document.hasFocus())commitInlineEditor();});
    window.addEventListener("pagehide",()=>{if(inlineEdit)commitInlineEditor();});
    for(const event of ["pointerdown","click","dblclick"])document.addEventListener(event,ignoreRepeatedHourPointer,true);
    $("#modalClose").onclick=closeModal;$("#modalCancel").onclick=closeModal;$("#modalBack").onclick=e=>{if(e.target===$("#modalBack"))closeModal();};
    document.addEventListener("keydown",e=>{
      if(e.key==="Escape"){resetMenus();if(inlineEdit){e.preventDefault();cancelInlineEditor();}else if(!$("#modalBack").hidden){e.preventDefault();closeModal();}return;}
      if(!$("#modalBack").hidden&&e.key==="Tab"){const focus=$$('button:not(:disabled),input:not(:disabled),select,textarea,[tabindex="0"]',$("#modalBox")).filter(el=>el.offsetParent!==null),first=focus[0],last=focus.at(-1);if(e.shiftKey&&(document.activeElement===first||document.activeElement===$("#modalBox"))){e.preventDefault();last?.focus();}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first?.focus();}}
      if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==="a"&&$("#modalBack").hidden&&!/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)){e.preventDefault();rows.filter(r=>r.kind==="project").forEach(r=>selected.add(r.id));render();}
    });
    document.addEventListener("pointerdown",e=>{if(!e.target.closest(".cap-popup")&&!e.target.closest("#viewMenuBtn")&&!e.target.closest("[data-menu-row]")&&!e.target.closest("#capMobileMore"))resetMenus();});
    const resizeGrid=()=>{if(gridWindow){gridWindow.measure();gridWindow.paint(true);}else sizeProjectColumn();};
    window.addEventListener("resize",()=>{resetMenus();resizeGrid();});window.matchMedia("(min-width:761px)").addEventListener("change",scheduleRender);document.fonts?.ready?.then(resizeGrid);document.fonts?.addEventListener?.("loadingdone",resizeGrid);const unsubscribe=CWS.subscribe?.(scheduleRender);if(typeof unsubscribe==="function")window.addEventListener("pagehide",unsubscribe,{once:true});
  }
  window.CWS_ModuleBeforeLeave=()=>{const accepted=commitInlineEditor();if(!accepted)$("[data-cap-inline-hours]",inlineEdit?.editor)?.focus({preventScroll:true});return accepted;};
  window.CWS_CapacityR02={render,getPreferences:()=>structuredClone(pref),getModel:()=>model,getRows:()=>structuredClone(rows),getOutputRows:(options={})=>outputRows(rows,!!options.includePeriodSummary),currentPrintHtml};
  function start(){try{if(window.parent!==window&&window.parent.document.querySelector(".r02-modulebar"))$(".capacity-titlebar").hidden=true;}catch(_){}loadPrefs();bind();render();syncLayout();}
  if(CWS?.isStateReady?.()||window.parent!==window)start();else Promise.resolve(CWS.init?.()).then(start).catch(e=>{console.error(e);$("#notice").hidden=false;$("#notice").textContent=CWSL.t("Capaciteit is nog niet beschikbaar.");});
})();
