import {assertSameOrigin,errorResponse,httpError,json,optionsResponse} from './_shared.js';
import {cleanString} from './_validation.js';
import {personalWorkContext,personalWorkData,personalWriteGuard,personalWorkError,personalInvalid,personalChanged,personalUnavailable,validRequestId} from './_personal_work.js';
import {bucket,boundedBytes,validatedType,digest,encode,D1_MAX,R2_MAX,CHUNK_BYTES,storedFileResponse} from './files.js';

const photoType=()=>httpError('Kies een originele JPEG-, PNG- of WebP-foto.',415,'PERSONAL_WORK_PHOTO_TYPE');
async function attachment(scope,requestId){
  return scope.db.prepare(`SELECT f.*,r.note,r.kind AS record_kind,r.work_fingerprint,r.assignment_id,r.project_id AS work_project_id
    FROM cws_personal_work_attachments a JOIN cws_personal_work_records r ON r.company_id=a.company_id AND r.employee_email=a.employee_email AND r.request_id=a.request_id
    JOIN cws_files f ON f.id=a.file_id AND f.company_id=a.company_id
    WHERE a.company_id=? AND a.employee_email=? AND a.request_id=?`).bind(scope.tenantId,scope.email,requestId).first();
}
function same(prior,scope,{name,note,sha256,size,kind}){
  return prior&&prior.record_kind===kind&&prior.assignment_id===scope.id&&prior.work_project_id===scope.item.projectId&&prior.work_fingerprint===scope.fingerprint&&prior.name===name&&prior.note===note&&prior.sha256===sha256&&prior.size_bytes===size;
}
export async function onRequestGet(context){
  try{
    const url=new URL(context.request.url),scope=await personalWorkContext(context,{assignmentId:url.searchParams.get('assignmentId')});
    const file=await scope.db.prepare(`SELECT f.* FROM cws_personal_work_attachments a
      JOIN cws_personal_work_records r ON r.company_id=a.company_id AND r.employee_email=a.employee_email AND r.request_id=a.request_id
      JOIN cws_files f ON f.id=a.file_id AND f.company_id=a.company_id
      WHERE a.company_id=? AND a.employee_email=? AND r.assignment_id=? AND r.project_id=? AND a.file_id=?`).bind(scope.tenantId,scope.email,scope.id,scope.item.projectId,url.searchParams.get('fileId')||'').first();
    if(!file)throw personalUnavailable();
    return await storedFileResponse(context,scope.db,file,{preview:url.searchParams.get('preview')==='1',verifyObject:true});
  }catch(error){return errorResponse(personalWorkError(error));}
}
export async function onRequestPost(context){
  let uploaded=null;
  try{
    assertSameOrigin(context.request,context.env||{});
    const storage=bucket(context.env),max=storage?R2_MAX:D1_MAX;
    if(!/^multipart\/form-data;\s*boundary=/i.test(context.request.headers.get('Content-Type')||''))throw personalInvalid();
    // Bound the entire multipart stream before parsing it, including metadata.
    const raw=await boundedBytes(context.request,max+16384),form=await new Request(context.request.url,{method:'POST',headers:{'Content-Type':context.request.headers.get('Content-Type')},body:raw}).formData();
    if([...form.keys()].some(key=>!['data','photo'].includes(key))||form.getAll('data').length!==1||form.getAll('photo').length!==1)throw personalInvalid();
    const input=form.get('data'),photo=form.get('photo');if(typeof input!=='string'||input.length>8192||typeof photo?.arrayBuffer!=='function')throw personalInvalid();
    let body;try{body=JSON.parse(input);}catch{throw personalInvalid();}
    if(!body||Object.keys(body).some(k=>!['assignmentId','fingerprint','requestId','note','kind'].includes(k))||!validRequestId(body.requestId))throw personalInvalid();
    const kind=body.kind===undefined?'issue':body.kind;
    if(kind!=='issue'&&kind!=='workorder')throw personalInvalid();
    const scope=await personalWorkContext(context,{assignmentId:body.assignmentId,writing:true}),{db,tenantId,email,item,fingerprint,id}=scope;
    if(body.fingerprint!==fingerprint)throw personalChanged();
    const note=cleanString(body.note,{max:2000,field:'Omschrijving',allowEmpty:false}),name=cleanString(photo.name,{max:200,field:'Bestandsnaam',allowEmpty:false});
    if(/[\x00-\x1f\x7f\\/]/.test(name)||name.startsWith('.')||!/[.](jpe?g|png|webp)$/i.test(name))throw photoType();
    if(!photo.size||photo.size>max)throw httpError('De foto is te groot of leeg.',413,'FILE_TOO_LARGE',{maxBytes:max});
    const bytes=new Uint8Array(await photo.arrayBuffer()),type=validatedType(name,bytes,photo.type),sha256=await digest(bytes);
    const values={name,note,sha256,size:bytes.length,kind},prior=await attachment(scope,body.requestId);
    if(prior){if(!same(prior,scope,values))throw personalChanged();return json(await personalWorkData(scope),200,{'Cache-Control':'private, no-store','X-CWS-Company':tenantId});}
    const fileId=crypto.randomUUID(),key=`companies/${tenantId}/${fileId}`,guard=personalWriteGuard(scope);
    const statements=[guard.begin,
      db.prepare("INSERT INTO cws_personal_work_records(company_id,employee_email,assignment_id,project_id,request_id,kind,minutes,note,work_fingerprint) VALUES(?,?,?,?,?,?,NULL,?,?)").bind(tenantId,email,id,item.projectId,body.requestId,kind,note,fingerprint),
      db.prepare("INSERT INTO cws_files(id,company_id,object_key,storage_provider,name,content_type,size_bytes,sha256,project_id,created_by,project_label,category,audience,reader_emails_json) VALUES(?,?,?,?,?,?,?,?,?,?,?,'kwaliteit','admins','[]')")
        .bind(fileId,tenantId,key,storage?'r2':'d1',name,type,bytes.length,sha256,item.projectId,email,[scope.project.nr,scope.project.name].filter(Boolean).join(' · '))];
    if(storage){await storage.put(key,bytes,{httpMetadata:{contentType:type},customMetadata:{companyId:tenantId,sha256}});uploaded={storage,key};}
    else for(let at=0,index=0;at<bytes.length;at+=CHUNK_BYTES,index++)statements.push(db.prepare('INSERT INTO cws_file_chunks(company_id,file_id,chunk_index,chunk_base64) VALUES(?,?,?,?)').bind(tenantId,fileId,index,encode(bytes.subarray(at,at+CHUNK_BYTES))));
    statements.push(db.prepare('INSERT INTO cws_personal_work_attachments(company_id,employee_email,request_id,file_id) VALUES(?,?,?,?)').bind(tenantId,email,body.requestId,fileId),guard.end);
    try{await db.batch(statements);}catch(error){
      if(uploaded){try{await storage.delete(key);}catch{}uploaded=null;}
      const retry=await attachment(scope,body.requestId);if(same(retry,scope,values))return json(await personalWorkData(scope),200,{'Cache-Control':'private, no-store','X-CWS-Company':tenantId});
      if(/CWS_FILE_QUOTA/.test(String(error.message)))throw httpError('De bestandsruimte van dit bedrijf is vol.',409,'FILE_QUOTA_REACHED');
      if(/CHECK constraint|UNIQUE constraint/.test(String(error.message)))throw personalChanged();throw error;
    }
    uploaded=null;
    return json(await personalWorkData(scope),201,{'Cache-Control':'private, no-store','X-CWS-Company':tenantId});
  }catch(error){if(uploaded)try{await uploaded.storage.delete(uploaded.key);}catch{}return errorResponse(personalWorkError(error));}
}
export function onRequestOptions(){return optionsResponse('GET,POST,OPTIONS');}
export function onRequest(){return json({ok:false},405,{Allow:'GET,POST,OPTIONS'});}
// Field work R15
