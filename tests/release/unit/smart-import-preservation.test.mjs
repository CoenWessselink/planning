import {test} from 'node:test';
import assert from 'node:assert/strict';
import '../../../js/core/gantt-r02-engine.js';
import '../../../js/core/smart-import-derived.js';
import '../../../js/core/smart-import-model.js';
const M=globalThis.CWSSmartImportModel;
const read=(raw,target='tasks')=>{const sheet=M.paste(raw);return M.records(sheet,M.recognize(sheet),{target}).records;};
function fixture(){const state={projects:{order:['P'],byId:{P:{id:'P',nr:'12',name:'Project',deadline:'2026-12-31',customFields:{keep:'private',incoming:'old'}}},deptHours:[]},settings:{tables:{employees:[]},calendar:{workweek:{1:true,2:true,3:true,4:true,5:true,6:false,7:false}}},ganttV2:{byProject:{}}};return M.apply(state,M.buildPlan(state,read('Projectnummer\tTaak-ID\tTaak\tStart\tEinde\tUren\n12\tT1\tOriginal\t2026-12-14\t2026-12-15\t8'),{target:'tasks'}));}
const task=state=>state.ganttV2.byProject.P.rows.find(row=>row.type==='task');

test('notes-only import preserves name, automatic hours source, dates, phase, milestone and predecessors despite different mapped source fields',()=>{
 const before=fixture(),old=task(before);old.hoursMode='auto';old.hoursSource='project-dept-hours';old.manualHours=null;const original=structuredClone(old),schedule=structuredClone(before.ganttV2.byProject.P.sched),rows=read('Projectnummer\tTaak-ID\tTaak\tStart\tUren\tFase\tVoorganger\tNotitie\n12\tT1\tChanged\t2026-12-18\t99\tNew phase\tMISSING\tReviewed note');
 const plan=M.buildPlan(before,rows,{target:'tasks',updateFields:['notes']});assert.equal(plan.ok,true,JSON.stringify(plan.errors));const after=M.apply(before,plan),saved=task(after);assert.equal(after.ganttV2.byProject.P.rows.length,1);const {notes:savedNotes,importSource:savedSource,...savedData}=saved,{notes:oldNotes,importSource:oldSource,...oldData}=original;assert.deepEqual(savedData,oldData);assert.equal(saved.notes,'Reviewed note');assert.deepEqual(after.ganttV2.byProject.P.sched,schedule);
});

test('blank clear requires both a selected mapped source cell and explicit clearing; unknown effort stays null',()=>{
 const before=fixture(),absent=M.buildPlan(before,read('Projectnummer\tTaak-ID\tTaak\tNotitie\n12\tT1\tOriginal\tNote'),{target:'tasks',clearFields:['hours','start','end']});const kept=M.apply(before,absent);assert.equal(task(kept).manualHours,8);assert.deepEqual(kept.ganttV2.byProject.P.sched,before.ganttV2.byProject.P.sched);
 const blank=read('Projectnummer\tTaak-ID\tTaak\tStart\tEinde\tUren\n12\tT1\tOriginal\t\t\t'),cleared=M.apply(before,M.buildPlan(before,blank,{target:'tasks',clearFields:['hours','start','end']}));assert.equal(task(cleared).manualHours,null);assert.equal(task(cleared).hours,null);assert.equal(task(cleared).unscheduled,true);assert.deepEqual(cleared.ganttV2.byProject.P.sched,{});
 const ignored=M.apply(before,M.buildPlan(before,blank,{target:'tasks',updateFields:['notes'],clearFields:['hours','start','end']}));assert.equal(task(ignored).manualHours,8);assert.deepEqual(ignored.ganttV2.byProject.P.sched,before.ganttV2.byProject.P.sched);
 const project=M.apply(before,M.buildPlan(before,read('Projectnummer\tProjectnaam\n12\tProject','projects'),{target:'projects',clearFields:['deadline']}));assert.equal(project.projects.byId.P.deadline,'2026-12-31');
});

test('phase-only and predecessor-only updates apply, resolve their preview and can explicitly clear the same mapped fields',()=>{
 let before=fixture();before.ganttV2.byProject.P.rows.push({id:'A',type:'task',name:'Before',hoursMode:'manual',manualHours:null});const phasePlan=M.buildPlan(before,read('Projectnummer\tTaak-ID\tTaak\tFase\n12\tT1\tOriginal\tProduction'),{target:'tasks',updateFields:['phase']}),phased=M.apply(before,phasePlan);assert.equal(phasePlan.ok,true);const phase=phased.ganttV2.byProject.P.rows.find(row=>row.type==='summary');assert.equal(task(phased).parent,phase.id);assert.equal(task(phased).parentId,phase.id);
 const plan=M.buildPlan(phased,read('Projectnummer\tTaak-ID\tTaak\tVoorganger\n12\tT1\tOriginal\tAFS'),{target:'tasks',updateFields:['predecessor']});assert.equal(plan.ok,true,JSON.stringify(plan.errors));const linked=M.apply(phased,plan);assert.equal(task(linked).predecessor,'AFS');assert.equal(plan.items[0].diff.find(diff=>diff.field==='task').after.predecessor,'AFS');
 const cleared=M.apply(linked,M.buildPlan(linked,read('Projectnummer\tTaak-ID\tTaak\tFase\tVoorganger\n12\tT1\tOriginal\t\t'),{target:'tasks',updateFields:['phase','predecessor'],clearFields:['phase','predecessor']}));assert.equal(task(cleared).parent,undefined);assert.equal(task(cleared).parentId,undefined);assert.equal(task(cleared).predecessor,'');
});

