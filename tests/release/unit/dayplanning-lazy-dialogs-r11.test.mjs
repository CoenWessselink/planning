import assert from 'node:assert/strict';
import test from 'node:test';
import vm from 'node:vm';
import {readFile} from 'node:fs/promises';

const source=await readFile(new URL('../../../js/core/dayplanning_commands.js',import.meta.url),'utf8');
const dialogs=await readFile(new URL('../../../js/core/dayplanning_dialogs.js',import.meta.url),'utf8');
const loader=await readFile(new URL('../../../js/core/dayplanning-dialog-loader.js',import.meta.url),'utf8');
const plain=value=>JSON.parse(JSON.stringify(value));
function commands(){
  const row={id:'A',projectId:'P',departmentId:'D',date:'2026-12-20',hours:4};
  const state={meta:{},projects:{byId:{P:{id:'P'}}},planningAssignments:[row]};
  const user={role:'admin',accessScope:'company'},identity={companyId:'C',email:'planner@example.test'};
  const calls={mutations:0,refreshes:0,staged:0},conditions={editable:true,pending:false,saved:true,valid:true};
  const store={
    getState:()=>state,getCurrentUser:()=>user,storageStatus:{mode:'api'},recovery:{isLocalTestMode:()=>false},
    hasPermission:permission=>permission==='admin_settings'?user.role==='admin':['admin','planner'].includes(user.role),
    hasPendingChanges:()=>conditions.pending,
    mutate(reason,details,update){calls.mutations++;update(state);return{ok:true};},
    async persistNow(){return conditions.saved;},
    async retryRemoteSave(reason,verify){verify(state);return conditions.saved;}
  };
  const model={
    list:st=>st.planningAssignments,
    validate:()=>conditions.valid?{ok:true}:{ok:false,errors:[{message:'Calendar changed'}]},
    applyToDraft(st,items,{removeIds}){st.planningAssignments=st.planningAssignments.filter(item=>!removeIds.includes(item.id)&&!items.some(next=>next.id===item.id)).concat(plain(items));return{ok:true};},
    reservation:(st,item)=>item,
    validDate:value=>/^\d{4}-\d{2}-\d{2}$/.test(value||''),
    addDays:(date,n)=>new Date(Date.parse(date+'T00:00:00Z')+n*86400000).toISOString().slice(0,10)
  };
  let id=0;
  const sandbox={CWS:store,CWS_DayPlanningModel:model,CWS_DayPlanningBoard:{refresh:()=>calls.refreshes++},
    CWS_InteractivePlanning:{canEditDepartment:()=>conditions.editable},CWSLocale:{t:s=>s,locale:()=> 'nl-NL'},
    parent:{CWSCompany:{get:()=>identity}},crypto:{randomUUID:()=>String(++id)},document:{}};
  sandbox.window=sandbox;vm.createContext(sandbox);vm.runInContext(source,sandbox);
  return{sandbox,api:sandbox.CWS_DayPlanningCommands,row,state,user,identity,conditions,calls};
}
test('eager guards recheck role, scope, support and current department permission',()=>{
  const env=commands(),{api,user,identity,conditions}=env;
  assert.equal(api.canRequestStaff(),true);assert.equal(api.canSimulateMove(),true);assert.equal(api.canShare([env.row]),true);
  user.role='viewer';assert.equal(api.canManage(),false);assert.equal(api.canManageEmployees(),false);assert.equal(api.canRequestStaff(),false);
  user.role='planner';user.accessScope='projects';assert.equal(api.canShare([env.row]),false);assert.equal(api.canRequestStaff(),false);
  user.accessScope='company';identity.supportSession={id:'support'};assert.equal(api.canSimulateMove(),false);assert.equal(api.canRequestStaff(),false);
  delete identity.supportSession;conditions.editable=false;assert.equal(api.canShare([env.row]),false);
});
test('copy preview stays synchronous and resets progress and release evidence without mutating its source',()=>{
  const env=commands(),original={...env.row,status:'gereed',releaseStatus:'released',actualHours:4,locked:true,
    employeeIds:['EMP'],requirements:[{id:'proof',type:'document',label:'Certificate',status:'approved'}],
    details:{deadline:'2026-12-21',checklist:[{id:'check',done:true}],dependencyIds:['old']}};
  const before=plain(original),copy=env.api.copyWork(original,'2026-12-23','NEW');
  assert.equal(typeof copy.then,'undefined');assert.equal(copy.id,'NEW');assert.equal(copy.status,'gepland');
  assert.equal(copy.releaseStatus,'concept');assert.equal(copy.actualHours,null);assert.equal(copy.locked,false);
  assert.equal(copy.requirements[0].status,'pending');assert.notEqual(copy.requirements[0].id,'proof');
  assert.equal(copy.details.deadline,'2026-12-24');assert.equal(copy.details.checklist[0].done,false);assert.deepEqual(plain(copy.details.dependencyIds),[]);
  copy.employeeIds.push('OTHER');assert.deepEqual(original,before);
});
test('eager saves keep authorization, merge validation and server-confirmation failures',async()=>{
  const env=commands(),{api,conditions,calls,row}=env;
  conditions.editable=false;await assert.rejects(api.saveItems([row]),/bewerkrechten/);assert.equal(calls.mutations,0);
  conditions.editable=true;await assert.rejects(api.saveItems([],{removeIds:['unknown']}),/bewerkrechten/);assert.equal(calls.mutations,0);
  conditions.saved=false;await assert.rejects(api.saveItems([{...row,hours:3}],{onStaged:()=>calls.staged++}),/niet centraal bevestigd/);
  assert.equal(calls.staged,1);assert.equal(calls.refreshes,0);
  conditions.saved=true;conditions.valid=false;await assert.rejects(api.saveItems([row],{compare:true}),/Calendar changed/);assert.equal(calls.refreshes,0);
  conditions.valid=true;await api.saveItems([row],{compare:true});assert.equal(calls.refreshes,1);
  vm.runInContext(dialogs,env.sandbox);
  assert.equal(env.sandbox.CWS_DayPlanningDialogs.copyWork,api.copyWork);assert.equal(env.sandbox.CWS_DayPlanningDialogs.saveItems,api.saveItems);
});

