import {assertSameOrigin,errorResponse,httpError,json,optionsResponse,prepareAudit} from './_shared.js';
import {requireCompanyContext} from './_tenancy.js';
import {readJsonBody,assertDayPlanningShape,assertDayPlanningChanges} from './_validation.js';
import {verifyReleaseChanges} from './_release_evidence.js';
import {readActiveState,sha256Hex,writeStateCAS} from './_state_storage.js';
import {assertPlanningCommandAccess,projectWriteAuthorizationStatements} from './_project_scope.js';
import {authorizeModuleState,requireAssignmentAccess,ASSIGNMENT_PACKAGE_SQL} from './_module_scope.js';
import {materialStateAuthority} from './_material_authority.js';
const M=globalThis.CWS_DayPlanningModel;
const invalid=()=>httpError('Ongeldige expliciete planningsactie.',400,'DAY_COMMAND_INVALID');
const uuid=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
const conflict=(version,baseVersion)=>json({ok:false,code:'STATE_VERSION_CONFLICT',error:'De planning is gewijzigd. Vernieuw eerst en controleer de actie opnieuw.',currentVersion:version,baseVersion},409);
function membershipGuard(db,user){
 const id=crypto.randomUUID();return [db.prepare(`INSERT INTO cws_project_authority_checks(id,allowed) SELECT ?,CASE WHEN EXISTS(
 SELECT 1 FROM cws_memberships m JOIN cws_companies c ON c.id=m.company_id WHERE m.company_id=? AND lower(m.email)=lower(?) AND m.active=1 AND m.role=? AND m.access_scope=? AND json(m.department_ids_json)=json(?) AND ${ASSIGNMENT_PACKAGE_SQL} AND c.status='active'
 AND(c.billing_access_until IS NULL OR julianday(c.billing_access_until)>julianday('now'))
 AND(c.trial_enabled=0 OR c.billing_access_until IS NOT NULL OR(julianday(c.trial_starts_at)<=julianday('now') AND julianday(c.trial_ends_at)>julianday('now')))
 AND(c.id<>'internal' OR EXISTS(SELECT 1 FROM app_users u WHERE lower(u.email)=lower(m.email) AND u.active=1 AND u.role=m.role))) THEN 1 ELSE 0 END`).bind(id,user.tenantId,user.email,user.role,user.accessScope||'company',JSON.stringify(user.departmentIds||[])),db.prepare('DELETE FROM cws_project_authority_checks WHERE id=?').bind(id)];
}
async function acknowledgeOverbooking(scope,body,env){
 const {db,user,identity,tenantId}=scope;
 if(Object.keys(body).some(k=>!['type','operationId','baseVersion','items','reason'].includes(k))||!uuid.test(body.operationId)||!Number.isInteger(body.baseVersion)||body.baseVersion<0||!Array.isArray(body.items)||!body.items.length||body.items.length>100||body.items.some(row=>!row||typeof row!=='object'||Array.isArray(row)||typeof row.id!=='string'||!row.id)||typeof body.reason!=='string'||!body.reason.trim()||body.reason.length>500)throw invalid();
 const fingerprint=await sha256Hex(JSON.stringify(body)),prior=await db.prepare("SELECT actor_email,metadata_json FROM audit_log WHERE tenant_id=? AND action='dayplanning_command' AND entity_id=?").bind(tenantId,body.operationId).first();
 if(prior){const r=JSON.parse(prior.metadata_json);if(prior.actor_email!==identity.email||r.requestFingerprint!==fingerprint)throw httpError('Deze bewerkings-ID is al voor een andere actie gebruikt.',409,'DAY_COMMAND_CONFLICT');return json({ok:true,resumed:true,version:r.version,changedIds:r.changedIds});}
 const current=await readActiveState(db,{recover:false}),version=Number(current.activeVersion??current.version??0);if(version!==body.baseVersion)return conflict(version,body.baseVersion);
 const state=current.state||{},all=M.list(state),stored=new Map((state.planningAssignments||[]).map(row=>[row.id,row]));
 const candidates=body.items.map(raw=>{assertDayPlanningShape(raw);const row=structuredClone(raw);delete row.overbooking;const old=all.find(item=>item.id===row.id);if(old)assertPlanningCommandAccess(state,user,[old]);else if(row.sourceAssignmentId){const origin=all.find(item=>item.id===row.sourceAssignmentId);if(!origin)throw httpError('De bronregel bestaat niet meer.',409,'DAY_COMMAND_SOURCE_CHANGED');const expected=M.materialize(state,origin);if([...M.ORIGIN_FIELDS,'id','projectId','ganttTaskId','hoursSource'].some(key=>JSON.stringify(expected[key])!==JSON.stringify(row[key])))throw httpError('De bronkoppeling komt niet overeen.',409,'DAY_COMMAND_SOURCE_CHANGED');assertPlanningCommandAccess(state,user,[origin]);}return row;});
 if(new Set(candidates.map(row=>row.id)).size!==candidates.length)throw invalid();assertPlanningCommandAccess(state,user,candidates);
 const initial=M.validate(state,candidates,{replacingIds:candidates.map(row=>row.id)}),hard=initial.errors.filter(issue=>!M.SOFT_OVERBOOKING_CODES.includes(issue.code));
 if(hard.length)throw httpError(hard[0].message,409,'DAY_PLANNING_CONFLICT',{errors:hard});if(!initial.errors.length)throw httpError('Er is geen nieuwe overbelasting om te bevestigen.',409,'DAY_COMMAND_NO_OVERBOOKING');
 const replacing=new Set([...candidates.map(row=>row.id),...initial.items.map(row=>row.id),...initial.items.map(row=>row.sourceAssignmentId).filter(Boolean)]),nextRows=all.filter(row=>!replacing.has(row.id)).concat(initial.items),at=new Date().toISOString();
 for(const row of initial.items){const issues=initial.errors.filter(issue=>issue.itemId===row.id);if(issues.length)row.overbooking={version:1,actor:identity.email,at,reason:body.reason.trim(),checks:issues.map(issue=>({code:issue.code,resourceId:issue.resourceId,signature:M.overbookingSignature(state,row,issue.code,issue.resourceId,nextRows)}))};else if(stored.get(row.id)?.overbooking)row.overbooking=structuredClone(stored.get(row.id).overbooking);}
 const next=structuredClone(state),check=M.applyToDraft(next,initial.items,{replacingIds:candidates.map(row=>row.id)});if(!check.ok)throw httpError(check.errors[0]?.message||'Deze actie is ongeldig.',409,'DAY_PLANNING_CONFLICT',{errors:check.errors});
 assertDayPlanningChanges(state,next,{trustedOverbooking:true});authorizeModuleState(state,next,user);const material=await materialStateAuthority(db,state,next),evidence=await verifyReleaseChanges(env,scope,state,next),changedIds=initial.items.map(row=>row.id);
 const saved=await writeStateCAS(db,{state:next,baseVersion:body.baseVersion,email:identity.email,atomicStatements:({version:nextVersion})=>[...membershipGuard(db,user),...projectWriteAuthorizationStatements(db,user),...material(),...evidence(nextVersion),prepareAudit(db,identity.email,'dayplanning_command',{type:body.type,requestFingerprint:fingerprint,changedIds,reason:body.reason.trim(),version:nextVersion},'dayplanning_command',body.operationId)]});
 if(saved.conflict)return conflict(saved.currentVersion,body.baseVersion);return json({ok:true,version:saved.version,changedIds,warnings:check.warnings});
}
export async function onRequestPost(context){try{
 assertSameOrigin(context.request,context.env||{});const scope=await requireCompanyContext(context,{write:true}),{db,user,identity}=scope;
 if(user.supportReadOnly)throw httpError('Supporttoegang is alleen lezen.',403,'SUPPORT_READ_ONLY');requireAssignmentAccess(user);
 const body=await readJsonBody(context.request,300000);
 if(body?.type==='acknowledge-overbooking')return await acknowledgeOverbooking(scope,body,context.env||{});
 if(!body||typeof body!=='object'||Array.isArray(body)||Object.keys(body).some(k=>!['type','operationId','baseVersion','assignmentIds','targetProjectId','detachTask','shift','occurrence'].includes(k))||body.type!=='transfer'||!uuid.test(body.operationId)||!Number.isInteger(body.baseVersion)||body.baseVersion<0||body.detachTask!==true||!Array.isArray(body.assignmentIds)||!body.assignmentIds.length||body.assignmentIds.length>100||body.assignmentIds.some(id=>typeof id!=='string'||!id||id.length>500)||new Set(body.assignmentIds).size!==body.assignmentIds.length||typeof body.targetProjectId!=='string'||!body.targetProjectId||body.targetProjectId.length>200)throw invalid();
 if(body.occurrence!==undefined && (!body.occurrence || typeof body.occurrence!=='object' || Array.isArray(body.occurrence) || Object.keys(body.occurrence).some(k=>!['resourceId','kind'].includes(k)) || typeof body.occurrence.resourceId!=='string' || !body.occurrence.resourceId || body.occurrence.resourceId.length>500 || !['employee','resource','team'].includes(body.occurrence.kind) || body.assignmentIds.length!==1))throw invalid();
 if(body.shift!==undefined && (!body.shift || typeof body.shift!=='object' || Array.isArray(body.shift) || Object.keys(body.shift).some(k=>!['days','minutes'].includes(k)) || ['days','minutes'].some(k=>body.shift[k]!==undefined&&(!Number.isInteger(body.shift[k])||Math.abs(body.shift[k])>(k==='days'?3650:1440)))))throw invalid();
 const fingerprint=await sha256Hex(JSON.stringify(body)),prior=await db.prepare("SELECT actor_email,metadata_json FROM audit_log WHERE tenant_id=? AND action='dayplanning_command' AND entity_id=?").bind(scope.tenantId,body.operationId).first();
 if(prior){const receipt=JSON.parse(prior.metadata_json);if(prior.actor_email!==identity.email||receipt.requestFingerprint!==fingerprint)throw httpError('Deze bewerkings-ID is al voor een andere actie gebruikt.',409,'DAY_COMMAND_CONFLICT');return json({ok:true,resumed:true,version:receipt.version,transferredIds:receipt.transferredIds,demandPreservedIds:receipt.demandPreservedIds});}
 const current=await readActiveState(db,{recover:false}),version=Number(current.activeVersion??current.version??0);if(version!==body.baseVersion)return conflict(version,body.baseVersion);
 const state=current.state||{},all=M.list(state),before=body.assignmentIds.map(id=>all.find(row=>row.id===id));if(before.some(row=>!row))throw httpError('Een gekozen inzet bestaat niet meer.',409,'DAY_COMMAND_SOURCE_CHANGED');
 assertPlanningCommandAccess(state,user,before);
 let result;try{result=M.transfer(state,body.assignmentIds,body.targetProjectId,{operationId:body.operationId,shift:body.shift,occurrence:body.occurrence});}catch(e){throw httpError(e.message,409,'DAY_COMMAND_SOURCE_CHANGED');}
 assertPlanningCommandAccess(state,user,result.items);
 const next=structuredClone(state),check=M.applyToDraft(next,result.items,{replacingIds:result.replacingIds,authorizedTransfers:body.assignmentIds});if(!check.ok)throw httpError(check.errors[0]?.message||'Deze verplaatsing past niet.',409,'DAY_PLANNING_CONFLICT',{errors:check.errors});
 authorizeModuleState(state,next,user);const material=await materialStateAuthority(db,state,next);
 const receipt={type:body.type,requestFingerprint:fingerprint,transferredIds:result.transferredIds,demandPreservedIds:result.demandPreservedIds,targetProjectId:body.targetProjectId};
 const saved=await writeStateCAS(db,{state:next,baseVersion:body.baseVersion,email:identity.email,atomicStatements:({version:nextVersion})=>[...membershipGuard(db,user),...projectWriteAuthorizationStatements(db,user),...material(),prepareAudit(db,identity.email,'dayplanning_command',{...receipt,version:nextVersion},'dayplanning_command',body.operationId)]});
 if(saved.conflict)return conflict(saved.currentVersion,body.baseVersion);
 return json({ok:true,version:saved.version,transferredIds:result.transferredIds,demandPreservedIds:result.demandPreservedIds,warnings:check.warnings});
}catch(e){if(/CWS_PROJECT_AUTHORITY_CHANGED/.test(String(e?.message||e)))return errorResponse(httpError('Uw project- of bedrijfsrechten zijn gewijzigd. Vernieuw de planning.',403,'PROJECT_AUTHORITY_CHANGED'));return errorResponse(e);}}
export function onRequestOptions(){return optionsResponse('POST,OPTIONS');}
export function onRequest(){return json({ok:false},405,{Allow:'POST,OPTIONS'});}
