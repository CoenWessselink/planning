import {test} from 'node:test';
import assert from 'node:assert/strict';
import '../../../js/core/planning-calendar-model.js';
import '../../../js/core/dayplanning_model.js';
const M=globalThis.CWS_DayPlanningModel;
function fixture(){return {settings:{tables:{departments:[{id:'A',name:'A'},{id:'B',name:'B'}]},calendar:{workweek:{1:true,2:true,3:true,4:true,5:true}}},resources:{order:['A1','A2','B1'],byId:{A1:{id:'A1',name:'One',type:'employee',dept:'A',daily:8},A2:{id:'A2',name:'Two',type:'employee',dept:'A'},B1:{id:'B1',name:'Other',type:'employee',dept:'B',daily:4}}},projects:{order:['P'],byId:{P:{id:'P',name:'Project'}},deptHours:[]},ganttV2:{byProject:{}},planningAssignments:[]};}
const selected=(hours=2,extra={})=>[M.normalize({id:'work',projectId:'P',date:'2026-12-07',departmentId:'A',employeeIds:['A1'],bookingMode:'daily-hours',hours,actualHours:1,remainingHours:1,...extra})];
const roster=metrics=>({hours:metrics.rosterHours,knownHours:metrics.knownRosterHours,known:metrics.rosterKnown,timesKnown:metrics.rosterTimesKnown});
class CountSupply extends Map{sets=0;set(key,value){this.sets++;return super.set(key,value);}}

test('warm roster aggregate survives supply eviction while selected demand, actuals and effort remain fresh',()=>{
 const state=fixture(),render=M.renderContext(state,{companyId:'one',role:'admin'}),context=render.context;context.supply=new CountSupply();
 const first=M.metrics(state,selected(),'2026-12-07',{context});assert.deepEqual(roster(first),{hours:null,knownHours:8,known:false,timesKnown:false});assert.equal(context.supply.sets,2);
 context.supply.clear();context.supply.sets=0;const second=M.metrics(state,selected(5,{actualHours:3,remainingHours:2}),'2026-12-07',{context});assert.deepEqual(roster(second),roster(first));assert.equal(context.supply.sets,0,'the whole roster is reused after the bounded daily supply cache is evicted');assert.equal(second.requiredHours,5);assert.equal(second.assignedHours,5);assert.equal(second.actualHours,3);assert.equal(second.remainingHours,2);
 const unknown=M.metrics(state,selected(null),'2026-12-07',{context});assert.equal(unknown.requiredHours,null);assert.equal(unknown.assignedHours,null);assert.equal(unknown.freeRosterHours,null);assert.equal(unknown.knownAssignedHours,0);
});

test('roster keys use exact people and days and retain closed-calendar semantics with a bounded entry count',()=>{
 const state=fixture();state.settings.calendar.overrides={'2026-12-08':true};const context=M.renderContext(state,{companyId:'one'}).context;
 assert.equal(M.metrics(state,[],'2026-12-07',{context,departmentId:'B'}).rosterHours,4);assert.equal(M.metrics(state,[],'2026-12-08',{context,departmentId:'B'}).rosterHours,0);assert.equal(M.metrics(state,[],'2026-12-07',{context,departmentId:'A'}).rosterHours,null);
 assert.equal(M.metrics(state,[],'',{context,departmentId:'B',start:'2026-12-07',end:'2026-12-08'}).rosterHours,4);assert.equal(M.metrics(state,[],'',{context,departmentId:'B',start:'2026-12-09',end:'2026-12-10'}).rosterHours,8);
 for(let i=0;i<40;i++)M.metrics(state,[],M.addDays('2026-12-01',i),{context,departmentId:'B'});assert.equal(context.rosterAggregates.size,32);assert.ok(context.supply.size<=50000);
});

test('business data and full access scope replace the render context and its aggregate cache',()=>{
 const state=fixture(),scope={companyId:'one',email:'owner@example.test',role:'admin'},first=M.renderContext(state,scope);M.metrics(state,[],'2026-12-07',{context:first.context,departmentId:'B'});
 const ui=structuredClone(state);ui.ui={date:'2027-01-01',query:'different selection'};assert.equal(M.renderContext(ui,scope,first),first);
 for(const changedScope of [{...scope,companyId:'two'},{...scope,role:'viewer'},{...scope,projectGrants:[{projectId:'P',role:'viewer'}]}]){const next=M.renderContext(state,changedScope,first);assert.notEqual(next.context,first.context);assert.equal(next.context.rosterAggregates,undefined);}
 const changed=structuredClone(state);changed.resources.byId.B1.daily=1;const next=M.renderContext(changed,scope,first);assert.notEqual(next.context,first.context);assert.equal(M.metrics(changed,[],'2026-12-07',{context:next.context,departmentId:'B'}).rosterHours,1);
});
