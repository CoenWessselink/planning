import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const window={CWS:{}};
const context=vm.createContext({window,CWS:window.CWS,document:{addEventListener(){}},console,Date,Map,Set,Math,URL,structuredClone});
for(const file of ['capacity-r02-model.js','interactive_planning.js','attention.js'])vm.runInContext(fs.readFileSync(new URL('../../../js/core/'+file,import.meta.url),'utf8'),context);
const report=window.CWS.attention;
function fixture(){return {
  settings:{tables:{departments:[{id:'D',name:'Productie'}],employees:[{id:'E',dept:'D',active:true,ma:8,di:8,wo:8,do:8,vr:8}]}},
  projects:{order:['P','Q','DONE'],byId:{P:{id:'P',nr:'R06-P',status:'Ingepland',needHours:80,deptHours:{D:80}},Q:{id:'Q',nr:'R06-Q',status:'Ingepland',needHours:70,deptHours:{D:70}},DONE:{id:'DONE',nr:'R06-D',status:'Gereed',needHours:4}}},
  resources:{order:['R'],byId:{R:{id:'R',dept:'D',daily:8}}},
  ganttV2:{byProject:{P:{rows:[{id:'T',name:'Taak P',department:'D',hours:80,status:'geblokkeerd'}],sched:{T:{start:'2026-12-01',end:'2026-12-03'}}},Q:{rows:[{id:'U',name:'Later',department:'D',hours:70,status:'geblokkeerd'}],sched:{U:{start:'2027-01-05',end:'2027-01-05'}}}}},
  gantt:{sourcesByDay:{'2026-12-01':{D:[{projectId:'P',taskId:'T',hours:80}]},'2027-01-05':{D:[{projectId:'Q',taskId:'U',hours:70}]}},hoursByDay:{}},
  allocations:{byWeek:{'2026-W49@A':[{projectId:'P',resId:'R',hours:20}],'2026-W49@B':[{projectId:'P',resId:'R',hours:60}]}},planningAssignments:[]
};}

test('attention report uses the exact selected projects and week without mutating state',()=>{
  const st=fixture(),before=JSON.stringify(st);
  const items=report.reportItems(st,{projectIds:['P'],scope:'week',weekKey:'2026-W49'});
  assert.ok(items.some(x=>x.type==='capacity_shortage'&&x.week==='2026-W49'));
  assert.ok(items.some(x=>x.taskId==='T'));
  assert.equal(items.some(x=>x.projectId==='Q'||x.week==='2027-W01'),false);
  assert.equal(report.reportItems(st,{projectIds:['DONE'],scope:'week',weekKey:'2026-W49'}).length,0);
  assert.equal(report.reportItems(st,{projectIds:[],scope:'all'}).length,0);
  assert.equal(JSON.stringify(st),before);
});

test('attention capacity follows A/B scenario allocations and never reuses live Gantt totals',()=>{
  const st=fixture(),options={projectIds:['P'],scope:'week',weekKey:'2026-W49'};
  assert.equal(report.reportItems(st,{...options,scenario:'A'}).filter(x=>x.type==='capacity_shortage').length,0);
  const b=report.reportItems(st,{...options,scenario:'B'}).find(x=>x.type==='capacity_shortage');
  assert.match(b.message,/benodigd 60 u/);
  assert.match(report.reportItems(st,options).find(x=>x.type==='capacity_shortage').message,/benodigd 80 u/);
});

test('weekly attention excludes tasks and unplanned projects outside the selected period',()=>{
  const st=fixture();
  assert.equal(report.reportItems(st,{projectIds:['Q'],scope:'week',weekKey:'2026-W49'}).length,0);
  delete st.ganttV2.byProject.P;
  st.gantt.sourcesByDay={};st.allocations.byWeek={};
  assert.equal(report.reportItems(st,{projectIds:['P'],scope:'week',weekKey:'2026-W49'}).length,0);
  assert.ok(report.reportItems(st,{projectIds:['P'],scope:'all'}).some(x=>x.type==='project_no_gantt'));
  st.projects.byId.P.start='2026-12-02';
  assert.ok(report.reportItems(st,{projectIds:['P'],scope:'week',weekKey:'2026-W49'}).some(x=>x.type==='project_no_gantt'));
});

test('KPI hours use canonical project hours with and without Gantt, retaining a genuine zero',()=>{
  const st=fixture();
  delete st.ganttV2.byProject.P;
  assert.equal(report.projectNeededHours(st,'P'),80);
  st.ganttV2.byProject.P={rows:[{id:'T',hours:9}],sched:{}};
  assert.equal(report.projectNeededHours(st,'P'),80);
  st.projects.byId.P.needHours=0;assert.equal(report.projectNeededHours(st,'P'),0);
  delete st.projects.byId.P.needHours;assert.equal(report.projectNeededHours(st,'P'),80);
});

test('dashboard assesses capacity once per render while preserving project results and observing later edits',()=>{
  const st=fixture(),before=JSON.stringify(st),expected=st.projects.order.map(id=>report.healthForProject(st,id));
  const model=window.CWS_CapacityModel,original=model.sourceRows;let calculations=0;
  model.sourceRows=function(...args){calculations++;return original.apply(this,args);};
  try{
    const first=report.dashboard(st);
    assert.deepEqual(first.health,expected);
    assert.equal(calculations,1,'one full capacity assessment for every project together');
    assert.equal(JSON.stringify(st),before);
    st.ganttV2.byProject.P.rows[0].status='In uitvoering';
    const second=report.dashboard(st);
    assert.equal(calculations,2,'a later render recomputes from its current state');
    assert.ok(first.health.find(x=>x.projectId==='P').reasons.some(x=>x.type==='task_blocked'));
    assert.equal(second.health.find(x=>x.projectId==='P').reasons.some(x=>x.type==='task_blocked'),false);
  }finally{model.sourceRows=original;}
});
