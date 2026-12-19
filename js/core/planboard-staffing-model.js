/* Informational staffing coverage. Explicit need windows never alter demand,
 * reservations, calendars or permissions. Loaded by browser and Pages Functions. */
(function(root){
  'use strict';
  const array=value=>Array.isArray(value)?value:[],object=value=>value&&typeof value==='object'&&!Array.isArray(value);
  const text=value=>String(value??''),round=value=>Math.round(value*1e6)/1e6;
  const safe=(value,max=500)=>typeof value==='string'&&value.length>0&&value.length<=max&&!/[<>\u0000-\u001f]/.test(value)&&!['__proto__','constructor','prototype'].includes(value);
  const unique=value=>[...new Set(array(value).filter(value=>typeof value==='string'&&value))];
  const numeric=value=>typeof value==='number'&&Number.isFinite(value);
  const minute=value=>{const match=/^(\d{2}):(\d{2})$/.exec(value||'');if(!match)return null;const h=Number(match[1]),m=Number(match[2]);return h<24&&m<60?h*60+m:h===24&&m===0?1440:null;};
  const time=value=>String(Math.floor(value/60)).padStart(2,'0')+':'+String(value%60).padStart(2,'0');
  const span=row=>{const start=minute(row?.startTime??row?.start),end=minute(row?.endTime??row?.end);return start!==null&&end!==null&&end>start?{start,end}:null;};
  const type=resource=>resource?.customType?'custom:'+resource.customType:text(resource?.type);
  const fail=message=>{const error=Error(message||'Controleer de benodigde middelen en tijdvakken.');error.code='STAFFING_INVALID';throw error;};
  function shape(row={}){
    if(row.resourceRequirements===undefined)return [];
    if(!Array.isArray(row.resourceRequirements)||row.resourceRequirements.length>100)fail();
    const seen=new Set();
    return row.resourceRequirements.map(requirement=>{
      if(!object(requirement)||Object.keys(requirement).some(key=>!['id','type','resourceId','quantity','unit','startTime','endTime'].includes(key))||!safe(requirement.id)||seen.has(requirement.id)||!safe(requirement.type,100)||requirement.type==='employee'||!numeric(requirement.quantity)||requirement.quantity<=0||requirement.quantity>1e9)fail();
      seen.add(requirement.id);
      if(requirement.resourceId!==undefined&&!safe(requirement.resourceId))fail();
      if(requirement.unit!==undefined&&(!safe(requirement.unit,40)||requirement.unit!==requirement.unit.trim()))fail();
      if((requirement.startTime!==undefined||requirement.endTime!==undefined)&&!span(requirement))fail();
      return {...requirement};
    });
  }
  const catalogue=state=>root.CWS_DayPlanningModel?.resources?.(state)||Object.entries(state.resources?.byId||{}).map(([id,row])=>({...row,id}));
  function validateChanges(state,items=state.planningAssignments,options={}){
    const byId=new Map(catalogue(state).map(row=>[text(row.id),row])),errors=[],old=new Map(array(state.planningAssignments).map(row=>[row.id,row]));
    const knownTypes=new Set(['machine','equipment','tool','vehicle','workspace','space','external',...Array.from(byId.values(),type)]);
    for(const row of array(items)){
      let requirements;
      try{requirements=shape(row);}catch(error){errors.push({code:'STAFFING_INVALID',message:error.message,itemId:text(row?.id)});continue;}
      for(const requirement of requirements){
        const resource=requirement.resourceId&&byId.get(requirement.resourceId);
        let message='';
        if(!knownTypes.has(requirement.type))message='Kies een geldig middeltype voor de behoefte.';
        else if(requirement.resourceId&&!resource)message='Een gevraagd middel bestaat niet meer.';
        else if(resource&&type(resource)!==requirement.type)message='Het gevraagde middel past niet bij het middeltype.';
        else if(resource&&requirement.unit!==undefined&&text(resource.unit)!==requirement.unit)message='De eenheid van de behoefte past niet bij het middel.';
        else if(!resource&&!requirement.unit&&new Set([...byId.values()].filter(value=>type(value)===requirement.type).map(value=>text(value.unit)||'stuks')).size>1)message='Kies een eenheid om verschillende middelen gescheiden te houden.';
        else if(resource?.active===false&&!array(options.preserveInactiveBookings).includes(row.id)&&JSON.stringify(old.get(row.id)?.resourceRequirements)!==JSON.stringify(row.resourceRequirements))message='Kies een actief middel voor een nieuwe behoefte.';
        if(message)errors.push({code:'STAFFING_INVALID',message,itemId:text(row.id),...(requirement.resourceId?{resourceId:requirement.resourceId}:{})});
      }
    }
    return {ok:!errors.length,errors};
  }
  const merge=windows=>{const out=[];for(const value of windows.slice().sort((a,b)=>a.start-b.start||a.end-b.end)){const previous=out.at(-1);if(previous&&value.start<=previous.end)previous.end=Math.max(previous.end,value.end);else out.push({...value});}return out;};
  const intersect=(left,right)=>left.flatMap(a=>right.map(b=>({start:Math.max(a.start,b.start),end:Math.min(a.end,b.end)})).filter(row=>row.end>row.start));
  const intervals=rows=>array(rows).map(span).filter(Boolean);
  function sameWork(need,row){
    if(!need.projectId||row.projectId!==need.projectId||row.date!==need.date||row.status==='geannuleerd')return false;
    if(need.workItemId)return row.workItemId?row.workItemId===need.workItemId:!!need.ganttTaskId&&row.ganttTaskId===need.ganttTaskId;
    const task=need.ganttTaskId||need.sourceTaskId||'';
    if(task)return text(row.ganttTaskId||row.sourceTaskId)===task;
    if(row.ganttTaskId||row.sourceTaskId||row.workItemId)return false;
    // A project/day is a filter, not a work identity. Independent loose jobs
    // cannot fulfill each other's demand. A continuation must explicitly point
    // to this need or its canonical source/range; a shared copy parent alone
    // does not make two separately declared needs interchangeable.
    const anchors=new Set([need.id,need.sourceAssignmentId,need.rangeRootId].filter(Boolean));
    return [row.id,row.sourceAssignmentId,row.rangeRootId,row.carriedFromId].some(id=>id&&anchors.has(id));
  }
  function canonicalRows(all,need){
    const byId=new Map();
    array(all).concat(need).forEach((row,index)=>{
      if(!row||!sameWork(need,row))return;
      const key=JSON.stringify([row.date,row.sourceAssignmentId||row.id||'anonymous:'+index]);
      const previous=byId.get(key);
      if(!previous||row.sourceAssignmentId||row===need&&previous.id===row.id)byId.set(key,row);
    });
    return [...byId.values()];
  }
  function simplify(windows){
    const out=[];
    for(const value of windows){const previous=out.at(-1);if(previous&&previous.end===value.start&&['required','assigned','open'].every(key=>previous[key]===value[key]))previous.end=value.end;else out.push({...value});}
    return out;
  }
  function summarize(required,needSpan,windows,unknown,extra={}){
    const known=required!==null&&!!needSpan&&!unknown.size;
    const knownAssigned=windows.length?Math.min(...windows.map(row=>row.assigned)):0;
    const total=key=>round(windows.reduce((sum,row)=>sum+(row.end-row.start)/60*row[key],0));
    const formatted=simplify(windows).map(row=>({...row,start:time(row.start),end:time(row.end),...(!known?{assigned:null,open:null,knownAssigned:row.assigned}:{}),known}));
    return {required,assigned:known?knownAssigned:null,open:known?Math.max(...windows.map(row=>row.open),0):null,known,availabilityKnown:!unknown.size,knownAssigned,unknownAssignedCount:unknown.size,requiredHours:required!==null&&needSpan?round((needSpan.end-needSpan.start)/60*required):null,assignedHours:known?total('assigned'):null,openHours:known?total('open'):null,knownAssignedHours:total('assigned'),windows:formatted,...extra};
  }
  function gaps(state,needRow,options={}){
    const requirements=shape(needRow),resources=catalogue(state),byId=new Map(resources.map(row=>[text(row.id),row]));
    const validDay=/^\d{4}-\d{2}-\d{2}$/.test(needRow.date||'')&&Number.isFinite(Date.parse(needRow.date+'T00:00:00Z'))&&new Date(needRow.date+'T00:00:00Z').toISOString().slice(0,10)===needRow.date;
    const needs=needRow?.demandMode!=='reservation'&&!!needRow.projectId&&validDay,needSpan=validDay?span(needRow):null,required=needs&&Number.isInteger(needRow?.requiredPeople)&&needRow.requiredPeople>=0?needRow.requiredPeople:null;
    const all=options.all??root.CWS_DayPlanningModel?.list?.(state)??state.planningAssignments;
    const rows=canonicalRows(all,needRow),supply=new Map(),people=new Map(),means=new Map(),peopleUnknown=new Set(),meansUnknown=new Map();
    let knownUntimedHours=0;
    function coverage(row,resource,isPerson){
      const booked=span(row);
      if(!booked||!resource||resource.planningMode==='requirement')return {windows:[],known:false};
      const key=text(resource.id);
      if(!supply.has(key))supply.set(key,root.CWS_DayPlanningModel?.availability?.(state,resource,needRow.date)||{known:false,intervals:[],reservationIntervals:[]});
      const availability=supply.get(key);
      if(!availability.known)return {windows:[],known:false};
      const allowed=intervals(isPerson?availability.intervals:availability.reservationIntervals||availability.intervals);
      const pause=isPerson&&root.CWS_DayPlanningModel?.bookingBreak?.(row,booked);
      const working=pause?[{start:booked.start,end:pause.start},{start:pause.end,end:booked.end}]:[booked];
      return {windows:intersect(working,allowed),known:true};
    }
    for(const row of rows){
      const ids=unique(row.employeeIds);
      if(!span(row)&&['daily-hours','total-hours'].includes(row.bookingMode)&&numeric(row.hours)&&ids.length)knownUntimedHours+=row.hours;
      for(const id of ids){
        const resource=byId.get(id),value=resource?.type==='employee'?coverage(row,resource,true):{known:false,windows:[]};
        if(!value.known)peopleUnknown.add(id);
        people.set(id,merge((people.get(id)||[]).concat(value.windows)));
      }
      const bookings=new Map(array(row.resourceBookings).filter(booking=>booking&&typeof booking.resourceId==='string').map(booking=>[booking.resourceId,booking]));
      for(const [id,booking]of bookings){
        const resource=byId.get(id),quantity=resource?.planningMode==='unique'||!resource?.planningMode?1:booking.quantity,value=coverage(row,resource,false);
        if(!value.known||!numeric(quantity)||quantity<=0){meansUnknown.set(id,resource||null);continue;}
        if(!means.has(id))means.set(id,{resource,bookings:[]});
        means.get(id).bookings.push(...value.windows.map(window=>({...window,quantity})));
      }
    }
    const peopleBoundaries=needSpan?[needSpan.start,needSpan.end,...[...people.values()].flatMap(windows=>windows.flatMap(window=>[Math.max(needSpan.start,Math.min(needSpan.end,window.start)),Math.max(needSpan.start,Math.min(needSpan.end,window.end))]))]:[];
    const points=[...new Set(peopleBoundaries)].sort((a,b)=>a-b),peopleWindows=[];
    for(let index=0;index<points.length-1;index++)if(points[index+1]>points[index]){
      const start=points[index],end=points[index+1],assigned=[...people.values()].filter(windows=>windows.some(window=>window.start<=start&&window.end>=end)).length;
      peopleWindows.push({start,end,required,assigned,open:required===null?null:Math.max(0,required-assigned)});
    }
    const peopleResult=summarize(required,needSpan,peopleWindows,peopleUnknown,{knownUntimedHours:round(knownUntimedHours)});
    const declared=requirements.map(requirement=>{
      const units=new Set(resources.filter(resource=>type(resource)===requirement.type&&(!requirement.resourceId||resource.id===requirement.resourceId)).map(resource=>text(resource.unit)||'stuks'));
      const ambiguousUnit=!requirement.unit&&units.size>1;
      return {...requirement,effectiveUnit:requirement.unit||(units.size===1?[...units][0]:'stuks'),ambiguousUnit,needSpan:span(requirement)||needSpan,active:needs};
    });
    const boundaries=[...new Set(declared.flatMap(requirement=>requirement.needSpan?[requirement.needSpan.start,requirement.needSpan.end]:[]).concat([...means.values()].flatMap(value=>value.bookings.flatMap(window=>[window.start,window.end]))))].sort((a,b)=>a-b);
    const windows=declared.map(()=>[]),unknown=declared.map(()=>new Set());
    const matches=(requirement,resource)=>!!resource&&type(resource)===requirement.type&&(!requirement.resourceId||requirement.resourceId===resource.id)&&(!requirement.unit||requirement.unit===text(resource.unit))&&(!requirement.ambiguousUnit)&&(!requirement.effectiveUnit||requirement.effectiveUnit===(text(resource.unit)||'stuks'));
    for(let index=0;index<declared.length;index++){
      if(declared[index].ambiguousUnit)unknown[index].add('unit:'+declared[index].id);
      for(const [id,resource]of meansUnknown)if(!resource||matches(declared[index],resource)||declared[index].resourceId===id)unknown[index].add(id);
    }
    for(let index=0;index<boundaries.length-1;index++){
      const start=boundaries[index],end=boundaries[index+1];if(end<=start)continue;
      const available=new Map([...means].map(([id,value])=>[id,{resource:value.resource,quantity:value.resource.planningMode==='unique'||!value.resource.planningMode?Number(value.bookings.some(row=>row.start<=start&&row.end>=end)):value.bookings.filter(row=>row.start<=start&&row.end>=end).reduce((sum,row)=>sum+row.quantity,0)}]));
      const order=declared.map((value,index)=>({value,index})).sort((a,b)=>Number(!!b.value.resourceId)-Number(!!a.value.resourceId)||a.index-b.index);
      for(const {value,index:requirementIndex}of order){
        if(!value.active||!value.needSpan||start<value.needSpan.start||end>value.needSpan.end)continue;
        let assigned=0;
        for(const candidate of available.values())if(matches(value,candidate.resource)&&candidate.quantity>0){const used=Math.min(candidate.quantity,Math.max(0,value.quantity-assigned));candidate.quantity-=used;assigned+=used;}
        windows[requirementIndex].push({start,end,required:value.quantity,assigned:round(assigned),open:round(Math.max(0,value.quantity-assigned))});
      }
    }
    const resourceResults=declared.map((requirement,index)=>({id:requirement.id,type:requirement.type,...(requirement.resourceId?{resourceId:requirement.resourceId}:{}),unit:requirement.ambiguousUnit?'':requirement.effectiveUnit,...summarize(requirement.active?requirement.quantity:null,requirement.needSpan,windows[index],unknown[index])}));
    return {people:peopleResult,resources:resourceResults,known:peopleResult.known&&resourceResults.every(value=>value.known),needId:text(needRow.id),date:text(needRow.date)};
  }
  root.CWSPlanboardStaffing=Object.freeze({shape,validateChanges,gaps});
})(typeof window==='undefined'?globalThis:window);
