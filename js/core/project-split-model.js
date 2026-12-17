/* An explicit project split conserves budget. Dates, bookings and history stay put. */
(function(root){
  'use strict';
  const clone=v=>JSON.parse(JSON.stringify(v));
  const stable=v=>JSON.stringify(v,(_,x)=>x&&typeof x==='object'&&!Array.isArray(x)?Object.fromEntries(Object.keys(x).sort().map(k=>[k,x[k]])):x);
  const text=v=>String(v??'').trim();
  const micros=v=>(typeof v==='number'||typeof v==='string'&&/^\d+(?:\.\d+)?$/.test(v))&&Number.isFinite(Number(v))&&Number(v)>=0&&Number(v)<=1e9?Math.round(Number(v)*1000000):null;
  const hours=v=>v/1000000;
  const fail=(code,message)=>{throw Object.assign(Error(message),{code});};
  function fingerprint(value){let a=2166136261,b=3335557771;const raw=stable(value);for(let i=0;i<raw.length;i++){a=Math.imul(a^raw.charCodeAt(i),16777619);b=Math.imul(b^raw.charCodeAt(i),2246822507);}return raw.length.toString(36)+'-'+(a>>>0).toString(16)+(b>>>0).toString(16);}
  const withoutReceipt=project=>Object.fromEntries(Object.entries(project||{}).filter(([k])=>k!=='splitReceipt'));
  const projectOf=row=>String(row.projectId||row.project||'');
  function department(state,value){const raw=text(value);if(!raw||['(Geen)','Zonder afdeling','__cws_capacity_unassigned__'].includes(raw))return '';const norm=s=>text(s).toLowerCase(),rows=state.settings?.tables?.departments||[];return rows.find(d=>[d.id,d.name,d.code].some(alias=>alias&&norm(alias)===norm(raw)))?.id||raw;}
  function describe(state,projectId){
    const project=state.projects?.byId?.[projectId];if(!project)fail('SPLIT_SOURCE_MISSING','Het bronproject bestaat niet meer.');
    const budgets=new Map(),addBudget=(dept,amount)=>budgets.set(dept,(budgets.get(dept)||0)+amount),rows=(state.projects.deptHours||[]).filter(row=>projectOf(row)===projectId);
    if(rows.length){for(const row of rows){const n=micros(row.hours);if(n===null)fail('SPLIT_BUDGET_UNKNOWN','Controleer de bronuren per afdeling.');if(row.unit&&!['h','u','uur','uren','hours','mensuren'].includes(text(row.unit).toLowerCase()))fail('SPLIT_UNIT','Deze verdeling ondersteunt alleen de bestaande urenbron; verdeel middelenhoeveelheden afzonderlijk.');addBudget(department(state,row.deptId||row.dept||row.department),n);}}
    else{const maps=[project.deptHours,project.requiredDeptHours].filter(map=>map&&typeof map==='object'&&!Array.isArray(map));for(const map of maps){const entries=Object.entries(map).map(([dept,value])=>{const n=micros(value);if(n===null)fail('SPLIT_BUDGET_UNKNOWN','Controleer de bronuren per afdeling.');return [dept,n];});if(entries.some(([,n])=>n>0)){for(const [dept,n]of entries)if(n>0)addBudget(department(state,dept),n);break;}}}
    let total=micros(project.needHours);if(budgets.size){const sum=[...budgets.values()].reduce((a,b)=>a+b,0);if(total!==null&&total!==sum)fail('SPLIT_BUDGET_MISMATCH','Projecttotaal en afdelingsuren verschillen. Corrigeer die bron eerst.');total=sum;}
    if(total===null)fail('SPLIT_BUDGET_UNKNOWN','Stel eerst de benodigde projecturen in; onbekende uren worden niet als nul verdeeld.');
    if(!budgets.size)budgets.set('',total);
    const model=state.ganttV2?.byProject?.[projectId]||{rows:[],sched:{}},bookings=(state.planningAssignments||[]).filter(a=>a.projectId===projectId&&a.status!=='geannuleerd'&&!a.deleted&&!a.deletedAt),sources=[];
    const closed=project.locked===true||/^(gereed|completed|done)$/i.test(project.status||'');
    for(const task of model.rows||[]){
      if(['summary','phase'].includes(task.type)||task.milestone)continue;
      const sched=model.sched?.[task.id]||{},linked=bookings.filter(a=>String(a.ganttTaskId||a.sourceTaskId||'')===String(task.id));
      const n=task.hoursMode==='auto'?null:micros(task.manualHours??task.hours),protectedWork=closed||task.locked||Number(task.progress)>0||['Gereed','In uitvoering'].includes(task.status)||!!sched.start||!!sched.end||linked.length>0;
      sources.push({key:'task:'+task.id,id:String(task.id),kind:'task',title:text(task.name||task.id),departmentId:department(state,task.department||task.dept),micros:n,protected:!!protectedWork,reason:protectedWork?'Bestaande datum, inzet, voortgang of vergrendeling blijft bij het bronproject.':n===null?'Stel de taakuren eerst expliciet in.':''});
    }
    for(const [id,item]of Object.entries(project.planWork?.byId||{}))if(item.loose===true){const linked=bookings.some(a=>a.workItemId===id),n=micros(item.hours),protectedWork=closed||linked||item.workStatus==='Gereed';sources.push({key:'work:'+id,id,kind:'work',title:text(item.title||id),departmentId:department(state,item.departmentId),micros:n,protected:protectedWork,reason:protectedWork?'Bestaande inzet of gereed werk blijft bij het bronproject.':n===null?'Stel de werkitemuren eerst expliciet in.':''});}
    for(const [dept,budget]of budgets){const matching=sources.filter(s=>s.departmentId===dept),known=matching.reduce((n,s)=>n+(s.micros||0),0);if(known>budget)fail('SPLIT_BUDGET_MISMATCH','De taakuren overschrijden de projecturen van een afdeling. Controleer de urenbron eerst.');
      const freeBookings=bookings.filter(a=>department(state,a.departmentId||a.dept)===dept&&!a.workItemId&&!a.ganttTaskId&&!a.sourceTaskId).reduce((n,a)=>n+(micros(a.hours)||0),0),pool=Math.max(0,budget-known-freeBookings);
      if(pool||!matching.length)sources.push({key:'budget:'+dept,id:dept,kind:'budget',title:dept||'Zonder afdeling',departmentId:dept,micros:pool,protected:closed||matching.some(s=>s.micros===null),reason:freeBookings?'Bestaande losse datumboekingen blijven gereserveerd.':''});
    }
    if(sources.some(s=>!budgets.has(s.departmentId)))fail('SPLIT_DEPARTMENT_MISMATCH','Koppel de taakuren aan dezelfde afdelingsbron als het projectbudget.');
    return {projectId,projectName:project.name||project.nr||projectId,totalHours:hours(total),budgets:[...budgets].map(([departmentId,n])=>({departmentId,hours:hours(n)})),sources:sources.map(s=>({...s,hours:s.micros===null?null:hours(s.micros)})),bookings:bookings.length,revisions:(model.revisions||[]).length,availableHours:hours(sources.filter(s=>!s.protected).reduce((n,s)=>n+(s.micros||0),0))};
  }
  function normalized(request){
    const {operationId,sourceProjectId,newName,newNumber,description='',transfers}=request||{};
    if(typeof operationId!=='string'||!/^[a-zA-Z0-9_-]{16,80}$/.test(operationId)||typeof sourceProjectId!=='string'||!text(sourceProjectId)||sourceProjectId.length>300||typeof newName!=='string'||!text(newName)||text(newName).length>240||typeof newNumber!=='string'||!text(newNumber)||text(newNumber).length>80||typeof description!=='string'||text(description).length>10000||!Array.isArray(transfers)||!transfers.length||transfers.length>5000)fail('SPLIT_INVALID','Vul een unieke naam, nummer en geldige urenverdeling in.');
    const seen=new Set(),parts=transfers.map(row=>{if(!row||typeof row!=='object'||Array.isArray(row)||Object.keys(row).some(k=>!['key','hours'].includes(k))||typeof row.key!=='string'||!text(row.key)||row.key.length>600||seen.has(row.key)||micros(row.hours)===null||micros(row.hours)<=0)fail('SPLIT_AMOUNT','Kies een overdracht groter dan nul, zonder dubbele bronregels.');seen.add(row.key);return {key:row.key,hours:hours(micros(row.hours))};}).sort((a,b)=>a.key.localeCompare(b.key));
    return {operationId,sourceProjectId,newName:text(newName),newNumber:text(newNumber),description:text(description),transfers:parts};
  }
  function receipt(state,operationId){return Object.values(state.projects?.byId||{}).find(p=>p.splitOrigin?.operationId===operationId)||null;}
  const sourceSnapshot=(state,id)=>({project:clone(withoutReceipt(state.projects.byId[id])),model:state.ganttV2?.byProject?.[id]?{rows:clone(state.ganttV2.byProject[id].rows),sched:clone(state.ganttV2.byProject[id].sched||{})}:null,deptRows:clone((state.projects.deptHours||[]).filter(row=>projectOf(row)===id)),deptPositions:(state.projects.deptHours||[]).map((row,i)=>projectOf(row)===id?i:-1).filter(i=>i>=0)});
  function sourceProof(state,id){
    const snapshot=sourceSnapshot(state,id),project={...snapshot.project},rows=snapshot.deptRows;
    for(const field of ['deptHours','requiredDeptHours'])if(project[field]&&typeof project[field]==='object'){
      const entries=Object.entries(project[field]).filter(([,value])=>micros(value)!==0);if(!entries.length){delete project[field];continue;}
      if(rows.length){const a=new Map(),b=new Map();for(const [key,value]of entries){const dept=department(state,key);a.set(dept,(a.get(dept)||0)+(micros(value)||0));}for(const row of rows){const n=micros(row.hours)||0;if(!n)continue;const dept=department(state,row.deptId||row.dept||row.department);b.set(dept,(b.get(dept)||0)+n);}if(stable([...a].sort())===stable([...b].sort()))delete project[field];}
    }
    return stable({...snapshot,project});
  }
  const snapshotFingerprint=(state,id)=>fingerprint(sourceProof(state,id));
  function allocate(values,total){let left=total,remaining=values.reduce((n,v)=>n+v,0);return values.map((value,i)=>{const amount=i===values.length-1?left:remaining?Math.min(value,Number(BigInt(left)*BigInt(value)/BigInt(remaining))):0;left-=amount;remaining-=value;return amount;});}
  function split(state,raw,{actor='',createdAt=new Date().toISOString()}={}){
    const request=normalized(raw),requestFingerprint=fingerprint(request),existing=receipt(state,request.operationId);
    if(existing){if(existing.splitReceipt?.requestFingerprint!==requestFingerprint)fail('SPLIT_RETRY_MISMATCH','Deze bewerkingsidentiteit hoort bij een andere verdeling.');return {state:clone(state),projectId:existing.id,repeated:true};}
    const sourceId=request.sourceProjectId,info=describe(state,sourceId),sourceByKey=new Map(info.sources.map(s=>[s.key,s])),byDept=new Map();let total=0;
    for(const part of request.transfers){const source=sourceByKey.get(part.key),amount=micros(part.hours);if(!source||source.protected||source.micros===null||amount>source.micros)fail('SPLIT_PROTECTED','De gekozen overdracht is groter dan het beschikbare open werk. Bestaande inzet blijft bij het bronproject.');byDept.set(source.departmentId,(byDept.get(source.departmentId)||0)+amount);total+=amount;}
    if(total>micros(info.totalHours))fail('SPLIT_AMOUNT','De overdracht overschrijdt de bronuren.');
    const all=Object.values(state.projects.byId),norm=s=>text(s).toLowerCase();if(all.some(p=>norm(p.nr||p.number||p.code)===norm(request.newNumber)))fail('SPLIT_NUMBER_EXISTS','Het nieuwe projectnummer is al in gebruik.');
    const id='PS-'+request.operationId;if(state.projects.byId[id]||state.projectTrash?.[id])fail('SPLIT_ID_EXISTS','Deze projectidentiteit is al in gebruik.');
    const next=clone(state),source=next.projects.byId[sourceId],before=sourceSnapshot(state,sourceId),target={id,nr:request.newNumber,name:request.newName,status:'In te plannen',needHours:hours(total),splitOrigin:{operationId:request.operationId,sourceProjectId:sourceId,actor,createdAt,description:request.description}};
    for(const key of ['client','customer','opdrachtgever','location','address','city','site','plaats'])if(source[key]!==undefined)target[key]=clone(source[key]);
    source.needHours=hours(micros(info.totalHours)-total);source.splitChildren=[...(source.splitChildren||[]),{projectId:id,operationId:request.operationId,hours:hours(total),createdAt}];
    // Update every existing mirror of the same department budget. Never add
    // project or department totals together as if they were separate demand.
    for(const [field,original]of [['deptHours',source.deptHours],['requiredDeptHours',source.requiredDeptHours]])if(original&&typeof original==='object'&&!Array.isArray(original)&&Object.values(original).some(value=>micros(value)!==0)){
      target[field]=Object.create(null);for(const [dept,amount]of byDept){const keys=Object.keys(original).filter(key=>department(state,key)===dept),values=keys.map(key=>micros(original[key]));if(values.some(n=>n===null)||values.reduce((a,b)=>a+b,0)!==micros(info.budgets.find(b=>b.departmentId===dept)?.hours))fail('SPLIT_BUDGET_MISMATCH','Een afdelingsspiegel wijkt af van de bronuren. Controleer die bron eerst.');const moved=allocate(values,amount);keys.forEach((key,i)=>{source[field][key]=hours(values[i]-moved[i]);target[field][key]=hours(moved[i]);});}
    }
    const newBudgetRows=[];for(const [dept,amount]of byDept){const indices=(next.projects.deptHours||[]).map((row,i)=>projectOf(row)===sourceId&&department(state,row.deptId||row.dept||row.department)===dept?i:-1).filter(i=>i>=0);if(indices.length){const moved=allocate(indices.map(i=>micros(next.projects.deptHours[i].hours)),amount);indices.forEach((index,i)=>{const old=next.projects.deptHours[index],n=micros(old.hours);if(moved[i])newBudgetRows.push({...clone(old),id:id+'-B'+index,projectId:id,...(Object.hasOwn(old,'project')?{project:id}:{}),hours:hours(moved[i])});old.hours=hours(n-moved[i]);});}else if(amount) newBudgetRows.push({id:id+'-B'+newBudgetRows.length,projectId:id,deptId:dept,hours:hours(amount)});}
    next.projects.deptHours=[...(next.projects.deptHours||[]),...newBudgetRows];
    const sourceModel=next.ganttV2?.byProject?.[sourceId],newRows=[],taskIds=Object.create(null);
    for(const [index,part]of request.transfers.entries()){
      const item=sourceByKey.get(part.key),amount=micros(part.hours),left=item.micros-amount;
      if(item.kind==='task'){
        const row=sourceModel.rows.find(r=>String(r.id)===item.id),newTaskId=id+'-T'+index;taskIds[row.id]=newTaskId;
        row.hoursMode='manual';row.hoursSource='manual';row.manualHours=hours(left);row.hours=hours(left);row.unscheduled=true;
        newRows.push({id:newTaskId,type:'task',level:0,name:row.name,department:row.department||'(Geen)',hoursMode:'manual',hoursSource:'manual',manualHours:hours(amount),hours:hours(amount),unscheduled:true,progress:0,status:'Niet gestart',predecessor:'',...(row.notes?{notes:row.notes}:{}),...(row.customFields?{customFields:clone(row.customFields)}:{}),splitSource:{projectId:sourceId,taskId:row.id,parent:row.parent||'',predecessor:row.predecessor||''}});
      }else if(item.kind==='work'){
        const old=source.planWork.byId[item.id],newId='W:'+id+'-'+index;old.hours=hours(left);target.planWork||={version:1,byId:{}};target.planWork.byId[newId]={loose:true,title:old.title,hours:hours(amount),departmentId:old.departmentId||'',workStatus:'Open',...(old.action?{action:old.action}:{}),...(old.customFields?{customFields:clone(old.customFields)}:{})};
      }
    }
    if(newRows.length){next.ganttV2||={byProject:{}};next.ganttV2.byProject||={};next.ganttV2.byProject[id]={rows:newRows,sched:{},revisions:[]};}
    next.projects.byId[id]=target;next.projects.order=[...(next.projects.order||[]),id];
    // Only the affected source data is recoverable. Published revisions and
    // historical bookings are not copied into a new project's undo payload.
    target.splitReceipt={version:1,requestFingerprint,sourceBefore:before,sourceAfterFingerprint:snapshotFingerprint(next,sourceId),targetAfterFingerprint:snapshotFingerprint(next,id),targetModelFingerprint:fingerprint(next.ganttV2?.byProject?.[id]||null),createdTaskIds:taskIds};
    if(micros(source.needHours)+micros(target.needHours)!==micros(info.totalHours))fail('SPLIT_CONSERVATION','Urencontrole is mislukt. Er is niets opgeslagen.');
    return {state:next,projectId:id,repeated:false,summary:{before:info.totalHours,remaining:source.needHours,transferred:target.needHours,departments:[...byDept].map(([departmentId,n])=>({departmentId,hours:hours(n)}))}};
  }
  function undo(state,projectId){
    const child=state.projects?.byId?.[projectId],record=child?.splitReceipt,sourceId=child?.splitOrigin?.sourceProjectId;
    if(!record||!state.projects?.byId?.[sourceId]||snapshotFingerprint(state,sourceId)!==record.sourceAfterFingerprint||snapshotFingerprint(state,projectId)!==record.targetAfterFingerprint)fail('SPLIT_UNDO_CONFLICT','Bron of nieuw project is later gewijzigd. Automatisch herstellen zou die wijzigingen overschrijven.');
    const linked=(state.projectOverview?.taskProgressHistory||[]).some(row=>projectOf(row)===projectId)||[['tasks','byProject'],['projectOverview','notesByProject'],['projectOverview','statusByProject'],['projectOverview','progressByProject'],['projectOverview','feedbackByProject'],['projectOverview','updatedAtByProject']].some(path=>{const value=path.reduce((v,k)=>v?.[k],state)?.[projectId];return value!==undefined&&value!==null&&value!=='';})||(state.transport?.trips||[]).some(row=>projectOf(row)===projectId)||Object.values(state.projectPlanning?.byWeek||{}).some(rows=>rows.some(row=>projectOf(row)===projectId))||Object.values(state.planbord?.byDeptWeek||{}).some(week=>(week.rows||[]).some(row=>projectOf(row)===projectId))||(state.planningAssignments||[]).some(a=>a.projectId===projectId)||(state.ganttV2?.byProject?.[projectId]?.revisions||[]).length||(state.allocations?.byWeek&&Object.values(state.allocations.byWeek).some(rows=>rows.some(a=>projectOf(a)===projectId)));
    const model=state.ganttV2?.byProject?.[projectId];if(fingerprint(model||null)!==record.targetModelFingerprint)fail('SPLIT_UNDO_CONFLICT','De taken van het nieuwe deel zijn later gewijzigd. Automatisch herstellen zou die wijzigingen overschrijven.');if(linked||(model?.rows||[]).some(r=>r.splitSource?.projectId!==sourceId)||Object.keys(model?.sched||{}).length)fail('SPLIT_UNDO_CONFLICT','Het nieuwe deel is inmiddels bewerkt, ingepland of gedeeld als revisie. Automatisch herstellen is niet meer veilig.');
    const next=clone(state),keepReceipt=next.projects.byId[sourceId].splitReceipt;next.projects.byId[sourceId]=clone(record.sourceBefore.project);if(keepReceipt)next.projects.byId[sourceId].splitReceipt=keepReceipt;
    if(record.sourceBefore.model){const old=next.ganttV2.byProject[sourceId];next.ganttV2.byProject[sourceId]={...old,rows:clone(record.sourceBefore.model.rows),sched:clone(record.sourceBefore.model.sched)};}
    next.projects.deptHours=(next.projects.deptHours||[]).filter(row=>![sourceId,projectId].includes(projectOf(row)));record.sourceBefore.deptRows.forEach((row,i)=>next.projects.deptHours.splice(Math.min(record.sourceBefore.deptPositions[i],next.projects.deptHours.length),0,clone(row)));delete next.projects.byId[projectId];next.projects.order=next.projects.order.filter(id=>id!==projectId);if(next.ganttV2?.byProject)delete next.ganttV2.byProject[projectId];
    return next;
  }
  function assertProtectedRecords(current,incoming){
    for(const [id,project]of Object.entries(incoming.projects?.byId||{})){
      const prior=current.projects?.byId?.[id];const restoring=current.projectTrash?.[id]?.project;if(!prior&&['splitOrigin','splitReceipt','splitChildren'].some(k=>project[k]!==undefined)&&(!restoring||['splitOrigin','splitReceipt','splitChildren'].some(k=>stable(restoring[k])!==stable(project[k]))))fail('SPLIT_ENDPOINT_REQUIRED','Maak een projectdeel aan via Project splitsen.');
      for(const field of ['splitOrigin','splitReceipt','splitChildren'])if(prior&&stable(prior?.[field])!==stable(project[field]))fail('SPLIT_ENDPOINT_REQUIRED','Wijzig splitrelaties via de gecontroleerde projectoperatie.');
    }
  }
  root.CWSProjectSplitModel=Object.freeze({describe,normalized,receipt,split,undo,assertProtectedRecords,fingerprint,sourceProof});
})(typeof window==='undefined'?globalThis:window);
