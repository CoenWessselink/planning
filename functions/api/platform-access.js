import {assertSameOrigin,errorResponse,httpError,json,optionsResponse} from './_shared.js';
import {cleanString,normalizeEmail,readJsonBody} from './_validation.js';
import {requirePlatformContext,memberError} from './_tenancy.js';

const products = ['planning','material','weld'];
const missing = () => httpError('Geen bestaand lidmaatschap gevonden.',404,'ACCESS_MEMBER_NOT_FOUND');
const conflict = () => httpError('De toegang kan niet worden gewijzigd. Controleer het lidmaatschap opnieuw.',409,'ACCESS_CONFLICT');
const stale = () => httpError('Het klantdossier is gewijzigd. Open het opnieuw.',409,'CUSTOMER_VERSION_CONFLICT');
const invalid = () => httpError('Ongeldige aanvraag voor producttoegang.',400,'ACCESS_INVALID');
const unavailable = () => httpError('De productdienst is niet bereikbaar of de uitkomst is onbekend. Herhaal dezelfde aanvraag.',503,'ACCESS_UNAVAILABLE');
const printable = value => typeof value==='string' && /^[!-~]{1,160}$/.test(value);
const idPattern = /^[a-zA-Z0-9_-]{1,120}$/;
const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;

function parse(input, actor) {
  if (!input || typeof input!=='object' || !['inspect','set'].includes(input.action) ||
      !products.includes(input.product) || typeof input.id!=='string' || !idPattern.test(input.id) ||
      !Number.isSafeInteger(input.version) || input.version<1 || typeof input.email!=='string') throw invalid();
  const keys=['id','version','action','product','email'];
  const command={action:input.action,email:normalizeEmail(input.email)};
  if(input.action==='set'){
    keys.push('requestId','reason','active','expectedVersion');
    if(typeof input.requestId!=='string' || !uuid.test(input.requestId) || typeof input.active!=='boolean' ||
       !printable(input.expectedVersion) || typeof input.reason!=='string' || /[\u0000-\u001f]/.test(input.reason))throw invalid();
    if(command.email===actor)throw httpError('U kunt uw eigen toegang hier niet aanpassen.',409,'ACCESS_SELF_CHANGE');
    Object.assign(command,{requestId:input.requestId.toLowerCase(),actor,active:input.active,
      expectedVersion:input.expectedVersion,reason:cleanString(input.reason,{max:500,field:'Reden',allowEmpty:false})});
  }
  if(Object.keys(input).some(k=>!keys.includes(k)))throw invalid();
  return command;
}

