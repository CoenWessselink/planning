import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

let live;
class FixedDate extends Date {
  constructor(...args){ super(...(args.length?args:['2026-12-01T10:00:00Z'])); }
  static now(){ return Date.parse('2026-12-01T10:00:00Z'); }
}
const context=vm.createContext({window:{CWS:{getState:()=>live,storageStatus:{mode:'api',unsynced:false},getCurrentUser:()=>({role:'admin'}),hasPermission:()=>true,departments:{list:(st=live)=>st.settings.tables.departments.filter(row=>row.active!==false)}}},document:{addEventListener(){}},console,Date:FixedDate,Map,Set,Math,URL,structuredClone});
for(const file of ['capacity-r02-model.js','interactive_planning.js'])vm.runInContext(fs.readFileSync(new URL('../../../js/core/'+file,import.meta.url),'utf8'),context);
const CP=context.window.CWS_InteractivePlanning,M=context.window.CWS_CapacityModel;
const plain=x=>JSON.parse(JSON.stringify(x));
function fixture(){return live={user:{role:'admin'},ui:{},settings:{tables:{departments:[{id:'D',name:'Steel'}],employees:[{id:'R',name:'Robin',dept:'D',active:true,ma:8,di:8,wo:8,do:8,vr:8,za:8,zo:0}]},calendar:{workweek:{1:true,2:true,3:true,4:true,5:true,6:false,7:false},overrides:{}}},resources:{order:['E','T'],byId:{E:{id:'E',name:'Kraan',type:'equipment',active:true},T:{id:'T',name:'Boor',type:'tool',active:true}}},projects:{order:['P'],byId:{P:{id:'P',name:'Hal',status:'Ingepland',needHours:0}},deptHours:[]},gantt:{sourcesByDay:{},hoursByDay:{}},ganttV2:{byProject:{P:{rows:[],sched:{}}}},planningAssignments:[]};}
function assignment(id,extra={}){return {id,projectId:'P',title:id,departmentId:'D',date:'2026-12-01',startTime:'08:00',endTime:'10:00',hours:2,employeeIds:['R'],equipmentIds:[],toolIds:[],status:'gepland',source:'manual',hoursSource:'manual-assignment',...extra};}
function type(st,name){return plain(CP.conflicts(st)).filter(c=>c.type===name);}
function sourceTask(st,id,{date='2026-12-01',start=date,end=date,hours=2,...fields}={}){
  const row={id,name:id,department:'D',hoursMode:'manual',manualHours:hours,status:'Niet gestart',progress:0,...fields};
  st.ganttV2.byProject.P.rows.push(row);st.ganttV2.byProject.P.sched[id]={start,end};
  (st.gantt.sourcesByDay[date]||={D:[]}).D.push({projectId:'P',taskId:id,taskName:id,resourceId:'R',hours});
  (st.gantt.hoursByDay[date]||={}).D=(st.gantt.hoursByDay[date].D||0)+hours;return row;
}

test('canonical holiday and personal calendar govern workability, including an opened Saturday',()=>{
  const st=fixture();st.planningAssignments=[assignment('a')];st.settings.calendar.overrides['2026-12-01']=true;st.settings.tables.employees[0].overrides={'2026-12-01':false};
  assert.match(type(st,'NON_WORKING_DAY')[0].cause,/bedrijfskalender/);
  st.planningAssignments[0].date='2026-12-05';st.settings.calendar.overrides['2026-12-05']=false;
  assert.equal(type(st,'NON_WORKING_DAY').length,0);
  st.settings.tables.employees[0].overrides['2026-12-05']=true;
  assert.match(type(st,'NON_WORKING_DAY')[0].cause,/persoonlijke/);
});

test('working duration uses entered intervals and actual employee hours without invented shifts',()=>{
  const st=fixture();st.settings.tables.employees[0].di=4;st.planningAssignments=[assignment('a',{endTime:'13:00',hours:5})];
  let result=type(st,'OUTSIDE_WORKING_HOURS');assert.equal(result.length,1);assert.equal(result[0].plannedHours,5);assert.equal(result[0].availableHours,4);
  st.planningAssignments=[assignment('a'),assignment('b',{startTime:'09:00',endTime:'11:00'})];
  assert.equal(type(st,'OUTSIDE_WORKING_HOURS').length,0);assert.equal(type(st,'DOUBLE_BOOKED_EMPLOYEE').length,1);
  st.planningAssignments=[assignment('a',{startTime:'',endTime:'',hours:20})];assert.equal(type(st,'OUTSIDE_WORKING_HOURS').length,0);
  st.planningAssignments=[assignment('late',{startTime:'18:00',endTime:'20:00'})];assert.equal(type(st,'OUTSIDE_WORKING_HOURS').length,0);
});

