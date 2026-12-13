import test from 'node:test';
import assert from 'node:assert/strict';
import {DEFAULT_STATE_JSON} from '../../../functions/api/_shared.js';
import {onRequestGet as identity} from '../../../functions/api/identity.js';
import {onRequestGet as getState,onRequestPut as putState} from '../../../functions/api/state.js';
import {onRequestPut as putUser} from '../../../functions/api/users.js';
import {onRequestGet as getShare,onRequestPost as postShare} from '../../../functions/api/planning-share.js';
import {provisionCompany} from '../../../functions/api/_tenancy.js';
import {createMigratedDb} from '../helpers/d1-sqlite.mjs';
import {makeContext,makeRequest,jsonBody} from '../helpers/context.mjs';
import mailWorker from '../../../workers/mail-relay/index.mjs';

const ADMIN='admin@example.test',RECIPIENT='recipient@example.test',DATE='2026-12-07';
const env={CWS_APP_URL:'https://planning.example.test'};
function context(db,path,{email=ADMIN,body,method='GET',environment={},headers={}}={}){
  return makeContext(db,makeRequest('http://127.0.0.1'+path,{email,body,method,origin:!Object.hasOwn(headers,'Origin'),headers:{'X-CWS-Company':'internal',...headers}}),{...env,...environment});
}
async function call(fn,db,path,options){const response=await fn(context(db,path,options));return {httpStatus:response.status,...await jsonBody(response)};}
const create=(db,body={},options={})=>call(postShare,db,'/api/planning-share',{...options,method:'POST',body:{action:'create',assignmentId:'A1',email:RECIPIENT,requireConfirmation:true,...body}});
const token=result=>new URL(result.shareUrl).searchParams.get('token');
const read=(db,value,email=RECIPIENT)=>call(getShare,db,'/api/planning-share?token='+encodeURIComponent(value),{email});
const respond=(db,value,body={},options={})=>call(postShare,db,'/api/planning-share',{email:RECIPIENT,...options,method:'POST',body:{action:'respond',token:value,response:'accepted',...body}});
async function stored(db){const response=await getState(context(db,'/api/state?payload=raw-state'));return {state:await response.json(),version:Number(response.headers.get('x-cws-version'))};}
async function change(db,fn){const {state,version}=await stored(db);fn(state);const result=await call(putState,db,'/api/state',{method:'PUT',body:{state,baseVersion:version}});assert.equal(result.httpStatus,200,JSON.stringify(result));return stored(db);}
async function fixture(t){
  const db=createMigratedDb();t.after(()=>db.close());await identity(context(db,'/api/identity'));
  const state=JSON.parse(DEFAULT_STATE_JSON);
  state.settings.tables.departments=[{id:'PR',name:'Productie',active:true},{id:'ENG',name:'Engineering',active:true}];
  state.resources={order:['JAN','EVA','LB1','LB2'],byId:{JAN:{id:'JAN',name:'Jan',type:'employee',dept:'PR',daily:8},EVA:{id:'EVA',name:'Eva',type:'employee',dept:'ENG',daily:8},LB1:{id:'LB1',name:'Lasbank 1',type:'machine',planningMode:'unique',dept:'PR',quantity:1,unit:'stuks',costRate:999999},LB2:{id:'LB2',name:'Lasbank 2',type:'machine',planningMode:'unique',dept:'PR',quantity:1,unit:'stuks'}}};
  state.settings.tables.employees=[state.resources.byId.JAN,state.resources.byId.EVA];
  state.projects={order:['P1','P2'],byId:{P1:{id:'P1',nr:'SHARE-01',name:'Hal Noord',client:'SECRET_CLIENT',status:'Ingepland'},P2:{id:'P2',nr:'SECRET_OTHER_PROJECT',name:'Niet gedeeld',status:'Ingepland',price:999999}},deptHours:[]};
  state.planningAssignments=[{id:'A1',projectId:'P1',title:'Lassen liggers',departmentId:'PR',date:DATE,startTime:'09:00',endTime:'11:00',hours:2,requiredPeople:1,employeeIds:['JAN'],resourceBookings:[{resourceId:'LB1',quantity:1}],requirements:[{id:'R1',type:'material',label:'Partij B1',status:'ready',quantity:20,unit:'stuks'}],releaseStatus:'concept',location:'Werkplaats',source:'manual',hoursSource:'manual-assignment'},
    {id:'A2',projectId:'P2',title:'SECRET_OTHER_ASSIGNMENT',departmentId:'ENG',date:DATE,startTime:'09:00',endTime:'11:00',hours:2,requiredPeople:1,employeeIds:['EVA'],source:'manual',hoursSource:'manual-assignment'}];
  const before=await stored(db),seed=await call(putState,db,'/api/state',{method:'PUT',body:{state,baseVersion:before.version}});assert.equal(seed.httpStatus,200,JSON.stringify(seed));
  return db;
}
async function account(db,email,role,departmentIds=[]){const result=await call(putUser,db,'/api/users',{method:'PUT',body:{email,displayName:role,role,departmentIds,active:true}});assert.equal(result.httpStatus,200,JSON.stringify(result));}

