/* Export one authorised live project. Never serialise a state snapshot into a download. */
(() => {
  'use strict';
  const W=window,btn=document.getElementById('workspaceExport');
  const lang=()=>W.CWSLocale?.get?.()||'nl';
  const t=(nl,en,de)=>({en,de})[lang()]||nl;
  const text=v=>String(v??'').trim();
  const number=v=>v!=null&&v!==''&&Number.isFinite(Number(v))?Number(v):null;
  const live=r=>r&&!r.deleted&&!r.deletedAt&&!r.isDeleted&&!r.archived&&!r.scopeContext;
  const phase=r=>r.type==='summary'||r.type==='phase';
  const unavailable=()=>t('Kies een toegankelijke planning met taken.','Choose an accessible schedule with tasks.','Einen verfügbaren Terminplan mit Vorgängen auswählen.');
  const stale=()=>t('De planning of toegang is veranderd. Maak het bestand opnieuw.','The schedule or access has changed. Create the file again.','Plan oder Zugriff geändert. Datei erneut erstellen.');
  const groups=()=>[
    [t('Werkbladen','Spreadsheets','Tabellen'),[['xlsx','Excel · XLSX'],['xls','Excel · XLS'],['xlsb','Excel · XLSB'],['xlsm','Excel · XLSM'],['xltx','Excel · XLTX'],['xltm','Excel · XLTM'],['xml','Excel XML 2003'],['ods','OpenDocument · ODS'],['fods','OpenDocument · FODS']]],
    [t('Planningsprogramma’s','Scheduling software','Planungssoftware'),[['mpp','Microsoft Project · MPP'],['mspdi','Microsoft Project · XML'],['asta','Asta Powerproject · Project XML'],['xer','Primavera P6 · XER'],['pmxml','Primavera P6 · PMXML'],['p6xml','Primavera P6 · XML'],['gan','GanttProject · GAN']]],
    [t('Document en afbeelding','Document and image','Dokument und Bild'),[['pdf','PDF · Gantt'],['png','PNG'],['jpg','JPG'],['jpeg','JPEG'],['webp','WebP']]],
    [t('Tabellen en lijsten','Tables and lists','Tabellen und Listen'),['csv','tsv','psv','txt','json','jsonl','ndjson'].map(x=>[x,x.toUpperCase()])]
  ];
  function context(){
    const c=W.CWSCompany?.get?.(),u=W.CWS?.getCurrentUser?.();
    if(!c?.companyId||!u||!W.CWS.isStateReady?.()||c.supportSession||u.supportReadOnly||c.company?.supportReadOnly||
       c.company?.accessScope==='projects'||u.accessScope==='projects'||W.CWSCompany.planningOnly?.()||
       u.active===false||u.active===0||document.body.dataset.companyBlocked==='true'||!W.CWSCompany.moduleAllowed?.('gantt')||
       !W.CWS.hasPermission?.('print_export')||!W.CWS.hasPermission?.('view_planning'))return '';
    if(!c.email||text(c.email).toLowerCase()!==text(u.email).toLowerCase())return '';
    return JSON.stringify([c.companyId,c.email,u.role]);
  }
  function projectState(pid){
    if(!context()||!W.CWS.hasPermission('print_export',{projectId:pid})||!W.CWS.hasPermission('view_planning',{projectId:pid}))return null;
    const state=W.CWS.getState(),p=state.projects?.byId?.[pid],m=state.ganttV2?.byProject?.[pid];
    if(!live(p)||!m||m._previewOnly||m._revision||!Array.isArray(m.rows)||!m.rows.some(r=>live(r)&&!phase(r)))return null;
    return {state,p,m};
  }
  function snapshot(pid,notes){
    const src=projectState(pid);
    if(!src)throw Error(unavailable());
    const {state,p,m}=src,rows=m.rows.filter(live);
    if(rows.length>4999)throw Error(t('Kies een project met maximaal 4.999 regels.','Choose a project with up to 4,999 rows.','Projekt mit maximal 4.999 Zeilen auswählen.'));
    const ids=new Map(rows.map((r,i)=>[text(r.id),String(i+1)]));
    if(ids.has('')||ids.size!==rows.length)throw Error(t('Controleer de taaknummers.','Check task IDs.','Vorgangsnummern prüfen.'));
    const warnings=[],phases=new Map(rows.filter(phase).map(r=>[text(r.id),text(r.name)])),stack=[];
    const totals=W.CWS.gantt?.taskHoursTotals?.(state,{projectId:pid,model:m})||{};
    const work=W.CWS.calendar?.workweek?.(state)||state.settings?.calendar?.workweek||{};
    const workweek=Array.from({length:7},(_,i)=>work[i+1]??(i<5));
    const date=v=>W.CWS_GanttR02.isoDate(v)||'';
    const tasks=rows.map(r=>{
      const id=ids.get(text(r.id)),summary=phase(r),sc=m.sched?.[r.id]||{};
      const level=Math.min(100,Math.max(0,Number(r.level)||0));
      stack.length=Math.min(stack.length,Math.floor(level));
      let parent=text(r.parentId||r.parent);
      if(!parent&&level>0)parent=stack.at(-1)||'';
      if(summary)stack.push(text(r.id));
      const start=summary?'':date(sc.start||r.start||r.startDate),end=summary?'':date(sc.end||r.end||r.endDate)||(r.milestone?start:'');
      if(!text(r.name||r.title)||start&&end&&end<start)throw Error(t('Controleer naam en datums van regel ','Check the name and dates on row ','Name und Daten prüfen in Zeile ')+id);
      const links=summary?[]:W.CWS_GanttR02.parse(r.predecessor).map(l=>{
        const linked=ids.get(text(l.id));
        if(!linked||linked===id)throw Error(t('Controleer de voorganger van ','Check the predecessor of ','Vorgänger prüfen für ')+text(r.name));
        return {id:linked,type:l.type,lag:l.lag};
      });
      const manual=number(r.manualHours??r.hours),calculated=number(totals[r.id]);
      let hours=manual;
      if(r.hoursMode!=='manual'&&calculated!=null&&(calculated!==0||manual===0))hours=calculated;
      if(Object.keys(r.dailyHoursOverrides||{}).length&&calculated!=null)hours=calculated;
      const progress=number(r.progress??r.percentComplete);
      return {id,sourceId:text(r.importSource?.taskId||r.id),name:text(r.name||r.title),type:summary?'phase':'task',
        phase:phases.get(parent)||'',parentId:phases.has(parent)?ids.get(parent):'',start,end,milestone:!!r.milestone,
        hours:summary?null:hours,duration:summary?null:r.milestone?0:number(sc.workdays??r.duration),progress:summary?null:progress,
        status:text(r.status),notes:notes?text(r.notes??r.note):'',department:text(r.department||r.dept),links};
    });
    const dates=tasks.flatMap(r=>[r.start,r.end]).filter(Boolean).sort();
    const project={id:text(pid),name:text(p.name||p.nr),nr:text(p.nr),start:date(p.start)||dates[0]||'',end:date(p.end)||dates.at(-1)||''};
    return {lang:lang(),project,tasks,workweek,warnings};
  }
  const modules={office:'CWSExportOffice',projects:'CWSExportProjects',visual:'CWSExportVisual'};
  const loading=new Map();
  async function generate(format,data){
    const group=groups().findIndex(([,values])=>values.some(([key])=>key===format));
    if(group<0)throw Error(unavailable());
    const key=group===1?'projects':group===2?'visual':'office',name=modules[key];
    if(!W[name]){
      if(!loading.has(key))loading.set(key,new Promise((resolve,reject)=>{
        const script=document.createElement('script');
        script.src='/js/core/planning-export-'+key+'.js?v=20261229-mpp1';
        script.onload=()=>W[name]?resolve():reject();
        script.onerror=()=>{script.remove();reject();};
        document.head.append(script);
      }));
      try{await loading.get(key);}catch{loading.delete(key);throw Error(t('De export kon niet laden. Probeer het opnieuw.','Could not load export. Please retry.','Export konnte nicht geladen werden. Erneut versuchen.'));}
    }
    const kind=({asta:'mspdi',p6xml:'pmxml',jpg:'jpeg'})[format]||format;
    const result=await W[name].write(kind,data);
    if(!(result instanceof Blob)||!result.size)throw Error(unavailable());
    if(result.size>10485760)data.warnings.push(t('Dit bestand is groter dan 10 MB. Voor herimport kan opsplitsen nodig zijn.','This file exceeds 10 MB. You may need to split it to reimport.','Die Datei ist größer als 10 MB. Für einen erneuten Import ist ggf. eine Aufteilung nötig.'));
    return result;
  }
  function add(host,tag,value,cls){
    const el=document.createElement(tag);if(cls)el.className=cls;
    if(value!=null)el.textContent=value;host.append(el);return el;
  }
  // Scope reimport hints to the exact file and the authorised tab. No IDs are
  // written to the MPP or browser storage, even if the source was a CSV.
  const recent=new Map();
  async function fingerprint(blob){
    if(!W.crypto?.subtle)return '';
    const bytes=await blob.arrayBuffer();
    return Array.from(new Uint8Array(await W.crypto.subtle.digest('SHA-256',bytes))).join('.');
  }
  async function restoreMpp(book,file){
    if(!recent.size)return book;
    const item=recent.get(await fingerprint(file));
    if(!item||item.identity!==context()||!projectState(item.pid))return book;
    try{return W.CWSExportKeys.restoreLocal(book,item.keys);}
    catch{return book;}
  }
  W.addEventListener('pagehide',()=>recent.clear());
  let active;
  function open(){
    const identity=context();
    if(!identity||active?.open)return;
    const d=active=add(document.body,'dialog',null,'cws-export-dialog');
    d.setAttribute('aria-labelledby','cwsExportTitle');
    const header=add(d,'header');
    add(header,'h2',t('Planning exporteren','Export schedule','Terminplan exportieren')).id='cwsExportTitle';
    const close=add(header,'button','×','btn');
    close.setAttribute('aria-label',t('Sluiten','Close','Schließen'));close.onclick=()=>d.close();
    const main=add(d,'main'),state=W.CWS.getState();
    const projects=Object.keys(state.ganttV2?.byProject||{}).filter(pid=>projectState(pid)).map(pid=>state.projects.byId[pid]);
    if(!projects.length){
      add(main,'p',t('Voeg eerst taken toe aan een project in Gantt.','First add tasks to a project in Gantt.','Fügen Sie zuerst einem Projekt Vorgänge im Gantt-Diagramm hinzu.'));
      d.addEventListener('close',()=>d.remove(),{once:true});d.showModal();return;
    }
    const project=add(add(main,'label',t('Project','Project','Projekt')),'select');
    project.dataset.exportProject='';
    for(const p of projects)project.add(new Option([p.nr,p.name].filter(Boolean).join(' · ')||p.id,p.id));
    const current=W.CWS_ProjectAccess?.selectedProject?.()||state.ui?.selectedProjectId;
    if(projects.some(p=>p.id===current))project.value=current;
    const stats=add(main,'p',null,'export-stats');
    const format=add(add(main,'label',t('Bestandsformaat','File format','Dateiformat')),'select');
    format.dataset.exportFormat='';
    for(const [label,options] of groups()){
      const opt=add(format,'optgroup');opt.label=label;
      for(const [k,v] of options)opt.append(new Option(v,k));
    }
    const info=add(main,'p',null,'export-info');
    const label=add(main,'label',null,'export-notes'),notes=add(label,'input');
    notes.type='checkbox';notes.dataset.exportNotes='';
    label.append(' '+t('Taaknotities meenemen','Include task notes','Vorgangsnotizen übernehmen'));
    add(main,'p',t('Dit bestand gebruikt de actuele planning van het hele project. Filters en oude revisies blijven buiten de export.','Exports the current schedule for the whole project. Filters and older revisions are excluded.','Exportiert den aktuellen Gesamtplan des Projekts ohne Filter und frühere Revisionen.'),'export-scope');
    const messages=add(main,'div');messages.setAttribute('role','status');messages.dataset.exportMessages='';
    const footer=add(d,'footer');
    const cancel=add(footer,'button',t('Sluiten','Close','Schließen'),'btn');cancel.onclick=()=>d.close();
    const create=add(footer,'button',t('Bestand maken','Create file','Datei erstellen'),'btn primary');create.dataset.exportCreate='';
    const download=add(footer,'a',t('Downloaden','Download','Herunterladen'),'btn primary');download.dataset.exportDownload='';download.hidden=true;
    let url='',stamp='',generation=0;
    let hint;
    function clear(){
      hint=null;
      generation++;if(url)URL.revokeObjectURL(url);
      url='';stamp='';messages.replaceChildren();download.removeAttribute('href');download.hidden=true;create.hidden=false;
    }
    function refresh(){
      clear();const src=projectState(project.value);
      if(!src||identity!==context()){d.close();return;}
      const rows=src.m.rows.filter(r=>live(r)&&!phase(r));
      stats.textContent=rows.length+' '+t('taken','tasks','Vorgänge')+' · '+rows.filter(r=>r.milestone).length+' '+t('mijlpalen','milestones','Meilensteine');
      const f=format.value,visual=['pdf','png','jpeg','jpg','webp'].includes(f);
      label.hidden=visual||f==='mpp';
      info.textContent=visual?t('Visueel overzicht. Kies Excel of Project XML om de gegevens verder te bewerken.','Visual overview. Use Excel or Project XML to edit the data.','Visuelle Übersicht. Excel oder Project XML für die weitere Bearbeitung wählen.'):
        f==='mpp'?t('Direct .mpp-bestand. Projectnummer, projectnaam en taaknamen kunnen zichtbaar zijn. Geen auteur, gebruikerspad, medewerkers of notities.','Direct .mpp file. Project number, project name and task names may be visible. Author, user paths, people and notes are omitted.','Direkte .mpp-Datei. Projektnummer sowie Projekt- und Vorgangsnamen können sichtbar sein. Ohne Autor, Benutzerpfad, Personal und Notizen.'):
        f==='mspdi'||f==='asta'?t('Je krijgt Project XML. Open dit in '+(f==='asta'?'Asta Powerproject':'Microsoft Project')+' en sla daar op als '+(f==='asta'?'PP.':'MPP.'),'You get Project XML. Open it in '+(f==='asta'?'Asta Powerproject':'Microsoft Project')+' and save as '+(f==='asta'?'PP.':'MPP.'),'Sie erhalten Project XML. In '+(f==='asta'?'Asta Powerproject öffnen und als PP speichern.':'Microsoft Project öffnen und als MPP speichern.')):
        ['xer','p6xml','pmxml','gan'].includes(f)?t('Controleer na het openen de kalender en afhankelijkheden.','Check the calendar and links after opening.','Nach dem Öffnen Kalender und Verknüpfungen prüfen.'):
        t('Eén tabel met vaste kolomkoppen voor herimport. Macro’s worden niet meegeleverd.','One table with consistent headers for reimport. No macros included.','Eine Tabelle mit festen Überschriften für den erneuten Import. Ohne Makros.');
    }
    function read(){if(identity!==context())throw Error(stale());return snapshot(project.value,notes.checked&&!label.hidden);}
    for(const el of [project,format,notes])el.onchange=refresh;
    create.onclick=async()=>{
      clear();const ticket=generation;
      create.disabled=true;messages.textContent=t('Bestand maken…','Creating file…','Datei wird erstellt…');
      try{
        const f=format.value,data=read(),original=JSON.stringify(data);
        const blob=await generate(f,data);
        const token=f==='mpp'?await fingerprint(blob):'';
        if(!d.open||ticket!==generation)return;
        if(token)hint={token,keys:W.CWSExportProjects.taskKeys(blob),identity,pid:project.value};
        if(original!==JSON.stringify(read()))throw Error(stale());
        stamp=original;
        const ext=['mspdi','asta','p6xml'].includes(f)?'xml':f;
        const name=[data.project.nr,data.project.name].filter(Boolean).join('-').replace(/[^\p{L}\p{N}_.-]+/gu,'-').replace(/^\.+/,'').slice(0,88)||'CWS';
        download.download=name+'-'+f+'.'+ext;url=URL.createObjectURL(blob);download.href=url;
        messages.replaceChildren();add(messages,'strong',download.download);
        if(data.warnings.length){
          const list=add(messages,'ul');for(const line of new Set(data.warnings))add(list,'li',line);
        }
        create.hidden=true;download.hidden=false;download.focus();
      }catch(err){
        if(!d.open||ticket!==generation)return;
        clear();messages.textContent=err?.message||unavailable();
      }finally{create.disabled=false;}
    };
    download.onclick=e=>{
      try{if(!stamp||stamp!==JSON.stringify(read()))throw Error(stale());}
      catch{e.preventDefault();clear();messages.textContent=stale();return;}
      if(hint?.keys){
        recent.set(hint.token,hint);
        if(recent.size>4)recent.delete(recent.keys().next().value);
      }
    };
    d.addEventListener('close',()=>{clear();d.remove();},{once:true});
    d.showModal();refresh();
  }
  function sync(){
    if(!btn)return;
    btn.hidden=!context();if(btn.hidden&&active?.open)active.close();
    btn.textContent=t('Exporteren','Export','Exportieren');btn.title=t('Planning exporteren','Export schedule','Terminplan exportieren');
  }
  if(btn){
    btn.addEventListener('click',open);
    for(const name of ['cws:bootphase','pageshow','focus'])W.addEventListener(name,sync);
    document.addEventListener('cws:appchange',sync);
    new MutationObserver(sync).observe(document.body,{attributes:true,attributeFilter:['data-cws-ready','data-company-blocked']});
    sync();
  }
  W.CWSPlanningExport=Object.freeze({open,restoreMpp});
})();
