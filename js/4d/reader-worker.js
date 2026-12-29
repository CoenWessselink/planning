'use strict';
// Classic worker: the pinned readers are local IIFE distributions.
// Do not derive asset URLs from model metadata, CSV headers or file names.
const vendor = new URL('/assets/4d/vendor/',self.location.origin).href;
const maxObjects = 40000, maxTriangles = 2000000;
const warnings = new Set();
const warn = message => warnings.add(message);
const progress = progress => self.postMessage({progress});
class ImportError extends Error {}
function check(ok,message) { if (!ok) throw new ImportError(message); }
function text(x) {
  const raw=typeof x==='object'?x?.value:x;
  if(typeof raw!=='string'&&!Number.isFinite(raw))return '';
  return String(raw).replace(/[\x00-\x1f\x7f]+/g,' ').trim().slice(0,320);
}
// Skip whole placeholder entries without changing grades or units such as C25/30 and kg/m³.
function materialText(x) {
  const parts=text(x).split(/(\s*\/\s*)/);
  let out='';
  for(let i=0;i<parts.length;i+=2){
    if(!parts[i]||/^\.?(?:undefined|not[ _-]?defined|null)\.?$/i.test(parts[i]))continue;
    out+=(out?parts[i-1]:'')+parts[i];
  }
  return out;
}
const key = s => text(s).normalize('NFKD').toLowerCase().replace(/[^a-z0-9]/g,'');
const aliases = {
  id:'globalid ifcguid guid code componentcode componentid stepid objectid id reference',
  phase:'montagefase erectionphase phaseid phasenumber phaseno fasenummer fasenr fase phase phasecreated fasegemaakt stage createdphase faseaangemaakt bauphase phaseerstellt phasename fasenaam',
  mark:'assemblycastunitmark assemblycastunitpositionnumber assemblypos assemblyposition assemblypositionnumber assemblynumber assemblymark merknummer merk merknaam marknummer mark marknumber posnummer positie positienummer partnumber partpositionnumber partpos partmark deelnummer tag typemark kennzeichen bauteilnummer',
  grid:'assemblycastunitpositioncode assemblypositioncode positioncode stramienpositie stramiencode stramien stramienen gridposition gridlocation gridcode grid raster aspositie assen achse',
  name:'naam name objectname benaming omschrijving description bezeichnung',
  kind:'ifcclass ifctype ifcentity ifcentiteit kind type objecttype categorie category',
  profile:'assemblycastunitmainpartprofile mainpartprofile profilename profielnaam profile profiel sectionname sectionprofile section doorsnede querschnitt profil',
  position:'partpositioncode onderdeelpositie position locatie location',
  building:'building buildingname gebouw gebouwnaam gebaude gebaudename',
  storey:'storey buildingstorey storeyname floorname level verdieping bouwlaag verdiepingnaam niveau geschoss ebene etage',
  zone:'montagevak montagezone vak werkvak erectionzone installationzone workzone zone zonename bereich abschnitt',
  length:'netlength length lengte lange lengthm lengtem lengthmm lengtemm lengthcm lengtecm partlength cutlength snijlengte boltlength grosslength',
  area:'netarea netsidearea netfloorarea netfootprintarea netceilingarea nettooppervlakte nettooppervlak nettoflache area oppervlak oppervlakte flache netprojectedarea projectedarea grossarea grosssidearea grossfloorarea grossfootprintarea grossceilingarea brutooppervlakte brutoflache netsurfacearea surfacearea grosssurfacearea',
  volume:'netvolume nettovolume nettovolumen volume inhoud volumen grossvolume brutovolume bruttovolumen',
  material:'materiaal materiaaltekla materiaalnaam materiaalkwaliteit material materialname materialgrade grade staalsoort staalkwaliteit structuralmaterial werkstoff',
  kg:'assemblycastunitweight netweight netweightkg nettogewicht gewichtkg weightkg masskg massakg kg gewicht weight mass massa grossweight brutogewicht gewichtton weightton',
  hours:'arbeidsuren werkuren montageuren manuren uren uur laborhours labourhours manhours workhours plannedhours worktime laborhour labourhour labourtime labortime hours hour arbeidsduur tijduren minuten minutes stunden',
  activity:'activiteit activity werkzaamheid werkzaamheden bewerking worktype arbeidssoort soortarbeid vakdiscipline trade discipline vakgebied arbeidstype labour labor arbeid gewerk',
};
const fields = new Map();
for (const [field,list] of Object.entries(aliases)) list.split(' ').forEach((a,i)=>fields.set(a,{field,priority:i}));
function amount(v,field,unit='') {
  const raw = text(v).toLowerCase().replace(/\s+/g,'');
  if (!raw) return null;
  if (field==='hours' && raw.startsWith('pt')) {
    const d = /^pt(?:(\d+(?:\.\d+)?)h)?(?:(\d+(?:\.\d+)?)m)?(?:(\d+(?:\.\d+)?)s)?$/.exec(raw);
    if (d && raw.length>2) {
      const hours=Number(d[1]||0)+Number(d[2]||0)/60+Number(d[3]||0)/3600;
      return Number.isFinite(hours)?hours:null;
    }
  }
  const m = /^\+?(\d[\d.,]*(?:e[+-]?\d+)?)([a-z]+[23]?)?$/.exec(raw.normalize('NFKC').replace('^',''));
  if (!m) return null;
  const u = m[2] || unit;
  let str=m[1];
  if (str.includes('.')&&str.includes(',')) str=str.lastIndexOf('.')>str.lastIndexOf(',')?str.replaceAll(',',''):str.replaceAll('.','');
  const n=Number(str.replace(',','.'));
  const factor=typeof u==='number'?u:
    field==='length' ? ({m:1,meter:1,metre:1,cm:.01,mm:.001,ft:.3048,in:.0254})[u] :
    field==='area' ? ({m2:1,cm2:1e-4,mm2:1e-6,ft2:.09290304})[u] :
    field==='volume' ? ({m3:1,cm3:1e-6,mm3:1e-9,ft3:.028316846592,l:.001})[u] :
    field==='kg' ? ({'':1,kg:1,kilogram:1,g:.001,gram:.001,t:1000,ton:1000,tonne:1000,lb:.45359237,lbs:.45359237})[u] :
    ({'':1,h:1,u:1,uur:1,uren:1,hr:1,hrs:1,hour:1,hours:1,min:1/60,minuten:1/60,minutes:1/60,minute:1/60,s:1/3600,second:1/3600,seconds:1/3600})[u];
  return Number.isFinite(n*factor) && n>=0 ? n*factor : null;
}
function attribute(attr){
  let k=key(attr);
  if(!fields.has(k))k=key(text(attr).split(/[.:]/).pop());
  const suffix=k.match(/((?:mm|cm|m|ft)[23])$/)?.[1];
  if(suffix)k=k.slice(0,-suffix.length);
  return {k,def:fields.get(k),suffix};
}
function assign(bag,attr,v,unit='') {
  const {k,def,suffix}=attribute(attr);
  if (!def || !text(v)) return;
  let {field,priority}=def;
  if(field==='material'&&!(v=materialText(v)))return;
  if(field==='profile'&&['undefined','notdefined','null'].includes(key(v)))return;
  if(['partpositionnumber','partpos','partmark','deelnummer','posnummer','positie','positienummer'].includes(k))bag.partMark??={priority,value:text(v)};
  if (['labor','labour','arbeid'].includes(k) && amount(v,'hours')!==null) {field='hours';priority=40;}
  if (bag[field]?.priority<priority || (bag[field]?.priority===priority&&!Object.hasOwn(dimensions,field)))return;
  if (field==='length'||field==='area'||field==='volume'){
    v=amount(v,field,suffix||k.match(/(mm|cm|m)$/)?.[1]||unit);
    if(v===null){warn('Maat zonder bruikbare waarde of eenheid. Controleer lengtes, oppervlakken en volumes.');return;}
  } else if (field==='kg'||field==='hours') {
    unit=k.endsWith('kg')?'kg':k.endsWith('ton')?'ton':k==='minuten'||k==='minutes'?'min':unit;
    v=amount(v,field,unit);
    if (v===null){warn('Enkele gewichten of arbeidsuren hadden een onbekende eenheid of waarde. Ze zijn leeg gelaten.');return;}
  } else v=text(v);
  if(bag[field]?.priority===priority&&bag[field].value!==v){
    bag[field].value=null;
    warn('Tegenstrijdige waarden in één set. Controleer de hoeveelheden en uren.');
    return;
  }
  bag[field]={priority,value:v};
}
function values(bag){return Object.fromEntries(Object.entries(bag).map(([field,item])=>[field,item.value]));}
function product(id,name,kind,attrs,meshes) {
  return {id:text(id),name:text(name)||text(kind),kind:text(kind),mark:'',phase:'',grid:'',material:'',profile:'',activity:'',kg:null,hours:null,length:null,area:null,volume:null,storey:'',building:'',zone:'',ifcTasks:[],...attrs,meshes};
}

