import test from 'node:test';import assert from 'node:assert/strict';
import {provisionCompany} from '../../../functions/api/_tenancy.js';
import {onRequestGet as identity} from '../../../functions/api/identity.js';
import {onRequestGet as readState,onRequestPut as saveState} from '../../../functions/api/state.js';
import {onRequestGet as getNotifications,onRequestPut as putRule,onRequestPost as markRead} from '../../../functions/api/planning/activity-notifications.js';
import {onRequestPost as postComment} from '../../../functions/api/planning/activity-log.js';
import {onRequestPut as putUser} from '../../../functions/api/users.js';
import {createMigratedDb} from '../helpers/d1-sqlite.mjs';import {makeContext,makeRequest,jsonBody} from '../helpers/context.mjs';import {dayPlanningB0} from '../helpers/dayplanning-fixture.mjs';
const ctx=(db,path,options={})=>makeContext(db,makeRequest('http://127.0.0.1'+path,options));
const read=db=>readState(ctx(db,'/api/state?payload=raw-state')).then(jsonBody);
const save=(db,state,version)=>saveState(ctx(db,'/api/state',{method:'PUT',body:{state,baseVersion:version}}));
const rule={id:'11111111-2222-4333-8444-555555555555',assignmentId:'N01',field:'hours',recipients:['reader@example.test'],channel:'in_app',active:true,version:0};
async function setup(t){const db=createMigratedDb();t.after(()=>db.close());await identity(ctx(db,'/api/identity'));assert.equal((await save(db,dayPlanningB0(),1)).status,200);assert.equal((await putUser(ctx(db,'/api/users',{method:'PUT',body:{email:'reader@example.test',displayName:'Reader',role:'viewer'}}))).status,200);return db;}
const inbox=(db,email='reader@example.test')=>getNotifications(ctx(db,'/api/planning/activity-notifications',{email})).then(jsonBody);
test('chosen active participants receive one in-app mention from the real comment API and replay cannot duplicate it',async t=>{
 const db=await setup(t),body={id:'N01',text:'@Reader controleer de maatvoering',mentions:['reader@example.test'],requestId:'mention-notification-test-20261218'};
 for(let i=0;i<2;i++)assert.equal((await postComment(ctx(db,'/api/planning/activity-log',{method:'POST',body}))).status,200);
 const result=await inbox(db);assert.equal(result.messages.length,1);assert.equal(result.messages[0].kind,'mention');assert.equal(result.messages[0].channel,'in_app');assert.equal(result.messages[0].actor,'admin@example.test');assert.equal(result.messages[0].read,false);
 assert.equal((await markRead(ctx(db,'/api/planning/activity-notifications',{email:'reader@example.test',method:'POST',body:{keys:[result.messages[0].key]}}))).status,200);
 assert.equal((await inbox(db)).messages[0].read,true);
 assert.equal((await postComment(ctx(db,'/api/planning/activity-log',{method:'POST',body:{...body,requestId:'mention-foreign-recipient-20261218',mentions:['foreign@example.test']}}))).status,403);
 assert.equal((await inbox(db)).messages.length,1);
});
test('explicit column rule starts after creation, ignores irrelevant saves, deduplicates reads and supports disable/version conflicts',async t=>{
 const db=await setup(t);let response=await putRule(ctx(db,'/api/planning/activity-notifications',{method:'PUT',body:rule}));assert.equal(response.status,200,await response.text());
 let state=await read(db);state.planningAssignments.find(a=>a.id==='N02').notes='not relevant';assert.equal((await save(db,state,2)).status,200);assert.equal((await inbox(db)).messages.length,0);
 state=await read(db);state.planningAssignments.find(a=>a.id==='N01').notes='another irrelevant column';assert.equal((await save(db,state,3)).status,200);assert.equal((await inbox(db)).messages.length,0);
 state=await read(db);state.planningAssignments.find(a=>a.id==='N01').hours=5;assert.equal((await save(db,state,4)).status,200);
 const messages=(await inbox(db)).messages;assert.equal(messages.length,1);assert.equal(messages[0].field,'hours');assert.deepEqual(messages[0].changedFields,['hours']);assert.equal(Object.hasOwn(messages[0],'changes'),false);assert.deepEqual((await inbox(db)).messages,messages);
 response=await putRule(ctx(db,'/api/planning/activity-notifications',{method:'PUT',body:{...rule,active:false,version:0}}));assert.equal(response.status,409);
 response=await putRule(ctx(db,'/api/planning/activity-notifications',{method:'PUT',body:{...rule,active:false,version:1}}));assert.equal(response.status,200,await response.text());assert.equal((await inbox(db)).messages.length,0);
});
test('viewer cannot create rules, other channels/recipients and lost department access never expose another task',async t=>{
 const db=await setup(t);
 assert.equal((await putRule(ctx(db,'/api/planning/activity-notifications',{email:'reader@example.test',method:'PUT',body:rule}))).status,403);
 assert.equal((await putRule(ctx(db,'/api/planning/activity-notifications',{method:'PUT',body:{...rule,channel:'email'}}))).status,400);
 assert.equal((await putRule(ctx(db,'/api/planning/activity-notifications',{method:'PUT',body:{...rule,recipients:['foreign@example.test']}}))).status,403);
 assert.equal((await postComment(ctx(db,'/api/planning/activity-log',{method:'POST',body:{id:'N01',text:'Mention',mentions:['reader@example.test'],requestId:'mention-access-revocation-20261218'}}))).status,200);
 assert.equal((await inbox(db)).messages.length,1);
 assert.equal((await putUser(ctx(db,'/api/users',{method:'PUT',body:{email:'reader@example.test',displayName:'Reader',role:'afdelingsplanner',departmentIds:['ENG']}}))).status,200);
 assert.equal((await inbox(db)).messages.length,0);
 assert.equal((await getNotifications(ctx(db,'/api/planning/activity-notifications?id=N01',{email:'reader@example.test'}))).status,404);
 const oldCount=(await db.prepare('SELECT COUNT(*) AS n FROM cws_activity_notification_reads').first()).n;
 assert.equal((await markRead(ctx(db,'/api/planning/activity-notifications',{email:'reader@example.test',method:'POST',body:{keys:['mention:99999']}}))).status,404);
 assert.equal((await db.prepare('SELECT COUNT(*) AS n FROM cws_activity_notification_reads').first()).n,oldCount);
});

