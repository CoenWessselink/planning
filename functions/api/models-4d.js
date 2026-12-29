import {
  assertSameOrigin, canWriteState, errorResponse, httpError, json, optionsResponse,
  prepareAudit, responseHeaders, STATE_KEY,
} from './_shared.js';
import { GANTT_PACKAGE_SQL, requireModule } from './_module_scope.js';
import { requireCompanyContext } from './_tenancy.js';
import { availableProject } from './_project_members.js';
import { readActiveState } from './_state_storage.js';
import { boundedBytes, digest } from './files.js';

const METHODS = 'GET,POST,PUT,DELETE,OPTIONS';
const MiB = 1024 * 1024, CHUNK = MiB / 2;
const SIZES = {file:'size_bytes', csv:'csv_bytes', settings:'settings_bytes'};
const STAGES = ['production','coating','transport','assembly'];
const MISSING = () => httpError('Deze modelversie is niet beschikbaar.',404,'MODEL_NOT_FOUND');
const INVALID = () => httpError('Ongeldige modelgegevens.',400,'MODEL_INVALID');
const CONTROL = /[\u0000-\u001f\u007f]/;

function text(value, max, empty=false) {
  return typeof value === 'string' && value.length <= max && (empty || value.trim()) && !CONTROL.test(value);
}
function metadata(body) {
  const {name,size,csvName='',csvSize=0,settingsSize} = body || {};
  if (!text(name,255) || !text(csvName,255,true) || /[\\/]/.test(name+csvName)) throw INVALID();
  const max = /\.(ifc|rvt)$/i.test(name) ? 100 : /\.(stp|step)$/i.test(name) ? 60 : /\.cws4d\.json$/i.test(name) ? 64 : 0;
  if (!max || (csvName && (!/\.csv$/i.test(csvName) || /\.json$/i.test(name))))
    throw httpError('Kies IFC, RVT, STEP of .cws4d.json. Bij JSON is geen aparte CSV mogelijk.',415,'MODEL_FILE_TYPE');
  if (![size,csvSize,settingsSize].every(Number.isSafeInteger) || size<=0 || csvSize<0 || settingsSize<=0 || Boolean(csvName)!==Boolean(csvSize))
    throw INVALID();
  if (size>max*MiB || csvSize>12*MiB || settingsSize>4*MiB)
    throw httpError(`Maximaal ${max} MiB voor dit model, 12 MiB voor de stuklijst en 4 MiB voor alle instellingen.`,413,'MODEL_TOO_LARGE');
  return [name,size,csvName,csvSize,settingsSize];
}
function checkSignature(bytes, part, name) {
  if (part==='settings') return;
  const header = new TextDecoder().decode(bytes.subarray(0,4096)).trimStart();
  const valid = part==='csv' ? !header.includes('\0') :
    /\.rvt$/i.test(name) ? bytes.length>=512&&[208,207,17,224,161,177,26,225].every((v,i)=>bytes[i]===v) :
    /\.json$/i.test(name) ? header.startsWith('{') : /^ISO-10303-21\s*;/i.test(header);
  if (!valid) throw httpError('Het bestand komt niet overeen met het opgegeven type.',415,'MODEL_SIGNATURE');
}
function parseJson(bytes) {
  try { return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes)); }
  catch { throw INVALID(); }
}
function checkSettings(input, rows) {
  const allowed = (obj,keys) => obj && typeof obj==='object' && !Array.isArray(obj) && Object.keys(obj).every(k=>keys.includes(k));
  if (!allowed(input,['manual','stages','rate','unit','bookmarks']) ||
      !Number.isFinite(input.rate) || input.rate<0 || input.rate>10000 || !['piece','tonne'].includes(input.unit)) throw INVALID();
  const {manual,stages={},bookmarks=[]} = input;
  if (!allowed(stages,STAGES)) throw INVALID();
  const targets = new Set(rows.filter(r=>r && r.id && !r.milestone && r.type!=='summary' && r.type!=='milestone').map(r=>String(r.id)));
  for (const links of [manual,...Object.values(stages)]) {
    if (!Array.isArray(links)) throw INVALID();
    const seen = new Set();
    for (const pair of links) {
      if (!Array.isArray(pair) || pair.length!==2 || !text(pair[0],1024) || !text(pair[1],256,true) || seen.has(pair[0])) throw INVALID();
      if (pair[1] && !targets.has(pair[1]))
        throw httpError('Een gekoppelde taak ontbreekt in de opgeslagen projectplanning. Sla de planning op of controleer de koppelingen.',409,'MODEL_TASK_INVALID');
      seen.add(pair[0]);
    }
  }
  if (!Array.isArray(bookmarks) || bookmarks.length>10)
    throw httpError('Bewaar maximaal 10 camerastandpunten per versie.',400,'MODEL_BOOKMARK_LIMIT');
  const keys=['yaw','tilt','zoom','x','y'];
  for (const item of bookmarks) {
    if (!allowed(item,['name','camera']) || !text(item.name,255)) throw INVALID();
    const c=item.camera;
    if (!allowed(c,[...keys,'pivot']) || !keys.every(k=>Number.isFinite(c[k])) ||
        !(c.pivot===null || (Array.isArray(c.pivot) && c.pivot.length===3 && c.pivot.every(Number.isFinite)))) throw INVALID();
  }
}

