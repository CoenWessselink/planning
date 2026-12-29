import {assertSameOrigin,errorResponse,httpError,json,optionsResponse,writeAudit} from './_shared.js';
import {requireCompanyContext} from './_tenancy.js';
import {isProjectScoped} from './_project_scope.js';
import {authorizeModuleState,requireModule,isModularPlan,hasModule,moduleWriteStatements} from './_module_scope.js';
import {readJsonBody} from './_validation.js';
import {readActiveState,writeStateCAS,sha256Hex} from './_state_storage.js';
import '../../js/core/project-split-model.js';
const model=globalThis.CWSProjectSplitModel;
const REFERENCES=`EXISTS(SELECT 1 FROM cws_project_members WHERE company_id=? AND project_id=? AND active=1)
 OR EXISTS(SELECT 1 FROM cws_files WHERE company_id=? AND project_id=?)
 OR EXISTS(SELECT 1 FROM app_revisions WHERE tenant_id=? AND project_id=?)
 OR EXISTS(SELECT 1 FROM cws_planning_shares WHERE company_id=? AND project_id=?)
 OR EXISTS(SELECT 1 FROM cws_planboard_versions b,json_tree(b.document_json) j WHERE b.company_id=? AND j.atom=?)`;
const referenceValues=(company,id)=>[company,id,company,id,company,id,company,id,company,id];
const AUTHORITY=`EXISTS(SELECT 1 FROM cws_memberships m JOIN cws_companies c ON c.id=m.company_id
 WHERE m.company_id=? AND lower(m.email)=lower(?) AND m.active=1 AND m.role IN ('admin','planner') AND m.access_scope='company'
 AND c.status='active' AND json_type(c.module_ids_json)='array'
 AND EXISTS(SELECT 1 FROM json_each(c.module_ids_json) WHERE value IN ('*','projecten'))
 AND EXISTS(SELECT 1 FROM json_each(c.module_ids_json) WHERE value IN ('*','gantt'))
 AND (c.billing_access_until IS NULL OR julianday(c.billing_access_until)>julianday('now'))
 AND (c.trial_enabled=0 OR c.billing_access_until IS NOT NULL OR (julianday(c.trial_starts_at)<=julianday('now') AND julianday(c.trial_ends_at)>julianday('now'))))`;
