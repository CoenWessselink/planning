import assert from 'node:assert/strict';
import {test} from 'node:test';
import {exampleProject,EXAMPLE_ASSET_VERSION} from '../../../website/example-project.mjs';
import {websiteExampleState} from '../../../scripts/media/website-example-state.mjs';
import {projectOverview} from '../../../website/home-planning.mjs';

// Expected totals describe the fictional staffing scenario independently of the
// renderers: two people for 2 h, one for 3 h, then three 2 h assignments.
for(const language of ['nl','en','de'])test('one website case keeps project demand and actual allocations distinct · '+language,()=>{
 const example=exampleProject(language),state=websiteExampleState(language);
 assert.equal(example.date,'2026-12-07');assert.equal(example.tasks.length,5);
 assert.deepEqual(example.capacity,{available:32,required:16,assigned:13,unassigned:3});
 assert.deepEqual(example.projects.map(p=>p.requiredHours),[12,4]);
 assert.equal(new Set(example.tasks.flatMap(t=>t.employeeIds)).size,4);
 assert.deepEqual(state.projects.order,example.projects.map(p=>p.id));
 for(const project of example.projects){
  assert.equal(state.projects.byId[project.id].name,project.name);
  assert.equal(state.projects.deptHours.find(p=>p.projectId===project.id).hours,project.requiredHours);
 }
 for(const task of example.tasks){
  const booking=state.planningAssignments.find(b=>b.id===task.id);
  assert.equal(booking.title,task.title);assert.equal(booking.date,example.date);
  assert.equal(booking.projectId,task.projectId);assert.equal(booking.hours,task.hours);
  assert.deepEqual(booking.employeeIds,task.employeeIds);
  assert.equal(booking.startTime,task.startTime);assert.equal(booking.endTime,task.endTime);
  const row=state.ganttV2.byProject[task.projectId].rows.find(r=>r.id===booking.ganttTaskId);
  assert.equal(row.name,task.title);assert.equal(row.hours,task.hours);
  assert.equal(row.dailyHoursOverrides[example.date],task.hours);
 }
 assert.equal(state.gantt.hoursByDay[example.date].PR,16);
 const overview=projectOverview(language,true);
 assert.ok(overview.includes(example.name));assert.ok(overview.includes(example.dateLabel));
 for(const task of example.tasks){assert.ok(overview.includes(task.title));assert.ok(overview.includes(task.startTime+'–'+task.endTime));}
 assert.equal((overview.match(/data-example-project=/g)||[]).length,2);
});
test('website cases are independent values and immutable asset URLs have a new version',()=>{
 const first=exampleProject('nl');first.tasks[0].employeeIds.push('WRONG');first.people.JAN='Changed';
 assert.deepEqual(exampleProject('nl').tasks[0].employeeIds,['JAN','PIET']);
 assert.equal(exampleProject('nl').people.JAN,'Jan');
 assert.equal(EXAMPLE_ASSET_VERSION,'?v=20261220-case-r11');
 assert.throws(()=>exampleProject('fr'),/Unsupported example language/);
});
