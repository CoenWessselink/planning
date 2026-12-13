import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { readFile } from "node:fs/promises";

const source=await readFile(new URL("../../../js/core/revision_save_direct.js",import.meta.url),"utf8");
const copy=v=>JSON.parse(JSON.stringify(v));
function revision(id,name=id){return{id,revNo:id,revisionDate:"2026-12-01",snapshot:{rows:[{id:"T",type:"task",name}],sched:{T:{start:"2026-12-01",end:"2026-12-01"}}}};}
function harness({role="admin",permission=true,local=false,remote=[revision("REMOTE")]}={}){
  let state={ganttV2:{byProject:{P:{rows:[{id:"LIVE",name:"Live"}],sched:{},revisions:[revision("LOCAL")]}}}},activeRevision=null,confirmCalls=0,saveCalls=0,persistCalls=0,materializeCalls=0;
  const requests=[],listeners={},body={querySelector:s=>s==="table.revision-table tbody"?tbody:null,prepend(){}},tbody={innerHTML:""};
  const classes=new Set(["show"]),modal={classList:{contains:x=>classes.has(x),remove:x=>classes.delete(x),add:x=>classes.add(x)}},title={textContent:"Planningrevisies"};
  const doc={getElementById:id=>({projectSel:{value:"P"},modalBack:modal,modalBody:body,modalTitle:title}[id]||null),addEventListener:(type,fn)=>{(listeners[type]??=[]).push(fn);},createElement:()=>({dataset:{},setAttribute(){},textContent:""})};
  const frame={contentDocument:doc,addEventListener(){}};
  const CWS={storageStatus:{unsynced:false,localTestMode:local},recovery:{isLocalTestMode:()=>local},getCurrentUser:()=>({role}),hasPermission:()=>permission,getState:()=>state,getRemoteVersion:()=>4,
    persistNow:async()=>{persistCalls++;return true;},gantt:{getProjectGantt:id=>copy(state.ganttV2.byProject[id]),saveProjectGantt:(id,model)=>{saveCalls++;state.ganttV2.byProject[id]=copy(model);return{ok:true};}}};
  doc.defaultView={addEventListener(){},CWS_GanttFrameAPI:{getUi:()=>({revisionId:activeRevision}),closeModal:()=>classes.delete("show"),setRevisionId:id=>{activeRevision=id;},render(){},printA3(){},materializePreview(){materializeCalls++;}}};
  let fetchOverride=null;
  const fetch=async(url,options={})=>{
    const method=options.method||"GET";requests.push({url,method,body:options.body});
    if(fetchOverride)return fetchOverride(url,options);
    if(method==="DELETE")remote=remote.filter(r=>r.id!==new URL(url,"https://example.test").searchParams.get("revisionId"));
    if(method==="POST"){const parsed=JSON.parse(options.body);remote.push(parsed.revision);}
    return{ok:true,status:200,json:async()=>method==="GET"?{ok:true,revisions:copy(remote)}:{ok:true}};
  };
  const win={CWS,confirm:()=>{confirmCalls++;return true;},UI:{toast(){}}};
  const context=vm.createContext({window:win,document:{getElementById:id=>id==="appFrame"?frame:null,addEventListener(){}},fetch,console,URL,Map,Set,WeakMap,Promise,MutationObserver:class{observe(){}disconnect(){}}});
  // Install while the dialog is closed; each test explicitly opens/hydrates it.
  classes.delete("show");vm.runInContext(source,context);classes.add("show");
  return{window:win,doc,tbody,requests,get state(){return state;},get counts(){return{confirmCalls,saveCalls,persistCalls,materializeCalls};},dispatchPointer:()=>{for(const fn of listeners.pointerdown||[])fn({target:{closest:()=>({})}});},get activeRevision(){return activeRevision;},setRole:r=>{role=r;},setPermission:p=>{permission=p;},setLocal:value=>{local=value;CWS.storageStatus.localTestMode=value;},setRevision:id=>{activeRevision=id;},setFetch:fn=>{fetchOverride=fn;},open:()=>classes.add("show")};
}

test("revisiedialoog en remote snapshot bekijken veranderen centrale state niet",async()=>{
  const h=harness(),before=JSON.stringify(h.state);
  await h.window.CWS_RevisionBridge.hydrate();
  assert.equal(JSON.stringify(h.state),before);assert.equal(h.counts.saveCalls,0);
  assert.deepEqual(copy(h.window.CWS.gantt.getProjectGantt("P").revisions.map(r=>r.id)),["LOCAL","REMOTE"]);
  assert.match(h.tbody.innerHTML,/data-r02-rev-action="view"/);
  const viewed=await h.window.CWS_RevisionBridge.runAction("view","P","REMOTE",h.doc);
  assert.equal(viewed.ok,true);assert.equal(h.activeRevision,"REMOTE");assert.equal(JSON.stringify(h.state),before);
  assert.deepEqual(h.requests.map(r=>r.method),["GET"]);
});

