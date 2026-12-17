import test from 'node:test';
import assert from 'node:assert/strict';
import '../../../js/core/project-split-model.js';
const M=globalThis.CWSProjectSplitModel;
const state=()=>({projects:{order:['P','OTHER'],byId:{P:{id:'P',nr:'100',name:'Hal',status:'Ingepland',needHours:100},OTHER:{id:'OTHER',nr:'101',name:'Overig'}},deptHours:[]},ganttV2:{byProject:{}},planningAssignments:[]});
const request=(transfers=[{key:'budget:',hours:40}])=>({operationId:'split-operation-123456',sourceProjectId:'P',newName:'Hal Zuid',newNumber:'100-2',description:'Nieuwe fase',transfers});
const options={actor:'planner@example.test',createdAt:'2026-12-17T20:00:00Z'};
test('100 hours split into 60 and 40, with one new unplanned project and a retry returning the same identity',()=>{
 const s=state(),before=JSON.stringify(s),r=M.split(s,request(),options);assert.equal(JSON.stringify(s),before);assert.equal(r.state.projects.byId.P.needHours,60);assert.equal(r.state.projects.byId[r.projectId].needHours,40);assert.equal(r.state.projects.byId[r.projectId].status,'In te plannen');assert.deepEqual(r.state.planningAssignments,[]);assert.equal(M.split(r.state,request(),options).repeated,true);assert.throws(()=>M.split(r.state,{...request(),newName:'Andere invoer'},options),/andere verdeling/);
 const later=structuredClone(r.state);later.projects.byId.OTHER.name='Later bewerkt';const undone=M.undo(later,r.projectId);assert.deepEqual(undone.projects.byId.P,s.projects.byId.P);assert.equal(undone.projects.byId.OTHER.name,'Later bewerkt');assert.equal(undone.projects.byId[r.projectId],undefined);
});
test('department and task budgets are each conserved, without copying schedules, history, resource access or invitations',()=>{
 const s=state();s.projects.byId.P.deptHours={D:100};s.projects.deptHours=[{id:'H',projectId:'P',deptId:'D',hours:100}];s.ganttV2.byProject.P={rows:[{id:'T',name:'Uitwerken',department:'D',type:'task',hoursMode:'manual',manualHours:100,hours:100,notes:'Bronnotitie',resourceId:'EMPLOYEE'}],sched:{},revisions:[{id:'R',snapshot:{rows:[{id:'OLD'}]}}]};
 const r=M.split(s,request([{key:'task:T',hours:40}]),options),child=r.state.projects.byId[r.projectId],model=r.state.ganttV2.byProject[r.projectId];
 assert.equal(r.state.projects.byId.P.deptHours.D,60);assert.equal(child.deptHours.D,40);assert.equal(r.state.projects.deptHours.reduce((n,h)=>n+h.hours,0),100);assert.equal(r.state.ganttV2.byProject.P.rows[0].manualHours,60);assert.equal(model.rows[0].manualHours,40);assert.equal(model.rows[0].unscheduled,true);assert.equal(model.rows[0].resourceId,undefined);assert.deepEqual(model.sched,{});assert.deepEqual(model.revisions,[]);assert.deepEqual(r.state.ganttV2.byProject.P.revisions,s.ganttV2.byProject.P.revisions);assert.equal(r.state.portalInvites,undefined);assert.equal(child.projectMembers,undefined);
 assert.deepEqual(M.undo(r.state,r.projectId),s);
});
test('already planned or started work stays at the source, only the compatible open remainder is divisible',()=>{
 const s=state();s.ganttV2.byProject.P={rows:[{id:'T',name:'Begonnen',department:'(Geen)',hoursMode:'manual',manualHours:40,progress:25}],sched:{T:{start:'2026-12-14',end:'2026-12-18'}},revisions:[{id:'HISTORY'}]};s.planningAssignments=[{id:'A',projectId:'P',ganttTaskId:'T',date:'2026-12-14',hours:40}];
 const r=M.split(s,request(),options);assert.equal(r.state.projects.byId.P.needHours,60);assert.deepEqual(r.state.planningAssignments,s.planningAssignments);assert.deepEqual(r.state.ganttV2.byProject.P,s.ganttV2.byProject.P);assert.throws(()=>M.split(s,request([{key:'budget:',hours:61}]),options),/beschikbare open werk/);assert.throws(()=>M.split(s,request([{key:'task:T',hours:1}]),options),/beschikbare open werk/);
});
test('unknown budgets, duplicates, negative or excessive amounts and changed records fail without partial changes',()=>{
 for(const amount of [0,-1,101,null]){const s=state(),before=JSON.stringify(s);assert.throws(()=>M.split(s,request([{key:'budget:',hours:amount}]),options));assert.equal(JSON.stringify(s),before);}
 const s=state();delete s.projects.byId.P.needHours;assert.throws(()=>M.split(s,request(),options),/onbekende uren/);
 const r=M.split(state(),request(),options);r.state.projects.byId[r.projectId].name='Later veranderd';assert.throws(()=>M.undo(r.state,r.projectId),/later gewijzigd/);
 assert.throws(()=>M.split(state(),{...request(),newNumber:'101'},options),/al in gebruik/);
});
test('six-decimal source precision and unrelated department row order survive a split and its undo',()=>{
 const s=state();s.projects.byId.P.needHours=100.123456;s.projects.deptHours=[{id:'H',projectId:'P',deptId:'D',hours:100.123456},{id:'OTHER-H',projectId:'OTHER',deptId:'D',hours:20}];
 const r=M.split(s,request([{key:'budget:D',hours:40.000001}]),options);assert.equal(r.state.projects.byId.P.needHours,60.123455);assert.equal(r.state.projects.byId[r.projectId].needHours,40.000001);assert.deepEqual(M.undo(r.state,r.projectId),s);
});
test('editing a new task, adding notes in another module or creating a dated booking blocks automatic undo',()=>{
 const initial=state();initial.ganttV2.byProject.P={rows:[{id:'T',name:'Open',department:'(Geen)',hoursMode:'manual',manualHours:100,hours:100}],sched:{}};
 const r=M.split(initial,request([{key:'task:T',hours:40}]),options);const changed=structuredClone(r.state);changed.ganttV2.byProject[r.projectId].rows[0].name='Later gewijzigd';assert.throws(()=>M.undo(changed,r.projectId),/later gewijzigd/);
 const notes=structuredClone(r.state);notes.projectOverview={notesByProject:{[r.projectId]:'Nieuwe notitie'}};assert.throws(()=>M.undo(notes,r.projectId),/niet meer veilig/);
 const planned=structuredClone(r.state);planned.planningAssignments.push({id:'A',projectId:r.projectId,date:'2026-12-18',hours:8});assert.throws(()=>M.undo(planned,r.projectId),/niet meer veilig/);
});
test('empty department projections do not override the unallocated budget, including after normal browser hydration',async()=>{
 const {browserStoreHarness}=await import('../helpers/browser-store-vm.mjs');
 const s=state();s.settings={tables:{departments:[{id:'D',name:'Montage'}]}};
 const {state:hydrated,CWS}=await browserStoreHarness(s);assert.deepEqual(JSON.parse(JSON.stringify(hydrated.projects.byId.P.deptHours)),{D:0});
 const r=M.split(hydrated,request(),options);assert.equal(r.state.projects.byId.P.needHours,60);assert.equal(r.state.projects.byId[r.projectId].needHours,40);
 const after=CWS.normalizeState(structuredClone(r.state));assert.equal(M.sourceProof(after,'P'),M.sourceProof(r.state,'P'));assert.equal(M.sourceProof(after,r.projectId),M.sourceProof(r.state,r.projectId));
 const undone=M.undo(after,r.projectId);assert.equal(undone.projects.byId.P.needHours,100);assert.deepEqual(undone.projects.byId.P.deptHours,{D:0});
});
test('stable source identities remain exact and malformed IDs or nonnumeric hours are rejected',()=>{
 const s=state();s.projects.byId[' P ']={id:' P ',nr:'SPACE',name:'Exact identity',needHours:50};s.projects.order.push(' P ');
 const r=M.split(s,{...request(),sourceProjectId:' P '},options);assert.equal(r.state.projects.byId.P.needHours,100);assert.equal(r.state.projects.byId[' P '].needHours,10);
 for(const change of [{operationId:1234567890123456},{sourceProjectId:{id:'P'}},{newName:{}},{newNumber:99},{description:[]}])assert.throws(()=>M.normalized({...request(),...change}),e=>e.code==='SPLIT_INVALID');
 for(const value of [true,false,{},[], ' ', '0x10','1e2'])assert.throws(()=>M.normalized(request([{key:'budget:',hours:value}])),e=>e.code==='SPLIT_AMOUNT');
 assert.throws(()=>M.normalized(request([{key:{id:'budget:'},hours:40}])),e=>e.code==='SPLIT_AMOUNT');
});
