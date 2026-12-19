import test from 'node:test';
import assert from 'node:assert/strict';
import {onRequestGet as identity} from '../../../functions/api/identity.js';
import {onRequestGet as readState,onRequestPut as saveState} from '../../../functions/api/state.js';
import {onRequestGet as inbox,onRequestPut as putRule} from '../../../functions/api/planning/activity-notifications.js';
import {onRequestPut as putUser} from '../../../functions/api/users.js';
import {createMigratedDb} from '../helpers/d1-sqlite.mjs';
import {makeContext,makeRequest,jsonBody} from '../helpers/context.mjs';
import {handoffPlanning} from '../helpers/activity-handoff-fixture.mjs';

test('explicit engineering → production → coating → assembly releases persist once and failed prerequisites cannot notify or advance work',async t=>{
 const db=createMigratedDb();t.after(()=>db.close());
 const ctx=(path,options={})=>makeContext(db,makeRequest('http://127.0.0.1/api/'+path,options));
 await identity(ctx('identity'));
 let version=1;
 const read=()=>readState(ctx('state?payload=raw-state')).then(jsonBody);
 const save=state=>saveState(ctx('state',{method:'PUT',body:{state,baseVersion:version}}));
 const commit=async state=>{
   const response=await save(state);assert.equal(response.status,200,await response.text());version++;
   return read();
 };
 const email='checker@example.test',url='planning/activity-notifications';
 const messages=async()=> (await jsonBody(await inbox(ctx(url,{email})))).messages;
 const attempt=async(state,mutate,code)=>{
   const next=structuredClone(state),before=await messages(),persisted=await read();mutate(next.planningAssignments,next);
   const response=await save(next),error=await jsonBody(response);
   assert.equal(response.status,409,JSON.stringify(error));assert.ok(JSON.stringify(error).includes(code),JSON.stringify(error));
   assert.deepEqual(await read(),persisted);assert.deepEqual(await messages(),before);
 };
 let state=await commit(handoffPlanning());
 const member=await putUser(ctx('users',{method:'PUT',body:{email,role:'viewer',displayName:'Checker'}}));
 assert.equal(member.status,200,await member.text());
 const model=globalThis.CWS_ActivityDetailsModel;
 const signals=row=>model.signals(state,[row],row.date);
 const ids=['ENG','PR','CON','MON'];
 for(const id of ids){
   const rule=await putRule(ctx(url,{method:'PUT',body:{id:'status-'+id,assignmentId:id,field:'status',active:true,channel:'in_app',version:0,recipients:[email]}}));
   assert.equal(rule.status,200,await rule.text());
 }
 await attempt(state,rows=>rows[0].details.dependencyIds=['MON'],'ACTIVITY_DEPENDENCY_CYCLE');
 await attempt(state,rows=>rows[1].startTime='07:30','ACTIVITY_DEPENDENCY_ORDER');
 await attempt(state,rows=>rows[0].details.workflow.nextDepartmentId='UNKNOWN','ACTIVITY_DEPARTMENT_INVALID');
 for(const [i,id] of ids.entries()){
   const row=state.planningAssignments[i];
   assert.equal(row.id,id);assert.equal(row.releaseStatus,'concept');
   assert.ok(signals(row).some(s=>s.kind==='shortage'));
   if(i<3)await attempt(state,rows=>rows[i+1].releaseStatus='released','ACTIVITY_DEPENDENCY_PENDING');
   await attempt(state,rows=>rows[i].releaseStatus='released',id==='PR'?'CERTIFICATE_EXPIRED':'REQUIREMENT_PENDING');
   if(id==='PR'){
     const expired=structuredClone(state);
     expired.resources.byId.JAN.planningCertificates=[{name:'Lasbevoegdheid',validUntil:'2026-12-06'}];
     expired.planningAssignments[i].requirements[0].status='ready';
     assert.deepEqual(model.signals(expired,[expired.planningAssignments[i]],row.date).map(s=>s.kind),['shortage']);
     await attempt(state,(rows,draft)=>{draft.resources=expired.resources;rows[i].releaseStatus='released';},'CERTIFICATE_EXPIRED');
     state.resources.byId.JAN.planningCertificates=[{name:'Lasbevoegdheid',validUntil:row.date}];
   }else row.requirements[0].status='ready';
   assert.deepEqual(signals(row).map(s=>s.kind),['ready']);
   if(id==='PR'||id==='MON'){
     const machine=row.resourceBookings[0].resourceId;
     await attempt(state,(rows,draft)=>{
       rows[i].releaseStatus='released';
       draft.resources.byId[machine].maintenance=[{date:row.date,startTime:row.startTime,endTime:row.endTime}];
     },'RESOURCE_BLOCKED');
   }
   row.releaseStatus='released';row.status='bezig';state=await commit(state);
   assert.equal((await messages()).length,2*i+1);
   if(i)await attempt(state,rows=>rows[i-1].status='bezig','ACTIVITY_DEPENDENCY_PENDING');
   const started=state.planningAssignments[i];
   assert.equal(started.status,'bezig');assert.equal(started.releaseStatus,'released');
   started.status='gereed';state=await commit(state);
   const done=state.planningAssignments[i];
   assert.deepEqual(signals(done).map(s=>[s.kind,s.departmentId]),i===3?[]:[['handoff',ids[i+1]]]);
   assert.equal((await messages()).filter(m=>m.assignmentId===id&&m.field==='status'&&m.channel==='in_app').length,2);
 }
 const totals=globalThis.CWS_DayPlanningModel.metrics(state,state.planningAssignments);
 assert.equal(totals.assignedHours,4);assert.equal(totals.machineHours,2);assert.equal(totals.resourceHours,3);
 assert.equal(state.planningAssignments.length,4);assert.equal((await messages()).length,8);
});
