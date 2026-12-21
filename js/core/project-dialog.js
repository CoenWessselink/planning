// Projecten and Gantt share the same fields, permission checks and confirmed save.
window.CWSProjectDialog = function createProjectDialog({
  onSaved, onDelete, projectDestinations = () => [], canCreate = () => true,
  onVisibility = () => {}, notify = message => window.UI.toast(message)
}) {
  const ProjectStatus = CWS.projectStatus || window.CWS_ProjectStatusModel;
  const getDeptList = st => CWS.departments?.list?.(st) || [];
  const template = document.createElement('template');
  template.innerHTML = String.raw`<div class="modal-backdrop" id="npBackdrop" aria-hidden="true">
  <div class="modal modal-sm" role="dialog" aria-modal="true" aria-labelledby="npHeading">
    <div id="npHeading" class="modal-head" data-cws-i18n-node="{&quot;0&quot;:&quot;\n      Nieuw project\n      &quot;}">
      Nieuw project
      <button class="close" id="npClose" aria-label="Sluiten" data-cws-i18n-aria-label="Sluiten">✕</button>
    </div>
    <div class="modal-body">
      <div class="np-fields">
      <nav id="npDestinations" aria-label="Projectnavigatie"></nav>
      <div class="formrow"><div class="label" data-cws-i18n-node="{&quot;0&quot;:&quot;Projectnummer&quot;}">Projectnummer</div><input class="input" id="npNr" placeholder="P-1005" aria-label="Nieuw projectnummer" data-cws-i18n-placeholder="P-1005" data-cws-i18n-aria-label="Nieuw projectnummer"></div>
      <div class="formrow"><div class="label" data-cws-i18n-node="{&quot;0&quot;:&quot;Projectnaam&quot;}">Projectnaam</div><input class="input" id="npName" placeholder="Nieuwe opdracht" aria-label="Nieuwe projectnaam" data-cws-i18n-placeholder="Nieuwe opdracht" data-cws-i18n-aria-label="Nieuwe projectnaam"></div>
      <div class="formrow"><div class="label" data-cws-i18n-node="{&quot;0&quot;:&quot;Opdrachtgever&quot;}">Opdrachtgever</div><input class="input" id="npClient" placeholder="Klant BV" aria-label="Nieuwe opdrachtgever" data-cws-i18n-placeholder="Klant BV" data-cws-i18n-aria-label="Nieuwe opdrachtgever"></div>
      <div class="formrow"><div class="label" data-cws-i18n-node="{&quot;0&quot;:&quot;Status&quot;}">Status</div>
        <select class="input" id="npStatus" aria-label="Nieuwe projectstatus" data-cws-i18n-aria-label="Nieuwe projectstatus">
          <option data-cws-i18n-node="{&quot;0&quot;:&quot;In te plannen&quot;}" value="In te plannen">In te plannen</option>
          <option data-cws-i18n-node="{&quot;0&quot;:&quot;Ingepland&quot;}" value="Ingepland">Ingepland</option>
          <option data-cws-i18n-node="{&quot;0&quot;:&quot;Gereed&quot;}" value="Gereed">Gereed</option>
        </select>
      </div>
      <div class="formrow"><div class="label" data-cws-i18n-node="{&quot;0&quot;:&quot;Startdatum&quot;}">Startdatum</div><input class="input" id="npStart" placeholder="dd-mm-jjjj" aria-label="Nieuwe projectstartdatum" data-cws-i18n-placeholder="dd-mm-jjjj" data-cws-i18n-aria-label="Nieuwe projectstartdatum"></div>
      <label class="formrow"><span class="label" data-cws-i18n="Template">Template</span><select id="npTemplate" class="input"></select></label>
      </div>
      <p class="smallmuted" id="npStatusHelp" data-cws-i18n-node="{&quot;0&quot;:&quot;Nieuwe projecten starten als In te plannen. Een opgeslagen Gantt-fase zet het project op Ingepland.&quot;}">Nieuwe projecten starten als In te plannen. Een opgeslagen Gantt-fase zet het project op Ingepland.</p>
      <h3 class="np-hours-title" data-cws-i18n-node="{&quot;0&quot;:&quot;Benodigde uren per actieve afdeling&quot;}">Benodigde uren per actieve afdeling</h3>
      <div id="npDeptHours"></div>
      <div class="np-summary"><strong id="npTotal" data-cws-i18n-node="{&quot;0&quot;:&quot;Totaal benodigd: 0 uur&quot;}">Totaal benodigd: 0 uur</strong><p class="smallmuted" data-cws-i18n-node="{&quot;0&quot;:&quot;Historische uren en oorspronkelijke notities blijven behouden, ook wanneer een afdeling is verwijderd.&quot;}">Historische uren en oorspronkelijke notities blijven behouden, ook wanneer een afdeling is verwijderd.</p></div>
    </div>
      <p class="np-error" id="npSaveError" role="alert" hidden></p>
      <div class="np-footer">
        <button class="btn" id="npCompare" hidden data-cws-i18n-node="{&quot;0&quot;:&quot;Opnieuw vergelijken&quot;}">Opnieuw vergelijken</button>
        <span class="smallmuted" data-cws-i18n-node="{&quot;0&quot;:&quot;Nieuwe afdelingen maakt u bij Instellingen → Afdelingen.&quot;}">Nieuwe afdelingen maakt u bij Instellingen → Afdelingen.</span>
        <button class="btn danger r02-project-delete" id="npDelete" hidden data-cws-i18n-node="{&quot;0&quot;:&quot;Project verwijderen&quot;}">Project verwijderen</button>
        <button class="btn" id="npCancel" data-cws-i18n-node="{&quot;0&quot;:&quot;Annuleren&quot;}">Annuleren</button>
        <button class="btn primary" id="npSave" data-cws-i18n-node="{&quot;0&quot;:&quot;Opslaan&quot;}">Opslaan</button>
      </div>
  </div>
</div>`;
  document.body.append(template.content);
  const backdrop = document.getElementById('npBackdrop');
  CWSL.apply?.(backdrop);
  let opener = null;
  backdrop.addEventListener('keydown', event => {
    event.stopPropagation();
    if (event.key === 'Escape') {
      event.preventDefault();
      if (!projectSaving) openNP(false);
    }
    if(event.key==='Enter'&&!event.isComposing&&!event.repeat&&event.target.matches('input')){
      event.preventDefault();document.getElementById('npSave').click();
    }
    if (event.key === 'Tab') {
      const controls = [...backdrop.querySelectorAll('button,input,select')].filter(el => !el.disabled && !el.closest('[inert]') && el.getClientRects().length);
      const first = controls[0], last = controls.at(-1);
      if (event.shiftKey && event.target === first) {event.preventDefault(); last?.focus();}
      if (!event.shiftKey && event.target === last) {event.preventDefault(); first?.focus();}
    }
  });

  // Projecturen per afdeling zijn de bron voor Gantt en Capaciteit.
  function recalcNeedHoursFromDeptRows(previousProjectIds = new Set()){
    try{
      CWS.setState(s=>{
        const rows = Array.isArray(s.projects?.deptHours) ? s.projects.deptHours : [];
        const byProj = {};
        rows.forEach(r=>{
          const pid = (r.projectId||r.project||'').toString().trim();
          const deptId = (r.deptId||r.department||r.dept||'').toString().trim();
          const h = Number(String(r.hours??r.uren??'').replace(',', '.'));
          if(!pid) return;
          byProj[pid] = byProj[pid] || { total:0, byDept:{} };
          const v = Number.isFinite(h) ? Math.max(0,h) : 0;
          byProj[pid].total += v;
          if(deptId) byProj[pid].byDept[deptId] = (byProj[pid].byDept[deptId] || 0) + v;
        });
        // Write totals back into projects (needHours + deptHours map)
        (s.projects?.order||[]).forEach(pid=>{
          const p = s.projects.byId?.[pid];
          if(!p) return;
          const agg = byProj[pid];
          if(agg){
            p.needHours = agg.total;
            p.deptHours = agg.byDept;
          } else if(previousProjectIds.has(String(pid))) {
            // An explicit deletion of the last source row also clears its
            // derived totals. Opening the table never enters this write path.
            p.needHours = 0;
            p.deptHours = {};
          } else {
            // keep existing if any, but ensure numeric needHours
            if(p.needHours==null) p.needHours = 0;
            p.deptHours = p.deptHours || {};
          }
        });
        return s;
      });
    }catch(_){ }
  }

  function openNP(open){
    const bd = document.getElementById("npBackdrop");
    if (open) opener = document.activeElement;
    onVisibility(open);
    bd.classList.toggle("show", !!open);
    bd.setAttribute("aria-hidden", open ? "false" : "true");
    if(open){
      bd.querySelector(".modal-body").scrollTop = 0;
      document.getElementById("npNr").focus();
    } else {
      opener?.focus?.({preventScroll:true});
      opener = null;
    }
  }

  function recalcProjectNeedHours(p){
    const map = p.deptHours || {};
    let tot = 0;
    Object.keys(map).forEach(k=>{ const v = Number(String(map[k]??0).replace(',', '.')); tot += (Number.isFinite(v)?Math.max(0,v):0); });
    p.needHours = tot;
  }

  function syncDeptHoursRowsForProject(projectId, deptHoursMap){
    try{
      CWS.setState(s=>{
        s.projects = s.projects || { byId:{}, order:[] };
        s.projects.deptHours = Array.isArray(s.projects.deptHours) ? s.projects.deptHours : [];
        Object.entries(deptHoursMap || {}).forEach(([deptId, value])=>{
          if(CWS.departments?.resolve?.(deptId, s)) return;
          const exists = s.projects.deptHours.some(r=>String(r.projectId||r.project||'').trim()===String(projectId) && String(r.deptId||r.dept||r.department||'').trim()===deptId);
          const hours = Number(String(value??0).replace(',', '.'));
          if(!exists && Number.isFinite(hours)) s.projects.deptHours.push({ projectId:String(projectId), deptId, hours:Math.max(0,hours), note:'' });
        });
        // Update only active department keys. Retired/unknown rows, notes and
        // source references remain intact when another project field changes.
        getDeptList(s).forEach(dept=>{
          const deptId = String(dept.id);
          if(!Object.prototype.hasOwnProperty.call(deptHoursMap || {}, deptId)) return;
          const h = Number(String(deptHoursMap[deptId]??0).replace(',', '.'));
          if(!Number.isFinite(h)) return;
          const matches = s.projects.deptHours.filter(r=>String(r.projectId||r.project||'').trim()===String(projectId) && CWS.departments.resolve(r.deptId||r.dept||r.department||'', s)===deptId);
          const total = matches.reduce((sum,row)=>sum + Math.max(0,Number(row.hours)||0),0);
          if(matches.length && Math.abs(total-Math.max(0,h))<0.000001) return;
          if(matches.length > 1) throw new Error(CWSL.text`Afdeling ${dept.name || deptId} heeft meerdere urenregels. Wijzig deze afzonderlijk via Uren per afdeling.`);
          if(matches.length) matches[0].hours = Math.max(0,h);
          else s.projects.deptHours.push({ projectId:String(projectId), deptId, hours:Math.max(0,h), note:'' });
        });
        return s;
      });
      recalcNeedHoursFromDeptRows();
      return true;
    }catch(error){ recalcNeedHoursFromDeptRows(); notify(error.message || CWSL.t('Uren konden niet worden bijgewerkt.')); return false; }
  }

  let __editProjectId = null, pendingProjectId = null, projectSaving = false;
  window.CWS_ModuleBeforeLeave = () => !projectSaving;

  function buildDeptHoursInputs(project){
    const st = CWS.getState();
    const depts = getDeptList(st);
    const wrap = document.getElementById('npDeptHours');
    if(!wrap) return;
    wrap.innerHTML='';
    depts.forEach(d=>{
      // Align department-hour inputs with the rest of the form (label column left, input column right)
      const row=document.createElement('div');
      row.className='formrow';
      const lab=document.createElement('div');
      lab.className='label';
      lab.textContent = d.name;
      const inp=document.createElement('input');
      inp.className='input';
      inp.type='number';
      inp.step='0.25';
      inp.min='0';
      inp.value = (project?.deptHours?.[d.id] ?? 0);
      inp.dataset.deptId = d.id;
      inp.setAttribute('aria-label',CWSL.text`${d.name} uren`);
      // keep inputs compact like other numeric fields
      inp.style.maxWidth = '140px';
      row.append(lab, inp);
      wrap.appendChild(row);
    });
    const updateTotal=()=>{const hours={...(project?.deptHours||{})};wrap.querySelectorAll('input[data-dept-id]').forEach(input=>{hours[input.dataset.deptId]=Math.max(0,Number(input.value)||0);});document.getElementById('npTotal').textContent=CWSL.t('Totaal benodigd: ')+new Intl.NumberFormat(CWSL.locale()).format(Object.values(hours).reduce((sum,value)=>sum+(Number(value)||0),0))+CWSL.t(' uur');};
    wrap.querySelectorAll('input').forEach(input=>input.addEventListener('input',updateTotal));updateTotal();
  }

  function openProjectModal(projectId){
    if (projectSaving || (!projectId && !canCreate())) return;
    const st = CWS.getState();
    __editProjectId = projectId || null;
    pendingProjectId = null;
    document.getElementById("npSaveError").hidden = true;
    document.getElementById("npCompare").hidden = true;
    document.getElementById("npNr").readOnly = false;
    document.getElementById("npNr").removeAttribute("aria-invalid");
    document.getElementById("npNr").removeAttribute("aria-describedby");
    const p = projectId ? (st.projects?.byId?.[projectId] || null) : null;
    document.querySelector('#npBackdrop .modal-head').childNodes[0].textContent = (p? CWSL.t('Project wijzigen') : CWSL.t('Nieuw project'));
    document.getElementById('npDelete').hidden=!p || !CWS.projects?.canEdit();
    document.getElementById('npNr').value = p?.nr || '';
    document.getElementById('npName').value = p?.name || '';
    document.getElementById('npClient').value = p?.client || '';
    const statusInput=document.getElementById('npStatus');
    const current=p?ProjectStatus.statusFor(st,projectId):ProjectStatus.PENDING;
    const allowed=p?ProjectStatus.manualOptions(st,projectId):[ProjectStatus.PENDING];
    statusInput.value=current;statusInput.disabled=!p;
    Array.from(statusInput.options).forEach(option=>{option.disabled=!allowed.includes(option.value);});
    statusInput.style.background=ProjectStatus.colors[current].background;statusInput.style.color=ProjectStatus.colors[current].text;
    document.getElementById('npStatusHelp').textContent=p?(current===ProjectStatus.DONE?CWSL.t('Kies de actieve status om dit project opnieuw te openen.'):CWSL.t('Inplannen volgt de opgeslagen Gantt-fasen. Kies Gereed om dit project af te ronden.')):CWSL.t('Nieuwe projecten starten als In te plannen. Een opgeslagen Gantt-fase zet het project op Ingepland.');
    document.getElementById('npStart').value = p?.start || '';
    const templates=document.getElementById("npTemplate");
    const templateId=p?.templateId||p?.taskSetId||"";
    templates.replaceChildren(new Option(CWSL.t("Standaard"),""));
    for(const tpl of st.templates?.taskSets||[])if(!tpl.inactive||tpl.id===templateId)templates.add(new Option(tpl.name,tpl.id));
    if(templateId&&![...templates.options].some(o=>o.value===templateId))templates.add(new Option(templateId,templateId));
    templates.value=templateId;
    buildDeptHoursInputs(p || { deptHours:{} });
    const destinations=document.getElementById("npDestinations");
    destinations.replaceChildren();
    const editable=!p || CWS.projects?.canEdit();
    for(const input of document.querySelectorAll("#npBackdrop input,#npBackdrop select"))input.disabled=!editable || (input.id==="npStatus"&&!p);
    document.getElementById("npSave").hidden=!editable;
    const draft=()=>Array.from(document.querySelectorAll("#npBackdrop input,#npBackdrop select"),input=>input.value).join("\u0000");
    const opened=draft();
    if(p)for(const link of projectDestinations(projectId)){
      const button=document.createElement("button");button.type="button";button.className="btn";button.textContent=link.label;
      button.onclick=()=>{if(draft()!==opened&&!window.confirm(CWSL.t("Wijzigingen verlaten zonder opslaan?")))return;openNP(false);link.action();};
      destinations.append(button);
    }
    openNP(true);
    if(editable)window.parent?.CWSFormDrafts?.watch(backdrop,{type:"project",projectId:projectId||null});
  }

  function bindNP(){
    const bd = document.getElementById("npBackdrop");
    document.getElementById("npClose").onclick = () => { if (!projectSaving) openNP(false); };
    const __npCancel = document.getElementById("npCancel");
    if(__npCancel) __npCancel.onclick = () => { if (!projectSaving) openNP(false); };
    bd.addEventListener("click", (e)=>{ if(e.target===bd && !projectSaving) openNP(false); });
    const save = document.getElementById("npSave"), compare = document.getElementById("npCompare"), error = document.getElementById("npSaveError");
    compare.textContent = CWSL.t("Opnieuw vergelijken");
    const numberField = document.getElementById("npNr");
    function duplicateNumber(message) {
      numberField.setAttribute("aria-invalid","true");
      numberField.setAttribute("aria-describedby","npSaveError");
      error.textContent = message;
      error.hidden = false;
      numberField.focus();
      numberField.select();
    }
    numberField.addEventListener("input", () => {
      if (!numberField.hasAttribute("aria-invalid")) return;
      numberField.removeAttribute("aria-invalid");
      numberField.removeAttribute("aria-describedby");
      error.hidden = true;
    });
    async function saveProject(compareFirst) {
      if (projectSaving) return;
      const st = CWS.getState();
      const allowed = (__editProjectId || canCreate()) && Permissions.can(st.ui.role, __editProjectId ? "edit_project" : "create_project");
      if(!allowed){ error.textContent=CWSL.t("Geen rechten"); error.hidden=false; return; }

      const nr = document.getElementById("npNr").value.trim() || ("P-" + Math.floor(1000 + Math.random()*9000));
      // Reusing a number after expiry must never reuse the old access grants.
      const id = __editProjectId || pendingProjectId || (st.projectTrash?.[nr]?.expired ? "P-"+crypto.randomUUID() : nr);
      if(!__editProjectId && pendingProjectId !== id && (st.projects.byId[id] || st.projectTrash?.[id] || Object.values(st.projects.byId).some(p=>String(p.nr)===nr))){duplicateNumber(CWSL.t("Dit projectnummer bestaat al. Gebruik de projecteditor of herstel het verwijderde project."));return;}
      if(__editProjectId && Object.values(st.projects.byId).some(p=>p.id!==id && String(p.nr)===nr)){duplicateNumber(CWSL.t("Dit projectnummer is al in gebruik."));return;}
      // Editing the visible active fields must not erase hours associated with
      // a removed department. Those remain part of the project's total.
      const deptHours = { ...(st.projects?.byId?.[id]?.deptHours || {}) };
      document.querySelectorAll('#npDeptHours input[data-dept-id]').forEach(inp=>{
        const deptId = inp.dataset.deptId;
        const v = Number(String(inp.value||'0').replace(',', '.'));
        deptHours[deptId] = Number.isFinite(v) ? Math.max(0,v) : 0;
      });

      const p = {
        id,
        nr,
        name: document.getElementById("npName").value.trim() || "Nieuw project",
        client: document.getElementById("npClient").value.trim() || "—",
        status: __editProjectId ? document.getElementById("npStatus").value : ProjectStatus.PENDING,
        start: document.getElementById("npStart").value.trim(),
        templateId:document.getElementById("npTemplate").value,
        taskSetId:document.getElementById("npTemplate").value,
        deptHours
      };
      recalcProjectNeedHours(p);

      const wasEdit = !!__editProjectId;
      projectSaving = true; save.disabled = true; compare.disabled = true;
      bd.querySelector(".modal-body").inert = true;
      error.hidden = true;
      try {
        const changed = CWS.setState(s=>{
          s.projects = s.projects || { byId:{}, order:[] };
          if(__editProjectId)ProjectStatus.setManualStatus(s,id,p.status);
          if(!s.projects.byId[id]) s.projects.order.unshift(id);
          s.projects.byId[id] = { ...(s.projects.byId[id]||{}), ...p };
          return s;
        });
        if (changed.projects?.byId?.[id]?.name !== p.name || changed.projects.byId[id].nr !== p.nr) throw new Error(CWSL.t("Opslaan is niet gelukt."));
        const hoursSynced = syncDeptHoursRowsForProject(id, deptHours);
        if (!pendingProjectId) CWS.audit(wasEdit ? "project_updated" : "project_created");
        pendingProjectId = id;
        if (!wasEdit) {
          document.getElementById("npNr").value = nr;
          document.getElementById("npNr").readOnly = true;
        }
        const reason = wasEdit ? "project_updated" : "project_created";
        const confirmed = await (compareFirst ? CWS.retryRemoteSave(reason) : CWS.persistNow(reason));
        if (confirmed === false || confirmed?.ok === false || CWS.hasPendingChanges()) {
          throw new Error(CWS.storageStatus?.lastError || CWSL.t("Opslaan is niet gelukt."));
        }
        openNP(false);
        __editProjectId = null;
        notify(hoursSynced ? CWSL.t(wasEdit ? "Project bijgewerkt" : "Project toegevoegd") : CWSL.t("Project bijgewerkt; dubbele urenregels zijn ongewijzigd. Controleer Uren per afdeling."));
        onSaved(id);
      } catch (failure) {
        const conflict = CWS.storageStatus?.conflictActionRequired;
        error.textContent = conflict && !compareFirst ? CWSL.t("De planning is intussen gewijzigd. Je invoer staat nog in dit venster. Kies Opnieuw vergelijken om verder te gaan.") : CWSL.t(failure.message);
        error.hidden = false;
        compare.hidden = !conflict;
      } finally {
        projectSaving = false; save.disabled = false; compare.disabled = false;
        bd.querySelector(".modal-body").inert = false;
      }
    }
    save.onclick = () => saveProject(false);
    compare.onclick = () => saveProject(true);
  }

  bindNP();
  document.getElementById('npDelete').onclick=()=>{if(__editProjectId && !projectSaving)onDelete?.([__editProjectId]);};
  return {open: openProjectModal, close: () => openNP(false), recalcNeedHoursFromDeptRows, syncDeptHoursRowsForProject};
};
