import assert from 'node:assert/strict';
import test from 'node:test';
import {createMigratedDb} from '../helpers/d1-sqlite.mjs';
import {makeContext,makeRequest} from '../helpers/context.mjs';
import {provisionCompany,scopedDatabase} from '../../../functions/api/_tenancy.js';
import {writeStateCAS,readActiveState} from '../../../functions/api/_state_storage.js';
import {DEFAULT_STATE_JSON} from '../../../functions/api/_shared.js';
import {cwsPdfText} from '../helpers/pdf-text.mjs';
import * as boards from '../../../functions/api/planboards.js';
import * as revisions from '../../../functions/api/planboard-revisions.js';
const OWNER='owner@cws.test',GUEST='guest@cws.test',TENANT='work-publication';
function context(db,path,{email=OWNER,company=TENANT,method='GET',body}={}){return makeContext(db,makeRequest('http://127.0.0.1'+path,{email,method,body,headers:company?{Cookie:'cws_company='+company,'X-CWS-Company':company}:{}}));}
async function response(r,status=200){const body=await r.json();assert.equal(r.status,status,JSON.stringify(body));return body;}
async function fixture(t){
 const db=createMigratedDb();t.after(()=>db.close());await provisionCompany(db,{id:TENANT,name:'Works',ownerEmail:OWNER,status:'active'});
 const state=JSON.parse(DEFAULT_STATE_JSON);state.projects={order:['P1','P2'],byId:{P1:{id:'P1',nr:'101',name:'Original project',client:'PRIVATE-CLIENT',planWork:{version:1,byId:{'T:P1:T1':{workStatus:'In behandeling',action:'Do not execute @someone',ownerIds:['EMP'],resourceIds:['EMP']}}}},P2:{id:'P2',name:'SECRET-HIDDEN'}},deptHours:[]};
 state.departments={order:['D'],byId:{D:{id:'D',name:'Montage',active:true}}};state.settings.tables.departments=[state.departments.byId.D];state.resources={order:['EMP'],byId:{EMP:{id:'EMP',type:'employee',name:'Public name',email:OWNER,privateAccount:'SECRET-ACCOUNT',active:true}}};
 state.ganttV2.byProject={P1:{rows:[{id:'T1',name:'Original task',hoursMode:'manual',manualHours:10,hours:10,type:'task',department:'D'},{id:'UNKNOWN',name:'Unknown hours',hoursMode:'auto',unscheduled:true,type:'task'}],sched:{}},P2:{rows:[],sched:{}}};
 state.planningAssignments=[{id:'N1',projectId:'P1',workItemId:'T:P1:T1',ganttTaskId:'T1',title:'Original booking',date:'2026-12-17',startTime:'08:00',endTime:'12:00',hours:4,employeeIds:['EMP'],departmentId:'D',resourceBookings:[],dayPlanningVersion:1,status:'gepland'},{id:'N2',projectId:'P2',title:'SECRET-BOOKING',date:'2026-12-17',hours:6,employeeIds:[],resourceBookings:[],departmentId:'D',dayPlanningVersion:1,status:'concept'}];
 await writeStateCAS(scopedDatabase(db,TENANT),{state,baseVersion:1,email:OWNER});
 const write=(body,email=OWNER,company=TENANT)=>revisions.onRequestPost(context(db,'/api/planboard-revisions',{method:'POST',body,email,company}));
 const read=(query,email=GUEST)=>revisions.onRequestGet(context(db,'/api/planboard-revisions?'+query,{email,company:''}));
 return {db,state,write,read};
}
const source=(kind='work-stock',patch={})=>({kind,stateVersion:2,lang:'nl',view:{projectId:'P1',columns:kind==='dayplanning'?['activity','date','hours','people','workItemId']:['title','hours','action','planningStatus'],...(kind==='dayplanning'?{periodStart:'2026-12-17',periodEnd:'2026-12-17'}:{})},ids:kind==='dayplanning'?['N1']:['T:P1:T1'],...patch});
async function prepare(f,s=source(),requestId='prepare-1'){return response(await f.write({action:'prepare-workboard',requestId,source:s}),201);}
async function publish(f,p,recipients=[GUEST],requestId='publish-1'){return response(await f.write({action:'publish-selection',requestId,boardId:p.board.boardId,version:p.board.version,presentation:p.presentation,originalRecipients:recipients}),201);}

