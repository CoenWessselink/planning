import test from 'node:test';
import assert from 'node:assert/strict';
import '../../../js/core/gantt-r02-engine.js';
import '../../../js/core/smart-import-model.js';
import {browserStoreHarness} from '../helpers/browser-store-vm.mjs';
const M=globalThis.CWSSmartImportModel;
const empty=()=>({schemaVersion:1,projects:{order:[],byId:{},deptHours:[]},settings:{tables:{employees:[]},calendar:{workweek:{1:true,2:true,3:true,4:true,5:true}}},ganttV2:{byProject:{}}});
const source=(raw,target='projects',options={})=>{const sheet=M.paste(raw);return M.records(sheet,M.recognize(sheet),{...options,target}).records;};

test('coverage distinguishes repeated headers, totals and notes before any mutation',()=>{
  const sheet=M.paste('Projectnummer\tProjectnaam\tUren\n0012\tHal\t40\nProjectnummer\tProjectnaam\tUren\n0013\tDak\t20\nTotaal\t\t60\nNotitie: concept');
  const recognition=M.recognize(sheet),before=JSON.stringify(sheet),options={target:'projects',requireCoverage:true};
  let result=M.records(sheet,recognition,options);assert.equal(result.coverage.repeatedHeaders,1);assert.deepEqual(result.coverage.review.map(row=>row.row),[5,6]);assert.equal(result.records.length,4);assert.equal(result.records.filter(row=>row.reviewOnly).length,2);assert.equal(M.buildPlan(empty(),result.records,options).ok,false);
  result=M.records(sheet,recognition,{...options,ignoreRows:[5,6]});assert.deepEqual(result.records.map(row=>row.values.nr),['0012','0013']);assert.equal(M.buildPlan(empty(),result.records,options).ok,true);assert.equal(JSON.stringify(sheet),before);
});
test('unmapped source columns need an explicit skip or a preserved custom field',()=>{
  const sheet=M.paste('Projectnummer\tProjectnaam\tOrdernummer\n0012\tHal\t00009'),a=M.recognize(sheet),options={target:'projects',requireCoverage:true};
  assert.equal(M.records(sheet,a,options).records[0].issues[0].code,'UNMAPPED_COLUMNS');
  assert.deepEqual(M.records(sheet,a,{...options,ignoreColumns:[2]}).records[0].issues,[]);
  const records=M.records(sheet,a,{...options,mapping:{...a.mapping,2:'custom:order'}}).records,plan=M.buildPlan(empty(),records,options);assert.equal(plan.ok,true);assert.equal(Object.values(M.apply(empty(),plan).projects.byId)[0].customFields.order,'00009');
});
test('ranges and transposed tables preserve the original source coordinates and identifiers',()=>{
  const original=M.paste('Notitie\t\t\n\tProjectnummer\t0012\t0013\n\tProjectnaam\tHal Noord\tHal Zuid\n\tUren\t40\t0');original.name='Bron';original.styleCells=[{row:3,column:2,fill:'FF336699'}];
  const before=JSON.stringify(original),sheet=M.shapeSheet(original,{range:'B2:D4',transpose:true}),a=M.recognize(sheet),records=M.records(sheet,a,{target:'projects',requireCoverage:true}).records;
  assert.deepEqual(records.map(row=>[row.values.nr,row.values.hours]),[['0012',40],['0013',0]]);assert.deepEqual(records[0].source.cells.name,{row:3,column:2});assert.equal(records[0].source.originalSheet,'Bron');assert.deepEqual(sheet.styleCells,[{row:2,column:1,fill:'FF336699'}]);assert.equal(JSON.stringify(original),before);
  const plan=M.buildPlan(empty(),records);assert.equal(plan.ok,true);assert.deepEqual(Object.values(M.apply(empty(),plan).projects.byId).map(row=>row.nr),['0012','0013']);
  for(const range of ['D1:A4','A0:D4','A1:ZZZ1','A1:D100001','A1;DELETE'])assert.throws(()=>M.shapeSheet(original,{range}),/SOURCE_RANGE_INVALID/);
});
test('different table blocks can be isolated without interpreting a second header as a project',()=>{
  const sheet=M.paste('Projectnummer\tProjectnaam\tUren\n0012\tHal\t40\n\nTaak-ID\tTaak\tStart\nT1\tTekenen\t2026-12-14');
  assert.deepEqual(M.findBlocks(sheet).map(block=>block.range),['A1:C3','A4:C5']);
  const a=M.recognize(sheet,{headerRow:1}),result=M.records(sheet,a,{target:'projects',requireCoverage:true});assert.equal(result.records.find(row=>row.source.row===4).issues[0].code,'TABLE_BLOCK_REQUIRED');
  const block=M.shapeSheet(sheet,{range:'A1:C3'}),records=M.records(block,M.recognize(block),{target:'projects',requireCoverage:true}).records;assert.equal(records.length,1);assert.equal(records[0].values.nr,'0012');
  const wide=M.paste('Projectnummer\tProjectnaam\t\tTaak-ID\tTaak\n12\tHal\t\tT1\tTekenen');assert.deepEqual(M.findBlocks(wide).map(block=>block.range),['A1:B2','D1:E2']);
});
test('rows above a chosen header and hidden rows are counted explicitly',()=>{
  const sheet=M.paste('Export\nProjectnummer\tProjectnaam\n12\tHal\n13\tDak');sheet.rows[3].hidden=true;const a=M.recognize(sheet);
  let result=M.records(sheet,a,{target:'projects',requireCoverage:true});assert.equal(result.coverage.preamble,1);assert.equal(result.coverage.hidden,1);assert.equal(result.records[0].issues[0].code,'SOURCE_PREAMBLE_REVIEW');
  result=M.records(sheet,a,{target:'projects',requireCoverage:true,preambleConfirmed:true});assert.equal(result.records.length,1);assert.deepEqual(result.records[0].issues,[]);
});
test('Excel 1900 and 1904 systems produce the same confirmed calendar date',()=>{
  assert.equal(M.date(0,{dateSystem:'1904'}).value,'1904-01-01');assert.equal(M.date(0).error,'DATE_INVALID');
  const n=(Date.UTC(2026,11,14)-Date.UTC(1899,11,30))/86400000;assert.equal(M.date(n).value,'2026-12-14');assert.equal(M.date(n-1462,{dateSystem:'1904'}).value,'2026-12-14');
  const sheet={name:'Mac',dateSystem:'1904',rows:[{rowNo:1,values:['Projectnummer','Projectnaam','Start']},{rowNo:2,values:['0012','Hal',n-1462]}]};assert.equal(M.records(sheet,M.recognize(sheet),{target:'projects'}).records[0].values.start,'2026-12-14');
});
test('mixed files resolve new projects and dependent tasks in one reversible proposal',()=>{
  const project=source('Projectnummer\tProjectnaam\tUren\n0014\tHal\t80').map(row=>({...row,target:'projects'})),tasks=source('Projectnummer\tTaak-ID\tTaak\tUren\tVoorganger\n0014\tT1\tTekenen\t40\t\n0014\tT2\tMaken\t40\tT1FS','tasks').map(row=>({...row,target:'tasks'})),before=empty(),rows=[...tasks,...project],plan=M.buildCombinedPlan(before,rows);
  assert.equal(plan.ok,true);assert.deepEqual(plan.counts,{add:3,update:0,skip:0});assert.equal(plan.target,'mixed');assert.equal(Object.keys(before.projects.byId).length,0);
  const after=M.apply(before,plan),pid=after.projects.order[0],model=after.ganttV2.byProject[pid];assert.equal(after.projects.byId[pid].nr,'0014');assert.equal(model.rows.length,2);assert.equal(model.rows[1].predecessor,model.rows[0].id+'FS');assert.equal(model.rows.reduce((sum,row)=>sum+row.manualHours,0),80);assert.deepEqual(model.sched,{});
  const again=M.buildCombinedPlan(after,rows);assert.equal(again.ok,true);assert.deepEqual(again.counts,{add:0,update:0,skip:3});assert.equal(again.operations.length,0);assert.deepEqual(M.apply(after,plan,{undo:true}),before);
});
test('an invalid part blocks a mixed transaction and selective dependencies cannot point at excluded source work',()=>{
  const projects=source('Projectnummer\tProjectnaam\n0014\tHal').map(row=>({...row,target:'projects'})),resources=source('Naam\tEmail\nJan\tjan@example.test','resources').map(row=>({...row,target:'resources'})),before=empty(),plan=M.buildCombinedPlan(before,[...projects,...resources]);assert.equal(plan.ok,false);assert(plan.errors.some(error=>error.code==='RESOURCE_CREATE_CONFIRM'));assert.throws(()=>M.apply(before,plan),/PLAN_INVALID/);assert.deepEqual(before,empty());
  const tasks=source('Projectnummer\tTaak-ID\tTaak\tVoorganger\n0014\tT1\tTekenen\t\n0014\tT2\tMaken\tT1FS','tasks').map((row,i)=>({...row,target:'tasks',selected:i!==0}));const dependent=M.buildCombinedPlan(before,[...projects,...tasks]);assert.equal(dependent.ok,false);assert(dependent.errors.some(error=>error.code==='PREDECESSOR_INVALID'));
});
test('suggestions use task and resource identities and leave the destination explicitly selectable',()=>{
  for(const [raw,target]of [['Projectnummer\tProjectnaam\n12\tHal','projects'],['Projectnummer\tTaak\n12\tMaken','tasks'],['Employee\tEmail\nJan\tjan@example.test','resources']])assert.equal(M.suggestTarget(M.paste(raw)),target);
});

