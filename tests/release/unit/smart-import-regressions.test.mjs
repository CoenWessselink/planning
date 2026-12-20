import test from 'node:test';
import assert from 'node:assert/strict';
import '../../../js/core/gantt-r02-engine.js';
import '../../../js/core/smart-import-derived.js';
import '../../../js/core/smart-import-model.js';

const M=globalThis.CWSSmartImportModel;
const read=(raw,target='tasks',options={})=>{const sheet=M.paste(raw);return M.records(sheet,M.recognize(sheet),{...options,target}).records;};
const state=()=>({projects:{order:['P'],byId:{P:{id:'P',nr:'12',name:'Hal'}},deptHours:[]},settings:{calendar:{workweek:{1:true,2:true,3:true,4:true,5:true,6:false,7:false}},tables:{employees:[]}},ganttV2:{byProject:{}}});

test('tabular structure wins over many unquoted commas or semicolons in pasted notes',()=>{
  for(const punctuation of [',',';']){
    const note=['A','B','C','D','E'].join(punctuation+' '),raw='Projectnummer\tProjectnaam\tNotitie\n0012\tHal Noord\t'+note+'\n0013\tHal Zuid\t'+note;
    const sheet=M.paste(raw);assert.equal(sheet.delimiter,'\t');
    const records=read(raw,'projects');assert.deepEqual(records.map(row=>[row.values.nr,row.values.name,row.values.notes]),[['0012','Hal Noord',note],['0013','Hal Zuid',note]]);
    const before=state(),plan=M.buildPlan(before,records),after=M.apply(before,plan);
    assert.equal(plan.ok,true);assert.equal(Object.values(after.projects.byId).find(project=>project.nr==='0013').notes,note);assert.deepEqual(M.apply(after,plan,{undo:true}),before);
  }
});

test('delimiter recognition handles locale decimals, escaped quotes, multiline cells and contextual title rows together',()=>{
  const raw='Export planning\r\nProjectnummer;Projectnaam;Uren;Notitie\r\n0012;"Hal, Noord";8,5;"Tekst met ""quotes""\r\nen, nog, meer, tekst"\r\n0013;Zuid;4,5;Controle';
  const sheet=M.paste(raw);assert.equal(sheet.delimiter,';');const records=read(raw,'projects');
  assert.deepEqual(records.map(row=>[row.values.nr,row.values.hours]),[['0012',8.5],['0013',4.5]]);
  assert.equal(records[0].values.notes,'Tekst met "quotes"\r\nen, nog, meer, tekst');
});

test('data beyond source headers and two columns mapped to one custom field cannot disappear on import',()=>{
  for(const delimiter of ['\t',';',',']){
    const raw=['Projectnummer','Projectnaam'].join(delimiter)+'\n'+['12','Hal','Bewaren'].join(delimiter)+'\n'+['13','Zuid'].join(delimiter);
    const sheet=M.paste(raw);assert.equal(sheet.delimiter,delimiter);
    const records=M.records(sheet,M.recognize(sheet),{target:'projects'}).records;
    const plan=M.buildPlan(state(),records);assert.equal(plan.ok,false);assert.ok(plan.errors.some(error=>error.code===(delimiter===','?'CSV_EXTRA_CELLS':'SOURCE_EXTRA_CELLS')));assert.throws(()=>M.apply(state(),plan),/PLAN_INVALID/);
  }
  const sheet=M.paste('Projectnummer\tProjectnaam\tLocatie\tGebouw\n12\tHal\tBorne\tNoord'),recognition=M.recognize(sheet);
  recognition.mapping[2]='custom:location';recognition.mapping[3]='custom:location';
  const plan=M.buildPlan(state(),M.records(sheet,recognition,{target:'projects'}).records);assert.equal(plan.ok,false);assert.ok(plan.errors.some(error=>error.code==='DUPLICATE_MAPPING'&&error.field==='custom:location'));
});