test('a moved occurrence is checked against its real linked Gantt range',()=>{
  const st=fixture();sourceTask(st,'A',{end:'2026-12-03'});
  st.planningAssignments=[assignment('moved',{ganttTaskId:'A',date:'2026-12-04',sourceAssignmentId:'gantt_2026-12-01_D_P_A',sourceDate:'2026-12-01',sourceDepartmentId:'D',sourceProjectId:'P',sourceTaskId:'A',sourceHours:2,hoursSource:'gantt-override'})];
  assert.equal(type(st,'OUTSIDE_GANTT_RANGE').length,1);assert.match(type(st,'OUTSIDE_GANTT_RANGE')[0].cause,/2026-12-01 t\/m 2026-12-03/);
  st.planningAssignments[0].date='2026-12-02';assert.equal(type(st,'OUTSIDE_GANTT_RANGE').length,0);
});

test('dependencies distinguish finish/start conditions, future work and deliberate negative lag',()=>{
  const st=fixture(),a=sourceTask(st,'A',{end:'2026-12-02'}),b=sourceTask(st,'B',{predecessor:'AFS'});
  assert.equal(type(st,'DEPENDENCY_NOT_DONE').length,1);
  a.progress=100;assert.equal(type(st,'DEPENDENCY_NOT_DONE').length,0);
  a.progress=20;b.predecessor='ASS';assert.equal(type(st,'DEPENDENCY_NOT_DONE').length,0);
  a.progress=0;b.predecessor='AFS-1';assert.equal(type(st,'DEPENDENCY_NOT_DONE').length,0);
  b.predecessor='AFF';b.progress=100;assert.equal(type(st,'DEPENDENCY_NOT_DONE').length,1);
  b.predecessor='ASF';a.progress=1;assert.equal(type(st,'DEPENDENCY_NOT_DONE').length,0);
  b.progress=0;a.progress=0;b.predecessor='AFS';st.gantt.sourcesByDay['2026-12-02']={D:[st.gantt.sourcesByDay['2026-12-01'].D.pop()]};
  assert.equal(type(st,'DEPENDENCY_NOT_DONE').length,0);
  b.progress=10;assert.equal(type(st,'DEPENDENCY_NOT_DONE').length,1);
});

test('release and equipment warnings need explicit blocked status or an invalid real reference',()=>{
  const st=fixture();st.planningAssignments=[assignment('a',{status:'wacht op tekening'})];
  assert.equal(type(st,'DRAWING_NOT_RELEASED').length,1);assert.equal(type(st,'MISSING_EQUIPMENT').length,0);assert.equal(type(st,'MISSING_TOOL').length,0);
  st.planningAssignments[0].status='geblokkeerd';st.planningAssignments[0].notes='Materieel ontbreekt; gereedschap niet beschikbaar';
  assert.equal(type(st,'MISSING_EQUIPMENT').length,1);assert.equal(type(st,'MISSING_TOOL').length,1);
  st.planningAssignments[0].status='gepland';st.planningAssignments[0].notes='Tekening ontvangen; geen bijzonderheden';st.planningAssignments[0].equipmentIds=['E'];st.planningAssignments[0].toolIds=['T'];
  assert.equal(type(st,'DRAWING_NOT_RELEASED').length,0);assert.equal(type(st,'MISSING_EQUIPMENT').length,0);assert.equal(type(st,'MISSING_TOOL').length,0);
  st.planningAssignments[0].equipmentIds=['missing'];st.resources.byId.T.active=false;
  assert.equal(type(st,'MISSING_EQUIPMENT').length,1);assert.equal(type(st,'MISSING_TOOL').length,1);
  st.planningAssignments[0].status='wacht op materiaal';assert.equal(type(st,'MATERIAL_NOT_AVAILABLE').length,1);
});

test('unplanned hours follow actual budgets, keep departments canonical and do not double count identical rows',()=>{
  const st=fixture();st.planningAssignments=[assignment('a',{hours:4,endTime:'12:00'})];
  st.projects.order.push('P2');st.projects.byId.P2={id:'P2',name:'Tweede',status:'Ingepland'};
  st.projects.deptHours=[{id:'same',projectId:'P',deptId:'D',hours:10},{id:'same',projectId:'P',deptId:'D',hours:10},{id:'same',projectId:'P2',deptId:'D',hours:7}];
  const result=type(st,'UNSCHEDULED_HOURS');assert.equal(result.length,2);assert.equal(result.find(c=>c.projectId==='P').unplannedHours,6);assert.equal(result.find(c=>c.projectId==='P2').unplannedHours,7);assert.equal(result[0].departmentId,'D');
  st.projects.byId.P2.status='Gereed';assert.equal(type(st,'UNSCHEDULED_HOURS').length,1);
});

test('manual unscheduled tasks are reported while automatic placeholders and milestones are not',()=>{
  const st=fixture();st.ganttV2.byProject.P.rows=[{id:'manual',name:'Nog plannen',department:'D',hoursMode:'manual',manualHours:5},{id:'auto',department:'D',hoursMode:'auto',manualHours:99,hours:99},{id:'milestone',department:'D',milestone:true,hoursMode:'manual',manualHours:10}];
  const result=type(st,'UNSCHEDULED_HOURS');assert.equal(result.length,1);assert.equal(result[0].taskId,'manual');assert.equal(result[0].unplannedHours,5);
});