test('Dutch, English and German lists with reordered columns and preceding context produce the same project fields',()=>{
  const examples=[
    'Projectnummer\tProjectnaam\tUren\n0012\tHal Noord\t80 uur',
    'Planning export\nClient\tProject number\tTotal hours\tProject name\nKlant\t0012\t80h\tHal Noord',
    'Projektnummer;Projektname;Stunden\n0012;Hal Noord;80,0'
  ];
  for(const raw of examples){const [row]=source(raw);assert.equal(row.values.nr,'0012');assert.equal(row.values.name,'Hal Noord');assert.equal(row.values.hours,80);assert.deepEqual(row.issues,[]);}
});
test('a date column called Gereed differs from a yes/no completion column, and order numbers remain unassigned',()=>{
  for(const [sample,expected]of [['2026-12-17','actualEnd'],['ja','status']]){const sheet=M.paste('Project\tGereed\tOrdernummer\nHal\t'+sample+'\t123');const a=M.recognize(sheet);assert.equal(a.mapping[1],expected);assert.equal(a.mapping[2],'');}
});
test('dates are strict, ISO week years are explicit and unknown hours stay null',()=>{
  assert.equal(M.date('31-02-2026').error,'DATE_INVALID');assert.equal(M.date('W12').error,'YEAR_REQUIRED');
  assert.equal(M.date('W12',{year:2026,yearConfirmed:true}).value,'2026-03-16');
  assert.equal(M.date('2020 W53').value,'2020-12-28');assert.equal(M.date('2021 W53').error,'DATE_INVALID');
  assert.equal(M.hours('').value,null);assert.equal(M.hours('0').value,0);assert.equal(M.hours('80u').value,80);assert.equal(M.hours('-5').error,'HOURS_INVALID');
  assert.equal(source('Project\tWeek\nHal\t12')[0].issues[0].code,'YEAR_REQUIRED');
});
test('the project preview, repeated import, field selection, empty cells and conflict-safe undo agree',()=>{
  const state=empty(),rows=source('Projectnummer\tProjectnaam\tUren\n12\tHal Noord\t80');
  const plan=M.buildPlan(state,rows);assert.equal(plan.ok,true);assert.equal(plan.counts.add,1);const after=M.apply(state,plan);
  assert.deepEqual(state,empty());assert.equal(Object.values(after.projects.byId)[0].needHours,80);
  const again=M.buildPlan(after,rows);assert.equal(again.counts.skip,1);assert.equal(again.operations.length,0);
  const changed=source('Projectnummer\tProjectnaam\tUren\n12\tNieuwe naam\t');
  const limited=M.buildPlan(after,changed,{updateFields:['name']});const renamed=M.apply(after,limited);
  assert.equal(Object.values(renamed.projects.byId)[0].needHours,80);
  assert.equal(Object.values(renamed.projects.byId)[0].name,'Nieuwe naam');
  const unrelated=structuredClone(after);unrelated.settings.test='later';assert.deepEqual(M.apply(unrelated,plan,{undo:true}).projects,state.projects);
  assert.equal(M.apply(unrelated,plan,{undo:true}).settings.test,'later');
  const edited=structuredClone(after);Object.values(edited.projects.byId)[0].name='Ander werk';assert.throws(()=>M.apply(edited,plan,{undo:true}),/IMPORT_CONFLICT/);
  assert.throws(()=>M.apply(after,plan),/IMPORT_CONFLICT/);
});
test('duplicate projects, invalid periods and ambiguous existing identities block an atomic import',()=>{
  const state=empty();state.projects={order:['a','b'],byId:{a:{id:'a',nr:'12'},b:{id:'b',nr:'12'}},deptHours:[]};
  const ambiguous=M.buildPlan(state,source('Projectnummer\tProjectnaam\n12\tHal'));assert.equal(ambiguous.ok,false);assert.equal(ambiguous.errors[0].code,'PROJECT_AMBIGUOUS');
  const duplicates=M.buildPlan(empty(),source('Projectnummer\tProjectnaam\n12\tHal\n12\tHal'));assert.equal(duplicates.ok,false);assert.throws(()=>M.apply(empty(),duplicates),/PLAN_INVALID/);
  assert.equal(source('Project\tStart\tEinde\nHal\t2026-12-18\t2026-12-14')[0].issues[0].code,'END_BEFORE_START');
});
test('quoted pasted cells keep embedded newlines, separators and leading zeroes',()=>{
  const rows=source('Projectnummer;Projectnaam;Notitie\n0012;"Hal; Noord";"Regel 1\nRegel 2"');
  assert.equal(rows[0].values.nr,'0012');assert.equal(rows[0].values.name,'Hal; Noord');assert.equal(rows[0].values.notes,'Regel 1\nRegel 2');
});
test('source task IDs resolve after all tasks exist; cycles block the entire proposal and revisions remain fixed',()=>{
  const state=empty();state.projects={order:['P'],byId:{P:{id:'P',nr:'12',name:'Hal'}},deptHours:[]};
  state.ganttV2.byProject.P={rows:[],sched:{},revisions:[{id:'R',snapshot:{rows:[],sched:{}}}]};
  const raw='Projectnummer\tTaak-ID\tTaak\tStart\tEinde\tVoorgangers\tUren\n12\tA\tLassen\t2026-12-14\t2026-12-15\t\t8\n12\tB\tMontage\t2026-12-16\t2026-12-17\tAFS\t16';
  const plan=M.buildPlan(state,source(raw,'tasks'),{target:'tasks'});assert.equal(plan.ok,true,JSON.stringify(plan.errors));
  const after=M.apply(state,plan),model=after.ganttV2.byProject.P;assert.equal(model.rows[1].predecessor,model.rows[0].id+'FS');assert.deepEqual(model.revisions,state.ganttV2.byProject.P.revisions);
  const repeated=M.buildPlan(after,source(raw,'tasks'),{target:'tasks'});assert.equal(repeated.operations.length,0);assert.equal(repeated.counts.skip,2);
  const cyc=M.buildPlan(state,source(raw.replace('15\t\t8','15\tBFS\t8'),'tasks'),{target:'tasks'});assert.equal(cyc.ok,false);assert.equal(cyc.errors[0].code,'DEPENDENCY_CYCLE');
});
test('importing people first matches an existing email and new people require explicit creation without accounts or invitations',()=>{
  const state=empty();state.settings.tables.employees=[{id:'E',name:'Jan',email:'jan@example.test',ma:8}];
  const rows=source('Medewerker\tE-mail\nJan aangepast\tjan@example.test\nLisa\tlisa@example.test','resources');
  assert.equal(M.buildPlan(state,rows,{target:'resources'}).ok,false);
  const plan=M.buildPlan(state,rows,{target:'resources',createResources:true});assert.equal(plan.ok,true);const after=M.apply(state,plan);
  assert.equal(after.settings.tables.employees.length,2);assert.equal(after.settings.tables.employees[0].id,'E');assert.equal(after.settings.tables.employees[0].ma,8);assert.equal(after.settings.tables.employees[1].ma,0);assert.equal(after.users,undefined);assert.equal(after.invites,undefined);
});
test('undated imported work keeps its hours and stable task identity through edits and reload without booking capacity',async()=>{
  const state=empty();state.projects={order:['P'],byId:{P:{id:'P',nr:'12',name:'Hal',status:'In te plannen'}},deptHours:[]};
  const rows=source('Projectnummer\tTaak-ID\tTaak\tUren\n12\tW1\tNog uitwerken\t40','tasks');
  const plan=M.buildPlan(state,rows,{target:'tasks'});assert.equal(plan.ok,true,JSON.stringify(plan.errors));
  const imported=M.apply(state,plan),row=imported.ganttV2.byProject.P.rows[0];assert.equal(row.unscheduled,true);assert.equal(row.manualHours,40);assert.deepEqual(imported.ganttV2.byProject.P.sched,{});
  const {CWS,state:live}=await browserStoreHarness(imported),model=structuredClone(live.ganttV2.byProject.P);model.rows[0].notes='Zonder verzonnen datum';
  const saved=CWS.gantt.saveProjectGantt('P',model);assert.notEqual(saved?.ok,false,JSON.stringify(saved));const reloaded=CWS.normalizeState(JSON.parse(JSON.stringify(CWS.getState())));
  assert.equal(reloaded.ganttV2.byProject.P.rows[0].id,row.id);assert.equal(reloaded.ganttV2.byProject.P.rows[0].notes,'Zonder verzonnen datum');assert.deepEqual(Object.keys(reloaded.ganttV2.byProject.P.sched),[]);
  assert.deepEqual(JSON.parse(JSON.stringify(CWS.gantt.dailyFacts(reloaded,{recalculate:true}))),[]);
  assert.equal(M.buildPlan(reloaded,rows,{target:'tasks'}).operations.length,0);
});
test('uncertain image cells cannot be committed until explicitly corrected or reviewed; source coordinates survive',()=>{
  const sheet={name:'Foto',sourceType:'image',rows:[{rowNo:1,values:['Projectnummer','Projectnaam','Uren']},{rowNo:2,values:['0012','Hal Noord','80'],imageId:'img-test',sourceBoxes:{2:{x0:50,y0:20,x1:70,y1:30}},ocrConfidence:{2:40},ocrReviewed:[]}]};
  const rec=()=>M.records(sheet,M.recognize(sheet),{target:'projects'}).records;
  assert.equal(M.buildPlan(empty(),rec()).ok,false);assert.equal(rec()[0].issues[0].code,'OCR_REVIEW_REQUIRED');
  sheet.rows[1].ocrReviewed=[2];const plan=M.buildPlan(empty(),rec());assert.equal(plan.ok,true);const project=Object.values(M.apply(empty(),plan).projects.byId)[0];assert.equal(project.nr,'0012');assert.equal(project.importSource.regions.hours.confidence,40);assert.equal(project.importSource.regions.hours.reviewed,true);
});
test('per-day imports respect explicitly closed dates and do not confuse actual completion with planned end',()=>{
  const rows=source('Project\tStart\tEinde\tGereed\tUren\nHal\t2026-12-14\t2026-12-16\t2026-12-17\t8','projects',{hoursMeaning:'day',calendar:{overrides:{'2026-12-15':true}}});
  assert.equal(rows[0].values.hours,16);assert.equal(rows[0].values.actualEnd,'2026-12-17');assert.equal(rows[0].values.end,'2026-12-16');
});

