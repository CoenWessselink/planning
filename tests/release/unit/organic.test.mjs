import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {keepLanding,LANDING_KEY,CONSENT_KEY,templateDownload} from '../../../assets/website/analytics.js';
import {publicLanding} from '../../../functions/api/_organic.js';
import {onRequestPost} from '../../../functions/api/billing/draft.js';
import {hash} from '../../../functions/api/_billing.js';

const load=p=>readFileSync(new URL('../../../'+p,import.meta.url),'utf8');
const host='https://www.cws-planning.com',path='/de/voor-wie/logistiek/';
const storage=()=>{
 const data=new Map();
 return {getItem:k=>data.get(k)||null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)};
};
const win=()=>({sessionStorage:storage(),localStorage:storage(),location:new URL(host+path+'?ignore=1#private')});
test('Google first landing, session-only, both consent checks and withdrawal',()=>{
 const w=win(),remember=()=>keepLanding(w,'https://www.google.de/',host+path,true);
 const code=load('assets/website/site.js').match(/function consentedLanding\(\)\{[\s\S]+?\n      \}/)[0];
 const poll=()=>runInNewContext(code+';consentedLanding()',w);
 remember();assert.equal(w.sessionStorage.getItem(LANDING_KEY),null);
 w.localStorage.setItem(CONSENT_KEY,JSON.stringify({value:'granted',at:Date.now()-1}));remember();
 assert.equal(poll().landing,path);assert.equal(poll().consent,true);
 w.location=new URL(host+'/');keepLanding(w,'https://google.com/',host+'/',true);assert.equal(poll().landing,path);
 assert(!w.sessionStorage.getItem(LANDING_KEY).includes('private'));
 w.localStorage.setItem(CONSENT_KEY,JSON.stringify({value:'denied',at:Date.now()}));
 assert.equal(poll(),undefined);assert.equal(w.sessionStorage.getItem(LANDING_KEY),null);
});
test('no campaign traffic or unknown sources, downloads use only static vocabulary',()=>{
 for(const [ref,q]of [['https://google.de.attacker.invalid/',''],['https://google.nl/','?gclid=ad'],['https://google.com/','?utm_medium=cpc'],['','']]){
  const w=win();w.location=new URL(host+path+q);
  w.localStorage.setItem(CONSENT_KEY,JSON.stringify({value:'granted',at:Date.now()}));
  keepLanding(w,ref,host+path,true);assert.equal(w.sessionStorage.getItem(LANDING_KEY),null);
 }
 assert.deepEqual(templateDownload('/downloads/events-de.xlsx?private',host),{cws_template:'events',cws_format:'xlsx',cws_template_language:'de'});
 for(const url of ['https://other.invalid/downloads/events-nl.xlsx','/downloads/other-en.xlsx','/downloads/events-de.pdf'])assert.equal(templateDownload(url,host),null);
 for(const p of ['/betalen/','/en/inloggen/','/unknown/',path+'?x',path+'#id',null])assert.equal(publicLanding(p),null);
});
function database(){
 const sql=new DatabaseSync(':memory:');
 sql.exec("CREATE TABLE cws_billing_orders(id, company_id, request_key, created_by, mode, status, paid_at, total_cents, refunded_cents, chargeback_cents); CREATE TABLE cws_companies(id,status); CREATE TABLE cws_memberships(company_id,email,role,active); CREATE TABLE cws_billing_invoices(order_id,id,kind); CREATE TABLE cws_billing_invoice_mail(invoice_id,status);");
 const schema=load('scripts/growth/r11/organic.sql');sql.exec(schema);sql.exec(schema);
 const db={prepare(text){
   const statement=sql.prepare(text);let args=[];
   return {bind(...values){args=values;return this;},first(){return statement.get(...args)},run(){statement.run(...args)}};
 },batch(list){sql.exec('BEGIN');try{for(const s of list)s.run();sql.exec('COMMIT')}catch(e){sql.exec('ROLLBACK');throw e}}};
 return {sql,db};
}
test('real receipt handler, atomic SQL deduplication, live payments only, unavailable statistics cannot block checkout',async()=>{
 const {sql,db}=database();
 const counts=()=>sql.prepare(load('scripts/growth/r11/report.sql')).all().reduce((n,r)=>n+r.purchases,0);
 const organic={consent:true,landing:path};
 const make=async(n)=>{
   const receipt=String(n).padStart(64,'0'),key='guest-'+await hash('planning:payment:'+receipt),company='co_pay_'+key.slice(6,38);
   sql.prepare("INSERT INTO cws_billing_orders VALUES(?,?,?,'owner','live','paid',datetime('now'),59900,0,0)").run(n,company,key);
   sql.prepare("INSERT INTO cws_companies VALUES(?,'active')").run(company);
   sql.prepare("INSERT INTO cws_memberships VALUES(?,'owner','admin',1)").run(company);
   return async(signal=organic)=>{
    const tasks=[];
    const request=new Request(host+'/api/billing/draft',{method:'POST',headers:{Origin:host,'Content-Type':'application/json'},body:JSON.stringify({action:'receipt',receipt,organic:signal})});
    const response=await onRequestPost({request,env:{DB:db},waitUntil:promise=>tasks.push(promise)});
    await Promise.all(tasks);return (await response.json()).status;
   };
 };
 const one=await make(1);
 assert.equal(await one({consent:false,landing:path}),'paid');assert.equal(counts(),0);
 await one({consent:true,landing:'/betalen/'});assert.equal(counts(),0);
 assert.equal(await one(),'paid');await one({consent:true,landing:'/'});assert.equal(counts(),1);
 const two=await make(2);await two();assert.equal(counts(),2);
 sql.exec("UPDATE cws_billing_orders SET paid_at=datetime('now','-2 days') WHERE id=1; UPDATE cws_organic_seen SET expires_at=0");
 await one();assert.equal(counts(),2);
 for(const [i,set] of ["mode='test'","status='pending'","refunded_cents=100","chargeback_cents=1","paid_at=NULL"].entries()){
   const check=await make(3+i);sql.exec('UPDATE cws_billing_orders SET '+set+' WHERE id='+(3+i));await check();assert.equal(counts(),2);
 }
 sql.exec('DROP TABLE cws_organic_seen');const last=await make(12);assert.equal(await last(),'paid');
 sql.close();
});
