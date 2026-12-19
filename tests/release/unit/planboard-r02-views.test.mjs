import test from 'node:test';
import assert from 'node:assert/strict';
import '../../../js/core/capacity-r02-model.js';
import '../../../js/core/dayplanning_model.js';
import '../../../js/core/planboard-r02-views.js';
import {dayPlanningB0, DAYPLANNING_DATE as date} from '../helpers/dayplanning-fixture.mjs';

const views=globalThis.CWSPlanboardR02, model=globalThis.CWS_DayPlanningModel, capacityModel=globalThis.CWS_CapacityModel;
function context(state=dayPlanningB0(),patch={}) {
  const allItems=model.list(state);
  return {state,model,capacityModel,allItems,items:allItems,view:{date,scale:'detail',departmentId:'PR',r02:{}},range:{start:date,end:date},...patch};
}

test('nine real layouts have bounded personal settings and preserve independent split filters',()=>{
  assert.equal(views.layouts.length,9);assert.equal(new Set(views.layouts.map(([key])=>key)).size,9);
  const value=views.normalizeOptions({heatmapPage:-1,heatmapMode:'fake',split:{left:{departmentId:'PR',lens:'work'},right:{departmentId:'ENG',lens:'people',query:'test'},ratio:999,sync:false}});
  assert.equal(value.heatmapMode,'people');assert.equal(value.heatmapPage,0);assert.equal(value.split.ratio,75);
  assert.equal(value.split.left.departmentId,'PR');assert.equal(value.split.right.departmentId,'ENG');assert.equal(value.split.right.query,'test');assert.equal(value.split.sync,false);
});

test('Kanban changes only status on the canonical record and rejects locked/read-only work',()=>{
  const state=dayPlanningB0(),before=JSON.stringify(state),items=model.list(state).filter(a=>a.id==='N03');
  const changes=views.stageChanges(items,'bezig',()=>true);
  assert.equal(changes.length,1);assert.equal(changes[0].id,'N03');assert.equal(changes[0].sourceAssignmentId,items[0].sourceAssignmentId);assert.equal(changes[0].hours,1);
  assert.equal(changes[0].status,'bezig');assert.equal(JSON.stringify(state),before);assert.equal(model.validate(state,changes,{replacingIds:['N03']}).ok,true);
  assert.deepEqual(views.stageChanges([{...items[0],locked:true}],'gereed',()=>true),[]);
  assert.deepEqual(views.stageChanges(items,'gereed',()=>false),[]);assert.deepEqual(views.stageChanges(items,'invented',()=>true),[]);
  const blocked=views.stageChanges(model.list(state).filter(a=>a.id==='Z02'),'bezig',()=>true);
  assert.equal(model.validate(state,blocked,{replacingIds:['Z02']}).ok,false,'pending critical material cannot be started through Kanban');
});

test('heatmap reuses the accepted B0 oracle, includes hidden projects and never edits capacity',()=>{
  const c=context(),before=JSON.stringify(c.state);c.items=c.items.filter(a=>a.id==='N03');c.view.projectId='P-26041';c.view.query='Maatcontrole';
  const people=views.heatmapData(c);assert.deepEqual(people.rows.find(r=>r.id==='JAN').cells[0],{available:8,planned:6,free:2,pooled:false});
  assert.equal(people.rows.find(r=>r.id==='LISA').cells[0].planned,2,'hidden project still occupies Lisa');
  assert.equal(people.rows.find(r=>r.id==='MARK').cells[0].available,0,'absence remains unavailable');
  c.view.r02={heatmapMode:'resources'};const resources=views.heatmapData(c);
  assert.equal(resources.rows.find(r=>r.id==='LB2').cells[0].available,6,'maintenance is deducted');
  assert.deepEqual(resources.rows.find(r=>r.id==='KLEMMEN').cells[0],{available:48,planned:8,free:40,pooled:true});
  assert.equal(resources.rows.some(r=>r.id==='GAS'),false,'consumable stock is not hourly capacity');
  assert.equal(JSON.stringify(c.state),before);
});

test('department heatmap follows official Ingepland source and preserves calendar overrides',()=>{
  const c=context();c.view.r02={heatmapMode:'department'};
  assert.deepEqual(views.heatmapData(c).rows[0].cells[0],{available:32,planned:15,free:17});
  c.state.projects.byId['P-26042'].status='Aanvraag';
  assert.equal(views.heatmapData(c).rows[0].cells[0].planned,11,'forecast does not enter official load');
  c.state.capacity={availabilityOverrides:{PR:{[date]:{hours:12}}}};
  assert.equal(views.heatmapData(c).rows[0].cells[0].available,12);
  c.state.settings.calendar.overrides[date]=true;
  assert.equal(views.heatmapData(c).rows[0].cells[0].available,0,'company closure wins over department override');
});

