import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const read=name=>fs.readFileSync(new URL('../../../'+name,import.meta.url),'utf8');
const plain=value=>JSON.parse(JSON.stringify(value));
const deferred=()=>{let resolve;const promise=new Promise(done=>{resolve=done;});return {promise,resolve};};
const dayAdd=(iso,n)=>new Date(Date.parse(iso+'T00:00:00Z')+n*86400000).toISOString().slice(0,10);

function rendererHarness(source={project:{name:'Project'},rows:[],range:{start:'2026-12-01',end:'2026-12-31'}}){
  let selected={companyId:'co_a',company:{name:'Bedrijf A'}};
  const state={settings:{calendar:{workweek:{1:true,2:true,3:true,4:true,5:true,6:false,7:false}}}};
  const document={readyState:'complete',addEventListener(){},getElementById:id=>['boardWrap','chartPane','tableRows'].includes(id)?{}:null};
  const window={addEventListener(){},location:{origin:'https://planning.example.test'},CWS:{getState:()=>state},CWSCompany:{get:()=>selected},CWS_GANTT_PRINT_SOURCE:{getBwsPrintModel:()=>plain(source)}};window.parent=window;
  const context=vm.createContext({window,document,Date,Map,Set,Math,URL,console});
  vm.runInContext(read('js/core/gantt-hierarchy.js'),context);
  context.CWS_GanttHierarchy=window.CWS_GanttHierarchy;
  vm.runInContext(read('js/core/personal-planning.js'),context);
  context.CWSPersonalPlanning=window.CWSPersonalPlanning;
  vm.runInContext(read('js/core/gantt-r02-print.js'),context);
  return {context,window,state,api:window.CWS_BWS_A3_PRINT,setSource:value=>{source=value;},setCompany:value=>{selected=value;}};
}
const task=(id,extra={})=>({id,name:'Taak '+id,type:'task',level:1,department:'Productie',start:'2026-12-01',end:'2027-03-31',...extra});

test('Gantt print expands collapsed rows, applies current filters and uses the selected revision for the whole-project option',()=>{
  const h=rendererHarness(),live={rows:[task('LIVE')],sched:{LIVE:{start:'2026-12-01',end:'2026-12-02'}}};
  const revision={id:'REV',revNo:'R12',snapshot:{project:{name:'Vastgestelde planning'},calendar:{workweek:{1:false,2:true}},rows:[{id:'PH',name:'Fase',type:'summary',level:0,department:'D0'},task('R1',{department:'D1',parent:'PH'}),task('R2',{department:'D2',parent:'PH'}),task('LAST-REVISION-ROW',{department:'D1',parent:'PH'})],sched:{}}};
  for(const row of revision.snapshot.rows)revision.snapshot.sched[row.id]={start:'2026-12-01',end:'2026-12-03',workdays:3};
  live.revisions=[revision];
  Object.assign(h.state,{ganttV2:{byProject:{P:live}},projects:{byId:{P:{name:'Nieuwe live planning'}}},resources:{},departments:{}});
  Object.assign(h.context,{UI:{dept:'D1',resource:'',collapsed:new Set(['PH']),showCritical:false,showDeps:false,zoom:'week',revisionId:'REV'},
    state:()=>h.state,currentProjectId:()=> 'P',modelForRender:()=>live,effectiveScheduleMap:model=>model.sched,
    deepClone:plain,cleanLabelConfig:value=>value,loadLabelConfig:()=>({before:[],inside:[],after:[]}),hierarchyNumbers:model=>new Map(model.rows.map((row,i)=>[row.id,i+1])),
    $:()=>({value:''}),colorHex:()=> '#176be8',taskDurationForInteraction:()=>3,textForCol:col=>col.id==='duration'?'3 d':'Resource',displayHours:row=>Number(row.hours)||0,toIso:value=>value||'',labelText:()=>'',parsePred:()=>[],
    firstProjectStart:()=> '2026-12-01',addDays:dayAdd,dayDiff:(a,b)=>(Date.parse(b)-Date.parse(a))/86400000,isNonWorkingIso:()=>false,
    blockRange:()=>{throw new Error('Collapsed UI must not limit printed rows');}});
  const page=read('layers/laag4_gantt.html'),start=page.indexOf('    function filteredRows('),end=page.indexOf('    function timelineRange(',start);
  const revisionStart=page.indexOf('    function deepClone('),revisionEnd=page.indexOf('    function revisionSnapshot(',revisionStart);
  const viewStart=page.indexOf('    const hierarchyRenderViews ='),viewEnd=page.indexOf('    function canEditPlanning(',viewStart);
  const shapeStart=page.indexOf('    function normalizeBarShape('),shapeEnd=page.indexOf('    function normalizeColorKey(',shapeStart);
  assert.ok(revisionStart>=0&&revisionEnd>revisionStart&&viewStart>=0&&viewEnd>viewStart&&shapeStart>=0&&shapeEnd>shapeStart);
  // Use the real revision selection and detached canonical view, just as the
  // frame does; an identity stub here would miss hierarchy/filter regressions.
  vm.runInContext(page.slice(revisionStart,revisionEnd),h.context);
  vm.runInContext(page.slice(viewStart,viewEnd),h.context);
  vm.runInContext(page.slice(shapeStart,shapeEnd),h.context);
  assert.ok(start>=0&&end>start);vm.runInContext(page.slice(start,end),h.context);
  const before=JSON.stringify(h.state);
  const filtered=h.api.buildPrintModel({scope:'current'}),all=h.api.buildPrintModel({scope:'all'});
  assert.deepEqual(plain(filtered.rows.map(row=>row.id)),['PH','R1','LAST-REVISION-ROW']);
  assert.deepEqual(plain(all.rows.map(row=>row.id)),['PH','R1','R2','LAST-REVISION-ROW']);
  assert.equal(all.revision.revNo,'R12');assert.equal(all.project.name,'Vastgestelde planning');assert.equal(all.calendar.workweek[1],false);
  const html=h.api.buildPrintHtml(all,{layout:'pages',scale:'week',paper:'A3'});
  assert.match(html,/Revisie R12/);assert.doesNotMatch(html,/Nieuwe live planning|Taak LIVE/);
  assert.equal(JSON.stringify(h.state),before);
});

