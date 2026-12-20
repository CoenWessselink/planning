// One fictional case supplies the marketing views and the isolated app captures.
// Hours are person-hours; an allocated booking does not increase source demand.
export const EXAMPLE_ASSET_VERSION='?v=20261220-case-r11';
const words={
 nl:{name:'Hal Noord en Hal Zuid',dateLabel:'7 december 2026',projects:['Hal Noord','Hal Zuid'],phase:'Productie',inspection:'Controle',finishing:'Afwerking',tasks:['Samenstellen','Lassen liggers','Maatcontrole','Platen boren','Nabewerken']},
 en:{name:'North Hall and South Hall',dateLabel:'7 December 2026',projects:['North Hall','South Hall'],phase:'Production',inspection:'Inspection',finishing:'Finishing',tasks:['Fit steelwork','Weld beams','Check dimensions','Drill plates','Finish plates']},
 de:{name:'Halle Nord und Halle Süd',dateLabel:'7. Dezember 2026',projects:['Halle Nord','Halle Süd'],phase:'Produktion',inspection:'Prüfung',finishing:'Nachbearbeitung',tasks:['Teile fügen','Träger schweißen','Maßkontrolle','Platten bohren','Nacharbeiten']}
};
const work=[
 {id:'N01',projectId:'P-26041',startTime:'07:00',endTime:'09:00',hours:4,employeeIds:['JAN','PIET'],resourceIds:['LB1','KLEMMEN']},
 {id:'N02',projectId:'P-26041',startTime:'09:00',endTime:'12:00',hours:6,employeeIds:['JAN'],resourceIds:['LB1']},
 {id:'N03',stage:'inspection',projectId:'P-26041',startTime:'13:00',endTime:'15:00',hours:2,employeeIds:['JAN'],resourceIds:[]},
 {id:'Z01',projectId:'P-26042',startTime:'07:30',endTime:'09:30',hours:2,employeeIds:['AHMED'],resourceIds:['BOOR']},
 {id:'Z02',stage:'finishing',projectId:'P-26042',startTime:'13:00',endTime:'15:00',hours:2,employeeIds:['LISA'],resourceIds:['AFWERK']}
];
const people={JAN:'Jan',PIET:'Piet',AHMED:'Ahmed',LISA:'Lisa'};
const duration=(start,end)=>(Number(end.slice(0,2))*60+Number(end.slice(3))-Number(start.slice(0,2))*60-Number(start.slice(3)))/60;
export function exampleProject(language){
 const c=words[language];if(!c)throw Error('Unsupported example language: '+language);
 const tasks=work.map((job,i)=>({...job,employeeIds:[...job.employeeIds],resourceIds:[...job.resourceIds],title:c.tasks[i],people:job.employeeIds.map(id=>people[id]),phase:c[job.stage || 'phase'],assignedHours:duration(job.startTime,job.endTime)*job.employeeIds.length}));
 const required=tasks.reduce((n,t)=>n+t.hours,0),assigned=tasks.reduce((n,t)=>n+t.assignedHours,0);
 return {id:'halls-example',language,date:'2026-12-07',dateLabel:c.dateLabel,name:c.name,phase:c.phase,people:{...people},projects:['P-26041','P-26042'].map((id,i)=>({id,name:c.projects[i],requiredHours:tasks.filter(t=>t.projectId===id).reduce((n,t)=>n+t.hours,0)})),tasks,capacity:{available:32,required,assigned,unassigned:required-assigned}};
}
