import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const source=readFileSync(new URL('../../../js/core/project-access.js',import.meta.url),'utf8');
function harness(){
  const scripts=[],calls=[],toasts=[],identity={companyId:'one',email:'planner@example.test'},user={role:'planner',email:identity.email},state={projects:{byId:{}},ui:{}};
  const frame={addEventListener(){},contentWindow:{CWS_GanttFrameAPI:{getProjectId:()=>''}}};
  const document={getElementById:id=>id==='appFrame'?frame:null,addEventListener(){},head:{append:script=>scripts.push(script)},createElement:()=>({remove(){this.removed=true;}})};
  const window={CWSLocale:{get:()=> 'nl'},CWSCompany:{get:()=>identity},CWS:{getCurrentUser:()=>user,getState:()=>state,subscribe(){}},UI:{toast:message=>toasts.push(message)},addEventListener(){}};
  const context={window,document,URL,location:new URL('https://planning.example/index.html?app=capaciteit-dagplanning'),setTimeout:()=>1};
  vm.runInNewContext(source,context);
  function resolve(){window.CWSProjectDialogs=()=>({open:async(...args)=>{calls.push(args);return 'opened';},currentDialog:()=>null});scripts.at(-1).onload();}
  return {window,api:window.CWS_ProjectAccess,identity,user,state,frame,scripts,calls,toasts,resolve};
}

test('permission decisions and project role text are synchronous before any dialog download',()=>{
  const h=harness();assert.equal(h.scripts.length,0);assert.equal(h.window.CWSProjectText('viewer'),'Alleen bekijken');
  h.user.role='viewer';h.user.accessScope='projects';h.user.projectGrants=[{projectId:'P',role:'member',scopeKind:'own',active:true}];
  assert.equal(h.api.allowed('view_planning',{projectId:'P'}),true);assert.equal(h.api.allowed('view_planning',{projectId:'Q'}),false);assert.equal(h.api.allowed('edit_planning',{projectId:'P'}),false);
  assert.equal(h.api.grantFor('P').role,'member');assert.equal(h.api.canManage('P'),false);assert.equal(h.scripts.length,0);
  h.user.supportReadOnly=true;assert.equal(h.api.allowed('update_own_task',{projectId:'P'}),false);assert.deepEqual(Array.from(h.api.ownTaskRows('P')),[]);
});

test('explicit opens share one download and preserve each selected project and action',async()=>{
  const h=harness(),first=h.api.open('P','invite'),second=h.api.open('Q','people');
  assert.equal(h.scripts.length,1);assert.equal(h.scripts[0].src,'/js/core/project-access-dialogs.js?v=20261220-r11-speed');assert.equal(h.calls.length,0);
  h.resolve();assert.equal(await first,'opened');assert.equal(await second,'opened');assert.deepEqual(h.calls,[['P','invite'],['Q','people']]);
  await h.api.open('R','tasks');assert.equal(h.scripts.length,1);assert.deepEqual(h.calls.at(-1),['R','tasks']);
});

test('the project toolbar renders its selector and actions before dialog code is loaded',()=>{
  const h=harness(),bar={dataset:{},querySelector:()=>null,querySelectorAll:()=>[]};
  h.state.projects.byId.P={id:'P',nr:'0012',name:'Hal Noord'};h.frame.dataset={loadedApp:'projecten'};
  h.frame.contentDocument={body:{},getElementById:id=>id==='pa-frame-style'?{}:id==='pa-project-toolbar'?bar:null,querySelectorAll:()=>[]};
  h.api.refresh();
  assert.match(bar.innerHTML,/<option value="P" selected>0012 · Hal Noord<\/option>/);
  assert.match(bar.innerHTML,/data-pa-open="people"/);assert.match(bar.innerHTML,/data-pa-open="invite"/);
  assert.equal(h.window.CWSProjectText('allRoles'),'Alle rechten');assert.equal(h.scripts.length,0);
});

test('an unsuccessful download is retryable and never opens a partial dialog',async()=>{
  const h=harness(),first=h.api.open('P');h.scripts[0].onerror();await first;
  assert.equal(h.scripts[0].removed,true);assert.equal(h.calls.length,0);assert.equal(h.toasts.length,1);
  const second=h.api.open('P');assert.equal(h.scripts.length,2);h.resolve();assert.equal(await second,'opened');assert.deepEqual(h.calls,[['P','people']]);
});

test('a late download cannot open an action after company, role or support context changes',async()=>{
  for(const change of [h=>{h.identity.companyId='two';},h=>{h.user.role='viewer';},h=>{h.identity.supportSession={id:'support'};},h=>{h.user.projectGrants=[{projectId:'Q',role:'viewer'}];}]){
    const h=harness(),pending=h.api.open('P','invite');change(h);h.resolve();await pending;assert.equal(h.calls.length,0);
    await h.api.open('Q','people');assert.deepEqual(h.calls,[['Q','people']]);
  }
});

test('print renderers remain owned by their modules and are absent from unrelated shell startup',()=>{
  const read=file=>readFileSync(new URL('../../../'+file,import.meta.url),'utf8'),index=read('index.html');
  assert.doesNotMatch(index,/<script[^>]+(?:gantt_print_bws_a3_final|capacity_print_tasche_a3)\.js/);
  assert.match(read('layers/laag4_gantt.html'),/<script[^>]+gantt-r02-print\.js/);
  assert.match(read('layers/laag5_capaciteit.html'),/<script[^>]+capacity_print_tasche_a3\.js/);
  assert.match(index,/<script[^>]+print_save_guard\.js/);
});