// A quote-aware parser is needed for Excel exports with decimal commas or embedded delimiters.
function csvRows(data) {
  let s=new TextDecoder().decode(data);
  if(s.includes('\ufffd')) s=new TextDecoder('windows-1252').decode(data);
  s=s.trim();
  const sep=/^sep=([;,\t|])\r?\n/i.exec(s);
  if(sep) s=s.slice(sep[0].length);
  const first=s.split(/[\r\n]/,1)[0].slice(0,8192);
  const delim=sep?.[1]||[';',',','\t','|'].sort((a,b)=>first.split(b).length-first.split(a).length)[0];
  const rows=[]; let row=[],cell='',quote=false;
  for(let i=0;i<=s.length;i++){
    const c=s[i]??'\n';
    if(c==='"'&&(quote||!cell)){
      if(quote&&s[i+1]==='"'){cell+='"';i++;}
      else quote=!quote;
    }else if(!quote&&(c===delim||c==='\n'||c==='\r')){
      row.push(text(cell));cell='';
      check(row.length<=300,'De stuklijst heeft meer dan 300 kolommen.');
      if(c!==delim){
        if(row.some(Boolean)) rows.push(row);
        check(rows.length<=100001,'De stuklijst heeft meer dan 100.000 regels.');
        row=[];
      }
    }else cell+=c;
    check(cell.length<=32768,'Een veld in de CSV-stuklijst is te lang.');
  }
  check(!quote&&rows.length>1,'De CSV-stuklijst heeft geen bruikbare gegevens of bevat een onafgesloten tekstveld.');
  return rows;
}
function joinCSV(objects,data) {
  const [head,...rows]=csvRows(data);
  const ids=new Map(),elementIds=new Map(),marks=new Map(),names=new Map(),pairs=new Map(),codes=new Map(),updates=new Map();
  const pair=(mark,grid)=>JSON.stringify([mark,grid]);
  function add(index,k,obj){ if(k)index.set(k,index.has(k)&&index.get(k)!==obj ? null : obj); }
  for(const o of objects){
    add(ids,o.id,o);add(elementIds,o.elementId,o);add(marks,o.mark,o);add(names,o.name,o);
    for(const k of [o.id,o.mark,o.name])add(codes,k,o);
    if(o.mark&&o.grid){
      add(pairs,pair(o.mark,o.grid),o);
      add(codes,o.mark+'|'+o.grid,o);
    }
  }
  const elementKey=elementIds.size?head.findIndex(h=>['revitid','elementid','revitelementid'].includes(key(h))):-1;
  const genericCode=head.map(h=>key(text(h).split(/[.:]/).pop())==='code');
  let unmatched=0;
  for(const row of rows){
    const bag={},generic={};
    for(let i=0;i<head.length;i++)assign(genericCode[i]?generic:bag,head[i],row[i]);
    const {id,...attrs}=values(bag);
    // An explicit ID is authoritative. Only a generic Code may address any unique key.
    const code=generic.id?.value;
    const elementId=text(row[elementKey]);
    const o=id?ids.get(id):elementId?elementIds.get(elementId):code?codes.get(code):
      attrs.mark&&attrs.grid?pairs.get(pair(attrs.mark,attrs.grid)):
      attrs.mark?marks.get(attrs.mark):names.get(attrs.name);
    if(!o||(elementId&&elementIds.get(elementId)!==o)){unmatched++;continue;}
    updates.set(o,updates.has(o)?null:attrs);
  }
  let applied=0;
  for(const [obj,attrs] of updates)if(attrs){Object.assign(obj,attrs);applied++;}
  if(!applied)warn('Geen eenduidige CSV-koppelingen gevonden. Gebruik GlobalId, een uniek Revit ElementId, Code of Merknummer met Stramien.');
  else if(unmatched||applied<rows.length)warn((rows.length-applied)+' CSV-regel(s) zonder unieke koppeling zijn overgeslagen.');
}