// Read credentials are never reused for writes. Browser input cannot supply an origin,
// service credential, actor or native company id.
function connection(env,product) {
  const prefix=product==='material'?'CWS_PLATFORM_MATERIAL':'CWS_PLATFORM_WELD';
  const token=env[prefix+'_ACCESS_TOKEN'];
  const otherTokens=['CWS_PLATFORM_MATERIAL_TOKEN','CWS_PLATFORM_WELD_TOKEN',
    product==='material'?'CWS_PLATFORM_WELD_ACCESS_TOKEN':'CWS_PLATFORM_MATERIAL_ACCESS_TOKEN'];
  const fail=()=>httpError('Producttoegang is voor deze koppeling niet ingesteld.',503,'ACCESS_NOT_CONFIGURED');
  if(typeof token!=='string'|| !/^[!-~]{32,512}$/.test(token) || token.includes(',') || otherTokens.some(key=>env[key]===token))throw fail();
  let url;
  try {url=new URL(env[prefix+'_ORIGIN']);} catch {throw fail();}
  if(url.protocol!=='https:'||url.username||url.password||url.pathname!=='/'||url.search||url.hash)throw fail();
  url.pathname=product==='material'?'/api/platform/customer-access':'/api/v1/platform/customer-access';
  return {url:url.href,token};
}
async function remote({url,token},command) {
  try {
    const response=await fetch(url,{method:'POST',redirect:'manual',signal:AbortSignal.timeout(6000),
      headers:{Accept:'application/json','Content-Type':'application/json',Authorization:'Bearer '+token},
      body:JSON.stringify(command)});
    if(!/^application\/json(?:;|$)/i.test(response.headers.get('content-type')||''))throw unavailable();
    const data=await response.json();
    if([404,409].includes(response.status) && typeof (data?.code??data?.detail)==='string' &&
       /^[A-Z0-9_]+$/.test(data.code??data.detail))return {status:response.status};
    if(response.status!==200 || data?.companyId!==command.companyId || data.email!==command.email ||
       typeof data.active!=='boolean' || typeof data.role!=='string' || !data.role.trim() || data.role.length>100 ||
       !printable(data.version) || (command.action==='set' &&
         (data.requestId!==command.requestId || data.active!==command.active)))throw unavailable();
    return {status:200,active:data.active,role:data.role,version:data.version};
  }catch{throw unavailable();}
}
function result(command,row) {
  if(row?.status===404)throw missing();
  if(row?.status===409)throw conflict();
  if(!row || row.status!==200)throw unavailable();
  return json({ok:true,access:{companyId:command.companyId,email:command.email,active:command.active??Boolean(row.active),
    role:row.role,version:row.version,...(command.requestId?{requestId:command.requestId}:{})}});
}
async function inspect(db,command,target) {
  if(target)return result(command,await remote(target,command));
  const row=await db.prepare('SELECT active,role,access_version AS version FROM cws_memberships WHERE company_id=? AND email=?')
    .bind(command.companyId,command.email).first();
  if(!row)throw missing();
  return result(command,{...row,status:200});
}
async function apply(db,input,command,target) {
  const {requestId,actor,email,reason,active,expectedVersion,companyId}=command;
  const {id,version,product}=input;
  const values=[requestId,id,version,product,companyId,email,Number(active),expectedVersion,actor,reason];
  // Bind the resolved company and dossier version in the write itself. A competing
  // request with the same UUID must match every field before any remote retry.
  await db.prepare(`INSERT INTO cws_platform_access_requests
    (request_id,customer_id,customer_version,product,company_id,email,active,expected_version,actor,reason)
    SELECT ?,?,?,?,?,?,?,?,?,? FROM cws_platform_customers WHERE id=? AND version=?
    AND (CASE ? WHEN 'planning' THEN planning_id WHEN 'material' THEN material_id WHEN 'weld' THEN weld_id END)=?
    ON CONFLICT(request_id) DO NOTHING`).bind(...values,id,version,product,companyId).run();
  const row=await db.prepare(`SELECT a.request_id,r.status,r.role,r.version FROM cws_platform_access_requests a
    LEFT JOIN cws_platform_access_receipts r ON r.request_id=a.request_id
    WHERE a.request_id=? AND a.customer_id=? AND a.customer_version=? AND a.product=? AND a.company_id=?
    AND a.email=? AND a.active=? AND a.expected_version=? AND a.actor=? AND a.reason=?`).bind(...values).first();
  if(!row)throw httpError('Dit verzoek hoort bij andere gegevens of een oudere versie.',409,'ACCESS_REQUEST_CONFLICT');
  if(row.status || !target)return result(command,row);
  const reply=await remote(target,command);
  await db.prepare(`INSERT INTO cws_platform_access_receipts(request_id,status,role,version) VALUES(?,?,?,?)
    ON CONFLICT(request_id) DO NOTHING`).bind(requestId,reply.status,reply.role??null,reply.version??null).run();
  return result(command,await db.prepare('SELECT status,role,version FROM cws_platform_access_receipts WHERE request_id=?')
    .bind(requestId).first());
}
// A closed browser can recover an uncertain operation. The original actor
// must request the same dossier version, and all mutation data comes from storage.
async function resume(db,input,actor) {
  if(typeof input.requestId!=='string' || !uuid.test(input.requestId) ||
     typeof input.id!=='string' || !idPattern.test(input.id) || !Number.isSafeInteger(input.version) ||
     Object.keys(input).some(k=>!['action','requestId','id','version'].includes(k)))throw invalid();
  const row=await db.prepare(`SELECT product,email,active,reason,expected_version FROM cws_platform_access_requests
    WHERE request_id=? AND actor=? AND customer_id=? AND customer_version=? AND product IN ('material','weld')`)
    .bind(input.requestId.toLowerCase(),actor,input.id,input.version).first();
  if(!row)throw httpError('Oorspronkelijk verzoek niet gevonden.',404,'ACCESS_REQUEST_NOT_FOUND');
  return {...input,action:'set',product:row.product,email:row.email,active:Boolean(row.active),
    reason:row.reason,expectedVersion:row.expected_version};
}
export async function onRequestPost(context) {
  try {
    assertSameOrigin(context.request,context.env);
    const {db,identity}=await requirePlatformContext(context);
    const body=await readJsonBody(context.request,4096);
    const input=body?.action==='resume'?await resume(db,body,identity.email):body;
    const command=parse(input,identity.email);
    const customer=await db.prepare('SELECT * FROM cws_platform_customers WHERE id=?').bind(input.id).first();
    if(!customer)throw httpError('Klant niet gevonden.',404,'CUSTOMER_NOT_FOUND');
    if(customer.version!==input.version)throw stale();
    command.companyId=customer[input.product+'_id'];
    if(!command.companyId)throw httpError('Geen productkoppeling.',409,'PRODUCT_UNLINKED');
    const target=input.product==='planning'?null:connection(context.env,input.product);
    return command.action==='inspect'?await inspect(db,command,target):await apply(db,input,command,target);
  }catch(error){
    if(/CWS_ACCESS_MISSING/.test(error.message))return errorResponse(missing());
    if(/CWS_ACCESS_STALE/.test(error.message))return errorResponse(conflict());
    return errorResponse(memberError(error));
  }
}
export async function onRequestGet(context) {
  try {
    const {db}=await requirePlatformContext(context);
    const q=new URL(context.request.url).searchParams;
    const id=q.get('id'),before=Number(q.get('before')??Number.MAX_SAFE_INTEGER);
    if(!id || !idPattern.test(id) || !Number.isSafeInteger(before) || before<1)throw invalid();
    const {results}=await db.prepare(`SELECT a.seq,a.request_id AS requestId,a.product,a.company_id AS companyId,
      a.customer_version AS customerVersion,a.email,a.active,a.actor,a.reason,a.created_at AS createdAt,
      r.completed_at AS completedAt, r.status
      FROM cws_platform_access_requests a LEFT JOIN cws_platform_access_receipts r ON r.request_id=a.request_id
      WHERE a.customer_id=? AND a.seq<? ORDER BY a.seq DESC LIMIT 51`).bind(id,before).all();
    const history=results.slice(0,50).map(({status,active,...entry})=>({...entry,active:Boolean(active),
      outcome:status===200?'applied':status?'rejected':'unconfirmed'}));
    return json({ok:true,history,next:results.length>50?history.at(-1).seq:null});
  }catch(error){return errorResponse(error);}
}
export function onRequestOptions(){return optionsResponse('GET,POST,OPTIONS');}
export function onRequest(){return json({ok:false},405,{Allow:'GET,POST,OPTIONS'});}
