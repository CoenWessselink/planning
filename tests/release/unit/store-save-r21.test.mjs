import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import vm from 'node:vm';
import {browserStoreHarness} from '../helpers/browser-store-vm.mjs';

const plain=value=>JSON.parse(JSON.stringify(value));
function fixture(count=4){
  const settings={tables:{departments:[{id:'D',name:'Montage'},{id:'E',name:'Productie'}]},calendar:{overrides:{}}};
  const projects={order:['P','Q'],byId:{},deptHours:[]},ganttV2={byProject:{}};
  for(const id of projects.order){
    projects.byId[id]={id,name:'Werk '+id,status:'Ingepland',deptHours:{D:id==='P'?200:75,E:57}};
    const rows=Array.from({length:count},(_,i)=>({id:'T'+i,type:'task',name:'Fase '+i,department:'D',duration:2,
      hoursMode:i===3?'manual':'auto',manualHours:i===3?5:0,predecessor:i?'T'+(i-1)+'FS':''}));
    const sched=Object.fromEntries(rows.map(row=>[row.id,{start:'2026-12-01',end:'2026-12-02',workdays:2,explicitRange:true}]));
    ganttV2.byProject[id]={rows,sched,revisions:[]};
  }
  return {meta:{},user:{role:'admin',name:'Test'},projects,ganttV2,settings,planningAssignments:[]};
}

function move(CWS,start,end,edit=()=>{},action='gantt_task_moved'){
  const model=CWS.gantt.getProjectGantt('P');
  model.sched.T0={...model.sched.T0,start,end};
  edit(model);
  const result=CWS.gantt.saveProjectGantt('P',model,{action,rowId:'T0',start,end,deferPersistence:true});
  assert.equal(result.ok,true,JSON.stringify(result.errors));
}
function compareFull(CWS){
  const state=CWS.getState(),copy=plain(state);
  CWS.recalculateCapacityFromGantt(copy);
  for(const key of ['hoursByDay','sourcesByDay','projectDeptHoursValidation']){
    assert.deepEqual(plain(state.gantt[key]),plain(copy.gantt[key]),key);
  }
  assert.equal(CWS.validateState(state).valid,true);
}

test('R21 resizes, linked rows, calendar exceptions and budget edits match an independent full allocation',async()=>{
  const {CWS}=await browserStoreHarness(fixture());
  const other=plain(CWS.gantt.getProjectGantt('Q'));
  move(CWS,'2026-12-03','2026-12-04');compareFull(CWS);
  move(CWS,'2026-12-07','2026-12-10',model=>{
    model.sched.T1={start:'2026-12-11',end:'2026-12-14',workdays:2};
    model.rows[1].dailyHoursOverrides={'2026-12-11':0};
    model.rows[2].department='E';
    model.rows[3].manualHours=17;
  },'gantt_task_resized');
  compareFull(CWS);
  const saved=plain(CWS.gantt.getProjectGantt('P'));
  // Change the actual inputs while keeping the same date ranges.
  CWS.getState().settings.calendar.overrides['2026-12-08']=true;
  CWS.getState().projects.byId.Q.deptHours.D=90;
  move(CWS,'2026-12-07','2026-12-10',m=>{m.rows[0].name='Nieuwe naam';});
  compareFull(CWS);
  assert.equal(CWS.getState().gantt.hoursByDay['2026-12-08'],undefined);
  assert.deepEqual(plain(CWS.gantt.getProjectGantt('Q')),other);
  assert.equal(CWS.undo({projectId:'P'}),true);
  assert.deepEqual(plain(CWS.gantt.getProjectGantt('P')),saved);
  compareFull(CWS);
  assert.equal(CWS.redo({projectId:'P'}),true);
  assert.equal(CWS.gantt.getProjectGantt('P').rows[0].name,'Nieuwe naam');compareFull(CWS);
});

test('R21 keeps the destination and provenance of moved hour bookings, including repeated task IDs in other projects',async()=>{
  const initial=fixture();
  initial.planningAssignments=['P','Q'].map(pid=>({id:'A'+pid,projectId:pid,departmentId:'D',date:'2026-12-18',hours:4,
    sourceAssignmentId:'gantt_2026-12-01_D_'+pid+'_T0',sourceTaskId:'T0',sourceProjectId:pid,sourceDepartmentId:'D',
    sourceDate:'2026-12-01',sourceHours:4,hoursSource:'gantt-override'}));
  const {CWS}=await browserStoreHarness(initial);
  const other=plain(CWS.getState().planningAssignments[1]);
  move(CWS,'2026-12-03','2026-12-04');
  const [moved,untouched]=CWS.getState().planningAssignments;
  assert.equal(moved.date,'2026-12-18');assert.equal(moved.sourceDate,'2026-12-03');
  assert.equal(moved.sourceAssignmentId,'gantt_2026-12-03_D_P_T0');
  assert.equal(moved.sourceHours,CWS.getState().gantt.sourcesByDay['2026-12-03'].D[0].hours);
  assert.deepEqual(plain(untouched),other);compareFull(CWS);
});

