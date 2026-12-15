import {canWriteState,httpError} from './_shared.js';
import {cleanString} from './_validation.js';
import {readActiveState,sha256Hex} from './_state_storage.js';
import {requireCompanyContext} from './_tenancy.js';
import {requireModule,requireFeatureMode} from './_module_scope.js';
import {safeWork} from './planning-share.js';
import {personalMaterialWork} from './_personal_material_work.js';

export const personalUnavailable=()=>httpError('Werkpakket niet beschikbaar voor dit account.',404,'PERSONAL_WORK_UNAVAILABLE');
export const personalInvalid=()=>httpError('Controleer de ingevoerde gegevens.',400,'PERSONAL_WORK_INVALID');
export const personalChanged=()=>httpError('Werkpakket of toegang is gewijzigd. Open de werkbon opnieuw.',409,'PERSONAL_WORK_CHANGED');
export const validRequestId=value=>typeof value==='string'&&/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(value);
export const personalWorkError=error=>/no such (?:table|column).*personal_work|no such column: seconds/i.test(String(error?.message))?httpError('De werkbonopslag moet eerst worden bijgewerkt.',503,'PERSONAL_WORK_MIGRATION_REQUIRED'):error;

export async function personalWorkContext(context,{assignmentId,writing=false,review=false}={}){
  const scope=await requireCompanyContext(context,{requireExpectedCompany:writing}),{db,user,identity,tenantId,supportSession}=scope;
  requireModule(user,'mijnwerk');requireFeatureMode(user,'mijnwerk',writing);
  if(supportSession||user.supportReadOnly||user.accessScope==='projects')throw personalUnavailable();
  const email=identity.email.toLowerCase(),id=cleanString(assignmentId,{allowEmpty:false,field:'Werkpakket',max:160});
  const {state,version}=await readActiveState(db,{recover:false});if(!state)throw personalUnavailable();
  const model=globalThis.CWS_DayPlanningModel,resources=model.resources(state);
  const employeeIds=new Set(resources.filter(r=>r.active&&r.type==='employee'&&String(r.email||'').trim().toLowerCase()===email).map(r=>r.id));
  const matches=(state.planningAssignments||[]).filter(r=>r.id===id&&!r.deleted&&!r.deletedAt),item=matches[0],project=state.projects?.byId?.[item?.projectId];
  if(matches.length!==1||!project||project.deleted||project.deletedAt||project.isDeleted||item.status==='geannuleerd')throw personalUnavailable();
  if(review){
    requireModule(user,'capaciteit');requireFeatureMode(user,'capaciteit',writing);
    if(!canWriteState(user)||user.accessScope!=='company'||(user.role!=='admin'&&user.departmentIds?.length&&!user.departmentIds.includes(item.departmentId)))throw personalUnavailable();
  }else if(!(item.employeeIds||[]).some(employee=>employeeIds.has(employee)))throw personalUnavailable();
  const work=safeWork(state,model.normalize(item),Object.fromEntries(resources.map(r=>[r.id,r]))),fingerprint=await sha256Hex(JSON.stringify(work));
  return {...scope,context,state,version,resources,employeeIds,item,project,work,fingerprint,email,id};
}