test("lege serverlijst wist bestaande lokale revisies niet",async()=>{
  const h=harness({remote:[]});await h.window.CWS_RevisionBridge.hydrate();assert.match(h.tbody.innerHTML,/LOCAL/);assert.equal(h.state.ganttV2.byProject.P.revisions.length,1);
});

test("actuele rol en permissie begrenzen restore, delete en de savebridge",async()=>{
  for(const role of ["viewer","afdelingsplanner"]){
    const h=harness({role,permission:true});await h.window.CWS_RevisionBridge.hydrate();
    const before=JSON.stringify(h.state),readRequests=h.requests.length;
    for(const action of ["restore","delete"])assert.equal((await h.window.CWS_RevisionBridge.runAction(action,"P","LOCAL",h.doc)).ok,false);
    assert.equal(h.window.CWS.gantt.saveProjectGantt("P",{rows:[],sched:{}}).ok,false);
    assert.equal(JSON.stringify(h.state),before);assert.equal(h.counts.confirmCalls,0);assert.equal(h.requests.length,readRequests);assert.doesNotMatch(h.tbody.innerHTML,/data-r02-rev-action="(?:restore|delete)"/);
  }
  const h=harness({role:"planner",permission:false});assert.equal(h.window.CWS_RevisionBridge.canWrite(),false);
});

test("readonly revisie verhindert delete en normale saves maar expliciet herstellen maakt live kopie",async()=>{
  const h=harness();await h.window.CWS_RevisionBridge.hydrate();h.setRevision("REMOTE");
  assert.equal(h.window.CWS.gantt.saveProjectGantt("P",{rows:[],sched:{}}).ok,false);
  assert.equal((await h.window.CWS_RevisionBridge.runAction("delete","P","REMOTE",h.doc)).ok,false);
  const result=await h.window.CWS_RevisionBridge.runAction("restore","P","REMOTE",h.doc);
  assert.equal(result.ok,true);assert.equal(h.activeRevision,null);assert.equal(h.state.ganttV2.byProject.P.rows[0].name,"REMOTE");assert.equal(h.state.ganttV2.byProject.P.revisions.length,2);
});

test("bestaande revisies blijven bewaard bij een verwijderverzoek in de client",async()=>{
  const h=harness();await h.window.CWS_RevisionBridge.hydrate();
  assert.equal((await h.window.CWS_RevisionBridge.runAction("delete","P","LOCAL",h.doc)).ok,false);
  assert.equal(h.state.ganttV2.byProject.P.revisions.some(r=>r.id==="LOCAL"),true);
  assert.equal(h.window.CWS.gantt.getProjectGantt("P").revisions.some(r=>r.id==="LOCAL"),true);
  assert.equal(h.requests.filter(r=>r.method==="DELETE").length,0);assert.equal(h.requests.filter(r=>r.method==="POST").length,0);
});

test("lokale testmodus doet geen GET, POST of DELETE en mengt geen serverrevisies",async()=>{
  const h=harness({local:true});await h.window.CWS_RevisionBridge.hydrate();
  assert.match(h.tbody.innerHTML,/LOCAL/);assert.doesNotMatch(h.tbody.innerHTML,/REMOTE/);
  const model=h.window.CWS.gantt.getProjectGantt("P");model.revisions.push(revision("TEST"));assert.equal(h.window.CWS.gantt.saveProjectGantt("P",model).ok,true);
  await h.window.CWS_SaveRevisionDirect("P",revision("DIRECT"));await h.window.CWS_DirectProjectGanttSave("P",model);
  assert.equal((await h.window.CWS_RevisionBridge.runAction("restore","P","TEST",h.doc)).ok,true);
  assert.equal((await h.window.CWS_RevisionBridge.runAction("delete","P","TEST",h.doc)).ok,false);
  assert.deepEqual(h.requests,[]);assert.equal(h.counts.persistCalls,0);assert.equal(h.state.ganttV2.byProject.P.revisions.some(r=>r.id==="TEST"),true);
});

test("late serverrespons wordt verworpen als ondertussen lokale testmodus actief werd",async()=>{
  const h=harness();let release;h.setFetch(()=>new Promise(resolve=>{release=resolve;}));
  const pending=h.window.CWS_RevisionBridge.hydrate();h.setLocal(true);
  release({ok:true,status:200,json:async()=>({ok:true,revisions:[revision("REMOTE-LATE")]})});await pending;
  assert.deepEqual(copy(h.window.CWS.gantt.getProjectGantt("P").revisions.map(r=>r.id)),["LOCAL"]);
  assert.equal(h.state.ganttV2.byProject.P.revisions.length,1);
});

test("nieuwe revisie schrijft pas na geautoriseerde modelmutatie en verandert het aangeleverde snapshot niet",async()=>{
  const h=harness(),model=h.window.CWS.gantt.getProjectGantt("P"),fresh=revision("NEW");fresh.snapshot.capacity={secret:"excluded"};model.revisions.push(fresh);const before=JSON.stringify(model);
  assert.equal(h.window.CWS.gantt.saveProjectGantt("P",model,{action:"gantt_revision_save"}).ok,true);
  await Promise.resolve();await Promise.resolve();
  assert.equal(JSON.stringify(model),before);assert.equal(h.requests.filter(r=>r.method==="POST").length,1);
  assert.equal(JSON.parse(h.requests.find(r=>r.method==="POST").body).revision.snapshot.capacity,undefined);
});