test('overlapping rules produce one recipient notice per event and identical saves produce no new event',async t=>{
 const db=await setup(t);
 for(const body of [rule,{...rule,id:'second-overlapping-rule',recipients:['admin@example.test','reader@example.test']}])assert.equal((await putRule(ctx(db,'/api/planning/activity-notifications',{method:'PUT',body}))).status,200);
 let state=await read(db);state.planningAssignments.find(a=>a.id==='N01').hours=5;assert.equal((await save(db,state,2)).status,200);
 const messages=(await inbox(db)).messages;assert.equal(messages.length,1);assert.equal(messages[0].field,'hours');
 assert.equal((await markRead(ctx(db,'/api/planning/activity-notifications',{email:'reader@example.test',method:'POST',body:{keys:[messages[0].key]}}))).status,200);
 state=await read(db);assert.equal((await save(db,state,3)).status,200);assert.equal((await inbox(db)).messages.length,1);assert.equal((await inbox(db)).messages[0].read,true);
});

test('task notices, rules and read markers remain isolated between companies, including identical task ids',async t=>{
 const db=createMigratedDb();t.after(()=>db.close());
 for(const [id,email]of [['notice_a','alice@example.test'],['notice_b','bob@example.test']])await provisionCompany(db,{id,name:id,ownerEmail:email,status:'active'});
 const inCompany=(id,email,path,options={})=>ctx(db,path,{email,...options,headers:{Cookie:'cws_company='+id,'X-CWS-Company':id,...options.headers}});
 for(const[id,email]of [['notice_a','alice@example.test'],['notice_b','bob@example.test']])assert.equal((await saveState(inCompany(id,email,'/api/state',{method:'PUT',body:{state:dayPlanningB0(),baseVersion:1}}))).status,200);
 for(const[id,email]of [['notice_a','alice@example.test'],['notice_b','bob@example.test']])assert.equal((await putRule(inCompany(id,email,'/api/planning/activity-notifications',{method:'PUT',body:{...rule,recipients:[email]}}))).status,200,'same rule id is independent across companies');
 const mentioned=await postComment(inCompany('notice_a','alice@example.test','/api/planning/activity-log',{method:'POST',body:{id:'N01',text:'Alleen A',mentions:['alice@example.test'],requestId:'company-a-mention-20261218'}}));assert.equal(mentioned.status,200);
 const noticeA=await jsonBody(await getNotifications(inCompany('notice_a','alice@example.test','/api/planning/activity-notifications')));assert.equal(noticeA.messages.length,1);
 const noticeB=await jsonBody(await getNotifications(inCompany('notice_b','bob@example.test','/api/planning/activity-notifications')));assert.deepEqual(noticeB.messages,[]);
 assert.equal((await getNotifications(inCompany('notice_a','bob@example.test','/api/planning/activity-notifications'))).status,403);
 assert.equal((await markRead(inCompany('notice_b','bob@example.test','/api/planning/activity-notifications',{method:'POST',body:{keys:[noticeA.messages[0].key]}}))).status,404);
 assert.equal((await db.prepare('SELECT COUNT(*) AS n FROM cws_activity_notification_reads').first()).n,0);
});

