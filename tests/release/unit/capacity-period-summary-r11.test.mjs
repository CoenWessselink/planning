import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const plain=value=>JSON.parse(JSON.stringify(value));
function fixture(){
  const amounts={'2027-01-04':150,'2027-01-05':160,'2027-01-06':140,'2027-01-07':170,'2027-01-08':157.57,'2027-01-11':222.43};
  return {
    settings:{tables:{departments:[{id:'PR',name:'Productie'},{id:'MO',name:'Montage'}],employees:[
      ...Array.from({length:16},(_,i)=>({id:'E'+i,dept:'PR',active:true,ma:8,di:8,wo:8,do:8,vr:8,za:0,zo:0})),
      {id:'INACTIVE',dept:'PR',active:false,ma:100,di:100,wo:100,do:100,vr:100},
      {id:'M',dept:'MO',active:true,ma:8,di:8,wo:8,do:8,vr:8,za:0,zo:0}
    ],calendar:[]},calendar:{workweek:{1:true,2:true,3:true,4:true,5:true,6:false,7:false},overrides:{}}},
    projects:{order:['P','DONE'],byId:{P:{id:'P',name:'Productiecontrole',status:'Ingepland'},DONE:{id:'DONE',name:'Gereed werk',status:'Gereed'}},deptHours:[{id:'BP',projectId:'P',deptId:'PR',hours:2000},{id:'BM',projectId:'P',deptId:'MO',hours:40},{id:'BD',projectId:'DONE',deptId:'PR',hours:500}]},
    gantt:{sourcesByDay:Object.fromEntries(Object.entries(amounts).map(([date,hours])=>[date,{PR:[{projectId:'P',taskId:'T',hours},...(date==='2027-01-04'?[{projectId:'DONE',taskId:'D',hours:100}]:[])],MO:date==='2027-01-04'?[{projectId:'P',taskId:'M',hours:12}]:[]}])) ,hoursByDay:{}},
    ganttV2:{byProject:{}},planningAssignments:[],resources:{order:[],byId:{}},capacity:{availabilityOverrides:{}}
  };
}
function harness(){
  const state=fixture(),window={CWS:{getState:()=>state,getCurrentUser:()=>({name:'Tester',role:'admin'})},location:{origin:'https://planning.example.test'},addEventListener(){}};
  const context=vm.createContext({window,document:{querySelector(){return null;}},console,Date,Map,Set,Math,URL,structuredClone});
  for(const name of ['capacity-r02-model.js','capacity_print_tasche_a3_v161_core.js'])vm.runInContext(fs.readFileSync(new URL('../../../js/core/'+name,import.meta.url),'utf8'),context);
  return {state,M:window.CWS_CapacityModel,printer:window.CWS_CapacityPrintTascheA3};
}
const options={mode:'week',range:'custom',start:'2027-01-04',end:'2027-01-10',status:'Ingepland',dept:'PR'};

