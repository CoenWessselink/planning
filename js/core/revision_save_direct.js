var CWSL = (typeof window!=="undefined"&&window.CWSLocale) || {t:s=>s,html:(s,...v)=>typeof s==="string"?s:s.reduce((a,p,i)=>a+(i?String(v[i-1]??""):"")+p,""),text:(s,...v)=>typeof s==="string"?s:s.reduce((a,p,i)=>a+(i?String(v[i-1]??""):"")+p,""),locale:()=>"nl-NL",get:()=>"nl",url:s=>s};
/* R02 revision bridge. Remote revision hydration is a detached read view.
   Business edits use the central save queue; local test sessions never contact
   revision endpoints and never merge server snapshots into their fixture. */
(function(){
  "use strict";
  const MARKER="r02-revision-readonly-local-isolation";
  const remoteRevisions=new Map(),postedRevisions=new Set(),pendingPosts=new Map();
  const modalRequests=new WeakMap(),frameState=new WeakMap();
  const clone=value=>JSON.parse(JSON.stringify(value??null));
  const esc=value=>String(value??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const localMode=()=>!!(window.CWS?.recovery?.isLocalTestMode?.()||window.CWS?.storageStatus?.localTestMode);
  function getFrameDoc(){try{return document.getElementById("appFrame")?.contentDocument||null;}catch(_){return null;}}
  function frameApi(doc=getFrameDoc()){try{return doc?.defaultView?.CWS_GanttFrameAPI||null;}catch(_){return null;}}
  function projectId(doc){return doc?.getElementById("projectSel")?.value||doc?.getElementById("mobileProjectSel")?.value||"";}
  function canWrite(){
    const user=window.CWS?.getCurrentUser?.();
    const context={projectId:projectId(getFrameDoc())};
    return (["admin","planner"].includes(String(user?.role||"").toLowerCase()) || window.CWS_ProjectAccess?.allowed?.("edit_planning",context)===true) && !!window.CWS?.hasPermission?.("edit_planning",context);
  }
  // A project planner can edit the scoped model. Publishing an immutable
  // revision and sharing the full snapshot require company-wide authority.
  function canPublish(){
    const current=window.CWS?.getCurrentUser?.();
    return canWrite()&&!localMode()&&current?.accessScope!=='projects'&&
      ['admin','planner'].includes(current?.role)&&!current.supportReadOnly&&
      !window.CWSCompany?.get?.()?.supportSession;
  }
  function isRevisionView(doc=getFrameDoc()){return !!frameApi(doc)?.getUi?.().revisionId;}
  function cleanSnapshot(snapshot){
    const clean=clone(snapshot||{});
    for(const key of ["capacity","gantt","hoursByDay","sourcesByDay","projectDeptHoursValidation"])delete clean[key];
    clean.meta={...(clean.meta||{}),capacityExcludedFromRevision:true,capacityRevisionIsolation:MARKER};
    return clean;
  }
  function cleanModel(model){
    const clean=clone(model||{});clean.rows=Array.isArray(clean.rows)?clean.rows:[];clean.sched=clean.sched&&typeof clean.sched==="object"&&!Array.isArray(clean.sched)?clean.sched:{};
    clean.revisions=(Array.isArray(clean.revisions)?clean.revisions:[]).filter(Boolean).map(rev=>({...rev,snapshot:cleanSnapshot(rev.snapshot)}));return clean;
  }
  function storedRevisions(id){return clone(window.CWS?.getState?.()?.ganttV2?.byProject?.[id]?.revisions||[]);}
  function visibleRevisions(id,base=storedRevisions(id)){
    const revisions=new Map(base.filter(r=>r?.id).map(r=>[String(r.id),r]));
    if(!localMode())for(const rev of remoteRevisions.get(historyKey(id))||[])revisions.set(String(rev.id),rev);
    return clone([...revisions.values()].sort((a,b)=>String(b.revisionDate||b.createdAt||"").localeCompare(String(a.revisionDate||a.createdAt||""))));
  }
  function showError(doc,error){
    const message=String(error?.message||error);
    if(window.CWS?.storageStatus)window.CWS.storageStatus.lastRevisionBridgeError={message,marker:MARKER};
    const body=doc?.getElementById("modalBody");
    if(body&&doc?.getElementById("modalBack")?.classList.contains("show")){
      let note=body.querySelector("[data-revision-error]");
      if(!note){note=doc.createElement("p");note.dataset.revisionError="true";note.setAttribute("role","alert");body.prepend(note);}
      note.textContent=message;
    }else window.UI?.toast?.(message,"warn");
  }
  const identity=()=>{
    const {companyId,email,supportSession}=window.CWSCompany?.get?.()||{};
    const user=window.CWS?.getCurrentUser?.()||{};
    return JSON.stringify([companyId,email||user.email,supportSession?.id,user.accessScope,user.role,user.projectGrants]);
  };
  const historyKey=id=>JSON.stringify([identity(),String(id)]);
  async function fetchRevisions(id,before){
    if(localMode())return null;
    const response=await fetch(`/api/revisions?projectId=${encodeURIComponent(id)}&limit=50${before?'&before='+before:''}`,{headers:{Accept:"application/json","Cache-Control":"no-cache"}});
    const data=await response.json().catch(()=>({}));
    if(localMode())return null; // A late shared response must not enter a test session.
    if(!response.ok||!data.ok)throw new Error(data.error||CWSL.text`Revisies laden mislukt (${response.status}).`);
    if(data.projectId!=null&&data.projectId!==id)throw new Error(CWSL.t("Revisie niet beschikbaar"));
    const nextBefore=data.nextBefore;
    if(nextBefore!=null&&(!Number.isSafeInteger(nextBefore)||nextBefore<=0||(before&&nextBefore>=before)))throw new Error(CWSL.t("Revisie niet beschikbaar"));
    const revisions=(Array.isArray(data.revisions)?data.revisions:[]).filter(r=>r?.id).map(rev=>({...rev,snapshot:cleanSnapshot(rev.snapshot),_durableRevision:true,_directSaved:true}));
    return {revisions,nextBefore};
  }
  async function postRevision(id,revision,archivePdf=null){
    if(localMode())return {ok:true,local:true,skipped:true};
    if(!canPublish()||isRevisionView())return {ok:false,error:"Deze planning is alleen-lezen."};
    if(!id||!revision?.id)return {ok:false,error:"Project of revisie ontbreekt."};
    const owner=identity(),key=JSON.stringify([owner,id,revision.id]);
    if(postedRevisions.has(key)||revision._directSaved||revision._durableRevision)return {ok:true,skipped:true};
    if(pendingPosts.has(key))return pendingPosts.get(key);
    const promise=(async()=>{
      const safe={...clone(revision),snapshot:cleanSnapshot(revision.snapshot)};
      if(!canPublish())return {ok:false,error:"De actieve werkomgeving of rechten zijn gewijzigd."};
      const response=await fetch("/api/revision-save",{method:"POST",headers:{"Content-Type":"application/json",Accept:"application/json",...(archivePdf?{"X-CWS-Revision-Pdf":"1"}:{})},body:JSON.stringify({projectId:String(id),revision:safe,...(archivePdf?{archivePdf}:{})})});
      const data=await response.json().catch(()=>({}));
      if(!response.ok||!data.ok)throw Object.assign(new Error(data.error||CWSL.text`Revisie opslaan mislukt (${response.status}).`),{code:data.code,details:data.details});
      if(!localMode()&&owner===identity()){
        postedRevisions.add(key);
        const existing=remoteRevisions.get(historyKey(id))||[];
        remoteRevisions.set(historyKey(id),[...existing.filter(r=>String(r.id)!==String(safe.id)),{...safe,revNo:data.revNo||safe.revNo,sequence:data.sequence??safe.sequence,_directSaved:true,_durableRevision:true}]);
      }
      return {ok:true,data};
    })();
    pendingPosts.set(key,promise);try{return await promise;}finally{pendingPosts.delete(key);}
  }
  async function postProjectGantt(id,model,reason="gantt-save"){
    if(localMode())return {ok:true,local:true,skipped:true};
    if(!canWrite())return {ok:false,error:"Geen schrijfrechten voor Gantt."};
    if(!id||!model)return {ok:false,error:"Project ontbreekt."};
    if(typeof window.CWS?.persistNow!=="function")throw new Error(CWSL.t("Centrale opslag is niet beschikbaar."));
    const saved=await window.CWS.persistNow(`revision-bridge:${reason}`);
    if(localMode())return {ok:true,local:true};
    if(saved!==true||window.CWS.storageStatus?.unsynced)throw new Error(window.CWS.storageStatus?.lastError||CWSL.t("De wijziging is nog niet opgeslagen."));
    return {ok:true,projectId:id,version:Number(window.CWS.getRemoteVersion?.()||0),centralized:true,marker:MARKER};
  }
  function renderRows(doc,revisions,nextBefore){
    const body=doc?.getElementById("modalBody");if(!body||!doc.getElementById("modalBody")?.querySelector("table.revision-table tbody"))return;
    const tbody=body.querySelector("table.revision-table tbody");if(!tbody)return;
    const edit=canWrite();
    tbody.innerHTML=revisions.length?revisions.map(rev=>CWSL.html`<tr data-rev="${esc(rev.id)}"><td><b>${esc(rev.revNo||"—")}</b></td><td>${esc(rev.revisionDate||"—")}</td><td>${esc(rev.status||"—")}</td><td>${esc(rev.description||rev.note||"")}</td><td>${esc(String(rev.createdAt||"").slice(0,10)||"—")}</td><td class="actions"><button class="btn" data-r02-rev-action="view">Bekijken</button> <button class="btn" data-r02-rev-action="print">Print</button> ${rev.sequence&&!localMode()?'<button class="btn" data-r02-rev-action="compare">'+esc(({en:"Compare",de:"Vergleichen"})[CWSL.get?.()]||"Vergelijken")+'</button>':""} ${canPublish()&&window.CWSRevisionSharing?CWSL.html`<button class="btn" data-r02-rev-action="share">Delen</button>`:""} ${edit?CWSL.html`<button class="btn primary" data-r02-rev-action="restore">Zet live</button>`:""}</td></tr>`).join(""):CWSL.html('<tr class="empty-row"><td colspan="6">Nog geen revisies opgeslagen.</td></tr>');
    if(nextBefore&&!localMode()){
      const tr=doc.createElement('tr'),cell=doc.createElement('td'),more=doc.createElement('button');
      cell.colSpan=6;more.type='button';more.className='btn';
      more.textContent=({en:'Load older revisions',de:'Ältere Revisionen laden'})[CWSL.get?.()]||'Oudere revisies laden';
      const owner=identity(),project=projectId(doc);
      more.onclick=async()=>{
        if(more.disabled||localMode()||owner!==identity()||project!==projectId(doc))return;
        more.disabled=true;
        try{await hydrateRevisionModal('older',nextBefore);}
        finally{more.disabled=false;}
      };
      cell.append(more);tr.append(cell);tbody.append(tr);
    }
  }
  async function hydrateRevisionModal(reason="manual",before=null){
    const doc=getFrameDoc(),id=projectId(doc);
    if(!doc||!id||!doc.getElementById("modalBack")?.classList.contains("show")||!doc.getElementById("modalBody")?.querySelector("table.revision-table tbody"))return;
    const beganLocal=localMode(),owner=identity();
    const pending=modalRequests.get(doc);if(pending?.id===id&&pending.owner===owner&&pending.beganLocal===beganLocal)return pending.promise;
    const promise=(async()=>{
      try{
        let nextBefore=null;
        if(!beganLocal){
          const page=await fetchRevisions(id,before);
          if(!page||owner!==identity()||localMode()||doc!==getFrameDoc()||id!==projectId(doc))return;
          nextBefore=page.nextBefore;
          const existing=before?remoteRevisions.get(historyKey(id))||[]:[];
          remoteRevisions.set(historyKey(id),[...existing,...page.revisions]);
        }
        if(localMode()!==beganLocal||doc!==getFrameDoc()||id!==projectId(doc))return;
        if(doc.getElementById("modalBack")?.classList.contains("show"))renderRows(doc,visibleRevisions(id),nextBefore);
        if(window.CWS?.storageStatus)window.CWS.storageStatus.lastRevisionModalRead={projectId:id,count:visibleRevisions(id).length,reason,local:beganLocal,marker:MARKER};
      }catch(error){showError(doc,error);}
    })();
    modalRequests.set(doc,{id,owner,beganLocal,promise});try{return await promise;}finally{if(modalRequests.get(doc)?.promise===promise)modalRequests.delete(doc);}
  }
  async function runAction(action,id,revId,doc=getFrameDoc()){
    if(!["view","print","restore","share","compare"].includes(action))return {ok:false};
    if(action==="restore"&&!canWrite())return {ok:false,error:"Deze planning is alleen-lezen."};
    const revision=visibleRevisions(id).find(r=>String(r.id)===String(revId));if(!revision)return {ok:false,error:"Revisie niet gevonden."};
    if(action==="compare"){if(!revision.sequence||localMode())return {ok:false};await window.CWSCompareRevision(doc,id,revision,visibleRevisions(id));return {ok:true};}
    if(action==="share"){if(!canPublish())return {ok:false};window.CWSRevisionSharing?.open(doc,id,revision);return {ok:true};}
    const api=frameApi(doc);
    if(action==="view"||action==="print"){
      api?.closeModal?.();api?.setRevisionId?.(revision.id);
      if(action==="print")api?.printA3?.();
      return {ok:true,readOnly:true};
    }
    if(!window.confirm(CWSL.text`Revisie ${revision.revNo||""} als live planning herstellen? De bestaande live planning wordt vervangen. Revisies blijven bewaard.`))return {ok:false,cancelled:true};
    const beganLocal=localMode();
    if(!canWrite())return {ok:false,error:"Uw schrijfrechten zijn gewijzigd."};
    const next=clone(window.CWS.gantt.getProjectGantt(id));
    next.rows=clone(revision.snapshot?.rows||[]);
    next.sched=clone(revision.snapshot?.sched||{});
    api?.setRevisionId?.(null);
    const result=window.CWS.gantt.saveProjectGantt(id,next,{action:"gantt_revision_restore",projectId:id,revisionId:revId});
    if(result?.ok===false)return result;
    const saved=await postProjectGantt(id,next,`revision-${action}`);if(saved?.ok===false)return saved;
    api?.closeModal?.();api?.render?.();return {ok:true,local:beganLocal};
  }
  function installGanttBridge(){
    const api=window.CWS?.gantt;if(!api?.getProjectGantt||!api?.saveProjectGantt)return false;
    if(api.__r02RevisionBridge)return true;
    const read=api.getProjectGantt,save=api.saveProjectGantt;
    api.getProjectGantt=function(id,...args){const model=clone(read.call(this,id,...args)||{rows:[],sched:{}});model.revisions=visibleRevisions(id,model.revisions||[]);return model;};
    api.saveProjectGantt=function(id,model,meta={}){
      if(!canWrite()||isRevisionView())return {ok:false,errors:["Deze planning is alleen-lezen."]};
      const before=new Set(storedRevisions(id).map(r=>String(r.id))),clean=cleanModel(model);
      const result=save.call(this,id,clean,meta);if(result?.ok===false||localMode())return result;
      const publish=clean.revisions.filter(revision=>!before.has(String(revision.id))&&!revision._durableRevision&&!revision._directSaved);
      for(const revision of publish)void postRevision(id,revision).catch(error=>showError(getFrameDoc(),error));
      // Only a store that has accepted and scheduled the edit can defer this
      // bridge. Revision publication and explicit saves still flush immediately.
      if(result?.deferred && !publish.length && ["gantt_task_moved","gantt_task_resized"].includes(meta.action))return result;
      void postProjectGantt(id,clean,meta.action||"gantt-save").catch(error=>showError(getFrameDoc(),error));return result;
    };
    api.__r02RevisionBridge=true;api.__v126DurableBridgeInstalled=true;api.__v126DurableBridgeMarker=MARKER;return true;
  }
  function installFrameHooks(){
    const doc=getFrameDoc(),api=frameApi(doc);if(!doc||!api||frameState.has(doc))return;
    const state={open:false,projectId:""};frameState.set(doc,state);
    doc.addEventListener("click",event=>{
      const button=event.target?.closest?.("button[data-r02-rev-action],button[data-d1-rev-action],button[data-rev-action]");if(!button)return;
      event.preventDefault();event.stopPropagation();
      const action=button.dataset.r02RevAction||button.dataset.d1RevAction||button.dataset.revAction,id=projectId(doc),revisionId=button.closest("tr[data-rev]")?.dataset.rev;
      if(!id||!revisionId)return;
      void runAction(action,id,revisionId,doc).then(result=>{if(result?.error)showError(doc,result.error);}).catch(error=>showError(doc,error));
    },true);
    const inspect=()=>{
      const opened=!!doc.getElementById("modalBack")?.classList.contains("show")&&!!doc.getElementById("modalBody")?.querySelector("table.revision-table tbody");
      const id=projectId(doc),fresh=opened&&(!state.open||state.projectId!==id);state.open=opened;state.projectId=id;
      if(fresh)void hydrateRevisionModal("open");
    };
    const modal=doc.getElementById("modalBack");
    if(modal&&typeof MutationObserver!=="undefined"){
      const observer=new MutationObserver(inspect);observer.observe(modal,{attributes:true,attributeFilter:["class"]});
      doc.defaultView?.addEventListener?.("pagehide",()=>observer.disconnect(),{once:true});
    }
    doc.addEventListener("click",event=>{if(event.target?.closest?.("#revisionsBtn"))Promise.resolve().then(inspect);});
    // Reading, selecting or opening a generated preview never materializes it.
    // Native edit commits own the first saved model and project status change.
    inspect();
  }
  function install(){installGanttBridge();installFrameHooks();}
  window.CWS_SaveRevisionDirect=postRevision;
  window.CWS_HydrateRevisionModalFromD1=hydrateRevisionModal; // Compatibility with existing integrations.
  window.CWS_DirectProjectGanttSave=postProjectGantt;
  window.CWS_RevisionBridge=Object.freeze({install,hydrate:hydrateRevisionModal,runAction,canWrite,canPublish});
  document.getElementById("appFrame")?.addEventListener("load",install);
  document.addEventListener("DOMContentLoaded",install,{once:true});
  install();
})();
