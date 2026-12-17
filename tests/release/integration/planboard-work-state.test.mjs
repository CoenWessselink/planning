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
