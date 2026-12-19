import test from 'node:test';
import assert from 'node:assert/strict';
import '../../../js/core/dayplanning_model.js';
import '../../../js/core/planboard-staffing-model.js';
const S=globalThis.CWSPlanboardStaffing,M=globalThis.CWS_DayPlanningModel;
const clone=value=>structuredClone(value),day='2026-12-07';
function fixture(){
 const resources=['JAN','PIET','LISA'].map(id=>({id,name:id,type:'employee',daily:8,ma:8,workIntervals:[{start:'08:00',end:'16:00'}]}));
 resources.push({id:'CRANE',name:'Kraan',type:'machine',planningMode:'unique',unit:'stuks',workIntervals:[{start:'08:00',end:'16:00'}]},
  {id:'TOOLS',name:'Hijsklemmen',type:'tool',planningMode:'pool',quantity:10,unit:'stuks',workIntervals:[{start:'08:00',end:'16:00'}]});
 const need={id:'NEED',projectId:'P',ganttTaskId:'T',date:day,startTime:'08:00',endTime:'16:00',hours:40,requiredPeople:3,employeeIds:['JAN','PIET'],resourceBookings:[],resourceRequirements:[{id:'crane',type:'machine',quantity:1}],demandMode:'demand'};
 const state={projects:{byId:{P:{id:'P',name:'Project',needHours:40},Q:{id:'Q'}}},resources:{order:resources.map(row=>row.id),byId:Object.fromEntries(resources.map(row=>[row.id,row]))},settings:{tables:{}},gantt:{sourcesByDay:{}},ganttV2:{byProject:{}},planningAssignments:[need]};
 return {state,need};
}
const book=(patch={})=>({id:'HALF',projectId:'P',ganttTaskId:'T',date:day,startTime:'08:00',endTime:'12:00',hours:4,requiredPeople:1,employeeIds:['LISA'],resourceBookings:[],demandMode:'reservation',...patch});
test('A35 two whole-day people leave one person and one crane missing, without changing the 40-hour need',()=>{
 const {state,need}=fixture(),before=JSON.stringify(state),result=S.gaps(state,need);
 assert.equal(result.people.known,true);assert.equal(result.people.required,3);assert.equal(result.people.assigned,2);assert.equal(result.people.open,1);assert.equal(result.people.assignedHours,16);assert.equal(result.people.openHours,8);
 assert.deepEqual(result.people.windows,[{start:'08:00',end:'16:00',required:3,assigned:2,open:1,known:true}]);
 assert.equal(result.resources[0].required,1);assert.equal(result.resources[0].assigned,0);assert.equal(result.resources[0].open,1);assert.equal(result.resources[0].openHours,8);
 assert.equal(JSON.stringify(state),before);assert.equal(M.metrics(state).requiredHours,40);
});
test('A35 a half-day third person closes only the first half; the precise remaining four hours stay visible',()=>{
 const {state,need}=fixture();state.planningAssignments.push(book());const result=S.gaps(state,need);
 assert.equal(result.people.assigned,2);assert.equal(result.people.open,1);assert.equal(result.people.assignedHours,20);assert.equal(result.people.openHours,4);
 assert.deepEqual(result.people.windows,[{start:'08:00',end:'12:00',required:3,assigned:3,open:0,known:true},{start:'12:00',end:'16:00',required:3,assigned:2,open:1,known:true}]);
 assert.equal(result.resources[0].open,1);assert.equal(M.metrics(state).requiredHours,40);
});
test('touching half-open time boundaries cover one whole day without overlap or another employee',()=>{
 const {state,need}=fixture();state.planningAssignments.push(book(),book({id:'AFTERNOON',startTime:'12:00',endTime:'16:00'}));const result=S.gaps(state,need);
 assert.equal(result.people.assigned,3);assert.equal(result.people.open,0);assert.equal(result.people.openHours,0);assert.equal(result.people.assignedHours,24);assert.deepEqual(result.people.windows,[{start:'08:00',end:'16:00',required:3,assigned:3,open:0,known:true}]);
});
test('duplicate view rows, repeated people, overlapping person bookings and team metadata never multiply heads',()=>{
 const {state,need}=fixture();need.employeeIds=['JAN','PIET','JAN'];need.teamIds=['CREW'];need.teamSnapshots=[{teamId:'CREW',employeeIds:['JAN','PIET']}];
 const duplicate=clone(need),samePerson=book({id:'ALSO-JAN',employeeIds:['JAN']});const before=JSON.stringify(state),result=S.gaps(state,need,{all:[need,duplicate,samePerson]});
 assert.equal(result.people.assigned,2);assert.equal(result.people.assignedHours,16);assert.equal(result.people.openHours,8);assert.equal(JSON.stringify(state),before);
});
test('eight crane hours remain separate from sixteen person hours and forty required hours',()=>{
 const {state,need}=fixture();need.resourceBookings=[{resourceId:'CRANE',quantity:1}];const result=S.gaps(state,need);
 assert.equal(result.people.assignedHours,16);assert.equal(result.resources[0].assigned,1);assert.equal(result.resources[0].assignedHours,8);assert.equal(result.resources[0].openHours,0);assert.equal(M.metrics(state).requiredHours,40);assert.equal(M.metrics(state).machineHours,8);
});
test('resource pools retain quantity units and half-day shortages without adding their quantities to people',()=>{
 const {state,need}=fixture();need.resourceRequirements=[{id:'clamps',type:'tool',resourceId:'TOOLS',quantity:4,unit:'stuks'}];need.resourceBookings=[{resourceId:'TOOLS',quantity:2}];state.planningAssignments.push(book({resourceBookings:[{resourceId:'TOOLS',quantity:2}]}));
 const result=S.gaps(state,need),pool=result.resources[0];assert.equal(pool.unit,'stuks');assert.equal(pool.required,4);assert.equal(pool.assigned,2);assert.equal(pool.open,2);assert.equal(pool.assignedHours,24);assert.equal(pool.openHours,8);assert.deepEqual(pool.windows,[{start:'08:00',end:'12:00',required:4,assigned:4,open:0,known:true},{start:'12:00',end:'16:00',required:4,assigned:2,open:2,known:true}]);assert.equal(result.people.assignedHours,20);
});
test('one specific crane cannot also satisfy an additive generic machine need',()=>{
 const {state,need}=fixture();need.resourceRequirements=[{id:'any-machine',type:'machine',quantity:1},{id:'exact-crane',type:'machine',resourceId:'CRANE',quantity:1}];need.resourceBookings=[{resourceId:'CRANE',quantity:1}];
 const result=S.gaps(state,need);assert.equal(result.resources.find(row=>row.id==='exact-crane').assigned,1);assert.equal(result.resources.find(row=>row.id==='any-machine').assigned,0);assert.equal(result.resources.reduce((sum,row)=>sum+row.assignedHours,0),8);
});
test('another project, task, work item, day, canceled booking or outside time cannot close this need',()=>{
 const {state,need}=fixture();state.planningAssignments.push(...[
  {id:'OTHER-PROJECT',projectId:'Q'},{id:'OTHER-TASK',ganttTaskId:'Q'},{id:'OTHER-DAY',date:'2026-12-08'},{id:'CANCELED',status:'geannuleerd'},{id:'LATER',startTime:'16:00',endTime:'17:00'}
 ].map(patch=>book(patch)));
 assert.equal(S.gaps(state,need).people.assignedHours,16);
 need.workItemId='W:ONE';state.planningAssignments.push(book({id:'OTHER-WORK',workItemId:'W:TWO'}));assert.equal(S.gaps(state,need).people.assignedHours,16);
});
test('unknown need, absent timestamps, unknown profiles and untimed effort never become zero or complete',()=>{
 const {state,need}=fixture();const untyped={...need};delete untyped.requiredPeople;
 assert.equal(S.gaps(state,untyped).people.required,null);assert.equal(S.gaps(state,untyped).people.open,null);assert.equal(S.gaps(state,untyped).people.known,false);
 const untimed={...need,startTime:'',endTime:''};assert.deepEqual(S.gaps(state,untimed).people.windows,[]);assert.equal(S.gaps(state,untimed).people.openHours,null);
 delete state.resources.byId.LISA.workIntervals;state.planningAssignments.push(book());let result=S.gaps(state,need);
 assert.equal(result.people.known,false);assert.equal(result.people.assigned,null);assert.equal(result.people.openHours,null);assert.equal(result.people.unknownAssignedCount,1);assert.equal(result.people.knownAssignedHours,16);
 state.planningAssignments[1]=book({startTime:'',endTime:'',bookingMode:'daily-hours',hours:4});result=S.gaps(state,need);assert.equal(result.people.knownUntimedHours,4);assert.equal(result.people.openHours,null);assert.equal(result.people.knownAssignedHours,16);
});
test('explicit needed time includes lunch; a known roster break is visible rather than silently exempted',()=>{
 const {state,need}=fixture();need.requiredPeople=2;need.resourceRequirements=[];for(const id of ['JAN','PIET'])state.resources.byId[id].breaks=[{start:'12:00',end:'12:30'}];
 const result=S.gaps(state,need);assert.equal(result.people.known,true);assert.equal(result.people.openHours,1);assert.deepEqual(result.people.windows.filter(row=>row.open>0),[{start:'12:00',end:'12:30',required:2,assigned:0,open:2,known:true}]);
});
test('a requirement-specific time window and a partial crane booking keep exact uncovered intervals',()=>{
 const {state,need}=fixture();need.resourceRequirements=[{id:'crane',type:'machine',quantity:1,startTime:'10:00',endTime:'14:00'}];state.planningAssignments.push(book({resourceBookings:[{resourceId:'CRANE',quantity:1}]}));
 const result=S.gaps(state,need).resources[0];assert.equal(result.requiredHours,4);assert.equal(result.assignedHours,2);assert.equal(result.openHours,2);assert.deepEqual(result.windows,[{start:'10:00',end:'12:00',required:1,assigned:1,open:0,known:true},{start:'12:00',end:'14:00',required:1,assigned:0,open:1,known:true}]);
});
test('malformed requirement identities, quantities, fields and partial time windows fail without mutation',()=>{
 const {need}=fixture(),before=JSON.stringify(need);
 for(const resourceRequirements of [null,{},Array(101).fill({id:'a',type:'machine',quantity:1}),[{id:'a',type:'machine',quantity:0}],[{id:'a',type:'machine',quantity:Infinity}],[{id:'a',type:'employee',quantity:1}],[{id:'a',type:'machine',quantity:1,startTime:'08:00'}],[{id:'a',type:'machine',quantity:1,startTime:'16:00',endTime:'08:00'}],[{id:'a',type:'machine',quantity:1,unexpected:true}],[{id:'a',type:'machine',quantity:1},{id:'a',type:'tool',quantity:1}]])assert.throws(()=>S.shape({...need,resourceRequirements}),error=>error.code==='STAFFING_INVALID');
 assert.equal(JSON.stringify(need),before);assert.notEqual(S.shape(need)[0],need.resourceRequirements[0]);
});
test('catalog validation rejects stale IDs, wrong types or units and an unrelated inactive new need',()=>{
 const {state,need}=fixture(),before=JSON.stringify(state);
 for(const requirement of [{id:'a',type:'machine',resourceId:'STALE',quantity:1},{id:'a',type:'tool',resourceId:'CRANE',quantity:1},{id:'a',type:'machine',resourceId:'CRANE',quantity:1,unit:'kg'},{id:'a',type:'unregistered',quantity:1}]){
  const result=S.validateChanges(state,[{...need,resourceRequirements:[requirement]}]);assert.equal(result.ok,false);assert.equal(result.errors[0].code,'STAFFING_INVALID');
 }
 assert.equal(JSON.stringify(state),before);state.resources.byId.CRANE.active=false;
 assert.equal(S.validateChanges(state,[{...need,id:'NEW',resourceRequirements:[{id:'a',type:'machine',resourceId:'CRANE',quantity:1}]}]).ok,false);
});
test('reservation-only rows add coverage but never introduce their own master need',()=>{
 const {state}=fixture(),reservation=book({resourceRequirements:[{id:'crane',type:'machine',quantity:1}]});const result=S.gaps(state,reservation);
 assert.equal(result.people.required,null);assert.equal(result.people.open,null);assert.equal(result.resources[0].required,null);assert.equal(result.resources[0].open,null);assert.equal(result.known,false);
});