test('task import changes only selected fields, including hours mode, phase and predecessors',()=>{
 const state=empty();state.projects={order:['P'],byId:{P:{id:'P',nr:'12',name:'Hal'}},deptHours:[]};const initial=source('Projectnummer\tTaak-ID\tTaak\tStart\tEinde\tUren\n12\tT1\tTekenen\t2026-12-14\t2026-12-15\t8','tasks');const seeded=M.apply(state,M.buildPlan(state,initial,{target:'tasks'})),row=seeded.ganttV2.byProject.P.rows[0];row.hoursMode='auto';row.hoursSource='project-dept-hours';row.manualHours=null;
 const rows=source('Projectnummer\tTaak-ID\tTaak\tUren\tFase\tVoorganger\tNotitie\n12\tT1\tGewijzigde naam\t99\tNieuwe fase\tMISSING\tNieuwe notitie','tasks'),plan=M.buildPlan(seeded,rows,{target:'tasks',updateFields:['notes']});assert.equal(plan.ok,true,JSON.stringify(plan.errors));const after=M.apply(seeded,plan).ganttV2.byProject.P;
 assert.equal(after.rows.length,1);assert.equal(after.rows[0].name,'Tekenen');assert.equal(after.rows[0].hours,8);assert.equal(after.rows[0].manualHours,null);assert.equal(after.rows[0].hoursMode,'auto');assert.equal(after.rows[0].hoursSource,'project-dept-hours');assert.equal(after.rows[0].predecessor,undefined);assert.equal(after.rows[0].notes,'Nieuwe notitie');assert.deepEqual(after.sched,seeded.ganttV2.byProject.P.sched);
});
test('blank clears require a present source column and unknown task hours stay null rather than zero',()=>{
 const state=empty();state.projects={order:['P'],byId:{P:{id:'P',nr:'12',name:'Hal',deadline:'2026-12-30'}},deptHours:[]};const input=source('Projectnummer\tTaak-ID\tTaak\tStart\tEinde\tUren\n12\tT1\tTekenen\t2026-12-14\t2026-12-15\t8','tasks'),before=M.apply(state,M.buildPlan(state,input,{target:'tasks'}));
 const absent=M.buildPlan(before,source('Projectnummer\tTaak-ID\tTaak\tNotitie\n12\tT1\tTekenen\tNotitie','tasks'),{target:'tasks',clearFields:['hours','start','end']});const kept=M.apply(before,absent).ganttV2.byProject.P;assert.equal(kept.rows[0].hours,8);assert.equal(kept.sched[kept.rows[0].id].start,'2026-12-14');
 const blank=source('Projectnummer\tTaak-ID\tTaak\tStart\tEinde\tUren\n12\tT1\tTekenen\t\t\t','tasks'),plan=M.buildPlan(before,blank,{target:'tasks',clearFields:['hours','start','end']}),after=M.apply(before,plan);assert.equal(after.ganttV2.byProject.P.rows[0].hours,null);assert.equal(after.ganttV2.byProject.P.rows[0].manualHours,null);assert.equal(after.ganttV2.byProject.P.rows[0].unscheduled,true);assert.deepEqual(after.ganttV2.byProject.P.sched,{});
 const project=M.buildPlan(before,source('Projectnummer\tProjectnaam\n12\tNieuwe naam'),{clearFields:['deadline']});assert.equal(M.apply(before,project).projects.byId.P.deadline,'2026-12-30');
});
test('phase-only and predecessor-only changes have real effects and the diff shows the resolved relation',()=>{
 const state=empty();state.projects={order:['P'],byId:{P:{id:'P',nr:'12',name:'Hal'}},deptHours:[]};const initial=source('Projectnummer\tTaak-ID\tTaak\n12\tA\tTekenen\n12\tB\tMaken','tasks'),before=M.apply(state,M.buildPlan(state,initial,{target:'tasks'}));
 const phasePlan=M.buildPlan(before,source('Projectnummer\tTaak-ID\tTaak\tFase\n12\tB\tMaken\tWerkplaats','tasks'),{target:'tasks'}),phased=M.apply(before,phasePlan),model=phased.ganttV2.byProject.P,phase=model.rows.find(row=>row.type==='summary'),b=model.rows.find(row=>row.importSource?.taskId==='B');assert.equal(b.parent,phase.id);assert.equal(b.parentId,phase.id);
 const pred=M.buildPlan(phased,source('Projectnummer\tTaak-ID\tTaak\tVoorganger\n12\tB\tMaken\tAFS','tasks'),{target:'tasks'}),linked=M.apply(phased,pred),a=model.rows.find(row=>row.importSource?.taskId==='A');assert.equal(linked.ganttV2.byProject.P.rows.find(row=>row.id===b.id).predecessor,a.id+'FS');assert.equal(pred.items[0].diff.find(row=>row.field==='task').after.predecessor,a.id+'FS');
 const clear=M.buildPlan(linked,source('Projectnummer\tTaak-ID\tTaak\tVoorganger\n12\tB\tMaken\t','tasks'),{target:'tasks',clearFields:['predecessor']});assert.equal(M.apply(linked,clear).ganttV2.byProject.P.rows.find(row=>row.id===b.id).predecessor,'');
});
test('custom fields are selected by default, merge without deleting other fields and only clear mapped blank cells explicitly',()=>{
 const state=empty();state.projects={order:['P'],byId:{P:{id:'P',nr:'12',name:'Hal',customFields:{keep:'Behouden',incoming:'Oud'}}},deptHours:[]};const data=source('Projectnummer\tProjectnaam\tKenmerk\n12\tHal\tNieuw','projects',{mapping:{0:'nr',1:'name',2:'custom:incoming'}}),options={updateFields:[...M.fields.map(field=>field.id),'customFields']};
 const plan=M.buildPlan(state,data,options),after=M.apply(state,plan);assert.deepEqual(after.projects.byId.P.customFields,{keep:'Behouden',incoming:'Nieuw'});assert.deepEqual(M.apply(after,plan,{undo:true}),state);
 const blank=source('Projectnummer\tProjectnaam\tKenmerk\n12\tHal\t','projects',{mapping:{0:'nr',1:'name',2:'custom:incoming'}});assert.equal(M.apply(state,M.buildPlan(state,blank,options)).projects.byId.P.customFields.incoming,'Oud');const cleared=M.apply(state,M.buildPlan(state,blank,{...options,clearFields:['customFields']}));assert.deepEqual(cleared.projects.byId.P.customFields,{keep:'Behouden',incoming:''});
 const skipped=M.apply(state,M.buildPlan(state,data,{updateFields:['name']}));assert.deepEqual(skipped.projects.byId.P.customFields,state.projects.byId.P.customFields);
});
test('mapped data unsupported by its destination blocks the proposal instead of silently disappearing',()=>{
 for(const [raw,target,field]of [['Projectnummer\tProjectnaam\tMedewerker\n12\tHal\tJan','projects','person'],['Naam\tUren\nJan\t40','resources','hours']]){const plan=M.buildPlan(empty(),source(raw,target),{target,createResources:true});assert.equal(plan.ok,false);assert(plan.errors.some(issue=>issue.code==='FIELD_TARGET_UNSUPPORTED'&&issue.field===field));assert.throws(()=>M.apply(empty(),plan),/PLAN_INVALID/);}
 const preserved=M.buildPlan(empty(),source('Projectnummer\tProjectnaam\tMedewerker\n12\tHal\tJan','projects',{mapping:{0:'nr',1:'name',2:'custom:person'}}));assert.equal(preserved.ok,true);assert.equal(Object.values(M.apply(empty(),preserved).projects.byId)[0].customFields.person,'Jan');
});
test('task statuses are actually imported and unknown or reopening statuses require visible review',()=>{
 const state=empty();state.projects={order:['P'],byId:{P:{id:'P',nr:'12',name:'Hal'}},deptHours:[]};const read=status=>source('Projectnummer\tTaak-ID\tTaak\tStatus\n12\tT1\tTekenen\t'+status,'tasks');let plan=M.buildPlan(state,read('In progress'),{target:'tasks'}),after=M.apply(state,plan);assert.equal(after.ganttV2.byProject.P.rows[0].status,'In uitvoering');
 plan=M.buildPlan(after,read('Done'),{target:'tasks'});after=M.apply(after,plan);assert.equal(after.ganttV2.byProject.P.rows[0].status,'Gereed');
 const reopen=M.buildPlan(after,read('Not started'),{target:'tasks'});assert.equal(reopen.ok,false);assert(reopen.errors.some(issue=>issue.code==='COMPLETED_STATUS_REVIEW'));const skipped=M.buildPlan(after,read('Not started'),{target:'tasks',updateFields:['notes']});assert.equal(skipped.ok,true);assert.equal(M.apply(after,skipped).ganttV2.byProject.P.rows[0].status,'Gereed');
 const unknown=M.buildPlan(state,read('35%'),{target:'tasks'});assert.equal(unknown.ok,false);assert(unknown.errors.some(issue=>issue.code==='STATUS_UNRECOGNIZED'));
});

