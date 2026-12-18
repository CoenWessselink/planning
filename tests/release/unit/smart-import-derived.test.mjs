import test from 'node:test';
import assert from 'node:assert/strict';
import '../../../js/core/smart-import-derived.js';
const D=globalThis.CWSSmartImportDerived,calendar={workweek:{1:true,2:true,3:true,4:true,5:true,6:false,7:false},overrides:{}};
const row=(values,extra={})=>({key:values.taskId||'one',values,source:{sheet:'Source',row:2},raw:{...values},issues:[],selected:true,...extra});
const derive=(records,options={})=>D.deriveRecords(records,{calendar,...options});
const has=(record,code)=>record.issues.some(issue=>issue.code===code);

test('relative start/end calculations use the actual calendar, retain unknown hours and require confirmation',()=>{
  const cal={...calendar,overrides:{'2026-12-05':false,'2026-12-07':true}},input=row({task:'Werk',start:'2026-12-04',duration:'3 dagen',hours:null});
  const pending=derive([input],{calendar:cal})[0];assert.equal(pending.values.end,undefined);assert.equal(pending.source.derived.proposal.end,'2026-12-08');assert.ok(has(pending,'DERIVED_CONFIRM_REQUIRED'));assert.equal(input.values.duration,'3 dagen');
  const confirmed=derive([input],{calendar:cal,derivedConfirmed:true})[0];assert.equal(confirmed.values.end,'2026-12-08');assert.equal(confirmed.values.hours,null);assert.deepEqual(confirmed.source.derived.basis.calendar.overrides,{'2026-12-05':false,'2026-12-07':true});
  const backwards=derive([row({task:'Terug',end:'2026-12-08',duration:3})],{calendar:cal,derivedConfirmed:true})[0];assert.equal(backwards.values.start,'2026-12-04');
});
test('date calculations cross years and stop when the calendar or a working anchor is missing',()=>{
  const result=derive([row({start:'2026-12-31',duration:2})],{calendar:{...calendar,overrides:{'2027-01-01':true}},derivedConfirmed:true})[0];assert.equal(result.values.end,'2027-01-04');
  const missing=D.deriveRecords([row({start:'2026-12-04',duration:2})],{derivedConfirmed:true})[0];assert.ok(has(missing,'DERIVED_CALENDAR_REQUIRED'));assert.equal(missing.values.end,undefined);
  const closed=derive([row({start:'2026-12-06',duration:2})],{derivedConfirmed:true})[0];assert.ok(has(closed,'DERIVED_NONWORKING_ANCHOR'));assert.equal(closed.values.end,undefined);
});
test('three people times eight hours times two days proposes 48 without inventing dates or other hour types',()=>{
  const input=row({task:'Nog plannen',peopleCount:'3 personen',hoursPerPersonDay:'8 uur',duration:2,hours:null,plannedHours:'16',actualHours:'12,5 uur',remainingHours:'7',machineHours:'4h',quantity:'5',progress:'50%'}),pending=derive([input])[0];
  assert.equal(pending.source.derived.proposal.hours,48);assert.equal(pending.values.hours,null);assert.ok(has(pending,'DERIVED_CONFIRM_REQUIRED'));assert.equal(pending.values.start,undefined);assert.equal(pending.values.end,undefined);
  const accepted=derive([input],{derivedConfirmed:true})[0];assert.equal(accepted.values.hours,48);assert.equal(accepted.values.start,undefined);assert.equal(accepted.values.end,undefined);assert.deepEqual(['plannedHours','actualHours','remainingHours','machineHours','quantity','progress'].map(key=>accepted.values[key]),[16,12.5,7,4,5,50]);assert.equal(accepted.source.derived.basis.dateState,'unscheduled');
  const formula=derive([row({effortFormula:'3 personen × 8 uur × 2 dagen'})],{derivedConfirmed:true})[0];assert.equal(formula.values.hours,48);assert.equal(formula.values.peopleCount,3);assert.equal(formula.values.duration,2);
});
test('crew calculations never overwrite a conflicting budget, guess a missing person or confuse quantities with hours',()=>{
  const conflict=derive([row({peopleCount:3,hoursPerPersonDay:8,duration:2,hours:47})],{derivedConfirmed:true})[0];assert.ok(has(conflict,'DERIVED_HOURS_CONFLICT'));assert.equal(conflict.values.hours,47);
  const incomplete=derive([row({quantity:3,hoursPerPersonDay:8,duration:2,hours:null})],{derivedConfirmed:true})[0];assert.ok(has(incomplete,'DERIVED_EFFORT_INCOMPLETE'));assert.equal(incomplete.values.hours,null);
  const mismatch=derive([row({effortFormula:'3x8x2',peopleCount:2})],{derivedConfirmed:true})[0];assert.ok(has(mismatch,'DERIVED_FACTOR_CONFLICT'));assert.equal(mismatch.values.hours,undefined);
});
test('locale values stay separate and ambiguous scales, invalid units and fractional progress need correction',()=>{
  const result=derive([row({actualHours:'1.234,5',plannedHours:'1,234.5',remainingHours:'',machineHours:'1,000',quantity:'3h',progress:'.5'})])[0];assert.equal(result.values.actualHours,1234.5);assert.equal(result.values.plannedHours,1234.5);assert.equal(result.values.remainingHours,null);assert.ok(has(result,'DERIVED_NUMBER_AMBIGUOUS'));assert.ok(has(result,'DERIVED_NUMBER_INVALID'));
  const ambiguous=derive([row({progress:'0,5'})])[0];assert.ok(has(ambiguous,'PROGRESS_SCALE_REQUIRED'));const explicit=derive([row({progress:'0,5%'})])[0];assert.equal(explicit.values.progress,.5);assert.equal(explicit.issues.length,0);
});
test('reverse-ordered predecessor chains derive in project scope and do not use unselected source changes',()=>{
  const records=[row({nr:'12',taskId:'C',task:'C',duration:1,predecessor:'B'}),row({nr:'12',taskId:'B',task:'B',duration:2,predecessor:'A'}),row({nr:'12',taskId:'A',task:'A',start:'2026-12-04',end:'2026-12-04'}),row({nr:'99',taskId:'A',task:'Other company project',start:'2026-12-10',end:'2026-12-10'})],result=derive(records,{derivedConfirmed:true});
  assert.equal(result[1].values.start,'2026-12-07');assert.equal(result[1].values.end,'2026-12-08');assert.equal(result[0].values.start,'2026-12-09');assert.equal(result[0].values.end,'2026-12-09');
  const skipped=derive([row({nr:'12',taskId:'B',duration:1,predecessor:'A'}),row({nr:'12',taskId:'A',start:'2026-12-10',end:'2026-12-10'},{selected:false})],{derivedConfirmed:true})[0];assert.ok(has(skipped,'DERIVED_PREDECESSOR_MISSING'));assert.equal(skipped.values.start,undefined);
});
test('existing Gantt predecessors support explicit relation and working-day lag, while missing/cyclic references never create dates',()=>{
  const state={projects:{byId:{P:{id:'P',nr:'12'}}},ganttV2:{byProject:{P:{rows:[{id:'EXT',name:'Existing',type:'task'}],sched:{EXT:{start:'2026-12-02',end:'2026-12-04'}}}}}};
  const result=derive([row({nr:'12',taskId:'NEXT',duration:2,deriveFrom:'EXTFS+1'})],{state,derivedConfirmed:true})[0];assert.equal(result.values.start,'2026-12-08');assert.equal(result.values.end,'2026-12-09');assert.equal(result.values.predecessor,'EXTFS+1');
  const ss=derive([row({nr:'12',duration:2,deriveFrom:'EXTSS'})],{state,derivedConfirmed:true})[0];assert.equal(ss.values.start,'2026-12-02');assert.equal(ss.values.end,'2026-12-03');
  const ff=derive([row({nr:'12',duration:2,deriveFrom:'EXTFF'})],{state,derivedConfirmed:true})[0];assert.equal(ff.values.start,'2026-12-03');assert.equal(ff.values.end,'2026-12-04');
  const sf=derive([row({nr:'12',duration:2,deriveFrom:'EXTSF'})],{state,derivedConfirmed:true})[0];assert.equal(sf.values.start,'2026-12-01');assert.equal(sf.values.end,'2026-12-02');
  const cycle=derive([row({nr:'12',taskId:'A',duration:1,predecessor:'B'}),row({nr:'12',taskId:'B',duration:1,predecessor:'A'})],{derivedConfirmed:true});for(const item of cycle){assert.ok(has(item,'DEPENDENCY_CYCLE'));assert.equal(item.values.start,undefined);assert.equal(item.values.end,undefined);}
});
test('milestones stay explicit date points and do not silently collapse contradictory source dates',()=>{
  const milestone=derive([row({milestone:'ja',start:'2026-12-06',hours:null})],{derivedConfirmed:true})[0];assert.equal(milestone.values.end,'2026-12-06');assert.equal(milestone.values.hours,null);
  const conflict=derive([row({milestone:true,start:'2026-12-04',end:'2026-12-08',duration:2})],{derivedConfirmed:true})[0];assert.ok(has(conflict,'MILESTONE_DATES_CONFLICT'));assert.ok(has(conflict,'MILESTONE_DURATION_CONFLICT'));assert.equal(conflict.values.end,'2026-12-08');
  const implicit=derive([row({duration:0,start:'2026-12-04'})],{derivedConfirmed:true})[0];assert.ok(has(implicit,'MILESTONE_CONFIRM_REQUIRED'));assert.equal(implicit.values.end,undefined);
});
test('an exact task identity ending in a relation code takes priority over suffix interpretation',()=>{
  const result=derive([row({nr:'12',taskId:'NEXT',duration:1,predecessor:'PRESS'}),row({nr:'12',taskId:'PRESS',task:'Press station',start:'2026-12-04',end:'2026-12-04'})],{derivedConfirmed:true})[0];assert.equal(result.values.start,'2026-12-07');assert.equal(result.values.predecessor,'PRESSFS');assert.equal(result.issues.length,0);
});
