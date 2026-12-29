/* Read progress from the current company. Only explicit actions open an editor. */
(() => {
  'use strict';
  const t = (nl,en,de) => ({en,de})[window.CWSLocale?.get?.()] || nl;
  const list = rows => Array.isArray(rows) ? rows : [];
  const expanded = new Map();
  function account(){
    const identity = window.CWSCompany?.get?.(), user = window.CWS?.getCurrentUser?.(), status = window.CWS?.storageStatus;
    if (!window.CWS?.isStateReady?.() || !identity?.companyId || !identity.email || !user ||
        status?.stateSource === 'local-fallback' || status?.projectAccessChanged || status?.accessMissing ||
        (status?.companyId && status.companyId!==identity.companyId) ||
        document.body.dataset.companyBlocked === 'true' || identity.supportSession ||
        identity.demoSector || identity.demoSession || window.CWSDemo || user.supportReadOnly || user.active === false || user.active === 0 ||
        window.CWSCompany.planningOnly?.() || user.accessScope === 'projects' ||
        identity.company?.accessScope === 'projects' || !['admin','planner'].includes(user.role) ||
        identity.email.toLowerCase() !== user.email?.toLowerCase()) return '';
    return JSON.stringify([identity.companyId,user.email,user.role]);
  }
  function steps(){
    const cws = window.CWS, state = cws.getState(), items = [];
    const allowed = module => window.CWSCompany.moduleAllowed(module) &&
      (typeof Permissions === 'undefined' || Permissions.can(null,'switch_app',{appId:module}));
    const entry = (id,done,title,description,action,app) => items.push({id,done,title,description,action,app});
    if (allowed('instellingen') && cws.hasPermission('admin_settings')){
      const departments = cws.departments.list(state);
      const employees = list(state.settings?.tables?.employees).some(row=>row?.active !== false &&
        row?.active !== 0 && !row?.isDemo && !row?.deleted && !row?.deletedAt && String(row?.name || '').trim());
      const dept = departments.some(row=>!row.isDemo);
      entry('afdelingen',dept,t('Afdeling','Department','Abteilung'),
        dept ? t('Controleer welke afdelingen je kunt inplannen.','Check which departments you can schedule.','Prüfen Sie die verfügbaren Abteilungen.') :
          t('Voeg een afdeling toe, bijvoorbeeld Montage. Hierop verdeel je straks de uren.','Add a department, such as Assembly, to allocate hours to it.','Legen Sie eine Abteilung an, z. B. Montage, um Stunden zu verteilen.'),
        t('Afdelingen openen','Open departments','Abteilungen öffnen'),'instellingen');
      if (window.CWSCompany.resourcesAllowed?.()!==false) entry('werknemers',employees,t('Medewerker','Employee','Mitarbeiter'),
        t('Vul de werkweek in. Gebruik hetzelfde e-mailadres als bij het inloggen voor Mijn werk.','Set the workweek. Use the sign-in email for My work.','Tragen Sie die Arbeitswoche ein. Verwenden Sie für Meine Arbeit die E-Mail-Adresse der Anmeldung.'),
        t('Medewerkers openen','Open employees','Mitarbeiter öffnen'),'instellingen');
    }
    const projects = Object.entries(state.projects?.byId || {}).filter(([id,p])=>p && String(p.id)===id &&
      !p.isDemo && !p.isDeleted && !p.deleted && !p.deletedAt && !p.archived && !p.archivedAt &&
      !state.projectTrash?.[id] && (cws.hasPermission('view_projects',{projectId:id}) || cws.hasPermission('view_planning',{projectId:id})));
    if (allowed('projecten') && cws.projects?.canEdit?.()){
      entry('project',!!projects.length,t('Project','Project','Projekt'),
        projects.length ? t('Je kunt nu een project kiezen of een nieuw project starten.','Choose an existing project or start a new one.','Wählen Sie ein Projekt oder legen Sie ein neues an.') :
          t('Geef je project een nummer, een naam en een startdatum. Kies eventueel een sjabloon.','Enter a number, name and start date. You can also choose a template.','Geben Sie Nummer, Name und Startdatum ein. Optional können Sie eine Vorlage auswählen.'),
        projects.length ? t('Projecten openen','Open projects','Projekte öffnen') : t('Nieuw project','New project','Neues Projekt'),'projecten');
    }
    if (allowed('gantt') && cws.hasPermission('edit_planning') && (projects.length || items.some(item=>item.id==='project'))){
      // A template preview alone does not count as a saved task.
      const planned = projects.find(([id])=>{
        const plan = state.ganttV2?.byProject?.[id];
        return !plan?._previewOnly && !plan?._revision &&
          list(plan?.rows).some(row=>row && !row.deleted && !row.deletedAt && !row.isDeleted && !row.isDemo && !['phase','summary'].includes(row.type) && String(row.name || '').trim());
      });
      const target = planned || projects.find(([id])=>id===state.ui?.activeProjectId) || projects[0];
      entry('task',!!planned,t('Eerste taak','First task','Erste Aufgabe'),
        planned ? t('Bekijk je opgeslagen taken op de tijdlijn.','View your saved tasks on the timeline.','Öffnen Sie Ihre gespeicherten Aufgaben im Zeitplan.') :
        target ? t('Maak in Gantt een taak aan of genereer de fasen uit je sjabloon.','Add a task in Gantt or generate phases from your template.','Legen Sie im Gantt eine Aufgabe an oder erzeugen Sie Phasen aus Ihrer Vorlage.') :
          t('Maak eerst een project aan om taken te plannen.','Create a project before scheduling tasks.','Legen Sie zuerst ein Projekt an, um Aufgaben zu planen.'),
        t('Gantt openen','Open Gantt','Gantt öffnen'),'gantt');
      items.at(-1).projectId = target?.[0];
    }
    return items;
  }
  function go(key,id,onNavigate){
    const current = () => account()===key && steps().find(step=>step.id===id);
    const step = current();
    if (!step || (step.app==='gantt' && !step.projectId)) return;
    if (onNavigate?.()===false || !current()) return;
    if (step.app==='gantt'){
      window.CWS_GlobalSearch.navigate({projectId:step.projectId},'gantt');
      return;
    }
    const frame = document.getElementById('appFrame');
    const open = ()=>{
      if (!current() || frame?.dataset.loadedApp!==step.app || frame.dataset.activeApp!==step.app) return;
      if (step.app==='projecten'){
        if (!step.done) frame.contentWindow.CWS_Projecten_OpenNew?.();
        return;
      }
      const show = ()=>frame.contentDocument.querySelector('[data-setting-id="'+id+'"]')?.click();
      if (!window.CWSMobileView?.state().viewer) return show();
      // Respect the mobile viewer. Continue only on explicit editing in this frame.
      window.UI?.toast?.(t('Kies Meer → Bewerken inschakelen voor deze stap.','Choose More → Enable editing for this step.','Wählen Sie Mehr → Bearbeitung aktivieren für diesen Schritt.'));
      const editor = frame.contentWindow;
      function resume({detail}){
        if (detail.viewer) return;
        editor.removeEventListener('cws:mobile-view',resume);
        if (detail.active && frame.dataset.loadedApp===step.app && current()) show();
      }
      editor.addEventListener('cws:mobile-view',resume);
    };
    if (step.app==='projecten' && frame?.dataset.loadedApp===step.app && frame.dataset.activeApp===step.app) return open();
    // Router checks draft guards before it commits a navigation.
    window.Router.loadApp(step.app);
    if (frame?.dataset.activeApp===step.app && !frame.dataset.loadedApp) frame.addEventListener('load',open,{once:true});
  }
  function element(parent,tag,text){
    const node=document.createElement(tag);
    if (text) node.textContent=text;
    parent.append(node);
    return node;
  }
  function mount(host,{onNavigate}={}){
    host.replaceChildren();
    const key=account(),items=key ? steps() : [];
    host.hidden=!items.length;
    if (!items.length) return;
    const complete=items.filter(step=>step.done).length;
    const guide=element(host,'details');
    guide.className='cws-first-steps';
    guide.open=expanded.get(key) ?? !items.some(step=>step.id==='task' && step.done);
    guide.ontoggle=()=>{if (guide.isConnected) expanded.set(key,guide.open);};
    const title=element(guide,'summary');
    element(title,'strong',t('Eerste stappen','Getting started','Erste Schritte'));
    const progress=element(title,'progress');
    progress.max=items.length;
    progress.value=complete;
    progress.setAttribute('aria-label',t('Inrichting','Setup progress','Einrichtung'));
    element(title,'span',complete+' / '+items.length);
    const stepsBar=element(guide,'div');
    stepsBar.className='cws-first-options';
    const panel=element(guide,'div');
    panel.className='cws-first-help';
    panel.setAttribute('aria-live','polite');
    function select(step){
      for (const button of stepsBar.children) button.setAttribute('aria-pressed',String(button.dataset.step===step.id));
      panel.replaceChildren();
      element(panel,'p',step.description);
      const controls=element(panel,'div');
      if (step.app==='projecten' && !step.done && window.CWSSmartImport?.open){
        const alt=element(controls,'button',t('Excel importeren','Import Excel','Excel importieren'));
        alt.type='button';
        alt.onclick=()=>{
          if (account()!==key || !steps().some(row=>row.id==='project') || onNavigate?.()===false) return;
          window.CWSSmartImport.open();
        };
      }
      const launch=element(controls,'button',step.action);
      launch.type='button';
      launch.dataset.startStep=step.id;
      launch.disabled=step.app==='gantt' && !step.projectId;
      launch.onclick=()=>go(key,step.id,onNavigate);
    }
    items.forEach((step,i)=>{
      const button=element(stepsBar,'button');
      button.type='button';
      button.dataset.step=step.id;
      button.dataset.complete=String(step.done);
      element(button,'span',step.done?'✓':String(i+1)).setAttribute('aria-hidden','true');
      button.append(document.createTextNode(step.title));
      if (step.done) button.setAttribute('aria-label',step.title+' · '+t('Voltooid','Completed','Erledigt'));
      button.onclick=()=>select(step);
    });
    select(items.find(step=>!step.done) || items.at(-1));
  }
  window.CWSFirstStepsR16=Object.freeze({mount});
})();
