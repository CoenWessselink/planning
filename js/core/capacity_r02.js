/* Capacity R02 controller. Modal actions are owned by one dialog and cleared on every transition. */
(function(){
  "use strict";
  const CWS=window.CWS, M=window.CWS_CapacityModel;
  const $=(s,r=document)=>r.querySelector(s), $$=(s,r=document)=>Array.from(r.querySelectorAll(s));
  const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const fmt=v=>Number(v||0).toLocaleString("nl-NL",{maximumFractionDigits:2});
  const today=()=>{const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;};
  const st=()=>CWS.getState();
  const pref={mode:"week",anchor:M.iso(M.monday(today())),weeks:8,status:"Alle",dept:"",open:{},departmentsOpen:{},showHeatmap:true,showProjects:true,showSummaries:true,compact:true,columnWidth:88,globalDepartmentAppliedAt:"",appliedSearchTarget:""};
  const selected=new Set();let lastSelected=null,model=null,rows=[],queued=false,modalAction=null,modalKind=null,restoreFocus=null,editSession=null,demandEditSession=null,searchTargetKey="",modalGeneration=0,hourPointer=null;
  const sum=arr=>M.round(arr.reduce((s,n)=>s+n,0));
  function deptLabel(d){return CWS.departments?.label?.(d,st())||d;}
  function toast(message){$("#toast").textContent=message;$("#toast").classList.add("show");clearTimeout(toast.timer);toast.timer=setTimeout(()=>$("#toast").classList.remove("show"),3000);}
  function storePrefs(){try{sessionStorage.setItem("cws.capacity.r02",JSON.stringify(pref));}catch(_){}}
  function loadPrefs(){
    try{const saved=JSON.parse(sessionStorage.getItem("cws.capacity.r02")||"null");if(saved&&/^\d{4}-\d{2}-\d{2}$/.test(saved.anchor)&&["day","week","month","year"].includes(saved.mode))Object.assign(pref,saved);}catch(_){}
    if(pref.status==="Te plannen")pref.status="In te plannen";
    if(!["Alle","In te plannen","Ingepland","Gereed"].includes(pref.status))pref.status="Alle";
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
    const dept=target.dept||st().resources?.byId?.[target.resourceId]?.dept;if(dept)pref.dept=String(dept);
    if(/^\d{4}-\d{2}-\d{2}$/.test(String(target.date||"").slice(0,10)))pref.anchor=String(target.date).slice(0,10);
    storePrefs();
  }
  function canEdit(dept){
    if(!CWS.hasPermission?.("edit_planning")&&!CWS.hasPermission?.("admin_settings"))return false;
    const user=CWS.getCurrentUser?.()||{};
    if(user.role!=="afdelingsplanner")return true;
    return Array.isArray(user.departmentIds)&&user.departmentIds.some(id=>model.canonical(id)===model.canonical(dept));
  }
  function canEditDemand(source){
    if(!source||source.locked||!canEdit(source.dept))return false;
    // Match the server's existing department-planner contract. This role may
    // edit own manual assignments; canonical Gantt and linked source hours are read-only.
    return String(CWS.getCurrentUser?.()?.role||"").trim().toLowerCase()!=="afdelingsplanner"||(source.type==="assignment"&&!source.sourceAssignmentId);
  }
  function demandReadOnlyReason(source){
    if(source.locked)return "Vergrendeld";
    if(!canEdit(source.dept))return "Alleen lezen voor uw rol of afdeling";
    if(!canEditDemand(source))return source.type==="task"?"Alleen lezen · Gantt-taak":"Alleen lezen · gekoppelde bronuren";
    return "";
  }
  function heatClass(needed,available){if(needed>available)return"bad";if(available>0&&needed>available*.85)return"warn";if(needed>0)return"ok";return"neutral";}
  function percent(needed,available){return available>0?`${fmt(100*needed/available)}%`:needed>0?`Tekort ${fmt(needed)} u`:"—";}
  function datesLabel(start,end){const opts={day:"2-digit",month:"short",year:"numeric",timeZone:"UTC"};return `${M.date(start).toLocaleDateString("nl-NL",opts)} – ${M.date(end).toLocaleDateString("nl-NL",opts)}`;}
  function resetMenus(){ $("#contextMenu").hidden=true;$("#viewMenu").hidden=true;$("#viewMenuBtn").setAttribute("aria-expanded","false");if($("#capMobileMore"))$("#capMobileMore").open=false; }
  function rowDescriptor(id,label,values,extra={}){return{id,label,values,total:sum(values),...extra};}
  function selectedPeriod(col=null){return col===null?{start:model.start,end:model.end,label:"hele periode"}:model.columns[col];}
  function hourCellLabel(action,row,col=null){
    const label=action==="available"?"Beschikbare uren wijzigen":action==="planned"?"Ingeplande uren wijzigen":"Bronregels bekijken";
    return `${label} voor ${action==="available"?(row?.dept?deptLabel(row.dept):"Alle afdelingen"):row?.label||"Alle afdelingen"}${col===null?"":" · "+model.columns[col].label}`;
  }
  function hourButton(text,label,attributes="",className="cap-cell-value"){
    return `<button type="button" class="${className}" aria-haspopup="dialog" aria-label="${esc(label)}" ${attributes}>${esc(text)}</button>`;
  }
  function activateHours(action,row=null,col=null,event=null){
    // A native double-click must not reopen an editor or clear its draft.
    if(!$("#modalBack").hidden)return;
    const target=event?.target?.closest?.("button,[role=button]")||event?.target?.closest?.("[data-hour-action]")?.querySelector("button");
    target?.focus({preventScroll:true});
    if(action==="available")openAvailability(row,col);else if(action==="planned")openDemandEditor(row,col);else showWhy(row,col);
    if(event?.detail>0)hourPointer={x:event.clientX,y:event.clientY,at:performance.now(),generation:modalGeneration};
  }
  function ignoreRepeatedHourPointer(event){
    if(!hourPointer||$("#modalBack").hidden||hourPointer.generation!==modalGeneration||performance.now()-hourPointer.at>650||event.button!==0||(event.type==="click"&&event.detail===0))return;
    // The second click can land on the newly opened dialog/backdrop at the old
    // cell coordinates. Consume only that repeated gesture, never another button.
    if(Math.abs(event.clientX-hourPointer.x)<=4&&Math.abs(event.clientY-hourPointer.y)<=4){event.preventDefault();event.stopImmediatePropagation();}
  }
  function rowTotals(row){
    if(row.kind==="heatmap"||row.kind==="department"||row.kind==="total"){
      const available=row.dept?sum(model.supply.get(row.dept)||[]):model.availableTotal,planned=row.dept?model.demandTotal(null,row.dept):model.plannedTotal;
      return{available,planned,remaining:M.round(available-planned)};
    }
    if(row.kind==="available")return{available:row.total,planned:null,remaining:null};
    if(row.kind==="remaining"||row.kind==="remainingDept")return{available:null,planned:null,remaining:row.total};
    return{available:null,planned:row.total,remaining:null};
  }
  function buildRows(){
    const out=[],cols=model.columns;
    // All department and overall summaries precede every project detail row.
    out.push(rowDescriptor("total","Totaal gepland",model.totalDemand,{kind:"total",available:model.totalSupply,total:model.plannedTotal}));
    out.push(rowDescriptor("remaining","Saldo totaal",model.totalSupply.map((v,i)=>M.round(v-model.totalDemand[i])),{kind:"remaining",total:model.remainingTotal}));
    if(pref.showHeatmap)model.departments.forEach(d=>{const values=model.demand(null,d.id),available=model.supply.get(d.id);out.push(rowDescriptor(`heat:${d.id}`,`● ${deptLabel(d.id)}`,values,{kind:"heatmap",dept:d.id,available,total:model.demandTotal(null,d.id),displayTotal:percent(model.demandTotal(null,d.id),sum(available))}));});
    if(pref.showSummaries)model.departments.forEach(d=>{
      const supply=model.supply.get(d.id),needed=model.demand(null,d.id),open=pref.departmentsOpen[d.id]!==false;
      out.push(rowDescriptor(`department:${d.id}`,`${deptLabel(d.id)} · capaciteit`,cols.map(()=>null),{kind:"department",dept:d.id,open,total:null}));
      if(open){out.push(rowDescriptor(`available:${d.id}`,"Beschikbaar",supply,{kind:"available",dept:d.id}));out.push(rowDescriptor(`needed:${d.id}`,"Ingepland",needed,{kind:"needed",dept:d.id,available:supply,total:model.demandTotal(null,d.id)}));out.push(rowDescriptor(`remaining:${d.id}`,"Verschil",supply.map((v,i)=>M.round(v-needed[i])),{kind:"remainingDept",dept:d.id,total:M.round(sum(supply)-model.demandTotal(null,d.id))}));}
    });
    if(pref.showProjects){
      model.projects.forEach(p=>{
        const values=model.demand(String(p.id)),open=!!pref.open[p.id];
        out.push(rowDescriptor(`project:${p.id}`,`${p.nr||p.code||p.id} · ${p.name||"Project"}`,values,{kind:"project",projectId:String(p.id),status:p.status||"",open,available:model.totalSupply,total:model.demandTotal(String(p.id))}));
        if(open)model.departments.forEach(d=>out.push(rowDescriptor(`projectDept:${p.id}|${d.id}`,deptLabel(d.id),model.demand(String(p.id),d.id),{kind:"projectDept",projectId:String(p.id),dept:d.id,available:model.supply.get(d.id),total:model.demandTotal(String(p.id),d.id)})));
      });
      const knownProjects=new Set(model.projects.map(p=>String(p.id))),unlinked=model.facts.filter(f=>!knownProjects.has(f.projectId));
      if(unlinked.length){const vals=cols.map(c=>sum(unlinked.filter(f=>f.date>=c.start&&f.date<=c.end).map(f=>f.hours)));out.push(rowDescriptor("unlinked","Ongekoppelde bronregels",vals,{kind:"unlinked",available:model.totalSupply,total:sum(unlinked.map(f=>f.hours))}));}
    }
    return out.map(row=>({...row,summary:rowTotals(row)}));
  }
  function renderTable(){
    const table=$("#matrix");
    table.style.setProperty("--period-width",`${pref.columnWidth}px`);
    table.style.width=`max(100%, calc(var(--label-width) + var(--status-width) + var(--total-width) + var(--total-width) + var(--total-width) + ${model.columns.length*pref.columnWidth}px))`;
    $("#headRow").innerHTML=`<th class="sticky" scope="col">Project / afdeling<span>Vaste kolommen · uren</span></th><th class="status-column" scope="col">Status</th><th class="available-column" scope="col">Beschikbaar<span>hele periode</span></th><th class="total-column" scope="col">Ingepland<span>hele periode</span></th><th class="remaining-column" scope="col">Verschil<span>beschikbaar − ingepland</span></th>${model.columns.map(c=>`<th scope="col" class="period-column" title="${esc(datesLabel(c.start,c.end))}">${esc(c.label)}<span>${esc(c.detail)}</span></th>`).join("")}`;
    const html=rows.map((r,ri)=>{
      const expandable=r.kind==="project"||r.kind==="department",sub=["projectDept","available","needed","remainingDept"].includes(r.kind);
      const cls=[r.kind==="heatmap"?"heatmap-row":"",r.kind==="project"?"project-row":"",r.kind==="department"?"department-title":"",r.kind==="total"||r.kind==="remaining"?"total-row":"",sub?"subrow":"",selected.has(r.id)?"is-selected":""].filter(Boolean).join(" ");
      const label=`<div class="row-label">${r.kind==="project"?`<input type="checkbox" class="row-check" aria-label="Selecteer ${esc(r.label)}" data-select-row="${ri}" ${selected.has(r.id)?"checked":""}>`:""}${expandable?`<button class="toggle" data-toggle-row="${ri}" aria-expanded="${r.open}" aria-label="${r.open?"Inklappen":"Uitklappen"} ${esc(r.label)}">${r.open?"▾":"▸"}</button>`:""}<span>${esc(r.label)}</span><button class="row-menu" data-menu-row="${ri}" aria-label="Acties ${esc(r.label)}">⋯</button></div>`;
      const cells=r.values.map((v,i)=>{
        const c=model.columns[i];let cn="period-column",text=v===null?"":fmt(v),title="",action="";
        if(r.kind==="heatmap"){cn+=" hm-cell "+heatClass(v,r.available[i]);text=percent(v,r.available[i]);title=`${deptLabel(r.dept)} · ${c.label}: ${fmt(v)} u ingepland / ${fmt(r.available[i])} u beschikbaar. Klik om beschikbare uren te wijzigen.`;}
        else if(r.kind==="available"){cn+=" available-cell";if(M.rangeDays(c.start,c.end).some(day=>M.departmentOverride(st(),r.dept,day,model.canonical)))cn+=" override";title="Klik om beschikbare uren te wijzigen";}
        else if(r.kind==="remaining"||r.kind==="remainingDept"){cn+=" "+(v<0?"bad":v>0?"positive":"zero");title="Berekend: beschikbaar − ingepland. Wijzig de beschikbare uren of bronuren.";}
        else if(r.kind!=="department"){if(r.kind==="needed")cn+=" "+heatClass(v,r.available[i]);title=r.kind==="unlinked"?"Ongekoppelde bronregels bekijken":"Klik op de uren om de gekoppelde taak of planningregel te wijzigen.";}
        if(r.kind==="heatmap"||r.kind==="available")action="available";else if(v!==null&&!["remaining","remainingDept","department"].includes(r.kind))action=r.kind==="unlinked"?"sources":"planned";
        if(action)cn+=" hour-cell";
        if(pref.mode==="day"&&M.globalNonWorking(st(),c.start)&&!v)cn+=" nonworking";
        return `<td class="${cn}" data-cell-row="${ri}" data-col="${i}" data-value="${v??""}" ${action?`data-hour-action="${action}"`:""} title="${esc(title)}">${action?hourButton(text,hourCellLabel(action,r,i)):esc(text)}</td>`;
      }).join("");
      const summary=r.summary,availableButton=summary.available!==null,plannedButton=summary.planned!==null,plannedAction=r.kind==="unlinked"?"sources":"planned",remainingClass=summary.remaining===null?"":summary.remaining<0?"bad":summary.remaining>0?"positive":"zero";
      const availableText=summary.available===null?"—":fmt(summary.available),plannedText=summary.planned===null?"—":fmt(summary.planned);
      return `<tr data-row-index="${ri}" data-row-id="${esc(r.id)}" class="${cls}" aria-selected="${selected.has(r.id)}"><td class="sticky">${label}</td><td class="status-column">${esc(r.status||"")}</td><td class="available-column ${availableButton?"hour-cell":""}" data-summary-available="${summary.available??""}" ${availableButton?'data-hour-action="available" title="Klik op de uren om de beschikbaarheid per dag te wijzigen."':""}>${availableButton?hourButton(availableText,hourCellLabel("available",r),`data-edit-available="${ri}"`,"cap-cell-edit"):esc(availableText)}</td><td class="total-column ${plannedButton?"hour-cell":""}" data-row-total="${ri}" data-value="${r.total??""}" data-summary-planned="${summary.planned??""}" ${plannedButton?`data-hour-action="${plannedAction}" title="${plannedAction==="sources"?"Ongekoppelde bronregels bekijken":"Klik op de uren om de gekoppelde taak of planningregel te wijzigen."}"`:""}>${plannedButton?hourButton(plannedText,hourCellLabel(plannedAction,r),`data-edit-planned="${ri}"`,"cap-cell-edit"):esc(plannedText)}</td><td class="remaining-column ${remainingClass}" data-summary-remaining="${summary.remaining??""}" ${summary.remaining!==null?'title="Berekend: beschikbaar − ingepland. Wijzig de beschikbare uren of bronuren."':""}>${summary.remaining===null?"—":esc(fmt(summary.remaining))}</td>${cells}</tr>`;
    }).join("");
    $("#bodyRows").innerHTML=html;
  }
  function mobileDepartmentRow(dept){return rowDescriptor(`needed:${dept}`,deptLabel(dept),model.demand(null,dept),{kind:"needed",dept,available:model.supply.get(dept),total:model.demandTotal(null,dept)});}
  function renderMobile(){
    const filter=$("#capMobileDept");if(!filter)return;
    filter.innerHTML=$("#deptSel").innerHTML;filter.value=pref.dept;
    $("#capMobileStatus").value=pref.status;$("#capMobileWeeks").value=String(pref.weeks);$("#capMobileColumnWidth").value=String(pref.columnWidth);$("#capMobileEditHours").disabled=!model.departments.some(d=>canEdit(d.id));
    $("#capMobileWeeksLabel").hidden=pref.mode!=="week";
    $("#capMobilePeriod").textContent=datesLabel(model.start,model.end);
    $("#capMobileScope").textContent=`${model.columns.length} ${pref.mode==="day"?"dagen":pref.mode==="week"?"weken":"maanden"} · ${pref.status==="Alle"?"Alle projectstatussen":pref.status} · ${model.projects.length} projecten`;
    $(".cap-shell").classList.toggle("cap-mobile-matrix",pref.mobileView==="matrix");
    $("#capMobileMatrix").textContent=pref.mobileView==="matrix"?"Afdelingskaarten tonen":"Projectmatrix tonen";
    $$("[data-cap-mobile-view]").forEach(button=>{const active=button.dataset.capMobileView===pref.mode;button.classList.toggle("active",active);button.setAttribute("aria-pressed",String(active));});
    $("#capMobileCards").innerHTML=model.departments.length?model.departments.map(d=>{
      const row=mobileDepartmentRow(d.id),needed=row.total,available=sum(row.available),remaining=M.round(available-needed);
      return `<article class="cap-mobile-card ${heatClass(needed,available)}" data-mobile-department="${esc(d.id)}" data-needed="${needed}" data-available="${available}" data-remaining="${remaining}"><header><h2>${esc(deptLabel(d.id))}</h2><button data-mobile-dept-menu="${esc(d.id)}" aria-label="Acties ${esc(deptLabel(d.id))}">⋯</button></header><p>Beschikbaar <button class="cap-mobile-why" data-mobile-edit-available="${esc(d.id)}" aria-haspopup="dialog" aria-label="Beschikbare uren wijzigen voor ${esc(deptLabel(d.id))}">${fmt(available)} u</button> · Ingepland <button class="cap-mobile-why" data-mobile-edit-planned="${esc(d.id)}" aria-haspopup="dialog" aria-label="Ingeplande uren wijzigen voor ${esc(deptLabel(d.id))}">${fmt(needed)} u</button></p><div class="cap-mobile-card-footer"><strong class="cap-mobile-remaining">Verschil ${fmt(remaining)} u</strong><button class="cap-mobile-why" data-mobile-why="${esc(d.id)}" aria-label="Bronregels voor ${esc(deptLabel(d.id))}: ${fmt(needed)} uur ingepland">Bronregels</button></div></article>`;
    }).join(""):'<p class="cap-mobile-empty">Geen afdelingen binnen deze selectie.</p>';
  }
  function render(){
    try{
      const wrap=$("#matrixWrap"),position={top:wrap.scrollTop,left:wrap.scrollLeft};applySearchTarget();applyGlobalDepartment();model=M.build(st(),pref);
      const filter=$("#deptSel"),options='<option value="">Alle afdelingen</option>'+model.allDepartments.map(d=>`<option value="${esc(d.id)}">${esc(deptLabel(d.id))}</option>`).join("");if(filter.innerHTML!==options)filter.innerHTML=options;filter.value=model.dept;pref.dept=model.dept;
      if(pref.dept&&!model.allDepartments.some(d=>d.id===pref.dept)){pref.dept="";model=M.build(st(),pref);filter.value="";}
      $("#statusSel").value=pref.status;
      rows=buildRows();renderTable();renderMobile();wrap.scrollTop=position.top;wrap.scrollLeft=position.left;
      $("#availablePill").textContent=fmt(model.availableTotal)+" u";$("#plannedPill").textContent=fmt(model.plannedTotal)+" u";$("#remainingPill").textContent=fmt(model.remainingTotal)+" u";$("#remainingPill").classList.toggle("negative",model.remainingTotal<0);$("#remainingPill").classList.toggle("zero",model.remainingTotal===0);$("#pctPill").textContent=percent(model.plannedTotal,model.availableTotal);$("#totalPill").textContent=`Totaal uren: ${fmt(model.plannedTotal)} / ${fmt(model.availableTotal)}`;
      const pct=model.availableTotal>0?100*model.plannedTotal/model.availableTotal:model.plannedTotal?100:0;$("#progressFill").style.width=Math.min(100,pct)+"%";$("#progressFill").style.background=pct>100?"#c33434":pct>85?"#ae7600":"#176be8";
      $("#weekLabel").textContent=datesLabel(model.start,model.end);$("#scopeLabel").textContent=`${model.projects.length} projecten · status ${pref.status} · ${pref.dept?deptLabel(pref.dept):"alle afdelingen"}`;
      $$("[data-cap-view]").forEach(b=>{const on=b.dataset.capView===pref.mode;b.classList.toggle("active",on);b.setAttribute("aria-pressed",String(on));});$$("[data-weeks]").forEach(b=>{const on=Number(b.dataset.weeks)===pref.weeks;b.classList.toggle("active",on);b.setAttribute("aria-pressed",String(on));});
      try{if(window.parent!==window&&window.parent.document.body.dataset.activeApp==="capaciteit"){const label=window.parent.document.getElementById("moduleSubtitle");if(label)label.textContent=$("#scopeLabel").textContent;}}catch(_){}
      const week=pref.mode==="week";$("#weekChoices").hidden=!week;$("#back26Btn").hidden=!week;$("#forward26Btn").hidden=!week;$("#afterTodayBtn").hidden=!week;$("#periodUnit").textContent=week?"weken":pref.mode==="day"?"14 dagen":pref.mode==="month"?"6 maanden":"12 maanden";
      const unit={day:"Dag",week:"Week",month:"Maand",year:"Jaar"}[pref.mode];$("#prevBtn").textContent="‹ "+unit;$("#nextBtn").textContent=unit+" ›";
      const allOpen=model.projects.length>0&&model.projects.every(p=>pref.open[p.id]);$("#expandBtn").textContent=allOpen?"Projecten inklappen":"Projecten uitklappen";
      $("#rowCount").textContent=`${rows.length} regels · ${model.columns.length} ${pref.mode==="day"?"dagen":pref.mode==="week"?"weken":"maanden"}`;
      $(".cap-shell").classList.toggle("compact",pref.compact);
      for(const [id,key]of [["showHeatmap","showHeatmap"],["showProjects","showProjects"],["showSummaries","showSummaries"],["compactRows","compact"]])$("#"+id).checked=pref[key];
      $("#notice").hidden=!model.unlinkedHours;$("#notice").textContent=model.unlinkedHours?`${fmt(model.unlinkedHours)} uur heeft geen gekoppelde Gantt-bronregel. Deze uren blijven zichtbaar onder Ongekoppelde bronregels.`:"";
      $("#columnWidth").value=String(pref.columnWidth);$("#editHoursBtn").disabled=!model.departments.some(d=>canEdit(d.id));
      renderSelection();document.body.dataset.capacityReady="true";
    }catch(error){$("#notice").hidden=false;$("#notice").textContent="Capaciteit kon niet laden. Probeer het scherm opnieuw te openen. "+String(error.message||error);console.error("Capaciteit",error);}
  }
  function scheduleRender(){if(queued)return;queued=true;requestAnimationFrame(()=>{queued=false;render();});}
  function choose(action){action();storePrefs();render();}
  function move(amount){choose(()=>{const d=M.date(pref.anchor);if(pref.mode==="year")d.setUTCFullYear(d.getUTCFullYear()+amount);else if(pref.mode==="month")d.setUTCMonth(d.getUTCMonth()+amount,1);else d.setUTCDate(d.getUTCDate()+amount*(pref.mode==="week"?7:1));pref.anchor=M.iso(d);});}
  function closeModal(){
    // Never leave an edit callback attached to a read-only WHY dialog.
    modalAction=null;modalKind=null;editSession=null;demandEditSession=null;hourPointer=null;$("#modalOk").onclick=null;$("#modalExtra").replaceChildren();$("#modalBack").hidden=true;$("#modalBack").classList.remove("show");$("#modalBody").replaceChildren();
    if(restoreFocus?.isConnected)restoreFocus.focus();restoreFocus=null;
  }
  function openModal({title,kind,html,ok="OK",action=null,cancel=false,extra=[]}){
    const focus=document.activeElement;modalAction=null;$("#modalOk").onclick=null;$("#modalExtra").replaceChildren();editSession=null;demandEditSession=null;resetMenus();
    modalGeneration++;restoreFocus=focus;modalKind=kind;$("#modalTitle").textContent=title;$("#modalBody").innerHTML=html;$("#modalOk").textContent=ok;$("#modalOk").disabled=false;$("#modalCancel").hidden=!cancel;$("#modalBack").hidden=false;$("#modalBack").classList.add("show");
    modalAction=action;$("#modalOk").onclick=()=>{if(modalAction)modalAction();else closeModal();};
    extra.forEach(({label,fn,disabled=false})=>{const b=document.createElement("button");b.type="button";b.textContent=label;b.disabled=disabled;b.onclick=fn;$("#modalExtra").appendChild(b);});
    $("#modalBox").focus();
  }
  function scopeFacts(row,col=null){const period=col===null?{start:model.start,end:model.end}:model.columns[col];return model.facts.filter(f=>f.date>=period.start&&f.date<=period.end&&(!row?.dept||f.dept===row.dept)&&(!row?.projectId||f.projectId===row.projectId)&&(row?.kind!=="unlinked"||!model.projects.some(p=>String(p.id)===f.projectId)));}
  function scopeSupply(row,col=null){const arr=row?.dept?model.supply.get(row.dept)||model.totalSupply:model.totalSupply;return col===null?sum(arr):arr[col]||0;}
  function showWhy(row,col=null){
    const period=col===null?{start:model.start,end:model.end,label:"hele periode"}:model.columns[col],facts=scopeFacts(row,col),planned=sum(facts.map(f=>f.hours)),available=scopeSupply(row,col);
    const sources=facts.map(f=>{
      const p=st().projects?.byId?.[f.projectId]||{},res=st().resources?.byId?.[f.resourceId],emp=(st().settings?.tables?.employees||[]).find(e=>String(e.id)===String(f.resourceId));
      const working=!M.globalNonWorking(st(),f.date)&&!(emp&&M.employeeNonWorking(st(),emp,f.date));
      const source=String(f.hoursSource||f.allocationMode||"").includes("manual")?"Handmatig":f.hoursSource==="gantt-override"?"Verplaatste Gantt-taak":f.unlinked?"Ongekoppelde bron":"Auto / projecturen";
      return `<tr><td>${esc(f.date.split("-").reverse().join("-"))}</td><td>${esc(deptLabel(f.dept))}</td><td>${esc(p.nr||p.code||f.projectId||"—")}</td><td>${esc(p.name||"—")}</td><td>${esc(f.taskName||f.taskId||"—")}</td><td>${esc(res?.name||emp?.name||f.resourceId||"—")}</td><td data-why-hours="${f.hours}">${fmt(f.hours)}</td><td>${esc(source)}</td><td>${working?"Ja":"Nee"}</td></tr>`;
    }).join("");
    openModal({title:`WHY · ${row?.dept?deptLabel(row.dept):row?.projectId?(st().projects.byId[row.projectId]?.name||row.projectId):"Alle afdelingen"} · ${period.label}`,kind:"why",html:`<p>${esc(datesLabel(period.start,period.end))} · status ${esc(pref.status)} · ${esc(row?.projectId?"projectscope":"afdelingsscope")}</p><div class="cap-kpi-detail"><span>Beschikbaar <strong>${fmt(available)} u</strong></span><span>Benodigd <strong id="whyTotal">${fmt(planned)} u</strong></span><span>Resterend <strong>${fmt(available-planned)} u</strong></span></div>${sources?`<table class="detail-table"><thead><tr>${["Datum","Afdeling","Project","Projectnaam","Taak","Resource","Uren","Bron","Werkbare dag"].map(h=>`<th>${h}</th>`).join("")}</tr></thead><tbody>${sources}</tbody></table>`:"<p>Geen Gantt-bronregels binnen deze selectie.</p>"}`,extra:[{label:"Uren wijzigen",fn:()=>openDemandEditor(row,col),disabled:row?.kind==="unlinked"||!(row?.dept?canEdit(row.dept):model.departments.some(d=>canEdit(d.id)))},...(row?.dept?[{label:"Capaciteit per dag",fn:()=>openCapacity(row.dept,period.start,period)}]:[])]});
  }
  function openDemandEditor(row=null,col=null){
    const period=selectedPeriod(col),scope={start:period.start,end:period.end,projectId:row?.projectId||"",dept:row?.dept||pref.dept,status:pref.status},project=scope.projectId?st().projects?.byId?.[scope.projectId]:null;
    const sources=M.demandEditSources(st(),scope),editable=sources.some(canEditDemand),departmentPlanner=String(CWS.getCurrentUser?.()?.role||"").trim().toLowerCase()==="afdelingsplanner";
    openModal({title:"Ingeplande uren wijzigen",kind:"demand-edit",ok:"Uren opslaan",cancel:true,action:saveDemandHours,html:`<p data-demand-scope data-start="${esc(scope.start)}" data-end="${esc(scope.end)}" data-project-id="${esc(scope.projectId)}" data-department="${esc(scope.dept)}">${scope.projectId?`<strong>${esc(project?.nr||scope.projectId)} · ${esc(project?.name||"Project")}</strong><br>`:""}${esc(datesLabel(period.start,period.end))} · ${esc(scope.dept?deptLabel(scope.dept):"Alle afdelingen")} · status ${esc(pref.status)}. Wijzig de totale uren van de taak of planningregel. Gantt en capaciteit worden samen bijgewerkt.</p><p>Bij Gantt-taken geldt het nieuwe totaal voor de hele taak, ook buiten de gekozen periode. De kolom ‘In selectie’ toont het deel in de aangeklikte periode. Andere automatische taken volgen het resterende projectbudget. Nul is toegestaan.</p>${departmentPlanner?'<p data-demand-role-policy>Als afdelingsplanner kunt u alleen uren van handmatige planningregels binnen uw eigen afdeling wijzigen. Gantt-taakuren en gekoppelde bronuren zijn alleen leesbaar; de algemeen planner of beheerder kan deze wijzigen.</p>':""}<div id="demandEditError" class="cap-dialog-error" hidden></div>${sources.length?`<label class="cap-edit-search">Zoeken<input id="demandEditSearch" class="cap-note" placeholder="Project, taak of afdeling" type="search"></label><table class="detail-table cap-demand-table"><thead><tr>${["Project / taak","Afdeling","Taakperiode","In selectie (u)","Totale uren","Urenbron"].map(h=>`<th>${h}</th>`).join("")}</tr></thead><tbody>${sources.map((source,index)=>{const project=st().projects?.byId?.[source.projectId]||{},allowed=canEditDemand(source),readOnlyReason=demandReadOnlyReason(source);return `<tr data-demand-source="${index}"><td><strong>${esc(project.nr||source.projectId||"—")} · ${esc(project.name||"Planningregel")}</strong><br>${esc(source.name)}</td><td>${esc(deptLabel(source.dept))}</td><td>${esc(datesLabel(source.start,source.end))}</td><td data-demand-scope-hours="${source.scopeHours}">${fmt(source.scopeHours)}</td><td><input class="cap-input" type="text" inputmode="decimal" data-demand-hours="${index}" value="${esc(source.totalHours)}" aria-label="Totale uren ${esc(source.name)}" ${allowed?"":"disabled"}></td><td>${esc(readOnlyReason||source.mode)}</td></tr>`;}).join("")}</tbody></table>`:'<p data-demand-empty>Geen gekoppelde taak of planningregel binnen deze selectie. Voeg de taak of planningregel eerst toe in Gantt of Afdelingsplanning. Er worden hier geen uren aangemaakt of willekeurig verdeeld.</p>'}`,extra:[{label:"Bronregels / WHY",fn:()=>showWhy(row,col)},...(scope.dept?[{label:"Beschikbare uren",fn:()=>openCapacity(scope.dept,period.start,period)}]:[])]});
    demandEditSession={sources,scope};$("#modalOk").disabled=!editable;
    if($("#demandEditSearch"))$("#demandEditSearch").oninput=e=>{const query=e.target.value.trim().toLocaleLowerCase("nl-NL");$$('[data-demand-source]').forEach(tr=>{tr.hidden=!!query&&!tr.textContent.toLocaleLowerCase("nl-NL").includes(query);});};
  }
  function saveDemandHours(){
    if(modalKind!=="demand-edit"||!demandEditSession)return;
    const error=message=>{const el=$("#demandEditError");el.hidden=false;el.textContent=message;},changes=[];
    for(const input of $$('[data-demand-hours]')){
      if(input.disabled)continue;
      const source=demandEditSession.sources[Number(input.dataset.demandHours)],value=M.parseHours(input.value);
      if(value===null)return error(`Vul geldige uren in bij ${source.name}. Gebruik bijvoorbeeld 12,5 of 0.`);
      if(value===source.totalHours)continue;
      if(!canEditDemand(source))return error("Deze bronuren zijn voor uw rol alleen leesbaar. Open de actuele uren opnieuw.");
      changes.push({source,hours:value});
    }
    if(!changes.length){closeModal();return;}
    try{
      // Reject stale edits as a complete batch; no partial source changes are saved.
      CWS.setState(s=>M.applyDemandEdits(s,changes),{reason:"capacity-planned-hours-edit"});
      const accepted=changes.every(({source,hours})=>{if(source.type==="assignment")return Number(st().planningAssignments?.find(a=>String(a.id)===source.assignmentId)?.hours)===hours;const row=st().ganttV2?.byProject?.[source.projectId]?.rows?.find(r=>String(r.id)===source.taskId);return row?.hoursMode==="manual"&&Number(row.manualHours)===hours;});
      if(!accepted)return error("De wijziging is niet geaccepteerd. Uw invoer blijft hier staan.");
      CWS.audit?.("capacity_planned_hours_edit",{sources:changes.map(({source,hours})=>({type:source.type,projectId:source.projectId,...(source.taskId?{taskId:source.taskId}:{}),...(source.assignmentId?{assignmentId:source.assignmentId}:{}),hours}))});
      closeModal();render();toast("Uren bijgewerkt in Gantt en capaciteit. Opslag wordt automatisch bevestigd.");
    }catch(e){error(String(e.message||e));}
  }
  function renderCapacityEditor(){
    const session=editSession;if(!session)return;
    const current=st(),from=session.page*7,days=session.days.slice(from,from+7),editable=canEdit(session.dept);
    $("#modalBody").innerHTML=`<p data-capacity-scope data-start="${session.days[0]}" data-end="${session.days.at(-1)}" data-department="${esc(session.dept)}">Gekozen periode: ${esc(datesLabel(session.days[0],session.days.at(-1)))} · ${session.days.length} dagen. Wijzig de beschikbare uren per dag; het periodetotaal wordt berekend. Leeg = standaard; nul = bewust nul. Een handmatige afdelingswaarde is de eindcapaciteit.</p><div class="cap-edit-nav"><button id="capPrev" ${session.page===0?"disabled":""}>‹ Vorige week</button><span>${esc(datesLabel(days[0],days.at(-1)))}</span><button id="capNext" ${from+7>=session.days.length?"disabled":""}>Volgende week ›</button></div><div id="capEditError" class="cap-dialog-error" hidden></div><table class="detail-table"><thead><tr>${["Datum","Dag","Standaard u","Beschikbaar u","Ingepland u","Verschil u","Opmerking","Bron"].map(h=>`<th>${h}</th>`).join("")}</tr></thead><tbody>${days.map(day=>{
      const draft=session.drafts.get(day),ov=M.departmentOverride(current,session.dept,day,model.canonical),base=M.baseAvailable(current,session.dept,day,model.canonical),value=draft?draft.hours:ov?String(ov.hours):"",note=draft?draft.note:ov?.note||"",available=value===""?base:(M.parseHours(value)??base),needed=sum(model.facts.filter(f=>f.date===day&&f.dept===session.dept).map(f=>f.hours));
      return `<tr data-day="${day}"><td>${day.split("-").reverse().join("-")}</td><td>${M.date(day).toLocaleDateString("nl-NL",{weekday:"short",timeZone:"UTC"})}</td><td>${fmt(base)}</td><td><input class="cap-input" type="text" inputmode="decimal" data-cap-hours="${day}" value="${esc(value)}" placeholder="${base}" aria-label="Beschikbare uren ${esc(session.dept)} op ${day}" ${editable?"":"disabled"}></td><td>${fmt(needed)}</td><td class="${available-needed<0?"negative":available-needed>0?"positive":"zero"}" data-cap-remaining="${day}" data-needed="${needed}" data-base="${base}">${fmt(available-needed)}</td><td><input class="cap-note" data-cap-note="${day}" value="${esc(note)}" placeholder="Opmerking / reden afwijking" aria-label="Capaciteitsopmerking ${esc(session.dept)} op ${day}" ${editable?"":"disabled"}></td><td>${value===""?"Standaard":"Handmatig"}</td></tr>`;
    }).join("")}</tbody></table>${editable?"":"<p>Deze capaciteit is voor uw rol alleen leesbaar.</p>"}`;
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
    const period=selectedPeriod(col),dept=row?.dept||pref.dept;
    if(dept)return openCapacity(dept,period.start,period);
    if(model.departments.length===1)return openCapacity(model.departments[0].id,period.start,period);
    openModal({title:"Beschikbare uren wijzigen",kind:"capacity-departments",ok:"Sluiten",html:`<p>${esc(datesLabel(period.start,period.end))}. Kies de afdeling waarvan u de beschikbare uren per dag wilt wijzigen. Het totaal over afdelingen wordt berekend.</p><table class="detail-table"><thead><tr><th>Afdeling</th><th>Beschikbare uren</th><th>Toegang</th></tr></thead><tbody>${model.departments.map(d=>`<tr><td>${esc(deptLabel(d.id))}</td><td><button type="button" data-capacity-department="${esc(d.id)}" aria-label="Beschikbare uren wijzigen voor ${esc(deptLabel(d.id))}">${fmt(scopeSupply({dept:d.id},col))} u</button></td><td>${canEdit(d.id)?"Wijzigen":"Alleen lezen"}</td></tr>`).join("")}</tbody></table>`});
    $$("[data-capacity-department]").forEach(button=>button.onclick=()=>openCapacity(button.dataset.capacityDepartment,period.start,period));
  }
  function openCapacity(dept,dateHint=model.start,period=null){
    const days=period?M.rangeDays(period.start,period.end):model.days.slice(),first=Math.max(0,days.indexOf(dateHint)),original=new Map(days.map(day=>[day,structuredClone(M.departmentOverride(st(),dept,day,model.canonical))]));
    openModal({title:`Dagbeschikbaarheid · ${deptLabel(dept)}`,kind:"capacity",html:"",ok:"Opslaan",cancel:true,action:saveCapacity,extra:[{label:"Standaard herstellen",disabled:!canEdit(dept),fn:()=>{if(!editSession)return;editSession.days.slice(editSession.page*7,editSession.page*7+7).forEach(day=>editSession.drafts.set(day,{hours:"",note:""}));renderCapacityEditor();}}]});
    editSession={dept,days,original,drafts:new Map(),page:Math.floor(first/7)};renderCapacityEditor();
  }
  async function saveCapacity(){
    if(modalKind!=="capacity"||!editSession||!canEdit(editSession.dept))return;
    captureEdits();const session=editSession,changes=[...session.drafts];if(!changes.length){closeModal();return;}
    const error=message=>{const el=$("#capEditError");el.hidden=false;el.textContent=message;};
    for(const [day,draft]of changes){if(draft.hours!==""&&M.parseHours(draft.hours)===null)return error(`Vul een geldig aantal uren in op ${day}.`);const current=M.departmentOverride(st(),session.dept,day,model.canonical);if(JSON.stringify(current)!==JSON.stringify(session.original.get(day)))return error(`De capaciteit van ${day} is ondertussen gewijzigd. Sluit dit venster en open de actuele waarden.`);}
    const wanted=new Map(changes.map(([day,draft])=>[day,draft.hours===""?null:{hours:M.parseHours(draft.hours),note:draft.note.trim(),updatedAt:new Date().toISOString()}]));
    CWS.setState(s=>{s.capacity=s.capacity||{};s.capacity.availabilityOverrides=s.capacity.availabilityOverrides||{};const actualKey=Object.keys(s.capacity.availabilityOverrides).find(d=>model.canonical(d)===session.dept)||session.dept;const target=s.capacity.availabilityOverrides[actualKey]||(s.capacity.availabilityOverrides[actualKey]={});wanted.forEach((value,day)=>{if(value===null)delete target[day];else target[day]=value;});if(!Object.keys(target).length)delete s.capacity.availabilityOverrides[actualKey];s.capacity.updatedAt=new Date().toISOString();return s;},{reason:"capacity-availability-edit"});
    const accepted=[...wanted].every(([day,val])=>{const now=M.departmentOverride(st(),session.dept,day,model.canonical);return val===null?!now:Number(now?.hours)===val.hours&&String(now?.note||"")===val.note;});
    if(!accepted)return error("De wijziging is niet geaccepteerd. Uw invoer blijft hier staan.");
    CWS.audit?.("capacity_availability_edit",{department:session.dept,dates:changes.map(([day])=>day)});closeModal();render();toast("Capaciteit bijgewerkt. Opslag wordt automatisch bevestigd.");
  }
  function renderSelection(){
    const visible=new Set(rows.map(r=>r.id));const hidden=[...selected].filter(id=>!visible.has(id)).length;$("#selectionBar").hidden=!selected.size;$("#selectionCount").textContent=`${selected.size} rijen geselecteerd${hidden?` (${hidden} buiten beeld)`:""}`;
  }
  function selectRow(index,event={}){
    const row=rows[index];if(!row)return;
    if(event.shiftKey&&lastSelected!==null){const a=Math.min(lastSelected,index),b=Math.max(lastSelected,index);for(let i=a;i<=b;i++)selected.add(rows[i].id);}
    else if(event.ctrlKey||event.metaKey||event.checkbox){if(selected.has(row.id))selected.delete(row.id);else selected.add(row.id);}
    else{selected.clear();selected.add(row.id);}lastSelected=index;render();
  }
  function popupAt(popup,x,y){popup.hidden=false;popup.style.left=Math.max(8,Math.min(x,innerWidth-popup.offsetWidth-8))+"px";popup.style.top=Math.max(8,Math.min(y,innerHeight-popup.offsetHeight-8))+"px";}
  function openContext(row,col,x,y){
    resetMenus();const popup=$("#contextMenu"),actions=[{label:"Bronregels / WHY",fn:()=>showWhy(row,col)},{label:"Ingeplande uren wijzigen",fn:()=>openDemandEditor(row,col),disabled:row.kind==="unlinked"||!(row.dept?canEdit(row.dept):model.departments.some(d=>canEdit(d.id)))}];if(row.dept)actions.push({label:"Beschikbare uren wijzigen",fn:()=>openAvailability(row,col)});
    if(row.projectId)actions.push({label:"Open Gantt",fn:()=>{const target={module:"gantt",projectId:row.projectId,openedAt:new Date().toISOString(),expiresAt:new Date(Date.now()+120000).toISOString()};CWS.setUi(ui=>{ui.selectedProjectId=row.projectId;ui.globalSearchTarget=target;});try{sessionStorage.setItem("cws.globalSearchTarget",JSON.stringify(target));}catch(_){}window.parent.Router.loadApp("gantt");}});
    if(row.kind==="project"||row.kind==="department")actions.push({label:row.open?"Inklappen":"Uitklappen",fn:()=>toggleRow(row)});
    actions.push({label:"Rij kopiëren",fn:()=>copyRows([row])},{label:"Rij exporteren",fn:()=>exportRows([row])},{label:"Selectie exporteren",fn:()=>exportRows(rows.filter(r=>selected.has(r.id))),disabled:!selected.size});
    popup.replaceChildren();actions.forEach(a=>{const b=document.createElement("button");b.type="button";b.role="menuitem";b.textContent=a.label;b.disabled=!!a.disabled;b.onclick=()=>{resetMenus();a.fn();};popup.appendChild(b);});popupAt(popup,x,y);popup.querySelector("button")?.focus();
  }
  function toggleRow(row){choose(()=>{if(row.kind==="project")pref.open[row.projectId]=!row.open;else pref.departmentsOpen[row.dept]=!row.open;});}
  function outputRows(chosen=rows){return[["Project / afdeling","Status","Beschikbaar","Ingepland","Verschil",...model.columns.map(c=>`${c.label} (${c.start} t/m ${c.end})`)],...chosen.map(r=>{const summary=r.summary||rowTotals(r);return[r.label,r.status||"",summary.available??"",summary.planned??"",summary.remaining??"",...r.values.map((v,i)=>r.kind==="heatmap"?percent(v,r.available[i]):v??"")];})];}
  async function copyRows(chosen){if(!chosen.length)return toast("Selecteer eerst één of meer zichtbare rijen.");const text=outputRows(chosen).map(r=>r.join("\t")).join("\n");try{await navigator.clipboard.writeText(text);toast("Rijen gekopieerd.");}catch(_){openModal({title:"Rijen kopiëren",kind:"copy",html:`<p>Kopieer de geselecteerde tekst.</p><textarea id="copyText" style="width:100%;height:220px">${esc(text)}</textarea>`});$("#copyText").select();}}
  function exportRows(chosen=rows){if(!chosen.length)return toast("Geen zichtbare rijen geselecteerd.");const exporter=window.UI||window.parent?.UI,filename=`Capaciteit_${model.start}_${model.end}_${pref.status.replace(/\s+/g,"_")}${pref.dept?"_"+pref.dept.replace(/[^\w-]/g,"_"):""}.csv`;if(exporter?.downloadCSV){exporter.downloadCSV(filename,outputRows(chosen));return;}const safe=v=>{const s=String(v??"");return /^[\t\r\n ]*[=+\-@]/.test(s)?"'"+s:s;},csv=outputRows(chosen).map(r=>r.map(v=>'"'+safe(v).replaceAll('"','""')+'"').join(",")).join("\r\n"),url=URL.createObjectURL(new Blob(["\ufeff",csv],{type:"text/csv;charset=utf-8"}));const a=document.createElement("a");a.href=url;a.download=filename;a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);}
  function printOptions(chosen={}){
    return {...pref,range:"current",selectedDept:pref.dept,status:pref.status,start:model.start,end:model.end,paper:"A3",detail:"projects",...chosen};
  }
  function currentPrintHtml(options={}){
    const printer=window.CWS_CapacityPrintTascheA3;
    if(!printer?.buildPrintModel)throw new Error("De afdrukmodule wordt nog geladen. Probeer opnieuw.");
    return printer.renderHtml(printer.buildPrintModel(printOptions(options)));
  }
  function showPrint(){
    const printer=window.CWS_CapacityPrintTascheA3,helper=window.CWS_UI||window.UI;
    if(!printer?.buildPrintModel||!helper?.openPrintPreview)return toast("De afdrukmodule wordt nog geladen. Probeer opnieuw.");
    const current={...pref,selectedDept:pref.dept,status:pref.status,start:model.start,end:model.end};
    helper.openPrintPreview({
      key:"capacity",title:"Capaciteit · afdrukken",description:`${datesLabel(model.start,model.end)} · ${pref.dept?deptLabel(pref.dept):"Alle afdelingen"} · status ${pref.status}. Samenvattingen staan boven de projectregels.`,
      outputId:"cwsCapacityPrintFrame",defaults:{range:"current",paper:"A3",mode:pref.mode,detail:"projects"},
      fields:[
        {key:"range",label:"Periode",persist:false,options:[{value:"current",label:"Huidige periode en filters"},{value:"standard29",label:"Standaardoverzicht · 29 weken"}]},
        {key:"paper",label:"Papier · liggend",options:[{value:"A3",label:"A3"},{value:"A4",label:"A4"}]},
        {key:"mode",label:"Tijdschaal huidige periode",persist:false,options:[{value:"day",label:"Dag"},{value:"week",label:"Week"},{value:"month",label:"Maand"},{value:"year",label:"Jaar · per maand"}]},
        {key:"detail",label:"Inhoud",options:[{value:"projects",label:"Samenvatting en projectregels"},{value:"summary",label:"Alleen samenvatting per afdeling"}]}
      ],
      render:async chosen=>{
        const report=printer.buildPrintModel({...current,...chosen}),logo=await printer.resolveLogoDataUrl(report),html=printer.renderHtml(report,logo);
        window.__CWS_CAPACITY_PRINT_LAST_HTML__=html;
        return {html,summary:`Beschikbaar ${fmt(report.grandTotals.availableTotal)} u · Ingepland ${fmt(report.grandTotals.plannedTotal)} u · Verschil ${fmt(report.grandTotals.overTekortTotal)} u`};
      }
    }).catch(error=>toast(error.message));
  }
  function bind(){
    $$("[data-cap-mobile-view]").forEach(button=>button.onclick=()=>{$("#capMobileMore").open=false;choose(()=>{pref.mode=button.dataset.capMobileView;});});
    $("#capMobileDept").onchange=e=>choose(()=>{pref.dept=e.target.value;});$("#capMobileStatus").onchange=e=>choose(()=>{pref.status=e.target.value;});
    $("#capMobileWeeks").onchange=e=>choose(()=>{pref.mode="week";pref.weeks=Number(e.target.value);});
    $("#capMobilePrev").onclick=()=>move(-1);$("#capMobileNext").onclick=()=>move(1);
    $("#capMobileMatrix").onclick=()=>{$("#capMobileMore").open=false;choose(()=>{pref.mobileView=pref.mobileView==="matrix"?"cards":"matrix";});};
    $("#capMobileColumnWidth").onchange=e=>choose(()=>{pref.columnWidth=Number(e.target.value);});$("#capMobileEditHours").onclick=()=>{$("#capMobileMore").open=false;openDemandEditor();};
    $("#capMobileCsv").onclick=()=>exportRows();$("#capMobilePrint").onclick=()=>{$("#capMobileMore").open=false;showPrint();};
    $("#capMobileCards").onclick=e=>{const action=e.target.closest("[data-mobile-dept-menu],[data-mobile-why],[data-mobile-edit-available],[data-mobile-edit-planned]");if(!action)return;const dept=action.dataset.mobileDeptMenu||action.dataset.mobileWhy||action.dataset.mobileEditAvailable||action.dataset.mobileEditPlanned,row=mobileDepartmentRow(dept);if(action.dataset.mobileEditAvailable)return activateHours("available",row,null,e);if(action.dataset.mobileEditPlanned)return activateHours("planned",row,null,e);if(action.dataset.mobileWhy)return showWhy(row);const box=action.getBoundingClientRect();openContext(row,null,box.right-220,box.bottom+4);};
    $("#deptSel").onchange=e=>choose(()=>{pref.dept=e.target.value;});$("#statusSel").onchange=e=>choose(()=>{pref.status=e.target.value;});
    $$("[data-cap-view]").forEach(b=>b.onclick=()=>choose(()=>{pref.mode=b.dataset.capView;}));$$("[data-weeks]").forEach(b=>b.onclick=()=>choose(()=>{pref.mode="week";pref.weeks=Number(b.dataset.weeks);}));
    $("#prevBtn").onclick=()=>move(-1);$("#nextBtn").onclick=()=>move(1);$("#back26Btn").onclick=()=>move(-26);$("#forward26Btn").onclick=()=>move(26);$("#todayBtn").onclick=()=>choose(()=>{pref.anchor=today();});$("#afterTodayBtn").onclick=()=>choose(()=>{pref.anchor=today();pref.weeks=26;pref.mode="week";});
    $("#expandBtn").onclick=()=>choose(()=>{const open=!model.projects.every(p=>pref.open[p.id]);model.projects.forEach(p=>pref.open[p.id]=open);});
    $("#viewMenuBtn").onclick=e=>{const visible=!$("#viewMenu").hidden;resetMenus();if(!visible){const box=e.currentTarget.getBoundingClientRect();popupAt($("#viewMenu"),box.right-220,box.bottom+4);e.currentTarget.setAttribute("aria-expanded","true");}};
    for(const [id,key]of [["showHeatmap","showHeatmap"],["showProjects","showProjects"],["showSummaries","showSummaries"],["compactRows","compact"]])$("#"+id).onchange=e=>choose(()=>{pref[key]=e.target.checked;});
    $("#editHoursBtn").onclick=()=>openDemandEditor();$("#columnWidth").onchange=e=>choose(()=>{pref.columnWidth=Number(e.target.value);});
    for(const [id,action]of [["availablePill","available"],["plannedPill","planned"]]){
      const field=$("#"+id);field.setAttribute("role","button");field.setAttribute("tabindex","0");field.setAttribute("aria-haspopup","dialog");field.setAttribute("aria-label",hourCellLabel(action,null));field.title="Klik op de uren om te wijzigen";field.classList.add("cap-kpi-hour");field.onclick=e=>activateHours(action,null,null,e);field.onkeydown=e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();activateHours(action,null,null,e);}};
    }
    $("#exportBtn").onclick=()=>exportRows();$("#printBtn").onclick=showPrint;$("#copySelection").onclick=()=>copyRows(rows.filter(r=>selected.has(r.id)));$("#exportSelection").onclick=()=>exportRows(rows.filter(r=>selected.has(r.id)));$("#clearSelection").onclick=()=>{selected.clear();render();};
    $("#bodyRows").addEventListener("click",e=>{
      const toggle=e.target.closest("[data-toggle-row]"),check=e.target.closest("[data-select-row]"),menu=e.target.closest("[data-menu-row]");
      if(toggle)return toggleRow(rows[Number(toggle.dataset.toggleRow)]);if(check)return selectRow(Number(check.dataset.selectRow),{...e,checkbox:true,shiftKey:e.shiftKey});
      if(menu){const box=menu.getBoundingClientRect();return openContext(rows[Number(menu.dataset.menuRow)],null,box.left,box.bottom);}
      const cell=e.target.closest("[data-hour-action]"),tr=e.target.closest("tr[data-row-index]");if(!tr)return;const row=rows[Number(tr.dataset.rowIndex)];
      if(e.ctrlKey||e.metaKey||e.shiftKey)return selectRow(Number(tr.dataset.rowIndex),e);
      if(cell)return activateHours(cell.dataset.hourAction,row,cell.dataset.col===undefined?null:Number(cell.dataset.col),e);
      selectRow(Number(tr.dataset.rowIndex),e);
    });
    $("#bodyRows").addEventListener("dblclick",e=>{const cell=e.target.closest("[data-hour-action]"),tr=cell?.closest("tr[data-row-index]");if(!tr||e.ctrlKey||e.metaKey||e.shiftKey)return;e.preventDefault();activateHours(cell.dataset.hourAction,rows[Number(tr.dataset.rowIndex)],cell.dataset.col===undefined?null:Number(cell.dataset.col),e);});
    $("#bodyRows").addEventListener("contextmenu",e=>{const tr=e.target.closest("tr[data-row-index]");if(!tr)return;e.preventDefault();const row=rows[Number(tr.dataset.rowIndex)],col=e.target.closest("[data-col]")?.dataset.col;if(!selected.has(row.id)){selected.clear();selected.add(row.id);render();}openContext(row,col!==undefined?Number(col):null,e.clientX,e.clientY);});
    $("#bodyRows").addEventListener("keydown",e=>{const cell=e.target.closest("[data-hour-action]"),tr=e.target.closest("tr[data-row-index]");if(!tr)return;const row=rows[Number(tr.dataset.rowIndex)],col=cell?.dataset.col===undefined?null:Number(cell.dataset.col);if((e.key==="Enter"||e.key===" ")&&cell&&e.target.tagName!=="BUTTON"&&e.target.tagName!=="INPUT"){e.preventDefault();if(e.ctrlKey||e.metaKey||e.shiftKey)selectRow(Number(tr.dataset.rowIndex),e);else activateHours(cell.dataset.hourAction,row,col,e);}if(e.key==="ContextMenu"||(e.shiftKey&&e.key==="F10")){e.preventDefault();const b=e.target.getBoundingClientRect();openContext(row,col,b.left,b.bottom);}});
    for(const event of ["pointerdown","click","dblclick"])document.addEventListener(event,ignoreRepeatedHourPointer,true);
    $("#modalClose").onclick=closeModal;$("#modalCancel").onclick=closeModal;$("#modalBack").onclick=e=>{if(e.target===$("#modalBack"))closeModal();};
    document.addEventListener("keydown",e=>{
      if(e.key==="Escape"){resetMenus();if(!$("#modalBack").hidden){e.preventDefault();closeModal();}return;}
      if(!$("#modalBack").hidden&&e.key==="Tab"){const focus=$$('button:not(:disabled),input:not(:disabled),select,textarea,[tabindex="0"]',$("#modalBox")).filter(el=>el.offsetParent!==null),first=focus[0],last=focus.at(-1);if(e.shiftKey&&(document.activeElement===first||document.activeElement===$("#modalBox"))){e.preventDefault();last?.focus();}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first?.focus();}}
      if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==="a"&&$("#modalBack").hidden&&!/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)){e.preventDefault();rows.filter(r=>r.kind==="project").forEach(r=>selected.add(r.id));render();}
    });
    document.addEventListener("pointerdown",e=>{if(!e.target.closest(".cap-popup")&&!e.target.closest("#viewMenuBtn")&&!e.target.closest("[data-menu-row]")&&!e.target.closest("#capMobileMore"))resetMenus();});
    window.addEventListener("resize",resetMenus);const unsubscribe=CWS.subscribe?.(scheduleRender);if(typeof unsubscribe==="function")window.addEventListener("pagehide",unsubscribe,{once:true});
  }
  window.CWS_CapacityR02={render,getPreferences:()=>structuredClone(pref),getModel:()=>model,getRows:()=>structuredClone(rows),getOutputRows:()=>outputRows(),currentPrintHtml};
  function start(){try{if(window.parent!==window&&window.parent.document.querySelector(".r02-modulebar"))$(".capacity-titlebar").hidden=true;}catch(_){}loadPrefs();bind();render();}
  if(CWS?.isStateReady?.()||window.parent!==window)start();else Promise.resolve(CWS.init?.()).then(start).catch(e=>{console.error(e);$("#notice").hidden=false;$("#notice").textContent="Capaciteit is nog niet beschikbaar.";});
})();