test('mixed pool units cannot be added together or silently treated as pieces',()=>{
 const {state,need}=fixture();state.resources.byId.KG={id:'KG',type:'tool',planningMode:'pool',quantity:100,unit:'kg',workIntervals:[{start:'08:00',end:'16:00'}]};need.resourceRequirements=[{id:'tools',type:'tool',quantity:4}];need.resourceBookings=[{resourceId:'TOOLS',quantity:2},{resourceId:'KG',quantity:2}];
 const ambiguous=S.gaps(state,need).resources[0];assert.equal(ambiguous.known,false);assert.equal(ambiguous.assigned,null);assert.equal(ambiguous.open,null);assert.equal(ambiguous.unit,'');assert.equal(S.validateChanges(state,[need]).ok,false);
 need.resourceRequirements[0].unit='stuks';const separated=S.gaps(state,need).resources[0];assert.equal(separated.known,true);assert.equal(separated.assigned,2);assert.equal(separated.open,2);assert.equal(separated.assignedHours,16);assert.equal(S.validateChanges(state,[need]).ok,true);
});
test('an unresolvable booked resource is unknown coverage rather than a confirmed empty resource need',()=>{
 const {state,need}=fixture();need.resourceBookings=[{resourceId:'STALE',quantity:1}];const result=S.gaps(state,need).resources[0];assert.equal(result.known,false);assert.equal(result.open,null);assert.equal(result.openHours,null);assert.equal(result.unknownAssignedCount,1);
});

