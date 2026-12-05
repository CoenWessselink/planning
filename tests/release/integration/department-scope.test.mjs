import test from 'node:test';
import assert from 'node:assert/strict';
import {DEFAULT_STATE_JSON} from '../../../functions/api/_shared.js';
import {onRequestGet as getIdentity} from '../../../functions/api/identity.js';
import {onRequestGet as getState,onRequestPut as putState} from '../../../functions/api/state.js';
import {onRequestPut as putUser,onRequestGet as getUsers} from '../../../functions/api/users.js';
import {onRequestPost as resetState} from '../../../functions/api/state-reset.js';
import {createMigratedDb} from '../helpers/d1-sqlite.mjs';
import {makeContext,makeRequest,jsonBody} from '../helpers/context.mjs';

const EMAIL='department@example.test';
const copy=value=>JSON.parse(JSON.stringify(value));
function fixture(){const s=JSON.parse(DEFAULT_STATE_JSON);s.settings.tables.departments=[{id:'D1',name:'Steel',active:true},{id:'D2',name:'Site',active:true}];s.departments={order:['D1','D2'],byId:{D1:{id:'D1',name:'Steel'},D2:{id:'D2',name:'Site'}}};s.projects={order:['P1','P2'],byId:{P1:{id:'P1',nr:'101'},P2:{id:'P2',nr:'102'}},deptHours:[]};s.resources={order:['R1','R2'],byId:{R1:{id:'R1',dept:'D1',daily:8},R2:{id:'R2',dept:'D2',daily:8}}};s.planningAssignments=[{id:'A1',projectId:'P1',departmentId:'D1',date:'2026-12-01',hours:2,startTime:'08:00',endTime:'10:00',employeeIds:['R1'],hoursSource:'manual-assignment'},{id:'A2',projectId:'P2',departmentId:'D2',date:'2026-12-01',hours:2,startTime:'08:00',endTime:'10:00',employeeIds:['R2'],hoursSource:'manual-assignment'}];s.capacity={availabilityOverrides:{D1:{'2026-12-01':{hours:8,note:'',updatedAt:'2026-12-01T00:00:00Z'}},D2:{'2026-12-01':{hours:8,note:'',updatedAt:'2026-12-01T00:00:00Z'}}}};s.allocations.byWeek={'2026-W49':[{id:'AL1',projectId:'P1',resId:'R1',hours:2},{id:'AL2',projectId:'P2',resId:'R2',hours:2}]};s.gantt.sourcesByDay={'2026-12-01':{D1:[{projectId:'P1',taskId:'T1',hours:4}],D2:[{projectId:'P2',taskId:'T2',hours:4}]}};return s;}
async function setup(t){const db=createMigratedDb();t.after(()=>db.close());await getIdentity(makeContext(db,makeRequest('http://127.0.0.1/api/identity')));const state=fixture();assert.equal((await putState(makeContext(db,makeRequest('http://127.0.0.1/api/state',{method:'PUT',body:{state,baseVersion:1}})))).status,200);const provision=await putUser(makeContext(db,makeRequest('http://127.0.0.1/api/users',{method:'PUT',body:{email:EMAIL,displayName:'Department planner',role:'afdelingsplanner',departmentIds:['D1']}})));assert.equal(provision.status,200,await provision.clone().text());return {db,state:await read(db),version:2};}
const save=(db,state,version=2)=>putState(makeContext(db,makeRequest('http://127.0.0.1/api/state',{email:EMAIL,method:'PUT',body:{state,baseVersion:version}})));
async function read(db){return jsonBody(await getState(makeContext(db,makeRequest('http://127.0.0.1/api/state?payload=raw-state'))));}