const quantityState=()=>{const state=empty();state.projects={order:['P'],byId:{P:{id:'P',nr:'12',name:'Hal'}},deptHours:[]};return state;};
test('3 people times 8 hours times 2 workdays is a reviewed 48-hour task without invented dates or capacity',async()=>{
 const state=quantityState(),before=JSON.stringify(state),raw='Projectnummer\tTaak-ID\tTaak\tAantal personen\tUren per persoon per werkdag\tDuur\n12\tQ1\tMonteren\t3\t8\t2';
 let records=source(raw,'tasks',{durationMeaning:'workdays'});assert.equal(records[0].values.hours,48);assert(records[0].issues.some(i=>i.code==='DERIVED_VALUES_CONFIRM'));assert.equal(M.buildPlan(state,records,{target:'tasks'}).ok,false);
 records=source(raw,'tasks',{durationMeaning:'workdays',derivedConfirmed:true});const plan=M.buildPlan(state,records,{target:'tasks'});assert.equal(plan.ok,true);const after=M.apply(state,plan),row=after.ganttV2.byProject.P.rows[0];assert.equal(row.manualHours,48);assert.equal(row.unscheduled,true);assert.equal(row.duration,2);assert.deepEqual(after.ganttV2.byProject.P.sched,{});assert.deepEqual(row.importSource.interpretation,[{kind:'hours',people:3,hoursPerWorkday:8,workdays:2,total:48}]);assert.equal(JSON.stringify(state),before);assert.deepEqual(M.apply(after,plan,{undo:true}),state);assert.equal(M.buildPlan(after,records,{target:'tasks'}).counts.skip,1);
 const {CWS}=await browserStoreHarness(after),normalized=CWS.normalizeState(JSON.parse(JSON.stringify(CWS.getState())));assert.equal(normalized.ganttV2.byProject.P.rows[0].manualHours,48);assert.deepEqual(Object.keys(normalized.ganttV2.byProject.P.sched),[]);assert.deepEqual(JSON.parse(JSON.stringify(CWS.gantt.dailyFacts(normalized,{recalculate:true}))),[]);
});
test('start plus workday duration respects an explicit closure and reverse duration crosses the year without shifting its anchor',()=>{
 const calendar={workweek:{1:true,2:true,3:true,4:true,5:true},overrides:{'2026-12-21':true,'2027-01-01':true,'2027-01-04':true}},options={durationMeaning:'workdays',derivedConfirmed:true,calendar};
 let rows=source('Projectnummer\tTaak\tStart\tDuur\n12\tMaken\t2026-12-18\t2','tasks',options);assert.deepEqual(rows[0].issues,[]);assert.equal(rows[0].values.start,'2026-12-18');assert.equal(rows[0].values.end,'2026-12-22');assert.equal(M.buildPlan(quantityState(),rows,{target:'tasks'}).ok,true);
 rows=source('Projectnummer\tTaak\tEinde\tDuur\n12\tMaken\t2027-01-05\t2','tasks',options);assert.equal(rows[0].values.start,'2026-12-31');assert.equal(rows[0].values.end,'2027-01-05');assert.deepEqual(rows[0].issues,[]);
});
test('calendar-day duration and people hours use separate day counts and never allocate a closed weekend',()=>{
 const rows=source('Projectnummer\tTaak\tStart\tDuur\tAantal personen\tUren per persoon per werkdag\n12\tMaken\t2026-12-18\t2\t3\t8','tasks',{durationMeaning:'calendar',derivedConfirmed:true,calendar:empty().settings.calendar});
 assert.equal(rows[0].values.end,'2026-12-19');assert.equal(rows[0].values.hours,24);assert.equal(rows[0].derived.find(x=>x.kind==='hours').workdays,1);const after=M.apply(quantityState(),M.buildPlan(quantityState(),rows,{target:'tasks'})),task=after.ganttV2.byProject.P.rows[0];assert.equal(task.manualHours,24);assert.equal(after.ganttV2.byProject.P.sched[task.id].workdays,1);
});
test('contradicting source totals and duration ranges block the complete proposal instead of being overwritten',()=>{
 const options={durationMeaning:'workdays',derivedConfirmed:true};let rows=source('Projectnummer\tTaak\tDuur\tAantal personen\tUren per persoon per werkdag\tUren\n12\tMaken\t2\t3\t8\t64','tasks',options);assert.equal(rows[0].values.hours,64);assert(M.buildPlan(quantityState(),rows,{target:'tasks'}).errors.some(i=>i.code==='HOURS_FORMULA_CONFLICT'));
 rows=source('Projectnummer\tTaak\tStart\tEinde\tDuur\n12\tMaken\t2026-12-14\t2026-12-16\t2','tasks',options);assert(rows[0].issues.some(i=>i.code==='DURATION_RANGE_CONFLICT'));assert.throws(()=>M.apply(quantityState(),M.buildPlan(quantityState(),rows,{target:'tasks'})),/PLAN_INVALID/);
});
test('unknown units, closed anchors, missing people and out-of-range factors remain explicit errors',()=>{
 for(const [raw,options,code]of [
  ['Projectnummer\tTaak\tDuur\n12\tMaken\t2',{},'DURATION_UNIT_REQUIRED'],
  ['Projectnummer\tTaak\tStart\tDuur\n12\tMaken\t2026-12-19\t2',{durationMeaning:'workdays',derivedConfirmed:true},'DURATION_ANCHOR_CLOSED'],
  ['Projectnummer\tTaak\tDuur\tUren per persoon per werkdag\n12\tMaken\t2\t8',{durationMeaning:'workdays',derivedConfirmed:true},'PERSON_COUNT_REQUIRED'],
  ['Projectnummer\tTaak\tDuur\tAantal personen\tUren per persoon per werkdag\n12\tMaken\t2\t3\t25',{durationMeaning:'workdays',derivedConfirmed:true},'PERSON_DAY_HOURS_REQUIRED'],
  ['Projectnummer\tTaak\tDuur\n12\tMaken\t1,5',{durationMeaning:'workdays',derivedConfirmed:true},'DURATION_INVALID']
 ]){const rows=source(raw,'tasks',options);assert(rows[0].issues.some(i=>i.code===code),code);assert.equal(M.buildPlan(quantityState(),rows,{target:'tasks'}).ok,false);}
});
test('zero-day milestones require review, keep one date and cannot swallow positive work hours',()=>{
 const raw='Projectnummer\tTaak\tEinde\tDuur\tUren\n12\tOpleveren\t2026-12-18\t0\t0';assert(source(raw,'tasks')[0].issues.some(i=>i.code==='DERIVED_VALUES_CONFIRM'));const rows=source(raw,'tasks',{derivedConfirmed:true}),plan=M.buildPlan(quantityState(),rows,{target:'tasks'});assert.equal(plan.ok,true);const after=M.apply(quantityState(),plan),task=after.ganttV2.byProject.P.rows[0];assert.equal(task.milestone,true);assert.equal(task.duration,0);assert.deepEqual(after.ganttV2.byProject.P.sched[task.id],{start:'2026-12-18',end:'2026-12-18',workdays:0,explicitRange:true});assert.equal(task.manualHours,0);
 const conflict=source(raw.replace('\t0\t0','\t0\t8'),'tasks',{derivedConfirmed:true});assert(conflict[0].issues.some(i=>i.code==='MILESTONE_HOURS_CONFLICT'));
});
test('selective note updates preserve dates, milestone state and stored hours despite a reviewed source calculation',()=>{
 const state=quantityState(),original=source('Projectnummer\tTaak\tStart\tEinde\tUren\n12\tMaken\t2026-12-14\t2026-12-15\t8','tasks');const before=M.apply(state,M.buildPlan(state,original,{target:'tasks'}));const rows=source('Projectnummer\tTaak\tStart\tDuur\tAantal personen\tUren per persoon per werkdag\tNotitie\n12\tMaken\t2026-12-18\t2\t3\t8\tBewaard','tasks',{durationMeaning:'workdays',derivedConfirmed:true});const after=M.apply(before,M.buildPlan(before,rows,{target:'tasks',updateFields:['notes']})),task=after.ganttV2.byProject.P.rows[0];assert.equal(task.manualHours,8);assert.equal(task.notes,'Bewaard');assert.equal(task.milestone,undefined);assert.deepEqual(after.ganttV2.byProject.P.sched,before.ganttV2.byProject.P.sched);
});