test('work-package share requires the exact authenticated recipient and exposes only its projection without membership',async t=>{
  const db=await fixture(t),created=await create(db);assert.equal(created.httpStatus,201);assert.equal(created.deliveryStatus,'not_requested');assert.equal(created.emailSent,false);
  const value=token(created),row=await db.prepare('SELECT * FROM cws_planning_shares WHERE id=?').bind(created.share.id).first();
  assert.notEqual(row.token_hash,value);assert.equal(row.token_hash.length,64);assert.ok(!JSON.stringify(created.share).includes(row.token_hash));
  const opened=await read(db,value);assert.equal(opened.httpStatus,200);assert.equal(opened.work.title,'Lassen liggers');assert.deepEqual(opened.work.people,[{id:'JAN',name:'Jan'}]);assert.equal(opened.work.resources[0].name,'Lasbank 1');
  for(const secret of ['SECRET_OTHER_PROJECT','SECRET_OTHER_ASSIGNMENT','SECRET_CLIENT','costRate','999999','roles','settings'])assert.ok(!JSON.stringify(opened).includes(secret),secret);
  assert.equal((await read(db,value,'somebody@example.test')).httpStatus,404);
  assert.equal((await read(db,value,ADMIN)).httpStatus,404);
  assert.equal((await read(db,value,'RECIPIENT@EXAMPLE.TEST')).httpStatus,200);
  assert.equal((await db.prepare('SELECT COUNT(*) AS n FROM cws_memberships WHERE lower(email)=?').bind(RECIPIENT).first()).n,0);
  assert.equal((await db.prepare('SELECT COUNT(*) AS n FROM cws_project_members WHERE lower(email)=?').bind(RECIPIENT).first()).n,0);
  assert.equal((await call(getState,db,'/api/state?payload=raw-state',{email:RECIPIENT})).httpStatus,403);
});

test('shared work uses the current employee master and exposes an authored resource kind without private fields',async t=>{
  const db=await fixture(t),created=await create(db),value=token(created);
  await change(db,state=>{
    state.settings.tables.employees.find(row=>row.id==='JAN').name='Jan de Vries';
    Object.assign(state.resources.byId.LB1,{type:'equipment',customType:'Opspanmal',customProperties:{privateCost:'SECRET_COST'}});
  });
  const opened=await read(db,value);assert.equal(opened.httpStatus,200);
  assert.deepEqual(opened.work.people,[{id:'JAN',name:'Jan de Vries'}]);
  assert.equal(opened.work.resources[0].customType,'Opspanmal');
  assert.equal(opened.work.resources[0].type,'equipment');
  assert.ok(!JSON.stringify(opened).includes('SECRET_COST'));
  assert.equal(opened.share.stale,true);
});

