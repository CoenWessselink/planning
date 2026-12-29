import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createMigratedDb} from '../helpers/d1-sqlite.mjs';
import {makeContext,makeRequest,jsonBody} from '../helpers/context.mjs';
import {dayPlanningB0} from '../helpers/dayplanning-fixture.mjs';
import {onRequestGet as identity} from '../../../functions/api/identity.js';
import {onRequestGet as getState,onRequestPut as putState} from '../../../functions/api/state.js';
import {onRequestPut as putUser} from '../../../functions/api/users.js';
import {onRequest as work} from '../../../functions/api/personal-work.js';
import {onRequestPost as photo,onRequestGet as getPhoto} from '../../../functions/api/personal-work-photo.js';
import {onRequestGet as files,onRequestDelete as deleteFile} from '../../../functions/api/files.js';
import {provisionCompany} from '../../../functions/api/_tenancy.js';

const ADMIN='admin@example.test',EMPLOYEE='employee@example.test',OTHER='other@example.test';
const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLbtAAAAABJRU5ErkJggg==','base64');
const ctx=(db,path,{email=ADMIN,body,method='GET',environment={},headers={}}={})=>makeContext(db,makeRequest('http://127.0.0.1'+path,{email,body,method,origin:!Object.hasOwn(headers,'Origin'),headers:{'X-CWS-Company':'internal',...headers}}),environment);
async function call(fn,db,path,options){const response=await fn(ctx(db,path,options));return {httpStatus:response.status,...await jsonBody(response)};}
async function stored(db){const response=await getState(ctx(db,'/api/state?payload=raw-state'));return {state:await response.json(),version:Number(response.headers.get('x-cws-version'))};}
async function change(db,fn){const {state,version}=await stored(db);fn(state);const result=await call(putState,db,'/api/state',{method:'PUT',body:{state,baseVersion:version}});assert.equal(result.httpStatus,200,JSON.stringify(result));return stored(db);}
async function fixture(t){
  const db=createMigratedDb();t.after(()=>db.close());await identity(ctx(db,'/api/identity'));
  for(const email of [EMPLOYEE,OTHER])assert.equal((await call(putUser,db,'/api/users',{method:'PUT',body:{email,role:'viewer',displayName:email,active:true}})).httpStatus,200);
  const data=dayPlanningB0();data.settings.tables.employees.find(e=>e.id==='JAN').email=EMPLOYEE;data.settings.tables.employees.find(e=>e.id==='PIET').email=OTHER;
  const before=await stored(db);assert.equal((await call(putState,db,'/api/state',{method:'PUT',body:{state:data,baseVersion:before.version}})).httpStatus,200);
  return db;
}
const get=(db,id='N03',email=EMPLOYEE)=>call(work,db,'/api/personal-work?assignmentId='+id,{email});
const send=(db,body,email=EMPLOYEE)=>call(work,db,'/api/personal-work',{method:'POST',email,body});
const timer=(opened,action,requestId=crypto.randomUUID())=>({assignmentId:opened.work.id,kind:'timer',action,fingerprint:opened.fingerprint,baseVersion:opened.timer.version,requestId});
function uploadContext(db,{body,bytes=png,name='fault.png',email=EMPLOYEE,environment={},headers={}}){
  const form=new FormData();form.append('data',JSON.stringify(body));form.append('photo',new Blob([bytes],{type:'image/png'}),name);
  return makeContext(db,new Request('http://127.0.0.1/api/personal-work-photo',{method:'POST',headers:{Origin:'http://127.0.0.1','X-CWS-Company':'internal','X-CWS-Local-User-Email':email,...headers},body:form}),environment);
}
async function upload(db,input){const response=await photo(uploadContext(db,input));return {httpStatus:response.status,...await response.json()};}
const count=async(db,table)=>(await db.prepare('SELECT COUNT(*) AS n FROM '+table).first()).n;

