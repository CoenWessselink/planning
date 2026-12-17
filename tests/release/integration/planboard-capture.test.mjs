import test from 'node:test';
import assert from 'node:assert/strict';
import {DEFAULT_STATE_JSON} from '../../../functions/api/_shared.js';
import {onRequestGet as identity} from '../../../functions/api/identity.js';
import {onRequestGet as getState,onRequestPut as putState} from '../../../functions/api/state.js';
import * as boards from '../../../functions/api/planboards.js';
import * as revisions from '../../../functions/api/planboard-revisions.js';
import {captureDocument} from '../../../functions/api/_planboard_capture.js';
import {createMigratedDb} from '../helpers/d1-sqlite.mjs';
import {makeContext,makeRequest} from '../helpers/context.mjs';
const ctx=(db,url,method='GET',body,email='admin@example.test')=>makeContext(db,makeRequest('http://127.0.0.1'+url,{method,body,email}));
async function ok(r,status=200){const d=await r.json();assert.equal(r.status,status,JSON.stringify(d));return d;}
async function setup(t){
 const db=createMigratedDb();t.after(()=>db.close());await identity(ctx(db,'/api/identity'));
 const s=JSON.parse(DEFAULT_STATE_JSON),person={id:'JAN',name:'Jan',email:'secret-person@example.test',type:'employee',active:true,ma:8,workIntervals:[{start:'08:00',end:'16:00'}]};
 s.projects={order:['P','HIDDEN'],byId:{P:{id:'P',nr:'1',name:'Hal Noord',needHours:100,status:'In te plannen',planWork:{version:1,byId:{'W:ONE':{loose:true,title:'Engineering',hours:40,resourceIds:['JAN'],ownerIds:['JAN'],rankByResource:{JAN:1},workStatus:'In behandeling',action:'Bel leverancier',customFields:{fNote:'Voor revisie'}}}}},HIDDEN:{id:'HIDDEN',nr:'2',name:'GEHEIM PROJECT',needHours:20}},deptHours:[],planboardFields:[{id:'fNote',label:'Beoordeling',kind:'free',binding:'work.action',valueType:'text',scope:'work'}]};
 s.ganttV2.byProject={};s.gantt.sourcesByDay={};s.settings.tables.employees=[person];s.resources={order:['JAN'],byId:{JAN:person}};
 s.planningAssignments=[{id:'BOOK-1',projectId:'P',workItemId:'W:ONE',title:'Engineering',date:'2026-12-14',departmentId:'',startTime:'08:00',endTime:'16:00',hours:8,requiredPeople:1,employeeIds:['JAN'],resourceBookings:[],status:'ingepland',dayPlanningVersion:1}];
 await ok(await putState(ctx(db,'/api/state','PUT',{baseVersion:1,state:s})));
 const raw=await getState(ctx(db,'/api/state?payload=raw-state')),version=Number(raw.headers.get('X-CWS-Version')),state=await raw.json();
 const source={kind:'work-stock',version,rows:['W:ONE'],columns:['title','action','hours','assignedHours','remainingHours','field:fNote'],lang:'nl'};
 const post=(body,email)=>boards.onRequestPost(ctx(db,'/api/planboards','POST',body,email));
 const pub=(body,email)=>revisions.onRequestPost(ctx(db,'/api/planboard-revisions','POST',body,email));
 return {db,state,version,source,post,pub};
}
const capture=source=>({action:'capture',boardId:'engineering',version:0,requestId:'capture-one',name:'Engineering',source});
const limited=(boardId='engineering',recipient='guest@example.test')=>({action:'publish-selection',boardId,version:1,requestId:'publish-'+boardId,presentation:{scope:'visible',rows:[0],columns:[0,1,2,3,4,5]},originalRecipients:[recipient]});
test('canonical work selection freezes source values and field labels, with one budget and no extra bookings',async t=>{
 const {db,state,version,source,post,pub}=await setup(t),payload=capture(source),result=await ok(await post(payload));
 assert.equal(result.board.locked,true);assert.equal(result.board.document.capture.stateVersion,version);
 assert.deepEqual(result.board.document.rows[0].source,{projectId:'P',workItemId:'W:ONE',assignmentIds:['BOOK-1']});
 const row=result.board.document.rows[0].cells;assert.deepEqual(['c2','c3','c4'].map(k=>row[k].text),['40','8','32']);
 assert.equal((await ok(await post(payload))).replayed,true);
 assert.equal((await post({...payload,source:{...source,rows:['P:HIDDEN']}})).status,409);
 assert.equal((await pub({...limited(),action:'publish',presentation:{scope:'full-board'}})).status,400);
 const publication=await ok(await pub(limited()),201),id=publication.deliveries[0].id;
 assert.equal(publication.revision.hasPdf,true);assert.equal(publication.deliveries[0].mailStatus,'not_requested');
 state.projects.byId.P.name='Nieuwe naam';state.projects.planboardFields[0].label='Nieuw label';state.projects.byId.P.planWork.byId['W:ONE'].customFields.fNote='Gewijzigd';
 await ok(await putState(ctx(db,'/api/state','PUT',{baseVersion:version,state})));
 const shared=await ok(await revisions.onRequestGet(ctx(db,'/api/planboard-revisions?id='+id,'GET',undefined,'guest@example.test')));
 const data=JSON.stringify(shared);assert.match(data,/Hal Noord/);assert.match(data,/Beoordeling/);assert.match(data,/Voor revisie/);assert.doesNotMatch(data,/GEHEIM|secret-person|Nieuw label|Gewijzigd|workItemId|assignmentIds|sourceVersion/);
 const stored=await ok(await getState(ctx(db,'/api/state?payload=raw-state')));assert.equal(Object.keys(stored.projects.byId).length,2);assert.equal(stored.planningAssignments.length,1);assert.equal(stored.projects.byId.P.needHours,100);
 assert.equal((await post({...payload,action:'unlock',version:1,requestId:'unlock'})).status,423);
 assert.equal((await post({...payload,action:'save',version:1,requestId:'edit',document:result.board.document})).status,423);
 assert.equal((await post({...payload,boardId:'stale',requestId:'stale'})).status,409);
});
test('two boards have separate named recipients; revocation and reader roles cannot bypass scope',async t=>{
 const {db,source,post,pub}=await setup(t);await ok(await post(capture(source)));
 await ok(await post({...capture({...source,columns:['title','action','hours','assignedHours','remainingHours','field:fNote']}),boardId:'assembly',requestId:'assembly',name:'Montage'}));
 const one=await ok(await pub(limited()),201),two=await ok(await pub(limited('assembly','other@example.test')),201);
 const get=(id,email)=>revisions.onRequestGet(ctx(db,'/api/planboard-revisions?id='+id,'GET',undefined,email));
 assert.equal((await get(one.deliveries[0].id,'guest@example.test')).status,200);assert.equal((await get(two.deliveries[0].id,'guest@example.test')).status,404);
 await ok(await pub({action:'revoke',id:one.deliveries[0].id}));assert.equal((await get(one.deliveries[0].id,'guest@example.test')).status,404);assert.equal((await get(two.deliveries[0].id,'other@example.test')).status,200);
 db.sqlite.prepare("INSERT INTO cws_memberships(company_id,email,role,access_scope) VALUES('internal','viewer@example.test','viewer','company')").run();
 assert.equal((await post({...capture(source),boardId:'forbidden'},'viewer@example.test')).status,403);
});
test('capture rejects injected display values, missing/archived columns, invalid periods and missing source rows',async t=>{
 const {source,post}=await setup(t);
 for(const [i,change]of [{rows:['missing']},{columns:['customerPassword']},{columns:['field:missing']},{period:{start:'2026-02-30',end:'2026-03-01'}},{rows:['W:ONE','W:ONE']},{selection:{text:'injected'}}].entries()){
   const r=await post({...capture({...source,...change}),boardId:'bad-'+i,requestId:'bad-'+i});assert.ok([400,409].includes(r.status),await r.text());
 }
 assert.equal((await post({...capture(source),document:{view:'list',columns:[],rows:[]}})).status,400);
 assert.equal((await post({action:'create',boardId:'fake',requestId:'fake',version:0,name:'Fake',document:{view:'list',columns:[],rows:[],capture:{format:1}}})).status,400);
});
test('sequence and dated captures preserve canonical work/booking links and real time ranges',async t=>{
 const {state,source,version}=await setup(t);
 const sequence=captureDocument(state,{...source,kind:'work-sequence',resources:['JAN']},version);
 assert.equal(sequence.rows[0].cells.resource.text,'Jan');assert.equal(sequence.rows[0].cells.position.text,'1');assert.equal(sequence.rows[0].source.workItemId,'W:ONE');
 const dated=captureDocument(state,{kind:'dated',version,rows:['BOOK-1'],columns:['project','activity','date','time','hours','work:fNote'],period:{start:'2026-12-14',end:'2026-12-14'},axis:'left',lang:'en'},version);
 assert.equal(dated.rows[0].source.assignmentId,'BOOK-1');assert.equal(dated.rows[0].source.workItemId,'W:ONE');assert.equal(dated.rows[0].cells.c2.text,'2026-12-14');assert.equal(dated.rows[0].cells.c3.text,'08:00–16:00');assert.equal(dated.rows[0].cells.c5.text,'Voor revisie');
 assert.equal(dated.capture.axis,'left');assert.equal(dated.columns[0].name,'Project');
});
test('automatic task demand uses the shared server allocator instead of stale cached display hours',async t=>{
 const {state,source,version}=await setup(t);
 state.projects.deptHours=[{id:'PD',projectId:'P',deptId:'D',hours:48}];state.ganttV2.byProject.P={rows:[{id:'MANUAL',type:'task',name:'Handmatig',department:'D',hoursMode:'manual',manualHours:8,hours:8},{id:'AUTO',type:'task',name:'Automatisch',department:'D',hoursMode:'auto',hours:999}],sched:{MANUAL:{start:'2026-12-14',end:'2026-12-14'},AUTO:{start:'2026-12-15',end:'2026-12-18'}}};
 state.gantt.sourcesByDay={'2026-12-15':{D:[{projectId:'P',taskId:'AUTO',hours:999}]}};
 const doc=captureDocument(state,{...source,rows:['T:P:AUTO'],columns:['title','hours']},version);
 assert.equal(doc.rows[0].cells.c1.text,'40');assert.equal(doc.rows[0].source.workItemId,'T:P:AUTO');assert.equal(state.gantt.sourcesByDay['2026-12-15'].D[0].hours,999);
});
for(const scenario of ['changed-source','withdrawn-author'])test('atomic capture rejects '+scenario+' between reading and committing',async t=>{
 const {db,state,version,source,post}=await setup(t),run=db._runBound.bind(db);let injected=false;
 if(scenario==='withdrawn-author')db.sqlite.prepare("INSERT INTO cws_memberships(company_id,email,role,access_scope) VALUES('internal','backup@example.test','admin','company')").run();
 db._runBound=async bound=>{if(!injected&&/^INSERT INTO cws_planboard_versions/.test(bound.sql)){injected=true;db._runBound=run;if(scenario==='changed-source'){state.projects.byId.P.name='Concurrente wijziging';await ok(await putState(ctx(db,'/api/state','PUT',{baseVersion:version,state})));}else db.sqlite.prepare("UPDATE cws_memberships SET active=0 WHERE company_id='internal' AND email='admin@example.test'").run();}return run(bound);};
 assert.equal((await post(capture(source))).status,409);assert.equal(injected,true);assert.equal(db.sqlite.prepare('SELECT count(*) n FROM cws_planboard_versions').get().n,0);
});
test('an actual resource named unassigned stays distinct from the empty resource group',async t=>{
 const {state,source,version}=await setup(t);state.resources.byId.unassigned={id:'unassigned',name:'Kraan zonder code',type:'machine'};state.resources.order.push('unassigned');state.projects.byId.P.planWork.byId['W:ONE'].resourceIds=['unassigned'];
 const real=captureDocument(state,{...source,kind:'work-sequence',resources:['unassigned']},version);assert.equal(real.rows[0].cells.resource.text,'Kraan zonder code');assert.equal(real.rows[0].source.resourceId,'unassigned');
 state.projects.byId.P.planWork.byId['W:ONE'].resourceIds=[];const empty=captureDocument(state,{...source,kind:'work-sequence',resources:[null]},version);assert.equal(empty.rows[0].cells.resource.text,'Nog toewijzen');assert.equal(empty.rows[0].source.resourceId,null);
});
