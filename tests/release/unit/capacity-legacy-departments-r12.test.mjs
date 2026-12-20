import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const day='2028-01-03';
const period={start:day,end:day,mode:'day'};
function harness(withBoard=true){
  const window={addEventListener(){}};
  const context=vm.createContext({window,document:{querySelector(){return null;},addEventListener(){}},structuredClone});
  for(const name of ['store','capacity-r02-model',...(withBoard?['planning-calendar-model','dayplanning_model']:[]),'capacity_print_tasche_a3_v161_core']){
    vm.runInContext(fs.readFileSync(new URL('../../../js/core/'+name+'.js',import.meta.url),'utf8'),context);
  }
  return {capacity:window.CWS_CapacityModel,board:window.CWS_DayPlanningModel,print:window.CWS_CapacityPrintTascheA3};
}
function fixture(){
  return {
    settings:{tables:{departments:[{id:'D',name:'Montage',code:'MO'},{id:'H',name:'Oud team'}],employees:[]},
      deletedDepartments:[{id:'H',name:'Oud team'}]},
    resources:{byId:{}},projects:{order:[],byId:{},deptHours:[]},planningAssignments:[]
  };
}

test('P17 historical departmentId, dept and department give the same board, capacity and print hours without bookings',()=>{
  const {capacity,board,print}=harness();
  for(const source of ['table','resources'])for(const field of ['departmentId','dept','department']){
    const state=fixture(),employee={id:'E',name:'Jan',type:'employee',[field]:'H',ma:8,daily:8};
    if(source==='table')state.settings.tables.employees.push(employee);
    else state.resources.byId.E=employee;
    const before=structuredClone(state);
    const available=board.resourceLoad(state,board.resources(state)[0],[],day,day).available;
    assert.equal(available,8);
    for(const mode of ['day','week','month']){
      const model=capacity.build(state,{...period,mode});
      assert.equal(model.availableTotal,available,source+' '+field+' '+mode);
      assert.equal(model.supply.get(capacity.UNASSIGNED)[0],8);
      assert.equal(model.departments.filter(row=>row.unassigned).length,1);
      assert.equal(model.isActiveDepartment('H'),false);
      assert.equal(model.allDepartments.length,1);
    }
    const report=print.buildPrintModel({...period,range:'custom',selectedDept:'',state});
    assert.equal(report.periodTotals.availableTotal,8);
    const html=print.renderHtml(report,'');
    assert.equal(report.selectedDepartments.find(row=>row.id===capacity.UNASSIGNED).periodTotals.availableTotal,8);
    assert.match(html,/data-summary-department="ZONDER AFDELING"/);
    assert.doesNotMatch(html,/Oud team/i);
    assert.deepEqual(state,before);
  }
});

test('one merged employee per ID, active filters, inactive people and historical overrides keep disjoint totals',()=>{
  const {capacity}=harness(),state=fixture();
  const staff=state.settings.tables.employees;
  staff.push({id:'E',departmentId:'H',daily:8},{id:'F',dept:'H',daily:3},{id:'G',department:'MO',daily:4},{id:'I',departmentId:'H',daily:8,active:false});
  state.resources.byId={E:{type:'employee',departmentId:'H',daily:10},J:{type:'machine',departmentId:'H',daily:8}};
  const all=capacity.build(state,period);
  assert.equal(all.availableTotal,15);
  assert.equal(all.supply.get(capacity.UNASSIGNED)[0],11);
  const selected=capacity.build(state,{...period,dept:'D'});
  assert.equal(selected.availableTotal,4);
  assert.equal(selected.supply.has(capacity.UNASSIGNED),false);
  assert.equal(selected.departments.length,1);
  state.capacity={availabilityOverrides:{H:{[day]:{hours:5}}}};
  assert.equal(capacity.build(state,period).availableTotal,9);
  state.capacity.availabilityOverrides.H[day].hours=0;
  assert.equal(capacity.build(state,period).supply.has(capacity.UNASSIGNED),false);
  delete state.capacity;
  state.settings.deletedDepartments=[];
  const restored=capacity.build(state,period);
  assert.equal(restored.supply.has(capacity.UNASSIGNED),false);
  assert.equal(restored.supply.get('H')[0],11);
  assert.equal(restored.availableTotal,15);
});

test('the capacity-only fallback includes historical departmentId once and never invents a named department',()=>{
  const {capacity}=harness(false),state=fixture();
  state.resources.byId.E={id:'E',type:'employee',departmentId:'MISSING',ma:8};
  const model=capacity.build(state,period);
  assert.equal(model.availableTotal,8);
  assert.equal(model.supply.get(capacity.UNASSIGNED)[0],8);
  assert.equal(model.departments.some(row=>row.id==='MISSING'),false);
});

test('P17 the master department wins over stale resource aliases, including an explicit blank',()=>{
  const {capacity,board}=harness();
  for(const [fields,expected] of [
    [{departmentId:'H'},'H'],
    [{department:'H'},'H'],
    [{dept:'H',departmentId:'D'},'H'],
    [{dept:'',departmentId:'D'},''],
    [{dept:null,departmentId:'H'},'H'],
    [{},'D']
  ]){
    const state=fixture();
    state.settings.tables.employees=[{id:'E',daily:8,...fields}];
    state.resources.byId.E={id:'E',type:'employee',dept:'D',departmentId:'D',department:'D',daily:6};
    const before=structuredClone(state),rows=board.resources(state);
    assert.equal(rows.length,1);
    assert.equal(rows[0].departmentId,expected,JSON.stringify(fields));
    const model=capacity.build(state,period);
    assert.equal(model.availableTotal,8);
    assert.equal(model.supply.get('D')[0],expected==='D'?8:0);
    assert.equal(model.supply.get(capacity.UNASSIGNED)?.[0]??0,expected==='D'?0:8);
    assert.deepEqual(state,before);
  }
});

test('P17 null aliases fall through to an active department while an explicit blank stays unassigned',()=>{
  const {capacity,board}=harness(),standalone=harness(false).capacity;
  for(const source of ['table','resources'])for(const [dept,expected] of [[null,'D'],['','']]){
    const state=fixture(),employee={id:'E',type:'employee',dept,departmentId:'D',daily:8};
    if(source==='table')state.settings.tables.employees.push(employee);
    else state.resources.byId.E=employee;
    assert.equal(board.resources(state)[0].departmentId,expected,source);
    for (const api of [capacity,standalone]) {
      const model=api.build(state,period);
      assert.equal(model.availableTotal,8);
      assert.equal(model.supply.get(expected||api.UNASSIGNED)?.[0],8);
    }
  }
});