// Run the normal authenticated store and revision bridge against a private
// in-memory transport. Timers are deterministic, with no sleeping or I/O.
async function remote(initial,handle){
  const storage=()=>{const values=new Map();return {getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,String(v)),removeItem:k=>values.delete(k),values};};
  const location=new URL('https://planning.example.test/app/'),timers=new Map(),puts=[],listeners={},localStorage=storage();
  const window={location,addEventListener(){},frames:[]};
  const document={addEventListener:(name,fn)=>{listeners[name]=fn;},querySelectorAll:()=>[],getElementById:()=>null};
  const email='planner@example.test';let key=0;
  async function fetch(url,options={}){
    if(url==='/api/identity')return Response.json({ok:true,email,role:'admin'});
    if(url.startsWith('/api/state?')&&options.method==='PUT'){
      const raw=options.headers['Content-Encoding']==='gzip'?gunzipSync(Buffer.from(options.body)).toString():options.body;
      const item={url,headers:options.headers,state:JSON.parse(raw),bytes:Buffer.byteLength(raw)};
      puts.push(item);
      return handle?handle(item,puts.length):Response.json({ok:true,version:10+puts.length});
    }
    if(url.startsWith('/api/state?'))return Response.json(initial,{headers:{'X-CWS-State-Exists':'1','X-CWS-Version':'10','X-CWS-User-Role':'admin','X-CWS-User-Email':email}});
    return Response.json({ok:true});
  }
  const context=vm.createContext({window,location,document,localStorage,sessionStorage:storage(),fetch,AbortController,Blob,Response,
    CompressionStream,DecompressionStream,console,URL,URLSearchParams,Date,Map,Set,Math,structuredClone,TextEncoder,TextDecoder,performance,
    setTimeout(fn,ms){timers.set(++key,{fn,ms});return key;},clearTimeout:id=>timers.delete(id)});
  for(const name of ['project_status_model','project_lifecycle_model','state_conflict_merge','store','revision_save_direct']){
    vm.runInContext(readFileSync(new URL('../../../js/core/'+name+'.js',import.meta.url),'utf8'),context);
    if(name==='project_status_model')window.CWS_ProjectStatusModel=context.CWS_ProjectStatusModel;
    if(name==='project_lifecycle_model')window.CWS_ProjectLifecycleModel=context.CWS_ProjectLifecycleModel;
  }
  const CWS=window.CWS;
  await CWS.init();
  assert.equal(CWS.storageStatus.stateSource,'remote-d1');
  const deferred=()=>Array.from(timers.entries()).filter(([,v])=>v.ms===90);
  const fire=()=>{const all=deferred();assert.equal(all.length,1);const [id,timer]=all[0];timers.delete(id);timer.fn();};
  const hide=()=>{document.hidden=true;listeners.visibilitychange();};
  return {CWS,puts,fire,deferred,hide,localStorage};
}

test('R21 bridge coalesces rapid drags, saves a hidden draft, and compresses a medium CAS write losslessly',async()=>{
  const h=await remote(fixture(100));
  move(h.CWS,'2026-12-03','2026-12-04');
  move(h.CWS,'2026-12-07','2026-12-08');
  assert.equal(h.CWS.hasPendingChanges(),true);assert.equal(h.CWS.storageStatus.unsynced,true);
  assert.equal(h.deferred().length,1);assert.equal(h.puts.length,0);
  h.hide();
  assert.equal(JSON.parse(h.localStorage.getItem('tenant:default:cws.state.snapshot.v12')).ganttV2.byProject.P.sched.T0.start,'2026-12-07');
  assert.equal(h.puts.length,0);
  assert.equal(await h.CWS.persistNow('manual-save'),true);
  assert.equal(h.deferred().length,0);assert.equal(h.puts.length,1);
  const sent=h.puts[0];
  assert.ok(sent.bytes>=65536&&sent.bytes<700000);
  assert.equal(sent.headers['Content-Encoding'],'gzip');assert.equal(sent.headers['X-CWS-Base-Version'],'10');
  assert.deepEqual(sent.state.ganttV2,plain(h.CWS.getState().ganttV2));
  assert.equal(h.CWS.getRemoteVersion(),11);assert.equal(h.CWS.hasPendingChanges(),false);
});

test('R21 a second edit during upload is saved once at the confirmed version, with no delayed third upload',async()=>{
  let entered,release;
  const first=new Promise(resolve=>{entered=resolve;}),wait=new Promise(resolve=>{release=resolve;});
  const h=await remote(fixture(),async(item,n)=>{
    if(n===1){entered();await wait;}
    return Response.json({ok:true,version:10+n});
  });
  move(h.CWS,'2026-12-03','2026-12-04');h.fire();await first;
  move(h.CWS,'2026-12-07','2026-12-08');
  release();
  await new Promise(resolve=>setImmediate(resolve));
  assert.deepEqual(h.puts.map(p=>[p.headers['X-CWS-Base-Version'],p.state.ganttV2.byProject.P.sched.T0.start]),[['10','2026-12-03'],['11','2026-12-07']]);
  assert.equal(h.deferred().length,0);assert.equal(h.CWS.hasPendingChanges(),false);
});

test('R21 a stale update stays pending with its local draft and original version',async()=>{
  const h=await remote(fixture(),()=>Response.json({ok:false,code:'STATE_VERSION_CONFLICT',currentVersion:12},{status:409}));
  move(h.CWS,'2026-12-03','2026-12-04');h.fire();
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(h.puts.length,1);assert.equal(h.CWS.hasPendingChanges(),true);assert.equal(h.CWS.storageStatus.conflictActionRequired,true);
  assert.equal(h.CWS.getRemoteVersion(),10);assert.equal(h.CWS.storageStatus.conflictCurrentVersion,12);
  assert.equal(JSON.parse(h.localStorage.getItem('tenant:default:cws.pending-base.r02')).version,10);
  assert.equal(h.CWS.getState().ganttV2.byProject.P.sched.T0.start,'2026-12-03');
});
