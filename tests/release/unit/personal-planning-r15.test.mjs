import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';

const source=readFileSync('js/core/personal-planning.js','utf8');
const identity={companyId:'A',email:'team@example.test'};
function frame(storage,user=identity,language='nl'){
  const document={hidden:false,getElementById:()=>null,createElementNS:()=>node(),createElement:()=>node()};
  const buttons={},warnings=[];
  function node(){
    return {
      dataset:{},setAttribute(){},closest:()=>null,
      append(child){if(child.dataset?.personal)buttons[child.dataset.personal]=child;}
    };
  }
  const window={CWSCompany:{get:()=>user},CWS:{getCurrentUser:()=>user},CWSLocale:{get:()=>language},
    addEventListener(){},UI:{toast:msg=>warnings.push(msg)}};
  vm.runInNewContext(source,{window,parent:window,document,localStorage:{
    getItem:key=>storage.get(key),setItem:(key,raw)=>storage.set(key,raw),removeItem:key=>storage.delete(key)
  }});
  const api=window.CWSPersonalPlanning;
  function show(model,st={},extra={}){
    api.prepare({st,pid:'A',model,scheduleMap:{},viewing:true,render(){},clear(){},...extra});
    api.controls(node());
  }
  function tap(name){buttons[name].onclick({stopPropagation(){}});}
  return {api,buttons,warnings,show,tap,document};
}

test('My work uses active matching employees, project-scoped bookings and owners, never other projects or cancelled work',()=>{
  const {show,tap,api,buttons}=frame(new Map(),identity,'de');
  const st={
    settings:{tables:{employees:[{id:'p',email:' Team@Example.test '},{id:'old',active:false,email:identity.email}]}},
    planningAssignments:[
      {projectId:'A',ganttTaskId:'booking',date:'2026-12-17',employeeIds:['p']},
      {projectId:'A',ganttTaskId:'cancelled',employeeIds:['p'],status:'geannuleerd'},
      {projectId:'B',ganttTaskId:'unrelated',employeeIds:['p']},
      {projectId:'A',workItemId:'T:A:viaBoard',employeeIds:['p']}
    ],
    projects:{byId:{A:{planWork:{byId:{'T:A:lead':{ownerIds:['p']}}}}}}
  };
  const rows=[{id:'direct',resourceId:'p'},{id:'team',employeeIds:['p']},{id:'booking'},{id:'cancelled'},
    {id:'old',resourceId:'old'},{id:'unrelated'},{id:'lead'},{id:'viaBoard'}];
  show({rows},st);
  assert.equal(buttons.mine.textContent,'Meine Arbeit');
  tap('mine');
  assert.deepEqual(rows.filter(api.matches).map(r=>r.id),['direct','team','booking','lead','viaBoard']);
  assert.deepEqual([...api.agendaDays(rows[2])],['2026-12-17']);
  assert.equal(api.agendaDays(rows[0]),undefined);
  show({rows,_revision:{revNo:1}},st);
  tap('mine');
  assert.deepEqual(rows.filter(api.matches).map(r=>r.id),['direct','team']);
  api.reset();
  assert.ok(rows.every(api.matches));
});
test('Visit snapshots distinguish company, account, hidden and historical views and later changes to live task documents',()=>{
  const storage=new Map(), first=frame(storage), rows=[{id:'X',notes:'private note',taskFileIds:['asset-a']},{id:'Y'}];
  first.show({rows});
  assert.equal(first.buttons.changes,undefined);
  first.tap('favorite');
  const next=frame(storage,identity,'en'), changed=[{...rows[0],taskFileIds:['asset-b']},rows[1],{id:'Z'}];
  assert.deepEqual([...next.api.sort(['B','A'])],['A','B']);
  for (const user of [{...identity,companyId:'other'},{...identity,email:'another@example.test'}]){
    const other=frame(storage,user);
    other.show({rows:changed});
    assert.equal(other.buttons.changes,undefined);
    assert.deepEqual([...other.api.sort(['B','A'])],['B','A']);
  }
  const hidden=frame(storage);
  hidden.document.hidden=true;
  hidden.show({rows:changed});
  frame(storage).show({rows:changed,_revision:{revNo:1}});
  frame(storage).show({rows:changed,_previewOnly:true});
  next.show({rows:changed});
  assert.equal(next.buttons.changes.textContent,'Changed · 2');
  next.tap('changes');
  assert.deepEqual(changed.filter(next.api.matches).map(r=>r.id),['X','Z']);
  next.show({rows:changed});
  assert.ok(next.api.active());
  const later=frame(storage);
  later.show({rows:changed});
  assert.equal(later.buttons.changes,undefined);
  assert.doesNotMatch(JSON.stringify([...storage]),/private note|asset-[ab]|example\.test/);
});
test('No fallback to another employee, support account or stale local selection',()=>{
  const storage=new Map();
  const view=frame(storage,{...identity,resourceId:'other'});
  view.show({rows:[{id:'X',resourceId:'other'}]},{settings:{tables:{employees:[{id:'other',email:'other@example.test'}]}}});
  view.tap('mine');
  assert.equal(view.warnings.length,1);
  assert.equal(view.api.active(),false);
  for(const user of [{...identity,supportReadOnly:true},{...identity,supportSession:{id:'s'}},{...identity,email:''}]){
    const support=frame(storage,user);
    support.show({rows:[]});
    assert.equal(support.buttons.favorite,undefined);
    assert.equal(support.buttons.mine,undefined);
  }
});