test('an exact dependency identity ending in a relation code survives preview, save, repeat and undo',()=>{
  const before=state(),rows=read('Projectnummer\tTaak-ID\tTaak\tStart\tEinde\tVoorgangers\n12\tPRESS\tPress station\t2026-12-14\t2026-12-14\t\n12\tB\tNext\t2026-12-15\t2026-12-15\tPRESS');
  const plan=M.buildPlan(before,rows,{target:'tasks'});assert.equal(plan.ok,true,JSON.stringify(plan.errors));
  const after=M.apply(before,plan),tasks=after.ganttV2.byProject.P.rows,first=tasks.find(task=>task.importSource.taskId==='PRESS'),second=tasks.find(task=>task.importSource.taskId==='B');
  assert.equal(second.predecessor,first.id+'FS');assert.equal(plan.items.find(item=>item.id===second.id).diff[0].after.predecessor,second.predecessor);
  assert.equal(M.buildPlan(after,rows,{target:'tasks'}).operations.length,0);assert.deepEqual(M.apply(after,plan,{undo:true}),before);
  const relative=read('Projectnummer\tTaak-ID\tTaak\tVoorgangers\n12\tB\tNext\tPRESSFS+2'),updated=M.buildPlan(after,relative,{target:'tasks',updateFields:['predecessor']});
  assert.equal(updated.ok,true,JSON.stringify(updated.errors));assert.equal(M.apply(after,updated).ganttV2.byProject.P.rows.find(task=>task.id===second.id).predecessor,first.id+'FS+2');
});

test('a calendar changed after a date calculation blocks stale save, while repreview uses the new working days',()=>{
  const before=state(),rows=read('Projectnummer\tTaak-ID\tTaak\tStart\tDuur\n12\tA\tLassen\t2026-12-14\t2'),options={target:'tasks',derivedConfirmed:true},plan=M.buildPlan(before,rows,options);
  assert.equal(plan.ok,true,JSON.stringify(plan.errors));const concurrent=structuredClone(before);concurrent.settings.calendar.overrides={'2026-12-15':true};
  assert.throws(()=>M.apply(concurrent,JSON.parse(JSON.stringify(plan))),/IMPORT_CONFLICT/);assert.equal(concurrent.ganttV2.byProject.P,undefined);
  const refreshed=M.buildPlan(concurrent,rows,options),after=M.apply(concurrent,refreshed),task=after.ganttV2.byProject.P.rows[0];
  assert.deepEqual(after.ganttV2.byProject.P.sched[task.id],{start:'2026-12-14',end:'2026-12-16',workdays:2,explicitRange:true});
  after.settings.calendar.overrides['2026-12-17']=true;
  const undone=M.apply(after,refreshed,{undo:true});assert.equal(undone.ganttV2.byProject.P,undefined);assert.deepEqual(undone.settings.calendar.overrides,{'2026-12-15':true,'2026-12-17':true});
});

test('calendar checks apply to daily effort but do not prevent an independent notes-only update',()=>{
  const before=state(),dailyRaw='Projectnummer\tProjectnaam\tStart\tEinde\tUren\n12\tHal\t2026-12-14\t2026-12-15\t8',options={target:'projects',hoursMeaning:'day',calendar:before.settings.calendar},daily=M.buildPlan(before,read(dailyRaw,'projects',options),options),concurrent=structuredClone(before);
  concurrent.settings.calendar.overrides={'2026-12-15':true};assert.throws(()=>M.apply(concurrent,daily),/IMPORT_CONFLICT/);
  const initial=M.apply(before,M.buildPlan(before,read('Projectnummer\tTaak-ID\tTaak\tStart\tEinde\n12\tA\tLassen\t2026-12-14\t2026-12-15'),{target:'tasks'}));
  const notes=M.buildPlan(initial,read('Projectnummer\tTaak-ID\tTaak\tStart\tNotitie\n12\tA\tLassen\t2026-12-18\tBesproken'),{target:'tasks',updateFields:['notes']}),changed=structuredClone(initial);changed.settings.calendar.overrides={'2026-12-15':true};
  const after=M.apply(changed,notes);assert.equal(after.ganttV2.byProject.P.rows[0].notes,'Besproken');assert.deepEqual(after.ganttV2.byProject.P.sched,initial.ganttV2.byProject.P.sched);assert.deepEqual(after.settings.calendar,changed.settings.calendar);
});
