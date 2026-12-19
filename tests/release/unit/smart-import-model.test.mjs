import test from 'node:test';
import assert from 'node:assert/strict';
import '../../../js/core/gantt-r02-engine.js';
import '../../../js/core/smart-import-derived.js';
import '../../../js/core/smart-import-model.js';
import {browserStoreHarness} from '../helpers/browser-store-vm.mjs';
const M=globalThis.CWSSmartImportModel;
const empty=()=>({schemaVersion:1,projects:{order:[],byId:{},deptHours:[]},settings:{tables:{employees:[]},calendar:{workweek:{1:true,2:true,3:true,4:true,5:true}}},ganttV2:{byProject:{}}});
const source=(raw,target='projects',options={})=>{const sheet=M.paste(raw);return M.records(sheet,M.recognize(sheet),{...options,target}).records;};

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

test('visual date grids require range, meaning and date confirmation before they create a schedule',()=>{
  const sheet=M.paste('Projectnummer\tTaak-ID\tTaak\tUren\t2026-12-14\t2026-12-15\t2026-12-16\t2026-12-17\n12\tW\tLassen\t\t\t\t\t');
  sheet.styleCells=[{row:2,column:4,fill:'FF123456'},{row:2,column:5,fill:'FF123456'},{row:2,column:7,fill:'FF123456'}];
  const a=M.recognize(sheet),options={target:'tasks',grid:{from:4,to:7,unit:'day',meanings:{FF123456:{role:'planning'}},confirmed:false}};
  assert.equal(M.gridProposal(sheet).suggested,true);
  assert.equal(M.gridRecords(sheet,a,options).records[0].issues[0].code,'GRID_CONFIRM_REQUIRED');
  options.grid.confirmed=true;const rows=M.gridRecords(sheet,a,options).records;
  assert.equal(rows.length,2);assert.deepEqual(rows.map(row=>[row.values.start,row.values.end]),[['2026-12-14','2026-12-15'],['2026-12-17','2026-12-17']]);
  assert.equal(rows[0].values.hours,null);assert.equal(rows[1].values.hours,null);assert.deepEqual(rows[1].source.grid.columns,[7]);
  const state=empty();state.projects={order:['P'],byId:{P:{id:'P',nr:'12',name:'Hal'}},deptHours:[]};
  const plan=M.buildPlan(state,rows,{target:'tasks'});assert.equal(plan.ok,true,JSON.stringify(plan.errors));
  const imported=M.apply(state,plan);assert.equal(imported.ganttV2.byProject.P.rows.length,2);
  assert.ok(imported.ganttV2.byProject.P.rows.every(row=>row.manualHours===null));assert.equal(imported.planningAssignments,undefined);
  assert.deepEqual(M.apply(imported,plan,{undo:true}),state);
});
test('grid status/department colors cannot silently create a planned bar and missing meanings block',()=>{
  const sheet=M.paste('Projectnummer\tTaak\t2026-12-14\t2026-12-15\n12\tLassen\t\t');sheet.styleCells=[{row:2,column:2,fill:'red'}];const a=M.recognize(sheet);
  const grid={from:2,to:3,unit:'day',confirmed:true,meanings:{red:{role:'status',value:'In uitvoering'}}};
  let row=M.gridRecords(sheet,a,{target:'tasks',grid}).records[0];assert.equal(row.values.status,'In uitvoering');assert.equal(row.values.start,undefined);assert.deepEqual(row.issues,[]);
  grid.meanings.red={role:'department',value:'Montage'};row=M.gridRecords(sheet,a,{target:'tasks',grid}).records[0];assert.equal(row.values.department,'Montage');assert.equal(row.values.end,undefined);
  delete grid.meanings.red;assert.ok(M.gridRecords(sheet,a,{target:'tasks',grid}).records[0].issues.some(issue=>issue.code==='GRID_COLOR_REQUIRED'));
});
test('interrupted periods preserve confirmed total hours and refuse silent division or ambiguous date order',()=>{
  const sheet=M.paste('Projectnummer\tTaak\tUren\t2026-12-14\t2026-12-15\t2026-12-16\n12\tLassen\t48\tx\t\tx');const a=M.recognize(sheet),grid={from:3,to:5,unit:'day',confirmed:true,meanings:{'text-marker':{role:'planning'}}};
  assert.ok(M.gridRecords(sheet,a,{target:'tasks',grid}).records[0].issues.some(issue=>issue.code==='GRID_SPLIT_HOURS_REQUIRED'));
  grid.splitHoursConfirmed=true;const rows=M.gridRecords(sheet,a,{target:'tasks',grid}).records;assert.equal(rows.reduce((sum,row)=>sum+row.values.hours,0),48);assert.deepEqual(rows.map(row=>row.values.hours),[24,24]);
  sheet.rows[0].values[5]='2026-12-14';assert.ok(M.gridRecords(sheet,a,{target:'tasks',grid}).records[0].issues.some(issue=>issue.code==='GRID_DATE_ORDER'));
});

