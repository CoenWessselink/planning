import assert from 'node:assert/strict';
import test from 'node:test';
import {createMigratedDb} from '../helpers/d1-sqlite.mjs';
import {makeContext,makeRequest} from '../helpers/context.mjs';
import {provisionCompany} from '../../../functions/api/_tenancy.js';
import * as boards from '../../../functions/api/planboards.js';
import * as participants from '../../../functions/api/board-participants.js';
const COMPANY='board-participants',OWNER='owner@cws.test',EXTERNAL='outside@cws.test',PLANNER='planner@cws.test';
function context(db,path,{email=OWNER,company=COMPANY,method='GET',body}={}){return makeContext(db,makeRequest('http://127.0.0.1'+path,{email,method,body,headers:company?{Cookie:'cws_company='+company,'X-CWS-Company':company}:{}}));}
async function result(response,status=200){const body=await response.json();assert.equal(response.status,status,JSON.stringify(body));return body;}
async function fixture(t){const db=createMigratedDb();t.after(()=>db.close());await provisionCompany(db,{id:COMPANY,name:'Board company',ownerEmail:OWNER,status:'active'});
 const doc={view:'list',columns:[{id:'public',name:'Public column'},{id:'private',name:'SECRET-COLUMN',hidden:true}],rows:[{id:'row',cells:{public:{text:'Live public value',comment:'SECRET-COMMENT',href:'https://example.test/SECRET'},private:'SECRET-VALUE'}},{id:'hidden-row',hidden:true,cells:{public:'SECRET-ROW'}}]};
 for(const id of ['one','two'])assert.equal((await boards.onRequestPost(context(db,'/api/planboards',{method:'POST',body:{action:'create',boardId:id,version:0,requestId:'create-'+id,name:id,document:doc}}))).status,200);
 const write=(body,email=OWNER,company=COMPANY)=>participants.onRequestPost(context(db,'/api/board-participants',{method:'POST',body,email,company})),read=(query,email=OWNER,company=COMPANY)=>participants.onRequestGet(context(db,'/api/board-participants?'+query,{email,company}));return {db,doc,write,read};}
const invite=(extra={})=>({action:'invite',requestId:'invite-one',boardId:'one',email:EXTERNAL,displayName:'Guest',role:'viewer',columns:['public'],accessExpiresAt:new Date(Date.now()+30*86400000).toISOString(),language:'de',...extra});
async function invited(f,extra={}){const body=invite(extra),r=await result(await f.write(body),201);return {...r,body,token:new URL(r.inviteUrl).searchParams.get('token')};}

