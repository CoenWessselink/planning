/* Server-only policy for the narrowly scoped department planner role.
   Grants come from app_user_departments, never from incoming user/settings state. */
import { httpError, assertDayPlanningShape, assertDayPlanningChanges } from './_validation.js';

const clone=value=>value===undefined?undefined:JSON.parse(JSON.stringify(value));
const equal=(a,b)=>{
  if(a===b)return true;
  if(!a||!b||typeof a!=='object'||typeof b!=='object'||Array.isArray(a)!==Array.isArray(b))return false;
  const keys=Object.keys(a);return keys.length===Object.keys(b).length&&keys.every(k=>Object.hasOwn(b,k)&&equal(a[k],b[k]));
};
const norm=value=>String(value || '').trim().toLowerCase();
const deny=(message='Deze wijziging valt buiten uw toegewezen afdeling.')=>{throw httpError(message,403,'DEPARTMENT_SCOPE_FORBIDDEN');};
const time=value=>{if(!/^\d{2}:\d{2}$/.test(String(value||'')))return null;const [h,m]=value.split(':').map(Number);return h<24&&m<60?h*60+m:h===24&&m===0?1440:null;};
const validDate=value=>/^\d{4}-\d{2}-\d{2}$/.test(String(value||''))&&Number.isFinite(Date.parse(`${value}T00:00:00Z`))&&new Date(`${value}T00:00:00Z`).toISOString().slice(0,10)===value;
export function departmentIndex(state){
  const rows=Array.isArray(state.settings?.tables?.departments)?state.settings.tables.departments:Object.entries(state.departments?.byId||{}).map(([id,row])=>({id,...row}));
  const ids=new Set(), aliases=new Map();
  for(const row of rows){
    if(row?.active===false)continue;
    const id=String(row.id || row.name || '').trim();if(!id)continue;ids.add(id);
    for(const value of [id,row.name,row.code])if(value)aliases.set(norm(value),id);
  }
  return {ids,canonical:value=>aliases.get(norm(value)) || ''};
}
function keyedRows(value,label){
  if(value===undefined)return new Map();
  if(!Array.isArray(value))deny(`Ongeldige ${label}.`);
  const rows=new Map();
  for(const row of value){const id=String(row?.id || '');if(!id||rows.has(id))deny(`Ontbrekende of dubbele identiteit in ${label}.`);rows.set(id,row);}
  return rows;
}
function changeRows(before,after,validate,label){
  const a=keyedRows(before,label), b=keyedRows(after,label);
  for(const [id,row] of a){if(!b.has(id))validate(row,null);else if(!equal(row,b.get(id)))validate(row,b.get(id));}
  for(const [id,row] of b)if(!a.has(id))validate(null,row);
}
export function authorizeDepartmentState(current,incoming,user){
  if(norm(user?.role)!=='afdelingsplanner')return incoming;
  const index=departmentIndex(current), scope=new Set((user.departmentIds||[]).filter(id=>index.ids.has(String(id))).map(String));
  if(!scope.size)deny('Uw account heeft geen actieve afdeling toegewezen. Vraag de beheerder om toegang.');
  const permitted=dept=>scope.has(index.canonical(dept));
  const resources=new Map();
  for(const [id,row] of Object.entries(current.resources?.byId||{}))resources.set(String(id),{id,...row});
  for(const table of ['employees','equipment','tools'])for(const row of current.settings?.tables?.[table]||[]){const id=String(row?.id||row?.email||row?.name||'');if(id&&table==='employees')resources.set(id,{...resources.get(id),...row,id,type:'employee',departmentId:row.dept??row.departmentId??row.department});else if(id&&!resources.has(id))resources.set(id,row);}
  const resourceAllowed=id=>{const row=resources.get(String(id));return row&&row.active!==false&&permitted(row.type==='employee'&&Object.hasOwn(row,'dept')?row.dept:row.departmentId || row.dept || row.department);};
  const checkResources=row=>{
    for(const field of ['employeeIds','teamIds','equipmentIds','toolIds','vehicleIds','workspaceIds']){
      if(row[field]!==undefined&&!Array.isArray(row[field]))deny('Ongeldige resourcekoppeling.');
      for(const id of row[field]||[])if(!resourceAllowed(id))deny('Een gekoppelde resource behoort niet tot uw afdeling.');
    }
    if(row.resourceBookings!==undefined&&!Array.isArray(row.resourceBookings))deny('Ongeldige middelreservering.');
    for(const booking of row.resourceBookings||[])if(!resourceAllowed(booking?.resourceId))deny('Een gekoppeld middel behoort niet tot uw afdeling.');
  };
  const checkAssignment=row=>{
    if(!row)return;
    if(!permitted(row.departmentId))deny();
    if(!Object.hasOwn(current.projects?.byId||{},row.projectId))deny('Kies een bestaand project.');
    if(!validDate(row.date)||!Number.isFinite(Number(row.hours))||Number(row.hours)<0)deny('Ongeldige planningsdatum of uren.');
    if(row.startTime && time(row.startTime)===null)deny('Ongeldige begintijd.');
    if(row.endTime && (time(row.endTime)===null || !row.startTime || time(row.endTime)<=time(row.startTime)))deny('Ongeldige eindtijd.');
    assertDayPlanningShape(row);
    checkResources(row);
  };
  const checkOrigin=(row,old)=>{
    if(!row)return;
    if(row.sourceAssignmentId){
      if(!permitted(row.sourceDepartmentId))deny('De oorspronkelijke taak hoort bij een andere afdeling.');
      if(row.sourceProjectId!==row.projectId || !validDate(row.sourceDate) || !Number.isFinite(Number(row.sourceHours)) || Number(row.sourceHours)!==Number(row.hours))deny('De bronkoppeling of bronuren van de taak zijn gewijzigd.');
      if(old?.sourceAssignmentId){
        for(const key of ['sourceAssignmentId','sourceDate','sourceDepartmentId','sourceTaskId','sourceProjectId','sourceHours','hoursSource'])if(!equal(row[key],old[key]))deny('De oorspronkelijke bronkoppeling mag niet worden gewijzigd.');
      }else{
        let match=false;
        for(const [dept,list] of Object.entries(current.gantt?.sourcesByDay?.[row.sourceDate]||{})){
          if(index.canonical(dept)!==index.canonical(row.sourceDepartmentId))continue;
          (Array.isArray(list)?list:[]).forEach((src,i)=>{
            const id=`gantt_${row.sourceDate}_${dept}_${src.projectId||'project'}_${src.taskId||i}`;
            if(id===row.sourceAssignmentId && src.projectId===row.sourceProjectId && String(src.taskId||src.rowId||'')===String(row.sourceTaskId||'') && Number(src.hours||0)===Number(row.sourceHours))match=true;
          });
        }
        if(!match)deny('Deze bronverplaatsing kan niet aan de bestaande planning worden gekoppeld.');
      }
      if(row.hoursSource!=='gantt-override')deny('Ongeldige bronsoort voor een verplaatste taak.');
    }else if(old?.sourceAssignmentId)deny('De oorspronkelijke bronkoppeling mag niet worden verwijderd.');
    else if(row.hoursSource && row.hoursSource!=='manual-assignment')deny('Ongeldige urenbron voor handmatige planning.');
  };
  changeRows(current.planningAssignments,incoming.planningAssignments,(before,after)=>{
    checkAssignment(before);checkAssignment(after);checkOrigin(before,before);checkOrigin(after,before);
    if(after && before && (after.projectId!==before.projectId || after.ganttTaskId!==before.ganttTaskId))deny('Verplaatsen mag de project- of taakidentiteit niet wijzigen.');
  },'planningregels');
  const replacements=new Set();
  for(const row of incoming.planningAssignments||[]){if(!row.sourceAssignmentId)continue;if(replacements.has(row.sourceAssignmentId))deny('Een bronregel mag maar eenmaal worden vervangen.');replacements.add(row.sourceAssignmentId);}

  const beforeWeeks=current.allocations?.byWeek||{}, afterWeeks=incoming.allocations?.byWeek||{};
  for(const week of new Set([...Object.keys(beforeWeeks),...Object.keys(afterWeeks)])){
    if(equal(beforeWeeks[week],afterWeeks[week]))continue;
    if(!/^\d{4}-W\d{2}(?:@[AB])?$/.test(week))deny('Ongeldige planningsweek.');
    changeRows(beforeWeeks[week],afterWeeks[week],(before,after)=>{
      for(const row of [before,after])if(row){
        if(!resourceAllowed(row.resId))deny('Deze toewijzing hoort bij een andere afdeling.');
        if(!Object.hasOwn(current.projects?.byId||{},row.projectId)||!Number.isFinite(Number(row.hours))||Number(row.hours)<0)deny('Ongeldige toewijzing.');
        if(row.departmentId && !permitted(row.departmentId))deny();
        if(row.dept && !permitted(row.dept))deny();
      }
    },'toewijzingen');
  }
  const beforeOverrides=current.capacity?.availabilityOverrides||{}, afterOverrides=incoming.capacity?.availabilityOverrides||{};
  for(const dept of new Set([...Object.keys(beforeOverrides),...Object.keys(afterOverrides)])){
    if(equal(beforeOverrides[dept],afterOverrides[dept]))continue;
    if(!permitted(dept))deny('U mag alleen de capaciteit van uw eigen afdeling aanpassen.');
    const values=afterOverrides[dept]||{};
    if(typeof values!=='object'||Array.isArray(values))deny('Ongeldige capaciteitscorrectie.');
    for(const [date,value] of Object.entries(values)){
      if(!validDate(date)||!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).some(key=>!['hours','note','updatedAt'].includes(key))||typeof value.hours!=='number'||!Number.isFinite(value.hours)||value.hours<0||typeof value.note!=='string'||value.note.length>10000||typeof value.updatedAt!=='string'||!Number.isFinite(Date.parse(value.updatedAt)))deny('Ongeldige datum of uren voor capaciteit.');
    }
  }
  // Every other business field is immutable for this role. Browser/session metadata
  // is kept server-side as it was, avoiding authority in client-supplied ui/user.
  const strip=state=>{
    const out=clone(state);for(const key of ['ui','user','meta','auditLog','tenantState'])delete out[key];
    delete out.planningAssignments;
    if(out.allocations){delete out.allocations.byWeek;if(!Object.keys(out.allocations).length)delete out.allocations;}
    if(out.capacity){delete out.capacity.availabilityOverrides;delete out.capacity.updatedAt;if(!Object.keys(out.capacity).length)delete out.capacity;}
    if(out.globalState){delete out.globalState.auditLog;if(!Object.keys(out.globalState).length)delete out.globalState;}
    return out;
  };
  if(!equal(strip(current),strip(incoming)))deny('U mag alleen de planning en capaciteit van uw toegewezen afdeling wijzigen. Projecten, Gantt, rollen en instellingen blijven voor deze rol alleen leesbaar.');
  const safe=clone(incoming);
  for(const key of ['ui','user','meta','auditLog','tenantState']){if(Object.hasOwn(current,key))safe[key]=clone(current[key]);else delete safe[key];}
  if(safe.globalState){if(current.globalState?.auditLog)safe.globalState.auditLog=clone(current.globalState.auditLog);else delete safe.globalState.auditLog;}
  assertDayPlanningChanges(current,safe);
  return safe;
}
