#!/usr/bin/env node
/** Restore a verified SQLite backup into a NEW, EMPTY, explicitly named D1 drill database.
 * Prepared parameters keep large values outside SQL text. No app is rebound and
 * no source database is written. Partial targets stay isolated after any error.
 * D1 docs: /d1/platform/limits/ and /api/resources/d1/subresources/database/methods/query/
 */
import fs from 'node:fs/promises';
import { createReadStream } from 'node:fs';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
export const SCHEMA_SQL="SELECT type,name,tbl_name,sql FROM sqlite_master WHERE name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%' AND sql IS NOT NULL ORDER BY type,name";
export const quote=value=>'"'+String(value).replaceAll('"','""')+'"';
const hash=value=>createHash('sha256').update(value).digest('hex');
async function fileHash(file){const h=createHash('sha256');for await(const data of createReadStream(file))h.update(data);return h.digest('hex');}
const normalize=value=>ArrayBuffer.isView(value)?Array.from(new Uint8Array(value.buffer,value.byteOffset,value.byteLength)):typeof value==='bigint'?String(value):value;
export function validateTarget({accountId,targetId,targetName,sourceId},metadata){
 if(!/^[a-f0-9]{32}$/i.test(accountId||''))throw Error('ACCOUNT_ID_REQUIRED');
 if(!/^[a-f0-9-]{36}$/i.test(targetId||'')||!sourceId)throw Error('DATABASE_IDS_REQUIRED');
 if(targetId===sourceId||['731abdc6-5a69-44e8-a35e-12b543367a98','d469cbc7-4643-4933-9d7a-0a2dfde577e4'].includes(targetId))throw Error('PRODUCTION_DATABASE_REFUSED');
 if(!/^cws-backup-drill-[a-z0-9-]+$/.test(targetName||''))throw Error('ISOLATED_DATABASE_NAME_REQUIRED');
 if(metadata&&(metadata.uuid!==targetId||metadata.name!==targetName))throw Error('TARGET_METADATA_MISMATCH');
}
export function tableOrder(db,schema){
 const names=schema.filter(s=>s.type==='table').map(s=>s.name),remaining=new Set(names),done=[];
 const keys=new Map(names.map(name=>[name,db.prepare('PRAGMA foreign_key_list('+quote(name)+')').all()]));
 const pending=name=>keys.get(name).filter(f=>f.table!==name&&remaining.has(f.table));
 while(remaining.size){
  let ready=[...remaining].filter(name=>pending(name).length===0);
  if(!ready.length){
   // All tables are created before inserts. A schema cycle needs no special
   // write order if one side has no rows or only NULLs for every pending key.
   // A populated cycle still stops the drill before any destination write.
   ready=[...remaining].filter(name=>pending(name).every(f=>
    !db.prepare('SELECT 1 FROM '+quote(name)+' WHERE '+quote(f.from)+' IS NOT NULL LIMIT 1').get()
   ));
  }
  if(!ready.length)throw Error('CYCLIC_FOREIGN_KEYS_REQUIRE_REVIEW');
  for(const name of ready){done.push(name);remaining.delete(name);}
 }
 return done;
}
export function* insertBatches(table,columns,rows,{maxStatements=100,maxBytes=3000000}={}){
 if(!columns.length||columns.length>100)throw Error('COLUMN_LIMIT_EXCEEDED');
 const sql='INSERT INTO '+quote(table)+' ('+columns.map(quote).join(',')+') VALUES ('+columns.map(()=>'?').join(',')+')';
 if(Buffer.byteLength(sql)>100000)throw Error('SQL_STATEMENT_LIMIT_EXCEEDED');let batch=[],size=0;
 for(const row of rows){const statement={sql,params:columns.map(c=>normalize(row[c]))},bytes=Buffer.byteLength(JSON.stringify(statement));if(bytes>maxBytes)throw Error('ROW_REQUEST_TOO_LARGE');if(batch.length&&(batch.length>=maxStatements||size+bytes>maxBytes)){yield batch;batch=[];size=0;}batch.push(statement);size+=bytes;}if(batch.length)yield batch;
}
export function snapshot(db){const schema=db.prepare(SCHEMA_SQL).all(),tables={};for(const table of schema.filter(x=>x.type==='table')){const columns=db.prepare('PRAGMA table_info('+quote(table.name)+')').all().map(c=>c.name),h=createHash('sha256').update(JSON.stringify(columns));let rows=0;for(const row of db.prepare('SELECT '+columns.map(quote).join(',')+' FROM '+quote(table.name)+' ORDER BY '+columns.map(quote).join(',')).iterate()){h.update('\n'+JSON.stringify(columns.map(c=>normalize(row[c]))));rows++;}tables[table.name]={columns,rows,sha256:h.digest('hex')};}const sequence=db.prepare("SELECT name FROM sqlite_master WHERE name='sqlite_sequence'").get()?db.prepare('SELECT name,seq FROM sqlite_sequence ORDER BY name').all():[];return{schema,tables,sequence,schemaSha256:hash(JSON.stringify(schema.map(s=>[s.type,s.name,s.tbl_name,s.sql])))};}
export function compareManifest(actual,manifest){const names=new Set([...Object.keys(actual.tables),...Object.keys(manifest.tables)]);const changed=[...names].filter(name=>JSON.stringify(actual.tables[name])!==JSON.stringify(manifest.tables[name]));if(!Array.isArray(manifest.sequence))throw Error('SOURCE_SEQUENCE_MANIFEST_REQUIRED');if(JSON.stringify(actual.sequence)!==JSON.stringify(manifest.sequence))throw Error('SOURCE_SEQUENCE_MISMATCH');if(changed.length||actual.schemaSha256!==manifest.schemaSha256)throw Error('SOURCE_MANIFEST_MISMATCH:'+changed.join(','));}
export async function restoreIntoEmpty({db,expected,query,metadata,target,progress=()=>{}}){
 validateTarget(target,metadata);compareManifest(snapshot(db),expected);
 const preexisting=(await query({sql:SCHEMA_SQL}))[0].results;if(preexisting.length)throw Error('TARGET_DATABASE_NOT_EMPTY');
 const schema=db.prepare(SCHEMA_SQL).all(),order=tableOrder(db,schema),result={tables:{},schemaMatches:false,sequenceMatches:false};
 for(const name of order)await query({sql:schema.find(s=>s.type==='table'&&s.name===name).sql});
 for(const name of order){const columns=expected.tables[name].columns,rows=db.prepare('SELECT '+columns.map(quote).join(',')+' FROM '+quote(name)+' ORDER BY '+columns.map(quote).join(',')).iterate();let written=0;for(const batch of insertBatches(name,columns,rows)){await query({batch});written+=batch.length;}progress({stage:'inserted',table:name,rows:written});}
 // Restore the exact AUTOINCREMENT high-water marks, including deleted rows.
 const sequence=db.prepare("SELECT name FROM sqlite_master WHERE name='sqlite_sequence'").get()?db.prepare('SELECT name,seq FROM sqlite_sequence ORDER BY name').all():[];
 if(sequence.length)await query({batch:[{sql:'DELETE FROM sqlite_sequence'},...sequence.map(row=>({sql:'INSERT INTO sqlite_sequence(name,seq) VALUES(?,?)',params:[row.name,row.seq]}))]});
 for(const definition of schema.filter(s=>s.type!=='table'))await query({sql:definition.sql});
 return verifyCloudDatabase({db,expected,query,progress});
}
export async function verifyCloudDatabase({db,expected,query,progress=()=>{}}){
 const result={tables:{},schemaMatches:false,sequenceMatches:false},order=tableOrder(db,db.prepare(SCHEMA_SQL).all()),sequence=expected.sequence;
 const remoteSchema=(await query({sql:SCHEMA_SQL}))[0].results;result.schemaMatches=hash(JSON.stringify(remoteSchema.map(s=>[s.type,s.name,s.tbl_name,s.sql])))===expected.schemaSha256;
 for(const name of order){const columns=expected.tables[name].columns,h=createHash('sha256').update(JSON.stringify(columns));let rows=0,limit=(/state|chunk|revision/.test(name)?10:500);for(let offset=0;;offset+=limit){const found=(await query({sql:'SELECT '+columns.map(quote).join(',')+' FROM '+quote(name)+' ORDER BY '+columns.map(quote).join(',')+' LIMIT '+limit+' OFFSET '+offset}))[0].results;for(const row of found){h.update('\n'+JSON.stringify(columns.map(c=>normalize(row[c]))));rows++;}if(found.length<limit)break;}const sha256=h.digest('hex');result.tables[name]={rows,sha256,matches:rows===expected.tables[name].rows&&sha256===expected.tables[name].sha256};progress({stage:'verified',table:name,rows,matches:result.tables[name].matches});}
 const remoteSequence=sequence.length?(await query({sql:'SELECT name,seq FROM sqlite_sequence ORDER BY name'}))[0].results:[];result.sequenceMatches=JSON.stringify(remoteSequence)===JSON.stringify(sequence);result.integrityMethod='PRAGMA quick_check';result.integrity=(await query({sql:result.integrityMethod}))[0].results;result.foreignKeys=(await query({sql:'PRAGMA foreign_key_check'}))[0].results;
 result.passed=result.schemaMatches&&result.sequenceMatches&&Object.values(result.tables).every(x=>x.matches)&&result.integrity.length===1&&result.integrity[0].quick_check==='ok'&&!result.foreignKeys.length;return result;
}
async function main(){
 const args={};for(let i=2;i<process.argv.length;i++){const key=process.argv[i];if(!['--backup','--manifest','--account','--target-id','--target-name','--out','--verify-only'].includes(key)||args[key.slice(2)])throw Error('INVALID_ARGUMENT');args[key.slice(2)]=key==='--verify-only'?true:process.argv[++i];}
 if(Object.keys(args).filter(k=>k!=='verify-only').length!==6)throw Error('Usage: --backup SQLITE --manifest JSON --account ACCOUNT --target-id UUID --target-name cws-backup-drill-NAME --out NEW_FOLDER');
 const manifest=JSON.parse(await fs.readFile(args.manifest,'utf8')),target={accountId:args.account,targetId:args['target-id'],targetName:args['target-name'],sourceId:manifest.databaseId};validateTarget(target);const token=process.env.CWS_RESTORE_API_TOKEN;if(!token)throw Error('CWS_RESTORE_API_TOKEN_REQUIRED');
 const out=path.resolve(args.out),backup=path.resolve(args.backup);await fs.mkdir(out);const report={schemaVersion:1,startedAt:new Date().toISOString(),status:'RUNNING',mode:args['verify-only']?'verify-existing-drill':'restore-new-empty-drill',target,backup:{file:backup,sha256:await fileHash(backup)},productionWrites:0,requests:0};let db;
 async function api(endpoint,body){report.requests++;const response=await fetch('https://api.cloudflare.com/client/v4/accounts/'+target.accountId+endpoint,{method:body?'POST':'GET',redirect:'error',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(60000)});const payload=await response.json();if(!response.ok||!payload.success)throw Error('CLOUDFLARE_API_FAILED:'+response.status+':'+(payload.errors||[]).map(e=>e.code).join(','));return payload.result;}
 try{db=new DatabaseSync(backup,{readOnly:true});const local=snapshot(db);compareManifest(local,manifest);const metadata=await api('/d1/database/'+target.targetId);validateTarget(target,metadata);const task={db,expected:manifest,query:body=>api('/d1/database/'+target.targetId+'/query',body),metadata,target,progress:step=>{report.stage=step;console.log(JSON.stringify(step));}};const result=await (args['verify-only']?verifyCloudDatabase(task):restoreIntoEmpty(task));Object.assign(report,result);report.backupUnchanged=await fileHash(backup)===report.backup.sha256;report.status=result.passed&&report.backupUnchanged?'PASSED_CLOUDFLARE_D1_RESTORE':'FAILED';if(report.status==='FAILED')process.exitCode=1;}
 catch(error){report.status='FAILED';report.failure=error.message?.slice(0,200);process.exitCode=1;}finally{if(db)db.close();report.finishedAt=new Date().toISOString();await fs.writeFile(path.join(out,'verification.json'),JSON.stringify(report,null,2));console.log(JSON.stringify({status:report.status,tableCount:Object.keys(report.tables||{}).length,failure:report.failure,report:path.join(out,'verification.json')}));}
}
if(process.argv[1]&&pathToFileURL(path.resolve(process.argv[1])).href===import.meta.url)await main();
