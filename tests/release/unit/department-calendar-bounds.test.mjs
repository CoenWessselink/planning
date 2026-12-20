import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const window={addEventListener(){}};
const context=vm.createContext({window,structuredClone,document:{addEventListener(){},querySelector(){return null;}}});
for(const name of ['store','capacity-r02-model','planning-calendar-model','dayplanning_model','capacity_print_tasche_a3_v161_core']){
  vm.runInContext(readFileSync(new URL('../../../js/core/'+name+'.js',import.meta.url),'utf8'),context);
}
const planning=window.CWS_DayPlanningModel,capacity=window.CWS_CapacityModel,printer=window.CWS_CapacityPrintTascheA3;
const date='2028-01-03',options={start:date,end:date,mode:'day',dept:'D',range:'custom',status:'Alle'};
const departmentHours=[{start:'10:00',end:'12:00'}];
function fixture(employee={},intervals=departmentHours){
  return window.CWSPlanningCalendarModel.apply({
    settings:{calendar:{workweek:{1:true}},tables:{
      departments:[{id:'D',name:'Montage'}],
      employees:[{id:'E',name:'Test',dept:'D',ma:8,daily:8,...employee}]
    }},
    projects:{order:['P'],byId:{P:{id:'P',name:'Proef'}},deptHours:[]},planningAssignments:[]
  },{kind:'department',id:'D',config:{intervals}});
}

test('department hours, absences and personal limits agree in Planbord, Capaciteit and printed totals',()=>{
  for(const explicit of [false,true])for(const [startTime,endTime,expected] of [
    ['','',2],['10:00','11:00',1],['10:00','12:00',0],['09:00','13:00',0],
    ['09:00','11:00',1],['11:00','12:00',1],['13:00','15:00',2]
  ]){
    const state=fixture({
      ...(explicit?{workIntervals:[{start:'07:00',end:'16:00'}]}:{}),
      absences:startTime?[{startDate:date,endDate:date,startTime,endTime}]:[]
    });
    const before=JSON.stringify(state),person=planning.resources(state)[0];
    const available=planning.availability(state,person,date);
    assert.equal(available.hours,expected);
    assert.equal(planning.resourceLoad(state,person,[],date,date).free,expected);
    assert.equal(capacity.build(state,options).availableTotal,expected);
    const report=printer.buildPrintModel({...options,selectedDept:'D',state});
    assert.equal(report.periodTotals.availableTotal,expected);
    const row=printer.renderHtml(report,'').match(/<tr[^>]*data-capacity-metric="capacity"[^>]*>[\s\S]*?<\/tr>/)?.[0];
    assert.ok(row?.includes('data-value="'+expected+'"'));
    assert.equal(JSON.stringify(state),before);
  }
});

test('full department window lost to separate leave and break entries never restores a daily balance',()=>{
  const state=fixture({breaks:[{start:'11:00',end:'12:00'}]});
  state.resourceAvailability=[{resourceId:'E',date,startTime:'10:00',endTime:'11:00',available:false}];
  const day=planning.availability(state,'E',date);
  assert.equal(day.hours,0);
  assert.equal(day.intervals.length,0);
  assert.equal(planning.resourceOpenings(state,planning.resources(state)[0],date,[]).free,0);
  assert.equal(capacity.build(state,options).availableTotal,0);
});

test('a cleared employee department does not inherit the previous department calendar',()=>{
  const state=fixture({dept:''});
  state.resources={byId:{E:{type:'employee',department:'D',departmentId:'D',dept:'D'}}};
  assert.equal(planning.resources(state)[0].departmentId,'');
  assert.equal(planning.availability(state,'E',date).hours,8);
  state.settings.tables.employees[0].dept=null;
  assert.equal(planning.availability(state,'E',date).hours,2);
});

test('an allowed department window is a hard limit but never replaces missing shift information',()=>{
  const state=fixture({},[...departmentHours,{start:'13:00',end:'16:00'}]);
  const row={id:'B',projectId:'P',departmentId:'D',employeeIds:['E'],requiredPeople:1,date,hours:1};
  const check=(startTime,endTime,releaseStatus='concept')=>planning.validate(state,[{...row,startTime,endTime,releaseStatus}]);
  const inside=check('10:00','11:00');
  assert.equal(inside.ok,true);
  assert.equal(planning.availability(state,'E',date).known,false);
  assert.ok(inside.warnings.some(w=>w.code==='ROSTER_TIMES_UNKNOWN'));
  assert.ok(check('10:00','11:00','released').errors.some(e=>e.code==='ROSTER_TIMES_UNKNOWN'));
  for(const [start,end] of [['09:30','10:30'],['12:00','13:00'],['11:45','13:15'],['16:00','17:00']]){
    assert.ok(check(start,end).errors.some(e=>e.code==='OUTSIDE_ROSTER'));
  }
  assert.equal(check('11:00','12:00').ok,true);
  assert.equal(check('13:00','14:00').ok,true);
  delete state.settings.planningCalendars;
  assert.equal(check('16:00','17:00').ok,true);
});

test('equipment without a roster retains unknown hours until maintenance closes the entire department window',()=>{
  const state=fixture();
  const machine={id:'M',type:'machine',planningMode:'unique',departmentId:'D',active:true};
  state.resources={order:['M'],byId:{M:machine}};
  const row={id:'B',projectId:'P',departmentId:'D',resourceBookings:[{resourceId:'M',quantity:1}],
    employeeIds:[],requiredPeople:0,date,hours:0,startTime:'13:00',endTime:'14:00'};
  assert.equal(planning.availability(state,'M',date).hours,null);
  assert.ok(planning.validate(state,[row]).errors.some(e=>e.code==='OUTSIDE_ROSTER'));
  machine.maintenance=[{date,startTime:'10:00',endTime:'12:00'}];
  const day=planning.availability(state,'M',date);
  assert.equal(day.hours,0);
  assert.equal(day.reservationIntervals.length,0);
});
