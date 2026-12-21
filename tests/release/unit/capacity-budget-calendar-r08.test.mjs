import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const read=file=>fs.readFileSync(new URL('../../../'+file,import.meta.url),'utf8');
const plain=value=>JSON.parse(JSON.stringify(value));
function fixture(){return {
  settings:{tables:{departments:[{id:'PR',name:'Productie',code:'PROD'},{id:'EN',name:'Engineering'},{id:'MO',name:'Montage'},{id:'OFF',name:'Inactief',active:false},{id:'OLD',name:'Verwijderde fase',code:'DEL'}],employees:[{id:'E',dept:'PR',ma:8,di:8,wo:8,do:8,vr:8,za:8,zo:8}],calendar:[]},deletedDepartments:[{id:'OLD',name:'Verwijderde fase',code:'DEL'}],calendar:{overrides:{}}},
  projects:{order:['P','DONE'],byId:{P:{id:'P',nr:'R08',name:'Hal',status:'Ingepland',deptHours:{PR:90}},DONE:{id:'DONE',name:'Klaar',status:'Gereed'}},deptHours:[{id:'B1',projectId:'P',deptId:'PROD',hours:90},{id:'B2',projectId:'P',deptId:'EN',hours:10},{id:'B3',projectId:'DONE',deptId:'PR',hours:50}]},
  gantt:{sourcesByDay:{'2026-11-02':{Productie:[{projectId:'P',taskId:'T',hours:40}]},'2026-12-01':{PR:[{projectId:'P',taskId:'T',hours:3.56}]},'2027-02-01':{PROD:[{projectId:'P',taskId:'T',hours:60}]},'2026-12-02':{PR:[{projectId:'DONE',taskId:'TD',hours:50}]}},hoursByDay:{}},
  ganttV2:{byProject:{}},planningAssignments:[],resources:{order:[],byId:{}},capacity:{availabilityOverrides:{}}
};}
function harness(state=fixture()){
  const window={location:{origin:'https://planning.example.test'},addEventListener(){},CWS:{getState:()=>state,getCurrentUser:()=>({name:'Tester',role:'admin'}),hasPermission:()=>true}};
  const ctx=vm.createContext({window,state,document:{querySelector(){return null;}},console,Date,Map,Set,Math,Object,Array,Number,String,URL,structuredClone,colorHex:value=>value,CWS_COLOR_MAP:{blue:'#176be8'}});
  const store=read('js/core/store.js');let a=store.indexOf('  const deptNorm ='),b=store.indexOf('  const updateDepartmentRows =',a);
  vm.runInContext(store.slice(a,b)+';window.CWS.departments={list:departmentList,resolve:resolveDepartment,displayId:departmentDisplayId,isActive:departmentIsActive,isDeleted:departmentIsDeleted,label:departmentLabel,color:departmentColor}',ctx);
  a=store.indexOf('  const isoWeekdayUTC =');b=store.indexOf('  const computeDeptCapacityForWeek =',a);
  vm.runInContext(store.slice(a,b)+';window.CWS.calendar={isNonWorkingDate:getGlobalNonWorkISO,isEmployeeNonWorkingDate:(s,e,d)=>getEmployeeNonWorkISO(e,s,d)}',ctx);
  for(const name of ['capacity-r02-model.js','capacity_print_tasche_a3_v161_core.js'])vm.runInContext(read('js/core/'+name),ctx);
  return {state,ctx,window,M:window.CWS_CapacityModel,printer:window.CWS_CapacityPrintTascheA3};
}
const opts={mode:'day',start:'2026-12-01',end:'2026-12-06',status:'Ingepland',dept:'PR'};

