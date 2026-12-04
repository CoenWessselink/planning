import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const read = name => fs.readFileSync(new URL('../../../' + name, import.meta.url), 'utf8');
const plain = value => JSON.parse(JSON.stringify(value));
const addDays = (date, amount) => new Date(Date.parse(date + 'T00:00:00Z') + amount * 86400000).toISOString().slice(0, 10);
const weekStart = date => addDays(date, -((new Date(date + 'T00:00:00Z').getUTCDay() + 6) % 7));

function harness(initial = {}) {
  let state = initial, selectedCompany = 'company-a', user = {email:'own@example.test', role:'afdelingsplanner', departmentIds:['EN']};
  const active = [{id:'EN', name:'Engineering'}, {id:'PR', name:'Productie'}];
  const resolve = value => active.find(row => [row.id, row.name].some(text => text.toLowerCase() === String(value || '').toLowerCase()))?.id || '';
  const configs = [];
  const document = {currentScript:{src:'https://planning.example.test/js/core/ui.js'},body:{dataset:{module:'test-report'}},addEventListener(){},getElementById(){return null;}};
  const window = {
    location:{origin:'https://planning.example.test',href:'https://planning.example.test/report',pathname:'/report'},
    CWSCompany:{get:() => ({companyId:selectedCompany})},
    CWS:{getState:() => state, getCurrentUser:() => user, getCompanyName:() => 'Bedrijf A', getCompanyLogo:() => '',
      departments:{list:() => active, resolve, displayId:resolve, label:value => active.find(row => row.id === resolve(value))?.name || 'Zonder afdeling'}},
    CWS_PrintWorkflow:{open:config => {configs.push(config);return config;}}
  };
  window.parent = window;
  const context = vm.createContext({window,document,location:window.location,URL,Date,Map,Set,Math,console,structuredClone,setTimeout,clearTimeout});
  vm.runInContext(read('js/core/ui.js'), context);
  vm.runInContext(read('js/core/interactive_planning.js'), context);
  return {context, window, api:window.UI, cp:window.CWS_InteractivePlanning, configs, active,
    setState:value => {state=value;}, setCompany:value => {selectedCompany=value;}, setUser:value => {user=value;},
    render:(changes={}) => {const config=configs.at(-1);return config.render({...config.defaults,...changes});}};
}

test('table print freezes actual selection, rows, columns and company; department controls only narrow it', async () => {
  const h = harness(), rows = [
    {id:'A', departmentId:'Engineering', hours:3, values:{name:'Alpha <&>',department:'Engineering',hours:3}},
    {id:'B', departmentId:'PR', hours:5, values:{name:'Beta',department:'Productie',hours:5}},
    {id:'C', departmentId:'EN', hours:7, values:{name:'Gamma',department:'Engineering',hours:7}}
  ], before = JSON.stringify(rows), columns = [{key:'name',label:'Naam'},{key:'department',label:'Afdeling'},{key:'hours',label:'Uren'}];
  await h.api.printTable({title:'Actuele selectie',rows,columns,selectedIds:['A','B','OUTSIDE-FILTER'],summary:visible => `${visible.length} regels · ${visible.reduce((sum,row)=>sum+row.hours,0)} uur`});
  const config=h.configs.at(-1);
  assert.equal(config.companyId,'company-a');assert.equal(config.defaults.selection,'selected');
  assert.deepEqual(plain(config.fields.find(field=>field.key==='selection').options).map(option=>option.value),['current','selected']);
  assert.match(h.render().html,/Alpha &lt;&amp;&gt;/);assert.match(h.render().html,/Beta/);assert.doesNotMatch(h.render().html,/Gamma/);
  assert.equal(h.render({department:'PR'}).summary,'1 regels · 5 uur');
  assert.doesNotMatch(h.render({department:'PR'}).html,/Alpha|Gamma/);
  assert.equal(h.render({selection:'current',department:'EN'}).summary,'2 regels · 10 uur');
  assert.equal(JSON.stringify(rows),before,'print normalization must not mutate source records');
  rows[0].values.name='Later gewijzigd';rows.push({id:'NEW',departmentId:'PR',values:{name:'Nieuwe rij'}});columns[0].label='Nieuwe kop';h.setCompany('company-b');
  assert.match(h.render().html,/Alpha &lt;&amp;&gt;/);assert.doesNotMatch(h.render().html,/Later gewijzigd|Nieuwe rij|Nieuwe kop/);
  assert.equal(config.companyId,'company-a','the shared owner guard receives the company from opening');
  for(const field of config.fields.filter(field=>!['paper','orientation'].includes(field.key)))assert.equal(field.persist,false);
});