test('confirmation binds the reviewed fingerprint; a changed schedule invalidates it and can be explicitly reconfirmed',async t=>{
  const db=await fixture(t),created=await create(db),value=token(created),opened=await read(db,value);
  const missing=await respond(db,value);assert.equal(missing.httpStatus,409);assert.equal(missing.code,'PLANNING_SHARE_RECONFIRM_REQUIRED');
  const first=await respond(db,value,{expectedFingerprint:opened.currentFingerprint,comment:'Akkoord'});assert.equal(first.httpStatus,200);assert.equal(first.share.confirmationValid,true);assert.equal(first.share.comment,'Akkoord');
  await change(db,state=>{state.planningAssignments[0].date='2026-12-08';});
  const updated=await read(db,value);assert.equal(updated.httpStatus,200);assert.equal(updated.share.status,'stale');assert.equal(updated.share.confirmationValid,false);assert.equal(updated.work.date,'2026-12-08');
  assert.equal((await respond(db,value,{expectedFingerprint:opened.currentFingerprint})).httpStatus,409);
  const second=await respond(db,value,{expectedFingerprint:updated.currentFingerprint});assert.equal(second.httpStatus,200);assert.equal(second.share.confirmationValid,true);assert.equal(second.share.status,'accepted');assert.ok(second.share.version>first.share.version);
  assert.equal((await db.prepare('SELECT COUNT(*) AS n FROM cws_memberships WHERE email=?').bind(RECIPIENT).first()).n,0);
});

test('people, means, quantities and requirement changes need renewed confirmation, unrelated project changes do not',async t=>{
  const db=await fixture(t),created=await create(db),value=token(created);
  let opened=await read(db,value);await respond(db,value,{expectedFingerprint:opened.currentFingerprint});
  await change(db,state=>{state.projects.byId.P2.name='Other edited title';});
  opened=await read(db,value);assert.equal(opened.share.confirmationValid,true);
  for(const mutate of [s=>s.planningAssignments[0].employeeIds=[],s=>s.planningAssignments[0].resourceBookings=[{resourceId:'LB2',quantity:1}],s=>s.planningAssignments[0].requirements[0].quantity=21,s=>s.planningAssignments[0].requirements[0].status='pending']){
    const previous=opened.currentFingerprint;await change(db,mutate);opened=await read(db,value);assert.equal(opened.share.stale,true);assert.notEqual(opened.currentFingerprint,previous);
    const accepted=await respond(db,value,{expectedFingerprint:opened.currentFingerprint});assert.equal(accepted.httpStatus,200);assert.equal(accepted.share.confirmationValid,true);
  }
});

test('declining is recorded, expiry and revocation stop access, a replacement token cancels the previous link',async t=>{
  const db=await fixture(t),first=await create(db),value=token(first),opened=await read(db,value);
  const result=await respond(db,value,{expectedFingerprint:opened.currentFingerprint,response:'declined',comment:'Niet beschikbaar'});assert.equal(result.httpStatus,200);assert.equal(result.share.status,'declined');assert.equal(result.share.confirmationValid,false);
  const replacement=await create(db);assert.equal(replacement.httpStatus,201);assert.equal((await read(db,value)).httpStatus,410);
  const revoke=await call(postShare,db,'/api/planning-share',{method:'POST',body:{action:'revoke',id:replacement.share.id}});assert.equal(revoke.httpStatus,200);assert.equal((await read(db,token(replacement))).httpStatus,410);
  const third=await create(db);await db.prepare("UPDATE cws_planning_shares SET expires_at='2000-01-01T00:00:00.000Z' WHERE id=?").bind(third.share.id).run();assert.equal((await read(db,token(third))).httpStatus,410);
  assert.equal((await create(db,{expiresAt:'2000-01-01'})).httpStatus,400);
});

test('admin and planner can share; department planner is limited to its department; viewer cannot create or list',async t=>{
  const db=await fixture(t);await account(db,'planner@example.test','planner');await account(db,'department@example.test','afdelingsplanner',['PR']);await account(db,'viewer@example.test','viewer');
  for(const email of [ADMIN,'planner@example.test','department@example.test'])assert.equal((await create(db,{email:'receiver-'+email},{email})).httpStatus,201,email);
  assert.equal((await create(db,{assignmentId:'A2'},{email:'department@example.test'})).httpStatus,403);
  assert.equal((await create(db,{}, {email:'viewer@example.test'})).httpStatus,403);
  assert.equal((await call(getShare,db,'/api/planning-share?assignmentId=A1',{email:'viewer@example.test'})).httpStatus,403);
  assert.equal((await call(getShare,db,'/api/planning-share?assignmentId=A2',{email:'department@example.test'})).httpStatus,403);
  const listing=await call(getShare,db,'/api/planning-share?assignmentId=A1');assert.equal(listing.httpStatus,200);assert.equal(listing.shares.length,3);assert.ok(listing.shares.every(s=>s.assignmentId==='A1'));
});

