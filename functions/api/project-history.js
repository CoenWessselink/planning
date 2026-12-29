import {requireCompanyContext} from './_tenancy.js';
import {requireModule,hasModule,isModularPlan} from './_module_scope.js';
import {readActiveState} from './_state_storage.js';
import {isProjectScoped,projectStateView} from './_project_scope.js';
import {canViewAudit,json,errorResponse,httpError,optionsResponse} from './_shared.js';
const invalid=()=>httpError('Projecthistorie niet beschikbaar.',404,'PROJECT_HISTORY_NOT_FOUND');
export async function onRequestGet(context){
 try{
  const {db,user,tenantId}=await requireCompanyContext(context);requireModule(user,'projecten','gantt');
  if(!canViewAudit(user)||isProjectScoped(user))throw httpError('Geen rechten voor wijzigingshistorie.',403,'PROJECT_HISTORY_FORBIDDEN');
  const url=new URL(context.request.url),projectId=url.searchParams.get('projectId'),taskId=url.searchParams.get('taskId')||'';
  const ganttAllowed=hasModule(user,'gantt');if(taskId&&!ganttAllowed)throw invalid();
  if(typeof projectId!=='string'||!projectId||projectId.length>200||taskId.length>200)throw invalid();
  const resolved=await readActiveState(db,{recover:false}),visible=projectStateView(resolved.state||{},user);
  if(!visible.projects?.byId?.[projectId]||visible.projects.byId[projectId].deletedAt)throw invalid();
  if(taskId&&!(visible.ganttV2?.byProject?.[projectId]?.rows||[]).some(row=>String(row.id)===taskId))throw invalid();
  const cursor=url.searchParams.get('cursor');if(cursor&&(!/^[1-9]\d*$/.test(cursor)||!Number.isSafeInteger(Number(cursor))))throw invalid();
  const values=[tenantId,projectId];let task='';if(taskId){task=" AND json_extract(change.value,'$.taskId')=?";values.push(taskId);}
  const showAssignments=ganttAllowed&&(hasModule(user,'planbord')||!isModularPlan(user.planKey)&&hasModule(user,'capaciteit'));
  const excludeAssignments=showAssignments?'':" AND json_extract(change.value,'$.path') NOT LIKE 'planningAssignments.%' AND instr(json_extract(change.value,'$.path')||'.','.planWork.')=0";
  const prefix='projects.byId.'+projectId+'.',pathGate=ganttAllowed?'':" AND substr(json_extract(change.value,'$.path'),1,?)=?";if(!ganttAllowed)values.push(prefix.length,prefix);
  let older='';if(cursor){older=' AND id<?';values.push(Number(cursor));}
  const rows=await db.prepare(`SELECT id,actor_email,created_at,metadata_json FROM audit_log WHERE tenant_id=? AND action='state_saved' AND EXISTS(SELECT 1 FROM json_each(audit_log.metadata_json,'$.changes') AS change WHERE json_extract(change.value,'$.projectId')=?${task}${pathGate}${excludeAssignments})${older} ORDER BY id DESC LIMIT 61`).bind(...values).all();
  const events=(rows.results||[]).slice(0,60).map(row=>{let meta={};try{meta=JSON.parse(row.metadata_json);}catch{}return{id:row.id,actor:row.actor_email,at:row.created_at,version:meta.version,changes:(Array.isArray(meta.changes)?meta.changes:[]).filter(change=>change.projectId===projectId&&(!taskId||change.taskId===taskId)&&(showAssignments||(!String(change.path).startsWith('planningAssignments.')&&!(String(change.path)+'.').includes('.planWork.')))&&(ganttAllowed||String(change.path).startsWith('projects.byId.'+projectId+'.'))),truncated:!!meta.changesTruncated};});
  return json({ok:true,projectId,taskId,events,hasMore:(rows.results||[]).length>60,nextCursor:(rows.results||[]).length>60?events.at(-1)?.id:null});
 }catch(error){return errorResponse(error);}
}
export function onRequestOptions(context){return optionsResponse('GET,OPTIONS',context.request);}
export function onRequest(){return json({ok:false},405,{Allow:'GET,OPTIONS'});}
