import test from 'node:test';
import assert from 'node:assert/strict';
import '../../../js/core/planboard-team-model.js';
import '../../../js/core/dayplanning_model.js';
import '../../../js/core/smart-import-model.js';
import {dayPlanningB0} from '../helpers/dayplanning-fixture.mjs';

const M=globalThis.CWSSmartImportModel;
const options={target:'tasks'};
function fixture(){
  const state=dayPlanningB0();
  state.settings.datasets={teams:{order:['A','B'],byId:{
    A:{name:'Montage Noord',employeeIds:['JAN','PIET'],resourceBookings:[{resourceId:'BUS',quantity:1}]},
    B:{name:'Lasploeg Zuid',employeeIds:['PIET','AHMED'],resourceBookings:[{resourceId:'LB2',quantity:1}]}
  }}};
  return state;
}
function rows(team='Montage Noord | Lasploeg Zuid',extra='Lisa',machine='Lasbank 2',equipment='Bedrijfsbus 1',hours='12',header='Ploegen'){
  const sheet=M.paste('Projectnummer\tTaak-ID\tTaak\t'+header+'\tMedewerkers\tMachine\tMiddelen\tUren\nP-26041\tNE1\tBordes aflassen\t'+[team,extra,machine,equipment,hours].join('\t'));
  return M.records(sheet,M.recognize(sheet),options).records;
}
const imported=state=>state.ganttV2.byProject['P-26041'].rows.find(row=>row.importSource?.taskId==='NE1');

test('P38 a combined crew, explicitly named people and two duplicate tools keep distinct identities and one task budget',()=>{
  const state=fixture(),before=structuredClone(state);
  const plan=M.buildPlan(state,rows(),options);
  assert.ok(plan.ok,JSON.stringify(plan.errors));
  assert.deepEqual(state,before);
  assert.deepEqual(plan.items[0].allocation,{teams:['Montage Noord','Lasploeg Zuid'],members:['Lisa','Jan','Piet','Ahmed'],equipment:['Lasbank 2 × 1','Bedrijfsbus 1 × 1']});
  const after=M.apply(state,plan),row=imported(after);
  assert.deepEqual(row.teamIds,['A','B']);
  assert.deepEqual(row.employeeIds,['LISA','JAN','PIET','AHMED']);
  assert.equal(row.resourceBookings.length,2);
  assert.equal(row.resourceIds.length,6);
  assert.equal(row.manualHours,12);
  assert.equal(row.unscheduled,true);
  for(const field of ['planningAssignments','users','invites','settings','resources'])assert.deepEqual(after[field],before[field]);
  assert.equal(M.buildPlan(after,rows(),options).operations.length,0);
  assert.deepEqual(M.apply(after,plan,{undo:true}),before);
});
test('P38 revalidate the crew at commit, preserve old snapshots on notes-only edits and leave later edits intact',()=>{
  const state=fixture(),plan=M.buildPlan(state,rows(),options),after=M.apply(state,plan);
  state.settings.datasets.teams.byId.A.employeeIds=['PIET'];
  assert.throws(()=>M.apply(state,plan),/IMPORT_CONFLICT/);
  const preservation=M.apply(after,M.buildPlan(after,rows('UNKNOWN','','','','15'),{...options,updateFields:['hours']}));
  assert.deepEqual(imported(preservation).teamSnapshots,imported(after).teamSnapshots);
  assert.equal(imported(preservation).manualHours,15);
  assert.throws(()=>M.apply(preservation,plan,{undo:true}),/IMPORT_CONFLICT/);
});
test('P38 blank team keeps the link unless explicitly cleared, and a separate resource column survives',()=>{
  const after=M.apply(fixture(),M.buildPlan(fixture(),rows(),options));
  assert.equal(M.buildPlan(after,rows(''),options).operations.length,0);
  const clear=M.buildPlan(after,rows(''),{...options,clearFields:['team']});
  const cleared=imported(M.apply(after,clear));
  assert.deepEqual(cleared.teamIds,[]);
  assert.deepEqual(cleared.employeeIds,['LISA']);
  assert.deepEqual(cleared.resourceIds,['LISA','LB2','BUS']);
});
test('P38 no guessing about missing, archived, duplicate or invalid teams or conflicting quantities',()=>{
  for(const [mutate,code] of [
    [st=>delete st.settings.datasets.teams.byId.A,'TEAM_MATCH_REQUIRED'],
    [st=>st.settings.datasets.teams.byId.A.archived=true,'TEAM_INACTIVE'],
    [st=>st.settings.datasets.teams.byId.B.name='Montage Noord','TEAM_AMBIGUOUS'],
    [st=>st.settings.datasets.teams.byId.A.employeeIds.push('UNKNOWN'),'TEAM_INACTIVE'],
    [st=>st.settings.datasets.teams.byId.A.resourceBookings[0].quantity=3,'TEAM_QUANTITY_CONFLICT'],
    [st=>st.resources.byId.BUS.active=false,'PERSON_MATCH_REQUIRED']
  ]){
    const state=fixture();mutate(state);
    const plan=M.buildPlan(state,rows('Montage Noord'),options);
    assert.equal(plan.ok,false);assert.equal(plan.errors[0]?.code,code);
    assert.throws(()=>M.apply(state,plan),/PLAN_INVALID/);
  }
});
test('P38 English crew and German Kolonne headings resolve only the selected tenant team',()=>{
  for(const header of ['Ploeg','Crew','Teams','Kolonne']){
    const plan=M.buildPlan(fixture(),rows('A','','','','8',header),options);
    assert.ok(plan.ok,JSON.stringify(plan.errors));assert.deepEqual(plan.items[0].allocation.teams,['Montage Noord']);
  }
});
test('P38 dated demand exposes the approved team to the board, retaining one source of hours and equipment',()=>{
  const state=fixture(),task=state.ganttV2.byProject['P-26041'].rows[1],data=rows('A','','','','4');
  data[0].values.taskId=task.id;
  const after=M.apply(state,M.buildPlan(state,data,options));
  after.planningAssignments=after.planningAssignments.filter(a=>a.ganttTaskId!==task.id);
  const list=globalThis.CWS_DayPlanningModel.list(after).filter(row=>row.ganttTaskId===task.id);
  assert.equal(list.length,1);assert.equal(list[0].hours,4);
  assert.deepEqual(list[0].teamIds,['A']);
  assert.deepEqual(list[0].employeeIds,['JAN','PIET']);
  assert.deepEqual(list[0].resourceBookings,[{resourceId:'BUS',quantity:1}]);
});