test('recipient sees no work after issuer revocation, recipient deactivation, company pause or assignment removal',async t=>{
  const db=await fixture(t);await account(db,'planner@example.test','planner');
  const share=await create(db,{}, {email:'planner@example.test'}),value=token(share);assert.equal(share.httpStatus,201);
  await db.prepare("UPDATE cws_memberships SET active=0 WHERE company_id='internal' AND email='planner@example.test'").run();assert.equal((await read(db,value)).httpStatus,403);
  const active=await create(db);await account(db,RECIPIENT,'viewer');await db.prepare('UPDATE app_users SET active=0 WHERE email=?').bind(RECIPIENT).run();assert.equal((await read(db,token(active))).httpStatus,403);
  await db.prepare('UPDATE app_users SET active=1 WHERE email=?').bind(RECIPIENT).run();await db.prepare("UPDATE cws_companies SET status='paused' WHERE id='internal'").run();assert.equal((await read(db,token(active))).httpStatus,403);
  await db.prepare("UPDATE cws_companies SET status='active' WHERE id='internal'").run();
  const before=await stored(db);before.state.planningAssignments=[];const removed=await call(putState,db,'/api/state',{method:'PUT',headers:{'X-CWS-Destructive-Intent':'import','X-CWS-Destructive-Confirm':String(before.version)},body:{state:before.state,baseVersion:before.version}});assert.equal(removed.httpStatus,200);
  assert.equal((await read(db,token(active))).httpStatus,404);
});

test('information-only sharing cannot be turned into confirmation and unsafe input is rejected',async t=>{
  const db=await fixture(t),created=await create(db,{requireConfirmation:false}),value=token(created),opened=await read(db,value);
  assert.equal(created.share.status,'shared');assert.equal((await respond(db,value,{expectedFingerprint:opened.currentFingerprint})).code,'PLANNING_CONFIRMATION_NOT_REQUESTED');
  for(const body of [{email:'bad\nemail@example.test'},{email:'<recipient@example.test>'},{sendEmail:'true'},{requireConfirmation:'yes'},{assignmentId:'missing'}])assert.ok((await create(db,body)).httpStatus>=400);
  const origin=await create(db,{}, {environment:{CWS_APP_URL:'javascript:alert(1)'}});assert.ok(origin.httpStatus>=400);
  const cross=await call(postShare,db,'/api/planning-share',{method:'POST',body:{action:'create',assignmentId:'A1',email:RECIPIENT},headers:{Origin:'https://evil.example.test'}});assert.equal(cross.httpStatus,403);
});

for(const delivery of ['not_requested','not_configured','sent','failed'])test('mail delivery reports actual provider outcome: '+delivery,async t=>{
  const db=await fixture(t),previous=globalThis.fetch,calls=[];t.after(()=>{globalThis.fetch=previous;});
  globalThis.fetch=async(url,options)=>{calls.push({url,options,body:JSON.parse(options.body)});return delivery==='sent'?Response.json({id:'share-message-1'}):Response.json({error:'fixture rejection'},{status:422});};
  const configured={CWS_MAIL_FROM:'CWS <info@example.test>',RESEND_API_KEY:'fixture-mail-token'};
  const created=await create(db,{sendEmail:delivery!=='not_requested'},{environment:delivery==='not_configured'?{}:configured});
  assert.equal(created.httpStatus,201);assert.equal(created.deliveryStatus,delivery);assert.equal(created.emailSent,delivery==='sent');assert.equal(calls.length,['sent','failed'].includes(delivery)?1:0);
  if(calls.length){assert.equal(calls[0].options.redirect,'manual');assert.deepEqual(calls[0].body.to,[RECIPIENT]);assert.ok(calls[0].body.text.includes(created.shareUrl));assert.match(calls[0].body.text,/only this work package/);assert.ok(!calls[0].body.text.includes('Het hele project'));assert.ok(!calls[0].body.text.includes('SECRET'));}
  const row=await db.prepare('SELECT delivery_status,provider_message_id FROM cws_planning_shares WHERE id=?').bind(created.share.id).first();assert.equal(row.delivery_status,delivery);assert.equal(row.provider_message_id,delivery==='sent'?'share-message-1':null);
});

