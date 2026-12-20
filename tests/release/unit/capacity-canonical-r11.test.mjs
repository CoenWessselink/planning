import test from 'node:test';
import assert from 'node:assert/strict';
import '../../../js/core/planning-calendar-model.js';
import '../../../js/core/dayplanning_model.js';
import '../../../js/core/capacity-r02-model.js';

const M=globalThis.CWS_CapacityModel,D=globalThis.CWS_DayPlanningModel;
const range={start:'2028-02-28',end:'2028-03-03'};
const fixture=()=>({
  settings:{
    tables:{
      departments:[{id:'PR',name:'Productie'},{id:'MO',name:'Montage'}],
      employees:['Werk','MO','OLD'].map((dept,i)=>({id:'E'+i,dept,daily:8}))
    },
    calendar:{overrides:{'2028-03-02':true}},
    planningCalendars:{
      departments:{MO:{rules:[{start:'2028-02-29',end:'2028-02-29',mode:'closed'}]}},
      resources:{E1:{rules:[{start:'2028-03-01',end:'2028-03-01',mode:'hours',hours:3.5}]}}
    }
  },
  capacity:{availabilityOverrides:{PR:{'2028-02-28':{hours:0},'2028-03-02':{hours:100}}}},
  resourceAvailability:[{resourceId:'E2',date:'2028-03-03',status:'absent'}]
});

function install(t){
  const previous=globalThis.CWS,availability=D.availability;
  t.after(()=>{D.availability=availability;if(previous===undefined)delete globalThis.CWS;else globalThis.CWS=previous;});
  const counter={calls:0};
  globalThis.CWS={departments:{displayId:value=>{
    counter.calls++;
    return value==='Werk'?'PR':['PR','MO'].includes(value)?value:'';
  }}};
  return counter;
}

test('monthly supply matches daily values across leap day, closures, absences and unassigned staff',t=>{
  install(t);
  const state=fixture(),before=structuredClone(state);
  const daily=M.build(state,{...range,mode:'day'}),monthly=M.build(state,{...range,mode:'month'});
  assert.deepEqual(daily.totalSupply,[16,16,19.5,0,16]);
  assert.deepEqual(monthly.totalSupply,[32,35.5]);
  assert.equal(monthly.availableTotal,daily.availableTotal);
  for(const id of ['PR','MO',M.UNASSIGNED]){
    const days=daily.supply.get(id);
    assert.deepEqual(monthly.supply.get(id),[daily.sum(days.slice(0,2)),daily.sum(days.slice(2))]);
  }
  assert.deepEqual(state,before);
});

test('each matrix resolves repeated references once for supply and reads the current hooks',t=>{
  const counter=install(t),state=fixture();
  const options={mode:'month',anchor:'2028-01-01',months:12,dept:'PR'};
  const first=M.build(state,options);
  const lookups=counter.calls;
  counter.calls=0;
  const rows=D.resources(state),reference=first.days.map(day=>M.available(state,'PR',day,first.canonical,rows));
  assert.equal(first.availableTotal,first.sum(reference));
  // Compare deterministic resolver work, independent of CPU speed and CI load.
  assert.ok(lookups*50<counter.calls,`matrix ${lookups}, daily reference ${counter.calls}`);
  globalThis.CWS.departments.displayId=value=>value==='Werk'?'MO':['MO','PR'].includes(value)?value:'';
  assert.equal(M.build(state,options).availableTotal,0);
  const day={mode:'day',dept:'MO',start:'2028-03-03',end:'2028-03-03'};
  assert.equal(M.build(state,day).availableTotal,16);
  D.availability=()=>({hours:2});
  assert.equal(M.build(state,day).availableTotal,4);
  globalThis.CWS.calendar={isNonWorkingDate:()=>true};
  assert.equal(M.build(state,day).availableTotal,0);
});
