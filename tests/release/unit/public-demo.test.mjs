import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';
import {browserStoreHarness} from '../helpers/browser-store-vm.mjs';
import {DEMO_SECTORS, isDemoSector} from '../../../demo/functions/_demo_core.js';

const source=file=>fs.readFileSync(new URL('../../../'+file,import.meta.url),'utf8');
const fixtureWindow={};vm.runInNewContext(source('js/demo/fixtures.js'),{window:fixtureWindow,Date,Intl,Object});
const fixtures=fixtureWindow.CWSDemoFixtures,at=new Date('2026-12-02T12:00:00Z');
const create=sector=>JSON.parse(JSON.stringify(fixtures.create(sector,at)));
function storage(){
  const result={};Object.defineProperties(result,{getItem:{value:key=>Object.hasOwn(result,key)?result[key]:null},setItem:{value:(key,value)=>{result[key]=String(value);}},removeItem:{value:key=>{delete result[key];}},key:{value:index=>Object.keys(result)[index]},length:{get:()=>Object.keys(result).length}});return result;
}
async function publicStore(shared,id,sector){
  const location={href:'https://demo.example.test/app/',origin:'https://demo.example.test',hostname:'demo.example.test',protocol:'https:',search:''};
  const contextValue={companyId:`demo-${id}-${sector}`,email:'demo@example.invalid',company:{name:fixtures.sectors[sector].company,role:'admin',moduleIds:['*']},demoSession:id,demoSector:sector};
  const window={location,frames:[],addEventListener(){},CWS:{},CWSCompany:{get:()=>contextValue},CWSDemo:{isActive:()=>true,getSession:()=>({id}),getSector:()=>sector,storagePrefix:()=>`cws.public-demo.v1:${id}:${sector}:`,fixture:()=>create(sector)}};
  const document={addEventListener(){},querySelectorAll(){return[];}};
  const ctx=vm.createContext({window,location,document,localStorage:shared,sessionStorage:storage(),console,URL,URLSearchParams,Date,Map,Set,Math,structuredClone,TextEncoder,TextDecoder,performance,setTimeout(){return 1;},clearTimeout(){}});
  for(const name of ['project_status_model.js','project_lifecycle_model.js'])vm.runInContext(source('js/core/'+name),ctx);
  window.CWS_ProjectStatusModel=ctx.CWS_ProjectStatusModel;window.CWS_ProjectLifecycleModel=ctx.CWS_ProjectLifecycleModel;
  vm.runInContext(source('js/core/store.js'),ctx);window.CWS.configurePublicDemo(contextValue);await window.CWS.init();return window.CWS;
}

test('all eleven sector examples use valid current planning data and the real capacity calculations',async()=>{
  for(const sector of Object.keys(fixtures.sectors)){
    const raw=create(sector),{CWS,state,M}=await browserStoreHarness(raw);
    assert.equal(raw.projects.order.length,3);assert.equal(raw.settings.tables.departments.length,4);assert.equal(raw.settings.tables.employees.length,8);
    assert.equal(raw.meta.demoAnchor,'2026-11-30');assert.deepEqual(raw.ui.week,{year:2026,week:49});
    assert.equal(CWS.validateState(state).valid,true);
    const total=raw.projects.order.reduce((sum,id)=>sum+raw.projects.byId[id].needHours,0);
    const calculated=Object.values(state.gantt.hoursByDay).flatMap(day=>Object.values(day)).reduce((sum,n)=>sum+Number(n),0);
    assert.ok(Math.abs(calculated-total)<0.0001,'task-day allocation preserves the project-hour total within rounding precision');
    const model=M.build(state,{mode:'week',start:'2026-11-02',end:'2027-04-04',status:'Alle',dept:''});
    assert.equal(model.projectTotals.available,total);assert.ok(model.plannedTotal>=total);assert.ok(model.availableTotal>0);
    for(const gantt of Object.values(raw.ganttV2.byProject)){
      assert.equal(gantt.rows.filter(row=>row.milestone).length,1);
      for(const row of gantt.rows.filter(row=>row.type==='task')){
        const scheduled=gantt.sched[row.id];assert.ok(scheduled);
        assert.ok(![0,6].includes(new Date(scheduled.start+'T12:00:00Z').getUTCDay()));
        assert.ok(![0,6].includes(new Date(scheduled.end+'T12:00:00Z').getUTCDay()));
      }
    }
    assert.doesNotMatch(JSON.stringify(raw),/Tasche|WeldInspectPro|@taschestaalbouw/i);
  }
});

