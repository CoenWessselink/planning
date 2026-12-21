import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const source = ['dayplanning_model','my-work-r16'].map(name =>
  readFileSync('js/core/'+name+'.js','utf8')).join('\n');
const email = 'planner@example.test';
const mon = '2026-12-14', tue = '2026-12-15', fri = '2026-12-18';
function setup() {
  const identity = {companyId:'A',email}, user = {email,accessScope:'company'};
  const modules = new Set(['gantt','capaciteit-dagplanning']);
  const denied = new Set();
  const window = {
    CWSCompany:{get:()=>identity,moduleAllowed:id=>modules.has(id)},
    CWS:{getCurrentUser:()=>user,storageStatus:{companyId:'A'},
      hasPermission:(key,{projectId})=>key==='view_planning' && !denied.has(projectId),
      calendar:{isNonWorkingDate:(st,d)=>window.CWS_DayPlanningModel.globalNonWorking(st,d)}}
  };
  vm.runInNewContext(source,{window});
  const st = {
    settings:{tables:{employees:[{id:'p',email:'  PLANNER@example.test '},{id:'old',email,active:false}],
      equipment:[{id:'truck',email}]}},
    projects:{order:['A','B'],byId:{A:{nr:'01',name:'North'}, B:{nr:'02',name:'South'}}},
    ganttV2:{byProject:{
      A:{rows:[{id:'x',name:'Weld',resourceId:'p',progress:20}],sched:{x:{start:mon,end:fri}}},
      B:{rows:[{id:'x',name:'Check',employeeIds:['p'],progress:100}],sched:{x:{start:tue,end:tue}}}
    }},
    planningAssignments:[]
  };
  const collect = options => structuredClone(window.CWSMyWorkR16.collect(st,options));
  return {st,identity,user,modules,denied,storage:window.CWS.storageStatus,collect};
}

test('My work collects the same task ID in separate projects without exposing unassigned rows or changing the state',()=>{
  const {st,collect} = setup();
  st.ganttV2.byProject.A.rows.push({id:'s',type:'summary',resourceId:'p'},{id:'t',resourceId:'truck'},
    {id:'z',resourceId:'old'},{id:'p',resourceId:'q'},{id:'m',name:'Owned by me',notes:'private'});
  st.projects.byId.A.planWork={byId:{'T:A:m':{ownerIds:['p']}}};
  const before=structuredClone(st);
  const {linked,items}=collect();
  assert.equal(linked,true);
  assert.deepEqual(items.map(i=>[i.projectId,i.title,i.progress,i.done]),[
    ['A','Weld',20,false],['B','Check',100,true],['A','Owned by me',0,false]]);
  assert.equal(JSON.stringify(items).includes('private'),false);
  assert.deepEqual(collect({projectId:'A',from:tue,to:tue}).items.map(i=>i.taskId),['x']);
  assert.deepEqual(st,before);
});

test('Linked plan board dates are exact and scoped to the assignee and project, including separate shifts',()=>{
  const {st,collect}=setup();
  st.ganttV2.byProject.A.rows[0].resourceId='other';
  const common={projectId:'A',employeeIds:['p'],workItemId:'T:A:x',date:mon,startTime:'07:00',endTime:'09:00'};
  st.planningAssignments=[
    {...common,id:'1'}, {...common,id:'2'}, {...common,id:'3',startTime:'11:00',endTime:'14:30'},
    {...common,id:'4',date:tue,status:'geannuleerd'}, {...common,id:'5',date:tue,employeeIds:['q']},
    {...common,id:'6',date:fri,workItemId:'',ganttTaskId:'x'}, {...common,id:'7',date:tue,deletedAt:tue},
    {...common,id:'8',projectId:'B',date:tue,workItemId:'T:B:x'}
  ];
  assert.deepEqual(collect().items.map(i=>[i.projectId,i.start,i.startTime]),[
    ['A',mon,'07:00'],['A',mon,'11:00'],['B',tue,'07:00'],['A',fri,'07:00']]);
  assert.deepEqual(collect({projectId:'A',from:tue,to:tue}).items,[]);
  assert.deepEqual(collect({projectId:'B'}).items.map(i=>i.source),['gantt']);
});

test('Personal work respects project grants, company, employee identity, disabled accounts, support and guest restrictions',()=>{
  const {st,collect,identity,denied,storage,modules}=setup();
  denied.add('A');
  assert.deepEqual(collect().items.map(i=>i.projectId),['B']);
  st.projectTrash={B:{deletedAt:mon}};
  assert.deepEqual(collect().items,[]);
  denied.clear();
  modules.delete('gantt');
  assert.deepEqual(collect().items,[]);
  modules.add('gantt');
  for(const [object,patch] of [['identity',{supportSession:{id:'s'}}],['identity',{companyId:'B'}],['identity',{email:'test@example.test'}],
    ['user',{supportReadOnly:true}],['user',{accessScope:'projects'}],['user',{active:false}],
    ['storage',{projectAccessChanged:true}],['storage',{accessMissing:true}]]){
    const fixture=setup();
    Object.assign(fixture[object],patch);
    assert.deepEqual(fixture.collect(),{linked:false,items:[]});
  }
  st.settings.tables.employees[0].email='other@example.test';
  assert.deepEqual(collect(),{linked:false,items:[]});
  assert.equal(identity.companyId,storage.companyId);
});

test('Loose, detached and dated work uses real shifts and no duplicate floating work',()=>{
  const {st,collect}=setup();
  st.projects.byId.A.planWork={byId:{
    day:{loose:true,ownerIds:['p'],title:'Booking'},
    loose:{loose:true,ownerIds:['p'],title:'Prepare',workStatus:'Gereed'}
  }};
  const one={id:'a',projectId:'A',workItemId:'day',date:tue,resourceBookings:[{resourceId:'p'}],startTime:'22:00',endTime:'24:00'};
  st.planningAssignments=[one,{...one},{...one,id:'b',workItemId:'T:A:removed',title:'Detached',date:fri}];
  const board=collect().items.filter(i=>i.source==='planbord');
  assert.deepEqual(board.map(i=>[i.title,i.start,i.assignmentId,i.done]),[
    ['Booking',tue,'a',false],['Detached',fri,'b',false],['Prepare','','',true]]);
  assert.equal(board[0].endTime,'24:00');
  assert.deepEqual(collect({from:tue,to:fri}).items.filter(i=>!i.taskId).map(i=>i.assignmentId),['a','b']);
});

test('Weekend gaps exclude multi-day rows while explicit weekend bookings remain visible',()=>{
  const {st,collect}=setup();
  const sat='2026-12-19',sun='2026-12-20';
  st.ganttV2.byProject.A.sched.x.end='2026-12-21';
  assert.deepEqual(collect({from:sat,to:sun}).items,[]);
  st.planningAssignments=[{id:'1',projectId:'A',employeeIds:['p'],workItemId:'T:A:x',date:sat,startTime:'07:00',endTime:'09:00'}];
  assert.deepEqual(collect({from:sat,to:sun}).items.map(i=>i.assignmentId),['1']);
  assert.deepEqual(collect({from:tue,to:mon}).items,[]);
  assert.deepEqual(collect({from:'2026-02-31'}).items,[]);
  st.ganttV2.byProject.B._previewOnly=true;
  st.planningAssignments=[];
  assert.deepEqual(collect().items.map(i=>i.title),['Weld']);
  st.ganttV2.byProject.A._revision=true;
  assert.deepEqual(collect().items,[]);
});