test('one-page Gantt retains every row, exact date and revision for all paper sizes and stale layout settings',()=>{
  const source={project:{name:'Lange planning'},rows:Array.from({length:65},(_,i)=>task('ROW-'+String(i).padStart(3,'0'),{start:'2026-11-23',end:'2027-04-13'})),meta:{revision:{revNo:'R09'}}};
  const h=rendererHarness(source),model=h.api.buildPrintModel(),before=JSON.stringify(model);
  assert.equal(model.range.start,'2026-11-09');assert.equal(model.range.end,'2027-04-27');assert.equal(model.range.days.length,170);
  for(const paper of ['A4','A3','A2','A1','A0'])for(const scale of ['day','week','month']){
    const options={paper,layout:'pages',scale,maxRows:1,maxDays:1},pages=h.api.printPages(model,options);
    assert.equal(pages.length,1);assert.equal(pages[0].printSettings.layout,'single');
    assert.deepEqual(plain(pages[0].rows.map(row=>row.id)),source.rows.map(row=>row.id));
    assert.deepEqual(plain(pages[0].range.days),plain(model.range.days));
    const html=h.api.buildPrintHtml(model,options);
    assert.equal((html.match(/<section class="gantt-print-page"/g)||[]).length,1);assert.equal((html.match(/Revisie R09/g)||[]).length,1);
    assert.match(html,/data-pages="1"/);assert.match(html,/data-print-layout="single"/);assert.match(html,/ROW-064/);
    assert.doesNotMatch(html,/class="dependency-register"|Blad 2/);
  }
  assert.equal(JSON.stringify(model),before);
});

