import test from 'node:test';
import assert from 'node:assert/strict';
import '../../../js/core/gantt-hierarchy.js';

const H = globalThis.CWS_GanttHierarchy;
const copy = value => JSON.parse(JSON.stringify(value));
const row = (id, extra={}) => ({id,name:id,type:'task',level:0,parent:'',department:'D1',...extra});
const schedule = (start='2026-12-01',end='2026-12-03') => ({start,end,workdays:3,explicitRange:true});
const ids = model => model.rows.map(item=>item.id);
const find = (model,id) => model.rows.find(item=>item.id===id);
const apply = (model,action,selected,options) => {const result=H.apply(model,action,selected,options);assert.equal(result.ok,true,result.errors.join(' '));return result;};
const fixture = () => ({rows:[row('A',{hoursMode:'manual',manualHours:40,hours:40,dailyHours:{'2026-12-02':0},why:'Controle',resourceId:'R1'}),row('B',{hoursMode:'manual',manualHours:8,hours:8,predecessor:'AFS+1'}),row('C',{manualHours:4,hours:4})],sched:{A:schedule(),B:schedule('2026-12-04','2026-12-04'),C:schedule('2026-12-07','2026-12-07')},revisions:[{id:'rev-1',snapshot:{rows:[]}}],custom:{budget:640}});

test('indent preserves actual work, IDs, daily corrections and dates inside an automatic phase',()=>{
  const model=fixture(),before=copy(model),result=apply(model,'indent',['B']),next=result.model;
  assert.deepEqual(model,before,'the source is immutable and safe for undo');
  assert.deepEqual(ids(next),['A-F1','A','B','C']);
  assert.deepEqual(result.selectedIds,['B']);
  assert.equal(find(next,'A-F1').type,'summary');
  assert.deepEqual(find(next,'A'),{...before.rows[0],name:'A – eigen werk',level:1,parent:'A-F1'});
  assert.deepEqual(find(next,'B'),{...before.rows[1],level:1,parent:'A-F1'});
  for(const id of ['A','B','C'])assert.deepEqual(next.sched[id],before.sched[id]);
  assert.equal(next.sched['A-F1'].start,'2026-12-01');assert.equal(next.sched['A-F1'].end,'2026-12-04');
  assert.equal(next.rows.filter(item=>item.type==='task').reduce((n,item)=>n+item.hours,0),52);
  assert.deepEqual(next.revisions,before.revisions);assert.deepEqual(next.custom,before.custom);
});

test('outdent restores retained work with its current edits, no snapshot reset',()=>{
  const original=fixture(),grouped=apply(original,'indent',['B']).model;
  Object.assign(find(grouped,'A'),{manualHours:44,hours:44,feedback:'Gewijzigd',name:'Productie aangepast'});
  grouped.sched.A.end='2026-12-04';
  const next=apply(grouped,'outdent',['B']).model;
  assert.deepEqual(ids(next),['A','B','C']);
  assert.equal(find(next,'A').name,'Productie aangepast');assert.equal(find(next,'A').hours,44);
  assert.equal(find(next,'A').feedback,'Gewijzigd');assert.equal(next.sched.A.end,'2026-12-04');
  assert.equal(find(next,'A').parent,'');assert.equal(find(next,'A').level,0);
  assert.equal(next.sched['A-F1'],undefined);
});

test('a blank grouping task becomes a phase directly and becomes a task again when emptied',()=>{
  const model={rows:[row('PH',{_displayNo:1}),row('T',{hours:8})],sched:{T:schedule()}};
  let next=apply(model,'indent',['T']).model;
  assert.deepEqual(ids(next),['PH','T']);assert.equal(find(next,'PH').type,'summary');
  find(next,'PH').name='Nieuwe naam';
  next=apply(next,'outdent',['T']).model;
  assert.equal(find(next,'PH').type,'task');assert.equal(find(next,'PH').name,'Nieuwe naam');
  assert.equal(find(next,'PH')._cwsHierarchy,undefined);assert.equal(next.sched.PH,undefined);
});

