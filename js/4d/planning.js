// Local 4D schedule. Identical part numbers do not imply identical occurrences.
const key = s=>String(s??'').normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
const compact = s=>key(s).replaceAll(' ','');
const has = (s,v)=>!!v && (' '+s+' ').includes(' '+v+' ');
const phaseKey = s=>key(s).replace(/^(fase|phase|stage|bauphase) /,'').replace(/^0+(?=\d)/,'');
const field=(r,names)=>[r,r.customFields,r.fields,r.custom,r.extra].flatMap(record=>Object.entries(record||{}))
  .find(([k,v])=>names.includes(compact(k)) && (typeof v==='string'||typeof v==='number') && String(v).trim())?.[1];
const install=/\b(montag\w*|install\w*|erect\w*|plaatsen|bouw|stellen|aanbrengen|storten|aufbau|einbau)\b/;
const prebuild=/\b(inkoop|productie|production|fertigung|engineering|teken\w*|fabric\w*|lassen|welding|werkplaats|bewerken|coating|coaten|stralen|lakken|galvani\w*|paint\w*|shipping|delivery|logistiek|expeditie|vracht|oppervlaktebehandeling|conserver\w*|lever\w*|transport\w*|verzink\w*|order\w*)\b/;
const types=[
  ['column','kolom','kolommen','stutze','stutzen','columns'],
  ['beam','ligger','liggers','trager','beams'],
  ['footing','poer','poeren','fundering','fundament','foundation'],
  ['roof','dak','dakvlak','dakplaten','dach'],
  ['floor','vloer','vloeren','boden'],
  ['wall','wand','wanden','gevel','fassade','facade'],
  ['truss','spant','spanten','vakwerkspant','binder'],
  ['door','deur','deuren','overheaddeur','tor'],
  ['purlin','gordingen','gording','pfetten']
];
const typeOf=s=>types.findIndex(list=>list.some(v=>has(s,v)));
export function groupKey(o){
  return JSON.stringify([o.phase||'',o.mark||'',o.mark?'':o.name||o.kind,o.activity||'']);
}
export function organize(objects){
  const groups=new Map();
  for(const o of objects){
    const id=groupKey(o);
    if(!groups.has(id))groups.set(id,{id,phase:o.phase,mark:o.mark,name:o.name,activity:o.activity,objects:[]});
    groups.get(id).objects.push(o);
  }
  return [...groups.values()].sort((a,b)=>Number(!a.phase)-Number(!b.phase)||String(a.phase).localeCompare(String(b.phase),'nl',{numeric:true})||
    (typeOf(key(a.name+' '+a.objects[0].kind.replace(/^ifc/i,'')))===0?-1:0)-(typeOf(key(b.name+' '+b.objects[0].kind.replace(/^ifc/i,'')))===0?-1:0));
}
function phaseIn(label){
  return [...label.matchAll(/\b(?:fase|phase|bauphase|stage) ([a-z0-9]+)\b/g)].at(-1)?.[1];
}
function markIn(name){
  // Extract the complete code before key() turns punctuation into spaces.
  const raw=String(name??'').normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().replace(/[‐‑‒–—−]/g,'-');
  const explicit=raw.match(/\b(?:merknummer|merk|marke|mark|pos)[\s:#=._-]+((?:[a-z]+\s+\d+[a-z0-9]*|[a-z0-9]+)(?:[._/-][a-z0-9]+)*)/);
  if(explicit)return explicit[1];
  const rest=raw.replace(/\b(?:phase|fase|bauphase|stage|grid|stramien|as|achse)[\s:#=._-]+[a-z0-9]+(?:[._/-][a-z0-9]+)*/g,' ');
  return rest.match(/\b([a-z]{1,4}[._/-]?\d+[a-z0-9]*(?:[._/-][a-z0-9]+)*)\b/)?.[1];
}
function prepare(r){
  const label=key(r.name), s=key([r.path,r.name].join(' '));
  const phase=field(r,['fase','phase','bauphase','stage','fasenummer'])??phaseIn(label)??phaseIn(key(r.path));
  const mark=field(r,['mark','merk','merknummer','assemblypos','partpos','posnr'])??markIn(r.name);
  return {r,id:String(r.id),label,s,phase:phaseKey(phase),mark:compact(mark),grid:key(field(r,['stramien','grid','as','achse'])??String(r.name).match(/\b(?:stramien|grid|as|achse)\s+([a-z0-9\/.-]+)/i)?.[1]),type:typeOf(label)};
}
export function match(objects,rows,manual=new Map(),dedicatedStage=false){
  const candidates=rows.filter(r=>r.type!=='summary'&&r.type!=='milestone'&&!r.milestone).map(prepare);
  const known=new Map(candidates.map(t=>[t.id,t.r]));
  const marks=new Map(),index=new Map(),tokenize=s=>s.split(' ').filter(Boolean);
  for(const o of objects){
    const m=compact(o.mark);if(!m)continue;
    if(!marks.has(m))marks.set(m,new Set());
    if(o.phase)marks.get(m).add(phaseKey(o.phase));
  }
  for(const t of candidates){
    const tokenSet=new Set([...tokenize(t.s),t.phase,t.mark,...tokenize(t.grid),'#'+t.type]);
    for(const word of tokenSet)if(word){
      if(!index.has(word))index.set(word,[]);
      index.get(word).push(t);
    }
  }
  const links=new Map(),cache=new Map();
  for(const o of objects){
    const id=String(o.id);
    if(manual.has(id)){
      const fixed=manual.get(id);
      links.set(id,{row:known.get(fixed),reason:fixed?(known.has(fixed)?'manual':'removed'):'excluded'});
      continue;
    }
    const signature=JSON.stringify([groupKey(o),o.grid,o.kind,o.name]);
    if(cache.has(signature)){links.set(id,cache.get(signature));continue;}
    const phase=phaseKey(o.phase), label=key(o.name), term=key(o.mark), mark=compact(o.mark), grid=key(o.grid);
    const kind=typeOf(key([o.name,String(o.kind).replace(/^ifc/i,'')].join(' ')));
    const activity=key(o.activity);
    let top=0,best,tie=false,reason='missing';
    const pool=new Set([phase,mark,...tokenize(phase+' '+term+' '+grid+' '+label),...(kind===-1?[]:['#'+kind])].flatMap(k=>index.get(k)||[]));
    for(const t of pool){
      const p=!!phase && (t.phase===phase||(!t.phase&&t.label===phase));
      const m=!!mark && (t.mark?t.mark===mark:t.label===term||(/[a-z]/.test(mark)&&/\d/.test(mark)&&(has(t.s,term)||has(t.s,mark))));
      const g=!!grid && t.grid===grid;
      if(t.phase&&(!phase||!p)||t.mark&&!m||t.grid&&!g)continue;
      if(!p && !g && mark && marks.get(mark)?.size>1)continue;
      if(kind!==-1 && t.type!==-1 && kind!==t.type)continue;
      const specific=kind!==-1&&t.type===kind || label.length>=4&&has(t.label,label);
      if(!m&&!p&&!g&&!specific)continue;
      if(!m&&!g&&t.label.match(/\b[a-z]{1,4}\d{2,}\b/g)?.some(v=>v!==phase&&marks.has(v)))continue;
      if(!dedicatedStage&&prebuild.test(t.label)&&!install.test(t.label)&&!has(t.label,activity))continue;
      const score=100*Number(m)+50*Number(p)+30*Number(g)+15*Number(specific)+8*Number(install.test(t.label))+16*Number(has(t.label,activity));
      if(score>top){top=score;best=t.r;tie=false;reason=m&&p?'phaseMark':m?'mark':g?'grid':p?'phase':'kind';}
      else if(score===top)tie=true;
    }
    const result={row:tie?undefined:best,reason:tie?'ambiguous':reason};
    cache.set(signature,result);links.set(id,result);
  }
  return links;
}

export function effort(o,rate=0,unit='piece'){
  if(Number.isFinite(o.hours)&&o.hours>=0)return {hours:o.hours,source:'model'};
  if(rate>0 && Number.isFinite(rate) && (unit==='piece'||o.kg>0))return {hours:rate*(unit==='piece'?1:o.kg/1000),source:'estimate'};
  return {hours:null,source:'unknown'};
}
export function totals(objects,rate,unit){
  const out={kg:0,weighed:0,hours:0,estimates:0,unknown:0,materials:new Map()};
  for(const o of objects){
    if(Number.isFinite(o.kg)){out.kg+=o.kg;out.weighed++;}
    const {hours,source}=effort(o,rate,unit);
    if(hours===null)out.unknown++;else out.hours+=hours;
    if(source==='estimate')out.estimates++;
    out.materials.set(o.material,(out.materials.get(o.material)||0)+1);
  }
  return out;
}
export function phaseAt(r,date,actual=false){
  if(!r)return 'review';
  if(actual){
    const status=key(r.status);
    if(Number(r.progress)>=100||status==='done'||status==='gereed')return 'built';
    if(r.end&&r.end<date)return 'late';
    return Number(r.progress)>0||status==='in uitvoering'?'active':'future';
  }
  if(!r.start||!r.end||r.unscheduled)return 'review';
  return date>r.end?'built':date>=r.start?'active':'future';
}
export const days=(a,b)=>Math.round((Date.parse(b)-Date.parse(a))/86400000);
// Some IFC exports repeat the same grid at every storey. Never collapse
// different XY paths or labels, or change the coordinates of the source axes.
export function gridLevels(axes) {
  const groups=new Map();
  for(const a of axes){
    const z=a.points[0]?.[2];
    if(!Number.isFinite(z)||a.points.some(p=>p[2]!==z))return {levels:[],repeat:false};
    if(!groups.has(z))groups.set(z,[]);
    groups.get(z).push(a);
  }
  const levels=[...groups].sort(([a],[b])=>a-b);
  if(levels.length<2)return {levels,repeat:false};
  const paths=group=>group.map(a=>JSON.stringify([a.label,a.points.map(([x,y])=>[x,y])])).sort();
  const base=paths(levels[0][1]);
  const repeat=levels.slice(1).every(([,group])=>group.length===base.length&&paths(group).every((s,i)=>s===base[i]));
  return {levels,repeat};
}
export const plus=(date,n)=>new Date(Date.parse(date)+n*86400000).toISOString().slice(0,10);
export function csv(rows){
  return '\uFEFF'+rows.map(row=>row.map(field=>{
    const v=String(field??'');
    return '"'+(/^[\s\u0000-\u001f]*[=+@-]/.test(v)?"'":'')+v.replaceAll('"','""')+'"';
  }).join(';')).join('\r\n');
}
