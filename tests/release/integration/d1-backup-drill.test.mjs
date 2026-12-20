import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { createMigratedDb } from '../helpers/d1-sqlite.mjs';
import { validateTarget,insertBatches,snapshot,restoreIntoEmpty,verifyCloudDatabase } from '../../../scripts/restore-d1-backup.mjs';
const target={accountId:'f'.repeat(32),targetId:'11111111-2222-4333-8444-555555555555',targetName:'cws-backup-drill-test-20261203',sourceId:'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee'};
const metadata={uuid:target.targetId,name:target.targetName};
function fixture(t){
 const db=new DatabaseSync(':memory:');t.after(()=>db.close());
 db.exec('CREATE TABLE parent(id INTEGER PRIMARY KEY AUTOINCREMENT,name TEXT NOT NULL); CREATE TABLE child(id INTEGER PRIMARY KEY,parent_id INTEGER REFERENCES parent(id),content TEXT,payload BLOB); CREATE TABLE audit(id INTEGER PRIMARY KEY, message TEXT); CREATE TRIGGER child_audit AFTER INSERT ON child BEGIN INSERT INTO audit(message) VALUES (\'child inserted\'); END; CREATE INDEX child_parent ON child(parent_id);');
 db.prepare('INSERT INTO parent(id,name) VALUES(?,?)').run(1,'O\'Brien é');db.prepare('INSERT INTO parent(id,name) VALUES(?,?)').run(9,'deleted sequence');db.prepare('DELETE FROM parent WHERE id=?').run(9);
 db.prepare('INSERT INTO child(id,parent_id,content,payload) VALUES(?,?,?,?)').run(3,1,'héllo '.repeat(130000),Buffer.from([0,17,255]));
 return db;
}
function cloudAdapter(db,calls){return async body=>{const batch=body.batch||[body];calls.push(body);const out=[];db.exec('BEGIN');try{for(const entry of batch){assert.notEqual(entry.sql,'PRAGMA integrity_check','Cloudflare D1 authorizes quick_check only');assert.ok(Buffer.byteLength(entry.sql)<100000);assert.ok((entry.params||[]).length<=100);const params=(entry.params||[]).map(v=>Array.isArray(v)?Buffer.from(v):v),results=db.prepare(entry.sql).all(...params);out.push({success:true,results});}db.exec('COMMIT');return out;}catch(e){db.exec('ROLLBACK');throw e;}};}