test('inbound dependencies preserve a blank predecessor as an original work task',()=>{
  const model={rows:[row('A'),row('B',{predecessor:'ASS'})],sched:{B:schedule()}};
  const next=apply(model,'indent',['B']).model;
  assert.deepEqual(ids(next),['A-F1','A','B']);assert.equal(find(next,'B').predecessor,'ASS');
  assert.equal(find(next,'A').type,'task');
});

test('automatic or scheduled zero work and unknown source metadata survive phase creation',()=>{
  for(const extra of [{hoursMode:'auto',hours:0},{dailyHours:{'2026-12-01':0}},{sourceIdentity:'original-identity'}]){
    const model={rows:[row('A',extra),row('B')],sched:{}};
    const next=apply(model,'indent',['B']).model;
    assert.deepEqual(ids(next),['A-F1','A','B']);
    for(const [key,value]of Object.entries(extra))assert.deepEqual(find(next,'A')[key],value);
  }
  const model={rows:[row('A'),row('B')],sched:{A:schedule()}};
  assert.equal(apply(model,'indent',['B'],{hasOwnWork:()=>false}).model.rows[1].id,'A');
});

test('the previous sibling is the indent target, never its final visible descendant',()=>{
  let model=apply(fixture(),'indent',['B']).model;
  model=apply(model,'indent',['C']).model;
  assert.deepEqual(ids(model),['A-F1','A','B','C']);
  assert.equal(find(model,'C').parent,'A-F1');assert.equal(find(model,'C').level,1);
});

test('outdent inserts after the whole former phase and leaves the other children inside',()=>{
  let model=apply(fixture(),'indent',['B','C']).model;
  model.rows.push(row('D'));model.sched.D=schedule();
  const next=apply(model,'outdent',['B']).model;
  assert.deepEqual(ids(next),['A-F1','A','C','B','D']);
  assert.equal(find(next,'B').parent,'');assert.equal(find(next,'C').parent,'A-F1');
});

test('outdenting retained work restores its label without overwriting a user edit',()=>{
  for(const renamed of [false,true]){
    const grouped=apply(fixture(),'indent',['B']).model;
    if(renamed)find(grouped,'A').name='Handmatig aangepast';
    const next=apply(grouped,'outdent',['A']).model;
    assert.equal(find(next,'A').name,renamed?'Handmatig aangepast':'A');
    assert.deepEqual(ids(next),['A-F1','B','A','C']);
  }
});

test('outdenting all children removes the synthetic wrapper and preserves every original task',()=>{
  const grouped=apply(fixture(),'indent',['B']).model,next=apply(grouped,'outdent',['A','B']).model;
  assert.deepEqual(ids(next),['A','B','C']);assert.equal(find(next,'A').name,'A');
  for(const item of next.rows)assert.equal(item.parent,'');
});

function nested(){return {rows:[row('P',{type:'summary'}),row('A',{level:1,parent:'P',hours:2}),row('Q',{type:'summary',level:1,parent:'P'}),row('B',{level:2,parent:'Q',hours:3}),row('C',{level:2,parent:'Q',hours:4,predecessor:'BFS'}),row('D',{level:1,parent:'P',hours:1}),row('END')],sched:{A:schedule(),B:schedule(),C:schedule(),D:schedule(),END:schedule()}};}

test('phase up/down and moveBefore move the full nested block without changing task schedules',()=>{
  const model=nested(),up=apply(model,'up',['Q']).model;
  assert.deepEqual(ids(up),['P','Q','B','C','A','D','END']);
  for(const [id,sc]of Object.entries(model.sched))assert.deepEqual(up.sched[id],sc);
  const back=apply(up,'down',['Q']).model;assert.deepEqual(ids(back),ids(model));
  const before=apply(model,'moveBefore',['D'],{targetId:'Q'}).model;assert.deepEqual(ids(before),['P','A','D','Q','B','C','END']);
  const root=apply(model,'outdent',['Q']).model;assert.deepEqual(ids(root),['P','A','D','Q','B','C','END']);
  assert.equal(find(root,'Q').level,0);assert.equal(find(root,'B').level,1);assert.equal(find(root,'B').parent,'Q');
});