test('workboard freezes server-derived undated display cells, unknown hours stay blank, current state edits cannot rewrite document or PDF',async t=>{
 const f=await fixture(t),s=source('work-stock',{ids:['T:P1:T1','T:P1:UNKNOWN']}),prepared=await prepare(f,s);assert.equal(prepared.board.version,1);assert.equal(prepared.board.document.rows[1].cells.c1.text,'');assert.match(prepared.board.document.rows[0].cells.c2.text,/Do not execute/);
 const before=(await readActiveState(scopedDatabase(f.db,TENANT))).raw,p=await publish(f,prepared),id=p.deliveries[0].id;
 assert.equal(f.db.sqlite.prepare('SELECT count(*) n FROM cws_invitations').get().n,0);assert.equal(f.db.sqlite.prepare('SELECT count(*) n FROM cws_planboard_guest_views').get().n,0);assert.equal(f.db.sqlite.prepare("SELECT count(*) n FROM cws_planboard_deliveries WHERE notify=1").get().n,0);
 const original=await response(await f.read('id='+id));assert.match(JSON.stringify(original),/Original task/);assert.doesNotMatch(JSON.stringify(original),/SECRET|PRIVATE-CLIENT|EMP|T:P1/);
 const pdf=await f.read('id='+id+'&format=pdf');assert.equal(pdf.status,200);const bytes=Buffer.from(await pdf.arrayBuffer());assert.match(bytes.toString('latin1'),/%PDF/);
 const newer=structuredClone(f.state);newer.projects.byId.P1.name='Changed project';newer.ganttV2.byProject.P1.rows[0].name='Changed task';newer.projects.byId.P1.planWork.byId['T:P1:T1'].action='Changed action';await writeStateCAS(scopedDatabase(f.db,TENANT),{state:newer,baseVersion:2,email:OWNER});
 assert.notEqual((await readActiveState(scopedDatabase(f.db,TENANT))).raw,before);assert.deepEqual((await response(await f.read('id='+id))).revision.document,original.revision.document);assert.deepEqual(Buffer.from(await (await f.read('id='+id+'&format=pdf')).arrayBuffer()),bytes);
});
test('dated and undated preparations retain separate identities and exact scoped canonical work links without copying capacity',async t=>{
 const f=await fixture(t),before=(await readActiveState(scopedDatabase(f.db,TENANT))).raw;
 const work=await prepare(f),day=await prepare(f,source('dayplanning'),'prepare-day');assert.notEqual(work.board.boardId,day.board.boardId);assert.match(day.board.document.rows[0].cells.c4.text,/T:P1:T1/);
 const w=await publish(f,work),d=await publish(f,day,[GUEST],'publish-day');assert.equal((await response(await f.read('id='+w.deliveries[0].id))).revision.document.rows.length,1);assert.equal((await response(await f.read('id='+d.deliveries[0].id))).revision.document.rows.length,1);assert.equal((await readActiveState(scopedDatabase(f.db,TENANT))).raw,before);
});
test('freeze rejects stale versions, mismatched filters, unselected hidden columns and non-admin publication authority',async t=>{
 const f=await fixture(t);assert.equal((await f.write({action:'prepare-workboard',requestId:'stale',source:source('work-stock',{stateVersion:1})})).status,409);
 assert.equal((await f.write({action:'prepare-workboard',requestId:'forged',source:source('dayplanning',{ids:['N2']})})).status,403);
 assert.equal((await f.write({action:'prepare-workboard',requestId:'columns',source:source('work-stock',{view:{columns:['privateAccount']}})})).status,400);
 await f.db.prepare("INSERT INTO cws_memberships(company_id,email,role,active) VALUES(?,'planner@cws.test','planner',1)").bind(TENANT).run();assert.equal((await f.write({action:'prepare-workboard',requestId:'planner',source:source()},'planner@cws.test')).status,403);
 const p=await prepare(f);assert.equal((await f.write({action:'publish',boardId:p.board.boardId,version:p.board.version,requestId:'full',presentation:{scope:'full-board'},originalRecipients:[GUEST]})).status,403);
});
test('prepare replay is stable, changing request content conflicts and source registry is immutable',async t=>{
 const f=await fixture(t),p=await prepare(f),again=await response(await f.write({action:'prepare-workboard',requestId:'prepare-1',source:source()}));assert.equal(again.replayed,true);assert.equal(again.board.boardId,p.board.boardId);
 assert.equal((await f.write({action:'prepare-workboard',requestId:'prepare-1',source:source('dayplanning')})).status,409);assert.throws(()=>f.db.sqlite.exec("UPDATE cws_workboard_sources SET kind='dayplanning'"),/IMMUTABLE/);assert.throws(()=>f.db.sqlite.exec('DELETE FROM cws_workboard_sources'),/IMMUTABLE/);
 for(const action of ['unlock','save','undo','redo','archive','restore']){
   const forbidden=await boards.onRequestPost(context(f.db,'/api/planboards',{method:'POST',body:{action,boardId:p.board.boardId,version:1,requestId:'generic-'+action,name:'Altered',document:p.board.document}}));assert.equal(forbidden.status,423,action);
 }
});
test('project-only recipients require current full-project access and JSON, PDF, acknowledgement and added grants all recheck it',async t=>{
 const f=await fixture(t),p=await prepare(f);await f.db.prepare("INSERT INTO cws_memberships(company_id,email,role,active,access_scope) VALUES(?,?,'viewer',1,'projects')").bind(TENANT,GUEST).run();
 assert.equal((await f.write({action:'publish-selection',boardId:p.board.boardId,version:p.board.version,requestId:'denied',presentation:p.presentation,originalRecipients:[GUEST]})).status,403);
 await f.db.prepare("INSERT INTO cws_project_members(company_id,project_id,email,role,scope_kind,active,created_by,updated_by) VALUES(?,'P1',?,'viewer','project',1,?,?)").bind(TENANT,GUEST,OWNER,OWNER).run();
 const published=await publish(f,p),id=published.deliveries[0].id;assert.equal((await f.read('id='+id)).status,200);
 await f.db.prepare('UPDATE cws_project_members SET active=0 WHERE company_id=? AND email=?').bind(TENANT,GUEST).run();for(const query of ['id='+id,'id='+id+'&format=pdf'])assert.equal((await f.read(query)).status,404);
 assert.equal((await f.write({action:'acknowledge',id},GUEST,'')).status,404);
 assert.equal((await f.write({action:'share',boardId:p.board.boardId,sequence:published.revision.sequence,requestId:'share-later',recipient:GUEST})).status,403);
 await f.db.prepare('DELETE FROM cws_project_members WHERE company_id=? AND email=?').bind(TENANT,GUEST).run();await f.db.prepare('DELETE FROM cws_memberships WHERE company_id=? AND email=?').bind(TENANT,GUEST).run();assert.equal((await f.read('id='+id)).status,404,'deleted project membership cannot become an external grant');
});

