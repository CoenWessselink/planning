// Bounded, identity-aware differences used by history and recovery previews.
// Derived demand and browser navigation are excluded from the human change log.
const OMIT=new Set(['ui','meta','auditLog','gantt','user']);
const FIELD_LABELS={employeeIds:'Medewerkers',resourceIds:'Middelen',ownerIds:'Verantwoordelijken',name:'Naam',start:'Start',end:'Einde',needHours:'Benodigde uren',hours:'Uren',manualHours:'Uren',department:'Afdeling',status:'Status',progress:'Voortgang',note:'Opmerking',notes:'Opmerking',colorKey:'Kleur',barShape:'Balkvorm',predecessor:'Afhankelijkheid','$order':'Volgorde'};
const object=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const own=(x,k)=>x!=null&&Object.hasOwn(x,k);
function display(value,max=1000){
  if(value===undefined)return {value:null,missing:true};
  const raw=typeof value==='string'?value:JSON.stringify(value);
  if(raw?.length>max)return{value:raw.slice(0,max)+'…',truncated:true};
  return{value:value??null};
}
function assignmentIndex(state){
  return new Map((Array.isArray(state?.planningAssignments)?state.planningAssignments:[]).filter(row=>typeof row?.id==='string'&&row.id).map(row=>[row.id,row]));
}
function identity(path,oldRows,newRows){
  let projectId='',taskId='';
  if(path[0]==='projects'&&path[1]==='byId')projectId=path[2]||'';
  if(path[0]==='ganttV2'&&path[1]==='byProject'){
    projectId=path[2]||'';
    if(['rows','sched'].includes(path[3])&&path[4]!=='$order')taskId=path[4]||'';
  }
  if(path[0]==='planningAssignments'&&path[1]&&path[1]!=='$order'){
    const a=oldRows.get(path[1]),b=newRows.get(path[1]),row=b||a;
    // Keep cross-project transfers in the company audit only.
    if(!(a&&b&&a.projectId!==b.projectId)&&typeof row?.projectId==='string'&&row.projectId){
      projectId=row.projectId;
      if(typeof row.ganttTaskId==='string')taskId=row.ganttTaskId;
    }
  }
  return{projectId,taskId};
}
export function stateDifferences(before={},after={}, {limit=100,maxValueLength=1000,maxBytes=11000}={}){
  const oldRows=assignmentIndex(before),newRows=assignmentIndex(after);
  const changes=[];let totalChanges=0,bytes=0;
  function record(path,a,b){
    totalChanges++;
    if(changes.length>=limit)return;
    const old=display(a,maxValueLength),next=display(b,maxValueLength),ids=identity(path,oldRows,newRows);
    const item={path:path.join('.'),field:FIELD_LABELS[path.at(-1)]||path.at(-1)||'Gegevens',...ids,
      oldValue:old.value,newValue:next.value,...(old.missing?{oldMissing:true}:{}),...(next.missing?{newMissing:true}:{}),...(old.truncated||next.truncated?{valueTruncated:true}:{})};
    const size=new TextEncoder().encode(JSON.stringify(item)).byteLength;
    if(bytes+size>maxBytes)return;bytes+=size;changes.push(item);
  }
  function walk(a,b,path){
    if(a===b)return;
    if(path.length===1&&path[0]==='planningAssignments'){
      if(a===undefined&&Array.isArray(b))a=[];
      if(b===undefined&&Array.isArray(a))b=[];
    }
    if(Array.isArray(a)&&Array.isArray(b)){
      const keyed=a.length+b.length>0&&[...a,...b].every(v=>object(v)&&typeof v.id==='string'&&v.id);
      if(keyed&&new Set(a.map(v=>v.id)).size===a.length&&new Set(b.map(v=>v.id)).size===b.length){
        const oldOrder=a.map(v=>v.id),newOrder=b.map(v=>v.id);
        if(JSON.stringify(oldOrder)!==JSON.stringify(newOrder))record([...path,'$order'],oldOrder,newOrder);
        const aa=Object.fromEntries(a.map(v=>[v.id,v])),bb=Object.fromEntries(b.map(v=>[v.id,v]));
        walk(aa,bb,path);return;
      }
      if(JSON.stringify(a)!==JSON.stringify(b))record(path,a,b);return;
    }
    if(object(a)&&object(b)){
      for(const key of [...new Set([...Object.keys(a),...Object.keys(b)])].sort()){
        if(path.length===0&&OMIT.has(key))continue;
        walk(a[key],b[key],[...path,key]);
      }
      return;
    }
    if((object(a)&&b===undefined)||(object(b)&&a===undefined)){
      const source=object(a)?a:b;
      // An added/removed entity gets readable field values, not an opaque blob.
      for(const key of Object.keys(source).sort())walk(own(a,key)?a[key]:undefined,own(b,key)?b[key]:undefined,[...path,key]);
      return;
    }
    if(JSON.stringify(a)!==JSON.stringify(b))record(path,a,b);
  }
  walk(before,after,[]);
  return{changes,totalChanges,changesTruncated:changes.length<totalChanges};
}
export function recoveryMetrics(state={}){
  return{
    projects:(state.projects?.order||Object.keys(state.projects?.byId||{})).length,
    tasks:Object.values(state.ganttV2?.byProject||{}).reduce((sum,m)=>sum+(m.rows||[]).filter(r=>r.type!=='summary').length,0),
    departments:(state.settings?.tables?.departments||state.departments?.order||[]).length,
    plannings:Object.keys(state.ganttV2?.byProject||{}).length,
    resources:(state.resources?.order||Object.keys(state.resources?.byId||{})).length,
    assignments:(state.planningAssignments||[]).length
  };
}