test('disjoint multi-selection moves in order and selected descendants are not moved twice',()=>{
  const model={rows:['A','B','C','D','E'].map(id=>row(id)),sched:{}};
  assert.deepEqual(ids(apply(model,'up',['B','D']).model),['B','A','D','C','E']);
  assert.deepEqual(ids(apply(model,'down',['B','D']).model),['A','C','B','E','D']);
  assert.deepEqual(ids(apply(model,'up',['A','C']).model),['A','C','B','D','E']);
  const grouped=apply(model,'indent',['B','D']).model;
  assert.deepEqual(ids(grouped),['A','B','D','C','E']);assert.equal(find(grouped,'B').parent,'A');assert.equal(find(grouped,'D').parent,'A');
  const selected=H.inspect(nested(),['Q','B','C']);assert.deepEqual(selected.selectedIds,['Q']);assert.equal(selected.count,3);
});

test('cross-parent hierarchy moves are refused while deleting separate selected blocks is atomic',()=>{
  const model=nested(),before=copy(model);
  for(const action of ['indent','outdent','up','down'])assert.equal(H.apply(model,action,['A','B']).ok,false);
  const next=apply(model,'delete',['A','Q','B']).model;
  assert.deepEqual(ids(next),['P','D','END']);for(const id of ['A','Q','B','C'])assert.equal(next.sched[id],undefined);
  assert.deepEqual(model,before);
});

test('duplicate remaps the entire subtree and its dependency aliases, keeping external predecessors',()=>{
  const model=nested();Object.assign(find(model,'B'),{predecessor:'ASS-1',predecessors:'ASS-1',dailyHours:{'2026-12-02':5}});
  Object.assign(find(model,'C'),{predecessors:'BFF+2',dependency:'BSS',dependenciesText:'BSF-1'});
  model.dependencies=[{id:'E1',from:'B',to:'C',relation:'FF'},{id:'E2',sourceId:'A',targetId:'B'},{id:'E3',source:'C',target:'D'}];
  const result=apply(model,'duplicate',['Q']),next=result.model;
  assert.deepEqual(ids(next),['P','A','Q','B','C','Q-K1','B-K1','C-K1','D','END']);
  assert.equal(find(next,'C-K1').predecessor,'B-K1FS');assert.equal(find(next,'C-K1').predecessors,'B-K1FF+2');
  assert.equal(find(next,'C-K1').dependency,'B-K1SS');assert.equal(find(next,'C-K1').dependenciesText,'B-K1SF-1');
  assert.equal(find(next,'B-K1').predecessor,'ASS-1');assert.equal(find(next,'B-K1').parent,'Q-K1');
  assert.deepEqual(find(next,'B-K1').dailyHours,{'2026-12-02':5});assert.deepEqual(next.sched['B-K1'],model.sched.B);
  assert.equal(next.dependencies.length,5);assert.deepEqual(next.dependencies[3],{id:'E1-K1',from:'B-K1',to:'C-K1',relation:'FF'});
  assert.deepEqual(next.dependencies[4],{id:'E2-K1',sourceId:'A',targetId:'B-K1'});
  assert.deepEqual(result.selectedIds,['Q-K1']);
});

test('copying an automatic phase preserves independent restoration metadata',()=>{
  const grouped=apply(fixture(),'indent',['B']).model;
  let next=apply(grouped,'duplicate',['A-F1']).model;
  assert.equal(find(next,'A-F1-K1')._cwsHierarchy.retainedWorkId,'A-K1');
  next=apply(next,'outdent',['B-K1']).model;
  assert.equal(find(next,'A-F1-K1'),undefined);assert.equal(find(next,'A-K1').name,'A kopie');
  assert.equal(find(next,'A-F1').type,'summary');assert.equal(find(next,'B').parent,'A-F1');
});

