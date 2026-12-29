import {hasModule,isModularPlan} from './_module_scope.js';
import {httpError} from './_validation.js';

// These are workspace sections, not permissions stored in the workspace.
// Projects, Gantt, their sources, department names and the working calendar
// remain shared. Both add-ons can maintain the same roster independently.
const hiddenFields=user=>{
  const capacity=hasModule(user,'capaciteit'),board=hasModule(user,'planbord');
  const fields=[];
  if(!capacity)fields.push(
    ['capacity',{availabilityOverrides:{},updatedAt:null}],
    ['settings.planningCalendars',{}],['settings.capacity',{}]
  );
  if(!board)fields.push(
    ['planbord',{byDeptWeek:{}}],['planningAssignments',[]],
    ['projects.planboardFields',[]],['settings.dayPlanning',{}]
  );
  if(!capacity&&!board)fields.push(
    ['allocations',{byWeek:{}}],['resources',{order:[],byId:{}}],['resourceAvailability',[]],
    ['settings.employeeWork',{}],['settings.datasets.teams',{order:[],byId:{}}],
    ...['employees','equipment','tools','teams','vehicles','machines','workspaces'].map(name=>['settings.tables.'+name,[]])
  );
  return fields;
};
const object=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const positions=(root,key)=>key.split('.').reduce((data,k)=>object(data)&&Object.hasOwn(data,k)?data[k]:undefined,root);
const assign=(root,key,value)=>{
  const items=key.split('.'),leaf=items.pop();
  let node=root;
  for(const name of items){
    if(!object(node[name])){
      if(value===undefined)return;
      node[name]={};
    }
    node=node[name];
  }
  if(value===undefined)delete node[leaf];
  else node[leaf]=structuredClone(value);
};
function equivalent(value,expected){
  if(value===expected)return true;
  if(Array.isArray(value))return Array.isArray(expected)&&expected.length===value.length&&value.every((n,i)=>equivalent(n,expected[i]));
  return object(value)&&object(expected)&&Object.keys(value).length===Object.keys(expected).length&&
    Object.keys(value).every(k=>Object.hasOwn(expected,k)&&equivalent(value[k],expected[k]));
}
function forbidden(section){
  throw httpError('Deze wijziging vereist een actieve module.',403,'MODULE_WRITE_FORBIDDEN',{section});
}
function locked(section){
  throw httpError('Dit project bevat nog gekoppelde gegevens in een uitgeschakelde module. De gegevens zijn bewaard.',409,'MODULE_DATA_LINKED',{section});
}
const accessStamp=user=>['capaciteit','planbord'].map(id=>Number(hasModule(user,id))).join('');
function hideWork(project){
  if(object(project))delete project.planWork;
  const snapshot=project?.splitReceipt?.sourceBefore?.project;
  if(object(snapshot))delete snapshot.planWork;
}
const hiddenMember=(member,keys)=>keys.has(member?.path?.[0]);

// Return a private copy. Raw reads, ordinary reads and write acknowledgements
// use exactly the same projection, never the unfiltered persisted manifest.
export function moduleStateView(source,user){
  if(!source||!isModularPlan(user?.planKey))return source;
  const state=structuredClone(source),fields=hiddenFields(user);
  const keys=new Set(fields.map(([key])=>key));
  for(const [key] of fields)assign(state,key,undefined);
  if(!hasModule(user,'planbord')){
    for(const project of Object.values(state.projects?.byId||{}))hideWork(project);
    for(const trash of Object.values(state.projectTrash||{})){
      hideWork(trash?.project);
      if(Array.isArray(trash?.members))trash.members=trash.members.filter(m=>!hiddenMember(m,keys));
    }
  }
  state.meta={...state.meta,moduleScope:accessStamp(user)};
  return state;
}

// A Gantt client normalises missing collections to empty arrays/maps. Treat
// these defaults as omitted, reject non-empty changes, then recover the
// authoritative sections before project and department validation. A stamp
// only detects stale editors, and never enables a feature.
export function restoreModuleState(current,incoming,user){
  if(!isModularPlan(user?.planKey)||!object(incoming))return incoming;
  const state=structuredClone(incoming),fields=hiddenFields(user);
  const keys=new Set(fields.map(([key])=>key));
  if(object(state.meta)&&Object.hasOwn(state.meta,'moduleScope')){
    if(state.meta.moduleScope!==accessStamp(user))throw httpError('De actieve modules zijn gewijzigd. Herlaad uw planning.',409,'MODULE_SCOPE_CHANGED');
    delete state.meta.moduleScope;
  }
  for(const [key,empty] of fields){
    const value=positions(state,key),stored=positions(current,key);
    if(value!==undefined&&!equivalent(value,empty)&&!equivalent(value,stored))forbidden(key);
    assign(state,key,stored);
  }
  if(hasModule(user,'planbord'))return state;
  const originals=current.projects?.byId||{},projects=state.projects?.byId||{};
  for(const [id,project] of Object.entries(projects)){
    const old=Object.hasOwn(originals,id)?originals[id]:null;
    if(!object(project))continue;
    if(project.planWork!==undefined&&!equivalent(project.planWork,old?.planWork))forbidden('planWork');
    if(old?.planWork!==undefined)project.planWork=structuredClone(old.planWork);
    const previous=old?.splitReceipt?.sourceBefore?.project?.planWork;
    const snapshot=project.splitReceipt?.sourceBefore?.project;
    if(object(snapshot)&&previous!==undefined){
      if(snapshot.planWork!==undefined&&!equivalent(snapshot.planWork,previous))forbidden('planWork');
      snapshot.planWork=structuredClone(previous);
    }
  }
  for(const [id,trash] of Object.entries(state.projectTrash||{})){
    if(trash?.project?.planWork!==undefined||Array.isArray(trash?.members)&&trash.members.some(m=>hiddenMember(m,keys)))forbidden('projectTrash');
    // ReconcileTrash also keeps the server copy when absent from the request.
    if(Object.hasOwn(current.projectTrash||{},id))state.projectTrash[id]=structuredClone(current.projectTrash[id]);
  }
  // An operation on a hidden linked booking must not silently orphan or
  // discard it. Existing projects without such links remain freely editable.
  for(const [id,project] of Object.entries(originals)){
    if(project?.planWork!==undefined&&!object(projects[id]))locked('planWork');
  }
  for(const [id,trash] of Object.entries(current.projectTrash||{})){
    if(Object.hasOwn(projects,id)&&(trash?.project?.planWork!==undefined||
      Array.isArray(trash?.members)&&trash.members.some(m=>hiddenMember(m,keys))))locked('projectTrash');
  }
  function checkLinks(rows,key){
    if(!Array.isArray(rows))return;
    for(const row of rows){
      const id=row?.projectId??row?.project_id??row?.project;
      if(Object.hasOwn(originals,id)&&!object(projects[id]))locked(key);
    }
  }
  checkLinks(current.planningAssignments,'planningAssignments');
  for(const group of Object.values(current.planbord?.byDeptWeek||{}))checkLinks(group?.rows,'planbord');
  if(keys.has('allocations'))for(const rows of Object.values(current.allocations?.byWeek||{}))checkLinks(rows,'allocations');
  return state;
}
