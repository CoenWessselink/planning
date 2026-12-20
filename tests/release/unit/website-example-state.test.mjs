import test from 'node:test';
import assert from 'node:assert/strict';
import {exampleProject} from '../../../website/example-project.mjs';
import {websiteExampleState} from '../../../scripts/media/website-example-state.mjs';

for(const language of ['nl','en','de'])test('website capture preserves the shared '+language+' case and person-hour balances',()=>{
 const example=exampleProject(language),state=websiteExampleState(language);
 assert.deepEqual(example.capacity,{available:32,required:16,assigned:13,unassigned:3});
 assert.equal(state.company.name.includes('CWS dagplanning B0'),false);
 assert.deepEqual(state.projects.order,example.projects.map(p=>p.id));
 assert.equal(state.gantt.hoursByDay[example.date].PR,16);
 for(const project of example.projects){
  assert.equal(state.projects.byId[project.id].name,project.name);
  assert.equal(state.projects.byId[project.id].needHours,project.requiredHours);
  assert.equal(state.projects.deptHours.find(p=>p.projectId===project.id).hours,project.requiredHours);
 }
 let required=0,assigned=0;
 for(const task of example.tasks){
  const booking=state.planningAssignments.find(row=>row.id===task.id);
  const row=state.ganttV2.byProject[task.projectId].rows.find(row=>row.id==='T-'+task.id);
  assert.equal(booking.title,task.title);assert.equal(row.name,task.title);
  assert.equal(booking.hours,task.hours);assert.equal(booking.sourceHours,task.hours);
  assert.equal(row.hours,task.hours);assert.equal(row.manualHours,task.hours);assert.equal(row.dailyHoursOverrides[example.date],task.hours);
  assert.equal(row.resourceId,task.employeeIds[0]);
  assert.equal(booking.date,example.date);assert.equal(booking.startTime,task.startTime);assert.equal(booking.endTime,task.endTime);
  assert.deepEqual(booking.employeeIds,task.employeeIds);
  const minutes=time=>Number(time.slice(0,2))*60+Number(time.slice(3));
  required+=booking.hours;assigned+=(minutes(booking.endTime)-minutes(booking.startTime))/60*booking.employeeIds.length;
 }
 assert.equal(required,16);assert.equal(assigned,13);assert.equal(required-assigned,3);
});