test('rule and audit persist atomically and an audit failure cannot leave a hidden rule behind',async t=>{
 const db=await setup(t),beforeRules=(await db.prepare('SELECT COUNT(*) AS n FROM cws_activity_notification_rules').first()).n,beforeAudit=(await db.prepare('SELECT COUNT(*) AS n FROM audit_log').first()).n;
 db.failBatchAt=1;const response=await putRule(ctx(db,'/api/planning/activity-notifications',{method:'PUT',body:rule}));assert.equal(response.status,500);db.failBatchAt=null;
 assert.equal((await db.prepare('SELECT COUNT(*) AS n FROM cws_activity_notification_rules').first()).n,beforeRules);assert.equal((await db.prepare('SELECT COUNT(*) AS n FROM audit_log').first()).n,beforeAudit);
 assert.equal((await putRule(ctx(db,'/api/planning/activity-notifications',{method:'PUT',body:rule}))).status,200);
 db.failBatchAt=1;assert.equal((await putRule(ctx(db,'/api/planning/activity-notifications',{method:'PUT',body:{...rule,active:false,version:1}}))).status,500);db.failBatchAt=null;
 const saved=await db.prepare('SELECT active,version FROM cws_activity_notification_rules WHERE id=?').bind(rule.id).first();assert.equal(saved.active,1);assert.equal(saved.version,1);
});

test('every configured event reaches the recipient once, even when a long note changes beyond the audit preview',async t=>{
 const db=await setup(t),fields=['status','date','hours','employeeIds','resourceBookings','notes'];
 const state=await read(db),row=state.planningAssignments.find(a=>a.id==='N01');
 row.notes='a'.repeat(1600)+' voor';
 assert.equal((await save(db,state,2)).status,200);
 for(const field of fields){
  const response=await putRule(ctx(db,'/api/planning/activity-notifications',{method:'PUT',body:{...rule,id:'rule-'+field,field}}));
  assert.equal(response.status,200,await response.text());
 }
 const after=await read(db),updated=after.planningAssignments.find(a=>a.id==='N01');
 Object.assign(updated,{status:'bezig',date:'2026-12-08',hours:2,employeeIds:['PIET'],requiredPeople:1,resourceBookings:[],notes:'a'.repeat(1600)+' na'});
 const saved=await save(db,after,3);assert.equal(saved.status,200,await saved.text());
 const messages=(await inbox(db)).messages;
 assert.deepEqual(messages.map(m=>m.field).sort(),[...fields].sort());
 assert.equal(messages.every(m=>m.assignmentId==='N01'&&m.channel==='in_app'),true);
 assert.equal(JSON.stringify(messages).includes('a'.repeat(25)),false);
 assert.equal((await save(db,await read(db),4)).status,200);
 assert.deepEqual((await inbox(db)).messages,messages);
});

test('read-only participants cannot enumerate rule recipients and an exact disable works after access was withdrawn',async t=>{
 const db=await setup(t),path='/api/planning/activity-notifications';
 const set=body=>putRule(ctx(db,path,{method:'PUT',body}));
 assert.equal((await set(rule)).status,200);
 const reader=await jsonBody(await getNotifications(ctx(db,path+'?id=N01',{email:rule.recipients[0]})));
 assert.deepEqual(reader.participants,[]);assert.deepEqual(reader.rules,[]);
 const revoked=await putUser(ctx(db,'/api/users',{method:'PUT',body:{email:rule.recipients[0],displayName:'Reader',role:'viewer',active:false}}));
 assert.equal(revoked.status,200,await revoked.text());
 assert.equal((await set({...rule,active:false,version:1,field:'notes'})).status,403);
 assert.equal((await set({...rule,active:false,version:1})).status,200);
 assert.equal((await set({...rule,version:2})).status,403);
 const result=await jsonBody(await getNotifications(ctx(db,path+'?id=N01')));
 assert.equal(result.rules[0].active,false);assert.equal(result.rules[0].version,2);
});