test('private bound project fields require company access and publisher demotion stops frozen JSON and PDF',async t=>{
 const f=await fixture(t),current=structuredClone(f.state);current.projects.planboardFields=[{id:'client',label:'Klantgegevens',kind:'data',binding:'project.client'}];
 await writeStateCAS(scopedDatabase(f.db,TENANT),{state:current,baseVersion:2,email:OWNER});
 const s=source('work-stock',{stateVersion:3,view:{projectId:'P1',columns:['title','field:client']}}),p=await prepare(f,s);
 await f.db.prepare("INSERT INTO cws_memberships(company_id,email,role,active,access_scope) VALUES(?,?,'viewer',1,'projects')").bind(TENANT,GUEST).run();
 await f.db.prepare("INSERT INTO cws_project_members(company_id,project_id,email,role,scope_kind,active,created_by,updated_by) VALUES(?,'P1',?,'viewer','project',1,?,?)").bind(TENANT,GUEST,OWNER,OWNER).run();
 assert.equal((await f.write({action:'publish-selection',requestId:'private',boardId:p.board.boardId,version:p.board.version,presentation:p.presentation,originalRecipients:[GUEST]})).status,403);
 const published=await publish(f,p,['external@cws.test']),id=published.deliveries[0].id;assert.equal((await f.read('id='+id,'external@cws.test')).status,200);
 await f.db.prepare("INSERT INTO cws_memberships(company_id,email,role,active) VALUES(?,'other-admin@cws.test','admin',1)").bind(TENANT).run();await f.db.prepare("UPDATE cws_memberships SET role='planner' WHERE company_id=? AND email=?").bind(TENANT,OWNER).run();
 for(const query of ['id='+id,'id='+id+'&format=pdf'])assert.equal((await f.read(query,'external@cws.test')).status,404);
});
test('canonical dated vehicles and supplies never include other resource types, private supplier fields or hidden selected columns',async t=>{
 const f=await fixture(t),current=structuredClone(f.state);current.resources.byId.VAN={id:'VAN',type:'vehicle',name:'Bestelbus'};current.resources.byId.SECRET_TOOL={id:'SECRET_TOOL',type:'tool',name:'SECRET-TOOL'};
 current.planningAssignments[0].resourceBookings=[{resourceId:'VAN',quantity:1},{resourceId:'SECRET_TOOL',quantity:1}];current.planningAssignments[0].requirements=[{id:'REQ',label:'Bevestiging',type:'material',quantity:2,unit:'st',status:'ready',reference:'SECRET-PROVIDER',notes:'SECRET-SUPPLIER-NOTE'}];
 await writeStateCAS(scopedDatabase(f.db,TENANT),{state:current,baseVersion:2,email:OWNER});
 const p=await prepare(f,source('dayplanning',{stateVersion:3,view:{projectId:'P1',periodStart:'2026-12-17',periodEnd:'2026-12-17',columns:['activity','vehicles','supplies']}}));const shown=JSON.stringify(p.board.document);assert.match(shown,/Bestelbus/);assert.match(shown,/Bevestiging/);assert.doesNotMatch(shown,/SECRET-TOOL|SECRET-PROVIDER|SECRET-SUPPLIER-NOTE/);
});

