/* Undated work decorates canonical projects/tasks. Ordering never books time. */
(function(root){
  'use strict';
  const clone=v=>JSON.parse(JSON.stringify(v));
  const text=v=>String(v??'').trim();
  const number=v=>(typeof v==='number'||typeof v==='string'&&/^\d+(?:\.\d+)?$/.test(v))&&Number.isFinite(Number(v))&&Number(v)>=0?Number(v):null;
  const round=v=>Math.round(v*100)/100;
  const safe=v=>typeof v==='string'&&v.length>0&&v.length<=500&&!['__proto__','constructor','prototype'].includes(v);
  const stable=v=>JSON.stringify(v,(_,x)=>x&&typeof x==='object'&&!Array.isArray(x)?Object.fromEntries(Object.keys(x).sort().map(k=>[k,x[k]])):x);
  const bindings=Object.freeze(['project.nr','project.name','project.client','project.status','work.title','work.hours','work.assignedHours','work.remainingHours','work.workStatus','work.action','booking.hours']);
  const statuses=Object.freeze(['Open','In behandeling','Wacht op informatie','Geblokkeerd','Geen werktekeningen ontvangen','Werktekeningen ontvangen','Ter controle','Gecontroleerd retour','Definitief','Voor uitvoering','Gereed']);
  const fieldTypes=Object.freeze(['text','number','date','select']);
  const fieldScope=field=>field.scope||'work';
  const fieldType=field=>field.valueType||'text';
  // Keep the project boundary even for a resource used in several projects.
  // An assignment is addressable only when it is a stored, linked booking.
  function fieldTargets(state,row,field,context={}){
    const scope=field.kind==='data'&&field.binding==='booking.hours'?'booking':fieldScope(field);
    if(!['booking','resource'].includes(scope))return [];
    const linked=new Set(row.bookingIds||[]);
    const bookings=(state.planningAssignments||[]).filter(a=>a.projectId===row.projectId&&linked.has(String(a.id))&&
      (!context.bookingId||a.id===context.bookingId)&&!a.deleted&&!a.deletedAt&&a.status!=='geannuleerd');
    if(scope==='booking')return bookings.map(a=>({id:a.id,label:[a.date,a.startTime,a.title].filter(Boolean).join(' · ')||a.id,hours:a.hours}));
    const ids=new Set(context.bookingId?[]:[...(row.resourceIds||[]),...(row.ownerIds||[])]);
    for(const a of bookings){
      for(const key of ['employeeIds','resourceIds','equipmentIds','vehicleIds','toolIds','workspaceIds'])for(const id of a[key]||[])ids.add(id);
      for(const reserve of a.resourceBookings||[])ids.add(reserve.resourceId);
    }
    const resources=state.resources?.byId||{},employees=state.settings?.tables?.employees||[];
    return [...ids].filter(id=>safe(id)&&(!Object.hasOwn(context,'resourceId')||context.resourceId===id))
      .map(id=>Object.hasOwn(resources,id)?resources[id]:employees.find(p=>p.id===id)).filter(Boolean)
      .map(r=>({id:r.id,label:r.name||r.id}));
  }
  function fieldValue(state,row,field,context={}){
    const project=state.projects?.byId?.[row.projectId]||{},scope=fieldScope(field);
    if(field.kind==='data'&&field.binding!=='booking.hours'){
      if(!bindings.includes(field.binding))return '';
      const [kind,key]=field.binding.split('.');
      return kind==='work'?row[key]:key==='nr'?project.nr||project.number||project.code||'':key==='client'?project.client||project.customer||project.opdrachtgever||'':project[key]??'';
    }
    if(field.kind==='data'||['booking','resource'].includes(scope)){
      const targets=fieldTargets(state,row,field,context);
      const get=target=>field.kind==='data'?number(target.hours)??'':project.planWork?.[scope+'Values']?.[target.id]?.[field.id]??'';
      if(targets.length===1)return get(targets[0]);
      // Never concatenate other project or resource names into a shared cell.
      return targets.map(get).filter(v=>v!=='').join(' · ');
    }
    if(scope==='project')return project.planWork?.projectValues?.[field.id]??'';
    return Object.hasOwn(project.planWork?.byId?.[row.id]?.customFields||{},field.id)?project.planWork.byId[row.id].customFields[field.id]??'':row.customFields?.[field.id]??'';
  }
  function filterValue(row,key,field,state,context){
    if(field)return fieldValue(state,row,field,context);
    if(key==='owners')return row.ownerIds.map(id=>state.resources?.byId?.[id]?.name||state.settings?.tables?.employees?.find(emp=>emp.id===id)?.name||id).join(', ');
    return key==='title'?[row.title,row.projectNumber,row.projectName].join(' '):row[key]??'';
  }
  function orderStock(rows){
    return rows.sort((a,b)=>(a.rankByResource.all??1e8)-(b.rankByResource.all??1e8)||b.priority-a.priority||a.projectNumber.localeCompare(b.projectNumber));
  }
  function parseFieldValue(field,value){
    if(value===null||value===undefined||value==='')return '';
    if(!['string','number','boolean'].includes(typeof value)||typeof value==='number'&&!Number.isFinite(value)||String(value).length>10000)throw Error('WORK_FIELD_VALUE');
    if(fieldType(field)==='text')return String(value);
    const raw=String(value).trim();
    if(fieldType(field)==='number'){if(!/^[+-]?(?:\d+(?:[.,]\d+)?|[.,]\d+)$/.test(raw)||!Number.isFinite(Number(raw.replace(',','.')))||Math.abs(Number(raw.replace(',','.')))>1e12)throw Error('WORK_FIELD_VALUE');return Number(raw.replace(',','.'));}
    if(fieldType(field)==='date'){if(!/^\d{4}-\d{2}-\d{2}$/.test(raw)||!Number.isFinite(Date.parse(raw+'T00:00:00Z'))||new Date(raw+'T00:00:00Z').toISOString().slice(0,10)!==raw)throw Error('WORK_FIELD_VALUE');return raw;}
    if(fieldType(field)==='select'&&(field.options||[]).includes(raw))return raw;
    throw Error('WORK_FIELD_VALUE');
  }
  function identity(projectId,taskId=''){return (taskId?'T:':'P:')+projectId+(taskId?':'+taskId:'');}
  function list(state){
    const out=[],planner=root.CWS_DayPlanningModel,assignments=(planner?.list?planner.list(state):state.planningAssignments||[]).filter(a=>!a.deleted&&!a.deletedAt&&a.status!=='geannuleerd'),context=planner?.calculationContext?.(state);
    for(const pid of state.projects?.order||Object.keys(state.projects?.byId||{})){
      const project=state.projects.byId[pid];if(!project)continue;
      const tasks=(state.ganttV2?.byProject?.[pid]?.rows||[]).filter(t=>!['summary','phase'].includes(t.type)&&!t.milestone);
      const metadata=project.planWork?.byId||{};
      const taskHours=tasks.some(task=>task.hoursMode==='auto'&&state.ganttV2?.byProject?.[pid]?.sched?.[task.id]?.start)?root.CWS?.gantt?.taskHoursTotals?.(state,{projectId:pid}):null;
      const demand=task=>task.hoursMode==='auto'?task.unscheduled?null:number(taskHours?.[String(task.id)]??task.hours):number(task.manualHours??task.hours);
      const amounts=tasks.map(demand).concat(Object.values(metadata).filter(item=>item.loose===true).map(item=>number(item.hours))),budget=number(project.needHours),unallocated=budget===null||amounts.some(n=>n===null)?null:round(Math.max(0,budget-amounts.reduce((sum,n)=>sum+n,0)));
      const sources=tasks.map(task=>({id:identity(pid,task.id),task}));
      if(!tasks.length||unallocated===null||unallocated>0||metadata[identity(pid)])sources.push({id:identity(pid),task:null});
      for(const [id,record]of Object.entries(metadata))if(record.loose===true)sources.push({id,task:null,loose:true});
      for(const source of sources){
        const meta=metadata[source.id]||{},task=source.task;
        const bookings=assignments.filter(a=>a.projectId===pid&&(a.workItemId===source.id||!a.workItemId&&(task?String(a.ganttTaskId||a.sourceTaskId||'')===String(task.id):!source.loose&&!a.ganttTaskId&&!a.sourceTaskId)));
        const need=source.loose?number(meta.hours):task?demand(task):unallocated;
        const assigned=bookings.some(a=>planner?.effortKnown&&!planner.effortKnown(state,a,context))?null:round(bookings.reduce((sum,a)=>sum+(planner?.assignedHours?planner.assignedHours(state,a,context):number(a.hours)||0),0)),allocated=bookings.some(a=>number(a.hours)===null)?null:round(bookings.reduce((sum,a)=>sum+(number(a.hours)||0),0)),dates=bookings.map(a=>a.date).filter(Boolean).sort();
        out.push({id:source.id,projectId:pid,ganttTaskId:task?String(task.id):'',loose:!!source.loose,locked:!!task?.locked,
          title:source.loose?text(meta.title):text(task?.name||task?.title||meta.title||project.name||project.nr||pid),
          projectName:text(project.name),projectNumber:text(project.nr||project.number||project.code),client:text(project.client||project.customer||project.opdrachtgever),departmentId:text(meta.departmentId??task?.departmentId??task?.department??''),
          hours:need,assignedHours:assigned,allocatedHours:allocated,unallocatedHours:need===null||allocated===null?null:round(Math.max(0,need-allocated)),remainingHours:need===null||assigned===null?null:round(Math.max(0,need-assigned)),
          planningStatus:need===null||assigned===null?'Uren niet ingesteld':assigned===0?'Nog in te plannen':assigned+0.005<need?'Gedeeltelijk ingepland':'Volledig ingepland',
          workStatus:statuses.includes(meta.workStatus)?meta.workStatus:'Open',action:text(meta.action),ownerIds:Array.isArray(meta.ownerIds)?[...meta.ownerIds]:[],resourceIds:Array.isArray(meta.resourceIds)?[...meta.resourceIds]:[],
          priority:Math.max(0,Math.min(9,Number(meta.priority)||0)),rankByResource:clone(meta.rankByResource||{}),customFields:clone(meta.customFields||{}),
          bookingIds:bookings.map(a=>String(a.id)),start:dates[0]||state.ganttV2?.byProject?.[pid]?.sched?.[task?.id]?.start||'',end:dates.at(-1)||state.ganttV2?.byProject?.[pid]?.sched?.[task?.id]?.end||''});
      }
    }
    return out;
  }
  function validate(state){
    const defs=state.projects?.planboardFields;
    if(defs!==undefined){if(!Array.isArray(defs)||defs.length>100||new Set(defs.map(f=>f?.id)).size!==defs.length)throw Error('WORK_FIELD_INVALID');for(const field of defs)if(!field||typeof field!=='object'||Object.keys(field).some(key=>!['id','label','kind','binding','valueType','scope','options','archived'].includes(key))||!safe(field.id)||!/^[A-Za-z][A-Za-z0-9_-]{0,79}$/.test(field.id)||typeof field.label!=='string'||!field.label.trim()||field.label.length>80||!['free','data'].includes(field.kind)||!bindings.includes(field.binding)||field.valueType!==undefined&&!fieldTypes.includes(field.valueType)||field.scope!==undefined&&!['work','project','booking','resource'].includes(field.scope)||field.archived!==undefined&&typeof field.archived!=='boolean'||field.options!==undefined&&(!Array.isArray(field.options)||field.options.length>100||new Set(field.options).size!==field.options.length||field.options.some(value=>typeof value!=='string'||!value.trim()||value.length>240))||field.kind==='free'&&fieldType(field)==='select'&&!field.options?.length)throw Error('WORK_FIELD_INVALID');}
    const globalIds=new Set(),resourceIds=new Set([...Object.keys(state.resources?.byId||{}),...(state.resources?.order||[]),...(state.settings?.tables?.employees||[]).map(p=>p.id)]);
    for(const [pid,project]of Object.entries(state.projects?.byId||{})){
      if(project.planWork===undefined)continue;
      const work=project.planWork;if(!work||typeof work!=='object'||Array.isArray(work)||work.version!==1||!work.byId||typeof work.byId!=='object'||Array.isArray(work.byId)||Object.keys(work.byId).length>5000)throw Error('WORK_INVALID');
      if(work.projectValues!==undefined){if(!work.projectValues||typeof work.projectValues!=='object'||Array.isArray(work.projectValues)||Object.keys(work.projectValues).length>200)throw Error('WORK_INVALID');for(const [id,value]of Object.entries(work.projectValues)){if(!safe(id)||value!==null&&!['string','number','boolean'].includes(typeof value)||typeof value==='string'&&value.length>10000||typeof value==='number'&&!Number.isFinite(value))throw Error('WORK_INVALID');}}
      for(const scope of ['booking','resource']){
        const values=work[scope+'Values'];if(values===undefined)continue;
        if(!values||typeof values!=='object'||Array.isArray(values)||Object.keys(values).length>50000)throw Error('WORK_INVALID');
        for(const [target,record]of Object.entries(values)){
          if(!safe(target)||!record||typeof record!=='object'||Array.isArray(record)||Object.keys(record).length>100)throw Error('WORK_INVALID');
          for(const [key,value]of Object.entries(record)){
            const field=(defs||[]).find(f=>f.id===key&&f.kind==='free'&&fieldScope(f)===scope);
            if(!field||!safe(key))throw Error('WORK_FIELD_INVALID');
            parseFieldValue(field,value);
          }
        }
      }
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
        for(const field of defs||[])if(field.kind==='free'&&field.valueType&&fieldScope(field)==='work'&&item.customFields?.[field.id]!==undefined)parseFieldValue(field,item.customFields[field.id]);
      }
      for(const field of defs||[])if(field.kind==='free'&&field.valueType&&fieldScope(field)==='project'&&work.projectValues?.[field.id]!==undefined)parseFieldValue(field,work.projectValues[field.id]);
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
  function reorder(state,{resourceId,ids,fromResourceId,movedId}){
    if(!Array.isArray(ids)||new Set(ids).size!==ids.length||ids.length>5000||resourceId&&!safe(resourceId))throw Error('WORK_INVALID');
    const next=clone(state),items=new Map(list(state).map(item=>[item.id,item]));
    for(const [index,id]of ids.entries()){
      const item=items.get(id);if(!item)throw Error('WORK_SOURCE_MISSING');
      const project=next.projects.byId[item.projectId];project.planWork||={version:1,byId:{}};
      const current=project.planWork.byId[id]||={};
      current.rankByResource={...current.rankByResource,[resourceId||'all']:index};
      // A queue is not an ownership list. Moving between queues only changes
      // the dragged reference. Other assignees and every dated booking survive.
      if(movedId===id&&fromResourceId&&fromResourceId!==resourceId){
        if(!item.resourceIds.includes(fromResourceId))throw Error('WORK_CONFLICT');
        current.resourceIds=item.resourceIds.filter(key=>key!==fromResourceId);
        delete current.rankByResource[fromResourceId];
      }
      if(resourceId&&!item.resourceIds.includes(resourceId))current.resourceIds=[...(current.resourceIds||[]),resourceId];
    }
    validate(next);return next;
  }
  function assertTargetChanges(current,incoming){
    // Historical records remain inert after unlinking. New or modified values
    // require a live project/source link and cannot address another company.
    const changed=[];
    for(const [pid,p]of Object.entries(incoming.projects?.byId||{}))for(const scope of ['resource','booking']){
      const key=scope+'Values',before=current.projects?.byId?.[pid]?.planWork?.[key]||{};
      for(const [id,values]of Object.entries(p.planWork?.[key]||{})){
        if(stable(before[id])!==stable(values))changed.push([pid,scope,id]);
      }
    }
    if(!changed.length)return;
    const allowed=new Map();
    for(const row of list(incoming)){
      if(!allowed.has(row.projectId))allowed.set(row.projectId,{resource:new Set(),booking:new Set()});
      const targets=allowed.get(row.projectId);
      for(const scope of ['resource','booking'])for(const item of fieldTargets(incoming,row,{scope}))targets[scope].add(item.id);
    }
    for(const [pid,scope,id]of changed)if(!allowed.get(pid)?.[scope].has(id))throw Error('WORK_TARGET_MISSING');
  }
  function assertLinks(state){
    if(!(state.planningAssignments||[]).some(row=>row.workItemId))return;
    const items=new Map(list(state).map(item=>[item.id,item]));
    for(const row of state.planningAssignments||[])if(row.workItemId){const item=items.get(row.workItemId);if(!item||row.projectId!==item.projectId||item.ganttTaskId&&row.ganttTaskId!==item.ganttTaskId)throw Error('WORK_LINK_INVALID');}
  }
  function planningSeed(state,id,date){
    const row=list(state).find(item=>item.id===id);if(!row)throw Error('WORK_SOURCE_MISSING');
    const planner=root.CWS_DayPlanningModel,bookings=(planner?.list?planner.list(state):state.planningAssignments||[]).filter(a=>a.projectId===row.projectId&&a.status!=='geannuleerd'&&(a.workItemId===id||row.ganttTaskId&&String(a.ganttTaskId||a.sourceTaskId||'')===row.ganttTaskId));
    const stored=new Set((state.planningAssignments||[]).map(a=>a.id)),existing=bookings.find(a=>stored.has(a.id)&&a.date===date);
    if(existing)return {assignmentId:existing.id,workItemId:id};
    const available=bookings.filter(a=>!stored.has(a.id)&&['gantt','ganttV2'].includes(a.source)).sort((a,b)=>(a.date===date?-1:b.date===date?1:a.date.localeCompare(b.date)));
    const common={projectId:row.projectId,ganttTaskId:row.ganttTaskId,workItemId:id,title:row.title,departmentId:row.departmentId,date};
    const employees=new Set((state.settings?.tables?.employees||[]).map(r=>r.id));
    const person=id=>employees.has(id)||['employee','person','medewerker'].includes(state.resources?.byId?.[id]?.type);
    const queued=row.resourceIds.filter(person),people=queued.length?queued:row.ownerIds.filter(person);
    if(people.length)common.employeeIds=people.slice();
    if(row.resourceIds.length)common.resourceBookings=row.resourceIds.filter(id=>!person(id)).map(resourceId=>({resourceId,quantity:1}));
    if(available.length)return {...common,sourceAssignmentId:available[0].id};
    if(row.ganttTaskId&&bookings.length)return {assignmentId:bookings[0].id,workItemId:id};
    if(row.unallocatedHours===0&&bookings.length)return {assignmentId:bookings[0].id,workItemId:id};
    const span={...common,startTime:'08:00',endTime:'09:00',employeeIds:common.employeeIds||[]},productive=planner?.assignedHours?.(state,span)||Math.max(1,people.length);
    return {...common,startTime:span.startTime,endTime:span.endTime,hours:row.unallocatedHours===null?null:Math.min(row.unallocatedHours,productive)};
  }
  function defineField(state,definition){
    const next=clone(state),index=(next.projects.planboardFields||[]).findIndex(field=>field.id===definition.id),old=next.projects.planboardFields?.[index];next.projects.planboardFields||=[];
    if(index<0)next.projects.planboardFields.push(clone(definition));else next.projects.planboardFields[index]=clone(definition);
    if(old&&['booking','resource'].includes(fieldScope(old))&&(fieldScope(old)!==fieldScope(definition)||definition.kind!=='free')){
      for(const project of Object.values(next.projects.byId||{}))if(Object.values(project.planWork?.[fieldScope(old)+'Values']||{}).some(record=>Object.hasOwn(record,old.id)))throw Error('WORK_TARGET_CONFLICT');
    }
    if(definition.kind==='free')for(const [projectId,project]of Object.entries(next.projects.byId||{})){
      const work=project.planWork;if(!work)continue;
      if(['booking','resource'].includes(fieldScope(definition))){
        if(old&&fieldScope(old)!==fieldScope(definition)&&(Object.hasOwn(work.projectValues||{},old.id)||Object.values(work.byId||{}).some(item=>Object.hasOwn(item.customFields||{},old.id))))throw Error('WORK_TARGET_CONFLICT');
        for(const record of Object.values(work[fieldScope(definition)+'Values']||{}))if(Object.hasOwn(record,definition.id))record[definition.id]=parseFieldValue(definition,record[definition.id]);
        continue;
      }
      if(old&&fieldScope(old)!==fieldScope(definition)&&!['booking','resource'].includes(fieldScope(old))){
        if(fieldScope(definition)==='project'){
          const values=Object.values(work.byId||{}).map(item=>item.customFields?.[definition.id]).filter(value=>value!==undefined&&value!==null&&value!=='').map(value=>parseFieldValue(definition,value));
          if(new Set(values.map(stable)).size>1)throw Error('WORK_FIELD_SCOPE_CONFLICT');
          if(values.length){work.projectValues||={};work.projectValues[definition.id]=values[0];}
        }else if(work.projectValues?.[definition.id]!==undefined){for(const row of list(next).filter(row=>row.projectId===projectId)){work.byId[row.id]||={};work.byId[row.id].customFields||={};work.byId[row.id].customFields[definition.id]=parseFieldValue(definition,work.projectValues[definition.id]);}}
      }
      if(fieldScope(definition)==='project'&&work.projectValues?.[definition.id]!==undefined)work.projectValues[definition.id]=parseFieldValue(definition,work.projectValues[definition.id]);
      if(fieldScope(definition)==='work')for(const item of Object.values(work.byId||{}))if(item.customFields?.[definition.id]!==undefined)item.customFields[definition.id]=parseFieldValue(definition,item.customFields[definition.id]);
    }
    validate(next);return next;
  }
  function writeField(state,row,field,value,targetId){
    if(field.kind!=='free')throw Error('WORK_FIELD_READONLY');
    const next=clone(state),project=next.projects.byId[row.projectId];if(!project)throw Error('WORK_SOURCE_MISSING');project.planWork||={version:1,byId:{}};
    const parsed=parseFieldValue(field,value),scope=fieldScope(field);
    if(['booking','resource'].includes(scope)){
      const actual=list(state).find(item=>item.id===row.id&&item.projectId===row.projectId);
      if(!actual||!safe(targetId)||!fieldTargets(state,actual,field).some(target=>target.id===targetId))throw Error('WORK_TARGET_MISSING');
      const records=project.planWork[scope+'Values']||={};
      if(!Object.hasOwn(records,targetId))records[targetId]={};
      if(parsed===''){delete records[targetId][field.id];if(!Object.keys(records[targetId]).length)delete records[targetId];}
      else records[targetId][field.id]=parsed;
    }else if(scope==='project'){project.planWork.projectValues||={};project.planWork.projectValues[field.id]=parsed;}else{project.planWork.byId[row.id]||={};project.planWork.byId[row.id].customFields||={};project.planWork.byId[row.id].customFields[field.id]=parsed;}
    validate(next);return next;
  }
  root.CWSPlanboardWorkModel=Object.freeze({version:1,statuses,bindings,identity,list,validate,update,add,reorder,assertLinks,assertTargetChanges,planningSeed,stable,fieldTypes,fieldScope,fieldType,fieldValue,fieldTargets,orderStock,filterValue,parseFieldValue,defineField,writeField});
})(typeof window==='undefined'?globalThis:window);
