import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
import vm from 'node:vm';
const scope=vm.createContext({});
for(const file of ['gantt-r02-engine','capacity-r02-model','construction-dashboard']){
  vm.runInContext(fs.readFileSync(new URL('../../../js/core/'+file+'.js',import.meta.url),'utf8'),scope,{filename:file+'.js'});
}
const d=scope.CWSConstruction;
const daily=iso=>![0,6].includes(new Date(iso+'T00:00:00Z').getUTCDay())&&iso!=='2027-01-11';
const base=()=>({
  fixed:new Set(),working:daily,
  model:{
    rows:[{id:'P',type:'summary',level:0},{id:'A',name:'Prep',type:'task',level:1,duration:2},{id:'B',name:'Place',type:'task',level:1,duration:1,predecessor:'AFS'},{id:'C',name:'Finish',type:'task',level:1,milestone:true,predecessor:'BFS'}],
    sched:{A:{start:'2027-01-07',end:'2027-01-08',workdays:2},B:{start:'2027-01-12',end:'2027-01-12',workdays:1},C:{start:'2027-01-13',end:'2027-01-13',workdays:0}},
    revisions:[{id:'v0',snapshot:{rows:[{id:'A'}]}}]
  }
});
test('Six consecutive weeks, matching task ranges without summary double-counting',()=>{
 const w=d.sixWeeks(base().model,'2027-01-08');
 assert.equal(w.length,6);assert.equal(w[0].start,'2027-01-04');assert.equal(w[5].end,'2027-02-14');
 assert.equal(w[0].tasks.length,1);assert.equal(w[1].tasks.length,2);
});
test('Company day off, weekend, successors and milestone. No write before apply',()=>{
 const ctx=base(),old=JSON.stringify(ctx.model),p=d.scenario(ctx,'A',1,[]);
 assert.equal(p.next.sched.A.start,'2027-01-08');assert.equal(p.next.sched.A.end,'2027-01-12');
 assert.equal(p.next.sched.B.start,'2027-01-13');assert.equal(p.end,'2027-01-14');assert.equal(p.next.sched.C.workdays,0);
 assert.equal(JSON.stringify(ctx.model),old);assert.equal(JSON.stringify(p.next.revisions),JSON.stringify(ctx.model.revisions));
});
test('Project closure moves a whole overlapping task and propagates through a second closure',()=>{
 const p=d.scenario(base(),'',0,[{start:'2027-01-08',end:'2027-01-12'},{start:'2027-01-15',end:'2027-01-16'}]);
 assert.equal(p.next.sched.A.start,'2027-01-13');assert.equal(p.next.sched.A.end,'2027-01-14');
 assert.equal(p.next.sched.B.start,'2027-01-18');assert.equal(p.next.sched.C.start,'2027-01-19');assert.equal(p.next.meta.constructionClosures.length,2);
});
test('Mixed locked, started, override, fixed assignment, invalid period and cyclic data are never applied',()=>{
 for(const patch of [{locked:true},{progress:1},{status:'In uitvoering'},{dailyHoursOverrides:{'2027-01-12':7}}]){
  const ctx=base();Object.assign(ctx.model.rows[2],patch);assert.throws(()=>d.scenario(ctx,'A',2,[]));
 }
 const ctx=base();ctx.fixed=d.fixedTasks({planningAssignments:[{projectId:'Q',ganttTaskId:'A'},{sourceProjectId:'P',sourceTaskId:'B'}]},'P');
 assert(!ctx.fixed.has('A'));assert(ctx.fixed.has('B'));assert.throws(()=>d.scenario(ctx,'A',2,[]));
 assert.throws(()=>d.scenario(base(),'A',1,[{start:'2027-01-10',end:'2027-01-09'}]));
 const cyclic=base();cyclic.model.rows[1].predecessor='BFS';assert.throws(()=>d.scenario(cyclic,'A',1,[]));
});
test('A proposal uses competing project demand, real availability rules and earliest feasible start',()=>{
 const ctx=base();ctx.pid='X';ctx.capacity=scope.CWS_CapacityModel;
 ctx.st={settings:{tables:{departments:[{id:'D',name:'Crew'}],employees:[{id:'E',active:true,dept:'D',ma:8,di:8,wo:8,do:8,vr:8}]}},ganttV2:{byProject:{X:ctx.model}}};
 ctx.store={gantt:{dailyFacts(state,options){
  const res=[{projectId:'X',taskId:'A',dept:'D',date:state.ganttV2.byProject.X.sched.A.start,hours:8}];
  if(!options)res.push({projectId:'Y',taskId:'T',dept:'D',date:'2027-01-07',hours:6});
  return res;
 }}};
 ctx.cap=d.capacityContext(ctx);assert.equal(ctx.cap.before.total,6);
 const pick=d.recommend(ctx,'A',0,[]);assert.equal(pick.delay,1);assert.equal(pick.load.total,0);assert.equal(pick.load.demand,8);
});
test('Fail-closed user, tenant, guest, read-only support and historical revision scope',()=>{
 const view={user:{role:'planner'},account:'user@example.test',company:'C',pid:'P',identity:{companyId:'C'},status:{companyId:'C'},granted:true};
 assert(d.scopeAllowed(view));
 for(const patch of [{granted:false},{guest:true},{revision:'R1'},{user:{role:'planner',accessScope:'projects'}},{user:{role:'planner',supportReadOnly:true}},{status:{companyId:'Q'}},{blocked:true},{user:{role:'viewer'}},{status:{projectAccessChanged:true}}])assert(!d.scopeAllowed({...view,...patch}));
});
test('Manual Gantt date changes respect project shutdowns without blocking note edits',()=>{
 const {model}=base();
 model.meta={constructionClosures:[{start:'2027-01-15',end:'2027-01-17'}]};
 const next=structuredClone(model);
 next.rows[1].name='Updated';assert.equal(d.blockedEdit(model,next,daily),'');
 next.sched.A.end='2027-01-15';assert.match(d.blockedEdit(model,next,daily),/projectsluiting/);
 next.sched.A={start:'2027-01-18',end:'2027-01-19'};assert.equal(d.blockedEdit(model,next,daily),'');
});