test('240 rows and distinct legend entries scale into one sheet without clipping the last row, bars or legend',()=>{
  const rows=[{id:'PH',name:'Volledige fase',type:'summary',level:0,labels:{inside:'Alle regels'}},...Array.from({length:240},(_,i)=>task('TASK-'+i,{start:'2026-12-01',end:'2026-12-02',department:'Afdeling '+i,baselineStart:'2026-12-01',baselineEnd:'2026-12-02',critical:true,labels:{inside:'2 d'}})),{id:'EMPTY',type:'task'}];
  const h=rendererHarness({project:{name:'Veel taken'},rows}),model=h.api.buildPrintModel();
  for(const paper of ['A3','A4','A0']){
    const pages=h.api.printPages(model,{paper,layout:'pages',scale:'month'});assert.equal(pages.length,1);
    assert.deepEqual(plain(pages[0].rows.map(row=>row.id)),rows.map(row=>row.id));
    const html=h.api.buildPrintHtml(model,{paper,layout:'pages',scale:'month'});
    assert.equal((html.match(/data-print-cell="name"/g)||[]).length,242);assert.equal((html.match(/data-task-bar=/g)||[]).length,240);
    assert.equal((html.match(/<rect\b[^>]*stroke="#555"/g)||[]).length,(242+1)*5,'one extra empty table row remains below all actual source rows');
    assert.equal((html.match(/data-baseline=/g)||[]).length,240);assert.equal((html.match(/data-print-legend=/g)||[]).length,241);
    assert.match(html,/data-full-text="EMPTY"/);assert.match(html,/data-task-bar="TASK-239"/);
    for(const match of html.matchAll(/<text\b([^>]*)>/g)){
      const y=Number(match[1].match(/\by="([\d.e+-]+)"/)[1]),font=Number(match[1].match(/font-size="([\d.e+-]+)"/)[1]);
      assert.ok(y-font*.8>=0&&y+font*.8<297,`${paper}: text stays inside the page`);
    }
    for(const match of html.matchAll(/<rect\b([^>]*)>/g)){
      const value=key=>Number(match[1].match(new RegExp('\\b'+key+'="([\\d.e+-]+)"'))[1]);
      assert.ok(value('x')>=0&&value('x')+value('width')<=420.001&&value('y')>=0&&value('y')+value('height')<=297.001,`${paper}: every rectangle fits`);
    }
  }
});

test('ordinary one-page Gantt retains readable physical typography on every paper format',()=>{
  const h=rendererHarness({project:{name:'Leesbare planning'},rows:[task('T1',{end:'2026-12-02',name:'Een lange taaknaam die binnen de naamkolom moet blijven',resource:'Een lange naam van een medewerker of bedrijf',labels:{before:'Voor de balk',inside:'20 d',after:'Na de balk'}})]});
  const model=h.api.buildPrintModel(),before=JSON.stringify(model);
  for(const [paper,width,height]of [['A4',297,210],['A3',420,297],['A2',594,420],['A1',841,594],['A0',1189,841]])for(const scale of ['day','week','month']){
    const html=h.api.buildPrintHtml(model,{paper,layout:'single',scale});
    const text=[...html.matchAll(/<text\b([^>]*)>([^<]*)<\/text>/g)].filter(match=>match[2]);
    const physicalScale=Math.min(width/420,height/297),points=text.map(match=>Number(match[1].match(/font-size="([\d.]+)"/)[1])*physicalScale*72/25.4);
    assert.ok(points.length>10);assert.ok(Math.min(...points)>=7,`${paper} ${scale}: ordinary planning labels remain at least 7pt, found ${Math.min(...points)}`);
    assert.match(html,/data-full-text="Een lange taaknaam die binnen de naamkolom moet blijven"/);
    assert.match(html,/data-full-text="Een lange naam van een medewerker of bedrijf"/);
    if(scale==='day')assert.match(html,/data-print-calendar="day"/);else assert.doesNotMatch(html,/data-print-calendar="day"/);
  }
  assert.equal(JSON.stringify(model),before);
});

test('Gantt preview overrides and migrates an old multipage preference while retaining paper and scale',async()=>{
  const h=rendererHarness({project:{name:'Periode'},rows:[task('T1')],meta:{zoom:'week'}});let config;
  const storage=new Map([['cws.print.r07.co_a.gantt',JSON.stringify({layout:'pages',paper:'A4',scale:'month'})]]);
  h.window.localStorage={getItem:key=>storage.get(key),setItem:(key,value)=>storage.set(key,value)};
  h.window.UI={openPrintPreview:value=>{config=value;return value;}};await h.api.showPrintPreview();
  assert.equal(config.defaults.layout,'single');
  const field=config.fields.find(field=>field.key==='layout');assert.equal(field.persist,false);assert.deepEqual(plain(field.options),[{value:'single',label:'Altijd één pagina'}]);
  assert.deepEqual(JSON.parse(storage.get('cws.print.r07.co_a.gantt')),{layout:'single',paper:'A4',scale:'month'});
  const rendered=await config.render({paper:'A4',scale:'month',layout:'pages'});
  assert.match(rendered.summary,/1 planningsblad/);assert.match(rendered.summary,/17-11-2026 t\/m 14-04-2027/);assert.match(rendered.html,/data-pages="1"/);
});

