import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const source=fs.readFileSync(new URL('../../../js/core/store.js',import.meta.url),'utf8');
const start=source.indexOf('  const deptNorm ='),end=source.indexOf('  const updateDepartmentRows =',start);
assert.ok(start>=0&&end>start,'exercise the real central department catalog');
function api(state){
  const context=vm.createContext({state,window:{},colorHex:value=>value,CWS_COLOR_MAP:{blue:'#176be8',green:'#16a34a'}});
  vm.runInContext(source.slice(start,end)+';this.api={list:departmentList,resolve:resolveDepartment,displayId:departmentDisplayId,isActive:departmentIsActive,isDeleted:departmentIsDeleted,label:departmentLabel,color:departmentColor}',context);
  return context.api;
}
const plain=value=>JSON.parse(JSON.stringify(value));
function fixture(){return {
  settings:{departmentAuthorityVersion:1,tables:{departments:[{id:'PR',name:'Productie',code:'PROD',color:'#16a34a'},{id:'EN',name:'Engineering',code:'ENG',active:true},{id:'OFF',name:'Tijdelijk',active:'nee'},{id:'OLD',name:'Oude montage',code:'MONT'}]},deletedDepartments:[{id:'OLD',name:'Oude montage',code:'MONT'}]},
  departments:{order:['OLD','PR','GHOST'],byId:{OLD:{id:'OLD',name:'Oude montage'},PR:{id:'PR',name:'Verouderde naam'},GHOST:{id:'GHOST',name:'Nieuwe fase (verwijderd)'}}},
  resources:{order:['R'],byId:{R:{id:'R',dept:'OLD'}}},projects:{deptHours:[{projectId:'P',deptId:'OLD',hours:42}]},
  ganttV2:{byProject:{P:{rows:[{id:'T',department:'OLD',hours:42}]}}}
};}

test('active Settings catalog excludes tombstones, inactive rows and stale derived masters without mutating source records',()=>{
  const state=fixture(),before=JSON.stringify(state),d=api(state);
  assert.deepEqual(plain(d.list().map(({id,name})=>({id,name}))),[{id:'PR',name:'Productie'},{id:'EN',name:'Engineering'}]);
  assert.equal(d.label('PR'),'Productie');assert.equal(d.resolve('  prod '),'PR');assert.equal(d.resolve('engineering'),'EN');
  assert.equal(JSON.stringify(state),before);assert.equal(state.projects.deptHours[0].hours,42);assert.equal(state.ganttV2.byProject.P.rows[0].department,'OLD');
});

test('deleted and unknown references have one neutral display while their identity is retained for stored hours',()=>{
  const state=fixture(),d=api(state);
  for(const reference of ['OLD','Oude montage','MONT','OFF','GHOST','unconfigured','']){
    assert.equal(d.resolve(reference),null,reference);assert.equal(d.displayId(reference),'',reference);assert.equal(d.isActive(reference),false,reference);
    assert.equal(d.label(reference),'Zonder afdeling',reference);assert.equal(d.color(reference),'#64748b',reference);
  }
  for(const reference of ['OLD','oude montage','mont'])assert.equal(d.isDeleted(reference),true,reference);
  assert.equal(d.isDeleted('unknown'),false);assert.equal(d.color('PROD'),'#16a34a');assert.equal(d.displayId('PROD'),'PR');
});

test('frozen raw snapshots resolve active IDs, names and codes without a derived department map',()=>{
  const state=fixture();delete state.departments;
  const before=JSON.stringify(state),d=api(state);
  for(const reference of ['PR','Productie','PROD'])assert.equal(d.label(reference),'Productie');
  assert.deepEqual(plain(d.list().map(row=>row.id)),['PR','EN']);assert.equal(JSON.stringify(state),before);
});

