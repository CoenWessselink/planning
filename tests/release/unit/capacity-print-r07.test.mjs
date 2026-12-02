import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const plain=value=>JSON.parse(JSON.stringify(value));
function fixture(){
  return {
    settings:{tables:{departments:[{id:'D1',name:'Productie'},{id:'D2',name:'Montage'},{id:'D3',name:'Engineering'}],employees:[
      {id:'E1',dept:'D1',ma:8,di:8,wo:8,do:8,vr:8},{id:'E2',dept:'D2',ma:8,di:8,wo:8,do:8,vr:8},
      {id:'E3',dept:'D3',ma:8,di:8,wo:8,do:8,vr:8}
    ]}},
    projects:{order:['P1','P2','P3'],byId:{
      P1:{id:'P1',name:'Hal',nr:'TEST-101',status:'Ingepland',deptHours:{Productie:400}},
      P2:{id:'P2',name:'Uitbreiding',nr:'TEST-102',status:'Ingepland'},
      P3:{id:'P3',name:'Afgerond werk',status:'Gereed'}
    },deptHours:[]},resources:{order:[],byId:{}},
    gantt:{sourcesByDay:{
      '2026-12-01':{Productie:[{projectId:'P1',taskId:'T1',hours:50},{projectId:'P3',taskId:'T3',hours:7}],Montage:[{projectId:'P2',taskId:'T2',hours:12}],Engineering:[{projectId:'P2',taskId:'T4',hours:40}]},
      '2026-12-07':{Productie:[{projectId:'P1',taskId:'T1',hours:80}]}
    },hoursByDay:{}},planningAssignments:[]
  };
}
function harness(preferences={mode:'week',anchor:'2026-11-30',weeks:1,status:'Ingepland',dept:''}){
  const state=fixture();
  const window={CWS:{getState:()=>state,getCurrentUser:()=>({name:'Tester'})},CWS_CapacityR02:{getPreferences:()=>plain(preferences)},location:{origin:'https://planning.example.test'},addEventListener(){}};
  const context=vm.createContext({window,document:{querySelector(){return null;}},console,Date,Map,Set,Math,URL,structuredClone});
  for(const file of ['capacity-r02-model.js','capacity_print_tasche_a3_v161_core.js'])vm.runInContext(fs.readFileSync(new URL('../../../js/core/'+file,import.meta.url),'utf8'),context);
  return {state,preferences,model:window.CWS_CapacityModel,print:window.CWS_CapacityPrintTascheA3};
}

test('current capacity print has the exact screen period, department and status scope without saving or changing source',()=>{
  const h=harness(),before=JSON.stringify(h.state);
  const screen=h.model.build(h.state,h.preferences),output=h.print.buildPrintModel({range:'current'});
  assert.equal(output.period.startDate,'2026-11-30');assert.equal(output.period.endDate,'2026-12-06');
  assert.equal(output.grandTotals.plannedTotal,182);assert.equal(output.grandTotals.availableTotal,400);
  assert.equal(output.grandTotals.overTekortTotal,218);
  assert.equal(output.grandTotals.plannedTotal,screen.projectTotals.needed);assert.equal(output.grandTotals.availableTotal,screen.projectTotals.available);
  assert.equal(screen.plannedTotal,102);assert.equal(screen.availableTotal,120,'personnel capacity is retained separately from the project budget');
  assert.equal(Object.values(output.grandTotals.weeks).reduce((sum,hours)=>sum+hours,0),102,'date columns retain the exact visible period, while fixed totals include the later 80 hours');
  assert.deepEqual(plain(output.period.weeks.map(w=>[w.key,w.startDate,w.endDate])),plain(screen.columns.map(c=>[c.key,c.start,c.end])));
  assert.equal(output.selectedDepartments.flatMap(d=>d.projects).some(p=>p.id==='P3'),false);
  const filtered=h.print.buildPrintModel({range:'current',selectedDept:'D1'});
  assert.equal(filtered.selectedDepartments.length,1);assert.equal(filtered.grandTotals.availableTotal,400);assert.equal(filtered.grandTotals.plannedTotal,130);assert.equal(filtered.grandTotals.overTekortTotal,270);
  assert.equal(Object.values(filtered.grandTotals.weeks).reduce((sum,hours)=>sum+hours,0),50);
  assert.equal(JSON.stringify(h.state),before);
});