test('A15 an explicit named viewer accepts only one board selection without any company or project membership upgrade',async t=>{
 const f=await fixture(t),r=await invited(f);assert.equal(r.invitation.deliveryStatus,'not_requested');assert.equal(new URL(r.inviteUrl).searchParams.get('lang'),'de');const before=await result(await f.read('token='+r.token,EXTERNAL,''));assert.equal(before.invitation.status,'pending');assert.equal(before.board,undefined);
 assert.equal((await f.read('token='+r.token,'wrong@cws.test','')).status,404);await result(await f.write({action:'accept',token:r.token},EXTERNAL,''));const live=await result(await f.read('token='+r.token,EXTERNAL,''));assert.equal(live.board.boardId,'one');assert.equal(live.board.readOnly,true);assert.match(JSON.stringify(live.board),/Live public value/);assert.doesNotMatch(JSON.stringify(live.board),/SECRET/);
 assert.equal((await f.db.prepare('SELECT count(*) n FROM cws_memberships WHERE email=?').bind(EXTERNAL).first()).n,0);assert.equal((await f.db.prepare('SELECT count(*) n FROM cws_project_members WHERE email=?').bind(EXTERNAL).first()).n,0);
 const changed=structuredClone(f.doc);changed.columns.push({id:'later',name:'SECRET-NEW-COLUMN'});changed.rows[0].cells.public='Changed current value';changed.rows[0].cells.later='SECRET-LATER';await result(await boards.onRequestPost(context(f.db,'/api/planboards',{method:'POST',body:{action:'save',boardId:'one',version:1,requestId:'save-current',name:'Renamed board',document:changed}})));
 const newer=await result(await f.read('token='+r.token,EXTERNAL,''));assert.equal(newer.board.name,'Renamed board');assert.match(JSON.stringify(newer.board),/Changed current value/);assert.doesNotMatch(JSON.stringify(newer.board),/SECRET/);
 const duplicate=await f.write(invite({requestId:'duplicate',accessExpiresAt:r.body.accessExpiresAt}));assert.equal(duplicate.status,409);assert.equal((await duplicate.json()).code,'BOARD_ALREADY_PARTICIPANT');
 await result(await f.write({action:'remove',boardId:'one',email:EXTERNAL}));assert.equal((await f.read('token='+r.token,EXTERNAL,'')).status,404);
});
test('A15 planner and admin board roles require current matching company rights and never upgrade them',async t=>{
 const f=await fixture(t);assert.equal((await f.write(invite({role:'planner'}))).status,403);assert.equal((await f.write(invite({role:'admin'}))).status,403);
 await f.db.prepare("INSERT INTO cws_memberships(company_id,email,role,active) VALUES(?,?,'planner',1)").bind(COMPANY,PLANNER).run();
 const r=await invited(f,{email:PLANNER,role:'planner'});await result(await f.write({action:'accept',token:r.token},PLANNER,''));assert.equal((await f.db.prepare('SELECT role FROM cws_memberships WHERE company_id=? AND email=?').bind(COMPANY,PLANNER).first()).role,'planner');
 assert.equal((await f.write({action:'set',boardId:'one',email:PLANNER,role:'admin',accessExpiresAt:r.body.accessExpiresAt})).status,403);
 await result(await f.write({action:'set',boardId:'one',email:PLANNER,role:'viewer',accessExpiresAt:r.body.accessExpiresAt}));const updated=await result(await f.read('token='+r.token,PLANNER,''));assert.equal(updated.participant.role,'viewer');
 await result(await f.write({action:'remove',boardId:'one',email:PLANNER}));assert.equal((await f.read('token='+r.token,PLANNER,'')).status,404);
 assert.equal((await boards.onRequestGet(context(f.db,'/api/planboards?id=one',{email:PLANNER}))).status,200,'inherited company access is not removed by board grant removal');
 const listing=await result(await f.read('boardId=one'));assert.equal(listing.inherited.find(m=>m.email===PLANNER).role,'planner');assert.equal(listing.inherited.find(m=>m.email===PLANNER).source,'company');
});
test('A15 pending expiry, explicit resend/revoke, copy-only default and accepted access expiry have distinct outcomes',async t=>{
 const f=await fixture(t),r=await invited(f,{sendEmail:true});assert.equal(r.invitation.deliveryStatus,'not_configured');const resent=await result(await f.write({action:'resend',boardId:'one',id:r.invitation.id,requestId:'resend-one',sendEmail:false}),201),token=new URL(resent.inviteUrl).searchParams.get('token');assert.equal((await f.read('token='+r.token,EXTERNAL,'')).status,404);assert.equal((await f.read('token='+token,EXTERNAL,'')).status,200);
 await result(await f.write({action:'accept',token},EXTERNAL,''));await f.db.prepare("UPDATE cws_board_invitations SET expires_at='2000-01-01' WHERE id=?").bind(resent.invitation.id).run();assert.equal((await f.read('token='+token,EXTERNAL,'')).status,200,'accepted access uses participant expiry, not old invitation-link expiry');
 await f.db.prepare("UPDATE cws_board_participants SET expires_at='2000-01-01' WHERE company_id=?").bind(COMPANY).run();assert.equal((await f.read('token='+token,EXTERNAL,'')).status,404);
 const next=await invited(f,{requestId:'renew-invite'});await result(await f.write({action:'revoke',boardId:'one',id:next.invitation.id}));assert.equal((await f.read('token='+next.token,EXTERNAL,'')).status,404);
 const expiry=await invited(f,{requestId:'expired-invite'});await f.db.prepare("UPDATE cws_board_invitations SET expires_at='2000-01-01' WHERE id=?").bind(expiry.invitation.id).run();assert.equal((await f.read('token='+expiry.token,EXTERNAL,'')).status,404);assert.equal((await result(await f.read('boardId=one'))).invitations.find(x=>x.id===expiry.invitation.id).status,'expired');
});
test('A15 tenant isolation, inherited-member deletion and token secrecy remain enforced',async t=>{
 const f=await fixture(t);await f.db.prepare("INSERT INTO cws_memberships(company_id,email,role,active) VALUES(?,?,'viewer',1)").bind(COMPANY,EXTERNAL).run();const r=await invited(f);await result(await f.write({action:'accept',token:r.token},EXTERNAL,''));
 const rows=await f.db.prepare('SELECT * FROM cws_board_invitations').all();assert.doesNotMatch(JSON.stringify(rows),new RegExp(r.token));const audit=await f.db.prepare("SELECT metadata_json FROM audit_log WHERE action LIKE 'board_%'").all();assert.doesNotMatch(JSON.stringify(audit),new RegExp(r.token));
 await provisionCompany(f.db,{id:'other',name:'Other company',ownerEmail:OWNER,status:'active'});assert.equal((await f.write({action:'remove',boardId:'one',email:EXTERNAL},OWNER,'other')).status,404);
 await f.db.prepare('DELETE FROM cws_memberships WHERE company_id=? AND email=?').bind(COMPANY,EXTERNAL).run();assert.equal((await f.read('token='+r.token,EXTERNAL,'')).status,404);
});
test('A15 acceptance rechecks the recipient role in its transaction and rolls back an audit failure',async t=>{
 const f=await fixture(t);await f.db.prepare("INSERT INTO cws_memberships(company_id,email,role,active) VALUES(?,?,'planner',1)").bind(COMPANY,PLANNER).run();const r=await invited(f,{email:PLANNER,role:'planner'}),batch=f.db.batch.bind(f.db);let changed=false;
 f.db.batch=async statements=>{if(!changed&&statements.some(statement=>statement.sql.includes("SET status='accepted'"))){changed=true;await f.db.prepare("UPDATE cws_memberships SET role='viewer' WHERE company_id=? AND email=?").bind(COMPANY,PLANNER).run();}return batch(statements);};assert.equal((await f.write({action:'accept',token:r.token},PLANNER,'')).status,409);assert.equal((await f.db.prepare('SELECT count(*) n FROM cws_board_participants').first()).n,0);
 f.db.batch=batch;await f.db.prepare("UPDATE cws_memberships SET role='planner' WHERE company_id=? AND email=?").bind(COMPANY,PLANNER).run();f.db.failBatchAt=2;assert.equal((await f.write({action:'accept',token:r.token},PLANNER,'')).status,500);assert.equal((await f.db.prepare('SELECT count(*) n FROM cws_board_participants').first()).n,0);assert.equal((await f.db.prepare('SELECT status FROM cws_board_invitations WHERE id=?').bind(r.invitation.id).first()).status,'pending');
});

