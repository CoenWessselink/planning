/* Explicit calendars restrict availability; bookings and demand are never changed. */
(function(root){
  'use strict';
  const clone=v=>JSON.parse(JSON.stringify(v)),DAY=86400000,keys=['zo','ma','di','wo','do','vr','za'];
  const date=value=>/^\d{4}-\d{2}-\d{2}$/.test(value||'')&&Number.isFinite(Date.parse(value+'T00:00:00Z'))&&new Date(Date.parse(value+'T00:00:00Z')).toISOString().slice(0,10)===value;
  const minute=value=>{const m=/^(\d{2}):(\d{2})$/.exec(value||'');return m&&Number(m[1])<=24&&Number(m[2])<60&&(Number(m[1])<24||Number(m[2])===0)?Number(m[1])*60+Number(m[2]):null;};
  const time=value=>String(Math.floor(value/60)).padStart(2,'0')+':'+String(value%60).padStart(2,'0');
  function windows(rows){return (rows||[]).map(row=>{const start=minute(row.start),end=minute(row.end);if(start===null||end===null||end<=start)throw Error('CALENDAR_TIME_INVALID');return {start,end};}).sort((a,b)=>a.start-b.start);}
  const length=rows=>rows.reduce((sum,row)=>sum+(row.end-row.start)/60,0);
  function intersect(left,right){const rows=[];for(const a of left)for(const b of right){const start=Math.max(a.start,b.start),end=Math.min(a.end,b.end);if(end>start)rows.push({start,end});}return rows;}
  function subtract(rows,blocked){let result=rows;for(const block of blocked)result=result.flatMap(row=>block.end<=row.start||block.start>=row.end?[row]:[{start:row.start,end:Math.min(row.end,block.start)},{start:Math.max(row.start,block.end),end:row.end}].filter(row=>row.end>row.start));return result;}
  function normalize(value={}){
    if(!value||typeof value!=='object'||Array.isArray(value)||value.weekly!==undefined&&(!value.weekly||typeof value.weekly!=='object'||Array.isArray(value.weekly))||['intervals','rules'].some(key=>value[key]!==undefined&&!Array.isArray(value[key])))throw Error('CALENDAR_SHAPE_INVALID');
    const weekly={},intervals=(value.intervals||[]).map(row=>({start:row.start,end:row.end})),checked=windows(intervals);for(let i=1;i<checked.length;i++)if(checked[i].start<checked[i-1].end)throw Error('CALENDAR_TIME_INVALID');
    if(intervals.length>8||(value.rules||[]).length>366)throw Error('CALENDAR_LIMIT');
    for(const [key,flag]of Object.entries(value.weekly||{})){if(!/^[1-7]$/.test(key)||typeof flag!=='boolean')throw Error('CALENDAR_WEEK_INVALID');weekly[key]=flag;}
    const seen=new Set(),rules=(value.rules||[]).map((rule,index)=>{if(!date(rule.start)||!date(rule.end)||rule.end<rule.start||Date.parse(rule.end)-Date.parse(rule.start)>3660*DAY)throw Error('CALENDAR_DATE_INVALID');const span=rule.start+'|'+rule.end;if(seen.has(span))throw Error('CALENDAR_DUPLICATE_PERIOD');seen.add(span);if(!['closed','hours','interval'].includes(rule.mode))throw Error('CALENDAR_MODE_INVALID');const next={id:String(rule.id||'r'+index).slice(0,100),start:rule.start,end:rule.end,mode:rule.mode,label:String(rule.label||'').slice(0,160)};if(rule.mode==='hours'){if(typeof rule.hours!=='number'||!Number.isFinite(rule.hours)||rule.hours<0||rule.hours>24)throw Error('CALENDAR_HOURS_INVALID');next.hours=rule.hours;}if(rule.mode==='interval'){next.intervals=(rule.intervals||[]).map(row=>({start:row.start,end:row.end}));if(!next.intervals.length)throw Error('CALENDAR_TIME_INVALID');windows(next.intervals);}return next;});
    return {weekly,intervals,rules};
  }
  function get(state,kind,id){return state.settings?.planningCalendars?.[kind==='department'?'departments':'resources']?.[id]||{weekly:{},intervals:[],rules:[]};}
  function ruleFor(config,day){return (config.rules||[]).filter(rule=>day>=rule.start&&day<=rule.end).sort((a,b)=>(Date.parse(a.end)-Date.parse(a.start))-(Date.parse(b.end)-Date.parse(b.start)))[0]||null;}
  function apply(state,{kind,id,config}){
    if(!['department','resource'].includes(kind)||typeof id!=='string'||!id||['__proto__','constructor','prototype'].includes(id))throw Error('CALENDAR_TARGET_INVALID');
    const exists=kind==='department'?state.departments?.byId?.[id]||(state.settings?.tables?.departments||[]).some(row=>String(row.id)===id):state.resources?.byId?.[id]||root.CWS_DayPlanningModel?.resources?.(state)?.some(row=>String(row.id)===id)||['employees','equipment','tools'].some(key=>(state.settings?.tables?.[key]||[]).some(row=>String(row.id||row.name)===id));if(!exists)throw Error('CALENDAR_TARGET_INVALID');
    const result=clone(state);result.settings||={};result.settings.planningCalendars||={};const key=kind==='department'?'departments':'resources';result.settings.planningCalendars[key]||={};result.settings.planningCalendars[key][id]=normalize(config);return result;
  }
  function prepareResource(state,resource,day){
    const config=state.settings?.planningCalendars?.resources?.[resource.id];if(!config)return resource;const rule=ruleFor(config,day),weekday=new Date(day+'T00:00:00Z').getUTCDay()||7,key=keys[weekday%7];
    if(!config.intervals?.length&&!Object.hasOwn(config.weekly||{},weekday)&&!rule)return resource;
    const result=clone(resource);result.overrides={...(resource.overrides||{})};result.calendar=clone(resource.calendar||{});result.calendar.overrides||={};const specific=result.calendar.overrides[day]={...(result.calendar.overrides[day]||{})};
    if(config.intervals?.length)specific.workIntervals=clone(config.intervals);
    if(typeof config.weekly?.[weekday]==='boolean'){result.overrides[day]=!config.weekly[weekday];if(config.weekly[weekday]&&config.intervals?.length&&Number(result[key]??result.daily??0)===0)result[key]=length(windows(config.intervals));}
    if(rule?.mode==='closed')result.overrides[day]=true;
    if(rule?.mode==='hours'){result.overrides[day]=rule.hours===0;specific.hours=rule.hours;result[key]=rule.hours;}
    if(rule?.mode==='interval'){result.overrides[day]=false;specific.workIntervals=clone(rule.intervals);specific.hours=length(windows(rule.intervals));result[key]=specific.hours;}
    return result;
  }
  function restrict(state,resource,day,base,nominalHours=base.hours){
    if(!state.settings?.planningCalendars)return base;
    const department=String(resource.departmentId||resource.dept||resource.department||''),configs=[get(state,'department',department),get(state,'resource',resource.id)],weekday=new Date(day+'T00:00:00Z').getUTCDay()||7;
    let work=windows(base.intervals),reserve=windows(base.reservationIntervals||base.intervals),hours=base.hours,closed=base.nonWorking,changed=false,windowKnown=base.known||work.length>0,reserveKnown=base.known||reserve.length>0;
    const blocked=(base.blocked||[]).map(row=>({start:minute(row.start)??0,end:minute(row.end)??1440})),breaks=windows(base.breaks||[]);
    let limited=false;
    for(const config of configs){
      const rule=ruleFor(config,day);
      if((config.weekly?.[weekday]===false&&!rule)||rule?.mode==='closed'){closed=true;changed=true;}
      const limits=rule?.mode==='interval'?windows(rule.intervals):config.intervals?.length?windows(config.intervals):null;
      if(limits){
        changed=limited=true;
        // A daily budget alone has no clock times. Once a shift is available,
        // deduct leave from that shift, not again from the original budget.
        if(!windowKnown)hours=nominalHours;
        work=windowKnown?intersect(work,limits):subtract(limits,blocked.concat(breaks));
        reserve=reserveKnown?intersect(reserve,limits):subtract(limits,blocked);
        windowKnown=reserveKnown=true;
      }
      if(rule?.mode==='hours'){changed=true;if(hours!==null)hours=Math.min(hours,rule.hours);}
    }
    if(!changed)return base;
    if(closed)return {...base,hours:0,intervals:[],reservationIntervals:[],known:true,hoursKnown:true,nonWorking:true};
    // An empty intersection proves zero available time. A non-empty department
    // window is an upper bound, not proof of an individual's exact times.
    if(windowKnown&&!work.length)hours=0;
    else if(hours!==null&&work.length)hours=Math.min(hours,length(work));
    const unavailable=limited&&!(resource.type==='employee'?work:reserve).length;
    return {...base,hours:hours===null?null:Math.round(hours*100)/100,
      intervals:work.map(row=>({start:time(row.start),end:time(row.end)})),
      reservationIntervals:reserve.map(row=>({start:time(row.start),end:time(row.end)})),
      hoursKnown:hours!==null,known:base.known||hours===0,hasRosterLimits:limited,nonWorking:closed||unavailable};
  }
  function validateState(state){
    const calendars=state.settings?.planningCalendars;if(calendars===undefined)return true;
    if(!calendars||typeof calendars!=='object'||Array.isArray(calendars)||Object.keys(calendars).some(key=>!['departments','resources'].includes(key)))throw Error('CALENDAR_SHAPE_INVALID');
    for(const kind of ['departments','resources']){const values=calendars[kind];if(values===undefined)continue;if(!values||typeof values!=='object'||Array.isArray(values)||Object.keys(values).length>5000)throw Error('CALENDAR_LIMIT');for(const [id,config]of Object.entries(values)){if(!id||id.length>200||['__proto__','constructor','prototype'].includes(id)||!config||typeof config!=='object'||Array.isArray(config)||Object.keys(config).some(key=>!['weekly','intervals','rules'].includes(key)))throw Error('CALENDAR_SHAPE_INVALID');normalize(config);}}
    return true;
  }
  function project(calendars={},scope={}){
    const output={departments:{},resources:{}};for(const [kind,ids]of [['departments',scope.departmentIds||[]],['resources',scope.resourceIds||[]]])for(const id of ids){const value=calendars[kind]?.[id];if(!value)continue;const config=normalize(value);config.rules=config.rules.map(rule=>({...rule,label:'Niet beschikbaar'}));output[kind][id]=config;}return output;
  }
  root.CWSPlanningCalendarModel=Object.freeze({normalize,get,ruleFor,apply,prepareResource,restrict,validateState,project,
    supportsWeeklySupply:provider=>provider.prepareResource===prepareResource && provider.restrict===restrict});
})(typeof window==='undefined'?globalThis:window);