test('all department period summaries precede project rows; capacity and need are neutral, deficits red, positive balances green and zero neutral',()=>{
  const h=harness();h.state.projects.byId.P1.deptHours.Productie=100;h.state.projects.byId.P2.deptHours={Montage:40,Engineering:40};
  const output=h.print.buildPrintModel({range:'current'}),html=h.print.renderHtml(output);
  assert.ok(html.indexOf('class="summary"')<html.indexOf('class="details"'));
  assert.ok(html.lastIndexOf('data-summary-department=')<html.indexOf('data-project-id='));
  assert.doesNotMatch(html,/<tfoot|class="total-row"/);
  for(const [department,capacity,needed,difference] of [['PRODUCTIE',40,50,-10],['MONTAGE',40,12,28],['ENGINEERING',40,40,0]]){
    for(const [metric,value,color] of [['capacity',capacity,''],['needed',needed,''],['difference',difference,difference<0?'neg':difference>0?'pos':'']]){
      const row=html.match(new RegExp('<tr[^>]*data-summary-department="'+department+'" data-capacity-metric="'+metric+'"[\\s\\S]*?<\\/tr>'))?.[0];assert.ok(row,department+' '+metric);
      assert.match(row,new RegExp('<td class="metric(?: '+color+')?">'+value+'<\\/td>'));
      if(metric!=='difference'||difference===0)assert.doesNotMatch(row,/class="[^"]*\b(?:pos|neg)\b/);
    }
  }
  const production=output.selectedDepartments.find(d=>d.name==='Productie');assert.equal(production.totals.availableTotal,100);assert.equal(production.totals.plannedTotal,130);assert.equal(production.totals.overTekortTotal,-30,'whole-project budget remains distinct from the period capacity summary');
  assert.match(html,/metric\.neg[^}]*#b91c1c/);assert.match(html,/metric\.pos[^}]*#047857/);
  assert.match(html,/Capaciteit = beschikbare afdelingsuren volgens medewerkers, kalender en eventuele dagcorrecties/);assert.match(html,/Benodigd = ingevulde planninguren binnen dezelfde datumkolom/);
});

test('day and month output preserve shared buckets and totals instead of rebuilding weekly demand',()=>{
  for(const mode of ['day','month']){
    const h=harness({mode,anchor:'2026-12-01',weeks:8,status:'Alle',dept:'Productie'});
    const screen=h.model.build(h.state,h.preferences),output=h.print.buildPrintModel({range:'current'}),html=h.print.renderHtml(output);
    assert.equal(output.period.mode,mode);assert.equal(output.period.startDate,screen.start);assert.equal(output.period.endDate,screen.end);
    assert.equal(output.grandTotals.plannedTotal,screen.projectTotals.needed);assert.equal(output.grandTotals.availableTotal,screen.projectTotals.available);
    assert.deepEqual(plain(output.period.weeks.map(w=>w.key)),plain(screen.columns.map(c=>c.key)));
    assert.deepEqual(plain(output.grandTotals.weeks),Object.fromEntries(screen.columns.map((column,index)=>[column.key,screen.totalDemand[index]])));
    assert.match(html,/Datumkolommen tonen de benodigde uren in de gekozen periode/);assert.doesNotMatch(html,/BESCHIKBAAR PER/);
  }
});

test('printing retains an empty selected department and exact shared totals at every scale for one date range',()=>{
  const h=harness();
  h.state.settings.tables.departments.push({id:'D4',name:'Werkvoorbereiding'});
  const empty=h.print.buildPrintModel({range:'current',selectedDept:'D4'});
  assert.equal(empty.selectedDepartments.length,1);assert.equal(empty.grandTotals.plannedTotal,0);assert.equal(empty.grandTotals.availableTotal,0);
  assert.match(h.print.renderHtml(empty),/data-summary-department="WERKVOORBEREIDING"/);
  for(const mode of ['day','week','month']){
    const options={range:'current',mode,start:'2026-12-01',end:'2027-01-31',status:'Alle'};
    const output=h.print.buildPrintModel(options),screen=h.model.build(h.state,{...h.preferences,...options});
    assert.equal(output.period.startDate,'2026-12-01');assert.equal(output.period.endDate,'2027-01-31');
    assert.equal(output.grandTotals.plannedTotal,screen.projectTotals.needed);assert.equal(output.grandTotals.availableTotal,screen.projectTotals.available);
    assert.deepEqual(plain(output.grandTotals.weeks),Object.fromEntries(screen.columns.map((column,index)=>[column.key,screen.totalDemand[index]])));
  }
});

