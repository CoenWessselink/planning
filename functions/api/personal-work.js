import {assertSameOrigin,canWriteState,errorResponse,httpError,json,optionsResponse} from './_shared.js';
import {cleanString,readJsonBody} from './_validation.js';
import {readActiveState,sha256Hex} from './_state_storage.js';
import {requireCompanyContext} from './_tenancy.js';
import {requireModule} from './_module_scope.js';
import {safeWork} from './planning-share.js';

const unavailable=()=>httpError('Werkpakket niet beschikbaar voor dit account.',404,'PERSONAL_WORK_UNAVAILABLE');
const invalid=()=>httpError('Controleer de ingevoerde gegevens.',400,'PERSONAL_WORK_INVALID');
const changed=()=>httpError('Werkpakket of toegang is gewijzigd. Open de werkbon opnieuw.',409,'PERSONAL_WORK_CHANGED');

export async function onRequest(context){
  try{
    const {request}=context;
    if(request.method==='OPTIONS')return optionsResponse('GET,POST,OPTIONS',request);
    const write=request.method==='POST';
    if(!write&&request.method!=='GET')return json({ok:false},405,{Allow:'GET,POST,OPTIONS'});
    if(write)assertSameOrigin(request,context.env);
    const {db,user,identity,tenantId,supportSession}=await requireCompanyContext(context,{requireExpectedCompany:write});
    requireModule(user,'mijnwerk');
    if(supportSession||user.supportReadOnly||user.accessScope==='projects')throw unavailable();
    const email=identity.email.toLowerCase(),body=write?await readJsonBody(request,8192):{};
    const id=cleanString(write?body.assignmentId:new URL(request.url).searchParams.get('assignmentId'),{allowEmpty:false,field:'Werkpakket',max:160});
    const {state,version}=await readActiveState(db,{recover:false});
    if(!state)throw unavailable();
    const resources=globalThis.CWS_DayPlanningModel.resources(state);
    const employeeIds=new Set(resources.filter(r=>r.active&&r.type==='employee'&&String(r.email||'').trim().toLowerCase()===email).map(r=>r.id));
    const matches=(state.planningAssignments||[]).filter(r=>r.id===id&&!r.deleted&&!r.deletedAt);
    const item=matches[0],project=state.projects?.byId?.[item?.projectId];
    if(matches.length!==1||!project||project.deleted||project.deletedAt||project.isDeleted)throw unavailable();
    const review=!write&&new URL(request.url).searchParams.get('review')==='summary';
    if(review){
      requireModule(user,'capaciteit');
      if(!canWriteState(user)||user.accessScope!=='company'||item.status==='geannuleerd'||
         (user.role!=='admin'&&user.departmentIds?.length&&!user.departmentIds.includes(item.departmentId)))throw unavailable();
    }else if(!(item.employeeIds||[]).some(employee=>employeeIds.has(employee)))throw unavailable();
    const work=safeWork(state,globalThis.CWS_DayPlanningModel.normalize(item),Object.fromEntries(resources.map(r=>[r.id,r])));
    const fingerprint=await sha256Hex(JSON.stringify(work));
    if(review){
      // Never send employee identities, notes or scanned contents with the summary.
      const summary=await db.prepare(`SELECT
        COALESCE(SUM(CASE WHEN work_fingerprint=? AND kind='hours' THEN minutes ELSE 0 END),0) AS minutes,
        COUNT(CASE WHEN work_fingerprint=? AND kind='issue' THEN 1 END) AS issues,
        COUNT(CASE WHEN work_fingerprint=? AND kind='scan' THEN 1 END) AS scans,
        COUNT(CASE WHEN work_fingerprint<>? AND kind='hours' THEN 1 END) AS outdated
        FROM cws_personal_work_records WHERE company_id=? AND project_id=? AND assignment_id=?`)
        .bind(fingerprint,fingerprint,fingerprint,fingerprint,tenantId,item.projectId,id).first();
      return json({ok:true,id,projectId:item.projectId,date:item.date,version,...summary},200,{'Cache-Control':'private, no-store'});
    }
    if(write){
      const {kind,requestId}=body;
      if(!['receipt','hours','workorder','issue','scan'].includes(kind)||typeof requestId!=='string'||!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(requestId))throw invalid();
      if(body.fingerprint!==fingerprint)throw changed();
      const minutes=kind==='hours'?body.minutes:null;
      if(kind==='hours'&&(!Number.isInteger(minutes)||minutes<=0||minutes>1440))throw invalid();
      const note=cleanString(body.note,{max:2000,field:'Omschrijving',allowEmpty:!['workorder','issue','scan'].includes(kind)});
      if(kind==='scan'&&!work.resources.some(r=>r.id===note)&&!work.requirements.some(r=>r.id===note))throw invalid();
      const row=await db.prepare(`INSERT INTO cws_personal_work_records(company_id,employee_email,assignment_id,project_id,request_id,kind,minutes,note,work_fingerprint)
        SELECT ?,?,?,?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM app_state WHERE tenant_id=? AND state_key='main' AND version=?)
        AND EXISTS(SELECT 1 FROM cws_memberships m JOIN cws_companies c ON c.id=m.company_id
        WHERE c.id=? AND c.status='active' AND m.email=? COLLATE NOCASE AND m.active=1 AND m.access_scope='company'
        AND (c.billing_access_until IS NULL OR julianday(c.billing_access_until)>julianday('now'))
        AND (c.trial_enabled=0 OR c.billing_access_until IS NOT NULL OR (julianday('now') BETWEEN julianday(c.trial_starts_at) AND julianday(c.trial_ends_at)))
        AND (c.id<>'internal' OR EXISTS(SELECT 1 FROM app_users u WHERE u.email=m.email COLLATE NOCASE AND u.active=1 AND u.role=m.role)))
        ON CONFLICT(company_id,employee_email,request_id) DO NOTHING`)
        .bind(tenantId,email,id,item.projectId,requestId,kind,minutes,note,fingerprint,tenantId,version,tenantId,email).run();
      if(!row.meta.changes){
        const prior=await db.prepare('SELECT * FROM cws_personal_work_records WHERE company_id=? AND employee_email=? AND request_id=?').bind(tenantId,email,requestId).first();
        if(!prior||prior.assignment_id!==id||prior.project_id!==item.projectId||prior.work_fingerprint!==fingerprint||prior.kind!==kind||prior.minutes!==minutes||prior.note!==note)throw changed();
      }
    }
    const records=await db.prepare('SELECT kind,minutes,note,recorded_at,work_fingerprint FROM cws_personal_work_records WHERE company_id=? AND employee_email=? AND project_id=? AND assignment_id=? ORDER BY recorded_at,request_id').bind(tenantId,email,item.projectId,id).all();
    return json({ok:true,work,fingerprint,records:records.results.map(({work_fingerprint,...record})=>({...record,current:work_fingerprint===fingerprint}))},200,{'Cache-Control':'private, no-store','X-CWS-Company':tenantId});
  }catch(error){return errorResponse(error);}
}
