import test from 'node:test';
import assert from 'node:assert/strict';
import '../../../js/core/capacity-r02-model.js';
import '../../../js/core/dayplanning_model.js';
import '../../../js/core/availability-calendar-model.js';
import {sanitizeStateObject,assertDayPlanningChanges} from '../../../functions/api/_validation.js';
import {authorizeDepartmentState} from '../../../functions/api/_department_scope.js';
const C=globalThis.CWS_CapacityModel,D=globalThis.CWS_DayPlanningModel,M=globalThis.CWSAvailabilityCalendarModel,clone=structuredClone;
function fixture(){return {schemaVersion:12,settings:{calendar:{workweek:{1:true,2:true,3:true,4:true,5:true},overrides:{'2026-12-25':true}},tables:{departments:[{id:'D',name:'Productie',code:'PROD',active:true},{id:'OTHER',name:'Montage',active:true}],employees:[{id:'E',name:'Jan',dept:'D',ma:8,di:8,wo:8,do:8,vr:8,za:0,zo:0,workIntervals:[{start:'08:00',end:'16:00'}]}]}},resources:{order:['M'],byId:{M:{id:'M',name:'Zaag',type:'machine',departmentId:'D',planningMode:'unique',daily:8,workIntervals:[{start:'08:00',end:'16:00'}]}}},projects:{order:['P'],byId:{P:{id:'P',name:'Hal',needHours:40}}},planningAssignments:[],ganttV2:{byProject:{}},capacity:{availabilityOverrides:{}}};}
test('calendar draft reads never mutate state and applying employee hours preserves its identity, notes, intervals and bookings',()=>{
  const state=fixture();state.settings.tables.employees[0].notes='Behouden';state.planningAssignments=[{id:'UNCHANGED',projectId:'P',hours:7}];const before=clone(state),original=M.read(state,{resourceId:'E'}),draft=clone(original);draft.hours[2]=4;draft.overrides['2026-12-17']={hours:3,nonWorking:false};
  assert.deepEqual(state,before);M.apply(state,original,draft);assert.deepEqual(state.planningAssignments,before.planningAssignments);assert.deepEqual(state.projects,before.projects);const resource=D.resources(state).find(row=>row.id==='E');assert.equal(resource.id,'E');assert.equal(resource.notes,'Behouden');assert.deepEqual(resource.workIntervals,[{start:'08:00',end:'16:00'}]);assert.equal(D.availability(state,resource,'2026-12-15').hours,4);assert.equal(D.availability(state,resource,'2026-12-17').hours,3);assert.equal(C.available(state,'D','2026-12-17'),3);assert.doesNotThrow(()=>sanitizeStateObject(state));
});
test('department closures use stable aliases and block employees and machines while company closures always win',()=>{
  const state=fixture(),original=M.read(state,{departmentId:'PROD'}),draft=clone(original);draft.workweek[1]=false;draft.overrides['2026-12-15']={nonWorking:true};draft.overrides['2026-12-25']={nonWorking:false,hours:20};M.apply(state,original,draft);
  state.settings.tables.employees[0].calendar={overrides:{'2026-12-14':{nonWorking:false,hours:8}}};
  assert.equal(C.departmentNonWorking(state,'Productie','2026-12-14'),true);for(const day of ['2026-12-14','2026-12-15','2026-12-25']){assert.equal(D.availability(state,'E',day).hours,0);assert.equal(D.availability(state,'M',day).hours,0);assert.equal(C.available(state,'D',day),0);}
  assert.equal(D.availability(state,'E','2026-12-16').hours,8);assert.equal(D.availability(state,'M','2026-12-16').hours,8);assert.equal(state.projects.byId.P.needHours,40);
});
test('department hours remain total person-hours, date choices outrank weekly values and existing explicit corrections stay effective',()=>{
  const state=fixture(),original=M.read(state,{departmentId:'D'}),draft=clone(original);draft.hours[1]=10;draft.overrides['2026-12-15']={hours:12};M.apply(state,original,draft);state.capacity.availabilityOverrides.D={'2026-12-14':{hours:6},'2026-12-15':{hours:4}};
  assert.equal(C.available(state,'D','2026-12-14'),6);assert.equal(C.available(state,'D','2026-12-21'),10);assert.equal(C.available(state,'D','2026-12-15'),12);assert.equal(C.available(state,'D','2026-12-16'),8);assert.equal(D.availability(state,'E','2026-12-21').hours,8);
  state.settings.departmentCalendars.D.workweek[1]=false;assert.equal(C.available(state,'D','2026-12-14'),0);
});
test('stale, invalid and retired calendar targets fail before any partial edits',()=>{
  const state=fixture(),original=M.read(state,{resourceId:'E'}),draft=clone(original);draft.hours[1]=25;const before=clone(state);assert.throws(()=>M.apply(state,original,draft),/CALENDAR_INVALID/);assert.deepEqual(state,before);
  draft.hours[1]=4;state.settings.tables.employees[0].name='Changed by colleague';const changed=clone(state);assert.throws(()=>M.apply(state,original,draft),/CALENDAR_CONFLICT/);assert.deepEqual(state,changed);
  for(const target of [{resourceId:'missing'},{departmentId:'missing'},{departmentId:'__proto__'},{}])assert.throws(()=>M.read(state,target),/CALENDAR_TARGET/);
  const dept=M.read(state,{departmentId:'D'}),invalid=clone(dept);invalid.overrides['2026-02-29']={hours:2};assert.throws(()=>M.apply(state,dept,invalid),/CALENDAR_INVALID/);assert.deepEqual(state,changed);
});
test('department capacity and closures appear in planning conflicts and cannot invalidate a released reservation silently',()=>{
  const state=fixture(),item={id:'B',dayPlanningVersion:1,projectId:'P',title:'Werk',departmentId:'D',date:'2026-12-14',startTime:'08:00',endTime:'12:00',hours:4,requiredPeople:1,employeeIds:['E'],releaseStatus:'released'};state.planningAssignments=[item];assert.equal(D.validate(state,[item]).ok,true);
  const incoming=clone(state);incoming.settings.departmentCalendars={D:{hours:{1:2},workweek:{},overrides:{}}};assert.ok(D.validate(incoming,[item]).errors.some(row=>row.code==='DEPARTMENT_CAPACITY'));assert.throws(()=>assertDayPlanningChanges(state,incoming),error=>error.code==='DAY_PLANNING_CONFLICT');
  incoming.settings.departmentCalendars.D={workweek:{1:false},overrides:{}};assert.ok(D.validate(incoming,[{...item,releaseStatus:'concept'}]).warnings.some(row=>row.code==='DEPARTMENT_CLOSED'));assert.throws(()=>assertDayPlanningChanges(state,incoming),error=>error.code==='DAY_PLANNING_CONFLICT');
});
test('server checks reject malformed department and resource calendar dates, flags and hour bounds',()=>{
  for(const invalid of [{workweek:{8:true}},{hours:{1:-1}},{hours:{1:'8'}},{overrides:{'2026-02-29':{hours:8}}},{overrides:{'2026-12-14':{nonWorking:'yes'}}}]){const state=fixture();state.settings.departmentCalendars={D:invalid};assert.throws(()=>sanitizeStateObject(state),error=>error.code==='DAY_PLANNING_INVALID');}
  const state=fixture();state.settings.tables.employees[0].calendar={overrides:{'2026-12-14':{hours:25}}};assert.throws(()=>sanitizeStateObject(state),error=>error.code==='DAY_PLANNING_INVALID');
});
test('a department planner cannot change global department or employee calendars through a direct state write',()=>{
  for(const mutate of [state=>{state.settings.departmentCalendars={D:{workweek:{1:false}}};},state=>{state.settings.tables.employees[0].calendar={overrides:{'2026-12-14':{hours:0}}};}]){const state=fixture(),incoming=clone(state);mutate(incoming);assert.throws(()=>authorizeDepartmentState(state,incoming,{role:'afdelingsplanner',departmentIds:['D']}),error=>error.code==='DEPARTMENT_SCOPE_FORBIDDEN');}
});
