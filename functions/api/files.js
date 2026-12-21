import { assertSameOrigin,canWriteState,errorResponse,httpError,json,optionsResponse,responseHeaders,writeAudit } from './_shared.js';
import { cleanString,normalizeEmail,readJsonBody } from './_validation.js';
import { requireCompanyContext,parseJson } from './_tenancy.js';
import { readActiveState } from './_state_storage.js';
const D1_MAX=5*1024*1024,R2_MAX=20*1024*1024,CHUNK_BYTES=64*1024;
const ALLOWED=new Set(['pdf','png','jpg','jpeg','webp','csv','txt','json','xls','xlsx','doc','docx','ifc','step','stp','nc','nc1','dxf','dwg','zip']);
const CATEGORIES=new Set(['tekening','berekening','offerte','opdracht','planning','montage','kwaliteit','overig']);
const AUDIENCES=new Set(['company','project','admins']);
function bucket(env){return env?.FILES||env?.R2||null;}
function manageable(row,user){return canWriteState(user)&&(user.role==='admin'||row.audience==='company'||row.created_by.toLowerCase()===user.email.toLowerCase());}
function visible(row,user){return user.role==='admin'||row.audience==='company'||(row.audience==='project'&&parseJson(row.reader_emails_json,[]).some(email=>String(email).toLowerCase()===user.email.toLowerCase()));}
function fileView(row,user){const edit=manageable(row,user);return {id:row.id,name:row.name,contentType:row.content_type,type:row.name.split('.').at(-1).toLowerCase(),sizeBytes:Number(row.size_bytes),sha256:row.sha256,projectId:row.project_id,projectLabel:row.project_label,revision:row.revision,category:row.category,audience:row.audience,readerEmails:edit?parseJson(row.reader_emails_json,[]):[],metadataVersion:Number(row.metadata_version),canEdit:edit,canDelete:edit,createdBy:row.created_by,createdAt:row.created_at,updatedAt:row.updated_at||row.created_at,downloadUrl:`/api/files?id=${encodeURIComponent(row.id)}`};}
async function projects(db){const resolved=await readActiveState(db,{recover:false});const byId=resolved.state?.projects?.byId||{};return Object.entries(byId).filter(([,p])=>p&&!p.deleted).map(([id,p])=>({id,label:[p.nr||p.code||id,p.name||p.title||'Project'].filter(Boolean).join(' - ')})).sort((a,b)=>a.label.localeCompare(b.label,'nl'));}
function listScope(user){return {sql:"(audience='company' OR ?='admin' OR (audience='project' AND EXISTS(SELECT 1 FROM json_each(reader_emails_json) WHERE lower(value)=?)))",params:[user.role,user.email.toLowerCase()]};}
function searchScope(url,user){
  const access=listScope(user),parts=[access.sql],params=[...access.params];
  // Task details only need the selected documents. Apply the same tenant,
  // reader and project filters as the library, including for restricted files.
  if(url.searchParams.has('linkedIds')){
    const ids=url.searchParams.get('linkedIds').split(',');
    if(!url.searchParams.get('projectId')?.trim()||ids.length>100||ids.some(id=>!/^[a-zA-Z0-9_-]{1,120}$/.test(id)))
      throw httpError('Ongeldige documentselectie.',400,'FILE_FILTER_INVALID');
    parts.push('id IN (SELECT value FROM json_each(?))');
    params.push(JSON.stringify(ids));
  }
  const q=cleanString(url.searchParams.get('q'),{max:160,field:'Zoekterm'});
  for(const token of q.toLowerCase().split(/\s+/).filter(Boolean).slice(0,12)){parts.push("lower(name||' '||revision||' '||category||' '||project_id||' '||project_label) LIKE ? ESCAPE '\\'");params.push('%'+token.replace(/[\\%_]/g,'\\$&')+'%');}
  for(const [key,column,allowed] of [['projectId','project_id',null],['category','category',CATEGORIES],['audience','audience',AUDIENCES]]){
    const value=cleanString(url.searchParams.get(key),{max:120,field:key});if(!value)continue;
    if(allowed&&!allowed.has(value))throw httpError('Ongeldig documentfilter.',400,'FILE_FILTER_INVALID');
    parts.push(column+'=?');params.push(value==='__none__'?'':value);
  }
  const type=String(url.searchParams.get('type')||'').toLowerCase();if(type){if(!ALLOWED.has(type))throw httpError('Ongeldig bestandstypefilter.',400,'FILE_FILTER_INVALID');parts.push('lower(name) LIKE ?');params.push('%.'+type);}
  const limit=Number(url.searchParams.get('limit')||100),offset=Number(url.searchParams.get('offset')||0);
  if(!Number.isInteger(limit)||limit<1||limit>200||!Number.isInteger(offset)||offset<0||offset>1_000_000)throw httpError('Ongeldige documentpagina.',400,'FILE_PAGE_INVALID');
  return {sql:parts.join(' AND '),params,limit,offset};
}
async function metadata(scope,input,previous=null){
  const {db,user,identity,company}=scope;
  const projectId=cleanString(input.projectId??previous?.project_id,{max:120,field:'Project'});
  const revision=cleanString(input.revision??previous?.revision,{max:40,field:'Revisie'});
  const category=String(input.category??previous?.category??'overig');
  const audience=String(input.audience??previous?.audience??'company');
  if(!CATEGORIES.has(category)||!AUDIENCES.has(audience))throw httpError('Ongeldige documentcategorie of toegang.',400,'FILE_METADATA_INVALID');
  if(audience==='admins'&&user.role!=='admin')throw httpError('Alleen een beheerder kan beheerderdocumenten instellen.',403,'FILE_ADMIN_REQUIRED');
  if(previous&&parseJson(company.settings_json).logoFileId===previous.id&&(audience!=='company'||projectId))throw httpError('Het bedrijfslogo moet voor het hele bedrijf beschikbaar blijven.',409,'FILE_IN_USE');
  let projectLabel=previous?.project_label||'';
  if(projectId){const list=await projects(db),project=list.find(p=>p.id===projectId);if(!project&&(!previous||previous.project_id!==projectId||audience==='project'))throw httpError('Het gekozen project bestaat niet in dit bedrijf.',400,'FILE_PROJECT_INVALID');projectLabel=project?.label||projectLabel;}
  else projectLabel='';
  let readers=[];
  if(audience==='project'){
    if(!projectId)throw httpError('Kies een project voor toegang door een projectteam.',400,'FILE_PROJECT_REQUIRED');
    const raw=input.readerEmails??(previous?parseJson(previous.reader_emails_json,[]):[]);
    const values=Array.isArray(raw)?raw:typeof raw==='string'?raw.split(/[;,\s]+/).filter(Boolean):[];
    if(!values.length||values.length>100)throw httpError('Kies expliciet minimaal één en maximaal honderd projectteamleden.',400,'FILE_READERS_REQUIRED');
    readers=[...new Set(values.map(email=>normalizeEmail(email)))];
    const members=await db.prepare('SELECT email FROM cws_memberships WHERE company_id=? AND active=1').bind(scope.tenantId).all();
    const known=new Set((members.results||[]).map(row=>row.email.toLowerCase()));
    if(readers.some(email=>!known.has(email)))throw httpError('Projectteamleden moeten actieve gebruikers van dit bedrijf zijn.',400,'FILE_READERS_INVALID');
    if(user.role!=='admin'&&!readers.includes(identity.email.toLowerCase()))throw httpError('Neem jezelf op in het projectteam om dit document te kunnen beheren.',400,'FILE_READER_SELF_REQUIRED');
  }
  return {projectId,projectLabel,revision,category,audience,readerEmails:readers};
}
async function digest(bytes){return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');}
async function boundedBytes(request,max){
  const declared=Number(request.headers.get('Content-Length')||0);if(declared>max)throw httpError('Bestand is te groot.',413,'FILE_TOO_LARGE',{maxBytes:max});
  if(!request.body)throw httpError('Bestand ontbreekt.',400,'FILE_REQUIRED');
  const reader=request.body.getReader(),chunks=[];let total=0;
  try{while(true){const {done,value}=await reader.read();if(done)break;total+=value.byteLength;if(total>max){await reader.cancel();throw httpError('Bestand is te groot.',413,'FILE_TOO_LARGE',{maxBytes:max});}chunks.push(value);}}
  finally{reader.releaseLock();}
  if(!total)throw httpError('Leeg bestand.',400,'FILE_EMPTY');
  const output=new Uint8Array(total);let at=0;for(const chunk of chunks){output.set(chunk,at);at+=chunk.length;}return output;
}
function validatedType(name,bytes,requested){
  const ext=name.split('.').at(-1).toLowerCase();if(!ALLOWED.has(ext))throw httpError('Dit bestandstype is niet toegestaan.',415,'FILE_TYPE_UNSUPPORTED');
  const starts=(...nums)=>nums.every((n,i)=>bytes[i]===n),ascii=new TextDecoder().decode(bytes.slice(0,20));
  if(ext==='pdf'){if(!ascii.startsWith('%PDF-'))throw httpError('Dit is geen geldig PDF-bestand.',415,'FILE_SIGNATURE_INVALID');return 'application/pdf';}
  if(ext==='png'){if(!starts(137,80,78,71,13,10,26,10))throw httpError('Dit is geen PNG-afbeelding.',415,'FILE_SIGNATURE_INVALID');return 'image/png';}
  if(['jpg','jpeg'].includes(ext)){if(!starts(255,216,255))throw httpError('Dit is geen JPEG-afbeelding.',415,'FILE_SIGNATURE_INVALID');return 'image/jpeg';}
  if(ext==='webp'){if(!ascii.startsWith('RIFF')||ascii.slice(8,12)!=='WEBP')throw httpError('Dit is geen WebP-afbeelding.',415,'FILE_SIGNATURE_INVALID');return 'image/webp';}
  if(['xlsx','docx','zip'].includes(ext)&&!starts(80,75,3,4)&&!starts(80,75,5,6)&&!starts(80,75,7,8))throw httpError('Dit is geen geldig archiefbestand.',415,'FILE_SIGNATURE_INVALID');
  if(['csv','txt','json','ifc','step','stp','nc','nc1','dxf'].includes(ext))return 'text/plain';
  return 'application/octet-stream';
}
function encode(bytes){let text='';for(const b of bytes)text+=String.fromCharCode(b);return btoa(text);}
function decode(value){const str=atob(value),out=new Uint8Array(str.length);for(let i=0;i<str.length;i++)out[i]=str.charCodeAt(i);return out;}
export async function storedFileResponse(context,db,file,{preview=false,verifyObject=false}={}){
  const tenantId=file.company_id,id=file.id;
    let body;
    if(file.storage_provider==='r2'){
      const storage=bucket(context.env);if(!storage)throw httpError('Bestandsopslag is tijdelijk niet beschikbaar.',503,'FILE_STORAGE_UNAVAILABLE');
      const object=await storage.get(file.object_key);if(!object)throw httpError('Bestand niet beschikbaar.',404,'FILE_NOT_FOUND');if(verifyObject){
        if(object.size!==Number(file.size_bytes))throw httpError('Bestandscontrole mislukt.',500,'FILE_INTEGRITY_ERROR');
        const bytes=new Uint8Array(await object.arrayBuffer());
        if(await digest(bytes)!==file.sha256)throw httpError('Bestandscontrole mislukt.',500,'FILE_INTEGRITY_ERROR');
        body=bytes;
      }else body=object.body;
    }else{
      const rows=await db.prepare('SELECT chunk_index,chunk_base64 FROM cws_file_chunks WHERE company_id=? AND file_id=? ORDER BY chunk_index').bind(tenantId,id).all();
      const chunks=rows.results||[],bytes=new Uint8Array(Number(file.size_bytes));let offset=0;
      try{for(let i=0;i<chunks.length;i++){if(Number(chunks[i].chunk_index)!==i)throw new Error('gap');const part=decode(chunks[i].chunk_base64);bytes.set(part,offset);offset+=part.length;}}
      catch{throw httpError('Bestandscontrole mislukt.',500,'FILE_INTEGRITY_ERROR');}
      if(offset!==bytes.length||await digest(bytes)!==file.sha256)throw httpError('Bestandscontrole mislukt.',500,'FILE_INTEGRITY_ERROR');body=bytes;
    }
    const disposition=preview&&/^image\/(png|jpeg|webp)$/.test(file.content_type)?'inline':'attachment';
    return new Response(body,{status:200,headers:responseHeaders({'Content-Type':file.content_type,'Content-Length':String(file.size_bytes),'Content-Disposition':`${disposition}; filename*=UTF-8''${encodeURIComponent(file.name).replace(/'/g,'%27')}`,'Content-Security-Policy':"default-src 'none'; sandbox",'X-CWS-Company':tenantId})});
}
export async function onRequestGet(context){
  try{
    const url=new URL(context.request.url),exit=url.searchParams.get('exit')==='1';
    const {db,user,tenantId,company}=await requireCompanyContext(context,{admin:exit,allowInactive:exit}),id=url.searchParams.get('id');
    if(exit&&url.searchParams.get('companyId')!==tenantId)throw httpError('Open de export vanuit de juiste bedrijfsomgeving.',409,'COMPANY_CONTEXT_CHANGED');
    if(url.searchParams.get('action')==='options'){
      const list=await projects(db);
      const members=canWriteState(user)?await db.prepare('SELECT email,display_name,role FROM cws_memberships WHERE company_id=? AND active=1 ORDER BY display_name,email').bind(tenantId).all():{results:[]};
      return json({ok:true,companyId:tenantId,companyName:company.name,projects:list,members:(members.results||[]).map(row=>({email:row.email,name:row.display_name||row.email,role:row.role})),categories:[...CATEGORIES],types:[...ALLOWED],canUpload:canWriteState(user)},200,{'X-CWS-Company':tenantId});
    }
    if(!id){
      const filter=searchScope(url,user),where='company_id=? AND '+filter.sql,args=[tenantId,...filter.params];
      const [rows,count,usage]=await Promise.all([
        db.prepare('SELECT * FROM cws_files WHERE '+where+' ORDER BY created_at DESC,id DESC LIMIT ? OFFSET ?').bind(...args,filter.limit,filter.offset).all(),
        db.prepare('SELECT COUNT(*) AS total FROM cws_files WHERE '+where).bind(...args).first(),
        db.prepare('SELECT COALESCE(SUM(size_bytes),0) AS bytes FROM cws_files WHERE company_id=?').bind(tenantId).first()
      ]);
      return json({ok:true,companyId:tenantId,companyName:company.name,files:(rows.results||[]).map(row=>fileView(row,user)),total:Number(count.total),limit:filter.limit,offset:filter.offset,hasMore:filter.offset+(rows.results||[]).length<Number(count.total),canUpload:canWriteState(user),maxFileBytes:bucket(context.env)?R2_MAX:D1_MAX,quotaBytes:Number(company.file_quota_bytes),usedBytes:Number(usage.bytes)},200,{'X-CWS-Company':tenantId});
    }
    const file=await db.prepare('SELECT * FROM cws_files WHERE company_id=? AND id=?').bind(tenantId,id).first();
    if(!file||!visible(file,user)||(url.searchParams.has('projectId')&&url.searchParams.get('projectId')!==file.project_id))
      throw httpError('Bestand niet gevonden.',404,'FILE_NOT_FOUND');
    return await storedFileResponse(context,db,file,{preview:url.searchParams.get('preview')==='1'});
  }catch(e){return errorResponse(e);}
}
export async function onRequestPost(context){
  try{
    assertSameOrigin(context.request,context.env||{});
    const scope=await requireCompanyContext(context,{requireExpectedCompany:true}),{db,identity,user,tenantId,company}=scope;
    if(!canWriteState(user))throw httpError('Geen rechten om bestanden toe te voegen.',403,'FILE_WRITE_FORBIDDEN');
    const url=new URL(context.request.url),name=cleanString(url.searchParams.get('name')||context.request.headers.get('X-File-Name'),{max:200,field:'Bestandsnaam',allowEmpty:false});
    if(/[\x00-\x1f\x7f\\/]/.test(name)||name.startsWith('.'))throw httpError('Ongeldige bestandsnaam.',400,'FILE_NAME_INVALID');
    const meta=await metadata(scope,{projectId:url.searchParams.get('projectId'),revision:url.searchParams.get('revision'),category:url.searchParams.get('category')||undefined,audience:url.searchParams.get('audience')||undefined,readerEmails:url.searchParams.get('readers')||undefined});
    const storage=bucket(context.env),bytes=await boundedBytes(context.request,storage?R2_MAX:D1_MAX),type=validatedType(name,bytes,context.request.headers.get('Content-Type'));
    const hash=await digest(bytes),id=crypto.randomUUID(),key=`companies/${tenantId}/${id}`,provider=storage?'r2':'d1';
    const used=await db.prepare('SELECT COALESCE(SUM(size_bytes),0) AS bytes FROM cws_files WHERE company_id=?').bind(tenantId).first();
    if(Number(used.bytes)+bytes.length>Number(company.file_quota_bytes))throw httpError('De bestandsruimte van dit bedrijf is vol.',409,'FILE_QUOTA_REACHED');
    const statements=[db.prepare('INSERT INTO cws_files(id,company_id,object_key,storage_provider,name,content_type,size_bytes,sha256,project_id,created_by,project_label,revision,category,audience,reader_emails_json) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)').bind(id,tenantId,key,provider,name,type,bytes.length,hash,meta.projectId,identity.email,meta.projectLabel,meta.revision,meta.category,meta.audience,JSON.stringify(meta.readerEmails))];
    if(storage){await storage.put(key,bytes,{httpMetadata:{contentType:type},customMetadata:{companyId:tenantId,sha256:hash}});}
    else{for(let at=0,index=0;at<bytes.length;at+=CHUNK_BYTES,index++)statements.push(db.prepare('INSERT INTO cws_file_chunks(company_id,file_id,chunk_index,chunk_base64) VALUES(?,?,?,?)').bind(tenantId,id,index,encode(bytes.subarray(at,at+CHUNK_BYTES))));}
    try{await db.batch(statements);}catch(e){if(storage)try{await storage.delete(key);}catch{}if(/CWS_FILE_QUOTA/.test(String(e?.message)))throw httpError('De bestandsruimte van dit bedrijf is vol.',409,'FILE_QUOTA_REACHED');throw e;}
    await writeAudit(db,identity.email,'file_uploaded',{fileId:id,name,sizeBytes:bytes.length,sha256:hash,...meta},'file',id);
    return json({ok:true,file:fileView(await db.prepare('SELECT * FROM cws_files WHERE company_id=? AND id=?').bind(tenantId,id).first(),user)},201);
  }catch(e){return errorResponse(e);}
}
export async function onRequestDelete(context){
  try{
    assertSameOrigin(context.request,context.env||{});
    const {db,identity,user,tenantId,company}=await requireCompanyContext(context,{requireExpectedCompany:true});
    if(!canWriteState(user))throw httpError('Geen rechten om bestanden te verwijderen.',403,'FILE_WRITE_FORBIDDEN');
    const id=new URL(context.request.url).searchParams.get('id'),file=await db.prepare('SELECT * FROM cws_files WHERE company_id=? AND id=?').bind(tenantId,id||'').first();
    if(!file||!visible(file,user))throw httpError('Bestand niet gevonden.',404,'FILE_NOT_FOUND');
    if(!manageable(file,user))throw httpError('Alleen de eigenaar of een beheerder kan dit afgeschermde document verwijderen.',403,'FILE_WRITE_FORBIDDEN');
    if(parseJson(company.settings_json).logoFileId===id)throw httpError('Dit bestand is het bedrijfslogo. Kies eerst een ander logo.',409,'FILE_IN_USE');
    if(file.storage_provider==='r2'&&!bucket(context.env))throw httpError('Bestandsopslag is tijdelijk niet beschikbaar.',503,'FILE_STORAGE_UNAVAILABLE');
    // Remove authorizing metadata first; a failed object cleanup cannot make it public.
    const removed=await db.prepare("DELETE FROM cws_files WHERE company_id=? AND id=? AND metadata_version=? AND NOT EXISTS(SELECT 1 FROM cws_companies WHERE id=? AND json_extract(settings_json,'$.logoFileId')=?)").bind(tenantId,id,Number(file.metadata_version),tenantId,id).run();
    if(!Number(removed.meta?.changes??removed.changes))throw httpError('Dit document is intussen gewijzigd. Herlaad voordat je opnieuw verwijdert.',409,'FILE_VERSION_CONFLICT');
    if(file.storage_provider==='r2')try{await bucket(context.env).delete(file.object_key);}catch{console.error('CWS private object cleanup deferred',{fileId:id});}
    await writeAudit(db,identity.email,'file_deleted',{fileId:id,name:file.name},'file',id);return json({ok:true,deleted:true});
  }catch(e){
    if(String(e?.message).includes('PERSONAL_WORK_PHOTO_IMMUTABLE'))return errorResponse(httpError('Deze foto hoort bij een vastgelegde storingsmelding.',409,'PERSONAL_WORK_PHOTO_IMMUTABLE'));
    if(String(e?.message).includes('REVISION_PDF_IMMUTABLE'))return errorResponse(httpError('Deze PDF hoort bij een vastgelegde revisie.',409,'REVISION_PDF_IMMUTABLE'));
    return errorResponse(e);
  }
}
export async function onRequestPatch(context){
  try{
    assertSameOrigin(context.request,context.env||{});
    const scope=await requireCompanyContext(context,{requireExpectedCompany:true}),{db,identity,user,tenantId}=scope;
    if(!canWriteState(user))throw httpError('Geen rechten om documenten te wijzigen.',403,'FILE_WRITE_FORBIDDEN');
    const id=new URL(context.request.url).searchParams.get('id')||'',file=await db.prepare('SELECT * FROM cws_files WHERE company_id=? AND id=?').bind(tenantId,id).first();
    if(!file||!visible(file,user))throw httpError('Bestand niet gevonden.',404,'FILE_NOT_FOUND');
    if(!manageable(file,user))throw httpError('Alleen de eigenaar of een beheerder kan dit afgeschermde document wijzigen.',403,'FILE_WRITE_FORBIDDEN');
    const body=await readJsonBody(context.request,24_000);
    if(!body||typeof body!=='object'||Array.isArray(body))throw httpError('Ongeldige documentgegevens.',400,'FILE_METADATA_INVALID');
    if(!Number.isInteger(body.baseVersion)||body.baseVersion<1)throw httpError('De documentversie ontbreekt. Herlaad het document.',428,'FILE_VERSION_REQUIRED');
    // Authorize and update the very same row version. A caller must not be able
    // to predict a future version that follows an intervening access change.
    if(body.baseVersion!==Number(file.metadata_version))throw httpError('Dit document is intussen gewijzigd. Herlaad voordat je opnieuw opslaat.',409,'FILE_VERSION_CONFLICT');
    const meta=await metadata(scope,body,file);
    const result=await db.prepare("UPDATE cws_files SET project_id=?,project_label=?,revision=?,category=?,audience=?,reader_emails_json=?,metadata_version=metadata_version+1,updated_at=CURRENT_TIMESTAMP,updated_by=? WHERE company_id=? AND id=? AND metadata_version=? AND ((?='company' AND ?='') OR NOT EXISTS(SELECT 1 FROM cws_companies WHERE id=? AND json_extract(settings_json,'$.logoFileId')=?))")
      .bind(meta.projectId,meta.projectLabel,meta.revision,meta.category,meta.audience,JSON.stringify(meta.readerEmails),identity.email,tenantId,id,Number(file.metadata_version),meta.audience,meta.projectId,tenantId,id).run();
    if(!Number(result.meta?.changes??result.changes))throw httpError('Dit document is intussen gewijzigd. Herlaad voordat je opnieuw opslaat.',409,'FILE_VERSION_CONFLICT');
    await writeAudit(db,identity.email,'file_metadata_updated',{fileId:id,name:file.name,before:{projectId:file.project_id,revision:file.revision,category:file.category,audience:file.audience,readerEmails:parseJson(file.reader_emails_json,[])},after:meta},'file',id);
    return json({ok:true,file:fileView(await db.prepare('SELECT * FROM cws_files WHERE company_id=? AND id=?').bind(tenantId,id).first(),user)});
  }catch(e){
    if(String(e?.message).includes('PERSONAL_WORK_PHOTO_IMMUTABLE'))return errorResponse(httpError('Deze foto hoort bij een vastgelegde storingsmelding.',409,'PERSONAL_WORK_PHOTO_IMMUTABLE'));
    if(String(e?.message).includes('REVISION_PDF_IMMUTABLE'))return errorResponse(httpError('Deze PDF hoort bij een vastgelegde revisie.',409,'REVISION_PDF_IMMUTABLE'));
    return errorResponse(e);
  }
}
export function onRequestOptions(){return optionsResponse('GET,POST,PATCH,DELETE,OPTIONS');}
export function onRequest(){return json({ok:false,error:'Method not allowed.'},405,{Allow:'GET,POST,PATCH,DELETE,OPTIONS'});}
// Reuse the same bounded storage and byte validation for assignment-scoped
// fault photos; that endpoint supplies its own stricter recipient authorization.
export {bucket,boundedBytes,validatedType,digest,encode,D1_MAX,R2_MAX,CHUNK_BYTES};
