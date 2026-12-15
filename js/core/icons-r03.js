// Shared outline icons. CSS masks preserve translated text and accessible names.
(()=>{
  const paths={
    plus:'M5 12h14M12 5v14',
    task:'M3 5h16M3 12h8M3 19h12M18 9v8m-4-4h8',
    print:'M6 9V3h12v6M6 17H3V9h18v8h-3M6 14h12v7H6zM17 11h1',
    history:'M3 5v6h6M3 11a9 9 0 1 1 2 7M12 7v5l3 2',
    export:'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',
    calendar:'M4 5h16v16H4zM8 3v4m8-4v4M4 10h16M8 14h1m3 0h1m3 0h1M8 17h1m3 0h1',
    invite:'M12 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0M2 21v-2a6 5 0 0 1 12 0v2M16 5a4 4 0 0 1 0 7m1 3q5 0 5 6',
    settings:'M10 2h4l1 3 3 1 2-1 2 4-2 2v3l2 2-2 3-3-1-2 1-1 3h-4l-1-3-2-1-3 1-2-3 2-2v-3L2 9l2-4 2 1 3-1zM15.5 12a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0',
    save:'M3 3h14l4 4v14H3zM7 3v6h9V3M7 21v-8h10v8',
    edit:'M4 16 17 3l4 4L8 20l-5 1zM14 6l4 4',
    delete:'M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7',
    duplicate:'M8 8h13v13H8zM4 16H3V3h13v1',
    up:'M12 20V4m-7 7 7-7 7 7',down:'M12 4v16m-7-7 7 7 7-7',
    indent:'M3 5h18M3 19h18M3 12h9m-4-4 4 4-4 4m8-6h5m-5 4h5',
    outdent:'M3 5h18M3 19h18M3 12h9M7 8l-4 4 4 4m9-6h5m-5 4h5',
    search:'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0m-2 5 6 6',
    filter:'M3 4h18l-7 8v7l-4 2v-9z',
    star:'M12 2l3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1z'
  };
  const labels=[
    ['task',/^(taak|task|aufgabe|nieuwe taak|new task|neue aufgabe)$/],
    ['plus',/^(nieuw project|new project|neues projekt|fase|phase|toevoegen|add|hinzufügen|nieuwe regel|new row|neue zeile)$/],
    ['print',/^(afdrukken|print|drucken|afdrukvoorbeeld|print preview|druckvorschau)$/],
    ['history',/^(revisies?|revisions?|revisionen|geschiedenis|history|verlauf)$/],
    ['export',/^(exporteren|export|exportieren|downloaden|download|herunterladen|excel|pdf)$/],
    ['calendar',/^(kalender|calendar|vandaag|today|heute)$/],
    ['invite',/^(mensen uitnodigen|uitnodigen|invite people|invite|einladen|personen einladen|delen|share|teilen)$/],
    ['settings',/^(instellingen|settings|einstellungen|beheer|management|verwaltung)$/],
    ['save',/^(opslaan|save|speichern|wijzigingen opslaan|save changes|änderungen speichern)$/],
    ['edit',/^(bewerken|wijzigen|edit|bearbeiten)$/],
    ['delete',/^(verwijderen|delete|remove|löschen)$/],
    ['duplicate',/^(dupliceren|duplicate|duplizieren|kopiëren|copy|kopieren)$/],
    ['search',/^(zoeken|search|suchen)$/],
    ['filter',/^(filters?|filters wissen|clear filters|filter löschen)$/]
  ];
  const byId={addTaskBtn:'task',mobileAddTask:'task',addPhaseBtn:'plus',newProject:'plus',mobileNewProject:'plus',printBtn:'print',revisionsBtn:'history',exportBtn:'export',calendarBtn:'calendar',saveRevisionBtn:'save',globalSave:'save',npSave:'save',quickR03:'star'};
  const css=Object.entries(paths).map(([name,d])=>{
    const svg='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="'+d+'" stroke="black" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" fill="none"/></svg>';
    return '[data-cws-icon="'+name+'"]{--r03-mask:url("data:image/svg+xml,'+encodeURIComponent(svg)+'")}';
  }).join('')+`
    @media screen and (min-width:1051px){
      .dp-header .dp-toolbar,.dp-header .dp-lenses,.dp-header .dp-scales{gap:4px}
      .dp-header .dp-btn{padding-inline:6px;gap:3px}
      .dp-header .dp-btn[data-cws-icon]::before{margin:0}
    }
    @media screen {
      .dp-header [data-r03-save]{background:#176be8;color:white;border-color:#176be8}
      [data-cws-icon]::before{content:"";display:inline-block;width:16px;height:16px;flex:0 0 16px;vertical-align:-3px;background:currentColor;mask:var(--r03-mask) center/contain no-repeat;margin-inline-end:4px;pointer-events:none}
      [data-cws-icon][data-compact]{font-size:0!important}
      [data-cws-icon][data-compact]::before{margin:0;width:14px;height:14px;flex-basis:14px}
      button:is(#newProject,#mobileNewProject,#addTaskBtn,#mobileAddTask,#addPhaseBtn):not(:disabled){background:#176be8!important;border-color:#176be8!important;color:white!important}
      button:is(#newProject,#mobileNewProject,#addTaskBtn,#mobileAddTask,#addPhaseBtn):not(:disabled):hover{background:#1255ae!important}
      [data-cws-icon]:focus-visible{outline:2px solid #2280de;outline-offset:2px}
    }
    @media screen and (pointer:coarse),screen and (max-width:760px){
      .dp-subnav{overflow-x:auto}
      button[data-cws-primary],button[data-cws-icon]:not([data-compact]){min-height:44px}
      button[data-cws-icon][data-compact]:not(.iconbtn){min-width:36px;min-height:36px}
    }`;
  const selector='button,a.btn,[role=button],summary.btn,iframe';
  const installed=new WeakSet();
  function install(doc){
    if(!doc?.body||installed.has(doc))return;
    installed.add(doc);
    const style=doc.createElement('style');style.textContent=css;doc.head.append(style);
    function apply(b){
      if(b.tagName==='IFRAME'){
        const load=()=>{try{install(b.contentDocument);}catch{}};
        b.addEventListener('load',load);load();return;
      }
      if(b.querySelector('svg,img')||b.matches('[data-cws-icon],.bar,.dp-axis-cell,.cap-cell-value'))return;
      const text=b.textContent.trim(),name=b.getAttribute('aria-label')||b.title||text;
      if(!name||name.length>100)return;
      const compact=b.matches('.iconbtn,[aria-label]')&&!/[a-zÀ-ž]{2}/i.test(text);
      const action=b.dataset.action||b.dataset.act;
      const icon=(Object.hasOwn(byId,b.id)?byId[b.id]:null)||(compact&&Object.hasOwn(paths,action)?action:labels.find(([,re])=>re.test((text||name).replace(/^[+＋]\s*/,'').trim().toLowerCase()))?.[0]);
      if(!icon)return;
      if(!b.title)b.title=name;
      if(compact||b.id==='quickR03')b.dataset.compact='';
      if(/^\+/.test(text)&&icon==='plus'){b.dataset.cwsPrimary='';return;}
      if(/^\+/.test(text)&&icon==='task'&&b.childNodes.length===1){
        const plus=doc.createElement('span');plus.hidden=true;plus.textContent='+';
        b.replaceChildren(plus,doc.createTextNode(text.slice(1)));
      }
      b.dataset.cwsIcon=icon;
    }
    function scan(n){if(n.nodeType!==1)return;if(n.matches(selector))apply(n);n.querySelectorAll(selector).forEach(apply);}
    scan(doc.body);
    new MutationObserver(changes=>{for(const m of changes)for(const n of m.addedNodes)scan(n);}).observe(doc.documentElement,{childList:true,subtree:true});
  }
  install(document);
})();