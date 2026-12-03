import test from 'node:test';
import assert from 'node:assert/strict';
import { createMigratedDb } from '../helpers/d1-sqlite.mjs';
import { makeContext, makeRequest, jsonBody } from '../helpers/context.mjs';
import { provisionCompany, scopedDatabase } from '../../../functions/api/_tenancy.js';
import { DEFAULT_STATE_JSON, writeAudit } from '../../../functions/api/_shared.js';
import { readActiveState, writeStateCAS } from '../../../functions/api/_state_storage.js';
import { stateDifferences } from '../../../functions/api/_state_diff.js';
import * as recovery from '../../../functions/api/recovery.js';
import * as stateApi from '../../../functions/api/state.js';
import * as audit from '../../../functions/api/audit.js';

async function fixture(t){
  const db=createMigratedDb();t.after(()=>db.close());
  // Recovery and audit remain internal development modules. Exercise their
  // complete transactional behavior in the internal workspace.
  await db.prepare("UPDATE cws_companies SET name='Bedrijf A',contact_email='a@example.test' WHERE id='internal'").run();
  await db.prepare("INSERT INTO app_users(email,display_name,role,active) VALUES('a@example.test','A','admin',1)").run();
  await provisionCompany(db,{id:'restore_b',name:'Bedrijf B',ownerEmail:'b@example.test',status:'active'});
  function ctx(path,{company='internal',email=company==='restore_b'?'b@example.test':'a@example.test',...options}={}){return makeContext(db,makeRequest('http://127.0.0.1'+path,{...options,email,headers:{Cookie:'cws_company='+company,'X-CWS-Company':company,...options.headers}}));}
  const state=JSON.parse(DEFAULT_STATE_JSON);state.projects={order:['P'],byId:{P:{id:'P',name:'Oorspronkelijk',nr:'R06',needHours:80,status:'In te plannen',deptHours:{D:80}}},deptHours:[]};state.settings.tables.departments=[{id:'D',name:'Productie'}];
  await writeStateCAS(scopedDatabase(db,'internal'),{state,baseVersion:1,email:'a@example.test'});
  state.projects.byId.P.name='Aangepast';state.projects.byId.P.needHours=88;state.settings.tables.departments[0].name='Werkplaats';
  const saved=await stateApi.onRequestPut(ctx('/api/state',{method:'PUT',body:{state,baseVersion:2}}));assert.equal(saved.status,200,await saved.text());
  return{db,ctx,state,async backup(){return jsonBody(await recovery.onRequestPost(ctx('/api/recovery',{method:'POST',body:{action:'export'}})));}};
}
test('R06 recovery lists company-wide planning versions and compares exact old/new fields',async t=>{
  const f=await fixture(t);const list=await jsonBody(await recovery.onRequestGet(f.ctx('/api/recovery')));
  assert.equal(list.companyId,'internal');assert.equal(list.currentVersion,3);assert.deepEqual(list.items.map(x=>x.version),[3,2,1]);
  const preview=await jsonBody(await recovery.onRequestGet(f.ctx('/api/recovery?version=2')));
  assert.equal(preview.confirmation,'HERSTEL BEDRIJF A');assert.equal(preview.after.projects,1);assert.equal(preview.after.departments,1);
  const hours=preview.changes.find(x=>x.path==='projects.byId.P.needHours');assert.equal(hours.oldValue,88);assert.equal(hours.newValue,80);
  assert.ok(preview.changes.some(x=>x.path==='settings.tables.departments.D.name'&&x.newValue==='Productie'));
  assert.equal((await recovery.onRequestGet(f.ctx('/api/recovery?version=2',{company:'restore_b'}))).status,403);
});
test('R06 recovery requires exact confirmation, review and a fresh export receipt before CAS restore',async t=>{
  const f=await fixture(t),body={action:'restore',version:2,baseVersion:3,confirm:'HERSTEL BEDRIJF A',reviewed:true};
  let r=await recovery.onRequestPost(f.ctx('/api/recovery',{method:'POST',body}));assert.equal(r.status,409);assert.equal((await jsonBody(r)).code,'RECOVERY_EXPORT_REQUIRED');
  const backup=await f.backup();assert.equal(backup.export.state.projects.byId.P.needHours,88);assert.equal(backup.version,3);
  r=await recovery.onRequestPost(f.ctx('/api/recovery',{method:'POST',body:{...body,exportId:backup.exportId,confirm:'HERSTEL'}}));assert.equal(r.status,400);
  const members=await f.db.prepare('SELECT * FROM cws_memberships ORDER BY company_id,email').all();
  r=await recovery.onRequestPost(f.ctx('/api/recovery',{method:'POST',body:{...body,exportId:backup.exportId}}));assert.equal(r.status,200,await r.text());
  const current=await readActiveState(scopedDatabase(f.db,'internal'));assert.equal(current.version,4);assert.equal(current.state.projects.byId.P.needHours,80);assert.equal(current.state.settings.tables.departments[0].name,'Productie');
  assert.deepEqual(JSON.parse(JSON.stringify((await f.db.prepare('SELECT company_id,email,role,active FROM cws_memberships ORDER BY company_id,email').all()).results)),members.results.map(({company_id,email,role,active})=>({company_id,email,role,active})));
  assert.equal((await readActiveState(scopedDatabase(f.db,'restore_b'))).version,1);
  assert.ok((await f.db.prepare("SELECT action FROM audit_log WHERE tenant_id='internal' AND action='company_planning_restored'").first()));
  assert.equal((await recovery.onRequestPost(f.ctx('/api/recovery',{method:'POST',body:{...body,exportId:backup.exportId}}))).status,409);
});
test('R06 stale, wrong-actor and cross-company recovery receipts cannot overwrite planning',async t=>{
  const f=await fixture(t),backup=await f.backup();
  await f.db.prepare("INSERT INTO cws_memberships(company_id,email,role,active) VALUES('internal','other@example.test','admin',1)").run();
  const body={action:'restore',version:2,baseVersion:3,confirm:'HERSTEL BEDRIJF A',reviewed:true,exportId:backup.exportId};
  let r=await recovery.onRequestPost(f.ctx('/api/recovery',{method:'POST',email:'other@example.test',body}));assert.equal(r.status,409);assert.equal((await jsonBody(r)).code,'RECOVERY_EXPORT_REQUIRED');
  await writeStateCAS(scopedDatabase(f.db,'internal'),{state:f.state,baseVersion:3,email:'a@example.test'});
  r=await recovery.onRequestPost(f.ctx('/api/recovery',{method:'POST',body}));assert.equal(r.status,409);assert.equal((await jsonBody(r)).code,'STATE_VERSION_CONFLICT');
  r=await recovery.onRequestPost(f.ctx('/api/recovery',{company:'restore_b',method:'POST',body:{...body,confirm:'HERSTEL BEDRIJF B',baseVersion:1}}));assert.equal(r.status,403);assert.equal((await jsonBody(r)).code,'MODULE_NOT_AVAILABLE');
  assert.equal((await readActiveState(scopedDatabase(f.db,'internal'))).state.projects.byId.P.needHours,88);
});
test('R06 audit stores meaningful old/new fields and filters/paginates only the selected company',async t=>{
  const f=await fixture(t),scoped=scopedDatabase(f.db,'internal');
  const stored=await f.db.prepare("SELECT metadata_json FROM audit_log WHERE tenant_id='internal' AND action='state_saved' ORDER BY id DESC LIMIT 1").first();
  const meta=JSON.parse(stored.metadata_json);assert.equal(meta.role,'admin');assert.ok(meta.changes.some(c=>c.oldValue===80&&c.newValue===88&&c.projectId==='P'));
  for(let i=0;i<5;i++)await writeAudit(scoped,'a@example.test','project_updated',{projectId:'P',label:'100% product '+i},'project','P');
  await writeAudit(scopedDatabase(f.db,'restore_b'),'b@example.test','project_updated',{private:'secret other company'},'project','B');
  const first=await jsonBody(await audit.onRequestGet(f.ctx('/api/audit?q=100%25&limit=2')));assert.equal(first.items.length,2);assert.equal(first.hasMore,true);
  const second=await jsonBody(await audit.onRequestGet(f.ctx('/api/audit?q=100%25&limit=2&cursor='+first.nextCursor)));assert.equal(second.items.length,2);assert.ok(second.items.every(r=>!first.items.some(x=>x.id===r.id)));
  const denied=await jsonBody(await audit.onRequestGet(f.ctx('/api/audit?q=secret')));assert.equal(denied.items.length,0);
  const action=await jsonBody(await audit.onRequestGet(f.ctx('/api/audit?action=state_saved')));assert.equal(action.items.length,1);
  assert.equal((await audit.onRequestGet(f.ctx('/api/audit?from=invalid'))).status,400);
});
test('R06 difference preview includes reordered tasks and bounds long audit values without inventing fields',()=>{
  const before={ganttV2:{byProject:{P:{rows:[{id:'T1',name:'One'},{id:'T2',name:'Two'}]}}}},after=structuredClone(before);after.ganttV2.byProject.P.rows.reverse();
  const diff=stateDifferences(before,after);assert.equal(diff.totalChanges,1);assert.equal(diff.changes[0].field,'Volgorde');assert.deepEqual(diff.changes[0].oldValue,['T1','T2']);assert.deepEqual(diff.changes[0].newValue,['T2','T1']);
  const large=stateDifferences({projects:{byId:{P:{name:'a'.repeat(5000)}}}},{projects:{byId:{P:{name:'b'.repeat(5000)}}}});assert.equal(large.changes[0].valueTruncated,true);assert.ok(JSON.stringify(large).length<16000);
});

