import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const files=['store','capacity-r02-model','planning-calendar-model','dayplanning_model'].map(name=>new vm.Script(fs.readFileSync(new URL('../../../js/core/'+name+'.js',import.meta.url),'utf8')));
function frame(){
  const window={addEventListener(){}},context=vm.createContext({window,document:{addEventListener(){}},structuredClone});
  for(const file of files)file.runInContext(context);
  return window;
}
const from='2028-01-01', to='2028-12-31', round=n=>Math.round(n*1e6)/1e6;
const split=[{start:'07:00',end:'11:00'},{start:'11:30',end:'16:00'}];
function state(extra={}) {
  return {settings:{calendar:{workweek:{6:true,7:true}},tables:{}},resources:{byId:{R:{type:'employee',dept:'D',daily:8,...extra}}}};
}
// This oracle performs a real availability calculation for every date. It
// does not use any of the new range, weekday, or exception helpers.
function check(win,st,{skipWeekend=false,start=from,end=to}={}){
  const M=win.CWS_DayPlanningModel,context=M.calculationContext(st),resource=context.resources[0];
  let total=0,known=true;
  for(let ms=Date.parse(start);ms<=Date.parse(end);ms+=86400000){
    const date=new Date(ms);
    if(skipWeekend && [0,6].includes(date.getUTCDay()))continue;
    const {hours}=M.availability(st,resource,date.toISOString().slice(0,10));
    if(hours===null)known=false;
    else total+=hours*(resource.planningMode==='pool'?resource.quantity:1);
  }
  for(let i=0;i<2;i++){
    const result=M.resourceLoad(st,resource,[],start,end,{skipWeekend,context});
    assert.equal(result.available,known?round(total):null);
    assert.equal(result.free,result.available);
  }
  return context.supply.size;
}
test('real store and capacity calendars reuse only ordinary weekdays across leap year and DST',()=>{
  const win=frame(),st=state({workIntervals:split,ma:6,za:1});
  assert.equal(check(win,st),7);
  assert.equal(check(win,st,{skipWeekend:true}),5);
  assert.equal(check(win,st,{start:'2027-12-24',end:'2028-01-29'}),7);
  assert.equal(check(win,st,{end:'2028-01-13'}),13);
  assert.equal(check(win,state({daily:null,di:4})),7);
  assert.equal(check(win,state({type:'tool',planningMode:'pool',quantity:1.123456,daily:1.234567})),7);
});
test('all eight kinds of date exceptions retain their own availability, even in the first week',()=>{
  const st=state({workIntervals:split,overrides:{'2028-01-03':true},calendar:{overrides:{'2028-01-04':{hours:2}},byDate:{'2028-01-05':[{start:'07:00',end:'10:00'}]}}});
  st.settings.calendar.overrides={'2028-02-29':true};
  st.settings.nonWorking={overrides:{'2028-03-26':false}};
  st.settings.employeeWork={R:{overrides:{'2028-10-29':false}}};
  st.settings.tables.calendar=[{date:'2028-12-25',isWorking:false}];
  st.resourceAvailability=[{resourceId:'R',date:'2028-05-01',hours:1}];
  assert.equal(check(frame(),st),15);
});
test('weekly limits on resource and department retain actual interval intersections',()=>{
  const st=state({workIntervals:split,workdays:'ma di wo do vr za'});
  st.settings.planningCalendars={resources:{R:{weekly:{4:false},intervals:[{start:'09:00',end:'14:30'}]}},departments:{D:{weekly:{2:false},intervals:[{start:'08:00',end:'12:00'}]}}};
  assert.equal(check(frame(),st),7);
});
test('maintenance, leave, absences and period rules always evaluate the full range',()=>{
  const win=frame(),period={start:'2028-01-13',end:'2028-01-18',mode:'closed'};
  for(const change of [
    st=>st.resources.byId.R.maintenance=[{from:period.start,to:period.end}],
    st=>st.resources.byId.R.absences=[{startDate:period.start,endDate:period.end}],
    st=>st.resourceAvailability=[{resourceId:'R',date:period.start,endDate:period.end,available:false}],
    st=>st.settings.planningCalendars={resources:{R:{rules:[period]}}},
    st=>st.settings.planningCalendars={departments:{D:{rules:[period]}}}
  ]){
    const st=state();change(st);assert.equal(check(win,st,{end:'2028-01-31'}),31);
  }
});
test('custom, copied or replaced providers cannot reuse a native pattern or warm render',()=>{
  for(const change of [
    w=>w.CWS.calendar.isNonWorkingDate=(s,d)=>d==='2028-01-17',
    w=>w.CWS_CapacityModel.employeeNonWorking=(s,e,d)=>d==='2028-01-20',
    w=>w.CWSPlanningCalendarModel={...w.CWSPlanningCalendarModel,restrict:(s,r,d,v)=>d==='2028-01-13'?{...v,hours:0}:v},
    w=>w.CWS_CapacityModel={globalNonWorking:(s,d)=>d==='2028-01-19'}
  ]){
    const win=frame(),M=win.CWS_DayPlanningModel,st=state(),before=M.renderContext(st,{});
    change(win);
    assert.notEqual(M.renderContext(st,{},before),before);
    assert.equal(check(win,st,{end:'2028-01-31'}),31);
  }
});
test('a provider borrowed wholly or partly from a different frame follows its actual store',()=>{
  for(const key of [null,'employeeNonWorking','globalNonWorking']){
    const win=frame(),other=frame(),M=win.CWS_DayPlanningModel,st=state();
    if(key)win.CWS_CapacityModel[key]=other.CWS_CapacityModel[key];
    else win.CWS_CapacityModel={...other.CWS_CapacityModel};
    const before=M.renderContext(st,{});
    other.CWS.calendar.isNonWorkingDate=(s,d)=>d==='2028-01-19';
    assert.notEqual(M.renderContext(st,{},before),before);
    assert.equal(check(win,st,{end:'2028-01-31'}),31);
  }
});