test('a persisted source override replaces its older Gantt view instead of counting both sets of people',()=>{
 const {state,need}=fixture(),override={...clone(need),id:'dp_NEED',sourceAssignmentId:'NEED',employeeIds:['JAN']};const result=S.gaps(state,need,{all:[need,override,clone(override)]});assert.equal(result.people.assigned,1);assert.equal(result.people.assignedHours,8);assert.equal(result.people.openHours,16);
});
test('invalid or unlinked dates do not manufacture a dated need and requirement-only catalogue hints are not real reservations',()=>{
 const {state,need}=fixture();assert.equal(S.gaps(state,{...need,date:'2026-02-30'}).people.required,null);assert.equal(S.gaps(state,{...need,projectId:''}).people.open,null);state.resources.byId.CRANE.planningMode='requirement';need.resourceBookings=[{resourceId:'CRANE',quantity:1}];const result=S.gaps(state,need).resources[0];assert.equal(result.known,false);assert.equal(result.assigned,null);assert.equal(result.openHours,null);
});

test('unrelated taskless work in the same project and day cannot satisfy a manual staffing or machine need',()=>{
 const {state,need}=fixture();need.ganttTaskId='';state.planningAssignments.push(book({id:'INDEPENDENT',ganttTaskId:'',startTime:'08:00',endTime:'16:00',resourceBookings:[{resourceId:'CRANE',quantity:1}]}));const result=S.gaps(state,need);assert.equal(result.people.assigned,2);assert.equal(result.people.open,1);assert.equal(result.people.openHours,8);assert.equal(result.resources[0].assigned,0);assert.equal(result.resources[0].open,1);
});
test('only an explicit manual need identity, source or range link lets a continuation fill its coverage',()=>{
 for(const provenance of [{carriedFromId:'NEED'},{rangeRootId:'NEED'},{sourceAssignmentId:'NEED'}]){
  const {state,need}=fixture();need.ganttTaskId='';state.planningAssignments.push(book({id:'LINKED',ganttTaskId:'',startTime:'08:00',endTime:'16:00',resourceBookings:[{resourceId:'CRANE',quantity:1}],...provenance}));const result=S.gaps(state,need);
  // A sourceAssignmentId is an override of the same stored identity; it replaces
  // its old projection rather than adding another independent crew to it.
  if(provenance.sourceAssignmentId){assert.equal(result.people.assigned,1);assert.equal(result.people.open,2);}else{assert.equal(result.people.assigned,3);assert.equal(result.people.open,0);}
  assert.equal(result.resources[0].assigned,1);assert.equal(result.resources[0].open,0);
 }
 const {state,need}=fixture();need.ganttTaskId='';need.rangeRootId='RANGE';state.planningAssignments.push(book({id:'CONTINUATION',ganttTaskId:'',startTime:'08:00',endTime:'16:00',rangeRootId:'RANGE'}));assert.equal(S.gaps(state,need).people.open,0);
});
test('separate manual needs copied from one ancestor are still separate declared work',()=>{
 const {state,need}=fixture();need.ganttTaskId='';need.carriedFromId='COPY-PARENT';state.planningAssignments.push(book({id:'SIBLING',ganttTaskId:'',startTime:'08:00',endTime:'16:00',carriedFromId:'COPY-PARENT',resourceBookings:[{resourceId:'CRANE',quantity:1}]}));const result=S.gaps(state,need);assert.equal(result.people.open,1);assert.equal(result.resources[0].open,1);
});

test('H08 explicit booking breaks reduce employee coverage without interrupting the machine reservation',()=>{
 const {state,need}=fixture();
 Object.assign(need,{breakOffsetMinutes:180,breakDurationMinutes:30,resourceBookings:[{resourceId:'CRANE',quantity:1}]});
 const result=S.gaps(state,need);
 assert.equal(result.people.assignedHours,15);
 assert.equal(result.resources[0].assignedHours,8);
 assert.deepEqual(result.people.windows[1],{start:'11:00',end:'11:30',required:3,assigned:0,open:3,known:true});
});
