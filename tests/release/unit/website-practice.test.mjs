import assert from 'node:assert/strict';
import test from 'node:test';
import {readFile} from 'node:fs/promises';
import {exampleData,languages,practicePath} from '../../../scripts/growth/practice.mjs';
const cases=JSON.parse(await readFile(new URL('../../../website/practice-examples.json',import.meta.url),'utf8'));

test('24 trade scenarios reconcile task effort, gross and net capacity, overload and the explicit rescheduling scenario',()=>{
 assert.equal(cases.length,24);assert.equal(new Set(cases.map(c=>c.id)).size,24);
 for(const c of cases){
  assert.equal(c.tasks.length,4,c.id);
  assert.equal(c.firstWeekHours,c.tasks[0].hours+c.tasks[1].hours,c.id);
  assert.equal(c.available,c.staff*5*8-c.absence,c.id);
  assert.equal(c.required,c.firstWeekHours+c.otherHours,c.id);
  assert.equal(c.balance,c.available-c.required,c.id);
  assert.ok(c.balance<0&&c.balance+c.shiftHours>=0,c.id);
  assert.ok(c.shiftHours<=c.firstWeekHours,c.id);
  for(const l of languages)for(const text of [c.project,c.lead,c.constraint,c.decision,c.control])assert.ok(text[l]?.length>20,c.id+l);
 }
});

test('each language supplies the same four tasks and numeric hours in Excel, Gantt, weekly and capacity tools',()=>{
 for(const c of cases)for(const l of languages){
  const d=exampleData(c,l);
  assert.equal(d.excel.reduce((n,r)=>n+r[5],0),c.tasks.reduce((n,t)=>n+t.hours,0));
  assert.equal(d.week.reduce((n,r)=>n+r[4],0),c.firstWeekHours);
  assert.ok(d.week.every(r=>r[0]>='2027-02-01'&&r[0]<='2027-02-05'&&r[4]>0&&r[4]<=8));
  const daily=new Map();for(const [date,person,,,hours] of d.week){const key=date+person;daily.set(key,(daily.get(key)||0)+hours)}
  assert.ok([...daily.values()].every(h=>h<=8));
  assert.deepEqual(d.capacity,[c.staff,5,8,c.absence,c.required]);
  assert.equal(d.href,practicePath(l,c.slugs[l]));
  assert.deepEqual(d.gantt,d.excel.map(r=>[r[1],r[3],r[4]]));
 }
});
