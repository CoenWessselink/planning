#!/usr/bin/env node
/** Restore a full D1 SQL export into new local files and test the actual recovery API.
 * Never contacts a remote service. Production/export paths are read-only inputs.
 */
import fs from 'node:fs/promises';
import { createReadStream, constants } from 'node:fs';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { DatabaseSync } from 'node:sqlite';

const args = {};
for (let i=2;i<process.argv.length;i++) { const key=process.argv[i]; if(!['--sql','--manifest','--source','--out','--company','--migrate'].includes(key)||args[key.slice(2)]) throw Error('Invalid argument'); args[key.slice(2)]=key==='--migrate'?true:process.argv[++i]; }
if (!args.sql || !args.source || !args.out) throw Error('Usage: --sql FILE --source SOURCE --out NEW_FOLDER [--manifest FILE] [--company ID] [--migrate]');
const source=path.resolve(args.source), sql=path.resolve(args.sql), out=path.resolve(args.out);
await fs.mkdir(out); // Exclusive: never overwrite a previous restore or evidence.
const quote=value=>'"'+String(value).replaceAll('"','""')+'"';
const hash=value=>createHash('sha256').update(value).digest('hex');
async function fileHash(file) { const result=createHash('sha256'); for await(const part of createReadStream(file))result.update(part); return result.digest('hex'); }
const dataValue=value=>ArrayBuffer.isView(value)?Array.from(new Uint8Array(value.buffer,value.byteOffset,value.byteLength)):typeof value==='bigint'?String(value):value;
function schemas(db){return db.prepare("SELECT type,name,tbl_name,sql FROM sqlite_master WHERE name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%' AND sql IS NOT NULL ORDER BY type,name").all();}
function snapshot(db,{excludeTenant}={}){const schema=schemas(db), tables={}; for(const table of schema.filter(x=>x.type==='table')){const columns=db.prepare('PRAGMA table_info('+quote(table.name)+')').all().map(c=>c.name); const tenantColumn=columns.includes('tenant_id')?'tenant_id':columns.includes('company_id')?'company_id':null;if(excludeTenant&&!tenantColumn)continue;const where=excludeTenant?' WHERE '+quote(tenantColumn)+'<>?':'';const digest=createHash('sha256').update(JSON.stringify(columns));let rows=0; for(const row of db.prepare('SELECT '+columns.map(quote).join(',')+' FROM '+quote(table.name)+where+' ORDER BY '+columns.map(quote).join(',')).iterate(...(excludeTenant?[excludeTenant]:[]))){digest.update('\n'+JSON.stringify(columns.map(c=>dataValue(row[c]))));rows++;} tables[table.name]={columns,rows,sha256:digest.digest('hex')};}const sequence=db.prepare("SELECT name FROM sqlite_master WHERE name='sqlite_sequence'").get()?db.prepare('SELECT name,seq FROM sqlite_sequence ORDER BY name').all():[];return{schemaSha256:hash(JSON.stringify(schema.map(s=>[s.type,s.name,s.tbl_name,s.sql]))),tables,sequence};}
const report={schemaVersion:1,startedAt:new Date().toISOString(),status:'RUNNING',source,tests:[],productionWrites:0,externalRequests:0,backup:{sql,sha256:await fileHash(sql),bytes:(await fs.stat(sql)).size},limitations:[]};
try{report.sourceProvenance=JSON.parse(await fs.readFile(path.join(source,'source-provenance.json'),'utf8'));}catch{}
let db;
function check(name,condition,details={}){report.tests.push({name,passed:Boolean(condition),...details});if(!condition)throw Error(name);}
try {
 const target=path.join(out,'restored.sqlite');
 db=new DatabaseSync(target); const raw=await fs.readFile(sql,'utf8');
 db.exec('PRAGMA foreign_keys=OFF; PRAGMA journal_mode=MEMORY; PRAGMA synchronous=OFF;');
 const hasTransaction=/^\s*BEGIN(?:\s+(?:TRANSACTION|DEFERRED|IMMEDIATE|EXCLUSIVE))?\s*;/im.test(raw);
 if(!hasTransaction)db.exec('BEGIN IMMEDIATE');
 try { db.exec(raw); if(!hasTransaction)db.exec('COMMIT'); } catch(error) { try{db.exec('ROLLBACK');}catch{}throw error; }
 db.exec('PRAGMA foreign_keys=ON; PRAGMA synchronous=FULL;');
 const integrity=db.prepare('PRAGMA integrity_check').all(), foreignKeys=db.prepare('PRAGMA foreign_key_check').all();
 check('full_sql_import_integrity',integrity.length===1&&integrity[0].integrity_check==='ok');check('foreign_key_integrity',foreignKeys.length===0,{violations:foreignKeys.length});
 const full=snapshot(db); report.restored=full;report.restored.database=target;
 if(args.manifest){const manifest=JSON.parse(await fs.readFile(args.manifest,'utf8'));const names=new Set([...Object.keys(manifest.tables),...Object.keys(full.tables)]);const differences=[...names].filter(name=>JSON.stringify(manifest.tables[name])!==JSON.stringify(full.tables[name]));report.sourceCaptureTime=manifest.capturedAt;check('every_table_matches_live_snapshot',differences.length===0,{tables:names.size,differences});check('schema_matches_live_snapshot',manifest.schemaSha256===full.schemaSha256);check('autoincrement_sequence_matches_live_snapshot',Array.isArray(manifest.sequence)&&JSON.stringify(manifest.sequence)===JSON.stringify(full.sequence));}
 let verifiedBaseline=full;
 if(args.migrate){
  const journal=db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='d1_migrations'").get();check('migration_journal_present',Boolean(journal));
  const applied=new Set(db.prepare('SELECT name FROM d1_migrations').all().map(row=>row.name));const files=(await fs.readdir(path.join(source,'migrations'))).filter(name=>/^\d+.*\.sql$/i.test(name)).sort((a,b)=>a.localeCompare(b,'en'));report.migrations=[];
  for(const name of files)if(!applied.has(name)){db.exec('BEGIN IMMEDIATE');try{db.exec(await fs.readFile(path.join(source,'migrations',name),'utf8'));db.prepare('INSERT INTO d1_migrations(name) VALUES(?)').run(name);db.exec('COMMIT');report.migrations.push(name);}catch(e){try{db.exec('ROLLBACK');}catch{}throw e;}}
  const changed=[];for(const [name,table]of Object.entries(full.tables)){if(name==='d1_migrations')continue;const columns=table.columns,h=createHash('sha256').update(JSON.stringify(columns));let rows=0;for(const row of db.prepare('SELECT '+columns.map(quote).join(',')+' FROM '+quote(name)+' ORDER BY '+columns.map(quote).join(',')).iterate()){h.update('\n'+JSON.stringify(columns.map(c=>dataValue(row[c]))));rows++;}if(rows!==table.rows||h.digest('hex')!==table.sha256)changed.push(name);}
  check('additive_migrations_preserve_all_existing_columns_and_rows',changed.length===0,{changed,migrations:report.migrations});check('post_migration_foreign_keys',db.prepare('PRAGMA foreign_key_check').all().length===0);verifiedBaseline=snapshot(db);report.migratedSchema=verifiedBaseline;
 }
 const {D1Sqlite}=await import(pathToFileURL(path.join(source,'tests/release/helpers/d1-sqlite.mjs')));
 const {scopedDatabase}=await import(pathToFileURL(path.join(source,'functions/api/_tenancy.js')));
 const {readActiveState,readCommittedState}=await import(pathToFileURL(path.join(source,'functions/api/_state_storage.js')));
 const {makeContext,makeRequest}=await import(pathToFileURL(path.join(source,'tests/release/helpers/context.mjs')));
 const recovery=await import(pathToFileURL(path.join(source,'functions/api/recovery.js')));
 const activeRows=db.prepare('SELECT tenant_id,state_key,version FROM app_state ORDER BY tenant_id,state_key').all();db.close();db=null;
 const restored=new D1Sqlite({filename:target});report.activeStates=[];let commits=0,revisions=0,fileBytes=0,fileCount=0;
 try {
  for(const row of activeRows){const scope=scopedDatabase(restored,row.tenant_id),active=await readActiveState(scope,{recover:false});check('active_state_checksum_'+row.tenant_id,active.exists&&!active.recovered&&active.version===row.version);const s=active.state,models=Object.values(s.ganttV2?.byProject||{});report.activeStates.push({tenant:row.tenant_id,version:active.version,sha256:active.checksum,bytes:active.bytes,projects:Object.keys(s.projects?.byId||{}).length,ganttModels:models.length,ganttRows:models.reduce((n,m)=>n+(m.rows||[]).length,0),departments:s.settings?.tables?.departments?.length||0});await fs.writeFile(path.join(out,'state-'+row.tenant_id.replace(/[^\w-]/g,'_')+'.json'),active.raw);
   for(const c of (await restored.prepare('SELECT version FROM app_state_commits WHERE tenant_id=? AND state_key=?').bind(row.tenant_id,row.state_key).all()).results){await readCommittedState(scope,c.version);commits++;}
  }
  for(const row of (await restored.prepare('SELECT snapshot_json FROM app_revisions').all()).results){const value=JSON.parse(row.snapshot_json);check('saved_revision_json_'+revisions,value&&typeof value==='object');revisions++;}
  const fileRows=(await restored.prepare('SELECT * FROM cws_files ORDER BY company_id,id').all()).results;const providers={};
  for(const file of fileRows){providers[file.storage_provider]=(providers[file.storage_provider]||0)+1;if(file.storage_provider!=='d1'){report.limitations.push('External file payload requires independent backup: '+file.storage_provider);continue;}const chunks=(await restored.prepare('SELECT chunk_index,chunk_base64 FROM cws_file_chunks WHERE company_id=? AND file_id=? ORDER BY chunk_index').bind(file.company_id,file.id).all()).results;check('file_chunk_order_'+fileCount,chunks.every((c,i)=>Number(c.chunk_index)===i));const bytes=Buffer.concat(chunks.map(c=>Buffer.from(c.chunk_base64,'base64')));check('file_payload_checksum_'+fileCount,bytes.length===Number(file.size_bytes)&&hash(bytes)===file.sha256);fileBytes+=bytes.length;fileCount++;}
  report.content={committedVersionsVerified:commits,revisionsVerified:revisions,fileProviders:providers,filesVerified:fileCount,fileBytesVerified:fileBytes};
 } finally {restored.close();}
 check('read_verification_did_not_change_tables',JSON.stringify(snapshotRead(target).tables)===JSON.stringify(verifiedBaseline.tables));
 const drillFile=path.join(out,'recovery-drill.sqlite');await fs.copyFile(target,drillFile,constants.COPYFILE_EXCL);const drill=new D1Sqlite({filename:drillFile});
 try {
  const eligible=drill.sqlite.prepare("SELECT s.tenant_id FROM app_state s WHERE s.state_key='main' AND EXISTS(SELECT 1 FROM cws_memberships m WHERE m.company_id=s.tenant_id AND m.role='admin' AND m.active=1) AND EXISTS(SELECT 1 FROM app_state_commits c WHERE c.tenant_id=s.tenant_id AND c.state_key=s.state_key AND c.version<s.version) ORDER BY CASE s.tenant_id WHEN 'internal' THEN 0 ELSE 1 END,s.tenant_id").all();const tenant=args.company||eligible[0]?.tenant_id;check('representative_tenant_has_existing_admin_and_history',eligible.some(row=>row.tenant_id===tenant));report.recoveryDrillTenant=tenant;const scope=scopedDatabase(drill,tenant),current=await readActiveState(scope,{recover:false}),member=await drill.prepare("SELECT email FROM cws_memberships WHERE company_id=? AND role='admin' AND active=1 ORDER BY email LIMIT 1").bind(tenant).first();
  check('existing_admin_for_restore',Boolean(member));const versions=(await drill.prepare('SELECT version FROM app_state_commits WHERE tenant_id=? AND version<? ORDER BY version DESC').bind(tenant,current.version).all()).results;check('previous_committed_version_available',versions.length>0);const chosen=versions[0].version;
  const ctx=(pathname,body,email=member.email)=>makeContext(drill,makeRequest('http://127.0.0.1'+pathname,{email,method:body?'POST':'GET',body,headers:{Cookie:'cws_company='+tenant,'X-CWS-Company':tenant}}));
  const previewResponse=await recovery.onRequestGet(ctx('/api/recovery?version='+chosen));check('actual_recovery_preview_api',previewResponse.status===200);const preview=await previewResponse.json();
  const request={action:'restore',version:chosen,baseVersion:current.version,confirm:preview.confirmation,reviewed:true};
  const denied=await recovery.onRequestPost(ctx('/api/recovery',request));check('restore_without_export_blocked',denied.status===409&&(await denied.json()).code==='RECOVERY_EXPORT_REQUIRED');
  const exportResponse=await recovery.onRequestPost(ctx('/api/recovery',{action:'export'}));check('actual_pre_restore_export_api',exportResponse.status===200);const exported=await exportResponse.json();await fs.writeFile(path.join(out,'pre-restore-export.json'),JSON.stringify(exported.export));
  check('pre_restore_export_checksum',hash(JSON.stringify(exported.export.state))===exported.export.checksum);
  const badConfirm=await recovery.onRequestPost(ctx('/api/recovery',{...request,exportId:exported.exportId,confirm:'HERSTEL'}));check('incomplete_confirmation_blocked',badConfirm.status===400);
  report.recoveryDrillTenant=tenant;const otherTenantsBefore=snapshot(drill.sqlite,{excludeTenant:tenant});
  const before=snapshot(drill.sqlite),restoreResponse=await recovery.onRequestPost(ctx('/api/recovery',{...request,exportId:exported.exportId}));check('actual_recovery_api_committed',restoreResponse.status===200);const response=await restoreResponse.json(),after=await readActiveState(scope,{recover:false}),previous=await readCommittedState(scope,chosen);
  const semantic=value=>{const s=structuredClone(value);delete s.auditLog;return s;};check('restored_state_matches_selected_version',JSON.stringify(semantic(after.state))===JSON.stringify(semantic(previous.state)),{from:current.version,selected:chosen,after:after.version});check('restoration_version_increases',after.version===current.version+1&&response.version===after.version);
  const otherTenantsAfter=snapshot(drill.sqlite,{excludeTenant:tenant});check('restore_preserves_other_tenants_all_scoped_tables',JSON.stringify(otherTenantsBefore.tables)===JSON.stringify(otherTenantsAfter.tables),{tables:Object.keys(otherTenantsBefore.tables).length,rows:Object.values(otherTenantsBefore.tables).reduce((n,t)=>n+t.rows,0)});
  const afterSnapshot=snapshot(drill.sqlite),excluded=new Set(['app_state','app_state_chunks','app_state_commits','app_state_journal','audit_log','cws_recovery_exports']);const changed=Object.keys(before.tables).filter(t=>!excluded.has(t)&&before.tables[t].sha256!==afterSnapshot.tables[t].sha256);check('restore_preserves_users_files_billing_and_other_tables',changed.length===0,{changed});
  const replay=await recovery.onRequestPost(ctx('/api/recovery',{...request,exportId:exported.exportId}));check('receipt_replay_stale_write_blocked',replay.status===409);
 } finally {drill.close();}
 const corruptFile=path.join(out,'corruption-drill.sqlite');await fs.copyFile(target,corruptFile,constants.COPYFILE_EXCL);const corrupt=new D1Sqlite({filename:corruptFile});
 try {const candidate=corrupt.sqlite.prepare("SELECT s.tenant_id FROM app_state s WHERE EXISTS(SELECT 1 FROM app_state_chunks ch WHERE ch.tenant_id=s.tenant_id AND ch.state_key=s.state_key AND ch.version=s.version) AND EXISTS(SELECT 1 FROM app_state_commits c WHERE c.tenant_id=s.tenant_id AND c.version<s.version) ORDER BY CASE s.tenant_id WHEN 'internal' THEN 0 ELSE 1 END,s.tenant_id LIMIT 1").get();check('representative_chunked_state_with_history_available',Boolean(candidate));const tenant=candidate.tenant_id;report.corruptionDrillTenant=tenant;const scope=scopedDatabase(corrupt,tenant),active=await readActiveState(scope,{recover:false});const changed=corrupt.sqlite.prepare("UPDATE app_state_chunks SET chunk_text='!'||substr(chunk_text,2) WHERE tenant_id=? AND state_key='main' AND version=? AND chunk_index=0").run(tenant,active.version);check('actual_backup_chunk_available',Number(changed.changes)===1);let rejected=false;try{await readActiveState(scope,{recover:false});}catch{rejected=true;}check('corrupted_current_data_rejected',rejected);const snap=snapshot(corrupt.sqlite),fallback=await readActiveState(scope);check('valid_previous_version_read_fallback',fallback.recovered&&fallback.version<active.version,{active:active.version,fallback:fallback.version});check('fallback_does_not_modify_database',JSON.stringify(snapshot(corrupt.sqlite).tables)===JSON.stringify(snap.tables));}finally{corrupt.close();}
 check('sql_backup_unchanged',await fileHash(sql)===report.backup.sha256);report.status=report.limitations.length?'PARTIAL_EXTERNAL_STORAGE':'PASSED_SQL_RESTORE_AND_LOCAL_RECOVERY';
} catch(error){report.status='FAILED';report.failure=error.message?.slice(0,200)||'Unknown failure';process.exitCode=1;}finally{if(db)db.close();report.finishedAt=new Date().toISOString();await fs.writeFile(path.join(out,'verification.json'),JSON.stringify(report,null,2));console.log(JSON.stringify({status:report.status,tests:report.tests.length,failed:report.tests.filter(t=>!t.passed).map(t=>t.name),content:report.content,activeStates:report.activeStates,failure:report.failure,report:path.join(out,'verification.json')}));}
function snapshotRead(file){const db=new DatabaseSync(file,{readOnly:true});try{return snapshot(db);}finally{db.close();}}
