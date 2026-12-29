// Task metadata carries aggregate quantities only. Model geometry and part lists stay with the model.
import {makePackages} from './packages.js';

export function learnedRates(history,sector,standards){
  const valid=new Map(standards.map(n=>[n.key,n.unit])),sums=new Map();
  for(const item of history||[]){
    const m=item.meta;
    if(m?.v!==1||m.sector!==sector||!valid.has(m.normKey)||valid.get(m.normKey)!==m.unit)continue;
    if(![m.qty,m.crew,item.actualHours].every(v=>Number.isFinite(v)&&v>0))continue;
    const s=sums.get(m.normKey)||{qty:0,days:0,n:0};
    s.qty+=m.qty;s.days+=item.actualHours/(8*m.crew);s.n++;
    sums.set(m.normKey,s);
  }
  for(const [k,s] of sums){
    s.rate=Math.round(s.qty/s.days*1000)/1000;
    if(!(s.rate>0&&s.rate<=1000000))sums.delete(k);
  }
  return sums;
}

// Stable change indicator for the review screen. Identity is established by group and work package.
function stamp(objects){
  let n=2166136261,b=7;
  const lines=objects.map(o=>JSON.stringify([o.id,o.building,o.ifcTasks,o.phase,o.grid,o.mark,o.material,o.storey,o.zone,o.kg,o.area,o.volume,o.length,o.hours,o.name,o.activity])).sort();
  for(const line of lines)for(let i=0;i<line.length;i++){
    n=Math.imul(n^line.charCodeAt(i),16777619);
    b=(Math.imul(b,31)+line.charCodeAt(i))|0;
  }
  return (n>>>0).toString(36)+'-'+(b>>>0).toString(36);
}

export function previousRuns(rows){
  const runs=new Map();
  for(const row of rows){
    const m=row.bimMeta;
    if(m?.v!==1||!m.group||!m.key)continue;
    if(!runs.has(m.group))runs.set(m.group,[]);
    runs.get(m.group).push(row);
  }
  return runs;
}

export function proposal(objects,opts,previous,t){
  const old=new Map(),orphans=new Set(previous),fixed=new Map(),byKey=new Map();
  for(const r of previous){
    const k=r.bimMeta.key;
    if(old.has(k))throw Error(t('Dubbele taken in deze reeks. Controleer de planning.','Duplicate tasks in this run. Review the schedule.','Doppelte Aufgaben in dieser Serie. Plan prüfen.'));
    old.set(k,r);
  }
  const packages=makePackages(objects,opts,t);
  const items=[],skipped=[],linked=new Set();
  for(const p of packages){
    const r=old.get(p.key);
    if(byKey.has(p.key))throw Error(t('Dubbele pakketnaam. Kies een andere indeling.','Duplicate package. Change grouping.','Doppeltes Paket. Gruppierung ändern.'));
    byKey.set(p.key,p);orphans.delete(r);
    const meta={v:1,key:p.key,stage:p.stage,sector:opts.sector,normKey:p.normKey,unit:p.unit,qty:p.qty,
      dayHours:opts.dayHours,week:opts.week,zoneSize:opts.zoneSize,directionOrder:opts.directionOrder,
      useHours:opts.useHours,rate:p.rate,partial:opts.partial,crew:opts.crew,digest:stamp(p.objects),count:p.objects.length,detail:opts.detail,group:opts.group};
    const same=!!r&&r.bimMeta.digest===meta.digest&&r.bimMeta.crew===meta.crew&&r.bimMeta.rate===meta.rate&&
      r.bimMeta.dayHours===meta.dayHours&&r.bimMeta.useHours===meta.useHours;
    const hours=same&&Number.isFinite(r.hours)?r.hours:Math.round(p.hours*100)/100;
    const workdays=same&&r.bimMeta.crewDays>0?r.bimMeta.crewDays:Math.max(1,Math.ceil(hours/(opts.crew*opts.dayHours)));
    meta.crewDays=workdays;
    const note=['4D',p.objects.length+' ×',p.qty+' '+p.unit,hours+' h'].join(' · ');
    const spec={key:p.key,name:p.name,stage:p.stage,hours,workdays,note,meta,department:r?.department||opts.departments[p.stage]||'',
      taskId:r?.id||'',depends:[],existingDepends:[]};
    const item={p,r,spec,changed:!!r&&(meta.digest!==r.bimMeta.digest||hours!==Number(r.hours)||workdays!==Number(r.duration))};
    if(r&&(r.locked||r.datesLocked||r.bimProtected||Number(r.progress)>0||r.type!=='task')){
      fixed.set(p.key,r.id);skipped.push(item);continue;
    }
    if(r&&r.name)spec.name=r.name;
    items.push(item);
    if(p.stage==='assembly')for(const o of p.objects)linked.add(o.id);
  }
  for(const {p,spec} of items)for(const k of p.depends){
    if(fixed.has(k))spec.existingDepends.push(fixed.get(k));
    else if(byKey.has(k))spec.depends.push(k);
    else throw Error(t('Voorganger ontbreekt.','Missing predecessor.','Vorgänger fehlt.'));
  }
  return {items,skipped,orphans:[...orphans],linked};
}

export function applyLinks(data,items,rows){
  const updated=new Set(rows.map(r=>String(r.id)));
  for(const map of [data.manual,...Object.values(data.stages)]){
    for(const [id,value] of map)if(updated.has(value))map.delete(id);
  }
  items.forEach(({p},i)=>{
    const task=String(rows[i].id);
    for(const o of p.objects){
      data.stages[p.stage]?.set(o.id,task);
      if(p.stage==='assembly')data.manual.set(o.id,task);
    }
  });
}
