// The shell owns the viewport. Each module supplies the actions it supports,
// including its own permission check. View preferences never enter company data.
(() => {
  'use strict';
  const frame = document.getElementById('appFrame');
  if (!frame) return;
  const root = document.documentElement;
  const modules = new Set(['gantt','capaciteit','projecten','instellingen','capaciteit-dagplanning',
    'afdelingsplanning','afdelingsplanning-dag','afdelingsplanning-week','afdelingsplanning-maand']);
  const guest = () => window.CWSCompany?.planningOnly?.() || window.CWS?.getCurrentUser?.()?.accessScope === 'projects';
  const actions = () => frame.contentWindow?.CWSMobileActions || {};
  function authorized() {
    return !guest() && !window.CWS?.getCurrentUser?.()?.supportReadOnly && actions().canEdit?.() === true;
  }
  let edit = false, previous = '', currentDocument, full = false, timer;
  function state() {
    const landscape = innerWidth > innerHeight;
    const touch = navigator.maxTouchPoints > 0 || matchMedia('(pointer:coarse)').matches;
    const phone = innerWidth < 768 || (landscape && innerHeight <= 540 && innerWidth <= 1000 && touch);
    const tablet = touch && !landscape && innerWidth <= 1024;
    const active = modules.has(frame.dataset.activeApp) && (phone || tablet);
    return {active, viewer:active && !edit, landscape};
  }
  // A tap on the trial guide is an explicit request to create a project.
  // Keep the normal permission and modal checks when leaving the viewer.
  function requestProjectEdit() {
    if (frame.dataset.activeApp !== 'projecten' || frame.dataset.loadedApp !== 'projecten' ||
        document.body.dataset.companyBlocked === 'true' || window.CWSCompany?.get?.()?.supportSession ||
        !authorized()) return false;
    if (state().viewer) switchMode();
    return !state().viewer;
  }
  window.CWSMobileView = Object.freeze({state,requestProjectEdit});
  function mark(html, s) {
    if (s.active) html.dataset.mobileMode = s.viewer ? 'view' : 'edit';
    else delete html.dataset.mobileMode;
    html.toggleAttribute('data-mobile-landscape',s.active && s.landscape);
  }
  let lastBoardLandscape = false;
  function sync(force = false) {
    const doc = frame.contentDocument;
    // On the phone board, return to its reader after turning back upright.
    // Keep an open editor and its draft intact, including when a keyboard resizes the viewport.
    const board = frame.dataset.activeApp === 'capaciteit-dagplanning';
    const portrait = innerWidth < innerHeight;
    if (edit && board && lastBoardLandscape && portrait && innerWidth < 768 &&
        !doc?.querySelector('dialog[open], .cws-modal-overlay, #modalBack.show, .modal-backdrop.show') &&
        !doc?.activeElement?.matches('input,textarea,select,[contenteditable=true]')) edit = false;
    lastBoardLandscape = board && innerWidth > innerHeight && innerHeight <= 540;
    const s = state();
    const key = [s.active,s.viewer,s.landscape,frame.dataset.activeApp].join('/');
    if (!force && previous === key && currentDocument === doc) return;
    if (!s.active) {
      edit = false;
      if (full) leaveFull();
    }
    previous = key;
    mark(root,s);
    if (doc?.body && new URL(doc.URL).pathname.startsWith('/layers/') && new URL(doc.URL).searchParams.get('app') === frame.dataset.activeApp) {
      mark(doc.documentElement,s);
      if (doc !== currentDocument) {
        doc.addEventListener('keydown',guard,true);
        doc.addEventListener('pointerdown',collapseDock,true);
        doc.addEventListener('scroll',collapseDock,true);
      }
      currentDocument = doc;
      frame.contentWindow.dispatchEvent(new CustomEvent('cws:mobile-view',{detail:s}));
    }
    if (!s.active) sheet.close();
    if (!s.landscape && !full) collapseDock();
    render();
  }
  function guard(event) {
    if (event.key === 'Escape' && full && !sheet.open && !event.target.ownerDocument?.querySelector('dialog[open]')) {
      leaveFull();
      return;
    }
    if (!state().viewer || event.target.closest?.('input,textarea,select,[contenteditable=true]')) return;
    if (['Delete','Backspace'].includes(event.key) || ((event.ctrlKey || event.metaKey) && /^[zysxv]$/i.test(event.key))) {
      event.preventDefault();
      event.stopImmediatePropagation();
    }
  }
  function switchMode() {
    if (!edit && !authorized()) return;
    const modal = frame.contentDocument?.querySelectorAll('dialog[open],.cws-modal-overlay,.modal-backdrop,#modalBack,#taskBackdrop');
    if ([...(modal || [])].some(node => node.getClientRects().length && getComputedStyle(node).visibility !== 'hidden')) {
      window.UI?.toast(t('finish'));
      return;
    }
    if (edit) {
      if (window.CWSFormDrafts?.canLeave() === false ||
          frame.contentWindow.CWS_ModuleBeforeLeave?.({app:frame.dataset.activeApp}) === false) return;
    }
    edit = !edit;
    sync();
  }
  const sheet = document.createElement('dialog');
  sheet.id = 'mobileSheet';
  document.body.append(sheet);
  const words = {
    finish:['Sluit eerst het openstaande venster.','Close the open dialog first.','Bitte zuerst den offenen Dialog schließen.'],
    shared:['Gedeelde projecten','Shared projects','Geteilte Projekte'],
    live:['Terug naar actuele planning','Back to live schedule','Zurück zur aktuellen Planung'],
    today:['Vandaag','Today','Heute'], search:['Zoeken','Search','Suche'], zoom:['Zoom','Zoom','Zoom'],
    zoomIn:['Inzoomen','Zoom in','Vergrößern'], zoomOut:['Uitzoomen','Zoom out','Verkleinern'],
    full:['Volledig scherm','Full screen','Vollbild'], exit:['Terug','Exit','Zurück'], more:['Meer','More','Mehr'],
    close:['Sluiten','Close','Schließen'], nav:['Navigatie','Navigation','Navigation'],
    edit:['Bewerken','Edit','Bearbeiten'], view:['Weergave','View','Ansicht'],
    editMode:['Bewerken inschakelen','Enable editing','Bearbeitung aktivieren'],
    viewMode:['Terug naar weergave','Back to view','Zurück zur Ansicht'],
    filters:['Filters','Filters','Filter'], legend:['Legenda','Legend','Legende'], settings:['Weergave-instellingen','Display options','Anzeigeoptionen'],
    day:['Dag','Day','Tag'], week:['Week','Week','Woche'], month:['Maand','Month','Monat'],
    print:['Afdrukken / PDF','Print / PDF','Drucken / PDF'], share:['Delen','Share','Teilen'],
    save:['Opslaan','Save','Speichern'], undo:['Ongedaan maken','Undo','Rückgängig'], redo:['Opnieuw','Redo','Wiederholen'],
    options:['Bediening tonen','Show controls','Bedienung einblenden'], apps:['Alle apps','All apps','Alle Apps'],
    logout:['Uitloggen','Sign out','Abmelden'], language:['Taal','Language','Sprache'], account:['Account','Account','Konto'],
    help:['Help','Help','Hilfe'], alerts:['Meldingen','Notifications','Mitteilungen'], department:['Afdeling','Department','Abteilung'],
    export:['Exporteren','Export','Exportieren'], import:['Importeren','Import','Importieren'], status:['Opslagstatus','Save status','Speicherstatus']
  };
  const t = id => words[id][({en:1,de:2})[window.CWSLocale.get()] || 0];
  const paths = {
    today:'M4 5h16v16H4z M8 3v4m8-4v4M4 10h16M9 15h6',
    search:'M18 10a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0M16 16l5 5',
    zoom:'M18 10a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0M16 16l5 5M7 10h7m-3.5-3.5v7',
    zoomIn:'M5 12h14M12 5v14', zoomOut:'M5 12h14',
    full:'M4 9V4h5m6 0h5v5M4 15v5h5m6 0h5v-5',exit:'M9 4v5H4m11-5v5h5M9 20v-5H4m11 5v-5h5',
    more:'M4 12h.2M12 12h.2M20 12h.2', close:'M6 6l12 12M6 18 18 6',
    nav:'M7 10l5 5 5-5', view:'M2 12Q12 -3 22 12Q12 27 2 12ZM15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
    edit:'M4 16 17 3l4 4L8 20l-5 1zM14 6l4 4',options:'M5 15l7-7 7 7'
  };
  function element(tag,parent,text) {
    const node = document.createElement(tag);
    if (text) node.textContent = text;
    parent.append(node);
    return node;
  }
  function button(parent,id,label,callback,icon) {
    const b = element('button',parent);
    b.type = 'button';
    b.dataset.mobileAction = id;
    b.setAttribute('aria-label',label);
    if (icon) {
      const svg = document.createElementNS('http://www.w3.org/2000/svg','svg');
      svg.setAttribute('viewBox','0 0 24 24');
      svg.setAttribute('aria-hidden','true');
      const path = document.createElementNS(svg.namespaceURI,'path');
      path.setAttribute('d',paths[icon]);
      svg.append(path);
      b.append(svg);
    }
    element('span',b,label);
    b.onclick = () => {
      if (sheet.open) sheet.close();
      callback();
    };
    return b;
  }
  const top = document.createElement('div');
  top.id = 'mobileTop';
  document.body.prepend(top);
  const dock = element('div',document.body);
  dock.id = 'mobileDock';
  dock.setAttribute('role','toolbar');
  dock.setAttribute('aria-label',t('view'));
  const grip = button(document.body,'options',t('options'),openDock,'options');
  grip.id = 'mobileGrip';
  grip.setAttribute('aria-controls',dock.id);
  sheet.setAttribute('aria-labelledby','mobileSheetTitle');
  sheet.addEventListener('click',e => {
    if (e.target !== sheet) return;
    const rect = sheet.getBoundingClientRect();
    if (e.clientX < rect.left || e.clientX > rect.right || e.clientY < rect.top || e.clientY > rect.bottom) sheet.close();
  });
  function begin(title) {
    delete sheet.dataset.more;
    sheet.replaceChildren();
    const row = element('div',sheet);
    element('h2',row,title).id = 'mobileSheetTitle';
    button(row,'close',t('close'),()=>{},'close');
    return element('section',sheet);
  }
  const $ = id => document.getElementById(id);
  function addWorkspace(section) {
    const overview = window.CWSWorkspaceR16;
    if (!guest() && overview?.available()) button(section,'overview',overview.label(),()=>overview.open());
  }
  function openNav() {
    const section = begin(t('nav'));
    if (!guest()) {
      addWorkspace(section);
      for (const app of document.querySelectorAll('.r02-topnav [data-top-app]')) {
        const id = app.dataset.topApp;
        if (app.hidden || !CWSCompany.moduleAllowed(id) || !Permissions.can(null,'switch_app',{appId:id})) continue;
        const b = button(section,id,app.textContent.trim(),()=>{ if (id !== frame.dataset.activeApp) app.click(); });
        b.dataset.destination = id;
        if (id === frame.dataset.activeApp) b.setAttribute('aria-current','page');
      }
      button(section,'apps',t('apps'),()=>$('openApps').click());
      const trial = $('trialR03');
      if (trial?.href) {
        const link = element('a',section,trial.textContent);
        link.href=trial.href;
        link.dataset.mobileAction='trial';
      }
      const account = document.querySelector('[data-account-menu]');
      if (account) button(section,'account',t('account'),()=>account.click());
      const company = document.querySelector('.headerbar .company-switch');
      if (company && !company.hidden) button(section,'company',company.textContent,()=>company.click());
      for (const [action,id] of [['department','deptToggle'],['alerts','notificationsButton'],['help','helpButton']]) {
        if ($(id) && !$(id).hidden) button(section,action,t(action),()=>$(id).click());
      }
    }
    const label = element('label',section,t('language'));
    const select = element('select',label);
    for (const lang of ['nl','en','de']) element('option',select,lang.toUpperCase()).value=lang;
    select.value = CWSLocale.get();
    select.onchange = () => { sheet.close(); CWS_Shell.changeLanguage(select.value); };
    if (!$('logoutButton').hidden) button(section,'logout',t('logout'),()=>$('logoutButton').click());
    sheet.showModal();
  }
  function addActions(section,names) {
    for (const name of names) {
      if (typeof actions()[name] === 'function')
        button(section,name,t(name),()=>actions()[name]?.(),paths[name] && name);
    }
  }
  function openZoom() {
    const section = begin(t('zoom'));
    addActions(section,['zoomOut','zoomIn']);
    sheet.showModal();
  }
  function openMore() {
    const section = begin(t('more'));
    sheet.dataset.more='true';
    if (edit || authorized()) button(section,'mode',t(edit?'viewMode':'editMode'),switchMode,edit?'view':'edit');
    addWorkspace(section);
    button(section,'nav',t('nav'),openNav);
    addActions(section,['live','shared','day','week','month','filters','settings','legend','print','share']);
    if (window.CWSProjectQR?.canShow()) button(section,'qr',window.CWSProjectQR.label(),()=>window.CWSProjectQR.open());
    if (window.CWSOffline?.canShow()) button(section,'offline',window.CWSOffline.label(),()=>window.CWSOffline.open());
    if (edit) {
      const quick = $('quickR03');
      if (quick && !quick.hidden) button(section,'quick',quick.title,()=>quick.click());
      for (const [key,id] of [['save','globalSave'],['undo','globalUndo'],['redo','globalRedo'],['import','workspaceImport']]) {
        if (!$(id).hidden) button(section,key,t(key),()=>$(id).click()).disabled=$(id).disabled;
      }
    }
    if (!guest() && $('workspaceExport') && !$('workspaceExport').hidden) button(section,'export',t('export'),()=>$('workspaceExport').click());
    if (!guest()) button(section,'status',$('storagePill').textContent || t('status'),()=>$('storagePill').click());
    if (!sheet.open) sheet.showModal();
  }
  function collapseDock() {
    clearTimeout(timer);
    root.removeAttribute('data-dock-open');
  }
  function openDock() {
    clearTimeout(timer);
    root.setAttribute('data-dock-open','');
    if (grip.matches(':focus-visible')) dock.querySelector('button')?.focus();
    timer = setTimeout(()=>{ if (!dock.matches(':focus-within')) collapseDock(); },4500);
  }
  function leaveFull() {
    full=false;
    root.removeAttribute('data-mobile-full');
    if (document.fullscreenElement === root) document.exitFullscreen().catch(()=>{});
    render();
  }
  function toggleFull() {
    if (full) return leaveFull();
    full=true;
    root.setAttribute('data-mobile-full','');
    // Keep parent controls and confirmation dialogs reachable even in native fullscreen.
    root.requestFullscreen?.().catch(()=>{});
    collapseDock();
    render();
  }
  document.addEventListener('fullscreenchange',()=>{ if (full && !document.fullscreenElement) leaveFull(); });
  function render() {
    if (!state().active) return;
    // The Gantt frame can finish loading while the More menu is already open.
    // Re-evaluate the menu through its normal permission checks.
    if (sheet.open && sheet.dataset.more &&
        !!sheet.querySelector('[data-mobile-action="mode"]') !== (edit || authorized())) openMore();
    const signature = [frame.dataset.activeApp, $('moduleTitle').textContent, edit, full, guest(),
      !!actions().today, !!actions().zoomIn, !!actions().zoomOut,
      $('storagePill').dataset.state === 'attention' && $('storagePill').textContent].join('/');
    if (signature === render.last) return;
    render.last = signature;
    top.replaceChildren();
    const logo = element('img',top);
    logo.src = document.querySelector('.cws-brand-mark')?.src || '/assets/website/cws-logo.svg';
    logo.alt='CWS';
    button(top,'navigation',$('moduleTitle').textContent,openNav,'nav');
    const storage = $('storagePill');
    if (!guest() && storage.dataset.state === 'attention')
      button(top,'warning',storage.textContent,()=>storage.click());
    button(top,'currentMode',t(edit?'edit':'view'),openMore,edit?'edit':'view');
    dock.replaceChildren();
    addActions(dock,['today']);
    if (!guest()) button(dock,'search',t('search'),()=>CWS_GlobalSearch.open(),'search');
    if (actions().zoomIn && actions().zoomOut) button(dock,'zoom',t('zoom'),openZoom,'zoom');
    const expand = button(dock,'full',t(full?'exit':'full'),toggleFull,full?'exit':'full');
    if (!full) expand.lastChild.textContent = ({en:'Full screen',de:'Vollbild'})[CWSLocale.get()] || 'Volledig';
    button(dock,'more',t('more'),openMore,'more');
  }
  let warning = '';
  new MutationObserver(() => {
    const status = $('storagePill');
    const next = status.dataset.state === 'attention' ? status.textContent : '';
    if (warning !== next && state().active) render();
    warning = next;
  }).observe($('storagePill'),{attributes:true,attributeFilter:['data-state']});
  document.addEventListener('keydown',guard,true);
  document.addEventListener('cws:appchange',() => {
    edit = false;
    sheet.close();
    collapseDock();
    sync();
  });
  frame.addEventListener('load',() => sync(true));
  window.addEventListener('resize',() => sync(),{passive:true});
  window.addEventListener('cws:mobile-actions',() => {
    if (edit && !authorized()) { edit=false; sync(); }
    else render();
  });
  sync();
})();
