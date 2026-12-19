import {verifyRequiredSchema} from './_shared.js';
import {sha256Hex} from './_state_storage.js';

// Fixed public probes only: no user-provided URL, cookies, credentials or redirects.
export const MONITOR_TARGETS=Object.freeze([
 {id:'website',url:'https://www.cws-planning.com/',format:'html'},
 {id:'catalog',url:'https://www.cws-planning.com/api/billing/catalog',format:'catalog'},
 {id:'demo-entry',url:'https://cws-planning-demo.pages.dev/app/',format:'gateway'},
 {id:'app-entry',url:'https://app.cws-planning.com/app/',format:'gateway'},
]);
const INTERVAL=15*60*1000,MAX_BYTES=256000;
async function probe(target,fetcher){
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),8000),started=Date.now();
 try{
  const r=await fetcher(target.url,{method:'GET',redirect:'manual',signal:controller.signal,headers:{Accept:target.format==='catalog'?'application/json':'text/html'}});
  let status='fail',detail='unexpected-http';
  if(target.format==='gateway'&&[301,302,303,307,308].includes(r.status)){
   const location=new URL(r.headers.get('Location')||'',target.url);
   // The anonymous demo gateway returns to the application form. The old
   // Access chooser and a publicly served HTML shell both require attention.
   status=target.id==='app-entry'
     ? (location.href==='https://www.cws-planning.com/inloggen/'?'pass':'fail')
     : (r.status===303&&location.href==='https://www.cws-planning.com/demo/aanvragen/?reason=session'?'pass':'fail');
   detail=status==='pass'?'gateway-redirect-only':'unexpected-redirect';
  }else if(r.status===200 && target.format!=='gateway'){
   const declared=Number(r.headers.get('Content-Length')||0);if(declared>MAX_BYTES){await r.body?.cancel();return {id:target.id,status:'fail',httpStatus:r.status,detail:'response-too-large',durationMs:Date.now()-started};}
   const reader=r.body?.getReader(),decoder=new TextDecoder();let raw='',size=0;
   if(reader)try{for(;;){const part=await reader.read();if(part.done)break;size+=part.value.byteLength;if(size>MAX_BYTES){await reader.cancel();throw Error('response-too-large');}raw+=decoder.decode(part.value,{stream:true});}raw+=decoder.decode();}finally{reader.releaseLock();}
   if(target.format==='catalog'){try{const data=JSON.parse(raw);status=data.ok===true&&data.checkoutAvailable===true&&data.mode==='live'&&Array.isArray(data.plans)&&data.plans.length>0?'pass':'fail';detail='public-catalog-response';}catch{detail='invalid-catalog';}}
   else{status=/<(?:!doctype\s+html|html)\b/i.test(raw)&&/CWS\s*Planning/i.test(raw)?'pass':'fail';detail='public-website-html';}
  }else await r.body?.cancel();
  return {id:target.id,status,httpStatus:r.status,detail,durationMs:Math.max(0,Date.now()-started)};
 }catch{return {id:target.id,status:'fail',httpStatus:null,detail:'probe-failed',durationMs:Math.max(0,Date.now()-started)};}
 finally{clearTimeout(timer);}
}
async function count(db,sql){return Number((await db.prepare(sql).first())?.n||0);}
export async function collectOperationsObservation(db,{fetcher=globalThis.fetch,now=Date.now()}={}){
 const checkedAt=new Date(now).toISOString(),providerMeasurements=[],schema=await verifyRequiredSchema(db),checks=[{id:'database-schema',status:schema.ok?'pass':'fail',missingChecks:schema.errors.length}];
 checks.push(...await Promise.all(MONITOR_TARGETS.map(t=>probe(t,fetcher))));
 if(schema.ok){
  const metadata=await db.prepare('SELECT 1 AS online').all(),storageBytes=Number(metadata.meta?.size_after);
  if(Number.isSafeInteger(storageBytes)&&storageBytes>0)providerMeasurements.push({service:'D1',resource:'cws-planning-intern',metrics:{storageBytes},measurementPeriod:null,cost:null});
  const failures=await count(db,"SELECT (SELECT COUNT(*) FROM cws_billing_orders WHERE mode='live' AND (status='failed' OR fulfillment_status='review_required'))+(SELECT COUNT(*) FROM cws_billing_subscriptions WHERE mode='live' AND status IN('past_due','suspended')) AS n");
  const mail=await count(db,"SELECT (SELECT COUNT(*) FROM cws_service_mail WHERE status IN('failed','not_configured'))+(SELECT COUNT(*) FROM cws_billing_invoice_mail WHERE mode='live' AND status IN('failed','not_configured'))+(SELECT COUNT(*) FROM cws_invitations WHERE status='pending' AND delivery_status IN('failed','not_configured','uncertain'))+(SELECT COUNT(*) FROM cws_board_invitations WHERE status='pending' AND delivery_status IN('failed','not_configured','uncertain'))+(SELECT COUNT(*) FROM cws_revision_dispatch WHERE notify=1 AND mail_status IN('failed','not_configured'))+(SELECT COUNT(*) FROM cws_planboard_deliveries WHERE notify=1 AND mail_status IN('failed','not_configured','uncertain')) AS n");
  checks.push({id:'live-payment-attention',status:failures?'fail':'pass',count:failures},{id:'outgoing-mail-attention',status:mail?'fail':'pass',count:mail});
  for(const [kind,days]of [['backup',7],['restore',90]]){const row=await db.prepare("SELECT checked_at,outcome FROM cws_platform_evidence WHERE kind=? AND (kind<>'restore' OR json_extract(summary_json,'$.restoreScope')='isolated-full-database' OR (outcome<>'pass' AND json_extract(summary_json,'$.restoreScope') IS NULL)) ORDER BY checked_at DESC,recorded_at DESC,id DESC LIMIT 1").bind(kind).first();checks.push({id:kind+'-evidence',status:!row?'unknown':row.outcome!=='pass'||now-Date.parse(row.checked_at)>days*86400000?'fail':'pass',lastCheckedAt:row?.checked_at||null,reviewIntervalDays:days});}
 }
 const failed=checks.filter(c=>c.status==='fail').length,unknown=checks.filter(c=>c.status==='unknown').length;
 return {version:1,assurance:'automated-bounded-observation',checkedAt,outcome:failed?'fail':unknown?'unknown':'pass',checks:checks.length,failed,unknown,observations:checks,providerMeasurements,scope:['database-schema','d1-database-size-when-supplied','fixed-public-http','payment-and-mail-attention-counts','backup-and-restore-report-freshness'],excluded:['authenticated-app-behavior','payment-completion','recipient-inbox-delivery','backup-content-verification','provider-costs'],productionBusinessWrites:0};
}
export async function runOperationsMonitor(db,options={}){
 const now=options.now??Date.now(),bucket=Math.floor(now/INTERVAL)*INTERVAL,id='scheduled-monitor:'+new Date(bucket).toISOString();
 if(await db.prepare('SELECT id FROM cws_platform_evidence WHERE id=?').bind(id).first())return {status:'already-recorded',id};
 const observation=await collectOperationsObservation(db,{...options,now}),raw=JSON.stringify(observation),hash=await sha256Hex(raw);
 const evidence=db.prepare('INSERT INTO cws_platform_evidence(id,kind,outcome,checked_at,actor_email,report_name,report_sha256,source_commit,summary_json,reason,request_fingerprint) VALUES(?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO NOTHING').bind(id,'monitor',observation.outcome,observation.checkedAt,'system:scheduled-monitor','scheduled-monitor.json',hash,null,raw,'Automatische begrensde controle; zie omvang en uitgesloten controles.',hash);
 const writes=[evidence];if(observation.providerMeasurements.length)writes.push(db.prepare("INSERT INTO cws_provider_observations(id,checked_at,actor_email,source_kind,report_name,report_sha256,services_json,reason,request_fingerprint) SELECT ?,?,?,?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM cws_platform_evidence WHERE id=? AND report_sha256=? AND request_fingerprint=? AND actor_email='system:scheduled-monitor') ON CONFLICT(id) DO NOTHING").bind(id,observation.checkedAt,'system:scheduled-monitor','provider-api','scheduled-monitor.json',hash,JSON.stringify(observation.providerMeasurements),'Actuele D1-opslag uit de size_after-providerrespons; geen kosten of accountbrede gebruikscijfers.',hash,id,hash,hash));
 const inserted=(await db.batch(writes))[0];
 return {status:Number(inserted.meta?.changes??inserted.changes)>0?'recorded':'already-recorded',id,outcome:observation.outcome};
}