test('calendar imports require explicit semantics, preserve existing exceptions and undo without inventing employees',()=>{
  const state=empty();state.settings.calendar.overrides={'2026-12-01':true};state.settings.tables.employees=[{id:'JAN',name:'Jan',email:'jan@example.test',ma:8,overrides:{'2026-12-02':true}}];
  const global=source('Datum\tNiet werkbaar\n2026-12-24\tja','calendar');
  assert.equal(M.buildPlan(state,global,{target:'calendar'}).errors[0].code,'CALENDAR_CONFIRM_REQUIRED');
  const plan=M.buildPlan(state,global,{target:'calendar',calendarConfirmed:true});assert.equal(plan.ok,true,JSON.stringify(plan.errors));
  const after=M.apply(state,plan);assert.deepEqual(after.settings.calendar.overrides,{'2026-12-01':true,'2026-12-24':true});assert.deepEqual(after.settings.tables.employees,state.settings.tables.employees);assert.deepEqual(M.apply(after,plan,{undo:true}),state);
  const personal=source('Medewerker\tStart\tEinde\tBeschikbaar\nJan\t2026-12-21\t2026-12-22\tnee','calendar');
  assert.equal(M.buildPlan(state,personal,{target:'calendar',calendarConfirmed:true}).errors[0].code,'CALENDAR_SCOPE_CONFLICT');
  const p=M.buildPlan(state,personal,{target:'calendar',calendarScope:'personal',calendarConfirmed:true});assert.equal(p.ok,true,JSON.stringify(p.errors));
  const changed=M.apply(state,p);assert.deepEqual(changed.settings.tables.employees[0].overrides,{'2026-12-02':true,'2026-12-21':true,'2026-12-22':true});assert.equal(changed.settings.tables.employees.length,1);assert.deepEqual(changed.settings.calendar,state.settings.calendar);
  const unknown=source('Medewerker\tDatum\tBeschikbaar\nOnbekend\t2026-12-21\tja','calendar');assert.equal(M.buildPlan(state,unknown,{target:'calendar',calendarScope:'personal',calendarConfirmed:true}).errors[0].code,'PERSON_MATCH_REQUIRED');
});
test('status colors preserve task status separately from dates and invalid values are rejected',()=>{
 const state=empty();state.projects={order:['P'],byId:{P:{id:'P',nr:'12',name:'Hal'}},deptHours:[]};
 const plan=M.buildPlan(state,source('Projectnummer\tTaak\tStatus\n12\tLassen\tIn uitvoering','tasks'),{target:'tasks'});assert.equal(plan.ok,true);const row=M.apply(state,plan).ganttV2.byProject.P.rows[0];assert.equal(row.status,'In uitvoering');assert.equal(row.unscheduled,true);
 assert.equal(M.buildPlan(state,source('Projectnummer\tTaak\tStatus\n12\tLassen\tMogelijk klaar','tasks'),{target:'tasks'}).errors[0].code,'STATUS_UNKNOWN');
});

test('explicit manual unknown hours survive store normalization while legacy automatic budget allocation still works',async()=>{
 const state=empty();state.projects={order:['P'],byId:{P:{id:'P',nr:'12',name:'Hal',deptHours:{Montage:80},needHours:80,status:'In te plannen'}},deptHours:[]};
 const plan=M.buildPlan(state,source('Projectnummer\tTaak\tStart\tEinde\tAfdeling\n12\tNog ramen\t2026-12-14\t2026-12-15\tMontage','tasks'),{target:'tasks'}),imported=M.apply(state,plan);
 imported.ganttV2.byProject.P.rows.push({id:'AUTO',type:'task',name:'Bestaande automatische verdeling',department:'Montage',hoursMode:'auto',hours:0,manualHours:0});imported.ganttV2.byProject.P.sched.AUTO={start:'2026-12-14',end:'2026-12-15',workdays:2};
 const {CWS,state:live}=await browserStoreHarness(imported),row=live.ganttV2.byProject.P.rows.find(row=>row.id!=='AUTO');
 assert.equal(row.hoursMode,'manual');assert.equal(row.manualHours,null);assert.equal(row.hours,null);
 const again=CWS.normalizeState(JSON.parse(JSON.stringify(live)));assert.equal(again.ganttV2.byProject.P.rows.find(r=>r.id===row.id).manualHours,null);
 const facts=JSON.parse(JSON.stringify(CWS.gantt.dailyFacts(again,{recalculate:true})));assert.equal(facts.filter(fact=>fact.taskId===row.id).length,0);assert.ok(facts.some(fact=>fact.taskId==='AUTO'&&fact.hours>0),JSON.stringify(facts));
});

