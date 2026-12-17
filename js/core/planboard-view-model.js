/* Personal view definitions contain presentation only, never planning writes. */
(function(root){
  'use strict';
  const clone=value=>JSON.parse(JSON.stringify(value)),valid=value=>typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value)&&Number.isFinite(Date.parse(value+'T12:00:00Z'))&&new Date(value+'T12:00:00Z').toISOString().slice(0,10)===value;
  const day=(value,offset)=>{const date=new Date(value+'T12:00:00Z');date.setUTCDate(date.getUTCDate()+offset);return date.toISOString().slice(0,10);};
  const monday=value=>day(value,-((new Date(value+'T12:00:00Z').getUTCDay()+6)%7));
  const norm=value=>String(value||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'');
  const hash=value=>{let result=2166136261;for(const char of value){result^=char.charCodeAt(0);result=Math.imul(result,16777619);}return (result>>>0).toString(36);};
  const periods=Object.freeze(['fixed','today','this-week','next-two-weeks','this-month']);
  function records(input){
    const names=new Set(),ids=new Set(),result=[];
    for(const raw of Array.isArray(input)?input.slice(0,30):[]){
      if(!raw||typeof raw.name!=='string'||!raw.name.trim()||!raw.state||typeof raw.state!=='object'||Array.isArray(raw.state))continue;
      const name=raw.name.trim().slice(0,100);if(names.has(name))continue;names.add(name);
      let id=typeof raw.id==='string'&&/^[a-zA-Z0-9_-]{1,160}$/.test(raw.id)?raw.id:'pv-'+hash(name);while(ids.has(id))id+='-2';ids.add(id);
      result.push({id,name,state:snapshot(raw.state),period:periods.includes(raw.period)?raw.period:'fixed'});
    }
    return result;
  }
  function snapshot(view){
    const out=clone(view);for(const key of ['savedViews','classicLines','darkMode','activePresetId'])delete out[key];out.panel='';
    const keys=view.layout==='calendar'?['calendar','weekdays']:[view.layout];out.orders=Object.fromEntries(keys.filter(key=>Object.hasOwn(view.orders||{},key)).map(key=>[key,clone(view.orders[key])]));return out;
  }
  function periodPatch(preset,today){
    if(!valid(today))throw Error('VIEW_DATE_INVALID');
    const state=preset.state||{},period=periods.includes(preset.period)?preset.period:'fixed';
    if(period==='fixed')return {date:valid(state.date)?state.date:today};
    if(period==='today')return {date:today};
    const date=period==='this-week'?monday(today):period==='this-month'?today.slice(0,8)+'01':today;
    const count=period==='this-week'?7:period==='next-two-weeks'?14:new Date(Date.UTC(Number(today.slice(0,4)),Number(today.slice(5,7)),0)).getUTCDate();
    return {date,scale:'day',periodDays:count,datedPeriod:['classic','calendar'].includes(state.layout)?period==='this-week'?'week':period==='this-month'?'month':'':''};
  }
  function resolve(preset,today){return {...snapshot(preset.state),...periodPatch(preset,today),activePresetId:preset.id};}
  const templates=Object.freeze({
    engineering:{label:'Engineering',aliases:['engineering','werkvoorbereiding','tekenkamer'],layout:'work-stock',lens:'work'},
    workshop:{label:'Werkplaats',aliases:['werkplaats','productie','fabricage'],layout:'work-sequence',lens:'people'},
    assembly:{label:'Montage',aliases:['montage','uitvoering'],layout:'board',lens:'work'}
  });
  function template(key,{today,departments=[]}={}){
    const definition=templates[key];if(!definition||!valid(today))throw Error('VIEW_TEMPLATE_INVALID');
    const matches=departments.filter(department=>definition.aliases.includes(norm(department.name||department.label||department.id))),department=matches.length===1?matches[0]:null;
    return {label:definition.label,missingDepartment:!department,patch:{layout:definition.layout,lens:definition.lens,date:definition.layout==='board'?monday(today):today,scale:'day',periodDays:definition.layout==='board'?7:0,datedPeriod:'',groups:definition.lens==='people'?['people']:['project','phase','activity'],departmentId:department?String(department.id||department.name):'',projectId:'',resourceId:'',resourceType:'',query:'',status:'all',workStatus:'',workOwner:'',collapsed:[],activePresetId:'',panel:'',columns:['project','activity','location','people','resources','date','hours','status'],workColumnOrder:['title','client','owners','workStatus','action','hours','assignedHours','remainingHours','planningStatus'],workHiddenColumns:[],workVisibleOptionalColumns:key==='engineering'?['client']:[],workSort:null}};
  }
  root.CWSPlanboardViews=Object.freeze({periods,records,snapshot,periodPatch,resolve,templates,template});
})(typeof window==='undefined'?globalThis:window);
