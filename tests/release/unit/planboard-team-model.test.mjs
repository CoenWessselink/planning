import test from 'node:test';
import assert from 'node:assert/strict';
import '../../../js/core/dayplanning_model.js';
import '../../../js/core/planboard-team-model.js';
const T=globalThis.CWSPlanboardTeams;
const M=globalThis.CWS_DayPlanningModel;
function fixture(){return {settings:{datasets:{teams:{order:['crew'],byId:{crew:{name:'Montage A',employeeIds:['a','b'],resourceBookings:[{resourceId:'crane',quantity:1}]}}}}},resources:{order:['a','b','c','crane'],byId:{a:{id:'a',type:'employee'},b:{id:'b',type:'employee'},c:{id:'c',type:'employee'},crane:{id:'crane',type:'machine'}}},planningAssignments:[]};}
test('captured crew deduplicates members and machines and survives later master edits unchanged',()=>{
 const state=fixture(),row={id:'booking',projectId:'P',employeeIds:['a'],resourceBookings:[{resourceId:'crane',quantity:1}]},attached=T.attach(state,row,'crew');assert.deepEqual(attached.employeeIds,['a','b']);assert.deepEqual(attached.resourceBookings,[{resourceId:'crane',quantity:1}]);assert.deepEqual(attached.teamIds,['crew']);state.planningAssignments=[attached];const next=structuredClone(state);next.settings.datasets.teams.byId.crew.name='New name';next.settings.datasets.teams.byId.crew.employeeIds=['c'];next.settings.datasets.teams.byId.crew.active=false;assert.equal(T.validateChanges(state,next),true);assert.equal(next.planningAssignments[0].teamSnapshots[0].name,'Montage A');assert.deepEqual(next.planningAssignments[0].employeeIds,['a','b']);assert.deepEqual(globalThis.CWS_DayPlanningModel.crews(next),[]);assert.deepEqual(T.attach(next,attached,'crew'),attached);
});
test('server rejects forged or rewritten team snapshots; explicit detach preserves individual bookings and history',()=>{
 const state=fixture(),row=T.attach(state,{id:'booking',projectId:'P',employeeIds:[],resourceBookings:[]},'crew');state.planningAssignments=[row];let next=structuredClone(state);next.planningAssignments[0].teamSnapshots[0].name='Forged';assert.throws(()=>T.validateChanges(state,next),/TEAM_SNAPSHOT_INVALID/);next=structuredClone(state);next.planningAssignments[0].employeeIds=['a'];assert.throws(()=>T.validateChanges(state,next),/TEAM_SNAPSHOT_INVALID/);const detached=T.detach(state,row,'crew');assert.deepEqual(detached.employeeIds,['a','b']);assert.deepEqual(detached.resourceBookings,row.resourceBookings);assert.deepEqual(detached.teamSnapshots,row.teamSnapshots);assert.deepEqual(detached.teamIds,[]);next=structuredClone(state);next.planningAssignments=[detached];assert.equal(T.validateChanges(state,next),true);
 const forged=fixture();forged.planningAssignments=[{...row,id:'new',teamSnapshots:[{...row.teamSnapshots[0],employeeIds:['c']}],employeeIds:['c']}];assert.throws(()=>T.validateChanges(fixture(),forged),/TEAM_SNAPSHOT_INVALID/);
});

function nightFixture(){
  const state=fixture(), teams=state.settings.datasets.teams;
  teams.order.push('relief');
  teams.byId.relief={name:'Morning',employeeIds:['c'],resourceBookings:[{resourceId:'crane',quantity:1}]};
  const row=T.attach(state,M.normalize({id:'job',projectId:'P',date:'2026-12-07',startTime:'22:00',endTime:'06:00',
    requiredPeople:2,hours:12,remainingHours:7,staffPlan:{travelHours:2,setupHours:1,overtimeHours:2}}),'crew');
  state.planningAssignments=[row];
  return {state,row};
}

