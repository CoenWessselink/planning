import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import test from 'node:test';
import {D1Sqlite} from '../helpers/d1-sqlite.mjs';
const directory=new URL('../../../migrations/',import.meta.url),name='0043_workboard_publications.sql';
test('0043 adds the trusted source registry transactionally and retains old boards, revision links, foreign keys and journal',t=>{
 const db=new D1Sqlite();t.after(()=>db.close());db.sqlite.exec('CREATE TABLE _cws_migrations(name TEXT PRIMARY KEY,applied_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)');
 for(const file of readdirSync(directory).filter(file=>/^\d+.*\.sql$/.test(file)&&file<name).sort()){db.sqlite.exec(readFileSync(new URL(file,directory),'utf8'));db.sqlite.prepare('INSERT INTO _cws_migrations(name) VALUES(?)').run(file);}
 db.sqlite.exec(`INSERT INTO cws_planboard_versions(company_id,board_id,version,request_id,request_hash,operation,name,locked,document_json,undo_json,redo_json,created_at,created_by) VALUES('internal','historic',1,'old','hash','create','Historic',0,'{"view":"list","columns":[],"rows":[]}','[]','[]','2026-01-01','owner@cws.test');`);
 const tables=db.sqlite.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'").all().map(row=>row.name),before=new Map(tables.map(table=>[table,db.sqlite.prepare('SELECT * FROM '+table).all()]));
 db.sqlite.exec('BEGIN IMMEDIATE');db.sqlite.exec(readFileSync(new URL(name,directory),'utf8'));db.sqlite.prepare('INSERT INTO _cws_migrations(name) VALUES(?)').run(name);db.sqlite.exec('COMMIT');
 for(const [table,rows]of before){const after=db.sqlite.prepare('SELECT * FROM '+table+(table==='_cws_migrations'?' WHERE name<>?':'')).all(...(table==='_cws_migrations'?[name]:[]));if(table==='cws_planboard_deliveries')for(const row of after){assert.equal(row.workboard_project_recipient,0);delete row.workboard_project_recipient;}assert.deepEqual(after,rows,table);}
 assert.equal(db.sqlite.prepare('SELECT count(*) n FROM cws_workboard_sources').get().n,0);assert.deepEqual(db.sqlite.prepare('PRAGMA foreign_key_check').all(),[]);
 assert.throws(()=>db.sqlite.exec("INSERT INTO cws_workboard_sources VALUES('internal','missing',1,'owner',2,'work-stock','{}','new','hash','2026-01-02')"),/FOREIGN KEY/);
});
