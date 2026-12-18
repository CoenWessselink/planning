import {notificationScope,validateRecipients} from '../_activity_notifications.js';
import {requireCompanyContext} from '../_tenancy.js';
import {requireModule} from '../_module_scope.js';
import {readActiveState} from '../_state_storage.js';
import {isProjectScoped,projectStateView,authorizeProjectState,canWriteProjectState} from '../_project_scope.js';
import {authorizeDepartmentState} from '../_department_scope.js';
import {assertSameOrigin,canViewAudit,canWriteState,json,errorResponse,httpError,optionsResponse} from '../_shared.js';
import {readJsonBody} from '../_validation.js';

async function guard(context,id,write=false){
  const scope=await requireCompanyContext(context,{requireExpectedCompany:write});
  requireModule(scope.user,'capaciteit','afdelingsplanning','werkvoorraad','planbord');
  const resolved=await readActiveState(scope.db,{recover:true}),state=resolved.state||{};
  const visible=isProjectScoped(scope.user)?projectStateView(state,scope.user):state;
  const row=(visible.planningAssignments||[]).find(row=>row.id===id);
  if(!row)throw httpError('Werkpakket niet beschikbaar.',404,'ACTIVITY_NOT_FOUND');
  if(write){
    if(isProjectScoped(scope.user)?!canWriteProjectState(scope.user):!canWriteState(scope.user)&&!canWriteProjectState(scope.user)&&scope.user.role!=='afdelingsplanner')throw httpError('Geen rechten om een reactie toe te voegen.',403,'ACTIVITY_COMMENT_FORBIDDEN');
    const probe=structuredClone(visible);
    probe.planningAssignments.find(item=>item.id===id).notes=(row.notes||'')+'\n';
    const authorized=authorizeProjectState(state,probe,scope.user);
    if(!isProjectScoped(scope.user)&&!canWriteProjectState(scope.user))authorizeDepartmentState(state,authorized,scope.user);
  }
  return {...scope,row};
}
export async function onRequestGet(context){
  try{
    const url=new URL(context.request.url),id=url.searchParams.get('id');
    const {db,user,tenantId}=await guard(context,id);
    const comments=await db.prepare(`SELECT id,actor_email,created_at,metadata_json FROM audit_log WHERE tenant_id=? AND action='activity_comment' AND entity_type='planning_assignment' AND entity_id=? ORDER BY id DESC LIMIT 100`).bind(tenantId,id).all();
    const historyAllowed=!isProjectScoped(user)&&canViewAudit(user),history=[];
    if(historyAllowed){
      const prefix='planningAssignments.'+id+'.';
      const events=await db.prepare(`SELECT id,actor_email,created_at,metadata_json FROM audit_log WHERE tenant_id=? AND action='state_saved' AND EXISTS (SELECT 1 FROM json_each(audit_log.metadata_json,'$.changes') AS change WHERE substr(json_extract(change.value,'$.path'),1,?)=?) ORDER BY id DESC LIMIT 60`).bind(tenantId,prefix.length,prefix).all();
      for(const row of events.results||[]){
        const meta=JSON.parse(row.metadata_json);
        history.push({id:row.id,actor:row.actor_email,at:row.created_at,version:meta.version,changes:(meta.changes||[]).filter(change=>change.path.startsWith(prefix)),truncated:!!meta.changesTruncated});
      }
    }
    return json({ok:true,comments:(comments.results||[]).map(row=>({id:row.id,actor:row.actor_email,at:row.created_at,text:JSON.parse(row.metadata_json).text,mentions:JSON.parse(row.metadata_json).mentions||[]})),history,historyAllowed});
  }catch(error){return errorResponse(error);}
}
export async function onRequestPost(context){
  try{
    assertSameOrigin(context.request,context.env||{});
    const body=await readJsonBody(context.request,14000);
    if(typeof body.text!=='string'||!body.text.trim()||body.text.length>4000||typeof body.requestId!=='string'||!/^[a-zA-Z0-9-]{16,80}$/.test(body.requestId))throw httpError('Vul een reactie van maximaal 4000 tekens in.',400,'ACTIVITY_COMMENT_INVALID');
    const {db,tenantId,identity}=await guard(context,body.id,true);
    const mentionScope=await notificationScope(context,body.id,true);
    const mentions=await validateRecipients(mentionScope,body.mentions||[]);
    // One SQLite statement: retries for the same actor/request cannot append twice.
    await db.prepare(`INSERT INTO audit_log(tenant_id,actor_email,action,entity_type,entity_id,metadata_json) SELECT ?,?,'activity_comment','planning_assignment',?,? WHERE NOT EXISTS(SELECT 1 FROM audit_log WHERE tenant_id=? AND actor_email=? AND action='activity_comment' AND json_extract(metadata_json,'$.requestId')=?)`).bind(tenantId,identity.email,body.id,JSON.stringify({text:body.text.trim(),requestId:body.requestId,mentions}),tenantId,identity.email,body.requestId).run();
    return json({ok:true});
  }catch(error){return errorResponse(error);}
}
export function onRequestOptions(context){return optionsResponse('GET,POST,OPTIONS',context.request);}
export function onRequest(){return json({ok:false,error:'Method not allowed.'},405,{Allow:'GET,POST,OPTIONS'});}
