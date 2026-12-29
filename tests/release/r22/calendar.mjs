import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import '../../../js/core/gantt-r02-engine.js';
import * as C from '../../../js/4d/calendar.js';

const G=globalThis.CWS_GanttR02;
const working=iso=>![0,6].includes(new Date(iso).getUTCDay())&&iso!=='2027-01-11';
const opts={date:'2027-01-09',direction:'forward',week:[1,2,3,4,5]};
const task=(key,workdays=1,depends=[],extra={})=>({key,workdays,depends,name:key,hours:workdays*8,department:'A',meta:{v:1,key,normKey:'column'},...extra});
const phases=[task('a',2),task('b',1),task('c',1,['a','b'])];
const newModel=()=>({rows:[],sched:{}});
const plan=(model,specs=phases,options=opts,more={})=>C.createPlan({model,specs,options,working,G,departments:[{id:'A'}],canEdit:()=>true,...more});

test('Vooruit vanaf weekend, gedeelde opvolger na de laatste van twee wortels, feestdag overgeslagen',()=>{
  const model=newModel(),rows=plan(model);
  assert.deepEqual(rows.map(r=>[r.start,r.end]),[['2027-01-12','2027-01-13'],['2027-01-12','2027-01-12'],['2027-01-14','2027-01-14']]);
  assert.equal(model.rows[2].predecessor,'BIM-1FS;BIM-2FS');
  assert.equal(model.rows[0].bimMeta.key,'a');
  assert.equal(model.rows[0].manualHours,16);
  assert.ok(G.criticalPath(model,working).ok);
  assert.equal(G.recalculate(model,working).changed,0);
});
test('Terugplannen vanaf weekend, niet-gesorteerde lijst en twee parallelle stappen',()=>{
  const rows=plan(newModel(),phases.toReversed(),{...opts,date:'2027-01-17',direction:'backward'});
  assert.deepEqual(rows.map(r=>[r.start,r.end]),[['2027-01-15','2027-01-15'],['2027-01-14','2027-01-14'],['2027-01-13','2027-01-14']]);
  assert.equal(rows[0].predecessor,'BIM-3FS;BIM-2FS');
});
test('Kortere werkweek bewaart totale mensuren en sluit vrije dagen uit',()=>{
  const model=newModel(),rows=plan(model,[task('a',3,[],{hours:10}),task('b',1,['a'])],{...opts,week:[2,4]});
  const first=rows[0];
  assert.equal(first.crewDays,3);
  assert.equal(first.end,'2027-01-19');
  assert.equal(first.dailyHoursOverrides['2027-01-13'],0);
  assert.equal(first.dailyHoursOverrides['2027-01-15'],0);
  assert.equal(first.dailyHoursOverrides['2027-01-18'],0);
  assert.equal(Object.values(first.dailyHoursOverrides).reduce((a,b)=>a+b),10);
  assert.equal(rows[1].start,'2027-01-21');
  assert.equal(G.recalculate(model,working).changed,0);
});
test('Stop bij ongeldige datum, lege werkweek, cyclus, dubbele sleutel of buiten bereik',()=>{
  for(const options of [{date:'2027-02-29'},{week:[]},{week:[8]},{week:[6,7]},{direction:'wrong'}])
    assert.throws(()=>plan(newModel(),phases,{...opts,...options}));
  for(const specs of [[task('a'),task('a')],[task('a',1,['a'])],[task('a',1,['b'])],[task('a',0)],[task('a',1,[],{hours:NaN})]])
    assert.throws(()=>plan(newModel(),specs));
});
test('Handhaaf toegangsgrenzen en bestaande taken, geen overschrijving bij voortgang, correcties of boekingen',()=>{
  const model=newModel(),[row]=plan(model,[task('a')]),update=task('a',2,[],{taskId:row.id});
  for(const property of [{actualHours:2},{locked:true},{progress:1},{datesLocked:true},{status:'Gereed'},{dailyHoursOverrides:{'2027-01-12':8}},{type:'summary'}]){
    const next=structuredClone(model);
    Object.assign(next.rows[0],property);
    assert.throws(()=>plan(next,[update]));
  }
  assert.throws(()=>plan(model,[update],opts,{booked:new Set([row.id])}));
  assert.throws(()=>plan(model,[update],opts,{canEdit:()=>false}));
  assert.throws(()=>plan(model,[{...update,department:'other'}]));
  assert.throws(()=>plan(model,[{...update,taskId:'gone'}]));
  assert.equal(plan(model,[update])[0].id,row.id);
  assert.equal(model.rows.length,1);
  assert.equal(model.sched[row.id].end,'2027-01-13');
});
test('Bestaande relaties blijven behouden en gekoppelde derden worden nooit automatisch doorgeschoven',()=>{
  const model=newModel(),[a,b]=plan(model,[task('a'),task('b',1,['a'])]);
  assert.throws(()=>plan(structuredClone(model),[task('a',3,[],{taskId:a.id})]));
  const updated=plan(model,[task('b',2,[],{taskId:b.id,existingDepends:[a.id]})]);
  assert.equal(updated[0].start,'2027-01-13');
  assert.equal(updated[0].predecessor,a.id+'FS');
  assert.throws(()=>plan(model,[task('b',2,[],{taskId:b.id,existingDepends:[a.id]})],{...opts,direction:'backward'}));
});
test('Normen leren uitsluitend van afgeronde taken met werkelijk geboekte uren, inclusief handmatige nacalculatie',()=>{
  const base={bimMeta:{normKey:'column'},progress:100};
  const rows=[{...base,id:'a',actualHours:45},{...base,id:'b'},{...base,id:'c',hours:42},{...base,id:'d',progress:10,actualHours:42}];
  const planningAssignments=['a','b','b','c','c'].map((id,i)=>({projectId:'p',ganttTaskId:id,actualHours:[1,4,7,4,null][i]}));
  planningAssignments.push({projectId:'other',ganttTaskId:'b',actualHours:999},{projectId:'p',ganttTaskId:'e',status:'geannuleerd',actualHours:90});
  const state={ganttV2:{byProject:{p:{rows}}},planningAssignments};
  assert.deepEqual(C.historyFor(state).map(s=>s.actualHours),[45,11]);
  assert.deepEqual([...C.bookedTasks(state,'p')],['a','b','c']);
  assert.deepEqual(C.checkedRates('mep',{installation:90}),{installation:90});
  assert.throws(()=>C.checkedRates('other',{installation:90}));
  assert.throws(()=>C.checkedRates('mep',{installation:0}));
  assert.throws(()=>C.checkedRates('mep',{constructor:10}));
});
test('Toon tekort op cumulatieve dagbelasting, alleen bij de betrokken afdeling',()=>{
  const model=newModel(),rows=plan(model);
  const demand=[{date:'2027-01-12',dept:'A',hours:7},{date:'2027-01-12',dept:'A',hours:8},{date:'2027-01-14',dept:'B',hours:50}];
  C.checkCapacity(rows,demand,()=>10,r=>G.dates(r.start,r.end,working));
  assert.deepEqual(rows.map(r=>r.warnings.length),[1,1,0]);
  assert.match(rows[0].warnings[0],/15 \/ 10 h/);
});
test('Gantt-koppeling vereist een onveranderde voorvertoning, schrijfrechten en juiste scope voor één transactie',()=>{
  const source=readFileSync(new URL('../../../layers/laag4_gantt.html',import.meta.url),'utf8');
  const code=source.slice(source.indexOf('    function saveRates4D('),source.indexOf('    function plan4D('));
  const ctx={scope:'scope',editable:true,pid:'p',departments:[{id:'A'}]};
  const db={settings:{},model:newModel()};let saves=0;
  const sandbox={deepClone:structuredClone,context4D:()=>ctx,CWS_GanttR02:G,calendar4D:C,proposal4D:null,UI:{},render:()=>{},
    state:()=>db,linkedText:s=>s,saveModel:(id,model)=>{db.model=model;saves++;return {ok:true};},
    getModel:()=>structuredClone(db.model),isWorkingIso:(_,day)=>working(day),
    CWS:{hasPermission:()=>true,mutate:(_,payload,mutate)=>{mutate(db);return {ok:true};}}};
  runInNewContext(code,sandbox);
  const invoke=(commit=false)=>sandbox.schedule4D('scope',phases,opts,commit);
  assert.throws(()=>sandbox.schedule4D('another',phases,opts));
  assert.throws(()=>invoke(true));
  invoke();assert.equal(db.model.rows.length,0);
  ctx.editable=false;assert.throws(()=>invoke(true));
  ctx.editable=true;db.model.rows.push({id:'extra',type:'summary'});assert.throws(()=>invoke(true));
  invoke();invoke(true);assert.equal(saves,1);assert.equal(db.model.rows.length,4);
  assert.throws(()=>invoke(true));
  assert.throws(()=>sandbox.saveRates4D('scope','steel',{column:42}));
  ctx.canSaveRates=true;sandbox.saveRates4D('scope','steel',{column:42});
  assert.equal(db.settings.bimRatesV1.steel.column,42);
});