export async function onRequestPost(context){
  let authorityContext=null;
  try{
    assertSameOrigin(context.request,context.env);
    const {db,user,identity,tenantId,supportSession}=await requireCompanyContext(context,{requireExpectedCompany:true});
    if(supportSession||isProjectScoped(user)||!['admin','planner'].includes(user.role))throw httpError('Project splitsen vereist projectaanmaak- en planningsrechten voor het bedrijf.',403,'PROJECT_SPLIT_FORBIDDEN');
    requireModule(user,'projecten');requireModule(user,'gantt');authorityContext={db,tenantId,email:identity.email};
    const body=await readJsonBody(context.request,256000),action=body.action||'split';
    const allowed=action==='split'?['action','baseVersion','operationId','sourceProjectId','newName','newNumber','description','transfers']:action==='undo'?['action','baseVersion','projectId']:[];
    if(!allowed.length||Object.keys(body).some(k=>!allowed.includes(k))||!Number.isSafeInteger(body.baseVersion)||body.baseVersion<0)throw httpError('Ongeldige splitopdracht of ontbrekende basisversie.',400,'PROJECT_SPLIT_INVALID');
    const current=await readActiveState(db,{recover:true}),version=Number(current.activeVersion??current.version??0),state=current.state||{};
    if(action==='split'){
      const normalized=model.normalized(body),requestSha256=await sha256Hex(JSON.stringify(normalized)),existing=model.receipt(state,normalized.operationId);
      if(existing){if(existing.splitReceipt?.requestSha256!==requestSha256)throw httpError('Deze bewerkingsidentiteit hoort bij een andere verdeling.',409,'SPLIT_RETRY_MISMATCH');return json({ok:true,projectId:existing.id,version,repeated:true});}
    }
    if(body.baseVersion!==version)throw httpError('De bron is gewijzigd. Vergelijk je verdeling opnieuw met de actuele uren.',409,'STATE_VERSION_CONFLICT',{currentVersion:version});
    if(isModularPlan(user.planKey)&&!hasModule(user,'planbord')){
      const target=state.projects?.byId?.[body.projectId];
      const transfersBoardWork=action==='split'&&body.transfers.some(row=>row.key.startsWith('work:'));
      const reversesBoardWork=action==='undo'&&target?.planWork!==undefined;
      if(transfersBoardWork||reversesBoardWork)requireModule(user,'planbord');
    }
    let next,result;
    if(action==='split'){
      result=model.split(state,body,{actor:identity.email});next=result.state;const proof=next.projects.byId[result.projectId].splitReceipt;proof.requestSha256=await sha256Hex(JSON.stringify(model.normalized(body)));proof.sourceSha256=await sha256Hex(model.sourceProof(next,body.sourceProjectId));proof.targetSha256=await sha256Hex(model.sourceProof(next,result.projectId));
    }else{
      if(typeof body.projectId!=='string'||!state.projects?.byId?.[body.projectId]?.splitReceipt)throw httpError('Dit projectdeel kan niet automatisch worden hersteld.',409,'SPLIT_UNDO_UNAVAILABLE');
      const access=await db.prepare('SELECT 1 AS found WHERE '+REFERENCES).bind(...referenceValues(tenantId,body.projectId)).first();
      if(access)throw httpError('Het nieuwe deel heeft inmiddels deelnemers, bestanden of revisies. Automatisch terugdraaien is niet meer veilig.',409,'SPLIT_UNDO_LINKED');
      const child=state.projects.byId[body.projectId],proof=child.splitReceipt;if(!proof.sourceSha256||proof.sourceSha256!==await sha256Hex(model.sourceProof(state,child.splitOrigin.sourceProjectId))||proof.targetSha256!==await sha256Hex(model.sourceProof(state,body.projectId)))throw httpError('Bron of nieuw project is later gewijzigd. Automatisch herstellen zou die wijzigingen overschrijven.',409,'SPLIT_UNDO_CONFLICT');
      next=model.undo(state,body.projectId);result={projectId:body.projectId};
    }
    next=authorizeModuleState(state,next,user);
    const gate=crypto.randomUUID(),undo=action==='undo';const saved=await writeStateCAS(db,{state:next,baseVersion:version,email:identity.email,atomicStatements:()=>[...moduleWriteStatements(db,user),db.prepare('INSERT INTO cws_project_authority_checks(id,allowed) SELECT ?,CASE WHEN ('+AUTHORITY+')'+(undo?' AND NOT ('+REFERENCES+')':'')+' THEN 1 ELSE 0 END').bind(gate,tenantId,identity.email,...(undo?referenceValues(tenantId,body.projectId):[])),db.prepare('DELETE FROM cws_project_authority_checks WHERE id=?').bind(gate)]});
    if(saved.conflict)throw httpError('De bron is intussen gewijzigd. Je invoer is niet opgeslagen.',409,'STATE_VERSION_CONFLICT',{currentVersion:saved.currentVersion});
    try{await writeAudit(db,identity.email,action==='split'?'project_split':'project_split_undone',{sourceProjectId:body.sourceProjectId||state.projects.byId[body.projectId]?.splitOrigin?.sourceProjectId,projectId:result.projectId,operationId:body.operationId||state.projects.byId[body.projectId]?.splitOrigin?.operationId,version:saved.version,...(result.summary||{})},'project',result.projectId);}catch{}
    return json({ok:true,projectId:result.projectId,version:saved.version,repeated:false,...(result.summary?{summary:result.summary}:{})});
  }catch(error){if(/CWS_PROJECT_AUTHORITY_CHANGED/.test(String(error.message))){const allowed=authorityContext&&await authorityContext.db.prepare('SELECT 1 AS allowed WHERE '+AUTHORITY).bind(authorityContext.tenantId,authorityContext.email).first();return errorResponse(allowed?httpError('Het nieuwe deel heeft intussen nieuwe verwijzingen. Automatisch terugdraaien is niet meer veilig.',409,'SPLIT_UNDO_LINKED'):httpError('Je bedrijfsrechten of toegang zijn intussen gewijzigd. De bewerking is niet uitgevoerd.',403,'PROJECT_SPLIT_AUTHORITY_CHANGED'));}if(error.code?.startsWith('SPLIT_')&&!error.status)error.status=409;return errorResponse(error);}
}
export function onRequestOptions(context){return optionsResponse('POST,OPTIONS',context.request);}
export function onRequest(){return json({ok:false,error:'Method not allowed.'},405,{Allow:'POST,OPTIONS'});}
