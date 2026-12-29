import test from 'node:test';
import assert from 'node:assert/strict';
import {createMigratedDb} from '../helpers/d1-sqlite.mjs';
import {makeContext,makeRequest} from '../helpers/context.mjs';
import {DEFAULT_STATE_JSON} from '../../../functions/api/_shared.js';
import {readActiveState,writeStateCAS} from '../../../functions/api/_state_storage.js';
import {provisionCompany,scopedDatabase} from '../../../functions/api/_tenancy.js';
import {onRequestGet as identity} from '../../../functions/api/identity.js';
import {onRequestPost as post,onRequestGet as get} from '../../../functions/api/chain-planning.js';
import {safeAppPath} from '../../../functions/api/_navigation.js';
import {dispatchChainMail} from '../../../functions/api/_chain_mail.js';
import relay from '../../../workers/mail-relay/index.mjs';

const admin='admin@example.test',guest='gast@example.test',projectId='p',date='2027-01-04';
const day=d=>({start:d,end:d});
const ok=r=>{assert.equal(r.ok,true,JSON.stringify(r));return r;};
async function setup(t,initial={}){
 const db=createMigratedDb();t.after(()=>db.close());
 const sent=[];
 const env={CWS_APP_URL:'https://planning-cop.pages.dev',CWS_MAIL_PROVIDER:'cloudflare-worker',
   CWS_MAILER:{fetch:req=>relay.fetch(req,{EMAIL:{async send(m){sent.push(m);return {messageId:'fake-'+sent.length};}}})}};
 const request=async(email,body,path='',headers={})=>{
   const request=makeRequest('http://127.0.0.1/api/chain-planning'+path,{email,method:body?'POST':'GET',headers,origin:!headers.Origin,body:body||undefined});
   const response=await (body?post:get)(makeContext(db,request,env));
   return {status:response.status,...await response.json()};
 };
 await identity(makeContext(db,makeRequest('http://127.0.0.1/api/identity'),env));
 const state=JSON.parse(DEFAULT_STATE_JSON);
 state.projects.order.push('p');state.projects.byId.p={id:'p',name:'Hal Noord',client:'SECRET_CLIENT',status:'Ingepland'};
 state.ganttV2.byProject.p={rows:[{id:'a',type:'task',name:'Staalbouw',department:'D',level:0,notes:'PRIVATE_NOTE'},
   {id:'b',type:'task',name:'Dak',level:0},{id:'private',name:'Andere partij',type:'task',level:0,predecessor:'aFS'}],
   sched:{a:day(date),b:day('2027-01-06'),private:day('2027-01-05')}};
 const read=id=>readActiveState(scopedDatabase(db,id||'internal'),{recover:false});
 const save=async(state,baseVersion)=>writeStateCAS(db,{state,baseVersion,email:admin});
 await save(state,(await read()).version);
 const send=(b={},who=admin)=>request(who,{action:'invite',email:guest,externalCompany:'Dak BV',taskIds:['a','b'],projectId,...b});
 const first=ok(await send(initial)),id=first.invite.id;
 const receive=(email=guest)=>request(email,null,'?inviteId='+id);
 const act=(action,revision,b={},email=guest)=>request(email,{action,inviteId:id,revision,...b});
 const respond=(revision,...responses)=>act('respond',revision,{responses});
 const review=(revision,status='accepted')=>act('review',revision,{projectId,responses:[{taskId:'a',status,reason:'Planning gecontroleerd'}]},admin);
 const list=()=>request(admin,null,'?projectId=p');
 const add=async(paid=false)=>{
   await provisionCompany(db,{id:'target',name:'Dak BV',status:'active',startTrial:true,ownerEmail:guest});
   if(paid)await db.prepare("UPDATE cws_companies SET billing_status='active',billing_access_until='2099-01-01' WHERE id='target'").run();
 };
 return {db,sent,env,request,save,read,first,id,send,receive,act,respond,review,list,add};
}
const accepted={status:'accepted',taskId:'a'},counter={taskId:'a',status:'counter',...day('2027-01-08'),reason:'Kraan beschikbaar'};
test('only the invited identity gets the selected tasks. No inherited project access or subscription requirement',async t=>{
 const f=await setup(t);
 assert.equal(f.first.deliveryStatus,'sent');assert.equal(f.sent.length,1);
 assert.equal(f.sent[0].to,guest);assert.match(f.sent[0].html,/Als gast bekijken en reageren/);
 assert.match(f.sent[0].html,/Abonnement afsluiten/);assert.match(f.sent[0].html,/14 dagen/);
 const path=new URLSearchParams(new URL(f.first.inviteUrl).hash.split('?')[1]).get('next');
 assert.equal(safeAppPath(path),'/ketenplanning/?inviteId='+f.id+'&lang=nl');
 for(const email of [admin,'ander@example.test'])assert.equal((await f.receive(email)).status,404);
 const opened=ok(await f.receive());assert.deepEqual(opened.targets,[]);
 assert.deepEqual(opened.invite.tasks.map(t=>t.id),['a','b']);
 assert.doesNotMatch(JSON.stringify(opened),/SECRET_CLIENT|PRIVATE_NOTE|Andere partij|private|admin@example/);
 assert.equal((await f.request(guest,null,'?projectId=p')).status,403);
 assert.equal((await f.respond(1,{taskId:'private',status:'accepted'})).status,400);
 assert.equal((await f.respond(1,{taskId:'b',status:'rejected'})).status,400);
 assert.equal((await f.request(guest,{action:'respond',inviteId:f.id,revision:1,responses:[accepted]},'',{Origin:'https://other.invalid'})).status,403);
 ok(await f.respond(1,accepted));
 assert.equal(ok(await f.list()).invites[0].status,'partial');
 ok(await f.respond(2,{taskId:'b',status:'rejected',reason:'Geen capaciteit'}));
 assert.equal(f.sent.at(-1).to,admin);assert.match(f.sent.at(-1).subject,/Niet akkoord/);
 const dashboard=ok(await f.list()).invites[0];
 assert.equal(dashboard.status,'rejected');assert.equal(dashboard.tasks[1].reason,'Geen capaciteit');
 assert.equal(dashboard.history[0].actor,guest);assert.equal(dashboard.revision,3);
 assert.equal((await f.db.prepare('SELECT count(*) n FROM cws_memberships WHERE email=?').bind(guest).first()).n,0);
 assert.equal((await f.request(guest,null,'?inbox=1')).invites.length,1);
});
test('only a manager can decide. Agreement recalculates successors and an older reply cannot overwrite it',async t=>{
 const f=await setup(t);ok(await f.respond(1,counter));
 assert.equal((await f.review(1)).status,409);assert.equal((await f.act('review',2,{projectId,responses:[accepted]})).status,403);
 const guestView=ok(await f.receive()).invite;
 assert.equal(guestView.tasks[0].deltaDays,4);assert.equal(guestView.tasks[0].impactCount,0,'An undisclosed successor must not be counted in the guest view');
 assert.doesNotMatch(JSON.stringify(guestView),/Andere partij|private|admin@example/);
 assert.equal((await f.list()).invites[0].tasks[0].impacts[0].id,'private');
 assert.equal((await f.read()).state.ganttV2.byProject.p.sched.a.start,date);
 assert.equal(ok(await f.review(2)).stateChanged,true);
 const next=(await f.read()).state.ganttV2.byProject.p.sched;
 assert.equal(next.a.start,counter.start);assert.equal(next.private.start,'2027-01-11');
 assert.equal((await f.receive()).invite.tasks[0].status,'accepted');
 assert.equal((await f.respond(2,accepted)).status,409);
});
test('rejection preserves the original schedule, withdrawal and disabled users cannot retain access',async t=>{
 const f=await setup(t);ok(await f.respond(1,counter));ok(await f.review(2,'rejected'));
 assert.equal((await f.read()).state.ganttV2.byProject.p.sched.a.start,date);
 assert.equal((await f.receive()).invite.tasks[0].status,'rejected');
 ok(await f.act('revoke',3,{projectId},admin));assert.equal((await f.receive()).status,410);
 assert.equal((await f.respond(3,accepted)).status,410);
 assert.deepEqual((await f.request(guest,null,'?inbox=1')).invites,[]);
 ok(await f.send());
 await f.db.prepare("INSERT INTO cws_memberships(company_id,email,display_name,role,active) VALUES ('internal','backup@example.test','Backup','admin',1)").run();
 await f.db.prepare("UPDATE cws_memberships SET active=0 WHERE email=?").bind(admin).run();
 assert.deepEqual((await f.request(guest,null,'?inbox=1')).invites,[]);
});
test('unrelated changes preserve agreement. Only a changed task needs another answer. Cron claims reminders once',async t=>{
 const f=await setup(t);
 await f.db.prepare("UPDATE cws_chain SET remind_at='2001-01-01'").run();
 await Promise.all([dispatchChainMail(f.db,f.env),dispatchChainMail(f.db,f.env)]);
 assert.equal(f.sent.length,2);assert.match(f.sent.at(-1).subject,/Herinnering/);
 ok(await f.respond(1,accepted,{taskId:'b',status:'accepted'}));
 let current=await f.read();current.state.projects.byId.p.client='SECRET_EDIT';await f.save(current.state,current.version);
 assert.equal(ok(await f.receive()).invite.status,'accepted');
 current=await f.read();current.state.ganttV2.byProject.p.sched.b=day('2027-02-01');await f.save(current.state,current.version);
 assert.equal((await f.respond(2,accepted)).code,'CHAIN_CHANGED');
 const changed=ok(await f.receive()).invite;assert.deepEqual(changed.tasks.map(t=>t.status),['accepted','review']);
 assert.equal(changed.tasks[1].start,'2027-02-01');assert.equal(changed.revision,3);
 await dispatchChainMail(f.db,f.env);await dispatchChainMail(f.db,f.env);
 assert.equal(f.sent.length,6);assert.match(f.sent.at(-1).subject,/gewijzigd/);
 assert.deepEqual(f.sent.slice(-2).map(m=>m.to),[admin,guest]);
});
test('import requires paid target and planner membership, also after signing up, trial alone does not count',async t=>{
 const f=await setup(t);ok(await f.respond(1,accepted));await f.add(false);
 const attempt=(id='target')=>f.act('import',2,{targetCompanyId:id,billingStatus:'active',targetProjectId:''});
 assert.equal((await attempt()).code,'CHAIN_SUBSCRIPTION_REQUIRED');
 assert.equal((await attempt('internal')).code,'CHAIN_SUBSCRIPTION_REQUIRED');
 assert.deepEqual((await f.receive()).targets,[]);
 await f.db.prepare("UPDATE cws_companies SET billing_status='active',billing_access_until='2099-01-01' WHERE id='target'").run();
 await f.db.prepare("INSERT INTO cws_memberships(company_id,email,display_name,role,active) VALUES ('target','backup@example.test','Backup','admin',1)").run();
 await f.db.prepare("UPDATE cws_memberships SET role='viewer' WHERE company_id='target' AND email=?").bind(guest).run();
 assert.equal((await attempt()).code,'CHAIN_SUBSCRIPTION_REQUIRED');
 await f.db.prepare("UPDATE cws_memberships SET role='planner' WHERE company_id='target' AND email=?").bind(guest).run();
 assert.equal(ok(await f.receive()).targets[0].companyId,'target');
 const result=ok(await attempt());assert.equal((await attempt()).status,409);
 const linked=(await f.read('target')).state;
 assert.equal(linked.projects.order.length,1);assert.doesNotMatch(JSON.stringify(linked),/SECRET_|PRIVATE_NOTE|Andere partij/);
 assert.equal(linked.ganttV2.byProject[result.targetProjectId].rows.length,1);
 assert.doesNotMatch(JSON.stringify(await f.list()),/targetCompanyId|targetProjectId/);
 ok(await f.respond(3,counter));ok(await f.review(4));
 const updated=(await f.read('target')).state.ganttV2.byProject[result.targetProjectId];
 assert.equal(Object.values(updated.sched)[0].start,counter.start);
 await f.db.prepare("UPDATE cws_companies SET billing_access_until='2020-01-01' WHERE id='target'").run();
 const before=(await f.read('target')).version;
 const response=ok(await f.respond(5,{taskId:'b',status:'accepted'}));
 assert.equal(response.syncStatus,'paused');assert.equal((await f.read('target')).version,before);
});

