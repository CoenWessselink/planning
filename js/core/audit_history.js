var CWSL = (typeof window!=="undefined"&&window.CWSLocale) || {t:s=>s,html:(s,...v)=>typeof s==="string"?s:s.reduce((a,p,i)=>a+(i?String(v[i-1]??""):"")+p,""),text:(s,...v)=>typeof s==="string"?s:s.reduce((a,p,i)=>a+(i?String(v[i-1]??""):"")+p,""),locale:()=>"nl-NL",get:()=>"nl",url:s=>s};
const actionLabels={state_saved:"Planning opgeslagen",project_updated:"Project gewijzigd",project_deleted:"Project verwijderd",project_restored:"Project hersteld",gantt_task_moved:"Taak verschoven",print_a3:"Afdruk gemaakt",projectoverview_progress:"Voortgang bijgewerkt",projectoverview_note:"Projectnotitie gewijzigd"};
let loadedLog=[],serverLog=false,nextCursor=null,requestGeneration=0;
const currentCompany=()=>window.parent?.CWSCompany?.companyName?.()||window.parent?.CWSCompany?.get?.()?.company?.name||CWS.getState()?.company?.name||'huidig bedrijf';
const eventName=row=>row.action==='client_event'&&row.meta&&typeof row.meta==='object'?row.meta.event:row.action;
function filters(){const params=new URLSearchParams(),q=document.getElementById('auditQuery').value.trim(),action=document.getElementById('auditAction').value; if(q)params.set('q',q);if(action)params.set('action',action);for(const [id,key,time] of [['auditFrom','from','00:00:00'],['auditTo','to','23:59:59.999']]){const value=document.getElementById(id).value;if(value)params.set(key,new Date(value+'T'+time).toISOString());}return params;}
function convert(item){return{id:item.id,ts:item.created_at,user:item.actor_email,role:item.role||item.metadata?.role||'',action:item.action,meta:item.metadata,entityType:item.entity_type,entityId:item.entity_id};}
function localFilter(rows){const params=filters(),q=(params.get('q')||'').toLocaleLowerCase('nl'),action=params.get('action');return rows.filter(r=>(!q||JSON.stringify(r).toLocaleLowerCase('nl').includes(q))&&(!action||eventName(r)===action)&&(!params.get('from')||Date.parse(r.ts)>=Date.parse(params.get('from')))&&(!params.get('to')||Date.parse(r.ts)<=Date.parse(params.get('to'))));}
function changesFor(row){
  const m=row.meta?.metadata||row.meta||{};
  if(Array.isArray(m.changes))return m.changes;
  if(m.before&&m.after&&typeof m.before==='object'&&typeof m.after==='object')return[...new Set([...Object.keys(m.before),...Object.keys(m.after)])].filter(k=>JSON.stringify(m.before[k])!==JSON.stringify(m.after[k])).map(k=>({path:k,field:k,oldValue:m.before[k],newValue:m.after[k]}));
  return[];
}
function openTarget(target){
  const owner=window.parent!==window?window.parent:window,payload={module:'gantt',projectId:target.projectId,taskId:target.taskId||'',source:'audit',openedAt:new Date().toISOString(),expiresAt:new Date(Date.now()+120000).toISOString()};
  try{owner.sessionStorage.setItem('cws.globalSearchTarget',JSON.stringify(payload));}catch(_e){}
  CWS.setUi?.(ui=>{ui.globalSearchTarget=payload;ui.activeProjectId=payload.projectId;ui.lastProjectId=payload.projectId;});owner.Router?.loadApp('gantt');
}
const text=value=>value===undefined||value===null||value===""?"—":String(value);
function metadataText(value){if(typeof value==="string")return value;try{return JSON.stringify(value??{},null,2);}catch(_){return String(value);}}
function actionLabel(row){const event=row.action==="client_event"&&row.meta&&typeof row.meta==="object"?row.meta.event:row.action;return actionLabels[event]||text(event);}
function timestamp(value){
  const raw=String(value||""),iso=/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(raw)?raw.replace(" ","T")+"Z":raw,d=new Date(iso);
  return Number.isFinite(d.getTime())?d.toLocaleString(CWSL.locale()):text(value);
}
function selectRow(row,tr,reveal=false){
  document.querySelectorAll("#rows tr").forEach(el=>el.classList.toggle("selected",el===tr));
  const fields=document.getElementById("auditDetailFields");fields.replaceChildren();
  for(const [label,value] of [["Tijd",timestamp(row.ts)],["Gebruiker",row.user],["Rol",row.role],["Actie",actionLabel(row)],["Oorspronkelijke actie",row.action]]){
    const dt=document.createElement("dt"),dd=document.createElement("dd");dt.textContent=label;dd.textContent=text(value);fields.append(dt,dd);
  }
  document.getElementById("auditMetadata").textContent=metadataText(row.meta);
  const box=document.getElementById('auditChanges'),changes=changesFor(row);box.replaceChildren();
  if(changes.length){
    const table=document.createElement('table');table.className='audit-diff';
    const head=table.createTHead().insertRow();['Veld','Oude waarde','Nieuwe waarde'].forEach(label=>{const th=document.createElement('th');th.textContent=label;head.appendChild(th);});
    const body=table.createTBody();changes.forEach(change=>{const tr=body.insertRow();[change.path||change.field,change.oldMissing?'Niet aanwezig':change.oldValue,change.newMissing?'Verwijderd':change.newValue].forEach(value=>{const td=tr.insertCell();td.textContent=typeof value==='object'?metadataText(value):text(value);});});box.appendChild(table);
    if(row.meta?.changesTruncated){const note=document.createElement('p');note.textContent=CWSL.t('Deze gebeurtenis bevat ')+row.meta.totalChanges+CWSL.t(' wijzigingen; de opgeslagen details zijn begrensd.');box.appendChild(note);}
  }else{const note=document.createElement('p');note.textContent=CWSL.t('Voor deze gebeurtenis zijn geen afzonderlijke oude en nieuwe veldwaarden vastgelegd.');box.appendChild(note);}
  const target=changes.find(c=>c.projectId)||row.meta?.metadata||row.meta||{},open=document.getElementById('auditOpenTarget');
  open.hidden=!target.projectId;open.textContent=target.taskId?CWSL.t('Open taak'):CWSL.t('Open projectplanning');open.onclick=()=>openTarget(target);
  const detail=document.getElementById("auditDetail");detail.hidden=false;
  if(reveal)detail.scrollIntoView({block:"nearest"});
}
async function render(append=false){
  const rows=document.getElementById("rows"),source=document.getElementById("auditSource"),refresh=document.getElementById("refresh");
  const generation=++requestGeneration;refresh.disabled=true;rows.replaceChildren();document.getElementById("auditDetail").hidden=true;
  let log=Array.isArray(CWS.getState().auditLog)?CWS.getState().auditLog.slice().reverse():[];
  source.textContent=CWSL.t("Bron: lokale auditlog.");
  if(CWS.storageStatus?.mode === "api"){
    try{
      const params=filters();if(append&&nextCursor)params.set('cursor',nextCursor);
      const response = await fetch("/api/audit"+(params.size?'?'+params:''), { headers:{ "Accept":"application/json" } });
      const data = await response.json();
      if(generation!==requestGeneration)return;
      if(response.ok && data.ok && Array.isArray(data.items)){
        log = [...(append?loadedLog:[]),...data.items.map(convert)];serverLog=true;nextCursor=data.nextCursor||null;
        source.textContent=CWSL.t("Bron: serveraudit · ")+currentCompany()+" · "+log.length+CWSL.t(" geladen gebeurtenissen. Een ontbrekende rol wordt als — weergegeven.");
      }else source.textContent=CWSL.t("Bron: lokale auditlog. De serveraudit kon niet worden geladen.");
    }catch(_){if(generation!==requestGeneration)return;source.textContent=CWSL.t("Bron: lokale auditlog. De serveraudit kon niet worden geladen.");}
  }
  if(generation!==requestGeneration)return;
  if(!source.textContent.startsWith('Bron: serveraudit')){serverLog=false;nextCursor=null;log=localFilter(log);}
  loadedLog=log;document.getElementById('auditMore').hidden=!nextCursor;
  const actions=document.getElementById('auditAction'),selected=actions.value;
  for(const name of [...new Set(log.map(eventName))].filter(Boolean).sort())if(![...actions.options].some(o=>o.value===name)){const o=document.createElement('option');o.value=name;o.textContent=actionLabels[name]||name;actions.appendChild(o);}actions.value=selected;
  log.forEach(r=>{
    const tr=document.createElement("tr");
    for(const value of [timestamp(r.ts),r.user,r.role,actionLabel(r)]){const td=document.createElement("td");td.textContent=text(value);tr.appendChild(td);}
    const details=document.createElement("td"),preview=document.createElement("div"),button=document.createElement("button");
    preview.className="audit-preview";preview.textContent=metadataText(r.meta);
    button.className="btn";button.textContent=CWSL.t("Details bekijken");button.type="button";
    button.setAttribute("aria-label",CWSL.t("Details van ")+actionLabel(r));button.addEventListener("click",event=>{event.stopPropagation();selectRow(r,tr,true);});
    details.append(preview,button);tr.appendChild(details);tr.addEventListener("click",()=>selectRow(r,tr,true));
    rows.appendChild(tr);
    if(rows.children.length===1)selectRow(r,tr);
  });
  if(!log.length){const tr=document.createElement("tr"),td=document.createElement("td");td.colSpan=5;td.textContent=CWSL.t("Er zijn nog geen auditregels beschikbaar.");tr.appendChild(td);rows.appendChild(tr);}
  refresh.disabled=false;
}
document.getElementById("refresh").addEventListener("click",()=>render());
document.getElementById('auditFilter').onclick=()=>render();
document.getElementById('auditQuery').addEventListener('keydown',e=>{if(e.key==='Enter')render();});
document.getElementById('auditMore').onclick=()=>render(true);
document.getElementById('auditExport').onclick=async()=>{
  const button=document.getElementById('auditExport');button.disabled=true;
  try{let log=loadedLog.slice();if(serverLog){log=[];const params=filters();params.set('limit','500');for(let pages=0;pages<100;pages++){const r=await fetch('/api/audit?'+params),data=await r.json();if(!r.ok||!data.ok)throw new Error(data.error||CWSL.t('Export is niet gelukt.'));log.push(...data.items.map(convert));if(!data.nextCursor)break;params.set('cursor',data.nextCursor);if(pages===99)throw new Error(CWSL.t('Meer dan 50.000 regels: verklein het datumfilter.'));}}
    const exportRows=[['Bedrijf','Tijd','Gebruiker','Rol','Handeling','Veld','Oud','Nieuw']];for(const row of log){const changes=changesFor(row);for(const change of changes.length?changes:[{}])exportRows.push([currentCompany(),timestamp(row.ts),row.user,row.role,actionLabel(row),change.path||'',change.oldMissing?'Niet aanwezig':typeof change.oldValue==='object'?metadataText(change.oldValue):change.oldValue??'',change.newMissing?'Verwijderd':typeof change.newValue==='object'?metadataText(change.newValue):change.newValue??'']);}UI.downloadCSV('cws-wijzigingshistorie.csv',exportRows);
  }catch(error){document.getElementById('auditSource').textContent=error.message;}finally{button.disabled=false;}
};
render();