test('confirmed composite import resolves projects and multiple existing-or-explicitly-created resources before dependent tasks atomically',()=>{
 const state=empty(),parts=[...source('Projectnummer\tTaak-ID\tTaak\tMedewerker\tUren\n0014\tA\tLassen\tJan; Boorbank\t24','tasks').map(row=>({...row,target:'tasks'})),...source('Projectnummer\tProjectnaam\n0014\tNieuwe hal','projects').map(row=>({...row,target:'projects'})),...source('Medewerker\tSoort resource\nJan\temployee\nBoorbank\tmachine','resources').map(row=>({...row,target:'resources'}))];
 const plan=M.buildPlan(state,parts,{target:'mixed',createResources:true});assert.equal(plan.ok,true,JSON.stringify(plan.errors));assert.deepEqual(plan.counts,{add:4,update:0,skip:0});
 const after=M.apply(state,plan),pid=after.projects.order[0],task=after.ganttV2.byProject[pid].rows[0];assert.equal(task.resourceIds.length,2);assert.equal(task.manualHours,24);assert.equal(task.unscheduled,true);assert.equal(after.planningAssignments,undefined);assert.equal(after.users,undefined);assert.equal(after.invites,undefined);assert.deepEqual(M.apply(after,plan,{undo:true}).projects,state.projects);
 const missing=parts.filter(row=>row.target!=='resources'),blocked=M.buildPlan(state,missing,{target:'mixed'});assert.equal(blocked.ok,false);assert.ok(blocked.errors.some(error=>error.code==='PERSON_MATCH_REQUIRED'));assert.throws(()=>M.apply(state,blocked),/PLAN_INVALID/);
});

test('complementary task files join only after confirmation, preserve field provenance and block conflicting values',()=>{
 const state=empty();state.projects={order:['P'],byId:{P:{id:'P',nr:'12',name:'Hal'}},deptHours:[]};
 const first=source('Projectnummer\tTaak-ID\tTaak\n12\tT1\tLassen','tasks'),second=source('Projectnummer\tTaak-ID\tUren\n12\tT1\t48','tasks');first[0].source.file='Taken.csv';first[0].source.sheet='Taken';second[0].source.file='Uren.csv';second[0].source.sheet='Uren';
 const options={target:'tasks',joinMatchingTasks:true};let plan=M.buildPlan(state,[...first,...second],options);assert.equal(plan.ok,true,JSON.stringify(plan.errors));assert.equal(plan.counts.add,1);const after=M.apply(state,plan),row=after.ganttV2.byProject.P.rows[0];assert.equal(row.manualHours,48);assert.equal(row.importSource.parts.length,2);assert.equal(row.importSource.cells.hours.sheet,'Geplakte cellen');
 second[0].values.task='Montage';plan=M.buildPlan(state,[...first,...second],options);assert.equal(plan.ok,false);assert.ok(plan.errors.some(error=>error.code==='JOIN_FIELD_CONFLICT'));
 second[0].selected=false;plan=M.buildPlan(state,[...first,...second],options);assert.equal(plan.ok,true);assert.equal(M.apply(state,plan).ganttV2.byProject.P.rows[0].manualHours,null);
});
test('mapped custom fields are retained and updated without dropping unrelated existing custom values',()=>{
 const state=empty(),sheet=M.paste('Projectnummer\tProjectnaam\tKleurcode\n12\tHal\tRAL-9001'),a=M.recognize(sheet);a.mapping[2]='custom:kleur';
 const rows=M.records(sheet,a,{target:'projects'}).records,plan=M.buildPlan(state,rows,{updateFields:['nr','name','customFields']});const after=M.apply(state,plan),id=after.projects.order[0];assert.equal(after.projects.byId[id].customFields.kleur,'RAL-9001');assert.equal(after.projects.byId[id].importSource.customCells.kleur.column,2);
 after.projects.byId[id].customFields.unrelated='houden';sheet.rows[1].values[2]='RAL-9005';const updated=M.apply(after,M.buildPlan(after,M.records(sheet,a,{target:'projects'}).records,{updateFields:['name','customFields']}));assert.deepEqual(updated.projects.byId[id].customFields,{kleur:'RAL-9005',unrelated:'houden'});
});
test('new source versions report missing imported rows while keeping them and unchanged sources intact',()=>{
 const rows=source('Projectnummer\tProjectnaam\n12\tHal\n13\tZuid'),state=M.apply(empty(),M.buildPlan(empty(),rows));const shorter=source('Projectnummer\tProjectnaam\n12\tHal gewijzigd'),plan=M.buildPlan(state,shorter);assert.equal(plan.vanished.length,1);assert.equal(plan.vanished[0].name,'Zuid');const after=M.apply(state,plan);assert.equal(after.projects.order.length,2);assert.ok(Object.values(after.projects.byId).some(p=>p.name==='Zuid'));
 const subtotal=source('Projectnummer\tProjectnaam\tUren\n\tTotaal\t80');assert.ok(subtotal[0].issues.some(issue=>issue.code==='SOURCE_SUMMARY_REVIEW'));
});

