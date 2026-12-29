// The reader supplies world-space metres, Z up. Do not use the viewer's normalized coordinates.
function box(objects) {
  const b=[Infinity,Infinity,Infinity,-Infinity,-Infinity,-Infinity];
  for(const o of objects)for(const mesh of o.meshes||[]){
    const p=mesh.positions;
    if(!p)continue;
    for(let i=0;i+2<p.length;i+=3){
      const x=p[i],y=p[i+1],z=p[i+2];
      if(!Number.isFinite(x)||!Number.isFinite(y)||!Number.isFinite(z))continue;
      b[0]=Math.min(b[0],x); b[1]=Math.min(b[1],y); b[2]=Math.min(b[2],z);
      b[3]=Math.max(b[3],x); b[4]=Math.max(b[4],y); b[5]=Math.max(b[5],z);
    }
  }
  return b[0]===Infinity?null:b;
}
export function bounds(objects) {
  return box(objects)||[0,0,0,0,0,0];
}

// Infinite straight grid lines in plan. Endpoints may run in opposite directions.
const eps=1e-5;
function line(axis) {
  const p=axis?.points;
  if(!Array.isArray(p)||p.length<2||p.some(v=>!v||!Number.isFinite(v[0])||!Number.isFinite(v[1])||(v.length>2&&!Number.isFinite(v[2]))))
    throw new Error('Kies twee geldige stramienassen.');
  const [x,y]=p[0], dx=p.at(-1)[0]-x, dy=p.at(-1)[1]-y, length=Math.hypot(dx,dy);
  if(length<eps)throw new Error('Deze as heeft geen bruikbare lengte in het grondvlak.');
  const nx=-dy/length,ny=dx/length;
  const distance=(a,b)=>nx*(a-x)+ny*(b-y);
  if(p.some(([a,b])=>Math.abs(distance(a,b))>eps))throw new Error('Kies twee rechte stramienassen.');
  return {x,y,nx,ny,distance};
}
export function betweenAxes(objects,axis1,axis2) {
  const a=line(axis1),b=line(axis2);
  if(Math.abs(a.nx*b.ny-a.ny*b.nx)>1e-6)throw new Error('Kies twee evenwijdige stramienassen.');
  const width=a.distance(b.x,b.y);
  if(Math.abs(width)<eps)throw new Error('Deze assen vallen samen. Kies twee verschillende assen.');
  const ids=new Set();
  for(const o of objects){
    const c=box([o]);
    if(!c)continue;
    const d=a.distance((c[0]+c[3])/2,(c[1]+c[4])/2);
    if(d>=Math.min(0,width)-eps&&d<=Math.max(0,width)+eps)ids.add(o.id);
  }
  return ids;
}

const text=v=>String(v??'').trim();
const fold=v=>text(v).toLowerCase().replace(/\s+/g,' ');
// Match section series, never infer a section from a steel grade or an isolated mark.
const series=/(?:^|[^A-Z0-9])(?:(HE|IP)\s*(\d{2,4})\s*([ABM])|(HEAA|HEA|HEB|HEM|IPE|IPN|INP|UPE|UPN|UNP|UAP|HFRHS|CFRHS|HFCHS|CFCHS|RHS|SHS|CHS|HSS|KOKER|BUIS|TUBE|PIPE|STRIP|PLAT|PL|L|U|T|K|W|Ø)\s*[-:]?\s*(\d+(?:[.,]\d+)?(?:\s*[*X×]\s*\d+(?:[.,]\d+)?){0,3}))(?![A-Z0-9])/i;
export function profile(o) {
  const explicit=[o.profile,o.profileName,o.section].map(text).find(s=>s&&!/^\.?(?:undefined|not[ _-]?defined|null)\.?$/i.test(s));
  if(explicit)return explicit;
  for(const source of [o.type,o.objectType,o.name]){
    const match=series.exec(text(source));
    if(!match)continue;
    if(match[1])return (match[1]+match[3]+match[2]).toUpperCase();
    const prefix=match[4].toUpperCase(),size=match[5].replace(/\s/g,'').replace(/[*X×]/gi,'x').replaceAll(',','.');
    if(/^[LUTKW]$/.test(prefix)&&!size.includes('x'))continue;
    return prefix+size;
  }
  return '';
}

