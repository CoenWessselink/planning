import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const context=vm.createContext({});
vm.runInContext(fs.readFileSync(new URL('../../../js/core/project_lifecycle_model.js',import.meta.url),'utf8'),context);
const model=context.CWS_ProjectLifecycleModel;
const clone=value=>JSON.parse(JSON.stringify(value));
function fixture(){return {
  projects:{order:['P1','P2'],byId:{P1:{id:'P1',nr:'101',name:'First',deptHours:{Steel:8}},P2:{id:'P2',nr:'102',name:'Second'}},deptHours:[{id:'H1',projectId:'P1',deptId:'Steel',hours:8},{id:'H2',projectId:'P2',deptId:'Steel',hours:4}]},
  ganttV2:{byProject:{P1:{rows:[{id:'T1',type:'task',name:'Beam',hours:8}],sched:{T1:{start:'2026-12-01',end:'2026-12-01'}},revisions:[{id:'REV1',snapshot:{rows:[{id:'T1'}]}}]},P2:{rows:[{id:'T2',type:'task',hours:4}],sched:{T2:{start:'2026-12-02',end:'2026-12-02'}}}},expanded:{}},
  tasks:{byProject:{P1:{phases:[{id:'PH1',tasks:[{id:'T1',hours:8}]}]},P2:{phases:[]}}},
  planningAssignments:[{id:'PA1',projectId:'P1',hours:8,employeeIds:['R1']},{id:'PA2',projectId:'P2',hours:4}],
  allocations:{byWeek:{'2026-W49':[{id:'A1',projectId:'P1',hours:8},{id:'A2',projectId:'P2',hours:4}],'2026-W49@A':[{id:'AS1',projectId:'P1',hours:9}]}},
  projectPlanning:{byWeek:{'2026-W49':[{id:'PP1',projectId:'P1',note:'Keep note'}]}},
  transport:{trips:[{id:'TR1',projectId:'P1',date:'2026-12-01'},{id:'TR2',projectId:'P2',date:'2026-12-02'}],vehicles:[{id:'V1'}]},
  planbord:{byDeptWeek:{'Steel|2026-W49':{cols:[{id:'d1'}],rows:[{id:'PB1',projectId:'P1',cells:{d1:'Linked note'}},{id:'FREE',cells:{d1:'Independent resource note'}}]}}},
  projectOverview:{notesByProject:{P1:'Note'},statusByProject:{P1:'Approved'},progressByProject:{P1:50},feedbackByProject:{P1:{message:'Retain feedback'}},updatedAtByProject:{P1:'2026-12-01T10:00:00Z'},taskProgressHistory:[{id:'PROG1',projectId:'P1',taskId:'T1',pct:50},{id:'PROG2',projectId:'P2',taskId:'T2',pct:25}]},
  ui:{activeProjectId:'P1',lastProjectId:'P1'},settings:{tables:{departments:[{id:'Steel'}]}},resources:{order:['R1'],byId:{R1:{id:'R1'}}}
};}

test('removing a project preserves every linked record in recovery data',()=>{
  const state=fixture(), before=clone(state);model.remove(state,'P1','admin@example.test');
  assert.equal(state.projects.byId.P1,undefined);assert.deepEqual(clone(state.projects.order),['P2']);
  assert.equal(state.ganttV2.byProject.P1,undefined);assert.equal(state.planningAssignments.length,1);
  assert.equal(state.allocations.byWeek['2026-W49@A'].length,0);
  assert.deepEqual(clone(state.transport.vehicles),before.transport.vehicles);
  assert.equal(state.planbord.byDeptWeek['Steel|2026-W49'].rows[0].id,'FREE');
  assert.equal(state.projectOverview.progressByProject.P1,undefined);
  assert.equal(state.projectOverview.feedbackByProject.P1,undefined);
  assert.equal(state.projectOverview.updatedAtByProject.P1,undefined);
  assert.equal(state.projectOverview.taskProgressHistory.length,1);
  assert.equal(model.isRecoverableRemoval(before,state),true);
  model.restore(state,'P1');
  for(const key of ['projects','ganttV2','tasks','planningAssignments','allocations','projectPlanning','transport','planbord','projectOverview','settings','resources']){
    // Array order of remaining rows may differ after reinsertion; compare by stable record content.
    const canonical=value=>Array.isArray(value)?value.map(canonical).sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b))):value&&typeof value==='object'?Object.fromEntries(Object.keys(value).sort().map(k=>[k,canonical(value[k])])):value;
    assert.deepEqual(canonical(clone(state[key])),canonical(before[key]),`roundtrip lost ${key}`);
  }
  assert.equal(state.projectTrash.P1,undefined);
});
test('recoverable deletion cannot excuse a missing task in another project',()=>{
  const before=fixture(), next=clone(before);model.remove(next,'P1');next.ganttV2.byProject.P2.rows=[];
  assert.equal(model.isRecoverableRemoval(before,next),false);
});
test('recovery proof requires exact saved task and project data',()=>{
  const before=fixture(), next=clone(before);model.remove(next,'P1');
  next.projectTrash.P1.members.find(m=>m.path.join('.')==='ganttV2.byProject.P1').value.rows[0].hours=0;
  assert.equal(model.isRecoverableRemoval(before,next),false);
  const other=clone(before);model.remove(other,'P1');delete other.projectTrash.P1.project.deptHours;
  assert.equal(model.isRecoverableRemoval(before,other),false);
});
test('restoring refuses project number collisions without changing active data',()=>{
  const state=fixture();model.remove(state,'P1');state.projects.byId.P2.nr='101';const before=JSON.stringify(state);
  assert.throws(()=>model.restore(state,'P1'),/projectnummer/i);assert.equal(JSON.stringify(state),before);
});
test('restoring rejects unsafe or unrelated member paths before any mutation',()=>{
  for(const path of [['__proto__','polluted'],['constructor','prototype','polluted'],['settings','tables','departments'],['ganttV2','byProject','P2']]){
    const state=fixture();model.remove(state,'P1');state.projectTrash.P1.members.push({kind:'object',path,value:{polluted:true}});
    const before=JSON.stringify(state);
    try{
      assert.throws(()=>model.restore(state,'P1'),undefined,`unsafe restore allowed ${path.join('.')}`);
      assert.equal(JSON.stringify(state),before);assert.equal({}.polluted,undefined);
    }finally{delete Object.prototype.polluted;}
  }
});
test('restoring rejects row identity collisions rather than duplicating IDs',()=>{
  const state=fixture();model.remove(state,'P1');state.planningAssignments.push({id:'PA1',projectId:'P2',hours:99});const before=JSON.stringify(state);
  assert.throws(()=>model.restore(state,'P1'));assert.equal(JSON.stringify(state),before);
});

