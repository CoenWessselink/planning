import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createMigratedDb } from '../helpers/d1-sqlite.mjs';
import { DEFAULT_STATE_JSON } from '../../../functions/api/_shared.js';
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
  return{dir,sql,manifestPath,manifest,fileBytes:Buffer.byteLength(bytes),fileId:file.id,sha256:hash(await fs.readFile(sql))};
 }finally{db.close();}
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