test('department role gets database-backed scope and can move only its own assignments',async t=>{
  const {db,state}=await setup(t);
  const identity=await jsonBody(await getIdentity(makeContext(db,makeRequest('http://127.0.0.1/api/identity',{email:EMAIL}))));assert.deepEqual(identity.departmentIds,['D1']);
  const response=await getState(makeContext(db,makeRequest('http://127.0.0.1/api/state?payload=raw-state',{email:EMAIL})));assert.equal(response.headers.get('x-cws-user-departments'),'["D1"]');
  const next=copy(state);next.planningAssignments[0].date='2026-12-02';next.user={role:'admin',dept:'D2'};next.ui={role:'Admin'};
  assert.equal((await save(db,next)).status,200);
  const stored=await read(db);assert.equal(stored.planningAssignments[0].date,'2026-12-02');assert.deepEqual(stored.user,state.user);assert.deepEqual(stored.ui,state.ui);
});
test('out-of-scope movement, resource spoof, project edits, roles and settings are rejected atomically',async t=>{
  const {db,state}=await setup(t);
  const attacks=[s=>s.planningAssignments[1].date='2026-12-02',s=>s.planningAssignments[0].employeeIds=['R2'],s=>s.planningAssignments[0].departmentId='D2',s=>s.resources.byId.R2.dept='D1',s=>s.projects.byId.P1.nr='999',s=>s.roles.viewer.permissions=['*'],s=>s.settings.tables.departments[1].id='D1',s=>delete s.planningAssignments[1],s=>s.capacity.availabilityOverrides.D2['2026-12-01']=100,s=>s.allocations.byWeek['2026-W49'][1].hours=100,s=>s.gantt.sourcesByDay['2026-12-01'].D2[0].hours=100,s=>s.transport.trips.push({id:'fake',projectId:'P1'})];
  for(const attack of attacks){const next=copy(state);attack(next);const response=await save(db,next);assert.equal(response.status,403,await response.clone().text());}
  const stored=await read(db);assert.deepEqual(stored,state);
});
test('own department capacity override and allocation are allowed, never other departments',async t=>{
  const {db,state}=await setup(t);const next=copy(state);next.capacity.availabilityOverrides.D1['2026-12-01'].hours=6;next.allocations.byWeek['2026-W49'][0].hours=3;assert.equal((await save(db,next)).status,200);const stored=await read(db);assert.equal(stored.capacity.availabilityOverrides.D1['2026-12-01'].hours,6);assert.equal(stored.capacity.availabilityOverrides.D2['2026-12-01'].hours,8);
});
test('Gantt override must match a real scoped source, preserve source hours and consume it once',async t=>{
  const {db,state}=await setup(t);
  const override={id:'OV1',projectId:'P1',departmentId:'D1',date:'2026-12-03',hours:4,employeeIds:['R1'],sourceAssignmentId:'gantt_2026-12-01_D1_P1_T1',sourceDate:'2026-12-01',sourceDepartmentId:'D1',sourceTaskId:'T1',sourceProjectId:'P1',sourceHours:4,hoursSource:'gantt-override'};
  for(const changed of [{sourceDepartmentId:'D2'}, {sourceHours:99}, {sourceAssignmentId:'gantt_fake'}, {projectId:'P2'}]){const next=copy(state);next.planningAssignments.push({...override,...changed});assert.equal((await save(db,next)).status,403);}
  const duplicate=copy(state);duplicate.planningAssignments.push(override,{...override,id:'OV2'});assert.equal((await save(db,duplicate)).status,403);
  const good=copy(state);good.planningAssignments.push(override);assert.equal((await save(db,good)).status,200);
  const badMove=copy(good);badMove.planningAssignments.at(-1).sourceDepartmentId='D2';assert.equal((await save(db,badMove,3)).status,403);
});
test('department planner cannot grant scopes, reset state or operate after scope revocation',async t=>{
  const {db,state}=await setup(t);
  const denied=await putUser(makeContext(db,makeRequest('http://127.0.0.1/api/users',{email:EMAIL,method:'PUT',body:{email:EMAIL,role:'admin'}})));assert.equal(denied.status,403);
  assert.equal((await resetState(makeContext(db,makeRequest('http://127.0.0.1/api/state-reset',{email:EMAIL,method:'POST',body:{confirm:'RESET',baseVersion:2}})))).status,403);
  await db.prepare('DELETE FROM app_user_departments WHERE user_email=?').bind(EMAIL).run();
  const next=copy(state);next.planningAssignments[0].date='2026-12-02';assert.equal((await save(db,next)).status,403);
});
test('admin must grant existing departments and account list returns scope metadata',async t=>{
  const {db}=await setup(t);
  const invalid=await putUser(makeContext(db,makeRequest('http://127.0.0.1/api/users',{method:'PUT',body:{email:'other@example.test',role:'afdelingsplanner',departmentIds:['not-real']}})));assert.equal(invalid.status,400);
  const missing=await putUser(makeContext(db,makeRequest('http://127.0.0.1/api/users',{method:'PUT',body:{email:'other@example.test',role:'afdelingsplanner'}})));assert.equal(missing.status,400);
  const users=await jsonBody(await getUsers(makeContext(db,makeRequest('http://127.0.0.1/api/users'))));assert.deepEqual(users.users.find(u=>u.email===EMAIL).departmentIds,['D1']);
});

test('a stale scoped request returns CAS conflict before interpreting newer protected fields',async t=>{
  const {db,state}=await setup(t);const newer=copy(state);newer.projects.byId.P1.name='Changed by admin';
  assert.equal((await putState(makeContext(db,makeRequest('http://127.0.0.1/api/state',{method:'PUT',body:{state:newer,baseVersion:2}})))).status,200);
  const next=copy(state);next.planningAssignments[0].date='2026-12-03';
  const stale=await save(db,next,2);assert.equal(stale.status,409);assert.equal((await jsonBody(stale)).code,'STATE_VERSION_CONFLICT');
  assert.deepEqual((await read(db)).projects,newer.projects);
});

test('department planner can book a fractional part of an authorized Gantt day and retain the other part', async t => {
  const { db, state } = await setup(t);
  const M = globalThis.CWS_DayPlanningModel;
  const source = M.list(state).find(row => row.source === 'gantt' && row.sourceDepartmentId === 'D1');
  const next = copy(state);
  const parts = M.splitWork(next, source, { id: 'subtask', hours: 0.8 });
  assert.ok(M.applyToDraft(next, parts).ok);
  const response = await save(db, next);
  assert.equal(response.status, 200, await response.text());
  const persisted = await read(db);
  const parent = persisted.planningAssignments.find(row => row.sourceAssignmentId === source.id);
  assert.equal(parent.sourceHours, 4);
  assert.equal(parent.hours, 3.2);
  assert.equal(persisted.planningAssignments.find(row => row.id === 'subtask').carriedFromId, parent.id);
});