// Every new timer/photo transaction rechecks the exact state and authenticated
// membership under the same D1 write lock. No browser clock or claimed actor is trusted.
export function personalWriteGuard(scope,extra='1',params=[]){
  const {db,tenantId,version,email,user,company}=scope,id=crypto.randomUUID();
  return {id,begin:db.prepare(`INSERT INTO cws_personal_work_checks(id,allowed) SELECT ?,CASE WHEN
    EXISTS(SELECT 1 FROM app_state WHERE tenant_id=? AND state_key='main' AND version=?)
    AND EXISTS(SELECT 1 FROM cws_memberships m JOIN cws_companies c ON c.id=m.company_id
      WHERE c.id=? AND c.status='active' AND m.email=? COLLATE NOCASE AND m.active=1 AND m.access_scope='company' AND m.role=?
      AND c.module_ids_json=? AND m.module_rights_json=?
      AND (c.billing_access_until IS NULL OR julianday(c.billing_access_until)>julianday('now'))
      AND (c.trial_enabled=0 OR c.billing_access_until IS NOT NULL OR (julianday('now') BETWEEN julianday(c.trial_starts_at) AND julianday(c.trial_ends_at)))
      AND (c.id<>'internal' OR EXISTS(SELECT 1 FROM app_users u WHERE u.email=m.email COLLATE NOCASE AND u.active=1 AND u.role=m.role)))
    AND (${extra}) THEN 1 ELSE 0 END`).bind(id,tenantId,version,tenantId,email,user.role,company.module_ids_json,user.moduleRightsJson||'{}',...params),
    end:db.prepare('DELETE FROM cws_personal_work_checks WHERE id=?').bind(id)};
}
const timerKey=scope=>[scope.tenantId,scope.email,scope.id];
const elapsed=(timer,now)=>Math.max(0,Number(timer?.elapsed_ms||0)+(timer?.status==='running'?Math.max(0,now-Number(timer.started_at_ms)):0));
const timerError=()=>httpError('De timer is intussen gewijzigd. Vernieuw de werkbon.',409,'PERSONAL_WORK_TIMER_CHANGED');
const timerBusy=()=>httpError('Er loopt al een timer voor een ander werkpakket. Pauzeer die timer eerst.',409,'PERSONAL_WORK_TIMER_BUSY');
function timerAccessible(scope,timer){
  const item=scope.state.planningAssignments?.find(row=>row.id===timer.assignment_id&&!row.deleted&&!row.deletedAt&&row.status!=='geannuleerd');
  const project=scope.state.projects?.byId?.[item?.projectId];
  return !!(project&&!project.deleted&&!project.deletedAt&&!project.isDeleted&&(item.employeeIds||[]).some(id=>scope.employeeIds.has(id)));
}
async function timerRow(scope){return scope.db.prepare('SELECT * FROM cws_personal_work_timers WHERE company_id=? AND employee_email=? AND assignment_id=?').bind(...timerKey(scope)).first();}
export async function personalTimer(scope){
  const now=Date.now(),timer=await timerRow(scope),other=await scope.db.prepare("SELECT * FROM cws_personal_work_timers WHERE company_id=? AND employee_email=? AND status='running' AND assignment_id<>?").bind(...timerKey(scope)).first();
  const otherAccessible=other&&timerAccessible(scope,other),otherItem=otherAccessible?scope.state.planningAssignments.find(a=>a.id===other.assignment_id):null;
  return {status:timer?.status||'idle',version:timer?.version||0,elapsedSeconds:Math.floor(elapsed(timer,now)/1000),serverNow:new Date(now).toISOString(),
    current:!timer||timer.work_fingerprint===scope.fingerprint,canStart:!['gereed','geannuleerd'].includes(scope.item.status),
    other:otherAccessible?{assignmentId:other.assignment_id,title:otherItem.title||other.assignment_id}:null};
}
function sameCommand(row,scope,body){return row&&row.assignment_id===scope.id&&row.action===body.action&&row.work_fingerprint===body.fingerprint&&row.base_version===body.baseVersion;}
export async function personalTimerCommand(scope,body){
  if(Object.keys(body).some(k=>!['assignmentId','kind','action','requestId','fingerprint','baseVersion'].includes(k))||
     !validRequestId(body.requestId)||!['start','pause','resume','stop','reset'].includes(body.action)||!Number.isSafeInteger(body.baseVersion)||body.baseVersion<0)throw personalInvalid();
  if(body.fingerprint!==scope.fingerprint)throw personalChanged();
  const {db,tenantId,email,id}=scope,key=[tenantId,email,body.requestId];
  const previous=await db.prepare('SELECT * FROM cws_personal_work_timer_commands WHERE company_id=? AND employee_email=? AND request_id=?').bind(...key).first();
  if(previous){if(!sameCommand(previous,scope,body))throw personalChanged();return {seconds:previous.recorded_seconds,duplicate:true};}
  const timer=await timerRow(scope),action=body.action,now=Date.now();
  if((timer?.version||0)!==body.baseVersion)throw timerError();
  if(action==='start'&&timer&&timer.status!=='idle'||action==='resume'&&timer?.status!=='paused'||action==='pause'&&timer?.status!=='running'||['stop','reset'].includes(action)&&(!timer||timer.status==='idle'))throw timerError();
  if(['start','resume'].includes(action)&&(['gereed','geannuleerd'].includes(scope.item.status)||action==='resume'&&timer.work_fingerprint!==scope.fingerprint))throw personalChanged();
  const elapsedMs=elapsed(timer,now),seconds=action==='stop'?Math.floor(elapsedMs/1000):0;
  if(seconds>86400)throw httpError('De timer bevat meer dan 24 uur. Controleer de uren, wis de timer en registreer de juiste duur handmatig.',409,'PERSONAL_WORK_TIMER_REVIEW');
  let orphan=null;
  if(['start','resume'].includes(action)){
    const other=await db.prepare("SELECT * FROM cws_personal_work_timers WHERE company_id=? AND employee_email=? AND status='running' AND assignment_id<>?").bind(...timerKey(scope)).first();
    if(other){if(timerAccessible(scope,other))throw timerBusy();orphan=other;}
  }
  const condition=timer?'EXISTS(SELECT 1 FROM cws_personal_work_timers WHERE company_id=? AND employee_email=? AND assignment_id=? AND version=?)':'NOT EXISTS(SELECT 1 FROM cws_personal_work_timers WHERE company_id=? AND employee_email=? AND assignment_id=?)';
  const guard=personalWriteGuard(scope,condition,[...timerKey(scope),...(timer?[timer.version]:[])]),statements=[guard.begin];
  if(orphan)statements.push(db.prepare("UPDATE cws_personal_work_timers SET status='paused',elapsed_ms=?,started_at_ms=NULL,version=version+1,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE company_id=? AND employee_email=? AND assignment_id=? AND version=? AND status='running'").bind(elapsed(orphan,now),tenantId,email,orphan.assignment_id,orphan.version));
  const status=['start','resume'].includes(action)?'running':action==='pause'?'paused':'idle',total=action==='start'||['stop','reset'].includes(action)?0:elapsedMs;
  const timerFingerprint=action==='start'||status==='idle'?scope.fingerprint:timer.work_fingerprint,projectId=action==='start'||status==='idle'?scope.item.projectId:timer.project_id;
  statements.push(db.prepare(`INSERT INTO cws_personal_work_timers(company_id,employee_email,assignment_id,project_id,work_fingerprint,status,elapsed_ms,started_at_ms,version)
    VALUES(?,?,?,?,?,?,?,?,?) ON CONFLICT(company_id,employee_email,assignment_id) DO UPDATE SET project_id=excluded.project_id,work_fingerprint=excluded.work_fingerprint,status=excluded.status,elapsed_ms=excluded.elapsed_ms,started_at_ms=excluded.started_at_ms,version=excluded.version,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now')`)
    .bind(tenantId,email,id,projectId,timerFingerprint,status,total,status==='running'?now:null,body.baseVersion+1));
  if(seconds>0)statements.push(db.prepare("INSERT INTO cws_personal_work_records(company_id,employee_email,assignment_id,project_id,request_id,kind,minutes,seconds,note,work_fingerprint) VALUES(?,?,?,?,?,'hours',?,?,?,?)")
    .bind(tenantId,email,id,timer.project_id,body.requestId,Math.floor(seconds/60),seconds,'',timer.work_fingerprint));
  statements.push(db.prepare('INSERT INTO cws_personal_work_timer_commands(company_id,employee_email,request_id,assignment_id,action,work_fingerprint,base_version,recorded_seconds) VALUES(?,?,?,?,?,?,?,?)').bind(...key,id,action,body.fingerprint,body.baseVersion,seconds),guard.end);
  try{await db.batch(statements);}catch(error){
    const retry=await db.prepare('SELECT * FROM cws_personal_work_timer_commands WHERE company_id=? AND employee_email=? AND request_id=?').bind(...key).first();
    if(sameCommand(retry,scope,body))return {seconds:retry.recorded_seconds,duplicate:true};
    if(/cws_personal_work_one_running|cws_personal_work_timers.company_id, cws_personal_work_timers.employee_email/.test(String(error.message)))throw timerBusy();
    if(/CHECK constraint|UNIQUE constraint/.test(String(error.message)))throw timerError();
    throw error;
  }
  return {seconds,duplicate:false};
}
export async function personalWorkData(scope){
  const {db,tenantId,email,item,id,fingerprint,work}=scope;
  const records=await db.prepare('SELECT request_id,kind,minutes,seconds,note,recorded_at,work_fingerprint FROM cws_personal_work_records WHERE company_id=? AND employee_email=? AND project_id=? AND assignment_id=? ORDER BY recorded_at,request_id').bind(tenantId,email,item.projectId,id).all();
  const attached=await db.prepare(`SELECT a.request_id,f.id,f.name,f.size_bytes,f.content_type,f.sha256 FROM cws_personal_work_attachments a
    JOIN cws_personal_work_records r ON r.company_id=a.company_id AND r.employee_email=a.employee_email AND r.request_id=a.request_id
    JOIN cws_files f ON f.id=a.file_id AND f.company_id=a.company_id
    WHERE a.company_id=? AND a.employee_email=? AND r.project_id=? AND r.assignment_id=?`).bind(tenantId,email,item.projectId,id).all();
  const byRequest=new Map((attached.results||[]).map(row=>[row.request_id,{id:row.id,name:row.name,sizeBytes:row.size_bytes,contentType:row.content_type,sha256:row.sha256,downloadUrl:'/api/personal-work-photo?'+new URLSearchParams({assignmentId:id,fileId:row.id})}]));
  return {ok:true,work:{...work,...await personalMaterialWork(scope.context,scope,item)},fingerprint,timer:await personalTimer(scope),records:records.results.map(({work_fingerprint,request_id,seconds,minutes,...record})=>({...record,requestId:request_id,minutes:seconds===null?minutes:seconds/60,seconds,current:work_fingerprint===fingerprint,...(byRequest.has(request_id)?{photo:byRequest.get(request_id)}:{})}))};
}
