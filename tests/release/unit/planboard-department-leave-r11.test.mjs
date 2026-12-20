import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const date='2026-12-07'; // Monday
const window={location:{origin:'https://planning.example.test'},addEventListener(){}};
const context=vm.createContext({window,document:{addEventListener(){},querySelector(){return null;}},structuredClone,URL});
for (const name of ['store','capacity-r02-model','planning-calendar-model','dayplanning_model','capacity_print_tasche_a3_v161_core']){
  vm.runInContext(readFileSync(new URL('../../../js/core/'+name+'.js',import.meta.url),'utf8'),context,{filename:name+'.js'});
}
const {CWS_DayPlanningModel:board,CWS_CapacityModel:capacity,CWS_CapacityPrintTascheA3:printer}=window;
const options={mode:'day',start:date,end:date,dept:'PR',status:'Ingepland'};

function fixture(personal,startTime,endTime){
  const employee={id:'E',type:'employee',name:'Planner',dept:'PR',active:true,daily:8};
  if(personal)employee.workIntervals=[{start:'08:00',end:'16:00'}];
  if(startTime)employee.absences=[{date,startTime,endTime,label:'Verlof'}];
  return {
    settings:{calendar:{overrides:{}},tables:{departments:[{id:'PR',name:'Productie'}],employees:[employee]},
      planningCalendars:{departments:{PR:{intervals:[{start:'10:00',end:'12:00'}]}}}},
    resources:{byId:{E:employee},order:['E']},planningAssignments:[],
    projects:{byId:{P:{id:'P',name:'Hal',status:'Ingepland'}},order:['P']},
    gantt:{sourcesByDay:{},hoursByDay:{}},ganttV2:{byProject:{}},capacity:{availabilityOverrides:{}}
  };
}

for(const personal of [false,true]){
  const mode=personal?'personal 08:00–16:00':'daily hours only';
  // Expected hours are the length of [10:00,12:00) minus its intersection
  // with the absence. Touching a shift boundary never consumes that shift.
  for(const [start,end,hours] of [
    [null,null,2],['10:00','12:00',0],['09:00','13:00',0],['10:00','11:00',1],
    ['11:00','13:00',1],['09:00','10:00',2],['12:00','13:00',2],['00:00','10:00',2],['00:00','11:00',1]
  ])test('department interval and leave, '+mode+', '+(start?start+'–'+end:'no leave'),()=>{
    const state=fixture(personal,start,end),resource=board.resources(state).find(row=>row.id==='E');
    const report=printer.buildPrintModel({...options,state,range:'custom',selectedDept:'PR'});
    const values={
      availability:board.availability(state,resource,date).hours,
      resource:board.resourceLoad(state,resource,[],date,date).available,
      board:board.metrics(state,[],date,{departmentId:'PR'}).rosterHours,
      capacity:capacity.build(state,options).availableTotal,
      print:report.periodTotals.availableTotal
    };
    assert.deepEqual(values,{availability:hours,resource:hours,board:hours,capacity:hours,print:hours});
  });

  test('department interval constrains a draft booking, '+mode,()=>{
    const state=fixture(personal);
    const check=(startTime,endTime)=>board.validate(state,[{
      id:'A',date,projectId:'P',departmentId:'PR',employeeIds:['E'],requiredPeople:1,
      hours:1,startTime,endTime,releaseStatus:'concept'
    }]);
    assert.equal(check('10:00','11:00').ok,true,'booking within the department shift is allowed');
    const outside=check('13:00','14:00');
    assert.equal(outside.ok,false);
    assert.ok(outside.errors.some(error=>error.code==='OUTSIDE_ROSTER'));
  });
}

test('a fully covered department shift also excludes a daily-hours booking',()=>{
  const state=fixture(false,'10:00','12:00');
  const result=board.validate(state,[{
    id:'A',date,projectId:'P',departmentId:'PR',employeeIds:['E'],requiredPeople:1,
    hours:1,bookingMode:'daily-hours',releaseStatus:'concept'
  }]);
  assert.equal(result.ok,false);
  assert.ok(result.errors.some(row=>row.code==='RESOURCE_UNAVAILABLE'));
});

test('a department shift alone does not establish personal clock times or hours',()=>{
  const state=fixture(false);
  delete state.resources.byId.E.daily;
  const supply=board.availability(state,'E',date);
  assert.equal(supply.known,false);
  assert.equal(supply.hours,null);
  assert.equal(supply.hoursKnown,false);
  const result=board.validate(state,[{
    id:'A',date,projectId:'P',departmentId:'PR',employeeIds:['E'],requiredPeople:1,
    hours:1,startTime:'10:00',endTime:'11:00',releaseStatus:'concept'
  }]);
  assert.equal(result.ok,true);
  assert.ok(result.warnings.some(row=>row.code==='ROSTER_TIMES_UNKNOWN'));
});