test('monthly visual rasters retain true calendar boundaries across years and short date headers require an explicit year',()=>{
 const sheet=M.paste('Projectnummer\tTaak\tdecember 2026\tjanuari 2027\tfebruari 2027\n12\tLassen\tx\t\tx'),a=M.recognize(sheet),grid={from:2,to:4,unit:'month',confirmed:true,meanings:{'text-marker':{role:'planning'}}};const rows=M.gridRecords(sheet,a,{target:'tasks',grid}).records;assert.deepEqual(rows.map(row=>[row.values.start,row.values.end]),[['2026-12-01','2026-12-31'],['2027-02-01','2027-02-28']]);assert.ok(rows.every(row=>!row.issues.length));
 const short=M.paste('Projectnummer\tTaak\t14-12\t15-12\n12\tLassen\tx\tx'),recognized=M.recognize(short),dayGrid={...grid,from:2,to:3,unit:'day'};assert.ok(M.gridRecords(short,recognized,{target:'tasks',grid:dayGrid}).records[0].issues.some(issue=>issue.code==='YEAR_REQUIRED'));const confirmed=M.gridRecords(short,recognized,{target:'tasks',grid:dayGrid,year:2026,yearConfirmed:true});assert.deepEqual(confirmed.records.map(row=>[row.values.start,row.values.end]),[['2026-12-14','2026-12-15']]);
});

test('CSV delimiter detection ignores quoted punctuation and Excel dates reject the nonexistent leap day',()=>{
 const raw='Projectnummer;Projectnaam;Notitie\n0014;"Hal, Noord, Zuid, Oost, West";"a,b,c,d,e,f"';const [row]=source(raw);assert.equal(row.values.nr,'0014');assert.equal(row.values.name,'Hal, Noord, Zuid, Oost, West');assert.equal(row.values.notes,'a,b,c,d,e,f');
 assert.equal(M.date(1).value,'1900-01-01');assert.equal(M.date(59).value,'1900-02-28');assert.equal(M.date(60).error,'DATE_INVALID');assert.equal(M.date(61).value,'1900-03-01');
});

test('resource workweek hours require actual weekday semantics and never turn a total into availability',()=>{
 const state=empty(),rows=source('Medewerker\tE-mail\tMaandag\tDinsdag\nJan\tjan@example.test\t8\t4','resources'),plan=M.buildPlan(state,rows,{target:'resources',createResources:true});assert.equal(plan.ok,true,JSON.stringify(plan.errors));const after=M.apply(state,plan);assert.deepEqual([after.settings.tables.employees[0].ma,after.settings.tables.employees[0].di],[8,4]);assert.equal(after.users,undefined);
 const total=source('Medewerker\tUren\nJan\t40','resources');assert.equal(M.buildPlan(state,total,{target:'resources',createResources:true}).errors[0].code,'RESOURCE_HOURS_MEANING_REQUIRED');
 const over=source('Medewerker\tMaandag\nJan\t25','resources');assert.ok(over[0].issues.some(issue=>issue.code==='RESOURCE_DAY_HOURS_INVALID'));
});

