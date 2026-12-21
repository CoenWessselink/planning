(function(){
  "use strict";
  const allowed=()=>{
    const user=CWS.getCurrentUser();
    return !!(user&&["admin","planner"].includes(user.role)&&user.accessScope!=="projects"&&!user.supportReadOnly&&
      !window.CWSCompany?.get?.()?.supportSession&&CWS.hasPermission("edit_projects"));
  };
  const model=globalThis.CWS_ProjectLifecycleModel;
  const t=(nl,en,de)=>({en,de}[CWSL.get()]||nl);
  function impact(id){
    if(!allowed())return null;
    const state=CWS.getState(),snapshot=model.capture(state,String(id));if(!snapshot)return null;
    const count=path=>(snapshot.members.find(m=>m.path.join(".")===path)?.value||[]).length;
    const gantt=snapshot.members.find(m=>m.path[0]==="ganttV2")?.value;
    const legacy=snapshot.members.find(m=>m.path[0]==="tasks")?.value;
    const rows=gantt?.rows||legacy?.phases?.flatMap(phase=>phase.tasks||[])||[];
    const tasks=rows.filter(row=>row&&!["phase","summary"].includes(row.type));
    const resources=new Set();
    function link(value){
      if(value!=null&&String(value).trim())resources.add(String(value).trim());
    }
    function collect(row){
      for(const field of ["resourceId","resId","employeeId","machineId","equipmentId","vehicleId"])link(row[field]);
      for(const field of ["employeeIds","teamIds","equipmentIds","toolIds","vehicleIds","workspaceIds","resourceIds"])
        if(Array.isArray(row[field]))row[field].forEach(link);
      if(Array.isArray(row.resourceBookings))row.resourceBookings.forEach(booking=>link(booking?.resourceId));
    }
    rows.filter(Boolean).forEach(collect);
    for(const entry of snapshot.members)if(entry.kind==="rows")entry.value.forEach(collect);
    return {project:snapshot.project,tasks:tasks.length,resources:[...resources],revisions:(gantt?.revisions||[]).length,
      hourRows:count("projects.deptHours"),assignments:count("planningAssignments"),trips:count("transport.trips"),
      linkedRows:snapshot.members.filter(m=>m.kind==="rows").reduce((n,m)=>n+m.value.length,0)};
  }
  function deletionDetails(impacts){
    const ids=new Set(impacts.map(item=>String(item.id)));
    const resources=new Set(impacts.flatMap(item=>item.impact.resources));
    const tasks=impacts.reduce((sum,item)=>sum+item.impact.tasks,0);
    const trips=impacts.reduce((sum,item)=>sum+item.impact.trips,0);
    // Same allocation as Capacity: a manual replacement consumes the linked
    // Gantt source, project budgets and summary rows are not additive.
    const hours=CWS.gantt.dailyFacts(CWS.getState(),{recalculate:true})
      .reduce((sum,fact)=>sum+(ids.has(fact.projectId)?fact.hours:0),0);
    const labels=[
      [t("Taken","Tasks","Aufgaben"),tasks],
      [t("Gekoppelde resources","Linked resources","Zugeordnete Ressourcen"),resources.size],
      [t("Ingeplande uren","Scheduled hours","Geplante Stunden"),hours]
    ];
    if(trips)labels.push([t("Ritten","Trips","Fahrten"),trips]);
    return labels.map(([label,value])=>label+" · "+value.toLocaleString(CWSL.locale(),{maximumFractionDigits:2})).join("\n")+
      "\n\n"+t("Je kunt de planning, uren en ritten 30 dagen herstellen via ‘Verwijderde projecten’.",
        "You can restore the schedule, hours and trips for 30 days under Deleted projects.",
        "Plan, Stunden und Fahrten lassen sich 30 Tage lang unter „Gelöschte Projekte“ wiederherstellen.");
  }
  function deleted(){
    if(!allowed())return [];
    const state=CWS.getState();
    return Object.entries(state.projectTrash||{}).filter(([id,record])=>!state.projects?.byId?.[id]&&model.available(record,id))
      .map(([id,record])=>({...record,id,expiresAt:model.deadline(record)}))
      .sort((a,b)=>a.expiresAt-b.expiresAt);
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
  CWS.projects={impact,deletionDetails,remove,restore,setStatus,canEdit:allowed,deleted};
})();
