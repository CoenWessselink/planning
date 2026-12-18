/* Calendar edits use existing department/resource identities and preserve bookings. */
(function(root){
  'use strict';
  const days=['ma','di','wo','do','vr','za','zo'],copy=v=>JSON.parse(JSON.stringify(v)),own=(v,k)=>Object.hasOwn(v||{},k);
  const stable=v=>JSON.stringify(v,(_,x)=>x&&typeof x==='object'&&!Array.isArray(x)?Object.fromEntries(Object.keys(x).sort().map(k=>[k,x[k]])):x);
  const validDate=v=>/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v+'T00:00:00Z'))&&new Date(v+'T00:00:00Z').toISOString().slice(0,10)===v;
  function read(state,{departmentId,resourceId}={}){
    if(!!departmentId===!!resourceId)throw Error('CALENDAR_TARGET');
    if([departmentId,resourceId].some(id=>['__proto__','constructor','prototype'].includes(id)))throw Error('CALENDAR_TARGET');
    if(departmentId){
      const rows=root.CWS_CapacityModel.departments(state),id=rows.canonical(departmentId),department=rows.list.find(row=>row.id===id);
      if(!department)throw Error('CALENDAR_TARGET');
      const stored=state.settings?.departmentCalendars?.[id]||{};
      return {departmentId:id,label:department.label,workweek:copy(stored.workweek||{}),hours:copy(stored.hours||{}),overrides:copy(stored.overrides||{}),fingerprint:stable(stored)};
    }
    const resource=root.CWS_DayPlanningModel.resources(state).find(row=>row.id===resourceId);if(!resource)throw Error('CALENDAR_TARGET');
    const hours={},workweek={};for(let i=0;i<7;i++){const n=resource[days[i]]??resource.daily;hours[i+1]=n==null?'':n;workweek[i+1]=typeof resource.workweek?.[i+1]==='boolean'?resource.workweek[i+1]:n==null?null:Number(n)>0;}
    const overrides=copy(resource.calendar?.overrides||{});
    return {resourceId,label:resource.name,resource:copy(resource),workweek,hours,overrides,fingerprint:stable(resource)};
  }
  function apply(state,original,draft){
    const current=read(state,original);if(current.fingerprint!==original.fingerprint)throw Error('CALENDAR_CONFLICT');
    const workweek={},hours={},overrides=copy(draft.overrides||{}),max=original.departmentId?1e7:24;
    for(let day=1;day<=7;day++){
      const flag=draft.workweek?.[day];if(flag!==null&&flag!==undefined){if(typeof flag!=='boolean')throw Error('CALENDAR_INVALID');workweek[day]=flag;}
      const value=draft.hours?.[day];if(value!==null&&value!==undefined&&value!==''){const n=Number(value);if(!Number.isFinite(n)||n<0||n>max)throw Error('CALENDAR_INVALID');hours[day]=n;}
    }
    if(Object.keys(overrides).length>10000)throw Error('CALENDAR_INVALID');
    for(const [day,value]of Object.entries(overrides)){
      if(!validDate(day)||!value||typeof value!=='object'||Array.isArray(value))throw Error('CALENDAR_INVALID');
      if(own(value,'nonWorking')&&typeof value.nonWorking!=='boolean')throw Error('CALENDAR_INVALID');
      if(value.hours!=null&&(!Number.isFinite(value.hours)||value.hours<0||value.hours>max))throw Error('CALENDAR_INVALID');
    }
    if(original.departmentId){
      state.settings||={};state.settings.departmentCalendars||={};state.settings.departmentCalendars[original.departmentId]={...(state.settings.departmentCalendars[original.departmentId]||{}),workweek,hours,overrides};
    }else{
      const patch={...current.resource,workweek,calendar:{...current.resource.calendar,overrides}};
      for(let day=1;day<=7;day++){if(own(hours,day))patch[days[day-1]]=hours[day];else delete patch[days[day-1]];}
      state.resources||={order:[],byId:{}};state.resources.byId[original.resourceId]=patch;if(!state.resources.order.includes(original.resourceId))state.resources.order.push(original.resourceId);
      for(const key of ['employees','equipment','tools']){const list=state.settings?.tables?.[key],at=list?.findIndex(row=>String(row.id||row.email||row.name)===original.resourceId)??-1;if(at>=0){const next={...list[at],workweek,calendar:{...list[at].calendar,overrides}};for(const key of days){if(own(patch,key))next[key]=patch[key];else delete next[key];}list[at]=next;}}
    }
    return state;
  }
  root.CWSAvailabilityCalendarModel={read,apply,validDate};
})(typeof window!=='undefined'?window:globalThis);