test('deleted department references remain neutral records without creating department choices or losing totals', async () => {
  const h=harness(),rows=[
    {id:'ACTIVE',departmentId:'EN',hours:2,values:{department:'Engineering',hours:2}},
    {id:'OLD-ID',departmentId:'OLD',hours:8,values:{department:'Oude montage (verwijderd)',hours:8}},
    {id:'OLD-NAME',departmentId:'Oude montage',hours:4,values:{department:'Oude montage',hours:4}}
  ];
  const before=JSON.stringify(rows);
  await h.api.printTable({title:'Historische uren',rows,columns:[{key:'department',label:'Afdeling'},{key:'hours',label:'Uren'}],departments:[...h.active,{id:'OLD',name:'Oude montage (verwijderd)'}],summary:visible=>`${visible.reduce((sum,row)=>sum+row.hours,0)} uur`});
  assert.deepEqual(plain(h.configs.at(-1).fields.find(field=>field.key==='department').options).map(option=>option.value),['','EN','__unassigned__']);
  assert.equal(h.render().summary,'14 uur');assert.equal(h.render({department:'__unassigned__'}).summary,'12 uur');
  assert.match(h.render().html,/Zonder afdeling/);assert.doesNotMatch(h.render().html,/Oude montage|verwijderd/);
  assert.equal((h.render().html.match(/data-print-row=/g)||[]).length,3);assert.equal(JSON.stringify(rows),before);
});