function lazy(){
  const scripts=[],calls=[],messages=[],listeners={};
  const identity={companyId:'C',email:'planner@example.test'},frame={};
  const core={canRequestStaff:()=>true,canManageEmployees:()=>true,canManage:()=>true,canSimulateMove:()=>true,canShare:()=>true,copyWork:value=>value,saveItems:async()=>true};
  const sandbox={URL,location:{origin:'https://example.test'},frameElement:frame,parent:{CWSCompany:{get:()=>identity}},
    CWS_DayPlanningCommands:core,CWSLocale:{t:s=>s,register:()=>{}},UI:{toast:message=>messages.push(message)},
    addEventListener:(name,fn)=>listeners[name]=fn,
    document:{currentScript:{src:'https://example.test/js/core/dayplanning-dialog-loader.js'},
      createElement:()=>({remove(){this.removed=true;}}),head:{appendChild:script=>scripts.push(script)}}};
  sandbox.window=sandbox;vm.createContext(sandbox);vm.runInContext('frameElement.contentWindow=window;',sandbox);vm.runInContext(loader,sandbox);
  const proxy=sandbox.CWS_DayPlanningDialogs;
  async function complete(){
    for(let i=0;i<8;i++){
      for(const script of scripts.filter(script=>!script.done&&!script.removed)){
        script.done=true;
        if(script.src.includes('/dayplanning_dialogs.js'))sandbox.CWS_DayPlanningDialogs={...core,openAssignment:(...args)=>{calls.push(args);return {opened:true};}};
        script.onload();
      }
      await Promise.resolve();
    }
  }
  return{sandbox,proxy,core,scripts,calls,messages,identity,frame,listeners,complete};
}
test('dialog commands are immediately usable while first editor actions share a load and open the latest request once',async()=>{
  const env=lazy();assert.equal(env.proxy.copyWork,env.core.copyWork);assert.equal(await env.proxy.saveItems(),true);assert.equal(env.scripts.length,0);
  const first=env.proxy.openAssignment({assignmentId:'A'}),second=env.proxy.openAssignment({assignmentId:'B'});
  await env.complete();await Promise.all([first,second]);assert.equal(env.scripts.length,3);assert.deepEqual(plain(env.calls),[[{assignmentId:'B'}]]);
});
test('a failed editor dependency remains retryable and never opens a partial dialog',async()=>{
  const env=lazy(),first=env.proxy.openAssignment({assignmentId:'A'});
  env.scripts[0].onerror();await env.complete();await first;assert.equal(env.calls.length,0);assert.match(env.messages.at(-1),/Probeer het opnieuw/);
  const second=env.proxy.openAssignment({assignmentId:'B'});await env.complete();await second;assert.deepEqual(plain(env.calls),[[{assignmentId:'B'}]]);
});
test('a late editor load cannot act in a different company or replacement frame',async()=>{
  for(const kind of ['company','frame','pagehide']){
    const env=lazy(),request=env.proxy.openAssignment({assignmentId:'A'});
    if(kind==='company')env.identity.companyId='OTHER';
    if(kind==='frame')env.frame.contentWindow={};
    if(kind==='pagehide')env.listeners.pagehide();
    await env.complete();await request;assert.equal(env.calls.length,0,kind);
  }
});