test('project budget and whole-plan needed remain exact across date horizons and scales while period demand and personnel capacity stay separate',()=>{
  const {state,M,printer}=harness(),before=JSON.stringify(state);
  for(const mode of ['day','week','month']){
    const model=M.build(state,{...opts,mode});assert.deepEqual(plain(model.projectTotals),{available:90,needed:103.56,remaining:-13.56});assert.equal(model.plannedTotal,3.56);assert.equal(model.availableTotal,32);assert.equal(model.budgetTotal('P','PR'),90);assert.equal(model.requiredTotal('P','PR'),103.56);
    const report=printer.buildPrintModel({...opts,mode,range:'custom',selectedDept:'PR',state});assert.equal(report.grandTotals.availableTotal,90);assert.equal(report.grandTotals.plannedTotal,103.56);assert.equal(report.grandTotals.overTekortTotal,-13.56);assert.equal(report.selectedDepartments[0].projects[0].plannedTotal,103.56);assert.equal(Object.values(report.grandTotals.weeks).reduce((a,b)=>a+b,0),3.56);
  }
  const future=M.build(state,{...opts,start:'2028-01-03',end:'2028-01-09'});assert.equal(future.projectTotals.needed,103.56);assert.equal(future.plannedTotal,0);assert.equal(future.projectTotals.available,90);
  assert.equal(M.build(state,{...opts,status:'Gereed'}).projectTotals.available,50);assert.equal(M.build(state,{...opts,dept:'EN'}).projectTotals.available,10);assert.equal(JSON.stringify(state),before);
});

test('deleted aliases and inactive references never recreate named departments; nonzero orphan budgets and hours stay in one neutral group',()=>{
  const {state,M,printer}=harness();state.projects.deptHours.push({projectId:'P',deptId:'OLD',hours:20});state.gantt.sourcesByDay['2026-12-01'].OLD=[{projectId:'P',taskId:'TO',hours:4}];state.gantt.sourcesByDay['2026-12-01'].OFF=[{projectId:'P',taskId:'TX',hours:6}];state.resources.byId.ghost={id:'ghost',dept:'Verwijderde fase',daily:0};state.capacity.availabilityOverrides.DEL={'2026-12-01':{hours:2}};
  const before=JSON.stringify(state),model=M.build(state,{...opts,dept:''});assert.deepEqual(plain(model.allDepartments.map(d=>d.id)),['PR','EN','MO']);assert.equal(model.departments.filter(d=>d.unassigned).length,1);assert.equal(model.budgetTotal(null,M.UNASSIGNED),20);assert.equal(model.requiredTotal(null,M.UNASSIGNED),10);assert.equal(model.supply.get(M.UNASSIGNED)[0],2);assert.equal(model.wholeFacts.find(f=>f.taskId==='TO').sourceDept,'OLD');assert.equal(model.canonical('OFF'),'OFF');assert.equal(model.canonical('OLD'),'OLD');assert.equal(model.isActiveDepartment('OLD'),false);
  const report=printer.buildPrintModel({...opts,range:'custom',selectedDept:'',state}),html=printer.renderHtml(report,'');assert.equal(report.grandTotals.availableTotal,120);assert.equal(report.grandTotals.plannedTotal,113.56);assert.match(html,/Zonder afdeling/);assert.doesNotMatch(html,/Verwijderde fase|Inactief|\(verwijderd\)/);assert.equal(JSON.stringify(state),before);
  const empty=fixture();empty.resources.byId.x={dept:'OLD',daily:0};empty.projects.deptHours.push({projectId:'P',deptId:'OLD',hours:0});assert.equal(M.build(empty,{...opts,dept:''}).departments.some(d=>d.unassigned),false);
});

test('project budget edits preserve individual duplicate rows and legacy department amounts; stale or invalid batches make no partial changes',()=>{
  const {state,M}=harness();state.projects.deptHours.push({id:'B4',projectId:'P',deptId:'PR',hours:5});const rows=M.budgetEditSources(state,{projectId:'P',dept:'PR'});assert.equal(rows.length,2);M.applyBudgetEdits(state,[{source:rows[1],hours:'7,5'}]);assert.equal(state.projects.deptHours[0].hours,90);assert.equal(state.projects.deptHours[3].hours,7.5);assert.equal(M.build(state,opts).budgetTotal('P','PR'),97.5);
  const fresh=M.budgetEditSources(state,{projectId:'P',dept:'PR'}),before=JSON.stringify(state);assert.throws(()=>M.applyBudgetEdits(state,[{source:fresh[0],hours:10},{source:fresh[1],hours:-1}]),/geldige/);assert.equal(JSON.stringify(state),before);state.projects.deptHours[0].hours=91;const changed=JSON.stringify(state);assert.throws(()=>M.applyBudgetEdits(state,[{source:fresh[1],hours:0}]),/ondertussen/);assert.equal(JSON.stringify(state),changed);
  const legacy=fixture();legacy.projects.deptHours=[];legacy.projects.byId.P.deptHours={PR:10,EN:20};const source=M.budgetEditSources(legacy,{projectId:'P',dept:'PR'})[0];M.applyBudgetEdits(legacy,[{source,hours:0}]);assert.deepEqual(plain(legacy.projects.deptHours),[{projectId:'P',deptId:'PR',hours:0},{projectId:'P',deptId:'EN',hours:20}]);assert.equal(M.build(legacy,opts).budgetTotal('P','PR'),0);
});

