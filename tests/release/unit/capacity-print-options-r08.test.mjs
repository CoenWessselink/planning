import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const read=file=>fs.readFileSync(new URL('../../../'+file,import.meta.url),'utf8');
function harness(){
  const state={settings:{tables:{departments:[{id:'D1',name:'Productie'},{id:'D2',name:'Montage'},{id:'D3',name:'Werkvoorbereiding'}],employees:[{id:'E1',dept:'D1',ma:8,di:8,wo:8,do:8,vr:8},{id:'E2',dept:'D2',ma:4,di:4,wo:4,do:4,vr:4}]}},projects:{order:['P1','P2','P3'],byId:{P1:{id:'P1',name:'Hal',status:'Ingepland'},P2:{id:'P2',name:'Montage',status:'Ingepland'},P3:{id:'P3',name:'Afgerond',status:'Gereed'}},deptHours:[{projectId:'P1',deptId:'D1',hours:120},{projectId:'P2',deptId:'D2',hours:20},{projectId:'P3',deptId:'D1',hours:7}]},resources:{order:[],byId:{}},gantt:{sourcesByDay:{'2026-12-01':{Productie:[{projectId:'P1',taskId:'T1',hours:50},{projectId:'P3',taskId:'T3',hours:7}],Montage:[{projectId:'P2',taskId:'T2',hours:12}]},'2026-12-07':{Productie:[{projectId:'P1',taskId:'T1',hours:80}]}},hoursByDay:{}},planningAssignments:[]};
  const pref={mode:'day',anchor:'2026-11-30',weeks:8,status:'Ingepland',dept:'Productie'},configs=[];
  const window={CWS:{getState:()=>state,getCurrentUser:()=>({name:'Tester'}),setState(){throw new Error('Afdrukken mag geen gegevens opslaan');},setUi(){throw new Error('Afdrukken mag de schermfilters niet wijzigen');}},CWS_CapacityR02:{getPreferences:()=>structuredClone(pref)},UI:{openPrintPreview:async config=>{configs.push(config);return config;}},location:{origin:'https://planning.example.test'},addEventListener(){}};
  const context=vm.createContext({window,document:{querySelector(){return null;}},console,Date,Map,Set,Math,URL,structuredClone});
  for(const file of ['capacity-r02-model.js','capacity_print_tasche_a3_v161_core.js'])vm.runInContext(read('js/core/'+file),context);
  const printer=window.CWS_CapacityPrintTascheA3;printer.resolveLogoDataUrl=async()=>'';
  // Match the controller's initial closure state: no inline edit is open.
  Object.assign(context,{inlineEdit:null,pref,model:window.CWS_CapacityModel.build(state,pref),st:()=>state,today:()=> '2026-12-01',deptLabel:value=>{const d=window.CWS_CapacityModel.departments(state);return d.list.find(row=>row.id===d.canonical(value))?.label||"Zonder afdeling";},datesLabel:(a,b)=>`${a} – ${b}`,fmt:value=>Number(value).toLocaleString('nl-NL',{maximumFractionDigits:2}),toast:message=>{throw new Error(message);}});
  const source=read('js/core/capacity_r02.js'),start=source.indexOf('  function showPrint(){'),end=source.indexOf('  function bind(){',start);assert.ok(start>=0&&end>start);vm.runInContext(source.slice(start,end),context);
  return {state,pref,printer,configs,open:()=>vm.runInContext('showPrint()',context)};
}

test('capacity preview uses actual fixed 29-week dates and disables an incompatible day scale',async()=>{
  const h=harness(),config=await h.open(),byKey=key=>config.fields.find(field=>field.key===key);
  assert.equal(config.defaults.selectedDept,'D1');assert.equal(config.defaults.mode,'day');assert.equal(config.defaults.range,'current');
  for(const key of ['selectedDept','status','range','start','end','mode'])assert.equal(byKey(key).persist,false,key);
  assert.equal(byKey('mode').visibleWhen({range:'standard29'}),false);assert.equal(byKey('mode').disabledWhen({range:'standard29'}),true);assert.equal(byKey('mode').visibleWhen({range:'custom'}),true);assert.match(byKey('range').help({range:'standard29'}),/29 weekkolommen/);
  const result=await config.render({...config.defaults,range:'standard29',mode:'day'});
  assert.match(result.description,/2026-11-09 – 2027-05-30/);assert.match(result.description,/Week · 29 weken/);assert.doesNotMatch(result.description,/2026-11-30 – 2026-12-13|Dag/);
  assert.match(result.html,/<td>Periode<\/td><td>09-11-2026 t\/m 30-05-2027<\/td>/);assert.match(result.html,/<td>Weergave<\/td><td>Week · A3 liggend<\/td>/);assert.match(result.html,/Benodigd<br>hele planning/);assert.doesNotMatch(result.html,/BESCHIKBAAR PER DAG|BESCHIKBAAR PER WEEK/);
});