for(const scenario of [
  {name:'explicit send accepted',sendEmail:true,delivery:'sent',configured:true,calls:1},
  {name:'transport timeout after possible acceptance',sendEmail:true,delivery:'sending',configured:true,calls:1,timeout:true},
  {name:'native email binding unconfigured',sendEmail:true,delivery:'not_configured',configured:true,calls:1,missingEmail:true},
  {name:'private service binding absent',sendEmail:true,delivery:'not_configured',configured:false,calls:0,missingService:true},
  {name:'copy link without sending',sendEmail:false,delivery:'not_requested',configured:true,calls:0},
])test('planning-share native delivery persists its claim and actual outcome: '+scenario.name,async t=>{
  const db=await fixture(t),previous=globalThis.fetch,requests=[],messages=[];let publicCalls=0,claim;
  t.after(()=>{globalThis.fetch=previous;});
  globalThis.fetch=async()=>{publicCalls++;throw new Error('Public provider must not be used.');};
  const environment={CWS_MAIL_PROVIDER:'cloudflare-worker',CWS_MAIL_FROM:'Legacy <legacy@example.test>',RESEND_API_KEY:'unused-fixture-token'};
  if(!scenario.missingService)environment.CWS_MAILER={async fetch(request){
    claim=await db.prepare('SELECT delivery_status,provider_message_id FROM cws_planning_shares ORDER BY created_at DESC LIMIT 1').first();
    requests.push({url:request.url,redirect:request.redirect,authorization:request.headers.has('Authorization'),body:await request.clone().json()});
    if(scenario.timeout)throw new Error('private timeout after possible acceptance');
    return mailWorker.fetch(request,scenario.missingEmail?{}:{EMAIL:{async send(message){messages.push(message);return {messageId:'native-planning-share-fixture'};}}});
  }};
  const before=await call(getShare,db,'/api/planning-share?assignmentId=A1',{environment});
  assert.equal(before.emailConfigured,scenario.configured);
  const created=await create(db,{sendEmail:scenario.sendEmail},{environment});
  assert.equal(created.httpStatus,201,JSON.stringify(created));assert.equal(created.deliveryStatus,scenario.delivery);
  assert.equal(created.share.deliveryStatus,scenario.delivery);assert.equal(created.emailSent,scenario.delivery==='sent');assert.equal(created.emailConfigured,scenario.configured);
  assert.equal(requests.length,scenario.calls);assert.equal(publicCalls,0);
  if(requests.length){
    assert.equal(claim.delivery_status,'sending');assert.equal(claim.provider_message_id,null);
    const request=requests[0];assert.equal(request.url,'https://cws-planning-mail.internal/send');assert.equal(request.authorization,false);assert.equal(request.redirect,'manual');
    assert.deepEqual(Object.keys(request.body).sort(),['recipient','subject','text']);assert.equal(request.body.recipient,RECIPIENT);
    assert.match(request.body.subject,/^Work package Hal Noord \/ Lassen liggers/);assert.ok(request.body.text.includes(created.shareUrl));
    assert.match(request.body.text,/only this work package/);assert.doesNotMatch(request.body.text,/SECRET|costRate|999999|Het hele project/);
  }
  if(scenario.delivery==='sent'){
    assert.equal(messages.length,1);assert.equal(messages[0].to,RECIPIENT);assert.deepEqual(messages[0].from,{email:'noreply@cws-planning.com',name:'CWS Planning'});
  }else assert.equal(messages.length,0);
  const row=await db.prepare('SELECT delivery_status,provider_message_id FROM cws_planning_shares WHERE id=?').bind(created.share.id).first();
  assert.equal(row.delivery_status,scenario.delivery);assert.equal(row.provider_message_id,scenario.delivery==='sent'?'native-planning-share-fixture':null);
  for(let i=0;i<2;i++){
    const listing=await call(getShare,db,'/api/planning-share?assignmentId=A1',{environment});assert.equal(listing.shares[0].deliveryStatus,scenario.delivery);
    assert.equal((await read(db,token(created))).httpStatus,200);
  }
  assert.equal(requests.length,scenario.calls,'reading a share never retries email');assert.equal(publicCalls,0);
  assert.equal((await db.prepare('SELECT COUNT(*) AS n FROM cws_memberships WHERE email=?').bind(RECIPIENT).first()).n,0);
});