test('readable Gantt labels remain routing obstacles for every dependency type at A3 and A4 sizes',()=>{
  const rows=[{id:'PH',name:'Fase',type:'summary',level:0,labels:{inside:'Voorbereiding'}},
    ...[['A',0,4],['B',8,12],['C',2,7],['D',5,11],['E',1,3],['M',14,14]].map(([id,start,end])=>task(id,{start:dayAdd('2026-12-01',start),end:dayAdd('2026-12-01',end),milestone:id==='M',labels:{before:'Opdrachtgever / architect',inside:'5 d',after:'Werktekeningen voor productie'}}))];
  const h=rendererHarness({project:{name:'Relaties'},rows,dependencies:[{from:'A',to:'B',type:'FS'},{from:'A',to:'C',type:'SS',lag:-2},{from:'A',to:'D',type:'FF',lag:-1},{from:'A',to:'E',type:'SF',lag:-4},{from:'B',to:'M',type:'FS',lag:2}],meta:{showDeps:true}});
  vm.runInContext(read('js/core/gantt-dependency-routing.js'),h.context);
  const scenes=[];h.window.CWS_GanttDependencyRouting={route:(nodes,edges,options)=>{const routes=h.context.CWS_GanttDependencyRouting.route(nodes,edges,options);scenes.push({nodes,routes,obstacles:options.obstacles});return routes;}};
  for(const paper of ['A3','A4']){
    h.api.buildPrintHtml(h.api.buildPrintModel(),{paper,layout:'pages',scale:'week'});
    const {routes,obstacles}=scenes.at(-1);assert.equal(routes.length,5);assert.ok(obstacles.length>8);
    for(const route of routes){
      assert.ok(route.path&&!route.unroutable,`${paper} ${route.type} must remain routable at readable label sizes`);
      for(let i=1;i<route.points.length;i++)for(const label of obstacles){
        const a=route.points[i-1],b=route.points[i],crosses=a.y===b.y?a.y>label.top&&a.y<label.bottom&&Math.min(a.x,b.x)<label.right&&Math.max(a.x,b.x)>label.left:a.x>label.left&&a.x<label.right&&Math.min(a.y,b.y)<label.bottom&&Math.max(a.y,b.y)>label.top;
        assert.equal(crosses,false,`${paper} ${route.type} crosses ${label.id}`);
      }
    }
  }
});

test('partial dates produce a nonempty printable interval that includes every known endpoint',()=>{
  for(const row of [task('START',{start:'2027-04-01',end:''}),task('END',{start:'',end:'2025-03-01'})]){
    const h=rendererHarness({project:{name:'Gedeeltelijke planning'},rows:[row],range:{start:'2026-12-01',end:'2026-12-10'}}),model=h.api.buildPrintModel();
    const known=row.start||row.end;assert.ok(model.range.days.length>0);assert.ok(model.range.start<=known&&model.range.end>=known,'known endpoint remains inside printed interval');
    assert.doesNotThrow(()=>h.api.buildPrintHtml(model,{paper:'A4',layout:'pages',scale:'day'}));
    assert.equal(model.rows[0].start,row.start);assert.equal(model.rows[0].end,row.end,'printing never fills an unknown task endpoint');
  }
});

test('exact calendar margins include partial task dates but ignore summary, baseline, viewport and invalid dates',()=>{
  const rows=[{id:'PH',type:'summary',name:'Handmatige fase',start:'2020-01-01',end:'2035-12-31'},task('FULL',{start:'2024-03-10',end:'2024-03-30',baselineStart:'2023-01-01',baselineEnd:'2025-01-01'}),task('START',{start:'2024-02-29',end:''}),task('END',{start:'',end:'2024-04-01'}),task('INVALID',{start:'2024-02-30',end:'2024-13-01'})];
  const h=rendererHarness({project:{name:'Kalendergrenzen',startDate:'2020-01-01'},range:{start:'2020-01-01',end:'2030-01-01'},rows}),model=h.api.buildPrintModel();
  assert.equal(model.range.start,'2024-02-15');assert.equal(model.range.end,'2024-04-15');assert.equal(model.range.days.length,61);
  assert.equal(model.rows.at(-1).start,'');assert.equal(model.rows.at(-1).end,'');
  assert.equal(model.rows.find(row=>row.id==='START').end,'');assert.equal(model.rows.find(row=>row.id==='END').start,'');
  const html=h.api.buildPrintHtml(model,{paper:'A3',layout:'pages',scale:'day'});
  assert.equal((html.match(/<section class="gantt-print-page"/g)||[]).length,1);assert.match(html,/data-baseline="FULL"/);
});