test('budget editing rejects a shifted global row index after an unrelated project inserts a budget, without partial writes',()=>{
  const {state,M}=harness(),sources=M.budgetEditSources(state,{projectId:'P'});
  state.projects.order.push('NEW');state.projects.byId.NEW={id:'NEW',name:'Ander project',status:'Ingepland'};
  state.projects.deptHours.splice(1,0,{id:'BN',projectId:'NEW',deptId:'EN',hours:42});
  const before=JSON.stringify(state);
  assert.throws(()=>M.applyBudgetEdits(state,[{source:sources[0],hours:100},{source:sources[1],hours:20}]),/ondertussen/);
  assert.equal(JSON.stringify(state),before);
  const fresh=M.budgetEditSources(state,{projectId:'P',dept:'EN'})[0];
  M.applyBudgetEdits(state,[{source:fresh,hours:20}]);
  assert.equal(state.projects.deptHours.find(row=>row.id==='BN').hours,42);
  assert.equal(state.projects.deptHours.find(row=>row.id==='B1').hours,90);
  assert.equal(state.projects.deptHours.find(row=>row.id==='B2').hours,20);
});

test('company calendar marks holidays and closures grey even when explicit staffing or planned hours are nonzero; zero supply alone is not a closure',()=>{
  const {state,M,printer}=harness();state.settings.calendar.overrides={'2026-12-01':true,'2026-12-05':false};state.settings.tables.calendar=[{date:'2026-12-02',isWorking:false}];state.capacity.availabilityOverrides.PR={'2026-12-01':{hours:12},'2026-12-03':{hours:0}};
  const before=JSON.stringify(state),model=M.build(state,opts);assert.deepEqual(plain(model.columns.map(c=>c.nonWorking)),[true,true,false,false,false,true]);assert.equal(model.supply.get('PR')[0],0);assert.equal(state.capacity.availabilityOverrides.PR['2026-12-01'].hours,12);assert.equal(model.supply.get('PR')[2],0);assert.equal(model.totalDemand[0],3.56);
  const report=printer.buildPrintModel({...opts,range:'custom',selectedDept:'PR',state}),html=printer.renderHtml(report,'');assert.match(html,/<th class="nonworking" data-period-start="2026-12-01" data-nonworking="true">/);assert.match(html,/<td class="week-cell nonworking over-budget" data-period-start="2026-12-01" data-nonworking="true" data-hours="3.56" style="background:#[a-f0-9]+;">3,56<\/td>/);assert.match(html,/<td class="week-cell" data-period-start="2026-12-03" data-nonworking="false" data-hours="0"><\/td>/);assert.match(html,/td.nonworking.*background:#e5e8ec!important/);assert.equal(JSON.stringify(state),before);
});

test('week and month buckets are grey only if every included date is closed, with ISO weeks grouped correctly across New Year',()=>{
  const {state,M}=harness();state.settings.calendar.workweek={1:false,2:false,3:false,4:false,5:false,6:false,7:false};let model=M.build(state,{...opts,mode:'week',start:'2026-12-07',end:'2026-12-13'});assert.equal(model.columns[0].nonWorking,true);state.settings.calendar.overrides['2026-12-09']=false;assert.equal(M.build(state,{...opts,mode:'week',start:'2026-12-07',end:'2026-12-13'}).columns[0].nonWorking,false);
  assert.equal(M.build(state,{...opts,mode:'month',start:'2027-01-01',end:'2027-01-31'}).columns[0].nonWorking,true);state.settings.calendar.overrides['2027-01-15']=false;assert.equal(M.build(state,{...opts,mode:'month',start:'2027-01-01',end:'2027-01-31'}).columns[0].nonWorking,false);
  assert.deepEqual(plain(M.weekGroups(M.periods({mode:'day',start:'2026-12-28',end:'2027-01-05'})).map(g=>({label:g.label,span:g.span}))),[{label:'Week 53 · 2026',span:7},{label:'Week 1 · 2027',span:2}]);
});

test('overview and print share soft department colors, blank zero hour cells, ISO week headers and all supported paper sizes',()=>{
  const {state,M,printer}=harness();assert.equal(M.departmentColor(state,'PR'),'#dff0d8');assert.equal(M.departmentColor(state,'EN'),'#f8efc8');assert.equal(M.departmentColor(state,'MO'),'#dbeafe');
  state.settings.tables.departments[0].color='#1166aa';assert.equal(M.departmentColor(state,'PR'),'#cfe0ee');
  for(const paper of ['A4','A3','A2','A1','A0']){const report=printer.buildPrintModel({...opts,range:'custom',selectedDept:'PR',paper,state}),html=printer.renderHtml(report,'');assert.equal(report.print.paper,paper);assert.match(html,new RegExp('@page\\{size:'+({A2:'594mm 420mm',A1:'841mm 594mm',A0:'1189mm 841mm'}[paper]||paper+' landscape')));assert.match(html,/data-iso-week="2026-W49"/);assert.ok(html.indexOf('class="summary"')<html.indexOf('class="details"'));assert.match(html,/data-hours="0"><\/td>/);assert.doesNotMatch(html,/data-hours="0" style=/);assert.match(html,/style="background:#cfe0ee;"/);assert.equal((html.match(/Totaal<br>gekozen periode \(u\)/g)||[]).length,1,"summary labels the selected-period total independently of project budgets");assert.equal((html.match(/Beschikbaar<br>project<wbr>budget \(u\)/g)||[]).length,1,"project detail retains the available project-budget label");assert.match(html,/Benodigd<br>hele planning \(u\)/);}
});

test('department planner cannot obtain rights through two inactive references mapped into the neutral display group',()=>{
  const h=harness(),model=h.M.build(h.state,{...opts,dept:''}),source=read('js/core/capacity_r02.js'),a=source.indexOf('  function canEdit(dept){'),b=source.indexOf('  function demandReadOnlyReason',a);
  Object.assign(h.ctx,{CWS:h.window.CWS,M:h.M,model,st:()=>h.state,parent:h.window});
  const gate=source.match(/const viewing=[^;]+;/)[0];
  vm.runInContext(gate+'\n'+source.slice(a,b),h.ctx);h.window.CWS.getCurrentUser=()=>({role:'afdelingsplanner',departmentIds:['OLD']});
  assert.equal(vm.runInContext('canEdit("OFF")',h.ctx),false);assert.equal(vm.runInContext('canEdit("__cws_capacity_unassigned__")',h.ctx),false);assert.equal(vm.runInContext('canEditDemand({type:"assignment",dept:"OFF"})',h.ctx),false);
  h.window.CWS.getCurrentUser=()=>({role:'afdelingsplanner',departmentIds:['PROD']});assert.equal(vm.runInContext('canEdit("PR")',h.ctx),true);assert.equal(vm.runInContext('canEditDemand({type:"assignment",dept:"PR"})',h.ctx),true);assert.equal(vm.runInContext('canEditDemand({type:"task",dept:"PR"})',h.ctx),false);
  h.window.CWS.getCurrentUser=()=>({role:'admin'});assert.equal(vm.runInContext('canEditDemand({type:"task",dept:"OFF"})',h.ctx),true);assert.equal(vm.runInContext('canEdit("OFF")',h.ctx),false);
  h.window.CWSMobileView={state:()=>({viewer:true})};
  assert.equal(vm.runInContext('canEdit("PR")',h.ctx),false);
  assert.equal(vm.runInContext('canEditDemand({type:"task",dept:"OFF"})',h.ctx),false);
});
