import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const copy=value=>JSON.parse(JSON.stringify(value));
const add=(day,count)=>new Date(Date.parse(day+'T00:00:00Z')+count*86400000).toISOString().slice(0,10);
const sequence=(start,end)=>Array.from({length:Math.round((Date.parse(end)-Date.parse(start))/86400000)+1},(_,i)=>add(start,i));
function fixture(){
  const amounts={'2028-02-27':10,'2028-02-28':1.11,'2028-02-29':2.22,'2028-03-01':3.33,'2028-03-02':4.44,'2028-03-03':20};
  return {
    settings:{tables:{departments:[{id:'PR',name:'Productie'},{id:'MO',name:'Montage'}],employees:[{id:'E',dept:'PR',active:true,ma:8,di:8,wo:8,do:8,vr:8,za:0,zo:0}],calendar:[]},calendar:{workweek:{1:true,2:true,3:true,4:true,5:true,6:false,7:false},overrides:{'2028-02-29':true}}},
    projects:{order:['P','DONE'],byId:{P:{id:'P',name:'Periodecontrole',status:'Ingepland'},DONE:{id:'DONE',name:'Gereed werk',status:'Gereed'}},deptHours:[{id:'B',projectId:'P',deptId:'PR',hours:50},{id:'B2',projectId:'P',deptId:'MO',hours:30},{id:'BD',projectId:'DONE',deptId:'PR',hours:90}]},
    gantt:{sourcesByDay:Object.fromEntries(Object.entries(amounts).map(([date,hours])=>[date,{PR:[{projectId:'P',taskId:'T',hours},...(date==='2028-02-29'?[{projectId:'DONE',taskId:'D',hours:90}]:[])],MO:[{projectId:'P',taskId:'M',hours:3}]}])),hoursByDay:{}},
    ganttV2:{byProject:{}},planningAssignments:[],resources:{order:[],byId:{}},capacity:{availabilityOverrides:{}}
  };
}
function harness(preferences={}){
  const state=fixture(),window={location:{origin:'https://planning.example.test'},addEventListener(){},CWS:{getState:()=>state,getCurrentUser:()=>({name:'Tester',role:'admin'})},CWS_CapacityR02:{getPreferences:()=>copy(preferences)}};
  const context=vm.createContext({window,document:{querySelector(){return null;}},console,Date,Map,Set,Math,URL,structuredClone});
  for(const name of ['capacity-r02-model.js','capacity_print_tasche_a3_v161_core.js'])vm.runInContext(fs.readFileSync(new URL('../../../js/core/'+name,import.meta.url),'utf8'),context);
  return {state,M:window.CWS_CapacityModel,printer:window.CWS_CapacityPrintTascheA3};
}
function assertExactCoverage(columns,start,end){
  assert.equal(columns[0].start,start);assert.equal(columns.at(-1).end,end);
  const days=columns.flatMap(column=>sequence(column.start,column.end));
  assert.deepEqual(days,sequence(start,end),'every included date appears once, with no gaps or expanded boundaries');
  assert.equal(new Set(columns.map(column=>column.key)).size,columns.length);
}

test('day presets expose exactly 2, 4, 8, 16 or 26 full weeks of day columns across the ISO-year boundary',()=>{
  const {M}=harness();
  for(const weeks of [2,4,8,16,26]){
    const options={mode:'day',anchor:'2026-12-30',dayWeeks:weeks,weeks:6,months:12},before=JSON.stringify(options),columns=copy(M.periods(options));
    assert.equal(columns.length,weeks*7);assertExactCoverage(columns,'2026-12-30',add('2026-12-30',weeks*7-1));
    assert.ok(columns.every(column=>column.start===column.end),'a longer day horizon never silently changes to week buckets');
    const groups=copy(M.weekGroups(columns));assert.equal(groups.reduce((sum,group)=>sum+group.span,0),weeks*7);
    assert.deepEqual(groups.slice(0,2).map(group=>({label:group.label,span:group.span})),[{label:'Week 53 · 2026',span:5},{label:'Week 1 · 2027',span:7}]);
    assert.equal(JSON.stringify(options),before);
  }
  assert.equal(M.periods({mode:'day',anchor:'2026-12-30',weeks:26}).length,14,'old week preferences cannot override the default day horizon');
});

test('month presets follow real calendar months, including February 29 and year changes, independently from week settings',()=>{
  const {M}=harness();
  for(const [anchor,start,ends] of [
    ['2028-01-31','2028-01-01',{2:'2028-02-29',4:'2028-04-30',6:'2028-06-30',12:'2028-12-31'}],
    ['2027-10-31','2027-10-01',{2:'2027-11-30',4:'2028-01-31',6:'2028-03-31',12:'2028-09-30'}],
    ['2029-01-31','2029-01-01',{2:'2029-02-28',4:'2029-04-30',6:'2029-06-30',12:'2029-12-31'}]
  ])for(const months of [2,4,6,12]){
    const columns=copy(M.periods({mode:'month',anchor,months,weeks:26,dayWeeks:26}));
    assert.equal(columns.length,months);assertExactCoverage(columns,start,ends[months]);
    assert.ok(columns.every(column=>column.start.endsWith('-01')));
  }
  assert.equal(M.periods({mode:'month',anchor:'2028-01-31',dayWeeks:2,weeks:6}).length,6);
  const year=copy(M.periods({mode:'year',anchor:'2028-07-12',months:2}));assert.equal(year.length,12);assertExactCoverage(year,'2028-01-01','2028-12-31');
});

