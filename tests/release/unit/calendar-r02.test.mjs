import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

// Exercise the exact shared store helpers without starting its browser storage.
const source=fs.readFileSync(new URL('../../../js/core/store.js',import.meta.url),'utf8');
const block=source.slice(source.indexOf('  const isoWeekdayUTC ='),source.indexOf('  const computeDeptCapacityForWeek ='));
const context=vm.createContext({Date,Object,Number,String,Array});
vm.runInContext(block+'\nglobalThis.calendar={isNonWorkingDate:getGlobalNonWorkISO,isEmployeeNonWorkingDate:(s,e,d)=>getEmployeeNonWorkISO(e,s,d),workweek:calendarWorkweek};',context);
const C=context.calendar;

test('calendar reads preserve all-seven-day production patterns and never mutate missing or legacy models',()=>{
  const all={settings:{calendar:{workweek:{1:true,2:true,3:true,4:true,5:true,6:true,7:true},overrides:{'2026-12-25':true}}}};
  const before=JSON.stringify(all);assert.equal(C.isNonWorkingDate(all,'2026-12-12'),false);assert.equal(C.isNonWorkingDate(all,'2026-12-13'),false);assert.equal(C.isNonWorkingDate(all,'2026-12-25'),true);assert.equal(JSON.stringify(all),before);
  const empty={};assert.equal(C.isNonWorkingDate(empty,'2026-12-13'),true);assert.equal(C.isNonWorkingDate(empty,'2026-12-14'),false);assert.deepEqual(empty,{});
  const legacy={settings:{nonWorking:{weekPattern:{sat:true,sun:false}}}};const saved=JSON.stringify(legacy);assert.equal(C.isNonWorkingDate(legacy,'2026-12-12'),false);assert.equal(C.isNonWorkingDate(legacy,'2026-12-13'),true);assert.equal(JSON.stringify(legacy),saved);
});

test('canonical and legacy date overrides precede explicit working/nonworking table rows and weekday defaults',()=>{
  const day='2026-12-13',st={settings:{calendar:{workweek:{7:false},overrides:{[day]:false}},nonWorking:{overrides:{[day]:false}},tables:{calendar:[{date:day,isWorking:false}]}}};
  assert.equal(C.isNonWorkingDate(st,day),false);delete st.settings.calendar.overrides[day];assert.equal(C.isNonWorkingDate(st,day),true);
  st.settings.nonWorking.overrides[day]=true;assert.equal(C.isNonWorkingDate(st,day),false);delete st.settings.nonWorking.overrides[day];assert.equal(C.isNonWorkingDate(st,day),true);
  st.settings.tables.calendar[0].isWorking=true;assert.equal(C.isNonWorkingDate(st,day),false);st.settings.tables.calendar=[];assert.equal(C.isNonWorkingDate(st,day),true);
  st.settings.calendar.workweek[7]=true;assert.equal(C.isNonWorkingDate(st,day),false);
});

test('employee overrides and legacy work patterns respect company closures without inventing employees',()=>{
  const day='2026-12-12',e={id:'E',workweek:{6:true},overrides:{}},st={settings:{calendar:{workweek:{6:true},overrides:{}},employeeWork:{E:{weekPattern:{sat:false},overrides:{}}}}};
  assert.equal(C.isEmployeeNonWorkingDate(st,e,day),false);delete e.workweek[6];assert.equal(C.isEmployeeNonWorkingDate(st,e,day),true);
  st.settings.employeeWork.E.overrides[day]=true;assert.equal(C.isEmployeeNonWorkingDate(st,e,day),false);e.overrides[day]=true;assert.equal(C.isEmployeeNonWorkingDate(st,e,day),true);
  e.overrides[day]=false;st.settings.calendar.overrides[day]=true;assert.equal(C.isEmployeeNonWorkingDate(st,e,day),true);
});

test('invalid dates are never schedulable, while leap days and year boundaries use real weekdays',()=>{
  for(const day of ['2026-02-29','2026-13-01','2026-12-32','bad',''])assert.equal(C.isNonWorkingDate({},day),true);
  assert.equal(C.isNonWorkingDate({},'2028-02-29'),false);assert.equal(C.isNonWorkingDate({},'2027-01-02'),true);assert.equal(C.isNonWorkingDate({},'2027-01-04'),false);
});

test('capacity delegates to the same calendar and fallback table rows can open a weekend',()=>{
  const calls=[],scope=vm.createContext({window:{CWS:{calendar:{isNonWorkingDate:(s,d)=>{calls.push(d);return false;},isEmployeeNonWorkingDate:()=>false}}},Date,Map,Set,Math,Object,Array,Number,String,structuredClone});
  const model=fs.readFileSync(new URL('../../../js/core/capacity-r02-model.js',import.meta.url),'utf8');vm.runInContext(model,scope);
  assert.equal(scope.window.CWS_CapacityModel.globalNonWorking({},'2026-12-13'),false);assert.deepEqual(calls,['2026-12-13']);
  scope.window.CWS.calendar=null;assert.equal(scope.window.CWS_CapacityModel.globalNonWorking({settings:{tables:{calendar:[{date:'2026-12-13',isWorking:true}]}}},'2026-12-13'),false);
});