test('confirmed hierarchy creates actual subprojects with stable parent identities and separate phase/task rows without duplicating effort',async()=>{
 const state=empty(),raw='Regeltype\tHiërarchiecode\tProjectnummer\tProjectnaam\tTaak-ID\tTaak\tStart\tEinde\tUren\nProject\t1\t100\tHoofdproject\t\t\t\t\t\nSubproject\t1.1\t100-A\tMontagedeel\t\t\t\t\t\nFase\t1.1.1\t\t\t\tVoorbereiding\t\t\t\nTaak\t1.1.1.1\t\t\tT1\tMontagewerk\t2026-12-14\t2026-12-14\t8',rows=source(raw,'hierarchy');
 const blocked=M.buildPlan(state,rows,{target:'hierarchy'});assert.equal(blocked.ok,false);assert.ok(blocked.errors.some(error=>error.code==='HIERARCHY_CONFIRM_REQUIRED'));assert.deepEqual(state,empty());
 const plan=M.buildPlan(state,rows,{target:'hierarchy',hierarchyConfirmed:true});assert.equal(plan.ok,true,JSON.stringify(plan.errors));const imported=M.apply(state,plan),parent=Object.values(imported.projects.byId).find(p=>p.nr==='100'),child=Object.values(imported.projects.byId).find(p=>p.nr==='100-A');
 assert.equal(imported.projects.order.length,2);assert.equal(child.parentProjectId,parent.id);assert.equal(child.projectKind,'subproject');assert.equal(child.importSource.hierarchy.parentProjectId,parent.id);assert.equal(imported.ganttV2.byProject[parent.id],undefined);
 const model=imported.ganttV2.byProject[child.id],phase=model.rows.find(row=>row.type==='summary'),task=model.rows.find(row=>row.type==='task');assert.equal(phase.name,'Voorbereiding');assert.equal(task.parent,phase.id);assert.equal(task.manualHours,8);assert.equal(model.sched[task.id].start,'2026-12-14');assert.equal(imported.planningAssignments,undefined);
 assert.equal(M.buildPlan(imported,rows,{target:'hierarchy',hierarchyConfirmed:true}).operations.length,0);assert.deepEqual(M.apply(imported,plan,{undo:true}),state);
 const {CWS,state:live}=await browserStoreHarness(imported);assert.equal(live.projects.byId[child.id].parentProjectId,parent.id);const facts=JSON.parse(JSON.stringify(CWS.gantt.dailyFacts(live,{recalculate:true})));assert.equal(facts.reduce((sum,row)=>sum+row.hours,0),8);
});

test('hierarchy code proposals require confirmation and missing parents, phase effort and parent cycles block the entire plan',()=>{
 assert.equal(M.hierarchyProposal({hierarchyCode:'1.2'}),'subproject');assert.equal(M.hierarchyProposal({hierarchyCode:'1.2.1.1'}),'task');assert.equal(M.hierarchyProposal({hierarchyType:'unknown'}),'');
 let rows=source('Regeltype\tProjectnummer\tProjectnaam\nSubproject\t2\tLos deel','hierarchy');assert.ok(M.buildPlan(empty(),rows,{target:'hierarchy',hierarchyConfirmed:true}).errors.some(error=>error.code==='HIERARCHY_PARENT_REQUIRED'));
 rows=source('Regeltype\tProjectnummer\tProjectnaam\tTaak\tUren\nProject\t2\tHoofd\t\t\nFase\t\t\tVerzamelfase\t80','hierarchy');assert.ok(M.buildPlan(empty(),rows,{target:'hierarchy',hierarchyConfirmed:true}).errors.some(error=>error.code==='HIERARCHY_PHASE_VALUES'));
 const state=empty();state.projects={order:['A','B'],byId:{A:{id:'A',nr:'1',name:'A'},B:{id:'B',nr:'2',name:'B',parentProjectId:'A'}}};rows=source('Regeltype\tProjectnummer\tProjectnaam\tBovenliggend project\nSubproject\t1\tA\t2','hierarchy');const plan=M.buildPlan(state,rows,{target:'hierarchy',hierarchyConfirmed:true});assert.equal(plan.ok,false);assert.ok(plan.errors.some(error=>error.code==='HIERARCHY_CYCLE'));assert.throws(()=>M.apply(state,plan),/PLAN_INVALID/);
});