test('a planning write between source read and freeze commits no stale source snapshot',async t=>{
 const f=await fixture(t),batch=f.db.batch.bind(f.db);let injected=false;
 f.db.batch=async statements=>{if(!injected&&statements.some(statement=>statement.sql.includes('INSERT INTO cws_planboard_versions'))){injected=true;const next=structuredClone(f.state);next.projects.byId.P1.name='Concurrent rename';await writeStateCAS(scopedDatabase(f.db,TENANT),{state:next,baseVersion:2,email:OWNER});}return batch(statements);};
 assert.equal((await f.write({action:'prepare-workboard',requestId:'concurrent',source:source()})).status,409);assert.equal(f.db.sqlite.prepare('SELECT count(*) n FROM cws_workboard_sources').get().n,0);assert.equal(f.db.sqlite.prepare('SELECT count(*) n FROM cws_planboard_versions').get().n,0);
});
test('queued frozen-source mail is cancelled after recipient scope revocation without contacting a provider',async t=>{
 const f=await fixture(t),p=await prepare(f);await f.db.prepare("INSERT INTO cws_memberships(company_id,email,role,active,access_scope) VALUES(?,?,'viewer',1,'projects')").bind(TENANT,GUEST).run();await f.db.prepare("INSERT INTO cws_project_members(company_id,project_id,email,role,scope_kind,active,created_by,updated_by) VALUES(?,'P1',?,'viewer','project',1,?,?)").bind(TENANT,GUEST,OWNER,OWNER).run();
 const published=await response(await f.write({action:'publish-selection',requestId:'queued',boardId:p.board.boardId,version:p.board.version,presentation:p.presentation,originalRecipients:[GUEST],sendEmail:true}),201),id=published.deliveries[0].id;
 await f.db.prepare('UPDATE cws_project_members SET active=0 WHERE company_id=? AND email=?').bind(TENANT,GUEST).run();
 const {dispatchPlanboardMail}=await import('../../../functions/api/_planboard_revision_mail.js');await dispatchPlanboardMail(f.db,{});const row=await f.db.prepare('SELECT mail_status,mail_next_attempt_at FROM cws_planboard_deliveries WHERE id=?').bind(id).first();assert.equal(row.mail_status,'cancelled');assert.equal(row.mail_next_attempt_at,null);
});


test('preparing the frozen selection, source contract and audit rolls back together when audit insertion fails',async t=>{
 const f=await fixture(t);f.db.failBatchAt=2;assert.equal((await f.write({action:'prepare-workboard',requestId:'failed-audit',source:source()})).status,500);
 for(const table of ['cws_planboard_versions','cws_workboard_sources'])assert.equal(f.db.sqlite.prepare('SELECT count(*) n FROM '+table).get().n,0);assert.equal(f.db.sqlite.prepare("SELECT count(*) n FROM audit_log WHERE action='workboard_selection_prepared'").get().n,0);
 f.db.failBatchAt=null;const prepared=await prepare(f,source(),'failed-audit');assert.ok(prepared.board.boardId);assert.equal(f.db.sqlite.prepare("SELECT count(*) n FROM audit_log WHERE action='workboard_selection_prepared'").get().n,1);
});
for(const change of ["status='paused'","module_ids_json='[]'","billing_access_until='2000-01-01'"])test('a concurrent company entitlement change prevents preparation: '+change,async t=>{
 const f=await fixture(t),batch=f.db.batch.bind(f.db);let injected=false;
 f.db.batch=async statements=>{if(!injected&&statements.some(statement=>statement.sql.includes('INSERT INTO cws_planboard_versions'))){injected=true;await f.db.prepare('UPDATE cws_companies SET '+change+' WHERE id=?').bind(TENANT).run();}return batch(statements);};
 assert.equal((await f.write({action:'prepare-workboard',requestId:'changed-entitlement',source:source()})).status,409);assert.equal(f.db.sqlite.prepare('SELECT count(*) n FROM cws_workboard_sources').get().n,0);
});

test('explicit four-module capacity packages can freeze and publish selections, while switching to Gantt-only blocks JSON and PDF',async t=>{
 const f=await fixture(t);await f.db.prepare('UPDATE cws_companies SET module_ids_json=? WHERE id=?').bind(JSON.stringify(['projecten','gantt','capaciteit','instellingen']),TENANT).run();const p=await prepare(f),published=await publish(f,p),id=published.deliveries[0].id;assert.equal((await f.read('id='+id)).status,200);assert.equal((await f.read('id='+id+'&format=pdf')).status,200);
 await f.db.prepare("UPDATE cws_companies SET module_ids_json='[\"gantt\"]' WHERE id=?").bind(TENANT).run();assert.equal((await f.write({action:'prepare-workboard',requestId:'gantt-only',source:source()})).status,403);assert.equal((await f.read('id='+id)).status,404);assert.equal((await f.read('id='+id+'&format=pdf')).status,404);
});

