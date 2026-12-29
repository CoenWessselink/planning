import fs from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';
import assert from 'node:assert/strict';
import {createMigratedDb} from '../helpers/d1-sqlite.mjs';
import {makeContext,makeRequest} from '../helpers/context.mjs';
import {provisionCompany,scopedDatabase} from '../../../functions/api/_tenancy.js';
import {effectiveCompanyModules,boardAvailable,PLANBOARD_PACKAGE_SQL} from '../../../functions/api/_module_scope.js';
import {readActiveState,writeStateCAS,sha256Hex} from '../../../functions/api/_state_storage.js';
import {onRequestGet as identity} from '../../../functions/api/identity.js';
import {onRequestGet as getState,onRequestPut as putState} from '../../../functions/api/state.js';
import {onRequestPost as reset} from '../../../functions/api/state-reset.js';
import {onRequestGet as getBoard,onRequestPost as postBoard} from '../../../functions/api/planboards.js';
import {onRequestPost as split} from '../../../functions/api/project-split.js';
import {onRequestGet as getParticipants,onRequestPost as postParticipant} from '../../../functions/api/board-participants.js';
import {onRequestPost as command} from '../../../functions/api/dayplanning-command.js';
import {onRequestPost as scenario} from '../../../functions/api/planning/scenarios.js';
import {onRequestGet as share} from '../../../functions/api/planning-share.js';
import {onRequestPost as chain,onRequestGet as received} from '../../../functions/api/chain-planning.js';

const tenant='modules-r20',owner='modules-owner@example.test',guest='modules-guest@example.test';
const base=['projecten','gantt','instellingen'];
const expected={
 'gantt-month':base,'gantt-year':base,
 'gantt-capacity-month':['projecten','gantt','capaciteit','instellingen'],
 'gantt-planboard-month':['projecten','gantt','planbord','instellingen'],
 'complete-month':['projecten','gantt','capaciteit','planbord','instellingen'],
 'complete-year':['projecten','gantt','capaciteit','planbord','instellingen']
};
const future=()=>new Date(Date.now()+86400000).toISOString();
const past=()=>new Date(Date.now()-86400000).toISOString();
const board={action:'create',boardId:'B',version:0,requestId:'create-B',name:'Montage',
 document:{view:'list',columns:[{id:'p',name:'Project'}],rows:[{id:'r',cells:{p:'Voorbeeld'}}]}};
