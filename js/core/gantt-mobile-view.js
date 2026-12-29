/* The frame keeps ownership of project scope, the displayed schedule and print.
   The workspace exposes the relevant actions in its compact navigation. */
window.CWSGanttMobile = function ({t, project, permissions, filters, setFilters, showDetails, zoom, render, locale, addDays, parseDate, alignDate, visibleDates, reveal}) {
  const byId = id => document.getElementById(id);
  const viewer = () => !!parent.CWSMobileView?.state().viewer;
  const wrap = byId('boardWrap');
  const dialog = document.createElement('dialog');
  dialog.id = 'ganttViewSheet';
  dialog.setAttribute('aria-labelledby','ganttViewTitle');
  document.body.append(dialog);

  function add(host, tag, text, css) {
    const node = document.createElement(tag);
    if (text) node.textContent = text;
    if (css) node.className = css;
    host.append(node);
    return node;
  }
  function button(host,text,action,css) {
    const b = add(host,'button',text,css);
    b.type = 'button';
    b.onclick = action;
    return b;
  }
  function sheet(title) {
    dialog.replaceChildren();
    const head = add(dialog, 'div',null,'gantt-sheet-head');
    add(head,'h2',title).id = 'ganttViewTitle';
    const close = button(head,'×',()=>dialog.close());
    close.setAttribute('aria-label',t('Sluiten','Close','Schließen'));
    let start;
    head.onpointerdown = e => {
      if(e.target === close) return;
      start = e.clientY;
      head.setPointerCapture(e.pointerId);
    };
    head.onpointerup = e => {
      if(start !== undefined && e.clientY - start > 45) dialog.close();
      start = undefined;
    };
    head.onpointercancel = () => {start = undefined;};
    const body = add(dialog,'div',null,'gantt-view-content');
    dialog.showModal();
    return body;
  }
  dialog.onclick = e => { if(e.target === dialog) dialog.close(); };
  function details(id) {
    if(!viewer()) return;
    const task = showDetails(id);
    if (!task) return;
    markTask(id);
    const body = sheet(task.title);
    add(body, 'p', task.projectName, 'gantt-view-project');
    const list = add(body,'dl');
    for(const [label,value,wide] of task.fields) {
      const field = add(list,'div',null,wide?'wide':'');
      add(field,'dt',label);
      add(field,'dd',value || '—');
    }
    if(task.files)window.CWSTaskFiles.mount(body,task.files);
  }
  function clearFilters(){
    window.CWSPersonalPlanning.reset();
    setFilters('','','');
  }
  const clear = button(byId('mobileProjectSel').parentNode,'',clearFilters,'gantt-filter-reset');
  clear.hidden=true;
  function syncFilters(count) {
    const {dept,resource,query}=filters();
    clear.hidden = count===null || !viewer() || !(query||dept||resource||window.CWSPersonalPlanning.active());
    if (!clear.hidden) {
      clear.textContent=count+' ×';
      clear.setAttribute('aria-label',t('Filters wissen','Clear filters','Filter löschen')+' ('+count+')');
    }
  }
  function filterSheet() {
    const body = sheet(t('Filters','Filters','Filter'));
    if(parent.CWSMobileView.state().landscape)window.CWSPersonalPlanning.controls(body);
    const form = add(body,'form');
    function input(title, source) {
      const label = add(form,'label',title);
      if(!source) return add(label,'input');
      const select = source.cloneNode(true);
      select.removeAttribute('id');
      select.value = source.value;
      label.append(select);
      return select;
    }
    const query = input(t('Taak zoeken','Search tasks','Aufgaben suchen'));
    query.type = 'search';
    query.value = filters().query;
    const department = input(t('Afdeling','Department','Abteilung'),byId('deptSel'));
    const resource = input(t('Resource','Resource','Ressource'),byId('resourceSel'));
    if(parent.CWSCompany?.resourcesAllowed?.()===false)resource.parentElement.hidden=true;
    const footer = add(form,'footer');
    button(footer,t('Wissen','Clear','Zurücksetzen'),()=>{
      dialog.close();
      clearFilters();
    });
    add(footer,'button',t('Toepassen','Apply','Anwenden'),'primary').type='submit';
    form.onsubmit = e => {
      e.preventDefault();
      dialog.close();
      setFilters(department.value,resource.value,query.value.trim());
    };
  }
  function settings() {
    const body = sheet(t('Weergave','Display','Ansicht'));
    for (const id of ['depsBtn','criticalBtn','baselineBtn']) {
      const source = byId(id);
      const label = add(body,'label',source.textContent,'gantt-view-option');
      const check = add(label,'input');
      check.type = 'checkbox';
      check.checked = source.getAttribute('aria-pressed') === 'true';
      check.onchange = () => source.click();
    }
    for (const id of ['r02ExpandAll','r02CollapseAll','mobileGanttFit','mobileGanttNormal']) {
      const source = byId(id);
      button(body,source.textContent,()=>{dialog.close();openTimeline();source.click();});
    }
  }
  function legend() {
    const body = sheet(t('Legenda','Legend','Legende'));
    add(body,'p',document.querySelector('.r02-footer-legend').textContent);
    for(const item of document.querySelectorAll('#printLegend .legend-items .legend-item')) {
      const chip = item.querySelector('.legend-swatch');
      if(!chip) continue;
      const row = add(body,'div',null,'gantt-view-key');
      add(row,'i').style.background = chip.style.background;
      add(row,'span',item.textContent);
    }
  }
  // Keep the chart laid out underneath the agenda. Rotation reuses its
  // measured scale and scroll position instead of rebuilding a second chart.
  const agenda = byId('mobileAgenda');
  const head = byId('mobileProjectSel').parentNode;
  const root = document.documentElement;
  const dateLabel = new Intl.DateTimeFormat(locale,{weekday:'short',day:'numeric',month:'short',year:'numeric',timeZone:'UTC'});
  const shortDate = new Intl.DateTimeFormat(locale,{day:'numeric',month:'short',timeZone:'UTC'});
  const portraitPhone = () => viewer() && !parent.CWSMobileView.state().landscape && parent.innerWidth<768;
  let manualTimeline=false, viewKey, period='today', customDate, focusId, focusDate;
  let previousList=false, pendingFocus=false, restoreTop=0, oldStart;
  function localToday() {
    const now=new Date();
    return [now.getFullYear(),now.getMonth()+1,now.getDate()].map(n=>String(n).padStart(2,'0')).join('-');
  }
  function periodRange(){
    const today=localToday();
    if(period==='week'){
      const start=addDays(today,1-(parseDate(today).getUTCDay()||7));
      return {start,end:addDays(start,6)};
    }
    const start=period==='custom'?customDate:period==='tomorrow'?addDays(today,1):today;
    return {start,end:start};
  }
  function setPeriod(value,date){
    period=value;
    customDate=date;
    focusDate=periodRange().start;
    focusId=null;
    restoreTop=0;
    pendingFocus=true;
    render();
  }
  function openTimeline(){
    if(portraitPhone())manualTimeline=true;
    root.removeAttribute('data-mobile-agenda');
    wrap.inert=false;
  }
  const switchView=button(head,'Gantt',()=>{
    manualTimeline=!manualTimeline;
    render();
  },'agenda-switch');
  switchView.id='agendaSwitch';
  const fit=button(head,'',()=>{
    pendingFocus=false;
    openTimeline();
    byId('mobileGanttFit').click();
  },'agenda-fit');
  fit.id='agendaFit';
  fit.title=t('Hele project tonen','Fit entire project','Gesamtes Projekt anzeigen');
  fit.setAttribute('aria-label',fit.title);
  const icon=document.createElementNS('http://www.w3.org/2000/svg','svg');
  icon.setAttribute('viewBox','0 0 24 24');
  icon.setAttribute('aria-hidden','true');
  const outline=document.createElementNS(icon.namespaceURI,'path');
  outline.setAttribute('d','M3 5v14M21 5v14M9 8l-4 4 4 4m6-8 4 4-4 4M6 12h12');
  icon.append(outline);
  fit.append(icon);
  const periods=add(agenda,'div',null,'agenda-periods');
  periods.setAttribute('role','group');
  agenda.setAttribute('aria-label',t('Dagplanning','Daily schedule','Tagesplanung'));
  periods.setAttribute('aria-label',t('Periode','Period','Zeitraum'));
  for(const [key,label] of [
    ['today',t('Vandaag','Today','Heute')],['tomorrow',t('Morgen','Tomorrow','Morgen')],
    ['week',t('Deze week','This week','Diese Woche')]
  ])button(periods,label,()=>setPeriod(key)).dataset.period=key;
  const bar=add(agenda,'div',null,'agenda-day');
  const previousDay=button(bar,'‹',()=>moveDay(-1));
  previousDay.setAttribute('aria-label',t('Vorige dag','Previous day','Vorheriger Tag'));
  const dayLabel=add(bar,'strong');
  dayLabel.setAttribute('aria-live','polite');
  const nextDay=button(bar,'›',()=>moveDay(1));
  nextDay.setAttribute('aria-label',t('Volgende dag','Next day','Nächster Tag'));
  const list=add(agenda,'div',null,'agenda-list');
  list.addEventListener('scroll',()=>{if(!agenda.hidden)restoreTop=list.scrollTop;},{passive:true});
  function moveDay(step){
    const range=periodRange();
    chooseDay(addDays(step>0?range.end:range.start,step));
  }
  function chooseDay(date){
    const today=localToday();
    setPeriod(date===today?'today':date===addDays(today,1)?'tomorrow':'custom',date);
  }
  function markTask(id){
    focusId=id;
    if(!id){document.querySelectorAll('.agenda-current').forEach(n=>n.classList.remove('agenda-current'));return;}
    for(const node of document.querySelectorAll('#tableRows tr[data-id],#mobileAgenda [data-agenda-id],#lanes .lane[data-id]')){
      node.classList.toggle('agenda-current',!!id && (node.dataset.agendaId||node.dataset.id)===id);
    }
  }
  function card({row,sc},info,range){
    const id=String(row.id);
    const item=button(list,'',()=>{
      focusDate=sc.start<range.start?range.start:sc.start;
      pendingFocus=true;
      reveal(id);
      details(id);
    },'agenda-card');
    item.dataset.agendaId=id;
    const caption=add(item,'span',null,'agenda-caption');
    const dates=sc.start===sc.end?shortDate.format(parseDate(sc.start)):shortDate.formatRange(parseDate(sc.start),parseDate(sc.end));
    const {names,times}=info.resources(row,range);
    add(caption,'span',times&&period!=='week'?times:dates);
    const status=row.milestone?t('Mijlpaal','Milestone','Meilenstein'):info.status(row);
    if(status)add(caption,'span',status,'agenda-status');
    add(item,'strong',row.name||id);
    if(names)add(item,'span',names,'agenda-resources');
    if(!row.milestone){
      const progress=Math.max(0,Math.min(100,Number(row.progress)||0));
      const meter=add(item,'span',null,'agenda-completion');
      const track=add(meter,'span');
      add(track,'span').style.width=progress+'%';
      add(meter,'span',progress+'%');
    }
  }
  function drawCards(info){
    const range=periodRange();
    if(period==='custom'&&range.start===localToday())period='today';
    for(const b of periods.children)b.setAttribute('aria-pressed',String(b.dataset.period===period));
    dayLabel.textContent=period==='week'?shortDate.formatRange(parseDate(range.start),parseDate(range.end)):dateLabel.format(parseDate(range.start));
    const tasks=info.rows.filter(({row,sc})=>!['summary','phase'].includes(row.type)&&sc.start&&sc.end)
      .flatMap(item=>{
        const dates=window.CWSPersonalPlanning?.agendaDays(item.row);
        return dates ? dates.map(date=>({...item,sc:{...item.sc,start:date,end:date}})) : [item];
      })
      .sort((a,b)=>a.sc.start.localeCompare(b.sc.start));
    list.replaceChildren();
    const available=[];
    for(let d=range.start;d<=range.end;d=addDays(d,1))if(!info.nonWorking(d))available.push(d);
    for(const entry of tasks){
      const {start,end}=entry.sc;
      if(start>range.end||end<range.start)continue;
      if(start!==end&&!available.some(d=>start<=d&&end>=d))continue;
      card(entry,info,range);
    }
    if(!list.childElementCount){
      const empty=add(list,'div',null,'agenda-empty');
      add(empty,'strong',t('Geen taken in deze periode','No tasks in this period','Keine Aufgaben in diesem Zeitraum'));
      const nearby=tasks.find(({sc})=>sc.start>range.end)||tasks.at(-1);
      if(nearby){
        const date=nearby.sc.start;
        const label=date>range.end?t('Volgende taak','Next task','Nächste Aufgabe'):t('Laatste taak','Last task','Letzte Aufgabe');
        button(empty,label+' · '+dateLabel.format(parseDate(date)),()=>chooseDay(date));
      }else if(!clear.hidden)button(empty,t('Filters wissen','Clear filters','Filter löschen'),()=>clear.click());
    }
    list.scrollTop=restoreTop;
  }
  function updateAgenda(info){
    if(!info&&viewKey===null)return;
    const key=info&&JSON.stringify([info.pid,info.revision]);
    if(viewKey!==key){
      viewKey=key;
      focusId=focusDate=oldStart=null;
      pendingFocus=!!info&&portraitPhone()&&!manualTimeline;
      focusDate=pendingFocus?localToday():null;
      period='today';
      restoreTop=0;
      previousList=false;
      list.replaceChildren();
    }
    if(info?.searchTaskId){
      focusId=String(info.searchTaskId);
      manualTimeline=true;
    }
    const phone=!!info&&portraitPhone();
    const showList=phone&&!manualTimeline&&!document.body.classList.contains('fd-mode');
    fit.hidden=!info;
    switchView.hidden=!phone;
    switchView.textContent=showList?'Gantt':t('Daglijst','Agenda','Tagesliste');
    switchView.setAttribute('aria-label',showList?t('Gantt tonen','Show Gantt','Gantt anzeigen'):t('Daglijst tonen','Show agenda','Tagesliste anzeigen'));
    agenda.hidden=!showList;
    root.toggleAttribute('data-mobile-agenda',showList);
    wrap.inert=showList;
    const selected=info?.rows.find(({row})=>String(row.id)===focusId);
    if(!selected)focusId=null;
    if(showList){
      // A task opened from the landscape chart may lie outside today's work.
      // Bring its actual date back into view without touching the chart scale.
      if(!previousList&&oldStart){
        const anchor=visibleDates()?.start;
        const range=periodRange();
        if(selected?.sc.start&&(selected.sc.end<range.start||selected.sc.start>range.end)){
          period='custom';
          customDate=selected.sc.start;
        }else if(!selected&&anchor&&anchor!==oldStart){
          period='custom';
          customDate=anchor;
        }
      }
      drawCards(info);
      if(!previousList&&focusId){
        const active=[...list.children].find(n=>n.dataset.agendaId===focusId);
        active?.scrollIntoView({block:'nearest'});
      }
    }else if(info){
      if(previousList&&pendingFocus){
        alignDate(focusDate);
        pendingFocus=false;
      }
      if(previousList&&focusId){
        const row=[...byId('tableRows').rows].find(n=>n.dataset.id===focusId);
        if(row)wrap.scrollTop=Math.max(0,row.getBoundingClientRect().top-wrap.getBoundingClientRect().top+wrap.scrollTop-byId('ganttHead').offsetHeight-5);
      }
      oldStart=visibleDates()?.start;
    }
    markTask(focusId);
    previousList=showList;
  }
  function actions() {
    const {edit,print,share,live,shared} = permissions();
    const signature = JSON.stringify([project(),edit,print,share,live,shared]);
    if (signature === actions.last) return;
    actions.last = signature;
    dialog.close();
    const trigger = selector => () => {
      if(selector==='#mobileGanttToday'&&!agenda.hidden){setPeriod('today');return;}
      if(selector!=='#mobileGanttToday'&&selector!=='#liveBtn')openTimeline();
      document.querySelector(selector)?.click();
    };
    window.CWSMobileActions = {
      canEdit:()=>permissions().edit,
      today:trigger('#mobileGanttToday'),
      zoomIn:trigger('[data-mobile-step="1"]'), zoomOut:trigger('[data-mobile-step="-1"]'),
      day:trigger('[data-mobile-zoom="day"]'), week:trigger('[data-mobile-zoom="week"]'), month:trigger('[data-mobile-zoom="month"]'),
      filters:filterSheet, legend, settings,
      ...(live && {live:trigger('#liveBtn')}),
      ...(shared && {shared:()=>{if(permissions().shared)parent.CWS_ProjectAccess.open(project(),'shared');}}),
      ...(print && {print:()=>{if(permissions().print)byId('printBtn').click();}}),
      ...(share && {share:()=>{if(permissions().share)parent.CWS_ProjectAccess.open(project(),'invite');}})
    };
    parent.dispatchEvent(new CustomEvent('cws:mobile-actions'));
  }

  // Single-finger swipes stay native. Only a two-finger gesture inside the
  // timeline changes the number of visible days. Render once on release.
  let pinch;
  const hint = add(document.body,'output',null,'gantt-pinch-hint');
  hint.hidden = true;
  function distance([a,b]) {return Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY);}
  function cancelPinch() {pinch = null; hint.hidden = true;}
  wrap.addEventListener('touchstart', event => {
    cancelPinch();
    if(!viewer() || event.touches.length!==2) return;
    const span = distance(event.touches);
    if(span < 12) return;
    if(event.cancelable) event.preventDefault();
    const [a,b] = event.touches;
    pinch = {span, center:(a.clientX+b.clientX)/2};
  }, {passive:false});
  wrap.addEventListener('touchmove', event => {
    if(!pinch || event.touches.length!==2) return;
    if(event.cancelable) event.preventDefault();
    const span = distance(event.touches);
    if(span<8) return;
    pinch.ratio = pinch.span/span;
    hint.textContent = zoom(pinch.ratio,pinch.center,false)+' '+t('dgn','days','Tage');
    hint.hidden = false;
  }, {passive:false});
  wrap.addEventListener('touchend', () => {
    if(viewer() && pinch?.ratio) zoom(pinch.ratio,pinch.center,true);
    cancelPinch();
  });
  wrap.addEventListener('touchcancel',cancelPinch);
  let previous = viewer();
  window.addEventListener('cws:mobile-view', () => {
    const current = viewer();
    if(current === previous){if(current)render();return;}
    previous = current;
    cancelPinch();
    dialog.close();
    render();
  });
  return {details, actions, viewer, syncFilters, updateAgenda};
};
