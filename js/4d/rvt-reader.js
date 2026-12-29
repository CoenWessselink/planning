'use strict';
// Run only in the lifetime of a single local model import. Do not retain
// document metadata, original paths, authors, or arbitrary project properties.
function readRvtProject(bytes,engine){
  const limit=1024*1024;
  let parsed;
  try{
    let last=0;
    parsed=engine.open(bytes,'scaffold',{maxStreamBytes:128*limit,maxInflateBytes:384*limit},()=>{
      const now=performance.now();
      if(now-last>300){last=now;progress(.12+.46*(1-Math.exp(-now/12000)));}
    });
  }catch{
    throw new ImportError('Dit RVT-project kon niet worden uitgelezen. Kies een kleiner, onbeschadigd project of importeer de IFC-export.');
  }
  const {model,diagnostics}=parsed;
  const version=Number(diagnostics?.input?.revit_version)||null;
  const entities=model?.entities;
  check(Array.isArray(entities)&&entities.some(e=>e.kind==='BuildingElement'),'Geen leesbare modelonderdelen in dit RVT-bestand. Probeer IFC of de Revit-extensie.');
  check(entities.filter(e=>e.kind==='BuildingElement').length<=maxObjects,'Het RVT-bestand bevat te veel onderdelen. Gebruik een deelmodel.');
  progress(.61);
  let binary;
  try{binary=engine.glb(model);}catch{throw new ImportError('Geen leesbare 3D-weergave in dit project. Gebruik een deelmodel of de IFC-export.');}
  const geometry=readRvtGeometry(binary);
  progress(.78);
  const get=(map,id)=>map instanceof Map?map.get(id)??map.get(String(id)):map?.[id];
  const value=(pset,name)=>text(pset?.properties?.find(p=>p.name===name)?.value);
  const sets=new Map(),grids=[],objects=[],ids=new Set();
  let gridBad=0,approximate=0,missingId=0;
  for(const entry of entities){
    if(entry.kind==='ElementPropertySet'&&geometry.has(entry.element)){
      if(!sets.has(entry.element))sets.set(entry.element,[]);
      sets.get(entry.element).push(entry.set);
    }
    if(entry.kind!=='Grid')continue;
    const elevation=model.building_storeys?.[entry.storey]?.elevation_feet;
    for(const group of entry.axes||[])for(const axis of group||[]){
      const label=text(axis.name),a=axis.start_feet,b=axis.end_feet;
      if(!label||!Number.isFinite(elevation)||![a,b].every(p=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite))||
         (a[0]===b[0]&&a[1]===b[1])||axis.center_feet||axis.radius_feet){gridBad++;continue;}
      check(grids.length<10000,'Te veel stramienassen. Kies een deelmodel.');
      grids.push({label,points:[a,b].map(([x,y])=>[x*.3048,y*.3048,elevation*.3048])});
    }
  }
  for(const [index,meshes] of geometry){
    const part=entities[index];
    if(part?.kind!=='BuildingElement')continue;
    const bag={};
    for(const group of [part.property_set,...(sets.get(index)||[])]){
      for(const field of group?.properties||[]){
        // Use explicit project quantities only. Geometry in native Revit
        // units and inferred totals are not material masses or work hours.
        if(/Feet|Area|Volume|Angle/.test(field.value?.kind))continue;
        assign(bag,field.name,field.value);
      }
    }
    const {phase,mark,grid,activity,material,kg,hours}=values(bag);
    const elementId=/^\d+$/.test(part.type_guid)?String(part.type_guid):'';
    const id=text(get(model.global_ids?.elements,index));
    // Rebar arrays can contain many pieces for one Revit ElementId.
    // Only the occurrence GUID is safe as a revision-stable identifier.
    const stable=id&&!ids.has(id);
    if(!stable)missingId++;
    const uid=stable?id:'rvt-local-'+self.crypto.randomUUID();
    ids.add(uid);
    const names=new Set();
    function add(name){
      const label=materialText(name);
      if(label&&!/^default(?:\s|$)|^<?(?:by category|unnamed|none|unassigned|not specified)>?$/i.test(label))names.add(label);
    }
    add(material);
    const layerSet=model.material_layer_sets?.[part.material_layer_set_index];
    for(const layer of layerSet?.layers||[])add(model.materials[layer.material_index]?.name);
    for(const layer of get(model.element_layers,Number(elementId))?.layers||[])add(layer.name);
    for(const p of get(model.part_materials,index)||[])add(model.materials[p.material_index]?.name);
    if(!names.size)for(const name of get(model.element_type_materials,Number(elementId))||[])add(name);
    const source=value(part.property_set,'BodySource');
    const box=meshes.some(m=>m.bbox)||/bbox|bounding_box/.test(source);
    if(box)approximate++;
    objects.push(product(uid,part.name,part.ifc_type,{
      elementId,phase:phase||'',mark:mark||'',grid:grid||'',activity:activity||'',
      material:text([...names].join(' / ')),kg:kg??null,hours:hours??null,
      level:text(model.building_storeys?.[part.storey_index]?.name),approximate:box
    },meshes));
  }
  check(objects.length,'Geen bruikbare 3D-onderdelen uit RVT. Kies een andere versie of de IFC-export.');
  const skipped=(diagnostics?.skipped||[]).reduce((sum,r)=>sum+(Number(r.count)||0),0);
  if(gridBad)warn(gridBad+' onvolledige of gebogen stramienassen zijn overgeslagen.');
  if(missingId)warn(missingId+' objecten zonder unieke bron-GUID. Controleer hun koppeling na een revisie.');
  return {objects,grids,rvt:{version,approximate,skipped,experimental:![2023,2024,2025].includes(version)}};
}
