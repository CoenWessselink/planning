import {assertSameOrigin, canWriteState, errorResponse, httpError, json, optionsResponse} from './_shared.js';
import {configuredCompanyModules,PLANBOARD_PACKAGE_SQL} from './_module_scope.js';
import {requireCompanyContext} from './_tenancy.js';
import {readActiveState, sha256Hex} from './_state_storage.js';
import {assertJsonComplexity, daySafeId, readJsonBody} from './_validation.js';

import {changeBoardGuest, listBoardGuests, readGuestBoards} from './_planboard_guests.js';

const views = new Set(['timeline','vertical-week','list','calendar']);
const operations = new Set(['create','save','undo','redo','lock','unlock','duplicate','archive','restore']);
const keyFormat = /^[a-zA-Z0-9._:-]{1,120}$/;
const conflict = () => httpError('Het planbord is intussen gewijzigd. Herlaad het bord.',409,'BOARD_VERSION_CONFLICT');
const invalid = () => { throw httpError('Ongeldige planbordindeling.',400,'BOARD_INVALID'); };
const key = value => { if(typeof value !== 'string' || !keyFormat.test(value)) invalid(); return value; };
const plain = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const styleKeys=new Set(['font','fontSize','align','verticalAlign','bold','italic','underline','color','textColor']);
const conditionOperators=new Set(['equals','not-equals','contains','greater-than','less-than','at-least','at-most','is-empty','not-empty','date-before','before-today']);
function validateStyle(style,{strict=false}={}) {
  // Existing documents may carry inert private metadata. The renderer only
  // consumes known fields; selection publication still removes that metadata.
  if(!plain(style)||strict&&Object.keys(style).some(key=>!styleKeys.has(key)))invalid();
  if(style.font!==undefined&&!['Arial','Calibri','Verdana','Georgia','monospace'].includes(style.font))invalid();
  if(style.fontSize!==undefined&&(!Number.isFinite(style.fontSize)||style.fontSize<8||style.fontSize>72))invalid();
  if(style.align!==undefined&&!['left','center','right'].includes(style.align))invalid();
  if(style.verticalAlign!==undefined&&!['top','middle','bottom'].includes(style.verticalAlign))invalid();
  for(const name of ['bold','italic','underline'])if(style[name]!==undefined&&typeof style[name]!=='boolean')invalid();
  for(const name of ['color','textColor'])if(style[name]!==undefined&&(typeof style[name]!=='string'||!/^#[0-9a-f]{6}$/i.test(style[name])))invalid();
}
function validateRules(rules,columns,rows) {
  if(rules===undefined)return;
  indexed(rules,64);
  for(const rule of rules){
    if(Object.keys(rule).some(name=>!['id','columns','rows','operator','value','style'].includes(name))||!conditionOperators.has(rule.operator))invalid();
    for(const [name,ids] of [['columns',columns],['rows',rows]]){
      if(name==='rows'&&rule.rows===undefined)continue;
      if(!Array.isArray(rule[name])||!rule[name].length||rule[name].length>ids.size||new Set(rule[name]).size!==rule[name].length||rule[name].some(id=>!ids.has(id)))invalid();
    }
    if(typeof rule.value!=='string'||rule.value.length>240)invalid();
    if(['greater-than','less-than','at-least','at-most'].includes(rule.operator)&&
      (!/^[+-]?(?:\d+(?:[.,]\d+)?|[.,]\d+)$/.test(rule.value.trim())||!Number.isFinite(Number(rule.value.replace(',','.')))))invalid();
    if(rule.operator==='contains'&&!rule.value.trim())invalid();
    if(rule.operator==='date-before'){
      const time=Date.parse(rule.value+'T00:00:00Z');
      if(!/^\d{4}-\d{2}-\d{2}$/.test(rule.value)||!Number.isFinite(time)||new Date(time).toISOString().slice(0,10)!==rule.value)invalid();
    }
    validateStyle(rule.style,{strict:true});
    if(!Object.keys(rule.style).length)invalid();
  }
}
const present = row => ({boardId:row.board_id,name:row.name,version:row.version,locked:Boolean(row.locked),archived:Boolean(row.archived??(row.document_json&&JSON.parse(row.document_json).boardLifecycle?.archived)),
  updatedAt:row.created_at,updatedBy:row.created_by,operation:row.operation});
const full = row => ({...present(row),document:JSON.parse(row.document_json),
  canUndo:JSON.parse(row.undo_json).length>0,canRedo:JSON.parse(row.redo_json).length>0});

function indexed(items,max) {
  if(!Array.isArray(items) || items.length>max) invalid();
  const ids=new Set();
  for(const item of items) {
    if(!plain(item) || ids.has(key(item.id))) invalid();
    ids.add(item.id);
  }
  return ids;
}
function validateDocument(doc) {
  if(!plain(doc) || !views.has(doc.view)) invalid();
  assertJsonComplexity(doc,{maxDepth:20,maxNodes:60000,maxStringLength:16384,maxArrayLength:8000});
  const columns=indexed(doc.columns,256), rows=indexed(doc.rows,5000), links=new Set();
  for(const column of doc.columns) {
    if(typeof column.name!=='string' || column.name.length>240) invalid();
  }
  for(const row of doc.rows) {
    if(!plain(row.cells) || Object.keys(row.cells).some(id=>!columns.has(id))) invalid();
    for(const value of Object.values(row.cells))if(plain(value)&&value.style!==undefined)validateStyle(value.style);
    // Imported Gantt assignments use the original department and task identifiers.
    // Only the board's own keys are limited to the short ASCII format.
    if(row.assignmentId!=null) {
      if(!daySafeId(row.assignmentId)) invalid();
      links.add(row.assignmentId);
    }
  }
  if(doc.boardLifecycle!==undefined){
    const lifecycle=doc.boardLifecycle;
    if(!plain(lifecycle)||Object.keys(lifecycle).some(name=>!['archived','previousLocked','originBoardId','originVersion'].includes(name))||typeof lifecycle.archived!=='boolean'||lifecycle.previousLocked!==undefined&&typeof lifecycle.previousLocked!=='boolean'||lifecycle.originBoardId!==undefined&&(typeof lifecycle.originBoardId!=='string'||!keyFormat.test(lifecycle.originBoardId))||lifecycle.originVersion!==undefined&&(!Number.isSafeInteger(lifecycle.originVersion)||lifecycle.originVersion<1))invalid();
  }
  validateRules(doc.conditionalFormats,columns,rows);
  if(doc.merges!==undefined){
    if(!Array.isArray(doc.merges)||doc.merges.length>1000) invalid();
    const occupied=new Set();
    for(const merge of doc.merges){
      if(!plain(merge)||!Array.isArray(merge.rows)||!Array.isArray(merge.columns)||
         !merge.rows.length||!merge.columns.length||merge.rows.length*merge.columns.length>10000) invalid();
      for(const row of merge.rows) for(const column of merge.columns){
        const cell=JSON.stringify([row,column]);
        if(!rows.has(row)||!columns.has(column)||occupied.has(cell)||occupied.size>=50000) invalid();
        occupied.add(cell);
      }
    }
  }
  return links;
}

export async function planboardScope(context,write=false,{allowProjectReads=false}={}) {
  const scope=await requireCompanyContext(context,{requireExpectedCompany:write});
  const modules=configuredCompanyModules(scope.company);
  if((scope.user.accessScope==='projects' && !allowProjectReads && !write) || (!modules.includes('*')&&!modules.includes('planbord')&&!modules.includes('capaciteit')))
    throw httpError('Geen toegang tot dit bedrijfsplanbord.',403,'BOARD_ACCESS_REQUIRED');
  if(write&&(scope.user.accessScope==='projects'||!canWriteState(scope.user))) throw httpError('Geen schrijfrechten voor dit planbord.',403,'WRITE_FORBIDDEN');
  return scope;
}
async function revision(db,company,id,version) {
  if(version!==undefined) return db.prepare('SELECT * FROM cws_planboard_versions WHERE company_id=? AND board_id=? AND version=?')
    .bind(company,id,version).first();
  return db.prepare('SELECT * FROM cws_planboard_versions WHERE company_id=? AND board_id=? ORDER BY version DESC LIMIT 1')
    .bind(company,id).first();
}
export async function onRequestGet(context) {
  try {
    const scope=await planboardScope(context,false,{allowProjectReads:true}),{db,tenantId}=scope;
    const query=new URL(context.request.url).searchParams;
    if(scope.user.accessScope==='projects')return await readGuestBoards(scope,query,query.has('id')?key(query.get('id')):null);
    if(query.has('members'))return await listBoardGuests(scope,key(query.get('id')));
    if(!query.has('id')){
      const result=await db.prepare(`SELECT board_id,name,version,locked,json_extract(document_json,'$.boardLifecycle.archived') AS archived,created_at,created_by,operation
        FROM cws_planboard_versions v WHERE company_id=? AND version=(
          SELECT MAX(version) FROM cws_planboard_versions WHERE company_id=v.company_id AND board_id=v.board_id)
        ORDER BY name,board_id`).bind(tenantId).all();
      return json({ok:true,boards:result.results.map(present)});
    }
    const id=key(query.get('id'));
    if(query.get('history')==='1'){
      const before=query.has('before')?Number(query.get('before')):Number.MAX_SAFE_INTEGER;
      if(!Number.isSafeInteger(before)||before<=0) invalid();
      const result=await db.prepare(`SELECT board_id,name,version,locked,json_extract(document_json,'$.boardLifecycle.archived') AS archived,created_at,created_by,operation
        FROM cws_planboard_versions WHERE company_id=? AND board_id=? AND version<? ORDER BY version DESC LIMIT 100`)
        .bind(tenantId,id,before).all();
      return json({ok:true,history:result.results.map(present)});
    }
    const version=query.has('version')?Number(query.get('version')):undefined;
    if(version!==undefined&&(!Number.isSafeInteger(version)||version<1)) invalid();
    const row=await revision(db,tenantId,id,version);
    if(!row) throw httpError('Planbord niet gevonden.',404,'BOARD_NOT_FOUND');
    return json({ok:true,board:full(row)});
  } catch(error) { return errorResponse(error); }
}

export async function onRequestPost(context) {
  try {
    assertSameOrigin(context.request,context.env);
    const scope=await planboardScope(context,true),{db,tenantId,identity}=scope;
    const body=await readJsonBody(context.request,512000);
    if(plain(body)&&['grant-view','revoke-view'].includes(body.action))
      return await changeBoardGuest(scope,key(body.boardId),body.action,body.email);
    if(!plain(body)||!operations.has(body.action)||!Number.isSafeInteger(body.version)||body.version<0) invalid();
    const id=key(body.boardId),requestId=key(body.requestId),actor=identity.email;
    if(await db.prepare('SELECT 1 FROM cws_workboard_sources WHERE company_id=? AND board_id=?').bind(tenantId,id).first())throw httpError('Deze momentopname is alleen-lezen. Maak een nieuwe momentopname vanuit de actuele planning.',423,'WORKBOARD_SNAPSHOT_LOCKED');
    const managing=['duplicate','archive','restore'].includes(body.action);
    if(managing&&(scope.supportSession||scope.user.role!=='admin'))throw httpError('Alleen een bedrijfsbeheerder mag planborden dupliceren of archiveren.',403,'BOARD_ADMIN_REQUIRED');
    const hash=await sha256Hex(JSON.stringify(body));
    const replay=async()=>{
      const row=await db.prepare('SELECT * FROM cws_planboard_versions WHERE company_id=? AND board_id=? AND request_id=?')
        .bind(tenantId,id,requestId).first();
      if(!row)return null;
      if(row.request_hash!==hash || row.created_by!==actor)throw conflict();
      return json({ok:true,replayed:true,board:full(row)});
    };
    const prior=await replay(); if(prior)return prior;
    const head=await revision(db,tenantId,id);
    if((head?.version??0)!==body.version || (!head)!==(['create','duplicate'].includes(body.action))) throw conflict();
    const previousDocument=head?JSON.parse(head.document_json):null,archived=previousDocument?.boardLifecycle?.archived===true;
    if(archived&&body.action!=='restore')throw httpError('Dit planbord is gearchiveerd. Herstel het bord om te wijzigen.',423,'BOARD_ARCHIVED');
    if(head?.locked&&!['unlock','archive','restore'].includes(body.action))throw httpError('Dit planbord is vastgezet.',423,'BOARD_LOCKED');
    if(body.action==='restore'&&!archived)throw conflict();
    let sourceBoardId=null,sourceVersion=null;
    let document, name, locked=Boolean(head?.locked);
    let undo=JSON.parse(head?.undo_json||'[]'), redo=JSON.parse(head?.redo_json||'[]');
    if(body.action==='create'||body.action==='save'||body.action==='duplicate'){
      document=body.document; name=body.name;
      if(body.action==='duplicate'){
        sourceBoardId=key(body.sourceBoardId);sourceVersion=body.sourceVersion;
        if(sourceBoardId===id||!Number.isSafeInteger(sourceVersion)||sourceVersion<1)invalid();
        const source=await revision(db,tenantId,sourceBoardId);
        if(!source||source.version!==sourceVersion)throw conflict();
        const original=JSON.parse(source.document_json);
        document={view:original.view,columns:structuredClone(original.columns),rows:[],merges:[],boardLifecycle:{archived:false,originBoardId:sourceBoardId,originVersion:sourceVersion}};
        for(const field of ['frozenColumn','groupColumns','columnWidths'])if(original[field]!==undefined)document[field]=structuredClone(original[field]);
        if(original.conditionalFormats)document.conditionalFormats=structuredClone(original.conditionalFormats.filter(rule=>!rule.rows));
      }else if(JSON.stringify(document?.boardLifecycle)!==JSON.stringify(previousDocument?.boardLifecycle))invalid();
      if(typeof name!=='string'||!name.trim()||name.trim().length>180)invalid();
      name=name.trim();
      if(head)undo.push(head.version);
      redo=[];
    }else{
      let source=head;
      if(body.action==='archive'||body.action==='restore'){
        document=structuredClone(previousDocument);name=head.name;
        document.boardLifecycle={...document.boardLifecycle,archived:body.action==='archive'};
        if(body.action==='archive'){document.boardLifecycle.previousLocked=locked;locked=true;}
        else{locked=document.boardLifecycle.previousLocked===true;delete document.boardLifecycle.previousLocked;}
      }else if(body.action==='undo'||body.action==='redo'){
        const [from,to]=body.action==='undo'?[undo,redo]:[redo,undo];
        if(!from.length)throw conflict();
        source=await revision(db,tenantId,id,from.pop());
        to.push(head.version);
      }else{
        if((body.action==='lock')===locked)throw conflict();
        locked=body.action==='lock';
      }
      if(!document){document=JSON.parse(source.document_json);name=source.name;}
    }
    const links=validateDocument(document);
    let stateVersion=null;
    if(links.size && !['lock','unlock','archive','restore'].includes(body.action)){
      const active=await readActiveState(db,{recover:false});
      const valid=new Set((active.state?.planningAssignments||[]).filter(a=>!a.deleted&&!a.deletedAt).map(a=>a.id));
      if([...links].some(id=>!valid.has(id)))throw httpError('Een gekoppelde inzet bestaat niet meer.',409,'ASSIGNMENT_CHANGED');
      if(['create','save'].includes(body.action)){
        const dates=new Map(active.state.planningAssignments.map(a=>[a.id,a.date]));
        for(const row of document.rows) if(row.assignmentId) row.assignmentDate=dates.get(row.assignmentId)||null;
      }
      stateVersion=active.version;
    }
    const timestamp=new Date().toISOString();
    const result=await db.prepare(`INSERT INTO cws_planboard_versions
      (company_id,board_id,version,request_id,request_hash,operation,name,locked,document_json,undo_json,redo_json,created_at,created_by)
      SELECT ?,?,?,?,?,?,?,?,?,?,?,?,?
      WHERE ?=(SELECT COALESCE(MAX(version),0) FROM cws_planboard_versions WHERE company_id=? AND board_id=?)
        AND (? IS NULL OR EXISTS (SELECT 1 FROM app_state WHERE tenant_id=? AND state_key='main' AND version=?))
        AND EXISTS(SELECT 1 FROM cws_memberships m JOIN cws_companies c ON c.id=m.company_id
          WHERE m.company_id=? AND lower(m.email)=lower(?) AND m.active=1 AND m.access_scope='company'
            AND m.role IN ('planner','admin') AND (?=0 OR m.role='admin') AND c.status='active'
            AND (c.billing_access_until IS NULL OR julianday(c.billing_access_until)>julianday('now'))
            AND (c.trial_enabled=0 OR c.billing_access_until IS NOT NULL OR
              (julianday(c.trial_starts_at)<=julianday('now') AND julianday(c.trial_ends_at)>julianday('now')))
            AND ${PLANBOARD_PACKAGE_SQL})
      AND (? IS NULL OR ?=(SELECT COALESCE(MAX(version),0) FROM cws_planboard_versions WHERE company_id=? AND board_id=?))
      ON CONFLICT DO NOTHING`).bind(tenantId,id,body.version+1,requestId,hash,body.action,name,locked?1:0,
        JSON.stringify(document),JSON.stringify(undo.slice(-100)),JSON.stringify(redo.slice(-100)),timestamp,actor,
        body.version,tenantId,id,stateVersion,tenantId,stateVersion,tenantId,actor,managing?1:0,sourceVersion,sourceVersion,tenantId,sourceBoardId).run();
    if(!result.meta.changes){const concurrent=await replay();if(concurrent)return concurrent;throw conflict();}
    return json({ok:true,board:full(await revision(db,tenantId,id,body.version+1))});
  } catch(error) { return errorResponse(error); }
}
export function onRequestOptions(context){return optionsResponse('GET,POST,OPTIONS',context.request);}
export function onRequest(){return json({ok:false},405,{Allow:'GET,POST,OPTIONS'});}
