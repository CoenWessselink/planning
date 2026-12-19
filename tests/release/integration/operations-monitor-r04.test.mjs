import assert from 'node:assert/strict';
import test from 'node:test';
import {createMigratedDb} from '../helpers/d1-sqlite.mjs';
import {collectOperationsObservation,runOperationsMonitor,MONITOR_TARGETS} from '../../../functions/api/_operations_monitor.js';
import {onRequestGet} from '../../../functions/api/platform-operations.js';
import {makeContext,makeRequest,jsonBody} from '../helpers/context.mjs';
import {onRequest as demoGateway} from '../../../demo/functions/_middleware.js';
import worker from '../../../workers/mail-relay/index.mjs';
const now=Date.parse('2026-12-18T10:00:00Z');
async function fixture(t){const db=createMigratedDb();t.after(()=>db.close());for(const kind of ['backup','restore'])await db.prepare('INSERT INTO cws_platform_evidence(id,kind,outcome,checked_at,actor_email,report_name,report_sha256,summary_json,reason,request_fingerprint) VALUES(?,?,?,?,?,?,?,?,?,?)').bind(kind,kind,'pass',new Date(now-60000).toISOString(),'operator@example.test',kind+'.json','a'.repeat(64),JSON.stringify({checks:1,failed:0,...(kind==='restore'?{restoreScope:'isolated-full-database',productionWrites:0,externalRequests:0}:{})}),'isolated fixture','b'.repeat(64)).run();return db;}
function probes(seen=[]){return async(url,init)=>{seen.push({url,init});if(url.includes('/api/billing/'))return Response.json({ok:true,mode:'live',checkoutAvailable:true,plans:[{id:'standard-month'}]});if(url.startsWith('https://app.cws-planning.com/'))return Response.redirect('https://www.cws-planning.com/inloggen/',302);
 if(url.includes('/app/'))return demoGateway({request:new Request(url,init),env:{CWS_DEMO_URL:'https://cws-planning-demo.pages.dev',CWS_PUBLIC_URL:'https://www.cws-planning.com',CWS_DEMO_SIGNING_SECRET:'isolated-test-fixture-only'.repeat(2)}});
 return new Response('<!doctype html><title>CWS Planning</title>');};}
