import test from 'node:test';
import assert from 'node:assert/strict';
import {DEFAULT_STATE_JSON} from '../../../functions/api/_shared.js';
import {onRequestGet as identity} from '../../../functions/api/identity.js';
import {onRequestGet as getState,onRequestPut as putState} from '../../../functions/api/state.js';
import {createMigratedDb} from '../helpers/d1-sqlite.mjs';
import {makeContext,makeRequest,jsonBody} from '../helpers/context.mjs';
import '../../../js/core/planboard-work-model.js';
const M=globalThis.CWSPlanboardWorkModel;
const ctx=(db,url,options={})=>makeContext(db,makeRequest('http://127.0.0.1'+url,options));
const read=db=>getState(ctx(db,'/api/state?payload=raw-state')).then(jsonBody);
async function setup(t){const db=createMigratedDb();t.after(()=>db.close());await identity(ctx(db,'/api/identity'));const state=JSON.parse(DEFAULT_STATE_JSON);state.projects={order:['P'],byId:{P:{id:'P',nr:'12',name:'Hal',needHours:100,status:'In te plannen'}},deptHours:[]};state.ganttV2.byProject={};const response=await putState(ctx(db,'/api/state',{method:'PUT',body:{baseVersion:1,state}}));assert.equal(response.status,200,await response.text());return {db,state:await read(db)};}
async function save(db,state,baseVersion=2){return putState(ctx(db,'/api/state',{method:'PUT',body:{state,baseVersion}}));}
test('undated work, work status, resource ordering and free fields persist atomically without calendar bookings',async t=>{
  const {db,state}=await setup(t),id=M.identity('P');let next=M.update(state,{id,projectId:'P',patch:{workStatus:'In behandeling',action:'Tekeningen opvragen',customFields:{fNote:'Prioriteit klant'}}});
  next.projects.planboardFields=[{id:'fNote',label:'Klantactie',kind:'free',binding:'work.action'},{id:'fClient',label:'Opdrachtgever',kind:'data',binding:'project.client'}];
  const response=await save(db,next);assert.equal(response.status,200,await response.text());const result=await read(db);assert.equal(result.projects.byId.P.planWork.byId[id].action,'Tekeningen opvragen');assert.equal(M.list(result)[0].hours,100);assert.equal(M.list(result)[0].start,'');assert.deepEqual(result.planningAssignments,state.planningAssignments);assert.deepEqual(result.ganttV2,state.ganttV2);
  next.projects.byId.P.planWork.byId[id].action='Stale wijziging';const stale=await save(db,next);assert.equal(stale.status,409);assert.equal((await read(db)).projects.byId.P.planWork.byId[id].action,'Tekeningen opvragen');
});
test('a foreign project work link and an unsafe column ID are rejected without partial storage',async t=>{
  const {db,state}=await setup(t),next=M.add(state,{id:'W:one',projectId:'P',title:'Los werk',hours:null});
  next.planningAssignments=[{id:'A',projectId:'MISSING',workItemId:'W:one',date:'2026-12-14',hours:2,employeeIds:[]}];
  const invalid=await save(db,next);assert.equal(invalid.status,400);assert.equal((await read(db)).projects.byId.P.planWork,undefined);
  const bad=structuredClone(state);bad.projects.planboardFields=[{id:'bad" onclick="alert(1)',label:'Test',kind:'free',binding:'work.action'}];const response=await save(db,bad);assert.equal(response.status,400);assert.equal((await read(db)).projects.planboardFields,undefined);
});
test('a 40-hour work item receives two four-hour dates without duplicating demand, project or task dates',async t=>{
 const {db,state}=await setup(t),D=globalThis.CWS_DayPlanningModel,person={id:'JAN',name:'Jan',type:'employee',active:true,ma:8,di:8,workIntervals:[{start:'08:00',end:'16:00'}]};
 let next=M.add(state,{id:'W:ONE',projectId:'P',title:'Tekening',hours:40});next.settings.tables.employees=[person];next.resources={order:['JAN'],byId:{JAN:person}};
 next=M.update(next,{id:'W:ONE',projectId:'P',patch:{ownerIds:['JAN'],resourceIds:['JAN'],workStatus:'In behandeling'}});
 const before=JSON.stringify(next.ganttV2);for(const [i,date]of ['2026-12-14','2026-12-15'].entries()){
   const seed=M.planningSeed(next,'W:ONE',date),item=D.materialize(next,{...seed,id:'BOOK-'+i,dayPlanningVersion:1,startTime:'08:00',endTime:'12:00',hours:4,requiredPeople:1});
   assert.equal(D.applyToDraft(next,[item]).ok,true);
 }
 const saved=await save(db,next);assert.equal(saved.status,200,await saved.clone().text());const stored=await read(db),row=M.list(stored).find(r=>r.id==='W:ONE');
 assert.equal(Object.keys(stored.projects.byId).length,1);assert.equal(stored.projects.byId.P.needHours,100);assert.equal(JSON.stringify(stored.ganttV2),before);assert.equal(stored.planningAssignments.reduce((n,a)=>n+a.hours,0),8);assert.equal(row.hours,40);assert.equal(row.assignedHours,8);assert.equal(row.remainingHours,32);assert.equal(row.start,'2026-12-14');assert.equal(row.end,'2026-12-15');assert.equal(row.workStatus,'In behandeling');assert.equal(stored.projects.byId.P.status,'In te plannen');
 assert.deepEqual(M.planningSeed(stored,'W:ONE','2026-12-14'),{assignmentId:'BOOK-0',workItemId:'W:ONE'});
});
test('planning from a dated Gantt work item replaces that day source and preserves the 40-hour demand',async t=>{
 const {db,state}=await setup(t),D=globalThis.CWS_DayPlanningModel,C=globalThis.CWS_CapacityModel,person={id:'JAN',name:'Jan',type:'employee',active:true,ma:8,workIntervals:[{start:'08:00',end:'16:00'}]};
 state.projects.byId.P.status='Ingepland';state.ganttV2.byProject.P={rows:[{id:'T',type:'task',name:'Tekenen',department:'D',hoursMode:'manual',manualHours:40,hours:40}],sched:{T:{start:'2026-12-14',end:'2026-12-18'}}};state.settings.tables.departments=[{id:'D',name:'Engineering'}];state.settings.tables.employees=[person];state.resources={order:['JAN'],byId:{JAN:person}};
 const next=M.update(state,{id:M.identity('P','T'),projectId:'P',patch:{ownerIds:['JAN'],resourceIds:['JAN']}});
 next.gantt={sourcesByDay:Object.fromEntries(['14','15','16','17','18'].map(day=>['2026-12-'+day,{D:[{projectId:'P',taskId:'T',hours:8}]}]))};
 const seed=M.planningSeed(next,M.identity('P','T'),'2026-12-14'),source=D.list(next).find(a=>a.id===seed.sourceAssignmentId);assert.ok(source);
 const item=D.materialize(next,source,{...seed,startTime:'08:00',endTime:'16:00',requiredPeople:1});assert.equal(D.applyToDraft(next,[item]).ok,true);
 assert.equal(C.sourceRows(next).reduce((n,a)=>n+a.hours,0),40);assert.equal(D.list(next).reduce((n,a)=>n+a.hours,0),40);
 const response=await save(db,next);assert.equal(response.status,200,await response.clone().text());const stored=await read(db),row=M.list(stored).find(r=>r.id===M.identity('P','T'));
 assert.equal(row.hours,40);assert.equal(row.assignedHours,8);assert.equal(row.remainingHours,32);assert.deepEqual(stored.ganttV2.byProject.P,state.ganttV2.byProject.P);assert.equal(stored.projects.byId.P.needHours,100);assert.equal(stored.planningAssignments[0].workItemId,M.identity('P','T'));
});
test('typed project fields persist once, reject invalid values atomically and retain their values after archiving',async t=>{
 const {db,state}=await setup(t),field={id:'fDate',label:'Gecontroleerd op',kind:'free',binding:'work.action',valueType:'date',scope:'project',archived:false};let next=M.defineField(state,field);next=M.writeField(next,M.list(next)[0],field,'2026-12-17');
 const response=await save(db,next);assert.equal(response.status,200,await response.clone().text());const stored=await read(db);assert.equal(stored.projects.byId.P.planWork.projectValues.fDate,'2026-12-17');
 const invalid=structuredClone(stored);invalid.projects.byId.P.planWork.projectValues.fDate='2026-02-30';const rejected=await save(db,invalid,3);assert.equal(rejected.status,400);assert.equal((await read(db)).projects.byId.P.planWork.projectValues.fDate,'2026-12-17');
 const archived=M.defineField(stored,{...field,archived:true});const saved=await save(db,archived,3);assert.equal(saved.status,200,await saved.clone().text());assert.equal((await read(db)).projects.byId.P.planWork.projectValues.fDate,'2026-12-17');
});