async function setup(t){
 const db=createMigratedDb();t.after(()=>db.close());
 await provisionCompany(db,{id:tenant,name:'Module fixture',ownerEmail:owner,status:'active',startTrial:true});
 const scoped=scopedDatabase(db,tenant);
 const call=async(func,path,method='GET',body,email=owner,extra={})=>{
   const ctx=makeContext(db,makeRequest('http://127.0.0.1/api/'+path,{email,method,body,headers:{Cookie:'cws_company='+tenant,'X-CWS-Company':tenant,...extra}}));
   const response=await func(ctx);
   return {status:response.status,headers:response.headers,data:await response.json()};
 };
 const choose=key=>db.sqlite.prepare('UPDATE cws_companies SET plan_key=?,module_ids_json=(SELECT module_ids_json FROM cws_modular_offers WHERE id=?) WHERE id=?').run(key,key,tenant);
 const trial=(c,b)=>db.sqlite.prepare('UPDATE cws_companies SET capacity_trial_until=?,planboard_trial_until=? WHERE id=?').run(c,b,tenant);
 const read=()=>readActiveState(scoped,{recover:false});
 const get=()=>call(getState,'state?payload=raw-state&manifest=1');
 const save=(state,baseVersion)=>call(putState,'state','PUT',{state,baseVersion});
 const seed=async()=>{
   const {state,version}=await read();
   state.projects={order:['P'],byId:{P:{id:'P',name:'Hal',status:'Ingepland',planWork:{version:1,byId:{'P:P':{action:'Alleen planbord'}}}}},deptHours:[]};
   state.ganttV2.byProject.P={rows:[{id:'T',name:'Montage',type:'task',level:0}],sched:{T:{start:'2027-01-04',end:'2027-01-05'}}};
   const emp={id:'E',name:'Alleen rooster',type:'employee',active:true,ma:8,workIntervals:[{start:'08:00',end:'16:00'}]};
   state.resources={order:['E'],byId:{E:emp}};
   state.settings.tables.employees=[emp];
   state.capacity={availabilityOverrides:{D:{'2027-01-04':{hours:3,note:'Alleen capaciteit'}}}};
   state.planningAssignments=[{id:'A',projectId:'P',title:'Alleen boekingen',date:'2027-01-04',employeeIds:['E'],hours:2}];
   return writeStateCAS(scoped,{baseVersion:version,state,email:owner});
 };
 return {db,call,choose,trial,read,get,save,seed};
}
function ok(res){assert.equal(res.status,200,JSON.stringify(res.data).slice(0,600));return res.data;}
test('R20 Gantt-only trial, six plan variants and legacy board access agree across SQL, identity and API',async t=>{
 const {db,call,choose}=await setup(t);
 assert.deepEqual(ok(await call(identity,'identity')).moduleIds,base);
 for(const [key,modules] of Object.entries(expected)){
   choose(key);
   const id=ok(await call(identity,'identity'));
   assert.deepEqual(id.moduleIds,modules,key);assert.deepEqual(id.company.moduleIds,modules,key);
   assert.deepEqual(effectiveCompanyModules({plan_key:key,moduleIds:['*']}),modules,key);
   assert.deepEqual(effectiveCompanyModules({plan_key:key,moduleIds:['*'],access_scope:'projects'}),['gantt']);
   const enabled=modules.includes('planbord');
   const row=db.sqlite.prepare('SELECT c.*,'+PLANBOARD_PACKAGE_SQL+' AS permitted FROM cws_companies c WHERE c.id=?').get(tenant);
   assert.equal(Boolean(row.permitted),enabled);assert.equal(boardAvailable(row),enabled);
   assert.equal((await call(getBoard,'planboards')).status,enabled?200:403,key);
   if(!enabled){
     assert.equal((await call(postBoard,'planboards','POST',board)).status,403);
     assert.equal((await call(getParticipants,'board-participants?boardId=B')).status,403);
     assert.equal((await call(command,'dayplanning-command','POST',{})).status,403);
     assert.equal((await call(scenario,'planning/scenarios','POST',{})).status,403);
     assert.equal((await call(share,'planning-share?assignmentId=A')).status,403);
   }
 }
 db.sqlite.prepare("UPDATE cws_companies SET plan_key='manual',module_ids_json=? WHERE id=?").run('["capaciteit"]',tenant);
 assert.equal((await call(getBoard,'planboards')).status,200);
});
test('R20 add-on trials expire independently, stored boards and booking data survive',async t=>{
 const {trial,choose,call,seed,get}=await setup(t);await seed();choose('gantt-month');
 trial(future(),past());
 assert.deepEqual(ok(await call(identity,'identity')).moduleIds,expected['gantt-capacity-month']);
 assert.equal((await call(getBoard,'planboards')).status,403);
 trial(past(),future());
 assert.deepEqual(ok(await call(identity,'identity')).moduleIds,expected['gantt-planboard-month']);
 ok(await call(postBoard,'planboards','POST',board));
 const state=ok(await get());assert.equal(state.capacity,undefined);
 assert.equal(state.resources.byId.E.name,'Alleen rooster');assert.equal(state.planningAssignments.length,1);
 trial(past(),past());
 assert.equal((await call(getBoard,'planboards?id=B')).status,403);
 assert.deepEqual(ok(await call(identity,'identity')).moduleIds,base);
 choose('gantt-planboard-month');
 assert.equal(ok(await call(getBoard,'planboards?id=B')).board.name,'Montage');
 assert.equal(ok(await get()).planningAssignments[0].title,'Alleen boekingen');
});
test('R20 Gantt saves round-trip hidden add-ons, refuse fabricated writes, stale projections and linked resets',async t=>{
 const {seed,get,save,read,call,choose}=await setup(t);const original=await seed();choose('gantt-month');
 const res=await get(),state=ok(res);
 assert.equal(res.headers.get('x-cws-checksum'),await sha256Hex(JSON.stringify(state)));
 assert.doesNotMatch(JSON.stringify(state),/Alleen |planningAssignments|availabilityOverrides|planWork/);
 const wrapped=ok(await call(getState,'state'));assert.deepEqual(JSON.parse(wrapped.stateJson),state);
 assert.equal((await call(getState,'state?chunkIndex=0')).status,404);
 for(const change of [
  s=>s.resources=structuredClone(original.state.resources),s=>s.settings.tables.employees=[{name:'Onrechtmatig'}],
  s=>s.settings.planningCalendars={resources:{E:{}}},s=>s.capacity={availabilityOverrides:{X:{}}},
  s=>s.planningAssignments=[{id:'N',projectId:'P'}],s=>s.projects.byId.P.planWork={version:1,byId:{}},
  s=>s.projects.planboardFields=[{id:'X'}],s=>s.planbord={byDeptWeek:{D:[]}}
 ]){
   const attack=structuredClone(state);change(attack);
   if(attack.resources)attack.resources.byId.E.name='Onrechtmatig';
   const denied=await save(attack,original.version);
   assert.equal(denied.status,403,JSON.stringify(denied.data));assert.equal(denied.data.code,'MODULE_WRITE_FORBIDDEN');
 }
 state.projects.byId.P.name='Aangepast';state.capacity={availabilityOverrides:{},updatedAt:null};state.resources={byId:{},order:[]};state.planningAssignments=[];
 const saved=ok(await save(state,original.version)),next=await read();
 assert.equal(next.state.projects.byId.P.name,'Aangepast');
 for(const k of ['capacity','resources','planningAssignments'])assert.deepEqual(next.state[k],original.state[k]);
 assert.deepEqual(next.state.projects.byId.P.planWork,original.state.projects.byId.P.planWork);
 assert.equal(next.state.meta.moduleScope,undefined);
 assert.equal((await call(reset,'state-reset','POST',{confirm:'RESET_PLANNING',baseVersion:saved.version})).data.code,'MODULE_DATA_LINKED');
 choose('complete-month');
 assert.equal((await save(state,saved.version)).data.code,'MODULE_SCOPE_CHANGED');
 assert.deepEqual(ok(await get()).capacity,original.state.capacity);
});
test('R20 independent writes for capacity and planboard, with transactional trial expiry',async t=>{
 const {db,seed,get,save,read,choose,trial}=await setup(t);const original=await seed();
 choose('gantt-capacity-month');
 const capacity=ok(await get());assert.equal(capacity.planningAssignments,undefined);
 capacity.capacity.availabilityOverrides.D['2027-01-04'].hours=4;
 const saved=ok(await save(capacity,original.version));
 choose('gantt-planboard-month');
 const boardState=ok(await get());assert.equal(boardState.capacity,undefined);
 boardState.planningAssignments[0].title='Bewerkt';boardState.settings.tables.employees[0].name='Naam herzien';
 const newer=ok(await save(boardState,saved.version));
 assert.equal((await read()).state.capacity.availabilityOverrides.D['2027-01-04'].hours,4);
 choose('gantt-month');trial(null,future());
 const pending=ok(await get());pending.planningAssignments[0].title='Niet opslaan';
 const batch=db.batch.bind(db);
 db.batch=async stmts=>{trial(null,past());return batch(stmts);};
 assert.equal((await save(pending,newer.version)).status,403);
 assert.equal((await read()).state.planningAssignments[0].title,'Bewerkt');
});
test('R20 date-only chain review in Complete, free guest response and paid-only import',async t=>{
 const {call,seed,choose}=await setup(t);await seed();choose('complete-month');
 const post=body=>call(chain,'chain-planning','POST',body);
 const changes=[{id:'T',start:'2027-01-06',end:'2027-01-07'}];
 const projection=ok(await post({action:'simulate',projectId:'P',changes}));
 assert.equal(projection.capacity,undefined);
 const invite=await post({action:'invite',email:guest,taskIds:['T'],projectId:'P'});
 assert.equal(invite.status,201,JSON.stringify(invite.data));const inviteId=invite.data.invite.id;
 const opened=ok(await call(received,'chain-planning?inviteId='+inviteId,'GET',undefined,guest));
 assert.doesNotMatch(JSON.stringify(opened),/Alleen |availabilityOverrides|planningAssignments/);
 const reply=body=>call(chain,'chain-planning','POST',{...body,inviteId},guest);
 ok(await reply({action:'respond',responses:[{taskId:'T',status:'accepted'}],revision:1}));
 assert.equal((await reply({action:'import',revision:2,targetCompanyId:tenant})).data.code,'CHAIN_SUBSCRIPTION_REQUIRED');
});

