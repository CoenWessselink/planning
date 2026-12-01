/* CWS Planning R02: normalize legacy IDs on a detached read model.
   Rendering, keyboard selection and revision viewing must never change stored data. */
(function(){
  "use strict";
  const MARKER="v107-gantt-interaction-hydration-guard";
  const clone=value=>JSON.parse(JSON.stringify(value));

  function normalizePred(raw,idMap){
    return String(raw||"").split(/[;,]+/).map(x=>x.trim()).filter(Boolean).map(part=>{
      const match=part.match(/^(.+?)(FS|SS|FF|SF)([+-]\d+)?$/i);
      if(!match)return idMap.get(part)||part;
      return `${idMap.get(match[1].trim())||match[1].trim()}${match[2].toUpperCase()}${match[3]||""}`;
    }).join(";");
  }

  function normalizedCopy(source){
    const model=clone(source||{rows:[],sched:{}});
    if(!Array.isArray(model.rows))model.rows=[];
    const idMap=new Map(),seen=new Set();
    model.rows.forEach((row,index)=>{
      if(!row||typeof row!=="object")return;
      const oldId=String(row.id??""),base=oldId.trim()||`row-${index+1}`;
      let id=base,suffix=2;while(seen.has(id))id=`${base}-${suffix++}`;
      seen.add(id);if(!idMap.has(oldId))idMap.set(oldId,id);
      row.id=id;row.locked=Boolean(row.locked);
    });
    model.sched=Object.fromEntries(Object.entries(model.sched||{}).map(([id,sc])=>[idMap.get(id)||id,sc]));
    for(const row of model.rows){
      if(!row||typeof row!=="object")continue;
      if(row.parent!=null&&row.parent!=="")row.parent=idMap.get(String(row.parent))||String(row.parent);
      if(row.predecessor)row.predecessor=normalizePred(row.predecessor,idMap);
    }
    // Revision snapshots intentionally retain their exact stored content.
    return model;
  }

  function install(){
    const api=window.CWS?.gantt;
    if(!api?.getProjectGantt)return false;
    if(window.CWS.__v107GanttInteractionHydrationGuardInstalled)return true;
    const original=api.getProjectGantt;
    api.getProjectGantt=function(...args){return normalizedCopy(original.apply(this,args));};
    window.CWS.__v107GanttInteractionHydrationGuardInstalled=true;
    window.CWS.__v107GanttInteractionHydrationGuardMarker=MARKER;
    return true;
  }

  window.CWS_GanttHydration=Object.freeze({normalizedCopy});
  window.CWS_NormalizeGanttInteractions=install;
  if(!install())document.addEventListener("DOMContentLoaded",install,{once:true});
})();
