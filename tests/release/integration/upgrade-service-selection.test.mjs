import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { D1Sqlite } from '../helpers/d1-sqlite.mjs';
import { dayPlanningB0 } from '../helpers/dayplanning-fixture.mjs';
import { provisionCompany, scopedDatabase } from '../../../functions/api/_tenancy.js';
import { readActiveState, writeStateCAS } from '../../../functions/api/_state_storage.js';
import worker from '../../../workers/mail-relay/index.mjs';

const directory = new URL('../../../migrations/', import.meta.url);
const migrations = readdirSync(directory).filter(name => name.endsWith('.sql')).sort();
const additions = ['0035_service_mail.sql', '0036_staff_requests.sql', '0037_planboard_selection.sql'];
const source = name => readFileSync(new URL(name, directory), 'utf8');
const owner = 'owner@example.test';
const q = name => '"' + name.replaceAll('"', '""') + '"';

// Use the same filename ledger and per-file transactions as local-pages-server.
// A numeric high-water mark would silently skip 0035 through 0037 after 9103.
function apply(sqlite, files) {
  sqlite.exec('CREATE TABLE IF NOT EXISTS _cws_migrations (name TEXT PRIMARY KEY, applied_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)');
  const applied = [];
  for (const file of files) {
    if (sqlite.prepare('SELECT 1 FROM _cws_migrations WHERE name=?').get(file)) continue;
    sqlite.exec('BEGIN IMMEDIATE');
    try {
      sqlite.exec(source(file));
      sqlite.prepare('INSERT INTO _cws_migrations(name) VALUES (?)').run(file);
      sqlite.exec('COMMIT');
      applied.push(file);
    } catch (e) {
      sqlite.exec('ROLLBACK');
      throw e;
    }
  }
  return applied;
}

const check = sqlite => {
  assert.equal(sqlite.prepare('PRAGMA foreign_keys').get().foreign_keys, 1);
  assert.deepEqual(sqlite.prepare('PRAGMA foreign_key_check').all(), []);
  assert.equal(sqlite.prepare('PRAGMA integrity_check').get().integrity_check, 'ok');
};
const schema = sqlite => sqlite.prepare("SELECT type,name,sql FROM sqlite_schema WHERE name NOT LIKE 'sqlite_%' ORDER BY type,name").all();

// Compare every pre-existing row on all original columns. New columns may be backfilled.
function snapshot(sqlite) {
  return sqlite.prepare("SELECT name FROM sqlite_schema WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name<>'_cws_migrations' ORDER BY name").all().map(({name}) => {
    const columns = sqlite.prepare('PRAGMA table_info(' + q(name) + ')').all().map(c => q(c.name)).join(',');
    const query = 'SELECT ' + columns + ' FROM ' + q(name) + ' ORDER BY ' + columns;
    return { name, query, rows: sqlite.prepare(query).all() };
  });
}
function verifySnapshot(sqlite, before) {
  for (const table of before) assert.deepEqual(sqlite.prepare(table.query).all(), table.rows, table.name);
}
function board(sqlite) {
  sqlite.prepare("INSERT INTO cws_planboard_versions VALUES('acme','b',1,'create','hash','create','Werk',0,'{}','[]','[]',CURRENT_TIMESTAMP,?)").run(owner);
}
function publish(sqlite, sequence, scope) {
  sqlite.prepare(`INSERT INTO cws_planboard_revisions(company_id,board_id,sequence,board_version,request_id,request_hash,
    presentation_json,original_recipients_json,created_by,created_at)
    VALUES ('acme','b',?,1,?,'hash',?,'[]',?,CURRENT_TIMESTAMP)`).run(sequence,'publish-'+sequence,JSON.stringify({scope}),owner);
}
function delivery(sqlite, sequence, id) {
  sqlite.prepare(`INSERT INTO cws_planboard_deliveries(id,company_id,board_id,sequence,actor,recipient,created_at,expires_at)
    VALUES(?,'acme','b',?,?,?,CURRENT_TIMESTAMP,datetime('now','+5 days'))`).run(id,sequence,owner,id.replace('~','')+'@example.test');
}

async function seed(db, r06) {
  const sql = db.sqlite;
  for (const id of ['acme', 'other']) {
    await provisionCompany(db, { id, name: 'Test ' + id, ownerEmail: owner, status: 'active' });
    const state = dayPlanningB0();
    state.company.name = id;
    const result = await writeStateCAS(scopedDatabase(db,id), { state, baseVersion: 1, email: owner });
    assert.equal(result.version, 2);
    sql.prepare("INSERT INTO cws_material_links(company_id,link_id,material_company_name,created_by) VALUES(?,?,'Fixture',?)").run(id,id+'-linked',owner);
    sql.prepare("INSERT INTO audit_log(tenant_id,actor_email,action) VALUES(?,?,'historical')").run(id,owner);
    for (const i of [1,2]) {
      const suffix = r06 ? ',sequence_no' : '';
      const seq = r06 ? ','+i : '';
      sql.prepare("INSERT INTO app_revisions(tenant_id,project_id,revision_id,snapshot_json,created_by"+suffix+") VALUES(?,'P-26041',?,'{}',?"+seq+")").run(id,'R'+i,owner);
    }
  }
  sql.exec(`UPDATE cws_companies SET seat_limit=5 WHERE id='acme';
    INSERT INTO cws_memberships(company_id,email,role,active,last_seen_at) VALUES('acme','staff@example.test','viewer',1,CURRENT_TIMESTAMP);
    UPDATE cws_memberships SET last_seen_at=CURRENT_TIMESTAMP WHERE company_id='acme';
    UPDATE cws_companies SET trial_enabled=1,trial_starts_at=datetime('now','-1 day'),trial_ends_at=datetime('now','+10 days') WHERE id='acme'`);
  if (r06) {
    board(sql);
    publish(sql,1,undefined);
    delivery(sql,1,'legacy');
    sql.exec(`INSERT INTO cws_personal_work_records(company_id,employee_email,assignment_id,project_id,request_id,kind,minutes,note,work_fingerprint)
      VALUES('acme','staff@example.test','N03','P-26041','record','hours',60,'Synthetic','fingerprint')`);
  }
}