// Recheck the membership, package and exact project-state version in the same
// transaction as each write. No browser-supplied role or version is trusted.
const AUTHORITY = `SELECT 1 FROM cws_memberships m JOIN cws_companies c ON c.id=m.company_id
  JOIN app_state a ON a.tenant_id=c.id AND a.state_key=? AND a.version=?
  WHERE c.id=? AND lower(m.email)=lower(?) AND m.active=1 AND m.role=? AND m.access_scope='company'
  AND c.status='active' AND (c.billing_access_until IS NULL OR julianday(c.billing_access_until)>julianday('now'))
  AND (c.trial_enabled=0 OR c.billing_access_until IS NOT NULL OR
    (julianday(c.trial_starts_at)<=julianday('now') AND julianday(c.trial_ends_at)>julianday('now')))
  AND ${GANTT_PACKAGE_SQL}`;
async function authorize(context) {
  const {request} = context;
  assertSameOrigin(request,context.env);
  const scope=await requireCompanyContext(context,{requireExpectedCompany:true});
  const {db,user,identity,tenantId}=scope;
  if (!request.headers.get('X-CWS-Company') || !request.headers.get('X-CWS-Identity'))
    throw httpError('Open de planning opnieuw in de juiste bedrijfsomgeving.',428,'MODEL_CONTEXT_REQUIRED');
  requireModule(user,'gantt');
  if (scope.supportSession || user.accessScope!=='company' || !['admin','planner','viewer'].includes(user.role) ||
      (request.method!=='GET' && !canWriteState(user)))
    throw httpError('Geen toegang tot deze modelbewerking.',403,'MODEL_FORBIDDEN');
  const params=new URL(request.url).searchParams;
  const pid=params.get('projectId'), id=params.get('id'), action=params.get('action');
  if (!text(pid,160) || (id!==null && !/^[0-9a-f-]{36}$/.test(id))) throw INVALID();
  const key=[tenantId,pid,id];
  const model=id ? await db.prepare('SELECT * FROM cws_4d_models WHERE company_id=? AND project_id=? AND id=?').bind(...key).first() : null;
  if (id && !model) throw MISSING();
  let version=model?.state_version, state;
  // Most chunk requests follow the project check performed on reservation or
  // publication. A changed project snapshot always requires a fresh check.
  if (!model || action==='commit' || !(await db.prepare(
      'SELECT 1 FROM app_state WHERE tenant_id=? AND state_key=? AND version=?').bind(tenantId,STATE_KEY,version).first())) {
    const current=await readActiveState(db,{recover:false});
    state=current.state;
    version=current.activeVersion;
    if (!availableProject(state?.projects?.byId,pid)) throw httpError('Project niet gevonden.',404,'PROJECT_NOT_FOUND');
  }
  const auth=[STATE_KEY,version,tenantId,identity.email,user.role];
  const headers={'X-CWS-Company':tenantId,'X-CWS-User-Email':identity.email};
  function result(payload={}) { return json({ok:true,...payload},200,headers); }
  async function write(statements, condition='1', args=[]) {
    const token=crypto.randomUUID();
    await db.batch([
      db.prepare(`INSERT INTO cws_project_authority_checks(id,allowed) SELECT ?,EXISTS(${AUTHORITY}) AND (${condition})`).bind(token,...auth,...args),
      ...statements,
      db.prepare('DELETE FROM cws_project_authority_checks WHERE id=?').bind(token),
    ]);
  }
  return {db,user,email:identity.email,tenantId,params,pid,id,action,key,model,state,version,auth,headers,result,write};
}