test('night relief captures the actual second crew without changing history, quantities or demand',()=>{
  const {state,row}=nightFixture(),original=structuredClone(state);
  const [first,second]=M.splitNightShift(state,row,['c'],{reliefTeamId:'relief'});
  assert.deepEqual(state,original);
  assert.deepEqual(first.teamIds,['crew']);
  assert.deepEqual(first.teamSnapshots,row.teamSnapshots);
  assert.deepEqual(second.teamIds,['relief']);
  assert.deepEqual(second.employeeIds,['c']);
  assert.deepEqual(second.teamSnapshots,[...row.teamSnapshots,T.capture(state,'relief')]);
  assert.equal(second.carriedFromId,row.id);
  assert.deepEqual(second.resourceBookings,row.resourceBookings);
  for(const key of ['hours','remainingHours'])assert.equal(first[key]+second[key],row[key]);
  for(const key of Object.keys(row.staffPlan))assert.equal(first.staffPlan[key]+second.staffPlan[key],row.staffPlan[key]);
  const next={...state,planningAssignments:[first,second]};
  assert.equal(T.validateChanges(state,next),true);
  assert.deepEqual(M.splitNightShift(state,row)[1].teamIds,['crew']);
  assert.deepEqual(M.splitNightShift(state,row,['c'])[1].teamIds,[]);
  assert.deepEqual(M.splitNightShift(state,row,['a','b'],{reliefTeamId:'crew'})[1].teamSnapshots,row.teamSnapshots);
});

test('night relief keeps loose bookings when a team needs missing equipment or conflicts with its earlier snapshot',()=>{
  const {state,row}=nightFixture(),teams=state.settings.datasets.teams.byId;
  teams.relief.resourceBookings[0].quantity=2;
  for(const id of ['relief','crew']){
    if(id==='crew')teams.crew.employeeIds=['c'];
    const [first,second]=M.splitNightShift(state,row,['c'],{reliefTeamId:id});
    assert.deepEqual(second.employeeIds,['c']);
    assert.deepEqual(second.teamIds,[]);
    assert.deepEqual(second.teamSnapshots,row.teamSnapshots);
    assert.deepEqual(second.resourceBookings,[{resourceId:'crane',quantity:1}]);
    assert.equal(T.validateChanges(state,{...state,planningAssignments:[first,second]}),true);
  }
});

test('a continuation cannot reactivate archived groups or rebook consumables to preserve a group',()=>{
  for(const reason of ['archived','consumable']){
    const {state,row}=nightFixture();
    if(reason==='archived')state.settings.datasets.teams.byId.crew.archived=true;
    else state.resources.byId.crane.planningMode='consumable';
    const [first,second]=M.splitNightShift(state,row);
    assert.deepEqual(first.teamIds,['crew']);
    assert.deepEqual(first.resourceBookings,row.resourceBookings);
    assert.deepEqual(second.employeeIds,['a','b']);
    assert.deepEqual(second.resourceBookings,reason==='archived'?row.resourceBookings:[]);
    assert.deepEqual(second.teamIds,[]);
    assert.deepEqual(second.teamSnapshots,row.teamSnapshots);
    assert.equal(T.validateChanges(state,{...state,planningAssignments:[first,second]}),true);
  }
});

test('moving one captured team preserves independent extras and keeps exact historical crew on the child',()=>{
 const state=fixture();state.projects={byId:{P:{name:'Source'},Q:{name:'Target'}}};state.settings.tables={departments:[{id:'D',name:'D'}]};for(const r of Object.values(state.resources.byId)){r.departmentId='D';r.daily=8;r.workIntervals=[{start:'08:00',end:'16:00'}];}let row=globalThis.CWS_DayPlanningModel.normalize({id:'booking',dayPlanningVersion:1,projectId:'P',date:'2026-12-07',departmentId:'D',startTime:'08:00',endTime:'10:00',hours:6,requiredPeople:3,employeeIds:['c'],resourceBookings:[]});row=T.attach(state,row,'crew');state.planningAssignments=[row];const result=globalThis.CWS_DayPlanningModel.transfer(state,['booking'],'Q',{operationId:'12345678-1234-1234-1234-123456789abc',occurrence:{kind:'team',resourceId:'crew'}}),moved=result.items.find(x=>result.transferredIds.includes(x.id)),remainder=result.items.find(x=>x.id==='booking');assert.deepEqual(moved.employeeIds,['a','b']);assert.deepEqual(moved.teamIds,['crew']);assert.equal(moved.teamSnapshots[0].name,'Montage A');assert.deepEqual(remainder.employeeIds,['c']);assert.deepEqual(remainder.teamIds,[]);assert.equal(remainder.teamSnapshots[0].name,'Montage A');const next=structuredClone(state);assert.equal(globalThis.CWS_DayPlanningModel.applyToDraft(next,result.items,{replacingIds:result.replacingIds,authorizedTransfers:['booking']}).ok,true);assert.equal(T.validateChanges(state,next),true);
});