test('R06 recovery receipt and audit failures roll back the planning commit as one transaction',async t=>{
  for(const sqlPattern of [/INSERT INTO cws_recovery_exports/,/INSERT INTO audit_log/])await t.test(String(sqlPattern),async t=>{
    const f=await fixture(t),backup=await f.backup(),originalRun=f.db._runBound.bind(f.db);
    f.db._runBound=statement=>{if(sqlPattern.test(statement.sql))throw new Error('INJECTED_RECOVERY_METADATA_FAILURE');return originalRun(statement);};
    const r=await recovery.onRequestPost(f.ctx('/api/recovery',{method:'POST',body:{action:'restore',version:2,baseVersion:3,confirm:'HERSTEL BEDRIJF A',reviewed:true,exportId:backup.exportId}}));
    assert.equal(r.status,500);
    f.db._runBound=originalRun;
    const current=await readActiveState(scopedDatabase(f.db,'internal'));assert.equal(current.version,3);assert.equal(current.state.projects.byId.P.needHours,88);
    assert.equal((await f.db.prepare('SELECT used_at FROM cws_recovery_exports WHERE id=?').bind(backup.exportId).first()).used_at,null);
    assert.equal(await f.db.prepare("SELECT id FROM audit_log WHERE tenant_id='internal' AND action='company_planning_restored'").first(),null);
    assert.equal(await f.db.prepare("SELECT version FROM app_state_commits WHERE tenant_id='internal' AND version=4").first(),null);
  });
});