test('Gantt print settings keep the project and revision snapshot chosen when the dialog opened',async()=>{
  const first={project:{name:'Oorspronkelijke revisie'},rows:[task('BEFORE')],meta:{revision:{revNo:'R07'}}},h=rendererHarness(first);
  let config;h.window.UI={openPrintPreview:value=>{config=value;return value;}};
  await h.api.showPrintPreview();h.setSource({project:{name:'Andere live planning'},rows:[task('AFTER')],meta:{}});
  for(const scope of ['current','all']){
    const output=await config.render({scope,paper:'A3',layout:'pages',scale:'week'});
    assert.match(output.html,/Oorspronkelijke revisie/);assert.match(output.html,/Revisie R07/);assert.doesNotMatch(output.html,/Andere live planning|Taak AFTER/);
  }
});

test('one-page Gantt preserves dependency type and lag as chart routes without an extra appendix',()=>{
  const h=rendererHarness({project:{name:'Gekoppelde planning'},rows:Array.from({length:65},(_,i)=>task('ROW-'+i)),dependencies:[{from:'ROW-0',to:'ROW-64',type:'SS',lag:-2}],meta:{showDeps:true,revision:{revNo:'R14'}}});
  vm.runInContext(read('js/core/gantt-dependency-routing.js'),h.context);h.window.CWS_GanttDependencyRouting=h.context.CWS_GanttDependencyRouting;
  const html=h.api.buildPrintHtml(h.api.buildPrintModel(),{paper:'A3',layout:'pages',scale:'week'});
  assert.match(html,/data-dependency="SS" data-from="ROW-0" data-to="ROW-64"/);assert.match(html,/<title>SS -2 d<\/title>/);
  assert.equal((html.match(/<section/g)||[]).length,1);assert.doesNotMatch(html,/class="dependency-register"/);assert.match(html,/Revisie R14/);
});

