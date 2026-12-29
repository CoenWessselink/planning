(()=>{
  const t=(nl,en,de)=>({en,de}[CWSL.get()]||nl);
  const el=(tag,label,parent,fn)=>{
    const node=document.createElement(tag);
    node.textContent=label;
    if(fn){node.className='btn';node.onclick=fn;}
    parent.append(node);return node;
  };
  const host=document.getElementById('helpButton');
  const menu=el('button','☆',host.parentElement,open);
  host.before(menu);
  menu.id='quickR03';menu.className='shell-icon-btn';
  menu.title=t('Favorieten en snelstart','Favorites and quick start','Favoriten und Schnellstart');
  menu.setAttribute('aria-label',menu.title);
  const dlg=el('dialog','',document.body);
  dlg.id='panelR03';
  dlg.style.cssText='width:min(440px,92vw);max-height:80vh;border:none;border-radius:12px;padding:20px;color:#183558;box-shadow:0 12px 50px #12284944';
  const frame=document.getElementById('appFrame');
  const company=()=>window.CWSCompany?.get()?.company;
  const key=()=>JSON.stringify(['r03',company()?.id,CWS.getCurrentUser()?.email||CWS.getCurrentUser()?.id]);
  function read(){
    try{const p=JSON.parse(localStorage.getItem(key()));if(Array.isArray(p?.recent)&&Array.isArray(p?.stars))return p;}catch{}
    return {recent:[],stars:[]};
  }
  function save(p){try{localStorage.setItem(key(),JSON.stringify(p));}catch{}}
  function remember(){
    const id=frame.contentWindow?.CWS_GanttFrameAPI?.getProjectId?.();
    if(!id||!CWS.getState()?.projects?.byId?.[id])return;
    const p=read();
    if(p.recent[0]!==id){p.recent=[id,...p.recent.filter(x=>x!==id)].slice(0,8);save(p);}
  }
  function go(id){
    dlg.close();
    const target={module:'gantt',projectId:id,openedAt:new Date().toISOString(),expiresAt:new Date(Date.now()+120000).toISOString()};
    CWS.setUi(ui=>{ui.selectedProjectId=id;ui.globalSearchTarget=target;});
    try{sessionStorage.setItem('cws.globalSearchTarget',JSON.stringify(target));}catch{}
    Router.loadApp('gantt');
  }
  const guide=[
    ['Kies een project of maak er een aan in Projecten.','Choose or create a project in Projects.','Projekt unter Projekte auswählen oder erstellen.'],
    ['Voeg in Gantt een taak toe met + Taak.','Use + Task in Gantt.','In Gantt + Aufgabe wählen.'],
    ['Versleep de balk om de datum te wijzigen.','Drag a bar to change dates.','Balken zum Verschieben ziehen.'],
    ['Controleer de bezetting in Capaciteit.','Check utilization in Capacity.','Auslastung in Kapazität prüfen.'],
    ['Gebruik Ctrl+K om een taak terug te vinden.','Use Ctrl+K to find a task.','Mit Strg+K Aufgaben suchen.']
  ];
  function open(){
    remember();dlg.replaceChildren();
    if(!dlg.open)dlg.showModal();
    el('button','×',dlg,()=>dlg.close()).style.float='right';
    el('h3',menu.title,dlg);
    el('button',t('Rondleiding','Quick tour','Einführung'),dlg,()=>step(0));
    function step(i){
      dlg.replaceChildren();el('strong',(i+1)+' / 5',dlg);
      const tip=i===3&&!window.CWSCompany?.moduleAllowed?.('capaciteit')
        ? t('Nodig een partner uit voor de geselecteerde taken.','Invite a partner to review selected tasks.','Laden Sie einen Partner zu ausgewählten Aufgaben ein.')
        : t(...guide[i]);
      el('p',tip,dlg);
      el('button',i===4?'OK':'→',dlg,()=>i===4?open():step(i+1));
      el('button','×',dlg,()=>dlg.close());
    }
    if(document.fullscreenEnabled)el('button',t('Volledig scherm','Full screen','Vollbild'),dlg,()=>{
      dlg.close();if(document.fullscreenElement)document.exitFullscreen();else document.documentElement.requestFullscreen();
    });
    const p=read(),projects=CWS.getState().projects.byId;
    const sample=projects['CWS-DEMO-P1'];
    if(sample?.isDemo){
      el('p','',dlg);
      el('button',t('Voorbeeld openen','Open sample','Beispiel öffnen'),dlg,()=>go(sample.id));
      if(CWS.projects?.canEdit())el('button',t('Voorbeeldproject verwijderen','Remove sample project','Beispielprojekt entfernen'),dlg,async()=>{
        const impact=CWS.projects.impact(sample.id);
        if(!impact)return;
        const notice=t('Ongebruikte voorbeeldgegevens worden gedeactiveerd.','Unused sample data will be deactivated.','Nicht verwendete Beispieldaten werden deaktiviert.');
        if(!await window.CWSDelete.ask({kind:'project',name:sample.name,message:CWS.projects.deletionDetails([{id:sample.id,impact}])+'\n'+notice}))return;
        const result=CWS.mutate("project_removed",{projectId:sample.id},draft=>{
          if(!CWS.projects.canEdit()||draft.projects.byId["CWS-DEMO-P1"]?.isDemo!==true)throw Error("Demo");
          CWS_ProjectLifecycleModel.remove(draft,"CWS-DEMO-P1",CWS.getCurrentUser().email);
          // Keep the original masters recoverable. Never deactivate shared resources.
          if(!CWS.hasPermission("admin_settings")||CWS.getCurrentUser()?.accessScope==="projects")return;
          const {settings,resources,departments,projectTrash,ui,meta,gantt,...rest}=draft;
          if(Object.keys(draft.projects.byId).length||draft.planningAssignments?.length)return;
          const {departments:depts=[],employees=[],...other}=settings.tables;
          const references=JSON.stringify([rest,other,Object.values(resources?.byId||{}).filter(r=>!r.isDemo),employees.filter(r=>!r.isDemo)]);
          const unused=r=>!r?.email&&r?.isDemo===true&&r.demoVersion===1&&/^CWS-DEMO-[EMVD][1-3]$/.test(r.id)&&!references.includes(r.id);
          for(const row of [...employees,...Object.values(resources?.byId||{})])if(unused(row))row.active=false;
          for(const row of depts)if(unused(row)&&!Object.values(resources?.byId||{}).some(r=>r.active!==false&&r.dept===row.id))row.active=false;
        });
        if(!result.ok)alert(result.errors?.join(' ')||'×');else open();
      });
    }
    const search=el('input','',dlg);search.className='input';search.style.cssText='width:100%;margin-top:14px';
    search.placeholder=t('Project zoeken','Find project','Projekt suchen');
    const list=el('div','',dlg);
    function draw(){
      list.replaceChildren();
      const q=search.value.toLowerCase();
      for(const id of new Set([...p.stars,...p.recent,...Object.keys(projects)])){
        const project=projects[id];if(!project)continue;
        const label=[project.nr,project.name].filter(Boolean).join(' · ');
        if(!label.toLowerCase().includes(q))continue;
        const row=el('div','',list);row.style.cssText='display:flex;gap:6px;margin-top:6px';
        const pinned=p.stars.includes(id);
        el('button',pinned?'★':'☆',row,()=>{p.stars=pinned?p.stars.filter(x=>x!==id):[id,...p.stars];save(p);draw();}).setAttribute('aria-pressed',String(pinned));
        el('button',label,row,()=>go(id)).style.whiteSpace='normal';
        if(!pinned&&p.recent.includes(id))el('small',t('Recent','Recent','Zuletzt'),row);
        if(list.childElementCount>=50)break;
      }
    }
    search.oninput=draw;draw();
  }
  function shortcut(e){
    if(e.defaultPrevented)return;
    if(e.key==='F1'){e.preventDefault();host.click();return;}
    if(e.currentTarget!==window)return;
    if(!(e.ctrlKey||e.metaKey)||e.altKey||e.target.closest?.('input,textarea,select,[contenteditable=true],dialog,[role=dialog]'))return;
    if(['z','y'].includes(e.key.toLowerCase())){
      e.preventDefault();document.getElementById(e.shiftKey||e.key.toLowerCase()==='y'?'globalRedo':'globalUndo').click();
    }
  }
  window.addEventListener('keydown',shortcut);
  frame.addEventListener('load',()=>{try{frame.contentWindow.addEventListener('keydown',shortcut);}catch{}});
  function update(){
    if(document.body.dataset.cwsReady!=='true')return;
    try{remember();}catch{}
    const c=company(),days=Math.ceil((Date.parse(c?.trial?.endsAt)-Date.now())/86400000);
    if(c?.trial?.status==='active'&&!c.accessUntil&&days>0){
      const link=document.getElementById('trialR03')||el('a','',menu.parentElement);
      link.id='trialR03';link.className='btn';if(link.nextElementSibling!==menu)menu.before(link);
      const admin=CWS.getCurrentUser()?.role==='admin';
      const label=days+t(' d proef',' d trial',' T. Test')+(admin?(innerWidth>1000?t(' · Abonneren',' · Subscribe',' · Abo'):' ↗'):'');
      if(link.textContent!==label)link.textContent=label;
      if(admin){link.href=CWSL.url('/betalen/?company='+encodeURIComponent(c.id));link.title=t('Abonnement kiezen','Choose subscription','Abo wählen');}
      else link.removeAttribute('href');
    }else document.getElementById('trialR03')?.remove();
  }
  setInterval(update,3000);update();
})();
