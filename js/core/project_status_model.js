var CWSL = (typeof window!=="undefined"&&window.CWSLocale) || {t:s=>s,html:(s,...v)=>typeof s==="string"?s:s.reduce((a,p,i)=>a+(i?String(v[i-1]??""):"")+p,""),text:(s,...v)=>typeof s==="string"?s:s.reduce((a,p,i)=>a+(i?String(v[i-1]??""):"")+p,""),locale:()=>"nl-NL",get:()=>"nl",url:s=>s};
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
  const validDate=value=>{
    const iso=text(value);if(!/^\d{4}-\d{2}-\d{2}$/.test(iso))return false;
    const date=new Date(iso+"T00:00:00Z");
    return Number.isFinite(date.getTime())&&date.toISOString().slice(0,10)===iso;
  };
  function hasSavedTaskRange(model){
    // Older saves could retain _previewOnly after editing a real planning.
    // A generated preview has dates too, so require an explicit saved range
    // attached to an actual task, rather than a loose schedule or revision.
    return model.rows.some(row=>{
      if(!row||token(row.type)!=="task"||text(row.id)==="")return false;
      const sc=model.sched?.[row.id];
      return sc?.explicitRange===true&&validDate(sc.start)&&validDate(sc.end)&&sc.start<=sc.end;
    });
  }

  function hasPlannedPhases(state,id){
    const model=state?.ganttV2?.byProject?.[String(id)];
    // An explicitly empty live model takes precedence over old task packs. A
    // template, rendered preview or saved revision is never a live phase.
    if(model&&typeof model==="object"){
      return Array.isArray(model.rows)&&model.rows.some(validPhase)&&
        (model._previewOnly!==true||hasSavedTaskRange(model));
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
    if(!project)throw new Error(CWSL.t("Project is niet meer aanwezig."));
    if(!values.includes(status)||!manualOptions(state,id).includes(status)){
      throw new Error(CWSL.t("De actieve projectstatus volgt de opgeslagen fasen in de Gantt. Kies Gereed om het project af te ronden."));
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
