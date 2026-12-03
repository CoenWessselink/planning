import test from 'node:test';
import assert from 'node:assert/strict';
import '../../../js/core/template-order.js';

const T=globalThis.CWS_TemplateOrder;
const fixture=()=>({id:'TPL',name:'Staalbouw',custom:{keep:true},phases:[
  {id:'PH1',name:'Engineering',tasks:[{id:'A',name:'Tekenen',days:4,hours:32,barShape:'capsule',resourceId:'R'},{id:'B',name:'Controle',pred:'1SS+2',hours:8},{id:'C',name:'Vrijgave',pred:'BFF-1'}]},
  {id:'PH2',name:'Productie',tasks:[{id:'D',name:'Maken',pred:'3FS',hours:40},{id:'E',name:'Inspectie',hours:4}]}
]});
const apply=(tpl,action,options)=>{const r=T.apply(tpl,action,options);assert.equal(r.ok,true,r.errors.join(' '));return r;};
const tasks=tpl=>T.flat(tpl).map(row=>row.task);

test('moving tasks preserves stable identities, original numeric dependencies, relation lag and metadata',()=>{
  const original=fixture(),before=structuredClone(original);
  const result=apply(original,'moveTask',{pi:0,from:0,to:2}).template;
  assert.deepEqual(original,before);
  assert.deepEqual(result.phases[0].tasks.map(t=>t.id),['B','C','A']);
  assert.equal(result.phases[0].tasks[0].pred,'ASS+2');
  assert.equal(result.phases[0].tasks[1].pred,'BFF-1');
  assert.equal(result.phases[0].tasks[2].pred,'');
  assert.equal(result.phases[0].tasks[2].predecessorExplicit,true);
  assert.deepEqual({...result.phases[0].tasks[2],pred:undefined,predecessor:undefined,predecessors:undefined,predecessorExplicit:undefined},{...before.phases[0].tasks[0],pred:undefined,predecessor:undefined,predecessors:undefined,predecessorExplicit:undefined});
  assert.equal(result.phases[1].tasks[0].pred,'CFS');
  assert.equal(result.phases[1].tasks[1].pred,'DFS');
  assert.deepEqual(T.dependencyErrors(result),[]);
  assert.deepEqual(T.canonicalize(result).template,result,'canonicalization is stable after saving/reloading');
});

test('moving a complete phase keeps the tasks together and cross-phase predecessors unchanged',()=>{
  const result=apply(fixture(),'movePhase',{from:1,to:0}).template;
  assert.deepEqual(result.phases.map(p=>p.id),['PH2','PH1']);
  assert.deepEqual(result.phases[0].tasks.map(t=>t.id),['D','E']);
  assert.equal(result.phases[0].tasks[0].pred,'CFS');
  assert.equal(result.phases[1].tasks[1].pred,'ASS+2');
  assert.deepEqual(T.dependencyErrors(result),[]);
});

test('deleting a populated phase removes only its dependencies and preserves all other task data',()=>{
  const source=fixture();source.phases[1].tasks[1].pred='DFS,CSS+3';
  const result=apply(source,'deletePhase',{pi:0});
  assert.deepEqual(result.removedIds,['A','B','C']);
  assert.equal(result.removedDependencyCount,2);
  assert.equal(result.template.phases.length,1);
  assert.equal(result.template.phases[0].tasks[0].pred,'');
  assert.equal(result.template.phases[0].tasks[0].predecessorExplicit,true);
  assert.equal(result.template.phases[0].tasks[1].pred,'DFS');
  assert.deepEqual(T.dependencyErrors(result.template),[]);
});

test('deleting a task never transfers its old row-number dependencies onto the next task',()=>{
  const result=apply(fixture(),'deleteTask',{pi:0,ti:0});
  assert.equal(result.template.phases[0].tasks[0].id,'B');
  assert.equal(result.template.phases[0].tasks[0].pred,'');
  assert.equal(result.template.phases[0].tasks[1].pred,'BFF-1');
  assert.equal(result.removedDependencyCount,1);
});

