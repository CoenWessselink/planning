import test from 'node:test';
import assert from 'node:assert/strict';
import {onRequestGet as identity} from '../../../functions/api/identity.js';
import {onRequestGet as readState,onRequestPut as saveState} from '../../../functions/api/state.js';
import {onRequestGet as history,onRequest as method} from '../../../functions/api/project-history.js';
import {onRequestPut as putUser} from '../../../functions/api/users.js';
import {createMigratedDb} from '../helpers/d1-sqlite.mjs';
import {makeContext,makeRequest,jsonBody} from '../helpers/context.mjs';
import {dayPlanningB0} from '../helpers/dayplanning-fixture.mjs';
const ctx=(db,path,options={})=>makeContext(db,makeRequest('http://127.0.0.1'+path,options));
const read=db=>readState(ctx(db,'/api/state?payload=raw-state')).then(jsonBody);
const save=(db,state,version)=>saveState(ctx(db,'/api/state',{method:'PUT',body:{state,baseVersion:version}}));
async function setup(t){const db=createMigratedDb();t.after(()=>db.close());await identity(ctx(db,'/api/identity'));const response=await save(db,dayPlanningB0(),1);assert.equal(response.status,200,await response.text());await db.prepare('DELETE FROM audit_log').run();return{db,state:await read(db)};}
test('project and task history returns real old/new values and filters other project changes from the same atomic save',async t=>{
 const {db,state}=await setup(t);state.projects.byId['P-26041'].name='Hal Noord nieuw';state.projects.byId['P-26042'].name='Andere klant geheim';state.ganttV2.byProject['P-26041'].rows.find(row=>row.id==='T-N01').notes='Instructie';
 const saved=await save(db,state,2);assert.equal(saved.status,200,await saved.text());
 let response=await history(ctx(db,'/api/project-history?projectId=P-26041'));assert.equal(response.status,200,await response.clone().text());const project=await jsonBody(response);assert.equal(project.events.length,1);assert.ok(project.events[0].actor);assert.ok(project.events[0].at);assert.ok(project.events[0].changes.every(change=>change.projectId==='P-26041'));assert.ok(!JSON.stringify(project).includes('Andere klant geheim'));assert.ok(project.events[0].changes.some(change=>change.oldValue==='Hal Noord'&&change.newValue==='Hal Noord nieuw'));
 response=await history(ctx(db,'/api/project-history?projectId=P-26041&taskId=T-N01'));const task=await jsonBody(response);assert.ok(task.events[0].changes.every(change=>change.taskId==='T-N01'));assert.ok(task.events[0].changes.some(change=>change.newValue==='Instructie'));
 assert.equal((await history(ctx(db,'/api/project-history?projectId=foreign'))).status,404);assert.equal((await history(ctx(db,'/api/project-history?projectId=P-26041&taskId=foreign'))).status,404);assert.equal((await history(ctx(db,'/api/project-history?projectId=P-26041&cursor=bad'))).status,404);
 for(const cursor of ['0','-1','9007199254740992','9'.repeat(400)])assert.equal((await history(ctx(db,'/api/project-history?projectId=P-26041&cursor='+cursor))).status,404);
 const before=await read(db);await history(ctx(db,'/api/project-history?projectId=P-26041'));assert.deepEqual(await read(db),before);
 await db.prepare(`UPDATE cws_companies SET module_ids_json='["projecten"]' WHERE id='internal'`).run();
 const projectOnly=await jsonBody(await history(ctx(db,'/api/project-history?projectId=P-26041')));assert.ok(projectOnly.events.flatMap(event=>event.changes).every(change=>change.path.startsWith('projects.byId.P-26041.')));assert.ok(!JSON.stringify(projectOnly).includes('Instructie'));assert.equal((await history(ctx(db,'/api/project-history?projectId=P-26041&taskId=T-N01'))).status,404);
});
test('history uses current company and role authorization; ordinary viewer cannot read or write audit data',async t=>{
 const {db}=await setup(t);const created=await putUser(ctx(db,'/api/users',{method:'PUT',body:{email:'reader@example.test',displayName:'Reader',role:'viewer'}}));assert.equal(created.status,200,await created.text());
 const denied=await history(ctx(db,'/api/project-history?projectId=P-26041',{email:'reader@example.test'}));assert.equal(denied.status,403);assert.equal((await method()).status,405);
 const missingCompany=await history(ctx(db,'/api/project-history?projectId=P-26041',{headers:{'X-CWS-Company':'foreign-company'}}));assert.ok([403,404,409].includes(missingCompany.status),String(missingCompany.status)+' '+await missingCompany.text());
});

test('P18 a reassignment on the planboard appears in project and Gantt task history',async t=>{
  const {db,state}=await setup(t);
  const booking=state.planningAssignments.find(a=>a.id==='N02');
  booking.employeeIds=['PIET'];
  const saved=await save(db,state,2);assert.equal(saved.status,200,await saved.text());
  for(const scope of ['','&taskId=T-N02']){
    const result=await jsonBody(await history(ctx(db,'/api/project-history?projectId=P-26041'+scope)));
    const change=result.events.flatMap(e=>e.changes).find(c=>c.path==='planningAssignments.N02.employeeIds');
    assert.equal(change?.taskId,'T-N02');assert.equal(change.projectId,'P-26041');
    assert.deepEqual(change.oldValue,['JAN']);assert.deepEqual(change.newValue,['PIET']);
  }
});
