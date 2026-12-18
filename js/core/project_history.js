/* Entity-filtered server history: never dump the tenant audit log into a project dialog. */
(() => {
 'use strict';
 const word=(nl,en,de)=>({en,de})[window.CWSLocale?.get?.()]||nl;
 const label=()=>word('Wijzigingshistorie','Change history','Änderungsverlauf');
 const permitted=()=>!window.CWS?.getState?.()?.meta?.fictitious&&['admin','planner'].includes(window.CWS?.getCurrentUser?.()?.role)&&window.CWS?.getCurrentUser?.()?.accessScope!=='projects';
 async function open({projectId='',taskId=''}={}){
  if(!permitted())return;
  const context=window.CWSCompany?.get?.(),companyId=context?.companyId;
  const projects=window.CWS.getState()?.projects?.byId||{},content=document.createElement('div'),select=document.createElement('select'),tasks=document.createElement('select'),output=document.createElement('div'),more=document.createElement('button');
  content.className='cws-project-history';content.style.cssText='display:grid;gap:12px;min-width:min(650px,75vw)';select.className=tasks.className='input';select.setAttribute('aria-label',word('Project','Project','Projekt'));tasks.setAttribute('aria-label',word('Taak','Task','Aufgabe'));more.type='button';more.className='btn';more.textContent=word('Meer laden','Load more','Mehr laden');
  for(const p of Object.values(projects).filter(p=>!p.deletedAt)){select.add(new Option([p.nr,p.name].filter(Boolean).join(' · '),p.id));}
  if(projects[projectId])select.value=projectId;
  tasks.hidden=window.CWSCompany?.moduleAllowed?.('gantt')===false;
  let cursor=null,generation=0;
  content.append(select,tasks,output,more);const dialog=window.UI.openModal({title:label(),contentEl:content,actions:[{label:word('Sluiten','Close','Schließen')}]});
  function taskOptions(){tasks.replaceChildren(new Option(word('Alle taken','All tasks','Alle Aufgaben'),''));for(const row of window.CWS.getState().ganttV2?.byProject?.[select.value]?.rows||[])tasks.add(new Option(row.name||row.id,row.id));if([...tasks.options].some(o=>o.value===taskId))tasks.value=taskId;}
  function text(value){if(value===null||value===undefined)return '—';return typeof value==='string'?value:JSON.stringify(value);}
  async function load(append=false){
   const epoch=++generation;if(window.CWSCompany?.get?.()?.companyId!==companyId)return;
   if(!append){output.replaceChildren();cursor=null;}more.disabled=true;
   const params=new URLSearchParams({projectId:select.value,...(tasks.value?{taskId:tasks.value}:{}),...(append&&cursor?{cursor}:{} )});
   try{const response=await window.CWSCompany.fetch('/api/project-history?'+params,{cache:'no-store'}),data=await response.json();if(epoch!==generation||!content.isConnected||window.CWSCompany?.get?.()?.companyId!==companyId)return;if(!response.ok)throw Error(data.error||word('Historie kon niet worden geladen.','History could not be loaded.','Verlauf konnte nicht geladen werden.'));
    for(const event of data.events){const section=document.createElement('section'),heading=document.createElement('p'),table=document.createElement('table');const raw=String(event.at||''),when=new Date(/^\d{4}-\d{2}-\d{2} \d/.test(raw)?raw.replace(' ','T')+'Z':raw);heading.textContent=[Number.isFinite(when.getTime())?when.toLocaleString(window.CWSLocale?.locale?.()||'nl-NL',{timeZone:'Europe/Amsterdam'}):raw,event.actor].filter(Boolean).join(' · ');section.append(heading);const header=table.createTHead().insertRow();for(const name of [word('Gegeven','Field','Feld'),word('Oud','Before','Vorher'),word('Nieuw','After','Nachher')]){const cell=document.createElement('th');cell.textContent=name;header.append(cell);}const body=table.createTBody();for(const change of event.changes){const row=body.insertRow();for(const value of [change.field||change.path,change.oldMissing?'—':change.oldValue,change.newMissing?'—':change.newValue])row.insertCell().textContent=text(value);}section.append(table);if(event.truncated){const note=document.createElement('small');note.textContent=word('De opgeslagen details van deze gebeurtenis zijn begrensd.','Saved details for this event are limited.','Die gespeicherten Details dieses Ereignisses sind begrenzt.');section.append(note);}output.append(section);}
    if(!output.children.length)output.textContent=word('Geen vastgelegde wijzigingen voor deze selectie.','No recorded changes for this selection.','Keine protokollierten Änderungen für diese Auswahl.');cursor=data.nextCursor;more.hidden=!cursor;
   }catch(error){if(epoch===generation){const p=document.createElement('p');p.role='alert';p.textContent=error.message;output.append(p);more.hidden=true;}}
   finally{more.disabled=false;}
  }
  select.onchange=()=>{taskId='';taskOptions();void load();};tasks.onchange=()=>void load();more.onclick=()=>void load(true);taskOptions();await load();return dialog;
 }
 function mount(){const host=document.querySelector('.r02-module-actions');if(!host||document.getElementById('projectHistoryButton'))return;const button=document.createElement('button');button.id='projectHistoryButton';button.className='btn';button.type='button';button.textContent=label();button.hidden=true;host.append(button);button.onclick=()=>{let pid=window.CWS?.getState?.()?.ui?.activeProjectId||'';try{pid=document.getElementById('appFrame').contentWindow.CWS_GanttFrameAPI?.getProjectId?.()||pid;}catch{}void open({projectId:pid});};const update=()=>{const app=window.Router?.getActiveApp?.();button.hidden=!permitted()||!['projecten','gantt'].includes(app);};document.addEventListener('cws:appchange',update);document.getElementById('appFrame')?.addEventListener('load',update);window.CWS?.subscribe?.(update);update();}
 window.CWSProjectHistory=Object.freeze({open,label,mount});if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',mount);else mount();
})();