test('frontend and secure gateway expose exactly the same eleven recognizable branches',()=>{
  const expected=['staalbouwer','aannemer','projectontwikkelaar','installateur','machinebouwer','interieurbouwer','prefab','dak-gevel','infra','engineering','onderhoud'];
  assert.deepEqual(Object.keys(fixtures.sectors),expected);
  assert.deepEqual(DEMO_SECTORS.map(({id})=>id),expected);
  for(const {id,name} of DEMO_SECTORS){
    const example=fixtures.sectors[id];assert.equal(example.name,name);assert.equal(isDemoSector(id),true);
    assert.equal(new Set(example.projects).size,3);assert.equal(new Set(example.departments).size,4);
    assert.equal(example.tasks.length,4);assert.equal(example.hours.length,4);assert.equal(example.durations.length,4);
    assert.ok(['bouw','maak','techniek'].includes(example.group));
  }
  assert.equal(new Set(Object.values(fixtures.sectors).flatMap(config=>config.projects)).size,33);
  assert.equal(new Set(Object.values(fixtures.sectors).map(config=>config.tasks.join('|'))).size,11);
  for(const unknown of ['toString','constructor','__proto__','onbekend','INSTALLATEUR','../app',null]){
    assert.equal(isDemoSector(unknown),false);assert.throws(()=>fixtures.create(unknown,at),/geldige demo/);
  }
});

test('sector dates move with the current week and reject unknown sectors',()=>{
  const january=fixtures.create('aannemer',new Date('2027-01-05T12:00:00Z'));
  assert.equal(january.meta.demoAnchor,'2027-01-04');assert.deepEqual(JSON.parse(JSON.stringify(january.ui.week)),{year:2027,week:1});
  for(const sector of Object.keys(fixtures.sectors))assert.equal(fixtures.create(sector,new Date('2027-01-05T12:00:00Z')).meta.demoAnchor,'2027-01-04');
  assert.throws(()=>fixtures.create('onbekend',at),/geldige demo/);
});

test('demo edits survive a reload and sector switch, but never cross visitor sessions; reset affects one sector',async()=>{
  const shared=storage(),a=await publicStore(shared,'visitor-a','staalbouwer');
  a.setState(state=>{state.projects.byId[state.projects.order[0]].name='Eigen wijziging A';return state;},{userAction:true,reason:'demo-edit'});assert.equal(await a.persistNow(),true);
  const reloaded=await publicStore(shared,'visitor-a','staalbouwer');assert.equal(reloaded.getState().projects.byId['ST-DEMO-1'].name,'Eigen wijziging A');
  const otherSector=await publicStore(shared,'visitor-a','aannemer');otherSector.setState(state=>{state.projects.byId['BO-DEMO-1'].name='Eigen wijziging bouw';return state;},{userAction:true,reason:'demo-edit'});await otherSector.persistNow();
  const b=await publicStore(shared,'visitor-b','staalbouwer');assert.equal(b.getState().projects.byId['ST-DEMO-1'].name,'Bedrijfshal Noord');
  const switchedBack=await publicStore(shared,'visitor-a','staalbouwer');assert.equal(switchedBack.getState().projects.byId['ST-DEMO-1'].name,'Eigen wijziging A');assert.equal(switchedBack.resetPublicDemo(),true);
  assert.equal(switchedBack.getState().projects.byId['ST-DEMO-1'].name,'Bedrijfshal Noord');
  assert.equal((await publicStore(shared,'visitor-a','aannemer')).getState().projects.byId['BO-DEMO-1'].name,'Eigen wijziging bouw');
  assert.equal((await publicStore(shared,'visitor-b','staalbouwer')).getState().projects.byId['ST-DEMO-1'].name,'Bedrijfshal Noord');
  assert.equal(switchedBack.storageStatus.mode,'local');assert.equal(switchedBack.storageStatus.stateSource,'demo');
});

test('ordinary store cannot enter the public demo without the dedicated verified runtime',async()=>{
  const {CWS}=await browserStoreHarness(create('staalbouwer'));
  assert.throws(()=>CWS.configurePublicDemo({companyId:'demo-guess',email:'demo@example.invalid',demoSession:'guess',demoSector:'staalbouwer'}),/geldige.*democontext/);
  assert.equal(CWS.resetPublicDemo(),false);
});
