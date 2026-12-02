import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import test from 'node:test';
import { D1Sqlite } from '../helpers/d1-sqlite.mjs';
import { provisionCompany } from '../../../functions/api/_tenancy.js';

const directory=new URL('../../../migrations/',import.meta.url);
const migration=readFileSync(new URL('0012_annual_recurring.sql',directory),'utf8');
function previousDatabase(t){
  const db=new D1Sqlite();t.after(()=>db.close());
  for(const name of readdirSync(directory).filter(name=>/^\d+.*\.sql$/.test(name)&&name<'0012_').sort())db.sqlite.exec(readFileSync(new URL(name,directory),'utf8'));
  return db;
}
function applyAnnual(db){
  // D1 applies a migration transactionally with foreign keys enabled.
  db.sqlite.exec('BEGIN IMMEDIATE');
  try{db.sqlite.exec(migration);db.sqlite.exec('COMMIT');}
  catch(error){db.sqlite.exec('ROLLBACK');throw error;}
}
function tables(db){return db.sqlite.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name").all().map(row=>row.name);}
function rows(db,table){return db.sqlite.prepare('SELECT * FROM '+table).all().map(row=>({...row}));}

test('annual migration preserves every historical row, foreign key and index while converting only disabled built-ins',async t=>{
  const db=previousDatabase(t);
  await provisionCompany(db,{id:'history_company',name:'Historisch bedrijf',ownerEmail:'owner@example.test'});
  db.sqlite.exec(`UPDATE cws_companies SET status='paused',seat_limit=17,plan_key='legacy',billing_status='canceled',billing_access_until='2027-12-01T10:00:00.000Z' WHERE id='history_company';
    UPDATE cws_billing_plans SET amount_cents=5900 WHERE id='standard-month';
    UPDATE cws_billing_plans SET amount_cents=59900,seat_limit=5 WHERE id='standard-year';
    INSERT INTO cws_billing_plans(id,name,interval,payment_type,amount_cents,seat_limit,enabled) VALUES
      ('custom-live','Klantcontract','month','recurring',12345,27,1),('custom-disabled','Oud jaar','year','oneoff',67890,10,0);
    INSERT INTO cws_billing_customers(company_id,mode,provider_customer_id) VALUES('history_company','live','cst_history001');`);
  const insert=db.sqlite.prepare(`INSERT INTO cws_billing_orders(id,company_id,created_by,plan_id,plan_snapshot_json,seller_snapshot_json,billing_json,currency,amount_cents,tax_cents,total_cents,tax_rate_bps,mode,request_key,request_fingerprint,method,sequence_type,terms_version,consent_at,provider_customer_id,payment_id,status,paid_at,access_until)
    VALUES(?,'history_company','owner@example.test',?,?,'{"legalName":"Original seller"}','{"name":"Original buyer"}','EUR',10000,2100,12100,2100,'live',?,'history-fingerprint','ideal',?,'original-terms','2026-01-01T00:00:00Z','cst_history001',?,'paid','2026-01-01T00:00:00Z','2027-01-01T00:00:00Z')`);
  insert.run('history_year','standard-year','{"id":"standard-year","interval":"year","paymentType":"oneoff","seatLimit":10}','history-year-request','oneoff','tr_historyyear');
  insert.run('history_month','standard-month','{"id":"standard-month","interval":"month","paymentType":"recurring","seatLimit":10}','history-month-request','first','tr_historymonth');
  db.sqlite.exec(`INSERT INTO cws_billing_subscriptions(id,company_id,mode,plan_id,plan_snapshot_json,seller_snapshot_json,billing_json,provider_customer_id,provider_subscription_id,status,first_order_id,access_until,canceled_at)
      SELECT 'sub_history001',company_id,mode,plan_id,plan_snapshot_json,seller_snapshot_json,billing_json,provider_customer_id,'sub_remote001','canceled',id,access_until,'2026-02-01' FROM cws_billing_orders WHERE id='history_month';
    INSERT INTO cws_billing_invoices(company_id,order_id,kind,mode,source_key,amount_cents,tax_cents,total_cents,snapshot_json)
      VALUES('history_company','history_year','invoice','live','payment:tr_historyyear',10000,2100,12100,'{"paidAt":"2026-01-01T00:00:00Z","accessUntil":"2027-01-01T00:00:00Z","planName":"Historical oneoff"}');
    INSERT INTO cws_billing_invoices(company_id,order_id,kind,mode,source_key,amount_cents,tax_cents,total_cents,snapshot_json)
      VALUES('history_company','history_year','credit','live','refund:tr_historyyear:121',-100,-21,-121,'{"kind":"credit","originalInvoice":1}');
    INSERT INTO cws_billing_attempts(order_id,attempt_no,company_id,mode,payment_id,status,method,billing_json)
      VALUES('history_month',1,'history_company','live','tr_oldattempt01','failed','ideal','{"name":"Original buyer"}');
    UPDATE cws_billing_orders SET attempt_no=2 WHERE id='history_month';
    INSERT INTO cws_billing_profiles(company_id,billing_json,updated_by) VALUES('history_company','{"name":"Current buyer"}','owner@example.test');
    INSERT INTO cws_billing_events(company_id,order_id,event_type,metadata_json) VALUES('history_company','history_year','historical_payment','{"immutable":true}');`);
  const before=Object.fromEntries(tables(db).map(table=>[table,rows(db,table)]));
  const keys=Object.fromEntries(tables(db).map(table=>[table,db.sqlite.prepare('PRAGMA foreign_key_list('+table+')').all()]));
  const indexes=db.sqlite.prepare("SELECT name,sql FROM sqlite_master WHERE type='index' AND sql IS NOT NULL ORDER BY name").all();
  assert.throws(()=>db.sqlite.exec("UPDATE cws_billing_plans SET payment_type='recurring' WHERE id='standard-year'"),/CHECK/);
  applyAnnual(db);
  for(const table of tables(db)){
    const actual=rows(db,table);
    if(table==='cws_billing_plans')continue;
    if(table==='cws_billing_orders')for(const row of actual){assert.equal(row.access_from,null);assert.equal(row.provider_created_at,null);delete row.access_from;delete row.provider_created_at;}
    assert.deepEqual(actual,before[table],table+' retains all data');
    assert.deepEqual(db.sqlite.prepare('PRAGMA foreign_key_list('+table+')').all(),keys[table]);
  }
  assert.deepEqual(db.sqlite.prepare("SELECT name,sql FROM sqlite_master WHERE type='index' AND sql IS NOT NULL ORDER BY name").all(),indexes);
  assert.deepEqual(db.sqlite.prepare('PRAGMA foreign_key_check').all(),[]);
  assert.equal(db.sqlite.prepare('PRAGMA foreign_keys').get().foreign_keys,1);
  const plans=rows(db,'cws_billing_plans');
  for(const id of ['standard-month','standard-year']){const plan=plans.find(p=>p.id===id);assert.equal(plan.seat_limit,5);assert.equal(plan.payment_type,'recurring');assert.equal(plan.enabled,0);assert.equal(plan.amount_cents,id==='standard-year'?59900:5900);}
  for(const id of ['custom-live','custom-disabled'])assert.deepEqual(plans.find(p=>p.id===id),before.cws_billing_plans.find(p=>p.id===id));
  assert.throws(()=>db.sqlite.exec("DELETE FROM cws_billing_orders WHERE id='history_month'"),/FOREIGN KEY/);
  assert.throws(()=>db.sqlite.exec("DELETE FROM cws_companies WHERE id='history_company'"),/FOREIGN KEY/);
});

test('migration leaves enabled offers and customized disabled built-ins untouched; new plans default to five seats',t=>{
  const db=previousDatabase(t);
  db.sqlite.exec("UPDATE cws_billing_plans SET enabled=1,amount_cents=12300 WHERE id='standard-year'; UPDATE cws_billing_plans SET seat_limit=23 WHERE id='standard-month'");
  const before=rows(db,'cws_billing_plans');
  applyAnnual(db);
  assert.deepEqual(rows(db,'cws_billing_plans'),before);
  db.sqlite.exec("INSERT INTO cws_billing_plans(id,name,interval,payment_type) VALUES('new-annual','Nieuw jaar','year','recurring')");
  assert.equal(db.sqlite.prepare("SELECT seat_limit FROM cws_billing_plans WHERE id='new-annual'").get().seat_limit,5);
  for(const change of ["interval='quarter'","payment_type='manual'","amount_cents=0","seat_limit=0","enabled=2"]){assert.throws(()=>db.sqlite.exec("UPDATE cws_billing_plans SET "+change+" WHERE id='new-annual'"),/CHECK/);}
  assert.deepEqual(db.sqlite.prepare('PRAGMA foreign_key_check').all(),[]);
});