test('native and textual indentation produce only confirmable hierarchy proposals and deselected parents cannot retarget a child silently',()=>{
 const sheet={name:'Indented',rows:[{rowNo:1,values:['Projectnummer','Projectnaam','Taak']},{rowNo:2,values:['1','Root','']},{rowNo:3,values:['1-A','Child','']},{rowNo:4,values:['','','Phase']},{rowNo:5,values:['','','Task']}],styleCells:[{row:3,column:1,indent:1},{row:4,column:2,indent:2},{row:5,column:2,indent:3}]},rows=M.records(sheet,M.recognize(sheet),{target:'hierarchy'}).records;
 assert.deepEqual(rows.map(row=>M.hierarchyProposal(row.values)),['project','subproject','phase','task']);assert.equal(M.buildPlan(empty(),rows,{target:'hierarchy'}).ok,false);rows[0].selected=false;const plan=M.buildPlan(empty(),rows,{target:'hierarchy',hierarchyConfirmed:true});assert.equal(plan.ok,false);assert.ok(plan.errors.some(error=>error.code==='HIERARCHY_PARENT_REQUIRED'));
 const pasted=source('Projectnummer\tProjectnaam\n1\tHoofd\n2\t  Deel','hierarchy');assert.deepEqual(pasted.map(row=>M.hierarchyProposal(row.values)),['project','subproject']);
});

function groupedWeekGrid(width=5,workingDays=false){
  const [labels,weeks,days,task]=Array.from({length:4},(_,i)=>({rowNo:9+i,values:Array(129).fill('')}));
  labels.values.splice(0,9,'Projectnummer','Taak-ID','Naam','','','Duur','Start','Einde','Overig');
  days.values[8]='2026-12-31';
  for(let i=0;i<120;i++){
    const col=i+9,day=new Date(Date.UTC(2027,0,4+i+(workingDays?2*Math.floor(i/5):0))).toISOString().slice(0,10);
    if(i%width===0){labels.values[col]=1+i/width;weeks.values[col]=day;}
    days.values[col]=day;
  }
  task.values.splice(0,3,'12','T-DAY','Montage');
  return {name:'Kalender',rows:[labels,weeks,days,task],styleCells:[{row:10,column:9,fill:'header'},{row:11,column:14,fill:'header'},{row:12,column:128,fill:'blue'}]};
}

test('daily header after grouped weeks keeps field mappings and source row while excluding header styles and preceding dates',()=>{
  for(const [width,working] of [[5,true],[5,false],[7,false]]){
    const sheet=groupedWeekGrid(width,working),before=structuredClone(sheet),a=M.recognize(sheet),p=M.gridProposal(sheet);
    assert.deepEqual([a.headerRow,p.headerRow,p.dateRow,p.from,p.to,p.dates.length],[9,9,11,9,128,120]);
    assert.deepEqual([a.mapping[2],a.mapping[5],a.mapping[6],a.mapping[7]],['name','duration','start','end']);
    assert.deepEqual(p.colors,['blue']);assert.equal(p.dates[0].value,'2027-01-04');
    assert.equal(p.dates[5].value,working?'2027-01-11':'2027-01-09');
    const config={target:'tasks',mapping:{...a.mapping,2:'task'},grid:{dateRow:11,from:9,to:128,unit:'day',meanings:{blue:{role:'planning'}}}};
    assert.deepEqual(M.gridRecords(sheet,a,config).issues.map(i=>i.code),['GRID_CONFIRM_REQUIRED']);
    config.grid.confirmed=true;const result=M.gridRecords(sheet,a,config);
    assert.deepEqual(result.issues,[]);assert.equal(result.records.length,1);
    const row=result.records[0];assert.equal(row.values.start,working?'2027-06-18':'2027-05-03');
    assert.equal(row.values.task,'Montage');assert.equal(row.source.row,12);assert.equal(row.source.cells.task.column,2);
    assert.equal(row.source.grid.dateRow,11);assert.deepEqual(row.source.grid.columns,[128]);
    assert.deepEqual(sheet,before);assert.equal(M.gridProposal(sheet,{dateRow:9}).dateRow,9);
  }
});

