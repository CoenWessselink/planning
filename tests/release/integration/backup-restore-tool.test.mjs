import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createMigratedDb, D1Sqlite } from '../helpers/d1-sqlite.mjs';
import { DEFAULT_STATE_JSON, verifyRequiredSchema } from '../../../functions/api/_shared.js';
import { provisionCompany } from '../../../functions/api/_tenancy.js';
import { writeStateCAS } from '../../../functions/api/_state_storage.js';
import { makeContext } from '../helpers/context.mjs';
import * as files from '../../../functions/api/files.js';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../../..');
const hash=value=>createHash('sha256').update(value).digest('hex');
const quote=value=>'"'+String(value).replaceAll('"','""')+'"';
const literal=value=>value===null?'NULL':typeof value==='number'?String(value):"'"+String(value).replaceAll("'","''")+"'";

async function backupFixture(t,{legacyProvider=false}={}){
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'cws-backup-drill-'));t.after(()=>fs.rm(dir,{recursive:true,force:true}));
 const db=createMigratedDb();
 try{
  const email='backup-admin@example.test';
  await db.prepare("INSERT INTO app_users(email,display_name,role,active) VALUES(?,?,'admin',1)").bind(email,'Backup Admin').run();
  const state=JSON.parse(DEFAULT_STATE_JSON);state.settings.largeNote='Snapshot-é-'.repeat(80000);
  await writeStateCAS(db,{state,baseVersion:1,email});state.meta.backupDrill='changed';await writeStateCAS(db,{state,baseVersion:2,email});
  await provisionCompany(db,{id:'zz_other_company',name:'Other Company',ownerEmail:'other-admin@example.test',status:'active'});
  const bytes='Bijlage € Å – '.repeat(12000);
  const uploaded=await files.onRequestPost(makeContext(db,new Request('http://127.0.0.1/api/files?name=backup-proof.txt',{method:'POST',headers:{Origin:'http://127.0.0.1','X-CWS-Local-User-Email':email,Cookie:'cws_company=internal','X-CWS-Company':'internal'},body:bytes})));
  assert.equal(uploaded.status,201);const file=(await uploaded.json()).file;
  assert.ok((await db.prepare('SELECT count(*) n FROM cws_file_chunks').first()).n>1,'Fixture must cover multi-chunk file data');
  if(legacyProvider){
   db.sqlite.exec('DROP TABLE cws_provider_observations; CREATE TABLE d1_migrations(id INTEGER PRIMARY KEY AUTOINCREMENT,name TEXT NOT NULL UNIQUE,applied_at TEXT DEFAULT CURRENT_TIMESTAMP);');
   for(const name of (await fs.readdir(path.join(root,'migrations'))).filter(n=>/^\d+.*\.sql$/i.test(n)&&n!=='0046_provider_observations.sql'))db.sqlite.prepare('INSERT INTO d1_migrations(name) VALUES(?)').run(name);
  }
  return {...await exportFixture(db,dir),fileBytes:Buffer.byteLength(bytes),fileId:file.id};
 }finally{db.close();}
}
async function exportFixture(db,dir){
  const schema=db.sqlite.prepare("SELECT type,name,tbl_name,sql FROM sqlite_master WHERE name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%' AND sql IS NOT NULL ORDER BY type,name").all();
  const manifest={sequence:db.sqlite.prepare('SELECT name,seq FROM sqlite_sequence ORDER BY name').all(),schemaVersion:1,capturedAt:new Date().toISOString(),schemaSha256:hash(JSON.stringify(schema.map(s=>[s.type,s.name,s.tbl_name,s.sql]))),tables:{}};
  const statements=['PRAGMA foreign_keys=OFF;',...schema.filter(s=>s.type==='table').map(s=>s.sql+';')];
  for(const s of schema.filter(s=>s.type==='table')){
   const columns=db.sqlite.prepare('PRAGMA table_info('+quote(s.name)+')').all().map(c=>c.name),rows=db.sqlite.prepare('SELECT '+columns.map(quote).join(',')+' FROM '+quote(s.name)+' ORDER BY '+columns.map(quote).join(',')).all();
   const digest=createHash('sha256').update(JSON.stringify(columns));for(const row of rows){const values=columns.map(c=>row[c]);digest.update('\n'+JSON.stringify(values));statements.push('INSERT INTO '+quote(s.name)+'('+columns.map(quote).join(',')+') VALUES('+values.map(literal).join(',')+');');}
   manifest.tables[s.name]={columns,rows:rows.length,sha256:digest.digest('hex')};
  }
  statements.push(...schema.filter(s=>s.type!=='table').map(s=>s.sql+';'));
  const sql=path.join(dir,'source.sql'),manifestPath=path.join(dir,'manifest.json');await fs.writeFile(sql,statements.join('\n'));await fs.writeFile(manifestPath,JSON.stringify(manifest));
  return{dir,sql,manifestPath,manifest,sha256:hash(await fs.readFile(sql))};
}
function run(f,out,manifest=f.manifestPath){return spawnSync(process.execPath,['scripts/verify-backup-restore.mjs','--sql',f.sql,'--source',root,'--out',out,'--manifest',manifest],{cwd:root,encoding:'utf8',timeout:30000,maxBuffer:2e6});}