test('interrupted planning-share delivery bookkeeping retains an uncertain durable status and usable copy link',async t=>{
  const db=await fixture(t),originalRun=db._runBound.bind(db),previous=globalThis.fetch;let sent=0,interrupted=false,publicCalls=0;
  t.after(()=>{globalThis.fetch=previous;});
  globalThis.fetch=async()=>{publicCalls++;throw new Error('Public provider must not be used.');};
  db._runBound=statement=>{
    if(!interrupted&&statement.sql.includes('UPDATE cws_planning_shares SET delivery_status=')){interrupted=true;throw new Error('fixture write interrupted after send');}
    return originalRun(statement);
  };
  const environment={CWS_MAIL_PROVIDER:'cloudflare-worker',CWS_MAILER:{fetch:request=>mailWorker.fetch(request,{EMAIL:{async send(){sent++;return {messageId:'accepted-before-interruption'};}}})}};
  const created=await create(db,{sendEmail:true},{environment});assert.equal(created.httpStatus,201);assert.equal(interrupted,true);
  assert.equal(created.deliveryStatus,'sending');assert.equal(created.emailSent,false);assert.equal(sent,1);assert.equal(publicCalls,0);
  assert.equal((await db.prepare('SELECT delivery_status FROM cws_planning_shares WHERE id=?').bind(created.share.id).first()).delivery_status,'sending');
  const listing=await call(getShare,db,'/api/planning-share?assignmentId=A1',{environment});assert.equal(listing.shares[0].deliveryStatus,'sending');
  assert.equal((await read(db,token(created))).httpStatus,200);assert.equal(sent,1);
});

test('a concurrent planning edit between checking and confirming aborts the transaction',async t=>{
  const db=await fixture(t),created=await create(db),value=token(created),opened=await read(db,value),original=db.batch.bind(db);let injected=false;
  db.batch=async statements=>{if(!injected&&statements.some(statement=>statement.sql.includes('INSERT INTO cws_planning_share_checks'))){injected=true;await change(db,state=>{state.planningAssignments[0].startTime='10:00';state.planningAssignments[0].endTime='12:00';});}return original(statements);};
  const response=await respond(db,value,{expectedFingerprint:opened.currentFingerprint});assert.equal(response.httpStatus,409);assert.equal(response.code,'PLANNING_SHARE_CHANGED');
  const row=await db.prepare('SELECT status,responded_at FROM cws_planning_shares WHERE id=?').bind(created.share.id).first();assert.equal(row.status,'pending');assert.equal(row.responded_at,null);
  assert.equal((await db.prepare('SELECT COUNT(*) AS n FROM cws_planning_share_checks').first()).n,0);
});

test('company isolation and exact identity survive an unrelated active company membership',async t=>{
  const db=await fixture(t);await provisionCompany(db,{id:'second-company',name:'Other company',ownerEmail:RECIPIENT,status:'active'});
  const created=await create(db),value=token(created),before=await stored(db);
  const ownCompanyHeader=await call(getShare,db,'/api/planning-share?token='+value,{email:RECIPIENT,headers:{'X-CWS-Company':'second-company'}});assert.equal(ownCompanyHeader.httpStatus,200);assert.equal(ownCompanyHeader.hasCompanyAccess,false);assert.equal(ownCompanyHeader.grantsCompanyAccess,false);
  const guessed=await call(getShare,db,'/api/planning-share?assignmentId=A1',{email:RECIPIENT,headers:{'X-CWS-Company':'second-company'}});assert.equal(guessed.httpStatus,404);
  const revoke=await call(postShare,db,'/api/planning-share',{email:RECIPIENT,method:'POST',headers:{'X-CWS-Company':'second-company'},body:{action:'revoke',id:created.share.id}});assert.equal(revoke.httpStatus,404);
  const spoof=await call(getShare,db,'/api/planning-share?token='+value,{email:'attacker@example.test',headers:{'X-CWS-Identity':RECIPIENT}});assert.equal(spoof.httpStatus,409);
  assert.equal((await stored(db)).version,before.version);
});

