import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const read=file=>fs.readFileSync(new URL('../../../'+file,import.meta.url),'utf8');
const copy=value=>JSON.parse(JSON.stringify(value));
function fixture(){return {project:{id:'P',name:'Gekozen revisie',client:'Klant'},revision:{id:'R',revNo:'R08'},calendar:{workweek:{1:true,2:true,3:true,4:true,5:true}},rows:[
  {id:'PH',name:'Hoofdfase',type:'summary',level:0,department:'Fasebeheer',start:'2020-01-01',end:'2030-01-01'},
  {id:'SUB',name:'Tekenfase',type:'summary',level:1,parent:'PH',department:'Fasebeheer'},
  {id:'E1',name:'Eerste tekenwerk',type:'task',level:2,parent:'SUB',department:'Engineering',resourceId:'R1',start:'2026-12-01',end:'2026-12-05'},
  {id:'E2',name:'Tweede tekenwerk',type:'task',level:2,parent:'SUB',department:'ENG',resourceId:'R2',start:'2027-02-01',end:'2027-02-05'},
  {id:'P1',name:'Productie',type:'task',level:1,parent:'PH',department:'D2',resourceId:'R1',start:'2027-05-03',end:'2027-05-07'},
  {id:'N1',name:'Nog te verdelen',type:'task',level:1,parent:'PH',department:'',start:'2027-07-01',end:'2027-07-02'}
],dependencies:[{from:'E1',to:'E2',type:'FS',lag:1},{from:'E2',to:'P1',type:'FS',lag:0}],meta:{showDeps:true,zoom:'week',filters:{department:'ENG',resource:'R1',search:''}}};}
function harness(source=fixture(),{legacyMarker=false}={}){
  let captured,nativePrints=0;
  const departments=[{id:'D1',name:'Engineering',code:'ENG'},{id:'D2',name:'Productie',code:'PRO'},{id:'D3',name:'Ander project'}];
  const state={settings:{calendar:{},tables:{departments}},user:{role:'afdelingsplanner'}};
  const canonical=value=>departments.find(row=>[row.id,row.name,row.code].some(alias=>String(alias).toLowerCase()===String(value).toLowerCase()))?.id||null;
  const api={getState:()=>state,getCurrentUser:()=>({role:'afdelingsplanner',departmentIds:['D1']}),departments:{resolve:canonical,label:value=>departments.find(row=>row.id===canonical(value))?.name||value}};
  const document={readyState:'complete',addEventListener(){},getElementById:id=>['boardWrap','chartPane','tableRows'].includes(id)?{}:null};
  const window={location:{origin:'https://planning.example.test'},CWS:api,CWSCompany:{get:()=>({companyId:'co_a',company:{name:'Bedrijf'}})},CWS_GANTT_PRINT_SOURCE:{getBwsPrintModel:()=>copy(source)},UI:{openPrintPreview:config=>{captured=config;return config;}},print:()=>nativePrints++};window.parent=window;
  if(legacyMarker)window.__CWS_GANTT_A3='CWS_GANTT_A3_V150_GANTT_ONLY';
  const context=vm.createContext({window,document,Date,Map,Set,Math,URL,console});vm.runInContext(read('js/core/gantt-r02-print.js'),context);
  return {window,api:window.CWS_BWS_A3_PRINT,state,config:()=>captured,nativePrints:()=>nativePrints,setSource:value=>{source=value;}};
}

test('a legacy host print marker does not suppress the shared read-only sheet used by import previews',()=>{
  const h=harness(undefined,{legacyMarker:true}),input={project:{name:'Voorstel'},rows:[{id:'U',name:'Zonder datum',type:'task',unscheduled:true}],schedules:{}};
  const before=JSON.stringify(input),model=h.window.CWS_GanttSheet.prepareDelivery(input);
  assert.equal(model.rows[0].start,'');assert.equal(model.rows[0].end,'');assert.equal(JSON.stringify(input),before);assert.equal(h.nativePrints(),0);
});

test('Gantt department options use task aliases within the readable snapshot, independent of department edit grants',async()=>{
  const h=harness();await h.api.showPrintPreview();const config=h.config(),field=config.fields.find(f=>f.key==='department');
  assert.equal(field.persist,false);assert.equal(config.fields.find(f=>f.key==='scope').persist,false);assert.equal(config.defaults.department,'D1');
  assert.deepEqual(copy(field.options),[{value:'',label:'Alle afdelingen'},{value:'D1',label:'Engineering'},{value:'D2',label:'Productie'},{value:'__unassigned__',label:'Zonder afdeling'}]);
  assert.ok(field.options.some(x=>x.value==='D2'),'readable departments remain printable even when editing is limited to D1');
  assert.ok(!field.options.some(x=>['D3','Fasebeheer'].includes(x.value)),'other projects and summary-only departments never expand the selector');
  assert.equal(h.nativePrints(),0);
});