test('resource references cannot duplicate capacity demand and checking never mutates the planning',()=>{
  const st=fixture();sourceTask(st,'A',{hours:8});st.gantt.sourcesByDay['2026-12-01'].D.push({...st.gantt.sourcesByDay['2026-12-01'].D[0],resourceId:'second-reference'});
  assert.equal(M.sourceRows(st).reduce((n,r)=>n+r.hours,0),8);const before=JSON.stringify(st),first=plain(CP.conflicts(st)),second=plain(CP.conflicts(st));
  assert.equal(first.some(c=>c.type==='OVER_CAPACITY'),false);assert.deepEqual(first,second);assert.equal(JSON.stringify(st),before);
});

test('one conflict calculation reuses department aliases across dates and rereads changed availability',()=>{
  const st=fixture(),days=['2026-12-01','2026-12-02','2026-12-03'];
  st.settings.tables.departments.push({id:'A',name:'Assembly'});
  st.settings.tables.employees.push({id:'R2',name:'Ali',dept:'A',active:true,daily:6});
  st.planningAssignments=days.flatMap(date=>[
    assignment('steel_'+date,{date,departmentId:'D',hours:10}),
    assignment('assembly_'+date,{date,departmentId:'Assembly',employeeIds:['R2'],hours:10})
  ]);
  const expected=days.flatMap(date=>[['D',8],['A',6]].map(([departmentId,availableHours])=>({
    type:'OVER_CAPACITY',projectId:'',task:'Capaciteit',departmentId,date,severity:'Hoog',
    cause:`10u gepland / ${availableHours}u beschikbaar`,suggestion:'Open capaciteit en bekijk welke taken kunnen verschuiven.',
    assignmentId:'',taskId:'',plannedHours:10,availableHours
  })));
  const original=M.departments;let departmentReads=0;
  M.departments=(...args)=>{departmentReads++;return original(...args);};
  try{
    assert.deepEqual(plain(CP.conflicts(st)),expected);
    assert.equal(departmentReads,1,'date/department demand buckets must share the same alias derivation');
    st.capacity={availabilityOverrides:{Steel:{'2026-12-01':{hours:12}}}};
    assert.deepEqual(plain(CP.conflicts(st)),expected.filter(item=>item.date!=='2026-12-01'||item.departmentId!=='D'));
    assert.equal(departmentReads,2,'a fresh calculation must read current department state again');
  }finally{M.departments=original;}
});

test('historical department demand and staffing share one neutral group without losing hours or recreating a department',()=>{
  const st=fixture();
  st.settings.deletedDepartments=[{id:'OLD',name:'Retired',code:'OLD-CODE'}];
  st.settings.tables.employees.push({id:'R2',name:'Former department employee',dept:'OLD',active:true,daily:6},{id:'R3',name:'Unknown department employee',dept:'Unknown',active:true,daily:2},{id:'R4',name:'Unassigned employee',dept:'',active:true,daily:1});
  st.planningAssignments=[assignment('old-id',{departmentId:'OLD',hours:4,employeeIds:['R2']}),assignment('old-name',{departmentId:'Retired',hours:3,employeeIds:['R2']}),assignment('unknown',{departmentId:'Unknown',hours:5,employeeIds:['R3']})];
  st.projects.deptHours=[{id:'old-id',projectId:'P',deptId:'OLD',hours:8},{id:'old-name',projectId:'P',deptId:'Retired',hours:4},{id:'unknown',projectId:'P',deptId:'Unknown',hours:3}];
  const before=JSON.stringify(st),capacity=M.build(st,{mode:'day',anchor:'2026-12-01',status:'Alle'}),result=plain(CP.conflicts(st)),over=result.filter(c=>c.type==='OVER_CAPACITY'),unplanned=result.filter(c=>c.type==='UNSCHEDULED_HOURS');
  assert.equal(over.length,1);assert.equal(over[0].departmentId,M.UNASSIGNED);assert.equal(over[0].plannedHours,12);assert.equal(over[0].availableHours,9);
  assert.equal(over[0].availableHours,capacity.supply.get(M.UNASSIGNED)[0]);assert.equal(over[0].plannedHours,capacity.demand(null,M.UNASSIGNED)[0]);
  assert.equal(unplanned.length,1);assert.equal(unplanned[0].departmentId,M.UNASSIGNED);assert.equal(unplanned[0].unplannedHours,3);
  assert.equal(CP.departmentLabel(over[0].departmentId,st),'Zonder afdeling');assert.deepEqual(plain(CP.reportDepartments(st)),['D']);assert.equal(JSON.stringify(st),before);
  st.capacity={availabilityOverrides:{OLD:{'2026-12-01':{hours:4}}}};
  const changed=type(st,'OVER_CAPACITY');assert.equal(changed.length,1);assert.equal(changed[0].availableHours,7);assert.equal(changed[0].plannedHours,12);
});
