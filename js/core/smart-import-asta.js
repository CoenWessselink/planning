/* Dedicated local readers for Asta Powerproject (SQLite PP) and GanttProject.
   Models are proposals only. No project, link or assignment is persisted here. */
(() => {
  'use strict';
  const t=(nl,en,de)=>({en,de})[window.CWSLocale?.get?.()]||nl;
  const limit=ok=>{if(!ok)throw Error('SOURCE_LIMIT');};
  const check=ok=>{if(!ok)throw Error(t(
    'Onbekende of onvolledige planning. Kies GanttProject GAN of een onbeveiligd Asta PP-bestand in SQLite-indeling. Exporteer oudere plannen als Microsoft Project XML.',
    'Unrecognized or incomplete schedule. Use GanttProject GAN or an unprotected SQLite Asta PP file. Export older plans as Microsoft Project XML.',
    'Unbekannter oder unvollständiger Plan. GanttProject GAN oder eine ungeschützte Asta-PP-Datei im SQLite-Format verwenden. Ältere Pläne als Microsoft Project XML exportieren.'));};
  const str=v=>String(v??'').trim();
  const id=v=>{check(/^\d{1,15}$/.test(str(v)));return str(v);};
  function day(raw){
    const value=str(raw);
    if(!value||value==='-1 -1'||value==='0')return '';
    const match=/^(\d{4}-\d\d-\d\d)(?:[ T]\d\d:\d\d(?::\d\d(?:\.\d+)?)?(?:Z|[+-]\d\d:\d\d)?)?$/.exec(value);
    return match?match[1]:'Date? '+value;
  }
  function model(file,type,title,start,end){
    const name=type==='asta'?'Asta Powerproject':'GanttProject', rows=[], warnings=new Set();
    const sheet={name,sourceFile:file.name,sourceType:type,suggestedTarget:'hierarchy',rows,styleCells:[],warnings:[]};
    const labels=['Row type','Project name','WBS','Task ID','Task','Phase','Start date','End date','Milestone','Predecessors','Percent complete','Notes','Duration'];
    let chars=0;
    function put(values){
      while(values.length<labels.length)values.push('');
      chars+=values.reduce((n,x)=>n+String(x).length,0);
      limit(chars<8388608&&rows.length<=5001);
      rows.push({rowNo:rows.length+1,values});
    }
    put(labels);
    put(['project',str(title)||file.name.replace(/\.[^.]+$/,''),'','','','',day(start),day(end)]);
    warnings.add(t(
      'Controleer de projectnaam, fasen, datums en koppelingen. Geneste fasen worden samengevoegd. Tijdstippen, eigen kalenders, basislijnen, resources, kosten en uren worden niet overgenomen.',
      'Check the project name, phases, dates and links. Nested phases are flattened. Times, custom calendars, baselines, resources, costs and hours are not imported.',
      'Projektname, Phasen, Termine und Verknüpfungen prüfen. Unterphasen werden zusammengefasst. Uhrzeiten, eigene Kalender, Basispläne, Ressourcen, Kosten und Stunden werden nicht übernommen.'));
    const phaseLabels=new Map(),used=new Set();
    let active='';
    function add(item){
      let phase='';
      if(item.group){
        if(!phaseLabels.has(item.group)){
          let label=item.groupLabel;
          const norm=window.CWSSmartImportModel?.norm||((s)=>s.toLowerCase());
          if(used.has(norm(label)))label+=' ['+item.group+']';
          check(!used.has(norm(label)));
          used.add(norm(label));phaseLabels.set(item.group,label);
        }
        phase=phaseLabels.get(item.group);
        if(active!==item.group)put(['phase','','','',phase]);
      }
      active=item.group||'';
      const p=str(item.progress);
      put(['task','','',item.id,item.name,phase,day(item.start),day(item.end),item.milestone?'1':'0',item.links.join(';'),p?p+'%':'',item.notes.join('\n'),item.duration??'']);
    }
    const warnLink=()=>warnings.add(t(
      'Controleer bronkoppelingen. Onzekere typen, tussenpozen of verwijzingen naar fasen worden niet als afhankelijkheid toegepast.',
      'Check source links. Ambiguous types, lags or references to phases are not applied as dependencies.',
      'Quellverknüpfungen prüfen. Unklare Typen, Zeitabstände oder Phasenverweise werden nicht als Abhängigkeit übernommen.'));
    const finish=()=>({fileName:file.name,sheets:[sheet],notices:Array.from(warnings),suggestedTarget:'hierarchy'});
    return {add,finish,warnings,warnLink};
  }
  function database(buffer){
    return new Promise((resolve,reject)=>{
      const worker=new Worker('/assets/import-asta/reader.js?v=1');
      function stop(data){
        clearTimeout(timer);worker.terminate();
        try{
          limit(data?.error!=='SOURCE_LIMIT');
          if(data?.error==='load')throw Error(t('De lokale Asta-lezer kon niet starten.','The local Asta reader could not start.','Der lokale Asta-Import startet nicht.'));
          check(data?.project&&!data.error);resolve(data);
        }catch(e){reject(e);}
      }
      const timer=setTimeout(()=>stop({error:'SOURCE_LIMIT'}),20000);
      worker.onmessage=({data})=>stop(data);
      worker.onerror=worker.onmessageerror=()=>stop({error:'load'});
      try{worker.postMessage(buffer,[buffer]);}catch{stop({error:'load'});}
    });
  }
  async function asta(file,buffer){
    check(new TextDecoder().decode(new Uint8Array(buffer,0,Math.min(buffer.byteLength,16)))==='SQLite format 3\0');
    const {project,bars,phases,tasks,milestones,sections,links}=await database(buffer);
    const m=model(file,'asta',str(project.LONG_NAME)||project.SHORT_NAME,project.PROJECT_START,project.PROJECT_END);
    m.warnings.add(t(
      'Alleen de actuele Asta-planning (project 0) wordt gelezen. Controleer de taakvolgorde, voortgang en datums. Speciale verzameltaken en losse balken blijven buiten de import.',
      'Only the current Asta schedule (project 0) is read. Review task order, progress and dates. Hammocks and standalone bars are excluded.',
      'Nur der aktuelle Asta-Plan (Projekt 0) wird gelesen. Reihenfolge, Fortschritt und Termine prüfen. Hängemattenvorgänge und einzelne Balken werden ausgelassen.'));
    const map=new Map(bars.map(b=>[id(b.ID),b])), groups=new Map(phases.map(p=>[id(p.ID),p]));
    check(map.size===bars.length&&groups.size===phases.length);
    const items=new Map();
    for(const [list,milestone] of [[tasks,false],[milestones,true]])for(const a of list){
      const key=id(a.ID),bar=map.get(id(a.BAR));
      check(bar&&!items.has(key));
      let parent=bar,seen=new Set(),skip=false;
      while(parent){
        const self=id(parent.ID);
        if(self===str(parent.SUBPROJECT_ID)||str(parent.NAME)==='Displaced Items'){skip=true;break;}
        check(!seen.has(self));seen.add(self);limit(seen.size<=128);
        parent=map.get(str(parent.SUBPROJECT_ID));
      }
      if(skip){m.warnLink();continue;}
      const phase=groups.get(str(bar.EXPANDED_TASK)),summary=phase&&map.get(str(phase.BAR));
      const name=str(a.NAME)||str(bar.NAME);check(name);
      const notes=[];
      if(str(a.UNIQUE_TASK_ID))notes.push('Asta ID '+str(a.UNIQUE_TASK_ID));
      if(str(bar.NAME)&&str(bar.NAME)!==name)notes.push('Asta BAR '+str(bar.NAME));
      if(!phase&&Number(bar.EXPANDED_TASK)>0)m.warnLink();
      const when=milestone&&(a.GIVEN_DATE_TIME||a.LINKABLE_START||a.LINKABLE_FINISH);
      const item={id:key,name,group:phase?id(phase.ID):'',groupLabel:str(phase?.NAME)||str(summary?.NAME)||'Asta '+str(phase?.ID),
        start:milestone?when:a.LINKABLE_START,end:milestone?when:a.LINKABLE_FINISH,milestone,
        progress:a.OVERALL_PERCENT_COMPLETE,links:[],notes,barOrder:Number(bar.NATURAL_ORDER??bar.ID),order:Number(a.NATURAL_ORDER??a.ID)};
      items.set(key,item);
    }
    if(!items.size)throw Error(t('Dit Asta-project bevat geen actieve taken of mijlpalen.','This Asta project has no active tasks or milestones.','Dieses Asta-Projekt enthält keine aktiven Vorgänge oder Meilensteine.'));
    const zero=v=>!str(v)||/^0(?:\.0+)?$/.test(str(v))||/^[01],\s*0,\s*<?0(?:\.0+)?(?:E[+-]?0+)?,?>?,?$/i.test(str(v));
    const parts=new Map(sections.map(part=>[id(part.ID),part]));
    check(parts.size===sections.length);
    // A link may point to a completed section. Only transfer it when the
    // relevant endpoint is exactly the same instant on its parent task.
    function endpoint(value,side){
      const key=str(value),part=parts.get(key);
      if(!part)return items.get(key);
      const task=items.get(str(part.TASK)),stamp=side==='S'?part.LINKABLE_START:part.LINKABLE_FINISH;
      if(!side||items.has(key)||!task||!str(stamp)||str(stamp)!==str(side==='S'?task.start:task.end))return;
      m.warnings.add(t('Controleer deelkoppelingen. Een sectie is alleen aan de taak gekoppeld als het betrokken tijdstip exact gelijk is.',
        'Check section links. A section is mapped to its task only when the relevant timestamp matches exactly.',
        'Abschnittsverknüpfungen prüfen. Nur bei gleicher Zeitangabe wird der Abschnitt seinem Vorgang zugeordnet.'));
      task.notes.push('Asta '+key+' → '+task.id+' ('+side+')');
      return task;
    }
    for(const link of links){
      const kind=({'0':'FS','3':'SF'})[str(link.LINK_KIND)];
      const from=endpoint(link.START_TASK,kind?.[0]),to=endpoint(link.END_TASK,kind?.[1]);
      if(!from||!to||from===to||!kind||!zero(link.START_LAG_TIME)||!zero(link.END_LAG_TIME)){
        m.warnLink();
        const noteTarget=to||from||items.get(str(parts.get(str(link.END_TASK))?.TASK))||items.get(str(parts.get(str(link.START_TASK))?.TASK));
        if(noteTarget)noteTarget.notes.push('Asta '+[link.START_TASK,link.END_TASK,link.LINK_KIND,link.START_LAG_TIME,link.END_LAG_TIME].map(str).join(' / '));
      }else to.links.push(from.id+kind);
    }
    const ordered=Array.from(items.values()).sort((a,b)=>a.barOrder-b.barOrder||a.order-b.order);
    const grouped=new Map();
    for(const item of ordered){
      const key=item.group||'';
      if(!grouped.has(key))grouped.set(key,[]);
      grouped.get(key).push(item);
    }
    for(const group of grouped.values())for(const item of group)m.add(item);
    return m.finish();
  }
  function gan(file,buffer){
    let text;
    try{text=new TextDecoder('utf-8',{fatal:true}).decode(buffer);}catch{check(false);}
    check(!/<!DOCTYPE|<!ENTITY|<\?xml-stylesheet/i.test(text));
    const xml=new DOMParser().parseFromString(text,'application/xml'),root=xml.documentElement;
    check(root?.localName==='project'&&!xml.querySelector('parsererror'));
    const direct=(node,key)=>Array.from(node?.children||[]).filter(n=>n.localName===key);
    const attr=(n,k)=>str(n.getAttribute(k)),container=direct(root,'tasks');
    check(container.length===1);
    const m=model(file,'ganttproject',attr(root,'name'));
    m.warnings.add(t('Controleer de looptijd. Einddatums bij een start en duur worden met de CWS-bedrijfskalender voorgesteld. De GanttProject-kalender kan afwijken.',
      'Review durations. Proposed finish dates use the CWS company calendar, which may differ from GanttProject.',
      'Laufzeit prüfen. Vorgeschlagene Endtermine verwenden den CWS-Firmenkalender. Dieser kann vom GanttProject-Kalender abweichen.'));
    const known=new Set(),items=new Map(),links=[];
    function walk(node,group='',path=[],depth=0){
      limit(depth<=64);
      for(const task of direct(node,'task')){
        const key=id(attr(task,'id')),name=attr(task,'name');
        check(name&&!known.has(key));known.add(key);limit(known.size<=5000&&name.length<=2048);
        for(const link of direct(task,'depend')){
          limit(links.length<20000);
          links.push({key,link});
        }
        if(direct(task,'task').length){walk(task,key,[...path,name],depth+1);continue;}
        const milestone=/^(true|1)$/.test(attr(task,'meeting'));
        const start=attr(task,'start'),duration=attr(task,'duration'),notes=direct(task,'notes').map(n=>n.textContent);
        const uid=attr(task,'uid');
        if(uid)notes.push('GanttProject UID '+uid);
        if(attr(task,'thirdDate'))notes.push('GanttProject thirdDate '+attr(task,'thirdDate'));
        const label=path.join(' / ');limit(label.length<=4096);
        items.set(key,{id:key,name,group,groupLabel:label,start,end:milestone?start:attr(task,'end'),duration:milestone?'':duration,
          milestone,progress:attr(task,'complete'),links:[],notes});
      }
    }
    walk(container[0]);check(items.size);
    for(const {key,link} of links){
      // A GAN dependency is stored on the predecessor, pointing to its successor.
      const dst=attr(link,'id'),from=items.get(key),to=items.get(dst),type=attr(link,'type');
      const kind=[null,'SS','FS','FF','SF'][type],lag=Number(attr(link,'difference'));
      if(!from||!to||!/^[1-4]$/.test(type)||!kind||!Number.isInteger(lag)||Math.abs(lag)>3660||!/^($|strong)$/i.test(attr(link,'hardness'))){
        m.warnLink();
        if(to||from)(to||from).notes.push('GAN '+key+' → '+dst+' / '+type+' / '+attr(link,'difference'));
      }else to.links.push(from.id+kind+(lag>0?'+'+lag:lag?String(lag):''));
    }
    for(const item of items.values())m.add(item);
    return m.finish();
  }
  async function read(file){
    check(file?.size&&/\.(pp|gan)$/i.test(file.name));limit(file.size<=10485760);
    const buffer=await file.arrayBuffer();
    return /\.pp$/i.test(file.name)?asta(file,buffer):gan(file,buffer);
  }
  window.CWSImportAsta=Object.freeze({read});
})();