test('SQL backup drill restores exact full tables, multichunk attachments and actual recovery flow without changing the source',async t=>{
 const f=await backupFixture(t),out=path.join(f.dir,'verified'),result=run(f,out);
 assert.equal(result.status,0,result.stdout+result.stderr);const report=JSON.parse(await fs.readFile(path.join(out,'verification.json'),'utf8'));
 assert.equal(report.status,'PASSED_SQL_RESTORE_AND_LOCAL_RECOVERY');assert.equal(report.tests.some(x=>!x.passed),false);assert.equal(report.productionWrites,0);assert.equal(report.externalRequests,0);
 assert.equal(report.content.filesVerified,1);assert.equal(report.content.fileBytesVerified,f.fileBytes);assert.equal(report.content.committedVersionsVerified,3);
 assert.equal(hash(await fs.readFile(f.sql)),f.sha256);
 assert.ok(report.tests.some(x=>x.name==='restore_preserves_users_files_billing_and_other_tables'&&x.passed));
 assert.ok(report.tests.some(x=>x.name==='fallback_does_not_modify_database'&&x.passed));
 assert.ok(report.tests.some(x=>x.name==='restore_preserves_other_tenants_all_scoped_tables'&&x.passed&&x.rows>0));
 assert.equal(report.recoveryDrillTenant,'internal');assert.equal(report.activeStates.length,2);
 const retry=run(f,out);assert.notEqual(retry.status,0);assert.match(retry.stderr,/EEXIST/);assert.equal(hash(await fs.readFile(f.sql)),f.sha256);
});
test('live snapshot mismatch blocks further recovery drills and reports the exact affected table',async t=>{
 const f=await backupFixture(t);f.manifest.tables.cws_files.sha256='f'.repeat(64);await fs.writeFile(f.manifestPath,JSON.stringify(f.manifest));
 const out=path.join(f.dir,'mismatch'),result=run(f,out);assert.equal(result.status,1);
 const report=JSON.parse(await fs.readFile(path.join(out,'verification.json'),'utf8'));assert.equal(report.status,'FAILED');assert.deepEqual(report.tests.find(x=>!x.passed).differences,['cws_files']);
 assert.equal(report.tests.some(x=>x.name==='actual_recovery_api_committed'),false);assert.equal(hash(await fs.readFile(f.sql)),f.sha256);
});

test('legacy backup migrates only missing source migrations while preserving every original column and row',async t=>{
 const f=await backupFixture(t,{legacyProvider:true}),out=path.join(f.dir,'migrated');const result=spawnSync(process.execPath,['scripts/verify-backup-restore.mjs','--sql',f.sql,'--source',root,'--out',out,'--manifest',f.manifestPath,'--company','internal','--migrate'],{cwd:root,encoding:'utf8',timeout:30000,maxBuffer:2e6});assert.equal(result.status,0,result.stdout+result.stderr);const report=JSON.parse(await fs.readFile(path.join(out,'verification.json'),'utf8'));assert.deepEqual(report.migrations,['0046_provider_observations.sql']);assert.ok(report.tests.some(x=>x.name==='additive_migrations_preserve_all_existing_columns_and_rows'&&x.passed));assert.ok(report.migratedSchema.tables.cws_provider_observations);assert.equal(report.recoveryDrillTenant,'internal');assert.equal(report.productionWrites,0);assert.equal(hash(await fs.readFile(f.sql)),f.sha256);
});