// Small DOM double for the shared controller: it runs the real controller and
// its promises without a browser. Native layout/printing is covered separately.
function workflowHarness({failStorage=false}={}){
  let company='co_a',fontReady=Promise.resolve(),prints=[];
  const timers=[],storage=new Map();
  class Element{
    constructor(tag){this.tagName=tag.toUpperCase();this.children=[];this.parentNode=null;this.listeners={};this.style={};this.attributes={};this.textContent='';this.srcdoc='';this.disabled=false;}
    append(...items){for(const item of items){item.parentNode=this;this.children.push(item);}}
    appendChild(item){this.append(item);return item;}
    setAttribute(key,value){this.attributes[key]=String(value);}
    addEventListener(type,listener,options){(this.listeners[type]??=[]).push({listener,once:options?.once});}
    emit(type){for(const item of [...(this.listeners[type]||[])]){item.listener({target:this,preventDefault(){}});if(item.once)this.listeners[type]=this.listeners[type].filter(x=>x!==item);}}
    remove(){if(this.parentNode)this.parentNode.children=this.parentNode.children.filter(item=>item!==this);this.parentNode=null;}
    get isConnected(){return this===document.body||this===document.head||!!this.parentNode?.isConnected;}
    find(predicate){for(const child of this.children){if(predicate(child))return child;const found=child.find(predicate);if(found)return found;}return null;}
    querySelector(selector){const name=selector.match(/^\[name="([^"]+)"\]$/)?.[1];return this.find(item=>name?item.name===name:item.tagName.toLowerCase()===selector);}
    focus(){document.activeElement=this;}
    showModal(){this.open=true;}
    close(){this.open=false;}
  }
  const document={activeElement:null,head:new Element('head'),body:new Element('body'),getElementById(id){return this.head.find(item=>item.id===id)||this.body.find(item=>item.id===id);},createElement(tag){
    const node=new Element(tag);
    if(tag==='iframe'){
      node.contentDocument={images:[],fonts:{ready:fontReady},html:'',open(){},write(value){this.html=value;},close(){}};
      node.contentWindow={focus(){},print(){prints.push(node.contentDocument.html);node.emit('afterprint');},addEventListener:(...args)=>node.addEventListener(...args)};
    }
    return node;
  }};
  const window={CWSCompany:{get:()=>({companyId:company})}};window.parent=window;
  const localStorage={getItem:key=>storage.get(key)||null,setItem(key,value){if(failStorage)throw new Error('Storage disabled');storage.set(key,value);},removeItem(key){if(failStorage)throw new Error('Storage disabled');storage.delete(key);}};
  const context=vm.createContext({window,document,localStorage,console,Promise,URL,setTimeout:(fn,delay)=>{timers.push({fn,delay});return timers.length;}});
  vm.runInContext(read('js/core/print-workflow.js'),context);
  return {api:window.CWS_PrintWorkflow,context,document,window,storage,timers,get prints(){return prints;},setCompany:value=>{company=value;},setFontReady:value=>{fontReady=value;},change(key,value){const el=document.getElementById('cwsPrint-'+key);el.value=value;el.emit('change');}};
}
const config=(extra={})=>({key:'test',title:'Testafdruk',defaults:{paper:'A3',scope:'current'},fields:[{key:'paper',label:'Papier',options:[{value:'A3',label:'A3'},{value:'A4',label:'A4'}]},{key:'scope',label:'Inhoud',persist:false,options:[{value:'current',label:'Huidige selectie'},{value:'all',label:'Alles'}]}],render:values=>'<html><body>'+values.paper+'</body></html>',...extra});

test('shared print remembers options per company, excludes transient scope, and prints the exact preview',async()=>{
  const h=workflowHarness();h.storage.set('cws.print.r07.co_a.test',JSON.stringify({paper:'A4',scope:'all'}));
  const a=h.api.open(config());await a.ready();assert.deepEqual(plain(a.getValues()),{paper:'A4',scope:'current'});
  const html=a.getHtml();await h.document.getElementById('cwsPrintConfirm').onclick();assert.deepEqual(h.prints,[html]);
  assert.deepEqual(JSON.parse(h.storage.get('cws.print.r07.co_a.test')),{paper:'A4'});
  a.close();h.setCompany('co_b');const b=h.api.open(config());await b.ready();assert.equal(b.getValues().paper,'A3');b.close();
});

test('latest asynchronous preview wins and late results cannot reopen a closed dialog',async()=>{
  const h=workflowHarness(),a=deferred(),b=deferred();const session=h.api.open(config({render:values=>values.paper==='A3'?a.promise:b.promise}));
  const first=session.ready();await Promise.resolve();h.change('paper','A4');const second=session.ready();await Promise.resolve();
  b.resolve('<html>B</html>');await second;a.resolve('<html>A</html>');await first;assert.equal(session.getHtml(),'<html>B</html>');
  const c=deferred(),late=h.api.open(config({render:()=>c.promise}));await Promise.resolve();late.close();c.resolve('<html>Late</html>');await late.ready();assert.equal(h.document.getElementById('cwsPrintDialog'),null);
});

test('shared print rejects a company change before opening, during rendering, during beforePrint and while assets load',async()=>{
  const mismatch=workflowHarness();mismatch.setCompany('co_b');assert.throws(()=>mismatch.api.open(config({companyId:'co_a'})),/bedrijfskeuze/);
  const render=workflowHarness(),pending=deferred(),session=render.api.open(config({render:()=>pending.promise}));await Promise.resolve();render.setCompany('co_b');pending.resolve('<html>Private A</html>');await session.ready();
  assert.equal(session.getHtml(),'');assert.equal(render.document.getElementById('cwsPrintPreview').srcdoc,'');assert.equal(render.document.getElementById('cwsPrintConfirm').disabled,true);
  for(const phase of ['before','assets']){
    const h=workflowHarness(),gate=deferred(),dialog=h.api.open(config(phase==='before'?{beforePrint:()=>gate.promise}:{}));await dialog.ready();if(phase==='assets')h.setFontReady(gate.promise);
    const printing=h.document.getElementById('cwsPrintConfirm').onclick();await Promise.resolve();await Promise.resolve();h.setCompany('co_b');gate.resolve();await printing;
    assert.equal(h.prints.length,0,phase);assert.match(h.document.getElementById('cwsPrintStatus').textContent,/bedrijfskeuze/);assert.equal(h.document.getElementById('cwsPrintOutput'),null);
  }
});

test('unavailable browser preference storage does not prevent native printing',async()=>{
  const h=workflowHarness({failStorage:true}),dialog=h.api.open(config());await dialog.ready();await h.document.getElementById('cwsPrintConfirm').onclick();assert.equal(h.prints.length,1);
});

test('a settings change while native output is preparing cannot print a superseded preview',async()=>{
  for(const phase of ['before','assets']){
    const h=workflowHarness(),gate=deferred(),dialog=h.api.open(config(phase==='before'?{beforePrint:()=>gate.promise}:{}));await dialog.ready();if(phase==='assets')h.setFontReady(gate.promise);
    const printing=h.document.getElementById('cwsPrintConfirm').onclick();await Promise.resolve();await Promise.resolve();h.change('paper','A4');await dialog.ready();gate.resolve();await printing;
    assert.equal(h.prints.length,0,phase+': the old confirmation does not authorize a newly changed preview');
    assert.match(dialog.getHtml(),/A4/);
  }
});

test('synchronous native afterprint is observed and schedules output frame cleanup',async()=>{
  const h=workflowHarness(),dialog=h.api.open(config());await dialog.ready();await h.document.getElementById('cwsPrintConfirm').onclick();
  const cleanup=h.timers.find(timer=>timer.delay===1000);assert.ok(cleanup,'afterprint listener must be installed before print()');cleanup.fn();assert.equal(h.document.getElementById('cwsPrintOutput'),null);
});

test('UI lazy loading pins the company at invocation and cannot open old content under a new company',async()=>{
  const h=workflowHarness();delete h.window.CWS_PrintWorkflow;
  h.document.currentScript={src:'https://planning.example.test/js/core/ui.js?v=r07'};h.window.location={origin:'https://planning.example.test'};h.context.location=h.window.location;
  vm.runInContext(read('js/core/ui.js'),h.context);
  const pending=h.window.UI.openPrintPreview(config());h.setCompany('co_b');h.window.CWS_PrintWorkflow=h.api;
  const script=h.document.head.find(node=>node.tagName==='SCRIPT');assert.ok(script);script.onload();await assert.rejects(pending,/bedrijfskeuze/);
  assert.equal(h.document.getElementById('cwsPrintDialog'),null);
});

test('R08 custom dates and conditional controls keep invalid ranges unprintable and print the corrected exact preview',async()=>{
  const h=workflowHarness(),session=h.api.open({key:'dates',defaults:{range:'standard',start:'2026-12-01',end:'2026-12-07',mode:'week'},
    fields:[{key:'range',label:'Periode',persist:false,options:[{value:'standard',label:'Standaard'},{value:'custom',label:'Eigen periode'}]},
      {key:'start',label:'Van',type:'date',persist:false,visibleWhen:v=>v.range==='custom',max:v=>v.end},
      {key:'end',label:'Tot en met',type:'date',persist:false,visibleWhen:v=>v.range==='custom',min:v=>v.start,help:v=>'Inclusief '+v.end},
      {key:'mode',label:'Tijdschaal',disabledWhen:v=>v.range==='standard',options:[{value:'week',label:'Week'},{value:'day',label:'Dag'}]}],
    description:v=>v.range==='custom'?v.start+' – '+v.end:'Standaardperiode',render:v=>{if(v.range==='custom'&&(!v.start||!v.end||v.end<v.start))throw new Error('Kies een geldige periode.');return {html:'<html>'+v.start+' / '+v.end+'</html>',description:'Rapport '+v.start+' – '+v.end};}});
  await session.ready();const start=h.document.getElementById('cwsPrint-start'),end=h.document.getElementById('cwsPrint-end'),mode=h.document.getElementById('cwsPrint-mode');
  assert.equal(start.parentNode.hidden,true);assert.equal(start.disabled,true);assert.equal(mode.disabled,true);
  h.change('mode','day');await session.ready();assert.equal(session.getValues().mode,'week','disabled controls cannot alter the printed report');
  h.change('range','custom');await session.ready();assert.equal(start.parentNode.hidden,false);assert.equal(start.disabled,false);assert.equal(mode.disabled,false);
  assert.equal(start.max,'2026-12-07');assert.equal(end.min,'2026-12-01');assert.equal(h.document.getElementById('cwsPrint-end-help').textContent,'Inclusief 2026-12-07');
  h.change('end','2026-11-30');await session.ready();assert.equal(session.getHtml(),'');assert.equal(h.document.getElementById('cwsPrintConfirm').disabled,true);
  await h.document.getElementById('cwsPrintConfirm').onclick();assert.equal(h.prints.length,0);
  end.value='2026-12-31';end.emit('input');await session.ready();assert.equal(h.document.getElementById('cwsPrintDescription').textContent,'Rapport 2026-12-01 – 2026-12-31');
  const preview=session.getHtml();await h.document.getElementById('cwsPrintConfirm').onclick();assert.deepEqual(h.prints,[preview]);
  assert.deepEqual(JSON.parse(h.storage.get('cws.print.r07.co_a.dates')),{mode:'week'},'period and dates must never replace a future report context');
});

test('R08 asynchronous descriptions remain paired with their latest preview and reset uses current context',async()=>{
  const h=workflowHarness(),a=deferred(),b=deferred();h.storage.set('cws.print.r07.co_a.test',JSON.stringify({paper:'A4',scope:'all'}));
  const session=h.api.open(config({render:v=>v.paper==='A4'?a.promise:b.promise,description:v=>'Preparing '+v.paper}));
  const first=session.ready();await Promise.resolve();h.change('paper','A3');const second=session.ready();await Promise.resolve();
  b.resolve({html:'<html>A3 current</html>',description:'A3 latest'});await second;a.resolve({html:'<html>A4 stale</html>',description:'A4 stale'});await first;
  assert.equal(h.document.getElementById('cwsPrintDescription').textContent,'A3 latest');assert.equal(session.getHtml(),'<html>A3 current</html>');
  h.change('scope','all');await session.ready();h.document.body.find(node=>node.tagName==='BUTTON'&&node.textContent==='Standaardinstellingen').onclick();await session.ready();
  assert.deepEqual(plain(session.getValues()),{paper:'A3',scope:'current'});assert.equal(h.storage.has('cws.print.r07.co_a.test'),false);
});

test('R08 boolean content settings render, reset and persist as booleans without leaking transient choices',async()=>{
  const h=workflowHarness(),session=h.api.open({key:'boolean',defaults:{notes:false,selectionOnly:true},fields:[{key:'notes',label:'Notities',type:'checkbox'},{key:'selectionOnly',label:'Geselecteerde rijen',type:'checkbox',persist:false}],render:v=>'<html>'+String(v.notes)+' '+String(v.selectionOnly)+'</html>'});
  await session.ready();const notes=h.document.getElementById('cwsPrint-notes');assert.equal(notes.checked,false);notes.checked=true;notes.emit('change');await session.ready();
  await h.document.getElementById('cwsPrintConfirm').onclick();assert.deepEqual(JSON.parse(h.storage.get('cws.print.r07.co_a.boolean')),{notes:true});assert.equal(session.getValues().notes,true);
  h.document.body.find(node=>node.tagName==='BUTTON'&&node.textContent==='Standaardinstellingen').onclick();await session.ready();assert.equal(notes.checked,false);assert.equal(session.getValues().selectionOnly,true);
});

test('R08 corrupt preferences and retired choices fall back to configured defaults, including A0',async()=>{
  for(const remembered of ['null','[]','"A4"','{bad',JSON.stringify({paper:'retired'})]){
    const h=workflowHarness();h.storage.set('cws.print.r07.co_a.test',remembered);
    const session=h.api.open(config({defaults:{paper:'A0'},fields:[{key:'paper',label:'Papier',options:h.api.paperOptions}]}));await session.ready();
    assert.equal(session.getValues().paper,'A0');assert.match(session.getHtml(),/A0/);
    for(const paper of ['A4','A3','A2','A1','A0']){h.change('paper',paper);await session.ready();assert.equal(session.getValues().paper,paper);}
  }
});