function view(model,user) {
  return {id:model.id,name:model.name,size:model.size_bytes,csvName:model.csv_name,csvSize:model.csv_bytes,
    settingsSize:model.settings_bytes,createdAt:model.committed_at,createdBy:model.created_by,
    canDelete:canWriteState(user) && (user.role==='admin' || model.created_by===user.email)};
}
function position({params,model}) {
  const part=params.get('part'), index=params.get('n');
  if (!Object.hasOwn(SIZES,part) || !/^(?:0|[1-9]\d{0,2})$/.test(index)) throw INVALID();
  const n=Number(index), length=Math.min(CHUNK,model[SIZES[part]]-n*CHUNK);
  if (length<=0) throw INVALID();
  return {part,n,length};
}
async function read(s) {
  const {db,model,tenantId,pid,user,auth,result,headers,key}=s;
  if (!model) {
    const rows=await db.prepare(`SELECT * FROM cws_4d_models WHERE company_id=? AND project_id=?
      AND committed_at IS NOT NULL AND EXISTS(${AUTHORITY}) ORDER BY committed_at DESC,rowid DESC`).bind(tenantId,pid,...auth).all();
    return result({models:rows.results.map(row=>view(row,user))});
  }
  if (!model.committed_at) throw MISSING();
  if (!s.params.has('part')) {
    if (!await db.prepare(AUTHORITY).bind(...auth).first()) throw MISSING();
    return result({model:view(model,user)});
  }
  const {part,n,length}=position(s);
  const row=await db.prepare(`SELECT data,sha256 FROM cws_4d_chunks WHERE company_id=? AND project_id=?
    AND model_id=? AND part=? AND n=? AND EXISTS(${AUTHORITY})`).bind(...key,part,n,...auth).first();
  if (!row) throw MISSING();
  const bytes=new Uint8Array(row.data);
  if (bytes.length!==length || await digest(bytes)!==row.sha256)
    throw httpError('De opgeslagen versie is beschadigd.',409,'MODEL_CORRUPT');
  return new Response(bytes,{headers:responseHeaders({...headers,'Content-Type':'application/octet-stream',
    'Content-Disposition':'attachment','X-CWS-SHA256':row.sha256})});
}

async function start(s,request) {
  if (s.id) throw INVALID();
  const meta=metadata(parseJson(await boundedBytes(request,4096)));
  const {db,tenantId,pid,version,email}=s, id=crypto.randomUUID();
  await s.write([
    db.prepare('DELETE FROM cws_4d_models WHERE company_id=? AND committed_at IS NULL AND expires_at<=unixepoch()').bind(tenantId),
    db.prepare(`INSERT INTO cws_4d_models(company_id,project_id,id,state_version,name,size_bytes,csv_name,csv_bytes,settings_bytes,created_by,expires_at)
      VALUES(?,?,?,?,?,?,?,?,?,?,unixepoch()+7200)`).bind(tenantId,pid,id,version,...meta,email),
  ]);
  return s.result({id});
}
const PENDING = `EXISTS(SELECT 1 FROM cws_4d_models WHERE company_id=? AND project_id=? AND id=?
  AND created_by=? AND committed_at IS NULL AND expires_at>unixepoch())`;