// The last production tree includes both 0028 migrations and 9103/9104.
// Build the actual pre-R04 schema by filename, never by max(migration number).
async function preR04(t) {
  const db = new D1Sqlite();
  t.after(() => db.close());
  const migrations = path.join(root, 'migrations');
  db.sqlite.exec('CREATE TABLE d1_migrations(id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT UNIQUE NOT NULL, applied_at TEXT DEFAULT CURRENT_TIMESTAMP)');
  for (const name of (await fs.readdir(migrations)).sort()) {
    if (!/^(?:00(?:0[1-9]|[12]\d|3[0-8])|910[34])_.*\.sql$/.test(name)) continue;
    db.sqlite.exec(await fs.readFile(path.join(migrations, name), 'utf8'));
    db.sqlite.prepare('INSERT INTO d1_migrations(name) VALUES(?)').run(name);
  }
  assert.equal(db.sqlite.prepare('SELECT count(*) n FROM d1_migrations').get().n, 41);
  const admin = 'owner@example.test';
  db.sqlite.exec(`
    INSERT INTO app_users(email,display_name,role) VALUES('owner@example.test','Admin','admin');
    INSERT INTO cws_memberships(company_id,email,role,active,access_scope,department_ids_json) VALUES
      ('internal','owner@example.test','admin',1,'company','[]'),
      ('internal','project@example.test','viewer',1,'projects','[]'),
      ('internal','dept@example.test','afdelingsplanner',1,'company','["D1"]'),
      ('internal','disabled@example.test','planner',0,'company','[]');
    INSERT INTO cws_project_members(company_id,project_id,email,role,created_by,updated_by,revision_updates)
      VALUES('internal','P1','project@example.test','viewer','owner@example.test','owner@example.test',1);
    INSERT INTO cws_support_consents(id,company_id,granted_by,reason,expires_at,revoked_at)
      VALUES('consent','internal','Owner@example.test','Support','2026-01-02','2026-01-01');
    INSERT INTO cws_support_sessions(id,company_id,consent_id,actor_email,reason,expires_at,ended_at)
      VALUES('session','internal','consent','help@example.test','Support','2026-01-02','2026-01-01');
    INSERT INTO cws_planboard_versions(company_id,board_id,version,request_id,request_hash,operation,name,locked,document_json,undo_json,redo_json,created_at,created_by)
      VALUES('internal','B1',1,'request','hash','create','Production',0,'{"rows":[],"columns":[]}','[]','[]','2026-01-01','owner@example.test');
    INSERT INTO cws_planboard_revisions(company_id,board_id,sequence,board_version,request_id,request_hash,presentation_json,original_recipients_json,created_by,created_at)
      VALUES('internal','B1',1,1,'rev','hash','{}','["project@example.test"]','owner@example.test','2026-01-01');
    INSERT INTO cws_planboard_deliveries(id,company_id,board_id,sequence,actor,recipient,created_at,expires_at,revoked_at)
      VALUES('link','internal','B1',1,'owner@example.test','project@example.test','2026-01-01','2026-01-02','2026-01-01');
    INSERT INTO app_revisions(tenant_id,project_id,revision_id,sequence_no,snapshot_json,created_by)
      VALUES('internal','P1','R1',1,'{"tasks":[]}', 'owner@example.test');
    INSERT INTO cws_personal_work_records(company_id,employee_email,assignment_id,project_id,request_id,kind,minutes,seconds,note,work_fingerprint)
      VALUES('internal','dept@example.test','A1','P1','time-1','hours',60,3600,'Montage','work');
    UPDATE cws_billing_plans SET amount_cents=CASE interval WHEN 'month' THEN 5900 ELSE 59900 END;
  `);
  await provisionCompany(db, {id:'other', name:'Second tenant', ownerEmail:'owner@example.test', status:'active'});
  const state = JSON.parse(DEFAULT_STATE_JSON);
  state.settings.largeNote = 'Grote planning é '.repeat(70000);
  state.projects = {order:['P1'], byId:{P1:{id:'P1', name:'Montage', needHours:8, status:'Ingepland'}}, deptHours:[]};
  for (const baseVersion of [1,2]) {
    state.projects.byId.P1.needHours = baseVersion * 8;
    assert.equal((await writeStateCAS(db,{state, baseVersion, email:admin})).ok, true);
  }
  const bytes = Buffer.from('Montage ✓');
  db.sqlite.prepare(`INSERT INTO cws_files(id,company_id,object_key,name,content_type,size_bytes,sha256,project_id,created_by)
    VALUES('f1','internal','f1','a.txt','text/plain',?,?,'P1',?)`).run(bytes.length,hash(bytes),admin);
  db.sqlite.prepare("INSERT INTO cws_file_chunks VALUES('internal','f1',0,?)").run(bytes.toString('base64'));
  return db;
}