let triangles=0,vertices=0;
function mesh(vertex,index,matrix=null) {
  const stride=matrix?6:3, n=vertex.length/stride;
  if(!n||!index.length)return null;
  vertices+=n;triangles+=index.length/3;
  check(triangles<=maxTriangles&&vertices<=5500000,'Te veel geometrie. Exporteer een deelmodel met minder dan 2 miljoen driehoeken en 5,5 miljoen punten.');
  check(Number.isInteger(n)&&index.length%3===0,'Het model bevat onvolledige driehoeken.');
  const positions=new Float32Array(n*3);
  if(matrix){
    // web-ifc exposes column-major transforms in metres with Y up. Restore IFC Z up.
    const m=matrix;
    for(let i=0,j=0;i<vertex.length;i+=6,j+=3){
      const x=vertex[i],y=vertex[i+1],z=vertex[i+2];
      positions[j]=m[0]*x+m[4]*y+m[8]*z+m[12];
      positions[j+1]=-(m[2]*x+m[6]*y+m[10]*z+m[14]);
      positions[j+2]=m[1]*x+m[5]*y+m[9]*z+m[13];
    }
  }else positions.set(vertex);
  // web-ifc GetIndexArray already owns an independent copy of the WASM data.
  const indices=matrix&&index instanceof Uint32Array&&index.byteLength===index.buffer.byteLength?index:new Uint32Array(index);
  for(const v of positions)check(Number.isFinite(v),'Het model bevat ongeldige coördinaten.');
  for(const i of indices)check(i<n,'Het model bevat ongeldige driehoeken.');
  return {positions,indices};
}

// Convert each dimension independently. IFC commonly combines mm, m² and m³.
const dimensions={
  length:['LENGTHUNIT','METRE',1,1],area:['AREAUNIT','SQUARE_METRE',2,1],
  volume:['VOLUMEUNIT','CUBIC_METRE',3,1],kg:['MASSUNIT','GRAM',1,.001],
  hours:['TIMEUNIT','SECOND',1,1/3600]
};
const siPrefixes=new Map([['',1],['MILLI',.001],['CENTI',.01],['DECI',.1],['MICRO',1e-6],['KILO',1000]]);
function scaleOf(get,u,field,depth=0){
  if(depth>4||!u)return NaN;
  const [dimension,base,exponent,ratio]=dimensions[field];
  if(text(u.UnitType)!==dimension)return NaN;
  if(u.ConversionFactor){
    const f=get(u.ConversionFactor),multiplier=Number(f?.ValueComponent?.value);
    return multiplier>0?multiplier*scaleOf(get,get(f?.UnitComponent),field,depth+1):NaN;
  }
  return text(u.Name)===base?siPrefixes.get(text(u.Prefix))**exponent*ratio:NaN;
}
// Grid axes use IFC project units and local placements. They are never inferred from marks.
function readAxes(get,each,metres) {
  // IFC2x3 directions are plain numbers, IFC4 wraps them in IfcReal.
  const coords=a=>[Number(a[0]?.value??a[0]),Number(a[1]?.value??a[1]),Number(a[2]?.value??a[2]??0)];
  const point=ref=>coords(get(ref).Coordinates);
  const cross=(a,b)=>a.map((_,i)=>a[(i+1)%3]*b[(i+2)%3]-a[(i+2)%3]*b[(i+1)%3]);
  const norm=a=>a.map(v=>v/Math.hypot(...a));
  const add=(a,b,t)=>a.map((v,i)=>v+t*b[i]);
  function transform(ref,depth=0){
    if(!ref)return p=>p;
    if(depth>64)throw new Error();
    const local=get(ref),frame=get(local.RelativePlacement);
    const parent=transform(local.PlacementRelTo,depth+1);
    const o=point(frame.Location);
    const z=frame.Axis?norm(coords(get(frame.Axis).DirectionRatios)):[0,0,1];
    const refX=frame.RefDirection?coords(get(frame.RefDirection).DirectionRatios):[1,0,0];
    const y=norm(cross(z,refX)),x=norm(cross(y,z));
    return p=>parent(add(add(add(o,x,p[0]),y,p[1]),z,p[2]));
  }
  function curve(c){
    if(c.type===WebIFC.IFCPOLYLINE)return c.Points.map(point);
    if(c.type===WebIFC.IFCINDEXEDPOLYCURVE){
      const points=get(c.Points).CoordList.map(coords);
      if(!c.Segments?.length)return points;
      const out=[];
      for(const segment of c.Segments){
        if(segment.constructor.name!=='IfcLineIndex')throw new Error();
        const pts=segment.value.map(i=>points[(i?.value??i)-1]);
        if(out.length&&out.at(-1)!==pts[0])throw new Error();
        for(const p of pts)if(p!==out.at(-1))out.push(p);
      }
      return out;
    }
    if(c.type===WebIFC.IFCTRIMMEDCURVE){
      const base=get(c.BasisCurve);
      if(base.type===WebIFC.IFCLINE){
        return [c.Trim1,c.Trim2].map(values=>{
          const pt=values.find(v=>v.type===WebIFC.REF);
          if(pt)return point(pt);
          const dir=get(base.Dir);
          return add(point(base.Pnt),norm(coords(get(dir.Orientation).DirectionRatios)),values[0].value*dir.Magnitude.value);
        });
      }
    }
    throw new Error();
  }
  const grids=[]; let skips=0,numPoints=0;
  each(WebIFC.IFCGRID,grid=>{
    let place;
    try{place=transform(grid.ObjectPlacement);}catch{skips++;return;}
    for(const ref of [...grid.UAxes,...grid.VAxes,...(grid.WAxes||[])]){
      try{
        const axis=get(ref), label=text(axis.AxisTag);
        const points=curve(get(axis.AxisCurve)).map(p=>place(p).map(v=>v*metres));
        if(!label||points.length<2||!points.every(pt=>pt.every(v=>Number.isFinite(v)&&Math.abs(v)<1e8))||
          !points.some(pt=>pt.some((v,i)=>v!==points[0][i])))throw new Error();
        if(axis.SameSense?.value===false)points.reverse();
        grids.push({label,points});numPoints+=points.length;
      }catch{skips++;}
      check(numPoints<=300000&&grids.length<=10000,'Te veel stramienpunten. Kies een kleiner deelmodel.');
    }
  });
  if(skips)warn(skips+' stramien(en) zonder label, plaatsing of ondersteunde aslijn zijn overgeslagen.');
  return grids;
}