test('server timer survives reload, pauses exactly, resumes and records once under repeated commands',async t=>{
  const db=await fixture(t);let now=Date.now();t.mock.method(Date,'now',()=>now);const before=await stored(db);
  const opened=await get(db),start=timer(opened,'start');let result=await send(db,start);assert.equal(result.httpStatus,200,JSON.stringify(result));assert.equal(result.timer.status,'running');
  assert.equal((await send(db,start)).timer.version,1);now+=61000;
  result=await get(db);assert.equal(result.timer.elapsedSeconds,61);const pause=timer(result,'pause');result=await send(db,pause);assert.equal(result.timer.status,'paused');
  now+=3600000;assert.equal((await get(db)).timer.elapsedSeconds,61);assert.equal((await send(db,pause)).timer.version,2);
  result=await send(db,timer(result,'resume'));now+=89000;const stop=timer(result,'stop');result=await send(db,stop);
  assert.equal(result.timer.status,'idle');assert.equal(result.records.length,1);assert.equal(result.records[0].seconds,150);assert.equal(result.records[0].minutes,2.5);
  assert.equal((await send(db,stop)).records.length,1);assert.equal(await count(db,'cws_personal_work_timer_commands'),4);
  const summary=await call(work,db,'/api/personal-work?assignmentId=N03&review=summary');assert.equal(summary.minutes,2.5);
  const after=await stored(db);assert.equal(after.version,before.version);assert.deepEqual(after.state.planningAssignments,before.state.planningAssignments);
});

test('one running timer, multiple tabs, forged clock fields, stale versions and other identities cannot double book time',async t=>{
  const db=await fixture(t),first=await get(db),other=await get(db,'N02');const start=timer(first,'start');
  assert.equal((await send(db,start)).httpStatus,200);
  assert.equal((await send(db,timer(first,'start'))).httpStatus,409,'new request from stale second tab cannot start again');
  assert.equal((await send(db,timer(other,'start'))).code,'PERSONAL_WORK_TIMER_BUSY');
  assert.equal((await send(db,{...timer(await get(db),'pause'),seconds:3600})).httpStatus,400);
  assert.equal((await send(db,start,OTHER)).httpStatus,404);
  const otherWork=await get(db,'N01',OTHER);assert.equal((await send(db,timer(otherWork,'start'),OTHER)).httpStatus,200,'different employee has independent timer');
  assert.equal((await send(db,{...start,action:'stop'})).httpStatus,409,'request id cannot be reused for a different action');
  const noOrigin=await work(ctx(db,'/api/personal-work',{email:EMPLOYEE,method:'POST',body:timer(await get(db),'pause'),headers:{Origin:'https://other.invalid'}}));assert.equal(noOrigin.status,403);
  assert.equal(await count(db,'cws_personal_work_records'),0);
});

test('changed work preserves old timer fingerprint; withdrawn work cannot permanently block newly assigned work',async t=>{
  const db=await fixture(t);let now=Date.now();t.mock.method(Date,'now',()=>now);
  let opened=await get(db);const original=opened.fingerprint;opened=await send(db,timer(opened,'start'));now+=120000;
  await change(db,state=>{state.planningAssignments.find(a=>a.id==='N03').location='New site';});
  opened=await get(db);assert.equal(opened.timer.current,false);opened=await send(db,timer(opened,'pause'));
  assert.equal((await send(db,timer(opened,'resume'))).httpStatus,409);
  const stopped=await send(db,timer(opened,'stop'));assert.equal(stopped.httpStatus,200);assert.equal(stopped.records[0].current,false);assert.equal(stopped.records[0].seconds,120);
  const saved=await db.prepare("SELECT work_fingerprint FROM cws_personal_work_records WHERE kind='hours'").first();assert.equal(saved.work_fingerprint,original);
  const review=await call(work,db,'/api/personal-work?assignmentId=N03&review=summary');assert.equal(review.minutes,0);assert.equal(review.outdated,1);
  opened=await send(db,timer(await get(db),'start'));now+=5000;
  await change(db,state=>{state.planningAssignments.find(a=>a.id==='N03').employeeIds=[];});
  assert.equal((await send(db,timer(opened,'stop'))).httpStatus,404);
  const replacement=await send(db,timer(await get(db,'N02'),'start'));assert.equal(replacement.httpStatus,200,JSON.stringify(replacement));
  assert.equal((await db.prepare("SELECT status FROM cws_personal_work_timers WHERE assignment_id='N03'").first()).status,'paused');
  assert.equal(await count(db,'cws_personal_work_records'),1,'orphan timer is preserved without reassigning or crediting its duration');
});