test('delete cleans all dependency aliases and edges and leaves unrelated references byte-for-byte intact',()=>{
  const model=nested();Object.assign(find(model,'D'),{predecessor:'BFS;ASS-1',predecessors:'CFF+2',dependency:'BSS',dependenciesText:'BSF-1'});
  find(model,'END').predecessor='ASS-1, DFS';
  model.dependencies=[{from:'B',to:'D'},{from:'A',to:'D'}];
  const next=apply(model,'delete',['Q']).model;
  assert.equal(find(next,'D').predecessor,'ASS-1');assert.equal(find(next,'D').predecessors,'');
  assert.equal(find(next,'D').dependency,'');assert.equal(find(next,'D').dependenciesText,'');
  assert.equal(find(next,'END').predecessor,'ASS-1, DFS');assert.deepEqual(next.dependencies,[{from:'A',to:'D'}]);
});

test('explicit makePhase persists and toTask safely restores a single retained work task',()=>{
  const original=fixture(),phase=apply(original,'makePhase',['A']).model;
  assert.equal(find(phase,'A-F1')._cwsHierarchy.automatic,false);
  const edited=copy(phase);find(edited,'A-F1').name='Productie';
  const restored=apply(edited,'toTask',['A-F1']);
  assert.deepEqual(ids(restored.model),['A','B','C']);assert.equal(find(restored.model,'A').name,'Productie');
  assert.deepEqual(restored.selectedIds,['A']);
  assert.equal(H.apply(nested(),'toTask',['P']).ok,false);
});

test('a deliberately empty manual wrapper converts to a task without deleting the row',()=>{
  let model=apply(fixture(),'makePhase',['A']).model;
  model=apply(model,'delete',['A']).model;
  assert.equal(find(model,'A-F1').type,'summary');
  const result=apply(model,'toTask',['A-F1']);
  assert.equal(find(result.model,'A-F1').type,'task');assert.deepEqual(result.selectedIds,['A-F1']);
});

test('an original empty schedule object survives direct phase conversion and restoration',()=>{
  let model={rows:[row('A'),row('B')],sched:{A:{}}};
  model=apply(model,'indent',['B']).model;
  model=apply(model,'outdent',['B']).model;
  assert.deepEqual(model.sched.A,{});
});

test('locks on selected rows, descendants, parents and swap targets disable changes',()=>{
  for(const lockId of ['P','B']){
    const model=nested();find(model,lockId).locked=true;const before=copy(model);
    for(const action of ['up','down','outdent','duplicate','delete'])assert.equal(H.apply(model,action,['Q']).ok,false,`${lockId} ${action}`);
    assert.deepEqual(model,before);
  }
  const model=nested();find(model,'A').locked=true;
  assert.equal(H.inspect(model,['Q']).actions.up.enabled,false);assert.equal(H.inspect(model,['Q']).actions.indent.enabled,false);
});

test('boundaries and stale IDs are disabled with a reason; initial root level one remains a root',()=>{
  const model={rows:[row('P',{type:'summary'}),row('T',{level:1,parent:'P'}),row('R',{level:1,parent:''})],sched:{}};
  assert.deepEqual(H.blockRange(model,'P'),[0,1]);assert.equal(H.tree(model).byId.get('R').parent,null);
  assert.equal(H.inspect(model,['P']).actions.indent.enabled,false);assert.equal(H.inspect(model,['P']).actions.up.enabled,false);
  assert.equal(H.inspect(model,['R']).actions.outdent.enabled,false);assert.equal(H.inspect(model,['R']).actions.down.enabled,false);
  assert.equal(H.apply(model,'delete',['missing']).ok,false);
  const index=H.tree(model);assert.deepEqual(H.inspect(model,['T'],{index}),H.inspect(model,['T']));
});

