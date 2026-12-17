/* Undated work decorates canonical projects/tasks. Ordering never books time. */
(function(root){
  'use strict';
  const clone=v=>JSON.parse(JSON.stringify(v));
  const text=v=>String(v??'').trim();
  const number=v=>v===null||v===undefined||v===''?null:Number.isFinite(Number(v))&&Number(v)>=0?Number(v):null;
  const round=v=>Math.round(v*100)/100;
  const safe=v=>typeof v==='string'&&v.length>0&&v.length<=500&&!['__proto__','constructor','prototype'].includes(v);
  const stable=v=>JSON.stringify(v,(_,x)=>x&&typeof x==='object'&&!Array.isArray(x)?Object.fromEntries(Object.keys(x).sort().map(k=>[k,x[k]])):x);
  const bindings=Object.freeze(['project.nr','project.name','project.client','project.status','work.title','work.hours','work.assignedHours','work.remainingHours','work.workStatus','work.action']);
  const statuses=Object.freeze(['Open','In behandeling','Wacht op informatie','Geblokkeerd','Gereed']);
  function identity(projectId,taskId=''){return (taskId?'T:':'P:')+projectId+(taskId?':'+taskId:'');}
  function list(state){
    const out=[],assignments=(state.planningAssignments||[]).filter(a=>!a.deleted&&!a.deletedAt&&a.status!=='geannuleerd');
    for(const pid of state.projects?.order||Object.keys(state.projects?.byId||{})){
      const project=state.projects.byId[pid];if(!project)continue;
      const tasks=(state.ganttV2?.byProject?.[pid]?.rows||[]).filter(t=>!['summary','phase'].includes(t.type)&&!t.milestone);
      const metadata=project.planWork?.byId||{};
      const sources=tasks.length?tasks.map(task=>({id:identity(pid,task.id),task})): [{id:identity(pid),task:null}];
      for(const [id,record]of Object.entries(metadata))if(record.loose===true)sources.push({id,task:null,loose:true});
      for(const source of sources){
        const meta=metadata[source.id]||{},task=source.task;
        const bookings=assignments.filter(a=>a.projectId===pid&&(a.workItemId===source.id||task&&String(a.ganttTaskId||a.sourceTaskId||'')===String(task.id)||!task&&!source.loose&&!tasks.length));
        const need=source.loose?number(meta.hours):task?number(task.hoursMode==='auto'?task.hours:task.manualHours??task.hours):number(project.needHours);
        const assigned=round(bookings.reduce((sum,a)=>sum+(root.CWS_DayPlanningModel?.assignedHours?root.CWS_DayPlanningModel.assignedHours(state,a):number(a.hours)||0),0));
        out.push({id:source.id,projectId:pid,ganttTaskId:task?String(task.id):'',loose:!!source.loose,
          title:source.loose?text(meta.title):text(task?.name||task?.title||meta.title||project.name||project.nr||pid),
          projectName:text(project.name),projectNumber:text(project.nr),departmentId:text(meta.departmentId??task?.departmentId??task?.department??''),
          hours:need,assignedHours:assigned,remainingHours:need===null?null:round(Math.max(0,need-assigned)),
          planningStatus:need===null?'Uren niet ingesteld':assigned===0?'Nog in te plannen':assigned+0.005<need?'Gedeeltelijk ingepland':'Volledig ingepland',
          workStatus:statuses.includes(meta.workStatus)?meta.workStatus:'Open',action:text(meta.action),ownerIds:Array.isArray(meta.ownerIds)?[...meta.ownerIds]:[],resourceIds:Array.isArray(meta.resourceIds)?[...meta.resourceIds]:[],
          priority:Math.max(0,Math.min(9,Number(meta.priority)||0)),rankByResource:clone(meta.rankByResource||{}),customFields:clone(meta.customFields||{}),
          bookingIds:bookings.map(a=>String(a.id)),start:state.ganttV2?.byProject?.[pid]?.sched?.[task?.id]?.start||'',end:state.ganttV2?.byProject?.[pid]?.sched?.[task?.id]?.end||''});
      }
    }
    return out;
  }
  function validate(state){
    const defs=state.projects?.planboardFields;
    if(defs!==undefined){if(!Array.isArray(defs)||defs.length>100||new Set(defs.map(f=>f?.id)).size!==defs.length)throw Error('WORK_FIELD_INVALID');for(const field of defs)if(!field||typeof field!=='object'||Object.keys(field).some(key=>!['id','label','kind','binding'].includes(key))||!safe(field.id)||!/^[A-Za-z][A-Za-z0-9_-]{0,79}$/.test(field.id)||typeof field.label!=='string'||!field.label.trim()||field.label.length>80||!['free','data'].includes(field.kind)||!bindings.includes(field.binding))throw Error('WORK_FIELD_INVALID');}
    const globalIds=new Set(),resourceIds=new Set([...Object.keys(state.resources?.byId||{}),...(state.resources?.order||[]),...(state.settings?.tables?.employees||[]).map(p=>p.id)]);
    for(const [pid,project]of Object.entries(state.projects?.byId||{})){
      if(project.planWork===undefined)continue;
      const work=project.planWork;if(!work||typeof work!=='object'||Array.isArray(work)||work.version!==1||!work.byId||typeof work.byId!=='object'||Array.isArray(work.byId)||Object.keys(work.byId).length>5000)throw Error('WORK_INVALID');
      for(const [id,item]of Object.entries(work.byId)){
        if(!safe(id)||globalIds.has(id)||!item||typeof item!=='object'||Array.isArray(item))throw Error('WORK_INVALID');globalIds.add(id);
        const allowed=['loose','title','hours','departmentId','workStatus','action','ownerIds','resourceIds','priority','rankByResource','customFields'];
        if(Object.keys(item).some(k=>!allowed.includes(k)))throw Error('WORK_INVALID');
        for(const key of ['title','departmentId','action'])if(item[key]!==undefined&&(typeof item[key]!=='string'||item[key].length>(key==='action'?10000:500)))throw Error('WORK_INVALID');
        if(item.workStatus!==undefined&&!statuses.includes(item.workStatus))throw Error('WORK_INVALID');
        if(item.loose!==undefined&&typeof item.loose!=='boolean'||item.hours!==undefined&&item.hours!==null&&(number(item.hours)===null||item.hours>1e9))throw Error('WORK_INVALID');
        if(item.loose!==true&&id!==identity(pid)&&!id.startsWith('T:'+pid+':'))throw Error('WORK_SOURCE_MISSING');
        for(const key of ['ownerIds','resourceIds'])if(item[key]!==undefined&&(!Array.isArray(item[key])||item[key].length>100||new Set(item[key]).size!==item[key].length||item[key].some(x=>!resourceIds.has(x))))throw Error('WORK_RESOURCE_UNKNOWN');
        for(const key of ['rankByResource','customFields'])if(item[key]!==undefined){if(!item[key]||typeof item[key]!=='object'||Array.isArray(item[key])||Object.keys(item[key]).length>200)throw Error('WORK_INVALID');for(const [name,value]of Object.entries(item[key])){if(!safe(name))throw Error('WORK_INVALID');if(key==='rankByResource'&&(!Number.isFinite(value)||Math.abs(value)>1e9)||key==='customFields'&&value!==null&&!['string','number','boolean'].includes(typeof value)||typeof value==='string'&&value.length>10000)throw Error('WORK_INVALID');}}
      }
    }
    return true;
  }
  function update(state,{id,projectId,patch,expected=null}){
    const item=list(state).find(row=>row.id===id&&row.projectId===projectId);
    if(!item)throw Error('WORK_SOURCE_MISSING');
    const project=state.projects.byId[projectId],current=project.planWork?.byId?.[id]||{};
    if(expected!==null&&stable(current)!==stable(expected))throw Error('WORK_CONFLICT');
    const next=clone(state),target=next.projects.byId[projectId];target.planWork||={version:1,byId:{}};
    target.planWork.byId[id]={...clone(current),...clone(patch)};validate(next);return next;
  }
  function add(state,{id,projectId,title,hours=null,departmentId=''}){
    if(!safe(id)||!state.projects?.byId?.[projectId]||list(state).some(item=>item.id===id)||!text(title))throw Error('WORK_INVALID');
    const next=clone(state),project=next.projects.byId[projectId];project.planWork||={version:1,byId:{}};
    project.planWork.byId[id]={loose:true,title:text(title),hours:number(hours),departmentId:text(departmentId),workStatus:'Open'};validate(next);return next;
  }
  function reorder(state,{resourceId,ids}){
    if(!Array.isArray(ids)||new Set(ids).size!==ids.length||ids.length>5000)throw Error('WORK_INVALID');
    let next=clone(state);const items=list(state);
    for(const [index,id]of ids.entries()){
      const item=items.find(row=>row.id===id);if(!item)throw Error('WORK_SOURCE_MISSING');
      const current=next.projects.byId[item.projectId].planWork?.byId?.[id]||{};
      const patch={rankByResource:{...current.rankByResource,[resourceId||'all']:index}};
      if(resourceId&&!item.resourceIds.includes(resourceId))patch.resourceIds=[...item.resourceIds,resourceId];
      const person=(state.settings?.tables?.employees||[]).some(r=>r.id===resourceId)||state.resources?.byId?.[resourceId]?.type==='employee';
      if(person&&!item.ownerIds.includes(resourceId))patch.ownerIds=[...item.ownerIds,resourceId];
      next=update(next,{id,projectId:item.projectId,patch});
    }
    return next;
  }
  function assertLinks(state){
    if(!(state.planningAssignments||[]).some(row=>row.workItemId))return;
    const items=new Map(list(state).map(item=>[item.id,item]));
    for(const row of state.planningAssignments||[])if(row.workItemId){const item=items.get(row.workItemId);if(!item||row.projectId!==item.projectId||item.ganttTaskId&&row.ganttTaskId!==item.ganttTaskId)throw Error('WORK_LINK_INVALID');}
  }
  root.CWSPlanboardWorkModel=Object.freeze({version:1,statuses,bindings,identity,list,validate,update,add,reorder,assertLinks,stable});
})(typeof window==='undefined'?globalThis:window);