test('Capaciteit in the explicit four-module package permits board invitations and Gantt-only never does',async t=>{
 const f=await fixture(t);await f.db.prepare('UPDATE cws_companies SET module_ids_json=? WHERE id=?').bind(JSON.stringify(['projecten','gantt','capaciteit','instellingen']),COMPANY).run();const r=await invited(f);await result(await f.write({action:'accept',token:r.token},EXTERNAL,''));assert.equal((await f.read('token='+r.token,EXTERNAL,'')).status,200);
 await f.db.prepare("UPDATE cws_companies SET module_ids_json='[\"gantt\"]' WHERE id=?").bind(COMPANY).run();assert.equal((await f.read('boardId=one')).status,403);assert.equal((await f.read('token='+r.token,EXTERNAL,'')).status,404);assert.equal((await f.write(invite({boardId:'two',requestId:'gantt-only',email:'another@cws.test'}))).status,403);
});
test('A15 an explicit company member opens its intended board through a pinned company selection; external viewers cannot select the company',async t=>{
 const f=await fixture(t);await f.db.prepare("INSERT INTO cws_memberships(company_id,email,role,active) VALUES(?,?,'viewer',1)").bind(COMPANY,EXTERNAL).run();const r=await invited(f);await result(await f.write({action:'accept',token:r.token},EXTERNAL,''));const response=await f.write({action:'open-company',token:r.token},EXTERNAL,'');const data=await result(response);assert.match(response.headers.get('Set-Cookie'),/cws_company=board-participants/);const url=new URL(data.openUrl,'https://app.example.test');assert.equal(url.searchParams.get('boardId'),'one');assert.equal(url.searchParams.get('expectedCompany'),COMPANY);assert.equal(url.searchParams.get('lang'),'de');
 const stranger=await invited(f,{boardId:'two',email:'stranger@cws.test',requestId:'stranger'});await result(await f.write({action:'accept',token:stranger.token},'stranger@cws.test',''));assert.equal((await f.write({action:'open-company',token:stranger.token},'stranger@cws.test','')).status,404);
});