test('concurrent issuer revocation cannot leave a created share or revoke the previous token',async t=>{
  const db=await fixture(t);await account(db,'planner@example.test','planner');const previous=await create(db,{}, {email:'planner@example.test'}),original=db.batch.bind(db);let injected=false;
  db.batch=async statements=>{if(!injected&&statements.some(statement=>statement.sql.includes('INSERT INTO cws_planning_share_checks'))){injected=true;await db.prepare("UPDATE cws_memberships SET active=0 WHERE company_id='internal' AND email='planner@example.test'").run();}return original(statements);};
  const response=await create(db,{}, {email:'planner@example.test'});assert.equal(response.httpStatus,409);
  assert.equal((await db.prepare('SELECT COUNT(*) AS n FROM cws_planning_shares').first()).n,1);
  assert.equal((await db.prepare('SELECT status FROM cws_planning_shares WHERE id=?').bind(previous.share.id).first()).status,'pending');
});

test('missing additive migration is reported explicitly without changing membership or planning',async t=>{
  const db=await fixture(t),before=await stored(db);await db.exec('DROP TABLE cws_planning_shares');
  const errorLog=console.error;console.error=()=>{};t.after(()=>{console.error=errorLog;});
  const response=await create(db);assert.equal(response.httpStatus,503);assert.equal(response.code,'PLANNING_SHARE_MIGRATION_REQUIRED');
  assert.equal((await stored(db)).version,before.version);
  assert.equal((await db.prepare('SELECT COUNT(*) AS n FROM cws_memberships WHERE email=?').bind(RECIPIENT).first()).n,0);
});

test('personal work orders bind hours, receipts and issues to the current assignment and employee',async t=>{
  const {onRequest:work}=await import('../../../functions/api/personal-work.js');
  const db=await fixture(t);
  await account(db,RECIPIENT,'viewer');
  await change(db,s=>{s.settings.tables.employees[0].email=RECIPIENT;});
  const get=(id,email=RECIPIENT)=>call(work,db,'/api/personal-work?assignmentId='+id,{email});
  const send=body=>call(work,db,'/api/personal-work',{method:'POST',email:RECIPIENT,body});
  const opened=await get('A1');assert.equal(opened.httpStatus,200,JSON.stringify(opened));
  assert.equal(opened.work.resources[0].id,'LB1');
  assert.equal((await get('A2')).httpStatus,404);
  assert.equal((await get('A1',ADMIN)).httpStatus,404);
  const event={assignmentId:'A1',kind:'hours',minutes:90,requestId:crypto.randomUUID(),fingerprint:opened.fingerprint};
  assert.equal((await send(event)).records[0].minutes,90);
  assert.equal((await send(event)).records.length,1);
  assert.equal((await send({...event,minutes:120})).httpStatus,409);
  assert.equal((await send({...event,requestId:crypto.randomUUID(),minutes:0})).httpStatus,400);
  for(const [kind,note] of [['workorder','Hal A klaar'],['issue','Gereedschap defect'],['scan','LB1'],['receipt','']]){
    assert.equal((await send({...event,kind,note,requestId:crypto.randomUUID()})).httpStatus,200);
  }
  assert.equal((await send({...event,kind:'scan',note:'LB2',requestId:crypto.randomUUID()})).httpStatus,400);
  const review=(email=ADMIN)=>call(work,db,'/api/personal-work?assignmentId=A1&review=summary',{email});
  assert.equal((await review(RECIPIENT)).httpStatus,404);
  const summary=await review();
  assert.equal(summary.httpStatus,200);
  assert.deepEqual([summary.minutes,summary.issues,summary.scans,summary.outdated],[90,1,1,0]);
  assert.doesNotMatch(JSON.stringify(summary),/recipient@|Gereedschap defect|LB1/);
  await change(db,s=>{s.planningAssignments[0].location='Hal B';});
  assert.equal((await get('A1')).records.find(r=>r.kind==='receipt').current,false);
  const changed=await review();
  assert.equal(changed.minutes,0);assert.equal(changed.outdated,1);
  assert.equal((await send({...event,requestId:crypto.randomUUID()})).httpStatus,409);
  await change(db,s=>{s.planningAssignments[0].employeeIds=[];});
  assert.equal((await get('A1')).httpStatus,404);
  assert.equal((await send(event)).httpStatus,404);
});