test("een rij selecteren of preview openen materialiseert geen planning",()=>{
  const h=harness(),before=JSON.stringify(h.state);h.dispatchPointer();
  assert.equal(h.counts.materializeCalls,0);assert.equal(h.counts.saveCalls,0);assert.equal(JSON.stringify(h.state),before);
});

test("older revisions stay in the detached read view and retain their original revision number",async()=>{
  const h=harness(),before=JSON.stringify(h.state);
  let more;
  h.doc.createElement=tag=>{
    const el={append(){}};
    if(tag==='button')more=el;
    return el;
  };
  h.tbody.append=()=>{};
  h.setFetch(async url=>{
    const page=new URL(url,"https://example.test").searchParams;
    assert.equal(page.get('limit'),'50');
    const older=page.has('before');
    if(older)assert.equal(page.get('before'),'2');
    return {ok:true,json:async()=>({ok:true,projectId:'P',revisions:[{...revision(older?'A':'B'),sequence:older?1:2}],nextBefore:older?null:2})};
  });
  await h.window.CWS_RevisionBridge.hydrate();
  assert.equal(more.textContent,'Oudere revisies laden');
  await more.onclick();
  assert.match(h.tbody.innerHTML,/data-rev="A"/);
  assert.match(h.tbody.innerHTML,/data-rev="B"/);
  assert.equal(h.window.CWS.gantt.getProjectGantt('P').revisions.find(r=>r.id==='A').revNo,'A');
  assert.equal((await h.window.CWS_RevisionBridge.runAction("view","P","A",h.doc)).ok,true);
  assert.equal(h.activeRevision,'A');
  assert.equal(JSON.stringify(h.state),before);
  assert.deepEqual(h.requests.map(r=>r.method),["GET","GET"]);
});

test('a late history response cannot cross companies',async()=>{
  const h=harness();
  let release,companyId='A';
  h.window.CWSCompany={get:()=>({companyId,email:'admin@example.test'})};
  h.setFetch(()=>new Promise(resolve=>{release=resolve;}));
  const pending=h.window.CWS_RevisionBridge.hydrate();
  companyId='B';
  release({ok:true,json:async()=>({ok:true,projectId:'P',revisions:[revision('OTHER')]})});
  await pending;
  assert.doesNotMatch(h.tbody.innerHTML,/OTHER/);
  assert.equal(h.window.CWS.gantt.getProjectGantt('P').revisions.some(x=>x.id==='OTHER'),false);
});

test('a project planner may edit the scoped model but cannot publish or share full revisions',async()=>{
  const h=harness({role:'viewer'});
  h.window.CWS.getCurrentUser=()=>({role:'viewer',accessScope:'projects'});
  h.window.CWS_ProjectAccess={allowed:()=>true};
  h.window.CWSRevisionSharing={open:()=>assert.fail('share dialog opened for a guest')};
  assert.equal(h.window.CWS_RevisionBridge.canWrite(),true);
  assert.equal(h.window.CWS_RevisionBridge.canPublish(),false);
  await h.window.CWS_RevisionBridge.hydrate();
  assert.doesNotMatch(h.tbody.innerHTML,/data-r02-rev-action="share"/);
  assert.equal((await h.window.CWS_RevisionBridge.runAction('share','P','REMOTE',h.doc)).ok,false);
  assert.equal((await h.window.CWS_SaveRevisionDirect('P',revision('DENIED'))).ok,false);
  assert.equal(h.requests.some(r=>r.method==='POST'),false);
});

test('already loaded archives and pending saves are isolated across company and support contexts',async()=>{
  const h=harness();
  const context={companyId:'one',email:'owner@example.test'};
  h.window.CWSCompany={get:()=>context};
  const ids=()=>h.window.CWS.gantt.getProjectGantt('P').revisions.map(x=>x.id);
  await h.window.CWS_RevisionBridge.hydrate();
  assert.ok(ids().includes('REMOTE'));
  context.supportSession={id:'support'};
  assert.equal(ids().includes('REMOTE'),false);
  assert.equal(h.window.CWS_RevisionBridge.canPublish(),false);
  context.supportSession=null;
  let resolveSave;
  h.setFetch(()=>new Promise(resolve=>{resolveSave=resolve;}));
  const pending=h.window.CWS_SaveRevisionDirect('P',revision('NEW'));
  context.companyId='two';
  resolveSave({ok:true,json:async()=>({ok:true,revNo:'R2'})});
  await pending;
  assert.equal(ids().includes('REMOTE'),false);
  assert.equal(ids().includes('NEW'),false);
  assert.equal((await h.window.CWS_RevisionBridge.runAction('view','P','REMOTE',h.doc)).ok,false);
});