const filterFields=['phase','mark','position','material','profile','grid','kind','activity'];
export function selectIds(objects,filters={}) {
  const fields=filterFields.filter(k=>filters[k]!=null&&filters[k]!=='').map(k=>{
    const v=filters[k];
    return [k,new Set(Array.from(Array.isArray(v)||v instanceof Set?v:[v],fold))];
  });
  const terms=fold(filters.query).split(' ').filter(Boolean);
  const ids=new Set();
  for(const o of objects){
    if(filters.ids&&!filters.ids.has(o.id))continue;
    const read=k=>k==='profile'?profile(o):o[k];
    if(!fields.every(([k,set])=>set.has(fold(read(k)))))continue;
    if(terms.length){
      const haystack=fold([o.id,o.globalId,o.name,o.type,o.partMark,o.assembly,o.zone,o.level,...filterFields.map(read)].join(' '));
      if(!terms.every(word=>haystack.includes(word)))continue;
    }
    ids.add(o.id);
  }
  return ids;
}

// Round world coordinates to 0.1 mm to avoid export noise. Most unchanged meshes keep
// their original buffer order. Only compare triangle multisets when ordering differs.
const tick=v=>Math.round(v*10000);
function equalBuffer(a=[],b=[],coords=false) {
  if(a.length!==b.length)return false;
  for(let i=0;i<a.length;i++)if(a[i]!==b[i]&&(!coords||tick(a[i])!==tick(b[i])))return false;
  return true;
}
function sameGeometry(a,b) {
  const left=a.meshes||[],right=b.meshes||[];
  if(left.length===right.length&&left.every((m,i)=>equalBuffer(m.positions,right[i].positions,true)&&equalBuffer(m.indices,right[i].indices)))return true;
  if(!equalBuffer(bounds([a]),bounds([b]),true))return false;
  const faces=new Map();
  function count(meshes,delta){
    for(const {positions:p,indices:t} of meshes){
      const n=t?.length||p.length/3;
      const vertex=i=>{
        const j=3*(t?.length?t[i]:i);
        return tick(p[j])+','+tick(p[j+1])+','+tick(p[j+2]);
      };
      for(let i=0;i<n;i+=3){
        const face=[];
        for(let j=i;j<Math.min(i+3,n);j++)face.push(vertex(j));
        const key=face.sort().join('|'),value=(faces.get(key)||0)+delta;
        if(value<0)return false;
        if(value)faces.set(key,value);else faces.delete(key);
      }
    }
    return true;
  }
  return count(left,1)&&count(right,-1)&&faces.size===0;
}
const metadata=['mark','phase','grid','name','kind','type','activity','material','kg','hours','length','position','partMark','assembly','zone','level','building','storey','area','volume'];
function memberData(o){
  const members=new Map();
  for(const {member} of o.meshes||[])if(member&&!members.has(member.id)){
    members.set(member.id,JSON.stringify([...metadata.map(k=>text(member[k])),profile(member)]));
  }
  return [...members.values()].sort();
}
function equivalent(a,b) {
  return metadata.every(k=>text(a[k])===text(b[k]))&&profile(a)===profile(b)&&sameGeometry(a,b)&&equalBuffer(memberData(a),memberData(b));
}
function markPhase(o) {
  const m=fold(o.mark),p=fold(o.phase);
  return m&&p?JSON.stringify([m,p]):'';
}
function group(objects,key) {
  const buckets=new Map();
  for(const o of objects){
    const k=key(o);
    if(!k)continue;
    if(!buckets.has(k))buckets.set(k,[]);
    buckets.get(k).push(o);
  }
  return buckets;
}

// Only one-to-one mappings can transfer a task assignment. Reserve all competing
// old candidates for review rather than reporting any of them as definite removals.
export function compareModels(oldObjects,newObjects) {
  const old=new Set(oldObjects),next=new Set(newObjects);
  const added=new Set(),removed=new Set(),changed=new Set(),same=new Set(),ambiguous=new Set(),oldByNew=new Map();
  const guid=o=>text(o.globalId||o.GlobalId||o.guid||o.ifcGuid||o.id);
  for(const key of [o=>text(o.id),guid,markPhase]){
    const previous=group(old,key);
    for(const [k,items] of group(next,key)){
      const candidates=previous.get(k);
      if(!candidates)continue;
      for(const o of candidates)old.delete(o);
      for(const n of items)next.delete(n);
      if(candidates.length!==1||items.length!==1){
        for(const n of items)ambiguous.add(n.id);
        continue;
      }
      const a=candidates[0],b=items[0];
      oldByNew.set(b.id,a.id);
      (equivalent(a,b)?same:changed).add(b.id);
    }
  }
  for(const o of old)removed.add(o.id);
  for(const o of next)added.add(o.id);
  return {added,removed,changed,same,ambiguous,oldByNew};
}
