import { assertSameOrigin,canWriteState,errorResponse,httpError,json,optionsResponse,responseHeaders,writeAudit } from './_shared.js';
import { cleanString } from './_validation.js';
import { requireCompanyContext,parseJson } from './_tenancy.js';
const D1_MAX=5*1024*1024,R2_MAX=20*1024*1024,CHUNK_BYTES=64*1024;
const ALLOWED=new Set(['pdf','png','jpg','jpeg','webp','csv','txt','json','xls','xlsx','doc','docx','ifc','step','stp','nc','nc1','dxf','dwg','zip']);
function bucket(env){return env?.FILES||env?.R2||null;}
function fileView(row){return {id:row.id,name:row.name,contentType:row.content_type,sizeBytes:Number(row.size_bytes),sha256:row.sha256,projectId:row.project_id,createdBy:row.created_by,createdAt:row.created_at,downloadUrl:`/api/files?id=${encodeURIComponent(row.id)}`};}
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
export async function onRequestGet(context){
  try{
    const {db,tenantId,company}=await requireCompanyContext(context),url=new URL(context.request.url),id=url.searchParams.get('id');
    if(!id){const rows=await db.prepare('SELECT * FROM cws_files WHERE company_id=? ORDER BY created_at DESC LIMIT 1000').bind(tenantId).all();const usage=await db.prepare('SELECT COALESCE(SUM(size_bytes),0) AS bytes FROM cws_files WHERE company_id=?').bind(tenantId).first();return json({ok:true,files:(rows.results||[]).map(fileView),maxFileBytes:bucket(context.env)?R2_MAX:D1_MAX,quotaBytes:Number(company.file_quota_bytes),usedBytes:Number(usage.bytes)});}
    const file=await db.prepare('SELECT * FROM cws_files WHERE company_id=? AND id=?').bind(tenantId,id).first();if(!file)throw httpError('Bestand niet gevonden.',404,'FILE_NOT_FOUND');
    let body;
    if(file.storage_provider==='r2'){
      const storage=bucket(context.env);if(!storage)throw httpError('Bestandsopslag is tijdelijk niet beschikbaar.',503,'FILE_STORAGE_UNAVAILABLE');
      const object=await storage.get(file.object_key);if(!object)throw httpError('Bestand niet beschikbaar.',404,'FILE_NOT_FOUND');body=object.body;
    }else{
      const rows=await db.prepare('SELECT chunk_index,chunk_base64 FROM cws_file_chunks WHERE company_id=? AND file_id=? ORDER BY chunk_index').bind(tenantId,id).all();
      const chunks=rows.results||[],bytes=new Uint8Array(Number(file.size_bytes));let offset=0;
      try{for(let i=0;i<chunks.length;i++){if(Number(chunks[i].chunk_index)!==i)throw new Error('gap');const part=decode(chunks[i].chunk_base64);bytes.set(part,offset);offset+=part.length;}}
      catch{throw httpError('Bestandscontrole mislukt.',500,'FILE_INTEGRITY_ERROR');}
      if(offset!==bytes.length||await digest(bytes)!==file.sha256)throw httpError('Bestandscontrole mislukt.',500,'FILE_INTEGRITY_ERROR');body=bytes;
    }
    const disposition=url.searchParams.get('preview')==='1'&&/^image\/(png|jpeg|webp)$/.test(file.content_type)?'inline':'attachment';
    return new Response(body,{status:200,headers:responseHeaders({'Content-Type':file.content_type,'Content-Length':String(file.size_bytes),'Content-Disposition':`${disposition}; filename*=UTF-8''${encodeURIComponent(file.name).replace(/'/g,'%27')}`,'Content-Security-Policy':"default-src 'none'; sandbox",'X-CWS-Company':tenantId})});
  }catch(e){return errorResponse(e);}
}
export async function onRequestPost(context){
  try{
    assertSameOrigin(context.request,context.env||{});
    const {db,identity,user,tenantId,company}=await requireCompanyContext(context,{requireExpectedCompany:true});
    if(!canWriteState(user))throw httpError('Geen rechten om bestanden toe te voegen.',403,'FILE_WRITE_FORBIDDEN');
    const url=new URL(context.request.url),name=cleanString(url.searchParams.get('name')||context.request.headers.get('X-File-Name'),{max:200,field:'Bestandsnaam',allowEmpty:false});
    if(/[\x00-\x1f\x7f\\/]/.test(name)||name.startsWith('.'))throw httpError('Ongeldige bestandsnaam.',400,'FILE_NAME_INVALID');
    const projectId=cleanString(url.searchParams.get('projectId'),{max:120,field:'Project'});
    const storage=bucket(context.env),bytes=await boundedBytes(context.request,storage?R2_MAX:D1_MAX),type=validatedType(name,bytes,context.request.headers.get('Content-Type'));
    const hash=await digest(bytes),id=crypto.randomUUID(),key=`companies/${tenantId}/${id}`,provider=storage?'r2':'d1';
    const used=await db.prepare('SELECT COALESCE(SUM(size_bytes),0) AS bytes FROM cws_files WHERE company_id=?').bind(tenantId).first();
    if(Number(used.bytes)+bytes.length>Number(company.file_quota_bytes))throw httpError('De bestandsruimte van dit bedrijf is vol.',409,'FILE_QUOTA_REACHED');
    const statements=[db.prepare('INSERT INTO cws_files(id,company_id,object_key,storage_provider,name,content_type,size_bytes,sha256,project_id,created_by) VALUES(?,?,?,?,?,?,?,?,?,?)').bind(id,tenantId,key,provider,name,type,bytes.length,hash,projectId,identity.email)];
    if(storage){await storage.put(key,bytes,{httpMetadata:{contentType:type},customMetadata:{companyId:tenantId,sha256:hash}});}
    else{for(let at=0,index=0;at<bytes.length;at+=CHUNK_BYTES,index++)statements.push(db.prepare('INSERT INTO cws_file_chunks(company_id,file_id,chunk_index,chunk_base64) VALUES(?,?,?,?)').bind(tenantId,id,index,encode(bytes.subarray(at,at+CHUNK_BYTES))));}
    try{await db.batch(statements);}catch(e){if(storage)try{await storage.delete(key);}catch{}if(/CWS_FILE_QUOTA/.test(String(e?.message)))throw httpError('De bestandsruimte van dit bedrijf is vol.',409,'FILE_QUOTA_REACHED');throw e;}
    await writeAudit(db,identity.email,'file_uploaded',{fileId:id,name,sizeBytes:bytes.length,sha256:hash},'file',id);
    return json({ok:true,file:fileView(await db.prepare('SELECT * FROM cws_files WHERE company_id=? AND id=?').bind(tenantId,id).first())},201);
  }catch(e){return errorResponse(e);}
}
export async function onRequestDelete(context){
  try{
    assertSameOrigin(context.request,context.env||{});
    const {db,identity,user,tenantId,company}=await requireCompanyContext(context,{requireExpectedCompany:true});
    if(!canWriteState(user))throw httpError('Geen rechten om bestanden te verwijderen.',403,'FILE_WRITE_FORBIDDEN');
    const id=new URL(context.request.url).searchParams.get('id'),file=await db.prepare('SELECT * FROM cws_files WHERE company_id=? AND id=?').bind(tenantId,id||'').first();
    if(!file)throw httpError('Bestand niet gevonden.',404,'FILE_NOT_FOUND');
    if(parseJson(company.settings_json).logoFileId===id)throw httpError('Dit bestand is het bedrijfslogo. Kies eerst een ander logo.',409,'FILE_IN_USE');
    if(file.storage_provider==='r2'&&!bucket(context.env))throw httpError('Bestandsopslag is tijdelijk niet beschikbaar.',503,'FILE_STORAGE_UNAVAILABLE');
    // Remove authorizing metadata first; a failed object cleanup cannot make it public.
    await db.prepare('DELETE FROM cws_files WHERE company_id=? AND id=?').bind(tenantId,id).run();
    if(file.storage_provider==='r2')try{await bucket(context.env).delete(file.object_key);}catch{console.error('CWS private object cleanup deferred',{fileId:id});}
    await writeAudit(db,identity.email,'file_deleted',{fileId:id,name:file.name},'file',id);return json({ok:true,deleted:true});
  }catch(e){return errorResponse(e);}
}
export function onRequestOptions(){return optionsResponse('GET,POST,DELETE,OPTIONS');}
export function onRequest(){return json({ok:false,error:'Method not allowed.'},405,{Allow:'GET,POST,DELETE,OPTIONS'});}
