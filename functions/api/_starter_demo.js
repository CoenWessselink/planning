import { DEFAULT_STATE_JSON } from './_shared.js';
import { language } from './_navigation.js';
import { TRIAL_SECTORS,trialSector } from './_trial_sectors.js';

// Small, fictional starting data for a newly created company. These use the
// same persisted shapes as the published sector demos, never real accounts.
// Only the company-creation transaction writes this state; sign-in and new
// memberships must never seed or overwrite an existing workspace.
const labels = {
  nl: { project:'Voorbeeldproject · bedrijfshal',client:'Demo opdrachtgever',departments:['Voorbereiding','Productie','Montage'],tasks:['Werk voorbereiden','Onderdelen produceren','Montage uitvoeren'],employee:'Demo medewerker',machine:'Demo machine',vehicle:'Demo bedrijfsbus',milestone:'Voorbeeld gereed' },
  en: { project:'Example project · workshop',client:'Demo client',departments:['Preparation','Production','Installation'],tasks:['Prepare the work','Produce components','Carry out installation'],employee:'Demo employee',machine:'Demo machine',vehicle:'Demo company van',milestone:'Example complete' },
  de: { project:'Beispielprojekt · Werkhalle',client:'Demo-Auftraggeber',departments:['Vorbereitung','Produktion','Montage'],tasks:['Arbeit vorbereiten','Bauteile herstellen','Montage ausführen'],employee:'Demo-Mitarbeiter',machine:'Demo-Maschine',vehicle:'Demo-Firmenfahrzeug',milestone:'Beispiel abgeschlossen' }
};
const iso = date => date.toISOString().slice(0,10);
function currentMonday(now) {
  const parts=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Amsterdam',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(now).map(p=>[p.type,p.value]));
  const value=new Date(`${parts.year}-${parts.month}-${parts.day}T12:00:00Z`);
  value.setUTCDate(value.getUTCDate()-((value.getUTCDay()+6)%7));
  return value;
}
function workday(start,offset) {
  const value=new Date(start);
  for(let n=0;n<offset;){value.setUTCDate(value.getUTCDate()+1);if(![0,6].includes(value.getUTCDay()))n++;}
  return iso(value);
}
function weekOf(date) {
  const thursday=new Date(date);thursday.setUTCDate(thursday.getUTCDate()+3-((thursday.getUTCDay()+6)%7));
  const year=thursday.getUTCFullYear(),first=new Date(Date.UTC(year,0,4,12));
  return {year,week:1+Math.round(((thursday-first)/86400000-3+((first.getUTCDay()+6)%7))/7)};
}
export function createStarterDemo({locale='nl',sector=null,now=new Date()}={}) {
  const lang=language(locale),industry=TRIAL_SECTORS[trialSector(sector)],text=industry?{...labels[lang],...industry.locales[lang]}:labels[lang],anchor=currentMonday(now),state=JSON.parse(DEFAULT_STATE_JSON);
  const metadata={version:1,language:lang,...(industry?{sector}:{}),createdAt:now.toISOString(),anchor:iso(anchor),fictitious:true};
  const mark={isDemo:true,demoVersion:1},projectId='CWS-DEMO-P1',durations=industry?.durations||[2,3,2],hours=industry?.hours||[16,24,16];
  // Match syncDepartments' canonical master shape. A missing code would become
  // code:'' in the browser and look like a protected Settings edit when a
  // company with only Projecten saves an unrelated project.
  const departments=text.departments.map((name,i)=>({id:`CWS-DEMO-D${i+1}`,name,code:'',active:true,color:['#2563eb','#0f947e','#e58a18','#7c3aed'][i],...mark}));
  const calendar={daily:8,ma:8,di:8,wo:8,do:8,vr:8,za:0,zo:0};
  const employees=departments.map((d,i)=>({id:`CWS-DEMO-E${i+1}`,name:`${text.employee} ${i+1}`,email:'',departmentId:d.id,dept:d.id,type:'employee',active:true,planningMode:'unique',...calendar,...mark}));
  const equipment=[{id:'CWS-DEMO-M1',name:text.machine,type:'machine',dept:departments[Math.min(1,departments.length-1)].id},{id:'CWS-DEMO-V1',name:text.vehicle,type:'vehicle',dept:departments.at(-1).id}].map(r=>({...r,active:true,planningMode:'unique',quantity:1,unit:'stuks',...calendar,...mark}));
  const resources=[...employees,...equipment];
  state.meta.starterDemo=metadata;
  state.ui={...state.ui,week:weekOf(anchor),departmentPlanningDate:iso(anchor),selectedProjectId:projectId};
  state.settings.tables={departments,employees};
  state.settings.calendar={workweek:{1:true,2:true,3:true,4:true,5:true,6:false,0:false},overrides:{}};
  state.departments={order:departments.map(d=>d.id),byId:Object.fromEntries(departments.map(d=>[d.id,d]))};
  state.resources={order:resources.map(r=>r.id),byId:Object.fromEntries(resources.map(r=>[r.id,r]))};
  const taskDepartments=industry?.departmentIndexes||departments.map((_,i)=>i);
  const budgets=Object.fromEntries(departments.map((d,i)=>[d.id,hours.reduce((sum,n,t)=>sum+(taskDepartments[t]===i?n:0),0)]));
  state.projects={order:[projectId],byId:{[projectId]:{id:projectId,nr:'DEMO-001',name:(industry?({nl:'Voorbeeld · ',en:'Example · ',de:'Beispiel · '})[lang]:'')+text.project,client:text.client,status:'Ingepland',start:iso(anchor).split('-').reverse().join('-'),needHours:hours.reduce((sum,n)=>sum+n,0),deptHours:budgets,...mark}},deptHours:departments.map((d,i)=>({id:`${projectId}-${d.id}`,projectId,deptId:d.id,hours:budgets[d.id],...mark}))};
  const rows=[],sched={};let offset=0,previous='';
  text.tasks.forEach((taskName,i)=>{
    const departmentIndex=taskDepartments[i],department=departments[departmentIndex];
    const phase=`CWS-DEMO-F${i+1}`,task=`CWS-DEMO-T${i+1}`;
    rows.push({id:phase,type:'summary',name:department.name,level:0,department:department.id,...mark});
    rows.push({id:task,type:'task',name:taskName,parent:phase,parentId:phase,level:1,indent:1,department:department.id,resourceId:employees[departmentIndex].id,hoursMode:'manual',hoursSource:'manual',manualHours:hours[i],hours:hours[i],duration:durations[i],predecessor:previous?previous+'FS':'',progress:0,...mark});
    sched[task]={start:workday(anchor,offset),end:workday(anchor,offset+durations[i]-1),workdays:durations[i],explicitRange:true};offset+=durations[i];previous=task;
  });
  rows.push({id:'CWS-DEMO-MILESTONE',type:'task',milestone:true,name:text.milestone,level:0,department:departments.at(-1).id,hoursMode:'manual',hoursSource:'manual',manualHours:0,hours:0,duration:0,predecessor:previous+'FS',...mark});
  sched['CWS-DEMO-MILESTONE']={start:workday(anchor,offset),end:workday(anchor,offset),workdays:0,explicitRange:true};
  state.ganttV2.byProject[projectId]={rows,sched,revisions:[]};state.ganttV2.ui.projectId=projectId;
  // No email addresses, invitations, reminders, billing records or external
  // bookings exist in this starter set. Normal access checks remain in force.
  return {state,metadata};
}
