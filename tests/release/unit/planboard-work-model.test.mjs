import assert from 'node:assert/strict';
import test from 'node:test';
import '../../../js/core/planboard-work-model.js';
const M=globalThis.CWSPlanboardWorkModel;
function fixture(){return {projects:{order:['P','Q'],byId:{P:{id:'P',name:'Hal Noord',needHours:100,status:'In te plannen'},Q:{id:'Q',name:'Hal Zuid',needHours:null,status:'In te plannen'}}},ganttV2:{byProject:{}},planningAssignments:[],resources:{order:['JAN','MACHINE'],byId:{JAN:{id:'JAN'},MACHINE:{id:'MACHINE'}}}};}
test('an undated queue retains unknown demand and never creates a date, booking or second project',()=>{
  const before=fixture(),id=M.identity('P');let state=M.update(before,{id,projectId:'P',patch:{ownerIds:['JAN'],workStatus:'In behandeling',action:'Tekening controleren'}});
  state=M.reorder(state,{resourceId:'MACHINE',ids:[id]});const [row,unknown]=M.list(state);
  assert.equal(row.title,'Hal Noord');assert.equal(row.hours,100);assert.equal(row.workStatus,'In behandeling');assert.equal(row.planningStatus,'Nog in te plannen');assert.equal(row.start,'');assert.equal(unknown.hours,null);assert.equal(unknown.remainingHours,null);assert.deepEqual(row.resourceIds,['MACHINE']);assert.deepEqual(state.planningAssignments,[]);assert.deepEqual(state.ganttV2,before.ganttV2);assert.equal(state.projects.order.length,2);
});
test('canonical project and task names are read live while work status is independent from scheduling status',()=>{
  const state=fixture();state.ganttV2.byProject.P={rows:[{id:'A',name:'Lassen',type:'task',manualHours:40,hoursMode:'manual',department:'PR'}],sched:{A:{start:'2026-12-14',end:'2026-12-18'}}};
  const id=M.identity('P','A'),next=M.update(state,{id,projectId:'P',patch:{workStatus:'Wacht op informatie',action:'Bellen'}});next.projects.byId.P.name='Nieuwe projectnaam';next.ganttV2.byProject.P.rows[0].name='Lassen liggers';
  assert.equal(M.list(next)[0].title,'Lassen liggers');assert.equal(M.list(next)[0].projectName,'Nieuwe projectnaam');assert.equal(M.list(next)[0].workStatus,'Wacht op informatie');assert.equal(M.list(next)[0].hours,40);assert.equal(next.projects.byId.P.status,'In te plannen');
});
test('queue changes are compared with the edited metadata and stale edits leave the original intact',()=>{
  const state=fixture(),id=M.identity('P'),saved=M.update(state,{id,projectId:'P',expected:{},patch:{action:'Nieuw'}});
  assert.throws(()=>M.update(saved,{id,projectId:'P',expected:{},patch:{action:'Oud'}}),/WORK_CONFLICT/);assert.equal(M.list(saved)[0].action,'Nieuw');assert.equal(state.projects.byId.P.planWork,undefined);
});
test('a booking references the same undated work item and cannot point at a different project',()=>{
  const state=M.add(fixture(),{id:'W-ONE',projectId:'P',title:'Los werk',hours:40});state.planningAssignments.push({id:'A',projectId:'P',workItemId:'W-ONE',hours:16});M.assertLinks(state);
  const row=M.list(state).find(r=>r.id==='W-ONE');assert.equal(row.assignedHours,16);assert.equal(row.remainingHours,24);assert.equal(row.planningStatus,'Gedeeltelijk ingepland');state.planningAssignments[0].projectId='Q';assert.throws(()=>M.assertLinks(state),/WORK_LINK_INVALID/);
});
test('invalid resources, executable custom values and cross-project source IDs are rejected',()=>{
  const state=fixture(),id=M.identity('P');assert.throws(()=>M.update(state,{id,projectId:'P',patch:{ownerIds:['FOREIGN']}}),/WORK_RESOURCE_UNKNOWN/);
  assert.throws(()=>M.update(state,{id,projectId:'P',patch:{customFields:{name:{code:'run'}}}}),/WORK_INVALID/);
  state.projects.byId.P.planWork={version:1,byId:{'P:Q':{action:'Wrong source'}}};assert.throws(()=>M.validate(state),/WORK_SOURCE_MISSING/);
});
test('project remainder and work items divide the same budget rather than counting a loose item twice',()=>{
 let state=M.add(fixture(),{id:'W:ONE',projectId:'P',title:'Tekening',hours:40});
 assert.deepEqual(M.list(state).filter(r=>r.projectId==='P').map(r=>[r.id,r.hours]),[['P:P',60],['W:ONE',40]]);
 state.planningAssignments=[{id:'BOOK',projectId:'P',workItemId:'W:ONE',hours:4,date:'2026-12-14'}];const rows=M.list(state);
 assert.equal(rows.find(r=>r.id==='P:P').assignedHours,0);assert.equal(rows.find(r=>r.id==='W:ONE').allocatedHours,4);assert.equal(rows.find(r=>r.id==='W:ONE').unallocatedHours,36);
 state=M.add(state,{id:'W:UNKNOWN',projectId:'P',title:'Nog uitzoeken',hours:null});assert.equal(M.list(state).find(r=>r.id==='P:P').hours,null);
});
test('planning a work item keeps identity, reuses an existing day and leaves dates and budgets untouched',()=>{
 const state=M.add(fixture(),{id:'W:ONE',projectId:'P',title:'Tekening',hours:40}),before=JSON.stringify(state);
 assert.equal(M.planningSeed(state,'W:ONE','2026-12-14').hours,1);assert.equal(JSON.stringify(state),before);
 state.planningAssignments=[{id:'BOOK',projectId:'P',workItemId:'W:ONE',date:'2026-12-14',hours:4}];
 assert.deepEqual(M.planningSeed(state,'W:ONE','2026-12-14'),{assignmentId:'BOOK',workItemId:'W:ONE'});
 assert.equal(M.planningSeed(state,'W:ONE','2026-12-15').hours,1);assert.equal(M.planningSeed(state,'P:Q','2026-12-15').hours,null);
});