test('R20 previously accepted board links close when the owner switches to Capacity only',async t=>{
 const {call,choose}=await setup(t);choose('gantt-planboard-month');
 ok(await call(postBoard,'planboards','POST',board));
 const invitation=await call(postParticipant,'board-participants','POST',{action:'invite',requestId:'first',boardId:'B',
  email:guest,displayName:'Partner',role:'viewer',columns:['p'],accessExpiresAt:future(),language:'nl'});
 assert.equal(invitation.status,201,JSON.stringify(invitation.data));
 const token=new URL(invitation.data.inviteUrl).searchParams.get('token');
 const open=()=>call(getParticipants,'board-participants?token='+token,'GET',undefined,guest);
 ok(await call(postParticipant,'board-participants','POST',{action:'accept',token},guest));
 assert.equal(ok(await open()).board.readOnly,true);
 choose('gantt-capacity-month');
 assert.equal((await open()).status,404);
 choose('complete-month');
 assert.equal(ok(await open()).board.boardId,'B');
});
test('R20 project grant only permits Gantt, keeps private bookings while editing and cannot split planboard work',async t=>{
 const {db,call,choose,seed,read}=await setup(t);const original=await seed();choose('complete-month');
 db.sqlite.prepare("INSERT INTO cws_memberships(company_id,email,role,active,access_scope) VALUES(?,?,'viewer',1,'projects')").run(tenant,guest);
 db.sqlite.prepare("INSERT INTO cws_project_members(company_id,email,project_id,role,created_by,updated_by) VALUES(?,?,'P','planner',?,?)").run(tenant,guest,owner,owner);
 const state=ok(await call(getState,'state?payload=raw-state','GET',undefined,guest));
 assert.deepEqual(ok(await call(identity,'identity','GET',undefined,guest)).moduleIds,['gantt']);
 assert.doesNotMatch(JSON.stringify(state),/Alleen |availabilityOverrides|planWork|planningAssignments/);
 state.ganttV2.byProject.P.rows[0].progress=10;
 ok(await call(putState,'state','PUT',{state,baseVersion:original.version},guest));
 const next=await read();
 assert.deepEqual(next.state.planningAssignments,original.state.planningAssignments);
 assert.equal(next.state.ganttV2.byProject.P.rows[0].progress,10);
 choose('gantt-month');
 const rejected=await call(split,'project-split','POST',{baseVersion:next.version,operationId:'split_project_r20_1',
   sourceProjectId:'P',newName:'Deel',newNumber:'P-2',transfers:[{key:'work:P:P',hours:1}]});
 assert.equal(rejected.status,403,JSON.stringify(rejected.data));
});