function readIFC(api,model){
  const W=WebIFC;
  const get=ref=>ref?api.GetLine(model,ref.value??ref):null;
  const each=(type,cb)=>{
    const ids=api.GetLineIDsWithType(model,type);
    try {for(const id of ids){const entity=get(id);if(entity)cb(entity);}}
    finally{ids.delete?.();}
  };
  const sets=new Map(),types=new Map(),materials=new Map(),parent=new Map(),units=new Map();
  let nLinks=0;
  function link(map,child,ref){
    if(!child||!ref)return;
    check(++nLinks<=2000000,'Te veel IFC-relaties. Kies een kleiner deelmodel.');
    if(!map.has(child))map.set(child,[]);
    map.get(child).push(ref);
  }
  each(W.IFCPROJECT,p=>{
    for(const ref of get(p.UnitsInContext)?.Units||[]){
      const u=get(ref);
      if(u)units.set(text(u.UnitType),u);
    }
  });
  const scales=new Map(Object.entries(dimensions).map(([field,[unit]])=>[field,scaleOf(get,units.get(unit),field)]));
  const metres=scales.get('length');
  const grids=readAxes(get,each,metres);
  each(W.IFCRELDEFINESBYPROPERTIES,r=>{
    const refs=[r.RelatingPropertyDefinition].flat();
    for(const item of r.RelatedObjects||[])for(const ref of refs)link(sets,item.value,ref?.value);
  });
  each(W.IFCRELDEFINESBYTYPE,r=>{
    for(const item of r.RelatedObjects||[])types.set(item.value,r.RelatingType?.value);
  });
  each(W.IFCRELASSOCIATESMATERIAL,r=>{
    for(const item of r.RelatedObjects||[])link(materials,item.value,r.RelatingMaterial?.value);
  });
  // The spatial hierarchy is distinct from the assembly hierarchy. A product can
  // be contained in a space within a storey or inherit a parent assembly's storey.
  const aggregate=new Map(),container=new Map(),zoneOf=new Map(),spatialCache=new Map();
  function unique(map,id,value){
    if(!id||!value)return;
    check(++nLinks<=2000000,'Te veel IFC-relaties. Kies een kleiner deelmodel.');
    if(map.has(id)&&map.get(id)!==value){
      map.set(id,null);
      warn('Meerdere ruimtelijke indelingen gevonden. Controleer de gebouw-, bouwlaag- en vakindeling.');
    }else map.set(id,value);
  }
  for(const type of [W.IFCRELAGGREGATES,W.IFCRELNESTS])each(type,r=>{
    const owner=r.RelatingObject?.value;
    if(!owner)return;
    const assembly=api.GetLineType(model,owner)===W.IFCELEMENTASSEMBLY;
    for(const o of r.RelatedObjects||[]){
      unique(aggregate,o.value,owner);
      if(assembly)parent.set(o.value,owner);
    }
  });
  each(W.IFCRELCONTAINEDINSPATIALSTRUCTURE,r=>{
    for(const element of r.RelatedElements||[])unique(container,element.value,r.RelatingStructure?.value);
  });
  each(W.IFCRELASSIGNSTOGROUP,r=>{
    const group=get(r.RelatingGroup);
    if(group?.type!==W.IFCZONE)return;
    for(const element of r.RelatedObjects||[])unique(zoneOf,element.value,text(group.Name)||text(group.LongName));
  });
  each(W.IFCRELREFERENCEDINSPATIALSTRUCTURE,r=>{
    const zone=get(r.RelatingStructure);
    if(zone?.type!==W.IFCSPATIALZONE)return;
    for(const element of r.RelatedElements||[])unique(zoneOf,element.value,text(zone.Name)||text(zone.LongName));
  });
  function spatial(id,depth=0){
    if(!id||depth>128)return {};
    const owner=container.has(id)?container.get(id):aggregate.get(id);
    if(owner&&!spatialCache.has(owner)){
      // Only resolve each shared parent once, even for thousands of products.
      spatialCache.set(owner,{});
      const result={...spatial(owner,depth+1)};
      const type=api.GetLineType(model,owner);
      const dim=type===W.IFCBUILDING?'building':type===W.IFCBUILDINGSTOREY?'storey':type===W.IFCSPATIALZONE?'zone':'';
      if(dim){
        const item=get(owner);
        result[dim]=text(item?.Name)||text(item?.LongName);
      }
      spatialCache.set(owner,result);
    }
    const result=spatialCache.get(owner)||{};
    return zoneOf.has(id)?{...result,zone:zoneOf.get(id)||''}:result;
  }

  // Keep the task's own dates (local calendar day); elapsed time is not labour.
  const tasks=new Map(),taskLinks=new Map();
  function dateOf(v){
    const value=text(v).split('T')[0];
    if(!/^\d{4}-\d{2}-\d{2}$/.test(value))return '';
    const n=Date.parse(value);
    return Number.isFinite(n)&&new Date(n).toISOString().slice(0,10)===value?value:'';
  }
  each(W.IFCTASK,r=>{
    const time=get(r.TaskTime);
    const task={id:text(r.GlobalId)||'ifc-task-'+r.expressID,name:text(r.Name)||text(r.Identification)||text(r.TaskId),
      start:dateOf(time?.ScheduleStart),end:dateOf(time?.ScheduleFinish)};
    if(task.start&&task.end&&task.end<task.start){
      task.start=task.end='';
      warn('Een IFC-taak heeft ongeldige plandatums. Controleer de planning.');
    }
    tasks.set(r.expressID,task);
  });
  if(tasks.size){
    each(W.IFCRELASSIGNSTOPROCESS,r=>{
      const task=tasks.get(r.RelatingProcess?.value);
      if(task)for(const obj of r.RelatedObjects||[])link(taskLinks,obj.value,task);
    });
    each(W.IFCRELASSIGNSTOPRODUCT,r=>{
      for(const obj of r.RelatedObjects||[])link(taskLinks,r.RelatingProduct?.value,tasks.get(obj.value));
    });
  }
  const materialCache=new Map();
  function material(ref,depth=0){
    const id=ref?.value??ref;
    if(!id||depth>5)return '';
    if(materialCache.has(id))return materialCache.get(id);
    const line=get(id);
    if(!line)return '';
    materialCache.set(id,'');
    const nested=line.Materials||line.MaterialLayers||line.MaterialProfiles||line.MaterialConstituents||
      [line.Material||line.ForLayerSet||line.ForProfileSet];
    const names=[...new Set(nested.slice(0,100).map(o=>material(o,depth+1)).filter(Boolean))];
    const result=text(names.join(' / '))||materialText(line.Name)||materialText(line.LayerSetName);
    materialCache.set(id,result);
    return result;
  }
  const measureKinds=new Map([
    ['IFCLENGTHMEASURE','length'],['IFCPOSITIVELENGTHMEASURE','length'],['IFCAREAMEASURE','area'],
    ['IFCVOLUMEMEASURE','volume'],['IFCMASSMEASURE','kg'],['IFCTIMEMEASURE','hours']
  ]);
  const propCache=new Map(),assemblyWeights=new Map(),sourceValues=new Map();
  let propertyBudget=8*1024*1024;
  function properties(id){
    if(propCache.has(id))return propCache.get(id);
    const set=get(id),bag={},assembly={},raw=[];
    for(const ref of set?.HasProperties||set?.Quantities||[]){
      const p=get(ref);if(!p)continue;
      const v=p.NominalValue??p.WeightValue??p.TimeValue??p.LengthValue??p.AreaValue??p.VolumeValue??p.EnumerationValues?.[0]??p.ListValues?.[0];
      if(v==null)continue;
      const keyName=[text(set.Name),text(p.Name)].filter(Boolean).join(' · ');
      const rawValue=text(v);
      if(keyName&&rawValue){
        const cost=keyName.length+rawValue.length+40;
        if(raw.length<96&&cost<=propertyBudget){raw.push([keyName,rawValue]);propertyBudget-=cost;}
        else warn('Niet alle extra IFC-velden passen in de eigenschappenlijst. De automatische herkenning blijft actief.');
      }
      const {k,def}=attribute(p.Name);
      if(!def)continue;
      const {field}=def;
      let scale='';
      if(Object.hasOwn(dimensions,field)){
        const measure=measureKinds.get(v.name);
        if(measure&&measure!==field){
          warn('Eigenschap en maateenheid komen niet overeen. Controleer de hoeveelheden en uren.');
          continue;
        }
        if(p.Unit){
          scale=scaleOf(get,get(p.Unit),field);
          if(!Number.isFinite(scale)){
            warn('Onbekende maat- of tijdseenheid overgeslagen. Controleer de hoeveelheden en uren.');
            continue;
          }
        }else if(['length','area','volume'].includes(field)||measure)scale=scales.get(field);
      }
      // Tekla can repeat the entire assembly mass on every member.
      assign(k==='assemblycastunitweight'?assembly:bag,p.Name,v,scale);
    }
    if(assembly.kg)bag.assemblyKg=assembly.kg;
    if(raw.length)sourceValues.set(id,raw);
    propCache.set(id,bag);
    return bag;
  }
  // Follow mapped representations and boolean base solids to their swept section.
  const profileCache=new Map();
  function section(ref,depth=0){
    if(!ref||depth>12)return '';
    const id=ref.value;
    if(profileCache.has(id))return profileCache.get(id);
    profileCache.set(id,'');
    // Tessellated geometry has no swept profile. Avoid reading large index lists twice.
    const type=api.GetLineType(model,id);
    if(type===W.IFCTRIANGULATEDFACESET||type===W.IFCPOLYGONALFACESET)return '';
    const line=get(ref);
    if(!line)return '';
    const refs=line.Representations||line.Items||[line.MappingSource||line.MappedRepresentation||line.FirstOperand||line.SweptArea];
    const values=new Set(refs.slice(0,40).map(r=>section(r,depth+1)).filter(Boolean));
    const name=materialText(line.ProfileName)||(values.size===1?[...values][0]:'');
    profileCache.set(id,name);
    return name;
  }
  const fallbackTags=new Set();
  function metadata(entity){
    const id=entity.expressID,tid=types.get(id),type=get(tid);
    const bag={};
    const direct=sets.get(id)||[],defaults=type?.HasPropertySets||[];
    for(const [refs,bias] of [[direct,0],[defaults,100]]){
      for(const ref of refs)for(const [field,item] of Object.entries(properties(ref?.value??ref))){
        const priority=item.priority+bias, old=bag[field];
        if(!old||old.priority>priority)bag[field]={priority,value:item.value};
        else if(old.priority===priority&&old.value!==item.value&&['phase','mark','grid','hours','kg','assemblyKg','length','area','volume','building','storey','zone','profile','position','partMark'].includes(field)){
          // Never silently choose between two equally authoritative quantities or keys.
          bag[field]={priority,value:['hours','kg','assemblyKg','length','volume','area'].includes(field)?null:''};
          warn('Tegenstrijdige eigenschappen gevonden. Controleer lege fasen, merken, stramiencodes en hoeveelheden.');
        }
      }
    }
    const {id:ignore,name:label,kind:skip,assemblyKg,...attrs}=values(bag);
    attrs.expressId=id;
    attrs.sourceSets=[...direct,...defaults].map(r=>sourceValues.get(r?.value??r)).filter(Boolean);
    if(assemblyKg!=null){
      if(entity.type===W.IFCELEMENTASSEMBLY)attrs.kg=assemblyKg;
      else if(parent.has(id))assemblyWeights.set(id,assemblyKg);
      else if(attrs.kg==null)warn('Samenstellingsgewicht zonder bovenliggende samenstelling is niet als stukgewicht gebruikt.');
    }
    const name=label||text(entity.Name)||text(entity.ObjectType)||text(type?.Name);
    if(!bag.profile&&[W.IFCBEAM,W.IFCCOLUMN,W.IFCPLATE,W.IFCMEMBER,W.IFCPILE].includes(entity.type)){
      const desc=text(entity.Description);
      attrs.profile=section(entity.Representation)||(/^(?:HE[ABM]|IPE|IPN|UPE|UPN|UNP|RHS|SHS|CHS|PL|L|Ø)\d[\d.,*x× -]*$/i.test(desc)?desc:'');
    }
    if(!attrs.profile)attrs.objectType=text(entity.ObjectType)||text(type?.Name);
    const kind=entity.constructor.name;
    const tag=text(entity.Tag)||text(type?.Tag);
    if(tag)attrs.tag=tag;
    if(!bag.mark&&tag){
      attrs.mark=tag;
      fallbackTags.add(text(entity.GlobalId));
    }
    for(const source of [id,tid]){
      if(attrs.material)break;
      attrs.material=text((materials.get(source)||[]).map(m=>material(m)).filter(Boolean).join(' / '));
    }
    let uid=text(entity.GlobalId);
    if(!uid){uid='ifc-local-'+self.crypto.randomUUID();warn('Een of meer objecten missen een GlobalId. Hun koppelingen gelden alleen voor deze import.');}
    const ifcTasks=[...new Set(taskLinks.get(id))];
    return product(uid,name,kind,{...spatial(id),...attrs,ifcTasks},[]);
  }
  progress(.37);
  const loaded=new Map();
  let skipped=0,prev=-1;
  api.StreamAllMeshes(model,(flat,index,total)=>{
    const part=get(flat.expressID);
    if(!part||[W.IFCGRID,W.IFCSPACE,W.IFCOPENINGELEMENT,W.IFCANNOTATION,W.IFCVIRTUALELEMENT].includes(part.type))return;
    const obj=metadata(part);
    for(let i=0;i<flat.geometries.size();i++){
      const pg=flat.geometries.get(i);
      if(pg.geomType!==W.GEOM_TRIANGLES)continue;
      const g=api.GetGeometry(model,pg.geometryExpressID);
      try{
        const vertices=api.GetVertexArray(g.GetVertexData(),g.GetVertexDataSize());
        const indices=api.GetIndexArray(g.GetIndexData(),g.GetIndexDataSize());
        const m=mesh(vertices,indices,pg.flatTransformation);
        if(m)obj.meshes.push(m);
      }finally{g.delete();}
    }
    if(obj.meshes.length)loaded.set(part.expressID,obj);else skipped++;
    check(loaded.size<=100000,'Te veel IFC-onderdelen. Selecteer een kleiner deelmodel.');
    const step=Math.floor(50*index/(total||1));
    if(step>prev){prev=step;progress(.37+Math.min(step,50)/100);}
  },true);
  if(skipped)warn(skipped+' IFC-object(en) zonder bruikbare driehoeksgeometrie zijn overgeslagen.');
  // A Tekla assembly and its members can each have a representation. Prefer member
  // geometry, attach it once to the assembly GUID and never sum both quantities.
  const groups=new Map(),ancestors=new Set();
  for(const id of loaded.keys()){
    let p=id,depth=0;
    while(parent.has(p)){
      p=parent.get(p); ancestors.add(p);
      check(++depth<=128,'Ongeldige of te diepe IFC-merkhiërarchie.');
    }
    if(!groups.has(p))groups.set(p,[]);
    groups.get(p).push(id);
  }
  const objects=[];
  for(const [id,members]of groups){
    if(members.length===1&&id===members[0]) {objects.push(loaded.get(id));continue;}
    const obj=metadata(get(id)),children=members.filter(m=>!ancestors.has(m)).map(m=>loaded.get(m));
    for(const child of children){
      // Share a single descriptor across a member's meshes. Assembly quantities
      // stay on the parent and cannot be summed once per triangle group.
      const member={id:child.id,mark:child.partMark||child.mark,name:child.name,kind:child.kind,profile:child.profile,
        material:child.material,phase:child.phase,kg:child.kg,length:child.length,area:child.area,volume:child.volume,
        position:child.position||child.partMark||'',grid:child.grid,tag:child.tag,expressId:child.expressId,sourceSets:child.sourceSets};
      for(const m of child.meshes){m.member=member;obj.meshes.push(m);}
    }
    if(!obj.ifcTasks.length)obj.ifcTasks=[...new Set(children.flatMap(c=>c.ifcTasks))];
    for(const k of ['phase','grid','mark','activity','material','profile','building','storey','zone']){
      const seen=new Set(children.map(c=>c[k]).filter(Boolean));
      if(!obj[k]&&seen.size===1)obj[k]=[...seen][0];
      if(k==='material'&&!obj[k])obj[k]=text([...seen].join(' / '));
    }
    // Resolve only direct members. A nested assembly may refer to a different total.
    if(obj.kg==null){
      const totals=new Set(members.filter(m=>parent.get(m)===id&&assemblyWeights.has(m)).map(m=>assemblyWeights.get(m)));
      if(totals.size===1)obj.kg=totals.values().next().value;
      else if(totals.size>1)warn('Tegenstrijdige samenstellingsgewichten genegeerd. Controleer het gewicht in de stuklijst.');
    }
    for(const k of ['kg','hours','area','volume','length'])if(obj[k]==null&&children.every(c=>c[k]!=null)){
      const total=children.reduce((sum,c)=>sum+c[k],0);
      if(Number.isFinite(total))obj[k]=total;
    }
    objects.push(obj);
  }
  for(const obj of objects){
    if(!obj.activity&&obj.ifcTasks.length===1)obj.activity=obj.ifcTasks[0].name;
  }
  const provisional=objects.filter(o=>fallbackTags.has(o.id)).length;
  if(provisional)warn(provisional+' object(en) gebruiken de IFC-tag als voorlopig merk. Controleer of dit geen intern elementnummer is.');
  return {objects,grids};
}