test('monitor runs fixed anonymous bounded probes and reports its actual assurance without business writes or mail',async t=>{
 const db=await fixture(t),seen=[],before=await db.prepare('SELECT COUNT(*) AS n FROM app_state').first();
 const result=await runOperationsMonitor(db,{now,fetcher:probes(seen)});assert.equal(result.status,'recorded');assert.equal(result.outcome,'pass');assert.equal(seen.length,4);
 assert.deepEqual(seen.map(x=>x.url),MONITOR_TARGETS.map(x=>x.url));for(const {init}of seen){assert.equal(init.method,'GET');assert.equal(init.redirect,'manual');assert.deepEqual(Object.keys(init.headers),['Accept']);assert.ok(init.signal);}
 assert.equal((await db.prepare('SELECT COUNT(*) AS n FROM app_state').first()).n,before.n);
 const row=await db.prepare("SELECT * FROM cws_platform_evidence WHERE kind='monitor'").first(),summary=JSON.parse(row.summary_json);assert.equal(summary.productionBusinessWrites,0);assert.equal(summary.assurance,'automated-bounded-observation');assert.ok(summary.excluded.includes('recipient-inbox-delivery'));assert.ok(summary.excluded.includes('authenticated-app-behavior'));
 assert.equal((await runOperationsMonitor(db,{now:now+60000,fetcher:()=>{throw Error('must not fetch twice');}})).status,'already-recorded');
 const response=await onRequestGet(makeContext(db,makeRequest('http://127.0.0.1/api/platform-operations',{email:'platform@example.test'}),{CWS_PLATFORM_ADMIN_EMAILS:'platform@example.test'}));const data=await jsonBody(response);assert.equal(response.status,200);assert.equal(data.evidence.latest.monitor.latest.assurance,'automated-bounded-observation');
 await assert.rejects(db.prepare("UPDATE cws_platform_evidence SET outcome='pass' WHERE kind='monitor'").run(),/immutable/);
});
test('broken probes, provider redirects, missing or stale backup evidence remain honest attention items',async t=>{
 const db=createMigratedDb();t.after(()=>db.close());const seen=[];
 const result=await collectOperationsObservation(db,{now,fetcher:async(url,init)=>{seen.push(url);assert.equal(init.redirect,'manual');if(url.includes('/app/'))return new Response(null,{status:302,headers:{Location:'https://attacker.example.test/'}});if(url.includes('/api/'))return Response.json({ok:true,plans:[]});throw Error('network error with private details');}});
 assert.equal(seen.length,4);assert.equal(result.outcome,'fail');assert.equal(result.failed,4);assert.equal(result.unknown,2);assert.doesNotMatch(JSON.stringify(result),/attacker|private details/);assert.ok(result.observations.filter(x=>x.id.endsWith('-evidence')).every(x=>x.status==='unknown'));
 const saved=await runOperationsMonitor(db,{now,fetcher:probes()});assert.equal(saved.outcome,'unknown');assert.equal(JSON.parse((await db.prepare("SELECT summary_json FROM cws_platform_evidence WHERE kind='monitor'").first()).summary_json).unknown,2);
 const second=await runOperationsMonitor(db,{now:now+900000,fetcher:async()=>new Response('no',{status:503})});assert.equal(second.outcome,'fail');assert.equal((await db.prepare("SELECT COUNT(*) AS n FROM cws_platform_evidence WHERE kind='monitor'").first()).n,2);
});
test('only the pinned enabled private cron records automatic evidence and it does not create email work',async t=>{
 const db=await fixture(t),previous=globalThis.fetch;globalThis.fetch=probes();t.after(()=>{globalThis.fetch=previous;});let sent=0;
 const env={DB:db,CWS_APP_URL:'https://planning-cop.pages.dev',EMAIL:{async send(){sent++;throw Error('unexpected mail');}}};
 assert.equal((await worker.scheduled({},env)).monitoring.status,'disabled');assert.equal((await db.prepare("SELECT COUNT(*) AS n FROM cws_platform_evidence WHERE kind='monitor'").first()).n,0);
 const result=await worker.scheduled({},{...env,CWS_MONITOR_ENABLED:'true'});assert.equal(result.monitoring.status,'recorded');assert.equal(sent,0);assert.equal((await db.prepare("SELECT COUNT(*) AS n FROM cws_service_mail").first()).n,0);
});

