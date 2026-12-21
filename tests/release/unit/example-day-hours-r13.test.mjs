import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';
import {browserStoreHarness} from '../helpers/browser-store-vm.mjs';
import {createStarterDemo} from '../../../functions/api/_starter_demo.js';
import {TRIAL_SECTORS} from '../../../functions/api/_trial_sectors.js';
import '../../../js/core/dayplanning_model.js';

const M = globalThis.CWS_DayPlanningModel, now = new Date('2026-12-21T11:00:00Z');
const start = '2026-12-21', end = '2026-12-27';
const script = file => fs.readFileSync(new URL('../../../js/'+file,import.meta.url),'utf8');
const sandbox = {window:{}, Date, Intl};
vm.runInNewContext(script('demo/fixtures.js'), sandbox);
const fixtures = sandbox.window.CWSDemoFixtures;
const starter = sector => createStarterDemo({sector,now}).state;
const sum = values => values.reduce((n,value) => n+value,0);
const near = (a,b) => assert.ok(Number.isFinite(a) && Math.abs(a-b)<0.0001, a+' vs '+b);
function weekly(state) {
  const items = M.list(state).filter(i => i.date >= start && i.date <= end);
  const employees = M.resources(state).filter(r => r.type==='employee');
  const loads = employees.map(r => M.resourceLoad(state,r,items,start,end));
  const totals = M.metrics(state,items);
  assert.ok(items.length>0);
  assert.equal(totals.unknownAssignedCount,0);
  assert.equal(totals.unassignedHours,0);
  assert.equal(totals.overassignedHours,0);
  assert.ok(loads.every(row => Number.isFinite(row.planned) && Number.isFinite(row.free)));
  near(sum(loads.map(r => r.planned)), totals.requiredHours);
  near(sum(loads.map(r => r.free)), employees.length*40-totals.requiredHours);
  return totals.assignedHours;
}

test('all public examples and starter companies use known employee day shares exactly once',async()=>{
  for (const [source,branches,create] of [
    ['public',Object.keys(fixtures.sectors),s=>fixtures.create(s,now)],
    ['company',[null,...Object.keys(TRIAL_SECTORS)],starter]
  ]) {
    for(const sector of branches){
      const {state} = await browserStoreHarness(create(sector));
      const before = JSON.stringify(state);
      const hours = weekly(state);
      if(sector==='staalbouwer') near(hours,source==='public'?260.666665:40);
      const expected = sum(Object.values(state.gantt.hoursByDay).flatMap(d=>Object.values(d)));
      near(M.metrics(state).assignedHours,expected+(source==='public'?2:0));
      assert.equal(JSON.stringify(state),before);
    }
  }
});

test('uncached Gantt fallback uses the allocated daily hours, including older starter examples',async()=>{
  const {CWS,state} = await browserStoreHarness(starter('staalbouwer'));
  delete state.gantt.sourcesByDay;
  const local = {window:{CWS},document:{addEventListener(){}},console,Date,Map,Set,Math,URL};
  for(const name of ['interactive_planning.js','dayplanning_model.js']) vm.runInNewContext(script('core/'+name),local);
  const model = local.window.CWS_DayPlanningModel;
  const items = model.list(state).filter(i=>i.date>=start&&i.date<=end);
  assert.equal(model.metrics(state,items).assignedHours,40);
  assert.equal(state.gantt.sourcesByDay,undefined);
});

test('only fictitious single-person work qualifies, while timed overrides replace the original day',async()=>{
  const {state} = await browserStoreHarness(starter('staalbouwer'));
  const first = M.list(state).find(row=>row.date===start);
  assert.equal(first.bookingMode,'daily-hours');
  const employee = state.resources.byId[first.employeeIds[0]];
  const day = state.gantt.sourcesByDay[start][first.departmentId][0];
  const checkUnknown = () => {
    const rows = M.list(state).filter(row=>row.date===start);
    assert.equal(M.metrics(state,rows).assignedHours,null);
    assert.equal(M.resourceLoad(state,employee,rows,start,start).free,null);
  };
  state.meta.starterDemo.fictitious=false; checkUnknown();
  state.meta.starterDemo.fictitious=true; employee.isDemo=false; checkUnknown();
  employee.isDemo=true; day.requiredPeople=2; checkUnknown(); delete day.requiredPeople;
  day.hours=null; checkUnknown();
  day.hours=0; assert.equal(M.metrics(state,M.list(state),start).assignedHours,0);
  day.hours=8;
  const manual = M.materialize(state,first,{startTime:'09:00',endTime:'11:00'});
  state.planningAssignments=[manual];
  const rows=M.list(state).filter(row=>row.date===start);
  assert.equal(rows.length,1);
  assert.equal(M.metrics(state,rows).assignedHours,2);
  assert.equal(M.metrics(state,rows).unassignedHours,6);
  delete manual.bookingMode; manual.startTime=''; manual.endTime=''; checkUnknown();
});
