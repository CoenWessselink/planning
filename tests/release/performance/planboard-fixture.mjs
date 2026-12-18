import {dayPlanningB0} from '../helpers/dayplanning-fixture.mjs';
/** Fictional, valid daily-hours bookings: 20 × .25h per employee (5h of 8h). */
export function planboardProfileFixture(resources,bookings){
 if(!Number.isInteger(resources)||bookings!==resources*20)throw Error('Use exactly twenty bookings per employee.');
 const state=dayPlanningB0(),prototype=state.resources.byId.JAN;
 const people=Array.from({length:resources},(_,i)=>({...structuredClone(prototype),id:'R'+i,name:'Medewerker '+String(i+1).padStart(3,'0'),email:'profile-'+i+'@example.test',skills:[],absences:[]}));
 state.company={name:'A24 fictieve prestatieproef',logo:null};
 state.settings.tables.employees=people;state.resources={order:people.map(r=>r.id),byId:Object.fromEntries(people.map(r=>[r.id,r]))};
 const projects=Array.from({length:10},(_,i)=>({id:'P'+i,nr:'P'+i,name:'Fictief project '+(i+1),status:'Ingepland',start:'07-12-2026'}));
 state.projects={order:projects.map(p=>p.id),byId:Object.fromEntries(projects.map(p=>[p.id,p])),deptHours:projects.map(p=>({id:'H'+p.id,projectId:p.id,deptId:'PR',hours:bookings*.25/10}))};
 state.planningAssignments=Array.from({length:bookings},(_,i)=>({id:'B'+i,projectId:'P'+i%10,title:'Werk '+(i+1),date:'2026-12-07',departmentId:'PR',employeeIds:['R'+Math.floor(i/20)],startTime:'',endTime:'',bookingMode:'daily-hours',hours:.25,resourceBookings:[],demandMode:'reservation',dayPlanningVersion:1}));
 state.ganttV2={...state.ganttV2,byProject:{}};state.gantt.sourcesByDay={};state.gantt.hoursByDay={};
 state.ui={...state.ui,lastApp:'capaciteit-dagplanning',selectedProjectId:'P0',departmentPlanningDate:'2026-12-07',departmentPlanningDept:'PR',dayPlanningBoard:{date:'2026-12-07',scale:'day',lens:'people',layout:'board',departmentId:'PR',groups:['people'],query:'',timeAxis:'top',panel:''}};
 return state;
}
