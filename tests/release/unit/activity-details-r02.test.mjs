import test from 'node:test';
import assert from 'node:assert/strict';
import '../../../js/core/activity-details-model.js';
const M=globalThis.CWS_ActivityDetailsModel;
const job=(id,details={},extra={})=>({id,projectId:'P',departmentId:'D',date:'2026-12-14',startTime:'08:00',endTime:'09:00',status:'gepland',hours:4,employeeIds:[],requiredPeople:0,details,...extra});
const state={settings:{tables:{departments:[{id:'D'},{id:'NEXT'}]}}};
test('activity document and checklist schema rejects active links, duplicate IDs and invalid amounts or coordinates',()=>{
  assert.equal(M.shape({documents:[{id:'doc',label:'Plan',url:'https://example.test/plan.pdf'}],checklist:[{id:'c',label:'Controle',done:false}],latitude:52.3,longitude:6.7}), '');
  for(const details of [{documents:[{id:'a',label:'X',url:'javascript:alert(1)'}]},{documents:[{id:'a',label:'X',url:'https://user:pass@example.test'}]},{checklist:[{id:'a',label:'A',done:false},{id:'a',label:'B',done:true}]},{hourlyRate:NaN},{latitude:1},{latitude:95,longitude:0},{deadline:'2026-02-31'},{workflow:{autoRelease:true}}])assert.ok(M.shape(details),JSON.stringify(details));
});
test('dependencies block cross-project references, deletion, circular chains, premature release and inverted time order',()=>{
  const first=job('A',{}, {status:'gereed'}),second=job('B',{dependencyIds:['A']},{startTime:'09:00',endTime:'10:00'});
  assert.deepEqual(M.validate(state,[second],[first]),[]);
  assert.ok(M.validate(state,[{...first,projectId:'OTHER'}],[second]).some(p=>p.code==='ACTIVITY_DEPENDENCY_INVALID'));
  assert.ok(M.validate(state,[],[second]).some(p=>p.code==='ACTIVITY_DEPENDENCY_INVALID'));
  assert.ok(M.validate(state,[{...first,details:{dependencyIds:['B']}}],[second]).some(p=>p.code==='ACTIVITY_DEPENDENCY_CYCLE'));
  assert.ok(M.validate(state,[{...second,releaseStatus:'released'}],[{...first,status:'bezig'}]).some(p=>p.code==='ACTIVITY_DEPENDENCY_PENDING'));
  assert.ok(M.validate(state,[{...second,startTime:'08:30'}],[first]).some(p=>p.code==='ACTIVITY_DEPENDENCY_ORDER'));
});
test('workflow signals are opt-in, deterministic and derived without additional reservations',()=>{
  const jobs=[job('A',{deadline:'2026-12-13',workflow:{notifyDeadline:true,notifyShortage:true,notifyReady:true}},{requiredPeople:1}),job('B',{workflow:{nextDepartmentId:'NEXT'}},{status:'gereed'}),job('C',{workflow:{notifyReady:true}})];
  const before=structuredClone(jobs),messages=M.signals(state,jobs,'2026-12-14');
  assert.deepEqual(messages.map(x=>[x.itemId,x.kind]),[['A','deadline'],['A','shortage'],['B','handoff'],['C','ready']]);
  assert.equal(messages[2].departmentId,'NEXT');assert.deepEqual(jobs,before);
  assert.deepEqual(M.signals(state,jobs.map(x=>({...x,details:{}})),'2026-12-14'),[]);
  const ready=job('FOLLOW',{dependencyIds:['BEFORE'],workflow:{notifyReady:true}});
  assert.equal(M.signals({...state,planningAssignments:[job('BEFORE',{}, {status:'gereed',date:'2026-12-11'})]},[ready],'2026-12-14')[0]?.kind,'ready');
});
test('costs preserve unknown inputs and do not invent actual hours or material prices',()=>{
  assert.deepEqual(M.costs(job('A')), {plannedLabor:null,actualLabor:null,materialCost:null,plannedTotal:null});
  assert.deepEqual(M.costs(job('A',{hourlyRate:59.5,materialCost:100},{actualHours:2.5})),{plannedLabor:238,actualLabor:148.75,materialCost:100,plannedTotal:338});
});