test('the daily header proposal never skips a data row, uncertain dates, hidden row, OCR or a gap',()=>{
  for(const adjust of [
    s=>s.rows[1].values[2]='Taakregel',s=>s.rows[2].values[6]='2027-01-04',
    s=>s.rows[2].hidden=true,s=>s.rows[1].rowNo=8,s=>s.rows[2].rowNo=14,
    s=>s.rows[2].values[30]='',s=>s.rows[2].values[30]='2027-12-01',
    s=>s.rows[2].values=s.rows[2].values.map((v,i)=>i<9?'':i),
    s=>s.sourceType='image',s=>s.rows[0].values.fill('',9)
  ]){
    const sheet=groupedWeekGrid();adjust(sheet);
    assert.equal(M.gridProposal(sheet,{headerRow:9}).dateRow,9,String(adjust));
  }
  const adjacent=groupedWeekGrid();adjacent.rows[1].values=adjacent.rows[2].values.slice(0,125);
  assert.equal(M.gridProposal(adjacent).dateRow,11);
  adjacent.rows[2].values[2]='Eerste taak';assert.equal(M.gridProposal(adjacent).dateRow,10);
});

const exampleRows='Werk\tOmschrijving\tGereed\tUren\n19158\tZernike · Montage\tW12\t80u\n18906\tMorskieft · Productie\tW13\t120,0';
const sourceReview={workNumber:true,weekday:5,splitDepartments:true};
const reviewedRows=(choices=sourceReview)=>source(exampleRows,'projects',{year:2027,yearConfirmed:true,sourceReview:choices});
function projectExample(){
  const state=empty();
  state.departments={order:['M','P'],byId:{M:{name:'Montage'},P:{name:'Productie'}}};
  state.projects={order:['p2'],byId:{p2:{id:'p2',nr:'18906',name:'Morskieft',status:'In te plannen',needHours:100,end:'2027-04-20'}},deptHours:[{projectId:'p2',deptId:'P',dept:'P',hours:100}]};
  return state;
}
test('completion weeks in the sample are proposals requiring project number, year and weekday confirmation',()=>{
  const sheet=M.paste(exampleRows),a=M.recognize(sheet);
  assert.deepEqual(a.mapping,{0:'nr',1:'name',2:'end',3:'hours'});
  assert.equal(M.recognize(M.paste('Werk\tOmschrijving\nLaswerk\tHal')).mapping[0],'');
  const missing=M.buildPlan(empty(),source(exampleRows));
  assert.equal(missing.ok,false);
  for(const code of ['WORK_NUMBER_REVIEW','YEAR_REQUIRED'])assert.ok(missing.errors.some(e=>e.code===code));
  for(const weekday of [undefined,0,8,'invalid']){
    const rows=reviewedRows({...sourceReview,weekday});
    assert.equal(rows[0].values.end,null);
    assert.ok(rows[0].issues.some(i=>i.code==='FINISH_WEEK_REVIEW'));
  }
  assert.ok(reviewedRows({weekday:5})[0].issues.some(i=>i.code==='WORK_NUMBER_REVIEW'));
  const noSplit=reviewedRows({workNumber:true,weekday:1});
  assert.equal(noSplit[0].values.end,'2027-03-22');
  assert.equal(noSplit[0].values.name,'Zernike · Montage');
  assert.equal(noSplit[0].projectSplit,undefined);
});
test('confirmed examples preserve Friday, existing dates, departmental totals, repetition and rollback',()=>{
  const state=projectExample(),rows=reviewedRows(),plan=M.buildPlan(state,rows);
  assert.deepEqual(rows.map(r=>r.values.end),['2027-03-26','2027-04-02']);
  assert.deepEqual(plan.counts,{add:1,update:1,skip:0});
  const after=M.apply(state,plan),projects=after.projects;
  assert.equal(projects.byId.p2.end,'2027-04-20');
  assert.equal(projects.byId.p2.needHours,120);
  assert.equal(Object.values(projects.byId).find(p=>p.nr==='19158').name,'Zernike');
  assert.deepEqual(projects.deptHours.map(r=>[r.deptId,r.hours]),[['P',120],['M',80]]);
  assert.equal(M.buildPlan(after,rows).operations.length,0);
  assert.deepEqual(M.apply(after,plan,{undo:true}),state);
  const replace=M.buildPlan(state,reviewedRows({...sourceReview,replaceDates:true}));
  assert.equal(M.apply(state,replace).projects.byId.p2.end,'2027-04-02');
  after.projects.deptHours[0].hours=121;
  assert.throws(()=>M.apply(after,plan,{undo:true}),/IMPORT_CONFLICT/);
});
test('an ambiguous or conflicting allocation, missing department or restricted field choice blocks a split',()=>{
  for(const alter of [
    s=>{s.departments.order=['P'];},
    s=>{s.departments.order.push('P2');s.departments.byId.P2={name:'Productie'};},
    s=>{s.projects.deptHours.push({projectId:'p2',deptId:'M',hours:5});},
    s=>{s.projects.deptHours[0].deptId='M';},
    s=>{s.departments.byId.P.active=false;}
  ]){
    const state=projectExample();alter(state);const before=structuredClone(state);
    const plan=M.buildPlan(state,reviewedRows());
    assert.ok(plan.errors.some(e=>e.code==='PROJECT_DEPARTMENT_REVIEW'));
    assert.throws(()=>M.apply(state,plan),/PLAN_INVALID/);assert.deepEqual(state,before);
  }
  assert.equal(M.buildPlan(projectExample(),reviewedRows(),{updateFields:['name']}).ok,false);
});