test('A15 resend replacement and audit are atomic and retrying the same request never sends or creates twice',async t=>{
 const f=await fixture(t),first=await invited(f),body={action:'resend',boardId:'one',id:first.invitation.id,requestId:'retry-resend',sendEmail:false};
 f.db.failBatchAt=2;assert.equal((await f.write(body)).status,500);assert.equal((await f.db.prepare('SELECT status FROM cws_board_invitations WHERE id=?').bind(first.invitation.id).first()).status,'pending');assert.equal((await f.db.prepare('SELECT count(*) n FROM cws_board_invitations').first()).n,1);
 f.db.failBatchAt=null;const created=await result(await f.write(body),201),replayed=await result(await f.write(body));assert.equal(replayed.replayed,true);assert.equal(replayed.invitation.id,created.invitation.id);assert.equal((await f.db.prepare('SELECT count(*) n FROM cws_board_invitations').first()).n,2);assert.equal(created.invitation.deliveryStatus,'not_requested');
});

test('H10 H23 active participants use accepted names, current company prerequisites and the correct board',async t=>{
  const f=await fixture(t);
  await f.db.prepare("INSERT INTO cws_memberships(company_id,email,role,active) VALUES(?,?,'admin',1)").bind(COMPANY,PLANNER).run();
  const a=await invited(f,{email:PLANNER,role:'admin',displayName:'Jan'});
  await result(await f.write({action:'accept',token:a.token},PLANNER,''));
  const b=await invited(f,{displayName:'Piet',requestId:'another-invite'});
  await result(await f.write({action:'accept',token:b.token},EXTERNAL,''));
  const asManager=await result(await f.read('boardId=one&q=JAN',PLANNER));
  assert.deepEqual(asManager.participants.map(p=>[p.displayName,p.email,p.companyRole]),[['Jan',PLANNER,'admin']]);
  assert.deepEqual(asManager.invitations.map(i=>[i.displayName,i.createdBy,i.boardName]),[['Jan',OWNER,'one']]);
  assert.deepEqual((await result(await f.read('boardId=two&q=jan'))).participants,[]);
  const outsider=await result(await f.read('token='+b.token,EXTERNAL,''));
  assert.equal(outsider.participant.companyRole,undefined);
  assert.doesNotMatch(JSON.stringify(outsider),/Jan|planner@cws/);
  await f.db.prepare("UPDATE cws_memberships SET role='planner' WHERE company_id=? AND email=?").bind(COMPANY,PLANNER).run();
  const after=(await result(await f.read('boardId=one&q=planner'))).participants[0];
  assert.equal(after.companyRole,'planner');
  assert.equal(after.role,'admin');
  assert.equal((await f.read('boardId=one',PLANNER)).status,403);
  assert.equal((await f.write(invite({requestId:'denied-invite'}),PLANNER)).status,403);
  assert.equal((await f.write({action:'set',boardId:'one',email:PLANNER,role:'admin',accessExpiresAt:a.body.accessExpiresAt})).status,403);
  assert.equal((await f.read('token='+a.token,PLANNER,'')).status,404);
});