test('an authoritative empty master stays empty while actual legacy masters remain readable',()=>{
  const state=fixture(),d=api(state);state.settings.tables.departments=[];
  assert.deepEqual(plain(d.list()),[]);delete state.settings.tables.departments;assert.deepEqual(plain(d.list()),[]);
  delete state.settings.departmentAuthorityVersion;state.settings.tables.afdelingen=[{id:'LEGACY',Afdeling:'Bestaande afdeling',Code:'LEG'}];
  assert.deepEqual(plain(d.list().map(row=>row.id)),['LEGACY']);assert.equal(d.resolve('LEG'),'LEGACY');
  delete state.settings.tables.afdelingen;assert.equal(d.resolve('PR'),'PR');assert.equal(d.resolve('OLD'),null);
});

test('active aliases win over an old deleted code and ambiguous aliases do not select an arbitrary department',()=>{
  const state=fixture();state.settings.tables.departments.push({id:'NEW',name:'Nieuwe montage',code:'MONT'},{id:'OTHER',name:'Anders',code:'ENG'});
  const d=api(state);assert.equal(d.resolve('MONT'),'NEW');assert.equal(d.isDeleted('MONT'),false);assert.equal(d.label('MONT'),'Nieuwe montage');
  assert.equal(d.resolve('ENG'),null);assert.equal(d.resolve('EN'),'EN');assert.equal(d.resolve('Engineering'),'EN');
});

test('global search offers active departments and renders historical task/resource references neutrally',()=>{
  const state=fixture();state.projects={order:['P'],byId:{P:{id:'P',name:'Project'}}};
  state.ganttV2.byProject.P.rows[0].name='Bestaande taak';state.gantt={sourcesByDay:{'2026-12-01':{'Oude montage':[{projectId:'P',taskId:'T',hours:42}]}}};
  const window={CWS:{getState:()=>state,departments:api(state)}};
  vm.runInNewContext(fs.readFileSync(new URL('../../../js/core/global_search.js',import.meta.url),'utf8'),{window,document:{getElementById:()=>null},console,setTimeout,clearTimeout,AbortController,URL,Date,Map,Set,WeakSet});
  const results=plain(window.CWS_GlobalSearch.buildResults(''));
  assert.deepEqual(results.filter(row=>row.type==='department').map(row=>row.dept),['EN','PR']);
  assert.ok(results.some(row=>row.type==='task'&&row.meta.includes('Zonder afdeling')));
  assert.ok(results.some(row=>row.type==='resource'&&row.meta.includes('Zonder afdeling')));
  assert.equal(results.some(row=>/Oude montage|verwijderd/.test(row.label+' '+row.meta)),false);
  assert.equal(window.CWS_GlobalSearch.buildResults('Oude montage').length,0);
});

test('planboard groups active aliases and multiple retired departments without dropping any assignments',()=>{
  const state=fixture(),assignments=[{id:'one',departmentId:'OLD'},{id:'two',departmentId:'another-retired'},{id:'three',departmentId:'PROD'},{id:'four',departmentId:'PR'},{id:'employee',departmentId:'OLD',employeeIds:['R']}];
  const page=fs.readFileSync(new URL('../../../layers/laag8_planbord.html',import.meta.url),'utf8'),start=page.indexOf('  function assignedForRow('),end=page.indexOf('  function filteredPlanRows(',start);
  const context=vm.createContext({CWS:{getState:()=>state,departments:api(state)},CP:{weekAssignments:()=>assignments}});
  vm.runInContext(page.slice(start,end)+';this.get=assignedForRow;',context);
  assert.deepEqual(plain(context.get({isDept:true,dept:''}).map(row=>row.id)),['one','two']);
  assert.deepEqual(plain(context.get({isDept:true,dept:'PR'}).map(row=>row.id)),['three','four']);
  assert.deepEqual(plain(context.get({id:'R'}).map(row=>row.id)),['employee']);
  assert.equal(assignments[0].departmentId,'OLD');assert.equal(assignments[1].departmentId,'another-retired');
});