test('an indent introducing a summary dependency cycle is rejected atomically',()=>{
  const model={rows:[row('P',{type:'summary'}),row('A',{level:1,parent:'P'}),row('B',{predecessor:'PFS'})],sched:{A:schedule(),B:schedule()}};
  const before=copy(model),result=H.apply(model,'indent',['B']);
  assert.equal(result.ok,false);assert.match(result.errors[0],/Circulaire/);assert.deepEqual(model,before);
});

test('SS and SF summary dependencies use the earliest-start boundary like the scheduling engine',()=>{
  for(const relation of ['SS','SF']){
    const model={rows:[row('P',{type:'summary'}),row('A',{level:1,parent:'P'}),row('B',{predecessor:`P${relation}`})],sched:{A:schedule('2026-12-01','2026-12-02'),B:schedule('2026-12-03','2026-12-04')}};
    const next=apply(model,'indent',['B']).model;assert.equal(find(next,'B').parent,'P');assert.deepEqual(H.dependencyErrors(next),[]);
  }
});

test('only automatic phases collapse; manual empty phases and overlapping duration remain correct',()=>{
  const model={rows:[row('P',{type:'summary'}),row('EMPTY',{type:'summary',level:1,parent:'P'}),row('A',{level:1,parent:'P'}),row('B',{level:1,parent:'P'})],sched:{EMPTY:schedule('2026-11-02','2026-11-03'),A:schedule('2026-12-01','2026-12-03'),B:schedule('2026-12-02','2026-12-04')}};
  const next=apply(model,'up',['B'],{isWorking:()=>true}).model;
  assert.equal(find(next,'EMPTY').type,'summary');assert.deepEqual(next.sched.EMPTY,model.sched.EMPTY);assert.equal(next.sched.P.workdays,4);
  assert.equal(next.sched.P.start,'2026-12-01');assert.equal(next.sched.P.end,'2026-12-04');
  const summarized=H.summarize(model,()=>true);assert.equal(summarized.sched.P.workdays,4);assert.deepEqual(summarized.sched.A,model.sched.A);
});

test('legacy level-only phase grouping remains supported without rewriting unrelated task data',()=>{
  const model={rows:[{id:'P',name:'P',type:'summary',level:0},{id:'A',name:'A',type:'task',level:1},{id:'B',name:'B',type:'task',level:1},{id:'Q',name:'Q',type:'summary',level:0}],sched:{A:schedule(),B:schedule()}};
  const next=apply(model,'up',['B']).model;
  assert.deepEqual(ids(next),['P','B','A','Q']);assert.deepEqual(find(next,'A'),{...model.rows[1],parent:'P'});assert.deepEqual(find(next,'Q'),model.rows[3]);
  assert.deepEqual(H.blockRange(next,'P'),[0,2]);
});

test('moving legacy root level-one tasks past a level-zero phase never adopts them into that phase',()=>{
  const model={rows:[{id:'A',name:'A',type:'task',level:1},{id:'P',name:'P',type:'summary',level:0},{id:'B',name:'B',type:'task',level:1,parent:'P'},{id:'Q',name:'Q',type:'summary',level:0}],sched:{A:schedule(),B:schedule()}};
  for(const [action,selected,options]of [['down',['A'],{}],['up',['P'],{}],['moveBefore',['P'],{targetId:'A'}]]){
    const next=apply(model,action,selected,options).model,index=H.tree(next);
    assert.deepEqual(ids(next),['P','B','A','Q']);assert.deepEqual(index.roots.map(node=>node.id),['P','A','Q']);
    assert.equal(find(next,'A').parent,'');assert.equal(find(next,'A').level,0);assert.deepEqual(H.blockRange(next,'P'),[0,1]);
    const rawDescendants=[];for(let i=1;i<next.rows.length&&next.rows[i].level>next.rows[0].level;i++)rawDescendants.push(next.rows[i].id);
    assert.deepEqual(rawDescendants,['B'],'older level-based consumers must not include the moved root task in phase P');
    assert.deepEqual(find(next,'Q'),model.rows[3]);
  }
});