test('P38 a single separator before three digits in text requires an explicit decision per source cell',()=>{
  for(const sample of ['1.250','1,250','123,000 hours','12.345 uur','1.000 Std.']){
    assert.equal(M.hours(sample).error,'HOURS_AMBIGUOUS');
  }
  for(const [sample,result] of [[1.234,1.234],[1250,1250],['0,125',.125],['1234.567',1234.567],['1.250,00',1250],['1,250.00',1250],['1250',1250],['1,25',1.25],['1.25',1.25],['',null],['0',0]]){
    assert.deepEqual(M.hours(sample),{value:result});
  }
  const sheet=M.paste('Projectnummer;Projectnaam;Uren\n001;Noord;1.250\n002;Zuid;1,250'),hourReviews=new WeakMap();
  const records=()=>M.records(sheet,M.recognize(sheet),{target:'projects',hourReviews}).records;
  const first=records(),plan=M.buildPlan(empty(),first);
  assert.equal(first[0].values.hours,null);
  assert.deepEqual(first[0].hourChoices[0].choices,{decimal:1.25,thousands:1250});
  assert.equal(plan.ok,false);assert.throws(()=>M.apply(empty(),plan),/PLAN_INVALID/);
  hourReviews.set(sheet.rows[1],{2:{raw:'1.250',choice:'thousands',field:'hours'}});
  assert.equal(M.buildPlan(empty(),records()).ok,false);
  hourReviews.set(sheet.rows[2],{2:{raw:'1,250',choice:'decimal',field:'hours'}});
  const chosen=records();assert.deepEqual(chosen.map(row=>row.values.hours),[1250,1.25]);
  assert.deepEqual(chosen.map(row=>row.raw.hours),['1.250','1,250']);
  assert.equal(M.buildPlan(empty(),chosen).ok,true);
  sheet.rows[1].values[2]='1.500';
  assert.equal(records()[0].issues[0].code,'HOURS_AMBIGUOUS');
  assert.equal(source('Project,Hours\nNorth,1,250')[0].issues[0].code,'CSV_EXTRA_CELLS');
  assert.equal(source('Project,Hours\nNorth,"1,250"')[0].issues[0].code,'HOURS_AMBIGUOUS');
  assert.equal(source('Project;Hours\nNorth;1,250','board')[0].issues.length,0);
});

test('P38 resource and derived hour fields retain numeric XLSX precision and check ambiguous text before calculation',()=>{
  const sheet=M.paste('Projectnummer\tTaak\tBestede uren\tResterende uren\tMachine-uren\n12\tTekenen\t1.234\t1,250\t3.141');
  const read=()=>M.records(sheet,M.recognize(sheet),{target:'tasks'}).records;
  assert.deepEqual(read()[0].issues.map(issue=>issue.code),Array(3).fill('HOURS_AMBIGUOUS'));
  sheet.rows[1].values.splice(2,3,1.234,1.25,3.141);
  const [row]=globalThis.CWSSmartImportDerived.deriveRecords(read());
  assert.deepEqual(row.issues,[]);
  assert.deepEqual([row.values.actualHours,row.values.remainingHours,row.values.machineHours],[1.234,1.25,3.141]);
  const resource=M.paste('Medewerker;Maandag\nJan;1,250'),hourReviews=new WeakMap();
  const record=()=>M.records(resource,M.recognize(resource),{target:'resources',hourReviews}).records[0];
  assert.equal(record().issues[0].code,'HOURS_AMBIGUOUS');
  hourReviews.set(resource.rows[1],{1:{raw:'1,250',field:'mondayHours',choice:'thousands'}});
  assert.equal(record().issues[0].code,'RESOURCE_DAY_HOURS_INVALID');
});
