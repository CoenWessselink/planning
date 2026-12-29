import test from 'node:test';
import assert from 'node:assert/strict';
import {browserStoreHarness} from '../helpers/browser-store-vm.mjs';
import '../../../js/core/gantt-r02-engine.js';
import '../../../js/core/gantt-hierarchy.js';
import '../../../js/core/gantt-edit-r17.js';

const E=globalThis.CWSEdit17, G=globalThis.CWS_GanttR02;
const work=iso=>![0,6].includes(new Date(iso+"T00:00:00Z").getUTCDay());
function context(){
  const model={rows:[
    {id:'PH',name:'Productie',type:'summary',level:0,parent:''},
    {id:'A',type:'task',name:'Boren',level:1,parent:'PH',duration:5,department:'D',resourceId:'R',hoursMode:'manual',manualHours:21.25,hours:21.25},
    {id:'B',type:'task',name:'Monteren',level:1,parent:'PH',duration:2,department:'D',hoursMode:'auto',predecessor:'AFS+1'},
    {id:'C',type:'task',name:'Controle',level:1,parent:'PH',duration:1,department:'D',hoursMode:'auto',predecessor:'ASS'}
  ],sched:{A:{start:'2026-11-30',end:'2026-12-04',workdays:5},B:{start:'2026-12-08',end:'2026-12-09',workdays:2},C:{start:'2026-11-30',end:'2026-11-30',workdays:1}},
  revisions:[{id:'Rev',snapshot:{rows:[{id:'A',name:'Historie'}]}}]};
  const state={meta:{},user:{role:'admin',name:'Test'},
    projects:{order:['P'],byId:{P:{id:'P',name:'Test',start:'2026-11-30',status:'Ingepland',deptHours:{D:100}}},deptHours:[{id:'B',projectId:'P',deptId:'D',hours:100}]},
    settings:{tables:{departments:[{id:'D',name:'Assemblage'}],calendar:[]}},
    resources:{byId:{R:{id:'R',name:'Kraan'}}},departments:{byId:{D:{id:'D',name:'Assemblage'}}},gantt:{hoursByDay:{},sourcesByDay:{}},
    planningAssignments:[],ganttV2:{byProject:{P:model}}};
  return {state,model,pid:'P',editable:true,guest:false,ids:['A','B'],working:work,t:nl=>nl};
}
const pasteOpts={anchor:'A',visible:['PH','A','B','C'],order:['name','start','end','hours','progress']};
const plain=v=>JSON.parse(JSON.stringify(v));
test('R17 Excel rows and headers map independent of language and column order, including localized decimals',()=>{
  const ctx=context(),before=plain(ctx.model);
  const {model,ids}=E.paste(ctx,'Stunden\tFortschritt\tAufgabe\tStart\tEnde\tAbteilung\tRessource\n8,5\t50 %\tZagen\t02.12.2026\t03.12.2026\tAssemblage\tKraan\n0\t100%\tLassen\t07-12-2026\t08-12-2026\tD\tR\n',pasteOpts);
  assert.deepEqual(ctx.model,before);assert.deepEqual(ids,['A','B']);
  assert.equal(model.rows[1].manualHours,8.5);assert.equal(model.rows[1].progress,50);
  assert.equal(model.rows[1].resourceId,'R');assert.equal(model.rows[2].status,'Gereed');
  assert.equal(model.sched.A.start,'2026-12-02');assert.equal(model.sched.A.end,'2026-12-03');
  assert.equal(model.rows[2].predecessor,'AFS+1');
});
test('R17 Excel copy quotes tabs, newlines and formulas, insert gives independent IDs and respects the phase',()=>{
  const ctx=context();ctx.model.rows[1].name='=3*4';ctx.model.rows[2].feedback='A\t"B"\nC';
  const text=E.textForCopy(ctx);
  assert.match(text,/'=3\*4/);
  const result=E.paste(ctx,text,{...pasteOpts,add:true});
  assert.equal(result.changed[1].feedback,'A\t"B"\nC');
  assert.equal(result.changed[0].parent,'PH');assert.equal(result.changed[0].manualHours,21.25);
  assert.equal(new Set(result.model.rows.map(r=>r.id)).size,6);
  assert.equal(result.model.rows[2].id,result.changed[0].id);
  assert.equal(ctx.model.rows.length,4);
});
test('R17 paste rejects invalid cells, closed days, overflows, hidden rows, unknown resources, read-only and guest edits without partial write',()=>{
  const ctx=context(),old=plain(ctx.model);
  for(const sample of ['A\nB\nC\nD','Taak\tStart\nA\t2026-12-05','Taak\tUren\nA\t1\nB\t-1','Task\tProgress\nA\t101','Taak\tResource\nB\tOnbekend','Taak\tStart\tDuur\tEind\nB\t2026-12-01\t2\t2026-12-04']){
    assert.throws(()=>E.paste(ctx,sample,pasteOpts));
  }
  assert.throws(()=>E.paste({...ctx,guest:true},'X',pasteOpts));
  assert.throws(()=>E.paste({...ctx,editable:false},'X',pasteOpts));
  const result=E.paste(ctx,'4\n7',{...pasteOpts,order:['hours'],visible:['A','C']});
  assert.equal(result.model.rows[1].hours,4);assert.equal(result.model.rows[3].hours,7);assert.equal(result.model.rows[2].hours,undefined);
  assert.deepEqual(ctx.model,old);
});
test('R17 split retains finish/start dependency semantics, calendar, hours, resource, undo and revisions in the real store',async()=>{
  const ctx=context(),{CWS}=await browserStoreHarness(ctx.state);
  ctx.model=CWS.gantt.getProjectGantt('P');ctx.CWS=CWS;
  const before=plain(ctx.model),totals=()=>CWS.gantt.taskHoursTotals(CWS.getState(),{projectId:'P'});
  const old=totals();
  const {model,first,second,gap}=E.split(ctx,'A',2,'2026-12-07');
  assert.equal(first.manualHours+second.manualHours,21.25);assert.equal(second.resourceId,'R');
  assert.equal(second.predecessor,'AFS+3');assert.equal(gap,3);assert.equal(model.sched[second.id].end,'2026-12-09');
  assert.equal(model.rows.find(r=>r.id==='B').predecessor,second.id+'FS+1');assert.equal(model.rows.find(r=>r.id==='C').predecessor,'ASS');
  assert.deepEqual(plain(ctx.model),before);
  const linked=G.rescheduleSuccessors(model,[second.id],work);
  assert.equal(linked.moved.get('B').start,'2026-12-11');
  model.sched.B=linked.moved.get('B');
  const saved=CWS.gantt.saveProjectGantt('P',model,{action:'gantt_task_moved'});
  assert.equal(saved.ok,true,JSON.stringify(saved.errors));
  assert.equal(totals().PH,old.PH);assert.equal(totals().A+totals()[second.id],old.A);
  assert.deepEqual(plain(CWS.gantt.getProjectGantt('P').revisions),before.revisions);
  assert.ok(CWS.undo({projectId:'P'}));assert.deepEqual(plain(CWS.gantt.getProjectGantt('P').rows),before.rows);
  assert.ok(CWS.redo({projectId:'P'}));assert.equal(CWS.gantt.getProjectGantt('P').rows.length,5);
});
test('R17 split respects automatic weights and daily corrections, refuses discarded overrides and linked board lines',async()=>{
  const ctx=context(),a=ctx.model.rows[1];
  a.dailyHoursOverrides={'2026-11-30':5,'2026-12-04':7};
  assert.throws(()=>E.split(ctx,'A',2,'2026-12-07'),/dagcorrecties/);
  a.hoursMode='auto';a.manualHours=a.hours=0;a.dailyHoursBaseWeight=14;
  const {CWS}=await browserStoreHarness(ctx.state);
  const totals=()=>CWS.gantt.taskHoursTotals(CWS.getState(),{projectId:'P'});
  const old=totals();
  const {model,first,second}=E.split(ctx,'A',2,'2026-12-07');
  assert.equal(first.dailyHoursBaseWeight+second.dailyHoursBaseWeight,14);
  assert.deepEqual(first.dailyHoursOverrides,{'2026-11-30':5});assert.deepEqual(second.dailyHoursOverrides,{'2026-12-09':7});
  assert.equal(CWS.gantt.saveProjectGantt('P',model,{action:'gantt_task_moved'}).ok,true);
  assert.equal(old.PH,totals().PH);
  ctx.state.planningAssignments.push({projectId:'P',ganttTaskId:'A'});
  assert.throws(()=>E.split(ctx,'A',2,'2026-12-07'),/planbordregels/);
});
test('R17 buffer keeps link type and duration, skips nonworking days, blocks cycles',()=>{
  const ctx=context();ctx.working=iso=>work(iso)&&iso!=='2026-12-07';
  const {model}=E.buffer(ctx,'B','A',2);
  assert.equal(model.rows[2].predecessor,'AFS+2');assert.equal(model.sched.B.start,'2026-12-10');assert.equal(model.sched.B.end,'2026-12-11');
  const ss=E.buffer(ctx,'C','A',3);assert.equal(ss.model.sched.C.start,'2026-12-03');assert.equal(ss.model.rows[3].predecessor,'ASS+3');
  assert.throws(()=>E.buffer(ctx,'A','B',1),/Circulaire/);
});
test('R17 date locks allow progress only, task locks reject implicit edits, explicit unlock and bulk progress work',()=>{
  const ctx=context(),before=plain(ctx.model);
  const values={progress:'35',hours:'',lock:'dates'};
  const dates=E.batch(ctx,values).model;
  assert.equal(dates.rows[1].progress,35);assert.equal(dates.rows[2].datesLocked,true);assert.equal(dates.rows[3].progress,undefined);
  const update=E.batch({...ctx,model:dates},{...values,progress:'100'}).model;
  assert.equal(E.validate(dates,update,ctx),'');assert.equal(update.rows[2].status,'Gereed');
  update.sched.A.start='2026-12-01';assert.match(E.validate(dates,update,ctx),/Ontgrendel/);
  const locked=E.batch(ctx,{...values,progress:'',lock:'task'}).model;
  const unlock=E.batch({...ctx,model:locked},{...values,progress:'',lock:'free'}).model;
  assert.equal(E.validate(locked,unlock,ctx),'');
  unlock.rows[1].progress=90;assert.match(E.validate(locked,unlock,ctx),/Ontgrendel/);
  assert.deepEqual(ctx.model,before);
});
test('R17 phase lock protects derived bounds and child edits, including legacy Gantt actions',()=>{
  const ctx=context(),before=ctx.model;
  before.rows[0].datesLocked=true;
  const changed=plain(before);changed.rows[1].progress=50;
  assert.equal(E.validate(before,changed,ctx),'');
  changed.sched.A.start='2026-12-01';
  assert.match(E.validate(before,changed,ctx),/Productie/);
  const added=E.paste(ctx,'Extra',{...pasteOpts,add:true});
  assert.match(E.validate(before,added.model,ctx),/Productie/);
  changed.sched.A.start=before.sched.A.start;
  before.rows[0].locked=true;
  assert.match(E.validate(before,changed,ctx),/Productie/);
});
test('R17 empty Gantt paste uses localized project start and the working calendar',()=>{
  const ctx=context();ctx.model={rows:[],sched:{}};ctx.state.projects.byId.P.start='05-12-2026';
  const inserted=E.paste(ctx,'A\nB',{add:true,anchor:'',visible:[],order:['name']});
  assert.equal(inserted.model.sched[inserted.changed[0].id].start,'2026-12-07');
});
