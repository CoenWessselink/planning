(function(){
  "use strict";
  const allowed=()=>CWS.hasPermission("edit_projects");
  const model=globalThis.CWS_ProjectLifecycleModel;
  function impact(id){
    const snapshot=model.capture(CWS.getState(),String(id));if(!snapshot)return null;
    const count=path=>(snapshot.members.find(m=>m.path.join(".")===path)?.value||[]).length;
    const gantt=snapshot.members.find(m=>m.path[0]==="ganttV2")?.value;
    return {project:snapshot.project,tasks:(gantt?.rows||[]).length,revisions:(gantt?.revisions||[]).length,hourRows:count("projects.deptHours"),assignments:count("planningAssignments"),trips:count("transport.trips"),linkedRows:snapshot.members.filter(m=>m.kind==="rows").reduce((n,m)=>n+m.value.length,0)};
  }
  function remove(id){
    if(!allowed())return {ok:false,errors:["U heeft geen rechten om projecten te verwijderen."]};
    const key=String(id);return CWS.mutate("project_removed",{projectId:key},draft=>{model.remove(draft,key,CWS.getCurrentUser().email);});
  }
  function restore(id){
    if(!allowed())return {ok:false,errors:["U heeft geen rechten om projecten te herstellen."]};
    return CWS.mutate("project_restored",{projectId:String(id)},draft=>{model.restore(draft,String(id));});
  }
  function setStatus(id,status){
    if(!allowed())return {ok:false,errors:["U heeft geen rechten om de projectstatus te wijzigen."]};
    const key=String(id),before=CWS.projectStatus.statusFor(CWS.getState(),key);
    return CWS.mutate("project_status_changed",{projectId:key,from:before,to:status},draft=>{CWS.projectStatus.setManualStatus(draft,key,status);});
  }
  CWS.projects={impact,remove,restore,setStatus,canEdit:allowed,deleted:()=>Object.values(CWS.getState().projectTrash||{}).sort((a,b)=>String(b.deletedAt).localeCompare(String(a.deletedAt)))};
})();
