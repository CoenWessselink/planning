import test from 'node:test';
import assert from 'node:assert/strict';
import {createMigratedDb} from '../helpers/d1-sqlite.mjs';
import {makeContext,makeRequest} from '../helpers/context.mjs';
import {provisionCompany} from '../../../functions/api/_tenancy.js';
import {DEFAULT_STATE_JSON} from '../../../functions/api/_shared.js';
import {onRequestGet as getState,onRequestPut as putState} from '../../../functions/api/state.js';
import * as boards from '../../../functions/api/planboards.js';
const owner='board-owner@example.test',planner='board-planner@example.test',tenant='board-lifecycle';
async function fixture(t){
  const db=createMigratedDb();t.after(()=>db.close());await provisionCompany(db,{id:tenant,name:'Lifecycle fixture',ownerEmail:owner,status:'active'});
  db.sqlite.prepare("INSERT INTO cws_memberships(company_id,email,role) VALUES(?,?,'planner')").run(tenant,planner);
  const ctx=(method,body,email=owner,company=tenant,query='')=>makeContext(db,makeRequest('http://127.0.0.1/api/planboards'+query,{method,body,email,headers:{Cookie:'cws_company='+company,'X-CWS-Company':company}}));
  const stateContext=(method='GET',body)=>makeContext(db,makeRequest('http://127.0.0.1/api/state'+(method==='GET'?'?payload=raw-state':''),{method,body,email:owner,headers:{Cookie:'cws_company='+tenant,'X-CWS-Company':tenant}}));
  const initial=await getState(stateContext()),state=JSON.parse(DEFAULT_STATE_JSON);state.projects={order:['P'],byId:{P:{id:'P',name:'Future project'}},deptHours:[]};
  const employee={id:'EMP',name:'Future employee',type:'employee',active:true,workIntervals:[{start:'08:00',end:'16:00'}],ma:8};state.settings.tables.employees=[employee];state.resources={order:['EMP'],byId:{EMP:employee}};
  state.planningAssignments=[{id:'future',dayPlanningVersion:1,projectId:'P',date:'2027-01-04',startTime:'08:00',endTime:'10:00',hours:2,requiredPeople:1,employeeIds:['EMP'],resourceBookings:[],requirements:[],releaseStatus:'concept'}];
  const seeded=await putState(stateContext('PUT',{baseVersion:Number(initial.headers.get('x-cws-version')),state}));assert.equal(seeded.status,200,await seeded.text());
  const stateSnapshot=async()=>JSON.stringify(await (await getState(stateContext())).json());
  const write=(body,email,company)=>boards.onRequestPost(ctx('POST',body,email,company));
  const read=(id,version)=>boards.onRequestGet(ctx('GET',undefined,owner,tenant,'?id='+id+(version?'&version='+version:'')));
  const doc={view:'list',columns:[{id:'p',name:'Project'},{id:'a',name:'Actie'}],rows:[{id:'R',assignmentId:'future',cells:{p:'Private source',a:'Geen verzending'}}],conditionalFormats:[{id:'global',columns:['a'],operator:'is-empty',value:'',style:{color:'#ffffff'}},{id:'row',columns:['p'],rows:['R'],operator:'equals',value:'Private source',style:{bold:true}}]};
  const created=await write({action:'create',boardId:'source',version:0,requestId:'create',name:'Origineel',document:doc});assert.equal(created.status,200,await created.clone().text());
  return {db,write,read,doc:(await created.json()).board.document,stateSnapshot};
}
async function ok(response){const data=await response.json();assert.equal(response.status,200,JSON.stringify(data));return data.board;}
test('A21 layout duplication has its own identity, no copied rows, links, recipients or mail and the retry returns the same board',async t=>{
  const {db,write,read,doc,stateSnapshot}=await fixture(t),before=await stateSnapshot();
  const payload={action:'duplicate',boardId:'copy',version:0,requestId:'dup',sourceBoardId:'source',sourceVersion:1,name:'Nieuwe indeling'};
  const copy=await ok(await write(payload));assert.equal(copy.boardId,'copy');assert.equal(copy.name,'Nieuwe indeling');assert.deepEqual(copy.document.columns,doc.columns);assert.deepEqual(copy.document.rows,[]);assert.equal(copy.document.conditionalFormats.length,1);assert.deepEqual(copy.document.boardLifecycle,{archived:false,originBoardId:'source',originVersion:1});
  const replay=await write(payload);assert.equal((await replay.json()).replayed,true);assert.equal(db.sqlite.prepare("SELECT count(*) n FROM cws_planboard_versions WHERE board_id='copy'").get().n,1);
  assert.deepEqual((await ok(await read('source'))).document,doc);assert.equal(db.sqlite.prepare('SELECT count(*) n FROM cws_planboard_guest_views').get().n,0);assert.equal(db.sqlite.prepare('SELECT count(*) n FROM cws_planboard_deliveries').get().n,0);assert.equal(await stateSnapshot(),before);
});
test('A21 archive preserves the exact rows and history, blocks writes and unlock, and restores the earlier lock state',async t=>{
  const {write,read,doc,stateSnapshot}=await fixture(t),before=await stateSnapshot();
  let board=await ok(await write({action:'archive',boardId:'source',version:1,requestId:'archive'}));assert.equal(board.archived,true);assert.equal(board.locked,true);assert.deepEqual(board.document.rows,doc.rows);
  for(const action of ['unlock','undo','save'])assert.equal((await write({action,boardId:'source',version:2,requestId:action,name:'Altered',document:doc})).status,423);
  board=await ok(await write({action:'restore',boardId:'source',version:2,requestId:'restore'}));assert.equal(board.archived,false);assert.equal(board.locked,false);assert.deepEqual(board.document.rows,doc.rows);
  assert.equal((await write({action:'save',boardId:'source',version:3,requestId:'forged',name:'Altered',document:{...board.document,boardLifecycle:{archived:true}}})).status,400);
  const saved=await ok(await write({action:'save',boardId:'source',version:3,requestId:'rename',name:'Nieuwe naam',document:board.document}));assert.equal(saved.name,'Nieuwe naam');
  const original=await ok(await read('source',1));assert.deepEqual(original.document,doc);assert.equal(await stateSnapshot(),before);
  assert.equal((await ok(await read('source'))).version,4);
});
test('A21 archive and duplicate require current board administration and a matching source version',async t=>{
  const {db,write}=await fixture(t);
  const duplicate={action:'duplicate',boardId:'copy',version:0,requestId:'dup',sourceBoardId:'source',sourceVersion:1,name:'Copy'};
  assert.equal((await write(duplicate,planner)).status,403);assert.equal((await write({action:'archive',boardId:'source',version:1,requestId:'archive'},planner)).status,403);
  assert.equal((await write({...duplicate,sourceVersion:2})).status,409);assert.equal((await write({...duplicate,sourceBoardId:'foreign'})).status,409);
  await provisionCompany(db,{id:'other',name:'Other fixture',ownerEmail:owner,status:'active'});assert.equal((await write(duplicate,owner,'other')).status,409);
  assert.equal(db.sqlite.prepare("SELECT count(*) n FROM cws_planboard_versions WHERE board_id='copy'").get().n,0);
});
