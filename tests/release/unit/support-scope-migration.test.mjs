import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import test from 'node:test';
import {D1Sqlite} from '../helpers/d1-sqlite.mjs';
const directory=new URL('../../../migrations/',import.meta.url),name='0040_support_session_scope.sql';
test('0040 binds historic support consent/session to its grantor without changing history and records an additive journal entry',t=>{
  const db=new D1Sqlite();t.after(()=>db.close());
  db.sqlite.exec('CREATE TABLE _cws_migrations(name TEXT PRIMARY KEY,applied_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)');
  for(const file of readdirSync(directory).filter(file=>/^\d+.*\.sql$/.test(file)&&file<name).sort()){
    db.sqlite.exec(readFileSync(new URL(file,directory),'utf8'));db.sqlite.prepare('INSERT INTO _cws_migrations(name) VALUES(?)').run(file);
  }
  db.sqlite.exec(`INSERT INTO cws_support_consents(id,company_id,granted_by,reason,expires_at,created_at) VALUES('historic-consent','internal','Legacy@cws.test','Historic reason','2099-01-01','2026-01-01');
    INSERT INTO cws_support_sessions(id,company_id,consent_id,actor_email,reason,expires_at,ended_at,created_at) VALUES('historic-session','internal','historic-consent','operator@cws.test','Historic diagnostic','2026-01-02','2026-01-01T10:00:00Z','2026-01-01');`);
  const history=db.sqlite.prepare('SELECT * FROM cws_support_sessions').get(),journal=db.sqlite.prepare('SELECT * FROM _cws_migrations').all();
  db.sqlite.exec('BEGIN IMMEDIATE');
  db.sqlite.exec(readFileSync(new URL(name,directory),'utf8'));db.sqlite.prepare('INSERT INTO _cws_migrations(name) VALUES(?)').run(name);db.sqlite.exec('COMMIT');
  const after=db.sqlite.prepare('SELECT * FROM cws_support_sessions').get();assert.equal(after.target_email,'legacy@cws.test');assert.equal(after.project_id,'');delete after.target_email;delete after.project_id;assert.deepEqual(after,history);
  assert.equal(db.sqlite.prepare('SELECT target_email FROM cws_support_consents').get().target_email,'legacy@cws.test');
  assert.deepEqual(db.sqlite.prepare('SELECT * FROM _cws_migrations WHERE name<>?').all(name),journal);assert.equal(db.sqlite.prepare('SELECT COUNT(*) AS n FROM _cws_migrations WHERE name=?').get(name).n,1);
  assert.deepEqual(db.sqlite.prepare('PRAGMA foreign_key_check').all(),[]);assert.ok(db.sqlite.prepare("SELECT name FROM sqlite_master WHERE name='idx_cws_support_target'").get());
});
