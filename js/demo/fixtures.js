/* Fictional, current-date sector examples. Only included in the separate demo build. */
(() => {
  const sectors = Object.freeze({
    staalbouwer: {name:"Staalbouwer",company:"Voorbeeld Staalbouw",intro:"Van engineering naar productie en montage, met de bezetting per afdeling in beeld.",departments:["Engineering","Werkvoorbereiding","Productie","Montage"],tasks:["Constructie uitwerken","Materiaal en werkpakketten voorbereiden","Staalconstructie produceren","Constructie monteren"],projects:["Bedrijfshal Noord","Entresolvloer Werkplaats","Trappenhuis Centrum"],milestone:"Montage gereed",prefix:"ST",hours:[48,32,120,56],durations:[3,2,5,3],offsets:[-5,0,3]},
    aannemer: {name:"Aannemer",company:"Voorbeeld Bouwbedrijf",intro:"Stem voorbereiding, uitvoering en onderaannemers af tot aan de oplevering.",departments:["Voorbereiding","Uitvoering","Onderaannemers","Oplevering"],tasks:["Werkvoorbereiding afronden","Ruwbouw uitvoeren","Installaties en afbouw afstemmen","Opleverpunten controleren"],projects:["Nieuwbouw 12 woningen","Renovatie Dorpshuis","Uitbreiding Sportgebouw"],milestone:"Oplevering",prefix:"BO",hours:[56,160,120,40],durations:[5,10,8,3],offsets:[-10,0,5]},
    projectontwikkelaar: {name:"Projectontwikkelaar",company:"Voorbeeld Ontwikkeling",intro:"Volg ontwikkeling, vergunningen en realisatie over meerdere projecten en mijlpalen.",departments:["Ontwikkeling","Vergunningen","Inkoop","Realisatie"],tasks:["Plan en haalbaarheid uitwerken","Vergunningstraject begeleiden","Partners en contracten afstemmen","Voortgang realisatie begeleiden"],projects:["Woonkwartier Parkzicht","Transformatie Havenkade","Gemengd project Stationsplein"],milestone:"Overdracht",prefix:"ON",hours:[80,64,48,120],durations:[10,20,10,30],offsets:[-15,0,10]}
  });
  const day = value => new Date(value.getTime()).toISOString().slice(0,10);
  function monday(now) {
    const parts = new Intl.DateTimeFormat("en-CA",{timeZone:"Europe/Amsterdam",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(now);
    const values=Object.fromEntries(parts.map(part=>[part.type,part.value]));
    const value=new Date(`${values.year}-${values.month}-${values.day}T12:00:00Z`);
    value.setUTCDate(value.getUTCDate()-((value.getUTCDay()+6)%7));return value;
  }
  function workday(start,offset) {
    const date=new Date(start);const direction=offset<0?-1:1;
    for(let i=0;i<Math.abs(offset);){date.setUTCDate(date.getUTCDate()+direction);if(![0,6].includes(date.getUTCDay()))i++;}
    return day(date);
  }
  function weekOf(date) {
    const value=new Date(date);value.setUTCDate(value.getUTCDate()+3-((value.getUTCDay()+6)%7));
    const year=value.getUTCFullYear(),first=new Date(Date.UTC(year,0,4));
    return {year,week:1+Math.round(((value-first)/86400000-3+((first.getUTCDay()+6)%7))/7)};
  }
  function create(sector,now=new Date()) {
    const config=sectors[sector];if(!config)throw new Error("Kies een geldige demo.");
    const anchor=monday(now),anchorISO=day(anchor),week=weekOf(anchor);
    const departments=config.departments.map((name,index)=>({id:`D${index+1}`,name,active:true,color:["#2563eb","#7c3aed","#0f947e","#e58a18"][index]}));
    const employees=departments.flatMap((department,index)=>[0,1].map(n=>({id:`E${index+1}${n+1}`,name:`Demo medewerker ${index*2+n+1}`,email:`medewerker-${index*2+n+1}@example.invalid`,dept:department.id,departmentId:department.id,type:"employee",active:true,daily:8,ma:8,di:8,wo:8,do:8,vr:8,za:0,zo:0})));
    const state={schemaVersion:12,meta:{dirty:false,demoSector:sector,demoFixtureVersion:1,demoAnchor:anchorISO,fictitious:true},user:{name:"Demo bezoeker",email:"demo@example.invalid",role:"admin",dept:""},ui:{role:"Admin",lastApp:"gantt",reportTemplate:"gantt_plan",week,departmentPlanningDate:anchorISO,globalDepartment:""},company:{name:config.company,logo:null},settings:{tables:{departments,employees,company:[{id:"demo-company",name:config.company,email:"voorbeeld@example.invalid",website:"",address:"Fictief voorbeeld"}],users:[]},calendar:{workweek:{1:true,2:true,3:true,4:true,5:true,6:false,0:false},overrides:{}},preferences:{theme:"light",tableDensity:"compact",showGrid:true}},departments:{order:departments.map(d=>d.id),byId:Object.fromEntries(departments.map(d=>[d.id,d]))},resources:{order:employees.map(e=>e.id),byId:Object.fromEntries(employees.map(e=>[e.id,e]))},projects:{order:[],byId:{},deptHours:[]},ganttV2:{byProject:{},ui:{showDeps:true,showCritical:false,zoom:"week",viewMode:"both"}},planningAssignments:[],capacity:{availabilityOverrides:{},updatedAt:null},gantt:{hoursByDay:{},sourcesByDay:{}},transport:{vehicles:[{id:"DEMO-V1",name:"Demo transport",registration:"VOORBEELD"}],drivers:[],locations:[],trips:[]},portalInvites:[],auditLog:[],globalState:{auditLog:[]}};
    config.projects.forEach((name,index)=>{
      const id=`${config.prefix}-DEMO-${index+1}`,offset=config.offsets[index],hours=config.hours.map(h=>h+[0,16,-8][index]),durations=config.durations;
      const budgets=Object.fromEntries(departments.map((d,i)=>[d.id,hours[i]]));
      const project={id,nr:`${config.prefix}-${String(index+1).padStart(3,"0")}`,name,client:`Demo opdrachtgever ${index+1}`,status:"Ingepland",start:workday(anchor,offset).split("-").reverse().join("-"),needHours:hours.reduce((a,b)=>a+b,0),deptHours:budgets};
      state.projects.order.push(id);state.projects.byId[id]=project;
      departments.forEach(d=>state.projects.deptHours.push({id:`${id}-${d.id}`,projectId:id,deptId:d.id,hours:budgets[d.id]}));
      const rows=[],sched={};let cursor=offset,previous="";
      departments.forEach((department,i)=>{
        const phase=`${id}-F${i+1}`,task=`${id}-T${i+1}`;
        rows.push({id:phase,type:"summary",name:department.name,level:0,department:department.id,colorKey:`c${i+1}`});
        rows.push({id:task,type:"task",name:config.tasks[i],parent:phase,level:1,department:department.id,resourceId:employees[i*2+(index%2)].id,hoursMode:"manual",manualHours:hours[i],hours:hours[i],duration:durations[i],predecessor:previous?previous+"FS":"",progress:index===0&&i===0?100:0,colorKey:`c${i+1}`});
        sched[task]={start:workday(anchor,cursor),end:workday(anchor,cursor+durations[i]-1),workdays:durations[i],explicitRange:true};cursor+=durations[i];previous=task;
      });
      const milestone=`${id}-M1`;
      rows.push({id:milestone,type:"task",milestone:true,name:config.milestone,level:0,department:departments[3].id,hoursMode:"manual",manualHours:0,hours:0,duration:0,predecessor:previous+"FS",colorKey:"c1"});
      sched[milestone]={start:workday(anchor,cursor),end:workday(anchor,cursor),workdays:0,explicitRange:true};
      state.ganttV2.byProject[id]={rows,sched,revisions:[]};
    });
    state.ganttV2.ui.projectId=state.projects.order[1];
    state.planningAssignments.push({id:"DEMO-OVERLEG",projectId:state.projects.order[1],title:"Afstemming planning",date:anchorISO,startTime:"09:00",endTime:"11:00",hours:2,departmentId:departments[0].id,employeeIds:[employees[0].id],source:"manual",hoursSource:"manual-assignment",status:"gepland"});
    state.templates={taskSets:[{id:`demo-${sector}`,name:`Voorbeeld ${config.name.toLowerCase()}`,phases:config.departments.map((name,index)=>({name,department:departments[index].id,tasks:[{name:config.tasks[index],duration:config.durations[index]}]}))}]};
    return state;
  }
  window.CWSDemoFixtures=Object.freeze({sectors,create});
})();