test('mapped unsupported data and unknown statuses block instead of disappearing; reopening completed work needs explicit consent',()=>{
 const before=fixture();const unsupported=M.buildPlan(before,read('Projectnummer\tProjectnaam\tMedewerker\n12\tProject\tJan','projects'),{target:'projects'});assert.equal(unsupported.ok,false);assert.ok(unsupported.errors.some(error=>error.code==='FIELD_TARGET_UNSUPPORTED'&&error.field==='person'));assert.throws(()=>M.apply(before,unsupported),/PLAN_INVALID/);
 for(const target of ['projects','tasks']){const raw=target==='tasks'?'Projectnummer\tTaak-ID\tTaak\tStatus\n12\tT1\tOriginal\tUnknown':'Projectnummer\tProjectnaam\tStatus\n12\tProject\tUnknown';assert.ok(M.buildPlan(before,read(raw,target),{target}).errors.some(error=>error.code==='STATUS_UNKNOWN'));}
 for(const target of ['projects','tasks']){const raw=target==='tasks'?'Projectnummer\tTaak-ID\tTaak\tStatus\n12\tT1\tOriginal\t':'Projectnummer\tProjectnaam\tStatus\n12\tProject\t';assert.ok(M.buildPlan(before,read(raw,target),{target,clearFields:['status']}).errors.some(error=>error.code==='STATUS_UNKNOWN'));}
 const completed=structuredClone(before);task(completed).status='Gereed';completed.projects.byId.P.status='Gereed';for(const target of ['projects','tasks']){const raw=target==='tasks'?'Projectnummer\tTaak-ID\tTaak\tStatus\n12\tT1\tOriginal\tNot started':'Projectnummer\tProjectnaam\tStatus\n12\tProject\tIn te plannen',rows=read(raw,target);assert.ok(M.buildPlan(completed,rows,{target}).errors.some(error=>error.code==='COMPLETED_STATUS_REVIEW'));assert.equal(M.buildPlan(completed,rows,{target,reopenCompleted:true}).ok,true);assert.equal(M.buildPlan(completed,rows,{target,updateFields:['notes']}).ok,true);}
});

test('custom fields have an explicit selection, preserve unrelated data and clear only mapped blank custom cells',()=>{
 const before=fixture(),sheet=M.paste('Projectnummer\tProjectnaam\tExtra\n12\tProject\tnew'),recognition=M.recognize(sheet);recognition.mapping[2]='custom:incoming';const rows=()=>M.records(sheet,recognition,{target:'projects'}).records;
 const kept=M.apply(before,M.buildPlan(before,rows(),{target:'projects',updateFields:['notes']}));assert.deepEqual(kept.projects.byId.P.customFields,before.projects.byId.P.customFields);
 const after=M.apply(before,M.buildPlan(before,rows(),{target:'projects',updateFields:['customFields']}));assert.deepEqual(after.projects.byId.P.customFields,{keep:'private',incoming:'new'});sheet.rows[1].values[2]='';const cleared=M.apply(before,M.buildPlan(before,rows(),{target:'projects',updateFields:['customFields'],clearFields:['customFields']}));assert.deepEqual(cleared.projects.byId.P.customFields,{keep:'private',incoming:''});
});

test('reviewed source calculations cannot change excluded dates, hours or milestone state, and positive work cannot become a milestone',()=>{
 const before=fixture(),rows=read('Projectnummer\tTaak-ID\tTaak\tStart\tDuur\tAantal personen\tUren per persoon per dag\tNotitie\n12\tT1\tOriginal\t2026-12-18\t2\t3\t8\tNote');const plan=M.buildPlan(before,rows,{target:'tasks',updateFields:['notes'],derivedConfirmed:true});assert.equal(plan.ok,true,JSON.stringify(plan.errors));const after=M.apply(before,plan);assert.equal(task(after).manualHours,8);assert.equal(task(after).milestone,undefined);assert.deepEqual(after.ganttV2.byProject.P.sched,before.ganttV2.byProject.P.sched);
 const positive=M.buildPlan(before,read('Projectnummer\tTaak-ID\tTaak\tMijlpaal\tUren\n12\tT1\tOriginal\tja\t8'),{target:'tasks',derivedConfirmed:true});assert.equal(positive.ok,false);assert.ok(positive.errors.some(error=>error.code==='MILESTONE_HOURS_CONFLICT'));
});