test('the company export retains new source, participant invitation and support history with tenant filters and no invitation secrets',async t=>{
 const f=await fixture(t),p=await prepare(f);const {onRequestPost:inviteBoard}=await import('../../../functions/api/board-participants.js'),{onRequestPost:supportPost}=await import('../../../functions/api/support-sessions.js'),{onRequestGet:exportCompany}=await import('../../../functions/api/company.js');
 const invite=await response(await inviteBoard(context(f.db,'/api/board-participants',{method:'POST',body:{action:'invite',requestId:'export-invite',boardId:p.board.boardId,email:GUEST,role:'viewer',columns:['c0'],accessExpiresAt:new Date(Date.now()+86400000).toISOString()}})),201);
 const consent=await response(await supportPost(context(f.db,'/api/support-sessions',{method:'POST',body:{action:'grant',reason:'Export support trace',minutes:60,confirmed:true,confirmation:'TOESTEMMING Works'}})),201);
 const platform=context(f.db,'/api/support-sessions',{method:'POST',body:{action:'start',companyId:TENANT,consentId:consent.consent.id,reason:'Controlled readonly diagnosis',confirm:'READ_ONLY'}});platform.env.CWS_PLATFORM_ADMIN_EMAILS=OWNER;await response(await supportPost(platform),201);
 const exported=await response(await exportCompany(context(f.db,'/api/company?action=export&companyId='+TENANT)));assert.equal(exported.exportComplete,true);assert.equal(exported.workboardSources.length,1);assert.equal(exported.boardInvitations[0].id,invite.invitation.id);assert.equal(exported.supportConsents[0].reason,'Export support trace');assert.equal(exported.supportSessions[0].reason,'Controlled readonly diagnosis');assert.equal(exported.boardInvitations[0].token_hash,undefined);assert.equal(exported.workboardSources[0].request_hash,undefined);assert.equal(exported.boardInvitations[0].request_hash,undefined);assert.doesNotMatch(JSON.stringify(exported),new RegExp(new URL(invite.inviteUrl).searchParams.get('token')));
});

test('dated team sharing uses only the active immutable booking snapshot name and correct team or employee filter identity',async t=>{
 const f=await fixture(t),current=structuredClone(f.state);current.settings.datasets.teams={order:['CREW'],byId:{CREW:{id:'CREW',name:'Snapshot crew',employeeIds:['EMP'],active:true}}};current.planningAssignments[0]=globalThis.CWSPlanboardTeams.attach(current,current.planningAssignments[0],'CREW');await writeStateCAS(scopedDatabase(f.db,TENANT),{state:current,baseVersion:2,email:OWNER});
 const changed=structuredClone(current);changed.settings.datasets.teams.byId.CREW.name='SECRET-RENAMED-MASTER';await writeStateCAS(scopedDatabase(f.db,TENANT),{state:changed,baseVersion:3,email:OWNER});
 const view={projectId:'P1',periodStart:'2026-12-17',periodEnd:'2026-12-17',columns:['activity','teams'],resourceType:'team',resourceId:'CREW'};const prepared=await prepare(f,source('dayplanning',{stateVersion:4,view}));const shown=JSON.stringify(prepared.board.document);assert.match(shown,/Snapshot crew/);assert.doesNotMatch(shown,/SECRET-RENAMED-MASTER|employeeIds|resourceBookings|owner@/);
 assert.equal((await f.write({action:'prepare-workboard',requestId:'wrong-team',source:source('dayplanning',{stateVersion:4,view:{...view,resourceId:'EMP'}})})).status,403);
 const employee=await prepare(f,source('dayplanning',{stateVersion:4,view:{...view,resourceType:'employee',resourceId:'EMP'}}),'employee-scope');assert.equal(employee.board.document.rows.length,1);
});


test('dated supplies freeze typed resource demand with safe names, quantities and windows without fabricating a reservation',async t=>{
 const f=await fixture(t),current=structuredClone(f.state);current.resources.byId.VAN={id:'VAN',name:'Approved van',type:'vehicle',privateNotes:'SECRET-VEHICLE-NOTE',provider:{secret:'SECRET-PROVIDER'}};
 current.planningAssignments[0].resourceRequirements=[{id:'SECRET-NEED-ID',type:'vehicle',resourceId:'VAN',quantity:2,unit:'st',startTime:'09:00',endTime:'10:00'},{id:'SECRET-GENERIC-ID',type:'machine',quantity:3,unit:'st'},{id:'SECRET-CUSTOM-ID',type:'custom:Kraanploeg',quantity:1}];
 await writeStateCAS(scopedDatabase(f.db,TENANT),{state:current,baseVersion:2,email:OWNER});
 for(const [lang,required,unreserved]of [['nl','Benodigd','geen reservering'],['en','Required','not a reservation'],['de','Benötigt','keine Reservierung']]){
  const prepared=await prepare(f,source('dayplanning',{stateVersion:3,lang,view:{projectId:'P1',periodStart:'2026-12-17',periodEnd:'2026-12-17',columns:['activity','supplies']}}),'typed-demand-'+lang),shown=JSON.stringify(prepared.board.document);assert.match(shown,new RegExp(required+': Approved van × 2 st · 09:00–10:00'));assert.match(shown,new RegExp(unreserved));assert.match(shown,/× 3 st · 08:00–12:00/);assert.match(shown,/Kraanploeg × 1/);assert.doesNotMatch(shown,/SECRET|resourceId|resourceBookings|provider/);
 }
 const hidden=await prepare(f,source('dayplanning',{stateVersion:3,view:{projectId:'P1',periodStart:'2026-12-17',periodEnd:'2026-12-17',columns:['activity']}}),'typed-demand-hidden');assert.doesNotMatch(JSON.stringify(hidden.board.document),/Approved van|Kraanploeg|SECRET/);
 assert.deepEqual((await readActiveState(scopedDatabase(f.db,TENANT))).state.planningAssignments[0].resourceBookings,[],'displaying demand creates no resource reservation');
});


