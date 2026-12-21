/* A personal window on the current company projection. It is not a new
   permission, a second copy of the schedule or an extra company module. */
(() => {
  'use strict';
  const t = (nl,en,de) => ({en,de})[window.CWSLocale.get()] || nl;
  const label = () => t('Mijn overzicht','My overview','Meine Übersicht');
  const projectsTitle = () => t('Projecten','Projects','Projekte');
  const workTitle = () => t('Mijn werk','My work','Meine Arbeit');
  const allowed = appId => window.CWSCompany.moduleAllowed(appId) && Permissions.can(null,'switch_app',{appId});
  const identity = () => window.CWSCompany.get();
  function account(){
    const ctx=identity(), user=window.CWS.getCurrentUser(), status=window.CWS.storageStatus;
    if (!ctx?.companyId || !ctx.email || ctx.email.toLowerCase()!==user?.email?.toLowerCase() ||
      user.active===false || user.active===0 || user.supportReadOnly || ctx.supportSession ||
      window.CWSCompany.planningOnly() || document.body.dataset.companyBlocked==='true' ||
      status.projectAccessChanged || status.accessMissing || (status.companyId && status.companyId!==ctx.companyId)) return '';
    return JSON.stringify([ctx.companyId,ctx.email,ctx.demoSector]);
  }
  function available(){
    return !!(window.CWS?.isStateReady?.() && account() && (allowed('projecten') || allowed('gantt')));
  }
  const add = (parent,tag,cls,text) => {
    const node=document.createElement(tag);
    if(cls) node.className=cls;
    if(text!=null) node.textContent=text;
    parent.append(node);
    return node;
  };
  function button(parent,cls,text,click) {
    const b=add(parent,'button',cls,text);
    b.type='button';
    b.onclick=click;
    return b;
  }
  const frame=document.getElementById('appFrame');
  const trigger=button(document.querySelector('.r02-modulebar'),'','',()=>open());
  trigger.id='openWorkspaceR16';
  trigger.setAttribute('aria-haspopup','dialog');
  trigger.hidden=true;
  const icon=document.createElementNS('http://www.w3.org/2000/svg','svg');
  icon.setAttribute('viewBox','0 0 24 24');
  icon.setAttribute('aria-hidden','true');
  const path=document.createElementNS(icon.namespaceURI,'path');
  path.setAttribute('d','M3 4h7v9H3z M14 4h7v5h-7z M3 17h7v3H3z M14 13h7v7h-7z');
  icon.append(path);trigger.append(icon);
  const caption=add(trigger,'span');
  document.querySelector('.r02-module-actions').before(trigger);

  const dialog=add(document.body,'dialog');
  dialog.id='workspaceR16';
  dialog.setAttribute('aria-labelledby','overviewTitleR16');
  const compact=matchMedia('(max-width:760px)');
  const pageSize=30;
  let session;
  const close=()=>{ if (dialog.open) dialog.close(); session=null;dialog.replaceChildren(); };
  dialog.addEventListener('close',()=>{if(!dialog.open) close();});
  dialog.addEventListener('click',event=>{
    if(event.target!==dialog)return;
    const r=dialog.getBoundingClientRect();
    if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)close();
  });
  const active=()=>session && dialog.open && available() && session.account===account();
  const projectValid=(st,id)=>{
    const p=st.projects?.byId?.[id];
    return !!p && String(p.id)===String(id) && !p.deleted && !p.deletedAt && !p.archived &&
      !p.archivedAt && !p.isDeleted && !st.projectTrash?.[id] &&
      (CWS.hasPermission('view_projects',{projectId:id}) || CWS.hasPermission('view_planning',{projectId:id}));
  };
  function projects(st) {
    const all=st.projects?.byId||{};
    return [...new Set([...(st.projects?.order||[]).map(String),...Object.keys(all)])]
      .filter(id=>projectValid(st,id)).map(id=>all[id]);
  }
  function go(projectId, item) {
    if (!active()) return close();
    const st=CWS.getState();
    if (!projectValid(st,projectId)) return render();
    const app=item?.source==='planbord'?'capaciteit-dagplanning':allowed('gantt')?'gantt':'projecten';
    if (!allowed(app) || window.CWSFormDrafts?.canLeave()===false) return;
    if (item && !session.data.items.includes(item)) return render();
    close();
    if (app!=='capaciteit-dagplanning') {
      window.CWS_GlobalSearch.navigate({projectId,taskId:item?.taskId || ''},app);
      return;
    }
    const current=account();
    window.Router.loadApp(app);
    if(frame.dataset.activeApp!==app || frame.dataset.loadedApp)return;
    frame.addEventListener('load',()=>{
      if (!current || account()!==current || frame.dataset.loadedApp!==app || !available() ||
        !allowed(app) || !projectValid(CWS.getState(),projectId))return;
      const board=frame.contentWindow?.CWS_DayPlanningBoard;
      if (!board) return;
      const day=item.start;
      board.setState({projectId,query:'',resourceId:'',departmentId:'',resourceType:'',status:'all',freeOnly:false,
        workOwner:'',workStatus:'',myPlanning:false,workFilter:null,collapsed:[],
        ...(day ? {date:day,layout:'board',scale:'detail',periodDays:0,datedPeriod:'',weekend:true} : {layout:'work-stock'})});
      if(item.assignmentId) board.setSelectedIds([item.assignmentId]);
    },{once:true});
  }
  const formatDay = (iso,settings={day:'numeric',month:'short'})=>{
    const d=new Date(iso+'T12:00:00Z');
    return d.toLocaleDateString(CWSLocale.locale(),{timeZone:'UTC',...settings});
  };
  function today(offset=0){
    const d=new Date();
    return new Date(Date.UTC(d.getFullYear(),d.getMonth(),d.getDate()+offset)).toISOString().slice(0,10);
  }
  function when(item) {
    if(!item.start)return t('Nog te plannen','Unscheduled','Noch zu planen');
    const end=item.end||item.start;
    const year=today().slice(0,4);
    const day=d=>formatDay(d,{day:'numeric',month:'short',...(d.slice(0,4)!==year?{year:'numeric'}:{})});
    const range=item.start===end?day(end):day(item.start)+' – '+day(end);
    return range+(item.startTime?'  ·  '+item.startTime+(item.endTime?' – '+item.endTime:''):'');
  }
  function filters(parent,choices,field,onChange) {
    const bar=add(parent,'div','w16-filter');
    for(const [key,text] of choices) {
      const b=button(bar,'',text,()=>{
        session[field]=key;
        for(const other of bar.children) other.setAttribute('aria-pressed',String(other===b));
        onChange();
      });
      b.dataset.choice=key;
      b.setAttribute('aria-pressed',String(key===session[field]));
    }
  }
  const match=(...words)=>!session.term || words.join(' ').toLowerCase().includes(session.term);
  function paginate(host,items,field,show,draw) {
    const count=session[field];
    for(const item of items.slice(0,count)) draw(item);
    if(items.length>count)button(host,'w16-load',t('Toon meer','Show more','Mehr anzeigen')+'  ·  '+(items.length-count),()=>{
      session[field]+=pageSize;show();
      host.children[count]?.querySelector('button')?.focus({preventScroll:true});
    });
  }
  function drawProjects(){
    if(!active())return;
    const st=CWS.getState(),host=session.projectList;
    const list=CWSPersonalPlanning.sort(session.projects).filter(p=>
      (session.scope==='all'||(session.scope==='pins' ? CWSPersonalPlanning.isFavorite(p) : !CWS_ProjectStatusModel.isComplete(p.status))) &&
      match(p.nr,p.name,p.client,p.code,p.title));
    session.projectCount.textContent=list.length;
    host.replaceChildren();
    if(!list.length) add(host,'p','w16-empty',session.scope==='pins'&&!session.term?
      t('Zet met de ster een project bovenaan.','Use the star to pin a project.','Projekte mit dem Stern anheften.'):
      t('Geen projecten in deze selectie.','No projects in this selection.','Keine Projekte in dieser Auswahl.'));
    paginate(host,list,'numProjects',drawProjects,p=>{
      const row=add(host,'div','w16-project');
      row.dataset.overviewProject=p.id;
      const b=button(row,'w16-link','',()=>go(p.id));
      add(b,'strong','', [p.nr||p.code,p.name||p.title||p.id].filter(Boolean).join(' · '));
      const status=CWS_ProjectStatusModel.statusFor(st,p.id);
      const info=add(b,'span','w16-info');
      info.dataset.state=status==='Gereed'?'done':status==='Ingepland'?'planned':'waiting';
      info.textContent=[CWSLocale.t(status),p.client].filter(Boolean).join('  ·  ');
      CWSPersonalPlanning.pin(row,p.id,()=>{
        drawProjects();
        const previous=[...host.children].find(r=>r.dataset.overviewProject===String(p.id));
        (previous?.querySelector('[data-personal]') || session.search).focus({preventScroll:true});
      });
    });
  }
  function drawWork(){
    if(!active())return;
    const host=session.workList;
    const items=session.data.items.filter(item=>match(item.projectNr,item.projectName,item.title))
      .filter(item=>session.range!=='open'||!item.done);
    session.workCount.textContent=items.length;
    host.replaceChildren();
    if(!session.data.linked) {
      add(host,'p','w16-empty',t('Je account is nog niet gekoppeld. Gebruik bij de medewerker hetzelfde e-mailadres als voor je account.',
        'Your account is not linked yet. Use the same email address for your employee record and your account.',
        'Ihr Konto ist noch nicht verknüpft. Verwenden Sie für Mitarbeiter und Konto dieselbe E-Mail-Adresse.'));
    } else if(!items.length) {
      add(host,'p','w16-empty',t('Geen eigen taken in deze selectie.','No tasks for you in this selection.','Keine eigenen Aufgaben in dieser Auswahl.'));
    }
    paginate(host,items,'numWork',drawWork,item=>{
      const b=button(host,'w16-item','',()=>go(item.projectId,item));
      b.dataset.overviewTask=item.taskId||item.assignmentId||'';
      b.dataset.projectId=item.projectId;
      add(b,'span','w16-date',when(item));
      add(b,'strong','',item.title);
      add(b,'span','w16-info',[item.projectNr,item.projectName].filter(Boolean).join(' · '));
      const past=!item.done && item.end && item.end<today();
      const status=add(b,'span','w16-percent',item.done?t('Gereed','Done','Fertig'):item.progress+'%');
      if(past)status.textContent=t('Te laat','Overdue','Überfällig')+' · '+status.textContent;
      status.dataset.state=item.done?'done':past?'late':'planned';
      const bar=add(b,'span','w16-progress');
      add(bar,'span').style.width=(item.done?100:item.progress)+'%';
    });
  }
  function loadWork(){
    const range=session.range;
    const span=range==='day'||range==='week'?{from:today(),to:today(range==='week'?6:0)}:{};
    const st=CWS.getState();
    session.data=CWSMyWorkR16.collect(st,span);
    const eligible=new Set(session.projects.map(p=>String(p.id)));
    session.data.items=session.data.items.filter(item=>eligible.has(item.projectId) &&
      allowed(item.source==='planbord'?'capaciteit-dagplanning':'gantt'));
    session.numWork=pageSize;
    drawWork();
  }
  function render(){
    if(!active())return close();
    const st=CWS.getState();
    if(session.refs && session.refs.some((v,i)=>[st.projects,st.ganttV2,st.planningAssignments,st.resources,st.settings][i]!==v)){
      window.CWSFirstStepsR16.mount(session.guide,{onNavigate:close});
    }
    session.projects=projects(st);
    session.refs=[st.projects,st.ganttV2,st.planningAssignments,st.resources,st.settings];
    drawProjects();loadWork();
  }
  function updatePane(){
    if(!active())return;
    session.work.hidden=compact.matches&&session.tab!=='work';
    session.portfolio.hidden=compact.matches&&session.tab!=='projects';
  }
  function toolsChanged(){
    if(session?.toggle)session.toggle.checked=CWSSimpleToolsR16.enabled();
  }
  function open(pane){
    if (!available() || dialog.open)return;
    const first=!Object.keys(CWS.getState().projects?.byId||{}).length;
    session={account:account(),term:'',tab:pane==='work'?'work':first?'projects':'work',
      range:'open',scope:'active',numProjects:pageSize,numWork:pageSize};
    const header=add(dialog,'div','w16-head');
    const name=add(header,'div');
    add(name,'h2','',label()).id='overviewTitleR16';
    add(name,'span','',formatDay(today(),{weekday:'long',day:'numeric',month:'long',year:'numeric'}));
    const exit=button(header,'w16-exit','×',close);
    exit.setAttribute('aria-label',t('Sluiten','Close','Schließen'));
    const body=add(dialog,'div','w16-content');
    const guide=add(body,'div','w16-steps');
    session.guide=guide;
    window.CWSFirstStepsR16.mount(guide,{onNavigate:close});
    const options=add(body,'div','w16-options');
    const search=add(options,'input','w16-search');
    session.search=search;search.type='search';search.maxLength=120;
    search.placeholder=t('Zoek project of taak','Search projects or tasks','Projekt oder Aufgabe suchen');
    search.setAttribute('aria-label',search.placeholder);
    search.oninput=()=>{
      session.term=search.value.toLowerCase().trim();
      session.numProjects=session.numWork=pageSize;
      drawWork();drawProjects();
    };
    if(!document.documentElement.hasAttribute('data-mobile-mode')){
      const simple=add(options,'label','w16-switch');
      session.toggle=add(simple,'input');
      session.toggle.type='checkbox';
      add(simple,'span','',t('Eenvoudige werkbalken','Simple toolbars','Einfache Werkzeugleisten'));
      toolsChanged();
      session.toggle.onchange=()=>void CWSSimpleToolsR16.setEnabled(session.toggle.checked);
    }
    const tabs=add(body,'div','w16-tabs');
    filters(tabs,[['work',workTitle()],['projects',projectsTitle()]],'tab',updatePane);
    const grid=add(body,'div','w16-grid');
    function panel(title){
      const section=add(grid,'section','w16-panel');
      const h=add(section,'h3','',title);
      return [section,add(h,'span','w16-count')];
    }
    [session.work,session.workCount]=panel(workTitle());
    add(session.work,'p','w16-sub',t('Toegewezen aan mij in alle projecten','Assigned to me across projects','Mir in allen Projekten zugewiesen'));
    filters(session.work,[['open',t('Open','Open','Offen')],['day',t('Vandaag','Today','Heute')],['week',t('7 dagen','7 days','7 Tage')],['all',t('Alles','All','Alle')]],'range',loadWork);
    session.workList=add(session.work,'div','w16-rows');
    [session.portfolio,session.projectCount]=panel(projectsTitle());
    add(session.portfolio,'p','w16-sub',t('Favorieten staan bovenaan','Favorites appear first','Favoriten stehen oben'));
    filters(session.portfolio,[['active',t('Actief','Active','Aktiv')],['pins',t('Favorieten','Favorites','Favoriten')],['all',t('Alle','All','Alle')]],'scope',()=>{session.numProjects=pageSize;drawProjects();});
    session.projectList=add(session.portfolio,'div','w16-rows');
    dialog.showModal();
    updatePane();render();
    if (!pane && !session.data.linked && !first) tabs.querySelector('[data-choice=projects]').click();
    void CWSPersonalPlanning.refresh();
  }
  function update(){
    const hide=!available();
    if(trigger.hidden!==hide)trigger.hidden=hide;
    if(hide || (session && !active())) { if(session)close(); return; }
    const st=CWS.getState();
    const first=!st.projects?.order?.length && !Object.keys(st.projects?.byId||{}).length && Permissions.can(null,'create_project');
    const text=first?t('Aan de slag','Get started','Erste Schritte'):label();
    if(caption.textContent!==text){
      caption.textContent=text;
      trigger.title=text;
      trigger.dataset.first=String(first);
    }
    if(session && [st.projects,st.ganttV2,st.planningAssignments,st.resources,st.settings].some((v,i)=>session.refs?.[i]!==v))render();
  }
  compact.addEventListener('change',updatePane);
  window.addEventListener('cws:favorites-changed',()=>{if(active())drawProjects();});
  window.addEventListener('cws:simple-tools-change',toolsChanged);
  document.addEventListener('cws:appchange',update);
  new MutationObserver(update).observe(document.body,{attributes:true,attributeFilter:['data-company-blocked','data-navigation-scope']});
  window.CWS.subscribe(update);
  window.CWSWorkspaceR16=Object.freeze({open,close,available,label});
})();
