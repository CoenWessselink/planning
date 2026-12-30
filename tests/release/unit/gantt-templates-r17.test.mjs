import test from 'node:test';
import assert from 'node:assert/strict';
import '../../../js/core/gantt-r02-engine.js';
import '../../../js/core/gantt-hierarchy.js';
import '../../../js/core/construction-dashboard.js';
import '../../../js/core/gantt-templates-r17.js';

const {build,insert,schedule,persist,loadPersonal}=globalThis.CWSTemplates17;
const working=d=>![0,6].includes(new Date(d+'T00:00:00Z').getUTCDay())&&d!=='2027-01-13';
const options={people:true,equipment:true,hours:true,anchor:'2027-01-11'};
function fixture(){
  const model={
    rows:[
      {id:'p-summary',name:'Ruwbouw',type:'summary',level:0},
      {id:'p-nested',name:'Fundering',type:'summary',level:1,parent:'p-summary'},
      {id:'p-A',name:'Uitgraven',type:'task',level:2,parent:'p-nested',department:'D',resourceId:'employee-1',hoursMode:'auto',duration:2,colorKey:'c3',barShape:'capsule'},
      {id:'p-B',name:'Grondwerk',type:'task',level:2,parent:'p-nested',resourceId:'crane-2',hours:9,duration:1,predecessor:'p-AFS+1'},
      {id:'p-C',name:'Overdracht',type:'task',level:1,parent:'p-summary',milestone:true,duration:0,predecessor:'p-nestedFS'}
    ],
    sched:{
      'p-A':{start:'2027-01-04',end:'2027-01-05',workdays:2},
      'p-B':{start:'2027-01-07',end:'2027-01-07',workdays:1},
      'p-C':{start:'2027-01-08',end:'2027-01-08',workdays:0}
    },
    revisions:[{id:'p-revision',note:'private'}]
  };
  const state={projects:{byId:{P:{id:'P'}}},resources:{byId:{'employee-1':{type:'employee'},'crane-2':{type:'machine'}}},templates:{taskSets:[{id:'foo'}]},ganttV2:{byProject:{P:model}}};
  const CWS={
    hasPermission:()=>true,getState:()=>state,
    mutate:(action,payload,fn)=>{assert.equal(action,'template_changed');fn(state);return {ok:true};},
    gantt:{taskHoursTotals:()=>({'p-A':13,'p-B':9,'p-C':0})}
  };
  return {model,state,CWS,editable:true,guest:false,ids:[],pid:'P',working,key:s=>'tenant:me:'+s,t:s=>s};
}
test('Template filters private data, remaps hierarchy and links, restarts progress and copies optional task totals',()=>{
  const c=fixture(),row=c.model.rows[2];
  Object.assign(row,{taskFileIds:['secret'],feedback:'private',progress:90,locked:true,datesLocked:true,status:'In uitvoering',owner:'private'});
  const before=structuredClone(c.model);
  const block=build(c,c.model,[],options);
  assert.doesNotMatch(JSON.stringify(block),/private|secret|p-summary|p-nested|p-A|2027|locked|progress|status|taskFileIds/);
  assert.equal(block.rows[2].hours,13);
  assert.equal(block.rows[3].resourceId,'crane-2');
  const result=insert(c,block,options);
  assert.deepEqual(c.model,before);assert.deepEqual(result.model.rows.slice(0,5),before.rows);
  const [phase,nested,a,b,ms]=result.model.rows.slice(5);
  assert.equal(nested.parent,phase.id);assert.equal(a.parent,nested.id);assert.equal(a.level,2);
  assert.equal(a.progress,0);assert.equal(a.locked,false);assert.equal(a.status,'Niet gestart');assert.equal(a.resourceId,'employee-1');
  assert.equal(a.manualHours,13);assert.equal(a.hoursMode,'manual');
  assert.equal(b.predecessor,a.id+'FS+1');assert.equal(ms.predecessor,nested.id+'FS');assert.equal(ms.milestone,true);
  assert.equal(result.model.sched[a.id].end,'2027-01-12');
  assert.equal(result.model.sched[b.id].start,'2027-01-15');
  assert.equal(result.model.sched[ms.id].start,'2027-01-18');
  assert.deepEqual(result.model.revisions,before.revisions);
  const again=insert({...c,model:result.model},block,options);
  assert.equal(new Set(again.model.rows.map(r=>r.id)).size,15);
});
test('Selection includes descendants, drops external links only, and honors each option independently',()=>{
  const c=fixture();
  const part=build(c,c.model,['p-nested'],{equipment:true});
  assert.equal(part.rows.length,3);assert.equal(part.rows[0].parent,'');
  assert.equal(part.rows[2].resourceId,'crane-2');assert.equal(part.rows[1].resourceId,undefined);
  assert.equal(part.rows[1].hours,undefined);
  const one=build(c,c.model,['p-B'],options);
  assert.equal(one.dropped,1);assert.equal(one.rows[0].predecessor,'');assert.equal(one.rows[0].parent,'');
  const added=insert(c,one,{...options,equipment:false,hours:false}).model.rows.at(-1);
  assert.equal(added.resourceId,'');assert.equal(added.hoursMode,'auto');assert.equal(added.level,0);
  c.state.resources.byId['crane-2'].active=false;
  assert.equal(insert(c,one,options).unavailable,1);
  assert.throws(()=>build(c,c.model,['unknown']),/minstens/);
});
test('Insertion into an empty preview project never commits sample rows',()=>{
  const c=fixture(),block=build(c,c.model,['p-A']);
  c.model._previewOnly=true;c.state.ganttV2.byProject.P={rows:[],sched:{},revisions:[{id:'kept'}]};
  const result=insert(c,block,options);
  assert.equal(result.model.rows.length,1);assert.equal(result.model.revisions[0].id,'kept');
});
test('Forward and backward anchoring respect holidays, phase finish, buffer and milestone duration',()=>{
  const c=fixture(),original=structuredClone(c.model);
  const next=schedule(c,c.model,{anchor:'2027-01-09',spacing:false});
  assert.equal(next.model.sched['p-A'].start,'2027-01-11');
  assert.equal(next.model.sched['p-C'].start,'2027-01-18');
  assert.equal(next.model.sched['p-C'].workdays,0);
  const back=schedule(c,c.model,{anchor:'2027-01-17',backward:true,spacing:false});
  assert.equal(back.model.sched['p-C'].end,'2027-01-15');
  assert.equal(back.model.sched['p-B'].end,'2027-01-14');
  assert.equal(back.model.sched['p-A'].start,'2027-01-08');
  assert.deepEqual(c.model,original);
  const tpl=build(c,c.model);
  const inserted=insert(c,tpl,{anchor:'2027-01-15',backward:true}).model;
  assert.equal(inserted.sched[inserted.rows.at(-1).id].end,'2027-01-15');
});
test('FS/SS/SF/FF signed lag constraints hold in both directions',()=>{
  for(const [rel,lag] of [['SS',1],['SF',3],['FF',2],['FS',-1]]){
    const c=fixture(),[a,b]=c.model.rows.slice(2,4);
    a.parent=b.parent='';a.level=b.level=0;b.duration=2;
    b.predecessor=a.id+rel+(lag>0?'+':'')+lag;
    c.model.rows=[a,b];
    for(const backward of [true,false]){
      const {model}=schedule(c,c.model,{backward,anchor:'2027-02-01',spacing:false});
      const source=model.sched[a.id][rel[0]==='F'?'end':'start'],dest=model.sched[b.id][rel[1]==='F'?'end':'start'];
      assert.equal(dest,globalThis.CWS_GanttR02.shift(source,lag+(rel==='FS'?1:0),working));
    }
  }
});
test('A closure moves the whole continuous task forward or backward',()=>{
  const c=fixture();
  c.model.meta={constructionClosures:[{start:'2027-01-12',end:'2027-01-14'}]};
  const part=build(c,c.model,['p-A']);
  const fwd=insert(c,part,options).model;
  assert.equal(fwd.sched[fwd.rows.at(-1).id].start,'2027-01-15');
  const back=insert(c,part,{anchor:'2027-01-15',backward:true}).model;
  assert.equal(back.sched[back.rows.at(-1).id].end,'2027-01-11');
});
test('Locked dates, progress, day hours, bookings and cycles are never silently moved',()=>{
  for(const patch of [{locked:true},{datesLocked:true},{progress:1},{dailyHoursOverrides:{'2027-01-05':2}},{}]){
    const c=fixture();Object.assign(c.model.rows[2],patch);
    if(!Object.keys(patch).length)c.state.planningAssignments=[{projectId:'P',ganttTaskId:'p-A'}];
    assert.throws(()=>schedule(c,c.model,options),/Controleer vaste/);
  }
  const c=fixture();c.model.rows[2].predecessor='p-CFS';
  assert.throws(()=>schedule(c,c.model,options),/kring/);
  c.model.rows[2].predecessor='unknownFS';
  assert.throws(()=>build(c,c.model),/kring/);
  c.model.rows[2].predecessor='';c.model.rows[2].duration=999999999;
  assert.throws(()=>schedule(c,c.model,options),/duur/);
});
test('Company templates share only via admin mutation, personal ones stay account-scoped, viewers and guests cannot save',async t=>{
  const c=fixture(),entry={id:'x',name:'Werk',rows:build(c,c.model).rows};
  await persist(c,'company',entry);assert.deepEqual(c.state.templates.ganttBlocks,[entry]);assert.equal(c.state.templates.taskSets[0].id,'foo');
  await assert.rejects(persist(c,'company',entry),/naam/);
  await persist(c,'company',entry,true);assert.deepEqual(c.state.templates.ganttBlocks,[]);
  c.CWS.hasPermission=k=>k!=='admin_settings';
  await assert.rejects(persist(c,'company',entry),/bewerken/);
  await assert.rejects(persist({...c,guest:true},'local',entry),/bewerken/);
  await assert.rejects(persist({...c,editable:false},'local',entry),/bewerken/);
  const store=new Map();
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v)}});
  t.after(()=>delete globalThis.localStorage);
  await persist(c,'local',entry);
  assert.deepEqual(JSON.parse(store.get('tenant:me:gantt-templates-r17')),[entry]);
  assert.deepEqual(c.state.templates.ganttBlocks,[]);
});
test('Versioned private account storage supports large schedules and rejects stale writes',async t=>{
  const c=fixture(),entry={id:'x',name:'Werk',rows:Array.from({length:200},()=>build(c,c.model).rows).flat()};
  c.CWS.storageStatus={mode:'api'};
  let version=0,settings={},conflict=false;
  globalThis.parent={CWSCompany:{fetch:async(url,request)=>{
    assert.equal(url,'/api/preferences?screen=gantt-templates-r17');
    if(request.method==='PUT'){
      assert.ok(Buffer.byteLength(request.body)<=65536);
      const data=JSON.parse(request.body);
      if(conflict||data.version!==version)return new Response('',{status:409});
      version++;settings=data.settings;
    }
    return Response.json({version,settings});
  }}};
  t.after(()=>delete globalThis.parent);
  await persist(c,'personal',entry);
  assert.equal(version,1);assert.deepEqual((await loadPersonal(c)).records,[entry]);
  conflict=true;await assert.rejects(persist(c,'personal',entry,true),/gewijzigd/);
  assert.deepEqual((await loadPersonal(c)).records,[entry]);
});
test('Multiple resource references retain IDs and quantities, omitting booking metadata and respecting access',()=>{
  const c=fixture(),row=c.model.rows[2];
  Object.assign(row,{employeeIds:['employee-1'],machineIds:['crane-2'],resourceBookings:[{resourceId:'crane-2',quantity:2,notes:'confidential'}]});
  const all=build(c,c.model,['p-A'],options);
  assert.deepEqual(all.rows[0].resourceBookings,[{resourceId:'crane-2',quantity:2}]);
  assert.doesNotMatch(JSON.stringify(all),/confidential/);
  const added=insert(c,all,{...options,people:false}).model.rows.at(-1);
  assert.equal(added.employeeIds,undefined);assert.equal(added.resourceId,'');
  assert.deepEqual(added.machineIds,['crane-2']);
  c.CWS.hasPermission=k=>k!=='planning_assign';
  assert.doesNotMatch(JSON.stringify(build(c,c.model,[],options)),/employee-1|crane-2/);
});
test('Stale contexts, support users and demo sessions cannot write account preferences',async t=>{
  const c=fixture(),entry={id:'x',name:'Werk',rows:build(c,c.model).rows};
  c.valid=()=>false;
  await assert.rejects(persist(c,'company',entry),/bewerken/);
  c.valid=()=>true;c.CWS.getCurrentUser=()=>({supportReadOnly:true});
  await assert.rejects(persist(c,'local',entry),/bewerken/);
  c.CWS.getCurrentUser=()=>({role:'admin'});c.CWS.storageStatus={mode:'api',localTestMode:true};
  let calls=0;
  globalThis.parent={CWSCompany:{fetch:async()=>{calls++;}}};
  t.after(()=>delete globalThis.parent);
  await assert.rejects(persist(c,'personal',entry),/beschikbaar/);
  assert.equal(calls,0);
});

test('Combine standard and saved phases without mixing IDs, links or changing either template',()=>{
  const c=fixture(),{combine}=globalThis.CWSTemplates17;
  const block=build(c,c.model,[],options);
  const additional={rows:[...block.rows,{id:'t6',parent:'',type:'summary',name:'Montage'},
    {id:'t7',type:'task',name:'Plaatsen',duration:2,parent:'t6',offset:4,predecessor:'t4FS'}]};
  const before=structuredClone(additional);
  const mixed=combine(c,[{block,roots:new Set(['t1'])},{block:additional,roots:new Set(['t6'])}]);
  assert.deepEqual(mixed.duplicates,['Ruwbouw','Fundering']);
  assert.equal(mixed.dropped,1);
  assert.deepEqual(additional,before);
  assert.equal(mixed.rows.at(-1).predecessor,'');
  const added=insert(c,mixed,options).model.rows.slice(5);
  assert.equal(added.length,7);
  assert.equal(added.at(-1).parent,added.at(-2).id);
  assert.ok(added[3].predecessor.includes(added[2].id));
  assert.equal(added.at(-1).duration,2);
  assert.throws(()=>combine(c,[{block,roots:new Set()}]));
});
