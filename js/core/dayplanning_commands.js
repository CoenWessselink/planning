/* Eager planning commands. Dialog UI consumes this same authority after loading. */
(() => {
  'use strict';
  const L=window.CWSLocale||{t:s=>s,locale:()=> 'nl-NL'},t=(s,v)=>L.t(s,v);
  const C=()=>window.CWS||window.parent?.CWS, M=()=>window.CWS_DayPlanningModel, B=()=>window.CWS_DayPlanningBoard;
  const state=()=>C().getState(), clone=v=>JSON.parse(JSON.stringify(v));
  const uid=prefix=>`${prefix}_${crypto.randomUUID?.()||Date.now().toString(36)+Math.random().toString(36).slice(2)}`;
  const canEdit=dept=>window.CWS_InteractivePlanning?.canEditDepartment?.(dept,state())||false;
  const canManageEmployees=()=>!!C().hasPermission?.('admin_settings');
  const canManage=()=>['admin','planner'].includes(C().getCurrentUser?.()?.role)&&!!(C().hasPermission?.('edit_planning')||C().hasPermission?.('admin_settings'));
  async function persist(reason,validateMerged){
    const saved=validateMerged ? await C().retryRemoteSave(reason,validateMerged) : await C().persistNow?.(reason);
    if(saved===false||saved?.ok===false||C().hasPendingChanges?.())throw new Error(C().storageStatus?.lastError||t('De wijziging is lokaal bewaard, maar nog niet centraal bevestigd. Probeer opnieuw op te slaan.'));
  }
  async function persistItems(items, reason, removeIds, compare) {
    const verifyMerge=merged=>{
      const check=M().validate(merged,items,{replacingIds:items.map(item=>item.id),removeIds});
      if(!check.ok) throw new Error(check.errors.map(error=>error.message).join('\n'));
    };
    await persist(reason,compare ? verifyMerge : null);
    B()?.refresh?.();
  }
  async function saveItems(items,{reason='dayplanning_assignment_updated',removeIds=[],compare=false,onStaged}={}){
    for(const a of items)if(!canEdit(a.departmentId))throw new Error(t('Je hebt geen bewerkrechten voor deze afdeling.'));
    const existing=M().list(state());for(const id of removeIds){const a=existing.find(x=>x.id===id);if(!a||!canEdit(a.departmentId))throw new Error(t('Je hebt geen bewerkrechten voor deze afdeling.'));}
    const result=C().mutate(reason,{assignmentIds:items.map(x=>x.id),removeIds},draft=>{const applied=M().applyToDraft(draft,items,{replacingIds:items.map(x=>x.id),removeIds});if(!applied.ok)throw new Error(applied.errors.map(e=>e.message).join('\n'));return draft;});
    if(result?.ok===false)throw new Error(result.errors?.join('\n')||t('Opslaan is niet gelukt.'));
    onStaged?.();
    await persistItems(items,reason,removeIds,compare);
    return result;
  }
  function canRequestStaff() {
    const identity=window.parent?.CWSCompany?.get?.(), user=C().getCurrentUser?.();
    return !!(identity?.companyId && identity.email && !identity.supportSession &&
      user?.accessScope==='company' && ['admin','planner','afdelingsplanner'].includes(user.role) &&
      C().storageStatus?.mode==='api' && !C().recovery?.isLocalTestMode?.() && !state().meta?.fictitious);
  }
  function canSimulateMove() {
    const identity = window.parent?.CWSCompany?.get?.();
    const user = C().getCurrentUser?.();
    return identity?.companyId && identity.email && !identity.supportSession &&
      user?.accessScope === 'company' && ['admin', 'planner'].includes(user.role) &&
      C().storageStatus?.mode === 'api' && !C().recovery?.isLocalTestMode?.() && !state().meta?.fictitious;
  }
  function copyWork(item,date,id=uid('repeat')){
    // A copy is new work. It may refer to a Gantt task but must never
    // replace the original daily allocation or inherit release evidence.
    const copy={id,date,source:'manual',hoursSource:'manual-assignment',dayPlanningVersion:1,
      status:'gepland',releaseStatus:'concept',actualHours:null,remainingHours:item.hours,locked:false};
    for(const field of ['title','departmentId','projectId','ganttTaskId','startTime','endTime','hours','requiredPeople','employeeIds','resourceBookings','location','requiredSkills','staffPlan','notes','shiftError','workItemId','bookingMode','breakOffsetMinutes','breakDurationMinutes','teamIds','teamSnapshots','resourceRequirements'])
      if(item[field]!=null)copy[field]=clone(item[field]);
    copy.requirements=(item.requirements||[]).map(r=>({id:uid('requirement'),type:r.type,label:r.label,status:'pending',critical:r.critical!==false,quantity:r.quantity??null,unit:r.unit||''}));
    if(item.details){
      copy.details=clone(item.details);
      copy.details.checklist=(copy.details.checklist||[]).map(row=>({...row,done:false}));
      copy.details.dependencyIds=[];
      if(M().validDate(copy.details.deadline)&&M().validDate(item.date)&&M().validDate(date))copy.details.deadline=M().addDays(copy.details.deadline,Math.round((Date.parse(date+'T00:00:00Z')-Date.parse(item.date+'T00:00:00Z'))/86400000));
    }
    if(copy.teamSnapshots?.length)copy.carriedFromId=item.id;
    return M().reservation(state(),copy);
  }
  function canShare(items){
    const user=C().getCurrentUser?.()||{}, current=state();
    if(user.accessScope==='projects'||user.supportReadOnly||!['admin','planner','afdelingsplanner'].includes(user.role))return false;
    const saved=new Set((current.planningAssignments||[]).filter(a=>!a.deleted&&!a.deletedAt).map(a=>a.id));
    return items.length>0&&items.every(a=>{
      const project=current.projects?.byId?.[a.projectId];
      return saved.has(a.id)&&canEdit(a.departmentId)&&project&&!project.deleted&&!project.deletedAt&&!project.isDeleted;
    });
  }
  window.CWS_DayPlanningCommands=Object.freeze({canEdit,canManageEmployees,canManage,persist,persistItems,saveItems,canRequestStaff,canSimulateMove,copyWork,canShare});
})();