test('R06 a writer winning immediately before recovery batch cannot consume its export or create false history',async t=>{
  const f=await fixture(t),backup=await f.backup(),originalBatch=f.db.batch.bind(f.db);
  let injected=false;
  f.db.batch=async statements=>{
    if(!injected&&statements.some(s=>/INSERT INTO cws_recovery_exports/.test(s.sql))){
      injected=true;const newer=structuredClone(f.state);newer.projects.byId.P.name='Concurrent behouden';
      await writeStateCAS(scopedDatabase(f.db,'internal'),{state:newer,baseVersion:3,email:'a@example.test'});
    }
    return originalBatch(statements);
  };
  const r=await recovery.onRequestPost(f.ctx('/api/recovery',{method:'POST',body:{action:'restore',version:2,baseVersion:3,confirm:'HERSTEL BEDRIJF A',reviewed:true,exportId:backup.exportId}}));
  assert.equal(r.status,409);
  const current=await readActiveState(scopedDatabase(f.db,'internal'));assert.equal(current.version,4);assert.equal(current.state.projects.byId.P.name,'Concurrent behouden');
  assert.equal((await f.db.prepare('SELECT used_at FROM cws_recovery_exports WHERE id=?').bind(backup.exportId).first()).used_at,null);
  assert.equal(await f.db.prepare("SELECT id FROM audit_log WHERE tenant_id='internal' AND action='company_planning_restored'").first(),null);
});

test('R06 receipt expiry cleanup immediately before the batch prevents every restoration write',async t=>{
  const f=await fixture(t),backup=await f.backup(),originalBatch=f.db.batch.bind(f.db);
  let injected=false;
  f.db.batch=async statements=>{
    if(!injected&&statements.some(s=>/ON CONFLICT\(id\) DO UPDATE SET used_at/.test(s.sql))){
      injected=true;
      await f.db.prepare('UPDATE cws_recovery_exports SET expires_at=? WHERE id=?').bind('2000-01-01T00:00:00.000Z',backup.exportId).run();
      const cleanup=await recovery.onRequestPost(f.ctx('/api/recovery',{method:'POST',body:{action:'export'}}));assert.equal(cleanup.status,200);
    }
    return originalBatch(statements);
  };
  const r=await recovery.onRequestPost(f.ctx('/api/recovery',{method:'POST',body:{action:'restore',version:2,baseVersion:3,confirm:'HERSTEL BEDRIJF A',reviewed:true,exportId:backup.exportId}}));
  assert.equal(r.status,409);assert.equal((await jsonBody(r)).code,'RECOVERY_EXPORT_REQUIRED');
  const current=await readActiveState(scopedDatabase(f.db,'internal'));assert.equal(current.version,3);assert.equal(current.state.projects.byId.P.name,'Aangepast');
  assert.equal(await f.db.prepare("SELECT id FROM audit_log WHERE tenant_id='internal' AND action='company_planning_restored'").first(),null);
  assert.equal(await f.db.prepare("SELECT version FROM app_state_commits WHERE tenant_id='internal' AND version=4").first(),null);
});