// OCCT supplies geometry, placements and definition names. Recover the actual
// occurrence identifiers from the product structure, not the order of the CSV.
function stepNames(source){
  const defs=new Map(),products=new Map(),children=new Map(),nested=new Set();
  const props=new Map(),assignments=[],relations=new Map(),items=new Map(),representations=new Map();
  const pattern=/#(\d+)\s*=\s*(NEXT_ASSEMBLY_USAGE_OCCURRENCE|PRODUCT_DEFINITION_FORMATION_WITH_SPECIFIED_SOURCE|PRODUCT_DEFINITION_FORMATION|PRODUCT_DEFINITION|PRODUCT|MATERIAL_DESIGNATION|PROPERTY_DEFINITION|PROPERTY_DEFINITION_REPRESENTATION|REPRESENTATION|DESCRIPTIVE_REPRESENTATION_ITEM)\s*\(([^;]*)\)\s*;/gi;
  for(const [,id,entity,args] of source.matchAll(pattern)){
    const parts=Array.from(args.matchAll(/'((?:[^']|'')*)'|#(\d+)|\$/g),m=>m[2]||text(m[1]?.replaceAll("''","'")));
    const type=entity.toUpperCase();
    if(type==='PRODUCT')products.set(id,{code:parts[0],name:parts[1]||parts[0]});
    else if(type.startsWith('PRODUCT_DEFINITION'))defs.set(id,parts[2]);
    else if(type==='MATERIAL_DESIGNATION')assignments.push([parts[1],'material',parts[0]]);
    else if(type==='DESCRIPTIVE_REPRESENTATION_ITEM')items.set(id,parts);
    else if(type==='REPRESENTATION')representations.set(id,parts.slice(1,-1));
    else if(type==='PROPERTY_DEFINITION')relations.set(id,parts);
    else if(type==='PROPERTY_DEFINITION_REPRESENTATION')assignments.push(parts.slice(0,2));
    else if(parts.length>=5){
      const [tag,label,,owner,child]=parts;
      if(!children.has(owner))children.set(owner,[]);
      children.get(owner).push({code:label||tag,child,id});
      nested.add(child);
    }
  }
  const lookup=id=>products.get(defs.get(defs.get(id)));
  for(const [target,rep,material] of assignments){
    const rel=relations.get(target);
    const owner=rel?.[2]||target;
    if(!props.has(owner))props.set(owner,{});
    const bag=props.get(owner);
    if(material)assign(bag,'material',material);
    for(const ref of representations.get(rep)||[]){
      const item=items.get(ref);
      if(item)assign(bag,item[0]||rel?.[0],item[1]);
    }
  }
  function attributes(id){
    const {id:ignore,kind:skip,...attrs}=values(props.get(id)||{});
    return attrs;
  }
  const roots=[...defs.keys()].filter(id=>!nested.has(id)&&lookup(id));
  return {children,lookup,roots,attributes};
}
function readSTEP(lib,bytes){
  const model=lib.ReadStepFile(bytes,{linearUnit:'meter',angularDeflection:.55,linearDeflectionType:'absolute_value',linearDeflection:.001});
  check(model.success&&model.root&&model.meshes.length,'Geen bruikbare STEP-geometrie gevonden. Exporteer een model met vaste volumes.');
  check(model.meshes.length<=150000,'Te veel STEP-volumes. Lees een kleinere assemblage in.');
  progress(.65);
  const names=stepNames(new TextDecoder().decode(bytes));
  const objects=[],used=new Set(),occurrences=new Map();
  function visit(node,path,definition,occurrence,depth=0){
    check(depth<128,'De STEP-assemblage heeft te veel niveaus.');
    const meshes=[];
    for(const n of node.meshes||[]){
      if(used.has(n))continue;
      used.add(n);
      const g=model.meshes[n];
      const m=mesh(g.attributes.position.array,g.index.array);
      if(m)meshes.push(m);
    }
    const label=text(node.name)||text(model.meshes[node.meshes?.[0]]?.name);
    if(meshes.length){
      const part=names.lookup(definition);
      const component=occurrence?.code||part?.code||label||'STEP-'+path;
      const fields=component.split('|'), tag=/^([\w.-]*\d[\w.-]*)(?=\s|$)/.exec(label)?.[1];
      const obj=product(component,label||component,'STEP',{mark:fields.length===2?fields[0]:tag||part?.code||label,grid:fields.length===2?fields[1]:'',...names.attributes(definition),...names.attributes(occurrence?.id)},meshes);
      if(!occurrences.has(component))occurrences.set(component,[]);
      occurrences.get(component).push([obj,path]);
      objects.push(obj);
    }
    const nodes=node.children||[];
    const entries=depth===0?names.roots.map(child=>({child})):names.children.get(definition);
    const valid=entries?.length===nodes.length&&nodes.every((c,i)=>!c.name||text(c.name)===names.lookup(entries[i].child)?.name);
    if(entries?.length&&!valid)warn('Niet alle STEP-componentcodes konden aan de modelstructuur worden gekoppeld. Controleer de stuklijst.');
    nodes.forEach((c,i)=>{
      const e=valid?entries[i]:null;
      visit(c,path+'.'+(i+1),e?.child,e,depth+1);
    });
  }
  visit(model.root,'1',null,'');
  for(const group of occurrences.values())if(group.length>1){
    warn('Niet-unieke STEP-codes zijn aangevuld met hun positie in de assemblage. Controleer deze bij revisies.');
    for(const [obj,path] of group)obj.id+='@'+path;
  }
  return {objects,grids:[]};
}

