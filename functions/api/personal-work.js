import {assertSameOrigin,errorResponse,json,optionsResponse} from './_shared.js';
import {cleanString,readJsonBody} from './_validation.js';
import {personalWorkContext,personalWorkData,personalTimerCommand,personalWorkError,personalInvalid as invalid,personalChanged as changed,validRequestId} from './_personal_work.js';

export async function onRequest(context){
  try{
    const {request}=context;
    if(request.method==='OPTIONS')return optionsResponse('GET,POST,OPTIONS',request);
    const write=request.method==='POST';
    if(!write&&request.method!=='GET')return json({ok:false},405,{Allow:'GET,POST,OPTIONS'});
    if(write)assertSameOrigin(request,context.env);
    const body=write?await readJsonBody(request,8192):{},url=new URL(request.url),review=!write&&url.searchParams.get('review')==='summary';
    const scope=await personalWorkContext(context,{assignmentId:write?body.assignmentId:url.searchParams.get('assignmentId'),writing:write,review});
    const {db,tenantId,email,item,id,fingerprint,work,version}=scope;
    if(review){
      // Never send employee identities, notes or scanned contents with the summary.
      const summary=await db.prepare(`SELECT
        COALESCE(SUM(CASE WHEN work_fingerprint=? AND kind='hours' THEN COALESCE(seconds/60.0,minutes) ELSE 0 END),0) AS minutes,
        COUNT(CASE WHEN work_fingerprint=? AND kind='issue' THEN 1 END) AS issues,
        COUNT(CASE WHEN work_fingerprint=? AND kind='scan' THEN 1 END) AS scans,
        COUNT(CASE WHEN work_fingerprint<>? AND kind='hours' THEN 1 END) AS outdated
        FROM cws_personal_work_records WHERE company_id=? AND project_id=? AND assignment_id=?`)
        .bind(fingerprint,fingerprint,fingerprint,fingerprint,tenantId,item.projectId,id).first();
      return json({ok:true,id,projectId:item.projectId,date:item.date,version,...summary},200,{'Cache-Control':'private, no-store'});
    }
    if(write&&body.kind==='timer'){
      const timerReceipt=await personalTimerCommand(scope,body);
      return json({...await personalWorkData(scope),timerReceipt},200,{'Cache-Control':'private, no-store','X-CWS-Company':tenantId});
    }
    if(write){
      const {kind,requestId}=body;
      if(!['receipt','hours','workorder','issue','scan'].includes(kind)||!validRequestId(requestId))throw invalid();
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
    return json(await personalWorkData(scope),200,{'Cache-Control':'private, no-store','X-CWS-Company':tenantId});
  }catch(error){return errorResponse(personalWorkError(error));}
}
