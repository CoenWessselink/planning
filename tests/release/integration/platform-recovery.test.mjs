import test from 'node:test';
import assert from 'node:assert/strict';
import {createMigratedDb} from '../helpers/d1-sqlite.mjs';
import {makeContext,makeRequest,jsonBody} from '../helpers/context.mjs';
import {provisionCompany,scopedDatabase} from '../../../functions/api/_tenancy.js';
import {DEFAULT_STATE_JSON} from '../../../functions/api/_shared.js';
import {readActiveState,writeStateCAS} from '../../../functions/api/_state_storage.js';
import {dayPlanningB0} from '../helpers/dayplanning-fixture.mjs';
import * as platform from '../../../functions/api/platform-recovery.js';
import * as recovery from '../../../functions/api/recovery.js';
const OP='operator@example.test',OWNER='owner@example.test',PURPOSE='planning-recovery';
async function fixture(t){
 const db=createMigratedDb();t.after(()=>db.close());
 for(const id of ['restore_a','restore_b'])await provisionCompany(db,{id,name:id==='restore_a'?'Bedrijf Alfa':'Bedrijf Beta',ownerEmail:OWNER,status:'active'});
 await db.prepare("UPDATE cws_companies SET module_ids_json='[\"gantt\",\"capaciteit\",\"calculatie\",\"rapportage\"]',trial_enabled=1,trial_starts_at='2026-01-01T00:00:00Z',trial_ends_at='2026-02-01T00:00:00Z',billing_access_until='2099-01-01T00:00:00Z' WHERE id='restore_a'").run();
 await db.prepare("INSERT INTO cws_files(id,company_id,object_key,name,content_type,size_bytes,sha256,created_by) VALUES('keep-file','restore_a','keep-object','keep.pdf','application/pdf',4,?,?)").bind('a'.repeat(64),OWNER).run();
 const state=JSON.parse(DEFAULT_STATE_JSON);state.projects={order:['P'],byId:{P:{id:'P',name:'Oorspronkelijk',nr:'R33',needHours:80,status:'In te plannen'}},deptHours:[]};state.auditLog=[{id:'old-audit',message:'Old audit'}];
 await writeStateCAS(scopedDatabase(db,'restore_a'),{state,baseVersion:1,email:OWNER});state.projects.byId.P.name='Huidige planning';state.projects.byId.P.needHours=88;state.auditLog.push({id:'current-audit',message:'Keep current audit'});await writeStateCAS(scopedDatabase(db,'restore_a'),{state,baseVersion:2,email:OWNER});
 function ctx(path='/api/platform-recovery?companyId=restore_a&purpose='+PURPOSE,{email=OP,body,method=body?'POST':'GET',...options}={}){return makeContext(db,makeRequest('http://127.0.0.1'+path,{email,method,body,headers:{Cookie:'cws_company=restore_b','X-CWS-Company':'restore_b'},...options}),{CWS_PLATFORM_ADMIN_EMAILS:OP});}
 const call=async(body,options={})=>{const r=await platform.onRequestPost(ctx('/api/platform-recovery',{body:{companyId:'restore_a',purpose:PURPOSE,reason:'Herstel na gecontroleerde fout',...body},...options}));return {status:r.status,...await jsonBody(r)};};
 const backup=()=>call({action:'export'}),restore=exportId=>({action:'restore',version:2,baseVersion:3,exportId,confirm:'HERSTEL BEDRIJF ALFA',reviewed:true});
 const unrelated=()=>JSON.stringify(db.sqlite.prepare("SELECT * FROM app_state WHERE tenant_id='restore_b'").all());
 const protectedRows=()=>JSON.stringify(['cws_companies','cws_memberships','cws_project_members','cws_files','cws_file_chunks','cws_billing_profiles','cws_billing_attempts'].map(table=>({table,rows:db.sqlite.prepare('SELECT * FROM '+table+' ORDER BY rowid').all()})));
 return {db,state,ctx,call,backup,restore,unrelated,protectedRows,read:()=>readActiveState(scopedDatabase(db,'restore_a'),{recover:false})};
}
test('platform recovery requires authenticated platform authority, explicit target and purpose independently of company cookie',async t=>{
 const f=await fixture(t);
 assert.equal((await platform.onRequestGet(f.ctx(undefined,{email:OWNER}))).status,403);
 for(const query of ['purpose='+PURPOSE,'companyId=restore_a','companyId=restore_a&purpose=wrong','companyId=restore_a&companyId=restore_b&purpose='+PURPOSE])assert.equal((await platform.onRequestGet(f.ctx('/api/platform-recovery?'+query))).status,400,query);
 assert.equal((await platform.onRequestGet(f.ctx('/api/platform-recovery?companyId=missing&purpose='+PURPOSE))).status,404);
 const list=await jsonBody(await platform.onRequestGet(f.ctx()));assert.equal(list.companyId,'restore_a');assert.deepEqual(list.items.map(x=>x.version),[3,2]);
 assert.equal(await f.db.prepare('SELECT * FROM cws_memberships WHERE company_id=? AND email=?').bind('restore_a',OP).first(),null);
 const normal=await recovery.onRequestGet(f.ctx('/api/recovery',{email:OWNER,headers:{Cookie:'cws_company=restore_a','X-CWS-Company':'restore_a'}}));assert.equal(normal.status,403);assert.equal((await jsonBody(normal)).code,'MODULE_NOT_AVAILABLE');
 assert.equal((await f.call({action:'export',reason:''})).status,400);assert.equal((await f.call({action:'export',purpose:'rights-recovery'})).status,400);
 assert.equal((await f.call({action:'export',state:{}})).status,400);assert.equal((await f.call({action:'export'},{origin:false,headers:{Origin:'https://wrong.example.test'}})).status,403);
});
test('platform preview, fresh download receipt and audited CAS restore preserve audit, company, paid/trial access, members, files and unrelated company',async t=>{
 const f=await fixture(t),protectedBefore=f.protectedRows(),other=f.unrelated();
 const preview=await jsonBody(await platform.onRequestGet(f.ctx('/api/platform-recovery?companyId=restore_a&purpose='+PURPOSE+'&version=2')));assert.equal(preview.confirmation,'HERSTEL BEDRIJF ALFA');assert.ok(preview.changes.some(c=>c.path==='projects.byId.P.needHours'&&c.oldValue===88&&c.newValue===80));
 const b=await f.backup();assert.equal(b.status,200);assert.equal(b.export.companyId,'restore_a');assert.equal(b.export.state.projects.byId.P.name,'Huidige planning');assert.equal(b.version,3);
 assert.equal((await f.call({...f.restore(b.exportId),reviewed:false})).code,'RECOVERY_CONFIRM_REQUIRED');assert.equal((await f.call({...f.restore(b.exportId),confirm:'HERSTEL'})).code,'RECOVERY_CONFIRM_REQUIRED');
 const saved=await f.call(f.restore(b.exportId));assert.equal(saved.status,200,JSON.stringify(saved));assert.equal(saved.version,4);const current=await f.read();assert.equal(current.state.projects.byId.P.needHours,80);assert.deepEqual(current.state.auditLog,f.state.auditLog);
 assert.equal(f.protectedRows(),protectedBefore);assert.equal(f.unrelated(),other);
 const audit=await f.db.prepare("SELECT actor_email,metadata_json FROM audit_log WHERE tenant_id='restore_a' AND action='company_planning_restored'").first();assert.equal(audit.actor_email,OP);const meta=JSON.parse(audit.metadata_json);assert.equal(meta.authority,'platform-admin');assert.equal(meta.purpose,PURPOSE);assert.equal(meta.companyId,'restore_a');assert.equal(meta.reason,'Herstel na gecontroleerde fout');assert.equal(meta.restoredFrom,2);assert.equal(meta.version,4);
 assert.equal((await f.call(f.restore(b.exportId))).status,409);
});
test('platform recovery rejects absent, expired, wrong actor/company and stale-checksum receipts without writes',async t=>{
 const f=await fixture(t);assert.equal((await f.call(f.restore('missing'))).code,'RECOVERY_EXPORT_REQUIRED');
 for(const sql of ["UPDATE cws_recovery_exports SET actor_email='other@example.test' WHERE id=?","UPDATE cws_recovery_exports SET company_id='restore_b' WHERE id=?","UPDATE cws_recovery_exports SET checksum='wrong' WHERE id=?","UPDATE cws_recovery_exports SET used_at=CURRENT_TIMESTAMP WHERE id=?","UPDATE cws_recovery_exports SET expires_at='2000-01-01T00:00:00Z' WHERE id=?"]){const b=await f.backup();await f.db.prepare(sql).bind(b.exportId).run();assert.equal((await f.call(f.restore(b.exportId))).code,'RECOVERY_EXPORT_REQUIRED',sql);assert.equal((await f.read()).version,3);}
 const b=await f.backup();await writeStateCAS(scopedDatabase(f.db,'restore_a'),{state:f.state,baseVersion:3,email:OWNER});assert.equal((await f.call(f.restore(b.exportId))).code,'STATE_VERSION_CONFLICT');
});
test('platform recovery export and restore metadata failures roll back receipts and planning atomically',async t=>{
 for(const action of ['export','restore'])await t.test(action,async t=>{
  const f=await fixture(t),b=action==='restore'?await f.backup():null,original=f.db._runBound.bind(f.db),before=(await f.db.prepare('SELECT COUNT(*) n FROM cws_recovery_exports').first()).n;
  f.db._runBound=s=>{if(/INSERT INTO audit_log/.test(s.sql))throw Error('INJECTED_RECOVERY_AUDIT_FAILURE');return original(s);};const result=await f.call(action==='export'?{action}:f.restore(b.exportId));assert.equal(result.status,500);f.db._runBound=original;
  assert.equal((await f.read()).version,3);assert.equal((await f.db.prepare('SELECT COUNT(*) n FROM cws_recovery_exports').first()).n,before);if(b)assert.equal((await f.db.prepare('SELECT used_at FROM cws_recovery_exports WHERE id=?').bind(b.exportId).first()).used_at,null);
 });
});
test('platform restore rechecks target metadata and concurrent planning inside the atomic commit',async t=>{
 for(const kind of ['metadata','planning'])await t.test(kind,async t=>{
  const f=await fixture(t),b=await f.backup(),batch=f.db.batch.bind(f.db);let injected=false;
  f.db.batch=async statements=>{if(!injected&&statements.some(s=>/ON CONFLICT\(id\) DO UPDATE SET used_at/.test(s.sql))){injected=true;if(kind==='metadata')await f.db.prepare("UPDATE cws_companies SET name='Nieuw dossier' WHERE id='restore_a'").run();else{const next=structuredClone(f.state);next.projects.byId.P.name='Concurrent behouden';await writeStateCAS(scopedDatabase(f.db,'restore_a'),{state:next,baseVersion:3,email:OWNER});}}return batch(statements);};
  const result=await f.call(f.restore(b.exportId));assert.equal(result.status,409,JSON.stringify(result));assert.equal(result.code,kind==='metadata'?'PLATFORM_RECOVERY_CONTEXT_CHANGED':'STATE_VERSION_CONFLICT');assert.equal((await f.read()).version,kind==='metadata'?3:4);assert.equal((await f.db.prepare('SELECT used_at FROM cws_recovery_exports WHERE id=?').bind(b.exportId).first()).used_at,null);assert.equal(await f.db.prepare("SELECT id FROM audit_log WHERE action='company_planning_restored'").first(),null);
 });
});
test('platform restore retains canonical material booking protection',async t=>{
 const f=await fixture(t),old=structuredClone(f.state);old.planningAssignments=[{id:'A',projectId:'P',date:'2026-12-07',startTime:'08:00',endTime:'09:00',resourceBookings:[{resourceId:'M',quantity:1}]}];await writeStateCAS(scopedDatabase(f.db,'restore_a'),{state:old,baseVersion:3,email:OWNER});
 await f.db.prepare("INSERT INTO cws_material_links(company_id,link_id,material_company_name,created_by) VALUES('restore_a','link','Materiaal',?)").bind(OWNER).run();await f.db.prepare("INSERT INTO cws_material_resource_links(company_id,planning_resource_id,material_type,material_resource_id,status,request_id) VALUES('restore_a','M','machine','canonical','active','request')").run();
 const b=await f.backup(),result=await f.call({...f.restore(b.exportId),baseVersion:4});assert.equal(result.code,'MATERIAL_LINK_CANONICAL_REQUIRED');assert.equal((await f.read()).version,4);
});
test('platform restore retains explicit release and current linked-source checks without fabricated membership',async t=>{
 const f=await fixture(t),past=dayPlanningB0(),row=past.planningAssignments.find(a=>a.id==='N03');row.status='bezig';row.requirements=[{id:'m',type:'material',label:'Gas',quantity:3,unit:'liter',status:'ready',materialReservation:{linkId:'linked',id:'reservation',version:5,planningResourceId:'GAS'}}];
 await writeStateCAS(scopedDatabase(f.db,'restore_a'),{state:past,baseVersion:3,email:OWNER});await writeStateCAS(scopedDatabase(f.db,'restore_a'),{state:f.state,baseVersion:4,email:OWNER});let b=await f.backup();let result=await f.call({...f.restore(b.exportId),version:4,baseVersion:5});assert.equal(result.code,'RELEASE_REQUIRED',JSON.stringify(result));assert.equal((await f.read()).version,5);
 row.releaseStatus='released';await writeStateCAS(scopedDatabase(f.db,'restore_a'),{state:past,baseVersion:5,email:OWNER});await writeStateCAS(scopedDatabase(f.db,'restore_a'),{state:f.state,baseVersion:6,email:OWNER});
 await f.db.prepare("INSERT INTO cws_material_links(company_id,link_id,material_company_name,created_by) VALUES('restore_a','linked','Materiaal',?)").bind(OWNER).run();await f.db.prepare("INSERT INTO cws_material_resource_links(company_id,planning_resource_id,material_type,material_resource_id,status,request_id) VALUES('restore_a','GAS','material','canonical','active','request')").run();
 b=await f.backup();let calls=0,blocked=true;const scope=f.ctx('/api/platform-recovery',{body:{companyId:'restore_a',purpose:PURPOSE,reason:'Linked readiness fixture',...f.restore(b.exportId),version:6,baseVersion:7}});scope.env.CWS_PLANNING_LINK_SECRET=crypto.randomUUID();scope.env.CWS_MATERIAL_SERVICE={fetch:async request=>{calls++;const input=await request.json();assert.equal(input.action,'readiness');return Response.json({ok:true,canonicalSource:'cws-material',id:'reservation',version:5,linkId:'linked',planningCompanyId:'restore_a',planningProjectId:'P-26041',planningResourceId:'GAS',materialResourceId:'canonical',resourceType:'material',sourceTaskId:'T-N03',quantity:3,unit:'liter',startDate:'2026-12-07T12:00:00Z',endDate:'2026-12-07T13:00:00Z',assessedAt:new Date().toISOString(),resourceStatus:'verified',status:'incomplete',executionStatus:blocked?'blocked':'ready',blockers:[]});}};
 const retryRequest=scope.request.clone();let response=await platform.onRequestPost(scope);result=await jsonBody(response);assert.equal(result.code,'RESERVATION_BLOCKED',JSON.stringify(result));assert.equal((await f.read()).version,7);blocked=false;
 response=await platform.onRequestPost({...scope,request:retryRequest});result=await jsonBody(response);assert.equal(response.status,200,JSON.stringify(result));assert.equal(result.version,8);assert.equal(calls,2);assert.ok(await f.db.prepare("SELECT id FROM audit_log WHERE tenant_id='restore_a' AND action='planning_release_checked'").first());assert.equal(await f.db.prepare('SELECT * FROM cws_memberships WHERE company_id=? AND email=?').bind('restore_a',OP).first(),null);
});
