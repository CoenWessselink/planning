import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {D1Sqlite} from '../helpers/d1-sqlite.mjs';
import {DEMO_SECTORS} from '../../../demo/functions/_demo_core.js';

const read = file => readFileSync(new URL('../../../demo/migrations/' + file, import.meta.url), 'utf8');
const original = read('0001_demo_gateway.sql');
const expansion = read('0002_expand_demo_sectors.sql');
const rows = db => db.sqlite.prepare('SELECT * FROM demo_sessions ORDER BY id').all();
function populated(t) {
  const db = new D1Sqlite(); t.after(() => db.close());
  db.sqlite.exec(original);
  [null, 'staalbouwer', 'aannemer', 'projectontwikkelaar'].forEach((sector, i) => {
    db.sqlite.prepare('INSERT INTO demo_sessions VALUES(?,?,?,?,?,?,?)')
      .run('session-' + i, 'local-hash-' + i, 'local-enquiry-' + i, sector, 100 + i, 700 + i, 200 + i);
  });
  db.sqlite.prepare('INSERT INTO demo_used_grants VALUES(?,?,?,?)').run('local-used-grant', 'local-enquiry-1', 400, 150);
  return db;
}

test('demo sector migration preserves every existing session and replay record while accepting the complete allowlist', t => {
  const db = populated(t), before = rows(db);
  const grants = db.sqlite.prepare('SELECT * FROM demo_used_grants').all();
  db.sqlite.exec('BEGIN IMMEDIATE');
  db.sqlite.exec(expansion);
  db.sqlite.exec('COMMIT');
  assert.deepEqual(rows(db), before);
  assert.deepEqual(db.sqlite.prepare('SELECT * FROM demo_used_grants').all(), grants);
  assert.ok(db.sqlite.prepare('PRAGMA index_list(demo_sessions)').all().some(index => index.name === 'demo_sessions_expiry'));
  assert.deepEqual(db.sqlite.prepare('PRAGMA foreign_key_check').all(), []);
  const update = db.sqlite.prepare('UPDATE demo_sessions SET selected_sector=? WHERE id=?');
  for (const {id} of DEMO_SECTORS) {
    update.run(id, 'session-0');
    assert.equal(db.sqlite.prepare('SELECT selected_sector FROM demo_sessions WHERE id=?').get('session-0').selected_sector, id);
  }
  update.run(null, 'session-0');
  for (const bad of ['internal','constructor','__proto__','../../app','INSTALLATEUR','unknown']) assert.throws(() => update.run(bad, 'session-0'), /CHECK/);
  assert.throws(() => db.sqlite.prepare('INSERT INTO demo_sessions VALUES(?,?,?,?,?,?,?)')
    .run('other-session','local-hash-0','other-enquiry',null,100,700,200), /UNIQUE/);
  assert.deepEqual(rows(db), before);
  assert.equal(db.sqlite.prepare("SELECT COUNT(*) AS n FROM sqlite_master WHERE name='demo_sessions_expanded'").get().n, 0);
});

test('an interrupted transactional expansion restores the original sessions and allowlist', t => {
  const db = populated(t), before = rows(db);
  db.sqlite.exec('BEGIN IMMEDIATE');
  assert.throws(() => db.sqlite.exec(expansion + '\nSELECT * FROM intentionally_missing_migration_guard;'), /no such table/);
  db.sqlite.exec('ROLLBACK');
  assert.deepEqual(rows(db), before);
  assert.throws(() => db.sqlite.prepare('UPDATE demo_sessions SET selected_sector=? WHERE id=?').run('installateur','session-0'), /CHECK/);
  assert.ok(db.sqlite.prepare('PRAGMA index_list(demo_sessions)').all().some(index => index.name === 'demo_sessions_expiry'));
  assert.equal(db.sqlite.prepare("SELECT COUNT(*) AS n FROM demo_used_grants").get().n, 1);
});