test('department totals use source aggregation and do not accumulate project rounding differences',()=>{
  const h=harness();
  h.state.projects.byId.P3.status='Ingepland';
  h.state.gantt.sourcesByDay={'2026-12-01':{Productie:['P1','P2','P3'].map(projectId=>({projectId,taskId:projectId,hours:0.334}))}};
  const output=h.print.buildPrintModel({range:'current'}),screen=h.model.build(h.state,h.preferences);
  assert.equal(screen.plannedTotal,1);assert.equal(output.grandTotals.plannedTotal,1);
  assert.equal(output.selectedDepartments.find(d=>d.name==='Productie').totals.plannedTotal,1);
});

test('full-range source totals stay identical across scales when daily allocations have fractional cents',()=>{
  const h=harness(),dates=['2026-12-01','2026-12-07','2026-12-14'];
  h.state.gantt.sourcesByDay=Object.fromEntries(dates.map(date=>[date,{
    Productie:['P1','P2','missing'].map(projectId=>({projectId,taskId:projectId,hours:0.334})),
    Montage:[{projectId:'P1',taskId:'montage',hours:0.334}]
  }]));
  const before=JSON.stringify(h.state);
  for(const mode of ['day','week','month']){
    const options={range:'current',start:'2026-12-01',end:'2026-12-31',status:'Alle',mode};
    const screen=h.model.build(h.state,options),output=h.print.buildPrintModel(options);
    assert.equal(screen.plannedTotal,4.01);assert.equal(output.grandTotals.plannedTotal,4.01);
    assert.equal(screen.demandTotal('P1'),2);assert.equal(screen.demandTotal('P1','D1'),1);
    assert.equal(screen.departmentTotals.find(d=>d.id==='D1').planned,3.01);
    const production=output.selectedDepartments.find(d=>d.name==='Productie');
    assert.equal(production.totals.plannedTotal,3.01);
    assert.equal(production.projects.find(p=>p.id==='P1').plannedTotal,1);
    assert.equal(production.projects.find(p=>p.unlinked).plannedTotal,1);
    assert.equal(output.grandTotals.overTekortTotal,screen.projectTotals.remaining);
  }
  assert.equal(JSON.stringify(h.state),before);
});

test('printing includes all project rows regardless of the visible or collapsed screen',()=>{
  const h=harness({mode:'week',anchor:'2026-11-30',weeks:1,status:'Alle',dept:'Productie',showProjects:false,open:{}});
  for(let n=0;n<120;n++){
    const id='Extra'+n;h.state.projects.order.push(id);h.state.projects.byId[id]={id,name:'Extra '+n,status:'Ingepland'};
    h.state.gantt.sourcesByDay['2026-12-01'].Productie.push({projectId:id,taskId:'T'+n,hours:1});
  }
  const output=h.print.buildPrintModel({range:'current'}),html=h.print.renderHtml(output);
  assert.equal((html.match(/data-project-id=/g)||[]).length,122);assert.match(html,/data-project-id="Extra119"/);
  const summaryHtml=h.print.renderHtml(h.print.buildPrintModel({range:'current',detail:'summary'}));
  assert.doesNotMatch(summaryHtml,/data-project-id=|class="details"/);assert.match(summaryHtml,/data-summary-department="PRODUCTIE"/);
});

test('A4 splits wide period columns without losing buckets or changing full-period totals; A3 standard remains 29 weeks',()=>{
  const h=harness(),a3=h.print.buildPrintModel({range:'standard29',today:'2026-12-01',status:'Alle'});
  const a4=h.print.buildPrintModel({range:'standard29',today:'2026-12-01',status:'Alle',paper:'A4'});
  assert.equal(a3.period.weeks.length,29);assert.equal(a3.period.startDate,'2026-11-09');assert.equal(a3.period.endDate,'2027-05-30');
  assert.deepEqual(plain(a4.grandTotals),plain(a3.grandTotals));
  const html=h.print.renderHtml(a4);
  assert.match(html,/@page\{size:A4 landscape/);assert.equal((html.match(/data-print-part=/g)||[]).length,3);
  assert.match(html,/Periodekolommen 21–29 van 29/);assert.doesNotMatch(html,/1 van 1/);
  assert.equal((h.print.renderHtml(a3).match(/data-print-part=/g)||[]).length,1);
});