test('timer transaction rollback and concurrent membership revocation leave no partial timer or records',async t=>{
  const db=await fixture(t),opened=await get(db),body=timer(opened,'start');db.failBatchAt=2;
  assert.equal((await send(db,body)).httpStatus,500);assert.equal(await count(db,'cws_personal_work_timers'),0);assert.equal(await count(db,'cws_personal_work_timer_commands'),0);db.failBatchAt=null;
  const batch=db.batch.bind(db);let revoke=true;db.batch=async statements=>{if(revoke){revoke=false;await db.prepare('UPDATE cws_memberships SET active=0 WHERE company_id=? AND email=?').bind('internal',EMPLOYEE).run();}return batch(statements);};
  assert.equal((await send(db,body)).httpStatus,409);assert.equal(await count(db,'cws_personal_work_timers'),0);assert.equal(await count(db,'cws_personal_work_records'),0);
});

test('parallel retries remain single-use and a timer beyond 24 hours can be paused and explicitly cleared',async t=>{
  const db=await fixture(t);let now=Date.now();t.mock.method(Date,'now',()=>now);
  const command=timer(await get(db),'start'),retries=await Promise.all([send(db,command),send(db,command)]);
  assert.deepEqual(retries.map(r=>r.httpStatus),[200,200]);assert.equal(await count(db,'cws_personal_work_timer_commands'),1);
  now+=25*60*60*1000;
  let opened=await get(db);assert.equal(opened.timer.elapsedSeconds,90000);
  assert.equal((await send(db,timer(opened,'stop'))).code,'PERSONAL_WORK_TIMER_REVIEW');assert.equal(await count(db,'cws_personal_work_records'),0);
  opened=await send(db,timer(opened,'pause'));assert.equal(opened.timer.status,'paused');
  const reset=timer(opened,'reset');opened=await send(db,reset);assert.equal(opened.timer.status,'idle');assert.equal(opened.timer.elapsedSeconds,0);
  assert.equal((await send(db,reset)).httpStatus,200);assert.equal(await count(db,'cws_personal_work_records'),0);
  opened=await send(db,timer(opened,'start'));now+=120000;
  const stops=await Promise.all([send(db,timer(opened,'stop')),send(db,timer(opened,'stop'))]);
  assert.deepEqual(stops.map(r=>r.httpStatus).sort(),[200,409]);assert.equal(await count(db,'cws_personal_work_records'),1);
  assert.equal((await get(db)).records[0].seconds,120);
});

test('a company or identity switch refuses stale timer and photo requests without changing either context',async t=>{
  const db=await fixture(t),opened=await get(db),start=timer(opened,'start');
  await provisionCompany(db,{id:'work-other',name:'Other work',ownerEmail:EMPLOYEE,status:'active'});
  const staleCompany={Cookie:'cws_company=work-other'},staleIdentity={'X-CWS-Identity':'previous@example.test'};
  for(const headers of [staleCompany,staleIdentity]){
    const response=await work(ctx(db,'/api/personal-work',{email:EMPLOYEE,method:'POST',body:start,headers}));
    assert.equal(response.status,409);assert.match((await response.json()).code,/^(COMPANY|IDENTITY)_CONTEXT_CHANGED$/);
    const uploaded=await upload(db,{body:{assignmentId:'N03',fingerprint:opened.fingerprint,requestId:crypto.randomUUID(),note:'Storing'},headers});
    assert.equal(uploaded.httpStatus,409);assert.match(uploaded.code,/^(COMPANY|IDENTITY)_CONTEXT_CHANGED$/);
  }
  assert.equal(await count(db,'cws_personal_work_timers'),0);assert.equal(await count(db,'cws_personal_work_records'),0);assert.equal(await count(db,'cws_files'),0);
  assert.equal((await call(work,db,'/api/personal-work',{email:EMPLOYEE,method:'POST',body:start,headers:{Cookie:'cws_company=internal'}})).httpStatus,200,'the original explicitly selected authenticated context remains usable');
});