test('A44 typed values can only target a linked booking or resource and never change budget, owners or booking hours',async t=>{
 const {db,state}=await setup(t),D=globalThis.CWS_DayPlanningModel,person={id:'JAN',name:'Jan',type:'employee',active:true,ma:8,di:8,workIntervals:[{start:'08:00',end:'16:00'}]};
 const booking={id:'fBooking',label:'Aantal',kind:'free',scope:'booking',valueType:'number',binding:'work.action'};
 const resource={id:'fResource',label:'Vak',kind:'free',scope:'resource',valueType:'text',binding:'work.action'};
 const hours={id:'fHours',label:'Bronuren',kind:'data',binding:'booking.hours'};
 let next=M.add(state,{id:'W:ONE',projectId:'P',title:'Tekening',hours:40});
 next.settings.tables.employees=[person];next.resources={order:['JAN'],byId:{JAN:person}};
 next=M.update(next,{id:'W:ONE',projectId:'P',patch:{ownerIds:[],resourceIds:['JAN']}});
 for(const field of [booking,resource,hours])next=M.defineField(next,field);
 for(const [i,date]of ['2026-12-14','2026-12-15'].entries()){
   const seed=M.planningSeed(next,'W:ONE',date);assert.deepEqual(seed.employeeIds,['JAN']);
   const item=D.materialize(next,{...seed,id:'BOOK-'+i,dayPlanningVersion:1,startTime:'08:00',endTime:'12:00',hours:4,requiredPeople:1});
   assert.equal(D.applyToDraft(next,[item]).ok,true);
 }
 const row=M.list(next).find(item=>item.id==='W:ONE'),before=structuredClone(next.planningAssignments);
 next=M.writeField(next,row,booking,'5,25','BOOK-0');
 next=M.writeField(next,row,resource,'Lasser','JAN');
 assert.throws(()=>M.writeField(next,row,hours,32,'BOOK-0'),/WORK_FIELD_READONLY/);
 assert.throws(()=>M.writeField(next,row,booking,12,'BOOK-missing'),/WORK_TARGET_MISSING/);
 assert.throws(()=>M.defineField(next,{...booking,scope:'project'}),/WORK_TARGET_CONFLICT/);
 const saved=await save(db,next);assert.equal(saved.status,200,await saved.clone().text());
 const stored=await read(db);
 assert.equal(M.fieldValue(stored,row,booking,{bookingId:'BOOK-0'}),5.25);
 assert.equal(M.fieldValue(stored,row,booking,{bookingId:'BOOK-1'}),'');
 assert.equal(M.fieldValue(stored,row,hours,{bookingId:'BOOK-0'}),4);
 assert.equal(M.fieldValue(stored,row,resource,{resourceId:'JAN'}),'Lasser');
 assert.equal(M.fieldValue(stored,row,resource,{resourceId:'UNKNOWN'}),'');
 assert.deepEqual(stored.planningAssignments,before);
 assert.equal(stored.projects.byId.P.needHours,100);
 for(const scope of ['booking','resource']){
   const forged=structuredClone(stored);
   forged.projects.byId.P.planWork[scope+'Values'].unlinked=scope==='booking'?{fBooking:222}:{fResource:'Tekenen'};
   const invalid=await save(db,forged,3);assert.equal(invalid.status,400,await invalid.clone().text());
   assert.deepEqual((await read(db)).projects.byId.P.planWork,stored.projects.byId.P.planWork);
 }
});