function normalizedBrowserState(state,planKey,moduleIds){
  const storage={getItem(){return null;},setItem(){},removeItem(){}};
  const location={href:'http://127.0.0.1/app/',origin:'http://127.0.0.1',hostname:'127.0.0.1',protocol:'http:',search:''};
  const window={location,addEventListener(){},CWS:{},CWSCompany:{get:()=>({company:{name:'Module fixture',role:'admin',planKey,moduleIds}})}};
  const scope=vm.createContext({window,location,document:{addEventListener(){}},localStorage:storage,sessionStorage:storage,console,URL,URLSearchParams,Date,Map,Set,Math,structuredClone,TextEncoder,TextDecoder,performance,setTimeout(){return 1;},clearTimeout(){}});
  for(const name of ['project_status_model.js','project_lifecycle_model.js'])vm.runInContext(fs.readFileSync('js/core/'+name,'utf8'),scope);
  window.CWS_ProjectStatusModel=scope.CWS_ProjectStatusModel;
  window.CWS_ProjectLifecycleModel=scope.CWS_ProjectLifecycleModel;
  vm.runInContext(fs.readFileSync('js/core/store.js','utf8'),scope);
  const normalized=window.CWS.normalizeState(structuredClone(state));
  window.CWS.recalculateCapacityFromGantt(normalized);
  return JSON.parse(JSON.stringify(normalized));
}