test('actual D1 binding size metadata is separately recorded with automatic provenance and never substituted with company storage',async t=>{
 const db=await fixture(t),prepare=db.prepare.bind(db);db.prepare=sql=>{const statement=prepare(sql);if(sql==='SELECT 1 AS online'){const all=statement.all.bind(statement);statement.all=async()=>({...await all(),meta:{size_after:287342592}});}return statement;};
 const r=await runOperationsMonitor(db,{now,fetcher:probes()});assert.equal(r.status,'recorded');const row=await db.prepare('SELECT * FROM cws_provider_observations').first();assert.equal(row.actor_email,'system:scheduled-monitor');assert.equal(JSON.parse(row.services_json)[0].metrics.storageBytes,287342592);assert.equal(JSON.parse(row.services_json)[0].cost,null);assert.equal((await db.prepare('SELECT COUNT(*) AS n FROM cws_provider_observations').first()).n,1);
});
test('same-bucket competing captures cannot attach provider metadata to a different winning report',async t=>{
 const db=await fixture(t),prepare=db.prepare.bind(db);let injected=false;
 db.prepare=sql=>{const statement=prepare(sql);if(sql==='SELECT id FROM cws_platform_evidence WHERE id=?'){const bind=statement.bind.bind(statement);statement.bind=(...values)=>{const bound=bind(...values),first=bound.first.bind(bound);bound.first=async()=>{const prior=await first();if(!prior&&!injected){injected=true;await prepare('INSERT INTO cws_platform_evidence(id,kind,outcome,checked_at,actor_email,report_name,report_sha256,summary_json,reason,request_fingerprint) VALUES(?,?,?,?,?,?,?,?,?,?)').bind(values[0],'monitor','pass',new Date(now).toISOString(),'system:scheduled-monitor','scheduled-monitor.json','c'.repeat(64),'{"providerMeasurements":[]}','other winning capture','c'.repeat(64)).run();}return prior;};return bound;};}if(sql==='SELECT 1 AS online'){const all=statement.all.bind(statement);statement.all=async()=>({...await all(),meta:{size_after:287342592}});}return statement;};
 const result=await runOperationsMonitor(db,{now,fetcher:probes()});assert.equal(result.status,'already-recorded');assert.equal((await db.prepare('SELECT COUNT(*) AS n FROM cws_provider_observations').first()).n,0);assert.equal((await db.prepare("SELECT report_sha256 FROM cws_platform_evidence WHERE kind='monitor'").first()).report_sha256,'c'.repeat(64));
});
test('failed named board invitations appear in automatic and operator mail attention',async t=>{
 const db=await fixture(t);await db.prepare("INSERT INTO cws_planboard_versions(company_id,board_id,version,request_id,request_hash,operation,name,locked,document_json,undo_json,redo_json,created_at,created_by) VALUES('internal','board',1,'fixture','fixture','create','Fixture',0,'{}','[]','[]',?,'owner@example.test')").bind(new Date(now).toISOString()).run();
 await db.prepare("INSERT INTO cws_board_invitations(id,company_id,board_id,first_version,email,display_name,role,scope_json,token_hash,expires_at,access_expires_at,status,delivery_status,created_by,created_at,request_id,request_hash) VALUES('invite','internal','board',1,'reader@example.test','Fixture','viewer','{}','fixture',?,?,'pending','failed','owner@example.test',?,'fixture','fixture')").bind(new Date(now+86400000).toISOString(),new Date(now+86400000).toISOString(),new Date(now).toISOString()).run();
 const result=await collectOperationsObservation(db,{now,fetcher:probes()});assert.equal(result.observations.find(x=>x.id==='outgoing-mail-attention').count,1);assert.equal(result.observations.find(x=>x.id==='outgoing-mail-attention').status,'fail');
 const response=await onRequestGet(makeContext(db,makeRequest('http://127.0.0.1/api/platform-operations',{email:'platform@example.test'}),{CWS_PLATFORM_ADMIN_EMAILS:'platform@example.test'}));const data=await jsonBody(response);assert.equal(response.status,200);assert.ok(data.attention.some(x=>x.kind==='mail-board-invitation'));
});

test('monitor does not accept a recent single company exercise as full database recovery evidence',async t=>{
 const db=createMigratedDb();t.after(()=>db.close());
 const insert=(id,scope,days)=>db.prepare("INSERT INTO cws_platform_evidence(id,kind,outcome,checked_at,actor_email,report_name,report_sha256,summary_json,reason,request_fingerprint) VALUES(?,'restore','pass',?,'op@example.test','test.json',?,?,?,?)").bind(id,new Date(now-days*86400000).toISOString(),'a'.repeat(64),JSON.stringify({checks:1,failed:0,restoreScope:scope,productionWrites:0,externalRequests:0}),'fixture','b'.repeat(64)).run();
 const check=async()=> (await collectOperationsObservation(db,{now,fetcher:probes()})).observations.find(c=>c.id==='restore-evidence').status;
 await insert('one','selected-company',1);assert.equal(await check(),'unknown');
 await insert('two','isolated-full-database',91);assert.equal(await check(),'fail');
 await insert('three','isolated-full-database',5);assert.equal(await check(),'pass');
});

test('monitor accepts the anonymous demo gateway and rejects the old Access screen or an HTML shell',async t=>{
 const db=await fixture(t),normal=probes(),target=MONITOR_TARGETS.find(x=>x.id==='demo-entry');
 const status=async replacement=>{
  const result=await collectOperationsObservation(db,{now,fetcher:(url,init)=>url===target.url&&replacement?replacement:normal(url,init)});
  return result.observations.find(row=>row.id===target.id).status;
 };
 assert.equal(await status(),'pass');
 assert.equal(await status(Response.redirect('https://example.cloudflareaccess.com/cdn-cgi/access/login',302)),'fail');
 assert.equal(await status(Response.redirect('https://www.cws-planning.com/demo/aanvragen/?reason=session&extra=1',303)),'fail');
 assert.equal(await status(new Response('<!doctype html><title>CWS Planning</title>')),'fail');
});