async function sequenceFixture(f){
 const current=structuredClone(f.state);
 current.resources.byId.SECOND={id:'SECOND',type:'employee',name:'Second queue',email:'other@cws.test',active:true,privateAccount:'SECRET-SECOND-ACCOUNT'};
 current.resources.byId.MACHINE={id:'MACHINE',type:'machine',name:'SECRET-FILTERED-MACHINE',active:true};
 current.resources.byId.ARCHIVED={id:'ARCHIVED',type:'employee',name:'SECRET-ARCHIVED-QUEUE',active:false};
 const work=current.projects.byId.P1.planWork.byId;
 work['W:ONE']={loose:true,title:'One work',hours:5,resourceIds:['EMP','SECOND','MACHINE'],ownerIds:['EMP'],action:'SECRET-UNSELECTED-ACTION',rankByResource:{all:9,EMP:20,SECOND:0,MACHINE:0}};
 work['W:TWO']={loose:true,title:'Two work',hours:3,resourceIds:['EMP','SECOND'],ownerIds:['EMP'],rankByResource:{all:0,EMP:0,SECOND:20}};
 work['W:UNASSIGNED']={loose:true,title:'Unassigned work',hours:null,resourceIds:[],ownerIds:['EMP'],rankByResource:{all:2}};
 work['W:MACHINE']={loose:true,title:'SECRET-MACHINE-WORK',hours:7,resourceIds:['MACHINE']};
 work['W:ARCHIVED']={loose:true,title:'SECRET-ARCHIVED-WORK',hours:9,resourceIds:['ARCHIVED']};
 await writeStateCAS(scopedDatabase(f.db,TENANT),{state:current,baseVersion:2,email:OWNER});
 return current;
}
const sequenceSource=(view={},ids=['W:ONE','W:TWO'],lang='nl')=>source('work-sequence',{stateVersion:3,lang,view:{projectId:'P1',resourceType:'employee',columns:['title','hours'],...view},ids});

test('frozen sequence preserves each visible resource queue and its own canonical rank in recipient JSON and immutable PDF',async t=>{
 const f=await fixture(t),current=await sequenceFixture(f),before=(await readActiveState(scopedDatabase(f.db,TENANT))).raw;
 const prepared=await prepare(f,sequenceSource());
 assert.deepEqual(prepared.board.document.columns.map(column=>column.name),['Resource','Positie','Project / werkitem','Benodigd']);
 const queueRows=doc=>doc.rows.map(row=>[row.cells.c0.text,row.cells.c1.text,row.cells.c2.text.split('\n')[0],row.cells.c3.text]);
 const expected=[['Public name','1','Two work','3'],['Public name','2','One work','5'],['Second queue','1','One work','5'],['Second queue','2','Two work','3']];
 assert.deepEqual(queueRows(prepared.board.document),expected,'one canonical item occurs in each resource queue, using that queue rank rather than request/global order');
 assert.equal(new Set(prepared.board.document.rows.map(row=>row.id)).size,4,'occurrence IDs identify display rows only');
 assert.equal((await readActiveState(scopedDatabase(f.db,TENANT))).raw,before,'freezing sequence books no dates, effort or new work identities');
 await f.db.prepare("INSERT INTO cws_memberships(company_id,email,role,active,access_scope) VALUES(?,?,'viewer',1,'projects')").bind(TENANT,GUEST).run();
 await f.db.prepare("INSERT INTO cws_project_members(company_id,project_id,email,role,scope_kind,active,created_by,updated_by) VALUES(?,'P1',?,'viewer','project',1,?,?)").bind(TENANT,GUEST,OWNER,OWNER).run();
 const publication=await publish(f,prepared),id=publication.deliveries[0].id,original=await response(await f.read('id='+id));
 assert.deepEqual(queueRows(original.revision.document),expected);assert.equal(original.revision.document.columns.length,4,'only structural context and selected business columns are disclosed');
 assert.doesNotMatch(JSON.stringify(original),/SECRET|rankByResource|W:ONE|W:TWO|SECOND|MACHINE|ARCHIVED|privateAccount|PRIVATE-CLIENT/);
 const pdf=Buffer.from(await (await f.read('id='+id+'&format=pdf')).arrayBuffer()),pdfText=cwsPdfText(pdf);
 assert.match(pdfText,/Resource/);assert.match(pdfText,/Positie/);assert.doesNotMatch(pdfText,/SECRET|PRIVATE-CLIENT|W:ONE|rankByResource/);
 assert.deepEqual([...pdfText.matchAll(/(?:One|Two) work/g)].map(match=>match[0]),['Two work','One work','One work','Two work'],'actual PDF text retains the two different queue orders');
 const changed=structuredClone(current);changed.resources.byId.EMP.name='Changed first queue';changed.resources.byId.SECOND.name='Changed second queue';changed.projects.byId.P1.planWork.byId['W:ONE'].rankByResource={EMP:-1,SECOND:100};changed.projects.byId.P1.planWork.byId['W:TWO'].title='Changed work';
 await writeStateCAS(scopedDatabase(f.db,TENANT),{state:changed,baseVersion:3,email:OWNER});
 assert.deepEqual((await response(await f.read('id='+id))).revision.document,original.revision.document);assert.deepEqual(Buffer.from(await (await f.read('id='+id+'&format=pdf')).arrayBuffer()),pdf);
 await f.db.prepare('UPDATE cws_project_members SET active=0 WHERE company_id=? AND email=?').bind(TENANT,GUEST).run();
 assert.equal((await f.read('id='+id)).status,404);assert.equal((await f.read('id='+id+'&format=pdf')).status,404,'frozen queue context retains current recipient-authority checks');
});

