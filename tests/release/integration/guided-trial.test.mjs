import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createStarterDemo} from '../../../functions/api/_starter_demo.js';
import {TRIAL_SECTORS,trialSector} from '../../../functions/api/_trial_sectors.js';
import {onRequestPost} from '../../../functions/api/companies.js';
import {createMigratedDb} from '../helpers/d1-sqlite.mjs';
import {makeContext,makeRequest} from '../helpers/context.mjs';
import {DEFAULT_STATE_JSON} from '../../../functions/api/_shared.js';
import {loginDestination} from '../../../functions/api/auth-methods.js';
import {safeAppPath} from '../../../functions/api/_navigation.js';

const source=JSON.parse(await readFile(new URL('../../../website/practice-examples.json',import.meta.url),'utf8'));
test('all 24 selected industries keep their authored tasks, hours and references in each language',()=>{
 assert.deepEqual(Object.keys(TRIAL_SECTORS),source.map(x=>x.id));
 for(const example of source)for(const locale of ['nl','en','de']){
  const {state,metadata}=createStarterDemo({sector:example.id,locale,now:new Date('2027-01-03T23:30:00Z')});
  assert.equal(metadata.sector,example.id);assert.equal(metadata.anchor,'2027-01-04');
  const p=state.projects.byId['CWS-DEMO-P1'],tasks=state.ganttV2.byProject[p.id].rows.filter(r=>r.type==='task'&&!r.milestone);
  assert.deepEqual(tasks.map(t=>t.name),example.tasks.map(t=>t.name[locale]));
  assert.deepEqual(tasks.map(t=>t.hours),example.tasks.map(t=>t.hours));
  assert.equal(p.needHours,example.tasks.reduce((n,t)=>n+t.hours,0));
  assert.equal(state.projects.deptHours.reduce((n,d)=>n+d.hours,0),p.needHours);
  for(const d of Object.values(state.departments.byId)){
   assert.ok(d.name);assert.match(d.color,/^#[a-f0-9]{6}$/i);
   assert.equal(p.deptHours[d.id],tasks.filter(t=>t.department===d.id).reduce((n,t)=>n+t.hours,0));
  }
  for(const t of tasks){assert.ok(state.departments.byId[t.department]);assert.ok(state.resources.byId[t.resourceId]);assert.ok(t.hours<=t.duration*8);}
  assert.equal(new Set(Object.values(state.departments.byId).map(d=>d.name)).size,state.departments.order.length);
  assert.equal((state.planningAssignments||[]).length,0);assert.ok(Object.values(state.resources.byId).every(r=>!r.email));
 }
 for(const value of ['__proto__','constructor','undefined','unknown',{},null])assert.equal(trialSector(value),null);
});

test('trial, ordinary signup and empty/import starts keep sector on replay without reseeding',async t=>{
 const db=createMigratedDb();t.after(()=>db.close());t.mock.method(globalThis,'fetch',()=>{throw Error('No external network in trial test');});
 const send=async body=>{const response=await onRequestPost(makeContext(db,makeRequest('http://127.0.0.1/api/companies',{method:'POST',email:'trial-start@example.test',body}),{CWS_SIGNUP_ENABLED:'true',CWS_PLATFORM_ADMIN_EMAILS:'trial-start@example.test'}));return {status:response.status,...await response.json()};};
 for(const [startTrial,starterDemo]of [[true,true],[true,false],[false,true],[false,false]]){
  const body={action:'create',requestId:crypto.randomUUID(),name:'Industry '+startTrial+starterDemo,startTrial,starterDemo,starterSector:'afbouw',language:'de'};
  const first=await send(body);assert.equal(first.status,201,JSON.stringify(first));const id=first.company.id;
  assert.equal(first.company.trialStart?.sector,startTrial?'afbouw':undefined);
  if(starterDemo)assert.equal(first.company.starterDemo.sector,'afbouw');
  const read=()=>db.sqlite.prepare("SELECT state_json FROM app_state WHERE tenant_id=? AND state_key='main'").get(id).state_json;
  const initial=read();if(!starterDemo)assert.equal(initial,DEFAULT_STATE_JSON);
  assert.equal((await send(body)).company.id,id);assert.equal(read(),initial);
  assert.equal((await send({...body,starterSector:'staalbouwer'})).status,409);assert.equal(read(),initial);
 }
 const count=db.sqlite.prepare('SELECT count(*) AS n FROM cws_companies').get().n;
 for(const value of ['__proto__','constructor','undefined',{},['afbouw']]){
  const bad=await send({action:'create',requestId:crypto.randomUUID(),name:'Invalid',startTrial:true,starterSector:value});assert.equal(bad.status,400);assert.equal(bad.code,'STARTER_SECTOR_INVALID');
 }
 assert.equal(db.sqlite.prepare('SELECT count(*) AS n FROM cws_companies').get().n,count);
 assert.equal(db.sqlite.prepare('SELECT count(*) AS n FROM cws_billing_orders').get().n,0);
});

test('the signed-in destination preserves trial, industry and language through navigation validation',()=>{
 const route='/beheer/?trial=1&lang=de&guided=1&sector=afbouw';
 assert.equal(safeAppPath(route),route);
 assert.equal(loginDestination(new Request('https://www.cws-planning.com/api/auth-methods?'+new URLSearchParams({next:route,lang:'de'})),{CWS_APP_URL:'https://planning-cop.pages.dev'}),'https://planning-cop.pages.dev'+route);
 assert.equal(safeAppPath('//example.invalid/'+route),'/beheer/');
});
