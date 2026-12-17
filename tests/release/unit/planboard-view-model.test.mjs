import test from 'node:test';
import assert from 'node:assert/strict';
import '../../../js/core/planboard-view-model.js';
const M=globalThis.CWSPlanboardViews;
test('legacy named views gain stable identities without copying private lines or changing input',()=>{
  const input=[{name:'Montage',state:{date:'2026-12-14',layout:'calendar',orders:{calendar:['A'],weekdays:['ma'],table:['B']},classicLines:[{text:'Privé'}],darkMode:true,savedViews:[1]}}],before=JSON.stringify(input),views=M.records(input);assert.equal(views[0].id,M.records(input)[0].id);assert.equal(views[0].period,'fixed');assert.deepEqual(views[0].state.orders,{calendar:['A'],weekdays:['ma']});assert.equal(views[0].state.classicLines,undefined);assert.equal(views[0].state.darkMode,undefined);assert.equal(JSON.stringify(input),before);
  assert.equal(M.records([{name:'',state:{}},{name:'Geen bron'},...input,...input]).length,1);
});
test('relative views follow calendar boundaries while explicit fixed dates remain fixed',()=>{
  const base={id:'V',state:{date:'2026-12-14',layout:'board',scale:'month',periodDays:0}};
  assert.deepEqual(M.periodPatch({...base,period:'fixed'},'2027-01-04'),{date:'2026-12-14'});
  assert.deepEqual(M.periodPatch({...base,period:'this-week'},'2027-01-01'),{date:'2026-12-28',scale:'day',periodDays:7,datedPeriod:''});
  assert.deepEqual(M.periodPatch({...base,period:'next-two-weeks'},'2026-12-28'),{date:'2026-12-28',scale:'day',periodDays:14,datedPeriod:''});
  assert.equal(M.periodPatch({...base,period:'this-month'},'2028-02-29').periodDays,29);assert.equal(M.periodPatch({...base,period:'this-month'},'2027-02-14').periodDays,28);
  assert.equal(M.resolve({...base,period:'today'},'2027-01-04').date,'2027-01-04');assert.equal(M.resolve({...base,period:'today'},'2027-01-04').activePresetId,'V');
  assert.equal(M.periodPatch({...base,state:{date:'2026-99-99'}},'2027-01-04').date,'2027-01-04');assert.throws(()=>M.resolve(base,'2026-99-99'),/VIEW_DATE_INVALID/);
});
test('templates only filter unique existing departments and never create a department or booking',()=>{
  const departments=[{id:'WVB',name:'Werkvoorbereiding'},{id:'PR',name:'Productie'},{id:'MO',name:'Montage'}],before=JSON.stringify(departments);
  for(const [key,id,layout]of [['engineering','WVB','work-stock'],['workshop','PR','work-sequence'],['assembly','MO','board']]){const result=M.template(key,{today:'2026-12-17',departments});assert.equal(result.patch.departmentId,id);assert.equal(result.patch.layout,layout);assert.equal(result.missingDepartment,false);assert.equal(result.patch.planningAssignments,undefined);}
  assert.equal(M.template('assembly',{today:'2026-12-17',departments:[]}).patch.departmentId,'');assert.equal(M.template('assembly',{today:'2026-12-17',departments:[{id:'A',name:'Montage'},{id:'B',name:'Uitvoering'}]}).missingDepartment,true);assert.equal(JSON.stringify(departments),before);
});