test('indent and outdent canonicalize touched legacy root blocks for older level-based rollups',()=>{
  const model={rows:[row('A',{level:1,hours:40}),row('B',{level:1,hours:8}),row('UNTOUCHED',{level:2})],sched:{A:schedule(),B:schedule()}};
  let next=apply(model,'indent',['B']).model;
  assert.equal(find(next,'A-F1').level,0);assert.equal(find(next,'A').level,1);assert.equal(find(next,'B').level,1);
  assert.deepEqual(find(next,'UNTOUCHED'),model.rows[2]);
  next=apply(next,'outdent',['B']).model;
  assert.equal(find(next,'A').level,0);assert.equal(find(next,'B').level,0);assert.deepEqual(find(next,'UNTOUCHED'),model.rows[2]);
});

function legacyNoncontiguous(){
  const pChildren=Array.from({length:27},(_,i)=>row(`P${i+1}`,{level:1,parent:'P',hours:i+1,sourceIdentity:`source-P${i+1}`}));
  const qChildren=Array.from({length:3},(_,i)=>row(`Q${i+1}`,{level:1,parent:'Q',hours:100+i}));
  const rows=[row('P',{type:'summary'}),...pChildren.slice(0,11),row('Q',{type:'summary'}),...pChildren.slice(11),...qChildren];
  return {rows,sched:Object.fromEntries([...pChildren,...qChildren].map(item=>[item.id,schedule()])),revisions:[{id:'HISTORY',snapshot:{rows:copy(rows)}}],custom:{keep:'exact'}};
}

test('noncontiguous explicit parents form stable DFS blocks without changing the read source or history',()=>{
  const model=legacyNoncontiguous(),before=JSON.stringify(model),index=H.tree(model);
  assert.equal(model.rows.length,32);assert.deepEqual(index.errors,[]);assert.equal(index.reordered,true);
  assert.deepEqual(index.rows.map(item=>item.id),['P',...Array.from({length:27},(_,i)=>`P${i+1}`),'Q','Q1','Q2','Q3']);
  assert.equal(index.byId.get('Q').sourceIndex,12);assert.equal(index.byId.get('Q').index,28);
  assert.deepEqual(H.blockRange(model,'P',index),[0,27]);assert.deepEqual(H.blockRange(model,'Q',index),[28,31]);
  const result=H.canonicalize(model);
  assert.equal(result.ok,true);assert.equal(result.changed,true);assert.equal(JSON.stringify(model),before);
  assert.deepEqual(result.model.rows.map(item=>item.id),index.rows.map(item=>item.id));
  for(const item of result.model.rows)assert.deepEqual(item,find(model,item.id));
  assert.deepEqual(result.model.sched,model.sched);assert.deepEqual(result.model.revisions,model.revisions);
  assert.deepEqual(result.model.custom,model.custom);assert.equal(H.canonicalize(result.model).changed,false);
});

test('operations on noncontiguous children use their recorded parent and preserve every task and schedule',()=>{
  const model=legacyNoncontiguous(),before=copy(model);
  const result=apply(model,'up',['P12']),next=result.model;
  assert.equal(result.canonicalized,true);
  assert.deepEqual(ids(next).slice(9,14),['P9','P10','P12','P11','P13']);
  assert.equal(ids(next).indexOf('Q'),28);assert.deepEqual(next.sched.P12,model.sched.P12);
  assert.deepEqual(next.revisions,model.revisions);assert.deepEqual(model,before);
  for(const item of model.rows)assert.deepEqual(find(next,item.id),item);
  const out=apply(model,'outdent',['P12']).model;
  assert.deepEqual(ids(out).slice(26,30),['P27','P12','Q','Q1']);
  assert.equal(find(out,'P12').parent,'');assert.equal(find(out,'P12').level,0);
  const rawIds=[];for(let i=1;i<out.rows.length&&out.rows[i].level>0;i++)rawIds.push(out.rows[i].id);
  assert.equal(rawIds.length,26);assert.equal(rawIds.includes('P12'),false);assert.equal(rawIds.some(id=>id.startsWith('Q')),false);
});