test('sequence resource, type and own-planning filters never expand hidden queues; unassigned work remains unknown and stock stays flat',async t=>{
 const f=await fixture(t);await sequenceFixture(f);
 const own=await prepare(f,sequenceSource({myPlanning:true,columns:['hours']},['W:ONE','W:TWO','W:UNASSIGNED']),'own-sequence');
 assert.deepEqual(own.board.document.rows.map(row=>[row.cells.c0.text,row.cells.c1.text,row.cells.c2.text]),[['Nog toewijzen','1',''],['Public name','1','3'],['Public name','2','5']]);
 assert.doesNotMatch(JSON.stringify(own.board.document),/Second queue|SECRET|One work|Two work/,'structural context does not restore unselected business columns or another owner queue');
 const filtered=await prepare(f,sequenceSource({resourceId:'SECOND'},['W:ONE','W:TWO']),'second-sequence');assert.deepEqual(filtered.board.document.rows.map(row=>[row.cells.c0.text,row.cells.c2.text.split('\n')[0]]),[['Second queue','One work'],['Second queue','Two work']]);
 const unassigned=await prepare(f,sequenceSource({resourceId:'EMP'},['W:UNASSIGNED']),'unassigned-sequence');assert.equal(unassigned.board.document.rows[0].cells.c3.text,'','unknown demand is not converted into zero by sequence context');
 for(const id of ['W:MACHINE','W:ARCHIVED'])assert.equal((await f.write({action:'prepare-workboard',requestId:'outside-'+id,source:sequenceSource({},[id])})).status,403,'nonvisible item rejected rather than broadening groups');
 const stock=await prepare(f,source('work-stock',{stateVersion:3,view:{projectId:'P1',columns:['title','hours']},ids:['W:ONE','W:TWO']}),'flat-stock');assert.equal(stock.board.document.columns.length,2);assert.equal(stock.board.document.rows.length,2);assert.match(stock.board.document.rows[0].cells.c0.text,/^One work/);assert.doesNotMatch(JSON.stringify(stock.board.document),/Second queue|Positie|SECRET/);
});
for(const [lang,position,unassigned]of [['en','Position','Not assigned yet'],['de','Position','Noch zuweisen']])test('sequence structural context is authored in '+lang,async t=>{
 const f=await fixture(t);await sequenceFixture(f);const p=await prepare(f,sequenceSource({columns:['hours']},['W:UNASSIGNED'],lang));assert.equal(p.board.document.columns[1].name,position);assert.equal(p.board.document.columns[0].name,lang==='de'?'Ressource':'Resource');assert.equal(p.board.document.rows[0].cells.c0.text,unassigned);assert.equal(p.board.document.rows[0].cells.c2.text,'');
});

test('A30/A44 work filters, stock numbering and dated publication respect exact resource and booking scopes',async t=>{
 const f=await fixture(t),s=f.state;
 const work=s.projects.byId.P1.planWork;
 s.projects.planboardFields=[
   {id:'fBooking',label:'Boekingswaarde',kind:'free',scope:'booking',binding:'work.action'},
   {id:'fResource',label:'Vak',kind:'free',scope:'resource',binding:'work.action'},
   {id:'fHours',label:'Bronuren',kind:'data',binding:'booking.hours'}
 ];
 s.planningAssignments[0].location='Hal noord';
 s.planningAssignments.push({...s.planningAssignments[0],id:'N3',date:'2026-12-18'});
 s.resources.byId.EMP2={...s.resources.byId.EMP,id:'EMP2',name:'Other person',email:'other@cws.test'};s.resources.order.push('EMP2');
 work.byId['T:P1:T1'].resourceIds.push('EMP2');
 work.bookingValues={N1:{fBooking:'Maandag'},N3:{fBooking:'ANDERE-DAG'}};
 work.resourceValues={EMP:{fResource:'Lasser'},EMP2:{fResource:'ANDERE-RESOURCE'}};
 await writeStateCAS(scopedDatabase(f.db,TENANT),{state:s,baseVersion:2,email:OWNER});
 const dated=await prepare(f,source('dayplanning',{stateVersion:3,view:{periodStart:'2026-12-17',periodEnd:'2026-12-17',columns:['location','work:fBooking','work:fResource','work:fHours']}}),'dated-fields');
 const first=dated.board.document.rows[0].cells;
 assert.deepEqual([first.c0.text,first.c1.text,first.c2.text,first.c3.text],['Hal noord','Maandag','Lasser','4']);
 assert.doesNotMatch(JSON.stringify(dated.board.document),/ANDERE-|PRIVATE-CLIENT/);
 const queue=await prepare(f,source('work-sequence',{stateVersion:3,view:{resourceId:'EMP',columns:['title','field:fResource']}}),'queue-fields');
 assert.match(JSON.stringify(queue.board.document),/Lasser/);assert.doesNotMatch(JSON.stringify(queue.board.document),/ANDERE-|PRIVATE-CLIENT/);
 const view={projectId:'P1',columns:['title','client','projectNumber','order'],workFilter:{key:'title',text:'Original task'}};
 const stock=await prepare(f,source('work-stock',{stateVersion:3,view}),'stock-fields');
 const cells=stock.board.document.rows[0].cells;
 assert.deepEqual([cells.c1.text,cells.c2.text,cells.c3.text],['PRIVATE-CLIENT','101','1']);
 const mismatch=source('work-stock',{stateVersion:3,view:{...view,workFilter:{key:'title',text:'Missing'}}});
 assert.equal((await f.write({action:'prepare-workboard',requestId:'stock-mismatch',source:mismatch})).status,403);
});