for(const change of [{active:false},{archived:true},{deleted:true},{deletedAt:'2026-12-18T10:00:00Z'},null])test('archiving a team retains past/future bookings but rejects new active copied, recurring and transferred bindings: '+JSON.stringify(change),()=>{
 const state=fixture();const historical=T.attach(state,{id:'historical',date:'2026-01-01',employeeIds:[],resourceBookings:[]},'crew'),future={...structuredClone(historical),id:'future',date:'2027-01-01'};state.planningAssignments=[historical,future];
 const archived=structuredClone(state);if(change)Object.assign(archived.settings.datasets.teams.byId.crew,change);else delete archived.settings.datasets.teams.byId.crew;
 assert.equal(T.validateChanges(state,archived),true);assert.deepEqual(archived.planningAssignments,state.planningAssignments);
 for(const origin of ['carriedFromId','seriesSourceId','transferFromAssignmentId']){
  const next=structuredClone(archived);next.planningAssignments.push({...structuredClone(future),id:'new-'+origin,date:'2028-01-01',[origin]:'future'});assert.throws(()=>T.validateChanges(archived,next),/TEAM_SNAPSHOT_INVALID/,origin);
  next.planningAssignments[2]=T.detach(next,next.planningAssignments[2],'crew');assert.equal(T.validateChanges(archived,next),true,'explicit individual copy '+origin);assert.deepEqual(next.planningAssignments[2].employeeIds,future.employeeIds);assert.deepEqual(next.planningAssignments[2].resourceBookings,future.resourceBookings);assert.deepEqual(next.planningAssignments[2].teamSnapshots,future.teamSnapshots);
  next.planningAssignments[2].teamSnapshots[0].name='Rewritten history';assert.throws(()=>T.validateChanges(archived,next),/TEAM_SNAPSHOT_INVALID/);
 }
 const detached=structuredClone(archived);detached.planningAssignments[1]=T.detach(detached,future,'crew');assert.equal(T.validateChanges(archived,detached),true);assert.throws(()=>T.attach(detached,detached.planningAssignments[1],'crew'),/TEAM_SNAPSHOT_INVALID/);
 const reattached=structuredClone(detached);reattached.planningAssignments[1].teamIds=['crew'];assert.throws(()=>T.validateChanges(detached,reattached),/TEAM_SNAPSHOT_INVALID/,'same booking cannot reactivate an archived team from remembered history');
});
test('active team masters still permit exact captured copies and a new capture after archiving is rejected',()=>{
 const state=fixture(),source=T.attach(state,{id:'source',employeeIds:[],resourceBookings:[]},'crew');state.planningAssignments=[source];const next=structuredClone(state);next.settings.datasets.teams.byId.crew.name='Renamed current team';next.planningAssignments.push({...structuredClone(source),id:'copy',carriedFromId:'source'});assert.equal(T.validateChanges(state,next),true);assert.equal(next.planningAssignments[1].teamSnapshots[0].name,'Montage A');
 next.settings.datasets.teams.byId.crew.archived=true;assert.throws(()=>T.capture(next,'crew'),/TEAM_SNAPSHOT_INVALID/);assert.throws(()=>T.attach(next,{id:'new',employeeIds:[],resourceBookings:[]},'crew'),/TEAM_SNAPSHOT_INVALID/);
});
