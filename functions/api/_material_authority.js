import {httpError,tenantIdForDb} from './_shared.js';
import {readActiveState} from './_state_storage.js';

const rows=value=>Array.isArray(value)?value:[];
function bookings(state,id){
  return globalThis.CWS_DayPlanningModel.list(state).filter(a=>!a.deleted&&!a.deletedAt&&!['cancelled','geannuleerd'].includes(a.status)).flatMap(a=>rows(a.resourceBookings).filter(b=>b.resourceId===id).map(b=>({id:a.id,projectId:a.projectId,date:a.date,startTime:a.startTime,endTime:a.endTime,quantity:b.quantity}))).sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b)));
}
function gate(db,companyId,link){
  const id=crypto.randomUUID(),sql=link?"EXISTS(SELECT 1 FROM cws_material_links WHERE company_id=? AND status='active' AND version=?)":"NOT EXISTS(SELECT 1 FROM cws_material_links WHERE company_id=? AND status='active')";
  return [db.prepare(`INSERT INTO cws_material_authority_checks(id,allowed) SELECT ?,CASE WHEN ${sql} THEN 1 ELSE 0 END`).bind(id,companyId,...(link?[link.version]:[])),db.prepare('DELETE FROM cws_material_authority_checks WHERE id=?').bind(id)];
}
export async function materialStateAuthority(db,before,after){
  const companyId=tenantIdForDb(db),link=await db.prepare("SELECT * FROM cws_material_links WHERE company_id=? AND status='active'").bind(companyId).first();
  if(link){
    const mapped=await db.prepare('SELECT planning_resource_id FROM cws_material_resource_links WHERE company_id=?').bind(companyId).all();
    for(const row of mapped.results||[])if(JSON.stringify(bookings(before,row.planning_resource_id))!==JSON.stringify(bookings(after,row.planning_resource_id)))throw httpError('Dit middel is gekoppeld aan CWS Materiaal. Wijzig de inzet via Materiaalplanning, zodat dezelfde reservering en beschikbaarheid worden gebruikt.',409,'MATERIAL_LINK_CANONICAL_REQUIRED');
  }
  return ()=>gate(db,companyId,link);
}
export async function prepareMaterialResourceMapping(ctx,input){
  const state=await readActiveState(ctx.db,{recover:false}),today=new Date().toISOString().slice(0,10),id=String(input.planningResourceId);
  if(bookings(state.state||{},id).some(b=>String(b.date||'')>=today))throw httpError('Dit middel heeft nog toekomstige lokale inzet. Zet die inzet eerst over voordat u het koppelt aan CWS Materiaal.',409,'MATERIAL_LINK_LOCAL_BOOKINGS');
  const link=await ctx.db.prepare("SELECT * FROM cws_material_links WHERE company_id=? AND status='active'").bind(ctx.tenantId).first();
  if(!link)throw httpError('De koppeling is intussen ingetrokken.',409,'MATERIAL_LINK_NOT_CONNECTED');
  const prior=await ctx.db.prepare('SELECT * FROM cws_material_resource_links WHERE company_id=? AND planning_resource_id=?').bind(ctx.tenantId,id).first(),requestId=crypto.randomUUID(),check=crypto.randomUUID();
  await ctx.db.batch([
    ctx.db.prepare("INSERT INTO cws_material_authority_checks(id,allowed) SELECT ?,CASE WHEN EXISTS(SELECT 1 FROM app_state WHERE tenant_id=? AND state_key='main' AND version=?) AND EXISTS(SELECT 1 FROM cws_material_links WHERE company_id=? AND status='active' AND version=?) THEN 1 ELSE 0 END").bind(check,ctx.tenantId,state.activeVersion??state.version,ctx.tenantId,link.version),
    ctx.db.prepare("INSERT INTO cws_material_resource_links(company_id,planning_resource_id,material_type,material_resource_id,status,request_id) VALUES(?,?,?,?,'pending',?) ON CONFLICT(company_id,planning_resource_id) DO UPDATE SET material_type=excluded.material_type,material_resource_id=excluded.material_resource_id,status='pending',request_id=excluded.request_id,updated_at=CURRENT_TIMESTAMP").bind(ctx.tenantId,id,input.resourceType,input.materialResourceId,requestId),
    ctx.db.prepare('UPDATE cws_material_links SET version=version+1,updated_at=CURRENT_TIMESTAMP WHERE company_id=?').bind(ctx.tenantId),
    ctx.db.prepare('DELETE FROM cws_material_authority_checks WHERE id=?').bind(check)
  ]);
  return {id,requestId,prior};
}
export async function finishMaterialResourceMapping(ctx,operation,{success=false,uncertain=false}={}){
  const {id,requestId,prior}=operation,statements=[];
  if(success||uncertain)statements.push(ctx.db.prepare('UPDATE cws_material_resource_links SET status=?,updated_at=CURRENT_TIMESTAMP WHERE company_id=? AND planning_resource_id=? AND request_id=?').bind(success?'active':'uncertain',ctx.tenantId,id,requestId));
  else if(prior)statements.push(ctx.db.prepare('UPDATE cws_material_resource_links SET material_type=?,material_resource_id=?,status=?,request_id=?,updated_at=CURRENT_TIMESTAMP WHERE company_id=? AND planning_resource_id=? AND request_id=?').bind(prior.material_type,prior.material_resource_id,prior.status,prior.request_id,ctx.tenantId,id,requestId));
  else statements.push(ctx.db.prepare('DELETE FROM cws_material_resource_links WHERE company_id=? AND planning_resource_id=? AND request_id=?').bind(ctx.tenantId,id,requestId));
  statements.push(ctx.db.prepare('UPDATE cws_material_links SET version=version+1,updated_at=CURRENT_TIMESTAMP WHERE company_id=?').bind(ctx.tenantId));
  await ctx.db.batch(statements);
}
