import {materialOrigin,materialRemote} from './material-planning.js';

const rows=value=>Array.isArray(value)?value:[];
const text=value=>typeof value==='string'?value.trim():'';
const none=()=>({materialActions:[],materialStatus:'none'});

// The caller has already checked that this exact saved assignment belongs to
// the signed-in employee. A Material-owned resource is deliberately not booked
// again in Planning. Match the explicit project/task link and active mappings,
// never a resource name, free-text requirement, date or another project.
export function personalMaterialLinks(item,link,mappings,remote,origin){
  const projectId=text(item?.projectId),taskId=text(item?.ganttTaskId||item?.sourceTaskId);
  if(!projectId||!taskId||remote?.canonicalSource!=='cws-material'||remote.link?.id!==link.link_id||
      !text(remote.materialCompanyId)||remote.materialCompanyId.length>160)return [];
  const project=rows(remote.mappings?.projects).find(p=>p.planningProjectId===projectId);
  if(!project)return [];
  const active=new Map(rows(mappings).filter(m=>m.status==='active').map(m=>[m.planning_resource_id,m]));
  const seen=new Set(),actions=[];
  for(const row of rows(remote.reservations)){
    if(!row||!text(row.id)||row.id.length>160||seen.has(row.id)||row.archived||
       row.source!=='cws-planning'||row.sourceLinkId!==link.link_id||
       row.planningProjectId!==projectId||row.sourceProjectId!==projectId||row.projectId!==project.materialProjectId||
       row.sourceTaskId!==taskId||!['active','fulfilled'].includes(row.status)||
       !['asset','material'].includes(row.resourceType))continue;
    const mapped=active.get(row.planningResourceId),resourceId=row.resourceType==='asset'?row.assetId:row.materialId;
    if(!mapped||mapped.material_type!==row.resourceType||mapped.material_resource_id!==resourceId||
       !rows(remote.mappings?.resources).some(m=>m.planningResourceId===row.planningResourceId&&m.resourceType===row.resourceType&&m.materialResourceId===resourceId))continue;
    const quantity=Number(row.quantity),issued=Number(row.issuedQuantity),returned=Number(row.returnedQuantity);
    if(![quantity,issued,returned].every(Number.isFinite)||quantity<=0||issued<0||returned<0||returned>issued||issued>quantity)continue;
    const resource=rows(row.resourceType==='asset'?remote.assets:remote.materials).find(r=>r.id===resourceId);
    if(!resource)continue;
    seen.add(row.id);
    const label=text(resource.name||row.name||resource.code||row.id).slice(0,240);
    const add=action=>{
      const url=new URL('/app/',origin);url.searchParams.set('company',remote.materialCompanyId);url.searchParams.set('planningAction',action);url.hash='planning/'+encodeURIComponent(row.id);
      actions.push({action,label,href:url.href,reservationId:row.id});
    };
    if(row.status==='active'&&quantity-issued>0)add('issue');
    // Consumables have a separate real stock receipt workflow, not a return.
    if(issued-returned>0&&(row.resourceType==='asset'||(row.inventoryMode||resource.inventoryMode)==='reusable'))add('return');
  }
  return actions;
}

export async function personalMaterialWork(context,ctx,item){
  if(!text(item?.projectId)||!text(item?.ganttTaskId||item?.sourceTaskId)||
     ctx.supportSession||ctx.user?.supportReadOnly||ctx.user?.accessScope!=='company'||
     !['admin','planner','viewer'].includes(ctx.user?.role))return none();
  try{
    const link=await ctx.db.prepare("SELECT * FROM cws_material_links WHERE company_id=? AND status='active'").bind(ctx.tenantId).first();
    if(!link)return none();
    const mapping=await ctx.db.prepare("SELECT * FROM cws_material_resource_links WHERE company_id=? AND status='active'").bind(ctx.tenantId).all();
    if(!mapping.results?.length)return none();
    const remote=await materialRemote(context,ctx,link,'overview');
    // Mapping edits and revocation increment link.version; do not hand out
    // links assembled from a stale mapping during the remote read.
    const current=await ctx.db.prepare("SELECT link_id FROM cws_material_links WHERE company_id=? AND link_id=? AND version=? AND status='active'").bind(ctx.tenantId,link.link_id,link.version).first();
    if(!current)return {materialActions:[],materialStatus:'unavailable'};
    const materialActions=personalMaterialLinks(item,link,mapping.results,remote,materialOrigin(context.env));
    return {materialActions,materialStatus:materialActions.length?'available':'none'};
  }catch{
    // My Work remains usable during a Material outage. No cached reservation,
    // broadened permissions or local stock mutation is substituted.
    return {materialActions:[],materialStatus:'unavailable'};
  }
}
