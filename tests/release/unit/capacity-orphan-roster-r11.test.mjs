import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const read=name=>fs.readFileSync(new URL('../../../js/core/'+name+'.js',import.meta.url),'utf8');
const window={addEventListener(){}},context=vm.createContext({window,document:{addEventListener(){}},structuredClone});
for(const name of ['store','planning-calendar-model','dayplanning_model','capacity-r02-model'])vm.runInContext(read(name),context);
const M=window.CWS_CapacityModel,D=window.CWS_DayPlanningModel,date='2026-12-07',options={start:date,end:date,mode:'day'};
function fixture(){
  return {
    settings:{tables:{departments:[{id:'PR',name:'Productie',code:'PROD'},{id:'OFF',name:'Inactief',active:false}],employees:[]},
      deletedDepartments:[{id:'OLD',name:'Verwijderd',code:'DEL'}]},
    resources:{byId:{}},projects:{order:[],byId:{}}
  };
}

test('P17 historical departmentId, dept and department retain the same eight hours in both catalogues and every scale',()=>{
  for(const key of ['departmentId','dept','department'])for(const source of ['table','resource','both']){
    const st=fixture(),employee={id:'E',type:'employee',[key]:'OLD',daily:8};
    if(source!=='resource')st.settings.tables.employees.push(employee);
    if(source!=='table')st.resources.byId.E={...employee};
    const before=structuredClone(st);
    assert.equal(D.metrics(st,[],date).rosterHours,8);
    for(const mode of ['day','week','month','year']){
      const model=M.build(st,{...options,mode});
      assert.equal(model.availableTotal,8,key+' '+source+' '+mode);
      assert.equal(model.supply.get(M.UNASSIGNED)[0],8);
      assert.equal(model.departments.filter(row=>row.unassigned).length,1);
      assert.deepEqual(Array.from(model.allDepartments,row=>row.id),['PR']);
      assert.equal(model.isActiveDepartment('OLD'),false);
      assert.equal(model.isActiveDepartment(M.UNASSIGNED),false);
    }
    assert.deepEqual(st,before);
  }
});

test('P17 active aliases select only their roster and historical aliases and inactive departments share one neutral group',()=>{
  const st=fixture();
  st.settings.tables.employees=['PR','Productie','PROD','OLD','Verwijderd','DEL','OFF'].map((departmentId,i)=>({id:'E'+i,departmentId,daily:1}));
  st.resources.byId.E3={id:'E3',departmentId:'PR',daily:12};
  st.resources.byId.H={type:'machine',departmentId:'OLD',daily:8};
  st.resources.byId.I={type:'employee',active:false,departmentId:'OLD',daily:8};
  const all=M.build(st,options);
  assert.equal(all.availableTotal,D.metrics(st,[],date).rosterHours);
  assert.equal(all.availableTotal,7);
  assert.equal(all.supply.get('PR')[0],3);
  assert.equal(all.supply.get(M.UNASSIGNED)[0],4);
  for(const dept of ['PR','Productie','PROD']){
    const selected=M.build(st,{...options,dept});
    assert.equal(selected.availableTotal,3);
    assert.equal(selected.supply.has(M.UNASSIGNED),false);
  }
  for(const dept of ['OLD','Verwijderd','DEL','OFF',M.UNASSIGNED])assert.equal(all.isActiveDepartment(dept),false);
  // Use the actual UI gate to verify that grouping historical references
  // together does not grant department planners any extra access.
  const source=read('capacity_r02'),CWS={hasPermission:()=>true,getCurrentUser:()=>({role:'afdelingsplanner',departmentIds:['OLD']})};
  const parent={},gate=source.match(/const viewing=[^;]+;/)[0];
  const guard=vm.runInNewContext(gate+'\n'+source.slice(source.indexOf('  function canEdit(dept){'),source.indexOf('  function canEditDemand(source){'))+';canEdit',{CWS,model:all,parent});
  for(const dept of ['OLD','OFF',M.UNASSIGNED,'PR'])assert.equal(guard(dept),false);
  CWS.getCurrentUser=()=>({role:'afdelingsplanner',departmentIds:['PROD']});
  assert.equal(guard('PR'),true);
  assert.equal(guard(M.UNASSIGNED),false);
  parent.CWSMobileView={state:()=>({viewer:true})};
  assert.equal(guard('PR'),false);
});

test('P17 closed days and zero hours do not recreate departments and a historical override replaces the roster once',()=>{
  const st=fixture();
  st.resources.byId.E={type:'employee',departmentId:'OLD',daily:8};
  st.settings.planningCalendars={departments:{OLD:{rules:[{mode:'closed',start:date,end:date}]}}};
  assert.equal(D.metrics(st,[],date).rosterHours,0);
  assert.equal(M.build(st,options).supply.has(M.UNASSIGNED),false);
  delete st.settings.planningCalendars;
  st.capacity={availabilityOverrides:{OLD:{[date]:{hours:3}}}};
  assert.equal(M.build(st,options).availableTotal,3);
  st.settings.calendar={overrides:{[date]:true}};
  assert.equal(M.build(st,options).supply.has(M.UNASSIGNED),false);
  st.settings.calendar.overrides[date]=false;
  st.capacity.availabilityOverrides.OLD[date].hours=0;
  assert.equal(M.build(st,options).supply.has(M.UNASSIGNED),false);
});

test('P17 standalone capacity counts a case variant of an active id once, also with a historical employee',()=>{
  const shell={addEventListener(){}},ctx=vm.createContext({window:shell,document:{addEventListener(){}},structuredClone});
  for(const name of ['store','capacity-r02-model'])vm.runInContext(read(name),ctx);
  const st=fixture();
  st.settings.tables.employees=[{id:'one',departmentId:'pr',daily:8},{id:'two',departmentId:'OLD',daily:5}];
  const model=shell.CWS_CapacityModel.build(st,options);
  assert.equal(model.supply.get('PR')[0],8);
  assert.equal(model.supply.get(M.UNASSIGNED)[0],5);
  assert.equal(model.availableTotal,13);
});