test('weekly department capacity is 16 × 40 = 640, required hours 777.57 and difference −137.57 independently from project budgets',()=>{
  const {state,M,printer}=harness(),before=JSON.stringify(state),model=M.build(state,options);
  assert.equal(model.columns.length,1);assert.equal(model.columns[0].key,'2027-W01');
  assert.deepEqual(plain(model.totalSupply),[640]);assert.deepEqual(plain(model.totalDemand),[777.57]);
  assert.equal(model.availableTotal,640);assert.equal(model.plannedTotal,777.57);assert.equal(model.remainingTotal,-137.57);
  assert.deepEqual(plain(model.projectTotals),{available:2000,needed:1000,remaining:1000},'the project contract remains separate from the weekly staffing comparison');
  const report=printer.buildPrintModel({...options,selectedDept:'PR',state});
  assert.deepEqual(plain(report.periodTotals),{availableTotal:640,plannedTotal:777.57,overTekortTotal:-137.57,availableWeeks:{'2027-W01':640},weeks:{'2027-W01':777.57},remainingWeeks:{'2027-W01':-137.57}});
  assert.deepEqual(plain(report.selectedDepartments[0].periodTotals),plain(report.periodTotals));
  assert.equal(report.grandTotals.availableTotal,2000);assert.equal(report.grandTotals.plannedTotal,1000);assert.equal(report.selectedDepartments[0].projects[0].availableTotal,2000);assert.equal(report.selectedDepartments[0].projects[0].plannedTotal,1000);
  const html=printer.renderHtml(report,'');
  for(const [metric,value]of [['capacity',640],['needed',777.57],['difference',-137.57]]){
    const row=html.match(new RegExp('<tr(?=[^>]*data-capacity-metric="'+metric+'")(?=[^>]*data-summary-department="PRODUCTIE")[^>]*>[\\s\\S]*?</tr>'))?.[0];
    assert.ok(row,'printed '+metric+' row for Productie is present');assert.match(row,/data-period-start="2027-01-04"/);assert.match(row,new RegExp('data-value="'+String(value).replace('.','\\.')+'"'));
  }
  const allStatuses=M.build(state,{...options,status:'Alle'});assert.equal(allStatuses.availableTotal,640);assert.equal(allStatuses.plannedTotal,877.57);assert.equal(allStatuses.remainingTotal,-237.57);
  const allDepartments=M.build(state,{...options,dept:''});assert.equal(allDepartments.availableTotal,680);assert.equal(allDepartments.plannedTotal,789.57);assert.equal(allDepartments.remainingTotal,-109.57);
  assert.equal(JSON.stringify(state),before);
});

test('capacity follows actual working days and availability overrides inside exact custom boundaries, independently from grouping',()=>{
  const {state,M,printer}=harness();state.settings.calendar.overrides['2027-01-08']=true;state.capacity.availabilityOverrides.PR={'2027-01-06':{hours:64}};
  const before=JSON.stringify(state),week=M.build(state,options);
  assert.equal(week.availableTotal,448);assert.equal(week.plannedTotal,777.57);assert.equal(week.remainingTotal,-329.57);
  for(const mode of ['day','week','month']){
    const model=M.build(state,{...options,mode,start:'2027-01-05',end:'2027-01-07'});
    assert.equal(model.start,'2027-01-05');assert.equal(model.end,'2027-01-07');assert.equal(model.availableTotal,320);assert.equal(model.plannedTotal,470);assert.equal(model.remainingTotal,-150);
    assert.deepEqual(plain(model.projectTotals),{available:2000,needed:1000,remaining:1000});
    const report=printer.buildPrintModel({...options,mode,start:'2027-01-05',end:'2027-01-07',selectedDept:'PR',state});
    assert.equal(report.periodTotals.availableTotal,320);assert.equal(report.periodTotals.plannedTotal,470);assert.equal(report.periodTotals.overTekortTotal,-150);
    assert.equal(report.grandTotals.availableTotal,2000);assert.equal(report.grandTotals.plannedTotal,1000);
    assert.deepEqual(plain(Object.values(report.periodTotals.availableWeeks)),plain(model.totalSupply));assert.deepEqual(plain(Object.values(report.periodTotals.weeks)),plain(model.totalDemand));
  }
  const closed=M.build(state,{...options,mode:'day',start:'2027-01-08',end:'2027-01-08'});assert.equal(closed.columns[0].nonWorking,true);assert.equal(closed.availableTotal,0);assert.equal(closed.plannedTotal,157.57);assert.equal(closed.remainingTotal,-157.57);
  const weekend=M.build(state,{...options,mode:'day',start:'2027-01-09',end:'2027-01-10'});assert.equal(weekend.availableTotal,0);assert.equal(weekend.plannedTotal,0);assert.equal(weekend.remainingTotal,0);
  assert.equal(JSON.stringify(state),before);
});
