/* Team membership is captured per booking; later master edits never expand it. */
(function(root){
 'use strict';
 const list=x=>Array.isArray(x)?x:[],obj=x=>x&&typeof x==='object'&&!Array.isArray(x),copy=x=>JSON.parse(JSON.stringify(x)),unique=x=>[...new Set(list(x).map(String).filter(Boolean))].sort(),id=x=>typeof x==='string'&&x.length>0&&x.length<=500&&!['__proto__','constructor','prototype'].includes(x);
 const stable=x=>JSON.stringify(x,(_,v)=>obj(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);
 const fail=()=>{throw Error('TEAM_SNAPSHOT_INVALID');};
 function shape(row){
  if(row.teamSnapshots===undefined)return '';
  if(!Array.isArray(row.teamSnapshots)||row.teamSnapshots.length>100||new Set(row.teamSnapshots.map(s=>s?.teamId)).size!==row.teamSnapshots.length)return 'TEAM_SNAPSHOT_INVALID';
  for(const s of row.teamSnapshots)if(!obj(s)||Object.keys(s).some(k=>!['version','teamId','name','employeeIds','resourceBookings'].includes(k))||s.version!==1||!id(s.teamId)||typeof s.name!=='string'||!s.name.trim()||s.name.length>240||!Array.isArray(s.employeeIds)||s.employeeIds.length>500||s.employeeIds.some(x=>!id(x))||unique(s.employeeIds).length!==s.employeeIds.length||!Array.isArray(s.resourceBookings)||s.resourceBookings.length>500||new Set(s.resourceBookings.map(b=>b?.resourceId)).size!==s.resourceBookings.length||s.resourceBookings.some(b=>!obj(b)||Object.keys(b).some(k=>!['resourceId','quantity'].includes(k))||!id(b.resourceId)||!Number.isFinite(b.quantity)||b.quantity<=0||b.quantity>1e9))return 'TEAM_SNAPSHOT_INVALID';
  return '';
 }
 function activeTeam(state,teamId){
  const team=state.settings?.datasets?.teams?.byId?.[teamId];if(!team||team.active===false||team.archived||team.deleted||team.deletedAt||!String(team.name||'').trim())fail();return team;
 }
 function capture(state,teamId){
  const team=activeTeam(state,teamId);
  const resources=root.CWS_DayPlanningModel?.resources(state)||Object.entries(state.resources?.byId||{}).map(([id,row])=>({...row,id})),byId=new Map(resources.map(row=>[row.id,row])),employeeIds=unique(team.employeeIds),bookings=new Map();
  for(const employee of employeeIds){const r=byId.get(employee);if(!r||r.type!=='employee'||r.active===false)fail();}
  for(const b of list(team.resourceBookings)){if(!id(b.resourceId)||!Number.isFinite(Number(b.quantity))||Number(b.quantity)<=0)fail();bookings.set(b.resourceId,{resourceId:b.resourceId,quantity:Number(b.quantity)});}
  for(const key of ['equipmentIds','toolIds','vehicleIds','workspaceIds'])for(const resourceId of unique(team[key]))if(!bookings.has(resourceId))bookings.set(resourceId,{resourceId,quantity:1});
  for(const b of bookings.values()){const r=byId.get(b.resourceId);if(!r||r.active===false||r.type==='employee')fail();}
  const result={version:1,teamId,name:String(team.name).trim(),employeeIds,resourceBookings:[...bookings.values()].sort((a,b)=>a.resourceId.localeCompare(b.resourceId))};if(!employeeIds.length&&!bookings.size||shape({teamSnapshots:[result]}))fail();return result;
 }
 function attach(state,row,teamId){
  if(!list(row.teamIds).includes(teamId))activeTeam(state,teamId);
  const remembered=list(row.teamSnapshots).find(s=>s.teamId===teamId);
  const snapshot=remembered?copy(remembered):capture(state,teamId),next=copy(row),bookings=new Map(list(next.resourceBookings).map(b=>[b.resourceId,b]));next.employeeIds=unique(list(next.employeeIds).concat(snapshot.employeeIds));for(const b of snapshot.resourceBookings)bookings.set(b.resourceId,{resourceId:b.resourceId,quantity:Math.max(Number(bookings.get(b.resourceId)?.quantity)||0,b.quantity)});next.resourceBookings=[...bookings.values()];next.teamSnapshots=remembered?list(next.teamSnapshots):list(next.teamSnapshots).concat(snapshot);next.teamIds=unique(list(next.teamIds).concat(teamId));return next;
 }
 function detach(state,row,teamId){const next=copy(row);next.teamIds=unique(list(next.teamIds).filter(id=>id!==teamId));return next;}
 function validateChanges(beforeState,nextState){
  const old=new Map(list(beforeState.planningAssignments).map(row=>[row.id,row]));
  for(const row of list(nextState.planningAssignments)){
   if(shape(row))fail();const previous=old.get(row.id),snapshots=list(row.teamSnapshots),prior=list(previous?.teamSnapshots);
   if(!snapshots.length&&list(row.teamIds).length&&stable(row.teamIds)===stable(previous?.teamIds)&&!prior.length)continue;
   if(unique(row.teamIds).length!==list(row.teamIds).length||list(row.teamIds).some(id=>!snapshots.some(s=>s.teamId===id)))fail();
   // A historical snapshot proves the copied membership, not permission to
   // create a new active team binding after its master has been archived.
   // Existing bookings and detached individual copies retain their history.
   for(const teamId of list(row.teamIds))if(!list(previous?.teamIds).includes(teamId))activeTeam(nextState,teamId);
   for(const snapshot of snapshots){const before=prior.find(s=>s.teamId===snapshot.teamId),origin=old.get(row.seriesSourceId||row.carriedFromId||row.transferFromAssignmentId),copied=list(origin?.teamSnapshots).some(s=>stable(s)===stable(snapshot));if(before?stable(before)!==stable(snapshot):!copied&&stable(capture(nextState,snapshot.teamId))!==stable(snapshot))fail();if(list(row.teamIds).includes(snapshot.teamId)&&(snapshot.employeeIds.some(id=>!list(row.employeeIds).includes(id))||snapshot.resourceBookings.some(b=>!list(row.resourceBookings).some(r=>r.resourceId===b.resourceId&&Number(r.quantity)>=b.quantity))))fail();}
   for(const removed of prior.filter(s=>!snapshots.some(n=>n.teamId===s.teamId)))fail();
  }
  return true;
 }
 root.CWSPlanboardTeams=Object.freeze({capture,attach,detach,shape,validateChanges});
})(typeof window!=='undefined'?window:globalThis);