test('fault photo is stored atomically with issue, retries once, and downloads byte-identically only in its assigned context',async t=>{
  const db=await fixture(t),opened=await get(db),body={assignmentId:'N03',fingerprint:opened.fingerprint,requestId:crypto.randomUUID(),note:'Scheur bij aansluiting'};
  const saved=await upload(db,{body});assert.equal(saved.httpStatus,201,JSON.stringify(saved));assert.equal(saved.records.length,1);assert.equal(saved.records[0].kind,'issue');
  const attachment=saved.records[0].photo;assert.equal(attachment.sha256,createHash('sha256').update(png).digest('hex'));
  assert.equal((await upload(db,{body})).httpStatus,200);assert.equal(await count(db,'cws_files'),1);assert.equal(await count(db,'cws_personal_work_records'),1);
  assert.equal((await upload(db,{body:{...body,note:'Different'}})).httpStatus,409);
  const response=await getPhoto(ctx(db,attachment.downloadUrl+'&preview=1',{email:EMPLOYEE}));assert.equal(response.status,200);assert.equal(response.headers.get('Content-Type'),'image/png');assert.match(response.headers.get('Content-Disposition'),/^inline/);assert.deepEqual(Buffer.from(await response.arrayBuffer()),png);
  assert.equal((await getPhoto(ctx(db,attachment.downloadUrl,{email:OTHER}))).status,404);
  assert.equal((await files(ctx(db,'/api/files?id='+attachment.id,{email:EMPLOYEE}))).status,404,'a normal document URL cannot bypass work assignment authorization');
  assert.equal((await call(deleteFile,db,'/api/files?id='+attachment.id,{method:'DELETE'})).code,'PERSONAL_WORK_PHOTO_IMMUTABLE');
  await change(db,state=>{state.planningAssignments.find(a=>a.id==='N03').employeeIds=[];});
  assert.equal((await getPhoto(ctx(db,attachment.downloadUrl,{email:EMPLOYEE}))).status,404);
  assert.equal((await upload(db,{body})).httpStatus,404);
});

test('fault photos reject unsafe type, stale work, quota exhaustion and a concurrent assignment change without orphaned files or issues',async t=>{
  const db=await fixture(t),opened=await get(db),body={assignmentId:'N03',fingerprint:opened.fingerprint,requestId:crypto.randomUUID(),note:'Storing'};
  assert.equal((await upload(db,{body,name:'image.svg',bytes:Buffer.from('<svg></svg>')})).httpStatus,415);
  assert.equal((await upload(db,{body,bytes:Buffer.from('not a png')})).httpStatus,415);
  assert.equal((await upload(db,{body:{...body,fingerprint:'stale'}})).httpStatus,409);
  await db.prepare('UPDATE cws_companies SET file_quota_bytes=1 WHERE id=?').bind('internal').run();
  assert.equal((await upload(db,{body})).code,'FILE_QUOTA_REACHED');assert.equal(await count(db,'cws_files'),0);assert.equal(await count(db,'cws_personal_work_records'),0);
  await db.prepare('UPDATE cws_companies SET file_quota_bytes=1048576 WHERE id=?').bind('internal').run();
  const batch=db.batch.bind(db);let update=true;db.batch=async statements=>{if(update){update=false;await change(db,state=>{state.planningAssignments.find(a=>a.id==='N03').location='Concurrent site';});}return batch(statements);};
  assert.equal((await upload(db,{body})).httpStatus,409);assert.equal(await count(db,'cws_files'),0);assert.equal(await count(db,'cws_file_chunks'),0);assert.equal(await count(db,'cws_personal_work_records'),0);
});