test('heatmap pages a long date range without dropping access to remaining dates',()=>{
  const c=context();c.view.scale='day';c.view.r02={heatmapPage:1};c.range.end='2027-03-31';
  const page=views.heatmapData(c);assert.equal(page.columns.length,31);assert.equal(page.columns[0].start,'2027-01-07');assert.equal(page.totalColumns,115);
  c.view.r02.heatmapPage=1000;const last=views.heatmapData(c);assert.equal(last.columns.at(-1).end,'2027-03-31');assert.equal(last.page,3);
  assert.equal(views.loadClass({available:null,planned:2}),'unknown');assert.equal(views.loadClass({available:0,planned:2}),'over');assert.equal(views.loadClass({available:8,planned:8}),'full');
});

test('geographic view plots only validated stored coordinates and never invents them from an address',()=>{
  const state=dayPlanningB0();state.projects.byId['P-26041'].location='Weststraat 2, Utrecht';
  const item=state.planningAssignments[0];assert.deepEqual(views.locationFor(item,state),{label:'Weststraat 2, Utrecht',position:null});
  item.details={latitude:52.0907,longitude:5.1214};assert.deepEqual(views.locationFor(item,state).position,{latitude:52.0907,longitude:5.1214});
  assert.equal(views.coordinates({latitude:'',longitude:5}),null);assert.equal(views.coordinates({latitude:92,longitude:5}),null);
  assert.deepEqual(views.coordinates('0, 0'),{latitude:0,longitude:0});
  const html=views.render('map',context(state));assert.match(html,/52\.0907/);assert.match(html,/Coördinaten ontbreken/);assert.match(html,/google\.com\/maps\/dir/);
  item.location='<img src=x onerror=alert(1)>';const safe=views.render('map',context(state));assert.doesNotMatch(safe,/<img src=x/);assert.match(safe,/&lt;img/);
});

test('monitor metrics count real unique records, distinguish missing hours, and retain deadline evidence',()=>{
  const rows=[{id:'one',status:'gereed',actualHours:2,date:'2026-12-01'},{id:'two',status:'bezig',actualHours:0,date:'2026-12-01',details:{deadline:'2026-12-20'}},{id:'three',status:'gepland',actualHours:null,date:'2026-12-01'}];
  assert.deepEqual(views.monitorMetrics([...rows,rows[0]],'2026-12-13'),{total:3,planned:1,active:1,done:1,late:1,actualHours:2,actualKnown:2,actualMissing:1});
  const c=context();c.canEdit=()=>true;c.signalsModel={signals:()=>[{kind:'shortage',message:'Materiaal ontbreekt',itemId:'Z02'}]};
  const html=views.render('monitor',c);assert.match(html,/data-r02-kpi="total">5</);assert.match(html,/data-r02-kpi="actual">—</);assert.match(html,/data-r02-signal="shortage"/);
  assert.doesNotMatch(html,/data-r02-status=|draggable="true"|data-select-id=/,'monitor has no editing or selection controls');
});

test('remote monitor filtering retains date, department, project and search boundaries',()=>{
  const c=context();c.view.projectId='P-26041';c.view.query='Maatcontrole';
  assert.deepEqual(views.filterSnapshot(c,c.state).map(a=>a.id),['N03']);
  c.view.query='';c.view.projectId='P-26042';c.view.status='released';assert.equal(views.filterSnapshot(c,c.state).length,0);
  c.state.planningAssignments.find(a=>a.id==='Z01').releaseStatus='released';
  assert.deepEqual(views.filterSnapshot(c,c.state).map(a=>a.id),['Z01']);
});

test('incoming handoff respects project, period, search and personal filters without booking the source twice',async()=>{
  await import('../../../js/core/activity-details-model.js');
  const state=dayPlanningB0(),source=state.planningAssignments.find(row=>row.id==='N01');
  source.status='gereed';source.title='Test <bron>';source.details={workflow:{nextDepartmentId:'ENG'}};
  const before=structuredClone(state);
  const render=(filters={},range={start:date,end:date})=>views.render('monitor',context(state,{
    items:[],view:{date,scale:'detail',departmentId:'ENG',...filters},range,
    getMyResourceIds:()=>['LISA'],signalsModel:globalThis.CWS_ActivityDetailsModel
  }));
  const incoming=render();
  assert.match(incoming,/Test &lt;bron&gt; · Gereed voor de volgende afdeling · Werkvoorbereiding/);
  assert.match(incoming,/data-r02-kpi="total">0</);
  assert.doesNotMatch(incoming,/<bron>/);
  for(const filter of [{projectId:'P-26042'},{query:'onbekend'},{resourceId:'LISA'},{myPlanning:true}]){
    assert.doesNotMatch(render(filter),/data-r02-signal="handoff"/);
  }
  assert.doesNotMatch(render({},{start:'2026-12-08',end:'2026-12-09'}),/data-r02-signal="handoff"/);
  assert.deepEqual(state,before);
  state.settings.tables.departments.find(row=>row.id==='ENG').active=false;
  assert.doesNotMatch(render(),/data-r02-signal="handoff"/);
});