for(const [lang,date,hours,caption] of [
 ['nl','17-12-2026','0,25','Kolommen'],['en','17/12/2026','0.25','Columns'],['de','17.12.2026','0,25','Spalten']
])test('H14 '+lang+' dated board, period filtering and frozen PDF agree on local days and decimal hours',async t=>{
 const f=await fixture(t),current=structuredClone(f.state);
 Object.assign(current.planningAssignments[0],{hours:.25,endTime:'08:15',title:'Lot 012.50'});
 await writeStateCAS(scopedDatabase(f.db,TENANT),{state:current,baseVersion:2,email:OWNER});
 const request=source('dayplanning',{lang,stateVersion:3});
 const p=await prepare(f,request);
 const replay=await response(await f.write({action:'prepare-workboard',requestId:'prepare-1',source:request}));
 assert.deepEqual(replay.presentation,p.presentation);
 assert.equal(p.presentation.lang,lang);
 assert.equal(p.board.document.rows[0].cells.c1.text,date);
 assert.equal(p.board.document.rows[0].cells.c2.text,hours);
 assert.ok(p.board.name.endsWith(date+' – '+date));
 p.presentation={...p.presentation,scope:'period',dateColumn:'c1',period:{start:'2026-12-17',end:'2026-12-17'},columns:[0,1,2]};
 const revision=await publish(f,p),id=revision.deliveries[0].id;
 const doc=(await response(await f.read('id='+id))).revision.document;
 assert.deepEqual(Object.values(doc.rows[0].cells).map(c=>c.text),['Lot 012.50',date,hours]);
 const pdf=await f.read('id='+id+'&format=pdf');assert.equal(pdf.status,200);
 const text=cwsPdfText(Buffer.from(await pdf.arrayBuffer()));
 for(const marker of [date,hours,caption,'Lot 012.50'])assert.ok(text.includes(marker),marker);
 assert.doesNotMatch(text,/2026-12-17|SECRET|PRIVATE|Public name|T:P1/);
 const saved=await readActiveState(scopedDatabase(f.db,TENANT));
 assert.equal(saved.state.planningAssignments[0].date,'2026-12-17');
 assert.equal(saved.state.planningAssignments[0].hours,.25);
});

test('H08 a frozen break follows the selected time column into the reader and PDF and stays out of a restricted selection',async t=>{
 const f=await fixture(t),current=structuredClone(f.state);
 Object.assign(current.planningAssignments[0],{bookingMode:'fixed-times',breakOffsetMinutes:60,breakDurationMinutes:15});
 await writeStateCAS(scopedDatabase(f.db,TENANT),{state:current,baseVersion:2,email:OWNER});
 const request=source('dayplanning',{stateVersion:3});
 request.view.columns=['activity','time','hours'];
 const p=await prepare(f,request);
 assert.equal(p.board.document.rows[0].cells.c1.text,'08:00–12:00 · Pauze 09:00–09:15');
 const revision=await publish(f,p),id=revision.deliveries[0].id;
 const doc=(await response(await f.read('id='+id))).revision.document;
 assert.match(doc.rows[0].cells.c1.text,/Pauze 09:00–09:15/);
 const pdf=await f.read('id='+id+'&format=pdf');assert.equal(pdf.status,200);
 const text=cwsPdfText(Buffer.from(await pdf.arrayBuffer()));
 for(const marker of ['Pauze','09:00','09:15'])assert.ok(text.includes(marker),marker);
 assert.doesNotMatch(text,/SECRET|PRIVATE|breakOffsetMinutes|breakDurationMinutes/);
 request.view.columns=['activity','hours'];
 const hidden=await prepare(f,request,'hidden-time');
 assert.doesNotMatch(JSON.stringify(hidden.board.document),/Pauze|09:00|09:15|breakOffsetMinutes|breakDurationMinutes/);
});
