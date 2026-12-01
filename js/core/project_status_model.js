/* Project lifecycle status; task progress and historical snapshots stay separate. */
(function(root){
  "use strict";
  const PENDING="In te plannen", PLANNED="Ingepland", DONE="Gereed";
  const values=Object.freeze([PENDING,PLANNED,DONE]);
  const colors=Object.freeze({
    [PENDING]:Object.freeze({background:"#fff4d9",text:"#815800",dot:"#d99a16"}),
    [PLANNED]:Object.freeze({background:"#e5efff",text:"#1758a8",dot:"#3678c8"}),
    [DONE]:Object.freeze({background:"#e0f3ec",text:"#176246",dot:"#269568"})
  });
  const text=value=>String(value??"").trim();
  const token=value=>text(value).toLocaleLowerCase("nl-NL");
  const isComplete=value=>token(value)===token(DONE);
  const projectOf=(state,id)=>state?.projects?.byId?.[String(id)];
  const validPhase=row=>row&&typeof row==="object"&&text(row.id)!==""&&["summary","phase"].includes(token(row.type));

  function hasPlannedPhases(state,id){
    const model=state?.ganttV2?.byProject?.[String(id)];
    // An explicitly empty live model takes precedence over old task packs. A
    // template, rendered preview or saved revision is never a live phase.
    if(model&&typeof model==="object"){
      return model._previewOnly!==true&&Array.isArray(model.rows)&&model.rows.some(validPhase);
    }
    const pack=state?.tasks?.byProject?.[String(id)];
    if(pack?.source==="excel-import")return false;
    const phases=pack?.phases;
    return Array.isArray(phases)&&phases.some(phase=>phase&&typeof phase==="object"&&text(phase.id)!=="");
  }
  function activeStatus(state,id){return hasPlannedPhases(state,id)?PLANNED:PENDING;}
  function statusFor(state,id){
    const project=projectOf(state,id);
    if(isComplete(project?.status))return DONE;
    if(hasPlannedPhases(state,id))return PLANNED;
    // Explicit, previously stored planned projects may use a legacy/imported
    // planning structure. Do not silently downgrade those on load.
    return token(project?.status)===token(PLANNED)?PLANNED:PENDING;
  }
  function normalize(state){
    const changed=[];
    for(const [id,project] of Object.entries(state?.projects?.byId||{})){
      if(!project||typeof project!=="object"||Array.isArray(project))continue;
      const status=statusFor(state,id);
      if(project.status!==status){project.status=status;changed.push(id);}
    }
    return changed;
  }
  function matchesTab(state,id,tab="Alle"){
    if(!projectOf(state,id))return false;
    const status=statusFor(state,id);
    return tab==="Alle"?status!==DONE:status===tab;
  }
  function manualOptions(state,id){
    const current=statusFor(state,id);
    return [current===DONE?activeStatus(state,id):current,DONE];
  }
  function setManualStatus(state,id,status){
    const project=projectOf(state,id);
    if(!project)throw new Error("Project is niet meer aanwezig.");
    if(!values.includes(status)||!manualOptions(state,id).includes(status)){
      throw new Error("De actieve projectstatus volgt de opgeslagen fasen in de Gantt. Kies Gereed om het project af te ronden.");
    }
    project.status=status;
    return status;
  }
  function preserveCompletion(current,next){
    for(const [id,project] of Object.entries(current?.projects?.byId||{})){
      const restored=projectOf(next,id);
      if(restored&&isComplete(project?.status))restored.status=DONE;
    }
    return next;
  }
  root.CWS_ProjectStatusModel=Object.freeze({PENDING,PLANNED,DONE,values,colors,isComplete,hasPlannedPhases,activeStatus,statusFor,normalize,matchesTab,manualOptions,setManualStatus,preserveCompletion});
})(globalThis);