for (const r06 of [false,true]) test('persistent upgrade from '+(r06?'R06 with 9103':'main through 0020')+' preserves old records and never replays notifications', async t => {
  const temp = mkdtempSync(join(tmpdir(),'cws-planning-upgrade-'));
  const filename = join(temp,'fixture.sqlite');
  let db = new D1Sqlite({filename});
  const reopen = () => { db.close(); db = new D1Sqlite({filename}); };
  const clean = new D1Sqlite();
  t.after(() => { db.close(); clean.close(); rmSync(temp,{recursive:true,force:true}); });
  t.mock.method(globalThis,'fetch',async () => { throw new Error('No external transport in this test'); });
  const historical = migrations.filter(name => r06 ? !additions.includes(name) && (name<'0035' || name==='9103_personal_work_records.sql') : name<'0021');
  apply(db.sqlite,historical);
  await seed(db,r06);
  check(db.sqlite);
  const old = snapshot(db.sqlite);
  t.diagnostic('Historic migrations '+historical.length+', tables '+old.length+', rows '+old.reduce((n,x)=>n+x.rows.length,0));
  reopen();
  const added = apply(db.sqlite,migrations);
  assert.deepEqual(added, migrations.filter(name=>!historical.includes(name)));
  for (const file of additions) assert.ok(added.includes(file));
  verifySnapshot(db.sqlite,old);
  check(db.sqlite);
  apply(clean.sqlite,migrations);
  assert.deepEqual(schema(db.sqlite),schema(clean.sqlite));
  t.diagnostic('Applied '+added.length+' new migrations. Schema objects '+schema(db.sqlite).length);
  for (const id of ['acme','other']) {
    const restored = await readActiveState(scopedDatabase(db,id),{recover:false});
    assert.equal(restored.version,2);
    assert.equal(restored.state.company.name,id);
    assert.equal(restored.state.planningAssignments.length,5);
    assert.deepEqual(db.sqlite.prepare("SELECT sequence_no FROM app_revisions WHERE tenant_id=? ORDER BY sequence_no").all(id).map(r=>r.sequence_no), [1,2]);
  }
  const queue = () => db.sqlite.prepare('SELECT * FROM cws_service_mail ORDER BY id').all();
  assert.equal(db.sqlite.prepare('SELECT COUNT(*) n FROM cws_service_mail_switch').get().n,0);
  assert.deepEqual(queue(),[]);
  if (!r06) { board(db.sqlite); publish(db.sqlite,1,undefined); delivery(db.sqlite,1,'legacy'); }
  assert.throws(()=>delivery(db.sqlite,1,'s~legacy'),/PLANBOARD_SCOPE_MISMATCH/);
  for (const [i,scope] of ['visible','period','cells-v1'].entries()) {
    publish(db.sqlite,i+2,scope);
    assert.throws(()=>delivery(db.sqlite,i+2,'wrong'+i),/PLANBOARD_SCOPE_MISMATCH/);
    delivery(db.sqlite,i+2,'s~new'+i);
  }
  assert.equal(db.sqlite.prepare("SELECT COUNT(*) n FROM cws_planboard_deliveries WHERE mail_status='not_requested'").get().n,4);
  db.sqlite.exec('INSERT INTO cws_service_mail_switch(id) VALUES(1)');
  assert.deepEqual(queue(),[]);
  const change = () => db.sqlite.exec("UPDATE cws_memberships SET role='planner' WHERE company_id='acme' AND email='staff@example.test'");
  change();
  assert.deepEqual(queue().map(r=>r.kind),['permissions']);
  const pending = snapshot(db.sqlite);
  reopen();
  assert.deepEqual(apply(db.sqlite,migrations),[]);
  for (const name of additions) db.sqlite.exec(source(name));
  change();
  verifySnapshot(db.sqlite,pending);
  assert.equal(db.sqlite.prepare('SELECT COUNT(*) n FROM cws_eligible_service_mail').get().n,1);
  const sink = [];
  const tick = () => worker.scheduled({}, { DB:db, CWS_APP_URL:'https://planning-cop.pages.dev',
    EMAIL:{send:async item=>{ sink.push(item.to); return {messageId:'synthetic-local-only'}; }} });
  await Promise.all([tick(),tick()]);
  assert.deepEqual(sink,['staff@example.test']);
  const sent = snapshot(db.sqlite);
  reopen();
  assert.deepEqual(apply(db.sqlite,migrations),[]);
  for (const name of additions) db.sqlite.exec(source(name));
  change();
  await tick();
  verifySnapshot(db.sqlite,sent);
  assert.deepEqual(sink,['staff@example.test']);
  assert.deepEqual(queue().map(r=>[r.status,r.attempts]),[['sent',1]]);
  assert.equal(db.sqlite.prepare('SELECT COUNT(*) n FROM _cws_migrations').get().n,migrations.length);
  assert.deepEqual(schema(db.sqlite),schema(clean.sqlite));
  check(db.sqlite);
});