test('capacity department and project-status options apply to output totals without changing screen selection or state',async()=>{
  const h=harness(),before=JSON.stringify(h.state),preferences=JSON.stringify(h.pref),config=await h.open();
  assert.deepEqual(Array.from(config.fields.find(f=>f.key==='selectedDept').options,o=>o.value),['','D1','D2','D3']);
  const montage=await config.render({...config.defaults,selectedDept:'D2'});assert.match(montage.description,/Montage · status Ingepland/);assert.match(montage.summary,/Capaciteit 40 u · Benodigd 12 u · Verschil 28 u/);assert.match(montage.html,/<td>Afdeling<\/td><td>Montage<\/td>/);assert.doesNotMatch(montage.html,/data-summary-department="PRODUCTIE"/);
  const all=await config.render({...config.defaults,selectedDept:'',status:'Alle'});assert.match(all.description,/Alle afdelingen · status Ingepland/);assert.match(all.summary,/Capaciteit 120 u · Benodigd 142 u · Verschil -22 u/);assert.match(all.html,/data-summary-department="PRODUCTIE"/);assert.match(all.html,/data-summary-department="MONTAGE"/);
  const empty=await config.render({...config.defaults,range:'standard29',selectedDept:'D3'});assert.match(empty.html,/<td>Afdeling<\/td><td>Werkvoorbereiding<\/td>/);assert.match(empty.summary,/Capaciteit 0 u · Benodigd 0 u · Verschil 0 u/);
  assert.equal(JSON.stringify(h.state),before);assert.equal(JSON.stringify(h.pref),preferences);
});

test('custom inclusive capacity dates keep identical totals across scales and reject incomplete or reversed dates',async()=>{
  const h=harness(),config=await h.open();
  for(const mode of ['day','week','month']){
    const options={...config.defaults,range:'custom',start:'2026-12-02',end:'2026-12-07',mode},model=h.printer.buildPrintModel(options),result=await config.render(options);
    assert.equal(model.period.range,'custom');assert.equal(model.period.startDate,'2026-12-02');assert.equal(model.period.endDate,'2026-12-07');assert.equal(model.grandTotals.plannedTotal,130);assert.equal(model.grandTotals.availableTotal,120);assert.equal(Object.values(model.grandTotals.weeks).reduce((a,b)=>a+b,0),80);assert.match(result.summary,/Capaciteit 32 u · Benodigd 80 u · Verschil -48 u/);assert.match(result.description,/2026-12-02 – 2026-12-07/);
  }
  for(const overrides of [{start:'',end:''},{start:'2026-12-07',end:'2026-12-02'},{start:'2026-02-30',end:'2026-03-01'}])await assert.rejects(config.render({...config.defaults,range:'custom',...overrides}),/geldige begin- en einddatum/);
  assert.throws(()=>h.printer.buildPrintModel({range:'custom'}),/geldige begin- en einddatum/);
});

test('open capacity preview retains its source snapshot and original current range after changing print-only dates',async()=>{
  const h=harness(),config=await h.open();
  h.state.gantt.sourcesByDay['2026-12-01'].Productie[0].hours=999;h.pref.dept='Montage';h.pref.mode='week';h.printer.mockToday='2027-01-15';
  const current=await config.render({...config.defaults,range:'current',start:'2027-02-01',end:'2027-02-28'});
  assert.match(current.description,/2026-11-30 – 2026-12-13/);assert.match(current.description,/Productie · status Ingepland/);assert.match(current.summary,/Benodigd 130 u/);assert.doesNotMatch(current.summary,/1.079/);
  const standard=await config.render({...config.defaults,range:'standard29'});assert.match(standard.description,/2026-11-09 – 2027-05-30/);assert.match(standard.summary,/Benodigd 130 u/);
});