test('R15 restore lasts exactly thirty days, including the boundary and expiry compacting',()=>{
  const state=fixture();model.remove(state,'P1');
  const record=state.projectTrash.P1,at=Date.parse(record.deletedAt)+30*86400000;
  assert.equal(model.deadline(record),at);
  assert.equal(model.available(record,'P1',at-1),true);
  assert.equal(model.available(record,'P1',at),false);
  assert.equal(model.expireCopies(state,at-1),false);
  assert.equal(model.expireCopies(state,at),true);
  assert.deepEqual(clone(state.projectTrash.P1),{id:'P1',deletedAt:record.deletedAt,expired:true});
  assert.equal(model.expireCopies(state,at+1),false);
  assert.equal(model.recoverableProjectCount(state),0);
  assert.equal(model.expiredSince(state,record.deletedAt),1);
  assert.equal(model.expiredSince(state,new Date(at).toISOString()),0);
  assert.throws(()=>model.restore(state,'P1'),/30 dagen/);
  assert.equal(state.projects.byId.P1,undefined);
  assert.equal(state.projects.byId.P2.name,'Second');
});

test('R15 legacy recovery copies receive a grace period while stale copies cannot restore',()=>{
  const state=fixture();model.remove(state,'P1');
  const record=state.projectTrash.P1;
  record.deletedAt='2020-06-01T00:00:00Z';
  assert.throws(()=>model.restore(state,'P1'),/30 dagen/);
  assert.equal(model.isRecoverableRemoval(fixture(),state),false);
  delete record.retentionDays;
  assert.equal(model.available(record,'P1',Date.parse('2026-12-22T00:00:00Z')),true);
  assert.equal(model.available(record,'P1',Date.parse('2027-01-22T00:00:00Z')),false);
  record.deletedAt='invalid';
  assert.equal(model.available(record,'P1'),false);
});

test('R15 impact counts deduplicated resources and live task hours, without phase/budget duplication',()=>{
  const state=fixture();
  state.ganttV2.byProject.P1.rows.unshift({type:'summary',id:'S',hours:250});
  state.ganttV2.byProject.P1.rows[1].resourceId='R1';
  state.planningAssignments[0].resourceBookings=[{resourceId:'R2'},{resourceId:'R2'}];
  state.planningAssignments[1].employeeIds=['R1'];
  state.allocations.byWeek['2026-W49'][0].resId='R2';
  state.transport.trips[0].vehicleId='V1';
  const user={role:'planner',accessScope:'company'};
  const c=vm.createContext({CWS_ProjectLifecycleModel:model,CWSL:{get:()=>'nl',locale:()=>'nl-NL'},window:{},
    CWS:{getCurrentUser:()=>user,getState:()=>state,hasPermission:()=>true,gantt:{dailyFacts:()=>[
      {projectId:'P1',hours:8.5},{projectId:'P2',hours:1},{projectId:'HIDDEN',hours:40}
    ]}}});
  vm.runInContext(fs.readFileSync(new URL('../../../js/core/project_lifecycle.js',import.meta.url),'utf8'),c);
  const projects=c.CWS.projects;
  const details=projects.deletionDetails(['P1','P2'].map(id=>({id,impact:projects.impact(id)})));
  assert.match(details,/Taken · 2/);assert.match(details,/Gekoppelde resources · 3/);
  assert.match(details,/Ingeplande uren · 9,5/);assert.match(details,/30 dagen/);
  model.remove(state,'P1');assert.equal(projects.deleted().length,1);
  user.accessScope='projects';
  assert.equal(projects.deleted().length,0);assert.equal(projects.restore('P1').ok,false);
  assert.equal(projects.impact('P2'),null);
});