test('department selection preserves parents and chosen revision, with exact task margins and independent resource/search scope',async()=>{
  const original=fixture(),h=harness(original),before=JSON.stringify(original);await h.api.showPrintPreview();const config=h.config();
  let result=await config.render({...config.defaults});let model=h.window.__CWS_BWS_PRINT_LAST_MODEL__;
  assert.deepEqual(copy(model.rows.map(r=>r.id)),['PH','SUB','E1']);assert.equal(model.range.start,'2026-11-24');assert.equal(model.range.end,'2026-12-12');
  assert.equal(model.rows[0].start,'2026-12-01');assert.equal(model.rows[0].end,'2026-12-05');assert.equal(model.dependencies.length,0);
  assert.match(result.description,/Gekozen revisie.*Revisie R08.*Engineering.*Huidige resource- en zoekfilters/);
  h.setSource({project:{name:'Andere live planning'},rows:[],meta:{}});
  result=await config.render({...config.defaults,scope:'all'});model=h.window.__CWS_BWS_PRINT_LAST_MODEL__;
  assert.deepEqual(copy(model.rows.map(r=>r.id)),['PH','SUB','E1','E2']);assert.equal(model.range.end,'2027-02-12');assert.equal(model.revision.revNo,'R08');
  assert.deepEqual(copy(model.dependencies),[{from:'E1',to:'E2',type:'FS',lag:1}]);assert.match(result.description,/Engineering.*Alle projectregels/);assert.doesNotMatch(result.html,/Andere live planning/);
  result=await config.render({...config.defaults,department:'D2',paper:'A4'});model=h.window.__CWS_BWS_PRINT_LAST_MODEL__;
  assert.deepEqual(copy(model.rows.map(r=>r.id)),['PH','P1']);assert.equal(model.range.start,'2027-04-26');assert.equal(model.range.end,'2027-05-14');assert.match(result.html,/data-print-department="D2"/);
  assert.equal((result.html.match(/<section class="gantt-print-page"/g)||[]).length,1);assert.equal((result.html.match(/<rect\b[^>]*stroke="#555"/g)||[]).length,15,'two source rows plus the retained empty row');
  assert.equal(JSON.stringify(original),before);assert.equal(h.nativePrints(),0);
});

test('unassigned tasks can be selected; invalid or empty selections do not silently widen the print',async()=>{
  const h=harness();await h.api.showPrintPreview();const config=h.config();
  await config.render({...config.defaults,department:'__unassigned__',scope:'all'});const model=h.window.__CWS_BWS_PRINT_LAST_MODEL__;
  assert.deepEqual(copy(model.rows.map(r=>r.id)),['PH','N1']);assert.equal(model.range.start,'2027-06-24');assert.equal(model.range.end,'2027-07-09');
  await assert.rejects(config.render({...config.defaults,department:'D3'}),/Kies een afdeling/);
  await assert.rejects(config.render({...config.defaults,department:'__unassigned__',scope:'current'}),/Geen taken/);
  assert.equal(h.nativePrints(),0);
});

test('legacy public print API opens the shared preview and never falls back to native printing without confirmation',async()=>{
  const h=harness();await h.api.printCurrentProject();assert.equal(h.config().key,'gantt');assert.equal(h.nativePrints(),0);
  h.window.UI={};await assert.rejects(h.api.printCurrentProject(),/Afdrukvoorbeeld is nog niet beschikbaar/);assert.equal(h.nativePrints(),0);
  const layer=read('layers/laag4_gantt.html'),print=layer.slice(layer.indexOf('    function printA3(){'),layer.indexOf('    function scheduleRender('));
  assert.match(print,/showPrintPreview/);assert.doesNotMatch(print,/window\.print|printMode\s*=/);
});