test('copy and delete include all distant children of their explicit phase and no children of the next phase',()=>{
  const model=legacyNoncontiguous(),duplicate=apply(model,'duplicate',['P']);
  assert.equal(Object.keys(duplicate.idMap).length,28);assert.equal(duplicate.model.rows.length,60);
  for(let i=1;i<=27;i++){
    assert.equal(find(duplicate.model,`P${i}-K1`).parent,'P-K1');assert.deepEqual(duplicate.model.sched[`P${i}-K1`],model.sched[`P${i}`]);
  }
  assert.equal(duplicate.idMap.Q,undefined);assert.equal(duplicate.idMap.Q1,undefined);
  assert.deepEqual(ids(duplicate.model).slice(-4),['Q','Q1','Q2','Q3']);
  const deleted=apply(model,'delete',['P']);assert.deepEqual(ids(deleted.model),['Q','Q1','Q2','Q3']);
  assert.equal(deleted.removedIds.length,28);assert.deepEqual(deleted.model.sched.Q1,model.sched.Q1);
  for(const item of deleted.model.rows)assert.deepEqual(item,find(model,item.id));
});

test('forward parent references and inconsistent old levels canonicalize without changing the named relationships',()=>{
  const model={rows:[row('B',{parent:'P',level:7}),row('Q',{type:'summary',level:4}),row('C',{parent:'Q',level:9}),row('P',{type:'summary',level:5}),row('A',{parent:'P',level:3})],sched:{A:schedule(),B:schedule(),C:schedule()}};
  const before=copy(model),result=H.canonicalize(model);
  assert.equal(result.ok,true);assert.deepEqual(ids(result.model),['Q','C','P','B','A']);
  assert.deepEqual(result.model.rows.map(item=>item.level),[0,1,0,1,1]);
  for(const item of result.model.rows)assert.equal(item.parent,find(model,item.id).parent);
  assert.deepEqual(model,before);assert.deepEqual(result.model.sched,before.sched);
  assert.equal(H.canonicalize(result.model).changed,false);
});

test('legacy rows lacking parent fields retain deterministic level-derived ancestry across DFS normalization',()=>{
  const model={rows:[row('P',{type:'summary'}),row('A',{parent:'P',level:1}),row('Q',{type:'summary'}),row('B',{parent:'P',level:1}),{id:'C',name:'C',type:'task',level:2}],sched:{}};
  const index=H.tree(model);assert.deepEqual(index.errors,[]);assert.equal(index.byId.get('C').parentId,'B');
  const result=H.canonicalize(model);assert.deepEqual(ids(result.model),['P','A','B','C','Q']);
  assert.equal(Object.prototype.hasOwnProperty.call(find(result.model,'C'),'parent'),false);
  assert.equal(H.tree(result.model).byId.get('C').parentId,'B');
});

test('missing parents, self-links, cycles and duplicate IDs are blocked without data loss or diagnostic loops',()=>{
  const invalids=[
    [row('A',{parent:'missing'})],
    [row('A',{parent:'A'})],
    [row('A',{parent:'B'}),row('B',{parent:'A'})],
    [row('A',{parent:'B'}),row('B',{parent:'C'}),row('C',{parent:'A'})],
    [row('A'),row('A')]
  ];
  for(const rows of invalids){
    const model={rows,sched:{A:schedule()}},before=copy(model),result=H.canonicalize(model);
    assert.equal(result.ok,false);assert.ok(result.errors.length);assert.deepEqual(result.model,model);
    const status=H.inspect(model,['A']);assert.equal(status.ok,false);
    for(const action of ['indent','outdent','up','down','duplicate','delete'])assert.equal(status.actions[action].enabled,false);
    assert.equal(H.apply(model,'delete',['A']).ok,false);assert.deepEqual(model,before);
    for(const node of H.tree(model).byId.values())assert.equal(node.parent,null);
  }
});
