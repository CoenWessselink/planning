/* Canonical activity details. Pure and shared by the browser and Pages API. */
(function(root){
  'use strict';
  const list=value=>Array.isArray(value)?value:[], object=value=>!!value&&typeof value==='object'&&!Array.isArray(value);
  const text=(value,max=500)=>typeof value==='string'&&value.length<=max;
  const safeId=value=>text(value)&&value.length>0&&!['__proto__','prototype','constructor'].includes(value);
  const date=value=>/^\d{4}-\d{2}-\d{2}$/.test(value||'')&&Number.isFinite(Date.parse(value+'T00:00:00Z'))&&new Date(value+'T00:00:00Z').toISOString().slice(0,10)===value;
  const keys=(value,allowed)=>Object.keys(value).every(key=>allowed.includes(key));
  function safeUrl(value){
    if(!text(value,2000))return false;
    try {const url=new URL(value);return ['http:','https:'].includes(url.protocol)&&!url.username&&!url.password;}catch{return false;}
  }
  function shape(details){
    if(details===undefined)return '';
    if(!object(details)||!keys(details,['documents','checklist','dependencyIds','hourlyRate','materialCost','deadline','latitude','longitude','workflow']))return 'Ongeldige activiteitdetails.';
    for(const key of ['hourlyRate','materialCost'])if(details[key]!==undefined&&details[key]!==null&&!(typeof details[key]==='number'&&Number.isFinite(details[key])&&details[key]>=0&&details[key]<=1e9))return 'Vul een geldig positief bedrag in.';
    if(details.deadline!==undefined&&details.deadline!==''&&!date(details.deadline))return 'Kies een geldige deadline.';
    for(const [key,limit] of [['latitude',90],['longitude',180]])if(details[key]!==undefined&&details[key]!==null&&!(typeof details[key]==='number'&&Number.isFinite(details[key])&&Math.abs(details[key])<=limit))return 'Vul geldige geografische coördinaten in.';
    if((details.latitude!=null)!==(details.longitude!=null))return 'Vul beide coördinaten in.';
    for(const type of ['documents','checklist']){
      if(details[type]===undefined)continue;
      if(!Array.isArray(details[type])||details[type].length>100)return 'Maximaal 100 regels per onderdeel.';
      const seen=new Set();
      for(const row of details[type]){
        if(!object(row)||!safeId(row.id)||seen.has(row.id)||!text(row.label,1000)||!row.label.trim())return 'Controleer de omschrijving en de identiteit van de detailregel.';
        if(type==='documents'&&(!keys(row,['id','label','url'])||!safeUrl(row.url)))return 'Gebruik een geldige http- of https-link voor een document.';
        if(type==='checklist'&&(!keys(row,['id','label','done'])||typeof row.done!=='boolean'))return 'Ongeldig controlepunt.';
        seen.add(row.id);
      }
    }
    if(details.dependencyIds!==undefined&&(!Array.isArray(details.dependencyIds)||details.dependencyIds.length>100||details.dependencyIds.some(id=>!safeId(id))||new Set(details.dependencyIds).size!==details.dependencyIds.length))return 'Ongeldige of dubbele afhankelijkheid.';
    if(details.workflow!==undefined){
      const w=details.workflow;
      if(!object(w)||!keys(w,['notifyReady','notifyDeadline','notifyShortage','nextDepartmentId']))return 'Ongeldige werkstroominstelling.';
      for(const key of ['notifyReady','notifyDeadline','notifyShortage'])if(w[key]!==undefined&&typeof w[key]!=='boolean')return 'Ongeldige werkstroominstelling.';
      if(w.nextDepartmentId!==undefined&&w.nextDepartmentId!==''&&!safeId(w.nextDepartmentId))return 'Kies een geldige volgende afdeling.';
    }
    return '';
  }
  function activeDepartments(state){
    const rows=state.settings?.tables?.departments;
    const source=Array.isArray(rows)?rows:Object.entries(state.departments?.byId||{}).map(([id,row])=>({id,...row}));
    return new Set(source.filter(d=>d&&d.active!==false&&!d.deleted&&!d.deletedAt&&!d.isDeleted).map(d=>d.id||d.name));
  }
  function validate(state,proposed,existing){
    const changed=new Map(list(proposed).map(row=>[row.id,row]));
    const rows=new Map(list(existing).filter(row=>!changed.has(row.id)).concat(list(proposed)).map(row=>[row.id,row]));
    const issues=[],seen=new Set();
    const fail=(row,code,message)=>{const key=code+':'+row.id;if(!seen.has(key)){seen.add(key);issues.push({code,message,itemId:row.id});}};
    const departments=new Set(list(state.settings?.tables?.departments).map(row=>row.id).concat(Object.keys(state.departments?.byId||{})));
    for(const row of rows.values()){
      if(!row.details)continue;
      const error=shape(row.details);if(error){fail(row,'ACTIVITY_DETAILS_INVALID',error);continue;}
      if(row.details.workflow?.nextDepartmentId&&!departments.has(row.details.workflow.nextDepartmentId))fail(row,'ACTIVITY_DEPARTMENT_INVALID','De volgende afdeling bestaat niet meer.');
      if(row.status==='geannuleerd')continue;
      for(const id of row.details.dependencyIds||[]){
        const dependency=rows.get(id);
        if(id===row.id||!dependency||dependency.projectId!==row.projectId||dependency.status==='geannuleerd')fail(row,'ACTIVITY_DEPENDENCY_INVALID','Een voorganger moet een ander bestaand werkpakket van hetzelfde project zijn.');
        else if((row.releaseStatus==='released'||['bezig','gereed'].includes(row.status))&&dependency.status!=='gereed')fail(row,'ACTIVITY_DEPENDENCY_PENDING','Rond de voorgangers af voordat je dit werk vrijgeeft of uitvoert.');
        else if(date(row.date)&&date(dependency.date)&&(row.date<dependency.date||(row.date===dependency.date&&row.startTime&&dependency.endTime&&row.startTime<dependency.endTime)))fail(row,'ACTIVITY_DEPENDENCY_ORDER','Plan dit werk na het eindtijdstip van de voorgangers.');
      }
    }
    // Iterative graph traversal avoids recursion limits on imported schedules.
    const visited=new Set();
    for(const start of rows.keys()){
      if(visited.has(start))continue;
      const active=new Set(),stack=[[start,false]];
      while(stack.length){
        const [id,finish]=stack.pop();
        if(finish){active.delete(id);visited.add(id);continue;}
        if(active.has(id)){fail(rows.get(id),'ACTIVITY_DEPENDENCY_CYCLE','Afhankelijkheden mogen geen kring vormen.');continue;}
        if(visited.has(id)||!rows.has(id))continue;
        active.add(id);stack.push([id,true]);
        for(const dependency of list(rows.get(id)?.details?.dependencyIds))if(rows.has(dependency))stack.push([dependency,false]);
      }
    }
    return issues;
  }
  function costs(row){
    const d=row.details||{},rate=d.hourlyRate,materials=d.materialCost;
    const planned=rate==null?null:Math.round((row.hours||0)*rate*100)/100;
    const actual=rate==null||row.actualHours==null?null:Math.round(row.actualHours*rate*100)/100;
    return {plannedLabor:planned,actualLabor:actual,materialCost:materials??null,plannedTotal:planned==null||materials==null?null:Math.round((planned+materials)*100)/100};
  }
  function signals(state,items,today){
    const rows=list(items),all=new Map(list(root.CWS_DayPlanningModel?.list(state)||state.planningAssignments).concat(rows).map(row=>[row.id,row])),out=[];
    const model=root.CWS_DayPlanningModel,departments=activeDepartments(state);
    let employees;
    function missingRequirement(row,req){
      if(req.critical===false)return false;
      if(req.type!=='certificate')return req.status!=='ready';
      // The release check uses each person's certificate on the scheduled date,
      // independently of the manual status of this requirement.
      if(!model?.missingCertificate||!list(row.employeeIds).length)return true;
      employees??=new Map(model.resources(state).map(person=>[person.id,person]));
      return model.missingCertificate(row,req.label,employees).length>0;
    }
    const add=(row,kind,message,departmentId=row.departmentId)=>out.push({id:row.id+':'+kind,itemId:row.id,kind,message,departmentId});
    for(const row of rows){
      const d=row.details||{},w=d.workflow||{};
      if(row.status==='geannuleerd')continue;
      const done=row.status==='gereed';
      if(!done&&w.notifyDeadline&&date(d.deadline)&&date(today)&&d.deadline<today)add(row,'deadline','Deadline verstreken');
      const missing=list(row.requirements).some(req=>missingRequirement(row,req))||row.requiredPeople>list(row.employeeIds).length;
      if(!done&&w.notifyShortage&&missing)add(row,'shortage','Mensen of benodigdheden ontbreken');
      const ready=!missing&&list(d.dependencyIds).every(id=>all.get(id)?.status==='gereed')&&list(d.checklist).every(item=>item.done);
      if(!done&&w.notifyReady&&ready)add(row,'ready','Voorwaarden compleet; controleer de vrijgave');
      if(done&&w.nextDepartmentId&&departments.has(w.nextDepartmentId))add(row,'handoff','Gereed voor de volgende afdeling',w.nextDepartmentId);
    }
    return out;
  }
  root.CWS_ActivityDetailsModel={shape,safeUrl,validate,costs,signals};
})(globalThis);
