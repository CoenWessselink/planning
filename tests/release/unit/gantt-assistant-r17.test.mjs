import test from 'node:test';
import assert from 'node:assert/strict';
import {browserStoreHarness} from '../helpers/browser-store-vm.mjs';
import '../../../js/core/gantt-r02-engine.js';
import '../../../js/core/planning-calendar-model.js';
import '../../../js/core/capacity-r02-model.js';
import '../../../js/core/dayplanning_model.js';
import '../../../js/core/gantt-assistant-r17.js';

const assistant=globalThis.CWSAssistant17;
const mon='2026-12-07',tue='2026-12-08',wed='2026-12-09',thu='2026-12-10',fri='2026-12-11';
const task=(id,resourceId='',manualHours=8,extra={})=>({id,name:'Task '+id,type:'task',department:'D',resourceId,hoursMode:'manual',manualHours,hours:manualHours,progress:0,...extra});
const range=(start,end=start)=>({start,end,explicitRange:true});
const person=(id,extra={})=>({id,name:'Employee '+id,type:'employee',dept:'D',active:true,daily:8,skills:['VCA'],...extra});
const crane={id:'M',name:'Crane',type:'machine',planningMode:'unique',daily:8};
const shift=(employeeIds=[],values={})=>({id:'B1',projectId:'Q',date:mon,departmentId:'D',hours:4,startTime:'08:00',endTime:'12:00',employeeIds,...values});
async function fixture({rows=[task('a','A')],sched={a:range(mon)},assignments=[],resources=[person('A'),person('B'),crane],other={rows:[],sched:{}},departmentHours,closures=[]}={}){
  const initial={
    meta:{},user:{role:'admin',name:'Test'},
    settings:{tables:{departments:[{id:'D',name:'Installatie'}],calendar:[],employees:resources.filter(x=>x.type==='employee')}},
    projects:{order:['P','Q'],byId:{P:{id:'P',name:'Home',status:'Ingepland',end:'11-12-2026'},Q:{id:'Q',name:'Office',status:'Ingepland'}},deptHours:[]},
    ganttV2:{byProject:{P:{rows,sched,meta:{constructionClosures:closures}},Q:other}},
    resources:{byId:Object.fromEntries(resources.map(r=>[r.id,r])),order:resources.map(r=>r.id)},
    gantt:{hoursByDay:{},sourcesByDay:{}},planningAssignments:assignments
  };
  const {CWS,state}=await browserStoreHarness(initial);
  if(departmentHours!=null)state.capacity={availabilityOverrides:{D:{[mon]:{hours:departmentHours}}}};
  return {CWS,state,editable:true,guest:false,ids:['a'],model:state.ganttV2.byProject.P,pid:'P',working:d=>!CWS.calendar.isNonWorkingDate(state,d),t:nl=>nl};
}
const kinds=xs=>xs.map(x=>x.kind);
test('resource reservations and departmental shortages include other projects without mutating state',async()=>{
  const ctx=await fixture({
    rows:[task('a','A',8,{resourceBookings:[{resourceId:'M'}]})],
    other:{rows:[task('a','A',8)],sched:{a:range(mon)}},
    assignments:[shift([],{resourceBookings:[{resourceId:'M'}]})],departmentHours:10
  });
  const before=JSON.stringify(ctx.state),issues=assistant.analyze(ctx);
  assert(issues.some(x=>x.kind==='booking'&&x.title.includes('Crane')),JSON.stringify(issues));
  assert(issues.some(x=>x.kind==='booking'&&x.title.includes('Employee A')&&x.severity==='error'));
  assert(issues.some(x=>x.kind==='capacity'&&x.title.includes('Installatie')));
  assert.equal(assistant.personal(ctx,'A').length,2);
  assert.deepEqual(assistant.candidates(ctx,'a').map(x=>x.id),['B']);
  const next={...ctx.model,sched:{a:range(tue)}};
  assert.deepEqual(assistant.analyze(ctx,next,['a']),[]);
  assert.equal(JSON.stringify(ctx.state),before);
});
test('half-open times, archived and cancelled work, machine quantity and full day leave',async()=>{
  const ctx=await fixture({rows:[task('a','A',4,{startTime:'12:00',endTime:'16:00',resourceBookings:[{resourceId:'M'}]})],
    assignments:[shift(['A'],{resourceBookings:[{resourceId:'M'}]}),shift(['A'],{id:'C',startTime:'13:00',endTime:'17:00',status:'geannuleerd'})]});
  assert.deepEqual(assistant.analyze(ctx),[]);
  const overlap=structuredClone(ctx.model);overlap.rows[0].startTime='11:00';
  assert.equal(assistant.analyze(ctx,overlap).filter(x=>x.kind==='booking').length,2);
  const pool=await fixture({rows:[task('a','M',1,{startTime:'08:00',endTime:'13:00'})],
    resources:[person('A'),{...crane,planningMode:'pool',quantity:2}],
    assignments:[shift([],{resourceBookings:[{resourceId:'M'}]})]});
  assert(!kinds(assistant.analyze(pool)).includes('booking'));
  const off=await fixture({resources:[person('A',{absences:[{date:mon}]}),person('B'),crane]});
  assert(kinds(assistant.analyze(off)).includes('availability'));
});
test('resource calendar, unknown hours, skills and absences restrict suggestions across the whole period',async()=>{
  const ctx=await fixture({rows:[task('a','',12,{requiredSkills:['VCA']})],sched:{a:range(mon,tue)},resources:[
    person('A'),person('B',{skills:[]}),person('C',{daily:5}),person('D',{absences:[{date:tue}]}),
    person('E'),person('F',{daily:null}),person('G'),person('H',{archived:true})],assignments:[shift(['G'],{date:tue})]});
  ctx.state.settings.planningCalendars={resources:{E:{rules:[{mode:'closed',start:mon,end:mon}]}}};
  assert.deepEqual(assistant.candidates(ctx,'a').map(x=>x.id),['A']);
  assert.equal(assistant.candidates({...ctx,editable:false},'a')[0].canAssign,false);
  const locked={...ctx,model:{...ctx.model,rows:[{...ctx.model.rows[0],locked:true}]}};
  assert.equal(assistant.candidates(locked,'a')[0].canAssign,false);
});
test('Gantt override replaces original booking once; intervention on fixed assignment is blocked',async()=>{
  const ctx=await fixture({assignments:[shift(['B'],{date:tue,projectId:'P',ganttTaskId:'a',sourceAssignmentId:'gantt_'+mon+'_D_P_a',sourceProjectId:'P',sourceTaskId:'a',sourceDate:mon,sourceDepartmentId:'D',sourceHours:8})]});
  assert.equal(assistant.personal(ctx,'A').length,0);
  assert.equal(assistant.personal(ctx,'B')[0].d,tue);
  assert.equal(assistant.candidates(ctx,'a').length,0);
  assert(!kinds(assistant.analyze(ctx)).includes('booking'));
});
test('planning review includes missing tasks, project shutdown, precedence, idle time, deadlines and cycles',async()=>{
  const ctx=await fixture({rows:[task('a'),task('b','',4,{predecessor:'aFS+1'}),task('c','',1,{predecessor:'bFS'}),task('d'),task('e','',2,{unscheduled:true})],
    sched:{a:range(mon),b:range(tue),c:range(fri),d:range('2026-12-14')},closures:[range(thu)]});
  ctx.model.sched.b=range(tue);
  ctx.model.sched.f=range(thu);
  ctx.model.rows.push(task('f','',1));
  const issues=assistant.analyze(ctx);
  for(const kind of ['order','missing','calendar','deadline','gap'])assert(kinds(issues).includes(kind),JSON.stringify(issues));
  assert(issues.every(x=>x.detail&&x.title&&x.suggestion));
  assert(assistant.analyze(ctx,ctx.model,['b']).every(x=>x.ids.includes('b')&&x.severity!=='info'));
  const cycle=structuredClone(ctx.model);cycle.rows[0].predecessor='bSS';
  assert(assistant.analyze(ctx,cycle).some(x=>x.title.includes('Cirkel')));
});
test('project-only and revoked access reveal no other bookings or employees',async()=>{
  const ctx=await fixture({other:{rows:[task('b','A')],sched:{b:range(mon)}}});
  for(const blocked of [{...ctx,guest:true},{...ctx,CWS:{...ctx.CWS,hasPermission:()=>false}}]){
    assert.deepEqual(assistant.personal(blocked,'A'),[]);
    assert.deepEqual(assistant.candidates(blocked,'a'),[]);
    assert.deepEqual(assistant.analyze(blocked),[]);
  }
  const viewer={...ctx,CWS:{...ctx.CWS,hasPermission:k=>k==='view_planning'}};
  assert.deepEqual(assistant.personal(viewer,'A'),[]);
  assert(!kinds(assistant.analyze(viewer)).includes('booking'));
  const limited={...ctx,CWS:{...ctx.CWS,hasPermission:(_,{projectId})=>projectId==='P'}};
  assert.equal(assistant.personal(limited,'A').length,1);
});
test('all supported dependency types honor offsets and enforce active task constraints',async()=>{
  for(const [rel,start] of [['SS+1',tue],['FS',thu],['FF',wed],['SF+1',tue]]){
    const ctx=await fixture({rows:[task('a'),task('b','',2,{predecessor:'a'+rel})],sched:{a:range(mon,wed),b:range(start)}});
    assert(!kinds(assistant.analyze(ctx)).includes('order'),rel);
    const next={...ctx.model,sched:{...ctx.model.sched,b:range(mon)}};
    assert(kinds(assistant.analyze(ctx,next,['b'])).includes('order'),rel);
  }
});
test('date-only workload preview mirrors complete review, including other tasks on the same project and manual resizing',async()=>{
  const ctx=await fixture({rows:[task('a','A',12),task('b','A',8)],sched:{a:range(mon,tue),b:range(wed)},resources:[person('A')]});
  for(const period of [range(tue,wed),range(mon,tue),range(wed),range(thu,fri),range(mon,wed)]){
    const proposal={...ctx.model,sched:{...ctx.model.sched,a:period}};
    const flags=xs=>xs.filter(x=>x.ids.includes('a')&&['booking','capacity','availability'].includes(x.kind)).map(x=>[x.kind,x.severity,x.title].join('/')).sort();
    assert.deepEqual(flags(assistant.analyze(ctx,proposal,['a'])),flags(assistant.analyze(ctx,proposal)));
  }
});
test('a conflict on another project outside this slot is not reported on this machine task',async()=>{
  const assignments=['1','2'].map(id=>shift([],{id,resourceBookings:[{resourceId:'M'}],hours:0}));
  const ctx=await fixture({rows:[task('a','M',1,{startTime:'12:00',endTime:'17:00'})],sched:{a:range(mon)},assignments});
  assert(!kinds(assistant.analyze(ctx)).includes('booking'));
  const early=structuredClone(ctx.model);early.rows[0].startTime='11:59';
  assert(kinds(assistant.analyze(ctx,early)).includes('booking'));
});
test('view grants on the same state are rechecked when a project becomes inaccessible',async()=>{
  const ctx=await fixture({other:{rows:[task('b','A')],sched:{b:range(mon)}}});
  assert.equal(assistant.personal(ctx,'A').length,2);
  const limited={...ctx,CWS:{...ctx.CWS,hasPermission:(_,{projectId})=>projectId==='P'}};
  assert.equal(assistant.personal(limited,'A').length,1);
  assert(!kinds(assistant.analyze(limited)).includes('booking'));
});