test('full filtered tables retain offscreen rows and repeat headers; all ISO paper sizes map to the chosen orientation', async () => {
  const h=harness(), rows=Array.from({length:237},(_,i)=>({id:`row-${i}`,departmentId:i%2?'PR':'EN',values:{name:`Record ${String(i).padStart(3,'0')}`}}));
  await h.api.printTable({title:'Complete lijst',rows,columns:[{key:'name',label:'Naam'}],fields:[{key:'status',label:'Status',options:[{value:'open',label:'Open'}]}],defaults:{status:'open'}});
  const result=h.render();assert.equal((result.html.match(/data-print-row=/g)||[]).length,237);assert.match(result.html,/Record 236/);
  assert.ok(result.html.indexOf('<p class="print-summary">')<result.html.indexOf('<table>'));
  assert.match(result.html,/thead\{display:table-header-group\}/);assert.match(result.html,/tr\{ page-break-inside:avoid/);
  for(const [paper,landscape,portrait] of [['A4','A4 landscape','A4 portrait'],['A3','A3 landscape','A3 portrait'],['A2','594mm 420mm','420mm 594mm'],['A1','841mm 594mm','594mm 841mm'],['A0','1189mm 841mm','841mm 1189mm']]){
    assert.ok(h.render({paper,orientation:'landscape'}).html.includes(`size: ${landscape};`));
    assert.ok(h.render({paper,orientation:'portrait'}).html.includes(`size: ${portrait};`));
  }
  assert.equal(h.configs.at(-1).fields.find(field=>field.key==='status').persist,false);
});

test('report validation executes even when the chosen dataset is empty', async () => {
  const h=harness();await h.api.printTable({title:'Geen ritten',rows:[],columns:[],validate:chosen=>{if(chosen.start>chosen.end)throw new Error('Ongeldige periode');},defaults:{start:'2026-12-03',end:'2026-12-01'}});
  assert.throws(()=>h.render(),/Ongeldige periode/);assert.match(h.render({end:'2026-12-04'}).html,/Geen gegevens binnen deze selectie/);
});

test('project department membership uses real tasks, positive budget and assignments, never deleted or zero-only masters', () => {
  const state={projects:{byId:{P:{deptHours:{EN:10,OLD:20,PR:0}}},deptHours:[{projectId:'P',deptId:'Productie',hours:5},{projectId:'OTHER',deptId:'EN',hours:10}]},
    ganttV2:{byProject:{P:{rows:[{type:'summary',department:'OLD'},{type:'task',department:'Productie'},{type:'task',department:'Oude montage'}]}}},planningAssignments:[{projectId:'P',departmentId:'OLD'}]};
  const h=harness(state),before=JSON.stringify(state);assert.deepEqual(plain(h.api.projectDepartmentIds(state,'P')),['EN','PR']);
  assert.deepEqual(plain(h.cp.reportDepartments(state)),['EN','PR']);assert.equal(h.cp.departmentLabel('OLD',state),'Zonder afdeling');assert.equal(JSON.stringify(state),before);
});

test('both print bridges preserve dynamic metadata and returnHtml compatibility without live user reads', async () => {
  const h=harness();
  for(const [paper,size] of [['A4','A4 portrait'],['A3','A3 portrait'],['A2','420mm 594mm'],['A1','594mm 841mm'],['A0','841mm 1189mm']]){
    const html=h.cp.printHtml('Rechten','<table><thead><tr><th>Rol</th></tr></thead><tbody><tr><td>Viewer</td></tr></tbody></table>',{paper:`${paper} portrait`,returnHtml:true});
    assert.equal(typeof html,'string');assert.ok(html.includes(`size:${size};`));assert.match(html,/thead\{display:table-header-group\}/);
  }
  await h.cp.printHtml('Rechten','Basis',{subtitle:'Vastgelegd overzicht',defaults:{descriptions:false},fields:[{key:'descriptions',type:'checkbox',label:'Rolbeschrijvingen',persist:false}],renderContent:chosen=>({body:chosen.descriptions?'Volledige roltekst':'Rechtenmatrix',summary:'Geldende rechten',description:'Dynamische toelichting'})});
  h.setUser({email:'different@example.test'});const result=h.render({descriptions:true});
  assert.equal(result.summary,'Geldende rechten');assert.equal(result.description,'Dynamische toelichting');assert.match(result.html,/Volledige roltekst/);assert.match(result.html,/own@example.test/);assert.doesNotMatch(result.html,/different@example.test/);
  assert.ok(result.html.indexOf('<p class="print-summary">')<result.html.indexOf('Volledige roltekst'));
  const legacy=h.api.printA3('Oud rapport','Context','<p>Gegevens</p>',{returnHtml:true});assert.equal(typeof legacy,'string');assert.match(legacy,/<p>Gegevens<\/p>/);
});

function assignmentHarness() {
  const assignments=Array.from({length:8},(_,index)=>({id:`OWN-${index+1}`,projectId:'P',title:`Eigen taak ${index+1}`,date:'2026-12-01',departmentId:'EN',employeeIds:['E1'],startTime:'08:00',endTime:'09:00',hours:1,notes:'Volledige instructie'}));
  assignments.push({id:'OTHER',projectId:'P',title:'Andermans taak',date:'2026-12-01',departmentId:'PR',employeeIds:['E2'],hours:3});
  assignments.push({id:'WEEKEND',projectId:'P',title:'Weekendtaak',date:'2026-12-05',departmentId:'PR',employeeIds:['E2'],hours:2});
  assignments.push({id:'LATER',projectId:'P',title:'Eigen taak volgende maand',date:'2027-01-04',departmentId:'EN',employeeIds:['E1'],hours:4});
  const state={ui:{departmentPlanningDate:'2026-12-01',globalDepartment:''},projects:{byId:{P:{nr:'P-1',name:'Vast project'}}},planningAssignments:assignments,
    resources:{order:['E1','E2'],byId:{E1:{id:'E1',name:'Eigen medewerker',email:'own@example.test',dept:'EN'},E2:{id:'E2',name:'Andere medewerker',email:'other@example.test',dept:'PR'}}},settings:{calendar:{workweek:{1:true,2:true,3:true,4:true,5:true,6:false,7:false}}}};
  const h=harness(state);Object.assign(h.context,{state:()=>state,CP:()=>h.cp,selectedDept:st=>st.ui.globalDepartment||'',
    visibleAssignments:st=>h.cp.assignmentsFromGantt(st).filter(row=>(!st.ui.globalDepartment||row.departmentId===st.ui.globalDepartment)&&(!st.ui.departmentPlanningResource||row.employeeIds.includes(st.ui.departmentPlanningResource))),
    planningAnchorDate:()=>state.ui.departmentPlanningDate,startOfWeekIso:weekStart,addDaysIso:addDays,fmtDate:date=>date.split('-').reverse().join('-'),esc:h.cp.esc});
  const source=read('js/core/complete_prompt_layers.js'),start=source.indexOf('  function assignmentPrintRange('),end=source.indexOf('  function printCurrent(',start);
  assert.ok(start>=0&&end>start);vm.runInContext(source.slice(start,end),h.context);
  return {...h,state,print:options=>h.context.printAssignments(options)};
}

test('calendar print contains every same-day task, all seven weekdays and actual selected range without the screen four-task limit', () => {
  const h=assignmentHarness(),before=JSON.stringify(h.state);h.print({period:'month'});const result=h.render();
  for(let n=1;n<=8;n++)assert.match(result.html,new RegExp(`Eigen taak ${n}`));
  assert.match(result.html,/Weekendtaak/);assert.doesNotMatch(result.html,/Eigen taak volgende maand/);
  assert.match(result.html,/December 2026/);assert.equal((result.html.match(/class="cp-day /g)||[]).length,35);
  assert.equal((result.html.match(/data-print-row=/g)||[]).length,10);assert.equal(result.summary,'01-12-2026 t/m 31-12-2026 · 10 planningregels · 13 uur');
  assert.match(result.html,/Zaterdag/);assert.match(result.html,/Zondag/);assert.match(result.html,/class="cp-day nonwork"/);
  assert.equal(JSON.stringify(h.state),before);h.state.projects.byId.P.name='Nieuw project';h.state.planningAssignments[0].title='Gewijzigde taak';
  assert.match(h.render().html,/Vast project|Eigen taak 1/);assert.doesNotMatch(h.render().html,/Nieuw project|Gewijzigde taak/);
});

test('own work and already selected planning scopes cannot widen to another employee through print controls', () => {
  const h=assignmentHarness();h.print({own:true,period:'week'});
  assert.equal(h.render().summary,'30-11-2026 t/m 06-12-2026 · 8 planningregels · 8 uur');
  assert.doesNotMatch(h.render().html,/Andermans taak|Andere medewerker|Weekendtaak/);
  assert.match(h.render({period:'month',anchor:'2027-01-04'}).html,/Eigen taak volgende maand/);
  h.state.ui.departmentPlanningResource='E2';h.print({period:'month'});
  assert.match(h.render().html,/Andermans taak/);assert.doesNotMatch(h.render().html,/Eigen taak/);
  h.print({period:'day',onlyIds:['OTHER']});assert.equal((h.render().html.match(/data-print-row=/g)||[]).length,1);assert.match(h.render().html,/Andermans taak/);
  assert.deepEqual(plain(h.configs.at(-1).fields.map(field=>field.key)),['paper','orientation','department','layout']);
});

test('planning date choices handle leap days and ISO week/year boundaries and reject rollover dates', () => {
  const h=assignmentHarness(),range=chosen=>plain(h.context.assignmentPrintRange(chosen));
  assert.deepEqual(range({period:'day',anchor:'2028-02-29'}),{start:'2028-02-29',end:'2028-02-29'});
  assert.deepEqual(range({period:'month',anchor:'2028-02-29'}),{start:'2028-02-01',end:'2028-02-29'});
  assert.deepEqual(range({period:'week',anchor:'2027-01-01'}),{start:'2026-12-28',end:'2027-01-03'});
  for(const anchor of ['2026-02-29','2026-13-01','2026-2-01',''])assert.throws(()=>range({period:'month',anchor}),/geldige planningsdatum/);
});

test('R10 project lists and interactive reports embed the same protected company logo and do not silently print a failed image', async () => {
  const png='data:image/png;base64,'+fs.readFileSync(new URL('../../../assets/tasche-logo.png',import.meta.url)).toString('base64');
  for(const kind of ['table','interactive']){
    const h=harness(),calls=[];Object.assign(h.window.CWSCompany,{companyName:()=> 'Eigen rapportnaam',logoUrl:()=>'/api/files?id=own-logo&preview=1',resolveLogoDataUrl:async id=>{calls.push(id);return png;}});
    if(kind==='table')await h.api.printTable({title:'Projecten',columns:[{key:'name',label:'Project'}],rows:[{id:'P',values:{name:'Hal Alpha'}}]});
    else await h.cp.printHtml('Planning','<p>Hal Alpha</p>');
    const rendered=await h.render(),html=typeof rendered==='string'?rendered:rendered.html;
    assert.ok(html.includes(png));assert.doesNotMatch(html,/\/api\/files/);assert.deepEqual(calls,['company-a']);
    const denied=harness();Object.assign(denied.window.CWSCompany,{logoUrl:()=>'/api/files?id=blocked&preview=1',resolveLogoDataUrl:async()=>{throw new Error('Logo tijdelijk onbereikbaar');}});
    if(kind==='table')await denied.api.printA3('Lijst','','Inhoud');else await denied.cp.printHtml('Planning','Inhoud');
    await assert.rejects(denied.render(),/Logo tijdelijk onbereikbaar/);
  }
});
