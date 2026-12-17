import test from 'node:test';
import assert from 'node:assert/strict';
import {DEFAULT_STATE_JSON} from '../../../functions/api/_shared.js';
import {onRequestGet as identity} from '../../../functions/api/identity.js';
import {onRequestGet as getState,onRequestPut as putState} from '../../../functions/api/state.js';
import {onRequestPost as split} from '../../../functions/api/project-split.js';
import {createMigratedDb} from '../helpers/d1-sqlite.mjs';
import {makeContext,makeRequest,jsonBody} from '../helpers/context.mjs';
const ctx=(db,path,options={})=>makeContext(db,makeRequest('http://127.0.0.1'+path,options));
const read=db=>getState(ctx(db,'/api/state?payload=raw-state')).then(jsonBody);
const command=(overrides={})=>({action:'split',baseVersion:2,operationId:'split-api-operation-123456',sourceProjectId:'P',newName:'Hal Zuid',newNumber:'100-2',transfers:[{key:'budget:',hours:40}],...overrides});
async function setup(t){const db=createMigratedDb();t.after(()=>db.close());await identity(ctx(db,'/api/identity'));const state=JSON.parse(DEFAULT_STATE_JSON);state.projects={order:['P'],byId:{P:{id:'P',nr:'100',name:'Hal',status:'Ingepland',needHours:100}},deptHours:[]};state.ganttV2.byProject={};state.planningAssignments=[];const saved=await putState(ctx(db,'/api/state',{method:'PUT',body:{state,baseVersion:1}}));assert.equal(saved.status,200,await saved.text());return db;}
const post=(db,body,email)=>split(ctx(db,'/api/project-split',{method:'POST',body,...(email?{email}:{})}));
test('the server conserves hours, commits one project, treats network retry idempotently and safely restores an untouched split',async t=>{
 const db=await setup(t),before=await read(db),response=await post(db,command());assert.equal(response.status,200,await response.clone().text());const result=await jsonBody(response);assert.deepEqual(result.summary,{before:100,remaining:60,transferred:40,departments:[{departmentId:'',hours:40}]});
 const after=await read(db);assert.equal(after.projects.byId.P.needHours,60);assert.equal(after.projects.byId[result.projectId].needHours,40);assert.equal(after.projects.byId[result.projectId].status,'In te plannen');assert.deepEqual(after.planningAssignments,before.planningAssignments);
 const repeated=await post(db,command());assert.equal(repeated.status,200);assert.equal((await jsonBody(repeated)).projectId,result.projectId);assert.equal(Object.keys((await read(db)).projects.byId).length,2);
 const badRetry=await post(db,command({newName:'Andere invoer'}));assert.equal(badRetry.status,409);
 const restored=await post(db,{action:'undo',baseVersion:3,projectId:result.projectId});assert.equal(restored.status,200,await restored.text());assert.deepEqual((await read(db)).projects,before.projects);
});
test('concurrent splits accept exactly one complete distribution and stale source input cannot partially change hours',async t=>{
 const db=await setup(t),responses=await Promise.all([post(db,command()),post(db,command({operationId:'different-operation-123456',newNumber:'100-3'}))]);assert.deepEqual(responses.map(r=>r.status).sort(),[200,409]);const stored=await read(db);assert.equal(Object.keys(stored.projects.byId).length,2);assert.equal(Object.values(stored.projects.byId).reduce((n,p)=>n+p.needHours,0),100);assert.equal(stored.projects.byId.P.needHours,60);
 const stale=await post(db,command({operationId:'stale-operation-123456',newNumber:'100-4'}));assert.equal(stale.status,409);assert.deepEqual((await read(db)).projects,stored.projects);
});
test('readers and department planners cannot create project parts; forged split receipts through generic state writes are rejected',async t=>{
 const db=await setup(t),before=await read(db);
 for(const role of ['viewer','afdelingsplanner']){const email=role+'@example.test';await db.prepare('INSERT INTO app_users(email,display_name,role,active) VALUES(?,?,?,1)').bind(email,role,role).run();const r=await post(db,command(),email);assert.equal(r.status,403,await r.text());}
 const forged=structuredClone(before);forged.projects.byId.FAKE={id:'FAKE',nr:'999',name:'Fake',splitOrigin:{operationId:'forged'},splitReceipt:{version:1}};forged.projects.order.push('FAKE');const r=await putState(ctx(db,'/api/state',{method:'PUT',body:{baseVersion:2,state:forged}}));assert.equal(r.status,403,await r.text());assert.deepEqual((await read(db)).projects,before.projects);
});
test('a normal browser hydration and an unrelated edit preserve the server split receipt and safe undo',async t=>{
 const {browserStoreHarness}=await import('../helpers/browser-store-vm.mjs'),db=await setup(t),response=await post(db,command());assert.equal(response.status,200);const result=await jsonBody(response),after=await read(db),{CWS}=await browserStoreHarness(after),normalized=JSON.parse(JSON.stringify(CWS.getState()));
 normalized.projects.byId.OTHER={id:'OTHER',nr:'Other',name:'Later toegevoegd'};normalized.projects.order.push('OTHER');
 const update=await putState(ctx(db,'/api/state',{method:'PUT',body:{state:normalized,baseVersion:3}}));assert.equal(update.status,200,await update.clone().text());
 const restored=await post(db,{action:'undo',baseVersion:4,projectId:result.projectId});assert.equal(restored.status,200,await restored.clone().text());const final=await read(db);assert.equal(final.projects.byId.P.needHours,100);assert.equal(final.projects.byId.OTHER.name,'Later toegevoegd');assert.equal(final.projects.byId[result.projectId],undefined);
});
test('a file linked concurrently with undo rolls back the complete undo transaction',async t=>{
 const db=await setup(t),response=await post(db,command());assert.equal(response.status,200);const result=await jsonBody(response),before=await read(db),batch=db.batch.bind(db);let inserted=false;
 db.batch=async statements=>{if(!inserted){inserted=true;await db.prepare("INSERT INTO cws_files(id,company_id,object_key,name,content_type,size_bytes,sha256,project_id,created_by) VALUES('late-file','internal','late-file-key','Bewaard.txt','text/plain',0,?,?,?)").bind('0'.repeat(64),result.projectId,'admin@example.test').run();}return batch(statements);};
 const undone=await post(db,{action:'undo',baseVersion:3,projectId:result.projectId});assert.equal(undone.status,409,await undone.clone().text());assert.equal((await jsonBody(undone)).code,'SPLIT_UNDO_LINKED');assert.deepEqual((await read(db)).projects,before.projects);assert.equal((await db.prepare('SELECT COUNT(*) AS n FROM cws_project_authority_checks').first()).n,0);assert.equal((await db.prepare("SELECT COUNT(*) AS n FROM cws_files WHERE id='late-file'").first()).n,1);
});
test('a role revoked between authentication and commit cannot split a project',async t=>{
 const db=await setup(t);await db.prepare("INSERT INTO app_users(email,display_name,role,active) VALUES('other-admin@example.test','Other admin','admin',1)").run();await identity(ctx(db,'/api/identity',{email:'other-admin@example.test'}));const before=await read(db),batch=db.batch.bind(db);let revoked=false;
 db.batch=async statements=>{if(!revoked){revoked=true;await db.prepare("UPDATE cws_memberships SET role='viewer' WHERE company_id='internal' AND email='admin@example.test'").run();}return batch(statements);};
 const response=await post(db,command());assert.equal(response.status,403,await response.clone().text());assert.equal((await jsonBody(response)).code,'PROJECT_SPLIT_AUTHORITY_CHANGED');const stored=await getState(ctx(db,'/api/state?payload=raw-state',{email:'other-admin@example.test'})).then(jsonBody);assert.deepEqual(stored.projects,before.projects);
});
