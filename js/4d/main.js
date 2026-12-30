import {assistant} from './assistant.js?v=24';
import {studio} from './studio.js?v=24';
import {progressState,setupData} from './process.js';
import {library,pickedFile} from './store-panel.js';
import {createViewer} from './viewer.js?v=24';
import {match,totals,days,plus,effort,gridLevels} from './planning.js';
import {review} from './review.js';
import {readModel} from './reader.js';

function modelTransaction(scope,value){
  return new Promise((resolve,reject)=>{
    const req=indexedDB.open('cws-4d-local-v1',1);
    req.onupgradeneeded=()=>req.result.createObjectStore('projects');
    req.onerror=()=>reject(req.error);
    req.onsuccess=()=>{
      const db=req.result;
      try{
        const tx=db.transaction('projects',value===undefined?'readonly':'readwrite');
        const store=tx.objectStore('projects');
        const op=value===undefined?store.get(scope):value===null?store.delete(scope):store.put(value,scope);
        tx.oncomplete=()=>resolve(op.result);
        tx.onabort=()=>reject(tx.error);
      }catch(err){reject(err);}
      finally{db.close();}
    };
  });
}
// Some WebKit storage modes reject File objects although byte arrays work.
// Keep the original file name, MIME type and timestamp for later model sharing.
let useBytes=false;
async function encodedFile(file){
  if(!(file instanceof Blob))return file;
  return {bytes4d:await file.arrayBuffer(),name:file.name,type:file.type,lastModified:file.lastModified};
}
function restoredFile(value){
  if(!(value?.bytes4d instanceof ArrayBuffer))return value;
  return new File([value.bytes4d],value.name,{type:value.type,lastModified:value.lastModified});
}
async function localData(scope,value){
  if(value===undefined){
    const model=await modelTransaction(scope);
    if(model){
      model.file=restoredFile(model.file);
      model.csv=restoredFile(model.csv);
      for(const doc of model.documents||[])doc.file=restoredFile(doc.file);
    }
    return model;
  }
  if(value===null)return modelTransaction(scope,null);
  if(!useBytes){
    try{return await modelTransaction(scope,value);}
    catch(e){
      if(!['UnknownError','DataCloneError','DataError'].includes(e?.name))throw e;
      useBytes=true;
    }
  }
  const packed={...value,documents:[]};
  packed.file=await encodedFile(value.file);
  packed.csv=await encodedFile(value.csv);
  for(const doc of value.documents||[])packed.documents.push({...doc,file:await encodedFile(doc.file)});
  return modelTransaction(scope,packed);
}
export function mount(host,initial,api){
  let tools,ctx=initial, data=null,links=new Map(),index=new Map(),rows=new Map();
  let selected='',date=ctx.today,first,last,timer,viewer,dialog,reader,disposed=false,saved=false,hasLocal=false;
  const t=(nl,en,de)=>({en,de})[ctx.lang]||nl;
  const fmt=n=>n==null?'—':Number(n).toLocaleString(ctx.lang,{maximumFractionDigits:2});
  function node(tag,parent,text,cls){
    const e=document.createElement(tag);if(text!=null)e.textContent=text;
    if(cls)e.className=cls;if(parent)parent.append(e);return e;
  }
  function btn(parent,title,action,cls=''){
    const b=node('button',parent,title,'btn '+cls);b.type='button';b.onclick=action;return b;
  }
  function check(parent,text,on,fn){
    const label=node('label',parent,null,'fd-check'),input=node('input',label);
    input.type='checkbox';input.checked=on;input.onchange=()=>fn(input.checked);
    node('span',label,text);return input;
  }
  function modal(title,wide=false){
    pause();tools?.stop();tools?.dismiss();dialog?.remove();
    const d=dialog=node('dialog',host.ownerDocument.body,null,'fd-dialog'+(wide?' fd-wide':''));
    const head=node('header',d);node('strong',head,title);btn(head,'×',()=>d.close()).title=t('Sluiten','Close','Schließen');
    const body=node('div',d,null,'fd-body'),foot=node('footer',d),error=node('div',foot,null,'fd-error');
    error.setAttribute('role','alert');
    d.onclose=()=>{if(d===dialog){reader?.abort();dialog=null;}d.remove();};
    d.addEventListener('keydown',e=>e.stopPropagation());
    d.showModal();
    return {d,body,foot,error};
  }
  const problem=()=>api.notice(t('Lokale opslag mislukt. Controleer de vrije ruimte.','Local storage failed. Check free space.','Lokales Speichern fehlgeschlagen. Speicherplatz prüfen.'));
  let storageQueue=Promise.resolve();
  async function remember(value){
    if(!ctx.storage||disposed)return;
    const scope=ctx.scope,source=data;
    storageQueue=storageQueue.then(async()=>{
      await localData(scope,value?source:null);
      if(!disposed&&ctx.scope===scope){hasLocal=value;if(data===source)saved=value;}
    }).catch(()=>{if(!disposed&&ctx.scope===scope)problem();});
    await storageQueue;
  }
  function importModel(){
    const {d,body,foot,error}=modal(t('4D Gantt · Model openen','4D Gantt · Open model','4D Gantt · Modell öffnen'));
    node('b',body,ctx.project);
    node('p',body,t('Lokaal openen houdt het model op dit apparaat. Alleen via Projectmodellen kun je een versie delen. Toegevoegde taken komen in de planning.','Models open locally. Use Project models to share a version. Added tasks enter the schedule.','Modelle öffnen lokal. Versionen lassen sich über Projektmodelle teilen. Hinzugefügte Aufgaben werden im Plan gespeichert.'));
    const fileInput=(text,accept)=>{
      const label=node('label',body,text,'fd-file'),input=node('input',label);
      input.type='file';input.accept=accept;return input;
    };
    const file=fileInput('IFC · Tekla · Revit (.rvt) · STEP','.ifc,.stp,.step,.json,.rvt');
    const csv=fileInput(t('Stuklijst met materiaal en arbeid · optioneel','Parts list with materials and labour · optional','Stückliste mit Material und Arbeit · optional')+' (CSV)','.csv');
    const modelFile=pickedFile(file),partsFile=pickedFile(csv,true);
    const rvtHelp=node('p',body,t('RVT opent hier zonder Revit. De 3D-weergave kan onderdelen vereenvoudigen of overslaan. Controleer het resultaat voor je taken toevoegt.','Open RVT without Revit. The 3D view can simplify or omit parts. Review the result before adding tasks.','RVT direkt ohne Revit öffnen. Die 3D-Ansicht kann Bauteile vereinfachen oder auslassen. Vor dem Anlegen von Aufgaben prüfen.'));
    rvtHelp.hidden=true;
    file.onchange=()=>{rvtHelp.hidden=!/\.rvt$/i.test(file.files[0]?.name||'');};
    const action=ctx.editable?node('select',node('label',body,t('Na het openen','After opening','Nach dem Öffnen'),'fd-file')):null;
    if(ctx.viewOnlyMobile)node('p',body,t('Schakel in het hoofdmenu van Weergave naar Bewerken om een planning te maken.','Switch from View to Edit in the main menu to generate a schedule.','Zum Erstellen eines Plans im Hauptmenü von Ansicht zu Bearbeiten wechseln.'));
    if(action){
      action.id='fa-action';
      for(const [key,name] of [['view',t('3D-model bekijken','View 3D model','3D-Modell ansehen')],['new',t('Planning genereren','Generate schedule','Terminplan erstellen')],['links',t('Koppelen aan bestaande taken','Link to existing tasks','Bestehenden Aufgaben zuordnen')],['update',t('Planning bijwerken met revisie','Update schedule from revision','Plan mit Revision aktualisieren')]]){
        node('option',action,name).value=key;
      }
    }
    if(env.canStore())btn(body,t('Projectmodellen','Project models','Projektmodelle'),()=>{d.close();library(env);}).id='fs-open-project';
    const details=node('details',body);
    node('summary',details,t('Revit openen of een stuklijst koppelen','Open Revit or link a parts list','Revit öffnen oder Stückliste verknüpfen'));
    node('p',details,t('Kies direct een RVT uit Revit 2023–2025. Andere versies zijn experimenteel. Gebruik voor extra detail desgewenst IFC met stramienen of de extensie in pyRevit. Open de 3D-weergave en kies CWS → Planning → Exporteer 4D. Open hier het .cws4d.json-bestand.','Select an RVT from Revit 2023–2025 directly. Other versions are experimental. For extra detail use IFC with grids or the pyRevit extension. In a 3D view select CWS → Planning → Exporteer 4D. Open the .cws4d.json here.','RVT aus Revit 2023–2025 direkt auswählen. Andere Versionen sind experimentell. Für mehr Details IFC mit Achsen oder die pyRevit-Erweiterung verwenden. In der 3D-Ansicht CWS → Planning → Exporteer 4D wählen. Hier die .cws4d.json öffnen.'));
    btn(details,t('Revit-extensie downloaden','Download Revit extension','Revit-Erweiterung laden'),async()=>{try{(await import('./revit-download.js')).downloadRevit();}catch(e){error.textContent=e.message;}});
    node('p',details,t('CSV bij RVT, IFC of STEP. Gebruik een unieke GUID, een uniek Revit ElementId of een uniek merk met stramien.','CSV for RVT, IFC or STEP. Use a unique GUID, a unique Revit ElementId or a unique mark and grid.','CSV für RVT, IFC oder STEP. Eindeutige GUID, eindeutige Revit ElementId oder eindeutige Marke mit Achse verwenden.'));
    node('code',details,'GUID;Merknummer;Stramien;Fase;Materiaal;kg;Activiteit;Arbeidsuren');
    node('p',details,'RVT / IFC ≤ 100 MiB · STEP ≤ 60 MiB · Revit JSON ≤ 64 MiB · CSV ≤ 12 MiB');
    const keep=ctx.storage&&check(body,t('Voor dit project op dit apparaat bewaren','Remember for this project on this device','Für dieses Projekt auf dem Gerät speichern'),saved,()=>{});
    const replace=hasLocal&&(!saved||!data?.sample)&&check(body,t('Mijn lokaal bewaarde model en koppelingen mogen worden vervangen.','Replace my saved model and links on this device.','Gespeichertes Modell und Zuordnungen auf diesem Gerät ersetzen.'),false,()=>{});
    const progress=node('progress',body);progress.hidden=true;
    async function load(sample=false){
      const abort=reader=new AbortController();
      try{
        error.textContent='';
        file.disabled=csv.disabled=true;
        const chosen=sample?[]:await Promise.all([modelFile(),partsFile()]);
        if(disposed||abort.signal.aborted||d!==dialog)return;
        let [f,partsList]=chosen;
        if(!sample&&!f)throw Error(t('Kies een model.','Select a model.','Modell auswählen.'));
        if(replace&&(saved||keep?.checked)&&!replace.checked){
          replace.focus();
          throw Error(t('Bevestig eerst dat je de lokale kopie wilt vervangen.','Confirm replacement of the local copy first.','Bitte das Ersetzen der lokalen Kopie bestätigen.'));
        }
        progress.hidden=false;progress.removeAttribute('value');
        for(const b of foot.querySelectorAll('button'))b.disabled=true;
        if(sample){
          const res=await fetch('/assets/4d/Bedrijfshal.ifc',{signal:abort.signal});
          if(!res.ok)throw Error('IFC '+res.status);
          f=new File([await res.blob()],'Bedrijfshal.ifc');
        }
        let model;
        if(/\.json$/i.test(f.name)){
          if(partsList)throw Error(t('De CSV-optie geldt voor RVT, IFC en STEP.','CSV is available for RVT, IFC and STEP.','CSV ist für RVT, IFC und STEP verfügbar.'));
          model=await (await import('./revit.js')).readRevit(f);
        }else model=await readModel(f,partsList||null,value=>progress.value=value,abort.signal);
        if(disposed||abort.signal.aborted||d!==dialog)return;
        if(!model.objects.length)throw Error(t('Geen 3D-objecten gevonden.','No geometry found.','Keine 3D-Objekte gefunden.'));
        const previous=data;
        const manual=new Map(),stages={};
        if(!sample&&data&&!data.sample&&/\.(?:ifc|json|rvt)$/i.test(f.name)){
          const before=new Map(data.objects.map(o=>[o.id,o]));
          for(const o of model.objects){
            const old=before.get(o.id);
            if(old&&old.phase===o.phase&&old.mark===o.mark&&old.grid===o.grid&&old.activity===o.activity&&f.name.split(".").pop().toLowerCase()===data.filename.split(".").pop().toLowerCase()){
              if(data.manual.has(o.id))manual.set(o.id,data.manual.get(o.id));
              for(const [stage,map] of Object.entries(data.stages||{}))if(map.has(o.id))(stages[stage]??=new Map()).set(o.id,map.get(o.id));
            }
          }
        }
        present({...model,filename:f.name,manual,stages,sample,rate:0,unit:'piece',file:f,csv:partsList||null});
        if(keep?.checked||saved)await remember(!!keep?.checked);
        if(disposed||abort.signal.aborted||d!==dialog)return;
        d.close();
        if(action?.value==='links')mapping();
        if(action?.value==='new'||action?.value==='update'){
          const delta=action.value==='update'&&previous?tools.compare(previous):null;
          env.assist(action.value,null,delta);
        }
      }catch(e){if(!abort.signal.aborted)error.textContent=e.message;}
      finally{file.disabled=csv.disabled=false;progress.hidden=true;for(const b of foot.querySelectorAll('button'))b.disabled=false;}
    }
    btn(foot,t('Voorbeeldhal','Example hall','Beispielhalle'),()=>load(true)).id='fd-sample';
    btn(foot,t('Model openen','Open model','Modell öffnen'),()=>load(),'fd-primary').id='fd-load';
  }

  const body=node('div',host,null,'fd-stage'),canvas=node('div',body,null,'fd-canvas');
  const corner=node('div',body,null,'fd-corner');
  const info=node('aside',body),head=node('div',info,null,'fd-head'),project=node('b',head,null,'fd-project'),title=node('strong',head);
  const badge=node('div',body,null,'fd-badge');
  const closeTitle=t('4D sluiten','Close 4D','4D schließen');
  const close=()=>{
    pause();tools?.stop();tools?.dismiss();
    if(host.hidden)return;
    host.hidden=true;
    if(remote)redock(false);
    api.date(null);api.expanded(false);host.classList.remove('fd-large');
  };
  const item=node('div',info,null,'fd-item');
  const counts=node('div',info,null,'fd-counts');
  const resources=node('div',info,null,'fd-resources');
  const notes=node('div',info,null,'fd-notes');
  const scale=node('div',info,null,'fd-scale');
  const zooms=['day','week','month'].map((v,i)=>btn(scale,[t('Dag','Day','Tag'),t('Week','Week','Woche'),t('Maand','Month','Monat')][i],()=>api.zoom(v)));
  const actions=node('div',info,null,'fd-actions');
  const nav=node('div',host,null,'fd-nav');
  const split=node('div',host,null,'fd-split');
  split.setAttribute('role','separator');split.setAttribute('aria-orientation','horizontal');split.tabIndex=0;
  split.setAttribute('aria-label',t('Hoogte van het 3D-model','3D model height','Höhe des 3D-Modells'));
  function resize(value){
    const percent=Math.max(26,Math.min(79,value));
    host.style.setProperty('--fd-split',percent+'vh');split.setAttribute('aria-valuenow',Math.round(percent));
  }
  split.setAttribute('aria-valuemin','26');split.setAttribute('aria-valuemax','79');
  const splitSize=new ResizeObserver(()=>{
    if(!host.hidden&&!remote&&!host.classList.contains('fd-large'))split.setAttribute('aria-valuenow',Math.round(host.offsetHeight/innerHeight*100));
  });
  splitSize.observe(host);
  split.onpointerdown=e=>{split.setPointerCapture(e.pointerId);e.preventDefault();};
  split.onpointermove=e=>{if(split.hasPointerCapture(e.pointerId))resize((e.clientY-host.getBoundingClientRect().top+5)/innerHeight*100);};
  split.ondblclick=()=>host.style.removeProperty('--fd-split');
  split.onkeydown=e=>{
    if(['ArrowDown','ArrowUp'].includes(e.key)){e.stopPropagation();e.preventDefault();resize(host.offsetHeight/innerHeight*100+(e.key==='ArrowDown'?4:-4));}
  };
  const controls=node('div',nav,null,'fd-controls');
  const prev=btn(controls,'‹',()=>seek(plus(date,-1))),play=btn(controls,'▶︎',playback),next=btn(controls,'›',()=>seek(plus(date,1)));
  prev.title=t('Vorige dag','Previous day','Vortag');next.title=t('Volgende dag','Next day','Nächster Tag');
  play.title=t('Afspelen / pauze','Play / pause','Start / Pause');
  const calendar=node('input',nav);calendar.type='date';
  // WebKit can expose a plain text editor. Follow complete dates immediately
  // and restore the last valid selection on blur if an edit is incomplete.
  const readDate=()=>{
    const v=calendar.value;
    if(!/^[1-9]\d{3}-\d{2}-\d{2}$/.test(v)||!Number.isFinite(Date.parse(v))||plus(v,0)!==v)return false;
    if(date!==v)seek(v);
    return true;
  };
  calendar.oninput=readDate;
  calendar.onchange=calendar.onblur=()=>{if(!readDate())calendar.value=date;};
  const range=node('input',nav);range.type='range';range.min='0';range.step='1';range.oninput=()=>seek(plus(first,+range.value));
  for(const el of [calendar,range])el.setAttribute('aria-label',t('Peildatum','Selected date','Stichtag'));
  const actual=check(nav,t('Geregistreerd','Reported','Gemeldet'),false,()=>{pause();if(actual.checked)date=ctx.today;paint(true);});
  const future=check(nav,t('Toekomst','Future','Zukunft'),true,()=>paint());
  const grid=check(nav,t('Stramienen','Grids','Achsen'),true,value=>{
    viewer.setGrids(value);level.hidden=!value||level.options.length<3;
  });
  const inspect=check(nav,t('Ongekoppeld','Unlinked','Offen'),true,()=>paint());
  // Move the existing viewer, never a copy of the project. Its model, history,
  // permissions, callbacks and save path stay in the original Gantt frame.
  let remote=null;
  const pop=btn(nav,'',()=>remote?redock(true):detach(),'fd-popout');
  pop.id='fd-popout';
  function buttonIcon(button,d){
    const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
    svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');
    const glyph=document.createElementNS(svg.namespaceURI,'path');glyph.setAttribute('d',d);
    svg.append(glyph);button.prepend(svg);button.classList.add('fd-icon-label');
    return glyph;
  }
  const path=buttonIcon(pop,'');
  zooms.forEach((b,i)=>buttonIcon(b,'M3 5h18v16H3zM7 3v4m10-4v4M3 10h18'+['M9 13h3v5','M8 13v5m4-5v5m4-5v5','M8 14h.1m3.9 0h.1m3.9 0h.1M8 17h.1m3.9 0h.1m3.9 0h.1'][i]));
  const caption=node('span',pop);
  function labelWindow(){
    const label=remote?t('Terug naar Gantt','Dock in Gantt','Zurück zu Gantt'):t('Apart venster','Separate window','Eigenes Fenster');
    caption.textContent=label;pop.setAttribute('aria-label',label);
    pop.title=remote?label:t('Open 4D-planning in een apart venster voor een tweede scherm','Open 4D planning in a separate window for a second screen','4D-Planung in einem eigenen Fenster für einen zweiten Bildschirm öffnen');
    path.setAttribute('d',remote?'M20 9v10H4V5h10M21 3l-9 9m0-6v6h6':'M20 13v7H4V4h7M12 12l9-9m-7 0h7v7');
  }
  labelWindow();
  function resized(){viewer?.resize();}
  function leaving(){redock(true,false);}
  function unload(){close();}
  function redock(show,closeWindow=true){
    if(!remote)return;
    const {win,marker,check}=remote;remote=null;
    clearInterval(check);
    window.removeEventListener('pagehide',unload);
    reader?.abort();dialog?.remove();dialog=null;
    marker.replaceWith(host);
    try{
      win.removeEventListener('pagehide',leaving);
      win.removeEventListener('resize',resized);
      if(closeWindow&&!win.closed)win.close();
    }catch{/* A navigated window may no longer be accessible. */}
    labelWindow();
    if(!disposed){
      tools.changeDocument();
      if(show){api.expanded(true);resized();paint(true);}
    }
  }
  function detach(){
    if(remote||disposed||host.hidden)return;
    const blocked=()=>api.notice(t('Sta pop-ups toe om 4D-planning op een tweede scherm te openen.','Allow pop-ups to open 4D planning on a second screen.','Pop-ups zulassen, um die 4D-Planung auf einem zweiten Bildschirm zu öffnen.'));
    let win;
    try{win=window.open('','_blank','popup=yes,width=1300,height=820,resizable=yes');}catch{return blocked();}
    if(!win||win.closed)return blocked();
    const marker=document.createComment('4D');
    try{
      win.opener=null;
      const doc=win.document;
      doc.title='CWS Planning · '+t('4D-planning','4D planning','4D-Planung');
      doc.documentElement.lang=ctx.lang;
      doc.documentElement.dataset.theme=document.documentElement.dataset.theme||'light';
      const sheet=doc.createElement('link');
      sheet.rel='stylesheet';sheet.href=document.querySelector('link[href*="gantt-4d.css"]').href;
      sheet.onload=resized;
      sheet.onerror=()=>{if(remote?.win===win){redock(true);blocked();}};
      doc.head.append(sheet);
      doc.body.className='r02-gantt fd-window';
      const shell=doc.createElement('main');shell.className='gantt-shell';doc.body.append(shell);
      const check=setInterval(()=>{
        try{if(win.closed||win.document!==doc)leaving();}catch{leaving();}
      },1000);
      remote={win,marker,check};
      host.classList.remove('fd-large');host.before(marker);shell.append(host);
      win.addEventListener('pagehide',leaving);
      win.addEventListener('resize',resized);
      window.addEventListener('pagehide',unload);
      tools.changeDocument();labelWindow();api.expanded(false);
      resized();paint(true);win.focus();
    }catch{
      if(remote)redock(true);else win.close();
      blocked();
    }
  }
  btn(corner,'⌂',()=>viewer.home()).title=t('Passend in beeld','Fit model','Einpassen');
  btn(corner,'⊞',()=>viewer.plan()).title=t('Bovenaanzicht','Plan view','Draufsicht');
  btn(corner,'↻',()=>viewer.rotate(45)).title=t('Draaien','Rotate','Drehen');
  btn(corner,'⛶',()=>host.classList.toggle('fd-large'),'fd-expand').title=t('Vergroten / verkleinen','Expand / restore','Vergrößern / verkleinern');
  btn(corner,'×',close).title=closeTitle;
  const level=node('select',corner,null,'fd-level');
  level.title=t('Stramienen per hoogte','Grids by elevation','Achsen nach Höhe');
  level.setAttribute('aria-label',level.title);
  function chooseLevel(axes){
    const {levels,repeat}=gridLevels(axes);
    level.replaceChildren();
    node('option',level,t('Alle hoogtes','All heights','Alle Höhen')).value='all';
    const format=new Intl.NumberFormat(ctx.lang,{maximumFractionDigits:6});
    levels.forEach(([z],i)=>{node('option',level,'Z '+format.format(z)+' m').value=String(i);});
    level.value=repeat?'0':'all';
    level.hidden=!grid.checked||levels.length<2;
    level.onchange=()=>{
      const current=level.value==='all'?axes:levels[Number(level.value)][1];
      viewer.setAxes(current);tools.axes(current);
      const count=current===axes?String(axes.length):current.length+'/'+axes.length;
      grid.nextElementSibling.textContent=t('Assen','Grids','Achsen')+' ('+count+')';
    };
    level.onchange();
  }
  function mapping(){
    review({data,ctx,links,selected,t,fmt,node,modal,btn,check,api,update(){
      rebuild();paint();if(saved)void remember(true);
    },show(id){env.reveal();tools.selectPick(id);}});
  }
  const linkButton=btn(actions,t('Koppelingen','Links','Zuordnung'),mapping,'fd-primary');
  linkButton.id='fd-links';
  buttonIcon(linkButton,'M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7L12 5M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7L12 19');
  buttonIcon(btn(actions,t('Model','Model','Modell'),importModel),'M12 2 3 7v10l9 5 9-5V7zM3 7l9 5 9-5M12 12v10');
  const generate=btn(info,t('Planning genereren','Generate schedule','Plan erstellen'),()=>env.assist(),'fd-primary');
  buttonIcon(generate,'M3 4h18v16H3zM7 2v4m10-4v4M3 9h18M7 13h5m0 3h5');
  generate.id='fa-start';generate.hidden=!ctx.editable;info.insertBefore(generate,actions);
  btn(actions,'⋯',()=>{
    const {body,foot,d}=modal(data.filename);
    node('p',body,t('Versleep om te draaien. Zoom met twee vingers of het muiswiel. Klik op een onderdeel voor de taak.','Drag to orbit. Pinch or scroll to zoom. Pick a part to find its task.','Ziehen zum Drehen. Mit zwei Fingern oder Mausrad zoomen. Bauteil für Aufgabe auswählen.'));
    if(data.rvt){
      const {version,approximate,skipped,experimental}=data.rvt;
      node('b',body,'Revit '+(version||'')+(experimental?t(' · experimenteel',' · experimental',' · experimentell'):''));
      node('p',body,t('Controleer maatvoering en aansluitingen in het bronmodel. Voor planningsdoeleinden zijn vormen gereconstrueerd.','Verify dimensions and joints in the source model. Shapes have been reconstructed for scheduling.','Maße und Anschlüsse im Original prüfen. Formen wurden für die Planung rekonstruiert.'));
      node('p',body,t('Vereenvoudigde blokken','Simplified boxes','Vereinfachte Quader')+' · '+approximate+'  |  '+t('Overgeslagen bronrecords','Skipped source records','Übersprungene Quelldatensätze')+' · '+skipped);
    }
    for(const warning of data.warnings)node('p',body,warning);
    const grids=node('details',body);
    node('summary',grids,t('Stramienen uit het model','Source grids','Modellachsen')+' · '+data.grids.length);
    for(const axis of data.grids){
      const pts=[axis.points[0],axis.points.at(-1)].map(p=>p.map(x=>Number(x.toFixed(4))).join(', '));
      node('p',grids,axis.label+' · XYZ (m) '+pts.join(' → '));
    }
    if(ctx.storage){
      const overwrite=hasLocal&&!saved&&check(body,t('Mijn eerdere lokale kopie mag worden vervangen.','Allow replacing my previous local copy.','Ersetzen meiner lokalen Kopie erlauben.'),false,()=>{});
      const keep=check(body,t('Op dit apparaat bewaren','Keep on this device','Auf Gerät speichern'),saved,async on=>{
        if(on&&overwrite&&!overwrite.checked){keep.checked=false;overwrite.focus();return;}
        keep.disabled=true;await remember(on);keep.checked=saved;keep.disabled=false;
      });
    }
    btn(foot,t('Model verwijderen','Remove model','Modell entfernen'),async()=>{
      if(saved)await remember(false);
      if(saved)return;
      d.close();close();data=null;links.clear();index.clear();viewer.destroy();viewer=null;
    });
  }).title=t('Modelgegevens en opslag','Model details and storage','Modelldaten und Speicher');
  function rebuild(){
    rows=new Map(ctx.rows.map(r=>[r.id,r]));
    links=match(data.objects,ctx.preview?[]:ctx.rows,data.manual);tools.rebuild(links);
    const dates=ctx.rows.filter(r=>!r.unscheduled&&r.start&&r.end).flatMap(r=>[r.start,r.end]).sort();
    first=dates.length?plus(dates[0],-1):ctx.first;
    last=dates.length?plus(dates.at(-1),1):plus(first,30);
    range.max=days(first,last);
  }
  const env={node,btn,check,t,fmt,modal,host,body,canvas,api,paint,pause,rebuild,
    get ctx(){return ctx;},get data(){return data;},get viewer(){return viewer;},
    get index(){return index;},get actual(){return actual.checked;},get future(){return future.checked;},
    get date(){return date;},get first(){return first;},get last(){return last;},
    get caption(){return title.textContent+'   ·   '+[...counts.children].map(c=>c.textContent).join('   ·   ');},
    get selected(){return selected;},get grids(){return grid.checked;},
    detached:()=>!!remote,alive:()=>!disposed,select(id){selected=id;},persist(){if(saved)void remember(true);},
    reveal(){future.checked=true;inspect.checked=true;},
    time:()=>({date,actual:actual.checked,future:future.checked,inspect:inspect.checked}),
    goto(v){date=v;actual.checked=false;paint(true);},
    restoreTime(snapshot){
      if(disposed||!data||!snapshot)return;
      date=snapshot.date;actual.checked=snapshot.actual;future.checked=snapshot.future;inspect.checked=snapshot.inspect;
      paint(true);
    },
    assist(mode='auto',selection=null,delta=null){
      if(!ctx.editable||!data)return;
      assistant(env,{mode,selection,delta,links,mapping,finish(){tools.scheduleView();rebuild();env.reveal();env.persist();}});
    },
    canStore:()=>!!ctx.storage&&!ctx.preview&&!window.parent.CWS_DEMO,
    openStored(model){saved=false;present(model);}
  };
  tools=studio(env);
  function present(model){
    data=setupData(model);index=new Map(data.objects.map(o=>[o.id,o]));selected='';
    if(host.hidden){host.hidden=false;api.expanded(true);}
    viewer??=createViewer(canvas,tools.selectPick,tools.handlers);tools.load();
    viewer.load(data.objects,data.grids);viewer.setGrids(grid.checked);
    grid.disabled=!data.grids.length;chooseLevel(data.grids);
    rebuild();
    inspect.checked=![...links.values()].some(link=>link.row);
    date=ctx.today>=first&&ctx.today<=last?ctx.today:plus(first,1);
    paint(true);
  }
  function paint(follow=false){
    if(!data||host.hidden)return;
    const active=[],states=new Map(),total={built:0,active:0,future:0,review:0,late:0,soon:0};
    const displayLinks=tools.links();
    for(const [id,link] of displayLinks){
      const state=progressState(link.row,date,actual.checked);total[state]++;
      if(state==='active')active.push(index.get(id));
      states.set(id,((state==='future'||state==='soon')&&!future.checked)||(state==='review'&&!inspect.checked)?'hidden':state);
    }
    const style=tools.viewState(states);
    calendar.value=date;range.value=days(first,date);api.date(date,follow);
    title.textContent=actual.checked?t('Gemelde voortgang','Reported progress','Gemeldeter Fortschritt'):t('Volgens planning','As scheduled','Laut Zeitplan');
    if(style.special)title.textContent=style.name;
    project.textContent=ctx.project;zooms.forEach((b,i)=>b.classList.toggle('fd-primary',['day','week','month'][i]===ctx.zoom));
    const visible=(style.special?data.objects:active).filter(o=>states.get(o.id)!=='hidden');
    const metrics=totals(visible,data.rate,data.unit);
    resources.replaceChildren();
    node('b',resources,t('Materiaal en arbeid','Materials and labour','Material und Arbeit'));
    node('small',resources,style.special?t('In beeld','Visible','Sichtbar'):t('Actieve onderdelen in beeld','Visible active parts','Sichtbare aktive Bauteile'));
    if(visible.length){
      node('div',resources,[...metrics.materials].slice(0,3).map(([m,n])=>n+' × '+(m||'—')).join(' · ')+(metrics.materials.size>3?' …':''));
      node('div',resources,(metrics.weighed?fmt(metrics.kg)+' kg · ':'')+(metrics.estimates?'≈ ':'')+(metrics.unknown===visible.length?'—':fmt(metrics.hours))+' h'+(metrics.unknown?' · '+metrics.unknown+' '+t('onbekend','unknown','unbekannt'):''));
    }else node('div',resources,'—');
    title.title=ctx.project+' · '+data.filename;
    const obj=index.get(selected),row=displayLinks.get(selected)?.row;
    if(obj){
      const work=effort(obj,data.rate,data.unit);
      item.textContent=[obj.approximate&&t('Vereenvoudigd','Simplified','Vereinfacht'),obj.mark,obj.name,obj.level,obj.elementId&&'ID '+obj.elementId,obj.phase&&t('Fase ','Phase ','Phase ')+obj.phase,obj.grid,obj.material,obj.kg!=null&&fmt(obj.kg)+' kg',obj.activity,work.hours!=null&&(work.source==='estimate'?'≈ ':'')+fmt(work.hours)+' h',row?.name].filter(Boolean).join(' · ');
    }else item.textContent=data.filename+' · '+data.objects.length+' '+t('onderdelen','parts','Bauteile');
    if(data.rvt&&!obj)item.textContent+=' · RVT '+(data.rvt.version||'')+' · '+(data.rvt.experimental?t('experimenteel','experimental','experimentell'):t('benadering','approximation','Näherung'));
    item.title=item.textContent;
    badge.textContent=obj?item.textContent:ctx.project+' · '+title.textContent;
    counts.replaceChildren();
    for(const [id,label] of [['built',t('Gereed','Done','Fertig')],['active',t('In uitvoering','In progress','In Arbeit')],['soon',t('Binnen 7 dagen','Within 7 days','Binnen 7 Tagen')],['future',t('Later','Later','Später')],['review',t('Controleren','Review','Prüfen')],['late',t('Te laat','Late','Verspätet')]]){
      if(total[id]||id==='built'||id==='active')node('span',counts,total[id]+' '+label,'fd-'+id);
    }
    if(style.special){
      counts.replaceChildren();node('span',counts,style.visible+' / '+data.objects.length+' '+t('in beeld','visible','sichtbar'));
    }
    notes.textContent=(!data.grids.length?t('Geen modelassen. ','No model grids. ','Keine Achsen. '):'')+
      (actual.checked?t('Huidige taakpercentages.','Current task percentages.','Aktuelle Prozentwerte.'):
        total.review===data.objects.length?t('Koppel taken of maak een planning.','Link tasks or create a schedule.','Zuordnen oder Plan anlegen.'):t('Klik in de tijdlijn of op een onderdeel.','Click the timeline or a part.','Zeitachse oder Bauteil anklicken.'));
    if(data.rvt)notes.textContent=t('RVT · controleer model (⋯)','RVT · check model (⋯)','RVT · Modell prüfen (⋯)');
    if(data.warnings.length)notes.textContent+=' ⚠ '+data.warnings.length+' (⋯)';
  }
  function pause(){clearInterval(timer);timer=null;play.textContent='▶︎';}
  function playback(){
    tools.stop();
    if(timer){pause();return;}
    actual.checked=false;
    if(date>=last||date<first)date=first;
    play.textContent='Ⅱ';paint(true);
    timer=setInterval(()=>{date=plus(date,1);paint(true);if(date>=last)pause();},450);
  }
  function seek(target,id){
    if(!data)return;
    pause();actual.checked=false;
    const r=rows.get(id);
    date=target||r?.start||date;
    if(id||!remote)tools.seek(id);
    paint(true);
  }
  let restoring=false;
  return {scope:ctx.scope,visible:()=>!host.hidden,detached:()=>!!remote,
    async toggle(){
      if(remote){remote.win.focus();return;}
      if(!host.hidden){close();return;}
      if(data){if(host.hidden){host.hidden=false;api.expanded(true);}paint(true);return;}
      if(restoring)return;
      if(ctx.storage){
        restoring=true;
        try{const entry=await localData(ctx.scope);if(entry&&!disposed){hasLocal=saved=true;present(entry);return;}}
        catch{problem();}
        finally{restoring=false;}
      }
      if(!disposed)importModel();
    },
    refresh(next){
      ctx=next;generate.hidden=!ctx.editable;if(!data)return;
      rebuild();paint();
    },
    seek,
    selectRows(ids){if(remote&&data){tools.seek(ids);paint();}},
    destroy(){disposed=true;tools.destroy();splitSize.disconnect();reader?.abort();dialog?.remove();close();viewer?.destroy();host.replaceChildren();data=null;}
  };
}
