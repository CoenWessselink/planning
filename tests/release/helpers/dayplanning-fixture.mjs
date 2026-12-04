import {DEFAULT_STATE_JSON} from '../../../functions/api/_shared.js';

// External acceptance oracle: the five work packages and the staffing totals
// come from the approved R01 design PDF (pages 5–7, 14 and 17), not model output.
export const DAYPLANNING_DATE='2026-12-07';
export const DAYPLANNING_B0=Object.freeze({required:15,planned:12,unassigned:3,roster:32,freeRoster:20,machineHours:7,workspaceHours:2,workPackages:5});
const workIntervals=[{start:'07:00',end:'12:00'},{start:'12:30',end:'15:30'}];
const calendar={daily:8,ma:8,di:8,wo:8,do:8,vr:8,za:0,zo:0,workIntervals};
const dayRange=(from,to)=>{const dates=[];for(let date=from;date<=to;date=new Date(Date.parse(date+'T12:00:00Z')+86400000).toISOString().slice(0,10))dates.push(date);return dates;};

export function dayPlanningB0(){
  const state=JSON.parse(DEFAULT_STATE_JSON);
  state.company={name:'CWS dagplanning B0 — fictieve gegevens',logo:null};
  state.ui={...state.ui,lastApp:'capaciteit-dagplanning',selectedProjectId:'P-26041',departmentPlanningDate:DAYPLANNING_DATE,departmentPlanningTab:'dag',departmentPlanningDept:'PR',dayPlanningBoard:{date:DAYPLANNING_DATE,scale:'detail',lens:'work',departmentId:'PR',query:'',groups:['project','phase','activity']}};
  const depts=[{id:'PR',name:'Productie',color:'#176be8',active:true},{id:'ENG',name:'Werkvoorbereiding',color:'#a77822',active:true}];
  state.settings.tables.departments=depts;state.departments={order:depts.map(d=>d.id),byId:Object.fromEntries(depts.map(d=>[d.id,d]))};
  state.settings.calendar={workweek:{1:true,2:true,3:true,4:true,5:true,6:false,7:false},overrides:{}};
  state.settings.preferences={weekStart:1};
  const people=[
    {id:'JAN',name:'Jan',email:'jan-dayplanning@example.test',skills:['Lassen','Samenstellen','Maatcontrole']},
    {id:'PIET',name:'Piet',email:'piet-dayplanning@example.test',skills:['Lassen','Samenstellen']},
    {id:'AHMED',name:'Ahmed',skills:['Boren']},
    {id:'LISA',name:'Lisa',skills:['Nabewerken']},
    {id:'MARK',name:'Mark',skills:['Lassen'],absences:[{date:DAYPLANNING_DATE,startTime:'07:00',endTime:'15:30',label:'Verlof'}]},
  ].map(p=>({...calendar,type:'employee',planningMode:'unique',active:true,dept:'PR',...p}));
  const means=[
    {id:'LB1',name:'Lasbank 1',type:'machine',planningMode:'unique',quantity:1,unit:'stuks'},
    {id:'LB2',name:'Lasbank 2',type:'machine',planningMode:'unique',quantity:1,unit:'stuks',maintenance:[{date:DAYPLANNING_DATE,startTime:'10:00',endTime:'12:00',label:'Onderhoud'}]},
    {id:'BOOR',name:'Boorlijn',type:'machine',planningMode:'unique',quantity:1,unit:'stuks'},
    {id:'AFWERK',name:'Afwerkplek A',type:'workspace',planningMode:'unique',quantity:1,unit:'werkplek'},
    {id:'KLEMMEN',name:'Hijsklemmen',type:'tool',planningMode:'pool',quantity:6,unit:'stuks'},
    {id:'BUS',name:'Bedrijfsbus 1',type:'vehicle',planningMode:'unique',quantity:1,unit:'stuks'},
    {id:'GAS',name:'Lasgas',type:'consumable',planningMode:'consumable',quantity:10,unit:'liter'},
  ].map(r=>({...calendar,dept:'PR',active:true,...r}));
  state.settings.tables.employees=people;
  const resources=[...people,...means];state.resources={order:resources.map(r=>r.id),byId:Object.fromEntries(resources.map(r=>[r.id,r]))};
  state.projects={order:['P-26041','P-26042'],byId:{'P-26041':{id:'P-26041',nr:'P-26041',name:'Hal Noord',client:'Demo opdrachtgever Noord',status:'Ingepland',start:'23-11-2026'},'P-26042':{id:'P-26042',nr:'P-26042',name:'Hal Zuid',client:'Demo opdrachtgever Zuid',status:'Ingepland',start:'30-11-2026'}},deptHours:[{id:'PH-N',projectId:'P-26041',deptId:'PR',hours:12},{id:'PH-Z',projectId:'P-26042',deptId:'PR',hours:4}]};
  const tasks=[
    {id:'N01',projectId:'P-26041',title:'Samenstellen',startTime:'07:00',endTime:'09:00',hours:4,requiredPeople:2,employeeIds:['JAN','PIET'],resourceBookings:[{resourceId:'LB1',quantity:1},{resourceId:'KLEMMEN',quantity:4}],windowEnd:'2026-12-10',requiredSkills:['Samenstellen']},
    {id:'N02',projectId:'P-26041',title:'Lassen liggers',startTime:'09:00',endTime:'12:00',hours:6,requiredPeople:2,employeeIds:['JAN'],resourceBookings:[{resourceId:'LB1',quantity:1}],windowEnd:'2026-12-17',requiredSkills:['Lassen']},
    {id:'N03',projectId:'P-26041',title:'Maatcontrole',startTime:'13:00',endTime:'14:00',hours:1,requiredPeople:1,employeeIds:['JAN'],resourceBookings:[],windowEnd:'2026-12-18'},
    {id:'Z01',projectId:'P-26042',title:'Platen boren B1',startTime:'07:30',endTime:'09:30',hours:2,requiredPeople:1,employeeIds:['AHMED'],resourceBookings:[{resourceId:'BOOR',quantity:1}],windowEnd:'2026-12-11',requirements:[{id:'B1',type:'material',label:'Partij B1',status:'ready',quantity:20,unit:'stuks'}]},
    {id:'Z02',projectId:'P-26042',title:'Nabewerken B2',startTime:'13:00',endTime:'15:00',hours:2,requiredPeople:1,employeeIds:['LISA'],resourceBookings:[{resourceId:'AFWERK',quantity:1}],windowEnd:'2027-01-07',requirements:[{id:'B2',type:'material',label:'Partij B2',status:'pending',quantity:20,unit:'stuks'},{id:'HZ04',type:'document',label:'Tekening HZ-04 revisie B',status:'ready'}]},
  ];
  state.planningAssignments=tasks.map(({windowEnd,...task})=>({...task,date:DAYPLANNING_DATE,departmentId:'PR',ganttTaskId:'T-'+task.id,dayPlanningVersion:1,requirements:task.requirements||[],actualHours:null,remainingHours:null,releaseStatus:'concept',locked:false,source:'manual',hoursSource:'gantt-override',sourceAssignmentId:`gantt_${DAYPLANNING_DATE}_PR_${task.projectId}_T-${task.id}`,sourceDate:DAYPLANNING_DATE,sourceDepartmentId:'PR',sourceProjectId:task.projectId,sourceTaskId:'T-'+task.id,sourceHours:task.hours}));
  state.ganttV2={...state.ganttV2,byProject:Object.fromEntries(state.projects.order.map(projectId=>{
    const projectTasks=tasks.filter(t=>t.projectId===projectId),phase={id:'F-'+projectId,name:'Productie',type:'summary',department:'PR'};
    return [projectId,{rows:[phase,...projectTasks.map(task=>({id:'T-'+task.id,parentId:phase.id,indent:1,type:'task',name:task.title,department:'PR',hours:task.hours,manualHours:task.hours,hoursMode:'manual',dailyHoursOverrides:Object.fromEntries(dayRange(DAYPLANNING_DATE,task.windowEnd).map(date=>[date,date===DAYPLANNING_DATE?task.hours:0]))}))],sched:Object.fromEntries(projectTasks.map(task=>['T-'+task.id,{start:DAYPLANNING_DATE,end:task.windowEnd,explicitRange:true}])),revisions:[]}];
  }))};
  state.gantt.sourcesByDay={[DAYPLANNING_DATE]:{PR:tasks.map(task=>({projectId:task.projectId,taskId:'T-'+task.id,taskName:task.title,hours:task.hours}))}};
  state.gantt.hoursByDay={[DAYPLANNING_DATE]:{PR:15}};
  return state;
}