test('private R2 photos retain original bytes and cleanup uncommitted uploads',async t=>{
  const db=await fixture(t),opened=await get(db),body={assignmentId:'N03',fingerprint:opened.fingerprint,requestId:crypto.randomUUID(),note:'R2 storing'},objects=new Map(),storage={
    async put(key,value){objects.set(key,new Uint8Array(value));},async delete(key){objects.delete(key);},async get(key){const bytes=objects.get(key);return bytes?{size:bytes.length,arrayBuffer:async()=>bytes.buffer}:null;}
  };
  const saved=await upload(db,{body,environment:{FILES:storage}});assert.equal(saved.httpStatus,201);assert.equal(objects.size,1);
  const response=await getPhoto(ctx(db,saved.records[0].photo.downloadUrl,{email:EMPLOYEE,environment:{FILES:storage}}));assert.deepEqual(Buffer.from(await response.arrayBuffer()),png);
  db.failBatchAt=1;assert.equal((await upload(db,{body:{...body,requestId:crypto.randomUUID()},environment:{FILES:storage}})).httpStatus,500);assert.equal(objects.size,1);assert.equal(await count(db,'cws_files'),1);
});


test('R15 private work-order photos are scoped, idempotent and do not become incidents or release jobs',async t=>{
  const db=await fixture(t),opened=await get(db),before=await stored(db);
  const body={assignmentId:'N03',kind:'workorder',fingerprint:opened.fingerprint,requestId:crypto.randomUUID(),note:'[65%] Gevelvak B gemonteerd'};
  for(const kind of ['timer','scan','receipt','hours',null,['workorder']]){
    assert.equal((await upload(db,{body:{...body,kind}})).httpStatus,400);
  }
  assert.equal((await upload(db,{body:{...body,employee_email:OTHER}})).httpStatus,400);
  assert.equal((await upload(db,{body:{...body,fingerprint:'changed'}})).httpStatus,409);
  assert.equal(await count(db,'cws_files'),0);
  const saved=await upload(db,{body});
  assert.equal(saved.httpStatus,201,JSON.stringify(saved));
  assert.equal(saved.records[0].kind,'workorder');
  assert.equal(saved.records[0].note,body.note);
  assert.equal((await upload(db,{body})).httpStatus,200);
  assert.equal((await upload(db,{body:{...body,kind:'issue'}})).httpStatus,409);
  assert.equal(await count(db,'cws_files'),1);
  assert.equal(await count(db,'cws_personal_work_records'),1);
  const summary=await call(work,db,'/api/personal-work?assignmentId=N03&review=summary');
  assert.equal(summary.issues,0);assert(!JSON.stringify(summary).includes(body.note));
  const file=saved.records[0].photo;
  assert.equal((await getPhoto(ctx(db,file.downloadUrl,{email:OTHER}))).status,404);
  assert.equal((await files(ctx(db,'/api/files?id='+file.id,{email:EMPLOYEE}))).status,404);
  const response=await getPhoto(ctx(db,file.downloadUrl,{email:EMPLOYEE}));
  assert.deepEqual(Buffer.from(await response.arrayBuffer()),png);
  assert.deepEqual(await stored(db),before);
  await change(db,state=>{state.planningAssignments.find(a=>a.id==='N03').employeeIds=[];});
  assert.equal((await getPhoto(ctx(db,file.downloadUrl,{email:EMPLOYEE}))).status,404);
  assert.equal((await upload(db,{body})).httpStatus,404);
});
// Field work R15
