/* Explicit import calculations. No writes, resource allocations or guessed dates. */
(function(root){
  'use strict';
  const clone=value=>JSON.parse(JSON.stringify(value)),text=value=>String(value??'').trim(),norm=value=>text(value).normalize('NFKC').toLowerCase(),present=value=>value!==null&&value!==undefined&&text(value)!=='';
  const DAY=86400000,iso=timestamp=>new Date(timestamp).toISOString().slice(0,10),stamp=value=>Date.parse(value+'T00:00:00Z');
  const validDate=value=>/^\d{4}-\d{2}-\d{2}$/.test(value||'')&&Number.isFinite(stamp(value))&&iso(stamp(value))===value;
  const definitions=[
    ['duration','Duur in werkdagen',['duur','duur dagen','duur werkdagen','duration','duration days','working days','dauer','dauer tage','arbeitstage']],
    ['peopleCount','Aantal personen',['aantal personen','personen aantal','people count','crew size','personenanzahl','mitarbeiterzahl']],
    ['hoursPerPersonDay','Uren per persoon per dag',['uren per persoon per dag','uren persoon dag','hours per person per day','hours per person day','stunden pro person tag']],
    ['effortFormula','Berekening mensuren',['berekening mensuren','mensuren berekening','crew hours calculation','personen x uren x dagen','stundenberechnung']],
    ['progress','Percentage gereed',['percentage gereed','voortgang %','progress %','percent complete','progress percentage','fortschritt prozent','fertig %']],
    ['actualHours','Bestede uren',['bestede uren','werkelijke uren','actual hours','spent hours','ist stunden']],
    ['remainingHours','Resterende uren',['resterende uren','remaining hours','reststunden']],
    ['plannedHours','Geplande uren',['geplande uren','planned hours','planstunden']],
    ['machineHours','Machine-uren',['machine uren','machine hours','maschinenstunden']],
    ['quantity','Hoeveelheid',['hoeveelheid','aantal','quantity','menge']],
    ['milestone','Mijlpaal',['mijlpaal','milestone','meilenstein']],
    ['deriveFrom','Relatieve datum vanaf taak',['start na taak','start after','na voorganger','from predecessor','ab vorganger']]
  ];
  const hoursSuffix=/\s*(?:uur|uren|hours?|hrs?|stunden|std\.?|u|h)\s*$/i;
  const numeric={duration:{integer:true,max:3660,suffix:/\s*(?:werkdagen|dagen|days?|working days|arbeitstage|tage)\s*$/i},peopleCount:{integer:true,max:100000,suffix:/\s*(?:personen|mensen|people|persons?|mitarbeiter)\s*$/i},hoursPerPersonDay:{max:24,suffix:/\s*(?:uur|uren|hours?|hrs?|stunden|std\.?|u|h)\s*$/i},actualHours:{max:1e9,suffix:hoursSuffix},remainingHours:{max:1e9,suffix:hoursSuffix},plannedHours:{max:1e9,suffix:hoursSuffix},machineHours:{max:1e9,suffix:hoursSuffix},quantity:{max:1e9},progress:{max:100,suffix:/\s*%\s*$/}};
  function number(value,rule={}){
    if(!present(value))return {value:null};let raw=(rule.suffix?text(value).replace(rule.suffix,''):text(value)).replace(/\s/g,'');
    if(typeof value!=='number'&&/^[1-9]\d{0,2}[.,]\d{3}$/.test(raw))return {value:null,error:'DERIVED_NUMBER_AMBIGUOUS'};
    if(/^\d{1,3}(?:\.\d{3})+,\d+$/.test(raw))raw=raw.replace(/\./g,'').replace(',','.');
    else if(/^\d{1,3}(?:,\d{3})+\.\d+$/.test(raw))raw=raw.replace(/,/g,'');
    else if(/^\d+(?:[.,]\d+)?$/.test(raw))raw=raw.replace(',','.');else return {value:null,error:'DERIVED_NUMBER_INVALID'};
    const result=Number(raw);if(!Number.isFinite(result)||result<0||result>(rule.max??1e9)||rule.integer&&!Number.isInteger(result))return {value:null,error:'DERIVED_NUMBER_INVALID'};
    return {value:result};
  }
  function flag(value){if(!present(value))return null;if(value===true||/^(?:ja|yes|true|1|mijlpaal|milestone|meilenstein)$/i.test(text(value)))return true;if(value===false||/^(?:nee|no|nein|false|0)$/i.test(text(value)))return false;return undefined;}
  function calendarReady(calendar){return !!calendar?.workweek&&[1,2,3,4,5,6,7].every(day=>typeof calendar.workweek[day]==='boolean');}
  function workday(date,calendar){const override=calendar.overrides?.[date];return typeof override==='boolean'?!override:calendar.workweek[(new Date(stamp(date)).getUTCDay()+6)%7+1];}
  function move(date,amount,calendar){let current=stamp(date),remaining=Math.abs(amount),tries=0;while(remaining){current+=Math.sign(amount)*DAY;if(++tries>36600)throw Error('DERIVED_DATE_LIMIT');if(workday(iso(current),calendar))remaining--;}return iso(current);}
  function workdays(start,end,calendar){if(stamp(end)-stamp(start)>3660*DAY)throw Error('DERIVED_DATE_LIMIT');let result=0;for(let date=stamp(start);date<=stamp(end);date+=DAY)if(workday(iso(date),calendar))result++;return result;}
  function projectKey(values,state){if(values.projectId)return String(values.projectId);const matches=Object.values(state?.projects?.byId||{}).filter(project=>present(values.nr)?norm(project.nr)===norm(values.nr):present(values.name)&&norm(project.name)===norm(values.name));return matches.length===1?String(matches[0].id):'source:'+norm(values.nr||values.name);}
  function reference(value){const parts=text(value).split(/[;,\n]+/).map(text).filter(Boolean);if(parts.length!==1)return null;const match=/^(.*?)(?:\s*(FS|SS|FF|SF)\s*([+-]\d+)?)?$/i.exec(parts[0]);return match?.[1]?{id:text(match[1]),relation:(match[2]||'FS').toUpperCase(),lag:Number(match[3]||0)}:null;}
  function deriveRecords(records,{state={},calendar,derivedConfirmed=false}={}){
    const result=clone(records),projects=result.map(row=>projectKey(row.values||{},state)),resolved=new Map(),visiting=[],calReady=calendarReady(calendar);
    function issue(row,code,field){row.issues||=[];if(!row.issues.some(entry=>entry.code===code&&entry.field===field))row.issues.push({code,...(field?{field}:{})});}
    for(const row of result){
      row.values||={};row.source||={};row.issues||=[];const values=row.values;
      for(const [field,rule]of Object.entries(numeric))if(Object.hasOwn(values,field)){
        const parsed=number(values[field],rule);if(parsed.error)issue(row,parsed.error,field);else{
          if(field==='progress'&&present(values[field])&&!/%\s*$/.test(text(values[field]))&&parsed.value>0&&parsed.value<=1)issue(row,'PROGRESS_SCALE_REQUIRED',field);
          values[field]=parsed.value;
        }
      }
      if(Object.hasOwn(values,'milestone')){const parsed=flag(values.milestone);if(parsed===undefined)issue(row,'MILESTONE_VALUE_REQUIRED','milestone');else values.milestone=parsed;}
      if(present(values.effortFormula)){
        const factors=text(values.effortFormula).match(/^([\d.,]+)\s*(?:personen|people|persons?|mitarbeiter)?\s*[x×*]\s*([\d.,]+)\s*(?:uur|uren|hours?|stunden|u|h)?\s*[x×*]\s*([\d.,]+)\s*(?:dagen|days?|tage)?$/i);
        if(!factors)issue(row,'DERIVED_FORMULA_INVALID','effortFormula');else for(const [i,field]of ['peopleCount','hoursPerPersonDay','duration'].entries()){
          const parsed=number(factors[i+1],numeric[field]);if(parsed.error)issue(row,parsed.error,field);else if(present(values[field])&&values[field]!==parsed.value)issue(row,'DERIVED_FACTOR_CONFLICT',field);else values[field]=parsed.value;
        }
      }
    }
    function resolve(index){
      if(resolved.has(index))return resolved.get(index);const row=result[index],v=row.values;
      if(visiting.includes(index)){for(const at of visiting.slice(visiting.indexOf(index)))issue(result[at],'DEPENDENCY_CYCLE','deriveFrom');return null;}
      visiting.push(index);let start=validDate(v.start)?v.start:null,end=validDate(v.end)?v.end:null,proposal={},basis={},duration=typeof v.duration==='number'?v.duration:null;
      const requireCalendar=()=>{if(!calReady){issue(row,'DERIVED_CALENDAR_REQUIRED','duration');return false;}basis.calendar={workweek:clone(calendar.workweek)};return true;};
      try{
        if(v.milestone===true){
          if(Number(v.hours)>0)issue(row,'MILESTONE_HOURS_CONFLICT','hours');
          if(duration!==null&&duration!==0)issue(row,'MILESTONE_DURATION_CONFLICT','duration');
          duration=0;if(start&&end&&start!==end)issue(row,'MILESTONE_DATES_CONFLICT','milestone');
          else if(start&&!end){end=start;proposal.end=end;}else if(end&&!start){start=end;proposal.start=start;}
        }else if(duration===0)issue(row,'MILESTONE_CONFIRM_REQUIRED','duration');
        const predecessor=present(v.deriveFrom)?v.deriveFrom:!start&&!end&&duration!==null?v.predecessor:null;
        if(predecessor&&!start&&!end){
          const exactSource=result.some((candidate,at)=>candidate.selected!==false&&projects[at]===projects[index]&&[candidate.values.taskId,candidate.values.task].some(alias=>present(alias)&&norm(alias)===norm(predecessor))),existingModel=state.ganttV2?.byProject?.[projects[index]],exactExisting=(existingModel?.rows||[]).some(task=>!['summary','phase'].includes(task.type)&&[task.id,task.importSource?.taskId,task.name].some(alias=>present(alias)&&norm(alias)===norm(predecessor))),parsed=reference(predecessor),exact=exactSource||exactExisting,ref=exact?{id:text(predecessor),relation:'FS',lag:0}:parsed;if(!ref)issue(row,'DERIVED_PREDECESSOR_AMBIGUOUS','deriveFrom');
          else{
            const matches=result.map((candidate,at)=>({candidate,at})).filter(({candidate,at})=>candidate.selected!==false&&projects[at]===projects[index]&&[candidate.values.taskId,candidate.values.task].some(alias=>present(alias)&&norm(alias)===norm(ref.id)));
            let before;
            if(matches.length===1)before=resolve(matches[0].at);else if(matches.length>1)issue(row,'DERIVED_PREDECESSOR_AMBIGUOUS','deriveFrom');
            else{
              const model=state.ganttV2?.byProject?.[projects[index]],existing=(model?.rows||[]).filter(task=>!['summary','phase'].includes(task.type)&&[task.id,task.importSource?.taskId,task.name].some(alias=>present(alias)&&norm(alias)===norm(ref.id)));
              if(existing.length===1)before=model.sched?.[existing[0].id];else issue(row,existing.length?'DERIVED_PREDECESSOR_AMBIGUOUS':'DERIVED_PREDECESSOR_MISSING','deriveFrom');
            }
            const anchor=['SS','SF'].includes(ref.relation)?before?.start:before?.end;
            if(!validDate(anchor))issue(row,'DERIVED_PREDECESSOR_UNDATED','deriveFrom');
            else if(requireCalendar()){
              if(!Number.isInteger(ref.lag)||Math.abs(ref.lag)>3660)throw Error('DERIVED_DATE_LIMIT');
              const candidate=move(anchor,ref.lag+(ref.relation==='FS'?1:0),calendar);
              if(['FS','SS'].includes(ref.relation)){start=candidate;proposal.start=start;}else{end=candidate;proposal.end=end;}
              basis.predecessor={id:ref.id,relation:ref.relation,lag:ref.lag,anchor};if(present(v.deriveFrom)&&!present(v.predecessor)||exact&&parsed?.id!==ref.id)proposal.predecessor=ref.id+ref.relation+(ref.lag>0?'+'+ref.lag:ref.lag<0?String(ref.lag):'');
            }
          }
        }
        if(duration!==null){
          basis.duration=duration;
          if((start&&!end||end&&!start)&&(duration>0||v.milestone===true)){
            const anchor=start||end;if(duration===0&&v.milestone===true){if(start){end=start;proposal.end=end;}else{start=end;proposal.start=start;}}
            else if(requireCalendar()){
              if(!workday(anchor,calendar))issue(row,'DERIVED_NONWORKING_ANCHOR',start?'start':'end');
              else if(start){end=move(start,duration-1,calendar);proposal.end=end;}else{start=move(end,1-duration,calendar);proposal.start=start;}
            }
          }else if(!start&&!end)basis.dateState='unscheduled';
          else if(duration>0&&requireCalendar()&&workdays(start,end,calendar)!==duration)issue(row,'DERIVED_DURATION_CONFLICT','duration');
        }
        if(start&&end&&end<start)issue(row,'END_BEFORE_START','end');
        if(present(v.hoursPerPersonDay)){
          let days=duration;if(days===null&&start&&end&&requireCalendar())days=workdays(start,end,calendar);
          if(typeof v.peopleCount!=='number'||typeof v.hoursPerPersonDay!=='number'||days===null)issue(row,'DERIVED_EFFORT_INCOMPLETE','hours');
          else{
            const hours=Math.round(v.peopleCount*v.hoursPerPersonDay*days*1e8)/1e8;basis.effort={people:v.peopleCount,hoursPerPersonDay:v.hoursPerPersonDay,workdays:days};
            if(hours>1e9)issue(row,'DERIVED_NUMBER_INVALID','hours');else if(present(v.hours)&&Number(v.hours)!==hours)issue(row,'DERIVED_HOURS_CONFLICT','hours');else proposal.hours=hours;
          }
        }
        if(basis.calendar){const relevant=[start,end,basis.predecessor?.anchor].filter(validDate).sort();basis.calendar.overrides=Object.fromEntries(Object.entries(calendar.overrides||{}).filter(([date])=>date>=relevant[0]&&date<=relevant.at(-1)));}
        if(Object.keys(proposal).length||Object.keys(basis).length){
          row.source.derived={proposal:clone(proposal),basis:clone(basis),confirmed:derivedConfirmed};
          if(Object.keys(proposal).length&&!derivedConfirmed)issue(row,'DERIVED_CONFIRM_REQUIRED');else if(derivedConfirmed&&(!row.issues.some(entry=>/^(?:DERIVED_|MILESTONE_|DEPENDENCY_CYCLE|END_BEFORE_START)/.test(entry.code))))Object.assign(v,proposal);
        }
        const value={start,end};resolved.set(index,value);return value;
      }catch(error){issue(row,error.message==='DERIVED_DATE_LIMIT'?'DERIVED_DATE_LIMIT':'DERIVED_DATE_INVALID');resolved.set(index,null);return null;}
      finally{visiting.splice(visiting.lastIndexOf(index),1);}
    }
    for(let i=0;i<result.length;i++)resolve(i);return result;
  }
  root.CWSSmartImportDerived=Object.freeze({definitions,deriveRecords});
})(typeof window==='undefined'?globalThis:window);