test('the active legacy host loader injects the shared Gantt renderer into a module frame',()=>{
  const inserted=[];const frameDoc={head:{appendChild:node=>inserted.push(node)},defaultView:{},getElementById:id=>['boardWrap','chartPane','tableRows'].includes(id)?{}:null,createElement:()=>({dataset:{}})};
  const frame={contentDocument:frameDoc,addEventListener(){}};const document={readyState:'complete',getElementById:id=>id==='appFrame'?frame:null};
  const window={};window.parent=window;
  vm.runInContext(read('js/core/gantt_print_bws_a3_final.js'),vm.createContext({window,document,console,setTimeout:fn=>fn(),setInterval:()=>1,clearInterval(){}}));
  assert.equal(inserted.length,1);assert.match(inserted[0].src,/\/js\/core\/gantt-r02-print\.js\?/);
});

test('deleted department references remain in task data while print choices, cells and legend stay neutral',async()=>{
  const source=fixture();source.rows.find(row=>row.id==='N1').department='Oude verwijderde afdeling';source.rows.find(row=>row.id==='N1').hours=37;
  const before=JSON.stringify(source),h=harness(source);await h.api.showPrintPreview();const config=h.config();
  assert.ok(!config.fields.find(f=>f.key==='department').options.some(o=>o.label.includes('Oude verwijderde')));
  const result=await config.render({...config.defaults,scope:'all',department:'__unassigned__'}),model=h.window.__CWS_BWS_PRINT_LAST_MODEL__;
  assert.deepEqual(copy(model.rows.map(row=>row.id)),['PH','N1']);assert.equal(model.rows[1].department,'Oude verwijderde afdeling');assert.equal(model.rows[1].hours,37);
  assert.match(result.html,/Zonder afdeling/);assert.doesNotMatch(result.html,/Oude verwijderde afdeling/);assert.equal(JSON.stringify(source),before);
});

test('every A-series paper A4 through A0 retains one physical landscape sheet, exact dates and all selected tasks',async()=>{
  const h=harness();await h.api.showPrintPreview();const config=h.config();
  assert.deepEqual(copy(config.fields.find(field=>field.key==='paper').options.map(item=>item.value)),['A4','A3','A2','A1','A0']);
  for(const [paper,width,height] of [['A4',297,210],['A3',420,297],['A2',594,420],['A1',841,594],['A0',1189,841]]){
    const result=await config.render({...config.defaults,scope:'all',department:'',paper,layout:'pages'});
    assert.equal(new RegExp(`@page\\s*\\{[^}]*size:\\s*${width}mm ${height}mm`).test(result.html),true,`${paper} must use its physical landscape dimensions`);
    assert.match(result.html,new RegExp(`width:${width}mm`));assert.match(result.html,new RegExp(`height:${height}mm`));
    assert.equal((result.html.match(/<section class="gantt-print-page"/g)||[]).length,1);
    assert.equal((result.html.match(/data-print-cell="name"/g)||[]).length,6);
    assert.match(result.html,/data-range-start="2026-11-24"/);assert.match(result.html,/data-range-end="2027-07-09"/);
  }
});

test('print margins adapt to real bar labels, paper and a single-line task column while revision periods stay fixed',()=>{
  const source=fixture(),first=source.rows[2],last=source.rows.at(-1);
  first.labels={before:'Opdrachtgever en tekenbureau'};
  last.name='Werkplaatscontrole en oplevering van de laatste constructietekeningen';
  last.labels={after:last.name,inside:'2 d'};
  const {api}=harness(source),model=api.buildPrintModel();
  const interval=paper=>api.printPages(model,{paper})[0].range;
  const a3=interval('A3'),a0=interval('A0');
  assert.ok(a3.start<a0.start&&a0.start<model.range.start);
  assert.ok(a3.end>a0.end&&a0.end>model.range.end);
  for(const scale of ['day','week']){
    const html=api.buildPrintHtml(model,{paper:'A3',scale});
    assert.ok(html.includes('>'+first.labels.before+'</text>'));
    assert.equal(html.split('>'+last.name+'</text>').length,3,'complete in both the table and the timeline');
    assert.doesNotMatch(html,/<tspan/);
    const count=kind=>html.split('data-print-calendar="'+kind+'"').length-1;
    const weeks=1+a3.days.slice(1).filter(d=>new Date(d).getUTCDay()===1).length;
    assert.equal(count('week'),weeks*2);
    if(scale==='day'){
      assert.equal(count('day'),a3.days.length*2);
      assert.equal(count('weekday'),a3.days.length*2);
    }else assert.equal(count('week-start'),weeks*2);
  }
  const period={start:'2026-12-01',end:'2026-12-05'},archive=api.captureRevisionPrint(period);
  const [page]=api.printPages(archive,{paper:'A3'});
  assert.equal(page.range.start,period.start);
  assert.equal(page.range.end,period.end);
});
