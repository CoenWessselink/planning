/* The frame keeps ownership of project scope, the displayed schedule and print.
   The workspace exposes the relevant actions in its compact navigation. */
window.CWSGanttMobile = function ({t, project, permissions, filters, setFilters, showDetails, zoom, render}) {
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
    const body = sheet(task.title);
    add(body, 'p', task.projectName, 'gantt-view-project');
    const list = add(body,'dl');
    for(const [label,value,wide] of task.fields) {
      const field = add(list,'div',null,wide?'wide':'');
      add(field,'dt',label);
      add(field,'dd',value || '—');
    }
  }
  const clear = button(byId('mobileProjectSel').parentNode,'',()=>setFilters('','',''),'gantt-filter-reset');
  clear.hidden=true;
  function syncFilters(count) {
    const {dept,resource,query}=filters();
    clear.hidden = count===null || !viewer() || !(query||dept||resource);
    if (!clear.hidden) {
      clear.textContent=count+' ×';
      clear.setAttribute('aria-label',t('Filters wissen','Clear filters','Filter löschen')+' ('+count+')');
    }
  }
  function filterSheet() {
    const body = sheet(t('Filters','Filters','Filter'));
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
    const footer = add(form,'footer');
    button(footer,t('Wissen','Clear','Zurücksetzen'),()=>{
      dialog.close();
      setFilters('','','');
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
      button(body,source.textContent,()=>{dialog.close();source.click();});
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
  function actions() {
    const {edit,print,share,live,shared} = permissions();
    const signature = JSON.stringify([project(),edit,print,share,live,shared]);
    if (signature === actions.last) return;
    actions.last = signature;
    dialog.close();
    const trigger = selector => () => document.querySelector(selector)?.click();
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
    if(current === previous) return;
    previous = current;
    cancelPinch();
    dialog.close();
    render();
  });
  return {details, actions, viewer, syncFilters};
};