test('R19 context selection is explicit and read-only; snapshot contains no other partner data',async t=>{
 const f=await setup(t,{taskIds:['a'],contextTaskIds:['b'],permissions:{print:true},displayName:'Test User',message:'Graag één reactie per taak',respondBy:'2027-01-03'});
 const {invite}=ok(await f.receive());
 assert.equal(invite.tasks.length,1);
 assert.deepEqual(invite.contextTasks,[{id:'b',title:'Dak',...day('2027-01-06')}]);
 assert.equal(invite.message,'Graag één reactie per taak');assert.equal(invite.respondBy,'2027-01-03');
 assert.deepEqual(invite.permissions,{comment:true,respond:true,counter:true,print:true,reshare:false});
 assert.doesNotMatch(JSON.stringify(invite),/PRIVATE_NOTE|SECRET_CLIENT|Andere partij|private|admin@example/);
 const taskId='b';
 for(const request of [
   f.respond(1,{taskId,status:'accepted'}),f.act('comment',1,{taskId,note:'test'}),
   f.act('simulate',1,{changes:[{id:taskId,...day('2027-01-08')}]})
 ])assert.equal((await request).status,400);
 assert.equal((await f.send({contextTaskIds:['a']})).status,400);
 assert.equal((await f.send({contextTaskIds:['unknown']})).status,400);
 assert.equal((await f.send({permissions:{edit:true}})).status,400);
 assert.equal((await f.send({respondBy:'2027-02-31'})).status,400);
 const saved=await f.read();
 saved.state.ganttV2.byProject.p.rows.push({id:'new',type:'task',name:'Unlisted task',level:0});
 saved.state.ganttV2.byProject.p.sched.new=day('2027-02-01');
 await f.save(saved.state,saved.version);
 assert.doesNotMatch(JSON.stringify(await f.receive()),/Unlisted task/);
 assert.equal((await f.receive()).invite.revision,1);
});
test('R19 permissions are enforced server-side, changes require manager authority and invalidate stale controls',async t=>{
 const off={comment:false,respond:false,counter:false,print:false,reshare:false};
 const f=await setup(t,{taskIds:['a'],permissions:off,contextTaskIds:['private'],mailActions:false});
 const message=f.sent[0];assert.doesNotMatch(message.html,/Wijzigen|Accepteren|Afwijzen|Staalbouw/);
 const closedState=ok(await f.receive()).invite;
 assert.equal(closedState.contextTasks.length,1);
 assert.deepEqual(closedState.permissions,off);
 const privilegeAction={projectId,permissions:{counter:true},contextTaskIds:[],respondBy:'2027-01-09',expiresAt:'2099-01-01T00:00:00Z'};
 assert.equal((await f.act('permissions',1,privilegeAction)).status,403);
 assert.equal((await f.act('permissions',1,{...privilegeAction,expiresAt:'2019-01-01T00:00:00Z'},admin)).status,400);
 assert.equal((await f.act('comment',1,{taskId:'a',note:'test',permissions:{comment:true}})).status,403);
 assert.equal((await f.respond(1,accepted)).status,403);
 assert.equal((await f.respond(1,counter)).status,403);
 assert.equal((await f.act('simulate',1,{changes:[{id:'a',...day('2027-01-08')}]})).status,403);
 ok(await f.act('permissions',1,privilegeAction,admin));
 const next=ok(await f.receive()).invite;
 assert.equal(next.revision,2);assert.equal(next.expiresAt,'2099-01-01T00:00:00.000Z');
 assert.deepEqual(next.permissions,{...off,counter:true});assert.equal(next.respondBy,'2027-01-09');
 assert.doesNotMatch(JSON.stringify(next),/Andere partij|private|previousSettings|admin@example/);
 assert.equal((await f.respond(1,counter)).status,409);
 assert.equal((await f.respond(2,accepted)).status,403);
 assert.equal((await f.respond(2,counter,accepted)).status,403);
 ok(await f.respond(2,counter));
 assert.equal((await f.respond(2,counter)).status,409);
 assert.equal(ok(await f.receive()).invite.revision,3);
});
test('R19 independent comments retain status and counterproposal, use verified actor and notify both parties exactly once',async t=>{
 const f=await setup(t,{displayName:'Milan Smit'});
 const before=(await f.read()).version;
 const note='Is de kraan op maandag beschikbaar?';
 const payload={taskId:'a',note,actorName:'Forged',actor:'another@example.test',actorCompany:'Third party'};
 assert.equal((await f.act('comment',1,{...payload,note:'  '})).status,400);
 assert.equal((await f.act('comment',1,{...payload,note:'x'.repeat(1001)})).status,400);
 assert.equal((await f.act('comment',1,payload,'other@example.test')).status,404);
 assert.equal((await f.act('comment',1,{...payload,projectId})).status,403);
 ok(await f.act('comment',1,payload));
 assert.equal((await f.act('comment',1,payload)).status,409);
 assert.deepEqual(f.sent.map(m=>m.to),[guest,guest,admin]);
 for(const m of f.sent.slice(1))assert.match(m.html,/Is de kraan/);
 const snapshot=ok(await f.list()).invites[0];
 assert.equal(snapshot.status,'pending');assert.equal(snapshot.history[0].note,note);
 assert.equal(snapshot.history[0].actor,guest);assert.equal(snapshot.history[0].actorName,'Milan Smit');
 assert.equal(snapshot.history[0].actorCompany,'Dak BV');assert.equal(snapshot.history[0].revision,2);assert.ok(Date.parse(snapshot.history[0].at));
 assert.doesNotMatch(JSON.stringify(snapshot),/Forged|Third party/);
 ok(await f.respond(2,counter));ok(await f.act('comment',3,{projectId,taskId:'a',note:'Ja, vanaf 07.00 uur.'},admin));
 const v=ok(await f.receive()).invite;
 assert.equal(v.history[0].actorRole,'manager');assert.equal(v.history[0].note,'Ja, vanaf 07.00 uur.');
 assert.doesNotMatch(JSON.stringify(v),/admin@example/);
 assert.equal(v.tasks[0].status,'counter');assert.equal(v.tasks[0].actorName,'Milan Smit');
 assert.equal(v.tasks[0].actorCompany,'Dak BV');assert.equal(v.tasks[0].proposedStart,counter.start);
 assert.equal((await f.read()).version,before);
 assert.deepEqual(f.sent.slice(-2).map(m=>m.to),[admin,guest]);
 ok(await f.review(4));
 const final=ok(await f.list()).invites[0];
 assert.equal(final.tasks[0].actorRole,'manager');
 assert.equal(final.history[0].oldStart,date);
 assert.equal(final.tasks[0].oldStart,date);assert.equal(final.tasks[0].start,counter.start);
 assert.deepEqual(f.sent.slice(-2).map(m=>m.to),[admin,guest]);
});
test('R19 hypothetical dates project only disclosed work, support combined edits and never write project, event or mail',async t=>{
 const f=await setup(t,{contextTaskIds:['private']});
 const before=await f.read();
 const move={id:'a',...day('2027-01-08')};
 const r=ok(await f.act('simulate',1,{changes:[move,{id:'b',...day('2027-01-07')}]}));
 assert.equal(r.changes[0].deltaDays,4);assert.equal(r.changes[1].deltaDays,1);
 assert.equal(r.impacts.length,1);assert.equal(r.impactCount,1);assert.equal(r.impacts[0].id,'private');
 assert.equal(r.impacts[0].start,'2027-01-11');assert.equal(r.impacts[0].deltaDays,4);
 assert.doesNotMatch(JSON.stringify(r),/PRIVATE_NOTE|SECRET_CLIENT|admin@example/);
 for(const changes of [[{id:'private',...day('2027-01-07')}],[move,move],[{id:'a',...day('2027-02-31')}],[],[{}]]){
   assert.equal((await f.act('simulate',1,{changes})).status,400);
 }
 assert.equal((await f.act('simulate',1,{changes:[{id:'a',...day('2027-01-09')}]})).status,409);
 assert.equal((await f.act('simulate',1,{changes:[move]},'other@example.test')).status,404);
 const after=await f.read();assert.equal(after.version,before.version);assert.equal(after.raw,before.raw);
 assert.equal(ok(await f.receive()).invite.revision,1);assert.equal(f.sent.length,1);
 ok(await f.act('permissions',1,{projectId,contextTaskIds:[]},admin));
 assert.equal((await f.act('simulate',1,{changes:[move]})).status,409);
 const restricted=ok(await f.act('simulate',2,{changes:[move]}));
 assert.equal(restricted.impactCount,0);assert.deepEqual(restricted.impacts,[]);
 const manager=ok(await f.act('simulate',2,{projectId,changes:[move]},admin));
 assert.equal(manager.impacts[0].id,'private');
});
test('R19 an unrelated save does not transfer authorship of a schedule change to the last editor',async t=>{
 const f=await setup(t);
 const editor='editor@example.test';
 await f.db.prepare("INSERT INTO cws_memberships(company_id,email,display_name,role,active) VALUES ('internal',?,'Z. Planner','planner',1)").bind(editor).run();
 const first=await f.read();
 first.state.ganttV2.byProject.p.sched.a=day('2027-01-06');
 await writeStateCAS(f.db,{state:first.state,baseVersion:first.version,email:editor});
 const second=await f.read();
 second.state.projects.byId.p.client='Unrelated';
 await f.save(second.state,second.version);
 const i=ok(await f.list()).invites[0];
 assert.equal(i.history[0].actor,editor);
 assert.equal(i.history[0].actorName,'Z. Planner');assert.equal(i.history[0].actorRole,'manager');
 assert.equal(i.tasks[0].actorName,'Z. Planner');assert.equal(i.tasks[0].status,'review');assert.equal(i.tasks[0].oldStart,date);
 const guestView=ok(await f.receive()).invite;
 assert.doesNotMatch(JSON.stringify(guestView),/editor@example|admin@example|Unrelated/);
});
test('R19 managers can compare alternative schedules across invitations against a project version without committing any changes',async t=>{
 const f=await setup(t,{taskIds:['a']});
 const r=ok(await f.list()),before=await f.read();
 const body={action:'simulate',projectId,expectedVersion:r.version,
   changes:[{id:'a',...day('2027-01-08')},{id:'b',...day('2027-01-07')}]};
 assert.equal((await f.request(guest,body)).status,403);
 assert.equal((await f.request(admin,{...body,expectedVersion:r.version-1})).status,409);
 const outcome=ok(await f.request(admin,body));
 assert.equal(outcome.version,before.version);assert.equal(outcome.impacts[0].id,'private');
 assert.equal(outcome.impacts[0].start,'2027-01-11');assert.equal(outcome.changes.length,2);
 assert.equal((await f.read()).raw,before.raw);assert.equal(f.sent.length,1);
});
test('R19 schedule mail retains both changes even after a comment and an immediate acceptance, with one delivery per party',async t=>{
 const f=await setup(t);
 for(const [id,value] of [['a','2027-01-08'],['b','2027-01-12']]){
   const current=await f.read();
   current.state.ganttV2.byProject.p.sched[id]=day(value);
   await f.save(current.state,current.version);
   ok(await f.receive());
 }
 const mailRev=async()=>f.db.prepare('SELECT changed_revision FROM cws_chain WHERE id=?').bind(f.id).first('changed_revision');
 assert.equal(await mailRev(),2);
 ok(await f.act('comment',3,{taskId:'b',note:'Gecontroleerd.'}));
 ok(await f.respond(4,accepted,{taskId:'b',status:'accepted'}));
 assert.equal(await mailRev(),2);
 const before=f.sent.length;
 await Promise.all([dispatchChainMail(f.db,f.env),dispatchChainMail(f.db,f.env)]);
 await dispatchChainMail(f.db,f.env);
 assert.equal(await mailRev(),null);
 assert.deepEqual(f.sent.slice(before).map(m=>m.to),[admin,guest]);
 for(const m of f.sent.slice(before)){
   assert.match(m.html,/Staalbouw/);assert.match(m.html,/Dak/);
   assert.doesNotMatch(m.html,/Gecontroleerd|PRIVATE_NOTE|SECRET_CLIENT|Andere partij/);
 }
});
test('R19 migration defaults preserve old invites and only stale replies fail when two parties react concurrently',async t=>{
 const f=await setup(t);
 await f.db.prepare("UPDATE cws_chain SET settings_json='{}' WHERE id=?").bind(f.id).run();
 const invite=ok(await f.receive()).invite;
 assert.deepEqual(invite.permissions,{comment:true,respond:true,counter:true,print:false,reshare:false});
 assert.equal(invite.mailActions,true);assert.equal(invite.message,'');assert.equal(invite.contextTasks.length,0);
 const results=await Promise.all([f.respond(1,accepted),f.act('comment',1,{projectId,note:'Nieuw voorstel volgt.',taskId:'b'},admin)]);
 assert.deepEqual(results.map(r=>r.status).sort(),[200,409]);
 assert.equal(f.sent.length,3);assert.equal(ok(await f.receive()).invite.revision,2);
});
test('R19 shortage includes the department-day only once and stays inside the capacity package',async t=>{
 const f=await setup(t);
 const {state,version}=await f.read();
 state.settings.tables.departments=[{id:'D',name:'Montage',active:true}];
 const model=state.ganttV2.byProject.p;
 Object.assign(model.rows[0],{hoursMode:'manual',manualHours:8});
 Object.assign(model.rows[1],{hoursMode:'manual',manualHours:5,department:'D'});
 Object.assign(model.rows[2],{hoursMode:'manual',manualHours:3});
 await f.save(state,version);
 const changes=[{id:'a',...day('2027-01-08')},{id:'b',...day('2027-01-08')}];
 const result=ok(await f.request(admin,{action:'simulate',projectId,changes}));
 assert.deepEqual(result.capacity,{conflictCount:1,shortageHours:13,unassignedHours:3});
 assert.equal(ok(await f.act('simulate',1,{changes})).capacity,undefined);
 await f.db.prepare(`UPDATE cws_companies SET module_ids_json='["gantt"]' WHERE id='internal'`).run();
 assert.equal(ok(await f.request(admin,{action:'simulate',projectId,changes})).capacity,undefined);
});