async function upload(s,request) {
  const {db,key,model,email}=s;
  if (!model || model.created_by!==email || model.committed_at) throw MISSING();
  const {part,n,length}=position(s);
  const bytes=await boundedBytes(request,length);
  if (bytes.length!==length) throw INVALID();
  if (!n) checkSignature(bytes,part,model.name);
  const sha=await digest(bytes);
  if (sha!==request.headers.get('X-CWS-SHA256')) throw httpError('Onvolledig modeldeel.',400,'MODEL_CHECKSUM');
  await s.write([db.prepare(`INSERT INTO cws_4d_chunks(company_id,project_id,model_id,part,n,byte_count,sha256,data)
    VALUES(?,?,?,?,?,?,?,?)`).bind(...key,part,n,length,sha,bytes.buffer)],PENDING,[...key,email]);
  return s.result();
}
async function commit(s) {
  const {db,key,model,email,pid,state,version}=s;
  if (!model || model.created_by!==email || model.committed_at) throw MISSING();
  const settings=new Uint8Array(model.settings_bytes);
  for (let offset=0;offset<settings.length;offset+=CHUNK) {
    const row=await db.prepare(`SELECT data,sha256 FROM cws_4d_chunks WHERE company_id=? AND project_id=?
      AND model_id=? AND part='settings' AND n=?`).bind(...key,offset/CHUNK).first();
    if (!row) throw httpError('Instellingen ontbreken.',409,'MODEL_INCOMPLETE');
    const bytes=new Uint8Array(row.data);
    if (await digest(bytes)!==row.sha256) throw INVALID();
    settings.set(bytes,offset);
  }
  checkSettings(parseJson(settings),state.ganttV2?.byProject?.[pid]?.rows || []);
  // The publish trigger checks completeness. No chunk can be replaced between
  // validating the settings and publishing, even from a second browser tab.
  const now=new Date().toISOString();
  await s.write([
    db.prepare(`UPDATE cws_4d_models SET committed_at=?,state_version=? WHERE company_id=? AND project_id=? AND id=?`).bind(now,version,...key),
    prepareAudit(db,email,'models4d.publish',{projectId:pid,bytes:model.size_bytes},'model4d',model.id),
  ],PENDING,[...key,email]);
  return s.result({model:view({...model,committed_at:now},s.user)});
}
async function remove(s) {
  const {db,key,user,email,pid,action,model}=s;
  const abort=action==='abort';
  if (!model || (!abort && action!==null) || (abort ? model.committed_at || model.created_by!==email :
      !model.committed_at || !view(model,user).canDelete)) throw MISSING();
  const condition=`EXISTS(SELECT 1 FROM cws_4d_models WHERE company_id=? AND project_id=? AND id=? AND
    committed_at IS ${abort?'':'NOT'} NULL AND created_by=?)`;
  const writes=[db.prepare('DELETE FROM cws_4d_models WHERE company_id=? AND project_id=? AND id=?').bind(...key)];
  if (!abort) writes.push(prepareAudit(db,email,'models4d.delete',{projectId:pid},'model4d',model.id));
  await s.write(writes,condition,[...key,model.created_by]);
  return s.result();
}

async function route(context,handler) {
  try { return await handler(await authorize(context),context.request); }
  catch (error) {
    const message=String(error?.message);
    if (error?.status) return errorResponse(error);
    if (/CWS_FILE_QUOTA/.test(message)) return errorResponse(httpError('De bestandsruimte van dit bedrijf is vol.',409,'FILE_QUOTA_REACHED'));
    if (/CWS_4D_LIMIT/.test(message)) return errorResponse(httpError('Maximaal 100 versies per project. Verwijder eerst een oude versie.',409,'MODEL_LIMIT'));
    if (/CWS_4D_INCOMPLETE/.test(message)) return errorResponse(httpError('Nog niet alle delen zijn ontvangen.',409,'MODEL_INCOMPLETE'));
    if (/CWS_PROJECT_AUTHORITY_CHANGED|CWS_4D_|UNIQUE constraint failed/.test(message))
      return errorResponse(httpError('Toegang, planning of modelversie gewijzigd. Probeer opnieuw.',409,'MODEL_CONFLICT'));
    if (/no such table: (?:main\.)?cws_4d_/.test(message))
      return errorResponse(httpError('Centrale modelopslag is nog niet ingericht.',503,'MODEL_SCHEMA_REQUIRED'));
    return errorResponse(httpError('De modelopslag is tijdelijk niet beschikbaar.',503,'MODEL_UNAVAILABLE'));
  }
}
export async function onRequestGet(context) { return route(context,read); }
export async function onRequestPut(context) { return route(context,upload); }
export async function onRequestPost(context) {
  return route(context,(s,request)=>{
    if (s.action==='start') return start(s,request);
    if (s.action==='commit') return commit(s);
    throw INVALID();
  });
}
export async function onRequestDelete(context) { return route(context,remove); }
export function onRequestOptions() { return optionsResponse(METHODS); }
export function onRequest() { return json({ok:false,error:'Method not allowed.'},405,{Allow:METHODS}); }