test('free inclusive dates retain partial week and month columns when changing scale, including one day and a leap day',()=>{
  const {M}=harness();
  for(const [start,end] of [['2028-02-28','2028-03-02'],['2026-12-30','2027-01-05'],['2028-02-29','2028-02-29'],['2028-01-31','2028-02-01']]){
    for(const mode of ['day','week','month']){
      const columns=copy(M.periods({mode,start,end,anchor:'2020-01-01',dayWeeks:26,weeks:26,months:12}));assertExactCoverage(columns,start,end);
      if(start===end)assert.equal(columns.length,1);
    }
  }
  assert.deepEqual(copy(M.periods({mode:'week',start:'2026-12-30',end:'2027-01-05'})).map(({key,start,end})=>({key,start,end})),[
    {key:'2026-W53',start:'2026-12-30',end:'2027-01-03'},{key:'2027-W01',start:'2027-01-04',end:'2027-01-05'}
  ]);
  assert.deepEqual(copy(M.periods({mode:'month',start:'2028-02-28',end:'2028-03-02'})).map(({key,start,end})=>({key,start,end})),[
    {key:'2028-02',start:'2028-02-28',end:'2028-02-29'},{key:'2028-03',start:'2028-03-01',end:'2028-03-02'}
  ]);
});

test('invalid or incomplete custom dates are rejected and the 1100-day maximum is inclusive without silent truncation',()=>{
  const {M}=harness();
  for(const options of [
    {start:'',end:''},{start:'2028-02-28'},{end:'2028-03-02'},
    {start:'2028-03-02',end:'2028-02-28'},{start:'2027-02-29',end:'2027-03-02'},
    {start:'2028-02-30',end:'2028-03-02'},{start:'2028-13-01',end:'2029-01-01'},
    {start:'2028-01-01',end:add('2028-01-01',1100)}
  ])for(const mode of ['day','week','month'])assert.throws(()=>M.periods({mode,...options}),/geldige|1.100/);
  for(const mode of ['day','week','month'])assertExactCoverage(copy(M.periods({mode,start:'2028-01-01',end:add('2028-01-01',1099)})),'2028-01-01',add('2028-01-01',1099));
});

test('screen and report use exactly the same included source hours at partial boundaries without changing project budgets or the full planning',()=>{
  const {state,M,printer}=harness(),before=JSON.stringify(state),start='2028-02-28',end='2028-03-02';
  const totals=[];
  for(const mode of ['day','week','month']){
    const options={mode,start,end,status:'Ingepland',dept:'PR',range:'custom'},model=M.build(state,options);
    assertExactCoverage(copy(model.columns),start,end);assert.equal(model.plannedTotal,11.1);
    assert.deepEqual(copy(model.facts.map(fact=>({date:fact.date,hours:fact.hours}))),[{date:'2028-02-28',hours:1.11},{date:'2028-02-29',hours:2.22},{date:'2028-03-01',hours:3.33},{date:'2028-03-02',hours:4.44}]);
    assert.equal(model.projectTotals.available,50);assert.equal(model.projectTotals.needed,41.1);
    const report=printer.buildPrintModel({...options,selectedDept:'PR',state});
    assert.equal(report.period.startDate,start);assert.equal(report.period.endDate,end);
    assert.equal(Math.round(Object.values(report.grandTotals.weeks).reduce((sum,hours)=>sum+hours,0)*100)/100,11.1);
    assert.equal(report.grandTotals.availableTotal,50);assert.equal(report.grandTotals.plannedTotal,41.1);
    assert.deepEqual(copy(report.period.weeks.map(column=>({start:column.startDate,end:column.endDate}))),copy(model.columns.map(column=>({start:column.start,end:column.end}))));
    totals.push({period:model.plannedTotal,project:copy(model.projectTotals)});
  }
  assert.deepEqual(totals,[totals[0],totals[0],totals[0]]);assert.equal(JSON.stringify(state),before);
});

test('current-range print inherits the selected day or month preset instead of reverting to the old fixed horizon',()=>{
  for(const preferences of [{mode:'day',anchor:'2028-02-28',dayWeeks:26,weeks:8,months:6},{mode:'month',anchor:'2028-01-31',dayWeeks:2,weeks:8,months:12}]){
    const {state,M,printer}=harness(preferences),screen=M.build(state,preferences),report=printer.buildPrintModel({range:'current',state});
    assert.equal(report.period.weeks.length,preferences.mode==='day'?182:12);
    assert.equal(report.period.startDate,screen.start);assert.equal(report.period.endDate,screen.end);
    assert.deepEqual(copy(report.period.weeks.map(column=>({start:column.startDate,end:column.endDate}))),copy(screen.columns.map(column=>({start:column.start,end:column.end}))));
  }
});
