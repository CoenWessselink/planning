import test from 'node:test';
import assert from 'node:assert/strict';
import '../../../js/core/sector-templates.js';

test('53 selectable templates cover 12 sectors and copy into distinct, internally linked task sets',()=>{
  const {entries,instantiate}=globalThis.CWSSectorTemplates;
  assert.equal(entries.length,53);assert.equal(new Set(entries.map(e=>e.sector)).size,12);
  assert.equal(new Set(entries.map(e=>e.id)).size,53);
  for(const entry of entries){
    const first=instantiate(entry,entry.id),copy=instantiate(entry,'copy-'+entry.id);
    const tasks=first.phases.flatMap(p=>p.tasks),copied=copy.phases.flatMap(p=>p.tasks);
    assert.ok(tasks.length>=4);assert.equal(tasks[0].pred,'');
    tasks.forEach((task,i)=>{assert.equal(task.hours,0);assert.notEqual(task.id,copied[i].id);if(i)assert.equal(task.pred,tasks[i-1].id+'FS');});
    assert.equal(new Set(tasks.map(t=>t.id)).size,tasks.length);
  }
});