test('upgrade an intact pre-R04 export through 0040–0047 without changing authorizations, history or company data', async t => {
  const db = await preR04(t);
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'cws-pre-r04-'));
  // Windows cannot unlink a database which still has an open handle.
  let target;
  t.after(async () => {
    try { target?.close(); }
    finally { await fs.rm(dir, {recursive:true, force:true, maxRetries:3}); }
  });
  const f = await exportFixture(db, dir);
  const out = path.join(dir,'restored');
  const result = spawnSync(process.execPath, ['scripts/verify-backup-restore.mjs', '--sql', f.sql, '--source', root,
    '--out', out, '--manifest', f.manifestPath, '--company', 'internal', '--migrate'],
    {cwd:root, encoding:'utf8', timeout:30000, maxBuffer:2e6});
  assert.equal(result.status, 0, result.stdout + result.stderr);
  const report = JSON.parse(await fs.readFile(path.join(out,'verification.json'), 'utf8'));
  assert.equal(report.status, 'PASSED_SQL_RESTORE_AND_LOCAL_RECOVERY');
  assert.equal(report.externalRequests, 0);
  assert.equal(report.productionWrites, 0);
  assert.equal(hash(await fs.readFile(f.sql)), f.sha256);
  assert.deepEqual(report.migrations.slice(0,8).map(s => s.slice(0,4)), ['0040','0041','0042','0043','0044','0045','0046','0047']);
  assert.ok(report.tests.some(x => x.name === 'additive_migrations_preserve_all_existing_columns_and_rows' && x.passed));
  assert.equal(report.content.revisionsVerified, 1);
  assert.equal(report.content.filesVerified, 1);
  assert.equal(report.content.committedVersionsVerified, 3);
  assert.equal(report.activeStates.length, 2);
  target = new D1Sqlite({filename:path.join(out,'restored.sqlite')});
  const sql = target.sqlite;
  assert.equal((await verifyRequiredSchema(target)).ok, true);
  assert.equal(sql.prepare('PRAGMA integrity_check').get().integrity_check, 'ok');
  assert.deepEqual(sql.prepare('PRAGMA foreign_key_check').all(), []);
  assert.deepEqual(sql.prepare('SELECT * FROM d1_migrations ORDER BY id LIMIT 41').all(), db.sqlite.prepare('SELECT * FROM d1_migrations ORDER BY id').all());
  assert.equal(sql.prepare('SELECT count(*) n FROM d1_migrations').get().n, 41 + report.migrations.length);
  for (const table of ['cws_support_sessions','cws_support_consents']) {
    const row = sql.prepare('SELECT target_email,project_id FROM ' + table).get();
    assert.equal(row.target_email, 'owner@example.test');
    assert.equal(row.project_id, '');
  }
  assert.equal(sql.prepare('SELECT workboard_project_recipient FROM cws_planboard_deliveries').get().workboard_project_recipient, 0);
  for (const table of ['cws_board_invitations','cws_board_participants','cws_workboard_sources','cws_activity_notification_rules']) {
    assert.equal(sql.prepare('SELECT count(*) n FROM ' + table).get().n, 0);
  }
  assert.throws(() => sql.exec("DELETE FROM cws_memberships WHERE company_id='internal' AND role='admin'"), /CWS_LAST_ADMIN_REQUIRED/);
  assert.throws(() => sql.exec("UPDATE cws_planboard_revisions SET board_version=2"), /PLANBOARD_REVISION_IMMUTABLE/);
  const command = sql.prepare("INSERT INTO audit_log(tenant_id, actor_email, action, entity_id) VALUES(?, 'owner@example.test', 'dayplanning_command', 'id-1')");
  command.run('internal');
  command.run('other');
  assert.throws(() => command.run('internal'), /UNIQUE constraint/);
});