test('missing and repeated unreferenced legacy IDs receive unique stable IDs before reordering',()=>{
  const source={phases:[{id:'F',tasks:[{id:'T-1',name:'A'},{name:'B'}]},{id:'F',tasks:[{id:'T-1',name:'C'},{name:'D',pred:'3SS+1'}]}]};
  const next=apply(source,'movePhase',{from:1,to:0}).template,all=tasks(next);
  assert.equal(new Set([...next.phases.map(p=>p.id),...all.map(t=>t.id)]).size,6);
  assert.equal(next.phases[0].tasks[1].pred,next.phases[0].tasks[0].id+'SS+1');
  assert.deepEqual(T.canonicalize(next).template,next);
});

test('ambiguous, unknown and conflicting predecessor references block changes without mutating source',()=>{
  for(const source of [
    {phases:[{tasks:[{id:'A'},{id:'A'},{id:'B',pred:'AFS'}]}]},
    {phases:[{tasks:[{id:'A'},{id:'B',pred:'missingFS'}]}]},
    {phases:[{tasks:[{id:'A'},{id:'B'},{id:'C',pred:'AFS',predecessors:'BFS'}]}]}
  ]){
    const before=structuredClone(source),result=T.apply(source,'moveTask',{pi:0,from:0,to:1});
    assert.equal(result.ok,false);assert.deepEqual(source,before);assert.equal(result.template,source);
  }
});

test('predecessor picker permits a later row, preserves existing relation type/lag and blocks cycles',()=>{
  let tpl=apply(fixture(),'moveTask',{pi:0,from:0,to:2}).template;
  tpl=apply(tpl,'setPredecessors',{pi:0,ti:0,ids:['A']}).template;
  assert.equal(tpl.phases[0].tasks[0].pred,'ASS+2');
  const failed=T.apply(tpl,'setPredecessors',{pi:0,ti:2,ids:['B']});
  assert.equal(failed.ok,false);assert.match(failed.errors[0],/cirkel/);
  const cleared=apply(tpl,'setPredecessors',{pi:0,ti:0,ids:[]}).template;
  assert.equal(cleared.phases[0].tasks[0].pred,'');assert.equal(cleared.phases[0].tasks[0].predecessorExplicit,true);
});

test('template list ordering retains exact records and does not change a default-template pointer',()=>{
  const state={activeTaskSetId:'B',taskSets:[{id:'A',name:'A'},{id:'B',name:'B'},{id:'C',name:'C'}]},before=structuredClone(state);
  const result=T.reorder(state.taskSets,2,0);
  assert.deepEqual(result.list.map(t=>t.id),['C','A','B']);assert.deepEqual(state,before);
  assert.equal(result.list[2],state.taskSets[1]);
  assert.equal(T.reorder(state.taskSets,-1,0).ok,false);
});

test('an explicit picker edit repairs this task only, including conflicting or ambiguous aliases',()=>{
  const source={phases:[{id:'P1',tasks:[{id:'A',name:'A'},{id:'A',name:'Duplicate A'},{id:'B',name:'Repair',pred:'AFS',predecessors:'unknownFS'}]}]};
  const prepared=T.preparePredecessors(source,0,2);
  assert.equal(prepared.ok,true);assert.equal(prepared.repairRequired,true);
  const chosen=prepared.template.phases[0].tasks[1].id;
  const fixed=apply(source,'setPredecessors',{pi:0,ti:2,ids:[chosen]}).template;
  assert.equal(fixed.phases[0].tasks[2].pred,chosen+'FS');
  assert.deepEqual(T.dependencyErrors(fixed),[]);
  const broken=structuredClone(source);broken.phases[0].tasks[0].pred='still-missingFS';
  assert.equal(T.apply(broken,'setPredecessors',{pi:0,ti:2,ids:[]}).ok,false,'other invalid source references are not discarded');
});
