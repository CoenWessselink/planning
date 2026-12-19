import {dayPlanningB0, DAYPLANNING_DATE} from './dayplanning-fixture.mjs';

// One project, four distinct departments, consecutive Gantt activities and
// explicit handoffs. The inspection is a manual confirmation in this fixture.
export function handoffPlanning(){
 const state=dayPlanningB0(),projectId='P-26041',date=DAYPLANNING_DATE;
 const departments=[['ENG','Werkvoorbereiding','Tekening afgeven','07:00','08:00','document','Tekening A'],
  ['PR','Productie','Ligger lassen','08:00','09:00','certificate','Lasbevoegdheid'],
  ['CON','Conservering','Coating aanbrengen','09:00','10:00','material','Coating'],
  ['MON','Montage','Ligger monteren','10:00','11:00','weld-inspection','Lascontrole']];
 const rows=departments.map(([id,name])=>({id,name,active:true}));
 state.settings.tables.departments=rows;
 state.departments={order:rows.map(d=>d.id),byId:Object.fromEntries(rows.map(d=>[d.id,d]))};
 state.ui.dayPlanningBoard.departmentId='';
 state.ui.departmentPlanningDept='';
 const project=state.ganttV2.byProject[projectId];
 project.rows=[];project.sched={};
 state.gantt.sourcesByDay={[date]:{}};state.gantt.hoursByDay={[date]:{}};
 state.planningAssignments=departments.map(([id,name,title,startTime,endTime,type,label],index)=>{
  const task='T-'+id,phase='F-'+id;
  project.rows.push({id:phase,name,type:'summary',department:id},
    {id:task,name:title,parentId:phase,indent:1,type:'task',department:id,hours:1,manualHours:1,hoursMode:'manual',dailyHoursOverrides:{[date]:1}});
  project.sched[task]={start:date,end:date,explicitRange:true};
  state.gantt.sourcesByDay[date][id]=[{taskId:task,taskName:title,hours:1,projectId}];
  state.gantt.hoursByDay[date][id]=1;
  const requirement={id:'R-'+id,type,label,critical:true,status:'pending'};
  if(type==='weld-inspection')requirement.url='https://app.weldinspectpro.com/projecten/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/lassen/bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb/inspectie';
  return {id,departmentId:id,projectId,title,date,startTime,endTime,status:'gepland',hours:1,requiredPeople:1,
   dayPlanningVersion:1,employeeIds:['JAN'],
   resourceBookings:id==='PR'?[{resourceId:'LB1',quantity:1}]:id==='CON'?[{resourceId:'AFWERK',quantity:1}]:id==='MON'?[{resourceId:'BOOR',quantity:1}]:[],
   requirements:[requirement],releaseStatus:'concept',
   ganttTaskId:task,source:'manual',hoursSource:'gantt-override',sourceAssignmentId:'gantt_'+date+'_'+id+'_'+projectId+'_'+task,
   sourceDate:date,sourceDepartmentId:id,sourceProjectId:projectId,sourceTaskId:task,sourceHours:1,
   details:{dependencyIds:index?[departments[index-1][0]]:[],workflow:{notifyReady:true,notifyShortage:true,nextDepartmentId:departments[index+1]?.[0]||''}}};
 });
 return state;
}
