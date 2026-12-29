import {match,phaseAt,days} from './planning.js';
export const steps=['production','coating','transport','assembly'];
const phrases=[
  /\b(productie|fabricage|productiehal|fabrication|production|bewerken|lassen|welding|werkplaats|fertigung|herstellung|schweißen)\b/i,
  /\b(conserver\w*|coaten|coating|oppervlaktebehandeling|verzink\w*|galvani\w*|lakken|stralen|beschichtung|korrosionsschutz|verzinkung|paint\w*)\b/i,
  /\b(transport\w*|levering|leveren|vracht|expeditie|delivery|shipping|lieferung|anlieferung|logistiek)\b/i,
  /\b(\w*montage\w*|monteren|assemblage|install\w*|erect\w*|assembly|plaatsen|stellen|aanbrengen|storten|aufbau|einbau)\b/i
];
export function stageOf(row){
  for(const name of [row.name,row.path,row.department]){
    const found=steps.filter((_,i)=>phrases[i].test(name||''));
    if(found.length)return found.length===1?found[0]:'';
  }
  return '';
}
export function processLinks(data,rows,regular){
  const source=rows.filter(r=>!r.milestone&&r.type!=='summary'&&r.type!=='milestone');
  const ids=new Map(source.map(r=>[String(r.id),r]));
  const cache={schedule:regular};
  return key=>{
    if(!steps.includes(key))return regular;
    if(cache[key])return cache[key];
    const out=match(data.objects,source.filter(r=>stageOf(r)===key),new Map(),true);
    for(const [id,task] of data.stages[key]){
      if(out.has(id))out.set(id,{row:ids.get(task),reason:task?(ids.has(task)?'manual':'removed'):'excluded'});
    }
    cache[key]=out;
    return out;
  };
}
export function progressState(r,date,actual){
  const s=phaseAt(r,date,actual);
  return s==='future'&&r?.start&&r.start>date&&days(date,r.start)<=7?'soon':s;
}
export function colorFor(text){
  if(!text)return 0x95a3b2;
  let n=7;
  for(const c of String(text))n=(Math.imul(n,31)+c.codePointAt(0))>>>0;
  return [0x1971c2,0x087f5b,0x8065d0,0x138da6,0xc97414,0xa55d90,0x648217,0xab5545,0x295a88,0x007e89,0xb67c48,0x7955a6,0x3752ad][n%13];
}
export function setTask(manual,selection,value){
  for(const id of selection)if(value===null)manual.delete(id);else manual.set(id,value);
}
export function setupData(model){
  model.manual??=new Map();
  model.stages??={};
  for(const key of steps)model.stages[key]??=new Map();
  model.documents??=[];
  model.bookmarks??=[];
  model.proposals??=new Map();
  model.history??=new Map();
  return model;
}
export const midpoint=b=>b.slice(0,3).map((v,i)=>(v+b[i+3])/2);
export function parts(o){
  const grouped=new Map();
  for(const m of o.meshes){
    const part=m.member||o;
    let item=grouped.get(part.id);
    if(!item){
      item={...part,meshes:[],parentId:o.id};
      grouped.set(part.id,item);
    }
    item.meshes.push(m);
  }
  return [...grouped.values()];
}
export function entityType(o){
  const s=[o.kind,o.name,o.profile].join(' ').toLowerCase();
  if(/bolt|fastener|washer|bout|moer\b|schraub|ring din/.test(s))return 'bolt';
  if(/openingelement|voidingfeature|gatbewerking/.test(s))return 'void';
  if(/column|kolom|stütze/.test(s))return 'column';
  if(/brac|windverband|schor|diagon|verband/.test(s))return 'brace';
  if(/cladding|beplating|dakplaat|gevelplaat|sandwich/.test(s))return 'clad';
  if(/beam|ligger|träger|spant|gording/.test(s))return 'beam';
  if(/plate|plaat|blech/.test(s))return 'plate';
  return 'other';
}