test('R20 Gantt browser normalisation and default calendars do not clear disabled data',async t=>{
 const {seed,get,save,read,choose}=await setup(t);let current=await seed();
 for(const key of ['gantt-month','gantt-planboard-month','gantt-capacity-month','complete-month']){
   choose(key);
   const fromApi=ok(await get());const state=normalizedBrowserState(fromApi,key,expected[key]);
   assert.equal(state.meta.moduleScope,fromApi.meta.moduleScope);
   state.projects.byId.P.name=key;
   ok(await save(state,current.version));
   current=await read();
   assert.equal(current.state.projects.byId.P.name,key);
   assert.equal(current.state.capacity.availabilityOverrides.D['2027-01-04'].hours,3);
   assert.equal(current.state.planningAssignments[0].title,'Alleen boekingen');
   assert.equal(current.state.resources.byId.E.name,'Alleen rooster');
 }
});

test('R20 Gantt moves after disabling Planbord keep execution bookings and refresh only the source link',async t=>{
 const {db,seed,get,save,read,choose}=await setup(t);await seed();choose('gantt-month');
 const {state,version}=await read(),model=state.ganttV2.byProject.P;
 state.settings.tables.departments=[{id:'D',name:'Montage'}];
 Object.assign(model.rows[0],{department:'D',hoursMode:'manual',manualHours:12,hours:12});
 const first='2027-01-04',booked='2027-01-08',moved='2027-01-06';
 state.planningAssignments=[{id:'A',title:'Geboekt',projectId:'P',ganttTaskId:'T',date:booked,departmentId:'D',
   sourceDate:first,sourceAssignmentId:'gantt_'+first+'_D_P_T',sourceProjectId:'P',sourceTaskId:'T',sourceHours:6,
   sourceDepartmentId:'D',hours:6,hoursSource:'gantt-override',dayPlanningVersion:1,employeeIds:[]}];
 const seedVersion=await writeStateCAS(scopedDatabase(db,tenant),{baseVersion:version,state,email:owner});
 const visible=ok(await get());assert.equal(visible.planningAssignments,undefined);
 visible.ganttV2.byProject.P.sched.T={start:moved,end:'2027-01-07'};
 ok(await save(visible,seedVersion.version));
 const [assignment]=(await read()).state.planningAssignments;
 assert.equal(assignment.date,booked);assert.equal(assignment.hours,6);assert.equal(assignment.sourceDate,moved);
 assert.equal(assignment.sourceAssignmentId,'gantt_'+moved+'_D_P_T');
});
