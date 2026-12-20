import {dayPlanningB0} from '../../tests/release/helpers/dayplanning-fixture.mjs';
import {exampleProject} from '../../website/example-project.mjs';

// Adapter used only by the isolated localhost product capture. Marketing copy,
// source demand, Gantt rows and assignments all receive the same fictional data.
export function websiteExampleState(language){
 const example=exampleProject(language),state=dayPlanningB0();
 const company={nl:'Voorbeeld Metaal',en:'Example Metal',de:'Beispiel Metall'}[language];
 const client={nl:'Voorbeeldbouw',en:'Example Construction',de:'Beispiel Bau'}[language];
 state.company.name=company;
 state.ui.selectedProjectId=example.projects[0].id;
 state.settings.preferences={...state.settings.preferences,theme:'light'};
 state.settings.tables.departments[0].name=example.phase;
 state.departments.byId.PR.name=example.phase;
 for(const project of example.projects){
  Object.assign(state.projects.byId[project.id],{name:project.name,client,needHours:project.requiredHours});
  state.projects.deptHours.find(row=>row.projectId===project.id&&row.deptId==='PR').hours=project.requiredHours;
 }
 const resourceNames={
  nl:['Lasbank 1','Lasbank 2','Boorlijn','Afwerkplek A','Hijsklemmen','Bedrijfsbus 1','Lasgas'],
  en:['Welding bench 1','Welding bench 2','Drill line','Finishing station A','Lifting clamps','Van 1','Welding gas'],
  de:['Schweißtisch 1','Schweißtisch 2','Bohrlinie','Endbearbeitung A','Hebeklemmen','Firmenwagen 1','Schutzgas']
 }[language];
 for(const [i,id] of ['LB1','LB2','BOOR','AFWERK','KLEMMEN','BUS','GAS'].entries())state.resources.byId[id].name=resourceNames[i];
 const statuses={N01:['Gereed',100],N02:['In uitvoering',35],N03:['Niet gestart',0],Z01:['Geblokkeerd',0],Z02:['Niet gestart',0]};
 for(const job of example.tasks){
  const booking=state.planningAssignments.find(row=>row.id===job.id),model=state.ganttV2.byProject[job.projectId],task=model.rows.find(row=>row.id==='T-'+job.id);
  Object.assign(booking,{title:job.title,date:example.date,startTime:job.startTime,endTime:job.endTime,hours:job.hours,sourceHours:job.hours,employeeIds:[...job.employeeIds]});
  Object.assign(task,{name:job.title,hours:job.hours,manualHours:job.hours,resourceId:job.employeeIds[0],status:statuses[job.id][0],progress:statuses[job.id][1]});
  task.dailyHoursOverrides[example.date]=job.hours;
  const source=state.gantt.sourcesByDay[example.date].PR.find(row=>row.taskId===task.id);
  Object.assign(source,{taskName:job.title,hours:job.hours});
 }
 for(const model of Object.values(state.ganttV2.byProject))for(const row of model.rows){
  row.parent=row.type==='summary'?'':row.parentId||'';
  row.level=row.type==='summary'?0:1;
  if(row.type==='summary')row.name=example.phase;
 }
 state.gantt.hoursByDay[example.date].PR=example.capacity.required;
 return state;
}
