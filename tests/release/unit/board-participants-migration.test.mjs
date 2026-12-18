import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import test from 'node:test';
import {D1Sqlite} from '../helpers/d1-sqlite.mjs';
const directory=new URL('../../../migrations/',import.meta.url),name='0045_board_participants.sql';
test('0045 adds bounded board invitations and participants without changing existing membership, board, revision or migration rows',t=>{
 const db=new D1Sqlite();t.after(()=>db.close());db.sqlite.exec('CREATE TABLE _cws_migrations(name TEXT PRIMARY KEY,applied_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)');
 for(const file of readdirSync(directory).filter(file=>/^\d+.*\.sql$/.test(file)&&file<name).sort()){db.sqlite.exec(readFileSync(new URL(file,directory),'utf8'));db.sqlite.prepare('INSERT INTO _cws_migrations(name) VALUES(?)').run(file);}
 const tables=db.sqlite.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'").all().map(row=>row.name),before=new Map(tables.map(table=>[table,db.sqlite.prepare('SELECT * FROM '+table).all()]));
 db.sqlite.exec('BEGIN IMMEDIATE');db.sqlite.exec(readFileSync(new URL(name,directory),'utf8'));db.sqlite.prepare('INSERT INTO _cws_migrations(name) VALUES(?)').run(name);db.sqlite.exec('COMMIT');
 for(const [table,rows]of before)assert.deepEqual(db.sqlite.prepare('SELECT * FROM '+table+(table==='_cws_migrations'?' WHERE name<>?':'')).all(...(table==='_cws_migrations'?[name]:[])),rows,table);
 for(const table of ['cws_board_invitations','cws_board_participants'])assert.equal(db.sqlite.prepare('SELECT count(*) n FROM '+table).get().n,0);assert.deepEqual(db.sqlite.prepare('PRAGMA foreign_key_check').all(),[]);
});
