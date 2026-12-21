var CWSL = (typeof window!=="undefined"&&window.CWSLocale) || {t:s=>s,html:(s,...v)=>typeof s==="string"?s:s.reduce((a,p,i)=>a+(i?String(v[i-1]??""):"")+p,""),text:(s,...v)=>typeof s==="string"?s:s.reduce((a,p,i)=>a+(i?String(v[i-1]??""):"")+p,""),locale:()=>"nl-NL",get:()=>"nl",url:s=>s};
/* Pure, shared project removal model. No browser storage or network side effects. */
(function(root){
  "use strict";
  const clone=value=>JSON.parse(JSON.stringify(value));
  const retention=30*24*60*60*1000;
  // Pre-R15 recovery copies had no advertised deadline. Do not silently drop
  // them at rollout. New copies always expire 30 days after their deletion.
  const legacyGraceStart=Date.parse("2026-12-21T23:00:00Z");
  function deadline(record){
    const time=Date.parse(record?.deletedAt);
    if(!Number.isFinite(time))return NaN;
    return (record.retentionDays===30?time:Math.max(time,legacyGraceStart))+retention;
  }
  const expired=(record,now=Date.now())=>record?.expired===true || deadline(record)<=now;
  // Reserve the identity after expiry. Reassigning it would reactivate any
  // access grants, file links and revision references for a different project.
  function expireCopies(state,now=Date.now()){
    let changed=false;
    for(const [id,record] of Object.entries(state?.projectTrash||{})){
      if(!record?.expired&&safeKey(id)&&expired(record,now)){
        state.projectTrash[id]={id,deletedAt:record.deletedAt,expired:true};
        changed=true;
      }
    }
    return changed;
  }
  const at=(obj,path)=>path.reduce((v,k)=>v?.[k],obj);
  const put=(obj,path,value)=>{let item=obj;path.slice(0,-1).forEach(key=>{item[key]=item[key]||{};item=item[key];});item[path.at(-1)]=value;};
  const same=(a,b)=>{if(a===b)return true;if(!a||!b||typeof a!=="object"||typeof b!=="object")return false;if(Array.isArray(a)!==Array.isArray(b))return false;const keys=Object.keys(a);return keys.length===Object.keys(b).length&&keys.every(k=>Object.hasOwn(b,k)&&same(a[k],b[k]));};
  const contains=(target,source)=>{if(source===target)return true;if(source===null||typeof source!=="object"||target===null||typeof target!=="object")return false;if(Array.isArray(source))return Array.isArray(target)&&source.length===target.length&&source.every((v,i)=>contains(target[i],v));return Object.keys(source).every(k=>Object.hasOwn(target,k)&&contains(target[k],source[k]));};
  const projectOf=row=>String(row?.projectId ?? row?.project_id ?? row?.project ?? "");
  const arrayPaths=state=>{
    const paths=[["projects","deptHours"],["planningAssignments"],["transport","trips"],["projectOverview","taskProgressHistory"]];
    for(const group of [["allocations","byWeek"],["projectPlanning","byWeek"]])for(const key of Object.keys(at(state,group)||{}))paths.push([...group,key]);
    for(const key of Object.keys(state.planbord?.byDeptWeek||{}))paths.push(["planbord","byDeptWeek",key,"rows"]);
    return paths;
  };
  const objectPaths=[["ganttV2","byProject"],["tasks","byProject"],["projectOverview","notesByProject"],["projectOverview","statusByProject"],["projectOverview","progressByProject"],["projectOverview","feedbackByProject"],["projectOverview","updatedAtByProject"]];
  function capture(state,id){
    const project=state.projects?.byId?.[id];if(!project)return null;
    const members=[];
    for(const base of objectPaths){const path=[...base,id];const value=at(state,path);if(value!==undefined)members.push({path,kind:"object",value:clone(value)});}
    for(const path of arrayPaths(state)){const list=at(state,path);if(!Array.isArray(list))continue;const rows=list.filter(row=>projectOf(row)===id);if(rows.length)members.push({path,kind:"rows",value:clone(rows)});}
    return {project:clone(project),position:Math.max(0,state.projects.order.indexOf(id)),members};
  }
  function remove(state,id,actor=""){
    const snapshot=capture(state,id);if(!snapshot)throw new Error(CWSL.t("Project is niet meer aanwezig."));
    state.projectTrash=state.projectTrash||{};
    if(state.projectTrash[id])throw new Error(CWSL.t("Er bestaat al een herstelkopie met dezelfde projectidentiteit."));
    state.projectTrash[id]={id,deletedAt:new Date().toISOString(),retentionDays:30,deletedBy:actor,...snapshot};
    delete state.projects.byId[id];state.projects.order=state.projects.order.filter(key=>String(key)!==id);
    for(const member of snapshot.members){if(member.kind==="rows")put(state,member.path,at(state,member.path).filter(row=>projectOf(row)!==id));else{const parent=at(state,member.path.slice(0,-1));if(parent)delete parent[member.path.at(-1)];}}
    if(state.ganttV2?.expanded)delete state.ganttV2.expanded[id];
    for(const key of ["activeProjectId","lastProjectId"])if(state.ui?.[key]===id)state.ui[key]="";
    if(state.ui?.globalSearchTarget?.projectId===id)delete state.ui.globalSearchTarget;
    return snapshot;
  }
  const safeKey=key=>typeof key==="string" && key.length>0 && !["__proto__","prototype","constructor"].includes(key);
  function validMember(member,id){
    const path=member?.path;
    if(!Array.isArray(path)||!path.every(safeKey))return false;
    if(member.kind==="object")return objectPaths.some(base=>same(path,[...base,id]));
    if(member.kind!=="rows"||!Array.isArray(member.value)||member.value.some(row=>projectOf(row)!==id))return false;
    if([["projects","deptHours"],["planningAssignments"],["transport","trips"],["projectOverview","taskProgressHistory"]].some(base=>same(path,base)))return true;
    return (path.length===3&&["allocations","projectPlanning"].includes(path[0])&&path[1]==="byWeek") ||
      (path.length===4&&path[0]==="planbord"&&path[1]==="byDeptWeek"&&path[3]==="rows");
  }
  function validRecord(record,id){
    return safeKey(id)&&record&&typeof record.project==="object"&&!Array.isArray(record.project)&&record.project!==null&&
      String(record.project.id||id)===id&&Array.isArray(record.members)&&record.members.every(member=>validMember(member,id))&&
      new Set(record.members.map(member=>JSON.stringify(member.path))).size===record.members.length;
  }
  function available(record,id,now=Date.now()){
    return validRecord(record,id)&&Number.isFinite(deadline(record))&&!expired(record,now);
  }
  function recoverableProjectCount(state){
    return Object.entries(state?.projectTrash||{}).filter(([id,record])=>!Object.hasOwn(state?.projects?.byId||{},id)&&available(record,id)).length;
  }
  function expiredSince(state,since){
    return Object.entries(state?.projectTrash||{}).filter(([id,record])=>!Object.hasOwn(state?.projects?.byId||{},id)&&
      safeKey(id)&&record?.id===id&&expired(record)&&Date.parse(record.deletedAt)>=Date.parse(since)).length;
  }
  function restore(state,id){
    const record=state.projectTrash?.[id];
    if(expired(record))throw new Error(({en:"The 30-day recovery period has expired.",de:"Die Wiederherstellungsfrist von 30 Tagen ist abgelaufen."})[CWSL.get()]||"De hersteltermijn van 30 dagen is verstreken.");
    if(!record?.project)throw new Error(CWSL.t("Herstelkopie is niet meer aanwezig."));
    if(!available(record,id))throw new Error(CWSL.t("De herstelkopie bevat ongeldige of onbekende projectgegevens."));
    if(Object.hasOwn(state.projects.byId,id))throw new Error(CWSL.t("Er bestaat al een actief project met dezelfde identiteit."));
    const number=String(record.project.nr||"").trim();
    if(number&&Object.values(state.projects.byId).some(p=>String(p.nr||"").trim()===number))throw new Error(CWSL.t("Het projectnummer is inmiddels in gebruik. Kies eerst een ander nummer voor dat project."));
    // Validate every member first: an imported recovery record cannot redirect a write,
    // overwrite another project or leave a partial restore after a later collision.
    for(const member of record.members){
      const existing=at(state,member.path);
      if(member.kind==="object"&&existing!==undefined&&!same(existing,member.value))throw new Error(CWSL.t("Herstellen zou bestaande projectgegevens overschrijven."));
      if(member.kind==="rows"){
        if(existing!==undefined&&!Array.isArray(existing))throw new Error(CWSL.t("De bestemming voor gekoppelde rijen is ongeldig."));
        const identities=new Map();
        for(const row of [...(existing||[]),...member.value]){
          const rowId=String(row?.id||row?.rowId||"");if(!rowId)continue;
          if(identities.has(rowId)&&!same(identities.get(rowId),row))throw new Error(CWSL.t("Een gekoppelde rij gebruikt inmiddels een bestaande identiteit. Herstellen is afgebroken."));
          identities.set(rowId,row);
        }
      }
    }
    state.projects.byId[id]=clone(record.project);state.projects.order.splice(Math.min(Math.max(0,Number(record.position)||0),state.projects.order.length),0,id);
    for(const member of record.members){if(member.kind==="rows"){const existing=at(state,member.path)||[];put(state,member.path,[...existing,...clone(member.value).filter(row=>!existing.some(other=>same(other,row)))]);}else put(state,member.path,clone(member.value));}
    delete state.projectTrash[id];return record;
  }
  function isRecoverableRemoval(current,incoming){
    if(!current?.projects?.byId||!incoming?.projects?.byId)return false;
    const lost=Object.keys(current.projects.byId).filter(id=>!Object.hasOwn(incoming.projects.byId,id));
    if(!lost.length)return false;
    for(const id of lost){
      const expected=capture(current,id),saved=incoming.projectTrash?.[id];
      if(!available(saved,id)||!contains(saved.project,expected.project))return false;
      for(const member of expected.members){const found=saved.members?.find(item=>same(item.path,member.path)&&item.kind===member.kind);if(!found||!contains(found.value,member.value))return false;}
    }
    // A project deletion cannot excuse a simultaneous loss of another project's tasks.
    for(const [id,model] of Object.entries(current.ganttV2?.byProject||{})){
      if(lost.includes(id))continue;
      const next=incoming.ganttV2?.byProject?.[id];
      if((model?.rows||[]).some(row=>!(next?.rows||[]).some(n=>String(n.id)===String(row.id))))return false;
    }
    return true;
  }
  root.CWS_ProjectLifecycleModel={capture,remove,restore,isRecoverableRemoval,recoverableProjectCount,deadline,expired,available,expireCopies,expiredSince};
})(globalThis);