self.onmessage=async({data:{file,format,csv}})=>{
  let loading=false;
  try {
    progress(.02);
    const bytes=new Uint8Array(await file.arrayBuffer());
    let result;
    if(format==='rvt'){
      check(bytes.length>=512&&[208,207,17,224,161,177,26,225].every((n,i)=>bytes[i]===n),'Dit bestand is geen geldig Revit-project (.rvt).');
      loading=true;
      importScripts(vendor+'rvt-bindings.js','./rvt-geometry.js','./rvt-reader.js');
      progress(.06);
      const response=await fetch(vendor+'rvt-2f6d55bc.wasm',{mode:'same-origin',redirect:'error'});
      if(!response.ok)throw Error();
      await self.CwsRvt.init(response);
      loading=false;progress(.12);
      result=readRvtProject(bytes,self.CwsRvt);
    }else{
      const header=new TextDecoder().decode(bytes.subarray(0,65536));
      check(/ISO-10303-21\s*;/i.test(header)&&/FILE_SCHEMA\s*\(/i.test(header),'Onbekend bestandsformaat. Kies een ongecomprimeerd IFC- of STEP-bestand.');
      const isIFC=format==='ifc';
      check(isIFC===/FILE_SCHEMA\s*\(\s*\(\s*'IFC/i.test(header),'De inhoud van het bestand past niet bij de gekozen extensie.');
      loading=true;
      progress(.06);
      if(isIFC){
        importScripts(vendor+'web-ifc-api-iife.js');
        const api=new WebIFC.IfcAPI();
        await api.Init(()=>vendor+'web-ifc.wasm',true);
        api.SetLogLevel(WebIFC.LogLevel.LOG_LEVEL_OFF);
        loading=false;progress(.15);
        const handle=api.OpenModel(bytes,{COORDINATE_TO_ORIGIN:false,MEMORY_LIMIT:536870912,CIRCLE_SEGMENTS:12});
        check(handle>=0,'Deze IFC-versie kon niet worden geopend. Gebruik IFC2x3, IFC4 of IFC4.3.');
        try{progress(.25);result=readIFC(api,handle);}finally{api.CloseModel(handle);}
      }else{
        importScripts(vendor+'occt-import-js.js');
        const lib=await occtimportjs({locateFile:()=>vendor+'occt-import-js.wasm',print(){},printErr(){}});
        loading=false;progress(.17);
        result=readSTEP(lib,bytes);
      }
    }
    const {objects}=result;
    check(objects.length,'Geen zichtbare 3D-objecten gevonden. Controleer de exportinstellingen.');
    check(objects.length<=maxObjects,'Het model bevat meer dan 40.000 zichtbare objecten. Importeer een deelmodel.');
    check(new Set(objects.map(o=>o.id)).size===objects.length,'Dubbele objectcodes gevonden. Controleer de export om onjuiste koppelingen te voorkomen.');
    progress(.9);
    if(format==='rvt')for(const o of objects)o.storey ||= o.level||'';
    if(csv)joinCSV(objects,new Uint8Array(await csv.arrayBuffer()));
    for(const o of objects){o.position ||= o.partMark||'';o.length ??= null;}
    const transfers=[];
    for(const o of objects)for(const m of o.meshes)transfers.push(m.positions.buffer,m.indices.buffer);
    progress(.98);
    self.postMessage({...result,warnings:[...warnings]},transfers);
  }catch(e){
    self.postMessage({error:e instanceof ImportError?e.message:loading?'De lokale 3D-lezer kon niet worden geladen. Herlaad de pagina.':'Het model kon niet worden verwerkt. Controleer het bestand of exporteer een kleiner deelmodel.'});
  }
};
