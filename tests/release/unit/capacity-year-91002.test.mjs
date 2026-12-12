import {test} from 'node:test';
import assert from 'node:assert/strict';
import '../../../js/core/capacity-r02-model.js';

test('jaarcontrole met 366 dagen, verlof, sluiting, extra zaterdag en gesplitste daginzet',()=>{
  const M=globalThis.CWS_CapacityModel,dates=M.rangeDays('2028-01-01','2028-12-31');
  assert.equal(dates.length,366);
  const employees=Array.from({length:36},(_,i)=>({
    id:'E'+i,dept:i<24?'PR':'MO',active:i!==35,ma:8,di:8,wo:8,do:8,vr:i%2?4:8,za:4,zo:0,
    overrides:{[dates[60+i]]:true}
  }));
  const projects={byId:{},order:[],deptHours:[]};
  const state={settings:{calendar:{overrides:{'2028-02-29':true,'2028-04-15':false,'2028-12-25':true}},
    tables:{departments:[{id:'PR',name:'Productie'},{id:'MO',name:'Montage'}],employees,calendar:[]}},
    projects,gantt:{sourcesByDay:{}},planningAssignments:[],capacity:{availabilityOverrides:{}}};
  for(const [id,status] of [['live','Ingepland'],['future','In te plannen'],['closed','Gereed']]){
    projects.order.push(id);projects.byId[id]={id,status};
  }
  let supply=0,days=0;
  for(const date of dates){
    const wd=new Date(date+'T00:00:00Z').getUTCDay();
    if((wd===0||wd===6)&&date!=='2028-04-15'||date==='2028-02-29'||date==='2028-12-25')continue;
    days++;
    for(let i=0;i<35;i++)if(date!==dates[60+i])supply+=wd===6||wd===5&&i%2?4:8;
    state.gantt.sourcesByDay[date]={PR:[
      {projectId:'live',taskId:'T',hours:6},{projectId:'live',taskId:'T',hours:6},
      {projectId:'future',taskId:'T',hours:3},{projectId:'closed',taskId:'T',hours:9}]};
  }
  state.planningAssignments.push({id:'moved',sourceAssignmentId:'gantt_2028-01-03_PR_live_T',
    sourceDate:'2028-01-03',sourceDepartmentId:'PR',sourceProjectId:'live',sourceTaskId:'T',
    sourceHours:2,departmentId:'MO',date:'2028-01-04',hours:2,projectId:'live',employeeIds:['E25']});
  const snapshot=JSON.stringify(state);
  for(const mode of ['day','week','month','year']){
    const opts={start:dates[0],end:dates.at(-1),mode,status:'Ingepland'};
    const m=M.build(state,opts);
    assert.equal(m.availableTotal,supply);
    assert.equal(m.plannedTotal,days*6);
    assert.equal(m.remainingTotal,supply-days*6);
    assert.equal(m.demandTotal(null,'MO'),2);
    assert.equal(m.projects.length,1);
    if(mode==='day'){
      assert.equal(m.totalSupply[dates.indexOf('2028-02-29')],0);
      assert.equal(m.totalSupply[dates.indexOf('2028-04-15')],140);
    }
    assert.equal(M.build(state,{...opts,status:'In te plannen'}).plannedTotal,days*3);
  }
  assert.equal(JSON.stringify(state),snapshot);
});