test('isolated D1 restore refuses source/production IDs, wrong account shape and mismatched live name',()=>{
 assert.doesNotThrow(()=>validateTarget(target,metadata));
 for(const sourceId of [target.targetId])assert.throws(()=>validateTarget({...target,sourceId},metadata),/PRODUCTION_DATABASE_REFUSED/);
 for(const targetId of ['731abdc6-5a69-44e8-a35e-12b543367a98','d469cbc7-4643-4933-9d7a-0a2dfde577e4'])assert.throws(()=>validateTarget({...target,targetId}),/PRODUCTION_DATABASE_REFUSED/);
 assert.throws(()=>validateTarget({...target,targetName:'planning'}),/ISOLATED_DATABASE_NAME_REQUIRED/);
 assert.throws(()=>validateTarget({...target,accountId:'not-an-account'}),/ACCOUNT_ID_REQUIRED/);
 assert.throws(()=>validateTarget(target,{...metadata,name:'production'}),/TARGET_METADATA_MISMATCH/);
});
test('large values remain bound parameters and bounded batches never concatenate them into SQL',()=>{
 const content='é\' '.repeat(200000),batches=[...insertBatches('test',['id','content'],[{id:1,content},{id:2,content}],{maxBytes:1000000})];
 assert.equal(batches.length,2);assert.ok(batches.every(b=>b.length===1));assert.ok(batches.every(b=>b[0].sql.length<100));assert.equal(batches[0][0].params[1],content);
 assert.throws(()=>[...insertBatches('test',['content'],[{content}],{maxBytes:100})],/ROW_REQUEST_TOO_LARGE/);
});
test('parameterized cloud drill preserves large rows, binary bytes, dependencies, triggers and deleted-id sequences exactly',async t=>{
 const source=fixture(t),expected=snapshot(source),before=JSON.stringify(expected),destination=new DatabaseSync(':memory:');t.after(()=>destination.close());const calls=[];
 const result=await restoreIntoEmpty({db:source,expected,query:cloudAdapter(destination,calls),metadata,target});
 assert.equal(result.passed,true);assert.equal(result.schemaMatches,true);assert.equal(result.sequenceMatches,true);assert.ok(Object.values(result.tables).every(x=>x.matches));
 assert.equal(destination.prepare('SELECT seq FROM sqlite_sequence WHERE name=?').get('parent').seq,9);
 assert.equal(destination.prepare('SELECT count(*) n FROM audit').get().n,1,'Triggers must not run while historical rows are loaded');
 assert.deepEqual(destination.prepare('SELECT payload FROM child').get().payload,new Uint8Array([0,17,255]));
 const reads=[];const verified=await verifyCloudDatabase({db:source,expected,query:cloudAdapter(destination,reads)});assert.equal(verified.passed,true);assert.ok(reads.every(r=>!r.batch&&/^(SELECT|PRAGMA)\b/.test(r.sql)));
 assert.equal(JSON.stringify(snapshot(source)),before);assert.ok(calls.some(x=>x.batch?.some(s=>s.params?.some(v=>typeof v==='string'&&v.length>100000))));
});
test('nonempty target is refused before any write, even with the isolated database name',async t=>{
 const source=fixture(t),destination=new DatabaseSync(':memory:');t.after(()=>destination.close());destination.exec('CREATE TABLE existing(id INTEGER PRIMARY KEY);INSERT INTO existing VALUES(1)');const calls=[];
 await assert.rejects(restoreIntoEmpty({db:source,expected:snapshot(source),query:cloudAdapter(destination,calls),metadata,target}),/TARGET_DATABASE_NOT_EMPTY/);
 assert.equal(calls.length,1);assert.equal(destination.prepare('SELECT count(*) n FROM existing').get().n,1);assert.equal(destination.prepare("SELECT count(*) n FROM sqlite_master WHERE type='table'").get().n,1);
});
test('changed source compared with supplied live manifest is refused before any remote request',async t=>{
 const source=fixture(t),expected=snapshot(source);expected.tables.child.sha256='0'.repeat(64);let calls=0;
 await assert.rejects(restoreIntoEmpty({db:source,expected,query:async()=>{calls++;return[];},metadata,target}),/SOURCE_MANIFEST_MISMATCH:child/);assert.equal(calls,0);
});

test('complete migrated schema with empty orders and acceptances restores with foreign keys enabled',async t=>{
 const source=createMigratedDb(),destination=new DatabaseSync(':memory:');
 t.after(()=>{source.close();destination.close();});
 destination.exec('PRAGMA foreign_keys=ON');
 const expected=snapshot(source.sqlite);
 assert.equal(expected.tables.cws_billing_orders.rows,0);
 assert.equal(expected.tables.cws_legal_acceptances.rows,0);
 const result=await restoreIntoEmpty({db:source.sqlite,expected,query:cloudAdapter(destination,[]),metadata,target});
 assert.equal(result.passed,true);
 assert.deepEqual(snapshot(destination),expected);
 assert.equal(destination.prepare('PRAGMA foreign_keys').get().foreign_keys,1);
});

test('NULL back references are safe but real cyclic references stop before the first destination write',async t=>{
 const source=new DatabaseSync(':memory:'),destination=new DatabaseSync(':memory:'),empty=new DatabaseSync(':memory:');
 t.after(()=>{source.close();destination.close();empty.close();});
 source.exec('PRAGMA foreign_keys=ON; CREATE TABLE orders(id INTEGER PRIMARY KEY,accepted INTEGER REFERENCES approvals(id)); CREATE TABLE approvals(id INTEGER PRIMARY KEY,order_id INTEGER NOT NULL REFERENCES orders(id)); INSERT INTO orders VALUES(1,NULL); INSERT INTO approvals VALUES(1,1);');
 destination.exec('PRAGMA foreign_keys=ON');
 const result=await restoreIntoEmpty({db:source,expected:snapshot(source),query:cloudAdapter(destination,[]),metadata,target});
 assert.equal(result.passed,true);
 assert.deepEqual(snapshot(destination),snapshot(source));
 source.exec('UPDATE orders SET accepted=1 WHERE id=1');
 const calls=[];
 await assert.rejects(restoreIntoEmpty({db:source,expected:snapshot(source),query:cloudAdapter(empty,calls),metadata,target}),/CYCLIC_FOREIGN_KEYS_REQUIRE_REVIEW/);
 assert.equal(calls.length,1);
 assert.match(calls[0].sql,/^SELECT /);
 assert.equal(empty.prepare('SELECT count(*) n FROM sqlite_master').get().n,0);
});
